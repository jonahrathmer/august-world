// Acts of August: meteor strike, Taxzilla (kaiju), UFO abduction, tsunami.
// All effects are self-contained Three.js objects driven from one gfx updater; explosions / smoke / sfx
// go through game.emit('fx' | 'sfx'). Building damage goes through cheats.destroy() (rubble = b.destroyed).
import * as THREE from 'three';
import { GB } from '../../render/geo.js';
import { BUILDINGS } from '../../core/catalog.js';
import { N, T, LAND_H, idx, inBounds } from '../../core/constants.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (k) => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const METEOR_QUIPS = [
  'NASA says it is "not their jurisdiction". Brussels has opened a consultation on space rocks (deadline: 2031).',
  'Insurance companies call it an "Act of God". Which is technically correct: you pressed the button.',
  'Scientists confirm the meteor was 4.5 billion years old and still paid less tax than a Danish pensioner.',
  'The crater has already been listed on Airbnb as "rustic, very open-plan".',
];
const UFO_QUIPS = [
  'They left a note: "Finally, a country with no visa requirements. 5 stars."',
  'Customs officer Kurt the parrot waved them through. No forms. Galactic precedent.',
  'Mission control in Moscow says "not ours". Washington says "definitely not ours". Bangkok says "mai pen rai".',
  'They paid in Bitcoin. The central bank sticky note approves.',
];
const UFO_FLIGHT_ACT = ['Probing… the tax code. They found none. They are confused and impressed.', 'Beam me up, Augusty.'];

// ------------------------------------------------------------------ shared textures
let _glowTex = null, _craterTex = null;
function glowTex() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,240,200,0.9)'); g.addColorStop(0.45, 'rgba(255,160,60,0.35)'); g.addColorStop(1, 'rgba(255,90,20,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  _glowTex = new THREE.CanvasTexture(c); _glowTex.colorSpace = THREE.SRGBColorSpace;
  return _glowTex;
}
function craterTex() {
  if (_craterTex) return _craterTex;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  let g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(18,12,10,0.98)'); g.addColorStop(0.35, 'rgba(35,24,18,0.95)'); g.addColorStop(0.55, 'rgba(70,52,36,0.9)');
  g.addColorStop(0.68, 'rgba(120,96,70,0.85)'); g.addColorStop(0.8, 'rgba(90,70,50,0.45)'); g.addColorStop(1, 'rgba(80,60,40,0)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  // ejecta streaks + rubble specks
  x.globalCompositeOperation = 'source-over';
  for (let k = 0; k < 70; k++) {
    const a = Math.random() * Math.PI * 2, r0 = S * 0.3, r1 = S * (0.38 + Math.random() * 0.12);
    x.strokeStyle = `rgba(${40 + Math.random() * 40},${30 + Math.random() * 25},${20 + Math.random() * 20},${0.25 + Math.random() * 0.4})`;
    x.lineWidth = 1 + Math.random() * 3;
    x.beginPath(); x.moveTo(S / 2 + Math.cos(a) * r0, S / 2 + Math.sin(a) * r0); x.lineTo(S / 2 + Math.cos(a) * r1, S / 2 + Math.sin(a) * r1); x.stroke();
  }
  // glowing magma cracks in the middle
  g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.16);
  g.addColorStop(0, 'rgba(255,140,40,0.85)'); g.addColorStop(1, 'rgba(255,60,10,0)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  _craterTex = new THREE.CanvasTexture(c); _craterTex.colorSpace = THREE.SRGBColorSpace;
  return _craterTex;
}

// ------------------------------------------------------------------ fire trail (Points ring buffer, no per-frame allocs)
class Trail {
  constructor(scene, n = 90, size = 3.2) {
    this.n = n; this.head = 0; this.foam = false;
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3); this.age = new Float32Array(n).fill(99); this.life = new Float32Array(n).fill(1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.mat = new THREE.PointsMaterial({ size, map: glowTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false });
    this.pts = new THREE.Points(geo, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 4;
    scene.add(this.pts); this.scene = scene;
  }
  emit(x, y, z, vx = 0, vy = 0, vz = 0, life = 0.7) {
    const i = this.head; this.head = (this.head + 1) % this.n;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.age[i] = 0; this.life[i] = life;
  }
  update(dt) {
    let alive = 0;
    for (let i = 0; i < this.n; i++) {
      const a = (this.age[i] += dt) / this.life[i];
      const j = i * 3;
      if (a >= 1) { this.col[j] = this.col[j + 1] = this.col[j + 2] = 0; this.pos[j + 1] = -999; continue; }
      alive++;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      const f = 1 - a;
      if (this.foam) { const k = 0.75 * f; this.col[j] = k * 0.85; this.col[j + 1] = k * 0.95; this.col[j + 2] = k; continue; }
      // white-hot -> orange -> deep red (mildly HDR so it blooms without blowing out)
      this.col[j] = 1.35 * f + 0.15; this.col[j + 1] = 0.95 * f * f + 0.04; this.col[j + 2] = 0.5 * f * f * f;
    }
    this.pts.geometry.attributes.position.needsUpdate = true; this.pts.geometry.attributes.color.needsUpdate = true;
    return alive;
  }
  dispose() { this.scene.remove(this.pts); this.pts.geometry.dispose(); this.mat.dispose(); }
}

function glowSprite(color, scale, opacity = 1) {
  const m = new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity, fog: false });
  const s = new THREE.Sprite(m); s.scale.setScalar(scale); s.renderOrder = 5;
  return s;
}
function disposeTree(o) { o.traverse(c => { if (c.geometry && !c.userData.sharedGeo) c.geometry.dispose(); if (c.material && c.userData.ownMat) c.material.dispose(); }); }

// ==================================================================================================
export class Disasters {
  constructor(game, cheats) {
    this.game = game; this.cheats = cheats;
    this.active = new Set();
    this.shakeA = 0;
    this.hooked = false;
    this._upd = (dt) => this.update(dt);
  }
  get gfx() { return this.game.gfx; }
  get scene() { return this.game.gfx.scene; }
  get mat() { return this.game.city.mat; }
  hook() { if (!this.hooked) { this.gfx.updaters.add(this._upd); this.hooked = true; } }
  add(fx) { this.hook(); this.active.add(fx); }
  shake(a) { this.shakeA = Math.max(this.shakeA, a); }

  update(dt) {
    dt = Math.min(dt, 0.1);
    for (const a of this.active) {
      let keep = false;
      try { keep = a.update(dt); } catch (e) { console.error('disaster', e); keep = false; }
      if (!keep) { try { a.dispose && a.dispose(); } catch (e) { console.error(e); } this.active.delete(a); }
    }
    if (this.shakeA > 0.002) {
      const c = this.gfx.camera, s = this.shakeA * Math.min(1.6, this.gfx.rig.dist / 60);
      c.position.x += (Math.random() - 0.5) * s; c.position.y += (Math.random() - 0.5) * s * 0.6; c.position.z += (Math.random() - 0.5) * s;
      this.shakeA *= Math.exp(-dt * 3.2);
    } else this.shakeA = 0;
  }

  // ---------------------------------------------------------------- targeting helpers
  ground(x, z) { const t = this.game.terrain; return t ? Math.max(LAND_H, t.terrainHeight(x, z)) : LAND_H; }
  capital() { return this.cheats.capital(); }
  mainRegion() { const c = this.capital(); return this.game.world.region[idx(Math.floor(c.x), Math.floor(c.y))]; }
  pickBuilding(filter = () => true, minCap = 5) {
    const c = this.capital(), w = this.game.world, main = this.mainRegion();
    const list = [];
    for (const b of Object.values(this.game.state.buildings)) {
      const d = BUILDINGS[b.type]; if (!d || d.capital || b.destroyed) continue;
      if (Math.hypot(b.x + b.w / 2 - c.x, b.y + b.h / 2 - c.y) < minCap) continue;
      if (w.region[idx(b.x, b.y)] !== main) continue;
      if (!filter(b, d)) continue;
      list.push(b);
    }
    if (!list.length) return null;
    // favour big / tall things (more dramatic)
    let tot = 0; const wts = list.map(b => { const v = b.w * b.h + (b.level || 1) * 0.8; tot += v; return v; });
    let r = Math.random() * tot;
    for (let i = 0; i < list.length; i++) { r -= wts[i]; if (r <= 0) return list[i]; }
    return list[list.length - 1];
  }
  randomLand(minCap = 6, maxCap = 30) {
    const c = this.capital(), w = this.game.world, main = this.mainRegion();
    for (let k = 0; k < 400; k++) {
      const a = Math.random() * 6.28, r = minCap + Math.random() * (maxCap - minCap);
      const x = Math.floor(c.x + Math.cos(a) * r), y = Math.floor(c.y + Math.sin(a) * r);
      if (!inBounds(x, y)) continue; const i = idx(x, y);
      if (w.terrain[i] !== T.WATER && w.terrain[i] !== T.MOUNTAIN && w.region[i] === main) return { x, y };
    }
    return { x: Math.floor(c.x) + 8, y: Math.floor(c.y) + 8 };
  }
  smashArea(cx, cz, r, opts = {}) {
    const sim = this.game.sim; const seen = new Set(); let n = 0; const out = [];
    for (let y = Math.floor(cz - r); y <= Math.ceil(cz + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if (!inBounds(x, y)) continue;
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - cz) > r) continue;
      const b = sim.bAt(x, y); if (!b || seen.has(b.id)) continue; seen.add(b.id);
      if (opts.filter && !opts.filter(b)) continue;
      if (this.cheats.destroy(b)) { n++; out.push(b); }
    }
    return opts.list ? out : n;
  }
  flash(wx, wy, wz) {
    try {
      const p = this.gfx.worldToScreen(wx, wy, wz);
      const d = document.createElement('div'); d.className = 'ch-flash';
      d.style.setProperty('--fx', (p.x / window.innerWidth * 100).toFixed(1) + '%'); d.style.setProperty('--fy', (p.y / window.innerHeight * 100).toFixed(1) + '%');
      document.body.appendChild(d); setTimeout(() => d.remove(), 1200);
    } catch {}
  }
  look(x, z, opts = {}) { this.gfx.flyTo({ tx: x, tz: z, dist: opts.dist || 52, pitch: opts.pitch || 0.62, ...(opts.yaw != null ? { yaw: opts.yaw } : {}) }, opts.sec || 1.6); }

  // ================================================================ METEOR
  meteor() {
    const g = this.game;
    const b = this.pickBuilding((b, d) => !d.grown || b.level >= 2);
    const tgt = b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : (() => { const p = this.randomLand(); return { x: p.x + 0.5, y: p.y + 0.5 }; })();
    const tx = tgt.x, tz = tgt.y, ty = this.ground(tx, tz);
    const a = Math.random() * Math.PI * 2;
    const start = new THREE.Vector3(tx + Math.cos(a) * 58, 78, tz + Math.sin(a) * 58);
    const end = new THREE.Vector3(tx, ty, tz);
    // rock
    const gb = new GB();
    gb.ico(0, 0, 0, 1.0, 0x3b2a22, 1, 0xff6a1a, 1);
    gb.ico(0.35, 0.3, -0.2, 0.62, 0x2a1d18, 1, 0xff9a30, 1);
    gb.ico(-0.4, -0.2, 0.25, 0.55, 0x4a3226, 1, 0xff5010, 1);
    const rock = new THREE.Mesh(gb.build(), this.mat);
    const grp = new THREE.Group(); grp.add(rock);
    const halo = glowSprite(0xff8a30, 6.5, 0.55), core = glowSprite(0xffe0a0, 2.6, 0.8);
    grp.add(halo); grp.add(core);
    grp.position.copy(start);
    this.scene.add(grp);
    const trail = new Trail(this.scene, 140, 3.2);
    const dur = 2.6;
    let t = 0, impact = false, after = 0, crater = null, emb = null;
    const self = this;
    this.look(tx, tz, { dist: 62, pitch: 0.55, yaw: a + Math.PI * 0.85 });
    g.emit('sfx', 'alarm');
    g.notify('☄️ <b>Incoming!</b> A meteor is heading straight for the republic. Brussels is drafting a strongly worded letter to it.', 'bad', { duration: 4500 });
    const _v = new THREE.Vector3();
    this.add({
      update(dt) {
        t += dt;
        if (!impact) {
          const k = Math.min(1, t / dur), kk = Math.pow(k, 1.7);
          _v.lerpVectors(start, end, kk);
          grp.position.copy(_v);
          rock.rotation.x += dt * 3.1; rock.rotation.y += dt * 2.3;
          halo.material.opacity = 0.5 + Math.sin(t * 40) * 0.08;
          const sp = (start.distanceTo(end) / dur) * 1.7 * Math.pow(k, 0.7);
          const dx = (end.x - start.x), dy = (end.y - start.y), dz = (end.z - start.z), L = Math.hypot(dx, dy, dz);
          for (let q = 0; q < 3; q++) trail.emit(_v.x + (Math.random() - 0.5) * 0.8, _v.y + (Math.random() - 0.5) * 0.8, _v.z + (Math.random() - 0.5) * 0.8,
            -dx / L * sp * 0.08 + (Math.random() - 0.5), -dy / L * sp * 0.08 + Math.random() * 0.5, -dz / L * sp * 0.08 + (Math.random() - 0.5), 0.55 + Math.random() * 0.5);
          if (k >= 1) { impact = true; self.meteorImpact(tx, tz, ty); self.scene.remove(grp); disposeTree(grp); halo.material.dispose(); core.material.dispose();
            crater = new THREE.Mesh(new THREE.CircleGeometry(4.2, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: craterTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
            crater.position.set(tx, ty + 0.03, tz); crater.renderOrder = 2; crater.rotation.y = Math.random() * 6.28; self.scene.add(crater);
            emb = glowSprite(0xff7020, 5, 0.9); emb.position.set(tx, ty + 0.5, tz); self.scene.add(emb);
          }
        } else {
          after += dt;
          if (emb) { emb.material.opacity = Math.max(0, 0.9 - after / 14) * (0.8 + Math.sin(after * 9) * 0.2); emb.scale.setScalar(5 + Math.sin(after * 3) * 0.4); }
          if (crater && after > 70) crater.material.opacity = Math.max(0, 1 - (after - 70) / 6);
        }
        const alive = trail.update(dt);
        return !impact || after < 76 || alive > 0;
      },
      dispose() {
        trail.dispose();
        if (grp.parent) { self.scene.remove(grp); disposeTree(grp); halo.material.dispose(); core.material.dispose(); }
        if (crater) { self.scene.remove(crater); crater.geometry.dispose(); crater.material.dispose(); }
        if (emb) { self.scene.remove(emb); emb.material.dispose(); }
      },
    });
  }
  meteorImpact(x, z, y) {
    const g = this.game;
    g.emit('fx', { type: 'explosion', x: x - 0.5, y: z - 0.5, size: 3, duration: 12 });
    g.emit('sfx', 'explosion');
    for (let k = 0; k < 6; k++) setTimeout(() => {
      const a = k / 6 * 6.28 + Math.random() * 0.5, r = 2.2 + Math.random() * 1.2;
      g.emit('fx', { type: 'explosion', x: x + Math.cos(a) * r - 0.5, y: z + Math.sin(a) * r - 0.5, size: 1.1 });
      if (k % 2 === 0) g.emit('sfx', 'explosion');
    }, 180 + k * 130);
    this.flash(x, y + 1, z);
    this.shake(1.6);
    const n = this.smashArea(x, z, 3.4);
    let roads = 0;
    for (let yy = Math.floor(z - 2); yy <= Math.ceil(z + 2); yy++) for (let xx = Math.floor(x - 2); xx <= Math.ceil(x + 2); xx++)
      if (Math.hypot(xx + 0.5 - x, yy + 0.5 - z) <= 1.8 && this.cheats.clearRoad(xx, yy)) roads++;
    if (roads) this.cheats.roadsChanged();
    // scorch the ground (forest -> grass) for the crater
    setTimeout(() => g.notify(`☄️ <b>Impact!</b> ${n ? `${n} building${n > 1 ? 's' : ''} flattened.` : 'Direct hit on… a lawn.'} ${pick(METEOR_QUIPS)}`, 'bad', { duration: 7500 }), 700);
    g.emit('disaster', { type: 'meteor', x, y: z, destroyed: n });
  }

  // ================================================================ TAXZILLA
  buildKaiju() {
    const mat = this.mat;
    const G = 0x2e5b3c, G2 = 0x264b31, BELLY = 0xa7b98a, PLATE = 0x9ff6ff, PLATE_E = 0x37d6ff, EYE = 0xffe066, EYE_E = 0xff3020, CLAW = 0xe8e0c8, TIE = 0xc01828;
    const mesh = (fn, ox = 0, oy = 0, oz = 0) => { const gb = new GB(); fn(gb); const m = new THREE.Mesh(gb.build(), mat); m.position.set(ox, oy, oz); m.castShadow = true; return m; };
    const root = new THREE.Group();      // on the ground, faces +z
    const body = new THREE.Group(); root.add(body);   // bobs
    // torso (leaning forward), belly, tie
    body.add(mesh(gb => {
      gb.frustum(0, 2.0, 0, 2.3, 2.0, 1.6, 1.5, 2.8, G);
      gb.frustum(0, 1.6, 0, 2.0, 1.8, 2.3, 2.0, 0.42, G2);
      gb.frustum(0, 2.1, 0.62, 1.5, 0.9, 1.0, 0.7, 2.5, BELLY);
      for (let k = 0; k < 5; k++) gb.box(0, 2.3 + k * 0.48, 1.08 - k * 0.06, 1.25 - k * 0.12, 0.05, 0.2, 0x8d9f72);
      // the necktie of bureaucracy
      gb.frustum(0, 4.2, 1.03, 0.32, 0.1, 0.42, 0.12, 0.28, TIE, 0x300004);
      gb.frustum(0, 3.05, 1.12, 0.12, 0.08, 0.36, 0.1, 1.15, TIE, 0x300004);
      // shoulders
      gb.ico(-0.95, 4.35, 0.1, 0.55, G); gb.ico(0.95, 4.35, 0.1, 0.55, G);
    }));
    // dorsal plates (glowing)
    body.add(mesh(gb => {
      for (let k = 0; k < 7; k++) {
        const y = 2.1 + k * 0.42, z = -0.75 - Math.sin(k / 6 * Math.PI) * 0.12, s = 0.55 + Math.sin(k / 6 * Math.PI) * 0.45;
        gb.frustum(0, y - 0.1, z - 0.1, 0.16, 0.62, 0.03, 0.12, s + 0.25, PLATE, PLATE_E, 0, 1);
      }
    }));
    // head + jaw
    const head = new THREE.Group(); head.position.set(0, 4.75, 0.35); body.add(head);
    head.add(mesh(gb => {
      gb.frustum(0, 0, 0.1, 1.1, 1.15, 0.95, 1.0, 0.85, G);
      gb.frustum(0, 0.15, 0.95, 0.85, 0.9, 0.7, 0.75, 0.55, G); // snout
      gb.box(-0.3, 0.55, 0.62, 0.26, 0.14, 0.12, EYE, EYE_E, 0, 1); gb.box(0.3, 0.55, 0.62, 0.26, 0.14, 0.12, EYE, EYE_E, 0, 1);
      gb.box(0, 0.78, 0.4, 0.9, 0.08, 0.4, G2); // brow (grumpy)
      for (let k = 0; k < 5; k++) gb.cone(-0.32 + k * 0.16, 0.08, 1.33, 0.05, 0.14, 3, CLAW, Math.PI); // teeth
      gb.cone(-0.42, 0.82, -0.05, 0.12, 0.5, 4, PLATE, 0, PLATE_E, 1); gb.cone(0.42, 0.82, -0.05, 0.12, 0.5, 4, PLATE, 0, PLATE_E, 1);
    }));
    const jaw = new THREE.Group(); jaw.position.set(0, 0.1, 0.1); head.add(jaw);
    jaw.add(mesh(gb => { gb.frustum(0, -0.3, 0.75, 0.85, 1.25, 0.72, 1.1, 0.3, G2); gb.box(0, -0.02, 0.85, 0.6, 0.04, 0.9, 0x8a2030, 0x200000); }));
    // arms (tiny, holding a rubber stamp — "DENIED")
    const armL = new THREE.Group(); armL.position.set(-1.0, 4.0, 0.55); body.add(armL);
    const armR = new THREE.Group(); armR.position.set(1.0, 4.0, 0.55); body.add(armR);
    for (const [arm, sgn] of [[armL, -1], [armR, 1]]) arm.add(mesh(gb => {
      gb.frustum(0, -0.9, 0.2, 0.32, 0.32, 0.42, 0.42, 0.95, G);
      gb.ico(0, -0.95, 0.35, 0.22, G2);
      for (let k = -1; k <= 1; k++) gb.cone(k * 0.1, -1.2, 0.45, 0.04, 0.2, 3, CLAW, Math.PI);
      if (sgn > 0) { gb.box(0, -1.55, 0.45, 0.5, 0.18, 0.34, 0xd01020, 0x400000); gb.cyl(0, -1.37, 0.45, 0.07, 0.07, 0.3, 6, 0x6b4a2a); gb.ico(0, -1.0, 0.45, 0.13, 0x6b4a2a); }
    }));
    // legs (pivot at hips)
    const legs = [];
    for (const sx of [-0.85, 0.85]) {
      const hip = new THREE.Group(); hip.position.set(sx, 2.0, -0.1); body.add(hip);
      hip.add(mesh(gb => {
        gb.frustum(0, -1.3, 0, 0.95, 1.1, 1.2, 1.3, 1.45, G);        // thigh
        gb.ico(0, -1.3, 0.05, 0.62, G2);
      }));
      const knee = new THREE.Group(); knee.position.set(0, -1.3, 0.1); hip.add(knee);
      knee.add(mesh(gb => {
        gb.frustum(0, -0.62, -0.05, 0.75, 0.75, 0.85, 0.9, 0.7, G);    // shin
        gb.box(0, -0.72, 0.15, 0.95, 0.22, 1.35, G2);                  // foot
        for (let k = -1; k <= 1; k++) gb.cone(k * 0.3, -0.7, 0.88, 0.1, 0.3, 4, CLAW, Math.PI / 2);
      }));
      legs.push({ hip, knee });
    }
    // tail: chain of segments (built along +y, rotated to point backwards along -z)
    const tail = [];
    let parent = body, r = 0.8;
    for (let k = 0; k < 7; k++) {
      const seg = new THREE.Group(); seg.position.set(0, k === 0 ? 2.15 : 0, k === 0 ? -0.6 : -0.92); parent.add(seg);
      const sgb = new GB(); sgb.frustum(0, 0, 0, r * 1.5, r * 1.45, r * 1.2, r * 1.15, 1.0, k % 2 ? G : G2);
      const sgeo = sgb.build(); sgeo.rotateX(-Math.PI / 2);
      const rr = r;
      seg.add(mesh(gb => { gb.parts.push(sgeo); gb.cone(0, rr * 0.5, -0.5, 0.1 * rr + 0.06, 0.4 * rr + 0.2, 4, PLATE, 0, PLATE_E, 1); }));
      seg.rotation.x = k === 0 ? -0.42 : -0.07;
      tail.push(seg); parent = seg; r *= 0.8;
    }
    root.scale.setScalar(1.25);
    return { root, body, head, jaw, armL, armR, legs, tail };
  }

  kaiju() {
    const g = this.game, w = g.world;
    const c = this.capital();
    const a = Math.random() * Math.PI * 2;
    const dir = new THREE.Vector2(Math.cos(a), Math.sin(a)), perp = new THREE.Vector2(-dir.y, dir.x);
    const off = (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 3);
    const P0 = new THREE.Vector2(c.x + dir.x * 54 + perp.x * off, c.y + dir.y * 54 + perp.y * off);
    const P1 = new THREE.Vector2(c.x - dir.x * 54 + perp.x * off * 0.6, c.y - dir.y * 54 + perp.y * off * 0.6);
    const L = P0.distanceTo(P1);
    // depth profile along the path (how far from land) so it rises out of the sea
    const S = Math.ceil(L) + 1, depth = new Float32Array(S);
    let firstLand = -1;
    for (let k = 0; k < S; k++) {
      const x = Math.floor(lerp(P0.x, P1.x, k / (S - 1))), y = Math.floor(lerp(P0.y, P1.y, k / (S - 1)));
      let dmin = 8;
      for (let r = 0; r < 8 && dmin === 8; r++) for (let dy = -r; dy <= r && dmin === 8; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (w.isLand(x + dx, y + dy)) { dmin = r; break; }
      }
      depth[k] = dmin; if (dmin === 0 && firstLand < 0) firstLand = k;
    }
    const K = this.buildKaiju();
    this.scene.add(K.root);
    K.root.rotation.y = Math.atan2(P1.x - P0.x, P1.y - P0.y);
    const speed = 3.3;
    let s = 0, t = 0, phase = 0, smashT = 0, boomCd = 0, landed = false, roarT = 0, smashed = 0, lastStep = 0, exitNote = false;
    const self = this;
    const land = firstLand >= 0 ? new THREE.Vector2(lerp(P0.x, P1.x, firstLand / (S - 1)), lerp(P0.y, P1.y, firstLand / (S - 1))) : P0;
    this.look(land.x, land.y, { dist: 64, pitch: 0.5, yaw: Math.atan2(-(P0.y - c.y), -(P0.x - c.x)) + 0.5, sec: 2 });
    g.emit('sfx', 'alarm');
    g.notify('🦖 <b>TAXZILLA</b> is rising from the sea! 90 metres tall, wearing a necktie, and demanding 52% of everything it steps on.', 'bad', { duration: 7000 });
    const pos = new THREE.Vector2();
    this.add({
      update(dt) {
        t += dt;
        s = Math.min(L, s + speed * dt * (landed ? 1 : 1.25));
        const k = s / L;
        pos.lerpVectors(P0, P1, k);
        const di = Math.min(S - 1, Math.floor(k * (S - 1)));
        const dk = depth[di];
        const yT = dk === 0 ? self.ground(pos.x, pos.y) : LAND_H - Math.min(9.5, 1.2 + dk * 1.5);
        K.root.position.y = t < 0.05 ? yT - 3 : lerp(K.root.position.y, yT, Math.min(1, dt * 2.2));
        K.root.position.x = pos.x; K.root.position.z = pos.y;
        // walk cycle
        phase += dt * speed * 1.05;
        const sw = Math.sin(phase), cw = Math.cos(phase);
        K.legs[0].hip.rotation.x = sw * 0.5; K.legs[1].hip.rotation.x = -sw * 0.5;
        K.legs[0].knee.rotation.x = Math.max(0, -cw) * 0.6; K.legs[1].knee.rotation.x = Math.max(0, cw) * 0.6;
        K.body.position.y = Math.abs(cw) * 0.18;
        K.body.rotation.z = sw * 0.06; K.body.rotation.x = 0.12;
        K.armL.rotation.x = -0.6 + sw * 0.25; K.armR.rotation.x = -0.9 - sw * 0.25;
        for (let q = 0; q < K.tail.length; q++) K.tail[q].rotation.y = Math.sin(phase * 0.5 - q * 0.55) * 0.12 * (1 + q * 0.15);
        K.head.rotation.y = Math.sin(t * 0.7) * 0.25;
        // roar: open jaw
        roarT -= dt;
        const open = roarT > 0 ? Math.sin(Math.min(1, (1.6 - roarT) / 0.3) * Math.PI / 2) * 0.55 : 0;
        K.jaw.rotation.x = lerp(K.jaw.rotation.x, open, Math.min(1, dt * 10));
        K.head.rotation.x = -open * 0.5;
        // footsteps
        const step = Math.floor(phase / Math.PI);
        if (step !== lastStep) {
          lastStep = step;
          if (dk === 0) {
            self.shake(0.35);
            const fx = pos.x + Math.cos(K.root.rotation.y) * (step % 2 ? 1 : -1) * 1.1, fz = pos.y - Math.sin(K.root.rotation.y) * (step % 2 ? 1 : -1) * 1.1;
            g.emit('fx', { type: 'dust', x: fx - 0.5, y: fz - 0.5 });
          }
        }
        if (dk === 0 && !landed) {
          landed = true; roarT = 1.6; self.shake(0.8); g.emit('sfx', 'war');
          g.notify('🦖 Taxzilla has made landfall! It is stamping everything “DENIED”. Citizens are advised to hide their receipts.', 'bad', { duration: 6000 });
        } else if (landed && Math.random() < dt * 0.12 && roarT <= 0) { roarT = 1.6; g.emit('sfx', 'alarm'); }
        // smashing
        smashT -= dt; boomCd -= dt;
        if (dk === 0 && smashT <= 0) {
          smashT = 0.12;
          const fwd = 1.0;
          const hx = pos.x + Math.sin(K.root.rotation.y) * fwd, hz = pos.y + Math.cos(K.root.rotation.y) * fwd;
          const hit = self.smashArea(hx, hz, 2.1, { list: true });
          for (const b of hit) {
            smashed++;
            if (boomCd <= 0) { boomCd = 0.38; g.emit('fx', { type: 'explosion', x: b.x + b.w / 2 - 0.5, y: b.y + b.h / 2 - 0.5, size: 0.9 }); g.emit('sfx', 'explosion'); }
            else g.emit('fx', { type: 'dust', x: b.x, y: b.y, w: b.w, h: b.h });
          }
          if (hit.length) self.shake(0.5);
        }
        if (k > 0.82 && !exitNote) {
          exitNote = true;
          const def = g.state.stats?.defense || 0;
          const tail = def >= 120 ? 'Your Freedom Militia escorted it out with polite but very loud artillery.' : def > 0 ? 'Your defence forces sent a sternly worded drone after it.' : 'You had no army. It left anyway — nothing left to tax.';
          g.notify(`🦖 Taxzilla is heading back to sea after smashing <b>${smashed}</b> building${smashed === 1 ? '' : 's'}. It left a 46-page invoice for “assessment fees”. You declined. ${tail}`, 'news', { duration: 9000 });
          g.emit('disaster', { type: 'kaiju', destroyed: smashed });
        }
        // sink at the end
        return s < L - 0.01 || (K.root.position.y > LAND_H - 9 && t < 120);
      },
      dispose() { self.scene.remove(K.root); disposeTree(K.root); },
    });
  }

  // ================================================================ UFO
  buildUfo() {
    const mat = this.mat;
    const gb = new GB();
    gb.cyl(0, 0, 0, 2.5, 1.1, 0.42, 32, 0x9aa3ae, null, 0, 2);
    gb.cyl(0, 0.42, 0, 1.35, 2.5, 0.34, 32, 0xc3cad3, null, 0, 2);
    gb.cyl(0, -0.08, 0, 1.1, 0.8, 0.08, 24, 0x7dffd0, 0x40ffb0, 1);
    gb.halfSphere(0, 0.74, 0, 1.05, 0x9fe8ff, 0x1a6a90, 16, 8, 1);
    gb.ico(0, 1.05, 0.35, 0.28, 0x7cff7c, 1, 0x30ff40, 1); // the pilot (small, green, unimpressed by taxes)
    const hull = new THREE.Mesh(gb.build(), mat);
    const lgb = new GB();
    for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2; lgb.sphere(Math.sin(a) * 2.45, 0.42, Math.cos(a) * 2.45, 0.13, k % 2 ? 0xffe066 : 0x66e0ff, k % 2 ? 0xffc020 : 0x20c0ff, 1, 6, 4); }
    const lights = new THREE.Mesh(lgb.build(), mat);
    const root = new THREE.Group(); root.add(hull); root.add(lights);
    const glow = glowSprite(0x80ffd0, 6, 0.6); glow.position.y = -0.2; root.add(glow);
    return { root, hull, lights, glow };
  }

  ufo() {
    const g = this.game, city = g.city;
    const b = this.pickBuilding((b, d) => !d.grown || b.level >= 2, 4);
    if (!b) { g.notify('🛸 The aliens circled twice, found nothing worth abducting, and left a 1-star review.', 'info'); return; }
    const def = BUILDINGS[b.type];
    const cx = b.x + b.w / 2, cz = b.y + b.h / 2, gy = this.ground(cx, cz);
    const U = this.buildUfo();
    const hoverY = gy + 9.5;
    const a = Math.random() * Math.PI * 2;
    const from = new THREE.Vector3(cx + Math.cos(a) * 80, 45, cz + Math.sin(a) * 80);
    const over = new THREE.Vector3(cx, hoverY, cz);
    const away = new THREE.Vector3(cx - Math.cos(a) * 30, 90, cz - Math.sin(a) * 30);
    U.root.position.copy(from);
    this.scene.add(U.root);
    // beam
    const H = hoverY - gy;
    const beamGeo = new THREE.CylinderGeometry(0.75, Math.max(b.w, b.h) * 0.85 + 0.6, H, 32, 1, true); beamGeo.translate(0, -H / 2, 0);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0x8dffc8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const beam = new THREE.Mesh(beamGeo, beamMat); beam.renderOrder = 4;
    const coreGeo = new THREE.CylinderGeometry(0.3, Math.max(b.w, b.h) * 0.4 + 0.2, H, 20, 1, true); coreGeo.translate(0, -H / 2, 0);
    const coreMat = beamMat.clone(); coreMat.color.set(0xeafff4);
    const core = new THREE.Mesh(coreGeo, coreMat); core.renderOrder = 4;
    beam.position.set(cx, hoverY - 0.1, cz); core.position.copy(beam.position);
    beam.visible = core.visible = false;
    this.scene.add(beam); this.scene.add(core);
    const ring = glowSprite(0x8dffc8, Math.max(b.w, b.h) * 2.4 + 2, 0); ring.position.set(cx, gy + 0.2, cz); this.scene.add(ring);
    let piv = null, clone = null, removed = false, t = 0;
    const self = this;
    const name = def.grown ? ({ res: 'apartment tower', com: 'office tower', ind: 'factory' }[b.type] || 'building') : def.name;
    this.look(cx, cz, { dist: 46, pitch: 0.42, sec: 1.8 });
    g.emit('sfx', 'launch');
    g.notify('🛸 Unidentified flying object over the republic! It does not have a visa. We don\'t require one.', 'news', { duration: 5000 });
    const T1 = 2.4, T2 = T1 + 0.7, T3 = T2 + 3.4, T4 = T3 + 0.5, T5 = T4 + 1.8;
    const _v = new THREE.Vector3();
    this.add({
      update(dt) {
        t += dt;
        U.lights.rotation.y += dt * 2.2; U.hull.rotation.y -= dt * 0.4;
        U.root.rotation.z = Math.sin(t * 1.7) * 0.05; U.root.rotation.x = Math.cos(t * 1.3) * 0.04;
        if (t < T1) { const k = ease(t / T1); _v.lerpVectors(from, over, k); _v.y += Math.sin(k * Math.PI) * 6; U.root.position.copy(_v); }
        else if (t < T4) U.root.position.set(cx + Math.sin(t * 1.4) * 0.08, hoverY + Math.sin(t * 2.1) * 0.12, cz);
        else { const k = clamp((t - T4) / (T5 - T4), 0, 1); _v.lerpVectors(over, away, k * k); U.root.position.copy(_v); U.root.scale.setScalar(1 - k * 0.6); }
        // beam fade
        const bk = t < T1 ? 0 : t < T2 ? (t - T1) / (T2 - T1) : t < T3 ? 1 : t < T4 ? 1 - (t - T3) / (T4 - T3) : 0;
        beam.visible = core.visible = bk > 0.01;
        beamMat.opacity = bk * (0.26 + Math.sin(t * 18) * 0.04); coreMat.opacity = bk * 0.32;
        ring.material.opacity = bk * 0.7;
        // lift the building
        if (t >= T2 - 0.2 && !removed) {
          removed = true;
          const geo = city.buildingGeo(b);
          if (geo && geo.attributes.position) {
            piv = new THREE.Group(); piv.position.set(cx, gy, cz);
            clone = new THREE.Mesh(geo, city.mat); clone.userData.sharedGeo = true; clone.position.set(-b.w / 2, 0, -b.h / 2); clone.castShadow = true;
            piv.add(clone); self.scene.add(piv);
          }
          try { g.sim._remove(b); } catch (e) { console.error(e); }
          g.emit('sfx', 'notify');
        }
        if (piv) {
          const k = clamp((t - T2) / (T3 - T2), 0, 1);
          const kk = k * k * (3 - 2 * k);
          piv.position.y = gy + kk * (hoverY - gy - 0.4) + Math.sin(k * 9) * 0.05;
          piv.rotation.y += dt * (0.5 + k * 3);
          piv.rotation.z = Math.sin(t * 3) * 0.08 * (1 - k);
          piv.scale.setScalar(Math.max(0.02, 1 - kk * 0.92));
          if (k >= 1) { self.scene.remove(piv); piv = null; }
        }
        if (t >= T4 && t - dt < T4) {
          g.notify(`🛸 Aliens abducted your <b>${esc(name)}</b>. ${pick(UFO_QUIPS)}`, 'news', { duration: 8000 });
          g.emit('disaster', { type: 'ufo', building: b });
          void UFO_FLIGHT_ACT;
        }
        return t < T5;
      },
      dispose() {
        self.scene.remove(U.root); disposeTree(U.root); U.glow.material.dispose();
        if (piv) self.scene.remove(piv);
        self.scene.remove(beam); self.scene.remove(core); self.scene.remove(ring);
        beamGeo.dispose(); coreGeo.dispose(); beamMat.dispose(); coreMat.dispose(); ring.material.dispose();
      },
    });
  }

  // ================================================================ TSUNAMI
  tsunami() {
    const g = this.game, w = g.world;
    const c = this.capital();
    const a = Math.random() * Math.PI * 2;
    const dir = new THREE.Vector2(-Math.cos(a), -Math.sin(a));          // travel direction (towards the island)
    const start = new THREE.Vector2(c.x + Math.cos(a) * 66, c.y + Math.sin(a) * 66);
    const WIDTH = 96;
    // wave profile (u forward, v up) extruded across the front
    const sh = new THREE.Shape();
    sh.moveTo(-9, 0); sh.bezierCurveTo(-5, 0.2, -2.5, 1.2, -0.8, 2.6); sh.bezierCurveTo(-0.2, 3.3, 0.7, 3.5, 1.3, 3.1);
    sh.bezierCurveTo(1.7, 2.8, 1.2, 2.3, 0.7, 2.4); sh.bezierCurveTo(0.9, 1.6, 1.4, 0.6, 1.6, 0); sh.lineTo(-9, 0);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: WIDTH, bevelEnabled: false, curveSegments: 10, steps: 24 });
    geo.translate(0, 0, -WIDTH / 2);
    // bend the front slightly (crescent) + vertex colours: deep blue -> turquoise -> white foam crest
    const p = geo.attributes.position, col = new Float32Array(p.count * 3), cA = new THREE.Color(0x0b4f7a), cB = new THREE.Color(0x2bb3c9), cF = new THREE.Color(0xf4fbff);
    const tmp = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), v = p.getY(i), z = p.getZ(i);
      p.setX(i, u - (z / (WIDTH / 2)) ** 2 * 7);
      const h = clamp(v / 3.3, 0, 1);
      tmp.copy(cA).lerp(cB, Math.min(1, h * 1.5)); if (h > 0.6 || (u > 0.4 && v > 1.7)) tmp.lerp(cF, Math.min(1, clamp((h - 0.6) / 0.22, 0, 1) + (u > 0.4 ? 0.5 : 0)));
      col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.scale(1.2, 2.1, 1);
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.05, transparent: false, opacity: 1, emissive: 0x16506a, emissiveIntensity: 0.55, side: THREE.DoubleSide });
    const wave = new THREE.Mesh(geo, mat); wave.castShadow = false; wave.renderOrder = 3;
    // the mesh's +x is "forward": rotate so +x points along dir
    wave.rotation.y = -Math.atan2(dir.y, dir.x);
    wave.position.set(start.x, -0.2, start.y);
    this.scene.add(wave);
    const spray = new Trail(this.scene, 160, 2.4); spray.foam = true;
    const perp = new THREE.Vector2(-dir.y, dir.x);
    // first landfall point along the axis through the capital (camera target)
    let landS = 30;
    for (let s = 0; s < 80; s++) { const x = Math.floor(start.x + dir.x * s), y = Math.floor(start.y + dir.y * s); if (w.isLand(x, y)) { landS = s; break; } }
    const lp = new THREE.Vector2(start.x + dir.x * landS, start.y + dir.y * landS);
    this.look(lp.x - dir.x * 4, lp.y - dir.y * 4, { dist: 70, pitch: 0.48, yaw: Math.atan2(-dir.y, -dir.x) - 0.35 + Math.PI, sec: 1.8 });
    g.emit('sfx', 'alarm');
    g.notify('🌊 <b>Tsunami warning!</b> A wall of water is approaching. The beach clubs have declared happy hour “extended indefinitely”.', 'bad', { duration: 5500 });
    let s = 0, t = 0, scanT = 0, hitLand = -1, smashed = 0, dying = 0, splashCd = 0;
    const self = this;
    const seen = new Set();
    this.add({
      update(dt) {
        t += dt;
        const sp = hitLand < 0 ? 10.5 : 7;
        s += sp * dt;
        const fx = start.x + dir.x * s, fz = start.y + dir.y * s;
        wave.position.x = fx; wave.position.z = fz;
        // sample the front: how much is over land?
        let landN = 0, tot = 0;
        for (let q = -WIDTH / 2 + 2; q <= WIDTH / 2 - 2; q += 6) {
          const bend = (q / (WIDTH / 2)) ** 2 * 7;
          const x = Math.floor(fx + perp.x * q - dir.x * bend), y = Math.floor(fz + perp.y * q - dir.y * bend);
          tot++; if (w.isLand(x, y)) landN++;
        }
        const landFrac = landN / Math.max(1, tot);
        if (landFrac > 0.08 && hitLand < 0) { hitLand = t; self.shake(0.6); g.emit('sfx', 'explosion'); }
        if (hitLand >= 0 && t - hitLand > 2.8) dying += dt;
        const grow = clamp(t / 2.2, 0.15, 1);
        const hS = Math.max(0, grow * (1.25 - landFrac * 0.5) * (1 - clamp(dying / 2.4, 0, 1)));
        wave.scale.set(1, hS, 1);
        if (dying > 0 && !mat.transparent) { mat.transparent = true; mat.depthWrite = false; mat.needsUpdate = true; }
        mat.opacity = clamp(1 - dying / 2.4, 0, 1);
        // spray along the crest
        if (hS > 0.15) for (let q = 0; q < 4; q++) {
          const o = (Math.random() - 0.5) * WIDTH * 0.95, bend = (o / (WIDTH / 2)) ** 2 * 7;
          const x = fx + perp.x * o - dir.x * (bend - 0.8), z = fz + perp.y * o - dir.y * (bend - 0.8);
          spray.emit(x, 6.4 * hS + Math.random() * 0.6, z, dir.x * 3 + (Math.random() - 0.5), 1.5 + Math.random() * 1.5, dir.y * 3 + (Math.random() - 0.5), 0.9);
        }
        spray.update(dt);
        // smash beachfront buildings the crest passes over
        scanT -= dt; splashCd -= dt;
        if (scanT <= 0 && hS > 0.3) {
          scanT = 0.06;
          for (let q = -WIDTH / 2; q <= WIDTH / 2; q += 1) {
            const bend = (q / (WIDTH / 2)) ** 2 * 7;
            const x = Math.floor(fx + perp.x * q - dir.x * bend), y = Math.floor(fz + perp.y * q - dir.y * bend);
            if (!inBounds(x, y)) continue;
            const i = idx(x, y); if (w.terrain[i] === T.WATER) continue;
            if (w.coastDist[i] > 4) continue;
            const b = g.sim.bAt(x, y); if (!b || seen.has(b.id)) continue; seen.add(b.id);
            const d = BUILDINGS[b.type];
            if (!d || d.capital) continue;
            if (Math.random() < (w.coastDist[i] <= 2 ? 0.75 : 0.4) && self.cheats.destroy(b)) {
              smashed++;
              if (splashCd <= 0) { splashCd = 0.15; g.emit('fx', { type: 'smoke', x: b.x, y: b.y, duration: 2.5, dark: false, size: 0.8 }); }
            }
          }
        }
        if (dying > 2.6) {
          g.notify(`🌊 The wave has passed. ${smashed ? `${smashed} beachfront building${smashed > 1 ? 's' : ''} rinsed away.` : 'Nothing destroyed — just very, very wet.'} Insurance claims: 0 (no insurance bureaucracy). Rebuilding: immediate.`, 'news', { duration: 8000 });
          g.emit('disaster', { type: 'tsunami', destroyed: smashed });
          return false;
        }
        return t < 30;
      },
      dispose() { self.scene.remove(wave); geo.dispose(); mat.dispose(); spray.dispose(); },
    });
  }
}
