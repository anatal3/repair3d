import * as THREE from 'three';
import { tex } from '../assets';

/** rim light shared by every character; the engine tints it with the sky of the current shot */
export const rim = { uRimColor: { value: new THREE.Color('#aebfe8') }, uRimK: { value: 0.55 } };

/** anchors of the face in model (bind) space */
export interface Face {
  eyeX: number;
  eyeY: number;
  eyeZ: number;
  female: boolean;
}

const NOISE = `
float gHash(vec3 p){ p = fract(p*0.3183099 + vec3(0.1,0.2,0.3)); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float gNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(gHash(i), gHash(i+vec3(1,0,0)), f.x), mix(gHash(i+vec3(0,1,0)), gHash(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(gHash(i+vec3(0,0,1)), gHash(i+vec3(1,0,1)), f.x), mix(gHash(i+vec3(0,1,1)), gHash(i+vec3(1,1,1)), f.x), f.y), f.z); }
float gBand(float x, float a, float b, float e){ return smoothstep(a - e, a + e, x) * (1.0 - smoothstep(b - e, b + e, x)); }
`;
const RIM = `totalEmissiveRadiance += uRimColor * (diffuseColor.rgb * 0.9 + 0.025) * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0) * uRimK;`;

interface Parts {
  pars?: string;
  map?: string;
  surface?: string;
  normal?: string;
  lights?: string;
}

type Shader = THREE.WebGLProgramParametersWithUniforms;

function patch(sh: Shader, uniforms: Record<string, THREE.IUniform>, parts: Parts): void {
  Object.assign(sh.uniforms, uniforms, rim);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 aBind;\nvarying vec3 vBind;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = aBind;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vBind;\nuniform vec3 uRimColor; uniform float uRimK;\n${NOISE}\n${parts.pars ?? ''}`)
    .replace('#include <map_fragment>', `#include <map_fragment>\n${parts.map ?? ''}`)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${parts.surface ?? ''}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${parts.normal ?? ''}`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${RIM}`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${parts.lights ?? ''}`);
}

/** bump from a procedural height field, using screen-space derivatives */
const bumpFrom = (height: string) => `{
  float fade = 1.0 - smoothstep(0.0005, 0.0016, length(fwidth(vBind)));
  float h = (${height}) * fade;
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  normal = normalize(abs(det) * normal - grad);
}`;

const toPhysical = (m: THREE.MeshStandardMaterial): THREE.MeshPhysicalMaterial => {
  const p = new THREE.MeshPhysicalMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(p, m);
  p.defines = { STANDARD: '', PHYSICAL: '' };
  return p;
};

const cache = new Map<string, THREE.Material>();
function cached<T extends THREE.Material>(key: string, make: () => T): T {
  let m = cache.get(key) as T | undefined;
  if (!m) cache.set(key, (m = make()));
  return m;
}

/* ----------------------------------------------------------------------------------------------- skin */
const wrapChunk = () =>
  THREE.ShaderChunk.lights_physical_pars_fragment.replace(
    'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',
    `reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );
     float wrapL = saturate( ( dot( geometryNormal, directLight.direction ) + 0.42 ) / 1.42 );
     reflectedLight.directDiffuse += max( wrapL - dotNL, 0.0 ) * directLight.color * BRDF_Lambert( material.diffuseContribution ) * vec3( 0.95, 0.38, 0.24 );`,
  );

export function skinMaterial(src: THREE.MeshStandardMaterial, tint: string, face: Face, stubble: number, hairColor: string): THREE.MeshPhysicalMaterial {
  return cached(`skin|${src.uuid}|${tint}|${face.female}|${stubble}|${hairColor}`, () => {
    const p = toPhysical(src);
    p.color.set(tint).lerp(new THREE.Color('#ffffff'), 0.66);
    p.roughness = 0.56;
    p.metalness = 0;
    p.roughnessMap = null;
    p.sheen = 0.22;
    p.sheenColor = new THREE.Color('#ffd4b0');
    p.sheenRoughness = 0.5;
    p.specularIntensity = 0.75;
    p.envMapIntensity = 0.5;
    if (p.normalMap) p.normalScale.setScalar(0.9);
    const uniforms = {
      uFace: { value: new THREE.Vector3(face.eyeX, face.eyeY, face.eyeZ) },
      uLip: { value: new THREE.Color(face.female ? '#a8474c' : '#914a41') },
      uLipK: { value: face.female ? 0.62 : 0.42 },
      uBlush: { value: face.female ? 0.85 : 0.55 },
      uStubble: { value: stubble },
      uStubbleColor: { value: new THREE.Color(hairColor).lerp(new THREE.Color('#5a3a30'), 0.35) },
    };
    p.onBeforeCompile = (sh) => {
      patch(sh, uniforms, {
        pars: `uniform vec3 uFace, uLip, uStubbleColor; uniform float uLipK, uBlush, uStubble;`,
        map: `{
          vec3 b = vBind; float ax = abs(b.x);
          float front = smoothstep(uFace.z - 0.05, uFace.z - 0.02, b.z);
          float detail = 1.0 - smoothstep(0.0006, 0.002, length(fwidth(b)));
          // depth around the eyes and under the nose
          float sock = 1.0 - smoothstep(0.5, 1.25, length(vec2((ax - uFace.x) / 0.022, (b.y - uFace.y - 0.001) / 0.0135)));
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.78, 0.68, 0.66), sock * front * 0.55);
          float crease = exp(-pow((b.y - uFace.y - 0.0105) / 0.0022, 2.0)) * (1.0 - smoothstep(0.012, 0.022, abs(ax - uFace.x)));
          diffuseColor.rgb *= 1.0 - crease * front * 0.22;
          // warmth: cheeks, nose tip, ears
          vec2 c = vec2((ax - 0.046) / 0.021, (b.y - uFace.y + 0.034) / 0.016);
          vec2 n = vec2(b.x / 0.012, (b.y - uFace.y + 0.035) / 0.011);
          float ear = smoothstep(0.072, 0.082, ax) * gBand(b.y, uFace.y - 0.045, uFace.y + 0.01, 0.008);
          float warm = clamp((exp(-dot(c, c)) + exp(-dot(n, n)) * 0.8) * front + ear * 0.8, 0.0, 1.0);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(1.06, 0.80, 0.76), warm * uBlush);
          // lips
          float ly = (b.y - (uFace.y - 0.0715)) / (0.0088 - smoothstep(0.012, 0.024, ax) * 0.004);
          float lip = (1.0 - smoothstep(0.7, 1.2, length(vec2(b.x / 0.0235, ly)))) * front;
          float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
          diffuseColor.rgb = mix(diffuseColor.rgb, uLip * (0.45 + lum * 1.3), lip * uLipK);
          // five o'clock shadow on jaw and upper lip
          float jaw = gBand(b.y, uFace.y - 0.14, uFace.y - 0.05, 0.008) * smoothstep(uFace.z - 0.1, uFace.z - 0.06, b.z) * (1.0 - lip);
          float speck = mix(0.5, step(0.56, gNoise(b * 1500.0)), detail);
          diffuseColor.rgb = mix(diffuseColor.rgb, uStubbleColor, jaw * uStubble * (0.3 + 0.55 * speck));
          // living skin is never one colour
          float mott = gNoise(b * 95.0) * 0.6 + gNoise(b * 260.0) * 0.4;
          diffuseColor.rgb *= 0.91 + mott * 0.18;
          diffuseColor.r *= 1.0 + (gNoise(b * 48.0 + 7.0) - 0.5) * 0.11;
          diffuseColor.rgb *= 1.0 - step(0.93, gNoise(b * 620.0 + 3.0)) * detail * 0.14;
        }`,
        surface: `roughnessFactor = clamp(roughnessFactor - 0.12 * exp(-pow((vBind.y - uFace.y + 0.03) / 0.04, 2.0)) * (1.0 - smoothstep(0.0, 0.03, abs(vBind.x))) + (gNoise(vBind * 700.0) - 0.5) * 0.16, 0.25, 0.95);`,
        normal: bumpFrom('gNoise(vBind * 950.0) * 0.00011 + gNoise(vBind * 380.0) * 0.00013'),
      });
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', wrapChunk());
    };
    p.customProgramCacheKey = () => 'arash-skin';
    return p;
  });
}

/* ----------------------------------------------------------------------------------------------- eyes */
export function eyeMaterial(src: THREE.MeshStandardMaterial, face: Face): THREE.MeshPhysicalMaterial {
  return cached(`eye|${src.uuid}|${face.female}`, () => {
    const p = toPhysical(src);
    p.roughness = 0.12;
    p.metalness = 0;
    p.clearcoat = 1;
    p.clearcoatRoughness = 0.04;
    p.envMapIntensity = 1.1;
    const uniforms = { uFace: { value: new THREE.Vector3(face.eyeX, face.eyeY, face.eyeZ) } };
    p.onBeforeCompile = (sh) =>
      patch(sh, uniforms, {
        pars: 'uniform vec3 uFace;',
        map: `diffuseColor.rgb *= vec3(0.86, 0.84, 0.83);
          diffuseColor.rgb *= 1.0 - 0.55 * smoothstep(uFace.y + 0.0005, uFace.y + 0.0085, vBind.y);
          diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(0.006, 0.0125, abs(abs(vBind.x) - uFace.x));`,
      });
    p.customProgramCacheKey = () => 'arash-eye';
    return p;
  });
}

/* ----------------------------------------------------------------------------------------------- hair */
const HAIR_LIGHT = (tangent: string, noise: string) => `
#if NUM_DIR_LIGHTS > 0
{
  vec3 T = ${tangent};
  vec3 H = normalize(directionalLights[0].direction + normalize(vViewPosition));
  float th = dot(T, H) + (${noise} - 0.5) * 0.4;
  float sp = pow(sqrt(max(0.0, 1.0 - th * th)), 70.0) * saturate(dot(normal, directionalLights[0].direction) * 0.8 + 0.25);
  reflectedLight.directSpecular += directionalLights[0].color * (diffuseColor.rgb * 1.6 + 0.012) * sp * 0.22;
}
#endif`;

/** the solid hair shell: streaked along its length with a stretched highlight */
export function hairMaterial(src: THREE.MeshStandardMaterial, color: string, clipY = 9): THREE.MeshPhysicalMaterial {
  return cached(`hair|${src.uuid}|${color}|${clipY}`, () => {
    const p = toPhysical(src);
    // the strand texture is light by design: multiply it by the target colour
    p.color.set(color).multiplyScalar(1.15);
    p.roughness = 0.62;
    p.metalness = 0;
    p.roughnessMap = null;
    p.specularIntensity = 0.35;
    p.envMapIntensity = 0.35;
    p.side = THREE.DoubleSide;
    p.onBeforeCompile = (sh) =>
      patch(sh, { uClipY: { value: clipY } }, {
        pars: 'uniform float uClipY;',
        map: `if (vBind.y > uClipY) discard;
          diffuseColor.rgb *= 0.62 + 0.76 * gNoise(vec3(vBind.x * 650.0, vBind.y * 70.0, vBind.z * 650.0));`,
        normal: bumpFrom('gNoise(vec3(vBind.x * 650.0, vBind.y * 60.0, vBind.z * 650.0)) * 0.0006'),
        lights: HAIR_LIGHT('normalize((viewMatrix * vec4(0.0, -1.0, 0.0, 0.0)).xyz - normal * dot((viewMatrix * vec4(0.0, -1.0, 0.0, 0.0)).xyz, normal) + 1e-4)', 'gNoise(vBind * vec3(800.0, 40.0, 800.0))'),
      });
    p.customProgramCacheKey = () => 'arash-hair';
    return p;
  });
}

/** individual hairs: camera-facing ribbons, skinned like the surface they grow from */
export function strandMaterial(color: string, width: number, cacheKey = ''): THREE.MeshStandardMaterial {
  return cached(`strand|${color}|${width}|${cacheKey}`, () => {
    const p = new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.3 });
    p.alphaToCoverage = true;
    const uniforms = { uWidth: { value: width } };
    p.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms, rim);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aTangent;\nattribute vec3 aStrand;\nvarying vec3 vStrand;\nvarying vec3 vTan;\nuniform float uWidth;')
        .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
          vec3 sTangent = aTangent;
          #ifdef USE_SKINNING
            sTangent = (skinMatrix * vec4(sTangent, 0.0)).xyz;
          #endif`)
        .replace('#include <project_vertex>', `
          vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
          vec3 sT = normalize((modelViewMatrix * vec4(sTangent, 0.0)).xyz);
          vec3 sSide = normalize(cross(sT, mvPosition.xyz));
          mvPosition.xyz += sSide * aStrand.x * uWidth * (1.0 - aStrand.y * 0.75) * length(modelMatrix[0].xyz);
          gl_Position = projectionMatrix * mvPosition;
          vStrand = aStrand;
          vTan = sT;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vStrand;\nvarying vec3 vTan;\nuniform vec3 uRimColor;\nuniform float uRimK;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          diffuseColor.rgb *= (0.55 + 0.9 * vStrand.z) * (0.75 + 0.6 * vStrand.y);
          diffuseColor.a *= 1.0 - smoothstep(0.55, 1.0, vStrand.y) * 0.85;`)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${RIM}`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${HAIR_LIGHT('normalize(vTan)', 'vStrand.z')}`);
    };
    p.customProgramCacheKey = () => 'arash-strand';
    return p;
  });
}

/* ----------------------------------------------------------------------------------------------- clothing */
const hexHsl = (h: string) => {
  const o = { h: 0, s: 0, l: 0 };
  new THREE.Color(h).getHSL(o, THREE.SRGBColorSpace);
  return new THREE.Vector3(o.h, o.s, o.l);
};

export interface ClothStyle {
  mode: 'ranger' | 'peasant';
  cloth: string;
  leather?: string;
  /** embroidered borders; null = none */
  trim: string | null;
  /** overlapping metal scales on chest and hips; null = none */
  armor: string | null;
  /** model-space heights/positions of the garment borders */
  cuff: [number, number];
  collarY: number;
  female: boolean;
  /** hide the garment below this height (it is under a robe) */
  cutY?: number;
}

/**
 * Recolours the shared garment texture in the shader, then adds what the flat painting lacks:
 * woven fibre, embroidered borders and (for soldiers) a coat of scales.
 */
export function clothMaterial(src: THREE.MeshStandardMaterial, s: ClothStyle): THREE.MeshPhysicalMaterial {
  return cached(`cloth|${src.uuid}|${JSON.stringify(s)}`, () => {
    const persianWoman = s.female && s.mode === 'peasant';
    const p = toPhysical(src);
    p.sheen = persianWoman ? 0.65 : 0.3;
    p.sheenColor = new THREE.Color(s.cloth).lerp(new THREE.Color(persianWoman ? '#fff2cf' : '#ffffff'), 0.48);
    p.sheenRoughness = persianWoman ? 0.48 : 0.6;
    p.envMapIntensity = s.armor ? 0.9 : persianWoman ? 0.55 : 0.45;
    if (!p.metalnessMap) p.metalness = 0.02;
    if (!p.roughnessMap) p.roughness = persianWoman ? 0.72 : 0.84;
    const uniforms = {
      uCloth: { value: hexHsl(s.cloth) },
      uLeather: { value: hexHsl(s.leather ?? '#7a4a26') },
      uTrim: { value: new THREE.Color(s.trim ?? '#000000') },
      uTrimK: { value: s.trim ? 1 : 0 },
      uArmor: { value: new THREE.Color(s.armor ?? '#000000') },
      uArmorK: { value: s.armor ? 1 : 0 },
      uCuff: { value: new THREE.Vector2(...s.cuff) },
      uCollarY: { value: s.collarY },
      uCutY: { value: s.cutY ?? -9 },
      uWeave: { value: tex.linen },
    };
    const recolour =
      s.mode === 'ranger'
        ? `float g = smoothstep(0.17,0.2,c.x)*(1.0-smoothstep(0.47,0.5,c.x))*smoothstep(0.1,0.2,c.y);
           float bb = (1.0-g)*smoothstep(0.01,0.03,c.x)*(1.0-smoothstep(0.11,0.13,c.x))*smoothstep(0.14,0.24,c.y);
           vec3 a = vec3(uCloth.x, mix(c.y,uCloth.y,0.65), clamp(c.z*clamp(uCloth.z/0.24,0.7,1.7),0.0,0.92));
           vec3 e = vec3(uLeather.x, mix(c.y,uLeather.y,0.5), clamp(c.z*clamp(uLeather.z/0.27,0.6,1.5),0.0,0.9));
           vec3 r = mix(mix(fromHsl(c), fromHsl(e), bb), fromHsl(a), g);
           float isCloth = g;`
        : persianWoman
          ? `// Unify the entire female bodice into a seamless pleated Ancient Iranian silk gown (no medieval dark corset!)
             float pleat = 0.94 + 0.08 * sin(vBind.x * 165.0 + vBind.z * 60.0);
             float sleeveTint = smoothstep(0.16, 0.24, abs(vBind.x));
             float targetL = clamp(uCloth.z * (0.86 + clamp(c.z, 0.12, 0.65) * 0.45) * pleat * mix(1.0, 1.08, sleeveTint), 0.12, 0.86);
             vec3 a = vec3(uCloth.x, clamp(uCloth.y * mix(1.02, 0.92, sleeveTint), 0.12, 0.85), targetL);
             vec3 r = fromHsl(a);
             float isCloth = 1.0;`
          : `float w = smoothstep(0.03,0.2,c.z);
             vec3 a = vec3(uCloth.x, mix(c.y,uCloth.y,0.7), clamp(uCloth.z*(0.35+c.z*1.9),0.0,0.92));
             vec3 r = mix(fromHsl(c), fromHsl(a), 0.8*w);
             float isCloth = w;`;
    p.onBeforeCompile = (sh) =>
      patch(sh, uniforms, {
        pars: `uniform vec3 uCloth, uLeather, uTrim, uArmor; uniform float uTrimK, uArmorK, uCollarY, uCutY; uniform vec2 uCuff; uniform sampler2D uWeave;
          float gTrim = 0.0, gArmor = 0.0;
          vec3 toHsl(vec3 c){ float mx=max(c.r,max(c.g,c.b)), mn=min(c.r,min(c.g,c.b)), l=(mx+mn)*0.5, d=mx-mn; if(d<1e-4) return vec3(0.0,0.0,l);
            float s=l>0.5?d/(2.0-mx-mn):d/(mx+mn); float h=mx==c.r?(c.g-c.b)/d+(c.g<c.b?6.0:0.0):mx==c.g?(c.b-c.r)/d+2.0:(c.r-c.g)/d+4.0; return vec3(h/6.0,s,l); }
          vec3 fromHsl(vec3 c){ vec3 k=clamp(abs(mod(c.x*6.0+vec3(0.0,4.0,2.0),6.0)-3.0)-1.0,0.0,1.0); return c.z+c.y*(k-0.5)*(1.0-abs(2.0*c.z-1.0)); }`,
        map: `if (vBind.y < uCutY && abs(vBind.x) < 0.38) discard;
        {
          vec3 c = toHsl(pow(max(diffuseColor.rgb, 0.0), vec3(1.0/2.2)));
          ${recolour}
          diffuseColor.rgb = pow(max(r, 0.0), vec3(2.2));
          vec3 b = vBind; float ax = abs(b.x);
          // woven fibre, projected from the front and the side
          float weave = mix(texture2D(uWeave, b.zy * 7.0).g, texture2D(uWeave, b.xy * 7.0).g, smoothstep(0.02, 0.12, abs(b.z + 0.02)));
          diffuseColor.rgb *= mix(1.0, 0.45 + weave * 1.25, ${persianWoman ? '0.32' : '0.55'} * isCloth);
          // slow dye variation and wear toward the ground
          diffuseColor.rgb *= 0.92 + 0.16 * gNoise(b * 26.0);
          diffuseColor.rgb *= 0.84 + 0.16 * smoothstep(0.05, 0.6, b.y);
          if (uTrimK > 0.0) {
            float arm = step(1.22, b.y);
            float cuff = gBand(ax, uCuff.x, uCuff.y, 0.002) * arm;
            float neck = length(vec2(b.x, (b.z + 0.035) * 1.15));
            float collar = gBand(neck, 0.062, ${persianWoman ? '0.098' : '0.088'}, 0.002) * smoothstep(uCollarY - 0.015, uCollarY + 0.005, b.y) * (1.0 - step(0.14, ax));
            float placket = (1.0 - smoothstep(${persianWoman ? '0.016, 0.020' : '0.0095, 0.012'}, ax)) * step(-0.01, b.z) * gBand(b.y, 1.06, uCollarY - 0.005, 0.003);
            float shoulderBand = ${persianWoman ? 'gBand(ax, 0.16, 0.185, 0.002) * step(1.32, b.y)' : '0.0'};
            float t = max(max(cuff, collar), max(placket, shoulderBand));
            // woven Persian diamonds & pearl dots between dark gold borders
            vec2 q = vec2((b.x + b.z) * 105.0, (b.y + ax) * 105.0);
            float motif = step(abs(fract(q.x) - 0.5) + abs(fract(q.y) - 0.5), 0.44);
            gTrim = t * uTrimK * isCloth;
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(uTrim * 0.34, uTrim, motif), gTrim);
          }
          if (uArmorK > 0.0) {
            float chest = gBand(b.y, 1.245, uCollarY - 0.03, 0.004) * (1.0 - smoothstep(0.175, 0.185, ax));
            float hips = gBand(b.y, 0.9, 1.115, 0.004) * (1.0 - smoothstep(0.2, 0.22, ax));
            float shoulder = gBand(ax, 0.17, 0.29, 0.006) * step(1.36, b.y);
            float area = max(max(chest, hips), shoulder);
            if (area > 0.0) {
              float u = atan(b.x, b.z + 0.03) * 0.17 / 0.0215;
              float v = (b.y + ax * 0.25 * step(0.17, ax)) / 0.0185;
              u += mod(floor(v), 2.0) * 0.5;
              vec2 q = vec2(fract(u) - 0.5, fract(v) - 0.62);
              float d = length(q * vec2(1.0, 0.92));
              float shade = 1.18 - d * 0.95;
              shade *= 1.0 - smoothstep(0.46, 0.56, d) * step(q.y, 0.0) * 0.75;
              shade += smoothstep(0.08, 0.0, abs(d - 0.43)) * step(q.y, 0.0) * 0.35;
              shade += 0.25 * exp(-dot(q, q) * 260.0);
              float blur = smoothstep(0.35, 0.8, fwidth(v));
              gArmor = area * uArmorK;
              diffuseColor.rgb = mix(diffuseColor.rgb, uArmor * mix(shade, 0.72, blur) * (0.85 + 0.3 * gHash(vec3(floor(u), floor(v), 1.0))), gArmor);
            }
          }
        }`,
        surface: `roughnessFactor = mix(mix(roughnessFactor, 0.42, gTrim), 0.34, gArmor);
          metalnessFactor = mix(mix(metalnessFactor, 0.6, gTrim), 0.82, gArmor);`,
        normal: bumpFrom('(gNoise(vBind * vec3(34.0, 60.0, 34.0)) * 0.004 + gNoise(vBind * 130.0) * 0.0007) * (1.0 - gArmor)'),
      });
    p.customProgramCacheKey = () => 'arash-cloth-' + s.mode + (persianWoman ? '-f' : '');
    return p;
  });
}

/** rim light for cloth that is built in code (it carries no bind positions) */
export function withRim<T extends THREE.Material>(m: T): T {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, rim);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRimColor; uniform float uRimK;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${RIM}`);
  };
  m.customProgramCacheKey = () => 'arash-rim';
  return m;
}
