import { db } from "@/db";
import { sites, tags, overrides } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { recordingBlocked } from "@/lib/gate";
import { verifySiteById } from "@/lib/verifier";
import { normalizePersian } from "@/lib/normalize";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const rows = await db
    .select()
    .from(sites)
    .where(eq(sites.id, Number(id)));
  if (!rows.length) return Response.json({ error: "not-found" }, { status: 404 });
  const siteTags = await db
    .select()
    .from(tags)
    .where(eq(tags.siteId, Number(id)));
  return Response.json({ site: rows[0], tags: siteTags });
}

export async function PATCH(req: Request, ctx: Ctx) {
  if (await recordingBlocked()) {
    return Response.json(
      { error: "intl-detected", message: "اتصال بین‌المللی شناسایی شد؛ ثبت متوقف است" },
      { status: 409 },
    );
  }
  const { id } = await ctx.params;
  const siteId = Number(id);
  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "");
  const rows = await db.select().from(sites).where(eq(sites.id, siteId));
  if (!rows.length) return Response.json({ error: "not-found" }, { status: 404 });
  const site = rows[0];

  if (action === "check") {
    const result = await verifySiteById(siteId);
    const [updated] = await db.select().from(sites).where(eq(sites.id, siteId));
    return Response.json({ site: updated, result });
  }

  if (action === "mark-working") {
    await db
      .update(sites)
      .set({ manualWorking: true, status: "working", updatedAt: new Date() })
      .where(eq(sites.id, siteId));
    await db.insert(overrides).values({ kind: "mark_working", siteId });
    const [updated] = await db.select().from(sites).where(eq(sites.id, siteId));
    return Response.json({ site: updated });
  }

  if (action === "wrong-tag") {
    const keyword = String(body.keyword ?? "").trim();
    if (!keyword) return Response.json({ error: "keyword-required" }, { status: 400 });
    const normalized = normalizePersian(keyword);
    await db.insert(overrides).values({
      kind: "wrong_tag",
      siteId,
      domain: site.domain,
      keyword,
      normalized,
    });
    await db
      .delete(tags)
      .where(and(eq(tags.siteId, siteId), eq(tags.normalized, normalized)));
    return Response.json({ ok: true });
  }

  if (action === "delete") {
    await db
      .update(sites)
      .set({ deleted: true, updatedAt: new Date() })
      .where(eq(sites.id, siteId));
    await db.insert(overrides).values({ kind: "deleted", siteId, domain: site.domain });
    return Response.json({ ok: true });
  }

  if (action === "restore") {
    await db
      .update(sites)
      .set({ deleted: false, updatedAt: new Date() })
      .where(eq(sites.id, siteId));
    return Response.json({ ok: true });
  }

  return Response.json({ error: "unknown-action" }, { status: 400 });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  if (await recordingBlocked()) {
    return Response.json({ error: "intl-detected" }, { status: 409 });
  }
  const { id } = await ctx.params;
  const siteId = Number(id);
  const rows = await db.select().from(sites).where(eq(sites.id, siteId));
  if (!rows.length) return Response.json({ error: "not-found" }, { status: 404 });
  await db
    .update(sites)
    .set({ deleted: true, updatedAt: new Date() })
    .where(eq(sites.id, siteId));
  await db.insert(overrides).values({
    kind: "deleted",
    siteId,
    domain: rows[0].domain,
  });
  return Response.json({ ok: true });
}
