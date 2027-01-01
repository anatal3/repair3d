import { NextResponse } from "next/server";
import { db } from "@/db";
import { crawlFrontier, searchHits, searchJobs, userOverrides } from "@/db/schema";
import { and, desc, eq, sql } from "drizzle-orm";
import { handleError, requireShutdown } from "@/lib/api";
import { isJobRunning, startJobRunner } from "@/lib/crawl/engine";
import { DbSink } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const id = Number((await ctx.params).id);
    const [job] = await db.select().from(searchJobs).where(eq(searchJobs.id, id));
    if (!job) return NextResponse.json({ error: "not found" }, { status: 404 });
    const deleted = new Set((await db.select({ t: userOverrides.target }).from(userOverrides).where(eq(userOverrides.kind, "delete"))).map((r) => r.t));
    const hits = (await db.select().from(searchHits).where(eq(searchHits.jobId, id)).orderBy(desc(searchHits.createdAt)).limit(300)).filter((h) => !deleted.has(h.host.replace(/^www\./, "")));
    const states = await db.select({ state: crawlFrontier.state, c: sql<number>`count(*)::int` }).from(crawlFrontier).where(eq(crawlFrontier.jobId, id)).groupBy(crawlFrontier.state);
    const recent = await db.select({ url: crawlFrontier.url, depth: crawlFrontier.depth, state: crawlFrontier.state, note: crawlFrontier.note }).from(crawlFrontier).where(and(eq(crawlFrontier.jobId, id), sql`state <> 'queued'`)).orderBy(desc(crawlFrontier.id)).limit(15);
    return NextResponse.json({ job: { ...job, runnerActive: isJobRunning(id) }, hits, frontier: Object.fromEntries(states.map((s) => [s.state, s.c])), recent });
  } catch (e) {
    return handleError(e);
  }
}

/** actions: pause | resume | stop */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const id = Number((await ctx.params).id);
    const { action } = (await req.json().catch(() => ({}))) as { action?: string };
    const [job] = await db.select().from(searchJobs).where(eq(searchJobs.id, id));
    if (!job) return NextResponse.json({ error: "not found" }, { status: 404 });
    if (action === "pause") {
      await db.update(searchJobs).set({ status: "paused", lastMessage: "متوقف شد (قابل ادامه)", updatedAt: new Date() }).where(eq(searchJobs.id, id));
    } else if (action === "stop") {
      await db.update(searchJobs).set({ status: "stopped", lastMessage: "لغو شد", updatedAt: new Date() }).where(eq(searchJobs.id, id));
    } else if (action === "resume") {
      const locked = await requireShutdown();
      if (locked) return locked;
      await db.update(searchJobs).set({ status: "running", lastMessage: "ادامه…", updatedAt: new Date() }).where(eq(searchJobs.id, id));
      startJobRunner(id, new DbSink());
    } else return NextResponse.json({ error: "unknown action" }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
