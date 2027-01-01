import { NextResponse } from "next/server";
import { db } from "@/db";
import { sources } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { handleError, requireShutdown } from "@/lib/api";
import { extractDirectory } from "@/lib/sources";
import { DbSink } from "@/lib/store";
import { normalizeUrl } from "@/lib/url";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET() {
  try {
    return NextResponse.json({ sources: await db.select().from(sources).orderBy(desc(sources.createdAt)) });
  } catch (e) {
    return handleError(e);
  }
}

/** Add a directory page (or re-extract an existing one with {id}). Links are extracted automatically. */
export async function POST(req: Request) {
  try {
    const locked = await requireShutdown();
    if (locked) return locked;
    const body = (await req.json().catch(() => ({}))) as { url?: string; id?: number; label?: string };
    let url = body.url ? normalizeUrl(body.url.trim()) : null;
    if (body.id) {
      const [s] = await db.select().from(sources).where(eq(sources.id, body.id));
      if (!s) return NextResponse.json({ error: "not found" }, { status: 404 });
      url = s.url;
    }
    if (!url) return NextResponse.json({ error: "نشانی نامعتبر است" }, { status: 400 });
    if (url.includes("{query}")) return NextResponse.json({ error: "engine sources are used by deep search only" }, { status: 400 });
    await db.insert(sources).values({ kind: "directory", url, label: body.label ?? null }).onConflictDoNothing();
    const res = await extractDirectory(url, new DbSink());
    const [row] = await db.select().from(sources).where(eq(sources.url, url));
    return NextResponse.json({ source: row, ...res });
  } catch (e) {
    return handleError(e);
  }
}
