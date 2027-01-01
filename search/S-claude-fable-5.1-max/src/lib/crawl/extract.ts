// Page extraction with cheerio. Boilerplate handling follows trafilatura's
// approach in spirit (drop script/style/nav/footer, keep headings as section
// anchors) but is intentionally small.
import * as cheerio from "cheerio";
import crypto from "node:crypto";
import { normalizePersian, tokenize } from "@/lib/text/normalize";
import { normalizeUrl, hostOf } from "@/lib/url";

export interface ExtractedLink {
  url: string;
  host: string;
  anchor: string;
}

export interface Section {
  id: string; // fragment id ("" when the heading has no anchor)
  heading: string;
  text: string;
  normalizedText: string;
}

export interface Extracted {
  title: string;
  text: string;
  normalizedText: string;
  wordCount: number;
  contentHash: string;
  links: ExtractedLink[];
  sections: Section[];
  isDirectoryListing: boolean;
}

const SKIP_EXT = /\.(png|jpe?g|gif|svg|webp|ico|css|js|mjs|woff2?|ttf|eot|mp4|mp3|avi|mkv|zip|rar|7z|gz|bz2|xz|tar|iso|exe|msi|deb|rpm|apk|dmg|pdf|docx?|xlsx?|pptx?|whl|egg|jar|bin|img)(\?.*)?$/i;

export function extractPage(html: string, baseUrl: string): Extracted {
  const $ = cheerio.load(html || "");
  const title = ($("title").first().text() || $("h1").first().text() || "").replace(/\s+/g, " ").trim().slice(0, 300);
  $("script, style, noscript, template, svg, iframe").remove();

  // links first (before removing nav/footer: menus often hold the useful site map)
  const links: ExtractedLink[] = [];
  const seen = new Set<string>();
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    if (!href || href.startsWith("javascript:") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
    const abs = normalizeUrl(href, baseUrl);
    if (!abs || seen.has(abs)) return;
    seen.add(abs);
    const anchor = $(el).text().replace(/\s+/g, " ").trim().slice(0, 200) || ($(el).attr("title") ?? "").slice(0, 200);
    links.push({ url: abs, host: hostOf(abs), anchor });
  });

  // sections: heading -> text until next heading
  const sections: Section[] = [];
  const headings = $("h1, h2, h3, h4, h5, h6").toArray();
  for (const h of headings) {
    const $h = $(h);
    const id = $h.attr("id") || $h.find("[id]").first().attr("id") || $h.closest("[id]").attr("id") || $h.prevAll("a[name], a[id], [id]").first().attr("id") || "";
    let text = "";
    let node = $h.next();
    let guard = 0;
    while (node.length && !/^h[1-6]$/i.test(node.prop("tagName") ?? "") && guard++ < 60) {
      text += " " + node.text();
      node = node.next();
    }
    text = text.replace(/\s+/g, " ").trim();
    const heading = $h.text().replace(/\s+/g, " ").trim().slice(0, 200);
    if (heading || text) sections.push({ id, heading, text: text.slice(0, 20000), normalizedText: normalizePersian(heading + " " + text.slice(0, 20000)) });
  }

  $("nav, footer, header, aside, form").remove();
  let text = $("body").text().replace(/\s+/g, " ").trim();
  if (text.length < 200) text = $.root().text().replace(/\s+/g, " ").trim();
  const bodyText = text.slice(0, 400_000);
  const normalizedText = normalizePersian(bodyText);
  const isDirectoryListing = /index of \//i.test(title) || /parent directory/i.test(html) || (links.length > 5 && links.filter((l) => l.url.endsWith("/")).length / Math.max(1, links.length) > 0.5 && bodyText.length < 20000);
  return {
    title,
    text: bodyText,
    normalizedText,
    wordCount: tokenize(normalizedText).length,
    contentHash: crypto.createHash("sha1").update(bodyText).digest("hex"),
    links,
    sections,
    isDirectoryListing,
  };
}

export function isCrawlableUrl(url: string): boolean {
  if (SKIP_EXT.test(url)) return false;
  return /^https?:\/\//.test(url);
}
