// Instant search over what has already been scanned. Never claims a site lacks
// a term beyond what was scanned: the response carries the scanned-page count.
import { db } from "@/db";
import { pages, sites, tags, searchHits, searchJobs, userOverrides } from "@/db/schema";
import { and, desc, eq, inArray, or, sql, ilike } from "drizzle-orm";
import { normalizePersian, snippetAround } from "@/lib/text/normalize";
import { termVariants } from "@/lib/crawl/engine";

export interface SiteResult {
  id: number;
  host: string;
  status: string;
  manualStatus: string | null;
  bestUrl: string | null;
  title: string | null;
  flags: string[];
  lastReason: string | null;
  lastLoadMs: number | null;
  lastCheckedAt: string | null;
  tags: string[];
}

export interface PageResult {
  id: number;
  url: string;
  host: string;
  title: string | null;
  snippet: string;
  siteStatus: string;
  fetchedAt: string;
}

export interface SearchResponse {
  term: string;
  normalized: string;
  scannedPages: number;
  sites: SiteResult[];
  pages: PageResult[];
  hits: { url: string; host: string; kind: string; snippet: string | null; jobId: number; jobStatus: string }[];
  previousJobs: { id: number; status: string; pagesScanned: number; hitsCount: number; lastMessage: string | null; createdAt: string }[];
}

const VISIBLE = ["working", "unknown"];

export async function instantSearch(term: string, limit = 50): Promise<SearchResponse> {
  const normalized = normalizePersian(term);
  const variants = termVariants(term);
  const [{ scanned }] = await db.select({ scanned: sql<number>`count(*)::int` }).from(pages);
  const deletedRows = await db.select({ t: userOverrides.target }).from(userOverrides).where(eq(userOverrides.kind, "delete"));
  const deleted = new Set(deletedRows.map((r) => r.t));

  // sites: host / title / tag match, only working+unknown (manual "working" wins)
  const siteRows = await db
    .select()
    .from(sites)
    .where(
      and(
        eq(sites.deleted, false),
        or(inArray(sites.status, VISIBLE), eq(sites.manualStatus, "working")),
        or(ilike(sites.host, `%${normalized}%`), ilike(sites.title, `%${normalized}%`), sql`${sites.host} IN (SELECT host FROM tags WHERE tag = ${normalized} OR tag ILIKE ${"%" + normalized + "%"})`),
      ),
    )
    .orderBy(sql`${sites.lastCheckedAt} DESC NULLS LAST`)
    .limit(limit);
  const hosts = siteRows.map((s) => s.host);
  const tagRows = hosts.length ? await db.select({ host: tags.host, tag: tags.tag, hits: sql<number>`sum(${tags.hits})::int` }).from(tags).where(inArray(tags.host, hosts)).groupBy(tags.host, tags.tag) : [];
  const suppressed = await db.select({ target: userOverrides.target, value: userOverrides.value }).from(userOverrides).where(eq(userOverrides.kind, "wrong_tag"));
  const sup = new Set(suppressed.map((s) => `${s.target}|${s.value}`));
  const tagMap = new Map<string, { tag: string; hits: number }[]>();
  for (const t of tagRows) {
    if (sup.has(`${t.host}|${t.tag}`)) continue;
    const arr = tagMap.get(t.host) ?? [];
    arr.push({ tag: t.tag, hits: t.hits });
    tagMap.set(t.host, arr);
  }

  // pages: exact substring (trigram) + FTS, joined to visible sites
  const conds = variants.map((v) => ilike(pages.normalizedText, `%${v}%`));
  const pageRows = await db
    .select({ id: pages.id, url: pages.url, host: pages.host, title: pages.title, normalizedText: pages.normalizedText, fetchedAt: pages.fetchedAt, siteStatus: sites.status, manual: sites.manualStatus })
    .from(pages)
    .leftJoin(sites, eq(pages.siteId, sites.id))
    .where(and(or(...conds, sql`to_tsvector('simple', ${pages.normalizedText}) @@ plainto_tsquery('simple', ${normalized})`), or(inArray(sites.status, VISIBLE), eq(sites.manualStatus, "working"), sql`${sites.id} IS NULL`)))
    .orderBy(desc(pages.fetchedAt))
    .limit(limit);

  // hits from earlier deep searches for the same term
  const jobs = await db.select().from(searchJobs).where(eq(searchJobs.normalizedTerm, normalized)).orderBy(desc(searchJobs.createdAt)).limit(5);
  const hitRows = jobs.length
    ? await db
        .select({ url: searchHits.url, host: searchHits.host, kind: searchHits.kind, snippet: searchHits.snippet, jobId: searchHits.jobId })
        .from(searchHits)
        .where(inArray(searchHits.jobId, jobs.map((j) => j.id)))
        .orderBy(desc(searchHits.createdAt))
        .limit(200)
    : [];
  const jobStatus = new Map(jobs.map((j) => [j.id, j.status]));

  return {
    term,
    normalized,
    scannedPages: scanned,
    sites: siteRows
      .filter((s) => !deleted.has(s.host))
      .map((s) => ({
        id: s.id,
        host: s.host,
        status: s.manualStatus === "working" ? "working" : s.status,
        manualStatus: s.manualStatus,
        bestUrl: s.bestUrl,
        title: s.title,
        flags: s.flags,
        lastReason: s.lastReason,
        lastLoadMs: s.lastLoadMs,
        lastCheckedAt: s.lastCheckedAt?.toISOString() ?? null,
        tags: (tagMap.get(s.host) ?? []).sort((a, b) => b.hits - a.hits).slice(0, 8).map((t) => t.tag),
      })),
    pages: pageRows
      .filter((p) => !deleted.has(p.host.replace(/^www\./, "")))
      .map((p) => ({
        id: p.id,
        url: p.url,
        host: p.host,
        title: p.title,
        snippet: snippetAround(p.normalizedText, variants.find((v) => p.normalizedText.includes(v)) ?? normalized),
        siteStatus: p.manual === "working" ? "working" : (p.siteStatus ?? "unverified"),
        fetchedAt: p.fetchedAt.toISOString(),
      })),
    hits: hitRows.filter((h) => !deleted.has(h.host.replace(/^www\./, ""))).map((h) => ({ ...h, jobStatus: jobStatus.get(h.jobId) ?? "?" })),
    previousJobs: jobs.map((j) => ({ id: j.id, status: j.status, pagesScanned: j.pagesScanned, hitsCount: j.hitsCount, lastMessage: j.lastMessage, createdAt: j.createdAt.toISOString() })),
  };
}

/** Seed URLs for a new deep-search job: DB matches, Bertina, directory sources, then other verified sites. */
export async function seedUrlsForJob(term: string, maxPages: number): Promise<{ url: string; priority: number; depth: number }[]> {
  const normalized = normalizePersian(term);
  const out = new Map<string, { url: string; priority: number; depth: number }>();
  const add = (url: string | null, priority: number) => {
    if (url && !out.has(url)) out.set(url, { url, priority, depth: 0 });
  };
  const matching = await db
    .select({ bestUrl: sites.bestUrl, host: sites.host })
    .from(sites)
    .where(and(eq(sites.deleted, false), or(inArray(sites.status, VISIBLE), eq(sites.manualStatus, "working")), or(ilike(sites.host, `%${normalized}%`), ilike(sites.title, `%${normalized}%`), sql`${sites.host} IN (SELECT host FROM tags WHERE tag ILIKE ${"%" + normalized + "%"})`)))
    .limit(50);
  for (const m of matching) add(m.bestUrl ?? `https://${m.host}/`, 1);
  const dirs = await db.select({ url: pages.url }).from(pages).where(eq(pages.depth, 0)).limit(50);
  for (const d of dirs) add(d.url, 2);
  const verified = await db
    .select({ bestUrl: sites.bestUrl, host: sites.host })
    .from(sites)
    .where(and(eq(sites.deleted, false), or(inArray(sites.status, VISIBLE), eq(sites.manualStatus, "working"))))
    .orderBy(sql`${sites.lastCheckedAt} DESC NULLS LAST`)
    .limit(Math.max(20, Math.min(maxPages, 200)));
  for (const v of verified) add(v.bestUrl ?? `https://${v.host}/`, 4);
  return Array.from(out.values());
}
