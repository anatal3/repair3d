import "server-only";

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { eq, or } from "drizzle-orm";
import { db } from "@/db";
import { checkHistory, crawlJobs, pages, sites, userOverrides } from "@/db/schema";

const execFileAsync = promisify(execFile);
const root = process.cwd();
const python = path.join(root, "var/python");
const enginePath = path.join(root, "engine/engine.py");

export type EngineOptions = {
  timeoutMs?: number;
  depth?: number;
  pageLimit?: number;
  retries?: number;
  slowThreshold?: number;
};

export async function runEngine<T = Record<string, unknown>>(command: string, args: string[] = [], options: EngineOptions = {}): Promise<T> {
  const globalArgs = [
    "--db", process.env.JOSTAR_DB || path.join(root, "var/jostar.sqlite3"),
    "--dictionary", process.env.JOSTAR_DICTIONARY || path.join(root, "engine/dictionary.txt"),
    "--automaton", process.env.JOSTAR_AUTOMATON || path.join(root, "offline_bundle/dictionary.automaton"),
    "--timeout", String(process.env.JOSTAR_TIMEOUT || "20"),
    "--retries", String(options.retries || process.env.JOSTAR_RETRIES || "2"),
    "--slow-threshold", String(options.slowThreshold || process.env.JOSTAR_SLOW_THRESHOLD || "8"),
    "--depth", String(options.depth || process.env.JOSTAR_DEPTH || "4"),
    "--page-limit", String(options.pageLimit || process.env.JOSTAR_PAGE_LIMIT || "100"),
  ];
  const env = {
    ...process.env,
    PYTHONPATH: [python, process.env.PYTHONPATH || ""].filter(Boolean).join(":"),
    JOSTAR_PD_BIN_DIR: process.env.JOSTAR_PD_BIN_DIR || path.join(root, "offline_bundle/bin"),
    JOSTAR_ALLOW_LOOPBACK: process.env.JOSTAR_ALLOW_LOOPBACK || "0",
    JOSTAR_ALLOW_STDLIB_FALLBACK: process.env.JOSTAR_ALLOW_STDLIB_FALLBACK || "1",
    DOMESTIC_DNS_RESOLVERS: process.env.DOMESTIC_DNS_RESOLVERS || "127.0.0.53",
    NO_PROXY: "*",
    no_proxy: "*",
    PDCP_API_KEY: "",
    DISABLE_UPDATE_CHECK: "1",
  };
  try {
    const { stdout, stderr } = await execFileAsync(process.env.JOSTAR_PYTHON || "python3", [enginePath, ...globalArgs, command, ...args], {
      cwd: root,
      env,
      timeout: options.timeoutMs || 120_000,
      maxBuffer: 32 * 1024 * 1024,
    });
    const lines = stdout.trim().split(/\r?\n/).filter(Boolean);
    const last = lines.at(-1) || "{}";
    try {
      return JSON.parse(last) as T;
    } catch {
      throw new Error(`Engine returned invalid JSON: ${last.slice(0, 300)} ${stderr.slice(0, 300)}`);
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Local engine failed: ${detail}`);
  }
}

export type EngineCheck = {
  url: string;
  status: "working" | "unknown" | "unreachable" | "filtered";
  reason: string;
  loadTime: number | null;
  tags?: string[];
  attempts?: Array<{ url: string; status: string; reason: string; loadTime: number; resolver: string; httpStatus: number; transport: string }>;
};

export async function syncCheck(result: EngineCheck) {
  const url = result.url;
  const domain = new URL(url).hostname.replace(/^www\./, "");
  await db.insert(sites).values({
    url,
    domain,
    status: result.status,
    reason: result.reason,
    loadTime: result.loadTime == null ? null : Math.round(result.loadTime * 1000),
    lastCheckedAt: new Date(),
    source: "user",
    updatedAt: new Date(),
  }).onConflictDoUpdate({
    target: sites.url,
    set: { status: result.status, reason: result.reason, loadTime: result.loadTime == null ? null : Math.round(result.loadTime * 1000), lastCheckedAt: new Date(), updatedAt: new Date() },
  });
  const row = await db.select({ id: sites.id }).from(sites).where(eq(sites.url, url)).limit(1);
  const siteId = row[0]?.id;
  if (siteId && result.attempts?.length) {
    await db.insert(checkHistory).values(result.attempts.map((attempt) => ({
      siteId,
      status: attempt.status,
      reason: attempt.reason,
      loadTime: Math.round(attempt.loadTime * 1000),
      resolver: attempt.resolver,
      attemptedUrl: attempt.url,
    })));
  }
  return siteId;
}

export async function syncSearch(query: string, result: { results?: Array<Record<string, unknown>>; pagesScanned?: number; jobId?: number | null; status?: string }, depth: number, pageLimit: number) {
  const results = result.results || [];
  for (const item of results) {
    const url = String(item.exactUrl || item.url || "");
    if (!url) continue;
    let domain = "";
    try { domain = new URL(url).hostname.replace(/^www\./, ""); } catch { continue; }
    await db.insert(sites).values({ url, domain, title: String(item.title || domain), status: "working", source: "discovered", updatedAt: new Date() }).onConflictDoUpdate({ target: sites.url, set: { title: String(item.title || domain), status: "working", updatedAt: new Date() } });
    const site = await db.select({ id: sites.id }).from(sites).where(eq(sites.url, url)).limit(1);
    await db.insert(pages).values({
      siteId: site[0]?.id,
      url,
      title: String(item.title || domain),
      text: String(item.snippet || ""),
      section: item.section ? String(item.section) : null,
      depth: Number(item.depth || 0),
      crawledAt: new Date(),
    }).onConflictDoUpdate({ target: pages.url, set: { title: String(item.title || domain), text: String(item.snippet || ""), section: item.section ? String(item.section) : null, depth: Number(item.depth || 0), crawledAt: new Date() } });
  }
  await db.insert(crawlJobs).values({
    query,
    normalizedQuery: query.toLowerCase(),
    status: result.status || (results.length ? "done" : "done"),
    depthLimit: depth,
    pageLimit,
    pagesScanned: Number(result.pagesScanned || 0),
    foundCount: results.length,
    updatedAt: new Date(),
  });
}

export async function syncOverride(action: string, url?: string, domain?: string, tag?: string) {
  await db.insert(userOverrides).values({ action, url: url || null, domain: domain || null, tag: tag || null });
  const condition = url && domain ? or(eq(sites.url, url), eq(sites.domain, domain)) : url ? eq(sites.url, url) : domain ? eq(sites.domain, domain) : undefined;
  if (!condition) return;
  if (action === "delete") await db.update(sites).set({ deleted: true, updatedAt: new Date() }).where(condition);
  if (action === "manual-working") await db.update(sites).set({ manualWorking: true, status: "working", reason: "override: marked working by user", updatedAt: new Date() }).where(condition);
}
