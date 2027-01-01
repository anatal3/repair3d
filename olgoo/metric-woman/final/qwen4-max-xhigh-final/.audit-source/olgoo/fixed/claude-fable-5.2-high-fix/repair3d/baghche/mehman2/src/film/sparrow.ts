import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from './assets';

// A house sparrow with painted plumage (chestnut cap, pale cheek, black bib,
// streaked back), feathered wings, forked tail and legs. The flock's motion is
// a pure function of time: perch, hop and chirp, take off, fly, land.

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

const ball = (r: number, sx: number, sy: number, sz: number, x: number, y: number, z: number) =>
  new THREE.SphereGeometry(r, 28, 20).scale(sx, sy, sz).translate(x, y, z);

function feather(len: number, width: number) {
  const s = new THREE.Shape();
  s.moveTo(0, width / 2);
  s.quadraticCurveTo(len * 0.8, width / 2, len, 0);
  s.quadraticCurveTo(len * 0.7, -width / 2, 0, -width / 2);
  return new THREE.ShapeGeometry(s, 8).rotateX(-Math.PI / 2);
}

function makeSparrow(mat: THREE.Material) {
  // model units: body length about 1, facing +z
  const root = new THREE.Group();
  const bird = new THREE.Group();
  root.add(bird);
  const streak = (v: THREE.Vector3) => (Math.sin(v.x * 38) + Math.sin(v.z * 17) > 0.75 ? '#3f2a1c' : '#8a6038');
  const bodyGeo = painted(ball(0.27, 0.95, 0.93, 1.38, 0, 0.36, 0), (v) =>
    v.y > 0.4 - v.z * 0.08 ? streak(v) : v.y > 0.32 ? '#a89078' : '#d9cdba');
  const body = new THREE.Mesh(bodyGeo, mat);
  body.rotation.x = -0.28;
  bird.add(body);

  const head = new THREE.Group();
  head.position.set(0, 0.62, 0.25);
  bird.add(head);
  const headGeo = painted(ball(0.19, 1, 0.96, 1.05, 0, 0, 0), (v) => {
    if (v.y > 0.1) return Math.abs(v.x) > 0.09 ? '#6e3d20' : '#77736d';
    if (v.z > 0.06 && v.y < -0.06 && Math.abs(v.x) < 0.11) return '#1d1714';
    if (Math.abs(v.x) > 0.1 && v.y < 0.03) return '#e6ddd0';
    return v.y > 0.02 ? '#6e3d20' : '#b9a791';
  });
  head.add(new THREE.Mesh(headGeo, mat));
  const upper = new THREE.Mesh(painted(new THREE.ConeGeometry(0.065, 0.17, 12).rotateX(Math.PI / 2).translate(0, 0, 0.255), () => '#4a3a30'), mat);
  const lower = new THREE.Mesh(painted(new THREE.ConeGeometry(0.045, 0.12, 10).rotateX(Math.PI / 2).translate(0, -0.04, 0.225), () => '#b08f62'), mat);
  head.add(upper, lower);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 10), new THREE.MeshStandardMaterial({ color: '#0b0807', roughness: 0.05, metalness: 0.3 }));
    eye.position.set(s * 0.14, 0.025, 0.11);
    head.add(eye);
  }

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

  const tailParts: THREE.BufferGeometry[] = [];
  for (let i = -3; i <= 3; i++) {
    const g = painted(feather(0.46 + Math.abs(i) * 0.015, 0.09), (v) => (v.x > 0.3 ? '#35261b' : '#6a4a30'));
    g.rotateY(Math.PI / 2 + i * 0.07);
    g.translate(0, -Math.abs(i) * 0.004, 0);
    tailParts.push(g);
  }
  const tailGeo = mergeGeometries(tailParts)!;
  tailGeo.computeVertexNormals();
  const tail = new THREE.Mesh(tailGeo, mat);
  tail.position.set(0, 0.34, -0.28);
  tail.rotation.x = 0.25;
  bird.add(tail);

  const legs = new THREE.Group();
  for (const s of [-1, 1]) {
    const parts = [new THREE.CylinderGeometry(0.014, 0.014, 0.18, 6).translate(s * 0.09, 0.09, 0.02)];
    for (const a of [-0.45, 0, 0.45, Math.PI]) parts.push(new THREE.CylinderGeometry(0.01, 0.007, 0.11, 5).translate(0, 0.055, 0).rotateX(Math.PI / 2).rotateY(a).translate(s * 0.09, 0.01, 0.02));
    legs.add(new THREE.Mesh(painted(mergeGeometries(parts)!, () => '#b07a62'), mat));
  }
  bird.add(legs);
  root.traverse((o) => (o.castShadow = true));
  return { root, bird, head, wings, tail, legs, beak: lower };
}

type Region = { c: [number, number, number]; r: number; n: number };

// perches along the branch outside the bedroom window
const BRANCH = [[500.9, 3.01, -10.28], [499.55, 3.055, -10.12], [500.25, 3.05, -10.2], [498.9, 3.09, -9.98]];

export class Flock {
  private birds: ReturnType<typeof makeSparrow>[] = [];
  private region: Region | null = null;

  constructor(parent: THREE.Object3D, count: number) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
    for (let i = 0; i < count; i++) {
      const b = makeSparrow(mat);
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
        if (flying) w.rotation.set(0, s * 0.15, s * flap);
        else w.rotation.set(0.12, s * 1.42, s * -0.28);
        w.scale.setScalar(flying ? 1.15 : 0.85);
      });
      b.legs.visible = !flying || u > 0.85;
      // head turns in quick small saccades, beak opens while chirping
      const step = Math.floor(t * 1.7 + i * 3);
      b.head.rotation.y = flying ? 0 : (rng(step + i * 50)() - 0.5) * 1.5;
      b.head.rotation.z = flying ? 0 : (rng(step + i * 90)() - 0.5) * 0.4;
      const chirp = !flying && Math.sin(t * 2.1 + i * 2) > 0.6;
      b.beak.rotation.x = chirp ? Math.abs(Math.sin(t * 22)) * 0.3 : 0;
      if (!flying && !window && Math.sin(t * 0.9 + i) > 0.93) b.root.position.y += Math.abs(Math.sin(t * 14)) * 0.08;
    });
  }
}
