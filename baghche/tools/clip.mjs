import { chromium } from 'playwright'; import path from 'path';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 480, height: 270 } }); const errs = [];
p.on('pageerror', e => errs.push(String(e).slice(0, 200)));
await p.goto('file://' + path.resolve('dist/index.html')); await p.waitForSelector('.poster__play', { timeout: 120000 });
const times = []; for (let t = 2; t < 652; t += 3.5) times.push(+t.toFixed(1));
const out = await p.evaluate(async (times) => {
  const f = window.__film; const raf = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const bad = [];
  for (const T of times) {
    f.seek(T); await raf();
    const inst = f.scenes.insts[f.scenes.active]; const cam = f.cam.camera;
    cam.updateMatrixWorld(true); const cp = cam.position;
    let min = 1e9;
    inst.g.traverse(o => {
      if (!o.isSkinnedMesh) return;
      const pos = o.geometry.attributes.position; const v = o.skeleton.bones[0].position.clone();
      o.updateWorldMatrix(true, false);
      for (let i = 0; i < pos.count; i += 7) {
        v.set(pos.getX(i), pos.getY(i), pos.getZ(i)); o.applyBoneTransform(i, v); o.localToWorld(v);
        const d = (v.x - cp.x) ** 2 + (v.y - cp.y) ** 2 + (v.z - cp.z) ** 2;
        if (d < min) min = d;
      }
    });
    if (Math.sqrt(min) < 0.36) { const sc = f.tl.scenes[f.tl.sceneIndex(T)]; bad.push([T, sc.id, +(Math.sqrt(min)).toFixed(2), [ +cp.x.toFixed(1), +cp.y.toFixed(1), +cp.z.toFixed(1) ]]); }
  }
  return bad;
}, times);
console.log(JSON.stringify(out)); console.log(errs.join('\n') || 'no errors'); await b.close();
