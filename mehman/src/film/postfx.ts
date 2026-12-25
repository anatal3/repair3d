import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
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

export class PostFX {
  private composer: EffectComposer;
  private bokeh?: BokehPass;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, quality: 'low' | 'medium' | 'high') {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: quality === 'low' ? 0 : 4 });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));
    if (quality === 'high') {
      const ao = new GTAOPass(scene, camera, size.x, size.y);
      ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1, scale: 1.1, samples: 16 });
      ao.blendIntensity = 0.85;
      this.composer.addPass(ao);
    }
    if (quality !== 'low') {
      this.bokeh = new BokehPass(scene, camera, { focus: 5, aperture: 0.0016, maxblur: 0.006 });
      this.composer.addPass(this.bokeh);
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
    if (this.bokeh) {
      this.bokeh.enabled = focus < 9;
      (this.bokeh.uniforms as Record<string, { value: number }>).focus.value = focus;
    }
    this.composer.render();
  }

  dispose() {
    this.composer.dispose();
  }
}
