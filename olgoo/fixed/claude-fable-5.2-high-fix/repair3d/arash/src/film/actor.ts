import * as THREE from 'three';
import { humanClip, models, tex } from './assets';
import { BodyMotion, GROUNDED_LOW, Ground, STANDING, SilkVeil, Skirt, solveLimb, turnWorld, worldPos } from './motion';
import { makePersianTorque, makeSash } from './character/attire';
import { Drape } from './character/drape';
import { Strand, StrandStyle, lashes, ribbons, rng, sprout } from './character/groom';
import { Headgear, Radius, makeHeadgear } from './character/headgear';
import { MORPH, addFaceMorphs } from './character/morphs';
import { Profile } from './character/profile';
import { boneBindMatrix, refined } from './character/refine';
import { Face, clothMaterial, eyeMaterial, hairMaterial, skinMaterial, strandMaterial, withRim } from './character/shading';
import { brocade, persianSilk, persianVeilSilk } from './character/textiles';
import { Bow, makeBow, makeQuiver, makeShield, makeSpear, makeStaff, mats } from './weapons';

export type { Headgear };
export interface ActorSpec {
  female?: boolean;
  outfit: 'ranger' | 'peasant';
  /** ranger: replaces the green cloth; peasant: tints the whole garment */
  cloth: string;
  leather?: string;
  hair?: 'hair_long' | 'hair_parted' | 'hair_buns' | 'hair_buzzed' | null;
  beard?: boolean;
  longBeard?: boolean;
  hairColor?: string;
  skin?: string;
  headgear?: Headgear;
  headColor?: string;
  cloak?: string;
  cloakLength?: number;
  scale?: number;
  child?: boolean;
  quiver?: boolean;
  bow?: boolean;
  spear?: boolean;
  shield?: 'iran' | 'turan';
  staff?: boolean;
  pauldron?: boolean;
  phase?: number;
  /** long skinned garment over the outfit */
  robe?: 'dress' | 'long' | 'tunic';
  robeColor?: string;
  /** 'hero' = densest mesh and grooming; 'bake' = lightest, for distant instanced ranks */
  detail?: 'hero' | 'bake';
  /** embroidered borders on the garment */
  trim?: string;
  /** coat of metal scales over chest and hips */
  armor?: string;
  /** shawl wound round the waist */
  sash?: string;
}

/** clips that are a single movement; everything else loops */
const ONCE = new Set(['kneel', 'bowPull', 'bowRelease', 'climbUp', 'layUp']);
export type Mood = 'calm' | 'worry' | 'resolve' | 'closed';

const V = THREE.Vector3;
const Q = THREE.Quaternion;

/* ----------------------------------------------------------------------------------------------- face */
const faces = new Map<string, Face>();
/** position of the eyes in the bind pose, read from the eye mesh */
function measureFace(head: 'head_m' | 'head_f'): Face {
  let face = faces.get(head);
  if (face) return face;
  const scene = models[head].scene;
  scene.updateMatrixWorld(true);
  let eyes: THREE.SkinnedMesh | undefined;
  scene.traverse((o) => {
    const sm = o as THREE.SkinnedMesh;
    if (!eyes && sm.isSkinnedMesh && /Eyes/i.test((sm.material as THREE.Material).name)) eyes = sm;
  });
  const bind = refined(eyes!, 1).attributes.aBind;
  let x = 0, y = 0, z = -1;
  for (let i = 0; i < bind.count; i++) {
    x += Math.abs(bind.getX(i));
    y += bind.getY(i);
    z = Math.max(z, bind.getZ(i));
  }
  face = { eyeX: x / bind.count, eyeY: y / bind.count, eyeZ: z, female: head === 'head_f' };
  faces.set(head, face);
  return face;
}

/* ----------------------------------------------------------------------------------------------- grooming */
const { smoothstep } = THREE.MathUtils;
type Groom = 'beard' | 'beardLong' | 'hair' | 'short' | 'buzz' | 'brow' | 'lash';

function groomStyle(kind: Groom, face: Face, hero: boolean, covered: boolean): StrandStyle {
  const mouthY = face.eyeY - 0.072;
  const notFace = (p: THREE.Vector3) => !(p.z > face.eyeZ - 0.04 && p.y < face.eyeY + 0.038 && Math.abs(p.x) < 0.056) && (!covered || p.y < face.eyeY + 0.035);
  const scalp = (p: THREE.Vector3) => (p.y > face.eyeY + 0.062 ? new V(Math.sign(p.x || 1) * 0.85, -0.35, -0.55) : new V(p.x * 1.5, -1, -0.22));
  const beardFlow = (p: THREE.Vector3) =>
    p.y > mouthY - 0.003 && Math.abs(p.x) < 0.034 && p.z > face.eyeZ - 0.035 ? new V(Math.sign(p.x) || 1, -0.5, 0.05) : new V(p.x * 3.5, -1, 0.22);
  const notLips = (p: THREE.Vector3) => !(Math.abs(p.x) < 0.02 && Math.abs(p.y - mouthY) < 0.007);
  const chin = (p: THREE.Vector3) => 1 - smoothstep(p.y, face.eyeY - 0.13, face.eyeY - 0.09);
  switch (kind) {
    case 'beard':
      return { count: hero ? 3600 : 1100, length: 0.0135, jitter: 0.5, segs: 3, lift: 0.42, droop: 0.45, wave: 0.0022, flow: beardFlow, keep: notLips, lengthAt: (p) => 1 + chin(p) * 0.7 };
    case 'beardLong':
      return { count: hero ? 2200 : 900, length: 0.05, jitter: 0.45, segs: 5, lift: 0.22, droop: 0.75, wave: 0.0045, flow: (p) => new V(p.x * 1.6, -1, 0.3), keep: (p) => p.y < mouthY - 0.02 && notLips(p), lengthAt: (p) => 0.45 + chin(p) * 0.9 };
    case 'hair':
      return { count: hero ? 5200 : 1600, length: 0.045, jitter: 0.45, segs: 4, lift: 0.07, droop: 0.32, wave: 0.0038, flow: scalp, keep: notFace };
    case 'short':
      return { count: hero ? 3600 : 1300, length: 0.026, jitter: 0.45, segs: 3, lift: 0.14, droop: 0.2, wave: 0.0022, flow: scalp, keep: notFace };
    case 'buzz':
      return { count: hero ? 2600 : 1100, length: 0.007, jitter: 0.4, segs: 1, lift: 0.7, droop: 0, wave: 0, flow: scalp, keep: notFace };
    default:
      return { count: hero ? 420 : 200, length: 0.0068, jitter: 0.4, segs: 2, lift: 0.22, droop: 0, wave: 0, flow: (p) => new V(Math.sign(p.x), 0.65 - Math.abs(p.x) * 17, 0.05) };
  }
}

const groomCache = new Map<string, THREE.BufferGeometry>();
/** strand geometry is shared by everyone who wears the same hair */
function groomGeometry(key: string, make: () => Strand[], D: THREE.Matrix4, morph?: { kind: 'brow' | 'skin'; face: Face }): THREE.BufferGeometry {
  let g = groomCache.get(key);
  if (!g) groomCache.set(key, (g = ribbons(make(), D.clone().invert(), true, morph)));
  return g;
}

/* ----------------------------------------------------------------------------------------------- skinned robe & silk veil */
const robeMats = new Map<string, THREE.MeshStandardMaterial>();
function robeMaterial(color: string, persianWoman = false): THREE.MeshStandardMaterial {
  const key = `${color}:${persianWoman ? 'pw' : 'std'}`;
  let mat = robeMats.get(key);
  if (!mat) {
    mat = withRim(new THREE.MeshPhysicalMaterial({
      map: persianWoman ? persianSilk(color) : brocade(color),
      roughness: persianWoman ? 0.72 : 0.86,
      side: THREE.DoubleSide,
      normalMap: tex.linen_n,
      normalScale: new THREE.Vector2(persianWoman ? 0.55 : 0.7, persianWoman ? 0.55 : 0.7),
      sheen: persianWoman ? 0.68 : 0.45,
      sheenColor: new THREE.Color(color).lerp(new THREE.Color(persianWoman ? '#fff2d0' : '#ffffff'), 0.45),
      sheenRoughness: persianWoman ? 0.48 : 0.6,
      envMapIntensity: persianWoman ? 0.52 : 0.45,
      // wins against the garment underneath where they nearly touch
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12,
    }));
    robeMats.set(key, mat);
  }
  return mat;
}

const veilMats = new Map<string, THREE.MeshPhysicalMaterial>();
function silkVeilMaterial(color: string): THREE.MeshPhysicalMaterial {
  let mat = veilMats.get(color);
  if (!mat) {
    mat = withRim(new THREE.MeshPhysicalMaterial({
      map: persianVeilSilk(color),
      roughness: 0.66,
      side: THREE.DoubleSide,
      normalMap: tex.linen_n,
      normalScale: new THREE.Vector2(0.45, 0.45),
      sheen: 0.82,
      sheenColor: new THREE.Color(color).lerp(new THREE.Color('#fff5dc'), 0.55),
      sheenRoughness: 0.42,
      envMapIntensity: 0.55,
    }));
    veilMats.set(color, mat);
  }
  return mat;
}

/* ----------------------------------------------------------------------------------------------- cloth cloak */
const cloakMats = new Map<string, THREE.MeshPhysicalMaterial>();
function cloakMaterial(color: string): THREE.MeshPhysicalMaterial {
  let mat = cloakMats.get(color);
  if (!mat) {
    mat = withRim(new THREE.MeshPhysicalMaterial({
      map: brocade(color), roughness: 0.82, side: THREE.DoubleSide, normalMap: tex.linen_n, normalScale: new THREE.Vector2(0.7, 0.7),
      sheen: 0.6, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.4), sheenRoughness: 0.55, envMapIntensity: 0.4,
    }));
    cloakMats.set(color, mat);
  }
  return mat;
}

class Cloak {
  readonly mesh: THREE.Mesh;
  private cols: number;
  private rows: number;
  private pos: THREE.Vector3[] = [];
  private prev: THREE.Vector3[] = [];
  private links: [number, number, number][] = [];
  private t = -1e9;
  private epoch = -1;
  private drape: Drape;
  constructor(private actor: Actor, color: string, private length: number) {
    const hero = actor.spec.detail === 'hero';
    this.cols = hero ? (length < 0.9 ? 8 : 11) : 7;
    this.rows = hero ? (length < 0.9 ? 8 : 13) : 8;
    for (let i = 0; i < this.cols * this.rows; i++) {
      this.pos.push(new V());
      this.prev.push(new V());
    }
    this.drape = new Drape(this.cols, this.rows, false, hero ? 4 : 2, hero ? 3 : 2, 4, 0.022 * actor.scale, 1);
    this.mesh = new THREE.Mesh(this.drape.geometry, cloakMaterial(color));
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }
  private anchor(u: number, L: THREE.Vector3, R: THREE.Vector3, back: THREE.Vector3, out: THREE.Vector3) {
    out.copy(R).lerp(L, u);
    const arc = Math.sin(u * Math.PI);
    out.addScaledVector(back, (0.085 + arc * 0.075) * this.actor.scale);
    out.y += (0.055 - arc * 0.012) * this.actor.scale;
  }
  private rest(c1: number, r1: number, c2: number, r2: number) {
    const w = (r: number) => (0.42 + (r / (this.rows - 1)) * 0.5) * this.actor.scale;
    const x1 = (c1 / (this.cols - 1) - 0.5) * w(r1), x2 = (c2 / (this.cols - 1) - 0.5) * w(r2);
    const dy = ((r2 - r1) / (this.rows - 1)) * this.length * this.actor.scale;
    return Math.hypot(x2 - x1, dy);
  }
  private buildLinks() {
    const { cols, rows } = this;
    const id = (c: number, r: number) => r * cols + c;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [-1, 1], [0, 2]]) {
          const c2 = c + dc, r2 = r + dr;
          if (c2 >= 0 && c2 < cols && r2 < rows) this.links.push([id(c, r), id(c2, r2), this.rest(c, r, c2, r2)]);
        }
      }
  }
  update(time: number, wind: THREE.Vector3, lod = 1) {
    const a = this.actor;
    const L = a.boneWorld('upperarm_l', new V());
    const R = a.boneWorld('upperarm_r', new V());
    const fwd = a.chestForward(new V()).setY(0);
    const lying = fwd.lengthSq() < 0.2;
    if (lying) fwd.set(0, 1, 0);
    const back = fwd.normalize().clone().negate();
    let dt = time - this.t;
    let steps = Math.min(lod > 0.5 ? 6 : 2, Math.max(1, Math.round(dt * 60)));
    if (!this.links.length) this.buildLinks();
    if (dt === 0) return;
    if (dt < 0 || dt > 1.2 || this.epoch !== BodyMotion.epoch) {
      for (let r = 0; r < this.rows; r++)
        for (let c = 0; c < this.cols; c++) {
          const p = this.pos[r * this.cols + c];
          this.anchor(c / (this.cols - 1), L, R, back, p);
          const v = r / (this.rows - 1);
          if (lying) p.addScaledVector(a.forward(new V()), v * this.length * a.scale).addScaledVector(new V(1, 0, 0).applyQuaternion(a.root.quaternion), (c / (this.cols - 1) - 0.5) * v * 0.5);
          else p.y -= v * this.length * a.scale;
          p.addScaledVector(back, lying ? 0 : v * 0.3).addScaledVector(wind, v * v * 0.04);
          this.prev[r * this.cols + c].copy(p);
        }
      steps = 30;
      dt = 1 / 60;
    }
    this.epoch = BodyMotion.epoch;
    this.t = time;
    const h = 1 / 60;
    const chestA = a.boneWorld('neck_01', new V());
    const chestB = a.boneWorld('pelvis', new V());
    const legs = [['thigh_l', 'calf_l'], ['thigh_r', 'calf_r'], ['calf_l', 'foot_l'], ['calf_r', 'foot_r']].map(([u, d]) => [a.boneWorld(u, new V()), a.boneWorld(d, new V())]);
    const caps: [THREE.Vector3, THREE.Vector3, number][] = [[chestA, chestB, 0.165], ...legs.map((l) => [l[0], l[1], 0.095] as [THREE.Vector3, THREE.Vector3, number])];
    const floor = a.root.position.y + 0.03;
    const tmp = new V(), seg = new V();
    const iters = lod > 0.5 ? 3 : 2;
    for (let s = 0; s < steps; s++) {
      const tt = time - (steps - s) * h;
      for (let i = this.cols; i < this.pos.length; i++) {
        const p = this.pos[i], q = this.prev[i];
        tmp.copy(p).sub(q).multiplyScalar(0.965);
        q.copy(p);
        p.add(tmp);
        p.y -= 7.5 * h * h;
        const gust = 0.55 + 0.45 * Math.sin(tt * 2.3 + (i % this.cols) * 0.5 + Math.floor(i / this.cols) * 0.35) + 0.25 * Math.sin(tt * 6.1 + i * 0.21);
        p.addScaledVector(wind, gust * h * h);
      }
      for (let c = 0; c < this.cols; c++) this.anchor(c / (this.cols - 1), L, R, back, this.pos[c]);
      for (let it = 0; it < iters; it++) {
        for (const [i, j, len] of this.links) {
          const p1 = this.pos[i], p2 = this.pos[j];
          tmp.subVectors(p2, p1);
          const d = tmp.length() || 1e-6;
          const k = (d - len) / d;
          const w1 = i < this.cols ? 0 : 1, w2 = j < this.cols ? 0 : 1;
          if (!(w1 + w2)) continue;
          p1.addScaledVector(tmp, (k * w1) / (w1 + w2));
          p2.addScaledVector(tmp, (-k * w2) / (w1 + w2));
        }
        for (let i = this.cols; i < this.pos.length; i++) {
          const p = this.pos[i];
          for (const [A, B, rad] of caps) {
            seg.subVectors(B, A);
            const u = THREE.MathUtils.clamp(tmp.subVectors(p, A).dot(seg) / seg.lengthSq(), 0, 1);
            tmp.copy(A).addScaledVector(seg, u);
            const off = seg.subVectors(p, tmp);
            const d = off.length();
            const r = rad * a.scale;
            if (d < r && d > 1e-5) p.addScaledVector(off, (r - d) / d);
          }
          if (p.y < floor) p.y = floor;
        }
      }
    }
    this.pos.forEach((p, i) => p.toArray(this.drape.sim, i * 3));
    this.drape.update();
  }
}

/* ----------------------------------------------------------------------------------------------- actor */
export class Actor {
  /** every performer, used by the motion checks in scripts/motion-probe.mjs */
  static readonly all: Actor[] = [];
  /** updated each frame by the engine so distant crowd cloth automatically runs at lighter LOD */
  static readonly cameraPos = new THREE.Vector3();
  readonly root = new THREE.Group();
  readonly bones: Record<string, THREE.Object3D> = {};
  /** objects living in world space that must be added next to the actor */
  readonly extras: THREE.Object3D[] = [];
  readonly scale: number;
  readonly phase: number;
  bow?: Bow;
  /** 'hip' keeps the shield at the side even when the arm is low; 'off' hides it */
  shieldMode: 'auto' | 'hip' | 'off' = 'auto';
  private shield?: THREE.Object3D;
  private shieldRadius = 0.3;
  /** world-space gear placed in update(); used when baking a still figure */
  carried(): THREE.Object3D[] {
    return this.shield && this.shield.visible ? [this.shield] : [];
  }
  private mixer: THREE.AnimationMixer;
  private active: THREE.AnimationAction[] = [];
  private cloak?: Cloak;
  private silkVeil?: SilkVeil;
  private spear?: THREE.Object3D;
  private staff?: THREE.Object3D;
  private face: THREE.SkinnedMesh[] = [];
  /** per person width of nose and jaw */
  private shape: [number, number] = [0, 0];
  private hipScale: number;
  private skirt?: Skirt;
  readonly motion: BodyMotion;
  /** terrain height under this performer */
  ground?: Ground;
  private walking = 0;
  private clean: [THREE.Object3D, THREE.Quaternion, THREE.Vector3][] = [];
  private lastT = 0;
  private clipBase: THREE.Vector3 | null = null;
  private clipBaseName = '';
  private standing = 1;
  private lowGround = 0;
  private smoothLook: THREE.Vector3 | null = null;
  private lookEpoch = -1;
  private fists: Record<'l' | 'r', [THREE.Object3D, THREE.Quaternion][]> = { l: [], r: [] };
  /** 0..1 how firmly each hand is closed */
  grip = { l: 0, r: 0 };
  private tip?: { p: THREE.Vector3; from: THREE.Vector3; u: number; epoch: number };
  private bindQ: Record<string, THREE.Quaternion> = {};
  private ribbons: THREE.Object3D[] = [];
  quiver?: THREE.Object3D;

  constructor(readonly spec: ActorSpec) {
    Actor.all.push(this);
    const female = !!spec.female;
    const hero = spec.detail === 'hero';
    const bake = spec.detail === 'bake';
    // Ancient Iranian women AND girls both wear the seamless pleated Persian silk gown
    const outfitName = spec.outfit === 'ranger' ? 'outfit_ranger' : female ? 'outfit_peasant_f' : 'outfit_peasant_m';
    const outfit = models[outfitName].scene;
    const rootBone = outfit.getObjectByName('root')!.clone(true);
    this.root.add(rootBone);
    rootBone.traverse((o) => (this.bones[o.name] = o));
    this.scale = spec.scale ?? 1;
    this.phase = spec.phase ?? Math.random() * 10;
    this.root.updateMatrixWorld(true);
    for (const n of ['Head', 'neck_01', 'spine_03', 'lowerarm_l']) this.bindQ[n] = this.bones[n].getWorldQuaternion(new Q());
    this.hipScale = this.bones.pelvis.position.length() / 0.95;
    const skinTint = spec.skin ?? '#e9d3c0';
    const hairColor = spec.hairColor ?? '#241a14';
    const headModel = female ? 'head_f' : 'head_m';
    const face = measureFace(headModel);
    const seed = Math.floor(this.phase * 977) + 7;
    const random = rng(seed);
    if (!hero) this.shape = [random() * 2 - 1, random() * 2 - 1];

    const skeletons = new Map<string, THREE.Skeleton>();
    type Part = { mesh: THREE.SkinnedMesh; source: THREE.SkinnedMesh };
    const attach = (sceneName: string, filter: (n: string) => boolean, levels: (n: string) => number, style: (m: THREE.MeshStandardMaterial, name: string) => THREE.Material): Part[] => {
      const src = models[sceneName].scene;
      src.updateMatrixWorld(true);
      const parts: Part[] = [];
      src.traverse((o) => {
        const sm = o as THREE.SkinnedMesh;
        if (!sm.isSkinnedMesh) return;
        const name = `${sm.name} ${sm.parent?.name ?? ''}`;
        if (!filter(name)) return;
        const geo = refined(sm, bake ? 0 : levels(name + (sm.material as THREE.Material).name));
        const mesh = new THREE.SkinnedMesh(geo, style(sm.material as THREE.MeshStandardMaterial, name));
        mesh.name = sm.name;
        const bones = sm.skeleton.bones.map((b) => (this.bones[b.name] ?? this.bones.Head) as THREE.Bone);
        this.root.add(mesh);
        mesh.updateMatrixWorld(true);
        // parts that share a bind pose share one skeleton (fewer bone uploads per frame)
        const key = sm.skeleton.boneInverses.slice(0, 8).map((m) => m.elements.map((v) => v.toFixed(3)).join()).join('|') + bones.map((b) => b.name).join();
        let skeleton = skeletons.get(key);
        if (!skeleton) skeletons.set(key, (skeleton = new THREE.Skeleton(bones, sm.skeleton.boneInverses)));
        mesh.bind(skeleton, sm.bindMatrix);
        mesh.castShadow = !/eye|beard|hair/i.test(name + (sm.material as THREE.Material).name);
        mesh.receiveShadow = true;
        mesh.boundingSphere = new THREE.Sphere(new V(0, 1.6, 0), 3.4); // also covers the pull-up, where the body leaves its root
        parts.push({ mesh, source: sm });
      });
      return parts;
    };
    /** individual hairs skinned like the part they grow from */
    const grow = (part: Part, key: string, make: (D: THREE.Matrix4) => Strand[], color: string, width: number, morph?: 'brow' | 'skin') => {
      const D = boneBindMatrix(part.source, part.source.skeleton.bones.findIndex((b) => b.name === 'Head'));
      const geo = groomGeometry(key, () => make(D), D, morph && { kind: morph, face });
      const mesh = new THREE.SkinnedMesh(geo, strandMaterial(color, width, morph ?? ''));
      this.root.add(mesh);
      mesh.updateMatrixWorld(true);
      mesh.bind(part.mesh.skeleton, part.mesh.bindMatrix);
      mesh.receiveShadow = true;
      mesh.boundingSphere = part.mesh.boundingSphere;
      mesh.userData.strands = true;
      if (morph) this.face.push(mesh);
    };

    const covered = !!spec.headgear && ['iranHelm', 'turanHelm', 'crown', 'turban', 'cap'].includes(spec.headgear);
    const stubble = female || spec.child ? 0 : spec.beard ? 0.55 : 0.32;
    let skinPart: Part | undefined;
    let browPart: Part | undefined;
    const head = attach(headModel, () => true, (n) => (/Superhero/i.test(n) ? (hero ? 2 : 1) : /Eyes/i.test(n) ? 1 : hero ? 1 : 0), (m) => {
      if (/Superhero/i.test(m.name)) return skinMaterial(m, skinTint, face, stubble, hairColor);
      if (/Hair/i.test(m.name)) return hairMaterial(m, hairColor);
      return eyeMaterial(m, face);
    });
    for (const part of head) {
      const mn = (part.source.material as THREE.Material).name;
      if (/Superhero/i.test(mn)) skinPart = part;
      else if (/Hair/i.test(mn)) browPart = part;
    }
    for (const part of [skinPart!, browPart!]) {
      const D = boneBindMatrix(part.source, part.source.skeleton.bones.findIndex((b) => b.name === 'Head'));
      addFaceMorphs(part.mesh.geometry, part === skinPart ? 'skin' : 'brow', face, D);
      part.mesh.updateMorphTargets();
      this.face.push(part.mesh);
    }

    const handX = Math.abs(worldPos(this.bones.hand_l).x);
    const trim = spec.trim ?? (spec.outfit === 'peasant' ? (female ? '#dfb65c' : '#c59648') : null);
    const garments = attach(
      outfitName,
      (n) => !/Hood/i.test(n) && (spec.pauldron || !/Pauldron/i.test(n)),
      (n) => (/Feet|Bracer|Belt/i.test(n) ? 0 : 1),
      (m, name) =>
        /Regular/i.test(m.name)
          ? skinMaterial(m, skinTint, face, 0, hairColor)
          : clothMaterial(m, {
              mode: spec.outfit,
              cloth: spec.cloth,
              leather: spec.leather,
              trim,
              armor: spec.armor ?? null,
              cuff: spec.outfit === 'ranger' ? [0.3, 0.336] : female ? [handX - 0.055, handX - 0.012] : [0.486, 0.524],
              collarY: female ? 1.43 : 1.49,
              female,
              // also clip dangling leather belt straps when wearing a simulated robe/tunic (fixes Arash's skirt clipping)
              cutY: spec.robe && (/Body/i.test(name) || /Belt/i.test(name)) ? (female ? 1.05 : 1.08) : undefined,
            }),
    );

    // Ancient Iranian women keep lush dark hair visible under their golden diadem & flowing back-draped silk veil!
    const hair = spec.hair === undefined ? (female ? (spec.headgear === 'veil' ? 'hair_long' : 'hair_buns') : 'hair_parted') : spec.hair;
    // under a cap or turban only the hair below the rim is visible
    const clipY = covered && hair !== 'hair_long' ? face.eyeY + 0.042 : 9;
    const hairPart: Part | undefined = hair ? attach(hair, () => true, () => 1, (m) => hairMaterial(m, hairColor, clipY))[0] : undefined;
    const beardPart = spec.beard ? attach('beard', () => true, () => 1, (m) => hairMaterial(m, hairColor))[0] : undefined;
    if (beardPart) {
      const D = boneBindMatrix(beardPart.source, beardPart.source.skeleton.bones.findIndex((b) => b.name === 'Head'));
      addFaceMorphs(beardPart.mesh.geometry, 'skin', face, D);
      beardPart.mesh.updateMorphTargets();
      this.face.push(beardPart.mesh);
    }

    if (!bake) {
      const tag = `${headModel}:${hero}:${covered}`;
      const sproutOn = (part: Part, kind: Groom, width: number, morph?: 'brow' | 'skin') =>
        grow(part, `${part.mesh.geometry.uuid}:${kind}:${tag}`, (D) => sprout(part.mesh.geometry, D, groomStyle(kind, face, hero, covered), 17 + kind.length), hairColor, width, morph);
      if (beardPart) {
        sproutOn(beardPart, 'beard', 0.00075, 'skin');
        if (spec.longBeard) sproutOn(beardPart, 'beardLong', 0.001, 'skin');
      }
      // Show silky hair strands cleanly in front of/under the Ancient Iranian diadem too!
      if (hairPart) sproutOn(hairPart, hair === 'hair_buzzed' ? 'buzz' : hair === 'hair_long' ? 'hair' : 'short', hero ? 0.0008 : 0.0011);
      sproutOn(browPart!, 'brow', female ? 0.00036 : 0.00048, 'brow');
      if (!spec.child || female) grow(skinPart!, `${skinPart!.mesh.geometry.uuid}:lash:${tag}`, () => lashes(skinPart!.mesh.geometry, face, 5), '#140c09', female ? 0.00055 : 0.0004, 'skin');
    }

    const headPos = this.bones.Head.getWorldPosition(new V());
    const skull = new V(0, face.eyeY + 0.035, headPos.z + 0.012);
    const chest = garments.filter((g) => /Body/i.test(g.source.name + (g.source.parent?.name ?? '')));
    if (spec.robe) {
      this.root.updateMatrixWorld(true);
      const mat = robeMaterial(spec.robeColor ?? spec.cloth, female);
      const knee = worldPos(this.bones.calf_l).y, ankle = worldPos(this.bones.foot_l).y;
      const [hem, flare] = spec.robe === 'dress' ? [ankle - 0.025, 0.37] : spec.robe === 'long' ? [ankle + 0.1, 0.31] : [knee + 0.06, 0.27];
      this.skirt = new Skirt(this.bones, this.root, mat, hem, flare, spec.scale ?? 1, hero, female);
      this.extras.push(this.skirt.mesh);
    }

    // sockets are declared in bind-pose model space
    this.root.updateMatrixWorld(true);
    const socket = (bone: string, obj: THREE.Object3D, pos: THREE.Vector3, quat = new Q()) => {
      const b = this.bones[bone];
      const local = new THREE.Matrix4().copy(b.matrixWorld).invert().multiply(new THREE.Matrix4().compose(pos, quat, new V(1, 1, 1)));
      local.decompose(obj.position, obj.quaternion, obj.scale);
      b.add(obj);
    };
    const sashColor = spec.sash ?? (spec.robe ? (female ? '#8f2930' : '#6f2b22') : null);
    if (sashColor && chest.length) {
      const waistY = worldPos(this.bones.spine_01).y - 0.012;
      const cz = worldPos(this.bones.pelvis).z + 0.012;
      const waist = new Profile(chest.map((g) => g.mesh.geometry.attributes.aBind), cz, waistY - 0.07, waistY + 0.07, 0.2);
      const sash = makeSash(
        sashColor,
        (th, y) => Math.min(waist.r(th, waistY + y), female ? 0.15 : 0.17),
        spec.robe ? (female ? 0.165 : 0.17) : 0,
        spec.detail === 'hero' || !!spec.sash,
        female && !spec.child,
      );
      socket('pelvis', sash, new V(0, waistY, cz));
    }
    // Authentic Ancient Iranian golden torque collar necklace for women
    if (female && !spec.child && !bake) {
      const neckP = worldPos(this.bones.neck_01);
      socket('spine_03', makePersianTorque(), new V(0, neckP.y - 0.04, neckP.z + 0.008));
    }
    if (spec.headgear && spec.headgear !== 'none') {
      const span: [number, number] = [skull.y - 0.07, skull.y + 0.09];
      const skin = new Profile([skinPart!.mesh.geometry.attributes.aBind], skull.z, ...span);
      const over = hairPart && clipY > 8 ? new Profile([hairPart.mesh.geometry.attributes.aBind], skull.z, ...span) : null;
      const radius: Radius = (th, y) => {
        const r = skin.r(th, skull.y + y);
        return over ? Math.max(r, Math.min(over.r(th, skull.y + y), r + (spec.headgear === 'headband' || spec.headgear === 'fillet' ? 0.014 : 0.018))) : r;
      };
      const veilColor = spec.headColor ?? '#e9dcc2';
      const hg = makeHeadgear(spec.headgear, veilColor, radius);
      socket('Head', hg, skull);
      hg.traverse((o) => o.name === 'ribbon' && this.ribbons.push(o));
      // Physically simulated flowing silk veil anchored behind the Ancient Iranian golden diadem!
      if (spec.headgear === 'veil' && !bake) {
        this.silkVeil = new SilkVeil(
          this.bones,
          this.root,
          skull,
          radius,
          silkVeilMaterial(veilColor),
          spec.cloakLength ?? 0.78,
          this.scale,
          hero,
        );
        this.extras.push(this.silkVeil.mesh);
      }
    }
    if (spec.quiver) {
      const q = makeQuiver();
      this.quiver = q;
      const sp = this.bones.spine_03.getWorldPosition(new V());
      socket('spine_03', q, new V(-0.05, sp.y - 0.05, sp.z - 0.2), new Q().setFromEuler(new THREE.Euler(-0.08, 0, 0.55)));
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.013, 8, 48), mats().leather);
      strap.scale.set(0.86, 1.55, 0.82);
      socket('spine_02', strap, new V(0, sp.y - 0.1, sp.z - 0.005), new Q().setFromEuler(new THREE.Euler(0.05, 0, -0.62)));
    }
    if (spec.shield) {
      // not parented to the arm: a raised arm used to drive the disc through the head
      this.shield = makeShield(spec.shield, false);
      this.shieldRadius = (this.shield.userData.radius as number) || 0.3;
      this.extras.push(this.shield);
    }
    if (spec.spear) this.extras.push((this.spear = makeSpear()));
    if (spec.staff) this.extras.push((this.staff = makeStaff()));
    if (spec.bow) {
      this.bow = makeBow();
      this.extras.push(this.bow.group);
    }
    if (spec.cloak && spec.headgear !== 'veil') {
      this.cloak = new Cloak(this, spec.cloak, spec.cloakLength ?? 1.05);
      this.extras.push(this.cloak.mesh);
    }
    if (spec.child) {
      this.bones.Head.scale.setScalar(1.22);
    }
    this.expression('calm', 1);
    this.motion = new BodyMotion(this.bones, this.root, this.phase);
    this.root.scale.setScalar(this.scale);
    this.mixer = new THREE.AnimationMixer(this.root);
    // a closed hand taken from the clips that really hold something
    for (const [side, clip] of [['l', 'bowHold'], ['r', 'polearm']] as const) {
      this.pose(clip, 0.3);
      for (const [n, b] of Object.entries(this.bones)) if (new RegExp(`^(thumb|index|middle|ring|pinky)_0[123]_${side}$`).test(n)) this.fists[side].push([b, b.quaternion.clone()]);
    }
    if (spec.spear || spec.staff) this.grip.r = 1;
    this.pose('idle', this.phase);
  }

  private spearOut = true;
  carrySpear(v: boolean): void {
    this.spearOut = v;
    this.grip.r = v ? 1 : 0;
  }

  addTo(parent: THREE.Object3D): this {
    parent.add(this.root, ...this.extras);
    return this;
  }

  set visible(v: boolean) {
    this.root.visible = v;
    for (const e of this.extras) e.visible = v;
  }
  get visible() {
    return this.root.visible;
  }

  place(x: number, y: number, z: number, ry = 0): this {
    this.root.position.set(x, y, z);
    this.root.rotation.set(0, ry, 0);
    return this;
  }

  private action(name: string) {
    const a = this.mixer.clipAction(humanClip(name, this.hipScale));
    a.enabled = true;
    return a;
  }

  /** Deterministic pose: clip A at time ta, optionally blended toward clip B with weight w. */
  pose(a: string, ta: number, b?: string, tb = 0, w = 0): void {
    this.walking = 0;
    if (this.clipBaseName !== a) {
      this.clipBaseName = a;
      this.clipBase = null;
    }
    this.standing = (STANDING.has(a) ? 1 - w : 0) + (b && STANDING.has(b) ? w : 0);
    this.lowGround = (GROUNDED_LOW.has(a) ? 1 - w : 0) + (b && GROUNDED_LOW.has(b) ? w : 0);
    // The mixer only writes a bone when its clip value changed since the last frame, so anything we
    // rotate afterwards would pile up frame after frame. Put the clean clip pose back first.
    for (const [bone, q, pos] of this.clean) {
      bone.quaternion.copy(q);
      bone.position.copy(pos);
    }
    const list: [string, number, number][] = [[a, ta, b ? 1 - w : 1]];
    if (b && w > 0.001) list.push([b, tb, w]);
    const next: THREE.AnimationAction[] = [];
    for (const [name, t, weight] of list) {
      const act = this.action(name);
      const d = act.getClip().duration;
      act.play();
      act.time = ONCE.has(name) ? THREE.MathUtils.clamp(t, 0, d - 0.001) : ((t % d) + d) % d;
      act.setEffectiveWeight(weight);
      next.push(act);
    }
    for (const old of this.active) if (!next.includes(old)) old.stop();
    this.active = next;
    this.mixer.update(0);
    if (!this.clean.length) for (const b of Object.values(this.bones)) if (b !== this.bones.root) this.clean.push([b, new Q(), new V()]);
    for (const c of this.clean) {
      c[1].copy(c[0].quaternion);
      c[2].copy(c[0].position);
    }
    this.root.updateMatrixWorld(true);
  }

  /**
   * Moves the root by the current clip's pelvis translation (root motion).
   * Used by the pull-up, which really travels through space in its animation.
   */
  rootMotion(): void {
    if (!this.clipBase) this.clipBase = this.bones.pelvis.position.clone();
    const delta = this.bones.pelvis.position.clone().sub(this.clipBase);
    this.bones.pelvis.position.copy(this.clipBase);
    this.root.position.add(delta.applyQuaternion(this.root.quaternion));
    this.root.updateMatrixWorld(true);
  }

  private static strides = new Map<string, number>();
  /** ground speed (m/s at scale 1) at which the planted foot of a walk clip stands still */
  private stride(clip: string): number {
    let v = Actor.strides.get(clip);
    if (v) return v;
    const p = this.root.position.clone(), q = this.root.quaternion.clone();
    this.place(0, 0, 0);
    this.pose(clip, 0);
    const d = this.active[0].getClip().duration, n = 60;
    const at = (i: number) => {
      this.pose(clip, (i / n) * d);
      return ['ball_l', 'ball_r'].map((b) => worldPos(this.bones[b]));
    };
    let sum = 0, prev = at(0);
    const speeds: number[] = [];
    for (let i = 1; i <= n; i++) {
      const cur = at(i);
      const k = cur[0].y < cur[1].y ? 0 : 1;
      speeds.push(((prev[k].z - cur[k].z) * n) / d);
      prev = cur;
    }
    speeds.sort((a, b) => a - b);
    const mid = speeds.slice(Math.floor(n * 0.2), Math.floor(n * 0.8));
    for (const x of mid) sum += x;
    v = Math.max(0.3, sum / mid.length / this.scale);
    Actor.strides.set(clip, v);
    this.root.position.copy(p);
    this.root.quaternion.copy(q);
    return v;
  }

  /** comfortable walking speed of this person in m/s */
  pace(clip = this.spec.female ? 'walkF' : 'walkSlow'): number {
    return this.stride(clip) * this.scale;
  }

  /** Walk: the clip advances with the distance covered, and fades to standing as the speed drops. */
  gait(distance: number, speed: number, time: number, clip = this.spec.female ? 'walkF' : 'walkSlow', rest = 'idle'): void {
    const s = this.stride(clip) * this.scale;
    const w = THREE.MathUtils.smoothstep(speed / s, 0.05, 0.55);
    this.pose(rest, time * 0.8 + this.phase, clip, distance / s + this.phase, w);
    this.walking = w;
  }

  /** lean the upper body forward (radians), spread over the spine */
  bend(angle: number): void {
    const axis = new V(1, 0, 0).applyQuaternion(this.root.quaternion);
    for (const n of ['spine_01', 'spine_02', 'spine_03']) turnWorld(this.bones[n], axis, angle / 3);
  }

  boneWorld(name: string, out = new V()): THREE.Vector3 {
    return this.bones[name].getWorldPosition(out);
  }
  forward(out = new V()): THREE.Vector3 {
    return out.set(0, 0, 1).applyQuaternion(this.root.quaternion);
  }
  /** facing of the chest after animation (world) */
  chestForward(out = new V()): THREE.Vector3 {
    const q = this.bones.spine_03.getWorldQuaternion(new Q()).multiply(this.bindQ.spine_03.clone().invert());
    return out.set(0, 0, 1).applyQuaternion(q);
  }
  headForward(out = new V()): THREE.Vector3 {
    const q = this.bones.Head.getWorldQuaternion(new Q()).multiply(this.bindQ.Head.clone().invert());
    return out.set(0, 0, 1).applyQuaternion(q);
  }
  /** centre of the face in world space */
  faceWorld(out = new V()): THREE.Vector3 {
    this.boneWorld('Head', out);
    const q = this.bones.Head.getWorldQuaternion(new Q()).multiply(this.bindQ.Head.clone().invert());
    return out.add(new V(0, 0.09, 0.04).multiplyScalar(this.scale).applyQuaternion(q));
  }

  /** Smoothly turn upper spine, neck and head toward a world point with organic damping */
  lookAt(target: THREE.Vector3, weight = 1, limit = 1.05): void {
    const faceP = this.faceWorld(new V());
    const wanted = target.clone().sub(faceP);
    if (wanted.lengthSq() < 1e-6) return;
    wanted.normalize();
    if (!this.smoothLook || this.lookEpoch !== BodyMotion.epoch) {
      this.smoothLook = wanted.clone();
      this.lookEpoch = BodyMotion.epoch;
    } else {
      this.smoothLook.lerp(wanted, 0.22).normalize();
    }
    const dir = this.smoothLook;
    for (const [name, share] of [['spine_03', 0.14], ['neck_01', 0.36], ['Head', 1]] as const) {
      const bone = this.bones[name];
      const cur = this.headForward(new V());
      const delta = new Q().setFromUnitVectors(cur, dir);
      const angle = 2 * Math.acos(Math.min(1, Math.abs(delta.w)));
      const k = weight * share * Math.min(1, limit / Math.max(angle, 1e-4));
      if (k < 1e-4) continue;
      const partial = new Q().slerp(delta, k);
      const world = partial.multiply(bone.getWorldQuaternion(new Q()));
      bone.quaternion.copy(bone.parent!.getWorldQuaternion(new Q()).invert().multiply(world));
      bone.updateMatrixWorld(true);
    }
  }

  /** Brings a hand to a world target with anatomical clavicle lift; the elbow hangs naturally. */
  reach(side: 'l' | 'r', target: THREE.Vector3, weight: number): void {
    if (weight <= 0.001) return;
    const k = THREE.MathUtils.clamp(weight, 0, 1);
    const clav = this.bones[`clavicle_${side}`];
    const upper = this.bones[`upperarm_${side}`], lower = this.bones[`lowerarm_${side}`], hand = this.bones[`hand_${side}`];
    // slight anatomical shoulder lift when raising the arm toward/above chest height
    if (clav) {
      const shY = worldPos(upper).y;
      const rise = THREE.MathUtils.clamp((target.y - shY + 0.12 * this.scale) / (0.45 * this.scale), 0, 1);
      if (rise > 0.02) {
        const fwd = new V(0, 0, 1).applyQuaternion(this.root.quaternion);
        turnWorld(clav, fwd, (side === 'l' ? 1 : -1) * rise * 0.11 * k);
      }
    }
    const u0 = upper.quaternion.clone(), l0 = lower.quaternion.clone();
    const palm = worldPos(this.bones[`middle_01_${side}`]).sub(worldPos(hand));
    const out = new V(side === 'l' ? 0.58 : -0.58, -1, -0.32).applyQuaternion(this.root.quaternion);
    solveLimb(upper, lower, hand, target.clone().addScaledVector(palm, -0.8), out);
    upper.quaternion.copy(u0.slerp(upper.quaternion, k));
    lower.quaternion.copy(l0.slerp(lower.quaternion, k));
    upper.updateMatrixWorld(true);
  }

  /** point relative to the chest: x = character's left, y = up, z = forward */
  local(x: number, y: number, z: number): THREE.Vector3 {
    return this.boneWorld('spine_03', new V()).add(new V(x, y, z).multiplyScalar(this.scale).applyQuaternion(this.root.quaternion));
  }

  /** tilt the head (positive = bow forward) */
  nodHead(x: number, z = 0): void {
    const head = this.bones.Head;
    const axis = new V(1, 0, 0).applyQuaternion(this.root.quaternion);
    const roll = new V(0, 0, 1).applyQuaternion(this.root.quaternion);
    const world = new Q().setFromAxisAngle(axis, x).multiply(new Q().setFromAxisAngle(roll, z)).multiply(head.getWorldQuaternion(new Q()));
    head.quaternion.copy(head.parent!.getWorldQuaternion(new Q()).invert().multiply(world));
    head.updateMatrixWorld(true);
  }

  /** `speak` opens the jaw (0..1) */
  expression(mood: Mood, time: number, speak = 0): void {
    const cycle = (time + this.phase * 1.7) % (3.2 + (this.phase % 2));
    const blink = mood === 'closed' ? 1 : cycle < 0.16 ? Math.sin((cycle / 0.16) * Math.PI) : 0;
    for (const f of this.face) {
      const inf = f.morphTargetInfluences;
      if (!inf) continue;
      inf[MORPH.worry] = mood === 'worry' ? 1 : mood === 'closed' ? 0.6 : 0;
      inf[MORPH.resolve] = mood === 'resolve' ? 1 : 0;
      inf[MORPH.blink] = blink;
      inf[MORPH.speak] = speak;
      inf[MORPH.nose] = this.shape[0];
      inf[MORPH.jaw] = this.shape[1];
    }
  }

  /** update secondary motion & held items; call after pose() */
  update(time: number, wind: THREE.Vector3, ground?: number): void {
    if (!this.root.visible) return;
    const floor = this.ground ?? (() => ground ?? this.root.position.y);
    if (this.staff) this.reach('r', this.local(-0.27, -0.1 + this.walking * Math.sin(time * 3.4) * 0.02, 0.27), 0.92 * this.standing);
    if (this.spear && this.spearOut) {
      // proud, grounded martial spear stance: hand grips cleanly beside the right shoulder/chest
      const sway = Math.sin(time * 1.3 + this.phase) * 0.012;
      this.reach('r', this.local(-0.34, 0.06 + sway, 0.24), 0.92 * this.standing);
    }
    this.motion.finish(time, this.standing, this.walking, floor, this.lowGround);
    for (const n of ['l', 'r'] as const) {
      const g = this.grip[n];
      if (g > 0) for (const [b, q] of this.fists[n]) b.quaternion.slerp(q, g);
    }
    this.root.updateMatrixWorld(true);
    const side = new V(1, 0, 0).applyQuaternion(this.root.quaternion);
    const fwd = new V(0, 0, 1).applyQuaternion(this.root.quaternion);
    if (this.spear) this.spear.visible = this.spearOut && this.standing > 0.5;
    if (this.spear?.visible) {
      const h = this.boneWorld('middle_01_r', new V());
      // butt planted cleanly beside the right boot, shaft angled gently outward through the gripping hand
      const x = h.x - side.x * 0.06 + fwd.x * 0.04;
      const z = h.z - side.z * 0.06 + fwd.z * 0.04;
      this.spear.position.set(x, floor(x, z) - 0.02, z);
      const top = h.clone().sub(this.spear.position).normalize();
      this.spear.quaternion.setFromUnitVectors(new V(0, 1, 0), new V(0, 1, 0).lerp(top, 0.55).normalize());
    }
    if (this.staff) this.plantStaff(time, floor);
    // distance-adaptive cloth LOD for smooth frame rates in large crowds
    const camDist = this.spec.detail === 'hero' ? 0 : this.root.position.distanceTo(Actor.cameraPos);
    const lod = camDist < 14 ? 1 : 0.35;
    this.skirt?.update(time, wind, floor, lod);
    this.silkVeil?.update(time, wind, floor, lod);
    this.cloak?.update(time, wind, lod);
    const flap = Math.min(1.2, wind.length() * 0.12);
    this.ribbons.forEach((r, i) => (r.rotation.x = 0.25 + flap + Math.sin(time * 7 + i * 2 + this.phase) * 0.22 * flap));
    this.fitShield();
  }

  /**
   * Shield stays beside the body. If the animation lifts the arm, the shield
   * is parked at the hip instead of following the hand into the skull.
   */
  private fitShield(): void {
    const s = this.shield;
    if (!s) return;
    if (this.shieldMode === 'off' || !this.root.visible) {
      s.visible = false;
      return;
    }
    s.visible = true;
    const head = this.boneWorld('Head', new V());
    const hand = this.boneWorld('hand_l', new V());
    const hip = this.boneWorld('pelvis', new V());
    const side = this.boneWorld('upperarm_l', new V()).sub(this.boneWorld('upperarm_r', new V()));
    side.y = 0;
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    const fwd = this.chestForward(new V());
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-4) fwd.copy(this.forward()).setY(0);
    fwd.normalize();
    const raised = this.shieldMode === 'hip' || hand.y > head.y - 0.26 || hand.distanceTo(head) < 0.36;
    const center = new V();
    if (raised) {
      center.copy(hip).addScaledVector(side, 0.38 * this.scale).addScaledVector(fwd, 0.04 * this.scale);
      center.y = hip.y + 0.06 * this.scale;
    } else {
      const elbow = this.boneWorld('lowerarm_l', new V());
      center.copy(elbow).lerp(hand, 0.58).addScaledVector(side, 0.22 * this.scale);
    }
    const ceiling = head.y - this.shieldRadius - 0.12 * this.scale;
    if (center.y > ceiling) center.y = ceiling;
    const away = center.clone().sub(head);
    const need = this.shieldRadius + 0.14 * this.scale;
    if (away.length() < need) center.copy(head).addScaledVector(away.lengthSq() > 1e-6 ? away.normalize() : side, need);
    const normal = side.clone().addScaledVector(fwd, 0.3).setY(0).normalize();
    s.position.copy(center);
    s.quaternion.setFromUnitVectors(new V(0, 0, 1), normal);
    s.scale.setScalar(this.scale);
    s.updateMatrixWorld(true);
  }

  /** lies at rest on a surface; no breathing */
  recline(x: number, surfaceY: number, z: number, yaw: number): void {
    this.place(x, surfaceY, z, yaw);
    this.pose('sleep', 0);
    this.motion.life = 0;
  }

  /**
   * The arrow's nock sits on the fingers, and the shaft points away from the palm.
   * It must not pass back through the hand.
   */
  holdArrow(arrow: THREE.Object3D, style: 'pinch' | 'lowered' | 'hidden'): void {
    if (style === 'hidden' || !this.root.visible) {
      arrow.visible = false;
      return;
    }
    arrow.visible = true;
    const thumb = this.boneWorld('thumb_02_r', new V());
    const index = this.boneWorld('index_01_r', new V());
    const mid = this.boneWorld('middle_01_r', new V());
    const wrist = this.boneWorld('hand_r', new V());
    const pinch = thumb.clone().lerp(index, 0.42);
    const across = index.clone().sub(thumb);
    const along = mid.clone().sub(wrist);
    const palm = new V().crossVectors(along, across);
    if (palm.lengthSq() < 1e-6) palm.copy(this.forward());
    palm.normalize();
    if (palm.dot(this.chestForward()) < 0) palm.negate();
    const nock = pinch.clone().addScaledVector(palm, 0.045);
    const side = new V(1, 0, 0).applyQuaternion(this.root.quaternion);
    const dir = style === 'pinch'
      ? this.forward().multiplyScalar(0.8).add(new V(0, 0.16, 0)).addScaledVector(side, -0.18).normalize()
      : new V(0, -0.82, 0).addScaledVector(this.forward(), 0.28).addScaledVector(side, -0.2).normalize();
    arrow.position.copy(nock);
    arrow.quaternion.setFromUnitVectors(new V(0, 0, 1), dir);
    arrow.scale.setScalar(this.scale);
  }

  /** carries a prop smoothly from the transform it had to the one just set (k = 1: arrived) */
  static ease(o: THREE.Object3D, from: { p: THREE.Vector3; q: THREE.Quaternion }, k: number): void {
    const p = o.position.clone(), q = o.quaternion.clone();
    o.position.copy(from.p).lerp(p, k);
    o.quaternion.copy(from.q).slerp(q, k);
    o.updateMatrixWorld(true);
  }

  /** Nocked arrow: parallel to the aim, shifted just clear of the drawing hand. */
  seatArrow(arrow: THREE.Object3D, nock: THREE.Vector3, dir: THREE.Vector3): void {
    arrow.visible = this.root.visible;
    const up = new V().crossVectors(new V(1, 0, 0), dir);
    if (up.lengthSq() < 1e-4) up.set(0, 1, 0);
    up.normalize();
    if (up.y < 0) up.negate();
    arrow.position.copy(nock).addScaledVector(up, 0.02);
    arrow.quaternion.setFromUnitVectors(new V(0, 0, 1), dir);
    arrow.scale.setScalar(this.scale);
  }

  /** the tip of the staff stays where it was set down and only moves in steps */
  private plantStaff(time: number, floor: Ground): void {
    const h = this.boneWorld('middle_01_r', new V());
    const ahead = h.clone().addScaledVector(this.forward(), 0.1 + this.walking * 0.22);
    ahead.y = floor(ahead.x, ahead.z);
    const t = this.tip;
    if (!t || t.epoch !== BodyMotion.epoch || t.p.distanceTo(ahead) > 1) this.tip = { p: ahead.clone(), from: ahead.clone(), u: 1, epoch: BodyMotion.epoch };
    const c = this.tip!;
    if (c.u >= 1 && Math.hypot(c.p.x - ahead.x, c.p.z - ahead.z) > 0.3 * this.scale) {
      c.from.copy(c.p);
      c.u = 0;
    }
    if (c.u < 1) {
      c.u = Math.min(1, c.u + Math.min(0.1, Math.max(0, time - this.lastT)) / 0.3);
      c.p.copy(c.from).lerp(ahead, c.u);
      c.p.y += Math.sin(c.u * Math.PI) * 0.1;
    }
    this.lastT = time;
    this.staff!.position.copy(c.p);
    this.staff!.quaternion.setFromUnitVectors(new V(0, 1, 0), h.sub(c.p).normalize());
    this.staff!.scale.setScalar(this.scale);
  }

  /** bow held upright in the left hand (or slung on the back) */
  holdBow(mode: 'hand' | 'back' | 'hidden', draw = 0): void {
    const b = this.bow;
    if (!b) return;
    b.group.visible = mode !== 'hidden' && this.root.visible;
    b.set(draw);
    this.grip.l = mode === 'hand' ? 1 : 0;
    if (mode === 'hand') {
      this.boneWorld('hand_l', b.group.position);
      const elbow = this.boneWorld('lowerarm_l', new V());
      const dir = b.group.position.clone().sub(elbow).normalize();
      b.group.position.addScaledVector(dir, 0.07);
      const f = this.forward();
      const sideV = new V(1, 0, 0).applyQuaternion(this.root.quaternion);
      b.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(sideV.addScaledVector(f, 0.4).normalize(), new V(), new V(0, 1, 0)));
      b.group.quaternion.multiply(new Q().setFromAxisAngle(new V(0, 0, 1), 0.12));
    } else if (mode === 'back') {
      const s = this.boneWorld('spine_02', b.group.position);
      s.addScaledVector(this.chestForward(), -0.2);
      b.group.quaternion.copy(this.root.quaternion).multiply(new Q().setFromEuler(new THREE.Euler(0, Math.PI / 2, -0.55, 'ZYX')));
    }
  }

  /**
   * Orient the bow from the two hands: grip in the left hand, string on the right hand.
   * Returns nock position and aim direction so the arrow can sit on the string.
   */
  drawBow(time: number, vib = 0, released = false): { nock: THREE.Vector3; dir: THREE.Vector3 } {
    const b = this.bow!;
    const L = this.boneWorld('hand_l', new V());
    const Lm = this.boneWorld('middle_01_l', new V());
    L.lerp(Lm, 0.6);
    const R = this.boneWorld('middle_02_r', new V());
    let dir = L.clone().sub(R);
    const dist = dir.length();
    dir.normalize();
    if (released || dist < 0.12) dir = this.forward().setY(0.05).normalize();
    const draw = released ? 0 : THREE.MathUtils.clamp((dist - 0.16) / 0.5, 0, 1);
    b.group.visible = true;
    this.grip.l = 1;
    b.set(draw, vib, released ? undefined : THREE.MathUtils.clamp(dist + 0.01, 0.15, 0.93));
    b.group.position.copy(L).addScaledVector(dir, 0.01);
    const m = new THREE.Matrix4().lookAt(dir, new V(), new V(0, 1, 0));
    b.group.quaternion.setFromRotationMatrix(m).multiply(new Q().setFromAxisAngle(new V(0, 0, 1), -0.1));
    b.group.updateMatrixWorld(true);
    const nock = new V(0, 0, b.nockZ()).applyQuaternion(b.group.quaternion).add(b.group.position);
    void time;
    return { nock, dir };
  }
}
