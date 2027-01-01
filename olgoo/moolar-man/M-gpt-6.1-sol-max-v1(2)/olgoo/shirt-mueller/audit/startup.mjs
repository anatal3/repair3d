#!/usr/bin/env node
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium, expect } from "@playwright/test";

const app = fileURLToPath(new URL("..", import.meta.url));
const host = resolve(app, "../..");
const out = resolve(app, "audit/out");
mkdirSync(out, { recursive: true });
const base = process.env.OLGOO_URL ?? "http://localhost:5173";
const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox"],
});
const results = [];
async function test(name, run) {
  await run();
  results.push({ name, pass: true });
  console.log("PASS", name);
}
async function studio(page) {
  await expect(page.locator(".piece-row")).toHaveCount(13, { timeout: 20000 });
  await expect(page.locator("h1")).toHaveText("پیراهن مردانه کلاسیک");
  await expect(page.locator(".canvas-shell")).toBeVisible();
}

try {
  for (const [name, url] of [
    ["Host development entry", base + "/"],
    [
      "Nested development entry uses its own relative main",
      base + "/olgoo/shirt-mueller/index.html",
    ],
    [
      "Host source HTML opened directly from disk",
      pathToFileURL(resolve(host, "index.html")).href,
    ],
    [
      "Standalone source HTML opened directly from disk",
      pathToFileURL(resolve(app, "index.html")).href,
    ],
  ]) {
    await test(name, async () => {
      const page = await browser.newPage({
        viewport: { width: 1440, height: 900 },
      });
      await page.goto(url, { waitUntil: "load" });
      await studio(page);
      if (url.startsWith("file:"))
        assert.ok(page.url().endsWith("offline.html"));
      await page.close();
    });
  }
  await test("Opaque sandbox preview renders the self-contained studio", async () => {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 950 },
    });
    await page.setContent(
      `<iframe sandbox="allow-scripts" src="${base}/" style="width:1360px;height:900px;border:0"></iframe>`,
    );
    const frame = page.frames()[1];
    await studio(frame);
    assert.equal(await frame.evaluate(() => window.origin), "null");
    assert.ok(frame.url().endsWith("/offline.html"));
    await page.screenshot({ path: resolve(out, "startup-sandbox-fixed.png") });
    await page.close();
  });
  for (const path of [
    "/public/offline.html",
    "/olgoo/shirt-mueller/offline.html",
    "/olgoo/shirt-mueller/dist/index.html",
  ]) {
    await test(`Published link recovers inside an opaque preview: ${path}`, async () => {
      const page = await browser.newPage();
      await page.setContent(
        `<iframe sandbox="allow-scripts" src="${base}${path}" style="width:1200px;height:900px"></iframe>`,
      );
      const frame = page.frames()[1];
      await studio(frame);
      assert.equal(await frame.evaluate(() => window.origin), "null");
      assert.equal(new URL(frame.url()).pathname, "/offline.html");
      await page.close();
    });
  }
  await test("Module-load failure shows recovery instead of an empty root", async () => {
    const page = await browser.newPage({ acceptDownloads: true });
    const raw = '{"recover":"do-not-delete-this-project"}';
    await page.addInitScript(
      (value) => localStorage.setItem("olgoo:shirt-mueller:v1", value),
      raw,
    );
    await page.route("**/olgoo/shirt-mueller/src/App.tsx*", (route) =>
      route.abort(),
    );
    await page.goto(base + "/", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { name: "برنامه بارگذاری نشد", exact: true }),
    ).toBeVisible();
    assert.equal(
      await page.evaluate(() => localStorage.getItem("olgoo:shirt-mueller:v1")),
      raw,
    );
    await page.getByText("جزئیات خطا", { exact: true }).click();
    await expect(page.locator(".olgoo-bootstrap-details pre")).not.toBeEmpty();
    const event = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "دریافت پشتیبان داده‌ها", exact: true })
      .click();
    const file = await event;
    const target = resolve(out, "startup-recovery.json");
    await file.saveAs(target);
    assert.equal(readFileSync(target, "utf8"), raw);
    await page.unroute("**/olgoo/shirt-mueller/src/App.tsx*");
    await page
      .getByRole("button", { name: "تلاش دوباره", exact: true })
      .click();
    await studio(page);
    await page.close();
  });
  await test("Canvas still starts when ResizeObserver is unavailable", async () => {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => {
      window.ResizeObserver = undefined;
    });
    await page.goto(base + "/", { waitUntil: "networkidle" });
    await studio(page);
    await page.setViewportSize({ width: 1100, height: 850 });
    await page.getByRole("button", { name: "بزرگ‌نمایی", exact: true }).click();
    assert.deepEqual(errors, []);
    await page.close();
  });
  await test("Paused entrance animations never hide the workspace or dialogs", async () => {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    });
    await page.addInitScript(() =>
      document.addEventListener("DOMContentLoaded", () => {
        const style = document.createElement("style");
        style.textContent =
          "*,*::before,*::after{animation-play-state:paused!important}";
        document.head.append(style);
      }),
    );
    await page.goto(base + "/", { waitUntil: "networkidle" });
    await studio(page);
    const opacities = await page.evaluate(() =>
      [
        ".studio-workspace",
        ".project-heading",
        ".parameters-scroll",
        ".pattern-piece",
      ].map((selector) =>
        Number(getComputedStyle(document.querySelector(selector)).opacity),
      ),
    );
    assert.ok(
      opacities.every((opacity) => opacity >= 0.99),
      JSON.stringify(opacities),
    );
    await page
      .getByRole("button", { name: "خروجی و چاپ", exact: true })
      .click();
    assert.equal(
      await page
        .locator(".modal")
        .evaluate((node) => getComputedStyle(node).opacity),
      "1",
    );
    await page.screenshot({
      path: resolve(out, "startup-paused-animations-fixed.png"),
    });
    await page.close();
  });
  await test("Unavailable browser storage does not blank the studio", async () => {
    const page = await browser.newPage();
    await page.addInitScript(() =>
      Object.defineProperty(window, "localStorage", {
        configurable: true,
        get() {
          throw new DOMException("Storage blocked", "SecurityError");
        },
      }),
    );
    await page.goto(base + "/", { waitUntil: "networkidle" });
    await studio(page);
    await expect(page.locator(".save-state")).toContainText(
      "ذخیره خودکار متوقف",
    );
    await page.close();
  });
  await test("Durable offline artifact works with networking disabled", async () => {
    const context = await browser.newContext({ offline: true });
    const page = await context.newPage();
    const remote = [];
    page.on("request", (request) => {
      if (/^https?:/.test(request.url())) remote.push(request.url());
    });
    await page.goto(pathToFileURL(resolve(app, "offline.html")).href, {
      waitUntil: "load",
    });
    await studio(page);
    await page.locator("#field-chest").fill("104");
    await page.locator("#field-chest").press("Tab");
    await page.waitForTimeout(850);
    await page.reload({ waitUntil: "load" });
    await expect(page.locator("#field-chest")).toHaveValue("104");
    assert.deepEqual(remote, []);
    await context.close();
  });
  await test("Even before JavaScript starts the entry is not blank", async () => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(base + "/");
    await expect(page.locator("#olgoo-startup-placeholder")).toBeVisible();
    await expect(page.locator("#olgoo-offline-link")).toBeVisible();
    await context.close();
  });
  await test("Published offline files contain no external script entry", async () => {
    for (const path of [
      resolve(app, "offline.html"),
      resolve(host, "public/offline.html"),
    ]) {
      const html = readFileSync(path, "utf8");
      assert.ok(!/<script\b[^>]*\bsrc\s*=/i.test(html));
      assert.ok(html.includes("OLGOO") || html.includes("olgoo"));
    }
    const response = await (
      await browser.newPage()
    ).request.get(base + "/offline.html");
    assert.equal(response.status(), 200);
    assert.ok(!(await response.text()).includes('src="/@vite/client"'));
  });
  const report = {
    generated: new Date().toISOString(),
    tests: results.length,
    failed: 0,
    results,
  };
  writeFileSync(
    resolve(out, "startup-results.json"),
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify({ tests: report.tests, failed: report.failed }));
} finally {
  await browser.close();
}
