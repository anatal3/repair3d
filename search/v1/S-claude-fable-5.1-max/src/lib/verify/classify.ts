// Response classification. Fingerprints come from:
//  - hatamiarash7/CheckFiltering: block page = iframe to http://10.10.34.3x/?type=Invalid Site&policy=MainPolicy
//  - margani/netcheck, P1shi/IR-Dns-Scanner: filtered DNS answers point to 10.10.34.0/24
//  - mafalamanero/blocking-fingerprints (unverified list; only the generic markers below are used)
import * as cheerio from "cheerio";
import { normalizePersian } from "@/lib/text/normalize";
import type { FetchResult } from "@/lib/net/http";

export type Verdict = "working" | "unknown" | "unreachable" | "filtered";

export interface Classification {
  verdict: Verdict;
  reason: string;
  flags: string[]; // slow | incomplete | insecure-tls | partial
  title?: string;
  textLength: number;
}

const FILTER_MARKERS = [
  "10.10.34.",
  "peyvandha.ir",
  "type=invalid site",
  "policy=mainpolicy",
];
const FILTER_MARKERS_FA = ["کارگروه تعیین مصادیق", "مصادیق محتوای مجرمانه", "دسترسی به این سایت امکان پذیر نمی باشد", "دسترسی به این سایت امکانپذیر نمیباشد"].map(normalizePersian);

const STRONG_ANTIBOT = ["just a moment", "checking your browser", "cf-browser-verification", "cf_chl_", "cf-chl", "challenge-platform", "__arcsjs", "ddos-guard", "attention required", "verify you are human", "enable javascript and cookies to continue"];
const CAPTCHA_MARKERS = ["recaptcha", "hcaptcha", "g-recaptcha", "captcha", "turnstile", "cf-turnstile"];
const CAPTCHA_MARKERS_FA = ["من ربات نیستم", "ربات نیستید", "در حال بررسی مرورگر", "کد امنیتی را وارد", "تصویر امنیتی", "لطفا صبر کنید"].map(normalizePersian);
const LOGIN_MARKERS_FA = ["ورود به حساب", "رمز عبور", "نام کاربری"].map(normalizePersian);

export const FOREIGN_ASSET_HOSTS = [
  "googleapis.com", "gstatic.com", "google.com", "googletagmanager.com", "google-analytics.com", "cloudflare.com", "cdnjs.cloudflare.com", "jsdelivr.net", "unpkg.com",
  "bootstrapcdn.com", "fontawesome.com", "jquery.com", "cloudfront.net", "akamaihd.net", "facebook.net", "twitter.com", "youtube.com", "vimeo.com", "gravatar.com", "wp.com", "githubusercontent.com",
];

export function isForeignAssetHost(host: string): boolean {
  return FOREIGN_ASSET_HOSTS.some((h) => host === h || host.endsWith("." + h));
}

export interface PageFacts {
  title: string;
  text: string;
  normalizedText: string;
  hasPasswordInput: boolean;
  assetUrls: string[]; // stylesheet/script/img URLs
  htmlLength: number;
}

export function extractFacts(html: string, baseUrl: string): PageFacts {
  const $ = cheerio.load(html || "");
  $("script, style, noscript, template, svg").remove();
  const title = ($("title").first().text() || $("h1").first().text() || "").trim().replace(/\s+/g, " ");
  const text = $("body").text().replace(/\s+/g, " ").trim();
  const assetUrls: string[] = [];
  $("link[rel~='stylesheet'][href], script[src], img[src]").each((_, el) => {
    const v = $(el).attr("href") || $(el).attr("src");
    if (!v || v.startsWith("data:")) return;
    try {
      assetUrls.push(new URL(v, baseUrl).toString());
    } catch {
      /* ignore */
    }
  });
  return {
    title,
    text,
    normalizedText: normalizePersian(text),
    hasPasswordInput: $("input[type='password']").length > 0,
    assetUrls,
    htmlLength: html?.length ?? 0,
  };
}

export function looksFiltered(html: string, facts: PageFacts): boolean {
  const low = html.toLowerCase();
  if (FILTER_MARKERS.some((m) => low.includes(m))) return true;
  return FILTER_MARKERS_FA.some((m) => facts.normalizedText.includes(m));
}

export function antiBotReason(html: string, facts: PageFacts): string | null {
  const low = html.toLowerCase();
  if (STRONG_ANTIBOT.some((m) => low.includes(m))) return "anti-bot challenge page";
  const short = facts.text.length < 3000;
  if (short && (CAPTCHA_MARKERS.some((m) => low.includes(m)) || CAPTCHA_MARKERS_FA.some((m) => facts.normalizedText.includes(m)))) return "CAPTCHA required";
  if (short && facts.hasPasswordInput && facts.text.length < 1500 && (LOGIN_MARKERS_FA.some((m) => facts.normalizedText.includes(m)) || /log\s?in|sign\s?in|password/.test(low))) return "login wall";
  return null;
}

export function classifyFetch(r: FetchResult, slowThresholdMs: number): Classification {
  const flags: string[] = [];
  if (r.ms > slowThresholdMs) flags.push("slow");
  if (r.tlsAuthorized === false) flags.push("insecure-tls");
  if (!r.ok && r.status === 0) {
    return { verdict: "unreachable", reason: `${r.errorCode ?? "error"}: ${r.error ?? "no answer"}`, flags, textLength: 0 };
  }
  const facts = extractFacts(r.body, r.finalUrl);
  if (r.filteredRedirect || looksFiltered(r.body, facts)) {
    return { verdict: "filtered", reason: r.filteredRedirect ? "redirected to filtering address (10.10.34.x / peyvandha)" : "filtering page fingerprint in body", flags, title: facts.title, textLength: facts.text.length };
  }
  const anti = antiBotReason(r.body, facts);
  const s = r.status;
  if (s === 401 || s === 403 || s === 407 || s === 429 || s === 451) {
    return { verdict: "unknown", reason: anti ? `HTTP ${s}: ${anti}` : `HTTP ${s}: server answered but content is not readable`, flags, title: facts.title, textLength: facts.text.length };
  }
  if (s >= 500) {
    return { verdict: "unknown", reason: anti ? `HTTP ${s}: ${anti}` : `HTTP ${s}: server error`, flags, title: facts.title, textLength: facts.text.length };
  }
  if (anti) {
    return { verdict: "unknown", reason: anti, flags, title: facts.title, textLength: facts.text.length };
  }
  if (s >= 200 && s < 400) {
    if (facts.text.length < 40 && facts.htmlLength < 400) flags.push("incomplete");
    return { verdict: "working", reason: `HTTP ${s}: site content opened${r.redirects.length ? ` (after ${r.redirects.length} redirect)` : ""}`, flags, title: facts.title, textLength: facts.text.length };
  }
  // other 4xx (404, 410, ...) on the probed URL: the server is alive and served its own page
  flags.push("incomplete");
  return { verdict: "working", reason: `HTTP ${s}: server alive, served its own error page`, flags, title: facts.title, textLength: facts.text.length };
}
