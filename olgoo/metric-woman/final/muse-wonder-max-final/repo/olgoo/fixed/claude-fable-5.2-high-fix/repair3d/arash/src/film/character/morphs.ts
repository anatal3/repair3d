import * as THREE from 'three';
import { Face } from './shading';

/** morph target order shared by every face mesh */
export const MORPH = { worry: 0, resolve: 1, blink: 2, speak: 3, nose: 4, jaw: 5 } as const;
export const MORPH_COUNT = 6;

const { clamp, smoothstep } = THREE.MathUtils;
/** smoothstep that also works with falling edges */
const ramp = (x: number, a: number, b: number) => (a < b ? smoothstep(x, a, b) : 1 - smoothstep(x, b, a));

/** model-space displacement of the point `p` for every morph target */
export function faceDelta(kind: 'brow' | 'skin', p: THREE.Vector3, face: Face, out: THREE.Vector3[]): THREE.Vector3[] {
  for (const v of out) v.set(0, 0, 0);
  const { eyeX, eyeY, eyeZ } = face;
  const ax = Math.abs(p.x), side = Math.sign(p.x);
  if (kind === 'brow') {
    const inner = clamp(1 - (ax - 0.008) / 0.045, 0, 1);
    out[MORPH.worry].y = inner * 0.011 - (1 - inner) * 0.004;
    out[MORPH.resolve].y = -inner * 0.008 + (1 - inner) * 0.002;
    out[MORPH.blink].y = -0.001;
    return out;
  }
  const mouthY = eyeY - 0.072;
  const mc = Math.hypot(ax - 0.024, p.y - mouthY);
  if (p.z > eyeZ - 0.03 && mc < 0.022) out[MORPH.worry].y = -0.007 * (1 - mc / 0.022);
  // blink: slide the upper lid down over the eye
  const ex = (ax - eyeX) / 0.022, ey = p.y - eyeY;
  if (p.z > eyeZ - 0.02 && Math.abs(ex) < 1 && ey > -0.002 && ey < 0.02) {
    const f = (1 - ex * ex) * clamp(1 - (ey - 0.008) / 0.012, 0, 1);
    out[MORPH.blink].set(0, -(ey + 0.004) * f, 0.0035 * f);
  }
  // speaking: the jaw and lower lip drop
  const jawW = ramp(p.y, mouthY, mouthY - 0.006) * ramp(p.y, eyeY - 0.15, eyeY - 0.125) * ramp(p.z, eyeZ - 0.075, eyeZ - 0.04) * ramp(ax, 0.05, 0.024);
  out[MORPH.speak].set(0, -0.0065 * jawW, -0.0012 * jawW);
  // per person shape: width of the nose and of the jaw
  const nose = Math.exp(-((ax / 0.016) ** 2 + ((p.y - (eyeY - 0.03)) / 0.018) ** 2)) * ramp(p.z, eyeZ - 0.02, eyeZ);
  out[MORPH.nose].set(side * 0.0028 * nose, 0, 0.0035 * nose);
  const jaw = ramp(p.y, eyeY - 0.045, eyeY - 0.085) * ramp(p.y, eyeY - 0.16, eyeY - 0.13) * ramp(ax, 0.02, 0.05);
  out[MORPH.jaw].set(side * 0.0045 * jaw, 0, 0);
  return out;
}

const done = new WeakSet<THREE.BufferGeometry>();

/** Adds the relative morph targets to a refined face mesh (needs `aBind`). `D` maps geometry to model space. */
export function addFaceMorphs(geo: THREE.BufferGeometry, kind: 'brow' | 'skin', face: Face, D: THREE.Matrix4): void {
  if (done.has(geo)) return;
  done.add(geo);
  const inv = new THREE.Matrix3().setFromMatrix4(D).invert();
  const bind = geo.attributes.aBind;
  const n = bind.count;
  const targets = Array.from({ length: MORPH_COUNT }, () => new Float32Array(n * 3));
  const p = new THREE.Vector3();
  const out = targets.map(() => new THREE.Vector3());
  for (let i = 0; i < n; i++) {
    faceDelta(kind, p.fromBufferAttribute(bind, i), face, out);
    out.forEach((d, t) => d.applyMatrix3(inv).toArray(targets[t], i * 3));
  }
  geo.morphTargetsRelative = true;
  geo.morphAttributes.position = targets.map((a) => new THREE.BufferAttribute(a, 3));
}
