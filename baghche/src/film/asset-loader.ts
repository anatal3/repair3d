// Asset loader: CC0 GLB props (Poly Haven) through GLTFLoader, PBR texture sets, and
// procedurally painted canvas textures (carpets, tiles, orosi glass, text, drawings).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { loadCharacterLibrary } from './animation-manager';

const modelUrls = import.meta.glob('../assets/models/*.glb', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const charUrls = import.meta.glob('../assets/characters/*.glb', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const texUrls = import.meta.glob('../assets/textures/*.jpg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const models: Record<string, THREE.Object3D> = {};
const texSets: Record<string, { map: THREE.Texture; normalMap: THREE.Texture }> = {};
const matCache: Record<string, THREE.MeshStandardMaterial> = {};
export const FONT = 'Vazirmatn';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
export { rng };

export async function loadAssets(onProgress: (p: number) => void) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const tl = new THREE.TextureLoader();
  const mEntries = Object.entries(modelUrls);
  const tEntries = Object.entries(texUrls);
  const total = mEntries.length + tEntries.length + 2;
  let done = 0;
  const tick = () => onProgress(++done / total);
  const jobs: Promise<any>[] = [];
  for (const [path, url] of mEntries) {
    const name = path.split('/').pop()!.replace('.glb', '');
    jobs.push(loader.loadAsync(url).then((g) => {
      g.scene.traverse((o: any) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      models[name] = g.scene; tick();
    }).catch((e) => { console.warn('model failed', name, e); tick(); }));
  }
  const raw: Record<string, THREE.Texture> = {};
  for (const [path, url] of tEntries) {
    const name = path.split('/').pop()!.replace('.jpg', '');
    jobs.push(tl.loadAsync(url).then((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
      if (name.endsWith('_diff')) t.colorSpace = THREE.SRGBColorSpace;
      raw[name] = t; tick();
    }).catch(() => tick()));
  }
  jobs.push(loadCharacterLibrary((u) => loader.loadAsync(u), charUrls).then(tick));
  jobs.push((document as any).fonts.load(`700 40px ${FONT}`, 'باغچه‌ی اطفال').then(() => (document as any).fonts.load(`400 40px ${FONT}`, 'باغچه')).catch(() => 0).then(tick));
  await Promise.all(jobs);
  for (const k of Object.keys(raw)) if (k.endsWith('_diff')) {
    const id = k.replace('_diff', '');
    texSets[id] = { map: raw[k], normalMap: raw[id + '_nor'] };
  }
}

const MATS: Record<string, { set?: string; color: number; rough: number; size: number; metal?: number }> = {
  adobe: { set: 'clay_plaster', color: 0xe2c59a, rough: 0.95, size: 2.2 },
  plaster: { set: 'white_plaster_02', color: 0xefe6d2, rough: 0.9, size: 2.4 },
  brick: { set: 'yellow_bricks', color: 0xe8c9a0, rough: 0.9, size: 1.6 },
  brickFloor: { set: 'brick_floor_003', color: 0xd9b596, rough: 0.92, size: 1.8 },
  cobble: { set: 'cobblestone_floor_04', color: 0xcbb89c, rough: 0.95, size: 3 },
  planks: { set: 'weathered_brown_planks', color: 0xb08a62, rough: 0.8, size: 1.6 },
  ground: { set: 'dry_ground_01', color: 0xd8c09a, rough: 1, size: 6 },
  snow: { set: 'snow_02', color: 0xffffff, rough: 0.85, size: 5 },
};

/** PBR material from a named texture set (optionally tinted). */
export function mat(name: string, tint?: number): THREE.MeshStandardMaterial {
  const key = name + (tint ?? '');
  if (matCache[key]) return matCache[key];
  const d = MATS[name];
  const m = new THREE.MeshStandardMaterial({ color: tint ?? d.color, roughness: d.rough, metalness: d.metal ?? 0 });
  const ts = d.set && texSets[d.set];
  if (ts) { m.map = ts.map; m.normalMap = ts.normalMap; m.normalScale = new THREE.Vector2(0.8, 0.8); }
  (m.userData as any).texSize = d.size;
  return (matCache[key] = m);
}
/** plain coloured PBR material (cached) */
export function col(color: number, rough = 0.8, metal = 0, extra: any = {}): THREE.MeshStandardMaterial {
  const key = 'c' + color + '_' + rough + '_' + metal + JSON.stringify(extra);
  if (matCache[key]) return matCache[key];
  return (matCache[key] = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra }));
}

/** Clone of a loaded GLB prop, normalised so its base sits on y=0 and its height (or width) is as requested. */
export function prop(name: string, o: { h?: number; w?: number } = {}): THREE.Group {
  const g = new THREE.Group();
  const src = models[name];
  if (!src) { // graceful fallback: simple wooden block
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.3, o.h ?? 0.3, 0.3), col(0x8a6a48));
    m.position.y = (o.h ?? 0.3) / 2; g.add(m); return g;
  }
  const c = src.clone(true);
  const box = new THREE.Box3().setFromObject(c);
  const size = box.getSize(new THREE.Vector3());
  const ctr = box.getCenter(new THREE.Vector3());
  const s = o.h ? o.h / size.y : o.w ? o.w / Math.max(size.x, size.z) : 1;
  c.position.set(-ctr.x, -box.min.y, -ctr.z);
  const inner = new THREE.Group(); inner.add(c); inner.scale.setScalar(s);
  g.add(inner);
  (g.userData as any).size = size.multiplyScalar(s);
  return g;
}

// ---------------------------------------------------------------- canvas helpers
export function canvas(w: number, h: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return { c, x: c.getContext('2d')! };
}
export function canvasTex(c: HTMLCanvasElement, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function speckle(x: CanvasRenderingContext2D, w: number, h: number, n: number, seed = 7) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    x.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
    x.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
}
function rosette(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, c1: string, c2: string, n = 8) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    x.fillStyle = c1; x.beginPath();
    x.ellipse(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, r * 0.42, r * 0.2, a, 0, 6.3); x.fill();
  }
  x.fillStyle = c2; x.beginPath(); x.arc(cx, cy, r * 0.28, 0, 6.3); x.fill();
}
function starPoly(x: CanvasRenderingContext2D, cx: number, cy: number, r1: number, r2: number, n: number, sy = 1) {
  x.beginPath();
  for (let i = 0; i <= n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2, r = i % 2 ? r2 : r1;
    x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * sy);
  }
  x.closePath();
}

const texCache: Record<string, THREE.Texture> = {};
function cached(key: string, f: () => THREE.Texture) { return texCache[key] || (texCache[key] = f()); }

/** Hand-painted Persian carpet (medallion design). */
export function carpetTex(variant = 0) {
  return cached('carpet' + variant, () => {
    const pals = [
      { field: '#7c2420', border: '#1d2c4c', ivory: '#e9dcbd', gold: '#c59a4a', blue: '#2f527d' },
      { field: '#243a5a', border: '#6e211d', ivory: '#eadfc4', gold: '#cfa85a', blue: '#8a3028' },
      { field: '#6b2a2a', border: '#3a4a3a', ivory: '#e6d8b8', gold: '#b98f45', blue: '#31506b' },
    ];
    const p = pals[variant % pals.length];
    const W = 512, H = 768; const { c, x } = canvas(W, H);
    x.fillStyle = p.border; x.fillRect(0, 0, W, H);
    x.strokeStyle = p.ivory; x.lineWidth = 3; x.strokeRect(8, 8, W - 16, H - 16);
    x.strokeStyle = p.gold; x.lineWidth = 2; x.strokeRect(14, 14, W - 28, H - 28);
    // main border rosettes + vines
    const bw = 44;
    const along = (n: number, f: (i: number, u: number) => void) => { for (let i = 0; i < n; i++) f(i, (i + 0.5) / n); };
    along(11, (i, u) => { for (const yy of [16 + bw / 2, H - 16 - bw / 2]) rosette(x, 20 + u * (W - 40), yy, 15, i % 2 ? p.ivory : p.gold, p.field); });
    along(17, (i, u) => { for (const xx of [16 + bw / 2, W - 16 - bw / 2]) rosette(x, xx, 20 + u * (H - 40), 15, i % 2 ? p.gold : p.ivory, p.field); });
    x.strokeStyle = p.ivory; x.lineWidth = 3; x.strokeRect(16 + bw, 16 + bw, W - 2 * (16 + bw), H - 2 * (16 + bw));
    const fx = 22 + bw, fy = 22 + bw, fw = W - 2 * fx, fh = H - 2 * fy;
    x.fillStyle = p.field; x.fillRect(fx, fy, fw, fh);
    // field: small scattered flowers
    for (let j = 0; j < 15; j++) for (let i = 0; i < 9; i++) {
      const cx = fx + (i + 0.5 + (j % 2) * 0.5 - 0.25) * (fw / 9), cy = fy + (j + 0.5) * (fh / 15);
      rosette(x, cx, cy, 7, (i + j) % 3 ? p.gold : p.ivory, p.blue, 6);
    }
    // corner spandrels
    x.fillStyle = p.blue;
    for (const [cx, cy] of [[fx, fy], [fx + fw, fy], [fx, fy + fh], [fx + fw, fy + fh]]) {
      x.save(); x.beginPath(); x.rect(fx, fy, fw, fh); x.clip();
      x.fillStyle = p.blue; starPoly(x, cx, cy, 95, 78, 12); x.fill();
      x.strokeStyle = p.ivory; x.lineWidth = 2.5; x.stroke();
      rosette(x, cx + (cx < W / 2 ? 34 : -34), cy + (cy < H / 2 ? 34 : -34), 16, p.gold, p.ivory);
      x.restore();
    }
    // medallion
    const mx = W / 2, my = H / 2;
    x.fillStyle = p.ivory; starPoly(x, mx, my, 128, 108, 16, 1.25); x.fill();
    x.fillStyle = p.blue; starPoly(x, mx, my, 118, 98, 16, 1.25); x.fill();
    x.fillStyle = p.field; starPoly(x, mx, my, 80, 62, 12, 1.25); x.fill();
    x.strokeStyle = p.gold; x.lineWidth = 2; x.stroke();
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; rosette(x, mx + Math.cos(a) * 98, my + Math.sin(a) * 98 * 1.25, 9, p.gold, p.ivory, 6); }
    rosette(x, mx, my, 40, p.ivory, p.gold, 10);
    rosette(x, mx, my, 18, p.blue, p.ivory, 8);
    for (const s of [-1, 1]) { x.fillStyle = p.blue; starPoly(x, mx, my + s * 196, 30, 20, 8, 1.3); x.fill(); x.strokeStyle = p.ivory; x.stroke(); }
    speckle(x, W, H, 22000);
    // fringe
    x.fillStyle = '#e8dfc8'; for (let i = 0; i < W; i += 4) { x.fillRect(i, 0, 2, 6); x.fillRect(i, H - 6, 2, 6); }
    return canvasTex(c);
  });
}
export function kilimTex() {
  return cached('kilim', () => {
    const W = 512, H = 512; const { c, x } = canvas(W, H);
    const cols = ['#a4553a', '#d9c69a', '#3d4f6a', '#b8863f', '#6e2f28', '#d9c69a', '#52624a'];
    let y = 0, i = 0;
    while (y < H) {
      const bh = [46, 14, 60, 14, 40, 14, 58][i % 7];
      x.fillStyle = cols[i % 7]; x.fillRect(0, y, W, bh);
      if (bh > 30) {
        x.fillStyle = cols[(i + 3) % 7];
        for (let k = 0; k < 9; k++) { const cx = (k + 0.5) * (W / 9); x.beginPath(); x.moveTo(cx, y + 5); x.lineTo(cx + 22, y + bh / 2); x.lineTo(cx, y + bh - 5); x.lineTo(cx - 22, y + bh / 2); x.fill(); }
        x.fillStyle = cols[(i + 1) % 7];
        for (let k = 0; k < 9; k++) { const cx = (k + 0.5) * (W / 9); x.fillRect(cx - 4, y + bh / 2 - 4, 8, 8); }
      }
      y += bh; i++;
    }
    speckle(x, W, H, 16000, 3);
    return canvasTex(c);
  });
}
export function kashiTex() {
  return cached('kashi', () => {
    const S = 256; const { c, x } = canvas(S, S);
    x.fillStyle = '#2aa7a4'; x.fillRect(0, 0, S, S);
    for (const [cx, cy] of [[64, 64], [192, 64], [64, 192], [192, 192]]) {
      x.fillStyle = '#f2ecd8'; starPoly(x, cx, cy, 56, 42, 8); x.fill();
      x.fillStyle = '#1f3f8a'; starPoly(x, cx, cy, 49, 36, 8); x.fill();
      rosette(x, cx, cy, 24, '#f2ecd8', '#e2b23c', 8);
    }
    for (const [cx, cy] of [[0, 0], [128, 0], [256, 0], [0, 128], [128, 128], [256, 128], [0, 256], [128, 256], [256, 256]]) {
      x.fillStyle = '#17306e'; starPoly(x, cx, cy, 26, 12, 4); x.fill();
      x.fillStyle = '#e2b23c'; x.beginPath(); x.arc(cx, cy, 5, 0, 6.3); x.fill();
    }
    x.strokeStyle = 'rgba(30,60,60,0.45)'; x.lineWidth = 2; x.strokeRect(0, 0, S, S); x.strokeRect(0, 0, 128, 128); x.strokeRect(128, 128, 128, 128);
    speckle(x, S, S, 3000, 11);
    return canvasTex(c, true);
  });
}
/** Orosi: wooden lattice with coloured glass (used as map + emissive map). */
export function orosiTex() {
  return cached('orosi', () => {
    const W = 256, H = 384; const { c, x } = canvas(W, H);
    x.fillStyle = '#2a1a10'; x.fillRect(0, 0, W, H);
    const cols = ['#c8372d', '#e0a53a', '#2f8f5b', '#2f5fb0', '#e9dfc0'];
    const r = rng(42); const n = 8, m = 12, cw = W / n, ch = H / m;
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const cx = (i + 0.5) * cw, cy = (j + 0.5) * ch;
      const d = Math.abs(i - 3.5) + Math.abs(j - 5.5);
      x.fillStyle = cols[(Math.floor(d) + (r() > 0.8 ? 1 : 0)) % 5];
      x.beginPath(); x.moveTo(cx, cy - ch * 0.44); x.lineTo(cx + cw * 0.44, cy); x.lineTo(cx, cy + ch * 0.44); x.lineTo(cx - cw * 0.44, cy); x.fill();
      x.fillStyle = cols[(Math.floor(d) + 2) % 5];
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { x.beginPath(); x.moveTo(cx + dx * cw * 0.46, cy + dy * ch * 0.46); x.lineTo(cx + dx * cw * 0.46, cy + dy * ch * 0.14); x.lineTo(cx + dx * cw * 0.14, cy + dy * ch * 0.46); x.fill(); }
    }
    return canvasTex(c);
  });
}
export function quiltTex() {
  return cached('quilt', () => {
    const S = 256; const { c, x } = canvas(S, S);
    x.fillStyle = '#2b4470'; x.fillRect(0, 0, S, S);
    x.strokeStyle = 'rgba(10,18,40,0.6)'; x.lineWidth = 2;
    for (let i = -S; i < S * 2; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + S, S); x.stroke(); x.beginPath(); x.moveTo(i, S); x.lineTo(i + S, 0); x.stroke(); }
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      const cx = i * 32 + 16 + (j % 2) * 16, cy = j * 32 + 16;
      x.fillStyle = (i + j) % 2 ? '#d7b46a' : '#e8d9b0';
      x.beginPath(); x.ellipse(cx % S, cy, 5, 8, 0.5, 0, 6.3); x.fill();
      x.fillStyle = '#a8382e'; x.beginPath(); x.arc(cx % S, cy, 2.4, 0, 6.3); x.fill();
    }
    speckle(x, S, S, 5000, 5);
    return canvasTex(c, true);
  });
}
export function clothTex(base: string, accent: string, seed = 1) {
  return cached('cloth' + base + accent + seed, () => {
    const S = 128; const { c, x } = canvas(S, S);
    x.fillStyle = base; x.fillRect(0, 0, S, S);
    const r = rng(seed);
    x.fillStyle = accent;
    for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(i * 22 + 10 + (j % 2) * 11, j * 22 + 10, 2.5 + r() * 1.5, 0, 6.3); x.fill(); }
    speckle(x, S, S, 1500, seed);
    return canvasTex(c, true);
  });
}

/** Persian text on a canvas texture (browser shapes the Arabic script; direction rtl). */
export function textTex(lines: string[], o: { w?: number; h?: number; size?: number; color?: string; bg?: string | null; weight?: number; border?: string; rough?: boolean } = {}) {
  const W = o.w ?? 512, H = o.h ?? 256; const { c, x } = canvas(W, H);
  if (o.bg) { x.fillStyle = o.bg; x.fillRect(0, 0, W, H); }
  if (o.border) { x.strokeStyle = o.border; x.lineWidth = 8; x.strokeRect(8, 8, W - 16, H - 16); }
  x.direction = 'rtl'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const size = o.size ?? 64;
  x.font = `${o.weight ?? 700} ${size}px ${FONT}, Tahoma, sans-serif`;
  x.fillStyle = o.color ?? '#222';
  lines.forEach((l, i) => x.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * size * 1.5));
  if (o.rough) { x.globalCompositeOperation = 'destination-out'; const r = rng(9); for (let i = 0; i < 2500; i++) { x.fillStyle = `rgba(0,0,0,${r() * 0.5})`; x.fillRect(r() * W, r() * H, 2, 2); } x.globalCompositeOperation = 'source-over'; }
  return canvasTex(c);
}

// ---------------------------------------------------------------- progressive sketches
type Stroke = { pts: number[][]; color: string; w: number };
function circ(cx: number, cy: number, r: number, n = 14, wob = 0, seed = 1): number[][] {
  const rr = rng(seed); const out: number[][] = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * 6.283; const k = 1 + (rr() - 0.5) * wob; out.push([cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k]); }
  return out;
}
const SKETCHES: Record<string, Stroke[]> = {
  flower: [
    { pts: [[128, 235], [126, 190], [130, 150], [128, 118]], color: '#3d6b3a', w: 4 },
    { pts: [[128, 190], [100, 172], [88, 180], [128, 196]], color: '#3d6b3a', w: 3 },
    { pts: [[129, 170], [160, 150], [170, 160], [129, 176]], color: '#3d6b3a', w: 3 },
    ...[0, 1, 2, 3, 4, 5].map((i) => ({ pts: circ(128 + Math.cos(i * 1.047) * 26, 92 + Math.sin(i * 1.047) * 26, 15, 12, 0.15, i + 2), color: '#b43a3a', w: 3 })),
    { pts: circ(128, 92, 11, 12, 0.1, 9), color: '#c9962e', w: 4 },
  ],
  tree: [
    { pts: [[120, 240], [122, 180], [118, 140]], color: '#6b4a2e', w: 5 }, { pts: [[138, 240], [136, 180], [140, 140]], color: '#6b4a2e', w: 5 },
    ...[0, 1, 2, 3, 4, 5, 6].map((i) => ({ pts: circ(128 + Math.cos(i * 0.9) * 38, 96 + Math.sin(i * 0.9) * 30, 26, 14, 0.2, i + 20), color: '#3f7a45', w: 3 })),
    { pts: [[40, 240], [90, 238], [170, 241], [220, 239]], color: '#6b4a2e', w: 3 },
  ],
  mountains: [
    { pts: [[10, 200], [60, 110], [95, 160], [140, 70], [185, 150], [215, 120], [246, 200]], color: '#4a4f66', w: 4 },
    { pts: [[125, 95], [140, 70], [156, 98], [146, 92], [140, 100], [132, 90]], color: '#7d8bb0', w: 3 },
    { pts: circ(205, 52, 20, 14, 0.08, 31), color: '#d08a2a', w: 4 },
    ...[0, 1, 2, 3, 4].map((i) => ({ pts: [[205 + Math.cos(i * 1.25) * 26, 52 + Math.sin(i * 1.25) * 26], [205 + Math.cos(i * 1.25) * 36, 52 + Math.sin(i * 1.25) * 36]], color: '#d08a2a', w: 3 })),
    { pts: [[10, 215], [80, 208], [160, 216], [246, 210]], color: '#3d6b3a', w: 3 },
  ],
  forest: [
    ...[0, 1, 2, 3, 4].flatMap((i) => {
      const bx = 36 + i * 46, by = 215 - (i % 2) * 22;
      return [
        { pts: [[bx, by], [bx, by - 46]], color: '#6b4a2e', w: 4 },
        { pts: [[bx - 22, by - 40], [bx, by - 92], [bx + 22, by - 40], [bx - 22, by - 40]], color: '#2f6b45', w: 3 },
        { pts: [[bx - 16, by - 72], [bx, by - 116], [bx + 16, by - 72]], color: '#2f6b45', w: 3 },
      ];
    }),
    { pts: [[8, 228], [120, 222], [248, 230]], color: '#6b4a2e', w: 3 },
  ],
  // abstract trial marks used for the "experiments" montage: lines, arcs, dots — deliberately not a real notation
  marks: [
    ...[0, 1, 2, 3, 4, 5].flatMap((i) => {
      const bx = 34 + (i % 3) * 78, by = 70 + Math.floor(i / 3) * 110;
      return [
        { pts: circ(bx, by, 20, 12, 0.05, i + 50).slice(0, 5 + i), color: '#2a2a33', w: 4 },
        { pts: [[bx - 20, by + 34], [bx + 22, by + 34 - (i % 2) * 14]], color: '#2a2a33', w: 4 },
        { pts: [[bx + 26, by - 18], [bx + 30, by - 14]], color: '#8a2a22', w: 5 },
      ];
    }),
  ],
};
/** A sheet of paper whose drawing appears stroke by stroke (progress 0..1). */
export class Sketch {
  tex: THREE.CanvasTexture; private c: HTMLCanvasElement; private x: CanvasRenderingContext2D; private last = -1; private total = 0;
  constructor(public kind: string, private paper = '#efe4c8') {
    const { c, x } = canvas(256, 256); this.c = c; this.x = x;
    for (const s of SKETCHES[kind]) for (let i = 1; i < s.pts.length; i++) this.total += Math.hypot(s.pts[i][0] - s.pts[i - 1][0], s.pts[i][1] - s.pts[i - 1][1]);
    this.tex = canvasTex(c); this.set(0);
  }
  /** returns the current pen tip position in 0..1 uv (for hand placement) */
  set(p: number): [number, number] {
    p = Math.max(0, Math.min(1, p));
    const q = Math.round(p * 120) / 120;
    let tip: [number, number] = [0.5, 0.5];
    let left = q * this.total;
    const draw = q !== this.last;
    const x = this.x;
    if (draw) { x.fillStyle = this.paper; x.fillRect(0, 0, 256, 256); speckle(x, 256, 256, 500, 2); x.lineCap = 'round'; x.lineJoin = 'round'; }
    outer: for (const s of SKETCHES[this.kind]) {
      if (draw) { x.strokeStyle = s.color; x.lineWidth = s.w; x.beginPath(); x.moveTo(s.pts[0][0], s.pts[0][1]); }
      for (let i = 1; i < s.pts.length; i++) {
        const a = s.pts[i - 1], b = s.pts[i]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (left <= 0) { if (draw) x.stroke(); break outer; }
        const k = Math.min(1, left / L); const px = a[0] + (b[0] - a[0]) * k, py = a[1] + (b[1] - a[1]) * k;
        if (draw) x.lineTo(px, py);
        tip = [px / 256, py / 256]; left -= L;
      }
      if (draw) x.stroke();
    }
    if (draw) { this.last = q; this.tex.needsUpdate = true; }
    return tip;
  }
}
/** Text that is revealed right-to-left, line by line (charcoal / chalk writing). */
export class WrittenText {
  tex: THREE.CanvasTexture; private x: CanvasRenderingContext2D; private src: HTMLCanvasElement; private last = -1;
  constructor(public lines: string[], private o: { w: number; h: number; size: number; color: string; bg?: string | null; weight?: number } ) {
    const { c, x } = canvas(o.w, o.h); this.x = x; this.tex = canvasTex(c);
    const s = canvas(o.w, o.h); this.src = s.c;
    s.x.direction = 'rtl'; s.x.textAlign = 'center'; s.x.textBaseline = 'middle';
    s.x.font = `${o.weight ?? 700} ${o.size}px ${FONT}, Tahoma, sans-serif`; s.x.fillStyle = o.color;
    lines.forEach((l, i) => s.x.fillText(l, o.w / 2, (i + 0.5) * (o.h / lines.length)));
    // rough, chalky edges
    s.x.globalCompositeOperation = 'destination-out'; const r = rng(4);
    for (let i = 0; i < o.w * o.h / 90; i++) { s.x.fillStyle = `rgba(0,0,0,${0.2 + r() * 0.5})`; s.x.fillRect(r() * o.w, r() * o.h, 1.5, 1.5); }
    this.set(0);
  }
  /** returns writing tip in uv (u from left, v from top) */
  set(p: number): [number, number] {
    p = Math.max(0, Math.min(1, p));
    const n = this.lines.length; const q = Math.round(p * 300) / 300;
    const li = Math.min(n - 1, Math.floor(q * n)); const f = q >= 1 ? 1 : q * n - li;
    const { w, h } = this.o; const lh = h / n; const margin = 0.06;
    const tipU = 1 - margin - f * (1 - 2 * margin);
    if (q !== this.last) {
      this.last = q; const x = this.x;
      x.clearRect(0, 0, w, h);
      if (this.o.bg) { x.fillStyle = this.o.bg; x.fillRect(0, 0, w, h); }
      for (let i = 0; i < n; i++) {
        if (i < li) x.drawImage(this.src, 0, i * lh, w, lh, 0, i * lh, w, lh);
        else if (i === li) { const sx = tipU * w; x.drawImage(this.src, sx, i * lh, w - sx, lh, sx, i * lh, w - sx, lh); }
      }
      this.tex.needsUpdate = true;
    }
    return [tipU, (li + 0.5) / n];
  }
}
/** static children's drawing for wall decoration */
export function drawingTex(kind: string, paper = '#f1e8d0') {
  return cached('drw' + kind + paper, () => { const s = new Sketch(kind, paper); s.set(1); return s.tex; });
}
/** Teaching card: large letter with a small, purely abstract visual cue row underneath. */
export function cardTex(letter: string, hue = 0) {
  return cached('card' + letter + hue, () => {
    const { c, x } = canvas(192, 256);
    x.fillStyle = '#f3ead2'; x.fillRect(0, 0, 192, 256);
    x.strokeStyle = ['#7a3b2e', '#2f5f6b', '#5d6b2f', '#6b4a7a'][hue % 4]; x.lineWidth = 8; x.strokeRect(8, 8, 176, 240);
    x.direction = 'rtl'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `700 130px ${FONT}, Tahoma, sans-serif`; x.fillStyle = '#26221e'; x.fillText(letter, 96, 110);
    x.strokeStyle = '#26221e'; x.lineWidth = 4; x.lineCap = 'round';
    const r = rng(letter.charCodeAt(0));
    for (let i = 0; i < 3; i++) { const cx = 50 + i * 46; x.beginPath(); if (r() > 0.5) x.arc(cx, 208, 11, r() * 3, r() * 3 + 3.6); else { x.moveTo(cx - 12, 200 + r() * 16); x.lineTo(cx + 12, 200 + r() * 16); } x.stroke(); }
    return canvasTex(c);
  });
}
