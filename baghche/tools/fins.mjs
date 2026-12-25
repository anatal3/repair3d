import { chromium } from 'playwright'; import path from 'path';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 480, height: 270 } }); const errs = [];
p.on('pageerror', e => errs.push(String(e).slice(0, 300)));
await p.goto('file://' + path.resolve('dist/index.html')); await p.waitForSelector('.poster__play', { timeout: 180000 });
const out = await p.evaluate(async () => {
  const f = window.__film; const raf = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  f.seek(504); await raf();
  const inst = f.scenes.insts[13];
  const meshes = []; inst.g.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
  const g = meshes.find(m => m.geometry.userData && m.geometry.userData.garment);
  const rootOf = (o) => { let r = o; while (r.parent && r.parent !== inst.g) r = r.parent; return r; };
  const root = rootOf(g); const bd = meshes.find(m => m.material && m.material.map && rootOf(m) === root);
  const posed = (m) => { const pos = m.geometry.attributes.position; const v = m.skeleton.bones[0].position.clone(); const w = v.clone(); m.updateWorldMatrix(true, false); const arr = [];
    for (let i = 0; i < pos.count; i++) { v.set(pos.getX(i), pos.getY(i), pos.getZ(i)); m.applyBoneTransform(i, v); w.copy(v); m.localToWorld(w); arr.push([w.x, w.y, w.z]); }
    return arr; };
  const A = posed(bd), B = posed(g);
  // grid over body posed points
  const CELL = 0.06, grid = new Map(); const key = (x, y, z) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)},${Math.floor(z / CELL)}`;
  A.forEach((pt, i) => { const k = key(pt[0], pt[1], pt[2]); const a = grid.get(k); if (a) a.push(i); else grid.set(k, [i]); });
  const bad = [];
  const gp = g.geometry.attributes.position, si = g.geometry.attributes.skinIndex, rg = g.geometry.attributes.aRegion;
  const boneNames = g.skeleton.bones.map(b => b.name);
  for (let i = 0; i < B.length; i++) {
    const pt = B[i]; let bd2 = 1e9;
    outer: for (let r = 0; r <= 4; r++) {
      for (let ix = -r; ix <= r; ix++) for (let iy = -r; iy <= r; iy++) for (let iz = -r; iz <= r; iz++) {
        if (r > 0 && Math.max(Math.abs(ix), Math.abs(iy), Math.abs(iz)) !== r) continue;
        const cell = grid.get(`${Math.floor(pt[0] / CELL) + ix},${Math.floor(pt[1] / CELL) + iy},${Math.floor(pt[2] / CELL) + iz}`); if (!cell) continue;
        for (const vi of cell) { const dx = A[vi][0] - pt[0], dy = A[vi][1] - pt[1], dz = A[vi][2] - pt[2]; const d = dx * dx + dy * dy + dz * dz; if (d < bd2) bd2 = d; }
      }
      if (bd2 < (r * CELL) ** 2) break outer;
    }
    if (Math.sqrt(bd2) > 0.16) bad.push({ bind: [gp.getX(i).toFixed(2), gp.getY(i).toFixed(2), gp.getZ(i).toFixed(2)], region: rg ? Math.round(rg.getX(i)) : -1, bone: boneNames[si.getComponent(i, 0)], dist: +Math.sqrt(bd2).toFixed(2) });
  }
  return { total: B.length, badCount: bad.length, sample: bad.slice(0, 14) };
});
console.log(JSON.stringify(out, null, 1)); console.log(errs.join('\n') || 'no errors'); await b.close();
