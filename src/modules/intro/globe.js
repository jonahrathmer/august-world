// Intro globe: a self-contained Three.js scene (own canvas + renderer) with a procedurally
// painted Earth (d3-geo + world-atlas), cloud layer, atmosphere rim, starfield and location pins.
// Fully disposable: dispose() frees every GPU resource and loses the WebGL context.
import * as THREE from 'three';
import { geoEquirectangular, geoPath, geoGraticule10 } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import world from 'world-atlas/countries-110m.json';

const D2R = Math.PI / 180;
const TAU = Math.PI * 2;

export function latLonToVec(lat, lon, r = 1, out = new THREE.Vector3()) {
  const phi = (lon + 180) * D2R, th = lat * D2R;
  return out.set(-Math.cos(phi) * Math.cos(th) * r, Math.sin(th) * r, Math.sin(phi) * Math.cos(th) * r);
}

// deterministic PRNG for texture painting
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- Earth texture (equirectangular) ----------
function paintEarth(W) {
  const H = W / 2;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const proj = geoEquirectangular().scale(W / TAU).translate([W / 2, H / 2]).precision(0.2);
  const path = geoPath(proj, ctx);
  const land = feature(world, world.objects.land);
  const borders = mesh(world, world.objects.countries, (a, b) => a !== b);
  const k = W / 4096; // scale factor for line widths / blur

  // ocean: deep blue with a brighter equatorial band
  const og = ctx.createLinearGradient(0, 0, 0, H);
  og.addColorStop(0, '#06122b'); og.addColorStop(0.22, '#0a2552'); og.addColorStop(0.5, '#0d3a78');
  og.addColorStop(0.78, '#0a2552'); og.addColorStop(1, '#050f24');
  ctx.fillStyle = og; ctx.fillRect(0, 0, W, H);
  // subtle deep-sea mottling
  const r = rng(7);
  ctx.globalAlpha = 0.06;
  for (let i = 0; i < 260; i++) {
    const x = r() * W, y = r() * H, rad = (40 + r() * 220) * k;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const c = r() < 0.5 ? '40,120,200' : '2,10,40';
    g.addColorStop(0, `rgba(${c},1)`); g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  ctx.globalAlpha = 1;
  // graticule
  ctx.beginPath(); path(geoGraticule10()); ctx.strokeStyle = 'rgba(140,190,255,0.09)'; ctx.lineWidth = 1.2 * k; ctx.stroke();
  // continental shelf glow (shallow turquoise water around coasts)
  ctx.save();
  ctx.filter = `blur(${Math.round(22 * k)}px)`;
  ctx.beginPath(); path(land); ctx.fillStyle = 'rgba(30,140,190,0.55)'; ctx.fill();
  ctx.lineWidth = 10 * k; ctx.strokeStyle = 'rgba(30,140,190,0.55)'; ctx.stroke();
  ctx.filter = `blur(${Math.round(7 * k)}px)`;
  ctx.beginPath(); path(land); ctx.lineWidth = 6 * k; ctx.strokeStyle = 'rgba(80,215,220,0.55)'; ctx.stroke();
  ctx.restore();

  // land on its own layer so we can texture it with source-atop
  const lc = document.createElement('canvas'); lc.width = W; lc.height = H;
  const l = lc.getContext('2d');
  const lpath = geoPath(proj, l);
  const lg = l.createLinearGradient(0, 0, 0, H);
  lg.addColorStop(0.0, '#f3e9c6'); lg.addColorStop(0.13, '#e9d9a0'); lg.addColorStop(0.24, '#d4b24e');
  lg.addColorStop(0.33, '#b98f2a'); lg.addColorStop(0.42, '#6f9a3a'); lg.addColorStop(0.5, '#3f8a3a');
  lg.addColorStop(0.58, '#5e9636'); lg.addColorStop(0.66, '#c09630'); lg.addColorStop(0.76, '#d7b856');
  lg.addColorStop(0.86, '#efe3bb'); lg.addColorStop(1.0, '#fbf6e6');
  l.beginPath(); lpath(land); l.fillStyle = lg; l.fill();
  l.globalCompositeOperation = 'source-atop';
  // terrain variation blotches: deep greens, rich golds, ochre deserts
  const pal = ['34,92,40', '58,120,48', '205,160,50', '232,196,90', '160,110,40', '250,226,150'];
  for (let i = 0; i < 2200; i++) {
    const x = r() * W, y = H * 0.08 + r() * H * 0.84, rad = (14 + r() * 90) * k;
    const c = pal[(r() * pal.length) | 0];
    const g = l.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `rgba(${c},${0.22 + r() * 0.2})`); g.addColorStop(1, `rgba(${c},0)`);
    l.fillStyle = g; l.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // fine grain
  const grain = document.createElement('canvas'); grain.width = grain.height = 128;
  const gx = grain.getContext('2d'); const id = gx.createImageData(128, 128);
  for (let i = 0; i < id.data.length; i += 4) { const v = (r() * 255) | 0; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 22; }
  gx.putImageData(id, 0, 0);
  l.fillStyle = l.createPattern(grain, 'repeat'); l.fillRect(0, 0, W, H);
  l.globalCompositeOperation = 'source-over';
  ctx.drawImage(lc, 0, 0);
  // coastline + borders in gold
  ctx.beginPath(); path(land); ctx.lineWidth = 2.2 * k; ctx.strokeStyle = 'rgba(255,236,170,0.85)'; ctx.stroke();
  ctx.beginPath(); path(borders); ctx.lineWidth = 1.3 * k; ctx.strokeStyle = 'rgba(255,225,140,0.42)'; ctx.stroke();

  // land mask (for ocean specular + night lights)
  const mc = document.createElement('canvas'); mc.width = 1024; mc.height = 512;
  const m = mc.getContext('2d');
  const mproj = geoEquirectangular().scale(1024 / TAU).translate([512, 256]);
  m.fillStyle = '#000'; m.fillRect(0, 0, 1024, 512);
  m.beginPath(); geoPath(mproj, m)(land); m.fillStyle = '#fff'; m.fill();
  return { color: cv, mask: mc };
}

const NOISE_GLSL = /* glsl */`
float hash3(vec3 p){ p = fract(p*0.3183099 + .1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vnoise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash3(i+vec3(0,0,0)),hash3(i+vec3(1,0,0)),f.x), mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x), mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a = 0.5, s = 0.0; for(int i=0;i<4;i++){ s += a*vnoise(p); p = p*2.03 + vec3(1.7,9.2,3.1); a *= 0.5; } return s + 0.03; }
float fbm2(vec3 p){ return 0.5*vnoise(p) + 0.25*vnoise(p*2.03 + vec3(1.7,9.2,3.1)) + 0.12; }
`;

export class Globe {
  constructor(container) {
    this.container = container;
    const w = window.innerWidth, h = window.innerHeight;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; // all colours below are authored in display space
    r.setClearColor(0x000000, 0);
    this.canvas = r.domElement; this.canvas.className = 'intro-canvas';
    container.appendChild(this.canvas);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, w / h, 0.01, 200);
    this.camera.position.set(0, 0, 3.4);

    this.sunDir = new THREE.Vector3(1.0, 0.42, 0.75).normalize();
    this.uniforms = { uTime: { value: 0 }, uSun: { value: this.sunDir } };

    // groups: axial tilt -> lat tilt -> spin
    this.axis = new THREE.Group(); this.scene.add(this.axis);
    this.tilt = new THREE.Group(); this.axis.add(this.tilt);
    this.spin = new THREE.Group(); this.tilt.add(this.spin);

    const maxTex = r.capabilities.maxTextureSize;
    const W = Math.min(4096, maxTex);
    const tex = paintEarth(W);
    this.mapTex = new THREE.CanvasTexture(tex.color);
    this.mapTex.anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy());
    this.mapTex.colorSpace = THREE.NoColorSpace;
    this.maskTex = new THREE.CanvasTexture(tex.mask);
    this.maskTex.colorSpace = THREE.NoColorSpace;

    const earthMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.mapTex }, mask: { value: this.maskTex }, uSun: this.uniforms.uSun, uTime: this.uniforms.uTime },
      vertexShader: /* glsl */`
        varying vec2 vUv; varying vec3 vN; varying vec3 vW;
        void main(){ vUv = uv; vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */`
        uniform sampler2D map; uniform sampler2D mask; uniform vec3 uSun; uniform float uTime;
        varying vec2 vUv; varying vec3 vN; varying vec3 vW;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        void main(){
          vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
          vec3 base = texture2D(map, vUv).rgb;
          float land = texture2D(mask, vUv).r;
          float ndl = dot(N, uSun);
          float day = smoothstep(-0.18, 0.28, ndl);
          vec3 lit = base * (0.32 + 1.05*max(ndl, 0.0));
          // ocean glint
          vec3 H = normalize(uSun + V);
          float spec = pow(max(dot(N, H), 0.0), 120.0) * (1.0 - land);
          float sheen = pow(max(dot(N, H), 0.0), 14.0) * (1.0 - land);
          lit += vec3(1.0, 0.86, 0.6) * (spec * 0.55 + sheen * 0.08);
          // night side: dim map + golden city lights on land
          vec2 g = vUv * vec2(1600.0, 800.0);
          vec2 cell = floor(g); vec2 fc = fract(g) - 0.5;
          float r = h21(cell);
          float dotm = smoothstep(0.5, 0.05, length(fc - (vec2(h21(cell+7.1), h21(cell+3.3)) - 0.5) * 0.5));
          float c = step(0.82, r) * dotm * (0.5 + 0.5*r) * smoothstep(0.35, 0.75, h21(floor(vUv*vec2(90.0,45.0))));
          float lat = abs(vUv.y - 0.5);
          vec3 night = base * 0.10 + vec3(1.0, 0.72, 0.32) * c * land * smoothstep(0.42, 0.25, lat) * 0.85;
          vec3 col = mix(night, lit, day);
          // golden terminator
          col += vec3(1.0, 0.55, 0.2) * 0.18 * exp(-pow(ndl*7.0, 2.0)) * (0.4 + land);
          // inner atmospheric haze
          float fr = pow(1.0 - max(dot(N, V), 0.0), 2.6);
          col += vec3(0.35, 0.62, 1.0) * fr * (0.15 + 0.75*day);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.earth = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), earthMat);
    this.spin.add(this.earth);

    // clouds (procedural, own slow drift)
    this.cloudSpin = new THREE.Group(); this.spin.add(this.cloudSpin);
    const cloudMat = new THREE.ShaderMaterial({
      uniforms: { uSun: this.uniforms.uSun, uTime: this.uniforms.uTime },
      transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        varying vec3 vP; varying vec3 vN; varying vec3 vW;
        void main(){ vP = position; vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: NOISE_GLSL + /* glsl */`
        uniform vec3 uSun; uniform float uTime; varying vec3 vP; varying vec3 vN; varying vec3 vW;
        void main(){
          vec3 p = normalize(vP);
          vec3 q = vec3(p.x*2.6, p.y*5.2, p.z*2.6) + vec3(uTime*0.015, 0.0, uTime*0.01);
          float n = fbm(q + fbm2(q*1.7)*0.9);
          float band = 0.75 + 0.25*cos(p.y*9.0);
          float a = smoothstep(0.52, 0.78, n*band);
          vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
          float ndl = dot(N, uSun);
          float lightAmt = 0.18 + 0.95*smoothstep(-0.2, 0.6, ndl);
          vec3 col = mix(vec3(0.55,0.62,0.85), vec3(1.0,0.97,0.92), smoothstep(-0.1,0.5,ndl)) * lightAmt;
          float edge = smoothstep(0.0, 0.35, dot(N, V));
          gl_FragColor = vec4(col, a*0.72*edge);
        }`,
    });
    this.clouds = new THREE.Mesh(new THREE.SphereGeometry(1.014, 96, 72), cloudMat);
    this.cloudSpin.add(this.clouds);

    // atmosphere rim
    const atmoMat = new THREE.ShaderMaterial({
      uniforms: { uSun: this.uniforms.uSun },
      side: THREE.BackSide, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */`
        varying vec3 vN; varying vec3 vW;
        void main(){ vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */`
        uniform vec3 uSun; varying vec3 vN; varying vec3 vW;
        void main(){
          vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vW);
          float d = dot(N, V); // backside: negative toward the centre
          float i = pow(clamp(1.0 + d * 1.0 - 0.0, 0.0, 1.0), 1.0);
          float rim = smoothstep(0.0, 0.62, -d) ;
          float glow = pow(rim, 3.2) * smoothstep(1.0, 0.86, -d);
          float s = dot(N, uSun);
          vec3 col = mix(vec3(0.25,0.55,1.0), vec3(1.0,0.78,0.42), smoothstep(0.1, 0.9, s)*0.55);
          vec3 c = col * glow * (0.35 + 1.1*smoothstep(-0.5, 0.6, s));
          gl_FragColor = vec4(c, clamp(max(c.r, max(c.g, c.b)), 0.0, 1.0));
        }`,
    });
    this.atmo = new THREE.Mesh(new THREE.SphereGeometry(1.17, 96, 72), atmoMat);
    this.axis.add(this.atmo);

    // starfield (with a faint Milky Way band)
    const NS = 3200, pos = new Float32Array(NS * 3), sz = new Float32Array(NS), ph = new Float32Array(NS), col = new Float32Array(NS * 3);
    const rr = rng(42); const v = new THREE.Vector3(); const band = new THREE.Vector3(0.3, 1, 0.2).normalize();
    for (let i = 0; i < NS; i++) {
      for (;;) {
        v.set(rr() * 2 - 1, rr() * 2 - 1, rr() * 2 - 1); const l = v.length(); if (l < 0.05 || l > 1) continue; v.divideScalar(l);
        const inBand = Math.abs(v.dot(band)); if (i < NS * 0.45 && inBand > 0.18 && rr() > 0.15) continue; break;
      }
      v.multiplyScalar(60); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
      const big = rr(); sz[i] = big > 0.985 ? 3.2 + rr() * 2 : big > 0.9 ? 1.8 + rr() : 0.7 + rr() * 1.0;
      ph[i] = rr() * TAU;
      const t = rr(); const c = t < 0.15 ? [1.0, 0.85, 0.6] : t < 0.35 ? [0.7, 0.82, 1.0] : [1, 1, 1];
      col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    sg.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    sg.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    this.starUniforms = { uTime: this.uniforms.uTime, uPR: { value: 1 } };
    const starMat = new THREE.ShaderMaterial({
      uniforms: this.starUniforms, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */`
        attribute float aSize; attribute float aPhase; attribute vec3 aColor; uniform float uTime; uniform float uPR;
        varying vec3 vC; varying float vA;
        void main(){ vC = aColor; vA = 0.55 + 0.45*sin(uTime*(0.8+aPhase*0.3) + aPhase*7.0);
          gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_PointSize = aSize*uPR*1.6; }`,
      fragmentShader: /* glsl */`
        varying vec3 vC; varying float vA;
        void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); float a = smoothstep(0.5, 0.0, r); a *= a;
          float k = a * vA; gl_FragColor = vec4(vC * k, k); }`,
    });
    this.stars = new THREE.Points(sg, starMat);
    this.scene.add(this.stars);

    // location pin (child of the spinning earth)
    this.pin = new THREE.Group(); this.pin.visible = false;
    const pinMat = new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.pinMat = pinMat;
    this.pinDot = new THREE.Mesh(new THREE.CircleGeometry(0.012, 24), pinMat);
    this.pinRing = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.026, 48), pinMat.clone());
    this.pinRing2 = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.023, 48), pinMat.clone());
    const beamGeo = new THREE.CylinderGeometry(0.0025, 0.0025, 0.14, 8, 1, true); beamGeo.translate(0, 0.07, 0); beamGeo.rotateX(Math.PI / 2);
    this.pinBeam = new THREE.Mesh(beamGeo, pinMat.clone()); this.pinBeam.material.opacity = 0.55; this.pinBeam.visible = false;
    this.pin.add(this.pinDot, this.pinRing, this.pinRing2, this.pinBeam);
    this.earth.add(this.pin);
    this.pinWorld = new THREE.Vector3();

    // animated state (current -> target with exponential smoothing)
    this.cur = { ry: 0, rx: 0.25, az: 0.35, dist: 3.4, off: 0.22, fov: 34 };
    this.tgt = { ...this.cur };
    this.rate = { ry: 1.6, rx: 1.6, az: 1.2, dist: 1.2, off: 1.6, fov: 1.5 };
    this.spinSpeed = 0.06;
    this.cloudSpeed = 0.012;
    this.time = 0;
    this._tmp = new THREE.Vector3(); this._proj = new THREE.Vector3();

    this.onResize = () => this.resize();
    window.addEventListener('resize', this.onResize);
    this.resize();
    this.running = true;
    this.last = performance.now();
    this.onFrame = null;
    const loop = (now) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      this.update(dt);
      if (this.onFrame) this.onFrame(dt);
      this.renderer.render(this.scene, this.camera);
    };
    this.raf = requestAnimationFrame(loop);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    // cap total pixels (4K screens) to keep the title cheap
    const pr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(9e6 / (w * h)));
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.starUniforms.uPR.value = pr * Math.max(1, Math.min(w, h) / 1000);
    this.camera.aspect = w / h;
    this.applyOffset();
  }

  applyOffset() {
    const w = window.innerWidth, h = window.innerHeight;
    // shift the globe horizontally by `off` (fraction of width) via a view offset
    this.camera.setViewOffset(w, h, -this.cur.off * w, 0, w, h);
    this.camera.updateProjectionMatrix();
  }

  // ---- control API ----
  lookAt(lat, lon, { tiltLat = 1 } = {}) {
    const v = latLonToVec(lat, lon, 1, this._tmp);
    const a = Math.atan2(v.x, v.z);
    let ry = -a;
    // shortest path from the current spin angle
    const d = ((ry - this.cur.ry) % TAU + TAU * 1.5) % TAU - Math.PI;
    this.tgt.ry = this.cur.ry + d;
    this.tgt.rx = lat * D2R * tiltLat;
    this.tgt.az = 0;
    this.spinSpeed = 0;
  }
  freeSpin(speed = 0.06, rx = 0.25, az = 0.35) { this.spinSpeed = speed; this.tgt.rx = rx; this.tgt.az = az; }
  setView({ dist, off, fov } = {}, rate) {
    if (dist != null) this.tgt.dist = dist;
    if (off != null) this.tgt.off = off;
    if (fov != null) this.tgt.fov = fov;
    if (rate) { this.rate.dist = rate; this.rate.off = rate; this.rate.fov = rate; }
  }
  setRates(r) { Object.assign(this.rate, r); }
  setPin(lat, lon, color = 0xffd76a) {
    latLonToVec(lat, lon, 1.002, this.pin.position);
    this.pin.quaternion.setFromUnitVectors(this._z || (this._z = new THREE.Vector3(0, 0, 1)), this._tmp.copy(this.pin.position).normalize());
    this.pin.visible = true;
    this.pinMat.color.set(color); this.pinRing.material.color.set(color); this.pinRing2.material.color.set(color); this.pinBeam.material.color.set(color);
    this.pinT = 0;
  }
  hidePin() { this.pin.visible = false; }
  // screen position of pin (CSS px) or null when on the far side
  pinScreen() {
    if (!this.pin.visible) return null;
    this.pin.getWorldPosition(this.pinWorld);
    const facing = this.pinWorld.dot(this._tmp.copy(this.camera.position).sub(this.pinWorld));
    const p = this._proj.copy(this.pinWorld).project(this.camera);
    return { x: (p.x + 1) / 2 * window.innerWidth, y: (1 - p.y) / 2 * window.innerHeight, visible: facing > 0 };
  }

  update(dt) {
    this.time += dt;
    this.uniforms.uTime.value = this.time;
    const c = this.cur, t = this.tgt, R = this.rate;
    if (this.spinSpeed) t.ry += this.spinSpeed * dt;
    for (const k of ['ry', 'rx', 'az', 'dist', 'off', 'fov']) c[k] += (t[k] - c[k]) * (1 - Math.exp(-R[k] * dt));
    this.spin.rotation.y = c.ry;
    this.tilt.rotation.x = c.rx;
    this.axis.rotation.z = c.az;
    this.cloudSpin.rotation.y += this.cloudSpeed * dt;
    this.camera.position.set(0, 0, c.dist);
    this.camera.fov = c.fov;
    this.applyOffset();
    this.stars.rotation.y = this.time * 0.004;
    if (this.pin.visible) {
      this.pinT += dt;
      const p1 = (this.pinT * 0.7) % 1, p2 = (this.pinT * 0.7 + 0.5) % 1;
      this.pinRing.scale.setScalar(1 + p1 * 2.6); this.pinRing.material.opacity = 1 - p1;
      this.pinRing2.scale.setScalar(1 + p2 * 2.6); this.pinRing2.material.opacity = 1 - p2;
      // keep pin readable when zoomed out, small when close
      const s = THREE.MathUtils.clamp((c.dist - 1) / 2.2, 0.35, 1.2);
      this.pin.scale.setScalar(s);
    }
  }

  dispose() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) m.dispose(); }
    });
    this.mapTex.dispose(); this.maskTex.dispose();
    this.renderer.dispose();
    try { this.renderer.forceContextLoss(); } catch {}
    this.canvas.remove();
    this.scene = null; this.renderer = null;
  }
}
