import { db } from "@/db";
import { verifyJobs } from "@/db/schema";
import { desc } from "drizzle-orm";
import { recordingBlocked } from "@/lib/gate";
import { startVerifyJob, ensureBackground } from "@/lib/jobs";

export const dynamic = "force-dynamic";

export async function GET() {
  ensureBackground();
  const jobs = await db
    .select()
    .from(verifyJobs)
    .orderBy(desc(verifyJobs.id))
    .limit(10);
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
  const scope = ["unverified", "all", "unreachable"].includes(body.scope)
    ? String(body.scope)
    : "unverified";
  const [job] = await db
    .insert(verifyJobs)
    .values({ scope, status: "running" })
    .returning({ id: verifyJobs.id });
  startVerifyJob(job.id);
  return Response.json({ jobId: job.id });
}
