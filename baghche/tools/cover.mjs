import { chromium } from 'playwright'; import path from 'path';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 480, height: 270 } }); const errs = [];
p.on('pageerror', e => errs.push(String(e).slice(0, 300)));
await p.goto('file://' + path.resolve('dist/index.html')); await p.waitForSelector('.poster__play', { timeout: 120000 });
const out = await p.evaluate(async () => {
  const f = window.__film; const raf = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const res = [];
  const bands = (m, axis) => { // posed radius per 0.1 band around the vertical axis through `axis`
    const pos = m.geometry.attributes.position; const proto = m.skeleton.bones[0].position;
    const v = proto.clone(); const w = proto.clone(); m.updateWorldMatrix(true, false); const out2 = {};
    for (let i = 0; i < pos.count; i++) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i)); m.applyBoneTransform(i, v); w.copy(v); m.localToWorld(w);
      const r = Math.hypot(w.x - axis.x, w.z - axis.z); const k = Math.round(w.y * 10) / 10;
      if (!out2[k] || r > out2[k]) out2[k] = r;
    }
    return out2;
  };
  for (const T of [24, 110, 320, 410, 470, 504]) {
    f.seek(T); await raf();
    const inst = f.scenes.insts[f.scenes.active];
    const meshes = []; inst.g.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
    const g = meshes.find(m => m.geometry.userData && m.geometry.userData.garment);
    const rootOf = (o) => { let r = o; while (r.parent && r.parent !== inst.g) r = r.parent; return r; };
    const root = rootOf(g); const bd = meshes.find(m => m.material && m.material.map && rootOf(m) === root);
    let pelvis = null, headBone = null; root.traverse(o => { if (o.isBone && o.name === 'pelvis') pelvis = o; if (o.isBone && o.name === 'head') headBone = o; });
    pelvis.updateWorldMatrix(true, false); const pw = pelvis.getWorldPosition(pelvis.position.clone());
    const A = bands(bd, pw), B = bands(g, pw);
    let worst = 1, rows = [];
    for (const k of Object.keys(A).map(Number).sort((a, b) => a - b)) {
      if (k < 0.75 || k > 1.5) continue; const d = (B[k] ?? 0) - A[k]; if (d < worst) worst = d;
      if (Math.abs(k * 10 % 3) < 0.02) rows.push(k.toFixed(1) + ' ' + A[k].toFixed(2) + '/' + (B[k] ?? -1).toFixed(2));
    }
    // head: world bbox of the merged head mesh vs head bone position
    headBone.updateWorldMatrix(true, false); const hw = headBone.getWorldPosition(headBone.position.clone());
    let hb = null; let best = 0; root.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && o.geometry.attributes.color && o.geometry.attributes.position.count > best) { let r = o, under = false; while (r) { if (r === headBone) { under = true; break; } r = r.parent; } if (under) { best = o.geometry.attributes.position.count; hb = o; } } });
    let box = null; if (hb) { box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; const pos2 = hb.geometry.attributes.position; const v2 = hb.geometry.attributes.position; hb.updateWorldMatrix(true, false); const tmp = headBone.position.clone(); for (let i = 0; i < pos2.count; i++) { tmp.set(pos2.getX(i), pos2.getY(i), pos2.getZ(i)); hb.localToWorld(tmp); box[0] = Math.min(box[0], tmp.x); box[1] = Math.min(box[1], tmp.y); box[2] = Math.min(box[2], tmp.z); box[3] = Math.max(box[3], tmp.x); box[4] = Math.max(box[4], tmp.y); box[5] = Math.max(box[5], tmp.z); } box = box.map(v => +v.toFixed(2)); }
    res.push({ T, worstCover: +worst.toFixed(3), rows, head: { bone: [hw.x, hw.y, hw.z].map(v => +v.toFixed(2)), box } });
  }
  return res;
});
console.log(JSON.stringify(out, null, 1).slice(0, 2200)); console.log(errs.join('\n') || 'no errors'); await b.close();
