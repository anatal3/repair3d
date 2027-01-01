import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Skin-aware mesh refinement for the low-poly character rigs.
//  1. one level of midpoint subdivision (skin weights of the two edge
//     endpoints are merged and the 4 strongest influences are kept),
//  2. Taubin λ/μ smoothing (rounds off the hard cylinder/box silhouettes
//     without the shrinking of plain Laplacian smoothing),
//  3. welded, smooth vertex normals.
// Open borders (where one material primitive meets another, e.g. sleeve/hand)
// are pinned so no cracks appear between parts.
// ---------------------------------------------------------------------------

const cache = new Map<string, THREE.BufferGeometry>();

function plain(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, Arr: Float32ArrayConstructor | Uint16ArrayConstructor = Float32Array) {
  const out = new Arr(a.count * a.itemSize);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
  return out;
}

/** Midpoint (1→4) subdivision that carries position, uv, skinIndex and skinWeight. */
function subdivide(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const posA = g.attributes.position;
  const n = posA.count;
  const P = plain(posA) as Float32Array;
  const hasSkin = !!g.attributes.skinIndex && !!g.attributes.skinWeight;
  const SI = hasSkin ? (plain(g.attributes.skinIndex, Uint16Array) as Uint16Array) : null;
  const SW = hasSkin ? (plain(g.attributes.skinWeight) as Float32Array) : null;
  const UV = g.attributes.uv ? (plain(g.attributes.uv) as Float32Array) : null;
  const idx = g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i);

  const pos: number[] = Array.from(P);
  const si: number[] = SI ? Array.from(SI) : [];
  const sw: number[] = SW ? Array.from(SW) : [];
  const uv: number[] = UV ? Array.from(UV) : [];
  const mid = new Map<number, number>();
  let count = n;
  const infl = new Map<number, number>();

  const edge = (a: number, b: number) => {
    const key = a < b ? a * 4194304 + b : b * 4194304 + a;
    const hit = mid.get(key);
    if (hit !== undefined) return hit;
    for (let k = 0; k < 3; k++) pos.push((pos[a * 3 + k] + pos[b * 3 + k]) * 0.5);
    if (UV) for (let k = 0; k < 2; k++) uv.push((uv[a * 2 + k] + uv[b * 2 + k]) * 0.5);
    if (SI && SW) {
      infl.clear();
      for (const v of [a, b])
        for (let k = 0; k < 4; k++) {
          const w = sw[v * 4 + k] * 0.5;
          if (w > 0) infl.set(si[v * 4 + k], (infl.get(si[v * 4 + k]) ?? 0) + w);
        }
      const top = [...infl.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4);
      const sum = top.reduce((s, e) => s + e[1], 0) || 1;
      for (let k = 0; k < 4; k++) {
        si.push(top[k]?.[0] ?? 0);
        sw.push((top[k]?.[1] ?? 0) / sum);
      }
    }
    mid.set(key, count);
    return count++;
  };

  const out: number[] = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const ab = edge(a, b), bc = edge(b, c), ca = edge(c, a);
    out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }

  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (UV) r.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (SI && SW) {
    r.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    r.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  }
  r.setIndex(count > 65535 ? new THREE.Uint32BufferAttribute(out, 1) : new THREE.Uint16BufferAttribute(out, 1));
  for (const gr of g.groups) r.addGroup(gr.start * 4, gr.count * 4, gr.materialIndex);
  return r;
}

/** Taubin smoothing + welded smooth normals (in place). */
function smooth(g: THREE.BufferGeometry, iterations: number) {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const n = pos.count;
  const idx = g.index!.array;
  // weld coincident vertices (uv seams) so smoothing and normals are continuous
  const weld = new Int32Array(n);
  const keyMap = new Map<string, number>();
  let u = 0;
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    let id = keyMap.get(k);
    if (id === undefined) keyMap.set(k, (id = u++));
    weld[i] = id;
  }
  const P = new Float32Array(u * 3);
  for (let i = 0; i < n; i++) P.set([pos.getX(i), pos.getY(i), pos.getZ(i)], weld[i] * 3);

  const nb: Set<number>[] = Array.from({ length: u }, () => new Set<number>());
  const edgeUse = new Map<number, number>();
  for (let t = 0; t < idx.length; t += 3) {
    const tri = [weld[idx[t]], weld[idx[t + 1]], weld[idx[t + 2]]];
    for (let e = 0; e < 3; e++) {
      const a = tri[e], b = tri[(e + 1) % 3];
      if (a === b) continue;
      nb[a].add(b);
      nb[b].add(a);
      const key = a < b ? a * 4194304 + b : b * 4194304 + a;
      edgeUse.set(key, (edgeUse.get(key) ?? 0) + 1);
    }
  }
  const pinned = new Uint8Array(u);
  for (const [key, c] of edgeUse)
    if (c === 1) {
      pinned[Math.floor(key / 4194304)] = 1;
      pinned[key % 4194304] = 1;
    }

  const nbArr = nb.map((s) => Int32Array.from(s));
  const tmp = new Float32Array(u * 3);
  for (let it = 0; it < iterations; it++)
    for (const f of [0.5, -0.53]) {
      for (let v = 0; v < u; v++) {
        const list = nbArr[v];
        if (pinned[v] || list.length < 3) {
          tmp[v * 3] = P[v * 3];
          tmp[v * 3 + 1] = P[v * 3 + 1];
          tmp[v * 3 + 2] = P[v * 3 + 2];
          continue;
        }
        let x = 0, y = 0, z = 0;
        for (let j = 0; j < list.length; j++) {
          const w = list[j] * 3;
          x += P[w];
          y += P[w + 1];
          z += P[w + 2];
        }
        const inv = 1 / list.length;
        tmp[v * 3] = P[v * 3] + f * (x * inv - P[v * 3]);
        tmp[v * 3 + 1] = P[v * 3 + 1] + f * (y * inv - P[v * 3 + 1]);
        tmp[v * 3 + 2] = P[v * 3 + 2] + f * (z * inv - P[v * 3 + 2]);
      }
      P.set(tmp);
    }

  // area-weighted smooth normals on the welded topology
  const N = new Float32Array(u * 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < idx.length; t += 3) {
    const i0 = weld[idx[t]], i1 = weld[idx[t + 1]], i2 = weld[idx[t + 2]];
    a.fromArray(P, i0 * 3);
    b.fromArray(P, i1 * 3).sub(a);
    c.fromArray(P, i2 * 3).sub(a);
    b.cross(c);
    for (const i of [i0, i1, i2]) {
      N[i * 3] += b.x;
      N[i * 3 + 1] += b.y;
      N[i * 3 + 2] += b.z;
    }
  }
  const normals = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const w = weld[i] * 3;
    pos.setXYZ(i, P[w], P[w + 1], P[w + 2]);
    a.set(N[w], N[w + 1], N[w + 2]).normalize();
    normals.set([a.x, a.y, a.z], i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  pos.needsUpdate = true;
  g.computeBoundingBox();
  g.computeBoundingSphere();
}

/**
 * Returns a refined copy of a character geometry (cached per source geometry,
 * so all clones of the same model share one GPU buffer).
 */
export function refineCharacterGeometry(src: THREE.BufferGeometry, materialName: string): THREE.BufferGeometry {
  const key = src.uuid;
  const hit = cache.get(key);
  if (hit) return hit;
  let out = src;
  try {
    // tiny accessories (eye blobs, buckles) are left as they are
    if (src.attributes.position.count >= 40 && materialName !== 'Eyes') {
      const sub = subdivide(src);
      smooth(sub, materialName === 'Shoes' || materialName === 'Sole' ? 1 : 3);
      out = sub;
    }
  } catch (e) {
    console.warn('refine failed', materialName, e);
    out = src;
  }
  cache.set(key, out);
  return out;
}
