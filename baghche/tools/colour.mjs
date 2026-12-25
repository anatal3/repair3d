import { chromium } from 'playwright'; import path from 'path'; import sharp from 'sharp';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } }); const errs = [];
p.on('pageerror', e => errs.push(String(e).slice(0, 300)));
await p.goto('file://' + path.resolve('dist/index.html')); await p.waitForSelector('.poster__play', { timeout: 120000 });
const tests = [ [24, 0x2f6b62], [110, 0x6b4a3a], [320, 0x24504c], [410, 0x24504c], [504, 0x3f6a8a] ];
for (const [T, robe] of tests) {
  const s = await p.evaluate(async ([T]) => {
    const f = window.__film; f.seek(T); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const inst = f.scenes.insts[f.scenes.active];
    const meshes = []; inst.g.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
    const g = meshes.find(m => m.geometry.userData && m.geometry.userData.garment);
    const rootOf = (o) => { let r = o; while (r.parent && r.parent !== inst.g) r = r.parent; return r; };
    const root = rootOf(g); let bone = null; root.traverse(o => { if (o.isBone && o.name === 'spine_02') bone = o; });
    if (!bone) return null;
    bone.updateWorldMatrix(true, false); const v = bone.getWorldPosition(new (Object.getPrototypeOf(bone.position).constructor)());
    const cam = f.cam.camera; v.project(cam);
    return { x: Math.round((v.x * 0.5 + 0.5) * 640), y: Math.round((-v.y * 0.5 + 0.5) * 360), z: +v.z.toFixed(3), inView: Math.abs(v.x) < 1 && Math.abs(v.y) < 1 };
  }, [T]);
  if (!s || !s.inView) { console.log(T, 'offscreen', JSON.stringify(s)); continue; }
  const buf = await p.screenshot();
  const W = 26, H = 56; const left = Math.max(0, s.x - W / 2), top = Math.max(0, s.y - H / 2);
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => { const i = (y * info.width + x) * 4; return [data[i], data[i + 1], data[i + 2]]; };
  const rc = new THREEc(robe); const skin = [220, 170, 130];
  let n = 0, robeN = 0, skinN = 0, dark = 0; const sum = [0, 0, 0];
  for (let y = top; y < top + H; y++) for (let x = left; x < left + W; x++) {
    if (x >= info.width || y >= info.height) continue; const c = px(x, y); n++; sum[0] += c[0]; sum[1] += c[1]; sum[2] += c[2];
    const dr = Math.hypot(c[0] - rc[0], c[1] - rc[1], c[2] - rc[2]);
    if (dr < 60) robeN++; const ds = Math.hypot(c[0] - skin[0], c[1] - skin[1], c[2] - skin[2]);
    if (ds < 45) skinN++; if (c[0] + c[1] + c[2] < 180) dark++;
  }
  console.log(T, 'screen', s.x, s.y, 'avg', sum.map(v => Math.round(v / n)), 'robe%', (100 * robeN / n).toFixed(0), 'skin%', (100 * skinN / n).toFixed(0), 'dark%', (100 * dark / n).toFixed(0));
}
function THREEc(hex) { const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
  // srgb->linear->display approx: renderer output is tone-mapped; compare loosely
  return [r, g, b]; }
console.log(errs.join('\n') || 'no errors'); await b.close();
