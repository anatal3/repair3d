import { chromium } from 'playwright'; import path from 'path';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 320, height: 180 } }); const errs = [];
p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
await p.goto('file://' + path.resolve('dist/index.html')); await p.waitForSelector('.poster__play', { timeout: 120000 });
const r = await p.evaluate(([T0, N]) => {
  const f = window.__film; f.pause();
  const heads = () => { const out = []; f.scenes.insts[f.scenes.active].g.traverse(o => { if (o.isBone && o.name === 'head') out.push(o.getWorldQuaternion(new o.quaternion.constructor())); }); return out; };
  let prev = null, maxStep = 0, events = [];
  for (let k = 0; k < N; k++) {
    const t = T0 + k / (30 * (window.__DT || 1)); f.scenes.apply(t);
    const h = heads();
    if (prev) h.forEach((q, i) => { const d = Math.abs(q.x * prev[i].x + q.y * prev[i].y + q.z * prev[i].z + q.w * prev[i].w); const deg = 2 * Math.acos(Math.min(1, d)) * 180 / Math.PI; if (deg > maxStep) maxStep = deg; if (deg > 3) events.push([+(t).toFixed(3), i, +deg.toFixed(1)]); });
    prev = h;
  }
  return { maxStep: +maxStep.toFixed(2), events: events.slice(0, 8), nEvents: events.length };
}, [+process.argv[2], +process.argv[3]]);
console.log(JSON.stringify(r)); console.log(errs.join('\n') || 'no errors'); await b.close();
