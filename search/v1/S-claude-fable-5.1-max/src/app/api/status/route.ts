import { NextResponse } from "next/server";
import { db } from "@/db";
import { sites, pages, searchJobs, links, tags } from "@/db/schema";
import { sql } from "drizzle-orm";
import { getConnectivity } from "@/lib/net/connectivity";
import { seedIfEmpty, seedState } from "@/lib/seed";
import { schedulerState, startScheduler } from "@/lib/scheduler";
import { toolStatus } from "@/lib/net/tools";
import { getAllSettings } from "@/lib/settings";
import { getAutomaton } from "@/lib/text/tagger";
import { handleError } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const force = new URL(req.url).searchParams.get("probe") === "1";
    const conn = await getConnectivity(force);
    void seedIfEmpty();
    startScheduler();
    const settings = await getAllSettings();
    const [byStatus, [p], [j], [l], [t]] = await Promise.all([
      db.select({ status: sites.status, c: sql<number>`count(*)::int` }).from(sites).where(sql`deleted = false`).groupBy(sites.status),
      db.select({ c: sql<number>`count(*)::int` }).from(pages),
      db.select({ c: sql<number>`count(*)::int` }).from(searchJobs).where(sql`status in ('running','queued')`),
      db.select({ c: sql<number>`count(*)::int` }).from(links),
      db.select({ c: sql<number>`count(distinct tag)::int` }).from(tags),
    ]);
    const counts: Record<string, number> = { unverified: 0, working: 0, unknown: 0, unreachable: 0, filtered: 0 };
    for (const r of byStatus) counts[r.status] = r.c;
    return NextResponse.json({
      connectivity: conn,
      counts,
      pages: p.c,
      links: l.c,
      tagsDistinct: t.c,
      activeJobs: j.c,
      seed: seedState(),
      scheduler: schedulerState(),
      tools: toolStatus(settings.toolsDir),
      dictionarySize: getAutomaton().size,
      resolvers: settings.resolvers.map((r) => r.name),
    });
  } catch (e) {
    return handleError(e);
  }
}
