import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { and, count, desc, eq, inArray, like, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  checkHistory, frontier, hits, jobs, links, pages, sites, sources, STATUSES, tags, userOverrides, type Status,
} from "@/db/schema";
import { readGuard } from "./guard";
import { RUN } from "./paths";
import { loadSettings } from "./settings";
import { makeTerm, mentions } from "./text";
import type { Check, JobView, OverrideRow, Overview, PageHit, SearchResult, SiteGroup, SiteList, SourceRow } from "./types";

const VISIBLE: Status[] = ["working", "unknown"];
const KIND_ORDER = ["url", "title", "section", "file", "text", "words", "site", "link"];

const split = (value: string) => value.split(",").filter(Boolean);

function decodeURIComponentSafe(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

export async function overview(): Promise<Overview> {
  const [guard, rows, [{ n }]] = await Promise.all([
    readGuard(),
    db.select({ status: sites.status, n: count() }).from(sites).groupBy(sites.status),
    db.select({ n: count() }).from(pages),
  ]);
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>;
  for (const row of rows) counts[row.status] = row.n;
  return { guard, counts, pages: n };
}

export async function jobView(id: number): Promise<JobView | null> {
  const [job] = await db.select().from(jobs).where(eq(jobs.id, id));
  if (!job) return null;
  const [rungs, found, settings] = await Promise.all([
    db.select({
      depth: frontier.depth,
      opened: sql<number>`sum(${frontier.state} = 2)`,
      waiting: sql<number>`sum(${frontier.state} = 0)`,
      failed: sql<number>`sum(${frontier.state} IN (3, 4))`,
      below: sql<number>`sum(${frontier.state} = 5)`,
    }).from(frontier).where(eq(frontier.jobId, id)).groupBy(frontier.depth).orderBy(frontier.depth),
    db.select({ depth: hits.depth, n: count() }).from(hits)
      .where(and(eq(hits.jobId, id), sql`${hits.kind} <> 'link'`)).groupBy(hits.depth),
    loadSettings(),
  ]);
  let live: JobView["live"] = null;
  if (job.state === "running") {
    try {
      live = JSON.parse(await readFile(join(RUN, `job-${id}.json`), "utf8"));
    } catch {
      // the crawler has not written yet
    }
  }
  const params = JSON.parse(job.params) as Partial<JobView["limits"]>;
  return {
    id: job.id, term: job.term, state: job.state, want: job.want, phase: job.phase, pages: job.pages, hits: job.hits,
    maxDepth: job.maxDepth, message: job.message, createdAt: job.createdAt, finishedAt: job.finishedAt, live,
    limits: {
      max_depth: params.max_depth ?? Number(settings.max_depth),
      max_pages: params.max_pages ?? Number(settings.max_pages),
      stop_after_hits: params.stop_after_hits ?? Number(settings.stop_after_hits),
    },
    below: rungs.reduce((sum, r) => sum + r.below, 0),
    ladder: rungs.filter((r) => r.opened + r.waiting + r.failed > 0).map((r) => ({ ...r, hits: found.find((f) => f.depth === r.depth)?.n ?? 0 })),
  };
}

export async function search(raw: string): Promise<SearchResult | null> {
  const term = makeTerm(raw);
  if (!term) return null;
  const match = sql`pages_fts MATCH ${term.fts}`;
  const onIndex = sql`pages_fts.rowid = ${pages.id}`;
  const rough = `%${term.phrase.replaceAll(" ", "%")}%`;
  const byLabel = or(like(sites.host, rough), like(sites.title, rough), sql`${sites.id} IN (SELECT site_id FROM tags WHERE tag = ${term.phrase})`)!;

  const siteColumns = {
    id: sites.id, host: sites.host, title: sites.title, url: sites.url, status: sites.status,
    reason: sites.reason, flags: sites.flags, loadMs: sites.loadMs, checkedAt: sites.checkedAt,
  };
  const [found, [scope], [totals], byName, [unverified], pending, recent, files] = await Promise.all([
    db.select({
      site: siteColumns, id: pages.id, url: pages.url, title: pages.title, depth: pages.depth, fetchedAt: pages.fetchedAt,
      headings: sql<string>`pages_fts.headings`,
      path: sql<string>`pages_fts.path`,
      snippet: sql<string>`snippet(pages_fts, 2, char(1), char(2), '…', 28)`,
    }).from(pages).innerJoin(sql`pages_fts`, onIndex).innerJoin(sites, eq(sites.id, pages.siteId))
      .where(and(match, inArray(sites.status, VISIBLE)))
      .orderBy(sql`bm25(pages_fts, 10.0, 5.0, 1.0, 1.0, 8.0)`).limit(400),
    db.select({ pages: count(), sites: sql<number>`count(distinct ${pages.siteId})`, truncated: sql<number>`coalesce(sum(${pages.truncated}), 0)` }).from(pages),
    db.select({ all: count(), shown: sql<number>`coalesce(sum(${sites.status} IN ('working','unknown')), 0)` })
      .from(pages).innerJoin(sql`pages_fts`, onIndex).innerJoin(sites, eq(sites.id, pages.siteId)).where(match),
    db.select(siteColumns).from(sites).where(and(inArray(sites.status, VISIBLE), byLabel)).orderBy(desc(sites.priority)).limit(30),
    db.select({ n: count() }).from(sites).where(and(eq(sites.status, "unverified"), byLabel)),
    db.select({ url: links.url, anchor: links.anchor, from: pages.url }).from(links)
      .innerJoin(sql`links_fts`, sql`links_fts.rowid = ${links.id}`).innerJoin(pages, eq(pages.id, links.pageId))
      .where(and(sql`links_fts MATCH ${term.fts}`, eq(links.kind, "page"), sql`${links.url} NOT IN (SELECT url FROM pages)`))
      .limit(12),
    db.select({ id: jobs.id, term: jobs.term }).from(jobs).where(eq(jobs.kind, "search")).orderBy(desc(jobs.id)).limit(200),
    // files are never opened, so their names live only in the links of a page
    db.select({
      site: siteColumns, id: pages.id, url: pages.url, title: pages.title, depth: pages.depth, fetchedAt: pages.fetchedAt, file: links.url,
    }).from(links).innerJoin(sql`links_fts`, sql`links_fts.rowid = ${links.id}`).innerJoin(pages, eq(pages.id, links.pageId))
      .innerJoin(sites, eq(sites.id, pages.siteId))
      .where(and(sql`links_fts MATCH ${term.fts}`, eq(links.kind, "file"), inArray(sites.status, VISIBLE))).limit(500),
  ]);
  const known = new Set(found.map((f) => f.id));
  const listings = new Map<number, (typeof files)[number] & { names: string[] }>();
  for (const row of files) {
    if (known.has(row.id)) continue;
    const entry = listings.get(row.id) ?? { ...row, names: [] };
    if (entry.names.length < 4) entry.names.push(decodeURIComponentSafe(row.file.split("?")[0].split("/").pop() ?? ""));
    listings.set(row.id, entry);
  }

  const same = recent.filter((j) => makeTerm(j.term)?.phrase === term.phrase).map((j) => j.id);
  const exact = same.length ? await db.select().from(hits).where(inArray(hits.jobId, same)) : [];
  const pageIds = [...found.map((f) => f.id), ...listings.keys()];
  const siteIds = [...new Set([...found, ...listings.values()].map((f) => f.site.id).concat(byName.map((s) => s.id)))];
  const [pageTags, siteTags] = await Promise.all([
    pageIds.length ? db.select().from(tags).where(inArray(tags.pageId, pageIds)).orderBy(desc(tags.score)) : [],
    siteIds.length
      ? db.select({ siteId: tags.siteId, tag: tags.tag, total: sql<number>`sum(${tags.score})` }).from(tags)
        .where(inArray(tags.siteId, siteIds)).groupBy(tags.siteId, tags.tag).orderBy(sql`3 desc`)
      : [],
  ]);

  const groups = new Map<number, SiteGroup>();
  const group = (site: (typeof byName)[number]) => {
    let entry = groups.get(site.id);
    if (!entry) {
      entry = { ...site, flags: split(site.flags), tags: siteTags.filter((t) => t.siteId === site.id).slice(0, 8).map((t) => t.tag), pages: [], total: 0 };
      groups.set(site.id, entry);
    }
    return entry;
  };
  const add = (row: Pick<(typeof found)[number], "site" | "id" | "url" | "title" | "depth" | "fetchedAt">, snippet: string, guess: string) => {
    const hit = exact.find((h) => h.pageUrl === row.url);
    const entry = group(row.site);
    entry.total += 1;
    const page: PageHit = {
      id: row.id, url: row.url, open: hit?.url ?? row.url, title: row.title, snippet, kind: hit?.kind ?? guess, depth: hit?.depth ?? row.depth,
      fetchedAt: row.fetchedAt, tags: pageTags.filter((t) => t.pageId === row.id).slice(0, 8).map((t) => t.tag),
      trail: hit ? (JSON.parse(hit.trail) as string[]) : [],
    };
    entry.pages.push(page);
  };
  for (const row of found) {
    add(row, row.snippet, mentions(term, row.path.split("?")[0]) ? "url" : mentions(term, `${row.title} ${row.headings}`) ? "title" : "text");
  }
  for (const row of listings.values()) add(row, row.names.join("\n"), "file");
  for (const site of byName) group(site);
  const place = (kind: string) => KIND_ORDER.indexOf(kind);
  for (const entry of groups.values()) entry.pages.sort((a, b) => place(a.kind) - place(b.kind));
  const ordered = [...groups.values()].sort((a, b) => place(a.pages[0]?.kind ?? "site") - place(b.pages[0]?.kind ?? "site"));

  const named = ordered.reduce((sum, g) => sum + g.pages.filter((p) => p.kind === "link").length, 0);
  return {
    term: term.raw, scanned: scope.pages, scannedSites: scope.sites, truncated: scope.truncated,
    total: totals.shown - named + listings.size, named, hidden: totals.all - totals.shown, groups: ordered.slice(0, 60), pending, unverified: unverified.n,
    job: same.length ? await jobView(same[0]) : null,
  };
}

export async function listSites(status: string, query: string, page: number): Promise<SiteList> {
  const size = 40;
  const filters: SQL[] = [];
  if ((STATUSES as readonly string[]).includes(status)) filters.push(eq(sites.status, status as Status));
  if (status === "user") filters.push(eq(sites.source, "user"));
  const wanted = query.trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "");
  if (wanted) filters.push(or(like(sites.host, `%${wanted}%`), like(sites.title, `%${query.trim()}%`))!);
  const where = filters.length ? and(...filters) : undefined;
  const [rows, [{ n }], active] = await Promise.all([
    db.select().from(sites).where(where).orderBy(desc(sites.priority), desc(sites.checkedAt), sites.id).limit(size).offset(page * size),
    db.select({ n: count() }).from(sites).where(where),
    db.select({ params: jobs.params }).from(jobs).where(and(eq(jobs.kind, "verify"), inArray(jobs.state, ["queued", "running"]))),
  ]);
  const marks = rows.length
    ? await db.select({ siteId: tags.siteId, tag: tags.tag, total: sql<number>`sum(${tags.score})` }).from(tags)
      .where(inArray(tags.siteId, rows.map((r) => r.id))).groupBy(tags.siteId, tags.tag).orderBy(sql`3 desc`)
    : [];
  return {
    rows: rows.map((r) => ({ ...r, flags: split(r.flags), tags: marks.filter((t) => t.siteId === r.id).slice(0, 6).map((t) => t.tag) })),
    total: n, page, size,
    checking: active.flatMap((j) => (JSON.parse(j.params) as { sites?: number[] }).sites ?? []),
  };
}

export async function siteHistory(id: number): Promise<Check[]> {
  const rows = await db.select().from(checkHistory).where(eq(checkHistory.siteId, id)).orderBy(desc(checkHistory.checkedAt)).limit(15);
  return rows.map((r) => ({ ...r, flags: split(r.flags), attempts: JSON.parse(r.attempts) }));
}

export async function listSources(): Promise<SourceRow[]> {
  return db.select().from(sources).orderBy(sources.id);
}

export async function listOverrides(): Promise<OverrideRow[]> {
  return db.select().from(userOverrides).orderBy(desc(userOverrides.id)).limit(200);
}
