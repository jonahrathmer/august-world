// Life module — GPU billboard particle pools.
// One InstancedBufferGeometry per pool (a single draw call), camera-facing quads expanded in the
// vertex shader, so there is no point-size limit and no per-frame allocation.
//   pool.spawn(x,y,z, vx,vy,vz, life, size0, size1, r,g,b,a, opts?) -> slot index or -1
// opts (all optional, numbers): drag, grav (+ = falls), wind (0..1 how much wind pushes), fin (fade-in
// fraction), shape (0 puff, 1 confetti, 2 soft dot, 3 glow dot, 4 self-lit fire puff), spin (rad/s), flicker (0..1)
import * as THREE from 'three';

const VS = /* glsl */`
  attribute vec3 iPos; attribute vec4 iCol; attribute vec3 iSR;
  varying vec2 vUv; varying vec4 vCol; varying float vShape; varying float vFog;
  uniform float uFogNear; uniform float uFogFar;
  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(iPos, 1.0);
    float c = cos(iSR.y), s = sin(iSR.y);
    vec2 p = position.xy;
    if (iSR.z > 0.5 && iSR.z < 1.5) p.x *= abs(sin(iSR.y * 1.7)) * 0.85 + 0.15;   // confetti flip
    p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
    mvPosition.xy += p * iSR.x;
    gl_Position = projectionMatrix * mvPosition;
    vUv = uv; vCol = iCol; vShape = iSR.z;
    vFog = smoothstep(uFogNear, uFogFar, -mvPosition.z);
  }`;

const FS_ALPHA = /* glsl */`
  uniform sampler2D uTex; uniform vec3 uLight; uniform vec3 uFogColor;
  varying vec2 vUv; varying vec4 vCol; varying float vShape; varying float vFog;
  void main() {
    float a;
    bool unlit = vShape > 3.5;   // shape 4: self-lit puff (fire)
    if (vShape < 0.5 || unlit) a = texture2D(uTex, vUv).a;
    else if (vShape < 1.5) { vec2 d = abs(vUv - 0.5); a = 1.0 - smoothstep(0.38, 0.5, max(d.x, d.y)); }
    else { float d = length(vUv - 0.5) * 2.0; a = 1.0 - smoothstep(0.2, 1.0, d); }
    a *= vCol.a;
    if (a < 0.004) discard;
    vec3 col = unlit ? vCol.rgb : vCol.rgb * (vShape > 0.5 && vShape < 1.5 ? max(uLight, vec3(0.45)) : uLight);
    col = mix(col, uFogColor, vFog);
    gl_FragColor = vec4(col, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const FS_ADD = /* glsl */`
  varying vec2 vUv; varying vec4 vCol; varying float vShape; varying float vFog;
  void main() {
    vec2 q = vUv - 0.5;
    float d = length(q) * 2.0;
    float core = 1.0 - smoothstep(0.0, 0.35, d);
    float halo = pow(max(0.0, 1.0 - d), 2.2);
    float a = (core * 0.9 + halo * 0.6) * vCol.a;
    if (a < 0.003) discard;
    vec3 col = vCol.rgb * a * (1.0 - vFog);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

let _puffTex = null;
export function puffTexture() {
  if (_puffTex) return _puffTex;
  const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const cx = cv.getContext('2d');
  // a few overlapping soft blobs -> fluffy, slightly irregular puff
  const blobs = [[32, 34, 22, 0.9], [22, 30, 14, 0.6], [42, 28, 14, 0.6], [30, 22, 12, 0.5], [38, 40, 13, 0.5], [24, 40, 12, 0.45]];
  for (const [x, y, r, a] of blobs) {
    const g = cx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.55, `rgba(255,255,255,${a * 0.55})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    cx.fillStyle = g; cx.beginPath(); cx.arc(x, y, r, 0, Math.PI * 2); cx.fill();
  }
  _puffTex = new THREE.CanvasTexture(cv);
  _puffTex.colorSpace = THREE.NoColorSpace;
  return _puffTex;
}

export class ParticlePool {
  constructor(gfx, { capacity = 2000, additive = false, renderOrder = 3 } = {}) {
    this.gfx = gfx; this.cap = capacity; this.n = 0; this.additive = additive;
    const C = capacity;
    this.px = new Float32Array(C); this.py = new Float32Array(C); this.pz = new Float32Array(C);
    this.vx = new Float32Array(C); this.vy = new Float32Array(C); this.vz = new Float32Array(C);
    this.age = new Float32Array(C); this.life = new Float32Array(C);
    this.s0 = new Float32Array(C); this.s1 = new Float32Array(C);
    this.cr = new Float32Array(C); this.cg = new Float32Array(C); this.cb = new Float32Array(C); this.ca = new Float32Array(C);
    this.drag = new Float32Array(C); this.grav = new Float32Array(C); this.wind = new Float32Array(C);
    this.fin = new Float32Array(C); this.shape = new Uint8Array(C); this.rot = new Float32Array(C); this.spin = new Float32Array(C);
    this.flick = new Float32Array(C);
    this.windX = 0.25; this.windZ = 0.1;

    const quad = new THREE.PlaneGeometry(1, 1);
    const g = this.geo = new THREE.InstancedBufferGeometry();
    g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(C * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(C * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aSR = new THREE.InstancedBufferAttribute(new Float32Array(C * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.aPos); g.setAttribute('iCol', this.aCol); g.setAttribute('iSR', this.aSR);
    g.instanceCount = 0;
    const fog = gfx.scene.fog;
    this.uniforms = {
      uTex: { value: puffTexture() }, uLight: { value: new THREE.Color(1, 1, 1) },
      uFogColor: { value: fog ? fog.color : new THREE.Color(0xbcd8ef) },
      uFogNear: { value: fog ? fog.near : 140 }, uFogFar: { value: fog ? fog.far : 420 },
    };
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: additive ? FS_ADD : FS_ALPHA, uniforms: this.uniforms,
      transparent: true, depthWrite: false, depthTest: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = renderOrder;
    this.mesh.castShadow = false; this.mesh.receiveShadow = false;
    gfx.scene.add(this.mesh);
  }

  get free() { return this.cap - this.n; }

  spawn(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, o) {
    if (this.n >= this.cap) return -1;
    const i = this.n++;
    this.px[i] = x; this.py[i] = y; this.pz[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.age[i] = 0; this.life[i] = Math.max(0.05, life); this.s0[i] = s0; this.s1[i] = s1;
    this.cr[i] = r; this.cg[i] = g; this.cb[i] = b; this.ca[i] = a;
    this.drag[i] = o && o.drag != null ? o.drag : 0.6; this.grav[i] = o && o.grav != null ? o.grav : 0;
    this.wind[i] = o && o.wind != null ? o.wind : 0; this.fin[i] = o && o.fin != null ? o.fin : 0.08;
    this.shape[i] = o && o.shape != null ? o.shape : 0; this.rot[i] = Math.random() * 6.283;
    this.spin[i] = o && o.spin != null ? o.spin : (Math.random() - 0.5) * 0.6; this.flick[i] = o && o.flicker != null ? o.flicker : 0;
    return i;
  }

  _copy(d, s) {
    this.px[d] = this.px[s]; this.py[d] = this.py[s]; this.pz[d] = this.pz[s];
    this.vx[d] = this.vx[s]; this.vy[d] = this.vy[s]; this.vz[d] = this.vz[s];
    this.age[d] = this.age[s]; this.life[d] = this.life[s]; this.s0[d] = this.s0[s]; this.s1[d] = this.s1[s];
    this.cr[d] = this.cr[s]; this.cg[d] = this.cg[s]; this.cb[d] = this.cb[s]; this.ca[d] = this.ca[s];
    this.drag[d] = this.drag[s]; this.grav[d] = this.grav[s]; this.wind[d] = this.wind[s]; this.fin[d] = this.fin[s];
    this.shape[d] = this.shape[s]; this.rot[d] = this.rot[s]; this.spin[d] = this.spin[s]; this.flick[d] = this.flick[s];
  }

  update(dt) {
    const P = this.aPos.array, Cc = this.aCol.array, S = this.aSR.array;
    const wx = this.windX, wz = this.windZ;
    let i = 0;
    while (i < this.n) {
      const ag = this.age[i] + dt;
      if (ag >= this.life[i]) { const last = --this.n; if (i !== last) this._copy(i, last); continue; }
      this.age[i] = ag;
      const k = Math.max(0, 1 - this.drag[i] * dt);
      const w = this.wind[i];
      this.vx[i] = this.vx[i] * k + wx * w * dt; this.vz[i] = this.vz[i] * k + wz * w * dt;
      this.vy[i] = this.vy[i] * k - this.grav[i] * dt;
      this.px[i] += this.vx[i] * dt; this.py[i] += this.vy[i] * dt; this.pz[i] += this.vz[i] * dt;
      if (this.shape[i] === 1 && this.py[i] < 0.27) { this.py[i] = 0.27; this.vx[i] = this.vz[i] = this.vy[i] = 0; this.spin[i] = 0; }
      this.rot[i] += this.spin[i] * dt;
      const t = ag / this.life[i];
      const fi = this.fin[i];
      let a = this.ca[i] * (fi > 0 ? Math.min(1, t / fi) : 1) * (1 - t) * (1 - t * 0.2);
      if (this.flick[i] > 0) a *= 1 - this.flick[i] * (0.5 + 0.5 * Math.sin(ag * 40 + i));
      const o3 = i * 3, o4 = i * 4;
      P[o3] = this.px[i]; P[o3 + 1] = this.py[i]; P[o3 + 2] = this.pz[i];
      Cc[o4] = this.cr[i]; Cc[o4 + 1] = this.cg[i]; Cc[o4 + 2] = this.cb[i]; Cc[o4 + 3] = a;
      S[o3] = this.s0[i] + (this.s1[i] - this.s0[i]) * t; S[o3 + 1] = this.rot[i]; S[o3 + 2] = this.shape[i];
      i++;
    }
    this.geo.instanceCount = this.n;
    if (this.n > 0) {
      this.aPos.clearUpdateRanges(); this.aPos.addUpdateRange(0, this.n * 3); this.aPos.needsUpdate = true;
      this.aCol.clearUpdateRanges(); this.aCol.addUpdateRange(0, this.n * 4); this.aCol.needsUpdate = true;
      this.aSR.clearUpdateRanges(); this.aSR.addUpdateRange(0, this.n * 3); this.aSR.needsUpdate = true;
    }
    const fog = this.gfx.scene.fog;
    if (fog) { this.uniforms.uFogNear.value = fog.near; this.uniforms.uFogFar.value = fog.far; }
  }

  clear() { this.n = 0; this.geo.instanceCount = 0; }
}

// Simple static/dynamic glow-dot layer (car lights, nav lights, windows): caller writes positions each frame.
export class GlowLayer {
  constructor(gfx, capacity = 1000, renderOrder = 3) {
    this.pool = new ParticlePool(gfx, { capacity, additive: true, renderOrder });
    this.cap = capacity; this.n = 0;
  }
  begin() { this.n = 0; }
  add(x, y, z, size, r, g, b, a) {
    if (this.n >= this.cap) return;
    const i = this.n++, P = this.pool.aPos.array, C = this.pool.aCol.array, S = this.pool.aSR.array;
    P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
    C[i * 4] = r; C[i * 4 + 1] = g; C[i * 4 + 2] = b; C[i * 4 + 3] = a;
    S[i * 3] = size; S[i * 3 + 1] = 0; S[i * 3 + 2] = 3;
  }
  end() {
    const p = this.pool; p.geo.instanceCount = this.n;
    if (this.n) {
      p.aPos.clearUpdateRanges(); p.aPos.addUpdateRange(0, this.n * 3); p.aPos.needsUpdate = true;
      p.aCol.clearUpdateRanges(); p.aCol.addUpdateRange(0, this.n * 4); p.aCol.needsUpdate = true;
      p.aSR.clearUpdateRanges(); p.aSR.addUpdateRange(0, this.n * 3); p.aSR.needsUpdate = true;
    }
    const fog = p.gfx.scene.fog;
    if (fog) { p.uniforms.uFogNear.value = fog.near; p.uniforms.uFogFar.value = fog.far; }
  }
}
