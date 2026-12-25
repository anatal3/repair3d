// QA helper: renders film frames at given times in headless Chromium and writes a contact sheet.
import { chromium } from 'playwright'; import sharp from 'sharp'; import path from 'path';
const out = process.argv[2]; const times = process.argv.slice(3).map(Number);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text().slice(0, 300)); }); page.on('pageerror', (e) => errs.push('PAGEERROR: ' + String(e.stack || e).slice(0, 900)));
await page.goto('file://' + path.resolve('dist/index.html'));
try { await page.waitForSelector('.poster__play', { timeout: 120000 }); } catch (e) { console.log('NOT READY'); console.log(await page.evaluate(() => document.querySelector('.poster__inner')?.textContent)); console.log(errs.join('\n')); await browser.close(); process.exit(1); }
await page.evaluate(() => { document.querySelector('.poster').style.display = 'none'; });
const W = 480, H = 270, cols = 4; const imgs = [];
for (const t of times) {
  const info = await page.evaluate(async (t) => { const f = window.__film; f.renderer.info.autoReset = false; f.renderer.info.reset(); f.seek(t); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))); return { scene: f.tl.sceneIndex(t) + 1, calls: f.renderer.info.render.calls, tris: f.renderer.info.render.triangles }; }, t);
  const buf = await page.screenshot(); imgs.push(await sharp(buf).resize(W, H).toBuffer()); console.log('t', t, JSON.stringify(info));
}
const rows = Math.ceil(imgs.length / cols);
await sharp({ create: { width: W * cols, height: H * rows, channels: 3, background: '#000' } }).composite(imgs.map((b, i) => ({ input: b, left: (i % cols) * W, top: Math.floor(i / cols) * H }))).jpeg({ quality: 82 }).toFile(out);
console.log([...new Set(errs)].slice(0, 12).join('\n') || 'no console errors');
await browser.close();
