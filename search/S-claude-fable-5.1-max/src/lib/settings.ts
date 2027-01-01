import { db } from "@/db";
import { settings } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { DEFAULT_RESOLVERS, type ResolverDef } from "@/lib/net/resolvers";

export interface AppSettings {
  resolvers: ResolverDef[];
  probeTargets: string[];
  probeTimeoutMs: number;
  httpTimeoutMs: number; // first attempt
  httpLongTimeoutMs: number; // retry
  slowThresholdMs: number;
  crawlMaxDepth: number;
  crawlMaxPages: number;
  perHostDelayMs: number;
  recheckIntervalHours: number;
  concurrency: number;
  toolsDir: string;
}

export const DEFAULTS: AppSettings = {
  resolvers: DEFAULT_RESOLVERS,
  probeTargets: ["1.1.1.1:443", "9.9.9.9:443", "208.67.222.222:443"],
  probeTimeoutMs: 4000,
  httpTimeoutMs: 30000,
  httpLongTimeoutMs: 75000,
  slowThresholdMs: 8000,
  crawlMaxDepth: 5,
  crawlMaxPages: 300,
  perHostDelayMs: 1500,
  recheckIntervalHours: 6,
  concurrency: 4,
  toolsDir: "tools",
};

const g = globalThis as typeof globalThis & { __settingsCache?: { at: number; all: Partial<AppSettings> } };

export async function getAllSettings(): Promise<AppSettings> {
  if (g.__settingsCache && Date.now() - g.__settingsCache.at < 10_000) return { ...DEFAULTS, ...g.__settingsCache.all };
  let all: Partial<AppSettings> = {};
  try {
    const rows = await db.select().from(settings);
    all = Object.fromEntries(rows.map((r) => [r.key, r.value])) as Partial<AppSettings>;
  } catch {
    all = {};
  }
  g.__settingsCache = { at: Date.now(), all };
  return { ...DEFAULTS, ...all };
}

export async function getSetting<T>(key: keyof AppSettings): Promise<T | undefined> {
  const all = await getAllSettings();
  return all[key] as unknown as T | undefined;
}

export async function setSetting(key: keyof AppSettings, value: unknown): Promise<void> {
  await db
    .insert(settings)
    .values({ key, value: value as object, updatedAt: new Date() })
    .onConflictDoUpdate({ target: settings.key, set: { value: value as object, updatedAt: sql`now()` } });
  g.__settingsCache = undefined;
}

export async function resetSetting(key: keyof AppSettings): Promise<void> {
  await db.delete(settings).where(eq(settings.key, key));
  g.__settingsCache = undefined;
}
