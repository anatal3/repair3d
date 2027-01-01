// Scenes 1–8 and the shared scene kit. Every scene is authored as: set + cast + direction (plans in seconds)
// + shot list (camera paths in fractions of the scene's real, narration-derived duration).
import * as THREE from 'three';
import { Character, Cast, sm } from './animation-manager';
import * as K from './sets';
import { mat, col, prop, Sketch, WrittenText, drawingTex, cardTex, rng } from './asset-loader';

export type Cam = { p: number[]; t: number[]; fov?: number };
export interface Shot { u: number[]; a: Cam; b?: Cam; soft?: boolean; flash?: number[] }
export interface Look { top: number; hor: number; fog: number[]; hemi: number[]; sun: number[]; shadow?: number; env?: number; exp?: number; sat?: number; warm?: number; vig?: number; center?: number[] }
export interface Inst { g: THREE.Group; look: (t: number) => Look; shots: Shot[]; update: (t: number, rig: any) => void; amb: any[]; mood: string }
export interface T { dur: number; s: number[]; e: number }
export type Builder = (T: T) => Inst;

const PI = Math.PI;
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const cA = new THREE.Color(), cB = new THREE.Color();
const mixC = (a: number, b: number, k: number) => cA.set(a).lerp(cB.set(b), k).getHex();
const mixN = (a: number[], b: number[], k: number) => a.map((v, i) => (i === 0 ? mixC(v, b[i], k) : v + (b[i] - v) * k));
export function mixLook(a: Look, b: Look, k: number): Look {
  if (k <= 0) return a; if (k >= 1) return b; const n = (x: number | undefined, y: number | undefined, d: number) => (x ?? d) + ((y ?? d) - (x ?? d)) * k;
  return { top: mixC(a.top, b.top, k), hor: mixC(a.hor, b.hor, k), fog: mixN(a.fog, b.fog, k), hemi: [mixC(a.hemi[0], b.hemi[0], k), mixC(a.hemi[1], b.hemi[1], k), a.hemi[2] + (b.hemi[2] - a.hemi[2]) * k], sun: mixN(a.sun, b.sun, k), shadow: n(a.shadow, b.shadow, 20), env: n(a.env, b.env, 0.4), exp: n(a.exp, b.exp, 1), sat: n(a.sat, b.sat, 1), warm: n(a.warm, b.warm, 0), vig: n(a.vig, b.vig, 0.4), center: k < 0.5 ? a.center : b.center };
}
export const DAY: Look = { top: 0x6a9fd6, hor: 0xead9b8, fog: [0xe6d6b6, 45, 300], hemi: [0xdce8ff, 0xb39468, 0.85], sun: [0xffe4bd, 3.1, 26, 36, 22], shadow: 24, env: 0.45, exp: 1, sat: 1, warm: 0.06, vig: 0.38 };
export const INT_DAY: Look = { ...DAY, hemi: [0xfff0dc, 0x8a6a4a, 0.5], sun: [0xffdcae, 3.6, -7, 5.2, 1.6], shadow: 7, env: 0.32, vig: 0.45 };
export const NIGHT: Look = { top: 0x060a16, hor: 0x121a2c, fog: [0x0a0e18, 10, 70], hemi: [0x40528a, 0x16110e, 0.32], sun: [0x8fa8e6, 0.75, -6, 5.5, 1.2], shadow: 7, env: 0.05, exp: 1.32, sat: 0.92, warm: 0, vig: 0.6 };
export const GOLD: Look = { ...DAY, top: 0x7aa2cc, hor: 0xf3d6a4, fog: [0xf0d3a2, 40, 280], sun: [0xffcf8f, 3.3, -30, 20, 26], hemi: [0xffe9cf, 0xb08a5a, 0.8], warm: 0.12 };
export const WINTER: Look = { top: 0x9aa6b4, hor: 0xcfd6dc, fog: [0xcfd6dc, 12, 90], hemi: [0xdfe8f4, 0x9aa0a8, 1.0], sun: [0xe6ecf6, 0.9, 20, 30, 20], shadow: 24, env: 0.4, exp: 0.95, sat: 0.7, warm: -0.06, vig: 0.5 };

export function stdUpdate(chars: Character[], ups: K.Updatable[], trees: THREE.Object3D[] = []) { return (t: number) => { for (const c of chars) c.update(t); for (const u of ups) u.update(t); if (trees.length) K.swayTrees(trees, t); }; }
function add(g: THREE.Object3D, o: THREE.Object3D, x = 0, y = 0, z = 0, ry = 0) { o.position.set(x, y, z); if (ry) o.rotation.y = ry; g.add(o); return o; }
const stick = (len = 0.07, c = 0x1a1a1a, r = 0.007) => K.cyl(r, r * 0.7, len, col(c, 0.9), 0, 0, 0, 6);

// ---------------------------------------------------------------- shared sets
export function alley(o: { len?: number; seed?: number; shops?: boolean; brick?: boolean; sides?: number[] } = {}) {
  const len = o.len ?? 44; const g = new THREE.Group(); const r = rng(o.seed ?? 5); const trees: THREE.Object3D[] = [];
  g.add(K.box(len + 60, 0.2, 4.2, mat('cobble'), 0, -0.1, 0)); g.add(K.box(240, 0.1, 240, mat('ground'), 0, -0.17, 0));
  const tints = [0xe2c59a, 0xd9b98c, 0xe8cfa6, 0xd2b488, 0xdcc096];
  for (const side of o.sides ?? [-1, 1]) { let x = -len / 2 - 20; let i = 0;
    while (x < len / 2 + 20) { const w = 5 + r() * 3.5, h = 3.3 + r() * 2.4, d = 5 + r() * 2; if (side < 0 && x < 0 && x + w > 0) x = 0.2 - w / 2 - 0.2; // keep the "home" house centred near x=0
      const hs = K.house({ w, h, d, win: 1 + (r() > 0.5 ? 1 : 0), tint: tints[Math.floor(r() * 5)], dome: r() > 0.82, upper: h > 4.6, brick: o.brick && r() > 0.5 });
      hs.position.set(x + w / 2, 0, side * (2.1 + d / 2)); if (side > 0) hs.rotation.y = PI; g.add(hs);
      if (o.shops && i % 2 === 0) { const aw = K.box(2.6, 0.04, 1.3, new THREE.MeshStandardMaterial({ color: [0x9a4a3a, 0xc9a76a, 0x4a6a6a][i % 3], roughness: 1, side: THREE.DoubleSide }), x + w / 2 + (side < 0 ? 1.4 : -1.4), 2.3, side * 1.5); aw.rotation.x = side * 0.25; g.add(aw);
        for (const sx of [-1.2, 1.2]) g.add(K.cyl(0.03, 0.03, 2.2, col(0x5a3d26), x + w / 2 + (side < 0 ? 1.4 : -1.4) + sx, 1.1, side * 0.95, 6));
        const items = ['wicker_basket_01', 'wooden_crate_01', 'Barrel_01', 'brass_pot_01', 'jug_01', 'ceramic_vase_01'];
        for (let k = 0; k < 4; k++) { const it = prop(items[Math.floor(r() * 6)], { h: 0.35 + r() * 0.3 }); it.position.set(x + w / 2 + (side < 0 ? 1.4 : -1.4) - 1 + k * 0.65, 0, side * (1.55 + r() * 0.3)); it.rotation.y = r() * 6; g.add(it); } }
      if (r() > 0.45) { const t = K.tree(r() > 0.4 ? 'poplar' : 'round', 7 + r() * 4, i + side * 9); t.position.set(x + w * r(), 0, side * (2.1 + d + 2 + r() * 5)); g.add(t); trees.push(t); }
      x += w + (r() > 0.75 ? 1.4 : 0.04); i++; } }
  return { g, trees };
}
/** Early kindergarten room: small furniture, cards, drawings, shelves. */
export function kgInterior(furnish = 1) {
  const g = new THREE.Group(); const W = 8.6, D = 6.6, H = 3.3;
  const rm = K.room({ w: W, d: D, h: H, wallMat: mat('plaster', 0xf1e6cc), floorMat: mat('planks', 0xb89468), W: [{ x: -1.5, y: 0.8, w: 1.4, h: 1.9, kind: 'orosi' }, { x: 1.5, y: 0.8, w: 1.4, h: 1.9, kind: 'win' }], E: [{ x: 2.2, y: 0, w: 1.3, h: 2.3, kind: 'doorOpen' }] });
  g.add(rm.g);
  add(g, K.rug(3.4, 2.4, 1), 0.4, 0, 0.4); add(g, K.rug(1.8, 2.6, 'kilim'), -2.9, 0, -1.2);
  for (const z of [-1.5, 1.5]) g.add(K.shaft(1.3, 1.8, 2.6, 0.9, 0.0, 0xffe6bb, 0.05).translateX(-W / 2 + 0.2).translateY(1.75).translateZ(z).rotateY(PI / 2));
  const bb = K.blackboard(null, 2.0, 1.1, false); add(g, bb, -1.4, 1.65, -D / 2 + 0.03);
  const letters = ['ا', 'ب', 'پ', 'ت', 'ث', 'ج']; const cards: THREE.Object3D[] = [];
  letters.forEach((l, i) => { const c = K.wallArt(cardTex(l, i), 0.3, 0.4); add(g, c, 2.95 - i * 0.42, 2.0, -D / 2 + 0.02); c.rotation.z = (i % 2 ? 1 : -1) * 0.03; cards.push(c); });
  g.add(K.box(2.6, 0.01, 0.01, col(0x6a5a3a), 1.9, 2.22, -D / 2 + 0.02));
  ['flower', 'tree', 'mountains', 'forest', 'flower', 'tree'].forEach((k, i) => { const dwg = K.wallArt(drawingTex(k), 0.42, 0.42); add(g, dwg, -3.2 + i * 1.25, 1.7 + (i % 2) * 0.15, D / 2 - 0.02, PI); dwg.rotation.z = (i % 3 - 1) * 0.04; });
  const shelf = prop('wooden_bookshelf_worn', { h: 1.5 }); add(g, shelf, W / 2 - 0.35, 0, -1.6, -PI / 2);
  for (let i = 0; i < 3; i++) { const b = prop('book_encyclopedia_set_01', { h: 0.22 }); add(g, b, W / 2 - 0.35, 1.5, -2.0 + i * 0.4, -PI / 2); }
  for (const z of [-1.5, 1.5]) { const p = prop('planter_pot_clay', { h: 0.2 }); add(g, p, -W / 2 + 0.12, 0.82, z + 0.3); g.add(K.sph(0.13, col(0x5d7f3e, 1), -W / 2 + 0.12, 1.1, z + 0.3)); g.add(K.sph(0.04, col(0xc8423a, 0.8), -W / 2 + 0.16, 1.2, z + 0.34)); }
  const tables = [[-2.0, 0.6], [0.7, 1.4], [2.0, -0.9]]; const seats: number[][] = []; const chairs: THREE.Object3D[] = [];
  tables.forEach(([tx, tz], i) => {
    if (furnish) { const t = prop('painted_wooden_table', { h: 0.4 }); add(g, t, tx, 0, tz, i * 0.2); }
    for (const [dx, dz, ry] of [[0, 0.52, PI], [0, -0.52, 0], [0.62, 0, -PI / 2], [-0.62, 0, PI / 2]]) { seats.push([tx + dx, tz + dz, ry, tx, tz]); const ch = prop('painted_wooden_chair_01', { h: 0.48 }); add(g, ch, tx + dx * 1.12, 0, tz + dz * 1.12, ry); chairs.push(ch); }
  });
  const desk = prop('wooden_table_02', { h: 0.72 }); add(g, desk, 2.9, 0, -2.5, 0);
  add(g, prop('book_encyclopedia_set_01', { h: 0.2 }), 3.1, 0.72, -2.5, 0.4);
  const dustP = K.dust(90, 5, 2.6, 5); g.add(dustP.g);
  return { g, glow: rm.glow, seats, chairs, cards, W, D, door: [W / 2 + 0.9, 2.2], bb, dustP };
}
export const KG_LOOK: Look = { ...INT_DAY, sun: [0xffe0b4, 3.4, -7, 4.6, 0.8], hemi: [0xfff2e0, 0x9a7a55, 0.72], env: 0.45, warm: 0.08, shadow: 8 };
/** seat a group of kindergarten children around the tables */
export function kgKids(g: THREE.Object3D, seats: number[][], n: number, chars: Character[], skip: number[] = []) {
  const kids: Character[] = []; const clips = ['sitChairWrite', 'sitChairRead', 'sitChair', 'sitChairWrite'];
  for (let i = 0, s = 0; i < n && s < seats.length; s++) { if (skip.includes(s)) continue; const k = i % 3 === 1 ? Cast.girl(i) : Cast.boy(i + 2, 'kid'); const st = seats[s]; k.at(st[0], st[1], st[2]).do(0, clips[(i * 3) % 4]); g.add(k.root); chars.push(k); kids.push(k);
    const sl = K.box(0.16, 0.008, 0.12, col(i % 2 ? 0xefe5cc : 0x2a2f2c, 0.9), st[3] + (st[0] - st[3]) * 0.45, 0.405, st[4] + (st[1] - st[4]) * 0.45); sl.rotation.y = st[2]; g.add(sl); i++; }
  return kids;
}
/** Classroom with benches (Caucasus / Marand schools). */
export function classroom(style: 'caucasus' | 'marand') {
  const g = new THREE.Group(); const W = 8, D = 7, H = 3.6; const ca = style === 'caucasus';
  const rm = K.room({ w: W, d: D, h: H, wallMat: mat('plaster', ca ? 0xe6e2d4 : 0xefe2c4), floorMat: ca ? mat('planks', 0x9a7650) : mat('brickFloor'), beams: !ca,
    W: [-2, 0.4, 2.8].map((x) => ({ x, y: 0.9, w: 1.2, h: 2.0, kind: (ca ? 'win' : 'orosi') as any })), E: [{ x: -2.4, y: 0, w: 1.2, h: 2.3, kind: 'doorOpen' }] });
  g.add(rm.g);
  for (const z of [-2, 0.4, 2.8]) g.add(K.shaft(1.1, 1.9, 2.8, 0.9, 0, 0xffe9c4, 0.05).translateX(-W / 2 + 0.2).translateY(1.9).translateZ(-z).rotateY(PI / 2));
  if (!ca) add(g, K.rug(3, 4.4, 2), 0.4, 0, 0.8);
  const seats: number[][] = [];
  for (let row = 0; row < 3; row++) for (const sx of [-1, 1]) { const x = sx * 1.3 + 0.3, z = -0.3 + row * 1.25;
    g.add(K.box(1.9, 0.04, 0.3, col(0x6a4a2e, 0.7), x, 0.3, z + 0.42), K.box(0.05, 0.3, 0.26, col(0x5a3d26, 0.7), x - 0.9, 0.15, z + 0.42), K.box(0.05, 0.3, 0.26, col(0x5a3d26, 0.7), x + 0.9, 0.15, z + 0.42));
    g.add(K.box(1.9, 0.04, 0.42, col(0x6a4a2e, 0.7), x, 0.5, z - 0.05), K.box(0.05, 0.5, 0.36, col(0x5a3d26, 0.7), x - 0.9, 0.25, z - 0.05), K.box(0.05, 0.5, 0.36, col(0x5a3d26, 0.7), x + 0.9, 0.25, z - 0.05));
    for (const k of [-0.5, 0.5]) seats.push([x + k, z + 0.42, PI, x + k, z - 0.05]); }
  const desk = prop('wooden_table_02', { h: 0.76 }); add(g, desk, 2.4, 0, -2.6, 0); add(g, prop('painted_wooden_bench', { w: 1.5 }), W / 2 - 0.45, 0, 1.6, -PI / 2);
  const dustP = K.dust(100, 6, 2.8, 6); g.add(dustP.g);
  return { g, seats, W, D, dustP, glow: rm.glow };
}
/** Jabbar's study: desk, oil lamp, books, cards, board. */
export function studyRoom() {
  const g = new THREE.Group(); const W = 5, D = 4.4, H = 3;
  const rm = K.room({ w: W, d: D, h: H, W: [{ x: 0.2, y: 0.9, w: 1.3, h: 1.7, kind: 'win' }], floorMat: mat('brickFloor') }); g.add(rm.g);
  add(g, K.rug(2.6, 3.2, 0), 0, 0, 0.2);
  const sh = K.shaft(1.2, 1.6, 2.4, 0.9, 0, 0xffe6bb, 0.06).translateX(-W / 2 + 0.2).translateY(1.75).translateZ(-0.2).rotateY(PI / 2); g.add(sh);
  const desk = prop('wooden_table_02', { h: 0.74 }); add(g, desk, -0.5, 0, -0.9, 0);
  const chair = prop('painted_wooden_chair_01', { h: 0.9 }); add(g, chair, -0.5, 0, -0.25, PI);
  const lamp = prop('vintage_oil_lamp', { h: 0.36 }); add(g, lamp, -1.0, 0.74, -1.1); const flame = K.lampGlow(); add(g, flame, -1.0, 0.74 + 0.2, -1.1);
  add(g, prop('book_encyclopedia_set_01', { h: 0.24 }), 0.05, 0.74, -1.15, 0.2); add(g, K.bookOpen(), -0.15, 0.76, -0.95, 0.5); add(g, K.inkSet(), -0.82, 0.74, -0.8);
  for (let i = 0; i < 3; i++) { const n = K.niche(0.7, 0.9); add(g, n, -1.5 + i * 1.5, 1.25, -D / 2 + 0.005); if (i !== 1) add(g, K.bookClosed([0x6a2a22, 0x2a4a5a, 0x4a5a2a][i], 0.2, 0.26, 0.05), -1.5 + i * 1.5, 1.28, -D / 2 + 0.08, 0.3); }
  add(g, prop('brass_vase_01', { h: 0.3 }), 0, 1.28, -D / 2 + 0.09);
  add(g, prop('wooden_bookshelf_worn', { h: 1.7 }), W / 2 - 0.3, 0, 1.0, -PI / 2);
  const cards: THREE.Object3D[] = []; const letters = ['ا', 'ب', 'پ', 'ت', 'ج', 'د', 'ر', 'س'];
  letters.forEach((l, i) => { const c = K.wallArt(cardTex(l, i), 0.27, 0.36); add(g, c, W / 2 - 0.02, 2.05 - Math.floor(i / 4) * 0.46, -0.3 - (i % 4) * 0.34, -PI / 2); cards.push(c); });
  const dustP = K.dust(60, 4, 2.4, 4); g.add(dustP.g);
  return { g, lamp, flame, cards, sh, dustP, W, D };
}
function walkers(g: THREE.Object3D, chars: Character[], dur: number, z0: number, list: [Character, number, number, number][]) { // [char, startX, endX, zOffset]
  for (const [c, x0, x1, dz] of list) { c.at(x0, z0 + dz, x1 > x0 ? PI / 2 : -PI / 2).walk(0, dur, [x1, z0 + dz]); g.add(c.root); chars.push(c); }
}

// ================================================================ SCENE 1 — a child with a curious mind
export const scene1: Builder = (T) => {
  const g = new THREE.Group(); const chars: Character[] = []; const ups: K.Updatable[] = []; const AZ = 100;
  const al = alley({ seed: 5 }); al.g.position.z = AZ; g.add(al.g, K.sky(DAY.top, DAY.hor), K.mountains());
  const cl = K.clouds(); g.add(cl.g); ups.push(cl);
  walkers(g, chars, T.dur, AZ, [[Cast.man(1), -16, 9, 0.9], [Cast.woman(0), 14, -6, -0.8], [Cast.boy(4), 20, 2, 0.3]]);
  // home interior at the origin
  const rm = K.room({ w: 5, d: 4.4, h: 3, W: [{ x: -0.3, y: 0.55, w: 1.5, h: 2.0, kind: 'orosi' }, { x: 1.5, y: 0.9, w: 0.8, h: 1.4, kind: 'win' }], E: [{ x: 1.2, y: 0, w: 1.1, h: 2.2, kind: 'door' }] }); g.add(rm.g);
  add(g, K.rug(3.2, 3.6, 0), 0, 0, 0); add(g, K.cushion(), 1.2, 0, -1.9); add(g, K.cushion(0.8, 0.5, 0x3a4a6a), 0.3, 0, -1.95);
  for (let i = 0; i < 3; i++) add(g, K.niche(0.7, 0.9), -1.5 + i * 1.5, 1.25, -2.195);
  add(g, prop('vintage_oil_lamp', { h: 0.34 }), -1.5, 1.28, -2.1); add(g, prop('book_encyclopedia_set_01', { h: 0.22 }), 0, 1.28, -2.1, 0.2); add(g, prop('brass_vase_01', { h: 0.3 }), 1.5, 1.28, -2.1);
  for (const z of [0.3, -1.5]) g.add(K.shaft(z > 0 ? 1.4 : 0.7, 1.7, 2.6, 0.95, 0.1, 0xffe2b0, 0.07).translateX(-2.3).translateY(z > 0 ? 1.6 : 1.7).translateZ(z).rotateY(PI / 2));
  const dustP = K.dust(110, 4, 2.4, 3.6); g.add(dustP.g); ups.push(dustP);
  const jb = Cast.jabbarChild().at(-0.5, 0.1, 0.55); g.add(jb.root); chars.push(jb);
  const tD = T.dur * 0.66; // start drawing
  jb.do(0, 'sitFloorRead').do(tD - 1, 'sitFloorWrite', 1.4).look(T.dur * 0.52, T.dur * 0.58, V(-2.5, 1.6, 0.3)).look(T.dur * 0.585, T.dur * 0.64, V(2.4, 1.3, 1.0)).expr(0, 0.1, 0.2).expr(T.dur * 0.55, 0.5, 0.35).expr(tD + 4, 0, 0.5).expr(T.dur - 3, 0.2, 0.75);
  const heldBook = K.bookOpen(0.26, 0.19); heldBook.rotation.set(-1.2, 0, 0.0); jb.hold('L', heldBook, -0.1, -0.02, 0.05);
  const pen = stick(0.09, 0x3a2a1a); pen.rotation.x = 0.5; jb.hold('R', pen, 0, -0.03, 0.02);
  jb.update(tD + 3); const hp = jb.handWorld('R');
  const floorBook = add(g, K.bookOpen(0.26, 0.19), 0.15, 0.03, 0.75, 0.6);
  const kinds = ['flower', 'tree', 'mountains', 'forest']; const sk = kinds.map((k) => new Sketch(k));
  const active = K.paper(sk[0].tex, 0.3, 0.3); add(g, active, hp.x + 0.02, 0.024, hp.z + 0.03, 0); active.rotation.z = 0.5;
  const done = kinds.map((_, i) => { const p = K.paper(sk[i].tex, 0.3, 0.3); add(g, p, hp.x + [-0.42, 0.4, -0.3, 0.52][i], 0.022 + i * 0.001, hp.z + [0.22, 0.3, 0.55, -0.1][i]); p.rotation.z = [0.3, -0.5, 0.9, 0.1][i]; return p; });
  const segs = kinds.map((_, i) => tD + 0.5 + i * ((T.dur - tD - 1.5) / 4)); const segL = (T.dur - tD - 1.5) / 4;
  const upd = stdUpdate(chars, ups, al.trees);
  const hx = hp.x, hz = hp.z;
  return { g, mood: 'warm', amb: [['birds', 0, 0.45, 0.5], ['wind', 0, 0.4, 0.25], ['steps', 0.27, 0.4, 0.3], ['paper', 0.42, 0.64, 0.5], ['scratch', 0.67, 0.98, 0.45]],
    look: (t) => (t < T.dur * 0.405 ? { ...DAY, center: [0, 0, AZ] } : { ...INT_DAY, center: [0, 0, 0] }),
    shots: [
      { u: [0, 0.265], a: { p: [-22, 26, AZ + 30], t: [4, 3, AZ - 6], fov: 38 }, b: { p: [-13, 6.5, AZ + 3], t: [3, 2.2, AZ - 1], fov: 38 } },
      { u: [0.265, 0.405], a: { p: [-9, 1.75, AZ + 0.6], t: [-0.4, 1.5, AZ - 1.2], fov: 36 }, b: { p: [-1.4, 1.6, AZ + 1.2], t: [-0.9, 1.3, AZ - 2.1], fov: 34 }, soft: true },
      { u: [0.405, 0.53], a: { p: [2.0, 1.5, 1.9], t: [-0.6, 0.6, 0], fov: 36 }, b: { p: [1.5, 1.2, 1.7], t: [-0.6, 0.55, 0], fov: 34 }, soft: true },
      { u: [0.53, 0.655], a: { p: [0.35, 0.72, 1.25], t: [-0.5, 0.68, 0.1], fov: 26 }, b: { p: [0.15, 0.74, 1.1], t: [-0.5, 0.7, 0.1], fov: 24 } },
      { u: [0.655, 0.86], a: { p: [hx + 0.25, 0.75, hz + 0.5], t: [hx, 0.02, hz + 0.02], fov: 30 }, b: { p: [hx - 0.1, 0.6, hz + 0.42], t: [hx, 0.02, hz], fov: 26 }, soft: true },
      { u: [0.86, 1], a: { p: [0.5, 0.6, 1.45], t: [-0.45, 0.6, 0.15], fov: 28 }, b: { p: [1.5, 1.25, 2.0], t: [-0.4, 0.5, 0.2], fov: 34 } },
    ],
    update: (t) => { upd(t); al.g.visible = t < T.dur * 0.405; const drawing = t > tD; heldBook.visible = !drawing; pen.visible = drawing; floorBook.visible = drawing;
      let idx = 0; for (let i = 0; i < 4; i++) if (t >= segs[i]) idx = i;
      const p = (t - segs[idx]) / (segL - 0.4); sk[idx].set(p); (active.material as any).map = sk[idx].tex; active.visible = t > tD - 2 && p < 1.02;
      done.forEach((d, i) => (d.visible = i < idx || (i === idx && p >= 1.02))); } };
};

// ================================================================ SCENE 2 — the night of ideas
export const scene2: Builder = (T) => {
  const g = new THREE.Group(); const chars: Character[] = []; const ups: K.Updatable[] = [];
  const rm = K.room({ w: 5.4, d: 4.6, h: 3, W: [{ x: 0.6, y: 0.9, w: 1.1, h: 1.6, kind: 'win' }] }); g.add(rm.g, K.sky(NIGHT.top, NIGHT.hor));
  add(g, K.rug(3.6, 3.6, 1), -0.3, 0, 0.2); const ko = K.korsi(); add(g, ko, -0.5, 0, 0.1);
  for (let i = 0; i < 3; i++) add(g, K.niche(0.7, 0.9, 0x9a8a6c), -1.6 + i * 1.6, 1.25, -2.295);
  const lamp = prop('vintage_oil_lamp', { h: 0.34 }); add(g, lamp, 0, 1.28, -2.2); add(g, prop('book_encyclopedia_set_01', { h: 0.2 }), -1.6, 1.28, -2.2);
  // hearth in the north wall corner
  g.add(K.box(1.0, 1.1, 0.5, mat('adobe', 0xb89a70), 2.0, 0.55, -2.1), K.box(0.6, 0.6, 0.3, col(0x120c08, 1), 2.0, 0.32, -1.92));
  const fr = K.fire(1.1); add(g, fr.g, 2.0, 0.04, -1.85); ups.push(fr);
  const ember = K.fire(0.5); add(g, ember.g, 1.55, 0.03, 0.95); ups.push(ember); g.add(K.cyl(0.2, 0.15, 0.06, col(0x3a2a20, 0.6, 0.6), 1.55, 0.02, 0.95));
  const coal = add(g, K.box(0.07, 0.025, 0.03, col(0x141414, 1), 0, 0, 0), 1.32, 0.02, 0.53, 0.5);
  // sleeping family (lying around the korsi, under the quilt)
  const sleepers = [Cast.father(), Cast.woman(1), Cast.boy(3, 'kid')];
  [[-0.5, -0.15, 0], [-0.75, 0.1, PI / 2], [-0.5, 0.55, PI]].forEach(([x, z, ry], i) => { const c = sleepers[i]; c.at(x, z, ry, 0.1).do(0, 'sleep'); g.add(c.root); chars.push(c); c.expr(0, 0, 0.1);
    const pil = K.sph(0.2, col(0xd9cdb4, 1), x - Math.sin(ry) * 0.0, 0.06, z - Math.cos(ry) * 0.0, 1.5, 0.35, 1); pil.position.set(x + Math.sin(ry + PI) * (c.height - 0.15), 0.06, z + Math.cos(ry + PI) * (c.height - 0.15)); g.add(pil); });
  const jb = Cast.jabbarChild().at(0.9, 0.35, 1.2); g.add(jb.root); chars.push(jb);
  const tReach = T.s[2] + 4.2, tWalk = tReach + 2.6, tWrite = tWalk + 2.4;
  const wallX = 2.7 - 0.012, standX = 2.7 - 0.5;
  jb.do(0, 'sitFloor').do(tReach, 'sitFloorWrite', 1).do(tReach + 2.1, 'stand', 0.8).walk(tWalk, tWrite - 0.2, [standX, 0.55], PI / 2).do(tWrite - 0.4, 'writeWall', 0.8)
    .look(3, T.s[1] - 1, V(2.0, 0.5, -1.8), 0.8).look(T.s[1], T.s[2], V(2.6, 2.1, 0.9), 0.8).look(T.s[2] + 0.3, tReach - 0.2, V(0, 1.4, -2.2)).expr(0, 0.3, 0.1).expr(T.s[1], 0.6, 0.3).expr(tWrite, -0.2, 0.45);
  const ch = stick(0.06, 0x101010, 0.012); ch.rotation.x = 1.2; jb.hold('R', ch, 0, -0.04, 0.03);
  const poem = new WrittenText(['اگر هر خانه را باشد چراغی', 'شود دنیای ما سرسبز باغی'], { w: 1024, h: 300, size: 74, color: '#1c1a18', weight: 500 });
  const pw = 1.5, ph = 0.44; const pm = K.wallArt(poem.tex, pw, ph, true); (pm.material as any).alphaTest = 0.02;
  jb.update(tWrite + 3); const hp0 = jb.handWorld('R').clone(); const py = hp0.y + 0.06, pz = 0.62;
  add(g, pm, wallX, py, pz, -PI / 2);
  (jb as any).nudge = (t: number) => { if (t < tWrite - 0.4) return [0, 0]; const [u] = poem.set(sm((t - tWrite) / (T.dur - tWrite - 1.2))); const tipZ = pz + (u - 0.5) * pw; return [0, (tipZ - hp0.z) * sm((t - tWrite + 0.4) / 0.8)]; };
  const upd = stdUpdate(chars, ups);
  return { g, mood: 'night', amb: [['fire', 0, 1, 0.5], ['wind', 0, 1, 0.12], ['steps', (tWalk + 0.3) / T.dur, (tWrite - 0.3) / T.dur, 0.2], ['scratch', tWrite / T.dur, 0.98, 0.55]],
    look: () => NIGHT,
    shots: [
      { u: [0, 0.2], a: { p: [-2.2, 2.3, 2.1], t: [0.3, 0.5, -0.4], fov: 40 }, b: { p: [-1.6, 1.9, 2.0], t: [0.5, 0.5, -0.2], fov: 38 } },
      { u: [0.2, (T.s[2] - 0.3) / T.dur], a: { p: [2.15, 0.78, 1.15], t: [0.9, 0.62, 0.35], fov: 30 }, b: { p: [1.95, 0.74, 0.95], t: [0.9, 0.66, 0.35], fov: 26 } },
      { u: [(T.s[2] - 0.3) / T.dur, tReach / T.dur], a: { p: [0.9, 1.5, 0.3], t: [0, 1.4, -2.2], fov: 30 }, b: { p: [0.6, 1.2, 0.6], t: [-0.5, 0.5, -1.5], fov: 34 }, soft: true },
      { u: [tReach / T.dur, tWrite / T.dur], a: { p: [1.9, 0.5, 1.7], t: [1.2, 0.25, 0.5], fov: 30 }, b: { p: [0.6, 1.0, 2.0], t: [2.0, 0.8, 0.6], fov: 34 } },
      { u: [tWrite / T.dur, 0.86], a: { p: [2.05, py + 0.02, pz + 0.75], t: [wallX, py, pz + 0.2], fov: 24 }, b: { p: [2.0, py + 0.03, pz - 0.2], t: [wallX, py, pz - 0.25], fov: 22 }, soft: true },
      { u: [0.86, 1], a: { p: [0.9, 1.1, 1.3], t: [2.6, py - 0.1, 0.5], fov: 30 }, b: { p: [0.2, 1.4, 1.7], t: [2.6, py - 0.2, 0.4], fov: 34 } },
    ],
    update: (t, rig) => { upd(t); coal.visible = t < tReach + 1.4; ch.visible = !coal.visible;
      rig.pt(0, 0xff8a3c, 5.5 * K.flicker(t), 2.0, 0.6, -1.5, 9); rig.pt(1, 0xff6a28, 1.6 * K.flicker(t + 3), 1.55, 0.3, 0.95, 4); rig.pt(2, 0x7f98e0, 1.0, -2.2, 1.9, -0.6, 6); } };
};

// ================================================================ SCENE 3 — the old maktab
export const scene3: Builder = (T) => {
  const g = new THREE.Group(); const chars: Character[] = []; const ups: K.Updatable[] = [];
  const W = 8, D = 6.4;
  const rm = K.room({ w: W, d: D, h: 3.4, wallMat: mat('adobe', 0xe6cfa8), W: [-1.6, 1.4].map((x) => ({ x, y: 0.7, w: 1.3, h: 1.9, kind: 'orosi' as const })), E: [{ x: 2.2, y: 0, w: 1.2, h: 2.2, kind: 'door' }] }); g.add(rm.g, K.sky(DAY.top, DAY.hor));
  add(g, K.rug(3, 4.6, 0), -1.6, 0, 0.3); add(g, K.rug(3, 4.6, 2), 1.6, 0, 0.3); add(g, K.rug(2.2, 1.4, 'kilim'), 0, 0, -2.3);
  for (const z of [-1.4, 1.6]) g.add(K.shaft(1.2, 1.8, 3.0, 0.95, 0, 0xffe2b0, 0.07).translateX(-W / 2 + 0.2).translateY(1.6).translateZ(z).rotateY(PI / 2));
  for (let i = 0; i < 4; i++) { add(g, K.niche(0.7, 0.9, 0xb89a70), -2.7 + i * 1.8, 1.3, -D / 2 + 0.005); if (i % 2 === 0) add(g, K.bookClosed(0x5a2a22, 0.2, 0.26, 0.06), -2.7 + i * 1.8, 1.33, -D / 2 + 0.08, 0.2); else add(g, prop(i === 1 ? 'jug_01' : 'brass_vase_01', { h: 0.3 }), -2.7 + i * 1.8, 1.33, -D / 2 + 0.09); }
  const dustP = K.dust(140, 6, 2.6, 5); g.add(dustP.g); ups.push(dustP);
  const tch = Cast.akhund().at(0, -2.2, 0).do(0, 'sitFloorRead').do(T.dur * 0.3, 'sitFloor', 1.5, { armR: [-0.9, 0, -0.2], foreR: [-1.3, 0, 0] }).do(T.dur * 0.62, 'sitFloorRead', 1.5); g.add(tch.root); chars.push(tch);
  add(g, K.cushion(0.9, 0.55), 0, 0, -2.85); add(g, K.lowDesk(0.8, 0.4, 0.3), 0, 0, -1.6); add(g, K.bookOpen(0.34, 0.24), 0, 0.33, -1.6); add(g, K.inkSet(), 0.28, 0.315, -1.6);
  // children in a U on the rugs
  const spots: number[][] = []; for (let i = 0; i < 4; i++) { spots.push([-2.3, -0.9 + i * 0.95, PI / 2 + 0.25]); spots.push([2.3, -0.9 + i * 0.95, -PI / 2 - 0.25]); } spots.push([-1.0, 2.5, PI], [1.0, 2.5, PI], [0, 2.3, PI]);
  let jb!: Character;
  spots.forEach(([x, z, ry], i) => { const isJ = i === 3; const c = isJ ? Cast.jabbarChild() : Cast.boy(i); c.at(x, z, ry).do(0, i % 4 === 2 ? 'sitFloorWrite' : 'sitFloorRead'); g.add(c.root); chars.push(c); if (isJ) jb = c;
    const fx = x + Math.sin(ry) * 0.5, fz = z + Math.cos(ry) * 0.5; if (i % 4 === 2) { const pp = K.box(0.2, 0.01, 0.28, col(0xefe5cc, 0.9), fx, 0.03, fz); pp.rotation.y = ry; g.add(pp); } else add(g, K.rahl(), fx, 0, fz, ry + PI / 2);
    if (!isJ && i % 3 === 0) c.look(T.dur * 0.3, T.dur * 0.6, tch); });
  jb.look(T.dur * 0.72, T.dur * 0.86, V(-4, 2, 0.5)).expr(0, 0.1, 0.2).expr(T.dur * 0.75, 0.5, 0.4);
  const upd = stdUpdate(chars, ups);
  return { g, mood: 'warm', amb: [['room', 0, 1, 0.3], ['paper', 0.1, 0.9, 0.35], ['birds', 0, 1, 0.15]], look: () => ({ ...INT_DAY, shadow: 8 }),
    shots: [
      { u: [0, 0.28], a: { p: [3.4, 2.9, 2.9], t: [-0.6, 0.6, -0.8], fov: 44 }, b: { p: [2.6, 2.2, 2.8], t: [-0.6, 0.6, -1.0], fov: 42 } },
      { u: [0.28, 0.52], a: { p: [-0.8, 0.6, -1.0], t: [-2.3, 0.55, -0.4], fov: 34 }, b: { p: [-0.8, 0.6, 1.6], t: [-2.3, 0.55, 2.0], fov: 34 } },
      { u: [0.52, 0.74], a: { p: [0.8, 0.9, 1.6], t: [0, 0.75, -2.2], fov: 32 }, b: { p: [0.4, 0.85, 0.8], t: [0, 0.75, -2.2], fov: 30 }, soft: true },
      { u: [0.74, 1], a: { p: [1.1, 0.75, 0.5], t: [2.25, 0.55, 0.0], fov: 28 }, b: { p: [1.3, 0.7, 0.35], t: [2.25, 0.58, 0.0], fov: 24 }, soft: true },
    ], update: (t) => upd(t) };
};

// ================================================================ SCENE 4 — learning from his father
export const scene4: Builder = (T) => {
  const g = new THREE.Group(); const chars: Character[] = []; const ups: K.Updatable[] = []; const trees: THREE.Object3D[] = [];
  g.add(K.sky(DAY.top, DAY.hor), K.mountains()); const ground = K.box(200, 0.2, 200, mat('ground'), 0, -0.1, 0); g.add(ground);
  const snowG = K.box(200, 0.2, 200, mat('snow'), 0, -0.06, 0); g.add(snowG);
  const arch = K.mosqueArch(); g.add(arch);
  const panel = K.gachPanel(1.3, 1.7, 1); add(g, panel, 2.75, 0.7, 0.48); const items: THREE.Object3D[] = panel.userData.items;
  add(g, K.brickPile(6, 4, 2), -3.6, 0, 2.6, 0.3); add(g, K.brickPile(5, 3, 2), -1.2, 0, 3.4, -0.2); add(g, prop('wooden_bucket_01', { h: 0.38 }), 3.6, 0, 1.7); add(g, prop('wooden_ladder', { h: 4.3 }), -2.2, 0, 0.9, 0).rotation.x = -0.18;
  g.add(K.box(1.1, 0.16, 0.6, col(0x6a5a48, 0.9), 1.4, 0.08, 2.5), K.box(0.98, 0.04, 0.48, col(0xeeeae0, 0.6), 1.4, 0.16, 2.5)); // plaster trough
  for (const [x, z, w, h] of [[-14, -9, 7, 4], [-6, -12, 6, 3.4], [9, -11, 8, 4.4], [16, -7, 6, 3.6], [-18, 2, 6, 3.6]]) add(g, K.house({ w, h, d: 6, dome: w > 7 }), x, 0, z);
  for (const [x, z] of [[-9, -5], [7, -6], [12, 3], [-12, 6]]) { const t = K.tree('poplar', 8, x); add(g, t, x, 0, z); trees.push(t); }
  const snowBits = [K.box(6.2, 0.07, 1.2, mat('snow'), 0, 4.07, 1.5), K.box(6.8, 0.1, 1.0, mat('snow'), 0, 6.15, 0), K.box(1.5, 0.08, 0.5, mat('snow'), -3.0, 0.3, 2.65)]; snowBits.forEach((s) => g.add(s));
  const sf = K.snowfall(700, 34, 12, 30); g.add(sf.g); ups.push(sf);
  const tW = T.s[2] - 0.6, tC = T.s[3] - 0.4; // winter starts, confectionery starts
  const father = Cast.father().at(2.75, 1.15, PI).do(0, 'plaster'); const tr = K.box(0.1, 0.012, 0.18, col(0x8a8a8a, 0.4, 0.8), 0, 0, 0); father.hold('R', tr, 0, -0.06, 0.03); g.add(father.root); chars.push(father);
  const jb = Cast.jabbarTeen().at(1.4, 3.15, PI).do(0, 'stir').do(T.s[0] + 1, 'stand', 1).walk(T.s[0] + 2, T.s[0] + 5, [1.75, 1.5], PI + 0.5).look(T.s[0] + 4, T.s[1] + 2, V(2.75, 1.6, 0.5)).do(T.s[1] + 2.5, 'plaster', 1.2).expr(0, 0.2, 0.3); g.add(jb.root); chars.push(jb);
  const paddle = stick(0.9, 0x6a4a2e, 0.015);
  // confectionery workshop (far offset)
  const CX = 60; const cg = new THREE.Group(); cg.position.x = CX; g.add(cg);
  const rm = K.room({ w: 5.6, d: 4.4, h: 3, wallMat: mat('adobe', 0xd9bf94), W: [{ x: 0, y: 1.0, w: 1.1, h: 1.4, kind: 'win' }] }); cg.add(rm.g);
  cg.add(K.box(1.2, 0.5, 1.2, mat('brick'), 1.4, 0.25, -1.2)); const pot = prop('brass_pot_01', { h: 0.55 }); add(cg, pot, 1.4, 0.5, -1.2); const cf = K.fire(0.9); add(cg, cf.g, 1.4, 0.05, -0.55); ups.push(cf);
  cg.add(K.box(2.6, 0.06, 0.8, col(0x6a4a2e, 0.7), -0.9, 0.82, 0.3), K.box(0.08, 0.82, 0.7, col(0x5a3d26, 0.7), -2.1, 0.41, 0.3), K.box(0.08, 0.82, 0.7, col(0x5a3d26, 0.7), 0.3, 0.41, 0.3));
  for (let i = 0; i < 4; i++) add(cg, K.sweetsTray(i, 0.25), -1.8 + i * 0.6, 0.85, 0.3); for (let i = 0; i < 3; i++) add(cg, K.sugarLoaf(0.34), -1.6 + i * 0.4, 1.63, -2.05);
  cg.add(K.box(2.4, 0.04, 0.3, col(0x5a3d26, 0.7), -1.2, 1.6, -2.05)); add(cg, prop('brass_pan_01', { w: 0.5 }), 0.4, 1.62, -2.05); add(cg, prop('jug_01', { h: 0.35 }), 2.4, 0, 0.9); add(cg, prop('Barrel_01', { h: 0.8 }), 2.3, 0, 1.6); add(cg, prop('wicker_basket_01', { h: 0.3 }), -2.4, 0, 1.4);
  const f2 = Cast.father(true); f2.at(1.4, -0.35, PI).do(0, 'stir'); const pd2 = stick(0.8, 0x6a4a2e, 0.015); f2.hold('R', pd2, 0, 0.2, 0.05); cg.add(f2.root); chars.push(f2);
  const j2 = Cast.jabbarTeen().at(-0.9, 0.95, PI).do(0, 'stand', 0, { armL: [-0.9, 0, 0.05], foreL: [-0.8, 0, -0.2], armR: [-0.9, 0, -0.05], foreR: [-0.8, 0, 0.2] }).look(tC + 4, T.dur, f2).expr(0, 0.3, 0.3); cg.add(j2.root); chars.push(j2);
  jb.hold('R', paddle, 0, 0.25, 0.05);
  const upd = stdUpdate(chars, ups, trees);
  const WIN = { ...WINTER, center: [0, 0, 0] }, CONF: Look = { ...WINTER, hemi: [0xbcc8dc, 0x6a5a48, 0.35], sun: [0xcfdcf0, 1.2, -7, 5, 1], shadow: 7, env: 0.15, sat: 0.95, warm: 0.08, center: [CX, 0, 0], fog: [0xcfd6dc, 20, 120] };
  return { g, mood: 'work', amb: [['work', 0, tW / T.dur, 0.5], ['birds', 0, tW / T.dur, 0.2], ['wind', tW / T.dur, tC / T.dur, 0.7], ['fire', tC / T.dur, 1, 0.5], ['wind', tC / T.dur, 1, 0.15]],
    look: (t) => (t < tW ? { ...DAY, center: [0, 0, 0] } : t < tC ? WIN : CONF),
    shots: [
      { u: [0, (T.s[0] + 1.5) / T.dur], a: { p: [-7, 2.2, 11], t: [0.5, 2.8, 0], fov: 40 }, b: { p: [-3.5, 1.9, 8.5], t: [1, 2.6, 0], fov: 38 } },
      { u: [(T.s[0] + 1.5) / T.dur, T.s[1] / T.dur], a: { p: [4.6, 1.5, 3.4], t: [2.2, 1.3, 1.2], fov: 32 }, b: { p: [3.9, 1.5, 3.1], t: [2.3, 1.4, 1.0], fov: 30 } },
      { u: [T.s[1] / T.dur, tW / T.dur], a: { p: [1.95, 1.95, 2.2], t: [2.8, 1.6, 0.5], fov: 28 }, b: { p: [2.35, 1.85, 2.45], t: [2.9, 1.55, 0.5], fov: 26 }, soft: true },
      { u: [tW / T.dur, tC / T.dur], a: { p: [-6, 3.2, 10], t: [0, 2.6, 0], fov: 40 }, b: { p: [-4, 2.6, 9], t: [0.4, 2.6, 0], fov: 40 }, soft: true },
      { u: [tC / T.dur, (tC + (T.dur - tC) * 0.5) / T.dur], a: { p: [CX - 0.2, 1.8, 2.0], t: [CX + 1.2, 1.0, -0.6], fov: 40 }, b: { p: [CX + 0.1, 1.7, 1.9], t: [CX + 1.2, 1.0, -0.7], fov: 38 }, soft: true },
      { u: [(tC + (T.dur - tC) * 0.5) / T.dur, 1], a: { p: [CX - 2.45, 1.25, 1.4], t: [CX - 0.9, 0.9, 0.3], fov: 30 }, b: { p: [CX - 1.95, 1.4, 1.9], t: [CX + 0.3, 1.1, -0.2], fov: 32 } },
    ],
    update: (t, rig) => { upd(t); cg.visible = t >= tC; arch.visible = t < tC; const winter = t >= tW; snowG.visible = winter; ground.visible = !winter; snowBits.forEach((s) => (s.visible = winter)); sf.g.visible = winter && t < tC;
      father.root.visible = jb.root.visible = !winter; const p = sm(t / tW); items.forEach((it, i) => (it.visible = i / items.length < 0.25 + p * 0.75)); paddle.visible = t < T.s[0] + 1.5;
      if (t >= tC) { rig.pt(0, 0xff8a3c, 7 * K.flicker(t), CX + 1.4, 0.5, -0.3, 8); rig.pt(1, 0xffb060, 1.2, CX - 0.9, 2.2, 0.8, 6); } } };
};

// ================================================================ SCENE 5 — a dream bigger than his circumstances
export const scene5: Builder = (T) => {
  const g = new THREE.Group(); const chars: Character[] = []; const ups: K.Updatable[] = [];
  g.add(K.sky(DAY.top, DAY.hor), K.mountains(0x8f8a9a, 0xb7b0b4, true, 150, 6));
  const rm = K.room({ w: 5.4, d: 4.4, h: 3, wallMat: mat('adobe', 0xdcc49a), N: [{ x: 0.9, y: 0, w: 1.3, h: 2.3, kind: 'doorOpen' }], W: [{ x: 0.8, y: 0.8, w: 1.3, h: 1.6, kind: 'win' }] }); g.add(rm.g);
  const al = alley({ seed: 11, len: 30, sides: [-1] }); al.g.position.z = -4.7; g.add(al.g);
  // workbench with plaster tools
  g.add(K.box(1.8, 0.06, 0.7, col(0x6a4a2e, 0.7), -1.4, 0.8, -1.5), K.box(0.08, 0.8, 0.6, col(0x5a3d26), -2.2, 0.4, -1.5), K.box(0.08, 0.8, 0.6, col(0x5a3d26), -0.6, 0.4, -1.5));
  const gp = K.gachPanel(0.7, 0.9, 0.7); gp.rotation.x = -PI / 2 + 0.1; add(g, gp, -1.4, 0.86, -1.1); add(g, prop('wooden_bowl_01', { w: 0.3 }), -0.85, 0.83, -1.6); add(g, prop('wooden_bucket_01', { h: 0.36 }), -2.3, 0, -0.6);
  add(g, K.rug(2.4, 1.6, 'kilim'), -1.2, 0, 1.2); add(g, K.cushion(0.8, 0.5), -2.4, 0, 1.3, PI / 2); add(g, K.lowDesk(0.7, 0.4, 0.3), -1.5, 0, 1.3);
  const lamp = prop('vintage_oil_lamp', { h: 0.32 }); add(g, lamp, -1.25, 0.315, 1.3); const flame = add(g, K.lampGlow(), -1.25, 0.5, 1.3);
  const dustP = K.dust(80, 4.5, 2.4, 3.8); g.add(dustP.g); ups.push(dustP);
  const zA = -4.7; walkers(g, chars, T.dur, zA, [[Cast.man(2), -9, 12, 0.5], [Cast.woman(2), 11, -10, -0.5], [Cast.boy(5), -13, 9, -0.2], [Cast.man(5), 14, -4, 0.8]]);
  const t1 = T.dur * 0.32, t2 = T.dur * 0.62;
  const jb = Cast.jabbarTeen().at(-1.4, -0.85, PI).do(0, 'plaster', 0, { armR: [-1.0, 0, -0.1], foreR: [-0.9, 0, 0] }).do(T.dur * 0.1, 'lookHands', 1.5).do(t1 - 0.5, 'stand', 1).walk(t1, t1 + 3.2, [0.75, -1.35], PI).look(t1 + 3, t2 - 1, V(3, 1.3, zA))
    .walk(t2 - 0.6, t2 - 0.6, [-1.75, 1.3], -PI / 2 - 0.3).do(t2 - 0.6, 'sitFloorRead', 0).look(T.dur * 0.84, T.dur, V(-6, 2.4, -0.8)).expr(0, 0.2, 0.1).expr(T.dur * 0.15, 0.6, 0).expr(t1 + 4, 0.4, 0.2).expr(T.dur * 0.86, 0.3, 0.55);
  g.add(jb.root); chars.push(jb); const bk = K.bookOpen(0.28, 0.2); bk.rotation.set(-1.2, 0, 0); jb.hold('L', bk, -0.1, -0.02, 0.05);
  const upd = stdUpdate(chars, ups, al.trees);
  const A: Look = { ...INT_DAY, sun: [0xffdcae, 3.4, -5, 12, 9], shadow: 16 }; const DUSK: Look = { ...INT_DAY, top: 0x2c3a66, hor: 0xe8956a, fog: [0xc98a6a, 30, 200], sun: [0xff9a5a, 2.8, -9, 2.8, -0.6], hemi: [0x8a8ab0, 0x5a4636, 0.4], env: 0.14, warm: 0.14, vig: 0.55 };
  return { g, mood: 'longing', amb: [['work', 0, 0.1, 0.4], ['birds', 0.3, 0.6, 0.3], ['steps', 0.33, 0.4, 0.3], ['paper', 0.65, 0.9, 0.4], ['wind', 0.6, 1, 0.2]],
    look: (t) => mixLook(A, DUSK, sm((t - t2 + 1.2) / 1.0)),
    shots: [
      { u: [0, 0.14], a: { p: [0.8, 1.6, 1.0], t: [-1.4, 1.0, -1.2], fov: 36 }, b: { p: [0.4, 1.5, 0.6], t: [-1.4, 1.0, -1.2], fov: 34 } },
      { u: [0.14, 0.32], a: { p: [-0.35, 1.55, -1.95], t: [-1.4, 1.2, -0.85], fov: 32 }, b: { p: [-0.5, 1.6, -2.05], t: [-1.4, 1.3, -0.85], fov: 30 }, soft: true },
      { u: [0.32, 0.62], a: { p: [-0.9, 1.5, 1.9], t: [0.9, 1.25, -2.3], fov: 34 }, b: { p: [0.1, 1.45, 0.3], t: [1.2, 1.2, -4], fov: 30 }, soft: true },
      { u: [0.62, 0.84], a: { p: [0.6, 0.9, 2.0], t: [-1.7, 0.6, 1.25], fov: 32 }, b: { p: [-0.2, 0.75, 1.9], t: [-1.75, 0.62, 1.3], fov: 26 }, soft: true },
      { u: [0.84, 1], a: { p: [-0.6, 0.85, 2.1], t: [-1.9, 0.75, 1.0], fov: 30 }, b: { p: [-0.95, 1.0, 1.95], t: [-2.7, 1.2, -0.45], fov: 32 } },
    ],
    update: (t, rig) => { upd(t); bk.visible = t > t2 - 0.6; const k = sm((t - t2 + 1.2) / 1.0); flame.visible = k > 0.5; if (k > 0) rig.pt(0, 0xffb060, 3.2 * k * K.flicker(t * 0.5), -1.25, 0.6, 1.35, 6); } };
};

// ================================================================ SCENE 6 — becoming a teacher (Caucasus)
export const scene6: Builder = (T) => {
  const g = new THREE.Group(); const chars: Character[] = []; const ups: K.Updatable[] = []; const trees: THREE.Object3D[] = [];
  const cr = classroom('caucasus'); g.add(cr.g, K.sky(0x6a9fd6, 0xdfe6e0)); ups.push(cr.dustP);
  // exterior: school house among green mountains
  const EX = -120; const ex = new THREE.Group(); ex.position.x = EX; g.add(ex);
  ex.add(K.box(200, 0.2, 200, new THREE.MeshStandardMaterial({ color: 0x7d9a58, roughness: 1 }), 0, -0.1, 0)); const mt = K.mountains(0x5f7f5a, 0x8fa0a8, true, 90, 4); ex.add(mt);
  const sch = K.house({ w: 12, h: 4.2, d: 7, win: 3, brick: true, tint: 0xd9c4a6 }); ex.add(sch);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 5.2, 2.2, 4, 1), col(0x8a4a3a, 0.9)); roof.rotation.y = PI / 4; roof.scale.set(1.7, 1, 1); roof.position.y = 5.5; roof.castShadow = true; ex.add(roof);
  ex.add(K.box(1.2, 0.04, 30, mat('cobble'), -2.2, 0.0, 18));
  for (let i = 0; i < 14; i++) { const r = rng(i + 3)(); const t = K.tree(i % 3 ? 'round' : 'poplar', 6 + r * 5, i); add(ex, t, -22 + i * 3.4 + r * 2, 0, -6 - r * 10 + (i % 4 === 0 ? 14 : 0)); trees.push(t); }
  const cl = K.clouds(6, 38, 120); cl.g.position.x = EX; g.add(cl.g); ups.push(cl);
  // board with chalk lesson
  const chalk = new WrittenText(['ا   ب   پ   ت', '۲ + ۳ = ۵'], { w: 768, h: 420, size: 110, color: '#f0ede2', bg: '#1f2a26', weight: 400 });
  const bb = K.blackboard(chalk.tex, 1.7, 0.95); add(g, bb, -0.9, 1.6, -2.9, 0.12);
  add(g, prop('book_encyclopedia_set_01', { h: 0.22 }), 2.6, 0.76, -2.6, 0.3);
  const stack = [0, 1, 2].map((i) => add(g, K.bookClosed([0x6a2a22, 0x2a4a5a, 0x4a5a2a][i], 0.18, 0.24, 0.04), 2.15, 0.76 + i * 0.04, -2.55, i * 0.15));
  const kids: Character[] = cr.seats.slice(0, 10).map((s, i) => { const k = Cast.boy(i + 1); k.o.hat = null; k.at(s[0], s[1], s[2]).do(0, 'sitChair').do(T.dur * 0.55 + (i % 4), i % 3 === 0 ? 'sitChairWrite' : 'sitChair', 1.2); g.add(k.root); chars.push(k); g.add(K.box(0.2, 0.01, 0.26, col(0xefe5cc, 0.9), s[3], 0.525, s[4])); return k; });
  const tIn = T.dur * 0.17, tDesk = tIn + 4.5, tTeach = T.dur * 0.5;
  const jb = Cast.jabbarAdult(false).at(5.2, 2.4, -PI / 2).do(0, 'stand', 0, { armL: [-0.7, 0, 0.02], foreL: [-1.3, 0, -0.3] }).walk(tIn, tDesk, [2.3, -1.85], PI).do(tDesk, 'stand', 0.8, { armR: [-0.9, 0, -0.05], foreR: [-0.8, 0, 0.1], armL: [-0.8, 0, 0.1], foreL: [-0.9, 0, -0.1] })
    .walk(tTeach - 3, tTeach - 0.3, [0.35, -2.2], 0.25).do(tTeach - 0.5, 'teach', 1.2).expr(0, 0.1, 0.3).expr(tTeach, 0.2, 0.55); g.add(jb.root); chars.push(jb);
  const carried = K.bookClosed(0x7a3a2a, 0.18, 0.24, 0.08); carried.rotation.set(1.4, 0, 0); jb.hold('L', carried, -0.03, 0.02, 0.08);
  kids.forEach((k, i) => k.look(tIn + 0.5 + (i % 3) * 0.4, T.dur, jb, 0.9));
  const upd = stdUpdate(chars, ups, trees);
  return { g, mood: 'hope', amb: [['birds', 0, 0.2, 0.5], ['wind', 0, 0.17, 0.2], ['steps', 0.18, 0.3, 0.35], ['room', 0.17, 1, 0.3], ['scratch', 0.52, 0.75, 0.3]],
    look: (t) => (t < tIn - 0.2 ? { ...DAY, hor: 0xdfe6e0, fog: [0xd6e0dc, 40, 260], center: [EX, 0, 0] } : { ...INT_DAY, hemi: [0xf4f2ea, 0x8a7a60, 0.62], env: 0.4, shadow: 9, center: [0, 0, 0] }),
    shots: [
      { u: [0, 0.165], a: { p: [EX - 10, 3.2, 26], t: [EX, 3, 0], fov: 40 }, b: { p: [EX - 6, 2.4, 19], t: [EX, 2.8, 0], fov: 38 } },
      { u: [0.165, 0.33], a: { p: [0.3, 1.8, 2.6], t: [4.4, 1.3, 2.2], fov: 38 }, b: { p: [0.6, 1.5, 0.2], t: [2.4, 1.25, -1.8], fov: 36 }, soft: true },
      { u: [0.33, 0.47], a: { p: [1.05, 1.5, -1.05], t: [2.25, 0.95, -2.5], fov: 30 }, b: { p: [1.25, 1.45, -1.2], t: [2.25, 0.95, -2.5], fov: 28 } },
      { u: [0.47, 0.77], a: { p: [1.4, 2.0, 3.3], t: [0, 0.95, -2.4], fov: 42 }, b: { p: [0.7, 1.85, 2.8], t: [0, 1.0, -2.4], fov: 40 }, soft: true },
      { u: [0.77, 1], a: { p: [1.5, 1.5, -0.8], t: [0.35, 1.5, -2.2], fov: 28 }, b: { p: [1.2, 1.5, -1.0], t: [0.35, 1.52, -2.2], fov: 25 } },
    ],
    update: (t) => { upd(t); ex.visible = t < tIn; chalk.set(sm((t - tTeach) / (T.dur - tTeach - 3))); carried.visible = t < tDesk + 1; stack.forEach((b, i) => (b.visible = t > tDesk + 1 + i * 0.9)); } };
};

// ================================================================ SCENE 7 — returning to Iran (journey, Marand, Tabriz)
export function tabrizSkyline() {
  const g = new THREE.Group(); const bm = mat('brick', 0xd9b88c); const r = rng(77);
  // the Arg — massive brick citadel walls (landmark of Tabriz)
  g.add(K.box(16, 22, 5, bm, 0, 11, 0), K.box(5, 20, 12, bm, -8, 10, 6), K.box(5, 20, 12, bm, 8, 10, 6)); const ar = K.archPanel(7, 15, col(0x3a2c22, 1)); ar.position.set(0, 0, 2.52); g.add(ar);
  for (let i = 0; i < 46; i++) { const w = 5 + r() * 5, h = 3 + r() * 3; const hs = K.house({ w, h, d: 5 + r() * 3, door: false, win: 1, dome: r() > 0.6, tint: [0xe2c59a, 0xd9b98c, 0xe8cfa6][i % 3] }); hs.position.set(-70 + (i % 16) * 9 + r() * 4, 0, 14 + Math.floor(i / 16) * 11 + r() * 4); g.add(hs); }
  for (let i = 0; i < 9; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(2.6, 14, 8, 0, PI * 2, 0, PI / 2), bm); d.position.set(-36 + i * 5.4, 4, 9); g.add(d); g.add(K.box(5.4, 4, 5, bm, -36 + i * 5.4, 2, 9)); }
  return g;
}
export const scene7: Builder = (T) => {
  const g = new THREE.Group(); const chars: Character[] = []; const ups: K.Updatable[] = []; const trees: THREE.Object3D[] = [];
  g.add(K.sky(0x6fa3d8, 0xf0dcb4), K.mountains(0x9a8f8a, 0xbcb4b0, true, 170, 9), K.box(500, 0.2, 500, mat('ground', 0xd8c49e), 0, -0.1, 0));
  g.add(K.box(240, 0.04, 3.2, mat('ground', 0xc2aa80), 0, 0.0, 0)); const cl = K.clouds(8, 44, 200); g.add(cl.g); ups.push(cl);
  for (let i = 0; i < 26; i++) { const r = rng(i + 30)(); const t = K.tree('poplar', 7 + r * 4, i + 40); add(g, t, -110 + i * 8.5 + r * 3, 0, (i % 2 ? -1 : 1) * (4 + r * 3)); trees.push(t); }
  for (let i = 0; i < 9; i++) { const r = rng(i + 60)(); add(g, K.house({ w: 5 + r * 3, h: 3 + r * 2, d: 5, dome: i % 3 === 0, win: 1 }), 34 + (i % 5) * 7, 0, -13 - Math.floor(i / 5) * 8 - r * 3); }
  const car = K.carriage(); car.g.rotation.y = PI / 2; g.add(car.g); ups.push(car);
  const driver = Cast.man(2, true).at(0, 0, 0).do(0, 'sitChair'); driver.root.position.set(0, 1.25, 0.95); car.g.add(driver.root);
  const pass = Cast.jabbarAdult(true); pass.do(0, 'sitChair'); pass.root.position.set(0, 0.95, -0.4); car.g.add(pass.root);
  const tM = T.s[1] - 0.5, tT = T.s[2] - 0.3; const speed = 2.2;
  // Marand classroom
  const MX = 200; const cr = classroom('marand'); cr.g.position.x = MX; g.add(cr.g); ups.push({ g: cr.g, update: cr.dustP.update });
  const bbT = new WrittenText(['آب', 'بابا آب داد'], { w: 768, h: 420, size: 120, color: '#f0ede2', bg: '#1f2a26', weight: 400 }); const bb = K.blackboard(bbT.tex, 1.7, 0.95); add(cr.g, bb, -0.9, 1.6, -2.9, 0.12);
  const kids = cr.seats.slice(0, 9).map((s, i) => { const k = Cast.boy(i + 2); k.at(MX + s[0], s[1], s[2]).do(0, i % 2 ? 'sitChairWrite' : 'sitChair'); g.add(k.root); chars.push(k); return k; });
  const jm = Cast.jabbarAdult(false).at(MX + 0.35, -2.2, 0.25).do(0, 'teach').expr(0, 0.1, 0.5); g.add(jm.root); chars.push(jm); kids.forEach((k, i) => i % 2 === 0 && k.look(0, T.dur, jm));
  // Tabriz approach
  const TX = -300; const sk = tabrizSkyline(); sk.position.set(TX, 0, -70); g.add(sk);
  g.add(K.box(3, 0.04, 80, mat('ground', 0xc2aa80), TX, 0.0, -20));
  for (let i = 0; i < 10; i++) { const t = K.tree('poplar', 9, i + 80); add(g, t, TX + (i % 2 ? -4 : 4), 0, 10 - i * 6); trees.push(t); }
  const jt = Cast.jabbarAdult(true).at(TX, 16, PI).walk(tT, T.dur + 4, [TX, 16 - (T.dur + 4 - tT) * 1.25]).do(0, 'stand'); g.add(jt.root); chars.push(jt);
  const bag = K.box(0.34, 0.24, 0.12, col(0x5a3d26, 0.8), 0, 0, 0); jt.hold('L', bag, 0, -0.14, 0);
  const upd = stdUpdate(chars, ups, trees);
  return { g, mood: 'journey', amb: [['hooves', 0, tM / T.dur, 0.5], ['wind', 0, tM / T.dur, 0.3], ['room', tM / T.dur, tT / T.dur, 0.3], ['scratch', tM / T.dur, tT / T.dur, 0.2], ['wind', tT / T.dur, 1, 0.3], ['steps', tT / T.dur, 1, 0.3], ['birds', tT / T.dur, 1, 0.3]],
    look: (t) => (t < tM ? { ...GOLD, sun: [0xffd8a0, 3.2, 20, 22, 26], center: [-30 + t * speed, 0, 0], shadow: 18 } : t < tT ? { ...INT_DAY, center: [MX, 0, 0], shadow: 9, hemi: [0xfff0dc, 0x8a6a4a, 0.6] } : { ...GOLD, sun: [0xffcf8f, 3.3, -24, 22, 20], center: [TX, 0, 6], shadow: 22 }),
    shots: [
      { u: [0, tM / T.dur * 0.55], a: { p: [-24, 1.8, 9], t: [-28, 1.4, 0], fov: 36 }, b: { p: [-24 + tM * 0.55 * speed + 6, 2.0, 8], t: [-28 + tM * 0.55 * speed + 3, 1.4, 0], fov: 36 } },
      { u: [tM / T.dur * 0.55, tM / T.dur], a: { p: [-30 + tM * 0.55 * speed - 9, 5, -7], t: [-30 + tM * 0.55 * speed + 2, 1.5, 0], fov: 40 }, b: { p: [-30 + tM * speed - 13, 7.5, -9], t: [-30 + tM * speed + 5, 2, -2], fov: 42 }, soft: true },
      { u: [tM / T.dur, tT / T.dur], a: { p: [MX + 2.4, 1.7, 3.0], t: [MX, 1.25, -2.2], fov: 42 }, b: { p: [MX + 1.2, 1.55, 1.8], t: [MX + 0.2, 1.35, -2.2], fov: 38 }, soft: true },
      { u: [tT / T.dur, 1], a: { p: [TX + 1.6, 1.5, 19.5], t: [TX, 1.6, 6], fov: 40 }, b: { p: [TX + 5, 9, 26], t: [TX, 8, -60], fov: 40 }, soft: true },
    ],
    update: (t) => { upd(t); cr.g.visible = t >= tM && t < tT; sk.visible = t >= tT; car.g.visible = t < tM; car.g.position.x = -30 + t * speed; driver.update(t); pass.update(t); pass.root.position.set(0, 0.95, -0.4); driver.root.position.set(0, 1.25, 0.95); bbT.set(sm((t - tM) / (tT - tM - 1))); } };
};

// ================================================================ SCENE 8 — children without a place to learn (Tabriz)
export const scene8: Builder = (T) => {
  const g = new THREE.Group(); const chars: Character[] = []; const ups: K.Updatable[] = [];
  const al = alley({ seed: 23, shops: true, brick: true, len: 50 }); g.add(al.g, K.sky(DAY.top, DAY.hor), K.mountains(0x9a8f8a, 0xbcb4b0, true, 160, 12)); const cl = K.clouds(); g.add(cl.g); ups.push(cl);
  const arg = K.box(10, 16, 4, mat('brick', 0xd9b88c), 46, 8, -26); g.add(arg);
  walkers(g, chars, T.dur, 0, [[Cast.man(3), -20, 6, -1.1], [Cast.woman(3), 18, -2, 1.0], [Cast.man(6), 24, 2, -0.6], [Cast.woman(1), -24, -6, 0.9]]);
  // wandering children
  const k1 = Cast.boy(1, 'kid').at(3.0, 0.9, -PI / 2).walk(2, 12, [-1.5, 1.1]).walk(14, 22, [1.0, -0.9]).walk(25, 36, [-3.5, 0.6]).walk(38, 50, [0.5, 1.0]);
  const k2 = Cast.boy(6, 'kid').at(3.6, 1.2, -PI / 2).walk(3, 13, [-0.8, 1.4]).walk(15, 23, [1.8, -0.6]).walk(26, 37, [-2.8, 1.0]).walk(39, 50, [1.2, 1.3]);
  const k3 = Cast.girl(2, 'kid').at(5.2, -1.45, PI * 0.9).do(0, 'sitFloor'); // sitting idle on a doorstep
  const k4 = Cast.boy(4, 'child').at(-6.5, -1.3, 0.3).do(0, 'stand').look(0, T.dur, k1);
  [k1, k2, k3, k4].forEach((k) => { g.add(k.root); chars.push(k); k.expr(0, 0.2, 0.1); });
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.012, 6, 24), col(0x6a4a2e, 0.7)); hoop.rotation.y = PI / 2; hoop.position.set(0.25, 0.22, 0.35); k1.root.add(hoop);
  // a child at home behind a window lattice (house interior suggested)
  const WX = 12; g.add(K.box(2.2, 2.2, 0.04, col(0x3a2c22, 1), WX, 2.0, -2.07)); const frame = K.wall(2.2, 2.2, 0.16, mat('adobe', 0xdcc096), [{ x: 0, y: 0.5, w: 1.1, h: 1.2, kind: 'win' }]); add(g, frame, WX, 0.9, -1.62);
  for (const s of [-1, 1]) g.add(K.box(0.16, 2.2, 0.5, mat('adobe', 0xdcc096), WX + s * 1.1, 2.0, -1.85)); g.add(K.box(2.36, 0.14, 0.6, mat('adobe', 0xdcc096), WX, 3.15, -1.85), K.box(2.36, 0.14, 0.6, mat('adobe', 0xdcc096), WX, 0.85, -1.85));
  const home = Cast.girl(5, 'kid'); home.root.scale.setScalar(1.25); home.at(WX, -1.86, 0, 0.6).do(0, 'stand', 0, { armL: [-1.2, 0, 0.1], foreL: [-1.2, 0, 0], armR: [-1.2, 0, -0.1], foreR: [-1.2, 0, 0] }).look(0, T.dur, V(WX - 3, 1.2, 2)).expr(0, 0.5, 0); g.add(home.root); chars.push(home);
  const tStop = T.dur * 0.36;
  const jb = Cast.jabbarMature(true).at(-13, -0.3, PI / 2).walk(T.dur * 0.1, tStop, [-4.2, -0.5], PI / 2 + 0.3).look(tStop - 3, T.dur * 0.6, k1).walk(T.dur * 0.6, T.dur * 0.7, [8.6, 0.4], PI / 2 - 0.9).look(T.dur * 0.7, T.dur * 0.86, V(WX, 1.9, -2.3)).look(T.dur * 0.87, T.dur, k3)
    .expr(0, 0.1, 0.25).expr(tStop, 0.75, -0.2).expr(T.dur * 0.8, 0.85, -0.25).expr(T.dur - 2, 0.4, 0.1); g.add(jb.root); chars.push(jb);
  const upd = stdUpdate(chars, ups, al.trees);
  return { g, mood: 'longing', amb: [['birds', 0, 1, 0.3], ['wind', 0, 1, 0.2], ['steps', 0.1, 0.36, 0.3], ['room', 0, 1, 0.25]], look: () => ({ ...DAY, sun: [0xffe4bd, 3.1, 10, 30, 26], center: [0, 0, 0], shadow: 26 }),
    shots: [
      { u: [0, 0.16], a: { p: [-18, 9, 3], t: [2, 1.5, -0.5], fov: 40 }, b: { p: [-15, 4, 1.4], t: [0, 1.5, -0.4], fov: 40 } },
      { u: [0.16, 0.36], a: { p: [-9.5, 1.6, 1.7], t: [-11, 1.45, -0.3], fov: 34 }, b: { p: [-2.6, 1.6, 1.6], t: [-4.6, 1.5, -0.4], fov: 32 }, soft: true },
      { u: [0.36, 0.52], a: { p: [-3.4, 0.7, 2.0], t: [0.2, 0.6, 0.6], fov: 34 }, b: { p: [-2.4, 0.75, 1.9], t: [0.6, 0.6, 0.2], fov: 32 } },
      { u: [0.52, 0.6], a: { p: [-3.0, 1.55, 0.5], t: [-4.2, 1.52, -0.5], fov: 26 }, b: { p: [-3.1, 1.56, 0.35], t: [-4.2, 1.54, -0.5], fov: 24 }, soft: true },
      { u: [0.6, 0.72], a: { p: [WX - 0.9, 1.7, 1.6], t: [WX, 1.95, -1.7], fov: 32 }, b: { p: [WX - 0.6, 1.75, 1.0], t: [WX, 1.95, -1.7], fov: 30 }, soft: true },
      { u: [0.72, 0.88], a: { p: [9.7, 1.6, 1.2], t: [8.6, 1.55, 0.4], fov: 26 }, b: { p: [9.5, 1.6, 1.05], t: [8.6, 1.57, 0.4], fov: 23 } },
      { u: [0.88, 1], a: { p: [9.6, 1.9, 1.6], t: [5, 0.9, -1], fov: 34 }, b: { p: [10.2, 2.4, 2.0], t: [4, 0.9, -0.8], fov: 36 } },
    ], update: (t) => { upd(t); hoop.rotation.x = t * 3; } };
};
