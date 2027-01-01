/** Effective (user-override-aware) status for sites. Overrides always win. */
import { db } from "@/db";
import { userOverrides } from "@/db/schema";
import { eq, inArray, and } from "drizzle-orm";

export async function getMarkWorkingSet(siteIds: number[]): Promise<Set<number>> {
  if (siteIds.length === 0) return new Set();
  const rows = await db
    .select({ siteId: userOverrides.siteId })
    .from(userOverrides)
    .where(and(eq(userOverrides.type, "mark_working"), inArray(userOverrides.siteId, siteIds)));
  return new Set(rows.map((r) => r.siteId));
}

export function effectiveStatus(rawStatus: string, markedWorking: boolean): { status: string; manual: boolean; opens: boolean } {
  if (markedWorking) return { status: "working", manual: true, opens: true };
  return { status: rawStatus, manual: false, opens: rawStatus === "working" };
}
