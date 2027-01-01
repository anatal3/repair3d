// User-added URLs and directory pages; links are extracted automatically.
import { eq, isNull, lt, or } from "drizzle-orm";
import { db } from "../db";
import { sources, sites } from "../db/schema";
import { render } from "./browser";
import { assertShutdown, internationalConnected } from "./guard";
import { parsePage } from "./parse";
import { getSettings } from "./settings";
import { addSites, isDeleted, loadOverrides, recordSite, savePage } from "./store";
import { homeUrl, hostKey } from "./url";
import { checkUrl } from "./verify";

export async function extractSource(url: string): Promise<number> {
  await assertShutdown();
  const o = await loadOverrides();
  if (isDeleted(o, url)) return 0;
  const config = await getSettings();
  const outcome = await checkUrl(url, true);
  if (await internationalConnected()) return 0;
  await addSites([url], "user", 90, o);
  await recordSite(url, outcome);
  let found = outcome.page?.links.map((l) => l.url) ?? [];
  if (outcome.status === "working" && found.length < 5 && config.renderJs) {
    const rendered = await render(url, config.longTimeoutMs);
    if (rendered) found = parsePage(rendered.html, rendered.url).links.map((l) => l.url);
  }
  const external = found.filter((u) => hostKey(u) !== hostKey(url));
  if (outcome.status === "working") await addSites(external, "directory", 60, o);
  await savePage(url, outcome, o);
  await db.update(sources).set({ lastExtracted: new Date(), linkCount: outcome.status === "working" ? external.length : 0 }).where(eq(sources.url, url));
  return external.length;
}

export async function addSource(input: string, kind: "site" | "directory") {
  await assertShutdown();
  const url = homeUrl(input);
  if (!url) throw new Error("نشانی معتبر نیست");
  const o = await loadOverrides();
  if (isDeleted(o, url)) throw new Error("این نشانی قبلاً حذف شده و برنمی‌گردد");
  await db.insert(sources).values({ url, kind }).onConflictDoUpdate({ target: sources.url, set: { kind } });
  await addSites([url], "user", 90, o);
  await db.update(sites).set({ priority: 90, nextCheck: null }).where(eq(sites.host, hostKey(url)));
  void (kind === "directory" ? extractSource(url) : checkUrl(url, true).then(async (r) => {
    if (await internationalConnected()) return;
    await recordSite(url, r);
    await savePage(url, r, o);
  })).catch((e) => console.error("source", url, e));
  return url;
}

let refreshing = false;

/** Re-extract directory pages once a day so the database keeps growing. */
export async function refreshOneDirectory() {
  if (refreshing) return;
  refreshing = true;
  try {
    await refresh();
  } finally {
    refreshing = false;
  }
}

async function refresh() {
  const [due] = await db
    .select()
    .from(sources)
    .where(or(isNull(sources.lastExtracted), lt(sources.lastExtracted, new Date(Date.now() - 24 * 3600_000))))
    .limit(1);
  if (due?.kind === "directory") await extractSource(due.url);
  else if (due) await db.update(sources).set({ lastExtracted: new Date() }).where(eq(sources.id, due.id));
}
