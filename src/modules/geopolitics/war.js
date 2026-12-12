// Visible 3D naval invasion: warships on the horizon, missiles arcing in, jets, interceptors,
// tracers, explosions & smoke. All pooled InstancedMeshes; zero allocations per frame.
// The outcome (win/lose) is decided beforehand so the show matches the result.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { N, T, LAND_H, idx, inBounds } from '../../core/constants.js';
import { BUILDINGS } from '../../core/catalog.js';
import { COUNTRY } from './data.js';
import { flagUrl } from './flags.js';

const _d = new THREE.Object3D();
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _Z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion();
const _col = new THREE.Color();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);

// ---------- shared geometry (built once, kept for later battles) ----------
// tiny local vertex-coloured builder (independent of the core GB so core refactors can't break us)
class VB {
  constructor() { this.parts = []; }
  _add(geo, color) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    if (g.attributes.uv) g.deleteAttribute('uv');
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count, c = new Float32Array(n * 3); _col.set(color);
    for (let i = 0; i < n; i++) { c[i * 3] = _col.r; c[i * 3 + 1] = _col.g; c[i * 3 + 2] = _col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.parts.push(g); return g;
  }
  box(x, y, z, sx, sy, sz, color) { const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x, y + sy / 2, z); return this._add(g, color); }
  cyl(x, y, z, rt, rb, h, seg, color) { const g = new THREE.CylinderGeometry(rt, rb, h, seg); g.translate(x, y + h / 2, z); return this._add(g, color); }
  build() { const g = mergeGeometries(this.parts, false); for (const p of this.parts) p.dispose(); this.parts = []; return g; }
}

let GEOS = null;
function geos() {
  if (GEOS) return GEOS;
  const ship = new VB();
  // hull pointing +Z, centred at origin, waterline at y=0
  ship.box(0, -0.25, 0, 1.0, 0.5, 3.6, 0x59626e);
  ship.box(0, -0.06, 0, 1.02, 0.08, 3.62, 0x7a2a2a);
  const bow = new THREE.ConeGeometry(0.72, 1.3, 4); bow.rotateY(Math.PI / 4); bow.scale(0.7, 1, 0.48); bow.rotateX(Math.PI / 2); bow.translate(0, 0, 2.45);
  ship._add(bow, 0x59626e);
  ship.box(0, 0.25, 0, 0.98, 0.02, 3.5, 0x3d434b);
  ship.box(0, 0.26, -0.35, 0.66, 0.55, 1.3, 0x8892a0);
  ship.box(0, 0.8, -0.15, 0.5, 0.32, 0.6, 0x9aa4b2);
  ship.box(0, 1.1, -0.15, 0.52, 0.06, 0.62, 0x2b3440);
  ship.cyl(0, 0.8, -0.75, 0.13, 0.16, 0.6, 8, 0x4b525c);
  ship.cyl(0, 1.1, 0.0, 0.03, 0.03, 1.2, 4, 0x2b3038);
  ship.box(0, 0.26, 1.0, 0.36, 0.2, 0.42, 0x7d8794);
  ship.box(0, 0.36, 1.35, 0.07, 0.07, 0.6, 0x3a3f46);
  ship.box(0, 0.26, -1.4, 0.32, 0.18, 0.36, 0x7d8794);
  ship.box(0, 0.34, -1.75, 0.06, 0.06, 0.5, 0x3a3f46);
  const jet = new VB();
  jet.box(0, -0.08, 0, 0.2, 0.17, 1.35, 0x6b7480);
  const nose = new THREE.ConeGeometry(0.1, 0.4, 6); nose.rotateX(Math.PI / 2); nose.translate(0, 0, 0.87); jet._add(nose, 0x6b7480);
  jet.box(0, 0.02, 0.15, 0.14, 0.09, 0.32, 0x1d2a3a);
  jet.box(0, -0.04, -0.05, 1.3, 0.03, 0.42, 0x5d6672);
  jet.box(0, -0.04, -0.55, 0.55, 0.025, 0.2, 0x5d6672);
  jet.box(0, 0.0, -0.55, 0.035, 0.32, 0.25, 0x5d6672);
  const missile = new THREE.CylinderGeometry(0.11, 0.13, 1.3, 6); missile.rotateX(Math.PI / 2);
  const intercept = new THREE.CylinderGeometry(0.07, 0.08, 0.8, 5); intercept.rotateX(Math.PI / 2);
  const flag = new THREE.PlaneGeometry(0.42, 0.28); flag.translate(0.21, 1.62, 0.0); flag.rotateY(-Math.PI / 2);
  GEOS = {
    ship: ship.build(), jet: jet.build(), missile, intercept, flag,
    puff: new THREE.IcosahedronGeometry(1, 0), flash: new THREE.SphereGeometry(1, 10, 8),
  };
  return GEOS;
}

function pool(geo, mat, cap, scene, colors = false) {
  const m = new THREE.InstancedMesh(geo, mat, cap);
  m.frustumCulled = false;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  _d.position.set(0, -999, 0); _d.scale.set(0, 0, 0); _d.updateMatrix();
  for (let i = 0; i < cap; i++) m.setMatrixAt(i, _d.matrix);
  if (colors) { for (let i = 0; i < cap; i++) m.setColorAt(i, _col.set(0xffffff)); }
  scene.add(m);
  return m;
}

export class Battle {
  constructor(game, gp, { from, win, power, onDone }) {
    this.game = game; this.gp = gp; this.from = from; this.win = win; this.power = power; this.onDone = onDone;
    this.c = COUNTRY[from];
    this.t = 0; this.done = false; this.damaged = 0; this.sfxT = 0; this.launchT = 0; this.shake = 0;
    const scene = game.gfx.scene;
    const G = geos();
    // ---------- materials ----------
    this.mats = [
      this.shipMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3 }),
      this.missileMat = new THREE.MeshBasicMaterial({ color: 0xf2f2f2 }),
      this.interMat = new THREE.MeshBasicMaterial({ color: 0xbfe6ff }),
      this.smokeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }),
      this.flashMat = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      this.glowMat = new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      this.tracerMat = new THREE.LineBasicMaterial({ color: 0xffe28a, transparent: true, opacity: 0.95, toneMapped: false }),
    ];
    // enemy flag texture
    const cv = document.createElement('canvas'); cv.width = 60; cv.height = 40;
    this.flagTex = new THREE.CanvasTexture(cv); this.flagTex.colorSpace = THREE.SRGBColorSpace;
    const im = new Image(); im.onload = () => { cv.getContext('2d').drawImage(im, 0, 0, 60, 40); this.flagTex.needsUpdate = true; }; im.src = flagUrl(from);
    this.mats.push(this.flagMat = new THREE.MeshBasicMaterial({ map: this.flagTex, side: THREE.DoubleSide }));

    // ---------- pools ----------
    this.nShips = clamp(Math.round(2 + power / 22), 3, 7);
    this.nJets = clamp(Math.round(power / 28), 2, 6);
    this.nMissiles = clamp(Math.round(5 + power / 16), 6, 16);
    this.shipMesh = pool(G.ship, this.shipMat, this.nShips, scene);
    this.flagMesh = pool(G.flag, this.flagMat, this.nShips, scene);
    this.jetMesh = pool(G.jet, this.shipMat, this.nJets, scene);
    this.missileMesh = pool(G.missile, this.missileMat, 16, scene);
    this.interMesh = pool(G.intercept, this.interMat, 20, scene);
    this.glowMesh = pool(G.flash, this.glowMat, 40, scene);
    this.puffMesh = pool(G.puff, this.smokeMat, 240, scene, true);
    this.flashMesh = pool(G.flash, this.flashMat, 40, scene);
    this.shipMesh.castShadow = true;
    this.meshes = [this.shipMesh, this.flagMesh, this.jetMesh, this.missileMesh, this.interMesh, this.glowMesh, this.puffMesh, this.flashMesh];
    // tracers
    this.maxTr = 64;
    this.trPos = new Float32Array(this.maxTr * 6);
    this.trLife = new Float32Array(this.maxTr);
    this.trSeg = new Float32Array(this.maxTr * 7); // ax,ay,az,bx,by,bz,u — short dashes travelling a→b
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(this.trPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.tracers = new THREE.LineSegments(tg, this.tracerMat); this.tracers.frustumCulled = false; scene.add(this.tracers);
    this.meshes.push(this.tracers);

    // particle state (struct-of-arrays)
    const P = 240; this.pN = P; this.pi = 0;
    this.pPos = new Float32Array(P * 3); this.pVel = new Float32Array(P * 3); this.pAge = new Float32Array(P).fill(99); this.pLife = new Float32Array(P).fill(1); this.pS0 = new Float32Array(P); this.pS1 = new Float32Array(P);
    const F = 40; this.fN = F; this.fi = 0;
    this.fPos = new Float32Array(F * 3); this.fAge = new Float32Array(F).fill(99); this.fSize = new Float32Array(F);

    this.setup();
    // drama
    game.emit('sfx', 'alarm'); setTimeout(() => game.emit('sfx', 'war'), 700);
    game.notify(`🚨 ${this.c.name} warships on the horizon! All defenses to the coast!`, 'bad', { duration: 6000 });
    this.prevSpeed = game.paused ? 1 : game.speed; if (game.speed > 1) game.setSpeed(1);
    const yaw = Math.atan2(-this.dir.z, -this.dir.x);
    const tx = this.L.x + this.dir.x * 9, tz = this.L.z + this.dir.z * 9;
    game.gfx.flyTo({ tx, tz, dist: 60, pitch: 0.42, yaw }, 2.6);
    this.updater = (dt) => this.cameraShake(dt);
    game.gfx.updaters.add(this.updater);
  }

  // ---------- scenario ----------
  setup() {
    const w = this.game.world, s = this.game.state;
    // landing point: walk out from the capital in some direction until open sea
    const C = { x: N / 2, z: N / 2 };
    let best = null;
    const a0 = Math.random() * Math.PI * 2;
    for (let k = 0; k < 24 && !best; k++) {
      const a = a0 + k * Math.PI * 2 / 24; const dx = Math.cos(a), dz = Math.sin(a);
      let coast = -1;
      for (let r = 2; r < 80; r += 0.5) {
        const x = Math.floor(C.x + dx * r), z = Math.floor(C.z + dz * r);
        if (!inBounds(x, z)) break;
        if (w.terrain[idx(x, z)] === T.WATER) {
          // open sea ahead?
          let water = 0, tot = 0;
          for (let q = 1; q < 30; q += 1.5) { const xx = Math.floor(C.x + dx * (r + q)), zz = Math.floor(C.z + dz * (r + q)); if (!inBounds(xx, zz)) { water++; tot++; continue; } tot++; if (w.terrain[idx(xx, zz)] === T.WATER) water++; }
          if (water / tot > 0.85) { coast = r; break; }
        }
      }
      if (coast > 0) best = { x: C.x + dx * (coast - 0.5), z: C.z + dz * (coast - 0.5), dx, dz };
    }
    if (!best) best = { x: N / 2 + 30, z: N / 2, dx: 1, dz: 0 };
    this.L = new THREE.Vector3(best.x, 0, best.z);
    this.dir = new THREE.Vector3(best.dx, 0, best.dz).normalize();
    this.side = new THREE.Vector3(-this.dir.z, 0, this.dir.x);

    // targets near the landing point
    const cands = [];
    for (const b of Object.values(s.buildings)) {
      const def = BUILDINGS[b.type]; if (!def || def.capital || b.destroyed) continue;
      const cx = b.x + b.w / 2, cz = b.y + b.h / 2; const d = Math.hypot(cx - this.L.x, cz - this.L.z);
      if (d < 70) cands.push({ b, d: d + Math.random() * 6 }); // nearest first; far-inland targets only if the coast is empty
    }
    cands.sort((a, b) => a.d - b.d);
    const nHit = this.win ? 0 : clamp(Math.round(2 + this.power / 40), 2, 7);
    this.hitList = cands.slice(0, nHit).map(c => c.b);
    // defense sites
    this.sites = [];
    for (const b of Object.values(s.buildings)) {
      const def = BUILDINGS[b.type]; if (!def || b.destroyed || !(def.fx?.defense > 0)) continue;
      this.sites.push(new THREE.Vector3(b.x + b.w / 2, LAND_H + 0.6, b.y + b.h / 2));
    }
    this.sites.sort((a, b) => a.distanceToSquared(this.L) - b.distanceToSquared(this.L));
    this.sites.length = Math.min(this.sites.length, 8);
    if (!this.sites.length) this.sites.push(new THREE.Vector3(N / 2, LAND_H + 0.8, N / 2));

    // ships
    this.ships = [];
    for (let i = 0; i < this.nShips; i++) {
      const lat = (i - (this.nShips - 1) / 2) * 7 + (Math.random() - 0.5) * 2;
      this.ships.push({ lat, far: 92 + Math.random() * 10, near: 15 + Math.random() * 6 + Math.abs(lat) * 0.2, pos: new THREE.Vector3(), sink: -1, hp: 1, phase: Math.random() * 6, yaw: Math.atan2(-this.dir.x, -this.dir.z), turn: 0 });
    }
    // missiles schedule
    this.missiles = [];
    const nHitM = this.hitList.length;
    for (let i = 0; i < this.nMissiles; i++) {
      const hitB = i < nHitM ? this.hitList[i] : null;
      const intercepted = !hitB && (this.win ? Math.random() < 0.9 : Math.random() < 0.6);
      let tgt;
      if (hitB) tgt = new THREE.Vector3(hitB.x + hitB.w / 2, LAND_H, hitB.y + hitB.h / 2);
      else {
        const c = cands.length ? cands[Math.floor(Math.random() * Math.min(10, cands.length))].b : null;
        tgt = c ? new THREE.Vector3(c.x + c.w / 2, LAND_H, c.y + c.h / 2) : this.L.clone().addScaledVector(this.dir, -6 - Math.random() * 10).addScaledVector(this.side, (Math.random() - 0.5) * 16);
        if (!intercepted) tgt.addScaledVector(this.dir, 4 + Math.random() * 3).setY(0); // stray ones splash into the sea
      }
      this.missiles.push({ at: 4.5 + i * (11 / this.nMissiles) + Math.random() * 0.4, ship: i % this.nShips, start: new THREE.Vector3(), tgt, b: hitB, intercepted, iu: 0.5 + Math.random() * 0.2, dur: 2.8 + Math.random() * 0.8, u: -1, state: 0, apex: 0, puffT: 0 });
    }
    this.missiles.sort((a, b) => (a.b ? 1 : 0) - (b.b ? 1 : 0) || a.at - b.at); // hits come last (most dramatic)
    this.missiles.forEach((m, i) => { m.at = 4.5 + i * (11 / this.nMissiles) + Math.random() * 0.4; });
    this.inter = []; // active interceptors
    // jets
    this.jets = [];
    for (let i = 0; i < this.nJets; i++) {
      this.jets.push({ at: 6 + i * 1.1, u: -1, dur: 8 + Math.random() * 2, side: i % 2 ? 1 : -1, off: (Math.random() - 0.5) * 10, h: 6 + Math.random() * 3, down: this.win && i % 2 === 0, fall: null, pos: new THREE.Vector3(), prev: new THREE.Vector3() });
    }
  }

  // ---------- particles ----------
  puff(x, y, z, vx, vy, vz, life, s0, s1, shade) {
    const i = this.pi; this.pi = (this.pi + 1) % this.pN;
    this.pPos[i * 3] = x; this.pPos[i * 3 + 1] = y; this.pPos[i * 3 + 2] = z;
    this.pVel[i * 3] = vx; this.pVel[i * 3 + 1] = vy; this.pVel[i * 3 + 2] = vz;
    this.pAge[i] = 0; this.pLife[i] = life; this.pS0[i] = s0; this.pS1[i] = s1;
    this.puffMesh.setColorAt(i, _col.setScalar(shade));
    this.puffMesh.instanceColor.needsUpdate = true;
  }
  flash(x, y, z, size) {
    const i = this.fi; this.fi = (this.fi + 1) % this.fN;
    this.fPos[i * 3] = x; this.fPos[i * 3 + 1] = y; this.fPos[i * 3 + 2] = z; this.fAge[i] = 0; this.fSize[i] = size;
  }
  boom(x, y, z, size, ground) {
    this.flash(x, y, z, size);
    for (let k = 0; k < (ground ? 10 : 6); k++) {
      const a = Math.random() * Math.PI * 2, sp = 0.6 + Math.random() * 1.4;
      this.puff(x, y, z, Math.cos(a) * sp, (ground ? 1.2 : 0.3) + Math.random() * 1.2, Math.sin(a) * sp, 1.6 + Math.random() * 1.6, size * 0.3, size * (0.9 + Math.random() * 0.6), ground ? 0.18 + Math.random() * 0.2 : 0.45 + Math.random() * 0.3);
    }
    if (ground) this.game.emit('fx', { type: 'explosion', x: Math.floor(x), y: Math.floor(z) });
    this.shake = Math.max(this.shake, ground ? 0.5 : 0.18);
    if (this.t - this.sfxT > 0.16) { this.sfxT = this.t; this.game.emit('sfx', 'explosion'); }
  }
  tracer(ax, ay, az, bx, by, bz) {
    for (let i = 0; i < this.maxTr; i++) {
      if (this.trLife[i] > 0) continue;
      const o = i * 7, sg = this.trSeg; sg[o] = ax; sg[o + 1] = ay; sg[o + 2] = az; sg[o + 3] = bx; sg[o + 4] = by; sg[o + 5] = bz; sg[o + 6] = 0;
      this.trLife[i] = 1; return;
    }
  }

  // ---------- main update ----------
  update(dt) {
    if (this.done) return;
    if (this.game.paused) return;
    this.t += dt; const t = this.t;
    const L = this.L, dir = this.dir, side = this.side;
    const sim = this.game.sim;
    // ---- ships ----
    for (let i = 0; i < this.ships.length; i++) {
      const sh = this.ships[i];
      const k = ease(t / 15);
      let dist = sh.far + (sh.near - sh.far) * k;
      // losing: fleet withdraws at the end
      if (!this.win && t > 20) { sh.turn = Math.min(1, (t - 20) / 3); dist += Math.pow(Math.max(0, t - 21), 2) * 0.9; }
      sh.pos.copy(L).addScaledVector(dir, dist).addScaledVector(side, sh.lat);
      let y = Math.sin(t * 1.3 + sh.phase) * 0.06, roll = Math.sin(t * 1.1 + sh.phase) * 0.04, pitch = 0;
      if (sh.sink >= 0) {
        const s = t - sh.sink; y -= s * s * 0.12; roll += Math.min(0.5, s * 0.12); pitch = -Math.min(0.35, s * 0.08);
        if (Math.random() < 0.5) this.puff(sh.pos.x, 0.6, sh.pos.z, 0, 0.9, 0, 3, 0.4, 1.6, 0.15);
      }
      _d.position.set(sh.pos.x, y, sh.pos.z);
      _d.rotation.set(pitch, sh.yaw + sh.turn * Math.PI, roll, 'YXZ');
      _d.scale.set(1, 1, 1);
      if (y < -2.5) _d.scale.set(0, 0, 0);
      _d.updateMatrix();
      this.shipMesh.setMatrixAt(i, _d.matrix); this.flagMesh.setMatrixAt(i, _d.matrix);
      // ship guns firing
      if (t > 3 && t < 19 && sh.sink < 0 && Math.random() < dt * 0.8) { this.flash(sh.pos.x + dir.x * -1.4, 0.6, sh.pos.z + dir.z * -1.4, 0.35); this.puff(sh.pos.x, 0.7, sh.pos.z, 0, 0.4, 0, 1.2, 0.2, 0.7, 0.7); }
    }
    // win: coastal batteries pound the ships, they sink
    if (this.win && t > 16.5) {
      for (let i = 0; i < this.ships.length; i++) {
        const sh = this.ships[i]; if (sh.sink >= 0) continue;
        const when = 16.8 + i * 0.9;
        if (t > when - 1.2 && Math.random() < dt * 14) { const s0 = this.sites[i % this.sites.length]; this.tracer(s0.x, s0.y + 0.3, s0.z, sh.pos.x + (Math.random() - 0.5), 0.5, sh.pos.z + (Math.random() - 0.5)); }
        if (t > when) { sh.sink = t; this.boom(sh.pos.x, 0.8, sh.pos.z, 1.6, false); this.game.emit('fx', { type: 'explosion', x: Math.floor(sh.pos.x), y: Math.floor(sh.pos.z) }); }
      }
    }
    this.shipMesh.instanceMatrix.needsUpdate = true; this.flagMesh.instanceMatrix.needsUpdate = true;

    // ---- missiles ----
    let mi = 0;
    for (const m of this.missiles) {
      if (m.state === 0 && t >= m.at) {
        const sh = this.ships[m.ship]; m.start.set(sh.pos.x, 0.9, sh.pos.z); m.state = 1; m.u = 0;
        m.apex = 5 + m.start.distanceTo(m.tgt) * 0.16;
        this.flash(m.start.x, 0.9, m.start.z, 0.6);
        if (t - this.launchT > 0.3) { this.launchT = t; this.game.emit('sfx', 'launch'); }
        if (m.intercepted) this.launchInterceptor(m);
      }
      if (m.state === 1) {
        m.u += dt / m.dur;
        const u = m.u;
        this.missilePos(m, u, _v); this.missilePos(m, Math.min(1, u + 0.01), _v2);
        if (m.intercepted && u >= m.iu) { m.state = 2; this.boom(_v.x, _v.y, _v.z, 1.0, false); }
        else if (u >= 1) {
          m.state = 2;
          const ground = m.tgt.y > 0.1;
          this.boom(m.tgt.x, ground ? LAND_H + 0.3 : 0.2, m.tgt.z, ground ? 1.8 : 1.0, ground);
          if (!ground) for (let k = 0; k < 6; k++) this.puff(m.tgt.x, 0.1, m.tgt.z, (Math.random() - 0.5) * 0.6, 2.5 + Math.random(), (Math.random() - 0.5) * 0.6, 1.2, 0.2, 0.5, 0.95); // splash
          if (m.b && this.gp.damageBuilding(m.b)) { this.damaged++; for (let k = 0; k < 4; k++) this.puff(m.tgt.x, LAND_H + 0.5, m.tgt.z, (Math.random() - 0.5) * 0.3, 0.6, (Math.random() - 0.5) * 0.3, 6, 0.4, 2.2, 0.12); }
        } else {
          _v3.subVectors(_v2, _v).normalize(); _q.setFromUnitVectors(_Z, _v3);
          _d.position.copy(_v); _d.quaternion.copy(_q); _d.scale.set(1, 1, 1); _d.updateMatrix();
          this.missileMesh.setMatrixAt(mi, _d.matrix);
          _d.position.addScaledVector(_v3, -0.75); _d.quaternion.identity(); _d.scale.setScalar(0.24 + Math.random() * 0.08); _d.updateMatrix();
          this.glowMesh.setMatrixAt(mi, _d.matrix);
          m.puffT -= dt; if (m.puffT <= 0) { m.puffT = 0.035; this.puff(_d.position.x, _d.position.y, _d.position.z, 0, 0.05, 0, 1.8, 0.18, 0.6, 0.85); }
          mi++;
        }
      }
    }
    for (let i = mi; i < 16; i++) { this.hide(this.missileMesh, i); this.hide(this.glowMesh, i); }
    this.missileMesh.instanceMatrix.needsUpdate = true;

    // ---- interceptors ----
    let ii = 0;
    for (const it of this.inter) {
      if (it.state !== 1) continue;
      if (t < it.at) continue;
      it.u += dt / it.dur;
      if (it.u >= 1) { it.state = 2; continue; }
      const u = it.u, iu = 1 - u;
      _v.set(iu * iu * it.a.x + 2 * iu * u * it.c.x + u * u * it.b.x, iu * iu * it.a.y + 2 * iu * u * it.c.y + u * u * it.b.y, iu * iu * it.a.z + 2 * iu * u * it.c.z + u * u * it.b.z);
      const u2 = Math.min(1, u + 0.02), iu2 = 1 - u2;
      _v2.set(iu2 * iu2 * it.a.x + 2 * iu2 * u2 * it.c.x + u2 * u2 * it.b.x, iu2 * iu2 * it.a.y + 2 * iu2 * u2 * it.c.y + u2 * u2 * it.b.y, iu2 * iu2 * it.a.z + 2 * iu2 * u2 * it.c.z + u2 * u2 * it.b.z);
      _v3.subVectors(_v2, _v).normalize(); _q.setFromUnitVectors(_Z, _v3);
      if (ii < 20) {
        _d.position.copy(_v); _d.quaternion.copy(_q); _d.scale.set(1, 1, 1); _d.updateMatrix(); this.interMesh.setMatrixAt(ii, _d.matrix);
        _d.position.addScaledVector(_v3, -0.45); _d.quaternion.identity(); _d.scale.setScalar(0.17); _d.updateMatrix(); this.glowMesh.setMatrixAt(16 + ii, _d.matrix);
        ii++;
      }
      it.puffT -= dt; if (it.puffT <= 0) { it.puffT = 0.04; this.puff(_v.x, _v.y, _v.z, 0, 0.03, 0, 1.1, 0.08, 0.3, 0.95); }
    }
    for (let i = ii; i < 20; i++) { this.hide(this.interMesh, i); this.hide(this.glowMesh, 16 + i); }
    this.interMesh.instanceMatrix.needsUpdate = true;
    for (let i = 36; i < 40; i++) this.hide(this.glowMesh, i);
    this.glowMesh.instanceMatrix.needsUpdate = true;

    // ---- jets ----
    for (let i = 0; i < this.jets.length; i++) {
      const j = this.jets[i];
      if (t < j.at) { this.hide(this.jetMesh, i); continue; }
      j.prev.copy(j.pos);
      if (j.fall) {
        const f = j.fall; f.vy -= 9 * dt; j.pos.x += f.vx * dt; j.pos.y += f.vy * dt; j.pos.z += f.vz * dt; f.spin += dt * 9;
        if (Math.random() < 0.8) this.puff(j.pos.x, j.pos.y, j.pos.z, 0, 0.2, 0, 2.2, 0.15, 0.8, 0.15);
        if (j.pos.y <= 0.15) { this.boom(j.pos.x, 0.3, j.pos.z, 1.4, false); this.game.emit('fx', { type: 'explosion', x: Math.floor(j.pos.x), y: Math.floor(j.pos.z) }); j.fall = null; j.dead = true; }
        _d.position.copy(j.pos); _d.rotation.set(0.6, f.yaw, f.spin, 'YXZ'); _d.scale.set(1, 1, 1); _d.updateMatrix();
        this.jetMesh.setMatrixAt(i, _d.matrix);
        continue;
      }
      if (j.dead) { this.hide(this.jetMesh, i); continue; }
      j.u = (t - j.at) / j.dur;
      if (j.u >= 1) { this.hide(this.jetMesh, i); continue; }
      // quadratic path: sea -> over the coast -> curve back out
      const u = j.u, iu = 1 - u;
      const ax = L.x + dir.x * 70 + side.x * j.off, az = L.z + dir.z * 70 + side.z * j.off;
      const cx = L.x - dir.x * 28 + side.x * j.side * 16, cz = L.z - dir.z * 28 + side.z * j.side * 16;
      const bx = L.x + dir.x * 75 + side.x * j.side * 40, bz = L.z + dir.z * 75 + side.z * j.side * 40;
      j.pos.set(iu * iu * ax + 2 * iu * u * cx + u * u * bx, j.h + Math.sin(u * Math.PI) * 2, iu * iu * az + 2 * iu * u * cz + u * u * bz);
      if (j.prev.lengthSq() === 0) j.prev.copy(j.pos).addScaledVector(dir, 0.1);
      _v3.subVectors(j.pos, j.prev); if (_v3.lengthSq() < 1e-6) _v3.copy(dir).negate();
      _v3.normalize(); _q.setFromUnitVectors(_Z, _v3);
      _d.position.copy(j.pos); _d.quaternion.copy(_q);
      _d.rotateZ(j.side * Math.sin(u * Math.PI) * 0.7);
      _d.scale.set(1.2, 1.2, 1.2); _d.updateMatrix();
      this.jetMesh.setMatrixAt(i, _d.matrix);
      if (Math.random() < 0.6) this.puff(j.pos.x - _v3.x * 0.8, j.pos.y, j.pos.z - _v3.z * 0.8, 0, 0, 0, 0.8, 0.06, 0.22, 0.95);
      // AA tracers from defense sites
      if (u > 0.25 && u < 0.75 && Math.random() < dt * 12) {
        const s0 = this.sites[(i + Math.floor(t * 3)) % this.sites.length];
        const miss = j.down ? 0.3 : 1.6;
        this.tracer(s0.x, s0.y, s0.z, j.pos.x + (Math.random() - 0.5) * miss * 2, j.pos.y + (Math.random() - 0.5) * miss, j.pos.z + (Math.random() - 0.5) * miss * 2);
      }
      if (j.down && u > 0.5) {
        this.boom(j.pos.x, j.pos.y, j.pos.z, 1.1, false);
        j.fall = { vx: _v3.x * 9, vy: 1, vz: _v3.z * 9, yaw: Math.atan2(_v3.x, _v3.z), spin: 0 };
      }
    }
    this.jetMesh.instanceMatrix.needsUpdate = true;

    // ---- particles ----
    for (let i = 0; i < this.pN; i++) {
      const age = this.pAge[i] += dt;
      if (age >= this.pLife[i]) { if (age < 50) { this.pAge[i] = 99; this.hide(this.puffMesh, i); } continue; }
      const o = i * 3;
      this.pPos[o] += this.pVel[o] * dt; this.pPos[o + 1] += this.pVel[o + 1] * dt; this.pPos[o + 2] += this.pVel[o + 2] * dt;
      this.pVel[o] *= 0.97; this.pVel[o + 2] *= 0.97; this.pVel[o + 1] = this.pVel[o + 1] * 0.98 + 0.25 * dt;
      const k = age / this.pLife[i];
      const sc = (this.pS0[i] + (this.pS1[i] - this.pS0[i]) * Math.sqrt(k)) * (k > 0.75 ? (1 - k) * 4 : 1);
      _d.position.set(this.pPos[o], this.pPos[o + 1], this.pPos[o + 2]); _d.rotation.set(i, i * 0.7, 0); _d.scale.setScalar(Math.max(0.001, sc)); _d.updateMatrix();
      this.puffMesh.setMatrixAt(i, _d.matrix);
    }
    this.puffMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < this.fN; i++) {
      const age = this.fAge[i] += dt;
      if (age > 0.55) { if (age < 50) { this.fAge[i] = 99; this.hide(this.flashMesh, i); } continue; }
      const k = age / 0.55; const sc = this.fSize[i] * (k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8 * 0.85);
      _d.position.set(this.fPos[i * 3], this.fPos[i * 3 + 1], this.fPos[i * 3 + 2]); _d.rotation.set(0, 0, 0); _d.scale.setScalar(Math.max(0.001, sc)); _d.updateMatrix();
      this.flashMesh.setMatrixAt(i, _d.matrix);
    }
    this.flashMesh.instanceMatrix.needsUpdate = true;
    this.flashMat.opacity = 0.9;
    // tracers
    let any = false;
    for (let i = 0; i < this.maxTr; i++) {
      if (this.trLife[i] <= 0) continue;
      const q = i * 7, sg = this.trSeg, o = i * 6;
      const dx = sg[q + 3] - sg[q], dy = sg[q + 4] - sg[q + 1], dz = sg[q + 5] - sg[q + 2];
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      sg[q + 6] += dt * 70 / len; // 70 tiles/s
      const u0 = sg[q + 6], u1 = Math.min(1, u0 + 2.2 / len);
      any = true;
      if (u0 >= 1) { this.trLife[i] = 0; for (let k = 0; k < 6; k++) this.trPos[o + k] = 0; continue; }
      this.trPos[o] = sg[q] + dx * u0; this.trPos[o + 1] = sg[q + 1] + dy * u0; this.trPos[o + 2] = sg[q + 2] + dz * u0;
      this.trPos[o + 3] = sg[q] + dx * u1; this.trPos[o + 4] = sg[q + 1] + dy * u1; this.trPos[o + 5] = sg[q + 2] + dz * u1;
    }
    if (any || this._trAny) this.tracers.geometry.attributes.position.needsUpdate = true;
    this._trAny = any;

    // keep sim tidy: damaged buildings are re-rendered via markDirty in damageBuilding
    void sim;
    if (t > 27) this.finish();
  }

  missilePos(m, u, out) {
    out.lerpVectors(m.start, m.tgt, u);
    out.y = m.start.y + (m.tgt.y - m.start.y) * u + m.apex * 4 * u * (1 - u);
    return out;
  }
  launchInterceptor(m) {
    // meet the missile at u = m.iu
    let best = this.sites[0], bd = 1e9;
    const meet = new THREE.Vector3(); this.missilePos(m, m.iu, meet);
    for (const s of this.sites) { const d = s.distanceToSquared(meet); if (d < bd) { bd = d; best = s; } }
    const flight = Math.min(m.dur * m.iu * 0.8, 0.9 + Math.sqrt(bd) * 0.05);
    const at = this.t + m.dur * m.iu - flight;
    const c = best.clone().lerp(meet, 0.5); c.y = Math.max(best.y, meet.y) + 3;
    this.inter.push({ a: best, b: meet, c, at, dur: flight, u: 0, state: 1, puffT: 0 });
    if (this.inter.length > 40) this.inter.splice(0, this.inter.findIndex(x => x.state === 1) > 0 ? 1 : 0);
  }
  hide(mesh, i) { _d.position.set(0, -999, 0); _d.scale.set(0, 0, 0); _d.updateMatrix(); mesh.setMatrixAt(i, _d.matrix); }

  cameraShake(dt) {
    if (this.shake <= 0.001) return;
    const cam = this.game.gfx.camera;
    cam.position.x += (Math.random() - 0.5) * this.shake; cam.position.y += (Math.random() - 0.5) * this.shake * 0.6; cam.position.z += (Math.random() - 0.5) * this.shake;
    this.shake *= Math.pow(0.02, dt);
  }

  finish() {
    if (this.done) return; this.done = true;
    const scene = this.game.gfx.scene;
    for (const m of this.meshes) { scene.remove(m); if (m.isInstancedMesh) m.dispose(); }
    this.tracers.geometry.dispose();
    for (const m of this.mats) m.dispose();
    this.flagTex.dispose();
    this.game.gfx.updaters.delete(this.updater);
    if (this.prevSpeed && this.prevSpeed !== this.game.speed && !this.game.paused) this.game.setSpeed(this.prevSpeed);
    this.game.sim.powerDirty = true; this.game.sim.servicesDirty = true;
    this.onDone?.({ damaged: this.damaged });
  }
}
