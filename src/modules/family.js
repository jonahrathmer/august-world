// Module: family — "The First Family". August & Angelina's storyline: arrival, royal wedding, pregnancy,
// the Royal Heir, kids growing up with the game years, cute events, family buildings & a baby-bonus policy.
// State: game.state.mods.family (plain JSON, safe to load mid-pregnancy).
import './family/family.css';
import portraitUrl from '../assets/august_portrait.jpg';
import { BUILDINGS } from '../core/catalog.js';
import { MILESTONES, dateOf } from '../core/sim.js';
import { CURRENCY } from '../core/constants.js';
import { PLAYGROUND, KINDERGARTEN, FAMILY_PARK } from './family/buildings.js';
import { angelinaSVG, angelinaIcon, kidSVG, kidIcon, kidAgeLabel, flagSVG, nationFlagSVG, kidFlagSVG, kidFlagColors } from './family/art.js';
import { NAMES, NAME_NOTES, SLOGANS, WEDDINGS, DATES, TIPS, GENERIC_TIPS, LOVE_LOW, PREG_NOTES, KID_EVENTS } from './family/story.js';

const FIRST_DAY = 45;        // earliest tip day for old saves (Angelina herself now lands right after the first zoning)
const ARRIVAL_FALLBACK = 120; // if the player never zones, she lands anyway (fashionably late, from Bangkok)
const ARRIVAL_ZONE_TILES = 10; // "we need to talk about your zoning plan" lands right after the first neighbourhood
const ARRIVAL_DELAY = 3.5;    // play-seconds between the first zoning success and her plane landing
const TIP_GAP_SEC = 90;       // Angelina advice toasts: at most one per 90 s of real play
// Pacing-director priorities (see src/core/director.js): the big life moments are "important", side-stories flavour.
const STORY_PRIO = { arrival: 2, wedding: 2, pregnancy: 2, birth: 2, another: 1, kid: 1 };
const GAP = 90;              // at most one family event card per ~3 months
const PREG_DAYS = 270;       // ~9 game months
const MAX_KIDS = 4;
const DATE_COOLDOWN = 30;
const PARK_DEFAULT = FAMILY_PARK.name;
const PARK_DESC = FAMILY_PARK.desc;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.round(n || 0).toLocaleString('en-US');
const money = (n) => CURRENCY + fmt(n);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const shuffled = (n, avoidFirst = -1) => {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  if (n > 1 && a[0] === avoidFirst) [a[0], a[n - 1]] = [a[n - 1], a[0]];
  return a;
};
const HAS_LETTER = /\p{L}/u;

function defaults() {
  return {
    v: 1, arrived: null, wedding: null, pregnancy: null, kids: [], love: 66, policy: false,
    lastEvent: -999, seen: {}, journal: [], nextTip: 0, tipsUsed: {}, lastDate: -999,
    nextKidEvent: 0, nextAnother: 0, wedPostpone: 0, oldColors: null, unread: false, bdays: {},
    zoneReady: false, bags: {}, lastTipKind: '',
  };
}

class Family {
  constructor(game) {
    this.game = game;
    this.active = null;       // currently open event {id,...}
    this.resolved = false;
    this.prevSpeed = 0;
    this.hijacked = null;
    this.tab = 'family';
    this.readyAt = -1;        // director play-time when the first zoning success was noticed
    this.tickAcc = 0;
  }
  get director() { return this.game.director || null; }
  // ask the pacing director for a story slot (no director = always allowed)
  storySlot(id, prio) { const d = this.director; return !d || d.tryStory(id, prio); }

  // ---------------------------------------------------------------- state helpers
  get st() {
    const s = this.game.state; if (!s) return defaults();
    s.mods = s.mods || {};
    let f = s.mods.family;
    if (!f || typeof f !== 'object') f = s.mods.family = defaults();
    else { const d = defaults(); for (const k in d) if (f[k] === undefined) f[k] = d[k]; if (!Array.isArray(f.kids)) f.kids = []; if (!Array.isArray(f.journal)) f.journal = []; }
    return f;
  }
  get day() { return this.game.state?.day || 0; }
  kids() { return this.st.kids; }
  heirBorn() { return this.st.kids.length > 0; }
  count(type) { try { return this.game.sim.count(type); } catch { return 0; } }
  capital() {
    for (const b of Object.values(this.game.state.buildings || {})) if (b.type === 'residence') return { x: b.x + 1, y: b.y + 1 };
    return { x: 64, y: 64 };
  }
  journal(icon, text) {
    const f = this.st; f.journal.push({ day: this.day, icon, text });
    if (f.journal.length > 60) f.journal.shift();
    f.unread = true; this.syncBadge();
  }
  mod(key, m, days = null) { this.game.sim.addModifier(key, { ...m, until: days ? this.day + days : null }); }
  love(n) { const f = this.st; f.love = clamp(f.love + n, 0, 100); this.syncLoveMod(); }
  ageYears(k) { return Math.max(1, Math.floor((this.day - k.born) / 360)) ; }
  spend(c) { if (!c) return true; return this.game.sim.spend(c); }
  // Toasts with an SVG avatar: the notify event carries a plain emoji icon (other listeners such as
  // the news ticker treat icon as text); the freshly created HUD toast is then upgraded in place.
  avatarToast(msg, type, emoji, html, opts = {}) {
    this.game.notify(msg, type, { ...opts, icon: emoji });
    try {
      const t = this.game.ui?.toasts?.lastElementChild, ti = t && t.querySelector('.ti');
      if (ti && ti.textContent === emoji) ti.innerHTML = html;
    } catch (e) { /* cosmetic only */ }
  }
  angelina(msg, duration = 7500) { try { this.director?.toastOk('angelina', 0); } catch {} this.avatarToast(`<b>Angelina:</b> ${msg}`, 'news', '👸', angelinaIcon(30), { duration }); }
  kidToast(k, msg, type = 'good', opts = {}) { this.avatarToast(msg, type, '👶', kidIcon(k, this.day), opts); }
  buildTool(id) { try { this.game.tools.setTool('build:' + id); } catch (e) { console.error(e); } }
  adoptKidFlag(k) {
    const n = this.game.state.nation; const f = this.st;
    if (!f.oldColors) f.oldColors = (n.colors || []).slice();
    const [a, b, c] = kidFlagColors(k.seed);
    n.colors = [a, c, b];   // HUD draws c1 top, c3 middle, c2 bottom
    this.game.emit('flagChanged', { colors: n.colors, by: k.name });
  }

  // ---------------------------------------------------------------- install / sync
  install() {
    const g = this.game;
    this.btn = g.ui.addTopButton({ id: 'family', icon: '👨‍👩‍👧', label: 'The First Family', onClick: () => this.openOverview() });
    g.on('gameStarted', () => this.sync(true));
    g.on('stateLoaded', () => this.sync(false));
    g.on('day', () => { try { this.onDay(); } catch (e) { console.error('family day', e); } });
    g.on('month', () => { try { this.onMonth(); } catch (e) { console.error('family month', e); } });
    g.on('budget', (lines) => { const f = this.st; if (f.policy) lines['👶 Baby bonus'] = -this.policyCost(); });
    g.on('placed', ({ building }) => this.onPlaced(building));
    g.on('zoned', (e) => { if (!e || e.z === 1) this.checkZoneReady(); });
    g.on('tutorialGoal', (e) => { if (e && e.id === 'zone_r') this.markZoneReady(); });
    g.on('tick', (dt) => { try { this.onTick(dt); } catch (e) { console.error('family tick', e); } });
    g.on('modal', (open) => this.onModal(open));
    this.patch();
    this.sync(false);
  }

  patch() {
    const g = this.game, self = this;
    const sim = g.sim;
    if (sim && !sim.__famPatched) {
      const orig = sim.isUnlocked.bind(sim);
      sim.isUnlocked = (def) => {
        if (def && def.familyLocked && !self.heirBorn() && !(g.state.cheats || g.state.unlockAll)) return false;
        return orig(def);
      };
      const origPlace = sim.placeBuilding.bind(sim);
      sim.placeBuilding = (type, x, y, opts = {}) => {
        const def = BUILDINGS[type];
        if (def && def.familyLocked && !opts.free && !sim.isUnlocked(def)) return { ok: false, why: '🧸 Unlocks when the Royal Heir is born' };
        return origPlace(type, x, y, opts);
      };
      sim.__famPatched = true;
    }
    const ui = g.ui;
    if (ui && !ui.__famPatched && typeof ui.toggleFlyout === 'function') {
      const origT = ui.toggleFlyout.bind(ui);
      ui.toggleFlyout = (cat) => { const r = origT(cat); try { self.fixFlyout(); } catch (e) { console.error(e); } return r; };
      ui.__famPatched = true;
    }
  }
  fixFlyout() {
    const ui = this.game.ui; if (!ui.flyout || this.game.sim.isUnlocked(KINDERGARTEN)) return;
    for (const card of ui.flyout.querySelectorAll('.bcard')) {
      if (card.querySelector('.bname')?.textContent !== KINDERGARTEN.name) continue;
      const c = card.querySelector('.bcost'); if (c) c.textContent = '👶 After the heir';
      card.onclick = () => { this.game.notify('🧸 The kindergarten unlocks when the Royal Heir is born. Angelina says: patience, darling.', 'info'); this.game.emit('sfx', 'error'); };
    }
  }

  sync(fresh) {
    if (fresh && this.game.state) this.game.state.mods.family = defaults();
    const f = this.st;
    this.patch();
    this.updateParkName();
    if (f.policy) this.mod('fam_policy', { rDemand: 10, happiness: 3 }); else this.game.sim.removeModifier('fam_policy');
    this.syncLoveMod();
    if (!f.nextTip) f.nextTip = Math.max(this.day, FIRST_DAY) + 25;
    this.readyAt = -1;
    if (!f.arrived) this.checkZoneReady();
    this.syncBadge();
  }
  // Angelina's cue: the player's first zoning success (>= 10 residential tiles or the tutorial's first goal)
  checkZoneReady() {
    const f = this.st; if (f.arrived || f.zoneReady) return;
    const z = this.game.world?.zone; if (!z) return;
    let n = 0;
    for (let i = 0; i < z.length; i++) if (z[i] === 1 && ++n >= ARRIVAL_ZONE_TILES) break;
    if (n >= ARRIVAL_ZONE_TILES) this.markZoneReady();
  }
  markZoneReady() { const f = this.st; if (!f.arrived && !f.zoneReady) f.zoneReady = true; }
  // real-time scheduler for the arrival (days may barely move while the player is still painting the first zone)
  onTick(dt) {
    const g = this.game; if (!g.started || !g.state) return;
    this.tickAcc += dt; if (this.tickAcc < 0.4) return; this.tickAcc = 0;
    const f = this.st; if (f.arrived || this.active || g.ui.modalKind) return;
    if (!f.zoneReady && this.day < ARRIVAL_FALLBACK) return;
    const pt = this.director ? this.director.playTime : performance.now() / 1000;
    if (this.readyAt < 0) { this.readyAt = pt; return; }
    if (pt - this.readyAt < ARRIVAL_DELAY) return;
    const t = g.tools; if (t && t.dragging) return;   // never land on top of a drag in progress
    if (!this.storySlot('fam-arrival', STORY_PRIO.arrival)) return;
    this.openEvent({ id: 'arrival' });
  }
  updateParkName() {
    const k = this.st.kids[0];
    BUILDINGS.family_park.name = k ? `${k.name}'s Park` : PARK_DEFAULT;
    BUILDINGS.family_park.desc = k
      ? `Named after the Royal Heir ${k.name}. Carousel, duck pond and a golden statue of the First Family.`
      : PARK_DESC;
  }
  syncLoveMod() {
    const f = this.st, sim = this.game.sim; if (!sim) return;
    if (!f.arrived) { sim.removeModifier('fam_love'); return; }
    if (f.love >= 85) sim.addModifier('fam_love', { happiness: 2, until: null });
    else if (f.love < 35) sim.addModifier('fam_love', { happiness: -2, until: null });
    else sim.removeModifier('fam_love');
  }
  syncBadge() {
    const f = this.st; if (!this.btn) return;
    this.btn.setBadge(f.unread ? (f.pregnancy ? '🍼' : '♥') : '');
  }
  policyCost() { return Math.round(100 + (this.game.state.stats.pop || 0) * 0.15); }

  // ---------------------------------------------------------------- daily scheduler
  onDay() {
    const s = this.game.state, f = this.st, day = s.day;
    if (day < 31) return;
    // pregnancy whispers
    if (f.pregnancy) {
      const p = (day - f.pregnancy.start) / (f.pregnancy.due - f.pregnancy.start);
      f.pregnancy.notes = f.pregnancy.notes || 0;
      const nxt = PREG_NOTES[f.pregnancy.notes];
      if (nxt && p >= nxt.at) { f.pregnancy.notes++; this.game.notify(nxt.text, 'info', { icon: nxt.icon, duration: 6500 }); }
    }
    // birthdays
    for (const k of f.kids) {
      const age = day - k.born;
      if (age > 0 && age % 360 === 0 && f.bdays[k.name + k.born] !== age) {
        f.bdays[k.name + k.born] = age;
        const y = age / 360;
        this.mod('fam_bday', { happiness: 2 }, 7);
        if (!this.director || this.director.toastOk('fam-bday', 30)) {
          this.kidToast(k, `🎂 Happy birthday, ${esc(k.name)}! ${y} year${y > 1 ? 's' : ''} old today. The nation gets cake; the treasury does not.`, 'good', { duration: 7000 });
        } else this.game.emit('headline', { text: `${k.name} turns ${y}: the nation gets cake, the treasury does not`, icon: '🎂', cat: 'family' });
        this.game.emit('fx', { type: 'confetti', ...this.capital() });
        this.journal('🎂', `${k.name} turned ${y}.`);
      }
    }
    // Angelina's advisor tips (toasts, non-blocking), rate-limited in real seconds by the pacing director
    if (f.arrived && day >= f.nextTip && !this.active) {
      const d = this.director;
      if (d && (d.busy() || !d.toastOk('angelina', TIP_GAP_SEC))) f.nextTip = day + 6;
      else { f.nextTip = day + 50 + Math.floor(Math.random() * 40); this.tip(); }
    }
    // story cards (the arrival is scheduled in real time by onTick)
    if (this.active || this.game.ui.modalKind) return;
    const ev = this.pickEvent();
    if (ev && ev.id !== 'arrival' && this.storySlot('fam-' + ev.id + (ev.e ? ':' + ev.e.id : ''), STORY_PRIO[ev.id] || 1)) this.openEvent(ev);
  }
  onMonth() {
    const f = this.st, s = this.game.state;
    if (!f.arrived) return;
    if (this.day - f.lastDate > 150) f.love = clamp(f.love - 3, 0, 100);
    if (s.happiness > 70) f.love = clamp(f.love + 1, 0, 100);
    this.syncLoveMod();
  }
  // Shuffle bag: every line of a category is used once before any repeats (and never twice in a row).
  draw(cat, n) {
    const f = this.st; f.bags = f.bags && typeof f.bags === 'object' ? f.bags : {};
    let b = f.bags[cat];
    if (!b || !Array.isArray(b.q) || !b.q.length || b.n !== n) b = f.bags[cat] = { n, q: shuffled(n, b ? b.last : -1), last: b ? b.last : -1 };
    let i = b.q.shift();
    if (!(i >= 0 && i < n)) i = 0;
    b.last = i;
    return i;
  }
  tip() {
    const s = this.game.state, f = this.st;
    if (f.love < 40 && f.lastTipKind !== 'low' && Math.random() < 0.6) { f.lastTipKind = 'low'; return this.angelina(LOVE_LOW[this.draw('low', LOVE_LOW.length)]); }
    // context-aware advice: each line at most once per 2 game years and 3 times per game, alternating with generic lines
    f.tipsUsed = f.tipsUsed && typeof f.tipsUsed === 'object' ? f.tipsUsed : {};
    const uses = f.tipsUsed.n || (f.tipsUsed.n = {});
    if (f.lastTipKind !== 'ctx') {
      const ctx = TIPS.filter(t => { try { return (uses[t.id] || 0) < 3 && (this.day - (f.tipsUsed[t.id] ?? -9999)) > 720 && t.when(s, this); } catch { return false; } });
      if (ctx.length) {
        const t = pick(ctx); f.tipsUsed[t.id] = this.day; uses[t.id] = (uses[t.id] || 0) + 1; f.lastTipKind = 'ctx';
        return this.angelina(t.text(s, this));
      }
    }
    f.lastTipKind = 'gen';
    this.angelina(GENERIC_TIPS[this.draw('gen', GENERIC_TIPS.length)]);
  }

  pickEvent() {
    const s = this.game.state, f = this.st, day = s.day;
    if (!f.arrived) return f.zoneReady || day >= ARRIVAL_FALLBACK ? { id: 'arrival' } : null;
    if (f.pregnancy) return day >= f.pregnancy.due ? { id: 'birth' } : null;
    if (day - f.lastEvent < GAP) return null;
    if (!f.wedding) return (s.stats.pop >= 300 || day >= 180) && day >= f.wedPostpone ? { id: 'wedding' } : null;
    if (!f.kids.length) return day - f.wedding.day >= 100 ? { id: 'pregnancy' } : null;
    const youngest = f.kids[f.kids.length - 1];
    if (f.kids.length < MAX_KIDS && day >= f.nextAnother && day - youngest.born >= 420) return { id: 'another' };
    if (day >= f.nextKidEvent) {
      const opts = [];
      for (const e of KID_EVENTS) {
        const k = f.kids.find(k => !f.seen[e.id + ':' + k.born] && day - k.born >= e.min && (!e.max || day - k.born <= e.max));
        if (k) opts.push({ e, k });
      }
      if (opts.length) {
        const o = opts[0].e.id === 'sleepless' ? opts[0] : pick(opts);
        return { id: 'kid', e: o.e, k: o.k };
      }
    }
    return null;
  }

  // ---------------------------------------------------------------- event modal plumbing
  openEvent(ev) {
    const g = this.game;
    this.active = ev; this.resolved = false;
    this.prevSpeed = g.paused ? 0 : (g.speed || 1);
    g.setSpeed(0);
    const el = document.createElement('div');
    el.className = 'fam-event';
    const titles = { arrival: '✈️ A Very Important Arrival', wedding: '💍 The Proposal', pregnancy: '🍼 Big News…', birth: this.st.kids.length ? '👶 A New Royal Baby!' : '👶 The Royal Heir Has Arrived!', another: '💞 Angelina Has That Look Again', kid: `${ev.e?.icon || '🧸'} ${esc(ev.e?.title(ev.k, this) || '')}` };
    g.ui.openModal({ title: titles[ev.id], el, width: ev.id === 'wedding' ? 760 : 640, kind: 'family-event', onClose: () => this.onEventClosed() });
    this.evEl = el;
    g.emit('sfx', 'notify');
    this['render_' + ev.id](el, ev);
  }
  done() { this.resolved = true; }
  close() { this.game.ui.closeModal(); }
  onEventClosed() {
    const ev = this.active; if (!ev) return;
    try { if (!this.resolved) this['dismiss_' + ev.id]?.(ev); } catch (e) { console.error(e); }
    this.active = null; this.evEl = null;
    this.st.lastEvent = Math.max(this.st.lastEvent, this.day);
    if (this.prevSpeed > 0 && this.game.paused && !this.game.ui.modalKind) this.game.setSpeed(this.prevSpeed);
  }
  onModal(open) {
    const ui = this.game.ui;
    if (open && this.active && ui.modalKind !== 'family-event') {
      // another module replaced our card: drop it (it will come back later), remember the speed
      this.hijacked = this.prevSpeed; this.active = null; this.evEl = null;
    } else if (!open && this.hijacked != null && !ui.modalKind) {
      if (this.hijacked > 0 && this.game.paused) this.game.setSpeed(this.hijacked);
      this.hijacked = null;
    }
  }

  // shared card pieces
  couple(extra = '') {
    return `<div class="fam-couple">
      <div class="fam-pp"><img src="${portraitUrl}" alt="August"/></div>
      <div class="fam-heart">❤</div>
      <div class="fam-pp ang">${angelinaSVG(96)}</div>${extra}</div>`;
  }
  choiceBtn(i, c, affordable = true) {
    return `<button class="fam-choice ${affordable ? '' : 'off'}" data-i="${i}" ${affordable ? '' : 'disabled'}>
      <span class="ci">${c.flag ? flagSVG(c.flag, 26) : ''}<em>${c.icon || ''}</em></span>
      <span class="ct"><b>${esc(c.label)}</b><small>${esc(c.sub || '')}${!affordable ? ' — not enough ₳' : ''}</small></span></button>`;
  }
  confetti(n = 70) {
    const wrap = document.createElement('div'); wrap.className = 'fam-confetti';
    const cols = ['#e8b931', '#ff4d6d', '#4dc3ff', '#7ee081', '#ffffff', '#b36bff', '#ff9f1c'];
    let h = '';
    for (let i = 0; i < n; i++) {
      const l = Math.random() * 100, d = Math.random() * 0.8, t = 2.4 + Math.random() * 1.8, r = Math.random() * 720 - 360, s = 6 + Math.random() * 7;
      h += `<i style="left:${l}%;width:${s}px;height:${s * 0.45}px;background:${pick(cols)};animation-delay:${d}s;animation-duration:${t}s;--r:${r}deg"></i>`;
    }
    wrap.innerHTML = h; document.body.appendChild(wrap);
    setTimeout(() => wrap.remove(), 5200);
  }
  celebrate(kind) {
    const g = this.game, c = this.capital();
    g.emit('sfx', kind === 'baby' ? 'baby' : 'fanfare');
    if (kind === 'baby') setTimeout(() => g.emit('sfx', 'fanfare'), 900);
    try { g.gfx.flyTo({ tx: c.x, tz: c.y + 4, dist: 30 }, 2.2); } catch {}
    for (let i = 0; i < 9; i++) setTimeout(() => g.emit('fx', { type: 'fireworks', x: c.x + (Math.random() - 0.5) * 10, y: c.y + (Math.random() - 0.5) * 10 }), 300 + i * 420);
    setTimeout(() => g.emit('fx', { type: 'confetti', x: c.x, y: c.y }), 500);
    this.confetti();
  }

  // ---------------------------------------------------------------- (1) arrival
  render_arrival(el) {
    el.innerHTML = `${this.couple('<div class="fam-plane">✈️</div>')}
      <h3 class="fam-h">First Lady Angelina has landed</h3>
      <p>Flight SU-1 from Moscow (via Bangkok, because obviously) touches down at the August Residence. Angelina steps out, adjusts her sunglasses, looks at your city and says:</p>
      <blockquote class="fam-q">"Darling. I love you. But we need to talk about your zoning plan."</blockquote>
      <p class="hint">Angelina joins the government as <b>First Lady & Chief Advisor</b>. Expect occasional, extremely honest tips.</p>
      <div class="fam-choices">
        ${this.choiceBtn(0, { icon: '🌹', label: 'Welcome her with 101 roses', sub: 'Russian tradition, slightly over the top · 💞 +8 love · ₳200' }, this.game.sim.canAfford(200))}
        ${this.choiceBtn(1, { icon: '🗺️', label: 'Hand her the zoning plan and a red pen', sub: 'Power couple energy · 🏠 +6 R-demand (3 months)' })}
      </div>`;
    el.onclick = (e) => {
      const b = e.target.closest('.fam-choice'); if (!b || b.disabled) return;
      if (b.dataset.i === '0') { this.spend(200); this.arrive(8); this.angelina('101 roses? You remembered! …Okay, now about those industrial zones.'); }
      else { this.arrive(3); this.mod('fam_arrival', { rDemand: 6 }, 90); this.angelina('Red pen activated. Rule one: no factories next to the beach.'); }
      this.done(); this.close();
    };
  }
  arrive(love) {
    const f = this.st; if (f.arrived) return;
    f.arrived = { day: this.day }; f.love = clamp(66 + love, 0, 100);
    f.nextTip = this.day + 30;
    this.journal('✈️', 'Angelina arrived from Moscow and became First Lady & Chief Advisor.');
    this.syncLoveMod();
  }
  dismiss_arrival() { this.arrive(0); }

  // ---------------------------------------------------------------- (2) proposal & royal wedding
  render_wedding(el) {
    const s = this.game.state;
    el.innerHTML = `${this.couple('<div class="fam-ring">💍</div>')}
      <p>Sunset. The whole ${esc(s.nation.name)} is watching (you did not plan that, the drone guy leaked it). You kneel in the sand with a ring of pure, unprintable, gold-backed August Coin. Angelina says <b>"Da! Ja! Yes!"</b> in three languages.</p>
      <p class="fam-sub">Now the hard part. <b>What kind of wedding?</b> It becomes a national holiday.</p>
      <div class="fam-wed">
        ${WEDDINGS.map((w, i) => {
          const cost = w.id === 'dk' ? Math.min(w.cost, Math.max(0, Math.floor(s.money))) : w.cost;
          const ok = this.game.sim.canAfford(cost);
          return `<button class="fam-wcard ${ok ? '' : 'off'}" data-i="${i}" ${ok ? '' : 'disabled'}>
            <div class="wtop">${flagSVG(w.flag, 30)}<span>${w.emoji}</span></div>
            <b>${w.name}</b><p>${w.blurb}</p><small>${w.fx}</small><div class="wcost">${cost ? money(cost) : 'Free — hygge is a state of mind'}</div></button>`;
        }).join('')}
      </div>
      <p class="hint" style="text-align:center">Close this card to postpone. Angelina: "Fine. But I am choosing the cake."</p>`;
    el.onclick = (e) => {
      const b = e.target.closest('.fam-wcard'); if (!b || b.disabled) return;
      const w = WEDDINGS[+b.dataset.i];
      const cost = w.id === 'dk' ? Math.min(w.cost, Math.max(0, Math.floor(this.game.state.money))) : w.cost;
      if (!this.spend(cost)) { this.game.notify('Not enough ₳ for that wedding', 'bad'); return; }
      this.done(); this.wed(w); this.celebrationView(el, 'wedding', w);
    };
  }
  wed(w) {
    const f = this.st;
    f.wedding = { day: this.day, style: w.id };
    w.apply(this); this.love(15);
    this.journal('💍', `The Royal Wedding — ${w.name}. Declared a national holiday.`);
    this.celebrate('wedding');
  }
  dismiss_wedding() { this.st.wedPostpone = this.day + 45; this.angelina('Postponed? Fine. But I am choosing the cake. And the band. And the country.'); }
  celebrationView(el, kind, data) {
    const s = this.game.state;
    const h2 = this.game.ui.modalWrap?.querySelector('.modal-head h2');
    if (h2) h2.innerHTML = kind === 'wedding' ? '💒 The Royal Wedding' : (data.heir ? '👑 Long Live the Royal Heir!' : '👶 A New Royal Baby!');
    if (kind === 'wedding') {
      el.innerHTML = `<div class="fam-celebrate">${this.couple('<div class="fam-ring big">💍</div>')}
        <div class="fam-big">Just Married!</div>
        <p>${esc(data.name)}. ${flagSVG(data.flag, 22)} Fireworks over the capital, dancing in the streets, and a national holiday called <b>Royal Wedding Day</b>. Angelina is officially <b>First Lady of ${esc(s.nation.name)}</b>.</p>
        <p class="hint">${data.fx}</p>
        <button class="btn gold fam-ok">🥂 Gorko! Skål! Saúde! Chon kaew!</button></div>`;
    } else {
      const k = data;
      el.innerHTML = `<div class="fam-celebrate baby">
        <div class="fam-babyhero">${kidSVG(k, this.day, 150)}</div>
        <div class="fam-big">${esc(k.name)}</div>
        <div class="fam-title">${esc(k.title)} of ${esc(s.nation.name)}</div>
        <div class="fam-slogan">“${esc(k.slogan)}”</div>
        <p>Born ${dateOf(k.born).label}. Citizenship: ${flagSVG('dk', 20)} ${flagSVG('ru', 20)} ${nationFlagSVG(s.nation.colors, 20)} — triple passport, zero tax returns.</p>
        <p class="hint">😊 +6 happiness (national celebration) · 🏠 baby boom: +3 R-demand forever${k.heir ? ` · 🧸 Kindergarten unlocked · 🎠 “${esc(k.name)}'s Park” available in Leisure` : ''}</p>
        <button class="btn gold fam-ok">👑 Long live ${esc(k.name)}!</button></div>`;
    }
    el.onclick = (e) => { if (e.target.closest('.fam-ok')) this.close(); };
  }

  // ---------------------------------------------------------------- (3) pregnancy & birth
  render_pregnancy(el) {
    el.innerHTML = `${this.couple('<div class="fam-plane">🍼</div>')}
      <p>Angelina hands you a tiny box. Inside: a onesie that says <b>"FUTURE TAXPAYER (0%)"</b>.</p>
      <blockquote class="fam-q">"Darling… the Republic is getting a new citizen. Due in about nine months. And no, you cannot name them 'Bitcoin'."</blockquote>
      <div class="fam-choices">
        ${this.choiceBtn(0, { icon: '📣', label: 'Tell the nation!', sub: '😊 +4 happiness (3 months) · 🏠 +5 R-demand (3 months)' })}
        ${this.choiceBtn(1, { icon: '🤫', label: 'Keep it a family secret for now', sub: '💞 +6 love' })}
      </div>`;
    el.onclick = (e) => {
      const b = e.target.closest('.fam-choice'); if (!b) return;
      this.done(); this.conceive();
      if (b.dataset.i === '0') { this.mod('fam_news', { happiness: 4, rDemand: 5 }, 90); this.game.notify('📣 BREAKING: The First Family is expecting! Baby stores report record sales of tiny Muay Thai shorts.', 'good', { duration: 7000 }); this.game.emit('fx', { type: 'confetti', ...this.capital() }); }
      else { this.love(6); this.angelina('Our little secret. (Babushka already knows. She always knows.)'); }
      this.close();
    };
  }
  conceive() {
    const f = this.st;
    f.pregnancy = { start: this.day, due: this.day + PREG_DAYS, notes: 0, sex: Math.random() < 0.5 ? 'f' : 'm', seed: (Math.random() * 1e9) | 0 };
    this.journal('🍼', `Big news: a ${f.kids.length ? 'new' : 'first'} baby is on the way! Due ${dateOf(f.pregnancy.due).label}.`);
  }
  dismiss_pregnancy() { this.conceive(); }

  render_another(el) {
    const f = this.st; const k = f.kids[f.kids.length - 1];
    el.innerHTML = `${this.couple(`<div class="fam-kidmini">${kidSVG(k, this.day, 54)}</div>`)}
      <p>${esc(k.name)} is ${kidAgeLabel(k, this.day)} and keeps asking for a little ${pick(['brother', 'sister'])} "to boss around". Angelina is looking at you <i>that</i> way.</p>
      <blockquote class="fam-q">"Darling, you always say a growing population is the best economic policy…"</blockquote>
      <div class="fam-choices">
        ${this.choiceBtn(0, { icon: '👶', label: 'Another heir! Grow the (tax-free) tax base', sub: 'a new baby in ~9 months · 💞 +6 love' })}
        ${this.choiceBtn(1, { icon: '⏳', label: 'Maybe next year', sub: 'Angelina: "I am writing this in my calendar."' })}
      </div>`;
    el.onclick = (e) => {
      const b = e.target.closest('.fam-choice'); if (!b) return;
      this.done();
      if (b.dataset.i === '0') { this.love(6); this.conceive(); this.game.notify('🍼 Big news… again! The Residence is getting a bigger nursery.', 'good', { duration: 6000 }); }
      else this.st.nextAnother = this.day + 360;
      this.close();
    };
  }
  dismiss_another() { this.st.nextAnother = this.day + 360; }

  render_birth(el) {
    const f = this.st, p = f.pregnancy;
    const sex = p.sex || 'f';
    const kid = { name: '', sex, born: this.day, seed: p.seed || 1, hair: (p.seed || 1) % 6, heir: f.kids.length === 0 };
    this.draft = { kid, slogan: SLOGANS[f.kids.length % SLOGANS.length] };
    const sugg = NAMES[sex].filter(([n]) => !f.kids.some(k => k.name === n));
    el.innerHTML = `<div class="fam-birth">
      <div class="fam-reveal ${sex}">
        <div class="fam-babyhero">${kidSVG(kid, this.day, 128)}</div>
        <div><div class="fam-big">It's a ${sex === 'f' ? 'girl' : 'boy'}!</div>
        <p>Born ${dateOf(this.day).label} at the August Residence. 3.4 kg of pure freedom. Mother and baby are doing great; the father is doing a lot of crying for a head of state.</p></div>
      </div>
      <label class="fam-lab">Name the ${f.kids.length ? 'new prince' + (sex === 'f' ? 'ss' : '') : 'Royal Heir'}</label>
      <input class="fam-name" maxlength="18" placeholder="Type a name…" value="${esc(sugg[0]?.[0] || '')}"/>
      <div class="fam-chips">${sugg.map(([n, c]) => `<button class="fam-chip" data-n="${n}" title="${esc(NAME_NOTES[n] || '')}">${flagSVG(c, 18)} ${n}</button>`).join('')}</div>
      <div class="fam-note hint"></div>
      <label class="fam-lab">Citizenship motto on the passport</label>
      <div class="fam-slogans">${SLOGANS.map((s, i) => `<button class="fam-chip sl ${s === this.draft.slogan ? 'on' : ''}" data-s="${i}">${esc(s)}</button>`).join('')}</div>
      <button class="btn gold fam-present">👑 Present ${f.kids.length ? 'the baby' : 'the Royal Heir'} to the nation</button>
    </div>`;
    const inp = el.querySelector('.fam-name'), note = el.querySelector('.fam-note');
    const showNote = () => { const n = NAME_NOTES[inp.value.trim()]; note.textContent = n ? `${inp.value.trim()}: ${n}` : ''; };
    showNote();
    inp.addEventListener('input', showNote);
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') el.querySelector('.fam-present').click(); });
    el.onclick = (e) => {
      const chip = e.target.closest('.fam-chip');
      if (chip && chip.dataset.n) { inp.value = chip.dataset.n; showNote(); this.game.emit('sfx', 'click'); return; }
      if (chip && chip.dataset.s) { this.draft.slogan = SLOGANS[+chip.dataset.s]; el.querySelectorAll('.fam-chip.sl').forEach(c => c.classList.toggle('on', c === chip)); return; }
      if (e.target.closest('.fam-present')) {
        const name = this.cleanName(inp.value, sex);
        inp.value = name;
        this.done(); const k = this.birth(name, this.draft.slogan); this.celebrationView(el, 'baby', k);
      }
    };
    // no autofocus: the speed keys 1/2/3 must never end up as the heir's name ("Long live 3!")
  }
  // a royal name needs at least one letter; anything else falls back to the first free suggestion
  cleanName(raw, sex) {
    const f = this.st;
    const name = String(raw ?? '').trim().replace(/\s+/g, ' ').slice(0, 18);
    if (HAS_LETTER.test(name)) return name;
    return NAMES[sex || 'f'].find(([n]) => !f.kids.some(k => k.name === n))?.[0] || NAMES[sex || 'f'][0]?.[0] || 'Sasha';
  }
  birth(name, slogan) {
    const f = this.st, p = f.pregnancy || { sex: 'f', seed: 1 };
    const first = f.kids.length === 0;
    const k = { name, sex: p.sex, born: this.day, seed: p.seed, hair: (p.seed || 1) % 6, heir: first, slogan: slogan || SLOGANS[0],
      title: first ? 'Royal Heir' : (p.sex === 'f' ? 'Princess of Liberty' : 'Prince of Liberty') };
    f.kids.push(k); f.pregnancy = null;
    this.mod('fam_birth', { happiness: 6 }, 60);
    this.mod('fam_boom', { rDemand: 3 * f.kids.length });
    this.love(10);
    f.nextKidEvent = this.day + 40;
    f.nextAnother = this.day + 540;
    this.updateParkName();
    this.journal('👶', `${k.name} was born — ${k.title}. Motto: “${k.slogan}”`);
    this.celebrate('baby');
    if (first) setTimeout(() => this.game.notify('🧸 Little Liberty Kindergarten unlocked (Services) · 🎠 ' + esc(BUILDINGS.family_park.name) + ' available (Leisure)', 'good', { duration: 8000 }), 2500);
    this.game.emit('familyBirth', { kid: k });
    return k;
  }
  dismiss_birth() {
    const f = this.st; if (!f.pregnancy) return;
    const inp = this.evEl?.querySelector('.fam-name');
    const sex = f.pregnancy.sex || 'f';
    const name = this.cleanName(inp ? inp.value : '', sex);
    this.birth(name, this.draft?.slogan);
  }

  // ---------------------------------------------------------------- (4) kid events
  render_kid(el, ev) {
    const { e, k } = ev, f = this.st;
    const has = (t) => this.count(t) > 0;
    const choices = e.choices.filter(c => (!c.needs || has(c.needs)) && (!c.needsNot || !has(c.needsNot)));
    this.kidChoices = choices;
    el.innerHTML = `<div class="fam-kidcard">
        <div class="fam-kidhead">${kidSVG(k, this.day, 92)}<div><b>${esc(k.name)}</b><small>${esc(k.title)} · ${kidAgeLabel(k, this.day)}</small></div></div>
        ${e.special === 'flag' ? `<div class="fam-drawing">${kidFlagSVG(k.seed, 300)}</div>` : ''}
        <p>${e.text(k, this)}</p>
      </div>
      <div class="fam-choices">${choices.map((c, i) => this.choiceBtn(i, c, !c.cost || this.game.sim.canAfford(c.cost))).join('')}</div>`;
    el.onclick = (evt) => {
      const b = evt.target.closest('.fam-choice'); if (!b || b.disabled) return;
      const c = choices[+b.dataset.i];
      if (c.cost && !this.spend(c.cost)) return;
      this.done();
      f.seen[e.id + ':' + k.born] = this.day; f.nextKidEvent = this.day + 100 + Math.floor(Math.random() * 90);
      let msg = '';
      try { msg = c.apply(this, k) || ''; } catch (err) { console.error(err); }
      this.journal(e.icon, `${e.title(k, this)} — ${c.label}`);
      this.close();
      if (msg) this.kidToast(k, msg, 'good', { duration: 7500 });
      if (e.special === 'flag' && c.label.startsWith('Adopt')) { this.game.emit('sfx', 'fanfare'); this.game.emit('fx', { type: 'fireworks', ...this.capital() }); }
    };
  }
  dismiss_kid(ev) { const f = this.st; f.seen[ev.e.id + ':' + ev.k.born] = this.day; f.nextKidEvent = this.day + 100; }

  // ---------------------------------------------------------------- placed buildings
  onPlaced(b) {
    if (!b) return;
    const f = this.st;
    if (b.type === 'playground' && this.count('playground') === 1 && f.arrived) {
      this.angelina(f.kids.length ? `${esc(f.kids[0].name)} has inspected the slide and declared it "acceptable".` : 'A playground? Subtle, darling. Very subtle. 😏');
    } else if (b.type === 'kindergarten' && this.count('kindergarten') === 1 && f.kids.length) {
      this.kidToast(f.kids[0], `🧸 ${esc(f.kids[0].name)} cut the ribbon at Little Liberty Kindergarten. With teeth.`);
    } else if (b.type === 'family_park') {
      const k = f.kids[0];
      if (k) { this.kidToast(k, `🎠 ${esc(k.name)}'s Park is open! The golden statue already has a pigeon on it. Democracy.`); this.game.emit('fx', { type: 'confetti', x: b.x + 1, y: b.y + 1 }); }
      else if (f.arrived) this.angelina('A park named "Heir\'s Park"… with no heir. Interesting choice, Mr President. 😏');
    }
  }

  // ---------------------------------------------------------------- overview modal
  openOverview() {
    const f = this.st; f.unread = false; this.syncBadge();
    const el = document.createElement('div'); el.className = 'fam-ov';
    this.game.ui.openModal({ title: '👨‍👩‍👧 The First Family', el, width: 760, kind: 'family' });
    this.ovEl = el;
    this.renderOverview();
    el.onclick = (e) => this.overviewClick(e);
  }
  loveTier(v) { return v >= 90 ? 'Soulmates' : v >= 75 ? 'Power couple' : v >= 55 ? 'Smitten' : v >= 35 ? 'It\'s complicated' : 'Sleeping on the sofa'; }
  renderOverview() {
    const el = this.ovEl; if (!el) return;
    const g = this.game, s = g.state, f = this.st, day = this.day;
    const title = MILESTONES[s.milestone]?.title || 'Founder';
    const angTitle = !f.arrived ? 'In transit ✈️ Moscow → Bangkok → home' : f.wedding ? 'First Lady & Chief Advisor' : 'Partner & Chief Advisor';
    const stage = !f.arrived ? (f.zoneReady ? 'Angelina is on final approach. She has already read your zoning plan.' : 'Angelina lands as soon as you zone your first neighbourhood. She has already read your zoning plan.')
      : f.pregnancy ? `🍼 Expecting! Due ${dateOf(f.pregnancy.due).label}.`
      : !f.wedding ? 'Engagement status: "she keeps sending you ring links".'
      : f.kids.length ? `${f.kids.length} ${f.kids.length > 1 ? 'children' : 'child'} · married ${dateOf(f.wedding.day).label}`
      : `Married ${dateOf(f.wedding.day).label} · the nursery is painted and ready.`;
    const lv = Math.round(f.love);
    const tabs = [['family', '👨‍👩‍👧 Family'], ['tree', '🌳 Heritage'], ['book', `📖 Scrapbook (${f.journal.length})`]];
    el.innerHTML = `
      <div class="fam-hero">
        <div class="fam-person">
          <div class="fam-pp xl"><img src="${portraitUrl}" alt="August"/></div>
          <b>August</b><small>${esc(title)} · ${flagSVG('dk', 18)} ${flagSVG('ru', 18)}</small>
        </div>
        <div class="fam-mid">
          <div class="fam-heart big ${f.arrived ? '' : 'dim'}">❤</div>
          <div class="fam-meter"><i style="width:${f.arrived ? lv : 0}%"></i></div>
          <div class="fam-tier">${f.arrived ? `Love-o-meter: <b>${lv}</b> · ${this.loveTier(lv)}` : 'Love-o-meter: long distance mode'}</div>
          <div class="fam-stage">${stage}</div>
        </div>
        <div class="fam-person">
          <div class="fam-pp xl ang ${f.arrived ? '' : 'away'}">${angelinaSVG(118, { veil: !!f.wedding })}</div>
          <b>Angelina</b><small>${angTitle} · ${flagSVG('ru', 18)}</small>
        </div>
      </div>
      <div class="fam-tabs">${tabs.map(([id, n]) => `<button data-tab="${id}" class="${this.tab === id ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="fam-tab">${this.tab === 'tree' ? this.treeHTML() : this.tab === 'book' ? this.bookHTML() : this.familyHTML()}</div>`;
  }
  familyHTML() {
    const s = this.game.state, f = this.st, day = this.day;
    let kids = '';
    if (f.kids.length) kids = f.kids.map(k => `<div class="fam-kid">${kidSVG(k, day, 74)}<div><b>${esc(k.name)}</b><small>${esc(k.title)} · ${kidAgeLabel(k, day)}</small><em>“${esc(k.slogan)}”</em></div></div>`).join('');
    if (f.pregnancy) {
      const p = clamp((day - f.pregnancy.start) / (f.pregnancy.due - f.pregnancy.start), 0, 1);
      kids += `<div class="fam-kid preg"><div class="fam-egg">🍼</div><div><b>Heir loading… ${Math.round(p * 100)}%</b><div class="fam-meter sm"><i style="width:${p * 100}%"></i></div><small>Due ${dateOf(f.pregnancy.due).label}. Do not install updates.</small></div></div>`;
    }
    if (!kids) kids = `<div class="fam-empty">${!f.arrived ? 'First things first: Angelina has to land.' : !f.wedding ? 'No heirs yet. Angelina: "Ring first, darling. I am Russian, not crazy."' : 'No heirs yet. The nursery has a tiny Muay Thai bag and a Matryoshka waiting.'}</div>`;
    const cooldown = Math.max(0, DATE_COOLDOWN - (day - f.lastDate));
    const dates = f.arrived ? DATES.map(d => {
      const ok = !cooldown && this.game.sim.canAfford(d.cost);
      return `<button class="fam-date ${ok ? '' : 'off'}" data-date="${d.id}" ${ok ? '' : 'disabled'} title="${esc(d.quote)}"><span>${d.icon}</span><b>${d.name}</b><small>${money(d.cost)} · 💞 +${d.love}</small></button>`;
    }).join('') : '';
    const cost = this.policyCost();
    return `<div class="fam-cols">
      <div class="fam-col">
        <h4>Royal Children</h4>
        <div class="fam-kids">${kids}</div>
        ${f.arrived ? `<h4>Date night ${cooldown ? `<span class="hint">· next in ${cooldown} days</span>` : ''}</h4><div class="fam-dates">${dates}</div>` : ''}
      </div>
      <div class="fam-col">
        <h4>Family policy</h4>
        <div class="fam-policy ${f.policy ? 'on' : ''}">
          <div class="ph"><span>👶</span><div><b>Family-Friendly Nation</b><small>Baby bonus for every new citizen. Paid from savings, not from a new ministry.</small></div>
          <button class="fam-switch ${f.policy ? 'on' : ''}" data-act="policy" aria-label="toggle"><i></i></button></div>
          <div class="pfx"><span>🏠 +10 R-demand</span><span>😊 +3 happiness</span><span class="neg">💸 −${money(cost)}/mo</span></div>
        </div>
        <h4>Family-friendly buildings</h4>
        <div class="fam-blds">
          ${[PLAYGROUND, KINDERGARTEN, BUILDINGS.family_park].map(d => {
            const unlocked = this.game.sim.isUnlocked(d); const built = d.unique && this.count(d.id) > 0;
            return `<button class="fam-bld ${unlocked && !built ? '' : 'off'}" data-build="${d.id}"><span>${d.icon}</span><div><b>${esc(d.name)}</b><small>${built ? '✓ Built' : unlocked ? money(d.cost) + ' · ' + d.size.join('×') : '🔒 after the heir is born'}</small></div></button>`;
          }).join('')}
        </div>
      </div>
    </div>`;
  }
  treeHTML() {
    const s = this.game.state, f = this.st, day = this.day;
    const W = 700, kids = f.kids, kn = kids.length;
    const node = (x, y, inner, label, sub, cls = '') => `<div class="fam-node ${cls}" style="left:${x}px;top:${y}px">${inner}<b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
    const kidX = (i) => W / 2 + (i - (kn - 1) / 2) * 120;
    const lines = [
      'M110 96 C110 118 190 108 190 128', 'M270 96 C270 118 190 108 190 128',     // DK, RU -> August
      'M540 96 L540 128',                                                     // RU -> Angelina
      'M350 196 L350 240',                                                    // couple -> Republic
      ...kids.map((k, i) => `M350 342 C350 356 ${kidX(i)} 352 ${kidX(i)} 372`),
    ];
    if (f.pregnancy) lines.push(`M350 342 C350 356 ${kidX(kn)} 352 ${kidX(kn)} 372`);
    const H = kn || f.pregnancy ? 470 : 340;
    return `<div class="fam-tree" style="width:${W}px;height:${H}px">
      <svg width="${W}" height="${H}" class="fam-lines">${lines.map(d => `<path d="${d}"/>`).join('')}
        <path class="love" d="M234 158 L496 158"/></svg>
      ${node(110, 0, `<div class="fam-fl">${flagSVG('dk', 54)}</div>`, 'Denmark', 'hygge · Lego · 25% VAT')}
      ${node(270, 0, `<div class="fam-fl">${flagSVG('ru', 54)}</div>`, 'Russia', 'babushkas · ballet · banya')}
      ${node(540, 0, `<div class="fam-fl">${flagSVG('ru', 54)}</div>`, 'Russia', 'Moscow · borscht · elegance')}
      ${node(190, 120, `<div class="fam-pp md"><img src="${portraitUrl}"/></div>`, 'August', 'half Danish, half Russian, 100% free')}
      ${node(350, 138, `<div class="fam-heart">❤</div>`, '', f.wedding ? 'married' : f.arrived ? 'together' : 'long distance', 'heart')}
      ${node(540, 120, `<div class="fam-pp md ang">${angelinaSVG(64)}</div>`, 'Angelina', f.wedding ? 'First Lady' : 'Chief Advisor')}
      ${node(350, 238, `<div class="fam-crown">👑</div>`, esc(s.nation.name), `${nationFlagSVG(s.nation.colors, 18)} founded ${dateOf(0).label}`, 'rep')}
      ${kids.map((k, i) => node(kidX(i), 368, `<div class="fam-pp sm kid">${kidSVG(k, day, 58)}</div>`, esc(k.name), `${esc(k.title)} · ${kidAgeLabel(k, day)}`)).join('')}
      ${f.pregnancy ? node(kidX(kn), 368, `<div class="fam-pp sm kid q">?</div>`, 'Coming soon', `due ${dateOf(f.pregnancy.due).label}`) : ''}
    </div>
    <p class="hint fam-heritage">Heritage: ${flagSVG('dk', 16)} Denmark + ${flagSVG('ru', 16)} Russia → 👑 the Republic. Next generation: ${flagSVG('dk', 16)} ${flagSVG('ru', 16)} ${flagSVG('th', 16)} ${flagSVG('br', 16)} — and whichever passport comes with the least paperwork.</p>`;
  }
  bookHTML() {
    const f = this.st;
    if (!f.journal.length) return `<div class="fam-empty">The scrapbook is empty. The best chapters are still ahead. ✍️</div>`;
    return `<div class="fam-book">${f.journal.slice().reverse().map(j => `<div class="fam-entry"><span>${j.icon}</span><div><small>${dateOf(j.day).label}</small><p>${esc(j.text)}</p></div></div>`).join('')}</div>`;
  }
  overviewClick(e) {
    const g = this.game, f = this.st;
    const tab = e.target.closest('[data-tab]');
    if (tab) { this.tab = tab.dataset.tab; g.emit('sfx', 'click'); return this.renderOverview(); }
    if (e.target.closest('[data-act="policy"]')) {
      f.policy = !f.policy;
      if (f.policy) { this.mod('fam_policy', { rDemand: 10, happiness: 3 }); this.journal('👶', 'Family-Friendly Nation policy enacted: baby bonus for every newborn citizen.'); if (f.arrived) this.angelina('Baby bonus! Finally a government program I approve of. Funded by not having a Ministry of Anything.'); }
      else { g.sim.removeModifier('fam_policy'); g.notify('👶 Baby bonus suspended. The storks are on strike.', 'info'); }
      g.emit('sfx', 'click');
      return this.renderOverview();
    }
    const d = e.target.closest('[data-date]');
    if (d && !d.disabled) {
      const dt = DATES.find(x => x.id === d.dataset.date);
      if (!this.spend(dt.cost)) return;
      f.lastDate = this.day; this.love(dt.love);
      this.angelina(dt.quote);
      g.emit('sfx', 'cash');
      this.journal(dt.icon, `Date night: ${dt.name}.`); f.unread = false; this.syncBadge();
      return this.renderOverview();
    }
    const b = e.target.closest('[data-build]');
    if (b) {
      const def = BUILDINGS[b.dataset.build];
      if (!g.sim.isUnlocked(def)) { g.notify('🧸 Unlocks when the Royal Heir is born.', 'info'); return; }
      if (def.unique && this.count(def.id) > 0) { g.notify(`${def.name} is already built.`, 'info'); return; }
      g.ui.closeModal(); this.buildTool(def.id);
    }
  }
}

export function install(game) {
  const fam = new Family(game);
  fam.install();
  return {
    api: fam,
    // QA / cheats helpers
    state: () => fam.st,
    trigger: (id) => { const ev = id === 'kid' ? fam.pickEvent() : { id }; if (ev && !fam.active) { try { game.director?.tryStory('fam-' + ev.id, 3); } catch {} fam.openEvent(ev); } },
    open: () => fam.openOverview(),
  };
}
