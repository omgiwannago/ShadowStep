import * as THREE from '../vendor/three.module.min.js';

// Zero-dependency Native WebGL EffectComposer + UnrealBloomPass for Shadow Step v9
// Plus Animated Shader Ripple & Soft-Edged Sight Cone Materials (replaces ugly static ground circles!).

const FULLSCREEN_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const LUMINANCE_FRAG = `
  uniform sampler2D tDiffuse;
  uniform float uThreshold;
  uniform float uSmooth;
  varying vec2 vUv;
  void main() {
    vec4 texel = texture2D(tDiffuse, vUv);
    float luma = dot(texel.rgb, vec3(0.2126, 0.7152, 0.0722));
    float contrib = smoothstep(uThreshold, uThreshold + uSmooth, luma);
    gl_FragColor = vec4(texel.rgb * contrib, 1.0);
  }
`;

const BLUR_FRAG = `
  uniform sampler2D tDiffuse;
  uniform vec2 uDirection;
  varying vec2 vUv;
  void main() {
    vec4 sum = texture2D(tDiffuse, vUv) * 0.227027;
    sum += texture2D(tDiffuse, vUv + uDirection * 1.384615) * 0.316216;
    sum += texture2D(tDiffuse, vUv - uDirection * 1.384615) * 0.316216;
    sum += texture2D(tDiffuse, vUv + uDirection * 3.230769) * 0.070270;
    sum += texture2D(tDiffuse, vUv - uDirection * 3.230769) * 0.070270;
    gl_FragColor = sum;
  }
`;

const COMPOSITE_FRAG = `
  uniform sampler2D tScene;
  uniform sampler2D tBloomA;
  uniform sampler2D tBloomB;
  uniform float uStrength;
  varying vec2 vUv;
  vec3 acesFilm(vec3 x) {
    float a = 2.51;
    float b = 0.03;
    float c = 2.43;
    float d = 0.59;
    float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }
  void main() {
    vec3 base = texture2D(tScene, vUv).rgb;
    vec3 bloom = texture2D(tBloomA, vUv).rgb * 0.58 + texture2D(tBloomB, vUv).rgb * 0.52;
    vec3 col = base + bloom * uStrength;
    // ACES Filmic tone map + Linear-to-sRGB gamma conversion (fixes pitch-black render target!)
    col = acesFilm(col * 1.18);
    col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
    gl_FragColor = vec4(col, 1.0);
  }
`;

export class UnrealBloomPass {
  constructor(strength = 0.42, threshold = 0.72, smooth = 0.24) {
    this.strength = strength;
    this.threshold = threshold;
    this.smooth = smooth;

    const quadGeo = new THREE.PlaneGeometry(2, 2);
    this.fsCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.lumaMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: LUMINANCE_FRAG,
      uniforms: {
        tDiffuse: { value: null },
        uThreshold: { value: threshold },
        uSmooth: { value: smooth }
      },
      depthTest: false,
      depthWrite: false
    });
    this.lumaScene = new THREE.Scene();
    this.lumaScene.add(new THREE.Mesh(quadGeo, this.lumaMat));

    this.blurMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLUR_FRAG,
      uniforms: {
        tDiffuse: { value: null },
        uDirection: { value: new THREE.Vector2(1, 0) }
      },
      depthTest: false,
      depthWrite: false
    });
    this.blurScene = new THREE.Scene();
    this.blurScene.add(new THREE.Mesh(quadGeo, this.blurMat));

    this.compMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: {
        tScene: { value: null },
        tBloomA: { value: null },
        tBloomB: { value: null },
        uStrength: { value: strength }
      },
      depthTest: false,
      depthWrite: false
    });
    this.compScene = new THREE.Scene();
    this.compScene.add(new THREE.Mesh(quadGeo, this.compMat));

    this.rtHalfA = null;
    this.rtHalfB = null;
    this.rtQtrA = null;
    this.rtQtrB = null;
    this.w = 1;
    this.h = 1;
  }

  setSize(w, h) {
    this.w = Math.max(2, w);
    this.h = Math.max(2, h);
    const mobile = typeof window !== 'undefined' && (window.innerWidth <= 900 || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent));
    const hw = Math.max(2, Math.floor(this.w * (mobile ? 0.32 : 0.5)));
    const hh = Math.max(2, Math.floor(this.h * (mobile ? 0.32 : 0.5)));
    const qw = Math.max(2, Math.floor(this.w * (mobile ? 0.16 : 0.25)));
    const qh = Math.max(2, Math.floor(this.h * (mobile ? 0.16 : 0.25)));
    const opts = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat };

    if (!this.rtHalfA) {
      this.rtHalfA = new THREE.WebGLRenderTarget(hw, hh, opts);
      this.rtHalfB = new THREE.WebGLRenderTarget(hw, hh, opts);
      this.rtQtrA = new THREE.WebGLRenderTarget(qw, qh, opts);
      this.rtQtrB = new THREE.WebGLRenderTarget(qw, qh, opts);
    } else {
      this.rtHalfA.setSize(hw, hh);
      this.rtHalfB.setSize(hw, hh);
      this.rtQtrA.setSize(qw, qh);
      this.rtQtrB.setSize(qw, qh);
    }
  }

  render(renderer, sceneTarget) {
    if (!this.rtHalfA) return;
    const hw = this.rtHalfA.width, hh = this.rtHalfA.height;
    const qw = this.rtQtrA.width, qh = this.rtQtrA.height;

    // 1. Bright-pass extract
    this.lumaMat.uniforms.tDiffuse.value = sceneTarget.texture;
    this.lumaMat.uniforms.uThreshold.value = this.threshold;
    renderer.setRenderTarget(this.rtHalfA);
    renderer.render(this.lumaScene, this.fsCamera);

    // 2. Half-res separable Gaussian blur
    this.blurMat.uniforms.tDiffuse.value = this.rtHalfA.texture;
    this.blurMat.uniforms.uDirection.value.set(1.5 / hw, 0);
    renderer.setRenderTarget(this.rtHalfB);
    renderer.render(this.blurScene, this.fsCamera);

    this.blurMat.uniforms.tDiffuse.value = this.rtHalfB.texture;
    this.blurMat.uniforms.uDirection.value.set(0, 1.5 / hh);
    renderer.setRenderTarget(this.rtHalfA);
    renderer.render(this.blurScene, this.fsCamera);

    // 3. Quarter-res wide bloom cascade
    this.blurMat.uniforms.tDiffuse.value = this.rtHalfA.texture;
    this.blurMat.uniforms.uDirection.value.set(2.2 / qw, 0);
    renderer.setRenderTarget(this.rtQtrB);
    renderer.render(this.blurScene, this.fsCamera);

    this.blurMat.uniforms.tDiffuse.value = this.rtQtrB.texture;
    this.blurMat.uniforms.uDirection.value.set(0, 2.2 / qh);
    renderer.setRenderTarget(this.rtQtrA);
    renderer.render(this.blurScene, this.fsCamera);

    // 4. Composite onto screen
    this.compMat.uniforms.tScene.value = sceneTarget.texture;
    this.compMat.uniforms.tBloomA.value = this.rtHalfA.texture;
    this.compMat.uniforms.tBloomB.value = this.rtQtrA.texture;
    this.compMat.uniforms.uStrength.value = this.strength;
    renderer.setRenderTarget(null);
    renderer.render(this.compScene, this.fsCamera);
  }
}

export class EffectComposer {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.bloomPass = new UnrealBloomPass(0.56, 0.62, 0.24);
    this.sceneTarget = new THREE.WebGLRenderTarget(2, 2, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat
    });
    this.enabled = true;
  }

  setSize(width, height) {
    const dpr = this.renderer.getPixelRatio ? this.renderer.getPixelRatio() : 1;
    const pw = Math.max(2, Math.floor(width * dpr));
    const ph = Math.max(2, Math.floor(height * dpr));
    this.sceneTarget.setSize(pw, ph);
    this.bloomPass.setSize(pw, ph);
  }

  render() {
    if (!this.enabled) {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.renderer.setRenderTarget(this.sceneTarget);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.bloomPass.render(this.renderer, this.sceneTarget);
  }
}

// =========================================================================
// ANIMATED SHADER RIPPLE (Replaces Static Ground Rings!)
// Only rendered during real step / sonar / acoustic ping events, fading smoothly!
// =========================================================================

const RIPPLE_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RIPPLE_FRAG = `
  uniform vec3 uColor;
  uniform float uProgress;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float d = length(p);
    if (d > 1.0) discard;
    float ringR = mix(0.14, 0.96, uProgress);
    float band = smoothstep(ringR - 0.14, ringR, d) * (1.0 - smoothstep(ringR, ringR + 0.06, d));
    float innerEcho = smoothstep(ringR - 0.34, ringR - 0.22, d) * (1.0 - smoothstep(ringR - 0.22, ringR - 0.15, d)) * 0.42;
    float fade = (1.0 - uProgress) * (1.0 - uProgress * 0.35);
    float alpha = (band + innerEcho) * fade * uOpacity;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(uColor * (1.1 + band * 0.5), alpha);
  }
`;

export function makeAnimatedRippleMesh(colorHex, maxRadius, opacity = 0.78) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: RIPPLE_VERT,
    fragmentShader: RIPPLE_FRAG,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uProgress: { value: 0.0 },
      uOpacity: { value: opacity }
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(maxRadius * 2, maxRadius * 2), mat);
  mesh.rotation.x = -Math.PI / 2;
  return { mesh, mat };
}

// =========================================================================
// SOFT-EDGED DIRECTIONAL SIGHT CONE SHADER (Replaces Hard Flat Cone Edges!)
// =========================================================================

const CONE_VERT = `
  varying vec3 vLocalPos;
  void main() {
    vLocalPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CONE_FRAG = `
  uniform vec3 uColor;
  uniform float uRange;
  uniform float uHalfAngle;
  uniform float uOpacity;
  uniform float uTime;
  varying vec3 vLocalPos;
  void main() {
    float dist = length(vLocalPos.xz);
    float rNorm = clamp(dist / max(0.1, uRange), 0.0, 1.0);
    // Angle from -Z forward axis
    float ang = abs(atan(vLocalPos.x, -vLocalPos.z));
    float edgeSoft = 1.0 - smoothstep(uHalfAngle * 0.74, uHalfAngle * 1.02, ang);
    float distFade = pow(1.0 - rNorm, 0.85) * smoothstep(0.0, 0.08, rNorm);
    float scanLine = 0.90 + 0.10 * sin(dist * 4.5 - uTime * 3.8);
    float alpha = edgeSoft * distFade * uOpacity * scanLine;
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(uColor * (1.05 + (1.0 - rNorm) * 0.28), alpha);
  }
`;

export function makeSoftSightConeMaterial(colorHex, range, halfAngle, opacity = 0.34) {
  return new THREE.ShaderMaterial({
    vertexShader: CONE_VERT,
    fragmentShader: CONE_FRAG,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uRange: { value: range },
      uHalfAngle: { value: halfAngle },
      uOpacity: { value: opacity },
      uTime: { value: 0 }
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  });
}
