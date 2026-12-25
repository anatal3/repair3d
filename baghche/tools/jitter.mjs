import { chromium } from 'playwright'; import path from 'path';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } }); await p.goto('file://' + path.resolve('dist/index.html')); await p.waitForSelector('.poster__play', { timeout: 120000 });
const r = await p.evaluate(async () => {
  const f = window.__film; const raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const heads = () => { const out = []; f.scenes.insts[f.scenes.active].g.traverse((o) => { if (o.isBone && o.name === 'head') out.push(o.getWorldQuaternion(new o.quaternion.constructor()).toArray()); }); return out; };
  const res = {};
  for (const T of [24, 110, 385, 485]) {
    f.seek(T); await raf(); const a = heads(); f.seek(T + 30); await raf(); f.seek(T); await raf(); const b2 = heads();
    let maxRepeat = 0; a.forEach((q, i) => q.forEach((v, k) => (maxRepeat = Math.max(maxRepeat, Math.abs(v - b2[i][k])))));
    // smoothness: angular step between consecutive 1/30 s frames
    let maxStep = 0; let prev = null;
    for (let k = 0; k < 30; k++) { f.seek(T + k / 30); await raf(); const h = heads(); if (prev) h.forEach((q, i) => { const d = Math.abs(q[0]*prev[i][0]+q[1]*prev[i][1]+q[2]*prev[i][2]+q[3]*prev[i][3]); maxStep = Math.max(maxStep, 2 * Math.acos(Math.min(1, d)) * 180 / Math.PI); }); prev = h; }
    res[T] = { heads: a.length, repeatErr: +maxRepeat.toExponential(2), maxDegPerFrame: +maxStep.toFixed(2) };
  }
  return res;
});
console.log(JSON.stringify(r)); await b.close();
