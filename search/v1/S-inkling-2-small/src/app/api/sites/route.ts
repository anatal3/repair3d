import { db } from "@/db";
import { sites } from "@/db/schema";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { assertRecordingAllowed, ConnectivityError } from "@/lib/connectivity";
import { normalizeUrl, domainOf } from "@/lib/persian";
import { getMarkWorkingSet } from "@/lib/effective";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const status = url.searchParams.get("status") ?? "all";
  const category = url.searchParams.get("category") ?? "all";
  const source = url.searchParams.get("source") ?? "all";
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1"));
  const pageSize = Math.min(100, Math.max(10, Number(url.searchParams.get("pageSize") ?? "30")));

  const conds = [eq(sites.deleted, false)];
  if (status !== "all") conds.push(eq(sites.status, status));
  if (category !== "all") conds.push(eq(sites.category, category));
  if (source !== "all") conds.push(eq(sites.source, source));
  if (q) {
    const like = `%${q}%`;
    conds.push(or(ilike(sites.url, like), ilike(sites.domain, like), ilike(sites.name ?? sites.url, like), ilike(sites.description ?? sites.url, like))!);
  }
  const where = and(...conds);
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(sites).where(where);
  const rows = await db
    .select()
    .from(sites)
    .where(where)
    .orderBy(sql`${sites.lastCheckedAt} DESC NULLS LAST`, desc(sites.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  const marks = await getMarkWorkingSet(rows.map((r) => r.id));
  const categories = await db.execute(sql`SELECT DISTINCT category FROM sites WHERE category IS NOT NULL AND deleted = false ORDER BY 1`);
  return Response.json({
    total: count,
    page,
    pageSize,
    pages: Math.max(1, Math.ceil(count / pageSize)),
    sites: rows.map((s) => ({ ...s, manualWorking: marks.has(s.id) })),
    categories: (categories.rows as { category: string }[]).map((r) => r.category),
  });
}

export async function POST(req: Request) {
  try {
    await assertRecordingAllowed();
  } catch (e) {
    if (e instanceof ConnectivityError) return Response.json({ error: e.message, code: e.code }, { status: 423 });
    throw e;
  }
  const body = (await req.json().catch(() => ({}))) as { url?: string; name?: string; category?: string };
  const norm = normalizeUrl(body.url ?? "");
  if (!norm) return Response.json({ error: "آدرس نامعتبر است (فقط http/https)" }, { status: 400 });
  const [existing] = await db.select().from(sites).where(eq(sites.url, norm)).limit(1);
  if (existing) {
    if (existing.deleted) return Response.json({ error: "این سایت پیش‌تر حذف شده و هرگز برنمی‌گردد", code: "DELETED" }, { status: 409 });
    return Response.json({ site: existing, existed: true });
  }
  const [row] = await db
    .insert(sites)
    .values({ url: norm, domain: domainOf(norm), name: body.name?.trim() || null, category: body.category?.trim() || "user", source: "user", status: "unverified" })
    .returning();
  return Response.json({ site: row, existed: false }, { status: 201 });
}
