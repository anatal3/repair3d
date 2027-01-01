import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { sites } from "@/db/schema";
import { assertShutdown, internationalConnected } from "@/engine/guard";
import { sleep } from "@/engine/net";
import { checkSite } from "@/engine/scheduler";
import { addOverride, isDeleted, loadOverrides, savePage } from "@/engine/store";
import { canonical, hostKey } from "@/engine/url";
import { checkUrl } from "@/engine/verify";
import { body, handle } from "../respond";

async function checkNow(url: string) {
  if (new URL(url).pathname === "/") return checkSite(url);
  const o = await loadOverrides();
  if (isDeleted(o, url)) return null;
  const outcome = await checkUrl(url, true);
  if (await internationalConnected()) return null;
  await savePage(url, outcome, o);
  if (outcome.status === "working") {
    await db.update(sites).set({ status: "working", failStreak: 0 }).where(and(eq(sites.host, hostKey(url))));
  }
  return outcome;
}

export async function POST(request: Request) {
  return handle(async () => {
    const data = await body(request);
    await assertShutdown();
    const action = String(data.action);
    if (action === "check") {
      const url = canonical(String(data.url ?? ""));
      if (!url) throw new Error("نشانی معتبر نیست");
      const run = checkNow(url);
      run.catch((e) => console.error("check", url, e));
      // Long retries can take minutes; answer early and let it finish.
      const outcome = await Promise.race([run, sleep(25_000).then(() => "pending" as const)]);
      if (outcome === "pending") return { pending: true };
      return { status: outcome?.status, reason: outcome?.reason };
    }
    if (action !== "delete" && action !== "wrong_tag" && action !== "mark_working") throw new Error("عملیات ناشناخته");
    await addOverride({
      kind: action,
      scope: data.scope === "domain" ? "domain" : "url",
      target: String(data.target ?? ""),
      tag: data.tag ? String(data.tag) : undefined,
    });
    return { ok: true };
  });
}
