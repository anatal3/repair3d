import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { rng } from './assets';

// Rigged, photo-textured house sparrow (Microsoft Rocketbox, MIT). Layered
// feather wings unfold for flight. The flock's motion is a pure function of
// time: perch, hop and chirp, take off, fly, land.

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
  // model units: body length about 1, facing +z
  const root = new THREE.Group();
  const bird = new THREE.Group();
  root.add(bird);
  const model = cloneSkinned(gltf.scene);
  model.scale.setScalar(0.062);
  model.position.z = 0.02;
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
    if (side < 0) {
      g.scale(-1, 1, 1);
    }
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

/** Turns a bone about an axis of the bird's own frame, starting from its rest pose. */
function bend(bird: THREE.Object3D, j: { b: THREE.Object3D; rest: THREE.Quaternion }, x: number, y: number, z: number, angle: number) {
  j.b.quaternion.copy(j.rest);
  _inv.copy(bird.matrixWorld).invert().multiply(j.b.parent!.matrixWorld).decompose(_pos, _par, _scl);
  _axis.set(x, y, z).applyQuaternion(_par.invert());
  j.b.quaternion.premultiply(_rot.setFromAxisAngle(_axis, angle));
}

type Region = { c: [number, number, number]; r: number; n: number };

// perches along the branch outside the bedroom window
const BRANCH = [[500.9, 3.01, -10.28], [499.55, 3.055, -10.12], [500.25, 3.05, -10.2], [498.9, 3.09, -9.98]];

export class Flock {
  private birds: ReturnType<typeof makeSparrow>[] = [];
  private region: Region | null = null;

  constructor(parent: THREE.Object3D, count: number, gltf: GLTF) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
    for (let i = 0; i < count; i++) {
      const b = makeSparrow(mat, gltf);
      b.root.visible = false;
      parent.add(b.root);
      this.birds.push(b);
    }
  }

  setRegion(r: Region | null) {
    this.region = r;
  }

  update(t: number) {
    const reg = this.region;
    this.birds.forEach((b, i) => {
      b.root.visible = !!reg && i < reg.n;
      if (!reg || !b.root.visible) return;
      const window = reg.c[0] === 500;
      const period = 4.5 + (i % 5) * 0.9;
      const tt = t + i * 2.17;
      const cycle = Math.floor(tt / period);
      const into = tt - cycle * period;
      const flight = 1.5;
      const spot = (k: number) => {
        const rr = rng(i * 977 + k * 131 + 5);
        if (window) {
          // small shuffles along the branch, each bird keeps its own stretch
          const p = BRANCH[i % BRANCH.length];
          return new THREE.Vector3(p[0] + (rr() - 0.5) * 0.3, p[1], p[2] - (p[0] - 500) * 0.01);
        }
        const a = rr() * Math.PI * 2;
        const d = Math.sqrt(rr()) * reg.r;
        return new THREE.Vector3(reg.c[0] + Math.cos(a) * d, reg.c[1] + (rr() - 0.5) * reg.r * 0.25, reg.c[2] + Math.sin(a) * d);
      };
      const from = spot(cycle);
      const to = spot(cycle + 1);
      const u = Math.max(0, (into - (period - flight)) / flight);
      const size = window ? 0.3 : 0.55;
      b.root.scale.setScalar(size);
      const e = u * u * (3 - 2 * u);
      const pos = from.clone().lerp(to, e);
      const lift = Math.sin(Math.PI * u) * Math.min(1.8, 0.25 + from.distanceTo(to) * 0.18);
      pos.y += lift;
      b.root.position.copy(pos);
      const yawTo = (a: THREE.Vector3, c: THREE.Vector3) => Math.atan2(c.x - a.x, c.z - a.z);
      const flying = u > 0;
      const perchYaw = window ? (i % 2 ? 0.7 : -0.6) : yawTo(spot(cycle - 1), from);
      b.root.rotation.y = flying ? yawTo(from, to) : perchYaw;
      b.bird.rotation.x = flying ? -Math.cos(Math.PI * u) * 0.35 : Math.max(0, Math.sin(t * 1.3 + i * 4) - 0.85) * 3;
      // wings: fast flapping in flight, folded along the body when perched
      const flap = Math.sin(t * 38 + i) * (u > 0.8 ? 0.7 : 1);
      b.wings.forEach((w, k) => {
        const s = k ? 1 : -1;
        w.visible = flying;
        const open = Math.min(1, u * 9, (1 - u) * 7);
        w.rotation.set(0, s * (0.15 + (1 - open) * 1.2), s * flap * open);
        w.scale.setScalar(0.5 + 0.65 * open);
      });
      // quick saccades of the head, a dipping beak and pulsing throat while chirping
      const step = Math.floor(t * 1.7 + i * 3);
      const near = Math.min(1, (t * 1.7 + i * 3 - step) * 6);
      const gaze = (k: number) => (rng(k + i * 50)() - 0.5) * 1.5;
      b.root.updateMatrixWorld(true);
      const chirp = !flying && Math.sin(t * 2.1 + i * 2) > 0.45;
      bend(b.bird, b.neck, 1, 0, 0, chirp ? -0.22 + Math.sin(t * 24) * 0.05 : 0);
      bend(b.bird, b.head, 0, 1, 0, flying ? 0 : gaze(step - 1) + (gaze(step) - gaze(step - 1)) * near);
      bend(b.bird, b.mouth, 1, 0, 0, chirp ? Math.abs(Math.sin(t * 22)) * 0.35 : 0);
      for (const th of b.thighs) bend(b.bird, th, 1, 0, 0, flying ? Math.min(1, u * 6, (1 - u) * 5) * 1.1 : 0);
      if (!flying && !window && Math.sin(t * 0.9 + i) > 0.93) b.root.position.y += Math.abs(Math.sin(t * 14)) * 0.08;
    });
  }
}
