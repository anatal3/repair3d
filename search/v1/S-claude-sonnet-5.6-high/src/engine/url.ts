export const FILE_EXT =
  /\.(zip|rar|7z|gz|tgz|bz2|xz|zst|tar|whl|egg|jar|war|exe|msi|apk|aab|ipa|dmg|pkg|deb|rpm|iso|img|bin|so|dll|mp3|mp4|mkv|avi|mov|flac|ogg|wav|jpg|jpeg|png|gif|webp|svg|ico|bmp|pdf|docx?|xlsx?|pptx?|woff2?|ttf|eot|css|js|mjs|map|pom|sha\d*|md5|asc|sig|crate|nupkg|gem|torrent)$/i;

// Foreign platforms that pages often link to. They are never contacted or added.
// (The connectivity probe is separate and documented.)
const FOREIGN_HOSTS =
  /(^|\.)(google(\.[a-z]{2,3}){1,2}|googleapis\.com|gstatic\.com|googletagmanager\.com|google-analytics\.com|googleusercontent\.com|goo\.gl|g\.page|youtube\.com|youtu\.be|doubleclick\.net|facebook\.(com|net)|fbcdn\.net|instagram\.com|twitter\.com|x\.com|linkedin\.com|pinterest\.com|telegram\.(org|me)|t\.me|whatsapp\.com|wa\.me|cloudflare\.com|jsdelivr\.net|unpkg\.com|jquery\.com|bootstrapcdn\.com|fontawesome\.com|gravatar\.com|github\.com|github\.io|githubusercontent\.com|apple\.com|microsoft\.com|amazonaws\.com|wikipedia\.org|wikimedia\.org|w3\.org|schema\.org|wordpress\.(org|com))$/i;

export function isForeignHost(host: string): boolean {
  return FOREIGN_HOSTS.test(host.replace(/:\d+$/, "").replace(/\.$/, ""));
}

const TRACKING = /^(utm_|fbclid|gclid|ref$|ref_|session|sid$|phpsessid|jsessionid)/i;

/** Canonical absolute http(s) URL, or null. */
export function canonical(raw: string, base?: string): string | null {
  try {
    const u = new URL(raw.trim(), base);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (u.username || u.password) return null;
    u.hash = "";
    for (const key of [...u.searchParams.keys()]) if (TRACKING.test(key)) u.searchParams.delete(key);
    // Directory-listing sort links (?C=M&O=D) create endless duplicates.
    if (/^\?C=[NMSD];?&?O=[AD]$/i.test(u.search)) u.search = "";
    u.pathname = u.pathname.replace(/\/{2,}/g, "/");
    return u.toString();
  } catch {
    return null;
  }
}

export function hostKey(url: string): string {
  try {
    return new URL(url).host.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

const SECOND_LEVEL = new Set(["co", "ac", "gov", "org", "net", "sch", "id", "com", "edu"]);

/** Registrable domain, good enough for .ir (co.ir, ac.ir, ...) and common TLDs. */
export function registrable(host: string): string {
  const name = host.replace(/:\d+$/, "");
  if (/^[\d.]+$/.test(name)) return name;
  const parts = name.split(".");
  const n = parts.length >= 3 && SECOND_LEVEL.has(parts[parts.length - 2]) ? 3 : 2;
  return parts.slice(-n).join(".");
}

/** Cheap crawler-trap guard: very long URLs or repeating path segments. */
export function looksLikeTrap(url: string): boolean {
  if (url.length > 400) return true;
  const segments = new URL(url).pathname.split("/").filter(Boolean);
  if (segments.length > 14) return true;
  const seen = new Map<string, number>();
  for (const s of segments) seen.set(s, (seen.get(s) ?? 0) + 1);
  return [...seen.values()].some((v) => v >= 3);
}

export function isFileUrl(url: string): boolean {
  try {
    return FILE_EXT.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

export function homeUrl(input: string): string | null {
  const value = input.trim();
  return canonical(/^https?:\/\//i.test(value) ? value : `https://${value}`);
}
