import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { jobs } from "@/db/schema";
import { normalize } from "@/engine/normalize";
import { searchIndex, startJob } from "@/engine/search";
import { body, handle } from "../respond";

export const dynamic = "force-dynamic";

/** Instant answer from the index, plus the crawl for this term (if any). */
export async function GET(request: Request) {
  return handle(async () => {
    const term = new URL(request.url).searchParams.get("q")?.slice(0, 200) ?? "";
    const norm = normalize(term);
    const [job] = norm ? await db.select().from(jobs).where(eq(jobs.norm, norm)).orderBy(desc(jobs.id)).limit(1) : [];
    return { ...(await searchIndex(term)), job: job ?? null };
  });
}

export async function POST(request: Request) {
  return handle(async () => {
    const data = await body(request);
    return { jobId: await startJob(String(data.term ?? "").slice(0, 200)) };
  });
}
