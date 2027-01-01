// Heads — photograph-referenced, parametric human heads.
//
// Geometry: the CC0 MakeHuman base mesh (head + neck, artist-made facial topology) with its CC0 morph
// targets. One identity (a set of modifier weights measured against reference photographs) is combined
// with MakeHuman's age macros, so the same person can be shown at 9, 15, 27, 41 and 75 years old
// (age progression instead of five unrelated faces).
// Surface: per-vertex skin tones + cavity shading, a painted face decal (brow hairs, lash line, lip line,
// stubble, age lines), pore normal map, physically based skin material with sheen.
// Hair, moustache and beard are alpha-tested shell layers grown from the scalp / lip / jaw.
// Expressions are MakeHuman expression units exposed as GPU morph targets (blink, smile, brows).
import * as THREE from 'three';

type Tgt = { i: Uint16Array; d: Int16Array; s: number };
interface HeadLib {
  n: number; base: Float32Array; tri: Uint16Array; lash: Uint16Array; skinV: number[]; neck: Uint8Array;
  targets: Record<string, Tgt>; land: Record<string, number[]>; expr: Record<string, Float32Array>; masks: Record<string, Float32Array>;
}
let LIB: HeadLib | null = null;
const MISSING = new Set<string>();
export const MORPHS = ['blink', 'smile', 'browUp', 'browDown', 'browInner'] as const;
const EXPR: Record<string, [string, number][]> = {
  blink: [['expr/eye-left-closure', 1], ['expr/eye-right-closure', 1]],
  smile: [['expr/mouth-corner-puller', 0.75], ['expr/eye-left-slit', 0.22], ['expr/eye-right-slit', 0.22]],
  browUp: [['expr/eyebrows-left-up', 1], ['expr/eyebrows-right-up', 1]],
  browDown: [['expr/eyebrows-left-down', 1], ['expr/eyebrows-right-down', 1]],
  browInner: [['expr/eyebrows-left-inner-up', 1], ['expr/eyebrows-right-inner-up', 1]],
};

const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
function rng(seed: number) { let s = (Math.imul(seed | 0, 2654435761) >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function curve(pts: [number, number][], x: number) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], sm(pts[i - 1][0], pts[i][0], x));
  return pts[pts.length - 1][1];
}

export async function loadHeadLibrary(urls: { meta: string; bin: string }) {
  if (LIB) return;
  const [meta, bin] = await Promise.all([fetch(urls.meta).then((r) => r.json()), fetch(urls.bin).then((r) => r.arrayBuffer())]);
  const src = new Uint16Array(bin, meta.src, meta.nRender);
  const group = (k: string) => { const g = new Uint16Array(bin, meta.groups[k].o, meta.groups[k].n); const o = new Uint16Array(g.length); for (let i = 0; i < g.length; i++) o[i] = src[g[i]]; return o; };
  const targets: Record<string, Tgt> = {};
  for (const k in meta.targets) { const t = meta.targets[k]; targets[k] = { i: new Uint16Array(bin, t.i, t.n), d: new Int16Array(bin, t.d, t.n * 3), s: t.s }; }
  const n: number = meta.nOrig; const tri = group('skin');
  const seen = new Uint8Array(n); const skinV: number[] = []; for (let i = 0; i < tri.length; i++) if (!seen[tri[i]]) { seen[tri[i]] = 1; skinV.push(tri[i]); }
  LIB = { n, base: new Float32Array(bin, meta.base, n * 3), tri, lash: group('lashes'), skinV, neck: new Uint8Array(bin, meta.neck, n * 4), targets, land: meta.land, expr: {}, masks: {} };
  for (const k in EXPR) { const d = new Float32Array(n * 3); for (const [t, w] of EXPR[k]) applyTarget(d, t, w); LIB.expr[k] = d; }
}
export const headsReady = () => !!LIB;

function applyTarget(P: Float32Array, name: string, w: number) {
  if (!w) return; const t = LIB!.targets[name];
  if (!t) { if (!MISSING.has(name)) { MISSING.add(name); console.warn('head target missing:', name); } return; }
  const k = (t.s / 32767) * w; const { i, d } = t;
  for (let j = 0; j < i.length; j++) { const o = i[j] * 3; P[o] += d[j * 3] * k; P[o + 1] += d[j * 3 + 1] * k; P[o + 2] += d[j * 3 + 2] * k; }
}
/** "@" in a modifier name expands to the left and right variants */
function applySym(P: Float32Array, name: string, w: number) { if (name.includes('@')) { applyTarget(P, name.replace('@', 'l-'), w); applyTarget(P, name.replace('@', 'r-'), w); } else applyTarget(P, name, w); }
/** normalised displacement magnitude of a target: used as a soft region detector (lips, ears, lids …) */
function tmask(name: string): Float32Array {
  const lib = LIB!; const hit = lib.masks[name]; if (hit) return hit;
  const m = new Float32Array(lib.n); let mx = 1e-9;
  for (const nm of name.includes('@') ? [name.replace('@', 'l-'), name.replace('@', 'r-')] : [name]) {
    const t = lib.targets[nm]; if (!t) continue;
    for (let j = 0; j < t.i.length; j++) { const v = Math.hypot(t.d[j * 3], t.d[j * 3 + 1], t.d[j * 3 + 2]) * t.s / 32767; if (v > m[t.i[j]]) m[t.i[j]] = v; if (v > mx) mx = v; }
  }
  for (let i = 0; i < m.length; i++) m[i] /= mx;
  return (lib.masks[name] = m);
}
/** MakeHuman age brackets: baby 1, child 10, young 25, old 90 years */
function ageWeights(a: number): Record<string, number> {
  if (a <= 1) return { baby: 1 };
  if (a < 10) { const t = Math.pow((a - 1) / 9, 0.45); return { baby: 1 - t, child: t }; }
  if (a < 25) { const t = (a - 10) / 15; return { child: 1 - t, young: t }; }
  const t = Math.min(1, (a - 25) / 65); return { young: 1 - t, old: t };
}

// ------------------------------------------------------------------ specification
/** 'painted' = hair colour on the scalp only (heads covered by a scarf or chador) */
export interface HairSpec { style: 'swept' | 'short' | 'cropped' | 'painted'; color: number; grey?: number; recede?: number }
export interface HeadSpec {
  age: number; female?: boolean; skin?: number; seed?: number; lod?: 0 | 1 | 2;
  shape?: Record<string, number>; idScale?: number; vary?: number;
  hair?: HairSpec | null; browColor?: number; browThick?: number; browGrey?: number;
  mustache?: { color: number; grey?: number; size?: number } | null; beard?: { color: number; grey?: number; length?: number } | null;
  stubble?: number; eye?: number;
}
export interface HeadFit { mentonY: number; neckZ: number; height: number; bones: [number, number, number]; neckSlim: number }
export interface HeadAsset {
  skinGeo: THREE.BufferGeometry; skinMat: THREE.Material; parts: { geo: THREE.BufferGeometry; mat: THREE.Material; shadow: boolean }[];
  eyes: THREE.Vector3[]; eyeR: number; eyeMat: THREE.Material; center: THREE.Vector3; R: number; rx: number; rz: number; crownY: number; mentonY: number; earX: number; earZ: number; s: number;
}
const CACHE = new Map<string, HeadAsset>();
/** MakeHuman's lash strips need their own alpha texture; the lash line is painted in the decal instead */
const LASH_STRIPS = false;

/** Jabbar Baghcheban — identity measured against the public-domain portrait (long oval face, high broad
 *  forehead, long nose with a broad rounded tip and wide alae, large ears with long lobes, deep-set dark
 *  eyes under hooded lids, brows that slope down at the outer ends, firm rounded chin). */
export const JABBAR_SHAPE: Record<string, number> = {
  'head/head-oval': 0.4, 'head/head-rectangular': 0.2, 'head/head-scale-vert-incr': 0.2,
  'forehead/forehead-scale-vert-incr': 0.55, 'forehead/forehead-temple-incr': 0.2,
  'nose/nose-scale-vert-incr': 0.5, 'nose/nose-scale-depth-incr': 0.3, 'nose/nose-hump-incr': 0.22, 'nose/nose-point-width-incr': 0.85,
  'nose/nose-nostrils-width-incr': 0.6, 'nose/nose-volume-incr': 0.45, 'nose/nose-width2-incr': 0.3, 'nose/nose-width3-incr': 0.35, 'nose/nose-point-down': 0.3,
  'ears/@ear-scale-incr': 0.6, 'ears/@ear-lobe-incr': 0.6, 'ears/@ear-wing-incr': 0.3,
  'eyes/@eye-push1-in': 0.4, 'eyes/@eye-push2-in': 0.3, 'eyes/@eye-eyefold-down': 0.4, 'eyes/@eye-corner2-down': 0.3, 'eyes/@eye-scale-decr': 0.15,
  'eyebrows/eyebrows-angle-down': 0.25, 'eyebrows/eyebrows-trans-forward': 0.3,
  'cheek/@cheek-bones-incr': 0.4, 'chin/chin-width-incr': 0.45, 'chin/chin-prominent-incr': 0.2, 'chin/chin-bones-incr': 0.35, 'chin/chin-height-incr': 0.2,
  'mouth/mouth-scale-horiz-incr': 0.35, 'mouth/mouth-upperlip-volume-decr': 0.35,
};
const VARY: [string, string][] = [
  ['head/head-scale-horiz-decr', 'head/head-scale-horiz-incr'], ['head/head-scale-vert-decr', 'head/head-scale-vert-incr'], ['head/head-fat-decr', 'head/head-fat-incr'],
  ['nose/nose-hump-decr', 'nose/nose-hump-incr'], ['nose/nose-scale-vert-decr', 'nose/nose-scale-vert-incr'], ['nose/nose-scale-horiz-decr', 'nose/nose-scale-horiz-incr'], ['nose/nose-point-up', 'nose/nose-point-down'],
  ['nose/nose-width2-decr', 'nose/nose-width2-incr'], ['nose/nose-point-width-decr', 'nose/nose-point-width-incr'], ['nose/nose-scale-depth-decr', 'nose/nose-scale-depth-incr'],
  ['mouth/mouth-scale-horiz-decr', 'mouth/mouth-scale-horiz-incr'], ['mouth/mouth-upperlip-volume-decr', 'mouth/mouth-upperlip-volume-incr'], ['mouth/mouth-lowerlip-volume-decr', 'mouth/mouth-lowerlip-volume-incr'],
  ['chin/chin-width-decr', 'chin/chin-width-incr'], ['chin/chin-prominent-decr', 'chin/chin-prominent-incr'], ['chin/chin-height-decr', 'chin/chin-height-incr'], ['chin/chin-bones-decr', 'chin/chin-bones-incr'],
  ['eyes/@eye-scale-decr', 'eyes/@eye-scale-incr'], ['eyes/@eye-trans-in', 'eyes/@eye-trans-out'], ['eyes/@eye-corner2-down', 'eyes/@eye-corner2-up'], ['eyes/@eye-push1-in', 'eyes/@eye-push1-out'],
  ['cheek/@cheek-bones-decr', 'cheek/@cheek-bones-incr'], ['cheek/@cheek-volume-decr', 'cheek/@cheek-volume-incr'], ['ears/@ear-scale-decr', 'ears/@ear-scale-incr'], ['ears/@ear-wing-decr', 'ears/@ear-wing-incr'],
  ['forehead/forehead-scale-vert-decr', 'forehead/forehead-scale-vert-incr'], ['eyebrows/eyebrows-angle-down', 'eyebrows/eyebrows-angle-up'], ['eyebrows/eyebrows-trans-down', 'eyebrows/eyebrows-trans-up'],
];
const SHAPES = ['head/head-oval', 'head/head-round', 'head/head-rectangular', 'head/head-square', 'head/head-triangular', 'head/head-invertedtriangular', 'head/head-diamond'];

// ------------------------------------------------------------------ shared textures
let STRAND: THREE.Texture | null = null, PORES: THREE.Texture | null = null; const IRIS: Record<number, THREE.Material> = {}; let LASHMAT: THREE.Material | null = null;
export const EYE_GEO = () => { const g = new THREE.SphereGeometry(1, 28, 20); g.rotateX(Math.PI / 2); return g; };
function strandTex() {
  if (STRAND) return STRAND;
  const S = 256; const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d')!; const r = rng(77);
  x.fillStyle = 'rgba(150,150,150,0.56)'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 1500; i++) {
    const px = r() * S, py = r() * S, len = 50 + r() * 110, bend = (r() - 0.5) * 14, l = 150 + Math.floor(r() * 105);
    x.strokeStyle = `rgba(${l},${l},${l},${0.55 + r() * 0.45})`; x.lineWidth = 0.8 + r() * 1.6;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { x.beginPath(); x.moveTo(px + ox, py + oy); x.quadraticCurveTo(px + ox + bend, py + oy + len * 0.5, px + ox + bend * 0.4, py + oy + len); x.stroke(); }
  }
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 260; i++) { const px = r() * S, py = r() * S, len = 30 + r() * 80; x.strokeStyle = `rgba(0,0,0,${0.5 + r() * 0.5})`; x.lineWidth = 0.6 + r() * 1.1; for (const oy of [-S, 0, S]) { x.beginPath(); x.moveTo(px, py + oy); x.lineTo(px + (r() - 0.5) * 6, py + oy + len); x.stroke(); } }
  STRAND = new THREE.CanvasTexture(c); STRAND.wrapS = STRAND.wrapT = THREE.RepeatWrapping; STRAND.colorSpace = THREE.SRGBColorSpace; STRAND.anisotropy = 4;
  return STRAND;
}
function poreTex() {
  if (PORES) return PORES;
  const S = 128; const h = new Float32Array(S * S); const r = rng(5);
  for (let i = 0; i < 2600; i++) { const cx = Math.floor(r() * S), cy = Math.floor(r() * S), d = 0.35 + r() * 0.65; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) h[((cy + dy + S) % S) * S + ((cx + dx + S) % S)] -= d * (dx || dy ? 0.35 : 1); }
  for (let i = 0; i < 90; i++) { let px = r() * S, py = r() * S; const a = r() * 6.28; for (let k = 0; k < 26; k++) { h[(Math.floor(py + S) % S) * S + (Math.floor(px + S) % S)] -= 0.5; px += Math.cos(a + k * 0.05); py += Math.sin(a + k * 0.05); } }
  const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d')!; const im = x.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let xx = 0; xx < S; xx++) {
    const dx = h[y * S + ((xx + 1) % S)] - h[y * S + ((xx + S - 1) % S)], dy = h[((y + 1) % S) * S + xx] - h[((y + S - 1) % S) * S + xx];
    const o = (y * S + xx) * 4; im.data[o] = 128 - dx * 46; im.data[o + 1] = 128 + dy * 46; im.data[o + 2] = 255; im.data[o + 3] = 255;
  }
  x.putImageData(im, 0, 0); PORES = new THREE.CanvasTexture(c); PORES.wrapS = PORES.wrapT = THREE.RepeatWrapping; PORES.repeat.set(13, 21);
  return PORES;
}
function irisMat(color: number) {
  if (IRIS[color]) return IRIS[color];
  const W = 256, H = 256; const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d')!; const r = rng(color);
  const col = new THREE.Color(color); const hex = (k: number) => '#' + col.clone().multiplyScalar(k).getHexString();
  const sc = x.createLinearGradient(0, 0, 0, H); sc.addColorStop(0, '#efe9e0'); sc.addColorStop(0.3, '#ece3d8'); sc.addColorStop(0.55, '#dcc0b4'); sc.addColorStop(1, '#b98c80'); x.fillStyle = sc; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) { x.strokeStyle = `rgba(170,60,50,${0.05 + r() * 0.1})`; x.lineWidth = 0.6; x.beginPath(); let px = r() * W, py = 60 + r() * 60; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (r() - 0.5) * 14; py += 6 + r() * 8; x.lineTo(px, py); } x.stroke(); }
  const y0 = 12, y1 = 41; const ig = x.createLinearGradient(0, y0, 0, y1 + 3); ig.addColorStop(0, hex(0.55)); ig.addColorStop(0.35, hex(1.25)); ig.addColorStop(0.8, hex(0.9)); ig.addColorStop(1, hex(0.25)); x.fillStyle = ig; x.fillRect(0, 0, W, y1 + 3);
  for (let i = 0; i < 420; i++) { const px = r() * W; x.strokeStyle = r() > 0.5 ? `rgba(255,220,170,${0.05 + r() * 0.13})` : `rgba(20,8,2,${0.08 + r() * 0.2})`; x.lineWidth = 0.6 + r(); x.beginPath(); x.moveTo(px, y0 + r() * 4); x.lineTo(px + (r() - 0.5) * 3, y1 - r() * 6); x.stroke(); }
  x.fillStyle = 'rgba(25,12,6,0.55)'; x.fillRect(0, y1 - 1, W, 4); x.fillStyle = '#060404'; x.fillRect(0, 0, W, y0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (IRIS[color] = new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.3 }));
}

// ------------------------------------------------------------------ builder
export function buildHead(spec: HeadSpec, fit: HeadFit): HeadAsset {
  const key = JSON.stringify([spec, fit.height, fit.neckSlim, fit.mentonY]); const hit = CACHE.get(key); if (hit) return hit;
  const lib = LIB!; const n = lib.n; const P = new Float32Array(lib.base); const rnd = rng((spec.seed ?? 1) * 7919 + 13); const lod = spec.lod ?? 1;
  const tri = lib.tri; const skinV = lib.skinV; const male = !spec.female; const adult = spec.age >= 17;
  // ---- 1. age + sex macro, then identity
  for (const [k, w] of Object.entries(ageWeights(spec.age))) applyTarget(P, `macrodetails/caucasian-${male ? 'male' : 'female'}-${k}`, w);
  const idK = spec.idScale ?? 1;
  for (const [k, w] of Object.entries(spec.shape ?? {})) applySym(P, k, w * idK);
  if (spec.vary) {
    applyTarget(P, SHAPES[Math.floor(rnd() * SHAPES.length)], 0.25 + rnd() * 0.4);
    for (const [a, b] of VARY) { const v = (rnd() * 2 - 1) * spec.vary; applySym(P, v < 0 ? a : b, Math.abs(v)); }
  }
  const old = sm(42, 82, spec.age);
  if (old > 0) { applySym(P, 'eyes/@eye-bag-incr', 0.2 + 0.55 * old); applySym(P, 'cheek/@cheek-volume-decr', 0.3 * old); applyTarget(P, 'head/head-age-incr', 0.25 * old); }
  // ---- 2. landmarks (MakeHuman decimetres)
  const cen = (k: string) => { const a = lib.land[k]; const c = [0, 0, 0]; for (const i of a) { c[0] += P[i * 3]; c[1] += P[i * 3 + 1]; c[2] += P[i * 3 + 2]; } return [c[0] / a.length, c[1] / a.length, c[2] / a.length]; };
  const eL = cen('eyeL'), eR = cen('eyeR'), jaw = cen('jJaw'), pivot = cen('jHead'), jNeck = cen('jNeck');
  let eyeRad = 0; for (const i of lib.land.eyeL) eyeRad += Math.hypot(P[i * 3] - eL[0], P[i * 3 + 1] - eL[1], P[i * 3 + 2] - eL[2]); eyeRad /= lib.land.eyeL.length;
  const ey = (eL[1] + eR[1]) / 2, ex = (eL[0] - eR[0]) / 2;
  let crown = -1e9, menton = 1e9, zmin = 1e9, zmax = -1e9, rx = 0;
  for (const i of skinV) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (y > crown) crown = y; if (y > ey) { if (z < zmin) zmin = z; if (z > zmax) zmax = z; } if (y > ey + 0.4 && Math.abs(x) > rx) rx = Math.abs(x); if (Math.abs(x) < 0.2 && z > jaw[2] - 0.45 && y > jaw[1] - 0.4 && y < menton) menton = y; }
  const zc = (zmin + zmax) / 2, H1 = crown - ey;
  const mUp = tmask('mouth/mouth-upperlip-volume-incr'), mLo = tmask('mouth/mouth-lowerlip-volume-incr'), mEar = tmask('ears/@ear-scale-incr'), mCorner = tmask('expr/mouth-corner-puller');
  let cu = -1, cl = -1, bu = 0, bl = 0, cornerI = -1, bc = 0;
  for (const i of skinV) { const x = P[i * 3]; if (Math.abs(x) < 0.06) { if (mUp[i] > bu) { bu = mUp[i]; cu = i; } if (mLo[i] > bl) { bl = mLo[i]; cl = i; } } if (x > 0.1 && mCorner[i] > bc) { bc = mCorner[i]; cornerI = i; } }
  const stomY = cu >= 0 && cl >= 0 ? (P[cu * 3 + 1] + P[cl * 3 + 1]) / 2 : ey - 0.72; const lipZ = cu >= 0 ? P[cu * 3 + 2] : jaw[2];
  const mw = cornerI >= 0 ? P[cornerI * 3] : 0.26; const cornerY = cornerI >= 0 ? P[cornerI * 3 + 1] : stomY;
  let tipZ = -1e9, tipY = ey - 0.4; for (const i of skinV) { const y = P[i * 3 + 1]; if (Math.abs(P[i * 3]) < 0.2 && y > stomY + 0.15 && y < ey && P[i * 3 + 2] > tipZ) { tipZ = P[i * 3 + 2]; tipY = y; } }
  const snY = lerp(tipY, stomY, 0.42);
  let ze = 0, earTop = -1e9, earN = 0, earX = 0; for (const i of skinV) if (P[i * 3] > 0 && mEar[i] > 0.55) { ze += P[i * 3 + 2]; earN++; if (P[i * 3 + 1] > earTop) earTop = P[i * 3 + 1]; if (P[i * 3] > earX) earX = P[i * 3]; }
  ze = earN ? ze / earN : zc - 0.1; if (!earN) { earTop = ey + 0.1; earX = rx; }
  const mBrow = tmask('expr/eyebrows-left-up'); let bwx = 0, bwy = 0, bww = 0; for (const i of skinV) if (mBrow[i] > 0.6) { bwx += P[i * 3] * mBrow[i]; bwy += P[i * 3 + 1] * mBrow[i]; bww += mBrow[i]; }
  const browY = bww ? bwy / bww : ey + 0.22;
  const lidPoly = (name: string) => { const m = tmask(name); const pts: [number, number][] = []; for (const i of skinV) if (m[i] > 0.62) pts.push([P[i * 3], P[i * 3 + 1]]); pts.sort((a, b) => a[0] - b[0]); return pts; };
  // ---- 3. normals + cavity shading
  const N = new Float32Array(n * 3), Lp = new Float32Array(n * 3), cnt = new Float32Array(n); let edge = 0;
  for (let f = 0; f < tri.length; f += 3) {
    const a = tri[f] * 3, b = tri[f + 1] * 3, c = tri[f + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const o of [a, b, c]) { N[o] += nx; N[o + 1] += ny; N[o + 2] += nz; }
    edge += Math.hypot(ux, uy, uz);
    for (const [p, q, r2] of [[a, b, c], [b, c, a], [c, a, b]]) { Lp[p] += P[q] + P[r2] - 2 * P[p]; Lp[p + 1] += P[q + 1] + P[r2 + 1] - 2 * P[p + 1]; Lp[p + 2] += P[q + 2] + P[r2 + 2] - 2 * P[p + 2]; cnt[p / 3] += 2; }
  }
  edge /= tri.length / 3;
  const cav = new Float32Array(n);
  for (const i of skinV) { const o = i * 3; const l = Math.hypot(N[o], N[o + 1], N[o + 2]) || 1; N[o] /= l; N[o + 1] /= l; N[o + 2] /= l; cav[i] = cnt[i] ? ((Lp[o] * N[o] + Lp[o + 1] * N[o + 1] + Lp[o + 2] * N[o + 2]) / cnt[i]) / edge : 0; }
  // ---- 4. region masks
  const hairM = new Float32Array(n), mouM = new Float32Array(n), beaM = new Float32Array(n), lipM = new Float32Array(n);
  const hs = spec.hair; const rec = hs?.recede ?? 0; const YF = ey + H1 * (spec.age < 14 ? 0.56 : 0.6) + rec * 0.08 * H1;
  const hz: [number, number][] = [[-9, ey - 0.64], [-0.5, ey - 0.58], [-0.24, earTop + 0.03], [0.1, earTop + 0.05], [0.16, ey - 0.1], [0.36, ey - 0.1], [0.42, ey + 0.1], [0.72, YF + rec * 0.2 * H1], [0.98, YF], [9, YF]];
  const mSize = spec.mustache?.size ?? 1;
  for (const i of skinV) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], ax = Math.abs(x); const ear = sm(0.4, 0.62, mEar[i]);
    lipM[i] = sm(0.14, 0.5, Math.max(mUp[i], mLo[i])) * sm(lipZ - 0.2, lipZ - 0.08, z);
    const hy = curve(hz, z - ze); hairM[i] = sm(hy - 0.035, hy + 0.085, y) * (1 - ear);
    const front = sm(ze + 0.1, ze + 0.3, z);
    if (spec.mustache) { const top = snY - 0.01, bot = stomY + 0.05 - 0.05 * mSize - 0.07 * mSize * (ax / mw) ** 2; mouM[i] = sm(bot - 0.04, bot + 0.03, y) * (1 - sm(top - 0.035, top + 0.015, y)) * (1 - sm(mw * (0.75 + 0.2 * mSize), mw * (1.0 + 0.25 * mSize), ax)) * front * sm(lipZ - 0.45, lipZ - 0.25, z) * (1 - 0.55 * Math.min(1, (ax / (mw * 1.25)) ** 2)); }
    const yUp = ax < mw * 0.85 ? stomY - 0.15 : lerp(cornerY + 0.04, ey - 0.3, sm(mw * 0.85, earX * 0.92, ax));
    beaM[i] = (1 - sm(yUp - 0.05, yUp + 0.04, y)) * sm(menton - 0.5, menton - 0.28, y) * front * (1 - lipM[i]) * (1 - ear);
  }
  // ---- 5. vertex colours (linear)
  const skin = new THREE.Color(spec.skin ?? 0xd2a078); const col = new Float32Array(n * 3); const tmp = new THREE.Color();
  const lipC = skin.clone().lerp(new THREE.Color(spec.age < 14 ? 0xb4605c : 0x8f4a44), spec.female ? 0.7 : spec.age < 14 ? 0.62 : 0.58 - old * 0.15);
  const blush = new THREE.Color(0xb24a40), shade = new THREE.Color(0x5e3a30), beardSh = new THREE.Color(0x4f5258), inner = new THREE.Color(0x2e1210);
  const hairC = new THREE.Color(hs ? hs.color : 0x1d1512).lerp(new THREE.Color(0xcfcdc6), (hs?.grey ?? 0) * 0.85);
  const mouC = spec.mustache ? new THREE.Color(spec.mustache.color).lerp(new THREE.Color(0xd9d7d0), (spec.mustache.grey ?? 0) * 0.9) : hairC;
  const beaC = spec.beard ? new THREE.Color(spec.beard.color).lerp(new THREE.Color(0xd9d7d0), (spec.beard.grey ?? 0) * 0.9) : hairC;
  const mCheek = tmask('cheek/@cheek-volume-incr'), mNose = tmask('nose/nose-point-width-incr'), mBag = tmask('eyes/@eye-bag-incr'), mLid = tmask('expr/eye-left-closure'), mLidR = tmask('expr/eye-right-closure');
  const young = 1 - sm(10, 30, spec.age); const stub = spec.stubble ?? (male && adult && !spec.beard ? 0.5 : 0);
  for (const i of skinV) {
    const o = i * 3; const z = P[o + 2];
    tmp.copy(skin);
    tmp.lerp(blush, 0.05 + mCheek[i] * (0.1 + young * 0.1) + mNose[i] * 0.07 + sm(0.1, 0.5, mEar[i]) * 0.1);
    tmp.lerp(shade, mBag[i] * (0.1 + old * 0.16) + Math.max(mLid[i], mLidR[i]) * 0.12);
    if (stub) tmp.lerp(beardSh, (beaM[i] + mouM[i] * 0.5) * 0.2 * stub);
    tmp.lerp(lipC, lipM[i]);
    if (hs) tmp.lerp(hairC, hairM[i] * (hs.style === 'cropped' ? 0.8 : 0.9));
    if (spec.mustache) tmp.lerp(mouC, mouM[i] * 0.75);
    if (spec.beard) tmp.lerp(beaC, beaM[i] * 0.8);
    const cv = Math.max(-0.14, Math.min(0.55, cav[i])); tmp.multiplyScalar(1 - cv * 0.62);
    if (Math.abs(P[o]) < mw * 0.9 && Math.abs(P[o + 1] - stomY) < 0.3 && z < lipZ - 0.2 && z > lipZ - 1.0) tmp.copy(inner);
    col[o] = tmp.r; col[o + 1] = tmp.g; col[o + 2] = tmp.b;
  }
  // ---- 6. fit into the body's bind space
  const s = fit.height / (crown - menton); const ax0 = 0, ay0 = fit.mentonY - s * (menton - pivot[1]), az0 = fit.neckZ - s * (jNeck[2] - pivot[2]);
  const nk = lib.neck; const wS = new Float32Array(n), wN = new Float32Array(n), wH = new Float32Array(n);
  for (const i of skinV) { const n1 = nk[i * 4] / 255, n2 = nk[i * 4 + 1] / 255, n3 = nk[i * 4 + 2] / 255, rest = nk[i * 4 + 3] / 255; let a = rest + n1 * 0.75, b = n1 * 0.25 + n2 + n3 * 0.5, c = Math.max(0, 1 - n1 - n2 - n3 - rest) + n3 * 0.5; const t = a + b + c || 1; a /= t; b /= t; c /= t; wS[i] = a; wN[i] = b; wH[i] = c; }
  const B = (i: number, out: number[], dx = 0, dy = 0, dz = 0) => {
    let x = P[i * 3] + dx, z = P[i * 3 + 2] + dz; const y = P[i * 3 + 1] + dy;
    if (fit.neckSlim < 1) { const f = 1 - (1 - fit.neckSlim) * (wS[i] + wN[i]); x *= f; z = jNeck[2] + (z - jNeck[2]) * f; }
    out.push(ax0 + s * (x - pivot[0]), ay0 + s * (y - pivot[1]), az0 + s * (z - pivot[2]));
  };
  const V3 = (p: number[]) => { const o: number[] = []; const i0 = -1; void i0; o.push(ax0 + s * (p[0] - pivot[0]), ay0 + s * (p[1] - pivot[1]), az0 + s * (p[2] - pivot[2])); return new THREE.Vector3(o[0], o[1], o[2]); };
  // ---- 7. skin mesh (decal UV on the front, neutral texel on the back)
  const X0 = -1.05, X1 = 1.05, Y0 = menton - 1.0, Y1 = crown + 0.1;
  const map = new Int32Array(n * 2).fill(-1); const pos: number[] = [], nor: number[] = [], cl3: number[] = [], uv: number[] = [], si: number[] = [], sw: number[] = [], idx: number[] = [], origOf: number[] = [];
  const rv = (i: number, back: number) => {
    const k = i * 2 + back; if (map[k] >= 0) return map[k]; const id = origOf.length; map[k] = id; origOf.push(i);
    B(i, pos); nor.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); cl3.push(col[i * 3], col[i * 3 + 1], col[i * 3 + 2]);
    if (back) uv.push(0.998, 0.002); else uv.push((P[i * 3] - X0) / (X1 - X0), (P[i * 3 + 1] - Y0) / (Y1 - Y0));
    si.push(fit.bones[0], fit.bones[1], fit.bones[2], 0); sw.push(wS[i], wN[i], wH[i], 0); return id;
  };
  for (let f = 0; f < tri.length; f += 3) { const a = tri[f], b = tri[f + 1], c = tri[f + 2]; const back = (P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3 < ze + 0.12 ? 1 : 0; idx.push(rv(a, back), rv(b, back), rv(c, back)); }
  const morphsFor = (orig: number[]) => MORPHS.map((m) => { const d = lib.expr[m]; const a = new Float32Array(orig.length * 3); for (let i = 0; i < orig.length; i++) { const o = orig[i] * 3; a[i * 3] = d[o] * s; a[i * 3 + 1] = d[o + 1] * s; a[i * 3 + 2] = d[o + 2] * s; } const at = new THREE.Float32BufferAttribute(a, 3); at.name = m; return at; });
  const skinGeo = new THREE.BufferGeometry();
  skinGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); skinGeo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); skinGeo.setAttribute('color', new THREE.Float32BufferAttribute(cl3, 3));
  skinGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); skinGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); skinGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  skinGeo.setIndex(idx); skinGeo.morphAttributes.position = morphsFor(origOf); skinGeo.morphTargetsRelative = true;
  // ---- 8. painted face decal
  let decal: THREE.Texture | null = null;
  {
    const W = lod === 0 ? 768 : lod === 1 ? 384 : 192, Hh = Math.round((W * (Y1 - Y0)) / (X1 - X0)); const K = W / (X1 - X0); const u = W / 768;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = Hh; const c = cv.getContext('2d')!; c.lineCap = 'round'; c.lineJoin = 'round';
    const px = (x: number) => (x - X0) * K, py = (y: number) => (Y1 - y) * K; const css = (cc: THREE.Color, a: number) => { const q = cc.clone().convertLinearToSRGB(); return `rgba(${Math.round(q.r * 255)},${Math.round(q.g * 255)},${Math.round(q.b * 255)},${a.toFixed(3)})`; };
    const path = (pts: [number, number][], w: number, style: string) => { c.strokeStyle = style; c.lineWidth = w; c.beginPath(); c.moveTo(px(pts[0][0]), py(pts[0][1])); for (let i = 1; i < pts.length - 1; i++) c.quadraticCurveTo(px(pts[i][0]), py(pts[i][1]), px((pts[i][0] + pts[i + 1][0]) / 2), py((pts[i][1] + pts[i + 1][1]) / 2)); const l = pts[pts.length - 1]; c.lineTo(px(l[0]), py(l[1])); c.stroke(); };
    const crease = (pts: [number, number][], a: number, w = 1.5) => { if (a <= 0.01) return; path(pts, w * u, `rgba(84,42,30,${Math.min(0.6, a).toFixed(3)})`); path(pts.map(([x, y]) => [x, y - 0.012] as [number, number]), w * u, `rgba(255,232,210,${Math.min(0.3, a * 0.45).toFixed(3)})`); };
    // mottling
    for (let i = 0; i < (lod === 0 ? 150 : 60); i++) { const x = (rnd() * 2 - 1) * 0.8, y = lerp(menton - 0.2, crown - 0.3, rnd()), r = (0.06 + rnd() * 0.18) * K; const g = c.createRadialGradient(px(x), py(y), 0, px(x), py(y), r); const a = 0.045 + rnd() * 0.05; const t = rnd(); g.addColorStop(0, t < 0.45 ? `rgba(178,66,54,${a})` : t < 0.75 ? `rgba(120,82,44,${a})` : `rgba(255,226,196,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(px(x) - r, py(y) - r, r * 2, r * 2); }
    // age lines (grow in with the years; the geometry carries the larger folds)
    const af = sm(30, 76, spec.age), sx2 = [1, -1];
    for (let k = 0; k < 4; k++) { const y = ey + 0.4 + k * 0.125, ph = rnd() * 6; crease([-0.56, -0.3, 0, 0.3, 0.56].map((x) => [x, y + Math.sin(x * 5 + ph) * 0.012 - Math.abs(x) * 0.05] as [number, number]), (0.42 - k * 0.04) * af); }
    for (const sx of sx2) {
      crease([[sx * 0.07, browY - 0.06], [sx * 0.085, browY + 0.07]], 0.36 * af, 1.3);
      for (const [a0, l] of [[0.3, 0.17], [-0.05, 0.19], [-0.45, 0.16]]) crease([[sx * (ex + 0.21), ey + 0.005 + a0 * 0.05], [sx * (ex + 0.21 + l * Math.cos(a0)), ey + l * Math.sin(a0)]], 0.4 * af, 1.1);
      crease([[sx * (ex - 0.14), ey - 0.1], [sx * ex, ey - 0.155], [sx * (ex + 0.17), ey - 0.1]], 0.3 * af + 0.04);
      crease([[sx * 0.2, snY + 0.1], [sx * (mw + 0.07), cornerY + 0.1], [sx * (mw + 0.11), cornerY - 0.08]], 0.1 + 0.34 * af, 1.7);
      crease([[sx * (mw + 0.02), cornerY - 0.03], [sx * (mw + 0.05), cornerY - 0.22]], 0.3 * af * af, 1.4);
    }
    for (let k = 0; k < 2; k++) crease([[-0.42, menton - 0.42 - k * 0.2], [0, menton - 0.47 - k * 0.2], [0.42, menton - 0.42 - k * 0.2]], 0.24 * af, 1.4);
    // stubble
    if (stub > 0 && adult) { c.fillStyle = 'rgba(40,38,42,0.5)'; const dots = lod === 0 ? 5200 : 1500; for (let i = 0; i < dots; i++) { const x = (rnd() * 2 - 1) * 0.72, y = lerp(menton - 0.22, snY, rnd()), ax = Math.abs(x); const yUp = ax < mw * 0.85 ? snY - 0.02 : lerp(cornerY + 0.04, ey - 0.3, sm(mw * 0.85, 0.78, ax)); if (y > yUp || (ax < mw && Math.abs(y - stomY) < 0.07)) continue; c.globalAlpha = (0.16 + rnd() * 0.3) * stub; c.fillRect(px(x), py(y), u * (0.9 + rnd()), u * (0.9 + rnd())); } c.globalAlpha = 1; }
    // lash line + lower lid, drawn along the real lid margin
    for (const nm of ['expr/eye-left-closure', 'expr/eye-right-closure']) { const pts = lidPoly(nm); if (pts.length > 3) { path(pts, (spec.female ? 2.6 : 2.0) * u, `rgba(22,12,8,${spec.female ? 0.8 : 0.62})`); } }
    for (const sx of sx2) path([[sx * (ex - 0.13), ey - 0.045], [sx * ex, ey - 0.078], [sx * (ex + 0.15), ey - 0.04]], 1.1 * u, 'rgba(60,28,22,0.28)');
    // lip line and fine lip texture
    path([[-mw, cornerY], [-mw * 0.5, stomY - 0.006], [0, stomY + 0.004], [mw * 0.5, stomY - 0.006], [mw, cornerY]], 1.7 * u, 'rgba(58,22,20,0.5)');
    for (let i = 0; i < 46; i++) { const x = (rnd() * 2 - 1) * mw * 0.85, y = stomY + (rnd() - 0.5) * 0.14; path([[x, y], [x + (rnd() - 0.5) * 0.01, y + 0.03]], 0.8 * u, 'rgba(70,20,20,0.12)'); }
    // eyebrows: individual hairs following the brow's growth directions
    const bcol = new THREE.Color(spec.browColor ?? hs?.color ?? 0x1d1512), bgrey = new THREE.Color(0xdedcd6); const fs = Math.min(1.08, ex / 0.308) * (adult ? 1 : 0.88); const th0 = 0.11 * fs * (spec.browThick ?? (male ? (adult ? 1 : 0.5) : adult ? 0.6 : 0.45)); const tail = 0.035 + (spec.shape?.['eyebrows/eyebrows-angle-down'] ?? 0) * 0.12 * idK;
    const bxy = (t: number): [number, number] => [ex + lerp(-0.19, adult ? 0.27 : 0.23, t) * fs, browY - 0.02 + 0.05 * Math.sin(Math.min(1, t / 0.62) * Math.PI * 0.5) - tail * sm(0.6, 1, t)];
    for (const sx of sx2) {
      c.filter = 'blur(' + (1.6 * u).toFixed(1) + 'px)'; path([0.06, 0.3, 0.55, 0.8, 0.95].map((t) => { const [x, y] = bxy(t); return [sx * x, y] as [number, number]; }), th0 * K * 0.62, css(bcol.clone().lerp(bgrey, (spec.browGrey ?? 0) * 0.7), 0.46)); c.filter = 'none';
      const hairs = Math.round((lod === 0 ? 440 : lod === 1 ? 190 : 80) * (spec.browThick ?? 1));
      for (let i = 0; i < hairs; i++) {
        const t = rnd() ** 0.9, a = (rnd() + rnd() - 1); const [x, y0] = bxy(t); const th = th0 * (1 - 0.6 * t); const y = y0 + a * th * 0.5;
        let ang = t < 0.35 ? lerp(1.3, 0.2, sm(0, 0.35, t)) : lerp(0.2, -0.35, sm(0.55, 1, t)); ang -= a * 0.45; const len = (0.05 + rnd() * 0.045) * (1 - 0.3 * t) * fs;
        const g2 = rnd() < (spec.browGrey ?? 0); c.strokeStyle = css(g2 ? bgrey.clone().multiplyScalar(0.8 + rnd() * 0.2) : bcol.clone().multiplyScalar(0.7 + rnd() * 0.6), (0.5 + rnd() * 0.42) * (adult ? 1 : 0.7)); c.lineWidth = Math.max(0.75, (1.2 + rnd() * 0.9) * u);
        c.beginPath(); c.moveTo(px(sx * x), py(y)); c.lineTo(px(sx * (x + Math.cos(ang) * len)), py(y + Math.sin(ang) * len)); c.stroke();
      }
    }
    decal = new THREE.CanvasTexture(cv); decal.colorSpace = THREE.SRGBColorSpace; decal.anisotropy = 4;
  }
  const skinMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, map: decal, roughness: 0.5 + old * 0.06, metalness: 0, sheen: 0.4, sheenRoughness: 0.5, sheenColor: new THREE.Color(0.55, 0.36, 0.3), specularIntensity: 0.5, normalMap: lod < 2 ? poreTex() : null, normalScale: new THREE.Vector2(0.34 + old * 0.12, 0.34 + old * 0.12) });
  skinMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '').replace('#include <color_fragment>', '#include <color_fragment>\n#ifdef USE_MAP\n\tvec4 faceDecal = texture2D( map, vMapUv );\n\tdiffuseColor.rgb = mix( diffuseColor.rgb, faceDecal.rgb, faceDecal.a );\n#endif'); };
  skinMat.customProgramCacheKey = () => 'skin-face-decal';
  // ---- 9. hair / moustache / beard shells, lashes
  const parts: HeadAsset['parts'] = [];
  const shell = (mask: Float32Array, layers: number, lenOf: (i: number) => number, dirOf: (i: number, out: number[]) => void, base: THREE.Color, grey: number, uvOf: (i: number) => [number, number], rough: number) => {
    const used: number[] = []; const id = new Int32Array(n).fill(-1); for (const i of skinV) if (mask[i] > 0.02) { id[i] = used.length; used.push(i); }
    if (!used.length) return; const m = used.length; const p: number[] = [], nn: number[] = [], cc: number[] = [], uu: number[] = [], ix: number[] = [], orig: number[] = []; const d = [0, 0, 0]; const white = new THREE.Color(0xe4e2dc);
    const tone = used.map(() => { const g = rnd() < grey; const k = 0.78 + rnd() * 0.44; const w = g ? 0.72 : 0; return [(base.r + (white.r - base.r) * w) * k, (base.g + (white.g - base.g) * w) * k, (base.b + (white.b - base.b) * w) * k]; });
    for (let l = 1; l <= layers; l++) {
      const f = l / layers;
      used.forEach((i, j) => { dirOf(i, d); const len = lenOf(i) * f; B(i, p, d[0] * len, d[1] * len, d[2] * len); nn.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); const t = tone[j]; const sh = 0.72 + 0.28 * f; cc.push(t[0] * sh, t[1] * sh, t[2] * sh, Math.pow(mask[i], 0.7) * (1.08 - 0.5 * f)); const q = uvOf(i); uu.push(q[0], q[1]); orig.push(i); });
      for (let t = 0; t < tri.length; t += 3) { const a = id[tri[t]], b = id[tri[t + 1]], c = id[tri[t + 2]]; if (a < 0 || b < 0 || c < 0) continue; const o = (l - 1) * m; ix.push(o + a, o + b, o + c); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cc, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uu, 2));
    g.setIndex(ix); g.morphAttributes.position = morphsFor(orig); g.morphTargetsRelative = true;
    parts.push({ geo: g, mat: new THREE.MeshStandardMaterial({ map: strandTex(), vertexColors: true, alphaTest: 0.5, alphaToCoverage: true, roughness: rough, side: THREE.DoubleSide }), shadow: true });
  };
  const L = lod === 0 ? 5 : lod === 1 ? 3 : 2;
  if (hs && hs.style !== 'painted') {
    const top = (i: number) => sm(ey + 0.45 * H1, crown - 0.12, P[i * 3 + 1]);
    const lenOf = (i: number) => { const t = top(i), m = Math.sqrt(hairM[i]); if (hs.style === 'cropped') return 0.05 * m; if (hs.style === 'short') return (0.07 + 0.1 * t) * m; return (0.08 + 0.17 * t + 0.07 * t * sm(ze + 0.5, ze + 1.2, P[i * 3 + 2])) * m; };
    const dirOf = (i: number, out: number[]) => { const t = top(i); const bx = 0, by = hs.style === 'swept' ? 0.12 * t - 0.3 * (1 - t) : -0.15 * (1 - t), bz = hs.style === 'swept' ? -0.5 * t - 0.25 * (1 - t) : -0.1; const x = N[i * 3] + bx, y = N[i * 3 + 1] + by, z = N[i * 3 + 2] + bz; const l = Math.hypot(x, y, z) || 1; out[0] = x / l; out[1] = y / l; out[2] = z / l; };
    shell(hairM, hs.style === 'cropped' ? Math.max(2, L - 1) : L + 1, lenOf, dirOf, new THREE.Color(hs.color), hs.grey ?? 0, (i) => [(Math.abs(Math.atan2(P[i * 3], P[i * 3 + 2] - (zc - 0.15))) / Math.PI) * 14, P[i * 3 + 1] * 1.25], 0.55);
  }
  const hang = (k: number) => (i: number, out: number[]) => { const x = N[i * 3] * (1 - k) + Math.sign(P[i * 3]) * 0.12 * k, y = N[i * 3 + 1] * (1 - k) - k, z = N[i * 3 + 2] * (1 - k) + 0.16 * k; const l = Math.hypot(x, y, z) || 1; out[0] = x / l; out[1] = y / l; out[2] = z / l; };
  if (spec.mustache) shell(mouM, L + 1, (i) => (0.04 + 0.05 * mSize) * Math.sqrt(mouM[i]) * (1 - 0.45 * Math.min(1, (Math.abs(P[i * 3]) / (1.2 * mw)) ** 2)), hang(0.5), new THREE.Color(spec.mustache.color), spec.mustache.grey ?? 0, (i) => [P[i * 3] * 4.2, P[i * 3 + 1] * 2.4], 0.6);
  if (spec.beard) { const bl2 = spec.beard.length ?? 0.2; const chinW = (i: number) => sm(0.8, 0.15, Math.abs(P[i * 3])) * sm(stomY, menton, P[i * 3 + 1]); shell(beaM, bl2 > 0.3 ? L + 4 : L + 1, (i) => bl2 * (0.4 + 0.6 * chinW(i)) * Math.sqrt(beaM[i]), (i, out) => hang(0.3 + 0.4 * chinW(i))(i, out), new THREE.Color(spec.beard.color), spec.beard.grey ?? 0, (i) => [P[i * 3] * 4.2, P[i * 3 + 1] * 2.0], 0.62); }
  if (LASH_STRIPS && lod < 2) {
    const used: number[] = []; const id = new Int32Array(n).fill(-1); const ix: number[] = []; const p: number[] = [];
    for (let k = 0; k < lib.lash.length; k++) { const i = lib.lash[k]; if (id[i] < 0) { id[i] = used.length; used.push(i); B(i, p); } ix.push(id[i]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); g.morphAttributes.position = morphsFor(used); g.morphTargetsRelative = true;
    LASHMAT ??= new THREE.MeshStandardMaterial({ color: 0x0e0906, roughness: 0.7, side: THREE.DoubleSide, transparent: true, opacity: 0.55, depthWrite: false });
    parts.push({ geo: g, mat: LASHMAT, shadow: false });
  }
  const asset: HeadAsset = {
    skinGeo, skinMat, parts, eyes: [V3(eL), V3(eR)], eyeR: eyeRad * s, eyeMat: irisMat(spec.eye ?? 0x3b2414),
    center: V3([0, (crown + menton) / 2, zc]), R: ((crown - menton) / 2 / 1.06) * s, rx: rx * s, rz: ((zmax - zmin) / 2) * s, crownY: ay0 + s * (crown - pivot[1]), mentonY: fit.mentonY, earX: earX * s, earZ: az0 + s * (ze - pivot[2]), s,
  };
  void bwx; CACHE.set(key, asset); return asset;
}
