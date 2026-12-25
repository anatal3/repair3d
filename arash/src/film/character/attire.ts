import * as THREE from 'three';
import { tex } from '../assets';
import { Strand, ribbons, rng } from './groom';
import { Radius, wound } from './headgear';
import { strandMaterial, withRim } from './shading';
import { engraving, stripedCloth } from './textiles';

const V = THREE.Vector3;
const cache = new Map<string, THREE.MeshStandardMaterial>();
function sashCloth(color: string): THREE.MeshStandardMaterial {
  let m = cache.get(color);
  if (!m) cache.set(color, (m = withRim(new THREE.MeshStandardMaterial({ map: stripedCloth(color, '#d9ae58'), roughness: 0.82, normalMap: tex.linen_n, normalScale: new THREE.Vector2(0.9, 0.9), side: THREE.DoubleSide }))));
  return m;
}

let goldTorqueMat: THREE.MeshStandardMaterial | null = null;
let turquoiseMat: THREE.MeshPhysicalMaterial | null = null;
let pearlNeckMat: THREE.MeshPhysicalMaterial | null = null;
function jewelryMats() {
  if (!goldTorqueMat) {
    const map = engraving('#e4ba62', '#82571a');
    goldTorqueMat = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.5, metalness: 0.88, roughness: 0.28, envMapIntensity: 1.4 });
    turquoiseMat = new THREE.MeshPhysicalMaterial({ color: '#1b948e', roughness: 0.1, clearcoat: 1, metalness: 0.15, envMapIntensity: 1.8 });
    pearlNeckMat = new THREE.MeshPhysicalMaterial({ color: '#f6eedb', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1 });
  }
  return { gold: goldTorqueMat, gem: turquoiseMat!, pearl: pearlNeckMat! };
}

/**
 * Authentic Achaemenid / Sasanian golden torque collar necklace (طوق زرین هخامنشی)
 * with pearl drops and turquoise center pendant, fitted around the base of the neck.
 */
export function makePersianTorque(): THREE.Group {
  const g = new THREE.Group();
  const { gold, gem, pearl } = jewelryMats();
  const pts: THREE.Vector3[] = [];
  const N = 32;
  for (let i = 0; i <= N; i++) {
    const a = -Math.PI * 0.88 + (i / N) * Math.PI * 1.76;
    const front = Math.max(0, Math.cos(a));
    const rx = 0.068 + front * 0.008;
    const rz = 0.068 + front * 0.015;
    const y = -front * 0.026;
    pts.push(new V(Math.sin(a) * rx, y, Math.cos(a) * rz));
  }
  const ring = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0044, 8, false), gold);
  ring.receiveShadow = true;
  g.add(ring);
  // Central turquoise & gold lotus pendant
  const pend = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.0035, 10).rotateX(Math.PI / 2), gold);
  pend.position.set(0, -0.032, 0.086);
  const stone = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 10, 8).scale(1, 1.2, 0.55), gem);
  stone.position.set(0, -0.032, 0.088);
  g.add(pend, stone);
  // Flanking small pearls along the front arc
  const pGeo = new THREE.SphereGeometry(0.003, 7, 6);
  for (const a of [-0.55, -0.36, -0.18, 0.18, 0.36, 0.55]) {
    const front = Math.cos(a);
    const bead = new THREE.Mesh(pGeo, pearl);
    bead.position.set(Math.sin(a) * (0.068 + front * 0.008), -front * 0.026 - 0.007, Math.cos(a) * (0.068 + front * 0.016));
    g.add(bead);
  }
  return g;
}

const add = (g: THREE.Group, geo: THREE.BufferGeometry, m: THREE.Material) => {
  const o = new THREE.Mesh(geo, m);
  o.castShadow = o.receiveShadow = true;
  g.add(o);
  return o;
};

/**
 * A long shawl (شال) wound three times round the waist, knotted at the side, its fringed ends
 * hanging in front. Built around the waist centre in bind space.
 */
export function makeSash(color: string, body: Radius, skirtTop: number, tails: boolean, jeweled = false): THREE.Group {
  const g = new THREE.Group();
  const cloth = sashCloth(color);
  // never inside the top of the skirt, which is an ellipse
  const R = (th: number, y: number) => Math.max(body(th, y), skirtTop ? 1 / Math.hypot(Math.sin(th) / skirtTop, Math.cos(th) / (skirtTop * 0.86)) : 0) + 0.008;
  const turns: [number, number, number][] = [[-0.038, 0.009, 0], [-0.012, -0.012, 0.005], [0.012, 0.007, 0.002]];
  turns.forEach(([y0, tilt, off], i) =>
    add(g, wound(56, 6, -Math.PI, Math.PI, (th, v) => {
      const y = y0 + v * 0.031 + tilt * Math.sin(th + i * 2);
      const edge = v === 0 || v === 1 ? -0.006 : 0;
      return [R(th, y) + off + 0.0065 * Math.sin(Math.PI * v) + edge + 0.0022 * Math.sin(th * 21 + v * 8 + i * 3) * Math.sin(Math.PI * v), y];
    }, 2), cloth),
  );
  if (jeweled) {
    const { gold, gem } = jewelryMats();
    const frontR = R(0, -0.005) + 0.014;
    const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.007, 12).rotateX(Math.PI / 2), gold);
    clasp.position.set(0, -0.006, frontR);
    const inlay = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8).scale(1.15, 0.9, 0.45), gem);
    inlay.position.set(0, -0.006, frontR + 0.0035);
    g.add(clasp, inlay);
  }
  const th = 0.55;
  const out = new V(Math.sin(th), 0, Math.cos(th)), across = new V(Math.cos(th), 0, -Math.sin(th));
  const knot = out.clone().multiplyScalar(R(th, 0) + 0.014).setY(-0.01);
  add(g, new THREE.TorusKnotGeometry(0.015, 0.0095, 48, 8, 2, 3).scale(1.15, 1, 0.75), cloth).position.copy(knot);
  if (!tails) return g;
  const r = rng(31);
  const fringe: Strand[] = [];
  for (const [side, length] of [[-1, 0.33], [1, 0.26]] as const) {
    const at = (u: number, t: number) => {
      const w = 0.036 + 0.028 * t;
      return knot.clone()
        .addScaledVector(across, (u - 0.5) * w + side * (0.008 + t * 0.028))
        .addScaledVector(out, 0.012 + t * (skirtTop ? 0.082 : 0.022) + Math.sin(u * Math.PI * 3 + t * 5 + side) * w * 0.12)
        .setY(knot.y - 0.008 - t * length);
    };
    const geo = new THREE.PlaneGeometry(1, 1, 8, 18);
    const p = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + 0.5, t = 0.5 - p.getY(i);
      const q = at(u, t);
      p.setXYZ(i, q.x, q.y, q.z);
      uv.setXY(i, t * 1.5, u);
    }
    geo.computeVertexNormals();
    add(g, geo, cloth);
    for (let i = 0; i < 34; i++) {
      const u = (i + r()) / 34;
      const root = at(u, 1);
      fringe.push({ pts: [root, root.clone().add(new V((r() - 0.5) * 0.008, -0.018, 0.002)), root.clone().add(new V((r() - 0.5) * 0.014, -0.034 - r() * 0.008, 0.003))], normal: out.clone(), rnd: r(), joints: [0, 0, 0, 0], weights: [1, 0, 0, 0] });
    }
  }
  const tassels = new THREE.Mesh(ribbons(fringe, new THREE.Matrix4(), false), strandMaterial('#c99a45', 0.0022, 'static'));
  tassels.userData.strands = true;
  g.add(tassels);
  return g;
}
