import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { HUMANS, prepareHuman, simplifierReady, type HumanModel, type HumanName } from './humans';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// All models and textures are inlined into the single HTML file as data URLs,
// so the film works no matter how dist/index.html is served.
const files = (import.meta as unknown as {
  glob: (p: string, o: object) => Record<string, string>;
}).glob('../assets/*.{glb,webp}', { eager: true, query: '?url&inline', import: 'default' });

const url = (file: string) => {
  const u = files[`../assets/${file}`];
  if (!u) throw new Error(`Missing asset ${file}`);
  return u;
};

const PROPS = [
  'Building1_Small', 'Building2_Large', 'Building2_Small', 'Building3_Big', 'Building3_Small', 'Building4',
  'Bush', 'Flower', 'Flower2', 'NormalCar1', 'SUV', 'Taxi',
  'Streetlight_Single', 'Bed', 'BookCaseLargeBooks', 'Chair', 'Table', 'Lamp', 'Plant', 'Closet',
];

export type SurfaceName = 'plaza' | 'asphalt' | 'grass' | 'ground' | 'brick' | 'plaster' | 'wood';
export type SkyName = 'day' | 'dawn' | 'night' | 'sunset';

export interface Assets {
  models: Record<string, GLTF>;
  humans: Record<HumanName, HumanModel>;
  surf: Record<SurfaceName, { map: THREE.Texture; normal: THREE.Texture; rough: THREE.Texture }>;
  fabric: THREE.Texture;
  sky: Record<SkyName, THREE.Texture>;
}

export async function loadAssets(onProgress?: (p: number) => void): Promise<Assets> {
  const gl = new GLTFLoader();
  gl.setMeshoptDecoder(MeshoptDecoder);
  const tl = new THREE.TextureLoader();
  const names = [...HUMANS.map((h) => `P_${h}`), 'P_Anims', 'P_Sparrow', ...PROPS];
  const surfaces: SurfaceName[] = ['plaza', 'asphalt', 'grass', 'ground', 'brick', 'plaster', 'wood'];
  const skies: SkyName[] = ['day', 'dawn', 'night', 'sunset'];
  const total = names.length + surfaces.length * 3 + skies.length + 1;
  let done = 0;
  const tick = <T,>(v: T) => {
    onProgress?.(++done / total);
    return v;
  };
  const tex = async (file: string, srgb: boolean) => {
    const t = tick(await tl.loadAsync(url(file)));
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  const models: Assets['models'] = {};
  const surf = {} as Assets['surf'];
  const sky = {} as Assets['sky'];
  let fabric!: THREE.Texture;
  await Promise.all([
    ...names.map(async (n) => {
      models[n] = tick(await gl.loadAsync(url(`${n}.glb`)));
    }),
    ...surfaces.map(async (s) => {
      const [map, normal, rough] = await Promise.all([tex(`${s}_d.webp`, true), tex(`${s}_n.webp`, false), tex(`${s}_r.webp`, false)]);
      surf[s] = { map, normal, rough };
    }),
    ...skies.map(async (s) => {
      const t = await tex(`sky_${s}.webp`, true);
      t.mapping = THREE.EquirectangularReflectionMapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      sky[s] = t;
    }),
    tex('fabric_n.webp', false).then((t) => (fabric = t)),
  ]);
  await simplifierReady();
  const humans = {} as Assets['humans'];
  for (const h of HUMANS) {
    humans[h] = prepareHuman(h, models[`P_${h}`], models.P_Anims.animations);
    await new Promise((r) => setTimeout(r)); // keep the loading screen responsive
  }
  return { models, humans, surf, fabric, sky };
}

/** PBR material from a Poly Haven surface set, repeated `rx` x `ry` times. */
export function pbr(a: Assets, name: SurfaceName, rx = 1, ry = rx, color: THREE.ColorRepresentation = '#ffffff') {
  const s = a.surf[name];
  const c = (t: THREE.Texture) => {
    const n = t.clone();
    n.repeat.set(rx, ry);
    return n;
  };
  return new THREE.MeshStandardMaterial({ map: c(s.map), normalMap: c(s.normal), roughnessMap: c(s.rough), color });
}

export interface Part {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  name: string; // source material name
}

/** Converts any (quantized / interleaved) attribute to a plain float attribute. */
function toFloat(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
  const out = new Float32Array(a.count * a.itemSize);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
  return new THREE.BufferAttribute(out, a.itemSize);
}

/**
 * Flattens a model into one geometry per material, standing on y=0, centred,
 * with height 1 (ready for InstancedMesh). Skinned meshes are baked in their
 * current pose.
 */
export function bakeParts(root: THREE.Object3D, normalise = true): Part[] {
  root.updateMatrixWorld(true);
  const byMat = new Map<string, { geos: THREE.BufferGeometry[]; mat: THREE.MeshStandardMaterial }>();
  const v = new THREE.Vector3();
  root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isMesh) return;
    const src = m.geometry;
    const pos = toFloat(src.attributes.position);
    if (m.isSkinnedMesh) {
      m.skeleton.update();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        m.applyBoneTransform(i, v);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
    }
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', pos);
    if (src.index) g.setIndex(Array.from(src.index.array));
    g.applyMatrix4(m.matrixWorld);
    g.computeVertexNormals();
    g = g.index ? g.toNonIndexed() : g;
    const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
    const key = mat.name || mat.uuid;
    if (!byMat.has(key)) byMat.set(key, { geos: [], mat });
    byMat.get(key)!.geos.push(g);
  });
  const parts: Part[] = [...byMat.entries()].map(([name, e]) => ({ name, material: e.mat, geometry: mergeGeometries(e.geos)! }));
  if (normalise) {
    const box = new THREE.Box3();
    for (const p of parts) {
      p.geometry.computeBoundingBox();
      box.union(p.geometry.boundingBox!);
    }
    const s = 1 / Math.max(box.max.y - box.min.y, 1e-6);
    const c = box.getCenter(new THREE.Vector3());
    for (const p of parts) p.geometry.translate(-c.x, -box.min.y, -c.z).scale(s, s, s);
  }
  return parts;
}

/** World-space box projection UVs, so tiling textures look right on any mesh. */
export function boxUV(g: THREE.BufferGeometry, scale: THREE.Vector3, tile: number) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * scale.x;
    const y = p.getY(i) * scale.y;
    const z = p.getZ(i) * scale.z;
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));
    const az = Math.abs(n.getZ(i));
    const [u, w] = ay > ax && ay > az ? [x, z] : ax > az ? [z, y] : [x, y];
    uv[i * 2] = u / tile;
    uv[i * 2 + 1] = w / tile;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

export function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Seeded random so the layout is identical on every run.
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildTextures() {
  const flag = canvasTexture(512, 292, (ctx, w, h) => {
    ['#239f40', '#ffffff', '#da0000'].forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(0, (i * h) / 3, w, h / 3 + 1);
    });
    // simplified central emblem and the border pattern
    ctx.strokeStyle = '#da0000';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    for (const r of [16, 34]) {
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, r, Math.PI * 0.62, Math.PI * 1.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, r, -Math.PI * 0.4, Math.PI * 0.38);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(w / 2, h / 2 - 40);
    ctx.lineTo(w / 2, h / 2 + 40);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    for (let x = 4; x < w; x += 22) {
      ctx.fillRect(x, h / 3 - 9, 12, 6);
      ctx.fillRect(x, (2 * h) / 3 + 3, 12, 6);
    }
  });

  // Persian-style carpet for the stage and rooms
  const carpet = canvasTexture(512, 320, (ctx, w, h) => {
    ctx.fillStyle = '#7c1f22';
    ctx.fillRect(0, 0, w, h);
    const frame = (i: number, c: string, lw: number) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = lw;
      ctx.strokeRect(i, i, w - i * 2, h - i * 2);
    };
    frame(8, '#e3c58a', 6);
    frame(24, '#1f3a5f', 18);
    frame(40, '#e3c58a', 4);
    const flower = (x: number, y: number, r: number, a: string, b: string) => {
      ctx.fillStyle = a;
      for (let k = 0; k < 8; k++) {
        ctx.beginPath();
        ctx.ellipse(x + Math.cos((k * Math.PI) / 4) * r, y + Math.sin((k * Math.PI) / 4) * r, r * 0.55, r * 0.3, (k * Math.PI) / 4, 0, 7);
        ctx.fill();
      }
      ctx.fillStyle = b;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.55, 0, 7);
      ctx.fill();
    };
    for (let x = 30; x < w; x += 34) for (const y of [24, h - 24]) flower(x, y, 6, '#d9a25a', '#f3e6c4');
    for (let x = 72; x < w - 60; x += 46) for (let y = 70; y < h - 56; y += 46) flower(x, y, 8, '#c9783f', '#e3c58a');
    flower(w / 2, h / 2, 62, '#1f3a5f', '#e3c58a');
    flower(w / 2, h / 2, 26, '#7c1f22', '#f3e6c4');
  });

  // turquoise tile work for domes and trims
  const tile = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1d8f95';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d9f0e6';
    ctx.lineWidth = 3;
    for (let x = 0; x <= w; x += 64)
      for (let y = 0; y <= h; y += 64) {
        ctx.beginPath();
        ctx.moveTo(x, y - 30);
        ctx.quadraticCurveTo(x + 6, y - 6, x + 30, y);
        ctx.quadraticCurveTo(x + 6, y + 6, x, y + 30);
        ctx.quadraticCurveTo(x - 6, y + 6, x - 30, y);
        ctx.quadraticCurveTo(x - 6, y - 6, x, y - 30);
        ctx.stroke();
        ctx.fillStyle = '#14497a';
        ctx.beginPath();
        ctx.arc(x + 32, y + 32, 12, 0, 7);
        ctx.fill();
        ctx.stroke();
      }
  });

  const soft = canvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.3, 'rgba(255,235,190,0.7)');
    g.addColorStop(1, 'rgba(255,200,130,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });

  const page = canvasTexture(256, 180, (ctx, w, h) => {
    ctx.fillStyle = '#f6efdc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(120,90,60,.25)';
    ctx.fillRect(w / 2 - 3, 0, 6, h);
    ctx.fillStyle = '#4b4a52';
    for (let i = 0; i < 9; i++)
      for (const x of [14, w / 2 + 14]) ctx.fillRect(x, 20 + i * 16, 96 - (i % 3) * 14, 3);
  });

  return { flag, carpet, tile, soft, page };
}

export type Textures = ReturnType<typeof buildTextures>;

export function label(text: string, bg: string, fg: string, w = 1024, h = 256) {
  return canvasTexture(w, h, (ctx) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e9c77b';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.fillStyle = fg;
    ctx.font = `bold ${Math.round(h * 0.5)}px Vazirmatn, Tahoma, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = 'rtl';
    ctx.fillText(text, w / 2, h / 2 + 6);
  });
}
