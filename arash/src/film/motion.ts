import * as THREE from 'three';
import { Drape } from './character/drape';

const V = THREE.Vector3;
const Q = THREE.Quaternion;
export type Ground = (x: number, z: number) => number;
type Bones = Record<string, THREE.Object3D>;

/** clips in which the feet carry the body upright on the ground */
export const STANDING = new Set([
  'idle', 'subtle', 'folded', 'hurt', 'listen', 'talk', 'lantern',
  'bowPull', 'bowHold', 'bowRelease', 'walk', 'walkHurt', 'walkF',
  'walkSlow', 'walkCare', 'help', 'reject', 'confused', 'nod',
  'salute', 'polearm', 'interact',
]);

/** non-standing clips whose knees / feet / seat must still rest squarely on the terrain */
export const GROUNDED_LOW = new Set(['kneel', 'tiredKneel', 'tired', 'pray', 'cry', 'crouch', 'sit', 'meditate']);

const TRACKED = [
  'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head',
  'clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r',
  'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r', 'ball_l', 'ball_r',
];

/* ---------------- reusable scratch math objects (zero per-frame GC allocations) ---------------- */
const _v0 = new V(), _v1 = new V(), _v2 = new V(), _v3 = new V(), _v4 = new V();
const _v5 = new V(), _v6 = new V(), _v7 = new V(), _v8 = new V();
const _q0 = new Q(), _q1 = new Q(), _q2 = new Q(), _q3 = new Q(), _q4 = new Q(), _q5 = new Q();
const _up = new V(0, 1, 0);
const _idQ = new Q();

/** reads world position into `out` (allocates only if omitted) */
export const worldPos = (o: THREE.Object3D, out = new V()): THREE.Vector3 => out.setFromMatrixPosition(o.matrixWorld);

/** reads world quaternion into `out` (allocates only if omitted) */
export const worldQuat = (o: THREE.Object3D, out = new Q()): THREE.Quaternion => {
  o.matrixWorld.decompose(_v7, out, _v8);
  return out;
};

/** give a bone a world orientation (its parent must be up to date) */
export function setWorldQuat(bone: THREE.Object3D, q: THREE.Quaternion) {
  worldQuat(bone.parent!, _q5).invert().multiply(q);
  bone.quaternion.copy(_q5);
  bone.updateMatrixWorld(true);
}

export function turnWorld(bone: THREE.Object3D, axis: THREE.Vector3, angle: number) {
  if (Math.abs(angle) < 1e-6) return;
  _q4.setFromAxisAngle(axis, angle).multiply(worldQuat(bone, _q3));
  setWorldQuat(bone, _q4);
}

/** Analytic two-bone IK: the middle joint (elbow / knee) bends toward `pole`. Zero allocations. */
export function solveLimb(upper: THREE.Object3D, lower: THREE.Object3D, end: THREE.Object3D, target: THREE.Vector3, pole: THREE.Vector3) {
  const S = worldPos(upper, _v0);
  const E = worldPos(lower, _v1);
  const W = worldPos(end, _v2);
  const a = S.distanceTo(E);
  const b = E.distanceTo(W);
  if (a < 1e-4 || b < 1e-4) return;

  const u = _v3.subVectors(target, S);
  const rawD = u.length();
  const d = THREE.MathUtils.clamp(rawD, Math.abs(a - b) + 0.02, (a + b) * 0.996);
  if (rawD < 1e-6) return;
  u.divideScalar(rawD);

  const cos = THREE.MathUtils.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
  const p = _v4.copy(pole).addScaledVector(u, -pole.dot(u));
  if (p.lengthSq() < 1e-8) return;
  p.normalize();

  const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  // joint target
  const joint = _v5.copy(S).addScaledVector(u, a * cos).addScaledVector(p, a * sin);
  // end target
  const goal = _v6.copy(S).addScaledVector(u, d);

  // rotate upper bone
  _v7.subVectors(E, S).normalize();
  _v8.subVectors(joint, S).normalize();
  _q0.setFromUnitVectors(_v7, _v8).multiply(worldQuat(upper, _q1));
  setWorldQuat(upper, _q0);

  // rotate lower bone
  const E2 = worldPos(lower, _v1);
  const W2 = worldPos(end, _v2);
  _v7.subVectors(W2, E2).normalize();
  _v8.subVectors(goal, E2).normalize();
  _q0.setFromUnitVectors(_v7, _v8).multiply(worldQuat(lower, _q1));
  setWorldQuat(lower, _q0);
}

interface Foot {
  /** horizontal correction that keeps the sole where it was planted */
  drift: THREE.Vector3;
  yaw: number;
  ball: THREE.Vector3;
  ankle: THREE.Vector3;
  normal: THREE.Vector3;
  heading: number;
  step: number;
  goalAnkle: THREE.Vector3;
  goalQ: THREE.Quaternion;
}

/**
 * Turns raw clip poses into continuous, grounded, lifelike body motion:
 *  1. inertial transitions: smooths discontinuities between poses over 0.32–0.85 s
 *  2. organic life: asymmetric breathing, hip weight shifts, relaxed shoulder/arm counter-motion, locomotion twist
 *  3. rock-solid grounding: planted feet with zero hovering/sliding, terrain-slope alignment, natural pivot steps,
 *     AND knee/foot grounding for kneeling/crouching/sitting poses so no character ever floats in mid-air!
 */
export class BodyMotion {
  static epoch = 0;
  /** call at every film cut: performers may be re-blocked between scenes */
  static cut() {
    BodyMotion.epoch++;
  }
  /** 0 = lifeless */
  life = 1;
  /** true while a fast movement (e.g. bow release) must not be softened */
  snap = false;
  private epoch = -1;
  private yaw: number | null = null;
  private t = -1e9;
  private prev: THREE.Quaternion[] = [];
  private prev2: THREE.Quaternion[] = [];
  private out: THREE.Quaternion[] = [];
  private off: THREE.Quaternion[] = [];
  private targetBuf: THREE.Quaternion[] = [];
  private hip = { p: new V(), p2: new V(), out: new V(), off: new V(), q: new Q(), qOut: new Q(), qOff: new Q() };
  private age = 9;
  private span = 0.4;
  private ik = 1;
  private sink = 0;
  private feet: Record<'l' | 'r', Foot>;
  private restBall: number;
  private restAnkle: number;
  private thighLen: number;
  private calfLen: number;

  constructor(private bones: Bones, private root: THREE.Object3D, private phase: number) {
    const foot = (): Foot => ({
      drift: new V(), yaw: 0, ball: new V(), ankle: new V(), normal: new V(0, 1, 0),
      heading: 0, step: 0, goalAnkle: new V(), goalQ: new Q(),
    });
    this.feet = { l: foot(), r: foot() };
    const th = worldPos(bones.thigh_l, _v0).clone();
    const ca = worldPos(bones.calf_l, _v1).clone();
    const ft = worldPos(bones.foot_l, _v2).clone();
    const bl = worldPos(bones.ball_l, _v3).clone();
    this.restBall = Math.max(0.012, bl.y);
    this.restAnkle = Math.max(0.055, ft.y);
    this.thighLen = th.distanceTo(ca);
    this.calfLen = ca.distanceTo(ft);
    for (let i = 0; i < TRACKED.length; i++) {
      this.prev.push(new Q());
      this.prev2.push(new Q());
      this.out.push(new Q());
      this.off.push(new Q());
      this.targetBuf.push(new Q());
    }
  }

  finish(time: number, standing: number, walking: number, ground: Ground, lowGround = 0) {
    const dt = time - this.t;
    const fresh = this.epoch !== BodyMotion.epoch || dt < 0 || dt > 1.2;
    this.epoch = BodyMotion.epoch;
    this.t = time;
    const wanted = this.root.rotation.y;

    // smooth heading inertia BEFORE planting feet so steps pivot naturally into turns
    if (fresh || this.yaw === null) {
      this.yaw = wanted;
    } else if (dt > 0) {
      const d = Math.atan2(Math.sin(wanted - this.yaw), Math.cos(wanted - this.yaw));
      const clampedDt = Math.min(0.1, dt);
      const maxRate = (walking > 0.2 ? 3.0 : 3.6) * clampedDt;
      const eased = d * (1 - Math.exp(-clampedDt * (walking > 0.2 ? 7.5 : 6.0)));
      this.yaw += THREE.MathUtils.clamp(eased, -maxRate, maxRate);
    }
    this.root.rotation.y = this.yaw;
    this.root.updateMatrixWorld(true);

    this.transition(dt, fresh);
    this.live(time, standing, walking);
    this.plant(dt, fresh, standing, walking, ground, lowGround);
  }

  /* ------------------------------------------------------------------ 1. inertial transitions */
  private transition(dt: number, fresh: boolean) {
    const { bones, hip, targetBuf } = this;
    for (let i = 0; i < TRACKED.length; i++) targetBuf[i].copy(bones[TRACKED[i]].quaternion);
    const hp = worldPos(bones.pelvis, _v0);
    const hq = worldQuat(bones.pelvis, _q0);

    if (fresh || hp.distanceTo(hip.p) > 1.2) {
      for (let i = 0; i < TRACKED.length; i++) {
        const q = targetBuf[i];
        this.prev[i].copy(q);
        this.prev2[i].copy(q);
        this.out[i].copy(q);
      }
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
      let worst = hip.q.angleTo(hq) * 0.8;
      for (let i = 0; i < TRACKED.length; i++) {
        const q = targetBuf[i];
        _q1.copy(this.prev2[i]).invert();
        _q2.copy(this.prev[i]).multiply(_q1).multiply(this.prev[i]);
        worst = Math.max(worst, Math.min(_q2.angleTo(q), this.prev[i].angleTo(q)));
      }
      const jumpP = _v1.copy(hip.p).multiplyScalar(2).sub(hip.p2).distanceTo(hp);
      if (!this.snap && (worst > 0.065 + dt * 2.1 || jumpP > 0.028 + dt * 0.75)) {
        for (let i = 0; i < TRACKED.length; i++) {
          _q1.copy(targetBuf[i]).invert();
          this.off[i].copy(this.out[i]).multiply(_q1);
        }
        hip.off.copy(hip.out).sub(hp);
        _q1.copy(hq).invert();
        hip.qOff.copy(hip.qOut).multiply(_q1);
        this.age = 0;
        this.span = THREE.MathUtils.clamp(0.32 + worst * 0.28 + jumpP * 0.55, 0.34, 0.85);
      }
      for (let i = 0; i < TRACKED.length; i++) {
        this.prev2[i].copy(this.prev[i]);
        this.prev[i].copy(targetBuf[i]);
      }
      hip.p2.copy(hip.p);
      hip.p.copy(hp);
      hip.q.copy(hq);
    }

    const u = THREE.MathUtils.clamp(this.age / this.span, 0, 1);
    const w = 1 - u * u * u * (u * (u * 6 - 15) + 10);
    if (w > 0.0005) {
      const pelvis = bones.pelvis;
      _v2.copy(hp).addScaledVector(hip.off, w);
      pelvis.parent!.worldToLocal(_v2);
      pelvis.position.copy(_v2);
      _q1.copy(_idQ).slerp(hip.qOff, w).multiply(hq);
      setWorldQuat(pelvis, _q1);
      for (let i = 0; i < TRACKED.length; i++) {
        _q1.copy(_idQ).slerp(this.off[i], w).multiply(targetBuf[i]);
        bones[TRACKED[i]].quaternion.copy(_q1);
      }
      this.root.updateMatrixWorld(true);
    }
    for (let i = 0; i < TRACKED.length; i++) this.out[i].copy(bones[TRACKED[i]].quaternion);
    worldPos(bones.pelvis, hip.out);
    worldQuat(bones.pelvis, hip.qOut);
  }

  /* ------------------------------------------------------------------ 2. organic breathing, weight & locomotion polish */
  private live(time: number, standing: number, walking: number) {
    if (this.life <= 0) return;
    const { bones, phase } = this;
    const k = this.life;
    const s = this.root.scale.x;
    const side = _v0.set(1, 0, 0).applyQuaternion(this.root.quaternion);
    const fwd = _v1.set(0, 0, 1).applyQuaternion(this.root.quaternion);
    const calm = standing * (1 - walking);
    const rate = 1.28 + (phase % 1) * 0.34;
    // organic inhale/exhale curve (slightly fuller chest hold than a pure sine)
    const rawBreath = 0.5 + 0.5 * Math.sin(time * rate + phase);
    const breath = (Math.pow(rawBreath, 1.35) * 2 - 1) * (1 + walking * 0.35);
    const wander = (a: number, b: number) =>
      Math.sin(time * a + phase * 3.1) * 0.62 + Math.sin(time * b + phase * 7.7) * 0.38;

    const weight = wander(0.35, 0.79) * calm;
    if (calm > 0.01) {
      const p = worldPos(bones.pelvis, _v2).addScaledVector(side, weight * 0.028 * s * k);
      p.y -= Math.abs(weight) * 0.008 * s * k;
      bones.pelvis.parent!.worldToLocal(p);
      bones.pelvis.position.copy(p);
      bones.pelvis.updateMatrixWorld(true);
      turnWorld(bones.pelvis, fwd, -weight * 0.036 * k);
      turnWorld(bones.spine_01, _up, wander(0.27, 0.59) * 0.038 * calm * k);
      turnWorld(bones.spine_02, fwd, weight * 0.052 * k);
      // subtle relaxed arm/shoulder micro-sway so standing characters never look like statues
      const armBreath = Math.sin(time * rate + phase - 0.55) * 0.016 * calm * k;
      turnWorld(bones.upperarm_l, fwd, armBreath);
      turnWorld(bones.upperarm_r, fwd, -armBreath);
    }

    // subtle locomotion torso counter-twist & forward momentum lean while walking
    if (walking > 0.05) {
      const strideTwist = Math.sin(time * 5.2 + phase) * 0.045 * walking * k;
      turnWorld(bones.spine_01, side, 0.035 * walking * k);
      turnWorld(bones.spine_02, _up, strideTwist);
      turnWorld(bones.spine_03, _up, strideTwist * 0.6);
    }

    // chest expansion & shoulder rise on inhale
    turnWorld(bones.spine_02, side, -breath * 0.012 * k);
    turnWorld(bones.spine_03, side, -breath * 0.02 * k);
    turnWorld(bones.clavicle_l, fwd, breath * 0.014 * k);
    turnWorld(bones.clavicle_r, fwd, -breath * 0.014 * k);
    turnWorld(bones.neck_01, side, breath * 0.014 * k);
    // natural living head micro-motion
    turnWorld(bones.Head, _up, wander(0.43, 1.07) * 0.055 * k);
    turnWorld(bones.Head, side, wander(0.39, 0.91) * 0.028 * k);
  }

  /* ------------------------------------------------------------------ 3. rock-solid terrain grounding & foot IK */
  private plant(dt: number, fresh: boolean, standing: number, walking: number, ground: Ground, lowGround: number) {
    const { bones, root } = this;
    const s = root.scale.x;
    const step = THREE.MathUtils.clamp(dt, 0, 0.2);
    this.ik = fresh ? standing : this.ik + THREE.MathUtils.clamp(standing - this.ik, -step * 3.8, step * 3.8);

    // Compute low-pose grounding drop whenever a non-standing grounded clip is active (kneel, tiredKneel, tired, pray, cry, crouch, sit)
    let lowSink = 0;
    const lowW = (1 - this.ik) * lowGround;
    if (lowW > 0.01) {
      const floor = ground(root.position.x, root.position.z);
      let lowest = worldPos(bones.pelvis, _v0).y - 0.11 * s;
      for (const n of ['ball_l', 'ball_r'] as const) {
        const by = worldPos(bones[n], _v0).y - this.restBall * s;
        if (by < lowest) lowest = by;
      }
      for (const n of ['foot_l', 'foot_r'] as const) {
        const fy = worldPos(bones[n], _v0).y - 0.032 * s;
        if (fy < lowest) lowest = fy;
      }
      for (const n of ['calf_l', 'calf_r'] as const) {
        const ky = worldPos(bones[n], _v0).y - 0.055 * s;
        if (ky < lowest) lowest = ky;
      }
      lowSink = THREE.MathUtils.clamp((floor - lowest) * lowW, -1.15 * s, 0.45 * s);
    }

    if (this.ik < 0.02) {
      this.sink = fresh ? lowSink : this.sink + (lowSink - this.sink) * (1 - Math.exp(-step * 12));
      if (Math.abs(this.sink) > 0.0015) {
        const p = worldPos(bones.pelvis, _v0);
        p.y += this.sink;
        bones.pelvis.parent!.worldToLocal(p);
        bones.pelvis.position.copy(p);
        bones.pelvis.updateMatrixWorld(true);
      }
      return;
    }

    const sides = ['l', 'r'] as const;
    const fwd = _v6.set(0, 0, 1).applyQuaternion(root.quaternion).clone();
    let minRise = 0;
    let maxHover = Infinity;
    const maxReach = (this.thighLen + this.calfLen) * s * 0.975;

    for (const n of sides) {
      const f = this.feet[n];
      const other = this.feet[n === 'l' ? 'r' : 'l'];
      const ankle = worldPos(bones[`foot_${n}`], _v0);
      const ball = worldPos(bones[`ball_${n}`], _v1);
      const heading = Math.atan2(ball.x - ankle.x, ball.z - ankle.z);
      const hb = ball.y - root.position.y - this.restBall * s;
      const ha = ankle.y - root.position.y - this.restAnkle * s;
      const minH = Math.min(hb, ha);
      const contactThresh = (walking > 0.25 ? 0.036 : 0.14) * s;
      const contact = minH < contactThresh;
      // smooth stance factor: 1 when foot carries weight, 0 when swung high in walk stride
      const stance = 1 - THREE.MathUtils.smoothstep(minH, 0.012 * s, (walking > 0.25 ? 0.065 : 0.18) * s);

      if (fresh || this.ik < 0.02) {
        f.drift.set(0, 0, 0);
        f.yaw = 0;
        f.step = 0;
      } else if (standing < 0.05) {
        const k = Math.exp(-step * 7);
        f.drift.multiplyScalar(k);
        f.yaw *= k;
        f.step = 0;
      } else if (dt > 0) {
        if (f.step > 0) {
          f.step = Math.max(0, f.step - step / 0.48);
          const k = Math.exp(-step * 7.5);
          f.drift.multiplyScalar(k);
          f.yaw *= k;
        } else if (contact) {
          _v2.copy(hb <= ha ? ball : ankle).sub(hb <= ha ? f.ball : f.ankle);
          _v2.y = 0;
          if (_v2.length() < 0.5) f.drift.sub(_v2);
          let dy = heading - f.heading;
          dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          f.yaw -= dy;
          const maxDrift = THREE.MathUtils.lerp(0.12, 0.30, Math.min(1, walking * 2)) * s;
          const far = f.drift.length() > maxDrift || Math.abs(f.yaw) > 0.46;
          if (far && other.step < 0.35) f.step = 1;
          if (f.drift.length() > 0.45 * s) f.drift.setLength(0.45 * s);
        } else {
          const k = Math.exp(-step * 8.5);
          f.drift.multiplyScalar(k);
          f.yaw *= k;
        }
      }
      f.ball.copy(ball);
      f.ankle.copy(ankle);
      f.heading = heading;

      const ax = ball.x + f.drift.x;
      const az = ball.z + f.drift.z;
      const e = 0.14;
      const g = ground(ax, az);
      const rise = THREE.MathUtils.clamp(g - root.position.y, -0.65, 0.65);
      const lift = f.step > 0 ? Math.sin(Math.PI * (1 - f.step)) * 0.08 * s : 0;

      // Grounded ankle height accounts for BOTH terrain elevation AND any clip hovering!
      const ankleAboveSole = Math.max(this.restAnkle * s, (ankle.y - ball.y) + this.restBall * s);
      const groundedAnkleY = g + ankleAboveSole;
      const freeAnkleY = ankle.y + rise;
      const groundWeight = stance * (f.step > 0 ? 0.15 : 1);

      f.goalAnkle.set(ankle.x + f.drift.x, THREE.MathUtils.lerp(freeAnkleY, groundedAnkleY, groundWeight) + lift, ankle.z + f.drift.z);

      // Measure clip-inherent hovering so pelvis drops naturally with the feet
      const hover = (ankle.y - groundedAnkleY);
      if (groundWeight > 0.5 && hover > 0) maxHover = Math.min(maxHover, hover);

      // Smooth terrain-normal sole tilt (prevents jitter on triangle edges)
      _v3.set(ground(ax - e, az) - ground(ax + e, az), 2 * e, ground(ax, az - e) - ground(ax, az + e)).normalize();
      if (fresh) f.normal.copy(_v3);
      else f.normal.lerp(_v3, 1 - Math.exp(-step * 12)).normalize();

      _q0.setFromUnitVectors(_up, f.normal);
      _q1.copy(_idQ).slerp(_q0, contact ? 0.85 : 0.35);
      _q2.setFromAxisAngle(_up, f.yaw);
      f.goalQ.copy(_q1).multiply(_q2).multiply(worldQuat(bones[`foot_${n}`], _q3));

      minRise = Math.min(minRise, rise);
    }

    // Compute pelvis sink so BOTH feet stay comfortably within leg reach and never hover,
    // blending seamlessly with lowSink during standing <-> kneeling transitions!
    let standSink = minRise * 0.88;
    if (maxHover < Infinity && maxHover > 0.003) standSink -= maxHover * 0.96;
    for (const n of sides) {
      const hipPos = worldPos(bones[`thigh_${n}`], _v0);
      const need = hipPos.distanceTo(this.feet[n].goalAnkle);
      if (need > maxReach) standSink = Math.min(standSink, -(need - maxReach) - 0.015 * s);
    }
    standSink = THREE.MathUtils.clamp(standSink, -0.85 * s, 0.35 * s);
    const wantSink = standSink * this.ik + lowSink;
    this.sink = fresh ? wantSink : this.sink + (wantSink - this.sink) * (1 - Math.exp(-step * 12));

    if (Math.abs(this.sink) > 0.0015) {
      const p = worldPos(bones.pelvis, _v0);
      p.y += this.sink;
      bones.pelvis.parent!.worldToLocal(p);
      bones.pelvis.position.copy(p);
      bones.pelvis.updateMatrixWorld(true);
    }

    for (const n of sides) {
      const f = this.feet[n];
      const th = bones[`thigh_${n}`], ca = bones[`calf_${n}`], ft = bones[`foot_${n}`];
      const H = worldPos(th, _v0);
      const K = worldPos(ca, _v1);
      const A = worldPos(ft, _v2);
      const line = _v3.subVectors(A, H).normalize();
      const pole = _v4.subVectors(K, H);
      pole.addScaledVector(line, -pole.dot(line)).addScaledVector(fwd, 0.045 * s);
      const q0 = worldQuat(ft, _q2).clone();
      const target = _v5.copy(A).lerp(f.goalAnkle, this.ik);
      solveLimb(th, ca, ft, target, pole);
      q0.slerp(f.goalQ, this.ik);
      setWorldQuat(ft, q0);
    }
  }
}

/* -------------------------------------------------------------------------------- simulated skirt */
/** Closed, finely-pleated Persian cloth hanging from the waist. Collides with legs and ground. Zero per-frame allocs. */
export class Skirt {
  readonly mesh: THREE.Mesh;
  private cols: number;
  private rows: number;
  private anchors: THREE.Vector3[] = [];
  private P: Float32Array;
  private O: Float32Array;
  private fromBuf: Float32Array;
  private toBuf: Float32Array;
  private capsBuf = new Float32Array(32);
  private A: Int32Array;
  private L: Float32Array;
  private t = -1e9;
  private epoch = -1;
  private drape: Drape;

  constructor(
    private bones: Bones,
    private root: THREE.Object3D,
    mat: THREE.Material,
    hem: number,
    flare: number,
    private scale: number,
    hero = false,
    female = false,
  ) {
    this.cols = hero ? 24 : 18;
    const waist = worldPos(bones.spine_01);
    const pelvis = worldPos(bones.pelvis);
    const top = waist.y - 0.015;
    this.rows = Math.max(5, Math.round((top - hem) / (hero ? 0.075 : 0.095)));
    const { cols, rows } = this;
    const inv = bones.pelvis.matrixWorld.clone().invert();
    const shape: THREE.Vector3[] = [];
    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      for (let c = 0; c < cols; c++) {
        const a = (c / cols) * Math.PI * 2;
        const rx = THREE.MathUtils.lerp(0.168, flare, Math.pow(v, 0.55));
        const rz = THREE.MathUtils.lerp(0.144, flare * 0.88, Math.pow(v, 0.55));
        const p = new V(Math.sin(a) * rx, top - v * (top - hem), pelvis.z + 0.012 + Math.cos(a) * rz);
        shape.push(p);
        if (r === 0) this.anchors.push(p.clone().applyMatrix4(inv));
      }
    }
    this.P = new Float32Array(shape.length * 3);
    this.O = new Float32Array(shape.length * 3);
    this.fromBuf = new Float32Array(cols * 3);
    this.toBuf = new Float32Array(cols * 3);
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
    // Ancient Iranian women's dresses have finer, richer vertical pleats
    const folds = female ? 17 : 13;
    const depth = (female ? 0.018 : 0.015) * scale;
    this.drape = new Drape(cols, rows + 1, true, hero ? 3 : 2, hero ? 2 : 1, folds, depth, 4);
    this.mesh = new THREE.Mesh(this.drape.geometry, mat);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  update(time: number, wind: THREE.Vector3, ground: Ground, lod = 1) {
    const { cols, rows, bones, scale, P, O, A, L, fromBuf, toBuf, capsBuf } = this;
    const M = bones.pelvis.matrixWorld;
    const dt = time - this.t;
    if (dt === 0) return;
    const maxSteps = lod > 0.5 ? 4 : 2;
    let steps = Math.min(maxSteps, Math.max(1, Math.round(dt * 60)));
    const n = cols * (rows + 1);
    const v = _v0;
    if (dt < 0 || dt > 1.2 || this.epoch !== BodyMotion.epoch) {
      const c0 = worldPos(bones.pelvis, _v1);
      for (let i = 0; i < n; i++) {
        const r = Math.floor(i / cols), k = i * 3;
        v.copy(this.anchors[i % cols]).applyMatrix4(M);
        const ox = v.x - c0.x, oz = v.z - c0.z, push = ((r / rows) * 0.13 * scale) / (Math.hypot(ox, oz) || 1);
        P[k] = O[k] = v.x + ox * push;
        P[k + 1] = O[k + 1] = v.y - r * 0.075 * scale;
        P[k + 2] = O[k + 2] = v.z + oz * push;
      }
      steps = 16;
    }
    this.epoch = BodyMotion.epoch;
    this.t = time;
    fromBuf.set(P.subarray(0, cols * 3));
    for (let i = 0; i < cols; i++) {
      v.copy(this.anchors[i]).applyMatrix4(M);
      toBuf[i * 3] = v.x;
      toBuf[i * 3 + 1] = v.y;
      toBuf[i * 3 + 2] = v.z;
    }
    // leg capsules packed into pre-allocated capsBuf
    const legSpecs: [string, string, number][] = [
      ['thigh_l', 'calf_l', 0.122], ['thigh_r', 'calf_r', 0.122],
      ['calf_l', 'foot_l', 0.09], ['calf_r', 'foot_r', 0.09],
    ];
    for (let ci = 0; ci < 4; ci++) {
      const [a, b, rad] = legSpecs[ci];
      const p = worldPos(bones[a], _v1);
      const q = worldPos(bones[b], _v2).sub(p);
      const o = ci * 8;
      capsBuf[o] = p.x; capsBuf[o + 1] = p.y; capsBuf[o + 2] = p.z;
      capsBuf[o + 3] = q.x; capsBuf[o + 4] = q.y; capsBuf[o + 5] = q.z;
      capsBuf[o + 6] = 1 / Math.max(1e-6, q.lengthSq());
      capsBuf[o + 7] = rad * scale;
    }
    const floor = ground(this.root.position.x, this.root.position.z) + 0.02;
    const h2 = 1 / 3600;
    const iters = lod > 0.5 ? 2 : 1;
    for (let s = 1; s <= steps; s++) {
      const frac = s / steps;
      for (let i = 0; i < cols * 3; i++) P[i] = fromBuf[i] + (toBuf[i] - fromBuf[i]) * frac;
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
      for (let it = 0; it < iters; it++) {
        for (let q = 0; q < L.length; q++) {
          const ia = A[q * 2], ib = A[q * 2 + 1], a = ia * 3, b = ib * 3;
          const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2];
          const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
          const k = ((l - L[q]) / l) * (l > L[q] ? 1 : 0.35);
          const w1 = ia < cols ? 0 : 0.5, w2 = ia < cols ? 1 : 0.5;
          P[a] += dx * k * w1; P[a + 1] += dy * k * w1; P[a + 2] += dz * k * w1;
          P[b] -= dx * k * w2; P[b + 1] -= dy * k * w2; P[b + 2] -= dz * k * w2;
        }
        for (let k = cols * 3; k < n * 3; k += 3) {
          for (let c = 0; c < 32; c += 8) {
            const px = P[k] - capsBuf[c], py = P[k + 1] - capsBuf[c + 1], pz = P[k + 2] - capsBuf[c + 2];
            let u = (px * capsBuf[c + 3] + py * capsBuf[c + 4] + pz * capsBuf[c + 5]) * capsBuf[c + 6];
            u = u < 0 ? 0 : u > 1 ? 1 : u;
            const ex = px - capsBuf[c + 3] * u, ey = py - capsBuf[c + 4] * u, ez = pz - capsBuf[c + 5] * u;
            const l2 = ex * ex + ey * ey + ez * ez, r = capsBuf[c + 7];
            if (l2 < r * r && l2 > 1e-9) {
              const q = r / Math.sqrt(l2) - 1;
              P[k] += ex * q; P[k + 1] += ey * q; P[k + 2] += ez * q;
            }
          }
          if (P[k + 1] < floor) {
            P[k + 1] = O[k + 1] = floor;
            O[k] += (P[k] - O[k]) * 0.5;
            O[k + 2] += (P[k + 2] - O[k + 2]) * 0.5;
          }
        }
      }
    }
    this.drape.sim.set(P);
    this.drape.update();
  }
}

/* -------------------------------------------------------------------------------- Ancient Persian flowing silk veil */
/**
 * Physically simulated Ancient Iranian silk veil (شال حریر ایران باستان).
 * Anchors seamlessly behind the golden diadem on the Head bone, drapes softly over the shoulders
 * and back, reacts to every head turn and mountain breeze, and NEVER stands stiffly in the air!
 */
export class SilkVeil {
  readonly mesh: THREE.Mesh;
  private cols: number;
  private rows: number;
  /** anchor points in Head-bone local space */
  private anchors: THREE.Vector3[] = [];
  private P: Float32Array;
  private O: Float32Array;
  private fromBuf: Float32Array;
  private toBuf: Float32Array;
  private A: Int32Array;
  private L: Float32Array;
  private t = -1e9;
  private epoch = -1;
  private drape: Drape;

  constructor(
    private bones: Bones,
    private root: THREE.Object3D,
    skull: THREE.Vector3,
    radiusAt: (th: number, y: number) => number,
    mat: THREE.Material,
    private length: number,
    private scale: number,
    hero = false,
  ) {
    this.cols = hero ? 13 : 9;
    this.rows = hero ? 12 : 9;
    const { cols, rows } = this;
    const headInv = bones.Head.matrixWorld.clone().invert();

    // Build initial rest shape draping organically from behind the golden diadem down the shoulders & back
    const shape: THREE.Vector3[] = [];
    for (let r = 0; r < rows; r++) {
      const v = r / (rows - 1);
      for (let c = 0; c < cols; c++) {
        const u = c / (cols - 1); // 0 = right temple, 0.5 = center back, 1 = left temple
        // wrap gracefully from right temple around the back of the head to left temple
        const th = Math.PI * (0.36 + u * 1.28);
        const y0 = 0.015 + Math.max(0, Math.cos(th)) * 0.008;
        const headR = radiusAt(th, y0) + 0.006;
        // fan out gently over shoulders and down the back
        const spread = 1 + v * 1.35 + v * v * 0.45;
        const x = Math.sin(th) * headR * spread;
        const zOff = Math.cos(th) * headR - v * (0.09 + 0.06 * Math.sin(u * Math.PI));
        const y = skull.y + y0 - v * length;
        const p = new V(x, y, skull.z + zOff);
        shape.push(p);
        if (r === 0) this.anchors.push(p.clone().applyMatrix4(headInv));
      }
    }

    const n = cols * rows;
    this.P = new Float32Array(n * 3);
    this.O = new Float32Array(n * 3);
    this.fromBuf = new Float32Array(cols * 3);
    this.toBuf = new Float32Array(cols * 3);

    const pairs: number[] = [], lens: number[] = [];
    const id = (c: number, r: number) => r * cols + c;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [-1, 1], [0, 2]]) {
          const c2 = c + dc, r2 = r + dr;
          if (c2 < 0 || c2 >= cols || r2 >= rows || (r === 0 && dr === 0)) continue;
          const i = id(c, r), j = id(c2, r2);
          pairs.push(i, j);
          lens.push(shape[i].distanceTo(shape[j]) * scale);
        }
      }
    }
    this.A = Int32Array.from(pairs);
    this.L = Float32Array.from(lens);

    this.drape = new Drape(cols, rows, false, hero ? 3 : 2, hero ? 2 : 1, 7, 0.011 * scale, 1);
    this.mesh = new THREE.Mesh(this.drape.geometry, mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }

  update(time: number, wind: THREE.Vector3, ground: Ground, lod = 1) {
    const { cols, rows, bones, scale, P, O, A, L, fromBuf, toBuf } = this;
    const M = bones.Head.matrixWorld;
    const dt = time - this.t;
    if (dt === 0) return;
    const n = cols * rows;
    const maxSteps = lod > 0.5 ? 5 : 2;
    let steps = Math.min(maxSteps, Math.max(1, Math.round(dt * 60)));

    // back direction of head/torso for initial settle
    const back = _v3.set(0, 0, -1).applyQuaternion(this.root.quaternion);

    if (dt < 0 || dt > 1.2 || this.epoch !== BodyMotion.epoch) {
      for (let r = 0; r < rows; r++) {
        const v = r / (rows - 1);
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c, k = i * 3;
          const u = c / (cols - 1);
          _v0.copy(this.anchors[c]).applyMatrix4(M);
          const sidePush = (u - 0.5) * v * 0.24 * scale;
          const side = _v1.set(1, 0, 0).applyQuaternion(this.root.quaternion);
          P[k] = O[k] = _v0.x + back.x * (0.04 + v * 0.16) * scale + side.x * sidePush;
          P[k + 1] = O[k + 1] = _v0.y - v * this.length * scale;
          P[k + 2] = O[k + 2] = _v0.z + back.z * (0.04 + v * 0.16) * scale + side.z * sidePush;
        }
      }
      steps = 26;
    }
    this.epoch = BodyMotion.epoch;
    this.t = time;

    fromBuf.set(P.subarray(0, cols * 3));
    for (let c = 0; c < cols; c++) {
      _v0.copy(this.anchors[c]).applyMatrix4(M);
      toBuf[c * 3] = _v0.x;
      toBuf[c * 3 + 1] = _v0.y;
      toBuf[c * 3 + 2] = _v0.z;
    }

    // Colliders: head sphere, neck->pelvis capsule, left & right shoulder spheres
    const headC = worldPos(bones.Head, _v4).clone();
    headC.y += 0.055 * scale;
    const neckP = worldPos(bones.neck_01, _v5).clone();
    const pelvP = worldPos(bones.pelvis, _v6).clone();
    const torsoSeg = _v7.subVectors(pelvP, neckP).clone();
    const torsoInvLen2 = 1 / Math.max(1e-6, torsoSeg.lengthSq());
    const shL = worldPos(bones.upperarm_l, _v1).clone();
    const shR = worldPos(bones.upperarm_r, _v2).clone();
    const headR = 0.106 * scale;
    const torsoR = 0.162 * scale;
    const shRRad = 0.105 * scale;
    const floor = ground(this.root.position.x, this.root.position.z) + 0.03;

    const h2 = 1 / 3600;
    const iters = lod > 0.5 ? 3 : 2;
    for (let s = 1; s <= steps; s++) {
      const frac = s / steps;
      for (let i = 0; i < cols * 3; i++) P[i] = fromBuf[i] + (toBuf[i] - fromBuf[i]) * frac;
      const tt = time - (steps - s) / 60;
      for (let i = cols; i < n; i++) {
        const k = i * 3;
        const rIdx = Math.floor(i / cols);
        const cIdx = i % cols;
        // silky airy flutter in wind
        const flutter = (0.55 + 0.45 * Math.sin(tt * 2.6 + cIdx * 0.65 + rIdx * 0.42) + 0.25 * Math.sin(tt * 6.4 + i * 0.3)) * 1.15 * h2;
        let dx = (P[k] - O[k]) * 0.945;
        let dy = (P[k + 1] - O[k + 1]) * 0.945;
        let dz = (P[k + 2] - O[k + 2]) * 0.945;
        const m = dx * dx + dy * dy + dz * dz;
        if (m > 0.018) { const q = 0.13 / Math.sqrt(m); dx *= q; dy *= q; dz *= q; }
        O[k] = P[k]; O[k + 1] = P[k + 1]; O[k + 2] = P[k + 2];
        P[k] += dx + wind.x * flutter;
        P[k + 1] += dy + wind.y * flutter - 7.8 * h2; // lighter than wool cloak so silk drapes softly
        P[k + 2] += dz + wind.z * flutter;
      }

      for (let it = 0; it < iters; it++) {
        for (let q = 0; q < L.length; q++) {
          const ia = A[q * 2], ib = A[q * 2 + 1], a = ia * 3, b = ib * 3;
          const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2];
          const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
          const k = ((l - L[q]) / l) * (l > L[q] ? 0.95 : 0.32);
          const w1 = ia < cols ? 0 : 0.5, w2 = ia < cols ? 1 : 0.5;
          P[a] += dx * k * w1; P[a + 1] += dy * k * w1; P[a + 2] += dz * k * w1;
          P[b] -= dx * k * w2; P[b + 1] -= dy * k * w2; P[b + 2] -= dz * k * w2;
        }
        for (let k = cols * 3; k < n * 3; k += 3) {
          // 1. Head sphere push-out
          let ex = P[k] - headC.x, ey = P[k + 1] - headC.y, ez = P[k + 2] - headC.z;
          let d2 = ex * ex + ey * ey + ez * ez;
          if (d2 < headR * headR && d2 > 1e-9) {
            const f = headR / Math.sqrt(d2) - 1;
            P[k] += ex * f; P[k + 1] += ey * f; P[k + 2] += ez * f;
          }
          // 2. Shoulder spheres push-out
          for (const sh of [shL, shR]) {
            ex = P[k] - sh.x; ey = P[k + 1] - sh.y; ez = P[k + 2] - sh.z;
            d2 = ex * ex + ey * ey + ez * ez;
            if (d2 < shRRad * shRRad && d2 > 1e-9) {
              const f = shRRad / Math.sqrt(d2) - 1;
              P[k] += ex * f; P[k + 1] += ey * f; P[k + 2] += ez * f;
            }
          }
          // 3. Neck-to-pelvis torso capsule push-out
          const px = P[k] - neckP.x, py = P[k + 1] - neckP.y, pz = P[k + 2] - neckP.z;
          let u = (px * torsoSeg.x + py * torsoSeg.y + pz * torsoSeg.z) * torsoInvLen2;
          u = u < 0 ? 0 : u > 1 ? 1 : u;
          ex = px - torsoSeg.x * u; ey = py - torsoSeg.y * u; ez = pz - torsoSeg.z * u;
          d2 = ex * ex + ey * ey + ez * ez;
          if (d2 < torsoR * torsoR && d2 > 1e-9) {
            const f = torsoR / Math.sqrt(d2) - 1;
            P[k] += ex * f; P[k + 1] += ey * f; P[k + 2] += ez * f;
          }
          if (P[k + 1] < floor) P[k + 1] = floor;
        }
      }
    }
    this.drape.sim.set(P);
    this.drape.update();
  }
}
