import * as THREE from 'three';
import { humanClip, models, tex } from './assets';
import { BodyMotion, Ground, STANDING, Skirt, solveLimb, turnWorld, worldPos, worldQuat } from './motion';
import { clothTexture } from './textures';
import { Bow, makeBow, makeQuiver, makeShield, makeSpear, makeStaff, mats } from './weapons';

export type Headgear = 'none' | 'headband' | 'iranHelm' | 'turanHelm' | 'crown' | 'turban' | 'cap' | 'veil';
export interface ActorSpec {
  female?: boolean;
  outfit: 'ranger' | 'peasant';
  /** ranger: replaces the green cloth; peasant: tints the whole garment */
  cloth: string;
  leather?: string;
  hair?: 'hair_long' | 'hair_parted' | 'hair_buns' | 'hair_buzzed' | null;
  beard?: boolean;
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
}

/** clips that are a single movement; everything else loops */
const ONCE = new Set(['kneel', 'bowPull', 'bowRelease', 'climbUp', 'layUp']);
export type Mood = 'calm' | 'worry' | 'resolve' | 'closed';

const V = THREE.Vector3;
const Q = THREE.Quaternion;

/* ----------------------------------------------------------------------------------------------- recolouring */
const hexHsl = (h: string) => {
  const o = { h: 0, s: 0, l: 0 };
  new THREE.Color(h).getHSL(o, THREE.SRGBColorSpace);
  return new THREE.Vector3(o.h, o.s, o.l);
};
/**
 * Recolours the garment in the shader. Every character shares the same texture, so a crowd in
 * twenty colours costs no extra texture memory, and painted folds and stitching survive.
 */
function dye(p: THREE.MeshPhysicalMaterial, cloth: string, leather: string | undefined, mode: 'ranger' | 'peasant'): void {
  const uniforms = { uCloth: { value: hexHsl(cloth) }, uLeather: { value: hexHsl(leather ?? '#7a4a26') } };
  p.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uCloth, uLeather;
        vec3 toHsl(vec3 c){ float mx=max(c.r,max(c.g,c.b)), mn=min(c.r,min(c.g,c.b)), l=(mx+mn)*0.5, d=mx-mn; if(d<1e-4) return vec3(0.0,0.0,l);
          float s=l>0.5?d/(2.0-mx-mn):d/(mx+mn); float h=mx==c.r?(c.g-c.b)/d+(c.g<c.b?6.0:0.0):mx==c.g?(c.b-c.r)/d+2.0:(c.r-c.g)/d+4.0; return vec3(h/6.0,s,l); }
        vec3 fromHsl(vec3 c){ vec3 k=clamp(abs(mod(c.x*6.0+vec3(0.0,4.0,2.0),6.0)-3.0)-1.0,0.0,1.0); return c.z+c.y*(k-0.5)*(1.0-abs(2.0*c.z-1.0)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec3 c = toHsl(pow(max(diffuseColor.rgb, 0.0), vec3(1.0/2.2)));
          ${mode === 'ranger'
            ? `float g = smoothstep(0.17,0.2,c.x)*(1.0-smoothstep(0.47,0.5,c.x))*smoothstep(0.1,0.2,c.y);
               float b = (1.0-g)*smoothstep(0.01,0.03,c.x)*(1.0-smoothstep(0.11,0.13,c.x))*smoothstep(0.14,0.24,c.y);
               vec3 a = vec3(uCloth.x, mix(c.y,uCloth.y,0.65), clamp(c.z*clamp(uCloth.z/0.24,0.7,1.7),0.0,0.92));
               vec3 e = vec3(uLeather.x, mix(c.y,uLeather.y,0.5), clamp(c.z*clamp(uLeather.z/0.27,0.6,1.5),0.0,0.9));
               vec3 r = mix(mix(fromHsl(c), fromHsl(e), b), fromHsl(a), g);`
            : `float w = smoothstep(0.03,0.2,c.z);
               vec3 a = vec3(uCloth.x, mix(c.y,uCloth.y,0.7), clamp(uCloth.z*(0.35+c.z*1.9),0.0,0.92));
               vec3 r = mix(fromHsl(c), fromHsl(a), 0.8*w);`}
          diffuseColor.rgb = pow(max(r, 0.0), vec3(2.2));
        }`);
  };
  p.customProgramCacheKey = () => 'dye-' + mode;
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
function variant(m: THREE.MeshStandardMaterial, key: string, fn: (c: THREE.MeshStandardMaterial) => void): THREE.MeshStandardMaterial {
  const k = m.uuid + key;
  let c = matCache.get(k);
  if (!c) {
    c = m.clone();
    fn(c);
    matCache.set(k, c);
  }
  return c;
}

/** Convert a standard material to a physical one, keeping every map. */
function toPhysical(m: THREE.MeshStandardMaterial, opts: Partial<THREE.MeshPhysicalMaterialParameters> = {}): THREE.MeshPhysicalMaterial {
  const p = new THREE.MeshPhysicalMaterial();
  p.map = m.map;
  p.normalMap = m.normalMap;
  p.normalScale.copy(m.normalScale);
  p.roughnessMap = m.roughnessMap;
  p.metalnessMap = m.metalnessMap;
  p.aoMap = m.aoMap;
  p.emissive.copy(m.emissive);
  p.emissiveMap = m.emissiveMap;
  p.color.copy(m.color);
  p.roughness = m.roughness;
  p.metalness = m.metalness;
  p.side = m.side;
  p.transparent = m.transparent;
  p.opacity = m.opacity;
  p.alphaTest = m.alphaTest;
  p.envMapIntensity = m.envMapIntensity;
  Object.assign(p, opts);
  return p;
}

const physicalCache = new Map<string, THREE.MeshPhysicalMaterial>();
function physicalVariant(m: THREE.MeshStandardMaterial, key: string, fn: (c: THREE.MeshPhysicalMaterial) => void): THREE.MeshPhysicalMaterial {
  const k = m.uuid + key;
  let c = physicalCache.get(k);
  if (!c) {
    c = toPhysical(m);
    fn(c);
    physicalCache.set(k, c);
  }
  return c;
}

/** Cheap subsurface look: wrap the diffuse term so light bleeds around the terminator. */
function addSkinWrap(p: THREE.MeshPhysicalMaterial, amount: number): void {
  p.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
      `float dotNL = saturate( ( dot( geometryNormal, directLight.direction ) + ${amount.toFixed(2)} ) / ${(1 + amount).toFixed(2)} );`,
    );
  };
  p.customProgramCacheKey = () => 'skin-wrap-' + amount.toFixed(2);
}

/* ----------------------------------------------------------------------------------------------- face morphs */
const morphDone = new WeakSet<THREE.BufferGeometry>();
/** Adds relative morph targets (worry, resolve, blink) computed in model space, converted to geometry space. */
function addFaceMorphs(mesh: THREE.SkinnedMesh, kind: 'brow' | 'skin', eyeY: number, eyeZ: number) {
  const geo = mesh.geometry;
  if (morphDone.has(geo)) return;
  morphDone.add(geo);
  const headIndex = mesh.skeleton.bones.findIndex((b) => b.name === 'Head');
  const D = new THREE.Matrix4().multiplyMatrices(mesh.skeleton.bones[headIndex].matrixWorld, mesh.skeleton.boneInverses[headIndex]).multiply(mesh.bindMatrix);
  const inv = new THREE.Matrix3().setFromMatrix4(D).invert();
  const src = geo.attributes.position;
  const n = src.count;
  const targets = [new Float32Array(n * 3), new Float32Array(n * 3), new Float32Array(n * 3)];
  const p = new V(), d = new V();
  const set = (t: number, i: number, x: number, y: number, z: number) => {
    d.set(x, y, z).applyMatrix3(inv);
    targets[t].set([d.x, d.y, d.z], i * 3);
  };
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(src, i).applyMatrix4(D);
    const ax = Math.abs(p.x);
    if (kind === 'brow') {
      const inner = THREE.MathUtils.clamp(1 - (ax - 0.008) / 0.045, 0, 1);
      set(0, i, 0, inner * 0.011 - (1 - inner) * 0.004, 0);
      set(1, i, 0, -inner * 0.008 + (1 - inner) * 0.002, 0);
      set(2, i, 0, -0.001, 0);
    } else {
      // mouth corners down (worry)
      const mc = Math.hypot(ax - 0.024, p.y - (eyeY - 0.072));
      if (p.z > eyeZ - 0.03 && mc < 0.022) set(0, i, 0, -0.007 * (1 - mc / 0.022), 0);
      // blink: slide the upper lid down over the eye
      const ex = (ax - 0.031) / 0.022, ey = p.y - eyeY;
      if (p.z > eyeZ - 0.02 && Math.abs(ex) < 1 && ey > -0.002 && ey < 0.02) {
        const f = (1 - ex * ex) * THREE.MathUtils.clamp(1 - (ey - 0.008) / 0.012, 0, 1);
        set(2, i, 0, -(ey + 0.004) * f, 0.0035 * f);
      }
    }
  }
  geo.morphTargetsRelative = true;
  geo.morphAttributes.position = targets.map((a) => new THREE.BufferAttribute(a, 3));
}

/* ----------------------------------------------------------------------------------------------- head gear */
function lathe(pts: [number, number][], seg = 28) {
  return new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
}
const mk = (g: THREE.BufferGeometry, m: THREE.Material, y = 0, z = 0) => {
  const o = new THREE.Mesh(g, m);
  o.position.set(0, y, z);
  o.castShadow = true;
  return o;
};

/** Head gear built around origin = centre of skull at brow height. */
function headgear(kind: Headgear, color: string): THREE.Group {
  const g = new THREE.Group();
  const m = mats();
  const cloth = new THREE.MeshStandardMaterial({ color, roughness: 0.92, map: tex.linen, side: THREE.DoubleSide });
  if (kind === 'iranHelm' || kind === 'turanHelm' || kind === 'crown') {
    const metal = kind === 'iranHelm' ? m.bronze : kind === 'crown' ? m.gold : m.iron;
    const h = kind === 'turanHelm' ? 0.19 : 0.15;
    g.add(mk(lathe([[0.112, 0], [0.11, 0.045], [0.092, h * 0.62], [0.058, h * 0.88], [0.012, h], [0.008, h + 0.04], [0, h + 0.045]]), metal, 0.018));
    g.add(mk(new THREE.TorusGeometry(0.113, 0.011, 8, 32).rotateX(Math.PI / 2), m.gold, 0.02));
    const nape = lathe([[0.112, 0.02], [0.125, -0.06], [0.135, -0.13]], 24);
    const napeM = mk(nape, kind === 'turanHelm' ? m.fur : m.iron, 0.0, -0.01);
    nape.dispose();
    napeM.geometry = new THREE.CylinderGeometry(0.112, 0.138, 0.15, 24, 3, true, Math.PI * 0.45, Math.PI * 1.1);
    napeM.position.y = -0.055;
    (napeM.material as THREE.MeshStandardMaterial) = variant(napeM.material as THREE.MeshStandardMaterial, 'ds', (c) => (c.side = THREE.DoubleSide));
    g.add(napeM);
    if (kind === 'turanHelm') {
      g.add(mk(new THREE.TorusGeometry(0.116, 0.025, 8, 24).rotateX(Math.PI / 2), m.fur, 0.012));
      g.add(mk(new THREE.ConeGeometry(0.03, 0.14, 8).rotateX(-0.7), m.black, h + 0.1, -0.04));
    } else {
      g.add(mk(new THREE.SphereGeometry(0.018, 10, 8), m.gold, h + 0.07));
      if (kind === 'crown') {
        for (let i = 0; i < 9; i++) {
          const a = ((i - 4) / 9) * Math.PI * 1.5;
          const s = mk(new THREE.ConeGeometry(0.018, 0.075, 6), m.gold, 0.065);
          s.position.x = Math.sin(a) * 0.112;
          s.position.z = Math.cos(a) * 0.112;
          g.add(s);
        }
        g.add(mk(new THREE.ConeGeometry(0.045, 0.2, 10).rotateX(-0.85), m.red, h + 0.11, -0.06));
      }
    }
  } else if (kind === 'turban') {
    g.add(mk(new THREE.SphereGeometry(0.11, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(1, 0.95, 1.08), cloth, 0.016));
    // many flat, crossing wraps of linen
    for (let i = 0; i < 9; i++) {
      const w = mk(new THREE.TorusGeometry(0.108 - Math.max(0, i - 4) * 0.009, 0.012, 6, 40).rotateX(Math.PI / 2).scale(1, 0.8, 1.08), cloth, 0.02 + i * 0.0105);
      w.rotation.set((i % 2 ? 1 : -1) * (0.09 + (i % 3) * 0.035), 0, (i % 3 - 1) * 0.09);
      g.add(w);
    }
  } else if (kind === 'cap') {
    g.add(mk(lathe([[0.108, 0], [0.11, 0.05], [0.096, 0.11], [0.06, 0.145], [0, 0.15]]), cloth, 0.022));
    g.add(mk(new THREE.TorusGeometry(0.11, 0.01, 8, 28).rotateX(Math.PI / 2), m.leather, 0.03));
  } else if (kind === 'headband') {
    const band = mk(new THREE.CylinderGeometry(0.103, 0.105, 0.032, 32, 1, true), cloth, 0.03);
    band.scale.set(1, 1, 1.12);
    g.add(band);
    for (const s of [-1, 1]) {
      const tail = mk(new THREE.PlaneGeometry(0.028, 0.24).translate(0, -0.12, 0), cloth, 0.03, -0.122);
      tail.rotation.set(0.3, 0, s * 0.18);
      tail.name = 'ribbon';
      g.add(tail);
    }
    g.add(mk(new THREE.OctahedronGeometry(0.016).scale(1, 1.2, 0.5), m.gold, 0.03, 0.12));
  } else if (kind === 'veil') {
    // hood framing the face, falling over shoulders and back
    const geo = new THREE.BufferGeometry();
    const cols = 40, rows = 22;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        // opens around the face, then closes again under the chin like a tied headscarf
        const open = THREE.MathUtils.smoothstep(v, 0.13, 0.3) * 0.25 * (1 - THREE.MathUtils.smoothstep(v, 0.7, 0.86));
        const a = Math.PI * open + u * Math.PI * (2 - open * 2); // measured from +Z
        let y: number, rx: number, rz: number, zc: number;
        if (v < 0.5) {
          const t = v / 0.5;
          y = -0.04 + 0.19 * Math.cos(t * 1.5708);
          const k = Math.sqrt(Math.max(0.001, 1 - (1 - t) * (1 - t)));
          rx = 0.128 * k;
          rz = 0.148 * k;
          zc = -0.012;
        } else {
          const t = (v - 0.5) / 0.5;
          const fold = Math.sin(u * 40) * 0.009 * t;
          // short: only down to the collar, the shawl below is simulated cloth
          y = -0.04 - t * 0.25;
          const neck = Math.sin(THREE.MathUtils.clamp((t - 0.25) / 0.5, 0, 1) * Math.PI);
          rx = 0.128 - neck * 0.018 + Math.pow(t, 3) * 0.075 + fold;
          rz = 0.146 - neck * 0.012 + Math.pow(t, 3) * 0.02 + fold;
          zc = -0.012 - t * 0.02;
        }
        pos.push(Math.sin(a) * rx, y, zc + Math.cos(a) * rz);
        uv.push(u * 4, 1 - v);
      }
    }
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const a = r * (cols + 1) + c;
        idx.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2);
      }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    g.add(mk(geo, new THREE.MeshStandardMaterial({ map: clothTexture(color, '#d3ab5c'), roughness: 0.85, side: THREE.DoubleSide })));
  }
  return g;
}

/* ----------------------------------------------------------------------------------------------- skinned robe */
const robeMats = new Map<string, THREE.MeshStandardMaterial>();
function robeMaterial(color: string): THREE.MeshStandardMaterial {
  let mat = robeMats.get(color);
  if (!mat) {
    mat = new THREE.MeshPhysicalMaterial({
      map: clothTexture(color, '#c99b4a'), roughness: 0.9, side: THREE.DoubleSide, normalMap: tex.linen_n, normalScale: new THREE.Vector2(0.35, 0.35),
      sheen: 0.4, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.4), sheenRoughness: 0.65, envMapIntensity: 0.45,
      // wins against the garment underneath where they nearly touch
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12,
    });
    robeMats.set(color, mat);
  }
  return mat;
}

/* ----------------------------------------------------------------------------------------------- cloth cloak */
class Cloak {
  readonly mesh: THREE.Mesh;
  private cols: number;
  private rows: number;
  private pos: THREE.Vector3[] = [];
  private prev: THREE.Vector3[] = [];
  private links: [number, number, number][] = [];
  private t = -1e9;
  private epoch = -1;
  constructor(private actor: Actor, color: string, private length: number) {
    // short shawls need far fewer points than the hero's cloak
    this.cols = length < 0.9 ? 8 : 11;
    this.rows = length < 0.9 ? 8 : 13;
    const geo = new THREE.PlaneGeometry(1, 1, this.cols - 1, this.rows - 1);
    for (let i = 0; i < this.cols * this.rows; i++) {
      this.pos.push(new V());
      this.prev.push(new V());
    }
    const map = clothTexture(color, '#c99b4a');
    this.mesh = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map, roughness: 0.85, side: THREE.DoubleSide, normalMap: tex.linen_n, normalScale: new THREE.Vector2(0.6, 0.6), sheen: 0.6, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.4), sheenRoughness: 0.6, envMapIntensity: 0.4 }));
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
  }
  private anchor(u: number, L: THREE.Vector3, R: THREE.Vector3, back: THREE.Vector3, out: THREE.Vector3) {
    out.copy(R).lerp(L, u);
    const arc = Math.sin(u * Math.PI);
    out.addScaledVector(back, (0.085 + arc * 0.075) * this.actor.scale);
    out.y += (0.055 - arc * 0.012 + (this.actor.spec.headgear === 'veil' ? arc * 0.05 : 0)) * this.actor.scale;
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
  update(time: number, wind: THREE.Vector3) {
    const a = this.actor;
    const L = a.boneWorld('upperarm_l', new V());
    const R = a.boneWorld('upperarm_r', new V());
    const fwd = a.chestForward(new V()).setY(0);
    const lying = fwd.lengthSq() < 0.2;
    if (lying) fwd.set(0, 1, 0);
    const back = fwd.normalize().clone().negate();
    let dt = time - this.t;
    let steps = Math.min(8, Math.max(1, Math.round(dt * 60)));
    if (!this.links.length) this.buildLinks();
    if (dt === 0) return;
    if (dt < 0 || dt > 1.2 || this.epoch !== BodyMotion.epoch) {
      // (re)initialise hanging straight down, then settle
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
      steps = 40;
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
      for (let it = 0; it < 3; it++) {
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
    const attr = this.mesh.geometry.attributes.position;
    this.pos.forEach((p, i) => attr.setXYZ(i, p.x, p.y, p.z));
    attr.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

/* ----------------------------------------------------------------------------------------------- actor */
export class Actor {
  /** every performer, used by the motion checks in scripts/motion-probe.mjs */
  static readonly all: Actor[] = [];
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
  private spear?: THREE.Object3D;
  private staff?: THREE.Object3D;
  private face: THREE.SkinnedMesh[] = [];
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
    const outfitName = spec.outfit === 'ranger' ? 'outfit_ranger' : female && !spec.child ? 'outfit_peasant_f' : 'outfit_peasant_m'; // girls wear a plain child's shirt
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

    const skeletons = new Map<string, THREE.Skeleton>();
    const attach = (sceneName: string, filter: (n: string) => boolean, style: (m: THREE.MeshStandardMaterial) => THREE.Material) => {
      const src = models[sceneName].scene;
      src.updateMatrixWorld(true);
      src.traverse((o) => {
        const sm = o as THREE.SkinnedMesh;
        if (!sm.isSkinnedMesh) return;
        const name = `${sm.name} ${sm.parent?.name ?? ''}`;
        if (!filter(name)) return;
        const mesh = new THREE.SkinnedMesh(sm.geometry, style(sm.material as THREE.MeshStandardMaterial));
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
        const mn = (sm.material as THREE.Material).name;
        if (/Superhero/i.test(mn)) this.face.push(mesh);
        if (/eyebrow/i.test(name)) this.face.unshift(mesh);
      });
    };

    // The face texture is already painted skin: multiplying it by a dark tint
    // used to wash the features out. Keep it nearly white, add sheen + wrap light.
    const skinStyle = (m: THREE.MeshStandardMaterial) => physicalVariant(m, 'skin:' + skinTint, (c) => {
      c.color.copy(new THREE.Color(skinTint)).lerp(new THREE.Color('#ffffff'), 0.68);
      c.roughness = 0.52;
      c.metalness = 0;
      c.sheen = 0.35;
      c.sheenColor = new THREE.Color('#ffd9b8');
      c.sheenRoughness = 0.55;
      c.envMapIntensity = 0.5;
      if (c.normalMap) c.normalScale.setScalar(0.85);
      addSkinWrap(c, 0.5);
    });
    const headModel = female ? 'head_f' : 'head_m';
    attach(headModel, () => true, (m) => {
      if (/Superhero/i.test(m.name)) return skinStyle(m);
      if (/Hair/i.test(m.name)) return physicalVariant(m, 'hair:' + hairColor, (c) => {
        // the strand texture is light by design: multiply it by the target colour
        c.color.set(hairColor).multiplyScalar(1.25);
        c.roughness = 0.55;
        c.sheen = 0.15;
        c.sheenColor = new THREE.Color(hairColor).lerp(new THREE.Color('#8a5a34'), 0.25);
        c.sheenRoughness = 0.5;
        c.envMapIntensity = 0.6;
      });
      return physicalVariant(m, 'eye', (c) => {
        c.roughness = 0.1;
        c.clearcoat = 0.7;
        c.clearcoatRoughness = 0.15;
        c.envMapIntensity = 1.4;
      });
    });
    attach(
      outfitName,
      (n) => !/Hood/i.test(n) && (spec.pauldron || !/Pauldron/i.test(n)),
      (m) => {
        if (/Regular/i.test(m.name)) return skinStyle(m);
        return physicalVariant(m, `${spec.cloth}${spec.leather}`, (c) => {
          dye(c, spec.cloth, spec.leather, spec.outfit);
          c.sheen = 0.28;
          c.sheenColor = new THREE.Color(spec.cloth).lerp(new THREE.Color('#ffffff'), 0.5);
          c.sheenRoughness = 0.7;
          c.envMapIntensity = 0.4;
          if (!c.metalnessMap) c.metalness = 0.02;
          if (!c.roughnessMap) c.roughness = 0.84;
        });
      },
    );
    const hairStyle = (col: string) => (m: THREE.MeshStandardMaterial) => physicalVariant(m, 'hair:' + col, (c) => {
      // strand texture is light by design: multiply by the target colour
      c.color.set(col).multiplyScalar(1.25);
      c.roughness = 0.5;
      c.sheen = 0.18;
      c.sheenColor = new THREE.Color(col).lerp(new THREE.Color('#8a5a34'), 0.25);
      c.sheenRoughness = 0.45;
      c.envMapIntensity = 0.45;
      c.side = THREE.DoubleSide;
      if (!c.normalMap && c.map) {
        c.bumpMap = c.map;
        c.bumpScale = 0.5;
      }
    });
    const covered = spec.headgear && ['iranHelm', 'turanHelm', 'crown', 'turban', 'cap'].includes(spec.headgear);
    const hair = spec.headgear === 'veil' ? 'hair_parted' : spec.hair === undefined ? (female ? 'hair_buns' : 'hair_parted') : spec.hair;
    if (hair && !(covered && hair !== 'hair_long')) attach(hair, () => true, hairStyle(hairColor));
    if (spec.beard) attach('beard', () => true, hairStyle(hairColor));

    if (spec.robe) {
      this.root.updateMatrixWorld(true);
      const mat = robeMaterial(spec.robeColor ?? spec.cloth);
      const knee = worldPos(this.bones.calf_l).y, ankle = worldPos(this.bones.foot_l).y;
      const [hem, flare] = spec.robe === 'dress' ? [ankle - 0.03, 0.36] : spec.robe === 'long' ? [ankle + 0.1, 0.31] : [knee + 0.06, 0.27];
      this.skirt = new Skirt(this.bones, this.root, mat, hem, flare, spec.scale ?? 1);
      this.extras.push(this.skirt.mesh);
      const sash = new THREE.Mesh(new THREE.TorusGeometry(0.163, 0.02, 10, 40).rotateX(Math.PI / 2).scale(1, 1.5, 0.86), mats().leather);
      const sp = worldPos(this.bones.spine_01);
      sash.position.copy(this.bones.pelvis.worldToLocal(new V(0, sp.y - 0.02, sp.z + 0.004)));
      sash.quaternion.copy(worldQuat(this.bones.pelvis).invert());
      this.bones.pelvis.add(sash);
    }

    // face morphs
    this.root.updateMatrixWorld(true);
    const eyeY = female ? 1.625 : 1.71;
    const eyeBox = this.measureEyes(eyeY);
    for (const f of this.face) {
      const brow = /eyebrow/i.test(f.name) || /Hair/i.test((f.material as THREE.Material).name);
      addFaceMorphs(f, brow ? 'brow' : 'skin', eyeBox.y, eyeBox.z);
      f.updateMorphTargets();
    }

    // sockets are declared in bind-pose model space
    const socket = (bone: string, obj: THREE.Object3D, pos: THREE.Vector3, quat = new Q()) => {
      const b = this.bones[bone];
      const local = new THREE.Matrix4().copy(b.matrixWorld).invert().multiply(new THREE.Matrix4().compose(pos, quat, new V(1, 1, 1)));
      local.decompose(obj.position, obj.quaternion, obj.scale);
      b.add(obj);
    };
    const headPos = this.bones.Head.getWorldPosition(new V());
    const skull = new V(0, eyeBox.y + 0.035, headPos.z + 0.012);
    if (spec.headgear && spec.headgear !== 'none') {
      const hg = headgear(spec.headgear, spec.headColor ?? '#8d231b');
      if (female) hg.scale.setScalar(0.96);
      socket('Head', hg, skull);
      hg.traverse((o) => o.name === 'ribbon' && this.ribbons.push(o));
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
    if (spec.cloak) {
      this.cloak = new Cloak(this, spec.cloak, spec.cloakLength ?? 1.05);
      this.extras.push(this.cloak.mesh);
    }
    if (spec.child) {
      this.bones.Head.scale.setScalar(1.22);
    }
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

  private measureEyes(fallback: number): THREE.Vector3 {
    let box: THREE.Vector3 | null = null;
    this.root.traverse((o) => {
      const sm = o as THREE.SkinnedMesh;
      if (box || !sm.isSkinnedMesh || !/Eyes/i.test((sm.material as THREE.Material).name)) return;
      const b = new THREE.Box3();
      const p = new V();
      for (let i = 0; i < sm.geometry.attributes.position.count; i += 3) {
        p.fromBufferAttribute(sm.geometry.attributes.position, i);
        sm.applyBoneTransform(i, p);
        b.expandByPoint(p);
      }
      const c = b.getCenter(new V());
      box = new V(0, c.y, b.max.z);
    });
    return box ?? new V(0, fallback, 0.1);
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

  /** turn head and neck toward a world point */
  lookAt(target: THREE.Vector3, weight = 1, limit = 1.05): void {
    for (const [name, share] of [['neck_01', 0.45], ['Head', 1]] as const) {
      const bone = this.bones[name];
      const cur = this.headForward(new V());
      const dir = target.clone().sub(this.faceWorld(new V())).normalize();
      const delta = new Q().setFromUnitVectors(cur, dir);
      const angle = 2 * Math.acos(Math.min(1, Math.abs(delta.w)));
      const k = weight * share * Math.min(1, limit / Math.max(angle, 1e-4));
      const partial = new Q().slerp(delta, k);
      const world = partial.multiply(bone.getWorldQuaternion(new Q()));
      bone.quaternion.copy(bone.parent!.getWorldQuaternion(new Q()).invert().multiply(world));
      bone.updateMatrixWorld(true);
    }
  }

  /** Brings a hand to a world target; the elbow hangs down and slightly outward like a real arm. */
  reach(side: 'l' | 'r', target: THREE.Vector3, weight: number): void {
    if (weight <= 0.001) return;
    const upper = this.bones[`upperarm_${side}`], lower = this.bones[`lowerarm_${side}`], hand = this.bones[`hand_${side}`];
    const u0 = upper.quaternion.clone(), l0 = lower.quaternion.clone();
    const palm = worldPos(this.bones[`middle_01_${side}`]).sub(worldPos(hand));
    const out = new V(side === 'l' ? 0.55 : -0.55, -1, -0.35).applyQuaternion(this.root.quaternion);
    solveLimb(upper, lower, hand, target.clone().addScaledVector(palm, -0.8), out);
    const k = THREE.MathUtils.clamp(weight, 0, 1);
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

  expression(mood: Mood, time: number): void {
    const cycle = (time + this.phase * 1.7) % (3.2 + (this.phase % 2));
    const blink = mood === 'closed' ? 1 : cycle < 0.16 ? Math.sin((cycle / 0.16) * Math.PI) : 0;
    for (const f of this.face) {
      const inf = f.morphTargetInfluences;
      if (!inf) continue;
      inf[0] = mood === 'worry' ? 1 : mood === 'closed' ? 0.6 : 0;
      inf[1] = mood === 'resolve' ? 1 : 0;
      inf[2] = blink;
    }
  }

  /** update secondary motion & held items; call after pose() */
  update(time: number, wind: THREE.Vector3, ground?: number): void {
    if (!this.root.visible) return;
    const floor = this.ground ?? (() => ground ?? this.root.position.y);
    if (this.staff) this.reach('r', this.local(-0.27, -0.1 + this.walking * Math.sin(time * 3.4) * 0.02, 0.27), 0.92 * this.standing);
    if (this.spear && this.spearOut) this.reach('r', this.local(-0.3, -0.03, 0.2), 0.94 * this.standing);
    this.motion.finish(time, this.standing, this.walking, floor);
    for (const n of ['l', 'r'] as const) {
      const g = this.grip[n];
      if (g > 0) for (const [b, q] of this.fists[n]) b.quaternion.slerp(q, g);
    }
    this.root.updateMatrixWorld(true);
    const side = new V(1, 0, 0).applyQuaternion(this.root.quaternion);
    if (this.spear) this.spear.visible = this.spearOut && this.standing > 0.5;
    if (this.spear?.visible) {
      const h = this.boneWorld('middle_01_r', new V());
      const x = h.x - side.x * 0.02, z = h.z - side.z * 0.02;
      this.spear.position.set(x, floor(x, z), z);
      const top = h.clone().sub(this.spear.position).normalize();
      this.spear.quaternion.setFromUnitVectors(new V(0, 1, 0), new V(0, 1, 0).lerp(top, 0.25).normalize());
    }
    if (this.staff) this.plantStaff(time, floor);
    this.skirt?.update(time, wind, floor);
    this.cloak?.update(time, wind);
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
