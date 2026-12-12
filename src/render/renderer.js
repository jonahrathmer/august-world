// Three.js scene, camera rig, lights, procedural sky + atmosphere, day/night, image-based lighting, post-processing.
//
// Quality levels (gfx.setQuality):
//   low    : direct render (canvas MSAA), renderer tone mapping, no shadows, no post. Fastest.
//   medium : HDR composer (4x MSAA) + bloom + final grade pass (tone map, S-curve, split-tone, vignette), 2k PCF shadows.
//   high   : medium + half-res GTAO ambient occlusion, soft 2k shadows, pixel ratio up to 1.5.
//   ultra  : high + 4k shadows, full-res AO, tilt-shift miniature DOF (gfx.setTiltShift), pixel ratio up to 2.
//
// Performance notes:
//   * the shadow map renders ONCE per frame (autoUpdate off, needsUpdate set in frame()); before, every
//     renderer.render of the main scene (RenderPass + the GTAO g-buffer pass) re-rendered all shadow casters.
//   * city chunks cast shadows through cheap block proxies (cityMesh / perf/lod.js), not their full geometry.
//   * high: GTAO reconstructs normals from the main pass depth (resolved from the MSAA target) instead of
//     re-rendering the whole scene into a normal g-buffer. ultra keeps the g-buffer pass for the crispest AO.
//   * first run without a saved choice: Intel HD/UHD and mobile GPUs start at 'medium'; the fps watchdog steps
//     ultra -> high -> high @1x pixel ratio -> medium (-> low only when really slow) and notifies once.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { N, LAND_H } from '../core/constants.js';

const QUALITIES = ['low', 'medium', 'high', 'ultra'];
const SKY_R = 3000;

// ---------------------------------------------------------------- shared sky GLSL (also used by the water shader)
export const SKY_UNIFORMS_GLSL = /* glsl */`
uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSunGlow; uniform vec3 uSunDir; uniform vec3 uMoonDir;
uniform vec3 uFogCol; uniform vec3 uSunCol; uniform vec3 uGroundCol; uniform float uStarK; uniform float uHorizonBlend;`;
export const SKY_FN_GLSL = /* glsl */`
vec3 skyGradient(vec3 d) {
  float y = d.y;
  float h = clamp(y, 0.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, smoothstep(0.0, 1.0, pow(h, 0.42)));
  float sd = max(dot(d, uSunDir), 0.0);
  float band = exp(-max(y + 0.03, 0.0) * 6.0);
  col += uSunGlow * (pow(sd, 4.0) * band * 0.85);
  // blend the very bottom of the sky into the fog colour: seamless horizon with the fogged ocean
  col = mix(col, uFogCol, smoothstep(uHorizonBlend, -0.005, y));
  col += uSunGlow * (pow(sd, 40.0) * 0.55 + pow(sd, 400.0) * 1.5);
  // below horizon: darken towards ground/ocean
  col = mix(col, uGroundCol, smoothstep(-0.02, -0.35, y));
  return col;
}`;

const SKY_VS = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;
const SKY_FS = /* glsl */`
${SKY_UNIFORMS_GLSL}
uniform float uTime; uniform vec3 uMoonCol;
varying vec3 vDir;
${SKY_FN_GLSL}
float h13(vec3 p3) { p3 = fract(p3 * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
float vn3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main() {
  vec3 d = normalize(vDir);
  vec3 col = skyGradient(d);
#ifndef ENV_PASS
  // sun disc with limb darkening (HDR -> blooms)
  float sd = dot(d, uSunDir);
  float disc = smoothstep(0.99990, 0.99996, sd);
  col += uSunCol * disc * 22.0 * smoothstep(-0.03, 0.02, uSunDir.y) * smoothstep(-0.01, 0.01, d.y);
  if (uStarK > 0.002) {
    float up = smoothstep(-0.02, 0.25, d.y);
    // stars
    vec3 p = d * 240.0; vec3 c = floor(p); vec3 f = fract(p);
    float hs = h13(c);
    float star = 0.0;
    if (hs > 0.955) {
      vec3 sp = vec3(h13(c + 1.7), h13(c + 3.1), h13(c + 5.3)) * 0.5 + 0.25;
      float dd = length(f - sp);
      star = smoothstep(0.3, 0.0, dd) * (hs - 0.955) / 0.045 * (0.65 + 0.35 * sin(uTime * (1.5 + hs * 6.0) + hs * 80.0));
      star *= 2.2;
    }
    vec3 starCol = mix(vec3(1.0, 0.82, 0.65), vec3(0.75, 0.85, 1.0), h13(c + 9.1));
    // milky way band
    vec3 ax = normalize(vec3(0.35, 0.55, 0.75));
    float band = exp(-pow(dot(d, ax) * 4.5, 2.0));
    float neb = vn3(d * 9.0) * 0.6 + vn3(d * 23.0) * 0.4;
    vec3 mw = vec3(0.35, 0.38, 0.55) * band * smoothstep(0.35, 0.9, neb) * 0.22;
    col += (starCol * star + mw) * uStarK * up;
    // moon
    float md = dot(d, uMoonDir);
    float moon = smoothstep(0.99955, 0.99968, md);
    float mare = vn3(d * 420.0) * 0.5 + vn3(d * 900.0) * 0.5;
    col += uMoonCol * moon * (3.2 - mare * 1.4) * uStarK;
    col += uMoonCol * pow(max(md, 0.0), 900.0) * 0.25 * uStarK;
  }
#else
  // a hint of sun in the environment so metals/glass get a warm hotspot
  col += uSunCol * pow(max(dot(d, uSunDir), 0.0), 64.0) * 2.0 * smoothstep(-0.03, 0.05, uSunDir.y);
#endif
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- final grade (tone map + sRGB + grade + vignette)
const FINAL_SHADER = {
  uniforms: {
    tDiffuse: { value: null }, toneMappingExposure: { value: 1 }, uTM: { value: 0 },
    uSat: { value: 1.12 }, uContrast: { value: 0.18 }, uVignette: { value: 0.32 }, uAspect: { value: 16 / 9 },
    uShadowTint: { value: new THREE.Vector3(-0.012, 0.0, 0.028) }, uHighTint: { value: new THREE.Vector3(0.03, 0.012, -0.02) },
    uLift: { value: 0.0 },
  },
  vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTM; uniform float uSat; uniform float uContrast; uniform float uVignette; uniform float uAspect;
    uniform vec3 uShadowTint; uniform vec3 uHighTint; uniform float uLift;
    varying vec2 vUv;
    #include <tonemapping_pars_fragment>
    float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      if (uTM < 0.5) c = ACESFilmicToneMapping(c);
      else if (uTM < 1.5) c = AgXToneMapping(c);
      else c = NeutralToneMapping(c);
      c = sRGBTransferOETF(vec4(clamp(c, 0.0, 1.0), 1.0)).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // vibrance-style saturation (boost muted colours more than saturated ones)
      float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
      float sat = mx - mn;
      c = mix(vec3(l), c, uSat + (1.0 - sat) * (uSat - 1.0) * 0.8);
      // split toning: cool shadows, warm highlights
      c += uShadowTint * (1.0 - smoothstep(0.0, 0.55, l)) + uHighTint * smoothstep(0.45, 1.0, l);
      // gentle S-curve
      c = clamp(c, 0.0, 1.0);
      c = mix(c, c * c * (3.0 - 2.0 * c), uContrast);
      c += uLift * (1.0 - c);
      // vignette
      vec2 q = vUv - 0.5; q.x *= uAspect * 0.62;
      c *= 1.0 - uVignette * smoothstep(0.25, 0.95, dot(q, q) * 2.2);
      c += (ign(gl_FragCoord.xy) - 0.5) / 255.0;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

// tilt-shift: separable blur whose radius grows away from a horizontal focus band (miniature look)
const TILT_SHADER = {
  uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2(1, 0) }, uAmount: { value: 2.0 }, uFocus: { value: 0.55 }, uBand: { value: 0.18 } },
  vertexShader: FINAL_SHADER.vertexShader,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform vec2 uDir; uniform float uAmount; uniform float uFocus; uniform float uBand;
    varying vec2 vUv;
    void main() {
      float r = smoothstep(uBand, uBand + 0.45, abs(vUv.y - uFocus)) * uAmount;
      if (r < 0.05) { gl_FragColor = texture2D(tDiffuse, vUv); return; }
      vec2 st = uDir * r;
      vec4 s = texture2D(tDiffuse, vUv) * 0.2270270270;
      s += (texture2D(tDiffuse, vUv + st * 1.3846153846) + texture2D(tDiffuse, vUv - st * 1.3846153846)) * 0.3162162162;
      s += (texture2D(tDiffuse, vUv + st * 3.2307692308) + texture2D(tDiffuse, vUv - st * 3.2307692308)) * 0.0702702703;
      gl_FragColor = s;
    }`,
};

// ---------------------------------------------------------------- time-of-day keyframes (by sun elevation sine)
const hx = (h) => new THREE.Color().setHex(h);
const KEYS = [
  { e: -1.0, zen: 0x02040b, hor: 0x050a18, glow: 0x000000, sun: 0x000000, amb: 0x1c2a56, ambI: 0.5, exp: 1.2 },
  { e: -0.30, zen: 0x030817, hor: 0x08112a, glow: 0x000000, sun: 0x000000, amb: 0x1e2c5c, ambI: 0.5, exp: 1.2 },
  { e: -0.14, zen: 0x0a1534, hor: 0x1f2d5e, glow: 0x1a0c22, sun: 0x000000, amb: 0x33407a, ambI: 0.52, exp: 1.15 },
  { e: -0.05, zen: 0x1d2f66, hor: 0x6a5a86, glow: 0x7a2c26, sun: 0x000000, amb: 0x5a5a92, ambI: 0.55, exp: 1.1 },
  { e: 0.0, zen: 0x2f4c8e, hor: 0xe08560, glow: 0xff6420, sun: 0xff5a1e, amb: 0x8a7a9c, ambI: 0.58, exp: 1.06 },
  { e: 0.1, zen: 0x3a62a8, hor: 0xf2a676, glow: 0xff8a3a, sun: 0xff9a50, amb: 0xa49ab0, ambI: 0.6, exp: 1.02 },
  { e: 0.27, zen: 0x3f6eb8, hor: 0xf0c49c, glow: 0xffa860, sun: 0xffbe7a, amb: 0xb0b4c4, ambI: 0.62, exp: 1.0 },
  { e: 0.42, zen: 0x3570c6, hor: 0xd8d8d2, glow: 0xd09868, sun: 0xffdcb0, amb: 0xb4c4da, ambI: 0.64, exp: 1.0 },
  { e: 0.6, zen: 0x2d6ad0, hor: 0xbcd8f0, glow: 0x8a7458, sun: 0xfff0e0, amb: 0xb8d0ec, ambI: 0.66, exp: 1.0 },
  { e: 1.0, zen: 0x2862cc, hor: 0xb4d4f2, glow: 0x6a5a44, sun: 0xfff6ec, amb: 0xbcd4f0, ambI: 0.66, exp: 1.0 },
].map(k => ({ ...k, zen: hx(k.zen), hor: hx(k.hor), glow: hx(k.glow), sun: hx(k.sun), amb: hx(k.amb) }));

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _c1 = new THREE.Color(), _c2 = new THREE.Color();

export class Gfx {
  constructor(game, container) {
    this.game = game;
    this.container = container;
    const s = game.state?.settings || {};
    this.quality = QUALITIES.includes(s.quality) ? s.quality : 'high';
    this.tiltShift = s.tiltShift ?? true;
    this.toneMap = s.toneMap || 'agx'; // 'agx' (default: soft, filmic) | 'aces' (punchy) | 'neutral'
    this.prCap = 0; // >0: extra pixel-ratio cap set by the fps watchdog
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false, stencil: false });
    this.gpu = (() => {
      try { const gl = r.getContext(); const ext = gl.getExtension('WEBGL_debug_renderer_info'); return String((ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || ''); } catch { return ''; }
    })();
    this.isSoftware = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(this.gpu);
    // weak = older Intel HD/UHD iGPUs and phone/tablet GPUs (Iris Xe, Radeon iGPUs and Apple M-series stay 'high')
    this.gpuTier = this.isSoftware ? 'software' : (/\bintel\b.*\b(u?hd|gma)\b.*graphics|mali|adreno|powervr|apple a\d/i.test(this.gpu) ? 'weak' : 'normal');
    if (!s.qualityChosen && this.gpuTier === 'weak' && (this.quality === 'high' || this.quality === 'ultra')) {
      this.quality = 'medium';
      if (game.state?.settings) { s.quality = 'medium'; s.qualityAuto = 'gpu'; }
    }
    r.setPixelRatio(this.pixelRatioFor(this.quality));
    r.setSize(window.innerWidth, window.innerHeight);
    r.shadowMap.enabled = this.quality !== 'low';
    r.shadowMap.type = this.quality === 'medium' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    r.toneMapping = this.toneMappingConst();
    r.toneMappingExposure = 1.0;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.info.autoReset = false;
    container.appendChild(r.domElement);
    r.domElement.id = 'game-canvas';
    // count shadow-map work separately (gfx.stats.shadowCalls / shadowTris)
    this._sh = { calls: 0, tris: 0 };
    {
      const sm = r.shadowMap, smRender = sm.render.bind(sm), inf = r.info.render;
      sm.render = (lights, scene, camera) => { const c0 = inf.calls, t0 = inf.triangles; smRender(lights, scene, camera); this._sh.calls += inf.calls - c0; this._sh.tris += inf.triangles - t0; };
    }

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xbfd9ee, 140, 420);
    this.camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.3, 6000);
    // camera rig
    this.rig = { tx: N / 2, tz: N / 2, dist: 48, yaw: Math.PI * 0.25, pitch: 0.92, // radians from horizontal
      goal: null };
    this.updateCamera();

    // lights
    this.hemi = new THREE.HemisphereLight(0xcfe8ff, 0x5a6b3a, 0.9);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff2dd, 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0003;
    this.sun.shadow.normalBias = 0.025;
    this.configureShadows();
    this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.moonLight = new THREE.DirectionalLight(0x8aa6ff, 0.0); // soft non-shadow fill from the opposite side
    this.scene.add(this.moonLight);
    this.moonLight.target = this.sun.target;

    // shared uniforms for custom shaders
    this.uniforms = { uTime: { value: 0 }, uNight: { value: 0 } };
    this.timeOfDay = 0.36; // 0..1 (0.5 = noon)
    this.night = 0;
    this.sunDir = new THREE.Vector3(0.5, 0.6, 0.3).normalize();
    this.moonDir = new THREE.Vector3(-0.5, 0.5, -0.3).normalize();
    this.lightDir = new THREE.Vector3().copy(this.sunDir); // direction of the active shadow light (sun or moon)

    // sky uniforms (shared with water)
    this.skyUniforms = {
      uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSunGlow: { value: new THREE.Color() },
      uSunDir: { value: this.sunDir }, uMoonDir: { value: this.moonDir }, uFogCol: { value: this.scene.fog.color },
      uSunCol: { value: new THREE.Color() }, uGroundCol: { value: new THREE.Color(0x0a2a44) }, uStarK: { value: 0 },
      uHorizonBlend: { value: 0.06 }, uMoonCol: { value: new THREE.Color(0xdfe8ff) }, uTime: this.uniforms.uTime,
    };
    // light info for custom shaders (water etc.)
    this.lightUniforms = { uLightDir: { value: this.lightDir }, uLightCol: { value: new THREE.Color() }, uAmbCol: { value: new THREE.Color() } };

    // sky dome
    const skyGeo = new THREE.SphereGeometry(1, 48, 24);
    this.skyMat = new THREE.ShaderMaterial({ uniforms: this.skyUniforms, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false });
    this.sky = new THREE.Mesh(skyGeo, this.skyMat);
    this.sky.scale.setScalar(SKY_R); this.sky.frustumCulled = false; this.sky.renderOrder = -1000;
    this.sky.userData.noAO = true;
    this.scene.add(this.sky);
    // environment (IBL) from the sky
    this.envScene = new THREE.Scene();
    const envMat = new THREE.ShaderMaterial({ uniforms: this.skyUniforms, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, depthTest: false, defines: { ENV_PASS: 1 } });
    const envSky = new THREE.Mesh(skyGeo, envMat); envSky.scale.setScalar(10); this.envScene.add(envSky);
    this.pmrem = new THREE.PMREMGenerator(r);
    this.envTarget = null; this.envTod = -1; this.envTimer = 0;
    this.scene.environmentIntensity = 0.5;

    // post
    this.setupPost();
    this.updateDayNight();
    this.updateEnvironment(true);
    window.addEventListener('resize', () => this.resize());
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -LAND_H);
    this.updaters = new Set(); // fn(dt, t)
    this.stats = { calls: 0, tris: 0, fps: 60 };
    this._fps = { acc: 0, n: 0, slow: 0, warmup: 8, notified: false };
    this.autoQuality = s.autoQuality ?? true;
  }

  // ---------------------------------------------------------------- quality
  pixelRatioFor(q) {
    const dpr = window.devicePixelRatio || 1;
    const cap = q === 'ultra' ? 2 : q === 'high' ? 1.5 : q === 'medium' ? 1.25 : 1;
    return Math.min(dpr, this.prCap > 0 ? Math.min(cap, this.prCap) : cap);
  }
  toneMappingConst() { return this.toneMap === 'agx' ? THREE.AgXToneMapping : this.toneMap === 'neutral' ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping; }
  setToneMapping(kind) {
    this.toneMap = kind; if (this.game.state?.settings) this.game.state.settings.toneMap = kind;
    this.renderer.toneMapping = this.toneMappingConst();
    this.scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.needsUpdate = true; }); });
  }
  configureShadows() {
    // ultra 4k soft, high 2k soft, medium 1.5k hard PCF (fill rate / bandwidth on iGPUs); the frustum follows the camera
    const sm = this.quality === 'ultra' ? 4096 : this.quality === 'high' ? 2048 : 1536;
    const sh = this.sun.shadow;
    if (sh.mapSize.x !== sm) { sh.mapSize.set(sm, sm); if (sh.map) { sh.map.dispose(); sh.map = null; } }
    sh.radius = this.quality === 'ultra' ? 3 : 2;
  }

  setupPost() {
    const r = this.renderer;
    if (this.composer) {
      for (const p of this.composer.passes) p.dispose?.();
      this.composer.renderTarget1.dispose(); this.composer.renderTarget2.dispose();
    }
    this.composer = null; this.bloom = null; this.gtao = null; this.tiltH = this.tiltV = null; this.finalPass = null;
    if (this.quality === 'low') return;
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    // high: GTAO reads the main pass depth (MSAA-resolved into this texture) and reconstructs normals from it
    const depthAO = this.quality === 'high' && this.aoFromDepth !== false;
    if (depthAO) rt.depthTexture = new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType);
    this.composer = new EffectComposer(r, rt);
    this.composer.setPixelRatio(r.getPixelRatio());
    this.composer.setSize(window.innerWidth, window.innerHeight); // fixes pass sizes (rt passed in drawing-buffer px)
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    if (this.quality === 'high' || this.quality === 'ultra') {
      const half = this.quality === 'high';
      const g = new GTAOPass(this.scene, this.camera, size.x, size.y);
      const baseSetSize = g.setSize.bind(g);
      g.setSize = (w, h) => baseSetSize(half ? Math.max(1, w >> 1) : w, half ? Math.max(1, h >> 1) : h);
      g.setSize(size.x, size.y);
      g.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.6, thickness: 1.2, scale: 1.15, samples: half ? 12 : 16, distanceFallOff: 1.0, screenSpaceRadius: false });
      g.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: half ? 6 : 8, rings: 2, samples: half ? 12 : 16 });
      g.blendIntensity = 0.85;
      g.setSceneClipBox(new THREE.Box3(new THREE.Vector3(-2, -6, -2), new THREE.Vector3(N + 2, 40, N + 2)));
      if (depthAO) {
        // no g-buffer pass: depth from the scene render (the composer ping-pongs, so bind whichever target the
        // RenderPass just drew into), normals reconstructed in the GTAO / denoise shaders
        g.setGBuffer(rt.depthTexture);
        g.gtaoMaterial.needsUpdate = true; g.pdMaterial.needsUpdate = true;
        const baseRender = g.render.bind(g);
        g.render = (renderer, writeBuffer, readBuffer, deltaTime, maskActive) => {
          const dt = readBuffer && readBuffer.depthTexture;
          if (dt) { g.gtaoMaterial.uniforms.tDepth.value = dt; g.pdMaterial.uniforms.tDepth.value = dt; }
          baseRender(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
        };
      }
      // keep the sky dome, particles and other transparent fx out of the AO g-buffer (water stays: it is the visible surface)
      const cache = g._visibilityCache;
      g.overrideVisibility = function () {
        this.scene.traverse((o) => {
          const m = o.material;
          const hide = o.isPoints || o.isLine || o.isSprite || o.userData.noAO || o.userData.shadowProxy || (m && !Array.isArray(m) && m.transparent && !o.userData.aoKeep);
          cache.set(o, o.visible);
          if (hide) o.visible = false;
        });
      };
      this.gtao = g;
      this.composer.addPass(g);
    }
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.3, 0.45, 0.95);
    this.composer.addPass(this.bloom);
    if (this.quality === 'ultra') {
      this.tiltH = new ShaderPass(TILT_SHADER); this.tiltV = new ShaderPass(TILT_SHADER);
      this.tiltV.uniforms.uDir.value.set(0, 1);
      this.composer.addPass(this.tiltH); this.composer.addPass(this.tiltV);
      this.tiltH.enabled = this.tiltV.enabled = this.tiltShift;
    }
    this.finalPass = new ShaderPass(FINAL_SHADER);
    this.finalPass.material.toneMapped = false; // we tone map ourselves (operator chosen by uTM)
    this.composer.addPass(this.finalPass);
  }

  setTiltShift(on) {
    this.tiltShift = !!on; if (this.game.state?.settings) this.game.state.settings.tiltShift = this.tiltShift;
    if (this.tiltH) this.tiltH.enabled = this.tiltV.enabled = this.tiltShift;
  }

  setQuality(q, opts = {}) {
    if (!QUALITIES.includes(q)) q = 'high';
    if (!opts.auto) this.prCap = 0;
    this.quality = q;
    const st = this.game.state?.settings;
    if (st) { st.quality = q; if (!opts.auto) { st.qualityChosen = true; delete st.qualityAuto; } }
    this.renderer.setPixelRatio(this.pixelRatioFor(q));
    const wasShadow = this.renderer.shadowMap.enabled;
    this.renderer.shadowMap.enabled = q !== 'low';
    this.renderer.shadowMap.type = q === 'medium' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.configureShadows();
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    if (wasShadow !== this.renderer.shadowMap.enabled || true) this.scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.needsUpdate = true; }); });
    this.setupPost(); this.resize();
    this.updateEnvironment(true);
    this.game.emit?.('quality', q);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
    }
  }

  updateCamera() {
    const { tx, tz, dist, yaw, pitch } = this.rig;
    const c = this.camera;
    c.position.set(tx + Math.cos(yaw) * Math.cos(pitch) * dist, LAND_H + Math.sin(pitch) * dist, tz + Math.sin(yaw) * Math.cos(pitch) * dist);
    c.lookAt(tx, LAND_H, tz);
  }

  // smooth fly-to: {tx,tz,dist,yaw,pitch} any subset, duration seconds
  flyTo(goal, duration = 1.5) {
    const from = { ...this.rig }; delete from.goal;
    this.rig.goal = { from, to: { ...from, ...goal }, t: 0, d: duration };
  }

  setTimeOfDay(t) { this.timeOfDay = ((t % 1) + 1) % 1; }

  // sample the keyframe table at sun elevation e into this._k
  sampleKeys(e) {
    let i = 0; while (i < KEYS.length - 2 && e > KEYS[i + 1].e) i++;
    const a = KEYS[i], b = KEYS[i + 1];
    let f = THREE.MathUtils.clamp((e - a.e) / (b.e - a.e), 0, 1); f = f * f * (3 - 2 * f);
    const k = this._k || (this._k = { zen: new THREE.Color(), hor: new THREE.Color(), glow: new THREE.Color(), sun: new THREE.Color(), amb: new THREE.Color(), ambI: 0, exp: 1 });
    k.zen.copy(a.zen).lerp(b.zen, f); k.hor.copy(a.hor).lerp(b.hor, f); k.glow.copy(a.glow).lerp(b.glow, f);
    k.sun.copy(a.sun).lerp(b.sun, f); k.amb.copy(a.amb).lerp(b.amb, f);
    k.ambI = a.ambI + (b.ambI - a.ambI) * f; k.exp = a.exp + (b.exp - a.exp) * f;
    return k;
  }

  updateDayNight() {
    const t = this.timeOfDay; // 0.25 sunrise, 0.75 sunset
    const ang = (t - 0.25) * Math.PI * 2; // 0 at sunrise
    const elev = Math.sin(ang); // -1..1 (drives uNight, kept for compatibility)
    const se = Math.sin(ang) * 0.86; // visual sun elevation (max ~59 deg: nicer modelling at noon)
    const az = Math.PI * 0.15 + (t - 0.5) * Math.PI * 1.2;
    const ce = Math.sqrt(1 - se * se);
    this.sunDir.set(Math.cos(az) * ce, se, Math.sin(az) * ce).normalize();
    // moon roughly opposite, a bit lower and offset so it's visible from the default camera
    const me = Math.max(-0.9, -se * 0.75 + 0.08), mce = Math.sqrt(1 - me * me), maz = az + Math.PI * 0.85;
    this.moonDir.set(Math.cos(maz) * mce, me, Math.sin(maz) * mce).normalize();

    const night = 1 - THREE.MathUtils.smoothstep(elev, -0.18, 0.04);
    this.night = night; this.uniforms.uNight.value = night;
    const k = this.sampleKeys(se);
    const su = this.skyUniforms;
    su.uZenith.value.copy(k.zen); su.uHorizon.value.copy(k.hor); su.uSunGlow.value.copy(k.glow);
    su.uSunCol.value.copy(k.sun);
    su.uStarK.value = THREE.MathUtils.smoothstep(-se, 0.02, 0.22);
    // ground below horizon (ocean seen at grazing angles)
    su.uGroundCol.value.copy(k.hor).multiplyScalar(0.35).lerp(_c1.setRGB(0.02, 0.09, 0.16), 0.5);

    // light: sun by day, moon by night (one shadow caster)
    const sunK = THREE.MathUtils.smoothstep(se, -0.035, 0.09);
    const moonK = THREE.MathUtils.smoothstep(-se, 0.03, 0.2);
    const useSun = se > -0.02;
    this.lightDir.copy(useSun ? this.sunDir : this.moonDir);
    if (this.lightDir.y < 0.12) { this.lightDir.y = 0.12; this.lightDir.normalize(); } // avoid infinitely long shadows at the horizon
    if (useSun) { this.sun.color.copy(k.sun); this.sun.intensity = 3.1 * sunK; }
    else { this.sun.color.setRGB(0.55, 0.68, 1.0); this.sun.intensity = 0.42 * moonK; }
    this.lightUniforms.uLightCol.value.copy(this.sun.color).multiplyScalar(this.sun.intensity);
    // ambient
    this.hemi.color.copy(k.amb);
    this.hemi.groundColor.copy(k.amb).multiplyScalar(0.35).lerp(_c1.setRGB(0.16, 0.2, 0.1), 0.5 * (1 - night));
    this.hemi.intensity = k.ambI * (this.scene.environment ? 0.75 : 1.15);
    this.lightUniforms.uAmbCol.value.copy(k.amb).multiplyScalar(k.ambI);
    this.scene.environmentIntensity = 0.55 + 0.25 * (1 - night);
    this.moonLight.intensity = 0.12 * night;
    this.moonLight.color.setRGB(0.5, 0.6, 1.0);
    this.renderer.toneMappingExposure = k.exp * (this.exposureBias ?? 1);

    // fog colour = sky colour at the horizon in the camera's look direction -> seamless ocean horizon
    const cam = this.camera;
    cam.getWorldDirection(_v1); _v1.y = 0; if (_v1.lengthSq() < 1e-4) _v1.set(1, 0, 0); _v1.normalize();
    const sd = Math.max(0, _v1.dot(this.sunDir));
    const fog = this.scene.fog;
    fog.color.copy(k.hor).add(_c2.copy(k.glow).multiplyScalar(Math.pow(sd, 4) * Math.exp(-Math.max(0, 0.03) * 6) * 0.85));
    // haze distance follows zoom; slightly thicker at golden hour / night
    const dist = this.rig.dist;
    const golden = Math.max(0, 1 - Math.abs(se - 0.16) / 0.24);
    const thick = 1 - 0.18 * golden - 0.1 * night;
    fog.near = (55 + dist * 1.25) * thick;
    fog.far = (300 + dist * 3.6) * thick;

    // post-fx tuning
    if (this.bloom) {
      this.bloom.strength = 0.16 + night * 0.5 + golden * 0.08;
      this.bloom.threshold = 0.92 - night * 0.38;
      this.bloom.radius = 0.38 + night * 0.25;
    }
    if (this.finalPass) {
      const u = this.finalPass.uniforms;
      u.toneMappingExposure.value = this.renderer.toneMappingExposure;
      u.uTM.value = this.toneMap === 'agx' ? 1 : this.toneMap === 'neutral' ? 2 : 0;
      u.uAspect.value = this.camera.aspect;
      u.uSat.value = (this.toneMap === 'agx' ? 1.2 : 1.06) + golden * 0.05 - night * 0.14;
      u.uContrast.value = 0.16 + golden * 0.04;
      u.uHighTint.value.set(0.028 + golden * 0.02, 0.01, -0.018 - golden * 0.01);
      u.uShadowTint.value.set(-0.012 - night * 0.01, 0.0, 0.026 + night * 0.012);
      u.uVignette.value = 0.3 + night * 0.12;
    }
    if (this.tiltH) {
      const amt = THREE.MathUtils.clamp(2.6 - this.rig.dist / 60, 0.6, 2.4) / Math.max(1, this.renderer.getPixelRatio() * 0.8);
      for (const p of [this.tiltH, this.tiltV]) {
        p.uniforms.uAmount.value = amt * (p === this.tiltH ? 1 / Math.max(1, this.renderer.domElement.width) : 1 / Math.max(1, this.renderer.domElement.height));
        p.uniforms.uFocus.value = 0.5; p.uniforms.uBand.value = 0.16;
      }
    }

    // shadow light around the camera target, snapped to shadow texels to avoid shimmering while panning
    const { tx, tz } = this.rig;
    const ext = Math.ceil(THREE.MathUtils.clamp(dist * 0.95, 18, 90) / 6) * 6;
    const scam = this.sun.shadow.camera;
    if (scam.right !== ext) { scam.left = -ext; scam.right = ext; scam.top = ext; scam.bottom = -ext; scam.near = 1; scam.far = 320; scam.updateProjectionMatrix(); }
    const texel = (2 * ext) / this.sun.shadow.mapSize.x;
    const L = this.lightDir;
    const right = _v2.set(0, 1, 0).cross(L).normalize();
    const up = _v3.copy(L).cross(right).normalize();
    _v1.set(tx, LAND_H, tz);
    const rr = Math.round(_v1.dot(right) / texel) * texel, uu = Math.round(_v1.dot(up) / texel) * texel, ff = _v1.dot(L);
    _v1.copy(right).multiplyScalar(rr).addScaledVector(up, uu).addScaledVector(L, ff);
    this.sun.target.position.copy(_v1);
    this.sun.position.copy(_v1).addScaledVector(L, 140);
    this.sun.target.updateMatrixWorld();
    this.moonLight.position.set(_v1.x - L.x * 60, 60, _v1.z - L.z * 60);
  }

  // regenerate the image-based lighting from the sky when the time of day changed noticeably
  updateEnvironment(force = false) {
    const step = this.quality === 'low' ? 0.04 : 0.02;
    let d = Math.abs(this.timeOfDay - this.envTod); d = Math.min(d, 1 - d);
    if (!force && d < step) return;
    this.envTod = this.timeOfDay;
    const old = this.envTarget;
    try {
      this.envTarget = this.pmrem.fromScene(this.envScene, 0, 0.1, 100);
      this.scene.environment = this.envTarget.texture;
    } catch (e) { console.warn('env map failed', e); }
    if (old) old.dispose();
  }

  pickTile(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(v, this.camera);
    const p = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, p)) return null;
    return { x: Math.floor(p.x), y: Math.floor(p.z), wx: p.x, wz: p.z };
  }

  worldToScreen(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: (v.x + 1) / 2 * window.innerWidth, y: (1 - v.y) / 2 * window.innerHeight, visible: v.z < 1 };
  }

  // fps watchdog: step quality down once if the machine can't keep up
  watchFps(dt) {
    const f = this._fps;
    f.acc += dt; f.n++;
    if (f.acc < 1) return;
    const fps = f.n / f.acc; f.acc = 0; f.n = 0;
    this.stats.fps = fps;
    if (f.warmup > 0) { f.warmup--; return; }
    if (!this.autoQuality || this.isSoftware || this.game.state?.settings?.autoQuality === false || document.hidden) { f.slow = 0; return; }
    // ladder: ultra -> high -> high @1x pixel ratio -> medium -> low (the last step only when really slow)
    const qi = QUALITIES.indexOf(this.quality);
    const limit = this.quality === 'medium' ? 26 : 35;
    f.slow = fps < limit ? f.slow + 1 : 0;
    if (f.slow >= 6 && qi > 0) {
      f.slow = 0; f.warmup = 4;
      let label;
      if (this.quality === 'high' && !this.prCap && this.pixelRatioFor('high') > 1) {
        this.prCap = 1; this.setQuality('high', { auto: true }); label = 'high (1× resolution)';
      } else {
        const nq = QUALITIES[qi - 1];
        this.setQuality(nq, { auto: true }); label = nq;
      }
      if (this.game.state?.settings) this.game.state.settings.qualityAuto = 'fps';
      if (!f.notified) {
        f.notified = true;
        this.game.notify?.(`Graphics eased to “${label}” so your republic runs buttery smooth. Change it any time in ⚙ Settings.`, 'info', { icon: '🎛️' });
      }
    }
  }

  frame(dt, t) {
    const g = this.rig.goal;
    if (g) {
      g.t += dt / g.d; const k = Math.min(1, g.t); const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      for (const key of ['tx', 'tz', 'dist', 'yaw', 'pitch']) this.rig[key] = g.from[key] + (g.to[key] - g.from[key]) * e;
      if (k >= 1) this.rig.goal = null;
    }
    this.updateCamera();
    this.uniforms.uTime.value = t;
    this.updateDayNight();
    this.sky.position.copy(this.camera.position);
    for (const fn of this.updaters) { try { fn(dt, t); } catch (e) { console.error(e); } }
    this.renderer.info.reset();
    this._sh.calls = 0; this._sh.tris = 0;
    this.updateEnvironment(false);
    // shadow map: exactly once per frame, on the first render of the main scene (not again in the AO pass)
    const sm = this.renderer.shadowMap;
    sm.autoUpdate = false; sm.needsUpdate = sm.enabled;
    if (this.composer) this.composer.render(dt); else this.renderer.render(this.scene, this.camera);
    this.stats.calls = this.renderer.info.render.calls; this.stats.tris = this.renderer.info.render.triangles;
    this.stats.shadowCalls = this._sh.calls; this.stats.shadowTris = this._sh.tris;
    this.watchFps(dt);
  }
}
