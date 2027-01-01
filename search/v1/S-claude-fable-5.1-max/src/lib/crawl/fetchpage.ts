// Fetch one page for the crawler: domestic DNS pin per host (cached), robots.txt
// respect, per-host politeness delay and 429 back-off.
import { resolveAll } from "@/lib/net/dns";
import { fetchUrl, type FetchResult } from "@/lib/net/http";
import { isIpLiteral } from "@/lib/net/resolvers";
import type { AppSettings } from "@/lib/settings";
import { hostOf } from "@/lib/url";

const g = globalThis as typeof globalThis & {
  __hostIp?: Map<string, { ip?: string; resolver?: string; at: number }>;
  __hostLast?: Map<string, number>;
  __robots?: Map<string, { disallow: string[]; at: number }>;
};
g.__hostIp ??= new Map();
g.__hostLast ??= new Map();
g.__robots ??= new Map();

export async function pinFor(host: string, settings: AppSettings, persistLog: boolean): Promise<{ ip?: string; resolver?: string }> {
  if (isIpLiteral(host) || host === "localhost") return {};
  const c = g.__hostIp!.get(host);
  if (c && Date.now() - c.at < 30 * 60_000) return c;
  const answers = await resolveAll(host, settings.resolvers, persistLog);
  const good = answers.find((a) => a.ips.length && !a.filtered);
  const pin = { ip: good?.ips[0], resolver: good?.resolver, at: Date.now() };
  g.__hostIp!.set(host, pin);
  return pin;
}

async function politeWait(host: string, delayMs: number) {
  const last = g.__hostLast!.get(host) ?? 0;
  const wait = last + delayMs - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  g.__hostLast!.set(host, Date.now());
}

async function robotsAllows(url: string, pin: { ip?: string; resolver?: string }, settings: AppSettings, persistLog: boolean): Promise<boolean> {
  const u = new URL(url);
  const key = u.origin;
  let entry = g.__robots!.get(key);
  if (!entry || Date.now() - entry.at > 6 * 3600_000) {
    const r = await fetchUrl(`${key}/robots.txt`, { ip: pin.ip, resolverName: pin.resolver, timeoutMs: 15000, maxBytes: 200_000, purpose: "robots", persistLog });
    const disallow: string[] = [];
    if (r.ok && r.status === 200 && /user-agent/i.test(r.body)) {
      let applies = false;
      for (const raw of r.body.split(/\r?\n/)) {
        const line = raw.split("#")[0].trim();
        const m = /^(user-agent|disallow|allow)\s*:\s*(.*)$/i.exec(line);
        if (!m) continue;
        const [, k, v] = m;
        if (k.toLowerCase() === "user-agent") applies = v.trim() === "*";
        else if (applies && k.toLowerCase() === "disallow" && v.trim()) disallow.push(v.trim());
      }
    }
    entry = { disallow, at: Date.now() };
    g.__robots!.set(key, entry);
  }
  const path = u.pathname + u.search;
  return !entry.disallow.some((d) => d !== "/" && path.startsWith(d)) && !entry.disallow.includes("/");
}

export async function fetchPageForCrawl(url: string, settings: AppSettings, persistLog: boolean): Promise<{ result: FetchResult | null; pin: { ip?: string; resolver?: string }; skipped?: string }> {
  const host = hostOf(url);
  const pin = await pinFor(host, settings, persistLog);
  if (!(await robotsAllows(url, pin, settings, persistLog))) return { result: null, pin, skipped: "robots.txt disallow" };
  await politeWait(host, settings.perHostDelayMs);
  let result = await fetchUrl(url, { ip: pin.ip, resolverName: pin.resolver, timeoutMs: settings.httpTimeoutMs, purpose: "crawl", persistLog });
  if (result.status === 429) {
    await new Promise((r) => setTimeout(r, 10_000));
    result = await fetchUrl(url, { ip: pin.ip, resolverName: pin.resolver, timeoutMs: settings.httpLongTimeoutMs, purpose: "crawl-retry", persistLog });
  } else if (!result.ok && result.status === 0) {
    // one long retry — a slow page is still a working page
    result = await fetchUrl(url, { ip: pin.ip, resolverName: pin.resolver, timeoutMs: settings.httpLongTimeoutMs, purpose: "crawl-retry", persistLog });
  }
  return { result, pin };
}
