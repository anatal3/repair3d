import { NextResponse } from "next/server";
import { db } from "@/db";
import { searchJobs } from "@/db/schema";
import { desc } from "drizzle-orm";
import { handleError } from "@/lib/api";
import { isJobRunning } from "@/lib/crawl/engine";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await db.select().from(searchJobs).orderBy(desc(searchJobs.createdAt)).limit(100);
    return NextResponse.json({ jobs: rows.map((j) => ({ ...j, runnerActive: isJobRunning(j.id) })) });
  } catch (e) {
    return handleError(e);
  }
}
