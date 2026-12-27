// اندازه‌گیری مستقل هندسهٔ الگو (طول‌ها با انتگرال‌گیر خودم، نه arcLen برنامه)
const L = await import(process.env.LIB ?? "./lib-new-v2.mjs");
const { buildDraft } = L.draft;
const F = L.fields;
const P = (s, t) => { if (s.k === "L") return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t }; const u = 1 - t; return { x: u*u*u*s.a.x + 3*u*u*t*s.c1.x + 3*u*t*t*s.c2.x + t*t*t*s.b.x, y: u*u*u*s.a.y + 3*u*u*t*s.c1.y + 3*u*t*t*s.c2.y + t*t*t*s.b.y }; };
export const poly = (segs, n = 4000) => { const o = []; for (const s of segs) for (let i = 0; i <= n; i++) o.push(P(s, i / n)); return o; };
export const plen = (pts) => { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i].x - pts[i-1].x, pts[i].y - pts[i-1].y); return l; };
const len = (segs) => plen(poly(segs));
const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// فاصلهٔ کمانی نقطه روی مسیر از ابتدای مسیر
const along = (segs, p) => { const pts = poly(segs, 2000); let best = Infinity, bi = 0; pts.forEach((q, i) => { const e = d(q, p); if (e < best) { best = e; bi = i; } }); return { s: plen(pts.slice(0, bi + 1)), off: best }; };
const xAt = (segs, y) => { const pts = poly(segs, 4000); for (let i = 1; i < pts.length; i++) { const a = pts[i-1], b = pts[i]; if ((a.y - y) * (b.y - y) <= 0 && a.y !== b.y) return a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y); } return null; };
export function measure(o = {}) {
  const M = { ...F.DEFAULT_M, ...(o.M ?? {}) }, E = { ...F.DEFAULT_E, ...(o.E ?? {}) }, S = { ...F.DEFAULT_S, ...(o.S ?? {}), seam: { ...F.DEFAULT_S.seam, ...(o.S?.seam ?? {}) } };
  const D = buildDraft(M, E, S); const b = D.b, s = D.s; const r = {};
  r.D = b.D; r.cbNapeToWaist = b.bl - b.nd; r.blInput = M.bl; r.napeToHem = D.cutY - b.nd; r.napeToArmLine = b.D - b.nd;
  r.shBackSewn = d(b.back.N, b.back.k1) + d(b.back.k2, b.back.Sb); r.shFrontSewn = d(b.front.H, b.front.K) + d(b.front.K2, b.front.S); r.shInput = M.sh;
  r.shBackDrop = b.back.Sb.y; r.shFrontDrop0 = b.front.S0.y;
  r.dartLegsFront = [d(b.front.K, b.front.BP), d(b.front.K2, b.front.BP)]; r.dartOpenFront = d(b.front.K, b.front.K2); r.bw = b.bw;
  r.dartLegsBackSh = [d(b.back.k1, b.back.apex), d(b.back.k2, b.back.apex)]; r.dartOpenBackSh = d(b.back.k1, b.back.k2);
  const eB = D.edges.back, eF = D.edges.front, eS = D.edges.sleeve;
  const edge = (es, k, i = 0) => es.filter((e) => e.kind === k)[i].segs;
  r.sideBack = len(edge(eB, "side")); r.sideFront = len(edge(eF, "side"));
  r.armB = len(edge(eB, "armhole")); r.armF = len(edge(eF, "armhole"));
  r.capB = len(s.capB); r.capF = len(s.capF); r.easeB = r.capB - r.armB; r.easeF = r.capF - r.armF; r.easeTarget = [0.6 * E.cap, 0.4 * E.cap];
  r.AHpattern = r.armB + r.armF; r.AHbody = M.ah;
  r.sleeveUnderB = d(s.Ub, s.Wb); r.sleeveUnderF = d(s.Uf, s.Wf); r.sleeveLen = s.Wb.y - s.top.y; r.slInput = M.sl; r.sleeveW = s.Uf.x - s.Ub.x; r.wrist = d(s.Wb, s.Wf);
  // چرت‌ها: فاصله از زیر بغل روی حلقه و روی کاپ
  const revArm = (arm) => [...arm].reverse().map(L.bezier.reverse);
  r.notchBackArm = D.notches.back.map((q) => along(revArm(b.back.arm), q.p).s);
  r.notchFrontArm = D.notches.front.map((q) => along(revArm(b.front.arm), q.p).s);
  const capFrev = [...s.capF].reverse().map(L.bezier.reverse);
  const sl = D.notches.sleeve;
  r.notchSleeve = sl.map((q) => { const a = along(s.capB, q.p), f = along(capFrev, q.p); return a.off < f.off ? `پشت ${a.s.toFixed(3)}` : `جلو ${f.s.toFixed(3)}`; });
  r.sleeveTopSplit = [len(s.capB), len(s.capF)];
  // دورها از روی خودِ خط‌ها
  const side = D.sideFull; const cbx = (y) => (b.cb > 0 ? xAt(b.cbSegs, y) ?? 0 : 0);
  const gap = (w, y) => (y <= w.top || y >= w.bot ? 0 : y <= b.bl ? w.w * (y - w.top) / (b.bl - w.top) : w.w * (w.bot - y) / (w.bot - b.bl));
  const girth = (y) => 2 * (xAt(side, y) - cbx(y) - gap(b.back.dart, y)) + 2 * (xAt(side, y) - gap(b.front.dart, y));
  r.girthBust = girth(b.D + 1e-6); r.bustTarget = M.bust + E.eb; r.girthWaist = girth(b.bl); r.waistTarget = M.waist + E.ew; r.girthHip = girth(b.hipY - 1e-6); r.hipTarget = M.hip + E.eh;
  r.neck = 2 * (len([b.back.neck]) + len([b.front.neck])); r.neckInput = M.neck;
  r.backWidth = 2 * b.back.C.x; r.backInput = M.back; r.chest = 2 * (b.front.C.x - b.chestGap); r.chestInput = M.chest;
  r.BPfromNeckPoint = d(b.front.H, b.front.BP); r.sbpInput = M.sbp; r.bps = 2 * b.front.BP.x; r.bpsInput = M.bps;
  r.waistToHip = b.hipY - b.bl; r.whInput = M.wh; r.wd = [b.wdB, b.wdF]; r.side = b.side; r.slope = D.maxSlope; r.capH = s.h; r.ok = s.ok;
  r.dartB = b.back.dart; r.dartF = b.front.dart; r.cutY = D.cutY; r.hipY = b.hipY; r.nd = b.nd; r.fnd = b.fnd; r.nw = b.nw;
  return { r, D };
}
if (process.argv[1]?.endsWith("t2.mjs")) {
  const { r } = measure(JSON.parse(process.argv[2] ?? "{}"));
  for (const [k, v] of Object.entries(r)) console.log(k.padEnd(18), typeof v === "number" ? v.toFixed(4) : JSON.stringify(v, (_, x) => typeof x === "number" ? +x.toFixed(4) : x));
}
