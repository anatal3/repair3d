import { db } from "@/db";
import { sites, checkHistory, pages, tags, siteTags, userOverrides, tagSuppressions } from "@/db/schema";
import { and, desc, eq, sql } from "drizzle-orm";
import { assertRecordingAllowed, ConnectivityError } from "@/lib/connectivity";
import { getMarkWorkingSet, effectiveStatus } from "@/lib/effective";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const siteId = Number(id);
  const [site] = await db.select().from(sites).where(eq(sites.id, siteId)).limit(1);
  if (!site) return Response.json({ error: "سایت یافت نشد" }, { status: 404 });
  const marks = await getMarkWorkingSet([siteId]);
  const eff = effectiveStatus(site.status, marks.has(siteId));
  const tagRows = await db
    .select({ word: tags.word, norm: tags.norm, source: siteTags.source })
    .from(siteTags)
    .innerJoin(tags, eq(tags.id, siteTags.tagId))
    .where(eq(siteTags.siteId, siteId));
  const history = await db
    .select()
    .from(checkHistory)
    .where(eq(checkHistory.siteId, siteId))
    .orderBy(desc(checkHistory.checkedAt))
    .limit(25);
  const [{ pageCount }] = await db.select({ pageCount: sql<number>`count(*)::int` }).from(pages).where(eq(pages.siteId, siteId));
  const pageRows = await db
    .select({ id: pages.id, url: pages.url, title: pages.title, wordCount: pages.wordCount, fetchedAt: pages.fetchedAt })
    .from(pages)
    .where(eq(pages.siteId, siteId))
    .orderBy(desc(pages.fetchedAt))
    .limit(20);
  return Response.json({
    site: { ...site, manualWorking: marks.has(siteId), effectiveStatus: eff.status },
    tags: tagRows,
    history,
    pageCount,
    pages: pageRows,
  });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await assertRecordingAllowed();
  } catch (e) {
    if (e instanceof ConnectivityError) return Response.json({ error: e.message, code: e.code }, { status: 423 });
    throw e;
  }
  const { id } = await ctx.params;
  const siteId = Number(id);
  const [site] = await db.select().from(sites).where(eq(sites.id, siteId)).limit(1);
  if (!site) return Response.json({ error: "سایت یافت نشد" }, { status: 404 });
  await db.update(sites).set({ deleted: true, deletedAt: new Date() }).where(eq(sites.id, siteId));
  // permanent: tag suppressions stay; seed re-add is blocked because the row exists with deleted=true
  return Response.json({ ok: true, deleted: true });
}
