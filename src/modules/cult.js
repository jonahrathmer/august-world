// Module: cult — THE CULT OF AUGUST. An escalating, loving personality-cult parody that makes the whole
// city worship August: his face on rooftop billboards and facade banners, citizens' speech bubbles, the
// August Coin, Augustday, Augustmonth, the anthem karaoke, a blimp, skytyping, the August-Signal, placeable
// worship buildings (category "Glory to August"), the Augustism meter and the Hall of August (+ postcards).
// The first 30 minutes of a new game are scripted (see cult/content.js BEATS) to hit a new joke every 1–3 min.
//
// State: game.state.mods.cult. Public API (game.modules.cult):
//   level() -> Augustism 0..100 · say(text, building?) · card({...}) · fire(beatId) · skywrite(text)
//   openHall() · openAnthem() · postcard() · stats() · confetti() · banknotes()
import { BUILDINGS } from '../core/catalog.js';
import { N } from '../core/constants.js';
import { CULT_TYPES, CULT_FLAGS, UNLOCK, setUnlocked } from './cult/buildings.js';
import { loadArt, onArtReady } from './cult/art.js';
import { kit, updateKit, setKitTime } from './cult/kit.js';
import { Billboards } from './cult/billboards.js';
import { CultSky, SKY_TEXTS } from './cult/sky.js';
import { Bubbles } from './cult/bubbles.js';
import { CultUI, stripTags } from './cult/ui.js';
import { BEATS, BUBBLES, REACTIVE, LATER, HEADLINES, AUGUSTMONTH } from './cult/content.js';

// [who, name, line] — a citizen (or seagull, or astronaut) chimes in a few seconds after a beat
const BEAT_ECHO = {
  census: ['🧾', 'Census taker', 'Question 1: “Favourite person?” Question 2: “Are you sure?” Everyone wrote August twice.'],
  dictionary: ['🧑‍🏫', 'Teacher', 'Today’s spelling test: “august, augusted, augusting”. Everybody passed.'],
  glasses: ['🧑‍🚀', 'ISS', 'Ground control, we have visual on the glasses. Repeat: the glasses. Over.'],
  bird: ['🐦', 'A seagull', 'Squawk. (Translation: “honoured to be considered”.)'],
  skywriter: ['✈️', 'Pilot', 'Hold on, the “G” wasn’t majestic enough. Going round again!'],
  sadlaw: ['🚓', 'Police', 'Sir, you look a bit glum. Here is a free ice cream. Please comply.'],
  signal: ['🦹', 'Neighbouring tax collector', 'Is that… the August Signal? Abort the VAT increase. ABORT.'],
  augustday: ['📅', 'Monday', 'I would like to file a complaint. Where are the forms? …There are no forms?'],
};
const BEAT_GAP = 40;              // min real seconds between scripted beats
const BUBBLE_GAP = [15, 28];      // seconds between citizen bubbles
const LATER_GAP = [190, 300];     // endless jokes after the scripted arc
const SKY_GAP = [260, 420];       // repeat skytyping
const WEEKDAYS = ['Monday', 'Augustday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const rnd = (a, b) => a + Math.random() * (b - a);
const BUILD_SCORE = { august_billboard: 3, august_bust: 2, burger_august: 2, ministry_august: 12, august_blimp_hangar: 5, temple_of_august: 12, mount_augustmore: 15, statue: 8 };

function defaults() {
  return { v: 1, t: 0, fired: {}, log: [], bonus: 0, unlocked: {}, flags: {}, forced: [], lastBeatT: -999, nextBubble: 22, nextLater: 0, nextSky: 0, amCount: 0, lastAmToastT: -999, lastNotesT: -999, bag: [] };
}

class Cult {
  constructor(game) {
    this.game = game;
    this.modalOpen = false;
    this.ui = new CultUI(game, this);
    this.bubbles = new Bubbles(game, this.ui.bubbleLayer);
    this.billboards = new Billboards(game);
    this.sky = new CultSky(game);
    this.holdUntil = 0;     // real time (m.t) before which no beat fires (milestone banners etc.)
    this._lvl = 0; this._lvlT = 99;
    this.ensure();
    try { kit(); } catch (e) { console.error('cult kit', e); }
    loadArt();

    // HUD: Augustism badge (hidden until the 'meter' beat), toolbar category (hidden until 'billboard')
    this.btn = game.ui?.addTopButton?.({ id: 'cult', icon: '🙇', label: 'Hall of August — Augustism (the national love-meter)', onClick: () => this.openHall() });
    if (this.btn) this.btn.el.style.display = 'none';
    game.ui?.addPanelSection?.((b) => this.panel(b));
    // button inside August's dossier (portrait click)
    game.ui?.onPortraitClick?.(({ el }) => {
      if (!el) return;
      const b = document.createElement('button'); b.className = 'btn gold inline'; b.textContent = '🖼️ Hall of August';
      b.onclick = () => this.openHall(); el.appendChild(b);
    });

    game.on('gameStarted', () => this.onStart(true));
    game.on('stateLoaded', () => this.onStart(false));
    game.on('tick', (dt) => this.tick(dt));
    game.on('modal', (open) => { this.modalOpen = !!open; });
    game.on('month', () => this.onMonth());
    game.on('milestone', () => { this.holdUntil = Math.max(this.holdUntil, (this.m?.t || 0) + 12); });
    game.on('placed', ({ building }) => this.onPlaced(building));
    game.on('built', ({ building }) => { if (building && (building.type === 'august_blimp_hangar')) this.syncBlimps(); this._lvlT = 99; });
    game.on('demolished', ({ building }) => { if (building && building.type === 'august_blimp_hangar') this.syncBlimps(); this._lvlT = 99; });
    game.on('familyBirth', (e) => this.onBirth(e));
    game.gfx.updaters.add((dt, t) => this.frame(dt, t));
  }

  get m() { return this.game.state?.mods?.cult; }
  ensure() {
    const s = this.game.state; if (!s) return null;
    if (!s.mods || typeof s.mods !== 'object') s.mods = {};
    let m = s.mods.cult;
    if (!m || typeof m !== 'object') m = s.mods.cult = defaults();
    else { const d = defaults(); for (const k in d) if (m[k] === undefined) m[k] = d[k]; }
    return m;
  }

  // ---------------------------------------------------------------- lifecycle
  onStart(fresh) {
    const m = this.ensure(); if (!m) return;
    // restore building unlocks
    for (const id of Object.keys(UNLOCK)) setUnlocked(id, !!m.unlocked[id], this.game.state.stats?.pop || 0);
    this.billboards.forced = new Set(m.forced || []);
    this.billboards.setEnabled(!!m.fired.poster);
    this.sky.setSignal(!!m.fired.signal);
    if (m.fired.coin) this.ui.coinIcon();
    this.syncHud();
    this.syncBlimps();
    // in August already? (loading a save during Augustmonth)
    const d = this.game.date; this.setParty(d && d.month === 7 && m.amCount >= 2);
    this.hookDate();
    if (fresh) { m.nextBubble = 22; }
  }

  syncHud() {
    const m = this.m; if (!m) return;
    if (this.btn) this.btn.el.style.display = m.fired.meter ? '' : 'none';
    const tb = document.querySelector('.toolbar [data-cat="august"]');
    if (tb) tb.style.display = m.fired.billboard ? '' : 'none';
    this.refreshBadge(true);
  }
  refreshBadge(force) {
    if (!this.btn || !this.m?.fired.meter) return;
    const a = Math.round(this.level());
    if (force || a !== this._badge) { this._badge = a; this.btn.setBadge(a + '%'); }
  }

  // Augustism 0..100
  level() {
    const m = this.m; if (!m) return 0;
    if (this._lvlT < 2) return this._lvl;
    this._lvlT = 0;
    let s = m.bonus;
    const st = this.stats(true);
    for (const [k, v] of Object.entries(BUILD_SCORE)) s += (st.byType[k] || 0) * v * (k === 'august_billboard' || k === 'august_bust' ? 1 : 1);
    s = Math.min(100, Math.max(0, s));
    if (m.fired.worship) s = 100;
    this._lvl = s;
    return s;
  }
  stats(raw) {
    const byType = {};
    for (const b of Object.values(this.game.state.buildings || {})) if (BUILD_SCORE[b.type] != null) byType[b.type] = (byType[b.type] || 0) + 1;
    if (raw) return { byType };
    const c = this.billboards.counts || { billboards: 0, banners: 0 };
    return { byType, billboards: c.billboards, banners: c.banners, busts: byType.august_bust || 0, blimps: this.sky.blimps.length, burgers: byType.burger_august || 0 };
  }

  syncBlimps() {
    const m = this.m; if (!m) return;
    let n = m.fired.blimp ? 1 : 0;
    try { n += this.game.sim.count('august_blimp_hangar'); } catch { /* ignore */ }
    this.sky.setBlimps(n);
  }
  setParty(on) { CULT_FLAGS.party = !!on; this.billboards.setParty(!!on); }

  // ---------------------------------------------------------------- per-frame
  frame(dt, t) {
    const g = this.game; if (!g.started || !this.m) return;
    const night = g.gfx.night || 0;
    updateKit(night); setKitTime(t);
    this._lvlT += dt;
    this.billboards.setLevel(this.level());
    this.billboards.update(dt, night);
    this.sky.update(dt, t, night, g.paused);
    this.bubbles.update(dt);
  }

  tick(dt) {
    const g = this.game, m = this.m;
    if (!g.started || !m || g.paused || !(g.speed > 0)) return;
    this.refreshBadgeT = (this.refreshBadgeT || 0) + dt;
    if (this.refreshBadgeT > 1) {
      this.refreshBadgeT = 0; this.refreshBadge(); this.applyModifier();
      // the tutorial's "Welcome, Founder" card is its own overlay (not a HUD modal): let the player read it in peace
      const intro = document.getElementById('intro');
      this.uiBusy = !!document.querySelector('.tut-howto-wrap, .ar-banner') || !!(intro && intro.isConnected && getComputedStyle(intro).display !== 'none' && +getComputedStyle(intro).opacity > 0.05);
    }
    if (this.modalOpen || this.uiBusy) return;
    m.t += dt;
    // scripted beats
    if (m.t >= this.holdUntil && m.t - m.lastBeatT >= BEAT_GAP) {
      for (const bt of BEATS) {
        if (m.fired[bt.id] || m.t < bt.at) continue;
        if (bt.pop && (g.state.stats.pop || 0) < bt.pop) continue;
        if (bt.needNoStatue && g.sim.count('statue') > 0) { m.fired[bt.id] = g.state.day; continue; }
        this.fire(bt.id); break;
      }
    }
    // citizens talk
    if (m.t >= m.nextBubble) { m.nextBubble = m.t + rnd(BUBBLE_GAP[0], BUBBLE_GAP[1]); if (m.fired.hello) this.randomBubble(); }
    // after the arc: endless jokes + occasional skytyping
    if (m.fired.worship) {
      if (!m.nextLater) m.nextLater = m.t + rnd(LATER_GAP[0], LATER_GAP[1]);
      if (m.t >= m.nextLater && m.t - m.lastBeatT > 60) { m.nextLater = m.t + rnd(LATER_GAP[0], LATER_GAP[1]); this.laterJoke(); }
    }
    if (m.fired.skywriter) {
      if (!m.nextSky) m.nextSky = m.t + rnd(SKY_GAP[0], SKY_GAP[1]);
      if (m.t >= m.nextSky) { m.nextSky = m.t + rnd(SKY_GAP[0], SKY_GAP[1]); this.sky.skywrite(SKY_TEXTS[(Math.random() * SKY_TEXTS.length) | 0]); }
    }
  }

  applyModifier() {
    const g = this.game, A = this.level();
    const key = Math.round(A / 5);
    if (key === this._modKey) return; this._modKey = key;
    try { g.sim.addModifier('cult', { happiness: +(A * 0.03).toFixed(2), tourism: Math.round(A * 0.4), src: 'cult' }); } catch { /* ignore */ }
  }

  // ---------------------------------------------------------------- beats
  logBeat(id, icon, text) {
    const m = this.m; const d = this.game.date;
    m.log.push({ id, icon, text: stripTags(text), date: d ? d.label : '' });
    if (m.log.length > 60) m.log.shift();
  }
  headline(text, icon = '🙇', hot = false) { try { this.game.emit('headline', { text, icon, cat: 'cult', hot }); } catch { /* ignore */ } }
  card(o) { return this.ui.card(o); }

  fire(id) {
    const g = this.game, m = this.m; if (!m) return;
    const bt = BEATS.find(b => b.id === id); if (!bt) return;
    m.fired[id] = g.state.day; m.lastBeatT = m.t;
    m.bonus += 4;
    this._lvlT = 99;
    const cardOf = (extra = {}) => { if (bt.msg) { this.card({ icon: bt.icon, msg: bt.msg, big: !!bt.big, ...extra }); this.logBeat(id, bt.icon, bt.msg); } if (bt.headline) this.headline(bt.headline, bt.icon, !!bt.big); };
    const cap = this.capital();
    try {
      switch (id) {
        case 'hello': {
          m.bonus -= 4;
          const home = this.bubbles.pickVisible() || this.findBuilding(b => b.type === 'residence');
          this.bubbles.say('Wait… is that… THE August?! 😳', home || { x: cap.x, y: 1.5, z: cap.z }, { gold: true, name: 'A tourist', who: '📸', life: 7 });
          setTimeout(() => { const b2 = this.bubbles.pickVisible(); if (b2) this.bubbles.say('Act natural. ACT NATURAL.', b2, { who: '😬', life: 5.5 }); }, 2600);
          this.logBeat(id, '📸', 'A tourist recognised August. Composure was not maintained.');
          break;
        }
        case 'poster': {
          this.billboards.setEnabled(true);   // first portraits go on the Residence itself (see billboards.js)
          cardOf({ buttons: [{ label: '📍 Show me', onClick: () => this.flyTo(cap.x, cap.z, 12) }] });
          g.emit('sfx', 'notify');
          break;
        }
        case 'meter': {
          cardOf({ buttons: [{ label: '🖼️ Open the Hall of August', onClick: () => this.openHall() }] });
          this.syncHud();
          this.btn?.el.classList.add('cult-pulse');
          g.emit('sfx', 'notify');
          break;
        }
        case 'coin': {
          cardOf();
          this.ui.coinPopup();
          setTimeout(() => this.ui.coinIcon(), 2600);
          g.emit('sfx', 'cash');
          break;
        }
        case 'billboard': {
          const b = this.bestBillboardSpot();
          if (b) { this.billboards.force(b.id); m.forced = [...this.billboards.forced]; }
          this.syncHud();
          const tb = document.querySelector('.toolbar [data-cat="august"]'); tb?.classList.add('cult-pulse');
          const at = b ? { x: b.x + b.w / 2, z: b.y + b.h / 2 } : cap;
          cardOf({ buttons: [{ label: '📍 Show me', onClick: () => this.flyTo(at.x, at.z, 11) }, { label: '🙇 Build more', onClick: () => this.openBuildMenu() }] });
          g.emit('sfx', 'fanfare');
          g.emit('fx', { type: 'confetti', x: Math.floor(at.x), y: Math.floor(at.z), w: 1, h: 1 });
          break;
        }
        case 'augustday': { m.flags.augustday = true; cardOf(); this.hookDate(); g.emit('sfx', 'notify'); break; }
        case 'statue_hint': {
          const unlocked = g.sim.isUnlocked(BUILDINGS.statue || {});
          cardOf({ buttons: unlocked && BUILDINGS.statue ? [{ label: '🗿 Fine, build the statue', onClick: () => g.tools?.setTool('build:statue') }] : [] });
          break;
        }
        case 'ministry': case 'temple': case 'mount': {
          const bid = { ministry: 'ministry_august', temple: 'temple_of_august', mount: 'mount_augustmore' }[id];
          m.unlocked[bid] = true; setUnlocked(bid, true, g.state.stats.pop);
          cardOf({ buttons: [{ label: `${BUILDINGS[bid].icon} Build it`, onClick: () => { this.openBuildMenu(); g.tools?.setTool('build:' + bid); } }] });
          g.emit('sfx', 'fanfare');
          break;
        }
        case 'blimp': {
          this.syncBlimps();
          cardOf({ buttons: [{ label: '🎈 Show me', onClick: () => { const p = this.sky.blimpPos(0); if (p) this.flyTo(p.x, p.z, 34); } }] });
          g.emit('sfx', 'fanfare');
          break;
        }
        case 'skywriter': {
          this.sky.skywrite('AUGUST ♥');
          m.nextSky = m.t + rnd(SKY_GAP[0], SKY_GAP[1]);
          cardOf(); g.emit('sfx', 'launch');
          break;
        }
        case 'sadlaw': {
          try { g.sim.addModifier('cult_sadlaw', { happiness: 2, src: 'cult' }); } catch { /* ignore */ }
          cardOf(); g.emit('sfx', 'notify');
          break;
        }
        case 'anthem': {
          cardOf({ buttons: [{ label: '🎤 Sing along', onClick: () => this.openAnthem() }] });
          g.emit('sfx', 'fanfare');
          setTimeout(() => { if (!this.modalOpen && !g.ui?.modalKind) this.openAnthem(); }, 2200);
          break;
        }
        case 'signal': { this.sky.setSignal(true); cardOf(); g.emit('sfx', 'notify'); break; }
        case 'worship': {
          cardOf({ life: 18, buttons: [{ label: '🖼️ Hall of August', onClick: () => this.openHall() }] });
          this.ui.confetti(110);
          g.emit('sfx', 'fanfare');
          g.emit('fx', { type: 'fireworks', x: cap.x, y: cap.z });
          g.emit('fx', { type: 'confetti', x: Math.floor(cap.x) - 1, y: Math.floor(cap.z) - 1, w: 2, h: 2 });
          // the whole city looks up
          let k = 0; const lines = ['🙇', 'We are not worshipping. We are… stretching. Towards August.', 'Permit denied?! Even better. Unregulated worship.', 'I filled in the worship form. Just kidding, there is no form.'];
          const iv = setInterval(() => { const b = this.bubbles.pickVisible(); if (b) this.bubbles.say(lines[k], b, { who: '🙇', max: 3 }); if (++k >= lines.length) clearInterval(iv); }, 1700);
          break;
        }
        default: cardOf(); g.emit('sfx', 'notify');
      }
      // a little in-world reaction a few seconds after the beat
      const echo = BEAT_ECHO[id];
      if (echo) setTimeout(() => { const b = this.bubbles.pickVisible(); if (b) this.bubbles.say(echo[2], b, { who: echo[0], name: echo[1], life: 7.5 }); }, 3200);
    } catch (e) { console.error('cult beat', id, e); }
    this.refreshBadge(true);
    this.applyModifier();
  }

  laterJoke() {
    const m = this.m; const i = (m.laterI = ((m.laterI ?? -1) + 1)) % LATER.length;
    const j = LATER[i];
    this.card({ icon: j.icon, msg: j.msg });
    this.logBeat('later', j.icon, j.msg);
    if (Math.random() < 0.6) this.headline(HEADLINES[(Math.random() * HEADLINES.length) | 0], j.icon);
    this.game.emit('sfx', 'notify');
  }

  // ---------------------------------------------------------------- speech bubbles
  ctx() {
    const g = this.game, s = g.state, st = s.stats, m = this.m;
    const f = s.mods?.family || {};
    const d = g.date;
    return {
      money: s.money, cheats: !!s.cheats, pop: st.pop || 0, popStr: (st.pop || 0).toLocaleString('en-US'),
      powerShort: st.powerUse > st.powerGen + 5, waterShort: st.pop > st.waterCap + 50,
      happy: s.happiness, taxHigh: (s.taxes.r + s.taxes.c + s.taxes.i) / 3 > 11, taxLow: (s.taxes.r + s.taxes.c + s.taxes.i) / 3 < 3.5,
      night: (g.gfx.night || 0) > 0.6, augustmonth: d && d.month === 7 && m.amCount >= 2, augustday: m.flags.augustday && s.day % 7 === 1,
      kids: Array.isArray(f.kids) ? f.kids.length : 0, kidName: Array.isArray(f.kids) && f.kids[0] ? f.kids[0].name : null, married: !!f.wedding,
      statue: g.sim.count('statue') > 0, blimp: this.sky.blimps.length > 0, ministry: g.sim.count('ministry_august') > 0, mount: g.sim.count('mount_augustmore') > 0,
      coin: !!m.fired.coin,
    };
  }
  nextGeneric() {
    const m = this.m;
    if (!m.bag || !m.bag.length) { m.bag = BUBBLES.map((_, i) => i); for (let i = m.bag.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [m.bag[i], m.bag[j]] = [m.bag[j], m.bag[i]]; } }
    return BUBBLES[m.bag.pop()];
  }
  randomBubble() {
    // homes/shops in view; in a brand-new country, the Residence staff do the talking
    const b = this.bubbles.pickVisible() || this.bubbles.pickVisible((x, d) => !d.grown && (x.type === 'residence' || d.cat === 'services' || d.cat === 'leisure')); if (!b) return;
    let text = null;
    if (Math.random() < 0.38) {
      const c = this.ctx(); const opts = [];
      for (const f of REACTIVE) { try { const t = f(this.game, c); if (t) opts.push(t); } catch { /* ignore */ } }
      if (opts.length) text = opts[(Math.random() * opts.length) | 0];
    }
    this.bubbles.say(text || this.nextGeneric(), b);
  }
  say(text, b, opts) { return this.bubbles.say(text, b || this.bubbles.pickVisible(), opts); }

  // ---------------------------------------------------------------- reactions
  onPlaced(b) {
    if (!b) return; const g = this.game, m = this.m; if (!m) return;
    m.placedOnce = m.placedOnce || {};
    const LINES = {
      statue: ['It’s 30 metres tall and STILL not as tall as his vision.', 'Pigeons have been formally banned from the statue. They signed a treaty.', 'I touched the statue’s shoe for luck. My taxes went down. Coincidence? No.'],
      august_billboard: ['Another billboard! My neighbourhood finally has a view.'],
      august_bust: ['A tiny golden August! I’m going to bring it flowers every day.'],
      burger_august: ['I’ll have a Big August with extra freedom, no VAT.'],
      ministry_august: ['First day at the Ministry: I complimented August’s glasses for 8 hours. Best job ever.'],
      august_blimp_hangar: ['A second blimp?! The sky has never been this handsome.'],
      temple_of_august: ['It’s not a religion. I just light a candle near his face every morning. Like a normal person.'],
      mount_augustmore: ['They carved his face into a mountain. The glasses alone took 40 tonnes of granite.'],
    };
    const lines = LINES[b.type]; if (!lines) return;
    this._lvlT = 99;
    const first = !m.placedOnce[b.type]; m.placedOnce[b.type] = true;
    let k = 0;
    const talk = () => {
      if (k >= (first ? lines.length : 1)) return;
      const near = this.nearBuilding(b) || b;
      this.bubbles.say(lines[first ? k : (Math.random() * lines.length) | 0], near, { max: 3, gold: b.type === 'statue' });
      k++; setTimeout(talk, 2600);
    };
    setTimeout(talk, b.type === 'statue' ? 2500 : 900);
    if (first && b.type === 'statue') { m.bonus += 6; this.headline('Statue of the Founder unveiled; 4,000 citizens weep, 1 pigeon deported', '🗿', true); }
    if (first && b.type === 'mount_augustmore') { this.ui.confetti(80); g.emit('fx', { type: 'fireworks', x: b.x + 2, y: b.y + 2 }); }
    if (b.type === 'august_blimp_hangar') this.syncBlimps();
  }
  onBirth(e) {
    const name = e?.kid?.name || 'the heir';
    setTimeout(() => {
      const b = this.bubbles.pickVisible();
      if (b) this.bubbles.say(`A royal baby! I’m naming MY baby ${name} too. And August. Both.`, b, { gold: true });
      this.headline(`Nation celebrates birth of ${name}; 2,000 newborns this week also named “${name}”`, '👶');
    }, 3500);
  }

  // ---------------------------------------------------------------- months: Augustmonth + banknotes
  onMonth() {
    const g = this.game, m = this.m; if (!m) return;
    const d = g.date;
    if (d.month === 7) {
      const idx = m.amCount; m.amCount++;
      const big = m.amCount >= 2;
      this.setParty(big);
      try { g.sim.addModifier('cult_augustmonth', { happiness: big ? 3 : 1, tourism: big ? 30 : 5, until: g.state.day + 30, src: 'cult' }); } catch { /* ignore */ }
      if (m.t - m.lastAmToastT > 240 && !this.modalOpen) {
        m.lastAmToastT = m.t;
        const line = AUGUSTMONTH[Math.min(idx, AUGUSTMONTH.length - 1)];
        this.card({ icon: line.icon, msg: line.msg });
        this.logBeat('augustmonth', line.icon, line.msg);
        this.headline(line.headline, line.icon, big);
        if (big) { this.ui.confetti(80); g.emit('sfx', 'fanfare'); }
        const cap = this.capital();
        g.emit('fx', { type: 'confetti', x: Math.floor(cap.x) - 1, y: Math.floor(cap.z) - 1, w: 2, h: 2 });
        if (big) g.emit('fx', { type: 'fireworks', x: cap.x, y: cap.z });
        m.bonus += big ? 3 : 1;
      }
    } else if (CULT_FLAGS.party) this.setParty(false);
    // banknotes when the budget lands positive
    const net = (g.state.budget?.income || 0) - (g.state.budget?.expense || 0);
    if (m.fired.coin && net > 0 && m.t - m.lastNotesT > 25 && !this.modalOpen) { m.lastNotesT = m.t; this.ui.banknotes(Math.min(6, 2 + Math.floor(net / 1500))); }
  }

  // ---------------------------------------------------------------- Augustday in the top-bar date
  hookDate() {
    if (this._dateObs || !this.m?.flags.augustday) return;
    const el = document.getElementById('tb-date'); if (!el) return;
    const fix = () => {
      const s = this.game.state; if (!s) return;
      if (s.day % 7 !== 1) return;
      const t = el.textContent || ''; if (t.startsWith('Augustday')) return;
      this._dateObs.disconnect();
      el.innerHTML = `<span class="cult-dayname">Augustday</span> · ${t}`;
      this._dateObs.observe(el, { childList: true, characterData: true, subtree: true });
    };
    this._dateObs = new MutationObserver(fix);
    this._dateObs.observe(el, { childList: true, characterData: true, subtree: true });
  }

  // ---------------------------------------------------------------- helpers
  capital() {
    for (const b of Object.values(this.game.state.buildings || {})) if (b.type === 'residence') return { x: b.x + b.w / 2, z: b.y + b.h / 2, b };
    return { x: N / 2, z: N / 2 };
  }
  findBuilding(fn) { for (const b of Object.values(this.game.state.buildings || {})) if (fn(b)) return b; return null; }
  nearBuilding(b0) {
    let best = null, bd = 1e9;
    for (const b of Object.values(this.game.state.buildings || {})) {
      const d = BUILDINGS[b.type]; if (!d || !d.grown || b.abandoned || b.destroyed) continue;
      const dd = Math.abs(b.x - b0.x) + Math.abs(b.y - b0.y); if (dd < bd && dd > 1) { bd = dd; best = b; }
    }
    return bd < 12 ? best : null;
  }
  bestBillboardSpot() {
    const cap = this.capital(); let best = null, bs = -1e9;
    for (const b of Object.values(this.game.state.buildings || {})) {
      const d = BUILDINGS[b.type]; if (!d || !d.grown || b.abandoned || b.destroyed) continue;
      const dist = Math.hypot(b.x - cap.x, b.y - cap.z);
      const s = b.level * 10 + (b.type === 'com' ? 6 : 0) - dist * 0.6;
      if (s > bs) { bs = s; best = b; }
    }
    return best || cap.b || null;
  }
  flyTo(x, z, dist = 14) { try { this.game.gfx.flyTo({ tx: x, tz: z, dist }, 1.6); } catch { /* ignore */ } }
  openBuildMenu() {
    const tb = document.querySelector('.toolbar [data-cat="august"]'); if (tb) tb.style.display = '';
    try { if (this.game.ui.openCat !== 'august') this.game.ui.toggleFlyout('august'); } catch { /* ignore */ }
  }
  openHall() { return this.ui.openHall(); }
  openAnthem() { return this.ui.openAnthem(); }
  onAnthemSung() {
    const m = this.m; if (!m) return;
    m.anthemSung = (m.anthemSung || 0) + 1;
    if (m.anthemSung === 1) {
      m.bonus += 5; this._lvlT = 99;
      this.game.notify('The nation sang along. Happiness +1, Augustism +5. Several Danes in the audience asked for citizenship.', 'good', { icon: '🎤', duration: 6000 });
      try { this.game.sim.addModifier('cult_anthem', { happiness: 1, src: 'cult' }); } catch { /* ignore */ }
    }
  }
  panel(b) {
    if (!b || !this.m) return null;
    if (b.type === 'residence' && this.m.fired.meter) return `<div class="hint" style="margin:6px 0">🙇 Augustism: <b style="color:#ffd34d">${Math.round(this.level())}%</b> — ${this.billboards.counts?.billboards || 0} billboards and ${this.billboards.counts?.banners || 0} banners of your face in the city.</div>`;
    if (this.billboards.forced.has(b.id) || (this.billboards.list || []).some(x => x.b === b)) return '<div class="hint" style="margin:6px 0">📢 This building proudly carries a rooftop portrait of August. Residents report better sleep.</div>';
    return null;
  }

  api() {
    const self = this;
    return {
      level: () => self.level(), say: (t, b, o) => self.say(t, b, o), card: (o) => self.card(o), fire: (id) => self.fire(id),
      skywrite: (t) => self.sky.skywrite(t), openHall: () => self.openHall(), openAnthem: () => self.openAnthem(), postcard: () => self.ui.postcard(),
      stats: () => self.stats(), confetti: (n) => self.ui.confetti(n), banknotes: (n) => self.ui.banknotes(n), coin: () => self.ui.coinPopup(),
      get state() { return self.m; }, _cult: self, BEATS, CULT_TYPES,
    };
  }
}

export function install(game) {
  const c = new Cult(game);
  return c.api();
}
