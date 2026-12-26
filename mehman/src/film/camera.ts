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
  def: Shot;
  start: number; // cumulative weight start (0..1)
  end: number;
}

export class CameraManager {
  readonly camera: THREE.PerspectiveCamera;
  private cache = new Map<string, CompiledShot[]>();
  readonly lookTarget = new Vector3();
  /** Index of the shot that is currently on screen (for cuts / transitions). */
  shotIndex = 0;
  /** The shot on screen, its progress (0..1) and its start/end inside the scene (0..1). */
  shot!: Shot;
  u = 0;
  from = 0;
  to = 1;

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
      return { pos, look, fov: sh.fov, def: sh, start, end: acc / total };
    });
    this.cache.set(scene.id, out);
    return out;
  }

  /** Writes the camera transform for the given scene progress (0..1). */
  apply(scene: SceneDef, progress: number, t: number, locateOnly = false) {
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
    this.shotIndex = idx;
    this.shot = sh.def;
    this.u = u;
    this.from = sh.start;
    this.to = sh.end;
    if (locateOnly) return;
    // gentle ease: slightly slower at the start and end of each shot
    const e = 0.55 * u + 0.45 * u * u * (3 - 2 * u);
    const p = sh.pos.getPoint(e);
    const l = sh.look.getPoint(e);
    // handheld-like breathing, extremely subtle
    const sway = Math.min(1, p.distanceTo(l) / 12);
    p.x += Math.sin(t * 0.63) * 0.03 * sway;
    p.y += Math.sin(t * 0.91 + 1.3) * 0.02 * sway;
    this.camera.position.copy(p);
    this.lookTarget.copy(l);
    this.camera.lookAt(l);
    if (Math.abs(this.camera.fov - sh.fov) > 0.01) {
      this.camera.fov = sh.fov;
      this.camera.updateProjectionMatrix();
    }

  }
}
