// Module: events — "The August Times" news ticker + newspaper, Decrees (laws), Cabinet Meeting random events,
// and occasional minor fires (rubble + rebuild).
// Persists in game.state.mods.events. Public API (game.modules.events):
//   addHeadline(text, {cat, icon, body, hot}), openPaper(), openDecrees(), trigger(eventId), burn(), enact(id), repeal(id),
//   setEnabled(bool), EVENTS, DECREES
// Other modules can also push headlines with game.emit('headline', {text, icon, cat, hot}) or game.notify(msg, 'news').
import { BUILDINGS } from '../core/catalog.js';
import { MILESTONES, dateOf } from '../core/sim.js';
import { N, T, idx, START_YEAR } from '../core/constants.js';
import portraitUrl from '../assets/august_portrait.jpg';
import photoUrl from '../assets/august_photo.jpg';
import { EVERGREEN, stateHeadlines, lede, shortName, fmt, money } from './events/content.js';
import { DECREES, DECREE_BY_ID } from './events/decrees.js';
import { EVENTS } from './events/cabinet.js';
import './events/events.css';

const FIRST_EVENT_DAY = 45;          // never a cabinet event before this game day
const EVENT_GAP = [60, 90];          // days between cabinet events (2-3 months)
const FIRE_MIN_POP = 800;
const FIRE_GAP = 150;                // min days between fires
const TICKER_SPEED = 68;             // px per second
const LOG_MAX = 40;
const MOD_KEYS = ['rDemand', 'cDemand', 'iDemand', 'happiness', 'freedom', 'income', 'tourism', 'defense'];
const FX_LABEL = { happiness: '😊 Happiness', freedom: '🗽 Freedom', rDemand: '🏠 Res. demand', cDemand: '🏬 Com. demand', iDemand: '🏭 Ind. demand', tourism: '📸 Tourism', defense: '🛡️ Defense', income: '💰 Income', approval: '👍 Approval' };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const _tpl = typeof document !== 'undefined' ? document.createElement('template') : null;
const stripTags = (s) => {
  s = String(s ?? '');
  if (s.indexOf('<') < 0 && s.indexOf('&') < 0) return s.replace(/\s+/g, ' ').trim();
  if (_tpl) { _tpl.innerHTML = s; s = _tpl.content.textContent || ''; _tpl.innerHTML = ''; } // inert: nothing loads
  else s = s.replace(/<[^>]*>/g, '');
  return s.replace(/\s+/g, ' ').trim();
};
const safeIcon = (i) => (typeof i === 'string' && i && i.length <= 8 && !/[<>&]/.test(i) ? i : '📰');
const val = (v, g) => (typeof v === 'function' ? v(g) : v) || 0;
const rnd = (a, b) => a + Math.random() * (b - a);
const isWinter = (month) => month >= 10 || month <= 1;

const CLASSIFIEDS = [
  'FOR SALE: hammock, barely used. Owner too busy being free.',
  'WANTED: tax inspector. Salary ₳0. No applicants expected.',
  'Lonely Danish accountant seeks purpose. Will file anything.',
  'Pelmeni & som tam cooking class, Thursdays after the banya.',
  'LOST: one rubber stamp. If found, please keep it.',
  'Samba lessons for presidents. Discreet. Patient instructors.',
  'Swap: 52% tax bracket for a beach chair. Serious offers only.',
  'Golden retriever seeks cabinet position. References: everyone.',
];
const WEATHER = [
  '31°C, sunny. 0% chance of new taxes.', '29°C, light breeze, scattered freedom.', '33°C, humid. Ideal hammock conditions.',
  '28°C, a brief tropical shower, then rainbows.', '30°C. Copenhagen: 6°C and raining. Just saying.',
];

export function install(game) {
  const ev = new EventsModule(game);
  return ev.api();
}

class EventsModule {
  constructor(game) {
    this.g = game;
    this.active = null;          // current cabinet meeting
    this.enabled = true;
    this.bag = [];               // evergreen shuffle bag
    this.breakTimer = null;
    this.ensure();
    this.buildTicker();
    this.patchSim();
    this.decBtn = game.ui?.addTopButton({ id: 'decrees', icon: '📜', label: 'Decrees & Laws', onClick: () => this.openDecrees() });
    game.ui?.addPanelSection((b) => this.rubbleSection(b));
    document.addEventListener('click', (e) => {
      const r = e.target.closest?.('[data-aev-rebuild]');
      if (r) { e.stopPropagation(); this.rebuild(+r.dataset.aevRebuild); }
    }, true);

    game.on('gameStarted', () => this.onStart(true));
    game.on('stateLoaded', () => this.onStart(false));
    game.on('day', () => this.onDay());
    game.on('tick', (dt) => this.tickTicker(dt));
    game.on('month', () => this.onMonth());
    game.on('budget', (lines) => this.onBudget(lines));
    game.on('milestone', (m) => this.onMilestone(m));
    game.on('placed', ({ building }) => this.onPlaced(building));
    game.on('modal', (open) => this.onModal(open));
    game.on('headline', (h) => { if (h && h.text) this.addHeadline(h.text, h); });
    game.on('notify', (n) => {
      if (!n || n.type !== 'news' || this._selfNotify) return;
      const t = stripTags(n.msg || ''); if (t) this.addHeadline(t, { cat: 'world', icon: n.icon });
    });
    this.refreshTicker(true);
  }

  // ---------------- state ----------------
  get s() { return this.g.state; }
  ensure() {
    const s = this.g.state; if (!s) return {};
    if (!s.mods || typeof s.mods !== 'object') s.mods = {};
    if (!s.policies || typeof s.policies !== 'object') s.policies = {};
    if (!s.modifiers || typeof s.modifiers !== 'object') s.modifiers = {};
    let m = s.mods.events;
    if (!m || typeof m !== 'object') m = s.mods.events = {};
    if (!Array.isArray(m.log)) m.log = [];
    if (typeof m.nextEventDay !== 'number' || !isFinite(m.nextEventDay)) m.nextEventDay = Math.max(FIRST_EVENT_DAY, s.day || 0) + Math.round(rnd(10, 28));
    if (!m.seen || typeof m.seen !== 'object') m.seen = {};
    if (!Array.isArray(m.pending)) m.pending = [];
    if (!m.firstBuilt || typeof m.firstBuilt !== 'object') m.firstBuilt = {};
    if (!m.dec || typeof m.dec !== 'object') m.dec = {};
    if (!m.unlockSeen || typeof m.unlockSeen !== 'object') m.unlockSeen = {};
    if (typeof m.lastFire !== 'number') m.lastFire = -999;
    if (typeof m.fires !== 'number') m.fires = 0;
    if (typeof m.meetings !== 'number') m.meetings = 0;
    return m;
  }
  get m() { return this.ensure(); }

  onStart(isNew) {
    this.ensure();
    this.patchSim();
    this.syncDecrees();
    if (this.active) this.endCabinet();
    const s = this.s, m = this.m;
    if (isNew && !m.founded) {
      m.founded = 1;
      const nation = s.nation?.name || 'the Free Republic of August';
      this.addHeadline(`${nation} founded! August declares independence from high taxes`, {
        cat: 'milestone', icon: '🎉', hot: false,
        body: `In a ceremony attended by August, a coconut and several bewildered seagulls, the ${nation} was declared a sovereign nation. "${s.nation?.motto || 'Libertas. Low Taxes. Good Vibes.'}", the founder announced, before lying down in a hammock. The Danish tax authority has been informed. It is not thrilled.`,
      });
    }
    this.updateBadge();
    this.refreshTicker(true);
  }

  // ---------------- headlines ----------------
  addHeadline(text, o = {}) {
    const m = this.m; const s = this.s;
    const t = stripTags(text); if (!t) return null;
    if (m.log[0] && m.log[0].t === t) return m.log[0];
    const e = { d: s.day || 0, t, c: o.cat || 'life', i: safeIcon(o.icon), b: o.body ? stripTags(o.body) : lede(o.cat || 'life'), h: o.hot ? 1 : 0 };
    m.log.unshift(e);
    if (m.log.length > LOG_MAX) m.log.length = LOG_MAX;
    if (o.hot) this.breaking(e);
    return e;
  }

  nextEvergreen() {
    if (!this.bag.length) { this.bag = EVERGREEN.slice(); for (let i = this.bag.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; } }
    const nation = shortName(this.s?.nation?.name);
    return this.bag.pop().replace(/\{nation\}/g, nation);
  }

  composeItems(first) {
    const s = this.s, out = [];
    const recent = (this.m.log || []).filter(e => (s.day - e.d) <= 60).slice(0, 4);
    for (const e of recent) out.push({ t: e.t, i: e.i });
    let st = [];
    try { st = stateHeadlines(this.g); } catch (e) { console.error(e); }
    for (let i = st.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [st[i], st[j]] = [st[j], st[i]]; }
    st = st.slice(0, 4);
    const ever = []; for (let k = 0; k < (first ? 4 : 5); k++) ever.push({ t: this.nextEvergreen(), i: '📰' });
    // first run after start: lead with the classic
    if (first) out.push({ t: 'Local man discovers he can just not pay 52% tax', i: '🗞️' });
    let a = 0, b = 0;
    while (a < st.length || b < ever.length) {
      if (b < ever.length) out.push(ever[b++]);
      if (a < st.length) { out.push({ t: st[a].t, i: st[a].i }); a++; }
    }
    return out;
  }

  buildTicker() {
    const root = this.g.ui?.root || document.getElementById('ui') || document.body;
    const tk = document.createElement('div');
    tk.className = 'aev-ticker';
    tk.title = 'The August Times — click to read the front page';
    tk.innerHTML = `<div class="aev-label"><span class="aev-dot"></span><span class="aev-brk">BREAKING</span><span>The August Times</span></div>
      <div class="aev-track"><div class="aev-strip"></div><div class="aev-strip"></div></div><div class="aev-date"></div>`;
    root.appendChild(tk);
    this.tk = tk; this.track = tk.querySelector('.aev-track'); this.lanes = [...tk.querySelectorAll('.aev-strip')].map(el => ({ el, x: 0, w: 0, on: false, px: null }));
    tk.addEventListener('mouseenter', () => { this.hover = true; });
    tk.addEventListener('mouseleave', () => { this.hover = false; });
    this.label = tk.querySelector('.aev-label'); this.dateEl = tk.querySelector('.aev-date');
    tk.addEventListener('click', () => { this.g.emit('sfx', 'click'); this.openPaper(); });
    this.updateDate();
  }

  // Two strips leapfrog so the ticker never runs empty: when one strip's tail has entered the track, the next
  // strip is queued right behind it. Positions are advanced in JS from the game 'tick' (one transform write per
  // visible strip per frame) so both strips always stay in sync, even when frames are slow.
  refreshTicker(first = false, lead = null) {
    if (!this.lanes || !this.s) return;
    if (first || lead) for (const L of this.lanes) { L.on = false; L.el.style.transform = 'translate3d(-100000px,0,0)'; }
    const L = this.lanes.find(l => !l.on); if (!L) return;
    const other = this.lanes.find(l => l !== L);
    let items = this.composeItems(first);
    if (lead) { items = items.filter(it => it.t !== lead.t); items.unshift({ t: lead.t, i: lead.i, hot: true }); }
    const sep = '<span class="aev-sep">◆</span>';
    L.el.innerHTML = items.map(it => `<span class="aev-item${it.hot ? ' hot' : ''}">${it.hot ? '<b>BREAKING</b>' : ''}<span class="aev-ic">${esc(safeIcon(it.i))}</span>${esc(it.t)}</span>`).join(sep) + sep;
    L.w = L.el.scrollWidth || 4000;
    const tw = this.track.clientWidth || window.innerWidth;
    L.x = first || lead ? 44 : (other.on ? Math.max(other.x + other.w, 0) : tw);
    L.on = true; L.px = null;
    this.moveLane(L);
    this.updateDate();
  }
  moveLane(L) {
    const px = Math.round(L.x);
    if (px !== L.px) { L.px = px; L.el.style.transform = 'translate3d(' + px + 'px,0,0)'; }
  }
  tickTicker(dt) {
    if (!this.lanes || this.hover || document.hidden) return;
    const d = Math.min(dt, 0.1) * TICKER_SPEED;
    const tw = this.track.clientWidth || 1;
    let need = true;
    for (const L of this.lanes) {
      if (!L.on) continue;
      L.x -= d;
      if (L.x + L.w < 0) { L.on = false; L.el.style.transform = 'translate3d(-100000px,0,0)'; continue; }
      this.moveLane(L);
      if (L.x + L.w > tw) need = false; // tail not yet on screen
    }
    if (need) this.refreshTicker(false);
  }

  breaking(e) {
    if (!this.label) return;
    this.label.classList.add('breaking');
    clearTimeout(this.breakTimer);
    this.breakTimer = setTimeout(() => this.label.classList.remove('breaking'), 14000);
    this.refreshTicker(false, e);
  }

  updateDate() {
    if (!this.dateEl || !this.s) return;
    const d = this.g.date;
    this.dateEl.innerHTML = `${esc(d.label)}<i>₳1</i>`;
  }

  // ---------------- newspaper ----------------
  openPaper() {
    const g = this.g, s = this.s, m = this.m;
    const stories = m.log.slice(0, 6).map(e => ({ t: e.t, b: e.b, i: e.i, c: e.c, d: e.d }));
    if (stories.length < 6) {
      let st = []; try { st = stateHeadlines(g); } catch {}
      for (const h of st) { if (stories.length >= 6) break; if (!stories.some(x => x.t === h.t)) stories.push({ t: h.t, b: lede(h.c), i: h.i, c: h.c, d: s.day }); }
      while (stories.length < 6) stories.push({ t: this.nextEvergreen(), b: lede('life'), i: '📰', c: 'life', d: s.day });
    }
    // avoid repeating the same lede on one front page
    const used = new Set();
    for (const x of stories) {
      let b = x.b, k = 0;
      while (used.has(b) && k++ < 12) b = lede(k < 6 ? x.c : ['life', 'economy', 'world', 'event'][k % 4]);
      used.add(b); x.b = b;
    }
    const [lead, ...side] = stories;
    const d = g.date, title = MILESTONES[s.milestone]?.title || 'Founder';
    const issue = Math.floor((s.day || 0) / 7) + 1, vol = Math.max(1, d.year - START_YEAR + 1);
    const kick = (c) => ({ event: 'Cabinet', decree: 'Law & Order', milestone: 'The Nation', economy: 'Markets', world: 'Geopolitics', fire: 'Breaking', life: 'Society' }[c] || 'Society');
    const net = (s.budget?.income || 0) - (s.budget?.expense || 0);
    const html = `<div class="aev-paper">
      <div class="aev-mast-top"><span>Est. ${START_YEAR} · ${esc(s.nation?.name || '')}</span><span>"All the news that's fit to not tax"</span></div>
      <div class="aev-mast"><span>The</span>August Times</div>
      <div class="aev-dateline"><span>Vol. ${vol} · No. ${issue}</span><span>${esc(d.label)}</span><span>Price: 100 sats</span></div>
      <div class="aev-cols">
        <div class="aev-lead">
          <div class="aev-kicker">${kick(lead.c)}</div>
          <h1>${esc(lead.t)}</h1>
          <figure class="aev-photo"><img src="${photoUrl}" alt="August"/><figcaption>${esc(title)} August outside the August Residence. Asked about foreign governments, he crossed his arms. Then he smiled.</figcaption></figure>
          <p>${esc(lead.b)}</p>
          <p>${esc(lede(lead.c === 'life' ? 'economy' : 'life'))}</p>
        </div>
        <div class="aev-side">
          ${side.map(x => `<div class="aev-story"><div class="aev-kicker">${esc(safeIcon(x.i))} ${kick(x.c)}</div><h3>${esc(x.t)}</h3><p>${esc(x.b)}</p></div>`).join('')}
        </div>
      </div>
      <div class="aev-foot">
        <div><b>Weather</b>${esc(WEATHER[(s.day >> 3) % WEATHER.length])}</div>
        <div><b>Markets</b>Treasury ${s.cheats ? '∞' : esc(money(s.money))} · ${net >= 0 ? '▲' : '▼'} ${esc(money(net))}/mo · Bureaucracy ▼ 100%</div>
        <div><b>The Nation</b>${fmt(s.stats.pop)} citizens · 😊 ${Math.round(s.happiness)}% · 🗽 ${Math.round(s.freedom)}</div>
        <div><b>Classifieds</b>${esc(CLASSIFIEDS[(s.day >> 2) % CLASSIFIEDS.length])}</div>
      </div>
    </div>`;
    g.ui.openModal({ title: '📰 The August Times — Front Page', html, width: 920, kind: 'paper' });
  }

  // ---------------- decrees ----------------
  decreeMod(d) {
    const mod = { ...d.mod, until: null, src: 'decree' };
    if (d.seasonal && this.s) mod.happiness = isWinter(this.g.date.month) ? 6 : 2;
    return mod;
  }
  syncDecrees() {
    const s = this.s, sim = this.g.sim; if (!s || !sim) return;
    for (const d of DECREES) {
      const key = 'policy_' + d.id;
      if (s.policies[d.id]) sim.addModifier(key, this.decreeMod(d));
      else if (s.modifiers[key] && s.modifiers[key].src === 'decree') sim.removeModifier(key);
    }
    if (s.policies.zeroTax) s.taxes.r = 0;
    sim.servicesDirty = true;
  }
  unlocked(d) { const s = this.s; return s.cheats || s.unlockAll || (s.stats?.pop || 0) >= (d.unlockPop || 0); }
  upkeepTotal() { let u = 0; for (const d of DECREES) if (this.s.policies[d.id]) u += d.upkeep || 0; return u; }

  enact(id) {
    const d = DECREE_BY_ID[id]; const g = this.g, s = this.s; if (!d || s.policies[id]) return false;
    if (!this.unlocked(d)) { g.notify(`🔒 ${d.name} unlocks at ${fmt(d.unlockPop)} citizens`, 'bad'); g.emit('sfx', 'error'); return false; }
    if (d.cost && !g.sim.spend(d.cost)) { g.notify(`Not enough ₳ to enact ${d.name} (${money(d.cost)})`, 'bad'); g.emit('sfx', 'error'); return false; }
    s.policies[id] = true;
    this.m.dec[id] = { day: s.day };
    if (d.lockResTax) { this.m.dec[id].prevR = s.taxes.r; s.taxes.r = 0; }
    g.sim.addModifier('policy_' + id, this.decreeMod(d));
    if (d.landValue || d.health) g.sim.servicesDirty = true;
    this.addHeadline(d.headline || `${d.name} enacted`, { cat: 'decree', icon: d.icon, hot: true });
    g.notify(`📜 <b>${esc(d.name)}</b> is now law.`, 'good', { icon: d.icon });
    g.emit('sfx', 'fanfare');
    g.emit('fx', { type: 'confetti', x: 64, y: 64 });
    g.emit('policyChanged', { id, on: true });
    return true;
  }
  repeal(id) {
    const d = DECREE_BY_ID[id]; const g = this.g, s = this.s; if (!d || !s.policies[id]) return false;
    delete s.policies[id];
    g.sim.removeModifier('policy_' + id);
    if (d.lockResTax) { const prev = this.m.dec[id]?.prevR; s.taxes.r = typeof prev === 'number' && prev > 0 ? prev : 6; }
    delete this.m.dec[id];
    if (d.landValue || d.health) g.sim.servicesDirty = true;
    this.addHeadline(`${d.name} repealed; ${['citizens shrug', 'Brussels relieved', 'Copenhagen "cautiously optimistic"', 'hammock sales unaffected'][(Math.random() * 4) | 0]}`, { cat: 'decree', icon: d.icon });
    g.notify(`📜 ${esc(d.name)} repealed.`, 'info', { icon: d.icon });
    g.emit('sfx', 'click');
    g.emit('policyChanged', { id, on: false });
    return true;
  }

  chips(fx, opts = {}) {
    const g = this.g, out = [];
    if (fx.money != null) { const v = val(fx.money, g); if (v) out.push([`🪙 ${v > 0 ? '+' : '−'}${money(Math.abs(v))}`, v > 0 ? 'g' : 'b']); }
    for (const k of [...MOD_KEYS, 'approval']) {
      const v = fx[k]; if (!v) continue;
      const neg = v < 0;
      const txt = k === 'income' ? `${FX_LABEL[k]} ${neg ? '−' : '+'}${money(Math.abs(v))}/mo` : `${FX_LABEL[k]} ${neg ? '−' : '+'}${Math.abs(v)}`;
      out.push([txt, neg ? 'b' : 'g']);
    }
    if (opts.days && MOD_KEYS.some(k => fx[k])) out.push([`⏳ ${fx.days || 60} days`, 'm']);
    return out.map(([t, c]) => `<span class="aev-chip ${c}">${esc(t)}</span>`).join('');
  }

  openDecrees() {
    const g = this.g;
    const el = document.createElement('div');
    el.className = 'aev-decrees';
    this.decEl = el;
    this.renderDecrees();
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-dec]'); if (!b || b.disabled) return;
      const id = b.dataset.dec;
      if (this.s.policies[id]) this.repeal(id); else this.enact(id);
      this.renderDecrees();
    });
    g.ui.openModal({ title: '📜 Decrees of the Republic', el, width: 880, kind: 'decrees', onClose: () => { this.decEl = null; } });
    // mark unlocked decrees as seen
    for (const d of DECREES) if (this.unlocked(d)) this.m.unlockSeen[d.id] = 1;
    this.updateBadge();
  }
  renderDecrees() {
    const el = this.decEl; if (!el) return;
    const s = this.s, P = s.policies, title = MILESTONES[s.milestone]?.title || 'Founder';
    const active = DECREES.filter(d => P[d.id]).length, up = this.upkeepTotal();
    const cards = DECREES.map(d => {
      const on = !!P[d.id], unl = this.unlocked(d);
      const extra = (d.chips || []).map(c => `<span class="aev-chip m">${esc(c)}</span>`).join('');
      const costTxt = [d.cost ? `${money(d.cost)} to enact` : 'Free to enact', d.upkeep ? `${money(d.upkeep)}/mo upkeep` : 'no upkeep'].join(' · ');
      const canPay = s.cheats || !d.cost || s.money >= d.cost;
      let btn;
      if (on) btn = `<button class="repeal" data-dec="${d.id}">Repeal</button>`;
      else if (!unl) btn = `<button disabled>🔒 ${fmt(d.unlockPop)} citizens</button>`;
      else btn = `<button class="enact" data-dec="${d.id}" ${canPay ? '' : 'disabled title="Not enough ₳"'}>✍️ Enact</button>`;
      return `<div class="aev-dec ${on ? 'on' : ''} ${unl ? '' : 'locked'}">
        <div class="aev-dic">${d.icon}</div>
        <div style="flex:1;min-width:0">
          <h4>${esc(d.name)} ${on ? '<span class="aev-stamp">IN FORCE</span>' : ''}</h4>
          <p>${esc(d.desc)}</p>
          <div class="aev-chips">${this.chips(d.mod)}${extra}</div>
          <div class="aev-dec-act"><small>${esc(costTxt)}</small>${btn}</div>
        </div></div>`;
    }).join('');
    el.innerHTML = `<div class="aev-dec-head"><img src="${portraitUrl}" alt="August"/>
      <div><b>By order of ${esc(title)} August</b><p>Laws here are short: one sentence and a signature. Toggle them as you please — that's freedom.</p></div>
      <div class="aev-dec-sum"><strong>${active}</strong>in force · ${money(up)}/mo upkeep</div></div>
      <div class="aev-dec-grid">${cards}</div>`;
  }
  updateBadge() {
    if (!this.decBtn || !this.s) return;
    let n = 0; for (const d of DECREES) if (this.unlocked(d) && !this.m.unlockSeen[d.id]) n++;
    this.decBtn.setBadge(n ? String(n) : '');
  }

  // ---------------- sim hooks ----------------
  patchSim() {
    const sim = this.g.sim; if (!sim || sim.__aevPatched) return;
    const orig = sim.computeServices; const self = this;
    sim.computeServices = function (...a) {
      const r = orig.apply(this, a);
      try { self.postServices(); } catch (e) { console.error(e); }
      return r;
    };
    sim.__aevPatched = true;
  }
  postServices() {
    const s = this.s, w = this.g.world; if (!s || !w) return;
    let lv = 0, hl = 0;
    for (const d of DECREES) if (s.policies[d.id]) { lv += d.landValue || 0; hl += d.health || 0; }
    if (!lv && !hl) return;
    const ter = w.terrain, L = w.landValue, H = w.health, NN = N * N;
    for (let i = 0; i < NN; i++) {
      if (ter[i] === T.WATER) continue;
      if (lv) L[i] = Math.min(100, L[i] + lv);
      if (hl) H[i] = Math.min(1, H[i] + hl);
    }
  }

  onBudget(lines) {
    if (!this.s) return;
    const up = this.upkeepTotal();
    if (up) lines['Decree upkeep'] = -up;
  }

  onModal(open) {
    const g = this.g, s = this.s;
    // cabinet meeting got replaced by another modal → treat as closed
    if (open && this.active && this.cabEl && !this.cabEl.isConnected) this.onCabinetClose();
    // lock residential tax slider under the Zero Income Tax Act
    if (open && g.ui?.modalKind === 'budget' && s.policies.zeroTax) {
      queueMicrotask(() => {
        const wrap = g.ui.modalWrap; if (!wrap) return;
        const inp = wrap.querySelector('input[data-k="r"]'); if (!inp) return;
        inp.value = 0; inp.disabled = true; inp.title = 'Locked by the Zero Income Tax Act (see 📜 Decrees)';
        const lbl = wrap.querySelector('#tax-r'); if (lbl) lbl.textContent = '0% 🔒';
        const sl = wrap.querySelector('.tax-sliders');
        if (sl && !sl.querySelector('.aev-taxnote')) sl.insertAdjacentHTML('beforeend', '<p class="hint aev-taxnote">🔒 Residential tax is locked at 0% by the <b>Zero Income Tax Act</b>. Repeal it in 📜 Decrees to change it.</p>');
      });
    }
  }

  onDay() {
    const g = this.g, s = this.s, m = this.m;
    if (s.policies.zeroTax && s.taxes.r !== 0) s.taxes.r = 0;
    // delayed payoffs
    if (m.pending.length) {
      for (let k = m.pending.length - 1; k >= 0; k--) {
        const p = m.pending[k]; if (s.day < p.day) continue;
        m.pending.splice(k, 1);
        if (p.money && !s.cheats) s.money += p.money;
        if (p.money) g.emit('sfx', 'cash');
        g.notify(`${esc(p.text || 'A delayed payoff arrived!')}${p.money ? ` <b>${p.money > 0 ? '+' : ''}${money(p.money)}</b>` : ''}`, 'good', { icon: '💰', duration: 6000 });
        if (p.headline) this.addHeadline(p.headline, { cat: 'economy', icon: '💰', hot: true });
      }
    }
    // rubble left too long gets cleared by volunteers so the zone can regrow
    if (s.day % 10 === 0) {
      for (const b of Object.values(s.buildings)) {
        if (b.destroyed && BUILDINGS[b.type]?.grown && b.burnDay != null && s.day - b.burnDay > 150) {
          g.sim._remove(b);
          this.addHeadline('Volunteers clear old fire rubble; zoning lot ready for new construction', { cat: 'fire', icon: '🧹' });
        }
      }
    }
    this.updateDate();
    // cabinet meeting
    if (this.enabled && !this.active && s.day >= m.nextEventDay && s.day >= FIRST_EVENT_DAY && !this.modalOpen() && !g.tools?.dragging) {
      if (!this.triggerRandom()) m.nextEventDay = s.day + 20;
    }
  }

  onMonth() {
    const g = this.g, s = this.s;
    // seasonal decrees
    for (const d of DECREES) if (d.seasonal && s.policies[d.id]) {
      const before = s.modifiers['policy_' + d.id]?.happiness;
      g.sim.addModifier('policy_' + d.id, this.decreeMod(d));
      const after = s.modifiers['policy_' + d.id].happiness;
      if (before !== after && after > before) this.addHeadline('Hygge season begins: candles in every window, blankets at 30°C, cinnamon buns for all', { cat: 'decree', icon: '🕯️' });
    }
    this.updateBadge();
    this.maybeFire();
  }

  onMilestone(m) {
    if (!m || !m.index) return;
    this.addHeadline(`${m.title.toUpperCase()} AUGUST! Population passes ${fmt(m.pop)}`, {
      cat: 'milestone', icon: '👑', hot: true,
      body: `The Republic celebrated as its population passed ${fmt(m.pop)}. August received the title of ${m.title}, which he accepted "only because nobody else wanted the paperwork". ${lede('milestone')}`,
    });
    this.updateBadge();
  }

  onPlaced(b) {
    if (!b) return;
    const def = BUILDINGS[b.type]; if (!def || def.grown) return;
    const m = this.m; if (m.firstBuilt[b.type]) return;
    m.firstBuilt[b.type] = this.s.day;
    const special = {
      statue: 'Golden Statue of August unveiled; arms crossed, unimpressed, magnificent',
      btcmine: 'First Bitcoin mine switched on; turns sunshine into hard money',
      centralbank: 'Bitcoin Central Bank opens — the only central bank that cannot print money',
      freedomtower: 'Freedom Tower tops out; visible from Bangkok on a clear day',
      stadium: 'Muay Thai Stadium opens with a sold-out Friday Night Fight',
      casino: 'Grand Casino opens; the house always wins, and the house is August',
      marina: 'Yacht Marina opens; billionaires circle the bay like seagulls',
      airport: 'International Airport opens; visa-free for everyone except tax collectors',
      spaceport: 'August Space Program breaks ground; Mars "on notice"',
      beachclub: 'Beach Club opens; sunset DJ set runs until sunrise',
      cafe: 'First Nomad Coffee Co. opens; flat whites priced in sats',
      coworking: 'Coworking Hub opens; 80 nationalities, 1 Wi-Fi password',
      university: 'Free University opens: Austrian economics, Bitcoin & Muay Thai on the syllabus',
      palace: 'Golden Palace completed; "a modest home for a modest leader"',
      thorium: 'Thorium Reactor online — energy independence achieved, Moscow and Brussels take notes',
      seaport: 'Free Trade Port opens with zero tariffs; container ships queue at the horizon',
      firestation: 'First Fire Station opens; firefighters immediately rescue a cat (it was fine)',
      security: 'Private Security firm opens; crime "politely discouraged"',
      clinic: 'First clinic opens; waiting time 4 minutes, Danish patients in shock',
      school: 'First school opens; first lesson: "Why taxes are theft (a balanced view)"',
      watertower: 'First water tower rises; citizens can shower again, tourists relieved',
      solar: 'Solar farm online; the sun finally pays its fair share',
      wind: 'First wind turbine spins; "free energy, no permits needed"',
      gas: 'Gas power plant fires up; cheap, dirty, and very honest about it',
      park: 'First Palm Park opens; hammock occupancy at 100% within minutes',
      plaza: 'Freedom Plaza inaugurated with a fountain and zero protest permits required',
    };
    const t = special[b.type] || `First ${def.name} opens in ${shortName(this.s.nation?.name)}; ribbon cut with a Muay Thai kick`;
    this.addHeadline(t, { cat: def.cat === 'economy' ? 'economy' : 'life', icon: def.icon || '🏗️', hot: !!def.unique });
  }

  modalOpen() { const w = this.g.ui?.modalWrap; return !!(w && !w.classList.contains('hidden')); }

  // ---------------- cabinet meetings ----------------
  eligible() {
    const g = this.g, m = this.m;
    const ok = (e) => { try { return !e.when || e.when(g); } catch { return false; } };
    let c = EVENTS.filter(e => (m.seen[e.id] || 0) < (e.max || 1) && ok(e));
    if (!c.length) { // everything seen: allow repeats, least-seen first
      c = EVENTS.filter(ok);
      if (!c.length) return [];
      const minSeen = Math.min(...c.map(e => m.seen[e.id] || 0));
      c = c.filter(e => (m.seen[e.id] || 0) === minSeen && e.id !== m.lastEvent);
    }
    return c;
  }
  triggerRandom() {
    const c = this.eligible(); if (!c.length) return false;
    return this.trigger(c[(Math.random() * c.length) | 0].id);
  }
  trigger(id) {
    const ev = EVENTS.find(e => e.id === id); if (!ev || this.active) return false;
    if (this.modalOpen()) this.g.ui.closeModal();
    const g = this.g, s = this.s, m = this.m;
    m.seen[id] = (m.seen[id] || 0) + 1; m.lastEvent = id; m.meetings++;
    m.nextEventDay = s.day + Math.round(rnd(EVENT_GAP[0], EVENT_GAP[1]));
    this.active = { ev, decided: false, prevSpeed: g.paused ? 0 : g.speed };
    g.setSpeed(0);
    const title = MILESTONES[s.milestone]?.title || 'Founder';
    let text = ''; try { text = typeof ev.text === 'function' ? ev.text(g) : ev.text; } catch (e) { text = ''; }
    const el = document.createElement('div');
    el.className = 'aev-cab';
    el.innerHTML = `<div class="aev-cab-side"><img src="${portraitUrl}" alt="August"/><b>${esc(title)} August</b><small>presiding</small>
        <div class="aev-adv">🗂️ Briefing by the<br/><b style="font:600 11.5px var(--sans);color:#fff;margin:2px 0 0">${esc(ev.advisor || 'Cabinet')}</b></div></div>
      <div class="aev-cab-main"><div class="aev-evic">${ev.icon}</div><div class="aev-memo">Cabinet memo #${m.meetings} · ${esc(g.date.label)}</div>
        <h3>${esc(ev.title)}</h3><p>${text}</p><div class="aev-choices"></div></div>`;
    const list = el.querySelector('.aev-choices');
    ev.choices.forEach((ch, k) => {
      const cost = ch.fx?.money != null ? val(ch.fx.money, g) : 0;
      const afford = s.cheats || cost >= 0 || s.money >= -cost;
      const b = document.createElement('button');
      b.className = 'aev-choice'; b.disabled = !afford;
      const rollNote = ch.roll ? '<span class="aev-chip m">🎲 Outcome uncertain</span>' : '';
      const laterNote = ch.later ? '<span class="aev-chip m">⏳ Pays off later</span>' : '';
      const actNote = ch.action ? '<span class="aev-chip m">🏗️ Something gets built</span>' : '';
      b.innerHTML = `<span class="aev-cl"><em>${String.fromCharCode(65 + k)}</em>${esc(ch.label)}${afford ? '' : ' <small style="color:var(--bad)">(can\'t afford)</small>'}</span><span class="aev-chips">${this.chips(ch.fx || {}, { days: true })}${rollNote}${laterNote}${actNote}</span>`;
      b.onclick = () => this.choose(k);
      list.appendChild(b);
    });
    this.cabEl = el;
    g.emit('sfx', 'notify');
    g.ui.openModal({ title: '🏛️ Cabinet Meeting', el, width: 720, kind: 'cabinet', onClose: () => this.onCabinetClose() });
    return true;
  }

  choose(k, silent = false) {
    const a = this.active; if (!a || a.decided) return;
    a.decided = true;
    const g = this.g, s = this.s, ev = a.ev, ch = ev.choices[k];
    const key = `ev_${ev.id}_${s.day}`;
    this.applyFx(ch.fx, key);
    let result = ch.result || '', headline = ch.headline || '', fireworks = ch.fireworks, explosion = ch.explosion, later = ch.later;
    if (ch.roll) {
      let r = Math.random(), o = ch.roll[ch.roll.length - 1];
      for (const x of ch.roll) { if (r < x.p) { o = x; break; } r -= x.p; }
      if (o.fx) this.applyFx(o.fx, key + '_r');
      if (o.result) result = o.result;
      if (o.headline) headline = o.headline;
      if (o.fireworks) fireworks = true;
      if (o.later) later = o.later;
    }
    if (ch.action) { try { const t = ch.action(g, this.actionApi()); if (t) result = t; } catch (e) { console.error(e); } }
    if (later) {
      const amt = Math.round(val(later.money, g));
      this.m.pending.push({ day: s.day + (later.days || 120), money: amt, text: later.text, headline: later.headline });
    }
    if (headline) this.addHeadline(headline, { cat: 'event', icon: ev.icon, hot: true });
    const cost = ch.fx?.money != null ? val(ch.fx.money, g) : 0;
    g.emit('sfx', ch.sfx || (cost > 0 ? 'cash' : 'click'));
    if (fireworks) g.emit('fx', { type: 'fireworks' });
    if (explosion) g.emit('fx', { type: 'explosion', x: 64 + ((Math.random() * 10) | 0) - 5, y: 64 + ((Math.random() * 10) | 0) - 5 });
    if (silent) return;
    const main = this.cabEl?.querySelector('.aev-choices');
    if (main) {
      main.innerHTML = `<div class="aev-result"><b>${esc(ch.label)}.</b> ${esc(result || 'So it was decided.')}${headline ? `<div class="aev-hl">📰 Tomorrow's August Times: "${esc(headline)}"</div>` : ''}</div>
        <button class="btn gold aev-done">Back to building ▶</button>`;
      main.querySelector('.aev-done').onclick = () => g.ui.closeModal();
    }
  }

  onCabinetClose() {
    const a = this.active; if (!a) return;
    if (!a.decided) {
      this.choose(a.ev.choices.length - 1, true);
      this.g.notify('The cabinet took your silence as a firm "no comment". 🤷', 'info', { icon: '🏛️' });
    }
    this.endCabinet();
  }
  endCabinet() {
    const a = this.active; this.active = null; this.cabEl = null;
    if (a && a.prevSpeed > 0 && this.g.paused) this.g.setSpeed(a.prevSpeed);
  }

  applyFx(fx, key) {
    if (!fx) return;
    const g = this.g, s = this.s;
    const mny = Math.round(val(fx.money, g));
    if (mny && !s.cheats) s.money += mny;
    if (fx.approval) s.approval = clamp(s.approval + fx.approval, 0, 100);
    const mod = {}; let any = false;
    for (const k of MOD_KEYS) if (fx[k]) { mod[k] = fx[k]; any = true; }
    if (any) { mod.until = s.day + (fx.days || 60); mod.src = 'event'; g.sim.addModifier(key, mod); }
    // a visible immediate nudge; the modifier sustains it
    if (fx.happiness) s.happiness = clamp(s.happiness + fx.happiness * 0.5, 0, 100);
    if (fx.freedom) s.freedom = clamp(s.freedom + fx.freedom * 0.5, 0, 100);
  }

  actionApi() {
    const g = this.g;
    return {
      findSpot: (type, w, h, terrain, near) => this.findSpot(w, h, terrain, near),
      place: (type, x, y) => {
        const r = g.sim.placeBuilding(type, x, y, { free: true });
        if (r.ok) { g.emit('fx', { type: 'build', x, y, w: r.building.w, h: r.building.h }); g.emit('sfx', 'build'); try { g.terrain.refreshOverlay(); } catch {} }
        return r.ok;
      },
      fly: (x, y) => { try { g.gfx.flyTo({ tx: x, tz: y, dist: 24 }, 2.2); } catch {} },
    };
  }

  findSpot(w, h, terrain = 'land', near) {
    const g = this.g, wd = g.world; const cx = near?.x ?? N / 2, cy = near?.y ?? N / 2;
    let best = null, bestScore = Infinity;
    for (let y = 1; y < N - h; y++) for (let x = 1; x < N - w; x++) {
      const dist = Math.abs(x + w / 2 - cx) + Math.abs(y + h / 2 - cy);
      if (dist >= bestScore) continue;
      if (!wd.canPlace(x, y, w, h, { terrain }).ok) continue;
      let score = dist, zoned = 0, road = 99;
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) { const i = idx(xx, yy); if (wd.zone[i]) zoned++; road = Math.min(road, wd.roadDist[i]); }
      score += zoned * 12 + (road > 3 ? 30 : 0);
      if (score < bestScore) { bestScore = score; best = { x, y }; }
    }
    return best;
  }

  // ---------------- fires ----------------
  maybeFire() {
    const s = this.s, m = this.m, w = this.g.world;
    if (!this.enabled || this.active || (s.stats.pop || 0) < FIRE_MIN_POP || s.day - m.lastFire < FIRE_GAP) return;
    const cand = []; let grown = 0;
    for (const b of Object.values(s.buildings)) {
      const def = BUILDINGS[b.type]; if (!def?.grown || b.destroyed) continue;
      grown++;
      if (!b.abandoned && w.fire[idx(b.x, b.y)] < 0.15) cand.push(b);
    }
    if (cand.length < 8 || !grown) return;
    const p = 0.22 * (cand.length / grown);
    if (Math.random() < p) this.burn(cand[(Math.random() * cand.length) | 0]);
  }
  burn(b) {
    const g = this.g, s = this.s, m = this.m;
    if (!b) { // pick any grown building (debug / API)
      const all = Object.values(s.buildings).filter(x => BUILDINGS[x.type]?.grown && !x.destroyed);
      b = all[(Math.random() * all.length) | 0]; if (!b) return false;
    }
    b.destroyed = true; b.burnDay = s.day;
    m.lastFire = s.day; m.fires++;
    g.sim.powerDirty = true; g.sim.servicesDirty = true;
    g.sim.markDirty(b.x, b.y, b.w, b.h);
    g.emit('fx', { type: 'explosion', x: b.x, y: b.y, w: b.w, h: b.h });
    g.emit('fx', { type: 'smoke', x: b.x, y: b.y, w: b.w, h: b.h });
    g.emit('sfx', 'alarm');
    const kind = { res: 'apartment block', com: 'shop', ind: 'factory' }[b.type] || 'building';
    const hasFS = g.sim.count('firestation') > 0;
    g.notify(`🔥 <b>Fire!</b> A ${kind} burned down (nobody hurt). Click the rubble to rebuild${hasFS ? '' : ' — and maybe build a 🚒 Fire Station'}.`, 'bad', { icon: '🔥', duration: 7000 });
    this.addHeadline(`Fire destroys ${kind} in ${hasFS ? 'uncovered district' : 'a district with no fire station'}; nobody hurt, one cat "mildly annoyed"`, { cat: 'fire', icon: '🔥', hot: true });
    return true;
  }
  rebuildCost(b) { const d = BUILDINGS[b.type]; return d?.grown ? 120 * (b.level || 1) : Math.round((d?.cost || 1000) * 0.5); }
  rubbleSection(b) {
    if (!b || !b.destroyed) return null;
    const c = this.rebuildCost(b);
    return `<div class="aev-rubble"><b>🔥 Burned down${b.burnDay != null ? ' on ' + esc(dateOf(b.burnDay).label) : ''}.</b><br/>In a free country you are your own insurance. Fire stations help, too.
      <button class="btn gold" data-aev-rebuild="${b.id}">🏗️ Rebuild for ${money(c)}</button></div>`;
  }
  rebuild(id) {
    const g = this.g, s = this.s, b = s.buildings[id]; if (!b || !b.destroyed) return;
    const c = this.rebuildCost(b);
    if (!g.sim.spend(c)) { g.notify('Not enough ₳ to rebuild', 'bad'); g.emit('sfx', 'error'); return; }
    b.destroyed = false; b.abandoned = false; b.built = s.day - 10; delete b.burnDay;
    g.sim.noPowerDays?.delete?.(b.id);
    g.sim.powerDirty = true; g.sim.servicesDirty = true;
    g.sim.markDirty(b.x, b.y, b.w, b.h);
    g.emit('fx', { type: 'build', x: b.x, y: b.y, w: b.w, h: b.h });
    g.emit('sfx', 'build');
    g.notify('Rebuilt, better than before. 🏗️', 'good');
  }

  api() {
    const self = this;
    return {
      addHeadline: (t, o) => self.addHeadline(t, o),
      openPaper: () => self.openPaper(),
      openDecrees: () => self.openDecrees(),
      trigger: (id) => (id ? self.trigger(id) : self.triggerRandom()),
      burn: (b) => self.burn(b),
      enact: (id) => self.enact(id),
      repeal: (id) => self.repeal(id),
      setEnabled: (on) => { self.enabled = !!on; },
      refreshTicker: () => self.refreshTicker(false),
      get active() { return self.active; },
      EVENTS, DECREES,
    };
  }
}
