import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

// ---------------------------------------------------------------------------
// Real scanned-proportion humans (Microsoft Rocketbox, MIT): 54-joint biped
// skeleton, motion-captured clips, facial blend shapes. Clothing is recoloured
// in the shader through a per-texel garment mask, so one body gives many
// differently dressed people while folds, seams and skin stay photographic.
// ---------------------------------------------------------------------------

export const HUMANS = [
  'Boy', 'Girl', 'WomanModest', 'WomanChador', 'ManSweater', 'ManElder', 'ManJacket', 'ManShirt', 'ManMiddle', 'ManSuit', 'ManWhite', 'Worker',
] as const;
export type HumanName = (typeof HUMANS)[number];

export interface Look {
  top?: string; // garment on the upper body / manteau
  bottom?: string; // trousers
  scarf?: string;
  skin?: string; // multiplier
  hair?: string; // hair & eyebrows tint on head
  accent?: string; // vest / collar / cuff layer on body
}

interface HumanPart {
  kind: string; // body | head | opacity | helmet
  lods: THREE.BufferGeometry[];
  material: THREE.MeshStandardMaterial;
  mask: THREE.Texture | null;
  mean: [number, number, number];
}

export interface HumanModel {
  name: HumanName;
  scene: THREE.Object3D;
  parts: Map<string, HumanPart>;
  clips: Map<string, THREE.AnimationClip>;
  hip: number; // bind hip height in model units (cm)
  height: number; // standing height in model units
  female: boolean;
}

const ANIM_HIP = 90.5;
/** metres walked per clip cycle, for a 0.905 m hip height */
export const STRIDE: Record<string, { len: number; dur: number }> = {
  Walk: { len: 1.214, dur: 1.2 },
  WalkF: { len: 1.457, dur: 1.2 },
  Stroll: { len: 1.086, dur: 1.5667 },
};

const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
black.needsUpdate = true;

export async function simplifierReady() {
  await MeshoptSimplifier.ready;
}

function lodGeometry(g: THREE.BufferGeometry, ratio: number, error: number) {
  const p = g.attributes.position;
  const pos = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = p.getComponent(i, k);
  const idx = new Uint32Array(g.index!.array);
  const target = Math.max(36, Math.floor((idx.length * ratio) / 3) * 3);
  let [out] = MeshoptSimplifier.simplify(idx, pos, 3, target, error, ['Prune']);
  if (out.length > target * 1.8) [out] = MeshoptSimplifier.simplifySloppy(idx, pos, 3, null, target, 0.2);
  const lod = new THREE.BufferGeometry();
  for (const n of Object.keys(g.attributes)) lod.setAttribute(n, g.attributes[n]);
  lod.setIndex(new THREE.BufferAttribute(new Uint16Array(out), 1));
  return lod;
}

export function prepareHuman(name: HumanName, gltf: GLTF, clips: THREE.AnimationClip[]): HumanModel {
  const parts = new Map<string, HumanPart>();
  let hip = 90;
  const box = new THREE.Box3();
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => {
    if (o.name === 'Bip01') hip = o.position.y;
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    const kind = mat.name;
    const mask = mat.emissiveMap;
    mat.emissiveMap = null;
    if (mask) mask.colorSpace = THREE.NoColorSpace;
    for (const t of [mat.map, mat.normalMap]) if (t) t.anisotropy = 4;
    m.skeleton.update();
    const v = new THREE.Vector3();
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i += 2) box.expandByPoint(m.applyBoneTransform(i, v.fromBufferAttribute(p, i)));
    const rawMean = (mat.userData as { mean?: number[] }).mean ?? [0.2, 0.2, 0.12];
    parts.set(kind, {
      kind,
      lods: [m.geometry, lodGeometry(m.geometry, 0.22, 0.03), lodGeometry(m.geometry, kind === 'head' ? 0.03 : 0.06, 0.12)],
      material: mat,
      mask,
      mean: [rawMean[0] ?? 0.2, rawMean[1] ?? 0.2, rawMean[2] ?? 0.12],
    });
  });
  const k = hip / ANIM_HIP;
  const own = new Map<string, THREE.AnimationClip>();
  for (const c of clips) {
    const tracks = c.tracks.map((t) => {
      if (!t.name.endsWith('.position')) return t;
      const n = t.clone();
      for (let i = 0; i < n.values.length; i++) n.values[i] *= k;
      return n;
    });
    own.set(c.name, new THREE.AnimationClip(c.name, c.duration, tracks));
  }
  return { name, scene: gltf.scene, parts, clips: own, hip, height: box.max.y - Math.min(0, box.min.y), female: name === 'Girl' || name.startsWith('Woman') };
}

// ---------- garment tint ----------------------------------------------------

const TINT_FRAG = /* glsl */ `
#include <map_fragment>
{
  vec3 mk = texture2D( uMask, vMapUv ).rgb;
  float lum = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
  vec3 col = diffuseColor.rgb * TINT_SKIN;
  col = mix( col, TINT_TOP * clamp( mix( 1.0, lum / max( uMean.x, 0.004 ), 0.82 ), 0.12, 2.0 ), mk.r );
  col = mix( col, TINT_BOTTOM * clamp( mix( 1.0, lum / max( uMean.y, 0.004 ), 0.7 ), 0.2, 1.8 ), mk.g );
  #ifdef USE_ACCENT
    col = mix( col, uAccent * clamp( mix( 1.0, lum / max( uMean.z, 0.004 ), 0.72 ), 0.18, 1.9 ), mk.b * uAccentMix );
  #endif
  diffuseColor.rgb = col;
}`;

const EYE_ROUGH = /* glsl */ `
#include <roughnessmap_fragment>
#ifdef HUMAN_HEAD
  if ( vMapUv.x < 0.34 && vMapUv.x > 0.19 && vMapUv.y > 0.83 ) roughnessFactor = 0.12;
#endif`;

/** Dyed cloth, not paint: pull garment colours slightly toward grey. */
const col = (c: string | undefined, d: string) => {
  const k = new THREE.Color(c ?? d);
  const l = k.r * 0.2126 + k.g * 0.7152 + k.b * 0.0722;
  return k.lerp(new THREE.Color(l, l, l), 0.16);
};

function headScarf(part: HumanPart, look: Look) {
  return part.kind === 'head' ? col(look.scarf, '#e8e4da') : col(look.top, '#6a6f78');
}

export function dressMaterial(part: HumanPart, look: Look) {
  const m = part.material.clone();
  if (part.kind === 'opacity') {
    // shawl fringes share the opacity sheet with the lashes: tint only the pale threads
    const tint = { value: col(look.scarf, '#ffffff') };
    m.onBeforeCompile = (s) => {
      s.uniforms.uScarf = tint;
      s.fragmentShader = ('uniform vec3 uScarf;\n' + s.fragmentShader).replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb = mix( diffuseColor.rgb, uScarf * 0.92, smoothstep( 0.25, 0.5, dot( diffuseColor.rgb, vec3( 0.333 ) ) ) );`);
    };
    m.customProgramCacheKey = () => 'human-lashes';
    return m;
  }
  m.normalScale.set(0.85, -0.85);
  m.envMapIntensity = 0.7;
  const accentHex = part.kind === 'head' ? look.hair : part.kind === 'body' ? look.accent : undefined;
  const u = {
    uMask: { value: part.mask ?? black },
    uMean: { value: new THREE.Vector3(...part.mean) },
    uTop: { value: headScarf(part, look) },
    uBottom: { value: col(look.bottom, '#30353d') },
    uSkin: { value: part.kind === 'body' || part.kind === 'head' ? col(look.skin, '#ffffff') : new THREE.Color(1, 1, 1) },
    uAccent: { value: accentHex ? new THREE.Color(accentHex) : new THREE.Color(1, 1, 1) },
    uAccentMix: { value: accentHex ? 1.0 : 0.0 },
  };
  m.defines = { ...m.defines, USE_ACCENT: 1, ...(part.kind === 'head' ? { HUMAN_HEAD: 1 } : {}) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = ('uniform sampler2D uMask; uniform vec3 uMean; uniform vec3 uTop; uniform vec3 uBottom; uniform vec3 uSkin; uniform vec3 uAccent; uniform float uAccentMix;\n#define TINT_TOP uTop\n#define TINT_BOTTOM uBottom\n#define TINT_SKIN uSkin\n' + s.fragmentShader)
      .replace('#include <map_fragment>', TINT_FRAG)
      .replace('#include <roughnessmap_fragment>', EYE_ROUGH);
  };
  m.customProgramCacheKey = () => 'human-' + part.kind;
  return m;
}

// ---------- individual actors -------------------------------------------------

export interface HumanBody {
  body: THREE.Object3D;
  meshes: { mesh: THREE.SkinnedMesh; part: HumanPart }[];
}

export function instantiate(model: HumanModel, look: Look): HumanBody {
  const body = cloneSkinned(model.scene);
  const meshes: HumanBody['meshes'] = [];
  body.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh) return;
    const part = model.parts.get((m.material as THREE.Material).name)!;
    m.material = dressMaterial(part, look);
    m.castShadow = part.kind !== 'opacity';
    m.receiveShadow = true;
    m.frustumCulled = false; // culled per person in People.applyLOD
    meshes.push({ mesh: m, part });
  });
  // body, head and lashes were quantized together: one skeleton (and one bone texture) serves them all
  const s0 = meshes[0].mesh.skeleton;
  for (const { mesh } of meshes.slice(1)) {
    const s = mesh.skeleton;
    const same = s.bones.length === s0.bones.length && s.bones.every((b, i) => b === s0.bones[i]) && s.boneInverses.every((m, i) => m.elements.every((v, k) => Math.abs(v - s0.boneInverses[i].elements[k]) < 1e-4));
    if (same) mesh.skeleton = s0;
  }
  return { body, meshes };
}

// ---------- GPU-skinned instanced crowd ----------------------------------------

export interface BakedClip {
  start: number;
  frames: number;
}

/** Bone palettes of many clips in one float texture: 3 texels per bone, 1 row per frame. */
export class PoseAtlas {
  readonly texture: THREE.DataTexture;
  readonly clips = new Map<string, BakedClip>();
  static FPS = 12;

  constructor(skeleton: THREE.Skeleton, root: THREE.Object3D, jobs: { name: string; dur: number; pose: (time: number) => void }[]) {
    const n = skeleton.bones.length;
    const frames = jobs.map((j) => Math.max(2, Math.round(j.dur * PoseAtlas.FPS)));
    const rows = frames.reduce((a, b) => a + b, 0);
    const data = new Float32Array(n * 3 * rows * 4);
    const inv = new THREE.Matrix4();
    const m = new THREE.Matrix4();
    let row = 0;
    jobs.forEach((j, ji) => {
      this.clips.set(j.name, { start: row, frames: frames[ji] });
      for (let f = 0; f < frames[ji]; f++, row++) {
        j.pose((f / frames[ji]) * j.dur);
        root.updateMatrixWorld(true);
        inv.copy(root.matrixWorld).invert();
        for (let b = 0; b < n; b++) {
          m.multiplyMatrices(skeleton.bones[b].matrixWorld, skeleton.boneInverses[b]).premultiply(inv);
          const e = m.elements;
          const o = (row * n * 3 + b * 3) * 4;
          for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) data[o + r * 4 + c] = e[c * 4 + r];
        }
      }
    });
    this.texture = new THREE.DataTexture(data, n * 3, rows, THREE.RGBAFormat, THREE.FloatType);
    this.texture.needsUpdate = true;
  }
}

const CROWD_PARS = /* glsl */ `
attribute vec4 skinIndex;
attribute vec4 skinWeight;
attribute vec4 aAnim;   // idle start, idle frames, alt start, alt frames
attribute vec3 aSeed;   // phase, speed, switch delay
uniform highp sampler2D uPose;
uniform float uTime;
uniform float uAlt;
mat4 poseRow( float bone, int row ) {
  int x = int( bone + 0.5 ) * 3;
  vec4 a = texelFetch( uPose, ivec2( x, row ), 0 );
  vec4 b = texelFetch( uPose, ivec2( x + 1, row ), 0 );
  vec4 c = texelFetch( uPose, ivec2( x + 2, row ), 0 );
  return mat4( a.x, b.x, c.x, 0., a.y, b.y, c.y, 0., a.z, b.z, c.z, 0., a.w, b.w, c.w, 1. );
}
mat4 poseBlend( int row ) {
  #ifdef CROWD_FAR
    return poseRow( skinIndex.x, row );
  #else
    mat4 m = poseRow( skinIndex.x, row ) * skinWeight.x;
    if ( skinWeight.y > 0.0 ) m += poseRow( skinIndex.y, row ) * skinWeight.y;
    if ( skinWeight.z > 0.0 ) m += poseRow( skinIndex.z, row ) * skinWeight.z;
    if ( skinWeight.w > 0.0 ) m += poseRow( skinIndex.w, row ) * skinWeight.w;
    return m;
  #endif
}
mat4 poseClip( vec2 clip ) {
  float f = ( uTime * aSeed.y + aSeed.x ) * 12.0;
  float i = mod( floor( f ), clip.y );
  #ifdef CROWD_FAR
    return poseBlend( int( clip.x + i + 0.5 ) );
  #else
    float k = fract( f );
    float j = mod( i + 1.0, clip.y );
    return poseBlend( int( clip.x + i + 0.5 ) ) * ( 1.0 - k ) + poseBlend( int( clip.x + j + 0.5 ) ) * k;
  #endif
}
mat4 crowdPose() {
  float w = smoothstep( aSeed.z, aSeed.z + 0.4, uAlt );
  #ifdef CROWD_FAR
    return poseClip( w > 0.5 ? aAnim.zw : aAnim.xy );
  #else
    if ( w <= 0.0 ) return poseClip( aAnim.xy );
    if ( w >= 1.0 ) return poseClip( aAnim.zw );
    return poseClip( aAnim.xy ) * ( 1.0 - w ) + poseClip( aAnim.zw ) * w;
  #endif
}
`;

export interface CrowdUniforms {
  uPose: { value: THREE.Texture };
  uTime: { value: number };
  uAlt: { value: number };
}

function patchVertex(src: string, normals: boolean) {
  let s = src.replace('#include <common>', '#include <common>\n' + CROWD_PARS);
  if (normals) {
    s = s.replace('#include <beginnormal_vertex>', 'mat4 cPose = crowdPose();\n#include <beginnormal_vertex>\nobjectNormal = mat3( cPose ) * objectNormal;');
    s = s.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = ( cPose * vec4( transformed, 1.0 ) ).xyz;');
  } else s = s.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = ( crowdPose() * vec4( transformed, 1.0 ) ).xyz;');
  return s;
}

export function crowdMaterial(part: HumanPart, u: CrowdUniforms, far: boolean) {
  const m = part.material.clone();
  m.envMapIntensity = 0.65;
  m.normalScale.set(0.85, -0.85);
  if (far) m.normalMap = null;
  m.defines = { ...m.defines, ...(far ? { CROWD_FAR: 1 } : {}) };
  const isHead = part.kind === 'head';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uMask: { value: part.mask ?? black }, uMean: { value: new THREE.Vector3(...part.mean) } });
    s.vertexShader = patchVertex('attribute vec3 aTop; attribute vec3 aBottom; attribute vec3 aScarf; attribute vec3 aSkin; varying vec3 vTop; varying vec3 vBottom; varying vec3 vSkinT;\n' + s.vertexShader, true)
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvTop = ${isHead ? 'aScarf' : 'aTop'}; vBottom = aBottom; vSkinT = aSkin;`);
    s.fragmentShader = ('uniform sampler2D uMask; uniform vec3 uMean; varying vec3 vTop; varying vec3 vBottom; varying vec3 vSkinT;\n#define TINT_TOP vTop\n#define TINT_BOTTOM vBottom\n#define TINT_SKIN vSkinT\n' + s.fragmentShader)
      .replace('#include <map_fragment>', TINT_FRAG);
  };
  m.customProgramCacheKey = () => `crowd-${isHead}-${far}`;
  return m;
}

export function crowdDepth(u: CrowdUniforms) {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = patchVertex(s.vertexShader, false);
  };
  m.customProgramCacheKey = () => 'crowd-depth';
  return m;
}

/** Little flags riding on the hand bone; `unit` is the flutter amplitude in bind space. */
export function crowdProp(base: THREE.MeshStandardMaterial, u: CrowdUniforms, unit: number) {
  const m = base.clone();
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uUnit: { value: unit } });
    s.vertexShader = 'uniform float uUnit;\nvarying float vStick;\n' + patchVertex(s.vertexShader, true).replace(
      'transformed = ( cPose',
      'vStick = step( uv.x, -0.5 );\ntransformed += normal * sin( uTime * 7.0 + aSeed.x * 9.0 - max( uv.x, 0.0 ) * 5.0 ) * uUnit * max( uv.x, 0.0 );\ntransformed = ( cPose',
    );
    s.fragmentShader = 'varying float vStick;\n' + s.fragmentShader.replace(
      '#include <map_fragment>',
      '#include <map_fragment>\nif ( vStick > 0.5 ) diffuseColor.rgb = vec3( 0.84, 0.86, 0.89 );',
    );
  };
  m.customProgramCacheKey = () => 'crowd-prop';
  return m;
}
