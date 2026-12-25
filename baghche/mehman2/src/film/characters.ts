import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type Assets, type CharModel, type Textures, bakeParts, rng } from './assets';
import type { QualityPreset } from './config';
import type { World } from './world';
import { Flock } from './sparrow';
import { buildFace, animateFace, type FaceRig } from './faces';
import { refineCharacterGeometry } from './meshRefine';

// ---------------------------------------------------------------------------
// Culturally & occupationally authentic Iranian cast for Lesson 7 «مهمان شهر ما»:
//  - Protagonist student (consistent face: school uniform + backpack outdoors,
//    comfortable pullover indoors)
//  - Uniformed elementary schoolboys & schoolgirls (maghnaeh + manteau + backpack)
//  - School principal (tieless formal suit + folder) & female teacher (maghnaeh + manteau)
//  - Mother waving goodbye at the morning gate (Scene 7)
//  - Municipal street sweeper & street washer in hi-vis reflective vests & caps
//  - City flag/bunting technician beside the A-frame ladder
//  - Bearded neighborhood shopkeepers & flag vendor in front bib aprons
//  - Modest Iranian women (manteau + rusari & traditional chador), fathers,
//    and elderly citizens with wooden walking canes
//  - Strictly anonymous honored guest (rear silhouette / cropped podium hand only)
// ---------------------------------------------------------------------------

type Clip = 'Idle' | 'Walk' | 'Sitting' | 'Clapping' | 'Wave' | 'Interact';
type Palette = Record<string, string>;
type Vec = [number, number, number];

const SKIN = ['#ebc098', '#dca87e', '#cfa077', '#f0caa6', '#bf8963'];
const HAIR = ['#18120e', '#291b13', '#382417', '#110e0c', '#4a382b'];
const ELDER_HAIR = ['#d6d4cf', '#b8b6b1', '#e4e2dd'];

const MEN_JACKETS = ['#2f4863', '#4f463d', '#384d42', '#4a4f59', '#5e493a', '#2c384a', '#525c49', '#6b5b4b'];
const MEN_SHIRTS = ['#e8ecf0', '#d8e3ec', '#ebe5d8', '#cad8d4', '#dedad2', '#cfe0ee'];
const PANTS_DARK = ['#212733', '#333230', '#233142', '#3d3730', '#1d2026', '#46433d'];

const MANTEAU_COLORS = ['#273b54', '#5c2c36', '#3d5245', '#4c4659', '#285259', '#635142', '#334252', '#4d3a35'];
const SCARF_COLORS = ['#eae4d7', '#dfd5c5', '#2a3342', '#c8d1cc', '#57363f', '#d4c3b0', '#31454a', '#e8e2dc'];

// Protagonist palettes (exact same face & hair in both school uniform and home clothes)
const HERO_SCHOOL_PAL: Palette = {
  Skin: '#e8bc92', Eyes: '#1a120d', Eyebrows: '#1a120d', Hair: '#1a120d',
  Jacket: '#21446b', Shirt: '#c9e2f7', Pants: '#1a263b', Shoes: '#202938', Sole: '#f0efe9',
  Bag: '#2b66a3', BagTrim: '#1c4570', BagStrap: '#1c2430', Buckle: '#d9b24c',
};

const HERO_HOME_PAL: Palette = {
  Skin: '#e8bc92', Eyes: '#1a120d', Eyebrows: '#1a120d', Hair: '#1a120d',
  Shirt: '#4f8ac0', Pants: '#273549', Shoes: '#3c4856', Sole: '#dcdad4',
};

const CLOTH = new Set(['Jacket', 'Shirt', 'Pants', 'Headscarf', 'Chador', 'Apron', 'Undershirt', 'Vest', 'Socks', 'Cap', 'Pocket']);

/** Soft cinematic rim light (fresnel back-light) shared by every close-up actor material. */
function withRim<T extends THREE.Material>(m: T, strength: number): T {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <aomap_fragment>',
      `#include <aomap_fragment>
      {
        float rimF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        totalEmissiveRadiance += (diffuseColor.rgb * 0.55 + vec3(0.42, 0.40, 0.36)) * rimF * ${strength.toFixed(3)};
      }`,
    );
  };
  m.customProgramCacheKey = () => `rim${strength.toFixed(3)}`;
  return m;
}

/** Soft, readable materials: velvety sheen on fabric, warm "subsurface" skin, glossy hair. */
function softMaterial(name: string, color: string): THREE.Material {
  const m = softMaterialBase(name, color);
  return name === 'Reflective' ? m : withRim(m, name === 'Skin' ? 0.16 : 0.12);
}

function softMaterialBase(name: string, color: string): THREE.Material {
  const base = new THREE.Color(color);
  if (name === 'Skin') {
    return new THREE.MeshPhysicalMaterial({
      color, roughness: 0.55, name,
      sheen: 0.6, sheenRoughness: 0.55, sheenColor: new THREE.Color('#ffb9a0'),
      emissive: base.clone().multiplyScalar(0.07),
    });
  }
  if (name === 'Hair' || name === 'Eyebrows') {
    return new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, name, sheen: 0.5, sheenRoughness: 0.35, sheenColor: base.clone().lerp(new THREE.Color('#ffffff'), 0.4) });
  }
  if (CLOTH.has(name)) {
    return new THREE.MeshPhysicalMaterial({
      color, roughness: 0.86, name,
      sheen: 0.85, sheenRoughness: 0.5, sheenColor: base.clone().lerp(new THREE.Color('#ffffff'), 0.45),
      emissive: base.clone().multiplyScalar(0.03),
    });
  }
  if (name === 'Reflective') return new THREE.MeshStandardMaterial({ color, roughness: 0.35, emissive: color, emissiveIntensity: 0.22, name });
  if (name === 'Eyes') return new THREE.MeshStandardMaterial({ color, roughness: 0.15, name });
  return new THREE.MeshStandardMaterial({ color, roughness: name === 'Shoes' ? 0.5 : 0.72, name });
}

const pick =  <T,>(r: () => number, a: T[]) => a[Math.floor(r() * a.length)];

function schoolBoyPalette(r: () => number, idx: number): Palette {
  const hair = pick(r, HAIR);
  const bagCols = ['#2b66a3', '#336b52', '#784838', '#3e516e', '#2d5e6e'];
  const bag = bagCols[idx % bagCols.length];
  return {
    Skin: pick(r, SKIN), Eyes: '#1a120d', Eyebrows: hair, Hair: hair,
    Jacket: '#23466e', Shirt: '#cde4f7', Pants: '#1b273d', Shoes: '#202630', Sole: '#eeede8',
    Bag: bag, BagTrim: '#1f2d3d', BagStrap: '#1c222b', Buckle: '#cfa94a',
  };
}

function schoolGirlPalette(r: () => number, idx: number): Palette {
  const bagCols = ['#7d3b52', '#2d6964', '#465682', '#8a5438', '#3c6378'];
  return {
    Skin: pick(r, SKIN), Eyes: '#1a120d',
    Headscarf: '#f2f0ea', // crisp white Iranian elementary maghnaeh
    Jacket: '#213c5e', Shirt: '#f2f0ea', Pants: '#192438', Socks: '#192438', Shoes: '#1b1918',
    Bag: bagCols[idx % bagCols.length], BagTrim: '#232c3b', BagStrap: '#1e2229', Buckle: '#cfa94a',
  };
}

function citizenMalePalette(r: () => number, elderly = false): Palette {
  const hair = elderly ? pick(r, ELDER_HAIR) : pick(r, HAIR);
  return {
    Skin: pick(r, SKIN), Eyes: '#1a120d', Eyebrows: hair, Hair: hair,
    Jacket: elderly ? pick(r, ['#594c3f', '#4a4e54', '#3d4652']) : pick(r, MEN_JACKETS),
    Shirt: pick(r, MEN_SHIRTS), Pants: pick(r, PANTS_DARK), Shoes: '#221c18', Sole: '#36322e',
  };
}

function womanModestPalette(r: () => number, manteau?: string, scarf?: string): Palette {
  return {
    Skin: pick(r, SKIN), Eyes: '#1a120d',
    Headscarf: scarf ?? pick(r, SCARF_COLORS),
    Jacket: manteau ?? pick(r, MANTEAU_COLORS),
    Shirt: '#ece8df', Pants: pick(r, PANTS_DARK), Socks: '#232429', Shoes: '#1e1a18',
  };
}

function womanChadorPalette(r: () => number, innerScarf?: string): Palette {
  return {
    Skin: pick(r, SKIN), Eyes: '#1a120d',
    Headscarf: innerScarf ?? pick(r, ['#ebe7df', '#d9d4c7', '#35404f']),
    Chador: '#1c1e24',
    Jacket: '#1c1e24', Shirt: '#1c1e24', Pants: '#1c1e24', Socks: '#1c1e24', Shoes: '#171616',
  };
}

interface SavedTransform {
  bone: THREE.Object3D;
  p: THREE.Vector3;
  q: THREE.Quaternion;
  s: THREE.Vector3;
}

interface Actor {
  root: THREE.Group;
  body: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction>;
  clip: string;
  height: number;
  child: boolean;
  elderly?: boolean;
  bones: Record<string, THREE.Object3D | undefined>;
  saved: SavedTransform[];
  savedValid: boolean;
  phase: number;
  flag?: THREE.Object3D;
  backpack?: THREE.Object3D;
  cane?: THREE.Object3D;
  meshes: THREE.Mesh[];
  shadowOn: boolean;
  pinned?: boolean;
  rig?: FaceRig;
}

const _lodP = new THREE.Vector3();
const _lodS = new THREE.Sphere();

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _pq = new THREE.Quaternion();

function aim(bone: THREE.Object3D, child: THREE.Object3D, dir: THREE.Vector3) {
  bone.updateWorldMatrix(true, true);
  bone.getWorldPosition(_a);
  child.getWorldPosition(_b).sub(_a).normalize();
  _q.setFromUnitVectors(_b, _d.copy(dir).normalize());
  bone.getWorldQuaternion(_pq);
  _q.multiply(_pq);
  bone.parent!.getWorldQuaternion(_pq).invert();
  bone.quaternion.copy(_pq.multiply(_q));
  bone.updateWorldMatrix(false, true);
}

function limbAim(a: Actor, upperName: string, lowerName: string, endName: string, upperDir: Vec, lowerDir: Vec) {
  const u = a.bones[upperName];
  const l = a.bones[lowerName];
  const e = a.bones[endName];
  if (!u || !l || !e) return;
  a.root.getWorldQuaternion(_q);
  const rq = _q.clone();
  aim(u, l, new THREE.Vector3(...upperDir).applyQuaternion(rq));
  aim(l, e, new THREE.Vector3(...lowerDir).applyQuaternion(rq));
}

function arm(a: Actor, side: 'L' | 'R', upper: Vec, lower: Vec) {
  limbAim(a, `UpperArm${side}`, `LowerArm${side}`, `Palm${side}`, upper, lower);
}

function handLocal(a: Actor, side: 'L' | 'R', out = new THREE.Vector3()) {
  const h = a.bones[`Palm${side}`];
  if (!h) return out.set(0, a.height * 0.5, 0.2);
  h.updateWorldMatrix(true, false);
  a.root.updateWorldMatrix(true, false);
  return a.root.worldToLocal(h.getWorldPosition(out));
}

export class People {
  private assets: Assets;
  private rand = rng(777);
  private scaleFor = new Map<string, number>();
  private flagMat: THREE.Material;
  private metal = new THREE.MeshStandardMaterial({ color: '#d5d9dd', metalness: 0.8, roughness: 0.3 });
  private caneMat = new THREE.MeshStandardMaterial({ color: '#5c3a20', roughness: 0.55 });
  private allActors: Actor[] = [];
  private detailed = true;
  /** camera frustum provided by the engine every frame (for actor culling) */
  frustum: THREE.Frustum | null = null;
  private clockT = 0;

  // Consistent protagonist instances across sets
  private heroCity!: Actor;
  private heroClass!: Actor;
  private heroHome!: Actor;
  private mother!: Actor;

  // Groups by story role & occupation
  private kids: Actor[] = [];
  private teachers: Actor[] = [];
  private walkers: { a: Actor; mid: THREE.Vector3; axis: THREE.Vector3; half: number; speed: number; phase: number }[] = [];
  private workers: Record<string, Actor> = {};
  private shopkeepers: Actor[] = [];
  private flagVendor!: Actor;
  private family: Actor[] = [];
  private fans: Actor[] = [];
  private pupils: Actor[] = [];
  private teacher!: Actor;

  // Strictly anonymous guest + calm resting hand for podium close-up
  private guest!: Actor;
  private podiumHand!: THREE.Group;

  private broom = new THREE.Group();
  private routes = new Map<Actor, { curve: THREE.CatmullRomCurve3; len: number; speed: number; start: THREE.Vector3 }>();
  private crowd!: Crowd;
  flock: Flock;

  private guestPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-42, 0, -46), new THREE.Vector3(-26, 0, -43), new THREE.Vector3(-15, 0, -38),
    new THREE.Vector3(-7, 0.82, -33), new THREE.Vector3(0, 0.82, -31.15),
  ]);

  constructor(assets: Assets, tex: Textures, world: World, q: QualityPreset) {
    this.assets = assets;
    this.flagMat = new THREE.MeshStandardMaterial({ map: tex.flag, side: THREE.DoubleSide, roughness: 0.8 });
    this.buildSchoolyard(world.sets.city);
    this.buildStreet(world.sets.city);
    this.buildClassroom(world.sets.classroom);
    this.heroHome = this.spawn('Char_StudentHome', 1.36, HERO_HOME_PAL, world.sets.bedroom, true);
    this.buildGuest(world.sets.city);
    for (const h of [this.heroCity, this.heroClass, this.heroHome, this.guest]) h.pinned = true;
    this.detailed = false; // crowd bodies are baked into instanced meshes: no extra face parts
    this.crowd = new Crowd(this, q, world.sets.city);
    this.detailed = true;
    this.flock = new Flock(world.root, q.birdCount);
  }

  private get sharedClips() {
    return this.assets.models.Char_Anims.animations;
  }

  private modelScale(name: CharModel) {
    let s = this.scaleFor.get(name);
    if (!s) {
      const scene = cloneSkinned(this.assets.models[name].scene);
      const m = new THREE.AnimationMixer(scene);
      m.clipAction(this.sharedClips.find((c) => c.name === 'Idle')!).play();
      m.setTime(0);
      const box = new THREE.Box3();
      for (const p of bakeParts(scene, false)) {
        p.geometry.computeBoundingBox();
        box.union(p.geometry.boundingBox!);
      }
      s = 1 / (box.max.y - box.min.y);
      this.scaleFor.set(name, s);
    }
    return s;
  }

  private resolveBones(body: THREE.Object3D): Actor['bones'] {
    const bones: Actor['bones'] = {};
    const norm = (n: string) => n.toLowerCase().replace(/[^a-z]/g, '');
    body.traverse((o) => {
      const n = norm(o.name);
      if (n === 'body') bones.Body = o;
      else if (n === 'hips') bones.Hips = o;
      else if (n === 'torso') bones.Torso = o;
      else if (n === 'chest') bones.Chest = o;
      else if (n === 'head') bones.Head = o;
      else if (n === 'upperarml') bones.UpperArmL = o;
      else if (n === 'upperarmr') bones.UpperArmR = o;
      else if (n === 'lowerarml') bones.LowerArmL = o;
      else if (n === 'lowerarmr') bones.LowerArmR = o;
      else if (n === 'wristl' || n === 'palml') bones.PalmL = o;
      else if (n === 'wristr' || n === 'palmr') bones.PalmR = o;
      else if (n === 'upperlegl') bones.UpperLegL = o;
      else if (n === 'lowerlegl') bones.LowerLegL = o;
      else if (n === 'footl') bones.FootL = o;
      else if (n === 'upperlegr') bones.UpperLegR = o;
      else if (n === 'lowerlegr') bones.LowerLegR = o;
      else if (n === 'footr') bones.FootR = o;
    });
    return bones;
  }

  spawn(model: CharModel, height: number, pal: Palette, parent: THREE.Object3D, child = false, elderly = false): Actor {
    const gltf = this.assets.models[model];
    const body = cloneSkinned(gltf.scene);
    let backpack: THREE.Object3D | undefined;
    const meshes: THREE.Mesh[] = [];
    body.traverse((o) => {
      if (o.name === 'Backpack') backpack = o;
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      meshes.push(m);
      const src = m.material as THREE.MeshStandardMaterial;
      const col = pal[src.name] ?? '#7a7a7a';
      // hero / close-up actors get rounded, subdivided & smoothed bodies (shared per model)
      if (this.detailed && (m as THREE.SkinnedMesh).isSkinnedMesh) m.geometry = refineCharacterGeometry(m.geometry, src.name);
      m.material = this.detailed ? softMaterial(src.name, col) : new THREE.MeshStandardMaterial({ color: col, roughness: 0.78, name: src.name });
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
    });

    const scale = this.modelScale(model) * height;
    // Slight youthful width proportion for elementary students without giant bobbleheads
    body.scale.set(scale * (child ? 1.05 : 1), scale, scale * (child ? 1.05 : 1));
    const root = new THREE.Group();
    root.add(body);
    parent.add(root);

    const mixer = new THREE.AnimationMixer(body);
    const actions: Record<string, THREE.AnimationAction> = {};
    for (const c of this.sharedClips) actions[c.name] = mixer.clipAction(c);
    const bones = this.resolveBones(body);
    // pre-allocated rest-transform slots (no per-frame allocations in pose())
    const saved: SavedTransform[] = Object.values(bones)
      .filter((b): b is THREE.Object3D => !!b)
      .map((bone) => ({ bone, p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(1, 1, 1) }));
    const actor: Actor = { root, body, mixer, actions, clip: '', height, child, elderly, bones, saved, savedValid: false, phase: this.rand() * 20, backpack, meshes, shadowOn: true };
    if (this.detailed) this.addFace(actor, pal, child);
    this.allActors.push(actor);
    return actor;
  }

  /** Rounded, expressive face (eyes, brows, nose, cheeks, smile) attached to the Head bone. */
  private addFace(a: Actor, pal: Palette, child: boolean) {
    const head = a.bones.Head;
    if (!head) return;
    const irisCols = ['#3b2415', '#2c1a0f', '#4b3220', '#35261a'];
    const female = !!pal.Headscarf;
    const hasBrows = a.meshes.some((m) => (m.material as THREE.Material).name === 'Eyebrows');
    // measure the face in the same pose the clips start from (the raw node rest pose is not the bind pose)
    a.mixer.stopAllAction();
    a.actions.Idle.reset().play();
    a.mixer.setTime(0);
    a.clip = 'Idle';
    const rig = buildFace(a.body, head, {
      skin: pal.Skin ?? '#dca87e',
      iris: irisCols[Math.floor(a.phase) % irisCols.length],
      hair: pal.Eyebrows ?? pal.Hair ?? '#2a1c14',
      female,
      child,
      hasBrows,
    });
    if (!rig) return;
    a.rig = rig;
    // the original flat eye blobs are replaced by the new rounded eyes
    for (const m of a.meshes) if ((m.material as THREE.Material).name === 'Eyes') m.visible = false;
  }

  pose(a: Actor, clip: Clip, time: number, headYaw = 0, headPitch = 0) {
    // distance LOD: far-away bodies are hidden, so skip their skinning work entirely
    if (!a.body.visible) return;
    if (a.savedValid)
      for (const s of a.saved) {
        s.bone.position.copy(s.p);
        s.bone.quaternion.copy(s.q);
        s.bone.scale.copy(s.s);
      }
    const baseClip = clip === 'Sitting' || clip === 'Clapping' ? 'Idle' : clip;
    if (a.clip !== baseClip) {
      a.mixer.stopAllAction();
      (a.actions[baseClip] ?? a.actions.Idle).reset().play();
      a.clip = baseClip;
    }
    a.mixer.setTime(Math.max(0, time));

    for (const s of a.saved) {
      s.p.copy(s.bone.position);
      s.q.copy(s.bone.quaternion);
      s.s.copy(s.bone.scale);
    }
    a.savedValid = true;

    // Gentle elderly stoop
    if (a.elderly && a.bones.Torso && clip !== 'Sitting') {
      a.bones.Torso.rotateX(0.11);
    }

    // Natural seated posture on classroom & bedroom chairs
    if (clip === 'Sitting' && a.bones.Body) {
      a.bones.Body.position.y -= 0.34;
      a.bones.Body.position.z += 0.03;
      limbAim(a, 'UpperLegL', 'LowerLegL', 'FootL', [0.06, -0.05, 0.99], [0, -1, 0.06]);
      limbAim(a, 'UpperLegR', 'LowerLegR', 'FootR', [-0.06, -0.05, 0.99], [0, -1, 0.06]);
    }

    // Joyful chest-level clapping
    if (clip === 'Clapping') {
      const open = Math.abs(Math.sin(time * 9.2 + a.phase)) * 0.24;
      arm(a, 'R', [-0.26, -0.72, 0.58], [0.31 - open, 0.36, 0.86]);
      arm(a, 'L', [0.26, -0.72, 0.58], [-0.31 + open, 0.36, 0.86]);
    }

    // Gentle living motion layered on top of the clips: breathing, tiny weight shift, soft head drift
    if (a.rig) {
      const tt = this.clockT * 1 + a.phase;
      const still = baseClip !== 'Walk';
      const breath = Math.sin(tt * 1.55);
      if (a.bones.Chest) a.bones.Chest.rotateX(breath * (still ? 0.016 : 0.008));
      if (a.bones.Torso) a.bones.Torso.rotateX(breath * 0.008);
      if (still && a.bones.Hips && clip !== 'Sitting') a.bones.Hips.rotateZ(Math.sin(tt * 0.31) * 0.014);
      if (a.bones.Head) {
        a.bones.Head.rotateY(Math.sin(tt * 0.37) * 0.035);
        a.bones.Head.rotateZ(Math.sin(tt * 0.27 + 1.3) * 0.022);
      }
      animateFace(a.rig, this.clockT, a.phase);
    }

    const head = a.bones.Head;
    if (head) {
      if (a.child) head.scale.multiplyScalar(1.07); // natural child proportions (no bobble-heads)
      head.rotateY(headYaw);
      head.rotateX(headPitch);
    }

    if (a.cane) this.holdCane(a);
  }

  private giveCane(a: Actor) {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.009, 0.86, 8), this.caneMat);
    shaft.position.y = 0.43;
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 8), new THREE.MeshStandardMaterial({ color: '#222222' }));
    tip.position.y = 0.015;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.011, 8, 14, Math.PI), this.caneMat);
    handle.position.set(0, 0.86, -0.042);
    handle.rotation.y = Math.PI / 2;
    g.add(shaft, tip, handle);
    g.traverse((o) => (o.castShadow = true));
    a.root.add(g);
    a.cane = g;
  }

  private holdCane(a: Actor) {
    if (!a.cane || !a.cane.visible) return;
    arm(a, 'L', [0.18, -0.86, 0.32], [-0.04, -0.55, 0.82]);
    const h = handLocal(a, 'L');
    a.cane.position.set(h.x, 0, h.z + 0.05);
  }

  private attachFolder(a: Actor, color = '#4f3322') {
    const folder = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 0.28, 0.21),
      new THREE.MeshStandardMaterial({ color, roughness: 0.65 }),
    );
    folder.castShadow = true;
    a.root.add(folder);
    return folder;
  }

  private makeFlag(parent: THREE.Object3D, size: number) {
    const g = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, size * 2, 8), this.metal);
    stick.position.y = size * 0.6;
    const cloth = new THREE.PlaneGeometry(size, size * 0.6, 10, 3).translate(size / 2, size * 1.28, 0);
    const p = cloth.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / size) * 7) * 0.04 * (p.getX(i) / size));
    cloth.computeVertexNormals();
    const c = new THREE.Mesh(cloth, this.flagMat);
    stick.castShadow = c.castShadow = true;
    g.add(stick, c);
    parent.add(g);
    return g;
  }

  private holdFlag(a: Actor, t: number, lift = 0) {
    if (!a.flag || !a.flag.visible) return;
    const wave = Math.sin(t * 3.1 + a.phase) * 0.16;
    arm(a, 'R', [-0.5, -0.55 + lift * 0.35, 0.5], [0.15 + wave * 0.3, 0.88 + lift * 0.15, 0.35]);
    handLocal(a, 'R', a.flag.position);
    a.flag.rotation.set(0.1, 0, wave);
  }

  // ---------- builders -----------------------------------------------------
  private buildSchoolyard(city: THREE.Object3D) {
    const r = this.rand;
    // Protagonist student in school uniform + backpack
    this.heroCity = this.spawn('Char_StudentBoy', 1.36, HERO_SCHOOL_PAL, city, true);
    this.heroCity.flag = this.makeFlag(this.heroCity.root, 0.34);

    // 16 classmates in coordinated Iranian boys' & girls' school uniforms
    for (let i = 0; i < 16; i++) {
      const girl = i >= 8; // one neat column/row of boys and one neat column/row of girls!
      const a = girl
        ? this.spawn('Char_StudentGirl', 1.33 + r() * 0.08, schoolGirlPalette(r, i), city, true)
        : this.spawn('Char_StudentBoy', 1.34 + r() * 0.08, schoolBoyPalette(r, i), city, true);
      const start = new THREE.Vector3(-90 + (i % 8) * 2.35, 0, 10 + Math.floor(i / 8) * 3.0);
      a.root.position.copy(start);
      if (i % 2 === 0 || i % 3 === 0) a.flag = this.makeFlag(a.root, 0.34);
      this.kids.push(a);

      const lane = Math.floor(i / 8) * 1.55;
      const curve = new THREE.CatmullRomCurve3([
        start.clone(),
        new THREE.Vector3(-71 - lane * 0.5, 0, 22),
        new THREE.Vector3(-71 - lane * 0.3, 0, 32),
        new THREE.Vector3(-60, 0, 39 - lane),
        new THREE.Vector3(-46, 0, 35 - lane),
        new THREE.Vector3(-30, 0, 27 - lane),
        new THREE.Vector3(-18 - (i % 8) * 1.2, 0, 17 - lane),
      ], false, 'centripetal');
      this.routes.set(a, { curve, len: curve.getLength(), speed: 1.25, start });
    }

    // Female Teacher (modest dark maghnaeh + formal manteau) & Male School Principal (tieless charcoal suit + folder)
    const femTeacher = this.spawn(
      'Char_WomanModest',
      1.68,
      womanModestPalette(r, '#26354d', '#1c2433'),
      city,
    );
    const malePrincipal = this.spawn('Char_TeacherMale', 1.77, {
      Skin: '#dba67e', Eyes: '#1a120d', Eyebrows: '#4a4946', Hair: '#6e6d6a',
      Jacket: '#2f3540', Shirt: '#f3f4f6', Pants: '#242932', Shoes: '#1b1714',
    }, city);
    const folder = this.attachFolder(malePrincipal, '#593722');
    malePrincipal.root.userData.folder = folder;

    [femTeacher, malePrincipal].forEach((a, i) => {
      const start = new THREE.Vector3(i === 0 ? -88.2 : -75.6, 0, 13.6);
      a.root.position.copy(start);
      a.root.rotation.y = i === 0 ? 0.55 : -0.55;
      const curve = new THREE.CatmullRomCurve3([
        start.clone(), new THREE.Vector3(-73, 0, 24), new THREE.Vector3(-71, 0, 34),
        new THREE.Vector3(-55, 0, 40 - i * 6.5), new THREE.Vector3(-38, 0, 34 - i * 6.5),
        new THREE.Vector3(-24, 0, 24 - i * 7.5),
      ], false, 'centripetal');
      this.routes.set(a, { curve, len: curve.getLength(), speed: 1.28, start });
      this.teachers.push(a);
    });
  }

  private buildStreet(city: THREE.Object3D) {
    const r = this.rand;

    // 1. Municipal Street Sweeper (پاکبان شهرداری) in orange reflective vest & green uniform
    this.workers.sweep = this.spawn('Char_Worker', 1.75, {
      Skin: '#d8a278', Eyes: '#1a120d', Eyebrows: '#241811', Hair: '#241811',
      Cap: '#1f6142', Vest: '#f25f18', Reflective: '#eaf53d',
      Shirt: '#21543d', Pants: '#1d3b2d', Pocket: '#172e23', Shoes: '#242629', Sole: '#16171a',
    }, city);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.48, 8), new THREE.MeshStandardMaterial({ color: '#9a7144' }));
    stick.position.y = 0.74;
    const bristles = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.38, 16, 1, true), new THREE.MeshStandardMaterial({ color: '#b89448', roughness: 1, side: THREE.DoubleSide }));
    bristles.position.y = 0.19;
    this.broom.add(stick, bristles);
    this.broom.traverse((o) => (o.castShadow = true));
    this.workers.sweep.root.add(this.broom);

    // 2. Municipal Street Washer (کارگر شست‌وشوی خیابان) in lime-yellow hi-vis vest & navy uniform
    this.workers.water = this.spawn('Char_Worker', 1.74, {
      Skin: '#cfa077', Eyes: '#1a120d', Eyebrows: '#1d140f', Hair: '#1d140f',
      Cap: '#223d5e', Vest: '#94de28', Reflective: '#f7f24a',
      Shirt: '#26476b', Pants: '#1c314a', Pocket: '#17283d', Shoes: '#1e2228', Sole: '#141619',
    }, city);
    this.workers.water.root.position.set(12.9, 0, 31.6);
    this.workers.water.root.rotation.y = -Math.PI / 2 - 0.45;
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.28, 16), new THREE.MeshStandardMaterial({ color: '#286fa3', metalness: 0.55, roughness: 0.35 }));
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.32, 8), can.material);
    spout.position.set(0, 0.04, 0.22);
    spout.rotation.x = Math.PI / 2 - 0.35;
    can.add(spout);
    can.position.set(0, 0.98, 0.42);
    can.rotation.x = 0.35;
    can.castShadow = true;
    this.workers.water.root.add(can);

    // 3. City Banner & Flag Installer (نصاب پرچم و تزئینات) beside the A-frame ladder
    this.workers.decor = this.spawn('Char_Worker', 1.76, {
      Skin: '#dfa97e', Eyes: '#1a120d', Eyebrows: '#2a1c13', Hair: '#2a1c13',
      Cap: '#f2be22', Vest: '#d9881e', Reflective: '#f5e26b',
      Shirt: '#3d5e7a', Pants: '#334252', Pocket: '#293542', Shoes: '#2b241e', Sole: '#191614',
    }, city);
    this.workers.decor.root.position.set(-20.2, 0, 17.6);
    this.workers.decor.flag = this.makeFlag(this.workers.decor.root, 0.62);

    // 4. Four Bearded Neighborhood Shopkeepers in Bib Aprons + Storefront Customers
    const shopShirts = ['#466885', '#6e523c', '#3f6952', '#784942'];
    const shopAprons = ['#f0eadc', '#d8cbb4', '#ede7d9', '#dfe6dc'];
    for (let i = 0; i < 4; i++) {
      const elderly = i === 2;
      const hair = elderly ? '#cfcdc8' : pick(r, HAIR);
      const sk = this.spawn('Char_Shopkeeper', 1.72, {
        Skin: pick(r, SKIN), Eyes: '#1a120d', Eyebrows: hair, Hair: hair,
        Apron: shopAprons[i], Shirt: shopShirts[i], Undershirt: '#f2efe9',
        Pants: '#2c3038', Shoes: '#241d18', Sole: '#181512',
      }, city, false, elderly);
      sk.root.position.set(-36 + i * 24, 0, -51.4); // standing in front of counter arranging fruit & greeting people!
      sk.root.rotation.y = 0.25;
      this.shopkeepers.push(sk);

      // Modest citizen / customer by the stall
      const cust = i % 2 === 0
        ? this.spawn('Char_WomanModest', 1.64, womanModestPalette(r), city)
        : this.spawn('Char_CitizenMale', 1.73, citizenMalePalette(r), city);
      cust.root.position.set(-34.6 + i * 24, 0, -50.2);
      cust.root.rotation.y = -2.4;
      this.shopkeepers.push(cust);
    }

    // 5. Neighborhood Small-Flag Vendor behind the flag table (-18.1, 0, 17.45)
    this.flagVendor = this.spawn('Char_Shopkeeper', 1.72, {
      Skin: '#dca67c', Eyes: '#1a120d', Eyebrows: '#291b13', Hair: '#291b13',
      Apron: '#efe9dc', Shirt: '#496646', Undershirt: '#f4f1ea',
      Pants: '#2c333b', Shoes: '#241e19', Sole: '#171412',
    }, city);
    this.flagVendor.root.position.set(-18.1, 0, 17.45);
    this.flagVendor.root.rotation.y = 0;

    // 6. Protagonist's Mother seeing him off warmly on the clear sunny sidewalk in Scene 7!
    this.mother = this.spawn(
      'Char_WomanModest',
      1.65,
      womanModestPalette(r, '#275961', '#efe8da'),
      city,
    );
    this.mother.root.position.set(-21.2, 0, 60.2);
    this.mother.root.rotation.y = -Math.PI / 2 + 0.25;

    // 7. Children receiving small flags at the flag table + Iranian family watching street washing
    for (let i = 0; i < 2; i++) {
      const k = i === 0
        ? this.spawn('Char_StudentBoy', 1.3, schoolBoyPalette(r, i + 3), city, true)
        : this.spawn('Char_StudentGirl', 1.29, schoolGirlPalette(r, i + 3), city, true);
      if (k.backpack) k.backpack.visible = false;
      k.root.position.set(-18.55 + i * 0.95, 0, 19.25 - i * 0.25);
      k.root.rotation.y = Math.PI - 0.25 + i * 0.45;
      k.flag = this.makeFlag(k.root, 0.32);
      this.family.push(k);
    }
    // Watching family near street washer: elderly grandfather with cane, mother in chador, young child!
    const grandpa = this.spawn('Char_TeacherMale', 1.69, citizenMalePalette(r, true), city, false, true);
    this.giveCane(grandpa);
    grandpa.root.position.set(8.0, 0, 29.6);
    grandpa.root.rotation.y = 1.4;
    const chadorMom = this.spawn('Char_WomanChador', 1.64, womanChadorPalette(r, '#ebe7df'), city);
    chadorMom.root.position.set(7.5, 0, 31.1);
    chadorMom.root.rotation.y = 1.65;
    const watchKid = this.spawn('Char_StudentGirl', 1.28, schoolGirlPalette(r, 6), city, true);
    if (watchKid.backpack) watchKid.backpack.visible = false;
    watchKid.root.position.set(15.4, 0, 28.5);
    watchKid.root.rotation.y = -0.9;
    this.family.push(grandpa, chadorMom, watchKid);

    // 8. Citizens strolling through streets & plaza (men, modest manteau women, chadori women, elderly with canes)
    const walkerRoles: CharModel[] = [
      'Char_CitizenMale', 'Char_WomanModest', 'Char_TeacherMale', 'Char_WomanChador',
      'Char_CitizenMale', 'Char_WomanModest',
    ];
    for (let i = 0; i < 16; i++) {
      const role = walkerRoles[i % walkerRoles.length];
      const elderly = i % 6 === 2;
      const pal = role === 'Char_WomanModest'
        ? womanModestPalette(r)
        : role === 'Char_WomanChador'
          ? womanChadorPalette(r)
          : citizenMalePalette(r, elderly);
      const h = role.includes('Woman') ? 1.62 + r() * 0.07 : 1.7 + r() * 0.1;
      const a = this.spawn(role, h, pal, city, false, elderly);
      if (elderly) this.giveCane(a);
      const ang = r() * Math.PI * 2;
      const mid = new THREE.Vector3((r() - 0.5) * 82, 0, -14 + r() * 58);
      this.walkers.push({ a, mid, axis: new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)), half: 5 + r() * 6, speed: 0.82 + r() * 0.26, phase: r() * 100 });
    }

    // 9. Front-row Audience for emotional close-up reactions (Scenes 10–12):
    // Protagonist, boy & girl classmates, female teacher, elderly grandfather with cane, chadori & manteau women, fathers!
    for (let i = 0; i < 20; i++) {
      let a: Actor;
      if (i === 3) {
        a = this.spawn('Char_StudentBoy', 1.36, HERO_SCHOOL_PAL, city, true);
        if (a.backpack) a.backpack.visible = false;
      } else if (i === 2 || i === 13) {
        a = this.spawn('Char_StudentGirl', 1.33, schoolGirlPalette(r, i), city, true);
        if (a.backpack) a.backpack.visible = false;
      } else if (i === 4) {
        a = this.spawn('Char_StudentBoy', 1.34, schoolBoyPalette(r, i), city, true);
        if (a.backpack) a.backpack.visible = false;
      } else if (i === 1 || i === 11) {
        a = this.spawn('Char_TeacherMale', 1.68, citizenMalePalette(r, true), city, false, true);
        this.giveCane(a);
      } else if (i === 5 || i === 14 || i === 18) {
        a = this.spawn('Char_WomanChador', 1.63, womanChadorPalette(r), city, false, i === 14);
      } else if (i % 2 === 0) {
        a = this.spawn('Char_WomanModest', 1.64 + r() * 0.05, womanModestPalette(r), city);
      } else {
        const mRole = i % 3 === 0 ? 'Char_TeacherMale' : 'Char_CitizenMale';
        a = this.spawn(mRole, 1.72 + r() * 0.08, citizenMalePalette(r), city);
      }
      a.root.position.set(-12.5 + (i % 10) * 2.0 + (r() - 0.5) * 0.6, 0, 0.4 + Math.floor(i / 10) * 1.85 + (r() - 0.5) * 0.5);
      if ((i % 3 === 0 || i === 3 || i === 2) && !a.cane) a.flag = this.makeFlag(a.root, a.child ? 0.32 : 0.4);
      this.fans.push(a);
    }
  }

  private buildClassroom(cl: THREE.Object3D) {
    const r = this.rand;
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 4; col++) {
        const i = row * 4 + col;
        const isHero = row === 1 && col === 1;
        const girl = !isHero && col >= 2;
        const a = isHero
          ? this.spawn('Char_StudentBoy', 1.36, HERO_SCHOOL_PAL, cl, true)
          : girl
            ? this.spawn('Char_StudentGirl', 1.33, schoolGirlPalette(r, i), cl, true)
            : this.spawn('Char_StudentBoy', 1.34, schoolBoyPalette(r, i), cl, true);
        if (a.backpack) a.backpack.visible = false;
        a.root.position.set(-4.5 + col * 3, 0, -1.8 + row * 2.2 + 0.24);
        a.root.rotation.y = Math.PI;
        if (isHero) this.heroClass = a;
        else this.pupils.push(a);
      }
    // Modest Iranian female classroom teacher in maghnaeh & formal manteau
    this.teacher = this.spawn('Char_WomanModest', 1.69, womanModestPalette(r, '#2b3952', '#1d2536'), cl);
    this.teacher.root.position.set(-2.4, 0, -3.5);
    this.teacher.root.rotation.y = 0.35;
  }

  private buildGuest(city: THREE.Object3D) {
    // STRICT ANONYMITY: visually anonymous, dignified robed silhouette only.
    const anonPal: Palette = {
      Skin: '#332c27', Eyes: '#332c27', Eyebrows: '#332c27', Hair: '#29231f',
      Jacket: '#26201c', Shirt: '#26201c', Pants: '#1f1b18', Shoes: '#171513',
    };
    this.guest = this.spawn('Char_TeacherMale', 1.82, anonPal, city);
    const cloakMat = new THREE.MeshStandardMaterial({ color: '#2b221c', roughness: 0.88, side: THREE.DoubleSide, normalMap: this.assets.fabric });
    const pts = [[0.38, 0.05], [0.35, 0.6], [0.3, 1.06], [0.28, 1.35], [0.22, 1.48], [0.11, 1.54]].map(([x, y]) => new THREE.Vector2(x, y));
    const cloak = new THREE.Mesh(new THREE.LatheGeometry(pts, 36), cloakMat);
    cloak.scale.set(1.06, 1.08, 0.8);
    cloak.castShadow = true;
    this.guest.root.add(cloak);

    // Cropped sleeve + calm resting hand on wooden podium edge for Scene 12 Shot 2
    this.podiumHand = new THREE.Group();
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.24, 12).rotateX(Math.PI / 2), cloakMat);
    sleeve.position.set(0, 0.02, -0.15);
    const handMat = new THREE.MeshStandardMaterial({ color: '#cfa07a', roughness: 0.72 });
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.032, 0.11), handMat);
    palm.position.set(0, 0.015, 0);
    this.podiumHand.add(sleeve, palm);
    for (let f = 0; f < 4; f++) {
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.048, 4, 8).rotateX(Math.PI / 2), handMat);
      finger.position.set(-0.03 + f * 0.02, 0.012, 0.075);
      this.podiumHand.add(finger);
    }
    this.podiumHand.position.set(0.24, 1.96, -30.18);
    this.podiumHand.rotation.set(0.22, -0.22, 0);
    this.podiumHand.traverse((o) => (o.castShadow = true));
    city.add(this.podiumHand);
  }

  /** Removes an actor from per-frame LOD management (used for baked crowd templates). */
  unregister(a: Actor) {
    this.allActors = this.allActors.filter((x) => x !== a);
  }

  /**
   * Smart level-of-detail for individual people:
   *  - far away (> 135 m): body hidden and its skinning skipped (zero cost);
   *  - medium distance: visible but no shadow casting (shadow maps stay sharp for near people);
   *  - close: full skinned rig with shadows.
   * Hero characters and the honored guest are always kept at full detail.
   */
  private applyLOD(cam: THREE.Vector3) {
    for (const a of this.allActors) {
      if (a.pinned) {
        a.body.visible = true;
        continue;
      }
      a.root.getWorldPosition(_lodP);
      const d = _lodP.distanceTo(cam);
      // distance + view-frustum culling: off-screen actors skip skinning and draw calls
      _lodS.center.copy(_lodP);
      _lodS.center.y += a.height * 0.5;
      _lodS.radius = a.height * 1.1 + 0.6;
      a.body.visible = d < 135 && (!this.frustum || this.frustum.intersectsSphere(_lodS));
      const shadow = d < 46;
      if (shadow !== a.shadowOn) {
        a.shadowOn = shadow;
        for (const m of a.meshes) m.castShadow = shadow;
      }
    }
  }

  // ---------- routes -------------------------------------------------------
  private route(a: Actor, elapsed: number, t: number, reverse = false) {
    const rt = this.routes.get(a)!;
    const rawU = THREE.MathUtils.clamp((elapsed * rt.speed) / rt.len, 0, 1);
    const u = reverse ? 1 - rawU : rawU;
    const moving = rawU > 0 && rawU < 1;
    a.root.position.copy(rt.curve.getPointAt(u));
    if (moving) {
      const tan = rt.curve.getTangentAt(THREE.MathUtils.clamp(u, 0.001, 0.999));
      a.root.rotation.y = Math.atan2(reverse ? -tan.x : tan.x, reverse ? -tan.z : tan.z);
    } else if (!reverse && rawU <= 0 && a.child) {
      a.root.rotation.y = 0;
    }
    const rate = moving ? rt.speed / (a.height * 0.78) : 1;
    this.pose(a, moving ? 'Walk' : 'Idle', (t + a.phase) * rate, moving ? 0 : Math.sin(t * 0.7 + a.phase) * 0.4);
    this.holdFlag(a, t);
  }

  // ---------- per-frame choreography across all 15 scenes ------------------
  update(t: number, sceneIdx: number, local: number, progress: number, starts: number[], cam: THREE.Vector3) {
    this.clockT = t;
    const look = (a: Actor, k = 0.38) => Math.sin(t * 0.45 + a.phase) * k;

    // 1. Honored Guest (Scenes 11 & 12 only — idx 10 & 11 — strictly anonymous)
    const guestVisible = sceneIdx === 10 || sceneIdx === 11;
    this.guest.root.visible = guestVisible;
    this.podiumHand.visible = sceneIdx === 11;
    const gp = sceneIdx === 10 ? THREE.MathUtils.clamp((progress - 0.52) / 0.3, 0, 1) : 1;
    if (guestVisible) {
      const walking = sceneIdx === 10 && gp > 0 && gp < 1;
      this.guest.root.position.copy(this.guestPath.getPointAt(gp));
      const tan = this.guestPath.getTangentAt(THREE.MathUtils.clamp(gp, 0.001, 0.999));
      this.guest.root.rotation.y = walking ? Math.atan2(tan.x, tan.z) : 0;
      this.pose(this.guest, walking ? 'Walk' : 'Idle', walking ? t * 0.78 : t * 0.55, 0, 0);
      if (sceneIdx === 11) {
        arm(this.guest, 'L', [0.28, -0.75, 0.42], [-0.12 - Math.sin(t * 1.2) * 0.12, 0.18 + Math.sin(t * 1.7) * 0.14, 0.85]);
        this.podiumHand.position.y = 1.96 + Math.sin(t * 1.4) * 0.005;
      }
    }
    const focus = sceneIdx === 10 || sceneIdx === 11 ? new THREE.Vector3(0, 1.5, -30.5) : null;

    // 2. Protagonist in the City + Mother at Morning Gate (Scene 7)
    const hc = this.heroCity;
    this.mother.root.visible = sceneIdx === 6 && progress < 0.65;
    if (this.mother.root.visible) {
      // Mother waving goodbye warmly as her child heads to school!
      this.pose(this.mother, 'Wave', t * 0.95, -0.35, 0.05);
    }

    if (sceneIdx === 0) {
      hc.root.visible = true;
      if (hc.backpack) hc.backpack.visible = true;
      if (hc.flag) hc.flag.visible = false;
      const x = -54 + progress * 34;
      hc.root.position.set(x, 0, 62.6);
      hc.root.rotation.y = Math.PI / 2;
      this.pose(hc, 'Walk', (t * 1.15) / (hc.height * 0.78), Math.sin(t * 0.8) * 0.35, -0.08);
    } else if (sceneIdx === 6) {
      hc.root.visible = true;
      if (hc.backpack) hc.backpack.visible = true;
      if (hc.flag) hc.flag.visible = false;
      if (progress < 0.62) {
        const u = progress / 0.62;
        hc.root.position.set(-24.2 - u * 47.8, 0, 60.4);
        hc.root.rotation.y = -Math.PI / 2;
      } else {
        const u = (progress - 0.62) / 0.38;
        hc.root.position.set(-72, 0, 60.4 - u * 31.5);
        hc.root.rotation.y = Math.PI;
      }
      this.pose(hc, 'Walk', (t * 1.42) / (hc.height * 0.78), Math.sin(t * 1.2) * 0.22);
    } else if (sceneIdx === 7) {
      hc.root.visible = true;
      if (hc.backpack) hc.backpack.visible = false;
      if (hc.flag) hc.flag.visible = true;
      hc.root.position.set(-83.5, 0, 14.4);
      hc.root.rotation.y = 0;
      this.pose(hc, 'Idle', t * 0.9, Math.sin(t * 0.7) * 0.32, -0.05);
      this.holdFlag(hc, t, 0.2);
    } else if (sceneIdx === 13) {
      hc.root.visible = true;
      if (hc.backpack) hc.backpack.visible = true;
      if (hc.flag) hc.flag.visible = true;
      if (progress < 0.44) {
        const u = progress / 0.44;
        hc.root.position.set(-34 - u * 16, 0, 36.5 + u * 2.5);
        hc.root.rotation.y = -Math.PI / 2 - 0.15;
        this.pose(hc, 'Walk', (t * 1.05) / (hc.height * 0.78), 0);
      } else {
        hc.root.position.set(-46.5, 0, 39.2);
        hc.root.rotation.y = 2.65;
        this.pose(hc, 'Idle', t * 0.6, Math.sin(t * 0.35) * 0.25, -0.08);
      }
      this.holdFlag(hc, t, -0.1);
    } else {
      hc.root.visible = false;
    }

    // 3. Classmates & Principal/Teachers
    const departAt = starts[8] + 1.5;
    this.kids.forEach((a, i) => {
      if (sceneIdx === 6) {
        a.root.visible = i < 6 || (i >= 8 && i < 11);
        if (a.backpack) a.backpack.visible = true;
        if (a.flag) a.flag.visible = false;
        if (a.root.visible) {
          const order = i >= 8 ? i - 3 : i;
          const x = -14 - order * 6.5 - progress * 44;
          a.root.position.set(x, 0, 58.5 + (order % 3) * 0.85);
          a.root.rotation.y = -Math.PI / 2;
          this.pose(a, 'Walk', (t * 1.32 + a.phase) / (a.height * 0.78), Math.sin(t + i) * 0.2);
        }
      } else if (sceneIdx === 13) {
        a.root.visible = true;
        if (a.backpack) a.backpack.visible = true;
        if (a.flag) a.flag.visible = i % 2 === 0;
        this.route(a, local + 8 + (i % 8) * 1.2, t, true);
      } else {
        const show = sceneIdx === 3 || sceneIdx === 7 || sceneIdx === 8;
        a.root.visible = show;
        if (a.backpack) a.backpack.visible = false;
        if (a.flag) a.flag.visible = sceneIdx >= 7 && (i % 2 === 0 || i % 3 === 0);
        if (show) {
          const elapsed = sceneIdx === 8 ? t - departAt - (i % 8) * 1.0 : -1;
          this.route(a, elapsed, t, false);
        }
      }
    });

    this.teachers.forEach((a, i) => {
      const show = sceneIdx === 3 || sceneIdx === 7 || sceneIdx === 8 || sceneIdx === 13;
      a.root.visible = show;
      if (show) {
        if (sceneIdx === 13) this.route(a, local + 10 + i * 3, t, true);
        else this.route(a, sceneIdx === 8 ? t - departAt - 0.8 - i * 5 : -1, t, false);
        const folder = a.root.userData.folder as THREE.Object3D | undefined;
        if (folder) {
          arm(a, 'L', [0.22, -0.78, 0.35], [-0.12, -0.1, 0.88]);
          handLocal(a, 'L', folder.position);
          folder.position.y += 0.04;
        }
        // Calm guiding gesture in Scene 8
        if (sceneIdx === 7 && i === 0) {
          arm(a, 'R', [-0.38, -0.58, 0.45], [0.1, 0.25 + Math.sin(t * 1.6) * 0.15, 0.85]);
        }
      }
    });

    // 4. Occupational Workers & Shopkeepers
    const prep = sceneIdx <= 2;
    const sweep = this.workers.sweep;
    sweep.root.visible = prep;
    if (prep) {
      const sw = Math.sin(t * 2.4);
      sweep.root.position.set(-20.4 + Math.sin(t * 0.08) * 2.0, 0, 24.5);
      sweep.root.rotation.y = 0.5 + Math.sin(t * 0.3) * 0.15;
      this.pose(sweep, 'Idle', t, sw * 0.15, 0.28);
      arm(sweep, 'R', [-0.1 + sw * 0.18, -0.8, 0.5], [0.4 + sw * 0.25, -0.35, 0.85]);
      arm(sweep, 'L', [0.0 + sw * 0.18, -0.6, 0.7], [-0.55 + sw * 0.25, -0.15, 0.8]);
      handLocal(sweep, 'R', _a);
      const hand = handLocal(sweep, 'L');
      const top = _a.clone().add(hand).multiplyScalar(0.5);
      const tip = new THREE.Vector3(sw * 0.35, 0.02, 0.95);
      this.broom.position.copy(tip);
      _d.copy(top).sub(tip).normalize();
      this.broom.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _d);
    }

    const w = this.workers.water;
    w.root.visible = prep;
    if (prep) {
      this.pose(w, 'Idle', t, look(w, 0.15), 0.28);
      arm(w, 'R', [-0.15, -0.85, 0.4], [0.3, -0.1, 0.9]);
      arm(w, 'L', [0.15, -0.85, 0.4], [-0.3, -0.1, 0.9]);
    }

    const dec = this.workers.decor;
    dec.root.visible = prep;
    if (prep) {
      this.pose(dec, 'Interact', t * 0.75, look(dec, 0.2), -0.2);
      dec.root.rotation.y = -0.3;
      this.holdFlag(dec, t, 0.3);
    }

    this.flagVendor.root.visible = prep;
    if (prep) {
      this.pose(this.flagVendor, 'Interact', t * 0.7 + 0.5, Math.sin(t * 0.7) * 0.3, 0.1);
    }

    this.shopkeepers.forEach((sk, i) => {
      sk.root.visible = sceneIdx <= 2 || sceneIdx === 6 || sceneIdx === 13;
      if (!sk.root.visible) return;
      this.pose(sk, i % 2 === 0 && prep ? 'Interact' : 'Idle', t * 0.8 + sk.phase, Math.sin(t * 0.6 + i) * 0.35, 0.08);
    });

    this.family.forEach((a, i) => {
      a.root.visible = prep;
      if (!prep) return;
      const clip: Clip = i < 2 ? 'Wave' : i === 4 ? 'Clapping' : 'Idle';
      this.pose(a, clip, t * 0.85 + a.phase, look(a));
      this.holdFlag(a, t, sceneIdx === 2 ? 0.35 : 0.1);
    });

    this.walkers.forEach((wk) => {
      const show = sceneIdx <= 2 || sceneIdx === 6 || sceneIdx === 13;
      wk.a.root.visible = show;
      if (!show) return;
      const d = (t * wk.speed + wk.phase) % (wk.half * 4);
      const s = d < wk.half * 2 ? d - wk.half : wk.half * 3 - d;
      const dir = d < wk.half * 2 ? 1 : -1;
      wk.a.root.position.copy(wk.mid).addScaledVector(wk.axis, s);
      wk.a.root.rotation.y = Math.atan2(wk.axis.x * dir, wk.axis.z * dir);
      this.pose(wk.a, 'Walk', (t * wk.speed) / (wk.a.height * 0.78), 0);
    });

    // 5. Front-row Audience (Scenes 10, 11, 12 — idx 9, 10, 11)
    this.fans.forEach((a, i) => {
      const show = sceneIdx === 9 || sceneIdx === 10 || sceneIdx === 11;
      a.root.visible = show;
      if (!show) return;
      const mine = Math.sin(a.phase * 7) * 2.1;
      let yaw = mine;
      if (focus) {
        const target = Math.atan2(focus.x - a.root.position.x, focus.z - a.root.position.z);
        const k = sceneIdx === 10 ? THREE.MathUtils.smoothstep(progress, 0.42 + (a.phase % 1) * 0.12, 0.62 + (a.phase % 1) * 0.12) : 1;
        yaw = mine + Math.atan2(Math.sin(target - mine), Math.cos(target - mine)) * k;
      }
      a.root.rotation.y = yaw;
      const clap = sceneIdx === 10 && progress > 0.74 && i % 3 === 1 && !a.cane;
      const headPitch = sceneIdx === 11 ? -0.06 + Math.sin(t * 0.8 + a.phase) * 0.05 : 0;
      this.pose(a, clap ? 'Clapping' : 'Idle', t * (0.75 + (i % 4) * 0.08) + a.phase, focus ? Math.sin(t * 0.25 + a.phase) * 0.08 : look(a, 0.5), headPitch);
      if (a.flag) a.flag.visible = sceneIdx !== 11 || i % 4 === 0;
      this.holdFlag(a, t, sceneIdx === 11 ? -0.4 : 0.1);
    });

    // 6. Classroom (Scene 4 — idx 3)
    if (this.heroClass.root.parent!.visible) {
      this.pupils.forEach((a, i) => {
        const glance = i % 3 === 0 ? -0.6 : Math.sin(t * 1.1 + a.phase) * 0.5;
        this.pose(a, 'Sitting', t * 0.6 + a.phase, glance, -0.04);
        arm(a, 'R', [-0.2, -0.7, 0.5], [0.2, 0.1 + Math.sin(t * 2.2 + a.phase) * 0.2, 0.85]);
        arm(a, 'L', [0.15, -0.8, 0.45], [-0.2, -0.1, 0.9]);
      });
      this.pose(this.heroClass, 'Sitting', t * 0.6, Math.sin(t * 0.9) * 0.5, -0.06);
      arm(this.heroClass, 'R', [-0.25, -0.65, 0.55], [0.15, 0.2 + Math.sin(t * 2.4) * 0.18, 0.85]);
      this.pose(this.teacher, 'Idle', t, Math.sin(t * 0.5) * 0.35);
      arm(this.teacher, 'R', [-0.55, -0.45, 0.4], [-0.1 + Math.sin(t * 1.1) * 0.16, 0.45 + Math.sin(t * 1.8) * 0.2, 0.6]);
    }

    // 7. Protagonist at Home in indoor clothes (Scenes 5, 6, 13, Final Scene — idx 4, 5, 12, 14)
    if (this.heroHome.root.parent!.visible) {
      const c = this.heroHome;
      c.root.rotation.set(0, 0, 0);
      if (sceneIdx === 4) {
        c.root.position.set(4.6, 0.78, -1.22);
        c.root.rotation.set(-Math.PI / 2, 0, 0);
        const asleep = THREE.MathUtils.smoothstep(progress, 0.55, 0.82);
        this.pose(c, 'Idle', t * 0.3, 0.45 * (1 - asleep), 0.12 * asleep);
      } else if (sceneIdx === 5) {
        if (progress < 0.7) {
          c.root.position.set(0.75, 0, -4.15);
          c.root.rotation.y = Math.PI - 0.15;
          this.pose(c, 'Idle', t * 0.75, Math.sin(t * 0.45) * 0.32, -0.18);
        } else {
          c.root.position.set(-0.35, 0, -10.5);
          c.root.rotation.y = -0.35;
          this.pose(c, 'Idle', t * 0.7, Math.sin(t * 0.5) * 0.38, -0.28);
        }
      } else {
        c.root.position.set(-1.2, 0, -3.46);
        c.root.rotation.y = 1.37; // square to the desk, facing the open book
        const lookUp = sceneIdx === 12
          ? THREE.MathUtils.smoothstep(progress, 0.68, 0.82)
          : THREE.MathUtils.smoothstep(progress, 0.72, 0.88);
        this.pose(c, 'Sitting', t * 0.5, lookUp * 0.72, 0.32 - lookUp * 0.4);
        // forearms resting on the desk, hands on the pages (one hand drifts as if following the lines)
        const follow = Math.sin(t * 0.6) * 0.06;
        arm(c, 'R', [-0.12, -0.62, 0.62], [0.2 + follow, -0.12, 0.97]);
        arm(c, 'L', [0.12, -0.62, 0.62], [-0.2, -0.12, 0.97]);
      }
    }

    this.applyLOD(cam);
    this.crowd.update(t, sceneIdx, progress, focus, cam, this.frustum);
    this.flock.update(t);
  }
}

/** Vertex-clustering LOD for distant crowd figures (carries colour + tint mask). */
function decimate(g: THREE.BufferGeometry, cx = 0.045, cy = 0.075) {
  const p = g.attributes.position;
  const c = g.attributes.color;
  const mk = g.attributes.mask;
  const pos: number[] = [];
  const col: number[] = [];
  const msk: number[] = [];
  const seen = new Set<string>();
  const snap = (i: number) => [Math.round(p.getX(i) / cx) * cx, Math.round(p.getY(i) / cy) * cy, Math.round(p.getZ(i) / cx) * cx];
  for (let i = 0; i < p.count; i += 3) {
    const v = [snap(i), snap(i + 1), snap(i + 2)];
    const k = v.map((a) => a.map((n) => n.toFixed(3)).join(','));
    if (k[0] === k[1] || k[1] === k[2] || k[0] === k[2]) continue;
    const id = [...k].sort().join('|');
    if (seen.has(id)) continue;
    seen.add(id);
    for (let j = 0; j < 3; j++) {
      pos.push(...v[j]);
      col.push(c.getX(i + j), c.getY(i + j), c.getZ(i + j));
      msk.push(mk ? mk.getX(i + j) : 0);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setAttribute('mask', new THREE.Float32BufferAttribute(msk, 1));
  out.computeVertexNormals();
  return out;
}

// ---------------------------------------------------------------------------
// GPU crowd material.
//  - 6 baked skeletal frames live in vertex attributes (position, p1..p5) and
//    are interpolated on the GPU, so every person animates smoothly with an
//    individual phase & tempo (no synchronized "robot" loops, no frame steps).
//  - per-instance iData = (packed clothing tint A, packed tint B, phase, skin
//    shade). mask attribute: 1 = tint A (jacket / manteau / shirt),
//    2 = tint B (headscarf / trousers), 3 = skin (shade variation).
// ---------------------------------------------------------------------------
const CROWD_FRAMES = 6;

function crowdMaterial(animated: boolean, uniforms: { uTime: { value: number }; uRate: { value: number } }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uniforms.uTime;
    sh.uniforms.uRate = uniforms.uRate;
    sh.vertexShader =
      (animated ? '#define CROWD_ANIM\nattribute vec3 p1;\nattribute vec3 p2;\nattribute vec3 p3;\nattribute vec3 p4;\nattribute vec3 p5;\n' : '') +
      `attribute float mask;
attribute vec4 iData;
uniform float uTime;
uniform float uRate;
vec3 crowdUnpack(float f) {
  float r = floor(f / 65536.0);
  float g = floor((f - r * 65536.0) / 256.0);
  float b = f - r * 65536.0 - g * 256.0;
  return vec3(r, g, b) / 255.0;
}
` +
      sh.vertexShader
        .replace(
          '#include <color_vertex>',
          `#include <color_vertex>
  if (mask > 0.5 && mask < 1.5) vColor.rgb = crowdUnpack(iData.x);
  else if (mask > 1.5 && mask < 2.5) vColor.rgb = crowdUnpack(iData.y);
  else if (mask > 2.5) vColor.rgb *= iData.w;`,
        )
        .replace(
          '#include <begin_vertex>',
          `vec3 transformed = vec3(position);
#ifdef CROWD_ANIM
  float tempo = 0.82 + 0.36 * fract(iData.z * 7.13);
  float fr = mod(uTime * uRate * tempo + iData.z * 3.7, ${CROWD_FRAMES}.0);
  float fi = floor(fr);
  float ff = fr - fi;
  ff = ff * ff * (3.0 - 2.0 * ff);
  vec3 fa = position; vec3 fb = p1;
  if (fi < 0.5) { fa = position; fb = p1; }
  else if (fi < 1.5) { fa = p1; fb = p2; }
  else if (fi < 2.5) { fa = p2; fb = p3; }
  else if (fi < 3.5) { fa = p3; fb = p4; }
  else if (fi < 4.5) { fa = p4; fb = p5; }
  else { fa = p5; fb = position; }
  transformed = mix(fa, fb, ff);
#endif`,
        );
  };
  m.customProgramCacheKey = () => (animated ? 'crowd-anim' : 'crowd-static');
  return m;
}

const packColor = (c: THREE.Color) =>
  Math.round(THREE.MathUtils.clamp(c.r, 0, 1) * 255) * 65536 + Math.round(THREE.MathUtils.clamp(c.g, 0, 1) * 255) * 256 + Math.round(THREE.MathUtils.clamp(c.b, 0, 1) * 255);

/** Which baked material regions take per-person clothing tints. */
function maskFor(model: CharModel, name: string): number {
  if (name === 'Skin') return 3;
  if (model === 'Char_StudentBoy' || model === 'Char_StudentGirl') return 0; // school uniforms stay uniform
  if (model === 'Char_WomanChador') return 0;
  if (name === 'Jacket') return 1;
  if (name === 'Headscarf' && model === 'Char_WomanModest') return 2;
  if (name === 'Pants' && (model === 'Char_CitizenMale' || model === 'Char_TeacherMale')) return 2;
  if (name === 'Shirt' && model === 'Char_Shopkeeper') return 1;
  return 0;
}

function tintLists(model: CharModel, elderly: boolean): [string[], string[]] {
  switch (model) {
    case 'Char_CitizenMale':
    case 'Char_TeacherMale':
      return [elderly ? ['#594c3f', '#4a4e54', '#3d4652', '#5a5248', '#3f3a36'] : MEN_JACKETS, PANTS_DARK];
    case 'Char_WomanModest':
      return [MANTEAU_COLORS, SCARF_COLORS];
    case 'Char_Shopkeeper':
      return [['#466885', '#6e523c', '#3f6952', '#784942', '#5a5f6e'], PANTS_DARK];
    default:
      return [['#888888'], ['#888888']];
  }
}

// ---------------------------------------------------------------------------
// The Great Crowd: 14 culturally authentic Iranian citizen archetypes
// (men in blazers & jackets, modest women in manteau+rusari, chadori women,
// bearded shopkeepers, elderly citizens, uniformed boys & girls with flags),
// each person with individual clothing colours, skin tone, height, tempo,
// sway and turning delay.
// ---------------------------------------------------------------------------
interface CrowdPerson {
  x: number;
  z: number;
  own: number;
  delay: number;
  s: number;
  phase: number;
  tintA: number;
  tintB: number;
  skin: number;
  lean: number;
}

class Crowd {
  private variants: {
    mesh: THREE.InstancedMesh;
    far: THREE.InstancedMesh;
    idle: THREE.BufferGeometry;
    clap: THREE.BufferGeometry;
    nearData: THREE.InstancedBufferAttribute;
    farData: THREE.InstancedBufferAttribute;
    rate: { value: number };
    people: CrowdPerson[];
    order: number;
  }[] = [];
  private d = new THREE.Object3D();
  private time = { value: 0 };
  private near2: number;

  constructor(people: People, q: QualityPreset, parent: THREE.Object3D) {
    const r = rng(4242);
    const holder = new THREE.Group();
    const near = q.id === 'high' ? 34 : q.id === 'medium' ? 26 : 18;
    this.near2 = near * near;

    const tint = (g: THREE.BufferGeometry, color: string, mask = 0) => {
      const n = g.index ? g.toNonIndexed() : g;
      n.deleteAttribute('uv');
      n.deleteAttribute('skinIndex');
      n.deleteAttribute('skinWeight');
      const c = new THREE.Color(color);
      const cnt = n.attributes.position.count;
      const col = new Float32Array(cnt * 3);
      for (let i = 0; i < cnt; i++) col.set([c.r, c.g, c.b], i * 3);
      n.setAttribute('color', new THREE.BufferAttribute(col, 3));
      n.setAttribute('mask', new THREE.BufferAttribute(new Float32Array(cnt).fill(mask), 1));
      return n;
    };

    const specs: { model: CharModel; pal: Palette; child?: boolean; elderly?: boolean; scaleRange: [number, number] }[] = [
      { model: 'Char_CitizenMale', pal: citizenMalePalette(r), scaleRange: [1.64, 1.84] },
      { model: 'Char_WomanModest', pal: womanModestPalette(r, '#273b54', '#eae4d7'), scaleRange: [1.55, 1.70] },
      { model: 'Char_WomanChador', pal: womanChadorPalette(r, '#ebe7df'), scaleRange: [1.55, 1.69] },
      { model: 'Char_TeacherMale', pal: citizenMalePalette(r, true), elderly: true, scaleRange: [1.60, 1.74] },
      { model: 'Char_WomanModest', pal: womanModestPalette(r, '#5c2c36', '#dfd5c5'), scaleRange: [1.55, 1.70] },
      { model: 'Char_Shopkeeper', pal: { ...citizenMalePalette(r), Apron: '#e8e0cf', Undershirt: '#f0ede6', Shirt: '#496352' }, scaleRange: [1.64, 1.80] },
      { model: 'Char_StudentBoy', pal: schoolBoyPalette(r, 1), child: true, scaleRange: [1.24, 1.42] },
      { model: 'Char_WomanModest', pal: womanModestPalette(r, '#3d5245', '#c8d1cc'), scaleRange: [1.55, 1.70] },
      { model: 'Char_TeacherMale', pal: citizenMalePalette(r), scaleRange: [1.66, 1.86] },
      { model: 'Char_WomanChador', pal: womanChadorPalette(r, '#35404f'), elderly: true, scaleRange: [1.52, 1.66] },
      { model: 'Char_StudentGirl', pal: schoolGirlPalette(r, 2), child: true, scaleRange: [1.24, 1.40] },
      { model: 'Char_CitizenMale', pal: citizenMalePalette(r), scaleRange: [1.64, 1.84] },
      { model: 'Char_WomanModest', pal: womanModestPalette(r, '#285259', '#d4c3b0'), scaleRange: [1.55, 1.70] },
      { model: 'Char_CitizenMale', pal: citizenMalePalette(r, true), elderly: true, scaleRange: [1.60, 1.74] },
    ];

    const count = specs.length;
    const spots = this.spots(q.farCrowd * 3, r);
    const tmpC = new THREE.Color();
    for (let v = 0; v < count; v++) {
      const sp = specs[v];
      const actor = people.spawn(sp.model, 1, sp.pal, holder, !!sp.child, !!sp.elderly);
      if (actor.backpack) actor.backpack.visible = false;
      const flagged = v % 3 === 0 || !!sp.child;

      const bake = (clip: Clip, time: number) => {
        people.pose(actor, clip, time);
        const extra: THREE.BufferGeometry[] = [];
        if (flagged) {
          arm(actor, 'R', [-0.5, -0.5, 0.5], [0.15, 0.92, 0.3]);
          const h = handLocal(actor, 'R');
          extra.push(tint(new THREE.CylinderGeometry(0.006, 0.006, 0.42, 5).translate(h.x, h.y + 0.12, h.z), '#c9ced2'));
          ['#239f40', '#f7f7f2', '#da0000'].forEach((c, i) =>
            extra.push(tint(new THREE.PlaneGeometry(0.21, 0.042, 3, 1).translate(h.x + 0.105, h.y + 0.33 - i * 0.042, h.z), c)),
          );
        }
        holder.updateMatrixWorld(true);
        const parts = bakeParts(actor.root, false).map((p) => tint(p.geometry, `#${p.material.color.getHexString()}`, maskFor(sp.model, p.name)));
        return mergeGeometries([...parts, ...extra])!;
      };

      /** 6 frames of a clip packed into one geometry (position = frame 0, p1..p5). */
      const packed = (clip: Clip) => {
        const dur = clip === 'Clapping' ? 0.68 : actor.actions.Idle.getClip().duration;
        const frames = Array.from({ length: CROWD_FRAMES }, (_, i) => bake(clip, (i / CROWD_FRAMES) * dur));
        const g = frames[0];
        for (let k = 1; k < CROWD_FRAMES; k++) g.setAttribute(`p${k}`, frames[k].attributes.position);
        g.computeBoundingSphere();
        return g;
      };
      const idle = packed('Idle');
      const clap = flagged ? idle : packed('Clapping');
      const farGeo = decimate(idle);
      holder.remove(actor.root);
      people.unregister(actor);

      const list = spots.filter((_, i) => i % count === v);
      const nearData = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4);
      const farData = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4);
      nearData.setUsage(THREE.DynamicDrawUsage);
      farData.setUsage(THREE.DynamicDrawUsage);
      idle.setAttribute('iData', nearData);
      clap.setAttribute('iData', nearData);
      farGeo.setAttribute('iData', farData);

      const rate = { value: 1 };
      const mesh = new THREE.InstancedMesh(idle, crowdMaterial(true, { uTime: this.time, uRate: rate }), list.length);
      const far = new THREE.InstancedMesh(farGeo, crowdMaterial(false, { uTime: this.time, uRate: rate }), list.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      far.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = q.id === 'high';
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      far.receiveShadow = true;
      far.frustumCulled = false;
      parent.add(mesh, far);

      const [sMin, sMax] = sp.scaleRange;
      const [listA, listB] = tintLists(sp.model, !!sp.elderly);
      const shade = (hex: string) => packColor(tmpC.set(hex).multiplyScalar(0.85 + r() * 0.3));
      this.variants.push({
        mesh, far, idle, clap, nearData, farData, rate, order: v,
        people: list.map(([x, z]) => ({
          x, z,
          own: Math.atan2(-x, -31 - z) + (r() - 0.5) * 4.4,
          delay: r() * 0.18,
          s: sMin + r() * (sMax - sMin),
          phase: r() * 10,
          tintA: shade(listA[Math.floor(r() * listA.length)]),
          tintB: shade(listB[Math.floor(r() * listB.length)]),
          skin: 0.82 + r() * 0.3,
          lean: (r() - 0.5) * 0.05,
        })),
      });
    }
  }

  private spots(n: number, r: () => number) {
    const all: [number, number][] = [];
    for (let z = -26.5; z < 52; z += 1.3)
      for (let x = -46; x <= 46; x += 1.3) {
        const px = x + (r() - 0.5) * 0.8;
        const pz = z + (r() - 0.5) * 0.8;
        if (px > -15 && px < 9.5 && pz > -10 && pz < 4) continue;
        all.push([px, pz]);
      }
    const keyed = all.map((p) => ({ p, k: r() * 0.12 + (p[1] + 27) / 80 })).sort((a, b) => a.k - b.k).map((o) => o.p);
    return keyed.slice(0, n);
  }

  /**
   * Distance-tiered crowd:
   *  - near the camera: full-detail GPU-animated figures;
   *  - up to 260 m: decimated, tinted silhouettes (a fraction of the triangles);
   *  - beyond 260 m or behind the camera: not drawn at all.
   */
  update(t: number, sceneIdx: number, progress: number, focus: THREE.Vector3 | null, cam: THREE.Vector3, frustum: THREE.Frustum | null) {
    const fillByScene = [
      0.04, 0.06, 0.10, 0.00, 0.00, 0.00,
      0.08, 0.14, 0.32 + progress * 0.36,
      0.78 + progress * 0.22, 1.00, 1.00,
      0.00, 0.24 * (1 - progress * 0.6), 0.00,
    ];
    const fill = fillByScene[sceneIdx] ?? 0;
    const CULL2 = 260 * 260;
    this.time.value = t;
    const sphere = _crowdS;

    for (const v of this.variants) {
      const total = Math.floor(v.people.length * fill);
      if (!total) {
        v.mesh.count = 0;
        v.far.count = 0;
        continue;
      }
      const clapping = sceneIdx === 10 && progress > 0.72 && v.order % 3 !== 0;
      const geo = clapping ? v.clap : v.idle;
      if (v.mesh.geometry !== geo) v.mesh.geometry = geo;
      // frames per second through the 6-frame loop (calm listening during the speech)
      v.rate.value = clapping ? 8.5 : sceneIdx === 11 ? 1.6 : 2.6;

      const nd = v.nearData.array as Float32Array;
      const fd = v.farData.array as Float32Array;
      let nNear = 0;
      let nFar = 0;
      for (let i = 0; i < total; i++) {
        const p = v.people[i];
        const dx = p.x - cam.x;
        const dz = p.z - cam.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > CULL2) continue;
        if (frustum) {
          sphere.center.set(p.x, p.s * 0.55, p.z);
          sphere.radius = p.s * 0.75;
          if (!frustum.intersectsSphere(sphere)) continue;
        }

        let yaw = p.own;
        if (focus && (sceneIdx === 10 || sceneIdx === 11)) {
          const target = Math.atan2(focus.x - p.x, focus.z - p.z);
          const k = sceneIdx === 10 ? THREE.MathUtils.smoothstep(progress, 0.4 + p.delay, 0.6 + p.delay) : 1;
          yaw += Math.atan2(Math.sin(target - yaw), Math.cos(target - yaw)) * k;
        }
        const swayAmp = sceneIdx === 11 ? 0.035 : 0.1;
        this.d.position.set(p.x, 0, p.z);
        this.d.rotation.set(p.lean * 0.5, yaw + Math.sin(t * 0.43 + p.phase) * swayAmp, p.lean + Math.sin(t * 0.71 + p.phase) * 0.012);
        this.d.scale.set(p.s * (0.96 + (p.phase % 1) * 0.08), p.s, p.s);
        this.d.updateMatrix();
        if (d2 < this.near2) {
          v.mesh.setMatrixAt(nNear, this.d.matrix);
          nd[nNear * 4] = p.tintA;
          nd[nNear * 4 + 1] = p.tintB;
          nd[nNear * 4 + 2] = p.phase;
          nd[nNear * 4 + 3] = p.skin;
          nNear++;
        } else {
          v.far.setMatrixAt(nFar, this.d.matrix);
          fd[nFar * 4] = p.tintA;
          fd[nFar * 4 + 1] = p.tintB;
          fd[nFar * 4 + 2] = p.phase;
          fd[nFar * 4 + 3] = p.skin;
          nFar++;
        }
      }
      v.mesh.count = nNear;
      v.far.count = nFar;
      if (nNear) {
        v.mesh.instanceMatrix.clearUpdateRanges();
        v.mesh.instanceMatrix.addUpdateRange(0, nNear * 16);
        v.mesh.instanceMatrix.needsUpdate = true;
        v.nearData.clearUpdateRanges();
        v.nearData.addUpdateRange(0, nNear * 4);
        v.nearData.needsUpdate = true;
      }
      if (nFar) {
        v.far.instanceMatrix.clearUpdateRanges();
        v.far.instanceMatrix.addUpdateRange(0, nFar * 16);
        v.far.instanceMatrix.needsUpdate = true;
        v.farData.clearUpdateRanges();
        v.farData.addUpdateRange(0, nFar * 4);
        v.farData.needsUpdate = true;
      }
    }
  }
}

const _crowdS = new THREE.Sphere();
