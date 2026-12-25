// Set construction toolkit: historically inspired architecture, furniture and nature, built from
// textured PBR geometry plus the CC0 GLB props. Everything animated is a pure function of time.
import * as THREE from 'three';
import { makeHorse } from './animation-manager';
import { mat, col, prop, carpetTex, kilimTex, kashiTex, orosiTex, quiltTex, textTex, rng } from './asset-loader';

const PI = Math.PI;
export type Updatable = { g: THREE.Object3D; update: (t: number) => void };

export function box(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, shadow = true) {
  const g = new THREE.BoxGeometry(w, h, d);
  const ts = (m.userData as any).texSize;
  if (ts) {
    const uv = g.attributes.uv as THREE.BufferAttribute; const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, uv.getX(i) * dims[f][0] / ts, uv.getY(i) * dims[f][1] / ts); }
  }
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; return o;
}
export function cyl(r1: number, r2: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 14) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o;
}
export function sph(r: number, m: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const o = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; o.receiveShadow = true; return o;
}
export function place<T extends THREE.Object3D>(o: T, x: number, y: number, z: number, ry = 0, s = 1): T { o.position.set(x, y, z); o.rotation.y = ry; if (s !== 1) o.scale.multiplyScalar(s); return o; }

export function archShape(w: number, h: number, pointed = 0.62) {
  const s = new THREE.Shape(); const k = h * pointed;
  s.moveTo(-w / 2, 0); s.lineTo(-w / 2, k); s.quadraticCurveTo(-w / 2, h * 0.92, 0, h); s.quadraticCurveTo(w / 2, h * 0.92, w / 2, k); s.lineTo(w / 2, 0); s.lineTo(-w / 2, 0);
  return s;
}
export function archPanel(w: number, h: number, m: THREE.Material, depth = 0) {
  const g = depth ? new THREE.ExtrudeGeometry(archShape(w, h), { depth, bevelEnabled: false }) : new THREE.ShapeGeometry(archShape(w, h));
  const o = new THREE.Mesh(g, m); o.receiveShadow = true; return o;
}
const wood = () => col(0x5a3d26, 0.7);
const woodDark = () => col(0x3a2616, 0.7);

export type Hole = { x: number; y: number; w: number; h: number; kind?: 'win' | 'orosi' | 'door' | 'open' | 'doorOpen' };
/** A wall along local X (centred), with real openings so that sunlight passes through. */
export function wall(len: number, h: number, thick: number, m: THREE.Material, holes: Hole[] = [], glow?: THREE.Material[]) {
  const g = new THREE.Group(); let cur = -len / 2;
  for (const o of [...holes].sort((a, b) => a.x - b.x)) {
    const l = o.x - o.w / 2, r = o.x + o.w / 2;
    if (l > cur) g.add(box(l - cur, h, thick, m, (l + cur) / 2, h / 2, 0));
    if (o.y > 0) g.add(box(o.w, o.y, thick, m, o.x, o.y / 2, 0));
    const top = h - (o.y + o.h); if (top > 0) g.add(box(o.w, top, thick, m, o.x, h - top / 2, 0));
    cur = r;
    const f = new THREE.Group(); f.position.set(o.x, o.y, 0); g.add(f);
    const wd = wood(); const fr = 0.06;
    f.add(box(fr, o.h, thick + 0.04, wd, -o.w / 2 + fr / 2, o.h / 2, 0), box(fr, o.h, thick + 0.04, wd, o.w / 2 - fr / 2, o.h / 2, 0), box(o.w, fr, thick + 0.04, wd, 0, o.h - fr / 2, 0));
    if (o.kind === 'win' || o.kind === 'orosi') {
      f.add(box(o.w + 0.12, 0.05, thick + 0.16, wd, 0, 0, 0));
      const nx = Math.max(2, Math.round(o.w / 0.28)), ny = Math.max(2, Math.round(o.h / 0.3));
      for (let i = 1; i < nx; i++) f.add(box(0.03, o.h, 0.04, woodDark(), -o.w / 2 + (i / nx) * o.w, o.h / 2, 0));
      for (let i = 1; i < ny; i++) f.add(box(o.w, 0.03, 0.04, woodDark(), 0, (i / ny) * o.h, 0));
      if (o.kind === 'orosi') {
        const gm = new THREE.MeshStandardMaterial({ map: orosiTex(), emissiveMap: orosiTex(), emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.3, side: THREE.DoubleSide });
        const p = new THREE.Mesh(new THREE.PlaneGeometry(o.w - 0.1, o.h - 0.08), gm); p.position.set(0, o.h / 2, 0.01); f.add(p); glow?.push(gm);
      }
    }
    if (o.kind === 'door' || o.kind === 'doorOpen') {
      for (const s of [-1, 1]) {
        const leaf = new THREE.Group(); leaf.position.set(s * o.w / 2, 0, 0);
        const lw = o.w / 2 - 0.02; const pm = mat('planks', 0x8a6644);
        leaf.add(box(lw, o.h - 0.06, 0.05, pm, -s * lw / 2, o.h / 2, 0));
        for (let k = 0; k < 4; k++) leaf.add(sph(0.018, col(0x2a2622, 0.4, 0.8), -s * lw * 0.75, 0.3 + k * (o.h - 0.6) / 3, 0.03));
        leaf.add(sph(0.035, col(0x6a5a3a, 0.4, 0.9), -s * (lw - 0.08), o.h * 0.5, 0.04));
        if (o.kind === 'doorOpen') leaf.rotation.y = -s * 1.5;
        f.add(leaf);
      }
    }
  }
  if (cur < len / 2) g.add(box(len / 2 - cur, h, thick, m, (len / 2 + cur) / 2, h / 2, 0));
  return g;
}
/** Taqcheh — arched wall niche with shelf. */
export function niche(w = 0.7, h = 0.9, shade = 0xb9a886) {
  const g = new THREE.Group();
  const trim = archPanel(w * 1.14, h * 1.08, col(0xf2ead8, 0.9)); trim.position.set(0, -0.03, 0.006); g.add(trim);
  const inner = archPanel(w, h, col(shade, 0.95)); inner.position.z = 0.012; g.add(inner);
  g.add(box(w * 1.1, 0.03, 0.1, col(0xe6dcc6, 0.9), 0, 0, 0.05));
  return g;
}
export interface RoomOpts { w: number; d: number; h: number; wallMat?: THREE.Material; floorMat?: THREE.Material; N?: Hole[] | null; S?: Hole[] | null; E?: Hole[] | null; W?: Hole[] | null; beams?: boolean; ceiling?: boolean; dado?: number }
export function room(o: RoomOpts) {
  const g = new THREE.Group(); const glow: THREE.Material[] = []; const wm = o.wallMat ?? mat('plaster'); const th = 0.3;
  g.add(box(o.w + 1, 0.2, o.d + 1, o.floorMat ?? mat('brickFloor'), 0, -0.1, 0));
  if (o.N !== null) { const w = wall(o.w, o.h, th, wm, o.N ?? [], glow); w.position.z = -o.d / 2 - th / 2; g.add(w); }
  if (o.S !== null) { const w = wall(o.w, o.h, th, wm, o.S ?? [], glow); w.position.z = o.d / 2 + th / 2; w.rotation.y = PI; g.add(w); }
  if (o.E !== null) { const w = wall(o.d + th * 2, o.h, th, wm, o.E ?? [], glow); w.position.x = o.w / 2 + th / 2; w.rotation.y = -PI / 2; g.add(w); }
  if (o.W !== null) { const w = wall(o.d + th * 2, o.h, th, wm, o.W ?? [], glow); w.position.x = -o.w / 2 - th / 2; w.rotation.y = PI / 2; g.add(w); }
  if (o.ceiling !== false) g.add(box(o.w + 0.6, 0.2, o.d + 0.6, col(0xcbb894, 0.95), 0, o.h + 0.1, 0));
  if (o.beams !== false) for (let x = -o.w / 2 + 0.4; x < o.w / 2; x += 0.8) g.add(cyl(0.07, 0.07, o.d, col(0x4a3220, 0.8), x, o.h - 0.08, 0).rotateX(PI / 2));
  if (o.dado) { // painted lower band typical of old rooms
    const dm = col(o.dado, 0.9);
    g.add(box(o.w, 0.02, 0.02, dm, 0, 0.95, -o.d / 2 + 0.012));
  }
  return { g, glow };
}
export function rug(w: number, d: number, variant: number | 'kilim' = 0) {
  const m = new THREE.MeshStandardMaterial({ map: variant === 'kilim' ? kilimTex() : carpetTex(variant as number), roughness: 1 });
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), m); o.position.y = 0.011; o.receiveShadow = true; return o;
}
export function cushion(w = 0.8, h = 0.5, c = 0x7a2f2a) {
  const g = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ map: kilimTex(), color: c, roughness: 1 });
  const b = sph(0.5, m, 0, h / 2, 0, w, h, 0.26); g.add(b); return g;
}
/** Korsi: low table under a large quilt, with a brazier underneath. */
export function korsi() {
  const g = new THREE.Group();
  g.add(box(1.0, 0.42, 1.0, col(0x4a3220, 0.8), 0, 0.21, 0));
  const geo = new THREE.PlaneGeometry(3.2, 3.2, 40, 40); geo.rotateX(-PI / 2);
  const p = geo.attributes.position as THREE.BufferAttribute; const r = rng(3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i); const dd = Math.max(Math.abs(x), Math.abs(z)) - 0.52;
    const fall = dd <= 0 ? 0 : Math.min(0.25, dd * 1.3 + Math.sin(dd * 9) * 0.01);
    p.setY(i, 0.46 - fall + (dd > 0.25 ? (Math.sin(x * 7) * Math.cos(z * 6) * 0.018 + r() * 0.004) : 0));
  }
  geo.computeVertexNormals();
  const t = quiltTex(); const qm = new THREE.MeshStandardMaterial({ map: t, roughness: 1, side: THREE.DoubleSide }); t.repeat.set(4, 4);
  const q = new THREE.Mesh(geo, qm); q.castShadow = true; q.receiveShadow = true; g.add(q);
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.012, 1.0), new THREE.MeshStandardMaterial({ map: kilimTex(), roughness: 1 })); top.position.y = 0.475; g.add(top);
  return g;
}
export function fire(scale = 1): Updatable {
  const g = new THREE.Group(); const flames: THREE.Mesh[] = [];
  const em = new THREE.MeshStandardMaterial({ color: 0x2a1408, emissive: 0xff5a14, emissiveIntensity: 1.6, roughness: 1 });
  const r = rng(8);
  for (let i = 0; i < 9; i++) g.add(sph(0.045 + r() * 0.03, em, (r() - 0.5) * 0.3, 0.03, (r() - 0.5) * 0.3, 1, 0.7, 1));
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 8), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffb347 : 0xff7a1a, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
    f.position.set((r() - 0.5) * 0.2, 0.18, (r() - 0.5) * 0.2); g.add(f); flames.push(f);
  }
  g.scale.setScalar(scale);
  return { g, update: (t) => { flames.forEach((f, i) => { const n = Math.sin(t * (7 + i * 1.7) + i) * 0.5 + Math.sin(t * (13.1 + i)) * 0.3; f.scale.set(1 + n * 0.2, 0.8 + n * 0.45, 1 + n * 0.2); f.position.y = 0.12 + f.scale.y * 0.1; }); em.emissiveIntensity = 1.4 + Math.sin(t * 5.3) * 0.3; } };
}
export const flicker = (t: number) => 1 + Math.sin(t * 9.1) * 0.08 + Math.sin(t * 23.7) * 0.05 + Math.sin(t * 3.3) * 0.07;

export function bookClosed(c = 0x6a2a22, w = 0.16, d = 0.22, h = 0.035) {
  const g = new THREE.Group(); g.add(box(w, h, d, col(c, 0.7), 0, h / 2, 0), box(w - 0.012, h - 0.01, d - 0.012, col(0xe9dfc4, 0.9), 0.004, h / 2, 0)); return g;
}
export function bookOpen(w = 0.3, d = 0.22) {
  const g = new THREE.Group(); const pg = col(0xefe5cc, 0.9); const cv = col(0x5a2a20, 0.7);
  for (const s of [-1, 1]) { const half = new THREE.Group(); half.add(box(w / 2, 0.006, d, cv, s * w / 4, 0, 0), box(w / 2 - 0.01, 0.014, d - 0.015, pg, s * w / 4, 0.01, 0)); half.rotation.z = s * 0.16; g.add(half);
    for (let i = 0; i < 7; i++) half.add(box(w / 2 - 0.05, 0.001, 0.006, col(0x3a3530, 1), s * w / 4, 0.0175, -d / 2 + 0.03 + i * 0.025, false)); }
  return g;
}
/** Rahl — folding X-shaped book stand used in maktabs. */
export function rahl() {
  const g = new THREE.Group(); const m = col(0x5a3a22, 0.7);
  for (const s of [-1, 1]) { const b = box(0.02, 0.34, 0.24, m, 0, 0.14, 0); b.rotation.z = s * 0.6; g.add(b); }
  const bk = bookOpen(0.3, 0.2); bk.position.y = 0.22; g.add(bk); return g;
}
export function paper(tex: THREE.Texture, w = 0.24, h = 0.24) {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 1, side: THREE.DoubleSide }));
  o.rotation.x = -PI / 2; o.receiveShadow = true; return o;
}
export function wallArt(tex: THREE.Texture, w = 0.4, h = 0.4, transparent = false) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 1, transparent, side: THREE.DoubleSide }));
}
export function blackboard(tex: THREE.Texture | null, w = 1.6, h = 1.0, easel = true) {
  const g = new THREE.Group(); const m = wood();
  g.add(box(w + 0.1, h + 0.1, 0.04, m, 0, 0, 0));
  const b = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ color: tex ? 0xffffff : 0x1f2a26, map: tex ?? null, roughness: 0.95 })); b.position.z = 0.022; g.add(b);
  if (easel) { for (const s of [-1, 1]) { const l = box(0.05, h + 1.5, 0.05, m, s * (w / 2 - 0.1), -0.55, -0.1); l.rotation.x = -0.08; g.add(l); } const back = box(0.05, h + 1.4, 0.05, m, 0, -0.5, -0.45); back.rotation.x = 0.28; g.add(back); g.add(box(w, 0.04, 0.1, m, 0, -h / 2 - 0.07, 0.04)); }
  return g;
}
export function lowDesk(w = 0.7, d = 0.4, h = 0.28) {
  const g = new THREE.Group(); const m = wood(); g.add(box(w, 0.03, d, m, 0, h, 0));
  for (const sx of [-1, 1]) g.add(box(0.04, h, d - 0.06, m, sx * (w / 2 - 0.04), h / 2, 0)); return g;
}
export function inkSet() {
  const g = new THREE.Group(); g.add(cyl(0.025, 0.03, 0.04, col(0x2a3a4a, 0.3, 0.2), 0, 0.02, 0)); const pen = cyl(0.004, 0.006, 0.2, col(0x8a6a3a, 0.6), 0.08, 0.008, 0); pen.rotation.z = PI / 2; pen.rotation.y = 0.4; g.add(pen);
  g.add(box(0.2, 0.025, 0.045, col(0x3a2a4a, 0.5), 0.05, 0.0125, 0.08)); return g;
}
export function lampGlow() { // small flame for the (GLB) oil lamp
  const f = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffd28a })); f.scale.y = 1.8; return f;
}

// ------------------------------------------------------------------ exterior
export function sky(top: number, horizon: number, radius = 260) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(horizon) } },
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 a; uniform vec3 b; varying vec3 p; void main(){ float h = clamp(normalize(p).y*1.6+0.05,0.0,1.0); gl_FragColor = vec4(mix(b,a,pow(h,0.7)),1.0);\n#include <colorspace_fragment>\n }' });
  const o = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 16), m); o.renderOrder = -10; o.userData.follow = 'all'; o.frustumCulled = false; return o;
}
let cloudT: THREE.Texture | null = null;
export function clouds(n = 7, y = 40, spread = 160, tint = 0xffffff): Updatable {
  if (!cloudT) { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!; const r = rng(5);
    for (let i = 0; i < 14; i++) { const cx = 30 + r() * 68, cy = 54 + r() * 24, rr = 14 + r() * 18; const gr = x.createRadialGradient(cx, cy, 0, cx, cy, rr); gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); }
    cloudT = new THREE.CanvasTexture(c); }
  const g = new THREE.Group(); const r = rng(n + 1); const list: THREE.Sprite[] = [];
  for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudT, color: tint, transparent: true, opacity: 0.8, depthWrite: false, fog: false })); const k = 30 + r() * 40; s.scale.set(k * 2, k, 1); s.position.set((r() - 0.5) * spread * 2, y + r() * 25, -60 - r() * spread); s.userData.x = s.position.x; g.add(s); list.push(s); }
  return { g, update: (t) => list.forEach((s, i) => (s.position.x = s.userData.x + t * (0.5 + (i % 3) * 0.2))) };
}
export function mountains(c1 = 0x8f8a9a, c2 = 0xb7b0b4, snowCap = true, dist = 150, seed = 2) {
  const g = new THREE.Group(); const r = rng(seed); g.userData.follow = 'xz';
  for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 26; i++) {
    const a = (i / 26) * PI * 2 + r() * 0.2; const d = dist + ring * 60 + r() * 30; const h = 25 + r() * 35 + ring * 22; const rad = 35 + r() * 30;
    const m = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7), col(ring ? c2 : c1, 1)); m.position.set(Math.cos(a) * d, h / 2 - 2, Math.sin(a) * d); m.rotation.y = r() * 3; g.add(m);
    if (snowCap && h > 42) { const s = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.36, h * 0.34, 7), col(0xf4f2ee, 1)); s.position.set(m.position.x, h - h * 0.17 - 1.8, m.position.z); s.rotation.y = m.rotation.y; g.add(s); }
  }
  return g;
}
export function tree(kind: 'poplar' | 'round' = 'poplar', h = 7, seed = 1) {
  const g = new THREE.Group(); const r = rng(seed * 13 + 1); const greens = [0x5d7f3e, 0x6b8b45, 0x4f7238, 0x7a9450];
  g.add(cyl(h * 0.018, h * 0.03, h * 0.5, col(0x6a5540, 0.9), 0, h * 0.25, 0, 8));
  const top = new THREE.Group(); top.position.y = h * 0.3; g.add(top); g.userData.top = top; g.userData.ph = r() * 6;
  if (kind === 'poplar') for (let i = 0; i < 4; i++) top.add(sph(1, col(greens[Math.floor(r() * 4)], 1), (r() - 0.5) * 0.2, h * (0.12 + i * 0.17), (r() - 0.5) * 0.2, h * (0.11 - i * 0.015), h * 0.17, h * (0.11 - i * 0.015)));
  else for (let i = 0; i < 6; i++) top.add(sph(1, col(greens[Math.floor(r() * 4)], 1), (r() - 0.5) * h * 0.3, h * 0.3 + (r() - 0.3) * h * 0.2, (r() - 0.5) * h * 0.3, h * 0.2, h * 0.17, h * 0.2));
  return g;
}
export function swayTrees(list: THREE.Object3D[], t: number) { for (const tr of list) { const top = tr.userData.top; if (top) { top.rotation.z = Math.sin(t * 0.8 + tr.userData.ph) * 0.025; top.rotation.x = Math.sin(t * 0.6 + tr.userData.ph * 2) * 0.02; } } }
export function flowers(n = 20, w = 2, d = 0.6, seed = 1) {
  const g = new THREE.Group(); const r = rng(seed * 7 + 3); const cs = [0xc8423a, 0xe2a53a, 0xe8dcd0, 0xb85a8a, 0xd9642e];
  g.add(box(w + 0.2, 0.08, d + 0.2, col(0x4a3a2a, 1), 0, 0.04, 0));
  for (let i = 0; i < n; i++) { const f = new THREE.Group(); const hh = 0.18 + r() * 0.2; f.add(cyl(0.008, 0.008, hh, col(0x4f7238, 1), 0, hh / 2, 0, 5)); f.add(sph(0.045, col(cs[Math.floor(r() * 5)], 0.8), 0, hh, 0, 1, 0.7, 1)); f.add(sph(0.05, col(0x5d7f3e, 1), 0.03, hh * 0.4, 0, 1, 0.3, 0.5));
    f.position.set((r() - 0.5) * w, 0.06, (r() - 0.5) * d); f.userData.ph = r() * 6; g.add(f); }
  return g;
}
export function hoz(w = 3, d = 2) {
  const g = new THREE.Group(); const st = col(0xb9ad98, 0.9);
  g.add(box(w + 0.4, 0.25, 0.2, st, 0, 0.125, -d / 2 - 0.1), box(w + 0.4, 0.25, 0.2, st, 0, 0.125, d / 2 + 0.1), box(0.2, 0.25, d, st, -w / 2 - 0.1, 0.125, 0), box(0.2, 0.25, d, st, w / 2 + 0.1, 0.125, 0));
  const water = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color: 0x3f8a8a, roughness: 0.08, metalness: 0.3 })); water.rotation.x = -PI / 2; water.position.y = 0.17; g.add(water);
  g.add(cyl(0.12, 0.16, 0.3, st, 0, 0.3, 0));
  return g;
}
export interface HouseOpts { w: number; h: number; d: number; door?: boolean; win?: number; tint?: number; dome?: boolean; upper?: boolean; brick?: boolean }
/** Adobe / brick house whose front (door side) faces +Z. */
export function house(o: HouseOpts) {
  const g = new THREE.Group(); const m = o.brick ? mat('brick', o.tint) : mat('adobe', o.tint);
  g.add(box(o.w, o.h, o.d, m, 0, o.h / 2, 0));
  g.add(box(o.w + 0.12, 0.28, o.d + 0.12, m, 0, o.h + 0.14, 0)); // parapet
  for (let x = -o.w / 2 + 0.5; x < o.w / 2; x += 0.9) g.add(cyl(0.06, 0.06, 0.4, col(0x4a3220, 0.9), x, o.h - 0.35, o.d / 2 + 0.1, 6).rotateX(PI / 2));
  const fz = o.d / 2 + 0.012;
  if (o.door !== false) {
    const trim = archPanel(1.5, 2.5, col(0xcdb48a, 0.95)); trim.position.set(-o.w * 0.18, 0, fz); g.add(trim);
    const dr = archPanel(1.15, 2.2, mat('planks', 0x7a5636)); dr.position.set(-o.w * 0.18, 0, fz + 0.01); g.add(dr);
    g.add(box(0.02, 2.1, 0.02, col(0x2a1c10, 0.8), -o.w * 0.18, 1.05, fz + 0.02));
    for (const s of [-1, 1]) g.add(sph(0.045, col(0x7a6a4a, 0.4, 0.9), -o.w * 0.18 + s * 0.2, 1.15, fz + 0.04));
    g.add(box(1.7, 0.14, 0.5, col(0xa89a84, 0.95), -o.w * 0.18, 0.07, fz + 0.2));
  }
  for (let i = 0; i < (o.win ?? 1); i++) {
    const x = o.w * 0.2 + i * 1.3 - ((o.win ?? 1) - 1) * 0.3; const y = o.upper ? o.h - 1.5 : 1.3;
    const wn = archPanel(0.8, 1.1, col(0x2a221c, 0.9)); wn.position.set(x, y, fz); g.add(wn);
    for (let k = -1; k <= 1; k++) g.add(box(0.03, 0.95, 0.03, woodDark(), x + k * 0.2, y + 0.48, fz + 0.01));
    for (let k = 0; k < 3; k++) g.add(box(0.76, 0.03, 0.03, woodDark(), x, y + 0.2 + k * 0.28, fz + 0.01));
    g.add(box(0.95, 0.05, 0.12, col(0xcdb48a, 0.95), x, y - 0.02, fz + 0.05));
  }
  if (o.dome) { const dm = new THREE.Mesh(new THREE.SphereGeometry(Math.min(o.w, o.d) * 0.36, 20, 10, 0, PI * 2, 0, PI / 2), m); dm.position.y = o.h + 0.2; dm.castShadow = true; g.add(dm); }
  return g;
}
export function dust(n = 120, w = 5, h = 2.5, d = 4, color = 0xfff0d0): Updatable {
  const geo = new THREE.BufferGeometry(); const pos = new Float32Array(n * 3); const base: number[] = []; const r = rng(n);
  for (let i = 0; i < n; i++) base.push((r() - 0.5) * w, r() * h, (r() - 0.5) * d, r() * 6);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.018, transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true }));
  p.frustumCulled = false;
  return { g: p, update: (t) => { for (let i = 0; i < n; i++) { const ph = base[i * 4 + 3]; pos[i * 3] = base[i * 4] + Math.sin(t * 0.13 + ph) * 0.3; pos[i * 3 + 1] = ((base[i * 4 + 1] + t * 0.02 + Math.sin(t * 0.2 + ph) * 0.1) % h + h) % h; pos[i * 3 + 2] = base[i * 4 + 2] + Math.cos(t * 0.11 + ph) * 0.3; } geo.attributes.position.needsUpdate = true; } };
}
export function snowfall(n = 600, w = 30, h = 12, d = 30): Updatable {
  const geo = new THREE.BufferGeometry(); const pos = new Float32Array(n * 3); const base: number[] = []; const r = rng(n + 9);
  for (let i = 0; i < n; i++) base.push((r() - 0.5) * w, r() * h, (r() - 0.5) * d, r() * 6);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.07, transparent: true, opacity: 0.85, depthWrite: false })); p.frustumCulled = false;
  return { g: p, update: (t) => { for (let i = 0; i < n; i++) { const ph = base[i * 4 + 3]; pos[i * 3] = ((base[i * 4] + t * 1.6 + Math.sin(t + ph) * 0.4 + w / 2) % w + w) % w - w / 2; pos[i * 3 + 1] = ((base[i * 4 + 1] - t * 1.1) % h + h) % h; pos[i * 3 + 2] = base[i * 4 + 2] + Math.cos(t * 0.7 + ph) * 0.3; } geo.attributes.position.needsUpdate = true; } };
}
/** soft additive light shaft below a window (purely atmospheric) */
export function shaft(w: number, h: number, len: number, dx: number, dz: number, color = 0xffe2b0, opacity = 0.07) {
  const geo = new THREE.BoxGeometry(w, h, 0.02, 1, 1, 1); const p = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { if (p.getZ(i) > 0) { p.setX(i, p.getX(i) + dx * len); p.setY(i, p.getY(i) - len * 0.9); p.setZ(i, dz * len); } }
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  return m;
}

// ------------------------------------------------------------------ craft / work
/** Brick arch of a mosque portal under construction, with wooden scaffolding and tile band. */
export function mosqueArch() {
  const g = new THREE.Group(); const bm = mat('brick'); const W = 4.2, H = 5.6, th = 0.9;
  for (const s of [-1, 1]) g.add(box(1.3, H, th, bm, s * (W / 2 + 0.65), H / 2, 0));
  // voussoirs along a pointed arch
  const pts = archShape(W, 3.0, 0.3).getPoints(26).filter((p) => p.y > 0.01);
  for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2; const ang = Math.atan2(b.y - a.y, b.x - a.x); const len = Math.hypot(b.x - a.x, b.y - a.y) + 0.03;
    const v = box(len, 0.42, th * 1.02, mat('brick', i % 2 ? 0xdcbc92 : 0xe8cfa6), cx, cy + 2.6, 0); v.rotation.z = ang; v.translateY(0.2); g.add(v); }
  g.add(box(W + 2.6, 0.5, th, bm, 0, H + 0.25, 0));
  g.add(box(W, H - 5.0, th * 0.9, bm, 0, 5.3, 0)); // spandrel fill (partial)
  const kt = kashiTex().clone(); kt.repeat.set(8, 0.75); kt.needsUpdate = true;
  const band = new THREE.Mesh(new THREE.PlaneGeometry(W + 2.6, 0.5), new THREE.MeshStandardMaterial({ map: kt, roughness: 0.35 })); band.position.set(0, H + 0.25, th / 2 + 0.01); g.add(band);
  // scaffolding
  const pm = col(0x8a6a48, 0.9);
  for (const x of [-2.9, -1.0, 1.0, 2.9]) for (const z of [1.0, 2.0]) g.add(cyl(0.05, 0.06, 4.6, pm, x, 2.3, z, 6));
  for (const y of [2.2, 4.0]) { g.add(box(6.2, 0.06, 1.2, mat('planks'), 0, y, 1.5)); for (const z of [1.0, 2.0]) g.add(cyl(0.04, 0.04, 6.2, pm, 0, y - 0.12, z, 6).rotateZ(PI / 2)); }
  return g;
}
export function brickPile(nx = 5, ny = 3, nz = 2) {
  const g = new THREE.Group(); const r = rng(nx * 31 + ny);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx - (y % 2); x++) for (let z = 0; z < nz; z++) g.add(box(0.22, 0.06, 0.11, col([0xc9a070, 0xd4ad7c, 0xbf9566][Math.floor(r() * 3)], 0.95), x * 0.235 + (y % 2) * 0.11 + (r() - 0.5) * 0.01, 0.03 + y * 0.062, z * 0.12));
  return g;
}
/** Carved-stucco (gach-bori) panel: raised arabesque relief modelled with real geometry. */
export function gachPanel(w = 1.4, h = 1.8, progress = 1) {
  const g = new THREE.Group(); const pm = col(0xefe9dc, 0.85);
  g.add(box(w, h, 0.05, pm, 0, h / 2, 0));
  const fr = col(0xe6dfcf, 0.85);
  g.add(box(w, 0.07, 0.09, fr, 0, 0.035, 0.02), box(w, 0.07, 0.09, fr, 0, h - 0.035, 0.02), box(0.07, h, 0.09, fr, -w / 2 + 0.035, h / 2, 0.02), box(0.07, h, 0.09, fr, w / 2 - 0.035, h / 2, 0.02));
  const rel = new THREE.Group(); g.add(rel); const cx = 0, cy = h / 2; const items: THREE.Object3D[] = [];
  const tor = (R: number, r: number, x: number, y: number, arc = PI * 2, rot = 0) => { const t = new THREE.Mesh(new THREE.TorusGeometry(R, r, 6, 28, arc), pm); t.position.set(x, y, 0.03); t.rotation.z = rot; t.castShadow = true; items.push(t); };
  tor(0.2, 0.022, cx, cy); tor(0.09, 0.02, cx, cy);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; const p = sph(0.06, pm, cx + Math.cos(a) * 0.33, cy + Math.sin(a) * 0.33, 0.03, 1.5, 0.6, 0.4); p.rotation.z = a; items.push(p); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2 + PI / 8; tor(0.14, 0.016, cx + Math.cos(a) * 0.47, cy + Math.sin(a) * 0.5, PI * 1.2, a + PI * 0.4); }
  for (const sy of [-1, 1]) for (const sx of [-1, 1]) { tor(0.13, 0.018, sx * (w / 2 - 0.26), cy + sy * (h / 2 - 0.28), PI * 1.5, sx * sy > 0 ? 0 : PI / 2); const lf = sph(0.05, pm, sx * (w / 2 - 0.26), cy + sy * (h / 2 - 0.28), 0.03, 1.4, 0.6, 0.4); lf.rotation.z = sx * sy * 0.8; items.push(lf); }
  items.forEach((it, i) => { it.visible = i / items.length < progress; rel.add(it); });
  g.userData.items = items;
  return g;
}
export function sugarLoaf(h = 0.3) { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.ConeGeometry(h * 0.3, h, 14), col(0xf6f2ea, 0.7))); g.children[0].position.y = h / 2; (g.children[0] as any).castShadow = true; g.add(cyl(h * 0.31, h * 0.31, h * 0.3, col(0x3a4a7a, 0.9), 0, h * 0.15, 0)); return g; }
export function sweetsTray(kind = 0, r = 0.26) {
  const g = new THREE.Group(); g.add(cyl(r, r * 0.92, 0.025, col(0xb87a42, 0.35, 0.85), 0, 0.0125, 0, 24));
  const rr = rng(kind + 77); const cs = [[0xe8d9b0, 0xd9b46a], [0xf4f0e6, 0xf0c8d0], [0xc98a3a, 0x8a5a2a], [0xe2c070, 0x7a9a4a]][kind % 4];
  for (let i = 0; i < 30; i++) { const a = rr() * 6.28, d = Math.sqrt(rr()) * r * 0.82; const c = col(cs[i % 2], 0.6);
    const s = kind % 4 === 0 ? box(0.05, 0.022, 0.035, c, 0, 0, 0) : kind % 4 === 2 ? box(0.045, 0.025, 0.045, c, 0, 0, 0) : sph(0.02, c, 0, 0, 0, 1, 0.8, 1);
    s.position.set(Math.cos(a) * d, 0.04 + (i % 3) * 0.012, Math.sin(a) * d); s.rotation.y = rr() * 3; g.add(s); }
  return g;
}

// ------------------------------------------------------------------ horse-drawn carriage
export function carriage(): Updatable {
  const g = new THREE.Group(); const bodyM = col(0x2e2a26, 0.5), woodM = col(0x5a3a22, 0.7), hm = col(0x5a3d2a, 0.85);
  const car = new THREE.Group(); g.add(car);
  car.add(box(1.3, 0.5, 2.0, bodyM, 0, 1.05, 0), box(1.2, 0.5, 0.12, bodyM, 0, 1.5, -0.9), box(1.2, 0.12, 0.6, col(0x6a2a26, 0.9), 0, 1.3, -0.55), box(1.1, 0.1, 0.5, woodM, 0, 1.55, 0.95), box(1.1, 0.35, 0.08, woodM, 0, 1.3, 1.25));
  const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.3, 14, 1, true, PI * 0.5, PI * 0.75), col(0x1e1c1a, 0.9)); (hood.material as any).side = THREE.DoubleSide; hood.rotation.z = PI / 2; hood.position.set(0, 1.55, -0.55); car.add(hood);
  const wheels: THREE.Object3D[] = [];
  for (const [x, z, r] of [[-0.75, -0.6, 0.62], [0.75, -0.6, 0.62], [-0.75, 0.85, 0.48], [0.75, 0.85, 0.48]]) {
    const w = new THREE.Group(); const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.035, 6, 24), woodM); rim.rotation.y = PI / 2; rim.castShadow = true; w.add(rim);
    for (let i = 0; i < 6; i++) { const sp = box(0.03, r * 2, 0.03, woodM, 0, 0, 0); sp.rotation.x = (i / 6) * PI; w.add(sp); }
    w.position.set(x, r, z); car.add(w); wheels.push(w); w.userData.r = r;
  }
  for (const s of [-1, 1]) car.add(box(0.05, 0.05, 2.4, woodM, s * 0.45, 0.95, 2.2));
  // horse (rigged CC0 model + walk clip)
  const rh = makeHorse(1.75); rh.g.position.set(0, 0, 3.2); g.add(rh.g);
  const horse = new THREE.Group(); horse.position.set(0, 0, 2.6); horse.visible = false;
  const body = sph(0.42, hm, 0, 1.25, 0, 0.78, 0.85, 1.75); horse.add(body);
  const neck = new THREE.Group(); neck.position.set(0, 1.45, 0.6); horse.add(neck);
  const nk = cyl(0.17, 0.24, 0.8, hm, 0, 0.3, 0.15, 10); nk.rotation.x = 0.6; neck.add(nk);
  neck.add(sph(0.2, hm, 0, 0.72, 0.5, 0.75, 0.8, 1.5).rotateX(0.5));
  neck.add(box(0.05, 0.6, 0.12, col(0x1e1612, 1), 0, 0.42, 0.02).rotateX(0.6));
  for (const s of [-1, 1]) neck.add(sph(0.05, hm, s * 0.09, 0.93, 0.36, 0.6, 1.5, 0.6));
  const tail = cyl(0.03, 0.08, 0.7, col(0x1e1612, 1), 0, 1.15, -0.8, 6); tail.rotation.x = -0.5; horse.add(tail);
  const legs: THREE.Group[] = [];
  for (const [x, z] of [[-0.18, 0.52], [0.18, 0.52], [-0.18, -0.52], [0.18, -0.52]]) {
    const up = new THREE.Group(); up.position.set(x, 1.0, z); up.add(cyl(0.085, 0.065, 0.5, hm, 0, -0.25, 0, 8));
    const lo = new THREE.Group(); lo.position.y = -0.5; lo.add(cyl(0.055, 0.045, 0.5, hm, 0, -0.25, 0, 8), cyl(0.06, 0.07, 0.07, col(0x1a1614, 0.6), 0, -0.5, 0, 8)); up.add(lo); up.userData.lo = lo; horse.add(up); legs.push(up);
  }
  return { g, update: (t) => { rh.update(t); const p = t * 5.2; wheels.forEach((w) => (w.rotation.x = (t * 2.2) / w.userData.r));
    legs.forEach((l, i) => { const ph = p + [0, PI, PI, 0][i]; l.rotation.x = Math.sin(ph) * 0.45; l.userData.lo.rotation.x = (i < 2 ? -1 : 1) * Math.max(0, Math.cos(ph)) * 0.7 * (i < 2 ? -1 : 1) + (i < 2 ? 0 : 0.15); });
    horse.position.y = Math.abs(Math.sin(p)) * 0.035; neck.rotation.x = Math.sin(p * 2) * 0.035; tail.rotation.z = Math.sin(t * 2) * 0.15; car.position.y = Math.sin(t * 7) * 0.008; } };
}

// ------------------------------------------------------------------ the kindergarten building (exterior + courtyard)
export function signBoard(text = 'باغچه‌ی اطفال', w = 2.6, h = 0.7) {
  const g = new THREE.Group(); g.add(box(w + 0.12, h + 0.12, 0.05, col(0x4a3220, 0.7), 0, 0, 0));
  const t = wallArt(textTex([text], { w: 768, h: 208, size: 120, color: '#f1e6c8', bg: '#22504a', border: '#c9a04e' }), w, h); t.position.z = 0.03; g.add(t); return g;
}
export function kgBuilding() {
  const g = new THREE.Group(); const trees: THREE.Object3D[] = []; const W = 13, H = 4.3, D = 7; const bm = mat('brick');
  const holes: Hole[] = [{ x: 0, y: 0, w: 1.6, h: 2.6, kind: 'doorOpen' }];
  for (const s of [-1, 1]) for (const k of [1, 2]) holes.push({ x: s * (k * 2.5 - 0.2), y: 1.0, w: 1.3, h: 1.9, kind: 'orosi' });
  const front = wall(W, H, 0.4, bm, holes); front.position.z = D / 2; g.add(front);
  g.add(box(W, H, 0.4, bm, 0, H / 2, -D / 2), box(0.4, H, D, bm, -W / 2, H / 2, 0), box(0.4, H, D, bm, W / 2, H / 2, 0));
  g.add(box(W + 0.3, 0.25, D + 0.5, col(0xcdb48a, 0.95), 0, H + 0.12, 0)); // roof slab
  g.add(box(W - 0.8, 0.05, D - 0.6, mat('brickFloor'), 0, 0.02, 0)); // interior floor seen through door
  for (const [x, z, w, d] of [[0, D / 2 + 0.2, W + 0.3, 0.14], [0, -D / 2 - 0.2, W + 0.3, 0.14], [-W / 2 - 0.1, 0, 0.14, D + 0.5], [W / 2 + 0.1, 0, 0.14, D + 0.5]]) g.add(box(w, 0.5, d, bm, x, H + 0.5, z));
  // arched brick trims above windows/door + tile frieze
  for (const o of holes) { const tr = archPanel(o.w + 0.3, 0.6, mat('brick', 0xd2b088), 0.06); tr.position.set(o.x, o.y + o.h, D / 2 + 0.2); g.add(tr); }
  const kt = kashiTex().clone(); kt.repeat.set(26, 1); kt.needsUpdate = true;
  const fr = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.4), new THREE.MeshStandardMaterial({ map: kt, roughness: 0.35 })); fr.position.set(0, H - 0.3, D / 2 + 0.21); g.add(fr);
  const sign = signBoard(); sign.position.set(0, 3.45, D / 2 + 0.26); g.add(sign);
  g.add(box(2.6, 0.16, 0.9, col(0xb9ad98, 0.95), 0, 0.08, D / 2 + 0.6), box(3.2, 0.08, 1.5, col(0xb9ad98, 0.95), 0, 0.04, D / 2 + 0.8));
  // courtyard
  g.add(box(26, 0.2, 22, mat('brickFloor', 0xd2b89a), 0, -0.1, D / 2 + 9));
  const pool = hoz(3.4, 2.2); pool.position.set(0, 0, D / 2 + 6.5); g.add(pool);
  const beds: THREE.Object3D[] = [];
  for (const s of [-1, 1]) { const f = flowers(46, 5, 1.2, s + 4); f.position.set(s * 5.2, 0, D / 2 + 4.2); g.add(f); beds.push(f); const f2 = flowers(36, 1.2, 4, s + 9); f2.position.set(s * 3.2, 0, D / 2 + 9.4); g.add(f2); beds.push(f2); }
  for (const [x, z, k, h] of [[-9, D / 2 + 3, 0, 8], [9, D / 2 + 3.5, 0, 9], [-10, D / 2 + 11, 1, 6], [10, D / 2 + 12, 1, 6.5], [-8.5, D / 2 + 16, 0, 8.5], [8, D / 2 + 17, 0, 8]] as number[][]) { const t = tree(k ? 'round' : 'poplar', h, x + 20); t.position.set(x, 0, z); g.add(t); trees.push(t); }
  const am = mat('adobe');
  g.add(box(0.5, 2.6, 22, am, -13, 1.3, D / 2 + 9), box(0.5, 2.6, 22, am, 13, 1.3, D / 2 + 9), box(10.5, 2.6, 0.5, am, -7.75, 1.3, D / 2 + 20), box(10.5, 2.6, 0.5, am, 7.75, 1.3, D / 2 + 20));
  for (const s of [-1, 1]) { const pot = prop('planter_pot_clay', { h: 0.5 }); pot.position.set(s * 1.7, 0.16, D / 2 + 0.7); g.add(pot); const b = sph(0.3, col(0x5d7f3e, 1), s * 1.7, 0.85, D / 2 + 0.7, 1, 0.9, 1); g.add(b); }
  g.add(box(60, 0.1, 60, mat('ground'), 0, -0.2, 10));
  return { g, trees, beds, W, H, D, sign };
}
