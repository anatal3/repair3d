import { db } from "@/db";
import { sites, userOverrides, tagSuppressions, siteTags, tags } from "@/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { assertRecordingAllowed, ConnectivityError } from "@/lib/connectivity";
import { domainOf } from "@/lib/persian";

export const dynamic = "force-dynamic";

type Body =
  | { action: "mark_working"; note?: string }
  | { action: "unmark_working" }
  | { action: "wrong_tag"; tagNorm: string; scope?: "url" | "domain" }
  | { action: "restore_tag"; tagNorm: string; scope?: "url" | "domain" };

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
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
  const body = (await req.json().catch(() => ({}))) as Body;

  if (body.action === "mark_working") {
    await db.insert(userOverrides).values({ siteId, type: "mark_working", note: body.note?.trim() || null });
    return Response.json({ ok: true, type: "mark_working" });
  }
  if (body.action === "unmark_working") {
    await db.delete(userOverrides).where(and(eq(userOverrides.siteId, siteId), eq(userOverrides.type, "mark_working")));
    return Response.json({ ok: true, type: "unmark_working" });
  }
  if (body.action === "wrong_tag" || body.action === "restore_tag") {
    const tagNorm = String(body.tagNorm ?? "").trim();
    if (!tagNorm) return Response.json({ error: "tagNorm لازم است" }, { status: 400 });
    const scope = body.scope === "domain" ? "domain" : "url";
    const target = scope === "domain" ? site.domain : site.url;
    if (body.action === "wrong_tag") {
      await db.insert(tagSuppressions).values({ scope, target, tagNorm }).onConflictDoNothing();
      // retroactively strip this tag from the affected sites
      const affected = scope === "domain"
        ? await db.select({ id: sites.id }).from(sites).where(eq(sites.domain, target))
        : [{ id: siteId }];
      const ids = affected.map((a) => a.id);
      const normIds = (await db.select({ id: tags.id }).from(tags).where(eq(tags.norm, tagNorm))).map((t) => t.id);
      if (ids.length && normIds.length) {
        await db.delete(siteTags).where(and(inArray(siteTags.siteId, ids), inArray(siteTags.tagId, normIds)));
      }
      return Response.json({ ok: true, suppressed: { scope, target, tagNorm } });
    }
    await db.delete(tagSuppressions).where(and(eq(tagSuppressions.scope, scope), eq(tagSuppressions.target, target), eq(tagSuppressions.tagNorm, tagNorm)));
    return Response.json({ ok: true, restored: { scope, target, tagNorm } });
  }
  return Response.json({ error: "action ناشناخته" }, { status: 400 });
}
