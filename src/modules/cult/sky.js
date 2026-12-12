// Cult of August — things in the sky: the August Blimp(s), a skytyping formation that writes "AUGUST ♥"
// (or "TAXES = THEFT") in dot-matrix smoke, and at night the August-Signal searchlight from the Residence.
import * as THREE from 'three';
import { LAND_H, N } from '../../core/constants.js';
import { kit } from './kit.js';
import { makeBlimp } from './buildings.js';
const _from = new THREE.Vector3(), _dir = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

// ---------------------------------------------------------------- 5x7 dot font for skytyping
const F = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  '=': ['00000', '00000', '11111', '00000', '11111', '00000', '00000'],
  '♥': ['00000', '01010', '11111', '11111', '01110', '00100', '00000'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
};
export const SKY_TEXTS = ['AUGUST ♥', 'TAXES = THEFT', 'ZERO VAT', 'AUGUST 4EVER', 'HI ANGELINA ♥', 'LOVE AUGUST'];
function layout(text) {
  const cols = [];
  for (const ch of text) {
    const g = F[ch] || F[' '];
    for (let c = 0; c < g[0].length; c++) cols.push(g.map(row => row[c] === '1'));
    cols.push([false, false, false, false, false, false, false]);
  }
  return cols;
}

const PUFF_VS = `
attribute float aBorn;
uniform float uTime; uniform float uLife;
varying float vA;
void main(){
  float age = uTime - aBorn;
  vec4 mv = modelViewMatrix * vec4(position + vec3(0.0, age * 0.02, 0.0), 1.0);
  float grow = 0.55 + 1.0 * (1.0 - exp(-age * 0.6));
  vA = aBorn < 0.0 ? 0.0 : clamp(age * 3.0, 0.0, 1.0) * (1.0 - smoothstep(uLife * 0.6, uLife, age));
  gl_PointSize = clamp(grow * 900.0 / max(0.1, -mv.z), 1.0, 90.0);
  gl_Position = projectionMatrix * mv;
}`;
const PUFF_FS = `
uniform float uNight; varying float vA;
void main(){
  vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0; if (r > 1.0) discard;
  float a = pow(1.0 - r, 1.4) * vA * 0.9;
  vec3 c = mix(vec3(1.0), vec3(0.32, 0.36, 0.48), uNight) * (0.9 + 0.1 * (1.0 - d.y));
  gl_FragColor = vec4(c, a);
}`;

export class CultSky {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group(); this.group.name = 'cult-sky';
    game.gfx.scene.add(this.group);
    this.blimps = [];
    this.want = 0;
    this.t = 0;
    this.writer = null;
    this.signalOn = false;
    // puffs
    const MAXP = 700;
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAXP * 3), 3));
    const born = new Float32Array(MAXP).fill(-1);
    pg.setAttribute('aBorn', new THREE.BufferAttribute(born, 1));
    this.puffU = { uTime: { value: 0 }, uLife: { value: 34 }, uNight: { value: 0 } };
    this.puffs = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: this.puffU, vertexShader: PUFF_VS, fragmentShader: PUFF_FS, transparent: true, depthWrite: false }));
    this.puffs.frustumCulled = false; this.puffs.renderOrder = 5;
    this.group.add(this.puffs);
    this.np = 0; this.MAXP = MAXP;
  }

  center() {
    // cached: scanning every building each frame would allocate; re-scan only if the Residence moved/vanished
    const S = this.game.state, c = this._c || (this._c = { x: N / 2, z: N / 2, id: null });
    const b = c.id != null ? S.buildings[c.id] : null;
    if (b && b.type === 'residence') { c.x = b.x + 1; c.z = b.y + 1; return c; }
    c.id = null; c.x = N / 2; c.z = N / 2;
    for (const k in S.buildings) { const r = S.buildings[k]; if (r.type === 'residence') { c.id = k; c.x = r.x + 1; c.z = r.y + 1; break; } }
    return c;
  }

  // ---------------- blimps
  setBlimps(n) { this.want = Math.max(0, Math.min(3, n)); }
  syncBlimps() {
    while (this.blimps.length < this.want) {
      const i = this.blimps.length;
      const o = makeBlimp(0.62);
      o.traverse(c => { if (c.isMesh) { c.castShadow = true; } });
      const b = { o, ph: i * 2.1 + 0.4, rx: 24 + i * 7, rz: 17 + i * 5, h: 12 + i * 2.2, sp: 0.045 - i * 0.006, dir: i % 2 ? -1 : 1 };
      this.group.add(o); this.blimps.push(b);
    }
    while (this.blimps.length > this.want) { const b = this.blimps.pop(); this.group.remove(b.o); }
  }
  blimpPos(i = 0) { const b = this.blimps[i]; return b ? b.o.position : null; }

  // ---------------- skytyping
  skywrite(text) {
    if (this.writer) return false;
    const g = this.game, cam = g.gfx.camera, rig = g.gfx.rig;
    const cols = layout(text || SKY_TEXTS[0]);
    const sp = 0.95;                                   // dot spacing
    const width = cols.length * sp;
    // camera-facing vertical plane, slightly beyond the camera target
    const yaw = rig.yaw;                               // camera sits at target + (cos yaw, sin yaw)*dist
    const fwd = new THREE.Vector3(-Math.cos(yaw), 0, -Math.sin(yaw));
    const right = new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw)); // screen-right
    const base = new THREE.Vector3(rig.tx, LAND_H, rig.tz).addScaledVector(fwd, 10);
    const top = 12 + rig.dist * 0.12;
    const start = base.clone().addScaledVector(right, -width / 2);
    this.writer = { cols, sp, right, start, top, x: -6, speed: 4.2, planes: [], text };
    // planes: 7 small aircraft in a vertical column formation
    const k = kit();
    const pgeo = new THREE.BoxGeometry(0.7, 0.08, 0.16);
    const wgeo = new THREE.BoxGeometry(0.14, 0.03, 0.8);
    for (let r = 0; r < 7; r++) {
      const p = new THREE.Group();
      const body = new THREE.Mesh(pgeo, k.red); p.add(body);
      const wing = new THREE.Mesh(wgeo, k.white); p.add(wing);
      p.rotation.y = Math.atan2(-right.z, right.x);
      this.group.add(p); this.writer.planes.push(p);
    }
    return true;
  }
  emit(pos) {
    const i = this.np % this.MAXP; this.np++;
    const a = this.puffs.geometry.attributes;
    a.position.setXYZ(i, pos.x, pos.y, pos.z); a.aBorn.setX(i, this.puffU.uTime.value);
    a.position.needsUpdate = true; a.aBorn.needsUpdate = true;
  }

  // ---------------- August signal
  setSignal(on) {
    if (on === this.signalOn) return; this.signalOn = on;
    if (on && !this.signal) {
      const k = kit();
      const disc = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), k.signal); disc.renderOrder = 6;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 0.25, 1, 20, 1, true), k.beam); beam.renderOrder = 4;
      beam.geometry.translate(0, 0.5, 0);
      this.signal = { disc, beam }; this.group.add(disc, beam);
      disc.castShadow = false; beam.castShadow = false;
    }
    if (this.signal) { this.signal.disc.visible = on; this.signal.beam.visible = on; }
  }

  update(dt, t, night, paused) {
    this.t += dt; this.puffU.uTime.value = this.t; this.puffU.uNight.value = night;
    // blimps
    if (this.blimps.length !== this.want) this.syncBlimps();
    if (this.blimps.length) {
      const c = this.center();
      for (const b of this.blimps) {
        if (!paused) b.ph += dt * b.sp * b.dir;
        const x = c.x + Math.cos(b.ph) * b.rx, z = c.z + Math.sin(b.ph) * b.rz;
        b.o.position.set(x, b.h + Math.sin(this.t * 0.4 + b.ph) * 0.4, z);
        // tangent
        const tx = -Math.sin(b.ph) * b.rx * b.dir, tz = Math.cos(b.ph) * b.rz * b.dir;
        b.o.rotation.y = Math.atan2(-tz, tx);
        b.o.rotation.z = Math.sin(this.t * 0.5 + b.ph) * 0.03;
      }
    }
    // skytyping formation
    const w = this.writer;
    if (w) {
      const before = Math.floor(w.x / w.sp);
      w.x += dt * w.speed;
      const after = Math.floor(w.x / w.sp);
      for (let c = Math.max(0, before + 1); c <= after && c < w.cols.length; c++) {
        const col = w.cols[c];
        for (let r = 0; r < 7; r++) if (col[r]) {
          const p = w.start.clone().addScaledVector(w.right, c * w.sp); p.y = w.top + (6 - r) * w.sp;
          this.emit(p);
        }
      }
      for (let r = 0; r < 7; r++) {
        const p = w.planes[r];
        p.position.copy(w.start).addScaledVector(w.right, w.x + 0.6);
        p.position.y = w.top + (6 - r) * w.sp + Math.sin(this.t * 3 + r) * 0.04;
      }
      if (w.x > w.cols.length * w.sp + 30) { for (const p of w.planes) this.group.remove(p); this.writer = null; }
    }
    // the August Signal (night only)
    if (this.signal && this.signalOn) {
      const s = this.signal, g = this.game, rig = g.gfx.rig, cam = g.gfx.camera;
      const c = this.center();
      const k = Math.max(0, (night - 0.35) / 0.65);
      s.disc.visible = s.beam.visible = k > 0.01;
      if (k > 0.01) {
        const fx = -Math.cos(rig.yaw), fz = -Math.sin(rig.yaw);
        const px = c.x + fx * 16, pz = c.z + fz * 16, py = 15 + Math.sin(this.t * 0.3) * 0.6;
        s.disc.position.set(px, py, pz);
        s.disc.quaternion.copy(cam.quaternion);
        s.disc.material.opacity = k;
        s.disc.scale.setScalar(0.9 + 0.04 * Math.sin(this.t * 1.3));
        // beam from the Residence to the disc
        const from = _from.set(c.x, LAND_H + 1.2, c.z);
        const dir = _dir.set(px, py, pz).sub(from); const len = dir.length();
        s.beam.position.copy(from); s.beam.scale.set(1, len, 1);
        s.beam.quaternion.setFromUnitVectors(_up, dir.normalize());
      }
    }
  }
}
