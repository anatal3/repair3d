import * as THREE from 'three';

const V = THREE.Vector3;
const Q = THREE.Quaternion;
export type Ground = (x: number, z: number) => number;
type Bones = Record<string, THREE.Object3D>;

/** clips in which the feet carry the body on the ground */
export const STANDING = new Set(['idle', 'subtle', 'folded', 'hurt', 'listen', 'talk', 'lantern', 'bowPull', 'bowHold', 'bowRelease', 'walk', 'walkHurt', 'walkF', 'walkSlow', 'walkCare', 'help', 'reject', 'confused', 'nod', 'salute', 'polearm', 'interact']);

const TRACKED = ['spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r', 'ball_l', 'ball_r'];

export const worldPos = (o: THREE.Object3D) => new V().setFromMatrixPosition(o.matrixWorld);
export const worldQuat = (o: THREE.Object3D) => {
  const q = new Q();
  o.matrixWorld.decompose(new V(), q, new V());
  return q;
};
/** give a bone a world orientation (its parent must be up to date) */
export function setWorldQuat(bone: THREE.Object3D, q: THREE.Quaternion) {
  bone.quaternion.copy(worldQuat(bone.parent!).invert().multiply(q));
  bone.updateMatrixWorld(true);
}
export function turnWorld(bone: THREE.Object3D, axis: THREE.Vector3, angle: number) {
  setWorldQuat(bone, new Q().setFromAxisAngle(axis, angle).multiply(worldQuat(bone)));
}

/** Analytic two-bone IK: the middle joint (elbow / knee) bends toward `pole`. */
export function solveLimb(upper: THREE.Object3D, lower: THREE.Object3D, end: THREE.Object3D, target: THREE.Vector3, pole: THREE.Vector3) {
  const S = worldPos(upper), E = worldPos(lower), W = worldPos(end);
  const a = S.distanceTo(E), b = E.distanceTo(W);
  const u = target.clone().sub(S);
  const d = THREE.MathUtils.clamp(u.length(), Math.abs(a - b) + 0.02, (a + b) * 0.997);
  u.normalize();
  const cos = THREE.MathUtils.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
  const p = pole.clone().addScaledVector(u, -pole.dot(u));
  if (p.lengthSq() < 1e-8) return;
  p.normalize();
  const joint = S.clone().addScaledVector(u, a * cos).addScaledVector(p, a * Math.sqrt(1 - cos * cos));
  const goal = S.clone().addScaledVector(u, d);
  setWorldQuat(upper, new Q().setFromUnitVectors(E.sub(S).normalize(), joint.clone().sub(S).normalize()).multiply(worldQuat(upper)));
  const E2 = worldPos(lower), W2 = worldPos(end);
  setWorldQuat(lower, new Q().setFromUnitVectors(W2.sub(E2).normalize(), goal.sub(E2).normalize()).multiply(worldQuat(lower)));
}

interface Foot {
  /** horizontal correction that keeps the sole where it was planted */
  drift: THREE.Vector3;
  yaw: number;
  ball: THREE.Vector3;
  ankle: THREE.Vector3;
  heading: number;
  step: number;
}

/**
 * Turns raw clip poses into continuous body motion:
 *  1. inertial transitions: any discontinuity between two poses is spread over 0.35-0.85 s
 *  2. life: breathing, weight shifts and small head movements
 *  3. planted feet: no sliding, feet follow the terrain, and a real step when the body turns
 */
export class BodyMotion {
  static epoch = 0;
  /** call at every film cut: performers may be re-blocked between scenes */
  static cut() {
    BodyMotion.epoch++;
  }
  /** 0 = lifeless */
  life = 1;
  /** true while a fast movement (the release of the bow) must not be softened */
  snap = false;
  private epoch = -1;
  private yaw: number | null = null;
  private t = -1e9;
  private prev: THREE.Quaternion[] = [];
  private prev2: THREE.Quaternion[] = [];
  private out: THREE.Quaternion[] = [];
  private off: THREE.Quaternion[] = [];
  private hip = { p: new V(), p2: new V(), out: new V(), off: new V(), q: new Q(), qOut: new Q(), qOff: new Q() };
  private age = 9;
  private span = 0.4;
  private ik = 1;
  private sink = 0;
  private feet: Record<'l' | 'r', Foot>;
  private restBall: number;
  private restAnkle: number;

  constructor(private bones: Bones, private root: THREE.Object3D, private phase: number) {
    const foot = (): Foot => ({ drift: new V(), yaw: 0, ball: new V(), ankle: new V(), heading: 0, step: 0 });
    this.feet = { l: foot(), r: foot() };
    this.restBall = worldPos(bones.ball_l).y;
    this.restAnkle = worldPos(bones.foot_l).y;
    for (let i = 0; i < TRACKED.length; i++) for (const a of [this.prev, this.prev2, this.out, this.off]) a.push(new Q());
  }

  finish(time: number, standing: number, walking: number, ground: Ground) {
    const dt = time - this.t;
    const fresh = this.epoch !== BodyMotion.epoch || dt < 0 || dt > 1.2;
    this.epoch = BodyMotion.epoch;
    this.t = time;
    const wanted = this.root.rotation.y;
    this.root.updateMatrixWorld(true);
    this.transition(dt, fresh);
    this.live(time, standing, walking);
    this.plant(dt, fresh, standing, walking, ground);
    // a body cannot spin about its own axis in one frame; the feet turn into a new direction
    if (fresh || this.yaw === null) this.yaw = wanted;
    else {
      const d = Math.atan2(Math.sin(wanted - this.yaw), Math.cos(wanted - this.yaw));
      const max = (walking > 0.2 ? 2.6 : 3.4) * Math.min(0.1, Math.max(0, dt));
      this.yaw += THREE.MathUtils.clamp(d, -max, max);
    }
    this.root.rotation.y = this.yaw;
  }

  /* ------------------------------------------------------------------ 1. inertial transitions */
  private transition(dt: number, fresh: boolean) {
    const { bones, hip } = this;
    const target = TRACKED.map((n) => bones[n].quaternion.clone());
    const hp = worldPos(bones.pelvis), hq = worldQuat(bones.pelvis);
    if (fresh || hp.distanceTo(hip.p) > 1.2) {
      target.forEach((q, i) => {
        this.prev[i].copy(q);
        this.prev2[i].copy(q);
        this.out[i].copy(q);
      });
      hip.p.copy(hp);
      hip.p2.copy(hp);
      hip.out.copy(hp);
      hip.q.copy(hq);
      hip.qOut.copy(hq);
      this.age = 9;
      return;
    }
    if (dt > 0) {
      this.age += dt;
      // compare with the pose predicted from the last two frames: only true discontinuities stand out
      let worst = hip.q.angleTo(hq) * 0.8;
      const tmp = new Q();
      target.forEach((q, i) => {
        tmp.copy(this.prev[i]).multiply(this.prev2[i].clone().invert()).multiply(this.prev[i]);
        worst = Math.max(worst, Math.min(tmp.angleTo(q), this.prev[i].angleTo(q)));
      });
      const jumpP = hip.p.clone().multiplyScalar(2).sub(hip.p2).distanceTo(hp);
      if (!this.snap && (worst > 0.07 + dt * 2.2 || jumpP > 0.03 + dt * 0.8)) {
        target.forEach((q, i) => this.off[i].copy(this.out[i]).multiply(q.clone().invert()));
        hip.off.copy(hip.out).sub(hp);
        hip.qOff.copy(hip.qOut).multiply(hq.clone().invert());
        this.age = 0;
        this.span = THREE.MathUtils.clamp(0.34 + worst * 0.3 + jumpP * 0.6, 0.36, 0.9);
      }
      this.prev2.forEach((q, i) => q.copy(this.prev[i]));
      this.prev.forEach((q, i) => q.copy(target[i]));
      hip.p2.copy(hip.p);
      hip.p.copy(hp);
      hip.q.copy(hq);
    }
    const u = THREE.MathUtils.clamp(this.age / this.span, 0, 1);
    const w = 1 - u * u * u * (u * (u * 6 - 15) + 10);
    if (w > 0.0005) {
      const pelvis = bones.pelvis;
      const p = hp.clone().addScaledVector(hip.off, w);
      const local = pelvis.parent!.worldToLocal(p);
      pelvis.position.copy(local);
      setWorldQuat(pelvis, new Q().slerp(hip.qOff, w).multiply(hq));
      TRACKED.forEach((n, i) => bones[n].quaternion.copy(new Q().slerp(this.off[i], w).multiply(target[i])));
      this.root.updateMatrixWorld(true);
    }
    TRACKED.forEach((n, i) => this.out[i].copy(bones[n].quaternion));
    hip.out.copy(worldPos(bones.pelvis));
    hip.qOut.copy(worldQuat(bones.pelvis));
  }

  /* ------------------------------------------------------------------ 2. breathing and weight */
  private live(time: number, standing: number, walking: number) {
    if (this.life <= 0) return;
    const { bones, phase } = this;
    const k = this.life;
    const s = this.root.scale.x;
    const side = new V(1, 0, 0).applyQuaternion(this.root.quaternion);
    const fwd = new V(0, 0, 1).applyQuaternion(this.root.quaternion);
    const up = new V(0, 1, 0);
    const calm = standing * (1 - walking);
    const rate = 1.35 + (phase % 1) * 0.35;
    const breath = Math.sin(time * rate + phase);
    // slow wandering values, different for everyone
    const wander = (a: number, b: number) => Math.sin(time * a + phase * 3.1) * 0.62 + Math.sin(time * b + phase * 7.7) * 0.38;
    const weight = wander(0.37, 0.83) * calm;
    if (calm > 0.01) {
      const p = worldPos(bones.pelvis).addScaledVector(side, weight * 0.026 * s * k);
      p.y -= Math.abs(weight) * 0.007 * s;
      bones.pelvis.position.copy(bones.pelvis.parent!.worldToLocal(p));
      bones.pelvis.updateMatrixWorld(true);
      turnWorld(bones.pelvis, fwd, -weight * 0.035 * k);
      turnWorld(bones.spine_02, fwd, weight * 0.05 * k);
      turnWorld(bones.spine_01, up, wander(0.29, 0.61) * 0.035 * calm * k);
    }
    turnWorld(bones.spine_03, side, -breath * 0.016 * k);
    turnWorld(bones.clavicle_l, fwd, breath * 0.012 * k);
    turnWorld(bones.clavicle_r, fwd, -breath * 0.012 * k);
    turnWorld(bones.neck_01, side, breath * 0.012 * k);
    turnWorld(bones.Head, up, wander(0.47, 1.13) * 0.05 * k);
    turnWorld(bones.Head, side, wander(0.41, 0.97) * 0.025 * k);
  }

  /* ------------------------------------------------------------------ 3. feet */
  private plant(dt: number, fresh: boolean, standing: number, walking: number, ground: Ground) {
    const { bones, root } = this;
    const s = root.scale.x;
    const step = THREE.MathUtils.clamp(dt, 0, 0.2);
    this.ik = fresh ? standing : this.ik + THREE.MathUtils.clamp(standing - this.ik, -step * 3.2, step * 3.2);
    const sides = ['l', 'r'] as const;
    const fwd = new V(0, 0, 1).applyQuaternion(root.quaternion);
    const goals: { ankle: THREE.Vector3; q: THREE.Quaternion }[] = [];
    let low = 0;
    for (const n of sides) {
      const f = this.feet[n];
      const other = this.feet[n === 'l' ? 'r' : 'l'];
      const ankle = worldPos(bones[`foot_${n}`]), ball = worldPos(bones[`ball_${n}`]);
      const heading = Math.atan2(ball.x - ankle.x, ball.z - ankle.z);
      const hb = ball.y - root.position.y - this.restBall * s, ha = ankle.y - root.position.y - this.restAnkle * s;
      const contact = Math.min(hb, ha) < (walking > 0.3 ? 0.028 : 0.07) * s;
      if (fresh || this.ik < 0.02) {
        f.drift.set(0, 0, 0);
        f.yaw = 0;
        f.step = 0;
      } else if (standing < 0.05) {
        // leaving the ground (climbing, kneeling): let the correction fade instead of dropping it
        const k = Math.exp(-step * 7);
        f.drift.multiplyScalar(k);
        f.yaw *= k;
        f.step = 0;
      } else if (dt > 0) {
        if (f.step > 0) {
          f.step = Math.max(0, f.step - step / 0.55);
          const k = Math.exp(-step * 6.5);
          f.drift.multiplyScalar(k);
          f.yaw *= k;
        } else if (contact) {
          // cancel whatever the clip or the blocking moved the sole by
          const d = hb <= ha ? ball.clone().sub(f.ball) : ankle.clone().sub(f.ankle);
          d.y = 0;
          if (d.length() < 0.5) f.drift.sub(d);
          let dy = heading - f.heading;
          dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          f.yaw -= dy;
          const far = f.drift.length() > THREE.MathUtils.lerp(0.13, 0.32, Math.min(1, walking * 2)) * s || Math.abs(f.yaw) > 0.5;
          if (far && other.step < 0.35) f.step = 1;
          if (f.drift.length() > 0.5 * s) f.drift.setLength(0.5 * s);
        } else {
          const k = Math.exp(-step * 8);
          f.drift.multiplyScalar(k);
          f.yaw *= k;
        }
      }
      f.ball.copy(ball);
      f.ankle.copy(ankle);
      f.heading = heading;
      const at = ball.clone().add(f.drift);
      const e = 0.12;
      const g = ground(at.x, at.z);
      const rise = THREE.MathUtils.clamp(g - root.position.y, -0.55, 0.55);
      const lift = Math.sin(Math.PI * (1 - f.step)) * (f.step > 0 ? 0.075 * s : 0);
      const goal = ankle.clone().add(f.drift);
      goal.y += rise + lift;
      // sole follows the slope while it carries weight
      const n3 = new V(ground(at.x - e, at.z) - ground(at.x + e, at.z), 2 * e, ground(at.x, at.z - e) - ground(at.x, at.z + e)).normalize();
      const tilt = new Q().slerp(new Q().setFromUnitVectors(new V(0, 1, 0), n3), contact ? 0.85 : 0.35);
      const q = tilt.multiply(new Q().setFromAxisAngle(new V(0, 1, 0), f.yaw)).multiply(worldQuat(bones[`foot_${n}`]));
      goals.push({ ankle: goal, q });
      low = Math.min(low, rise);
    }
    const want = low * 0.85;
    this.sink = fresh ? want : this.sink + (want - this.sink) * (1 - Math.exp(-step * 7));
    if (this.ik < 0.01) return;
    if (Math.abs(this.sink) > 0.002) {
      const p = worldPos(bones.pelvis);
      p.y += this.sink * this.ik;
      bones.pelvis.position.copy(bones.pelvis.parent!.worldToLocal(p));
      bones.pelvis.updateMatrixWorld(true);
    }
    sides.forEach((n, i) => {
      const th = bones[`thigh_${n}`], ca = bones[`calf_${n}`], ft = bones[`foot_${n}`];
      const H = worldPos(th), K = worldPos(ca), A = worldPos(ft);
      const line = A.clone().sub(H).normalize();
      const pole = K.sub(H);
      pole.addScaledVector(line, -pole.dot(line)).addScaledVector(fwd, 0.03 * s);
      const q0 = worldQuat(ft);
      solveLimb(th, ca, ft, A.lerp(goals[i].ankle, this.ik), pole);
      setWorldQuat(ft, q0.slerp(goals[i].q, this.ik));
    });
  }
}

/* -------------------------------------------------------------------------------- simulated skirt */
/** Closed, pleated cloth hanging from the waist. Collides with the legs and the ground. */
export class Skirt {
  readonly mesh: THREE.Mesh;
  private cols = 26;
  private rows: number;
  private anchors: THREE.Vector3[] = [];
  // flat arrays: this solver runs for every dressed person on every frame
  private P: Float32Array;
  private O: Float32Array;
  private A: Int32Array;
  private L: Float32Array;
  private t = -1e9;
  private epoch = -1;

  /** bind pose must be active; `hem` is the bind-space height of the lower edge */
  constructor(private bones: Bones, private root: THREE.Object3D, mat: THREE.Material, hem: number, flare: number, private scale: number) {
    const waist = worldPos(bones.spine_01), pelvis = worldPos(bones.pelvis);
    const top = waist.y - 0.015;
    this.rows = Math.max(6, Math.round((top - hem) / 0.075));
    const { cols, rows } = this;
    const inv = bones.pelvis.matrixWorld.clone().invert();
    const shape: THREE.Vector3[] = [];
    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      for (let c = 0; c < cols; c++) {
        const a = (c / cols) * Math.PI * 2;
        const rx = THREE.MathUtils.lerp(0.168, flare, Math.pow(v, 0.55)), rz = THREE.MathUtils.lerp(0.142, flare * 0.86, Math.pow(v, 0.55));
        const p = new V(Math.sin(a) * rx, top - v * (top - hem), pelvis.z + 0.012 + Math.cos(a) * rz);
        shape.push(p);
        if (r === 0) this.anchors.push(p.clone().applyMatrix4(inv));
      }
    }
    this.P = new Float32Array(shape.length * 3);
    this.O = new Float32Array(shape.length * 3);
    const pairs: number[] = [], lens: number[] = [];
    const id = (c: number, r: number) => r * cols + ((c + cols) % cols);
    for (let r = 0; r <= rows; r++)
      for (let c = 0; c < cols; c++)
        for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [-1, 1], [0, 2], [2, 0]]) {
          if (r + dr > rows || (r === 0 && dr === 0)) continue;
          const i = id(c, r), j = id(c + dc, r + dr);
          pairs.push(i, j);
          lens.push(shape[i].distanceTo(shape[j]) * (dr === 0 ? 1.12 : 1) * scale);
        }
    this.A = Int32Array.from(pairs);
    this.L = Float32Array.from(lens);
    const geo = new THREE.BufferGeometry();
    const n = (cols + 1) * (rows + 1);
    const uv: number[] = [], idx: number[] = [];
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) uv.push((c / cols) * 4, 1 - r / rows);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const a = r * (cols + 1) + c, b = a + cols + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  update(time: number, wind: THREE.Vector3, ground: Ground) {
    const { cols, rows, bones, scale, P, O, A, L } = this;
    const M = bones.pelvis.matrixWorld;
    const dt = time - this.t;
    if (dt === 0) return;
    let steps = Math.min(5, Math.max(1, Math.round(dt * 60)));
    const n = cols * (rows + 1);
    const v = new V();
    if (dt < 0 || dt > 1.2 || this.epoch !== BodyMotion.epoch) {
      const c0 = worldPos(bones.pelvis);
      for (let i = 0; i < n; i++) {
        const r = Math.floor(i / cols), k = i * 3;
        v.copy(this.anchors[i % cols]).applyMatrix4(M);
        const ox = v.x - c0.x, oz = v.z - c0.z, push = ((r / rows) * 0.13 * scale) / (Math.hypot(ox, oz) || 1);
        P[k] = O[k] = v.x + ox * push;
        P[k + 1] = O[k + 1] = v.y - r * 0.075 * scale;
        P[k + 2] = O[k + 2] = v.z + oz * push;
      }
      steps = 20;
    }
    this.epoch = BodyMotion.epoch;
    this.t = time;
    const from = P.slice(0, cols * 3), to = new Float32Array(cols * 3);
    this.anchors.forEach((a, i) => v.copy(a).applyMatrix4(M).toArray(to, i * 3));
    // leg capsules: ax ay az dx dy dz 1/len2 radius
    const C: number[] = [];
    for (const [a, b, r] of [['thigh_l', 'calf_l', 0.122], ['thigh_r', 'calf_r', 0.122], ['calf_l', 'foot_l', 0.09], ['calf_r', 'foot_r', 0.09]] as const) {
      const p = worldPos(bones[a]), q = worldPos(bones[b]).sub(p);
      C.push(p.x, p.y, p.z, q.x, q.y, q.z, 1 / q.lengthSq(), r * scale);
    }
    const floor = ground(this.root.position.x, this.root.position.z) + 0.02;
    const h2 = 1 / 3600;
    for (let s = 1; s <= steps; s++) {
      for (let i = 0; i < cols * 3; i++) P[i] = from[i] + ((to[i] - from[i]) * s) / steps;
      const tt = time - (steps - s) / 60;
      for (let i = cols; i < n; i++) {
        const k = i * 3, g = (0.45 + 0.55 * Math.sin(tt * 2.1 + (i % cols) * 0.6 + i * 0.05)) * 0.5 * h2;
        let dx = (P[k] - O[k]) * 0.94, dy = (P[k + 1] - O[k + 1]) * 0.94, dz = (P[k + 2] - O[k + 2]) * 0.94;
        const m = dx * dx + dy * dy + dz * dz;
        if (m > 0.02) { const q = 0.14 / Math.sqrt(m); dx *= q; dy *= q; dz *= q; }
        O[k] = P[k]; O[k + 1] = P[k + 1]; O[k + 2] = P[k + 2];
        P[k] += dx + wind.x * g;
        P[k + 1] += dy + wind.y * g - 9 * h2;
        P[k + 2] += dz + wind.z * g;
      }
      for (let it = 0; it < 2; it++) {
        for (let q = 0; q < L.length; q++) {
          const ia = A[q * 2], ib = A[q * 2 + 1], a = ia * 3, b = ib * 3;
          const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2];
          const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
          // cloth resists stretching strongly and compression weakly, which is what makes folds
          const k = ((l - L[q]) / l) * (l > L[q] ? 1 : 0.35);
          const w1 = ia < cols ? 0 : 0.5, w2 = ia < cols ? 1 : 0.5;
          P[a] += dx * k * w1; P[a + 1] += dy * k * w1; P[a + 2] += dz * k * w1;
          P[b] -= dx * k * w2; P[b + 1] -= dy * k * w2; P[b + 2] -= dz * k * w2;
        }
        for (let k = cols * 3; k < n * 3; k += 3) {
          for (let c = 0; c < 32; c += 8) {
            const px = P[k] - C[c], py = P[k + 1] - C[c + 1], pz = P[k + 2] - C[c + 2];
            let u = (px * C[c + 3] + py * C[c + 4] + pz * C[c + 5]) * C[c + 6];
            u = u < 0 ? 0 : u > 1 ? 1 : u;
            const ex = px - C[c + 3] * u, ey = py - C[c + 4] * u, ez = pz - C[c + 5] * u;
            const l2 = ex * ex + ey * ey + ez * ez, r = C[c + 7];
            if (l2 < r * r && l2 > 1e-9) {
              const q = r / Math.sqrt(l2) - 1;
              P[k] += ex * q; P[k + 1] += ey * q; P[k + 2] += ez * q;
            }
          }
          if (P[k + 1] < floor) {
            P[k + 1] = O[k + 1] = floor;
            O[k] += (P[k] - O[k]) * 0.5; // friction
            O[k + 2] += (P[k + 2] - O[k + 2]) * 0.5;
          }
        }
      }
    }
    const pa = this.mesh.geometry.attributes.position as THREE.BufferAttribute, na = this.mesh.geometry.attributes.normal as THREE.BufferAttribute;
    const op = pa.array as Float32Array, on = na.array as Float32Array;
    const at = (r: number, c: number) => (r * cols + ((c + cols) % cols)) * 3;
    for (let r = 0; r <= rows; r++)
      for (let c = 0; c <= cols; c++) {
        const k = at(r, c), o = (r * (cols + 1) + c) * 3;
        op[o] = P[k]; op[o + 1] = P[k + 1]; op[o + 2] = P[k + 2];
        // smooth normal from the neighbours; wraps around, so there is no seam
        const l = at(r, c - 1), e = at(r, c + 1), t = at(Math.max(0, r - 1), c), b = at(Math.min(rows, r + 1), c);
        const ax = P[e] - P[l], ay = P[e + 1] - P[l + 1], az = P[e + 2] - P[l + 2];
        const bx = P[t] - P[b], by = P[t + 1] - P[b + 1], bz = P[t + 2] - P[b + 2];
        const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, m = Math.hypot(nx, ny, nz) || 1;
        on[o] = nx / m; on[o + 1] = ny / m; on[o + 2] = nz / m;
      }
    pa.needsUpdate = na.needsUpdate = true;
  }
}
