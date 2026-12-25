/**
 * Measures body motion over the film: pops (joint jumps), foot sliding, feet off the ground, frozen bodies.
 * Usage: node scripts/motion-probe.mjs [scene ...]   (needs puppeteer in $TOOLS/node_modules)
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(path.join(process.env.TOOLS ?? '/tmp/qa', 'x.js'));
const puppeteer = require('puppeteer');
const tl = JSON.parse(fs.readFileSync('src/film/timeline.json'));
const want = process.argv.slice(2).map(Number);
const browser = await puppeteer.launch({ headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
await page.setViewport({ width: 160, height: 90 });
page.on('pageerror', (e) => console.log('PAGEERR', e.message.slice(0, 300)));
await page.goto('file://' + path.resolve('dist/index.html') + '#qa');
await page.waitForFunction(() => window.__film?.ready, { timeout: 240000, polling: 300 });
for (const sc of tl.scenes) {
  if (want.length && !want.includes(sc.id)) continue;
  const r = await page.evaluate((sc) => {
    const e = window.__film;
    e.composer.render = () => {};
    const V = e.camera.position.constructor, Q = e.camera.quaternion.constructor;
    const FPS = 30, st = new Map();
    const joints = ['pelvis', 'spine_02', 'neck_01', 'Head', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r'];
    const pops = []; let slideSum = 0, slideN = 0, slideMax = [0, ''], move = [], gap = [];
    for (let t = sc.start + 0.02; t < sc.start + sc.duration - 0.02; t += 1 / FPS) {
      e.time = t; e.render(0);
      window.__actors.forEach((a, i) => {
        if (!a.root.visible || !a.root.parent?.visible) return;
        let s = st.get(a);
        if (!s) st.set(a, (s = { i, q: null, f: null, tot: 0, n: 0 }));
        const q = joints.map((j) => a.bones[j].getWorldQuaternion(new Q()));
        const f = ['ball_l', 'ball_r'].map((j) => a.bones[j].getWorldPosition(new V()));
        if (s.q) {
          q.forEach((x, k) => { const d = 2 * Math.acos(Math.min(1, Math.abs(x.dot(s.q[k])))) * 57.3; s.tot += d; s.n++; if (d > (a.walking > 0.3 ? 24 : 9)) pops.push([+(t - sc.start).toFixed(2), i, joints[k], +d.toFixed(0)]); });
          const hgt = f.map((p) => p.y - (a.ground ? a.ground(p.x, p.z) : 0));
          const low = hgt[0] < hgt[1] ? 0 : 1;
          const v = Math.hypot(f[low].x - s.f[low].x, f[low].z - s.f[low].z) * FPS;
          slideSum += v; slideN++; if (v > slideMax[0]) slideMax = [+v.toFixed(2), i + '@' + (t - sc.start).toFixed(2)];
          gap.push(Math.min(...hgt));
        }
        s.q = q; s.f = f;
      });
    }
    const still = [...st.values()].filter((s) => s.tot / Math.max(1, s.n) < 0.012).length;
    const events = {}; for (const [t, i, j, d] of pops) { const k = i + '@' + t.toFixed(1); events[k] = Math.max(events[k] ?? 0, d); }
    gap.sort((a, b) => a - b);
    return { actors: st.size, popEvents: Object.keys(events).length, worst: Object.entries(events).sort((a, b) => b[1] - a[1]).slice(0, 5).map((x) => x.join(':') + 'deg').join(' '), slideAvg: +(slideSum / Math.max(1, slideN)).toFixed(3), slideMax: slideMax.join(' '), frozen: still, footGap: gap.length ? [gap[Math.floor(gap.length * 0.05)], gap[Math.floor(gap.length * 0.95)]].map((x) => x.toFixed(3)).join('..') : '-' };
  }, sc);
  console.log(`S${String(sc.id).padStart(2)} actors ${r.actors} | pops ${r.popEvents} [${r.worst}] | slide avg ${r.slideAvg} max ${r.slideMax} m/s | frozen ${r.frozen} | ball height 5-95% ${r.footGap}`);
}
await browser.close();
