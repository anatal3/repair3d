import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Actor, ActorSpec } from '../actor';
import { horseClip, models } from '../assets';
import { Scene, cue } from '../data';
import { rng } from '../world/noise';
import { SkyName } from '../world/sky';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { makeSaddle, makeSpear } from '../weapons';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export interface View { p: THREE.Vector3; t: THREE.Vector3; fov: number; dof?: number; roll?: number }
export interface Look {
  sky: [SkyName, SkyName, number];
  sunAz: number;
  sunEl: number;
  sunColor: string;
  sun: number;
  fill: number;
  env: number;
  fog: number;
  tint: string;
  exposure: number;
  sat: number;
  warm: number;
  fogColor?: string;
}
export const LOOK: Look = { sky: ['day', 'day', 0], sunAz: 0.8, sunEl: 0.6, sunColor: '#fff1d6', sun: 2.6, fill: 0.5, env: 0.75, fog: 0.0032, tint: '#ffffff', exposure: 1, sat: 1.05, warm: 0.02 };
export const look = (o: Partial<Look>): Look => ({ ...LOOK, ...o });

export interface Ctx {
  scene: Scene;
  local: number;
  /** 0..1 through the scene */
  p: number;
  time: number;
  wind: THREE.Vector3;
}

export interface Stage {
  group: THREE.Group;
  /** height of the walkable surface */
  ground?: (x: number, z: number) => number;
  frame(ctx: Ctx): { view: View; look: Look };
}

/** local start time of a narration cue inside the current scene */
export const at = (ctx: Ctx, id: string) => cue(id).start - ctx.scene.start;

export const ease = (u: number) => {
  const x = THREE.MathUtils.clamp(u, 0, 1);
  return x * x * (3 - 2 * x);
};
export const soft = (u: number) => THREE.MathUtils.clamp(u, 0, 1) * 0.7 + ease(u) * 0.3;

export const groundOf = (g: THREE.Group) => g.children.find((c) => c.userData.ground)!.userData.ground as (x: number, z: number) => number;

/** Start, cruise and stop like a person: returns the distance covered and the current speed. */
export function travel(t: number, dist: number, speed: number, ramp = 0.8): { s: number; v: number; T: number } {
  const v = Math.min(speed, dist / ramp);
  const T = dist / v + ramp;
  const a = v / ramp;
  const x = THREE.MathUtils.clamp(t, 0, T);
  if (x < ramp) return { s: 0.5 * a * x * x, v: a * x, T };
  if (x > T - ramp) return { s: dist - 0.5 * a * (T - x) ** 2, v: a * (T - x), T };
  return { s: 0.5 * v * ramp + v * (x - ramp), v, T };
}

/** A walked path on the ground through a few points. */
export class Route {
  private curve: THREE.CatmullRomCurve3;
  readonly length: number;
  constructor(points: [number, number][]) {
    this.curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => V(x, 0, z)), false, 'centripetal');
    this.length = this.curve.getLength();
  }
  at(s: number): { x: number; z: number; yaw: number } {
    const u = THREE.MathUtils.clamp(s / this.length, 0, 1);
    const p = this.curve.getPointAt(u), t = this.curve.getTangentAt(Math.min(0.999, Math.max(0.001, u)));
    return { x: p.x, z: p.z, yaw: Math.atan2(t.x, t.z) };
  }
}
export const turnTo = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * THREE.MathUtils.clamp(k, 0, 1);

/** Walk a route, then turn to face a direction. Returns the seconds since arrival (negative while walking). */
export function stroll(m: Actor, r: Route, t: number, haste: number, face: number, ground: (x: number, z: number) => number, time: number, clip?: string): number {
  const { s, v, T } = travel(t, r.length, m.pace(clip) * haste);
  const p = r.at(s);
  const near = THREE.MathUtils.smoothstep(t, T - 0.9, T + 0.7);
  m.place(p.x, ground(p.x, p.z), p.z, turnTo(p.yaw, face, near));
  m.gait(s, v, time, clip);
  return t - T;
}

export function shots(ctx: Ctx, list: [number, (u: number) => View][]): View {
  let i = 0;
  while (i < list.length - 1 && ctx.local >= list[i + 1][0]) i++;
  const start = list[i][0];
  const end = i < list.length - 1 ? list[i + 1][0] : ctx.scene.duration;
  return list[i][1](soft((ctx.local - start) / Math.max(0.1, end - start)));
}

export const move = (p0: THREE.Vector3, p1: THREE.Vector3, t0: THREE.Vector3, t1: THREE.Vector3, fov0: number, fov1 = fov0) => (u: number): View => ({
  p: p0.clone().lerp(p1, u),
  t: t0.clone().lerp(t1, u),
  fov: THREE.MathUtils.lerp(fov0, fov1, u),
});

/** close-up of an actor's face, measured relative to where the face is looking */
export function portrait(actor: Actor, yaw: number, dist: number, rise = 0, fov = 30, drift = 0.18): (u: number) => View {
  return (u) => {
    const t = actor.faceWorld(V());
    const f = actor.headForward(V()).setY(0).normalize();
    f.applyAxisAngle(V(0, 1, 0), yaw + (u - 0.5) * drift);
    const p = t.clone().addScaledVector(f, dist * (1 - u * 0.1));
    p.y += rise;
    return { p, t, fov, dof: p.distanceTo(t) };
  };
}

/* ------------------------------------------------------------------------------------------------ casting */
const SKINS = ['#e6cbb4', '#d9b89b', '#f0d8c4', '#cfa98a', '#dfc0a2'];
const HAIR = ['#1d130d', '#2b1c12', '#140f0c', '#3a2616'];

export const arashSpec: ActorSpec = {
  outfit: 'ranger', cloth: '#2c5a7d', leather: '#7a4522', hair: 'hair_long', beard: true, hairColor: '#24150c', skin: '#e8cbb0',
  headgear: 'headband', headColor: '#a3261d', cloak: '#94241c', cloakLength: 1.08, scale: 1.05, quiver: true, bow: true, phase: 0.3,
  detail: 'hero', trim: '#d9a94e', sash: '#8c261d', robe: 'tunic', robeColor: '#2a5274',
};
export const afrasiabSpec: ActorSpec = {
  outfit: 'ranger', cloth: '#2f2a33', leather: '#3b2a22', hair: 'hair_long', beard: true, hairColor: '#100c0a', skin: '#d2ad91',
  headgear: 'crown', cloak: '#3c1d40', cloakLength: 1.15, scale: 1.08, pauldron: true, phase: 2.1,
  detail: 'hero', longBeard: true, trim: '#b8862f', sash: '#4a1d3a', robe: 'long', robeColor: '#33202f',
};
export function soldierSpec(side: 'iran' | 'turan', i: number): ActorSpec {
  const r = rng(i * 37 + (side === 'iran' ? 1 : 500));
  const iran = side === 'iran';
  return {
    outfit: 'ranger',
    cloth: (iran ? ['#8e2b21', '#7d2f24', '#93402a'] : ['#39444f', '#4a3f33', '#2f4038'])[i % 3],
    leather: iran ? '#7b4a26' : '#453328',
    hair: 'hair_parted', beard: r() > 0.35, hairColor: HAIR[i % 4], skin: SKINS[(i * 3) % 5],
    headgear: iran ? 'iranHelm' : 'turanHelm',
    scale: 0.96 + r() * 0.09, spear: true, shield: side, pauldron: i % 4 === 0, phase: r() * 9,
    trim: iran ? '#cf9f48' : '#8b8478', armor: iran ? '#b0844a' : '#6d7078',
  };
}
export function villagerSpec(kind: 'elder' | 'mother' | 'child' | 'girl' | 'youth' | 'man', i: number): ActorSpec {
  const r = rng(i * 91 + 7);
  const skin = SKINS[(i * 7) % 5];
  // Authentic Ancient Iranian (Achaemenid & Sasanian) silk gown + veil + sash harmonies
  const persianWomen: [cloth: string, veil: string, sash: string][] = [
    ['#234b7a', '#f0e2c0', '#942c34'], // Lapis Lazuli gown, Ivory-Gold silk veil, Pomegranate sash
    ['#8f2934', '#f3e7cf', '#244b78'], // Pomegranate Crimson gown, Champagne silk veil, Lapis sash
    ['#226b72', '#f1dfd0', '#b8822e'], // Nishapur Turquoise gown, Rose-Cream veil, Saffron sash
    ['#b57e2b', '#822835', '#275945'], // Saffron Gold gown, Burgundy silk veil, Emerald sash
    ['#5c3562', '#efe0be', '#912b34'], // Susa Amethyst gown, Warm Gold silk veil, Crimson sash
    ['#295e47', '#f0e4cc', '#9a3e2c'], // Cypress Emerald gown, Ivory silk veil, Terracotta sash
    ['#983d2d', '#e4ebe5', '#28456b'], // Royal Terracotta gown, Soft Pearl-Jade veil, Indigo sash
  ];
  const men = ['#a9784a', '#5f7a80', '#8a4a36', '#7b7a55', '#4d5d78', '#b09a72', '#6b4a63'];
  const caps = ['#93402f', '#2d5d63', '#c7b494', '#7a2f45', '#54476b', '#5f7040', '#2f5a86'];
  if (kind === 'mother') {
    const [cloth, veilColor, sash] = persianWomen[i % persianWomen.length];
    return {
      female: true, outfit: 'peasant', robe: 'dress', cloth, robeColor: cloth,
      headgear: 'veil', headColor: veilColor, cloakLength: 0.72 + r() * 0.16,
      sash, trim: '#e2b960', hair: i % 3 === 0 ? 'hair_buns' : 'hair_long',
      hairColor: HAIR[i % 4], skin, scale: 0.97 + r() * 0.06, phase: r() * 9,
    };
  }
  if (kind === 'girl') {
    const [cloth, , sash] = persianWomen[(i + 2) % persianWomen.length];
    return {
      female: true, outfit: 'peasant', robe: 'dress', cloth, robeColor: cloth,
      headgear: 'fillet', headColor: sash, sash, trim: '#e2b960',
      hair: 'hair_buns', hairColor: HAIR[i % 4], skin, scale: 0.67 + r() * 0.06, child: true, phase: r() * 9,
    };
  }
  if (kind === 'child') return { outfit: 'peasant', robe: 'tunic', cloth: men[(i + 1) % 7], hair: 'hair_parted', hairColor: HAIR[i % 4], skin, scale: 0.64 + r() * 0.1, child: true, phase: r() * 9 };
  if (kind === 'elder') return { outfit: 'peasant', robe: 'long', cloth: men[(i + 3) % 7], beard: true, longBeard: true, hair: 'hair_long', hairColor: '#d8d2c8', skin, headgear: 'turban', headColor: ['#e9dfc8', '#c7b08a', '#8f9aa0'][i % 3], staff: true, scale: 0.94 + r() * 0.04, phase: r() * 9 };
  return { outfit: 'peasant', robe: i % 3 === 0 ? 'long' : 'tunic', cloth: men[i % 7], beard: kind === 'man', hair: i % 3 === 0 ? 'hair_buzzed' : 'hair_parted', hairColor: HAIR[i % 4], skin, headgear: i % 2 ? 'cap' : 'none', headColor: caps[(i + 4) % 7], scale: 0.96 + r() * 0.08, phase: r() * 9 };
}

export const actor = (spec: ActorSpec, parent: THREE.Object3D) => new Actor(spec).addTo(parent);

/** Freeze static scenery transforms so Three.js skips redundant per-frame matrix recomputation */
export function freezeStatic(obj: THREE.Object3D): THREE.Object3D {
  obj.updateMatrixWorld(true);
  obj.traverse((o) => {
    o.updateMatrix();
    o.matrixAutoUpdate = false;
  });
  return obj;
}

/* ------------------------------------------------------------------------------------------------ distant ranks */
/** Bakes one posed soldier into static geometry and instances it: grounded soles at y=0, cheap depth for armies. */
export function bakedRank(side: 'iran' | 'turan', positions: [number, number, number, number][]): THREE.Group {
  const proto = new Actor({ ...soldierSpec(side, 1), detail: 'bake' });
  proto.ground = () => 0;
  proto.pose('polearm', 0.35);
  proto.root.position.set(0, 0, 0);
  proto.update(0, V(), 0);
  const group = new THREE.Group();
  const parts: { g: THREE.BufferGeometry; m: THREE.Material; base: THREE.Matrix4; baked?: boolean }[] = [];
  let minY = Infinity;
  proto.root.traverse((o) => {
    const sm = o as THREE.SkinnedMesh;
    if (!(o as THREE.Mesh).isMesh || /eye/i.test(sm.name) || sm.userData.strands) return;
    const src = sm.geometry;
    const g = new THREE.BufferGeometry();
    const n = src.attributes.position.count;
    const pos = new Float32Array(n * 3);
    const v = V();
    for (let i = 0; i < n; i++) {
      sm.getVertexPosition(i, v);
      v.applyMatrix4(sm.matrixWorld);
      if (v.y < minY) minY = v.y;
      pos.set([v.x, v.y, v.z], i * 3);
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    for (const name of ['uv', 'aBind']) if (src.attributes[name]) g.setAttribute(name, src.attributes[name]);
    const index = src.index ? Uint32Array.from(src.index.array as ArrayLike<number>) : Uint32Array.from({ length: n }, (_, i) => i);
    const target = Math.floor((index.length * 0.18) / 3) * 3;
    const [simple] = MeshoptSimplifier.simplify(index, pos, 3, target, 0.05);
    g.setIndex(new THREE.BufferAttribute(simple, 1));
    g.computeVertexNormals();
    parts.push({ g, m: sm.material as THREE.Material, base: new THREE.Matrix4(), baked: true });
  });
  const groundOffset = Number.isFinite(minY) ? -minY - 0.025 : -0.025;
  const shift = new THREE.Matrix4().makeTranslation(0, groundOffset, 0);
  for (const p of parts) p.base.premultiply(shift);
  for (const gear of proto.carried()) {
    gear.updateMatrixWorld(true);
    gear.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) parts.push({ g: m.geometry, m: m.material as THREE.Material, base: shift.clone().multiply(m.matrixWorld) });
    });
  }
  const spear = makeSpear();
  spear.position.set(-0.38, -0.02, 0.18);
  spear.rotation.z = 0.06;
  spear.updateMatrixWorld(true);
  spear.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) parts.push({ g: m.geometry, m: m.material as THREE.Material, base: m.matrixWorld.clone() });
  });
  const mx = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (const part of parts) {
    const im = new THREE.InstancedMesh(part.g, part.m, positions.length);
    positions.forEach(([x, y, z, ry], i) => {
      mx.compose(V(x, y, z), q.setFromAxisAngle(V(0, 1, 0), ry), V(1, 0.96 + (i % 5) * 0.02, 1)).multiply(part.base);
      im.setMatrixAt(i, mx);
    });
    im.computeBoundingSphere();
    im.matrixAutoUpdate = false;
    im.updateMatrix();
    group.add(im);
  }
  return group;
}

/* ------------------------------------------------------------------------------------------------ horses */
export class Horse {
  readonly root = new THREE.Group();
  private mixer: THREE.AnimationMixer;
  private current = '';
  constructor(coat: string, saddle: string, private phase: number) {
    const m = SkeletonUtils.clone(models.horse.scene) as THREE.Group;
    m.traverse((o) => {
      const sm = o as THREE.SkinnedMesh;
      if (!sm.isSkinnedMesh) return;
      sm.material = (sm.material as THREE.MeshStandardMaterial).clone();
      (sm.material as THREE.MeshStandardMaterial).color.set(coat);
      (sm.material as THREE.MeshStandardMaterial).roughness = 0.7;
      sm.castShadow = sm.receiveShadow = true;
      sm.frustumCulled = false;
    });
    m.updateMatrixWorld(true);
    const spine = m.getObjectByName('spine_3') ?? m.getObjectByName('spine_2');
    const hips = m.getObjectByName('hips')!;
    const front = m.getObjectByName('head')!;
    const hp = hips.getWorldPosition(V()), fp = front.getWorldPosition(V());
    const wrap = new THREE.Group();
    wrap.add(m);
    // normalise: horse ~2.0 m to the ears, facing +Z
    const height = fp.y * 1.12;
    wrap.scale.setScalar(2.05 / height);
    if (Math.abs(fp.x - hp.x) > Math.abs(fp.z - hp.z)) wrap.rotation.y = fp.x > hp.x ? -Math.PI / 2 : Math.PI / 2;
    else if (fp.z < hp.z) wrap.rotation.y = Math.PI;
    this.root.add(wrap);
    this.root.updateMatrixWorld(true);
    if (spine) {
      const s = makeSaddle(saddle);
      const sp = spine.getWorldPosition(V());
      const local = new THREE.Matrix4().copy(spine.matrixWorld).invert().multiply(new THREE.Matrix4().compose(V(0, sp.y - 0.1, sp.z - 0.05), new THREE.Quaternion(), V(1, 1, 1)));
      local.decompose(s.position, s.quaternion, s.scale);
      spine.add(s);
    }
    this.mixer = new THREE.AnimationMixer(m);
  }
  pose(clip: 'idle' | 'eat' | 'walk', t: number) {
    const c = horseClip(clip);
    if (this.current !== clip) {
      this.mixer.stopAllAction();
      this.mixer.clipAction(c).play();
      this.current = clip;
    }
    const a = this.mixer.clipAction(c);
    a.time = (t + this.phase) % c.duration;
    this.mixer.update(0);
  }
}
