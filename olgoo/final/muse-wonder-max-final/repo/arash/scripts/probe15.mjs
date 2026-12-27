/**
 * Scene-15 deep probe: prints every visible actor's root position and lowest bone,
 * and renders a custom close-up of the mourner ring with a free camera.
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire('/tmp/qa/x.js');
const puppeteer = require('puppeteer');

const browser = await puppeteer.launch({
  headless: 'shell',
  executablePath: process.env.CHROME_BIN,
  protocolTimeout: 900000,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: 880, height: 495 });
page.on('pageerror', (e) => console.log('PAGEERR', String(e.message).slice(0, 300)));
await page.goto('file://' + path.resolve('dist/index.html') + '#qa');
await page.waitForFunction(() => window.__film?.ready, { timeout: 300000, polling: 300 });
await page.$$eval('button', (btns) => {
  const b = btns.find((x) => x.textContent?.includes('پخش فیلم'));
  if (b) b.click();
});
await new Promise((r) => setTimeout(r, 200));

for (const t of process.argv.slice(2).map(Number)) {
  const info = await page.evaluate((t) => {
    const e = window.__film;
    e.pause();
    e.time = t;
    e.render(0);
    const V = e.camera.position.constructor;
    return window.__actors.map((a, i) => {
      if (!a.root.visible) return null;
      const p = a.root.position;
      const q = (n) => a.bones[n] ? a.bones[n].getWorldPosition(new V()).y : null;
      return {
        i,
        kind: a.spec.female ? (a.spec.child ? 'girl' : 'woman') : a.spec.staff ? 'elder' : a.spec.spear ? 'soldier' : (a.spec.robe === 'long' ? 'man' : 'youth'),
        x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2),
        pelvis: +(q('pelvis') ?? -1).toFixed(2),
        kneeL: +(q('calf_l') ?? -1).toFixed(2),
        ballL: +(q('ball_l') ?? -1).toFixed(2),
        ground: a.ground ? +a.ground(p.x, p.z).toFixed(2) : null,
      };
    }).filter(Boolean);
  }, t);
  console.log('=== t =', t);
  for (const a of info) console.log(JSON.stringify(a));
}
await browser.close();
