import { chromium } from "playwright"; import fs from "node:fs";
const FIN = await import("/home/user/sandbox/audit/lib-final.mjs"); const { makeInput, measurePdf } = await import("/home/user/sandbox/audit/common.mjs");
const br = await chromium.launch(); console.log("Chromium", br.version());
const ctx = await br.newContext({ acceptDownloads: true, viewport: { width: 1366, height: 900 }, locale: "fa-IR" }); const page = await ctx.newPage(); page.setDefaultTimeout(20000);
const errs = []; page.on("pageerror", (e) => errs.push(e.message));
await page.goto("file:///home/user/sandbox/dist/index.html");
await page.locator('input[autocomplete="name"]').fill("آزمون"); await page.locator('input[autocomplete="username"]').fill("tester"); await page.locator('input[autocomplete="new-password"]').fill("secret123");
await page.getByRole("button", { name: "ساختن حساب" }).click(); await page.locator('a[href="#/new"]').first().click();
await page.locator("#f-title").fill("الگوی آزمون"); await page.locator("#f-client").fill("مشتری"); await page.getByRole("button", { name: "ساختن الگو" }).click();
const exp = page.getByRole("button", { name: "خروجی" }); await exp.waitFor(); await exp.click();
const dlg = page.locator("dialog[open]"); await dlg.waitFor(); const btn = dlg.getByRole("button", { name: "گرفتن PDF" });
console.log("dialog open; red rows shown:", (await dlg.innerText()).includes("نباید بریده شود"), "| PDF button disabled:", await btn.isDisabled());
const grab = async () => { const [d] = await Promise.all([page.waitForEvent("download"), btn.click()]); const f = `/tmp/pw/dl-${Date.now()}.pdf`; await d.saveAs(f); return new Uint8Array(fs.readFileSync(f)); };
const faNum = (s) => s.replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0));
const inp0 = makeInput(FIN, { title: "الگوی آزمون", client: "مشتری" });
const report = (tag, bytes, paper) => { const r = measurePdf(FIN, bytes, inp0, paper, { ink: true });
  console.log(`${tag}: ${bytes.length} B, ${r.pages} pages (${r.tilePages} tiles), sizes ${JSON.stringify(r.sizes)}, sizeErr ${r.sizeErr.toExponential(1)} mm, scaleErr ${r.scaleErr.toExponential(1)}, square ${r.square?.map((v) => v.toFixed(4)).join("x")} inside=${r.squareInside}, rulers ${r.rulers} (bad ${r.rulerErr}), assembleErr ${r.assembleErr.toFixed(4)} mm, lost ref pts ${r.lost}/${r.refPts}, lost ink ${r.inkLost ?? "-"}, notes ${r.notes.length}`); };
await dlg.locator("label", { hasText: /^A4$/ }).click(); report("A4", await grab(), "A4");
await dlg.locator("label", { hasText: "دلخواه" }).click(); const box = dlg.locator('input[inputmode="decimal"]');
for (const [w, h, ew, eh] of [["148", "210", 148, 210], ["210", "148", 210, 148], ["۲۱۰٫۵", "۲۹۷٫۳", 210.5, 297.3], ["300", "200", 300, 200]]) {
  await box.nth(0).fill(w); await box.nth(1).fill(h); const shown = +faNum(/([۰-۹]+) برگ/.exec(await dlg.innerText())?.[1] ?? "0"); report(`custom "${w}"x"${h}" (dialog says ${shown} sheets)`, await grab(), { w: ew, h: eh }); }
let enabled = 0; for (const [w, h] of [["100", "210"], ["148", "209"], ["5001", "300"], ["abc", "210"], ["", "210"], ["-210", "297"], ["0", "0"], ["147.99", "210"]]) { await box.nth(0).fill(w); await box.nth(1).fill(h); if (!(await btn.isDisabled())) enabled++; }
console.log("invalid sizes: 8 typed, button enabled for", enabled); await page.screenshot({ path: "/tmp/pw/dialog.png" });
console.log("page errors:", errs.length, errs.slice(0, 2).join(" | ")); await br.close();
