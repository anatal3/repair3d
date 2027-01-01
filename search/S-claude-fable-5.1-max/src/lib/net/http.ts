// Minimal HTTP client on node:http/https with the connection pinned to an IP
// that came from a *domestic* resolver. No global fetch (it would use the OS
// resolver silently), no foreign CDN, no telemetry.
import http from "node:http";
import https from "node:https";
import zlib from "node:zlib";
import { URL } from "node:url";
import type { LookupFunction } from "node:net";
import { logConnection } from "./connlog";
import { isFilteredIp } from "./resolvers";

export interface FetchOptions {
  ip?: string; // pin the TCP connection to this IP (from domestic DNS)
  resolverName?: string;
  timeoutMs?: number;
  maxRedirects?: number;
  maxBytes?: number;
  method?: "GET" | "HEAD";
  purpose?: string;
  persistLog?: boolean;
  headers?: Record<string, string>;
  /** called for every redirect hop; return an IP for the new host or undefined to use OS lookup */
  resolveHop?: (host: string) => Promise<string | undefined>;
}

export interface FetchResult {
  ok: boolean;
  url: string;
  finalUrl: string;
  status: number;
  headers: Record<string, string>;
  body: string;
  bytes: number;
  ms: number;
  ttfbMs: number;
  ip?: string;
  error?: string;
  errorCode?: string;
  tlsAuthorized?: boolean;
  redirects: string[];
  filteredRedirect: boolean; // a hop pointed to 10.10.34.x or known block page
}

const UA = "Mozilla/5.0 (X11; Linux x86_64) IntranetSearch/1.0 (local; shutdown-only; public content)";
const BLOCKPAGE_HOSTS = ["peyvandha.ir", "internet.ir", "10.10.34.34", "10.10.34.35", "10.10.34.36"];

export function isBlockPageHost(host: string): boolean {
  return isFilteredIp(host) || BLOCKPAGE_HOSTS.some((h) => host === h || host.endsWith("." + h));
}

export async function fetchUrl(inputUrl: string, opts: FetchOptions = {}): Promise<FetchResult> {
  const timeoutMs = opts.timeoutMs ?? 30000;
  const maxRedirects = opts.maxRedirects ?? 8;
  const maxBytes = opts.maxBytes ?? 2_000_000;
  const started = Date.now();
  const deadline = started + timeoutMs;
  const redirects: string[] = [];
  let current = inputUrl;
  let ip = opts.ip;
  let filteredRedirect = false;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      return fail(inputUrl, current, started, redirects, "timeout", "ETIMEDOUT", filteredRedirect);
    }
    let u: URL;
    try {
      u = new URL(current);
    } catch {
      return fail(inputUrl, current, started, redirects, "invalid url", "EINVAL", filteredRedirect);
    }
    if (isBlockPageHost(u.hostname)) filteredRedirect = true;
    const r = await requestOnce(u, ip, remaining, maxBytes, opts);
    if (r.kind === "error") {
      return fail(inputUrl, current, started, redirects, r.error, r.code, filteredRedirect, ip);
    }
    const loc = r.headers["location"];
    if (r.status >= 300 && r.status < 400 && loc && hop < maxRedirects) {
      const next = new URL(loc, current).toString();
      redirects.push(next);
      const nextHost = new URL(next).hostname;
      if (isBlockPageHost(nextHost)) filteredRedirect = true;
      if (nextHost !== u.hostname) {
        ip = opts.resolveHop ? await opts.resolveHop(nextHost) : undefined;
      }
      current = next;
      continue;
    }
    return {
      ok: r.status >= 200 && r.status < 400,
      url: inputUrl,
      finalUrl: current,
      status: r.status,
      headers: r.headers,
      body: r.body,
      bytes: r.bytes,
      ms: Date.now() - started,
      ttfbMs: r.ttfbMs,
      ip: r.ip ?? ip,
      tlsAuthorized: r.tlsAuthorized,
      redirects,
      filteredRedirect,
    };
  }
  return fail(inputUrl, current, started, redirects, "too many redirects", "EREDIRECT", filteredRedirect, ip);
}

function fail(url: string, finalUrl: string, started: number, redirects: string[], error: string, code: string, filteredRedirect: boolean, ip?: string): FetchResult {
  return { ok: false, url, finalUrl, status: 0, headers: {}, body: "", bytes: 0, ms: Date.now() - started, ttfbMs: 0, error, errorCode: code, redirects, filteredRedirect, ip };
}

type Once =
  | { kind: "ok"; status: number; headers: Record<string, string>; body: string; bytes: number; ttfbMs: number; ip?: string; tlsAuthorized?: boolean }
  | { kind: "error"; error: string; code: string };

function requestOnce(u: URL, ip: string | undefined, timeoutMs: number, maxBytes: number, opts: FetchOptions): Promise<Once> {
  return new Promise<Once>((resolve) => {
    const isHttps = u.protocol === "https:";
    const mod = isHttps ? https : http;
    const t0 = Date.now();
    let settled = false;
    let connectedIp: string | undefined;
    const done = (r: Once) => {
      if (settled) return;
      settled = true;
      logConnection(
        {
          host: u.hostname,
          ip: connectedIp ?? ip ?? null,
          port: Number(u.port) || (isHttps ? 443 : 80),
          protocol: isHttps ? "https" : "http",
          purpose: opts.purpose ?? "fetch",
          resolver: opts.resolverName ?? (ip ? "pinned" : "system"),
          outcome: r.kind === "ok" ? `HTTP ${r.status}` : `${r.code}: ${r.error}`.slice(0, 200),
          ms: Date.now() - t0,
        },
        opts.persistLog ?? true,
      );
      resolve(r);
    };
    const lookup: LookupFunction | undefined = ip
      ? ((_h, options, cb) => {
          const o = typeof options === "number" ? { family: options } : options;
          const fam = ip.includes(":") ? 6 : 4;
          if (o && typeof o === "object" && "all" in o && o.all) {
            (cb as unknown as (e: null, a: { address: string; family: number }[]) => void)(null, [{ address: ip, family: fam }]);
          } else cb(null, ip, fam);
        })
      : undefined;
    const req = mod.request(
      u,
      {
        method: opts.method ?? "GET",
        lookup,
        timeout: Math.min(timeoutMs, 120000),
        rejectUnauthorized: false, // never call a reachable site dead because of a cert chain / OCSP problem
        servername: isHttps ? u.hostname : undefined,
        headers: {
          "user-agent": UA,
          accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "accept-language": "fa-IR,fa;q=0.9,en;q=0.5",
          "accept-encoding": "gzip, deflate, br",
          connection: "close",
          ...(opts.headers ?? {}),
        },
      },
      (res) => {
        const ttfbMs = Date.now() - t0;
        const headers: Record<string, string> = {};
        for (const [k, v] of Object.entries(res.headers)) headers[k.toLowerCase()] = Array.isArray(v) ? v.join(", ") : String(v ?? "");
        const sock = res.socket as unknown as { authorized?: boolean; remoteAddress?: string };
        connectedIp = sock.remoteAddress;
        const tlsAuthorized = isHttps ? sock.authorized : undefined;
        const chunks: Buffer[] = [];
        let total = 0;
        const hardTimer = setTimeout(() => {
          res.destroy();
          finish(true);
        }, Math.max(1000, timeoutMs - ttfbMs));
        let finished = false;
        const finish = (_truncated: boolean) => {
          if (finished) return;
          finished = true;
          clearTimeout(hardTimer);
          const raw = Buffer.concat(chunks);
          const body = decodeBody(raw, headers);
          done({ kind: "ok", status: res.statusCode ?? 0, headers, body, bytes: total, ttfbMs, ip: connectedIp, tlsAuthorized });
        };
        res.on("data", (c: Buffer) => {
          total += c.length;
          if (total <= maxBytes) chunks.push(c);
          else {
            res.destroy();
            finish(true);
          }
        });
        res.on("end", () => finish(false));
        res.on("error", () => finish(true)); // partial body is still content
        res.on("aborted", () => finish(true));
      },
    );
    req.on("timeout", () => {
      req.destroy(new Error("socket timeout"));
    });
    req.on("error", (e: NodeJS.ErrnoException) => {
      done({ kind: "error", error: e.message, code: e.code ?? "EUNKNOWN" });
    });
    req.end();
  });
}

function decodeBody(raw: Buffer, headers: Record<string, string>): string {
  let buf = raw;
  const enc = (headers["content-encoding"] || "").toLowerCase();
  try {
    if (enc.includes("br")) buf = zlib.brotliDecompressSync(raw);
    else if (enc.includes("gzip")) buf = zlib.gunzipSync(raw);
    else if (enc.includes("deflate")) buf = zlib.inflateSync(raw);
  } catch {
    try {
      // truncated stream: decode what we have
      if (enc.includes("gzip")) buf = zlib.gunzipSync(raw, { finishFlush: zlib.constants.Z_SYNC_FLUSH });
    } catch {
      buf = raw;
    }
  }
  let charset = /charset=([\w-]+)/i.exec(headers["content-type"] || "")?.[1];
  if (!charset) {
    const head = buf.subarray(0, 4096).toString("latin1");
    charset = /charset=["']?([\w-]+)/i.exec(head)?.[1];
  }
  try {
    return new TextDecoder(charset || "utf-8", { fatal: false }).decode(buf);
  } catch {
    return buf.toString("utf8");
  }
}
