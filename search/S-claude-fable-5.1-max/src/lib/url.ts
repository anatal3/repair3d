export function canonicalHost(hostOrUrl: string): string | null {
  let h = hostOrUrl.trim().toLowerCase();
  if (!h) return null;
  if (/^[a-z]+:\/\//.test(h)) {
    try {
      h = new URL(h).hostname;
    } catch {
      return null;
    }
  } else {
    h = h.split(/[\/?#]/)[0].split("@").pop()!.split(":")[0];
  }
  h = h.replace(/^www\./, "").replace(/\.$/, "");
  if (!h || h.includes(" ")) return null;
  if (!/^[a-z0-9.-]+$/.test(h) && !/^[\p{L}\p{N}.-]+$/u.test(h)) return null;
  if (!h.includes(".") && h !== "localhost") return null;
  return h;
}

/** Normalize a URL for storage/dedup: lowercase host, strip fragment & tracking params, keep path/query. */
export function normalizeUrl(input: string, base?: string): string | null {
  try {
    const u = new URL(input, base);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    u.hostname = u.hostname.toLowerCase();
    u.hash = "";
    for (const k of Array.from(u.searchParams.keys())) {
      if (/^(utm_|fbclid|gclid|ref$|_ga)/.test(k)) u.searchParams.delete(k);
    }
    if ((u.protocol === "http:" && u.port === "80") || (u.protocol === "https:" && u.port === "443")) u.port = "";
    let s = u.toString();
    if (u.pathname === "/" && !u.search) s = s.replace(/\/$/, "/");
    return s;
  } catch {
    return null;
  }
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export function isHttpUrl(s: string): boolean {
  return /^https?:\/\//i.test(s.trim());
}

/** Candidate URLs to try for a host, in order. */
export function candidateUrls(host: string, preferred?: string): string[] {
  const bare = host.replace(/^www\./, "");
  const list = [`https://${bare}/`, `http://${bare}/`, `https://www.${bare}/`, `http://www.${bare}/`];
  if (preferred && isHttpUrl(preferred)) {
    const p = normalizeUrl(preferred);
    if (p) return [p, ...list.filter((x) => x !== p)];
  }
  return list;
}
