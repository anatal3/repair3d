// QA helper: presses Play, checks the narrator clock / subtitles / pause free-look / quality modes.
import { chromium } from 'playwright'; import path from 'path';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); }); page.on('pageerror', (e) => errs.push('PAGEERROR: ' + String(e.stack || e).slice(0, 600)));
await page.goto('file://' + path.resolve('dist/index.html')); await page.waitForSelector('.poster__play', { timeout: 120000 });
await page.click('.poster__play'); await page.waitForTimeout(3000);
await page.evaluate(() => window.__film.seek(20)); await page.waitForTimeout(5000);
const st = await page.evaluate(() => { const f = window.__film; return { t: +f.t.toFixed(2), audio: +f.audio.narr.currentTime.toFixed(2), paused: f.audio.narr.paused, dur: +f.audio.narr.duration.toFixed(2), ctx: f.audio.ctx && f.audio.ctx.state, sub: document.querySelector('.subtitle').textContent, playing: f.playing }; });
console.log('PLAY', JSON.stringify(st));
await page.keyboard.press('Space'); await page.waitForTimeout(500);
const box = await page.locator('canvas').boundingBox(); const before = await page.evaluate(() => window.__film.cam.camera.position.toArray().map((v) => +v.toFixed(2)));
await page.mouse.move(box.x + 400, box.y + 250); await page.mouse.down(); await page.mouse.move(box.x + 520, box.y + 260, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(400);
const after = await page.evaluate(() => ({ pos: window.__film.cam.camera.position.toArray().map((v) => +v.toFixed(2)), hint: !!document.querySelector('.hint'), playing: window.__film.playing }));
console.log('PAUSE orbit', JSON.stringify(before), '->', JSON.stringify(after));
await page.keyboard.press('Space'); await page.waitForTimeout(1500);
console.log('RESUME', JSON.stringify(await page.evaluate(() => ({ t: +window.__film.t.toFixed(2), playing: window.__film.playing }))));
for (const q of ['high', 'low']) { await page.evaluate((q) => { window.__film.pause(); window.__film.setQuality(q); window.__film.seek(q === 'high' ? 30 : 95); }, q); await page.waitForTimeout(2500); await page.screenshot({ path: 'work/q_' + q + '.png' }); }
console.log([...new Set(errs)].slice(0, 10).join('\n') || 'no console errors');
await browser.close();
