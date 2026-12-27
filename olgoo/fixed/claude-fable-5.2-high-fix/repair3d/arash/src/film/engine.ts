import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { Actor } from './actor';
import { loadAssets } from './assets';
import { FilmAudio } from './audio';
import { SCENES, Scene, SetId, TOTAL, sceneAt } from './data';
import { Stage, View, Look } from './sets/common';
import { battlefield, foothill, pavilion, terrace, village, vista } from './sets/early';
import { ascent, flight, jeyhun, summit } from './sets/late';
import { BodyMotion } from './motion';
import { rim } from './character/shading';
import { windUniforms } from './world/nature';
import { Sky } from './world/sky';

export type Quality = 'low' | 'medium' | 'high';
export type CameraMode = 'auto' | 'orbit';
export interface RenderStats { fps: number; calls: number; triangles: number }
export interface FilmState { time: number; playing: boolean; scene: Scene; fade: number; cameraMode: CameraMode; quality: Quality; stats?: RenderStats }

const BUILDERS: Record<SetId, () => Stage> = { battlefield, tent: pavilion, village, vista, terrace, foot: foothill, ascent, summit, flight, jeyhun };
const WIND: number[] = [0, 0.35, 0.55, 0.05, 0.2, 0.55, 0.3, 0.45, 0.8, 1, 0.75, 1.1, 1.15, 0.5, 0.35, 0.45, 0.3, 0.3];

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uSat: { value: 1 }, uWarm: { value: 0 }, uTime: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uSat, uWarm, uTime; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat);
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
      c += uWarm * vec3(0.55, 0.18, -0.35) * (0.25 + l * 0.6) * (1.0 - l * 0.7);
      vec2 d = vUv - 0.5;
      c *= 1.0 - smoothstep(0.18, 0.75, dot(d, d) * 1.6) * 0.42;
      c += (fract(sin(dot(vUv * 917.0 + fract(uTime), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.018;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export class FilmEngine {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 1, 0.08, 2400);
  private controls: OrbitControls;
  private composer!: EffectComposer;
  private bokeh!: BokehPass;
  private bloom!: UnrealBloomPass;
  private grade!: ShaderPass;
  private sun = new THREE.DirectionalLight('#fff', 2.5);
  private fillLight = new THREE.DirectionalLight('#cfe0ff', 0.4);
  private hemi = new THREE.HemisphereLight('#cfe2ff', '#6a5440', 0.45);
  private fog = new THREE.FogExp2('#ccbbaa', 0.003);
  private sky: Sky;
  private stages = new Map<SetId, Stage>();
  private stageWaters = new Map<SetId, THREE.ShaderMaterial[]>();
  private active: SetId | null = null;
  readonly audio = new FilmAudio();
  private time = 0;
  private playing = false;
  private quality: Quality = 'high';
  private cameraMode: CameraMode = 'auto';
  private raf = 0;
  private last = 0;
  private lastEmit = 0;
  private audioClock = -1;
  private sceneId = 0;
  private lastView: View | null = null;
  private dirty = true;
  private ready = false;
  private disposed = false;
  private suspended = false;
  // reusable scratch math objects for zero-allocation per-frame lighting updates
  private _focus = new THREE.Vector3();
  private _dir = new THREE.Vector3();
  private _wind = new THREE.Vector3();
  private _tmpCol = new THREE.Color();
  private _sunCol = new THREE.Color();
  private _lastShadowHalf = -1;
  // rolling FPS & draw-call telemetry
  private frameCount = 0;
  private fpsWindowStart = performance.now();
  private stats: RenderStats = { fps: 60, calls: 0, triangles: 0 };

  constructor(private container: HTMLElement, private onState: (s: FilmState) => void) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);
    this.sky = new Sky(this.renderer);
    this.scene.add(this.sky.mesh, this.sun, this.sun.target, this.hemi, this.fillLight, this.fillLight.target);
    this.scene.fog = this.fog;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.00035;
    this.sun.shadow.normalBias = 0.025;
    this.sun.shadow.radius = 3;
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.enabled = false;
  }

  async load(onProgress: (f: number, label: string) => void, lazy = false): Promise<void> {
    await MeshoptSimplifier.ready;
    await loadAssets((f) => onProgress(f * 0.45, 'بارگذاری مدل‌ها و بافت‌ها'));
    if (this.disposed) return;
    await Promise.all([document.fonts.load('400 32px Vazirmatn', 'ایران'), document.fonts.load('700 32px Vazirmatn', 'ایران'), document.fonts.load('400 32px Lalezar', 'آرش')]).catch(() => undefined);
    this.buildComposer();
    const ids = Object.keys(BUILDERS) as SetId[];
    if (!lazy)
      for (let i = 0; i < ids.length; i++) {
        onProgress(0.45 + (i / ids.length) * 0.44, 'ساختن صحنه‌ها');
        await new Promise((r) => setTimeout(r, 20));
        if (this.disposed) return;
        this.stage(ids[i]).group.visible = false;
      }
    this.ready = true;
    if (!lazy) {
      // Async shader compilation + tiny warmup frame per set eliminates mid-film compile stalls (Three.js r188 best practice)
      this.renderer.setSize(96, 54, false);
      this.composer.setSize(96, 54);
      const seen = new Set<SetId>();
      for (const s of SCENES) {
        if (seen.has(s.set)) continue;
        seen.add(s.set);
        onProgress(0.9 + seen.size / 110, 'آماده‌سازی تصویر و شیدرها');
        await new Promise((r) => setTimeout(r, 12));
        if (this.disposed) return;
        this.time = s.start + s.duration * 0.4;
        const stage = this.stage(s.set);
        this.stages.forEach((st, id) => (st.group.visible = id === s.set));
        stage.group.visible = true;
        this.active = s.set;
        await this.renderer.compileAsync(this.scene, this.camera).catch(() => undefined);
        this.render(0);
      }
      this.time = 0;
    }
    onProgress(1, 'آماده');
    window.addEventListener('resize', this.resize);
    document.addEventListener('visibilitychange', this.onHidden);
    this.resize();
    this.render(0);
    this.emit(true);
    this.last = performance.now();
    this.fpsWindowStart = this.last;
    this.raf = requestAnimationFrame(this.loop);
  }

  private stage(id: SetId): Stage {
    let s = this.stages.get(id);
    if (!s) {
      s = BUILDERS[id]();
      for (const a of Actor.all) if (a.root.parent === s.group) a.ground ??= s.ground;
      // Cache animated Water ShaderMaterials once per stage (eliminates per-frame scene.traverse!)
      const waters: THREE.ShaderMaterial[] = [];
      s.group.traverse((o) => {
        const u = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
        if (u?.uniforms?.distortionScale) waters.push(u);
      });
      this.stageWaters.set(id, waters);
      this.scene.add(s.group);
      this.stages.set(id, s);
      this.applyDensity();
    }
    return s;
  }

  private buildComposer() {
    this.composer?.dispose();
    const samples = this.quality === 'high' ? 4 : this.quality === 'medium' ? 2 : 0;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bokeh = new BokehPass(this.scene, this.camera, { focus: 3, aperture: 0.002, maxblur: 0.008 });
    this.composer.addPass(this.bokeh);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.12, 0.4, 1.8);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
  }

  private resize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const dpr = window.devicePixelRatio || 1;
    const ratio = this.quality === 'high' ? Math.min(dpr, 1.5) : this.quality === 'medium' ? Math.min(dpr, 1) : 0.72;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h);
    this.composer?.setPixelRatio(ratio);
    this.composer?.setSize(w, h);
    // keep bloom at half-res for high fill-rate efficiency
    this.bloom?.setSize(Math.max(128, w >> 1), Math.max(72, h >> 1));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  };

  private onHidden = () => {
    if (document.hidden && this.playing) this.pause();
  };

  setQuality(q: Quality) {
    this.quality = q;
    this.sun.shadow.mapSize.setScalar(q === 'high' ? 2048 : 1024);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
    this.renderer.shadowMap.enabled = q !== 'low';
    this.buildComposer();
    this.applyDensity();
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (m) for (const x of Array.isArray(m) ? m : [m]) x.needsUpdate = true;
    });
    this.resize();
    this.emit(true);
  }

  private applyDensity() {
    const k = this.quality === 'high' ? 1 : this.quality === 'medium' ? 0.55 : 0.25;
    this.scene.traverse((o) => {
      if (o.userData.fullCount) (o as THREE.InstancedMesh).count = Math.floor(o.userData.fullCount * k);
      if (o.userData.strands) o.visible = this.quality !== 'low';
    });
  }

  /** stop drawing while something else (the gallery) covers the film */
  suspend(v: boolean) {
    this.suspended = v;
    this.dirty = true;
    if (!v) BodyMotion.cut();
  }

  play() {
    if (this.time >= TOTAL - 0.05) this.time = 0;
    this.playing = true;
    this.audio.resume();
    this.audio.seek(this.time);
    this.emit(true);
  }
  pause() {
    this.playing = false;
    this.audio.pause();
    this.emit(true);
  }
  restart() {
    this.seek(0);
    this.play();
  }
  seek(t: number) {
    this.time = THREE.MathUtils.clamp(t, 0, TOTAL);
    this.audio.seek(this.time);
    this.dirty = true;
    this.emit(true);
  }
  seekScene(id: number) {
    const sc = SCENES.find((s) => s.id === id);
    if (!sc) return;
    BodyMotion.cut();
    this.seek(sc.start + 0.05);
  }
  setCameraMode(m: CameraMode) {
    this.cameraMode = m;
    this.controls.enabled = m === 'orbit';
    if (m === 'orbit' && this.lastView) this.startOrbit(this.lastView);
    this.dirty = true;
    this.emit(true);
  }

  /** free-look pivots around the subject of the current shot, never a far-away mountain */
  private startOrbit(view: View) {
    const dir = view.t.clone().sub(view.p);
    const d = Math.min(dir.length(), view.dof ?? 16);
    this.camera.position.copy(view.p);
    this.controls.target.copy(view.p).addScaledVector(dir.normalize(), d);
    this.controls.maxDistance = Math.max(30, d * 3);
    this.controls.update();
  }

  /** render one film frame; dt only drives orbit damping */
  render(dt: number) {
    if (!this.ready) return;
    const time = Math.min(this.time, TOTAL - 0.001);
    const sc = sceneAt(time);
    const stage = this.stage(sc.set);
    const switched = this.active !== sc.set;
    if (switched) {
      this.stages.forEach((s, id) => (s.group.visible = id === sc.set));
      stage.group.visible = true;
      this.active = sc.set;
    }
    if (this.sceneId !== sc.id) {
      this.sceneId = sc.id;
      BodyMotion.cut();
    }
    const local = time - sc.start;
    const strength = WIND[sc.id];
    const gust = 1 + Math.sin(time * 0.9) * 0.25 + Math.sin(time * 2.3) * 0.12;
    const wind = this._wind.set(-2.2, 0.3, -3.2).multiplyScalar(strength * gust);
    windUniforms.uTime.value = time;
    windUniforms.uWind.value = strength * 0.6;
    // O(1) water uniform update on the active stage (no per-frame scene.traverse!)
    const waters = this.stageWaters.get(sc.set);
    if (waters) for (let i = 0; i < waters.length; i++) waters[i].uniforms.time.value = time * 0.55;
    // Feed camera position to Actor so distant crowd cloth uses fast LOD
    Actor.cameraPos.copy(this.camera.position);
    const { view, look } = stage.frame({ scene: sc, local, p: local / sc.duration, time, wind });
    if (switched && this.cameraMode === 'orbit') {
      // free-look starts from the director's shot in every new set
      this.startOrbit(view);
    }
    this.applyCamera(view, time, dt);
    this.applyLook(look, view, time);
    this.grade.uniforms.uTime.value = time;
    const dof = this.quality === 'high' && this.cameraMode === 'auto' && !!view.dof;
    this.bokeh.enabled = dof;
    if (dof) {
      const u = this.bokeh.uniforms as Record<string, THREE.IUniform>;
      u.focus.value = view.dof!;
      u.aperture.value = 0.004 / Math.max(1, view.dof!);
      u.maxblur.value = 0.007;
    }
    this.bloom.enabled = this.quality !== 'low';
    this.composer.render();
    this.frameCount++;
    const now = performance.now();
    const elapsed = now - this.fpsWindowStart;
    if (elapsed >= 500) {
      this.stats = {
        fps: Math.round((this.frameCount * 1000) / elapsed),
        calls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
      };
      this.frameCount = 0;
      this.fpsWindowStart = now;
    }
    this.dirty = false;
  }

  private applyCamera(view: View, time: number, dt: number) {
    this.lastView = view;
    if (this.cameraMode === 'orbit') {
      this.controls.update(dt);
      return;
    }
    this.camera.position.copy(view.p);
    this.camera.position.x += Math.sin(time * 0.53) * 0.012;
    this.camera.position.y += Math.sin(time * 0.71 + 1) * 0.008;
    this.camera.lookAt(view.t);
    // keep the same horizontal framing on narrow screens
    const a = this.camera.aspect;
    const fov = a < 1.5 ? (2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(view.fov) / 2) * Math.min(1.9, 1.5 / a)) * 180) / Math.PI : view.fov;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  private applyLook(l: Look, view: View, time: number) {
    this._tmpCol.set(l.tint);
    const haze = this.sky.set(this.scene, l.sky[0], l.sky[1], l.sky[2], l.sunAz, this._tmpCol, time);
    this.sky.mesh.position.copy(this.camera.position);
    if (l.fogColor) this.fog.color.set(l.fogColor);
    else this.fog.color.copy(haze);
    // characters catch a little of the sky around their outline
    this._sunCol.set(l.sunColor);
    rim.uRimColor.value.copy(haze).lerp(this._sunCol, 0.45);
    rim.uRimK.value = 0.35 + l.sun * 0.1;
    this.fog.density = l.fog;
    this.renderer.toneMappingExposure = l.exposure;
    this.scene.environmentIntensity = l.env;
    this.grade.uniforms.uSat.value = l.sat;
    this.grade.uniforms.uWarm.value = l.warm;

    // shadow frustum follows the subject (zero-allocation)
    const dist = view.p.distanceTo(view.t);
    const half = THREE.MathUtils.clamp(dist * 1.1, 5, 60);
    const focus = this._focus.copy(view.p).lerp(view.t, dist > 30 ? 0.75 : 1);
    const texel = (half * 2) / this.sun.shadow.mapSize.x;
    focus.set(Math.round(focus.x / texel) * texel, Math.round(focus.y / texel) * texel, Math.round(focus.z / texel) * texel);
    const cosEl = Math.cos(l.sunEl);
    const dir = this._dir.set(cosEl * Math.cos(l.sunAz), Math.sin(l.sunEl), cosEl * Math.sin(l.sunAz));
    this.sun.position.copy(focus).addScaledVector(dir, 90);
    this.sun.target.position.copy(focus);
    this.sun.color.copy(this._sunCol);
    this.sun.intensity = l.sun;
    const c = this.sun.shadow.camera;
    if (Math.abs(this._lastShadowHalf - half) > 0.25) {
      this._lastShadowHalf = half;
      c.left = c.bottom = -half;
      c.right = c.top = half;
      c.near = 1;
      c.far = 220;
      c.updateProjectionMatrix();
    }
    this.fillLight.position.set(view.p.x, view.p.y + 1.5, view.p.z);
    this.fillLight.target.position.copy(view.t);
    this.fillLight.intensity = l.fill;
    this.hemi.intensity = 0.35 + l.fill * 0.3;
  }

  private fadeAt(t: number): number {
    if (t > TOTAL - 2.5) return THREE.MathUtils.clamp((t - (TOTAL - 2.5)) / 2.5, 0, 0.92);
    const s = sceneAt(t);
    const prev = SCENES[s.id - 2], next = SCENES[s.id];
    let f = s.id === 1 ? 1 - (t - s.start) / 1.6 : 0;
    if (prev && prev.set !== s.set) f = Math.max(f, 1 - (t - s.start) / 0.7);
    if (next && next.set !== s.set) f = Math.max(f, 1 - (s.end - t) / 0.55);
    return THREE.MathUtils.clamp(f, 0, 1);
  }

  private emit(force = false) {
    const now = performance.now();
    if (!force && now - this.lastEmit < 90) return;
    this.lastEmit = now;
    this.onState({ time: this.time, playing: this.playing, scene: sceneAt(Math.min(this.time, TOTAL - 0.001)), fade: this.fadeAt(this.time), cameraMode: this.cameraMode, quality: this.quality, stats: this.stats });
  }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    let dt = Math.min(0.5, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const ctx = this.audio.ctx;
    if (this.playing && ctx?.state === 'running') {
      if (this.audioClock >= 0) dt = Math.min(1, ctx.currentTime - this.audioClock);
      this.audioClock = ctx.currentTime;
    } else this.audioClock = -1;
    if (this.playing) {
      this.time += dt;
      if (this.time >= TOTAL) {
        this.time = TOTAL;
        this.playing = false;
        this.audio.pause();
        this.emit(true);
      } else this.audio.update(this.time, sceneAt(this.time));
    }
    if (!this.suspended && (this.playing || this.dirty || this.cameraMode === 'orbit')) this.render(dt);
    this.emit();
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    document.removeEventListener('visibilitychange', this.onHidden);
    this.audio.dispose();
    this.controls.dispose();
    this.sky.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
