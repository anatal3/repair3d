import * as THREE from 'three';
import { tex } from '../assets';
import { clothTexture, carpetTexture, mapTexture } from '../textures';
import { mats } from '../weapons';
import { rng } from './noise';
import { prop } from './nature';

const M = new Map<string, THREE.MeshStandardMaterial>();
function surface(name: 'brick' | 'stonewall' | 'paving' | 'planks', color: string): THREE.MeshStandardMaterial {
  const key = name + color;
  let m = M.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ map: tex[name], normalMap: tex[name + '_n'], color: new THREE.Color(color).multiplyScalar(name === 'brick' ? 2.3 : name === 'stonewall' ? 1.45 : 1.2), roughness: 0.94 });
    M.set(key, m);
  }
  return m;
}

/** box whose UVs are in world units so textures never stretch */
export function block(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, texScale = 0.4): THREE.Mesh {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = f * 4; i < f * 4 + 4; i++) uv.setXY(i, uv.getX(i) * dims[f][0] * texScale, uv.getY(i) * dims[f][1] * texScale);
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  return o;
}

function archShape(w: number, h: number): THREE.Shape {
  const s = new THREE.Shape();
  const r = w / 2;
  s.moveTo(-r, 0);
  s.lineTo(-r, h - r);
  s.quadraticCurveTo(-r, h - r * 0.25, 0, h);
  s.quadraticCurveTo(r, h - r * 0.25, r, h - r);
  s.lineTo(r, 0);
  s.closePath();
  return s;
}

/** pointed Persian arch: recess + carved frame */
export function arch(w: number, h: number, frame: THREE.Material, inner: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const outer = archShape(w + 0.34, h + 0.2);
  outer.holes.push(archShape(w, h));
  const f = new THREE.Mesh(new THREE.ExtrudeGeometry(outer, { depth: 0.16, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 1, curveSegments: 10 }), frame);
  f.castShadow = f.receiveShadow = true;
  const i = new THREE.Mesh(new THREE.ShapeGeometry(archShape(w, h), 10), inner);
  i.position.z = 0.03;
  i.receiveShadow = true;
  g.add(f, i);
  return g;
}

export function dome(r: number, m: THREE.Material): THREE.Mesh {
  const pts = [[1, 0], [1.04, 0.28], [0.95, 0.6], [0.7, 0.9], [0.34, 1.1], [0, 1.22]].map(([x, y]) => new THREE.Vector2(x * r, y * r));
  const o = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), m);
  o.castShadow = o.receiveShadow = true;
  return o;
}

export function house(seed: number, w: number, d: number, h: number): THREE.Group {
  const r = rng(seed);
  const g = new THREE.Group();
  const tones = ['#f0d9b4', '#e4c496', '#f4e2c4', '#d9b98e'];
  const wall = surface('brick', tones[seed % 4]);
  const trim = surface('stonewall', '#efe0c0');
  const wood = surface('planks', '#8a6444');
  const dark = new THREE.MeshStandardMaterial({ color: '#1c120b', roughness: 1 });
  g.add(block(w, h, d, wall, 0, h / 2, 0));
  g.add(block(w + 0.18, 0.5, d + 0.18, trim, 0, 0.25, 0));
  g.add(block(w + 0.2, 0.16, d + 0.2, trim, 0, h + 0.08, 0));
  for (const [sx, sz, lw, ld] of [[0, d / 2, w, 0.22], [0, -d / 2, w, 0.22], [w / 2, 0, 0.22, d], [-w / 2, 0, 0.22, d]]) g.add(block(lw, 0.45, ld, wall, sx, h + 0.38, sz));
  const door = arch(1.15, 2.2, trim, wood);
  door.position.set((r() - 0.5) * (w - 2.4), 0.02, d / 2 + 0.01);
  g.add(door);
  for (const sx of [-1, 1]) {
    const x = sx * (w / 2 - 0.9);
    if (Math.abs(x - door.position.x) < 1.15) continue;
    const win = arch(0.6, 0.95, trim, dark);
    win.position.set(x, h * 0.42, d / 2 + 0.01);
    g.add(win);
    g.add(block(0.62, 0.05, 0.05, wood, x, h * 0.42 + 0.42, d / 2 + 0.1), block(0.05, 0.8, 0.05, wood, x, h * 0.42 + 0.42, d / 2 + 0.1));
  }
  for (let x = -w / 2 + 0.5; x < w / 2 - 0.3; x += 0.75) {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 8).rotateX(Math.PI / 2), wood);
    beam.position.set(x, h - 0.3, d / 2 + 0.18);
    beam.castShadow = true;
    g.add(beam);
  }
  if (r() > 0.45) {
    const dm = dome(Math.min(w, d) * 0.3, surface('brick', '#e9cfa6'));
    dm.position.y = h + 0.16;
    g.add(dm);
  } else if (r() > 0.35) {
    // wind-catcher (badgir)
    const bx = w / 2 - 0.8;
    g.add(block(1.1, 2.1, 1.1, wall, bx, h + 1.2, -d / 4), block(1.3, 0.18, 1.3, trim, bx, h + 2.33, -d / 4));
    for (let i = -1; i <= 1; i++) g.add(block(0.16, 1.1, 0.06, dark, bx + i * 0.3, h + 1.6, -d / 4 + 0.54), block(0.06, 1.1, 0.16, dark, bx - 0.54, h + 1.6, -d / 4 + i * 0.3));
  }
  return g;
}

export function fortress(length: number): THREE.Group {
  const g = new THREE.Group();
  const stone = surface('stonewall', '#e8d0a8');
  const dark = new THREE.MeshStandardMaterial({ color: '#2a1c10', roughness: 1 });
  g.add(block(length, 6, 2, stone, 0, 3, 0, 0.3));
  for (let x = -length / 2; x <= length / 2; x += 1.4) g.add(block(0.75, 0.8, 2.1, stone, x, 6.4, 0));
  for (const tx of [-length / 2, -length / 6, length / 6, length / 2]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.6, 9, 20), stone);
    t.position.set(tx, 4.5, 0);
    t.castShadow = t.receiveShadow = true;
    g.add(t);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 6.283;
      const c = block(0.7, 0.9, 0.5, stone, tx + Math.cos(a) * 2.1, 9.4, Math.sin(a) * 2.1);
      c.rotation.y = -a + Math.PI / 2;
      g.add(c);
    }
    const slit = block(0.25, 0.9, 0.1, dark, tx, 6.4, 2.28);
    g.add(slit);
  }
  const gate = arch(2.6, 4, surface('stonewall', '#f4e4c4'), surface('planks', '#6d4a2d'));
  gate.position.set(0, 0, 1.02);
  g.add(gate);
  return g;
}

/** Ancient military tent with alternating cloth panels and scalloped valance. */
export function tent(r: number, a: string, b: string): THREE.Group {
  const g = new THREE.Group();
  const n = 14;
  const h = r * 0.75;
  const ma = new THREE.MeshStandardMaterial({ color: a, map: tex.linen, roughness: 0.95, side: THREE.DoubleSide });
  const mb = new THREE.MeshStandardMaterial({ color: b, map: tex.linen, roughness: 0.95, side: THREE.DoubleSide });
  for (let i = 0; i < n; i++) {
    const start = (i / n) * 6.283, len = 6.283 / n;
    const m = i % 2 ? ma : mb;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(r * 1.12, r * 0.8, 3, 4, true, start, len), m);
    roof.position.y = h + r * 0.4;
    roof.castShadow = roof.receiveShadow = true;
    g.add(roof);
    if (Math.abs(i - n + 0.5) > 1 && i > 0) {
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.04, h, 3, 1, true, start, len), m);
      wall.position.y = h / 2;
      wall.castShadow = wall.receiveShadow = true;
      g.add(wall);
    }
    const flap = new THREE.Mesh(new THREE.CircleGeometry((Math.PI * r * 1.1) / n, 10, Math.PI, Math.PI), i % 2 ? mb : ma);
    const am = start + len / 2;
    flap.position.set(Math.sin(am) * r * 1.11, h + 0.02, Math.cos(am) * r * 1.11);
    flap.rotation.y = am;
    g.add(flap);
  }
  const finial = new THREE.Mesh(new THREE.SphereGeometry(r * 0.07, 12, 10), mats().gold);
  finial.position.y = h + r * 0.84;
  g.add(finial);
  return g;
}

export function cushion(x: number, z: number, color: string, ry = 0): THREE.Mesh {
  const g = new THREE.SphereGeometry(0.4, 20, 12);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i);
    const sx = Math.sign(v.x) * Math.pow(Math.abs(v.x / 0.4), 0.45) * 0.45;
    const sz = Math.sign(v.z) * Math.pow(Math.abs(v.z / 0.4), 0.45) * 0.3;
    p.setXYZ(i, sx, v.y * 0.42, sz);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: clothTexture(color, '#c99b4a'), roughness: 0.85 }));
  m.position.set(x, 0.17, z);
  m.rotation.y = ry;
  m.castShadow = m.receiveShadow = true;
  return m;
}

export function carpet(w: number, d: number, x = 0, y = 0.012, z = 0, ry = 0): THREE.Mesh {
  const c = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: carpetTexture(), roughness: 0.96, normalMap: tex.linen_n }));
  c.rotation.set(-Math.PI / 2, 0, ry);
  c.position.set(x, y, z);
  c.receiveShadow = true;
  return c;
}

/** Interior of Afrasiab's pavilion. Table top is at y=1.0 */
export function pavilionInterior(): THREE.Group {
  const g = new THREE.Group();
  const cloth = (c: string, rep: number) => {
    const t = clothTexture(c, '#b48a46').clone();
    t.repeat.set(rep, 1);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, side: THREE.BackSide, normalMap: tex.linen_n });
  };
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 8.6, 4.6, 48, 1, true), cloth('#4a2a22', 10));
  wall.position.y = 2.3;
  wall.receiveShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(8.6, 3.6, 48, 1, true), cloth('#3a3027', 8));
  roof.position.y = 6.4;
  g.add(wall, roof);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(8.6, 48), new THREE.MeshStandardMaterial({ map: tex.dirt, color: '#8a6a4a', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  g.add(ground, carpet(6.4, 8.2), carpet(2.6, 3.6, -4.6, 0.016, -1, 0.5), carpet(2.6, 3.6, 4.6, 0.02, -1, -0.5));
  const wood = surface('planks', '#7a5334');
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 6.283 + 0.31;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 4.7, 12), wood);
    p.position.set(Math.cos(a) * 8.1, 2.35, Math.sin(a) * 8.1);
    p.castShadow = true;
    g.add(p);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 8, 16).rotateX(Math.PI / 2), mats().gold);
    band.position.set(p.position.x, 4.1, p.position.z);
    g.add(band);
  }
  // carved war table with the map
  g.add(block(3, 0.1, 2.1, wood, 0, 0.95, 0, 0.8));
  g.add(block(2.85, 0.14, 1.95, surface('planks', '#5c3d26'), 0, 0.84, 0, 0.8));
  for (const x of [-1.3, 1.3])
    for (const z of [-0.88, 0.88]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.86, 10), wood);
      leg.position.set(x, 0.43, z);
      leg.castShadow = true;
      g.add(leg);
    }
  const map = new THREE.Mesh(new THREE.PlaneGeometry(2.25, 1.68, 24, 18), new THREE.MeshStandardMaterial({ map: mapTexture(), roughness: 0.85 }));
  const mp = map.geometry.attributes.position;
  for (let i = 0; i < mp.count; i++) {
    const ex = Math.abs(mp.getX(i)) / 1.125, ey = Math.abs(mp.getY(i)) / 0.84;
    mp.setZ(i, Math.pow(Math.max(ex, ey), 12) * 0.035);
  }
  map.geometry.computeVertexNormals();
  map.rotation.x = -Math.PI / 2;
  map.position.y = 1.004;
  map.receiveShadow = true;
  g.add(map);
  for (const [x, z] of [[-0.45, -0.1], [-0.2, 0.25], [0.55, -0.3], [0.78, 0.2]]) {
    const stone = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 8), x < 0 ? mats().red : mats().iron);
    stone.position.set(x, 1.065, z);
    stone.castShadow = true;
    g.add(stone);
  }
  g.add(prop('ewer', 0.42, 1.28, 1.0, -0.72), prop('lamp', 0.28, -1.28, 1.0, -0.74, 0.6), prop('pot', 0.24, 1.22, 1.0, 0.7), prop('lamp', 0.28, -1.3, 1.0, 0.72, 2));
  g.add(prop('vase', 0.9, -5.6, 0, -4.4), prop('pot', 0.55, -4.8, 0, -5), prop('basket', 0.8, 5.4, 0, -4.6), prop('ewer', 0.8, 4.6, 0, -5.2), prop('vase', 0.7, 6.4, 0, -2.8));
  for (const [x, z, ry, c] of [[-3.2, -3.4, 0.6, '#7a1f18'], [-2.2, -4.2, 0.3, '#1f3556'], [3.2, -3.4, -0.6, '#7a1f18'], [2.2, -4.2, -0.3, '#5d4a1f']] as [number, number, number, string][]) g.add(cushion(x, z, c, ry));
  return g;
}
