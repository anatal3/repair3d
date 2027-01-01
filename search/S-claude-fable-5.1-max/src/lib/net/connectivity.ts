// Shutdown detection. The app is ONLY meant to run during an international
// shutdown. If any of the probe targets answers, international connectivity is
// present: the UI shows a warning and every write path is locked (HTTP 423).
// This TCP probe is the single deliberate foreign connection the app makes.
// Targets are plain IPs (no Google, no DNS query): Cloudflare, Quad9, OpenDNS.
import net from "node:net";
import { logConnection } from "./connlog";
import { getSetting } from "@/lib/settings";

export type Mode = "shutdown" | "international" | "unknown";

export interface ConnectivityState {
  mode: Mode;
  checkedAt: string;
  details: { target: string; reachable: boolean; ms: number }[];
  forced: boolean;
}

const g = globalThis as typeof globalThis & { __connState?: ConnectivityState; __connStateAt?: number };

export const DEFAULT_PROBE_TARGETS = ["1.1.1.1:443", "9.9.9.9:443", "208.67.222.222:443"];

function tcpProbe(target: string, timeoutMs: number): Promise<{ target: string; reachable: boolean; ms: number }> {
  const [host, portStr] = target.split(":");
  const port = Number(portStr) || 443;
  const t0 = Date.now();
  return new Promise((resolve) => {
    const sock = new net.Socket();
    let done = false;
    const finish = (reachable: boolean) => {
      if (done) return;
      done = true;
      sock.destroy();
      const ms = Date.now() - t0;
      logConnection({ host, ip: host, port, protocol: "tcp-probe", purpose: "shutdown-detection", outcome: reachable ? "reachable" : "unreachable", ms });
      resolve({ target, reachable, ms });
    };
    sock.setTimeout(timeoutMs);
    sock.once("connect", () => finish(true));
    sock.once("timeout", () => finish(false));
    sock.once("error", () => finish(false));
    sock.connect(port, host);
  });
}

export async function getConnectivity(force = false): Promise<ConnectivityState> {
  const ttl = 60_000;
  if (!force && g.__connState && g.__connStateAt && Date.now() - g.__connStateAt < ttl) return g.__connState;
  const targets = (await getSetting<string[]>("probeTargets")) ?? DEFAULT_PROBE_TARGETS;
  const timeoutMs = (await getSetting<number>("probeTimeoutMs")) ?? 4000;
  const details = await Promise.all(targets.map((t) => tcpProbe(t, timeoutMs)));
  const reachable = details.some((d) => d.reachable);
  const state: ConnectivityState = {
    mode: reachable ? "international" : "shutdown",
    checkedAt: new Date().toISOString(),
    details,
    forced: false,
  };
  g.__connState = state;
  g.__connStateAt = Date.now();
  return state;
}

/** Throws a Response-like error object when recording is not allowed. */
export async function assertShutdownMode(): Promise<ConnectivityState> {
  const s = await getConnectivity();
  if (s.mode !== "shutdown") {
    throw new LockedError(s);
  }
  return s;
}

export class LockedError extends Error {
  state: ConnectivityState;
  constructor(state: ConnectivityState) {
    super("international connectivity detected; recording disabled");
    this.state = state;
  }
}
