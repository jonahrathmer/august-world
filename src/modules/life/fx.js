// Life module — visual effects: construction dust & sparkles, demolition, fireworks, confetti,
// explosions, smoke columns, chimney smoke/steam. All built on the two shared particle pools:
//   life.smoke (alpha-blended puffs/dots/confetti) and life.glow (additive, HDR -> bloom).
import * as THREE from 'three';
import { N, LAND_H } from '../../core/constants.js';
import { BUILDINGS } from '../../core/catalog.js';

const R = Math.random;
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const FW = [0xffd23f, 0xff3b3b, 0x3bff7a, 0x3b8bff, 0xc45bff, 0x3bfff0, 0xff5fc8, 0xffffff, 0xff8a1f].map(lin);
const GOLD = lin(0xffc65a);
const FIRE = [[1, 0.92, 0.55], [1, 0.5, 0.08], [0.75, 0.16, 0.03]];
const CONF = [0xe74c3c, 0xf1c40f, 0x2ecc71, 0x3498db, 0x9b59b6, 0xff6fb5, 0xffffff, 0xe8b931, 0x1abc9c].map(lin);

export class FX {
  constructor(life) {
    this.life = life; this.game = life.game;
    this.emitters = [];
    this.chimneys = [];
    this.lastPop = 0; this.popBudget = 0;
  }

  // ------------------------------------------------------------ helpers
  center(o) {
    if (o && Number.isFinite(o.x) && Number.isFinite(o.y)) return { x: o.x + (o.w || 1) / 2, z: o.y + (o.h || 1) / 2, w: o.w || 1, h: o.h || 1 };
    const cap = this.life.capital();
    return cap ? { x: cap.x + cap.w / 2, z: cap.y + cap.h / 2, w: cap.w, h: cap.h } : { x: N / 2, z: N / 2, w: 2, h: 2 };
  }
  ground(x, z) { const t = this.game.terrain; const h = t ? t.terrainHeight(x, z) : LAND_H; return Math.max(LAND_H, h); }
  get night() { return this.life.gfx.night; }

  handle(e) {
    if (!e || !e.type) return;
    switch (e.type) {
      case 'build': return this.build(e);
      case 'dust': case 'demolish': return this.dust(e);
      case 'fireworks': return this.fireworks(e);
      case 'confetti': return this.confetti(e);
      case 'explosion': case 'nuke': case 'disaster': return this.explosion(e);
      case 'smoke': case 'fire': return this.smokeColumn(e);
      case 'sparkle': case 'upgrade': return this.sparkle(e);
      case 'launch': case 'rocket': return this.life.rockets && this.life.rockets.launch(true);
    }
  }

  // ------------------------------------------------------------ build / dust
  build(e) {
    const c = this.center(e); const y = this.ground(c.x, c.z);
    const sp = this.life.smoke, gl = this.life.glow;
    const per = 2 * (c.w + c.h), n = Math.min(40, 8 + per * 3);
    for (let k = 0; k < n; k++) {
      // around the footprint perimeter, blowing outward
      const a = k / n * Math.PI * 2 + R() * 0.3;
      const ex = Math.cos(a) * c.w * 0.55, ez = Math.sin(a) * c.h * 0.55;
      const s = 0.5 + R() * 0.6;
      sp.spawn(c.x + ex, y + 0.08 + R() * 0.1, c.z + ez, Math.cos(a) * (0.5 + R() * 0.8), 0.25 + R() * 0.35, Math.sin(a) * (0.5 + R() * 0.8),
        1.3 + R() * 0.8, 0.25 * s + 0.1 * c.w, (0.9 + 0.25 * c.w) * s, 0.86, 0.8, 0.68, 0.7, { drag: 1.6, wind: 0.3, fin: 0.04 });
    }
    const m = Math.min(70, 14 + c.w * c.h * 6);
    const I = 2.2 + this.night * 1.6;
    for (let k = 0; k < m; k++) {
      gl.spawn(c.x + (R() - 0.5) * c.w, y + 0.1 + R() * 0.4, c.z + (R() - 0.5) * c.h, (R() - 0.5) * 0.4, 0.9 + R() * 1.6, (R() - 0.5) * 0.4,
        1.0 + R() * 0.9, 0.16, 0.04, GOLD[0] * I, GOLD[1] * I, GOLD[2] * I, 1, { drag: 1.2, flicker: 0.6, fin: 0 });
    }
  }

  dust(e) {
    const c = this.center(e); const y = this.ground(c.x, c.z);
    const sp = this.life.smoke;
    const n = Math.min(50, 16 + c.w * c.h * 6);
    for (let k = 0; k < n; k++) {
      const a = R() * Math.PI * 2, r = R() * 0.5 * c.w;
      const g = 0.5 + R() * 0.15;
      sp.spawn(c.x + Math.cos(a) * r, y + 0.1 + R() * 0.3, c.z + Math.sin(a) * r, Math.cos(a) * (0.4 + R()), 0.4 + R() * 0.7, Math.sin(a) * (0.4 + R()),
        2 + R() * 1.5, 0.35 + 0.1 * c.w, (1.4 + 0.3 * c.w) * (0.7 + R() * 0.6), g + 0.08, g + 0.03, g - 0.05, 0.75, { drag: 1.3, wind: 0.5, fin: 0.03 });
    }
    // flying debris chunks
    for (let k = 0; k < 14; k++) {
      const a = R() * Math.PI * 2;
      const g = 0.25 + R() * 0.2;
      sp.spawn(c.x, y + 0.2, c.z, Math.cos(a) * (0.8 + R() * 1.4), 1.5 + R() * 2, Math.sin(a) * (0.8 + R() * 1.4),
        1.2 + R() * 0.6, 0.07, 0.07, g + 0.1, g, g - 0.05, 1, { shape: 1, grav: 7, drag: 0.4, spin: (R() - 0.5) * 14, fin: 0 });
    }
  }

  sparkle(e) {
    const c = this.center(e); const y = this.ground(c.x, c.z);
    const gl = this.life.glow, I = 2 + this.night * 1.5;
    for (let k = 0; k < 10; k++) gl.spawn(c.x + (R() - 0.5) * c.w, y + 0.3 + R() * 0.5, c.z + (R() - 0.5) * c.h, 0, 0.8 + R(), 0,
      0.9 + R() * 0.5, 0.14, 0.03, GOLD[0] * I, GOLD[1] * I, GOLD[2] * I, 1, { drag: 1, flicker: 0.6, fin: 0 });
  }

  // small rate-limited puff for zone growth
  growPuff(b, sparkle = false) {
    const now = performance.now();
    this.popBudget = Math.min(6, this.popBudget + (now - this.lastPop) / 250); this.lastPop = now;
    if (this.popBudget < 1) return;
    const rig = this.life.gfx.rig;
    if (Math.abs(b.x - rig.tx) > rig.dist + 10 || Math.abs(b.y - rig.tz) > rig.dist + 10 || rig.dist > 120) return;
    this.popBudget -= 1;
    const sp = this.life.smoke, x = b.x + 0.5, z = b.y + 0.5, y = LAND_H + 0.05;
    for (let k = 0; k < 7; k++) {
      const a = k / 7 * Math.PI * 2;
      sp.spawn(x + Math.cos(a) * 0.35, y, z + Math.sin(a) * 0.35, Math.cos(a) * 0.5, 0.2, Math.sin(a) * 0.5, 0.9 + R() * 0.4, 0.15, 0.55, 0.9, 0.86, 0.76, 0.6, { drag: 2, wind: 0.2 });
    }
    if (!sparkle) return;
    const gl = this.life.glow, I = 1.1 + this.night * 1.2;
    for (let k = 0; k < 4; k++) gl.spawn(x + (R() - 0.5) * 0.6, y + 0.3 + R() * 0.3, z + (R() - 0.5) * 0.6, 0, 0.7 + R() * 0.6, 0, 0.8, 0.1, 0.02, GOLD[0] * I, GOLD[1] * I, GOLD[2] * I, 1, { drag: 1, flicker: 0.5, fin: 0 });
  }

  puffAt(x, y, z, n = 4, size = 0.6, grey = 0.85) {
    const sp = this.life.smoke;
    for (let k = 0; k < n; k++) sp.spawn(x + (R() - 0.5) * 0.2, y, z + (R() - 0.5) * 0.2, (R() - 0.5) * 0.6, 0.15, (R() - 0.5) * 0.6, 1 + R() * 0.5, size * 0.3, size, grey, grey, grey, 0.5, { drag: 1.5, wind: 0.3 });
  }

  // ------------------------------------------------------------ fireworks
  fireworks(e) {
    const c = this.center(e);
    const count = Math.min(40, e.count || 14);
    const dur = e.duration || 5.5;
    const cols = this.nationColors();
    let t = 0, launched = 0;
    const spread = e.spread || 4.5;
    this.emitters.push({
      update: (dt) => {
        t += dt;
        while (launched < count && t >= (launched / count) * dur) {
          launched++;
          this.shell(c.x + (R() - 0.5) * spread * 2, c.z + (R() - 0.5) * spread * 2, cols);
        }
        return launched < count;
      },
    });
  }

  nationColors() {
    const out = [];
    try { for (const h of this.game.state.nation.colors || []) out.push(lin(h)); } catch {}
    return out;
  }

  shell(x, z, natCols) {
    const y0 = this.ground(x, z);
    let px = x, py = y0 + 0.2, pz = z, vx = (R() - 0.5) * 0.8, vz = (R() - 0.5) * 0.8, vy = 10.5 + R() * 3.5;
    let trail = 0;
    const gl = this.life.glow;
    this.emitters.push({
      update: (dt) => {
        vy -= 6.5 * dt; px += vx * dt; py += vy * dt; pz += vz * dt;
        trail -= dt;
        if (trail <= 0) { trail = 0.016; gl.spawn(px, py, pz, (R() - 0.5) * 0.3, -0.5, (R() - 0.5) * 0.3, 0.45 + R() * 0.25, 0.13, 0.03, 2.4, 1.6, 0.7, 0.9, { drag: 1, flicker: 0.5, fin: 0 }); }
        if (vy <= 1.2) { this.burst(px, py, pz, natCols); return false; }
        return true;
      },
    });
  }

  burst(x, y, z, natCols) {
    const gl = this.life.glow;
    const I = 2.0 + this.night * 1.5;
    const kind = R();
    const c1 = natCols.length && R() < 0.25 ? natCols[(R() * natCols.length) | 0] : FW[(R() * FW.length) | 0];
    const c2 = natCols.length > 1 && R() < 0.5 ? natCols[(R() * natCols.length) | 0] : FW[(R() * FW.length) | 0];
    // flash
    gl.spawn(x, y, z, 0, 0, 0, 0.18, 1.6, 2.6, c1[0] * 1.2 + 0.25, c1[1] * 1.2 + 0.25, c1[2] * 1.2 + 0.25, 0.55, { drag: 0, fin: 0 });
    const budget = Math.min(120, gl.free - 50); if (budget <= 0) return;
    if (kind < 0.42) {                // peony / two-tone chrysanthemum
      const n = budget, sp = 4.4 + R() * 1.4;
      for (let k = 0; k < n; k++) {
        const u = R() * 2 - 1, th = R() * Math.PI * 2, r = Math.sqrt(1 - u * u), v = sp * (0.85 + R() * 0.15);
        const c = k & 1 ? c1 : c2;
        gl.spawn(x, y, z, r * Math.cos(th) * v, u * v, r * Math.sin(th) * v, 1.6 + R() * 0.8, 0.22, 0.05, c[0] * I, c[1] * I, c[2] * I, 1, { drag: 1.35, grav: 1.5, fin: 0, flicker: 0.1 });
      }
    } else if (kind < 0.62) {         // golden willow
      const n = Math.min(budget, 100);
      for (let k = 0; k < n; k++) {
        const u = R() * 2 - 1, th = R() * Math.PI * 2, r = Math.sqrt(1 - u * u), v = 3.6 + R() * 0.8;
        gl.spawn(x, y, z, r * Math.cos(th) * v, u * v + 0.5, r * Math.sin(th) * v, 2.6 + R() * 0.9, 0.19, 0.05, GOLD[0] * I, GOLD[1] * I * 0.9, GOLD[2] * I * 0.6, 1, { drag: 1.7, grav: 2.4, fin: 0, flicker: 0.35 });
      }
    } else if (kind < 0.8) {          // ring (random tilt)
      const n = Math.min(budget, 80), tilt = R() * 1.2, yaw = R() * Math.PI * 2, v = 5 + R();
      const ct = Math.cos(tilt), st = Math.sin(tilt), cy = Math.cos(yaw), sy = Math.sin(yaw);
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2, rx = Math.cos(a), rz = Math.sin(a);
        const ty = rz * st, tz = rz * ct;
        const fx = rx * cy - tz * sy, fz = rx * sy + tz * cy;
        gl.spawn(x, y, z, fx * v, ty * v, fz * v, 1.6 + R() * 0.4, 0.22, 0.05, c1[0] * I, c1[1] * I, c1[2] * I, 1, { drag: 1.3, grav: 1.2, fin: 0 });
      }
      for (let k = 0; k < 25; k++) {
        const u = R() * 2 - 1, th = R() * Math.PI * 2, r = Math.sqrt(1 - u * u);
        gl.spawn(x, y, z, r * Math.cos(th) * 1.2, u * 1.2, r * Math.sin(th) * 1.2, 1.2, 0.14, 0.04, c2[0] * I, c2[1] * I, c2[2] * I, 1, { drag: 1.2, grav: 1, fin: 0 });
      }
    } else {                          // glitter / strobe crossette
      const n = Math.min(budget, 110);
      for (let k = 0; k < n; k++) {
        const u = R() * 2 - 1, th = R() * Math.PI * 2, r = Math.sqrt(1 - u * u), v = 4 + R() * 1.8;
        const w = k % 3 ? 1.3 : 0.6;
        gl.spawn(x, y, z, r * Math.cos(th) * v, u * v, r * Math.sin(th) * v, 1.8 + R() * 0.8, 0.2, 0.06, w * I, w * I, (k % 3 ? 1.1 : 1.6) * I, 1, { drag: 1.5, grav: 1.6, fin: 0, flicker: 0.85 });
      }
    }
    // a whiff of smoke left in the sky
    const sp = this.life.smoke;
    for (let k = 0; k < 3; k++) sp.spawn(x + (R() - 0.5), y, z + (R() - 0.5), 0, 0.05, 0, 4, 1, 3, 0.6, 0.6, 0.62, 0.12, { drag: 0.5, wind: 0.6, fin: 0.2 });
  }

  // ------------------------------------------------------------ confetti
  confetti(e) {
    const c = this.center(e); const y = this.ground(c.x, c.z);
    const sp = this.life.smoke;
    const n = Math.min(e.count || 220, sp.free - 100);
    for (let k = 0; k < n; k++) {
      const a = R() * Math.PI * 2, r = R() * 1.2;
      const col = CONF[(R() * CONF.length) | 0];
      sp.spawn(c.x + Math.cos(a) * r * 0.4, y + 1.2 + R() * 1.6, c.z + Math.sin(a) * r * 0.4,
        Math.cos(a) * (0.8 + R() * 1.8), 2.2 + R() * 2.5, Math.sin(a) * (0.8 + R() * 1.8),
        4 + R() * 2.5, 0.085, 0.085, col[0], col[1], col[2], 1, { shape: 1, grav: 1.4, drag: 2.0, wind: 0.5, spin: (R() < 0.5 ? -1 : 1) * (5 + R() * 8), fin: 0 });
    }
    this.sparkle({ x: c.x - c.w / 2, y: c.z - c.h / 2, w: c.w, h: c.h });
  }

  // ------------------------------------------------------------ explosion & smoke
  explosion(e) {
    const c = this.center(e); const y = this.ground(c.x, c.z);
    const big = e.size || (e.type === 'nuke' ? 3 : 1);
    const gl = this.life.glow, sp = this.life.smoke;
    gl.spawn(c.x, y + 0.6 * big, c.z, 0, 0, 0, 0.3, 3 * big, 6 * big, 4, 3, 1.8, 1, { drag: 0, fin: 0 });
    for (let k = 0; k < 34 * big; k++) {        // fireball: self-lit puffs, white-hot core -> orange -> red
      const u = R() * 0.9 + 0.1, th = R() * Math.PI * 2, r = Math.sqrt(1 - u * u), v = (0.8 + R() * 2.2) * Math.sqrt(big);
      const hot = R();
      const col = hot < 0.3 ? FIRE[0] : hot < 0.75 ? FIRE[1] : FIRE[2];
      sp.spawn(c.x + (R() - 0.5) * 0.3, y + 0.15 + R() * 0.3, c.z + (R() - 0.5) * 0.3, r * Math.cos(th) * v, u * v * 1.3, r * Math.sin(th) * v,
        0.7 + R() * 0.7, (0.5 + R() * 0.4) * big, (1.7 + R() * 0.9) * big, col[0], col[1], col[2], 1, { shape: 4, drag: 2.4, grav: -1.1, fin: 0.03 });
    }
    for (let k = 0; k < 10 * big; k++) {        // bloom glow at night
      const th = R() * Math.PI * 2, v = R() * 1.5;
      gl.spawn(c.x, y + 0.4, c.z, Math.cos(th) * v, 0.8 + R(), Math.sin(th) * v, 0.6 + R() * 0.4, 1 * big, 2.2 * big, 2.2, 0.9, 0.2, 0.6, { drag: 2, fin: 0 });
    }
    for (let k = 0; k < 24 * big; k++) {        // embers / debris
      const th = R() * Math.PI * 2, v = 2 + R() * 4;
      gl.spawn(c.x, y + 0.3, c.z, Math.cos(th) * v * 0.6, 3 + R() * 4, Math.sin(th) * v * 0.6, 1.2 + R() * 0.8, 0.1, 0.05, 3, 1.4, 0.3, 1, { grav: 8, drag: 0.5, flicker: 0.4, fin: 0 });
    }
    for (let k = 0; k < 36 * big; k++) {        // black smoke
      const th = R() * Math.PI * 2, v = R() * 1.2;
      const g = 0.12 + R() * 0.12;
      sp.spawn(c.x + Math.cos(th) * 0.3, y + 0.3 + R() * 0.8 * big, c.z + Math.sin(th) * 0.3, Math.cos(th) * v, 0.8 + R() * 1.4, Math.sin(th) * v,
        4 + R() * 3, 0.8 * big, (2.8 + R() * 1.8) * big, g, g * 0.95, g * 0.9, 1, { drag: 1, wind: 0.6, fin: 0.12 });
    }
    // shockwave dust ring
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2;
      sp.spawn(c.x, y + 0.1, c.z, Math.cos(a) * 3 * big, 0.2, Math.sin(a) * 3 * big, 1.4, 0.4 * big, 1.4 * big, 0.7, 0.64, 0.55, 0.55, { drag: 2.2, fin: 0.02 });
    }
    this.smokeColumn({ x: c.x - 0.5, y: c.z - 0.5, duration: e.duration || 6, dark: true, size: big });
  }

  smokeColumn(e) {
    const c = this.center(e); const y = this.ground(c.x, c.z) + 0.2;
    const dur = e.duration || 8, size = e.size || 1, dark = e.dark !== false;
    let t = 0, acc = 0;
    const sp = this.life.smoke, gl = this.life.glow;
    this.emitters.push({
      update: (dt) => {
        t += dt; acc += dt * 9 * Math.sqrt(size);
        const fade = 1 - Math.max(0, (t - dur * 0.7) / (dur * 0.3));
        while (acc >= 1) {
          acc -= 1;
          const g = dark ? 0.14 + R() * 0.12 : 0.6 + R() * 0.2;
          sp.spawn(c.x + (R() - 0.5) * 0.5 * c.w, y, c.z + (R() - 0.5) * 0.5 * c.h, (R() - 0.5) * 0.3, 1 + R() * 0.8, (R() - 0.5) * 0.3,
            5 + R() * 2.5, 0.6 * size, (2.8 + R() * 1.2) * size, g, g * 0.96, g * 0.92, 0.85 * fade, { drag: 0.6, wind: 0.8, fin: 0.1 });
          if (dark && R() < 0.6) sp.spawn(c.x + (R() - 0.5) * 0.5, y - 0.1, c.z + (R() - 0.5) * 0.5, 0, 0.7 + R() * 0.6, 0, 0.45 + R() * 0.3, 0.35 * size, 0.6 * size, 1, 0.45 + R() * 0.3, 0.06, fade, { shape: 4, drag: 1, fin: 0.05 });
        }
        return t < dur;
      },
    });
  }

  // ------------------------------------------------------------ chimneys
  rebuildChimneys() {
    const out = [];
    const S = this.game.state; if (!S) return;
    for (const b of Object.values(S.buildings)) {
      if (b.destroyed || b.abandoned) continue;
      const def = BUILDINGS[b.type]; if (!def) continue;
      const pts = [];
      if (def.id === 'ind' && b.level === 2) pts.push([0.85, 1.18, 0.25, 0, 0.6]);
      else if (def.id === 'ind' && b.level === 1 && b.variant % 3 === 0) pts.push([0.8, 0.42, 0.3, 2, 0.35]);
      else if (def.model === 'gas') { pts.push([2.4, 2.5, 0.6, 0, 1.0]); pts.push([0.5, 1.42, 0.6, 1, 1.0]); pts.push([1.2, 1.42, 0.6, 1, 1.0]); }
      else if (def.model === 'nuclear') pts.push([1.0, 2.62, 1.0, 1, 1.6]);
      else continue;
      const rot = b.w === b.h ? (b.rot || 0) : ((b.rot || 0) & 2);
      const th = -rot * Math.PI / 2, ct = Math.cos(th), st = Math.sin(th);
      for (const [lx, ly, lz, kind, scale] of pts) {
        const dx = lx - b.w / 2, dz = lz - b.h / 2;
        const rx = dx * ct + dz * st, rz = -dx * st + dz * ct;
        out.push({ x: b.x + b.w / 2 + rx, y: LAND_H + ly, z: b.y + b.h / 2 + rz, kind, scale, acc: R(), b });
      }
    }
    this.chimneys = out;
  }

  updateChimneys(dt, mul) {
    if (mul <= 0) return;
    const sp = this.life.smoke; const rig = this.life.gfx.rig;
    const range = rig.dist * 1.5 + 25;
    const busy = sp.free < 600;
    let n = 0;
    for (const c of this.chimneys) {
      if (Math.abs(c.x - rig.tx) > range || Math.abs(c.z - rig.tz) > range) continue;
      if (++n > 90) break;
      if (c.b.powered === false && c.kind !== 1) continue;
      const rate = (c.kind === 1 ? 2.2 : c.kind === 2 ? 1.2 : 2.6) * Math.min(2, 0.6 + mul * 0.5) * (busy ? 0.3 : 1);
      c.acc += dt * rate;
      if (c.acc < 1) continue;
      c.acc -= 1;
      const s = c.scale;
      if (c.kind === 1) {      // white steam
        sp.spawn(c.x + (R() - 0.5) * 0.2 * s, c.y, c.z + (R() - 0.5) * 0.2 * s, (R() - 0.5) * 0.1, 0.55 + R() * 0.3, (R() - 0.5) * 0.1,
          4 + R() * 2, 0.45 * s, 2.0 * s, 0.97, 0.97, 0.98, 0.6, { drag: 0.4, wind: 0.7, fin: 0.15 });
      } else {
        const g = c.kind === 2 ? 0.7 : 0.42 + R() * 0.12;
        sp.spawn(c.x, c.y, c.z, (R() - 0.5) * 0.06, 0.45 + R() * 0.25, (R() - 0.5) * 0.06,
          3.5 + R() * 2, 0.16 * s, 1.15 * s, g, g, g * 1.02, 0.55, { drag: 0.35, wind: 0.75, fin: 0.12 });
      }
    }
  }

  update(dt, mul) {
    for (let i = this.emitters.length - 1; i >= 0; i--) {
      let keep = false;
      try { keep = this.emitters[i].update(dt); } catch (err) { console.error(err); }
      if (!keep) { this.emitters[i] = this.emitters[this.emitters.length - 1]; this.emitters.pop(); }
    }
    this.updateChimneys(dt, mul);
  }
}
