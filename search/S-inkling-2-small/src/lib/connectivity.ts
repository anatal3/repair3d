/**
 * International-connectivity detector. The app is shutdown-only: if a route
 * to the outside world is detected, it warns and records NOTHING.
 * Probes are IP-literal HTTPS endpoints (no DNS leak of user queries).
 */
import { getSettings } from "./settings";

export interface ConnectivityState {
  international: boolean;
  checkedAt: string;
  probes: { target: string; reachable: boolean; ms: number; detail?: string }[];
  source: "probe";
}

const TTL_MS = 60_000;
let cache: { at: number; state: ConnectivityState } | null = null;

export async function probeInternational(force = false): Promise<ConnectivityState> {
  if (!force && cache && Date.now() - cache.at < TTL_MS) return cache.state;
  const s = await getSettings();
  const probes: ConnectivityState["probes"] = [];
  await Promise.all(
    s.probeTargets.map(async (target) => {
      const started = Date.now();
      try {
        const res = await fetch(target, {
          method: "GET",
          redirect: "manual",
          signal: AbortSignal.timeout(3000),
          cache: "no-store",
        });
        probes.push({ target, reachable: true, ms: Date.now() - started, detail: `HTTP ${res.status}` });
      } catch (e) {
        probes.push({ target, reachable: false, ms: Date.now() - started, detail: e instanceof Error ? e.message.slice(0, 120) : String(e) });
      }
    })
  );
  const state: ConnectivityState = {
    international: probes.some((p) => p.reachable),
    checkedAt: new Date().toISOString(),
    probes,
    source: "probe",
  };
  cache = { at: Date.now(), state };
  return state;
}

/** Hard gate — every mutating route calls this first. Throws ConnectivityError when international net is up. */
export class ConnectivityError extends Error {
  readonly code = "INTERNATIONAL_CONNECTIVITY";
  constructor() {
    super("اتصال به اینترنت بین‌المللی شناسایی شد — طبق قانون ابزار، هیچ داده‌ای ثبت نمی‌شود.");
  }
}

export async function assertRecordingAllowed(): Promise<void> {
  const c = await probeInternational();
  if (c.international) throw new ConnectivityError();
}
