// International-connectivity detector. There is deliberately no way to switch
// it off. It only performs a TLS handshake (no HTTP request, no data) and
// requires a valid certificate, so a filtering middlebox cannot fake success.
import tls from "node:tls";
import net from "node:net";
import { hooks, logConnection, netState, resolveHost } from "./net";

export const PROBE_TARGETS = ["1.1.1.1", "9.9.9.9", "www.wikipedia.org", "www.debian.org", "www.kernel.org"];

async function probe(target: string): Promise<boolean> {
  let address = target;
  if (!net.isIP(target)) {
    const { ips } = await resolveHost(target);
    const ip = ips.find((i) => !/^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i));
    if (!ip) return false;
    address = ip;
  }
  return new Promise((resolve) => {
    const done = (ok: boolean, why: string) => {
      socket.destroy();
      logConnection("probe", target, address, "tls:443 handshake only", why);
      resolve(ok);
    };
    const socket = tls.connect({ host: address, port: 443, servername: net.isIP(target) ? undefined : target, rejectUnauthorized: true });
    socket.setTimeout(5000, () => done(false, "timeout"));
    socket.once("secureConnect", () => done(true, "reachable"));
    socket.once("error", (e: NodeJS.ErrnoException) => done(false, e.code ?? e.message));
  });
}

type GuardState = { at: number; connected: boolean; pending: Promise<boolean> | null };
const g = globalThis as typeof globalThis & { __guard?: GuardState };
const state: GuardState = (g.__guard ??= { at: 0, connected: true, pending: null });

export async function internationalConnected(maxAgeMs = 30_000): Promise<boolean> {
  if (hooks.connectivity) return hooks.connectivity();
  const age = Date.now() - state.at;
  if (age < maxAgeMs) {
    // Refresh early in the background, so buttons never wait for the probes.
    if (age > maxAgeMs / 2) void refresh();
    return state.connected;
  }
  return refresh();
}

function refresh(): Promise<boolean> {
  // Answer "connected" as soon as any probe succeeds; "offline" only after all failed.
  state.pending ??= Promise.any(PROBE_TARGETS.map(async (t) => (await probe(t)) || Promise.reject(new Error("no"))))
    .then(
      () => true,
      () => false,
    )
    .then((connected) => {
      state.connected = connected;
      if (connected) netState.pending.length = 0; // nothing from a connected period is stored
      state.at = Date.now();
      return state.connected;
    })
    .finally(() => {
      state.pending = null;
    });
  return state.pending;
}

export class ConnectedError extends Error {
  constructor() {
    super("اتصال بین‌الملل برقرار است؛ برنامه در این حالت چیزی ثبت نمی‌کند.");
    this.name = "ConnectedError";
  }
}

export async function assertShutdown() {
  if (await internationalConnected()) throw new ConnectedError();
}
