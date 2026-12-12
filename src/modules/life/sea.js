// Life module — boats. Sailboats, yachts and longtails wander the ocean steering clear of land
// (terrain.distLand), yachts gather around marinas, container ships call at the seaport, and a
// cruise ship circles offshore when tourism is booming.
import * as THREE from 'three';
import { N } from '../../core/constants.js';
import { sailboatGeo, yachtGeo, longtailGeo, containerShipGeo, cruiseShipGeo } from './models.js';

const MAXB = 48;
const C = (h) => new THREE.Color(h);
const KINDS = [
  { key: 'sail', geo: sailboatGeo, speed: 0.55, clear: 2.2, colors: [0xffffff, 0xffffff, 0xf4f0e6, 0xdfe9f5, 0xf6e1e1].map(C) },
  { key: 'yacht', geo: yachtGeo, speed: 0.9, clear: 2.5, colors: [0xffffff, 0xffffff, 0xeef2f5, 0x1d2a38, 0xdfe6ea].map(C) },
  { key: 'longtail', geo: longtailGeo, speed: 0.8, clear: 1.3, colors: [0x9b6a3c, 0x8a5a2c, 0xb07a44, 0x7a4c24].map(C) },
];

export class Sea {
  constructor(life) {
    this.life = life; this.game = life.game;
    this.lists = KINDS.map(() => []);
    this.meshes = KINDS.map((k) => {
      const m = new THREE.InstancedMesh(k.geo(), life.mat, MAXB);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXB * 3), 3);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.count = 0; m.frustumCulled = false; m.castShadow = true;
      life.group.add(m);
      return m;
    });
    this.ships = [];      // container ships {mesh, state...}
    this.cruise = null;
    this.ambientFreighter = null;
    this.retarget = 0;
    this.time = 0;
  }

  // open-water clearance at world point (distance to nearest land vertex, in tiles)
  sea(x, z) {
    if (x < 0.5 || z < 0.5 || x > N - 0.5 || z > N - 0.5) return 40;
    const dl = this.game.terrain && this.game.terrain.distLand; if (!dl) return 40;
    const v = dl[Math.round(z) * (N + 1) + Math.round(x)];
    return v > 40 ? 40 : v;
  }

  // find an open-water point near (x,z) with clearance >= c (spiral search)
  findWater(x, z, c = 2, maxR = 14) {
    let best = null, bd = 1e9;
    for (let r = 1; r <= maxR; r++) {
      for (let k = 0; k < 16; k++) {
        const a = k / 16 * Math.PI * 2;
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (this.sea(px, pz) >= c) { const d = r; if (d < bd) { bd = d; best = { x: px, z: pz }; } }
      }
      if (best) return best;
    }
    return best;
  }

  randomOpenWater(c = 3) {
    for (let i = 0; i < 40; i++) {
      const x = -10 + Math.random() * (N + 20), z = -10 + Math.random() * (N + 20);
      if (this.sea(x, z) >= c) return { x, z };
    }
    return { x: -8, z: -8 };
  }

  spawnBoat(k, home) {
    const L = this.lists[k]; if (L.length >= MAXB) return;
    let p;
    if (home) p = this.findWater(home.x + (Math.random() - 0.5) * 6, home.z + (Math.random() - 0.5) * 6, 1.6, 10) || this.randomOpenWater(3);
    else {
      // prefer water reasonably near the island so the player actually sees them
      p = null;
      for (let i = 0; i < 30 && !p; i++) {
        const a = Math.random() * Math.PI * 2, r = 30 + Math.random() * 40;
        const x = N / 2 + Math.cos(a) * r, z = N / 2 + Math.sin(a) * r;
        if (this.sea(x, z) >= KINDS[k].clear + 0.5) p = { x, z };
      }
      if (!p) p = this.randomOpenWater(3);
    }
    const b = { x: p.x, z: p.z, h: Math.random() * Math.PI * 2, v: KINDS[k].speed * (0.8 + Math.random() * 0.4), home: home || null,
      phase: Math.random() * 10, wob: 0.3 + Math.random() * 0.5, wake: 0, col: null, pause: 0 };
    const P = KINDS[k].colors; b.col = P[(Math.random() * P.length) | 0];
    L.push(b);
    this.meshes[k].setColorAt(L.length - 1, b.col); this.meshes[k].instanceColor.needsUpdate = true;
  }
  removeBoat(k, i) {
    const L = this.lists[k]; const last = L.length - 1;
    if (i !== last) { L[i] = L[last]; this.meshes[k].setColorAt(i, L[i].col); this.meshes[k].instanceColor.needsUpdate = true; }
    L.pop();
  }

  targets() {
    const s = this.game.state, st = s.stats || {};
    const pop = st.pop || 0, tour = st.tourism || 0;
    const marinas = this.life.find('marina').length, beachclubs = this.life.find('beachclub').length;
    return [
      Math.min(MAXB, 5 + Math.floor(pop / 900) + Math.floor(tour / 60)),                     // sail
      Math.min(MAXB, 1 + marinas * 5 + Math.floor(tour / 90)),                               // yacht
      Math.min(MAXB, 4 + beachclubs * 2 + Math.floor(pop / 1500)),                           // longtail
    ];
  }

  steer(b, dt, clear, goal) {
    const la = 1.5 + b.v * 2.5;
    const ch = Math.cos(b.h), sh = Math.sin(b.h);
    const ahead = this.sea(b.x + ch * la, b.z + sh * la);
    let turn = Math.sin(this.time * 0.13 * b.wob + b.phase) * 0.18;     // lazy wandering
    if (goal) {
      const gx = goal.x - b.x, gz = goal.z - b.z;
      let da = Math.atan2(gz, gx) - b.h; da = Math.atan2(Math.sin(da), Math.cos(da));
      turn += Math.max(-0.7, Math.min(0.7, da * 1.2));
    }
    if (ahead < clear) {
      const l = this.sea(b.x + Math.cos(b.h - 0.7) * la, b.z + Math.sin(b.h - 0.7) * la);
      const r = this.sea(b.x + Math.cos(b.h + 0.7) * la, b.z + Math.sin(b.h + 0.7) * la);
      turn = (r >= l ? 1 : -1) * 1.4;
    }
    // stay in the visible sea
    const ox = b.x - N / 2, oz = b.z - N / 2, od = Math.hypot(ox, oz);
    if (od > N * 0.78) { let da = Math.atan2(-oz, -ox) - b.h; da = Math.atan2(Math.sin(da), Math.cos(da)); turn += da * 0.8; }
    b.h += turn * dt;
    const here = this.sea(b.x, b.z);
    const slow = ahead < clear * 0.6 ? 0.35 : 1;
    let nx = b.x + Math.cos(b.h) * b.v * slow * dt, nz = b.z + Math.sin(b.h) * b.v * slow * dt;
    if (this.sea(nx, nz) < Math.min(1, here)) { nx = b.x; nz = b.z; b.h += 1.5 * dt; } // never beach
    b.x = nx; b.z = nz;
  }

  writeMatrix(e, o, x, y, z, h, s = 1) {
    const c = Math.cos(h) * s, sn = Math.sin(h) * s;
    e[o] = c; e[o + 1] = 0; e[o + 2] = sn; e[o + 3] = 0;
    e[o + 4] = 0; e[o + 5] = s; e[o + 6] = 0; e[o + 7] = 0;
    e[o + 8] = -sn; e[o + 9] = 0; e[o + 10] = c; e[o + 11] = 0;
    e[o + 12] = x; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1;
  }

  wake(x, z, h, len, size = 0.14, rate = 3, b, dt) {
    b.wake -= dt * rate;
    if (b.wake > 0) return;
    b.wake += 1;
    const rig = this.life.gfx.rig;
    if (Math.abs(x - rig.tx) > rig.dist * 1.6 + 20 || Math.abs(z - rig.tz) > rig.dist * 1.6 + 20) return;
    const sp = this.life.smoke;
    if (sp.free < 200) return;
    const bx = x - Math.cos(h) * len, bz = z - Math.sin(h) * len;
    const px = -Math.sin(h), pz = Math.cos(h);
    for (const side of [-1, 1]) {
      sp.spawn(bx + px * side * size * 0.3, 0.02, bz + pz * side * size * 0.3, px * side * 0.12, 0, pz * side * 0.12,
        2.4, size, size * 3.2, 0.95, 0.98, 1.0, 0.55, { shape: 2, drag: 0.8, fin: 0.05 });
    }
  }

  update(dt, mul) {
    this.time += dt;
    this.retarget -= dt;
    if (this.retarget <= 0) {
      this.retarget = 2;
      const T = this.targets();
      for (let k = 0; k < 3; k++) {
        const L = this.lists[k];
        if (L.length < T[k]) {
          let home = null;
          if (k === 1) { const ms = this.life.find('marina'); if (ms.length) { const m = ms[(Math.random() * ms.length) | 0]; home = { x: m.x + m.w / 2, z: m.y + m.h / 2 }; } }
          if (k === 2) { const bc = this.life.find('beachclub'); if (bc.length && Math.random() < 0.6) { const m = bc[(Math.random() * bc.length) | 0]; home = { x: m.x + 1, z: m.y + 1 }; } }
          this.spawnBoat(k, home);
        } else if (L.length > T[k] + 1) this.removeBoat(k, L.length - 1);
      }
      this.syncShips();
    }
    const step = dt * mul, t = this.time;
    for (let k = 0; k < 3; k++) {
      const L = this.lists[k], m = this.meshes[k], e = m.instanceMatrix.array, K = KINDS[k];
      for (let i = 0; i < L.length; i++) {
        const b = L[i];
        if (step > 0) {
          let goal = null;
          if (b.home && Math.hypot(b.home.x - b.x, b.home.z - b.z) > 14) goal = b.home;
          this.steer(b, step, b.home ? Math.min(K.clear, 1.6) : K.clear, goal);
          this.wake(b.x, b.z, b.h, k === 1 ? 0.3 : 0.22, k === 1 ? 0.16 : 0.11, 2.5 * mul, b, dt);
        }
        const y = Math.sin(t * 1.6 + b.phase) * 0.018 + 0.01;
        this.writeMatrix(e, i * 16, b.x, y, b.z, b.h, 1.3);
      }
      m.count = L.length; m.instanceMatrix.needsUpdate = true;
    }
    this.updateShips(dt, mul);
    // night lights (masthead / cabin)
    const night = this.life.gfx.night;
    if (night > 0.1) {
      const g = this.life.lights;
      for (const b of this.lists[0]) g.add(b.x + Math.cos(b.h) * 0.04, 0.68, b.z + Math.sin(b.h) * 0.04, 0.12, 2.5, 2.4, 2.2, night);
      for (const b of this.lists[1]) g.add(b.x, 0.22, b.z, 0.2, 2.2, 1.9, 1.3, night * 0.8);
      for (const b of this.lists[2]) g.add(b.x - Math.cos(b.h) * 0.2, 0.13, b.z - Math.sin(b.h) * 0.2, 0.09, 2.4, 1.5, 0.6, night);
    }
  }

  // ---------- big ships ----------
  syncShips() {
    const ports = this.life.find('seaport');
    const want = Math.min(3, ports.length);
    while (this.ships.length < want) this.ships.push(this.makeShip(this.ships.length));
    while (this.ships.length > want) { const s = this.ships.pop(); this.life.group.remove(s.mesh); }
    this.ships.forEach((s, i) => { s.port = ports[i]; });
    // ambient freighter far offshore (always, for a sense of global trade)
    if (!this.ambientFreighter) {
      const mesh = new THREE.Mesh(containerShipGeo(7), this.life.mat); mesh.castShadow = true;
      this.life.group.add(mesh);
      this.ambientFreighter = { mesh, a: Math.random() * Math.PI * 2, r: 84, dir: 1 };
    }
    // cruise ship when tourism booms
    const tour = this.game.state.stats?.tourism || 0;
    if (tour >= 120 && !this.cruise) {
      const mesh = new THREE.Mesh(cruiseShipGeo(), this.life.mat); mesh.castShadow = true;
      this.life.group.add(mesh);
      this.cruise = { mesh, a: Math.random() * Math.PI * 2, r: 76, x: 0, z: 0, h: 0 };
      if (!this.game.state.mods.life.cruiseAnnounced) {
        this.game.state.mods.life.cruiseAnnounced = true;
        this.game.notify('🛳️ The first cruise ship has arrived! 3,000 sunburnt tourists, zero visa forms.', 'good', { icon: '🛳️' });
      }
    } else if (tour < 90 && this.cruise) { this.life.group.remove(this.cruise.mesh); this.cruise = null; }
  }

  makeShip(i) {
    const mesh = new THREE.Mesh(containerShipGeo(i + 1), this.life.mat);
    mesh.castShadow = true; mesh.visible = false;
    this.life.group.add(mesh);
    return { mesh, state: 'wait', timer: 3 + i * 9 + Math.random() * 6, x: 0, z: 0, h: 0, v: 0.9, port: null, berth: null, out: null, wake: 0, phase: i, wob: 0.2 };
  }

  updateShips(dt, mul) {
    const step = dt * mul, t = this.time;
    for (const s of this.ships) {
      const p = s.port; if (!p) continue;
      const pcx = p.x + p.w / 2, pcz = p.y + p.h / 2;
      if (step > 0) {
        if (s.state === 'wait') {
          s.timer -= step;
          if (s.timer <= 0) {
            let dx = pcx - N / 2, dz = pcz - N / 2; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
            s.berth = this.findWater(pcx + dx * 2.5, pcz + dz * 2.5, 1.3, 12) || { x: pcx + dx * 6, z: pcz + dz * 6 };
            const side = (Math.random() - 0.5) * 0.8;
            s.x = N / 2 + (dx * Math.cos(side) - dz * Math.sin(side)) * 110; s.z = N / 2 + (dz * Math.cos(side) + dx * Math.sin(side)) * 110;
            s.out = { x: N / 2 + dx * 115, z: N / 2 + dz * 115 };
            s.h = Math.atan2(s.berth.z - s.z, s.berth.x - s.x);
            s.state = 'in'; s.mesh.visible = true; s.v = 1.6;
          }
        } else if (s.state === 'in' || s.state === 'out') {
          const goal = s.state === 'in' ? s.berth : s.out;
          const d = Math.hypot(goal.x - s.x, goal.z - s.z);
          s.v = s.state === 'in' ? Math.max(0.25, Math.min(1.6, d * 0.12)) : Math.min(1.8, s.v + step * 0.15);
          const nearGoal = s.state === 'in' && d < 10;
          this.steer(s, step, nearGoal ? 1.0 : 3.2, goal);
          if (s.state === 'in' && d < 0.8) { s.state = 'dock'; s.timer = 14 + Math.random() * 10; }
          if (s.state === 'out' && d < 3) { s.state = 'wait'; s.timer = 20 + Math.random() * 25; s.mesh.visible = false; }
          this.wake(s.x, s.z, s.h, 1.6, 0.4, 3 * mul, s, dt);
        } else if (s.state === 'dock') {
          s.timer -= step;
          if (s.timer <= 0) { s.state = 'out'; s.v = 0.2; }
        }
      }
      s.mesh.position.set(s.x, Math.sin(t * 0.9 + s.phase) * 0.02, s.z);
      s.mesh.rotation.y = -s.h;
    }
    // ambient freighter: slow arc around the archipelago
    const f = this.ambientFreighter;
    if (f) {
      if (step > 0) f.a += step * 0.006;
      const x = N / 2 + Math.cos(f.a) * f.r, z = N / 2 + Math.sin(f.a) * f.r;
      f.mesh.position.set(x, Math.sin(t * 0.7) * 0.02, z);
      f.mesh.rotation.y = -(f.a + Math.PI / 2);
      if (step > 0) { f.wake = f.wake || 0; this.wake(x, z, f.a + Math.PI / 2, 1.6, 0.4, 2 * mul, f, dt); }
    }
    const c = this.cruise;
    if (c) {
      if (step > 0) c.a -= step * 0.009;
      c.x = N / 2 + Math.cos(c.a) * c.r; c.z = N / 2 + Math.sin(c.a) * c.r; c.h = c.a - Math.PI / 2;
      c.mesh.position.set(c.x, Math.sin(t * 0.6) * 0.03, c.z);
      c.mesh.rotation.y = -c.h;
      if (step > 0) { c.wake = c.wake || 0; this.wake(c.x, c.z, c.h, 2.4, 0.55, 2.5 * mul, c, dt); }
      const night = this.life.gfx.night;
      if (night > 0.1) {
        const g = this.life.lights, ch = Math.cos(c.h), sh = Math.sin(c.h);
        for (let k = -4; k <= 4; k++) g.add(c.x + ch * k * 0.45, 1.25, c.z + sh * k * 0.45, 0.16, 2.6, 2.2, 1.6, night * 0.7);
      }
    }
  }
}
