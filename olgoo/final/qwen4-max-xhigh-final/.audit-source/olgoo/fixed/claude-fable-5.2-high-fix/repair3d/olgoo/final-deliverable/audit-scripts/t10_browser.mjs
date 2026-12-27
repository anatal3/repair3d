// Real Chromium (Playwright): drives the standalone old-v1 and fixed apps through the UI and measures the downloaded PDFs.
// usage: LD_LIBRARY_PATH=... node t10_browser.mjs   (expects /tmp/e2e/{v1,final}/dist/index.html and ../dist/index.html)
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { HERE, load, make, measure, parsePdf, sha } from "./lib.mjs";
const SHOTS = path.join(HERE, "shots"); fs.mkdirSync(SHOTS, { recursive: true });
const v1 = await load("v1");
const ref = await make(v1, { noPdf: true });
const browser = await chromium.launch({ env: { ...process.env } });
console.log("browser: Chromium", browser.version());
const faNum = (s) => s.replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0));
async function flow(name, custom) {
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1366, height: 900 }, locale: "fa-IR" });
  const page = await ctx.newPage(); page.setDefaultTimeout(20000);
  const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await page.goto("file:///tmp/e2e/" + name + "/dist/index.html");
  await page.locator('input[autocomplete="name"]').fill("آزمون");
  await page.locator('input[autocomplete="username"]').fill("tester");
  await page.locator('input[autocomplete="new-password"]').fill("secret123");
  await page.getByRole("button", { name: "ساختن حساب" }).click();
  await page.locator('a[href="#/new"]').first().click();
  await page.locator("#f-title").fill("الگوی آزمون مرورگر");
  await page.locator("#f-client").fill("مشتری آزمون");
  await page.getByRole("button", { name: "ساختن الگو" }).click();
  const exp = page.getByRole("button", { name: "خروجی" }); await exp.waitFor();
  await page.waitForTimeout(600); await page.screenshot({ path: path.join(SHOTS, `studio-${name}.png`) });
  await exp.click();
  const dlg = page.locator("dialog[open]"); await dlg.waitFor();
  const btn = dlg.getByRole("button", { name: "گرفتن PDF" });
  const grab = async () => { const [d] = await Promise.all([page.waitForEvent("download"), btn.click()]); const f = path.join(SHOTS, `dl-${name}-${Date.now()}.pdf`); await d.saveAs(f); const b = fs.readFileSync(f); fs.unlinkSync(f); return new Uint8Array(b); };
  const shown = async () => +faNum(/([۰-۹]+) برگ:/.exec(await dlg.innerText())?.[1] ?? "0");
  const out = {};
  for (const p of ["A4", "A3"]) { await dlg.locator("label", { hasText: new RegExp(`^${p}$`) }).click(); const n = await shown(); const bytes = await grab(); const dims = p === "A4" ? [210, 297] : [297, 420]; dims.allowTurn = true; const m = measure(v1, bytes, { mod: v1, scene: ref.scene, layers: ref.layers, pieces: ref.pieces }, dims);
    out[p] = { sha: sha(bytes), bytes: bytes.length }; console.log(`[${name}] ${p}: dialog shows ${n} sheets | file ${m.pages} pages, ${bytes.length} bytes | sizeErr ${m.sizeErr.toExponential(1)} mm, square ${m.square.w.toFixed(4)}x${m.square.h.toFixed(4)}, asmErr ${m.asmErr.toFixed(4)} mm, missing ink ${m.missing}/${m.inkPts}, shapeErr ${m.shapeErr.toFixed(4)} mm`); }
  if (custom) {
    await dlg.locator("label", { hasText: "دلخواه" }).click();
    const inp = dlg.locator('input[inputmode="decimal"]');
    console.log(`[${name}] custom, empty: PDF button disabled = ${await btn.isDisabled()}`);
    for (const [w, h, ew, eh] of [["148", "210", 148, 210], ["210", "148", 210, 148], ["۲۱۰٫۵", "۲۹۷٫۳", 210.5, 297.3], ["300", "200", 300, 200], ["215.9", "279.4", 215.9, 279.4]]) {
      await inp.nth(0).fill(w); await inp.nth(1).fill(h); const n = await shown(); const bytes = await grab(); const m = measure(v1, bytes, { mod: v1, scene: ref.scene, layers: ref.layers, pieces: ref.pieces }, [ew, eh]);
      console.log(`[${name}] custom "${w}" x "${h}": dialog shows ${n} sheets | file ${m.pages} pages, sizes ${m.sizes.join("&")} | sizeErr ${m.sizeErr.toExponential(1)} mm, scaleErr ${m.scaleErr.toExponential(1)}, square ${m.square.w.toFixed(4)}x${m.square.h.toFixed(4)}, asmErr ${m.asmErr.toFixed(4)} mm, missing ink ${m.missing}/${m.inkPts}, shapeErr ${m.shapeErr.toFixed(4)} mm`);
    }
    await page.screenshot({ path: path.join(SHOTS, `dialog-${name}.png`) });
    let enabled = 0, made = 0; const bad = [["100", "210"], ["148", "209"], ["5001", "300"], ["abc", "210"], ["", "210"], ["-210", "297"], ["1,500", "900"], ["210mm", "297"], ["0", "0"], ["147.99", "210"]];
    for (const [w, h] of bad) { await inp.nth(0).fill(w); await inp.nth(1).fill(h); if (!(await btn.isDisabled())) enabled++; } // pass 1: read only
    for (const [w, h] of bad) { await inp.nth(0).fill(w); await inp.nth(1).fill(h); let got = false; const on = () => { got = true; }; page.on("download", on); await btn.evaluate((b) => { b.removeAttribute("disabled"); b.disabled = false; b.click(); }); await page.waitForTimeout(250); page.off("download", on); if (got) made++; } // pass 2: force
    console.log(`[${name}] invalid sizes typed: ${bad.length} | button enabled: ${enabled} | files downloaded after forcing the button: ${made}`);
  }
  console.log(`[${name}] page errors: ${errs.length} ${errs.slice(0, 2).join(" | ").slice(0, 200)}`);
  await ctx.close(); return out;
}
const a = await flow("v1", false); const b = await flow("final", true);
console.log(`A4 downloaded from old-v1 app vs fixed app: ${a.A4.sha === b.A4.sha ? "byte-identical" : "DIFFERENT"} (${a.A4.bytes} / ${b.A4.bytes} bytes) | A3: ${a.A3.sha === b.A3.sha ? "byte-identical" : "DIFFERENT"} (${a.A3.bytes} / ${b.A3.bytes} bytes)`);
// ——— report site ———
for (const [tag, vw, vh] of [["desktop", 1366, 900], ["mobile", 390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: tag === "mobile" ? 2 : 1, acceptDownloads: true });
  const page = await ctx.newPage(); const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await page.goto("file://" + path.resolve(HERE, "../dist/index.html")); await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SHOTS, `site-${tag}-top.png`) });
  for (const id of ["question", "table", "changes"]) { await page.evaluate((i) => document.getElementById(i).scrollIntoView(), id); await page.waitForTimeout(250); await page.screenshot({ path: path.join(SHOTS, `site-${tag}-${id}.png`) }); }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  let zip = "n/a";
  if (tag === "desktop") { const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /پروژهٔ نهایی، zip/ }).click()]); const f = path.join(SHOTS, "dl.zip"); await d.saveAs(f); zip = `${fs.statSync(f).size} bytes, name ${d.suggestedFilename()}`; fs.unlinkSync(f);
    await page.getByRole("button", { name: "باز کردن برنامهٔ اصلاح‌شده" }).first().click(); await page.waitForTimeout(400); await page.screenshot({ path: path.join(SHOTS, "site-embedded-app.png") });
    console.log(`[site] embedded app shows sign-up button: ${await page.getByRole("button", { name: "ساختن حساب" }).isVisible()} | back button: ${await page.getByRole("button", { name: "بازگشت به گزارش" }).isVisible()}`); }
  console.log(`[site ${tag}] horizontal overflow ${overflow}px | zip download: ${zip} | page errors: ${errs.length}`);
  await ctx.close();
}
await browser.close();
