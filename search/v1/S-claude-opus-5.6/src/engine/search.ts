// Cached search plus the pausable best-first deep crawl.
import { and, desc, eq, inArray, notInArray, or, sql } from "drizzle-orm";
import robotsParser from "robots-parser";
import { db } from "../db";
import { frontier, jobs, links, pages, sites, tags } from "../db/schema";
import { render } from "./browser";
import { assertShutdown, internationalConnected } from "./guard";
import { fetchUrl, hooks, networkUp, sleep, USER_AGENT } from "./net";
import { containsTerm, normalize, urlWords } from "./normalize";
import { parsePage } from "./parse";
import { getSettings, type Settings } from "./settings";
import { addSites, flushNetLog, isDeleted, loadOverrides, recordSite, savePage, tagHidden, type Overrides } from "./store";
import { canonical, hostKey, isFileUrl, isForeignHost, looksLikeTrap, registrable } from "./url";
import { katanaLinks, toolPath } from "./tools";
import { checkUrl } from "./verify";

export const BERTINA = "https://search.bertina.ir/search?q=";

export type Result = {
  type: "page" | "link" | "site";
  url: string;
  openUrl: string;
  host: string;
  title: string;
  snippet: string;
  status: string;
  reason: string;
  flags: string[];
  loadMs: number | null;
  checkedAt: string | null;
  tags: string[];
  markedWorking: boolean;
  foundOn?: string;
};

function snippetFor(text: string, term: string): string {
  const flat = text.slice(0, 200_000);
  const at = flat.toLowerCase().indexOf(term.toLowerCase());
  const start = Math.max(0, at < 0 ? 0 : at - 90);
  return (start ? "…" : "") + flat.slice(start, start + 240);
}

export async function searchIndex(term: string, limit = 200) {
  const norm = normalize(term);
  const o = await loadOverrides();
  const results: Result[] = [];
  const [{ total }] = (await db.execute(sql`select count(*)::int as total from pages where status = 'working'`)).rows as { total: number }[];
  if (!norm) return { results, scannedTotal: total };
  const query = sql`phraseto_tsquery('simple'::regconfig, ${norm})`;

  const visible = (url: string, status: string) =>
    !isDeleted(o, url) && (status === "working" || status === "unknown" || marked(url));
  const marked = (url: string) => o.workingUrls.has(url) || o.workingHosts.has(hostKey(url));

  const pageRows = await db
    .select({ page: pages, siteStatus: sites.status })
    .from(pages)
    .leftJoin(sites, eq(sites.host, pages.host))
    .where(sql`${pages.tsv} @@ ${query}`)
    .orderBy(sql`ts_rank(${pages.tsv}, ${query}) desc`)
    .limit(limit);
  for (const { page, siteStatus } of pageRows) {
    if (!visible(page.url, page.status)) continue;
    // Filtered / unreachable sites are not results.
    if ((siteStatus === "filtered" || siteStatus === "unreachable") && !marked(page.url)) continue;
    const section = page.sections.find((s) => containsTerm(normalize(s.text), norm));
    results.push({
      type: "page",
      url: page.url,
      openUrl: section ? `${page.url}#${encodeURIComponent(section.id)}` : page.url,
      host: page.host,
      title: page.title || page.url,
      snippet: snippetFor(page.text, term),
      status: marked(page.url) ? "working" : page.status,
      reason: page.reason,
      flags: page.flags,
      loadMs: page.loadMs,
      checkedAt: page.fetchedAt.toISOString(),
      tags: [],
      markedWorking: marked(page.url),
    });
  }

  const have = new Set(results.map((r) => r.url));

  const siteRows = await db
    .select()
    .from(sites)
    .where(
      and(
        or(inArray(sites.status, ["working", "unknown"]), inArray(sites.host, [...o.workingHosts, ""])),
        sql`(to_tsvector('simple', regexp_replace(${sites.host} || ' ' || ${sites.title}, '[^[:alnum:]]+', ' ', 'g')) @@ ${query}
          or ${sites.host} in (select host from tags where tag = ${"#" + norm.replace(/ /g, "_")}))`,
      ),
    )
    .limit(60);
  for (const s of siteRows) {
    if (have.has(s.url) || !visible(s.url, s.status)) continue;
    have.add(s.url);
    results.push({
      type: "site", url: s.url, openUrl: s.url, host: s.host, title: s.title || s.host, snippet: "",
      status: marked(s.url) ? "working" : s.status, reason: s.reason, flags: s.flags, loadMs: s.loadMs,
      checkedAt: s.lastChecked?.toISOString() ?? null, tags: [], markedWorking: marked(s.url),
    });
  }

  // Links seen on verified pages whose name matches, but that were not opened (files, folders).
  const linkRows = await db
    .select()
    .from(links)
    .where(sql`${links.tsv} @@ ${query}`)
    .orderBy(sql`length(${links.toUrl})`)
    .limit(limit);
  for (const l of linkRows) {
    if (have.has(l.toUrl) || isDeleted(o, l.toUrl) || isDeleted(o, l.fromUrl)) continue;
    const [known] = await db.select({ id: pages.id }).from(pages).where(eq(pages.url, l.toUrl));
    if (known) continue; // opened pages are judged by their own status above
    const [site] = await db.select().from(sites).where(eq(sites.host, l.toHost));
    if ((site?.status === "filtered" || site?.status === "unreachable") && !marked(l.toUrl)) continue;
    have.add(l.toUrl);
    results.push({
      type: "link", url: l.toUrl, openUrl: l.toUrl, host: l.toHost, title: l.anchor || l.toUrl,
      snippet: l.kind === "file" ? "فایل (دانلود و اجرا نشده)" : "پیوند دیده‌شده، هنوز باز نشده",
      status: marked(l.toUrl) ? "working" : "unknown", reason: "link not opened", flags: [], loadMs: null,
      checkedAt: null, tags: [], markedWorking: marked(l.toUrl), foundOn: l.fromUrl,
    });
  }

  const urls = results.map((r) => r.url);
  const hosts = [...new Set(results.map((r) => r.host))];
  if (urls.length) {
    const tagRows = await db.select().from(tags).where(inArray(tags.host, hosts)).orderBy(desc(tags.count)).limit(5000);
    for (const r of results) {
      const own = tagRows.filter((t) => (r.type === "site" ? t.host === r.host : t.url === r.url));
      r.tags = [...new Set(own.map((t) => t.tag))].filter((t) => !tagHidden(o, r.url, t)).slice(0, 10);
    }
  }

  // The folder / page named after the term is the best answer.
  const score = (r: Result) =>
    (containsTerm(urlWords(r.url), norm) ? 4 : 0) + (containsTerm(normalize(r.title), norm) ? 2 : 0) + (r.type === "page" ? 2 : 0) + (r.status === "working" ? 1 : 0);
  results.sort((a, b) => score(b) - score(a) || a.url.length - b.url.length);
  return { results: results.slice(0, limit), scannedTotal: total };
}

// ---------- frontier ----------
type Item = { url: string; depth: number; priority: number };

/** Returns how many were new. */
async function push(jobId: number, items: Item[]) {
  let added = 0;
  const rows = items.map((i) => ({ jobId, url: i.url, host: hostKey(i.url), depth: i.depth, priority: i.priority }));
  for (let i = 0; i < rows.length; i += 500) {
    added += (await db.insert(frontier).values(rows.slice(i, i + 500)).onConflictDoNothing().returning({ id: frontier.id })).length;
  }
  return added;
}

/** Next batch from the database (the initial links), best sources first. */
async function refill(jobId: number, o: Overrides): Promise<number> {
  const rows = (
    await db.execute(sql`
      select url, priority, status from sites s
      where status <> 'filtered' and (next_check is null or status <> 'unreachable' or next_check < now())
        and not exists (select 1 from frontier f where f.job_id = ${jobId} and f.host = s.host)
      order by (status = 'working') desc, priority desc, id limit 100`)
  ).rows as { url: string; priority: number; status: string }[];
  const items = rows.filter((r) => !isDeleted(o, r.url)).map((r) => ({ url: r.url, depth: 0, priority: r.priority + (r.status === "working" ? 20 : 0) }));
  return push(jobId, items);
}

export function bertinaLinks(html: string, pageUrl: string): string[] {
  const own = registrable(new URL(pageUrl).hostname);
  return parsePage(html, pageUrl)
    .links.map((l) => l.url)
    .filter((u) => registrable(new URL(u).hostname) !== own && !isForeignHost(new URL(u).hostname))
    .slice(0, 40);
}

async function askBertina(term: string): Promise<{ urls: string[]; message: string }> {
  const url = (hooks.bertina ?? BERTINA) + encodeURIComponent(term);
  const config = await getSettings();
  const r = await fetchUrl(url);
  if (!r.responded || r.status >= 400) return { urls: [], message: `برتینا در دسترس نبود (${r.error || r.status})` };
  let found = bertinaLinks(r.body, r.url);
  // Results are filled in by JavaScript: read them with the headless browser.
  if (found.length < 3 && config.renderJs) {
    const rendered = await render(url, config.longTimeoutMs);
    if (rendered) found = [...new Set([...found, ...bertinaLinks(rendered.html, rendered.url)])];
  }
  return { urls: found, message: found.length ? `برتینا: ${found.length} پیوند` : "برتینا نتیجه‌ای قابل خواندن نداد" };
}

async function seedJob(jobId: number, term: string, norm: string) {
  const o = await loadOverrides();
  // 1) the database: sites whose name, title or tags already match.
  const tag = "#" + norm.replace(/ /g, "_");
  const like = `%${norm.replace(/[%_\\]/g, "\\$&").replace(/ /g, "%")}%`;
  const matching = (
    await db.execute(sql`select url from sites where status <> 'filtered' and (host ilike ${like} or title ilike ${like}
      or host in (select host from tags where tag = ${tag})) order by priority desc limit 60`)
  ).rows as { url: string }[];
  const known = (await db.execute(sql`select to_url as url from links where tsv @@ phraseto_tsquery('simple'::regconfig, ${norm}) and kind = 'page' limit 60`))
    .rows as { url: string }[];
  await push(jobId, [...matching.map((r) => ({ url: r.url, depth: 0, priority: 140 })), ...known.map((r) => ({ url: r.url, depth: 1, priority: 150 }))].filter((i) => !isDeleted(o, i.url)));
  // 2) Bertina.
  const bertina = await askBertina(term);
  await addSites(bertina.urls, "bertina", 55, o);
  await push(jobId, bertina.urls.filter((u) => !isDeleted(o, u) && !isFileUrl(u)).map((u) => ({ url: u, depth: 0, priority: 120 })));
  // 3) initial links.
  await refill(jobId, o);
  await db.update(jobs).set({ message: bertina.message }).where(eq(jobs.id, jobId));
}

// ---------- robots.txt ----------
const robots = new Map<string, ReturnType<typeof robotsParser> | null>();

async function allowedByRobots(url: string, config: Settings) {
  if (!config.respectRobots) return true;
  const origin = new URL(url).origin;
  if (!robots.has(origin)) {
    const r = await fetchUrl(`${origin}/robots.txt`, { timeoutMs: 8000, maxBytes: 200_000 });
    robots.set(origin, r.responded && r.status === 200 && !/<html/i.test(r.body) ? robotsParser(`${origin}/robots.txt`, r.body) : null);
    if (robots.size > 3000) robots.clear();
  }
  // Only Disallow rules for crawling below the home page.
  return new URL(url).pathname === "/" || robots.get(origin)?.isAllowed(url, USER_AGENT) !== false;
}

/** "page": content was read; "miss": nothing readable; "retry": our own network dropped. */
async function processItem(job: typeof jobs.$inferSelect, item: typeof frontier.$inferSelect, config: Settings): Promise<"page" | "miss" | "retry"> {
  const o = await loadOverrides();
  if (isDeleted(o, item.url)) return "miss";
  if (!(await allowedByRobots(item.url, config))) return "miss";
  const root = new URL(item.url).pathname === "/" && !new URL(item.url).search;
  // Already read recently? Reuse the index, only follow its links.
  const [cached] = await db.select().from(pages).where(eq(pages.url, item.url));
  let found = false;
  let outLinks: { url: string; anchor: string }[] = [];
  let scripts = 0;
  if (cached && cached.status === "working" && Date.now() - cached.fetchedAt.getTime() < 12 * 3600_000) {
    found = containsTerm(cached.norm, job.norm);
    outLinks = (await db.select({ url: links.toUrl, anchor: links.anchor }).from(links).where(eq(links.fromUrl, item.url))) as typeof outLinks;
  } else {
    // Quick look only. Verdicts of "dead" are left to the thorough background check.
    const outcome = await checkUrl(item.url, false);
    if (outcome.networkDown || (await internationalConnected())) return "retry"; // record nothing
    const [duplicate] = outcome.page?.text
      ? await db.execute(sql`select 1 from pages where host = ${hostKey(item.url)} and url <> ${item.url} and title = ${outcome.page.title} and text = ${outcome.page.text} limit 1`).then((r) => r.rows)
      : [];
    if (root && outcome.status === "unreachable") await db.update(sites).set({ nextCheck: new Date() }).where(eq(sites.host, hostKey(item.url)));
    else if (root) await recordSite(item.url, outcome);
    else if (outcome.status === "working") await db.update(sites).set({ status: "working", failStreak: 0, lastChecked: new Date() }).where(and(eq(sites.host, hostKey(item.url)), inArray(sites.status, ["unverified", "unreachable"])));
    await savePage(item.url, outcome, o);
    if (outcome.status !== "working" || !outcome.page) return "miss";
    found = containsTerm(`${urlWords(item.url)} ${normalize(`${outcome.page.title} ${outcome.page.text}`)}`, job.norm);
    outLinks = duplicate ? [] : outcome.page.links;
    scripts = outcome.page.scripts;
  }

  if (found) await db.update(jobs).set({ found: sql`${jobs.found} + 1` }).where(eq(jobs.id, job.id));
  if (item.depth >= job.maxDepth) return "page";

  if (outLinks.length < 3 && scripts > 0 && item.depth <= 1 && config.useExternalTools && toolPath("katana")) {
    outLinks = [...outLinks, ...(await katanaLinks(item.url)).map((u) => ({ url: canonical(u) ?? "", anchor: "" })).filter((l) => l.url)];
  }

  const site = registrable(new URL(item.url).hostname);
  const [{ used }] = (await db.execute(sql`select count(*)::int as used from frontier where job_id = ${job.id} and host = ${hostKey(item.url)}`)).rows as { used: number }[];
  let room = config.maxPagesPerSite - used;
  const scored = outLinks
    .filter((l) => !isFileUrl(l.url) && !isDeleted(o, l.url) && !looksLikeTrap(l.url) && !isForeignHost(hostKey(l.url)))
    .map((l) => ({ url: l.url, hit: containsTerm(`${normalize(l.anchor)} ${urlWords(l.url)}`, job.norm) }))
    .sort((a, b) => Number(b.hit) - Number(a.hit));

  const next: Item[] = [];
  let externalCount = 0;
  for (const l of scored.slice(0, 600)) {
    const internal = registrable(new URL(l.url).hostname) === site;
    if (internal) {
      // Links naming the term are always followed, even beyond the per-site cap.
      if (!l.hit && room-- <= 0) continue;
      next.push({ url: l.url, depth: item.depth + 1, priority: (l.hit ? 200 : 80) - (item.depth + 1) * 8 - (found ? 30 : 0) });
    } else {
      if (externalCount++ < 30) next.push({ url: l.url, depth: item.depth + 1, priority: (l.hit ? 150 : 35) - (item.depth + 1) * 5 });
    }
  }
  await push(job.id, next);
  return "page";
}

// ---------- worker ----------
const g = globalThis as typeof globalThis & { __activeJobs?: Map<number, Promise<void>> };
const active = (g.__activeJobs ??= new Map());
export const isActive = (id: number) => active.has(id);
export const anyActive = () => active.size > 0;

async function runJob(jobId: number) {
  const running = new Map<number, Promise<void>>();
  const busyHosts = new Set<string>();
  let seeded = (await db.select({ id: frontier.id }).from(frontier).where(eq(frontier.jobId, jobId)).limit(1)).length > 0;
  for (;;) {
    const [job] = await db.select().from(jobs).where(eq(jobs.id, jobId));
    if (!job) break;
    // Paused, offline or connected: start nothing new. Requests already under way may
    // take minutes on a slow site, so keep watching and continue at once on resume.
    if (job.status !== "running" || !(await networkUp()) || (await internationalConnected())) {
      if (!running.size) break; // a job still marked "running" is continued by the scheduler
      await Promise.race([...running.values(), sleep(500)]);
      continue;
    }
    const config = await getSettings();
    if (!seeded) {
      await seedJob(jobId, job.term, job.norm);
      seeded = true;
    }
    if (job.scanned >= job.maxPages) {
      await db.update(jobs).set({ status: "done", message: "به سقف صفحه رسید؛ با «ادامه» بیشتر بگردید" }).where(eq(jobs.id, jobId));
      break;
    }
    let started = 0;
    const slots = Math.min(config.concurrency - running.size, job.maxPages - job.scanned - running.size);
    if (slots > 0) {
      const candidates = await db.select().from(frontier).where(and(eq(frontier.jobId, jobId), eq(frontier.done, false), notInArray(frontier.host, [...busyHosts, ""]))).orderBy(desc(frontier.priority), frontier.id).limit(60);
      for (const item of candidates) {
        if (started >= slots) break;
        if (running.has(item.id) || busyHosts.has(item.host)) continue;
        busyHosts.add(item.host);
        started++;
        const task = processItem(job, item, config)
          .catch((e) => {
            console.error("crawl", item.url, e);
            return "miss" as const;
          })
          .then(async (result) => {
            if (result !== "retry" && !(await internationalConnected())) {
              await db.update(frontier).set({ done: true }).where(eq(frontier.id, item.id));
              // Dead addresses do not use up the page budget.
              if (result === "page") await db.update(jobs).set({ scanned: sql`${jobs.scanned} + 1` }).where(eq(jobs.id, jobId));
            }
          })
          .catch((e) => console.error(e))
          .finally(() => {
            running.delete(item.id);
            busyHosts.delete(item.host);
          });
        running.set(item.id, task);
      }
    }
    if (started < slots) {
      // Idle workers take more sites from the database; one slow site never blocks the rest.
      if ((await refill(jobId, await loadOverrides())) > 0) continue;
      if (!running.size && !started) {
        await db.update(jobs).set({ status: "done", message: "همه پیوندهای قابل‌دسترس بررسی شد" }).where(eq(jobs.id, jobId));
        break;
      }
    }
    await Promise.race([...running.values(), sleep(1000)]);
    await flushNetLog().catch(() => {});
  }
  await Promise.allSettled([...running.values()]);
  if (!(await internationalConnected())) await flushNetLog().catch(() => {});
}

export function ensureWorker(jobId: number): Promise<void> {
  let p = active.get(jobId);
  if (!p) {
    p = runJob(jobId)
      .catch((e) => console.error("job", jobId, e))
      .finally(() => active.delete(jobId));
    active.set(jobId, p!);
  }
  return p!;
}

export async function startJob(term: string, limits: { maxDepth?: number; maxPages?: number } = {}) {
  await assertShutdown();
  const norm = normalize(term);
  if (!norm) throw new Error("عبارت جستجو خالی است");
  const config = await getSettings();
  // Only one active crawl: pause the others (they stay resumable).
  await db.update(jobs).set({ status: "paused" }).where(eq(jobs.status, "running"));
  const [same] = await db.select().from(jobs).where(and(eq(jobs.norm, norm), inArray(jobs.status, ["paused"]))).orderBy(desc(jobs.id)).limit(1);
  let job = same;
  if (job) {
    await db.update(jobs).set({ status: "running", maxPages: Math.max(job.maxPages, job.scanned + 1) }).where(eq(jobs.id, job.id));
  } else {
    [job] = await db.insert(jobs).values({ term: term.trim(), norm, maxDepth: limits.maxDepth ?? config.maxDepth, maxPages: limits.maxPages ?? config.maxPages }).returning();
  }
  void ensureWorker(job.id);
  return job.id;
}

export async function controlJob(id: number, action: "pause" | "resume") {
  await assertShutdown();
  if (action === "pause") {
    await db.update(jobs).set({ status: "paused" }).where(eq(jobs.id, id));
    return;
  }
  const config = await getSettings();
  const [job] = await db.select().from(jobs).where(eq(jobs.id, id));
  if (!job) return;
  await db.update(jobs).set({ status: "paused" }).where(eq(jobs.status, "running"));
  const maxPages = job.scanned >= job.maxPages ? job.scanned + config.maxPages : job.maxPages;
  await db.update(jobs).set({ status: "running", maxPages }).where(eq(jobs.id, id));
  void ensureWorker(id);
}
