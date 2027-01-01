import { db } from "@/db";
import { sites } from "@/db/schema";
import { recordingBlocked } from "@/lib/gate";
import { fetchWithResolvers } from "@/lib/fetcher";
import { getSettings } from "@/lib/settings";
import { extractLinks } from "@/lib/crawler";

export const dynamic = "force-dynamic";

/**
 * Import sources (spec §1):
 *  - type "list"      : pasted domain/URL list (GitHub list formats)
 *  - type "directory" : a directory page — links extracted automatically
 *  - type "url"       : a single URL
 * Everything starts as "unverified".
 */

function parseList(text: string): string[] {
  const out = new Set<string>();
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const m = trimmed.match(/(https?:\/\/)?([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})(:[0-9]+)?(\/\S*)?/);
    if (!m) continue;
    const host = m[2].toLowerCase();
    if (host.includes(" ")) continue;
    out.add(`https://${host}/`);
  }
  return [...out];
}

async function insertMany(urls: string[], source: string) {
  let added = 0;
  let skipped = 0;
  for (const url of urls) {
    let domain: string;
    try {
      domain = new URL(url).hostname;
    } catch {
      skipped++;
      continue;
    }
    const rows = await db
      .insert(sites)
      .values({ url, domain, source })
      .onConflictDoNothing()
      .returning({ id: sites.id });
    if (rows.length) added++;
    else skipped++;
  }
  return { added, skipped };
}

export async function POST(req: Request) {
  if (await recordingBlocked()) {
    return Response.json(
      { error: "intl-detected", message: "اتصال بین‌المللی شناسایی شد؛ ثبت متوقف است" },
      { status: 409 },
    );
  }
  const body = await req.json().catch(() => ({}));
  const type = String(body.type ?? "");

  if (type === "list") {
    const urls = parseList(String(body.text ?? ""));
    const r = await insertMany(urls, "import-list");
    return Response.json({ ...r, total: urls.length });
  }

  if (type === "url") {
    let s = String(body.url ?? "").trim();
    if (!s) return Response.json({ error: "url-required" }, { status: 400 });
    if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
    const r = await insertMany([s], "manual");
    return Response.json(r);
  }

  if (type === "directory") {
    const dirUrl = String(body.url ?? "").trim();
    if (!dirUrl) return Response.json({ error: "url-required" }, { status: 400 });
    const settings = await getSettings();
    const res = await fetchWithResolvers(dirUrl, {
      resolvers: settings.resolvers,
      timeoutMs: settings.requestTimeoutMs,
      purpose: "import",
    });
    if (!res.ok || !res.body) {
      return Response.json(
        { error: "fetch-failed", detail: res.error ?? `http-${res.status}` },
        { status: 502 },
      );
    }
    const found = extractLinks(res.body, res.finalUrl);
    const urls = found.map((l) => l.url);
    const r = await insertMany(urls, "directory");
    return Response.json({ ...r, total: urls.length, from: res.finalUrl });
  }

  return Response.json({ error: "unknown-type" }, { status: 400 });
}
