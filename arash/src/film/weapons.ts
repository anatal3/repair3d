import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { tex } from './assets';
import { bannerTexture, featherTexture, shieldTexture } from './textures';

const std = (color: THREE.ColorRepresentation, roughness = 0.6, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

let M: Record<string, THREE.MeshStandardMaterial>;
export function mats() {
  M ??= {
    wood: std(0x8a6242, 0.7, 0, { map: tex.planks }),
    darkWood: std(0x4a2c18, 0.45, 0.05),
    horn: std(0x24160f, 0.3, 0.1),
    gold: std(0xd6a94f, 0.28, 0.95),
    bronze: std(0xa9783f, 0.34, 0.9),
    iron: std(0x555a60, 0.42, 0.85),
    leather: std(0x5a3319, 0.75, 0, { map: tex.linen }),
    string: std(0xe9dcbd, 0.8),
    red: std(0x8d231b, 0.75),
    black: std(0x17120f, 0.9),
    fur: std(0x3a2a1c, 1),
  };
  return M;
}

const mesh = (g: THREE.BufferGeometry, m: THREE.Material, shadow = true) => {
  const o = new THREE.Mesh(g, m);
  o.castShadow = shadow;
  return o;
};

/* -------------------------------- ARROW: origin at the nock, points along +Z -------------------------------- */
export function makeArrow(red = true): THREE.Group {
  const m = mats();
  const g = new THREE.Group();
  const L = 0.95;
  const shaft = new THREE.CylinderGeometry(0.0065, 0.0075, L, 10).rotateX(Math.PI / 2).translate(0, 0, L / 2);
  g.add(mesh(shaft, m.wood));
  // three-bladed forged head
  const blade = new THREE.Shape();
  blade.moveTo(0, 0);
  blade.quadraticCurveTo(0.025, 0.018, 0.022, 0.035);
  blade.quadraticCurveTo(0.01, 0.075, 0, 0.11);
  const bg = new THREE.ExtrudeGeometry(blade, { depth: 0.0015, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.001, bevelSegments: 1 });
  for (let i = 0; i < 3; i++) {
    const b = mesh(bg.clone().rotateX(Math.PI / 2).rotateZ((i / 3) * Math.PI * 2), m.bronze);
    b.position.z = L - 0.005;
    g.add(b);
  }
  g.add(mesh(new THREE.CylinderGeometry(0.0095, 0.0085, 0.05, 10).rotateX(Math.PI / 2).translate(0, 0, L - 0.005), m.gold));
  for (let i = 0; i < 3; i++) {
    const fm = new THREE.MeshStandardMaterial({ map: featherTexture(i === 0 && red ? '#b3362a' : '#efe7d6'), transparent: false, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 });
    const f = mesh(new THREE.PlaneGeometry(0.15, 0.026).rotateY(Math.PI / 2).translate(0, 0.019, 0.125), fm);
    f.rotation.z = (i / 3) * Math.PI * 2;
    g.add(f);
  }
  for (const z of [0.035, 0.215, L - 0.05]) g.add(mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.016, 10).rotateX(Math.PI / 2).translate(0, 0, z), m.red));
  g.add(mesh(new THREE.CylinderGeometry(0.008, 0.0095, 0.025, 8).rotateX(Math.PI / 2), m.horn));
  return g;
}

/* -------------------------------- COMPOSITE RECURVE BOW: Y = limb axis, +Z = target -------------------------------- */
function taperedTube(curve: THREE.Curve<THREE.Vector3>, segs: number, r0: number, r1: number, flat = 0.6): THREE.BufferGeometry {
  const g = new THREE.TubeGeometry(curve, segs, 1, 10, false);
  const p = g.attributes.position as THREE.BufferAttribute;
  const c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    curve.getPointAt(i / segs, c);
    const r = THREE.MathUtils.lerp(r0, r1, i / segs);
    for (let j = 0; j <= 10; j++) {
      const k = i * 11 + j;
      v.fromBufferAttribute(p, k).sub(c);
      v.multiplyScalar(r);
      v.z *= flat;
      p.setXYZ(k, c.x + v.x, c.y + v.y, c.z + v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

export interface Bow {
  group: THREE.Group;
  /** draw 0..1, optional string vibration offset */
  set(draw: number, vib?: number, nockDistance?: number): void;
  nockZ(): number;
}

export function makeBow(): Bow {
  const m = mats();
  const group = new THREE.Group();
  group.add(mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.17, 14), m.leather));
  for (let i = -3; i <= 3; i++) {
    const ring = mesh(new THREE.TorusGeometry(0.0215, 0.0028, 6, 16).rotateX(Math.PI / 2), Math.abs(i) === 3 ? m.gold : m.red);
    ring.position.y = i * 0.027;
    group.add(ring);
  }
  const limbs = [1, -1].map((s) => {
    const limb = mesh(new THREE.BufferGeometry(), m.darkWood);
    const tip = mesh(new THREE.BufferGeometry(), m.horn);
    const band = mesh(new THREE.TorusGeometry(0.019, 0.005, 6, 14).rotateX(Math.PI / 2), m.gold);
    const band2 = band.clone();
    group.add(limb, tip, band, band2);
    return { s, limb, tip, band, band2 };
  });
  const sg = new THREE.CylinderGeometry(0.0028, 0.0028, 1, 6);
  const strings = [mesh(sg, m.string, false), mesh(sg, m.string, false)];
  group.add(...strings);
  const tipP = [new THREE.Vector3(), new THREE.Vector3()];
  const nock = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const d3 = new THREE.Vector3();
  let last = -1;
  let nz = -0.16;
  const bow: Bow = {
    group,
    nockZ: () => nz,
    set(draw, vib = 0, nockDistance) {
      const d = THREE.MathUtils.clamp(draw, 0, 1);
      if (Math.abs(d - last) > 0.004) {
        last = d;
        limbs.forEach(({ s, limb, tip, band, band2 }) => {
          const V = (y: number, z: number) => new THREE.Vector3(0, s * y, z);
          const main = new THREE.CatmullRomCurve3([V(0.08, 0), V(0.25, 0.012 - 0.05 * d), V(0.45, -0.055 - 0.11 * d), V(0.6 - 0.035 * d, -0.11 - 0.17 * d)]);
          const end = new THREE.CatmullRomCurve3([V(0.6 - 0.035 * d, -0.11 - 0.17 * d), V(0.67 - 0.055 * d, -0.11 - 0.2 * d), V(0.73 - 0.065 * d, -0.065 - 0.2 * d)]);
          limb.geometry.dispose();
          tip.geometry.dispose();
          limb.geometry = taperedTube(main, 22, 0.023, 0.014, 0.55);
          tip.geometry = taperedTube(end, 8, 0.014, 0.007, 0.8);
          main.getPointAt(0.33, band.position);
          main.getPointAt(0.98, band2.position);
          end.getPointAt(0.82, tipP[s === 1 ? 0 : 1]);
        });
      }
      nz = nockDistance !== undefined ? -nockDistance : -0.155 - d * 0.5;
      nock.set(0, 0, nz + vib);
      strings.forEach((st, i) => {
        d3.subVectors(nock, tipP[i]);
        const len = d3.length();
        st.position.copy(tipP[i]).addScaledVector(d3, 0.5);
        st.scale.set(1, len, 1);
        st.quaternion.setFromUnitVectors(up, d3.normalize());
      });
    },
  };
  bow.set(0);
  return bow;
}

/* -------------------------------- QUIVER -------------------------------- */
export function makeQuiver(): THREE.Group {
  const m = mats();
  const q = new THREE.Group();
  q.add(mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.6, 16, 1, false), m.leather));
  for (const y of [-0.29, -0.1, 0.18, 0.29]) {
    const r = mesh(new THREE.TorusGeometry(0.05 + (y + 0.3) * 0.034, 0.007, 8, 20).rotateX(Math.PI / 2), m.gold);
    r.position.y = y;
    q.add(r);
  }
  for (let i = 0; i < 6; i++) {
    const a = makeArrow(i % 2 === 0);
    a.scale.setScalar(0.74);
    a.rotation.x = Math.PI / 2; // nock points up, head down inside quiver
    a.position.set(Math.cos(i * 1.05) * 0.032, 0.45, Math.sin(i * 1.05) * 0.032);
    q.add(a);
  }
  return q;
}

export function makeSpear(): THREE.Group {
  const m = mats();
  const s = new THREE.Group(); // origin at butt, +Y up
  s.add(mesh(new THREE.CylinderGeometry(0.017, 0.019, 2.25, 8).translate(0, 1.125, 0), m.wood));
  const head = mesh(new THREE.SphereGeometry(0.05, 10, 10).scale(0.8, 2.8, 0.25).translate(0, 2.37, 0), m.iron);
  s.add(head, mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.08, 8).translate(0, 2.23, 0), m.bronze));
  s.add(mesh(new THREE.ConeGeometry(0.055, 0.16, 10, 1, true).translate(0, 2.13, 0), m.red));
  return s;
}

export function makeStaff(): THREE.Group {
  const s = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.015, 0.6, 0.01), new THREE.Vector3(-0.01, 1.15, 0), new THREE.Vector3(0.02, 1.38, 0.02)]);
  s.add(mesh(taperedTube(curve, 14, 0.017, 0.028, 1), mats().darkWood));
  return s;
}

/**
 * Round shield small enough to be carried beside the body (about 60 cm).
 * Face looks along +Z; the grip is on the back (−Z) so a hand can close on it.
 */
export function makeShield(side: 'iran' | 'turan', damaged = false): THREE.Group {
  const g = new THREE.Group();
  const R = 0.3;
  const cap = new THREE.SphereGeometry(R, 28, 10, 0, Math.PI * 2, 0, 0.62).rotateX(Math.PI / 2);
  const pos = cap.attributes.position;
  const uv = cap.attributes.uv;
  const rim = R * Math.sin(0.62);
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / (2 * rim) + 0.5, pos.getY(i) / (2 * rim) + 0.5);
    if (damaged && Math.atan2(pos.getY(i), pos.getX(i)) > 2.1 && Math.hypot(pos.getX(i), pos.getY(i)) > rim * 0.9) {
      pos.setXY(i, pos.getX(i) * 0.84, pos.getY(i) * 0.84);
    }
  }
  cap.translate(0, 0, -R * Math.cos(0.62));
  g.add(mesh(cap, new THREE.MeshStandardMaterial({ map: shieldTexture(side), roughness: 0.62, metalness: 0.22, side: THREE.DoubleSide })));
  g.add(mesh(new THREE.TorusGeometry(rim, 0.012, 8, 28), mats().bronze));
  g.add(mesh(new THREE.SphereGeometry(0.045, 14, 10).scale(1, 1, 0.65).translate(0, 0, 0.045), mats().gold));
  // grip and arm strap, so the disc reads as held rather than welded to the body
  const grip = mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.16, 8), mats().darkWood);
  grip.rotation.x = Math.PI / 2;
  grip.position.set(0, 0, -0.055);
  const strap = mesh(new THREE.TorusGeometry(0.055, 0.008, 6, 14), mats().leather);
  strap.position.set(0, 0.02, -0.04);
  g.add(grip, strap);
  g.userData.radius = rim;
  return g;
}

export interface Banner { group: THREE.Group; wave(t: number, wind: number): void }
export function makeBanner(side: 'iran' | 'turan', h = 4.4, phase = 0): Banner {
  const m = mats();
  const group = new THREE.Group();
  group.add(mesh(new THREE.CylinderGeometry(0.035, 0.05, h, 8).translate(0, h / 2, 0), m.wood));
  group.add(mesh(new THREE.OctahedronGeometry(0.13).scale(1, 1.6, 0.4).translate(0, h + 0.18, 0), m.gold));
  group.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.15, 6).rotateZ(Math.PI / 2).translate(0.55, h - 0.08, 0), m.wood));
  const geo = new THREE.PlaneGeometry(1.05, 2.1, 10, 18).translate(0.57, h - 1.14, 0);
  const base = Float32Array.from(geo.attributes.position.array);
  const cloth = mesh(geo, new THREE.MeshStandardMaterial({ map: bannerTexture(side), side: THREE.DoubleSide, roughness: 0.85 }));
  group.add(cloth);
  return {
    group,
    wave(t, wind) {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = base[i * 3], y = base[i * 3 + 1];
        const w = (h - 0.1 - y) / 2.1;
        p.setZ(i, Math.sin(t * (2.4 + wind * 2.5) - y * 2.4 + x * 2.2 + phase) * (0.06 + wind * 0.2) * w + wind * 0.35 * w * w);
      }
      p.needsUpdate = true;
      geo.computeVertexNormals();
    },
  };
}

/** Small saddle blanket + saddle used on the horses. */
export function makeSaddle(color: string): THREE.Group {
  const g = new THREE.Group();
  const blanket = new THREE.CylinderGeometry(0.34, 0.34, 0.7, 16, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2);
  g.add(mesh(blanket, new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide, map: tex.linen })));
  const seat = mesh(mergeGeometries([new THREE.SphereGeometry(0.2, 12, 8).scale(1, 0.45, 1.35).translate(0, 0.33, 0), new THREE.SphereGeometry(0.1, 8, 8).scale(1.4, 1, 0.6).translate(0, 0.4, 0.22)])!, mats().leather);
  g.add(seat);
  return g;
}
