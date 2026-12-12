// Three.js scene, camera rig, lights, sky, day/night, post-processing
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { N, LAND_H } from '../core/constants.js';

export class Gfx {
  constructor(game, container) {
    this.game = game;
    this.container = container;
    this.quality = game.state?.settings?.quality || 'high';
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    r.setPixelRatio(Math.min(window.devicePixelRatio, this.quality === 'low' ? 1 : 1.75));
    r.setSize(window.innerWidth, window.innerHeight);
    r.shadowMap.enabled = this.quality !== 'low';
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.9;
    r.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(r.domElement);
    r.domElement.id = 'game-canvas';

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xbfd9ee, 140, 420);
    this.camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.3, 1500);
    // camera rig
    this.rig = { tx: N / 2, tz: N / 2, dist: 48, yaw: Math.PI * 0.25, pitch: 0.92, // radians from horizontal
      goal: null };
    this.updateCamera();

    // lights
    this.hemi = new THREE.HemisphereLight(0xcfe8ff, 0x5a6b3a, 0.9);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff2dd, 2.6);
    this.sun.castShadow = true;
    const sm = this.quality === 'ultra' ? 4096 : 2048;
    this.sun.shadow.mapSize.set(sm, sm);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.moonLight = new THREE.DirectionalLight(0x8aa6ff, 0.0);
    this.scene.add(this.moonLight);

    // sky
    this.sky = new Sky();
    this.sky.scale.setScalar(1200);
    const u = this.sky.material.uniforms;
    u.turbidity.value = 6; u.rayleigh.value = 1.6; u.mieCoefficient.value = 0.005; u.mieDirectionalG.value = 0.8;
    this.scene.add(this.sky);
    this.sunDir = new THREE.Vector3();

    // stars
    const sg = new THREE.BufferGeometry(); const sp = [];
    for (let i = 0; i < 1800; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 0.95);
      sp.push(Math.sin(ph) * Math.cos(th) * 900, Math.cos(ph) * 900, Math.sin(ph) * Math.sin(th) * 900);
    }
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.scene.add(this.stars);

    // shared uniforms for custom shaders
    this.uniforms = { uTime: { value: 0 }, uNight: { value: 0 } };
    this.timeOfDay = 0.36; // 0..1 (0.5 = noon)
    this.night = 0;

    // post
    this.setupPost();
    window.addEventListener('resize', () => this.resize());
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -LAND_H);
    this.updaters = new Set(); // fn(dt, t)
  }

  setupPost() {
    const r = this.renderer;
    if (this.quality === 'low') { this.composer = null; return; }
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(r, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.35, 0.5, 0.92);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  setQuality(q) {
    this.quality = q; this.game.state.settings.quality = q;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, q === 'low' ? 1 : 1.75));
    this.renderer.shadowMap.enabled = q !== 'low';
    this.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
    this.setupPost(); this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) { this.composer.setSize(w, h); }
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

  updateDayNight() {
    const t = this.timeOfDay; // 0.25 sunrise, 0.75 sunset
    const ang = (t - 0.25) * Math.PI * 2; // 0 at sunrise
    const elev = Math.sin(ang); // -1..1
    const az = Math.PI * 0.15 + (t - 0.5) * Math.PI * 1.2;
    this.sunDir.set(Math.cos(az) * Math.cos(Math.asin(elev)), elev, Math.sin(az) * Math.cos(Math.asin(elev))).normalize();
    const u = this.sky.material.uniforms;
    u.sunPosition.value.copy(this.sunDir);
    const day = THREE.MathUtils.smoothstep(elev, -0.08, 0.25);
    const night = 1 - THREE.MathUtils.smoothstep(elev, -0.18, 0.04);
    this.night = night; this.uniforms.uNight.value = night;
    const golden = Math.max(0, 1 - Math.abs(elev - 0.08) / 0.22) * (elev > -0.1 ? 1 : 0);
    const sunCol = new THREE.Color(0xfff4e6).lerp(new THREE.Color(0xff9a4a), golden * 0.85);
    this.sun.color.copy(sunCol);
    this.sun.intensity = 2.3 * day;
    this.hemi.intensity = 0.25 + 0.6 * day;
    this.hemi.color.set(0xcfe8ff).lerp(new THREE.Color(0x3a4a8a), night * 0.8);
    this.hemi.groundColor.set(0x6a7a4a).lerp(new THREE.Color(0x1a1a2e), night);
    this.moonLight.intensity = 0.35 * night;
    this.stars.material.opacity = night * 0.9;
    this.renderer.toneMappingExposure = 0.85 + 0.15 * day - 0.1 * night;
    // fog/background
    const fogDay = new THREE.Color(0xbcd8ef), fogGold = new THREE.Color(0xf2b48a), fogNight = new THREE.Color(0x0b1226);
    const fc = fogDay.clone().lerp(fogGold, golden * 0.6).lerp(fogNight, night);
    this.scene.fog.color.copy(fc);
    if (this.bloom) { this.bloom.strength = 0.22 + night * 0.75; this.bloom.threshold = 0.9 - night * 0.25; }
    u.rayleigh.value = 1.2 + night * 2;
    // position sun light & shadow frustum around camera target
    const { tx, tz, dist } = this.rig;
    const ext = THREE.MathUtils.clamp(dist * 0.9, 18, 80);
    const sd = elev > 0 ? this.sunDir : new THREE.Vector3(0.3, 1, 0.2).normalize();
    this.sun.position.set(tx + sd.x * 120, sd.y * 120 + 5, tz + sd.z * 120);
    this.sun.target.position.set(tx, 0, tz);
    const cam = this.sun.shadow.camera;
    if (cam.right !== ext) { cam.left = -ext; cam.right = ext; cam.top = ext; cam.bottom = -ext; cam.near = 1; cam.far = 300; cam.updateProjectionMatrix(); }
    this.moonLight.position.set(tx - 50, 80, tz + 30); this.moonLight.target = this.sun.target;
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
    for (const fn of this.updaters) { try { fn(dt, t); } catch (e) { console.error(e); } }
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }
}
