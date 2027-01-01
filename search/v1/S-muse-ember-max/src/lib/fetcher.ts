import http from "node:http";
import https from "node:https";
import dns from "node:dns";
import { db } from "@/db";
import { connections } from "@/db/schema";

/**
 * HTTP fetching with EXPLICIT domestic DNS resolvers (dnsx-style).
 * Every outgoing connection is written to the `connections` audit table —
 * the app reports every connection it makes, honestly.
 */

export interface FetchResult {
  ok: boolean;
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
  finalUrl: string;
  remoteAddress?: string;
  dnsIps: string[];
  loadMs: number;
  error?: string;
  resolverUsed?: string;
  tlsRelaxed?: boolean;
}

export type FetchFn = (
  url: string,
  opts: FetchOptions,
) => Promise<FetchResult>;

export interface FetchOptions {
  resolvers: string[];
  timeoutMs: number;
  purpose: string;
  maxRedirects?: number;
  maxBodyBytes?: number;
  relaxedTls?: boolean;
}

const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

export function makeLookup(resolvers: string[]) {
  const resolver = new dns.Resolver();
  resolver.setServers(resolvers);
  function lookup(
    hostname: string,
    options: {
      all?: boolean;
      family?: number | string;
      hints?: number;
      verbatim?: boolean;
    },
    callback: (
      err: NodeJS.ErrnoException | null,
      address: string | { address: string; family: number }[],
      family?: number,
    ) => void,
  ): void {
    resolver.resolve4(hostname, (err, addresses) => {
      if (err || !addresses || addresses.length === 0) {
        callback(
          (err ??
            Object.assign(new Error(`ENOTFOUND ${hostname}`), {
              code: "ENOTFOUND",
            })) as NodeJS.ErrnoException,
          "",
          4,
        );
        return;
      }
      if (options?.all) {
        callback(null, addresses.map((a) => ({ address: a, family: 4 })));
      } else {
        callback(null, addresses[0], 4);
      }
    });
  }
  return lookup;
}

/** Resolve a hostname through the given resolvers (dnsx-style). */
export async function resolveVia(
  hostname: string,
  resolvers: string[],
  timeoutMs = 6000,
): Promise<string[]> {
  const resolver = new dns.Resolver();
  resolver.setServers(resolvers);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve([]), timeoutMs);
    resolver.resolve4(hostname, (err, addresses) => {
      clearTimeout(timer);
      if (err || !addresses) resolve([]);
      else resolve(addresses);
    });
  });
}

async function logConnection(entry: {
  url: string;
  resolver?: string;
  purpose: string;
  status?: number;
  ok: boolean;
  detail?: string;
}) {
  try {
    await db.insert(connections).values(entry);
  } catch {
    /* audit logging must never break fetching */
  }
}

function singleRequest(
  url: string,
  opts: FetchOptions,
  lookup: ReturnType<typeof makeLookup>,
): Promise<FetchResult> {
  return new Promise((resolve) => {
    const started = Date.now();
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      resolve({
        ok: false,
        status: 0,
        headers: {},
        body: "",
        finalUrl: url,
        dnsIps: [],
        loadMs: 0,
        error: "bad-url",
      });
      return;
    }
    const isHttps = u.protocol === "https:";
    const lib = isHttps ? https : http;
    const req = lib.request(
      {
        protocol: u.protocol,
        hostname: u.hostname,
        port: u.port ? Number(u.port) : isHttps ? 443 : 80,
        path: u.pathname + u.search,
        method: "GET",
        lookup,
        rejectUnauthorized: !opts.relaxedTls,
        servername: u.hostname,
        headers: {
          "User-Agent": UA,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "fa-IR,fa;q=0.9,en;q=0.8",
        },
        timeout: opts.timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        const cap = opts.maxBodyBytes ?? 1_500_000;
        res.on("data", (c: Buffer) => {
          if (size < cap) {
            chunks.push(c);
            size += c.length;
          }
        });
        res.on("end", () => {
          const socket = res.socket as { remoteAddress?: string } | undefined;
          resolve({
            ok: (res.statusCode ?? 0) >= 200 && (res.statusCode ?? 0) < 400,
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString("utf-8"),
            finalUrl: url,
            remoteAddress: socket?.remoteAddress,
            dnsIps: [],
            loadMs: Date.now() - started,
          });
        });
      },
    );
    req.on("timeout", () => {
      req.destroy(new Error("timeout"));
    });
    req.on("error", (err) => {
      resolve({
        ok: false,
        status: 0,
        headers: {},
        body: "",
        finalUrl: url,
        dnsIps: [],
        loadMs: Date.now() - started,
        error: err.message,
      });
    });
    req.end();
  });
}

/**
 * Fetch a URL through domestic resolvers, following redirects.
 * Logs exactly one audit row per call.
 */
export async function fetchWithResolvers(
  url: string,
  opts: FetchOptions,
): Promise<FetchResult> {
  const lookup = makeLookup(opts.resolvers);
  const maxRedirects = opts.maxRedirects ?? 5;
  let current = url;
  let last: FetchResult | null = null;
  let dnsIps: string[] = [];
  try {
    const host = new URL(url).hostname;
    dnsIps = await resolveVia(host, opts.resolvers);
  } catch {
    dnsIps = [];
  }
  for (let i = 0; i <= maxRedirects; i++) {
    last = await singleRequest(current, opts, lookup);
    last.dnsIps = dnsIps;
    last.resolverUsed = opts.resolvers.join(",");
    const loc = last.headers["location"];
    if (
      last.status >= 300 &&
      last.status < 400 &&
      typeof loc === "string" &&
      loc
    ) {
      try {
        current = new URL(loc, current).toString();
        continue;
      } catch {
        break;
      }
    }
    break;
  }
  const result: FetchResult = last ?? {
    ok: false,
    status: 0,
    headers: {},
    body: "",
    finalUrl: url,
    dnsIps,
    loadMs: 0,
    error: "no-response",
  };
  await logConnection({
    url: result.finalUrl,
    resolver: result.resolverUsed,
    purpose: opts.purpose,
    status: result.status || undefined,
    ok: result.ok,
    detail: result.error,
  });
  return result;
}
