import { db } from "@/db";
import { crawlJobs } from "@/db/schema";
import { desc } from "drizzle-orm";
import { recordingBlocked } from "@/lib/gate";
import { startCrawlJob, ensureBackground } from "@/lib/jobs";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  ensureBackground();
  const jobs = await db
    .select()
    .from(crawlJobs)
    .orderBy(desc(crawlJobs.id))
    .limit(20);
  return Response.json({ jobs });
}

export async function POST(req: Request) {
  if (await recordingBlocked()) {
    return Response.json(
      { error: "intl-detected", message: "اتصال بین‌المللی شناسایی شد؛ ثبت متوقف است" },
      { status: 409 },
    );
  }
  const body = await req.json().catch(() => ({}));
  const term = String(body.term ?? "").trim();
  if (!term) return Response.json({ error: "term-required" }, { status: 400 });
  const settings = await getSettings();
  const depthLimit = Math.max(
    0,
    Math.min(Number(body.depth ?? settings.crawlDepth), 10),
  );
  const pageLimit = Math.max(
    1,
    Math.min(Number(body.pageLimit ?? settings.crawlPageLimit), 5000),
  );
  const [job] = await db
    .insert(crawlJobs)
    .values({ term, depthLimit, pageLimit, status: "running" })
    .returning({ id: crawlJobs.id });
  startCrawlJob(job.id);
  return Response.json({ jobId: job.id });
}
