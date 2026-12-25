// Animation manager — rigged, skinned, clothed characters.
//
// Body: CC0 Mesh2Motion human (66-bone skeleton) cloned with SkeletonUtils.
// Clothing is real geometry, not paint: a tunic, sleeves, sash, trousers, shoes and a skirt are lofted
// along the skeleton (radii measured from the base mesh itself), skinned to the same bones, given pleats
// and a shared cloth wrinkle normal map, and merged into ONE SkinnedMesh per character.
// The head is sculpted from many parts (skull, jaw, cheeks, nose bridge, lids, lashes, lips, ears,
// layered hair) and merged into one mesh attached to the head bone.
// Motion: real CC0 animation clips through an AnimationMixer evaluated deterministically from film time;
// breathing, weight shift, hand micro-motion, look-at and pose overrides are applied AFTER the mixer on
// top of a base pose that is restored for every bone every frame, so nothing accumulates (no head shake).
import * as THREE from 'three';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const S = Math.sin, PI = Math.PI;
export const sm = (x: number) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
export type Pose = Record<string, any>;

// ------------------------------------------------------------------ library
let BASE: THREE.Object3D | null = null; let BASE_GEO: THREE.BufferGeometry | null = null;
const SRC: Record<string, THREE.AnimationClip> = {};
let HORSE: THREE.Object3D | null = null;
let HEAD_C = new THREE.Vector3(0, 1.6, 0.03), HEAD_R = 0.115;
let BP: Record<string, THREE.Vector3> = {};      // bone positions in bind (mesh) space
let BI: Record<string, number> = {};             // bone index in every clone's skeleton
let RAD: Record<string, [number, number]> = {};  // measured radius (x, z) around each bone
let GAR: Record<string, THREE.BufferGeometry> = {}; // cached garment geometry variants
let WRINKLE: THREE.Texture | null = null; let WEAVE: THREE.Texture | null = null;

const CLIPS: Record<string, { src: string; hold?: number; bend?: number; rate?: number }> = {
  stand: { src: 'idle-subtle' }, walk: { src: 'walk' }, walkF: { src: 'walk-female' }, walkHoldR: { src: 'walk' }, walkHoldUp: { src: 'walk' }, carry: { src: 'walk-carry' },
  sitFloor: { src: 'meditate', rate: 0.5 }, sitFloorRead: { src: 'meditate', bend: 0.45, rate: 0.4 }, sitFloorWrite: { src: 'fixing-kneeling' },
  sitChair: { src: 'sitting-idle' }, sitChairWrite: { src: 'sitting-writing' }, sitChairRead: { src: 'sitting-idle', bend: 0.5 }, sitChairThink: { src: 'sitting-talking', rate: 0.6 }, sitChairTired: { src: 'sitting-idle', bend: 0.75, rate: 0.5 },
  writeWall: { src: 'knock', rate: 0.6 }, teach: { src: 'idle-talking' }, showCard: { src: 'idle-talking', rate: 0.7 }, pointUp: { src: 'idle-talking', rate: 0.8 },
  plaster: { src: 'hammering', rate: 0.7 }, stir: { src: 'interact' }, lookHands: { src: 'idle-listening', bend: 0.55 }, welcome: { src: 'greeting', rate: 0.8 },
  kneel: { src: 'kneel', hold: 2.85 }, readStand: { src: 'idle-lantern', bend: 0.35 }, clap: { src: 'clapping' }, sleep: { src: 'sleeping', rate: 0.4 }, listen: { src: 'idle-listening' },
};
const BONE_ALIAS: Record<string, string> = { spine: 'spine_01', chest: 'spine_03', armL: 'upperarm_l', armR: 'upperarm_r', foreL: 'lowerarm_l', foreR: 'lowerarm_r', handL: 'hand_l', handR: 'hand_r', hips: 'pelvis', head: 'head', neck: 'neck_01' };

export async function loadCharacterLibrary(load: (url: string) => Promise<any>, urls: Record<string, string>) {
  const jobs: Promise<void>[] = [];
  for (const [path, url] of Object.entries(urls)) {
    const name = path.split('/').pop()!.replace('.glb', '');
    jobs.push(load(url).then((g: any) => {
      if (name === 'human') BASE = g.scene; else if (name === 'horse') HORSE = g.scene;
      else if (name.startsWith('anim_')) {
        const c = g.animations[0] as THREE.AnimationClip;
        c.tracks = c.tracks.filter((t) => t.name.endsWith('.quaternion') || t.name === 'pelvis.position' || (name === 'anim_horse-walk' && t.name.startsWith('hips') && t.name.endsWith('.position')));
        SRC[name.slice(5)] = c;
      }
    }).catch((e: any) => console.warn('character asset failed', name, e)));
  }
  await Promise.all(jobs);
  if (BASE) prepareBase(BASE);
}

/** measure the base mesh, remember bone bind positions, and build the shared cloth wrinkle normal map */
function prepareBase(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  let sk!: THREE.SkinnedMesh; root.traverse((o: any) => { if (o.isSkinnedMesh) sk = o; });
  const geo = sk.geometry.clone(); const bones = sk.skeleton.bones;
  const pos = geo.attributes.position, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight; const n = pos.count;
  const uv = new Float32Array(n * 2); const reg = new Uint8Array(n); const hb = new THREE.Box3(); const v = new THREE.Vector3();
  bones.forEach((b, i) => { BP[b.name] = sk.worldToLocal(b.getWorldPosition(new THREE.Vector3()).clone()); BI[b.name] = i; RAD[b.name] = [0.02, 0.02]; });
  // bone axes: from each bone toward its main child (the child owning the most vertices)
  const counts: Record<string, number> = {};
  const domOf = new Int32Array(n);
  for (let i = 0; i < n; i++) { let best = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } } domOf[i] = best; const bn = bones[best].name; counts[bn] = (counts[bn] || 0) + 1; }
  const AXIS: Record<string, [THREE.Vector3, THREE.Vector3]> = {};
  const SPINESET = new Set(['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head']);
  for (const b of bones) {
    const p0 = BP[b.name]!; let p1: THREE.Vector3 | null = null; let bc = -1;
    for (const ch of b.children) { const cn = ch.name; if (!BP[cn] || cn.endsWith('_leaf')) continue; const cc = counts[cn] || 0; if (cc > bc) { bc = cc; p1 = BP[cn]!; } }
    if (!p1) p1 = p0.clone().add(new THREE.Vector3(0, 0.1, 0));
    AXIS[b.name] = [p0, p1];
  }
  const cp = new THREE.Vector3(), dv = new THREE.Vector3(), ab = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const best = domOf[i];
    const b = bones[best].name; v.fromBufferAttribute(pos, i); const y = v.y;
    const [p0, p1] = AXIS[b];
    ab.subVectors(p1, p0); const t = THREE.MathUtils.clamp(v.clone().sub(p0).dot(ab) / Math.max(1e-9, ab.lengthSq()), 0, 1);
    cp.copy(p0).addScaledVector(ab, t); dv.subVectors(v, cp);
    const rec = RAD[b];
    if (SPINESET.has(b)) { rec[0] = Math.max(rec[0], Math.abs(dv.x)); rec[1] = Math.max(rec[1], Math.abs(dv.z)); }
    else { const d = dv.length(); rec[0] = Math.max(rec[0], d); rec[1] = rec[0]; }
    let r = 1; // 1 robe, 2 shirt, 3 sash, 4 trousers, 5 shoes, 0 skin
    if (b === 'head' || b === 'head_leaf') { r = 0; hb.expandByPoint(v); }
    else if (b === 'neck_01') r = y > 1.5 ? 0 : 2;
    else if (b.startsWith('hand') || /^(index|middle|pinky|ring|thumb)/.test(b)) r = 0;
    else if (b.startsWith('foot') || b.startsWith('ball')) r = 5;
    else if (b.startsWith('thigh') || b.startsWith('calf')) r = 4;
    else if (b === 'pelvis') r = y < 0.88 ? 4 : 1;
    if ((b === 'spine_01' || b === 'pelvis' || b === 'spine_02') && y > 0.93 && y < 1.02) r = 3;
    if (b === 'spine_03' && y > 1.38 && Math.abs(v.x) < 0.06 && v.z > 0) r = 2;
    if (b.startsWith('lowerarm') && Math.abs(v.x) > 0.71) r = 2;
    reg[i] = r; uv[i * 2] = (r + 0.5) / 8; uv[i * 2 + 1] = 0.5;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.userData.reg = reg;
  BASE_GEO = geo; hb.getCenter(HEAD_C); const hs = hb.getSize(v); HEAD_R = Math.max(hs.x, hs.z) * 0.5 * 1.06;
  // wrinkle normal map (shared by every cloth garment)
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!;
  x.fillStyle = 'rgb(128,128,255)'; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 90; i++) { // soft folds
    const yy = Math.random() * 128; const w = 2 + Math.random() * 7; const g = Math.random();
    const gr = x.createLinearGradient(0, yy - w, 0, yy + w); gr.addColorStop(0, 'rgba(128,128,255,0)'); gr.addColorStop(0.5, `rgba(${g > 0.5 ? 170 : 90},128,255,0.55)`); gr.addColorStop(1, 'rgba(128,128,255,0)');
    x.fillStyle = gr; x.fillRect(0, yy - w, 128, w * 2);
  }
  for (let i = 0; i < 4; i++) { x.fillStyle = 'rgba(150,128,255,0.18)'; x.fillRect(i * 32, 0, 1.5, 128); } // seams
  WRINKLE = new THREE.CanvasTexture(c); WRINKLE.wrapS = WRINKLE.wrapT = THREE.RepeatWrapping; WRINKLE.repeat.set(3, 3);
  const wc = document.createElement('canvas'); wc.width = wc.height = 128; const wx = wc.getContext('2d')!;
  wx.fillStyle = '#f4f4f4'; wx.fillRect(0, 0, 128, 128);
  for (let yy = 0; yy < 128; yy += 3) { wx.fillStyle = 'rgba(120,120,120,0.16)'; wx.fillRect(0, yy, 128, 1); }
  for (let xx = 0; xx < 128; xx += 3) { wx.fillStyle = 'rgba(150,150,150,0.10)'; wx.fillRect(xx, 0, 1, 128); }
  for (let i = 0; i < 900; i++) { wx.fillStyle = `rgba(90,90,90,${0.05 + Math.random() * 0.1})`; wx.fillRect(Math.random() * 128, Math.random() * 128, 2, 1); }
  WEAVE = new THREE.CanvasTexture(wc); WEAVE.wrapS = WEAVE.wrapT = THREE.RepeatWrapping; WEAVE.repeat.set(4, 4); WEAVE.colorSpace = THREE.SRGBColorSpace;
  for (const k of ['long', 'short']) GAR[k] = buildGarments(k === 'long');
  for (const k of ['long', 'short']) GAR[k] = transferSkin(GAR[k]);
}

/** Copy skin weights and the clothing region from the nearest body vertex, so a garment deforms
 *  exactly like the body surface it covers (no more cloth flying to wrong bones). */
const _grid = new Map<string, number[]>();
function transferSkin(gar: THREE.BufferGeometry): THREE.BufferGeometry {
  const bp = BASE_GEO!.attributes.position, bsi = BASE_GEO!.attributes.skinIndex as THREE.BufferAttribute, bsw = BASE_GEO!.attributes.skinWeight as THREE.BufferAttribute;
  const reg = BASE_GEO!.userData.reg as Uint8Array; const CELL = 0.05;
  _grid.clear();
  const key = (x: number, y: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)},${Math.floor(z / CELL)}`;
  for (let i = 0; i < bp.count; i++) { const k = key(bp.getX(i), bp.getY(i), bp.getZ(i)); const a = _grid.get(k); if (a) a.push(i); else _grid.set(k, [i]); }
  const gp = gar.attributes.position; const n = gp.count;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), rg = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = gp.getX(i), y = gp.getY(i), z = gp.getZ(i);
    let best = -1, bd = 1e9;
    outer: for (let r = 0; r <= 8; r++) {
      for (let ix = -r; ix <= r; ix++) for (let iy = -r; iy <= r; iy++) for (let iz = -r; iz <= r; iz++) {
        if (r > 0 && Math.max(Math.abs(ix), Math.abs(iy), Math.abs(iz)) !== r) continue;
        const cell = _grid.get(`${Math.floor(x / CELL) + ix},${Math.floor(y / CELL) + iy},${Math.floor(z / CELL) + iz}`);
        if (!cell) continue;
        for (const vi of cell) { const dx = bp.getX(vi) - x, dy = bp.getY(vi) - y, dz = bp.getZ(vi) - z; const d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; best = vi; } }
      }
      if (best >= 0 && bd < (r * CELL) * (r * CELL)) break outer;
      if (best >= 0 && r >= 2) break outer;
    }
    if (best < 0) best = 0;
    for (let m = 0; m < 4; m++) { si[i * 4 + m] = bsi.getComponent(best, m); sw[i * 4 + m] = bsw.getComponent(best, m); }
    rg[i] = reg[best];
  }
  gar.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  gar.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  gar.setAttribute('aRegion', new THREE.BufferAttribute(rg, 1));
  gar.deleteAttribute('normal');
  const merged = mergeVertices(gar, 1e-4); merged.computeVertexNormals();
  return merged;
}
// ------------------------------------------------------------------ skinned garment lofting
type Ring = { p: THREE.Vector3; n: THREE.Vector3; b: THREE.Vector3; r: [number, number]; w: [number, number][] };
function frameAt(p: THREE.Vector3, tan: THREE.Vector3, out: Ring, r: [number, number], w: [number, number][]) {
  const t = tan.clone().normalize(); const ref = Math.abs(t.y) > 0.8 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const n = new THREE.Vector3().crossVectors(ref, t).normalize(); const b = new THREE.Vector3().crossVectors(t, n).normalize();
  out.p = p.clone(); out.n = n; out.b = b; out.r = r; out.w = w;
}
function loft(rings: Ring[], seg: number, pleat: number, pleatK: number, close: boolean): THREE.BufferGeometry {
  const R = rings.length; const posArr: number[] = [], norArr: number[] = [], idx: number[] = [], col: number[] = [], si: number[] = [], sw: number[] = [], uvArr: number[] = [];
  const key = (a: number, b: number) => a * 1000 + b;
  const map = new Map<number, number>();
  const P = new THREE.Vector3();
  for (let i = 0; i < R; i++) for (let j = 0; j <= seg; j++) {
    const a = (j / seg) * PI * 2; const rg = rings[i];
    const fold = 1 + pleat * S(pleatK * a + i * 0.7) + pleat * 0.5 * S(pleatK * 2 * a);
    P.copy(rg.p).addScaledVector(rg.n, Math.cos(a) * rg.r[0] * fold).addScaledVector(rg.b, S(a) * rg.r[1] * fold);
    const k = key(i, j % (seg + 1)); let id = map.get(k);
    if (id === undefined) { id = posArr.length / 3; map.set(k, id); posArr.push(P.x, P.y, P.z); norArr.push(0, 1, 0); col.push(1, 1, 1); si.push(0, 0, 0, 0); sw.push(0, 0, 0, 0); uvArr.push((j / seg) * 3, i * 1.5); }
    const w = rg.w; let tw = 0; for (const [, v] of w) tw += v;
    if (tw <= 0) { si[id * 4] = BI['pelvis'] ?? 0; sw[id * 4] = 1; }
    else for (let m = 0; m < 4; m++) { const b = w[m]; if (b) { si[id * 4 + m] = b[0]; sw[id * 4 + m] = b[1] / tw; } }
  }
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < seg; j++) {
    const a = map.get(key(i, j))!, b = map.get(key(i, j + 1))!, c = map.get(key(i + 1, j + 1))!, d = map.get(key(i + 1, j))!;
    if (close) idx.push(a, b, c, a, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norArr, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
function weightsFor(bones: string[], at: number, half = 0.16): [number, number][] {
  const out: [number, number][] = [];
  const i = Math.max(0, Math.min(bones.length - 1, Math.round(at)));
  for (let k = -1; k <= 1; k++) {
    const j = Math.max(0, Math.min(bones.length - 1, i + k));
    const bi = BI[bones[j]]; if (bi === undefined) continue;
    const d = Math.abs(at - j); if (d > half && j !== i) continue;
    const w = j === i ? 1 : 1 - d / Math.max(half, 1e-4);
    out.push([bi, Math.max(0.02, w)]);
  }
  if (!out.length && bones.length) { const bi = BI[bones[i]]; if (bi !== undefined) out.push([bi, 1]); }
  return out;
}
/** tube along a chain of bones (limbs); radii measured from the base mesh + offset */
function limbTube(bones: string[], off: number, taper = 1, seg = 14, pleat = 0.05, endScale = 0.85): THREE.BufferGeometry {
  const pts = bones.map((b) => BP[b]!.clone()); const rings: Ring[] = []; const N = pts.length;
  const sub = 3; // subdivide between bones for smooth deformation
  for (let i = 0; i < N - 1; i++) for (let s = 0; s < sub; s++) {
    const f = s / sub; const p = pts[i].clone().lerp(pts[i + 1], f); const tan = pts[Math.min(N - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
    const u = (i + f) / (N - 1); const r = (RAD[bones[i]][0] + off) * (1 + (taper - 1) * u);
    const rr: [number, number] = [r * (s === sub - 1 && i === N - 2 ? endScale : 1), r];
    const ring = {} as Ring; frameAt(p, tan, ring, rr, weightsFor(bones, i + f)); rings.push(ring);
  }
  return loft(rings, seg, pleat, 5, true);
}
/** torso garment: rings from the hips up to the shoulders, elliptical in world X/Z */
function torsoTube(bones: string[], y0: number, y1: number, off: number, flareBottom: number, seg = 22, pleat = 0.035): THREE.BufferGeometry {
  const rings: Ring[] = []; const steps = 12;
  for (let s = 0; s <= steps; s++) {
    const f = s / steps; const y = y0 + (y1 - y0) * f;
    let bi = 0; for (let i = 0; i < bones.length; i++) { if (BP[bones[i]]!.y <= y) bi = i; }
    const bp = BP[bones[bi]]!; const p = new THREE.Vector3(bp.x, y, bp.z);
    const r: [number, number] = [RAD[bones[bi]][0] + off, RAD[bones[bi]][1] + off];
    if (flareBottom) { const k = sm(1 - f * 2.2); r[0] += flareBottom * k; r[1] += flareBottom * k * 0.9; }
    if (f > 0.78) { const k = sm((f - 0.78) / 0.22); r[0] *= 1 - 0.38 * k; r[1] *= 1 - 0.38 * k; } // slope into the neck
    const ring = {} as Ring; frameAt(p, new THREE.Vector3(0, 1, 0), ring, r, weightsFor(bones, bi + sm(f) * 0.9, 0.5)); rings.push(ring);
  }
  return loft(rings, seg, pleat, 9, true);
}
/** merge helper: bake a transform + colour into a geometry so many parts become one mesh */
function part(geo: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.Color, bone?: string) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(m);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  const n = g.attributes.position.count; const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = color.r; a[i * 3 + 1] = color.g; a[i * 3 + 2] = color.b; }
  g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3));
  if (bone) { const b = BI[bone] ?? 0; const si = new Uint16Array(n * 4).fill(b); const sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) sw[i * 4] = 1; g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); }
  return g;
}
const nz = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);
const M4 = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), SC = new THREE.Vector3(), PS = new THREE.Vector3();
function T(x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0) {
  PS.set(x, y, z); SC.set(sx, sy, sz); E.set(rx, ry, rz); Q.setFromEuler(E); return M4.compose(PS, Q, SC).clone();
}
/** all garments of one style, merged into one geometry with vertex colours */
function buildGarments(long: boolean): THREE.BufferGeometry {
  const PART_ID = [0, 0, 0, 2, 2, 1, 0, 1, 1, 1, 4, 3, 3, 3, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5, 6]; // + buttons, hem trim, collar, vest, shawl
  const SPINE = ['pelvis', 'spine_01', 'spine_02', 'spine_03'];
  const parts: THREE.BufferGeometry[] = [];
  const box = new THREE.BoxGeometry(1, 1, 1), sph = new THREE.SphereGeometry(1, 12, 9), cyl = new THREE.CylinderGeometry(1, 1, 1, 14, 1);
  const white = new THREE.Color(1, 1, 1);
  parts.push(nz(torsoTube(SPINE, 0.84, 1.53, 0.017, 0.014)));                   // tunic
  parts.push(nz(limbTube(['upperarm_l', 'lowerarm_l', 'hand_l'], 0.015, 0.84)));   // sleeves
  parts.push(nz(limbTube(['upperarm_r', 'lowerarm_r', 'hand_r'], 0.015, 0.84)));
  parts.push(nz(limbTube(['thigh_l', 'calf_l', 'foot_l'], 0.017, 0.72, 14, 0.05, 0.68))); // trousers
  parts.push(nz(limbTube(['thigh_r', 'calf_r', 'foot_r'], 0.017, 0.72, 14, 0.05, 0.68)));
  parts.push(nz(torsoTube(SPINE, 0.96, 1.08, 0.03, 0, 22, 0.012)));               // sash
  parts.push(nz(long ? skirtGeo(0.86, 0.28, 0.05) : skirtGeo(0.86, 0.5, 0.05)));  // coat skirt / short coat
  // sash knot + hanging tails
  const p = BP['pelvis']!; parts.push(part(sph, T(p.x + 0.16, p.y + 0.06, p.z + 0.02, 0.05, 0.04, 0.055), white, 'pelvis'));
  parts.push(part(box, T(p.x + 0.17, p.y - 0.13, p.z + 0.03, 0.035, 0.26, 0.012, 0, 0, 0.12), white, 'pelvis'));
  parts.push(part(box, T(p.x - 0.13, p.y - 0.11, p.z + 0.04, 0.03, 0.22, 0.012, 0, 0, -0.16), white, 'pelvis'));
  // collar
  const c = BP['spine_03']!; parts.push(part(cyl, T(c.x, c.y + 0.03, c.z, 0.062, 0.05, 0.055), white, 'spine_03'));
  for (const s of [-1, 1]) { // shoe soles + toe caps
    const f = BP['foot_' + (s < 0 ? 'r' : 'l')]!; const bl = BP['ball_' + (s < 0 ? 'r' : 'l')]!;
    parts.push(part(box, T(f.x, f.y - 0.012, f.z + 0.03, 0.05, 0.02, 0.13), white, 'foot_' + (s < 0 ? 'r' : 'l')));
    parts.push(part(sph, T(bl.x, bl.y + 0.01, bl.z, 0.045, 0.035, 0.055), white, 'ball_' + (s < 0 ? 'r' : 'l')));
  }
  // buttons down the tunic front
  for (let i = 0; i < 5; i++) { const y = 1.44 - i * 0.13; const bi = y > 1.2 ? 'spine_03' : y > 1.05 ? 'spine_02' : 'spine_01'; const bp = BP[bi]!;
    parts.push(part(sph, T(bp.x, y, bp.z + RAD[bi][1] + 0.02, 0.016, 0.016, 0.012), white, bi)); }
  // hem trim
  const hp = BP['pelvis']!;
  parts.push(part(new THREE.TorusGeometry(1, 0.05, 6, 24), T(hp.x, 0.87, hp.z, RAD['pelvis'][0] + 0.02, RAD['pelvis'][1] + 0.02, RAD['pelvis'][1] + 0.02, PI / 2, 0, 0), white, 'pelvis'));
  // collar V (shirt)
  parts.push(part(box, T(c.x, c.y - 0.06, c.z + RAD['spine_03'][1] * 0.9, 0.05, 0.14, 0.012, 0.2, 0, 0), white, 'spine_03'));
  // waistcoat: shorter, darker torso layer over the tunic
  parts.push(nz(torsoTube(SPINE, 0.9, 1.42, 0.026, 0.01)));
  // shawl over the shoulders
  parts.push(part(new THREE.TorusGeometry(1, 0.3, 8, 24, PI * 1.4), T(c.x, c.y + 0.02, c.z, RAD['spine_03'][0] + 0.05, RAD['spine_03'][0] + 0.05, RAD['spine_03'][0] + 0.05, PI / 2 + 0.25, 0, PI * 0.8), white, 'spine_03'));
  const tagged = parts.map((g2, i) => { const id = PART_ID[i] ?? 0; const n2 = g2.attributes.position.count; g2.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n2).fill(id), 1)); return g2; });
  const g = mergeGeometries(tagged, false)!
  const n = g.attributes.position.count; const a = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) a[i] = 1; g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3));
  g.userData.garment = true;
  return g;
}
/** long coat / dress skirt: pelvis -> thighs -> calves so it follows sitting and walking */
function skirtGeo(top: number, bottom: number, flare: number): THREE.BufferGeometry {
  const chain = ['pelvis', 'thigh_l', 'calf_l']; const rings: Ring[] = [];
  const steps = 14;
  for (let s = 0; s <= steps; s++) {
    const f = s / steps; const y = top + (bottom - top) * f;
    let bi = 0; for (let i = 0; i < chain.length; i++) { if (BP[chain[i]]!.y >= y) bi = i; }
    const pp = BP['pelvis']!; const p = new THREE.Vector3(pp.x, y, pp.z); // cone centred on the pelvis axis
    const k = sm(f * 1.15); const r: [number, number] = [RAD['pelvis'][0] + 0.014 + flare * k, (RAD['pelvis'][1] + 0.014) * (1 + 0.25 * k) + flare * k * 0.8];
    const ring = {} as Ring; frameAt(p, new THREE.Vector3(0, 1, 0), ring, r, weightsFor(chain, bi - f * 1.4, 0.6)); rings.push(ring);
  }
  return loft(rings, 24, 0.05, 8, true);
}

// ------------------------------------------------------------------ character
export interface CharOpts {
  age?: 'kid' | 'child' | 'teen' | 'adult'; female?: boolean; skin?: number; robe?: number; trousers?: number; sash?: number | null;
  hair?: number; hat?: 'araqchin' | 'felt' | 'kolah' | 'turban' | 'scarf' | 'chador' | null; hatColor?: number; beard?: number | null; mustache?: number | null;
  glasses?: boolean; jabbar?: boolean; grey?: boolean; long?: boolean; simple?: boolean; pattern?: boolean; scale?: number; apron?: boolean; shirt?: number; shoes?: number;
}
const AGE: Record<string, { s: number; head: number; slimArm: number; slimBody: number }> = { kid: { s: 0.57, head: 1.45, slimArm: 0.76, slimBody: 0.87 }, child: { s: 0.69, head: 1.32, slimArm: 0.85, slimBody: 0.93 }, teen: { s: 0.87, head: 1.1, slimArm: 0.88, slimBody: 0.93 }, adult: { s: 0.97, head: 1.0, slimArm: 0.92, slimBody: 0.94 } };
const JABBAR_SKIN = 0xcf9a71, JABBAR_HAIR = 0x1d1512;
const tmp = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), qq = new THREE.Quaternion();

/** Shrink a skinned geometry toward its bone axes (children are slimmer than the adult base mesh). */
function slimGeo(geo: THREE.BufferGeometry, fArm: number, fBody: number) {
  if (fArm >= 1 && fBody >= 1) return geo;
  const pos = geo.attributes.position, si = geo.attributes.skinIndex as THREE.BufferAttribute, sw = geo.attributes.skinWeight as THREE.BufferAttribute;
  const rev: Record<number, string> = {}; for (const k in BI) rev[BI[k]] = k;
  const bx = new Float32Array(pos.count), by = new Float32Array(pos.count), bz = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    let tw = 0, px = 0, py = 0, pz = 0, f = 1;
    for (let m = 0; m < 4; m++) { const w = sw.getComponent(i, m); if (w <= 0) continue; const bn = rev[si.getComponent(i, m)]; const p = BP[bn]; if (!p) continue;
      px += p.x * w; py += p.y * w; pz += p.z * w; tw += w;
      const fac = /^(upperarm|lowerarm|clavicle|hand|index|middle|pinky|ring|thumb)/.test(bn) ? fArm : /^(spine|pelvis|neck|thigh|calf|foot|ball)/.test(bn) ? fBody : 1;
      f += (fac - 1) * (w / Math.max(1e-5, swSum(si, sw, i))); }
    if (tw <= 0) continue;
    px /= tw; py /= tw; pz /= tw;
    pos.setX(i, px + (pos.getX(i) - px) * f); pos.setZ(i, pz + (pos.getZ(i) - pz) * f);
    if (f < fBody) pos.setY(i, py + (pos.getY(i) - py) * f); // thin arms in y too (they are horizontal in bind pose)
  }
  pos.needsUpdate = true; geo.computeVertexNormals(); return geo;
}
function swSum(si: THREE.BufferAttribute, sw: THREE.BufferAttribute, i: number) { let s = 0; for (let m = 0; m < 4; m++) s += sw.getComponent(i, m); return s || 1; }

export class Character {
  root = new THREE.Group(); body: THREE.Object3D; j: Record<string, THREE.Object3D> = {}; d: { R: number; limb: number }; leg: number; headY: number; scaleK: number;
  private mixer: THREE.AnimationMixer; private actions: Record<string, THREE.AnimationAction> = {};
  private plan: { t: number; clip: string; fade: number; off: number; over?: Pose }[] = [];
  private moves: { t0: number; t1: number; to: number[]; face?: number; clip: string }[] = [];
  private looks: { t0: number; t1: number; target: any; w: number }[] = [];
  private exprs: { t: number; brow: number; smile: number }[] = [];
  private start = { x: 0, z: 0, ry: 0, y: 0 }; private seed: number; nudge?: (t: number) => number[];
  private eyes: THREE.Object3D[] = []; private brows: THREE.Object3D[] = []; private mouth?: THREE.Object3D;
  private bones: THREE.Object3D[] = []; private base: THREE.Quaternion[] = []; private fwdLocal = new THREE.Vector3(0, 0, 1);
  private lastT = NaN; static count = 0;

  constructor(public o: CharOpts = {}) {
    Character.count++; this.seed = (Character.count * 1.618) % 7;
    const age = AGE[o.age ?? 'adult']; const sc = (o.scale ?? 1) * age.s; this.scaleK = sc;
    this.body = skClone(BASE!); this.body.scale.setScalar(sc); this.root.add(this.body);
    this.body.traverse((b: any) => { if (b.isBone) this.j[b.name] = b; });
    this.bones = Object.values(this.j); this.base = this.bones.map((b) => b.quaternion.clone());
    let sk!: THREE.SkinnedMesh; this.body.traverse((m: any) => { if (m.isSkinnedMesh) sk = m; });
    // ---- body (skin + under-layers, painted by vertex region)
    const skinC = o.jabbar ? JABBAR_SKIN : o.skin ?? 0xd9a47c; const robe = o.robe ?? 0x6b5a48; const legsC = o.female || o.long ? robe : o.trousers ?? 0x3a3530;
    const pal = [skinC, robe, o.female ? robe : o.shirt ?? 0xe6ddc9, o.sash === null || o.female ? robe : o.sash ?? 0x8a6a3a, legsC, o.shoes ?? 0x2e241c, o.hair ?? 0x231a14, robe];
    const cv = document.createElement('canvas'); cv.width = 8; cv.height = 1; const cx = cv.getContext('2d')!; pal.forEach((c, i) => { cx.fillStyle = '#' + new THREE.Color(c).getHexString(); cx.fillRect(i, 0, 1, 1); });
    const pt = new THREE.CanvasTexture(cv); pt.colorSpace = THREE.SRGBColorSpace; pt.magFilter = pt.minFilter = THREE.NearestFilter; pt.generateMipmaps = false;
    sk.geometry = age.slimArm < 1 ? slimGeo(BASE_GEO!.clone(), age.slimArm, age.slimBody) : BASE_GEO!; sk.material = new THREE.MeshStandardMaterial({ map: pt, roughness: 0.62 }); sk.castShadow = true; sk.receiveShadow = true; sk.frustumCulled = false;
    // ---- garments (one merged skinned mesh, vertex-coloured cloth)
    const long = o.female || o.long; const gGeo = GAR[long ? 'long' : 'short']!.clone(); // per-instance vertex colours
    const gMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: WEAVE, roughness: 0.92, normalMap: WRINKLE, normalScale: new THREE.Vector2(0.55, 0.55) });
    if (age.slimArm < 1) slimGeo(gGeo, age.slimArm, age.slimBody);
    const gm = new THREE.SkinnedMesh(gGeo, gMat); gm.bind(sk.skeleton, new THREE.Matrix4()); gm.castShadow = true; gm.receiveShadow = true; gm.frustumCulled = false;
    this.body.add(gm);
    this.paintGarments(gm, robe, legsC, o.sash === null ? robe : o.sash ?? 0x8a6a3a, o.female ? robe : o.shirt ?? 0xe6ddc9, o.shoes ?? 0x2e241c);
    // ---- head
    this.body.updateMatrixWorld(true);
    const head = new THREE.Group(); head.position.copy(HEAD_C); this.body.add(head); this.buildHead(head, HEAD_R, skinC);
    this.j.head.attach(head); this.j.head.scale.setScalar(age.head);
    this.j.head.getWorldQuaternion(q1); this.fwdLocal.set(0, 0, 1).applyQuaternion(q1.invert());
    this.d = { R: HEAD_R * sc * age.head, limb: 0.04 * sc }; this.leg = 0.9 * sc; this.headY = HEAD_C.y * sc;
    this.mixer = new THREE.AnimationMixer(this.body);
  }
  private paintGarments(gm: THREE.SkinnedMesh, robe: number, legs: number, sash: number, shirt: number, shoes: number) {
    const rg = gm.geometry.attributes.aPart as THREE.BufferAttribute; if (!rg) return;
    const a = gm.geometry.attributes.color as THREE.BufferAttribute; const c = new THREE.Color();
    const pal = [robe, sash, legs, shoes, shirt, new THREE.Color(robe).multiplyScalar(0.55).getHex(), sash];
    for (let i = 0; i < rg.count; i++) { c.set(pal[Math.round(rg.getX(i))] ?? robe); a.setXYZ(i, c.r, c.g, c.b); }
    a.needsUpdate = true;
  }
  // ------------------------------------------------------------------ head
  private buildHead(head: THREE.Group, R: number, skinC: number) {
    const o = this.o; const parts: THREE.BufferGeometry[] = [];
    const simple = !!o.simple;
    const skin = new THREE.Color(skinC), skinD = new THREE.Color(skinC).multiplyScalar(0.86);
    const hairC = o.grey ? 0x4a4238 : o.jabbar ? 0x2a1c12 : o.hair ?? 0x2a1c12;
    const hair = new THREE.Color(hairC), hairD = new THREE.Color(hairC).multiplyScalar(0.78);
    const white = new THREE.Color(0xf6f2e8), dark = new THREE.Color(o.jabbar ? 0x3a2414 : 0x241a12), lip = new THREE.Color(0xa05a4c), lipD = new THREE.Color(0x8c4c40), tear = new THREE.Color(0xd8c8b8);
    const G = { sph: new THREE.SphereGeometry(1, 14, 10), lo: new THREE.SphereGeometry(1, 8, 6), box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(1, 1, 1, 12) };
    const RX = 0.95 * R, RY = 1.06 * R, RZ = 0.98 * R;
    const surfZ = (x: number, y: number) => RZ * Math.sqrt(Math.max(0, 1 - (x / RX) ** 2 - (y / RY) ** 2));
    // skull, jaw, chin, cheeks
    parts.push(part(G.sph, T(0, 0, 0, RX, RY, RZ), skin));
    parts.push(part(G.sph, T(0, -0.38 * R, 0.10 * R, 0.78 * R, 0.60 * R, 0.76 * R), skin));
    if (!simple) {
      parts.push(part(G.sph, T(0, -0.62 * R, 0.34 * R, 0.30 * R, 0.20 * R, 0.24 * R), skinD));
      for (const sx of [-1, 1]) parts.push(part(G.sph, T(sx * 0.42 * R, -0.14 * R, surfZ(0.42 * R, -0.14 * R) * 0.55, 0.26 * R, 0.24 * R, 0.22 * R), skin));
    }
    // nose: bridge + tip
    parts.push(part(G.box, T(0, -0.02 * R, surfZ(0, -0.02 * R) * 0.9, 0.11 * R, 0.26 * R, 0.10 * R, 0.25, 0, 0), skinD));
    parts.push(part(G.sph, T(0, -0.20 * R, surfZ(0, -0.20 * R) + 0.01 * R, 0.10 * R, 0.11 * R, 0.10 * R), skinD));
    if (!simple) for (const sx of [-1, 1]) parts.push(part(G.lo, T(sx * 0.07 * R, -0.27 * R, surfZ(0.07 * R, -0.27 * R) * 0.96, 0.035 * R, 0.03 * R, 0.035 * R), skinD));
    // ears on the skull surface
    for (const sx of [-1, 1]) {
      parts.push(part(G.lo, T(sx * RX * 0.94, -0.04 * R, -0.03 * R, 0.07 * R, 0.17 * R, 0.12 * R), skin));
      if (!simple) parts.push(part(G.lo, T(sx * RX * 0.99, -0.04 * R, -0.02 * R, 0.035 * R, 0.10 * R, 0.07 * R), skinD));
    }
    // eyes: centre just inside the surface so the front of the sclera sits ~0.03R proud of the skull
    for (const sx of [-1, 1]) {
      const ex = sx * 0.34 * R, ey = 0.06 * R, ez = surfZ(ex, ey) - 0.07 * R;
      const eg = new THREE.Group(); eg.position.set(ex, ey, ez); head.add(eg); this.eyes.push(eg);
      const eye = mergeGeometries([
        part(G.lo, T(0, 0, 0, 0.175 * R, 0.14 * R, 0.105 * R), new THREE.Color(0xf4efe4)),
        part(G.lo, T(0, -0.005 * R, 0.06 * R, 0.105 * R, 0.11 * R, 0.055 * R), dark),
        part(G.lo, T(0, -0.005 * R, 0.095 * R, 0.038 * R, 0.042 * R, 0.025 * R), new THREE.Color(0x100c08)),
        part(G.lo, T(-sx * 0.04 * R, 0.035 * R, 0.075 * R, 0.024 * R, 0.022 * R, 0.015 * R), white),
      ], false)!;
      const em = new THREE.Mesh(eye, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 })); eg.add(em);
      if (!simple) { // upper lid fold + tear duct
        parts.push(part(G.lo, T(sx * 0.34 * R, 0.17 * R, surfZ(0.34 * R, 0.17 * R) - 0.03 * R, 0.17 * R, 0.055 * R, 0.07 * R), skin));
        parts.push(part(G.lo, T(sx * 0.20 * R, -0.02 * R, surfZ(0.20 * R, -0.02 * R) - 0.01 * R, 0.035 * R, 0.03 * R, 0.03 * R), tear));
      }
      // brow: tapered capsule lying on the forehead surface
      const bg = mergeGeometries([
        part(G.cyl, T(0, 0, 0, R * 0.04, R * 0.26, R * 0.04, 0, 0, PI / 2), new THREE.Color(hairC)),
        part(G.lo, T(-sx * 0.13 * R, 0, 0, 0.036 * R, 0.036 * R, 0.036 * R), new THREE.Color(hairC)),
        part(G.lo, T(sx * 0.12 * R, 0.006 * R, 0, 0.026 * R, 0.028 * R, 0.028 * R), new THREE.Color(hairC)),
      ], false)!;
      const bw = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
      bw.position.set(sx * 0.34 * R, 0.30 * R, surfZ(0.34 * R, 0.30 * R) + 0.005 * R); bw.rotation.z = -sx * 0.12; head.add(bw); this.brows.push(bw);
    }
    // mouth: a small smile arc ON the face (never below the chin), plus a lower lip
    const mg = new THREE.Group(); mg.position.set(0, -0.42 * R, 0); head.add(mg); this.mouth = mg;
    {
      const lz = surfZ(0, -0.42 * R) * 0.93;
      const arc = part(new THREE.TorusGeometry(1, 0.24, 6, 14, PI), T(0, 0.03 * R, lz, 0.18 * R, 0.18 * R, 0.18 * R, -0.15, 0, PI), lip);
      const low = part(G.lo, T(0, -0.055 * R, lz * 0.97, 0.10 * R, 0.045 * R, 0.05 * R), lipD);
      const lm = new THREE.Mesh(mergeGeometries([arc, ...(simple ? [] : [low])], false)!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }));
      mg.add(lm);
    }
    if (o.mustache) for (const sx of [-1, 1]) parts.push(part(G.lo, T(sx * 0.14 * R, -0.31 * R, surfZ(0.14 * R, -0.31 * R) * 0.97, 0.17 * R, 0.05 * R, 0.055 * R, 0, 0, -sx * 0.2), new THREE.Color(o.mustache)));
    if (o.beard) {
      const bc = new THREE.Color(o.beard);
      parts.push(part(G.sph, T(0, -0.74 * R, 0.28 * R, 0.58 * R, 0.52 * R, 0.48 * R), bc));
      for (const sx of [-1, 1]) parts.push(part(G.lo, T(sx * 0.62 * R, -0.42 * R, 0.24 * R, 0.22 * R, 0.42 * R, 0.36 * R), bc));
    }
    // hair: ONE partial-sphere cap, hairline above the brows, nape at the back
    const hat = new THREE.Color(o.hatColor ?? 0x5a3a2a);
    if (o.hat !== 'chador' && o.hat !== 'scarf') {
      const capGeo = new THREE.SphereGeometry(1, 18, 12, 0, PI * 2, 0, PI * 0.56);
      const capPart = part(capGeo, T(0, 0.16 * R, -0.04 * R, 1.0 * R, 1.04 * R, 1.03 * R, -0.55, 0, 0), hair);
      { const cp = capPart.attributes.position, cc = capPart.attributes.color as THREE.BufferAttribute;
        for (let i = 0; i < cp.count; i++) { const n = 0.8 + 0.35 * (0.5 + 0.5 * S(cp.getX(i) * 90 + cp.getY(i) * 130 + cp.getZ(i) * 70));
          cc.setXYZ(i, cc.getX(i) * n, cc.getY(i) * n, cc.getZ(i) * n);
          const y = cp.getY(i); if (y < 0.5 * R) { const tx = Math.abs(cp.getX(i)) / R; const dip = (tx > 0.55 ? (tx - 0.55) * 0.5 : 0) * R;
            cp.setY(i, y - dip + (S(cp.getX(i) * 160) * 0.5 + S(cp.getZ(i) * 140) * 0.5) * 0.03 * R); } }
        capPart.computeVertexNormals(); }
      parts.push(capPart);
      if (o.jabbar && o.grey) for (const sx of [-1, 1]) parts.push(part(G.lo, T(sx * 0.9 * R, 0.38 * R, 0.06 * R, 0.08 * R, 0.24 * R, 0.28 * R), new THREE.Color(0x9a958c)));
      if (o.female) for (const sx of [-1, 1]) parts.push(part(G.cyl, T(sx * 0.9 * R, -0.25 * R, -0.18 * R, 0.07 * R, 1.0 * R, 0.07 * R, 0, 0, sx * 0.1), hair)); // side locks over shoulders
      if (!o.female && !simple) for (const sx of [-1, 1]) parts.push(part(G.box, T(sx * 0.9 * R, 0.05 * R, 0.18 * R, 0.05 * R, 0.22 * R, 0.06 * R, 0, 0, sx * 0.08), hair)); // sideburns
    }
    // hats sit on the hair cap
    if (o.hat === 'araqchin') {
      parts.push(part(new THREE.SphereGeometry(1, 16, 10, 0, PI * 2, 0, PI * 0.5), T(0, 0.26 * R, -0.03 * R, 1.04 * R, 1.0 * R, 1.06 * R, -0.3, 0, 0), hat));
      parts.push(part(new THREE.TorusGeometry(1, 0.05, 6, 22), T(0, 0.34 * R, -0.06 * R, 0.95 * R, 0.95 * R, 0.95 * R, PI / 2 - 0.35, 0, 0), new THREE.Color(o.hatColor ?? 0x7a2f28).multiplyScalar(0.75)));
    } else if (o.hat === 'felt') {
      parts.push(part(new THREE.SphereGeometry(1, 16, 10, 0, PI * 2, 0, PI * 0.58), T(0, 0.16 * R, -0.03 * R, 1.08 * R, 1.02 * R, 1.1 * R, -0.4, 0, 0), hat));
      parts.push(part(new THREE.TorusGeometry(1, 0.045, 6, 22), T(0, 0.30 * R, -0.05 * R, 1.02 * R, 1.02 * R, 1.02 * R, PI / 2 - 0.4, 0, 0), new THREE.Color(o.hatColor ?? 0x5b4a3c).multiplyScalar(0.8)));
    } else if (o.hat === 'kolah') {
      parts.push(part(G.cyl, T(0, 0.80 * R, -0.03 * R, 0.97 * R, 0.62 * R, 1.0 * R, -0.15, 0, 0), hat));
      parts.push(part(G.sph, T(0, 1.06 * R, -0.08 * R, 0.95 * R, 0.30 * R, 0.98 * R), hat));
      parts.push(part(new THREE.TorusGeometry(1, 0.04, 6, 22), T(0, 0.54 * R, -0.05 * R, 0.98 * R, 0.98 * R, 1.0 * R, PI / 2 - 0.15, 0, 0), new THREE.Color(o.hatColor ?? 0x1c1a1a).multiplyScalar(0.7)));
    } else if (o.hat === 'turban') {
      const tc = new THREE.Color(o.hatColor ?? 0xe9e4d6);
      parts.push(part(G.sph, T(0, 0.48 * R, -0.05 * R, 1.12 * R, 0.85 * R, 1.12 * R), tc));
      parts.push(part(new THREE.TorusGeometry(1, 0.19, 8, 24), T(0, 0.32 * R, -0.04 * R, 0.98 * R, 0.98 * R, 0.98 * R, PI / 2 + 0.08, 0, 0), tc.clone().multiplyScalar(0.94)));
      parts.push(part(new THREE.TorusGeometry(1, 0.13, 8, 24), T(0, 0.72 * R, -0.06 * R, 0.78 * R, 0.78 * R, 0.78 * R, PI / 2 + 0.08, 0, 0), tc.clone().multiplyScalar(0.97)));
      parts.push(part(G.lo, T(0, 1.04 * R, -0.08 * R, 0.26 * R, 0.18 * R, 0.26 * R), tc.clone().multiplyScalar(0.9)));
    } else if (o.hat === 'scarf' || o.hat === 'chador') {
      // cloth with a face opening: phi gap centred on +Z (phiStart 0.77PI, length 1.45PI leaves a 0.55PI gap at PI/2)
      const scarfGeo = new THREE.SphereGeometry(1, 22, 14, PI * 0.77, PI * 1.45, PI * 0.06, PI * 0.74);
      const sc = o.hat === 'chador' ? new THREE.Color(o.robe ?? 0x2a3550) : hat;
      parts.push(part(scarfGeo, T(0, 0.10 * R, -0.12 * R, 1.06 * R, 0.94 * R, 1.06 * R), sc));
      parts.push(part(new THREE.TorusGeometry(1, 0.05, 6, 20, PI * 1.5), T(0, 0.30 * R, -0.02 * R, 0.99 * R, 0.99 * R, 0.99 * R, PI / 2, 0, PI * 0.75), sc.clone().multiplyScalar(0.9))); // face rim
      const drape = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.02, o.hat === 'chador' ? R * 2.7 : R * 1.3, o.hat === 'chador' ? 0.85 : 0.36, 22, 3, true, PI * 0.36, PI * 1.28),
        new THREE.MeshStandardMaterial({ color: sc, roughness: 0.95, side: THREE.DoubleSide }));
      drape.position.set(0, o.hat === 'chador' ? -0.38 : -R * 0.35, -R * 0.12); drape.castShadow = true; head.add(drape);
      if (o.hat === 'chador') { this.body.updateMatrixWorld(true); head.updateMatrixWorld(true); this.j.spine_03.attach(drape); }
    }
    if (o.glasses) {
      const gm2 = new THREE.Color(0x3a2c1c);
      for (const sx of [-1, 1]) {
        parts.push(part(new THREE.TorusGeometry(1, 0.09, 6, 20), T(sx * 0.34 * R, 0.06 * R, surfZ(0.34 * R, 0.06 * R) + 0.03 * R, 0.21 * R, 0.21 * R, 0.21 * R), gm2));
        parts.push(part(G.box, T(sx * 0.56 * R, 0.10 * R, surfZ(0.5 * R, 0.1 * R) * 0.8, 0.02 * R, 0.02 * R, 0.5 * R, 0, sx * 0.35, 0), gm2));
      }
      parts.push(part(G.box, T(0, 0.10 * R, surfZ(0, 0.1 * R) + 0.04 * R, 0.26 * R, 0.018 * R, 0.02 * R), gm2));
    }
    const merged = mergeGeometries(parts, false);
    if (merged) { const m = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })); m.castShadow = true; m.receiveShadow = true; head.add(m); }
  }
  get height() { return 1.83 * this.scaleK; }
  // ------------------------------------------------------------------ direction API
  at(x: number, z: number, ry = 0, y = 0) { this.start = { x, z, ry, y }; this.root.position.set(x, y, z); this.root.rotation.y = ry; return this; }
  do(t: number, clip: string, fade = 0.7, over?: Pose) { this.plan.push({ t, clip, fade, off: this.seed, over }); this.plan.sort((a, b) => a.t - b.t); return this; }
  walk(t0: number, t1: number, to: number[], face?: number, clip = 'walk') { this.moves.push({ t0, t1, to, face, clip: clip === 'walk' && this.o.female ? 'walkF' : clip }); return this; }
  look(t0: number, t1: number, target: any, w = 1) { this.looks.push({ t0, t1, target, w }); return this; }
  expr(t: number, brow: number, smile: number) { this.exprs.push({ t, brow, smile }); return this; }
  hold(side: 'L' | 'R', obj: THREE.Object3D, x = 0, y = 0, z = 0) {
    const bone = this.j[side === 'L' ? 'hand_l' : 'hand_r']; this.body.updateMatrixWorld(true);
    const holder = new THREE.Group(); bone.getWorldPosition(holder.position); this.body.worldToLocal(holder.position);
    holder.position.x += (side === 'L' ? 1 : -1) * 0.05; holder.rotation.z = side === 'L' ? PI / 2 : -PI / 2; holder.scale.setScalar(1 / this.scaleK);
    this.body.add(holder); holder.updateMatrixWorld(true); bone.attach(holder); obj.position.set(x, y, z); holder.add(obj); return this;
  }
  handWorld(side: 'L' | 'R', v = new THREE.Vector3()) { return this.j[side === 'L' ? 'hand_l' : 'hand_r'].getWorldPosition(v); }
  headWorld(v = new THREE.Vector3()) { return this.j.head.getWorldPosition(v); }
  pose(clip: string, t = 0) { this.do(-100, clip, 0); this.update(t); return this; }
  private act(name: string) {
    if (!this.actions[name]) { const def = CLIPS[name] ?? CLIPS.stand; const src = SRC[def.src] ?? SRC['idle-subtle']; const a = this.mixer.clipAction(src); a.play(); a.weight = 0; this.actions[name] = a; }
    return this.actions[name];
  }
  // ------------------------------------------------------------------ evaluation
  update(t: number) {
    if (t === this.lastT) return; this.lastT = t;
    let x = this.start.x, z = this.start.z, ry = this.start.ry, ww = 0, dist = 0, wclip = 'walk';
    for (const m of this.moves) {
      if (t < m.t0) break;
      const dx = m.to[0] - x, dz = m.to[1] - z; const L = Math.hypot(dx, dz); const dir = L > 0.01 ? Math.atan2(dx, dz) : ry;
      if (t < m.t1) { const u = (t - m.t0) / (m.t1 - m.t0); const e = u * 0.6 + sm(u) * 0.4; ry = lerpAngle(ry, dir, sm((t - m.t0) / 0.6)); if (m.face !== undefined) ry = lerpAngle(ry, m.face, sm((t - (m.t1 - 0.7)) / 0.7)); x += dx * e; z += dz * e; dist = L * e; wclip = m.clip; ww = Math.min(1, (t - m.t0) / 0.4, (m.t1 - t) / 0.4); break; }
      x = m.to[0]; z = m.to[1]; ry = m.face !== undefined ? m.face : dir;
    }
    if (this.nudge) { const n = this.nudge(t); x += n[0]; z += n[1]; }
    this.root.position.set(x, this.start.y, z); this.root.rotation.y = ry;
    // restore the bind pose for EVERY bone, then let the mixer write the clip pose on top
    for (let i = 0; i < this.bones.length; i++) this.bones[i].quaternion.copy(this.base[i]);
    for (const k in this.actions) this.actions[k].weight = 0;
    let i = -1; for (let k = 0; k < this.plan.length; k++) if (this.plan[k].t <= t) i = k;
    const cur = this.plan[Math.max(0, i)] || { t: 0, clip: 'stand', fade: 0, off: 0 }; const prev = i > 0 ? this.plan[i - 1] : null;
    const w = prev && cur.fade > 0 ? sm((t - cur.t) / cur.fade) : 1;
    const parts: { name: string; time: number; w: number }[] = [{ name: cur.clip, time: t - cur.t + cur.off, w: w * (1 - ww) }];
    if (prev && w < 1) parts.push({ name: prev.clip, time: t - prev.t + prev.off, w: (1 - w) * (1 - ww) });
    if (ww > 0) parts.push({ name: wclip, time: (dist / (1.5 * this.scaleK)) * 1.63, w: ww });
    let bend = 0; const acc = new Map<THREE.AnimationAction, { w: number; time: number; best: number }>(); let total = 0;
    for (const p of parts) {
      if (p.w <= 0) continue; const def = CLIPS[p.name] ?? CLIPS.stand; const a = this.act(p.name); const dur = a.getClip().duration;
      const time = def.hold !== undefined ? Math.min(dur - 0.02, p.time > 1.6 ? def.hold : Math.max(0, (p.time / 1.6) * def.hold)) : (((p.time * (def.rate ?? 1)) % dur) + dur) % dur;
      const e = acc.get(a); if (!e) acc.set(a, { w: p.w, time, best: p.w }); else { e.w += p.w; if (p.w > e.best) { e.best = p.w; e.time = time; } }
      total += p.w; bend += (def.bend ?? 0) * p.w;
    }
    if (total <= 0) { acc.set(this.act('stand'), { w: 1, time: 0, best: 1 }); total = 1; }
    for (const [a, e] of acc) { a.time = e.time; a.weight = e.w / total; }
    this.mixer.update(0);
    // ---- pose overrides from the scene direction (additive, after the mixer)
    const overW = sm(w);
    const applyOver = (p: Pose | undefined, k: number) => {
      if (!p || k <= 0.001) return;
      for (const key in p) { const bn = this.j[BONE_ALIAS[key] ?? key]; if (!bn) continue; const r = p[key]; qq.setFromEuler(E.set(r[0], r[1], r[2])); bn.quaternion.multiply(qq.slerp(new THREE.Quaternion(), 1 - k)); }
    };
    applyOver(prev?.over, 1 - overW); applyOver(cur.over, overW);
    // ---- secondary motion: breathing, weight shift, hand micro-motion (after the mixer)
    const ph = this.seed * 1.7; const br = S(t * 1.15 + ph); const sway = S(t * 0.31 + ph); const micro = S(t * 0.9 + ph * 2) * 0.5 + S(t * 1.7 + ph) * 0.5;
    const add = (bn: THREE.Object3D, ax: 'x' | 'y' | 'z', v: number) => { qq.setFromAxisAngle(ax === 'x' ? tmp.set(1, 0, 0) : ax === 'y' ? tmp.set(0, 1, 0) : tmp.set(0, 0, 1), v); bn.quaternion.multiply(qq); };
    add(this.j.spine_03, 'x', br * 0.022 + micro * 0.004); add(this.j.spine_02, 'x', br * 0.014);
    add(this.j.spine_01, 'z', sway * 0.02); add(this.j.spine_02, 'y', sway * 0.012);
    if (ww < 0.5) { add(this.j.hand_l, 'x', micro * 0.05); add(this.j.hand_r, 'x', -micro * 0.05); }
    this.root.updateMatrixWorld(true);
    if (bend > 0.001) this.rotateWorld(this.j.neck_01, tmp.set(1, 0, 0).applyQuaternion(this.root.quaternion), bend * 0.5);
    for (const l of this.looks) {
      if (t < l.t0 - 0.01 || t > l.t1 + 0.01) continue;
      const k = l.w * Math.min(sm((t - l.t0) / 0.9), sm((l.t1 - t) / 0.9)); if (k <= 0) continue;
      const tg = l.target.isVector3 ? tmp.copy(l.target) : l.target instanceof Character ? l.target.headWorld(tmp) : l.target.getWorldPosition(tmp);
      this.aim(this.j.neck_01, tg, k * 0.45); this.aim(this.j.head, tg, k * 0.75);
    }
    // ---- face
    let brow = 0, smile = 0.25;
    if (this.exprs.length) { let a = this.exprs[0], b = this.exprs[0]; for (const e of this.exprs) { if (e.t <= t) a = e; b = e; if (e.t > t) break; } const uu = t >= b.t ? 1 : t <= a.t ? 0 : sm((t - a.t) / Math.min(1.5, b.t - a.t)); brow = a.brow + (b.brow - a.brow) * uu; smile = a.smile + (b.smile - a.smile) * uu; }
    const bl = ((t + this.seed * 3.1) % (3.3 + this.seed * 0.4)) < 0.13 ? 0.12 : 1; for (const e of this.eyes) e.scale.y = bl;
    this.brows.forEach((b, k) => { const sx = k === 0 ? -1 : 1; b.rotation.z = -sx * (0.12 + brow * 0.28); b.position.y = HEAD_R * (0.3 + Math.max(0, brow) * 0.05); });
    if (this.mouth) { this.mouth.scale.set(1 + smile * 0.12, 0.35 + smile * 0.75, 1); this.mouth.rotation.x = -smile * 0.1; }
  }
  private rotateWorld(b: THREE.Object3D, axis: THREE.Vector3, ang: number) {
    q1.setFromAxisAngle(axis, ang); b.getWorldQuaternion(q2); b.parent!.getWorldQuaternion(q3);
    b.quaternion.copy(q3.invert().multiply(q1.multiply(q2))); b.updateMatrixWorld(true);
  }
  private aim(b: THREE.Object3D, target: THREE.Vector3, k: number) {
    const h = this.j.head; h.updateWorldMatrix(true, false); const hp = h.getWorldPosition(new THREE.Vector3());
    h.getWorldQuaternion(q2); const f = this.fwdLocal.clone().applyQuaternion(q2).normalize(); const d = target.clone().sub(hp).normalize();
    const bodyF = new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion); const ang = d.angleTo(bodyF); if (ang > 1.25) d.lerp(bodyF, (ang - 1.25) / ang).normalize();
    q1.setFromUnitVectors(f, d); q1.slerp(new THREE.Quaternion(), 1 - Math.min(1, k));
    b.getWorldQuaternion(q2); b.parent!.getWorldQuaternion(q3); b.quaternion.copy(q3.invert().multiply(q1.multiply(q2))); b.updateMatrixWorld(true);
  }
}
function lerpAngle(a: number, b: number, k: number) { let d = (b - a) % (PI * 2); if (d > PI) d -= PI * 2; if (d < -PI) d += PI * 2; return a + d * k; }

export function freeze(c: Character): THREE.Object3D { return c.root; }

export function makeHorse(height = 1.75) {
  const g = new THREE.Group(); if (!HORSE) return { g, update: (_t: number) => {} };
  const h = skClone(HORSE); h.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(h); const s = height / (box.max.y - box.min.y); h.scale.setScalar(s); g.add(h);
  h.traverse((m: any) => { if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; m.material = new THREE.MeshStandardMaterial({ map: m.material.map, color: 0x8a5a3a, roughness: 0.8 }); } });
  const mx = new THREE.AnimationMixer(h); const a = SRC['horse-walk'] ? mx.clipAction(SRC['horse-walk']) : null; a?.play();
  return { g, update: (t: number) => { if (a) { a.time = (t * 0.9) % a.getClip().duration; mx.update(0); } } };
}

const CH_ROBES = [0x6f5a45, 0x4f5d52, 0x7a4b3a, 0x52506a, 0x8a7350, 0x5e4a52, 0x40545e, 0x7d6a58];
const SKINS = [0xd9a47c, 0xcf9a72, 0xe0b08a, 0xc99068, 0xd6a27a];
export const Cast = {
  jabbarChild: () => new Character({ age: 'child', jabbar: true, robe: 0x2f6b62, sash: 0xb98f45, hat: 'araqchin', hatColor: 0x7a2f28, trousers: 0x3d3a34, shirt: 0xe9e0cc }),
  jabbarTeen: () => new Character({ age: 'teen', jabbar: true, robe: 0x2f6b62, sash: 0xb98f45, hat: 'felt', hatColor: 0x5b4a3c, trousers: 0x3d3a34, shirt: 0xe9e0cc }),
  jabbarAdult: (hat = true) => new Character({ age: 'adult', jabbar: true, robe: 0x24504c, sash: 0x1c2a28, hat: hat ? 'kolah' : null, hatColor: 0x1c1a1a, mustache: JABBAR_HAIR, trousers: 0x2a2a2c, long: true, shirt: 0xe9e0cc }),
  jabbarMature: (hat = false) => new Character({ age: 'adult', jabbar: true, grey: true, robe: 0x24504c, sash: 0x1c2a28, hat: hat ? 'kolah' : null, hatColor: 0x1c1a1a, mustache: 0x35312e, glasses: true, trousers: 0x2a2a2c, long: true, shirt: 0xe9e0cc }),
  father: (apron = false) => new Character({ apron, age: 'adult', robe: 0x6a5a48, sash: 0x7a3a2a, hat: 'felt', hatColor: 0x4a3c30, beard: 0x2a2018, mustache: 0x2a2018, skin: 0xcf9a72, shirt: 0xe6dcc6 }),
  akhund: () => new Character({ age: 'adult', robe: 0x4a4038, long: true, sash: 0x8a8070, hat: 'turban', beard: 0x8a857c, mustache: 0x8a857c, skin: 0xd6a27a, shirt: 0xe6dcc6 }),
  boy: (i: number, age: 'kid' | 'child' = 'child') => new Character({ age, robe: CH_ROBES[i % 8], sash: [0x9a7a40, 0x7a3a30, 0x3a5a6a][i % 3], hat: i % 3 === 0 ? null : 'araqchin', hatColor: [0x6a3a2a, 0x2f4a5a, 0x4a5a3a, 0x7a6a3a][i % 4], skin: SKINS[i % 5], hair: [0x1d1512, 0x2a1c14, 0x3a2a1c][i % 3], shirt: 0xe6dcc6, scale: 0.95 + ((i * 37) % 10) / 100 }),
  girl: (i: number, age: 'kid' | 'child' = 'kid') => new Character({ age, female: true, robe: [0x8a4a4a, 0x4a6a7a, 0x7a6a3a, 0x6a4a6a][i % 4], sash: null, hat: 'scarf', hatColor: [0xe6dcc6, 0xd9c2a0, 0xc9d2c8][i % 3], skin: SKINS[(i + 2) % 5], shirt: 0xe6dcc6, scale: 0.95 + ((i * 53) % 10) / 100 }),
  woman: (i: number, simple = false) => new Character({ simple, age: 'adult', female: true, robe: [0x2a3550, 0x3a2a3a, 0x40382e, 0x2f4540][i % 4], sash: null, hat: 'chador', skin: SKINS[(i + 1) % 5], shirt: 0xe6dcc6, scale: 0.92 }),
  man: (i: number, simple = false) => new Character({ age: 'adult', robe: CH_ROBES[(i + 3) % 8], sash: [0x8a6a3a, 0x6a3a2a][i % 2], hat: i % 4 === 3 ? 'turban' : i % 2 ? 'kolah' : 'felt', hatColor: [0x2a2420, 0x4a3c30, 0x3a3a3a][i % 3], mustache: 0x2a2018, beard: i % 3 === 0 ? 0x2a2018 : null, skin: SKINS[i % 5], simple, long: i % 2 === 0, shirt: 0xe6dcc6, scale: 0.95 + ((i * 29) % 8) / 100 }),
};
