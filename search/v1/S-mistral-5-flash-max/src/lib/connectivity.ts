import "server-only";

import { readFile } from "node:fs/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { Resolver } from "node:dns/promises";
import { db } from "@/db";
import { connectionEvents } from "@/db/schema";
import type { ConnectivityState } from "./types";

const CACHE_MS = 15_000;
let cached: { state: ConnectivityState; at: number } | null = null;

export class GateBlockedError extends Error {
  state: ConnectivityState;
  constructor(state: ConnectivityState) {
    super(state.message);
    this.name = "GateBlockedError";
    this.state = state;
  }
}

function privateResolver(ip: string) {
  if (ip === "::1" || ip.startsWith("127.") || ip.startsWith("10.") || ip.startsWith("192.168.") || ip.startsWith("169.254.")) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return true;
  return /^(fc|fd|fe80)/i.test(ip);
}

/** Only loopback/private system resolvers, or an explicit domestic allowlist. */
export async function allowedResolvers(): Promise<string[]> {
  const configured = (process.env.DOMESTIC_DNS_RESOLVERS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (configured.length) return configured.filter((value) => isIP(value) !== 0);

  try {
    const resolv = await readFile("/etc/resolv.conf", "utf8");
    const system = resolv.split(/\r?\n/).map((line) => line.match(/^\s*nameserver\s+(\S+)/)?.[1]).filter((value): value is string => Boolean(value));
    const safe = system.filter((value) => isIP(value) !== 0 && privateResolver(value));
    if (safe.length) return [...new Set(safe)];
  } catch {
    // Fail closed below rather than silently using a public resolver.
  }
  return ["127.0.0.53"];
}

async function audit(kind: string, target: string, outcome: string, detail = "") {
  // This is a security audit trail, not a site/crawl record. It is required to
  // report outgoing connections even when the shutdown gate rejects a write.
  try {
    await db.insert(connectionEvents).values({ kind, target, outcome, detail });
  } catch {
    // A database outage must not turn into permission to use another network.
  }
}

type Probe = { target: string; outcome: string; resolver: string; detail?: string };

async function probeOnce(target: string, resolverIp: string, timeoutMs = 7000): Promise<Probe> {
  const started = Date.now();
  try {
    const url = new URL(target);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("unsupported protocol");
    const resolver = new Resolver();
    resolver.setServers([resolverIp]);
    const lookup: http.RequestOptions["lookup"] = (hostname, _options, callback) => {
      resolver.resolve4(hostname).then((addresses) => {
        if (!addresses.length) return callback(new Error("empty DNS answer"), "", 4);
        callback(null, addresses[0], 4);
      }).catch((error) => callback(error, "", 4));
    };
    const transport = url.protocol === "https:" ? https : http;
    const outcome = await new Promise<string>((resolve) => {
      const request = transport.request({
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (url.protocol === "https:" ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method: "GET",
        lookup,
        servername: url.hostname,
        agent: false,
        rejectUnauthorized: true,
        timeout: timeoutMs,
        headers: { "User-Agent": "Jostar-Shutdown-Gate/1.0", Accept: "text/html" },
      }, (response) => {
        response.resume();
        resolve("reachable");
      });
      request.on("timeout", () => { request.destroy(new Error("timeout")); });
      request.on("error", (error) => resolve(`unreachable: ${error.message}`));
      request.end();
    });
    const probe = { target, outcome, resolver: resolverIp, detail: `${Date.now() - started}ms` };
    await audit("connectivity", target, outcome, probe.detail);
    return probe;
  } catch (error) {
    const outcome = `error: ${error instanceof Error ? error.message : "invalid target"}`;
    await audit("connectivity", target, outcome, resolverIp);
    return { target, outcome, resolver: resolverIp };
  }
}

async function probeWithFallbacks(target: string, resolvers: string[]) {
  let last: Probe = { target, outcome: "unreachable", resolver: resolvers[0] || "none" };
  for (const resolver of resolvers.slice(0, 3)) {
    last = await probeOnce(target, resolver);
    if (last.outcome === "reachable") break;
  }
  return last;
}

export async function probeConnectivity(force = false): Promise<ConnectivityState> {
  if (!force && cached && Date.now() - cached.at < CACHE_MS) return cached.state;
  const canaries = (process.env.INTERNATIONAL_CANARY_URLS || "").split(",").map((value) => value.trim()).filter(Boolean);
  const domestic = process.env.DOMESTIC_CONTROL_URL || "https://iran.chabokan.net/";
  const resolvers = await allowedResolvers();

  if (!canaries.length) {
    const state: ConnectivityState = {
      state: "unconfigured",
      canWrite: false,
      checkedAt: null,
      message: "برای جلوگیری از اتصال ناخواسته، آدرس‌های canary بین‌المللی پیکربندی نشده‌اند؛ نوشتن قفل است.",
      probes: [],
    };
    cached = { state, at: Date.now() };
    return state;
  }

  const domesticProbe = await probeWithFallbacks(domestic, resolvers);
  const canaryProbes = [] as Probe[];
  for (const canary of canaries.slice(0, 3)) canaryProbes.push(await probeWithFallbacks(canary, resolvers));
  const international = canaryProbes.some((probe) => probe.outcome === "reachable");
  const domesticReachable = domesticProbe.outcome === "reachable";
  const allCanariesFailed = canaryProbes.every((probe) => probe.outcome !== "reachable");
  const state: ConnectivityState = international ? {
    state: "international",
    canWrite: false,
    checkedAt: new Date().toISOString(),
    message: "اتصال بین‌المللی تشخیص داده شد. هیچ سایت، صفحه یا نتیجه خزشی ذخیره نمی‌شود.",
    probes: [domesticProbe, ...canaryProbes],
  } : domesticReachable && allCanariesFailed ? {
    state: "shutdown",
    canWrite: true,
    checkedAt: new Date().toISOString(),
    message: "قطعی بین‌المللی با کنترل داخلی تأیید شد؛ فقط منابع مجاز در دسترس هستند.",
    probes: [domesticProbe, ...canaryProbes],
  } : {
    state: "unknown",
    canWrite: false,
    checkedAt: new Date().toISOString(),
    message: "قطعی به‌طور قطعی اثبات نشد؛ برای ایمنی، نوشتن همچنان قفل است.",
    probes: [domesticProbe, ...canaryProbes],
  };
  cached = { state, at: Date.now() };
  return state;
}

export function currentConnectivity(): ConnectivityState {
  return cached?.state || {
    state: "unknown",
    canWrite: false,
    checkedAt: null,
    message: "هنوز بررسی اتصال انجام نشده است؛ حالت فقط‌خواندنی و نوشتن قفل است.",
    probes: [],
  };
}

export async function assertShutdownAllowed() {
  const state = await probeConnectivity();
  if (!state.canWrite) throw new GateBlockedError(state);
  return state;
}
