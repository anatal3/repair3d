// وصلهٔ پیشنهادی (اعمال‌نشده) برای زائدهٔ خط برش: مقایسهٔ مسیر برش قبل و بعد
import { measure, poly, plen } from "./t2.mjs";
const A = await import("./lib-final.mjs"); const B = await import("./lib-scratch.mjs"); const F = A.fields;
let seed = 5; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const area = (pts) => { let s = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; s += p.x * q.y - q.x * p.y; } return Math.abs(s) / 2; };
let n = 0, same = 0, changed = 0, spurBefore = 0, spurAfter = 0, maxArea = 0, maxLenDrop = 0, open = 0, grew = 0;
for (let i = 0; i < 600; i++) {
  const M = {}; for (const f of F.M_FIELDS) { if (f.key === "hb") { M.hb = null; continue; } M[f.key] = Math.min(f.max, Math.max(f.min, F.DEFAULT_M[f.key] * (0.9 + 0.2 * rnd()))); }
  if (i % 2 === 0) M.shirt = M.bl + 2 + rnd() * (M.wh - 2);
  const S = { fitArm: i % 2 === 0, cbSeam: i % 3 !== 0, cbMax: 2, cut: ["shirt", "dress", "hip", "waist"][i % 4], seam: { on: true, main: [1, 1.5, 2][i % 3], curve: [0.6, 1][i % 2], hem: [0, 2, 3, 4][(i >> 2) % 4] } };
  const { D } = measure({ M, E: {}, S });
  for (const piece of ["back", "front", "sleeve"]) {
    const pa = A.seam.seamPath(D.edges[piece], S.seam).path, pb = B.seam.seamPath(D.edges[piece], S.seam).path; n++;
    const hemY = (piece === "sleeve" ? D.s.len : D.cutY) + S.seam.hem; const ya = Math.max(...pa.map((s) => Math.max(s.a.y, s.b.y))), yb = Math.max(...pb.map((s) => Math.max(s.a.y, s.b.y)));
    if (ya - hemY > 0.01) spurBefore++; if (yb - hemY > 0.01) spurAfter++;
    if (JSON.stringify(pa) === JSON.stringify(pb)) { same++; continue; } changed++;
    const qa = poly(pa, 30), qb = poly(pb, 30); maxArea = Math.max(maxArea, Math.abs(area(qa) - area(qb))); const dl = plen(qa) - plen(qb); maxLenDrop = Math.max(maxLenDrop, dl); if (dl < -1e-9) grew++;
    pb.forEach((s, j) => { const nx = pb[(j + 1) % pb.length]; if (Math.hypot(s.b.x - nx.a.x, s.b.y - nx.a.y) > 1e-7) open++; });
  }
}
console.log(JSON.stringify({ pieces: n, identicalPath: same, changedPath: changed, spurBefore, spurAfter, maxAreaChange_cm2: +maxArea.toExponential(2), maxWhiskerRemoved_cm: +(maxLenDrop / 2).toFixed(3), pathGotLonger: grew, openAfter: open }));
