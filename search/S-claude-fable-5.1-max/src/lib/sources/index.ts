// Discovery sources: Bertina (the only search engine allowed), directory pages
// added by the user (e.g. iran.chabokan.net), and links on verified pages.
import * as cheerio from "cheerio";
import { db } from "@/db";
import { sources } from "@/db/schema";
import { eq } from "drizzle-orm";
import { fetchUrl } from "@/lib/net/http";
import { chromiumDumpDom } from "@/lib/net/tools";
import { pinFor } from "@/lib/crawl/fetchpage";
import { extractPage, isCrawlableUrl } from "@/lib/crawl/extract";
import { classifyFetch } from "@/lib/verify/classify";
import { getAllSettings } from "@/lib/settings";
import { hostOf, normalizeUrl } from "@/lib/url";
import type { Sink } from "@/lib/store";

export const BERTINA = "https://search.bertina.ir/search?q={query}";

/**
 * Bertina result links. The page is a streaming React app: links appear both as
 * <a href> in streamed chunks and as "url":"..." strings in the RSC payload, so
 * both are parsed. Falls back to headless Chromium when nothing is found.
 * NOTE: verified only against the static shell of the page (results are not
 * reachable from outside Iran) — treat the parser as best-effort.
 */
export async function bertinaLinks(term: string, persistLog = true): Promise<{ links: { url: string; host: string; anchor: string }[]; note: string }> {
  const settings = await getAllSettings();
  const url = BERTINA.replace("{query}", encodeURIComponent(term));
  const host = hostOf(url);
  const pin = await pinFor(host, settings, persistLog);
  const r = await fetchUrl(url, { ip: pin.ip, resolverName: pin.resolver, timeoutMs: settings.httpLongTimeoutMs, maxBytes: 4_000_000, purpose: "bertina-search", persistLog });
  let html = r.body;
  let note = r.ok ? `HTTP ${r.status}` : `${r.errorCode ?? r.status}: ${r.error ?? ""}`;
  let links = parseResultLinks(html, url);
  if (!links.length) {
    const dom = await chromiumDumpDom(url, pin.ip, settings.httpLongTimeoutMs, settings.toolsDir);
    if (dom?.html) {
      html = dom.html;
      links = parseResultLinks(html, url);
      note += "; headless fallback";
    } else if (r.ok) note += "; no result links in HTML (JS-only results, no headless browser installed)";
  }
  return { links, note };
}

function parseResultLinks(html: string, base: string) {
  const out = new Map<string, { url: string; host: string; anchor: string }>();
  const $ = cheerio.load(html || "");
  $("a[href]").each((_, el) => {
    const abs = normalizeUrl($(el).attr("href") ?? "", base);
    if (!abs) return;
    const h = hostOf(abs);
    if (!h || h.endsWith("bertina.ir")) return;
    if (!out.has(abs)) out.set(abs, { url: abs, host: h, anchor: $(el).text().replace(/\s+/g, " ").trim().slice(0, 200) });
  });
  const re = /"(?:url|link|href)"\s*:\s*"(https?:\\?\/\\?\/[^"\s]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const abs = normalizeUrl(m[1].replace(/\\\//g, "/"));
    if (!abs) continue;
    const h = hostOf(abs);
    if (!h || h.endsWith("bertina.ir") || out.has(abs)) continue;
    out.set(abs, { url: abs, host: h, anchor: "" });
  }
  return Array.from(out.values()).filter((l) => isCrawlableUrl(l.url));
}

/** Extract every external link from a directory page and add hosts as unverified sites. */
export async function extractDirectory(sourceUrl: string, sink: Sink, persistLog = true): Promise<{ links: number; note: string }> {
  const settings = await getAllSettings();
  const host = hostOf(sourceUrl);
  const pin = await pinFor(host, settings, persistLog);
  const r = await fetchUrl(sourceUrl, { ip: pin.ip, resolverName: pin.resolver, timeoutMs: settings.httpLongTimeoutMs, purpose: "directory-extract", persistLog });
  const cls = classifyFetch(r, settings.slowThresholdMs);
  let html = r.body;
  let note = `${cls.verdict}: ${cls.reason}`;
  let ex = extractPage(html, r.finalUrl || sourceUrl);
  if (cls.verdict === "working" && ex.links.length === 0) {
    const dom = await chromiumDumpDom(sourceUrl, pin.ip, settings.httpLongTimeoutMs, settings.toolsDir);
    if (dom?.html) {
      html = dom.html;
      ex = extractPage(html, sourceUrl);
      note += "; rendered with headless browser";
    } else note += "; page is JavaScript-only and no headless browser is installed";
  }
  if (cls.verdict !== "working") {
    if (sink.persist) await db.update(sources).set({ lastExtractedAt: new Date(), lastResult: note }).where(eq(sources.url, sourceUrl));
    return { links: 0, note };
  }
  const pageUrl = normalizeUrl(r.finalUrl || sourceUrl) ?? sourceUrl;
  const pageId = await sink.savePage({ url: pageUrl, host, title: ex.title, text: ex.text, normalizedText: ex.normalizedText, wordCount: ex.wordCount, contentHash: ex.contentHash, httpStatus: r.status, loadMs: r.ms, depth: 0, sections: [] });
  const crawlable = ex.links.filter((l) => isCrawlableUrl(l.url));
  await sink.saveLinks(pageId, pageUrl, crawlable.map((l) => ({ toUrl: l.url, toHost: l.host, anchorText: l.anchor })));
  await sink.noteWorking?.(host, pageUrl, r.ms, cls.flags);
  const external = new Set(crawlable.filter((l) => l.host !== host).map((l) => l.host));
  note += `; ${crawlable.length} links, ${external.size} external hosts`;
  if (sink.persist) await db.update(sources).set({ lastExtractedAt: new Date(), lastResult: note, linksFound: crawlable.length }).where(eq(sources.url, sourceUrl));
  return { links: crawlable.length, note };
}
