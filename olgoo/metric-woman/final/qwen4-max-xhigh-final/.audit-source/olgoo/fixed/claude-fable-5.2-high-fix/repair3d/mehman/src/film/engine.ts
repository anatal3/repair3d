import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { LIGHTS, QUALITY, type LightName, type LightPreset, type QualityPreset } from './config';
import { Timeline, smooth, type Subtitle } from './timeline';
import { loadAssets, buildTextures, type Assets, type SkyName, type Textures } from './assets';
import { buildWorld, updateWorld, type World } from './world';
import { People } from './characters';
import { CameraManager } from './camera';
import { AudioManager } from './audio';
import { PostFX } from './postfx';

// Which HDRI sky each lighting mood uses: [panorama, backdrop, reflections]
const SKIES: Record<LightName, [SkyName, number, number]> = {
  night: ['night', 0.48, 0.25],
  predawn: ['dawn', 0.48, 0.36],
  dawn: ['dawn', 0.88, 0.56],
  morning: ['day', 0.96, 0.62],
  day: ['day', 1.0, 0.65],
  sunrise: ['sunset', 1.0, 0.62],
  arrival: ['day', 1.0, 0.65],
  sunset: ['sunset', 0.95, 0.64],
  finalWarm: ['sunset', 0.9, 0.6],
};

// ---------------------------------------------------------------------------
// Film engine: fully automatic cinematic coordinator. Owns the renderer,
// master timeline clock, set visibility, HDRI lighting transitions, automatic
// camera paths, character/crowd/bird choreography, and synced narrator audio.
// OrbitControls are available as an optional free camera and are off by default.
// ---------------------------------------------------------------------------

export interface PlayerState {
  ready: boolean;
  loadProgress: number;
  time: number;
  total: number;
  playing: boolean;
  sceneIndex: number;
  sceneTitle: string;
  sceneTitleEn: string;
  subtitle: Subtitle | null;
  endCard: boolean;
  ended: boolean;
}

interface Callbacks {
  onState: (s: PlayerState) => void;
  onFade: (opacity: number) => void;
}

export class FilmEngine {
  readonly timeline = new Timeline();
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly cam: CameraManager;
  readonly quality: QualityPreset;
  private audio: AudioManager;
  private cb: Callbacks;
  private assets?: Assets;
  private tex?: Textures;
  private world?: World;
  private people?: People;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private clock = new THREE.Timer();
  private raf = 0;
  private frame = 0;
  private lastShot = -1;
  private frameAvg = 16;
  private lastAdapt = 0;
  private ratio = 1;
  private time = 0;
  private playing = false;
  private ready = false;
  private loadProgress = 0;
  private ended = false;
  private lastUi = 0;
  private disposed = false;
  private canvas: HTMLCanvasElement;
  private fx: PostFX;
  private controls: OrbitControls;
  private free = false;
  private lightTmp = { sunDir: new THREE.Vector3(), follow: new THREE.Vector3(), a: new THREE.Color() };

  constructor(canvas: HTMLCanvasElement, audio: AudioManager, quality: 'low' | 'medium' | 'high', cb: Callbacks) {
    this.canvas = canvas;
    this.audio = audio;
    this.cb = cb;
    this.quality = QUALITY[quality];
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.ratio = this.quality.pixelRatio;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping; // tone mapping happens in PostFX
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.25, 2600);
    this.camera.position.set(-118, 76, 118);

    this.hemi = new THREE.HemisphereLight('#bcd9f5', '#c8b08a', 1);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff3dc', 2.55);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(this.quality.shadowMap, this.quality.shadowMap);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.radius = 3;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 600;
    this.scene.add(this.sun, this.sun.target);
    this.scene.fog = new THREE.FogExp2('#e4e3d6', 0.0044);

    this.cam = new CameraManager(this.camera);
    // Optional free-look camera (off by default: the film directs its own camera)
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enabled = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.rotateSpeed = 0.55;
    this.controls.zoomSpeed = 0.7;
    this.controls.minDistance = 1.2;
    this.controls.maxDistance = 420;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.autoRotate = false;
    this.fx = new PostFX(this.renderer, this.scene, this.camera, this.quality.id);

    window.addEventListener('resize', this.onResize);
    this.onResize();
    this.loop();
    this.init();
  }

  private onResize = () => {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.fx.setSize(w, h);
    this.camera.aspect = w / Math.max(h, 1);
    this.camera.updateProjectionMatrix();
  };

  private async init() {
    try {
      const assets = await loadAssets((p) => {
        if (this.disposed) return;
        this.loadProgress = p;
        this.emit();
      });
      if (this.disposed) return;
      this.assets = assets;
      this.tex = buildTextures();
      await document.fonts?.load('bold 64px Vazirmatn', 'خوش').catch(() => undefined);
      if (this.disposed) return;
      this.world = buildWorld(this.assets, this.tex, this.quality);
      this.scene.add(this.world.root);
      this.people = new People(this.assets, this.tex, this.world, this.quality);
      await this.prewarm();
      if (this.disposed) return;
      this.ready = true;
      this.loadProgress = 1;
      this.emit();
    } catch (err) {
      console.error(err);
      this.loadProgress = -1;
      this.emit();
    }
  }

  /** Compiles every shader and uploads every texture per location, so cuts never stall playback. */
  private async prewarm() {
    const sets = this.world!.sets;
    const groups = [['city'], ['sunfield'], ['classroom'], ['bedroom', 'nightsky']];
    const seen = new Set<THREE.Texture>();
    this.scene.environment = this.scene.background = this.assets!.sky.day;
    for (const g of groups) {
      for (const [n, set] of Object.entries(sets)) set.visible = g.includes(n);
      await this.renderer.compileAsync(this.scene, this.camera).catch(() => undefined);
    }
    this.scene.traverse((o) => {
      const mats = (o as THREE.Mesh).material;
      for (const m of ([] as THREE.Material[]).concat(mats ?? []))
        for (const v of Object.values(m)) if (v instanceof THREE.Texture && v.image && !seen.has(v)) {
          seen.add(v);
          this.renderer.initTexture(v);
        }
    });
  }

  // ---------- free camera (OrbitControls) ----------
  setFreeCamera(on: boolean) {
    if (on === this.free) return;
    this.free = on;
    if (on) this.controls.target.copy(this.cam.lookTarget);
    this.controls.enabled = on;
    this.controls.update();
  }

  get freeCamera() {
    return this.free;
  }

  // ---------- transport ----------
  play() {
    if (this.ended) {
      this.time = 0;
      this.ended = false;
    }
    this.playing = true;
    this.audio.setPlaying(true);
    this.emit();
  }

  pause() {
    this.playing = false;
    this.audio.setPlaying(false);
    this.emit();
  }

  restart() {
    this.time = 0;
    this.ended = false;
    this.audio.stopNarration();
    this.play();
  }

  seek(t: number) {
    this.time = Math.min(Math.max(t, 0), this.timeline.total - 0.01);
    this.ended = false;
    this.audio.stopNarration();
    this.emit();
  }

  get stats() {
    return this.fx.stats;
  }

  isPlaying() {
    return this.playing;
  }

  get currentTime() {
    return this.time;
  }

  // ---------- frame loop ----------
  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    this.clock.update();
    const raw = this.clock.getDelta();
    const dt = Math.min(raw, 0.25);
    this.adapt(raw);
    if (!this.ready || !this.world || !this.people) return;

    const total = this.timeline.total;
    if (this.playing) {
      this.time += dt;
      if (this.time >= total) {
        this.time = total;
        this.playing = false;
        this.ended = true;
        this.audio.setPlaying(false);
        this.cb.onFade(1);
      }
    }

    const t = this.time;
    const loc = this.timeline.locate(t);
    const def = loc.scene.def;
    const p = loc.progress;
    const idx = loc.index;

    // Automatic cinematic camera; every shot names the choreography it films
    this.cam.apply(def, p, t, this.free);
    if (this.cam.shot.follow && !this.free) {
      // tracking shot: keyframes are offsets from the walking students
      const sec = (this.cam.shot.walk ?? 0) + this.cam.u * (this.cam.to - this.cam.from) * loc.scene.dur;
      const at = this.people.journeyPoint(sec, this.lightTmp.follow);
      this.camera.position.add(at);
      this.cam.lookTarget.add(at);
      this.camera.lookAt(this.cam.lookTarget);
    }
    if (this.free) {
      this.controls.update();
      this.cam.lookTarget.copy(this.controls.target);
    }
    const shot = this.cam.shot;
    const u = this.cam.u;
    const stage = shot.st;
    const [s0, s1] = shot.sp ?? [0, 1];
    const sp = s0 + (s1 - s0) * u;
    const shotLen = (this.cam.to - this.cam.from) * loc.scene.dur;
    const shotTime = u * shotLen;

    // Show only the physical set the camera currently frames
    const at = this.camera.position;
    const sets = this.world.sets;
    sets.sunfield.visible = at.z > 450;
    sets.bedroom.visible = sets.nightsky.visible = !sets.sunfield.visible && at.x > 400;
    sets.classroom.visible = !sets.sunfield.visible && at.x > 250 && at.x <= 400;
    sets.city.visible = !sets.sunfield.visible && at.x <= 250;
    this.people.flock.setRegion(shot.birds ?? null);

    const light = shot.light ?? def.light;
    this.applyLighting(light[0], light[1], smooth(shot.light ? u : p), stage, sp);

    // Scene-driven environmental & symbolic prop states
    const sunflowerP = stage === 10 ? THREE.MathUtils.clamp((sp - 0.18) / 0.3, 0, 1) : 0;
    const sunRise = stage === 10 ? THREE.MathUtils.clamp((sp - 0.08) / 0.38, 0, 1) : 0;
    const waterOn = stage === 1 && sp > 0.3 && sp < 0.65 ? 1 : 0;
    const wetness = stage === 1 ? THREE.MathUtils.clamp((sp - 0.28) / 0.3, 0, 1) : 0;
    const clockHours = stage === 4 ? 22.0 + sp * 7.5 : stage === 3 ? 9.5 + sp * 0.45 : stage === 12 ? 9.0 + sp * 6.5 : 16.5;
    const bookOpen = stage === 12 ? 1 : stage === 14 ? THREE.MathUtils.smoothstep(sp, 0.02, 0.16) : 0;
    const pageTurn = stage === 12 ? sp * 3.0 : 0;
    const treeGrowth = stage === 12 ? THREE.MathUtils.smoothstep(sp, 0.34, 0.7) : stage > 12 ? 1 : 0.35;

    updateWorld(this.world, t, dt, {
      wind: def.wind,
      sunflowerP,
      waterOn,
      wetness,
      sunRise,
      clockHours,
      bookOpen,
      pageTurn,
      treeGrowth,
    });

    this.people.update(t, stage, shotTime + s0 * 30, sp, (shot.walk ?? 0) + shotTime, this.camera);

    this.frame++;
    this.renderer.shadowMap.needsUpdate = !this.playing || this.frame % (this.quality.id === 'low' ? 3 : 2) === 0 || this.quality.id === 'high';
    const key = idx * 100 + this.cam.shotIndex;
    this.fx.render(this.camera.position.distanceTo(this.cam.lookTarget), key !== this.lastShot, t, shot.mix && this.cam.shotIndex ? shotTime / shot.mix : 1);
    this.lastShot = key;

    // Synchronize the single Iranian Persian narrator audio & balanced soundscape
    const clip = this.timeline.clipAt(t);
    this.audio.syncNarration(clip, t, this.playing);
    this.audio.update(
      {
        index: idx,
        local: loc.local,
        progress: p,
        music: def.music,
        joyful: def.joyfulMusic,
        wind: def.wind,
        murmur: def.murmur,
        birds: !!shot.birds,
        steps: !!def.steps,
        water: waterOn > 0,
        hush: stage === 10 ? THREE.MathUtils.smoothstep(sp, 0.2, 0.42) : 0,
        clapping: stage === 10 && sp > 0.74 && idx === 8,
      },
      !!clip,
    );

    // Smooth cinematic fades between scenes & slow final fade-out
    const inF = Math.min(1, loc.local / 0.75);
    const outDur = def.showEndCard ? 2.4 : 0.75;
    const outF = Math.min(1, (loc.scene.dur - loc.local) / outDur);
    const fade = 1 - Math.min(inF, outF);
    this.cb.onFade(this.ended ? 1 : fade);

    if (performance.now() - this.lastUi > 80) {
      this.lastUi = performance.now();
      this.emit();
    }
  };

  private adapt(raw: number) {
    if (!this.playing || raw > 1) return;
    this.frameAvg += (raw * 1000 - this.frameAvg) * 0.05;
    const now = performance.now();
    if (now - this.lastAdapt < 3000) return;
    let next = this.ratio;
    if (this.frameAvg > 36) next = Math.max(0.6, this.ratio * 0.85);
    else if (this.frameAvg < 19) next = Math.min(this.quality.pixelRatio, this.ratio * 1.1);
    this.lastAdapt = now;
    if (Math.abs(next - this.ratio) < 0.02) return;
    this.ratio = next;
    this.renderer.setPixelRatio(next);
    this.fx.setPixelRatio(next);
    this.onResize();
  }

  private applyLighting(from: LightName, to: LightName, k: number, idx: number, progress: number) {
    if (!this.world || !this.assets) return;
    const A: LightPreset = LIGHTS[from];
    const B: LightPreset = LIGHTS[to];
    const lerp = (a: number, b: number) => a + (b - a) * k;
    const color = (target: THREE.Color, a: string, b: string) => target.set(a).lerp(this.lightTmp.a.set(b), k);
    color(this.sun.color, A.sunColor, B.sunColor);
    color(this.hemi.color, A.hemiSky, B.hemiSky);
    color(this.hemi.groundColor, A.hemiGround, B.hemiGround);
    this.lightTmp.sunDir.set(lerp(A.sun[0], B.sun[0]), lerp(A.sun[1], B.sun[1]), lerp(A.sun[2], B.sun[2])).normalize();

    const x = this.camera.position.x;
    const z = this.camera.position.z;
    const indoor = x > 250 && z < 400;
    const inClass = indoor && x < 400;

    this.sun.intensity = lerp(A.sunI, B.sunI) * 0.84; // softer key light
    this.hemi.intensity = lerp(A.hemiI, B.hemiI) * (inClass ? 1.9 : indoor ? 0.85 : 0.72); // generous sky fill = soft shadows
    this.renderer.toneMappingExposure = lerp(A.exposure, B.exposure) * (inClass ? 1.25 : 1);

    // Skyline outside the bedroom window: lit windows at night, warm plaster by day
    const glow = (n: LightName) => (n === 'night' ? 1.1 : n === 'predawn' ? 0.55 : n === 'dawn' ? 0.12 : 0);
    const lit = lerp(glow(from), glow(to));
    this.world.nightWall.emissiveIntensity = lit;
    this.world.nightWall.color.set('#d9b794').lerp(this.lightTmp.a.set('#3b3f52'), Math.min(1, lit));

    const sa = SKIES[from];
    const sb = SKIES[to];
    const sky = k < 0.5 ? sa : sb;
    const tex = this.assets.sky[sky[0]];
    if (this.scene.background !== tex) {
      this.scene.background = tex;
      this.scene.environment = tex;
    }
    const dip = sa[0] === sb[0] ? 1 : 0.55 + Math.min(0.45, Math.abs(k - 0.5) * 2);
    this.scene.backgroundIntensity = lerp(sa[1], sb[1]) * dip;
    this.scene.environmentIntensity = lerp(sa[2], sb[2]) * (indoor ? 0.55 : 1);

    const fog = this.scene.fog as THREE.FogExp2;
    color(fog.color, A.fog, B.fog);
    const height = this.camera.position.y;
    // In Scene 13 (idx 12) the misty garden path clears gradually as understanding grows!
    const pathMist = idx === 12 && z < -5 ? 0.018 * (1 - progress * 0.85) : 0;
    fog.density = pathMist || (indoor ? 0 : lerp(A.fogD, B.fogD) * (height > 80 ? 0.16 : 0.34));

    const target = this.cam.lookTarget;
    const extent = THREE.MathUtils.clamp(this.camera.position.distanceTo(target) * 0.9, 16, 130);
    this.sun.target.position.set(target.x, 0, target.z);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.lightTmp.sunDir, 220);
    const sc = this.sun.shadow.camera;
    if (Math.abs(sc.right - extent) > 1) {
      sc.left = sc.bottom = -extent;
      sc.right = sc.top = extent;
      sc.updateProjectionMatrix();
    }

    // Bedroom & study lights: cool moonlight at night, shifting sunbeams in Scene 13, warm gold in Final Scene
    const night = from === 'night';
    this.world.bedLamp.intensity = night ? 6.5 - k * 3 : 0.7;
    for (const l of this.world.classLamps) l.intensity = 14;
    this.world.classSun.intensity = 60;
    this.world.bedSun.intensity = night ? 30 : idx === 5 ? 18 : idx === 12 ? 35 + progress * 35 : idx === 14 ? 58 : 44;
    this.world.bedSun.color.set(night ? '#8cb2f0' : idx === 14 ? '#ffd28e' : '#ffdfb0');
    // Warm daylight beam falls directly across the study desk & open textbook at (-0.55, 0.6, -3.48)!
    const beamX = idx === 12 ? -1.1 + progress * 1.1 : -0.55;
    this.world.bedSun.target.position.set(beamX, 0.58, -3.48);
    this.world.gardenLight.intensity = night ? 0 : from === 'predawn' ? 8 + k * 18 : idx === 12 ? 18 + progress * 20 : 16;

    // Soft warm stage backlight during Arrival & Speech (Scenes 11 & 12) for dignified silhouette
    this.world.stageLight.intensity = idx === 10 || idx === 11 ? 85 : 0;
  }

  private emit() {
    const loc = this.timeline.locate(this.time);
    const subtitle = this.timeline.subtitleAt(this.time);
    const def = loc.scene.def;
    this.cb.onState({
      ready: this.ready,
      loadProgress: this.loadProgress,
      time: this.time,
      total: this.timeline.total,
      playing: this.playing,
      sceneIndex: loc.index,
      sceneTitle: loc.scene.title,
      sceneTitleEn: loc.scene.titleEn,
      subtitle,
      endCard: !!def.showEndCard && this.time >= this.timeline.clips[this.timeline.clips.length - 1].start,
      ended: this.ended,
    });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    this.audio.stopNarration();
    this.controls.dispose();
    this.fx.dispose();
    this.renderer.dispose();
  }
}
