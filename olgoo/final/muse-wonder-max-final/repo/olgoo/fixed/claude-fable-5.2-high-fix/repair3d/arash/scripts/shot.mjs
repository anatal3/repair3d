/**
 * Headless screenshot QA: renders specific moments of the film to PNG files.
 * Usage: node scripts/shot.mjs outDir t1 t2 ...   (needs puppeteer resolvable)
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/tmp/qa/x.js');
const puppeteer = require('puppeteer');

const outDir = process.argv[2] ?? '/tmp/qa/shots';
fs.mkdirSync(outDir, { recursive: true });
const times = process.argv.slice(3).map(Number);

const browser = await puppeteer.launch({
  headless: 'shell',
  executablePath: process.env.CHROME_BIN,
  protocolTimeout: 900000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: 880, height: 495 });
page.on('pageerror', (e) => console.log('PAGEERR', String(e.message).slice(0, 300)));
const timeline = JSON.parse(fs.readFileSync('src/film/timeline.json', 'utf8'));
const sc15 = timeline.scenes.find((s) => s.id === 15);
console.log('scene 15:', JSON.stringify(sc15));
await page.goto('file://' + path.resolve('dist/index.html') + '#qa');
await page.waitForFunction(() => window.__film?.ready, { timeout: 300000, polling: 300 });
// hide the start overlay so the raw film frame is captured
await page.$$eval('button', (btns) => {
  const b = btns.find((x) => x.textContent?.includes('پخش فیلم'));
  if (b) b.click();
});
await new Promise((r) => setTimeout(r, 300));
await page.evaluate(() => window.__film.pause());
for (const t of times) {
  await page.evaluate((t) => {
    const e = window.__film;
    e.pause();
    e.time = t;
    e.dirty = true;
    e.render(0);
  }, t);
  await new Promise((r) => setTimeout(r, 500));
  const file = path.join(outDir, `t${t.toFixed(1)}.png`);
  await page.screenshot({ path: file });
  console.log('saved', file);
}
await browser.close();
