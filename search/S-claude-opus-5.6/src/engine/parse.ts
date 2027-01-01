import * as cheerio from "cheerio";
import { canonical } from "./url";

export type Parsed = {
  title: string;
  text: string;
  links: { url: string; anchor: string }[];
  assets: string[];
  sections: { id: string; text: string }[];
  scripts: number;
  hasPassword: boolean;
};

export function parsePage(body: string, baseUrl: string, contentType = "text/html"): Parsed {
  if (/^(text\/plain|application\/json)/i.test(contentType)) {
    return { title: "", text: body.slice(0, 200_000), links: [], assets: [], sections: [], scripts: 0, hasPassword: false };
  }
  const $ = cheerio.load(body.replace(/</g, " <"));
  const base = canonical($("base[href]").attr("href") ?? baseUrl, baseUrl) ?? baseUrl;
  const title = ($("title").first().text() || $("h1").first().text()).replace(/\s+/g, " ").trim().slice(0, 300);
  const scripts = $("script").length;
  const hasPassword = $('input[type="password"]').length > 0;

  const assets: string[] = [];
  $('link[rel="stylesheet"][href], script[src], img[src]').each((_, el) => {
    const u = canonical($(el).attr("href") ?? $(el).attr("src") ?? "", base);
    if (u) assets.push(u);
  });

  const seen = new Set<string>();
  const links: Parsed["links"] = [];
  $("a[href], area[href], frame[src], iframe[src]").each((_, el) => {
    const u = canonical($(el).attr("href") ?? $(el).attr("src") ?? "", base);
    if (!u || seen.has(u)) return;
    seen.add(u);
    const anchor = ($(el).text() || $(el).attr("title") || $(el).attr("aria-label") || "").replace(/\s+/g, " ").trim();
    links.push({ url: u, anchor: anchor.slice(0, 200) });
  });

  $("script, style, noscript, template, svg").remove();

  const sections: Parsed["sections"] = [];
  $("h1[id], h2[id], h3[id], h4[id], section[id], article[id], div[id] > h2, div[id] > h3").each((_, el) => {
    if (sections.length >= 80) return false;
    const node = $(el);
    const id = node.attr("id") ?? node.parent().attr("id");
    if (!id) return;
    const block = /^h\d$/.test((el as { tagName: string }).tagName) ? node.text() + " " + node.nextUntil("h1,h2,h3,h4").text() : node.text();
    sections.push({ id, text: block.replace(/\s+/g, " ").trim().slice(0, 2000) });
  });

  const description = $('meta[name="description"], meta[name="keywords"]').map((_, el) => $(el).attr("content") ?? "").get().join(" ");
  const alt = $("img[alt]").map((_, el) => $(el).attr("alt")).get().join(" ");
  const text = `${$("body").text() || $.root().text()} ${description} ${alt}`.replace(/\s+/g, " ").trim().slice(0, 200_000);
  return { title, text, links, assets, sections, scripts, hasPassword };
}
