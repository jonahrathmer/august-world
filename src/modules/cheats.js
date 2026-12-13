// Module: cheats — GOD MODE. August can do whatever he wants.
//
// Activation: Menu switch "👑 Cheat Mode", or type anywhere: freedom · august · imtheboss · ↑↑↓↓←→←→BA (Konami).
// When active: game.state.cheats = true (core: infinite money, instant power/water, fast growth), a gold
// "GOD MODE" badge under the top bar and a 👑 top button (data-id "cheats") that opens the God Panel.
//
// God Panel: infinite money · +₳1,000,000 · unlock everything (state.unlockAll) · INSTANT MEGACITY (cinematic) ·
// place anywhere (ignore ownership) · annex every island · population boom (state.growthBoost) · max bliss ·
// time-of-day slider + freeze · 10× time-lapse · every country loves/hates you (geopolitics) · instant baby (family) ·
// disasters: meteor strike, Taxzilla (kaiju), UFO abduction, tsunami.
//
// Persistent data: game.state.cheats, game.state.unlockAll, game.state.growthBoost and game.state.mods.cheats:
//   { v, god, placeAnywhere, freeze, tod, boom, bliss, lapse, megacities, disasters, codes:{}, rubble:[[id, day]] }
// Public API (game.modules.cheats): activate(src), deactivate(), openPanel(), megacity(), meteor(), kaiju(), ufo(), tsunami()
import './cheats/cheats.css';
import portraitUrl from '../assets/august_portrait.jpg';
import { BUILDINGS } from '../core/catalog.js';
import { N, T, idx, inBounds, CURRENCY } from '../core/constants.js';
import { Megacity } from './cheats/megacity.js';
import { Disasters } from './cheats/disasters.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.round(n || 0).toLocaleString('en-US');
const pick = (a) => a[Math.floor(Math.random() * a.length)];

const CODES = {
  freedom: { icon: '🗽', msg: 'FREEDOM.exe loaded. Taxes: deleted. Bureaucracy: deleted. Denmark: has been notified.' },
  august: { icon: '👑', msg: 'The system recognises its creator. Welcome back, August. Everything is yours. (It already was.)' },
  imtheboss: { icon: '💼', msg: 'Yes you are. Treasury set to ∞. The IMF has asked for your number.' },
  konami: { icon: '🎮', msg: '↑↑↓↓←→←→BA — 30 extra lives, all of them tax-exempt.' },
  menu: { icon: '👑', msg: 'God Mode enabled. The constitution has been amended to read, in full: "August can."' },
};
const KONAMI = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];
const MILLION_QUIPS = [
  'Printed? No. Found it in the couch. The central bank sticky note still says "NO".',
  'A Danish pension fund "accidentally" wired it. Finders keepers.',
  'Babushka\'s secret jar under the floorboards. She insists.',
  'Crypto went up. Only up. Like always, obviously.',
];
const LOVE_QUIPS = [
  'Every embassy is sending fruit baskets. Brussels sent a 300-page fruit-basket regulation, but signed it with a heart.',
  'Washington, Moscow and Copenhagen agree on something for the first time in history: you.',
];
const HATE_QUIPS = [
  'You tweeted "taxation is theft" in 41 languages. Every capital is now furious. Worth it.',
  'Bangkok is fine, actually. Everyone else has recalled their ambassadors to "think about what you did".',
];

function defaults() {
  return { v: 1, god: false, placeAnywhere: false, freeze: false, tod: 0.5, boom: false, bliss: false, lapse: false, megacities: 0, disasters: 0, codes: {}, rubble: [] };
}

class Cheats {
  constructor(game) {
    this.game = game;
    this.keyBuf = '';
    this.konami = [];
    this.panel = null;   // {el} when the God Panel is open
    this.mega = new Megacity(game, this);
    this.dis = new Disasters(game, this);
  }

  // ---------------------------------------------------------------- state
  get s() { return this.game.state; }
  get st() {
    const s = this.game.state; if (!s) return defaults();
    if (!s.mods || typeof s.mods !== 'object') s.mods = {};
    let c = s.mods.cheats;
    if (!c || typeof c !== 'object') c = s.mods.cheats = defaults();
    else {
      const d = defaults(); for (const k in d) if (c[k] === undefined) c[k] = d[k];
      if (!Array.isArray(c.rubble)) c.rubble = [];
      if (!c.codes || typeof c.codes !== 'object') c.codes = {};
    }
    return c;
  }
  get active() { return !!this.st.god; }

  // ---------------------------------------------------------------- install
  install() {
    const g = this.game;
    this.buildBadge();
    this.patchPlaceAnywhere();
    window.addEventListener('keydown', (e) => this.onKey(e), true);
    g.on('menuOpen', (el) => this.menuRow(el));
    g.on('gameStarted', () => this.sync());
    g.on('stateLoaded', () => { this.afterLoad(); this.sync(); });
    g.on('tick', (dt) => this.tick(dt));
    g.on('day', () => this.onDay());
    g.on('speed', () => this.syncBadge());
    g.on('modal', (open) => { if (!open) this.panel = null; this.badge?.classList.toggle('under', !!open); });
    window.addEventListener('resize', () => this.placeBadge());
    // inspector: rebuild disaster rubble (only if no other module already offers it)
    if (!g.geopolitics) {
      g.ui.addPanelSection((b) => {
        if (!b || !b.destroyed) return null;
        return `<div class="ch-ins"><b>🏚️ Rubble</b><p class="hint">Something enormous happened here.</p><button class="btn gold" data-ch-rebuild="${b.id}">🔨 Rebuild (₳${fmt((BUILDINGS[b.type]?.cost || 500) * 0.5)})</button></div>`;
      });
      document.addEventListener('click', (e) => {
        const btn = e.target.closest?.('[data-ch-rebuild]'); if (!btn) return;
        const b = this.s.buildings[+btn.dataset.chRebuild]; if (!b) return;
        if (!g.sim.spend(Math.round((BUILDINGS[b.type]?.cost || 500) * 0.5))) { g.notify('Not enough ₳', 'bad'); return; }
        b.destroyed = false; g.sim.powerDirty = true; g.sim.servicesDirty = true; g.sim.markDirty(b.x, b.y, b.w, b.h);
        g.city.syncExtra(b, true); g.emit('sfx', 'build'); g.emit('fx', { type: 'build', x: b.x, y: b.y, w: b.w, h: b.h });
      });
    }
    this.sync();
  }

  afterLoad() {
    // destroyed buildings keep rubble only
    for (const b of Object.values(this.s.buildings || {})) if (b.destroyed) this.game.city?.removeExtra?.(b.id);
  }

  // re-apply UI + modifiers from state
  sync() {
    const st = this.st, s = this.s;
    if (st.god) this.ensureTopButton();
    if (this.topBtn) this.topBtn.el.style.display = st.god ? '' : 'none';
    if (st.freeze && this.game.gfx) this.game.gfx.setTimeOfDay(st.tod);
    if (!st.god && s.cheats) { st.god = true; this.ensureTopButton(); this.topBtn.el.style.display = ''; } // older saves / other modules
    this.syncBadge();
  }

  // ---------------------------------------------------------------- activation
  activate(src = 'menu') {
    const g = this.game, st = this.st;
    st.codes[src] = (st.codes[src] || 0) + 1;
    if (st.god) {
      if (src !== 'menu') { g.notify(`${CODES[src]?.icon || '👑'} You are already a god. Opening the God Panel…`, 'good'); this.openPanel(); }
      return;
    }
    st.god = true; this.s.cheats = true;
    this.ensureTopButton(); this.topBtn.el.style.display = '';
    this.syncBadge();
    const c = CODES[src] || CODES.menu;
    this.splash(c.msg);
    g.emit('sfx', 'fanfare');
    g.notify(`${c.icon} <b>GOD MODE.</b> ${esc(c.msg)}`, 'good', { duration: 7000 });
    const cap = this.capital();
    for (let i = 0; i < 5; i++) setTimeout(() => g.emit('fx', { type: 'fireworks', x: cap.x + (Math.random() - 0.5) * 8, y: cap.y + (Math.random() - 0.5) * 8 }), 200 + i * 350);
    g.emit('cheats', { active: true });
  }
  deactivate() {
    const g = this.game, st = this.st, s = this.s;
    st.god = false; s.cheats = false; s.unlockAll = false;
    st.placeAnywhere = false; st.freeze = false;
    this.setBoom(false); this.setBliss(false);
    if (st.lapse || g.speed > 4) { st.lapse = false; g.setSpeed(1); }
    if (this.topBtn) this.topBtn.el.style.display = 'none';
    this.syncBadge();
    if (this.panel) g.ui.closeModal();
    g.notify('🙇 God Mode off. You are once again a mere mortal head of state. The treasury looks… smaller.', 'info', { duration: 6000 });
    g.emit('cheats', { active: false });
  }

  // ---------------------------------------------------------------- secret codes
  onKey(e) {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = (e.key || '').toLowerCase();
    if (!k) return;
    // Konami
    this.konami.push(k); if (this.konami.length > KONAMI.length) this.konami.shift();
    if (this.konami.length === KONAMI.length && this.konami.every((x, i) => x === KONAMI[i])) {
      this.konami = [];
      setTimeout(() => { try { this.game.tools?.setTool('select'); } catch {} }, 0); // 'b' selected the bulldozer
      this.activate('konami'); return;
    }
    if (k.length !== 1 || k < 'a' || k > 'z') { if (k !== 'shift') this.keyBuf = ''; return; }
    this.keyBuf = (this.keyBuf + k).slice(-12);
    for (const code of ['imtheboss', 'freedom', 'august']) {
      if (this.keyBuf.endsWith(code)) {
        this.keyBuf = '';
        setTimeout(() => { try { this.game.tools?.setTool('select'); } catch {} }, 0); // typed letters hit tool hotkeys (b = bulldozer)
        this.activate(code); return;
      }
    }
  }

  // ---------------------------------------------------------------- UI: badge, top button, menu
  buildBadge() {
    const b = document.createElement('div');
    b.className = 'ch-badge hidden';
    b.title = 'GOD MODE — click to open the God Panel';
    b.innerHTML = '<span class="cr">👑</span><span>GOD MODE</span><small></small>';
    b.onclick = () => { this.game.emit('sfx', 'click'); this.openPanel(); };
    document.body.appendChild(b);
    this.badge = b;
    this.placeBadge();
  }
  placeBadge() {
    const tb = document.querySelector('.topbar');
    if (!tb || !this.badge) return;
    const r = tb.getBoundingClientRect();
    if (r.height > 0) this.badge.style.top = Math.round(r.bottom - 11) + 'px';
  }
  syncBadge() {
    if (!this.badge) return;
    const st = this.st, g = this.game;
    this.badge.classList.toggle('hidden', !st.god);
    const tags = [];
    if (this.s.cheats) tags.push('∞ ₳');
    if (g.speed >= 10 && !g.paused) tags.push('⏩ 10×');
    if (st.freeze) tags.push('⏸ sun');
    if (st.placeAnywhere) tags.push('📍 anywhere');
    this.badge.querySelector('small').textContent = tags.join(' · ');
    this.placeBadge();
  }
  ensureTopButton() {
    if (this.topBtn || !this.game.ui) return;
    this.topBtn = this.game.ui.addTopButton({ id: 'cheats', icon: '👑', label: 'God Panel — August can do whatever he wants', onClick: () => this.openPanel() });
    this.topBtn.el.id = 'cheats';
    this.topBtn.el.style.display = 'none';
  }
  menuRow(container) {
    if (!container) return;
    const row = document.createElement('button');
    row.className = 'ch-menu-row';
    const render = () => {
      const on = this.active;
      row.classList.toggle('on', on);
      row.innerHTML = `<span style="font-size:18px">👑</span><span class="lbl">Cheat Mode<small>${on ? 'God Mode is ON. You can do anything.' : 'Infinite ₳, unlock everything, megacities, disasters…'}</small></span><span class="ch-sw ${on ? 'on' : ''}"></span>`;
    };
    render();
    row.onclick = (e) => {
      e.stopPropagation();
      this.game.emit('sfx', 'click');
      if (this.active) this.deactivate(); else { this.activate('menu'); }
      render(); openBtn.style.display = this.active ? '' : 'none';
    };
    const openBtn = document.createElement('button');
    openBtn.className = 'btn gold ch-menu-open';
    openBtn.textContent = '👑 Open the God Panel';
    openBtn.style.display = this.active ? '' : 'none';
    openBtn.onclick = (e) => { e.stopPropagation(); this.openPanel(); };
    container.appendChild(row); container.appendChild(openBtn);
  }

  splash(msg) {
    const d = document.createElement('div');
    d.className = 'ch-splash';
    d.innerHTML = `<div class="cr">👑</div><h1>GOD MODE</h1><p>${esc(msg)}</p>`;
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 2700);
  }

  // ---------------------------------------------------------------- God Panel
  openPanel() {
    const g = this.game;
    if (!this.active) { this.activate('menu'); }
    const el = document.createElement('div');
    el.className = 'ch-panel';
    g.ui.openModal({ title: '👑 The God Panel <small style="font:600 12px Inter;color:rgba(255,255,255,0.5);margin-left:6px">Article 1: August can.</small>', el, width: 720, kind: 'cheats', onClose: () => { this.panel = null; } });
    this.panel = { el };
    this.renderPanel();
    el.addEventListener('click', (e) => this.onPanelClick(e));
    el.addEventListener('input', (e) => this.onPanelInput(e));
  }

  renderPanel() {
    if (!this.panel) return;
    const g = this.game, s = this.s, st = this.st;
    const gp = s.mods && s.mods.geopolitics;
    const fam = g.modules.family;
    const tog = (id, on, ic, t, sub) => `<button class="ch-card ${on ? 'on' : ''}" data-c="${id}"><span class="ic">${ic}</span><span class="tx"><b>${t}</b><small>${sub}</small></span><span class="ch-sw"></span></button>`;
    const btn = (id, ic, t, sub, extra = '', dis = false) => `<button class="ch-card ${extra}" data-c="${id}" ${dis ? 'disabled' : ''}><span class="ic">${ic}</span><span class="tx"><b>${t}</b><small>${sub}</small></span></button>`;
    const tod = g.gfx ? g.gfx.timeOfDay : 0.5;
    const unowned = (g.world?.regions || []).filter(r => !r.owned).length;
    const lapse = g.speed >= 10 && !g.paused;
    this.panel.el.innerHTML = `
      <div class="ch-hero">
        <div class="pp"><img src="${portraitUrl}" alt="August"/><i>👑</i></div>
        <div><b>Your wish is law. Literally — you wrote the law.</b>
        <p>No parliament, no forms, no Danish municipal reminders. Just a panel of very large buttons. Use responsibly. Or don't — you're the boss.</p></div>
      </div>
      <button class="ch-mega" data-c="mega" ${this.mega.running ? 'disabled' : ''}>
        <span class="ic">🏙️</span>
        <span><b>${this.mega.running ? 'Building Augustopolis…' : 'INSTANT MEGACITY'}</b><small>Avenues, skyscrapers, reactors, beaches, landmarks — a whole metropolis in seconds. Camera included.</small></span>
      </button>

      <div class="ch-sec">Treasury & Law</div>
      <div class="ch-grid">
        ${tog('money', s.cheats, '♾️', 'Infinite money', 'Spending is free. The ₳ counter shows ∞.')}
        ${btn('million', '💰', `+${CURRENCY}1,000,000`, s.cheats ? 'Banked for when you go mortal again.' : `Treasury: ${CURRENCY}${fmt(s.money)}`)}
        ${tog('unlock', !!s.unlockAll, '🔓', 'Unlock everything', 'Every building, no population needed.')}
        ${tog('anywhere', st.placeAnywhere, '📍', 'Place anywhere', 'Build, zone & pave on any island. Borders are a social construct.')}
        ${btn('annex', '🏝️', 'Annex every island', unowned ? `${unowned} island${unowned > 1 ? 's' : ''} about to discover their new president.` : 'All islands already yours.', '', !unowned)}
        ${tog('bliss', st.bliss, '😍', 'Max happiness & freedom', 'Approval: yes. All of it.')}
      </div>

      <div class="ch-sec">People</div>
      <div class="ch-grid">
        ${tog('boom', st.boom, '🍼', 'Population boom', '6× growth & sky-high demand. Everyone wants in.')}
        ${btn('baby', '👶', 'Royal baby, now', fam ? 'Skip the nine months. Angelina approves (mostly).' : 'Family module not found.', '', !fam)}
        ${btn('love', '💞', 'Every country loves you', gp ? 'Relations +100 everywhere. Wars forgiven.' : 'Geopolitics module not found.', '', !gp)}
        ${btn('hate', '😤', 'Every country hates you', gp ? 'Relations −100. Ambassadors recalled. Fun!' : 'Geopolitics module not found.', 'danger', !gp)}
      </div>

      <div class="ch-sec">Time</div>
      <div class="ch-time">
        <span class="ic">${todIcon(tod)}</span>
        <input type="range" min="0" max="1000" value="${Math.round(tod * 1000)}" data-c="tod"/>
        <em data-tod>${todLabel(tod)}</em>
      </div>
      <div class="ch-grid">
        ${tog('freeze', st.freeze, '⏸️', 'Freeze the sun', 'Golden hour forever. Physics may file a complaint.')}
        ${tog('lapse', lapse, '⏩', '10× time-lapse', 'Years fly by. Watch the city grow like a timelapse.')}
      </div>

      <div class="ch-sec">Acts of August</div>
      <div class="ch-grid">
        ${btn('meteor', '☄️', 'Meteor strike', 'A flaming rock from the sky. Insurance not included.', 'danger')}
        ${btn('kaiju', '🦖', 'Release Taxzilla', 'A giant lizard that demands 52% of everything.', 'danger')}
        ${btn('ufo', '🛸', 'UFO abduction', 'Aliens take one building. They pay no import duty.', 'danger')}
        ${btn('tsunami', '🌊', 'Tsunami', 'A big wave. The beach clubs will be… rinsed.', 'danger')}
      </div>

      <div class="ch-foot">
        <span class="ch-codes">Secret codes: <code>freedom</code> <code>august</code> <code>imtheboss</code> <code>↑↑↓↓←→←→BA</code></span>
        <button data-c="off">Become mortal</button>
      </div>`;
  }

  onPanelClick(e) {
    const b = e.target.closest('[data-c]'); if (!b || b.disabled || b.tagName === 'INPUT') return;
    const g = this.game, s = this.s, st = this.st, c = b.dataset.c;
    g.emit('sfx', 'click');
    switch (c) {
      case 'mega': g.ui.closeModal(); this.megacity(); return;
      case 'money':
        s.cheats = !s.cheats;
        g.notify(s.cheats ? '♾️ Infinite money. The central bank sticky note now reads "OK FINE".' : '🪙 Back to real money. Count it lovingly.', 'good');
        break;
      case 'million':
        s.money += 1e6; g.emit('sfx', 'cash');
        g.notify(`💰 +${CURRENCY}1,000,000. ${pick(MILLION_QUIPS)}`, 'good', { duration: 6000 });
        g.emit('fx', { type: 'confetti', ...this.capital() });
        break;
      case 'unlock':
        s.unlockAll = !s.unlockAll;
        g.notify(s.unlockAll ? '🔓 Everything unlocked. Reactors, palaces and the space program — no waiting list (we don\'t do those).' : '🔒 Unlocks follow population again.', 'good');
        if (g.ui.openCat) { const cat = g.ui.openCat; g.ui.openCat = null; try { g.ui.toggleFlyout(cat); } catch {} }
        break;
      case 'anywhere':
        st.placeAnywhere = !st.placeAnywhere;
        g.notify(st.placeAnywhere ? '📍 Place anywhere: borders are now merely suggestions. Build on any island.' : '📍 Borders respected again. How very Westphalian.', 'good');
        try { g.tools.refreshPreview(); } catch {}
        break;
      case 'annex': this.annexAll(); break;
      case 'bliss': this.setBliss(!st.bliss, true); break;
      case 'boom': this.setBoom(!st.boom, true); break;
      case 'baby': g.ui.closeModal(); this.baby(); return;
      case 'love': this.relations(100); break;
      case 'hate': this.relations(-100); break;
      case 'freeze':
        st.freeze = !st.freeze; st.tod = g.gfx.timeOfDay;
        g.notify(st.freeze ? `⏸️ The sun has been ordered to stay at ${todLabel(st.tod)}. It complied.` : '▶️ The sun may move again.', 'info');
        break;
      case 'lapse':
        if (g.speed >= 10 && !g.paused) { st.lapse = false; g.setSpeed(1); g.notify('▶️ Back to island time.', 'info'); }
        else { st.lapse = true; g.setSpeed(10); g.notify('⏩ 10× time-lapse. Blink and it\'s 2035.', 'good'); }
        break;
      case 'meteor': g.ui.closeModal(); this.meteor(); return;
      case 'kaiju': g.ui.closeModal(); this.kaiju(); return;
      case 'ufo': g.ui.closeModal(); this.ufo(); return;
      case 'tsunami': g.ui.closeModal(); this.tsunami(); return;
      case 'off': this.deactivate(); return;
    }
    this.syncBadge();
    this.renderPanel();
  }

  onPanelInput(e) {
    const t = e.target; if (!t || t.dataset.c !== 'tod') return;
    const v = (+t.value) / 1000;
    this.game.gfx.setTimeOfDay(v);
    if (this.st.freeze) this.st.tod = v;
    const em = this.panel?.el.querySelector('[data-tod]'); if (em) em.textContent = todLabel(v);
    const ic = this.panel?.el.querySelector('.ch-time .ic'); if (ic) ic.textContent = todIcon(v);
  }

  // ---------------------------------------------------------------- actions
  setBoom(on, say = false) {
    const g = this.game, s = this.s, st = this.st;
    st.boom = !!on;
    if (on) { s.growthBoost = 6; g.sim.addModifier('cheat_boom', { rDemand: 45, cDemand: 30, iDemand: 30, until: null }); }
    else { if (s.growthBoost) delete s.growthBoost; g.sim?.removeModifier('cheat_boom'); }
    if (say) g.notify(on ? '🍼 Population boom! Digital nomads, Danish tax refugees and Russian programmers are queueing at the border.' : '🍼 Growth back to natural speed.', 'good');
  }
  setBliss(on, say = false) {
    const g = this.game, s = this.s, st = this.st;
    st.bliss = !!on;
    if (on) {
      g.sim.addModifier('cheat_bliss', { happiness: 60, freedom: 60, until: null });
      s.happiness = 100; s.freedom = 100; s.approval = 100;
    } else g.sim?.removeModifier('cheat_bliss');
    if (say) g.notify(on ? '😍 Happiness 100. Freedom 100. Citizens report "suspiciously good vibes".' : '🙂 Happiness back to being earned.', 'good');
  }
  annexAll() {
    const g = this.game, w = g.world;
    let n = 0;
    for (const r of w.regions) if (!r.owned) { r.owned = true; n++; }
    if (!n) return;
    w.recomputeOwned();
    try { g.terrain.build(); g.terrain.buildTrees(); g.terrain.refreshOverlay(); } catch (e) { console.error(e); }
    g.emit('tilesChanged', { x: 0, y: 0, w: N, h: N });
    g.emit('sfx', 'fanfare');
    g.notify(`🏝️ ${n} island${n > 1 ? 's' : ''} annexed by vibes alone. Their new constitution fits on a coconut.`, 'good', { duration: 6500 });
    for (const r of w.regions) if (r.owned && !r.main) g.emit('fx', { type: 'fireworks', x: r.cx, y: r.cy });
    g.emit('regionsChanged', {});
  }
  relations(v) {
    const g = this.game, s = this.s;
    const gp = s.mods && s.mods.geopolitics; if (!gp || !gp.rel) return;
    for (const id of Object.keys(gp.rel)) gp.rel[id] = v;
    if (v > 0 && gp.war) {
      for (const id of Object.keys(gp.war)) delete gp.war[id];
      if (gp.inv && gp.inv.phase !== 'battle') gp.inv = null;
    }
    const api = g.geopolitics || g.modules.geopolitics;
    try { if (api?.ui) { api.ui.relDirty = true; api.ui.refreshPills?.(); } } catch {}
    g.emit('sfx', v > 0 ? 'diplomacy' : 'war');
    g.notify(v > 0 ? `💞 ${pick(LOVE_QUIPS)}` : `😤 ${pick(HATE_QUIPS)}`, v > 0 ? 'good' : 'bad', { duration: 7000 });
  }
  baby() {
    const g = this.game, fam = g.modules.family;
    if (!fam) { g.notify('No family module. The stork is on strike.', 'bad'); return; }
    try {
      if (typeof fam.triggerBaby === 'function') { fam.triggerBaby(); return; }
      const f = fam.state ? fam.state() : null;
      if (!f || typeof fam.trigger !== 'function') { g.notify('The stork could not find the address.', 'bad'); return; }
      const day = this.s.day;
      if (!f.arrived) f.arrived = { day };
      if (!f.wedding) f.wedding = { day, style: 'thai' };
      f.pregnancy = { start: day - 270, due: day, notes: 99, sex: Math.random() < 0.5 ? 'f' : 'm', seed: (Math.random() * 1e9) | 0 };
      if (fam.api) fam.api.active = null;
      fam.trigger('birth');
      g.notify('👶 Nine months? In THIS economy? The stork took the express lane.', 'good');
    } catch (e) { console.error(e); g.notify('The stork tripped. Try again later.', 'bad'); }
  }
  megacity() { if (!this.mega.running) { this.st.megacities++; this.mega.start(); } }
  meteor() { this.st.disasters++; this.dis.meteor(); }
  kaiju() { this.st.disasters++; this.dis.kaiju(); }
  ufo() { this.st.disasters++; this.dis.ufo(); }
  tsunami() { this.st.disasters++; this.dis.tsunami(); }

  // ---------------------------------------------------------------- disaster helpers (shared)
  capital() {
    for (const b of Object.values(this.s.buildings || {})) if (BUILDINGS[b.type]?.capital) return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    return { x: N / 2, y: N / 2 };
  }
  // smash a building: rubble (b.destroyed). Grown buildings are cleared after ~3 weeks so the zone regrows.
  destroy(b, opts = {}) {
    const g = this.game;
    if (!b || b.destroyed) return false;
    const def = BUILDINGS[b.type]; if (!def || def.capital) return false;
    if (opts.remove) { g.sim._remove(b); return true; }
    b.destroyed = true; b.abandoned = false;
    g.city?.removeExtra?.(b.id);
    g.sim.powerDirty = true; g.sim.servicesDirty = true;
    g.sim.markDirty(b.x, b.y, b.w, b.h);
    if (def.grown) this.st.rubble.push([b.id, this.s.day + 18 + Math.floor(Math.random() * 10)]);
    g.emit('destroyed', { building: b });
    return true;
  }
  clearRoad(x, y) {
    const w = this.game.world; if (!inBounds(x, y)) return false;
    const i = idx(x, y); if (!w.road[i]) return false;
    w.road[i] = 0; this.game.sim.markDirty(x - 1, y - 1, 3, 3); w.version++;
    return true;
  }
  roadsChanged() {
    const g = this.game;
    g.world.computeRoadDist(); g.sim.powerDirty = true; g.sim.servicesDirty = true;
    g.emit('roadsChanged', {});
  }
  shake(a) { this.dis.shake(a); }

  // ---------------------------------------------------------------- per-frame / per-day
  tick(dt) {
    const g = this.game, st = this.st;
    if (!st.god) return;
    if (st.freeze && g.gfx) g.gfx.setTimeOfDay(st.tod);
    else if (g.speed >= 10 && !g.paused && g.gfx) g.gfx.setTimeOfDay(g.gfx.timeOfDay + dt * (g.speed - 3) / 240); // core caps visual day speed at 3×
    if (st.bliss) { const s = this.s; s.happiness = Math.max(s.happiness, 99); s.freedom = Math.max(s.freedom, 99); }
  }
  onDay() {
    const st = this.st, s = this.s;
    if (!st.rubble.length) return;
    const keep = [];
    for (const [id, day] of st.rubble) {
      const b = s.buildings[id];
      if (!b || !b.destroyed) continue;
      if (s.day >= day) { try { this.game.sim._remove(b); } catch (e) { console.error(e); } }
      else keep.push([id, day]);
    }
    st.rubble = keep;
  }

  // ---------------------------------------------------------------- place anywhere (monkey-patch, guarded)
  // Buildings: World#canPlace gets ignoreOwnership. Roads / zones / bulldoze: the target tiles are made
  // temporarily "owned" for the duration of the core call, then restored.
  patchPlaceAnywhere() {
    const g = this.game, self = this;
    const on = () => { const c = g.state?.mods?.cheats; return !!(c && c.god && c.placeAnywhere); };
    const WP = g.world && Object.getPrototypeOf(g.world);
    if (WP && !WP.__chPatched) {
      const orig = WP.canPlace;
      WP.canPlace = function (x, y, w, h, opts = {}) { return orig.call(this, x, y, w, h, on() ? { ...opts, ignoreOwnership: true } : opts); };
      WP.__chPatched = true;
    }
    // other modules (districts) wrap the instance method, which hides the prototype patch: wrap that too
    if (g.world && Object.prototype.hasOwnProperty.call(g.world, 'canPlace') && !g.world.canPlace.__ch) {
      const prev = g.world.canPlace;
      const wrapped = function (x, y, w, h, opts = {}) { return prev.call(this, x, y, w, h, on() ? { ...opts, ignoreOwnership: true } : opts); };
      wrapped.__ch = true; wrapped.__districts = prev.__districts; g.world.canPlace = wrapped;
    }
    const SP = g.sim && Object.getPrototypeOf(g.sim);
    if (SP && !SP.__chPatched) {
      SP.__chPatched = true;
      const withOwned = (sim, tiles, fn) => {
        const w = sim.w, changed = [];
        for (const [x, y] of tiles) {
          if (!inBounds(x, y)) continue; const i = idx(x, y);
          if (w.owned[i] !== 1 && (w.terrain[i] !== T.WATER || !w.owned[i])) { changed.push([i, w.owned[i]]); w.owned[i] = 1; }
        }
        try { return fn(); } finally { for (const [i, v] of changed) w.owned[i] = v; }
      };
      const rect = (x0, y0, x1, y1) => { const out = []; const [ax, bx] = [Math.min(x0, x1), Math.max(x0, x1)], [ay, by] = [Math.min(y0, y1), Math.max(y0, y1)]; for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) out.push([x, y]); return out; };
      const oRoad = SP.buildRoad, oZone = SP.zoneRect, oDoze = SP.bulldozeRect;
      SP.buildRoad = function (path) { return on() ? withOwned(this, path || [], () => oRoad.call(this, path)) : oRoad.call(this, path); };
      SP.zoneRect = function (x0, y0, x1, y1, z) {
        if (!on()) return oZone.call(this, x0, y0, x1, y1, z);
        // zones never go on water
        const tiles = rect(x0, y0, x1, y1).filter(([x, y]) => inBounds(x, y) && this.w.terrain[idx(x, y)] !== T.WATER);
        return withOwned(this, tiles, () => oZone.call(this, x0, y0, x1, y1, z));
      };
      SP.bulldozeRect = function (x0, y0, x1, y1) { return on() ? withOwned(this, rect(x0, y0, x1, y1), () => oDoze.call(this, x0, y0, x1, y1)) : oDoze.call(this, x0, y0, x1, y1); };
    }
    void self;
  }
}

function todLabel(t) {
  const m = Math.round(((t % 1) + 1) % 1 * 24 * 60) % (24 * 60);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
function todIcon(t) {
  const h = (((t % 1) + 1) % 1) * 24;
  return h < 5 || h >= 20 ? '🌙' : h < 7.5 ? '🌅' : h < 17.5 ? '☀️' : '🌇';
}

export function install(game) {
  const c = new Cheats(game);
  c.install();
  game.cheats = c;
  return {
    api: c,
    activate: (src) => c.activate(src || 'menu'),
    deactivate: () => c.deactivate(),
    openPanel: () => c.openPanel(),
    megacity: () => c.megacity(),
    meteor: () => c.meteor(),
    kaiju: () => c.kaiju(),
    ufo: () => c.ufo(),
    tsunami: () => c.tsunami(),
    isActive: () => c.active,
  };
}
