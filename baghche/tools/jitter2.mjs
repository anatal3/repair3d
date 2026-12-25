import { chromium } from 'playwright'; import path from 'path';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 320, height: 180 } }); await p.goto('file://' + path.resolve('dist/index.html')); await p.waitForSelector('.poster__play', { timeout: 120000 });
const T0 = +process.argv[2], N = +process.argv[3] || 60;
const r = await p.evaluate(async ([T0, N]) => {
  const f = window.__film; const out = [];
  const heads = () => { const o2 = []; f.scenes.insts[f.scenes.active].g.traverse((o) => { if (o.isBone && o.name === 'head') o2.push([o.getWorldQuaternion(new o.quaternion.constructor()).toArray(), o.parent.parent.parent.parent.parent.parent.parent.position]); }); return o2; };
  let prev = null;
  for (let k = 0; k < N; k++) { const t = T0 + k / 30; f.scenes.apply(t); const h = heads(); if (prev) h.forEach((e, i) => { const q = e[0], pq = prev[i][0]; const d = Math.abs(q[0]*pq[0]+q[1]*pq[1]+q[2]*pq[2]+q[3]*pq[3]); const deg = 2 * Math.acos(Math.min(1, d)) * 180 / Math.PI; if (deg > 3) out.push({ t: +t.toFixed(3), i, deg: +deg.toFixed(1) }); }); prev = h; }
  return out.slice(0, 20);
}, [T0, N]);
console.log(JSON.stringify(r)); await b.close();
