import { db } from "@/db";
import { crawlJobs } from "@/db/schema";
import { desc } from "drizzle-orm";
import { assertRecordingAllowed, ConnectivityError } from "@/lib/connectivity";
import { startCrawl } from "@/lib/crawl";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET() {
  const jobs = await db.select().from(crawlJobs).orderBy(desc(crawlJobs.id)).limit(30);
  return Response.json({ jobs });
}

export async function POST(req: Request) {
  try {
    await assertRecordingAllowed();
  } catch (e) {
    if (e instanceof ConnectivityError) return Response.json({ error: e.message, code: e.code }, { status: 423 });
    throw e;
  }
  const body = (await req.json().catch(() => ({}))) as { term?: string; maxDepth?: number; maxPages?: number; extraSeeds?: string[] };
  const term = (body.term ?? "").trim();
  if (!term || term.length < 2) return Response.json({ error: "عبارت حداقل ۲ کاراکتر باشد" }, { status: 400 });
  const jobId = await startCrawl(term, {
    maxDepth: body.maxDepth,
    maxPages: body.maxPages,
    extraSeeds: Array.isArray(body.extraSeeds) ? body.extraSeeds.slice(0, 20) : [],
  });
  return Response.json({ jobId }, { status: 201 });
}
