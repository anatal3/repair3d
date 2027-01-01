/** Local index search (Postgres FTS + tag exact match) with honest reporting. */
import { db } from "@/db";
import { sql } from "drizzle-orm";
import { normalizePersian } from "./persian";

export interface LocalHit {
  kind: "page" | "tag";
  siteId: number;
  siteUrl: string;
  siteName: string | null;
  siteStatus: string;
  slow: boolean;
  pageUrl?: string;
  pageTitle?: string | null;
  snippet?: string | null;
  matchedTag?: string | null;
}

export interface LocalSearchResult {
  term: string;
  hits: LocalHit[];
  scannedPages: number;
  message: string;
}

export async function searchLocal(rawTerm: string, limit = 60): Promise<LocalSearchResult> {
  const term = normalizePersian(rawTerm);
  const scanned = await db.execute(sql`SELECT count(*)::int AS n FROM pages`);
  const scannedPages = Number((scanned.rows[0] as { n: number })?.n ?? 0);
  const hits: LocalHit[] = [];
  if (!term) return { term: rawTerm, hits, scannedPages, message: "عبارت خالی است." };

  // 1) FTS over persisted crawled pages (Persian handled by 'simple' config over normalized text)
  try {
    const rows = await db.execute(sql`
      SELECT p.id AS page_id, p.url AS page_url, p.title AS page_title, p.norm_text,
             s.id AS site_id, s.url AS site_url, s.name AS site_name, s.status AS site_status, s.slow
      FROM pages p JOIN sites s ON s.id = p.site_id
      WHERE s.deleted = false
        AND to_tsvector('simple', coalesce(p.norm_text, '')) @@ plainto_tsquery('simple', ${term})
      ORDER BY p.fetched_at DESC
      LIMIT ${limit}`);
    for (const r of rows.rows as Record<string, unknown>[]) {
      hits.push({
        kind: "page",
        siteId: Number(r.site_id),
        siteUrl: String(r.site_url),
        siteName: (r.site_name as string) ?? null,
        siteStatus: String(r.site_status),
        slow: Boolean(r.slow),
        pageUrl: String(r.page_url),
        pageTitle: (r.page_title as string) ?? null,
        snippet: makeSnippet(String(r.norm_text ?? ""), term),
      });
    }
  } catch {
    // fall through to ILIKE
  }
  if (hits.length === 0) {
    try {
      const rows = await db.execute(sql`
        SELECT p.id AS page_id, p.url AS page_url, p.title AS page_title, p.norm_text,
               s.id AS site_id, s.url AS site_url, s.name AS site_name, s.status AS site_status, s.slow
        FROM pages p JOIN sites s ON s.id = p.site_id
        WHERE s.deleted = false AND p.norm_text ILIKE '%' || ${term} || '%'
        ORDER BY p.fetched_at DESC
        LIMIT ${limit}`);
      for (const r of rows.rows as Record<string, unknown>[]) {
        hits.push({
          kind: "page",
          siteId: Number(r.site_id),
          siteUrl: String(r.site_url),
          siteName: (r.site_name as string) ?? null,
          siteStatus: String(r.site_status),
          slow: Boolean(r.slow),
          pageUrl: String(r.page_url),
          pageTitle: (r.page_title as string) ?? null,
          snippet: makeSnippet(String(r.norm_text ?? ""), term),
        });
      }
    } catch { /* ignore */ }
  }

  // 2) sites carrying the term as an automatic/manual tag
  try {
    const rows = await db.execute(sql`
      SELECT DISTINCT s.id AS site_id, s.url AS site_url, s.name AS site_name, s.status AS site_status, s.slow, t.word AS tag_word
      FROM site_tags st JOIN tags t ON t.id = st.tag_id JOIN sites s ON s.id = st.site_id
      WHERE s.deleted = false AND t.norm = ${term}
      LIMIT ${limit}`);
    for (const r of rows.rows as Record<string, unknown>[]) {
      const sid = Number(r.site_id);
      if (hits.some((h) => h.siteId === sid && h.kind === "tag")) continue;
      hits.push({
        kind: "tag",
        siteId: sid,
        siteUrl: String(r.site_url),
        siteName: (r.site_name as string) ?? null,
        siteStatus: String(r.site_status),
        slow: Boolean(r.slow),
        matchedTag: String(r.tag_word),
      });
    }
  } catch { /* tags table may be empty */ }

  const message = hits.length
    ? `«${rawTerm}» در نمایهٔ محلی یافت شد — ${hits.length} نتیجه از میان ${scannedPages} صفحهٔ ذخیره‌شده.`
    : `«${rawTerm}» در ${scannedPages} صفحهٔ اسکن‌شده یافت نشد. برای پاسخ تازه، «خزش عمیق» را اجرا کنید.`;
  return { term: rawTerm, hits, scannedPages, message };
}

function makeSnippet(normText: string, term: string): string | null {
  const idx = normText.indexOf(term);
  if (idx < 0) return null;
  const start = Math.max(0, idx - 80);
  const end = Math.min(normText.length, idx + term.length + 120);
  return (
    (start > 0 ? "…" : "") +
    normText.slice(start, end).replace(/\s+/g, " ").trim() +
    (end < normText.length ? "…" : "")
  );
}

export async function stats() {
  const byStatus = await db.execute(sql`SELECT status, count(*)::int AS n FROM sites WHERE deleted = false GROUP BY status`);
  const totals = await db.execute(sql`SELECT count(*)::int AS sites, (SELECT count(*)::int FROM pages) AS pages, (SELECT count(*)::int FROM check_history) AS checks FROM sites WHERE deleted = false`);
  const t = totals.rows[0] as { sites: number; pages: number; checks: number };
  const statusMap: Record<string, number> = {};
  for (const r of byStatus.rows as { status: string; n: number }[]) statusMap[r.status] = r.n;
  const manual = await db.execute(sql`SELECT count(DISTINCT site_id)::int AS n FROM user_overrides WHERE type = 'mark_working'`);
  const topTags = await db.execute(sql`
    SELECT t.word, count(*)::int AS n FROM site_tags st JOIN tags t ON t.id = st.tag_id
    GROUP BY t.word ORDER BY n DESC LIMIT 12`);
  const activeJobs = await db.execute(sql`SELECT count(*)::int AS n FROM crawl_jobs WHERE status IN ('running','queued','paused')`);
  return {
    sites: t?.sites ?? 0,
    pages: t?.pages ?? 0,
    checks: t?.checks ?? 0,
    manualWorking: Number((manual.rows[0] as { n: number })?.n ?? 0),
    statusMap,
    topTags: topTags.rows as { word: string; n: number }[],
    activeJobs: Number((activeJobs.rows[0] as { n: number })?.n ?? 0),
  };
}
