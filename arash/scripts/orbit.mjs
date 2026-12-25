/** Render scene 15 with a custom free camera at given position/target. */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/tmp/qa/x.js');
const puppeteer = require('puppeteer');

const [px, py, pz, tx, ty, tz, tStr, name] = process.argv.slice(2);
const t = Number(tStr);

const browser = await puppeteer.launch({
  headless: 'shell',
  executablePath: process.env.CHROME_BIN,
  protocolTimeout: 900000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: 880, height: 495 });
await page.goto('file://' + path.resolve('dist/index.html') + '#qa');
await page.waitForFunction(() => window.__film?.ready, { timeout: 300000, polling: 300 });
await page.$$eval('button', (btns) => {
  const b = btns.find((x) => x.textContent?.includes('پخش فیلم'));
  if (b) b.click();
});
await new Promise((r) => setTimeout(r, 200));
await page.evaluate((t, px, py, pz, tx, ty, tz) => {
  const e = window.__film;
  e.pause();
  e.time = t;
  e.cameraMode = 'orbit';
  e.controls.enabled = true;
  e.controls.target.set(tx, ty, tz);
  e.camera.position.set(px, py, pz);
  e.controls.update();
  e.render(0);
}, t, Number(px), Number(py), Number(pz), Number(tx), Number(ty), Number(tz));
await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: `/tmp/qa/shots/${name}.png` });
console.log('saved', name);
await browser.close();
