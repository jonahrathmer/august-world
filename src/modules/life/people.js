// Life module — tiny pedestrians strolling on plazas, parks, beach clubs and developed beaches.
import * as THREE from 'three';
import { N, T, LAND_H } from '../../core/constants.js';
import { personGeo } from './models.js';

const MAXP = 320;
const SHIRTS = [0xe74c3c, 0x3498db, 0xf1c40f, 0x2ecc71, 0xffffff, 0xff6fb5, 0xff8c1a, 0x9b59b6, 0x1abc9c, 0xe8b931].map(h => new THREE.Color(h));
// [_, _, count, ring]  ring = stroll around the outside instead of across the footprint
const SPOTS = { plaza: [2, 2, 10, 0], park: [1, 1, 3, 0], beachclub: [2, 2, 10, 1], cafe: [1, 1, 4, 1], stadium: [4, 4, 16, 1], casino: [3, 3, 8, 1], statue: [2, 2, 8, 1], palace: [5, 5, 12, 1], residence: [2, 2, 4, 1] };

export class People {
  constructor(life) {
    this.life = life; this.game = life.game;
    this.mesh = new THREE.InstancedMesh(personGeo(), life.mat, MAXP);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 3), 3);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.count = 0;
    life.group.add(this.mesh);
    this.p = [];
  }

  rebuild() {
    const S = this.game.state, w = this.game.world; if (!S || !w) return;
    const anchors = [];
    for (const b of Object.values(S.buildings)) {
      const s = SPOTS[b.type]; if (!s || b.destroyed) continue;
      anchors.push({ x: b.x + b.w / 2, z: b.y + b.h / 2, r: s[3] ? Math.max(b.w, b.h) * 0.707 + 0.12 : Math.max(b.w, b.h) * 0.45, n: s[2], ring: s[3] });
    }
    // developed beaches: sand next to water, near roads; more people as the nation grows
    const pop = S.stats?.pop || 0;
    if (pop > 40) {
      let beach = 0; const maxBeach = Math.min(40, 4 + Math.floor(pop / 150));
      for (let y = 1; y < N - 1 && beach < maxBeach; y++) for (let x = 1; x < N - 1 && beach < maxBeach; x++) {
        const i = y * N + x;
        if (w.terrain[i] !== T.SAND || w.bld[i] || w.road[i] || w.roadDist[i] > 5 || !w.owned[i]) continue;
        if (!(w.t(x + 1, y) === T.WATER || w.t(x - 1, y) === T.WATER || w.t(x, y + 1) === T.WATER || w.t(x, y - 1) === T.WATER)) continue;
        if (((x * 31 + y * 17) % 3) !== 0) continue;
        anchors.push({ x: x + 0.5, z: y + 0.5, r: 0.6, n: 3, ring: 0 }); beach++;
      }
    }
    const P = [];
    for (const a of anchors) for (let k = 0; k < a.n && P.length < MAXP; k++) {
      const p = { ax: a.x, az: a.z, r: a.r, ring: a.ring, x: a.x, z: a.z, tx: 0, tz: 0, wait: Math.random() * 3, v: 0.1 + Math.random() * 0.08, h: 0 };
      p.a = Math.random() * Math.PI * 2; p.ta = p.a;
      this.pickTarget(p);
      if (p.ring) { p.x = p.ax + Math.cos(p.a) * p.rr; p.z = p.az + Math.sin(p.a) * p.rr; } else { p.x = p.tx; p.z = p.tz; this.pickTarget(p); }
      P.push(p);
    }
    this.p = P;
    P.forEach((p, i) => this.mesh.setColorAt(i, SHIRTS[(i * 7 + 3) % SHIRTS.length]));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  pickTarget(p) {
    if (p.ring) { p.ta = p.a + (Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 1.6); p.rr = p.r + Math.random() * 0.2; return; }
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * p.r; p.tx = p.ax + Math.cos(a) * r; p.tz = p.az + Math.sin(a) * r;
  }

  update(dt, mul) {
    const night = this.life.gfx.night;
    const vis = night > 0.75 ? Math.floor(this.p.length * 0.35) : this.p.length;
    const e = this.mesh.instanceMatrix.array, step = dt * Math.min(mul, 1.5);
    const rig = this.life.gfx.rig;
    if (rig.dist > 90) { this.mesh.count = 0; return; }   // too small to see: skip the work
    for (let i = 0; i < vis; i++) {
      const p = this.p[i];
      if (step > 0) {
        if (p.wait > 0) p.wait -= step;
        else if (p.ring) {
          const da = p.ta - p.a, st = p.v * step / p.rr;
          if (Math.abs(da) <= st) { p.a = p.ta; p.wait = 1 + Math.random() * 4; this.pickTarget(p); }
          else p.a += Math.sign(da) * st;
          const nx = p.ax + Math.cos(p.a) * p.rr, nz = p.az + Math.sin(p.a) * p.rr;
          p.h = Math.atan2(nz - p.z, nx - p.x); p.x = nx; p.z = nz;
        } else {
          const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz);
          if (d < 0.03) { p.wait = 1 + Math.random() * 4; this.pickTarget(p); }
          else { p.x += dx / d * p.v * step; p.z += dz / d * p.v * step; p.h = Math.atan2(dz, dx); }
        }
      }
      const c = Math.cos(p.h), s = Math.sin(p.h), o = i * 16;
      const bob = p.wait > 0 ? 0 : Math.abs(Math.sin((p.x + p.z) * 40)) * 0.008;
      e[o] = c; e[o + 1] = 0; e[o + 2] = s; e[o + 3] = 0; e[o + 4] = 0; e[o + 5] = 1; e[o + 6] = 0; e[o + 7] = 0;
      e[o + 8] = -s; e[o + 9] = 0; e[o + 10] = c; e[o + 11] = 0; e[o + 12] = p.x; e[o + 13] = LAND_H + 0.035 + bob; e[o + 14] = p.z; e[o + 15] = 1;
    }
    this.mesh.count = vis; this.mesh.instanceMatrix.needsUpdate = true;
  }
}
