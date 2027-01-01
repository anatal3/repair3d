import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Actor, ActorSpec } from './actor';
import { BodyMotion } from './motion';
import { afrasiabSpec, arashSpec, soldierSpec, villagerSpec } from './sets/common';
import { carpetTexture } from './textures';
import { makeArrow } from './weapons';

export type Pose = 'stand' | 'talk' | 'walk' | 'bow' | 'kneel';
export type Shot = 'full' | 'face';
export interface Subject { id: string; name: string; about: string; spec: ActorSpec }

export const CAST: Subject[] = [
  { id: 'arash', name: 'آرش کمان‌گیر', about: 'پیشانی‌بند بافته با نگین فیروزه، قبای بته‌جقه، شال سرخ و کمان خمیده', spec: arashSpec },
  { id: 'afrasiab', name: 'افراسیاب', about: 'فرمانروای توران با تاج کنگره‌دار، گوی ابریشمی و ریش بلند', spec: afrasiabSpec },
  { id: 'iran', name: 'سرباز ایرانی', about: 'کلاه‌خود قلم‌زده با پرِ سرخ، زره حلقه‌ای گردن و زره فلسی برنزی', spec: soldierSpec('iran', 4) },
  { id: 'turan', name: 'سرباز تورانی', about: 'کلاه آهنی نوک‌تیز با حاشیه‌ی خز و زره فلسی آهنی', spec: soldierSpec('turan', 3) },
  { id: 'elder', name: 'پیرمرد', about: 'دستار پیچیده، ریش سپید بلند و عصا', spec: villagerSpec('elder', 1) },
  { id: 'mother', name: 'بانوی ایرانی', about: 'سربند زرین و مرواریددوزی هخامنشی، شال حریر روان، طوق زرین و پیراهن ابریشمی چین‌دار ایران باستان', spec: villagerSpec('mother', 0) },
  { id: 'girl', name: 'دختر ایرانی', about: 'سربند گل‌دوزی با نگین فیروزه، گیسوان بسته و پیراهن ابریشمی ساسانی', spec: villagerSpec('girl', 1) },
  { id: 'boy', name: 'پسر', about: 'قبای کوتاه با حاشیه‌ی زردوزی', spec: villagerSpec('child', 6) },
  { id: 'man', name: 'مرد روستایی', about: 'کلاه نمدی، ریش کوتاه و قبای ساده', spec: villagerSpec('man', 9) },
];

const built = new Map<string, Actor>();

/** A small photo studio: one character on a carpet, free camera, a few poses. */
export class Studio {
  private renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.03, 60);
  private controls: OrbitControls;
  private actor?: Actor;
  private extras: THREE.Object3D[] = [];
  private arrow = makeArrow();
  private pose: Pose = 'stand';
  private shot: Shot = 'full';
  private clock = 0;
  private last = performance.now();
  private raf = 0;
  private observer: ResizeObserver;

  constructor(private host: HTMLElement) {
    const r = this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    host.appendChild(r.domElement);
    const pmrem = new THREE.PMREMGenerator(r);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.45;
    pmrem.dispose();

    const key = new THREE.DirectionalLight('#ffe4bd', 2.9);
    key.position.set(1.6, 3.2, 2.4);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = key.shadow.camera.bottom = -1.6;
    key.shadow.camera.right = key.shadow.camera.top = 2.4;
    key.shadow.bias = -0.0002;
    key.shadow.normalBias = 0.012;
    key.shadow.radius = 4;
    const fill = new THREE.DirectionalLight('#bcd2ff', 0.7);
    fill.position.set(-2.6, 1.4, 1.6);
    const back = new THREE.DirectionalLight('#ffb470', 2.4);
    back.position.set(-1.2, 2.4, -2.6);
    this.scene.add(key, fill, back, new THREE.HemisphereLight('#dfe8ff', '#4a3626', 0.45));

    const stone = new THREE.MeshStandardMaterial({ color: '#4a3c33', roughness: 0.85 });
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.14, 0.1, 72), stone);
    plinth.position.y = -0.052;
    plinth.receiveShadow = true;
    const rug = new THREE.Mesh(new THREE.CircleGeometry(0.98, 72).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: carpetTexture(), roughness: 1 }));
    rug.position.y = 0.001;
    rug.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.055, 0.012, 8, 96).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#c9a35c', metalness: 0.9, roughness: 0.3 }));
    this.scene.add(plinth, rug, ring);

    this.controls = new OrbitControls(this.camera, r.domElement);
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.minDistance = 0.35;
    this.controls.maxDistance = 6;
    this.controls.maxPolarAngle = Math.PI * 0.56;

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
    this.raf = requestAnimationFrame(this.loop);
  }

  private resize() {
    const w = this.host.clientWidth || 640, h = this.host.clientHeight || 480;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.8 ? 44 : 30;
    this.camera.updateProjectionMatrix();
  }

  show(id: string): void {
    const subject = CAST.find((c) => c.id === id) ?? CAST[0];
    if (this.actor) this.scene.remove(this.actor.root, ...this.extras);
    let a = built.get(subject.id);
    if (!a) built.set(subject.id, (a = new Actor({ ...subject.spec, detail: 'hero' })));
    this.actor = a;
    this.extras = [...a.extras];
    this.scene.add(a.root, ...this.extras);
    a.place(0, 0, 0, 0);
    a.ground = () => 0;
    BodyMotion.cut();
    this.frame(this.shot);
  }

  setPose(p: Pose): void {
    this.pose = p;
    this.clock = 0;
    BodyMotion.cut();
    this.frame(this.shot);
  }

  frame(shot: Shot): void {
    this.shot = shot;
    const a = this.actor;
    if (!a) return;
    this.apply(0);
    const k = a.scale;
    if (shot === 'face') {
      const t = a.faceWorld(new THREE.Vector3());
      const dir = a.headForward(new THREE.Vector3()).setY(0).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.42);
      t.y -= 0.01 * k;
      this.controls.target.copy(t);
      this.camera.position.copy(t).addScaledVector(dir, 0.92 * k).add(new THREE.Vector3(0, 0.02, 0));
    } else {
      const low = this.pose === 'kneel' ? 0.3 : 0;
      this.controls.target.set(0, 0.96 * k - low, 0);
      this.camera.position.set(1.25, 1.35 * k - low, 3.9 * Math.max(0.8, k));
    }
    this.controls.update();
  }

  private apply(dt: number): void {
    const a = this.actor;
    if (!a) return;
    this.clock += dt;
    const t = this.clock + 0.01;
    let speak = 0;
    this.arrow.visible = false;
    if (this.pose === 'walk') a.pose(a.spec.female ? 'walkF' : 'walkSlow', t);
    else if (this.pose === 'talk') {
      a.pose('talk', t);
      speak = Math.max(0, Math.sin(t * 11) * 0.6 + Math.sin(t * 6.3) * 0.5) * (Math.sin(t * 1.4) > -0.4 ? 1 : 0);
    } else if (this.pose === 'kneel') a.pose('kneel', 99);
    else if (this.pose === 'bow' && a.bow) {
      const u = THREE.MathUtils.clamp(((t % 6) - 0.4) / 2.8, 0, 1);
      if (u < 1) a.pose('bowPull', (1 - Math.pow(1 - u, 1.45)) * 2.49);
      else a.pose('bowHold', 0);
    } else a.pose('idle', t * 0.8);
    a.expression(this.pose === 'bow' ? 'resolve' : 'calm', t, speak);
    a.grip.r = this.pose === 'bow' && a.bow ? 0.8 : a.spec.spear || a.spec.staff ? 1 : 0;
    a.shieldMode = 'auto';
    Actor.cameraPos.copy(this.camera.position);
    a.update(t, new THREE.Vector3(-0.5, 0.05, -0.8), 0);
    if (a.bow) {
      if (this.pose === 'bow') {
        a.holdBow('hand');
        const { nock, dir } = a.drawBow(t);
        if (!this.arrow.parent) this.scene.add(this.arrow);
        a.seatArrow(this.arrow, nock, dir);
      } else a.holdBow('back');
    }
  }

  /** draw one frame right now (used by the loop and by automated checks) */
  render(dt = 0): void {
    this.apply(dt);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.render(dt);
  };

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    this.controls.dispose();
    if (this.actor) this.scene.remove(this.actor.root, ...this.extras);
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
