// The only HTTP/DNS egress of the engine. DNS uses the configured domestic /
// system resolvers only, and every connection is logged.
import dns from "node:dns";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";
import { FOREIGN_DNS, getSettings } from "./settings";
import { isForeignHost } from "./url";

export const USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64) IntranetSearch/1.0 (local, personal)";

/** Injected by the acceptance tests only. No env var or UI setting can reach these. */
export const hooks: {
  resolve?: (host: string) => string[] | null;
  connectivity?: () => Promise<boolean>;
  bertina?: string;
  networkDown?: () => boolean;
} = {};

export type LogEntry = { at: Date; via: string; host: string; address: string; url: string; outcome: string };
type NetState = { ring: LogEntry[]; pending: LogEntry[] };
const g = globalThis as typeof globalThis & { __netState?: NetState };
export const netState: NetState = (g.__netState ??= { ring: [], pending: [] });

export function logConnection(via: string, host: string, address: string, url: string, outcome: string) {
  const entry = { at: new Date(), via, host, address, url: url.slice(0, 500), outcome: outcome.slice(0, 200) };
  netState.ring.unshift(entry);
  if (netState.ring.length > 1000) netState.ring.pop();
  if (via !== "probe") {
    netState.pending.push(entry);
    if (netState.pending.length > 5000) netState.pending.shift();
  }
}

export function isFilterAddress(ip: string) {
  return /^10\.10\.34\./.test(ip) || /^d0::11$/i.test(ip);
}

export function systemResolvers(): string[] {
  const read = (file: string) => {
    try {
      return [...fs.readFileSync(file, "utf8").matchAll(/^nameserver\s+(\S+)/gm)].map((m) => m[1]);
    } catch {
      return [];
    }
  };
  // systemd-resolved (Ubuntu) keeps the real upstream servers here.
  const upstream = read("/run/systemd/resolve/resolv.conf");
  return upstream.length ? upstream : read("/etc/resolv.conf");
}

export function systemResolverIsForeign() {
  return systemResolvers().some((ip) => FOREIGN_DNS.has(ip));
}

/** Web pages must not be able to point the crawler at this machine's own services. */
const isLocal = (ip: string) => /^(127\.|0\.|169\.254\.)/.test(ip) || ip === "::1";

export type Resolution = { ips: string[]; filtered: boolean; allFailed: boolean; errors: string[] };
const dnsCache = new Map<string, { at: number; value: Resolution }>();
export const clearDnsCache = () => dnsCache.clear();

export async function resolveHost(host: string, fresh = false): Promise<Resolution> {
  if (net.isIP(host)) return { ips: isFilterAddress(host) || (isLocal(host) && !hooks.resolve) ? [] : [host], filtered: isFilterAddress(host), allFailed: false, errors: [] };
  const injected = hooks.resolve?.(host);
  if (injected) {
    return { ips: injected.filter((i) => !isFilterAddress(i)), filtered: injected.some(isFilterAddress), allFailed: false, errors: [] };
  }
  const cached = dnsCache.get(host);
  if (!fresh && cached && Date.now() - cached.at < 5 * 60_000) return cached.value;

  const { resolvers } = await getSettings();
  const found = new Set<string>();
  const errors: string[] = [];
  let answered = false;
  let enough!: () => void;
  // One slow or dead resolver must not stall every lookup.
  const early = new Promise<void>((done) => (enough = done));
  const all = Promise.all(
    resolvers.map(async (server) => {
      try {
        let ips: string[];
        if (server === "system") {
          if (systemResolverIsForeign()) return void errors.push("system: foreign resolver skipped");
          ips = (await withTimeout(dns.promises.lookup(host, { all: true, family: 4 }), 8000)).map((a) => a.address);
        } else {
          const r = new dns.promises.Resolver({ timeout: 4000, tries: 2 });
          r.setServers([server]);
          ips = await r.resolve4(host);
        }
        answered = true;
        ips.forEach((ip) => found.add(ip));
        if (ips.some((ip) => !isFilterAddress(ip))) setTimeout(enough, 1200);
        logConnection("dns", host, server, "", ips.join(",") || "empty");
      } catch (e) {
        const code = (e as NodeJS.ErrnoException).code ?? "error";
        if (code === "ENOTFOUND" || code === "ENODATA") answered = true;
        errors.push(`${server}: ${code}`);
        logConnection("dns", host, server, "", code);
      }
    }),
  );
  await Promise.race([all, early]);
  const value: Resolution = {
    ips: [...found].filter((ip) => !isFilterAddress(ip) && !isLocal(ip)),
    filtered: [...found].some(isFilterAddress),
    allFailed: !answered,
    errors,
  };
  if (answered) health.lastOk = Date.now();
  if (answered) dnsCache.set(host, { at: Date.now(), value });
  if (dnsCache.size > 5000) dnsCache.clear();
  return value;
}

// ---------- is OUR network up? ----------
const gh = globalThis as typeof globalThis & { __netHealth?: { lastOk: number; at: number; up: boolean; pending: Promise<boolean> | null } };
const health = (gh.__netHealth ??= { lastOk: 0, at: 0, up: true, pending: null });
export const lastKnownNetworkUp = () => health.up;

/**
 * False when no configured resolver answers at all (Wi-Fi off, modem down).
 * Failures seen then say nothing about the sites. force=true asks again now.
 */
export async function networkUp(force = false): Promise<boolean> {
  if (hooks.networkDown) return (health.up = !hooks.networkDown());
  if (hooks.resolve) return true;
  if (!force && Date.now() - health.lastOk < 15_000) return (health.up = true);
  // A known "down" is re-asked every 5 s; an old "up" is never trusted after a failure.
  if (!health.up && Date.now() - health.at < 5_000) return false;
  health.pending ??= resolveHost("search.bertina.ir", true)
    .then((r) => {
      health.up = !r.allFailed;
      health.at = Date.now();
      if (!health.up) health.lastOk = 0;
      return health.up;
    })
    .finally(() => (health.pending = null));
  return health.pending;
}

export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(Object.assign(new Error("timeout"), { code: "ETIMEOUT" })), ms);
    promise.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}

// ---------- politeness: one request per host at a time, with a delay ----------
const hostChain = new Map<string, Promise<void>>();
const hostCooldown = new Map<string, number>();
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function politely<T>(host: string, delayMs: number, fn: () => Promise<T>): Promise<T> {
  const previous = hostChain.get(host) ?? Promise.resolve();
  let release!: () => void;
  hostChain.set(host, new Promise<void>((r) => (release = r)));
  await previous;
  const wait = (hostCooldown.get(host) ?? 0) - Date.now();
  if (wait > 0) await sleep(Math.min(wait, 60_000));
  try {
    return await fn();
  } finally {
    hostCooldown.set(host, Math.max(hostCooldown.get(host) ?? 0, Date.now() + delayMs));
    release();
  }
}

export type FetchResult = {
  responded: boolean;
  url: string;
  status: number;
  headers: http.IncomingHttpHeaders;
  raw: Buffer;
  body: string;
  isText: boolean;
  loadMs: number;
  truncated: boolean;
  badCert: boolean;
  address: string;
  filtered: string; // non-empty = why
  allDnsFailed: boolean;
  dnsFiltered: boolean;
  error: string;
  connected: boolean; // TCP was accepted even if no HTTP answer came
};

const empty = (url: string, extra: Partial<FetchResult> = {}): FetchResult => ({
  responded: false, url, status: 0, headers: {}, raw: Buffer.alloc(0), body: "", isText: true,
  loadMs: 0, truncated: false, badCert: false, address: "", filtered: "", allDnsFailed: false,
  dnsFiltered: false, error: "", connected: false, ...extra,
});

const TEXTUAL = /^(text\/|application\/(xhtml|xml|json|javascript|rss|atom))/i;

function decompress(buf: Buffer, encoding: string): Buffer {
  try {
    const flush = { finishFlush: zlib.constants.Z_SYNC_FLUSH, maxOutputLength: 32 * 1024 * 1024 };
    if (encoding.includes("br")) {
      return zlib.brotliDecompressSync(buf, { finishFlush: zlib.constants.BROTLI_OPERATION_FLUSH, maxOutputLength: flush.maxOutputLength });
    }
    if (encoding.includes("gzip")) return zlib.gunzipSync(buf, flush);
    if (encoding.includes("deflate")) return zlib.inflateSync(buf, flush);
  } catch {
    return Buffer.alloc(0);
  }
  return buf;
}

export function decodeBody(buf: Buffer, contentType: string): string {
  const head = buf.subarray(0, 2048).toString("latin1");
  const charset = /charset=["']?([\w-]+)/i.exec(contentType)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1] ?? "utf-8";
  try {
    return new TextDecoder(charset.toLowerCase()).decode(buf); // handles windows-1256
  } catch {
    return buf.toString("utf8");
  }
}

function requestOnce(url: URL, ip: string, timeoutMs: number, maxBytes: number): Promise<FetchResult> {
  const started = Date.now();
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let res: http.IncomingMessage | null = null;
    let badCert = false;
    let connected = false;
    let settled = false;
    const finish = (truncated: boolean, error = "") => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      req.destroy();
      const loadMs = Date.now() - started;
      logConnection("http", url.host, ip, url.toString(), res ? `HTTP ${res.statusCode}${truncated ? " partial" : ""}` : error);
      if (res) health.lastOk = Date.now();
      if (!res) return resolve(empty(url.toString(), { error: error || "no response", address: ip, loadMs, connected }));
      const type = String(res.headers["content-type"] ?? "");
      const raw = decompress(Buffer.concat(chunks), String(res.headers["content-encoding"] ?? ""));
      const isText = !type || TEXTUAL.test(type);
      resolve(empty(url.toString(), {
        responded: true, status: res.statusCode ?? 0, headers: res.headers, raw, isText,
        body: isText ? decodeBody(raw, type) : "", loadMs, truncated, badCert, address: ip, error,
      }));
    };
    const lookup: net.LookupFunction = (_h, options, cb) => {
      if ((options as dns.LookupOptions).all) (cb as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, [{ address: ip, family: 4 }]);
      else cb(null, ip, 4);
    };
    const lib = url.protocol === "https:" ? https : http;
    const req = lib.request(
      url,
      {
        method: "GET",
        agent: false,
        lookup: net.isIP(url.hostname) ? undefined : lookup,
        rejectUnauthorized: false, // expired certificates still "open"; flagged below
        // Be as tolerant as possible with old servers: a site that opens is not dead.
        minVersion: "TLSv1",
        ciphers: "DEFAULT@SECLEVEL=0",
        insecureHTTPParser: true,
        maxHeaderSize: 64 * 1024,
        servername: net.isIP(url.hostname) ? undefined : url.hostname,
        headers: {
          "user-agent": USER_AGENT,
          accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5",
          "accept-language": "fa-IR,fa;q=0.9,en;q=0.6",
          "accept-encoding": "gzip, deflate, br",
        },
      },
      (response) => {
        res = response;
        const socket = response.socket as import("node:tls").TLSSocket;
        badCert = url.protocol === "https:" && socket.authorized === false;
        const type = String(response.headers["content-type"] ?? "");
        // Never download files: headers are enough.
        if ((type && !TEXTUAL.test(type)) || /attachment/i.test(String(response.headers["content-disposition"] ?? ""))) {
          return finish(false);
        }
        response.on("data", (c: Buffer) => {
          chunks.push(c);
          size += c.length;
          if (size >= maxBytes) finish(true);
        });
        response.on("end", () => finish(false));
        response.on("aborted", () => finish(true, "connection cut"));
        response.on("error", (e) => finish(true, e.message));
      },
    );
    const deadline = setTimeout(() => finish(true, "timeout"), timeoutMs);
    req.on("socket", (socket) => socket.once("connect", () => (connected = true)));
    req.on("error", (e: NodeJS.ErrnoException) => finish(true, e.code || e.message));
    req.end();
  });
}

export type FetchOptions = { timeoutMs?: number; maxBytes?: number; delayMs?: number };

/** GET with manual redirects; every hop is resolved by our resolvers. */
export async function fetchUrl(input: string, options: FetchOptions = {}): Promise<FetchResult> {
  const config = await getSettings();
  const timeoutMs = options.timeoutMs ?? config.timeoutMs;
  let current = new URL(input);
  let elapsed = 0;
  for (let hop = 0; hop < 8; hop++) {
    if (isForeignHost(current.hostname)) {
      // A redirect to a foreign platform still means the first server answered.
      return empty(current.toString(), { error: "foreign host, never contacted", responded: hop > 0, status: hop > 0 ? 302 : 0 });
    }
    const resolution = await resolveHost(current.hostname);
    if (!resolution.ips.length) {
      return empty(current.toString(), {
        filtered: resolution.filtered ? "DNS returned a filtering address (10.10.34.0/24)" : "",
        allDnsFailed: resolution.allFailed,
        error: resolution.filtered ? "filtered DNS" : `DNS: ${resolution.errors.join("; ") || "no address"}`,
      });
    }
    let result = empty(current.toString(), { error: "no address" });
    for (const ip of resolution.ips.slice(0, 3)) {
      result = await politely(current.host, options.delayMs ?? config.delayMs, () =>
        requestOnce(current, ip, timeoutMs, options.maxBytes ?? 8 * 1024 * 1024),
      );
      if (result.responded) break;
    }
    result.dnsFiltered = resolution.filtered;
    elapsed += result.loadMs;
    result.loadMs = elapsed;
    if (result.status === 429 || result.status === 503) {
      const retry = Number(result.headers["retry-after"]) || 30;
      hostCooldown.set(current.host, Date.now() + Math.min(retry, 300) * 1000);
    }
    const location = result.headers.location;
    if (result.status >= 300 && result.status < 400 && location) {
      let next: URL;
      try {
        next = new URL(location, current);
      } catch {
        return result;
      }
      if (next.protocol !== "http:" && next.protocol !== "https:") return result;
      if (isFilterAddress(next.hostname) || /(^|\.)peyvandha\.ir$|^internet\.ir$/i.test(next.hostname)) {
        return { ...result, filtered: `redirected to filtering page ${next.hostname}` };
      }
      current = next;
      continue;
    }
    return result;
  }
  return empty(current.toString(), { responded: true, status: 310, error: "redirect loop", loadMs: elapsed });
}
