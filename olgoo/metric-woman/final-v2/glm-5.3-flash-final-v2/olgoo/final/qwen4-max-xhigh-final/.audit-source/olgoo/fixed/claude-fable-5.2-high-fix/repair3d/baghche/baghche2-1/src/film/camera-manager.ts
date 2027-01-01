// Camera manager: fully automatic, shot-list driven cinematic camera (dolly / crane / push-in moves with easing).
import * as THREE from 'three';
import type { Shot } from './scenes-a';

const sm = (x: number) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
export class CameraManager {
  camera: THREE.PerspectiveCamera; target = new THREE.Vector3(); focus = 5;
  private a = new THREE.Vector3(); private b = new THREE.Vector3();
  constructor(aspect: number) { this.camera = new THREE.PerspectiveCamera(36, aspect, 0.08, 900); }
  /** find the shot for local time lt (seconds) within a scene of duration dur */
  shotAt(shots: Shot[], lt: number, dur: number) {
    const u = lt / dur; let s = shots[shots.length - 1];
    for (const sh of shots) if (u >= sh.u[0] && u < sh.u[1]) { s = sh; break; }
    const t0 = s.u[0] * dur, t1 = s.u[1] * dur;
    return { shot: s, k: (lt - t0) / Math.max(0.001, t1 - t0), since: lt - t0, until: t1 - lt, isFirst: s === shots[0], next: shots[shots.indexOf(s) + 1] };
  }
  apply(shot: Shot, k: number, time: number) {
    // gentle ease: the move keeps drifting (never fully stops) so shots feel alive but intentional
    const e = 0.45 * k + 0.55 * sm(k);
    const A = shot.a, B = shot.b ?? shot.a;
    this.a.fromArray(A.p).lerp(this.b.fromArray(B.p), e);
    this.camera.position.copy(this.a);
    // very small breathing drift instead of camera shake
    this.camera.position.x += Math.sin(time * 0.31) * 0.006; this.camera.position.y += Math.sin(time * 0.23 + 1.3) * 0.005;
    this.target.fromArray(A.t).lerp(this.b.fromArray(B.t), e);
    this.camera.fov = (A.fov ?? 36) + ((B.fov ?? A.fov ?? 36) - (A.fov ?? 36)) * e;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.target);
    this.focus = this.camera.position.distanceTo(this.target);
  }
}
