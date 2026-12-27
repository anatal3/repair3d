import * as THREE from 'three';
import { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import humanClips from '../assets/anim/human.json';
import horseClips from '../assets/anim/horse.json';

const modelUrls = import.meta.glob('../assets/models/*.glb', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const texUrls = import.meta.glob('../assets/tex/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const skyUrls = import.meta.glob('../assets/sky/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const voiceUrls = import.meta.glob('../assets/voice/*.mp3', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const baseName = (p: string) => p.split('/').pop()!.replace(/\.\w+$/, '');

export const models: Record<string, GLTF> = {};
export const tex: Record<string, THREE.Texture> = {};
export const skyTex: Record<string, THREE.Texture> = {};

export async function loadAssets(onProgress: (f: number) => void): Promise<void> {
  const gltf = new GLTFLoader();
  gltf.setMeshoptDecoder(MeshoptDecoder);
  const tl = new THREE.TextureLoader();
  const jobs: (() => Promise<void>)[] = [];
  for (const [p, url] of Object.entries(modelUrls)) jobs.push(async () => void (models[baseName(p)] = await gltf.loadAsync(url)));
  for (const [p, url] of Object.entries(texUrls)) {
    jobs.push(async () => {
      const n = baseName(p);
      const t = await tl.loadAsync(url);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (!n.endsWith('_n') && n !== 'waternormals') t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      tex[n] = t;
    });
  }
  for (const [p, url] of Object.entries(skyUrls)) {
    jobs.push(async () => {
      const t = await tl.loadAsync(url);
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.mapping = THREE.EquirectangularReflectionMapping;
      skyTex[baseName(p)] = t;
    });
  }
  let done = 0;
  await Promise.all(jobs.map((j) => j().then(() => onProgress(++done / jobs.length))));
}

/* ---------------- compact animation format -> THREE.AnimationClip ---------------- */
type Packed = Record<string, { d: number; t: string[][] }>;
const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer;
const cache = new Map<string, THREE.AnimationClip>();
const CYCLES = new Set(['walk', 'walkHurt', 'walkF', 'walkSlow', 'walkCare', 'climb', 'help', 'salute']);

function build(src: Packed, name: string, key: string, hipScale: number): THREE.AnimationClip {
  const id = `${key}:${name}:${hipScale.toFixed(3)}`;
  let clip = cache.get(id);
  if (clip) return clip;
  const c = src[name];
  if (!c) throw new Error('missing clip ' + name);
  const tracks = c.t.map(([bone, kind, t64, v64]) => {
    if (kind === 'Q' || kind === 'P') {
      const times = new Float32Array(bytes(t64));
      const values = new Float32Array(bytes(v64));
      return kind === 'Q'
        ? new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, values)
        : new THREE.VectorKeyframeTrack(`${bone}.position`, times, values);
    }
    const times = Float32Array.from(new Uint16Array(bytes(t64)), (x) => x / 1000);
    const raw = new Int16Array(bytes(v64));
    return kind === 'q'
      ? new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, Float32Array.from(raw, (x) => x / 32767))
      : new THREE.VectorKeyframeTrack(`${bone}.position`, times, Float32Array.from(raw, (x) => (x / 32767) * 4 * hipScale));
  });
  let d = c.d;
  if (CYCLES.has(name)) {
    // the exports drop the last frame of a cycle: close the loop so it does not hitch
    d += 1 / 24;
    for (const t of tracks) {
      if (t.times.length < 2) continue;
      const n = t.getValueSize();
      const first = Array.from(t.values.slice(0, n));
      if (n === 4) {
        const last = t.values.slice(-4);
        if (first.reduce((sum, x, i) => sum + x * last[i], 0) < 0) first.forEach((x, i) => (first[i] = -x));
      }
      t.times = Float32Array.from([...t.times, d]);
      t.values = Float32Array.from([...t.values, ...first]);
    }
  }
  clip = new THREE.AnimationClip(name, d, tracks);
  cache.set(id, clip);
  return clip;
}
export const humanClip = (name: string, hipScale = 1) => build(humanClips as unknown as Packed, name, 'h', hipScale);
export const horseClip = (name: string) => build(horseClips as unknown as Packed, name, 'r', 1);
