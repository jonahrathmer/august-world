// World grid: terrain generation + tile storage + spatial queries
import { N, T, Z, idx, inBounds } from './constants.js';
import { makeNoise2D, fbm, mulberry32 } from './noise.js';

const ISLAND_NAMES = ['Isla Libertad', 'Satoshi Atoll', 'Nomad Key', 'Coconut Cay', 'Ko Freedom', 'Ilha Dourada', 'Sovereign Rock', 'Tax-Free Reef', 'Visa Run Isle', 'Little August'];

export class World {
  constructor(seed = 1337, climate = 'tropical') {
    this.seed = seed; this.climate = climate;
    const S = N * N;
    this.terrain = new Uint8Array(S);
    this.elev = new Float32Array(S);       // raw 0..1 elevation (for mountains / colors)
    this.zone = new Uint8Array(S);
    this.road = new Uint8Array(S);         // 0 none, 1 road, 2 avenue (future)
    this.bld = new Int32Array(S);          // building id occupying tile (0 = none)
    this.owned = new Uint8Array(S);
    this.region = new Int16Array(S);       // land component id (-1 water)
    // computed layers (sim)
    this.power = new Uint8Array(S);
    this.water = new Uint8Array(S);
    this.landValue = new Float32Array(S);
    this.pollution = new Float32Array(S);
    this.safety = new Float32Array(S);
    this.health = new Float32Array(S);
    this.education = new Float32Array(S);
    this.fun = new Float32Array(S);
    this.fire = new Float32Array(S);
    this.roadDist = new Uint8Array(S);     // manhattan dist to road, capped at 255
    this.coastDist = new Uint8Array(S);
    this.regions = [];
    this.version = 0;  // bumps when terrain/roads change
  }

  generate() {
    const n1 = makeNoise2D(this.seed), n2 = makeNoise2D(this.seed + 7), n3 = makeNoise2D(this.seed + 99);
    const rnd = mulberry32(this.seed + 3);
    const c = N / 2;
    // satellite islands
    const sats = [];
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2 + rnd() * 0.6;
      const d = 50 + rnd() * 8;
      sats.push({ x: c + Math.cos(a) * d, y: c + Math.sin(a) * d, r: 5 + rnd() * 6 });
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = idx(x, y);
      const dx = (x - c) / (N * 0.36), dy = (y - c) / (N * 0.33);
      let d = Math.sqrt(dx * dx + dy * dy);
      const warp = fbm(n2, x * 0.03, y * 0.03, 3) * 0.35;
      let h = 1.0 - (d + warp) ;
      h += fbm(n1, x * 0.045, y * 0.045, 5) * 0.35;
      for (const s of sats) {
        const sd = Math.hypot(x - s.x, y - s.y) / s.r;
        h = Math.max(h, (1 - sd) * 0.6 + fbm(n1, x * 0.08, y * 0.08, 3) * 0.2);
      }
      // keep border as ocean
      const edge = Math.min(x, y, N - 1 - x, N - 1 - y);
      if (edge < 6) h -= (6 - edge) * 0.15;
      // mountain ridge
      const ridge = 1 - Math.abs(fbm(n3, x * 0.04 + 3, y * 0.04, 4));
      const cd = Math.hypot(x - c, y - c);
      const m = Math.pow(Math.max(0, ridge), 9) * Math.max(0, h - 0.25) * 2.4 * Math.min(1, Math.max(0, (cd - 14) / 10));
      this.elev[i] = h + m * 0.6;
      let t;
      if (h < 0.08) t = T.WATER;
      else if (h < 0.13) t = T.SAND;
      else if (h + m * 0.6 > 0.95 && m > 0.25) t = T.MOUNTAIN;
      else t = T.GRASS;
      if (t === T.GRASS) {
        const f = fbm(n2, x * 0.09 + 11, y * 0.09 - 4, 3);
        if (f > 0.18) t = T.FOREST;
      }
      this.terrain[i] = t;
    }
    // clear a flat area around center for the capital
    for (let y = c - 4; y <= c + 4; y++) for (let x = c - 4; x <= c + 4; x++) {
      const i = idx(x, y); if (this.terrain[i] !== T.WATER) this.terrain[i] = T.GRASS; else this.terrain[i] = T.SAND;
      this.elev[i] = Math.min(this.elev[i], 0.6);
    }
    this.computeRegions();
    this.computeCoastDist();
    this.version++;
  }

  computeRegions() {
    this.region.fill(-1);
    this.regions = [];
    const c = N / 2;
    let rid = 0;
    const q = new Int32Array(N * N);
    for (let s = 0; s < N * N; s++) {
      if (this.terrain[s] === T.WATER || this.region[s] !== -1) continue;
      let qh = 0, qt = 0; q[qt++] = s; this.region[s] = rid;
      let sx = 0, sy = 0, cnt = 0;
      while (qh < qt) {
        const i = q[qh++]; const x = i % N, y = (i / N) | 0; sx += x; sy += y; cnt++;
        for (const [ax, ay] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          const nx = x + ax, ny = y + ay; if (!inBounds(nx, ny)) continue;
          const j = idx(nx, ny);
          if (this.terrain[j] !== T.WATER && this.region[j] === -1) { this.region[j] = rid; q[qt++] = j; }
        }
      }
      this.regions.push({ id: rid, size: cnt, cx: sx / cnt, cy: sy / cnt, name: '', owned: false });
      rid++;
    }
    // remove tiny specks -> water
    for (let i = 0; i < N * N; i++) {
      const r = this.region[i]; if (r >= 0 && this.regions[r].size < 6) { this.terrain[i] = T.WATER; this.region[i] = -1; }
    }
    const main = this.region[idx(c, c)];
    let ni = 0;
    for (const r of this.regions) {
      if (r.size < 6) { r.dead = true; continue; }
      if (r.id === main) { r.name = 'Mainland'; r.owned = true; r.main = true; }
      else r.name = ISLAND_NAMES[ni++ % ISLAND_NAMES.length];
    }
    this.regions = this.regions.filter(r => !r.dead);
    this.recomputeOwned();
  }

  regionById(id) { return this.regions.find(r => r.id === id); }

  recomputeOwned() {
    this.owned.fill(0);
    const ownedSet = new Set(this.regions.filter(r => r.owned).map(r => r.id));
    for (let i = 0; i < N * N; i++) if (ownedSet.has(this.region[i])) this.owned[i] = 1;
    // territorial waters: water within 5 tiles of owned land
    const ow = this.owned.slice();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (ow[idx(x, y)] !== 1) continue;
      for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
        const nx = x + dx, ny = y + dy; if (!inBounds(nx, ny)) continue;
        const j = idx(nx, ny); if (this.terrain[j] === T.WATER && !this.owned[j] && dx * dx + dy * dy <= 25) this.owned[j] = 2;
      }
    }
    this.version++;
  }

  computeCoastDist() {
    // BFS from water tiles
    const S = N * N; const q = new Int32Array(S); let qh = 0, qt = 0;
    this.coastDist.fill(255);
    for (let i = 0; i < S; i++) if (this.terrain[i] === T.WATER) { this.coastDist[i] = 0; q[qt++] = i; }
    while (qh < qt) {
      const i = q[qh++]; const x = i % N, y = (i / N) | 0; const d = this.coastDist[i];
      if (d >= 30) continue;
      for (const [ax, ay] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nx = x + ax, ny = y + ay; if (!inBounds(nx, ny)) continue;
        const j = idx(nx, ny); if (this.coastDist[j] > d + 1) { this.coastDist[j] = d + 1; q[qt++] = j; }
      }
    }
  }

  computeRoadDist() {
    const S = N * N; const q = new Int32Array(S); let qh = 0, qt = 0;
    this.roadDist.fill(255);
    for (let i = 0; i < S; i++) if (this.road[i]) { this.roadDist[i] = 0; q[qt++] = i; }
    while (qh < qt) {
      const i = q[qh++]; const x = i % N, y = (i / N) | 0; const d = this.roadDist[i];
      if (d >= 6) continue;
      for (const [ax, ay] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nx = x + ax, ny = y + ay; if (!inBounds(nx, ny)) continue;
        const j = idx(nx, ny); if (this.roadDist[j] > d + 1) { this.roadDist[j] = d + 1; q[qt++] = j; }
      }
    }
  }

  t(x, y) { return inBounds(x, y) ? this.terrain[idx(x, y)] : T.WATER; }
  isLand(x, y) { return inBounds(x, y) && this.terrain[idx(x, y)] !== T.WATER; }
  isRoad(x, y) { return inBounds(x, y) && this.road[idx(x, y)] > 0; }
  isOwned(x, y) { return inBounds(x, y) && this.owned[idx(x, y)] > 0; }

  // Can a building of size w x h be placed with top-left at (x,y)?
  // opts.terrain: 'land' (default) | 'coast' (needs water adjacent) | 'water' | 'any'
  canPlace(x, y, w, h, opts = {}) {
    const need = opts.terrain || 'land';
    let touchesWater = false;
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      if (!inBounds(xx, yy)) return { ok: false, why: 'Out of bounds' };
      const i = idx(xx, yy);
      if (!this.owned[i] && !opts.ignoreOwnership) return { ok: false, why: 'Not your territory' };
      if (this.bld[i]) return { ok: false, why: 'Occupied' };
      if (this.road[i] && !opts.overRoad) return { ok: false, why: 'Road in the way' };
      const t = this.terrain[i];
      if (need === 'water') { if (t !== T.WATER) return { ok: false, why: 'Must be on water' }; }
      else if (need !== 'any') {
        if (t === T.WATER) return { ok: false, why: 'Cannot build on water' };
        if (t === T.MOUNTAIN && !opts.mountain) return { ok: false, why: 'Too steep (mountain)' };
      }
    }
    if (need === 'coast') {
      for (let yy = y - 1; yy <= y + h; yy++) for (let xx = x - 1; xx <= x + w; xx++)
        if (this.t(xx, yy) === T.WATER) touchesWater = true;
      if (!touchesWater) return { ok: false, why: 'Must touch the coast' };
    }
    return { ok: true };
  }

  serialize() {
    const b64 = (arr) => { let s = ''; const u = new Uint8Array(arr.buffer); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
    return {
      seed: this.seed, climate: this.climate,
      terrain: b64(this.terrain), zone: b64(this.zone), road: b64(this.road),
      regionsOwned: this.regions.filter(r => r.owned).map(r => r.id),
      regionNames: this.regions.map(r => [r.id, r.name]),
    };
  }
  static deserialize(o) {
    const w = new World(o.seed, o.climate); w.generate();
    const ub = (s, Ctor) => { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Ctor(u.buffer); };
    w.terrain.set(ub(o.terrain, Uint8Array)); w.zone.set(ub(o.zone, Uint8Array)); w.road.set(ub(o.road, Uint8Array));
    w.computeRegions();
    const ownedIds = new Set(o.regionsOwned || []);
    for (const r of w.regions) r.owned = ownedIds.has(r.id) || r.main;
    if (o.regionNames) for (const [id, nm] of o.regionNames) { const r = w.regionById(id); if (r) r.name = nm; }
    w.recomputeOwned(); w.computeCoastDist(); w.computeRoadDist();
    return w;
  }
}
