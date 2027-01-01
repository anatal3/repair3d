import table from "../../engine/roozaneh/chars.json";

// Mirror of engine/roozaneh/text.py, reading the same character table.
const letters: Record<string, string> = { ...table.letters, ...table.digits };
const removed = new Set(table.remove);
const BREAKS = /[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u00ad\s]+/g;

export function normalize(text: string): string {
  let out = "";
  for (const char of text.normalize("NFKC")) if (!removed.has(char)) out += letters[char] ?? char;
  return out.replace(BREAKS, " ").trim().toLowerCase();
}

export function tokens(text: string): string[] {
  return normalize(text).match(/[\p{L}\p{N}]+/gu) ?? [];
}

export interface Term {
  raw: string;
  phrase: string;
  variants: string[];
  /** FTS5 query: whole words, the last one as a prefix. */
  fts: string;
}

export function makeTerm(raw: string): Term | null {
  const variants = [tokens(raw).join(" ")];
  if (raw.includes("\u200c")) variants.push(tokens(raw.replaceAll("\u200c", "")).join(" "));
  const words = tokens(raw);
  // «کتاب خانه» also finds «کتابخانه» (same rule as the engine)
  if (words.length >= 2 && words.length <= 3 && words.every((w) => w[0] >= "\u0600" && w[0] <= "\u06ff")) variants.push(words.join(""));
  const kept = [...new Set(variants)].filter(Boolean);
  if (!kept.length) return null;
  return { raw: raw.trim(), phrase: kept[0], variants: kept, fts: kept.map((v) => `"${v}" *`).join(" OR ") };
}

export function mentions(term: Term, text: string): boolean {
  const words = ` ${tokens(text).join(" ")}`;
  return term.variants.some((v) => words.includes(` ${v}`));
}
