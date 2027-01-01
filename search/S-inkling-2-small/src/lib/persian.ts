/**
 * Persian/Arabic text normalization — mirrors what hazm does for Persian
 * (ك→ک, ي→ی, ZWNJ handling) plus ASCII lowercasing and digit unification.
 * Used for tagging (Aho-Corasick) and full-text search.
 */

const ARABIC_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D4-\u08FE]/g;
const TATWEEL = /\u0640/g;
const BIDI_CONTROLS = /[\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
const ZWNJ = /\u200C/g;

export function normalizePersian(input: string): string {
  if (!input) return "";
  let s = String(input);
  s = s.normalize("NFC");
  s = s.replace(TATWEEL, "");
  s = s.replace(ARABIC_DIACRITICS, "");
  s = s.replace(BIDI_CONTROLS, "");
  // Arabic → Persian letter unification
  s = s
    .replace(/[\u064A\u0649\u06CC\u06CE]/g, "\u06CC") // ي ى ی ے → ی
    .replace(/\u0643/g, "\u06A9") // ك → ک
    .replace(/\u06C0/g, "\u0647") // ۀ → ه
    .replace(/\u0629/g, "\u0647") // ة → ه
    .replace(/\u0623|\u0625|\u0622|\u0671/g, "\u0627") // أ إ آ ٱ → ا
    .replace(/\u06C3/g, "\u06A9"); // ڪ → ک
  // Digit unification: Persian and Arabic-Indic → ASCII
  s = s
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  // Half-space: treat as a word separator on both sides (dictionary and text)
  s = s.replace(ZWNJ, " ");
  s = s.toLowerCase();
  s = s.replace(/\s+/g, " ").trim();
  return s;
}

export function tokenize(input: string): string[] {
  const s = normalizePersian(input);
  if (!s) return [];
  return s.split(" ").filter((w) => w.length > 0);
}

/** Normalized word count estimate of raw text. */
export function wordCount(input: string): number {
  return tokenize(input).length;
}

export function normalizeUrl(raw: string): string | null {
  try {
    let u = raw.trim();
    if (!u || u.startsWith("#")) return null;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = "https://" + u.replace(/^\/+/, "");
    const p = new URL(u);
    if (p.protocol !== "http:" && p.protocol !== "https:") return null;
    p.hash = "";
    // strip default ports
    if ((p.protocol === "http:" && p.port === "80") || (p.protocol === "https:" && p.port === "443")) p.port = "";
    let out = p.toString();
    // collapse trailing slash on bare origin for dedupe stability
    if (p.pathname === "/" && !p.search) out = `${p.protocol}//${p.host}/`;
    return out;
  } catch {
    return null;
  }
}

export function domainOf(raw: string): string {
  try {
    const h = new URL(raw).hostname.toLowerCase();
    return h.replace(/^www\./, "");
  } catch {
    return raw.toLowerCase();
  }
}

export function isLocalUrl(raw: string): boolean {
  try {
    const h = new URL(raw).hostname.toLowerCase();
    if (h === "localhost" || h.endsWith(".localhost")) return true;
    if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) {
      const [a, b] = h.split(".").map(Number);
      if (a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31)) return true;
      return false;
    }
    return h === "::1" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80");
  } catch {
    return false;
  }
}

const SKIP_EXTENSIONS = new Set([
  ".zip", ".tar", ".gz", ".tgz", ".7z", ".rar", ".iso", ".img", ".dmg", ".exe", ".msi",
  ".apk", ".deb", ".rpm", ".bin",
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".svg", ".bmp", ".tiff",
  ".mp4", ".webm", ".mkv", ".avi", ".mov", ".mp3", ".wav", ".ogg", ".flac",
  ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx",
  ".woff", ".woff2", ".ttf", ".otf", ".eot",
]);

export function isSkippableAsset(url: string): boolean {
  const m = url.toLowerCase().match(/\.[a-z0-9]{1,8}(\?|$|#)/);
  if (!m) return false;
  return SKIP_EXTENSIONS.has(m[0].replace(/[?#]$/, ""));
}
