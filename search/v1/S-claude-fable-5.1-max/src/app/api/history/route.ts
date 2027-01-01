import { NextResponse } from "next/server";
import { db } from "@/db";
import { checkHistory, pages, tags } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { handleError } from "@/lib/api";
import { canonicalHost } from "@/lib/url";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const host = canonicalHost(new URL(req.url).searchParams.get("host") ?? "");
    if (!host) return NextResponse.json({ error: "host required" }, { status: 400 });
    const [history, pageRows, tagRows] = await Promise.all([
      db.select().from(checkHistory).where(eq(checkHistory.host, host)).orderBy(desc(checkHistory.checkedAt)).limit(30),
      db.select({ id: pages.id, url: pages.url, title: pages.title, wordCount: pages.wordCount, fetchedAt: pages.fetchedAt }).from(pages).where(eq(pages.host, host)).orderBy(desc(pages.fetchedAt)).limit(50),
      db.select().from(tags).where(eq(tags.host, host)).orderBy(desc(tags.hits)).limit(50),
    ]);
    return NextResponse.json({ host, history, pages: pageRows, tags: tagRows });
  } catch (e) {
    return handleError(e);
  }
}
