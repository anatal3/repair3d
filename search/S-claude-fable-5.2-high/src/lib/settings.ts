import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import defaults from "../../engine/roozaneh/defaults.json";
import { DATA, SETTINGS_FILE } from "./paths";

export type Settings = Record<string, unknown>;

/** What the Settings page may change, with sane bounds. */
export const NUMBERS: Record<string, [min: number, max: number]> = {
  max_depth: [1, 40],
  max_pages: [10, 200_000],
  max_pages_per_site: [5, 50_000],
  stop_after_hits: [1, 1000],
  per_host_concurrency: [1, 8],
  crawl_concurrency: [1, 32],
  crawl_delay: [0, 30],
  probe_timeout: [5, 120],
  probe_timeout_long: [15, 300],
  browser_timeout: [15, 300],
  slow_ms: [1000, 60_000],
  recheck_hours_working: [1, 720],
  recheck_hours_unknown: [1, 720],
  recheck_minutes_unreachable: [5, 1440],
};
export const TOGGLES = ["use_system_resolvers", "background_verify", "obey_robots"];
export const LISTS = ["resolvers", "allow_private", "domestic_names"];

async function saved(): Promise<Settings> {
  try {
    return JSON.parse(await readFile(SETTINGS_FILE, "utf8"));
  } catch {
    return {};
  }
}

export async function loadSettings(): Promise<Settings> {
  return { ...defaults, ...(await saved()) };
}

/** Returns an error message, or null when saved. The engine restarts itself on change. */
export async function saveSettings(input: Settings): Promise<string | null> {
  const next = await saved();
  for (const [key, [min, max]] of Object.entries(NUMBERS)) {
    if (!(key in input)) continue;
    const value = Number(input[key]);
    if (!Number.isFinite(value) || value < min || value > max) return `مقدار «${key}» باید بین ${min} و ${max} باشد.`;
    next[key] = key === "crawl_delay" ? value : Math.round(value);
  }
  for (const key of TOGGLES) if (key in input) next[key] = Boolean(input[key]);
  for (const key of LISTS) {
    if (!(key in input)) continue;
    const items = (Array.isArray(input[key]) ? input[key] : []).map((x) => String(x).trim()).filter(Boolean);
    const shape = key === "resolvers" ? /^[\d.]+(:\d+)?$/ : key === "allow_private" ? /^[\d.]+\/\d+$/ : /^[a-z0-9.-]+$/i;
    const bad = items.find((x) => !shape.test(x));
    if (bad) return `«${bad}» قالب درستی ندارد.`;
    if (key !== "allow_private" && !items.length) return "این فهرست نباید خالی باشد.";
    next[key] = items.slice(0, 40);
  }
  const base = defaults as Settings;
  for (const key of Object.keys(next)) if (JSON.stringify(next[key]) === JSON.stringify(base[key])) delete next[key];
  await mkdir(DATA, { recursive: true });
  await writeFile(`${SETTINGS_FILE}.tmp`, JSON.stringify(next, null, 2));
  await rename(`${SETTINGS_FILE}.tmp`, SETTINGS_FILE);
  return null;
}
