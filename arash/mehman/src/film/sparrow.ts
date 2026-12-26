import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { rng } from './assets';

// Rigged, photo-textured house sparrow (Microsoft Rocketbox, MIT).
// Shared branch curves ensure perched birds always stand on real 3D wood,
// while wide city flocks fly continuously along banked aerial loops.

export type BirdRegion = {
  c: [number, number, number];
  r: number;
  n: number;
  mode?: 'window' | 'cityPerch' | 'soar';
};

// Shared branch control points (local to bedroom [500,0,0] and city [0,0,0])
export const WINDOW_LIMB_PTS: [number, number, number][] = [
  [2.3, 2.5, -10.7],
  [1.0, 2.95, -10.3],
  [-0.4, 3.0, -10.1],
  [-1.9, 3.15, -9.8],
];

// Sculpted morning plane-tree limbs in the city (base around [-54, 0, 49]) for Scene 6 (03:28)
export const CITY_TREE_TRUNK: [number, number, number][] = [
  [-54.0, 0.0, 49.0],
  [-54.05, 1.7, 48.95],
  [-53.95, 3.2, 48.9],
  [-54.1, 5.1, 48.85],
];

export const CITY_LIMB_PTS: { pts: [number, number, number][]; r: number }[] = [
  {
    r: 0.06,
    pts: [
      [-54.0, 2.95, 48.92],
      [-52.7, 3.45, 49.35],
      [-51.2, 3.68, 49.75],
      [-49.8, 3.86, 50.05],
    ],
  },
  {
    r: 0.055,
    pts: [
      [-54.0, 3.15, 48.9],
      [-55.2, 3.62, 49.45],
      [-56.6, 3.88, 49.85],
      [-57.9, 4.08, 50.1],
    ],
  },
  {
    r: 0.048,
    pts: [
      [-52.4, 3.5, 49.42],
      [-51.8, 4.02, 48.85],
      [-50.9, 4.35, 48.4],
    ],
  },
];

const WINDOW_CURVE = new THREE.CatmullRomCurve3(
  WINDOW_LIMB_PTS.map(([x, y, z]) => new THREE.Vector3(500 + x, y, z)),
);

const CITY_CURVES = CITY_LIMB_PTS.map((l) => ({
  r: l.r,
  curve: new THREE.CatmullRomCurve3(l.pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))),
}));

type Paint = (v: THREE.Vector3) => string;

function painted(g: THREE.BufferGeometry, paint: Paint) {
  const geo = g.index ? g.toNonIndexed() : g;
  const p = geo.attributes.position;
  const col = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    c.set(paint(v.fromBufferAttribute(p, i)));
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.deleteAttribute('uv');
  return geo;
}

function feather(len: number, width: number) {
  const s = new THREE.Shape();
  s.moveTo(0, width / 2);
  s.quadraticCurveTo(len * 0.8, width / 2, len, 0);
  s.quadraticCurveTo(len * 0.7, -width / 2, 0, -width / 2);
  return new THREE.ShapeGeometry(s, 8).rotateX(-Math.PI / 2);
}

function makeSparrow(mat: THREE.Material, gltf: GLTF) {
  const root = new THREE.Group();
  const bird = new THREE.Group();
  root.add(bird);
  const model = cloneSkinned(gltf.scene);
  model.scale.setScalar(0.062);
  model.position.set(0, -0.012, 0.02); // claws grip flush onto the bark surface
  model.traverse((o) => (o.frustumCulled = false));
  bird.add(model);
  const bone = (n: string) => {
    const b = model.getObjectByName(n)!;
    return { b, rest: b.quaternion.clone() };
  };
  const head = bone('sparrow_Head');
  const neck = bone('sparrow_Neck');
  const mouth = bone('sparrow_Mouth');
  const thighs = [bone('sparrow_L_Thigh'), bone('sparrow_R_Thigh')];

  const wings = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.2, 0.48, 0.04);
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) {
      const g = painted(feather(0.62 - i * 0.035, 0.11), (v) => (v.x > 0.4 - i * 0.02 ? '#3a281b' : i % 3 === 0 ? '#9a6a3e' : '#6e492c'));
      g.rotateY(i * 0.13);
      g.translate(0, -i * 0.003, -i * 0.025);
      parts.push(g);
    }
    const bar = painted(feather(0.24, 0.1), () => '#efe5d2');
    bar.translate(0, 0.008, -0.02);
    parts.push(bar);
    const g = mergeGeometries(parts)!;
    if (side < 0) g.scale(-1, 1, 1);
    g.computeVertexNormals();
    pivot.add(new THREE.Mesh(g, mat));
    bird.add(pivot);
    return pivot;
  });

  root.traverse((o) => (o.castShadow = true));
  return { root, bird, model, head, neck, mouth, thighs, wings };
}

const _inv = new THREE.Matrix4();
const _axis = new THREE.Vector3();
const _rot = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scl = new THREE.Vector3();
const _par = new THREE.Quaternion();

function bend(bird: THREE.Object3D, j: { b: THREE.Object3D; rest: THREE.Quaternion }, x: number, y: number, z: number, angle: number) {
  j.b.quaternion.copy(j.rest);
  _inv.copy(bird.matrixWorld).invert().multiply(j.b.parent!.matrixWorld).decompose(_pos, _par, _scl);
  _axis.set(x, y, z).applyQuaternion(_par.invert());
  j.b.quaternion.premultiply(_rot.setFromAxisAngle(_axis, angle));
}

function windowPerch(birdIdx: number, cycle: number) {
  const rr = rng(birdIdx * 977 + cycle * 131 + 5);
  const baseU = [0.23, 0.56, 0.40, 0.74][birdIdx % 4];
  const u = THREE.MathUtils.clamp(baseU + (rr() - 0.5) * 0.11, 0.14, 0.88);
  const p = WINDOW_CURVE.getPoint(u);
  p.y += 0.05; // top bark surface of r=0.055 branch
  return p;
}

function cityTreePerch(birdIdx: number, cycle: number) {
  const rr = rng(birdIdx * 613 + cycle * 197 + 11);
  const limbIdx = (birdIdx + cycle) % CITY_CURVES.length;
  const limb = CITY_CURVES[limbIdx];
  const slot = ((birdIdx * 0.27 + rr() * 0.35) % 0.68) + 0.18;
  const p = limb.curve.getPoint(THREE.MathUtils.clamp(slot, 0.18, 0.9));
  p.y += limb.r * 0.88; // top bark surface of the branch
  return p;
}

export class Flock {
  private birds: ReturnType<typeof makeSparrow>[] = [];
  private region: BirdRegion | null = null;

  constructor(parent: THREE.Object3D, count: number, gltf: GLTF) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
    for (let i = 0; i < count; i++) {
      const b = makeSparrow(mat, gltf);
      b.root.visible = false;
      parent.add(b.root);
      this.birds.push(b);
    }
  }

  setRegion(r: BirdRegion | null) {
    this.region = r;
  }

  update(t: number) {
    const reg = this.region;
    this.birds.forEach((b, i) => {
      b.root.visible = !!reg && i < reg.n;
      if (!reg || !b.root.visible) return;

      const mode = reg.mode ?? (reg.c[0] === 500 ? 'window' : 'soar');

      // Continuous aerial flight for open-sky city shots (never stopping in mid-air!)
      if (mode === 'soar') {
        const rr = rng(i * 311 + 17);
        const speed = 0.42 + rr() * 0.18;
        const ang = t * speed + i * 1.15;
        const rx = reg.r * (0.65 + rr() * 0.45);
        const rz = reg.r * (0.55 + rr() * 0.45);
        const x = reg.c[0] + Math.cos(ang) * rx + Math.sin(ang * 2.0 + i) * 1.8;
        const z = reg.c[2] + Math.sin(ang) * rz;
        const y = reg.c[1] + Math.sin(ang * 1.7 + i * 2.1) * (reg.r * 0.14);
        const dx = -Math.sin(ang) * rx * speed + Math.cos(ang * 2.0 + i) * 3.6 * speed;
        const dz = Math.cos(ang) * rz * speed;
        const dy = Math.cos(ang * 1.7 + i * 2.1) * (reg.r * 0.14) * 1.7 * speed;

        b.root.scale.setScalar(0.28);
        b.root.position.set(x, y, z);
        b.root.rotation.y = Math.atan2(dx, dz);
        b.bird.rotation.x = THREE.MathUtils.clamp(-dy * 0.12, -0.35, 0.25);
        b.bird.rotation.z = Math.sin(ang) * 0.24; // natural bank in turns

        // Sparrow bounding flight: rapid wingbeats alternating with brief glides
        const burst = Math.sin(t * 2.6 + i * 1.7) > -0.35 ? 1 : 0.2;
        const flap = Math.sin(t * 36 + i * 2.3) * burst;
        b.wings.forEach((w, k) => {
          const s = k ? 1 : -1;
          w.visible = true;
          w.rotation.set(0, s * 0.15, s * flap);
          w.scale.setScalar(1.05);
        });
        b.root.updateMatrixWorld(true);
        bend(b.bird, b.neck, 1, 0, 0, 0);
        bend(b.bird, b.head, 0, 1, 0, 0);
        bend(b.bird, b.mouth, 1, 0, 0, 0);
        for (const th of b.thighs) bend(b.bird, th, 1, 0, 0, 1.1);
        return;
      }

      // Perch-and-hop mode on real 3D tree branches ('window' or 'cityPerch')
      const isWindow = mode === 'window';
      const period = (isWindow ? 4.6 : 4.0) + (i % 5) * 0.85;
      const tt = t + i * 2.17;
      const cycle = Math.floor(tt / period);
      const into = tt - cycle * period;
      const flight = isWindow ? 1.35 : 1.55;
      const spot = (k: number) => (isWindow ? windowPerch(i, k) : cityTreePerch(i, k));

      const from = spot(cycle);
      const to = spot(cycle + 1);
      const u = Math.max(0, (into - (period - flight)) / flight);
      const size = isWindow ? 0.27 : 0.26;
      b.root.scale.setScalar(size);
      const e = u * u * (3 - 2 * u);
      const pos = from.clone().lerp(to, e);
      const lift = Math.sin(Math.PI * u) * Math.min(1.2, 0.18 + from.distanceTo(to) * 0.22);
      pos.y += lift;

      // Tiny lively hop on the branch while perched
      const hopPhase = Math.sin(t * 1.35 + i * 2.3);
      if (u === 0 && hopPhase > 0.94) {
        pos.y += Math.sin(((hopPhase - 0.94) / 0.06) * Math.PI) * 0.025;
      }
      b.root.position.copy(pos);

      const yawTo = (a: THREE.Vector3, c: THREE.Vector3) => Math.atan2(c.x - a.x, c.z - a.z);
      const flying = u > 0;
      const perchYaw = isWindow
        ? (i % 2 ? 0.65 : -0.55)
        : (i % 2 ? 0.45 : -0.4) + Math.sin(cycle + i) * 0.35;
      b.root.rotation.y = flying ? yawTo(from, to) : perchYaw;
      b.bird.rotation.z = 0;
      b.bird.rotation.x = flying ? -Math.cos(Math.PI * u) * 0.32 : Math.max(0, Math.sin(t * 1.3 + i * 4) - 0.85) * 2.2;

      const flap = Math.sin(t * 38 + i) * (u > 0.8 ? 0.7 : 1);
      b.wings.forEach((w, k) => {
        const s = k ? 1 : -1;
        w.visible = flying;
        const open = Math.min(1, u * 9, (1 - u) * 7);
        w.rotation.set(0, s * (0.15 + (1 - open) * 1.2), s * flap * open);
        w.scale.setScalar(0.5 + 0.65 * open);
      });

      const step = Math.floor(t * 1.7 + i * 3);
      const near = Math.min(1, (t * 1.7 + i * 3 - step) * 6);
      const gaze = (k: number) => (rng(k + i * 50)() - 0.5) * 1.35;
      b.root.updateMatrixWorld(true);
      const chirp = !flying && Math.sin(t * 2.1 + i * 2) > 0.42;
      bend(b.bird, b.neck, 1, 0, 0, chirp ? -0.22 + Math.sin(t * 24) * 0.05 : 0);
      bend(b.bird, b.head, 0, 1, 0, flying ? 0 : gaze(step - 1) + (gaze(step) - gaze(step - 1)) * near);
      bend(b.bird, b.mouth, 1, 0, 0, chirp ? Math.abs(Math.sin(t * 22)) * 0.35 : 0);
      for (const th of b.thighs) bend(b.bird, th, 1, 0, 0, flying ? Math.min(1, u * 6, (1 - u) * 5) * 1.1 : 0);
    });
  }
}
