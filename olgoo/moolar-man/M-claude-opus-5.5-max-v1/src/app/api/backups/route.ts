import { db } from "@/db";
import { shirtBackups } from "@/db/schema";
import { ensureBackupsTable } from "@/lib/backups";
import { desc } from "drizzle-orm";

export const dynamic = "force-dynamic";
const MAX_BYTES = 5_000_000;

export async function GET() {
  try {
    await ensureBackupsTable();
    const rows = await db
      .select({ id: shirtBackups.id, label: shirtBackups.label, docCount: shirtBackups.docCount, createdAt: shirtBackups.createdAt })
      .from(shirtBackups)
      .orderBy(desc(shirtBackups.id))
      .limit(30);
    return Response.json(rows);
  } catch {
    return Response.json({ error: "database unavailable" }, { status: 503 });
  }
}

export async function POST(req: Request) {
  const text = await req.text();
  if (text.length > MAX_BYTES) return Response.json({ error: "payload too large" }, { status: 413 });
  let body: unknown;
  try { body = JSON.parse(text); } catch { return Response.json({ error: "invalid json" }, { status: 400 }); }
  const b = (body ?? {}) as { label?: unknown; docs?: unknown };
  if (!Array.isArray(b.docs) || b.docs.length > 1000) return Response.json({ error: "docs must be an array" }, { status: 400 });
  const label = typeof b.label === "string" && b.label.trim() ? b.label.trim().slice(0, 120) : "پشتیبان";
  try {
    await ensureBackupsTable();
    const [row] = await db.insert(shirtBackups).values({ label, docCount: b.docs.length, payload: { docs: b.docs } }).returning({ id: shirtBackups.id });
    return Response.json({ id: row.id }, { status: 201 });
  } catch {
    return Response.json({ error: "database unavailable" }, { status: 503 });
  }
}
