import { chromium } from 'playwright-core';
import fs from 'node:fs';
import * as h from '../hlib.mjs';
const browser = await chromium.launch(); const R = {};
async function open(ver) {
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } }); const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(`http://localhost:8123/tsc_${ver}/dist/index.html`);
  await page.locator('input[autocomplete="name"]').fill('بازبین'); await page.locator('input[autocomplete="username"]').fill('auditor'); await page.locator('input[type="password"]').fill('secret123');
  await page.getByRole('button', { name: 'ساختن حساب' }).click();
  await page.waitForSelector('a[href="#/new"]', { timeout: 30000 }); await page.locator('a[href="#/new"]').first().click();
  await page.fill('#f-title', 'الگوی آزمون مرورگر'); await page.fill('#f-client', 'خانم نمونه');
  await page.getByRole('button', { name: 'ساختن الگو' }).click();
  const ex = page.getByRole('button', { name: 'خروجی' }).first(); await ex.waitFor({ timeout: 30000 }); await ex.click();
  await page.getByRole('button', { name: /گرفتن PDF/ }).waitFor({ timeout: 10000 });
  return { ctx, page, errs };
}
const btn = (page) => page.getByRole('button', { name: /گرفتن PDF/ });
const choose = (page, label) => page.locator('label').filter({ hasText: new RegExp(`^${label}$`) }).first().click();
async function download(page) { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), btn(page).click()]); return fs.readFileSync(await dl.path()); }
async function noDownload(page, act) { let got = false; const on = () => { got = true; }; page.on('download', on); await act(); await page.waitForTimeout(1200); page.off('download', on); return !got; }
try {
  const N = await open('new'); const O = await open('old');
  R.ua = await N.page.evaluate(() => navigator.userAgent); R.cs = await N.page.evaluate(() => typeof CompressionStream);
  // ---- criterion 4 in a real browser: old app vs new app
  R.identical = {};
  for (const paper of ['A4', 'A3']) { await choose(N.page, paper); await choose(O.page, paper); const a = await download(O.page); const b = await download(N.page); R.identical[paper] = { oldBytes: a.length, newBytes: b.length, same: Buffer.compare(a, b) === 0, pages: h.parsePdf(b).pages.length, issues: h.parsePdf(b).issues.length }; if (paper === 'A4') fs.writeFileSync('/tmp/audit/out/chrome_a4.pdf', b); }
  // ---- criterion 6 through the real dialog
  await choose(N.page, 'دلخواه'); const W = N.page.getByLabel('عرض (میلی‌متر)'); const H = N.page.getByLabel('ارتفاع (میلی‌متر)');
  R.emptyDisabled = await btn(N.page).isDisabled();
  R.invalid = [];
  for (const [w, hh] of [['', ''], ['148', ''], ['100', '100'], ['147.99', '210'], ['148', '209.9'], ['210', 'abc'], ['5000.01', '300'], ['1,500', '900'], ['-210', '297'], ['NaN', '297'], ['1e3', '500'], ['210mm', '297mm'], ['Infinity', '300'], ['0', '0']]) {
    await W.fill(w); await H.fill(hh); const disabled = await btn(N.page).isDisabled();
    const forced = await noDownload(N.page, async () => { await N.page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('گرفتن PDF')); b.disabled = false; b.removeAttribute('disabled'); b.click(); }); });
    const enter = await noDownload(N.page, async () => { await H.press('Enter'); });
    R.invalid.push({ w, h: hh, disabled, noPdfWhenForced: forced, noPdfOnEnter: enter }); }
  await N.page.screenshot({ path: '/home/user/sandbox/shots/dlg_invalid.png' });
  // ---- criterion 1 through the real dialog
  R.valid = [];
  for (const [w, hh, ew, eh] of [['148', '210', 148, 210], ['۲۱۰٫۵', '۲۹۷٫۳', 210.5, 297.3], ['215.9', '279.4', 215.9, 279.4], ['5000', '148', 5000, 148], ['210', '297', 210, 297]]) {
    await W.fill(w); await H.fill(hh); const disabled = await btn(N.page).isDisabled(); const note = (await N.page.locator('p', { hasText: 'هر برگ PDF دقیقاً' }).first().textContent().catch(() => '')) || ''; const count = (await N.page.locator('p', { hasText: 'برگ خلاصه' }).first().textContent().catch(() => '')) || '';
    const bytes = await download(N.page); const doc = h.parsePdf(bytes); const err = Math.max(...doc.pages.map((p) => Math.max(Math.abs(p.wmm - ew), Math.abs(p.hmm - eh))));
    const r1 = h.interpPage(doc.pages[0]); const sq = r1.prims.filter((p) => p.op === 'S' && p.path.length === 1 && p.path[0].rect && Math.abs(p.lwUser - 0.35) < 1e-9).map((p) => h.primBox(p)).filter((q) => q[2] - q[0] > 50)[0];
    R.valid.push({ w, h: hh, disabled, pages: doc.pages.length, uiCount: count.trim(), uiNote: note.trim().slice(0, 60), maxSizeErrMm: err, square: sq ? [sq[2] - sq[0], sq[3] - sq[1]] : null, issues: doc.issues.length, flate: doc.flate });
    if (w === '148') { fs.writeFileSync('/tmp/audit/out/chrome_a5.pdf', bytes); await N.page.screenshot({ path: '/home/user/sandbox/shots/dlg_valid.png' }); } }
  // swap button
  await W.fill('300'); await H.fill('200'); await N.page.getByRole('button', { name: 'جابه‌جایی عرض و ارتفاع' }).click(); R.swap = [await W.inputValue(), await H.inputValue()];
  R.pageErrors = { new: N.errs, old: O.errs };
} catch (e) { R.error = String(e.stack || e).slice(0, 900); }
console.log(JSON.stringify(R, null, 1)); fs.writeFileSync('/tmp/audit/out/e2e.json', JSON.stringify(R, null, 1)); await browser.close();
