import { db } from "@/db";
import {
  sites,
  pages,
  links,
  tags,
  overrides,
  crawlJobs,
  dictionary,
} from "@/db/schema";
import { eq, and, sql } from "drizzle-orm";
import { fetchWithResolvers, type FetchFn } from "./fetcher";
import { getSettings } from "./settings";
import { normalizePersian } from "./normalize";
import { getAutomaton } from "./aho";
import crypto from "node:crypto";

/* ------------------------------------------------------------------ */
/* Link + text extraction (katana-style BFS, trafilatura-style text)   */
/* ------------------------------------------------------------------ */

const ASSET_RE = /\.(css|js|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|mp4|mp3|pdf|zip)(\?|$)/i;

export function extractLinks(
  html: string,
  baseUrl: string,
): { url: string; domain: string }[] {
  const out = new Map<string, { url: string; domain: string }>();
  const re = /href\s*=\s*["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const raw = m[1].trim();
    if (
      !raw ||
      raw.startsWith("#") ||
      raw.startsWith("mailto:") ||
      raw.startsWith("tel:") ||
      raw.startsWith("javascript:") ||
      raw.startsWith("data:")
    ) {
      continue;
    }
    try {
      const abs = new URL(raw, baseUrl);
      if (abs.protocol !== "http:" && abs.protocol !== "https:") continue;
      abs.hash = "";
      const url = abs.toString();
      if (ASSET_RE.test(url)) continue;
      if (!out.has(url)) out.set(url, { url, domain: abs.hostname });
    } catch {
      /* ignore malformed */
    }
  }
  return [...out.values()];
}

export function extractTitle(html: string): string {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? decodeEntities(m[1]).replace(/\s+/g, " ").trim().slice(0, 300) : "";
}

/** Readability-style extraction: drop boilerplate, keep the main text. */
export function extractText(html: string): string {
  let h = html;
  h = h.replace(/<script[\s\S]*?<\/script>/gi, " ");
  h = h.replace(/<style[\s\S]*?<\/style>/gi, " ");
  h = h.replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");
  h = h.replace(/<template[\s\S]*?<\/template>/gi, " ");
  h = h.replace(/<!--[\s\S]*?-->/g, " ");
  // Prefer <main>/<article> content when present.
  const main = h.match(/<(main|article)[^>]*>([\s\S]*?)<\/\1>/i);
  if (main) h = main[2];
  h = h.replace(/<br\s*\/?>/gi, "\n");
  h = h.replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, "\n");
  h = h.replace(/<[^>]+>/g, " ");
  h = decodeEntities(h);
  return h
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 1)
    .join("\n")
    .slice(0, 200_000);
}

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, n) =>
      String.fromCodePoint(parseInt(n, 16)),
    );
}

export function makeSnippet(text: string, normTerm: string, radius = 90): string {
  const norm = normalizePersian(text);
  const idx = norm.indexOf(normTerm);
  if (idx === -1) return text.slice(0, 180);
  const start = Math.max(0, idx - radius);
  const end = Math.min(text.length, idx + normTerm.length + radius);
  return (start > 0 ? "…" : "") + text.slice(start, end).trim() + (end < text.length ? "…" : "");
}

/* ------------------------------------------------------------------ */
/* Store interface (DB in production, in-memory for acceptance tests)  */
/* ------------------------------------------------------------------ */

export interface FoundHit {
  url: string;
  title: string;
  snippet: string;
}

export interface CrawlStore {
  hasPage(url: string): Promise<boolean>;
  savePage(p: {
    url: string;
    title: string;
    text: string;
    normText: string;
    depth: number;
    statusCode: number;
    contentHash: string;
  }): Promise<number>;
  addLinks(
    fromPageId: number | null,
    ls: { toUrl: string; domain: string; depth: number }[],
  ): Promise<void>;
  nextLink(): Promise<{ id: number; toUrl: string; depth: number } | null>;
  markFollowed(id: number): Promise<void>;
  ensureSite(url: string, source: string): Promise<number>;
  tagPage(siteId: number, normText: string): Promise<void>;
  instantSearch(normTerm: string): Promise<FoundHit[]>;
}

/* ------------------------- DB-backed store ------------------------ */

async function loadDictionary() {
  const rows = await db
    .select()
    .from(dictionary)
    .where(eq(dictionary.active, true));
  return rows;
}

export async function tagTextForSite(siteId: number, normText: string) {
  const dict = await loadDictionary();
  if (!dict.length) return;
  const ac = getAutomaton(dict);
  const hits = ac.search(normText);
  if (!hits.size) return;
  const siteRows = await db.select().from(sites).where(eq(sites.id, siteId));
  if (!siteRows.length) return;
  const domain = siteRows[0].domain;
  const suppressed = new Set<string>();
  const ovs = await db
    .select()
    .from(overrides)
    .where(eq(overrides.kind, "wrong_tag"));
  for (const o of ovs) {
    if (
      (o.siteId === siteId || (o.domain && o.domain === domain)) &&
      o.normalized
    ) {
      suppressed.add(o.normalized);
    }
  }
  for (const [idx, count] of hits) {
    const entry = dict[idx];
    if (!entry || suppressed.has(entry.normalized)) continue;
    await db
      .insert(tags)
      .values({
        siteId,
        keyword: entry.word,
        normalized: entry.normalized,
        hits: count,
      })
      .onConflictDoUpdate({
        target: [tags.siteId, tags.normalized],
        set: { hits: sql`${tags.hits} + ${count}` },
      });
  }
}

export class DbCrawlStore implements CrawlStore {
  async hasPage(url: string) {
    const rows = await db
      .select({ id: pages.id })
      .from(pages)
      .where(eq(pages.url, url));
    return rows.length > 0;
  }

  async savePage(p: {
    url: string;
    title: string;
    text: string;
    normText: string;
    depth: number;
    statusCode: number;
    contentHash: string;
  }) {
    const siteId = await this.ensureSite(p.url, "crawl");
    const rows = await db
      .insert(pages)
      .values({
        url: p.url,
        siteId,
        title: p.title,
        text: p.text,
        normText: p.normText,
        tsv: sql`to_tsvector('simple', ${p.normText})`,
        depth: p.depth,
        statusCode: p.statusCode,
        contentHash: p.contentHash,
      })
      .onConflictDoUpdate({
        target: pages.url,
        set: {
          title: p.title,
          text: p.text,
          normText: p.normText,
          tsv: sql`to_tsvector('simple', ${p.normText})`,
          depth: p.depth,
          statusCode: p.statusCode,
          contentHash: p.contentHash,
          crawledAt: new Date(),
        },
      })
      .returning({ id: pages.id });
    return rows[0].id;
  }

  async addLinks(
    fromPageId: number | null,
    ls: { toUrl: string; domain: string; depth: number }[],
  ) {
    for (const l of ls) {
      await db
        .insert(links)
        .values({
          fromPageId,
          toUrl: l.toUrl,
          domain: l.domain,
          depth: l.depth,
        })
        .onConflictDoNothing();
    }
  }

  async nextLink() {
    const rows = await db
      .select()
      .from(links)
      .where(eq(links.followed, false))
      .orderBy(links.id)
      .limit(1);
    if (!rows.length) return null;
    return { id: rows[0].id, toUrl: rows[0].toUrl, depth: rows[0].depth };
  }

  async markFollowed(id: number) {
    await db.update(links).set({ followed: true }).where(eq(links.id, id));
  }

  async ensureSite(url: string, source: string) {
    let origin: string;
    let domain: string;
    try {
      const u = new URL(url);
      origin = `${u.protocol}//${u.host}/`;
      domain = u.hostname;
    } catch {
      origin = url;
      domain = url;
    }
    const rows = await db
      .insert(sites)
      .values({ url: origin, domain, source })
      .onConflictDoNothing()
      .returning({ id: sites.id });
    if (rows.length) return rows[0].id;
    const existing = await db
      .select({ id: sites.id })
      .from(sites)
      .where(eq(sites.url, origin));
    return existing[0].id;
  }

  async tagPage(siteId: number, normText: string) {
    await tagTextForSite(siteId, normText);
  }

  async instantSearch(normTerm: string): Promise<FoundHit[]> {
    const rows = await db
      .select({
        url: pages.url,
        title: pages.title,
        text: pages.text,
        siteDeleted: sites.deleted,
      })
      .from(pages)
      .leftJoin(sites, eq(pages.siteId, sites.id))
      .where(
        and(
          sql`${pages.tsv} @@ plainto_tsquery('simple', ${normTerm})`,
          sql`(${sites.deleted} IS NULL OR ${sites.deleted} = false)`,
        ),
      )
      .limit(20);
    const hits: FoundHit[] = [];
    for (const r of rows) {
      hits.push({
        url: r.url,
        title: r.title ?? "",
        snippet: makeSnippet(r.text, normTerm),
      });
    }
    if (!hits.length) {
      // Fallback: exact normalized substring (Persian tokenization safety).
      const rows2 = await db
        .select({
          url: pages.url,
          title: pages.title,
          text: pages.text,
        })
        .from(pages)
        .leftJoin(sites, eq(pages.siteId, sites.id))
        .where(
          and(
            sql`${pages.normText} ILIKE ${"%" + normTerm + "%"}`,
            sql`(${sites.deleted} IS NULL OR ${sites.deleted} = false)`,
          ),
        )
        .limit(20);
      for (const r of rows2) {
        hits.push({
          url: r.url,
          title: r.title ?? "",
          snippet: makeSnippet(r.text, normTerm),
        });
      }
    }
    return hits;
  }
}

/* ------------------------------ Bertina ---------------------------- */

export async function fetchBertinaResults(
  term: string,
  fetchFn: FetchFn,
  resolvers: string[],
  timeoutMs: number,
): Promise<string[]> {
  const url = `https://search.bertina.ir/search?q=${encodeURIComponent(term)}`;
  const res = await fetchFn(url, {
    resolvers,
    timeoutMs,
    purpose: "bertina",
  });
  if (!res.ok || !res.body) return [];
  const found = extractLinks(res.body, res.finalUrl);
  const urls = found
    .map((l) => l.url)
    .filter((u) => !u.includes("bertina.ir"))
    .slice(0, 20);
  return [...new Set(urls)];
}

/* --------------------------- Crawl core ---------------------------- */

export interface CrawlCoreOptions {
  term: string;
  depthLimit: number;
  pageLimit: number;
  delayMs: number;
  fetchFn: FetchFn;
  resolvers: string[];
  timeoutMs: number;
  store: CrawlStore;
  seeds: string[];
  isPaused: () => Promise<boolean>;
  isCancelled: () => Promise<boolean>;
  onProgress?: (scanned: number) => Promise<void>;
}

export interface CrawlCoreResult {
  found: FoundHit | null;
  pagesScanned: number;
  message: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function crawlCore(
  opts: CrawlCoreOptions,
): Promise<CrawlCoreResult> {
  const normTerm = normalizePersian(opts.term);
  let scanned = 0;

  // Seed the frontier.
  await opts.store.addLinks(
    null,
    opts.seeds.map((u) => {
      let domain = u;
      try {
        domain = new URL(u).hostname;
      } catch {
        /* keep raw */
      }
      return { toUrl: u, domain, depth: 0 };
    }),
  );

  while (scanned < opts.pageLimit) {
    if (await opts.isCancelled()) {
      return { found: null, pagesScanned: scanned, message: "cancelled" };
    }
    while (await opts.isPaused()) {
      await sleep(1000);
      if (await opts.isCancelled()) {
        return { found: null, pagesScanned: scanned, message: "cancelled" };
      }
    }
    const link = await opts.store.nextLink();
    if (!link) break;
    if (link.depth > opts.depthLimit) {
      await opts.store.markFollowed(link.id);
      continue;
    }
    if (await opts.store.hasPage(link.toUrl)) {
      await opts.store.markFollowed(link.id);
      continue;
    }
    await opts.store.markFollowed(link.id);
    const res = await opts.fetchFn(link.toUrl, {
      resolvers: opts.resolvers,
      timeoutMs: opts.timeoutMs,
      purpose: "crawl",
    });
    scanned++;
    if (opts.onProgress) await opts.onProgress(scanned);
    if (!res.ok || !res.body) continue;
    const contentType = String(res.headers["content-type"] ?? "");
    if (!contentType.includes("html") && !res.body.includes("<")) continue;

    const text = extractText(res.body);
    const title = extractTitle(res.body);
    const normText = normalizePersian(text);
    const contentHash = crypto
      .createHash("sha256")
      .update(res.body)
      .digest("hex")
      .slice(0, 32);
    const pageId = await opts.store.savePage({
      url: res.finalUrl || link.toUrl,
      title,
      text,
      normText,
      depth: link.depth,
      statusCode: res.status,
      contentHash,
    });
    const siteId = await opts.store.ensureSite(res.finalUrl || link.toUrl, "crawl");
    // While crawling for one term, index everything else seen.
    await opts.store.tagPage(siteId, normText);

    if (normTerm && normText.includes(normTerm)) {
      return {
        found: {
          url: res.finalUrl || link.toUrl,
          title,
          snippet: makeSnippet(text, normTerm),
        },
        pagesScanned: scanned,
        message: "found",
      };
    }

    const outLinks = extractLinks(res.body, res.finalUrl || link.toUrl);
    await opts.store.addLinks(
      pageId,
      outLinks.map((l) => ({
        toUrl: l.url,
        domain: l.domain,
        depth: link.depth + 1,
      })),
    );
    if (opts.delayMs > 0) await sleep(opts.delayMs);
  }
  return {
    found: null,
    pagesScanned: scanned,
    message: `not-found-in-${scanned}-pages`,
  };
}

/* --------------------- DB-backed job runner ------------------------ */

export async function runCrawlJob(jobId: number): Promise<void> {
  const rows = await db
    .select()
    .from(crawlJobs)
    .where(eq(crawlJobs.id, jobId));
  if (!rows.length) return;
  const job = rows[0];
  const settings = await getSettings();
  const store = new DbCrawlStore();
  const normTerm = normalizePersian(job.term);

  // 1) Search the database first — instant answers from previous crawls.
  const instant = await store.instantSearch(normTerm);
  if (instant.length) {
    await db
      .update(crawlJobs)
      .set({
        status: "done",
        found: instant,
        pagesScanned: 0,
        message: `found-in-database:${instant.length}`,
        updatedAt: new Date(),
      })
      .where(eq(crawlJobs.id, jobId));
    return;
  }

  // 2) Bertina results + initial links (working sites) as seeds.
  const bertinaUrls = await fetchBertinaResults(
    job.term,
    fetchWithResolvers,
    settings.resolvers,
    settings.requestTimeoutMs,
  );
  const workingSites = await db
    .select({ url: sites.url })
    .from(sites)
    .where(and(eq(sites.status, "working"), eq(sites.deleted, false)))
    .limit(50);
  const seeds = [
    ...bertinaUrls,
    ...workingSites.map((s) => s.url),
  ].slice(0, 70);

  const result = await crawlCore({
    term: job.term,
    depthLimit: job.depthLimit,
    pageLimit: job.pageLimit,
    delayMs: settings.crawlDelayMs,
    fetchFn: fetchWithResolvers,
    resolvers: settings.resolvers,
    timeoutMs: settings.requestTimeoutMs,
    store,
    seeds,
    isPaused: async () => {
      const r = await db
        .select({ status: crawlJobs.status })
        .from(crawlJobs)
        .where(eq(crawlJobs.id, jobId));
      return r[0]?.status === "paused";
    },
    isCancelled: async () => {
      const r = await db
        .select({ status: crawlJobs.status })
        .from(crawlJobs)
        .where(eq(crawlJobs.id, jobId));
      return r[0]?.status === "cancelled";
    },
    onProgress: async (scanned) => {
      await db
        .update(crawlJobs)
        .set({ pagesScanned: scanned, updatedAt: new Date() })
        .where(eq(crawlJobs.id, jobId));
    },
  });

  const finalStatus =
    result.message === "cancelled" ? "cancelled" : "done";
  await db
    .update(crawlJobs)
    .set({
      status: finalStatus,
      found: result.found ? [result.found] : [],
      pagesScanned: result.pagesScanned,
      message: result.found
        ? "found"
        : `not-found-in-${result.pagesScanned}-pages`,
      updatedAt: new Date(),
    })
    .where(eq(crawlJobs.id, jobId));
}
