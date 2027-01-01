// Every outgoing connection is recorded here (ring buffer + DB when allowed).
import { db } from "@/db";
import { connectionLog } from "@/db/schema";

export interface ConnEvent {
  host: string;
  ip?: string | null;
  port?: number | null;
  protocol: "https" | "http" | "dns" | "tcp-probe";
  purpose: string;
  resolver?: string | null;
  outcome?: string | null;
  ms?: number | null;
  at?: Date;
}

const g = globalThis as typeof globalThis & { __connRing?: ConnEvent[]; __connQueue?: ConnEvent[]; __connTimer?: NodeJS.Timeout | null };
g.__connRing ??= [];
g.__connQueue ??= [];

/** Record a connection. `persist=false` is used by acceptance tests (memory only). */
export function logConnection(ev: ConnEvent, persist = true): void {
  const e = { ...ev, at: ev.at ?? new Date() };
  g.__connRing!.push(e);
  if (g.__connRing!.length > 500) g.__connRing!.splice(0, g.__connRing!.length - 500);
  if (!persist) return;
  g.__connQueue!.push(e);
  if (!g.__connTimer) {
    g.__connTimer = setTimeout(flush, 1500);
  }
}

async function flush() {
  g.__connTimer = null;
  const batch = g.__connQueue!.splice(0, g.__connQueue!.length);
  if (!batch.length) return;
  try {
    await db.insert(connectionLog).values(
      batch.map((e) => ({
        host: e.host,
        ip: e.ip ?? null,
        port: e.port ?? null,
        protocol: e.protocol,
        purpose: e.purpose,
        resolver: e.resolver ?? null,
        outcome: e.outcome ?? null,
        ms: e.ms ?? null,
        at: e.at,
      })),
    );
  } catch {
    /* DB unavailable: keep memory ring only */
  }
}

export function recentConnections(): ConnEvent[] {
  return g.__connRing!.slice().reverse();
}
