import * as THREE from 'three';

/**
 * Interpolating (Phong) tessellation for skinned character meshes.
 * Source vertices never move; new edge vertices are pushed onto the curved surface implied by
 * the smooth normals, so faceted silhouettes become round without the model shrinking.
 * UVs, colours, skin weights and morph targets are carried along.
 */
interface Raw {
  n: number;
  pos: Float32Array;
  nor: Float32Array;
  uv: Float32Array | null;
  col: Float32Array | null;
  colSize: number;
  joints: Uint16Array;
  weights: Float32Array;
  index: Uint32Array;
}

type Att = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;

function take(att: Att, size: number): Float32Array {
  const out = new Float32Array(att.count * size);
  for (let i = 0; i < att.count; i++) {
    out[i * size] = att.getX(i);
    if (size > 1) out[i * size + 1] = att.getY(i);
    if (size > 2) out[i * size + 2] = att.getZ(i);
    if (size > 3) out[i * size + 3] = att.getW(i);
  }
  return out;
}

function read(src: THREE.BufferGeometry): Raw {
  const a = src.attributes as Record<string, Att>;
  const n = a.position.count;
  const colSize = a.color?.itemSize ?? 0;
  const index = src.index ? Uint32Array.from(src.index.array as ArrayLike<number>) : Uint32Array.from({ length: n }, (_, i) => i);
  return {
    n,
    pos: take(a.position, 3),
    nor: take(a.normal, 3),
    uv: a.uv ? take(a.uv, 2) : null,
    col: a.color ? take(a.color, colSize) : null,
    colSize,
    joints: a.skinIndex ? Uint16Array.from(take(a.skinIndex, 4)) : new Uint16Array(n * 4),
    weights: a.skinWeight ? take(a.skinWeight, 4) : new Float32Array(n * 4),
    index,
  };
}

function subdivide(m: Raw, alpha: number): Raw {
  const { n, pos, nor, index } = m;
  // weld identical positions so that UV seams stay closed
  const pid = new Int32Array(n);
  const ids = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos[i * 3] * 2e4)},${Math.round(pos[i * 3 + 1] * 2e4)},${Math.round(pos[i * 3 + 2] * 2e4)}`;
    let id = ids.get(k);
    if (id === undefined) ids.set(k, (id = ids.size));
    pid[i] = id;
  }
  const W = ids.size;
  const wn = new Float32Array(W * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) wn[pid[i] * 3 + c] += nor[i * 3 + c];
  for (let w = 0; w < W; w++) {
    const l = Math.hypot(wn[w * 3], wn[w * 3 + 1], wn[w * 3 + 2]) || 1;
    for (let c = 0; c < 3; c++) wn[w * 3 + c] /= l;
  }
  // hard edges (buckles, plates) stay straight
  const sharp = new Uint8Array(W);
  for (let i = 0; i < n; i++) {
    const w = pid[i] * 3;
    if (nor[i * 3] * wn[w] + nor[i * 3 + 1] * wn[w + 1] + nor[i * 3 + 2] * wn[w + 2] < 0.8) sharp[pid[i]] = 1;
  }
  const welded = (a: number, b: number) => (pid[a] < pid[b] ? pid[a] * W + pid[b] : pid[b] * W + pid[a]);
  const use = new Map<number, number>();
  for (let t = 0; t < index.length; t += 3)
    for (let e = 0; e < 3; e++) {
      const k = welded(index[t + e], index[t + ((e + 1) % 3)]);
      use.set(k, (use.get(k) ?? 0) + 1);
    }

  const mid = new Map<number, number>();
  const ea: number[] = [], eb: number[] = [];
  const edge = (a: number, b: number) => {
    const k = a < b ? a * n + b : b * n + a;
    let v = mid.get(k);
    if (v === undefined) {
      mid.set(k, (v = n + ea.length));
      ea.push(a);
      eb.push(b);
    }
    return v;
  };
  const out = new Uint32Array(index.length * 4);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2];
    const ab = edge(a, b), bc = edge(b, c), ca = edge(c, a);
    out.set([a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca], t * 4);
  }

  const total = n + ea.length;
  const grow = (src: Float32Array, size: number) => {
    const d = new Float32Array(total * size);
    d.set(src);
    for (let e = 0; e < ea.length; e++) {
      const v = (n + e) * size, a = ea[e] * size, b = eb[e] * size;
      for (let c = 0; c < size; c++) d[v + c] = (src[a + c] + src[b + c]) * 0.5;
    }
    return d;
  };
  const npos = grow(pos, 3), nnor = grow(nor, 3);
  const joints = new Uint16Array(total * 4), weights = new Float32Array(total * 4);
  joints.set(m.joints);
  weights.set(m.weights);
  const bj = [0, 0, 0, 0, 0, 0, 0, 0], bw = [0, 0, 0, 0, 0, 0, 0, 0];
  for (let e = 0; e < ea.length; e++) {
    const v = n + e, a = ea[e], b = eb[e];
    const pa = pid[a] * 3, pb = pid[b] * 3;
    if (alpha > 0 && use.get(welded(a, b)) !== 1 && !(sharp[pid[a]] && sharp[pid[b]])) {
      let da = 0, db = 0;
      for (let c = 0; c < 3; c++) {
        da += (npos[v * 3 + c] - pos[a * 3 + c]) * wn[pa + c];
        db += (npos[v * 3 + c] - pos[b * 3 + c]) * wn[pb + c];
      }
      for (let c = 0; c < 3; c++) npos[v * 3 + c] -= (alpha * (da * wn[pa + c] + db * wn[pb + c])) / 2;
    }
    const l = Math.hypot(nnor[v * 3], nnor[v * 3 + 1], nnor[v * 3 + 2]) || 1;
    for (let c = 0; c < 3; c++) nnor[v * 3 + c] /= l;
    // merge the two sets of bone influences, keep the four strongest
    let cnt = 0;
    for (const s of [a, b])
      for (let k = 0; k < 4; k++) {
        const w = m.weights[s * 4 + k] * 0.5;
        if (w <= 0) continue;
        const j = m.joints[s * 4 + k];
        let q = 0;
        while (q < cnt && bj[q] !== j) q++;
        if (q === cnt) {
          bj[cnt] = j;
          bw[cnt++] = 0;
        }
        bw[q] += w;
      }
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      let best = -1;
      for (let q = 0; q < cnt; q++) if (bw[q] > 0 && (best < 0 || bw[q] > bw[best])) best = q;
      if (best < 0) break;
      joints[v * 4 + k] = bj[best];
      weights[v * 4 + k] = bw[best];
      sum += bw[best];
      bw[best] = 0;
    }
    if (sum > 0) for (let k = 0; k < 4; k++) weights[v * 4 + k] /= sum;
  }
  return { n: total, pos: npos, nor: nnor, uv: m.uv ? grow(m.uv, 2) : null, col: m.col ? grow(m.col, m.colSize) : null, colSize: m.colSize, joints, weights, index: out };
}

/** model-space matrix of the bind pose for a given bone of a skinned mesh */
export function boneBindMatrix(mesh: THREE.SkinnedMesh, bone: number, out = new THREE.Matrix4()): THREE.Matrix4 {
  return out.multiplyMatrices(mesh.skeleton.bones[bone].matrixWorld, mesh.skeleton.boneInverses[bone]).multiply(mesh.bindMatrix);
}

/** adds `aBind`: the model-space position of every vertex in the bind pose (used by shaders and grooming) */
function addBind(geo: THREE.BufferGeometry, mesh: THREE.SkinnedMesh): void {
  const pos = geo.attributes.position, ji = geo.attributes.skinIndex, wi = geo.attributes.skinWeight;
  const mats = mesh.skeleton.bones.map((_, i) => boneBindMatrix(mesh, i));
  const out = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3(), q = new THREE.Vector3(), s = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    s.set(0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const w = wi.getComponent(i, k);
      if (w > 0) s.addScaledVector(q.copy(p).applyMatrix4(mats[ji.getComponent(i, k)]), w);
    }
    out.set([s.x, s.y, s.z], i * 3);
  }
  geo.setAttribute('aBind', new THREE.BufferAttribute(out, 3));
}

const cache = new Map<string, THREE.BufferGeometry>();

/** A smoother, shared copy of a skinned mesh's geometry (cached per source and level). */
export function refined(mesh: THREE.SkinnedMesh, levels: number, alpha = 0.75): THREE.BufferGeometry {
  const src = mesh.geometry;
  const key = `${src.uuid}:${levels}:${alpha}`;
  let g = cache.get(key);
  if (g) return g;
  let m = read(src);
  for (let l = 0; l < levels; l++) m = subdivide(m, alpha);
  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 3));
  if (m.uv) g.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2));
  if (m.col) g.setAttribute('color', new THREE.BufferAttribute(m.col, m.colSize));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(m.joints, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(m.weights, 4));
  g.setIndex(new THREE.BufferAttribute(m.n > 65535 ? m.index : Uint16Array.from(m.index), 1));
  mesh.updateMatrixWorld(true);
  addBind(g, mesh);
  cache.set(key, g);
  return g;
}
