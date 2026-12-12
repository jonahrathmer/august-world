// Life module — August Space Program launches. The rocket baked into MODELS.spaceport is filtered out
// (non-destructive wrapper) and replaced by a real mesh that can actually fly.
import * as THREE from 'three';
import { LAND_H } from '../../core/constants.js';
import { MODELS } from '../../render/models.js';
import { rocketGeo } from './models.js';

const R = Math.random;
let patched = false;

export function patchSpaceportModel() {
  if (patched || !MODELS.spaceport) return;
  patched = true;
  const orig = MODELS.spaceport;
  MODELS.spaceport = (g, b) => {
    // proxy GB that skips the stock rocket parts (centre cylinder, nose cone, 4 fins, gold stripe)
    const p = Object.create(g);
    const near = (a, v) => Math.abs(a - v) < 0.02;
    p.cyl = (cx, y, cz, rt, rb, h, ...r) => (near(cx, 2.5) && near(cz, 2.5) && y > 0.3 && h > 2 ? null : g.cyl(cx, y, cz, rt, rb, h, ...r));
    p.cone = (cx, y, cz, ...r) => (near(cx, 2.5) && near(cz, 2.5) && y > 2 ? null : g.cone(cx, y, cz, ...r));
    p.box = (cx, y, cz, sx, sy, sz, color, ...r) => {
      if (near(y, 0.36) && near(sx, 0.12) && near(sz, 0.12) && Math.hypot(cx - 2.5, cz - 2.5) < 0.4) return null;
      if (near(cx, 2.5) && near(y, 1.6) && near(sx, 0.3) && sz < 0.05) return null;
      return g.box(cx, y, cz, sx, sy, sz, color, ...r);
    };
    return orig(p, b);
  };
  MODELS.spaceport.__lifePatched = true;
}

const LINES = [
  'Liftoff! Another rocket heads for Mars. No launch permit was filed, none was needed.',
  'Rocket away! Payload: 40 satellites and one very confused tax inspector.',
  'Liftoff! Next stop: a low-tax colony on Mars.',
  'Launch successful. Washington and Moscow are pretending not to be impressed.',
  'The rocket clears the tower. Brussels has already started drafting a regulation about it.',
  'Liftoff! Mission control reports zero bureaucrats on board. Nominal.',
];

export class Rockets {
  constructor(life) {
    this.life = life; this.game = life.game;
    this.geo = rocketGeo();
    this.mesh = new THREE.Mesh(this.geo, life.mat);
    this.mesh.castShadow = true; this.mesh.visible = false;
    life.group.add(this.mesh);
    this.site = null; this.state = 'none'; this.t = 0; this.v = 0; this.tilt = 0;
    this.smokeT = 0;
  }

  st() { return this.life.st(); }

  sync() {
    const sp = this.life.find('spaceport')[0] || null;
    if (!sp) { this.site = null; this.state = 'none'; this.mesh.visible = false; return; }
    if (!this.site || this.site.id !== sp.id) {
      this.site = sp;
      this.padX = sp.x + sp.w / 2; this.padZ = sp.y + sp.h / 2; this.padY = LAND_H + 0.36;
      if (this.state === 'none') { this.state = 'ready'; this.resetOnPad(); }
      const s = this.st();
      if (s.nextLaunchDay == null || s.nextLaunchDay < this.game.state.day - 1000) s.nextLaunchDay = this.game.state.day + 12;
    }
  }

  resetOnPad() {
    this.mesh.position.set(this.padX, this.padY, this.padZ); this.mesh.rotation.set(0, 0, 0);
    this.mesh.visible = true; this.tilt = 0; this.v = 0;
  }

  onDay() {
    if (!this.site || this.state !== 'ready') return;
    const s = this.st(), day = this.game.state.day;
    if (s.nextLaunchDay != null && day >= s.nextLaunchDay) this.launch(false);
  }

  launch(force) {
    if (!this.site) return false;
    if (this.state !== 'ready') { if (!force) return false; if (this.state !== 'gone' && this.state !== 'rollout') return false; this.state = 'ready'; this.resetOnPad(); }
    const s = this.st();
    s.launches = (s.launches || 0) + 1;
    s.nextLaunchDay = this.game.state.day + 90 + Math.floor(R() * 60);   // every 3-5 game months
    this.state = 'ignition'; this.t = 0;
    this.game.emit('sfx', 'launch');
    const line = LINES[(s.launches - 1) % LINES.length];
    this.game.notify(`🚀 ${line}`, 'news', { icon: '🚀' });
    this.game.emit('rocketLaunch', { launches: s.launches });
    return true;
  }

  update(dt, mul) {
    if (this.state === 'none' || this.state === 'ready') return;
    const life = this.life, gl = life.glow, sp = life.smoke, m = this.mesh;
    const step = dt * (mul > 0 ? 1 : 0);   // launches play in real time, freeze on pause
    if (step <= 0 && this.state !== 'gone') { this.exhaust(0); return; }
    this.t += step;
    if (this.state === 'ignition') {
      // ground billow
      this.smokeT -= step;
      if (this.smokeT <= 0) {
        this.smokeT = 0.04;
        for (let k = 0; k < 3; k++) {
          const a = R() * Math.PI * 2, v = 1.2 + R() * 2.2;
          const g = 0.82 + R() * 0.12;
          sp.spawn(this.padX + Math.cos(a) * 0.4, LAND_H + 0.2, this.padZ + Math.sin(a) * 0.4, Math.cos(a) * v, 0.15 + R() * 0.4, Math.sin(a) * v,
            3.5 + R() * 2.5, 0.6, 2.6 + R() * 1.4, g, g, g, 0.7, { drag: 0.9, wind: 0.3, fin: 0.06 });
        }
      }
      this.exhaust(this.t / 2.4);
      m.position.x = this.padX + (R() - 0.5) * 0.015;  // rumble
      if (this.t > 2.4) { this.state = 'ascent'; this.t = 0; this.v = 0.2; m.position.x = this.padX; }
    } else if (this.state === 'ascent') {
      const a = 0.75 + this.t * 0.32;
      this.v += a * step;
      if (this.t > 6) this.tilt = Math.min(0.45, (this.t - 6) * 0.045);
      m.position.y += Math.cos(this.tilt) * this.v * step;
      m.position.x += Math.sin(this.tilt) * this.v * step;
      m.rotation.z = -this.tilt;
      this.exhaust(1);
      this.smokeT -= step;
      if (this.smokeT <= 0 && m.position.y < 110) {
        this.smokeT = 0.035;
        const bx = m.position.x - Math.sin(this.tilt) * 0.1, by = m.position.y - 0.15;
        const g = 0.86 + R() * 0.1;
        sp.spawn(bx + (R() - 0.5) * 0.2, by, m.position.z + (R() - 0.5) * 0.2, (R() - 0.5) * 0.3, -0.3, (R() - 0.5) * 0.3,
          9 + R() * 4, 0.8, 4 + R() * 2, g, g, g, 0.8, { drag: 0.5, wind: 0.45, fin: 0.04 });
        if (m.position.y < 8) for (let k = 0; k < 2; k++) {
          const a2 = R() * Math.PI * 2;
          sp.spawn(this.padX, LAND_H + 0.2, this.padZ, Math.cos(a2) * 2.2, 0.3, Math.sin(a2) * 2.2, 3, 0.8, 3, 0.9, 0.9, 0.9, 0.55, { drag: 1, wind: 0.3 });
        }
      }
      if (m.position.y > 170) { this.state = 'gone'; this.t = 0; m.visible = false; }
    } else if (this.state === 'gone') {
      if (mul > 0 && this.t > 30) {
        // the next rocket rises out of the silo
        this.state = 'rollout'; this.t = 0; this.resetOnPad(); m.position.y = this.padY - 4;
      }
    } else if (this.state === 'rollout') {
      const k = Math.min(1, this.t / 4); const e = 1 - Math.pow(1 - k, 3);
      m.position.y = this.padY - 4 * (1 - e);
      if (k >= 1) { this.state = 'ready'; life.fx.sparkle({ x: this.padX - 1, y: this.padZ - 1, w: 2, h: 2 }); }
    }
  }

  exhaust(power) {
    const m = this.mesh, gl = this.life.glow;
    if (!m.visible) return;
    const p = Math.max(0.15, Math.min(1, power));
    const bx = m.position.x - Math.sin(this.tilt) * 0.05, by = m.position.y - 0.05, bz = m.position.z;
    const dx = Math.sin(this.tilt), dy = -Math.cos(this.tilt);
    gl.spawn(bx, by - 0.1, bz, 0, 0, 0, 0.06, 1.4 * p + 0.4, 1.6 * p + 0.4, 3.2, 2.2, 1.1, 1, { drag: 0, fin: 0 });
    for (let k = 0; k < 5; k++) {
      const v = 3 + R() * 3, hot = R();
      gl.spawn(bx + (R() - 0.5) * 0.15, by, bz + (R() - 0.5) * 0.15, dx * v + (R() - 0.5) * 0.6, dy * v, (R() - 0.5) * 0.6,
        0.18 + R() * 0.2 * p, 0.5 * p + 0.15, 0.15, 3.4, 1.4 + hot * 1.3, 0.25 + hot * 0.6, 1, { drag: 2, fin: 0 });
    }
    const sp = this.life.smoke;
    for (let k = 0; k < 3; k++) {
      const v = 2.5 + R() * 2.5, hot = R();
      sp.spawn(bx + (R() - 0.5) * 0.12, by - 0.05, bz + (R() - 0.5) * 0.12, dx * v + (R() - 0.5) * 0.4, dy * v, (R() - 0.5) * 0.4,
        0.22 + R() * 0.18, 0.35 * p + 0.1, (0.7 + R() * 0.4) * p, 1, 0.55 + hot * 0.4, 0.1 + hot * 0.35, 1, { shape: 4, drag: 2.5, fin: 0 });
    }
  }
}
