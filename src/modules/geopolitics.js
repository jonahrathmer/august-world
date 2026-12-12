// Module: geopolitics — diplomacy, trade, UN recognition, diplomatic cables, invasions & territory.
// Persists everything in game.state.mods.geopolitics. See src/modules/geopolitics/* for UI, map, war.
import { COUNTRIES, COUNTRY, CABLES, WAVES, CLAIMANTS, UN_GOAL, relLabel } from './geopolitics/data.js';
import { flagHtml } from './geopolitics/flags.js';
import { GeoUI } from './geopolitics/ui.js';
import { Battle } from './geopolitics/war.js';
import { IslandLabels } from './geopolitics/labels.js';
import './geopolitics/geopolitics.css';
import { BUILDINGS } from '../core/catalog.js';

const DPM = 30; // days per month
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const money = (n) => (n < 0 ? '-' : '') + '₳' + Math.abs(Math.round(n)).toLocaleString('en-US');
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const LOC_BONUS = {
  thailand: { th: 10, sg: 5, in: 3 }, brazil: { br: 15, ar: 5 }, mediterranean: { eu: 8, ch: 3 },
  caribbean: { us: 6, sv: 5 }, pacific: { au: 8, jp: 5 }, baltic: { dk: 8, ru: 5, eu: 3 },
};

// ------------------------------------------------------------------ actions
export const ACTIONS = [
  { id: 'embassy', icon: '🏛️', label: 'Open Embassy', hint: '+10 relation, then +1/mo · ₳60/mo upkeep', cost: (c) => 1500 + c.econ * 25 },
  { id: 'gift', icon: '🎁', label: 'Send Gift', hint: '+6–10 relation', cost: (c) => 500 + c.econ * 12, cd: 20 },
  { id: 'trade', icon: '🤝', label: 'Sign Trade Deal', hint: 'Monthly trade income + industry demand · needs relation ≥ 20', cost: () => 2500 },
  { id: 'recog', icon: '🌐', label: 'Request Recognition', hint: 'Counts toward your UN seat', cost: () => 1500, cd: 45 },
  { id: 'tweet', icon: '🐦', label: 'Tweet an Insult', hint: '−12 relation · +freedom & approval meme boost', cost: () => 0, cd: 30 },
  { id: 'pact', icon: '🛡️', label: 'Defense Pact', hint: 'Their navy defends you · needs relation ≥ 50 + embassy', cost: () => 5000 },
  { id: 'tariff', icon: '🧱', label: 'Impose Tariffs', hint: '+₳ revenue, −15 relation, −commercial demand', cost: () => 0, cd: 30 },
  { id: 'war', icon: '⚔️', label: 'Declare War', hint: 'Needs relation < −50. They WILL come.', cost: () => 0 },
  { id: 'peace', icon: '🕊️', label: 'Sue for Peace', hint: 'Pay to end the war or call off the fleet', cost: (c) => 3000 + c.power * 120 },
];

export function install(game) {
  const gp = new Geo(game);
  game.geopolitics = gp;
  return gp;
}

class Geo {
  constructor(game) {
    this.game = game;
    this.modalOpen = false;
    this.cableOpen = null;
    this.battle = null;
    this.ui = new GeoUI(game, this);
    this.labels = new IslandLabels(game, this);
    this.ensure();

    game.on('gameStarted', () => { this.ensure(true); this.ui.refreshPills(); });
    game.on('stateLoaded', () => { this.ensure(); this.afterLoad(); this.ui.refreshPills(); });
    game.on('day', (s) => this.onDay(s));
    game.on('month', (s) => this.onMonth(s));
    game.on('budget', (lines) => this.onBudget(lines));
    game.on('modal', (open) => { this.modalOpen = open; this.checkCableInterrupted(); });
    game.on('tick', (dt) => { if (this.battle) this.battle.update(dt); });

    // inspector: rebuild damaged buildings
    game.ui.addPanelSection((b) => {
      if (!b || !b.destroyed) return null;
      const c = this.rebuildCost(b);
      return `<div class="gp-ins"><b>🏚️ Damaged in the war</b><p>This building lies in rubble. Your citizens are dusting off their hard hats.</p><button class="btn gold" data-gp-rebuild="${b.id}">🔨 Rebuild · ${money(c)}</button></div>`;
    });
    document.addEventListener('click', (e) => {
      const btn = e.target.closest?.('[data-gp-rebuild]'); if (!btn) return;
      const id = +btn.dataset.gpRebuild; const b = this.game.state.buildings[id]; if (b) this.rebuild(b);
    });
  }

  // ------------------------------------------------------------ state
  get s() { return this.game.state; }
  get g() {
    const mods = this.s.mods || (this.s.mods = {});
    return mods.geopolitics || this.ensure();
  }
  ensure(fresh = false) {
    const st = this.game.state; if (!st) return null;
    st.mods = st.mods || {};
    let g = st.mods.geopolitics;
    if (!g || fresh && !g.v) g = null;
    if (!g) {
      const bonus = LOC_BONUS[st.nation?.location] || {};
      g = st.mods.geopolitics = {
        v: 1, rel: {}, emb: {}, trade: {}, pact: {}, tariff: {}, recog: {}, war: {}, cd: {},
        nextCable: 78 + Math.floor(Math.random() * 14), seen: {}, cableNo: 400 + Math.floor(Math.random() * 90),
        log: [], inv: null, lastInv: -9999, annex: 0, terr: {}, refCd: {}, un: false, intro: {}, wins: 0, losses: 0,
      };
      for (const c of COUNTRIES) g.rel[c.id] = clamp(c.base + (bonus[c.id] || 0), -100, 100);
    }
    // forward-compat: fill missing keys / new countries
    for (const k of ['rel', 'emb', 'trade', 'pact', 'tariff', 'recog', 'war', 'cd', 'seen', 'intro', 'terr', 'refCd']) if (!g[k] || typeof g[k] !== 'object') g[k] = {};
    if (!Array.isArray(g.log)) g.log = [];
    for (const c of COUNTRIES) if (typeof g.rel[c.id] !== 'number') g.rel[c.id] = c.base;
    if (typeof g.nextCable !== 'number') g.nextCable = (st.day || 0) + 60;
    if (typeof g.annex !== 'number') g.annex = 0;
    return g;
  }
  afterLoad() {
    const g = this.g;
    // hide special extras of destroyed buildings (rubble only)
    for (const b of Object.values(this.s.buildings)) if (b.destroyed) this.game.city?.removeExtra?.(b.id);
    // a battle was in progress when saved -> replay it
    if (g.inv && g.inv.phase === 'battle') { g.inv.phase = 'incoming'; g.inv.arrive = this.s.day + 2; }
  }

  checkCableInterrupted() { this.ui.checkInterrupted(); }
  rel(id) { return this.g.rel[id] ?? 0; }
  addRel(id, d) {
    const g = this.g; const before = g.rel[id] ?? 0;
    g.rel[id] = clamp(Math.round((before + d) * 10) / 10, -100, 100);
    this.ui.relDirty = true;
    return g.rel[id];
  }
  atWar(id) { return !!this.g.war[id]; }
  recognisedCount() { return Object.values(this.g.recog).filter(Boolean).length; }
  log(icon, text, id) {
    const g = this.g; g.log.unshift({ day: this.s.day, icon, text, id: id || null });
    if (g.log.length > 80) g.log.length = 80;
  }
  flagIcon(id) { return flagHtml(id, 'gp-toastflag'); }
  toast(id, msg, type = 'news', opts = {}) { this.game.notify(msg, type, { icon: id ? this.flagIcon(id) : opts.icon, duration: opts.duration || 6000 }); }
  nationName() { return this.s.nation?.name || 'the Republic'; }
  shortName() { const n = this.nationName(); return n.replace(/^(The |Free |Republic of |Kingdom of |Free Republic of )+/i, '') || n; }

  // ------------------------------------------------------------ action logic
  cdLeft(id, a) { const v = this.g.cd[id + ':' + a]; return v ? Math.max(0, v - this.s.day) : 0; }
  setCd(id, a, days) { if (days) this.g.cd[id + ':' + a] = this.s.day + days; }

  actionState(id, aid) {
    const c = COUNTRY[id], g = this.g, r = this.rel(id), war = this.atWar(id);
    const A = ACTIONS.find(a => a.id === aid);
    let cost = A.cost(c);
    let label = A.label, hint = A.hint, ok = true, why = '', hidden = false, done = false;
    const cd = this.cdLeft(id, aid);
    const invFromThem = g.inv && g.inv.from === id;
    switch (aid) {
      case 'embassy': if (g.emb[id]) { done = true; ok = false; why = 'Embassy open'; label = 'Embassy Open'; hint = '+1 relation/mo · ₳60/mo'; } else if (war) { ok = false; why = 'Not during a war'; } break;
      case 'trade': if (g.trade[id]) { done = true; ok = false; why = 'Deal active'; label = 'Trade Deal Active'; hint = `${money(this.tradeIncome(id))}/mo`; } else if (war) { ok = false; why = 'Not during a war'; } else if (r < 20) { ok = false; why = 'Needs relation ≥ 20'; } break;
      case 'recog': if (g.recog[id]) { done = true; ok = false; why = 'Already recognises you'; label = 'Recognises You'; } else if (war) { ok = false; why = 'Not during a war'; } break;
      case 'pact': if (g.pact[id]) { done = true; ok = false; why = 'Pact active'; label = 'Pact Active'; hint = `+${this.pactDefense(id)} defense`; } else if (war) { ok = false; why = 'Not during a war'; } else if (r < 50) { ok = false; why = 'Needs relation ≥ 50'; } else if (!g.emb[id]) { ok = false; why = 'Needs an embassy first'; } break;
      case 'tariff': if (g.tariff[id]) { label = 'Lift Tariffs'; hint = '+5 relation · lose tariff revenue'; } break;
      case 'tweet': break;
      case 'gift': if (war) { ok = false; why = 'They return it unopened'; } break;
      case 'war': if (war) { hidden = true; } else if (r >= -50) { ok = false; why = 'Relation must be below −50'; } else if (g.inv) { ok = false; why = 'A fleet is already coming'; } break;
      case 'peace': if (!war && !invFromThem) hidden = true; break;
    }
    if (ok && cd > 0) { ok = false; why = `Ready in ${cd} days`; }
    if (ok && cost > 0 && !this.s.cheats && this.s.money < cost) { ok = false; why = 'Not enough ₳'; }
    return { ...A, label, hint, cost, ok, why, hidden, done };
  }

  doAction(id, aid) {
    const st = this.actionState(id, aid); if (!st.ok) { this.game.emit('sfx', 'error'); return false; }
    const c = COUNTRY[id], g = this.g, game = this.game;
    if (st.cost > 0 && !game.sim.spend(st.cost)) { game.emit('sfx', 'error'); return false; }
    let msg = '';
    switch (aid) {
      case 'embassy': {
        g.emb[id] = true; this.addRel(id, 10);
        msg = `🏛️ Embassy opened in ${c.capital}. The ambassador already found the best coffee in town.`;
        game.emit('sfx', 'diplomacy'); break;
      }
      case 'gift': {
        const r = this.rel(id); const d = r > 70 ? 4 : r > 40 ? 6 : Math.round(rnd(7, 11));
        this.addRel(id, d); this.setCd(id, 'gift', 20);
        msg = `🎁 You sent ${c.name} ${pick(c.gifts)}. Relation +${d}.`;
        game.emit('sfx', 'cash'); break;
      }
      case 'trade': {
        g.trade[id] = true; g.tariff[id] = false; this.addRel(id, 5); this.applyTradeMod(id);
        msg = `🤝 Trade deal signed with ${c.name}! +${money(this.tradeIncome(id))}/month. Containers are already on their way.`;
        game.emit('sfx', 'cash'); game.emit('fx', { type: 'confetti' }); break;
      }
      case 'recog': return this.requestRecognition(id);
      case 'tweet': {
        const t = pick(c.tweets);
        this.addRel(id, -12); this.setCd(id, 'tweet', 30);
        for (const rv of c.rivals || []) this.addRel(rv, 3);
        game.sim.addModifier('gp_meme', { freedom: 3, happiness: 2, until: this.s.day + 45 });
        this.s.approval = clamp(this.s.approval + 3, 0, 100);
        this.ui.showTweet(id, t);
        this.log('🐦', `You tweeted at ${c.name}: “${t}”`, id);
        game.emit('sfx', 'notify');
        this.afterAction(id); return true;
      }
      case 'pact': {
        g.pact[id] = true; this.addRel(id, 8); this.applyPactMod(id);
        const rivals = COUNTRIES.filter(x => (x.rivals || []).includes(id) || (c.rivals || []).includes(x.id));
        for (const rv of rivals) this.addRel(rv.id, -8);
        msg = `🛡️ Defense pact signed with ${c.name}! +${this.pactDefense(id)} defense.${rivals.length ? ' ' + rivals.map(x => x.capital).join(' & ') + ' frown.' : ''}`;
        game.emit('sfx', 'fanfare'); break;
      }
      case 'tariff': {
        if (g.tariff[id]) { g.tariff[id] = false; this.addRel(id, 5); game.sim.removeModifier('tariff_' + id); msg = `🧱 Tariffs on ${c.name} lifted. Free trade, as Adam Smith intended.`; }
        else {
          g.tariff[id] = true; this.addRel(id, -15);
          if (g.trade[id]) { g.trade[id] = false; game.sim.removeModifier('trade_' + id); }
          game.sim.addModifier('tariff_' + id, { income: Math.round(120 + c.econ * 6), cDemand: -6, until: null });
          msg = `🧱 Tariffs imposed on ${c.name}. ${c.capital} is furious. Your inner libertarian is conflicted.`;
        }
        this.setCd(id, 'tariff', 30); game.emit('sfx', 'click'); break;
      }
      case 'war': {
        g.war[id] = { since: this.s.day };
        if (g.trade[id]) { g.trade[id] = false; game.sim.removeModifier('trade_' + id); }
        if (g.pact[id]) { g.pact[id] = false; game.sim.removeModifier('pact_' + id); }
        g.emb[id] = false; this.addRel(id, -20);
        this.scheduleInvasion(id, Math.round(rnd(22, 34)), true);
        msg = `⚔️ ${this.nationName()} has declared war on ${c.name}! Their fleet is mobilising. Prepare your defenses.`;
        game.emit('sfx', 'war'); break;
      }
      case 'peace': {
        const wasWar = this.atWar(id);
        delete g.war[id];
        if (g.inv && g.inv.from === id) { g.inv = null; this.ui.refreshPills(); }
        g.rel[id] = Math.max(this.rel(id), -35); this.ui.relDirty = true;
        g.lastInv = this.s.day;
        msg = `🕊️ Peace with ${c.name}. ${wasWar ? 'The treaty was signed on a napkin at a beach bar.' : 'The fleet turned around. Expensively.'}`;
        game.emit('sfx', 'diplomacy'); break;
      }
    }
    if (msg) { this.toast(id, msg, aid === 'war' ? 'bad' : 'good'); this.log(st.icon, msg.replace(/^\S+\s/, ''), id); }
    this.afterAction(id);
    return true;
  }
  afterAction(id) { this.ui.refresh(); this.ui.refreshPills(); }

  requestRecognition(id) {
    const c = COUNTRY[id], g = this.g, r = this.rel(id);
    this.setCd(id, 'recog', 45);
    const p = r >= c.recog ? 1 : clamp(0.55 - (c.recog - r) / 35, 0, 0.5);
    if (Math.random() < p) {
      this.grantRecognition(id, `${c.capital} officially recognises ${this.nationName()}!`);
    } else {
      const lines = { eu: 'Brussels has scheduled 14 committee meetings to discuss it.', cn: 'Beijing will “study the matter” for 5,000 years.', us: 'Washington says it is “monitoring the situation”.', ch: 'Switzerland will hold a referendum. Eventually.' };
      const m = `🌐 ${c.name} declined to recognise you — for now. ${lines[id] || `Try improving relations (need ~${c.recog}).`}`;
      this.toast(id, m, 'bad'); this.log('🌐', m.slice(3), id); this.game.emit('sfx', 'error');
    }
    this.afterAction(id); return true;
  }
  grantRecognition(id, text) {
    const g = this.g; if (g.recog[id]) return;
    g.recog[id] = true; this.addRel(id, 3);
    const n = this.recognisedCount();
    this.toast(id, `🌐 ${text} UN recognition: <b>${n}/${UN_GOAL}</b>`, 'good', { duration: 7000 });
    this.log('🌐', `${text} (${n}/${UN_GOAL})`, id);
    this.game.emit('sfx', 'diplomacy');
    this.ui.pulseWorld();
    if (n >= UN_GOAL && !g.un) this.unMilestone();
    this.ui.refreshPills();
  }
  unMilestone() {
    const g = this.g; g.un = true;
    const game = this.game;
    game.sim.addModifier('gp_un_member', { freedom: 3, tourism: 40, cDemand: 10, until: null });
    if (!this.s.cheats) this.s.money += 15000;
    this.log('🏛️', `${this.nationName()} takes its seat at the United Nations!`);
    game.emit('sfx', 'fanfare'); game.emit('fx', { type: 'fireworks' }); setTimeout(() => game.emit('fx', { type: 'fireworks' }), 900);
    this.ui.showUN();
  }

  tradeIncome(id) {
    const c = COUNTRY[id]; const pop = this.s.stats.pop || 0;
    return Math.round(c.trade * (0.55 + Math.min(1.6, pop / 5000)) / 10) * 10;
  }
  applyTradeMod(id) {
    const c = COUNTRY[id];
    this.game.sim.addModifier('trade_' + id, { income: this.tradeIncome(id), iDemand: Math.round(4 + c.econ / 12), cDemand: Math.round(2 + c.econ / 25), until: null });
  }
  pactDefense(id) { return Math.round(10 + COUNTRY[id].power * 0.7); }
  applyPactMod(id) {
    const c = COUNTRY[id];
    this.game.sim.addModifier('pact_' + id, { defense: this.pactDefense(id), income: -Math.round(80 + c.power * 2), until: null });
  }

  // ------------------------------------------------------------ budget / timers
  onBudget(lines) {
    const n = Object.values(this.g.emb).filter(Boolean).length;
    if (n) lines['Embassies'] = -60 * n;
  }

  onDay(s) {
    const g = this.g, day = s.day;
    // early-game hooks: instant sense of a living world
    if (!g.intro.dk && day >= 4) { g.intro.dk = 1; this.toast('dk', `📨 Copenhagen noticed you moved away. The Danish Tax Agency has opened a file. It is already thick.`); }
    if (!g.intro.sv && day >= 11) { g.intro.sv = 1; this.grantRecognition('sv', `El Salvador is the first nation on Earth to recognise ${this.nationName()}! 🧡`); }
    if (!g.intro.world && day >= 22) {
      g.intro.world = 1;
      this.game.notify(`🌍 16 nations are watching your little country. Open <b>World Affairs</b> to make friends, deals… or enemies.`, 'news', { icon: '🌍', duration: 8000 });
      this.ui.pulseWorld();
    }
    // invasion countdown
    if (g.inv && g.inv.phase === 'incoming') {
      if (day >= g.inv.arrive && !this.battle && !this.cableOpen && !this.modalOpen) this.startBattle();
      else if (day % 3 === 0) this.ui.refreshPills();
    }
    // diplomatic cables
    if (day >= g.nextCable && !this.cableOpen && !this.battle && !this.modalOpen && !(g.inv && g.inv.arrive - day < 4)) {
      const cable = this.pickCable();
      if (cable) this.ui.showCable(cable);
      g.nextCable = day + Math.round(rnd(52, 70));
    }
  }

  pickCable() {
    const g = this.g, s = this.s;
    const ctx = { day: s.day, pop: s.stats.pop, seen: g.seen, rel: g.rel };
    const pool = CABLES.filter(c => !g.seen[c.id] && !this.atWar(c.from) && (!c.when || c.when(ctx)));
    if (!pool.length) return null;
    // the very first cable is always the Danish tax letter (personal + funny)
    if (!g.seen.dk_tax2019 && pool.find(c => c.id === 'dk_tax2019')) return CABLES.find(c => c.id === 'dk_tax2019');
    // prefer countries you've heard less from recently
    const recent = new Set(g.log.slice(0, 6).map(l => l.id));
    const fresh = pool.filter(c => !recent.has(c.from));
    return pick(fresh.length ? fresh : pool);
  }

  applyEffects(fx, fromId) {
    const game = this.game, s = this.s; const out = [];
    if (fx.money) { if (fx.money < 0) { if (!s.cheats) s.money += fx.money; } else if (!s.cheats) s.money += fx.money; out.push(`${fx.money > 0 ? '+' : ''}${money(fx.money)}`); game.emit('sfx', 'cash'); }
    if (fx.rel) for (const [id, d] of Object.entries(fx.rel)) { this.addRel(id, d); out.push(`${COUNTRY[id].name} ${d > 0 ? '+' : ''}${d}`); }
    if (fx.freedom) {
      game.sim.addModifier('gp_cable_free_' + s.day + '_' + Math.floor(Math.random() * 999), { freedom: fx.freedom * 2, until: s.day + 180 });
      s.freedom = clamp(s.freedom + fx.freedom, 0, 100);
      out.push(`Freedom ${fx.freedom > 0 ? '+' : ''}${fx.freedom}`);
    }
    if (fx.happiness) { s.happiness = clamp(s.happiness + fx.happiness, 0, 100); out.push(`Happiness ${fx.happiness > 0 ? '+' : ''}${fx.happiness}`); }
    if (fx.mod) {
      const { key, days, ...m } = fx.mod;
      game.sim.addModifier(key, { ...m, until: days == null ? null : s.day + days });
      const parts = [];
      if (m.happiness) parts.push(`😊 ${m.happiness > 0 ? '+' : ''}${m.happiness}`);
      if (m.tourism) parts.push(`📸 +${m.tourism}`);
      if (m.income) parts.push(`💰 ${money(m.income)}/mo`);
      if (m.rDemand) parts.push(`🏠 +${m.rDemand}`); if (m.cDemand) parts.push(`🏬 +${m.cDemand}`); if (m.iDemand) parts.push(`🏭 +${m.iDemand}`);
      if (m.defense) parts.push(`🛡️ +${m.defense}`);
      if (parts.length) out.push(parts.join(' ') + (days == null ? ' (permanent)' : ` for ${Math.round(days / 30)} mo`));
    }
    return out;
  }

  // ------------------------------------------------------------ monthly world
  onMonth(s) {
    const g = this.g, game = this.game, pop = s.stats.pop || 0;
    const month = Math.floor(s.day / DPM);
    const avgTax = (s.taxes.r + s.taxes.c + s.taxes.i) / 3;
    // drift
    for (const c of COUNTRIES) {
      let r = this.rel(c.id);
      let d = (c.base - r) * 0.03;
      if (g.emb[c.id]) d += 1; if (g.trade[c.id]) d += 0.5; if (g.pact[c.id]) d += 0.5; if (g.tariff[c.id]) d -= 1.2;
      if (g.war[c.id]) d = -0.5;
      // freedom-lovers admire you, tax-lovers get annoyed when you're very free
      if (s.freedom > 72 && c.tax <= 30) d += 0.6;
      if (avgTax > 12 && c.tax >= 45) d += 1; // "finally you understand us"
      g.rel[c.id] = clamp(Math.round((r + d) * 10) / 10, -100, 100);
    }
    this.ui.relDirty = true;
    // trade deals scale with your economy; collapse if relations sour
    for (const c of COUNTRIES) {
      if (g.trade[c.id]) {
        if (this.rel(c.id) < 0) { g.trade[c.id] = false; game.sim.removeModifier('trade_' + c.id); this.toast(c.id, `📉 ${c.name} tore up the trade deal. Relations got too frosty.`, 'bad'); this.log('📉', `${c.name} cancelled the trade deal.`, c.id); }
        else this.applyTradeMod(c.id);
      }
      if (g.pact[c.id] && this.rel(c.id) < 25) { g.pact[c.id] = false; game.sim.removeModifier('pact_' + c.id); this.toast(c.id, `🛡️ ${c.name} quietly dissolved your defense pact.`, 'bad'); this.log('🛡️', `${c.name} dissolved the defense pact.`, c.id); }
      if (g.recog[c.id] && this.rel(c.id) < -20 && c.id !== 'sv') { g.recog[c.id] = false; this.toast(c.id, `🌐 ${c.name} withdrew its recognition of your nation. Rude.`, 'bad'); this.log('🌐', `${c.name} withdrew recognition.`, c.id); this.ui.refreshPills(); }
    }
    // brain drain: high-tax countries lose taxpayers to you
    if (month >= 2 && s.freedom > 62 && pop > 60) {
      const cand = COUNTRIES.filter(c => c.tax >= 37 && !g.war[c.id]);
      const c = pick(cand);
      const n = Math.max(12, Math.round((s.freedom - 55) * (4 + pop / 120) * rnd(0.6, 1.3) / 10) * 10);
      const demonym = { dk: 'Danish', eu: 'European', us: 'American', uk: 'British', jp: 'Japanese', au: 'Australian', cn: 'Chinese', ch: 'Swiss', in: 'Indian' }[c.id] || c.name;
      this.addRel(c.id, -Math.round(rnd(2, 4)));
      game.sim.addModifier('gp_braindrain', { rDemand: Math.round(6 + (s.freedom - 60) / 3), cDemand: 3, until: s.day + 45 });
      const quip = { dk: 'Copenhagen is drafting an exit tax for feelings.', eu: 'Brussels has opened an inquiry.', us: 'Washington will still tax them, obviously.', uk: 'London says they’ll be back when it rains.', jp: 'Tokyo sent a polite but disappointed fax.', au: 'Canberra wants their surfboards back.', cn: 'Beijing has updated their social credit scores.', ch: 'Bern remains neutral, but checks the numbers twice.', in: 'New Delhi requests the paperwork in triplicate.' }[c.id] || '';
      const m = `🧳 Brain drain: <b>${fmt(n)}</b> ${demonym} taxpayers moved to ${this.nationName()}. ${quip}`;
      this.toast(c.id, m, 'news', { duration: 7000 }); this.log('🧳', m.replace(/<\/?b>/g, '').slice(3), c.id);
    } else if (month >= 3 && avgTax > 12) {
      this.toast('dk', `🇩🇰 Copenhagen approves of your new tax rates. “Finally, he understands us.” Your citizens… do not.`);
    }
    // immigration waves from friendly countries
    if (month >= 3 && Math.random() < 0.3) {
      const friends = COUNTRIES.filter(c => this.rel(c.id) > 30 && !g.war[c.id]);
      if (friends.length) {
        const c = pick(friends); const n = Math.round(rnd(4, 18) * (1 + pop / 2000)) * 50;
        game.sim.addModifier('gp_wave', { rDemand: 14, tourism: 6, until: s.day + 30 });
        const m = `✈️ Immigration wave: ${fmt(n)} ${WAVES[c.id]} arrive.`;
        this.toast(c.id, m, 'good'); this.log('✈️', m.slice(2), c.id);
      }
    }
    // invasions from hostile powers
    if (!g.inv && s.day - g.lastInv > 150 && pop >= 1500) {
      const hostile = COUNTRIES.filter(c => this.rel(c.id) < -60 || g.war[c.id]);
      if (hostile.length && Math.random() < 0.35) {
        const c = hostile.sort((a, b) => this.rel(a.id) - this.rel(b.id))[0];
        this.scheduleInvasion(c.id, Math.round(rnd(30, 60)));
      }
    }
    this.ui.refresh();
  }

  // ------------------------------------------------------------ military
  attackPower(id) {
    const c = COUNTRY[id]; const pop = this.s.stats.pop || 0;
    const scale = clamp(0.3 + pop / 12000, 0.3, 1.2);
    return Math.round(c.power * 1.6 * scale + 10);
  }
  defensePower() { const st = this.s.stats; return Math.round((st.defense || 0) + 8 + (st.pop || 0) / 250); }
  winChance(id) {
    const A = this.attackPower(id) * (this.g.inv?.weaken || 1), D = this.defensePower();
    return clamp(D * D / (D * D + A * A), 0.12, 0.93);
  }

  scheduleInvasion(id, days, declared = false) {
    const g = this.g, c = COUNTRY[id];
    g.inv = { from: id, day0: this.s.day, arrive: this.s.day + days, phase: 'incoming', weaken: 1, declared };
    g.lastInv = this.s.day;
    this.ui.refreshPills();
    this.log('⚠️', `${c.name} launched an invasion fleet. ETA ${days} days.`, id);
    this.game.emit('sfx', 'alarm');
    this.ui.showInvasionWarning(id, days);
  }

  startBattle() {
    const g = this.g, inv = g.inv; if (!inv) return;
    inv.phase = 'battle';
    const id = inv.from;
    const p = this.winChance(id);
    const win = Math.random() < p;
    this.ui.closeWorld();
    this.ui.refreshPills();
    this.battle = new Battle(this.game, this, { from: id, win, power: this.attackPower(id), onDone: (res) => this.endBattle(id, win, res) });
  }

  endBattle(id, win, res) {
    const g = this.g, s = this.s, game = this.game, c = COUNTRY[id];
    this.battle = null;
    g.inv = null; g.lastInv = s.day;
    delete g.war[id];
    let summary;
    if (win) {
      const scale = clamp(0.4 + (s.stats.pop || 0) / 8000, 0.4, 1.5);
      const rep = Math.round((4000 + c.econ * 150) * scale / 100) * 100;
      if (!s.cheats) s.money += rep;
      g.annex++; g.wins = (g.wins || 0) + 1;
      g.rel[id] = Math.max(-30, this.rel(id)); this.addRel(id, 10);
      game.sim.addModifier('gp_victory', { freedom: 5, happiness: 5, until: s.day + 180 });
      s.approval = clamp(s.approval + 10, 0, 100);
      for (const o of COUNTRIES) if ((o.rivals || []).includes(id)) this.addRel(o.id, 5);
      summary = { win, rep, annex: g.annex };
      this.log('🏆', `Victory over ${c.name}! Reparations ${money(rep)}. You may annex an island.`, id);
      game.emit('sfx', 'fanfare'); game.emit('fx', { type: 'fireworks' });
    } else {
      const loss = Math.round(Math.min(Math.max(0, s.money) * 0.15, 4000 + this.attackPower(id) * 60));
      if (!s.cheats) s.money -= loss;
      g.losses = (g.losses || 0) + 1;
      g.rel[id] = Math.max(-35, this.rel(id));
      game.sim.addModifier('gp_defeat', { happiness: -3, until: s.day + 120 });
      summary = { win, loss, damaged: res?.damaged || 0 };
      this.log('💥', `Defeat against ${c.name}. ${res?.damaged || 0} buildings damaged, ${money(loss)} lost.`, id);
    }
    this.ui.relDirty = true;
    this.ui.refreshPills();
    this.ui.showBattleResult(id, summary);
  }

  // called by Battle: damage the given buildings
  damageBuilding(b) {
    if (!b || b.destroyed) return false;
    const game = this.game;
    b.destroyed = true; b.powered = false;
    game.city?.removeExtra?.(b.id);
    game.sim.powerDirty = true; game.sim.servicesDirty = true;
    game.sim.markDirty(b.x, b.y, b.w, b.h);
    return true;
  }
  rebuildCost(b) {
    const base = { res: 150, com: 200, ind: 220 }[b.type];
    return base ? base * (b.level || 1) : Math.round(Math.max(200, (BUILDINGS[b.type]?.cost || 1000) * 0.4) / 10) * 10;
  }
  rebuild(b) {
    const cost = this.rebuildCost(b), game = this.game;
    if (!game.sim.spend(cost)) { game.notify('Not enough ₳ to rebuild', 'bad'); game.emit('sfx', 'error'); return false; }
    b.destroyed = false; b.abandoned = false;
    game.sim.powerDirty = true; game.sim.servicesDirty = true;
    game.sim.markDirty(b.x, b.y, b.w, b.h);
    game.city?.syncExtra?.(b);
    game.emit('fx', { type: 'build', x: b.x, y: b.y, w: b.w, h: b.h });
    game.emit('sfx', 'build');
    this.ui.refresh();
    return true;
  }
  damagedBuildings() { return Object.values(this.s.buildings).filter(b => b.destroyed); }
  rebuildAll() {
    const list = this.damagedBuildings(); let n = 0;
    for (const b of list) { if (!this.rebuild(b)) break; n++; }
    if (n) this.game.notify(`🔨 ${n} building${n > 1 ? 's' : ''} rebuilt. Stronger than before.`, 'good');
  }

  // ------------------------------------------------------------ territory
  islands() {
    const w = this.game.world; const loc = this.s.nation?.location;
    const cl = CLAIMANTS[loc] || CLAIMANTS.thailand;
    return w.regions.filter(r => !r.main).map((r, i) => ({ r, claimant: cl[(r.id * 7 + i) % cl.length] }));
  }
  islandPrice(r, claimant) {
    const rel = this.rel(claimant);
    return Math.round((3000 + r.size * 70) * (1.15 - clamp(rel, -50, 100) / 300) / 100) * 100;
  }
  referendumCost(r) { return Math.round((1500 + r.size * 25) / 100) * 100; }
  referendumChance(r) { const s = this.s; return clamp(0.3 + (s.freedom - 65) / 45 + (s.happiness - 55) / 160, 0.05, 0.9); }

  buyIsland(rid) {
    const it = this.islands().find(x => x.r.id === rid); if (!it || it.r.owned) return;
    const c = COUNTRY[it.claimant]; const price = this.islandPrice(it.r, it.claimant);
    if (this.atWar(c.id)) { this.game.notify(`${c.name} won't sell during a war`, 'bad'); return; }
    if (this.rel(c.id) < -10) { this.game.notify(`${c.name} refuses to sell to you (relation too low)`, 'bad'); this.game.emit('sfx', 'error'); return; }
    if (!this.game.sim.spend(price)) { this.game.notify('Not enough ₳', 'bad'); this.game.emit('sfx', 'error'); return; }
    this.addRel(c.id, -4);
    this.acquire(it.r, 'bought', `🏝️ You bought <b>${it.r.name}</b> from ${c.name} for ${money(price)}. ${c.capital} is counting the cash and pretending not to miss it.`);
  }
  referendum(rid) {
    const it = this.islands().find(x => x.r.id === rid); if (!it || it.r.owned) return;
    const g = this.g, s = this.s, r = it.r, c = COUNTRY[it.claimant];
    if ((g.refCd[rid] || 0) > s.day) return;
    if (s.freedom < 65) { this.game.notify('Referendums need Freedom ≥ 65 — islanders want to join a free country!', 'bad'); return; }
    const cost = this.referendumCost(r);
    if (!this.game.sim.spend(cost)) { this.game.notify('Not enough ₳', 'bad'); this.game.emit('sfx', 'error'); return; }
    const p = this.referendumChance(r);
    if (Math.random() < p) {
      const pct = Math.round(55 + Math.random() * 38);
      this.addRel(c.id, -12);
      this.acquire(r, 'referendum', `🗳️ Referendum on <b>${r.name}</b>: ${pct}% voted to join ${this.nationName()}! ${c.capital} calls it “unexpected”.`);
    } else {
      const pct = Math.round(51 + Math.random() * 9);
      g.refCd[rid] = s.day + 90; this.addRel(c.id, -4);
      const m = `🗳️ ${r.name} voted ${pct}% to stay with ${c.name}. A recount was demanded by nobody. Try again in 3 months.`;
      this.toast(c.id, m, 'bad'); this.log('🗳️', m.slice(3), c.id); this.game.emit('sfx', 'error');
      this.ui.refresh();
    }
  }
  annex(rid) {
    const it = this.islands().find(x => x.r.id === rid); if (!it || it.r.owned) return;
    const g = this.g; if (g.annex <= 0) return;
    g.annex--; this.addRel(it.claimant, -15);
    this.acquire(it.r, 'annexed', `🚩 <b>${it.r.name}</b> has been annexed as war spoils. The locals were told there would be no taxes. They threw a party.`);
  }
  acquire(r, how, msg) {
    const game = this.game, g = this.g;
    r.owned = true; g.terr[r.id] = { how, day: this.s.day };
    game.world.recomputeOwned();
    game.terrain.refreshOverlay();
    game.sim.powerDirty = true; game.sim.servicesDirty = true;
    game.notify(msg, 'good', { icon: '🏝️', duration: 8000 });
    this.log('🏝️', msg.replace(/<\/?b>/g, '').replace(/^\S+\s/, ''));
    game.emit('sfx', 'fanfare');
    this.ui.closeWorld();
    const x = r.cx + 0.5, y = r.cy + 0.5;
    game.gfx.flyTo({ tx: x, tz: y, dist: Math.max(28, Math.sqrt(r.size) * 3.2), pitch: 0.8 }, 2.2);
    setTimeout(() => { game.emit('fx', { type: 'fireworks', x: r.cx, y: r.cy }); game.emit('fx', { type: 'confetti', x: r.cx, y: r.cy }); }, 1600);
    setTimeout(() => game.emit('fx', { type: 'fireworks', x: r.cx + 2, y: r.cy - 1 }), 2600);
    this.labels.flash(9);
    this.ui.refresh();
  }
}

export { relLabel };
