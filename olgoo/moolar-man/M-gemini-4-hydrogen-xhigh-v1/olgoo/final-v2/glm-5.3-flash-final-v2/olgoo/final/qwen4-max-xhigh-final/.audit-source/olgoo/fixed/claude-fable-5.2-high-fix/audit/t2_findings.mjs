// Reproduces every reviewer finding by running the code. usage: node t2_findings.mjs <bundle>
import { load, make, parsePdf, run, rects, segAt, segLen, K } from "./lib.mjs";
const name = process.argv[2] ?? "v2orig";
const T = await load(name);
const v1 = await load("v1");
const { fields, draft: D, scene: SC, audit: AU, bezier: BZ, format, pdf: PDF, seam: SEAM } = T;
const J = (o) => JSON.stringify(o, (k, v) => (typeof v === "number" ? Math.round(v * 1e4) / 1e4 : v));
const build = (M = {}, E = {}, S = {}) => {
  const m = { ...fields.DEFAULT_M, ...M }, e = { ...fields.DEFAULT_E, ...E }, s = { ...fields.DEFAULT_S, ...S, seam: { ...fields.DEFAULT_S.seam, ...(S.seam ?? {}) } };
  const d = D.buildDraft(m, e, s); const sc = SC.buildScene(d); const au = AU.auditDraft(d, sc);
  return { d, sc, au, body: AU.checkBody(d) };
};
const lv = (au) => au.filter((r) => r.level !== "ok").map((r) => `${r.id}:${r.level}`).join(",");

// ——— polyline helpers ———
const flat = (segs, n = 16) => { const out = []; for (const s of segs) { const k = s.k === "L" ? 1 : n; for (let i = 0; i < k; i++) out.push([segAt(s, i / k), segAt(s, (i + 1) / k)]); } return out; };
const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const hit = ([a, b], [c, d]) => { const e = 1e-7; const d1 = cross(a, b, c), d2 = cross(a, b, d), d3 = cross(c, d, a), d4 = cross(c, d, b); return ((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e)); };
export const selfCross = (segs) => { const L = flat(segs); let n = 0; for (let i = 0; i < L.length; i++) for (let j = i + 2; j < L.length; j++) { if (i === 0 && j === L.length - 1) continue; if (hit(L[i], L[j])) n++; } return n; };
const outlineCross = (d) => ["back", "front", "sleeve"].reduce((n, p) => n + selfCross(d.edges[p].flatMap((e) => e.segs)), 0);

// seeded RNG
let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const full = () => { const M = {}, E = {}; for (const f of fields.M_FIELDS) M[f.key] = f.optional && rnd() < 0.5 ? null : Math.round((f.min + rnd() * (f.max - f.min)) * 2) / 2; for (const f of fields.E_FIELDS) E[f.key] = Math.round((f.min + rnd() * (f.max - f.min)) * 2) / 2; return { M, E }; };
const plaus = () => { const M = {}, E = {}; for (const f of fields.M_FIELDS) M[f.key] = f.optional ? null : Math.min(f.max, Math.max(f.min, Math.round(fields.DEFAULT_M[f.key] * (0.85 + rnd() * 0.3) * 2) / 2)); for (const f of fields.E_FIELDS) E[f.key] = fields.DEFAULT_E[f.key]; return { M, E }; };

// ——— F1: where lengths are measured from ———
{ const { d } = build(); const b = d.b;
  console.log("F1 nape", J({ bl: d.M.bl, nd: b.nd, CB_nape_to_waist: b.bl - b.nd, shirt: d.M.shirt, hem_below_nape: d.cutY - b.nd, armholeLine_from_top: b.D, from_nape: b.D - b.nd, backShoulderDrop_from_top: b.back.Sb.y, sideNeck_to_waist_vertical: b.bl - b.back.N.y }));
  const { d: d4 } = build({}, { nd: 4 }); console.log("F1 nd=4", J({ CB: d4.b.bl - d4.b.nd })); }
// ——— F3: default warnings ———
{ const a = build(), b = build({}, {}, { fitArm: true }), c = build({}, {}, { cbSeam: true }), e = build({}, {}, { fitArm: true, cbSeam: true });
  console.log("F3 default", J({ AH: a.d.b.AH, ah: a.d.M.ah, capH: a.d.s.h, ratio: a.d.s.h / a.d.b.AH, slope: a.d.maxSlope, flare: a.d.b.flare, flareCap: a.d.b.flareCap }), lv(a.au));
  console.log("F3 fitArm", J({ ed: b.d.fit.ed, AH: b.d.b.AH, ratio: b.d.s.h / b.d.b.AH }), lv(b.au), "| cbSeam", J({ slope: c.d.maxSlope, cb: c.d.b.cb }), lv(c.au), "| both:", lv(e.au) || "no warnings"); }
// ——— F4: self-crossing outline ———
for (const [M, E] of [[{ bust: 180 }, { ed: 10 }], [{ bl: 30 }, { ed: 14 }], [{ bust: 144.5, hb: 107, bps: 13 }, {}]]) {
  const r = build(M, E); console.log("F4", J(M), J(E), J({ D: r.d.b.D, bl: r.d.b.bl, crossings: outlineCross(r.d) }), "audit:", lv(r.au), "| body:", r.body.map((x) => x.key).join(","));
}
{ let nCross = 0, noBad = 0, noBadNoBody = 0, ex = [];
  for (let i = 0; i < 3000; i++) { const { M, E } = full(); let r; try { r = build(M, E); } catch { continue; } if (!outlineCross(r.d)) continue; nCross++; const bad = r.au.some((x) => x.level === "bad"); if (!bad) { noBad++; if (!r.body.length) { noBadNoBody++; if (ex.length < 2) ex.push(J({ M, E })); } } }
  console.log("F4 random full-range 3000:", J({ selfCrossing: nCross, withoutRedRow: noBad, withoutRedRowAndWithoutBodyMsg: noBadNoBody }), ex.join(" "));
  let p = 0, pw = 0; for (let i = 0; i < 3000; i++) { const { M, E } = plaus(); const r = build(M, E); if (outlineCross(r.d)) { p++; if (!r.au.some((x) => x.level === "bad")) pw++; } }
  console.log("F4 random plausible(±15%) 3000:", J({ selfCrossing: p, withoutRedRow: pw })); }
// ——— F6: custom never rotates / sheet counts ———
for (const [a, b] of [["A4", { w: 210, h: 297 }], ["A4", { w: 297, h: 210 }], ["A3", { w: 297, h: 420 }], ["A3", { w: 420, h: 297 }]]) {
  const x = parsePdf((await make(T, { paper: a })).bytes), y = parsePdf((await make(T, { paper: b })).bytes);
  const sz = (p) => [...new Set(p.pages.map((q) => `${q.wMm.toFixed(1)}x${q.hMm.toFixed(1)}`))].join("|");
  console.log("F6", a, x.pages.length, sz(x), "vs custom", J(b), y.pages.length, sz(y));
}
// ——— F7: notch count armhole vs cap ———
{ let bad = 0, n = 0, ex = null, badP = 0;
  for (let i = 0; i < 3000; i++) { const { M, E } = full(); let r; try { r = build(M, E); } catch { continue; } n++; const body = r.d.notches.back.length + r.d.notches.front.length, sl = r.d.notches.sleeve.length - 1; if (body !== sl) { bad++; ex ??= J({ armB: r.d.b.back.armLen, armF: r.d.b.front.armLen, capB: r.d.s.capLenB, capF: r.d.s.capLenF, body, sleeve: sl, audit: lv(r.au) }); } }
  for (let i = 0; i < 3000; i++) { const { M, E } = plaus(); const r = build(M, E); if (r.d.notches.back.length + r.d.notches.front.length !== r.d.notches.sleeve.length - 1) badP++; }
  console.log("F7 notch mismatch full-range:", bad, "/", n, ex, "| plausible:", badP, "/3000"); }
// ——— F8: parseNum ———
console.log("F8 parseNum", J(Object.fromEntries(["210/297", "1/2", "1,500", "297/420", "21 0", "1e3", "210mm", "+210", "۲۱۰٫۵", "44/5", "", "-210", "٢١٠"].map((s) => [s, format.parseNum(s)]))), "validSize(210.297,297):", PDF.validSize?.(210.297, 297));
// ——— F12/F13: sleeve ok flag, shoulder ———
{ let okWrong = 0, okWrongNoBad = 0, worst = 0, shMis = 0, shNoBad = 0, shWorst = 0, n = 0;
  for (let i = 0; i < 3000; i++) { const { M, E } = full(); let r; try { r = build(M, E); } catch { continue; } n++; const { s, b } = r.d;
    const ease = s.capLenB + s.capLenF - b.AH; const bad = r.au.some((x) => x.level === "bad");
    if (s.ok && Math.abs(ease - E.cap) > 0.05) { okWrong++; worst = Math.max(worst, Math.abs(ease - E.cap)); if (!bad) okWrongNoBad++; }
    const shB = Math.hypot(b.back.k1.x - b.back.N.x, b.back.k1.y - b.back.N.y) + Math.hypot(b.back.Sb.x - b.back.k2.x, b.back.Sb.y - b.back.k2.y);
    const shF = Math.hypot(b.front.K.x - b.front.H.x, b.front.K.y - b.front.H.y) + Math.hypot(b.front.S.x - b.front.K2.x, b.front.S.y - b.front.K2.y);
    if (Math.abs(shB - shF) > 0.05) { shMis++; shWorst = Math.max(shWorst, Math.abs(shB - shF)); if (!bad) shNoBad++; } }
  let pOk = 0, pSh = 0; for (let i = 0; i < 3000; i++) { const { M, E } = plaus(); const r = build(M, E); const { s, b } = r.d; if (s.ok && Math.abs(s.capLenB + s.capLenF - b.AH - E.cap) > 0.05) pOk++; if (!s.ok) pSh++; }
  console.log("F12 sleeve ok-but-wrong:", J({ n, okWrong, worst, withoutRedRow: okWrongNoBad, plausible: pOk, plausibleSleeveFailed: pSh }), "| F13 shoulder mismatch:", J({ shMis, shWorst, withoutRedRow: shNoBad })); }
// ——— F17: hem-corner spur (seam on, shirt 56) ———
for (const shirt of [56, 73]) { const r = build({ shirt }, {}, { seam: { on: true } }); let out = [];
  for (const p of ["back", "front"]) { const path = SEAM.seamPath(r.d.edges[p], r.d.S.seam).path;
    for (let i = 0; i + 1 < path.length; i++) { const a = path[i], b = path[i + 1]; if (a.k !== "L" || b.k !== "L") continue; const u = { x: a.b.x - a.a.x, y: a.b.y - a.a.y }, v = { x: b.b.x - b.a.x, y: b.b.y - b.a.y }; const c = (u.x * v.x + u.y * v.y) / (Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y)); if (c < -0.999) out.push({ p, tip: a.b, back: Math.min(Math.hypot(u.x, u.y), Math.hypot(v.x, v.y)) }); } }
  console.log("F17 spur shirt=" + shirt, J(out), "cut self-crossings:", ["back", "front", "sleeve"].map((p) => selfCross(SEAM.seamPath(r.d.edges[p], r.d.S.seam).path)).join("/")); }
// ——— F20: invalid sizes never make a PDF ———
{ let made = 0; const bad = [[NaN, 297], [Infinity, 297], [-210, 297], [0, 0], [147.99, 210], [148, 209.99], [5000.01, 300], [210, null], [undefined, 297], ["A5", 297], [100, 5000], [209, 209]];
  for (const [w, h] of bad) { try { await make(T, { paper: { w, h } }); made++; console.log("  !! PDF made for", w, h); } catch {} }
  console.log("F20 invalid sizes:", bad.length, "tried, PDFs made:", made); }
// ——— F11: empty layer set ———
{ try { const o = await make(T, { layers: [] }); console.log("F11 empty layers: PDF contains 'Infinity':", Buffer.from(o.bytes).toString("latin1").includes("Infinity") || parsePdf(o.bytes).text.includes("Infinity"), "| forms:", [...parsePdf(o.bytes).objs.values()].filter((x) => /BBox/.test(x.dict)).map((x) => /BBox \[[^\]]*\]/.exec(x.dict)[0]).join(" ")); } catch (e) { console.log("F11 threw", e.message); } }
