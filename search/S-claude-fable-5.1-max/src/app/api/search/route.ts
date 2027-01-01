import { NextResponse } from "next/server";
import { db } from "@/db";
import { searchJobs } from "@/db/schema";
import { instantSearch, seedUrlsForJob } from "@/lib/search";
import { normalizePersian } from "@/lib/text/normalize";
import { DbFrontier, startJobRunner } from "@/lib/crawl/engine";
import { bertinaLinks } from "@/lib/sources";
import { DbSink } from "@/lib/store";
import { getAllSettings } from "@/lib/settings";
import { handleError, requireShutdown } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Instant answer from everything already scanned. */
export async function GET(req: Request) {
  try {
    const q = (new URL(req.url).searchParams.get("q") ?? "").trim();
    if (!q) return NextResponse.json({ error: "q required" }, { status: 400 });
    return NextResponse.json(await instantSearch(q));
  } catch (e) {
    return handleError(e);
  }
}

/** Start a deep search job: DB -> Bertina -> initial links -> follow links until found. */
export async function POST(req: Request) {
  try {
    const locked = await requireShutdown();
    if (locked) return locked;
    const body = (await req.json().catch(() => ({}))) as { term?: string; maxDepth?: number; maxPages?: number };
    const term = (body.term ?? "").trim();
    if (term.length < 2) return NextResponse.json({ error: "term too short" }, { status: 400 });
    const settings = await getAllSettings();
    const maxDepth = Math.min(12, Math.max(1, Number(body.maxDepth) || settings.crawlMaxDepth));
    const maxPages = Math.min(5000, Math.max(5, Number(body.maxPages) || settings.crawlMaxPages));
    const [job] = await db.insert(searchJobs).values({ term, normalizedTerm: normalizePersian(term), maxDepth, maxPages, status: "queued", lastMessage: "در حال آماده‌سازی فهرست شروع…" }).returning();
    const frontier = new DbFrontier(job.id);
    // 1) database matches + directory pages + verified sites
    const seeds = await seedUrlsForJob(term, maxPages);
    await frontier.push(seeds);
    // 2) Bertina (the only external search engine) — failures are recorded, never fatal
    let bertinaNote = "";
    try {
      const b = await bertinaLinks(term);
      bertinaNote = `Bertina: ${b.links.length} links (${b.note})`;
      await frontier.push(b.links.map((l) => ({ url: l.url, depth: 0, priority: 1 })));
    } catch (e) {
      bertinaNote = `Bertina error: ${e instanceof Error ? e.message : String(e)}`;
    }
    const queued = await frontier.queued();
    await db.update(searchJobs).set({ pagesQueued: queued, lastMessage: `${queued} نشانی در صف. ${bertinaNote}` }).where(sql`id = ${job.id}`);
    startJobRunner(job.id, new DbSink());
    return NextResponse.json({ jobId: job.id, queued, bertinaNote });
  } catch (e) {
    return handleError(e);
  }
}

import { sql } from "drizzle-orm";
