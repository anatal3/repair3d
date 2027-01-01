import { NextResponse } from "next/server";
import { db } from "@/db";
import { sites } from "@/db/schema";
import { eq } from "drizzle-orm";
import { handleError, requireShutdown } from "@/lib/api";
import { DbSink } from "@/lib/store";
import { checkAndRecord } from "@/lib/verify/checker";
import { markChecking } from "@/lib/scheduler";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** "Check now" button. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const locked = await requireShutdown();
    if (locked) return locked;
    const id = Number((await ctx.params).id);
    const [site] = await db.select().from(sites).where(eq(sites.id, id));
    if (!site) return NextResponse.json({ error: "not found" }, { status: 404 });
    markChecking(site.host, true);
    const outcome = await checkAndRecord(site.host, new DbSink(), { preferredUrl: site.bestUrl ?? undefined }).finally(() => markChecking(site.host, false));
    const [row] = await db.select().from(sites).where(eq(sites.id, id));
    return NextResponse.json({ site: row, outcome: { ...outcome, html: undefined } });
  } catch (e) {
    return handleError(e);
  }
}
