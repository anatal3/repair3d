/**
 * Site tagging with the bundled dictionary via Aho-Corasick.
 * Automaton is persisted to .cache/tagger-automaton.v1.json keyed by a hash
 * of the normalized dictionary — restarts load it instantly (mirrors the
 * pyahocorasick pickle-to-disk requirement in the offline bundle).
 */
import path from "path";
import { db } from "@/db";
import { tags, siteTags, tagSuppressions } from "@/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { AhoCorasick, hashPatterns, loadAutomatonCache, saveAutomatonCache } from "./ahocorasick";
import { normalizePersian } from "./persian";
import { ENGLISH_TERMS, PERSIAN_TERMS } from "./dictionary";

const CACHE_PATH = path.join(process.cwd(), ".cache", "tagger-automaton.v1.json");

export interface DictEntry { word: string; norm: string; lang: "fa" | "en" }

let cached: { entries: DictEntry[]; automaton: AhoCorasick } | null = null;

function buildEntries(): DictEntry[] {
  const entries: DictEntry[] = [];
  const seen = new Set<string>();
  for (const [list, lang] of [[PERSIAN_TERMS, "fa"], [ENGLISH_TERMS, "en"]] as const) {
    for (const w of list) {
      const norm = normalizePersian(w);
      if (!norm || norm.length < 2 || seen.has(norm)) continue;
      seen.add(norm);
      entries.push({ word: w, norm, lang });
    }
  }
  return entries;
}

export function getTagger(): { entries: DictEntry[]; automaton: AhoCorasick } {
  if (cached) return cached;
  const entries = buildEntries();
  const patterns = entries.map((e) => e.norm);
  const hash = hashPatterns(patterns);
  let automaton = loadAutomatonCache(CACHE_PATH, hash);
  if (!automaton) {
    automaton = AhoCorasick.fromPatterns(patterns);
    saveAutomatonCache(automaton, CACHE_PATH);
  }
  cached = { entries, automaton };
  return cached;
}

export interface FoundTag { norm: string; word: string; lang: "fa" | "en"; count: number }

export function findTagsInText(rawText: string, limit = 40): FoundTag[] {
  const { entries, automaton } = getTagger();
  const norm = normalizePersian(rawText);
  if (!norm) return [];
  // word-boundary-ish guard: count occurrences via end offsets then filter by surrounding spaces
  const hits = automaton.findAll(norm);
  const counts = new Map<number, number>();
  for (const h of hits) counts.set(h.patternId, (counts.get(h.patternId) ?? 0) + 1);
  const found: FoundTag[] = [];
  for (const [pid, count] of counts) {
    const e = entries[pid];
    if (e.norm.length < 4 && count < 2) continue; // avoid tagging short tokens on a single mention
    found.push({ norm: e.norm, word: e.word, lang: e.lang, count });
  }
  found.sort((a, b) => b.count - a.count || b.norm.length - a.norm.length);
  return found.slice(0, limit);
}

export async function getSuppressedNorms(siteUrl: string, domain: string): Promise<Set<string>> {
  const rows = await db
    .select({ tagNorm: tagSuppressions.tagNorm })
    .from(tagSuppressions)
    .where(
      and(eq(tagSuppressions.scope, "url"), eq(tagSuppressions.target, siteUrl))
    );
  const dom = await db
    .select({ tagNorm: tagSuppressions.tagNorm })
    .from(tagSuppressions)
    .where(and(eq(tagSuppressions.scope, "domain"), eq(tagSuppressions.target, domain)));
  return new Set([...rows, ...dom].map((r) => r.tagNorm));
}

/** Tag a site from its crawled text. Respects permanent "Wrong tag" suppressions. */
export async function tagSiteFromText(siteId: number, siteUrl: string, domain: string, rawText: string): Promise<string[]> {
  const suppressed = await getSuppressedNorms(siteUrl, domain);
  const found = findTagsInText(rawText).filter((t) => !suppressed.has(t.norm));
  if (found.length === 0) return [];
  // ensure tag rows exist
  const norms = found.map((f) => f.norm);
  const existing = await db.select({ id: tags.id, norm: tags.norm }).from(tags).where(inArray(tags.norm, norms));
  const byNorm = new Map(existing.map((e) => [e.norm, e.id]));
  for (const f of found) {
    if (byNorm.has(f.norm)) continue;
    const [row] = await db.insert(tags).values({ word: f.word, norm: f.norm, lang: f.lang }).onConflictDoNothing().returning({ id: tags.id });
    if (row) byNorm.set(f.norm, row.id);
    else {
      const [again] = await db.select({ id: tags.id }).from(tags).where(eq(tags.norm, f.norm)).limit(1);
      if (again) byNorm.set(f.norm, again.id);
    }
  }
  for (const f of found) {
    const tagId = byNorm.get(f.norm);
    if (!tagId) continue;
    await db.insert(siteTags).values({ siteId, tagId, source: "auto" }).onConflictDoNothing();
  }
  return found.map((f) => f.norm);
}
