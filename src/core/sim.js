// City simulation: placement actions, growth, power/water, services, land value, demand, finances.
import { N, T, Z, idx, inBounds, DAYS_PER_MONTH, MONTHS, START_YEAR } from './constants.js';
import { BUILDINGS, ZONE_STATS, ZONE_TYPE_BY_ZONE, ROAD_COST, BRIDGE_COST, ZONE_COST, BULLDOZE_COST, FOREST_CLEAR_COST } from './catalog.js';
import { hash2 } from './noise.js';

export const MILESTONES = [
  // title: short form (used as "<title> August" in the top bar, headlines, tutorial copy) — keep composable.
  // full: the grand official title on the banner & dossier · joke: one-liner under the banner.
  { pop: 0, title: 'Founder', full: 'Founder, Sole Citizen & Tax-Exempt Taxpayer',
    joke: 'Population: 1. Approval rating: 100%. Visa applications filed: 0. A perfect country.' },
  { pop: 100, title: 'Village Chief', full: 'Chief of 100 Very Grateful Villagers',
    joke: 'They all signed a card. It says "Thank you for not taxing us." Several drew hearts around your face.' },
  { pop: 500, title: 'Mayor', full: 'Mayor (Elected by Vibes, Re-elected by Vibes)',
    joke: 'No town hall meetings were held. Nobody complained. Democracy has never been this efficient.' },
  { pop: 1000, title: 'Governor', full: 'Governor of a Thousand Tax-Free Souls',
    joke: 'Copenhagen sent a strongly worded letter. It was used to light the celebration barbecue.' },
  { pop: 2500, title: 'President', full: 'President (Unelected, Unopposed, Unbothered)',
    joke: 'Approval: 104%. The extra 4% are tourists who asked to be included in the statistic.' },
  { pop: 5000, title: 'Head of State', full: 'Head of State, Heart of the People, Hair of a Shampoo Ad',
    joke: 'Three countries asked for your secret. You replied: "Have you tried… not taxing everything?"' },
  { pop: 10000, title: 'Supreme Leader of Freedom', full: 'Supreme Leader of Freedom (the irony has been noted and ignored)',
    joke: '10,000 citizens. 0 forms. 1 striped shirt, now officially the national dress.' },
  { pop: 25000, title: 'Emperor of the Free World', full: 'Emperor of the Free World (Denmark Has Been Informed)',
    joke: 'Denmark replied with a 46-page form. You replied with a postcard of the beach.' },
  { pop: 50000, title: 'Galactic Overlord of Liberty', full: 'Galactic Overlord of Liberty, First of His Name, Breaker of Tax Brackets',
    joke: 'Next stop: Mars. No taxes, no visas, and Angelina says the view is "acceptable".' },
];

export function newState(opts = {}) {
  return {
    version: 1,
    nation: {
      name: opts.name || 'Free Republic of August',
      motto: opts.motto || 'Libertas. Low Taxes. Good Vibes.',
      leader: 'August',
      location: opts.location || 'thailand',
      colors: opts.colors || ['#e8b931', '#0e3b2e', '#ffffff'],
    },
    money: 60000,
    day: 0,
    taxes: { r: 6, c: 6, i: 6 },
    buildings: {}, nextId: 1,
    stats: { pop: 0, jobs: 0, workers: 0, comJobs: 0, indJobs: 0, powerGen: 0, powerUse: 0, waterCap: 0, tourism: 0, defense: 0, roads: 0, unemployment: 0 },
    demand: { r: 60, c: 20, i: 30 },
    happiness: 70, freedom: 75, approval: 80,
    policies: {}, modifiers: {},
    history: [], milestone: 0,
    budget: { income: 0, expense: 0, lines: {} },
    cheats: false,
    mods: {},
    settings: { quality: 'high' },
  };
}

export function dateOf(day) {
  const year = START_YEAR + Math.floor(day / (DAYS_PER_MONTH * 12));
  const month = Math.floor(day / DAYS_PER_MONTH) % 12;
  return { year, month, dom: (day % DAYS_PER_MONTH) + 1, label: `${MONTHS[month]} ${(day % DAYS_PER_MONTH) + 1}, ${year}` };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Sim {
  constructor(game) {
    this.game = game;
    this.dirtyTiles = [];   // tiles whose visuals changed [x,y]
    this.servicesDirty = true; this.powerDirty = true;
    this.noPowerDays = new Map();
  }
  get w() { return this.game.world; }
  get s() { return this.game.state; }

  markDirty(x, y, w = 1, h = 1) { this.game.emit('tilesChanged', { x, y, w, h }); }

  // ---------- helpers ----------
  bAt(x, y) { if (!inBounds(x, y)) return null; const id = this.w.bld[idx(x, y)]; return id ? this.s.buildings[id] : null; }
  count(type) { let n = 0; for (const b of Object.values(this.s.buildings)) if (b.type === type) n++; return n; }
  isUnlocked(def) { return this.s.cheats || !def.unlockPop || this.s.stats.pop >= def.unlockPop || this.s.unlockAll; }

  canAfford(c) { return this.s.cheats || this.s.money >= c; }
  spend(c, reason = 'misc') { if (this.s.cheats) return true; if (this.s.money < c) return false; this.s.money -= c; return true; }

  // ---------- actions ----------
  placeBuilding(type, x, y, opts = {}) {
    const def = BUILDINGS[type]; if (!def) return { ok: false, why: 'Unknown building' };
    const [w, h] = def.size;
    if (!opts.free && !this.isUnlocked(def)) return { ok: false, why: `Unlocks at ${def.unlockPop.toLocaleString()} citizens` };
    if (def.unique && this.count(type) > 0) return { ok: false, why: 'Only one allowed' };
    const can = this.w.canPlace(x, y, w, h, { terrain: def.terrain, ignoreOwnership: opts.ignoreOwnership, mountain: def.terrain === 'mountain' || def.allowMountain });
    if (!can.ok) return can;
    let cost = def.cost || 0;
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (this.w.terrain[idx(xx, yy)] === T.FOREST) cost += FOREST_CLEAR_COST;
    if (!opts.free && !this.spend(cost)) return { ok: false, why: 'Not enough ₳' };
    const b = this._create(type, x, y, { level: 1, rot: (opts.rot | 0) & 3 });
    return { ok: true, building: b, cost };
  }

  // quarter-turn rotation so a 1x1 grown building's front (+z in model space) faces an adjacent road
  faceRoad(x, y) {
    const r = this.w.road, ok = (xx, yy) => inBounds(xx, yy) && r[idx(xx, yy)];
    if (ok(x, y + 1)) return 0; if (ok(x - 1, y)) return 1; if (ok(x, y - 1)) return 2; if (ok(x + 1, y)) return 3;
    return Math.floor(hash2(x, y, 7) * 4);
  }

  _create(type, x, y, extra = {}) {
    const def = BUILDINGS[type]; const [w, h] = def.size;
    const id = this.s.nextId++;
    const b = { id, type, x, y, w, h, level: 1, variant: Math.floor(hash2(x, y, id) * 1000), built: this.s.day, abandoned: false, powered: true, ...extra };
    if (def.grown && extra.rot === undefined) b.rot = this.faceRoad(x, y);
    this.s.buildings[id] = b;
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      const i = idx(xx, yy); this.w.bld[i] = id;
      if (this.w.terrain[i] === T.FOREST) this.w.terrain[i] = T.GRASS;
      if (!def.grown) this.w.zone[i] = 0;
    }
    this.powerDirty = true; this.servicesDirty = true;
    this.markDirty(x, y, w, h);
    this.game.emit('built', { building: b });
    return b;
  }

  demolish(x, y, opts = {}) {
    const b = this.bAt(x, y); if (!b) return { ok: false };
    const def = BUILDINGS[b.type];
    if (def.capital && !opts.force) return { ok: false, why: 'Cannot demolish the capital!' };
    if (!opts.free && !this.spend(BULLDOZE_COST)) return { ok: false, why: 'Not enough ₳' };
    this._remove(b);
    return { ok: true };
  }
  _remove(b) {
    for (let yy = b.y; yy < b.y + b.h; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) this.w.bld[idx(xx, yy)] = 0;
    delete this.s.buildings[b.id];
    this.powerDirty = true; this.servicesDirty = true;
    this.markDirty(b.x, b.y, b.w, b.h);
    this.game.emit('demolished', { building: b });
  }

  setLevel(b, level) { b.level = level; b.variant = (b.variant + 17) % 1000; this.powerDirty = true; this.markDirty(b.x, b.y, b.w, b.h); this.game.emit('upgraded', { building: b }); }

  zoneRect(x0, y0, x1, y1, z) {
    let n = 0, cost = 0;
    const [ax, bx] = [Math.min(x0, x1), Math.max(x0, x1)], [ay, by] = [Math.min(y0, y1), Math.max(y0, y1)];
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
      const i = idx(x, y);
      if (!this.w.owned[i] || this.w.owned[i] === 2) continue;
      const t = this.w.terrain[i]; if (t === T.WATER || t === T.MOUNTAIN) continue;
      if (this.w.road[i]) continue;
      const b = this.bAt(x, y);
      if (z === 0) { // dezone
        if (this.w.zone[i]) { if (b && BUILDINGS[b.type].grown) this._remove(b); this.w.zone[i] = 0; n++; }
        continue;
      }
      if (b) continue;
      if (this.w.zone[i] === z) continue;
      if (!this.s.cheats && this.s.money < cost + ZONE_COST) break;
      this.w.zone[i] = z; n++; cost += ZONE_COST;
    }
    if (n) { this.spend(cost); this.powerDirty = true; this.markDirty(ax, ay, bx - ax + 1, by - ay + 1); this.game.emit('zoned', { n, z }); }
    return { ok: n > 0, n, cost };
  }

  // path: array of [x,y]
  buildRoad(path) {
    let n = 0, cost = 0;
    for (const [x, y] of path) {
      if (!inBounds(x, y)) continue;
      const i = idx(x, y);
      if (!this.w.owned[i] || this.w.road[i] || this.w.bld[i]) continue;
      const t = this.w.terrain[i]; if (t === T.MOUNTAIN) continue;
      const c = t === T.WATER ? BRIDGE_COST : ROAD_COST + (t === T.FOREST ? FOREST_CLEAR_COST : 0);
      if (!this.s.cheats && this.s.money < cost + c) break;
      this.w.road[i] = 1; this.w.zone[i] = 0; if (t === T.FOREST) this.w.terrain[i] = T.GRASS;
      cost += c; n++;
      this.markDirty(x - 1, y - 1, 3, 3);
    }
    if (n) { this.spend(cost); this.w.computeRoadDist(); this.powerDirty = true; this.w.version++; this.game.emit('roadsChanged', {}); }
    return { ok: n > 0, n, cost };
  }

  bulldozeRect(x0, y0, x1, y1) {
    let n = 0;
    const [ax, bx] = [Math.min(x0, x1), Math.max(x0, x1)], [ay, by] = [Math.min(y0, y1), Math.max(y0, y1)];
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) {
      if (!inBounds(x, y)) continue;
      const i = idx(x, y); if (!this.w.owned[i]) continue;
      const b = this.bAt(x, y);
      if (b) { if (this.demolish(x, y).ok) n++; continue; }
      if (this.w.road[i]) { this.w.road[i] = 0; n++; this.markDirty(x - 1, y - 1, 3, 3); this.w.version++; continue; }
      if (this.w.terrain[i] === T.FOREST) { if (this.spend(FOREST_CLEAR_COST)) { this.w.terrain[i] = T.GRASS; n++; this.markDirty(x, y); } }
    }
    if (n) { this.w.computeRoadDist(); this.powerDirty = true; this.servicesDirty = true; this.game.emit('roadsChanged', {}); }
    return { ok: n > 0, n };
  }

  // ---------- simulation ----------
  dailyTick() {
    const s = this.s;
    s.day++;
    if (this.powerDirty || s.day % 3 === 0) this.computePower();
    if (this.servicesDirty || s.day % 5 === 0) this.computeServices();
    this.computeStats();
    this.growth();
    this.game.emit('day', s);
    if (s.day % DAYS_PER_MONTH === 0) this.monthly();
  }

  // National grid: every power plant feeds one pool. Any building / zone with road access (or the
  // capital) is connected. If demand exceeds supply, a deterministic subset browns out.
  computePower() {
    this.powerDirty = false;
    const w = this.w, s = this.s;
    let gen = 0, use = 0; const consumers = [];
    for (const b of Object.values(s.buildings)) {
      const def = BUILDINGS[b.type];
      if (b.destroyed) { b.powered = false; continue; }
      if (def.fx.powerGen) { gen += def.fx.powerGen; b.powered = true; continue; }
      const u = def.grown ? ZONE_STATS[def.id].powerUse[b.level] : (def.fx.powerUse || 2);
      use += u; consumers.push(b);
    }
    const ratio = use > 0 ? gen / use : 9;
    const week = (s.day / 7) | 0;
    for (const b of consumers) b.powered = s.cheats || ratio >= 1 || hash2(b.x, b.y, week) < ratio;
    w.power.fill(0);
    const spare = gen > use;
    for (let i = 0; i < N * N; i++) {
      if (w.bld[i]) { const b = s.buildings[w.bld[i]]; w.power[i] = b && b.powered ? 1 : 0; }
      else if (w.road[i] || (w.zone[i] && w.roadDist[i] <= 3)) w.power[i] = spare || s.cheats ? 1 : 0;
    }
    s.stats.powerGen = gen; s.stats.powerUse = use;
  }

  computeServices() {
    this.servicesDirty = false;
    const w = this.w, s = this.s;
    w.safety.fill(0); w.health.fill(0); w.education.fill(0); w.fun.fill(0); w.fire.fill(0); w.pollution.fill(0); w.water.fill(0);
    const lvBonus = new Float32Array(N * N);
    let waterCap = 0;
    const layer = { safety: w.safety, health: w.health, education: w.education, fun: w.fun, fire: w.fire };
    for (const b of Object.values(s.buildings)) {
      const def = BUILDINGS[b.type]; const fx = def.fx;
      if (b.destroyed) continue;
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const active = b.powered || s.cheats;
      if (def.grown) {
        if (def.id === 'ind' && !b.abandoned) splat(w.pollution, cx, cy, 3 + b.level, 10 + b.level * 6, 'add');
        if (def.id === 'com' && b.level === 3) splat(lvBonus, cx, cy, 4, 6, 'add');
        continue;
      }
      const r = fx.radius || 0;
      if (fx.service && active && layer[fx.service]) splat(layer[fx.service], cx, cy, r, 1, 'max');
      if (fx.landValue && r) splat(lvBonus, cx, cy, r, fx.landValue, 'add');
      if (fx.pollution && r) splat(w.pollution, cx, cy, r, fx.pollution, 'add');
      if (fx.waterCap) { waterCap += fx.waterCap; splat(w.water, cx, cy, fx.radius || 6, 1, 'set'); }
    }
    s.stats.waterCap = s.cheats ? Math.max(waterCap, s.stats.pop * 2 + 1000) : waterCap;
    if (s.cheats) w.water.fill(1);
    // land value
    for (let i = 0; i < N * N; i++) {
      const t = w.terrain[i]; if (t === T.WATER) { w.landValue[i] = 0; continue; }
      const cd = w.coastDist[i];
      let lv = 22;
      if (cd <= 2) lv += 28; else if (cd <= 5) lv += 14; else if (cd <= 9) lv += 6;
      lv += lvBonus[i];
      lv += w.fun[i] * 14 + w.safety[i] * 8 + w.education[i] * 6 + w.health[i] * 6;
      lv -= Math.min(60, w.pollution[i] * 1.1);
      w.landValue[i] = clamp(lv, 0, 100);
    }
    function splat(arr, cx, cy, r, v, mode) {
      const r2 = r * r;
      for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        if (!inBounds(x, y)) continue;
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy; const d2 = dx * dx + dy * dy; if (d2 > r2) continue;
        const f = 1 - Math.sqrt(d2) / (r + 0.001);
        const i = idx(x, y);
        if (mode === 'set') arr[i] = v;
        else if (mode === 'max') arr[i] = Math.max(arr[i], v * Math.min(1, f * 1.6));
        else arr[i] += v * f;
      }
    }
  }

  computeStats() {
    const s = this.s, st = s.stats;
    let pop = 0, comJobs = 0, indJobs = 0, svcJobs = 0, tourism = 0, defense = 0, fxFreedom = 0, fxHappy = 0;
    let rD = 0, cD = 0, iD = 0;
    let resTiles = 0, svcSum = 0, polSum = 0;
    for (const b of Object.values(s.buildings)) {
      const def = BUILDINGS[b.type];
      if (b.destroyed) continue;
      if (def.grown) {
        if (b.abandoned) continue;
        const cap = ZONE_STATS[def.id].cap[b.level];
        const occ = Math.min(1, (s.day - b.built + 5) / 25);
        if (def.id === 'res') {
          pop += cap * occ; resTiles++;
          const i = idx(b.x, b.y), w = this.w;
          svcSum += (w.safety[i] + w.health[i] + w.education[i] + w.fun[i] + (w.water[i] ? 1 : 0)) / 5;
          polSum += w.pollution[i];
        } else if (def.id === 'com') comJobs += cap * occ; else indJobs += cap * occ;
        continue;
      }
      const fx = def.fx; const active = b.powered || s.cheats || fx.powerGen;
      if (!active) continue;
      svcJobs += fx.jobs || 0; tourism += fx.tourism || 0; defense += fx.defense || 0;
      fxFreedom += fx.freedom || 0; fxHappy += fx.happiness || 0;
      rD += fx.rDemand || 0; cD += fx.cDemand || 0; iD += fx.iDemand || 0;
    }
    // modifiers (events, policies, geopolitics). Each: {rDemand,cDemand,iDemand,happiness,freedom,income,tourism,defense, until}
    const mods = this.activeModifiers();
    for (const m of mods) {
      rD += m.rDemand || 0; cD += m.cDemand || 0; iD += m.iDemand || 0; fxHappy += m.happiness || 0; fxFreedom += m.freedom || 0;
      tourism += m.tourism || 0; defense += m.defense || 0;
    }
    pop = Math.round(pop);
    const jobs = Math.round(comJobs + indJobs + svcJobs);
    const workers = Math.round(pop * 0.55);
    const unemployment = workers > 0 ? clamp((workers - jobs) / workers, 0, 1) : 0;
    st.pop = pop; st.jobs = jobs; st.workers = workers; st.comJobs = Math.round(comJobs); st.indJobs = Math.round(indJobs);
    st.tourism = tourism; st.defense = defense; st.unemployment = unemployment;
    let roads = 0; for (let i = 0; i < N * N; i++) roads += this.w.road[i] ? 1 : 0; st.roads = roads;

    const tx = s.taxes; const avgTax = (tx.r + tx.c + tx.i) / 3;
    // Freedom index
    let freedom = 72 - (avgTax - 5) * 3.2 + fxFreedom;
    s.freedom = clamp(lerp(s.freedom, clamp(freedom, 0, 100), 0.08), 0, 100);
    // Happiness
    const svc = resTiles ? svcSum / resTiles : 0.5;
    const pol = resTiles ? polSum / resTiles : 0;
    const powerShort = st.powerUse > st.powerGen ? clamp((st.powerUse - st.powerGen) / Math.max(1, st.powerUse), 0, 1) : 0;
    const waterShort = pop > st.waterCap ? clamp((pop - st.waterCap) / Math.max(1, pop), 0, 1) : 0;
    const ramp = clamp(pop / 900, 0.15, 1);
    const early = pop < 400 ? 10 * (1 - pop / 400) : 0;
    let happy = 56 + svc * 28 + early - pol * 0.4 - (tx.r - 6) * 2.5 - unemployment * 28 * ramp - powerShort * 20 * Math.max(0.4, ramp) - waterShort * 16 + fxHappy + (s.freedom - 60) * 0.25;
    s.happiness = clamp(lerp(s.happiness, clamp(happy, 0, 100), 0.06), 0, 100);
    s.approval = clamp(lerp(s.approval, s.happiness * 0.6 + s.freedom * 0.4, 0.05), 0, 100);

    // Demand
    const earlyD = pop < 400 ? 35 : pop < 1500 ? 15 : 0;
    const attract = (s.freedom - 55) * 0.5 + (s.happiness - 50) * 0.4 + earlyD;
    const R = ((jobs - workers) / Math.max(60, workers)) * 70 + attract - (tx.r - 6) * 5 + rD - waterShort * 40 - powerShort * 30;
    const C = ((pop * 0.22 + tourism * 1.5 - comJobs) / Math.max(40, comJobs)) * 60 - (tx.c - 6) * 5 + cD + (pop > 30 ? 0 : -30);
    const I = ((pop * 0.28 - indJobs) / Math.max(40, indJobs)) * 60 - (tx.i - 6) * 5 + iD + (earlyD ? 15 : 0);
    s.demand.r = lerp(s.demand.r, clamp(R, -100, 100), 0.15);
    s.demand.c = lerp(s.demand.c, clamp(C, -100, 100), 0.15);
    s.demand.i = lerp(s.demand.i, clamp(I, -100, 100), 0.15);

    // milestones
    let mi = 0; for (let k = 0; k < MILESTONES.length; k++) if (pop >= MILESTONES[k].pop) mi = k;
    if (mi > s.milestone) { s.milestone = mi; this.game.emit('milestone', { ...MILESTONES[mi], index: mi }); }
  }

  activeModifiers() {
    const s = this.s; const out = [];
    for (const [k, m] of Object.entries(s.modifiers)) {
      if (m.until != null && m.until < s.day) { delete s.modifiers[k]; continue; }
      out.push(m);
    }
    return out;
  }
  // modules use this to add a temporary or permanent effect
  addModifier(key, mod) { this.s.modifiers[key] = mod; }
  removeModifier(key) { delete this.s.modifiers[key]; }

  growth() {
    const w = this.w, s = this.s, cheats = s.cheats;
    const dm = [0, s.demand.r, s.demand.c, s.demand.i];
    const speedMul = s.growthBoost || 1;
    for (let i = 0; i < N * N; i++) {
      const z = w.zone[i]; if (!z) continue;
      const x = i % N, y = (i / N) | 0;
      const id = w.bld[i];
      const hasRoad = w.roadDist[i] <= 3;
      const powered = w.power[i] || cheats;
      if (!id) {
        if (!hasRoad || !powered) continue;
        const d = dm[z];
        if (d < -10 && !cheats) continue;
        const p = cheats ? 0.5 : (0.015 + Math.max(0, d) / 100 * 0.09) * speedMul;
        if (Math.random() < p) {
          this._create(ZONE_TYPE_BY_ZONE[z], x, y, { level: 1 });
        }
      } else {
        const b = s.buildings[id]; if (!b || !BUILDINGS[b.type].grown || b.x !== x || b.y !== y) continue;
        if (b.destroyed) continue; // rubble: waits for a rebuild
        // abandonment
        if (!hasRoad || (!b.powered && !cheats)) {
          const k = this.noPowerDays.get(id) || 0; this.noPowerDays.set(id, k + 1);
          if (k > 25 && !b.abandoned) { b.abandoned = true; this.markDirty(x, y); }
          continue;
        } else { this.noPowerDays.delete(id); if (b.abandoned && Math.random() < 0.05) { b.abandoned = false; this.markDirty(x, y); } }
        if (b.abandoned) continue;
        const d = dm[z]; const lv = w.landValue[i];
        if (b.level < 3) {
          const needLV = b.level === 1 ? 32 : 52;
          const hasWater = w.water[i] || cheats;
          const edu = b.level === 2 ? (w.education[i] > 0.15 || z !== 1) : true;
          const age = s.day - b.built;
          if ((lv >= needLV && d > -20 && hasWater && edu && age > 25) || cheats) {
            const p = cheats ? 0.08 : 0.005 + Math.max(0, d) / 100 * 0.02;
            if (Math.random() < p * speedMul) this.setLevel(b, b.level + 1);
          }
        } else if (d < -50 && Math.random() < 0.002) this.setLevel(b, b.level - 1);
      }
    }
  }

  monthly() {
    const s = this.s, st = s.stats;
    const lines = {};
    const tx = s.taxes;
    lines['Residential tax'] = st.pop * tx.r * 0.09;
    lines['Commercial tax'] = st.comJobs * tx.c * 0.12;
    lines['Industrial tax'] = st.indJobs * tx.i * 0.12;
    let bInc = 0, upkeep = 0;
    for (const b of Object.values(s.buildings)) {
      const def = BUILDINGS[b.type]; if (def.grown || b.destroyed) continue;
      upkeep += def.upkeep || 0;
      if ((b.powered || def.fx.powerGen || s.cheats) && def.fx.income) bInc += def.fx.income;
    }
    lines['Enterprises'] = bInc;
    lines['Tourism'] = st.tourism * 6;
    let modInc = 0, modExp = 0;
    for (const m of this.activeModifiers()) { if (m.income > 0) modInc += m.income; if (m.income < 0) modExp += -m.income; }
    if (modInc) lines['Deals & treaties'] = modInc;
    lines['Building upkeep'] = -upkeep;
    lines['Road maintenance'] = -st.roads * 0.6;
    if (modExp) lines['Obligations'] = -modExp;
    // let modules add lines
    this.game.emit('budget', lines);
    let inc = 0, exp = 0;
    for (const v of Object.values(lines)) { if (v >= 0) inc += v; else exp += -v; }
    for (const k in lines) lines[k] = Math.round(lines[k]);
    s.budget = { income: Math.round(inc), expense: Math.round(exp), lines };
    if (!s.cheats) s.money += Math.round(inc - exp);
    s.history.push({ day: s.day, pop: st.pop, money: Math.round(s.money), happiness: Math.round(s.happiness), freedom: Math.round(s.freedom), net: Math.round(inc - exp) });
    if (s.history.length > 240) s.history.shift();
    this.game.emit('month', s);
    if (s.day % (DAYS_PER_MONTH * 12) === 0) this.game.emit('year', s);
  }
}
function lerp(a, b, t) { return a + (b - a) * t; }
