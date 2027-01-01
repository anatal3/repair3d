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
  const names = [...HUMANS.map((h) => `P_${h}`), 'P_Anims', 'P_Sparrow', 'P_Hand', ...PROPS];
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
  // Official 4:7 Iranian flag with 3 equal bands, 2x11 geometric Kufic "Allahu Akbar" borders, and tapered tulip emblem
  const flag = canvasTexture(1024, 585, (ctx, w, h) => {
    const bh = h / 3;
    ctx.fillStyle = '#239f40';
    ctx.fillRect(0, 0, w, bh);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, bh, w, bh);
    ctx.fillStyle = '#da0000';
    ctx.fillRect(0, bh * 2, w, bh + 1);

    // 11 geometric Kufic "الله اکبر" units along bottom of green band & 11 along top of red band (22 total)
    ctx.fillStyle = '#ffffff';
    const margin = w * 0.018;
    const unitW = (w - margin * 2) / 11;
    const drawKuficRow = (baseY: number, dir: 1 | -1) => {
      // dir = -1 grows upward into green band; dir = +1 grows downward into red band
      const kh = bh * 0.145;
      const bar = Math.max(2, kh * 0.18);
      for (let i = 0; i < 11; i++) {
        const x0 = margin + i * unitW + unitW * 0.05;
        const uw = unitW * 0.9;
        const yTop = dir < 0 ? baseY - kh : baseY;
        // continuous geometric Kufic baseline & upper framing bar
        ctx.fillRect(x0, dir < 0 ? baseY - bar : baseY, uw, bar);
        ctx.fillRect(x0, dir < 0 ? baseY - kh : baseY + kh - bar, uw * 0.44, bar * 0.9);
        ctx.fillRect(x0 + uw * 0.52, dir < 0 ? baseY - kh : baseY + kh - bar, uw * 0.48, bar * 0.9);
        // 7 vertical Kufic stems ("ا ل ل ه   ا ک ب ر")
        const stems = [0.0, 0.13, 0.25, 0.38, 0.54, 0.69, 0.84, 0.95];
        for (let s = 0; s < stems.length; s++) {
          const sx = x0 + uw * stems[s];
          const tall = s !== 3 && s !== 7;
          const sh = tall ? kh : kh * 0.68;
          ctx.fillRect(sx, dir < 0 ? baseY - sh : baseY, uw * 0.055, sh);
        }
        // middle Kufic crossbar teeth
        ctx.fillRect(x0 + uw * 0.13, yTop + kh * 0.46, uw * 0.28, bar * 0.85);
        ctx.fillRect(x0 + uw * 0.69, yTop + kh * 0.46, uw * 0.27, bar * 0.85);
      }
    };
    drawKuficRow(bh - 2, -1);
    drawKuficRow(bh * 2 + 2, 1);

    // Central Emblem of Iran (symmetric tapered crescents, central sword, and upper tashdid)
    const cx = w / 2;
    const cy = h / 2;
    const R = bh * 0.41;
    ctx.fillStyle = '#da0000';
    ctx.strokeStyle = '#da0000';

    // Helper: symmetric tapered crescent blade (outer arc + inner offset arc -> sharp tips)
    const crescent = (ox: number, oy: number, rOut: number, ix: number, iy: number, rIn: number, a0: number, a1: number) => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(ox, oy, rOut, a0, a1, false);
      ctx.arc(ix, iy, rIn, a1, a0, true);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    for (const s of [-1, 1]) {
      // Inner crescent curving from bottom stem up around center
      crescent(
        cx + s * R * 0.08, cy + R * 0.02, R * 0.68,
        cx + s * R * 0.21, cy - R * 0.02, R * 0.62,
        s > 0 ? -Math.PI * 0.42 : Math.PI * 0.58,
        s > 0 ? Math.PI * 0.48 : Math.PI * 1.42,
      );
      // Outer crescent embracing the inner crescent
      crescent(
        cx - s * R * 0.04, cy + R * 0.04, R * 0.94,
        cx + s * R * 0.09, cy + R * 0.01, R * 0.86,
        s > 0 ? -Math.PI * 0.34 : Math.PI * 0.64,
        s > 0 ? Math.PI * 0.36 : Math.PI * 1.34,
      );
    }

    // Central vertical sword/pillar with pointed apex & flared base
    ctx.beginPath();
    ctx.moveTo(cx, cy - R * 0.95);
    ctx.lineTo(cx + R * 0.085, cy - R * 0.72);
    ctx.lineTo(cx + R * 0.065, cy + R * 0.76);
    ctx.lineTo(cx + R * 0.16, cy + R * 0.92);
    ctx.lineTo(cx, cy + R * 1.02);
    ctx.lineTo(cx - R * 0.16, cy + R * 0.92);
    ctx.lineTo(cx - R * 0.065, cy + R * 0.76);
    ctx.lineTo(cx - R * 0.085, cy - R * 0.72);
    ctx.closePath();
    ctx.fill();

    // Upper tashdid ("ّ" / double-curve crown above the central tip)
    ctx.lineWidth = R * 0.095;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.arc(cx - R * 0.13, cy - R * 1.03, R * 0.13, Math.PI * 0.12, Math.PI * 0.92, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + R * 0.13, cy - R * 1.03, R * 0.13, Math.PI * 0.08, Math.PI * 0.88, false);
    ctx.stroke();
  });
  flag.wrapS = flag.wrapT = THREE.ClampToEdgeWrapping;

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

  // Illustrated Grade 4 Persian textbook page spread («درس هفتم: مهمان شهر ما»)
  const page = canvasTexture(512, 360, (ctx, w, h) => {
    ctx.fillStyle = '#fbf5e6';
    ctx.fillRect(0, 0, w, h);
    // Center spine crease shadow
    const sp = ctx.createLinearGradient(w / 2 - 18, 0, w / 2 + 18, 0);
    sp.addColorStop(0, 'rgba(120,95,65,0)');
    sp.addColorStop(0.5, 'rgba(95,70,45,0.28)');
    sp.addColorStop(1, 'rgba(120,95,65,0)');
    ctx.fillStyle = sp;
    ctx.fillRect(w / 2 - 18, 0, 36, h);

    // Decorative Persian textbook borders on both pages
    ctx.strokeStyle = '#3b8c88';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, w / 2 - 34, h - 36);
    ctx.strokeRect(w / 2 + 16, 18, w / 2 - 34, h - 36);

    // Right page (RTL start): header banner + text lines
    ctx.fillStyle = '#d8ecea';
    ctx.fillRect(w / 2 + 28, 30, w / 2 - 58, 36);
    ctx.fillStyle = '#185458';
    ctx.font = 'bold 18px Vazirmatn, Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.direction = 'rtl';
    ctx.fillText('درس هفتم: مهمان شهر ما', w * 0.75, 54);

    ctx.fillStyle = '#3c3b42';
    for (let i = 0; i < 10; i++) {
      const lw = w / 2 - 64 - (i % 4 === 3 ? 42 : (i % 2) * 14);
      ctx.fillRect(w - 34 - lw, 84 + i * 23, lw, 3.5);
    }

    // Left page: small warm textbook illustration (sunflowers & sky) + text lines
    ctx.fillStyle = '#cde6f5';
    ctx.fillRect(32, 32, w / 2 - 62, 112);
    ctx.fillStyle = '#f5c23b';
    ctx.beginPath();
    ctx.arc(76, 62, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6ba347';
    ctx.fillRect(32, 114, w / 2 - 62, 30);
    for (let sx = 52; sx < w / 2 - 42; sx += 26) {
      ctx.fillStyle = '#4a7a2e';
      ctx.fillRect(sx - 1.5, 94, 3, 28);
      ctx.fillStyle = '#f2b718';
      ctx.beginPath();
      ctx.arc(sx, 92, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#523012';
      ctx.beginPath();
      ctx.arc(sx, 92, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#3c3b42';
    for (let i = 0; i < 7; i++) {
      const lw = w / 2 - 64 - (i === 6 ? 55 : (i % 3) * 12);
      ctx.fillRect(w / 2 - 32 - lw, 164 + i * 23, lw, 3.5);
    }
  });
  page.wrapS = page.wrapT = THREE.ClampToEdgeWrapping;

  // Soft woven quilted blanket texture (diamond stitching + fine cotton weave + warm border)
  const quilt = canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#4e798e';
    ctx.fillRect(0, 0, w, h);
    const rr = rng(313);
    // subtle woven yarn variation
    for (let y = 0; y < h; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(20,35,48,0.04)';
      ctx.fillRect(0, y, w, 1);
    }
    for (let x = 0; x < w; x += 2) {
      ctx.fillStyle = x % 4 === 0 ? 'rgba(255,248,235,0.03)' : 'rgba(15,30,42,0.035)';
      ctx.fillRect(x, 0, 1, h);
    }
    // soft quilted diamond seam channels
    ctx.strokeStyle = 'rgba(28, 48, 62, 0.34)';
    ctx.lineWidth = 2.2;
    const step = 48;
    for (let i = -h; i < w + h; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i, h);
      ctx.lineTo(i + h, 0);
      ctx.stroke();
    }
    // subtle highlight puff in center of each diamond
    for (let y = 0; y < h + step; y += step / 2) {
      for (let x = 0; x < w + step; x += step) {
        const px = x + ((Math.round(y / (step / 2)) % 2) * step) / 2;
        const g = ctx.createRadialGradient(px, y, 1, px, y, step * 0.36);
        g.addColorStop(0, 'rgba(225, 242, 250, 0.11)');
        g.addColorStop(1, 'rgba(225, 242, 250, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(px - step * 0.4, y - step * 0.4, step * 0.8, step * 0.8);
      }
    }
    // decorative Persian-inspired woven border stripes along edges
    ctx.fillStyle = 'rgba(236, 224, 198, 0.32)';
    ctx.fillRect(18, 0, 10, h);
    ctx.fillRect(w - 28, 0, 10, h);
    ctx.fillStyle = 'rgba(185, 122, 75, 0.26)';
    ctx.fillRect(32, 0, 4, h);
    ctx.fillRect(w - 36, 0, 4, h);
    void rr;
  });

  return { flag, carpet, tile, soft, page, quilt };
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
