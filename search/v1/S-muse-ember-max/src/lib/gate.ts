import net from "node:net";
import dns from "node:dns";
import { db } from "@/db";
import { connections } from "@/db/schema";
import { getSettings } from "./settings";

/**
 * Shutdown-only gate: if international connectivity is detected, the app
 * shows a warning and records nothing (strict mode).
 *
 * Detection = a foreign host resolves AND accepts a TCP connection.
 * Uses domestic resolvers first, then the system resolver. Every gate
 * probe is written to the connections audit log.
 */

export interface GateStatus {
  detected: boolean;
  evidence: string;
  checkedAt: string;
  strict: boolean;
  blocked: boolean;
}

let cache: { at: number; status: GateStatus } | null = null;
const CACHE_MS = 60_000;

function tcpConnect(ip: string, port: number, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = net.connect({ host: ip, port, timeout: timeoutMs });
    const done = (v: boolean) => {
      sock.destroy();
      resolve(v);
    };
    sock.once("connect", () => done(true));
    sock.once("timeout", () => done(false));
    sock.once("error", () => done(false));
  });
}

async function probeForeignHost(
  hostname: string,
  resolvers: string[],
): Promise<string | null> {
  const resolver = new dns.Resolver();
  resolver.setServers(resolvers);
  const ips: string[] = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve([]), 3000);
    resolver.resolve4(hostname, (err, addresses) => {
      clearTimeout(timer);
      resolve(err || !addresses ? [] : addresses);
    });
  });
  if (!ips.length) return null;
  for (const ip of ips.slice(0, 2)) {
    if (await tcpConnect(ip, 443, 3000)) return `${hostname} -> ${ip}:443`;
  }
  return null;
}

export async function checkInternational(force = false): Promise<GateStatus> {
  const settings = await getSettings();
  if (!force && cache && Date.now() - cache.at < CACHE_MS) {
    return { ...cache.status, strict: settings.strictGate, blocked: cache.status.detected && settings.strictGate };
  }
  const canaries = ["www.google.com", "www.cloudflare.com"];
  // Probe domestic resolvers and the system resolver in parallel so the
  // worst case stays bounded (~6s) even when resolvers are unreachable.
  const probes: Promise<string | null>[] = [];
  for (const host of canaries) {
    probes.push(
      probeForeignHost(host, settings.resolvers).then((hit) =>
        hit ? `domestic-dns:${hit}` : null,
      ),
    );
    probes.push(
      (async () => {
        const ips: string[] = await new Promise((resolve) => {
          const timer = setTimeout(() => resolve([]), 3000);
          dns.resolve4(host, (err, addresses) => {
            clearTimeout(timer);
            resolve(err || !addresses ? [] : addresses);
          });
        });
        if (!ips.length) return null;
        if (await tcpConnect(ips[0], 443, 3000)) {
          return `system-dns:${host} -> ${ips[0]}:443`;
        }
        return null;
      })(),
    );
  }
  const hits = await Promise.all(probes);
  const firstHit = hits.find(Boolean) ?? null;
  const detected = firstHit !== null;
  const evidence = firstHit ?? "no-foreign-route";
  const status: GateStatus = {
    detected,
    evidence,
    checkedAt: new Date().toISOString(),
    strict: settings.strictGate,
    blocked: detected && settings.strictGate,
  };
  cache = { at: Date.now(), status };
  try {
    await db.insert(connections).values({
      url: "gate-check:foreign-canary",
      resolver: settings.resolvers.join(","),
      purpose: "gate",
      ok: !detected,
      detail: evidence,
    });
  } catch {
    /* audit must never break the gate */
  }
  return status;
}

/** True when recording must be refused (international detected + strict). */
export async function recordingBlocked(): Promise<boolean> {
  const s = await checkInternational();
  return s.blocked;
}
