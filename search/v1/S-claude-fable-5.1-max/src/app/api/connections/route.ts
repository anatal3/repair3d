import { NextResponse } from "next/server";
import { db } from "@/db";
import { connectionLog } from "@/db/schema";
import { desc, sql } from "drizzle-orm";
import { handleError } from "@/lib/api";
import { recentConnections } from "@/lib/net/connlog";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await db.select().from(connectionLog).orderBy(desc(connectionLog.at)).limit(200);
    const summary = await db.select({ protocol: connectionLog.protocol, purpose: connectionLog.purpose, c: sql<number>`count(*)::int` }).from(connectionLog).groupBy(connectionLog.protocol, connectionLog.purpose);
    return NextResponse.json({ recent: rows, memory: recentConnections().slice(0, 100), summary });
  } catch (e) {
    return handleError(e);
  }
}
