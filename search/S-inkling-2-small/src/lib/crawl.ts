/**
 * Deep crawl + term search. BFS with depth/page limits, per-host politeness
 * delay, robots.txt respect, pause/resume via DB flags, loop protection via
 * frontier URL uniqueness. Persists every crawled page (words + links) so
 * later searches are instant. Everything seen is indexed for later searches.
 */
import { Agent, fetch as undiciFetch } from "undici";
import { db } from "@/db";
import {
  crawlJobs, frontier, matches, pages, links, sites, userOverrides,
} from "@/db/schema";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { getSettings, type AppSettings } from "./settings";
import { normalizePersian, normalizeUrl, domainOf, isSkippableAsset } from "./persian";
import { stripHtml, extractLinks } from "./html";
import { dnsLookupFor, makeAgent, contentHash, filteringHitCheck } from "./verify";
import { tagSiteFromText } from "./tagger";
import { probeInternational } from "./connectivity";

const MAX_BODY = 512 * 1024;
const hostLastHit = new Map<string, number>();
const robotsCache = new Map<string, { disallow: string[]; delayMs: number; fetchedAt: number }>();
const runningJobs = new Set<number>();

declare global {
  // eslint-disable-next-line no-var
  var __kavirRunning: Set<number> | undefined;
}
const globalRunning = (globalThis.__kavirRunning ??= new Set<number>());

export async function startCrawl(
  term: string,
  opts: { maxDepth?: number; maxPages?: number; extraSeeds?: string[] } = {}
): Promise<number> {
  const s = await getSettings();
  const maxDepth = opts.maxDepth ?? s.maxDepth;
  const maxPages = opts.maxPages ?? s.maxPages;
  const [job] = await db
    .insert(crawlJobs)
    .values({ term, status: "queued", maxDepth, maxPages, message: "در صف اجرا…" })
    .returning({ id: crawlJobs.id });
  const jobId = job.id;
  const seeds = await collectSeeds(term, s, opts.extraSeeds ?? [], jobId);
  for (const url of seeds) {
    await db.insert(frontier).values({ jobId, url, depth: 0, status: "pending" }).onConflictDoNothing();
  }
  appendLog(jobId, `شروع خزش «${term}» — ${seeds.length} مبدأ`);
  await db.update(crawlJobs).set({ status: "running", startedAt: new Date(), updatedAt: new Date() }).where(eq(crawlJobs.id, jobId));
  kick(jobId);
  return jobId;
}

async function appendLog(jobId: number, line: string) {
  const stamp = new Date().toISOString().slice(11, 19);
  await db
    .update(crawlJobs)
    .set({ log: sql`(CASE WHEN jsonb_typeof(${crawlJobs.log}) = 'array' THEN ${crawlJobs.log} ELSE '[]'::jsonb END) || ${JSON.stringify([`${stamp} ${line}`])}::jsonb`, updatedAt: new Date() })
    .where(eq(crawlJobs.id, jobId));
}

export async function pauseCrawl(jobId: number) {
  await db.update(crawlJobs).set({ status: "paused", message: "مکث شد — برای ادامه «ادامه» را بزنید", updatedAt: new Date() }).where(eq(crawlJobs.id, jobId));
}

export async function resumeCrawl(jobId: number) {
  const [job] = await db.select().from(crawlJobs).where(eq(crawlJobs.id, jobId)).limit(1);
  if (!job) throw new Error("job not found");
  if (job.status !== "paused" && job.status !== "done" && job.status !== "error") return;
  await db.update(crawlJobs).set({ status: "running", message: "در حال اجرا…", updatedAt: new Date() }).where(eq(crawlJobs.id, jobId));
  kick(jobId);
}

function kick(jobId: number) {
  if (globalRunning.has(jobId)) return;
  globalRunning.add(jobId);
  setImmediate(() => {
    runCrawl(jobId)
      .catch(async (e) => {
        await db.update(crawlJobs).set({ status: "error", message: e instanceof Error ? e.message : String(e), finishedAt: new Date(), updatedAt: new Date() }).where(eq(crawlJobs.id, jobId));
      })
      .finally(() => globalRunning.delete(jobId));
  });
}

/** Synchronous runner — used by the background loop AND by the acceptance tests. */
export async function runCrawl(jobId: number): Promise<void> {
  const s = await getSettings();
  const [jobRow] = await db.select().from(crawlJobs).where(eq(crawlJobs.id, jobId)).limit(1);
  if (!jobRow) throw new Error("job not found");
  const normTerm = normalizePersian(jobRow.term);
  const deletedDomains = new Set(
    (await db.select({ domain: sites.domain }).from(sites).where(eq(sites.deleted, true))).map((r) => r.domain)
  );
  let crawled = jobRow.pagesCrawled;
  let matched = jobRow.pagesMatched;

  for (;;) {
    const [job] = await db.select().from(crawlJobs).where(eq(crawlJobs.id, jobId)).limit(1);
    if (!job) return;
    if (job.status !== "running") return; // paused / stopped
    if (crawled >= job.maxPages) {
      await db.update(crawlJobs).set({ status: "done", message: `به سقف صفحات (${job.maxPages}) رسید — ${matched} تطبیق`, finishedAt: new Date(), updatedAt: new Date() }).where(eq(crawlJobs.id, jobId));
      return;
    }
    const [next] = await db
      .select()
      .from(frontier)
      .where(and(eq(frontier.jobId, jobId), eq(frontier.status, "pending")))
      .orderBy(asc(frontier.depth), asc(frontier.id))
      .limit(1);
    if (!next) {
      await db.update(crawlJobs).set({ status: "done", message: `تمام شد — ${crawled} صفحه بررسی شد، ${matched} تطبیق یافت شد`, finishedAt: new Date(), updatedAt: new Date() }).where(eq(crawlJobs.id, jobId));
      return;
    }
    // politeness: per-host delay
    const host = safeHost(next.url);
    if (host) await waitHost(host, s);

    const result = await fetchPage(next.url, s);
    if (!result.ok) {
      await db.update(frontier).set({ status: "failed", error: result.error?.slice(0, 300) ?? "fetch-failed" }).where(eq(frontier.id, next.id));
      await appendLog(jobId, `✗ ${shortUrl(next.url)} — ${result.error ?? "fetch-failed"}`);
      crawled += 1;
      await db.update(crawlJobs).set({ pagesCrawled: crawled, updatedAt: new Date() }).where(eq(crawlJobs.id, jobId));
      continue;
    }
    await db.update(frontier).set({ status: "done" }).where(eq(frontier.id, next.id));

    // filtering page? do not index, do not trust its links
    if (result.filteredHit) {
      await appendLog(jobId, `⚑ ${shortUrl(next.url)} — صفحهٔ فیلترینگ (${result.filteredHit}) — ایندکس نشد`);
      crawled += 1;
      await db.update(crawlJobs).set({ pagesCrawled: crawled, updatedAt: new Date() }).where(eq(crawlJobs.id, jobId));
      continue;
    }

    const normText = normalizePersian(result.text);
    // ensure site row exists (discovery from verified pages)
    const siteId = await upsertSiteForUrl(result.finalUrl ?? next.url, { source: "crawl", name: result.title });
    // upsert page
    const pageId = await upsertPage({
      siteId,
      url: result.finalUrl ?? next.url,
      depth: next.depth,
      httpStatus: result.status ?? null,
      finalUrl: result.finalUrl ?? null,
      title: result.title,
      text: result.text,
      normText,
      bytes: result.bytes,
    });

    // links persisted for future searches + enqueue children
    const freshLinks = extractLinks(result.html, result.finalUrl ?? next.url).filter((l) => {
      const d = domainOf(l.url);
      if (!d || deletedDomains.has(d)) return false;
      return !isSkippableAsset(l.url);
    });
    if (pageId) {
      await db.delete(links).where(eq(links.sourcePageId, pageId));
      for (const chunk of chunks(freshLinks, 200)) {
        if (chunk.length) await db.insert(links).values(chunk.map((l) => ({ sourcePageId: pageId, targetUrl: l.url, anchor: l.anchor || null })));
      }
    }
    if (next.depth < job.maxDepth) {
      for (const l of freshLinks) {
        const nu = normalizeUrl(l.url);
        if (!nu) continue;
        await db.insert(frontier).values({ jobId, url: nu, depth: next.depth + 1, status: "pending" }).onConflictDoNothing();
      }
    }

    // tag the site from everything seen
    await tagSiteFromText(siteId, result.finalUrl ?? next.url, domainOf(result.finalUrl ?? next.url), result.text).catch(() => undefined);

    // term match?
    if (normText.includes(normTerm)) {
      const idx = normText.indexOf(normTerm);
      const snippet = normText.slice(Math.max(0, idx - 70), idx + normTerm.length + 110);
      await db.insert(matches).values({ jobId, pageId: pageId!, siteId, term: job.term, snippet });
      matched += 1;
      await appendLog(jobId, `★ تطبیق «${job.term}» در ${shortUrl(result.finalUrl ?? next.url)}`);
      await db.update(crawlJobs).set({ pagesMatched: matched }).where(eq(crawlJobs.id, jobId));
    }

    crawled += 1;
    await db.update(crawlJobs).set({ pagesCrawled: crawled, updatedAt: new Date() }).where(eq(crawlJobs.id, jobId));
  }
}

function safeHost(url: string): string | null {
  try { return new URL(url).hostname.toLowerCase(); } catch { return null; }
}
function shortUrl(url: string): string {
  return url.length > 90 ? url.slice(0, 87) + "…" : url;
}
function chunks<T>(arr: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}
async function waitHost(host: string, s: AppSettings) {
  const last = hostLastHit.get(host) ?? 0;
  const wait = s.hostDelayMs - (Date.now() - last);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  // honor robots crawl-delay if larger
  const robots = robotsCache.get(host);
  if (robots && robots.delayMs > s.hostDelayMs) {
    const last2 = hostLastHit.get(host) ?? 0;
    const extra = robots.delayMs - (Date.now() - last2);
    if (extra > 0) await new Promise((r) => setTimeout(r, extra));
  }
  hostLastHit.set(host, Date.now());
}

interface FetchPageResult {
  ok: boolean;
  status?: number;
  finalUrl?: string;
  html: string;
  text: string;
  title: string | null;
  bytes: number;
  error?: string;
  filteredHit?: string | null;
}

export async function fetchPage(url: string, s: AppSettings): Promise<FetchPageResult> {
  const fail = (error: string): FetchPageResult => ({ ok: false, html: "", text: "", title: null, bytes: 0, error });
  let host: string;
  try { host = new URL(url).hostname; } catch { return fail("bad-url"); }

  // robots.txt — respect it, always
  const robots = await getRobots(host, url, s);
  try {
    const path = new URL(url).pathname || "/";
    for (const dis of robots.disallow) {
      if (dis && path.startsWith(dis)) return fail(`robots.txt disallow:${dis}`);
    }
  } catch { /* path parse fallback */ }

  const dnsMap = await dnsLookupFor(host, s);
  const okResolvers = [...dnsMap.entries()].filter(([, v]) => v.ips.length > 0);
  if (okResolvers.length === 0) return fail("dns-failed(همهٔ resolverهای داخلی)");

  for (const [, res] of okResolvers) {
    for (const ip of res.ips) {
      for (const range of s.filterRanges) {
        // filtering range → do not trust, do not index
        if (range && ipToLongCheck(ip, range)) return { ...fail(`filtering-range:${range}`), filteredHit: `range:${range}` } as FetchPageResult;
      }
    }
    const started = Date.now();
    const agent = makeAgent(res.ips, s.requestTimeoutMs);
    try {
      const response = await undiciFetch(url, {
        dispatcher: agent,
        redirect: "follow",
        headers: { "user-agent": s.userAgent, accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8" },
        signal: AbortSignal.timeout(s.requestTimeoutMs),
      });
      const chunksBuf: Buffer[] = [];
      let total = 0;
      const body = response.body as AsyncIterable<Buffer> | null;
      if (body) {
        for await (const chunk of body) {
          const b = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          if (total + b.length > MAX_BODY) { chunksBuf.push(b.subarray(0, MAX_BODY - total)); total = MAX_BODY; break; }
          chunksBuf.push(b); total += b.length;
        }
      }
      const buf = Buffer.concat(chunksBuf);
      const ct = String(response.headers.get("content-type") ?? "");
      if (ct && !/text\/html|application\/xhtml|text\/plain/i.test(ct)) {
        return fail(`content-type:${ct.slice(0, 60)}`);
      }
      const html = buf.toString("utf8");
      const { title, text } = stripHtml(html);
      const filteredHit = filteringHitCheck(html, s);
      return { ok: true, status: response.status, finalUrl: response.url || url, html, text, title, bytes: buf.length, filteredHit };
    } catch (e) {
      return fail(e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 200) : String(e));
    } finally {
      await agent.close().catch(() => undefined);
    }
    void started;
  }
  return fail("fetch-failed");
}

function ipToLongCheck(ip: string, cidr: string): boolean {
  const m = ip.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return false;
  const [base, bitsStr] = cidr.split("/");
  const bits = Number(bitsStr);
  const b = base.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!b || !Number.isFinite(bits)) return false;
  const toLong = (p: RegExpMatchArray | string[]) =>
    (((Number(p[1]) << 24) | (Number(p[2]) << 16) | (Number(p[3]) << 8) | Number(p[4])) >>> 0);
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (toLong(m) & mask) === (toLong(b) & mask);
}

async function getRobots(host: string, pageUrl: string, s: AppSettings): Promise<{ disallow: string[]; delayMs: number }> {
  const cached = robotsCache.get(host);
  if (cached && Date.now() - cached.fetchedAt < 3600_000) return cached;
  const origin = new URL(pageUrl).origin;
  let disallow: string[] = [];
  let delayMs = 0;
  try {
    const parsed = await fetchPageRaw(`${origin}/robots.txt`, s);
    if (parsed) {
      let applies = false;
      for (const rawLine of parsed.split("\n")) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) continue;
        const [keyRaw, ...rest] = line.split(":");
        const key = keyRaw.trim().toLowerCase();
        const value = rest.join(":").trim();
        if (key === "user-agent") applies = value === "*" || /kavir/i.test(value);
        else if (key === "disallow" && applies && value) disallow.push(value);
        else if (key === "crawl-delay" && applies) delayMs = Math.max(delayMs, Number(value) * 1000 || 0);
      }
    }
  } catch { /* robots unreachable → allow */ }
  const entry = { disallow, delayMs, fetchedAt: Date.now() };
  robotsCache.set(host, entry);
  return entry;
}

async function fetchPageRaw(url: string, s: AppSettings): Promise<string | null> {
  const host = safeHost(url);
  if (!host) return null;
  const dnsMap = await dnsLookupFor(host, s);
  const okResolvers = [...dnsMap.entries()].filter(([, v]) => v.ips.length > 0);
  for (const [, res] of okResolvers) {
    const agent = makeAgent(res.ips, 4000);
    try {
      const response = await undiciFetch(url, { dispatcher: agent, signal: AbortSignal.timeout(4000), headers: { "user-agent": s.userAgent } });
      if (response.status !== 200) return null;
      const text = await response.text();
      return text.slice(0, 64 * 1024);
    } catch {
      return null;
    } finally {
      await agent.close().catch(() => undefined);
    }
  }
  return null;
}

async function upsertSiteForUrl(url: string, extra: { source: string; name?: string | null }): Promise<number> {
  const norm = normalizeUrl(url) ?? url;
  const domain = domainOf(norm);
  const [existing] = await db.select({ id: sites.id, deleted: sites.deleted }).from(sites).where(eq(sites.url, norm)).limit(1);
  if (existing) return existing.id;
  const [row] = await db
    .insert(sites)
    .values({ url: norm, domain, name: extra.name ?? null, source: extra.source, status: "unverified" })
    .onConflictDoNothing()
    .returning({ id: sites.id });
  if (row) return row.id;
  const [again] = await db.select({ id: sites.id }).from(sites).where(eq(sites.url, norm)).limit(1);
  return again.id;
}

async function upsertPage(input: {
  siteId: number; url: string; depth: number; httpStatus: number | null; finalUrl: string | null;
  title: string | null; text: string; normText: string; bytes: number;
}): Promise<number | null> {
  const norm = normalizeUrl(input.url) ?? input.url;
  const hash = contentHash(input.normText);
  const wordCount = input.normText ? input.normText.split(" ").length : 0;
  const [row] = await db
    .insert(pages)
    .values({
      siteId: input.siteId, url: norm, depth: input.depth, httpStatus: input.httpStatus,
      finalUrl: input.finalUrl, title: input.title, text: input.text.slice(0, 200000),
      normText: input.normText.slice(0, 200000), wordCount, bytes: input.bytes, contentHash: hash,
    })
    .onConflictDoUpdate({
      target: pages.url,
      set: {
        siteId: input.siteId, depth: input.depth, httpStatus: input.httpStatus, finalUrl: input.finalUrl,
        title: input.title, text: input.text.slice(0, 200000), normText: input.normText.slice(0, 200000),
        wordCount, bytes: input.bytes, contentHash: hash, fetchedAt: new Date(),
      },
    })
    .returning({ id: pages.id });
  return row?.id ?? null;
}

async function collectSeeds(term: string, s: AppSettings, extra: string[], jobId: number): Promise<string[]> {
  const seeds = new Set<string>();
  for (const u of extra) {
    const n = normalizeUrl(u);
    if (n) seeds.add(n);
  }
  // 1) local FTS matches already in the index
  try {
    const norm = normalizePersian(term);
    const local = await db.execute(sql`
      SELECT DISTINCT s.url FROM pages p JOIN sites s ON s.id = p.site_id
      WHERE p.norm_text ILIKE '%' || ${norm} || '%' AND s.deleted = false
      LIMIT 10`);
    for (const r of local.rows as { url: string }[]) seeds.add(r.url);
  } catch { /* empty index */ }
  // 2) Bertina live search (only when international connectivity is NOT detected and bertina is enabled)
  if (s.bertinaEnabled) {
    try {
      const conn = await probeInternational();
      if (conn.international) {
        await appendLog(jobId, "برتینا نادیده گرفته شد: اینترنت بین‌المللی فعال است (ثبت ممنوع)");
      } else {
        const target = s.bertinaUrl.replace("{query}", encodeURIComponent(term));
        const resp = await fetch(target, { signal: AbortSignal.timeout(8000), headers: { "user-agent": s.userAgent } });
        if (resp.ok) {
          const html = await resp.text();
          const bertinaHost = new URL(target).hostname;
          const linksOut = extractLinks(html, target)
            .map((l) => l.url)
            .filter((u) => { try { return new URL(u).hostname !== bertinaHost; } catch { return false; } });
          for (const u of linksOut.slice(0, 15)) {
            const n = normalizeUrl(u);
            if (n) seeds.add(n);
          }
          await appendLog(jobId, `برتینا: ${Math.min(linksOut.length, 15)} پیوند استخراج شد`);
        } else {
          await appendLog(jobId, `برتینا: HTTP ${resp.status}`);
        }
      }
    } catch (e) {
      await appendLog(jobId, `برتینا: در دسترس نبود (${e instanceof Error ? e.message.slice(0, 80) : "خطا"})`);
    }
  }
  // 3) directory sites (chabokan / 9craft) tracked in DB
  const dirs = await db.select({ url: sites.url }).from(sites).where(and(eq(sites.category, "directory"), eq(sites.deleted, false))).limit(10);
  for (const d of dirs) seeds.add(d.url);
  // 4) most recently verified working sites (trusted pages to expand from)
  const working = await db
    .select({ url: sites.url })
    .from(sites)
    .where(and(eq(sites.status, "working"), eq(sites.deleted, false)))
    .orderBy(sql`${sites.lastCheckedAt} DESC NULLS LAST`)
    .limit(15);
  for (const w of working) seeds.add(w.url);
  // 5) mirrors (dev tools) — most relevant for queries like pytorch
  const mirrors = await db.select({ url: sites.url }).from(sites).where(and(eq(sites.category, "mirror"), eq(sites.deleted, false))).limit(10);
  for (const m of mirrors) seeds.add(m.url);
  // never re-add domains the user deleted — permanent
  const deletedDomains = new Set(
    (await db.select({ domain: sites.domain }).from(sites).where(eq(sites.deleted, true))).map((r) => r.domain)
  );
  const out: string[] = [];
  for (const u of seeds) {
    if (deletedDomains.has(domainOf(u))) continue;
    out.push(u);
  }
  return out;
}
