import { db } from "@/db";
import { implementations } from "@/db/schema";
import { IMPLS } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function GET() {
  let dbCount = 0;
  let dbError: string | null = null;
  try {
    const rows = await db.select({ id: implementations.id }).from(implementations);
    dbCount = rows.length;
  } catch (e) {
    dbError = e instanceof Error ? e.message : String(e);
  }
  return Response.json({
    ok: true,
    impls: IMPLS.length,
    dbCount,
    dbError,
    total: IMPLS.reduce((a, i) => a + i.total, 0),
    best: IMPLS.reduce((a, i) => (i.total > a.total ? i : a), IMPLS[0]),
    weakest: IMPLS.reduce((a, i) => (i.total < a.total ? i : a), IMPLS[0]),
  });
}
