import { db } from "@/db";
import { sites } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { assertRecordingAllowed, ConnectivityError } from "@/lib/connectivity";
import { verifySite } from "@/lib/verify";

export const dynamic = "force-dynamic";
export const maxDuration = 600;

export async function POST(req: Request) {
  try {
    await assertRecordingAllowed();
  } catch (e) {
    if (e instanceof ConnectivityError) return Response.json({ error: e.message, code: e.code }, { status: 423 });
    throw e;
  }
  const body = (await req.json().catch(() => ({}))) as { limit?: number; status?: string };
  const limit = Math.min(20, Math.max(1, Number(body.limit ?? 5)));
  const status = body.status === "unverified" || body.status === "unreachable" || body.status === "unknown" || body.status === "filtered" ? body.status : "unreachable";
  const rows = await db
    .select({ id: sites.id, url: sites.url })
    .from(sites)
    .where(and(eq(sites.deleted, false), eq(sites.status, status)))
    .orderBy(sql`${sites.lastCheckedAt} ASC NULLS FIRST`)
    .limit(limit);
  const results: { siteId: number; url: string; outcome?: string; reason?: string | null; error?: string }[] = [];
  for (const r of rows) {
    try {
      const res = await verifySite(r.id);
      results.push({ siteId: r.id, url: r.url, outcome: res.outcome, reason: res.reason });
    } catch (e) {
      results.push({ siteId: r.id, url: r.url, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return Response.json({ checked: results.length, results });
}
