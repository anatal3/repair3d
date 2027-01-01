// Persian normalization. Rules adapted from hazm's Normalizer
// (https://github.com/roshan-research/hazm, MIT): Arabic -> Persian letters,
// digits, diacritics, half-space (ZWNJ) handling. Pure TypeScript, no runtime
// dependency.

const ARABIC_TO_PERSIAN: Record<string, string> = {
  "\u064A": "\u06CC", // ي -> ی
  "\u0649": "\u06CC", // ى -> ی
  "\u0643": "\u06A9", // ك -> ک
  "\u0629": "\u0647", // ة -> ه
  "\u0624": "\u0648", // ؤ -> و
  "\u0625": "\u0627", // إ -> ا
  "\u0623": "\u0627", // أ -> ا
  "\u0622": "\u0627", // آ -> ا (search-friendly)
  "\u0626": "\u06CC", // ئ -> ی
  "\u0621": "", // ء removed
};

const ARABIC_DIGITS = "\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669";
const PERSIAN_DIGITS = "\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9";

// Tashkeel / diacritics + tatweel
const DIACRITICS = /[\u064B-\u0652\u0670\u0640\u0610-\u061A\u06D6-\u06ED]/g;
// Zero-width non joiner (half-space) and other zero-width chars
const ZERO_WIDTH = /[\u200C\u200D\u200B\uFEFF\u00AD]/g;

export function normalizePersian(input: string): string {
  if (!input) return "";
  let s = input.normalize("NFKC");
  let out = "";
  for (const ch of s) {
    if (ch in ARABIC_TO_PERSIAN) {
      out += ARABIC_TO_PERSIAN[ch];
      continue;
    }
    const ai = ARABIC_DIGITS.indexOf(ch);
    if (ai >= 0) {
      out += String(ai);
      continue;
    }
    const pi = PERSIAN_DIGITS.indexOf(ch);
    if (pi >= 0) {
      out += String(pi);
      continue;
    }
    out += ch;
  }
  s = out.replace(DIACRITICS, "");
  // half-space: treat as a plain space so "می‌شود" == "می شود" == "میشود"? We
  // keep both forms searchable by turning ZWNJ into nothing (joined form) and
  // relying on token search for the spaced form.
  s = s.replace(ZERO_WIDTH, "");
  s = s.toLowerCase();
  // unify punctuation to spaces, collapse whitespace
  s = s.replace(/[\u060C\u061B\u061F\u00AB\u00BB.,;:!?"'()\[\]{}<>|\\\/\-_–—•·`~^*+=]/g, " ");
  s = s.replace(/\s+/g, " ").trim();
  return s;
}

/** Tokenize normalized text into words (Persian/Arabic letters, Latin, digits). */
export function tokenize(normalized: string): string[] {
  return normalized.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);
}

/** Normalize a user search term. Also returns a spaced variant for half-space terms. */
export function normalizeTerm(term: string): string {
  return normalizePersian(term);
}

/** Make a short snippet around the first occurrence of `needle` in `hay`. */
export function snippetAround(hay: string, needle: string, radius = 90): string {
  const idx = hay.indexOf(needle);
  if (idx < 0) return hay.slice(0, radius * 2);
  const start = Math.max(0, idx - radius);
  const end = Math.min(hay.length, idx + needle.length + radius);
  return (start > 0 ? "…" : "") + hay.slice(start, end) + (end < hay.length ? "…" : "");
}
