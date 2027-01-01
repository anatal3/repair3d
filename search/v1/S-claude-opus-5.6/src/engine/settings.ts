import { db } from "../db";
import { settings } from "../db/schema";

export const DEFAULTS = {
  // Domestic resolvers (TIC/ITO and Asiatech, as published for intranet use) plus the system one.
  resolvers: ["system", "217.218.127.127", "217.218.155.155", "185.98.113.113", "185.98.114.114"],
  maxDepth: 6,
  maxPages: 400,
  maxPagesPerSite: 80,
  concurrency: 8,
  delayMs: 1000,
  timeoutMs: 20000,
  longTimeoutMs: 60000,
  slowMs: 5000,
  autoVerify: true,
  respectRobots: true,
  renderJs: true,
  useExternalTools: true,
};
export type Settings = typeof DEFAULTS;

// Public resolvers that are not domestic; refused everywhere.
export const FOREIGN_DNS = new Set([
  "8.8.8.8", "8.8.4.4", "1.1.1.1", "1.0.0.1", "9.9.9.9", "149.112.112.112",
  "208.67.222.222", "208.67.220.220", "94.140.14.14", "94.140.15.15",
]);

let cache: { at: number; value: Settings } | null = null;

export async function getSettings(): Promise<Settings> {
  if (cache && Date.now() - cache.at < 3000) return cache.value;
  const rows = await db.select().from(settings);
  const value = { ...DEFAULTS } as Record<string, unknown>;
  for (const r of rows) if (r.key in DEFAULTS) value[r.key] = r.value;
  cache = { at: Date.now(), value: value as Settings };
  return cache.value;
}

const LIMITS: Partial<Record<keyof Settings, [number, number]>> = {
  maxDepth: [1, 30],
  maxPages: [1, 100000],
  maxPagesPerSite: [1, 10000],
  concurrency: [1, 16],
  delayMs: [0, 60000],
  timeoutMs: [1000, 120000],
  longTimeoutMs: [1000, 300000],
  slowMs: [500, 60000],
};

export async function saveSettings(patch: Record<string, unknown>) {
  for (const [key, raw] of Object.entries(patch)) {
    if (!(key in DEFAULTS)) continue;
    const k = key as keyof Settings;
    let value: unknown;
    if (k === "resolvers") {
      const list = (Array.isArray(raw) ? raw : String(raw).split(/[\s,]+/)).map(String).filter(Boolean);
      const bad = list.find((r) => r !== "system" && (!/^\d{1,3}(\.\d{1,3}){3}$/.test(r) || FOREIGN_DNS.has(r)));
      if (bad) throw new Error(`DNS «${bad}» مجاز نیست (فقط DNS داخلی یا system)`);
      if (!list.length) continue;
      value = list;
    } else if (typeof DEFAULTS[k] === "boolean") {
      value = Boolean(raw);
    } else {
      const [min, max] = LIMITS[k]!;
      const n = Math.round(Number(raw));
      if (!Number.isFinite(n)) continue;
      value = Math.min(max, Math.max(min, n));
    }
    await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
  }
  cache = null;
}
