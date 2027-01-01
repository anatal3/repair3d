// Initial database, built BEFORE the shutdown from the bundled files in data/seed/:
//   bootmortis/iran-hosted-domains  -> data/seed/bootmortis-domains.txt (MIT)
//   chocolate4u/Iran-v2ray-rules    -> data/seed/chocolate4u-ir.txt    (release/ir.txt, GPL-3.0 data list)
//   MiravaOrg/Mirava                -> data/seed/mirava-mirrors_list.yaml (mirror URLs + domestic DNS)
//   live directory sources           -> iran.chabokan.net, radio.9craft.ir (extracted at runtime)
// Every entry starts as "unverified".
import fs from "node:fs";
import path from "node:path";
import { db } from "@/db";
import { sites, sources, userOverrides } from "@/db/schema";
import { sql } from "drizzle-orm";
import { canonicalHost, hostOf } from "@/lib/url";

const SEED_DIR = path.join(process.cwd(), "data", "seed");

const g = globalThis as typeof globalThis & { __seedState?: { running: boolean; done: boolean; inserted: number; total: number; message: string } };
g.__seedState ??= { running: false, done: false, inserted: 0, total: 0, message: "" };

export function seedState() {
  return g.__seedState!;
}

function readLines(file: string): string[] {
  const p = path.join(SEED_DIR, file);
  if (!fs.existsSync(p)) return [];
  return fs.readFileSync(p, "utf8").split(/\r?\n/);
}

export function loadSeedEntries(): { host: string; source: string; bestUrl?: string }[] {
  const map = new Map<string, { host: string; source: string; bestUrl?: string }>();
  // Mirava first (highest value: package mirrors), keep its URL
  let inMirrors = false;
  for (const line of readLines("mirava-mirrors_list.yaml")) {
    if (/^\w+:\s*$/.test(line)) inMirrors = line.startsWith("mirrors:");
    const m = /^\s*url:\s*(\S+)/.exec(line);
    if (inMirrors && m) {
      const h = canonicalHost(m[1]);
      if (h) map.set(h, { host: h, source: "mirava", bestUrl: m[1] });
    }
  }
  for (const line of readLines("chocolate4u-ir.txt")) {
    const v = line.replace(/^(domain|full|keyword|regexp):/, "").trim();
    if (!v || line.startsWith("regexp:") || line.startsWith("keyword:")) continue;
    const h = canonicalHost(v);
    if (h && !map.has(h)) map.set(h, { host: h, source: "chocolate4u" });
  }
  for (const line of readLines("bootmortis-domains.txt")) {
    const h = canonicalHost(line.trim());
    if (h && !map.has(h)) map.set(h, { host: h, source: "bootmortis" });
  }
  return Array.from(map.values());
}

export const DEFAULT_SOURCES = [
  { kind: "directory", url: "https://iran.chabokan.net/", label: "چابکان – ابزارهای برنامه‌نویسی در زمان قطعی" },
  { kind: "directory", url: "https://radio.9craft.ir/", label: "رادیو ناین‌کرفت" },
  { kind: "engine", url: "https://search.bertina.ir/search?q={query}", label: "موتور جستجوی برتینا" },
];

export async function ensureIndexes() {
  await db.execute(sql`CREATE INDEX IF NOT EXISTS pages_fts_idx ON pages USING gin (to_tsvector('simple', normalized_text))`);
  await db.execute(sql`CREATE EXTENSION IF NOT EXISTS pg_trgm`).catch(() => undefined);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS pages_trgm_idx ON pages USING gin (normalized_text gin_trgm_ops)`).catch(() => undefined);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS sites_host_trgm_idx ON sites USING gin (host gin_trgm_ops)`).catch(() => undefined);
}

/** Seed once (idempotent). Runs in the background; progress via seedState(). */
export async function seedIfEmpty(): Promise<void> {
  const st = g.__seedState!;
  if (st.running || st.done) return;
  st.running = true;
  try {
    await ensureIndexes();
    for (const s of DEFAULT_SOURCES) await db.insert(sources).values(s).onConflictDoNothing();
    const [{ c }] = await db.select({ c: sql<number>`count(*)::int` }).from(sites);
    if (c > 1000) {
      st.done = true;
      st.message = `database already seeded (${c} sites)`;
      return;
    }
    const entries = loadSeedEntries();
    st.total = entries.length;
    const deleted = new Set((await db.select({ t: userOverrides.target }).from(userOverrides)).map((r) => r.t));
    const CH = 2000;
    for (let i = 0; i < entries.length; i += CH) {
      const batch = entries.slice(i, i + CH).filter((e) => !deleted.has(e.host));
      if (batch.length) await db.insert(sites).values(batch.map((e) => ({ host: e.host, source: e.source, bestUrl: e.bestUrl ?? null }))).onConflictDoNothing();
      st.inserted = Math.min(entries.length, i + CH);
      st.message = `seeding ${st.inserted}/${st.total}`;
    }
    for (const s of DEFAULT_SOURCES) {
      const h = hostOf(s.url);
      if (h && s.kind === "directory") await db.insert(sites).values({ host: h, source: "directory", bestUrl: s.url }).onConflictDoNothing();
    }
    st.done = true;
    st.message = `seeded ${st.total} hosts`;
  } catch (e) {
    st.message = "seed error: " + (e instanceof Error ? e.message : String(e));
  } finally {
    st.running = false;
  }
}
