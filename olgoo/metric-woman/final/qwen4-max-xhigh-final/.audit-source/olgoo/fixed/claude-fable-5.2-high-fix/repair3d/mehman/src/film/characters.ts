import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { type Assets, type Textures, rng } from './assets';
import {
  PoseAtlas, STRIDE, crowdDepth, crowdMaterial, crowdProp, instantiate,
  type CrowdUniforms, type HumanBody, type HumanName, type Look,
} from './humans';
import type { QualityPreset } from './config';
import type { World } from './world';
import { Flock } from './sparrow';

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

type CharModel =
  | 'Char_StudentBoy' | 'Char_StudentHome' | 'Char_StudentGirl' | 'Char_Worker' | 'Char_Shopkeeper'
  | 'Char_TeacherMale' | 'Char_CitizenMale' | 'Char_WomanModest' | 'Char_WomanChador';
type Clip = 'Idle' | 'Walk' | 'Sitting' | 'Clapping' | 'Wave' | 'Interact' | 'Think' | 'Listen' | 'Talk' | 'Present' | 'Look';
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
  Skin: '#e8bc92', Eyes: '#1a120d', Eyebrows: '#1d140e', Hair: '#1d140e',
  Jacket: '#314862', Accent: '#23364d', Shirt: '#c9e2f7', Pants: '#23293a', Shoes: '#202938', Sole: '#f0efe9',
  Bag: '#2b66a3', BagTrim: '#1c4570', BagStrap: '#1c2430', Buckle: '#d9b24c',
};

const HERO_HOME_PAL: Palette = {
  Skin: '#e8bc92', Eyes: '#1a120d', Eyebrows: '#1d140e', Hair: '#1d140e',
  Shirt: '#6f8ea4', Accent: '#59788f', Pants: '#273549', Shoes: '#3c4856', Sole: '#dcdad4',
};

const pick = <T,>(r: () => number, a: T[]) => a[Math.floor(r() * a.length)];

const BOY_HAIRS = ['#120e0c', '#291a11', '#4a2e1b', '#634126', '#362317', '#543822'];
const BOY_TOPS = ['#2e4663', '#526f8a', '#2d535c', '#5e7994', '#3a4b66', '#466178'];
const BOY_VESTS = ['#203248', '#25374d', '#3a6570', '#2b3d57', '#53657d', '#2b4057'];
const BOY_PANTS = ['#1e2636', '#2d323b', '#33312d', '#243140'];

function schoolBoyPalette(r: () => number, idx: number): Palette {
  const hair = BOY_HAIRS[(idx + Math.floor(r() * 2)) % BOY_HAIRS.length];
  const bagCols = ['#2b66a3', '#336b52', '#784838', '#3e516e', '#2d5e6e'];
  const style = idx % BOY_TOPS.length;
  return {
    Skin: SKIN[(idx + Math.floor(r() * 3)) % SKIN.length],
    Eyes: '#1a120d', Eyebrows: hair, Hair: hair,
    Jacket: BOY_TOPS[style],
    Accent: BOY_VESTS[style],
    Shirt: '#cde4f7',
    Pants: BOY_PANTS[idx % BOY_PANTS.length],
    Shoes: '#202630', Sole: '#eeede8',
    Bag: bagCols[idx % bagCols.length], BagTrim: '#1f2d3d', BagStrap: '#1c222b', Buckle: '#cfa94a',
  };
}

const GIRL_MANTEAUS = ['#2c425e', '#355666', '#3e4763', '#45596e', '#2e4e54', '#494761'];
const GIRL_SCARVES = ['#f4f2ec', '#e4eef6', '#f0e8d9', '#dce6eb', '#2a3d56', '#e4ebe5'];
const GIRL_TRIMS = ['#dce5ee', '#e8ecee', '#28334a', '#26384a', '#d8e2ea', '#313048'];

function schoolGirlPalette(r: () => number, idx: number): Palette {
  const bagCols = ['#7d3b52', '#2d6964', '#465682', '#8a5438', '#3c6378'];
  const style = idx % GIRL_MANTEAUS.length;
  const hair = BOY_HAIRS[(idx + 2) % BOY_HAIRS.length];
  return {
    Skin: SKIN[(idx + 1 + Math.floor(r() * 3)) % SKIN.length],
    Eyes: '#1a120d', Hair: hair,
    Headscarf: GIRL_SCARVES[style],
    Jacket: GIRL_MANTEAUS[style],
    Accent: GIRL_TRIMS[style],
    Shirt: '#f2f0ea', Pants: BOY_PANTS[(idx + 1) % BOY_PANTS.length], Socks: '#192438', Shoes: '#1b1918',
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

interface Actor {
  root: THREE.Group;
  body: THREE.Object3D;
  parts: HumanBody['meshes'];
  faces: THREE.Mesh[];
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  clip: string;
  prev: string;
  fade: number;
  height: number;
  stride: number; // height relative to the capture actor
  female: boolean;
  child: boolean;
  elderly?: boolean;
  bones: Record<string, THREE.Object3D | undefined>;
  tracked: THREE.Object3D[];
  saved: THREE.Quaternion[];
  phase: number;
  travel: number;
  last: THREE.Vector3;
  smile: number;
  lod: number;
  seat: number;
  flag?: THREE.Object3D;
  backpack?: THREE.Object3D;
  cane?: THREE.Object3D;
  shadowOn: boolean;
  /** matrix refreshes still due after the last pose; at 0 the 54 joints are left alone */
  fresh: number;
  pinned?: boolean;
}

const BONES: Record<string, string> = {
  Body: 'Bip01', Hips: 'Bip01_Pelvis', Torso: 'Bip01_Spine', Chest: 'Bip01_Spine2', Neck: 'Bip01_Neck', Head: 'Bip01_Head',
  EyeL: 'Bip01_LEye', EyeR: 'Bip01_REye',
  ClavL: 'Bip01_L_Clavicle', ClavR: 'Bip01_R_Clavicle',
  UpperArmL: 'Bip01_L_UpperArm', LowerArmL: 'Bip01_L_Forearm', PalmL: 'Bip01_L_Hand',
  UpperArmR: 'Bip01_R_UpperArm', LowerArmR: 'Bip01_R_Forearm', PalmR: 'Bip01_R_Hand',
  UpperLegL: 'Bip01_L_Thigh', LowerLegL: 'Bip01_L_Calf', FootL: 'Bip01_L_Foot',
  UpperLegR: 'Bip01_R_Thigh', LowerLegR: 'Bip01_R_Calf', FootR: 'Bip01_R_Foot',
};
for (const f of [1, 2, 3, 4]) for (const k of ['', '1', '2']) BONES[`GripR${f}${k}`] = `Bip01_R_Finger${f}${k}`;

/** Which motion-captured takes each kind of behaviour can draw from (male | female). */
const TAKES: Record<Clip, [string[], string[]]> = {
  Idle: [['Idle', 'Idle2', 'Wait', 'Listen'], ['IdleF', 'IdleF2', 'WaitF', 'ListenF']],
  Look: [['Look'], ['LookF']],
  Listen: [['Listen', 'Idle2'], ['ListenF', 'IdleF']],
  Walk: [['Walk'], ['WalkF']],
  Sitting: [['Sit', 'Sit2', 'SitLook', 'SitRelax', 'SitWait', 'Think'], ['SitF', 'SitF2', 'SitLookF', 'SitRelaxF', 'SitWaitF']],
  Think: [['Think'], ['SitLookF']],
  Clapping: [['Clap'], ['ClapF']],
  Wave: [['Wave'], ['WaveF']],
  Interact: [['Talk'], ['Present']],
  Talk: [['Talk'], ['Present']],
  Present: [['Present'], ['Present']],
};

const FACE = { Blink: 0, Smile: 1, Brow: 2, IdJaw: 3, IdNose: 4, IdBrow: 5 };

const _ax = new THREE.Vector3();
const _q2 = new THREE.Quaternion();
const _s2 = new THREE.Vector3();
const _sphere = new THREE.Sphere();

/** Rotates a bone about an axis given in the actor's own frame (x: right-left, y: up, z: forward). */
function turn(a: { root: THREE.Object3D }, bone: THREE.Object3D | undefined, axis: 'x' | 'y' | 'z', angle: number) {
  if (!bone || Math.abs(angle) < 1e-4) return;
  _ax.set(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0).transformDirection(a.root.matrixWorld);
  bone.parent!.matrixWorld.decompose(_a, _q2, _s2);
  _ax.applyQuaternion(_q2.invert());
  _q.setFromAxisAngle(_ax, angle);
  bone.quaternion.premultiply(_q);
  bone.updateMatrixWorld(true);
}

/** Maps story roles + palettes onto the human library. */
function castHuman(role: CharModel, pal: Palette, n: number, elderly: boolean): [HumanName, Look] {
  const tone = new THREE.Color(pal.Skin ?? '#dca87e');
  const ref = new THREE.Color('#e2b48c');
  const soft = (x: number, y: number) => THREE.MathUtils.clamp(0.45 + 0.55 * (x / y), 0.68, 1.12);
  const skin = `#${new THREE.Color(soft(tone.r, ref.r), soft(tone.g, ref.g), soft(tone.b, ref.b)).getHexString()}`;
  switch (role) {
    case 'Char_StudentBoy': return ['Boy', { top: pal.Jacket, bottom: pal.Pants, hair: pal.Hair, accent: pal.Accent, skin }];
    case 'Char_StudentHome': return ['Boy', { top: pal.Shirt, bottom: pal.Pants, hair: pal.Hair, accent: pal.Accent, skin }];
    case 'Char_StudentGirl': return ['Girl', { top: pal.Jacket, bottom: pal.Pants, scarf: pal.Headscarf, hair: pal.Hair, accent: pal.Accent, skin }];
    case 'Char_Worker': return ['Worker', { skin }];
    case 'Char_WomanModest': return ['WomanModest', { top: pal.Jacket, scarf: pal.Headscarf, skin }];
    case 'Char_WomanChador': return ['WomanChador', { skin }];
    case 'Char_Shopkeeper': return [(['ManMiddle', 'ManWhite', 'ManElder', 'ManSweater'] as const)[n % 4], { top: pal.Shirt, bottom: pal.Pants, skin }];
    case 'Char_TeacherMale': return elderly ? ['ManElder', { top: pal.Jacket, bottom: pal.Pants, skin }] : [n % 2 ? 'ManSuit' : 'ManJacket', { top: pal.Jacket, bottom: pal.Pants, skin }];
    default:
      if (elderly) return ['ManElder', { top: pal.Jacket, bottom: pal.Pants, skin }];
      return [(['ManJacket', 'ManShirt', 'ManSweater', 'ManMiddle', 'ManWhite'] as const)[n % 5], { top: n % 5 === 1 || n % 5 === 4 ? pal.Shirt : pal.Jacket, bottom: pal.Pants, skin }];
  }
}

const _lodP = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _pq = new THREE.Quaternion();

const _s1 = new THREE.Vector3();
function aim(bone: THREE.Object3D, child: THREE.Object3D, dir: THREE.Vector3) {
  _a.setFromMatrixPosition(bone.matrixWorld);
  _b.setFromMatrixPosition(child.matrixWorld).sub(_a).normalize();
  _q.setFromUnitVectors(_b, _d.copy(dir).normalize());
  bone.matrixWorld.decompose(_a, _pq, _s1);
  _q.multiply(_pq);
  bone.parent!.matrixWorld.decompose(_a, _pq, _s1);
  bone.quaternion.copy(_pq.invert().multiply(_q));
  bone.updateMatrixWorld(true);
}

function limbAim(a: Actor, upperName: string, lowerName: string, endName: string, upperDir: Vec, lowerDir: Vec) {
  const u = a.bones[upperName];
  const l = a.bones[lowerName];
  const e = a.bones[endName];
  if (!u || !l || !e || !a.body.visible) return;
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
  return a.root.worldToLocal(out.setFromMatrixPosition(h.matrixWorld));
}

/** Closes the right hand around a flag stick. */
function grip(a: Actor) {
  if (!a.body.visible || a.lod > 1) return;
  for (const f of [1, 2, 3, 4]) {
    a.bones[`GripR${f}`]?.rotateZ(0.95);
    a.bones[`GripR${f}1`]?.rotateZ(1.15);
    a.bones[`GripR${f}2`]?.rotateZ(0.7);
  }
  a.bones.PalmR?.updateMatrixWorld(true);
}

/** Centre of the closed right fist. */
function knuckle(a: Actor, out: THREE.Vector3) {
  const f = a.bones.GripR21;
  if (!f || !a.bones.PalmR) return handLocal(a, 'R', out);
  out.setFromMatrixPosition(f.matrixWorld).lerp(_b.setFromMatrixPosition(a.bones.PalmR.matrixWorld), 0.35);
  return a.root.worldToLocal(out);
}

export class People {
  private assets: Assets;
  private rand = rng(777);
  private cast = 0;
  private frustum = new THREE.Frustum();
  private camPos = new THREE.Vector3();
  private lodK = 1;
  private baking = true;
  private dt = 0;
  private lastT = 0;
  /** closes the protagonist's eyes when he falls asleep */
  private sleepy = 0;
  private flagMat: THREE.MeshStandardMaterial;
  private metal = new THREE.MeshStandardMaterial({ color: '#d5d9dd', metalness: 0.8, roughness: 0.3 });
  private caneMat = new THREE.MeshStandardMaterial({ color: '#5c3a20', roughness: 0.55 });
  private allActors: Actor[] = [];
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

  constructor(assets: Assets, tex: Textures, world: World, q: QualityPreset) {
    this.assets = assets;
    this.flagMat = new THREE.MeshStandardMaterial({ map: tex.flag, side: THREE.DoubleSide, roughness: 0.8 });
    this.buildSchoolyard(world.sets.city);
    this.buildStreet(world.sets.city);
    this.buildClassroom(world.sets.classroom);
    this.heroHome = this.spawn('Char_StudentHome', 1.36, HERO_HOME_PAL, world.sets.bedroom, true);
    this.buildGuest(world.sets.city);
    for (const h of [this.heroCity, this.heroClass, this.heroHome, this.guest]) h.pinned = true;
    this.crowd = new Crowd(this, assets, this.flagMat, q, world.sets.city);
    this.baking = false;
    this.flock = new Flock(world.root, q.birdCount, assets.models.P_Sparrow);
  }

  spawn(role: CharModel, height: number, pal: Palette, parent: THREE.Object3D, child = false, elderly = false): Actor {
    const [name, look] = castHuman(role, pal, this.cast++, elderly);
    return this.spawnHuman(name, height, look, parent, child, elderly, role === 'Char_StudentBoy' || role === 'Char_StudentGirl' ? pal : undefined);
  }

  spawnHuman(name: HumanName, height: number, look: Look, parent: THREE.Object3D, child = false, elderly = false, bag?: Palette): Actor {
    const model = this.assets.humans[name];
    const { body, meshes } = instantiate(model, look);
    const scale = height / model.height;
    const wide = child ? 0.94 + this.rand() * 0.12 : 0.97 + this.rand() * 0.08;
    body.scale.set(scale * wide, scale, scale * wide);
    const root = new THREE.Group();
    root.add(body);
    parent.add(root);

    const mixer = new THREE.AnimationMixer(body);
    const actions = new Map<string, THREE.AnimationAction>();
    for (const [n, c] of model.clips) actions.set(n, mixer.clipAction(c));
    const bones: Actor['bones'] = {};
    for (const [k, n] of Object.entries(BONES)) bones[k] = body.getObjectByName(n);
    if (bones.Head && child) {
      const hs = 0.96 + this.rand() * 0.08;
      bones.Head.scale.set(hs, 0.97 + this.rand() * 0.06, hs);
    }
    const tracked = Object.entries(bones).filter(([k, b]) => b && k !== 'Body').map(([, b]) => b!);
    const actor: Actor = {
      root, body, mixer, actions, clip: '', prev: '', fade: 1, height, stride: (model.hip * scale) / 0.905,
      female: model.female, child, elderly, bones, tracked, saved: tracked.map((b) => b.quaternion.clone()),
      phase: this.rand() * 20, travel: this.rand() * 3, last: new THREE.Vector3(), smile: child ? 0.28 + this.rand() * 0.24 : 0.24,
      lod: 0, seat: 0, shadowOn: true, fresh: 2, parts: meshes, faces: meshes.filter((m) => m.mesh.morphTargetInfluences?.length).map((m) => m.mesh),
    };
    // the renderer refreshes every matrix each frame; skip whole skeletons that were not posed
    const refresh = THREE.Object3D.prototype.updateMatrixWorld;
    root.updateMatrixWorld = (force?: boolean) => {
      if (actor.fresh <= 0) return;
      actor.fresh--;
      refresh.call(root, force);
    };
    // Distinct facial structure per individual (protagonist stays consistent via fixed seed order)
    const jaw = (this.rand() - 0.45) * (child ? 2.1 : 1.6);
    const nose = (this.rand() - 0.45) * (child ? 1.8 : 1.6);
    const brow = (this.rand() - 0.45) * 1.4;
    for (const f of actor.faces) {
      const inf = f.morphTargetInfluences!;
      inf[FACE.IdJaw] = jaw;
      inf[FACE.IdNose] = nose;
      if (inf.length > FACE.IdBrow) inf[FACE.IdBrow] = brow;
    }
    if (bag) this.attachBag(actor, bag);
    this.allActors.push(actor);
    return actor;
  }

  /** Lightweight wire-rimmed student eyeglasses attached to the Head bone for visual individuality. */
  private attachGlasses(a: Actor, color = '#2a3340') {
    const head = a.bones.Head;
    if (!head) return;
    const baking = this.baking;
    this.baking = true;
    this.pose(a, 'Idle', 0);
    this.baking = baking;
    const g = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ color, metalness: 0.6, roughness: 0.35 });
    for (const sx of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0024, 6, 16), frameMat);
      rim.position.set(sx * 0.03, 0, 0);
      g.add(rim);
      const temple = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.085, 5).rotateX(Math.PI / 2), frameMat);
      temple.position.set(sx * 0.049, 0.002, -0.042);
      g.add(temple);
    }
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.02, 5).rotateZ(Math.PI / 2), frameMat);
    g.add(bridge);
    const eyeL = new THREE.Vector3().setFromMatrixPosition(a.bones.EyeL!.matrixWorld);
    const eyeR = new THREE.Vector3().setFromMatrixPosition(a.bones.EyeR!.matrixWorld);
    const mid = eyeL.add(eyeR).multiplyScalar(0.5);
    a.root.updateMatrixWorld(true);
    a.root.worldToLocal(mid);
    g.position.set(mid.x, mid.y - 0.003, mid.z + 0.024);
    a.root.add(g);
    a.root.updateMatrixWorld(true);
    head.attach(g);
  }

  /** Padded school bag, carried by the chest bone so it follows breathing and the walk. */
  private attachBag(a: Actor, pal: Palette) {
    const baking = this.baking;
    this.baking = true;
    this.pose(a, 'Idle', 0);
    this.baking = baking;
    const g = new THREE.Group();
    const main = new THREE.MeshStandardMaterial({ color: pal.Bag ?? '#2b66a3', roughness: 0.82, normalMap: this.assets.fabric });
    const trim = new THREE.MeshStandardMaterial({ color: pal.BagTrim ?? '#1c2f45', roughness: 0.78 });
    const add = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, r = 0.03) => {
      const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m);
      o.position.set(x, y, z);
      o.castShadow = o.receiveShadow = true;
      g.add(o);
      return o;
    };
    add(0.27, 0.33, 0.12, main, 0, 0, 0, 0.055);
    add(0.21, 0.16, 0.06, main, 0, -0.07, -0.075, 0.028);
    add(0.2, 0.012, 0.064, trim, 0, 0.005, -0.077, 0.005);
    add(0.274, 0.012, 0.09, trim, 0, 0.1, -0.012, 0.005);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.007, 6, 12, Math.PI), trim);
    handle.position.set(0, 0.165, 0.02);
    g.add(handle);
    const h = a.height;
    for (const s of [-1, 1]) {
      // straps wrap over the shoulders and return under the arms
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.075, 0.14, 0.06), new THREE.Vector3(s * 0.085, 0.168, 0.13), new THREE.Vector3(s * 0.095, 0.12, 0.222),
        new THREE.Vector3(s * 0.105, 0.0, 0.243), new THREE.Vector3(s * 0.135, -0.1, 0.18), new THREE.Vector3(s * 0.125, -0.13, 0.05),
      ]);
      const st = new THREE.Mesh(new THREE.TubeGeometry(c, 22, 0.014, 6), trim);
      st.scale.set(1, 1, 1);
      st.castShadow = true;
      g.add(st);
    }
    g.position.set(0, h * 0.715, -0.155);
    a.root.add(g);
    a.root.updateMatrixWorld(true);
    a.bones.Chest!.attach(g);
    a.backpack = g;
  }

  private take(a: Actor, clip: Clip) {
    const list = TAKES[clip][a.female ? 1 : 0];
    if (clip === 'Walk' && a.elderly) return 'Stroll';
    return list[Math.floor(a.phase * 7.3) % list.length];
  }

  /** Distance / frustum culling and mesh LOD. Returns false when the person needs no work this frame. */
  private seen(a: Actor) {
    if (this.baking) return true;
    a.root.getWorldPosition(_lodP);
    const d = _lodP.distanceTo(this.camPos) * this.lodK;
    _sphere.center.copy(_lodP).setY(_lodP.y + 0.8);
    _sphere.radius = 2.4;
    a.body.visible = d < 150 && this.frustum.intersectsSphere(_sphere);
    if (!a.body.visible) return false;
    const lod = d < 9 ? 0 : d < 30 ? 1 : 2;
    if (lod !== a.lod) {
      a.lod = lod;
      for (const p of a.parts) {
        p.mesh.geometry = p.part.lods[lod];
        if (p.part.kind === 'opacity') p.mesh.visible = lod < 2;
      }
    }
    const shadow = d < 48;
    if (shadow !== a.shadowOn) {
      a.shadowOn = shadow;
      for (const p of a.parts) p.mesh.castShadow = shadow && p.part.kind !== 'opacity';
    }
    return true;
  }

  pose(a: Actor, clip: Clip, time: number, headYaw = 0, headPitch = 0) {
    // feet are locked to the ground: walk phase comes from the distance actually travelled
    const moved = Math.hypot(a.root.position.x - a.last.x, a.root.position.z - a.last.z);
    a.last.copy(a.root.position);
    if (moved < 1.2) a.travel += moved;
    if (!this.seen(a)) {
      a.fresh = 0;
      return;
    }
    this.poseTake(a, this.take(a, clip), time + a.phase * 2.3);
    this.living(a, clip, headYaw, headPitch);
  }

  /** Plays one motion-captured take with a cross-fade from the previous one. */
  poseTake(a: Actor, name: string, time: number) {
    a.fresh = 3;
    a.tracked.forEach((b, i) => b.quaternion.copy(a.saved[i]));
    if (a.clip !== name) {
      a.prev = a.clip;
      a.fade = this.baking || !a.clip || this.dt <= 0 || this.dt > 0.5 ? 1 : 0;
      a.clip = name;
      a.mixer.stopAllAction();
      a.actions.get(name)!.play();
      if (a.prev && a.fade < 1) a.actions.get(a.prev)!.play();
    }
    const at = (n: string) => {
      const s = STRIDE[n];
      const c = a.actions.get(n)!;
      const dur = c.getClip().duration;
      const x = s && !this.baking ? (a.travel / (s.len * a.stride)) * s.dur : time;
      c.time = ((x % dur) + dur) % dur;
      return c;
    };
    const cur = at(name);
    if (a.fade < 1) {
      a.fade = Math.min(1, a.fade + this.dt / 0.5);
      const w = a.fade * a.fade * (3 - 2 * a.fade);
      cur.setEffectiveWeight(Math.max(w, 0.001));
      at(a.prev).setEffectiveWeight(1 - w);
      if (a.fade >= 1) a.actions.get(a.prev)!.stop();
    } else cur.setEffectiveWeight(1);
    a.mixer.update(0);
    a.tracked.forEach((b, i) => a.saved[i].copy(b.quaternion));
    if (a.seat && a.bones.Body) a.bones.Body.position.y += a.seat / a.body.scale.y;
    a.root.updateWorldMatrix(true, false);
    a.root.updateMatrixWorld(true);
  }

  /** Additive life on top of the captured motion: gaze, posture, blinking, expression. */
  private living(a: Actor, clip: Clip, headYaw: number, headPitch: number) {
    const tt = this.clockT + a.phase * 3;
    if (a.elderly && clip !== 'Sitting') {
      turn(a, a.bones.Torso, 'x', 0.09);
      turn(a, a.bones.Neck, 'x', -0.04);
    }
    if (clip === 'Walk') headYaw *= 0.8;
    // look with the whole upper spine, neck and head instead of spinning the skull alone
    turn(a, a.bones.Chest, 'y', headYaw * 0.18);
    turn(a, a.bones.Neck, 'y', headYaw * 0.32);
    turn(a, a.bones.Head, 'y', headYaw * 0.5);
    turn(a, a.bones.Neck, 'x', headPitch * 0.4);
    turn(a, a.bones.Head, 'x', headPitch * 0.6);
    if (a.lod === 0) {
      const step = Math.floor(tt * 0.8);
      const gx = (rng(step + 11)() - 0.5) * 0.28 + headYaw * 0.12;
      turn(a, a.bones.EyeL, 'y', gx);
      turn(a, a.bones.EyeR, 'y', gx);
      const c = tt % (3.1 + (a.phase % 1) * 2.2);
      const blink = Math.max(c < 0.16 ? Math.sin((c / 0.16) * Math.PI) : 0, a.pinned ? this.sleepy : 0);
      const smile = a.smile * (0.8 + 0.2 * Math.sin(tt * 0.35)) + (clip === 'Clapping' || clip === 'Wave' ? 0.25 : 0);
      for (const f of a.faces) {
        const m = f.morphTargetInfluences!;
        m[FACE.Blink] = blink;
        m[FACE.Smile] = smile;
        m[FACE.Brow] = 0.12 + 0.12 * Math.sin(tt * 0.23) + (clip === 'Think' ? 0.15 : 0);
      }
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
    grip(a);
    knuckle(a, a.flag.position);
    a.flag.rotation.set(0.1, 0, wave);
  }

  // ---------- builders -----------------------------------------------------
  private buildSchoolyard(city: THREE.Object3D) {
    const r = this.rand;
    // Protagonist student in school uniform + backpack
    this.heroCity = this.spawn('Char_StudentBoy', 1.36, HERO_SCHOOL_PAL, city, true);
    this.heroCity.flag = this.makeFlag(this.heroCity.root, 0.34);

    // 16 classmates in varied Iranian boys' & girls' school uniforms
    for (let i = 0; i < 16; i++) {
      const girl = i >= 8;
      const a = girl
        ? this.spawn('Char_StudentGirl', 1.28 + r() * 0.12, schoolGirlPalette(r, i), city, true)
        : this.spawn('Char_StudentBoy', 1.29 + r() * 0.12, schoolBoyPalette(r, i), city, true);
      if (i === 2 || i === 11) this.attachGlasses(a);
      const start = new THREE.Vector3(-78 - (i % 8) * 1.18 + (r() - 0.5) * 0.12, 0, 9.8 + Math.floor(i / 8) * 1.75 + (r() - 0.5) * 0.12);
      a.root.position.copy(start);
      if (i % 2 === 0 || i % 3 === 0) a.flag = this.makeFlag(a.root, 0.34);
      this.kids.push(a);

      // Route stays 100% on open paved stone (south of the garden parterre z <= 24.2!)
      const lane = Math.floor(i / 8) * 1.35;
      const curve = new THREE.CatmullRomCurve3([
        start.clone(),
        new THREE.Vector3(-71.2 - lane * 0.4, 0, 22),
        new THREE.Vector3(-70.8 - lane * 0.3, 0, 31.5),
        new THREE.Vector3(-59, 0, 34.8 - lane * 0.9),
        new THREE.Vector3(-45, 0, 32.8 - lane * 0.9),
        new THREE.Vector3(-31, 0, 28.2 - lane * 0.9),
        new THREE.Vector3(-18 - (i % 8) * 1.15, 0, 18.2 - lane * 0.9),
      ], false, 'centripetal');
      this.routes.set(a, { curve, len: curve.getLength(), speed: 1.05, start });
    }

    const lead = this.routes.get(this.kids[0])!;
    this.routes.set(this.heroCity, { ...lead, curve: new THREE.CatmullRomCurve3(lead.curve.points.map((v) => v.clone().add(new THREE.Vector3(0, 0, -0.75))), false, 'centripetal') });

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
      const start = new THREE.Vector3(i === 0 ? -88.4 : -75.4, 0, i === 0 ? 11.4 : 9.4);
      a.root.position.copy(start);
      a.root.rotation.y = i === 0 ? 0.55 : -0.55;
      const curve = new THREE.CatmullRomCurve3([
        start.clone(), new THREE.Vector3(-72.8, 0, 23.5), new THREE.Vector3(-70.8, 0, 32.5),
        new THREE.Vector3(-56, 0, 36.2 - i * 4.2), new THREE.Vector3(-42, 0, 34.0 - i * 4.2),
        new THREE.Vector3(-25, 0, 25.5 - i * 4.5),
      ], false, 'centripetal');
      this.routes.set(a, { curve, len: curve.getLength(), speed: 1.08, start });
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
    // Natural municipal twig/straw broom («جاروی دسته‌بلند پاکبانی»)
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 1.32, 8), new THREE.MeshStandardMaterial({ color: '#8f673c', roughness: 0.75 }));
    stick.position.y = 0.78;
    const strawMat = new THREE.MeshStandardMaterial({ color: '#b89246', roughness: 0.95 });
    const tieMat = new THREE.MeshStandardMaterial({ color: '#b5382a', roughness: 0.8 });
    const bundle = new THREE.Group();
    for (let bi = 0; bi < 14; bi++) {
      const ang = (bi / 14) * Math.PI * 2;
      const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.018, 0.36, 5), strawMat);
      twig.position.set(Math.cos(ang) * 0.045, 0.18, Math.sin(ang) * 0.028);
      twig.rotation.set(Math.sin(ang) * 0.18, 0, -Math.cos(ang) * 0.24);
      bundle.add(twig);
    }
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.045, 12), tieMat);
    band.position.y = 0.31;
    this.broom.add(stick, bundle, band);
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

    // 6. Protagonist's Mother seeing him off warmly on the clear sunny sidewalk (away from curb!)
    this.mother = this.spawn(
      'Char_WomanModest',
      1.65,
      womanModestPalette(r, '#275961', '#efe8da'),
      city,
    );
    this.mother.root.position.set(-21.2, 0, 58.15);
    this.mother.root.rotation.y = -Math.PI / 2 + 0.2;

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
      // Keep strolling citizens strictly within the open stone plaza (clear of garden beds x = ±52 and stage z < -25!)
      const mid = new THREE.Vector3((r() - 0.5) * 66, 0, -12 + r() * 48);
      this.walkers.push({ a, mid, axis: new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)), half: 4 + r() * 4.5, speed: 0.82 + r() * 0.26, phase: r() * 100 });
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
      a.root.position.set(-7.2 + (i % 10) * 1.32 + (r() - 0.5) * 0.35, 0, 0.6 + Math.floor(i / 10) * 1.25 + (r() - 0.5) * 0.5);
      if ((i % 3 === 0 || i === 3 || i === 2) && !a.cane) a.flag = this.makeFlag(a.root, a.child ? 0.32 : 0.4);
      this.fans.push(a);
    }
  }

  private buildClassroom(cl: THREE.Object3D) {
    const r = this.rand;
    const boySitTakes = ['Sit', 'Sit2', 'SitLook', 'SitRelax', 'SitWait', 'Think'];
    const girlSitTakes = ['SitF', 'SitF2', 'SitLookF', 'SitRelaxF', 'SitWaitF'];
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 4; col++) {
        const i = row * 4 + col;
        const isHero = row === 1 && col === 1;
        const girl = !isHero && col >= 2;
        const h = isHero ? 1.36 : 1.28 + r() * 0.11;
        const a = isHero
          ? this.spawn('Char_StudentBoy', h, HERO_SCHOOL_PAL, cl, true)
          : girl
            ? this.spawn('Char_StudentGirl', h, schoolGirlPalette(r, i), cl, true)
            : this.spawn('Char_StudentBoy', h, schoolBoyPalette(r, i), cl, true);
        if (!isHero && (i === 0 || i === 10)) this.attachGlasses(a);
        if (a.backpack) a.backpack.visible = false;
        // Exact 1-to-1 alignment with ergonomic school chair (zSeat = -1.6 + row * 2.15, seat top = 0.372m)
        a.seat = girl ? -0.022 : 0.0;
        a.root.position.set(-4.5 + col * 3.0, 0, -1.6 + row * 2.15);
        a.root.rotation.y = Math.PI;
        a.root.userData.sitTake = isHero ? 'Sit2' : girl ? girlSitTakes[i % girlSitTakes.length] : boySitTakes[i % boySitTakes.length];
        a.root.userData.sitRate = 0.78 + (i % 5) * 0.09;
        if (isHero) this.heroClass = a;
        else this.pupils.push(a);
      }
    // Modest Iranian female classroom teacher in maghnaeh & formal manteau
    this.teacher = this.spawn('Char_WomanModest', 1.69, womanModestPalette(r, '#2b3952', '#1d2536'), cl);
    this.teacher.root.position.set(-2.1, 0, -3.65);
    this.teacher.root.rotation.y = 0.28;
  }

  private buildGuest(city: THREE.Object3D) {
    // STRICT ANONYMITY: No full guest body/head/face is ever shown on screen!
    // Only a realistic scanned anatomical human hand & tailored robe sleeve appear briefly by the lectern.
    this.guest = this.spawnHuman('ManElder', 1.76, { top: '#26201c', bottom: '#1f1b18' }, city);
    this.guest.root.visible = false;

    this.podiumHand = new THREE.Group();
    const handModel = this.assets.models.P_Hand.scene.clone(true);
    handModel.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = m.receiveShadow = true;
        const mat = (m.material as THREE.MeshStandardMaterial).clone();
        mat.roughness = 0.65;
        mat.envMapIntensity = 0.65;
        m.material = mat;
      }
    });
    this.podiumHand.add(handModel);

    // Tailored matte cotton inner cuff + dark brown/charcoal woven cloak sleeve extending back from wrist
    const cuffCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.005, -0.012, -0.012),
      new THREE.Vector3(0.008, -0.009, -0.055),
    ]);
    const cuffMat = new THREE.MeshStandardMaterial({ color: '#dfd8ca', roughness: 0.96 });
    const cuff = new THREE.Mesh(new THREE.TubeGeometry(cuffCurve, 6, 0.043, 16, false), cuffMat);
    cuff.scale.set(1.08, 0.84, 1);

    const sleeveCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.006, -0.01, -0.028),
      new THREE.Vector3(0.02, 0.015, -0.15),
      new THREE.Vector3(0.045, 0.055, -0.32),
    ]);
    const cloakMat = new THREE.MeshPhysicalMaterial({
      color: '#382b22',
      roughness: 0.9,
      sheen: 0.55,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color('#6e5849'),
      normalMap: this.assets.fabric,
      normalScale: new THREE.Vector2(0.35, 0.35),
      side: THREE.DoubleSide,
    });
    const sleeve = new THREE.Mesh(new THREE.TubeGeometry(sleeveCurve, 14, 0.056, 18, false), cloakMat);
    sleeve.scale.set(1.06, 0.92, 1);
    this.podiumHand.add(cuff, sleeve);
    this.podiumHand.position.set(0.24, 2.01, -30.16);
    this.podiumHand.rotation.set(0.22, -0.18, 0);
    this.podiumHand.traverse((o) => (o.castShadow = true));
    city.add(this.podiumHand);
  }

  /** Removes an actor from per-frame LOD management (used for baked crowd templates). */
  unregister(a: Actor) {
    this.allActors = this.allActors.filter((x) => x !== a);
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
    const rate = 1;
    this.pose(a, moving ? 'Walk' : 'Idle', (t + a.phase) * rate, moving ? 0 : Math.sin(t * 0.7 + a.phase) * 0.4);
    this.holdFlag(a, t);
  }

  /** Where the middle of the walking group is, `sec` seconds after setting off (camera follow point). */
  journeyPoint(sec: number, out: THREE.Vector3) {
    const rt = this.routes.get(this.heroCity)!;
    const u = (s: number) => THREE.MathUtils.clamp((s * rt.speed) / rt.len, 0, 1);
    out.set(0, 0, 0);
    for (let i = -3; i <= 3; i++) out.addScaledVector(rt.curve.getPointAt(u(sec - 2.4 + i * 0.5)), 1 / 7);
    return out;
  }

  // ---------- per-frame choreography across all 15 scenes ------------------
  update(t: number, sceneIdx: number, local: number, progress: number, walk: number, camera: THREE.PerspectiveCamera) {
    const cam = camera.position;
    this.dt = t - this.lastT;
    this.lastT = t;
    this.clockT = t;
    this.camPos.copy(cam);
    this.lodK = Math.tan((camera.fov * Math.PI) / 360) / 0.384;
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.sleepy = sceneIdx === 4 ? THREE.MathUtils.smoothstep(progress, 0.5, 0.75) : 0;
    const look = (a: Actor, k = 0.38) => Math.sin(t * 0.45 + a.phase) * k;

    // 1. Honored Guest — STRICTLY ANONYMOUS: full body/head is NEVER shown; only the calm hand & sleeve appear at the lectern!
    this.guest.root.visible = false;
    const showArrivalHand = sceneIdx === 10 && progress > 0.74;
    const showSpeechHand = sceneIdx === 11 && progress < 0.32;
    this.podiumHand.visible = showArrivalHand || showSpeechHand;
    if (showArrivalHand) {
      // Hand gently enters & comes to rest calmly on the walnut lectern edge (05:34–05:41)
      const u = THREE.MathUtils.smoothstep(progress, 0.76, 0.9);
      this.podiumHand.position.set(0.18, 2.048 - u * 0.034, -30.2 + u * 0.075);
      this.podiumHand.rotation.set(0.12 + u * 0.1, -0.14, 0);
    } else if (showSpeechHand) {
      // Subtle, dignified resting hand emphasis beside the microphone (06:19–06:27)
      const pulse = Math.max(0, Math.sin(t * 1.35));
      this.podiumHand.position.set(0.18, 2.014 + pulse * 0.018, -30.125);
      this.podiumHand.rotation.set(0.22 - pulse * 0.1, -0.14 + Math.sin(t * 0.7) * 0.03, 0);
    }
    const focus = sceneIdx === 10 || sceneIdx === 11 ? new THREE.Vector3(0, 1.5, -30.5) : null;

    // 2. Protagonist in the City + Mother at Morning Gate (Scene 7)
    const hc = this.heroCity;
    this.mother.root.visible = sceneIdx === 6 && progress < 0.65;
    if (this.mother.root.visible) {
      this.pose(this.mother, 'Wave', t * 0.95, -0.35, 0.05);
    }

    if (sceneIdx === 0) {
      hc.root.visible = true;
      if (hc.backpack) hc.backpack.visible = true;
      if (hc.flag) hc.flag.visible = false;
      const x = -54 + progress * 34;
      // Walk squarely down the clean pedestrian sidewalk (z = 58.35, well clear of the z = 60.7 curb!)
      hc.root.position.set(x, 0, 58.35);
      hc.root.rotation.y = Math.PI / 2;
      this.pose(hc, 'Walk', t, Math.sin(t * 0.8) * 0.35, -0.08);
    } else if (sceneIdx === 6) {
      hc.root.visible = true;
      if (hc.backpack) hc.backpack.visible = true;
      if (hc.flag) hc.flag.visible = false;
      if (progress < 0.62) {
        const u = progress / 0.62;
        hc.root.position.set(-24.2 - u * 46.8, 0, 58.35);
        hc.root.rotation.y = -Math.PI / 2;
      } else {
        const u = (progress - 0.62) / 0.38;
        hc.root.position.set(-71, 0, 58.35 - u * 29.5);
        hc.root.rotation.y = Math.PI;
      }
      this.pose(hc, 'Walk', t, Math.sin(t * 1.2) * 0.22);
    } else if (sceneIdx === 7) {
      hc.root.visible = true;
      if (hc.backpack) hc.backpack.visible = false;
      if (hc.flag) hc.flag.visible = true;
      hc.root.position.set(-81.2, 0, 13.3);
      hc.root.rotation.y = 0;
      this.pose(hc, 'Idle', t * 0.9, Math.sin(t * 0.7) * 0.32, -0.05);
      this.holdFlag(hc, t, 0.2);
    } else if (sceneIdx === 8) {
      hc.root.visible = true;
      if (hc.backpack) hc.backpack.visible = false;
      if (hc.flag) hc.flag.visible = true;
      this.route(hc, walk + 1.3, t, false);
    } else if (sceneIdx === 13) {
      hc.root.visible = true;
      if (hc.backpack) hc.backpack.visible = true;
      if (hc.flag) hc.flag.visible = true;
      if (progress < 0.44) {
        const u = progress / 0.44;
        hc.root.position.set(-34 - u * 16, 0, 36.5 + u * 2.5);
        hc.root.rotation.y = -Math.PI / 2 - 0.15;
        this.pose(hc, 'Walk', t, 0);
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
    this.kids.forEach((a, i) => {
      if (sceneIdx === 6) {
        a.root.visible = i < 6 || (i >= 8 && i < 11);
        if (a.backpack) a.backpack.visible = true;
        if (a.flag) a.flag.visible = false;
        if (a.root.visible) {
          const order = i >= 8 ? i - 3 : i;
          const x = -14 - order * 6.5 - progress * 44;
          a.root.position.set(x, 0, 57.35 + (order % 3) * 0.6);
          a.root.rotation.y = -Math.PI / 2;
          this.pose(a, 'Walk', t, Math.sin(t + i) * 0.2);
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
          const elapsed = sceneIdx === 8 ? walk - (i % 8) * 1.2 : -1;
          this.route(a, elapsed, t, false);
        }
      }
    });

    this.teachers.forEach((a, i) => {
      const show = sceneIdx === 3 || sceneIdx === 7 || sceneIdx === 8 || sceneIdx === 13;
      a.root.visible = show;
      if (show) {
        if (sceneIdx === 13) this.route(a, local + 10 + i * 3, t, true);
        else this.route(a, sceneIdx === 8 ? walk - 10.5 + i * 1.5 : -1, t, false);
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
      // Physically grounded step-and-sweep cycle (00:38):
      //  - 0..4.0s: feet 100% planted on the cobbles (zero sliding!) while torso & arms drive natural broom arcs;
      //  - 4.0..5.8s: takes a genuine Stroll stride forward (driven by `sweep.travel`, boots lifting & planting cleanly!).
      const cycleDur = 5.8;
      const cyc = Math.floor(local / cycleDur);
      const inCyc = local - cyc * cycleDur;
      const stepLen = 0.88;
      const heading = 0.48;
      const stepping = inCyc >= 4.0;
      const stepU = stepping ? THREE.MathUtils.smoothstep(inCyc, 4.0, cycleDur) : 0;
      const distAlong = (cyc + stepU) * stepLen;

      sweep.root.position.set(
        -21.0 + Math.sin(heading) * distAlong,
        0,
        24.0 + Math.cos(heading) * distAlong,
      );
      sweep.root.rotation.y = heading;

      if (stepping) {
        // Real stride-locked footstep animation while advancing to the next patch
        const moved = Math.hypot(sweep.root.position.x - sweep.last.x, sweep.root.position.z - sweep.last.z);
        sweep.last.copy(sweep.root.position);
        if (moved < 1.2) sweep.travel += moved;
        if (this.seen(sweep)) {
          this.poseTake(sweep, 'Stroll', t);
          this.living(sweep, 'Walk', 0.05, 0.18);
          turn(sweep, sweep.bones.Torso, 'x', 0.08);
          arm(sweep, 'L', [0.05, -0.54, 0.64], [-0.22, -0.06, 0.88]);
          arm(sweep, 'R', [-0.14, -0.76, 0.5], [0.16, -0.3, 0.86]);
          const hL = handLocal(sweep, 'L', _a.clone());
          const tip = new THREE.Vector3(0.06, 0.075, 0.76); // bristles lifted 7.5cm off the stone while stepping!
          this.broom.position.copy(tip);
          _d.copy(hL).sub(tip).normalize();
          this.broom.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _d);
        } else sweep.fresh = 0;
      } else {
        // Planted sweeping stance: feet never slide; torso twists rhythmically to push & return the broom
        const strokePhase = (inCyc / 4.0) * Math.PI * 4; // two natural strokes per stop
        const sw = Math.sin(strokePhase);
        const lift = Math.max(0, -Math.cos(strokePhase)) * 0.035; // slight lift on backswing
        this.pose(sweep, 'Idle', t * 0.7, sw * 0.12, 0.24);
        if (sweep.body.visible) {
          turn(sweep, sweep.bones.Torso, 'x', 0.17);
          turn(sweep, sweep.bones.Torso, 'y', sw * 0.22);
          turn(sweep, sweep.bones.Chest, 'y', sw * 0.12);
          arm(sweep, 'L', [0.04 + sw * 0.08, -0.54, 0.64], [-0.24 + sw * 0.14, -0.06, 0.88]);
          arm(sweep, 'R', [-0.14 + sw * 0.2, -0.76, 0.5], [0.18 + sw * 0.3, -0.32, 0.86]);
          const hL = handLocal(sweep, 'L', _a.clone());
          const tip = new THREE.Vector3(sw * 0.38, 0.01 + lift, 0.86 - Math.abs(sw) * 0.05);
          this.broom.position.copy(tip);
          _d.copy(hL).sub(tip).normalize();
          this.broom.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _d);
        }
      }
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
      this.pose(wk.a, 'Walk', t, 0);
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

    // 6. Classroom (01:20 & Scene 11 teacher shot): natural, varied motion-captured seated students!
    if (this.heroClass.root.parent!.visible) {
      this.pupils.forEach((a, i) => {
        a.last.copy(a.root.position);
        if (!this.seen(a)) {
          a.fresh = 0;
          return;
        }
        const take = (a.root.userData.sitTake as string) || (a.female ? 'SitF' : 'Sit');
        const rate = (a.root.userData.sitRate as number) || 0.85;
        this.poseTake(a, take, t * rate + a.phase * 2.7);
        // Varied natural attention: watching teacher, glancing at textbook, or smiling toward classmate
        const yawTarget = i % 4 === 0
          ? -0.22 + Math.sin(t * 0.45 + i) * 0.12
          : i % 4 === 1
            ? Math.sin(t * 0.55 + a.phase) * 0.28
            : i % 4 === 2
              ? 0.25 * Math.sin(t * 0.38 + i * 2)
              : -0.15;
        const pitchTarget = i % 3 === 1 ? 0.18 : -0.05 + Math.sin(t * 0.5 + i) * 0.05;
        this.living(a, 'Sitting', yawTarget, pitchTarget);
      });

      const hc = this.heroClass;
      hc.last.copy(hc.root.position);
      if (this.seen(hc)) {
        this.poseTake(hc, 'Sit2', t * 0.82 + 1.4);
        const clockGlance = THREE.MathUtils.smoothstep(progress, 0.48, 0.62) * -0.42;
        this.living(hc, 'Sitting', Math.sin(t * 0.55) * 0.2 + clockGlance, -0.06 + (clockGlance < -0.1 ? -0.12 : 0.08));
      } else hc.fresh = 0;

      this.pose(this.teacher, 'Present', t * 0.85, Math.sin(t * 0.45) * 0.3, 0.04);
    }

    // 7. Protagonist at Home in indoor clothes (02:00 night, 02:40 wake, 06:36 reading, Finale)
    if (this.heroHome.root.parent!.visible) {
      const c = this.heroHome;
      c.root.rotation.set(0, 0, 0);
      c.seat = 0;
      if (sceneIdx === 4) {
        // Sleeping comfortably on his back on the y=0.58m mattress, head cradled in the pillow (z=-2.44),
        // chest tucked cleanly right under the folded white sheet cuff of the quilt!
        c.root.position.set(4.6, 0.632, -1.16);
        c.root.rotation.set(-Math.PI / 2, 0, 0);
        const asleep = THREE.MathUtils.smoothstep(progress, 0.5, 0.78);
        this.pose(c, 'Idle', t * 0.25, 0.28 * (1 - asleep), 0.08 * asleep);
        if (c.body.visible) {
          // Relax arms flat along the mattress beside his ribs so they rest smoothly beneath the quilt
          arm(c, 'R', [-0.08, -0.99, 0.02], [0.06, -0.99, 0.06]);
          arm(c, 'L', [0.08, -0.99, 0.02], [-0.06, -0.99, 0.06]);
        }
      } else if (sceneIdx === 5) {
        if (progress < 0.7) {
          c.root.position.set(0.62, 0, -4.05);
          c.root.rotation.y = Math.PI - 0.16;
          this.pose(c, 'Idle', t * 0.72, Math.sin(t * 0.45) * 0.26, -0.16);
        } else {
          c.root.position.set(-0.35, 0, -10.65);
          c.root.rotation.y = Math.PI + 0.45;
          this.pose(c, 'Idle', t * 0.68, Math.sin(t * 0.5) * 0.32, -0.26);
        }
      } else {
        // Seated squarely on the study chair (-0.55, 0, -3.14) facing -Z (directly facing the open book at -3.48 & the sunlit window!)
        c.root.position.set(-0.55, 0, -3.14);
        c.root.rotation.y = Math.PI;
        const lookUp = sceneIdx === 12
          ? THREE.MathUtils.smoothstep(progress, 0.7, 0.85)
          : THREE.MathUtils.smoothstep(progress, 0.54, 0.68);
        c.last.copy(c.root.position);
        if (this.seen(c)) {
          this.poseTake(c, 'Sit', t * 0.65);
          const readScan = (1 - lookUp) * Math.sin(t * 0.95) * 0.06;
          const gazeYaw = readScan - lookUp * 0.24;
          const gazePitch = 0.36 * (1 - lookUp) - 0.22 * lookUp;
          this.living(c, 'Sitting', gazeYaw, gazePitch);
          turn(c, c.bones.Torso, 'x', 0.1 * (1 - lookUp * 0.6));
          // Forearms & hands resting naturally on the desk along the outer margins of the open textbook
          arm(c, 'R', [-0.28, -0.68, 0.66], [0.14, -0.05, 0.98]);
          arm(c, 'L', [0.28, -0.68, 0.66], [-0.14, -0.05, 0.98]);
        } else c.fresh = 0;
      }
    }

    this.crowd.update(t, sceneIdx, progress, focus, camera, this.frustum);
    this.flock.update(t);
  }
}

// ---------------------------------------------------------------------------
// The Great Crowd. Every figure is skinned on the GPU from a pose atlas, so
// each person plays a different motion-captured take at a different phase and
// speed, with individual clothes, height and build. Three mesh LODs, per-person
// frustum culling and soft contact shadows keep it at a few dozen draw calls.
// ---------------------------------------------------------------------------
interface CrowdPerson {
  x: number; z: number; own: number; delay: number; h: number; w: number; phase: number; speed: number;
  clip: number; flag: boolean; top: THREE.Color; bottom: THREE.Color; scarf: THREE.Color; skin: THREE.Color; rank: number;
}

interface CrowdTier {
  meshes: THREE.InstancedMesh[];
  flags?: THREE.InstancedMesh;
  matrix: THREE.InstancedBufferAttribute;
  attrs: Record<'aAnim' | 'aSeed' | 'aTop' | 'aBottom' | 'aScarf' | 'aSkin', THREE.InstancedBufferAttribute>;
}

class Crowd {
  private variants: { tiers: CrowdTier[]; people: CrowdPerson[]; u: CrowdUniforms; atlas: PoseAtlas; idles: string[]; claps: boolean }[] = [];
  private blobs: THREE.InstancedMesh;
  private d = new THREE.Object3D();
  private tick = 0;
  private lastScene = -1;
  private lastCam = new THREE.Vector3(1e6, 0, 0);
  private lastDir = new THREE.Vector3();
  private lastFill = -1;
  private near: number;
  private mid: number;

  constructor(people: People, assets: Assets, flagMat: THREE.MeshStandardMaterial, q: QualityPreset, parent: THREE.Object3D) {
    const r = rng(4242);
    this.near = q.id === 'high' ? 13 : q.id === 'medium' ? 9 : 5;
    this.mid = q.id === 'high' ? 44 : q.id === 'medium' ? 30 : 18;
    const holder = new THREE.Group();
    const specs: { name: HumanName; weight: number; range: [number, number]; flag: number; kind: 'man' | 'elder' | 'woman' | 'chador' | 'boy' | 'girl' }[] = [
      { name: 'ManJacket', weight: 12, range: [1.69, 1.84], flag: 0.25, kind: 'man' },
      { name: 'WomanModest', weight: 17, range: [1.56, 1.7], flag: 0.25, kind: 'woman' },
      { name: 'ManShirt', weight: 11, range: [1.68, 1.84], flag: 0.25, kind: 'man' },
      { name: 'WomanChador', weight: 12, range: [1.55, 1.68], flag: 0.12, kind: 'chador' },
      { name: 'ManSweater', weight: 9, range: [1.68, 1.82], flag: 0.2, kind: 'man' },
      { name: 'ManElder', weight: 8, range: [1.62, 1.74], flag: 0.1, kind: 'elder' },
      { name: 'ManMiddle', weight: 8, range: [1.66, 1.78], flag: 0.2, kind: 'man' },
      { name: 'ManWhite', weight: 7, range: [1.68, 1.82], flag: 0.25, kind: 'man' },
      { name: 'Boy', weight: 8, range: [1.22, 1.42], flag: 0.7, kind: 'boy' },
      { name: 'Girl', weight: 8, range: [1.2, 1.4], flag: 0.7, kind: 'girl' },
    ];
    const total = specs.reduce((s, x) => s + x.weight, 0);
    const spots = this.spots(q.farCrowd, r);
    const lots: [number, number, number][][] = specs.map(() => []);
    spots.forEach(([x, z], i) => {
      let k = r() * total;
      let v = 0;
      while ((k -= specs[v].weight) > 0 && v < specs.length - 1) v++;
      lots[v].push([x, z, i / spots.length]);
    });

    specs.forEach((sp, v) => {
      const model = assets.humans[sp.name];
      const actor = people.spawnHuman(sp.name, 1, {}, holder, true);
      const f = model.female;
      const idles = f ? ['IdleF', 'WaitF', 'ListenF', 'LookF'] : ['Idle', 'Wait', 'Listen', 'Look'];
      const dur = (n: string) => model.clips.get(n)!.duration;
      const flagTake = f ? 'IdleF2' : 'Idle2';
      const clapTake = f ? 'ClapF' : 'Clap';
      const withFlag = (time: number) => {
        people.poseTake(actor, flagTake, time);
        const D = dur(flagTake);
        const s = Math.sin((time / D) * Math.PI * 2 * 5) * 0.1 + Math.sin((time / D) * Math.PI * 2 * 2) * 0.05;
        arm(actor, 'R', [-0.42, -0.5, 0.52], [-0.02 + s, 0.95, 0.24]);
        grip(actor);
      };
      const atlas = new PoseAtlas(actor.parts[0].mesh.skeleton, actor.root, [
        ...idles.map((n) => ({ name: n, dur: dur(n), pose: (t: number) => people.poseTake(actor, n, t) })),
        { name: 'flag', dur: dur(flagTake), pose: withFlag },
        { name: 'clap', dur: dur(clapTake), pose: (t: number) => people.poseTake(actor, clapTake, t) },
      ]);
      const u: CrowdUniforms = { uPose: { value: atlas.texture }, uTime: { value: 0 }, uAlt: { value: 0 } };

      // little flag, expressed in the bind space of the right hand
      withFlag(0);
      const skel = actor.parts[0].mesh.skeleton;
      const hand = skel.bones.findIndex((b) => b.name === 'Bip01_R_Hand');
      const toBind = new THREE.Matrix4().multiplyMatrices(skel.bones[hand].matrixWorld, skel.boneInverses[hand]).invert();
      const h = knuckle(actor, new THREE.Vector3());
      const stick = new THREE.CylinderGeometry(0.005, 0.005, 0.44, 5).translate(h.x, h.y + 0.15, h.z);
      const cloth = new THREE.PlaneGeometry(0.27, 0.165, 6, 2).translate(h.x + 0.135, h.y + 0.285, h.z);
      const su = stick.attributes.uv;
      for (let i = 0; i < su.count; i++) su.setXY(i, -1, 0.5); // rendered as clean silver pole by crowdProp shader
      const flagGeo = mergeGeometries([stick, cloth])!;
      flagGeo.applyMatrix4(toBind);
      const n = flagGeo.attributes.position.count;
      const si = new Float32Array(n * 4);
      const sw = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        si[i * 4] = hand;
        sw[i * 4] = 1;
      }
      flagGeo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
      flagGeo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
      const waveUnit = new THREE.Vector3().setFromMatrixColumn(toBind, 0).length() * 0.014;
      const flagM = crowdProp(flagMat, u, waveUnit);

      const c = (hex: string) => {
        const k = new THREE.Color(hex);
        const l = k.r * 0.2126 + k.g * 0.7152 + k.b * 0.0722;
        return k.lerp(new THREE.Color(l, l, l), 0.28); // dyed cloth, not paint
      };
      const jitter = (k: THREE.Color) => k.offsetHSL((r() - 0.5) * 0.04, (r() - 0.5) * 0.08, (r() - 0.5) * 0.06);
      const list: CrowdPerson[] = lots[v].map(([x, z, rank]) => {
        const top = sp.kind === 'boy' ? pick(r, ['#35495e', '#3d5063', '#566b7e', '#4a5a6d'])
          : sp.kind === 'girl' ? pick(r, ['#33455a', '#3e5d66', '#5c5268', '#75505c'])
          : sp.kind === 'woman' ? pick(r, [...MANTEAU_COLORS, '#a0694a', '#7d6f93', '#a8434f', '#41808f', '#b98a5e', '#5d8a72'])
          : sp.kind === 'elder' ? pick(r, ['#594c3f', '#4a4e54', '#3d4652', '#6b6154'])
          : pick(r, [...MEN_JACKETS, ...MEN_SHIRTS, '#8aa4bd', '#a78f74', '#a34a3f', '#5f8a68', '#c98f4a', '#4f86a8', '#d6b98a']);
        const tone = 0.86 + r() * 0.2;
        return {
          x, z, rank,
          own: Math.atan2(-x, -31 - z) + (r() - 0.5) * 3.6,
          delay: r() * 0.16,
          h: sp.range[0] + r() * (sp.range[1] - sp.range[0]),
          w: 0.94 + r() * 0.16,
          phase: r() * 60,
          speed: 0.82 + r() * 0.36,
          clip: Math.floor(r() * idles.length),
          flag: r() < sp.flag,
          top: jitter(c(top)),
          bottom: jitter(c(pick(r, [...PANTS_DARK, '#5b5548', '#3f5674']))),
          scarf: jitter(c(sp.kind === 'girl' ? pick(r, ['#f2f0ea', '#e7e2ea', '#33475f', '#c9d6de']) : pick(r, [...SCARF_COLORS, '#b9826f', '#8d9fb3']))),
          skin: new THREE.Color(tone, tone * (0.96 + r() * 0.05), tone * (0.92 + r() * 0.08)),
        };
      }).sort((a, b) => Number(b.flag) - Number(a.flag));

      const depth = crowdDepth(u);
      const tiers = [0, 1, 2].map((lod): CrowdTier => {
        const cap = Math.max(1, list.length);
        const inst = (k: number) => {
          const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * k), k);
          a.setUsage(THREE.DynamicDrawUsage);
          return a;
        };
        const attrs = { aAnim: inst(4), aSeed: inst(3), aTop: inst(3), aBottom: inst(3), aScarf: inst(3), aSkin: inst(3) };
        const matrix = inst(16);
        const make = (src: THREE.BufferGeometry, mat: THREE.Material, shadow: boolean) => {
          const g = new THREE.BufferGeometry();
          for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) g.setAttribute(k, src.attributes[k]);
          g.setIndex(src.index);
          for (const [k, a] of Object.entries(attrs)) g.setAttribute(k, a);
          const m = new THREE.InstancedMesh(g, mat, 1);
          m.instanceMatrix = matrix;
          m.count = 0;
          m.frustumCulled = false;
          m.receiveShadow = lod < 2;
          m.castShadow = shadow;
          m.customDepthMaterial = depth;
          parent.add(m);
          return m;
        };
        const shadow = lod === 0 ? q.id !== 'low' : lod === 1 && q.id === 'high';
        const meshes = [...model.parts.values()].filter((p) => p.kind !== 'opacity').map((p) => make(p.lods[lod], crowdMaterial(p, u, lod === 2), shadow));
        return { meshes, flags: make(flagGeo, flagM, shadow), matrix, attrs };
      });
      this.variants.push({ tiers, people: list, u, atlas, idles, claps: sp.kind !== 'elder' });
      holder.remove(actor.root);
      people.unregister(actor);
    });

    // soft contact shadows
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const cx = cv.getContext('2d')!;
    const gr = cx.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(0,0,0,0.62)');
    gr.addColorStop(0.45, 'rgba(0,0,0,0.3)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    cx.fillStyle = gr;
    cx.fillRect(0, 0, 64, 64);
    this.blobs = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      spots.length,
    );
    this.blobs.frustumCulled = false;
    this.blobs.count = 0;
    this.blobs.renderOrder = 1;
    parent.add(this.blobs);
  }

  private spots(n: number, r: () => number) {
    const all: [number, number][] = [];
    for (let z = -26; z < 46; z += 1.06)
      for (let x = -43; x <= 43; x += 1.06) {
        const px = x + (r() - 0.5) * 0.62;
        const pz = z + (r() - 0.5) * 0.62;
        if (px > -8.6 && px < 6.6 && pz > -4.6 && pz < 2.7) continue;
        if (px > -3.2 && px < 3.2 && pz < -7.5) continue; // aisle kept clear in front of the stage
        all.push([px, pz]);
      }
    const keyed = all.map((p) => ({ p, k: r() * 0.7 + (p[1] + 27) / 80 + Math.max(0, Math.abs(p[0]) - 24) * 0.012 })).sort((a, b) => a.k - b.k).map((o) => o.p);
    return keyed.slice(0, n);
  }

  update(t: number, sceneIdx: number, progress: number, focus: THREE.Vector3 | null, camera: THREE.PerspectiveCamera, frustum: THREE.Frustum) {
    const fillByScene = [
      0.04, 0.06, 0.1, 0, 0, 0, 0.08, 0.14, 0.32 + progress * 0.36, 1, 1, 1, 0, 0.24 * (1 - progress * 0.6), 0,
    ];
    const fill = fillByScene[sceneIdx] ?? 0;
    const alt = sceneIdx === 10 ? THREE.MathUtils.clamp((progress - 0.7) / 0.1, 0, 1) * 1.6 : 0;
    for (const v of this.variants) {
      v.u.uTime.value = t;
      v.u.uAlt.value = v.claps ? alt : 0;
    }
    // LOD assignment is refreshed a few times per second, or at once on cuts and while people turn
    const cam = camera.position;
    const dir = camera.getWorldDirection(_d);
    const turning = sceneIdx === 10 && progress > 0.38 && progress < 0.8;
    const cut = cam.distanceTo(this.lastCam) > 1.6 || dir.dot(this.lastDir) < 0.995 || sceneIdx !== this.lastScene;
    if (!turning && !cut && this.tick++ % 8 !== 0 && Math.abs(fill - this.lastFill) < 0.004) return;
    this.lastCam.copy(cam);
    this.lastDir.copy(dir);
    this.lastScene = sceneIdx;
    this.lastFill = fill;
    const zoom = Math.tan((camera.fov * Math.PI) / 360) / 0.384;
    let blob = 0;

    for (const v of this.variants) {
      const n = [0, 0, 0];
      const nf = [0, 0, 0];
      if (fill > 0) for (const p of v.people) {
        if (p.rank >= fill) continue;
        const dist = Math.hypot(p.x - cam.x, cam.y, p.z - cam.z) * zoom;
        if (dist > 260) continue;
        _sphere.center.set(p.x, 0.8, p.z);
        _sphere.radius = 3.2;
        if (!frustum.intersectsSphere(_sphere)) continue;
        const lod = dist < this.near ? 0 : dist < this.mid ? 1 : 2;
        const tier = v.tiers[lod];
        const i = n[lod]++;
        if (p.flag) nf[lod] = i + 1;
        let yaw = p.own;
        if (focus) {
          const target = Math.atan2(focus.x - p.x, focus.z - p.z) + (p.delay - 0.08) * 1.6;
          const k = sceneIdx === 10 ? THREE.MathUtils.smoothstep(progress, 0.4 + p.delay, 0.6 + p.delay) : 1;
          yaw += Math.atan2(Math.sin(target - yaw), Math.cos(target - yaw)) * k;
        }
        this.d.position.set(p.x, 0, p.z);
        this.d.rotation.set(0, yaw, 0);
        this.d.scale.set(p.h * p.w, p.h, p.h * p.w);
        this.d.updateMatrix();
        this.d.matrix.toArray(tier.matrix.array, i * 16);
        const idle = v.atlas.clips.get(p.flag ? 'flag' : v.idles[p.clip])!;
        const clap = p.flag ? idle : v.atlas.clips.get('clap')!;
        tier.attrs.aAnim.setXYZW(i, idle.start, idle.frames, clap.start, clap.frames);
        tier.attrs.aSeed.setXYZ(i, p.phase, p.speed, p.delay * 4);
        tier.attrs.aTop.setXYZ(i, p.top.r, p.top.g, p.top.b);
        tier.attrs.aBottom.setXYZ(i, p.bottom.r, p.bottom.g, p.bottom.b);
        tier.attrs.aScarf.setXYZ(i, p.scarf.r, p.scarf.g, p.scarf.b);
        tier.attrs.aSkin.setXYZ(i, p.skin.r, p.skin.g, p.skin.b);
        if (dist < 120) {
          this.d.position.y = 0.03;
          this.d.scale.setScalar(p.h / 1.7);
          this.d.updateMatrix();
          this.blobs.setMatrixAt(blob++, this.d.matrix);
        }
      }
      v.tiers.forEach((tier, lod) => {
        for (const m of tier.meshes) {
          m.count = n[lod];
          m.visible = n[lod] > 0;
        }
        tier.flags!.count = nf[lod];
        tier.flags!.visible = nf[lod] > 0;
        if (!n[lod]) return;
        for (const a of [tier.matrix, ...Object.values(tier.attrs)]) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, n[lod] * a.itemSize);
          a.needsUpdate = true;
        }
      });
    }
    this.blobs.count = blob;
    this.blobs.visible = blob > 0;
    this.blobs.instanceMatrix.needsUpdate = true;
  }
}
