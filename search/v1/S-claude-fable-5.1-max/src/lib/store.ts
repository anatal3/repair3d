// Persistence sinks. DbSink writes to PostgreSQL; MemorySink is used by the
// acceptance tests so test data never enters the real database.
import { db } from "@/db";
import { sites, pages, links, checkHistory, tags, userOverrides } from "@/db/schema";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Verdict } from "@/lib/verify/classify";
import { canonicalHost } from "@/lib/url";

export interface CheckOutcome {
  verdict: Verdict;
  reason: string;
  flags: string[];
  bestUrl?: string;
  title?: string;
  loadMs?: number;
  httpStatus?: number;
  method: string;
  resolver?: string;
  attempts: unknown[];
  html?: string; // body of the successful fetch (for indexing)
}

export interface PageRecord {
  url: string;
  host: string;
  title: string;
  text: string;
  normalizedText: string;
  wordCount: number;
  contentHash: string;
  httpStatus: number;
  loadMs: number;
  depth: number;
  sections: { id: string; heading: string }[];
}

export interface LinkRecord {
  toUrl: string;
  toHost: string;
  anchorText: string;
}

export interface Sink {
  readonly persist: boolean;
  upsertSite(host: string, source: string): Promise<number | null>;
  applyCheck(host: string, outcome: CheckOutcome, recheckHours: number): Promise<void>;
  savePage(page: PageRecord): Promise<number | null>;
  saveLinks(fromPageId: number | null, fromUrl: string, items: LinkRecord[]): Promise<void>;
  saveTags(host: string, pageId: number | null, items: { tag: string; hits: number }[]): Promise<void>;
  isDeleted(host: string): Promise<boolean>;
  /** A page of this host opened during a crawl: promote the site to working without a full check. */
  noteWorking?(host: string, url: string, loadMs: number, flags: string[]): Promise<void>;
}

const NEXT_CHECK = (verdict: Verdict, hours: number) => {
  // unreachable/unknown are re-checked sooner: a false "dead" is the worst failure
  const h = verdict === "working" ? hours * 4 : verdict === "filtered" ? hours * 2 : Math.max(1, hours / 3);
  return new Date(Date.now() + h * 3600_000);
};

export class DbSink implements Sink {
  readonly persist = true;

  async upsertSite(host: string, source: string): Promise<number | null> {
    const h = canonicalHost(host);
    if (!h) return null;
    const rows = await db
      .insert(sites)
      .values({ host: h, source })
      .onConflictDoUpdate({ target: sites.host, set: { updatedAt: sql`now()` } })
      .returning({ id: sites.id });
    return rows[0]?.id ?? null;
  }

  async applyCheck(host: string, o: CheckOutcome, recheckHours: number): Promise<void> {
    const h = canonicalHost(host);
    if (!h) return;
    const id = await this.upsertSite(h, "check");
    const [site] = await db.select({ manualStatus: sites.manualStatus, flags: sites.flags }).from(sites).where(eq(sites.host, h));
    const manual = site?.manualStatus;
    const status = manual === "working" ? "working" : o.verdict;
    await db
      .update(sites)
      .set({
        status,
        bestUrl: o.bestUrl ?? undefined,
        title: o.title || undefined,
        flags: o.flags,
        lastReason: o.reason,
        lastLoadMs: o.loadMs ?? null,
        lastCheckedAt: new Date(),
        nextCheckAt: NEXT_CHECK(o.verdict, recheckHours),
        checkCount: sql`${sites.checkCount} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(sites.host, h));
    await db.insert(checkHistory).values({
      siteId: id,
      host: h,
      result: o.verdict,
      reason: o.reason,
      urlTried: o.bestUrl ?? null,
      method: o.method,
      resolver: o.resolver ?? null,
      httpStatus: o.httpStatus ?? null,
      loadMs: o.loadMs ?? null,
      attempts: o.attempts.slice(0, 40),
    });
  }

  async savePage(p: PageRecord): Promise<number | null> {
    const h = canonicalHost(p.host);
    if (!h) return null;
    const siteId = await this.upsertSite(h, "crawl");
    const rows = await db
      .insert(pages)
      .values({ ...p, host: p.host, siteId, fetchedAt: new Date() })
      .onConflictDoUpdate({
        target: pages.url,
        set: {
          title: p.title,
          text: p.text,
          normalizedText: p.normalizedText,
          wordCount: p.wordCount,
          contentHash: p.contentHash,
          httpStatus: p.httpStatus,
          loadMs: p.loadMs,
          sections: p.sections,
          fetchedAt: new Date(),
        },
      })
      .returning({ id: pages.id });
    return rows[0]?.id ?? null;
  }

  async saveLinks(fromPageId: number | null, fromUrl: string, items: LinkRecord[]): Promise<void> {
    if (!items.length) return;
    const uniq = new Map(items.map((i) => [i.toUrl, i]));
    const values = Array.from(uniq.values()).slice(0, 500).map((i) => ({ fromPageId, fromUrl, toUrl: i.toUrl, toHost: i.toHost, anchorText: i.anchorText.slice(0, 200) }));
    await db.insert(links).values(values).onConflictDoNothing();
    // the database updates itself as new links are found: new hosts start as "unverified"
    const hosts = Array.from(new Set(values.map((v) => canonicalHost(v.toHost)).filter((x): x is string => !!x)));
    if (hosts.length) {
      const deleted = await db.select({ target: userOverrides.target }).from(userOverrides).where(and(eq(userOverrides.kind, "delete"), inArray(userOverrides.target, hosts)));
      const banned = new Set(deleted.map((d) => d.target));
      const fresh = hosts.filter((x) => !banned.has(x));
      if (fresh.length) await db.insert(sites).values(fresh.map((host) => ({ host, source: "link:" + fromUrl.slice(0, 120) }))).onConflictDoNothing();
    }
  }

  async saveTags(host: string, pageId: number | null, items: { tag: string; hits: number }[]): Promise<void> {
    const h = canonicalHost(host);
    if (!h || !items.length) return;
    const siteId = await this.upsertSite(h, "crawl");
    const suppressed = await db
      .select({ value: userOverrides.value, target: userOverrides.target })
      .from(userOverrides)
      .where(and(eq(userOverrides.kind, "wrong_tag"), inArray(userOverrides.target, [h, ...(pageId ? [] : [])])));
    const bad = new Set(suppressed.map((s) => s.value));
    const values = items.filter((i) => !bad.has(i.tag)).map((i) => ({ siteId, pageId, host: h, tag: i.tag, hits: i.hits }));
    if (!values.length) return;
    await db
      .insert(tags)
      .values(values)
      .onConflictDoUpdate({ target: [tags.pageId, tags.tag], set: { hits: sql`excluded.hits` } });
  }

  async isDeleted(host: string): Promise<boolean> {
    const h = canonicalHost(host);
    if (!h) return true;
    const rows = await db.select({ id: userOverrides.id }).from(userOverrides).where(and(eq(userOverrides.kind, "delete"), eq(userOverrides.target, h))).limit(1);
    return rows.length > 0;
  }

  async noteWorking(host: string, url: string, loadMs: number, flags: string[]): Promise<void> {
    const h = canonicalHost(host);
    if (!h) return;
    const id = await this.upsertSite(h, "crawl");
    const [site] = await db.select({ status: sites.status }).from(sites).where(eq(sites.host, h));
    if (!site || site.status === "working") {
      await db.update(sites).set({ lastCheckedAt: new Date(), updatedAt: new Date() }).where(eq(sites.host, h));
      return;
    }
    await db
      .update(sites)
      .set({ status: "working", bestUrl: url, flags, lastReason: "page opened during crawl", lastLoadMs: loadMs, lastCheckedAt: new Date(), checkCount: sql`${sites.checkCount} + 1`, updatedAt: new Date() })
      .where(eq(sites.host, h));
    await db.insert(checkHistory).values({ siteId: id, host: h, result: "working", reason: "page opened during crawl", urlTried: url, method: "crawl", loadMs });
  }
}

export class MemorySink implements Sink {
  readonly persist = false;
  sites = new Map<string, { source: string; status?: Verdict; outcome?: CheckOutcome }>();
  pages: PageRecord[] = [];
  links: { fromUrl: string; items: LinkRecord[] }[] = [];
  tags: { host: string; pageId: number | null; items: { tag: string; hits: number }[] }[] = [];

  async upsertSite(host: string, source: string) {
    if (!this.sites.has(host)) this.sites.set(host, { source });
    return this.sites.size;
  }
  async applyCheck(host: string, outcome: CheckOutcome) {
    this.sites.set(host, { source: "check", status: outcome.verdict, outcome });
  }
  async savePage(p: PageRecord) {
    const i = this.pages.findIndex((x) => x.url === p.url);
    if (i >= 0) this.pages[i] = p;
    else this.pages.push(p);
    return this.pages.length;
  }
  async saveLinks(_id: number | null, fromUrl: string, items: LinkRecord[]) {
    this.links.push({ fromUrl, items });
  }
  async saveTags(host: string, pageId: number | null, items: { tag: string; hits: number }[]) {
    this.tags.push({ host, pageId, items });
  }
  async isDeleted() {
    return false;
  }
}
