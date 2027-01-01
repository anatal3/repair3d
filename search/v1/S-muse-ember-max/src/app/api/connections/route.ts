import { db } from "@/db";
import { connections } from "@/db/schema";
import { desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 100), 500);
  const rows = await db
    .select()
    .from(connections)
    .orderBy(desc(connections.id))
    .limit(limit);
  return Response.json({ connections: rows });
}
