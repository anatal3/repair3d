// "Never report a site as dead if it can be opened."
import os from "node:os";
import { classify, rank, type Status } from "./classify";
import { direct, render } from "./browser";
import { fetchUrl, networkUp, resolveHost, type FetchResult } from "./net";
import { parsePage, type Parsed } from "./parse";
import { getSettings } from "./settings";
import { dnsxLookup, httpxProbe } from "./tools";

export type Outcome = {
  status: Status;
  reason: string;
  flags: string[];
  method: string;
  url: string;
  httpStatus: number;
  loadMs: number;
  page: Parsed | null;
  inconclusive: boolean;
  networkDown: boolean; // our own connection is down: record nothing
  silent: boolean; // no HTTP response from any attempt
};

export function variants(url: string): string[] {
  const u = new URL(url);
  const otherScheme = new URL(url);
  otherScheme.protocol = u.protocol === "https:" ? "http:" : "https:";
  const list = [u.toString(), otherScheme.toString()];
  if (!/^[\d.]+$/.test(u.hostname)) {
    for (const base of [u, otherScheme]) {
      const v = new URL(base);
      v.hostname = u.hostname.startsWith("www.") ? u.hostname.slice(4) : `www.${u.hostname}`;
      list.push(v.toString());
    }
  }
  return list;
}

async function brokenAssets(page: Parsed, pageUrl: string): Promise<boolean> {
  const host = new URL(pageUrl).host;
  const sample = page.assets.filter((a) => new URL(a).host === host).slice(0, 3);
  for (const asset of sample) {
    const r = await fetchUrl(asset, { timeoutMs: 10000, maxBytes: 4096, delayMs: 100 });
    if (!r.responded || r.status >= 400) return true;
  }
  return false;
}

function fromHtml(html: string, status: number, url: string, loadMs: number): FetchResult {
  return {
    responded: true, url, status, headers: { "content-type": "text/html" }, raw: Buffer.from(html), body: html,
    isText: true, loadMs, truncated: false, badCert: false, address: "", filtered: "", allDnsFailed: false,
    dnsFiltered: false, error: "", connected: true,
  };
}

/**
 * thorough=true: all variants, long retry, browser, httpx, dnsx (site checks).
 * thorough=false: quick look during crawling; callers must not treat a failure as final.
 */
export async function checkUrl(url: string, thorough = true): Promise<Outcome> {
  const config = await getSettings();
  const started = Date.now();
  let best: Outcome | null = null;
  let dnsDead = true;
  let needsRender = false;
  let answered = false; // did any attempt get an HTTP response?
  let raw: FetchResult | null = null;

  const consider = (r: FetchResult, method: string): Outcome => {
    const page = r.responded && r.isText ? parsePage(r.body, r.url, String(r.headers["content-type"] ?? "text/html")) : null;
    const v = classify(r, page, config.slowMs);
    const outcome: Outcome = {
      status: v.status, reason: v.reason, flags: v.flags, method, url: r.url, httpStatus: r.status, loadMs: r.loadMs, page,
      inconclusive: false, networkDown: false, silent: !r.responded && !r.filtered,
    };
    if (!best || rank(outcome.status, outcome.silent) > rank(best.status, best.silent)) {
      best = outcome;
      needsRender = !!v.needsRender;
      raw = r;
    }
    return outcome;
  };
  const isWorking = () => best?.status === "working";

  const rounds: [string[], number][] = [[thorough ? variants(url) : variants(url).slice(0, 3), config.timeoutMs]];
  // Deep links get one long retry, and only if the server at least accepted a connection.
  rounds.push([thorough ? variants(url) : [url], config.longTimeoutMs]);

  for (const [list, timeoutMs] of rounds) {
    if (!thorough && list !== rounds[0][0] && (best as Outcome | null)?.status === "unreachable") break;
    for (const [i, candidate] of list.entries()) {
      // A deep link only falls back to the other scheme when nothing answered.
      if (!thorough && i > 0 && answered) break;
      const r = await fetchUrl(candidate, { timeoutMs });
      if (!r.allDnsFailed) dnsDead = false;
      if (r.responded || r.filtered) answered = true;
      consider(r, `http${list === rounds[0][0] ? "" : "-long"}`);
      if (isWorking()) break;
    }
    // A server that answered (403, CAPTCHA, filter page) will not change with a longer timeout.
    // One that accepted the connection but stayed silent is probably just slow: do retry.
    if (answered) break;
  }

  // Second opinions before giving up: independent network stacks.
  if (thorough && !answered) {
    const host = new URL(url).hostname;
    let { ips } = await resolveHost(host);
    if (config.useExternalTools) {
      const extra = await dnsxLookup(host);
      if (!ips.length) ips = extra.filter((ip) => !ip.startsWith("10.10.34."));
    }
    if (ips.length) {
      for (const candidate of variants(url).slice(0, 2)) {
        const d = config.renderJs ? await direct(candidate, ips[0], config.longTimeoutMs) : null;
        if (d) consider(fromHtml(d.html, d.status, d.url, Date.now() - started), "headless-browser");
        if (isWorking()) break;
        const h = config.useExternalTools ? await httpxProbe(candidate) : null;
        if (h) consider(fromHtml(h.body, h.status, h.url, Date.now() - started), "httpx");
        if (isWorking()) break;
      }
    }
  }

  const result = best! as Outcome;
  const source = raw as FetchResult | null;

  if (result.status === "working" && needsRender && config.renderJs && source) {
    const rendered = await render(result.url, config.longTimeoutMs);
    if (rendered) {
      const page = parsePage(rendered.html, rendered.url);
      const v = classify(fromHtml(rendered.html, rendered.status, rendered.url, result.loadMs), page, config.slowMs);
      if (v.status === "working" && !v.needsRender) {
        result.page = page;
        result.method = "headless-render";
        result.reason = "rendered by headless browser";
      }
    }
    if (result.method !== "headless-render" && !result.flags.includes("incomplete")) result.flags.push("incomplete");
  }

  if (thorough && result.status === "working" && result.page && !result.flags.includes("incomplete")) {
    if (await brokenAssets(result.page, result.url)) result.flags.push("incomplete");
  }

  if (result.status === "unreachable") {
    const offline = !Object.values(os.networkInterfaces()).flat().some((i) => i && !i.internal);
    // If our own network or every resolver is down, this says nothing about the site.
    result.networkDown = offline || !(await networkUp(true));
    result.inconclusive = result.networkDown || dnsDead;
  }
  result.loadMs ||= Date.now() - started;
  return result;
}
