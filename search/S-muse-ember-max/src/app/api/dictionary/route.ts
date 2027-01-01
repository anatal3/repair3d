import { db } from "@/db";
import { dictionary } from "@/db/schema";
import { eq, desc, sql } from "drizzle-orm";
import { recordingBlocked } from "@/lib/gate";
import { normalizePersian } from "@/lib/normalize";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = url.searchParams.get("q");
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 200), 1000);
  const [countRow] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(dictionary)
    .where(eq(dictionary.active, true));
  const rows = q
    ? await db
        .select()
        .from(dictionary)
        .where(eq(dictionary.active, true))
        .orderBy(desc(dictionary.id))
        .limit(limit)
    : await db
        .select()
        .from(dictionary)
        .where(eq(dictionary.active, true))
        .orderBy(desc(dictionary.id))
        .limit(limit);
  const filtered = q
    ? rows.filter((r) => r.word.includes(q) || r.normalized.includes(normalizePersian(q)))
    : rows;
  return Response.json({ total: countRow.n, words: filtered });
}

export async function POST(req: Request) {
  if (await recordingBlocked()) {
    return Response.json({ error: "intl-detected" }, { status: 409 });
  }
  const body = await req.json().catch(() => ({}));
  const word = String(body.word ?? "").trim();
  const category = String(body.category ?? "general").trim() || "general";
  if (!word) return Response.json({ error: "word-required" }, { status: 400 });
  const normalized = normalizePersian(word);
  const rows = await db
    .insert(dictionary)
    .values({ word, normalized, category, active: true })
    .onConflictDoUpdate({
      target: dictionary.normalized,
      set: { active: true, category },
    })
    .returning({ id: dictionary.id });
  return Response.json({ id: rows[0].id });
}

export async function DELETE(req: Request) {
  if (await recordingBlocked()) {
    return Response.json({ error: "intl-detected" }, { status: 409 });
  }
  const body = await req.json().catch(() => ({}));
  const id = Number(body.id);
  if (!id) return Response.json({ error: "id-required" }, { status: 400 });
  await db
    .update(dictionary)
    .set({ active: false })
    .where(eq(dictionary.id, id));
  return Response.json({ ok: true });
}
