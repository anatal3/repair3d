// All writes of engine observations. Deleted targets never come back.
import { createHash } from "node:crypto";
import { and, eq, inArray, like, or, sql } from "drizzle-orm";
import { db } from "../db";
import { checkHistory, frontier, links, netLog, pages, sites, sources, tags, userOverrides } from "../db/schema";
import { netState } from "./net";
import { normalize, urlWords } from "./normalize";
import { tagText } from "./tagger";
import { hostKey, isFileUrl, isForeignHost, registrable } from "./url";
import type { Outcome } from "./verify";

export type Overrides = {
  deletedHosts: Set<string>;
  deletedUrls: Set<string>;
  workingHosts: Set<string>;
  workingUrls: Set<string>;
  wrongTags: Set<string>; // "scope|target|tag"
};

export async function loadOverrides(): Promise<Overrides> {
  const o: Overrides = { deletedHosts: new Set(), deletedUrls: new Set(), workingHosts: new Set(), workingUrls: new Set(), wrongTags: new Set() };
  for (const row of await db.select().from(userOverrides)) {
    const domain = row.scope === "domain";
    if (row.kind === "delete") (domain ? o.deletedHosts : o.deletedUrls).add(row.target);
    else if (row.kind === "mark_working") (domain ? o.workingHosts : o.workingUrls).add(row.target);
    else o.wrongTags.add(`${row.scope}|${row.target}|${row.tag}`);
  }
  return o;
}

export function isDeleted(o: Overrides, url: string) {
  if (o.deletedUrls.has(url)) return true;
  let host = hostKey(url);
  while (host.includes(".")) {
    if (o.deletedHosts.has(host)) return true;
    host = host.slice(host.indexOf(".") + 1);
  }
  return o.deletedHosts.has(hostKey(url));
}

export const tagHidden = (o: Overrides, url: string, tag: string) =>
  o.wrongTags.has(`url|${url}|${tag}`) || o.wrongTags.has(`domain|${hostKey(url)}|${tag}`);

export async function addSites(urls: string[], source: string, priority: number, overrides?: Overrides) {
  const o = overrides ?? (await loadOverrides());
  const rows = new Map<string, typeof sites.$inferInsert>();
  for (const url of urls) {
    const host = hostKey(url);
    if (!host || isDeleted(o, url) || isForeignHost(host)) continue;
    const u = new URL(url);
    rows.set(host, { host, url: `${u.protocol}//${u.host}/`, source, priority, title: "" });
  }
  const list = [...rows.values()];
  for (let i = 0; i < list.length; i += 500) {
    await db.insert(sites).values(list.slice(i, i + 500)).onConflictDoNothing();
  }
  return list.length;
}

const HOUR = 3600_000;

export async function recordSite(siteUrl: string, outcome: Outcome) {
  if (outcome.networkDown) return;
  const host = hostKey(siteUrl);
  await db.insert(checkHistory).values({
    target: host,
    status: outcome.inconclusive ? "inconclusive" : outcome.status,
    reason: outcome.reason.slice(0, 400),
    loadMs: outcome.loadMs,
    method: outcome.method,
  });
  const [site] = await db.select().from(sites).where(eq(sites.host, host));
  if (!site) return;
  const now = Date.now();
  if (outcome.inconclusive) {
    await db.update(sites).set({ lastChecked: new Date(now), nextCheck: new Date(now + HOUR / 4) }).where(eq(sites.id, site.id));
    return;
  }
  let status = outcome.status;
  let reason = outcome.reason;
  const failed = status === "unreachable" || (status === "unknown" && outcome.silent);
  const failStreak = failed ? site.failStreak + 1 : 0;
  // A site that used to open must fail three rounds in a row before it is downgraded.
  if (failed && (site.status === "working" || site.status === "unknown") && failStreak < 3) {
    status = site.status as typeof status;
    reason = `last check failed (${failStreak}/3): ${outcome.reason}`;
  }
  const wait =
    status === "working" ? (failStreak ? HOUR / 4 : 6 * HOUR)
    : status === "unknown" ? (failed ? HOUR : 12 * HOUR)
    : status === "filtered" ? 24 * HOUR
    : Math.min(24 * HOUR, (HOUR / 2) * 2 ** Math.min(failStreak - 1, 6));
  await db
    .update(sites)
    .set({
      status,
      reason: reason.slice(0, 400),
      flags: failed ? site.flags : outcome.flags,
      title: outcome.page?.title || site.title,
      loadMs: outcome.loadMs,
      lastChecked: new Date(now),
      nextCheck: new Date(now + wait),
      failStreak,
    })
    .where(eq(sites.id, site.id));
}

/** Index one fetched page: text, words, links and tags. */
export async function savePage(url: string, outcome: Outcome, o: Overrides) {
  if (isDeleted(o, url) || outcome.inconclusive || outcome.status === "unreachable") return; // nothing was read
  const host = hostKey(url);
  const [existing] = await db.select({ id: pages.id }).from(pages).where(eq(pages.url, url));
  // A failed re-fetch never erases content that was readable before.
  if (existing && outcome.status !== "working") return;
  const readable = outcome.status === "working" && outcome.page;
  const title = readable ? outcome.page!.title : "";
  const text = readable ? outcome.page!.text : "";
  const norm = readable ? `${urlWords(url)} ${normalize(`${title} ${text}`)}`.slice(0, 180_000) : urlWords(url);
  const row = {
    url, host, title, text, norm,
    sections: readable ? outcome.page!.sections : [],
    status: outcome.status,
    reason: outcome.reason.slice(0, 400),
    flags: outcome.flags,
    httpStatus: outcome.httpStatus,
    loadMs: outcome.loadMs,
    contentHash: createHash("sha1").update(text).digest("hex"),
    fetchedAt: new Date(),
  };
  await db.insert(pages).values(row).onConflictDoUpdate({ target: pages.url, set: row });
  if (!readable) return;

  const linkRows = outcome.page!.links
    .filter((l) => l.url !== url && !isDeleted(o, l.url))
    .slice(0, 3000)
    .map((l) => ({
      fromUrl: url,
      toUrl: l.url,
      toHost: hostKey(l.url),
      anchor: l.anchor,
      kind: isFileUrl(l.url) ? "file" : "page",
      norm: `${normalize(l.anchor)} ${urlWords(l.url)}`.slice(0, 1000),
    }));
  await db.delete(links).where(eq(links.fromUrl, url));
  for (let i = 0; i < linkRows.length; i += 500) await db.insert(links).values(linkRows.slice(i, i + 500)).onConflictDoNothing();

  // Discovery: links found on a verified page join the database (as unverified).
  const own = registrable(hostKey(url));
  await addSites(linkRows.filter((l) => l.kind === "page" && registrable(l.toHost) !== own).slice(0, 200).map((l) => l.toUrl), "link", 15, o);

  const titleNorm = normalize(title);
  const [all, inTitle] = [await tagText(norm), await tagText(titleNorm)];
  const chosen = Object.entries(all)
    .map(([tag, count]) => [tag, count + (inTitle[tag] ? 10 : 0)] as const)
    .filter(([tag, count]) => count >= 2 && !tagHidden(o, url, tag))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12);
  await db.delete(tags).where(eq(tags.url, url));
  if (chosen.length) await db.insert(tags).values(chosen.map(([tag, count]) => ({ host, url, tag, count }))).onConflictDoNothing();
}

export async function flushNetLog() {
  const batch = netState.pending.splice(0, 500);
  if (batch.length) await db.insert(netLog).values(batch);
  await db.execute(sql`delete from net_log where id < (select coalesce(max(id),0) - 50000 from net_log)`);
}

export type OverrideInput = { kind: "delete" | "wrong_tag" | "mark_working"; scope: "url" | "domain"; target: string; tag?: string };

export async function addOverride(input: OverrideInput) {
  const target = input.scope === "domain" ? input.target.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "") : input.target;
  const tag = input.kind === "wrong_tag" ? (input.tag ?? "") : "";
  if (!target || (input.kind === "wrong_tag" && !tag)) throw new Error("ورودی ناقص است");
  await db.insert(userOverrides).values({ kind: input.kind, scope: input.scope, target, tag }).onConflictDoNothing();

  if (input.kind === "delete") {
    if (input.scope === "domain") {
      const sub = `%.${target.replace(/[%_\\]/g, "\\$&")}`;
      const hosts = (col: typeof sites.host | typeof pages.host | typeof tags.host | typeof links.toHost) => or(eq(col, target), like(col, sub))!;
      await db.delete(sites).where(hosts(sites.host));
      await db.delete(tags).where(hosts(tags.host));
      await db.delete(links).where(hosts(links.toHost));
      const doomed = (await db.select({ url: pages.url }).from(pages).where(hosts(pages.host))).map((p) => p.url);
      for (let i = 0; i < doomed.length; i += 500) await db.delete(links).where(inArray(links.fromUrl, doomed.slice(i, i + 500)));
      await db.delete(pages).where(hosts(pages.host));
      await db.delete(frontier).where(or(eq(frontier.host, target), like(frontier.host, sub)));
      for (const s of await db.select().from(sources)) if (hostKey(s.url) === target) await db.delete(sources).where(eq(sources.id, s.id));
    } else {
      await db.delete(pages).where(eq(pages.url, target));
      await db.delete(tags).where(eq(tags.url, target));
      await db.delete(links).where(or(eq(links.fromUrl, target), eq(links.toUrl, target)));
      await db.delete(frontier).where(eq(frontier.url, target));
      await db.delete(sources).where(eq(sources.url, target));
    }
  } else if (input.kind === "wrong_tag") {
    const where = input.scope === "domain" ? eq(tags.host, target) : eq(tags.url, target);
    await db.delete(tags).where(and(where, eq(tags.tag, tag)));
  }
}
