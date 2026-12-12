// Main HUD: top bar, build toolbar, info panel, notifications, overlays, budget, menu.
// Modules can extend via game.ui API:
//   ui.addTopButton({id, icon, label, onClick})      -> button in the top-right cluster
//   ui.openModal({title, html|el, width, onClose})    -> centered modal; returns {el, close}
//   ui.closeModal()
//   ui.addPanelSection(fn(building) -> html|null)     -> extra info in building inspector
import { BUILDINGS, CATEGORIES, BUILDING_LIST, ZONE_STATS } from '../core/catalog.js';
import { CURRENCY, ZONE_NAMES } from '../core/constants.js';
import { MILESTONES } from '../core/sim.js';
import portraitUrl from '../assets/august_portrait.jpg';
import { Minimap } from './minimap.js';
import './hud.css';

const fmt = (n) => Math.round(n).toLocaleString('en-US');
const fmtMoney = (n) => (n < 0 ? '-' : '') + CURRENCY + Math.abs(Math.round(n)).toLocaleString('en-US');

export class HUD {
  constructor(game) {
    this.game = game;
    this.root = document.getElementById('ui');
    this.panelSections = [];
    this.topButtons = [];
    this.openCat = null;
    this.build();
    game.on('notify', (n) => this.toast(n));
    game.on('selected', (s) => this.showInspector(s));
    game.on('tool', (t) => this.syncTool(t));
    game.on('milestone', (m) => this.milestone(m));
    game.on('speed', () => this.syncSpeed());
    game.on('escape', () => { this.closeFlyout(); this.closeModal(); this.hideInspector(); });
    this.lastUpd = 0;
    game.on('tick', (dt) => { this.lastUpd += dt; if (this.lastUpd > 0.25) { this.lastUpd = 0; this.update(); } });
  }

  el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; }

  build() {
    const g = this.game, s = g.state;
    this.root.innerHTML = '';
    // ---------- top bar ----------
    this.top = this.el(`
      <div class="topbar glass">
        <div class="tb-nation" id="tb-nation" title="Your nation">
          <div class="flag" id="tb-flag"></div>
          <div>
            <div class="nation-name" id="tb-name"></div>
            <div class="nation-date" id="tb-date"></div>
          </div>
        </div>
        <div class="tb-leader" id="tb-leader" title="Head of State">
          <img src="${portraitUrl}" class="leader-pic" alt="August"/>
          <div>
            <div class="leader-title" id="tb-title">Founder</div>
            <div class="leader-approval"><span>Approval</span><div class="bar"><i id="tb-appr"></i></div></div>
          </div>
        </div>
        <div class="tb-stat money" id="tb-money-wrap" title="Treasury (August Coin)"><span class="ico">🪙</span><div><b id="tb-money"></b><small id="tb-net"></small></div></div>
        <div class="tb-stat" title="Citizens"><span class="ico">👥</span><div><b id="tb-pop"></b><small>citizens</small></div></div>
        <div class="tb-stat" title="Happiness"><span class="ico" id="tb-happy-ico">😊</span><div><b id="tb-happy"></b><small>happiness</small></div></div>
        <div class="tb-stat freedom" title="Freedom Index — low taxes and liberty attract talent from abroad"><span class="ico">🗽</span><div><b id="tb-free"></b><small>freedom</small></div></div>
        <div class="tb-rci" title="Demand: Residential / Commercial / Industrial">
          <div class="rci"><i class="r" id="rci-r"></i><span>R</span></div>
          <div class="rci"><i class="c" id="rci-c"></i><span>C</span></div>
          <div class="rci"><i class="i" id="rci-i"></i><span>I</span></div>
        </div>
        <div class="tb-speed" id="tb-speed">
          <button data-s="0" title="Pause (Space)">⏸</button>
          <button data-s="1" title="Normal (1)">▶</button>
          <button data-s="2" title="Fast (2)">⏩</button>
          <button data-s="4" title="Ultra (3)">⚡</button>
        </div>
        <div class="tb-buttons" id="tb-buttons"></div>
      </div>`);
    this.root.appendChild(this.top);
    this.top.querySelector('#tb-speed').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { g.setSpeed(+b.dataset.s); g.emit('sfx', 'click'); } });
    this.top.querySelector('#tb-money-wrap').addEventListener('click', () => this.openBudget());
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.code === 'Space') { e.preventDefault(); g.setSpeed(g.paused ? (this.prevSpeed || 1) : 0); if (!g.paused) {} else this.prevSpeed = g.speed || 1; }
      if (e.key === '1') g.setSpeed(1); if (e.key === '2') g.setSpeed(2); if (e.key === '3') g.setSpeed(4);
    });

    // ---------- toolbar ----------
    this.toolbar = this.el(`<div class="toolbar glass" id="toolbar"></div>`);
    const tools = [
      { id: 'select', icon: '👆', name: 'Inspect', key: 'Esc' },
      { id: 'road', icon: '🛣️', name: 'Road', key: 'X' },
      { id: 'zone_r', icon: '🏠', name: 'Residential', cls: 'z-r' },
      { id: 'zone_c', icon: '🏬', name: 'Commercial', cls: 'z-c' },
      { id: 'zone_i', icon: '🏭', name: 'Industrial', cls: 'z-i' },
      { id: 'dezone', icon: '🧽', name: 'De-zone' },
      { id: 'bulldoze', icon: '🚜', name: 'Bulldoze', key: 'B' },
    ];
    for (const t of tools) {
      const b = this.el(`<button class="tool ${t.cls || ''}" data-tool="${t.id}" title="${t.name}${t.key ? ' (' + t.key + ')' : ''}"><span>${t.icon}</span><label>${t.name}</label></button>`);
      b.onclick = () => { this.closeFlyout(); g.tools.setTool(t.id); g.emit('sfx', 'click'); };
      this.toolbar.appendChild(b);
    }
    this.toolbar.appendChild(this.el('<div class="sep"></div>'));
    for (const c of CATEGORIES.filter(c => c.id !== 'roads' && c.id !== 'zones')) {
      const b = this.el(`<button class="tool cat" data-cat="${c.id}" title="${c.name}"><span>${c.icon}</span><label>${c.name}</label></button>`);
      b.onclick = () => { g.emit('sfx', 'click'); this.toggleFlyout(c.id); };
      this.toolbar.appendChild(b);
    }
    this.root.appendChild(this.toolbar);
    this.flyout = this.el(`<div class="flyout glass hidden"></div>`);
    this.root.appendChild(this.flyout);

    // ---------- overlays ----------
    this.overlays = this.el(`<div class="overlays glass">
      ${[['zones', '🗺️', 'Zones'], ['power', '⚡', 'Power'], ['water', '💧', 'Water'], ['landValue', '💎', 'Land value'], ['pollution', '☁️', 'Pollution'], ['safety', '🛡️', 'Safety'], ['health', '🩺', 'Health'], ['education', '🎓', 'Education'], ['fun', '🎉', 'Leisure']]
        .map(([id, ic, nm]) => `<button data-ov="${id}" title="${nm}" class="${id === 'zones' ? 'on' : ''}">${ic}</button>`).join('')}
    </div>`);
    this.overlays.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      this.overlays.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      g.terrain.setOverlay(b.dataset.ov); g.emit('sfx', 'click');
    };
    this.root.appendChild(this.overlays);

    // ---------- inspector ----------
    this.inspector = this.el(`<div class="inspector glass hidden"></div>`);
    this.root.appendChild(this.inspector);
    // ---------- toasts ----------
    this.toasts = this.el(`<div class="toasts"></div>`);
    this.root.appendChild(this.toasts);
    // ---------- modal ----------
    this.modalWrap = this.el(`<div class="modal-wrap hidden"><div class="modal glass"><div class="modal-head"><h2></h2><button class="x">✕</button></div><div class="modal-body"></div></div></div>`);
    this.modalWrap.querySelector('.x').onclick = () => this.closeModal();
    this.modalWrap.addEventListener('pointerdown', (e) => { if (e.target === this.modalWrap) this.closeModal(); });
    this.root.appendChild(this.modalWrap);

    this.minimap = new Minimap(this.game, this.root);
    // core top buttons
    this.addTopButton({ id: 'budget', icon: '📊', label: 'Budget & Taxes', onClick: () => this.openBudget() });
    this.addTopButton({ id: 'menu', icon: '⚙️', label: 'Menu', onClick: () => this.openMenu() });
    this.syncSpeed(); this.update();
  }

  addTopButton({ id, icon, label, onClick, badge }) {
    const wrap = this.top.querySelector('#tb-buttons');
    const b = this.el(`<button class="topbtn" data-id="${id}" title="${label}"><span>${icon}</span><em class="badge hidden"></em></button>`);
    b.onclick = () => { this.game.emit('sfx', 'click'); onClick(); };
    // keep menu last
    const menu = wrap.querySelector('[data-id="menu"]');
    if (menu && id !== 'menu') wrap.insertBefore(b, menu); else wrap.appendChild(b);
    return { el: b, setBadge: (t) => { const e = b.querySelector('.badge'); e.textContent = t || ''; e.classList.toggle('hidden', !t); } };
  }
  addPanelSection(fn) { this.panelSections.push(fn); }
  // Extra (non-building) cards in a toolbar category flyout, e.g. district paint tools:
  //   ui.addFlyoutItem(cat, {id, name, icon, desc, cost:'text', size:'text', tool:'mod:x:y', locked?:()=>string|null, onClick?})
  addFlyoutItem(cat, item) { (this.flyItems || (this.flyItems = [])).push({ cat, ...item }); if (this.openCat === cat) { this.openCat = null; this.toggleFlyout(cat); } }

  toggleFlyout(cat) {
    if (this.openCat === cat) return this.closeFlyout();
    this.openCat = cat;
    const g = this.game;
    const items = BUILDING_LIST.filter(b => b.cat === cat);
    this.flyout.innerHTML = `<div class="fly-title">${CATEGORIES.find(c => c.id === cat).icon} ${CATEGORIES.find(c => c.id === cat).name}</div><div class="fly-items"></div>`;
    const list = this.flyout.querySelector('.fly-items');
    for (const it of (this.flyItems || []).filter(x => x.cat === cat)) {
      const lock = it.locked ? it.locked() : null;
      const card = this.el(`<button class="bcard ${lock ? 'locked' : ''}" title="${it.desc || ''}">
        <div class="bicon">${it.icon || '✨'}</div>
        <div class="bname">${it.name}</div>
        <div class="bcost">${lock ? '🔒 ' + lock : (it.cost || '')}</div>
        <div class="bsize">${it.size || ''}</div>
      </button>`);
      card.onclick = () => {
        if (lock) { g.notify(`🔒 ${it.name}: ${lock}`, 'bad'); g.emit('sfx', 'error'); return; }
        g.emit('sfx', 'click');
        if (it.onClick) it.onClick(); else if (it.tool) g.tools.setTool(it.tool);
        this.flyout.querySelectorAll('.bcard').forEach(x => x.classList.toggle('sel', x === card));
      };
      card.onmouseenter = () => this.showTip(card, { name: it.name, icon: it.icon, desc: it.desc, fx: {} });
      card.onmouseleave = () => this.hideTip();
      list.appendChild(card);
    }
    for (const d of items) {
      const unlocked = g.sim.isUnlocked(d);
      const built = d.unique && g.sim.count(d.id) > 0;
      const card = this.el(`<button class="bcard ${unlocked ? '' : 'locked'} ${built ? 'built' : ''}" title="${d.desc || ''}">
        <div class="bicon">${d.icon || '🏢'}</div>
        <div class="bname">${d.name}</div>
        <div class="bcost">${built ? '✓ Built' : unlocked ? fmtMoney(d.cost) : '🔒 ' + fmt(d.unlockPop) + ' pop'}</div>
        <div class="bsize">${d.size[0]}×${d.size[1]}${d.upkeep ? ' · ' + fmtMoney(d.upkeep) + '/mo' : ''}</div>
      </button>`);
      card.onclick = () => {
        if (!unlocked) { g.notify(`🔒 ${d.name} unlocks at ${fmt(d.unlockPop)} citizens`, 'bad'); g.emit('sfx', 'error'); return; }
        if (built) { g.notify(`${d.name} is unique and already built`, 'info'); return; }
        g.tools.setTool('build:' + d.id); g.emit('sfx', 'click');
        this.flyout.querySelectorAll('.bcard').forEach(x => x.classList.toggle('sel', x === card));
      };
      card.onmouseenter = () => this.showTip(card, d);
      card.onmouseleave = () => this.hideTip();
      list.appendChild(card);
    }
    this.flyout.classList.remove('hidden');
    const btn = this.toolbar.querySelector(`[data-cat="${cat}"]`);
    const r = btn.getBoundingClientRect();
    this.flyout.style.left = Math.max(8, Math.min(window.innerWidth - this.flyout.offsetWidth - 8, r.left + r.width / 2 - this.flyout.offsetWidth / 2)) + 'px';
    this.toolbar.querySelectorAll('[data-cat]').forEach(x => x.classList.toggle('on', x.dataset.cat === cat));
  }
  closeFlyout() { this.openCat = null; this.flyout.classList.add('hidden'); this.toolbar.querySelectorAll('[data-cat]').forEach(x => x.classList.remove('on')); this.hideTip(); }

  showTip(card, d) {
    this.hideTip();
    const fx = d.fx; const parts = [];
    if (fx.powerGen) parts.push(`⚡ +${fx.powerGen} MW`);
    if (fx.powerUse) parts.push(`⚡ uses ${fx.powerUse} MW`);
    if (fx.waterCap) parts.push(`💧 ${fmt(fx.waterCap)} people`);
    if (fx.service) parts.push(`${{ safety: '🛡️ Safety', health: '🩺 Health', education: '🎓 Education', fire: '🚒 Fire', fun: '🎉 Leisure' }[fx.service]} r${fx.radius}`);
    if (fx.income) parts.push(`💰 +${fmtMoney(fx.income)}/mo`);
    if (fx.landValue) parts.push(`💎 Land value ${fx.landValue > 0 ? '+' : ''}${fx.landValue}`);
    if (fx.pollution) parts.push(`☁️ Pollution`);
    if (fx.happiness) parts.push(`😊 +${fx.happiness}`);
    if (fx.freedom) parts.push(`🗽 Freedom +${fx.freedom}`);
    if (fx.tourism) parts.push(`📸 Tourism +${fx.tourism}`);
    if (fx.defense) parts.push(`🛡️ Defense +${fx.defense}`);
    if (fx.jobs) parts.push(`💼 ${fmt(fx.jobs)} jobs`);
    if (d.terrain === 'coast') parts.push('🌊 Must touch the coast');
    this.tip = this.el(`<div class="btip glass"><b>${d.icon || ''} ${d.name}</b><p>${d.desc || ''}</p><div class="fx">${parts.map(p => `<span>${p}</span>`).join('')}</div></div>`);
    document.body.appendChild(this.tip);
    const r = card.getBoundingClientRect();
    this.tip.style.left = Math.min(window.innerWidth - 270, Math.max(8, r.left + r.width / 2 - 130)) + 'px';
    this.tip.style.top = (r.top - this.tip.offsetHeight - 10) + 'px';
  }
  hideTip() { if (this.tip) { this.tip.remove(); this.tip = null; } }

  syncTool(t) {
    this.toolbar.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
    if (!t.startsWith('build:') && !t.startsWith('mod:') && this.openCat) this.flyout.querySelectorAll('.bcard').forEach(x => x.classList.remove('sel'));
  }
  syncSpeed() {
    const g = this.game; const cur = g.paused ? 0 : g.speed;
    this.top.querySelectorAll('#tb-speed button').forEach(b => b.classList.toggle('on', +b.dataset.s === cur));
  }

  update() {
    const g = this.game, s = g.state, st = s.stats;
    const $ = (id) => this.top.querySelector('#' + id);
    $('tb-name').textContent = s.nation.name;
    $('tb-date').textContent = g.date.label;
    const [c1, c2, c3] = s.nation.colors;
    $('tb-flag').style.background = `linear-gradient(180deg, ${c1} 0 33%, ${c3 || '#fff'} 33% 66%, ${c2} 66%)`;
    $('tb-title').textContent = MILESTONES[s.milestone].title + ' August';
    $('tb-appr').style.width = s.approval + '%';
    $('tb-money').textContent = s.cheats ? '∞' : fmtMoney(s.money);
    const net = s.budget.income - s.budget.expense;
    $('tb-net').textContent = (net >= 0 ? '+' : '') + fmtMoney(net) + '/mo';
    $('tb-net').className = net >= 0 ? 'pos' : 'neg';
    $('tb-pop').textContent = fmt(st.pop);
    $('tb-happy').textContent = Math.round(s.happiness) + '%';
    $('tb-happy-ico').textContent = s.happiness > 75 ? '😄' : s.happiness > 55 ? '🙂' : s.happiness > 35 ? '😐' : '😠';
    $('tb-free').textContent = Math.round(s.freedom);
    const bar = (id, v) => { const e = $(id); const h = Math.min(50, Math.abs(v) / 2); e.style.height = h + '%'; e.style.bottom = v >= 0 ? '50%' : (50 - h) + '%'; e.style.opacity = 0.5 + Math.min(0.5, Math.abs(v) / 100); };
    bar('rci-r', s.demand.r); bar('rci-c', s.demand.c); bar('rci-i', s.demand.i);
    if (this.inspected) this.renderInspector();
    if (this.modalKind === 'budget') this.renderBudget();
  }

  // ---------- inspector ----------
  showInspector({ x, y, building }) {
    this.inspected = { x, y, id: building?.id };
    this.renderInspector();
  }
  hideInspector() { this.inspected = null; this.inspector.classList.add('hidden'); }
  renderInspector() {
    const g = this.game, w = g.world; const ins = this.inspected; if (!ins) return;
    const b = ins.id ? g.state.buildings[ins.id] : null;
    const i = ins.y * 128 + ins.x;
    if (ins.id && !b) { this.hideInspector(); return; }
    const pct = (v) => Math.round(Math.min(1, v) * 100) + '%';
    let html = '';
    if (b) {
      const d = BUILDINGS[b.type];
      const title = d.grown ? `${['', 'Homes', 'Shops', 'Factory'][d.zone]} · Level ${b.level}` : d.name;
      const icon = d.grown ? ['', '🏠', '🏬', '🏭'][d.zone] : d.icon;
      html += `<div class="ins-head"><span class="ins-ico">${icon}</span><div><h3>${title}</h3><small>${d.grown ? ZONE_NAMES[d.zone] + ' zone' : d.desc || ''}</small></div><button class="x">✕</button></div>`;
      const rows = [];
      if (d.grown) {
        const cap = ZONE_STATS[d.id].cap[b.level];
        rows.push([d.id === 'res' ? 'Residents' : 'Jobs', fmt(cap)]);
        if (b.abandoned) rows.push(['Status', '<span class="neg">Abandoned</span>']);
      }
      rows.push(['Power', b.powered || d.fx.powerGen ? '<span class="pos">Connected</span>' : '<span class="neg">No power!</span>']);
      if (d.fx.powerGen) rows.push(['Generates', d.fx.powerGen + ' MW']);
      if (d.fx.income) rows.push(['Income', fmtMoney(d.fx.income) + '/mo']);
      if (d.upkeep) rows.push(['Upkeep', fmtMoney(d.upkeep) + '/mo']);
      if (d.fx.defense) rows.push(['Defense', '+' + d.fx.defense]);
      html += `<table>${rows.map(([a, v]) => `<tr><td>${a}</td><td>${v}</td></tr>`).join('')}</table>`;
    } else {
      html += `<div class="ins-head"><span class="ins-ico">📍</span><div><h3>Tile ${ins.x}, ${ins.y}</h3><small>${w.owned[i] ? (w.zone[i] ? ZONE_NAMES[w.zone[i]] + ' zone' : 'Your land') : 'Foreign territory'}</small></div><button class="x">✕</button></div>`;
    }
    html += `<div class="ins-bars">
      ${[['💎 Land value', w.landValue[i] / 100], ['☁️ Pollution', Math.min(1, w.pollution[i] / 40)], ['🛡️ Safety', w.safety[i]], ['🩺 Health', w.health[i]], ['🎓 Education', w.education[i]], ['🎉 Leisure', w.fun[i]]]
        .map(([n, v]) => `<div class="ib"><span>${n}</span><div class="bar"><i style="width:${pct(v)}"></i></div></div>`).join('')}
      <div class="ib"><span>💧 Water</span><b class="${w.water[i] ? 'pos' : 'neg'}">${w.water[i] ? 'Yes' : 'No'}</b></div>
    </div>`;
    for (const fn of this.panelSections) { try { const h = fn(b, ins); if (h) html += h; } catch (e) { console.error(e); } }
    if (b && !BUILDINGS[b.type].capital) html += `<button class="btn danger" id="ins-demolish">🚜 Demolish</button>`;
    this.inspector.innerHTML = html;
    this.inspector.classList.remove('hidden');
    this.inspector.querySelector('.x').onclick = () => this.hideInspector();
    const dem = this.inspector.querySelector('#ins-demolish');
    if (dem) dem.onclick = () => { g.sim.demolish(b.x, b.y); g.emit('sfx', 'bulldoze'); g.emit('fx', { type: 'dust', x: b.x, y: b.y }); this.hideInspector(); g.terrain.refreshOverlay(); };
  }

  // ---------- toasts ----------
  toast({ msg, type = 'info', icon, duration }) {
    const t = this.el(`<div class="toast ${type}">${icon ? `<span class="ti">${icon}</span>` : ''}<span>${msg}</span></div>`);
    this.toasts.appendChild(t);
    while (this.toasts.children.length > 5) this.toasts.firstChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, duration || (type === 'bad' ? 2600 : 4200));
  }

  milestone(m) {
    if (m.index === 0) return;
    if (this.bannerBusy) { this.bannerQueue = [m]; return; }
    this.bannerBusy = true;
    const g = this.game;
    const unlocked = BUILDING_LIST.filter(d => d.unlockPop && d.unlockPop <= m.pop && d.unlockPop > (MILESTONES[m.index - 1]?.pop ?? 0));
    const banner = this.el(`<div class="milestone">
      <img src="${portraitUrl}"/>
      <div><small>NEW TITLE UNLOCKED · ${fmt(m.pop)} CITIZENS</small><h2>${m.title} August</h2>
      ${unlocked.length ? `<p>Unlocked: ${unlocked.map(d => d.icon + ' ' + d.name).join(' · ')}</p>` : ''}</div></div>`);
    this.root.appendChild(banner);
    g.emit('sfx', 'fanfare'); g.emit('fx', { type: 'fireworks' });
    setTimeout(() => { banner.classList.add('out'); setTimeout(() => { banner.remove(); this.bannerBusy = false; const n = this.bannerQueue?.shift(); if (n) this.milestone(n); }, 800); }, 6500);
  }

  // ---------- modal ----------
  openModal({ title, html, el, width, kind, onClose }) {
    const body = this.modalWrap.querySelector('.modal-body');
    this.modalWrap.querySelector('h2').innerHTML = title || '';
    body.innerHTML = ''; if (html) body.innerHTML = html; if (el) body.appendChild(el);
    this.modalWrap.querySelector('.modal').style.width = (width || 560) + 'px';
    this.modalWrap.classList.remove('hidden');
    this.modalKind = kind || 'custom'; this.onModalClose = onClose;
    this.game.emit('modal', true);
    return { el: body, close: () => this.closeModal() };
  }
  closeModal() {
    if (this.modalWrap.classList.contains('hidden')) return;
    this.modalWrap.classList.add('hidden'); this.modalKind = null;
    const f = this.onModalClose; this.onModalClose = null; if (f) f();
    this.game.emit('modal', false);
  }

  openBudget() {
    this.openModal({ title: '📊 Treasury of the Republic', kind: 'budget', width: 620 });
    this.renderBudget(true);
  }
  renderBudget(first) {
    const g = this.game, s = g.state; const body = this.modalWrap.querySelector('.modal-body');
    if (first || !body.querySelector('.budget')) {
      body.innerHTML = `<div class="budget">
        <div class="tax-sliders">
          ${['r', 'c', 'i'].map(k => `<label class="tax"><span>${{ r: '🏠 Residential', c: '🏬 Commercial', i: '🏭 Industrial' }[k]} tax</span><input type="range" min="0" max="20" step="1" value="${s.taxes[k]}" data-k="${k}"/><b id="tax-${k}">${s.taxes[k]}%</b></label>`).join('')}
          <p class="hint">Lower taxes → higher Freedom Index → talent & capital flood in from high-tax countries. 0% income tax is the August way… if you can afford it.</p>
        </div>
        <div class="ledger" id="ledger"></div>
        <canvas id="hist" width="560" height="120"></canvas>
      </div>`;
      body.querySelectorAll('input[type=range]').forEach(inp => inp.oninput = () => { s.taxes[inp.dataset.k] = +inp.value; body.querySelector('#tax-' + inp.dataset.k).textContent = inp.value + '%'; });
    }
    const L = s.budget.lines || {};
    const led = body.querySelector('#ledger');
    led.innerHTML = `<table>${Object.entries(L).map(([k, v]) => `<tr><td>${k}</td><td class="${v >= 0 ? 'pos' : 'neg'}">${fmtMoney(v)}</td></tr>`).join('')}
      <tr class="tot"><td>Net per month</td><td class="${s.budget.income - s.budget.expense >= 0 ? 'pos' : 'neg'}">${fmtMoney(s.budget.income - s.budget.expense)}</td></tr></table>
      ${!Object.keys(L).length ? '<p class="hint">First budget report at the end of the month.</p>' : ''}
      <p class="hint">Power: ${fmt(s.stats.powerGen)} MW produced / ${fmt(s.stats.powerUse)} MW used · Water capacity: ${fmt(s.stats.waterCap)} people · Jobs: ${fmt(s.stats.jobs)} · Unemployment: ${Math.round(s.stats.unemployment * 100)}%</p>`;
    const cv = body.querySelector('#hist'); if (!cv) return;
    const ctx = cv.getContext('2d'); ctx.clearRect(0, 0, cv.width, cv.height);
    const h = s.history.slice(-48); if (h.length < 2) return;
    const draw = (key, color) => {
      const vals = h.map(o => o[key]); const mx = Math.max(...vals, 1), mn = Math.min(...vals, 0);
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
      vals.forEach((v, i) => { const x = i / (vals.length - 1) * (cv.width - 10) + 5, y = cv.height - 8 - (v - mn) / (mx - mn || 1) * (cv.height - 16); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke();
    };
    draw('pop', '#7dd3fc'); draw('money', '#e8b931');
    ctx.fillStyle = '#7dd3fc'; ctx.font = '11px Inter'; ctx.fillText('Population', 8, 14); ctx.fillStyle = '#e8b931'; ctx.fillText('Treasury', 80, 14);
  }

  openMenu() {
    const g = this.game, s = g.state;
    const m = this.openModal({ title: '⚙️ Menu', width: 460, html: `
      <div class="menu">
        <button class="btn" data-a="save">💾 Save game</button>
        <button class="btn" data-a="load">📂 Load last save</button>
        <label class="row">🎨 Graphics
          <select data-a="quality">${['low', 'high', 'ultra'].map(q => `<option ${s.settings.quality === q ? 'selected' : ''}>${q}</option>`).join('')}</select></label>
        <div class="extra-menu"></div>
        <button class="btn danger" data-a="new">🌍 Found a new nation</button>
        <div class="help">
          <b>Controls</b><br/>
          Left-click: use tool · Right-drag / WASD: pan · Middle-drag or Q/E: rotate · Wheel: zoom<br/>
          R: rotate building · X: road · B: bulldoze · Esc: cancel · Space: pause · 1/2/3: speed
        </div>
      </div>` });
    g.emit('menuOpen', m.el.querySelector('.extra-menu'));
    m.el.onclick = (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'save') g.save();
      if (a === 'load') { const d = g.loadSaveData(); if (d) { g.skipSaveOnUnload = true; location.reload(); } else g.notify('No save found', 'bad'); }
      if (a === 'new') { if (confirm('Abandon this nation and found a new one? (Your save will be deleted)')) { g.deleteSave(); g.skipSaveOnUnload = true; location.reload(); } }
    };
    m.el.querySelector('select').onchange = (e) => g.gfx.setQuality(e.target.value);
  }
}
