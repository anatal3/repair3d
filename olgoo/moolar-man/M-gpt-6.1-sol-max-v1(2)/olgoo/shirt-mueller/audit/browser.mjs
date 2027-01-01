#!/usr/bin/env node
import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const out = fileURLToPath(new URL("./out/", import.meta.url));
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox"],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
  acceptDownloads: true,
});
const page = await context.newPage();
page.setDefaultTimeout(7000);
const errors = [],
  results = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("dialog", (d) => d.accept());
const base = process.env.OLGOO_URL ?? "http://localhost:5173";
const pause = (n = 180) => page.waitForTimeout(n);
const close = async () =>
  page.getByRole("button", { name: "بستن پنجره", exact: true }).click();
const readStore = () =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem("olgoo:shirt-mueller:v1")),
  );
async function test(name, fn) {
  await fn();
  results.push({ name, pass: true });
  console.log("PASS", name);
}
try {
  await page.goto(base, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await pause(850);
  await test("Default RTL studio, all 13 pieces and no horizontal overflow", async () => {
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator(".piece-row")).toHaveCount(13);
    await expect(page.locator("#field-chest")).toHaveValue("100");
    await expect(page.locator(".status-success")).toBeVisible();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      1440,
    );
    await page.screenshot({ path: out + "studio-desktop.png", fullPage: true });
  });
  await test("Size tables A and B stay separate", async () => {
    await page.getByLabel("جدول سایزبندی", { exact: true }).selectOption("B");
    await page.getByLabel("سایز مرجع", { exact: true }).selectOption("54");
    await expect(page.locator("#field-height")).toHaveValue("181");
    await expect(page.locator("#field-waist")).toHaveValue("100");
    await expect(page.locator("#field-hip")).toHaveValue("108");
    await page.getByLabel("جدول سایزبندی", { exact: true }).selectOption("A");
    await expect(page.locator("#field-height")).toHaveValue("182");
    await expect(page.locator("#field-waist")).toHaveValue("98");
    await page.getByLabel("سایز مرجع", { exact: true }).selectOption("50");
  });
  await test("Persian decimal input, live geometry, undo and redo", async () => {
    const before = await page
      .locator(".pattern-piece .net-path")
      .first()
      .getAttribute("d");
    await page.locator("#field-chest").fill("۱۰۱٫۵");
    await page.locator("#field-chest").press("Tab");
    await pause();
    await expect(page.locator("#field-chest")).toHaveValue("101.5");
    assert.notEqual(
      await page.locator(".pattern-piece .net-path").first().getAttribute("d"),
      before,
    );
    await page.getByRole("button", { name: "واگرد", exact: true }).click();
    await expect(page.locator("#field-chest")).toHaveValue("100");
    await page.getByRole("button", { name: "بازانجام", exact: true }).click();
    await expect(page.locator("#field-chest")).toHaveValue("101.5");
    await page.locator("#field-chest").fill("100");
    await page.locator("#field-chest").press("Tab");
  });
  await test("Invalid input blocks stale-geometry export", async () => {
    await page.locator("#field-chest").fill("");
    await expect(page.locator(".canvas-error")).toBeVisible();
    await page
      .getByRole("button", { name: "خروجی و چاپ", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.locator("#field-chest").fill("100");
    await page.locator("#field-chest").press("Tab");
    await expect(page.locator(".canvas-error")).toHaveCount(0);
  });
  await test("Fit range failure disables PDF even after consent", async () => {
    await page
      .locator(".fit-segment")
      .getByRole("button", { name: "جذب", exact: true })
      .click();
    await page
      .locator(".parameter-tabs")
      .getByRole("button", { name: "فرم و آزادی", exact: true })
      .click();
    await page.locator("#field-half_chest_ease").fill("7.5");
    await page.locator("#field-half_chest_ease").press("Tab");
    await expect(page.locator(".status-failed")).toBeVisible();
    await page
      .getByRole("button", { name: "خروجی و چاپ", exact: true })
      .click();
    await page.locator(".export-consent input").check();
    await expect(
      page.getByRole("button", {
        name: "دریافت PDF با مقیاس ۱:۱",
        exact: true,
      }),
    ).toBeDisabled();
    await close();
    await page
      .locator(".ease-fit")
      .getByRole("button", { name: "معمولی", exact: true })
      .click();
    await page
      .locator(".parameter-tabs")
      .getByRole("button", { name: "اندازه‌ها", exact: true })
      .click();
  });
  await test("Layers, live rulers, zoom, and two-point measuring tool", async () => {
    await page
      .getByRole("button", { name: "لایه‌های نمایش", exact: true })
      .click();
    await page.getByLabel("خطوط راهنما", { exact: true }).uncheck();
    await expect(page.locator(".mark-guide")).toHaveCount(0);
    await page.getByLabel("خطوط راهنما", { exact: true }).check();
    await page
      .getByRole("button", { name: "لایه‌های نمایش", exact: true })
      .click();
    const before = await page.locator(".draft-svg").getAttribute("viewBox");
    await page.getByRole("button", { name: "بزرگ‌نمایی", exact: true }).click();
    assert.notEqual(
      await page.locator(".draft-svg").getAttribute("viewBox"),
      before,
    );
    await page.getByRole("button", { name: "برازش نما", exact: true }).click();
    await page
      .getByRole("button", { name: "اندازه‌گیری دو نقطه", exact: true })
      .click();
    const box = await page.locator(".draft-svg").boundingBox();
    await page.mouse.click(box.x + 80, box.y + 100);
    await page.mouse.click(box.x + 180, box.y + 100);
    await expect(page.locator(".canvas-hint")).toContainText("فاصله مستقیم");
    await page
      .getByRole("button", { name: "انتخاب قطعه", exact: true })
      .click();
  });
  await test("Data-driven piece focus, visibility, search and categories", async () => {
    await page
      .locator(".piece-row")
      .filter({ hasText: "جلوی راست" })
      .locator(".piece-select")
      .click();
    await expect(page.locator(".pattern-piece")).toHaveCount(1);
    await page
      .getByRole("button", { name: "پنهان کردن جلوی راست", exact: true })
      .click();
    await expect(page.locator(".canvas-empty")).toBeVisible();
    await page
      .getByRole("button", { name: "نمایش جلوی راست", exact: true })
      .click();
    await page
      .getByRole("button", { name: "نمایش همه قطعات", exact: true })
      .click();
    await expect(page.locator(".pattern-piece")).toHaveCount(13);
    await page.getByLabel("جستجوی قطعات", { exact: true }).fill("یقه");
    await expect(page.locator(".piece-row")).toHaveCount(2);
    await page.getByLabel("جستجوی قطعات", { exact: true }).fill("");
    await page.getByLabel("گروه قطعات", { exact: true }).selectOption("sleeve");
    await expect(page.locator(".piece-row")).toHaveCount(4);
    await page.getByLabel("گروه قطعات", { exact: true }).selectOption("all");
    await page
      .getByRole("button", { name: "میز کار الگو", exact: true })
      .click();
  });
  await test("Optional pocket and seam layer do not mutate the net pattern", async () => {
    await page
      .locator(".parameter-tabs")
      .getByRole("button", { name: "جزئیات", exact: true })
      .click();
    const before = await page
      .locator(".pattern-piece .net-path")
      .first()
      .getAttribute("d");
    await page.locator(".toggle-row").first().click();
    await expect(page.locator(".cut-path")).toHaveCount(0);
    assert.equal(
      await page.locator(".pattern-piece .net-path").first().getAttribute("d"),
      before,
    );
    await page.locator(".toggle-row").first().click();
    await page.locator(".pocket-toggle").click();
    await expect(page.locator(".piece-row")).toHaveCount(12);
    await page.locator(".pocket-toggle").click();
    await expect(page.locator(".piece-row")).toHaveCount(13);
    await page
      .locator(".parameter-tabs")
      .getByRole("button", { name: "اندازه‌ها", exact: true })
      .click();
  });
  await test("Step-by-step teaching drives the actual scene", async () => {
    await page
      .locator(".global-menu")
      .getByRole("button", { name: "آموزش", exact: true })
      .click();
    await page.getByRole("button", { name: "مرحله بعد", exact: true }).click();
    await expect(page.locator(".guide-chapter h3")).toHaveText("خطوط پایه");
    await page
      .getByRole("button", { name: "نمایش این مرحله روی میز", exact: true })
      .click();
    await expect(page.locator(".pattern-piece")).toHaveCount(2);
    await page
      .getByRole("button", { name: "میز کار الگو", exact: true })
      .click();
  });
  await test("Provenance and sources are inspectable for every numeric field", async () => {
    await page.getByRole("button", { name: /منشأ دور گردن بدن/ }).click();
    await expect(page.locator(".evidence-feature .origin")).toHaveText("فرض");
    await page
      .getByRole("button", { name: "منشأ همه مقادیر", exact: true })
      .click();
    assert.ok((await page.locator(".formula-table tbody tr").count()) > 60);
    await close();
    await page.locator(".accordion-heading").click();
    await expect(page.locator("#field-front_waist")).toBeVisible();
    await page.locator(".accordion-heading").click();
  });
  await test("Project rename and numeric edits survive reload", async () => {
    await page
      .getByRole("button", { name: "ویرایش نام پروژه", exact: true })
      .click();
    await page
      .getByLabel("نام پروژه", { exact: true })
      .fill("پیراهن آزمون مرورگر");
    await page.getByLabel("نام پروژه", { exact: true }).press("Enter");
    await page.locator("#field-chest").fill("106");
    await page.locator("#field-chest").press("Tab");
    await pause(900);
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("h1")).toHaveText("پیراهن آزمون مرورگر");
    await expect(page.locator("#field-chest")).toHaveValue("106");
    await page.locator("#field-chest").fill("100");
    await page.locator("#field-chest").press("Tab");
    await pause(800);
  });
  await test("Project creation and duplication produce independent identities", async () => {
    await page.getByRole("button", { name: "پروژه جدید", exact: true }).click();
    await page
      .locator(".global-menu")
      .getByRole("button", { name: "پروژه‌ها", exact: true })
      .click();
    await expect(page.locator(".library-project")).toHaveCount(2);
    await page
      .getByRole("button", { name: "ساخت کپی از پروژه جاری", exact: true })
      .click();
    await pause(800);
    const store = await readStore();
    assert.equal(store.projects.length, 3);
    assert.equal(new Set(store.projects.map((p) => p.id)).size, 3);
  });
  let backup;
  await test("Backup download, malformed import rejection, non-destructive restore", async () => {
    await page
      .getByRole("button", { name: "پشتیبان‌گیری", exact: true })
      .click();
    const event = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "دریافت پشتیبان همه پروژه‌ها", exact: true })
      .click();
    const download = await event;
    await download.saveAs(out + "browser-backup.json");
    backup = readFileSync(out + "browser-backup.json");
    assert.equal(JSON.parse(backup).projects.length, 3);
    await page.locator(".modal input[type=file]").setInputFiles({
      name: "bad.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"version":900}'),
    });
    await expect(page.locator(".inline-error")).toBeVisible();
    assert.equal((await readStore()).projects.length, 3);
    await page.locator(".modal input[type=file]").setInputFiles({
      name: "backup.json",
      mimeType: "application/json",
      buffer: backup,
    });
    await expect(page.locator(".import-confirm")).toBeVisible();
    await page
      .getByRole("button", { name: "افزودن به پروژه‌های من", exact: true })
      .click();
    await pause(850);
    const store = await readStore();
    assert.equal(store.projects.length, 6);
    assert.equal(new Set(store.projects.map((p) => p.id)).size, 6);
  });
  await test("Real browser PDF/SVG downloads and empty-selection print guard", async () => {
    await page
      .getByRole("button", { name: "خروجی و چاپ", exact: true })
      .click();
    await expect(
      page.getByRole("button", {
        name: "دریافت PDF با مقیاس ۱:۱",
        exact: true,
      }),
    ).toBeDisabled();
    await page.locator(".export-consent input").check();
    await page.screenshot({ path: out + "export-dialog.png" });
    let event = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "دریافت PDF با مقیاس ۱:۱", exact: true })
      .click();
    let file = await event;
    await file.saveAs(out + "browser-pattern.pdf");
    assert.ok(
      readFileSync(out + "browser-pattern.pdf")
        .subarray(0, 8)
        .toString()
        .startsWith("%PDF-"),
    );
    event = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "دریافت فایل برداری SVG", exact: true })
      .click();
    file = await event;
    await file.saveAs(out + "browser-pattern.svg");
    assert.equal(
      (
        readFileSync(out + "browser-pattern.svg", "utf8").match(
          /data-cut-count=/g,
        ) ?? []
      ).length,
      13,
    );
    await page.locator(".export-piece-toggle").click();
    await page.getByLabel("انتخاب همه", { exact: true }).uncheck();
    await expect(
      page.getByRole("button", {
        name: "دریافت PDF با مقیاس ۱:۱",
        exact: true,
      }),
    ).toBeDisabled();
    await page.getByLabel("انتخاب همه", { exact: true }).check();
    await close();
  });
  await test("Responsive 390/768/1024 widths do not overflow", async () => {
    for (const width of [390, 768, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      await pause(200);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
      );
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await pause();
    await page.screenshot({ path: out + "studio-mobile.png", fullPage: true });
  });
  await test("Corrupt storage is not overwritten and its raw backup is recoverable", async () => {
    const recovery = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      acceptDownloads: true,
    });
    const p = await recovery.newPage();
    await p.addInitScript(() => {
      localStorage.setItem("olgoo:shirt-mueller:v1", "{broken-original-data");
    });
    await p.goto(base, { waitUntil: "networkidle" });
    await expect(p.locator(".save-state")).toContainText("ذخیره خودکار متوقف");
    await p.waitForTimeout(850);
    assert.equal(
      await p.evaluate(() => localStorage.getItem("olgoo:shirt-mueller:v1")),
      "{broken-original-data",
    );
    await p.getByRole("button", { name: "پشتیبان‌گیری", exact: true }).click();
    const event = p.waitForEvent("download");
    await p
      .getByRole("button", { name: "دریافت داده خام قبلی", exact: true })
      .click();
    const file = await event;
    await file.saveAs(out + "raw-recovery.txt");
    assert.equal(
      readFileSync(out + "raw-recovery.txt", "utf8"),
      "{broken-original-data",
    );
    await recovery.close();
  });
  const built = fileURLToPath(new URL("../dist/index.html", import.meta.url));
  await test("Single-file build actually runs offline from file://", async () => {
    assert.ok(
      existsSync(built),
      "Build standalone application before browser audit",
    );
    const offline = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      offline: true,
      acceptDownloads: true,
    });
    const p = await offline.newPage(),
      requests = [],
      errs = [];
    p.on("pageerror", (e) => errs.push(e.message));
    p.on("request", (r) => {
      if (/^https?:/.test(r.url())) requests.push(r.url());
    });
    await p.goto(pathToFileURL(built).href, { waitUntil: "load" });
    await p.evaluate(() => document.fonts.ready);
    await expect(p.locator("h1")).toBeVisible();
    await expect(p.locator(".piece-row")).toHaveCount(13);
    await p.locator("#field-chest").fill("104");
    await p.locator("#field-chest").press("Tab");
    await p.waitForTimeout(850);
    await p.reload({ waitUntil: "load" });
    await expect(p.locator("#field-chest")).toHaveValue("104");
    await expect(p.locator(".status-success")).toBeVisible();
    await p.getByRole("button", { name: "خروجی و چاپ", exact: true }).click();
    await p.locator(".export-consent input").check();
    const event = p.waitForEvent("download");
    await p
      .getByRole("button", { name: "دریافت فایل برداری SVG", exact: true })
      .click();
    const file = await event;
    await file.saveAs(out + "offline-pattern.svg");
    assert.deepEqual(requests, []);
    assert.deepEqual(errs, []);
    await offline.close();
  });
  assert.deepEqual(errors, [], "No uncaught browser errors");
  writeFileSync(
    out + "browser-results.json",
    JSON.stringify(
      {
        generated: new Date().toISOString(),
        tests: results.length,
        failed: 0,
        uncaughtErrors: errors,
        results,
      },
      null,
      2,
    ),
  );
  console.log(`Browser tests passed: ${results.length}; uncaught errors: 0`);
} catch (error) {
  await page
    .screenshot({ path: out + "browser-failure.png", fullPage: true })
    .catch(() => {});
  writeFileSync(out + "browser-failure.txt", String(error));
  throw error;
} finally {
  await browser.close();
}
