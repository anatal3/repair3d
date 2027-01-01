import fs from 'node:fs';
const L = await import('./lib_new.mjs'); const F = L.fields; const DM = F.DEFAULT_M, DE = F.DEFAULT_E, DS = F.DEFAULT_S; const r2 = (v) => Math.round(v * 100) / 100;
const ev = (s, t) => { if (s.k === 'L') return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t }; const m = 1 - t; return { x: m*m*m*s.a.x + 3*m*m*t*s.c1.x + 3*m*t*t*s.c2.x + t*t*t*s.b.x, y: m*m*m*s.a.y + 3*m*m*t*s.c1.y + 3*m*t*t*s.c2.y + t*t*t*s.b.y }; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// returns crossings of a closed polyline with loop length (mm) and location
function crossings(pts) { const n = pts.length; const cum = [0]; for (let i = 0; i < n; i++) cum.push(cum[i] + dist(pts[i], pts[(i + 1) % n])); const tot = cum[n]; const out = []; const o = (a, b, p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; if (dist(a, b) < 1e-9) continue; for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; const p = pts[j], q = pts[(j + 1) % n]; if (dist(p, q) < 1e-9) continue; if (Math.max(a.x, b.x) < Math.min(p.x, q.x) || Math.max(p.x, q.x) < Math.min(a.x, b.x) || Math.max(a.y, b.y) < Math.min(p.y, q.y) || Math.max(p.y, q.y) < Math.min(a.y, b.y)) continue; const o1 = o(a, b, p), o2 = o(a, b, q), o3 = o(p, q, a), o4 = o(p, q, b); if (o1 * o2 < -1e-9 && o3 * o4 < -1e-9) { const l = cum[j] - cum[i]; out.push({ loop: Math.min(l, tot - l), at: a }); } } } return out; }
const cutPts = (sc, piece) => { const cut = sc.items.find((it) => it.t === 'path' && it.stroke === 'cut' && it.piece === piece); if (!cut) return null; const q = []; cut.segs.forEach((s) => { const k = s.k === 'L' ? 1 : 12; for (let j = 0; j < k; j++) q.push(ev(s, j / k)); }); return q; };
const outlinePts = (d, piece) => { const q = []; d.edges[piece].flatMap((e) => e.segs).forEach((s) => { const k = s.k === 'L' ? 1 : 14; for (let j = 0; j < k; j++) q.push(ev(s, j / k)); }); return q; };
const where = (d, piece, p) => { // nearest named landmark, in cm piece coordinates (scene is mm, mirrored for front) — report scene mm + nearest edge kind
  return null; };
function analyse(M, E, S) { const d = L.draft.buildDraft(M, E, S); const sc = L.scene.buildScene(d); const au = L.audit.auditDraft(d, sc); const body = L.audit.checkBody(d); const res = { bad: au.filter((r) => r.level === 'bad').map((r) => r.id), body: body.map((b) => b.key), sa: au.find((r) => r.id === 'sa')?.level, seamTight: sc.seamTight, cut: {}, outline: {} };
  for (const piece of ['back', 'front', 'sleeve']) { const o = crossings(outlinePts(d, piece)); if (o.length) res.outline[piece] = { n: o.length, maxLoopCm: r2(Math.max(...o.map((x) => x.loop))) };
    if (S.seam.on) { const q = cutPts(sc, piece); if (q) { const c = crossings(q); if (c.length) { const big = c.reduce((a, b) => (b.loop > a.loop ? b : a)); // classify location relative to the piece (scene mm)
          const bx = sc.boxes[piece]; res.cut[piece] = { n: c.length, maxLoopMm: r2(big.loop), relX: r2((big.at.x - bx.x0) / (bx.x1 - bx.x0)), relY: r2((big.at.y - bx.y0) / (bx.y1 - bx.y0)) }; } } } }
  return { res, d }; }
const SEAM = { ...DS, seam: { on: true, main: 1.5, curve: 1, hem: 3 } };
console.log('--- default + seam on, every cut length');
for (const cut of ['shirt', 'dress', 'hip', 'waist']) { const { res } = analyse(DM, DE, { ...SEAM, cut }); console.log(cut, JSON.stringify(res)); }
console.log('--- one field at min/max (seam on, cut shirt): cases with any crossing');
for (const [fields, base, isM] of [[F.M_FIELDS, DM, true], [F.E_FIELDS, DE, false]]) for (const f of fields) for (const v of [f.min, f.max]) { const { res } = analyse(isM ? { ...DM, [f.key]: v } : DM, isM ? DE : { ...DE, [f.key]: v }, SEAM); if (Object.keys(res.cut).length || Object.keys(res.outline).length) console.log(`${f.key}=${v} (${f.label}) outline=${JSON.stringify(res.outline)} cut=${JSON.stringify(res.cut)} bad=[${res.bad}] body=[${res.body}] sa=${res.sa}`); }
console.log('--- sweep of shoulder dart sd and seam width (default body): cut-line crossing?');
for (const sd of [0, 0.5, 1, 1.5, 2, 2.5, 3]) { const row = []; for (const main of [1, 1.5, 2, 2.5]) { const { res } = analyse(DM, { ...DE, sd }, { ...SEAM, seam: { on: true, main, curve: 1, hem: 3 } }); row.push(`main${main}:` + (Object.keys(res.cut).length ? Object.entries(res.cut).map(([p, c]) => `${p} loop ${c.maxLoopMm}mm@(${c.relX},${c.relY})`).join('+') + ` sa=${res.sa}` : 'ok')); } console.log(`sd=${sd} | ${row.join(' | ')}`); }
console.log('--- plausible bodies (default ±15%), seam on: how often does the CUT line self-cross, how big, and is the user told?');
let seed = 99; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const T = { n: 0, cutX: 0, big: 0, cutX_saOk: 0, big_saOk: 0, big_noBad: 0, big_noBadNoBody: 0, byPiece: { back: 0, front: 0, sleeve: 0 }, loops: [], outlineX: 0, ex: [] };
for (let i = 0; i < 3000; i++) { const M = {}; for (const f of F.M_FIELDS) M[f.key] = f.optional ? null : Math.min(f.max, Math.max(f.min, Math.round(DM[f.key] * (0.85 + rnd() * 0.3) * 2) / 2)); const E = {}; for (const f of F.E_FIELDS) E[f.key] = Math.min(f.max, Math.max(f.min, Math.round((DE[f.key] + (rnd() * 2 - 1) * 2) * 2) / 2));
  const S = { ...SEAM, cut: ['shirt', 'dress', 'hip', 'waist'][i % 4], fitArm: i % 8 < 4, cbSeam: i % 16 < 8 }; const { res } = analyse(M, E, S); T.n++; if (Object.keys(res.outline).length) T.outlineX++;
  const ps = Object.keys(res.cut); if (!ps.length) continue; T.cutX++; const mx = Math.max(...ps.map((p) => res.cut[p].maxLoopMm)); T.loops.push(mx); ps.forEach((p) => T.byPiece[p]++); if (res.sa !== 'bad') T.cutX_saOk++;
  if (mx > 20) { T.big++; if (res.sa !== 'bad') T.big_saOk++; if (!res.bad.length) T.big_noBad++; if (!res.bad.length && !res.body.length) { T.big_noBadNoBody++; if (T.ex.length < 3) T.ex.push({ M, E, cut: S.cut, fitArm: S.fitArm, cbSeam: S.cbSeam, res }); } } }
T.loops.sort((a, b) => a - b); const q = (p) => T.loops[Math.floor(T.loops.length * p)]; console.log(JSON.stringify({ ...T, loops: undefined, ex: undefined, loopMm: { min: T.loops[0], median: q(0.5), p90: q(0.9), max: T.loops.at(-1) } })); console.log('examples:', JSON.stringify(T.ex).slice(0, 1500));
fs.writeFileSync('out/seam.json', JSON.stringify(T));
