import dns from "node:dns";
import { DEFAULT_RESOLVERS, type ResolverDef, isFilteredIp, isIpLiteral } from "./resolvers";
import { logConnection } from "./connlog";

export interface DnsAnswer {
  resolver: string;
  ips: string[];
  ms: number;
  error?: string;
  filtered: boolean; // answer points into 10.10.34.0/24
}

/** Resolve a host through one explicit resolver (never a foreign one). */
export async function resolveWith(host: string, resolver: ResolverDef, timeoutMs = 5000, persistLog = true): Promise<DnsAnswer> {
  const t0 = Date.now();
  if (isIpLiteral(host)) return { resolver: resolver.name, ips: [host], ms: 0, filtered: isFilteredIp(host) };
  try {
    let ips: string[];
    if (resolver.servers.length === 0) {
      const res = await withTimeout(dns.promises.lookup(host, { all: true, family: 4 }), timeoutMs);
      ips = res.map((r) => r.address);
    } else {
      const r = new dns.promises.Resolver({ timeout: timeoutMs, tries: 2 });
      r.setServers(resolver.servers);
      ips = await withTimeout(r.resolve4(host), timeoutMs + 500);
    }
    const ms = Date.now() - t0;
    const filtered = ips.some(isFilteredIp);
    logConnection({ host, protocol: "dns", purpose: "resolve", resolver: resolver.name, outcome: filtered ? "filtered-answer" : `${ips.length} ip`, ms, port: 53, ip: resolver.servers[0] ?? null }, persistLog);
    return { resolver: resolver.name, ips, ms, filtered };
  } catch (e) {
    const ms = Date.now() - t0;
    const error = e instanceof Error ? e.message : String(e);
    logConnection({ host, protocol: "dns", purpose: "resolve", resolver: resolver.name, outcome: `error: ${error}`, ms, port: 53, ip: resolver.servers[0] ?? null }, persistLog);
    return { resolver: resolver.name, ips: [], ms, error, filtered: false };
  }
}

/** Resolve through all configured resolvers (in parallel) and return every distinct answer. */
export async function resolveAll(host: string, resolvers: ResolverDef[] = DEFAULT_RESOLVERS, persistLog = true): Promise<DnsAnswer[]> {
  return Promise.all(resolvers.map((r) => resolveWith(host, r, 5000, persistLog)));
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`DNS timeout after ${ms}ms`)), ms);
    p.then((v) => {
      clearTimeout(t);
      resolve(v);
    }, (e) => {
      clearTimeout(t);
      reject(e);
    });
  });
}
