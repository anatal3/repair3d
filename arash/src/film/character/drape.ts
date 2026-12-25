import * as THREE from 'three';

/** Catmull-Rom sampling table: for every output index, four source indices and their weights. */
function table(count: number, src: number, sub: number, closed: boolean): { i: Int32Array; w: Float32Array } {
  const i = new Int32Array(count * 4), w = new Float32Array(count * 4);
  for (let o = 0; o < count; o++) {
    let a = Math.floor(o / sub);
    let t = o / sub - a;
    if (!closed && a > src - 2) {
      a = src - 2;
      t = 1;
    }
    const t2 = t * t, t3 = t2 * t;
    w.set([0.5 * (-t3 + 2 * t2 - t), 0.5 * (3 * t3 - 5 * t2 + 2), 0.5 * (-3 * t3 + 4 * t2 + t), 0.5 * (t3 - t2)], o * 4);
    for (let k = 0; k < 4; k++) {
      const s = a + k - 1;
      i[o * 4 + k] = closed ? (s + src) % src : THREE.MathUtils.clamp(s, 0, src - 1);
    }
  }
  return { i, w };
}

/** A smooth, pleated render surface laid over a coarse cloth simulation grid. */
export class Drape {
  readonly geometry = new THREE.BufferGeometry();
  /** simulation points, row by row, filled by the owner before `update` */
  readonly sim: Float32Array;
  private half: Float32Array;
  private fine: Float32Array;
  private RC: number;
  private RR: number;
  private U: ReturnType<typeof table>;
  private V: ReturnType<typeof table>;

  constructor(private cols: number, private rows: number, private closed: boolean, su: number, sv: number, private folds: number, private depth: number, uRep: number) {
    this.RC = closed ? cols * su + 1 : (cols - 1) * su + 1;
    this.RR = (rows - 1) * sv + 1;
    this.sim = new Float32Array(cols * rows * 3);
    this.half = new Float32Array(this.RC * rows * 3);
    this.fine = new Float32Array(this.RC * this.RR * 3);
    this.U = table(this.RC, cols, su, closed);
    this.V = table(this.RR, rows, sv, false);
    const { RC, RR } = this;
    const uv = new Float32Array(RC * RR * 2);
    const idx: number[] = [];
    for (let j = 0; j < RR; j++) for (let i = 0; i < RC; i++) uv.set([(i / (RC - 1)) * uRep, 1 - j / (RR - 1)], (j * RC + i) * 2);
    for (let j = 0; j + 1 < RR; j++)
      for (let i = 0; i + 1 < RC; i++) {
        const a = j * RC + i, b = a + RC;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RC * RR * 3), 3));
    this.geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(RC * RR * 3), 3));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geometry.setIndex(idx);
  }

  update(): void {
    const { RC, RR, cols, rows, sim, half, fine, U, V, closed } = this;
    for (let r = 0; r < rows; r++)
      for (let i = 0; i < RC; i++) {
        const o = (r * RC + i) * 3, q = i * 4;
        for (let k = 0; k < 3; k++)
          half[o + k] = sim[(r * cols + U.i[q]) * 3 + k] * U.w[q] + sim[(r * cols + U.i[q + 1]) * 3 + k] * U.w[q + 1] + sim[(r * cols + U.i[q + 2]) * 3 + k] * U.w[q + 2] + sim[(r * cols + U.i[q + 3]) * 3 + k] * U.w[q + 3];
      }
    for (let j = 0; j < RR; j++) {
      const q = j * 4;
      for (let i = 0; i < RC; i++) {
        const o = (j * RC + i) * 3;
        for (let k = 0; k < 3; k++)
          fine[o + k] = half[(V.i[q] * RC + i) * 3 + k] * V.w[q] + half[(V.i[q + 1] * RC + i) * 3 + k] * V.w[q + 1] + half[(V.i[q + 2] * RC + i) * 3 + k] * V.w[q + 2] + half[(V.i[q + 3] * RC + i) * 3 + k] * V.w[q + 3];
      }
    }
    const pos = this.geometry.attributes.position as THREE.BufferAttribute;
    const out = pos.array as Float32Array;
    for (let j = 0; j < RR; j++) {
      const v = j / (RR - 1);
      const amp = this.depth * Math.pow(v, 1.2);
      for (let i = 0; i < RC; i++) {
        const o = (j * RC + i) * 3;
        const l = (j * RC + (i > 0 ? i - 1 : closed ? RC - 2 : 0)) * 3, e = (j * RC + (i < RC - 1 ? i + 1 : closed ? 1 : i)) * 3;
        const t = (Math.max(0, j - 1) * RC + i) * 3, b = (Math.min(RR - 1, j + 1) * RC + i) * 3;
        const ax = fine[e] - fine[l], ay = fine[e + 1] - fine[l + 1], az = fine[e + 2] - fine[l + 2];
        const bx = fine[t] - fine[b], by = fine[t + 1] - fine[b + 1], bz = fine[t + 2] - fine[b + 2];
        const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
        const a = (i / (RC - 1)) * Math.PI * 2 * this.folds;
        const d = (amp * (Math.sin(a) * 0.72 + Math.sin(a * 2 + 1.3 + v * 3) * 0.28)) / (Math.hypot(nx, ny, nz) || 1);
        out[o] = fine[o] + nx * d;
        out[o + 1] = fine[o + 1] + ny * d;
        out[o + 2] = fine[o + 2] + nz * d;
      }
    }
    pos.needsUpdate = true;
    this.geometry.computeVertexNormals();
    if (closed) {
      const n = this.geometry.attributes.normal as THREE.BufferAttribute;
      const a = n.array as Float32Array;
      for (let j = 0; j < RR; j++) {
        const f = j * RC * 3, l = f + (RC - 1) * 3;
        for (let k = 0; k < 3; k++) a[f + k] = a[l + k] = (a[f + k] + a[l + k]) * 0.5;
      }
    }
  }
}
