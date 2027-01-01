import { NextResponse } from "next/server";
import { db } from "@/db";
import { sites, tags, userOverrides } from "@/db/schema";
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { handleError, requireShutdown } from "@/lib/api";
import { canonicalHost, isHttpUrl, normalizeUrl } from "@/lib/url";
import { DbSink } from "@/lib/store";
import { checkAndRecord } from "@/lib/verify/checker";
import { markChecking } from "@/lib/scheduler";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const sp = new URL(req.url).searchParams;
    const status = sp.get("status") ?? "";
    const q = sp.get("q")?.trim() ?? "";
    const page = Math.max(1, Number(sp.get("page")) || 1);
    const size = 50;
    const conds = [eq(sites.deleted, false)];
    if (status) conds.push(status === "working" ? or(eq(sites.status, "working"), eq(sites.manualStatus, "working"))! : eq(sites.status, status));
    if (q) conds.push(or(ilike(sites.host, `%${q}%`), ilike(sites.title, `%${q}%`))!);
    const where = and(...conds);
    const [rows, [{ total }]] = await Promise.all([
      db.select().from(sites).where(where).orderBy(sql`${sites.lastCheckedAt} DESC NULLS LAST`, sites.id).limit(size).offset((page - 1) * size),
      db.select({ total: sql<number>`count(*)::int` }).from(sites).where(where),
    ]);
    const hosts = rows.map((r) => r.host);
    const tagRows = hosts.length ? await db.select({ host: tags.host, tag: tags.tag, hits: sql<number>`sum(${tags.hits})::int` }).from(tags).where(inArray(tags.host, hosts)).groupBy(tags.host, tags.tag) : [];
    const sup = new Set((await db.select({ t: userOverrides.target, v: userOverrides.value }).from(userOverrides).where(eq(userOverrides.kind, "wrong_tag"))).map((s) => `${s.t}|${s.v}`));
    const tagMap = new Map<string, { tag: string; hits: number }[]>();
    for (const t of tagRows) {
      if (sup.has(`${t.host}|${t.tag}`)) continue;
      tagMap.set(t.host, [...(tagMap.get(t.host) ?? []), { tag: t.tag, hits: t.hits }]);
    }
    return NextResponse.json({
      total,
      page,
      size,
      sites: rows.map((r) => ({ ...r, status: r.manualStatus === "working" ? "working" : r.status, tags: (tagMap.get(r.host) ?? []).sort((a, b) => b.hits - a.hits).slice(0, 8).map((t) => t.tag) })),
    });
  } catch (e) {
    return handleError(e);
  }
}

/** Add a URL or host. It is stored as unverified and checked right away. */
export async function POST(req: Request) {
  try {
    const locked = await requireShutdown();
    if (locked) return locked;
    const { url } = (await req.json().catch(() => ({}))) as { url?: string };
    const raw = (url ?? "").trim();
    const host = canonicalHost(raw);
    if (!host) return NextResponse.json({ error: "نشانی نامعتبر است" }, { status: 400 });
    const sink = new DbSink();
    if (await sink.isDeleted(host)) return NextResponse.json({ error: "این سایت قبلاً حذف شده است (حذف دائمی)" }, { status: 409 });
    const preferred = isHttpUrl(raw) ? normalizeUrl(raw) ?? undefined : undefined;
    await db.insert(sites).values({ host, source: "user", bestUrl: preferred ?? null }).onConflictDoUpdate({ target: sites.host, set: { source: "user", updatedAt: new Date() } });
    markChecking(host, true);
    const outcome = await checkAndRecord(host, sink, { preferredUrl: preferred }).finally(() => markChecking(host, false));
    const [row] = await db.select().from(sites).where(eq(sites.host, host));
    return NextResponse.json({ site: row, outcome: { ...outcome, html: undefined } });
  } catch (e) {
    return handleError(e);
  }
}
