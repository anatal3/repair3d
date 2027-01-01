// Persian/English text normalisation. Character mapping adapted from
// roshan-research/hazm (MIT). tools/tagger.py mirrors these rules.

const CHAR_MAP: Record<string, string> = {
  "ي": "ی", "ى": "ی", "ئ": "ی", "ك": "ک", "ة": "ه", "ۀ": "ه",
  "أ": "ا", "إ": "ا", "ٱ": "ا", "آ": "ا", "ؤ": "و",
};
const CHAR_RE = new RegExp(`[${Object.keys(CHAR_MAP).join("")}]`, "g");

export function normalize(input: string): string {
  return input
    .normalize("NFKC")
    .replace(CHAR_RE, (c) => CHAR_MAP[c])
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "") // diacritics, tatweel
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u200B-\u200F\u2028\u2029\uFEFF]/g, " ") // half-space -> space
    .toLowerCase()
    .replace(/[^\p{L}\p{N}+#]+/gu, " ")
    .trim();
}

/** Words of a URL (host, path, decoded) so that folders and file names are searchable. */
export function urlWords(url: string): string {
  let decoded = url;
  try {
    decoded = decodeURIComponent(url);
  } catch {
    /* keep raw */
  }
  return normalize(decoded.replace(/^https?:\/\//, ""));
}

/** Whole-word (or whole-phrase) containment on normalised text. */
export function containsTerm(normText: string, normTerm: string): boolean {
  return normTerm.length > 0 && ` ${normText} `.includes(` ${normTerm} `);
}
