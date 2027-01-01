// Verification engine. Priority: never report a site as dead if it can be opened.
// Order: DNS through every domestic resolver -> http/https x with/without www
// over every distinct IP -> long-timeout retry -> headless Chromium (if present).
import { resolveAll } from "@/lib/net/dns";
import { fetchUrl, type FetchResult } from "@/lib/net/http";
import { isFilteredIp, isIpLiteral, type ResolverDef } from "@/lib/net/resolvers";
import { chromiumDumpDom, runHttpx } from "@/lib/net/tools";
import { classifyFetch, extractFacts, isForeignAssetHost, type Classification, type Verdict } from "./classify";
import { candidateUrls, hostOf } from "@/lib/url";
import type { CheckOutcome, Sink } from "@/lib/store";
import { getAllSettings, type AppSettings } from "@/lib/settings";

export interface CheckOptions {
  preferredUrl?: string;
  settings?: AppSettings;
  persistLog?: boolean;
  useTools?: boolean; // httpx/chromium adapters
  skipDns?: boolean;
}

interface Attempt {
  url: string;
  ip?: string;
  resolver?: string;
  status: number;
  ms: number;
  verdict: Verdict;
  reason: string;
  method: string;
}

const RANK: Record<Verdict, number> = { working: 3, unknown: 2, filtered: 1, unreachable: 0 };

export async function checkHost(host: string, opts: CheckOptions = {}): Promise<CheckOutcome> {
  const settings = opts.settings ?? (await getAllSettings());
  const persistLog = opts.persistLog ?? true;
  const attempts: Attempt[] = [];
  const urls = candidateUrls(host, opts.preferredUrl);
  const bare = host.replace(/^www\./, "");

  // 1) DNS through every domestic resolver (and www variant)
  const ipPool: { ip: string; resolver: string; filtered: boolean }[] = [];
  let dnsNote = "";
  const literal = isIpLiteral(bare) || bare === "localhost";
  if (!literal && !opts.skipDns) {
    const answers = (await Promise.all([resolveAll(bare, settings.resolvers, persistLog), resolveAll("www." + bare, settings.resolvers, persistLog)])).flat();
    const seen = new Set<string>();
    for (const a of answers) {
      for (const ip of a.ips) {
        if (seen.has(ip)) continue;
        seen.add(ip);
        ipPool.push({ ip, resolver: a.resolver, filtered: isFilteredIp(ip) });
      }
    }
    const filteredAnswers = answers.filter((a) => a.filtered).map((a) => a.resolver);
    const okAnswers = answers.filter((a) => a.ips.length && !a.filtered).length;
    dnsNote = `dns: ${okAnswers} resolver(s) answered` + (filteredAnswers.length ? `, filtered answer from ${filteredAnswers.join("/")}` : "");
  }
  // real IPs first, filtered ones last (they are only used to confirm the block page)
  ipPool.sort((a, b) => Number(a.filtered) - Number(b.filtered));
  const pins: { ip?: string; resolver?: string }[] = ipPool.length ? ipPool.slice(0, 6) : [{ ip: undefined, resolver: "system" }];

  let best: { cls: Classification; r: FetchResult; url: string; pin: { ip?: string; resolver?: string }; method: string } | null = null;
  const consider = (cls: Classification, r: FetchResult, url: string, pin: { ip?: string; resolver?: string }, method: string) => {
    attempts.push({ url, ip: r.ip ?? pin.ip, resolver: pin.resolver, status: r.status, ms: r.ms, verdict: cls.verdict, reason: cls.reason, method });
    if (!best || RANK[cls.verdict] > RANK[best.cls.verdict] || (cls.verdict === best.cls.verdict && r.ms < best.r.ms && cls.verdict !== "working")) {
      best = { cls, r, url, pin, method };
    }
  };

  // 2) http/https x www over each IP, normal timeout
  outer: for (const pin of pins) {
    for (const url of urls) {
      const r = await fetchUrl(url, { ip: pin.ip, resolverName: pin.resolver, timeoutMs: settings.httpTimeoutMs, purpose: "verify", persistLog });
      const cls = classifyFetch(r, settings.slowThresholdMs);
      consider(cls, r, url, pin, "node-http");
      if (cls.verdict === "working") break outer;
    }
  }

  // 3) long-timeout retry when nothing opened yet
  if (!best || (best as { cls: Classification }).cls.verdict !== "working") {
    for (const pin of pins.slice(0, 2)) {
      for (const url of urls.slice(0, 2)) {
        const r = await fetchUrl(url, { ip: pin.ip, resolverName: pin.resolver, timeoutMs: settings.httpLongTimeoutMs, purpose: "verify-retry", persistLog });
        const cls = classifyFetch(r, settings.slowThresholdMs);
        consider(cls, r, url, pin, "node-http-long");
        if (cls.verdict === "working") break;
      }
      if (best && (best as { cls: Classification }).cls.verdict === "working") break;
    }
  }

  // 4) optional httpx adapter (same resolvers) as an independent second opinion
  if (opts.useTools !== false && (!best || (best as { cls: Classification }).cls.verdict !== "working") && !literal) {
    try {
      const rows = await runHttpx([bare], settings.resolvers, { timeoutSec: Math.ceil(settings.httpLongTimeoutMs / 1000), toolsDir: settings.toolsDir });
      if (rows) {
        for (const row of rows) {
          if (row.failed || !row.status_code) continue;
          const v: Verdict = row.status_code >= 200 && row.status_code < 400 ? "working" : "unknown";
          attempts.push({ url: row.url, status: row.status_code, ms: 0, verdict: v, reason: `httpx: HTTP ${row.status_code}`, method: "httpx" });
        }
      }
    } catch {
      /* adapter failure never changes the verdict */
    }
  }

  // 5) headless browser step (system Chromium) when plain HTTP could not read the content
  if (opts.useTools !== false && (!best || (best as { cls: Classification }).cls.verdict !== "working")) {
    const pin = pins[0];
    const url = urls[0];
    try {
      const dom = await chromiumDumpDom(url, pin.ip, settings.httpLongTimeoutMs, settings.toolsDir);
      if (dom && dom.html.length > 0) {
        const fake: FetchResult = { ok: true, url, finalUrl: url, status: 200, headers: {}, body: dom.html, bytes: dom.html.length, ms: dom.ms, ttfbMs: 0, ip: pin.ip, redirects: [], filteredRedirect: false };
        const cls = classifyFetch(fake, settings.slowThresholdMs);
        consider(cls, fake, url, pin, "chromium");
      }
    } catch {
      /* ignore */
    }
  }

  if (!best) {
    return { verdict: "unreachable", reason: `no answer (${dnsNote || "no dns"})`, flags: [], method: "node-http", attempts };
  }
  const b = best as { cls: Classification; r: FetchResult; url: string; pin: { ip?: string; resolver?: string }; method: string };
  const flags = new Set(b.cls.flags);
  let reason = b.cls.reason;
  if (b.cls.verdict === "working") {
    const inc = await assetsIncomplete(b.r, settings, persistLog);
    if (inc) {
      flags.add("incomplete");
      reason += `; ${inc}`;
    }
    if (b.r.bytes >= 2_000_000) flags.add("partial");
  }
  if (dnsNote) reason += ` [${dnsNote}]`;
  return {
    verdict: b.cls.verdict,
    reason,
    flags: Array.from(flags),
    bestUrl: b.r.finalUrl || b.url,
    title: b.cls.title,
    loadMs: b.r.ms,
    httpStatus: b.r.status,
    method: b.method,
    resolver: b.pin.resolver,
    attempts,
    html: b.cls.verdict === "working" ? b.r.body : undefined,
  };
}

/** "incomplete": same-host assets that fail, or assets on foreign CDNs (never fetched — policy). */
async function assetsIncomplete(r: FetchResult, settings: AppSettings, persistLog: boolean): Promise<string | null> {
  const facts = extractFacts(r.body, r.finalUrl);
  const pageHost = hostOf(r.finalUrl);
  const foreign = new Set<string>();
  const sameHost: string[] = [];
  for (const a of facts.assetUrls) {
    const h = hostOf(a);
    if (!h) continue;
    if (isForeignAssetHost(h)) foreign.add(h);
    else if (h === pageHost && sameHost.length < 4) sameHost.push(a);
  }
  let broken = 0;
  for (const a of sameHost) {
    const res = await fetchUrl(a, { ip: r.ip, timeoutMs: Math.min(15000, settings.httpTimeoutMs), maxBytes: 4096, purpose: "asset-check", persistLog });
    if (!res.ok) broken++;
  }
  const parts: string[] = [];
  if (broken) parts.push(`${broken}/${sameHost.length} same-host assets broken`);
  if (foreign.size) parts.push(`assets on foreign CDN not loaded: ${Array.from(foreign).slice(0, 3).join(", ")}`);
  return parts.length ? parts.join("; ") : null;
}

export async function checkAndRecord(host: string, sink: Sink, opts: CheckOptions = {}): Promise<CheckOutcome> {
  const settings = opts.settings ?? (await getAllSettings());
  const outcome = await checkHost(host, { ...opts, settings });
  await sink.applyCheck(host, outcome, settings.recheckIntervalHours);
  return outcome;
}

export function resolverNames(resolvers: ResolverDef[]): string {
  return resolvers.map((r) => r.name).join(", ");
}
