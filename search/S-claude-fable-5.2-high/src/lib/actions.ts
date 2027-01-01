import { readFileSync } from "node:fs";
import { join } from "node:path";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { db, transaction } from "@/db";
import { jobs, meta, pages, siteUrls, sites, sources, tags, userOverrides } from "@/db/schema";
import { ENGINE } from "./paths";

let foreign: Set<string> | null = null;

function isForeign(host: string): boolean {
  foreign ??= new Set(readFileSync(join(ENGINE, "roozaneh/foreign-services.txt"), "utf8").split("\n").filter((x) => x && !x.startsWith("#")));
  const parts = host.split(".");
  return parts.some((_, i) => foreign!.has(parts.slice(i).join(".")));
}

/** Same meaning as clean_host() in the engine: lower case, punycode, no www. */
export function parseAddress(value: string): { host: string; url: string; root: string } | null {
  const text = value.trim();
  if (!text) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    if (!/^https?:$/.test(url.protocol) || !url.hostname.includes(".")) return null;
    const host = url.hostname.replace(/^www\.(?=.+\.)/, "").replace(/\.$/, "");
    url.hash = "";
    const deep = url.pathname !== "/" || url.search;
    // root keeps the scheme you typed (https when you typed none)
    return { host, url: deep ? url.href : "", root: `${url.protocol}//${url.host}/` };
  } catch {
    return null;
  }
}

const RESERVED = /\.(test|example|invalid|localhost|local|internal)$/;
const PRIVATE = /^(127|10|192\.168|172\.(1[6-9]|2\d|3[01])|169\.254|0)\./;

/** Like the engine: only the acceptance tests' database accepts reserved names. */
function refuse(host: string, real: boolean): string | null {
  if (PRIVATE.test(host) || (real && RESERVED.test(host))) return "نام آزمایشی یا نشانی خصوصی است";
  return isForeign(host) ? "سرویس خارجی است و طبق قانون برنامه با آن تماس گرفته نمی‌شود" : null;
}

export async function addAddresses(lines: string[], directory: boolean) {
  const added: number[] = [];
  let searchers = 0;
  const refused: { value: string; why: string }[] = [];
  const now = Date.now();
  const [kind] = await db.select().from(meta).where(eq(meta.key, "kind"));
  const real = kind?.value !== "test";
  await transaction(async () => {
    for (const line of lines.slice(0, 500)) {
      if (line.includes("{query}")) {
        // a search page: asked in every deep search, next to Bertina
        const shape = parseAddress(line.replaceAll("{query}", "x"));
        const why = shape ? refuse(shape.host, real) : "نشانی درستی نیست";
        if (why) refused.push({ value: line, why });
        else {
          await db.insert(sources).values({ url: line.trim(), kind: "search", title: shape!.host, addedAt: now }).onConflictDoNothing();
          searchers += 1;
        }
        continue;
      }
      const address = parseAddress(line);
      if (!address) {
        refused.push({ value: line, why: "نشانی درستی نیست" });
        continue;
      }
      const [deleted] = await db.select().from(userOverrides)
        .where(and(eq(userOverrides.kind, "delete"), eq(userOverrides.scope, "domain"), eq(userOverrides.target, address.host)));
      const why = deleted ? "قبلاً حذفش کرده‌اید؛ لغو حذف در صفحهٔ تنظیمات است" : refuse(address.host, real);
      if (why) {
        refused.push({ value: line, why });
        continue;
      }
      await db.insert(sites).values({ host: address.host, source: "user", priority: 100, addedAt: now })
        .onConflictDoUpdate({ target: sites.host, set: { priority: 100, source: "user" } });
      const [site] = await db.select({ id: sites.id }).from(sites).where(eq(sites.host, address.host));
      if (address.url) await db.insert(siteUrls).values({ siteId: site.id, url: address.url, source: "user" }).onConflictDoNothing();
      if (directory) {
        const url = address.url || address.root;
        await db.insert(sources).values({ url, kind: "directory", title: address.host, addedAt: now }).onConflictDoNothing();
        const [source] = await db.select({ id: sources.id }).from(sources).where(eq(sources.url, url));
        await db.insert(jobs).values({ kind: "extract", params: JSON.stringify({ source: source.id }), createdAt: now });
      }
      added.push(site.id);
    }
    if (added.length) {
      for (let i = 0; i < added.length; i += 20) {
        await db.insert(jobs).values({ kind: "verify", params: JSON.stringify({ sites: added.slice(i, i + 20) }), createdAt: now });
      }
    }
  });
  return { added: added.length, searchers, refused };
}

/** Bertina itself stays; it is part of the app's definition. */
export async function removeSource(id: number) {
  await transaction(() => db.delete(sources).where(and(eq(sources.id, id), sql`${sources.kind} <> 'bertina'`)));
}

export async function deleteForever(scope: "url" | "domain", target: string) {
  await transaction(async () => {
    await db.insert(userOverrides).values({ kind: "delete", scope, target, createdAt: Date.now() }).onConflictDoNothing();
    // links, words, tags and history follow through foreign keys and triggers
    if (scope === "domain") await db.delete(sites).where(eq(sites.host, target));
    else await db.delete(pages).where(eq(pages.url, target));
  });
}

export async function wrongTag(scope: "url" | "domain", target: string, tag: string) {
  await transaction(async () => {
    await db.insert(userOverrides).values({ kind: "wrong_tag", scope, target, tag, createdAt: Date.now() }).onConflictDoNothing();
    const ids = scope === "domain"
      ? await db.select({ siteId: sites.id }).from(sites).where(eq(sites.host, target))
      : [];
    if (scope === "domain" && ids.length) {
      await db.delete(tags).where(and(eq(tags.tag, tag), inArray(tags.siteId, ids.map((x) => x.siteId))));
    } else if (scope === "url") {
      await db.delete(tags).where(and(eq(tags.tag, tag), sql`${tags.pageId} IN (SELECT id FROM pages WHERE url = ${target})`));
    }
  });
}

export async function markWorking(siteId: number, on: boolean) {
  await transaction(async () => {
    const [site] = await db.select().from(sites).where(eq(sites.id, siteId));
    if (!site) return;
    if (on) {
      await db.insert(userOverrides).values({ kind: "working", scope: "domain", target: site.host, createdAt: Date.now() }).onConflictDoNothing();
      const flags = [...new Set([...site.flags.split(",").filter(Boolean), "manual"])].join(",");
      const reason = site.status === "working" ? site.reason : `با تأیید شما «کارکننده» است. نظر موتور: ${site.reason || "هنوز بررسی نشده"}`;
      await db.update(sites).set({ status: "working", flags, reason }).where(eq(sites.id, siteId));
    } else {
      await db.delete(userOverrides).where(and(eq(userOverrides.kind, "working"), eq(userOverrides.target, site.host)));
      const flags = site.flags.split(",").filter((f) => f && f !== "manual").join(",");
      await db.update(sites).set({ flags, nextCheckAt: Date.now() }).where(eq(sites.id, siteId));
    }
  });
}

export async function undoOverride(id: number) {
  await transaction(async () => {
    const [row] = await db.select().from(userOverrides).where(eq(userOverrides.id, id));
    if (!row) return;
    await db.delete(userOverrides).where(eq(userOverrides.id, id));
    if (row.kind === "delete" && row.scope === "domain") {
      await db.insert(sites).values({ host: row.target, source: "user", priority: 50, addedAt: Date.now() }).onConflictDoNothing();
    }
    if (row.kind === "working") await db.update(sites).set({ nextCheckAt: Date.now() }).where(eq(sites.host, row.target));
  });
}

export async function startSearch(term: string, limits: Record<string, number>): Promise<number> {
  return transaction(async () => {
    await db.update(jobs).set({ want: "stop" })
      .where(and(eq(jobs.kind, "search"), or(eq(jobs.state, "queued"), eq(jobs.state, "running")), sql`${jobs.term} <> ${term}`));
    const [job] = await db.insert(jobs).values({ kind: "search", term, params: JSON.stringify(limits), createdAt: Date.now() }).returning({ id: jobs.id });
    return job.id;
  });
}

export async function steerJob(id: number, action: "pause" | "resume" | "stop", limits: Record<string, number>) {
  await transaction(async () => {
    const [job] = await db.select().from(jobs).where(eq(jobs.id, id));
    if (!job) return;
    if (action === "resume") {
      const params = JSON.stringify({ ...JSON.parse(job.params), ...limits });
      await db.update(jobs).set({ want: "run", state: "queued", fed: 0, params, finishedAt: null }).where(eq(jobs.id, id));
    } else {
      const idle = job.state === "queued" || job.state === "paused";
      await db.update(jobs).set({ want: action, ...(idle ? { state: action === "pause" ? "paused" : "stopped" } : {}) }).where(eq(jobs.id, id));
    }
  });
}
