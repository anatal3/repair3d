import { db } from "@/db";
import { settings } from "@/db/schema";
import { eq } from "drizzle-orm";

export interface AppSettings {
  dnsResolvers: string[];       // domestic / national-net resolvers only, tried in order; "system" = OS resolver
  requestTimeoutMs: number;     // long timeouts per spec
  dnsTimeoutMs: number;
  slowThresholdMs: number;      // above this the site is tagged slow (still working)
  maxDepth: number;
  maxPages: number;
  hostDelayMs: number;          // per-host politeness delay between requests
  bertinaEnabled: boolean;
  bertinaUrl: string;           // exactly the mandated source
  probeTargets: string[];       // used ONLY to detect international connectivity
  filterRanges: string[];       // filtering address ranges, e.g. 10.10.34.0/24
  filterFingerprints: string[]; // content markers of filtering pages (HTTP 200 is not trusted)
  userAgent: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  dnsResolvers: ["178.22.122.100", "185.51.200.2", "10.202.10.202", "10.202.10.102", "185.55.226.26", "185.55.225.25", "78.157.42.100", "78.157.42.101", "172.29.0.100", "system"],
  requestTimeoutMs: 12000,
  dnsTimeoutMs: 5000,
  slowThresholdMs: 4000,
  maxDepth: 4,
  maxPages: 120,
  hostDelayMs: 1200,
  bertinaEnabled: true,
  bertinaUrl: "https://search.bertina.ir/search?q={query}",
  probeTargets: ["https://1.1.1.1/cdn-cgi/trace", "https://8.8.8.8/"],
  filterRanges: ["10.10.34.0/24"],
  filterFingerprints: [
    "پایگاه اطلاع‌رسانی فیلترینگ",
    "پایگاه اطلاع رسانی فیلترینگ",
    "سایت مورد نظر فیلتر",
    "این سایت فیلتر شده",
    "امکان دسترسی به این سایت",
    "محدودیت دسترسی",
    "فیلتر شده است",
    "filter.net.ir",
    "10.10.34.",
    "this website has been blocked",
    "access to this website is restricted",
    "national filtering",
  ],
  userAgent: "KavirIntranetBot/1.0 (localhost, shutdown-mode research; respects robots.txt; public pages only)",
};

export async function getSettings(): Promise<AppSettings> {
  try {
    const rows = await db.select().from(settings);
    const map = new Map(rows.map((r) => [r.key, r.value]));
    const out = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
    for (const [k, v] of map) {
      if (k in out) out[k] = v as never;
    }
    return out as unknown as AppSettings;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    await db
      .insert(settings)
      .values({ key: k, value: v as never })
      .onConflictDoUpdate({ target: settings.key, set: { value: v as never } });
  }
  return getSettings();
}
