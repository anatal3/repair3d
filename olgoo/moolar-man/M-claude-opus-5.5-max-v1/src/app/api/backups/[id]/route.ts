import { db } from "@/db";
import { shirtBackups } from "@/db/schema";
import { ensureBackupsTable } from "@/lib/backups";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) return Response.json({ error: "bad id" }, { status: 400 });
  try {
    await ensureBackupsTable();
    const [row] = await db.select().from(shirtBackups).where(eq(shirtBackups.id, n)).limit(1);
    if (!row) return Response.json({ error: "not found" }, { status: 404 });
    const payload = row.payload as { docs?: unknown[] };
    return Response.json({ id: row.id, label: row.label, createdAt: row.createdAt, docs: Array.isArray(payload.docs) ? payload.docs : [] });
  } catch {
    return Response.json({ error: "database unavailable" }, { status: 503 });
  }
}
