import { chromium } from 'playwright-core';
const browser = await chromium.launch(); const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 1000 } }); const page = await ctx.newPage();
await page.goto('http://localhost:8123/tsc_new/dist/index.html');
await page.locator('input[autocomplete="name"]').fill('بازبین'); await page.locator('input[autocomplete="username"]').fill('auditor2'); await page.locator('input[type="password"]').fill('secret123');
await page.getByRole('button', { name: 'ساختن حساب' }).click(); await page.waitForSelector('a[href="#/new"]', { timeout: 30000 }); await page.locator('a[href="#/new"]').first().click();
await page.fill('#f-title', 'الگوی آزمون مرورگر'); await page.getByRole('button', { name: 'ساختن الگو' }).click();
const ex = page.getByRole('button', { name: 'خروجی' }).first(); await ex.waitFor({ timeout: 30000 }); await ex.click();
const btn = page.getByRole('button', { name: /گرفتن PDF/ }); await btn.waitFor();
await page.locator('label').filter({ hasText: /^دلخواه$/ }).first().click(); const W = page.getByLabel('عرض (میلی‌متر)'); const H = page.getByLabel('ارتفاع (میلی‌متر)');
let downloads = 0; page.on('download', () => downloads++); const rows = [];
for (const [w, h] of [['', ''], ['148', ''], ['', '210'], ['100', '100'], ['147.99', '210'], ['148', '209.9'], ['210', 'abc'], ['5000.01', '300'], ['1,500', '900'], ['-210', '297'], ['NaN', '297'], ['1e3', '500'], ['210mm', '297mm'], ['Infinity', '300'], ['0', '0'], ['148', '148'], ['209', '209']]) {
  await W.fill(''); await H.fill(''); await W.fill(w); await H.fill(h); const disabled = await btn.isDisabled(); await btn.click({ timeout: 800 }).catch(() => {}); const msg = await page.locator('p[role="status"]').first().getAttribute('class').catch(() => null);
  rows.push(`${JSON.stringify(w)}×${JSON.stringify(h)}: disabled=${disabled} redHint=${msg ? msg.includes('text-bad') : 'n/a'}`); }
await page.waitForTimeout(1500); console.log(rows.join('\n')); console.log('downloads triggered by invalid input:', downloads);
await W.fill('148'); await H.fill('210'); console.log('valid 148x210 → disabled =', await btn.isDisabled());
await page.screenshot({ path: '/home/user/sandbox/shots/dlg_valid.png' }); await browser.close();
