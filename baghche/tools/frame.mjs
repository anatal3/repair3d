import { chromium } from 'playwright'; import path from 'path';
const times = process.argv.slice(2).map(Number);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 300)));
await p.goto('file://' + path.resolve('dist/index.html'));
await p.waitForSelector('.poster__play', { timeout: 180000 });
await p.evaluate(() => { document.querySelector('.poster').style.display = 'none'; window.__film.renderer.info.autoReset = false; });
for (const t of times) {
  await p.evaluate(async (t) => { const f = window.__film; f.renderer.info.reset(); f.seek(t); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))); }, t);
  await p.screenshot({ path: `work/frames/t${t}.png` });
  const info = await p.evaluate(() => { const f = window.__film; return { scene: f.tl.sceneIndex(f.t) + 1, calls: f.renderer.info.render.calls, tris: f.renderer.info.render.triangles }; });
  console.log(t, JSON.stringify(info));
}
console.log(errs.join('\n') || 'no errors'); await b.close();
