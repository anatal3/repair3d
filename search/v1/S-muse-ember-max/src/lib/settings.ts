import { db } from "@/db";
import { settings } from "@/db/schema";
import { eq } from "drizzle-orm";

/**
 * Domestic / system DNS resolvers only — set explicitly in every tool.
 * (TIC, IPM, Bertina, Radar Game, Begzar, Shecan, TCI — all Iranian.)
 * Foreign resolvers (8.8.8.8, 1.1.1.1, …) are NEVER used.
 */
export const DEFAULT_RESOLVERS = [
  "217.218.127.127", // TIC / زیرساخت
  "194.225.152.10", // IPM
  "193.186.32.32", // Bertina
  "10.202.10.10", // Radar Game
  "185.55.226.26", // Begzar
  "178.22.122.100", // Shecan
  "5.200.200.200", // TCI / مخابرات
];

export interface AppSettings {
  resolvers: string[];
  requestTimeoutMs: number;
  slowThresholdMs: number;
  recheckIntervalHours: number;
  crawlDepth: number;
  crawlPageLimit: number;
  crawlDelayMs: number;
  /** Strict gate: when international connectivity is detected, record nothing. */
  strictGate: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  resolvers: DEFAULT_RESOLVERS,
  requestTimeoutMs: 15000,
  slowThresholdMs: 5000,
  recheckIntervalHours: 6,
  crawlDepth: 3,
  crawlPageLimit: 200,
  crawlDelayMs: 400,
  strictGate: true,
};

export async function getSettings(): Promise<AppSettings> {
  try {
    const rows = await db.select().from(settings);
    const merged = { ...DEFAULT_SETTINGS };
    for (const r of rows) {
      const key = r.key as keyof AppSettings;
      if (key in merged) {
        (merged as Record<string, unknown>)[key] = r.value;
      }
    }
    return merged;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function updateSettings(patch: Partial<AppSettings>) {
  for (const [key, value] of Object.entries(patch)) {
    await db
      .insert(settings)
      .values({ key, value })
      .onConflictDoUpdate({ target: settings.key, set: { value } });
  }
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  try {
    const rows = await db
      .select()
      .from(settings)
      .where(eq(settings.key, key));
    if (rows.length) return rows[0].value as T;
  } catch {
    /* fall through */
  }
  return fallback;
}

export async function setSetting(key: string, value: unknown) {
  await db
    .insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
}
