// Verdict rules. Order matters: filtered > blocked/unreadable > working.
import type { FetchResult } from "./net";
import type { Parsed } from "./parse";

export type Status = "unverified" | "working" | "unknown" | "unreachable" | "filtered";
export type Verdict = { status: Status; reason: string; flags: string[]; needsRender?: boolean };

// OONI Iran fingerprints, via mafalamanero/blocking-fingerprints.
const FILTER_IFRAME = /<iframe[^>]+src\s*=\s*["']?\s*https?:\/\/(10\.10\.\d+\.\d+|\[d0:)/i;
const FILTER_SMALL = /(10\.10\.34\.3[3-6]|peyvandha\.ir\/1-2|internet\.ir\/1-2)/i;

const CHALLENGE =
  /(g-recaptcha|h-captcha|hcaptcha\.com|cf-turnstile|arcaptcha|cf-chl|cf_chl|__arcsjs|challenge-platform|captcha|checking your browser|are you a robot|verify you are human|من ربات نیستم|کد امنیتی را وارد|تایید کنید که انسان)/i;

export function classify(r: FetchResult, page: Parsed | null, slowMs: number): Verdict {
  if (r.filtered) return { status: "filtered", reason: r.filtered, flags: [] };
  if (!r.responded) {
    // Something answered the connection: the content is unreadable, but the server is not dead.
    if (r.connected) return { status: "unknown", reason: `server accepts connections but sends no page (${r.error})`, flags: [] };
    return { status: "unreachable", reason: r.error || "no response", flags: [] };
  }

  const flags: string[] = [];
  if (r.loadMs > slowMs) flags.push("slow");
  if (r.truncated) flags.push("incomplete");
  if (r.badCert) flags.push("bad-cert");
  if (r.dnsFiltered) flags.push("some-dns-filtered");

  const textLength = page?.text.length ?? 0;
  if (FILTER_IFRAME.test(r.body) || (textLength < 1500 && r.body.length < 15000 && FILTER_SMALL.test(r.body))) {
    return { status: "filtered", reason: "Iranian filtering page (iframe/block-page signature)", flags };
  }
  if (r.status >= 400) {
    const why: Record<number, string> = { 401: "login required", 403: "forbidden (403)", 429: "rate limited (429)", 451: "blocked (451)" };
    return { status: "unknown", reason: why[r.status] ?? (r.status >= 500 ? `server error ${r.status}` : `HTTP ${r.status}`), flags };
  }
  if (r.status >= 300) return { status: "unknown", reason: r.error || `unfollowed redirect ${r.status}`, flags };
  if (!r.isText) return { status: "working", reason: "file served", flags };
  if (textLength < 1200 && CHALLENGE.test(r.body)) return { status: "unknown", reason: "CAPTCHA / anti-bot challenge", flags };
  if (page?.hasPassword && textLength < 300) return { status: "unknown", reason: "login wall", flags };
  if (r.status === 204 || r.raw.length === 0) return { status: "unknown", reason: "empty response", flags };

  // A JavaScript shell: ask the headless browser for the real text.
  const needsRender = !!page && textLength < 80 && page.scripts > 0;
  return { status: "working", reason: needsRender ? "page shell only (JavaScript site)" : `HTTP ${r.status}`, flags, needsRender };
}

const RANK: Record<Status, number> = { working: 40, unknown: 30, filtered: 20, unreachable: 10, unverified: 0 };
/** A filter page actually received outweighs another variant that merely connected. */
export const rank = (status: Status, silent: boolean) => (status === "unknown" && silent ? 15 : RANK[status]);
