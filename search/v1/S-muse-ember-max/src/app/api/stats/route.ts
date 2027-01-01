import { db } from "@/db";
import { sites, pages, checkHistory, connections, tags } from "@/db/schema";
import { eq, desc, sql } from "drizzle-orm";
import { checkInternational } from "@/lib/gate";
import { ensureBackground } from "@/lib/jobs";

export const dynamic = "force-dynamic";

export async function GET() {
  ensureBackground();
  const statusRows = await db
    .select({ status: sites.status, n: sql<number>`count(*)::int` })
    .from(sites)
    .where(eq(sites.deleted, false))
    .groupBy(sites.status);
  const byStatus: Record<string, number> = {};
  for (const r of statusRows) byStatus[r.status] = r.n;

  const [pageCount] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(pages);
  const [connCount] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(connections);
  const [tagCount] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(tags);

  const recentChecks = await db
    .select({
      id: checkHistory.id,
      status: checkHistory.status,
      reason: checkHistory.reason,
      loadMs: checkHistory.loadMs,
      checkedAt: checkHistory.checkedAt,
      url: sites.url,
    })
    .from(checkHistory)
    .innerJoin(sites, eq(checkHistory.siteId, sites.id))
    .orderBy(desc(checkHistory.checkedAt))
    .limit(12);

  const gate = await checkInternational();

  return Response.json({
    byStatus,
    totalSites: Object.values(byStatus).reduce((a, b) => a + b, 0),
    pages: pageCount.n,
    connections: connCount.n,
    tags: tagCount.n,
    recentChecks,
    gate,
  });
}
