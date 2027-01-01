import { desc } from "drizzle-orm";
import { db } from "@/db";
import { connectionEvents } from "@/db/schema";
import { runEngine } from "@/lib/engine-adapter";
import { apiError } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [engine, connections] = await Promise.all([
      runEngine<Record<string, unknown>>("report", [], { timeoutMs: 15_000 }).catch((error) => ({ error: error instanceof Error ? error.message : String(error) })),
      db.select().from(connectionEvents).orderBy(desc(connectionEvents.createdAt)).limit(100),
    ]);
    return Response.json({ engine, connections });
  } catch (error) {
    return apiError(error);
  }
}
