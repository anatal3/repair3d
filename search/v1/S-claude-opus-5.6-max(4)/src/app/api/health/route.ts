import { sql } from "drizzle-orm";
import { callEngine } from "@/lib/engine";

export const dynamic = "force-dynamic";

/**
 * On the laptop the app has no PostgreSQL: search data lives in the engine's
 * SQLite file. PostgreSQL is only checked where the host provides DATABASE_URL.
 */
export async function GET() {
  try {
    if (process.env.DATABASE_URL) {
      const { db } = await import("@/db");
      await db.execute(sql`select 1`);
    }
    const engine = await callEngine("GET", "/status");
    return Response.json({ ok: true, engine: engine.status === 200 });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
