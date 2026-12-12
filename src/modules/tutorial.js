// Module: tutorial — "President's agenda": guided quest chain (Founding Goals → Nation Building → Endless),
// contextual hints from August, a first-launch "How to play" card, and a small early-game safety net.
// State: game.state.mods.tutorial = { v, idx, done{}, flags{}, perks[], howto, collapsed, hidden, endless, endlessN, grant }
import * as THREE from 'three';
import { N, T, LAND_H, idx as tileIdx } from '../core/constants.js';
import { BUILDINGS } from '../core/catalog.js';
import portraitUrl from '../assets/august_portrait.jpg';
import faceUrl from '../assets/august_face.jpg';
import { CHAIN, CHAPTERS, makeEndless, nextEndlessSpec } from './tutorial/goals.js';
import { HINTS } from './tutorial/hints.js';
import './tutorial/tutorial.css';

const fmt = (n) => Math.round(n).toLocaleString('en-US');
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const now = () => performance.now();
// "{solar}" -> "☀️ Sun Farm" (resolved at render time so renamed/added buildings stay correct)
const nm = (str) => String(str || '').replace(/\{(\w+)\}/g, (m, k) => BUILDINGS[k] ? `${BUILDINGS[k].icon || ''} ${BUILDINGS[k].name}` : m);
const FACE = `<img class="tut-face-ico" src="${faceUrl}" alt="August"/>`;
const HINT_GAP = 40000;           // ms between any two hints
let CELEBRATE_MS = 2700;          // card celebration duration
let COMPLETE_GAP = 3400;
let MILESTONE_GAP = 6800;         // let the HUD's milestone banner breathe before our own celebration        // min ms between two goal completions (so rewards don't pile up)

function ensureState(game) {
  const s = game.state; if (!s) return null;
  if (!s.mods || typeof s.mods !== 'object') s.mods = {};
  let t = s.mods.tutorial;
  if (!t || typeof t !== 'object') t = s.mods.tutorial = {};
  t.v = 1;
  if (typeof t.idx !== 'number' || t.idx < 0) t.idx = 0;
  if (!t.done || typeof t.done !== 'object') t.done = {};
  if (!t.flags || typeof t.flags !== 'object') t.flags = {};
  if (!Array.isArray(t.perks)) t.perks = [];
  if (typeof t.endlessN !== 'number') t.endlessN = 0;
  if (t.activated == null) t.activated = -1;
  if (!t.once) t.once = {};
  return t;
}

// ---------------------------------------------------------------- 3D "look here" marker
// A glowing footprint rectangle (fill + border) with a bouncing arrow above it. One set of meshes, reused.
class Marker {
  constructor(gfx) {
    this.gfx = gfx;
    this.group = new THREE.Group(); this.group.visible = false;
    this.fillMat = new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
    this.lineMat = new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide });
    const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.fill = new THREE.Mesh(plane, this.fillMat); this.fill.renderOrder = 7;
    this.edges = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(plane, this.lineMat); m.renderOrder = 8; return m; });
    this.arrowMat = new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.95, depthWrite: false });
    const cone = new THREE.ConeGeometry(0.42, 0.9, 4); cone.rotateX(Math.PI); // points down
    this.arrow = new THREE.Mesh(cone, this.arrowMat); this.arrow.renderOrder = 8;
    const shaft = new THREE.CylinderGeometry(0.13, 0.13, 0.8, 8); shaft.translate(0, 0.8, 0);
    this.arrow.add(new THREE.Mesh(shaft, this.arrowMat));
    this.group.add(this.fill, ...this.edges, this.arrow);
    gfx.scene.add(this.group);
    this.life = 0; this.w = 1; this.h = 1;
    gfx.updaters.add((dt, t) => this.update(dt, t));
  }
  show(x, y, w, h, color = 0xffd76a) {
    this.w = w; this.h = h;
    this.group.position.set(x + w / 2, LAND_H + 0.04, y + h / 2);
    this.fill.scale.set(w, 1, h);
    const th = 0.14;
    const [e0, e1, e2, e3] = this.edges;
    e0.scale.set(w + th, 1, th); e0.position.set(0, 0.01, -h / 2);
    e1.scale.set(w + th, 1, th); e1.position.set(0, 0.01, h / 2);
    e2.scale.set(th, 1, h + th); e2.position.set(-w / 2, 0.01, 0);
    e3.scale.set(th, 1, h + th); e3.position.set(w / 2, 0.01, 0);
    this.fillMat.color.setHex(color); this.lineMat.color.setHex(color);
    this.life = 0; this.group.visible = true;
  }
  hide() { this.group.visible = false; }
  update(dt, t) {
    if (!this.group.visible) return;
    this.life += dt;
    const fade = this.life > 14 ? Math.max(0, 1 - (this.life - 14) / 1.2) : 1;
    if (fade <= 0) { this.group.visible = false; return; }
    const pulse = 0.5 + 0.5 * Math.sin(t * 4);
    this.fillMat.opacity = (0.22 + pulse * 0.2) * fade;
    this.lineMat.opacity = (0.7 + pulse * 0.3) * fade;
    this.arrow.position.y = Math.min(3, Math.max(this.w, this.h) * 0.25) + 1.6 + Math.sin(t * 3.2) * 0.35;
    this.arrow.rotation.y = t * 1.5;
    this.arrowMat.opacity = 0.95 * fade;
  }
}

export function install(game) {
  const ui = game.ui, gfx = game.gfx;
  let t = ensureState(game);
  const S = () => game.state;
  const W = () => game.world;

  // ---------------------------------------------------------------- context for goals & hints (memoised per pass)
  let memo = null;
  const pass = () => { memo = null; };
  function scan() {
    if (memo) return memo;
    const s = S(), w = W();
    const m = { counts: {}, zone: [0, 0, 0, 0], free: [0, 0, 0, 0], far: 0, newPower: 0, unpowered: 0, res: 0, dry: 0, pol: 0, abandoned: 0, resX: 0, resY: 0 };
    for (const id in s.buildings) {
      const b = s.buildings[id]; const def = BUILDINGS[b.type]; if (!def) continue;
      m.counts[b.type] = (m.counts[b.type] || 0) + 1;
      if (b.destroyed) continue;
      if (def.fx.powerGen) { if (!def.capital) m.newPower += def.fx.powerGen; }
      else if (!b.powered) m.unpowered++;
      if (b.abandoned) m.abandoned++;
      if (b.type === 'res') { const i = tileIdx(b.x, b.y); m.res++; m.resX += b.x; m.resY += b.y; if (!w.water[i]) m.dry++; m.pol += w.pollution[i]; }
    }
    const zone = w.zone, bld = w.bld, rd = w.roadDist, own = w.owned;
    for (let i = 0; i < N * N; i++) {
      const z = zone[i]; if (!z || !own[i]) continue;
      m.zone[z]++;
      if (!bld[i]) { if (rd[i] <= 3) m.free[z]++; else m.far++; }
    }
    return (memo = m);
  }
  const ctx = {
    game,
    get s() { return S(); },
    get w() { return W(); },
    get tut() { return t; },
    get flags() { return t.flags; },
    pop: () => S().stats.pop || 0,
    net: () => (S().budget.income || 0) - (S().budget.expense || 0),
    count: (type) => scan().counts[type] || 0,
    zoneTiles: (z) => scan().zone[z],
    freeZoned: (z) => scan().free[z],
    farZones: () => scan().far,
    newPower: () => scan().newPower,
    unpowered: () => scan().unpowered,
    abandoned: () => scan().abandoned,
    dryHomes: () => { const m = scan(); return m.res ? m.dry / m.res : 0; },
    homePollution: () => { const m = scan(); return m.res ? m.pol / m.res : 0; },
    unlocked: (type) => !!BUILDINGS[type] && game.sim.isUnlocked(BUILDINGS[type]),
    ownedRegions: () => W().regions.filter(r => r.owned).length,
    taxChanged() { const b = t.flags.taxBase, x = S().taxes; return !!b && (b.r !== x.r || b.c !== x.c || b.i !== x.i); },
    hasWorld: () => !!worldButton(),
    geoScore() {
      const g = S().mods && S().mods.geopolitics; if (!g || typeof g !== 'object') return 0;
      // geopolitics module schema: { emb:{id:true}, trade:{id:true}, pact:{id:true}, recog:{id:true}, ... }; generic fallback for others
      const RX = /^(emb|trade|pact|recog)$|deal|treat|embass|alli|agree|partner/i; let score = 0;
      const walk = (o, depth, hot) => {
        if (!o || typeof o !== 'object' || depth > 3) return;
        for (const k of Object.keys(o)) {
          const v = o[k]; const h = hot || RX.test(k);
          if (h && !/relation|opinion|mood|score/i.test(k)) {
            if (Array.isArray(v)) score += v.length;
            else if (v === true) score += 1;
            else if (v && typeof v === 'object') { score += Object.values(v).filter(Boolean).length; }
          }
          if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, depth + 1, false);
        }
      };
      walk(g, 0, false); return score;
    },
    diploMods() { let n = 0; for (const k of Object.keys(S().modifiers || {})) if (!k.startsWith('tut_') && /deal|trade|treat|embass|pact|alli|agree/i.test(k)) n++; return n; },
    dealMade() {
      if (t.flags.dealEvent) return true;
      if (t.flags.geoBase != null && ctx.geoScore() > t.flags.geoBase) return true;
      if (t.flags.modBase != null && ctx.diploMods() > t.flags.modBase) return true;
      return false;
    },
    growthTip() {
      const s = S(), st = s.stats, pop = st.pop;
      if (st.powerUse > st.powerGen) return '⚡ Power shortage is slowing growth — build more power plants.';
      if (pop > 30 && pop > st.waterCap * 0.95) return '💧 Out of water capacity — place another {watertower}.';
      if (scan().free[1] < 3 && s.demand.r > 0) return '🏠 No empty residential lots left — zone more homes next to roads.';
      if (st.unemployment > 0.2 && pop > 60) return '💼 Not enough jobs — zone 🏬 Commercial / 🏭 Industrial land.';
      if (s.demand.r < -10) return '📉 Residential demand is negative — add jobs, parks, or lower taxes.';
      if (game.paused) return '⏸ Time is paused — press ▶ (or 1, 2, 3) to let the nation grow.';
      if (game.speed < 2) return '⏩ All systems go! Press 2 or 3 to fast-forward time.';
      return '✅ Everything is flowing. Enjoy the view, Founder.';
    },
    // ---- "Show me" actions
    showZone(z) {
      const spot = findZoneSpot(z);
      if (!spot) { game.notify('No free land next to a road — draw a 🛣️ Road out into open land first (zones need a road within 3 tiles).', 'info', { icon: FACE, duration: 6000 }); game.tools.setTool('road'); return ctx.showCity(); }
      game.tools.setTool(['', 'zone_r', 'zone_c', 'zone_i'][z]);
      fly(spot.x + spot.w / 2, spot.y + spot.h / 2, 24);
      marker.show(spot.x, spot.y, spot.w, spot.h, [0, 0x5ee86a, 0x58a8ff, 0xffd23f][z]);
      game.notify(`🎯 Drag a ${spot.w}×${spot.h} rectangle over the glowing tiles.`, 'info', { icon: FACE, duration: 4500 });
    },
    showBuild(type, opts = {}) {
      const def = BUILDINGS[type]; if (!def) return;
      if (!ctx.unlocked(type)) { game.notify(`🔒 <b>${def.icon} ${def.name}</b> unlocks at ${fmt(def.unlockPop)} citizens. Keep growing!`, 'info', { icon: FACE }); return ctx.showCity(); }
      if (def.unique && game.sim.count(type) > 0) { const b = Object.values(S().buildings).find(x => x.type === type); if (b) fly(b.x + b.w / 2, b.y + b.h / 2, 20); return; }
      if (def.cat && ui.openCat !== def.cat && ui.toggleFlyout) { try { ui.toggleFlyout(def.cat); } catch (e) { /* flyout optional */ } }
      game.tools.setTool('build:' + type);
      const spot = findBuildSpot(def, opts);
      if (spot) { fly(spot.x + def.size[0] / 2, spot.y + def.size[1] / 2, Math.max(22, def.size[0] * 6)); marker.show(spot.x, spot.y, def.size[0], def.size[1]); }
      else ctx.showCity();
    },
    showCity() {
      const m = scan();
      const cx = m.res ? m.resX / m.res + 0.5 : 65, cy = m.res ? m.resY / m.res + 0.5 : 65;
      fly(cx, cy, Math.min(70, 30 + Math.sqrt(m.res) * 2));
      if (!game.paused && game.speed === 1) { game.setSpeed(2); game.notify('⏩ Fast-forward on — press <b>1</b> for normal speed, <b>3</b> for ultra.', 'info', { icon: FACE }); }
    },
    showBudget(full) {
      if (ui.openBudget) ui.openBudget();
      glow(document.getElementById('tb-money-wrap'));
    },
    showWorld() {
      const b = worldButton(); const gp = game.geopolitics;
      if (b) glow(b);
      if (gp && gp.ui && gp.ui.openWorld) { t.flags.worldOpened = true; gp.ui.openWorld('map'); }
      else if (b) b.click();
      else game.notify('The 🌍 World map is being drawn by our cartographers. Check back soon!', 'info', { icon: FACE });
    },
    showIsland() {
      const w = W(); const own = w.regions.filter(r => !r.owned).sort((a, b) => Math.hypot(a.cx - 64, a.cy - 64) - Math.hypot(b.cx - 64, b.cy - 64))[0];
      if (own) { fly(own.cx, own.cy, 34); marker.show(Math.round(own.cx) - 2, Math.round(own.cy) - 2, 4, 4, 0x7dd3fc); }
      const b = worldButton(); if (b) { glow(b); game.notify(`🏝️ <b>${own ? own.name : 'An island'}</b> awaits. Claim it from the 🌍 World map → Territory (buy it, win it, or ask nicely).`, 'info', { icon: FACE, duration: 7000 }); }
    },
  };

  // ---------------------------------------------------------------- spot finders
  // Suggest a strip along a road (10x2 for homes, 4x2 for jobs) with as many free tiles as possible, near an anchor.
  function findZoneSpot(z) {
    const w = W(); const anchor = z === 3 ? industryAnchor() : { x: 64, y: 64 };
    const okTile = (x, y) => {
      if (x < 1 || y < 1 || x >= N - 1 || y >= N - 1) return false;
      const i = tileIdx(x, y);
      if (w.owned[i] !== 1 || w.road[i] || w.bld[i] || w.zone[i] || w.roadDist[i] > 3) return false;
      const tt = w.terrain[i]; return tt !== T.WATER && tt !== T.MOUNTAIN;
    };
    // every tile of the suggested rectangle must be free, so dragging it never overwrites existing zones
    for (const L of (z === 1 ? [10, 8, 6, 4, 3] : [4, 3, 2])) {
      let best = null, bs = -1e9;
      for (let y = 2; y < N - 2; y++) for (let x = 2; x < N - 2; x++) {
        const i = tileIdx(x, y); if (w.roadDist[i] !== 1 || !okTile(x, y)) continue;
        const d = Math.hypot(x - anchor.x, y - anchor.y); if (d > 46) continue;
        const horiz = w.road[tileIdx(x, y - 1)] || w.road[tileIdx(x, y + 1)];
        const away = horiz ? (w.road[tileIdx(x, y - 1)] ? 1 : -1) : (w.road[tileIdx(x - 1, y)] ? 1 : -1);
        for (const off of [0, -(L - 1)]) {
          const rx = horiz ? x + off : (away > 0 ? x : x - 1), ry = horiz ? (away > 0 ? y : y - 1) : y + off;
          const rw = horiz ? L : 2, rh = horiz ? 2 : L;
          let ok = true, forest = 0;
          for (let yy = ry; ok && yy < ry + rh; yy++) for (let xx = rx; xx < rx + rw; xx++) { if (!okTile(xx, yy)) { ok = false; break; } if (w.terrain[tileIdx(xx, yy)] === T.FOREST) forest++; }
          if (!ok) continue;
          let score = -d - forest * 0.4;
          if (z === 3 && Math.hypot(x - 64, y - 64) < 8) score -= 40;
          if (score > bs) { bs = score; best = { x: rx, y: ry, w: rw, h: rh, n: rw * rh }; }
        }
      }
      if (best) return best;
    }
    return null;
  }
  function industryAnchor() {
    // away from homes: opposite side of the capital from the residential centroid
    const m = scan(); if (!m.res) return { x: 74, y: 64 };
    const rx = m.resX / m.res, ry = m.resY / m.res; const dx = 64 - rx, dy = 64 - ry; const l = Math.hypot(dx, dy) || 1;
    return { x: 64 + dx / l * 10, y: 64 + dy / l * 10 };
  }
  function findBuildSpot(def, opts = {}) {
    const w = W(); const [bw, bh] = def.size; const m = scan();
    let anchor = opts.nearHomes && m.res ? { x: Math.round(m.resX / m.res), y: Math.round(m.resY / m.res) } : { x: 64, y: 64 };
    if (opts.away) { const a = industryAnchor(); anchor = { x: Math.round(a.x), y: Math.round(a.y) }; }
    const strict = (x, y) => {
      let near = 9;
      for (let yy = y; yy < y + bh; yy++) for (let xx = x; xx < x + bw; xx++) { const i = tileIdx(xx, yy); if (w.zone[i]) return false; near = Math.min(near, w.roadDist[i]); }
      return near <= 2;
    };
    for (const mode of [0, 1]) {
      for (let r = opts.nearCapital ? 2 : 1; r < 56; r++) {
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = anchor.x + dx, y = anchor.y + dy;
          if (!w.canPlace(x, y, bw, bh, { terrain: def.terrain }).ok) continue;
          if (mode === 0 && !strict(x, y)) continue;
          return { x, y };
        }
      }
    }
    return null;
  }
  function fly(x, z, dist) { if (gfx && gfx.flyTo) gfx.flyTo({ tx: x, tz: z, dist, pitch: Math.max(0.75, Math.min(1.05, gfx.rig.pitch)) }, 1.4); }
  function worldButton() { return document.querySelector('.topbtn[data-id="world"]'); }
  function glow(el) { if (!el) return; el.classList.remove('tut-glow'); void el.offsetWidth; el.classList.add('tut-glow'); setTimeout(() => el.classList.remove('tut-glow'), 6500); }

  const marker = gfx ? new Marker(gfx) : { show() {}, hide() {} };

  // ---------------------------------------------------------------- goal engine
  let endlessCache = null, endlessKey = '';
  function current() {
    if (t.idx < CHAIN.length) return CHAIN[t.idx];
    if (!t.endless) t.endless = nextEndlessSpec(ctx);
    const k = JSON.stringify(t.endless) + t.endlessN;
    if (k !== endlessKey) { endlessKey = k; endlessCache = makeEndless(t.endless); }
    if (!endlessCache) { t.endless = null; t.endlessN++; return current(); }
    return endlessCache;
  }
  function chapterOf(g) { return CHAPTERS.find(c => c.id === g.chapter) || CHAPTERS[0]; }
  function goalNumber(g) {
    if (g.chapter === 'endless') return { n: t.endlessN + 1, of: null };
    const list = CHAIN.filter(x => x.chapter === g.chapter);
    return { n: list.indexOf(g) + 1, of: list.length };
  }
  // make sure the active goal is applicable + activated
  function settle() {
    for (let guard = 0; guard < 40; guard++) {
      const g = current();
      if (g.skip && t.idx < CHAIN.length) { let sk = false; try { sk = g.skip(ctx); } catch (e) { sk = false; } if (sk) { t.done[g.id] = 'skipped'; t.idx++; continue; } }
      const key = t.idx < CHAIN.length ? t.idx : 'e' + t.endlessN;
      if (t.activated !== key) { t.activated = key; try { g.activate && g.activate(ctx); } catch (e) { console.error(e); } }
      return g;
    }
    return current();
  }
  function evaluate(g) {
    try {
      if (g.steps) { const d = g.steps.map(st => !!st.done(ctx)); const k = d.filter(Boolean).length; return { done: k === d.length, steps: d, frac: k / d.length }; }
      const cur = g.progress(ctx) || 0; return { done: cur >= g.target, cur, frac: clamp01(cur / g.target) };
    } catch (e) { console.error('tutorial goal', g.id, e); return { done: false, frac: 0, cur: 0 }; }
  }
  function grantPerk(p) {
    const s = S();
    if (t.perks.some(x => x.id === p.id)) return;
    t.perks.push({ id: p.id, icon: p.icon, name: p.name, desc: p.desc, income: p.income || 0, until: p.days ? s.day + p.days : null });
    if (p.mod && game.sim) game.sim.addModifier('tut_' + p.id, { ...p.mod, until: p.days ? s.day + p.days : null });
  }
  function complete(g, opts = {}) {
    const s = S(); const r = g.reward || {};
    if (r.money) s.money += r.money;
    if (r.perk) grantPerk(r.perk);
    if (t.idx < CHAIN.length && CHAIN[t.idx] === g) { t.done[g.id] = s.day; t.idx++; }
    else { t.endlessN++; t.endless = null; }
    pass();
    game.emit('tutorialGoal', { id: g.id, title: g.title, reward: r });
    if (!opts.silent) celebrate(g);
    settle();
  }

  // ---------------------------------------------------------------- DOM: tracker
  const root = (ui && ui.root) || document.getElementById('ui') || document.body;
  const el = document.createElement('div');
  el.className = 'tut-tracker';
  el.innerHTML = `
    <div class="tut-head" title="President's agenda — click to collapse">
      <div class="tut-face"><img src="${portraitUrl}" alt="August"/><div class="tut-ring"><svg viewBox="0 0 62 62"><circle cx="31" cy="31" r="29" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="3"/><circle class="arc" cx="31" cy="31" r="29" fill="none" stroke="#ffd76a" stroke-width="3" stroke-linecap="round" stroke-dasharray="182.2" stroke-dashoffset="182.2" style="transition: stroke-dashoffset .6s"/></svg></div></div>
      <div class="tut-hd"><small>PRESIDENT'S AGENDA</small><div class="tut-chap"></div><div class="tut-mini"></div><div class="tut-minibar"><i></i></div></div>
      <button class="tut-min" title="Collapse / expand">–</button>
    </div>
    <div class="tut-body"></div>
    <div class="tut-cele"></div>`;
  root.appendChild(el);
  const $body = el.querySelector('.tut-body'), $chap = el.querySelector('.tut-chap'), $mini = el.querySelector('.tut-mini'),
    $minibar = el.querySelector('.tut-minibar i'), $arc = el.querySelector('.arc'), $cele = el.querySelector('.tut-cele'), $minBtn = el.querySelector('.tut-min');
  el.querySelector('.tut-head').addEventListener('click', () => { t.collapsed = !t.collapsed; game.emit('sfx', 'click'); syncLayout(); });
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  el.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  $body.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const g = current();
    if (b.classList.contains('tut-show')) { pass(); b.classList.remove('pulse'); game.emit('sfx', 'click'); try { g.show && g.show(ctx); } catch (err) { console.error(err); } }
    if (b.classList.contains('tut-skip')) {
      game.emit('sfx', 'click');
      if (t.idx < CHAIN.length) { t.done[g.id] = 'skipped'; t.idx++; } else { t.endlessN++; t.endless = null; }
      settle(); render(true);
    }
  });

  let inspectorOpen = false, celebrating = false, lastGoalKey = '', revealed = false;
  function syncLayout() {
    const forced = inspectorOpen;
    el.classList.toggle('collapsed', !!(t.collapsed || forced));
    el.classList.toggle('dodge', forced);
    el.classList.toggle('off', !!t.hidden);
    $minBtn.textContent = t.collapsed || forced ? '+' : '–';
  }
  if (ui && ui.inspector && typeof MutationObserver !== 'undefined') {
    const mo = new MutationObserver(() => { const open = !ui.inspector.classList.contains('hidden'); if (open !== inspectorOpen) { inspectorOpen = open; syncLayout(); } });
    mo.observe(ui.inspector, { attributes: true, attributeFilter: ['class'] });
  }

  function rewardHtml(r) {
    const parts = [];
    if (r.money) parts.push(`<span class="chip">🪙 <b>₳${fmt(r.money)}</b></span>`);
    if (r.perk) parts.push(`<span class="chip" title="${r.perk.desc}">${r.perk.icon} ${r.perk.name}</span>`);
    return parts.length ? `<div class="tut-reward">🎁 ${parts.join('')}</div>` : '';
  }
  // The goal card skeleton is rebuilt only when the goal changes; progress/tip/perks update in place
  // (so the "Show me" button never gets swapped out under the cursor).
  const slots = {};
  const setHtml = (k, html) => { const e = slots[k]; if (e && slots['_' + k] !== html) { slots['_' + k] = html; e.innerHTML = html; } };
  function render(force) {
    const g = settle(); pass();
    const ev = evaluate(g);
    const ch = chapterOf(g), num = goalNumber(g);
    const key = (t.idx < CHAIN.length ? 'c' + t.idx : 'e' + t.endlessN);
    if (force || key !== lastGoalKey) {
      const enter = key !== lastGoalKey && lastGoalKey !== '';
      lastGoalKey = key;
      const canSkip = g.chapter !== 'found';
      let next = '';
      if (t.idx + 1 < CHAIN.length) { const n = CHAIN[t.idx + 1]; next = `<div class="tut-next">Up next: <b>${n.icon} ${n.title}</b></div>`; }
      else if (t.idx + 1 === CHAIN.length) next = `<div class="tut-next">Up next: <b>♾️ Endless ambitions</b></div>`;
      $body.innerHTML = `<div class="tut-goal ${enter ? 'enter' : ''}">
        <div class="tut-gtitle"><span class="tut-gico">${g.icon}</span><span>${g.title}</span><span class="tut-num">${num.of ? `${num.n}/${num.of}` : '#' + num.n}</span></div>
        <p class="tut-quote">${nm(g.text)}</p>
        <div data-s="prog"></div><div data-s="tip"></div>
        ${rewardHtml(g.reward || {})}
        <div class="tut-actions"><button class="tut-show ${t.idx === 0 && !t.flags.shownOnce && t.howto ? 'pulse' : ''}">🎯 Show me</button>${canSkip ? '<button class="tut-skip" title="Skip this goal (no reward)">Skip ⏭</button>' : ''}</div>
      </div>${next}<div class="tut-perks" data-s="perks"></div>`;
      for (const k of ['prog', 'tip', 'perks']) { slots[k] = $body.querySelector(`[data-s="${k}"]`); slots['_' + k] = null; }
    }
    let prog;
    if (g.steps) {
      prog = `<div class="tut-steps">${g.steps.map((st, k) => `<div class="tut-step ${ev.steps[k] ? 'ok' : ''}"><i>${ev.steps[k] ? '✓' : ''}</i><span>${nm(st.label)}</span>${st.count ? `<em>${st.count(ctx)}/${st.of}</em>` : ''}</div>`).join('')}</div>`;
    } else {
      prog = `<div class="tut-prog"><div class="tut-bar"><i style="width:${(ev.frac * 100).toFixed(1)}%"></i></div><span>${fmt(Math.min(ev.cur, g.target))} / ${fmt(g.target)} ${g.unit || ''}</span></div>`;
    }
    setHtml('prog', prog);
    let tip = ''; if (g.tip) { try { tip = g.tip(ctx) || ''; } catch (e) { tip = ''; } }
    setHtml('tip', tip ? `<div class="tut-tip">${nm(tip)}</div>` : '');
    setHtml('perks', t.perks.filter(p => p.until == null || p.until >= S().day).map(p => `<span class="tut-perk" title="${p.name} — ${p.desc}">${p.icon}</span>`).join(''));
    const doneCount = g.chapter === 'endless' ? 0 : CHAIN.filter(x => x.chapter === g.chapter && t.done[x.id] != null).length;
    const chText = `${ch.name}<span>${num.of ? `${doneCount}/${num.of}` : ''}</span>`;
    if (slots._chap !== chText) { slots._chap = chText; $chap.innerHTML = chText; }
    const miniText = `${g.icon} ${g.title}`;
    if ($mini.textContent !== miniText) $mini.textContent = miniText;
    const w = (ev.frac * 100).toFixed(1) + '%'; if ($minibar.style.width !== w) $minibar.style.width = w;
    $arc.style.strokeDashoffset = (182.2 * (1 - ev.frac)).toFixed(1);
    return ev;
  }

  function celebrate(g) {
    const r = g.reward || {};
    const big = !!g.big;
    const recentMilestone = now() - lastMilestoneAt < 8000;
    game.emit('sfx', big && !recentMilestone ? 'fanfare' : 'cash');
    // confetti where it happened
    let loc = { x: gfx ? gfx.rig.tx : 64, y: gfx ? gfx.rig.tz : 64 };
    const bt = g.cinematic || (g.id === 'water' ? 'watertower' : null);
    if (bt) { const b = Object.values(S().buildings).find(x => x.type === bt); if (b) loc = { x: b.x + b.w / 2, y: b.y + b.h / 2 }; }
    game.emit('fx', { type: 'confetti', x: loc.x, y: loc.y, w: 2, h: 2 });
    if (big) setTimeout(() => game.emit('fx', { type: 'fireworks', x: loc.x, y: loc.y }), 400);
    game.notify(`<b>Goal complete — ${g.title}!</b>${r.money ? ` +₳${fmt(r.money)}` : ''}${r.perk ? ` · ${r.perk.icon} <b>${r.perk.name}</b> (${r.perk.desc})` : ''}`, 'good', { icon: FACE, duration: 5200 });
    $cele.innerHTML = `<div class="stamp">✓ GOAL COMPLETE</div><h3>${g.icon} ${g.title}</h3>${g.cheer ? `<p>“${g.cheer}”</p>` : ''}${r.money ? `<div class="gain">+₳${fmt(r.money)}</div>` : ''}${r.perk ? `<div class="gperk">${r.perk.icon} Perk unlocked: ${r.perk.name}</div>` : ''}`;
    celebrating = true; el.classList.add('celebrate');
    if (t.collapsed || inspectorOpen) el.classList.remove('collapsed');
    const end = () => { el.classList.remove('celebrate'); celebrating = false; syncLayout(); render(true); };
    if (CELEBRATE_MS < 5) end(); else setTimeout(end, CELEBRATE_MS);
    if (g.cinematic) cinematic(g.cinematic);
  }

  // camera swoop + slow orbit around a freshly built landmark
  let orbit = null;
  function cinematic(type) {
    if (!gfx) return;
    const b = Object.values(S().buildings).find(x => x.type === type); if (!b) return;
    const def = BUILDINGS[type]; const big = def.size[0] >= 3;
    gfx.flyTo({ tx: b.x + b.w / 2, tz: b.y + b.h / 2, dist: big ? 30 : 13, pitch: big ? 0.42 : 0.36, yaw: gfx.rig.yaw + 0.9 }, 2.6);
    orbit = { t: 0, start: 2.6, end: 9 };
  }
  if (gfx) gfx.updaters.add((dt) => {
    if (!orbit) return;
    orbit.t += dt;
    if (orbit.t > orbit.end || (orbit.t > orbit.start + 0.2 && gfx.rig.goal)) { orbit = null; return; }
    if (orbit.t > orbit.start && !gfx.rig.goal) gfx.rig.yaw += dt * 0.32 * Math.min(1, (orbit.t - orbit.start) / 1.2);
  });
  const stopOrbit = () => { if (orbit && orbit.t > orbit.start) orbit = null; };
  window.addEventListener('pointerdown', stopOrbit, true);
  window.addEventListener('wheel', stopOrbit, { capture: true, passive: true });

  // ---------------------------------------------------------------- event wiring
  let lastMilestoneAt = -1e9, nextCompleteAt = 0, acc = 0, ready = false;
  game.on('milestone', () => { lastMilestoneAt = now(); nextCompleteAt = Math.max(nextCompleteAt, now() + MILESTONE_GAP); });
  game.on('modal', (open) => {
    if (!open) return;
    const kind = String((ui && ui.modalKind) || '');
    if (kind === 'budget') t.flags.budgetOpened = true;
    if (/world|geo|diplo|globe|map/i.test(kind)) t.flags.worldOpened = true;
  });
  document.addEventListener('click', (e) => { if (e.target && e.target.closest && e.target.closest('.topbtn[data-id="world"]')) t.flags.worldOpened = true; }, true);
  for (const evn of ['deal', 'tradeDeal', 'treaty', 'embassy', 'dealSigned', 'geoDeal', 'diplomacyDeal']) game.on(evn, () => { t.flags.dealEvent = true; });
  game.on('placed', () => { marker.hide(); });
  game.on('zoned', () => { marker.hide(); });
  game.on('tool', (id) => { if (id !== 'select') t.flags.shownOnce = true; });
  game.on('budget', (lines) => { let inc = 0; for (const p of t.perks) if (p.income && (p.until == null || p.until >= S().day)) inc += p.income; if (inc) lines['Agenda perks'] = inc; });
  game.on('menuOpen', (box) => {
    if (!box) return;
    const a = document.createElement('button'); a.className = 'btn'; a.textContent = '📖 How to play';
    a.onclick = () => { ui.closeModal && ui.closeModal(); showHowto(true); };
    const b = document.createElement('button'); b.className = 'btn'; b.textContent = t.hidden ? '🎯 Show President’s agenda' : '🎯 Hide President’s agenda';
    b.onclick = () => { t.hidden = !t.hidden; syncLayout(); b.textContent = t.hidden ? '🎯 Show President’s agenda' : '🎯 Hide President’s agenda'; };
    box.appendChild(a); box.appendChild(b);
  });
  // early-game safety net: one-off angel investment if the treasury collapses in the first 4 years
  game.on('month', (s) => {
    s = s || game.state; if (!s) return;
    if (!t || t.grant || s.cheats || s.day > 1440 || s.money >= 1500) return;
    t.grant = true; s.money += 8000;
    game.emit('sfx', 'cash');
    game.notify('<b>A mysterious crypto whale from Zug wires ₳8,000.</b> The memo just says “for freedom 🧡”. Spend it wisely, Founder.', 'news', { icon: FACE, duration: 8000 });
  });

  // main loop: evaluate twice a second, complete at most one goal per COMPLETE_GAP
  game.on('tick', (dt) => {
    if (!t || !ready) return;
    acc += dt; if (acc < 0.5) return; acc = 0;
    if (celebrating) return;
    const ev = render(false);
    if (ev.done && now() >= nextCompleteAt) { nextCompleteAt = now() + COMPLETE_GAP; complete(current()); }
  });

  // ---------------------------------------------------------------- hints
  const hintAt = {}; let lastHint = -1e9, hintRot = 0;
  game.on('day', (s) => {
    s = s || game.state;
    if (!ready || !t || !s || s.day % 2 || s.day < 8 || howtoEl) return;
    if (now() - lastHint < HINT_GAP) return;
    if (ui && ui.modalKind) return;
    const g = current(); pass();
    hintRot = (hintRot + 1) % HINTS.length;
    for (let k = 0; k < HINTS.length; k++) {
      const h = HINTS[(k + hintRot) % HINTS.length];
      if (h.covers && h.covers.includes(g.id)) continue;
      if (h.once && t.once[h.id]) continue;
      if (now() - (hintAt[h.id] || -1e9) < h.cd * 1000) continue;
      let msg = null; try { msg = h.test(ctx); } catch (e) { msg = null; }
      if (!msg) continue;
      hintAt[h.id] = lastHint = now(); if (h.once) t.once[h.id] = 1;
      game.notify(nm(msg), 'info', { icon: FACE, duration: 8000 });
      game.emit('sfx', 'notify');
      break;
    }
  });

  // ---------------------------------------------------------------- How to play card
  let howtoEl = null, closeHowto = null;
  game.on('escape', () => { if (howtoEl && closeHowto) closeHowto(); });
  function showHowto(again) {
    if (howtoEl) return;
    const wrap = document.createElement('div'); wrap.className = 'tut-howto-wrap';
    const key = (k, a, b) => `<div class="tut-key"><kbd>${k}</kbd><div>${a}${b ? `<small>${b}</small>` : ''}</div></div>`;
    wrap.innerHTML = `<div class="tut-howto">
      <header><img src="${portraitUrl}" alt="August"/><div><small>HOW TO RUN A COUNTRY</small><h2>${again ? 'The controls, again' : 'Welcome, Founder.'}</h2></div></header>
      <p class="lead">No forms. No permits. No 55% tax. Just you, an island, and a treasury of August Coin (₳). Here’s how to steer:</p>
      <div class="tut-keys">
        ${key('L-click', 'Use the tool', 'drag to zone or draw roads')}
        ${key('R-drag', 'Pan the map', 'or W A S D')}
        ${key('Wheel', 'Zoom in / out', 'go close — it’s pretty')}
        ${key('Q / E', 'Rotate the view', 'or middle-drag')}
        ${key('R · Esc', 'Rotate building', 'Esc cancels the tool')}
        ${key('1 2 3', 'Game speed', 'Space pauses')}
      </div>
      <div class="foot"><p>Follow the <b style="color:#ffd76a">President’s agenda</b> on the right for rewards. Press 🎯 <b>Show me</b> whenever you’re lost.</p><button class="go">Let’s build! →</button></div>
    </div>`;
    root.appendChild(wrap); howtoEl = wrap;
    const close = () => {
      if (!howtoEl) return;
      howtoEl.remove(); howtoEl = null; t.howto = true; game.emit('sfx', 'click');
      if (!again && t.idx === 0) { const b = $body.querySelector('.tut-show'); if (b) b.classList.add('pulse'); }
    };
    wrap.querySelector('.go').onclick = close;
    wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap) close(); });
    closeHowto = close;
  }

  // ---------------------------------------------------------------- startup / load
  let isNew = false, flyinAt = 0, startedAt = 0;
  game.on('intro', (e) => { if (e && e.phase === 'flyin') flyinAt = now(); });
  function introBusy() {
    const intro = document.getElementById('intro');
    if (intro && intro.isConnected) { const cs = getComputedStyle(intro); if (cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0.05) return true; }
    if (document.querySelector('.ar-banner')) return true;
    if (flyinAt && now() - flyinAt < (isNew ? 9000 : 2800)) return true;
    return false;
  }
  let beginPoll = 0;
  function begin() {
    t = ensureState(game); if (!t) return;
    syncLayout(); settle(); render(true);
    startedAt = now();
    if (beginPoll) clearInterval(beginPoll);
    const poll = beginPoll = setInterval(() => {
      if (introBusy() && now() - startedAt < 30000) return;
      clearInterval(poll); beginPoll = 0;
      ready = true; revealed = true; el.classList.add('in');
      if (!t.howto) setTimeout(() => showHowto(false), 450);
    }, 400);
  }
  function catchUp() {
    // complete any goals already satisfied in a loaded save (quietly), then one summary toast
    let n = 0, money = 0;
    for (let k = 0; k < 40; k++) {
      const g = settle(); pass(); const ev = evaluate(g);
      if (!ev.done) break;
      money += (g.reward && g.reward.money) || 0; complete(g, { silent: true }); n++;
    }
    if (n) setTimeout(() => game.notify(`📋 <b>Agenda caught up:</b> ${n} goal${n > 1 ? 's were' : ' was'} already done. +₳${fmt(money)} to the treasury.`, 'good', { icon: FACE, duration: 6500 }), 4000);
  }
  game.on('gameStarted', () => { isNew = true; begin(); });
  game.on('stateLoaded', () => { isNew = false; t = ensureState(game); catchUp(); begin(); });

  return {
    get state() { return t; },
    current: () => current(),
    showHowto: () => showHowto(true),
    // QA helpers
    _ctx: ctx, _complete: () => complete(current()), _eval: () => { pass(); return evaluate(current()); },
    _fast: (on) => { CELEBRATE_MS = on ? 1 : 2700; COMPLETE_GAP = on ? 0 : 3400; MILESTONE_GAP = on ? 0 : 6800; },
    _zoneSpot: (z) => { pass(); return findZoneSpot(z); },
    _buildSpot: (type, opts) => { pass(); return BUILDINGS[type] ? findBuildSpot(BUILDINGS[type], opts || {}) : null; },
  };
}
