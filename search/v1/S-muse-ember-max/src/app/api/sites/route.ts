import { db } from "@/db";
import { sites, tags } from "@/db/schema";
import { eq, and, desc, ilike, sql } from "drizzle-orm";
import { recordingBlocked } from "@/lib/gate";
import { ensureBackground } from "@/lib/jobs";

export const dynamic = "force-dynamic";

function normalizeUrl(raw: string): string | null {
  let s = raw.trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    return `${u.protocol}//${u.host}/`;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  ensureBackground();
  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const q = url.searchParams.get("q");
  const tag = url.searchParams.get("tag");
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 100), 500);

  const conditions = [eq(sites.deleted, false)];
  if (status) conditions.push(eq(sites.status, status));
  if (q) conditions.push(ilike(sites.url, `%${q}%`));

  let rows;
  if (tag) {
    rows = await db
      .select({ site: sites })
      .from(sites)
      .innerJoin(tags, eq(tags.siteId, sites.id))
      .where(and(...conditions, eq(tags.keyword, tag)))
      .orderBy(desc(sites.updatedAt))
      .limit(limit);
    return Response.json({ sites: rows.map((r) => r.site) });
  }
  rows = await db
    .select({ site: sites })
    .from(sites)
    .where(and(...conditions))
    .orderBy(desc(sites.updatedAt))
    .limit(limit);
  return Response.json({ sites: rows.map((r) => r.site) });
}

export async function POST(req: Request) {
  if (await recordingBlocked()) {
    return Response.json(
      { error: "intl-detected", message: "اتصال بین‌المللی شناسایی شد؛ ثبت متوقف است" },
      { status: 409 },
    );
  }
  const body = await req.json().catch(() => ({}));
  const normalized = normalizeUrl(String(body.url ?? ""));
  if (!normalized) {
    return Response.json({ error: "bad-url" }, { status: 400 });
  }
  const domain = new URL(normalized).hostname;
  const inserted = await db
    .insert(sites)
    .values({ url: normalized, domain, source: "manual" })
    .onConflictDoNothing()
    .returning({ id: sites.id });
  if (!inserted.length) {
    const existing = await db
      .select()
      .from(sites)
      .where(eq(sites.url, normalized));
    return Response.json({ site: existing[0], duplicate: true });
  }
  const [site] = await db.select().from(sites).where(eq(sites.id, inserted[0].id));
  return Response.json({ site });
}
