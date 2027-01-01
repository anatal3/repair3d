/**
 * Verification engine. Priority: NEVER call a site dead unless nothing answered.
 * Strategy per site: https/http × (host, www.host) against several domestic
 * DNS resolvers (explicit setServers on every lookup), then long timeouts,
 * then a headless-browser slot (unavailable in this build — logged honestly).
 * Any readable content — even slow or partly broken — is WORKING.
 */
import dns from "dns";
import { Agent, fetch as undiciFetch } from "undici";
import crypto from "crypto";
import { db } from "@/db";
import { sites, checkHistory } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getSettings, type AppSettings } from "./settings";
import { normalizeUrl, domainOf } from "./persian";
import { stripHtml, extractLinks, detectBlocking } from "./html";

export type Outcome = "working" | "unknown" | "unreachable" | "filtered";
export interface AttemptRecord {
  method: string;
  resolver: string;
  url: string;
  ok: boolean;
  httpStatus?: number;
  ms?: number;
  reason?: string;
  error?: string;
  ips?: string[];
}
export interface CheckResult {
  outcome: Outcome;
  httpStatus: number | null;
  loadTimeMs: number | null;
  reason: string | null;
  slow: boolean;
  incomplete: boolean;
  finalUrl?: string;
  title?: string | null;
  bytes?: number;
  attempts: AttemptRecord[];
}

const MAX_BYTES = 512 * 1024;

function ipToLong(ip: string): number | null {
  const m = ip.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return null;
  return (Number(m[1]) << 24 | Number(m[2]) << 16 | Number(m[3]) << 8 | Number(m[4])) >>> 0;
}
function ipInRange(ip: string, cidr: string): boolean {
  const [base, bitsStr] = cidr.split("/");
  const bits = Number(bitsStr);
  const a = ipToLong(ip), b = ipToLong(base);
  if (a === null || b === null || !Number.isFinite(bits)) return false;
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (a & mask) === (b & mask);
}
export const __test = { ipInRange };

function isLiteralIp(host: string): boolean {
  return /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(":");
}

export function resolveWith(resolverIp: string, hostname: string, timeoutMs: number): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const r = new dns.Resolver({ timeout: timeoutMs, tries: 1 });
    try {
      r.setServers([resolverIp]);
    } catch (e) {
      return reject(e);
    }
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      reject(new Error("dns_timeout"));
    }, timeoutMs + 250);
    r.resolve4(hostname, (err, addrs) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (err || !addrs || addrs.length === 0) return reject(err ?? new Error("dns_empty"));
      resolve(addrs);
    });
  });
}

export async function dnsLookupFor(hostname: string, setting: AppSettings): Promise<Map<string, { ips: string[]; error?: string }>> {
  const map = new Map<string, { ips: string[]; error?: string }>();
  if (isLiteralIp(hostname)) {
    map.set("system", { ips: [hostname] });
    return map;
  }
  for (const r of setting.dnsResolvers) {
    if (r === "system") {
      try {
        const ips = await dns.promises.resolve4(hostname);
        map.set("system", { ips });
      } catch (e) {
        map.set("system", { ips: [], error: e instanceof Error ? e.message : String(e) });
      }
      continue;
    }
    try {
      const ips = await resolveWith(r, hostname, setting.dnsTimeoutMs);
      map.set(r, { ips });
    } catch (e) {
      map.set(r, { ips: [], error: e instanceof Error ? e.message : String(e) });
    }
  }
  return map;
}

export function makeAgent(ips: string[], timeoutMs: number): Agent {
  const entries = ips.map((a) => ({ address: a, family: a.includes(":") ? 6 : 4 }));
  return new Agent({
    connect: {
      timeout: timeoutMs,
      lookup: (_hostname: string, options: { all?: boolean }, callback: (err: NodeJS.ErrnoException | null, address: string | { address: string; family: number }[], family?: number) => void) => {
        if (options && options.all) return callback(null, entries);
        callback(null, entries[0].address, entries[0].family);
      },
    },
  });
}

async function readBodyCapped(res: { body: NodeJS.ReadableStream | null }, cap: number): Promise<{ buf: Buffer; truncated: boolean }> {
  const chunks: Buffer[] = [];
  let total = 0;
  let truncated = false;
  const stream = res.body;
  if (!stream) return { buf: Buffer.alloc(0), truncated: false };
  for await (const chunk of stream as AsyncIterable<Buffer>) {
    const b = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    if (total + b.length > cap) {
      chunks.push(b.subarray(0, cap - total));
      total = cap;
      truncated = true;
      break;
    }
    chunks.push(b);
    total += b.length;
  }
  return { buf: Buffer.concat(chunks), truncated };
}

export function filteringHitCheck(html: string, setting: AppSettings): string | null {
  const low = html.toLowerCase();
  for (const fp of setting.filterFingerprints) {
    if (fp && low.includes(fp.toLowerCase())) return `fingerprint:${fp.slice(0, 60)}`;
  }
  // injected iframe pointing at the filtering infrastructure
  const m = html.match(/<iframe[^>]+src=["']([^"']+)["'][^>]*>/i);
  if (m && /(10\.10\.34\.|filter|فیلتر)/i.test(m[1])) return `injected-iframe:${m[1].slice(0, 80)}`;
  return null;
}

function candidateUrls(rawUrl: string): { method: string; url: string }[] {
  const norm = normalizeUrl(rawUrl);
  if (!norm) return [];
  const u = new URL(norm);
  const host = u.hostname;
  const port = u.port ? `:${u.port}` : "";
  const path = u.pathname === "/" && !u.search ? "/" : u.pathname + u.search;
  const bareHost = host.replace(/^www\./, "");
  const bare = bareHost + port;
  const out = [
    { method: "https", url: `https://${bare}${path}` },
    { method: "http", url: `http://${bare}${path}` },
  ];
  // www variants only for real domain names — never for literal IPs
  if (!isLiteralIp(bareHost)) {
    const www = `www.${bareHost}${port}`;
    out.push({ method: "https-www", url: `https://${www}${path}` });
    out.push({ method: "http-www", url: `http://${www}${path}` });
  }
  return out;
}

export async function verifyUrl(rawUrl: string, setting?: AppSettings): Promise<CheckResult> {
  const s = setting ?? (await getSettings());
  const norm = normalizeUrl(rawUrl) ?? rawUrl;
  const host = new URL(norm).hostname;
  const startedWall = Date.now();
  const budget = setting?.requestTimeoutMs ? Math.max(20000, setting.requestTimeoutMs * 3) : 36000;
  const attempts: AttemptRecord[] = [];

  // Stage 1 — DNS once per resolver; if any resolver maps the host into a filtering range we stop there.
  const dnsMap = await dnsLookupFor(host, s);
  for (const [resolver, res] of dnsMap) {
    for (const ip of res.ips) {
      for (const range of s.filterRanges) {
        if (ipInRange(ip, range)) {
          attempts.push({ method: "dns", resolver, url: norm, ok: false, ips: res.ips, reason: `filtering-range:${range}` });
          return {
            outcome: "filtered", httpStatus: null, loadTimeMs: null,
            reason: `آدرس دامنه در بازهٔ فیلترینگ (${range}) توسط ${resolver}`,
            slow: false, incomplete: false, attempts,
          };
        }
      }
    }
  }

  const anyDnsWorked = [...dnsMap.values()].some((v) => v.ips.length > 0);
  const resolversForFetch = [...dnsMap.entries()].filter(([, v]) => v.ips.length > 0);

  // Stage 2 — HTTP(S) with explicit per-resolver lookup via undici dispatcher
  for (const cand of candidateUrls(norm)) {
    for (const [resolver, res] of resolversForFetch) {
      if (Date.now() - startedWall > budget) {
        attempts.push({ method: cand.method, resolver, url: cand.url, ok: false, error: "budget-exceeded" });
        continue;
      }
      const started = Date.now();
      const agent = makeAgent(res.ips, s.requestTimeoutMs);
      try {
        const response = await undiciFetch(cand.url, {
          dispatcher: agent,
          redirect: "follow",
            headers: { "user-agent": s.userAgent, "accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" },
          signal: AbortSignal.timeout(s.requestTimeoutMs),
        });
        const { buf, truncated } = await readBodyCapped(response as never, MAX_BYTES);
        const ms = Date.now() - started;
        const html = buf.toString("utf8");
        const status = response.status;
        // Filtering page with HTTP 200 — never count as working
        const fhit = filteringHitCheck(html, s);
        if (fhit) {
          attempts.push({ method: cand.method, resolver, url: cand.url, ok: false, httpStatus: status, ms, reason: fhit, ips: res.ips });
          return { outcome: "filtered", httpStatus: status, loadTimeMs: ms, reason: `صفحهٔ فیلترینگ (${fhit}) — HTTP ${status}`, slow: false, incomplete: false, finalUrl: response.url, attempts };
        }
        if (status === 401 || status === 403) {
          attempts.push({ method: cand.method, resolver, url: cand.url, ok: false, httpStatus: status, ms, reason: `http_${status}`, ips: res.ips });
          return finish("unknown", status, ms, `HTTP ${status} — دسترسی محدود/نیازمند ورود`, null, attempts, response.url);
        }
        if (status >= 500) {
          attempts.push({ method: cand.method, resolver, url: cand.url, ok: false, httpStatus: status, ms, reason: `http_${status}`, ips: res.ips });
          return finish("unknown", status, ms, `خطای سرور HTTP ${status}`, null, attempts, response.url);
        }
        if (status >= 200 && status < 400) {
          const { title, text } = stripHtml(html);
          const blocking = detectBlocking(html, text);
          if (blocking.kind) {
            attempts.push({ method: cand.method, resolver, url: cand.url, ok: false, httpStatus: status, ms, reason: `${blocking.kind}:${blocking.detail ?? ""}`, ips: res.ips });
            return finish("unknown", status, ms, blocking.kind === "captcha" ? "کپچا/پادبات — محتوا قابل خواندن نیست" : "صفحهٔ ورود — محتوا پشت لاگین است", title, attempts, response.url);
          }
          const slow = ms > s.slowThresholdMs;
          const incomplete = truncated || !title;
          attempts.push({ method: cand.method, resolver, url: cand.url, ok: true, httpStatus: status, ms, ips: res.ips });
          return {
            outcome: "working", httpStatus: status, loadTimeMs: ms,
            reason: [slow ? "کند (slow)" : null, incomplete ? "ناقص/بدون‌عنوان (incomplete)" : null].filter(Boolean).join("، ") || null,
            slow, incomplete, finalUrl: response.url, title, bytes: buf.length, attempts,
          };
        }
        attempts.push({ method: cand.method, resolver, url: cand.url, ok: false, httpStatus: status, ms, reason: `http_${status}`, ips: res.ips });
      } catch (e) {
        const ms = Date.now() - started;
        attempts.push({ method: cand.method, resolver, url: cand.url, ok: false, ms, error: e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 200) : String(e), ips: res.ips });
      } finally {
        await agent.close().catch(() => undefined);
      }
    }
  }

  // Stage 3 — headless browser (katana/Playwright in the offline bundle). Not available in this build; logged honestly.
  attempts.push({ method: "headless", resolver: "n/a", url: norm, ok: false, error: "headless-unavailable-in-this-build (Playwright ships in the offline bundle)" });

  if (!anyDnsWorked) {
    return { outcome: "unreachable", httpStatus: null, loadTimeMs: null, reason: "DNS هیچ جوابی نداد (همهٔ resolverهای داخلی)", slow: false, incomplete: false, attempts };
  }
  return { outcome: "unreachable", httpStatus: null, loadTimeMs: null, reason: "هیچ پاسخی از سرور دریافت نشد پس از همهٔ تلاش‌ها", slow: false, incomplete: false, attempts };
}

function finish(outcome: Outcome, httpStatus: number | null, ms: number | null, reason: string, title: string | null | undefined, attempts: AttemptRecord[], finalUrl?: string): CheckResult {
  return { outcome, httpStatus, loadTimeMs: ms, reason, slow: false, incomplete: false, title: title ?? null, attempts, finalUrl };
}

/** Verify a site row and persist everything (check_history + site status). */
export async function verifySite(siteId: number): Promise<CheckResult> {
  const [site] = await db.select().from(sites).where(eq(sites.id, siteId)).limit(1);
  if (!site) throw new Error("سایت یافت نشد");
  const s = await getSettings();
  const result = await verifyUrl(site.url, s);
  await db
    .update(sites)
    .set({
      status: result.outcome,
      httpStatus: result.httpStatus,
      loadTimeMs: result.loadTimeMs,
      reason: result.reason,
      slow: result.slow,
      incomplete: result.incomplete,
      lastCheckedAt: new Date(),
    })
    .where(eq(sites.id, siteId));
  await db.insert(checkHistory).values({
    siteId,
    outcome: result.outcome,
    httpStatus: result.httpStatus,
    loadTimeMs: result.loadTimeMs,
    reason: result.reason,
    resolver: result.attempts.map((a) => a.resolver).filter((v, i, a) => a.indexOf(v) === i).join(",").slice(0, 200),
    method: result.attempts.map((a) => a.method).filter((v, i, a) => a.indexOf(v) === i).join(",").slice(0, 100),
    error: JSON.stringify(result.attempts.map(({ ips, ...a }) => ({ ...a, ips: ips?.slice(0, 2) }))).slice(0, 4000),
  });
  return result;
}

export function contentHash(text: string): string {
  return crypto.createHash("sha256").update(text).digest("hex").slice(0, 32);
}
