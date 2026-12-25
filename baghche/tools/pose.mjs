import { chromium } from 'playwright'; import path from 'path';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 480, height: 270 } }); const errs = [];
p.on('pageerror', e => errs.push(String(e).slice(0, 300)));
await p.goto('file://' + path.resolve('dist/index.html')); await p.waitForSelector('.poster__play', { timeout: 120000 });
const out = await p.evaluate(async () => {
  const f = window.__film; const raf = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const res = [];
  const posed = (m) => { // returns world-space bbox + sample of posed points
    const pos = m.geometry.attributes.position; const proto = m.skeleton.bones[0].position; const v = proto.clone(); const w = proto.clone();
    m.updateWorldMatrix(true, false);
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; let ok = 0, bad = 0;
    for (let i = 0; i < pos.count; i++) {
      v.x = pos.getX(i); v.y = pos.getY(i); v.z = pos.getZ(i);
      if (typeof m.applyBoneTransform === 'function') { m.applyBoneTransform(i, v); ok++; } else bad++;
      w.copy(v); m.localToWorld(w);
      mn[0] = Math.min(mn[0], w.x); mn[1] = Math.min(mn[1], w.y); mn[2] = Math.min(mn[2], w.z);
      mx[0] = Math.max(mx[0], w.x); mx[1] = Math.max(mx[1], w.y); mx[2] = Math.max(mx[2], w.z);
    }
    return { mn: mn.map(v => +v.toFixed(2)), mx: mx.map(v => +v.toFixed(2)), ok, bad };
  };
  for (const T of [110, 320, 410, 470]) {
    f.seek(T); await raf();
    const inst = f.scenes.insts[f.scenes.active];
    const meshes = []; inst.g.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
    const g = meshes.find(m => m.geometry.userData && m.geometry.userData.garment);
    const rootOf = (o) => { let r = o; while (r.parent && r.parent !== inst.g) r = r.parent; return r; };
    const root = rootOf(g); const bd = meshes.find(m => m.material && m.material.map && rootOf(m) === root);
    res.push({ T, body: posed(bd), garment: posed(g), abt: typeof g.applyBoneTransform });
  }
  return res;
});
console.log(JSON.stringify(out, null, 1)); console.log(errs.join('\n') || 'no errors'); await b.close();
