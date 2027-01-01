import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { tex } from '../assets';
import { Strand, ribbons, rng, sprout } from './groom';
import { strandMaterial } from './shading';
import { brocade, chainmail, engraving, persianVeilSilk, stripedCloth, trimStrip } from './textiles';

export type Headgear = 'none' | 'headband' | 'iranHelm' | 'turanHelm' | 'crown' | 'turban' | 'cap' | 'veil' | 'fillet';
/** radius of the head at angle θ (0 = face) and height y above the brow origin */
export type Radius = (theta: number, y: number) => number;

const V = THREE.Vector3;
const PI = Math.PI;

/* ------------------------------------------------------------------------------------------ materials */
const materials = new Map<string, THREE.Material>();
function mat<T extends THREE.Material>(key: string, make: () => T): T {
  let m = materials.get(key) as T | undefined;
  if (!m) materials.set(key, (m = make()));
  return m;
}
const metal = (base: string, dark: string, roughness = 0.34) =>
  mat(`metal:${base}:${roughness}`, () => {
    const map = engraving(base, dark);
    return new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 2.2, metalness: 0.88, roughness, side: THREE.DoubleSide, envMapIntensity: 1.5 });
  });
const plain = (color: string, roughness: number, metalness = 0) =>
  mat(`plain:${color}:${roughness}:${metalness}`, () => new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: metalness > 0.5 ? 1.4 : 0.6 }));
const fabric = (key: string, map: () => THREE.Texture, color = '#ffffff') =>
  mat(`fabric:${key}:${color}`, () => new THREE.MeshStandardMaterial({ map: map(), color, roughness: 0.92, normalMap: tex.linen_n, normalScale: new THREE.Vector2(0.8, 0.8), side: THREE.DoubleSide }));
const gold = () => metal('#e2b65c', '#80571a', 0.28);
const pearl = () => mat('pearl', () => new THREE.MeshPhysicalMaterial({ color: '#f3ead8', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.1 }));
const gem = (color: string) => mat('gem:' + color, () => new THREE.MeshPhysicalMaterial({ color, roughness: 0.08, clearcoat: 1, metalness: 0.2, envMapIntensity: 2 }));

/* ------------------------------------------------------------------------------------------ geometry */
function mesh(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, shadow = true): THREE.Mesh {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = shadow;
  o.receiveShadow = true;
  return o;
}

/** a surface wound around the head: (angle, v) -> (radius, height) */
export function wound(cols: number, rows: number, a0: number, a1: number, f: (th: number, v: number) => [number, number], uRep = 1, vRep = 1): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    for (let i = 0; i <= cols; i++) {
      const th = a0 + ((a1 - a0) * i) / cols;
      const [r, y] = f(th, v);
      pos.push(Math.sin(th) * r, y, Math.cos(th) * r);
      uv.push((i / cols) * uRep, v * vRep);
    }
  }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i, b = a + cols + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (Math.abs(a1 - a0 - PI * 2) < 1e-3) {
    // close the seam
    const n = g.attributes.normal as THREE.BufferAttribute;
    const a = new V(), b = new V();
    for (let j = 0; j <= rows; j++) {
      const i = j * (cols + 1), k = i + cols;
      a.fromBufferAttribute(n, i).add(b.fromBufferAttribute(n, k)).normalize();
      n.setXYZ(i, a.x, a.y, a.z);
      n.setXYZ(k, a.x, a.y, a.z);
    }
  }
  return g;
}

/** a band that hugs the skull, with rounded edges */
const band = (R: Radius, y0: number, h: number, off: number, bulge: number, uRep = 1) =>
  wound(80, 8, -PI, PI, (th, v) => {
    const y = y0 + h * v;
    const edge = v === 0 || v === 1 ? -0.004 : 0;
    return [R(th, y) + off + bulge * Math.sin(PI * v) + edge, y];
  }, uRep);

/** a helmet or cap bowl following the head at its rim and closing smoothly on top */
function dome(R: Radius, y0: number, height: number, off: number, shape: [number, number][], uRep = 1) {
  const curve = new THREE.SplineCurve(shape.map(([r, y]) => new THREE.Vector2(r, y)));
  const round = (R(0, y0) + R(PI / 2, y0) + R(PI, y0) + R(-PI / 2, y0)) / 4 + off;
  return wound(80, 30, -PI, PI, (th, v) => {
    const p = curve.getPoint(v);
    const r = THREE.MathUtils.lerp(R(th, y0) + off, round, Math.min(1, p.y * 1.6));
    return [Math.max(0.0004, r * p.x), y0 + height * p.y];
  }, uRep);
}

/** many small spheres along a ring (rivets, pearls) */
function beads(R: Radius, y: number, off: number, count: number, radius: number, m: THREE.Material, a0 = -PI, a1 = PI) {
  const src = new THREE.SphereGeometry(radius, 8, 6);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const th = a0 + ((a1 - a0) * (i + 0.5)) / count;
    const r = R(th, y) + off;
    parts.push(src.clone().translate(Math.sin(th) * r, y, Math.cos(th) * r));
  }
  const g = mergeGeometries(parts);
  src.dispose();
  return mesh(g, m, 0, 0, 0, false);
}

/** a hanging cloth tail with pleats; origin = the knot */
function tail(length: number, w0: number, w1: number, m: THREE.Material, seed: number) {
  const g = new THREE.PlaneGeometry(1, 1, 8, 26);
  const p = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, t = 0.5 - p.getY(i);
    const w = w0 + (w1 - w0) * t;
    p.setXYZ(i, (u - 0.5) * w + Math.sin(t * 5 + seed) * 0.008 * t, -t * length, -Math.sin(t * PI * 0.8) * 0.035 + Math.sin(u * PI * 3 + t * 4 + seed) * w * 0.16);
    uv.setXY(i, t * 2, u);
  }
  g.computeVertexNormals();
  const o = mesh(g, m);
  o.name = 'ribbon';
  return o;
}

/** static tuft of horsehair or feathers */
function tuft(root: THREE.Vector3, count: number, color: string, width: number, path: (k: number, r: () => number) => THREE.Vector3[], seed = 5) {
  const r = rng(seed);
  const strands: Strand[] = [];
  for (let i = 0; i < count; i++) {
    const pts = path(i / count, r).map((p) => p.add(root));
    strands.push({ pts, normal: new V((r() - 0.5) * 2, 0.6, (r() - 0.5) * 2).normalize(), rnd: r(), joints: [0, 0, 0, 0], weights: [1, 0, 0, 0] });
  }
  const o = new THREE.Mesh(ribbons(strands, new THREE.Matrix4(), false), strandMaterial(color, width, 'static'));
  o.userData.strands = true;
  return o;
}

/** fur: short strands sprouting from a band */
function fur(base: THREE.BufferGeometry, color: string, count: number, length: number, seed: number) {
  const strands = sprout(base, new THREE.Matrix4(), { count, length, jitter: 0.5, segs: 3, lift: 0.85, droop: 0.6, wave: 0.003, flow: (p) => new V(p.x * 2, -0.35, p.z * 2) }, seed);
  const o = new THREE.Mesh(ribbons(strands, new THREE.Matrix4(), false), strandMaterial(color, 0.0014, 'static'));
  o.userData.strands = true;
  o.receiveShadow = true;
  return o;
}

/* ------------------------------------------------------------------------------------------ designs */
function iranHelm(R: Radius): THREE.Group {
  const g = new THREE.Group();
  const bronze = metal('#c29350', '#5d3c14');
  const shape: [number, number][] = [[1, 0], [1.012, 0.16], [0.975, 0.36], [0.87, 0.56], [0.67, 0.74], [0.42, 0.88], [0.2, 0.955], [0.08, 1.0], [0.0, 1.025]];
  const bowl = dome(R, 0.006, 0.128, 0.009, shape, 4);
  g.add(mesh(bowl, bronze));
  // four gilded ribs, the joints of a spangenhelm
  const p = bowl.attributes.position;
  for (const col of [0, 20, 40, 60]) {
    const pts: THREE.Vector3[] = [];
    for (let j = 0; j <= 27; j += 3) {
      const v = new V().fromBufferAttribute(p, j * 81 + col);
      pts.push(v.add(new V(v.x, 0, v.z).normalize().multiplyScalar(0.0018)));
    }
    g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0036, 6), gold()));
  }
  g.add(mesh(band(R, -0.006, 0.03, 0.012, 0.002, 4), gold()));
  g.add(beads(R, -0.002, 0.0135, 30, 0.0032, gold()));
  g.add(beads(R, 0.021, 0.0135, 30, 0.0026, gold()));
  const front = R(0, 0.012) + 0.015;
  g.add(mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.005, 8).rotateX(PI / 2), gold(), 0, 0.011, front));
  g.add(mesh(new THREE.SphereGeometry(0.0085, 12, 8).scale(1, 1.25, 0.55), gem('#1c8f8a'), 0, 0.011, front + 0.003));
  // mail aventail over the neck and the ears
  const mail = mat('mail', () => new THREE.MeshStandardMaterial({ map: chainmail(), alphaTest: 0.45, metalness: 0.75, roughness: 0.4, side: THREE.DoubleSide, envMapIntensity: 1.4 }));
  const hang = (th: number, v: number): [number, number] => {
    const y = 0.002 - v * (0.105 + 0.028 * Math.sin(th / 2) ** 2);
    return [R(th, Math.max(y, -0.035)) + 0.01 + 0.03 * v * v + 0.005 * Math.sin(th * 17) * v, y];
  };
  g.add(mesh(wound(64, 14, PI * 0.4, PI * 1.6, hang, 5, 2), mail));
  const hem: THREE.Vector3[] = [];
  for (let i = 0; i <= 48; i++) {
    const th = PI * 0.4 + (PI * 1.2 * i) / 48;
    const [r, y] = hang(th, 1);
    hem.push(new V(Math.sin(th) * r, y, Math.cos(th) * r));
  }
  g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hem), 90, 0.0035, 6), gold()));
  const top = 0.006 + 0.128 * 1.02;
  const knob = new THREE.LatheGeometry([[0.014, 0], [0.006, 0.01], [0.012, 0.022], [0.005, 0.032], [0.0025, 0.046], [0, 0.05]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
  g.add(mesh(knob, gold(), 0, top - 0.004, 0));
  g.add(tuft(new V(0, top + 0.04, 0), 170, '#b3261d', 0.0022, (_, r) => {
    const x = (r() - 0.5) * 0.04, z = (r() - 0.5) * 0.02;
    return [new V(0, 0, 0), new V(x * 0.5, 0.028 + r() * 0.012, -0.018 + z), new V(x, 0.016 + r() * 0.01, -0.058 + z), new V(x * 1.5, -0.03 - r() * 0.035, -0.092 + z)];
  }));
  return g;
}

function turanHelm(R: Radius): THREE.Group {
  const g = new THREE.Group();
  const iron = metal('#7d8188', '#2c2f36', 0.42);
  const leather = fabric('turan-leather', () => stripedCloth('#4c3020', '#8c6a3c'));
  g.add(mesh(dome(R, 0.012, 0.142, 0.008, [[1, 0], [0.99, 0.18], [0.89, 0.42], [0.67, 0.65], [0.42, 0.82], [0.19, 0.93], [0.06, 1.02], [0.0, 1.12]], 3), iron));
  g.add(mesh(band(R, 0.016, 0.022, 0.0105, 0.001, 3), leather));
  g.add(beads(R, 0.027, 0.012, 18, 0.0038, iron));
  g.add(mesh(wound(56, 10, PI * 0.42, PI * 1.58, (th, v) => {
    const y = 0.004 - v * (0.082 + 0.05 * Math.sin(th) ** 2);
    return [R(th, Math.max(y, -0.035)) + 0.009 + 0.016 * v + 0.003 * Math.sin(th * 13) * v, y];
  }, 4, 1), leather));
  const rim = band(R, -0.012, 0.03, 0.008, 0.011);
  g.add(mesh(rim, plain('#2a1c11', 1)));
  g.add(fur(rim, '#6a4c30', 1300, 0.017, 11));
  g.add(tuft(new V(0, 0.168, 0), 90, '#14100d', 0.0022, (_, r) => {
    const x = (r() - 0.5) * 0.035;
    return [new V(0, 0, 0), new V(x * 0.4, 0.04, -0.008), new V(x, 0.055 + r() * 0.015, -0.045 - r() * 0.01), new V(x * 1.4, 0.03 + r() * 0.02, -0.09)];
  }, 9));
  return g;
}

/** Sasanian crown: crenellated diadem, pearls, crescent and the silk-bound globe */
function crown(R: Radius): THREE.Group {
  const g = new THREE.Group();
  const silk = fabric('crown-silk', () => brocade('#7a1f1c'));
  g.add(mesh(dome(R, 0.012, 0.086, 0.007, [[1, 0], [1.012, 0.3], [0.92, 0.66], [0.66, 0.9], [0.32, 1.0], [0, 1.02]], 3), silk));
  g.add(mesh(band(R, -0.006, 0.034, 0.011, 0.002, 4), gold()));
  g.add(beads(R, -0.006, 0.012, 46, 0.0043, pearl()));
  g.add(beads(R, 0.029, 0.012, 46, 0.0034, pearl()));
  const step = new THREE.Shape(
    [[-0.022, 0], [0.022, 0], [0.022, 0.012], [0.014, 0.012], [0.014, 0.024], [0.007, 0.024], [0.007, 0.036], [-0.007, 0.036], [-0.007, 0.024], [-0.014, 0.024], [-0.014, 0.012], [-0.022, 0.012]].map(([x, y]) => new THREE.Vector2(x, y)),
  );
  const merlon = new THREE.ExtrudeGeometry(step, { depth: 0.003, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 2 });
  for (const th of [-2.55, -1.65, -0.82, 0.82, 1.65, 2.55, PI]) {
    const r = R(th, 0.03) + 0.009;
    const o = mesh(merlon, gold(), Math.sin(th) * r, 0.026, Math.cos(th) * r);
    o.rotation.y = th;
    g.add(o);
  }
  const front = R(0, 0.02) + 0.013;
  g.add(mesh(new THREE.TorusGeometry(0.014, 0.004, 8, 28), gold(), 0, 0.016, front));
  g.add(mesh(new THREE.SphereGeometry(0.011, 14, 10).scale(1, 1, 0.6), gem('#a3121c'), 0, 0.016, front + 0.002));
  const crescent = new THREE.TorusGeometry(0.034, 0.0062, 10, 36, PI * 1.12).rotateZ(PI * 0.94);
  g.add(mesh(crescent, gold(), 0, 0.078, R(0, 0.06) * 0.9));
  g.add(mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.03, 16), gold(), 0, 0.105, 0));
  const globe = new THREE.SphereGeometry(0.046, 48, 36);
  const p = globe.attributes.position as THREE.BufferAttribute;
  const v = new V();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const a = Math.atan2(v.z, v.x);
    v.multiplyScalar(1 + 0.055 * Math.abs(Math.sin(a * 9 + v.y * 60)) * (1 - Math.abs(v.y) / 0.047));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  globe.computeVertexNormals();
  g.add(mesh(globe, silk, 0, 0.158, 0));
  g.add(mesh(new THREE.TorusGeometry(0.02, 0.004, 8, 24).rotateX(PI / 2), gold(), 0, 0.116, 0));
  const ribbon = fabric('crown-ribbon', () => trimStrip('#8e2420'));
  for (const s of [-1, 1]) {
    const t = tail(0.3, 0.022, 0.05, ribbon, s * 2);
    t.position.set(s * 0.016, 0.008, -R(PI, 0.008) - 0.014);
    t.rotation.z = s * 0.2;
    g.add(t);
  }
  return g;
}

/** one wrapped length of turban cloth, wrinkled and tilted */
function wrap(R: Radius, y0: number, pitch: number, roll: number, off: number, seed: number): THREE.BufferGeometry {
  const cols = 72, ring = 10;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= cols; j++) {
    const th = -PI + (j / cols) * PI * 2;
    const y = y0 + pitch * Math.cos(th) + roll * Math.sin(th);
    const r0 = R(th, y) + off;
    for (let k = 0; k <= ring; k++) {
      const a = (k / ring) * PI * 2 + th * 0.5;
      const wr = 1 + 0.2 * Math.sin(th * 11 + seed * 2.1 + Math.cos(a) * 2) * Math.sin(th * 4 + seed);
      const r = r0 + Math.cos(a) * 0.0078 * wr;
      pos.push(Math.sin(th) * r, y + Math.sin(a) * 0.0118 * wr, Math.cos(th) * r);
      uv.push((j / cols) * 3, k / ring);
    }
  }
  for (let j = 0; j < cols; j++)
    for (let k = 0; k < ring; k++) {
      const a = j * (ring + 1) + k, b = a + ring + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const darker = (c: string, k = 0.6) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();

function turban(R: Radius, color: string): THREE.Group {
  const g = new THREE.Group();
  const cloth = fabric('turban:' + color, () => stripedCloth(color, darker(color)));
  const cloth2 = fabric('turban2:' + color, () => stripedCloth(darker(color, 0.86), darker(color, 0.5)));
  g.add(mesh(dome(R, 0.008, 0.095, 0.008, [[1, 0], [1.01, 0.35], [0.9, 0.7], [0.6, 0.93], [0, 1.02]], 3), cloth2));
  const rows: [number, number, number, number][] = [
    [0.006, -0.008, 0.004, 0.01], [0.015, 0.014, -0.006, 0.013], [0.028, -0.016, -0.004, 0.0125], [0.041, 0.012, 0.01, 0.0105], [0.054, -0.01, -0.008, 0.006], [0.066, 0.008, 0.004, -0.001], [0.078, -0.004, 0.002, -0.012],
  ];
  rows.forEach(([y, pitch, roll, off], i) => g.add(mesh(wrap(R, y, pitch, roll, off, i), i % 2 ? cloth2 : cloth)));
  const t = tail(0.24, 0.05, 0.085, cloth, 3);
  t.position.set(0.01, 0.02, -R(PI, 0.02) - 0.02);
  g.add(t);
  return g;
}

function cap(R: Radius, color: string): THREE.Group {
  const g = new THREE.Group();
  const felt = fabric('felt:' + color, () => stripedCloth(color, color));
  const bowl = dome(R, 0.008, 0.096, 0.007, [[1, 0], [1.025, 0.22], [0.98, 0.55], [0.78, 0.83], [0.43, 0.98], [0, 1.02]], 2);
  g.add(mesh(bowl, felt));
  g.add(mesh(band(R, -0.006, 0.018, 0.008, 0.006, 2), felt));
  g.add(mesh(band(R, 0.012, 0.018, 0.0096, 0.0012, 3), fabric('capstrip:' + color, () => trimStrip(darker(color, 0.55)))));
  return g;
}

function headband(R: Radius, color: string): THREE.Group {
  const g = new THREE.Group();
  const woven = fabric('headband:' + color, () => trimStrip(color));
  g.add(mesh(band(R, -0.002, 0.023, 0.0045, 0.0028, 3), woven));
  const back = R(PI, 0.01) + 0.01;
  g.add(mesh(new THREE.TorusKnotGeometry(0.0085, 0.0052, 48, 8, 2, 3), woven, 0, 0.009, -back));
  for (const s of [-1, 1]) {
    const t = tail(0.24, 0.018, 0.036, woven, s * 1.7);
    t.position.set(s * 0.008, 0.008, -back - 0.004);
    t.rotation.set(0.3, 0, s * 0.2);
    g.add(t);
  }
  const front = R(0, 0.01) + 0.0085;
  g.add(mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 0.004, 8).rotateX(PI / 2), gold(), 0, 0.011, front));
  g.add(mesh(new THREE.TorusGeometry(0.0125, 0.0022, 6, 24), gold(), 0, 0.011, front + 0.002));
  g.add(mesh(new THREE.SphereGeometry(0.0068, 12, 8).scale(1, 1, 0.6), gem('#1a958d'), 0, 0.011, front + 0.003));
  g.add(beads(R, 0.0105, 0.0085, 3, 0.0034, gold(), -0.42, -0.2));
  g.add(beads(R, 0.0105, 0.0085, 3, 0.0034, gold(), 0.2, 0.42));
  return g;
}

const silkMat = (key: string, color: string) =>
  mat(`silk:${key}:${color}`, () =>
    new THREE.MeshPhysicalMaterial({
      map: persianVeilSilk(color),
      roughness: 0.72,
      normalMap: tex.linen_n,
      normalScale: new THREE.Vector2(0.55, 0.55),
      sheen: 0.75,
      sheenColor: new THREE.Color(color).lerp(new THREE.Color('#fff4d6'), 0.55),
      sheenRoughness: 0.45,
      side: THREE.DoubleSide,
      envMapIntensity: 0.5,
    }),
  );

/**
 * Ancient Iranian (Achaemenid / Sasanian) noblewoman's diadem & soft-fitted silk crown drape.
 * Hugs the skull closely (zero floating gap) and seamlessly anchors the physically simulated flowing SilkVeil!
 */
function veil(R: Radius, color: string): THREE.Group {
  const g = new THREE.Group();
  const silk = silkMat('crown-cap', color);
  const goldMat = gold();
  const pearlMat = pearl();

  // 1. Sculpted Achaemenid golden diadem / sarband (سربند و نیم‌تاج زرین هخامنشی) hugging the brow & temples
  const diadem = wound(
    72,
    8,
    -PI,
    PI,
    (th, v) => {
      // rises gently into a graceful Persian arch over the forehead, tapers neatly at the nape
      const front = Math.pow(Math.max(0, Math.cos(th)), 1.6);
      const y0 = 0.004 + front * 0.008;
      const h = 0.015 + front * 0.013;
      const y = y0 + h * v;
      const edge = v === 0 || v === 1 ? -0.0022 : 0;
      return [R(th, y) + 0.005 + 0.002 * Math.sin(PI * v) + edge, y];
    },
    4,
  );
  g.add(mesh(diadem, goldMat));

  // 2. Sasanian pearl rows along top & bottom edges of the golden diadem
  g.add(beads(R, 0.009, 0.0072, 34, 0.0026, pearlMat, -PI * 0.65, PI * 0.65));
  g.add(beads(R, 0.025, 0.0072, 26, 0.0024, pearlMat, -PI * 0.45, PI * 0.45));

  // 3. Central Persepolis lotus rosette medallion + Persian turquoise / carnelian cabochon gem
  const frontR = R(0, 0.022) + 0.009;
  const gemColor = color.toLowerCase().startsWith('#2') ? '#b8252a' : '#1b948e';
  g.add(mesh(new THREE.CylinderGeometry(0.014, 0.015, 0.004, 12).rotateX(PI / 2), goldMat, 0, 0.022, frontR));
  g.add(mesh(new THREE.TorusGeometry(0.014, 0.0022, 6, 20), goldMat, 0, 0.022, frontR + 0.0018));
  g.add(mesh(new THREE.SphereGeometry(0.0078, 12, 10).scale(1, 1.15, 0.52), gem(gemColor), 0, 0.022, frontR + 0.0028));

  // Flanking delicate lotus finials along the golden diadem crest
  const petalShape = new THREE.Shape([
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.0055, 0.006),
    new THREE.Vector2(0.003, 0.014),
    new THREE.Vector2(0, 0.018),
    new THREE.Vector2(-0.003, 0.014),
    new THREE.Vector2(-0.0055, 0.006),
  ]);
  const petalGeo = new THREE.ExtrudeGeometry(petalShape, { depth: 0.0018, bevelEnabled: true, bevelSize: 0.0006, bevelThickness: 0.0006, bevelSegments: 1 });
  for (const th of [-0.48, -0.25, 0.25, 0.48]) {
    const ry = 0.026 + Math.cos(th) * 0.005;
    const r = R(th, ry) + 0.0062;
    const p = mesh(petalGeo, goldMat, Math.sin(th) * r, ry - 0.002, Math.cos(th) * r, false);
    p.rotation.y = th;
    p.rotation.x = -0.18;
    g.add(p);
  }

  // 4. Soft, skull-hugging Ancient Iranian silk crown drape (تاج‌پوش حریر نرمِ پشت سربند)
  // Sits cleanly behind the golden diadem over the upper/back crown with zero stiff gap;
  // the physically simulated SilkVeil attaches seamlessly along its back & side rim!
  const crownCurve = new THREE.SplineCurve([
    new THREE.Vector2(1.0, 0.0),
    new THREE.Vector2(0.97, 0.28),
    new THREE.Vector2(0.84, 0.62),
    new THREE.Vector2(0.56, 0.87),
    new THREE.Vector2(0.24, 0.98),
    new THREE.Vector2(0.0, 1.02),
  ]);
  const round = (R(PI * 0.5, 0.018) + R(PI, 0.018) + R(-PI * 0.5, 0.018)) / 3 + 0.0055;
  const softCap = wound(
    56,
    22,
    PI * 0.22,
    PI * 1.78,
    (th, v) => {
      const pt = crownCurve.getPoint(v);
      const yBase = 0.014 + Math.max(0, Math.cos(th)) * 0.008;
      const y = yBase + 0.088 * pt.y;
      const rHead = R(th, yBase) + 0.0055;
      const ripple = Math.sin(th * 9 + v * 4) * 0.0014 * (1 - v);
      const r = THREE.MathUtils.lerp(rHead, round, Math.min(1, pt.y * 1.45)) * pt.x + ripple;
      return [Math.max(0.0004, r), y];
    },
    1.2,
    0.7,
  );
  g.add(mesh(softCap, silk));

  // 5. Delicate Ancient Iranian golden lotus ear-pendants (گوشواره نیلوفری)
  for (const s of [-1, 1]) {
    const th = s * PI * 0.52;
    const earR = R(th, -0.024) + 0.005;
    const ex = Math.sin(th) * earR;
    const ez = Math.cos(th) * earR - 0.004;
    g.add(mesh(new THREE.TorusGeometry(0.0055, 0.0014, 6, 16), goldMat, ex, -0.028, ez, false));
    g.add(mesh(new THREE.SphereGeometry(0.0038, 8, 6).scale(0.85, 1.35, 0.85), pearlMat, ex, -0.037, ez, false));
  }

  return g;
}

/** Ancient Iranian girl's embroidered silk & gold floral fillet (سربند گل‌دوزی دخترانه ایران باستان) */
function fillet(R: Radius, color: string): THREE.Group {
  const g = new THREE.Group();
  const woven = fabric('fillet:' + color, () => trimStrip(color, '#e8c26a'));
  const goldMat = gold();
  const pearlMat = pearl();
  g.add(mesh(band(R, 0.004, 0.017, 0.004, 0.002, 3), woven));
  g.add(beads(R, 0.0125, 0.0068, 7, 0.0028, pearlMat, -0.65, 0.65));
  const frontR = R(0, 0.0125) + 0.0075;
  g.add(mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.003, 10).rotateX(PI / 2), goldMat, 0, 0.0125, frontR, false));
  g.add(mesh(new THREE.SphereGeometry(0.0045, 10, 8).scale(1, 1, 0.6), gem('#1c948f'), 0, 0.0125, frontR + 0.002, false));
  const back = R(PI, 0.01) + 0.009;
  for (const s of [-1, 1]) {
    const t = tail(0.18, 0.014, 0.026, woven, s * 2.3);
    t.position.set(s * 0.007, 0.008, -back - 0.003);
    t.rotation.set(0.28, 0, s * 0.22);
    g.add(t);
  }
  return g;
}

/** head gear built around origin = centre of the skull at brow height, fitted to the measured head */
export function makeHeadgear(kind: Headgear, color: string, R: Radius): THREE.Group {
  switch (kind) {
    case 'iranHelm': return iranHelm(R);
    case 'turanHelm': return turanHelm(R);
    case 'crown': return crown(R);
    case 'turban': return turban(R, color);
    case 'cap': return cap(R, color);
    case 'headband': return headband(R, color);
    case 'veil': return veil(R, color);
    case 'fillet': return fillet(R, color);
    default: return new THREE.Group();
  }
}
