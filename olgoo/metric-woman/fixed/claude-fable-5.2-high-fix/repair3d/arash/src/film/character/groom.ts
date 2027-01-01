import * as THREE from 'three';
import { MORPH_COUNT, faceDelta } from './morphs';
import { Face } from './shading';

const V = THREE.Vector3;
type V3 = THREE.Vector3;

export interface StrandStyle {
  count: number;
  /** metres */
  length: number;
  jitter: number;
  segs: number;
  /** how far the tip leaves the surface (fraction of length) */
  lift: number;
  /** gravity pull at the tip (fraction of length) */
  droop: number;
  /** curl amplitude in metres */
  wave: number;
  /** direction of growth in model space (projected onto the surface afterwards) */
  flow: (p: V3, n: V3) => V3;
  lengthAt?: (p: V3) => number;
  keep?: (p: V3, n: V3) => boolean;
}

export interface Strand {
  pts: V3[];
  normal: V3;
  rnd: number;
  joints: number[];
  weights: number[];
}

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sprouts strands over a surface. The geometry needs `aBind` (model space); `D` maps geometry to model space. */
export function sprout(geo: THREE.BufferGeometry, D: THREE.Matrix4, style: StrandStyle, seed: number): Strand[] {
  const bind = geo.attributes.aBind ?? geo.attributes.position;
  const nor = geo.attributes.normal;
  const idx = geo.index!;
  const nm = new THREE.Matrix3().getNormalMatrix(D);
  const P = [new V(), new V(), new V()], N = [new V(), new V(), new V()];
  const tris = idx.count / 3;
  const area = new Float32Array(tris);
  let total = 0;
  const e1 = new V(), e2 = new V();
  for (let t = 0; t < tris; t++) {
    for (let k = 0; k < 3; k++) P[k].fromBufferAttribute(bind, idx.getX(t * 3 + k));
    total += e1.subVectors(P[1], P[0]).cross(e2.subVectors(P[2], P[0])).length();
    area[t] = total;
  }
  const r = rng(seed);
  const out: Strand[] = [];
  const down = new V(0, -1, 0);
  for (let s = 0; s < style.count; s++) {
    const x = r() * total;
    let lo = 0, hi = tris - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (area[m] < x) lo = m + 1;
      else hi = m;
    }
    const r1 = Math.sqrt(r()), r2 = r();
    const w = [1 - r1, r1 * (1 - r2), r1 * r2];
    const p = new V(), n = new V();
    for (let k = 0; k < 3; k++) {
      const i = idx.getX(lo * 3 + k);
      p.addScaledVector(P[k].fromBufferAttribute(bind, i), w[k]);
      n.addScaledVector(N[k].fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(), w[k]);
    }
    n.normalize();
    const rnd = r(), len0 = 1 - style.jitter * r(), phase = r() * 6.28;
    if (style.keep && !style.keep(p, n)) continue;
    const dir = style.flow(p, n);
    dir.x += (r() - 0.5) * 0.35;
    dir.y += (r() - 0.5) * 0.25;
    dir.addScaledVector(n, -dir.dot(n));
    if (dir.lengthSq() < 1e-8) continue;
    dir.normalize();
    const len = style.length * len0 * (style.lengthAt?.(p) ?? 1);
    const side = new V().crossVectors(n, dir);
    const pts: V3[] = [];
    for (let k = 0; k <= style.segs; k++) {
      const t = k / style.segs;
      pts.push(
        p.clone()
          .addScaledVector(n, 0.0002 + style.lift * len * t)
          .addScaledVector(dir, len * t)
          .addScaledVector(down, style.droop * len * t * t)
          .addScaledVector(side, Math.sin(phase + t * 5.5) * style.wave * t),
      );
    }
    let k = 0;
    if (w[1] > w[k]) k = 1;
    if (w[2] > w[k]) k = 2;
    const v = idx.getX(lo * 3 + k);
    const ji = geo.attributes.skinIndex, wi = geo.attributes.skinWeight;
    out.push({ pts, normal: n, rnd, joints: ji ? [0, 1, 2, 3].map((c) => ji.getComponent(v, c)) : [0, 0, 0, 0], weights: wi ? [0, 1, 2, 3].map((c) => wi.getComponent(v, c)) : [1, 0, 0, 0] });
  }
  return out;
}

/** Eyelashes: rooted on the rim of the upper lid, curving forward and up. */
export function lashes(skin: THREE.BufferGeometry, face: Face, seed: number): Strand[] {
  const bind = skin.attributes.aBind, ji = skin.attributes.skinIndex, wi = skin.attributes.skinWeight;
  const r = rng(seed);
  const out: Strand[] = [];
  const p = new V();
  const N = 15, width = 0.0235;
  for (const side of [-1, 1]) {
    const cx = side * face.eyeX, cy = face.eyeY;
    const rim: ({ p: V3; i: number } | null)[] = [];
    for (let k = 0; k < N; k++) {
      const x = cx + (k / (N - 1) - 0.5) * width;
      let best: { p: V3; i: number } | null = null;
      for (let i = 0; i < bind.count; i++) {
        p.fromBufferAttribute(bind, i);
        if (Math.abs(p.x - x) > 0.0019 || p.y < cy + 0.001 || p.y > cy + 0.012 || p.z < face.eyeZ - 0.009) continue;
        // lowest and most forward point of the lid above this column
        if (!best || p.y - p.z * 0.35 < best.p.y - best.p.z * 0.35) best = { p: p.clone(), i };
      }
      rim.push(best);
    }
    const count = face.female ? 5 : 4;
    for (let k = 0; k + 1 < N; k++) {
      const a = rim[k], b = rim[k + 1];
      if (!a || !b) continue;
      for (let j = 0; j < count; j++) {
        const t = (j + r()) / count;
        const root = a.p.clone().lerp(b.p, t);
        root.z += 0.0005;
        const u = (k + t) / (N - 1);
        const outer = side > 0 ? u : 1 - u;
        const len = (face.female ? 0.0082 : 0.0058) * (0.6 + 0.4 * Math.sin(Math.PI * (0.15 + outer * 0.75))) * (0.8 + r() * 0.3);
        const dir = new V(side * (outer - 0.4) * 0.7, 0.06, 1).normalize();
        const mid = root.clone().addScaledVector(dir, len * 0.6);
        const tip = mid.clone().addScaledVector(dir.clone().add(new V(0, 1.1, 0)).normalize(), len * 0.45);
        const v = t < 0.5 ? a.i : b.i;
        out.push({ pts: [root, mid, tip], normal: new V(0, 0.5, 1).normalize(), rnd: r() * 0.3, joints: [0, 1, 2, 3].map((c) => ji.getComponent(v, c)), weights: [0, 1, 2, 3].map((c) => wi.getComponent(v, c)) });
      }
    }
  }
  return out;
}

/**
 * Strands to a ribbon mesh in geometry space (`toGeo` = inverse bind matrix).
 * With `morph`, every strand follows the facial expression of the skin under its root.
 */
export function ribbons(strands: Strand[], toGeo: THREE.Matrix4, skinned: boolean, morph?: { kind: 'brow' | 'skin'; face: Face }): THREE.BufferGeometry {
  let verts = 0, tris = 0;
  for (const s of strands) {
    verts += s.pts.length * 2;
    tris += (s.pts.length - 1) * 2;
  }
  const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), tan = new Float32Array(verts * 3), str = new Float32Array(verts * 3);
  const ji = new Uint16Array(verts * 4), wi = new Float32Array(verts * 4);
  const morphs = morph ? Array.from({ length: MORPH_COUNT }, () => new Float32Array(verts * 3)) : null;
  const deltas = Array.from({ length: MORPH_COUNT }, () => new V());
  const m3 = new THREE.Matrix3().setFromMatrix4(toGeo);
  const index = new Uint32Array(tris * 3);
  const p = new V(), t = new V(), n = new V();
  let v = 0, f = 0;
  for (const s of strands) {
    n.copy(s.normal).transformDirection(toGeo);
    if (morph) {
      faceDelta(morph.kind, s.pts[0], morph.face, deltas);
      for (const d of deltas) d.applyMatrix3(m3);
    }
    const last = s.pts.length - 1;
    for (let k = 0; k <= last; k++) {
      p.copy(s.pts[k]).applyMatrix4(toGeo);
      t.subVectors(s.pts[Math.min(last, k + 1)], s.pts[Math.max(0, k - 1)]).transformDirection(toGeo);
      for (const side of [-1, 1]) {
        p.toArray(pos, v * 3);
        n.toArray(nor, v * 3);
        t.toArray(tan, v * 3);
        str.set([side, k / last, s.rnd], v * 3);
        ji.set(s.joints, v * 4);
        wi.set(s.weights, v * 4);
        morphs?.forEach((a, i) => deltas[i].toArray(a, v * 3));
        v++;
      }
      if (k < last) {
        const a = v - 2;
        index.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], f);
        f += 6;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('aTangent', new THREE.BufferAttribute(tan, 3));
  g.setAttribute('aStrand', new THREE.BufferAttribute(str, 3));
  if (skinned) {
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(ji, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(wi, 4));
  }
  if (morphs) {
    g.morphTargetsRelative = true;
    g.morphAttributes.position = morphs.map((a) => new THREE.BufferAttribute(a, 3));
  }
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}
