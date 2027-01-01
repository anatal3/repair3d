import { NextResponse } from "next/server";
import { db } from "@/db";
import { sites, tags, userOverrides } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { handleError, requireShutdown } from "@/lib/api";
import { canonicalHost } from "@/lib/url";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ overrides: await db.select().from(userOverrides).orderBy(desc(userOverrides.createdAt)).limit(500) });
  } catch (e) {
    return handleError(e);
  }
}

/** kind: delete | wrong_tag | mark_working | unmark_working ; target: host or url ; value: tag */
export async function POST(req: Request) {
  try {
    const locked = await requireShutdown();
    if (locked) return locked;
    const { kind, target, value } = (await req.json().catch(() => ({}))) as { kind?: string; target?: string; value?: string };
    const host = canonicalHost(target ?? "");
    if (!host || !kind) return NextResponse.json({ error: "bad request" }, { status: 400 });
    if (kind === "delete") {
      await db.insert(userOverrides).values({ kind, scope: "host", target: host, value: null }).onConflictDoNothing();
      await db.update(sites).set({ deleted: true, updatedAt: new Date() }).where(eq(sites.host, host));
    } else if (kind === "wrong_tag") {
      if (!value) return NextResponse.json({ error: "tag required" }, { status: 400 });
      await db.insert(userOverrides).values({ kind, scope: "host", target: host, value }).onConflictDoNothing();
      await db.delete(tags).where(and(eq(tags.host, host), eq(tags.tag, value)));
    } else if (kind === "mark_working") {
      await db.insert(userOverrides).values({ kind, scope: "host", target: host, value: null }).onConflictDoNothing();
      await db.update(sites).set({ manualStatus: "working", status: "working", lastReason: "marked as working by user", updatedAt: new Date() }).where(eq(sites.host, host));
    } else if (kind === "unmark_working") {
      await db.delete(userOverrides).where(and(eq(userOverrides.kind, "mark_working"), eq(userOverrides.target, host)));
      await db.update(sites).set({ manualStatus: null, updatedAt: new Date() }).where(eq(sites.host, host));
    } else return NextResponse.json({ error: "unknown kind" }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
