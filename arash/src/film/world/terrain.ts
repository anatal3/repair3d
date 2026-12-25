import * as THREE from 'three';
import { tex } from '../assets';
import { fbm, smooth } from './noise';

export type Weights = [grass: number, dirt: number, rock: number, snow: number];
export interface TerrainOpts {
  width: number;
  depth: number;
  segX: number;
  segZ: number;
  cx?: number;
  cz?: number;
  height: (x: number, z: number) => number;
  weights?: (x: number, y: number, z: number, slope: number) => Weights;
  tint?: (x: number, y: number, z: number) => [number, number, number];
}

let material: THREE.MeshStandardMaterial | null = null;
export function terrainMaterial(): THREE.MeshStandardMaterial {
  if (material) return material;
  const m = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0, vertexColors: true, envMapIntensity: 0.7 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      tGrass: { value: tex.meadow }, tDirt: { value: tex.dirt }, tRock: { value: tex.rock }, tSnow: { value: tex.snow },
      tRockN: { value: tex.rock_n }, tDirtN: { value: tex.dirt_n },
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 splat; varying vec4 vSplat; varying vec3 vWPos; varying vec3 vWNrm;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvSplat = splat; vWPos = (modelMatrix * vec4(transformed,1.0)).xyz; vWNrm = normalize(mat3(modelMatrix) * objectNormal);');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D tGrass, tDirt, tRock, tSnow, tRockN, tDirtN; varying vec4 vSplat; varying vec3 vWPos; varying vec3 vWNrm;
        vec3 detail(sampler2D t, vec2 uv){ vec3 a = texture2D(t, uv).rgb; vec3 b = texture2D(t, uv * 0.173 + 0.37).rgb; return a * (0.45 + 1.9 * dot(b, vec3(0.333))) ; }
        vec3 tri(sampler2D t, vec3 p, vec3 n, float sc){ vec3 w = pow(abs(n), vec3(4.0)); w /= dot(w, vec3(1.0));
          return texture2D(t, p.zy*sc).rgb*w.x + texture2D(t, p.xz*sc).rgb*w.y + texture2D(t, p.xy*sc).rgb*w.z; }`,
      )
      .replace(
        '#include <map_fragment>',
        `vec3 cg = detail(tGrass, vWPos.xz * 0.21);
        vec3 cd = detail(tDirt, vWPos.xz * 0.19);
        vec3 cr = tri(tRock, vWPos, vWNrm, 0.11) * (0.5 + 1.6 * tri(tRock, vWPos, vWNrm, 0.017).g);
        vec3 cs = texture2D(tSnow, vWPos.xz * 0.12).rgb * 1.2;
        vec4 w = vSplat * vec4(0.35 + cg.g, 0.35 + cd.r, 0.35 + cr.g, 0.6 + cs.b);
        w = pow(w, vec4(2.5)); w /= max(1e-4, w.x + w.y + w.z + w.w);
        diffuseColor.rgb *= cg * w.x * vec3(1.45, 1.75, 1.05) + cd * w.y * vec3(2.0, 1.75, 1.4) + cr * w.z * vec3(1.35, 1.3, 1.22) + cs * w.w;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          vec3 wn = normalize(vWNrm);
          vec3 nr = texture2D(tRockN, abs(wn.y) > 0.6 ? vWPos.xz * 0.11 : vec2(vWPos.x + vWPos.z, vWPos.y) * 0.11).xyz * 2.0 - 1.0;
          vec3 nd = texture2D(tDirtN, vWPos.xz * 0.19).xyz * 2.0 - 1.0;
          vec3 b = mix(nd * 0.8, nr * 1.6, smoothstep(0.2, 0.7, vSplat.z));
          wn = normalize(wn + vec3(b.x, 0.0, b.y) * (1.0 - vSplat.w * 0.8));
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
        }`,
      );
  };
  material = m;
  return m;
}

export function makeTerrain(o: TerrainOpts): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(o.width, o.depth, o.segX, o.segZ).rotateX(-Math.PI / 2);
  geo.translate(o.cx ?? 0, 0, o.cz ?? 0);
  const p = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, o.height(p.getX(i), p.getZ(i)));
  geo.computeVertexNormals();
  const n = geo.attributes.normal;
  const splat = new Float32Array(p.count * 4);
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const slope = 1 - n.getY(i);
    const w = o.weights ? o.weights(x, y, z, slope) : autoWeights(x, y, z, slope);
    splat.set(w, i * 4);
    const t = o.tint ? o.tint(x, y, z) : [1, 1, 1];
    const v = 1 + fbm(x * 0.03, z * 0.03, 3) * 0.35;
    col.set([t[0] * v, t[1] * v, t[2] * v], i * 3);
  }
  geo.setAttribute('splat', new THREE.BufferAttribute(splat, 4));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(geo, terrainMaterial());
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  // exact height of the rendered triangles, so feet stand on what is actually drawn
  const x0 = (o.cx ?? 0) - o.width / 2, z0 = (o.cz ?? 0) - o.depth / 2, sx = o.width / o.segX, sz = o.depth / o.segZ, row = o.segX + 1;
  mesh.userData.ground = (x: number, z: number) => {
    const fx = THREE.MathUtils.clamp((x - x0) / sx, 0, o.segX - 0.001), fz = THREE.MathUtils.clamp((z - z0) / sz, 0, o.segZ - 0.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const a = p.getY(j * row + i), b = p.getY((j + 1) * row + i), c = p.getY((j + 1) * row + i + 1), d = p.getY(j * row + i + 1);
    return u + v <= 1 ? a + (d - a) * u + (b - a) * v : c + (b - c) * (1 - u) + (d - c) * (1 - v);
  };
  return mesh;
}

export function autoWeights(x: number, y: number, z: number, slope: number, snowLine = 60): Weights {
  const rock = smooth(0.14, 0.34, slope + fbm(x * 0.09, z * 0.09, 3) * 0.08);
  const snow = smooth(snowLine - 6, snowLine + 8, y + fbm(x * 0.07, z * 0.07, 4) * 16) * (1 - rock * 0.55);
  const dirt = smooth(0.0, 0.35, fbm(x * 0.045 + 9, z * 0.045, 4) + slope * 1.6 + smooth(snowLine * 0.4, snowLine * 0.8, y) * 0.5);
  const rest = (1 - snow) * (1 - rock);
  return [rest * (1 - dirt), rest * dirt, rock * (1 - snow), snow];
}

/**
 * Damavand: a tall, concave stratovolcano with radial gullies and streaked snow cap.
 * Returned mesh is centred on (0,0) with its base at y=0.
 */
export function makeDamavand(radius: number, height: number): THREE.Mesh {
  const rings = 140, seg = 320;
  const pos: number[] = [], idx: number[] = [];
  for (let r = 0; r <= rings; r++) {
    const t = r / rings; // 0 summit, 1 foot
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const gully = (fbm(ca * 9 + t * 1.5, sa * 9, 4) * 0.55 + Math.abs(fbm(ca * 22, sa * 22 + t * 4, 3)) * 0.45) * smooth(0.04, 0.3, t);
      const rr = radius * Math.pow(t, 1.08) * (1 + fbm(ca * 2.1, sa * 2.1, 4) * 0.22 * t) + radius * 0.035;
      let y = height * Math.pow(1 - t, 1.75);
      y += gully * height * 0.085 * (1 - t * 0.7) + fbm(ca * rr * 0.09, sa * rr * 0.09, 5) * height * 0.035;
      if (r === 0) y = height * 0.985;
      pos.push(ca * rr, y, sa * rr);
    }
  }
  for (let r = 0; r < rings; r++)
    for (let s = 0; s < seg; s++) {
      const a = r * (seg + 1) + s, b = a + seg + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  // cap the crater
  const c = pos.length / 3;
  pos.push(0, height * 0.965, 0);
  for (let s = 0; s < seg; s++) idx.push(c, s + 1, s);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const n = geo.attributes.normal;
  const count = pos.length / 3;
  const splat = new Float32Array(count * 4);
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    const h = y / height;
    const a = Math.atan2(z, x);
    const slope = 1 - n.getY(i);
    const streak = fbm(Math.cos(a) * 16, Math.sin(a) * 16, 4) * 0.2 + fbm(x * 0.12, z * 0.12, 3) * 0.08;
    const snow = smooth(0.48, 0.58, h + streak);
    const rock = smooth(0.1, 0.28, h + slope * 0.3) * (1 - snow);
    const g = (1 - rock) * (1 - snow);
    const d = smooth(0, 0.3, fbm(x * 0.05, z * 0.05, 3) + h * 2);
    splat.set([g * (1 - d), g * d, rock, snow], i * 4);
    const warm = 0.85 + fbm(x * 0.05, z * 0.05, 4) * 0.35;
    col.set(snow > 0.5 ? [1.02, 1.03, 1.06] : [warm * 0.95, warm * 0.86, warm * 0.8], i * 3);
  }
  geo.setAttribute('splat', new THREE.BufferAttribute(splat, 4));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(geo, terrainMaterial());
  m.receiveShadow = true;
  return m;
}
