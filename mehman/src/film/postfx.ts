import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

// ---------------------------------------------------------------------------
// Cinematic finishing in one scene render: the beauty pass writes HDR colour +
// depth (MSAA); half-resolution ambient occlusion, depth of field, tone mapping
// and grade are all derived from that single depth buffer, so nothing in the
// scene is ever drawn twice.
// ---------------------------------------------------------------------------

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

const DEPTH = /* glsl */ `
uniform highp sampler2D tDepth; uniform float uNear; uniform float uFar;
float viewZ( vec2 uv ) { float d = texture2D( tDepth, uv ).x; return uNear * uFar / ( uFar - d * ( uFar - uNear ) ); }`;

const AO = {
  uniforms: { tDepth: { value: null }, uNear: { value: 0.1 }, uFar: { value: 4000 }, uRes: { value: new THREE.Vector2() }, uProj: { value: new THREE.Vector2() } },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `varying vec2 vUv; uniform vec2 uRes; uniform vec2 uProj;${DEPTH}
    vec3 vp( vec2 uv ) { float z = viewZ( uv ); return vec3( ( uv * 2.0 - 1.0 ) * uProj * z, -z ); }
    float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
    void main() {
      vec3 p = vp( vUv );
      if ( -p.z > 140.0 ) { gl_FragColor = vec4( 1.0 ); return; }
      vec2 px = 1.0 / uRes;
      vec3 r = vp( vUv + vec2( px.x, 0.0 ) ) - p, l = p - vp( vUv - vec2( px.x, 0.0 ) );
      vec3 u = vp( vUv + vec2( 0.0, px.y ) ) - p, d = p - vp( vUv - vec2( 0.0, px.y ) );
      vec3 n = normalize( cross( abs( r.z ) < abs( l.z ) ? r : l, abs( u.z ) < abs( d.z ) ? u : d ) );
      float R = mix( 0.42, 1.3, smoothstep( 4.0, 40.0, -p.z ) );
      float a0 = ign( gl_FragCoord.xy ) * 6.2831853;
      float occ = 0.0;
      for ( int i = 0; i < SAMPLES; i++ ) {
        float f = ( float( i ) + 0.5 ) / float( SAMPLES );
        float a = a0 + float( i ) * 2.3999632;
        vec2 o = vec2( cos( a ), sin( a ) ) * sqrt( f ) * R / ( -p.z * uProj );
        o = clamp( o, vec2( -0.12 ), vec2( 0.12 ) );
        vec3 v = vp( vUv + o * 0.5 ) - p;
        float dd = dot( v, v );
        occ += max( 0.0, dot( v, n ) - 0.012 * -p.z * 0.25 - 0.012 ) / ( dd + 0.02 ) * smoothstep( R * R * 2.0, 0.0, dd );
      }
      gl_FragColor = vec4( vec3( max( 0.0, 1.0 - occ * 0.75 / float( SAMPLES ) * R * 1.6 ) ), 1.0 );
    }`,
};

const FINAL = {
  uniforms: {
    tColor: { value: null }, tDepth: { value: null }, tAO: { value: null }, uNear: { value: 0.1 }, uFar: { value: 4000 },
    uRes: { value: new THREE.Vector2() }, uAoRes: { value: new THREE.Vector2(1, 1) }, uFocus: { value: 5 }, uCoc: { value: 0 }, uExposure: { value: 1 },
    uSat: { value: 1.04 }, uTime: { value: 0 },
  },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `varying vec2 vUv; uniform sampler2D tColor; uniform sampler2D tAO; uniform vec2 uRes; uniform vec2 uAoRes;
    uniform float uFocus; uniform float uCoc; uniform float uExposure; uniform float uSat; uniform float uTime;${DEPTH}
    float coc( float z ) { return uCoc * clamp( abs( z - uFocus ) / z - 0.06, 0.0, 1.0 ); }
    vec3 aces( vec3 x ) { // Narkowicz fit with a softer shoulder
      x *= 1.0; return clamp( ( x * ( 2.51 * x + 0.03 ) ) / ( x * ( 2.43 * x + 0.59 ) + 0.14 ), 0.0, 1.0 ); }
    float ao( float z ) {
      #ifdef USE_AO
        float s = 0.0, w = 0.0;
        for ( int y = -1; y <= 2; y++ ) for ( int x = -1; x <= 2; x++ ) {
          vec2 o = ( vec2( float( x ), float( y ) ) - 0.5 ) / uAoRes;
          float k = exp( -abs( viewZ( vUv + o ) - z ) * 6.0 / ( 1.0 + z * 0.12 ) ) + 1e-4;
          s += texture2D( tAO, vUv + o ).r * k; w += k;
        }
        return s / w;
      #else
        return 1.0;
      #endif
    }
    void main(){
      float z = viewZ( vUv );
      vec3 c = texture2D( tColor, vUv ).rgb;
      #ifdef USE_DOF
      if ( uCoc > 0.0 ) {
        float self = coc( z ); float wsum = 1.0;
        float a0 = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.28;
        vec3 sum = min( c, vec3( 6.0 ) );
        for ( int i = 0; i < 22; i++ ) {
          float f = sqrt( ( float( i ) + 0.5 ) / 22.0 ); float a = a0 + float( i ) * 2.3999632;
          vec2 o = vec2( cos( a ), sin( a ) ) * f * uCoc;
          vec2 uv = vUv + o * vec2( uRes.y / uRes.x, 1.0 );
          float sz = viewZ( uv ); float sc = coc( sz );
          if ( sz > z ) sc = min( sc, self * 1.4 );      // sharp subjects do not bleed into the background blur
          float k = smoothstep( f * uCoc * 0.7, f * uCoc, sc );
          sum += min( texture2D( tColor, uv ).rgb, vec3( 6.0 ) ) * k; wsum += k;
        }
        c = sum / wsum;
      }
      #endif
      float o = ao( z );
      c *= mix( vec3( 1.0 ), vec3( o * 0.98, o, o * 1.02 ), 0.85 );
      c = aces( c * uExposure );
      float l = dot( c, vec3( 0.299, 0.587, 0.114 ) );
      c = mix( vec3( l ), c, uSat );
      c *= mix( vec3( 0.965, 0.99, 1.045 ), vec3( 1.035, 1.0, 0.965 ), smoothstep( 0.0, 0.85, l ) );
      c = c * 0.985 + 0.006;
      c = mix( c * 12.92, 1.055 * pow( max( c, 0.0 ), vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) );
      vec2 d = vUv - 0.5;
      c *= 1.0 - smoothstep( 0.18, 0.8, dot( d, d ) * 1.6 ) * 0.13;
      float g = fract( sin( dot( gl_FragCoord.xy + fract( uTime ) * 61.0, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5;
      c += g * 0.012;
      gl_FragColor = vec4( c, 1.0 );
    }`,
};

export class PostFX {
  private target: THREE.WebGLRenderTarget;
  private aoTarget?: THREE.WebGLRenderTarget;
  private bloom?: UnrealBloomPass;
  private ao?: THREE.ShaderMaterial;
  private final: THREE.ShaderMaterial;
  private comp = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false });
  private frozen = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false });
  private blend = new THREE.ShaderMaterial({
    uniforms: { tA: { value: null }, tB: { value: null }, uMix: { value: 1 } },
    vertexShader: VERT,
    fragmentShader: 'varying vec2 vUv; uniform sampler2D tA; uniform sampler2D tB; uniform float uMix; void main(){ vec4 b = texture2D( tB, vUv ); gl_FragColor = uMix >= 1.0 ? b : mix( texture2D( tA, vUv ), b, uMix ); }',
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  private quad = new FullScreenQuad();
  private ratio: number;
  private css = new THREE.Vector2(1, 1);
  private focus = 6;
  /** draw calls and triangles of the last beauty pass */
  readonly stats = { calls: 0, triangles: 0 };

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, private quality: 'low' | 'medium' | 'high') {
    this.ratio = renderer.getPixelRatio();
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: quality === 'high' ? 4 : 2 });
    this.target.depthTexture = new THREE.DepthTexture(size.x, size.y, THREE.FloatType);
    this.final = new THREE.ShaderMaterial({ ...FINAL, uniforms: THREE.UniformsUtils.clone(FINAL.uniforms), depthTest: false, depthWrite: false, toneMapped: false, defines: {} });
    if (quality !== 'low') {
      this.aoTarget = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false });
      this.ao = new THREE.ShaderMaterial({ ...AO, uniforms: THREE.UniformsUtils.clone(AO.uniforms), depthTest: false, depthWrite: false, toneMapped: false, defines: { SAMPLES: quality === 'high' ? 16 : 9 } });
      this.final.defines = { USE_AO: 1, USE_DOF: 1 };
      this.bloom = new UnrealBloomPass(size.clone().multiplyScalar(0.5), 0.13, 0.5, 1.0);
      this.bloom.renderToScreen = false;
    }
  }

  setPixelRatio(r: number) {
    this.ratio = r;
    this.setSize(this.css.x, this.css.y);
  }

  setSize(w: number, h: number) {
    this.css.set(w, h);
    const W = Math.max(2, Math.floor(w * this.ratio));
    const H = Math.max(2, Math.floor(h * this.ratio));
    this.target.setSize(W, H);
    this.comp.setSize(W, H);
    this.frozen.setSize(W, H);
    this.aoTarget?.setSize(W >> 1, H >> 1);
    this.bloom?.setSize(W, H);
  }

  /** `focus`: distance to the subject. Focus is pulled smoothly and blur fades out on wide shots. */
  render(focus: number, cut: boolean, time: number, mix: number) {
    const { renderer, camera, target } = this;
    if (cut) [this.comp, this.frozen] = [this.frozen, this.comp]; // keep the last picture for the dissolve
    this.focus = cut ? focus : this.focus + (focus - this.focus) * 0.12;
    const exposure = renderer.toneMappingExposure;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(this.scene, camera);
    this.stats.calls = renderer.info.render.calls;
    this.stats.triangles = renderer.info.render.triangles;
    const depth = target.depthTexture;
    if (this.ao && this.aoTarget) {
      const u = this.ao.uniforms;
      const t = Math.tan((camera.fov * Math.PI) / 360);
      u.tDepth.value = depth;
      u.uNear.value = camera.near;
      u.uFar.value = camera.far;
      u.uRes.value.set(this.aoTarget.width, this.aoTarget.height);
      u.uProj.value.set(t * camera.aspect, t);
      this.quad.material = this.ao;
      renderer.setRenderTarget(this.aoTarget);
      this.quad.render(renderer);
    }
    this.bloom?.render(renderer, target, target, 0, false);
    const f = this.final.uniforms;
    f.tColor.value = target.texture;
    f.tDepth.value = depth;
    f.tAO.value = this.aoTarget?.texture ?? null;
    if (this.aoTarget) f.uAoRes.value.set(this.aoTarget.width, this.aoTarget.height);
    f.uNear.value = camera.near;
    f.uFar.value = camera.far;
    f.uRes.value.set(target.width, target.height);
    f.uFocus.value = this.focus;
    f.uCoc.value = THREE.MathUtils.smoothstep(16 - this.focus, 0, 10) * (this.quality === 'high' ? 0.014 : 0.011);
    f.uExposure.value = exposure;
    f.uTime.value = time;
    this.quad.material = this.final;
    renderer.setRenderTarget(this.comp);
    this.quad.render(renderer);
    const b = this.blend.uniforms;
    const k = Math.min(1, Math.max(0, mix));
    b.tA.value = this.frozen.texture;
    b.tB.value = this.comp.texture;
    b.uMix.value = k * k * (3 - 2 * k);
    this.quad.material = this.blend;
    renderer.setRenderTarget(null);
    this.quad.render(renderer);
  }

  dispose() {
    this.target.dispose();
    this.comp.dispose();
    this.frozen.dispose();
    this.blend.dispose();
    this.aoTarget?.dispose();
    this.bloom?.dispose();
    this.final.dispose();
    this.ao?.dispose();
    this.quad.dispose();
  }
}
