import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { models, tex } from '../assets';
import { puffTexture } from '../textures';
import { fbm, rng } from './noise';

/** shared clock for every wind shader */
export const windUniforms = { uTime: { value: 0 }, uWind: { value: 0.3 } };

function sway(m: THREE.Material, amount: string) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, windUniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      {
        #ifdef USE_INSTANCING
          vec3 ip = (modelMatrix * instanceMatrix * vec4(position,1.0)).xyz;
        #else
          vec3 ip = (modelMatrix * vec4(position,1.0)).xyz;
        #endif
        float k = ${amount};
        float ph = uTime * (1.6 + uWind) + ip.x * 0.31 + ip.z * 0.23;
        transformed.x += (sin(ph) * 0.6 + sin(ph * 2.7) * 0.25 + uWind) * k * (0.35 + uWind);
        transformed.z += cos(ph * 0.8) * k * 0.45;
      }`,
    );
  };
  m.customProgramCacheKey = () => 'sway' + amount;
}

let clump: THREE.BufferGeometry | null = null;
function grassClump() {
  if (clump) return clump;
  const r = rng(7);
  const parts: THREE.BufferGeometry[] = [];
  for (let b = 0; b < 9; b++) {
    const g = new THREE.PlaneGeometry(0.045, 1, 1, 4).translate(0, 0.5, 0);
    const p = g.attributes.position;
    const bend = 0.15 + r() * 0.45;
    const h = 0.55 + r() * 0.55;
    const colors: number[] = [];
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      p.setXYZ(i, p.getX(i) * (1 - y * 0.92), y * h * (1 - bend * y * 0.3), bend * y * y);
      const s = 0.25 + y * 0.95;
      colors.push(s, s, s * 0.85);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.rotateY(r() * Math.PI * 2);
    g.translate((r() - 0.5) * 0.45, 0, (r() - 0.5) * 0.45);
    const n = g.attributes.normal;
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
    parts.push(g);
  }
  clump = mergeGeometries(parts)!;
  return clump;
}

export interface GrassOpts {
  count: number;
  x: [number, number];
  z: [number, number];
  heightAt: (x: number, z: number) => number;
  keep?: (x: number, z: number) => boolean;
  color?: string;
  dry?: string;
  size?: number;
  seed?: number;
}
export function makeGrass(o: GrassOpts): THREE.Group {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  sway(mat, 'position.y * position.y * 0.16');
  const r = rng(o.seed ?? 3);
  const a = new THREE.Color(o.color ?? '#7d8f3c'), b = new THREE.Color(o.dry ?? '#b7a25a');
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const items: { m: THREE.Matrix4; c: THREE.Color; x: number; z: number }[] = [];
  for (let i = 0; i < o.count * 2 && items.length < o.count; i++) {
    const x = o.x[0] + r() * (o.x[1] - o.x[0]), z = o.z[0] + r() * (o.z[1] - o.z[0]);
    if ((o.keep && !o.keep(x, z)) || fbm(x * 0.11, z * 0.11, 3) < -0.12) continue;
    const s = (o.size ?? 0.42) * (0.6 + r() * 0.8);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, o.heightAt(x, z) - 0.02, z), q.setFromAxisAngle(up, r() * 6.3), new THREE.Vector3(s, s, s));
    const c = a.clone().lerp(b, THREE.MathUtils.clamp(fbm(x * 0.06 + 4, z * 0.06, 3) * 1.6 + 0.4 + r() * 0.2, 0, 1));
    items.push({ m, c, x, z });
  }
  const group = new THREE.Group();
  for (const cell of cells(items, 20, (t) => [t.x, t.z])) {
    const mesh = new THREE.InstancedMesh(grassClump(), mat, cell.length);
    cell.forEach((t, i) => {
      mesh.setMatrixAt(i, t.m);
      mesh.setColorAt(i, t.c);
    });
    mesh.userData.fullCount = cell.length;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    group.add(mesh);
  }
  return group;
}

export function makeFlowers(count: number, x: [number, number], z: [number, number], heightAt: (x: number, z: number) => number, seed = 11): THREE.InstancedMesh {
  const mat = new THREE.MeshLambertMaterial();
  sway(mat, '0.03');
  const geo = new THREE.IcosahedronGeometry(0.035, 0).scale(1, 0.55, 1).translate(0, 0.3, 0);
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const r = rng(seed);
  const cols = ['#d9432f', '#f0c33c', '#f4efe2', '#8d6bc4', '#e07b2f'].map((c) => new THREE.Color(c));
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const cx = x[0] + r() * (x[1] - x[0]), cz = z[0] + r() * (z[1] - z[0]);
    m.makeTranslation(cx, heightAt(cx, cz) + r() * 0.08 - 0.08, cz);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, cols[Math.floor((fbm(cx * 0.08, cz * 0.08, 2) + 0.5) * 7 + r()) % cols.length] ?? cols[0]);
  }
  mesh.userData.fullCount = count;
  mesh.computeBoundingSphere();
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  return mesh;
}

/** group points into square cells so each instanced batch can be frustum culled */
function cells<T>(list: T[], size: number, pos: (t: T) => [number, number]): T[][] {
  const map = new Map<string, T[]>();
  for (const item of list) {
    const [x, z] = pos(item);
    const k = `${Math.floor(x / size)},${Math.floor(z / size)}`;
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(item);
  }
  return [...map.values()];
}

/* ------------------------------------------------------------------------------------------------ trees */
export interface TreeGeo { wood: THREE.BufferGeometry; leaves: THREE.BufferGeometry }

function branch(parts: THREE.BufferGeometry[], pts: THREE.Vector3[], r0: number, r1: number, radial: number) {
  const curve = new THREE.CatmullRomCurve3(pts);
  const segs = radial < 8 ? 4 : 8;
  const g = new THREE.TubeGeometry(curve, segs, 1, radial, false);
  const p = g.attributes.position, uv = g.attributes.uv;
  const c = new THREE.Vector3(), v = new THREE.Vector3();
  const len = curve.getLength();
  for (let i = 0; i <= segs; i++) {
    curve.getPointAt(i / segs, c);
    const rr = THREE.MathUtils.lerp(r0, r1, i / segs);
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      v.fromBufferAttribute(p, k).sub(c);
      const knot = 1 + fbm(j * 0.9 + c.x * 3, c.y * 2.4 + c.z, 3) * (r0 > 0.25 ? 0.45 : 0.15);
      v.multiplyScalar(rr * knot).add(c);
      p.setXYZ(k, v.x, v.y, v.z);
      uv.setXY(k, (j / radial) * Math.max(1, Math.round(r0 * 6)), (i / segs) * len * 0.45);
    }
  }
  g.computeVertexNormals();
  parts.push(g);
  return curve;
}

export function growTree(o: { seed: number; trunkH: number; trunkR: number; boughs: number; reach: number; rise: number; leaves: number; leafSize: number; lite?: boolean }): TreeGeo {
  const r = rng(o.seed);
  const wood: THREE.BufferGeometry[] = [];
  const tips: THREE.Vector3[] = [];
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  branch(wood, [V(0, -0.3, 0), V(0, o.trunkH * 0.18, 0), V(0.04 * o.trunkH, o.trunkH * 0.6, -0.02 * o.trunkH), V(0, o.trunkH, 0)], o.trunkR * 1.35, o.trunkR * 0.72, o.trunkR > 0.4 ? 40 : o.lite ? 6 : 14);
  if (o.trunkR > 0.4)
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.28 + r();
      const L = o.trunkR * (2.2 + r() * 1.6);
      branch(wood, [V(Math.cos(a) * o.trunkR * 0.5, o.trunkR * 1.6, Math.sin(a) * o.trunkR * 0.5), V(Math.cos(a) * L * 0.6, o.trunkR * 0.3, Math.sin(a) * L * 0.6), V(Math.cos(a) * L, -0.25, Math.sin(a) * L)], o.trunkR * 0.42, 0.04, 8);
    }
  for (let i = 0; i < o.boughs; i++) {
    const a = (i / o.boughs) * 6.28 + r() * 0.6;
    const up = i === 0 ? 1 : 0.35 + r() * 0.65;
    const reach = o.reach * (i === 0 ? 0.25 : 0.65 + r() * 0.45);
    const base = V(0, o.trunkH * (0.72 + r() * 0.28), 0);
    const end = base.clone().add(V(Math.cos(a) * reach, o.rise * up, Math.sin(a) * reach));
    const mid = base.clone().lerp(end, 0.5).add(V((r() - 0.5) * 0.6, o.rise * 0.18, (r() - 0.5) * 0.6));
    const curve = branch(wood, [base, mid, end], o.trunkR * 0.55, o.trunkR * 0.1, o.lite ? 4 : 10);
    tips.push(end);
    for (let j = 0; j < (o.lite ? 2 : 4); j++) {
      const s = curve.getPointAt(0.35 + j * (o.lite ? 0.3 : 0.17));
      const a2 = a + (r() - 0.5) * 2.6;
      const e2 = s.clone().add(V(Math.cos(a2) * o.reach * 0.35, o.rise * (0.1 + r() * 0.35), Math.sin(a2) * o.reach * 0.35));
      branch(wood, [s, s.clone().lerp(e2, 0.5).add(V(0, 0.2, 0)), e2], o.trunkR * 0.18, 0.02, o.lite ? 3 : 6);
      tips.push(e2);
    }
  }
  // foliage cards clustered at branch tips; normals point away from the crown centre for soft shading
  const centre = tips.reduce((s, t) => s.add(t), V(0, 0, 0)).divideScalar(tips.length);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const q = new THREE.Quaternion(), e = new THREE.Euler(), v = V(0, 0, 0), n = V(0, 0, 0);
  for (let i = 0; i < o.leaves; i++) {
    const t = tips[i % tips.length];
    const R = o.reach * 0.3;
    const c = V(t.x + (r() - 0.5) * R * 2, t.y + (r() - 0.4) * R * 1.5, t.z + (r() - 0.5) * R * 2);
    q.setFromEuler(e.set((r() - 0.5) * 2.4, r() * 6.3, (r() - 0.5) * 2.4));
    n.copy(c).sub(centre).normalize().add(V(0, 0.5, 0)).normalize();
    const s = o.leafSize * (0.7 + r() * 0.6);
    const shade = 0.55 + 0.45 * THREE.MathUtils.clamp((c.y - centre.y) / o.rise + 0.6, 0, 1) + r() * 0.15;
    const base = pos.length / 3;
    for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
      v.set(x * s, (y - 0.5) * s, 0).applyQuaternion(q).add(c);
      pos.push(v.x, v.y, v.z);
      nor.push(n.x, n.y, n.z);
      uv.push(x + 0.5, y);
      col.push(shade, shade, shade * 0.92);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const leaves = new THREE.BufferGeometry();
  leaves.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  leaves.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  leaves.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  leaves.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  leaves.setIndex(idx);
  return { wood: mergeGeometries(wood)!, leaves };
}

let barkMat: THREE.MeshStandardMaterial;
const leafMats = new Map<string, THREE.MeshStandardMaterial>();
export function treeMaterials(leafColor: string) {
  barkMat ??= new THREE.MeshStandardMaterial({ map: tex.bark, normalMap: tex.bark_n, normalScale: new THREE.Vector2(1.6, 1.6), roughness: 0.95, color: '#c8b7a6' });
  let leaf = leafMats.get(leafColor);
  if (!leaf) {
    leaf = new THREE.MeshStandardMaterial({ map: tex.leaves, color: leafColor, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75, vertexColors: true, emissive: new THREE.Color(leafColor).multiplyScalar(0.12), envMapIntensity: 0.6 });
    // keep the soft "crown" normals on both faces
    sway(leaf, '0.05');
    const wind = leaf.onBeforeCompile;
    leaf.onBeforeCompile = (s, r) => {
      wind(s, r);
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal *= faceDirection;');
    };
    leafMats.set(leafColor, leaf);
  }
  return { bark: barkMat, leaf };
}

export function makeTree(g: TreeGeo, leafColor: string): THREE.Group {
  const { bark, leaf } = treeMaterials(leafColor);
  const t = new THREE.Group();
  const w = new THREE.Mesh(g.wood, bark);
  const l = new THREE.Mesh(g.leaves, leaf);
  w.castShadow = w.receiveShadow = l.castShadow = l.receiveShadow = true;
  t.add(w, l);
  return t;
}

export function instanceTrees(g: TreeGeo, leafColor: string, list: [number, number, number, number][]): THREE.Group {
  const { bark, leaf } = treeMaterials(leafColor);
  const t = new THREE.Group();
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const cell of cells(list, 80, (p) => [p[0], p[2]]))
    for (const [geo, mat] of [[g.wood, bark], [g.leaves, leaf]] as const) {
      const m = new THREE.InstancedMesh(geo, mat, cell.length);
      const mx = new THREE.Matrix4();
      cell.forEach(([x, y, z, s], i) => m.setMatrixAt(i, mx.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, (x + z) * 2.4), new THREE.Vector3(s, s, s))));
      m.castShadow = true;
      m.computeBoundingSphere();
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      t.add(m);
    }
  return t;
}

export const smallTreeGeo = (seed: number) => growTree({ seed, trunkH: 2.2, trunkR: 0.2, boughs: 5, reach: 1.9, rise: 2.4, leaves: 230, leafSize: 1.22, lite: true });

/** Tall slender Persian cypress made of many small foliage cards. */
let cypressGeo: TreeGeo | null = null;
export function cypress(): TreeGeo {
  if (cypressGeo) return cypressGeo;
  const r = rng(99);
  const trunk = new THREE.CylinderGeometry(0.08, 0.18, 2, 8).translate(0, 0.8, 0);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < 430; i++) {
    const t = r();
    const y = 0.8 + t * 6.6;
    const rad = 0.85 * Math.sin(Math.PI * Math.min(1, t * 0.82 + 0.1)) * (1 - t * 0.25);
    const a = r() * 6.283;
    const rr = rad * (0.55 + r() * 0.45);
    const c = new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr);
    q.setFromEuler(e.set((r() - 0.5) * 0.8, -a + Math.PI / 2, (r() - 0.5) * 0.8));
    const base = pos.length / 3;
    const s = 0.76 - t * 0.28;
    const shade = 0.55 + t * 0.35 + r() * 0.2;
    for (const [x, yy] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
      v.set(x * s, (yy - 0.5) * s * 1.6, 0).applyQuaternion(q).add(c);
      pos.push(v.x, v.y, v.z);
      nor.push(Math.cos(a) * 0.8, 0.55, Math.sin(a) * 0.8);
      uv.push(x + 0.5, yy);
      col.push(shade, shade, shade);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const leaves = new THREE.BufferGeometry();
  leaves.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  leaves.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  leaves.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  leaves.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  leaves.setIndex(idx);
  cypressGeo = { wood: trunk, leaves };
  return cypressGeo;
}

/* ------------------------------------------------------------------------------------------------ scanned props */
interface Proto { geo: THREE.BufferGeometry; mat: THREE.Material; matrix: THREE.Matrix4 }
const protoCache = new Map<string, Proto[]>();
/** meshes of a model, each normalised to max dimension 1 with its base at y=0 */
export function protos(name: string): Proto[] {
  let p = protoCache.get(name);
  if (p) return p;
  p = [];
  const root = models[name].scene;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const box = new THREE.Box3().setFromObject(m);
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const s = 1 / Math.max(size.x, size.y, size.z);
    const norm = new THREE.Matrix4().makeScale(s, s, s).multiply(new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z)).multiply(m.matrixWorld);
    p!.push({ geo: m.geometry, mat: m.material as THREE.Material, matrix: norm });
  });
  protoCache.set(name, p);
  return p;
}

export function prop(name: string, size: number, x: number, y: number, z: number, ry = 0): THREE.Group {
  const g = new THREE.Group();
  for (const p of protos(name)) {
    const m = new THREE.Mesh(p.geo, p.mat);
    m.applyMatrix4(p.matrix);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  g.scale.setScalar(size);
  g.position.set(x, y, z);
  g.rotation.y = ry;
  return g;
}

/** list entries: x, y, z, size, rotation */
export function rocks(name: string, list: [number, number, number, number, number][], tint?: string): THREE.Group {
  const g = new THREE.Group();
  const ps = protos(name);
  ps.forEach((p, k) => {
    const mine = list.filter((_, i) => i % ps.length === k);
    if (!mine.length) return;
    let mat = p.mat;
    if (tint) {
      mat = p.mat.clone();
      (mat as THREE.MeshStandardMaterial).color.set(tint);
    }
    for (const items of cells(mine, 45, (t) => [t[0], t[2]])) {
    const im = new THREE.InstancedMesh(p.geo, mat, items.length);
    const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    items.forEach(([x, y, z, s, r], i) => {
      q.setFromEuler(e.set(Math.sin(r * 7) * 0.2, r, Math.cos(r * 5) * 0.2));
      mx.compose(new THREE.Vector3(x, y - s * 0.08, z), q, new THREE.Vector3(s, s, s)).multiply(p.matrix);
      im.setMatrixAt(i, mx);
    });
    im.castShadow = im.receiveShadow = true;
    im.computeBoundingSphere();
    im.matrixAutoUpdate = false;
    im.updateMatrix();
    g.add(im);
    }
  });
  return g;
}

/* ------------------------------------------------------------------------------------------------ water */
let ripple: THREE.Texture | null = null;

/** Curved ribbon geometry following a river centerline so water never leaks into adjacent low terrain */
export function riverRibbonGeo(
  axis: 'x' | 'z',
  from: number,
  to: number,
  center: (t: number) => number,
  width: number,
  segs = 140,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const hw = width * 0.5;
  for (let i = 0; i <= segs; i++) {
    const f = i / segs;
    const t = from + (to - from) * f;
    const c = center(t);
    const dt = (to - from) / segs;
    const dc = center(t + dt * 0.5) - center(t - dt * 0.5);
    const len = Math.hypot(dt, dc) || 1;
    // normal perpendicular to centerline in XZ plane
    const nx = axis === 'z' ? dt / len : -dc / len;
    const nz = axis === 'z' ? -dc / len : dt / len;
    const x0 = (axis === 'z' ? c : t) - nx * hw;
    const z0 = (axis === 'z' ? t : c) - nz * hw;
    const x1 = (axis === 'z' ? c : t) + nx * hw;
    const z1 = (axis === 'z' ? t : c) + nz * hw;
    // PlaneGeometry is rotated -PI/2 around X by makeWater, so lay ribbon in XY plane (x, -z, 0)
    pos.push(x0, -z0, 0, x1, -z1, 0);
    uv.push(0, f * 24, 1, f * 24);
    if (i < segs) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

export function makeWater(geo: THREE.BufferGeometry, color = '#1d4a50', reflective = true): THREE.Mesh {
  if (!reflective) {
    ripple ??= tex.waternormals.clone();
    ripple.repeat.set(28, 28);
    ripple.needsUpdate = true;
    // glossy surface reflecting the sky environment map: no second scene render
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.18, metalness: 0.2, normalMap: ripple, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: 0.9 }));
    m.rotation.x = -Math.PI / 2;
    m.receiveShadow = true;
    m.onBeforeRender = () => ripple!.offset.set(windUniforms.uTime.value * 0.012, windUniforms.uTime.value * 0.031);
    return m;
  }
  const w = new Water(geo, {
    textureWidth: 512,
    textureHeight: 512,
    waterNormals: tex.waternormals,
    sunDirection: new THREE.Vector3(0.4, 0.6, 0.3).normalize(),
    sunColor: 0xfff0d0,
    waterColor: color,
    distortionScale: 1.6,
    fog: true,
  });
  w.rotation.x = -Math.PI / 2;
  const sm = w.material as THREE.ShaderMaterial;
  sm.fragmentShader = sm.fragmentShader.replace('gl_FragColor = vec4( outgoingLight, alpha );', 'gl_FragColor = vec4( mix( outgoingLight, waterColor * 2.2 + vec3( 0.0, 0.03, 0.06 ), 0.45 ), alpha );');
  (w.material as THREE.ShaderMaterial).uniforms.size.value = 2.4;
  return w;
}

/* ------------------------------------------------------------------------------------------------ particles */
export function makeMotes(count: number, area: THREE.Vector3, size: number, color: string, velocity: THREE.Vector3, opacity = 0.35): THREE.Points {
  const r = rng(count);
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) pos.set([r() * area.x, r() * area.y, r() * area.z], i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ map: puffTexture(), size, color, transparent: true, opacity, depthWrite: false });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, windUniforms, { uArea: { value: area }, uVel: { value: velocity } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uArea, uVel;').replace(
      '#include <begin_vertex>',
      `vec3 transformed = mod(position + uVel * uTime + vec3(0.0, sin(uTime + position.x) * 0.3, 0.0), uArea) - vec3(uArea.x * 0.5, 0.0, uArea.z * 0.5);`,
    );
  };
  const p = new THREE.Points(geo, mat);
  p.frustumCulled = false;
  return p;
}

/** flickering fire + rising smoke; returns an updater */
export function makeFire(x: number, y: number, z: number, s = 1, smoke = true): { group: THREE.Group; update(t: number): void } {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  const flames: THREE.Sprite[] = [];
  const puffs: THREE.Sprite[] = [];
  for (let i = 0; i < 9; i++) {
    const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTexture(), color: i % 3 === 0 ? '#ffd27a' : '#ff6a1c', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    flames.push(f);
    group.add(f);
  }
  if (smoke)
    for (let i = 0; i < 8; i++) {
      const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTexture(), color: '#6b625a', transparent: true, depthWrite: false }));
      puffs.push(p);
      group.add(p);
    }
  const light = new THREE.PointLight('#ff9440', 6 * s, 12 * s, 1.8);
  light.position.y = 0.6 * s;
  group.add(light);
  return {
    group,
    update(t) {
      flames.forEach((f, i) => {
        const u = (t * (1.3 + (i % 3) * 0.35) + i * 0.29) % 1;
        f.position.set(Math.sin(i * 2.4 + t * 3) * 0.11 * s * (1 - u), u * 0.6 * s, Math.cos(i * 1.7 + t * 2) * 0.11 * s * (1 - u));
        f.scale.setScalar((0.42 - u * 0.3) * s);
        f.material.opacity = 1 - u;
      });
      puffs.forEach((p, i) => {
        const u = (t * 0.16 + i / puffs.length) % 1;
        p.position.set(u * u * 1.8 * s, 0.6 * s + u * 5 * s, Math.sin(i + t * 0.4) * u * 0.6);
        p.scale.setScalar((0.3 + u * 1.8) * s);
        p.material.opacity = 0.32 * (1 - u) * Math.min(1, u * 6);
      });
      light.intensity = (6 + Math.sin(t * 11) * 1.2 + Math.sin(t * 23 + 1) * 0.8) * s;
    },
  };
}
