import { eq } from "drizzle-orm";
import { db } from "@/db";
import { crawlJobs } from "@/db/schema";
import { assertShutdownAllowed } from "@/lib/connectivity";
import { runEngine } from "@/lib/engine-adapter";
import { apiError, bodyOf, numberIn } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    await assertShutdownAllowed();
    const body = await bodyOf(request);
    const action = String(body.action || "");
    if (!['pause', 'resume'].includes(action)) throw new Error("عملیات وظیفه نامعتبر است");
    const id = numberIn(body.id, 0, 0, 2_000_000_000);
    await runEngine(action, id ? ["--job", String(id)] : []);
    if (id) await db.update(crawlJobs).set({ status: action === "pause" ? "paused" : "running", updatedAt: new Date() }).where(eq(crawlJobs.id, id));
    return Response.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
