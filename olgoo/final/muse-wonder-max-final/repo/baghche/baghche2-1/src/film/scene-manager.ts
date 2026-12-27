// Scene manager: builds the 16 scene sets, switches them on the timeline, drives the shared light rig,
// atmosphere and grading parameters, and resolves montage flashbacks to earlier scenes.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Inst, Look, Builder } from './scenes-a';
import { scene1, scene2, scene3, scene4, scene5, scene6, scene7, scene8 } from './scenes-a';
import { scene9, scene10, scene11, scene12, scene13, scene14, scene15, scene16 } from './scenes-b';
import type { TimelineManager } from './timeline-manager';
import type { CameraManager } from './camera-manager';

const BUILDERS: Builder[] = [scene1, scene2, scene3, scene4, scene5, scene6, scene7, scene8, scene9, scene10, scene11, scene12, scene13, scene14, scene15, scene16];
const sm = (x: number) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

export class SceneManager {
  scene = new THREE.Scene(); insts: Inst[] = []; active = -1;
  hemi = new THREE.HemisphereLight(0xffffff, 0x886644, 1); sun = new THREE.DirectionalLight(0xffffff, 3);
  pts = [0, 1, 2].map(() => new THREE.PointLight(0xffffff, 0, 8, 2));
  grade = { sat: 1, warm: 0, vig: 0.4, exposure: 1 }; fadeExtra = 0; amb: any[] = []; mood = 'warm'; localU = 0;
  private followers: THREE.Object3D[][] = [];
  rig = { pt: (i: number, color: number, intensity: number, x: number, y: number, z: number, dist = 8) => { const p = this.pts[i]; p.color.set(color); p.intensity = intensity; p.position.set(x, y, z); p.distance = dist; } };

  constructor(private renderer: THREE.WebGLRenderer, private tl: TimelineManager, private cam: CameraManager) {
    const pm = new THREE.PMREMGenerator(renderer); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    this.scene.fog = new THREE.Fog(0xffffff, 40, 300); this.scene.background = new THREE.Color(0x000000);
    this.sun.castShadow = true; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 4;
    this.scene.add(this.hemi, this.sun, this.sun.target, ...this.pts);
    this.setShadowSize(2048);
  }
  setShadowSize(n: number) { this.sun.shadow.mapSize.set(n, n); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); (this.sun.shadow as any).map = null; } }
  async build(onProgress: (p: number, label: string) => void) {
    for (let i = 0; i < BUILDERS.length; i++) {
      const st = this.tl.scenes[i];
      onProgress(i / BUILDERS.length, st.title);
      await new Promise((r) => setTimeout(r, 0));
      const inst = BUILDERS[i]({ dur: st.dur, s: st.s.length ? st.s : [5, 12, 20, 28], e: st.e });
      inst.g.visible = false; this.scene.add(inst.g); this.insts.push(inst);
      const f: THREE.Object3D[] = []; inst.g.traverse((o) => { if (o.userData.follow) f.push(o); }); this.followers.push(f);
      inst.g.traverse((o: any) => { if (o.isMesh && o.material && (o.material.transparent || o.material.isShaderMaterial)) o.castShadow = false; });
    }
    onProgress(1, '');
  }
  /** evaluates the whole film state at film time t */
  apply(t: number) {
    const si = this.tl.sceneIndex(t); const st = this.tl.scenes[si]; const lt = Math.min(st.dur - 0.001, Math.max(0, t - st.start));
    const base = this.insts[si]; const { shot, k, since, until, isFirst, next } = this.cam.shotAt(base.shots, lt, st.dur);
    let idx = si, time = lt, flash = false;
    if (shot.flash) { idx = shot.flash[0] - 1; const fs = this.tl.scenes[idx]; time = Math.min(fs.dur - 0.01, shot.flash[1] * fs.dur + since); flash = true; }
    if (idx !== this.active) { if (this.active >= 0) this.insts[this.active].g.visible = false; this.insts[idx].g.visible = true; this.active = idx; }
    const inst = this.insts[idx];
    for (const p of this.pts) p.intensity = 0;
    inst.update(time, this.rig);
    this.cam.apply(shot, k, t);
    const look = inst.look(time); this.applyLook(look, flash);
    for (const o of this.followers[idx]) { const u = (o as any).material?.uniforms; if (u && u.a) { u.a.value.set(look.top); u.b.value.set(look.hor); } }
    for (const o of this.followers[idx]) { this.v.copy(this.cam.camera.position); o.parent!.updateWorldMatrix(true, false); o.parent!.worldToLocal(this.v); o.position.x = this.v.x; o.position.z = this.v.z; if (o.userData.follow === 'all') o.position.y = this.v.y; }
    // soft dips between designated shots inside a scene
    let f = 0; if (shot.soft && !isFirst) f = Math.max(f, 1 - sm(since / 0.45)); if (next && next.soft) f = Math.max(f, 1 - sm(until / 0.45));
    this.fadeExtra = f; this.amb = base.amb; this.mood = base.mood; this.localU = lt / st.dur;
  }
  private v = new THREE.Vector3();
  private applyLook(l: Look, flash: boolean) {
    const fog = this.scene.fog as THREE.Fog; fog.color.set(l.fog[0]); fog.near = l.fog[1]; fog.far = l.fog[2]; (this.scene.background as THREE.Color).set(l.hor);
    this.hemi.color.set(l.hemi[0]); this.hemi.groundColor.set(l.hemi[1]); this.hemi.intensity = l.hemi[2];
    const c = l.center ?? [0, 0, 0]; this.sun.color.set(l.sun[0]); this.sun.intensity = l.sun[1];
    this.sun.position.set(c[0] + l.sun[2], c[1] + l.sun[3], c[2] + l.sun[4]); this.sun.target.position.set(c[0], c[1], c[2]);
    const s = l.shadow ?? 20; const sc = this.sun.shadow.camera;
    if (sc.right !== s) { sc.left = -s; sc.right = s; sc.top = s; sc.bottom = -s; sc.near = 0.5; sc.far = 140; sc.updateProjectionMatrix(); }
    (this.scene as any).environmentIntensity = l.env ?? 0.4;
    this.grade.exposure = l.exp ?? 1; this.grade.sat = (l.sat ?? 1) * (flash ? 0.72 : 1); this.grade.warm = (l.warm ?? 0) + (flash ? 0.08 : 0); this.grade.vig = (l.vig ?? 0.4) + (flash ? 0.25 : 0);
  }
}
