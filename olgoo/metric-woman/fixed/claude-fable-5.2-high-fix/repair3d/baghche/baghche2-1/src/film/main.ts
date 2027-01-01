// Film core: wires the asset loader, timeline, scene, camera, audio and subtitle managers and runs the
// render loop. The film is a pure function of film time; while playing, the narrator audio is the clock.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadAssets } from './asset-loader';
import { TimelineManager } from './timeline-manager';
import { SceneManager } from './scene-manager';
import { CameraManager } from './camera-manager';
import { AudioManager } from './audio-manager';
import { SubtitleManager } from './subtitle-manager';

export type Quality = 'low' | 'medium' | 'high';
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, sat: { value: 1 }, warm: { value: 0 }, vig: { value: 0.4 }, time: { value: 0 }, grain: { value: 0.035 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float sat; uniform float warm; uniform float vig; uniform float time; uniform float grain; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv); float l = dot(c.rgb, vec3(0.2126,0.7152,0.0722));
      c.rgb = mix(vec3(l), c.rgb, sat); c.rgb *= vec3(1.0 + warm, 1.0 + warm*0.3, 1.0 - warm);
      c.rgb = mix(c.rgb, c.rgb*c.rgb*(3.0-2.0*c.rgb), 0.22);
      float d = distance(vUv, vec2(0.5)); c.rgb *= 1.0 - vig * smoothstep(0.3, 0.95, d);
      float n = fract(sin(dot(vUv*vec2(1280.0,720.0) + time, vec2(12.9898,78.233))) * 43758.5453); c.rgb += (n - 0.5) * grain;
      gl_FragColor = vec4(clamp(c.rgb, 0.0, 1.0), 1.0); }`,
};

export interface FilmUI { sub: HTMLElement; title: HTMLElement; fade: HTMLElement; onTime: (t: number, dur: number) => void; onState: (playing: boolean, ended: boolean) => void }

export class Film {
  renderer: THREE.WebGLRenderer; tl = new TimelineManager(); cam: CameraManager; scenes!: SceneManager; audio = new AudioManager(); subs: SubtitleManager;
  t = 0; playing = false; ended = false; quality: Quality = 'medium';
  private composer!: EffectComposer; private grade!: ShaderPass; private bokeh!: BokehPass; private controls!: OrbitControls;
  private raf = 0; private last = 0; private dirty = true; private disposed = false; private lastUi = -1; private freeLook = false;

  constructor(private container: HTMLElement, private ui: FilmUI) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);
    this.cam = new CameraManager(16 / 9);
    this.subs = new SubtitleManager(this.tl.cues, this.tl.titles, ui.sub, ui.title);
  }
  async load(onProgress: (p: number, label: string) => void) {
    await Promise.all([loadAssets((p) => onProgress(p * 0.35, 'بارگذاری مدل‌ها و بافت‌ها')), this.audio.load()]);
    this.scenes = new SceneManager(this.renderer, this.tl, this.cam);
    await this.scenes.build((p, label) => onProgress(0.35 + p * 0.65, label ? 'ساخت صحنه: ' + label : ''));
    const rt = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scenes.scene, this.cam.camera));
    this.bokeh = new BokehPass(this.scenes.scene, this.cam.camera, { focus: 4, aperture: 0.0012, maxblur: 0.0045 }); this.composer.addPass(this.bokeh);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader); this.composer.addPass(this.grade);
    // Orbit controls are only active while the film is paused ("look around the frozen frame").
    this.controls = new OrbitControls(this.cam.camera, this.renderer.domElement); this.controls.enabled = false; this.controls.enableDamping = true; this.controls.dampingFactor = 0.08; this.controls.enablePan = false;
    this.controls.addEventListener('start', () => (this.freeLook = true));
    this.setQuality(this.quality); this.resize();
    window.addEventListener('resize', this.resize);
    this.last = performance.now(); this.loop();
  }
  resize = () => {
    const w = this.container.clientWidth || 1280, h = this.container.clientHeight || 720;
    const pr = this.quality === 'low' ? 1 : Math.min(window.devicePixelRatio || 1, this.quality === 'high' ? 2 : 1.5);
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%'; this.renderer.domElement.style.height = '100%';
    this.composer?.setPixelRatio(pr); this.composer?.setSize(w, h);
    this.cam.camera.aspect = w / h; this.cam.camera.updateProjectionMatrix(); this.dirty = true;
  };
  setQuality(q: Quality) {
    this.quality = q; if (!this.scenes) return;
    this.renderer.shadowMap.enabled = q !== 'low'; this.scenes.sun.castShadow = q !== 'low'; this.scenes.setShadowSize(q === 'high' ? 4096 : 2048);
    this.bokeh.enabled = q === 'high'; this.scenes.scene.traverse((o: any) => { if (o.material) o.material.needsUpdate = true; });
    this.resize();
  }
  play() { if (this.ended) { this.t = 0; this.ended = false; } this.playing = true; this.freeLook = false; this.controls.enabled = false; this.audio.play(this.t); this.ui.onState(true, false); }
  pause() { this.playing = false; this.audio.pause(); this.controls.target.copy(this.cam.target); this.controls.enabled = true; this.ui.onState(false, this.ended); }
  restart() { this.seek(0); this.play(); }
  seek(t: number) { this.t = Math.max(0, Math.min(this.tl.duration - 0.05, t)); this.ended = false; this.freeLook = false; this.audio.seek(this.t); this.dirty = true; }
  setVolume(v: number) { this.audio.setVolume(v); }
  setSubtitles(on: boolean) { this.subs.enabled = on; this.dirty = true; }

  private loop = () => {
    if (this.disposed) return; this.raf = requestAnimationFrame(this.loop);
    const now = performance.now(); const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    if (this.playing) {
      this.t += dt; const a = this.audio.clock();
      if (a !== null) { const err = a - this.t; if (Math.abs(err) > 0.25) this.t = a; else this.t += err * 0.1; }
      if (this.t >= this.tl.duration - 0.05) { this.t = this.tl.duration - 0.05; this.playing = false; this.ended = true; this.audio.pause(); this.ui.onState(false, true); }
      this.dirty = true;
    }
    if (this.dirty && !this.freeLook) {
      const sc = this.scenes; sc.apply(this.t); if (!this.playing) this.controls.target.copy(this.cam.target);
      const fade = Math.max(this.tl.fade(this.t), sc.fadeExtra);
      this.ui.fade.style.opacity = fade.toFixed(3);
      this.subs.update(this.t);
      if (this.playing) this.audio.update(this.t, sc.mood, sc.amb, sc.localU, this.tl.narrating(this.t), this.tl.fade(this.t));
      if (Math.abs(this.t - this.lastUi) > 0.2) { this.lastUi = this.t; this.ui.onTime(this.t, this.tl.duration); }
      this.dirty = false; this.render();
    } else if (!this.playing && this.controls.enabled) { this.controls.update(); this.render(); }
  };
  private render() {
    const g = this.scenes.grade; this.renderer.toneMappingExposure = g.exposure;
    if (this.quality === 'low') { this.renderer.render(this.scenes.scene, this.cam.camera); return; }
    const u = this.grade.uniforms; u.sat.value = g.sat; u.warm.value = g.warm; u.vig.value = g.vig; u.time.value = (this.t * 60) % 1000;
    (this.bokeh.uniforms as any).focus.value = this.cam.focus;
    this.composer.render();
  }
  dispose() { this.disposed = true; cancelAnimationFrame(this.raf); window.removeEventListener('resize', this.resize); this.audio.pause(); this.renderer.dispose(); this.renderer.domElement.remove(); }
}
