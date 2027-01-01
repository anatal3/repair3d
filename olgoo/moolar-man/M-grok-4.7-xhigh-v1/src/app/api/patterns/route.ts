import { db } from "@/db";
import { shirtPatterns } from "@/db/schema";
import { desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await db.select().from(shirtPatterns).orderBy(desc(shirtPatterns.updatedAt));
  return Response.json({
    patterns: rows.map((r) => ({ id: r.id, title: r.title, client: r.client, updatedAt: r.updatedAt, payload: r.payload })),
  });
}

export async function POST(request: Request) {
  const body = await request.json();
  const list = Array.isArray(body?.patterns) ? body.patterns : [];
  for (const item of list.slice(0, 40)) {
    if (!item || typeof item !== "object" || typeof item.id !== "string") continue;
    const id = item.id.slice(0, 40);
    const title = String(item.title ?? "پیراهن").slice(0, 80);
    const client = String(item.client ?? "").slice(0, 80);
    const payload = item;
    await db
      .insert(shirtPatterns)
      .values({ id, title, client, payload, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: shirtPatterns.id,
        set: { title, client, payload, updatedAt: new Date() },
      });
  }
  return Response.json({ ok: true, count: Math.min(list.length, 40) });
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return Response.json({ ok: false }, { status: 400 });
  await db.delete(shirtPatterns).where(eq(shirtPatterns.id, id.slice(0, 40)));
  return Response.json({ ok: true });
}
