import * as THREE from 'three';
import { skyTex } from '../assets';

export type SkyName = 'dawn' | 'dust' | 'day' | 'noon' | 'gold' | 'dusk';
export interface SkyInfo { sunU: number; horizon: THREE.Color }

const infoCache = new Map<SkyName, SkyInfo>();
export function skyInfo(name: SkyName): SkyInfo {
  let i = infoCache.get(name);
  if (i) return i;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(skyTex[name].image as HTMLImageElement, 0, 0, 256, 128);
  const d = g.getImageData(0, 0, 256, 128).data;
  let best = -1, bu = 0.5;
  for (let y = 0; y < 62; y++)
    for (let x = 0; x < 256; x++) {
      const k = (y * 256 + x) * 4;
      const l = d[k] * 1.2 + d[k + 1] + d[k + 2] * 0.6 + (y > 30 ? 8 : 0);
      if (l > best) {
        best = l;
        bu = x / 256;
      }
    }
  const h = [0, 0, 0];
  for (let x = 0; x < 256; x++) {
    const k = (60 * 256 + x) * 4;
    h[0] += d[k];
    h[1] += d[k + 1];
    h[2] += d[k + 2];
  }
  i = { sunU: bu, horizon: new THREE.Color().setRGB(h[0] / 65280, h[1] / 65280, h[2] / 65280, THREE.SRGBColorSpace) };
  infoCache.set(name, i);
  return i;
}

export class Sky {
  readonly mesh: THREE.Mesh;
  private u = {
    tA: { value: null as THREE.Texture | null },
    tB: { value: null as THREE.Texture | null },
    rotA: { value: 0 },
    rotB: { value: 0 },
    blend: { value: 0 },
    tint: { value: new THREE.Color(1, 1, 1) },
    haze: { value: new THREE.Color(0.7, 0.7, 0.7) },
    time: { value: 0 },
  };
  private env = new Map<SkyName, THREE.Texture>();
  private pmrem: THREE.PMREMGenerator;
  constructor(renderer: THREE.WebGLRenderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(900, 48, 24),
      new THREE.ShaderMaterial({
        uniforms: this.u,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
        fragmentShader: `
          uniform sampler2D tA, tB; uniform float rotA, rotB, blend, time; uniform vec3 tint, haze; varying vec3 vDir;
          vec3 samp(sampler2D t, float rot, vec3 d){
            vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5 + rot + time * 0.00035, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
            return textureGrad(t, uv, vec2(0.0005, 0.0), vec2(0.0, 0.001)).rgb;
          }
          void main(){
            vec3 d = normalize(vDir);
            vec3 d2 = vec3(d.x, max(d.y, 0.004), d.z);
            vec3 c = mix(samp(tA, rotA, d2), samp(tB, rotB, d2), blend) * tint * 1.18;
            c = mix(haze, c, smoothstep(-0.015, 0.11, d.y));
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
  }
  /** Returns the horizon (fog) colour after tinting. sunAzimuth is measured like atan2(z,x). */
  set(scene: THREE.Scene, a: SkyName, b: SkyName, blend: number, sunAzimuth: number, tint: THREE.Color, time: number): THREE.Color {
    const ia = skyInfo(a), ib = skyInfo(b);
    const want = sunAzimuth / (Math.PI * 2) + 0.5;
    this.u.tA.value = skyTex[a];
    this.u.tB.value = skyTex[b];
    this.u.rotA.value = ia.sunU - want;
    this.u.rotB.value = ib.sunU - want;
    this.u.blend.value = blend;
    this.u.tint.value.copy(tint);
    this.u.time.value = time;
    const haze = ia.horizon.clone().lerp(ib.horizon, blend).multiply(tint).multiplyScalar(1.1);
    this.u.haze.value.copy(haze);
    const key = blend < 0.5 ? a : b;
    let env = this.env.get(key);
    if (!env) {
      env = this.pmrem.fromEquirectangular(skyTex[key]).texture;
      this.env.set(key, env);
    }
    scene.environment = env;
    scene.environmentRotation.set(0, (blend < 0.5 ? this.u.rotA.value : this.u.rotB.value) * Math.PI * 2, 0);
    return haze;
  }
  dispose() {
    this.env.forEach((t) => t.dispose());
    this.pmrem.dispose();
  }
}
