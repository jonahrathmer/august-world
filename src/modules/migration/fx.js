// Migration visual effects: own particle pools (petals, water, powder, confetti, lights, fireworks),
// arrival ship + plane, dragon / samba parades. Everything pooled; no allocation in the hot loops.
import * as THREE from 'three';
import { LAND_H } from '../../core/constants.js';

// ---------------------------------------------------------------- particles
const PVS = `
  attribute vec4 aCol; attribute vec2 aSS; uniform float uScale; varying vec4 vCol; varying float vShape; varying float vRot;
  void main(){ vCol = aCol; vShape = aSS.y; vRot = position.x * 7.0 + position.z * 3.0;
    vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
    gl_PointSize = aSS.x * uScale / max(0.5, -mv.z); }`;
const PFS = `
  varying vec4 vCol; varying float vShape; varying float vRot; uniform float uAdd;
  void main(){ vec2 p = gl_PointCoord - 0.5; float a;
    if (vShape < 0.5) { a = 1.0 - smoothstep(0.15, 0.5, length(p)); }
    else if (vShape < 1.5) { float c = cos(vRot), s = sin(vRot); vec2 q = vec2(c*p.x - s*p.y, s*p.x + c*p.y); q.x *= 2.2; a = step(max(abs(q.x), abs(q.y)), 0.42); }
    else if (vShape < 2.5) { float c = cos(vRot), s = sin(vRot); vec2 q = vec2(c*p.x - s*p.y, s*p.x + c*p.y); q.y *= 1.9; a = 1.0 - smoothstep(0.3, 0.42, length(q)); }
    else { float d = length(p) * 2.0; a = pow(max(0.0, 1.0 - d), 2.0) + (1.0 - smoothstep(0.0, 0.25, d)); }
    a *= vCol.a; if (a < 0.01) discard;
    gl_FragColor = uAdd > 0.5 ? vec4(vCol.rgb * a, 1.0) : vec4(vCol.rgb, a);
    #include <colorspace_fragment>
  }`;

export class Particles {
  constructor(scene, cap, additive) {
    this.cap = cap; this.n = 0;
    const g = this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(cap * 3); this.col = new Float32Array(cap * 4); this.ss = new Float32Array(cap * 2);
    this.vel = new Float32Array(cap * 3); this.life = new Float32Array(cap); this.max = new Float32Array(cap);
    this.grav = new Float32Array(cap); this.drag = new Float32Array(cap); this.flut = new Float32Array(cap); this.a0 = new Float32Array(cap);
    const pa = new THREE.BufferAttribute(this.pos, 3); pa.setUsage(THREE.DynamicDrawUsage);
    const ca = new THREE.BufferAttribute(this.col, 4); ca.setUsage(THREE.DynamicDrawUsage);
    const sa = new THREE.BufferAttribute(this.ss, 2); sa.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', pa); g.setAttribute('aCol', ca); g.setAttribute('aSS', sa);
    g.setDrawRange(0, 0);
    this.uScale = { value: 600 };
    this.mat = new THREE.ShaderMaterial({ vertexShader: PVS, fragmentShader: PFS, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uScale: this.uScale, uAdd: { value: additive ? 1 : 0 } } });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 8;
    scene.add(this.points);
  }
  // shape: 0 soft, 1 confetti, 2 petal, 3 glow
  spawn(x, y, z, vx, vy, vz, life, size, hex, alpha = 1, shape = 0, grav = 1, drag = 0.2, flutter = 0) {
    if (this.n >= this.cap) return -1;
    const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    _c.setHex(hex); this.col[i * 4] = _c.r; this.col[i * 4 + 1] = _c.g; this.col[i * 4 + 2] = _c.b; this.col[i * 4 + 3] = alpha; this.a0[i] = alpha;
    this.ss[i * 2] = size; this.ss[i * 2 + 1] = shape;
    this.life[i] = life; this.max[i] = life; this.grav[i] = grav; this.drag[i] = drag; this.flut[i] = flutter;
    return i;
  }
  update(dt, t, renderer, camera) {
    this.uScale.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) * 0.5;
    let n = this.n; const P = this.pos, V = this.vel, C = this.col;
    for (let i = 0; i < n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { // swap-remove
        n--; if (i !== n) this._move(n, i); i--; continue;
      }
      const k = 1 - Math.min(1, this.drag[i] * dt);
      V[i * 3] *= k; V[i * 3 + 1] = V[i * 3 + 1] * k - this.grav[i] * dt; V[i * 3 + 2] *= k;
      const f = this.flut[i];
      P[i * 3] += (V[i * 3] + (f ? Math.sin(t * 2.3 + i) * f : 0)) * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += (V[i * 3 + 2] + (f ? Math.cos(t * 1.9 + i * 1.7) * f : 0)) * dt;
      if (P[i * 3 + 1] < LAND_H * 0.2 && this.grav[i] > 0) { P[i * 3 + 1] = LAND_H * 0.2; V[i * 3 + 1] = 0; V[i * 3] *= 0.5; V[i * 3 + 2] *= 0.5; }
      const lf = this.life[i] / this.max[i];
      C[i * 4 + 3] = this.a0[i] * Math.min(1, lf * 3) * Math.min(1, (1 - lf) * 12 + 0.2);
    }
    this.n = n;
    this.geo.setDrawRange(0, n);
    if (n) { this.geo.attributes.position.needsUpdate = true; this.geo.attributes.aCol.needsUpdate = true; this.geo.attributes.aSS.needsUpdate = true; }
  }
  _move(from, to) {
    for (let k = 0; k < 3; k++) { this.pos[to * 3 + k] = this.pos[from * 3 + k]; this.vel[to * 3 + k] = this.vel[from * 3 + k]; }
    for (let k = 0; k < 4; k++) this.col[to * 4 + k] = this.col[from * 4 + k];
    this.ss[to * 2] = this.ss[from * 2]; this.ss[to * 2 + 1] = this.ss[from * 2 + 1];
    this.life[to] = this.life[from]; this.max[to] = this.max[from]; this.grav[to] = this.grav[from]; this.drag[to] = this.drag[from]; this.flut[to] = this.flut[from]; this.a0[to] = this.a0[from];
  }
}
const _c = new THREE.Color();

// ---------------------------------------------------------------- fireworks
export class Fireworks {
  constructor(add) { this.add = add; this.rockets = []; }
  launch(x, z, colors, delay = 0) { this.rockets.push({ x: x + (Math.random() - 0.5) * 2, z: z + (Math.random() - 0.5) * 2, y: LAND_H, vy: 5 + Math.random() * 2.2, t: -delay, col: colors[(Math.random() * colors.length) | 0], col2: colors[(Math.random() * colors.length) | 0] }); }
  update(dt) {
    for (let k = this.rockets.length - 1; k >= 0; k--) {
      const r = this.rockets[k]; r.t += dt; if (r.t < 0) continue;
      r.y += r.vy * dt; r.vy -= 3.2 * dt;
      this.add.spawn(r.x, r.y, r.z, 0, -0.3, 0, 0.35, 0.09, 0xffd9a0, 0.8, 3, 0.5, 1);
      if (r.vy < 0.6) {
        const n = 70;
        for (let i = 0; i < n; i++) {
          const u = Math.random() * 2 - 1, th = Math.random() * 6.283, s = Math.sqrt(1 - u * u);
          const sp = 2.2 + Math.random() * 0.6;
          this.add.spawn(r.x, r.y, r.z, s * Math.cos(th) * sp, u * sp, s * Math.sin(th) * sp, 1.3 + Math.random() * 0.7, 0.16, i % 3 ? r.col : r.col2, 1, 3, 1.3, 1.6);
        }
        this.add.spawn(r.x, r.y, r.z, 0, 0, 0, 0.35, 2.2, r.col, 0.7, 3, 0, 0);
        this.rockets.splice(k, 1);
      }
    }
  }
}

// ---------------------------------------------------------------- shared helpers
function std(color, extra = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.05, ...extra }); }
function mergeColored(parts) { // parts: [geometry, hexColor, emissiveHex?]
  const geos = [];
  for (const [g0, hex, em] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0; const n = g.attributes.position.count;
    const c = new Float32Array(n * 3); const e = new Float32Array(n * 3);
    _c.setHex(hex); for (let i = 0; i < n; i++) { c[i * 3] = _c.r; c[i * 3 + 1] = _c.g; c[i * 3 + 2] = _c.b; }
    if (em != null) { _c.setHex(em); for (let i = 0; i < n; i++) { e[i * 3] = _c.r; e[i * 3 + 1] = _c.g; e[i * 3 + 2] = _c.b; } }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('emc', new THREE.BufferAttribute(e, 3));
    if (g.attributes.uv) g.deleteAttribute('uv');
    geos.push(g);
  }
  let total = 0; for (const g of geos) total += g.attributes.position.count;
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color', 'emc']) {
    const arr = new Float32Array(total * 3); let o = 0;
    for (const g of geos) { arr.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, 3));
  }
  out.computeBoundingSphere();
  return out;
}
let _vcMat = null;
function vcMaterial() {
  if (_vcMat) return _vcMat;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.08 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 emc; varying vec3 vEmc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEmc = emc;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vEmc;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vEmc;');
  };
  m.customProgramCacheKey = () => 'aug-mig-vc';
  return (_vcMat = m);
}
const box = (sx, sy, sz, x, y, z) => new THREE.BoxGeometry(sx, sy, sz).translate(x, y + sy / 2, z);
const cyl = (rt, rb, h, seg, x, y, z) => new THREE.CylinderGeometry(rt, rb, h, seg).translate(x, y + h / 2, z);

// ---------------------------------------------------------------- arrival ship (ferry, bow along +x)
export function buildShip() {
  const parts = [];
  // hull: tapered extrude
  const sh = new THREE.Shape();
  sh.moveTo(-2.0, -0.5); sh.lineTo(1.3, -0.5); sh.quadraticCurveTo(2.25, -0.35, 2.4, 0); sh.quadraticCurveTo(2.25, 0.35, 1.3, 0.5); sh.lineTo(-2.0, 0.5); sh.quadraticCurveTo(-2.15, 0, -2.0, -0.5);
  const hull = new THREE.ExtrudeGeometry(sh, { depth: 0.42, bevelEnabled: false, curveSegments: 6 });
  hull.rotateX(-Math.PI / 2); hull.translate(0, -0.14, 0); // shape y -> -z after rotate; extrude goes up
  parts.push([hull, 0x1d2b4a]);
  const band = new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: false, curveSegments: 6 }); band.rotateX(-Math.PI / 2); band.scale(1.005, 1, 1.01); band.translate(0, 0.21, 0);
  parts.push([band, 0xe8b931]);
  const deck = new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: false, curveSegments: 6 }); deck.rotateX(-Math.PI / 2); deck.scale(0.97, 1, 0.94); deck.translate(0, 0.27, 0);
  parts.push([deck, 0xc8b08a]);
  // superstructure
  parts.push([box(2.0, 0.3, 0.78, -0.55, 0.28, 0), 0xffffff]);
  parts.push([box(2.02, 0.07, 0.8, -0.55, 0.38, 0), 0x2b4a7a, 0x0a1a33]);
  parts.push([box(1.4, 0.24, 0.7, -0.75, 0.58, 0), 0xffffff]);
  parts.push([box(1.42, 0.06, 0.72, -0.75, 0.66, 0), 0x2b4a7a, 0x0a1a33]);
  parts.push([box(0.6, 0.16, 0.6, -0.45, 0.82, 0), 0xf2f2f2]); // bridge
  parts.push([box(0.62, 0.05, 0.62, -0.45, 0.88, 0), 0x223355, 0x0a1a33]);
  // lifeboats
  for (const z of [-0.42, 0.42]) for (const x of [-1.2, -0.4, 0.3]) parts.push([box(0.32, 0.08, 0.1, x, 0.5, z), 0xff7a1a]);
  // mast
  parts.push([cyl(0.015, 0.02, 0.7, 5, 1.2, 0.28, 0), 0xdddddd]);
  const g = mergeColored(parts);
  const mesh = new THREE.Mesh(g, vcMaterial()); mesh.castShadow = true; mesh.receiveShadow = true;
  const grp = new THREE.Group(); grp.add(mesh);
  // funnel (culture colour) + flag
  const funnelMat = std(0xd0021b); const stripeMat = std(0xffffff);
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.42, 10), funnelMat); funnel.position.set(-1.25, 0.98, 0); funnel.castShadow = true; grp.add(funnel);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.153, 0.155, 0.08, 10), stripeMat); stripe.position.set(-1.25, 1.08, 0); grp.add(stripe);
  const flagMats = [std(0xffffff, { side: THREE.DoubleSide }), std(0xd0021b, { side: THREE.DoubleSide }), std(0x2255aa, { side: THREE.DoubleSide })];
  const flag = new THREE.Group(); flag.position.set(1.2, 0.86, 0);
  for (let k = 0; k < 3; k++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.06), flagMats[k]); s.position.set(-0.13, 0.06 - k * 0.06, 0); flag.add(s); }
  grp.add(flag);
  // smoke puffs handled by module particles
  grp.userData = { funnelMat, stripeMat, flagMats, flag };
  grp.visible = false;
  return grp;
}

// ---------------------------------------------------------------- plane (nose along +x)
export function buildPlane() {
  const parts = [];
  const fus = new THREE.CylinderGeometry(0.16, 0.16, 2.4, 10); fus.rotateZ(Math.PI / 2); parts.push([fus.translate(0, 0.3, 0), 0xf5f7fa]);
  const nose = new THREE.SphereGeometry(0.16, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2); nose.rotateZ(-Math.PI / 2); nose.scale(1.8, 1, 1); parts.push([nose.translate(1.2, 0.3, 0), 0xf5f7fa]);
  const tail = new THREE.ConeGeometry(0.16, 0.6, 10); tail.rotateZ(Math.PI / 2); parts.push([tail.translate(-1.5, 0.33, 0), 0xf5f7fa]);
  parts.push([box(0.7, 0.04, 3.0, -0.05, 0.24, 0), 0xdfe4ea]);
  parts.push([box(0.32, 0.03, 1.0, -1.55, 0.36, 0), 0xdfe4ea]);
  parts.push([box(0.4, 0.5, 0.04, -1.6, 0.36, 0), 0xe8b931]);
  for (const z of [-0.7, 0.7]) parts.push([cyl(0.08, 0.08, 0.3, 8, 0, 0, 0).rotateZ(Math.PI / 2).translate(0.05, 0.13, z), 0x8a93a0]);
  parts.push([box(1.8, 0.04, 0.33, 0.1, 0.33, 0), 0x2b4a7a, 0x0a1a33]); // window band
  const mesh = new THREE.Mesh(mergeColored(parts), vcMaterial()); mesh.castShadow = true;
  const grp = new THREE.Group(); grp.add(mesh); grp.visible = false; grp.scale.setScalar(0.85);
  return grp;
}

// ---------------------------------------------------------------- dragon (segments follow a curve)
export function buildDragon(segCount = 16) {
  const grp = new THREE.Group();
  const red = std(0xd1141c, { emissive: 0x330000 }), gold = std(0xffc61a, { emissive: 0x332200, metalness: 0.4, roughness: 0.35 }), white = std(0xffffff);
  const pole = std(0x6b4a2a);
  const segGeo = new THREE.SphereGeometry(0.13, 10, 7); segGeo.scale(1.25, 0.85, 1.0);
  const finGeo = new THREE.ConeGeometry(0.05, 0.12, 4); finGeo.translate(0, 0.14, 0);
  const poleGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.2, 4); poleGeo.translate(0, -0.1, 0);
  const segs = [];
  for (let k = 0; k < segCount; k++) {
    const s = new THREE.Group();
    const body = new THREE.Mesh(segGeo, k % 2 ? gold : red); body.castShadow = true; s.add(body);
    const fin = new THREE.Mesh(finGeo, k % 2 ? red : gold); s.add(fin);
    const p = new THREE.Mesh(poleGeo, pole); p.position.y = -0.08; s.add(p);
    const sc = k < segCount - 3 ? 1 : 1 - (k - (segCount - 4)) * 0.2; s.scale.setScalar(sc);
    grp.add(s); segs.push(s);
  }
  // head
  const head = new THREE.Group();
  const hb = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.24), red); hb.castShadow = true; head.add(hb);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.2), red); snout.position.set(0.2, -0.03, 0); head.add(snout);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.18), gold); jaw.position.set(0.18, -0.11, 0); head.add(jaw);
  for (const z of [-0.08, 0.08]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), white); eye.position.set(0.1, 0.08, z); head.add(eye);
    const pup = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), std(0x111111)); pup.position.set(0.13, 0.085, z * 1.15); head.add(pup);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.2, 5), gold); horn.position.set(-0.08, 0.17, z); horn.rotation.z = 0.7; head.add(horn);
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.004, 0.28, 4), gold); wh.position.set(0.32, -0.05, z * 1.6); wh.rotation.z = 1.2; wh.rotation.x = z * 4; head.add(wh);
  }
  const mane = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.18, 6), gold); mane.position.set(-0.16, 0.08, 0); mane.rotation.z = 1.9; head.add(mane);
  const hp = new THREE.Mesh(poleGeo, pole); hp.position.y = -0.1; head.add(hp);
  grp.add(head);
  // pearl carried in front
  const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), std(0xfff6d0, { emissive: 0xffcc55, emissiveIntensity: 1.2 }));
  grp.add(pearl);
  grp.userData = { segs, head, pearl, jaw };
  grp.visible = false;
  return grp;
}

// samba float: colourful truck with feathers
export function buildSambaFloat() {
  const parts = [];
  parts.push([box(0.7, 0.16, 0.42, 0, 0.04, 0), 0x009c3b]);
  parts.push([box(0.72, 0.05, 0.44, 0, 0.2, 0), 0xffdf00]);
  parts.push([cyl(0.12, 0.15, 0.18, 10, -0.08, 0.25, 0), 0x3a86ff]);
  parts.push([new THREE.SphereGeometry(0.11, 10, 6).translate(-0.08, 0.5, 0), 0xffdf00, 0x553300]);
  const feather = [0xff5d8f, 0xffdf00, 0x00c2ff, 0x7cff3a, 0xff8c1a];
  for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; parts.push([new THREE.ConeGeometry(0.03, 0.34, 4).translate(Math.cos(a) * 0.22 - 0.08, 0.5, Math.sin(a) * 0.18), feather[k % 5]]); }
  for (const z of [-0.2, 0.2]) for (const x of [-0.24, 0.24]) parts.push([cyl(0.05, 0.05, 0.04, 8, 0, 0, 0).rotateX(Math.PI / 2).translate(x, 0.05, z), 0x222222]);
  const m = new THREE.Mesh(mergeColored(parts), vcMaterial()); m.castShadow = true;
  const g = new THREE.Group(); g.add(m); g.visible = false; return g;
}

// ---------------------------------------------------------------- parade along a road curve
// leader: Object3D (dragon or float). followers: crowd puppet indices.
export class Parade {
  constructor(fxRoot, crowd, path, kind, cultureId, festive, duration) {
    this.crowd = crowd; this.kind = kind; this.t = 0; this.duration = duration; this.done = false;
    const pts = path.map(([x, y]) => new THREE.Vector3(x + 0.5, 0, y + 0.5));
    this.curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.3);
    this.len = this.curve.getLength();
    this.speed = kind === 'dragon' ? 0.55 : 0.4;
    this.tmp = new THREE.Vector3(); this.tmp2 = new THREE.Vector3();
    if (kind === 'dragon') {
      this.obj = buildDragon(16); fxRoot.add(this.obj); this.obj.visible = true;
      this.spacing = 0.2;
      this.puppets = crowd.reservePuppets(cultureId, 9, [0xd1141c, 0xffc61a, 0x111111]);
      this.dancers = crowd.reservePuppets(cultureId, 10, [0xd1141c, 0xffc61a]);
    } else {
      this.obj = buildSambaFloat(); fxRoot.add(this.obj); this.obj.visible = true;
      this.spacing = 0.25;
      this.puppets = [];
      this.dancers = crowd.reservePuppets(cultureId, 22, festive);
    }
  }
  sample(s, out) { // arc-length position, clamped
    const u = Math.min(1, Math.max(0, s / this.len));
    return this.curve.getPointAt(u, out);
  }
  update(dt, t, paused) {
    if (this.done) return;
    if (!paused) this.t += dt;
    const head = Math.min(this.len, this.t * this.speed);
    const P = this.tmp, Q = this.tmp2;
    const y0 = LAND_H + 0.03;
    if (this.kind === 'dragon') {
      const { segs, head: H, pearl, jaw } = this.obj.userData;
      this.sample(head, P); this.sample(head + 0.15, Q);
      const yaw = Math.atan2(Q.x - P.x, Q.z - P.z);
      H.position.set(P.x, y0 + 0.3 + Math.sin(t * 4) * 0.05, P.z); H.rotation.set(0, yaw - Math.PI / 2, Math.sin(t * 3) * 0.15);
      jaw.position.y = -0.11 - Math.max(0, Math.sin(t * 5)) * 0.04;
      this.sample(head + 0.45, Q); pearl.position.set(Q.x, y0 + 0.35 + Math.sin(t * 6) * 0.08, Q.z);
      for (let k = 0; k < segs.length; k++) {
        const s = head - (k + 1) * this.spacing;
        this.sample(s, P); this.sample(s + 0.05, Q);
        const sy = Math.atan2(Q.x - P.x, Q.z - P.z);
        const wave = Math.sin(t * 4 - k * 0.65);
        segs[k].position.set(P.x + Math.cos(sy) * wave * 0.05, y0 + 0.27 + wave * 0.09, P.z - Math.sin(sy) * wave * 0.05);
        segs[k].rotation.set(0, sy - Math.PI / 2, 0);
      }
      // pole bearers under head and every 2nd segment
      for (let k = 0; k < this.puppets.length; k++) {
        const s = head - k * this.spacing * 2;
        this.sample(s, P); this.sample(s + 0.05, Q);
        this.crowd.setPuppet(this.puppets[k], P.x, y0, P.z, Math.atan2(Q.x - P.x, Q.z - P.z), paused ? 0 : 1);
      }
      // dancers trailing behind with drums
      const tail = head - (segs.length + 2) * this.spacing;
      for (let k = 0; k < this.dancers.length; k++) {
        const s = tail - Math.floor(k / 2) * 0.22; this.sample(s, P); this.sample(s + 0.05, Q);
        const yaw2 = Math.atan2(Q.x - P.x, Q.z - P.z); const side = (k % 2 ? 1 : -1) * 0.2;
        this.crowd.setPuppet(this.dancers[k], P.x + Math.cos(yaw2) * side, y0, P.z - Math.sin(yaw2) * side, yaw2, paused ? 0 : 2);
      }
    } else {
      this.sample(head, P); this.sample(head + 0.1, Q);
      const yaw = Math.atan2(Q.x - P.x, Q.z - P.z);
      this.obj.position.set(P.x, LAND_H + 0.02, P.z); this.obj.rotation.y = yaw - Math.PI / 2;
      for (let k = 0; k < this.dancers.length; k++) {
        const row = Math.floor(k / 3), col = (k % 3) - 1;
        const s = head - 0.55 - row * 0.2; this.sample(s, P); this.sample(s + 0.05, Q);
        const yaw2 = Math.atan2(Q.x - P.x, Q.z - P.z);
        this.crowd.setPuppet(this.dancers[k], P.x + Math.cos(yaw2) * col * 0.16, y0, P.z - Math.sin(yaw2) * col * 0.16, yaw2, paused ? 0 : 2);
      }
    }
    if (this.t > this.duration || head >= this.len - 0.01) this.finish();
  }
  headPos(out) { return this.sample(Math.min(this.len, this.t * this.speed), out); }
  finish() {
    if (this.done) return; this.done = true;
    this.crowd.releasePuppets(this.puppets); this.crowd.releasePuppets(this.dancers);
    if (this.obj.parent) this.obj.parent.remove(this.obj);
    this.obj.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }
}
