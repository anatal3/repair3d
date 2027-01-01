import { db } from "@/db";
import { crawlJobs } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const rows = await db
    .select()
    .from(crawlJobs)
    .where(eq(crawlJobs.id, Number(id)));
  if (!rows.length) return Response.json({ error: "not-found" }, { status: 404 });
  return Response.json({ job: rows[0] });
}

export async function PATCH(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");
  const map: Record<string, string> = {
    pause: "paused",
    resume: "running",
    cancel: "cancelled",
  };
  const status = map[action];
  if (!status) return Response.json({ error: "unknown-action" }, { status: 400 });
  await db
    .update(crawlJobs)
    .set({ status, updatedAt: new Date() })
    .where(eq(crawlJobs.id, Number(id)));
  return Response.json({ ok: true, status });
}
