// Run BEFORE the shutdown: builds data/seed.tsv.gz from the public lists.
// Every entry starts as "unverified".
import fs from "node:fs";
import zlib from "node:zlib";
import { parsePage } from "../src/engine/parse";
import { hostKey } from "../src/engine/url";

const RAW = "https://raw.githubusercontent.com";

async function get(url: string): Promise<Buffer> {
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

/** Minimal protobuf reader for v2ray geosite.dat (GeoSiteList). */
function fields(buf: Buffer): [number, Buffer | number][] {
  const out: [number, Buffer | number][] = [];
  let i = 0;
  const varint = () => {
    let value = 0;
    let shift = 1;
    for (;;) {
      const byte = buf[i++];
      value += (byte & 0x7f) * shift;
      if (!(byte & 0x80)) return value;
      shift *= 128;
    }
  };
  while (i < buf.length) {
    const key = varint();
    if ((key & 7) === 0) out.push([key >>> 3, varint()]);
    else if ((key & 7) === 2) {
      const length = varint();
      out.push([key >>> 3, buf.subarray(i, (i += length))]);
    } else break;
  }
  return out;
}

function geositeDomains(buf: Buffer, categories: string[]) {
  const domains: string[] = [];
  for (const [, entry] of fields(buf)) {
    const parts = fields(entry as Buffer);
    const code = String(parts.find(([n]) => n === 1)?.[1] ?? "").toLowerCase();
    if (!categories.includes(code)) continue;
    for (const [n, value] of parts) {
      if (n !== 2) continue;
      const d = fields(value as Buffer);
      const type = Number(d.find(([k]) => k === 1)?.[1] ?? 0);
      if (type === 2 || type === 3) domains.push(String(d.find(([k]) => k === 2)?.[1] ?? "")); // domain / full
    }
  }
  return domains;
}

async function main() {
  const entries = new Map<string, string>();
  const add = (raw: string, source: string, priority: number, kind = "") => {
    const url = /^https?:\/\//.test(raw) ? raw : `https://${raw}/`;
    const host = hostKey(url);
    if (!/^[a-z0-9._\-\u0600-\u06ff]+\.[a-z0-9\u0600-\u06ff-]{2,}(:\d+)?$/.test(host) || entries.has(host)) return;
    entries.set(host, [host, url, source, priority, kind].join("\t"));
  };
  const report: Record<string, string> = {};
  const step = async (name: string, fn: () => Promise<void>) => {
    const before = entries.size;
    try {
      await fn();
      report[name] = `${entries.size - before} new`;
    } catch (e) {
      report[name] = `FAILED: ${(e as Error).message}`;
    }
  };

  await step("chabokan", async () => {
    let urls = fs.readFileSync("data/chabokan-links.txt", "utf8").split("\n").filter(Boolean);
    try {
      const html = (await get("https://iran.chabokan.net/")).toString();
      urls = [...urls, ...parsePage(html, "https://iran.chabokan.net/").links.map((l) => l.url).filter((u) => !/github\.com|google\./.test(u))];
    } catch {
      console.log("iran.chabokan.net not reachable from here; using data/chabokan-links.txt");
    }
    urls.forEach((u) => add(u, "chabokan", 65, u === "https://iran.chabokan.net/" ? "directory" : ""));
  });
  await step("radio.9craft.ir", async () => add("https://radio.9craft.ir/", "radio.9craft", 60, "directory"));
  await step("MiravaOrg/Mirava", async () => {
    const yaml = (await get(`${RAW}/MiravaOrg/Mirava/HEAD/mirrors_list.yaml`)).toString();
    for (const m of yaml.matchAll(/url:\s*["']?(https?:\/\/[^\s"']+)/g)) add(m[1], "mirava", 70);
  });
  await step("bootmortis/iran-hosted-domains", async () => {
    const text = (await get(`${RAW}/bootmortis/iran-hosted-domains/release/domains.txt`)).toString();
    for (const line of text.split("\n")) if (line.trim()) add(line.trim().toLowerCase(), "bootmortis", 10);
  });
  await step("chocolate4u/Iran-v2ray-rules", async () => {
    const dat = await get(`${RAW}/Chocolate4U/Iran-v2ray-rules/release/geosite.dat`);
    for (const d of geositeDomains(dat, ["ir", "category-ir"])) add(d.toLowerCase(), "chocolate4u", 10);
    // Its topical categories are used to verify the most useful sites first.
    const topics = ["tech", "education", "gov", "bank", "news", "scholar", "forums", "social-media", "shopping", "travel", "media"];
    let boosted = 0;
    for (const d of geositeDomains(dat, topics.map((t) => `category-${t}-ir`))) {
      const host = d.toLowerCase().replace(/^www\./, "");
      const parts = entries.get(host)?.split("\t");
      if (parts && Number(parts[3]) <= 10) {
        parts[3] = "25";
        entries.set(host, parts.join("\t"));
        boosted++;
      }
    }
    report["chocolate4u priority boost"] = `${boosted} sites`;
  });

  console.log(report);
  fs.writeFileSync("data/seed.tsv.gz", zlib.gzipSync([...entries.values()].join("\n"), { level: 9 }));
  console.log(`data/seed.tsv.gz: ${entries.size} sites`);
}

main();
