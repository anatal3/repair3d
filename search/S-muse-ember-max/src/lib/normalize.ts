/**
 * Persian text normalization — rules adapted from Hazm's normalizer
 * (roshan-research/hazm): Arabic Yeh/Kaf unification, diacritic removal,
 * half-space (نیم‌فاصله / ZWNJ) handling.
 *
 * Normalization is applied identically to dictionary words, page text and
 * search terms, so "ي" and "ی", "ك" and "ک", and "می‌خواهم" / "می خواهم"
 * all match each other.
 */

const ARABIC_TO_PERSIAN: Record<string, string> = {
  "ي": "ی", // Arabic Yeh -> Persian Yeh
  "ك": "ک", // Arabic Kaf -> Persian Kaf
  "ة": "ه", // Teh Marbuta -> Heh
  "ؤ": "و", // Waw with Hamza -> Waw
  "ئ": "ی", // Yeh with Hamza -> Yeh
  "أ": "ا", // Alef with Hamza above -> Alef
  "إ": "ا", // Alef with Hamza below -> Alef
  "ٱ": "ا", // Alef Wasla -> Alef
  "ى": "ی", // Alef Maksura -> Yeh
  "ۀ": "ه", // Heh Goal -> Heh
  "ۆ": "و", // Oe -> Waw
  "ڵ": "ل", // Lam Goal -> Lam
  "ڕ": "ر", // Rreh -> Reh
  "ڼ": "ن", // Noon Goal -> Noon
  "ھ": "ه", // Heh Doachashmee -> Heh
  "ە": "ه", // Heh Doachashmee -> Heh
  "گ": "گ", // kept for clarity
};

// Arabic diacritics (harakat), tatweel (kashida), superscript alef.
const DIACRITICS = /[ً-ٰٟـ]/g;
// Half-space (ZWNJ) and ZWJ become word boundaries so that
// "می‌خواهم" and "می خواهم" tokenize identically.
const HALF_SPACE = /[‌‍]/g;

export function normalizePersian(input: string): string {
  if (!input) return "";
  let out = "";
  for (const ch of input) {
    out += ARABIC_TO_PERSIAN[ch] ?? ch;
  }
  out = out.replace(DIACRITICS, "");
  out = out.replace(HALF_SPACE, " ");
  // Latin case folding; Persian has no case.
  out = out.toLowerCase();
  // Unify Arabic-Indic and Persian digits to Latin digits for matching.
  out = out.replace(/[۰-۹]/g, (d) =>
    String(d.charCodeAt(0) - "۰".charCodeAt(0)),
  );
  out = out.replace(/[٠-٩]/g, (d) =>
    String(d.charCodeAt(0) - "٠".charCodeAt(0)),
  );
  // Collapse whitespace.
  out = out.replace(/\s+/g, " ").trim();
  return out;
}

/** Split normalized text into tokens (words). */
export function tokenize(normalized: string): string[] {
  return normalized.split(" ").filter(Boolean);
}
