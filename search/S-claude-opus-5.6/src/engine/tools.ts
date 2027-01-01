// Optional ProjectDiscovery binaries. Always given explicit resolvers and
// -duc (no update check). Absent binaries are simply skipped.
import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { logConnection, systemResolverIsForeign, systemResolvers } from "./net";
import { getSettings } from "./settings";

export type Tool = "httpx" | "dnsx" | "katana";
const found = new Map<Tool, string | null>();

export function toolPath(name: Tool): string | null {
  if (found.has(name)) return found.get(name)!;
  const dirs = [process.env.INTRANET_BIN_DIR, path.join(/*turbopackIgnore: true*/ process.cwd(), "vendor", "bin"), ...(process.env.PATH ?? "").split(":")];
  let result: string | null = null;
  for (const dir of dirs) {
    if (!dir) continue;
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) continue;
    try {
      // Python also ships a command called "httpx"; make sure this is ProjectDiscovery's.
      const out = execFileSync("sh", ["-c", `"$0" -duc -version 2>&1`, file], { timeout: 20000 }).toString();
      if (/current version|projectdiscovery/i.test(out)) {
        result = file;
        break;
      }
    } catch {
      /* not usable */
    }
  }
  found.set(name, result);
  return result;
}

async function resolverArg(): Promise<string> {
  const { resolvers } = await getSettings();
  const list = resolvers.flatMap((r) => (r === "system" ? (systemResolverIsForeign() ? [] : systemResolvers()) : [r]));
  return [...new Set(list.filter((ip) => /^[\d.]+$/.test(ip)))].join(",");
}

function run(file: string, args: string[], input: string, timeoutMs: number): Promise<string> {
  return new Promise((resolve) => {
    const child = execFile(file, args, { timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 }, (_e, stdout) => resolve(String(stdout ?? "")));
    child.stdin?.end(input);
  });
}

const jsonLines = (out: string) =>
  out.split("\n").flatMap((line) => {
    try {
      return line.startsWith("{") ? [JSON.parse(line) as Record<string, unknown>] : [];
    } catch {
      return [];
    }
  });

export async function httpxProbe(url: string): Promise<{ status: number; body: string; url: string } | null> {
  const bin = toolPath("httpx");
  const resolvers = await resolverArg();
  if (!bin || !resolvers) return null;
  const out = await run(bin, ["-duc", "-silent", "-json", "-irr", "-fhr", "-maxr", "5", "-timeout", "40", "-retries", "1", "-r", resolvers, "-u", url], "", 100_000);
  const row = jsonLines(out).find((r) => Number(r.status_code) > 0 && !r.failed);
  logConnection("httpx", new URL(url).host, String(row?.host_ip ?? row?.host ?? ""), url, row ? `HTTP ${row.status_code}` : "no response");
  return row ? { status: Number(row.status_code), body: String(row.body ?? ""), url: String(row.url ?? url) } : null;
}

export async function dnsxLookup(host: string): Promise<string[]> {
  const bin = toolPath("dnsx");
  const resolvers = await resolverArg();
  if (!bin || !resolvers) return [];
  const out = await run(bin, ["-duc", "-silent", "-json", "-a", "-resp", "-retry", "2", "-r", resolvers], `${host}\n`, 30_000);
  const ips = jsonLines(out).flatMap((r) => (Array.isArray(r.a) ? (r.a as string[]) : []));
  logConnection("dnsx", host, resolvers, "", ips.join(",") || "no answer");
  return ips;
}

/** Links that only appear inside JavaScript. Same registrable domain, one level. */
export async function katanaLinks(url: string): Promise<string[]> {
  const bin = toolPath("katana");
  const resolvers = await resolverArg();
  if (!bin || !resolvers) return [];
  const out = await run(bin, ["-duc", "-silent", "-d", "1", "-jc", "-fs", "rdn", "-rl", "3", "-c", "2", "-ct", "40s", "-timeout", "20", "-r", resolvers, "-u", url], "", 60_000);
  const list = out.split("\n").map((l) => l.trim()).filter((l) => /^https?:\/\//.test(l));
  logConnection("katana", new URL(url).host, "", url, `${list.length} urls`);
  return list.slice(0, 200);
}
