// Deep search engine: BFS over a persisted frontier until the term is found.
// Works with a DB frontier (real jobs: pause/resume) or a memory frontier
// (acceptance tests: nothing is written to the real database).
import { db } from "@/db";
import { crawlFrontier, searchHits, searchJobs } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { classifyFetch } from "@/lib/verify/classify";
import { extractPage, isCrawlableUrl } from "./extract";
import { fetchPageForCrawl } from "./fetchpage";
import { normalizePersian, snippetAround } from "@/lib/text/normalize";
import { getAutomaton, tagText } from "@/lib/text/tagger";
import { getAllSettings, type AppSettings } from "@/lib/settings";
import { hostOf, normalizeUrl } from "@/lib/url";
import type { Sink } from "@/lib/store";

export interface FrontierItem {
  id: number;
  url: string;
  host: string;
  depth: number;
  priority: number;
  parentUrl?: string | null;
}

export interface Frontier {
  push(items: { url: string; depth: number; priority: number; parentUrl?: string }[]): Promise<number>;
  claim(): Promise<FrontierItem | null>;
  finish(id: number, state: "done" | "failed" | "skipped", note?: string): Promise<void>;
  queued(): Promise<number>;
}

export interface Hit {
  url: string;
  host: string;
  kind: "text" | "section" | "link";
  snippet: string;
  depth: number;
}

export interface EngineHooks {
  onHit(h: Hit): Promise<void>;
  onProgress(scanned: number, queued: number, message: string): Promise<void>;
  shouldStop(): Promise<boolean>; // paused / stopped
}

export function termVariants(term: string): string[] {
  const n = normalizePersian(term);
  const v = new Set<string>([n, n.replace(/\s+/g, "")]);
  return Array.from(v).filter((x) => x.length >= 2);
}

function findTerm(normalizedText: string, variants: string[]): string | null {
  for (const v of variants) if (normalizedText.includes(v)) return v;
  return null;
}

/** Scan one page: index it (text, words, links, tags), report hits, return follow-up links. */
export async function scanPage(
  url: string,
  depth: number,
  variants: string[],
  sink: Sink,
  settings: AppSettings,
  opts: { persistLog: boolean; maxLinksPerPage?: number },
): Promise<{ ok: boolean; hits: Hit[]; next: { url: string; depth: number; priority: number }[]; note: string }> {
  const { result, skipped, pin } = await fetchPageForCrawl(url, settings, opts.persistLog);
  if (!result) return { ok: false, hits: [], next: [], note: skipped ?? "skipped" };
  const cls = classifyFetch(result, settings.slowThresholdMs);
  if (cls.verdict !== "working") {
    // index nothing but remember the verdict for the site
    return { ok: false, hits: [], next: [], note: `${cls.verdict}: ${cls.reason}` };
  }
  const host = hostOf(result.finalUrl || url);
  const ex = extractPage(result.body, result.finalUrl || url);
  const pageUrl = normalizeUrl(result.finalUrl || url) ?? url;
  const pageId = await sink.savePage({
    url: pageUrl,
    host,
    title: ex.title,
    text: ex.text,
    normalizedText: ex.normalizedText,
    wordCount: ex.wordCount,
    contentHash: ex.contentHash,
    httpStatus: result.status,
    loadMs: result.ms,
    depth,
    sections: ex.sections.filter((s) => s.id).map((s) => ({ id: s.id, heading: s.heading })).slice(0, 200),
  });
  const crawlable = ex.links.filter((l) => isCrawlableUrl(l.url));
  await sink.saveLinks(pageId, pageUrl, crawlable.map((l) => ({ toUrl: l.url, toHost: l.host, anchorText: l.anchor })));
  // index everything else seen: #tags from the dictionary (Aho-Corasick)
  const t = tagText(ex.normalizedText + " " + normalizePersian(ex.title), getAutomaton());
  await sink.saveTags(host, pageId, t);
  await sink.noteWorking?.(host, pageUrl, result.ms, cls.flags);

  const hits: Hit[] = [];
  const found = findTerm(ex.normalizedText + " " + normalizePersian(ex.title), variants);
  if (found) {
    // exact section when the heading carries an anchor
    const sec = ex.sections.find((s) => s.id && findTerm(s.normalizedText, variants));
    if (sec) hits.push({ url: `${pageUrl}#${sec.id}`, host, kind: "section", snippet: `${sec.heading}: ${snippetAround(sec.text, sec.text.split(" ").find((w) => normalizePersian(w).includes(found)) ?? "", 80)}`, depth });
    else hits.push({ url: pageUrl, host, kind: "text", snippet: snippetAround(ex.normalizedText, found), depth });
  }
  // links whose anchor or path contains the term (e.g. the "pytorch/" folder in a package mirror)
  const next: { url: string; depth: number; priority: number }[] = [];
  const same: typeof next = [];
  const other: typeof next = [];
  const seen = new Set<string>();
  for (const l of crawlable) {
    if (l.url === pageUrl || seen.has(l.url)) continue;
    seen.add(l.url);
    const nAnchor = normalizePersian(l.anchor);
    let nPath = "";
    try {
      nPath = normalizePersian(decodeURIComponent(new URL(l.url).pathname));
    } catch {
      nPath = normalizePersian(l.url);
    }
    const inLink = findTerm(nAnchor, variants) || findTerm(nPath, variants);
    if (inLink) {
      hits.push({ url: l.url, host: l.host, kind: "link", snippet: `${l.anchor || l.url} (در صفحه ${pageUrl})`, depth: depth + 1 });
      next.push({ url: l.url, depth: depth + 1, priority: 0 });
    } else if (l.host === host) same.push({ url: l.url, depth: depth + 1, priority: 2 });
    else other.push({ url: l.url, depth: depth + 1, priority: 3 });
  }
  const cap = opts.maxLinksPerPage ?? 150;
  next.push(...same.slice(0, cap), ...other.slice(0, Math.max(10, cap - same.length)));
  return { ok: true, hits, next, note: `indexed ${ex.wordCount} words, ${crawlable.length} links, ${hits.length} hits` };
}

/** Generic BFS loop. Stops when the frontier is empty, the page limit is reached or hooks.shouldStop(). */
export async function runCrawl(variants: string[], frontier: Frontier, sink: Sink, hooks: EngineHooks, settings: AppSettings, limits: { maxDepth: number; maxPages: number; alreadyScanned?: number; persistLog?: boolean; stopOnFirstHit?: boolean }): Promise<{ scanned: number; hits: number; reason: string }> {
  let scanned = limits.alreadyScanned ?? 0;
  let hits = 0;
  const persistLog = limits.persistLog ?? true;
  const workers = Math.max(1, Math.min(settings.concurrency, 6));
  let stopReason = "";
  let stopped = false;

  const worker = async () => {
    while (!stopped) {
      if (scanned >= limits.maxPages) {
        stopReason = `page limit ${limits.maxPages} reached`;
        break;
      }
      if (await hooks.shouldStop()) {
        stopReason = "paused";
        stopped = true;
        break;
      }
      const item = await frontier.claim();
      if (!item) break;
      if (item.depth > limits.maxDepth) {
        await frontier.finish(item.id, "skipped", "beyond max depth");
        continue;
      }
      if (await sink.isDeleted(item.host)) {
        await frontier.finish(item.id, "skipped", "deleted by user");
        continue;
      }
      scanned++;
      try {
        const r = await scanPage(item.url, item.depth, variants, sink, settings, { persistLog });
        for (const h of r.hits) {
          hits++;
          await hooks.onHit(h);
        }
        if (r.next.length && item.depth < limits.maxDepth) await frontier.push(r.next.map((n) => ({ ...n, parentUrl: item.url })));
        await frontier.finish(item.id, r.ok ? "done" : "failed", r.note);
        if (limits.stopOnFirstHit && hits > 0) {
          stopped = true;
          stopReason = "found";
        }
      } catch (e) {
        await frontier.finish(item.id, "failed", e instanceof Error ? e.message : String(e));
      }
      await hooks.onProgress(scanned, await frontier.queued(), `scanned ${scanned}, hits ${hits}`);
    }
  };
  await Promise.all(Array.from({ length: workers }, () => worker()));
  if (!stopReason) stopReason = (await frontier.queued()) === 0 ? "frontier exhausted" : "stopped";
  return { scanned, hits, reason: stopReason };
}

// ---------------------------------------------------------------------------
// DB-backed frontier + job runner (pause / resume / stop)
// ---------------------------------------------------------------------------
export class DbFrontier implements Frontier {
  constructor(private jobId: number) {}
  async push(items: { url: string; depth: number; priority: number; parentUrl?: string }[]) {
    if (!items.length) return 0;
    const rows = items
      .map((i) => ({ jobId: this.jobId, url: i.url, host: hostOf(i.url), depth: i.depth, priority: i.priority, parentUrl: i.parentUrl ?? null }))
      .filter((r) => r.host);
    const inserted = await db.insert(crawlFrontier).values(rows).onConflictDoNothing().returning({ id: crawlFrontier.id });
    return inserted.length;
  }
  async claim(): Promise<FrontierItem | null> {
    const rows = await db.execute(sql`
      UPDATE crawl_frontier SET state = 'claimed'
      WHERE id = (SELECT id FROM crawl_frontier WHERE job_id = ${this.jobId} AND state = 'queued'
                  ORDER BY priority ASC, depth ASC, id ASC LIMIT 1 FOR UPDATE SKIP LOCKED)
      RETURNING id, url, host, depth, priority, parent_url`);
    const r = (rows.rows?.[0] ?? null) as { id: number; url: string; host: string; depth: number; priority: number; parent_url: string | null } | null;
    return r ? { id: r.id, url: r.url, host: r.host, depth: r.depth, priority: r.priority, parentUrl: r.parent_url } : null;
  }
  async finish(id: number, state: "done" | "failed" | "skipped", note?: string) {
    await db.update(crawlFrontier).set({ state, note: note?.slice(0, 300) ?? null }).where(eq(crawlFrontier.id, id));
  }
  async queued() {
    const r = await db.select({ c: sql<number>`count(*)::int` }).from(crawlFrontier).where(and(eq(crawlFrontier.jobId, this.jobId), eq(crawlFrontier.state, "queued")));
    return r[0]?.c ?? 0;
  }
  async resetClaimed() {
    await db.update(crawlFrontier).set({ state: "queued" }).where(and(eq(crawlFrontier.jobId, this.jobId), eq(crawlFrontier.state, "claimed")));
  }
}

export class MemoryFrontier implements Frontier {
  private items: (FrontierItem & { state: string; note?: string })[] = [];
  private seq = 0;
  async push(items: { url: string; depth: number; priority: number; parentUrl?: string }[]) {
    let n = 0;
    for (const i of items) {
      if (this.items.some((x) => x.url === i.url)) continue;
      this.items.push({ id: ++this.seq, url: i.url, host: hostOf(i.url), depth: i.depth, priority: i.priority, parentUrl: i.parentUrl, state: "queued" });
      n++;
    }
    return n;
  }
  async claim() {
    const q = this.items.filter((x) => x.state === "queued").sort((a, b) => a.priority - b.priority || a.depth - b.depth || a.id - b.id)[0];
    if (!q) return null;
    q.state = "claimed";
    return q;
  }
  async finish(id: number, state: string, note?: string) {
    const it = this.items.find((x) => x.id === id);
    if (it) {
      it.state = state;
      it.note = note;
    }
  }
  async queued() {
    return this.items.filter((x) => x.state === "queued").length;
  }
  all() {
    return this.items;
  }
}

const g = globalThis as typeof globalThis & { __jobRunners?: Map<number, boolean> };
g.__jobRunners ??= new Map();

export function isJobRunning(jobId: number) {
  return g.__jobRunners!.get(jobId) === true;
}

/** Start (or resume) a job loop in the background. Safe to call twice. */
export function startJobRunner(jobId: number, sink: Sink): void {
  if (g.__jobRunners!.get(jobId)) return;
  g.__jobRunners!.set(jobId, true);
  void (async () => {
    try {
      const [job] = await db.select().from(searchJobs).where(eq(searchJobs.id, jobId));
      if (!job) return;
      const settings = await getAllSettings();
      const frontier = new DbFrontier(jobId);
      await frontier.resetClaimed();
      await db.update(searchJobs).set({ status: "running", updatedAt: new Date() }).where(eq(searchJobs.id, jobId));
      const variants = termVariants(job.term);
      const hooks: EngineHooks = {
        onHit: async (h) => {
          const ins = await db.insert(searchHits).values({ jobId, url: h.url, host: h.host, kind: h.kind, snippet: h.snippet.slice(0, 500), depth: h.depth }).onConflictDoNothing().returning({ id: searchHits.id });
          if (ins.length) await db.update(searchJobs).set({ hitsCount: sql`${searchJobs.hitsCount} + 1`, updatedAt: new Date() }).where(eq(searchJobs.id, jobId));
        },
        onProgress: async (scanned, queued, message) => {
          await db.update(searchJobs).set({ pagesScanned: scanned, pagesQueued: queued, lastMessage: message, updatedAt: new Date() }).where(eq(searchJobs.id, jobId));
        },
        shouldStop: async () => {
          const [j] = await db.select({ status: searchJobs.status }).from(searchJobs).where(eq(searchJobs.id, jobId));
          return !j || j.status === "paused" || j.status === "stopped";
        },
      };
      const res = await runCrawl(variants, frontier, sink, hooks, settings, { maxDepth: job.maxDepth, maxPages: job.maxPages, alreadyScanned: job.pagesScanned });
      const [j] = await db.select({ status: searchJobs.status, hits: searchJobs.hitsCount }).from(searchJobs).where(eq(searchJobs.id, jobId));
      if (j && j.status !== "paused" && j.status !== "stopped") {
        const message = j.hits > 0 ? `پیدا شد در ${j.hits} نشانی (پس از اسکن ${res.scanned} صفحه)` : `در ${res.scanned} صفحهٔ اسکن‌شده پیدا نشد (${res.reason})`;
        await db.update(searchJobs).set({ status: "done", pagesScanned: res.scanned, lastMessage: message, updatedAt: new Date() }).where(eq(searchJobs.id, jobId));
      } else if (j) {
        await db.update(searchJobs).set({ pagesScanned: res.scanned, updatedAt: new Date() }).where(eq(searchJobs.id, jobId));
      }
    } catch (e) {
      await db.update(searchJobs).set({ status: "error", lastMessage: e instanceof Error ? e.message : String(e), updatedAt: new Date() }).where(eq(searchJobs.id, jobId));
    } finally {
      g.__jobRunners!.set(jobId, false);
    }
  })();
}
