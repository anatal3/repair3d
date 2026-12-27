// Checks beyond the five reviews + measured print-layout findings. usage: node t3_extra.mjs <bundle>
import { load, make, parsePdf, run, rects, segAt, segLen, refInk, K } from "./lib.mjs";
const name = process.argv[2] ?? "v2orig";
const T = await load(name);
const { fields, draft: D, scene: SC, audit: AU, bezier: BZ, seam: SEAM } = T;
const J = (o) => JSON.stringify(o, (k, v) => (typeof v === "number" ? Math.round(v * 1e3) / 1e3 : v));
let seed = 777; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const plaus = () => { const M = {}; for (const f of fields.M_FIELDS) M[f.key] = f.optional ? null : Math.min(f.max, Math.max(f.min, Math.round(fields.DEFAULT_M[f.key] * (0.85 + rnd() * 0.3) * 2) / 2)); return M; };
const build = (M = {}, E = {}, S = {}) => { const d = D.buildDraft({ ...fields.DEFAULT_M, ...M }, { ...fields.DEFAULT_E, ...E }, { ...fields.DEFAULT_S, ...S, seam: { ...fields.DEFAULT_S.seam, ...(S.seam ?? {}) } }); const sc = SC.buildScene(d); return { d, sc, au: AU.auditDraft(d, sc) }; };
const poly = (segs, n = 40) => { const out = []; for (const s of segs) { const k = s.k === "L" ? 1 : n; for (let i = 0; i < k; i++) out.push([segAt(s, i / k), segAt(s, (i + 1) / k)]); } return out; };
const dSeg = (p, [a, b]) => { const vx = b.x - a.x, vy = b.y - a.y; const L = vx * vx + vy * vy; const t = L ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / L)) : 0; return Math.hypot(p.x - a.x - t * vx, p.y - a.y - t * vy); };
const dPoly = (p, P) => { let m = Infinity; for (const s of P) { const d = dSeg(p, s); if (d < m) m = d; } return m; };

// ——— N1: seam allowance really is the entered width, measured from the stitch line to the cut line ———
const allowance = (d) => {
  const sm = d.S.seam; const w = (k) => (k === "neck" || k === "armhole" ? sm.curve : k === "fold" ? 0 : k === "hem" ? sm.hem : sm.main);
  const out = [];
  for (const p of ["back", "front", "sleeve"]) {
    const cut = poly(SEAM.seamPath(d.edges[p], sm).path);
    const E = d.edges[p];
    E.forEach((e, i) => {
      const need = w(e.kind); if (need <= 0) return;
      const total = e.segs.reduce((n, s) => n + segLen(s), 0); let run = 0;
      const nb = Math.min(need, w(E[(i + E.length - 1) % E.length].kind) || need, w(E[(i + 1) % E.length].kind) || need);
      for (const s of e.segs) { const L = segLen(s); const n = Math.max(2, Math.ceil(L / 0.25)); for (let j = 0; j <= n; j++) { const at = run + (L * j) / n; const q = segAt(s, j / n); const got = dPoly(q, cut); const end = Math.min(at, total - at); const pk = E[(i + E.length - 1) % E.length].kind, nk = E[(i + 1) % E.length].kind; if ((pk === "fold" && at < need + 0.05) || (nk === "fold" && total - at < need + 0.05)) continue; /* next to the fold line zero allowance is correct */ const want = end < 3 ? nb : need; if (got < want - 0.03) out.push({ p, kind: e.kind, need, got, fromEnd: end, at: q }); } run += L; }
    });
  }
  return out;
};
{ const cases = [["default", {}, {}], ["shirt56", { shirt: 56 }, {}], ["cut=waist", {}, { cut: "waist" }], ["cut=hip", {}, { cut: "hip" }], ["cut=dress", {}, { cut: "dress" }], ["cb", {}, { cbSeam: true }], ["no shoulder dart", {}, {}, { sd: 0 }], ["wide 2/1.5/4", {}, { seam: { on: true, main: 2, curve: 1.5, hem: 4 } }]];
  for (const [n, M, S, E] of cases) { const r = build(M, E ?? {}, { ...S, seam: { on: true, ...(S.seam ?? {}) } }); const v = allowance(r.d); const worst = v.sort((a, b) => (a.got - a.need) - (b.got - b.need))[0];
    console.log("N1 allowance", n, "violations:", v.length, worst ? J(worst) : "", "| by edge:", J(v.reduce((o, x) => ((o[x.p + "/" + x.kind] = (o[x.p + "/" + x.kind] ?? 0) + 1), o), {}))); }
  let bodies = 0, withV = 0, worst = null; const kinds = {};
  for (let i = 0; i < 400; i++) { const M = plaus(); for (const cut of ["shirt", "hip", "waist"]) { const r = build(M, {}, { cut, fitArm: true, seam: { on: true } }); if (r.au.some((x) => x.level === "bad")) continue; bodies++; const v = allowance(r.d); if (v.length) { withV++; for (const x of v) { kinds[x.p + "/" + x.kind] = (kinds[x.p + "/" + x.kind] ?? 0) + 1; if (!worst || x.got - x.need < worst.got - worst.need) worst = x; } } } }
  console.log("N1 plausible bodies without red rows:", bodies, "with thin allowance:", withV, J(kinds), worst ? "worst " + J(worst) : ""); }

// ——— N2: notch marks touch the cut edge when seam allowance is on ———
{ let n = 0, off = 0, worst = 0;
  for (let i = 0; i < 200; i++) { const r = build(i ? plaus() : {}, {}, { fitArm: true, seam: { on: true } });
    for (const p of ["back", "front", "sleeve"]) { const cut = poly(r.sc.items.filter((it) => it.piece === p && it.t === "path" && it.stroke === "cut").flatMap((it) => it.segs));
      for (const it of r.sc.items) if (it.piece === p && it.t === "path" && it.stroke === "notch") { n++; const d = dPoly(it.segs[0].a, cut); worst = Math.max(worst, d); if (d > 0.1) off++; } } }
  console.log("N2 notch outer end on cut line:", J({ notches: n, offBy_gt_0_1mm: off, worst_mm: worst })); }

// ——— N3: grain line stays inside the piece ———
{ const res = {}; let ex = null;
  for (const cut of ["shirt", "dress", "hip", "waist"]) { let out = 0, n = 0, worst = 0;
    for (let i = 0; i < 600; i++) { const M = i ? plaus() : {}; const r = build(M, {}, { cut }); if (r.au.some((x) => x.level === "bad")) continue; n++;
      for (const p of ["back", "front"]) for (const it of r.sc.items) if (it.piece === p && it.t === "path" && it.stroke === "grain") { const yb = Math.max(it.segs[0].a.y, it.segs[0].b.y) / 10; const over = yb - r.d.cutY; if (over > 0.01) { out++; if (over > worst) { worst = over; ex = { cut, bust: r.d.M.bust, bl: r.d.M.bl, D: r.d.b.D, cutY: r.d.cutY, grainEnd: yb }; } } } }
    res[cut] = { bodies: n, grainPastHem: out, worst_cm: worst }; }
  console.log("N3 grain line past the hem:", J(res), ex ? J(ex) : ""); }


// ——— N5: across-back / across-chest really are the narrowest armhole points; sleeve cap stays in its box ———
{ let n = 0, backIn = 0, chestIn = 0, capOut = 0, worst = 0;
  for (let i = 0; i < 800; i++) { const r = build(i ? plaus() : {}, {}, { fitArm: i % 2 === 0 }); if (r.au.some((x) => x.level === "bad")) continue; n++; const b = r.d.b, s = r.d.s;
    const minX = (segs) => { let m = Infinity; for (const q of segs) for (let t = 0; t <= 200; t++) m = Math.min(m, segAt(q, t / 200).x); return m; };
    const db = b.back.C.x - minX(b.back.arm), df = b.front.C.x - minX(b.front.arm); if (db > 0.02) backIn++; if (df > 0.02) chestIn++; worst = Math.max(worst, db, df);
    let bad = false; for (const q of [...s.capB, ...s.capF]) for (let t = 0; t <= 100; t++) { const p = segAt(q, t / 100); if (p.y < -0.01 || p.x < -0.01 || p.x > s.W + 0.01 || p.y > s.h + 0.01) bad = true; } if (bad) capOut++; }
  console.log("N5 armhole/cap extremes:", J({ bodies: n, armholeInsideBackWidth: backIn, armholeInsideChestWidth: chestIn, worst_cm: worst, capLeavesItsBox: capOut })); }
// ——— N6: SVG export is 1 unit = 1 mm ———
{ const r = build(); const svg = T.svg.sceneToSvg(r.sc, { layers: new Set(["outline", "darts", "grain"]), pieces: ["back", "front", "sleeve"], text: "none", title: "t" }); const m = /width="([\d.]+)mm" height="([\d.]+)mm" viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/.exec(svg); console.log("N6 svg mm per unit:", +m[1] / +m[3], +m[2] / +m[4]); }
// ——— N4: Form XObject BBox never clips ink; no ink off the page; tape; text scale ———
const TAPE = "1 0.796 0.18";
const pageStats = async (o, label) => {
  const m = await make(T, o); const pdf = parsePdf(m.bytes); const out = { label, pages: pdf.pages.length, offPage: 0, offPageMax: 0, offPages: [], tape: [], minText: Infinity, bboxClip: 0 };
  const order = m.pieces; const seen = new Map();
  pdf.pages.forEach((pg, i) => { const r = run(pdf, pg); let worst = 0;
    for (const p of r.prims) { if (p.inForm) continue; for (const s of p.segs) for (const q of [s.a, s.b]) { const o2 = Math.max(-q.x, q.x - pg.wMm, -q.y, q.y - pg.hMm); if (o2 > worst) worst = o2; }
      if (p.op === "f" && p.col === TAPE) { const xs = p.segs.flatMap((s) => [s.a.x, s.b.x]); out.tape.push(+(Math.max(...xs) - Math.min(...xs)).toFixed(2)); }
      if (!pg.form && (p.op === "f" || p.op === "B") && p.scale < 0.02) out.minText = Math.min(out.minText, p.scale * 1000); }
    if (worst > 0.01) { out.offPage++; out.offPages.push(i + 1); out.offPageMax = Math.max(out.offPageMax, worst); }
    if (pg.form && !seen.has(pg.form)) { seen.set(pg.form, 1); const bb = /BBox \[([^\]]+)\]/.exec(pdf.objs.get(pg.form).dict)[1].split(" ").map(Number); const piece = order[seen.size - 1];
      for (const q of refInk(T, m.scene, piece, m.layers, 1)) if (q.x - q.r < bb[0] || q.x + q.r > bb[2] || q.y - q.r < bb[1] || q.y + q.r > bb[3]) out.bboxClip++; } });
  return out;
};
const LONG = { title: "ا".repeat(0) + "پیراهن مجلسی آستین‌بلند با یقهٔ گرد و برش عصایی برای مراسم عروسی خانوادگی ت".slice(0, 80), client: "خانم مهندس فاطمه‌زهرا حسینی‌نژاد اصفهانی، سفارش ویژهٔ مزون برای آخر ماه آینده".slice(0, 80) };
for (const [label, o] of [["148x210", { paper: { w: 148, h: 210 } }], ["182x257", { paper: { w: 182, h: 257 } }], ["210x148", { paper: { w: 210, h: 148 } }], ["300x200", { paper: { w: 300, h: 200 } }], ["210x275", { paper: { w: 210, h: 275 } }], ["A4", { paper: "A4" }], ["A4 long names", { paper: "A4", ...LONG }], ["148x210 long names", { paper: { w: 148, h: 210 }, ...LONG }], ["A3 long names", { paper: "A3", ...LONG }], ["148x210 seam+fit", { paper: { w: 148, h: 210 }, S: { seam: { on: true }, fitArm: true, cbSeam: true } }]])
  console.log("N4", J(await pageStats(o, label)));

// ——— F10: layout map with > 100 sheets: do page numbers leave their cell / touch each other? ———
for (const [label, paper] of [["148x210", { w: 148, h: 210 }], ["210x148", { w: 210, h: 148 }], ["A4", "A4"]]) {
  const m = await make(T, { paper, M: { hip: 190, dress: 160, bust: 150, waist: 130 }, S: { cut: "dress" } }); const pdf = parsePdf(m.bytes);
  const mapIdx = T.pdf.summaryPages ? T.pdf.summaryPages(paper) - 2 : 1; const pg = pdf.pages[mapIdx]; const r = run(pdf, pg);
  const cells = rects(r).filter((q) => q.lw < 0.21);
  // glyph prims of the sheet numbers: bold (op B), then cluster into labels
  const gl = r.prims.filter((p) => p.op === "B").map((p) => { const xs = [], ys = []; for (const s of p.segs) for (const k of ["a", "b"]) { xs.push(s[k].x); ys.push(s[k].y); } return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), size: p.scale * 1000 }; }).filter((g) => g.y0 > 40 * (r.prims[0].scale || 1) * 0);
  const top = Math.min(...cells.map((c) => c.y)), bot = Math.max(...cells.map((c) => c.y + c.h));
  const inMap = gl.filter((g) => g.y0 >= top - 0.5 && g.y1 <= bot + 0.5);
  const labels = []; for (const g of inMap.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)) { const L = labels.find((l) => Math.abs((l.y0 + l.y1) / 2 - (g.y0 + g.y1) / 2) < g.size * 0.6 && g.x0 - l.x1 < g.size * 0.35 && l.x0 - g.x1 < g.size * 0.35); if (L) { L.x0 = Math.min(L.x0, g.x0); L.x1 = Math.max(L.x1, g.x1); L.y0 = Math.min(L.y0, g.y0); L.y1 = Math.max(L.y1, g.y1); } else labels.push({ ...g }); }
  let outCell = 0, worst = 0, touch = 0;
  for (const l of labels) { const cx = (l.x0 + l.x1) / 2, cy = (l.y0 + l.y1) / 2; const c = cells.filter((q) => cx >= q.x && cx <= q.x + q.w && cy >= q.y && cy <= q.y + q.h).sort((a, b) => a.w * a.h - b.w * b.h)[0]; if (!c) { outCell++; continue; } const o = Math.max(c.x - l.x0, l.x1 - (c.x + c.w), c.y - l.y0, l.y1 - (c.y + c.h)); if (o > 0.01) { outCell++; worst = Math.max(worst, o); } }
  for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) { const a = labels[i], b = labels[j]; if (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1) touch++; }
  console.log("F10 map", label, J({ sheets: pdf.pages.length, cells: cells.length, labels: labels.length, minCell: [Math.min(...cells.map((c) => c.w)), Math.min(...cells.map((c) => c.h))], digitHeight: Math.max(...inMap.map((g) => g.y1 - g.y0)), numbersOutsideCell: outCell, worstOverhang: worst, numbersTouching: touch }));
}
