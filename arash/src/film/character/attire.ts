import * as THREE from 'three';
import { tex } from '../assets';
import { Strand, ribbons, rng } from './groom';
import { Radius, wound } from './headgear';
import { strandMaterial, withRim } from './shading';
import { stripedCloth } from './textiles';

const V = THREE.Vector3;
const cache = new Map<string, THREE.MeshStandardMaterial>();
function sashCloth(color: string): THREE.MeshStandardMaterial {
  let m = cache.get(color);
  if (!m) cache.set(color, (m = withRim(new THREE.MeshStandardMaterial({ map: stripedCloth(color, '#d9ae58'), roughness: 0.82, normalMap: tex.linen_n, normalScale: new THREE.Vector2(0.9, 0.9), side: THREE.DoubleSide }))));
  return m;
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
export function makeSash(color: string, body: Radius, skirtTop: number, tails: boolean): THREE.Group {
  const g = new THREE.Group();
  const cloth = sashCloth(color);
  // never inside the top of the skirt, which is an ellipse
  const R = (th: number, y: number) => Math.max(body(th, y), skirtTop ? 1 / Math.hypot(Math.sin(th) / skirtTop, Math.cos(th) / (skirtTop * 0.86)) : 0) + 0.008;
  const turns: [number, number, number][] = [[-0.038, 0.009, 0], [-0.012, -0.012, 0.005], [0.012, 0.007, 0.002]];
  turns.forEach(([y0, tilt, off], i) =>
    add(g, wound(72, 8, -Math.PI, Math.PI, (th, v) => {
      const y = y0 + v * 0.031 + tilt * Math.sin(th + i * 2);
      const edge = v === 0 || v === 1 ? -0.006 : 0;
      return [R(th, y) + off + 0.0065 * Math.sin(Math.PI * v) + edge + 0.0022 * Math.sin(th * 21 + v * 8 + i * 3) * Math.sin(Math.PI * v), y];
    }, 2), cloth),
  );
  const th = 0.55;
  const out = new V(Math.sin(th), 0, Math.cos(th)), across = new V(Math.cos(th), 0, -Math.sin(th));
  const knot = out.clone().multiplyScalar(R(th, 0) + 0.014).setY(-0.01);
  add(g, new THREE.TorusKnotGeometry(0.015, 0.0095, 64, 10, 2, 3).scale(1.15, 1, 0.75), cloth).position.copy(knot);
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
