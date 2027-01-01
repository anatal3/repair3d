import { db } from "@/db";
import { sites, verifyJobs } from "@/db/schema";
import { eq, and, lt, inArray } from "drizzle-orm";
import { runCrawlJob } from "./crawler";
import { verifySiteById } from "./verifier";
import { getSettings } from "./settings";

/**
 * In-process background job manager (single-server intranet deployment).
 * Crawl jobs support pause/resume; verification jobs re-check sites on an
 * interval (uptime-kuma style scheduling).
 */

const runningCrawls = new Set<number>();
const runningVerifies = new Set<number>();

export function startCrawlJob(jobId: number) {
  if (runningCrawls.has(jobId)) return;
  runningCrawls.add(jobId);
  runCrawlJob(jobId)
    .catch((err) => {
      console.error("crawl job failed", jobId, err);
    })
    .finally(() => runningCrawls.delete(jobId));
}

export function startVerifyJob(jobId: number) {
  if (runningVerifies.has(jobId)) return;
  runningVerifies.add(jobId);
  runVerifyJob(jobId)
    .catch((err) => {
      console.error("verify job failed", jobId, err);
    })
    .finally(() => runningVerifies.delete(jobId));
}

async function runVerifyJob(jobId: number) {
  const rows = await db
    .select()
    .from(verifyJobs)
    .where(eq(verifyJobs.id, jobId));
  if (!rows.length) return;
  const job = rows[0];
  const scope = job.scope;
  const where =
    scope === "all"
      ? eq(sites.deleted, false)
      : scope === "unreachable"
        ? and(eq(sites.deleted, false), inArray(sites.status, ["unreachable", "unknown"]))
        : and(eq(sites.deleted, false), eq(sites.status, "unverified"));
  const targets = await db
    .select({ id: sites.id })
    .from(sites)
    .where(where)
    .orderBy(sites.id);
  await db
    .update(verifyJobs)
    .set({ total: targets.length, updatedAt: new Date() })
    .where(eq(verifyJobs.id, jobId));

  let done = 0;
  for (const t of targets) {
    const cur = await db
      .select({ status: verifyJobs.status })
      .from(verifyJobs)
      .where(eq(verifyJobs.id, jobId));
    if (cur[0]?.status === "cancelled") break;
    while (cur[0]?.status === "paused") {
      await new Promise((r) => setTimeout(r, 1000));
      const again = await db
        .select({ status: verifyJobs.status })
        .from(verifyJobs)
        .where(eq(verifyJobs.id, jobId));
      if (again[0]?.status === "cancelled") break;
      if (again[0]?.status !== "paused") break;
    }
    try {
      await verifySiteById(t.id);
    } catch {
      /* one bad site must not kill the batch */
    }
    done++;
    await db
      .update(verifyJobs)
      .set({ done, updatedAt: new Date() })
      .where(eq(verifyJobs.id, jobId));
  }
  const final = await db
    .select({ status: verifyJobs.status })
    .from(verifyJobs)
    .where(eq(verifyJobs.id, jobId));
  if (final[0]?.status !== "cancelled") {
    await db
      .update(verifyJobs)
      .set({ status: "done", message: `checked:${done}`, updatedAt: new Date() })
      .where(eq(verifyJobs.id, jobId));
  }
}

/* -------------------- re-check scheduler -------------------- */

let tickerStarted = false;

/**
 * Periodically re-check unreachable/unknown sites (uptime-kuma style).
 * Started lazily on first API use; checks at most 10 due sites per tick.
 */
export function ensureBackground() {
  if (tickerStarted) return;
  tickerStarted = true;
  const tick = async () => {
    try {
      const settings = await getSettings();
      const dueBefore = new Date(
        Date.now() - settings.recheckIntervalHours * 3600_000,
      );
      const due = await db
        .select({ id: sites.id })
        .from(sites)
        .where(
          and(
            eq(sites.deleted, false),
            inArray(sites.status, ["unreachable", "unknown"]),
            lt(sites.lastCheckedAt, dueBefore),
          ),
        )
        .limit(10);
      for (const d of due) {
        try {
          await verifySiteById(d.id);
        } catch {
          /* keep going */
        }
      }
    } catch {
      /* scheduler must never crash the server */
    }
  };
  setInterval(tick, 60_000);
  // First tick shortly after boot.
  setTimeout(tick, 15_000);
}
