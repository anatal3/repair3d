// Background re-checking (interval/backoff idea from uptime-kuma).
import { and, asc, desc, eq, isNull, lte, notInArray, or } from "drizzle-orm";
import { db } from "../db";
import { jobs, sites } from "../db/schema";
import { internationalConnected } from "./guard";
import { networkUp, sleep } from "./net";
import { anyActive, ensureWorker } from "./search";
import { ensureSeeded } from "./seed";
import { getSettings } from "./settings";
import { refreshOneDirectory } from "./sources";
import { flushNetLog, isDeleted, loadOverrides, recordSite, savePage } from "./store";
import { checkUrl } from "./verify";

export async function checkSite(siteUrl: string) {
  const o = await loadOverrides();
  if (isDeleted(o, siteUrl)) return null;
  const outcome = await checkUrl(siteUrl, true);
  if (await internationalConnected()) return null;
  await recordSite(siteUrl, outcome);
  if (outcome.status === "working") await savePage(siteUrl, outcome, o);
  return outcome;
}

async function tick() {
  await ensureSeeded();
  if (!(await networkUp()) || (await internationalConnected())) return;
  // Resume a crawl that was running before a restart or a connectivity blip.
  const [running] = await db.select().from(jobs).where(eq(jobs.status, "running")).limit(1);
  if (running) return void ensureWorker(running.id);
  const config = await getSettings();
  await flushNetLog();
  if (!config.autoVerify || anyActive()) return;
  refreshOneDirectory().catch((e) => console.error("directory", e.message));
  // A rolling pool: one slow site never holds up the others.
  const free = config.concurrency - inFlight.size;
  if (free <= 0) return;
  const due = await db
    .select()
    .from(sites)
    .where(and(or(isNull(sites.nextCheck), lte(sites.nextCheck, new Date())), notInArray(sites.id, [...inFlight, 0])))
    .orderBy(desc(sites.priority), asc(sites.nextCheck), asc(sites.id))
    .limit(free);
  for (const s of due) {
    inFlight.add(s.id);
    checkSite(s.url)
      .catch((e) => console.error("check", s.url, e))
      .finally(() => inFlight.delete(s.id));
  }
}

const inFlight = new Set<number>();

const g = globalThis as typeof globalThis & { __scheduler?: boolean };

export function startScheduler() {
  if (g.__scheduler) return;
  g.__scheduler = true;
  void (async () => {
    for (;;) {
      await sleep(2000);
      try {
        await tick();
      } catch (e) {
        console.error("scheduler", (e as Error).message);
        await sleep(30_000);
      }
    }
  })();
}
