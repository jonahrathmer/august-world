// IMMIGRATION & PEOPLE — communities, recruitment, visas, arrival waves (ship / plane cinematics),
// Welcome Parties, tiny walking citizens, cultural festivals (dragon parade!), community requests,
// and resident blurbs in the building inspector. State lives in game.state.mods.migration.
import * as THREE from 'three';
import { N, T, LAND_H, idx, inBounds, DAYS_PER_MONTH, MONTHS } from '../core/constants.js';
import { BUILDINGS, BUILDING_LIST } from '../core/catalog.js';
import { dateOf } from '../core/sim.js';
import { CULTURES, CULTURE_BY_ID } from './cultures.js';
import { FOUNDERS, STATUS, ARRIVAL, INVITE, CAMPAIGNS, VISAS, FESTIVALS, REQUESTS, RESIDENTS, GRUMBLE, THANKS, COUNTRY_KEYS, LOCATION_CULTURE } from './migration/data.js';
import { Crowd } from './migration/crowd.js';
import { Particles, Fireworks, buildShip, buildPlane, Parade } from './migration/fx.js';
import { openPanel, openPicker, renderPanel, residentSection, injectCSS } from './migration/panel.js';

const ALL = [FOUNDERS, ...CULTURES];
const SHIP_SCALE = 1.0;
const BY_ID = { founders: FOUNDERS, ...CULTURE_BY_ID };
const IDS = ALL.map(c => c.id);
const rnd = (a) => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k] ?? '');
const stripTags = (s) => String(s ?? '').replace(/<[^>]*>/g, '');
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// Recurring-toast gaps (real play seconds, via game.director.toastOk); when refused, the news goes to the August Times ticker.
const GAP = { wave: 75, fest: 45, req: 40, party: 60 };

export function install(game) {
  const M = new Migration(game);
  game.migration = M;
  return M;
}

class Migration {
  constructor(game) {
    this.game = game;
    this.ALL = ALL; this.BY_ID = BY_ID; this.CAMPAIGNS = CAMPAIGNS; this.VISAS = VISAS; this.FESTIVALS = FESTIVALS; this.STATUS = STATUS;
    this.lastInput = performance.now();
    this.playTime = 0;
    this.weightsCache = null;
    injectCSS();
    this.ensureState();

    // ---- visuals
    const scene = game.gfx.scene;
    this.fxRoot = new THREE.Group(); this.fxRoot.name = 'migration-fx'; scene.add(this.fxRoot);
    this.pNorm = new Particles(scene, 1800, false);
    this.pAdd = new Particles(scene, 2200, true);
    this.fireworks = new Fireworks(this.pAdd);
    this.ship = buildShip(); this.ship.scale.setScalar(SHIP_SCALE); this.fxRoot.add(this.ship);
    this.plane = buildPlane(); this.fxRoot.add(this.plane);
    this.crowd = new Crowd(game, this);
    this.syncCrowdCultures();
    this.arrival = null; this.festVis = null; this.parade = null;

    // ---- UI
    this.topBtn = game.ui.addTopButton({ id: 'migration', icon: '🛂', label: 'Immigration Office', onClick: () => openPanel(this) });
    game.ui.addFlyoutItem?.('culture', { id: 'mig-welcome', name: 'Welcome Party', icon: '🎉', desc: 'Invite a community to settle near your homes. Confetti included. Pick who to invite!', cost: 'from ₳' + this.inviteCost().toLocaleString(), size: 'pick a culture', onClick: () => openPicker(this) });
    game.ui.addFlyoutItem?.('culture', { id: 'mig-office', name: 'Immigration Office', icon: '🛂', desc: 'Communities, recruitment campaigns abroad, visa policies, festivals.', cost: 'open', size: '', onClick: () => openPanel(this) });
    game.ui.addPanelSection((b) => residentSection(this, b));
    this.registerInviteTool();

    // ---- events
    game.on('gameStarted', () => { this.ensureState(true); this.syncCrowdCultures(); });
    game.on('stateLoaded', () => { this.ensureState(); this.reapplyVisas(); this.syncCrowdCultures(); });
    game.on('day', () => this.daily());
    game.on('budget', (lines) => this.budget(lines));
    game.on('tick', (dt) => this.tick(dt));
    game.on('built', ({ building }) => { if (BUILDINGS[building.type]?.culture) this.weightsCache = null; });
    for (const ev of ['pointerdown', 'wheel', 'keydown']) window.addEventListener(ev, () => { this.lastInput = performance.now(); }, { passive: true });
    game.gfx.updaters.add((dt, t) => this.frame(dt, t));
    this.updateBadge();
  }

  get st() { return this.game.state.mods.migration; }

  ensureState(fresh = false) {
    const s = this.game.state; s.mods = s.mods || {};
    let m = s.mods.migration;
    if (!m || fresh && !m.started) {
      m = s.mods.migration = {
        v: 1, started: true, comm: {}, pending: {}, mood: {}, visas: {}, campaigns: {}, boosts: {},
        firstWaveDone: false, firstWaveAt: 140 + Math.random() * 60, nextWaveDay: 0, queued: [],
        festival: null, celebrated: {}, festSeen: {}, request: null, nextRequestDay: 200,
        yearArrivals: 0, totalArrivals: 0, monthArrivals: 0, waves: 0, invites: 0, playTime: 0, yearMark: 0,
      };
    }
    for (const id of IDS) { if (m.comm[id] == null) m.comm[id] = 0; if (m.mood[id] == null) m.mood[id] = 0; }
    if (!m.festSeen || typeof m.festSeen !== 'object') {   // older saves: festivals already shown count as seen
      m.festSeen = {};
      if (m.firstFestDone) for (const f of FESTIVALS) if (m.celebrated?.[f.culture]) m.festSeen[f.id] = 1;
    }
    const pop = s.stats?.pop || 0;
    const tot = IDS.reduce((a, id) => a + m.comm[id], 0);
    if (tot === 0 && pop > 0) m.comm.founders = pop;
    this.playTime = m.playTime || 0;
    return m;
  }

  // ------------------------------------------------------------------ districts (defensive)
  districtCultureAt(x, y) {
    const d = this.game.districts; if (!d || !d.cultureAt) return null;
    try { const r = d.cultureAt(x, y); return r ? (typeof r === 'string' ? r : r.id || null) : null; } catch { return null; }
  }
  districtCounts() {
    const d = this.game.districts; if (!d || !d.tileCounts) return {};
    try { const r = d.tileCounts(); if (!r) return {}; if (r instanceof Map) return Object.fromEntries(r); return r; } catch { return {}; }
  }
  cultureBuildings() { // {cultureId: {count, attract}}
    const out = {};
    for (const b of Object.values(this.game.state.buildings)) {
      const d = BUILDINGS[b.type]; if (!d || !d.culture) continue;
      const o = out[d.culture] || (out[d.culture] = { count: 0, attract: 0 });
      o.count++;
      const a = d.fx?.attract;
      if (typeof a === 'number') o.attract += a; else if (a && typeof a === 'object') { for (const [k, v] of Object.entries(a)) { const q = out[k] || (out[k] = { count: 0, attract: 0 }); q.attract += +v || 0; } }
      else o.attract += 3;
    }
    return out;
  }
  geoFactor(id) {
    const g = this.game.state.mods.geopolitics; if (!g) return 1;
    const keys = COUNTRY_KEYS[id] || [];
    const pools = [g.relations, g.rel, g.countries, g.nations, g.diplomacy, g];
    for (const p of pools) {
      if (!p || typeof p !== 'object') continue;
      for (const k of keys) {
        let v = p[k] ?? p[k.toLowerCase?.()] ?? p[k.toUpperCase?.()];
        if (v && typeof v === 'object') v = v.relation ?? v.relations ?? v.rel ?? v.attitude ?? v.score ?? v.opinion;
        if (typeof v === 'number' && isFinite(v)) { const n = Math.abs(v) <= 1 ? v : v / 100; return clamp(1 + n * 0.6, 0.4, 1.8); }
      }
    }
    return 1;
  }

  // ------------------------------------------------------------------ attraction
  weights() {
    const s = this.game.state, m = this.st;
    const dist = this.districtCounts(), cb = this.cultureBuildings();
    const home = LOCATION_CULTURE[s.nation?.location];
    const out = {};
    for (const c of CULTURES) {
      let w = 1 + (home === c.id ? 1.2 : 0);
      w += Math.min(40, (+dist[c.id] || 0) * 0.12);
      w += (cb[c.id]?.attract || 0) * 0.8;
      const bo = m.boosts[c.id]; if (bo && bo.until >= s.day) w += bo.amt;
      for (const v of VISAS) if (m.visas[v.id]) w *= (v.likes[c.id] || v.likes['*'] || 1);
      w *= this.geoFactor(c.id);
      w *= 0.6 + clamp(this.moodOf(c.id), 0, 100) / 100 * 0.8;
      out[c.id] = Math.max(0.05, w);
    }
    let f = 6 + (s.happiness - 50) / 10;
    if (m.visas.open) f *= 0.6;
    out.founders = Math.max(1, f);
    return out;
  }
  moodOf(id) {
    const s = this.game.state, m = this.st;
    let v = s.happiness;
    if (id !== 'founders') {
      const d = this.districtCountsCached?.[id] || 0; if (d > 0) v += 8;
      v += Math.min(10, (this.cbCached?.[id]?.count || 0) * 3);
    } else v += 4;
    v += m.mood[id] || 0;
    if (m.festival && m.festival.culture === id) v += 10;
    return clamp(v, 0, 100);
  }
  moodEmoji(v) { return v > 80 ? '🤩' : v > 65 ? '😄' : v > 50 ? '🙂' : v > 35 ? '😐' : '😤'; }

  totals() { const m = this.st; let t = 0; for (const id of IDS) t += m.comm[id]; return t; }
  diversity() {
    const m = this.st; const t = this.totals(); if (t < 1) return 0;
    let s2 = 0; for (const id of IDS) { const p = m.comm[id] / t; s2 += p * p; }
    const max = 1 - 1 / IDS.length;
    return Math.round((1 - s2) / max * 100);
  }
  pendingTotal() { const p = this.st.pending; let t = 0; for (const k in p) t += p[k]; return Math.round(t); }

  syncCrowdCultures() {
    const m = this.st; const s = this.game.state;
    const nc = (s.nation?.colors || []).map(c => parseInt(String(c).replace('#', ''), 16)).filter(n => !isNaN(n));
    const list = ALL.map(c => ({ id: c.id, skin: c.skin, outfit: c.id === 'founders' && nc.length ? [...nc, 0xffffff, 0x2a6fdb] : c.outfit, weight: Math.max(0, m.comm[c.id] || 0) }));
    if (list.every(c => c.weight <= 0)) list[0].weight = 1;
    this.crowd.setCultures(list);
  }

  // ------------------------------------------------------------------ daily sim
  daily() {
    const g = this.game, s = g.state, m = this.st; if (!m) return;
    const day = s.day;
    if (day % 5 === 0 || !this.weightsCache) { this.districtCountsCached = this.districtCounts(); this.cbCached = this.cultureBuildings(); this.weightsCache = this.weights(); }
    const W = this.weightsCache;
    // ---- reconcile communities with population
    const pop = s.stats.pop || 0;
    let tot = this.totals();
    if (pop > tot + 0.01) {
      let add = pop - tot; let imm = 0;
      for (const c of Object.keys(m.pending)) {
        const take = Math.min(add, m.pending[c]); if (take <= 0) continue;
        m.comm[c] += take; m.pending[c] -= take; add -= take; if (c !== 'founders') imm += take;
        if (m.pending[c] < 0.5) delete m.pending[c];
        if (add <= 0) break;
      }
      if (add > 0) {
        let wt = 0; for (const id of IDS) wt += W[id] || 0;
        for (const id of IDS) { const a = add * (W[id] || 0) / wt; m.comm[id] += a; if (id !== 'founders') imm += a; }
      }
      m.yearArrivals += imm; m.totalArrivals += imm; m.monthArrivals += imm;
    } else if (pop < tot - 0.01) {
      const k = tot > 0 ? pop / tot : 0; for (const id of IDS) m.comm[id] *= k;
    }
    // pending arrivals that never find housing slowly give up
    for (const c of Object.keys(m.pending)) { m.pending[c] *= 0.996; if (m.pending[c] < 0.5) delete m.pending[c]; }
    for (const id of IDS) if (m.mood[id]) m.mood[id] *= 0.985;
    if (day % 3 === 0) this.syncCrowdCultures();
    if (day % (DAYS_PER_MONTH * 12) === 0) m.yearArrivals = 0;

    // ---- waves
    for (let k = m.queued.length - 1; k >= 0; k--) {
      const q = m.queued[k];
      if (day >= q.day) { m.queued.splice(k, 1); if (!this.arrival) this.wave(q.culture, { mult: q.mult || 1.3, campaign: q.city }); else q.day = day + 6, m.queued.push(q); }
    }
    if (m.firstWaveDone && day >= m.nextWaveDay && pop >= 40 && !this.arrival) {
      this.wave(null, {});
    }
    // ---- festivals: month start, or a community's first big moment
    const date = dateOf(day);
    if (day % DAYS_PER_MONTH === 1) this.monthlyFestival(date.month);
    if (!m.festival && pop >= 60 && day % 4 === 0) {
      for (const c of CULTURES) {
        if (m.celebrated[c.id] || m.comm[c.id] < 40) continue;
        // the community's own festival only in its calendar month; earlier, they throw a welcome party instead
        const fs = FESTIVALS.filter(x => x.culture === c.id); if (!fs.length) continue;
        const f = fs.find(x => x.month === date.month);
        m.celebrated[c.id] = true;
        if (f) this.startFestival(f.id, { first: true }); else this.welcomeParty(c, fs[0]);
        break;
      }
    }
    if (m.festival && day > m.festival.until) { m.festival = null; this.updateBadge(); }
    // ---- requests
    this.requestsDaily(day);
    if (g.ui.modalKind === 'migration' && day % 2 === 0) renderPanel(this);
  }

  budget(lines) {
    const m = this.st; if (!m) return;
    for (const v of VISAS) {
      if (!m.visas[v.id]) continue;
      if (v.monthly) lines[`${v.icon} ${v.name}`] = v.monthly;
      if (v.perArrival) lines[`${v.icon} Golden Visa sales`] = Math.round((m.monthArrivals || 0) * v.perArrival);
    }
    m.monthArrivals = 0;
  }

  // ------------------------------------------------------------------ visas & campaigns
  toggleVisa(id) {
    const m = this.st, v = VISAS.find(x => x.id === id); if (!v) return;
    m.visas[id] = !m.visas[id];
    if (m.visas[id]) { this.game.sim.addModifier('mig_visa_' + id, { ...v.mod, until: null }); this.game.notify(`${v.icon} ${v.name} enacted. ${visaQuip(id)}`, 'news'); this.game.emit('sfx', 'cash'); }
    else { this.game.sim.removeModifier('mig_visa_' + id); this.game.notify(`${v.icon} ${v.name} repealed.`, 'info'); this.game.emit('sfx', 'click'); }
    this.weightsCache = null;
  }
  reapplyVisas() { const m = this.st; for (const v of VISAS) { if (m.visas[v.id]) this.game.sim.addModifier('mig_visa_' + v.id, { ...v.mod, until: null }); else this.game.sim.removeModifier('mig_visa_' + v.id); } }

  campaignCost() { return Math.round((2000 + (this.game.state.stats.pop || 0) * 0.35) / 50) * 50; }
  campaignCooldown(id) { const m = this.st; return Math.max(0, (m.campaigns[id] || 0) - this.game.state.day); }
  runCampaign(id) {
    const g = this.game, m = this.st, c = CAMPAIGNS.find(x => x.id === id); if (!c) return false;
    if (this.campaignCooldown(id) > 0) { g.notify(`📢 The ${c.city} billboard is still up. Patience.`, 'bad'); g.emit('sfx', 'error'); return false; }
    const cost = this.campaignCost();
    if (!g.sim.spend(cost)) { g.notify('Not enough ₳ for a billboard abroad', 'bad'); g.emit('sfx', 'error'); return false; }
    const day = g.state.day;
    m.campaigns[id] = day + 45;
    m.boosts[c.culture] = { amt: 12, until: day + 90 };
    m.queued.push({ day: day + 6 + ((Math.random() * 8) | 0), culture: c.culture, mult: 1.4, city: c.city });
    this.weightsCache = null;
    const cu = BY_ID[c.culture];
    g.notify(`📢 Billboards in ${c.city}: ${c.slogan} ${cu.demonym} are packing their bags!`, 'news');
    g.emit('sfx', 'cash');
    return true;
  }

  // ------------------------------------------------------------------ waves
  pickImmigrantCulture() {
    const W = this.weightsCache || this.weights(); let tot = 0;
    for (const c of CULTURES) tot += W[c.id];
    let r = Math.random() * tot;
    for (const c of CULTURES) { r -= W[c.id]; if (r <= 0) return c.id; }
    return CULTURES[0].id;
  }
  waveSize(mult = 1) { const pop = this.game.state.stats.pop || 0; return Math.round(clamp(14 + pop * 0.045, 14, 650) * mult * (this.st.visas.open ? 1.5 : 1)); }

  // trigger an arrival wave (also used for testing: game.migration.wave('brazilian'))
  wave(cultureId, opts = {}) {
    const g = this.game, s = g.state, m = this.st;
    const c = cultureId || this.pickImmigrantCulture();
    const cu = BY_ID[c] || FOUNDERS;
    const n = Math.max(6, Math.round(opts.n || this.waveSize(opts.mult || 1)));
    m.pending[c] = (m.pending[c] || 0) + n;
    m.waves++;
    const interval = (70 + Math.random() * 60) * (m.visas.open ? 0.6 : 1) * (s.happiness > 70 ? 0.85 : 1);
    m.nextWaveDay = s.day + Math.round(interval);
    g.sim.addModifier('mig_wave', { rDemand: 22, until: s.day + 30 });
    const airport = Object.values(s.buildings).find(b => b.type === 'airport');
    const useAir = opts.mode === 'plane' || (opts.mode !== 'ship' && airport && Math.random() < 0.5);
    const lines = ARRIVAL[c] || ARRIVAL.founders;
    const head = fill(rnd(useAir && airport ? lines.plane : lines.ship), { n: n.toLocaleString(), m: Math.max(1, Math.round(n * 0.93)).toLocaleString() });
    const first = opts.first;
    const ok = useAir && airport ? this.startPlane(c, n, airport) : this.startShip(c, n);
    const focus = ok && this.arrival ? this.arrival.focus : null;
    const msg = first ? `🎊 Your first immigrants have arrived! ${head}` : head;
    if (first || opts.campaign || this.toastOk('mig-wave', GAP.wave)) {
      this.announce(msg, 'news', 7000, focus, first, '👀 Watch the arrival');
      g.emit('sfx', first ? 'fanfare' : 'notify');
    } else {
      this.headline(`${cu.flag || ''} ${stripTags(head)}`, '🚢', 'people');
      if (focus) this.maybeNudge(focus, false, { offer: false });
    }
    this.updateBadge();
    if (g.ui.modalKind === 'migration') renderPanel(this);
    return { culture: c, n };
  }

  // find a coast tile near (ax,ay) with a clear sea lane outward
  findDock() {
    const w = this.game.world, s = this.game.state;
    const port = Object.values(s.buildings).find(b => b.type === 'seaport') || Object.values(s.buildings).find(b => b.type === 'marina');
    let ax = N / 2, ay = N / 2;
    if (port) { ax = port.x + port.w / 2; ay = port.y + port.h / 2; }
    else { // no port: aim for the coast nearest the city's centre of mass
      let sx = 0, sy = 0, n = 0;
      for (const b of Object.values(s.buildings)) { sx += b.x + (b.w || 1) / 2; sy += b.y + (b.h || 1) / 2; n++; }
      if (n) { ax = sx / n; ay = sy / n; }
    }
    const cands = [];
    for (let y = 2; y < N - 2; y++) for (let x = 2; x < N - 2; x++) {
      const i = idx(x, y); if (w.terrain[i] === T.WATER || w.terrain[i] === T.MOUNTAIN || w.owned[i] !== 1 || w.coastDist[i] !== 1) continue;
      // prefer coast next to the city (roads nearby), then closeness to the port / capital
      cands.push([x, y, (x - ax) ** 2 + (y - ay) ** 2 + (port ? 0 : Math.min(7, w.roadDist[i]) * 400)]);
    }
    cands.sort((a, b) => a[2] - b[2]);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, -0.7071]];
    const isW = (x, y) => { const tx = Math.floor(x), ty = Math.floor(y); return !inBounds(tx, ty) || w.terrain[idx(tx, ty)] === T.WATER; };
    for (let k = 0; k < Math.min(cands.length, 400); k++) {
      const [x, y] = cands[k];
      for (const [dx, dy] of dirs) {
        if (!isW(x + 0.5 + dx * 1.2, y + 0.5 + dy * 1.2)) continue;
        let ok = true;
        for (let r = 1.2; r < 34 && ok; r += 0.6) {
          const px = x + 0.5 + dx * r, py = y + 0.5 + dy * r;
          if (!isW(px, py)) ok = false;
          else if (r > 2.4 && (!isW(px - dy * 1.8, py + dx * 1.8) || !isW(px + dy * 1.8, py - dx * 1.8))) ok = false;
        }
        if (ok) return { x, y, dx, dy };
      }
    }
    return null;
  }

  startShip(c, n) {
    const dock = this.findDock(); if (!dock) return false;
    this.endArrival();
    const cu = BY_ID[c] || FOUNDERS;
    const acc = cu.palette?.accent || [0xe8b931, 0xffffff, 0x0e3b2e];
    const ud = this.ship.userData;
    ud.funnelMat.color.setHex(acc[0]); ud.stripeMat.color.setHex(acc[1] ?? 0xffffff);
    ud.flagMats.forEach((mm, k) => mm.color.setHex(acc[k % acc.length]));
    const lx = dock.x + 0.5 + dock.dx * 0.5, lz = dock.y + 0.5 + dock.dy * 0.5; // land edge
    const SS = SHIP_SCALE, off = 2.4 * SS + 1.5; // bow stays clear of the shallows
    const stop = new THREE.Vector3(lx + dock.dx * off, 0, lz + dock.dy * off);
    const from = new THREE.Vector3(lx + dock.dx * 38, 0, lz + dock.dy * 38);
    this.ship.visible = true; this.ship.position.copy(from);
    this.ship.rotation.set(0, Math.atan2(dock.dy, -dock.dx), 0); // bow (+x) faces -dir
    const deck = this.crowd.reservePuppets(c, 12);
    const deckPos = deck.map((_, k) => [(-1.5 + (k % 6) * 0.36 + Math.random() * 0.08) * SS, ((k < 6 ? -0.2 : 0.2) + Math.random() * 0.06) * SS]);
    this.arrival = { kind: 'ship', c, n, t: 0, phase: 'in', from, stop, dock, deck, deckPos, smokeT: 0, focus: { x: lx + dock.dx * 4, z: lz + dock.dy * 4 } };
    return true;
  }
  startPlane(c, n, ap) {
    this.endArrival();
    const y = ap.y + ap.h / 2;
    const touch = new THREE.Vector3(ap.x + 0.6, LAND_H + 0.02, y), end = new THREE.Vector3(ap.x + ap.w - 1.2, LAND_H + 0.02, y);
    const from = new THREE.Vector3(ap.x - 34, 7.5, y);
    this.plane.visible = true; this.plane.position.copy(from); this.plane.rotation.set(0, 0, 0);
    this.arrival = { kind: 'plane', c, n, t: 0, phase: 'in', from, touch, end, ap, focus: { x: ap.x + ap.w / 2, z: y } };
    return true;
  }
  endArrival() {
    const a = this.arrival; if (!a) return;
    if (a.deck) this.crowd.releasePuppets(a.deck);
    this.ship.visible = false; this.plane.visible = false; this.arrival = null;
  }

  updateArrival(dt, t) {
    const a = this.arrival; if (!a) return;
    const paused = this.game.paused; const step = paused ? 0 : dt;
    a.t += step;
    if (a.kind === 'ship') {
      const S = this.ship; const dur = 11;
      if (a.phase === 'in') {
        const k = Math.min(1, a.t / dur); const e = 1 - Math.pow(1 - k, 3);
        S.position.lerpVectors(a.from, a.stop, e);
        if (k >= 1) { a.phase = 'dock'; a.t = 0; this.disembark(a); }
      } else if (a.phase === 'dock') {
        if (a.t > 9) { a.phase = 'out'; a.t = 0; }
      } else if (a.phase === 'out') {
        const k = Math.min(1, a.t / 12); const e = k * k;
        S.position.lerpVectors(a.stop, a.from, e);
        S.rotation.y = Math.atan2(a.dock.dy, -a.dock.dx) + Math.min(1, a.t / 3) * Math.PI;
        if (k >= 1) { this.endArrival(); return; }
      }
      S.position.y = Math.sin(t * 1.3) * 0.025;
      S.rotation.z = Math.sin(t * 0.9) * 0.015; S.rotation.x = Math.sin(t * 1.1) * 0.012;
      S.userData.flag.rotation.y = Math.sin(t * 3) * 0.3;
      // funnel smoke & wake
      a.smokeT -= step;
      if (a.smokeT <= 0 && !paused) {
        a.smokeT = 0.12;
        const cy = Math.cos(S.rotation.y), sy = Math.sin(S.rotation.y);
        const fx = S.position.x + cy * -1.25 * SHIP_SCALE, fz = S.position.z - sy * -1.25 * SHIP_SCALE;
        this.pNorm.spawn(fx, 1.25 * SHIP_SCALE, fz, 0.12, 0.35, 0.05, 3.2, 0.35, 0xdddddd, 0.45, 0, -0.05, 0.3);
        if (a.phase !== 'dock') {
          const bx = S.position.x + cy * -2.1 * SHIP_SCALE, bz = S.position.z - sy * -2.1 * SHIP_SCALE;
          for (let k = 0; k < 2; k++) this.pNorm.spawn(bx + (Math.random() - 0.5) * 0.6, 0.03, bz + (Math.random() - 0.5) * 0.6, 0, 0, 0, 2.5, 0.28, 0xffffff, 0.55, 0, 0, 0);
          const wx = S.position.x + cy * 2.3 * SHIP_SCALE, wz = S.position.z - sy * 2.3 * SHIP_SCALE;
          this.pNorm.spawn(wx, 0.05, wz, (Math.random() - 0.5) * 0.5, 0.3, (Math.random() - 0.5) * 0.5, 0.8, 0.12, 0xffffff, 0.7, 0, 1, 0.5);
        }
      }
      // deck passengers waving
      if (a.deck.length) {
        const cy = Math.cos(S.rotation.y), sy = Math.sin(S.rotation.y);
        for (let k = 0; k < a.deck.length; k++) {
          const [lx, lz] = a.deckPos[k];
          const wx = S.position.x + cy * lx + sy * lz, wz = S.position.z - sy * lx + cy * lz;
          this.crowd.setPuppet(a.deck[k], wx, S.position.y + 0.29 * SHIP_SCALE, wz, S.rotation.y + (lz > 0 ? 0 : Math.PI), paused ? 0 : 2);
        }
      }
    } else {
      const P = this.plane;
      if (a.phase === 'in') {
        const k = Math.min(1, a.t / 9);
        P.position.lerpVectors(a.from, a.touch, k);
        P.position.y = LAND_H + 0.02 + (a.from.y - LAND_H) * Math.pow(1 - k, 1.6);
        P.rotation.z = -0.08 * (1 - k) + 0.05 * Math.max(0, 1 - Math.abs(k - 0.92) * 12);
        if (k >= 1) { a.phase = 'roll'; a.t = 0; this.pNorm.spawn(a.touch.x, 0.3, a.touch.z, -0.4, 0.2, 0, 1.5, 0.4, 0xcccccc, 0.5, 0, 0, 0.5); }
      } else if (a.phase === 'roll') {
        const k = Math.min(1, a.t / 4); const e = 1 - Math.pow(1 - k, 2);
        P.position.lerpVectors(a.touch, a.end, e); P.rotation.z = 0;
        if (k >= 1) { a.phase = 'park'; a.t = 0; this.disembark(a); }
      } else if (a.phase === 'park') {
        if (a.t > 10) { a.phase = 'go'; a.t = 0; }
      } else {
        const k = Math.min(1, a.t / 6); P.scale.setScalar(0.85 * (1 - k)); if (k >= 1) { P.scale.setScalar(0.85); this.endArrival(); return; }
      }
    }
  }

  disembark(a) {
    const g = this.game; const vis = Math.min(46, Math.max(10, Math.round(a.n / 3)));
    let sx, sz;
    if (a.kind === 'ship') {
      this.crowd.releasePuppets(a.deck); a.deck = [];
      sx = a.dock.x + 0.5; sz = a.dock.y + 0.5;
      this.burst(sx, LAND_H + 0.2, sz, BY_ID[a.c]?.palette?.accent || [0xe8b931, 0xffffff], 70);
    } else { sx = a.end.x - 0.3; sz = a.end.z + 0.5; }
    const road = this.crowd.nearestRoad(sx, sz, 14);
    const rx = road ? road[0] + 0.5 : N / 2, rz = road ? road[1] + 0.5 : N / 2;
    this.crowd.spawnArrivals(a.c, vis, sx, sz, rx, rz, { stagger: 0.16, spread: 0.3 });
    g.emit('fx', { type: 'confetti', x: Math.floor(sx), y: Math.floor(sz) });
    g.emit('sfx', 'cash');
  }

  // ------------------------------------------------------------------ pacing helpers
  toastOk(key, gap) { const d = this.game.director; return !d || d.toastOk(key, gap); }
  headline(text, icon, cat = 'people') { this.game.emit('headline', { text: stripTags(text).trim(), icon, cat }); }
  // A toast that may carry a "watch" action: the camera flies there by itself when the player is idle,
  // otherwise the button lives INSIDE the toast (never over the toast stack). Fallback: a pill above the toolbar.
  announce(msg, type, duration, focus, important, label) {
    const g = this.game;
    const mode = focus ? this.nudgeMode(important) : 'none';
    g.notify(msg, type, { duration: mode === 'offer' ? Math.max(duration, 12000) : duration });
    if (mode === 'fly') this.flyNudge(focus);
    else if (mode === 'offer') this.offerWatch(focus, label, msg);
  }
  nudgeMode(important) {
    const g = this.game;
    const idle = performance.now() - this.lastInput > 6000;
    const tools = g.tools;
    const busy = (tools && (tools.dragging || (tools.tool && tools.tool !== 'select'))) || g.ui.modalKind || g.tutorialActive || g.cinematic;
    const cool = performance.now() - (this.lastNudge || -1e9) > (important ? 0 : 240000);
    if (idle && !busy && cool) return 'fly';
    return important || cool ? 'offer' : 'none';
  }
  // fly the camera to an event if the player is idle; offer a button otherwise
  maybeNudge(focus, important, opts = {}) {
    if (!focus) return;
    const mode = this.nudgeMode(important);
    if (mode === 'fly') this.flyNudge(focus);
    else if (mode === 'offer' && opts.offer !== false) this.offerWatch(focus);
  }
  flyNudge(focus) {
    const g = this.game;
    this.lastNudge = performance.now();
    const r = g.gfx.rig; const back = { tx: r.tx, tz: r.tz, dist: r.dist, yaw: r.yaw, pitch: r.pitch };
    g.gfx.flyTo({ tx: focus.x, tz: focus.z, dist: Math.min(r.dist, 26), pitch: 0.78 }, 2.6);
    const mark = this.lastInput;
    setTimeout(() => { if (this.lastInput === mark) g.gfx.flyTo(back, 2.5); }, 22000);
  }
  offerWatch(focus, label = '👀 Watch the arrival', msg = null) {
    if (this.watchBtn) { this.watchBtn.remove(); this.watchBtn = null; }
    const go = (b) => { this.game.gfx.flyTo({ tx: focus.x, tz: focus.z, dist: 24, pitch: 0.78 }, 2); b.remove(); if (this.watchBtn === b) this.watchBtn = null; this.game.emit('sfx', 'click'); };
    // preferred: inside the toast we just posted
    const toasts = this.game.ui && this.game.ui.toasts;
    const t = toasts && toasts.lastElementChild;
    const tm = t && t.querySelector && t.querySelector('.tm');
    const want = msg ? stripTags(msg).replace(/\s+/g, ' ').trim().slice(0, 24) : null;
    if (tm && want && tm.textContent.replace(/\s+/g, ' ').includes(want)) {
      const b = document.createElement('button'); b.className = 'mig-watch-in'; b.type = 'button'; b.textContent = label;
      b.onclick = (e) => { e.stopPropagation(); go(b); };
      tm.appendChild(b); this.watchBtn = b;
      return;
    }
    // fallback: its own slot, bottom-centre above the toolbar (clear of the toast column)
    const b = document.createElement('button'); b.className = 'mig-watch glass'; b.type = 'button'; b.textContent = label;
    b.onclick = () => go(b);
    (document.getElementById('ui') || document.body).appendChild(b);
    this.watchBtn = b; setTimeout(() => { b.remove(); if (this.watchBtn === b) this.watchBtn = null; }, 15000);
  }

  // ------------------------------------------------------------------ Welcome Party tool
  inviteCost() { return Math.round((600 + (this.game.state?.stats?.pop || 0) * 0.25) / 50) * 50; }
  registerInviteTool() {
    const g = this.game; if (!g.tools.registerTool) return;
    const w = () => g.world;
    g.tools.registerTool('mod:invite', {
      rect: false,
      tileOk: (x, y) => { const i = idx(x, y); const W = w(); return W.owned[i] === 1 && W.terrain[i] !== T.WATER && W.terrain[i] !== T.MOUNTAIN && W.roadDist[i] <= 4; },
      color: (arg) => (BY_ID[arg]?.palette?.accent?.[0]) ?? 0xffd166,
      label: (cnt, arg) => { const c = BY_ID[arg]; return c ? (cnt ? `🎉 Welcome ${c.demonym}  ₳${this.inviteCost().toLocaleString()}` : 'Throw the party near homes & roads') : ''; },
      apply: (tiles, a, b, arg) => this.invite(arg, tiles[0]),
    });
  }
  invite(cultureId, tile) {
    const g = this.game, s = g.state, m = this.st; const c = BY_ID[cultureId];
    if (!c) return { ok: false, why: 'Pick a community first' };
    if (!tile) return { ok: false, why: 'Throw the party near homes & roads' };
    const cost = this.inviteCost();
    if (!g.sim.spend(cost)) { g.emit('sfx', 'error'); return { ok: false, why: 'Not enough ₳ for the party' }; }
    const [x, y] = tile;
    const n = Math.round(clamp(10 + (s.stats.pop || 0) * 0.015, 10, 160));
    m.pending[cultureId] = (m.pending[cultureId] || 0) + n; m.invites++;
    m.mood[cultureId] = (m.mood[cultureId] || 0) + 6;
    // nearby homes get a little denser (more room for the newcomers)
    let up = 0;
    const res = Object.values(s.buildings).filter(b => b.type === 'res' && !b.abandoned && b.level < 3 && Math.abs(b.x - x) <= 4 && Math.abs(b.y - y) <= 4);
    res.sort((p, q) => p.level - q.level);
    for (const b of res) { if (up >= 2) break; g.sim.setLevel(b, b.level + 1); up++; }
    g.sim.addModifier('mig_party', { rDemand: 10, until: s.day + 20 });
    // fx
    const acc = c.palette?.accent || [0xe8b931, 0xffffff, 0xff5d8f];
    this.burst(x + 0.5, LAND_H + 0.3, y + 0.5, acc, 120);
    this.crowd.spawnParty(cultureId, 18, x + 0.5, y + 0.5, 0.85, 16, null);
    g.emit('fx', { type: 'confetti', x, y });
    g.emit('sfx', 'cash'); setTimeout(() => g.emit('sfx', 'fanfare'), 250);
    g.notify(`${rnd(INVITE[cultureId] || ['🎉 Welcome party!'])} +${n} ${c.demonym} on the way${up ? `, ${up} homes expanded` : ''}.`, 'good', { duration: 6000 });
    this.syncCrowdCultures();
    return { ok: true };
  }

  burst(x, y, z, colors, n = 80) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.28, sp = 0.6 + Math.random() * 1.4;
      this.pNorm.spawn(x, y, z, Math.cos(a) * sp, 1.6 + Math.random() * 1.8, Math.sin(a) * sp, 2.5 + Math.random() * 1.5, 0.07, colors[k % colors.length], 1, 1, 1.6, 1.4, 0.25);
    }
  }

  // ------------------------------------------------------------------ festivals
  // A community's first big moment outside its festival month: a welcome party (the real festival waits for its month)
  welcomeParty(c, f) {
    const g = this.game, m = this.st;
    m.mood[c.id] = (m.mood[c.id] || 0) + 8;
    const center = this.festivalCenter(c.id);
    const acc = c.palette?.accent || f.colors || [0xe8b931, 0xffffff, 0xff5d8f];
    this.burst(center.x, LAND_H + 0.3, center.z, acc, 90);
    this.crowd.spawnParty(c.id, 20, center.x, center.z, 1.2, 24, f.colors || null);
    g.emit('fx', { type: 'confetti', x: Math.floor(center.x), y: Math.floor(center.z) });
    const n = Math.round(m.comm[c.id] || 40).toLocaleString();
    const extra = c.id === 'russian' ? ' Angelina brought the Olivier salad. Of course she did.'
      : c.id === 'danish' ? ' They brought their own candles and complained about the tax rate back home.'
      : c.id === 'thai' ? ' August is already in the queue for the mango sticky rice.'
      : c.id === 'brazilian' ? ' Somebody brought a drum. Nobody is going home early.' : '';
    const msg = `🎉 ${c.flag || ''} ${n} ${c.demonym} threw themselves a welcome party!${extra} Their ${f.icon} ${f.name} comes in ${MONTH_NAMES[f.month]} — they are already rehearsing.`;
    if (this.toastOk('mig-party', GAP.party)) { this.announce(msg, 'good', 7500, center, false, '🎉 Join the party'); g.emit('sfx', 'cash'); }
    else this.headline(`${c.demonym} community throws itself a welcome party, ${f.name} rehearsals under way`, '🎉', 'culture');
  }
  monthlyFestival(month) {
    const m = this.st, s = this.game.state; if ((s.stats.pop || 0) < 60) return;
    const pop = s.stats.pop;
    let best = null;
    for (const f of FESTIVALS) {
      if (f.month !== month) continue;
      const n = m.comm[f.culture] || 0;
      const need = f.culture === 'founders' ? 30 : Math.max(12, pop * 0.03);
      if (n >= need && (!best || n > (m.comm[best.culture] || 0))) best = f;
    }
    if (best) this.startFestival(best.id);
  }
  festivalCenter(cultureId) {
    const s = this.game.state, w = this.game.world;
    // district centroid
    if (this.game.districts?.cultureAt) {
      let sx = 0, sy = 0, n = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (this.districtCultureAt(x, y) === cultureId) { sx += x; sy += y; n++; }
      if (n >= 3) return { x: sx / n + 0.5, z: sy / n + 0.5, district: true };
    }
    const cb = Object.values(s.buildings).filter(b => BUILDINGS[b.type]?.culture === cultureId);
    if (cb.length) return { x: cb[0].x + cb[0].w / 2, z: cb[0].y + cb[0].h / 2 };
    const pl = Object.values(s.buildings).filter(b => b.type === 'plaza' || b.type === 'park').sort((a, b) => Math.hypot(a.x - 64, a.y - 64) - Math.hypot(b.x - 64, b.y - 64))[0];
    if (pl) return { x: pl.x + pl.w / 2, z: pl.y + pl.h / 2 };
    const res = Object.values(s.buildings).filter(b => b.type === 'res');
    if (res.length) { let sx = 0, sy = 0; for (const b of res) { sx += b.x; sy += b.y; } return { x: sx / res.length + 0.5, z: sy / res.length + 0.5 }; }
    return { x: N / 2 + 0.5, z: N / 2 + 2.5 };
  }
  startFestival(id, opts = {}) {
    const g = this.game, s = g.state, m = this.st; const f = FESTIVALS.find(x => x.id === id); if (!f) return false;
    const days = f.days || 20;
    m.festival = { id, culture: f.culture, until: s.day + days };
    m.celebrated[f.culture] = true;
    m.mood[f.culture] = (m.mood[f.culture] || 0) + 12;
    g.sim.addModifier('mig_fest', { ...f.mod, until: s.day + days });
    const center = this.festivalCenter(f.culture);
    this.startFestVisual(f, center);
    if (f.fx === 'fireworks' || f.fx === 'dragon') g.emit('fx', { type: 'fireworks', x: Math.floor(center.x), y: Math.floor(center.z) });
    if (f.fx === 'confetti' || f.fx === 'samba' || f.fx === 'gold') g.emit('fx', { type: 'confetti', x: Math.floor(center.x), y: Math.floor(center.z) });
    // full volume only the first time each festival is celebrated; later years go to the ticker
    if (!m.festSeen[f.id] && this.toastOk('mig-fest', GAP.fest)) {
      m.festSeen[f.id] = s.day;
      const pre = `First ${f.name} in the republic! `;
      this.announce(pre + f.text, 'news', 8000, center, !m.firstFestDone, f.fx === 'dragon' ? '🐉 Watch the dragon' : f.fx === 'samba' ? '💃 Watch the parade' : `${f.icon} Join the party`);
      g.emit('sfx', 'fanfare');
      m.firstFestDone = true;
    } else {
      this.headline(f.text, f.icon, 'culture');
      this.maybeNudge(center, false, { offer: false });
    }
    this.updateBadge();
    return true;
  }
  startFestVisual(f, center) {
    if (this.parade) { this.parade.finish(); this.parade = null; }
    this.festVis = { f, cx: center.x, cz: center.z, t: 0, dur: 80, emit: 0, fw: 0, party: 0, loops: 0 };
    const pc = f.culture === 'founders' ? 'founders' : f.culture;
    if (f.fx === 'dragon' || f.fx === 'samba') this.startParade(f, pc);
    // dancing crowd at the centre
    const festive = f.fx === 'dragon' ? [0xd1141c, 0xffc61a] : f.colors;
    this.crowd.spawnParty(pc, f.fx === 'samba' || f.fx === 'dragon' ? 14 : 28, center.x, center.z, 1.4, 30, festive);
  }
  startParade(f, cultureId) {
    const V = this.festVis; if (!V) return;
    const path = this.roadWalk(V.cx, V.cz, 46);
    if (path.length < 6) return;
    this.parade = new Parade(this.fxRoot, this.crowd, path, f.fx === 'dragon' ? 'dragon' : 'samba', cultureId, f.colors, 140);
  }
  // random walk along the road network, preferring straight runs and new tiles
  roadWalk(cx, cz, len) {
    const w = this.game.world;
    const start = this.crowd.nearestRoad(cx, cz, 16); if (!start) return [];
    const path = [start]; const seen = new Set([start[1] * N + start[0]]);
    let [x, y] = start, pdx = 0, pdy = 0;
    const D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let k = 0; k < len; k++) {
      const opts = [];
      for (const [dx, dy] of D) {
        const nx = x + dx, ny = y + dy; if (!inBounds(nx, ny) || !w.road[idx(nx, ny)] || w.terrain[idx(nx, ny)] === T.WATER) continue;
        if (dx === -pdx && dy === -pdy && (pdx || pdy)) continue;
        let wt = seen.has(ny * N + nx) ? 0.05 : 1; if (dx === pdx && dy === pdy) wt *= 3;
        opts.push([nx, ny, dx, dy, wt]);
      }
      if (!opts.length) break;
      let tot = opts.reduce((a, o) => a + o[4], 0), r = Math.random() * tot, pick = opts[0];
      for (const o of opts) { r -= o[4]; if (r <= 0) { pick = o; break; } }
      [x, y, pdx, pdy] = pick; path.push([x, y]); seen.add(y * N + x);
    }
    return path;
  }
  updateFestival(dt, t) {
    const V = this.festVis; if (!V) return;
    const g = this.game; const paused = g.paused; const step = paused ? 0 : dt;
    V.t += step;
    if (this.parade) {
      this.parade.update(dt, t, paused);
      if (this.parade.done) { this.parade = null; if (V.t < V.dur - 30 && V.loops++ < 2) this.startParade(V.f, V.f.culture); }
    }
    if (V.t > V.dur && !this.parade) { this.festVis = null; return; }
    if (paused) return;
    const f = V.f, cols = f.colors;
    const near = Math.hypot(g.gfx.rig.tx - V.cx, g.gfx.rig.tz - V.cz) < 60;
    if (!near) return;
    const R = 3.2;
    const rp = () => { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * R; return [V.cx + Math.cos(a) * r, V.cz + Math.sin(a) * r]; };
    V.emit += step;
    const rate = { water: 0.012, petals: 0.03, holi: 0.06, confetti: 0.02, gold: 0.02, lights: 0.03, lanterns: 0.12, fireworks: 0.08, dragon: 0.05, samba: 0.025 }[f.fx] || 0.05;
    let guard = 0;
    while (V.emit > rate && guard++ < 12) {
      V.emit -= rate;
      const [x, z] = rp(); const col = cols[(Math.random() * cols.length) | 0];
      switch (f.fx) {
        case 'water': { const a = Math.random() * 6.28, sp = 0.6 + Math.random() * 0.9; this.pNorm.spawn(x, LAND_H + 0.1, z, Math.cos(a) * sp, 1.2 + Math.random() * 1.1, Math.sin(a) * sp, 1.1, 0.05, col, 0.85, 0, 3.2, 0.2); if (Math.random() < 0.08) for (let k = 0; k < 8; k++) this.pNorm.spawn(x, LAND_H + 0.05, z, (Math.random() - 0.5) * 0.8, 0.6 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8, 0.7, 0.08, 0xffffff, 0.7, 0, 3, 0.3); break; }
        case 'petals': this.pNorm.spawn(x, 2 + Math.random() * 1.2, z, 0.15, -0.05, 0.05, 9, 0.07, col, 0.95, 2, 0.12, 0.5, 0.35); break;
        case 'holi': this.pNorm.spawn(x, LAND_H + 0.15, z, (Math.random() - 0.5) * 0.4, 0.25 + Math.random() * 0.3, (Math.random() - 0.5) * 0.4, 3.5, 0.45 + Math.random() * 0.5, col, 0.55, 0, -0.02, 0.4); break;
        case 'lights': this.pAdd.spawn(x, LAND_H + 0.06 + Math.random() * 0.15, z, 0, 0, 0, 5 + Math.random() * 3, 0.12, col, 0.9, 3, 0, 0); break;
        case 'lanterns': this.pAdd.spawn(x, LAND_H + 0.3, z, 0.05, 0.25 + Math.random() * 0.15, 0.03, 12, 0.22, col, 1, 3, 0, 0, 0.15); break;
        default: this.pNorm.spawn(x, 1.6 + Math.random() * 1.2, z, (Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4, 6, 0.06, col, 1, 1, 0.45, 0.8, 0.3);
      }
    }
    // parade confetti trail
    if (this.parade && Math.random() < 0.5) {
      const p = this.parade.headPos(_v3);
      this.pNorm.spawn(p.x, 0.9, p.z, (Math.random() - 0.5) * 0.6, 0.6, (Math.random() - 0.5) * 0.6, 4, 0.06, cols[(Math.random() * cols.length) | 0], 1, 1, 0.5, 0.8, 0.3);
    }
    // fireworks
    if (f.fx === 'fireworks' || f.fx === 'dragon' || f.fx === 'lights' || f.fx === 'gold') {
      V.fw -= step;
      if (V.fw <= 0) { V.fw = (f.fx === 'fireworks' ? 0.9 : 2.2) * (0.6 + Math.random() * 0.8) * (g.gfx.night > 0.4 ? 0.7 : 1.2); this.fireworks.launch(V.cx + (Math.random() - 0.5) * 6, V.cz + (Math.random() - 0.5) * 6, cols); }
    }
    // refresh dancers now and then
    V.party -= step;
    if (V.party <= 0) { V.party = 24; if (V.t > 5) this.crowd.spawnParty(f.culture, 10, V.cx, V.cz, 1.4, 26, f.fx === 'dragon' ? [0xd1141c, 0xffc61a] : cols); }
  }

  // ------------------------------------------------------------------ community requests
  requestsDaily(day) {
    const g = this.game, s = g.state, m = this.st;
    const r = m.request;
    if (r) {
      const now = this.needCount(r.need);
      if (now > r.base) {
        const cu = BY_ID[r.culture];
        m.request = null; m.nextRequestDay = day + 110 + ((Math.random() * 80) | 0);
        m.mood[r.culture] = (m.mood[r.culture] || 0) + 15;
        g.sim.addModifier('mig_req_ok', { happiness: 2, until: day + 60 });
        if (!s.cheats) s.money += r.reward;
        const thx = `${cu.flag} ${fill(rnd(THANKS), { d: cu.demonym })} +₳${r.reward.toLocaleString()}`;
        if (this.toastOk('mig-req', GAP.req)) { g.notify(thx, 'good', { duration: 6500 }); g.emit('sfx', 'cash'); }
        else this.headline(thx, '🤝', 'people');
        this.updateBadge();
      } else if (day > r.until) {
        const cu = BY_ID[r.culture];
        m.request = null; m.nextRequestDay = day + 90 + ((Math.random() * 60) | 0);
        m.mood[r.culture] = (m.mood[r.culture] || 0) - 12;
        g.sim.addModifier('mig_req_fail', { happiness: -1, until: day + 30 });
        const gr = `${cu.flag} ${fill(rnd(GRUMBLE), { d: cu.demonym })}`;
        if (this.toastOk('mig-req', GAP.req)) g.notify(gr, 'bad', { duration: 5000 }); else this.headline(gr, '😤', 'people');
        this.updateBadge();
      }
      return;
    }
    if (day < m.nextRequestDay || (s.stats.pop || 0) < 80) return;
    // a new request is news worth reading: wait for a quiet moment rather than burying it in the toast stack
    const dir = g.director;
    if (dir && (dir.busy() || !dir.toastOk('mig-req', GAP.req))) { m.nextRequestDay = day + 5; return; }
    // pick a community big enough to have opinions
    const cands = IDS.filter(id => (m.comm[id] || 0) >= 20 && REQUESTS[id]);
    if (!cands.length) { m.nextRequestDay = day + 30; return; }
    const id = rnd(cands); const tpl = rnd(REQUESTS[id]);
    let need = tpl.need;
    if (need === 'culture') {
      const ids = BUILDING_LIST.filter(d => d.culture === id).map(d => d.id);
      need = ids.length ? ids : tpl.alt;
    }
    need = need.filter(b => BUILDINGS[b]);
    if (!need.length) { m.nextRequestDay = day + 30; return; }
    const reward = Math.round((800 + (s.stats.pop || 0) * 0.4) / 50) * 50;
    m.request = { culture: id, text: tpl.text, need, base: this.needCount(need), until: day + 75, reward, since: day };
    g.notify(`📜 ${BY_ID[id].flag} ${tpl.text} (75 days · reward ₳${reward.toLocaleString()})`, 'news', { duration: 8000 });
    g.emit('sfx', 'notify');
    this.updateBadge();
  }
  needCount(need) { let n = 0; for (const b of Object.values(this.game.state.buildings)) if (need.includes(b.type)) n++; return n; }

  updateBadge() { const m = this.st; this.topBtn?.setBadge(m?.request ? '!' : m?.festival ? '🎉' : ''); }

  // ------------------------------------------------------------------ per frame
  tick(dt) {
    const g = this.game, m = this.st; if (!m || !g.started) return;
    if (!g.paused) { this.playTime += dt; m.playTime = this.playTime; }
    if (!m.firstWaveDone && !g.paused) {
      const pop = g.state.stats.pop || 0;
      if ((this.playTime > m.firstWaveAt || (pop >= 150 && this.playTime > 75)) && !this.arrival
        && (!g.director || g.director.tryStory('mig-first-wave', 2))) {
        m.firstWaveDone = true;
        const home = LOCATION_CULTURE[g.state.nation?.location];
        this.wave(home && Math.random() < 0.5 ? home : null, { first: true, n: Math.max(16, this.waveSize()) });
      }
    }
  }
  frame(dt, t) {
    try { this.crowd.update(dt, t); } catch (e) { console.error('migration crowd', e); this.crowd.update = () => {}; }
    this.updateArrival(dt, t);
    this.updateFestival(dt, t);
    const paused = this.game.paused;
    const pdt = paused ? 0 : dt;
    this.fireworks.update(pdt);
    const r = this.game.gfx.renderer, cam = this.game.gfx.camera;
    this.pNorm.update(pdt, t, r, cam); this.pAdd.update(pdt, t, r, cam);
  }

  // handy for QA / other modules
  debugInfo() { return { tris: this.crowd.trisPerPerson, active: this.crowd.active, used: this.crowd.used, particles: this.pNorm.n + this.pAdd.n, comm: { ...this.st.comm }, pending: { ...this.st.pending } }; }
}
const _v3 = new THREE.Vector3();

function visaQuip(id) {
  return {
    nomad: 'Café wifi passwords are now a public utility.',
    golden: 'Residency now available in "small", "medium" and "yacht".',
    open: 'The border guard has been reassigned to the welcome committee.',
    points: 'Bonus points for anyone who can cook.',
    taxrefugee: 'Danes are crying tears of joy at the airport. Into their tax returns.',
    retire: 'Hawaiian shirt imports up 400%.',
  }[id] || '';
}
