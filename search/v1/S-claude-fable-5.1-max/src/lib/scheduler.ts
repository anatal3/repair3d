// Re-check scheduling (idea borrowed from uptime-kuma: interval checks with
// shorter intervals for failing targets). Runs only in shutdown mode.
import { db } from "@/db";
import { sites } from "@/db/schema";
import { and, asc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { getConnectivity } from "@/lib/net/connectivity";
import { checkAndRecord } from "@/lib/verify/checker";
import { DbSink } from "@/lib/store";
import { getAllSettings } from "@/lib/settings";

const g = globalThis as typeof globalThis & { __sched?: { timer: NodeJS.Timeout | null; busy: boolean; enabled: boolean; lastRun: string | null; lastBatch: string[]; checking: Set<string> } };
g.__sched ??= { timer: null, busy: false, enabled: true, lastRun: null, lastBatch: [], checking: new Set() };

export function schedulerState() {
  const s = g.__sched!;
  return { running: !!s.timer, busy: s.busy, enabled: s.enabled, lastRun: s.lastRun, lastBatch: s.lastBatch, checking: Array.from(s.checking) };
}

export function setSchedulerEnabled(v: boolean) {
  g.__sched!.enabled = v;
}

export function startScheduler() {
  const s = g.__sched!;
  if (s.timer) return;
  s.timer = setInterval(() => void tick(), 45_000);
  setTimeout(() => void tick(), 5_000);
}

export function markChecking(host: string, on: boolean) {
  if (on) g.__sched!.checking.add(host);
  else g.__sched!.checking.delete(host);
}

async function tick() {
  const s = g.__sched!;
  if (s.busy || !s.enabled) return;
  const conn = await getConnectivity();
  if (conn.mode !== "shutdown") return;
  s.busy = true;
  try {
    // keep the outgoing-connection log bounded (7 days); every row is still shown on the settings page meanwhile
    await db.execute(sql`DELETE FROM connection_log WHERE at < now() - interval '7 days'`).catch(() => undefined);
    const settings = await getAllSettings();
    const n = Math.max(1, settings.concurrency);
    const now = new Date();
    // due re-checks first (unreachable/unknown soonest), then never-checked entries by source priority
    const due = await db
      .select({ host: sites.host })
      .from(sites)
      .where(and(eq(sites.deleted, false), isNull(sites.manualStatus), inArray(sites.status, ["unreachable", "unknown", "filtered", "working"]), or(isNull(sites.nextCheckAt), lt(sites.nextCheckAt, now))))
      .orderBy(asc(sites.nextCheckAt))
      .limit(Math.ceil(n / 2));
    const fresh = await db
      .select({ host: sites.host })
      .from(sites)
      .where(and(eq(sites.deleted, false), eq(sites.status, "unverified")))
      .orderBy(sql`CASE WHEN source LIKE 'user%' THEN 0 WHEN source = 'directory' THEN 1 WHEN source LIKE 'link:%' THEN 2 WHEN source = 'mirava' THEN 3 WHEN source = 'chocolate4u' THEN 4 ELSE 5 END`, asc(sites.id))
      .limit(n - due.length);
    const batch = [...due, ...fresh].map((r) => r.host).filter((h) => !s.checking.has(h));
    s.lastBatch = batch;
    s.lastRun = new Date().toISOString();
    const sink = new DbSink();
    await Promise.all(
      batch.map(async (host) => {
        markChecking(host, true);
        try {
          await checkAndRecord(host, sink, { settings });
        } catch {
          /* recorded as error in next tick */
        } finally {
          markChecking(host, false);
        }
      }),
    );
  } finally {
    s.busy = false;
  }
}
