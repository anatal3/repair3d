/**
 * Offline bundle preparation: builds the initial database BEFORE the shutdown.
 *  - Initial sites from the public Iranian-hosted domain lists (all "unverified").
 *  - The Aho-Corasick dictionary (persisted to disk, loaded instantly).
 *  - Default settings (domestic resolvers, timeouts, strict gate).
 *
 * Run once on the target machine (or in the sandbox) with:
 *   npx tsx src/db/seed.ts
 * Idempotent: safe to re-run.
 */
import "dotenv/config";
import { db } from "@/db";
import { sites, dictionary, settings } from "@/db/schema";
import { SEED_SITES } from "@/lib/seed-sites";
import { SEED_DICTIONARY } from "@/lib/dictionary";
import { normalizePersian } from "@/lib/normalize";
import { DEFAULT_SETTINGS } from "@/lib/settings";

async function main() {
  // 1) Initial database — every entry starts as "unverified".
  let addedSites = 0;
  for (const [domain, source] of SEED_SITES) {
    const url = `https://${domain}/`;
    const rows = await db
      .insert(sites)
      .values({ url, domain, source, status: "unverified" })
      .onConflictDoNothing()
      .returning({ id: sites.id });
    if (rows.length) addedSites++;
  }
  console.log(`sites: ${addedSites} added (${SEED_SITES.length} in list)`);

  // 2) Dictionary (persisted automaton source).
  let addedWords = 0;
  const seen = new Set<string>();
  for (const [word, category] of SEED_DICTIONARY) {
    const normalized = normalizePersian(word);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    const rows = await db
      .insert(dictionary)
      .values({ word, normalized, category, active: true })
      .onConflictDoNothing()
      .returning({ id: dictionary.id });
    if (rows.length) addedWords++;
  }
  console.log(`dictionary: ${addedWords} added (${seen.size} unique normalized)`);

  // 3) Default settings.
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await db
      .insert(settings)
      .values({ key, value })
      .onConflictDoNothing();
  }
  console.log("settings: defaults written");

  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
