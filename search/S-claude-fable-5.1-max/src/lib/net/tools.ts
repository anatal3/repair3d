// Adapters for maintained external tools shipped in the offline bundle
// (./tools/ or PATH). Each one is optional: when the binary is missing the
// Node implementation in verify/ and crawl/ is used instead. Every adapter
// passes the domestic resolver list explicitly — the tools never fall back to
// foreign DNS.
//   httpx  — https://github.com/projectdiscovery/httpx  (MIT)
//   dnsx   — https://github.com/projectdiscovery/dnsx   (MIT)
//   katana — https://github.com/projectdiscovery/katana (MIT)
//   chromium (system package) — headless browser step
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { logConnection } from "./connlog";
import type { ResolverDef } from "./resolvers";

export type ToolName = "httpx" | "dnsx" | "katana" | "chromium";

const CHROMIUM_CANDIDATES = ["chromium", "chromium-browser", "google-chrome", "google-chrome-stable", "brave-browser"];

export function findTool(name: ToolName, toolsDir = "tools"): string | null {
  const candidates = name === "chromium" ? CHROMIUM_CANDIDATES : [name];
  const dirs = [path.join(process.cwd(), toolsDir), ...(process.env.PATH ?? "").split(path.delimiter)];
  for (const c of candidates) {
    for (const d of dirs) {
      const p = path.join(d, c);
      try {
        fs.accessSync(p, fs.constants.X_OK);
        return p;
      } catch {
        /* next */
      }
    }
  }
  return null;
}

export function toolStatus(toolsDir = "tools"): Record<ToolName, string | null> {
  return {
    httpx: findTool("httpx", toolsDir),
    dnsx: findTool("dnsx", toolsDir),
    katana: findTool("katana", toolsDir),
    chromium: findTool("chromium", toolsDir),
  };
}

function writeResolversFile(resolvers: ResolverDef[]): string {
  const servers = resolvers.flatMap((r) => r.servers);
  const file = path.join(os.tmpdir(), `intranet-resolvers-${process.pid}.txt`);
  fs.writeFileSync(file, servers.join("\n") + "\n");
  return file;
}

function run(bin: string, args: string[], timeoutMs: number, input?: string): Promise<{ stdout: string; stderr: string; code: number | null }> {
  return new Promise((resolve) => {
    const child = execFile(bin, args, { timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, HOME: process.env.HOME ?? os.tmpdir() } }, (err, stdout, stderr) => {
      const errCode = err ? (err as unknown as { code?: unknown }).code : 0;
      resolve({ stdout: String(stdout ?? ""), stderr: String(stderr ?? ""), code: typeof errCode === "number" ? errCode : err ? 1 : 0 });
    });
    if (input && child.stdin) {
      child.stdin.write(input);
      child.stdin.end();
    }
  });
}

export interface HttpxRow {
  url: string;
  input?: string;
  status_code?: number;
  title?: string;
  content_length?: number;
  time?: string;
  failed?: boolean;
  host?: string;
  final_url?: string;
  words?: number;
  error?: string;
}

/** httpx probe: both schemes, long timeout, retries, follow redirects, custom resolvers. */
export async function runHttpx(hosts: string[], resolvers: ResolverDef[], opts: { timeoutSec?: number; toolsDir?: string } = {}): Promise<HttpxRow[] | null> {
  const bin = findTool("httpx", opts.toolsDir);
  if (!bin) return null;
  const rf = writeResolversFile(resolvers);
  const args = [
    "-silent", "-json", "-no-color", "-disable-update-check",
    "-r", rf,
    "-timeout", String(opts.timeoutSec ?? 60),
    "-retries", "2",
    "-follow-redirects", "-max-redirects", "8",
    "-probe", "-status-code", "-title", "-content-length", "-location",
    "-threads", "10", "-rate-limit", "20",
  ];
  const { stdout } = await run(bin, args, (opts.timeoutSec ?? 60) * 1000 * 3 + 20000, hosts.join("\n") + "\n");
  for (const h of hosts) logConnection({ host: h, protocol: "https", purpose: "httpx-probe", resolver: "resolvers.txt", outcome: "see httpx json" });
  return stdout
    .split("\n")
    .filter(Boolean)
    .map((l) => {
      try {
        return JSON.parse(l) as HttpxRow;
      } catch {
        return null;
      }
    })
    .filter((x): x is HttpxRow => !!x);
}

/** dnsx: A records via explicit resolvers. */
export async function runDnsx(hosts: string[], resolvers: ResolverDef[], toolsDir?: string): Promise<{ host: string; a?: string[] }[] | null> {
  const bin = findTool("dnsx", toolsDir);
  if (!bin) return null;
  const rf = writeResolversFile(resolvers);
  const { stdout } = await run(bin, ["-silent", "-json", "-a", "-resp", "-r", rf, "-retry", "2", "-disable-update-check"], 120000, hosts.join("\n") + "\n");
  return stdout
    .split("\n")
    .filter(Boolean)
    .map((l) => {
      try {
        return JSON.parse(l) as { host: string; a?: string[] };
      } catch {
        return null;
      }
    })
    .filter((x): x is { host: string; a?: string[] } => !!x);
}

/** katana crawl of one URL; returns discovered endpoints (jsonl). */
export async function runKatana(url: string, resolvers: ResolverDef[], opts: { depth?: number; maxPages?: number; toolsDir?: string } = {}): Promise<{ url: string; body?: string; status?: number }[] | null> {
  const bin = findTool("katana", opts.toolsDir);
  if (!bin) return null;
  const rf = writeResolversFile(resolvers);
  const args = [
    "-u", url, "-silent", "-jsonl", "-no-color", "-disable-update-check",
    "-r", rf,
    "-d", String(opts.depth ?? 3),
    "-jc", "-kf", "all",
    "-timeout", "60", "-retry", "2",
    "-rate-limit", "10", "-concurrency", "5",
    "-field-scope", "fqdn",
    "-store-response", // bodies are needed for indexing
  ];
  const { stdout } = await run(bin, args, 15 * 60 * 1000);
  logConnection({ host: new URL(url).hostname, protocol: "https", purpose: "katana-crawl", resolver: "resolvers.txt", outcome: "see katana jsonl" });
  const rows: { url: string; body?: string; status?: number }[] = [];
  for (const l of stdout.split("\n")) {
    if (!l) continue;
    try {
      const j = JSON.parse(l) as { request?: { endpoint?: string }; response?: { status_code?: number; body?: string } };
      if (j.request?.endpoint) rows.push({ url: j.request.endpoint, body: j.response?.body, status: j.response?.status_code });
      if (rows.length >= (opts.maxPages ?? 200)) break;
    } catch {
      /* skip */
    }
  }
  return rows;
}

/**
 * Headless browser step: system Chromium, `--dump-dom`, DNS pinned with
 * --host-resolver-rules to the domestic answer so Chrome never asks a foreign resolver.
 */
export async function chromiumDumpDom(url: string, ip: string | undefined, timeoutMs = 90000, toolsDir?: string): Promise<{ html: string; ms: number } | null> {
  const bin = findTool("chromium", toolsDir);
  if (!bin) return null;
  const host = new URL(url).hostname;
  const args = [
    "--headless=new", "--disable-gpu", "--no-sandbox", "--no-first-run", "--no-default-browser-check",
    "--disable-background-networking", "--disable-component-update", "--disable-sync", "--disable-features=OptimizationHints,MediaRouter,Translate",
    "--user-data-dir=" + path.join(os.tmpdir(), "intranet-chromium-profile"),
    `--virtual-time-budget=${Math.min(timeoutMs, 60000)}`,
    "--ignore-certificate-errors",
    "--dump-dom",
  ];
  if (ip) args.push(`--host-resolver-rules=MAP ${host} ${ip}`);
  args.push(url);
  const t0 = Date.now();
  const { stdout } = await run(bin, args, timeoutMs + 15000);
  const ms = Date.now() - t0;
  logConnection({ host, ip: ip ?? null, protocol: url.startsWith("https") ? "https" : "http", purpose: "chromium-headless", resolver: ip ? "pinned" : "system", outcome: stdout ? `${stdout.length} chars` : "empty", ms });
  return { html: stdout, ms };
}
