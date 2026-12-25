import { chromium } from 'playwright'; import path from 'path';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 240, height: 135 } }); const errs = [];
p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
await p.goto('file://' + path.resolve('dist/index.html')); await p.waitForSelector('.poster__play', { timeout: 120000 });
for (const [T, dt] of [[385.4, 8], [385.4, 1], [485.3, 8], [520.4, 8]]) {
  const r = await p.evaluate(([T, dt, N]) => {
    const f = window.__film; f.pause();
    const heads = () => { const o = []; f.scenes.insts[f.scenes.active].g.traverse(x => { if (x.isBone && x.name === 'head') o.push(x.getWorldQuaternion(new x.quaternion.constructor())); }); return o; };
    let prev = null, max = 0, at = 0;
    for (let k = 0; k < N; k++) { const t = T + k / (30 * dt); f.scenes.apply(t); const h = heads();
      if (prev) h.forEach((q, i) => { const d = Math.abs(q.x * prev[i].x + q.y * prev[i].y + q.z * prev[i].z + q.w * prev[i].w); const deg = 2 * Math.acos(Math.min(1, d)) * 180 / Math.PI; if (deg > max) { max = deg; at = +t.toFixed(4); } }); prev = h; }
    return { dt, max: +max.toFixed(2), at, perSec: +(max * 30 * dt).toFixed(0) };
  }, [T, dt, 60]);
  console.log('T', T, JSON.stringify(r));
}
console.log(errs.join('\n') || 'no errors'); await b.close();
