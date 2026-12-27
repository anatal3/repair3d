import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SET_CENTERS, type SetName, type QualityPreset } from './config';
import { type Assets, type Textures, type Part, bakeParts, boxUV, canvasTexture, label, pbr, rng } from './assets';
import { CITY_LIMB_PTS, CITY_TREE_TRUNK, WINDOW_LIMB_PTS } from './sparrow';

// ---------------------------------------------------------------------------
// The sets. City buildings, trees, cars and furniture are Quaternius CC0
// models re-materialed with Poly Haven PBR surfaces; landmarks (school, mosque,
// stage) are modelled here with arches, domes and tile work.
// ---------------------------------------------------------------------------

interface FlagSim {
  mesh: THREE.Mesh;
  base: Float32Array;
  w: number;
  phase: number;
}

export interface ClockSim {
  group: THREE.Group;
  hour: THREE.Object3D;
  minute: THREE.Object3D;
}

export interface World {
  root: THREE.Group;
  sets: Record<SetName, THREE.Group>;
  flags: FlagSim[];
  wind: { value: number };
  time: { value: number };
  heads: { meshes: THREE.InstancedMesh[]; data: { pos: THREE.Vector3; q0: THREE.Quaternion; q1: THREE.Quaternion; s: number }[] };
  sunDisc: THREE.Sprite;
  curtains: { mesh: THREE.Mesh; base: Float32Array }[];
  bedLamp: THREE.PointLight;
  nightWall: THREE.MeshStandardMaterial;
  classLamps: THREE.PointLight[];
  classSun: THREE.SpotLight;
  bedSun: THREE.SpotLight;
  gardenLight: THREE.PointLight;
  stageLight: THREE.SpotLight;
  bedClock: ClockSim;
  classClock: ClockSim;
  deskBook: { group: THREE.Group; rightCover: THREE.Group; turnPage: THREE.Group };
  growTree: THREE.Group;
  wetPatch: THREE.Mesh;
  ground: THREE.Mesh;
  water: THREE.Points;
  waterData: { pos: Float32Array; vel: Float32Array; life: Float32Array };
}

const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
const UP = new THREE.Vector3(0, 1, 0);

function add<T extends THREE.Object3D>(parent: THREE.Object3D, o: T, x = 0, y = 0, z = 0): T {
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}

function mesh(g: THREE.BufferGeometry, m: THREE.Material, cast = true) {
  const o = new THREE.Mesh(g, m);
  o.castShadow = cast;
  o.receiveShadow = true;
  return o;
}

/** Rounded box whose tiling textures keep a constant real-world size. */
function block(parent: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, tile = 0, bevel = 0.04) {
  const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(bevel, w / 3, h / 3, d / 3));
  if (tile) boxUV(g, new THREE.Vector3(1, 1, 1), tile);
  return add(parent, mesh(g, m), x, y, z);
}

function archShape(w: number, h: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h - w / 2);
  s.quadraticCurveTo(w / 2, h - w * 0.12, 0, h); // pointed Persian arch
  s.quadraticCurveTo(-w / 2, h - w * 0.12, -w / 2, h - w / 2);
  s.closePath();
  return s;
}

/** Arched window / doorway: frame, recessed pane and mullions. */
function archWindow(parent: THREE.Object3D, w: number, h: number, frame: THREE.Material, pane: THREE.Material, x: number, y: number, z: number) {
  const outer = archShape(w + 0.34, h + 0.26);
  const inner = archShape(w, h);
  outer.holes.push(new THREE.Path(inner.getPoints(16).map((p) => p.clone().add(new THREE.Vector2(0, 0.1)))));
  add(parent, mesh(new THREE.ExtrudeGeometry(outer, { depth: 0.16, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), frame), x, y - 0.1, z);
  add(parent, mesh(new THREE.ShapeGeometry(inner, 16), pane, false), x, y, z + 0.03);
  block(parent, 0.07, h - 0.1, 0.06, frame, x, y + h / 2 - 0.05, z + 0.07);
  block(parent, w, 0.07, 0.06, frame, x, y + h * 0.55, z + 0.07);
}

function persianDome(parent: THREE.Object3D, r: number, mat: THREE.Material, x: number, y: number, z: number) {
  const pts = [
    [1, 0], [1.06, 0.18], [1.09, 0.42], [1.02, 0.7], [0.84, 0.95], [0.55, 1.15], [0.24, 1.3], [0.07, 1.42], [0.001, 1.55],
  ].map(([a, b]) => new THREE.Vector2(a * r, b * r));
  add(parent, mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(32), 40), mat), x, y, z);
  const gold = std({ color: '#d8ab4e', metalness: 0.9, roughness: 0.25 });
  add(parent, mesh(new THREE.CylinderGeometry(r * 0.02, r * 0.03, r * 0.45, 8), gold), x, y + r * 1.72, z);
  add(parent, mesh(new THREE.SphereGeometry(r * 0.07, 12, 8), gold), x, y + r * 1.72, z);
  add(parent, mesh(new THREE.CylinderGeometry(r, r, r * 0.34, 40), mat), x, y - r * 0.16, z);
}

interface Placement {
  x: number;
  z: number;
  y?: number;
  yaw: number;
  sx: number;
  sy: number;
  sz: number;
  color?: THREE.Color;
}

function instance(parent: THREE.Object3D, parts: Part[], list: Placement[], cast = true) {
  if (!list.length) return;
  const d = new THREE.Object3D();
  for (const p of parts) {
    const im = new THREE.InstancedMesh(p.geometry, p.material, list.length);
    list.forEach((l, i) => {
      d.position.set(l.x, l.y ?? 0, l.z);
      d.rotation.set(0, l.yaw, 0);
      d.scale.set(l.sx, l.sy, l.sz);
      d.updateMatrix();
      im.setMatrixAt(i, d.matrix);
      if (l.color) im.setColorAt(i, l.color);
    });
    im.castShadow = cast;
    im.receiveShadow = true;
    parent.add(im);
  }
}

/** Splits a large scatter into spatial cells so that camera and shadow culling can skip most of it. */
function instanceCells(parent: THREE.Object3D, parts: Part[], list: Placement[], cast = true, size = 75) {
  const cells = new Map<string, Placement[]>();
  for (const p of list) {
    const k = `${Math.floor(p.x / size)}|${Math.floor(p.z / size)}`;
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k)!.push(p);
  }
  for (const c of cells.values()) instance(parent, parts, c, cast);
}

/** Lush rounded flowering garden shrub with soft dome normals & multi-petal cupped blossoms. */
function makeGardenShrub(wind: World, seed: number, leafDark: string, leafLight: string, bloomHex: string): Part[] {
  const r = rng(seed);
  const dark = new THREE.Color(leafDark);
  const light = new THREE.Color(leafLight);
  const bloom = new THREE.Color(bloomHex);
  const centerCol = new THREE.Color('#f2c84b');

  // 5-leaf botanical spray card
  const spray: number[] = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.25;
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    const pt = (u: number, v: number, z = 0) => spray.push(u * cs - v * sn, u * sn + v * cs, z);
    pt(0, 0, 0); pt(0.52, -0.26, 0.04); pt(0.96, 0, 0.02);
    pt(0, 0, 0); pt(0.96, 0, 0.02); pt(0.52, 0.26, 0.04);
  }
  const leafCard = new THREE.BufferGeometry();
  leafCard.setAttribute('position', new THREE.Float32BufferAttribute(spray, 3));

  // Cupped 6-petal blossom + warm stamen center
  const bloomVerts: number[] = [];
  const bloomIsCenter: boolean[] = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    const pt = (u: number, v: number, cup: number) => bloomVerts.push(u * cs - v * sn, cup, u * sn + v * cs);
    pt(0.02, 0, 0.0); pt(0.58, -0.34, 0.16); pt(1.0, 0, 0.24);
    pt(0.02, 0, 0.0); pt(1.0, 0, 0.24); pt(0.58, 0.34, 0.16);
    bloomIsCenter.push(false, false, false, false, false, false);
  }
  for (let k = 0; k < 5; k++) {
    const a0 = (k / 5) * Math.PI * 2;
    const a1 = ((k + 1) / 5) * Math.PI * 2;
    bloomVerts.push(0, 0.12, 0, Math.cos(a0) * 0.28, 0.09, Math.sin(a0) * 0.28, Math.cos(a1) * 0.28, 0.09, Math.sin(a1) * 0.28);
    bloomIsCenter.push(true, true, true);
  }
  const bloomCard = new THREE.BufferGeometry();
  bloomCard.setAttribute('position', new THREE.Float32BufferAttribute(bloomVerts, 3));

  const geos: THREE.BufferGeometry[] = [];
  const d = new THREE.Object3D();
  const c = new THREE.Color();

  const stamp = (src: THREE.BufferGeometry, nrm: THREE.Vector3, colFn: (vi: number) => THREE.Color) => {
    const g = src.clone().applyMatrix4(d.matrix);
    const n = g.attributes.position.count;
    const nn = new Float32Array(n * 3);
    const cc = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      nn.set([nrm.x, nrm.y, nrm.z], i * 3);
      const kv = colFn(i);
      cc.set([kv.r, kv.g, kv.b], i * 3);
    }
    g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
    g.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    geos.push(g);
  };

  // Soft hemispherical cushion of foliage (inner shadow -> sunlit outer leaves)
  for (let i = 0; i < 42; i++) {
    const th = r() * Math.PI * 2;
    const ph = Math.acos(1 - r() * 0.88);
    const rad = 0.24 + r() * 0.26;
    const dir = new THREE.Vector3(Math.sin(ph) * Math.cos(th), Math.cos(ph) * 0.82 + 0.18, Math.sin(ph) * Math.sin(th)).normalize();
    d.position.set(dir.x * rad, 0.08 + dir.y * rad * 0.88, dir.z * rad);
    d.lookAt(d.position.clone().add(dir));
    d.rotateZ(r() * 6.28);
    d.scale.setScalar(0.14 + r() * 0.06);
    d.updateMatrix();
    const shade = THREE.MathUtils.clamp((d.position.y - 0.08) / 0.45 + (r() - 0.5) * 0.2, 0, 1);
    const leafCol = c.copy(dark).lerp(light, shade).clone();
    const nrm = dir.clone().add(new THREE.Vector3(0, 0.55, 0)).normalize();
    stamp(leafCard, nrm, () => leafCol);
  }

  // Sculpted blossoms nestled across the top & sides of the shrub
  for (let i = 0; i < 13; i++) {
    const th = (i * 2.39996 + r() * 0.4) % (Math.PI * 2);
    const ph = 0.2 + r() * 0.92;
    const dir = new THREE.Vector3(Math.sin(ph) * Math.cos(th), Math.cos(ph) * 0.78 + 0.28, Math.sin(ph) * Math.sin(th)).normalize();
    d.position.set(dir.x * 0.46, 0.11 + dir.y * 0.42, dir.z * 0.46);
    d.quaternion.setFromUnitVectors(UP, dir);
    d.rotateY(r() * 6.28);
    d.scale.setScalar(0.068 + r() * 0.028);
    d.updateMatrix();
    const petalVar = bloom.clone().offsetHSL((r() - 0.5) * 0.03, 0, (r() - 0.5) * 0.08);
    const nrm = dir.clone().add(new THREE.Vector3(0, 0.45, 0)).normalize();
    stamp(bloomCard, nrm, (vi) => (bloomIsCenter[vi] ? centerCol : petalVar));
  }

  const merged = mergeGeometries(geos)!;
  const m = std({ vertexColors: true, roughness: 0.74, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = wind.time;
    sh.uniforms.uWind = wind.wind;
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;');
    sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
         float ph = instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 0.6;
       #else
         float ph = 0.0;
       #endif
       float k = position.y * position.y * (0.012 + 0.028 * uWind);
       transformed.x += sin(uTime * 1.6 + ph) * k;
       transformed.z += cos(uTime * 1.3 + ph) * k * 0.7;`,
    );
  };
  return [{ name: 'shrub', geometry: merged, material: m }];
}

/** Natural potted indoor plant (terracotta clay pot + dark soil + stems + veined leaves + geranium blooms). */
function addPottedPlant(parent: THREE.Object3D, x: number, y: number, z: number, scale = 1, seed = 41) {
  const r = rng(seed);
  const g = new THREE.Group();
  const clay = std({ color: '#b86443', roughness: 0.72 });
  const soil = std({ color: '#342318', roughness: 0.98 });
  const stemMat = std({ color: '#3f6d2d', roughness: 0.78 });

  // Saucer & wheel-turned terracotta pot
  add(g, mesh(new THREE.CylinderGeometry(0.145, 0.125, 0.024, 20), clay), 0, 0.012, 0);
  const profile = [
    [0.001, 0.02], [0.095, 0.02], [0.132, 0.22], [0.142, 0.225], [0.142, 0.258], [0.124, 0.258], [0.118, 0.22],
  ].map(([px, py]) => new THREE.Vector2(px, py));
  add(g, mesh(new THREE.LatheGeometry(profile, 22), clay), 0, 0, 0);
  add(g, mesh(new THREE.CircleGeometry(0.122, 18).rotateX(-Math.PI / 2), soil, false), 0, 0.232, 0);

  // Heart/geranium leaf geometry
  const ls = new THREE.Shape();
  ls.moveTo(0, 0);
  ls.bezierCurveTo(0.06, -0.015, 0.095, 0.04, 0.075, 0.095);
  ls.bezierCurveTo(0.055, 0.135, 0.02, 0.155, 0, 0.16);
  ls.bezierCurveTo(-0.02, 0.155, -0.055, 0.135, -0.075, 0.095);
  ls.bezierCurveTo(-0.095, 0.04, -0.06, -0.015, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(ls, 7).rotateX(-Math.PI / 2 + 0.35);
  const leafMats = ['#386b2c', '#4a7f37', '#5b9142'].map((color) => std({ color, roughness: 0.68, side: THREE.DoubleSide }));

  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + (r() - 0.5) * 0.25;
    const tier = i % 3;
    const reach = 0.06 + tier * 0.055 + r() * 0.03;
    const ly = 0.28 + (2 - tier) * 0.065 + r() * 0.04;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ang) * 0.02, 0.23, Math.sin(ang) * 0.02),
      new THREE.Vector3(Math.cos(ang) * reach * 0.6, ly + 0.02, Math.sin(ang) * reach * 0.6),
      new THREE.Vector3(Math.cos(ang) * reach, ly, Math.sin(ang) * reach),
    ]);
    add(g, mesh(new THREE.TubeGeometry(curve, 6, 0.0045, 5, false), stemMat));
    const lf = mesh(leafGeo, leafMats[i % 3]);
    lf.position.set(Math.cos(ang) * reach, ly, Math.sin(ang) * reach);
    lf.rotation.set(0.18 + tier * 0.14, -ang + Math.PI / 2, (r() - 0.5) * 0.2);
    lf.scale.setScalar(0.68 + r() * 0.32);
    g.add(lf);
  }

  // Delicate coral-pink geranium blossom umbels rising above the foliage
  const petalMat = std({ color: '#de5464', roughness: 0.62 });
  const budMat = std({ color: '#f5ccd1', roughness: 0.65 });
  for (let b = 0; b < 3; b++) {
    const ang = b * 2.1 + 0.4;
    const bx = Math.cos(ang) * 0.055;
    const bz = Math.sin(ang) * 0.055;
    const by = 0.44 + (b % 2) * 0.045;
    const sc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.23, 0),
      new THREE.Vector3(bx * 0.6, 0.35, bz * 0.6),
      new THREE.Vector3(bx, by, bz),
    ]);
    add(g, mesh(new THREE.TubeGeometry(sc, 6, 0.004, 5, false), stemMat));
    for (let f = 0; f < 9; f++) {
      const fa = f * 2.4;
      const fr = Math.sqrt(f / 9) * 0.036;
      add(g, mesh(new THREE.SphereGeometry(0.011, 7, 6), f % 4 === 0 ? budMat : petalMat), bx + Math.cos(fa) * fr, by + 0.01 + (1 - f / 9) * 0.016, bz + Math.sin(fa) * fr);
    }
  }

  g.scale.setScalar(scale);
  return add(parent, g, x, y, z);
}

export function buildWorld(assets: Assets, tex: Textures, q: QualityPreset): World {
  const root = new THREE.Group();
  const r = rng(2024);
  const sets = {} as Record<SetName, THREE.Group>;
  for (const name of Object.keys(SET_CENTERS) as SetName[]) {
    const g = new THREE.Group();
    const [x, , z] = SET_CENTERS[name];
    g.position.set(x, 0, z);
    root.add(g);
    sets[name] = g;
  }
  const world = { root, sets, flags: [] as FlagSim[], wind: { value: 0.5 }, time: { value: 0 }, curtains: [] as World['curtains'] } as World;
  const model = (n: string) => bakeParts(assets.models[n].scene.clone(true));

  const ground = mesh(new THREE.PlaneGeometry(2600, 2600, 52, 52), pbr(assets, 'ground', 420, 420, '#e8d9bd'), false);
  ground.rotation.x = -Math.PI / 2;
  add(root, ground, 0, -0.06, 0);
  world.ground = ground;

  // ===================================================================== CITY
  const city = sets.city;
  const flat = (w: number, d: number, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = city) => {
    const p = mesh(new THREE.PlaneGeometry(w, d, Math.ceil(w / 24), Math.ceil(d / 24)), m, false);
    p.rotation.x = -Math.PI / 2;
    return add(parent, p, x, y, z);
  };
  // pale paved ground across the whole inner city, so streets read as streets
  const paving = pbr(assets, 'plaza', 110, 104, '#ffffff');
  paving.color.setRGB(2.5, 2.35, 2.15);
  paving.normalScale.setScalar(0.45);
  flat(330, 310, paving, 0, -0.012, 0);
  const plazaMat = pbr(assets, 'plaza', 40, 32);
  plazaMat.normalScale.setScalar(0.55);
  plazaMat.color.setRGB(3.3, 3.0, 2.65);
  flat(116, 92, plazaMat, 0, 0.012, 5);
  const front = pbr(assets, 'plaza', 16, 10);
  front.color.setRGB(3.0, 2.7, 2.35);
  front.normalScale.setScalar(0.55);
  flat(46, 30, front, -83, 0.02, 44);
  const curb = std({ color: '#cfc4b0', roughness: 0.8 });
  for (const [x, z, horiz] of [[0, -63, 1], [0, 66, 1], [-108, 0, 0], [100, 0, 0]] as const) {
    flat(horiz ? 320 : 10, horiz ? 10 : 320, pbr(assets, 'asphalt', horiz ? 64 : 2, horiz ? 2 : 64), x, 0.018, z);
    for (const side of [-5.3, 5.3]) block(city, horiz ? 320 : 0.6, 0.16, horiz ? 0.6 : 320, curb, x + (horiz ? 0 : side), 0.06, z + (horiz ? side : 0));
    const dashes: Placement[] = [];
    for (let i = -155; i < 155; i += 7) dashes.push({ x: horiz ? i : x, z: horiz ? z : i, y: 0.03, yaw: horiz ? Math.PI / 2 : 0, sx: 0.2, sy: 0.01, sz: 3 });
    instance(city, [{ name: 'dash', geometry: new THREE.BoxGeometry(1, 1, 1), material: std({ color: '#e9e4d4' }) }], dashes, false);
  }
  // Dedicated pedestrian sidewalks along north & south avenues (clear walking promenade away from road curbs)
  const walkMat = pbr(assets, 'plaza', 64, 1.6);
  walkMat.color.setRGB(2.95, 2.7, 2.4);
  walkMat.normalScale.setScalar(0.45);
  flat(260, 4.4, walkMat, 0, 0.024, 58.1);
  flat(260, 4.4, walkMat, 0, 0.024, -55.5);

  // Stone-curbed Persian garden parterres along east & west sides of the square (z = -27..+24),
  // leaving z = +25..+54 completely open paved stone for the marching students!
  const parterreGrass = pbr(assets, 'grass', 2, 11, '#7ea856');
  const kerbMat = std({ color: '#dfd5c2', roughness: 0.75, map: assets.surf.plaster.map });
  for (const x of [-52, 52]) {
    flat(6.2, 51, parterreGrass, x, 0.05, -1.5);
    block(city, 6.6, 0.22, 0.28, kerbMat, x, 0.11, -27.1, 0, 0.03);
    block(city, 6.6, 0.22, 0.28, kerbMat, x, 0.11, 24.1, 0, 0.03);
    for (const dx of [-3.2, 3.2]) block(city, 0.28, 0.22, 51.4, kerbMat, x + dx, 0.11, -1.5, 0, 0.03);
  }
  const yardMat = pbr(assets, 'plaza', 14, 10);
  yardMat.normalScale.setScalar(0.55);
  yardMat.color.setRGB(3.2, 2.85, 2.45);
  flat(40, 30, yardMat, -84, 0.022, 14);

  // --- buildings -----------------------------------------------------------
  const brick = assets.surf.brick;
  const plaster = assets.surf.plaster;
  const wallMat = (color: string, set = plaster) => std({ color, map: set.map, normalMap: set.normal, roughness: 0.92 });
  const glass = std({ color: '#4c7186', roughness: 0.08, metalness: 0.75 });
  const styles = [
    { a: wallMat('#f3e3c4'), b: wallMat('#d9b48f'), brick: false },
    { a: wallMat('#e3a27e', brick), b: wallMat('#f1dfc2'), brick: true },
    { a: wallMat('#f6eee0'), b: wallMat('#b9cfc9'), brick: false },
    { a: wallMat('#e7c690', brick), b: wallMat('#f4e8d2'), brick: true },
  ];
  const trim = std({ color: '#f3eee2', roughness: 0.6 });
  const trimDark = std({ color: '#7b5a45', roughness: 0.7 });
  const buildingNames = ['Building1_Small', 'Building2_Large', 'Building2_Small', 'Building3_Big', 'Building3_Small', 'Building4'];
  const heights: Record<string, [number, number]> = {
    Building1_Small: [9, 12], Building2_Large: [13, 18], Building2_Small: [8, 11], Building3_Big: [10, 14],
    Building3_Small: [8, 11], Building4: [12, 17],
  };
  const styled = (name: string, si: number): Part[] => {
    const st = styles[si];
    return model(name).map((p) => {
      let m: THREE.MeshStandardMaterial;
      const n = p.name;
      if (/LightYellow|LightBlue|BrickRed/.test(n)) m = st.a;
      else if (/Beige|WhiteBlue|GreyBlue|DarkRed/.test(n)) m = st.b;
      else if (n === 'DarkGrey') m = glass;
      else if (n === 'White') m = trim;
      else if (n === 'Brown') m = trimDark;
      else m = std({ color: '#a79c8c', roughness: 0.8 });
      const geometry = p.geometry.clone();
      const h = (heights[name][0] + heights[name][1]) / 2;
      boxUV(geometry, new THREE.Vector3(h, h, h), m.map === brick.map ? 2.4 : 5);
      return { name: n, geometry, material: m };
    });
  };
  const footprint = new Map<string, THREE.Vector3>();
  for (const n of buildingNames) {
    const box = new THREE.Box3();
    for (const p of model(n)) {
      p.geometry.computeBoundingBox();
      box.union(p.geometry.boundingBox!);
    }
    footprint.set(n, box.getSize(new THREE.Vector3()));
  }
  const taken: [number, number, number, number][] = [
    [-61, -59, 61, 57], // plaza
    [-103, -26, -62, 32], // school
    [-34, -100, 34, -55], // mosque
    [-106, 28, -60, 58], // open street in front of the school
  ];
  const free = (x0: number, z0: number, x1: number, z1: number) =>
    !taken.some((t) => x1 > t[0] && x0 < t[2] && z1 > t[1] && z0 < t[3]) &&
    !(z0 < -56 && z1 > -70) && !(z0 < 73 && z1 > 59) && !(x0 < -101 && x1 > -115) && !(x0 < 107 && x1 > 93);
  const perStyle = new Map<string, Placement[]>();
  const target = q.id === 'low' ? 130 : 210;
  let count = 0;
  for (let i = 0; i < 9000 && count < target; i++) {
    // two thirds of attempts hug the plaza so the streets feel enclosed
    const near = r() < 0.55;
    const x = (r() - 0.5) * (near ? 200 : 370);
    const z = (r() - 0.5) * (near ? 200 : 370);
    const name = buildingNames[Math.floor(r() * buildingNames.length)];
    const fp = footprint.get(name)!;
    const h = heights[name][0] + r() * (heights[name][1] - heights[name][0]);
    const yaw = Math.abs(x) > Math.abs(z) ? (x > 0 ? -Math.PI / 2 : Math.PI / 2) : z > 0 ? Math.PI : 0;
    const swap = Math.abs(Math.sin(yaw)) > 0.5;
    const w = (swap ? fp.z : fp.x) * h;
    const d = (swap ? fp.x : fp.z) * h;
    if (!free(x - w / 2 - 0.6, z - d / 2 - 0.6, x + w / 2 + 0.6, z + d / 2 + 0.6)) continue;
    taken.push([x - w / 2, z - d / 2, x + w / 2, z + d / 2]);
    const key = `${name}|${Math.floor(r() * styles.length)}`;
    if (!perStyle.has(key)) perStyle.set(key, []);
    perStyle.get(key)!.push({ x, z, yaw, sx: h, sy: h, sz: h });
    count++;
  }
  for (const [key, list] of perStyle) {
    const [name, si] = key.split('|');
    const parts = styled(name, Number(si));
    const inner = (l: Placement) => Math.max(Math.abs(l.x), Math.abs(l.z)) < 112;
    instance(city, parts, list.filter(inner));
    instance(city, parts, list.filter((l) => !inner(l)), false); // too far for their shadows to be seen
  }

  // --- mosque with Persian dome and minarets (behind the stage) -------------
  const tileMat = std({ map: tex.tile.clone(), roughness: 0.18, metalness: 0.25 });
  tileMat.map!.repeat.set(10, 4);
  const sand = wallMat('#e8cda0', brick);
  block(city, 40, 9, 14, sand, 0, 4.5, -80, 2.4);
  block(city, 14, 13, 3, sand, 0, 6.5, -72, 2.4);
  block(city, 14.4, 1, 3.3, tileMat, 0, 13.2, -72);
  const darkPane = std({ color: '#19313f', roughness: 0.15, metalness: 0.5 });
  archWindow(city, 6, 9, tileMat, darkPane, 0, 0.1, -70.48);
  for (const x of [-15, -10, 10, 15]) archWindow(city, 2.6, 5, tileMat, darkPane, x, 1.2, -73);
  persianDome(city, 7.5, tileMat, 0, 11.5, -82);
  for (const x of [-23, 23]) {
    add(city, mesh(new THREE.CylinderGeometry(1.2, 1.6, 24, 24), sand), x, 12, -74);
    add(city, mesh(new THREE.CylinderGeometry(2, 1.3, 1, 24), tileMat), x, 21, -74);
    add(city, mesh(new THREE.CylinderGeometry(1.25, 1.25, 4, 16, 1, true), tileMat), x, 25.4, -74);
    persianDome(city, 1.35, tileMat, x, 28, -74);
  }

  // --- school ---------------------------------------------------------------
  const sBrick = wallMat('#f0b287', brick);
  const stone = std({ color: '#efe6d2', roughness: 0.75, map: plaster.map, normalMap: plaster.normal });
  const winPane = std({ color: '#5d8aa3', roughness: 0.06, metalness: 0.7 });
  block(city, 36, 9, 20, sBrick, -82, 4.5, -13, 2.4);
  block(city, 36.8, 0.6, 20.8, stone, -82, 9.2, -13);
  block(city, 36.5, 0.35, 20.5, stone, -82, 4.6, -13);
  block(city, 36.4, 0.8, 20.4, stone, -82, 0.4, -13);
  block(city, 8, 11, 1.4, sBrick, -82, 5.5, -2.6, 2.4);
  block(city, 8.6, 0.5, 2, tileMat, -82, 11.2, -2.6);
  const door = std({ color: '#7a4a2a', roughness: 0.55, map: assets.surf.wood.map });
  archWindow(city, 3, 4.4, tileMat, door, -82, 0.1, -1.86);
  for (let f = 0; f < 2; f++)
    for (const dx of [-15.5, -11.5, -7.5, 7.5, 11.5, 15.5]) archWindow(city, 1.9, 2.7, stone, winPane, -82 + dx, 1.3 + f * 4.3, -2.98);
  const sign = mesh(new THREE.PlaneGeometry(6.4, 1.5), std({ map: label('دبستان دانش', '#135a69', '#fff5de'), roughness: 0.5 }), false);
  add(city, sign, -82, 7.4, -1.88);
  // yard wall with tiled coping and a gate at x=-72
  for (const [w, x] of [[30, -89], [8, -64]] as const) {
    block(city, w, 1.8, 0.5, sBrick, x, 0.9, 29, 2.4);
    block(city, w, 0.2, 0.7, stone, x, 1.9, 29);
  }
  for (const x of [-101, -61]) {
    block(city, 0.5, 1.8, 32, sBrick, x, 0.9, 13, 2.4);
    block(city, 0.7, 0.2, 32, stone, x, 1.9, 13);
  }
  for (const x of [-74, -68]) {
    block(city, 1, 3.2, 1, stone, x, 1.6, 29);
    add(city, mesh(new THREE.SphereGeometry(0.35, 16, 12), tileMat), x, 3.45, 29);
  }

  // --- flags, stage, banner, bunting ----------------------------------------
  const flagMat = std({ map: tex.flag, side: THREE.DoubleSide, roughness: 0.72, normalMap: assets.fabric, normalScale: new THREE.Vector2(0.3, 0.3) });
  const metal = std({ color: '#d9dde1', metalness: 0.85, roughness: 0.28 });
  const flagCloth = (parent: THREE.Object3D, w: number, x: number, y: number, z: number) => {
    const g = new THREE.PlaneGeometry(w, w * 0.57, 24, 8);
    g.translate(w / 2, 0, 0);
    const m = add(parent, mesh(g, flagMat), x, y, z);
    world.flags.push({ mesh: m, base: Float32Array.from(g.attributes.position.array as Float32Array), w, phase: r() * 6 });
  };
  const pole = (x: number, z: number, h: number, w: number) => {
    add(city, mesh(new THREE.CylinderGeometry(0.05, 0.09, h, 10), metal), x, h / 2, z);
    add(city, mesh(new THREE.SphereGeometry(0.11, 10, 8), std({ color: '#d8ab4e', metalness: 0.9, roughness: 0.25 })), x, h, z);
    flagCloth(city, w, x, h - w * 0.32, z);
  };
  pole(-84, 6, 9, 2.8);
  for (const x of [-57, -30, 30, 57]) for (const z of [-44, 52]) pole(x, z, 8, 2.4);
  for (const z of [-20, 4, 28]) for (const x of [-57, 57]) pole(x, z, 7, 2.1);
  for (let x = -90; x <= 90; x += 30) pole(x + 6, 72, 7, 2);

  const wood = pbr(assets, 'wood', 6, 2);
  block(city, 24, 0.8, 8, wood, 0, 0.4, -33);
  block(city, 7, 0.4, 1.4, wood, 0, 0.2, -28.4);
  const carpet = mesh(new THREE.PlaneGeometry(12, 5.5), std({ map: tex.carpet, roughness: 1, normalMap: assets.fabric }), false);
  carpet.rotation.x = -Math.PI / 2;
  add(city, carpet, 0, 0.815, -32.5);
  const white = std({ color: '#f5efe2', roughness: 0.55, map: plaster.map });
  for (const x of [-11.4, 11.4]) {
    add(city, mesh(new THREE.CylinderGeometry(0.42, 0.5, 7, 20), white), x, 4.3, -36.2);
    add(city, mesh(new THREE.CylinderGeometry(0.75, 0.45, 0.5, 20), tileMat), x, 7.8, -36.2);
  }
  block(city, 25, 1, 1.2, white, 0, 8.4, -36.2);
  block(city, 25.3, 0.28, 1.35, tileMat, 0, 9.05, -36.2);
  add(city, mesh(new THREE.PlaneGeometry(12, 3), std({ map: label('خوش آمدید', '#a92b27', '#fff6e2'), roughness: 0.75, side: THREE.DoubleSide }), false), 0, 6.3, -36);
  for (const x of [-9, -7.6, 6.2, 7.6]) flagCloth(city, 1.3, x, 7.2, -35.8);

  // Ceremonial wooden podium, microphone, floral arrangement & warm stage backlight
  const walnut = std({ color: '#4f321e', roughness: 0.45, map: assets.surf.wood.map });
  const goldTrim = std({ color: '#d8ab4e', metalness: 0.85, roughness: 0.28 });
  const darkMetal = std({ color: '#1d2024', metalness: 0.75, roughness: 0.35 });
  // Podium base, body, angled reading desk (sits at z = -30.15 on top of stage y = 0.8)
  block(city, 0.92, 0.1, 0.68, walnut, 0, 0.85, -30.15, 0, 0.02);
  block(city, 0.76, 1.02, 0.52, walnut, 0, 1.4, -30.15, 0, 0.02);
  block(city, 0.8, 0.05, 0.56, goldTrim, 0, 1.55, -30.15, 0, 0.01);
  const lecternTop = block(city, 0.9, 0.07, 0.64, walnut, 0, 1.94, -30.15, 0, 0.015);
  lecternTop.rotation.x = 0.22;
  // Paper note resting on lectern (slightly toned down so stage spotlight doesn't blow out the lines)
  const notes = mesh(new THREE.BoxGeometry(0.32, 0.012, 0.24), std({ map: tex.page, color: '#cfc6b4', roughness: 0.98 }), false);
  notes.rotation.x = 0.22;
  add(city, notes, 0, 1.99, -30.15);
  // Gooseneck microphone rising from front-left of podium
  const micCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.18, 1.98, -29.95),
    new THREE.Vector3(-0.16, 2.15, -30.02),
    new THREE.Vector3(-0.08, 2.24, -30.16),
    new THREE.Vector3(-0.02, 2.22, -30.25),
  ]);
  add(city, mesh(new THREE.TubeGeometry(micCurve, 16, 0.012, 8, false), darkMetal));
  add(city, mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 12), goldTrim), -0.18, 1.98, -29.95);
  const micHead = mesh(new THREE.CapsuleGeometry(0.024, 0.045, 6, 12), std({ color: '#181a1c', roughness: 0.92 }));
  micHead.rotation.x = Math.PI / 2 - 0.35;
  add(city, micHead, -0.02, 2.22, -30.27);
  // Soft warm stage backlight (silhouettes the speaker respectfully from the front)
  world.stageLight = add(city, new THREE.SpotLight('#ffdda6', 0, 26, 0.65, 0.8, 1.2), 0, 6.2, -35.6);
  world.stageLight.target.position.set(0, 1.6, -29.5);
  city.add(world.stageLight.target);

  // Lush botanical garden shrubs & rose/marigold beds inside stone planters & parterres (never on walkways!)
  const roseShrub = makeGardenShrub(world, 101, '#2f6328', '#5c913b', '#d94862');
  const marigoldShrub = makeGardenShrub(world, 202, '#356b2c', '#699c41', '#f0a824');
  const jasmineHedge = makeGardenShrub(world, 303, '#2b5c29', '#4f8239', '#f7f2e4');

  // Stone planter troughs along the front of the ceremonial stage
  for (const sx of [-1, 1]) {
    block(city, 7.6, 0.34, 0.68, stone, sx * 7.6, 0.17, -28.32, 0, 0.03);
  }
  const stageHedge: Placement[] = [];
  for (let x = -11.1; x <= 11.1; x += 0.62) {
    if (Math.abs(x) > 3.9) stageHedge.push({ x, y: 0.3, z: -28.32 + (r() - 0.5) * 0.08, yaw: r() * 6, sx: 0.68, sy: 0.52 + r() * 0.08, sz: 0.62 });
  }
  instance(city, jasmineHedge, stageHedge);

  // Floral clusters along the podium front edge (helping keep stage views low & respectful)
  const podiumFlora: Placement[] = [];
  for (let x = -2.2; x <= 2.2; x += 0.44) {
    podiumFlora.push({ x, y: 0.8, z: -29.38, yaw: r() * 6, sx: 0.48, sy: 0.4, sz: 0.44 });
  }
  instance(city, roseShrub, podiumFlora);

  // Neat rows of rose & marigold bushes strictly inside the stone-curbed parterres (x = ±52, z ∈ [-25.8, +22.8])
  const fa: Placement[] = [];
  const fb: Placement[] = [];
  for (const sideX of [-52, 52]) {
    for (let z = -25.6; z <= 22.8; z += 1.45) {
      for (const dx of [-1.85, 0, 1.85]) {
        if (Math.abs(dx) < 0.2 && Math.abs(((z + 25) % 9.4) - 0) < 1.3) continue; // leave space around tree trunks
        const s = 0.52 + r() * 0.22;
        const p: Placement = { x: sideX + dx + (r() - 0.5) * 0.32, y: 0.05, z: z + (r() - 0.5) * 0.35, yaw: r() * 6, sx: s, sy: s * 0.88, sz: s };
        ((Math.round(z) + (dx > 0 ? 1 : 0)) % 2 === 0 ? fa : fb).push(p);
      }
    }
  }
  instance(city, roseShrub, fa);
  instance(city, marigoldShrub, fb);

  // bunting
  const pennant = new THREE.BufferGeometry();
  pennant.setAttribute('position', new THREE.Float32BufferAttribute([-0.22, 0, 0, 0, -0.48, 0, 0.22, 0, 0], 3));
  pennant.computeVertexNormals();
  const pennants: Placement[] = [];
  const colors = ['#239f40', '#f8f8f4', '#da0000', '#f0b932', '#1d8f95'].map((c) => new THREE.Color(c));
  const strings: [number, number, number, number][] = [
    [-57, -44, -30, -44], [-30, -44, -57, -20], [30, -44, 57, -44], [-57, 52, -30, 52], [-30, 52, 30, 52], [30, 52, 57, 52],
    [-57, -20, -57, 4], [-57, 4, -57, 28], [-57, 28, -57, 52], [57, -44, 57, -20], [57, -20, 57, 4], [57, 4, 57, 28], [57, 28, 57, 52],
  ];
  for (const [x0, z0, x1, z1] of strings) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.floor(len / 0.65);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const p = new THREE.Vector3(x0 + (x1 - x0) * t, 6.3 - Math.sin(Math.PI * t) * 1.3, z0 + (z1 - z0) * t);
      pts.push(p);
      pennants.push({ x: p.x, y: p.y, z: p.z, yaw: Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2, sx: 1, sy: 1, sz: 1, color: colors[i % colors.length] });
    }
    city.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#57463a' })));
  }
  instance(city, [{ name: 'pennant', geometry: pennant, material: std({ side: THREE.DoubleSide, roughness: 0.8 }) }], pennants, false);

  // --- trees, bushes, lights, cars, shop fronts ------------------------------
  const trees = [
    makeTree(assets, world, 11, '#4f7f2e'),
    makeTree(assets, world, 23, '#3f6f34'),
    makeTree(assets, world, 37, '#6d8a2c'),
  ];
  const farTree = makeTree(assets, world, 23, '#3f6f34', true);
  const lists: Placement[][] = [[], [], []];
  const tree = (x: number, z: number, h: number) => lists[Math.floor(r() * 3)].push({ x, z, yaw: r() * 6, sx: h, sy: h, sz: h });
  // Trees inside the stone-curbed parterres (z = -25..+22) and along outer edges of avenues (clear of sidewalks!)
  for (let z = -25; z <= 22; z += 9.4) for (const x of [-52, 52]) tree(x + (r() - 0.5) * 0.8, z, 5.2 + r() * 1.8);
  for (let x = -150; x <= 150; x += 10) {
    if (Math.abs(x + 108) > 8 && Math.abs(x - 100) > 8) {
      tree(x, -52.8, 4.5 + r() * 1.8);
      if (Math.abs(x + 71) > 6) tree(x + 4, 55.2, 4.5 + r() * 1.8); // keep z=58.2 sidewalk 100% clear!
    }
  }
  for (const [x, z] of [[-97, 4], [-97, 20], [-99, -26], [-66, -26]]) tree(x, z, 6);
  let tries = 0;
  while (tries++ < 3000 && lists[0].length + lists[1].length + lists[2].length < q.treeCount + 100) {
    const x = (r() - 0.5) * 390;
    const z = (r() - 0.5) * 390;
    if (free(x - 2.5, z - 2.5, x + 2.5, z + 2.5) && !(z > 54 && z < 62)) tree(x, z, 4 + r() * 4);
  }
  trees.forEach((t, i) => instanceCells(city, t, lists[i]));

  // Sculpted hero plane tree at (-54, 0, 49) with real 3D branches where city sparrows perch & hop in Scene 6 (03:28)
  const cityBark = std({ color: '#73533b', roughness: 0.95, map: assets.surf.wood.map, normalMap: assets.surf.wood.normal });
  add(city, mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(CITY_TREE_TRUNK.map((p) => new THREE.Vector3(...p))), 18, 0.24, 10, false), cityBark));
  for (const l of CITY_LIMB_PTS) {
    add(city, mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(l.pts.map((p) => new THREE.Vector3(...p))), 18, l.r, 8, false), cityBark));
  }
  // Sunlit foliage clusters around the outer crown of the hero tree (keeping the perching boughs clearly visible)
  const heroCrown: Placement[] = [
    { x: -54.1, y: 4.3, z: 48.8, yaw: 0.4, sx: 2.2, sy: 1.5, sz: 2.2 },
    { x: -49.6, y: 3.7, z: 50.2, yaw: 1.7, sx: 1.4, sy: 1.1, sz: 1.4 },
    { x: -58.1, y: 3.9, z: 50.2, yaw: 2.8, sx: 1.5, sy: 1.1, sz: 1.5 },
    { x: -50.8, y: 4.2, z: 48.2, yaw: 4.1, sx: 1.3, sy: 1.0, sz: 1.3 },
  ];
  instance(city, [trees[0][1]], heroCrown);

  const bushes: Placement[] = [];
  for (let z = -26; z <= 23; z += 2.8) for (const x of [-49.3, 49.3]) {
    const s = 0.62 + r() * 0.22;
    bushes.push({ x, y: 0.05, z, yaw: r() * 6, sx: s, sy: s * 0.85, sz: s });
  }
  instance(city, jasmineHedge, bushes);
  const lamps: Placement[] = [];
  for (let x = -96; x <= 90; x += 19) lamps.push({ x, z: -57.4, yaw: 0, sx: 5, sy: 5, sz: 5 }, { x, z: 60.15, yaw: Math.PI, sx: 5, sy: 5, sz: 5 });
  instance(city, model('Streetlight_Single'), lamps);
  (['NormalCar1', 'SUV', 'Taxi'] as const).forEach((n, k) => {
    const list: Placement[] = [];
    for (let i = 0; i < 5; i++) {
      const s = n === 'SUV' ? 1.8 : 1.5;
      list.push({ x: -140 + i * 58 + k * 19, z: k % 2 ? 68.5 : -65.5, yaw: k % 2 ? -Math.PI / 2 : Math.PI / 2, sx: s, sy: s, sz: s });
    }
    instance(city, model(n), list);
  });
  // shop stalls with striped awnings along the north pavement
  const stripes = (c: string) => canvasTexture(256, 64, (ctx, w, h) => {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#f7f0df' : c;
      ctx.fillRect((i * w) / 8, 0, w / 8 + 1, h);
    }
  });
  const fruit = new THREE.SphereGeometry(0.11, 10, 8);
  const fruitMats = ['#e8702a', '#c93a30', '#a7c23f'].map((color) => std({ color, roughness: 0.45 }));
  ['#b8382f', '#1f7f7a', '#d18a1d', '#3b6ea5'].forEach((c, i) => {
    const x = -36 + i * 24;
    const z = -52.6;
    block(city, 4.6, 1, 1.4, wood, x, 0.5, z);
    for (const dx of [-2.3, 2.3]) add(city, mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.9, 8), metal), x + dx, 1.45, z + 0.7);
    const aw = mesh(new THREE.CylinderGeometry(1.2, 1.2, 5, 20, 1, true, 0, Math.PI / 2), std({ map: stripes(c), side: THREE.DoubleSide, roughness: 0.9 }));
    aw.rotation.z = Math.PI / 2;
    add(city, aw, x, 2.1, z);
    for (let k = 0; k < 60; k++) add(city, mesh(fruit, fruitMats[Math.floor(k / 20)], false), x - 2 + (k % 20) * 0.21 + r() * 0.04, 1.1, z - 0.4 + Math.floor(k / 20) * 0.36);
  });

  // Occupational street props: municipal sweeper cart, technician A-frame ladder & small-flag table
  const muniGreen = std({ color: '#1f6b45', roughness: 0.55 });
  const hiVisMat = std({ color: '#f26a1b', roughness: 0.5 });
  const tireMat = std({ color: '#222426', roughness: 0.85 });
  block(city, 0.58, 0.88, 0.54, muniGreen, -23.6, 0.5, 24.8, 0, 0.04);
  block(city, 0.62, 0.07, 0.58, muniGreen, -23.6, 0.96, 24.8, 0, 0.02);
  block(city, 0.6, 0.1, 0.56, hiVisMat, -23.6, 0.62, 24.8, 0, 0.01);
  for (const dx of [-0.31, 0.31]) {
    const wheel = mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 16).rotateZ(Math.PI / 2), tireMat);
    add(city, wheel, -23.6 + dx, 0.14, 24.62);
  }
  // A-frame ladder next to the decoration installer (-21.0, 0, 17.5)
  const ladderWood = std({ color: '#b5844e', roughness: 0.65 });
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    for (const dx of [-0.24, 0.24]) add(leg, mesh(new THREE.BoxGeometry(0.045, 2.35, 0.06), ladderWood), dx, 1.15, 0);
    for (let step = 0; step < 6; step++) add(leg, mesh(new THREE.BoxGeometry(0.48, 0.035, 0.05), ladderWood), 0, 0.32 + step * 0.34, 0);
    leg.rotation.x = side * 0.19;
    add(city, leg, -21.1, 0, 17.5 - side * 0.22);
  }
  // Small wooden table with bundle of miniature Iranian flags where children gather (-18.1, 0, 18.2)
  block(city, 1.25, 0.06, 0.65, wood, -18.1, 0.74, 18.2, 0, 0.015);
  for (const [dx, dz] of [[-0.55, -0.26], [0.55, -0.26], [-0.55, 0.26], [0.55, 0.26]] as const) {
    block(city, 0.06, 0.74, 0.06, wood, -18.1 + dx, 0.37, 18.2 + dz, 0, 0.01);
  }
  for (let fi = 0; fi < 5; fi++) {
    add(city, mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 6), metal), -18.38 + fi * 0.14, 0.96, 18.2);
    add(city, mesh(new THREE.PlaneGeometry(0.2, 0.12), flagMat), -18.28 + fi * 0.14, 1.1, 18.2);
  }

  // --- mountains around the city --------------------------------------------
  const ridge = (parent: THREE.Object3D, radius: number, height: number, color: string, seed: number) => {
    const g = new THREE.CylinderGeometry(radius, radius + 130, 1, 360, 10, true);
    const p = g.attributes.position;
    const nz = (a: number) => Math.sin(a * 3 + seed) * 0.3 + Math.sin(a * 7 + seed * 2) * 0.2 + Math.sin(a * 17 + seed) * 0.11 + Math.sin(a * 41) * 0.05;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const v = p.getY(i) + 0.5; // 0 base .. 1 crest
      const h = height * (0.65 + nz(a)) * v + Math.sin(a * 23 + v * 9) * 1.6 * v;
      p.setY(i, h - 2);
    }
    g.computeVertexNormals();
    add(parent, mesh(g, std({ color, roughness: 1, side: THREE.DoubleSide }), false));
  };
  ridge(city, 500, 75, '#7d6550', 1);
  ridge(city, 700, 150, '#4f5d7c', 4);

  // farmland and orchards surrounding the city
  const crops = ['#6f9a3a', '#8fae45', '#b99a46', '#55803a', '#a8823f'].map((c) => pbr(assets, 'grass', 6, 6, c));
  const fields: Placement[][] = crops.map(() => []);
  const orchard: Placement[] = [];
  for (let gx = -450; gx <= 450; gx += 44)
    for (let gz = -450; gz <= 450; gz += 44) {
      const d = Math.hypot(gx, gz);
      if (Math.max(Math.abs(gx), Math.abs(gz)) < 200 || d > 480 || r() < 0.12) continue;
      fields[Math.floor(r() * crops.length)].push({ x: gx, z: gz, y: 0.02, yaw: 0, sx: 38 + r() * 4, sy: 1, sz: 38 + r() * 4 });
      if (r() < 0.35)
        for (let i = 0; i < 6; i++) {
          const h = 5 + r() * 3;
          orchard.push({ x: gx + 21, z: gz - 18 + i * 7, yaw: r() * 6, sx: h, sy: h, sz: h });
        }
    }
  const fieldGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  crops.forEach((m, i) => instance(city, [{ name: 'field', geometry: fieldGeo, material: m }], fields[i], false));
  instanceCells(city, farTree, orchard, false, 220);

  // water spray for washing the street
  const N = 600;
  world.waterData = { pos: new Float32Array(N * 3).fill(-100), vel: new Float32Array(N * 3), life: new Float32Array(N) };
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.BufferAttribute(world.waterData.pos, 3));
  world.water = add(city, new THREE.Points(wg, new THREE.PointsMaterial({ color: '#dff3ff', size: 0.12, map: tex.soft, transparent: true, opacity: 0.75, depthWrite: false })));
  world.water.frustumCulled = false;
  world.wetPatch = mesh(new THREE.CircleGeometry(3, 40), std({ color: '#40352c', roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0, depthWrite: false }), false);
  world.wetPatch.rotation.x = -Math.PI / 2;
  add(city, world.wetPatch, 11, 0.03, 30.8);

  // ================================================================ SUNFIELD
  buildSunflowers(world, assets, tex, q);
  ridge(sets.sunfield, 260, 34, '#7d7a5c', 9);
  const sfTrees: Placement[] = [];
  for (let i = 0; i < 70; i++) {
    const s = 5 + r() * 5;
    sfTrees.push({ x: -150 + i * 4.4, z: -75 - r() * 25, yaw: r() * 6, sx: s, sy: s, sz: s });
  }
  instance(sets.sunfield, farTree, sfTrees, false);
  flat(120, 120, pbr(assets, 'grass', 30, 30, '#8fae55'), 0, 0.01, 0, sets.sunfield);

  // ====================================================== CLASSROOM & BEDROOM
  const paint = std({ color: '#f3ead8', roughness: 0.92, map: plaster.map, normalMap: plaster.normal });
  const planks = canvasTexture(512, 512, (ctx, w, h) => {
    const rr = rng(61);
    for (let i = 0; i < 8; i++) {
      for (let x = -rr() * 200; x < w; x += 190 + rr() * 90) {
        ctx.fillStyle = `hsl(31, ${42 + rr() * 10}%, ${54 + rr() * 9}%)`;
        ctx.fillRect(x, (i * h) / 8, 290, h / 8);
        ctx.fillStyle = 'rgba(70,40,15,.45)';
        ctx.fillRect(x, (i * h) / 8, 3, h / 8);
        for (let k = 0; k < 7; k++) {
          ctx.fillStyle = 'rgba(100,60,25,.13)';
          ctx.fillRect(x, (i * h) / 8 + rr() * 60, 290, 1 + rr() * 2);
        }
      }
      ctx.fillStyle = 'rgba(70,40,15,.45)';
      ctx.fillRect(0, (i * h) / 8, w, 2);
    }
  });
  planks.repeat.set(4, 3);
  const floor = std({ map: planks, roughness: 0.48 });
  const furniture = (parent: THREE.Object3D, name: string, h: number, x: number, z: number, yaw = 0, color?: string) => {
    const g = new THREE.Group();
    let partIndex = 0;
    for (const p of model(name)) {
      const m = std({ color: color ?? '#b98352', roughness: 0.5 });
      boxUV(p.geometry, new THREE.Vector3(h, h, h), 1.2);
      if (name === 'BookCaseLargeBooks' && partIndex > 0) m.color.set(['#8c4a3a', '#3f6472', '#c9a45c', '#5a7350', '#d8cfbb', '#70455a'][partIndex % 6]);
      partIndex++;
      if (name === 'Plant') {
        m.color.set('#4c8a3c');
      }
      g.add(mesh(p.geometry, m));
    }
    g.scale.setScalar(h);
    g.rotation.y = yaw;
    return add(parent, g, x, 0, z);
  };
  const picture = (parent: THREE.Object3D, map: THREE.Texture, w: number, h: number, x: number, y: number, z: number, yaw = 0) => {
    const g = new THREE.Group();
    block(g, w + 0.1, h + 0.1, 0.05, trimDark, 0, 0, 0);
    add(g, mesh(new THREE.PlaneGeometry(w, h), std({ map, roughness: 0.8 }), false), 0, 0, 0.032);
    g.rotation.y = yaw;
    add(parent, g, x, y, z);
  };
  const art = (seed: number) => canvasTexture(256, 180, (ctx, w, h) => {
    const rr = rng(seed);
    ctx.fillStyle = '#bfe0ee';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f6c945';
    ctx.beginPath();
    ctx.arc(200, 40, 22, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#6aa04c';
    ctx.fillRect(0, 120, w, 60);
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = ['#d8553f', '#3c78b4', '#e9a23b', '#8a5aa8'][i % 4];
      ctx.fillRect(15 + i * 26, 95 + rr() * 30, 18, 40);
    }
  });

  const cl = sets.classroom;
  flat(14, 12, floor, 0, 0.005, 0, cl);
  const shell = (parent: THREE.Object3D) => {
    block(parent, 14, 4.4, 0.3, paint, 0, 2.2, 6, 3);
    block(parent, 0.3, 4.4, 12, paint, -7, 2.2, 0, 3);
    block(parent, 14, 0.2, 12, paint, 0, 4.5, 0, 3);
  };
  shell(cl);
  block(cl, 14, 4.4, 0.3, paint, 0, 2.2, -6, 3);
  block(cl, 0.3, 1, 12, paint, 7, 0.5, 0, 3);
  block(cl, 0.3, 1, 12, paint, 7, 3.9, 0, 3);
  for (const z of [-5, -1.7, 1.7, 5]) block(cl, 0.3, 2.4, 1.1, paint, 7, 2.2, z, 3);
  const outside = std({ map: assets.sky.day, emissive: '#ffffff', emissiveMap: assets.sky.day, emissiveIntensity: 0.5, side: THREE.DoubleSide });
  const view = mesh(new THREE.PlaneGeometry(12, 3.4), outside, false);
  view.rotation.y = -Math.PI / 2;
  add(cl, view, 7.5, 2.2, 0);
  for (const z of [-3.35, 0, 3.35]) {
    block(cl, 0.1, 2.4, 0.08, trim, 6.95, 2.2, z);
    block(cl, 0.1, 0.08, 2.3, trim, 6.95, 2.4, z);
  }
  block(cl, 14, 0.9, 0.06, std({ color: '#6f9c97', roughness: 0.8 }), 0, 0.45, -5.82);
  const board = canvasTexture(1024, 384, (ctx, w, h) => {
    ctx.fillStyle = '#23453a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#eef3ea';
    ctx.textAlign = 'center';
    ctx.direction = 'rtl';
    ctx.font = 'bold 76px Vazirmatn, Tahoma';
    ctx.fillText('درس هفتم: مهمان شهر ما', w / 2, 110);
    ctx.font = '52px Vazirmatn, Tahoma';
    ctx.fillText('بخوانیم  ←  بیندیشیم  ←  بفهمیم', w / 2, 250);
  });
  const makeClock = (parent: THREE.Object3D, x: number, y: number, z: number, radius = 0.34): ClockSim => {
    const group = new THREE.Group();
    const rim = mesh(new THREE.TorusGeometry(radius, 0.032, 12, 32), std({ color: '#5c3c24', roughness: 0.45 }));
    const dialTex = canvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#fbf6ea';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3c2c20';
      ctx.fillStyle = '#2a2118';
      ctx.font = 'bold 24px Tahoma, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let n = 1; n <= 12; n++) {
        const a = (n / 12) * Math.PI * 2 - Math.PI / 2;
        ctx.lineWidth = n % 3 === 0 ? 4 : 2;
        ctx.beginPath();
        ctx.moveTo(w / 2 + Math.cos(a) * w * 0.41, h / 2 + Math.sin(a) * h * 0.41);
        ctx.lineTo(w / 2 + Math.cos(a) * w * 0.46, h / 2 + Math.sin(a) * h * 0.46);
        ctx.stroke();
        ctx.fillText(String(n), w / 2 + Math.cos(a) * w * 0.33, h / 2 + Math.sin(a) * h * 0.33);
      }
    });
    const dial = mesh(new THREE.CircleGeometry(radius, 32), std({ map: dialTex, roughness: 0.6 }), false);
    dial.position.z = 0.01;
    const handMat = std({ color: '#1b1a19', roughness: 0.3 });
    const hour = new THREE.Group();
    hour.position.z = 0.025;
    add(hour, mesh(new THREE.BoxGeometry(0.024, radius * 0.52, 0.012), handMat, false), 0, radius * 0.22, 0);
    const minute = new THREE.Group();
    minute.position.z = 0.036;
    add(minute, mesh(new THREE.BoxGeometry(0.016, radius * 0.74, 0.012), handMat, false), 0, radius * 0.32, 0);
    const pin = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.04, 12).rotateX(Math.PI / 2), goldTrim, false);
    pin.position.z = 0.035;
    group.add(rim, dial, hour, minute, pin);
    add(parent, group, x, y, z);
    return { group, hour, minute };
  };

  picture(cl, board, 6.4, 2.4, 0.4, 2.3, -5.8);
  // friendly classroom: painted wainscot, children's drawings, a row of little flags
  const wains = std({ color: '#7fa79f', roughness: 0.8 });
  block(cl, 13.7, 0.95, 0.05, wains, 0, 0.475, 5.83);
  block(cl, 0.05, 0.95, 11.7, wains, -6.83, 0.475, 0);
  block(cl, 13.7, 0.06, 0.08, trimDark, 0, 0.97, 5.82);
  block(cl, 0.08, 0.06, 11.7, trimDark, -6.82, 0.97, 0);
  [11, 23, 31, 47, 53].forEach((k, i) => picture(cl, art(k), 1.25, 0.88, -5.2 + i * 2.6, 2.05 + (i % 2) * 0.18, 5.82, Math.PI));
  picture(cl, art(61), 1.5, 1.05, -6.82, 2.4, -2.4, Math.PI / 2);
  const festoon: Placement[] = [];
  const fc = ['#239f40', '#f8f8f4', '#da0000'].map((c) => new THREE.Color(c));
  for (let i = 0; i < 40; i++) festoon.push({ x: -6.4 + i * 0.33, y: 3.5 - Math.abs(Math.sin((i / 40) * Math.PI * 4)) * 0.3, z: 5.78, yaw: Math.PI, sx: 0.55, sy: 0.55, sz: 1, color: fc[i % 3] });
  instance(cl, [{ name: 'pennant', geometry: pennant, material: std({ side: THREE.DoubleSide, roughness: 0.8 }) }], festoon, false);
  world.classClock = makeClock(cl, -5.8, 2.85, -5.82, 0.34);
  picture(cl, art(1), 1.5, 1.05, -5.4, 1.75, -5.82);
  picture(cl, art(5), 1.5, 1.05, -6.82, 2.4, 0, Math.PI / 2);
  picture(cl, art(9), 1.5, 1.05, -6.82, 2.4, 2.4, Math.PI / 2);
  // Authentic Iranian elementary school desks & chairs (ergonomically matched to seated child height!)
  const deskFrameMat = std({ color: '#3d515e', metalness: 0.45, roughness: 0.5 });
  const beechMat = std({ color: '#cfa06e', roughness: 0.46, map: assets.surf.wood.map });
  const caseColors = ['#c44b4b', '#3a729e', '#47875a', '#cc9333', '#7a528a'];
  for (let row = 0; row < 3; row++)
    for (let col = 0; col < 4; col++) {
      const idx = row * 4 + col;
      const x = -4.5 + col * 3.0;
      const zSeat = -1.6 + row * 2.15;

      // School Chair (seat top at y = 0.372m, backrest at zSeat + 0.145m)
      block(cl, 0.38, 0.022, 0.35, beechMat, x, 0.361, zSeat - 0.01, 0, 0.008);
      block(cl, 0.38, 0.14, 0.02, beechMat, x, 0.575, zSeat + 0.145, 0, 0.008);
      for (const sx of [-0.165, 0.165]) {
        add(cl, mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 8), deskFrameMat), x + sx, 0.18, zSeat - 0.15);
        add(cl, mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.64, 8), deskFrameMat), x + sx, 0.32, zSeat + 0.14);
        block(cl, 0.02, 0.02, 0.29, deskFrameMat, x + sx, 0.34, zSeat - 0.005);
      }

      // School Desk (top surface at y = 0.595m, centered at zSeat - 0.38m so hands rest right on top!)
      const zDesk = zSeat - 0.38;
      block(cl, 0.72, 0.024, 0.44, beechMat, x, 0.583, zDesk, 0, 0.008);
      block(cl, 0.64, 0.016, 0.3, beechMat, x, 0.465, zDesk - 0.03, 0, 0.004); // under-desk book shelf
      block(cl, 0.66, 0.14, 0.016, beechMat, x, 0.5, zDesk - 0.19, 0, 0.004); // front modesty panel
      for (const sx of [-0.32, 0.32]) {
        for (const dz of [-0.18, 0.18]) {
          add(cl, mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.575, 8), deskFrameMat), x + sx, 0.287, zDesk + dz);
        }
        block(cl, 0.022, 0.022, 0.38, deskFrameMat, x + sx, 0.12, zDesk);
      }

      // Open Persian textbook + varied pencil case + occasional small ceremony flag on desk
      const book = mesh(new THREE.BoxGeometry(0.27, 0.014, 0.19), std({ map: tex.page, roughness: 0.9 }), false);
      book.rotation.y = ((idx * 37) % 7 - 3) * 0.035;
      add(cl, book, x + ((idx % 3) - 1) * 0.02, 0.602, zDesk + 0.02);
      const pcase = block(cl, 0.17, 0.026, 0.055, std({ color: caseColors[idx % caseColors.length], roughness: 0.6 }), x + (idx % 2 ? 0.22 : -0.22), 0.608, zDesk - 0.1, 0, 0.01);
      pcase.rotation.y = (idx % 2 ? -0.18 : 0.22);
      if (idx % 3 === 1) {
        add(cl, mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.26, 6), metal), x - 0.24, 0.72, zDesk - 0.12);
        add(cl, mesh(new THREE.PlaneGeometry(0.14, 0.08), flagMat), x - 0.17, 0.8, zDesk - 0.12);
      }
    }
  // Teacher's desk & chair + classroom bookshelf + terracotta potted plant by the window
  block(cl, 1.15, 0.035, 0.62, beechMat, -3.5, 0.74, -4.25, 0, 0.01);
  block(cl, 1.05, 0.42, 0.02, beechMat, -3.5, 0.52, -3.96, 0, 0.005);
  for (const [dx, dz] of [[-0.52, -0.26], [0.52, -0.26], [-0.52, 0.26], [0.52, 0.26]] as const) {
    add(cl, mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.73, 8), deskFrameMat), -3.5 + dx, 0.365, -4.25 + dz);
  }
  furniture(cl, 'BookCaseLargeBooks', 2.2, -6.4, -3.8, Math.PI / 2);
  addPottedPlant(cl, 6.15, 0, -5.1, 1.18, 55);
  world.classLamps = [-3, 3].map((x) => add(cl, new THREE.PointLight('#ffe2b8', 7, 14, 1.6), x, 3.8, 0));
  world.classSun = add(cl, new THREE.SpotLight('#ffedc4', 60, 20, 0.55, 0.7, 1.4), 10, 4.6, -1.5);
  world.classSun.target.position.set(0, 0, 1);
  world.classSun.castShadow = true;
  world.classSun.shadow.mapSize.set(1024, 1024);
  world.classSun.shadow.bias = -0.0004;
  cl.add(world.classSun.target);

  const bd = sets.bedroom;
  flat(14, 11, floor, 0, 0.005, 0.5, bd);
  shell(bd);
  block(bd, 0.3, 4.4, 12, paint, 7, 2.2, 0, 3);
  block(bd, 5.4, 4.4, 0.3, paint, -4.3, 2.2, -5, 3);
  block(bd, 5.4, 4.4, 0.3, paint, 4.3, 2.2, -5, 3);
  block(bd, 3.2, 1.4, 0.3, paint, 0, 3.7, -5, 3);
  block(bd, 3.2, 0.9, 0.3, paint, 0, 0.45, -5, 3);
  // Neat architectural window sill (inner face at z = -4.77, well behind the curtains at z = -4.53!)
  block(bd, 3.44, 0.07, 0.26, trim, 0, 0.9, -4.9, 0, 0.02);
  for (const x of [-1.6, 0, 1.6]) block(bd, 0.08, 2.1, 0.1, trim, x, 1.98, -5);
  block(bd, 3.3, 0.08, 0.1, trim, 0, 3.0, -5);

  // Exterior courtyard façade trim (seen in Scene 5 Shot 3 when the boy steps into the morning garden)
  block(bd, 14, 0.55, 0.12, std({ color: '#d4c3ab', roughness: 0.88, map: brick.map }), 0, 0.275, -5.18, 2);
  block(bd, 3.56, 0.1, 0.22, trim, 0, 0.88, -5.22, 0, 0.02);

  // Soft pleated fabric curtains hung cleanly at z = -4.53 (zero sill intersection!)
  const curtainTex = canvasTexture(128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#ead2be';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255, 248, 238, 0.45)';
    for (let y = 12; y < h; y += 28) for (let x = (y % 56) / 2; x < w; x += 28) ctx.fillRect(x, y, 5, 5);
    ctx.fillStyle = 'rgba(175, 125, 95, 0.28)';
    ctx.fillRect(0, h - 18, w, 6);
  });
  const curtainMat = new THREE.MeshPhysicalMaterial({
    map: curtainTex, roughness: 0.9, sheen: 0.65, sheenRoughness: 0.6, sheenColor: new THREE.Color('#fff5ea'),
    side: THREE.DoubleSide, normalMap: assets.fabric, normalScale: new THREE.Vector2(0.25, 0.25),
  });
  for (const sx of [-1, 1]) {
    const g = new THREE.PlaneGeometry(0.84, 2.72, 36, 28);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 34) * 0.045);
    g.computeVertexNormals();
    const m = add(bd, mesh(g, curtainMat), sx * 1.76, 2.02, -4.53);
    world.curtains.push({ mesh: m, base: Float32Array.from(p.array as Float32Array) });
    // Wall bracket holding the curtain rod out from the wall
    add(bd, mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 8).rotateX(Math.PI / 2), metal), sx * 1.95, 3.4, -4.7);
  }
  add(bd, mesh(new THREE.CylinderGeometry(0.022, 0.022, 4.45, 10), metal), 0, 3.4, -4.53).rotation.z = Math.PI / 2;

  // Cohesive wooden single bed aligned along Z (x = 4.6, z ∈ [-2.78, -0.34], mattress top at y = 0.58m)
  const bedWood = std({ color: '#7d5233', roughness: 0.48, map: assets.surf.wood.map });
  // Headboard (z = -2.76) & footboard (z = -0.36)
  block(bd, 1.44, 0.96, 0.07, bedWood, 4.6, 0.48, -2.76, 0, 0.025);
  block(bd, 1.44, 0.56, 0.07, bedWood, 4.6, 0.28, -0.36, 0, 0.025);
  for (const sx of [-0.69, 0.69]) {
    block(bd, 0.06, 0.22, 2.42, bedWood, 4.6 + sx, 0.31, -1.56, 0, 0.015);
    add(bd, mesh(new THREE.CylinderGeometry(0.04, 0.035, 1.02, 10), bedWood), 4.6 + sx, 0.51, -2.76);
    add(bd, mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.62, 10), bedWood), 4.6 + sx, 0.31, -0.36);
  }
  // Fitted warm cream mattress (top at y = 0.58m) & plump rounded cotton pillow at z = -2.44
  block(bd, 1.32, 0.24, 2.32, std({ color: '#f3eee3', roughness: 0.92 }), 4.6, 0.46, -1.56, 0, 0.08);
  const pillowGeo = new THREE.SphereGeometry(0.38, 24, 16).scale(1.02, 0.17, 0.58);
  const pp = pillowGeo.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const r2 = (pp.getX(i) / 0.2) ** 2 + (pp.getZ(i) / 0.17) ** 2;
    if (pp.getY(i) > 0) pp.setY(i, pp.getY(i) - 0.032 * Math.exp(-r2));
  }
  pillowGeo.computeVertexNormals();
  add(bd, mesh(pillowGeo, std({ color: '#fbf8f0', roughness: 0.88 })), 4.6, 0.585, -2.45);

  // Body-conforming woven diamond-quilted blanket + crisp white folded sheet cuff!
  // Spans world z ∈ [-2.15, -0.37] (right from the sleeping boy's chest down to his toes & mattress foot)
  const quilt = new THREE.PlaneGeometry(1.66, 1.78, 64, 72).rotateX(-Math.PI / 2);
  const qp = quilt.attributes.position;
  const qCol = new Float32Array(qp.count * 3);
  const whiteCuff = new THREE.Color('#f7f3ea');
  const tealQuilt = new THREE.Color('#ffffff');
  const tmpC = new THREE.Color();
  for (let i = 0; i < qp.count; i++) {
    const x = qp.getX(i); // local x relative to 4.6
    const lz = qp.getZ(i); // -0.89 (chest) .. +0.89 (foot)
    const wz = -1.26 + lz; // world z: -2.15 .. -0.37

    // Anatomical height profile of the sleeping boy underneath (chest & tucked arms -> hips -> twin legs -> toes)
    const chestZone = Math.exp(-(((wz + 1.98) / 0.27) ** 2)) * Math.exp(-((x / 0.32) ** 2)) * 0.232 * THREE.MathUtils.smoothstep(wz, -2.17, -2.06);
    const hipZone = Math.exp(-(((wz + 1.72) / 0.25) ** 2)) * Math.exp(-((x / 0.28) ** 2)) * 0.205;
    const legSpan = THREE.MathUtils.smoothstep(wz, -1.78, -1.6) * (1 - THREE.MathUtils.smoothstep(wz, -1.16, -0.98));
    const twoLegs = (Math.exp(-(((x - 0.1) / 0.14) ** 2)) + Math.exp(-(((x + 0.1) / 0.14) ** 2)) + 0.45 * Math.exp(-((x / 0.24) ** 2))) * 0.145 * legSpan;
    const toeTent = Math.exp(-(((wz + 1.18) / 0.14) ** 2)) * Math.exp(-((x / 0.28) ** 2)) * 0.115;
    const figureH = Math.max(chestZone, hipZone, twoLegs + toeTent);

    // Gentle fabric tenting around the body so the quilt slopes naturally onto the mattress with zero pokethrough
    const tentSpread = Math.exp(-((x / 0.46) ** 2)) * THREE.MathUtils.smoothstep(wz, -2.16, -2.02) * (1 - THREE.MathUtils.smoothstep(wz, -1.04, -0.74)) * 0.055;
    const sideDrop = THREE.MathUtils.smoothstep(Math.abs(x), 0.62, 0.83);
    const footDrop = THREE.MathUtils.smoothstep(wz, -0.44, -0.36);
    const edgeDrop = Math.max(sideDrop, footDrop * 0.65);
    const softPleat = (Math.sin(x * 11 + wz * 4) * 0.005 + Math.cos(wz * 9 - x * 6) * 0.004) * (0.4 + 0.6 * sideDrop);
    const cuffThick = (1 - THREE.MathUtils.smoothstep(wz, -2.14, -1.98)) * 0.01;

    const y = 0.586 + figureH + tentSpread + cuffThick + softPleat - edgeDrop * 0.22;
    qp.setY(i, y);
    qp.setX(i, x * (1 - sideDrop * 0.08));

    // Top 15cm is the folded white cotton sheet cuff («ملحفه برگردان لبه‌ی پتو»)
    const cuffMix = 1 - THREE.MathUtils.smoothstep(wz, -2.03, -1.99);
    tmpC.copy(tealQuilt).lerp(whiteCuff, cuffMix);
    qCol.set([tmpC.r, tmpC.g, tmpC.b], i * 3);
  }
  quilt.setAttribute('color', new THREE.BufferAttribute(qCol, 3));
  quilt.computeVertexNormals();
  const quiltMat = new THREE.MeshPhysicalMaterial({
    map: tex.quilt,
    vertexColors: true,
    normalMap: assets.fabric,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.88,
    sheen: 0.82,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color('#dceaf2'),
    side: THREE.DoubleSide,
  });
  const quiltMesh = add(bd, mesh(quilt, quiltMat), 4.6, 0, -1.26);
  quiltMesh.castShadow = false;
  quiltMesh.receiveShadow = true;

  // Proportioned bedside nightstand (0.48 x 0.40 x 0.54m) & delicate warm reading lamp (02:40)
  block(bd, 0.48, 0.03, 0.4, bedWood, 3.46, 0.525, -2.44, 0, 0.01);
  block(bd, 0.44, 0.34, 0.36, bedWood, 3.46, 0.34, -2.44, 0, 0.015);
  block(bd, 0.38, 0.13, 0.02, std({ color: '#946542', roughness: 0.5 }), 3.46, 0.41, -2.255, 0, 0.006);
  add(bd, mesh(new THREE.SphereGeometry(0.014, 8, 8), goldTrim), 3.46, 0.41, -2.238);
  for (const [dx, dz] of [[-0.19, -0.15], [0.19, -0.15], [-0.19, 0.15], [0.19, 0.15]] as const) {
    add(bd, mesh(new THREE.CylinderGeometry(0.016, 0.012, 0.17, 8), bedWood), 3.46 + dx, 0.085, -2.44 + dz);
  }
  // Proportioned bedside lamp sitting on top of nightstand (y = 0.54..0.86m)
  add(bd, mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.024, 16), goldTrim), 3.46, 0.552, -2.44);
  add(bd, mesh(new THREE.CylinderGeometry(0.014, 0.024, 0.17, 12), goldTrim), 3.46, 0.645, -2.44);
  add(bd, mesh(new THREE.CylinderGeometry(0.085, 0.135, 0.16, 22, 1, true), std({ color: '#f5e4c3', emissive: '#ffc478', emissiveIntensity: 0.85, side: THREE.DoubleSide })), 3.46, 0.77, -2.44);
  world.bedLamp = add(bd, new THREE.PointLight('#ffc98a', 4, 9, 1.6), 3.46, 0.82, -2.38);

  // Wardrobe, bookcase & natural potted geranium on a neat wooden corner stand (02:40)
  furniture(bd, 'Closet', 2.25, -5.8, -3.8, Math.PI / 2);
  furniture(bd, 'BookCaseLargeBooks', 2.05, -3.55, -4.52);
  // Small turned-wood plant stand + terracotta potted geranium near the window
  add(bd, mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.026, 18), bedWood), 2.05, 0.44, -4.38);
  for (let l = 0; l < 3; l++) {
    const la = (l / 3) * Math.PI * 2 + 0.4;
    add(bd, mesh(new THREE.CylinderGeometry(0.015, 0.012, 0.44, 8), bedWood), 2.05 + Math.cos(la) * 0.13, 0.22, -4.38 + Math.sin(la) * 0.13);
  }
  addPottedPlant(bd, 2.05, 0.453, -4.38, 1.08, 73);

  // Study Desk & Chair squarely aligned at x = -0.55 facing the sunlit window (-Z) for 06:36 & Finale!
  const studyWood = std({ color: '#b58354', roughness: 0.46, map: assets.surf.wood.map });
  // Desk top at y = 0.595m, centered at (-0.55, -3.56) -> spans z ∈ [-3.83, -3.29]
  block(bd, 1.06, 0.028, 0.54, studyWood, -0.55, 0.581, -3.56, 0, 0.01);
  block(bd, 0.96, 0.08, 0.46, studyWood, -0.55, 0.53, -3.56, 0, 0.006);
  for (const [dx, dz] of [[-0.47, -0.22], [0.47, -0.22], [-0.47, 0.22], [0.47, 0.22]] as const) {
    add(bd, mesh(new THREE.CylinderGeometry(0.02, 0.015, 0.56, 10), studyWood), -0.55 + dx, 0.28, -3.56 + dz);
  }
  // Wooden pencil cup + colored pencils on the left corner of the desk
  add(bd, mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.095, 14), bedWood), -0.9, 0.642, -3.68);
  ['#d4483b', '#2f6ea6', '#3d8c4f', '#e0a229'].forEach((pc, pi) => {
    const pen = mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.14, 6), std({ color: pc, roughness: 0.5 }));
    pen.rotation.set(0.14 * Math.cos(pi * 1.7), 0, 0.14 * Math.sin(pi * 1.7));
    add(bd, pen, -0.9 + (pi - 1.5) * 0.008, 0.68, -3.68);
  });

  // Study Chair squarely centered at (-0.55, -3.14) facing -Z (seat top at y = 0.375m, backrest at z = -2.97m)
  block(bd, 0.4, 0.024, 0.38, studyWood, -0.55, 0.363, -3.15, 0, 0.01);
  block(bd, 0.4, 0.16, 0.022, studyWood, -0.55, 0.585, -2.97, 0, 0.01);
  for (const sx of [-0.175, 0.175]) {
    add(bd, mesh(new THREE.CylinderGeometry(0.016, 0.013, 0.36, 8), studyWood), -0.55 + sx, 0.18, -3.31);
    add(bd, mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.66, 8), studyWood), -0.55 + sx, 0.33, -2.97);
  }

  world.bedClock = makeClock(bd, 3.7, 2.55, -4.82, 0.34);
  picture(bd, art(3), 1.2, 0.88, 5.1, 2.3, -4.82);
  picture(bd, art(7), 1.05, 0.78, -3.55, 2.85, -4.82);

  // Open Grade 4 Persian textbook centered squarely on the desk right in front of the student (-0.55, 0.596, -3.48)!
  const bookGroup = new THREE.Group();
  const coverMat = std({ color: '#1d6b68', roughness: 0.55 });
  const pageMat = std({ map: tex.page, roughness: 0.92, side: THREE.DoubleSide });
  // Left page stack & cover (RTL second page)
  const leftBase = mesh(new THREE.BoxGeometry(0.165, 0.014, 0.225), coverMat);
  leftBase.position.set(-0.084, 0.007, 0);
  const leftStack = mesh(new THREE.BoxGeometry(0.155, 0.012, 0.212), pageMat);
  leftStack.position.set(-0.078, 0.016, 0);
  bookGroup.add(leftBase, leftStack);
  // Right cover & page stack (hinged at spine x = 0 so RTL book opens cleanly from closed to flat!)
  const rightCover = new THREE.Group();
  const rightBase = mesh(new THREE.BoxGeometry(0.165, 0.014, 0.225), coverMat);
  rightBase.position.set(0.084, 0.007, 0);
  const rightStack = mesh(new THREE.BoxGeometry(0.155, 0.012, 0.212), pageMat);
  rightStack.position.set(0.078, 0.016, 0);
  rightCover.add(rightBase, rightStack);
  bookGroup.add(rightCover);
  // Arched turning page leaf (hinged at spine, lifted slightly so it never clips through the flat pages)
  const turnPage = new THREE.Group();
  turnPage.position.y = 0.024;
  const leafPlane = new THREE.PlaneGeometry(0.152, 0.21, 10, 2).rotateX(-Math.PI / 2).translate(0.076, 0, 0);
  const lp = leafPlane.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    const u = lp.getX(i) / 0.152;
    lp.setY(i, Math.sin(u * Math.PI) * 0.014);
  }
  leafPlane.computeVertexNormals();
  const pageLeaf = mesh(leafPlane, pageMat);
  turnPage.add(pageLeaf);
  bookGroup.add(turnPage);
  bookGroup.rotation.y = 0; // squarely aligned with desk & facing the student at z = -3.14!
  add(bd, bookGroup, -0.55, 0.596, -3.48);
  world.deskBook = { group: bookGroup, rightCover, turnPage };

  const rug = mesh(new THREE.PlaneGeometry(4.2, 2.7), std({ map: tex.carpet, roughness: 1, normalMap: assets.fabric }), false);
  rug.rotation.x = -Math.PI / 2;
  add(bd, rug, -0.45, 0.018, -2.35);
  world.bedLamp.castShadow = true;
  world.bedSun = add(bd, new THREE.SpotLight('#ffdfb0', 45, 16, 0.42, 0.7, 1.4), 1.8, 4.2, -8.5);
  world.bedSun.target.position.set(-0.8, 0.4, -2.8);
  world.bedSun.castShadow = true;
  world.bedSun.shadow.bias = -0.0005;
  bd.add(world.bedSun.target);

  world.gardenLight = add(bd, new THREE.PointLight('#ffd2a0', 0, 9, 1.4), 1, 4.2, -7.8);
  // the garden outside the window: lawn, tree and the sparrows' branch
  flat(30, 22, pbr(assets, 'grass', 8, 6, '#a9c67a'), 0, 0.02, -16.5, bd);
  const bark = std({ color: '#76553c', roughness: 1, map: assets.surf.wood.map, normalMap: assets.surf.wood.normal });
  const limb = (pts: [number, number, number][], r0: number) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    add(bd, mesh(new THREE.TubeGeometry(curve, 20, r0, 10, false), bark));
  };
  limb([[2.6, 0, -11], [2.4, 1.6, -10.8], [2.2, 3, -10.6], [2.4, 5, -10.8]], 0.24);
  limb(WINDOW_LIMB_PTS, 0.055);
  limb([[0.2, 2.98, -10.2], [-0.2, 3.4, -10.7], [-0.9, 3.8, -11]], 0.03);
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.09, 0.07, 0, 0.22);
  leafShape.quadraticCurveTo(-0.09, 0.07, 0, 0);
  const leaves = new THREE.InstancedMesh(new THREE.ShapeGeometry(leafShape, 5), std({ side: THREE.DoubleSide, roughness: 0.7 }), 900);
  const d = new THREE.Object3D();
  const c = new THREE.Color();
  for (let i = 0; i < 900; i++) {
    const clusters = [[2.6, 5.2, -10.8, 1.6], [-2, 3.5, -10.2, 0.6], [1, 3.7, -11.2, 0.9], [-1, 4.3, -11.3, 0.8]];
    const k = clusters[i % 4];
    d.position.set(k[0] + (r() - 0.5) * k[3] * 1.6, k[1] + (r() - 0.5) * k[3], k[2] + (r() - 0.5) * k[3]);
    d.rotation.set(r() * 6, r() * 6, r() * 6);
    d.scale.setScalar(0.7 + r() * 0.8);
    d.updateMatrix();
    leaves.setMatrixAt(i, d.matrix);
    leaves.setColorAt(i, c.setHSL(0.24 + r() * 0.08, 0.55, 0.26 + r() * 0.16));
  }
  leaves.castShadow = true;
  bd.add(leaves);
  // Natural courtyard stone flagstones & garden flower edging (replacing oversized round discs)
  const pathStoneMat = pbr(assets, 'plaza', 1.5, 1.2);
  pathStoneMat.color.setRGB(2.55, 2.35, 2.05);
  for (let i = 0; i < 16; i++) {
    const z = -8.6 - i * 1.05;
    const x = -0.35 + Math.sin(i * 0.35) * 0.38;
    const paver = block(bd, 0.56 + (i % 3) * 0.05, 0.045, 0.42, pathStoneMat, x, 0.025, z, 0, 0.02);
    paver.rotation.y = ((i % 3) - 1) * 0.08;
    paver.castShadow = false;
  }
  // Small courtyard flower bushes flanking the garden path
  const yardRoses: Placement[] = [];
  for (let i = 0; i < 8; i++) {
    yardRoses.push({ x: (i % 2 ? 1.35 : -2.05) + (r() - 0.5) * 0.3, y: 0.02, z: -9.5 - i * 1.6, yaw: r() * 6, sx: 0.48, sy: 0.42, sz: 0.48 });
  }
  instance(bd, roseShrub, yardRoses);
  const growTree = new THREE.Group();
  for (const part of makeTree(assets, world, 89, '#5e9634')) {
    growTree.add(mesh(part.geometry, part.material, true));
  }
  add(bd, growTree, 0.15, 0, -14.8);
  world.growTree = growTree;

  const yard: Placement[] = [];
  for (let i = 0; i < 14; i++) {
    const x = -14 + i * 2.2;
    if (Math.abs(x) < 2.6) continue; // keep the sunlit path open and clear
    yard.push({ x, z: -20 - r() * 4, yaw: r() * 6, sx: 3, sy: 2.6 + r() * 2, sz: 3 });
  }
  instance(bd, trees[0], yard);

  // ================================================================ NIGHT SKY
  const lit = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    const rr = rng(7);
    for (let y = 8; y < h; y += 40)
      for (let x = 8; x < w; x += 36)
        if (rr() > 0.55) {
          ctx.fillStyle = ['#ffd58a', '#ffb45e', '#fff1c4'][Math.floor(rr() * 3)];
          ctx.fillRect(x, y, 16, 22);
        }
  });
  const nightWall = std({ color: '#3b3f52', emissive: '#ffffff', emissiveMap: lit, emissiveIntensity: 1.1, roughness: 0.9 });
  const nightDome = std({ color: '#2a5c6e', roughness: 0.3, metalness: 0.4, emissive: '#0d2a33' });
  world.nightWall = nightWall;
  const nr = rng(88);
  for (let i = 0; i < 80; i++) {
    const w = 5 + nr() * 8;
    const h = 4 + nr() * nr() * 18;
    const x = (nr() - 0.5) * 220;
    const z = -(34 + nr() * 100);
    block(sets.nightsky, w, h, w * 0.8, nightWall, x, h / 2, z, 8);
    if (i % 11 === 0) persianDome(sets.nightsky, w * 0.3, nightDome, x, h + 0.4, z);
  }
  ridge(sets.nightsky, 280, 40, '#20243a', 3);

  const moving = new Set<THREE.Object3D>([...world.flags.map((f) => f.mesh), ...world.curtains.map((c) => c.mesh), world.wetPatch]);
  for (const g of [world.bedClock.group, world.classClock.group, world.deskBook.group, world.growTree]) {
    g.traverse((o) => moving.add(o));
  }
  for (const set of Object.values(sets)) mergeStatic(set, moving);

  return world;
}

/** A natural tree: trunk, forking limbs and clusters of individual leaves. Height 1. */
function makeTree(assets: Assets, wind: World, seed: number, hue: string, lite = false): Part[] {
  const r = rng(seed);
  const wood: THREE.BufferGeometry[] = [];
  const limb = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) => {
    const len = a.distanceTo(b);
    const g = new THREE.CylinderGeometry(r1, r0, len, 7, 1).translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()));
    g.translate(a.x, a.y, a.z);
    wood.push(g.toNonIndexed());
  };
  const fork = new THREE.Vector3(0, 0.38, 0);
  limb(new THREE.Vector3(), fork, 0.042, 0.028);
  const clusters = [new THREE.Vector3(0, 0.82, 0)];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + r() * 0.5;
    const tip = new THREE.Vector3(Math.cos(a) * (0.18 + r() * 0.12), 0.55 + r() * 0.25, Math.sin(a) * (0.18 + r() * 0.12));
    limb(fork, tip, 0.022, 0.007);
    clusters.push(tip);
  }
  limb(fork, clusters[0], 0.026, 0.008);
  // each card is a small spray of five pointed leaves
  const spray: number[] = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.3;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const pt = (u: number, v: number) => spray.push(u * c - v * s, u * s + v * c, Math.sin(k * 3) * 0.2 * u);
    pt(0, 0); pt(0.55, -0.24); pt(1, 0);
    pt(0, 0); pt(1, 0); pt(0.55, 0.24);
  }
  const card = new THREE.BufferGeometry();
  card.setAttribute('position', new THREE.Float32BufferAttribute(spray, 3));
  card.computeVertexNormals();
  const leaves: THREE.BufferGeometry[] = [];
  const base = new THREE.Color(hue);
  const d = new THREE.Object3D();
  for (const c of clusters)
    for (let i = 0; i < (lite ? 6 : 25); i++) {
      const dir = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
      d.position.copy(c).addScaledVector(dir, 0.08 + r() * 0.09);
      d.position.y = Math.min(d.position.y, 0.98);
      d.lookAt(d.position.clone().add(dir).add(new THREE.Vector3(0, 0.9, 0)));
      d.rotateZ(r() * 6);
      d.scale.setScalar((0.058 + r() * 0.028) * (lite ? 2.3 : 1.17));
      d.updateMatrix();
      const g = card.clone().applyMatrix4(d.matrix);
      // normals point out of the crown for soft, volumetric shading
      const nrm = dir.clone().add(new THREE.Vector3(0, 0.6, 0)).normalize();
      const col = base.clone().offsetHSL((r() - 0.5) * 0.04, 0, (r() - 0.5) * 0.1 + (d.position.y - 0.7) * 0.2);
      const n = g.attributes.position.count;
      const nn = new Float32Array(n * 3);
      const cc = new Float32Array(n * 3);
      for (let v = 0; v < n; v++) {
        nn.set([nrm.x, nrm.y, nrm.z], v * 3);
        cc.set([col.r, col.g, col.b], v * 3);
      }
      g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
      g.setAttribute('color', new THREE.BufferAttribute(cc, 3));
      leaves.push(g);
    }
  const leafMat = std({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide, emissive: hue, emissiveIntensity: 0.06 });
  // keep the authored normals on both faces, and let the breeze move the crown
  leafMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = wind.time;
    sh.uniforms.uWind = wind.wind;
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;');
    sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
         float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.4;
       #else
         float ph = 0.0;
       #endif
       float k = position.y * position.y * (0.006 + 0.014 * uWind);
       transformed.x += sin(uTime * 1.3 + ph) * k + sin(uTime * 4.0 + position.x * 40.0) * 0.003 * uWind;
       transformed.z += cos(uTime * 1.1 + ph) * k * 0.6;`,
    );
  };
  const trunkGeo = mergeGeometries(wood)!;
  boxUV(trunkGeo, new THREE.Vector3(1, 1, 1), 0.2);
  return [
    { name: 'trunk', geometry: trunkGeo, material: std({ color: '#8a674a', roughness: 1, map: assets.surf.wood.map }) },
    { name: 'leaves', geometry: mergeGeometries(leaves)!, material: leafMat },
  ];
}

/** Merges the static meshes of a set by material, to keep draw calls low. */
function mergeStatic(set: THREE.Group, skip: Set<THREE.Object3D>) {
  set.updateMatrixWorld(true);
  const inverse = set.matrixWorld.clone().invert();
  const groups = new Map<string, { list: THREE.Mesh[]; material: THREE.Material; cast: boolean }>();
  set.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || skip.has(m) || Array.isArray(m.material)) return;
    const material = m.material as THREE.Material;
    if (material.transparent) return;
    const key = `${material.uuid}|${m.castShadow}`;
    if (!groups.has(key)) groups.set(key, { list: [], material, cast: m.castShadow });
    groups.get(key)!.list.push(m);
  });
  for (const { list, material, cast } of groups.values()) {
    if (list.length < 2) continue;
    const geos = list.map((m) => {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, m.matrixWorld));
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.clearGroups();
      return g;
    });
    const merged = mergeGeometries(geos);
    if (!merged) continue;
    for (const m of list) m.removeFromParent();
    set.add(mesh(merged, material, cast));
  }
}

// ---------------------------------------------------------------------------
// Sunflowers: two layers of curved petals, a seed disc, stem and broad leaves.
// ---------------------------------------------------------------------------
function buildSunflowers(world: World, assets: Assets, tex: Textures, q: QualityPreset) {
  const sf = world.sets.sunfield;
  const r = rng(99);
  const petal = (len: number, angle: number, z: number) => {
    const g = new THREE.PlaneGeometry(1, 1, 2, 4);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getY(i) + 0.5;
      const x = p.getX(i) * 0.13 * Math.sin(Math.PI * Math.min(0.96, u * 0.9 + 0.08));
      p.setXYZ(i, x, 0.17 + u * len, z + u * u * 0.09 - Math.abs(p.getX(i)) * 0.04);
    }
    g.rotateZ(angle);
    g.computeVertexNormals();
    return g;
  };
  const petals: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 22; i++) petals.push(petal(0.25, (i / 22) * Math.PI * 2, 0.01));
  for (let i = 0; i < 22; i++) petals.push(petal(0.2, ((i + 0.5) / 22) * Math.PI * 2, 0.035));
  const petalGeo = mergeGeometries(petals)!;
  const seeds = canvasTexture(256, 256, (ctx, w) => {
    ctx.fillStyle = '#4a2a10';
    ctx.fillRect(0, 0, w, w);
    for (let i = 1; i < 520; i++) {
      const a = i * 2.39996;
      const d = Math.sqrt(i / 520) * w * 0.49;
      ctx.fillStyle = d < w * 0.16 ? '#7d8a2a' : d > w * 0.4 ? '#c08a1e' : i % 3 ? '#2b1707' : '#6b3f14';
      ctx.beginPath();
      ctx.arc(w / 2 + Math.cos(a) * d, w / 2 + Math.sin(a) * d, 4.4, 0, 7);
      ctx.fill();
    }
  });
  const disc = new THREE.SphereGeometry(0.19, 22, 8);
  const dp = disc.attributes.position;
  const uv = disc.attributes.uv;
  for (let i = 0; i < dp.count; i++) {
    dp.setZ(i, dp.getZ(i) * 0.3 + 0.02);
    uv.setXY(i, dp.getX(i) / 0.38 + 0.5, dp.getY(i) / 0.38 + 0.5);
  }
  disc.computeVertexNormals();
  const green = std({ color: '#4c7a29', roughness: 0.75, side: THREE.DoubleSide });
  const leaf = new THREE.Shape();
  leaf.moveTo(0, 0);
  leaf.bezierCurveTo(0.18, 0.2, 0.42, 0.12, 0.48, 0);
  leaf.bezierCurveTo(0.42, -0.14, 0.18, -0.2, 0, 0);

  // Lower rooted stem + broad leaves (up to y = 1.38, where the flexible upper neck begins!)
  const plant: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.024, 0.04, 1.4, 8).translate(0, 0.7, 0).toNonIndexed()];
  for (let i = 0; i < 6; i++) {
    const g = new THREE.ShapeGeometry(leaf, 8);
    g.rotateX(-1.05);
    g.rotateZ(-0.25);
    g.rotateY(i * 2.35);
    g.translate(0, 0.32 + i * 0.17, 0);
    plant.push(g.index ? g.toNonIndexed() : g);
  }
  const plantGeo = mergeGeometries(plant)!;

  // Articulated upper stem neck + star-shaped green calyx cup («کاسبرگ سبز پشت گل») that turns WITH the bloom!
  // Pivot is at (0, 0, 0) = top of lower stem (y = 1.38 * h); bloom center sits at (0, 0.22, 0.04)
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.02, 0),
    new THREE.Vector3(0, 0.11, 0.01),
    new THREE.Vector3(0, 0.21, 0.02),
  ]);
  const calyxParts: THREE.BufferGeometry[] = [
    new THREE.TubeGeometry(neckCurve, 7, 0.023, 7, false).toNonIndexed(),
    new THREE.ConeGeometry(0.16, 0.09, 14).rotateX(-Math.PI / 2).translate(0, 0.22, -0.015).toNonIndexed(),
  ];
  for (let s = 0; s < 14; s++) {
    const sa = (s / 14) * Math.PI * 2;
    const sepal = new THREE.ConeGeometry(0.032, 0.13, 4).translate(0, 0.19, 0).rotateZ(sa).rotateX(0.28).translate(0, 0.22, -0.01);
    calyxParts.push(sepal.toNonIndexed());
  }
  const calyxGeo = mergeGeometries(calyxParts)!;
  const headPetalGeo = petalGeo.clone().translate(0, 0.22, 0.035);
  const headDiscGeo = disc.clone().translate(0, 0.22, 0.035);

  const n = q.id === 'low' ? 380 : 750;
  const stems = new THREE.InstancedMesh(plantGeo, green, n);
  const necks = new THREE.InstancedMesh(calyxGeo, green, n);
  const petalsM = new THREE.InstancedMesh(headPetalGeo, std({ color: '#ffc414', roughness: 0.56, side: THREE.DoubleSide, emissive: '#593600', emissiveIntensity: 0.55 }), n);
  const discs = new THREE.InstancedMesh(headDiscGeo, std({ map: seeds, roughness: 0.88 }), n);
  const data: World['heads']['data'] = [];
  // Morning sun rises in the northeast (+X, -Z), so a 3/4 sunward camera sees the golden front petals turning smoothly into the light!
  const sunDir = new THREE.Vector3(0.58, 0.22, -0.78).normalize();
  const restDir = new THREE.Vector3(-0.22, -0.26, -0.94).normalize();
  const d = new THREE.Object3D();
  const cols = 30;
  for (let i = 0; i < n; i++) {
    let x = ((i % cols) - cols / 2) * 1.45 + (r() - 0.5) * 0.75;
    let z = 20 - Math.floor(i / cols) * 1.9 + (r() - 0.5) * 0.85;
    // Keep a natural camera clearing by relocating any lens-blocking plant cleanly to the back rows (zero flower overlap!)
    if (Math.hypot(x - 6.8, z + 9.4) < 3.2 || Math.hypot(x + 10.5, z - 10.5) < 2.8) {
      z = -31 - (i % 6) * 2.1;
    }
    const h = 0.84 + r() * 0.28;
    d.position.set(x, 0, z);
    d.rotation.set(0, r() * 6, 0);
    d.scale.set(1, h, 1);
    d.updateMatrix();
    stems.setMatrixAt(i, d.matrix);
    // Coherent, natural heliotropism: blooms start gently bowed & angled ~48° aside, then lift & turn smoothly toward the rising sun!
    const d0 = restDir.clone().add(new THREE.Vector3((r() - 0.5) * 0.16, (r() - 0.5) * 0.08, 0)).normalize();
    const d1 = sunDir.clone().add(new THREE.Vector3((r() - 0.5) * 0.1, (r() - 0.5) * 0.06, 0)).normalize();
    const lookQuat = (dir: THREE.Vector3) => {
      const m4 = new THREE.Matrix4().lookAt(dir, new THREE.Vector3(), UP);
      return new THREE.Quaternion().setFromRotationMatrix(m4);
    };
    data.push({ pos: new THREE.Vector3(x, 1.38 * h, z), q0: lookQuat(d0), q1: lookQuat(d1), s: 0.84 + r() * 0.28 });
  }
  for (const m of [stems, necks, petalsM, discs]) {
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    sf.add(m);
  }
  world.heads = { meshes: [petalsM, discs, necks], data };
  world.sunDisc = add(sf, new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.soft, color: new THREE.Color(5.2, 3.7, 2.0), depthWrite: false, fog: false, transparent: true })), 130, 22, -175);
  world.sunDisc.scale.setScalar(56);
  void assets;
}

const qa = new THREE.Quaternion();
const qb = new THREE.Quaternion();
const va = new THREE.Vector3();
const ma = new THREE.Matrix4();

/** Per-frame world animation: flags, curtains, sunflowers, water, sun. */
export interface WorldAnimState {
  wind: number;
  sunflowerP: number;
  waterOn: number;
  wetness: number;
  sunRise: number;
  clockHours: number; // wall clock hour (e.g. 22.0 -> 29.5 across night)
  bookOpen: number; // 0 closed .. 1 open
  pageTurn: number; // continuous page turns (fractional part 0..1 sweeps page)
  treeGrowth: number; // 0 sapling .. 1 full flourishing tree
}

export function updateWorld(w: World, t: number, dt: number, st: WorldAnimState) {
  const { wind, sunflowerP, waterOn, wetness, sunRise } = st;
  w.time.value = t;
  w.ground.visible = !w.sets.classroom.visible;
  w.wetPatch.visible = wetness > 0;
  w.wind.value = wind;
  // Animate analog wall clocks
  for (const clk of [w.bedClock, w.classClock]) {
    const mins = (st.clockHours % 1) * 60;
    clk.hour.rotation.z = -(st.clockHours / 12) * Math.PI * 2;
    clk.minute.rotation.z = -(mins / 60) * Math.PI * 2;
  }
  // Animate bedroom desk book (opening cover + gentle turning pages)
  const open = THREE.MathUtils.clamp(st.bookOpen, 0, 1);
  w.deskBook.rightCover.rotation.z = (1 - open) * Math.PI;
  const pageU = st.pageTurn % 1;
  w.deskBook.turnPage.visible = open > 0.9 && pageU > 0.02 && pageU < 0.98;
  w.deskBook.turnPage.rotation.z = THREE.MathUtils.smoothstep(pageU, 0, 1) * Math.PI;
  // Animate growing sunlit tree outside the window (Scene 13 metaphor)
  const gScale = 1.6 + THREE.MathUtils.clamp(st.treeGrowth, 0, 1) * 3.8;
  w.growTree.scale.set(gScale * 0.95, gScale, gScale * 0.95);
  for (const f of w.flags) {
    if (!f.mesh.parent?.visible) continue;
    const pos = f.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const x = f.base[i] / f.w;
      const wave = x * 8 - t * (4 + wind * 3) + f.phase + f.base[i + 1] * 1.5;
      arr[i + 2] = Math.sin(wave) * (0.06 + 0.1 * wind) * x * f.w;
      arr[i + 1] = f.base[i + 1] - x * x * 0.08 * f.w + Math.sin(wave * 0.6) * 0.03 * x;
    }
    pos.needsUpdate = true;
    f.mesh.geometry.computeVertexNormals();
  }
  for (const c of w.curtains) {
    const pos = c.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const hang = (1.36 - c.base[i + 1]) / 2.72;
      // Morning breeze blows INWARD (+Z) into the room so curtains never touch the window sill behind them!
      const billow = (0.55 + 0.45 * Math.sin(t * 1.65 + c.base[i + 1] * 1.9) + Math.sin(t * 2.8 + c.base[i] * 4) * 0.25) * 0.16 * wind;
      arr[i + 2] = c.base[i + 2] + Math.max(-0.01, billow) * hang * hang;
    }
    pos.needsUpdate = true;
    c.mesh.geometry.computeVertexNormals();
  }
  if (w.sets.sunfield.visible) {
    w.heads.data.forEach((h, i) => {
      // Gentle spatial wave across the field from sunward side outward
      const waveDelay = THREE.MathUtils.clamp((25 - h.pos.x) / 60, 0, 1) * 0.24 + ((i * 0.618) % 1) * 0.14;
      const k = THREE.MathUtils.smoothstep(sunflowerP * 1.38 - waveDelay, 0, 1);
      qa.slerpQuaternions(h.q0, h.q1, k);
      qb.setFromAxisAngle(UP, Math.sin(t * 0.85 + i * 0.7) * 0.035 * wind);
      ma.compose(h.pos, qa.multiply(qb), va.setScalar(h.s));
      for (const m of w.heads.meshes) m.setMatrixAt(i, ma);
    });
    for (const m of w.heads.meshes) m.instanceMatrix.needsUpdate = true;
    w.sunDisc.position.y = 14 + sunRise * 28;
  }
  w.water.visible = waterOn > 0;
  if (waterOn > 0) {
    const { pos, vel, life } = w.waterData;
    for (let i = 0; i < life.length; i++) {
      if (life[i] <= 0) {
        if (Math.random() > 0.05) continue;
        life[i] = 1;
        pos.set([12.2 + Math.random() * 0.06, 0.85, 31.3 + Math.random() * 0.06], i * 3);
        vel.set([-1.4 - Math.random() * 1.2, 0.6 + Math.random(), -0.5 + Math.random() * 0.5], i * 3);
      }
      vel[i * 3 + 1] -= 9.8 * dt;
      for (let k = 0; k < 3; k++) pos[i * 3 + k] += vel[i * 3 + k] * dt;
      if (pos[i * 3 + 1] < 0.02) {
        life[i] = 0;
        pos[i * 3 + 1] = -100;
      }
    }
    w.water.geometry.attributes.position.needsUpdate = true;
  }
  (w.wetPatch.material as THREE.MeshStandardMaterial).opacity = wetness * 0.55;
  w.wetPatch.scale.setScalar(0.3 + wetness);
}
