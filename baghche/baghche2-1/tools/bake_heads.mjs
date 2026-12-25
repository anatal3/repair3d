// Bakes the CC0 MakeHuman base mesh (head + neck), its morph targets and expression units into a compact
// binary used by src/film/heads.ts.  Usage: node tools/bake_heads.mjs <makehuman-data-dir> <out-dir>
// Sources (all CC0, MakeHuman Community): data/3dobjs/base.obj, data/targets/**, data/rigs/default_weights.mhw
import fs from 'fs';
import path from 'path';
const SRC = process.argv[2] ?? '/tmp/mhd', OUT = process.argv[3] ?? 'public/film/heads';
const V = [], VT = [], F = []; let g = 'body';
for (const l of fs.readFileSync(`${SRC}/base_mh.obj`, 'utf8').split('\n')) {
  if (l.startsWith('v ')) { const p = l.trim().split(/\s+/); V.push([+p[1], +p[2], +p[3]]); }
  else if (l.startsWith('vt ')) { const p = l.trim().split(/\s+/); VT.push([+p[1], +p[2]]); }
  else if (l.startsWith('g ')) g = l.slice(2).trim();
  else if (l.startsWith('f ')) F.push({ g, c: l.slice(2).trim().split(/\s+/).map((s) => { const a = s.split('/'); return [a[0] - 1, a[1] ? a[1] - 1 : -1]; }) });
}
const W = JSON.parse(fs.readFileSync(`${SRC}/weights_mh.mhw`, 'utf8')).weights;
const HEADB = /^(head|jaw|eye\.|levator|oculi|orbicularis|oris|risorius|special|tongue|neck0[123])/;
const hw = new Float32Array(V.length), nk = [new Float32Array(V.length), new Float32Array(V.length), new Float32Array(V.length)];
for (const [b, arr] of Object.entries(W)) {
  if (HEADB.test(b)) for (const [i, w] of arr) hw[i] += w;
  const m = /^neck0([123])$/.exec(b); if (m) for (const [i, w] of arr) nk[+m[1] - 1][i] += w;
}
const TH = 0.5;
// head + neck by bone weight, plus a narrow plug of upper chest/back so the neck tucks into the collar
const plug = (v) => V[v][1] > 4.95 && Math.abs(V[v][0]) < 1.15;
const GROUPS = { skin: (f) => f.g === 'body' && f.c.every(([v]) => hw[v] >= TH || plug(v)), lashes: (f) => /^helper-[lr]-eyelashes/.test(f.g), hair: (f) => f.g === 'helper-hair', eyes: (f) => /^helper-[lr]-eye$/.test(f.g), teeth: (f) => /^helper-(upper|lower)-teeth$/.test(f.g) };
const LAND = { eyeL: 'helper-l-eye', eyeR: 'helper-r-eye', jHead: 'joint-head', jHead2: 'joint-head-2', jNeck: 'joint-neck', jJaw: 'joint-jaw', jMouth: 'joint-mouth', jEyeL: 'joint-l-eye', jEyeR: 'joint-r-eye', jLidUL: 'joint-l-upperlid', jLidLL: 'joint-l-lowerlid', jLidUR: 'joint-r-upperlid', jLidLR: 'joint-r-lowerlid' };
const used = new Set(); const sel = {};
for (const [name, test] of Object.entries(GROUPS)) { sel[name] = F.filter(test); for (const f of sel[name]) for (const [v] of f.c) used.add(v); }
const landOld = {}; for (const [k, gn] of Object.entries(LAND)) { const s = new Set(); for (const f of F) if (f.g === gn) for (const [v] of f.c) s.add(v); landOld[k] = [...s]; for (const v of s) used.add(v); }
const U = [...used].sort((a, b) => a - b); const o2n = new Map(U.map((v, i) => [v, i])); const nOrig = U.length;
// render vertices (split at UV seams), triangulated index per group
const rmap = new Map(); const src = [], uv = []; const idx = {};
for (const [name, fs_] of Object.entries(sel)) {
  const out = [];
  for (const f of fs_) {
    const r = f.c.map(([v, t]) => { const key = o2n.get(v) + '/' + t; let i = rmap.get(key); if (i === undefined) { i = src.length; rmap.set(key, i); src.push(o2n.get(v)); uv.push(t >= 0 ? VT[t][0] : 0, t >= 0 ? VT[t][1] : 0); } return i; });
    for (let k = 1; k + 1 < r.length; k++) out.push(r[0], r[k], r[k + 1]);
  }
  idx[name] = out;
}
const chunks = []; let off = 0; const put = (ta) => { const b = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength); const o = off; chunks.push(b); off += b.length; const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } return o; };
const meta = { unit: 'decimetre', nOrig, nRender: src.length, groups: {}, targets: {}, land: {} };
const base = new Float32Array(nOrig * 3); U.forEach((v, i) => { base[i * 3] = V[v][0]; base[i * 3 + 1] = V[v][1]; base[i * 3 + 2] = V[v][2]; });
meta.base = put(base); meta.uv = put(new Float32Array(uv)); meta.src = put(new Uint16Array(src));
for (const [name, a] of Object.entries(idx)) meta.groups[name] = { o: put(new Uint16Array(a)), n: a.length };
const nkb = new Uint8Array(nOrig * 4); U.forEach((v, i) => { nkb[i * 4] = Math.round(nk[0][v] * 255); nkb[i * 4 + 1] = Math.round(nk[1][v] * 255); nkb[i * 4 + 2] = Math.round(nk[2][v] * 255); nkb[i * 4 + 3] = Math.round(Math.max(0, 1 - hw[v]) * 255); });
meta.neck = put(nkb);
for (const [k, arr] of Object.entries(landOld)) meta.land[k] = arr.map((v) => o2n.get(v));
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.target') ? [path.join(d, e.name)] : []));
let entries = 0;
for (const file of walk(`${SRC}/targets`).sort()) {
  const name = path.relative(`${SRC}/targets`, file).replace(/\\/g, '/').replace('.target', '');
  const ii = [], dd = []; let mx = 0;
  for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!l || l[0] === '#') continue; const p = l.trim().split(/\s+/); const n = o2n.get(+p[0]); if (n === undefined) continue;
    const x = +p[1], y = +p[2], z = +p[3]; if (!(Math.abs(x) + Math.abs(y) + Math.abs(z) > 1e-5)) continue;
    ii.push(n); dd.push(x, y, z); mx = Math.max(mx, Math.abs(x), Math.abs(y), Math.abs(z));
  }
  if (!ii.length) continue;
  const q = new Int16Array(dd.length); for (let i = 0; i < dd.length; i++) q[i] = Math.round((dd[i] / mx) * 32767);
  meta.targets[name] = { i: put(new Uint16Array(ii)), d: put(q), n: ii.length, s: mx }; entries += ii.length;
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(`${OUT}/head.bin`, Buffer.concat(chunks)); fs.writeFileSync(`${OUT}/head.json`, JSON.stringify(meta));
const bb = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]; for (const f of sel.skin) for (const [v] of f.c) for (let k = 0; k < 3; k++) { bb[0][k] = Math.min(bb[0][k], V[v][k]); bb[1][k] = Math.max(bb[1][k], V[v][k]); }
const cen = (k) => { const a = landOld[k]; const c = [0, 0, 0]; for (const v of a) for (let j = 0; j < 3; j++) c[j] += V[v][j] / a.length; return c.map((x) => +x.toFixed(3)); };
console.log(JSON.stringify({ nOrig, nRender: src.length, tris: Object.fromEntries(Object.entries(idx).map(([k, a]) => [k, a.length / 3])), targets: Object.keys(meta.targets).length, entries, binKB: Math.round(off / 1024), skinBBox: bb, jHead: cen('jHead'), jHead2: cen('jHead2'), jNeck: cen('jNeck'), jEyeL: cen('jEyeL'), eyeL: cen('eyeL'), jMouth: cen('jMouth'), jJaw: cen('jJaw') }));
