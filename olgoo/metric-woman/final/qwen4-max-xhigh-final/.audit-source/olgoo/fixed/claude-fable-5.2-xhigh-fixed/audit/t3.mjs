// جای دوخت: فاصلهٔ خط برش از خط دوخت روی هر لبه (سنجش مستقل با نمونه‌برداری)
import { measure, poly, plen } from "./t2.mjs";
const L = await import(process.env.LIB ?? "./lib-new-v2.mjs");
const dseg = (p, a, b) => { const vx = b.x - a.x, vy = b.y - a.y, l = vx * vx + vy * vy; const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / l)) : 0; return Math.hypot(p.x - a.x - vx * t, p.y - a.y - vy * t); };
const dpoly = (p, pts) => { let m = Infinity; for (let i = 1; i < pts.length; i++) m = Math.min(m, dseg(p, pts[i - 1], pts[i])); return m; };
// آیا مسیر بسته خودش را قطع می‌کند؟
const selfX = (segs) => { const pts = poly(segs, 40); const S = []; for (let i = 1; i < pts.length; i++) if (Math.hypot(pts[i].x - pts[i-1].x, pts[i].y - pts[i-1].y) > 1e-9) S.push([pts[i - 1], pts[i]]); let c = 0; const ccw = (a, b, q) => (b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x);
  for (let i = 0; i < S.length; i++) for (let j = i + 3; j < S.length; j++) { if (i === 0 && j >= S.length - 3) continue; const [a, b] = S[i], [p, q] = S[j]; if (ccw(a, b, p) * ccw(a, b, q) < -1e-12 && ccw(p, q, a) * ccw(p, q, b) < -1e-12) c++; } return c; };
export function seamCheck(o) {
  const { D } = measure(o); const seam = D.S.seam; const out = [];
  for (const piece of ["back", "front", "sleeve"]) {
    const edges = D.edges[piece]; const res = L.seam.seamPath(edges, seam); const cut = poly(res.path, 60);
    // بسته بودن مسیر برش
    let gap = 0; res.path.forEach((s, i) => { const nx = res.path[(i + 1) % res.path.length]; gap = Math.max(gap, Math.hypot(s.b.x - nx.a.x, s.b.y - nx.a.y)); });
    const row = { piece, gap: +gap.toFixed(5), tight: res.tight, selfX: selfX(res.path), edges: [] };
    edges.forEach((e, ei) => {
      const want = e.kind === "neck" || e.kind === "armhole" ? seam.curve : e.kind === "fold" ? 0 : e.kind === "hem" ? seam.hem : seam.main;
      const pts = poly(e.segs, 300); const total = plen(pts); let acc = 0, mn = Infinity, mx = -Infinity;
      for (let i = 1; i < pts.length; i++) { acc += Math.hypot(pts[i].x - pts[i-1].x, pts[i].y - pts[i-1].y); if (acc < Math.min(4, total * 0.3) || acc > total - Math.min(4, total * 0.3)) continue; const dd = dpoly(pts[i], cut); mn = Math.min(mn, dd); mx = Math.max(mx, dd); }
      row.edges.push(`${e.kind}#${ei} want ${want} got ${mn.toFixed(3)}..${mx.toFixed(3)}${Math.abs(mn - want) > 0.02 || Math.abs(mx - want) > 0.02 ? "  <<<" : ""}`);
    });
    const ys = cut.map((p) => p.y); row.cutBottom = +Math.max(...ys).toFixed(3); row.hemY = piece === "sleeve" ? D.s.len : D.cutY;
    out.push(row);
  }
  return out;
}
if (process.argv[1]?.endsWith("t3.mjs")) {
  const cases = { "seam default(shirt 73)": { S: { seam: { on: true } } }, "cut=waist": { S: { cut: "waist", seam: { on: true } } }, "cut=hip": { S: { cut: "hip", seam: { on: true } } }, "shirt=56": { M: { shirt: 56 }, S: { seam: { on: true } } }, "cb+fit": { S: { cbSeam: true, fitArm: true, seam: { on: true } } }, "1/0.6/2": { S: { seam: { on: true, main: 1, curve: 0.6, hem: 2 } } }, "hem0": { S: { seam: { on: true, hem: 0 } } } };
  for (const [n, c] of Object.entries(cases)) { console.log("==", n); for (const r of seamCheck(c)) console.log(" ", r.piece, "gap", r.gap, "tight", r.tight, "selfX", r.selfX, "bottom", r.cutBottom, "hemY", r.hemY, "\n     " + r.edges.join("\n     ")); }
}
