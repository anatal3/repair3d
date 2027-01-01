import { db } from "@/db";
import { sites, checkHistory } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  fetchWithResolvers,
  type FetchFn,
  type FetchResult,
} from "./fetcher";
import { getSettings } from "./settings";

export type SiteStatus =
  | "unverified"
  | "working"
  | "unknown"
  | "unreachable"
  | "filtered";

export interface CheckResult {
  status: SiteStatus;
  reason: string;
  loadMs: number;
  isSlow: boolean;
  isIncomplete: boolean;
  resolverUsed?: string;
  method: string;
}

/**
 * Filtering fingerprints — adapted from hatamiarash7/CheckFiltering and the
 * blocking-fingerprints research: injected block-page IPs 10.10.34.34–36,
 * the block page's iframe pointing at 10.10.34.36, and the Persian block text.
 */
export const BLOCKING_IPS = ["10.10.34.34", "10.10.34.35", "10.10.34.36"];
export const BLOCKING_PREFIX = "10.10.34.";

export const FILTER_FINGERPRINTS = [
  "10.10.34.34",
  "10.10.34.35",
  "10.10.34.36",
  "دسترسی به این وب‌سایت مسدود",
  "دسترسی شما به این وب‌سایت مسدود",
  "مسدود می‌باشد",
  "این وب‌سایت مسدود شده است",
  "به دلیل قوانین جمهوری اسلامی ایران",
  "filtering",
  "blocked by filtering",
];

const CAPTCHA_MARKERS = [
  "g-recaptcha",
  "recaptcha",
  "hcaptcha",
  "captcha",
  "cf-challenge",
  "challenges.cloudflare.com",
  "are you a robot",
  "verify you are human",
  "کد امنیتی",
  "کپچا",
  "ربات نیستید",
];

const LOGIN_MARKERS = [
  'type="password"',
  "type='password'",
  "رمز عبور",
  "ورود به حساب",
  "نام کاربری",
  "login",
  "sign in",
];

function hasAny(haystack: string, needles: string[]): string | null {
  const lower = haystack.toLowerCase();
  for (const n of needles) {
    if (lower.includes(n.toLowerCase())) return n;
  }
  return null;
}

/** Detect the injected filtering iframe (block page served with HTTP 200). */
function hasFilteringIframe(html: string): boolean {
  const lower = html.toLowerCase();
  const iframeIdx = lower.indexOf("<iframe");
  if (iframeIdx === -1) return false;
  const slice = lower.slice(iframeIdx, iframeIdx + 500);
  return slice.includes("10.10.34.") || slice.includes("filtering");
}

export function isFilteredResponse(res: FetchResult): string | null {
  // DNS answer or connected IP is a known blocking IP (CheckFiltering method).
  for (const ip of [...(res.dnsIps ?? []), res.remoteAddress ?? ""]) {
    if (BLOCKING_IPS.includes(ip)) return `blocking-ip:${ip}`;
    if (ip.startsWith(BLOCKING_PREFIX)) return `blocking-range:${ip}`;
  }
  if (res.body) {
    const fp = hasAny(res.body, FILTER_FINGERPRINTS);
    if (fp) return `fingerprint:${fp}`;
    if (hasFilteringIframe(res.body)) return "filtering-iframe";
  }
  return null;
}

export function classifyResponse(
  res: FetchResult,
  slowThresholdMs: number,
): { status: SiteStatus; reason: string; isSlow: boolean } {
  const filtered = isFilteredResponse(res);
  if (filtered) {
    return { status: "filtered", reason: filtered, isSlow: false };
  }
  if (res.status === 401 || res.status === 403 || res.status === 429) {
    return {
      status: "unknown",
      reason: `http-${res.status}`,
      isSlow: false,
    };
  }
  if (res.status >= 500) {
    return { status: "unknown", reason: `http-${res.status}`, isSlow: false };
  }
  if (res.status >= 200 && res.status < 400 && res.body) {
    const captcha = hasAny(res.body, CAPTCHA_MARKERS);
    if (captcha) {
      return { status: "unknown", reason: `captcha:${captcha}`, isSlow: false };
    }
    const login = hasAny(res.body, LOGIN_MARKERS);
    if (login) {
      return { status: "unknown", reason: `login:${login}`, isSlow: false };
    }
    return {
      status: "working",
      reason: res.tlsRelaxed ? "tls-relaxed" : "ok",
      isSlow: res.loadMs > slowThresholdMs,
    };
  }
  return { status: "unknown", reason: `http-${res.status}`, isSlow: false };
}

function hostVariants(input: string): string[] {
  try {
    const u = new URL(input);
    const host = u.hostname.replace(/^www\./, "");
    const variants = [host];
    if (!host.startsWith("www.")) variants.push(`www.${host}`);
    return variants;
  } catch {
    return [input];
  }
}

function extractAssetUrls(html: string, baseUrl: string): string[] {
  const urls: string[] = [];
  const re = /(?:src|href)\s*=\s*["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) && urls.length < 40) {
    const raw = m[1];
    if (!raw || raw.startsWith("data:") || raw.startsWith("#")) continue;
    try {
      const abs = new URL(raw, baseUrl).toString();
      if (/\.(css|js|png|jpe?g|gif|svg|webp|ico|woff2?|ttf)(\?|$)/i.test(abs)) {
        urls.push(abs);
      }
    } catch {
      /* ignore */
    }
  }
  return urls.slice(0, 4);
}

/**
 * Verify one site. Priority: NEVER report a site as dead if it can be
 * opened. Attempts: https/http × bare/www, long timeouts, several domestic
 * resolvers, then relaxed-TLS fallback. A site whose own content opens in
 * any way is Working (tagged slow / incomplete as needed).
 */
export async function verifySite(
  inputUrl: string,
  opts?: {
    fetchFn?: FetchFn;
    purpose?: string;
    checkAssets?: boolean;
  },
): Promise<CheckResult> {
  const settings = await getSettings();
  const fetchFn: FetchFn = opts?.fetchFn ?? fetchWithResolvers;
  const purpose = opts?.purpose ?? "verify";
  const hosts = hostVariants(inputUrl);
  let lastError = "no-response";
  let lastLoad = 0;

  for (const scheme of ["https", "http"]) {
    for (const host of hosts) {
      const url = `${scheme}://${host}/`;
      let res = await fetchFn(url, {
        resolvers: settings.resolvers,
        timeoutMs: settings.requestTimeoutMs,
        purpose,
      });
      lastLoad = res.loadMs;
      if (!res.ok && res.status === 0 && /certificate|tls|ssl/i.test(res.error ?? "")) {
        // TLS problem only — retry relaxed; the site may still open.
        res = await fetchFn(url, {
          resolvers: settings.resolvers,
          timeoutMs: settings.requestTimeoutMs,
          purpose,
          relaxedTls: true,
        });
        if (res.ok) res.tlsRelaxed = true;
        lastLoad = res.loadMs;
      }
      if (!res.ok && res.status === 0) {
        lastError = res.error ?? "network-error";
        continue;
      }
      const cls = classifyResponse(res, settings.slowThresholdMs);
      let isIncomplete = false;
      if (cls.status === "working" && opts?.checkAssets !== false) {
        const assets = extractAssetUrls(res.body, res.finalUrl);
        for (const asset of assets) {
          const a = await fetchFn(asset, {
            resolvers: settings.resolvers,
            timeoutMs: Math.min(settings.requestTimeoutMs, 8000),
            purpose: "asset",
            maxBodyBytes: 200_000,
          });
          if (!a.ok) {
            isIncomplete = true;
            break;
          }
        }
      }
      return {
        status: cls.status,
        reason: cls.reason,
        loadMs: res.loadMs,
        isSlow: cls.isSlow,
        isIncomplete,
        resolverUsed: res.resolverUsed,
        method: `${scheme}/${host}`,
      };
    }
  }
  return {
    status: "unreachable",
    reason: lastError,
    loadMs: lastLoad,
    isSlow: false,
    isIncomplete: false,
    method: "all-attempts",
  };
}

/**
 * Verify a site row and persist the result. A manual "mark as working"
 * override wins over the engine (the engine result is still recorded in
 * check_history for honesty).
 */
export async function verifySiteById(siteId: number): Promise<CheckResult> {
  const rows = await db.select().from(sites).where(eq(sites.id, siteId));
  if (!rows.length) throw new Error("site-not-found");
  const site = rows[0];
  const result = await verifySite(site.url);
  await db.insert(checkHistory).values({
    siteId,
    status: result.status,
    reason: result.reason,
    loadMs: result.loadMs,
    resolver: result.resolverUsed,
    method: result.method,
  });
  const effectiveStatus = site.manualWorking ? "working" : result.status;
  await db
    .update(sites)
    .set({
      status: effectiveStatus,
      reason: site.manualWorking
        ? `manual-override(engine:${result.status}/${result.reason})`
        : result.reason,
      lastCheckedAt: new Date(),
      lastLoadMs: result.loadMs,
      isSlow: result.isSlow,
      isIncomplete: result.isIncomplete,
      updatedAt: new Date(),
    })
    .where(eq(sites.id, siteId));
  return result;
}
