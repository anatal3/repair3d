import fs from "node:fs";
import path from "node:path";
import { AhoCorasick } from "./ahocorasick";
import { normalizePersian } from "./normalize";

const DATA_DIR = path.join(process.cwd(), "data");
const DICT_DIR = path.join(DATA_DIR, "dictionary");
const AUTOMATON_FILE = path.join(DATA_DIR, "automaton.json");

export interface DictEntry {
  term: string;
  normalized: string;
  tag: string;
  lang: string;
}

/** Read `data/dictionary/*.txt`. Line format: `term` or `term<TAB>tag`. `#` comments. */
export function readDictionaryFiles(): DictEntry[] {
  const out = new Map<string, DictEntry>();
  if (!fs.existsSync(DICT_DIR)) return [];
  for (const file of fs.readdirSync(DICT_DIR).filter((f) => f.endsWith(".txt")).sort()) {
    const lang = file.startsWith("en") ? "en" : "fa";
    const lines = fs.readFileSync(path.join(DICT_DIR, file), "utf8").split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const [term, tag] = line.split("\t").map((s) => s.trim());
      const normalized = normalizePersian(term);
      if (normalized.length < 2) continue;
      out.set(normalized, { term, normalized, tag: (tag || term).replace(/\s+/g, "_"), lang });
    }
  }
  return Array.from(out.values());
}

export function buildAutomaton(entries: DictEntry[]): AhoCorasick {
  const ac = new AhoCorasick();
  for (const e of entries) ac.addWord(e.normalized, e.tag);
  ac.makeAutomaton();
  return ac;
}

export function persistAutomaton(ac: AhoCorasick): string {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(AUTOMATON_FILE, ac.serialize());
  return AUTOMATON_FILE;
}

const g = globalThis as typeof globalThis & { __intranetAutomaton?: { ac: AhoCorasick; mtime: number } };

/** Load the persisted automaton (instant); rebuild from dictionary files if missing or stale. */
export function getAutomaton(extraEntries: DictEntry[] = []): AhoCorasick {
  const dictMtime = latestMtime(DICT_DIR);
  if (g.__intranetAutomaton && g.__intranetAutomaton.mtime >= dictMtime && extraEntries.length === 0) {
    return g.__intranetAutomaton.ac;
  }
  if (extraEntries.length === 0 && fs.existsSync(AUTOMATON_FILE) && fs.statSync(AUTOMATON_FILE).mtimeMs >= dictMtime) {
    try {
      const ac = AhoCorasick.deserialize(fs.readFileSync(AUTOMATON_FILE, "utf8"));
      g.__intranetAutomaton = { ac, mtime: Date.now() };
      return ac;
    } catch {
      /* fall through and rebuild */
    }
  }
  const entries = readDictionaryFiles().concat(extraEntries);
  const ac = buildAutomaton(entries);
  try {
    persistAutomaton(ac);
  } catch {
    /* read-only fs: keep in memory */
  }
  g.__intranetAutomaton = { ac, mtime: Date.now() };
  return ac;
}

function latestMtime(dir: string): number {
  if (!fs.existsSync(dir)) return 0;
  let m = 0;
  for (const f of fs.readdirSync(dir)) m = Math.max(m, fs.statSync(path.join(dir, f)).mtimeMs);
  return m;
}

/** Tag normalized text. Returns tag -> hit count, sorted by hits. */
export function tagText(normalizedText: string, ac: AhoCorasick = getAutomaton(), maxTags = 40): { tag: string; hits: number }[] {
  const counts = new Map<string, number>();
  for (const m of ac.iter(normalizedText, true)) counts.set(m.value, (counts.get(m.value) ?? 0) + 1);
  return Array.from(counts.entries())
    .map(([tag, hits]) => ({ tag, hits }))
    .sort((a, b) => b.hits - a.hits)
    .slice(0, maxTags);
}
