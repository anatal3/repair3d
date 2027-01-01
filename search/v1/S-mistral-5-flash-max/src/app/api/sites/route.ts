import { eq } from "drizzle-orm";
import { db } from "@/db";
import { sites } from "@/db/schema";
import { assertShutdownAllowed } from "@/lib/connectivity";
import { runEngine, syncCheck, type EngineCheck } from "@/lib/engine-adapter";
import { apiError, bodyOf, publicUrl } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    await assertShutdownAllowed();
    const body = await bodyOf(request);
    const url = publicUrl(body.url);
    const added = await runEngine<{ ok?: boolean; error?: string }>("add", [url, "--source", "user"]);
    if (added.ok === false) throw new Error(added.error || "افزودن سایت انجام نشد");
    const domain = new URL(url).hostname.replace(/^www\./, "");
    await db.insert(sites).values({ url, domain, title: String(body.title || domain), status: "unverified", reason: "تازه افزوده شده؛ در حال بررسی", source: "user", updatedAt: new Date() }).onConflictDoUpdate({ target: sites.url, set: { title: String(body.title || domain), source: "user", updatedAt: new Date() } });
    // Directory pages are fetched through the same verified-page link extractor.
    const check = await runEngine<EngineCheck>("check", [url], { timeoutMs: 90_000 });
    await syncCheck(check);
    const row = await db.select().from(sites).where(eq(sites.url, url)).limit(1);
    return Response.json({ ok: true, site: row[0], check });
  } catch (error) {
    return apiError(error);
  }
}
