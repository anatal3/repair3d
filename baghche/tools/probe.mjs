import { chromium } from 'playwright'; import path from 'path';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
const errs = []; p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 200))); p.on('pageerror', e => errs.push(String(e).slice(0, 300)));
await p.goto('file://' + path.resolve('dist/index.html')); await p.waitForSelector('.poster__play', { timeout: 120000 });
const out = await p.evaluate(async () => {
  const f = window.__film; const raf = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const res = [];
  for (const T of [24, 110, 320, 410, 504]) {
    f.seek(T); await raf();
    const inst = f.scenes.insts[f.scenes.active];
    let skinned = 0, garment = null, nan = 0, heads = 0, headVerts = 0, small = 0, big = 0;
    inst.g.traverse(o => {
      if (o.isSkinnedMesh) {
        skinned++; const g = o.geometry; const pos = g.attributes.position;
        let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
        for (let i = 0; i < pos.count; i += 13) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
          if (!isFinite(x) || Math.abs(x) > 60) nan++;
          mn[0] = Math.min(mn[0], x); mn[1] = Math.min(mn[1], y); mn[2] = Math.min(mn[2], z);
          mx[0] = Math.max(mx[0], x); mx[1] = Math.max(mx[1], y); mx[2] = Math.max(mx[2], z); }
        const r = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
        if (g.userData.garment && !garment) garment = { verts: pos.count, size: r.map(v => Math.round(v * 100) / 100), y: [Math.round(mn[1] * 100) / 100, Math.round(mx[1] * 100) / 100] };
        if (r[0] > 1.2 || r[1] > 2.4) big++;
        if (r[1] < 0.01) small++;
      }
      if (o.isMesh && !o.isSkinnedMesh && o.geometry.attributes.color && o.parent && o.parent.type === 'Group') { heads++; headVerts += o.geometry.attributes.position.count; }
    });
    res.push({ T, skinned, garment, nan, heads, headVerts, big });
  }
  return res;
});
console.log(JSON.stringify(out, null, 1)); console.log(errs.slice(0, 5).join('\n') || 'no errors'); await b.close();
