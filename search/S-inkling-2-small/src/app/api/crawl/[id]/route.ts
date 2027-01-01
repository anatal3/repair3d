import { db } from "@/db";
import { crawlJobs, matches, pages, sites, frontier } from "@/db/schema";
import { asc, desc, eq, sql } from "drizzle-orm";
import { assertRecordingAllowed, ConnectivityError } from "@/lib/connectivity";
import { pauseCrawl, resumeCrawl } from "@/lib/crawl";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const jobId = Number(id);
  const [job] = await db.select().from(crawlJobs).where(eq(crawlJobs.id, jobId)).limit(1);
  if (!job) return Response.json({ error: "job یافت نشد" }, { status: 404 });
  const matchRows = await db
    .select({
      id: matches.id,
      snippet: matches.snippet,
      pageUrl: pages.url,
      pageTitle: pages.title,
      pageDepth: pages.depth,
      siteId: sites.id,
      siteUrl: sites.url,
      siteName: sites.name,
      siteStatus: sites.status,
    })
    .from(matches)
    .innerJoin(pages, eq(pages.id, matches.pageId))
    .innerJoin(sites, eq(sites.id, matches.siteId))
    .where(eq(matches.jobId, jobId))
    .orderBy(asc(pages.depth), desc(matches.id))
    .limit(100);
  const frontierStats: Record<string, number> = {};
  const frows = await db.execute(sql`SELECT status, count(*)::int AS n FROM frontier WHERE job_id = ${jobId} GROUP BY status`);
  for (const r of frows.rows as { status: string; n: number }[]) frontierStats[r.status] = r.n;
  return Response.json({ job, matches: matchRows, frontier: frontierStats });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await assertRecordingAllowed();
  } catch (e) {
    if (e instanceof ConnectivityError) return Response.json({ error: e.message, code: e.code }, { status: 423 });
    throw e;
  }
  const { id } = await ctx.params;
  const jobId = Number(id);
  const body = (await req.json().catch(() => ({}))) as { action?: string };
  if (body.action === "pause") return Response.json(await pauseCrawl(jobId).then(() => ({ ok: true, status: "paused" })));
  if (body.action === "resume") return Response.json(await resumeCrawl(jobId).then(() => ({ ok: true, status: "running" })));
  return Response.json({ error: "action ناشناخته" }, { status: 400 });
}
