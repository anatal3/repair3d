import { chromium } from 'playwright'; import path from 'path';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 320, height: 180 } }); const errs = [];
p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
await p.goto('file://' + path.resolve('dist/index.html')); await p.waitForSelector('.poster__play', { timeout: 120000 });
for (const T of [24, 110, 320, 385, 500]) {
  const r = await p.evaluate(async (T) => {
    const f = window.__film; f.restart(); f.seek(T); f.play();
    const heads = () => { const o = []; f.scenes.insts[f.scenes.active].g.traverse(x => { if (x.isBone && x.name === 'head') o.push(x.getWorldQuaternion(new x.quaternion.constructor())); }); return o; };
    let prev = null, max = 0, n = 0, frames = 0;
    const t0 = performance.now();
    while (performance.now() - t0 < 4000) { await new Promise(r2 => requestAnimationFrame(r2)); const h = heads(); frames++;
      if (prev && h.length === prev.length) h.forEach((q, i) => { const d = Math.abs(q.x * prev[i].x + q.y * prev[i].y + q.z * prev[i].z + q.w * prev[i].w); const deg = 2 * Math.acos(Math.min(1, d)) * 180 / Math.PI; if (deg > max) { max = deg; n++; } }); prev = h; }
    f.pause();
    return { fps: +(frames / 4).toFixed(0), maxDegPerFrame: +max.toFixed(2), over3deg: n };
  }, T);
  console.log('T', T, JSON.stringify(r));
}
console.log(errs.join('\n') || 'no errors'); await b.close();
