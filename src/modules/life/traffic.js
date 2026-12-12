// Life module — road traffic. Cars random-walk the road grid (world.road), driving on the RIGHT lane,
// with quadratic-bezier turns through intersections. One InstancedMesh per vehicle type.
import * as THREE from 'three';
import { N, LAND_H } from '../../core/constants.js';
import { carGeo, tuktukGeo, scooterGeo, busGeo, truckGeo } from './models.js';

const MAX = 400;
const DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0];      // N E S W (N = -z)
const RX = [1, 0, -1, 0], RZ = [0, 1, 0, -1];      // right-hand side of each heading
const LANE = 0.17;
const Y = LAND_H + 0.03;

const C = (h) => new THREE.Color(h);
const CAR_COLORS = [0xf2f2f2, 0xf2f2f2, 0xbfc5cc, 0x1c1f24, 0x2f3a4a, 0xb3202a, 0x2257a8, 0x1f8a7a, 0x7a8691, 0xd9d0c1, 0xe8b931].map(C);
const TAXI_COLORS = [0xff4fa0, 0x4cd964, 0xffd200, 0xff8c1a, 0x3aa0ff].map(C); // Bangkok taxis come in pink, green-yellow, orange...
const TUK_COLORS = [0x22a84a, 0xffcc00, 0x1e73d8, 0xe63c3c, 0x18a0a0].map(C);
const SHIRT_COLORS = [0xe74c3c, 0x3498db, 0xf1c40f, 0x2ecc71, 0xffffff, 0xff6fb5, 0x222222, 0xff8c1a].map(C);
const BUS_COLORS = [0xe8b931, 0x0e3b2e, 0xd9442b, 0x2c7be5, 0xff5fa2].map(C);
const TRUCK_COLORS = [0xf2f2f2, 0x2c7be5, 0xd9442b, 0x27ae60].map(C);

const TYPES = [
  { key: 'car', geo: carGeo, speed: 0.62, colors: null },
  { key: 'tuktuk', geo: tuktukGeo, speed: 0.48, colors: TUK_COLORS },
  { key: 'scooter', geo: scooterGeo, speed: 0.7, colors: SHIRT_COLORS },
  { key: 'bus', geo: busGeo, speed: 0.45, colors: BUS_COLORS },
  { key: 'truck', geo: truckGeo, speed: 0.5, colors: TRUCK_COLORS },
];
// lights per type: [frontOffset, rearOffset, halfWidth]
const LIGHTS = [[0.14, -0.14, 0.042], [0.105, -0.09, 0.0], [0.06, -0.06, 0.0], [0.225, -0.225, 0.05], [0.195, -0.19, 0.045]];

export class Traffic {
  constructor(life) {
    this.life = life; this.game = life.game;
    this.lists = TYPES.map(() => []);
    this.meshes = TYPES.map((t) => {
      const m = new THREE.InstancedMesh(t.geo(), life.mat, MAX);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = false;
      life.group.add(m);
      return m;
    });
    this.roadTiles = [];
    this.total = 0;
    this.target = 0;
    this.retargetT = 0;
    this.rebuild();
  }

  isRoad(x, y) { return x >= 0 && y >= 0 && x < N && y < N && this.game.world.road[y * N + x] > 0; }

  rebuild() {
    const w = this.game.world; const list = [];
    for (let i = 0; i < N * N; i++) if (w.road[i]) list.push(i);
    this.roadTiles = list;
    // validate cars: anyone on/heading into a removed tile respawns
    for (let k = 0; k < this.lists.length; k++) {
      const L = this.lists[k];
      for (let i = L.length - 1; i >= 0; i--) {
        const c = L[i];
        if (!this.isRoad(c.x, c.y) || !this.isRoad(c.x + DX[c.dout], c.y + DZ[c.dout])) { if (!this.place(c)) this.remove(k, i); }
      }
    }
    this.computeTarget();
  }

  computeTarget() {
    const s = this.game.state; const roads = this.roadTiles.length;
    const pop = s?.stats?.pop || 0;
    let t = Math.floor(roads * 0.32 + Math.sqrt(pop) * 1.1 + pop / 120);
    t = Math.min(t, Math.floor(roads * 1.2), MAX);
    if (roads > 0) t = Math.max(t, Math.min(4, roads));
    this.target = t;
  }

  pickType() {
    const s = this.game.state.stats || {};
    const ind = (s.indJobs || 0) / Math.max(1, (s.jobs || 1));
    const r = Math.random();
    if (r < 0.5) return 0;
    if (r < 0.66) return 1;
    if (r < 0.86) return 2;
    if (r < 0.92 && (s.pop || 0) > 300) return 3;
    if (r < 0.92 + 0.08 * Math.min(1, ind * 2 + 0.25)) return 4;
    return 0;
  }

  // put car c at a random road tile with a valid heading; returns false if no road
  place(c) {
    const R = this.roadTiles; if (!R.length) return false;
    for (let tries = 0; tries < 6; tries++) {
      const i = R[(Math.random() * R.length) | 0];
      const x = i % N, y = (i / N) | 0;
      const opts = [];
      for (let d = 0; d < 4; d++) if (this.isRoad(x + DX[d], y + DZ[d])) opts.push(d);
      if (!opts.length && tries < 5) continue;
      c.x = x; c.y = y;
      const dout = opts.length ? opts[(Math.random() * opts.length) | 0] : 0;
      c.din = dout; c.dout = dout; c.t = Math.random(); c.len = 1;
      return true;
    }
    return false;
  }

  chooseOut(x, y, din) {
    // weighted random among connected exits, no U-turn unless dead end
    const back = (din + 2) & 3;
    let total = 0; const w = this._w || (this._w = [0, 0, 0, 0]);
    for (let d = 0; d < 4; d++) {
      w[d] = 0;
      if (d === back || !this.isRoad(x + DX[d], y + DZ[d])) continue;
      w[d] = d === din ? 3 : 1; total += w[d];
    }
    if (!total) return back;
    let r = Math.random() * total;
    for (let d = 0; d < 4; d++) { r -= w[d]; if (r < 0) return d; }
    return din;
  }

  segLen(din, dout) {
    if (din === dout) return 1;
    if (dout === ((din + 2) & 3)) return 0.9;
    return dout === ((din + 1) & 3) ? (Math.PI / 2) * (0.5 - LANE) + 0.02 : (Math.PI / 2) * (0.5 + LANE);
  }

  spawn() {
    const k = this.pickType(); const L = this.lists[k];
    if (L.length >= MAX) return;
    const c = { x: 0, y: 0, din: 0, dout: 0, t: 0, len: 1, speed: TYPES[k].speed * (0.88 + Math.random() * 0.24), px: 0, pz: 0, hx: 1, hz: 0, taxi: false };
    if (!this.place(c)) return;
    c.dout = this.chooseOut(c.x, c.y, c.din); c.len = this.segLen(c.din, c.dout);
    L.push(c);
    let col;
    if (k === 0) { c.taxi = Math.random() < 0.22; col = c.taxi ? TAXI_COLORS[(Math.random() * TAXI_COLORS.length) | 0] : CAR_COLORS[(Math.random() * CAR_COLORS.length) | 0]; }
    else { const P = TYPES[k].colors; col = P[(Math.random() * P.length) | 0]; }
    c.col = col;
    this.meshes[k].setColorAt(L.length - 1, col); this.meshes[k].instanceColor.needsUpdate = true;
    this.total++;
  }

  remove(k, i) {
    const L = this.lists[k]; const last = L.length - 1;
    if (i !== last) { L[i] = L[last]; this.meshes[k].setColorAt(i, L[i].col); this.meshes[k].instanceColor.needsUpdate = true; }
    L.pop(); this.total--;
  }

  update(dt, mul) {
    this.retargetT -= dt;
    if (this.retargetT <= 0) { this.retargetT = 1.5; this.computeTarget(); }
    // grow / shrink gradually
    if (this.total < this.target) { const n = Math.min(Math.max(2, Math.ceil(dt * 90)), this.target - this.total); for (let k = 0; k < n; k++) this.spawn(); }
    else if (this.total > this.target + 2) {
      for (let k = this.lists.length - 1; k >= 0; k--) if (this.lists[k].length) { this.remove(k, this.lists[k].length - 1); break; }
    }
    const night = this.life.gfx.night;
    const glow = this.life.lights;
    const lit = night > 0.08;
    const step = dt * mul;
    for (let k = 0; k < this.lists.length; k++) {
      const L = this.lists[k], m = this.meshes[k], e = m.instanceMatrix.array;
      const LT = LIGHTS[k];
      for (let i = 0; i < L.length; i++) {
        const c = L[i];
        if (step > 0) {
          const turning = c.din !== c.dout;
          c.t += (c.speed * step * (turning ? 0.72 : 1)) / c.len;
          let guard = 0;
          while (c.t >= 1 && guard++ < 4) {
            const nx = c.x + DX[c.dout], ny = c.y + DZ[c.dout];
            if (!this.isRoad(nx, ny)) { if (!this.place(c)) break; c.dout = this.chooseOut(c.x, c.y, c.din); c.len = this.segLen(c.din, c.dout); continue; }
            const oldLen = c.len;
            c.x = nx; c.y = ny; c.din = c.dout; c.dout = this.chooseOut(nx, ny, c.din);
            c.len = this.segLen(c.din, c.dout);
            c.t = (c.t - 1) * oldLen / c.len;
          }
          if (c.t >= 1) c.t = 0.999;
        }
        // evaluate position on the lane curve
        const cx = c.x + 0.5, cz = c.y + 0.5, a = c.din, b = c.dout, t = c.t;
        const ex = cx - DX[a] * 0.5 + RX[a] * LANE, ez = cz - DZ[a] * 0.5 + RZ[a] * LANE;
        const xx = cx + DX[b] * 0.5 + RX[b] * LANE, xz = cz + DZ[b] * 0.5 + RZ[b] * LANE;
        let px, pz, hx, hz;
        if (a === b) { px = ex + (xx - ex) * t; pz = ez + (xz - ez) * t; hx = DX[a]; hz = DZ[a]; }
        else {
          let qx, qz;
          if (b === ((a + 2) & 3)) { qx = cx + DX[a] * 0.45; qz = cz + DZ[a] * 0.45; }
          else { qx = cx + (RX[a] + RX[b]) * LANE; qz = cz + (RZ[a] + RZ[b]) * LANE; }
          const u = 1 - t;
          px = u * u * ex + 2 * u * t * qx + t * t * xx; pz = u * u * ez + 2 * u * t * qz + t * t * xz;
          hx = 2 * u * (qx - ex) + 2 * t * (xx - qx); hz = 2 * u * (qz - ez) + 2 * t * (xz - qz);
          const l = Math.hypot(hx, hz) || 1; hx /= l; hz /= l;
        }
        c.px = px; c.pz = pz; c.hx = hx; c.hz = hz;
        const o = i * 16;
        // rotation about Y mapping +X -> (hx, hz)
        e[o] = hx; e[o + 1] = 0; e[o + 2] = hz; e[o + 3] = 0;
        e[o + 4] = 0; e[o + 5] = 1; e[o + 6] = 0; e[o + 7] = 0;
        e[o + 8] = -hz; e[o + 9] = 0; e[o + 10] = hx; e[o + 11] = 0;
        e[o + 12] = px; e[o + 13] = Y; e[o + 14] = pz; e[o + 15] = 1;
        if (lit) {
          const f = LT[0], r = LT[1], hw = LT[2], nx = -hz * hw, nz = hx * hw;
          const a1 = night * 1.6;
          if (hw > 0) {
            glow.add(px + hx * (f + 0.02) + nx, Y + 0.04, pz + hz * (f + 0.02) + nz, 0.09, 2.2, 2.0, 1.5, a1);
            glow.add(px + hx * (f + 0.02) - nx, Y + 0.04, pz + hz * (f + 0.02) - nz, 0.09, 2.2, 2.0, 1.5, a1);
          } else glow.add(px + hx * (f + 0.02), Y + 0.04, pz + hz * (f + 0.02), 0.08, 2.2, 2.0, 1.5, a1);
          glow.add(px + hx * r, Y + 0.04, pz + hz * r, 0.07, 2.4, 0.15, 0.1, a1 * 0.9);
          // soft headlight pool on the asphalt ahead
          glow.add(px + hx * (f + 0.17), Y + 0.004, pz + hz * (f + 0.17), 0.26, 0.5, 0.45, 0.3, night * 0.5);
        }
      }
      m.count = L.length;
      m.instanceMatrix.needsUpdate = true;
    }
  }
}
