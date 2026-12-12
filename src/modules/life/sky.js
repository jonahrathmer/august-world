// Life module — the sky: airport traffic, high-altitude jets with contrails, seagull flocks, clouds.
import * as THREE from 'three';
import { N, T, LAND_H } from '../../core/constants.js';
import { planeGeo, gullGeo } from './models.js';
import { ParticlePool } from './particles.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ airport planes
class AirportPlane {
  constructor(sky, b, idx) {
    this.sky = sky; this.b = b;
    this.mesh = new THREE.Mesh(sky.planeGeo, sky.life.mat);
    this.mesh.castShadow = true;
    sky.life.group.add(this.mesh);
    this.phase = 'gone'; this.timer = 2 + idx * 12; this.u = 0; this.w = 0; this.alt = 0; this.v = 0;
    this.x = 0; this.z = 0; this.h = 0; this.pitch = 0; this.wps = null; this.wpi = 0;
    this.layout();
    this.mesh.visible = false;
  }
  layout() {
    const b = this.b, rot2 = (b.rot || 0) & 2;
    this.zR = b.y + (rot2 ? 0.8 : 3.2);
    this.apron = rot2 ? 1.0 : -1.0;           // lateral offset of the taxiway (towards terminal)
    this.x0 = b.x + 0.35; this.x1 = b.x + 5.65;
    this.dir = 1;
  }
  // runway-local -> world. u along runway (from the threshold in travel direction), w lateral
  wx(u) { return this.dir > 0 ? this.x0 + u : this.x1 - u; }
  dispose() { this.sky.life.group.remove(this.mesh); }

  update(dt) {
    const m = this.mesh;
    switch (this.phase) {
      case 'gone':
        this.timer -= dt; m.visible = false;
        if (this.timer <= 0) { this.layout(); this.dir = Math.random() < 0.5 ? 1 : -1; this.phase = 'approach'; this.u = -48; this.v = 3.4; }
        return;
      case 'approach': {
        this.u += this.v * dt;
        this.alt = Math.max(0, -this.u * 0.085);
        this.pitch = this.u < -2 ? 0.05 : 0.09;
        this.x = this.wx(this.u); this.z = this.zR; this.h = this.dir > 0 ? 0 : Math.PI;
        if (this.u >= 0.4) { this.phase = 'roll'; this.alt = 0; this.sky.life.puffAt(this.x, LAND_H + 0.05, this.z, 4, 0.8); }
        break;
      }
      case 'roll': {
        this.v = Math.max(0.35, this.v - 1.25 * dt);
        this.u += this.v * dt; this.pitch *= 0.9;
        this.x = this.wx(this.u);
        if (this.u >= 4.7) {
          this.phase = 'taxi'; this.v = 0.35;
          const zA = this.zR + this.apron;
          this.wps = [[this.wx(5.05), this.zR + this.apron * 0.5], [this.wx(4.6), zA], [this.wx(2.6), zA]];
          this.wpi = 0; this.next = 'park';
        }
        break;
      }
      case 'taxi': {
        const p = this.wps[this.wpi];
        const dx = p[0] - this.x, dz = p[1] - this.z, d = Math.hypot(dx, dz);
        if (d < 0.06) {
          this.wpi++;
          if (this.wpi >= this.wps.length) {
            this.phase = this.next; this.timer = 9 + Math.random() * 10;
            if (this.next === 'takeoff') { this.u = 0.6; this.v = 0.2; this.alt = 0; this.pitch = 0; this.timer = 1.2; }
          }
          break;
        }
        let da = Math.atan2(dz, dx) - this.h; da = Math.atan2(Math.sin(da), Math.cos(da));
        this.h += Math.max(-2.2 * dt, Math.min(2.2 * dt, da));
        const k = Math.abs(da) > 1.2 ? 0.25 : 1;
        this.x += Math.cos(this.h) * this.v * k * dt; this.z += Math.sin(this.h) * this.v * k * dt;
        break;
      }
      case 'park':
        this.timer -= dt;
        if (this.timer <= 0) {
          this.layout();
          // taxi back to the threshold for the opposite-direction take-off (whichever end is closer)
          const zA = this.zR + this.apron;
          const toLow = Math.abs(this.x - this.x0) < Math.abs(this.x - this.x1);
          this.dir = toLow ? 1 : -1;
          this.wps = [[this.wx(0.5), zA], [this.wx(0.1), this.zR + this.apron * 0.4], [this.wx(0.35), this.zR], [this.wx(0.6), this.zR]];
          this.wpi = 0; this.phase = 'taxi'; this.next = 'takeoff'; this.v = 0.35;
        }
        break;
      case 'takeoff': {
        if (this.timer > 0) { this.timer -= dt; break; }
        this.v = Math.min(4.2, this.v + 1.35 * dt);
        this.u += this.v * dt;
        const h0 = this.dir > 0 ? 0 : Math.PI; let da = h0 - this.h; da = Math.atan2(Math.sin(da), Math.cos(da)); this.h += da * Math.min(1, dt * 4);
        if (this.v > 2.6) { this.alt += (this.v - 2.4) * 0.22 * dt * 2; this.pitch = Math.min(0.2, this.pitch + dt * 0.25); }
        this.x = this.wx(this.u); this.z += (this.zR - this.z) * Math.min(1, dt * 3);
        if (this.u > 75) { this.phase = 'gone'; this.timer = 12 + Math.random() * 18; this.alt = 0; this.pitch = 0; this.v = 0; this.u = 0; }
        break;
      }
    }
    m.visible = true;
    m.position.set(this.x, LAND_H + 0.02 + this.alt, this.z);
    m.rotation.set(0, -this.h, this.pitch);
    const night = this.sky.life.gfx.night;
    if (night > 0.1 || this.alt > 0.5) {
      const g = this.sky.life.lights, ch = Math.cos(this.h), sh = Math.sin(this.h), y = LAND_H + 0.08 + this.alt;
      const blink = (this.sky.time * 1.3 % 1) < 0.12 ? 1 : 0;
      const a = Math.max(night, 0.25);
      g.add(this.x - sh * 0.44, y, this.z + ch * 0.44, 0.14, 0.3, 3, 0.6, a);
      g.add(this.x + sh * 0.44, y, this.z - ch * 0.44, 0.14, 3, 0.3, 0.3, a);
      if (blink) g.add(this.x - ch * 0.4, y + 0.08, this.z - sh * 0.4, 0.3, 3, 3, 3, 1);
      if (night > 0.2 && this.alt < 3) g.add(this.x + ch * 0.55, y - 0.02, this.z + sh * 0.55, 0.35, 2.4, 2.2, 1.8, night);
    }
  }
}

// ------------------------------------------------------------------ high-altitude jets
class Jet {
  constructor(sky) {
    this.sky = sky; this.active = false; this.timer = 6 + Math.random() * 10;
    this.mesh = new THREE.Mesh(sky.planeGeo, sky.life.mat);
    this.mesh.scale.setScalar(0.8); this.mesh.visible = false;
    sky.life.group.add(this.mesh);
    this.trail = 0;
  }
  start() {
    const a = Math.random() * Math.PI * 2, off = (Math.random() - 0.5) * 70;
    const R = 120;
    this.sx = N / 2 + Math.cos(a) * R - Math.sin(a) * off; this.sz = N / 2 + Math.sin(a) * R + Math.cos(a) * off;
    this.ex = N / 2 - Math.cos(a) * R - Math.sin(a) * off; this.ez = N / 2 - Math.sin(a) * R + Math.cos(a) * off;
    this.len = Math.hypot(this.ex - this.sx, this.ez - this.sz); this.s = 0;
    this.h = Math.atan2(this.ez - this.sz, this.ex - this.sx);
    this.alt = 23 + Math.random() * 6; this.v = 8 + Math.random() * 3;
    this.active = true; this.mesh.visible = true;
  }
  update(dt, mul) {
    if (!this.active) {
      this.timer -= dt * Math.max(0.4, mul);
      if (this.timer <= 0) this.start();
      return;
    }
    this.s += this.v * dt;
    const k = this.s / this.len;
    const x = this.sx + (this.ex - this.sx) * k, z = this.sz + (this.ez - this.sz) * k, y = this.alt;
    this.mesh.position.set(x, y, z); this.mesh.rotation.set(0, -this.h, 0);
    const ch = Math.cos(this.h), sh = Math.sin(this.h);
    this.trail -= dt;
    const sp = this.sky.life.smoke;
    if (this.trail <= 0 && sp.free > 300) {
      this.trail = 0.07;
      for (const s of [-1, 1]) sp.spawn(x - ch * 0.3 - sh * 0.14 * s, y + 0.03, z - sh * 0.3 + ch * 0.14 * s, 0, 0, 0,
        9, 0.18, 1.5, 1, 1, 1, 0.5, { fin: 0.02, drag: 0, wind: 0.15, shape: 2, spin: 0 });
    }
    const night = this.sky.life.gfx.night;
    if (night > 0.1 && (this.sky.time * 1.1 % 1) < 0.1) this.sky.life.lights.add(x, y, z, 0.5, 3, 3, 3, 1);
    if (this.s >= this.len) { this.active = false; this.mesh.visible = false; this.timer = 25 + Math.random() * 35; }
  }
}

// ------------------------------------------------------------------ seagulls
const MAXG = 48;
class Gulls {
  constructor(sky) {
    this.sky = sky; this.game = sky.game;
    this.mesh = new THREE.InstancedMesh(gullGeo(), sky.life.mat, MAXG);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.count = 0;
    sky.life.group.add(this.mesh);
    this.flocks = []; this.beaches = [];
    this.scanT = 0;
  }
  scan() {
    const w = this.game.world; const out = [];
    for (let y = 2; y < N - 2; y += 2) for (let x = 2; x < N - 2; x += 2) {
      const i = y * N + x; if (w.terrain[i] !== T.SAND) continue;
      if (w.t(x + 1, y) === T.WATER || w.t(x - 1, y) === T.WATER || w.t(x, y + 1) === T.WATER || w.t(x, y - 1) === T.WATER) out.push([x + 0.5, y + 0.5]);
    }
    this.beaches = out;
    if (!this.flocks.length && out.length) {
      for (let f = 0; f < 5; f++) {
        const p = this.pickBeach();
        const fl = { cx: p[0], cz: p[1], tx: p[0], tz: p[1], moveT: 20 + Math.random() * 40, birds: [] };
        const n = 6 + ((Math.random() * 5) | 0);
        for (let k = 0; k < n; k++) fl.birds.push({ r: 0.8 + Math.random() * 2.2, w: (0.35 + Math.random() * 0.35) * (Math.random() < 0.5 ? -1 : 1), a: Math.random() * 6.28, y: 1.1 + Math.random() * 1.6, ph: Math.random() * 6.28 });
        this.flocks.push(fl);
      }
    }
  }
  pickBeach() {
    const B = this.beaches; if (!B.length) return [N / 2, N / 2];
    // favour beaches near the action (camera / capital)
    const rig = this.sky.life.gfx.rig;
    let best = B[(Math.random() * B.length) | 0];
    for (let k = 0; k < 4; k++) { const c = B[(Math.random() * B.length) | 0]; if (Math.hypot(c[0] - rig.tx, c[1] - rig.tz) < Math.hypot(best[0] - rig.tx, best[1] - rig.tz)) best = c; }
    return best;
  }
  update(dt, t) {
    this.scanT -= dt; if (this.scanT <= 0) { this.scanT = 45; this.scan(); }
    const night = this.sky.life.gfx.night;
    const e = this.mesh.instanceMatrix.array; let n = 0;
    if (night < 0.6) {
      for (const f of this.flocks) {
        f.moveT -= dt;
        if (f.moveT <= 0) { f.moveT = 30 + Math.random() * 50; const p = this.pickBeach(); f.tx = p[0]; f.tz = p[1]; }
        const k = Math.min(1, dt * 0.15); f.cx += (f.tx - f.cx) * k; f.cz += (f.tz - f.cz) * k;
        for (const b of f.birds) {
          if (n >= MAXG) break;
          b.a += b.w * dt;
          const x = f.cx + Math.cos(b.a) * b.r, z = f.cz + Math.sin(b.a) * b.r * 0.8;
          const y = LAND_H + b.y + Math.sin(t * 0.7 + b.ph) * 0.25;
          // tangent heading
          const hx = -Math.sin(b.a) * Math.sign(b.w), hz = Math.cos(b.a) * 0.8 * Math.sign(b.w);
          const l = Math.hypot(hx, hz); const cx = hx / l, cz = hz / l;
          const glide = Math.sin(t * 0.6 + b.ph) > 0.2;
          const sy = glide ? 0.9 : Math.sin(t * 11 + b.ph) * 1.2;
          const s = 1.15, o = n * 16;
          e[o] = cx * s; e[o + 1] = 0; e[o + 2] = cz * s; e[o + 3] = 0;
          e[o + 4] = 0; e[o + 5] = sy * s; e[o + 6] = 0; e[o + 7] = 0;
          e[o + 8] = -cz * s; e[o + 9] = 0; e[o + 10] = cx * s; e[o + 11] = 0;
          e[o + 12] = x; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1;
          n++;
        }
      }
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ clouds
class Clouds {
  constructor(sky) {
    this.sky = sky;
    this.pool = new ParticlePool(sky.life.gfx, { capacity: 240, renderOrder: 4 });
    this.clouds = [];
    for (let c = 0; c < 18; c++) {
      const cl = { x: -60 + Math.random() * 250, z: -60 + Math.random() * 250, y: 25 + Math.random() * 9, puffs: [], sc: 0.8 + Math.random() * 0.7 };
      const n = 8 + ((Math.random() * 6) | 0);
      for (let k = 0; k < n; k++) {
        const ox = (Math.random() - 0.5) * 9 * cl.sc, oz = (Math.random() - 0.5) * 5 * cl.sc;
        const core = 1 - Math.min(1, Math.hypot(ox / (4.5 * cl.sc), oz / (2.5 * cl.sc)));
        const oy = core * 1.8 * cl.sc + Math.random() * 0.6;
        cl.puffs.push({ ox, oy, oz, s: (3 + core * 3.5 + Math.random() * 1.5) * cl.sc, shade: 0.78 + Math.min(1, oy / 2.2) * 0.22, rot: Math.random() * 6.28 });
      }
      this.clouds.push(cl);
    }
    this.light = this.pool.uniforms.uLight.value;
  }
  update(dt) {
    const life = this.sky.life, gfx = life.gfx, cam = gfx.camera.position, rig = gfx.rig;
    const wx = life.wind.x * 1.2, wz = life.wind.z * 1.2;
    const p = this.pool, P = p.aPos.array, Cc = p.aCol.array, S = p.aSR.array;
    // clouds only read as clouds from far away; at play distances they would just haze the city
    const zoomFade = smooth(48, 120, rig.dist);
    let n = 0;
    for (const cl of this.clouds) {
      cl.x += wx * dt; cl.z += wz * dt;
      if (cl.x > 200) cl.x -= 270; if (cl.x < -70) cl.x += 270;
      if (cl.z > 200) cl.z -= 270; if (cl.z < -70) cl.z += 270;
      for (const pf of cl.puffs) {
        if (n >= p.cap) break;
        const x = cl.x + pf.ox, y = cl.y + pf.oy, z = cl.z + pf.oz;
        const d = Math.hypot(x - cam.x, y - cam.y, z - cam.z);
        const a = 0.62 * smooth(pf.s * 0.6, pf.s * 2.6, d) * zoomFade;
        P[n * 3] = x; P[n * 3 + 1] = y; P[n * 3 + 2] = z;
        Cc[n * 4] = pf.shade; Cc[n * 4 + 1] = pf.shade; Cc[n * 4 + 2] = Math.min(1, pf.shade + 0.04); Cc[n * 4 + 3] = a;
        S[n * 3] = pf.s; S[n * 3 + 1] = pf.rot; S[n * 3 + 2] = 0;
        n++;
      }
    }
    p.geo.instanceCount = n;
    p.aPos.needsUpdate = true; p.aCol.needsUpdate = true; p.aSR.needsUpdate = true;
    // tint by time of day: white noon, peach at golden hour, deep blue at night
    const night = gfx.night, sunY = gfx.sunDir.y;
    const golden = Math.max(0, 1 - Math.abs(sunY - 0.1) / 0.25) * (sunY > -0.1 ? 1 : 0);
    this.light.setRGB(1, 1 - golden * 0.18, 1 - golden * 0.32);
    this.light.lerp(_night, night * 0.85);
  }
}
const _night = new THREE.Color(0.13, 0.16, 0.26);

export class Sky {
  constructor(life) {
    this.life = life; this.game = life.game; this.time = 0;
    this.planeGeo = planeGeo();
    this.planes = new Map(); // airport building id -> AirportPlane
    this.jets = [new Jet(this), new Jet(this)];
    this.jets[1].timer = 30 + Math.random() * 20;
    this.gulls = new Gulls(this);
    this.clouds = new Clouds(this);
  }
  syncAirports() {
    const aps = this.life.find('airport');
    const ids = new Set(aps.map(b => b.id));
    for (const [id, p] of this.planes) if (!ids.has(id)) { p.dispose(); this.planes.delete(id); }
    aps.forEach((b, i) => { if (!this.planes.has(b.id) && this.planes.size < 4) this.planes.set(b.id, new AirportPlane(this, b, i)); });
  }
  update(dt, t, mul) {
    this.time += dt;
    const step = dt * mul;
    if (step > 0) {
      for (const p of this.planes.values()) p.update(Math.min(step, 0.1));
      for (const j of this.jets) j.update(dt, mul);
      this.gulls.update(dt, t);
    } else {
      // keep lights / visuals stable while paused
      for (const p of this.planes.values()) p.update(0);
    }
    this.clouds.update(dt);
  }
}
