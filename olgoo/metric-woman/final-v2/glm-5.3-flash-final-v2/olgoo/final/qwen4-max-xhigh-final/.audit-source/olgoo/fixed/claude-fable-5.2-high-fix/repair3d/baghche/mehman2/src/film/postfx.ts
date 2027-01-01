import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

// Cinematic finishing: MSAA, ambient occlusion (high), depth of field on close
// shots, a restrained bloom, then a gentle colour grade with vignette.
const Grade = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, 1.03);
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.07);
      c = c * 0.97 + 0.025; // lifted blacks for a gentle, airy look
      c *= mix(vec3(0.97, 0.99, 1.04), vec3(1.04, 1.0, 0.96), l);
      vec2 d = vUv - 0.5;
      c *= 1.0 - smoothstep(0.2, 0.75, dot(d, d) * 1.6) * 0.24;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/**
 * Single-pass cinematic depth of field. Unlike BokehPass (which renders the
 * whole scene a second time with a depth override material), this reuses the
 * depth texture already written by the main render: one full-screen pass with
 * a 16-tap golden-angle disk whose radius follows the circle of confusion.
 */
class DepthOfFieldPass extends Pass {
  readonly uniforms = {
    tColor: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    focus: { value: 5 },
    near: { value: 0.1 },
    far: { value: 1000 },
    maxBlur: { value: 7 },
    resolution: { value: new THREE.Vector2(1, 1) },
  };
  private quad: FullScreenQuad;
  private camera: THREE.PerspectiveCamera;

  constructor(camera: THREE.PerspectiveCamera) {
    super();
    this.camera = camera;
    this.quad = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: `uniform sampler2D tColor; uniform sampler2D tDepth;
          uniform float focus; uniform float near; uniform float far; uniform float maxBlur; uniform vec2 resolution;
          varying vec2 vUv;
          float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
          float coc(vec2 uv){ float d = lin(texture2D(tDepth, uv).x); float k = (d - focus) / max(d, 1e-3); return k < 0.0 ? clamp(-k * 0.35, 0.0, 1.0) : clamp(k * 1.1, 0.0, 1.0); }
          void main(){
            float c0 = coc(vUv);
            vec4 base = texture2D(tColor, vUv);
            float r = c0 * maxBlur;
            if (r < 0.6) { gl_FragColor = base; return; }
            vec3 acc = base.rgb; float wsum = 1.0;
            for (int i = 0; i < 16; i++) {
              float fi = float(i) + 0.5;
              float a = fi * 2.39996;
              vec2 off = vec2(cos(a), sin(a)) * sqrt(fi / 16.0) * r / resolution;
              float cs = coc(vUv + off);
              // in-focus samples do not bleed into blurred areas (keeps subjects crisp)
              float w = smoothstep(0.0, 0.25, cs);
              acc += texture2D(tColor, vUv + off).rgb * w; wsum += w;
            }
            gl_FragColor = vec4(acc / wsum, base.a);
          }`,
        depthTest: false,
        depthWrite: false,
      }),
    );
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    this.uniforms.tColor.value = readBuffer.texture;
    this.uniforms.tDepth.value = readBuffer.depthTexture;
    this.uniforms.near.value = this.camera.near;
    this.uniforms.far.value = this.camera.far;
    this.uniforms.resolution.value.set(readBuffer.width, readBuffer.height);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.quad.material.dispose();
    this.quad.dispose();
  }
}

export class PostFX {
  private composer: EffectComposer;
  private dof?: DepthOfFieldPass;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, quality: 'low' | 'medium' | 'high') {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: quality === 'low' ? 0 : 4 });
    // the main pass writes depth into a texture that the DOF pass samples (no second scene render)
    if (quality !== 'low') target.depthTexture = new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType);
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));
    if (quality === 'high') {
      const ao = new GTAOPass(scene, camera, size.x, size.y);
      ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1, scale: 1.1, samples: 16 });
      ao.blendIntensity = 0.85;
      this.composer.addPass(ao);
    }
    if (quality !== 'low') {
      this.dof = new DepthOfFieldPass(camera);
      this.dof.uniforms.maxBlur.value = quality === 'high' ? 8 : 6;
      this.composer.addPass(this.dof);
      this.composer.addPass(new UnrealBloomPass(size.clone(), 0.16, 0.45, 0.93));
    }
    this.composer.addPass(new OutputPass());
    this.composer.addPass(new ShaderPass(Grade));
  }

  setPixelRatio(r: number) {
    this.composer.setPixelRatio(r);
  }

  setSize(w: number, h: number) {
    this.composer.setSize(w, h);
  }

  /** `focus` is the distance to the subject; depth of field only on close shots. */
  render(focus: number) {
    if (this.dof) {
      this.dof.enabled = focus < 9;
      this.dof.uniforms.focus.value = focus;
    }
    this.composer.render();
  }

  dispose() {
    this.composer.dispose();
  }
}
