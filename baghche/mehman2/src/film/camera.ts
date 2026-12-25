import * as THREE from 'three';
import { CatmullRomCurve3, Vector3 } from 'three';
import type { SceneDef, Shot } from './config';

// ---------------------------------------------------------------------------
// Camera manager: each scene is a list of shots (weighted). Every shot has
// keyframed camera positions and look-at targets, smoothed with Catmull-Rom
// splines and eased in/out, plus a very slight handheld drift for life.
// ---------------------------------------------------------------------------

interface CompiledShot {
  pos: CatmullRomCurve3;
  look: CatmullRomCurve3;
  fov: number;
  start: number; // cumulative weight start (0..1)
  end: number;
}

export class CameraManager {
  readonly camera: THREE.PerspectiveCamera;
  private cache = new Map<string, CompiledShot[]>();
  readonly lookTarget = new Vector3();
  /** Index of the shot that is currently on screen (for cuts / transitions). */
  shotIndex = 0;
  private tmpP = new Vector3();
  private tmpL = new Vector3();
  private smoothLook = new Vector3();
  private lastNow = performance.now();
  private lastScene = '';

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
  }

  private compile(scene: SceneDef): CompiledShot[] {
    const cached = this.cache.get(scene.id);
    if (cached) return cached;
    const total = scene.shots.reduce((s, sh) => s + sh.w, 0);
    let acc = 0;
    const out = scene.shots.map((sh: Shot) => {
      const start = acc / total;
      acc += sh.w;
      const pos = new CatmullRomCurve3(sh.k.map((k) => new Vector3(...k[0])), false, 'centripetal');
      const look = new CatmullRomCurve3(sh.k.map((k) => new Vector3(...k[1])), false, 'centripetal');
      return { pos, look, fov: sh.fov, start, end: acc / total };
    });
    this.cache.set(scene.id, out);
    return out;
  }

  /** Writes the camera transform for the given scene progress (0..1). */
  apply(scene: SceneDef, progress: number, t: number) {
    const shots = this.compile(scene);
    let idx = shots.length - 1;
    for (let i = 0; i < shots.length; i++) {
      if (progress < shots[i].end) {
        idx = i;
        break;
      }
    }
    const sh = shots[idx];
    const u = Math.min(Math.max((progress - sh.start) / Math.max(sh.end - sh.start, 1e-4), 0), 1);
    // gentle ease: slightly slower at the start and end of each shot
    const e = 0.55 * u + 0.45 * u * u * (3 - 2 * u);
    // arc-length sampling => constant dolly speed between unevenly spaced keys (no surges)
    sh.pos.getPointAt(e, this.tmpP);
    sh.look.getPointAt(e, this.tmpL);
    // handheld-like breathing, extremely subtle
    this.tmpP.x += Math.sin(t * 0.63) * 0.035;
    this.tmpP.y += Math.sin(t * 0.91 + 1.3) * 0.025;
    // critically-damped look target inside a shot removes micro-jitter; cuts & seeks snap instantly
    const now = performance.now();
    const dt = Math.min((now - this.lastNow) / 1000, 0.1);
    this.lastNow = now;
    const cut = idx !== this.shotIndex || scene.id !== this.lastScene || this.smoothLook.distanceToSquared(this.tmpL) > 9;
    if (cut) this.smoothLook.copy(this.tmpL);
    else this.smoothLook.lerp(this.tmpL, 1 - Math.exp(-dt * 14));
    this.lastScene = scene.id;
    this.camera.position.copy(this.tmpP);
    this.lookTarget.copy(this.smoothLook);
    this.camera.lookAt(this.smoothLook);
    if (Math.abs(this.camera.fov - sh.fov) > 0.01) {
      this.camera.fov = sh.fov;
      this.camera.updateProjectionMatrix();
    }
    this.shotIndex = idx;
  }
}
