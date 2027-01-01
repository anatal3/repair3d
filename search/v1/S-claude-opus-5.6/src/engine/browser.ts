// Headless Chromium through playwright-core. Two modes:
//  render():  every request is intercepted and served by our own fetcher,
//             Chromium itself cannot resolve anything.
//  direct():  Chromium's own network/TLS stack as a second opinion, with DNS
//             pinned to the one host/IP we resolved.
import fs from "node:fs";
import path from "node:path";
import { chromium, type Browser } from "playwright-core";
import { fetchUrl, logConnection, USER_AGENT } from "./net";
import { registrable } from "./url";

export function chromiumPath(): string | null {
  const found: string[] = [];
  for (const root of [path.join(/*turbopackIgnore: true*/ process.cwd(), "vendor", "browsers"), path.join(process.env.HOME ?? "", ".cache", "ms-playwright")]) {
    try {
      for (const dir of fs.readdirSync(/*turbopackIgnore: true*/ root)) {
        if (dir.startsWith("chromium-")) found.push(path.join(root, dir, "chrome-linux64", "chrome"), path.join(root, dir, "chrome-linux", "chrome"));
      }
    } catch {
      /* none */
    }
  }
  found.push("/usr/bin/chromium", "/usr/bin/google-chrome-stable", "/usr/bin/chromium-browser");
  return found.find((p) => fs.existsSync(p)) ?? null;
}

const BASE_ARGS = [
  "--no-proxy-server",
  "--disable-background-networking",
  "--disable-component-update",
  "--disable-domain-reliability",
  "--disable-sync",
  "--disable-default-apps",
  "--no-pings",
  "--no-first-run",
  "--safebrowsing-disable-auto-update",
  "--disable-features=Translate,OptimizationHints,MediaRouter,DnsOverHttps,AsyncDns",
  "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
];

const g = globalThis as typeof globalThis & { __browser?: Promise<Browser> | null };

async function launch(rules: string) {
  const executablePath = chromiumPath();
  if (!executablePath) throw new Error("chromium not installed");
  return chromium.launch({ executablePath, args: [...BASE_ARGS, `--host-resolver-rules=${rules}`] });
}

async function shared() {
  g.__browser ??= launch("MAP * ~NOTFOUND").then((b) => {
    b.on("disconnected", () => (g.__browser = null));
    return b;
  });
  return g.__browser.catch((e) => {
    g.__browser = null;
    throw e;
  });
}

export async function closeBrowser() {
  const b = await g.__browser?.catch(() => null);
  g.__browser = null;
  await b?.close();
}

export type Rendered = { html: string; status: number; url: string };

export async function render(url: string, timeoutMs: number): Promise<Rendered | null> {
  if (!chromiumPath()) return null;
  const browser = await shared();
  const context = await browser.newContext({ userAgent: USER_AGENT, ignoreHTTPSErrors: true, serviceWorkers: "block", acceptDownloads: false });
  const site = registrable(new URL(url).hostname);
  let status = 0;
  let subrequests = 0;
  try {
    await context.route("**/*", async (route) => {
      const request = route.request();
      const target = new URL(request.url());
      // GET only, no media, and only the same site or Iranian (.ir) hosts.
      const allowed =
        request.method() === "GET" &&
        /^https?:$/.test(target.protocol) &&
        !["image", "media", "font"].includes(request.resourceType()) &&
        (registrable(target.hostname) === site || target.hostname.endsWith(".ir")) &&
        ++subrequests <= 60;
      if (!allowed) return route.abort().catch(() => {});
      const r = await fetchUrl(request.url(), { timeoutMs, delayMs: 100, maxBytes: 4 * 1024 * 1024 });
      if (!r.responded || r.filtered) return route.abort().catch(() => {});
      if (request.isNavigationRequest() && request.url() === url) status = r.status;
      return route
        .fulfill({ status: r.status >= 300 && r.status < 400 ? 200 : r.status, contentType: String(r.headers["content-type"] ?? "text/html"), body: r.raw })
        .catch(() => {});
    });
    const page = await context.newPage();
    await page.goto(url, { timeout: timeoutMs, waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
    return { html: await page.content(), status: status || 200, url: page.url() };
  } catch {
    return null;
  } finally {
    await context.close().catch(() => {});
  }
}

export async function direct(url: string, ip: string, timeoutMs: number): Promise<Rendered | null> {
  if (!chromiumPath()) return null;
  const host = new URL(url).hostname;
  let browser: Browser | null = null;
  try {
    browser = await launch(`MAP ${host} ${ip}, MAP * ~NOTFOUND`);
    const context = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: "block", acceptDownloads: false });
    const page = await context.newPage();
    const response = await page.goto(url, { timeout: timeoutMs, waitUntil: "commit" });
    await page.waitForLoadState("domcontentloaded", { timeout: timeoutMs }).catch(() => {});
    logConnection("browser", host, ip, url, `HTTP ${response?.status()}`);
    return response ? { html: await page.content(), status: response.status(), url: page.url() } : null;
  } catch (e) {
    logConnection("browser", host, ip, url, (e as Error).message.split("\n")[0]);
    return null;
  } finally {
    await browser?.close().catch(() => {});
  }
}
