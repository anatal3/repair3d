import * as THREE from 'three';

/** Radius of a body part around a vertical axis, measured from its vertices (model space). */
export class Profile {
  private bins: Float32Array;
  private static NA = 40;
  private static NY = 16;

  constructor(clouds: (THREE.BufferAttribute | THREE.InterleavedBufferAttribute)[], readonly cz: number, private y0: number, private y1: number, maxR = 0.25) {
    const na = Profile.NA, ny = Profile.NY;
    const bins = new Float32Array(na * ny);
    const step = (y1 - y0) / (ny - 1);
    for (const c of clouds)
      for (let i = 0; i < c.count; i++) {
        const b = Math.round((c.getY(i) - y0) / step);
        if (b < 0 || b >= ny) continue;
        const x = c.getX(i), z = c.getZ(i) - cz;
        const r = Math.hypot(x, z);
        if (r > maxR) continue;
        const a = Math.round((Math.atan2(x, z) / (Math.PI * 2)) * na);
        for (let d = -1; d <= 1; d++) {
          const k = b * na + ((a + d + na * 2) % na);
          if (r > bins[k]) bins[k] = r;
        }
      }
    // fill holes from the neighbours, then soften without ever going under the surface
    const at = (a: number, b: number) => bins[b * na + ((a + na) % na)];
    for (let pass = 0; pass < 30; pass++) {
      let empty = 0;
      const next = bins.slice();
      for (let b = 0; b < ny; b++)
        for (let a = 0; a < na; a++) {
          if (at(a, b)) continue;
          const v = Math.max(at(a - 1, b), at(a + 1, b), b > 0 ? at(a, b - 1) : 0, b < ny - 1 ? at(a, b + 1) : 0);
          if (v) next[b * na + a] = v;
          else empty++;
        }
      bins.set(next);
      if (!empty) break;
    }
    this.bins = bins.slice();
    for (let b = 0; b < ny; b++)
      for (let a = 0; a < na; a++) this.bins[b * na + a] = Math.max(at(a, b), (at(a - 1, b) + at(a, b) * 2 + at(a + 1, b)) / 4);
  }

  /** radius at angle `theta` (0 = front, +Z) and model height `y` */
  r(theta: number, y: number): number {
    const na = Profile.NA, ny = Profile.NY;
    const u = ((theta / (Math.PI * 2)) * na + na * 4) % na;
    const v = THREE.MathUtils.clamp(((y - this.y0) / (this.y1 - this.y0)) * (ny - 1), 0, ny - 1);
    const a = Math.floor(u), b = Math.floor(v), fu = u - a, fv = v - b;
    const get = (i: number, j: number) => this.bins[Math.min(ny - 1, j) * na + (i % na)];
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(get(a, b), get(a + 1, b), fu), THREE.MathUtils.lerp(get(a, b + 1), get(a + 1, b + 1), fu), fv) || 0.1;
  }
}
