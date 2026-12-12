// World Affairs UI: top button + pills, the big modal (map / dossier / territories / log),
// diplomatic cables, invasion warnings, battle results, tweets.
import { COUNTRIES, COUNTRY, UN_GOAL, relColor, relLabel, locationOf } from './data.js';
import { flagHtml, flagUrl, nationFlagSvg } from './flags.js';
import { WorldMap } from './map.js';
import portraitUrl from '../../assets/august_portrait.jpg';
import { N } from '../../core/constants.js';
import { dateOf } from '../../core/sim.js';

const fmt = (n) => Math.round(n).toLocaleString('en-US');
const money = (n) => (n < 0 ? '−' : '') + '₳' + Math.abs(Math.round(n)).toLocaleString('en-US');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sign = (n) => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(Math.round(n));

export class GeoUI {
  constructor(game, gp) {
    this.game = game; this.gp = gp;
    this.relDirty = true;
    this.tab = 'map'; this.sel = null; this.map = null; this.root = null;
    this.btn = game.ui.addTopButton({ id: 'world', icon: '🌍', label: 'World Affairs — diplomacy, trade, war & territory', onClick: () => this.openWorld() });
    // pills in the top bar (UN recognition + threat countdown)
    this.pills = document.createElement('div'); this.pills.className = 'gp-pills';
    const top = game.ui.top; const speed = top?.querySelector('#tb-speed');
    if (top) { if (speed) top.insertBefore(this.pills, speed); else top.appendChild(this.pills); }
    this.pills.addEventListener('click', (e) => { const p = e.target.closest('.gp-pill'); if (p) { game.emit('sfx', 'click'); this.openWorld(p.dataset.tab || 'map', p.dataset.id || null); } });
    this.refreshPills();
  }

  // ------------------------------------------------------------ top bar
  refreshPills() {
    const gp = this.gp, g = gp.g; if (!g) return;
    const n = gp.recognisedCount();
    let html = `<div class="gp-pill un ${g.un ? 'done' : ''}" data-tab="map" title="UN recognition: ${n} of ${UN_GOAL} nations recognise you. Reach ${UN_GOAL} for a UN seat!">
      <img src="${flagUrl('un')}" alt=""/><div><b>${n}/${UN_GOAL}</b><small>${g.un ? 'UN member' : 'UN recog.'}</small></div></div>`;
    if (g.inv) {
      const c = COUNTRY[g.inv.from]; const d = Math.max(0, g.inv.arrive - gp.s.day);
      html += `<div class="gp-pill threat" data-tab="map" data-id="${c.id}" title="${c.name} invasion fleet — ETA ${d} days. Build military defenses!">
        ${flagHtml(c.id, 'gp-pflag')}<div><b>${g.inv.phase === 'battle' ? 'UNDER ATTACK' : '⚔️ ' + d + 'd'}</b><small>${c.name} fleet</small></div></div>`;
    }
    const dmg = gp.damagedBuildings().length;
    if (dmg) html += `<div class="gp-pill dmg" data-tab="map" title="${dmg} buildings damaged — rebuild them in World Affairs"><span>🏚️</span><div><b>${dmg}</b><small>damaged</small></div></div>`;
    this.pills.innerHTML = html;
  }
  pulseWorld() { this.btn.setBadge('!'); }

  // ------------------------------------------------------------ world modal
  isWorldOpen() { return this.game.ui.modalKind === 'gp-world' && this.root && this.root.isConnected; }
  closeWorld() { if (this.isWorldOpen()) this.game.ui.closeModal(); }

  openWorld(tab = 'map', sel = null) {
    const game = this.game;
    if (this.gp.cableOpen) return; // finish the cable first
    this.btn.setBadge('');
    this.tab = tab; this.sel = sel || null;
    const root = document.createElement('div'); root.className = 'gp-world';
    root.innerHTML = `
      <div class="gp-summary"></div>
      <div class="gp-tabs">
        <button data-tab="map">🗺️ World Map</button>
        <button data-tab="territory">🏝️ Territories</button>
        <button data-tab="log">📜 Diplomatic Log</button>
        <span class="gp-tabs-hint">Your nation: <b>${esc(locationOf(this.gp.s).label)}</b></span>
      </div>
      <div class="gp-body"></div>`;
    this.root = root;
    const width = Math.min(1240, Math.round(window.innerWidth * 0.94));
    game.ui.openModal({ title: '🌍 World Affairs', el: root, width, kind: 'gp-world', onClose: () => { this.map?.stop(); this.map = null; this.root = null; } });
    root.querySelector('.gp-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) { game.emit('sfx', 'click'); this.setTab(b.dataset.tab); } });
    root.addEventListener('click', (e) => this.onClick(e));
    this.setTab(tab);
  }

  setTab(tab) {
    this.tab = tab; const root = this.root; if (!root) return;
    root.querySelectorAll('.gp-tabs [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    this.map?.stop(); this.map = null;
    const body = root.querySelector('.gp-body'); body.innerHTML = '';
    this.renderSummary();
    if (tab === 'map') {
      body.innerHTML = `<div class="gp-maptab"><div class="gp-mapwrap"><div class="gp-tip hidden"></div>
        <div class="gp-legend"><span><i style="background:${relColor(-80)}"></i>Hostile</span><span><i style="background:${relColor(0)}"></i>Neutral</span><span><i style="background:${relColor(80)}"></i>Friendly</span><span><i class="dash"></i>Trade route</span><span><i class="star">★</i>You</span></div></div>
        <aside class="gp-side"></aside></div>`;
      const wrap = body.querySelector('.gp-mapwrap');
      this.map = new WorldMap(this.gp, wrap, { onSelect: (id) => { this.game.emit('sfx', 'click'); this.select(id); }, onHover: (id, x, y) => this.tip(id, x, y) });
      this.map.selected = this.sel;
      body.querySelector('.gp-side').style.maxHeight = this.map.H + 'px';
      this.map.start();
      this.renderSide();
    } else if (tab === 'territory') this.renderTerritory(body);
    else this.renderLog(body);
  }

  select(id) { this.sel = id; if (this.map) this.map.selected = id; this.renderSide(); }

  refresh() {
    if (!this.isWorldOpen()) return;
    this.renderSummary();
    if (this.tab === 'map') this.renderSide();
    else if (this.tab === 'territory') this.renderTerritory(this.root.querySelector('.gp-body'));
    else this.renderLog(this.root.querySelector('.gp-body'));
  }

  renderSummary() {
    const gp = this.gp, g = gp.g, el = this.root?.querySelector('.gp-summary'); if (!el) return;
    const n = gp.recognisedCount();
    const trades = COUNTRIES.filter(c => g.trade[c.id]);
    const tradeInc = trades.reduce((a, c) => a + gp.tradeIncome(c.id), 0);
    const emb = COUNTRIES.filter(c => g.emb[c.id]).length;
    const D = gp.defensePower();
    const worst = COUNTRIES.reduce((w, c) => (gp.rel(c.id) < gp.rel(w.id) ? c : w), COUNTRIES[0]);
    const threat = g.inv ? COUNTRY[g.inv.from] : (gp.rel(worst.id) < -40 ? worst : null);
    const isl = gp.islands(); const owned = isl.filter(i => i.r.owned).length;
    const dmg = gp.damagedBuildings();
    const dmgCost = dmg.reduce((a, b) => a + gp.rebuildCost(b), 0);
    el.innerHTML = `
      <div class="gp-chip un"><img src="${flagUrl('un')}" alt=""/><div><small>UN recognition</small><b>${n} / ${UN_GOAL}</b><div class="gp-prog"><i style="width:${Math.min(100, n / UN_GOAL * 100)}%"></i></div></div></div>
      <div class="gp-chip"><span>🤝</span><div><small>Trade deals</small><b>${trades.length} · <span class="pos">+${money(tradeInc)}/mo</span></b></div></div>
      <div class="gp-chip"><span>🏛️</span><div><small>Embassies</small><b>${emb} / ${COUNTRIES.length}</b></div></div>
      <div class="gp-chip"><span>🛡️</span><div><small>Defense power</small><b>${fmt(D)}${threat ? ` <span class="${D >= gp.attackPower(threat.id) ? 'pos' : 'neg'}">vs ${threat.name} ${fmt(gp.attackPower(threat.id))}</span>` : ''}</b></div></div>
      <div class="gp-chip"><span>🗽</span><div><small>Freedom index</small><b>${Math.round(gp.s.freedom)}</b></div></div>
      <div class="gp-chip"><span>🏝️</span><div><small>Islands</small><b>${owned} / ${isl.length}${g.annex ? ` · <span class="pos">${g.annex} to annex!</span>` : ''}</b></div></div>
      ${dmg.length ? `<button class="gp-chip dmg" data-gp="rebuildall"><span>🏚️</span><div><small>${dmg.length} damaged</small><b>Rebuild all · ${money(dmgCost)}</b></div></button>` : ''}`;
  }

  tip(id, x, y) {
    const t = this.root?.querySelector('.gp-tip'); if (!t) return;
    if (!id) { t.classList.add('hidden'); return; }
    const gp = this.gp, g = gp.g, c = COUNTRY[id], r = gp.rel(id);
    const st = [g.emb[id] && '🏛️ Embassy', g.trade[id] && '🤝 Trade', g.pact[id] && '🛡️ Pact', g.recog[id] && '🌐 Recognises you', g.tariff[id] && '🧱 Tariffs', g.war[id] && '⚔️ AT WAR'].filter(Boolean);
    t.innerHTML = `<div class="gp-tip-h">${flagHtml(id)}<div><b>${c.name}</b><small>${c.capital}</small></div></div>
      <div class="gp-tip-r" style="color:${relColor(r)}">${relLabel(r, g.war[id])} · ${sign(r)}</div>
      ${st.length ? `<div class="gp-tip-s">${st.join(' · ')}</div>` : ''}<div class="gp-tip-c">Click for dossier</div>`;
    t.classList.remove('hidden');
    const W = this.map?.W || 800;
    t.style.left = Math.min(W - 210, x + 14) + 'px'; t.style.top = Math.max(4, y - 10) + 'px';
  }

  renderSide() {
    const side = this.root?.querySelector('.gp-side'); if (!side) return;
    const gp = this.gp, g = gp.g;
    if (!this.sel) {
      const list = [...COUNTRIES].sort((a, b) => gp.rel(b.id) - gp.rel(a.id));
      side.innerHTML = `<div class="gp-side-h"><h3>Nations of the World</h3><small>Click a country on the map or below.</small></div>
        <div class="gp-list">${list.map(c => {
          const r = gp.rel(c.id);
          const icons = [g.emb[c.id] && '🏛️', g.trade[c.id] && '🤝', g.pact[c.id] && '🛡️', g.recog[c.id] && '🌐', g.tariff[c.id] && '🧱', g.war[c.id] && '⚔️'].filter(Boolean).join('');
          return `<button class="gp-row" data-sel="${c.id}">${flagHtml(c.id)}<div class="gp-row-n"><b>${c.name}</b><small>${icons || c.capital}</small></div>
            <div class="gp-row-r"><span style="color:${g.war[c.id] ? '#ff5555' : relColor(r)}">${sign(r)}</span><div class="gp-minibar"><i style="left:${50 + r / 2}%;background:${relColor(r)}"></i></div></div></button>`;
        }).join('')}</div>`;
      return;
    }
    const id = this.sel, c = COUNTRY[id], r = gp.rel(id), war = g.war[id];
    const lines = r >= 25 ? c.lines.good : r > -25 ? c.lines.mid : c.lines.bad;
    const quote = lines[(Math.floor(gp.s.day / 30) + id.charCodeAt(0)) % lines.length];
    const bars = (v) => `<div class="gp-meter"><i style="width:${v}%"></i></div>`;
    const status = [
      g.emb[id] && '<span class="gp-tag ok">🏛️ Embassy</span>', g.trade[id] && `<span class="gp-tag gold">🤝 Trade +${money(gp.tradeIncome(id))}/mo</span>`,
      g.pact[id] && '<span class="gp-tag ok">🛡️ Defense pact</span>', g.recog[id] && '<span class="gp-tag un">🌐 Recognises you</span>',
      g.tariff[id] && '<span class="gp-tag bad">🧱 Tariffs</span>', war && '<span class="gp-tag bad">⚔️ AT WAR</span>',
      g.inv?.from === id && `<span class="gp-tag bad">🚢 Fleet ETA ${Math.max(0, g.inv.arrive - gp.s.day)}d</span>`,
    ].filter(Boolean).join('');
    const acts = ['embassy', 'gift', 'trade', 'recog', 'pact', 'tariff', 'tweet', 'war', 'peace'].map(a => gp.actionState(id, a)).filter(a => !a.hidden);
    side.innerHTML = `<div class="gp-dossier">
      <button class="gp-back" data-sel="">← All nations</button>
      <div class="gp-dhead">${flagHtml(id, 'gp-bigflag')}<div><h3>${c.name}</h3><small>${c.long} · capital <b>${c.capital}</b></small>
        <div class="gp-stance" style="--c:${war ? '#ff4d4d' : relColor(r)}">${relLabel(r, war)} · <b>${sign(r)}</b></div></div></div>
      <div class="gp-relbar"><i style="left:${50 + r / 2}%"></i><span>−100</span><span>0</span><span>+100</span></div>
      ${status ? `<div class="gp-tags">${status}</div>` : ''}
      <div class="gp-acts">${acts.map(a => `<button class="gp-act ${a.done ? 'done' : ''} ${a.id === 'war' ? 'warbtn' : ''} ${a.id === 'peace' ? 'peacebtn' : ''}" data-act="${a.id}" ${a.ok ? '' : 'disabled'} title="${esc(a.hint)}${a.why ? ' — ' + esc(a.why) : ''}">
          <span class="i">${a.done ? '✓' : a.icon}</span><span class="l">${a.label}</span>
          <small>${a.done ? esc(a.hint || a.why) : a.ok ? (a.cost ? money(a.cost) : 'Free') + (a.id === 'recog' ? ` · ${Math.round(this.recogChance(id) * 100)}%` : '') : esc(a.why)}</small></button>`).join('')}</div>
      <p class="gp-quote">${quote}</p>
      <div class="gp-facts">
        <div><small>Military</small>${bars(c.power)}</div>
        <div><small>Economy</small>${bars(c.econ)}</div>
        <div><small>Top tax rate</small><b class="${c.tax >= 45 ? 'neg' : c.tax <= 20 ? 'pos' : ''}">${c.tax}%${c.tax >= 50 ? ' 😱' : c.tax === 0 ? ' 😎' : ''}</b></div>
        <div><small>Recognises you at</small><b>${sign(c.recog)}</b></div>
      </div>
      <div class="gp-stance-line"><i>${c.stance}</i></div>
      <p class="gp-bio">${c.bio}</p>
    </div>`;
  }
  recogChance(id) { const c = COUNTRY[id], r = this.gp.rel(id); return r >= c.recog ? 1 : Math.max(0, Math.min(0.5, 0.55 - (c.recog - r) / 35)); }

  onClick(e) {
    const gp = this.gp, game = this.game;
    const sel = e.target.closest('[data-sel]');
    if (sel) { game.emit('sfx', 'click'); this.select(sel.dataset.sel || null); return; }
    const act = e.target.closest('[data-act]');
    if (act && !act.disabled && this.sel) {
      const a = act.dataset.act;
      if (a === 'war' && !confirm(`Declare war on ${COUNTRY[this.sel].name}? Their fleet will attack your coast in ~4 weeks.`)) return;
      gp.doAction(this.sel, a); return;
    }
    const b = e.target.closest('[data-gp]');
    if (!b) return;
    const k = b.dataset.gp, rid = +b.dataset.rid;
    if (k === 'rebuildall') gp.rebuildAll();
    else if (k === 'buy') gp.buyIsland(rid);
    else if (k === 'ref') gp.referendum(rid);
    else if (k === 'annex') gp.annex(rid);
    else if (k === 'fly') { const r = game.world.regionById(rid); if (r) { this.closeWorld(); game.gfx.flyTo({ tx: r.cx + 0.5, tz: r.cy + 0.5, dist: Math.max(26, Math.sqrt(r.size) * 3.4), pitch: 0.85 }, 1.8); gp.labels.flash(8); } }
    else if (k === 'view3d') { this.closeWorld(); gp.labels.toggle(true); game.gfx.flyTo({ tx: N / 2, tz: N / 2, dist: 150, pitch: 1.05 }, 2); }
  }

  // ------------------------------------------------------------ territories
  renderTerritory(body) {
    const gp = this.gp, g = gp.g, s = gp.s, game = this.game;
    const list = gp.islands();
    const refOK = s.freedom >= 65;
    body.innerHTML = `<div class="gp-terr">
      <div class="gp-terr-h"><div><h3>Expand the Republic</h3><p>Every island out there is claimed by somebody. Buy it, win it in a war, or let the islanders vote with their feet (and ballots).
        ${g.annex ? `<br/><b class="pos">🚩 War spoils: you may annex ${g.annex} island${g.annex > 1 ? 's' : ''} for free!</b>` : ''}</p></div>
        <button class="btn gold" data-gp="view3d">🛰️ View islands in 3D</button></div>
      <div class="gp-isles">${list.length ? list.map(({ r, claimant }) => {
        const c = COUNTRY[claimant]; const price = gp.islandPrice(r, claimant); const rc = gp.referendumCost(r);
        const cd = (g.refCd[r.id] || 0) - s.day; const how = g.terr[r.id]?.how;
        const canBuy = !r.owned && gp.rel(claimant) >= -10 && !gp.atWar(claimant) && (s.cheats || s.money >= price);
        const canRef = !r.owned && refOK && cd <= 0 && (s.cheats || s.money >= rc);
        return `<div class="gp-isle ${r.owned ? 'owned' : ''}">
          <canvas class="gp-sil" data-rid="${r.id}" width="96" height="72"></canvas>
          <div class="gp-isle-b"><b>${esc(r.name)}</b><small>${r.size} tiles · ${r.owned ? `<span class="pos">Yours${how ? ' (' + how + ')' : ''}</span>` : `claimed by ${flagHtml(claimant, 'gp-inflag')} ${c.name}`}</small>
            ${r.owned ? `<div class="gp-isle-a"><button class="btn" data-gp="fly" data-rid="${r.id}">👁️ Visit</button></div>` : `<div class="gp-isle-a">
              <button class="btn gold" data-gp="buy" data-rid="${r.id}" ${canBuy ? '' : 'disabled'} title="${gp.rel(claimant) < -10 ? c.name + ' refuses to sell (relation too low)' : 'Price falls as relations improve'}">💰 Buy ${money(price)}</button>
              <button class="btn" data-gp="ref" data-rid="${r.id}" ${canRef ? '' : 'disabled'} title="${!refOK ? 'Needs Freedom ≥ 65' : cd > 0 ? 'Next vote in ' + cd + ' days' : 'Chance ~' + Math.round(gp.referendumChance(r) * 100) + '%'}">🗳️ Referendum ${money(rc)} <i>${refOK ? Math.round(gp.referendumChance(r) * 100) + '%' : '🔒'}</i></button>
              ${g.annex ? `<button class="btn danger" data-gp="annex" data-rid="${r.id}">🚩 Annex</button>` : ''}
              <button class="btn ghost" data-gp="fly" data-rid="${r.id}" title="Fly the camera there">👁️</button></div>`}
          </div></div>`;
      }).join('') : '<p class="hint">No other islands in sight. Pure ocean, pure freedom.</p>'}</div></div>`;
    // draw island silhouettes
    const w = game.world;
    body.querySelectorAll('canvas.gp-sil').forEach(cv => {
      const rid = +cv.dataset.rid; const r = w.regionById(rid); if (!r) return;
      let x0 = N, y0 = N, x1 = 0, y1 = 0;
      for (let i = 0; i < N * N; i++) if (w.region[i] === rid) { const x = i % N, y = (i / N) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1; const k = Math.min((cv.width - 12) / bw, (cv.height - 12) / bh);
      const ox = (cv.width - bw * k) / 2, oy = (cv.height - bh * k) / 2;
      const x = cv.getContext('2d');
      const grd = x.createLinearGradient(0, 0, 0, cv.height); grd.addColorStop(0, '#103461'); grd.addColorStop(1, '#0a2142');
      x.fillStyle = grd; x.fillRect(0, 0, cv.width, cv.height);
      const m = document.createElement('canvas'); m.width = bw + 2; m.height = bh + 2; const mx = m.getContext('2d');
      mx.fillStyle = r.owned ? '#ffd76a' : '#a9bdd6';
      for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) if (w.region[yy * N + xx] === rid) mx.fillRect(xx - x0 + 1, yy - y0 + 1, 1, 1);
      // upscale smoothly, then threshold the alpha: crisp but rounded coastline
      const o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height; const ox2 = o.getContext('2d');
      ox2.imageSmoothingEnabled = true; ox2.filter = `blur(${Math.max(0.6, k * 0.35)}px)`;
      ox2.drawImage(m, ox - k, oy - k, (bw + 2) * k, (bh + 2) * k); ox2.filter = 'none';
      const id = ox2.getImageData(0, 0, o.width, o.height), d = id.data;
      for (let i = 3; i < d.length; i += 4) d[i] = d[i] > 100 ? 255 : 0;
      ox2.putImageData(id, 0, 0);
      x.save(); x.shadowColor = r.owned ? 'rgba(255,215,106,0.75)' : 'rgba(120,200,255,0.55)'; x.shadowBlur = 7; x.drawImage(o, 0, 0); x.restore();
      ox2.globalCompositeOperation = 'source-atop';
      const lg = ox2.createLinearGradient(0, 0, 0, o.height);
      if (r.owned) { lg.addColorStop(0, '#ffe39a'); lg.addColorStop(1, '#e0a93a'); } else { lg.addColorStop(0, '#7fcf7a'); lg.addColorStop(1, '#3f8f4f'); }
      ox2.fillStyle = lg; ox2.fillRect(0, 0, o.width, o.height);
      x.drawImage(o, 0, 0);
    });
  }

  renderLog(body) {
    const g = this.gp.g;
    body.innerHTML = `<div class="gp-log">${g.log.length ? g.log.map(l => {
      const d = dateOf(l.day).label;
      return `<div class="gp-logrow">${l.id ? flagHtml(l.id) : `<span class="gp-logi">${l.icon}</span>`}<div><small>${d}</small><p>${l.icon} ${l.text}</p></div></div>`;
    }).join('') : '<p class="hint">Nothing yet. The world is still figuring out who you are.</p>'}</div>`;
  }

  // ------------------------------------------------------------ pausing helpers
  pause() { const g = this.game; this.prevSpeed = g.paused ? 0 : g.speed; g.setSpeed(0); }
  resume() { const p = this.prevSpeed; this.prevSpeed = null; this.game.setSpeed(p == null ? 1 : p); }

  // ------------------------------------------------------------ diplomatic cable
  showCable(cable) {
    const gp = this.gp, game = this.game, g = gp.g, c = COUNTRY[cable.from];
    if (this.isWorldOpen()) this.closeWorld();
    g.seen[cable.id] = 1; g.cableNo = (g.cableNo || 400) + 1;
    this.pause();
    const el = document.createElement('div'); el.className = 'gp-cable';
    el.innerHTML = `${this.paperHtml(c, cable.title, cable.body, g.cableNo, false)}
      <div class="gp-reply"><img src="${portraitUrl}" alt=""/><div><b>How shall we respond, Mr. President?</b><small>Your answer changes relations, freedom and the treasury.</small></div></div>
      <div class="gp-opts">${cable.options.map((o, i) => `<button class="gp-opt" data-opt="${i}"><img src="${portraitUrl}" alt=""/><div><b>${o.label}</b><span class="gp-fx">${this.fxChips(o.fx)}</span></div></button>`).join('')}</div>`;
    const st = { cable, el, answered: false };
    this.cable = st; gp.cableOpen = cable;
    game.ui.openModal({ title: '📨 Diplomatic Cable', el, width: 700, kind: 'gp-cable', onClose: () => this.onCableClose(st) });
    game.emit('sfx', 'diplomacy');
    el.querySelector('.gp-opts').addEventListener('click', (e) => {
      const b = e.target.closest('[data-opt]'); if (!b || st.answered) return;
      const o = cable.options[+b.dataset.opt];
      st.answered = true;
      gp.applyEffects(o.fx, cable.from);
      gp.log('📨', `${c.capital}: “${cable.title}” — you chose: ${o.label}`, cable.from);
      game.emit('sfx', 'click');
      el.querySelector('.gp-reply').remove();
      el.querySelector('.gp-opts').outerHTML = `<div class="gp-result"><img src="${portraitUrl}" alt=""/><div><small>YOU REPLIED</small><b>${o.label}</b><p>${o.fx.result || 'The cable has been filed.'}</p>
        <div class="gp-fx">${this.fxChips(o.fx)}</div></div></div>
        <div class="gp-done"><button class="btn gold" data-close>Back to nation-building →</button></div>`;
      el.querySelector('[data-close]').onclick = () => game.ui.closeModal();
      this.refreshPills();
    });
  }
  paperHtml(c, title, body, no, urgent) {
    const gp = this.gp;
    return `<div class="gp-paper ${urgent ? 'urgent' : ''}">
      <div class="gp-paper-top"><span>${urgent ? 'FLASH · IMMEDIATE' : 'DIPLOMATIC CABLE'} · No. ${String(no).padStart(4, '0')}</span><span class="gp-stamp">${urgent ? 'URGENT' : 'CLASSIFIED'}</span></div>
      <div class="gp-from">${flagHtml(c.id, 'gp-cflag')}<div>
        <div><i>FROM</i> <b>${urgent ? 'Ministry of Defense' : c.capital}</b> — ${urgent ? 're: ' + c.long : c.long}</div>
        <div><i>TO</i> August, Head of State, ${esc(gp.nationName())}</div>
        <div><i>DATE</i> ${this.game.date.label}</div></div></div>
      <h3>${title}</h3>
      <div class="gp-text">${esc(body).replace(/\n/g, '<br/>')}</div></div>`;
  }
  fxChips(fx) {
    const out = [];
    if (fx.money) out.push(`<span class="${fx.money > 0 ? 'pos' : 'neg'}">${fx.money > 0 ? '+' : ''}${money(fx.money)}</span>`);
    if (fx.rel) for (const [id, d] of Object.entries(fx.rel)) out.push(`<span class="${d > 0 ? 'pos' : 'neg'}">${flagHtml(id, 'gp-inflag')}${sign(d)}</span>`);
    if (fx.freedom) out.push(`<span class="${fx.freedom > 0 ? 'pos' : 'neg'}">🗽 ${sign(fx.freedom)}</span>`);
    if (fx.mod) {
      const m = fx.mod;
      if (m.happiness) out.push(`<span class="${m.happiness > 0 ? 'pos' : 'neg'}">😊 ${sign(m.happiness)}</span>`);
      if (m.tourism) out.push(`<span class="pos">📸 +${m.tourism}</span>`);
      if (m.income) out.push(`<span class="pos">💰 +${money(m.income)}/mo</span>`);
      if (m.rDemand) out.push(`<span class="pos">🏠 +${m.rDemand}</span>`);
      if (m.cDemand) out.push(`<span class="pos">🏬 +${m.cDemand}</span>`);
      if (m.iDemand) out.push(`<span class="pos">🏭 +${m.iDemand}</span>`);
      if (m.defense) out.push(`<span class="pos">🛡️ +${m.defense}</span>`);
    }
    return out.join('');
  }
  onCableClose(st) {
    const gp = this.gp;
    if (!st.answered) {
      st.answered = true;
      const c = COUNTRY[st.cable.from];
      gp.addRel(c.id, -3);
      gp.toast(c.id, `📨 You left ${c.capital}’s cable on read. They noticed. (−3)`, 'info');
      gp.log('📨', `Left “${st.cable.title}” on read.`, c.id);
    }
    if (this.cable === st) { this.cable = null; gp.cableOpen = null; this.resume(); }
  }
  // another module replaced our cable modal: restore speed and re-queue the cable
  checkInterrupted() {
    const st = this.cable; if (!st || st.el.isConnected) return;
    this.cable = null; this.gp.cableOpen = null; this.resume();
    if (!st.answered && st.cable.id) { delete this.gp.g.seen[st.cable.id]; this.gp.g.nextCable = this.gp.s.day + 8; }
  }

  // ------------------------------------------------------------ war UI
  showInvasionWarning(id, days) {
    const gp = this.gp, game = this.game, g = gp.g, c = COUNTRY[id];
    if (this.cable) return; // shown in pills anyway
    if (this.isWorldOpen()) this.closeWorld();
    if (game.ui.modalKind && game.ui.modalKind !== 'gp-world') { gp.toast(id, `⚠️ ${c.name} has launched an invasion fleet! ETA ${days} days. Build defenses!`, 'bad', { duration: 9000 }); return; }
    this.pause();
    const A = gp.attackPower(id), D = gp.defensePower(), p = gp.winChance(id);
    const pacts = COUNTRIES.filter(x => g.pact[x.id]);
    const peace = gp.actionState(id, 'peace');
    const giftCost = Math.round(1000 + c.econ * 30);
    const body = `Mr. President,\n\nSatellites confirm: a ${c.name} naval task force has left port and is steaming toward our coast. Estimated arrival: ${days} days.\n\nTheir strength: ${A}. Our defense: ${D}. Odds of repelling them: ${Math.round(p * 100)}%.\n\nRecommendation: build Coastal Batteries, a Militia Base, a Naval Base — or talk them out of it. Preferably over coffee.\n\n— Your Minister of Defense (also your Minister of Everything)`;
    const el = document.createElement('div'); el.className = 'gp-cable';
    el.innerHTML = `${this.paperHtml(c, `⚠️ ${c.name} Invasion Fleet Detected`, body, (g.cableNo = (g.cableNo || 400) + 1), true)}
      <div class="gp-opts">
        <button class="gp-opt" data-w="defend"><img src="${portraitUrl}" alt=""/><div><b>🛡️ Man the defenses. Let them come.</b><span class="gp-fx"><span>Build military before they arrive</span></span></div></button>
        ${pacts.length ? `<button class="gp-opt" data-w="allies"><img src="${portraitUrl}" alt=""/><div><b>🤝 Call our allies</b><span class="gp-fx"><span class="pos">${pacts.map(x => x.name).join(', ')} send ships · attack −25%</span></span></div></button>` : ''}
        <button class="gp-opt" data-w="gift" ${gp.s.cheats || gp.s.money >= giftCost ? '' : 'disabled'}><img src="${portraitUrl}" alt=""/><div><b>🧺 Send a peace gift basket</b><span class="gp-fx"><span class="neg">${money(-giftCost)}</span><span>${g.inv?.declared ? 'Small chance' : '40% chance'} they turn back</span></span></div></button>
        <button class="gp-opt" data-w="peace" ${peace.ok ? '' : 'disabled'}><img src="${portraitUrl}" alt=""/><div><b>🕊️ Sue for peace</b><span class="gp-fx"><span class="neg">${money(-peace.cost)}</span><span>Fleet turns around</span></span></div></button>
      </div>`;
    let done = false;
    const st = { cable: { id: null }, el, answered: true };
    this.cable = st; gp.cableOpen = st.cable;
    game.ui.openModal({ title: '🚨 Ministry of Defense', el, width: 700, kind: 'gp-cable', onClose: () => { if (this.cable === st) { this.cable = null; gp.cableOpen = null; this.resume(); } } });
    game.emit('sfx', 'alarm');
    el.querySelector('.gp-opts').addEventListener('click', (e) => {
      const b = e.target.closest('[data-w]'); if (!b || b.disabled || done) return; done = true;
      const w = b.dataset.w;
      if (w === 'allies' && g.inv) { g.inv.weaken = 0.75; gp.log('🤝', `Allies (${pacts.map(x => x.name).join(', ')}) sent warships to help.`); game.notify(`🤝 ${pacts.map(x => x.name).join(' & ')} dispatch warships to your waters!`, 'good'); }
      if (w === 'gift' && g.inv && game.sim.spend(giftCost)) {
        gp.addRel(id, 6);
        if (Math.random() < (g.inv.declared ? 0.12 : 0.4)) { g.inv = null; g.lastInv = gp.s.day; gp.toast(id, `🧺 ${c.capital} loved the gift basket. The fleet turned around! Diplomacy: 1, war: 0.`, 'good'); gp.log('🧺', `${c.name} accepted the gift basket and recalled its fleet.`, id); }
        else gp.toast(id, `🧺 ${c.capital} kept the basket… and the fleet keeps coming.`, 'bad');
      }
      if (w === 'peace') gp.doAction(id, 'peace');
      this.refreshPills();
      game.ui.closeModal();
    });
  }

  showBattleResult(id, res) {
    const gp = this.gp, game = this.game, c = COUNTRY[id];
    const el = document.createElement('div'); el.className = 'gp-battle ' + (res.win ? 'win' : 'lose');
    const dmg = gp.damagedBuildings(); const dmgCost = dmg.reduce((a, b) => a + gp.rebuildCost(b), 0);
    el.innerHTML = res.win ? `
      <div class="gp-bhead"><img src="${portraitUrl}" alt=""/><div><small>THE ${c.name.toUpperCase()} FLEET HAS BEEN REPELLED</small><h2>Victory! 🏆</h2><p>Your coastal defenses held. The enemy admiral has requested asylum (and a beach villa).</p></div></div>
      <div class="gp-bstats"><div><small>War reparations</small><b class="pos">+${money(res.rep)}</b></div><div><small>Freedom & happiness</small><b class="pos">+5 for 6 months</b></div><div><small>Approval</small><b class="pos">+10</b></div></div>
      <div class="gp-annex"><b>🚩 You may annex an island!</b><p>The peace treaty grants you one island of your choice. Choose wisely, Mr. President.</p></div>
      <div class="gp-done"><button class="btn" data-x>Later</button><button class="btn gold" data-annex>🏝️ Choose an island →</button></div>` : `
      <div class="gp-bhead"><img src="${portraitUrl}" alt=""/><div><small>THE ${c.name.toUpperCase()} FLEET BROKE THROUGH</small><h2>Defeat 💥</h2><p>Missiles hit the coast before the fleet withdrew. A humiliating peace was signed — on a napkin, at a beach bar. Your citizens are already sweeping up.</p></div></div>
      <div class="gp-bstats"><div><small>Buildings damaged</small><b class="neg">${res.damaged}</b></div><div><small>Treasury lost</small><b class="neg">${money(-res.loss)}</b></div><div><small>Lesson</small><b>Build more defenses 🛡️</b></div></div>
      <div class="gp-done"><button class="btn" data-x>Close</button>${dmg.length ? `<button class="btn gold" data-rebuild>🔨 Rebuild all · ${money(dmgCost)}</button>` : ''}</div>`;
    game.ui.openModal({ title: res.win ? '🏆 Victory at Sea' : '💥 The Coast Has Fallen', el, width: 620, kind: 'gp-result' });
    el.querySelector('[data-x]').onclick = () => game.ui.closeModal();
    const an = el.querySelector('[data-annex]'); if (an) an.onclick = () => this.openWorld('territory');
    const rb = el.querySelector('[data-rebuild]'); if (rb) rb.onclick = () => { gp.rebuildAll(); game.ui.closeModal(); this.refreshPills(); };
  }

  showUN() {
    const gp = this.gp, game = this.game;
    const el = document.createElement('div'); el.className = 'gp-battle win gp-un';
    const nationFlag = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(nationFlagSvg(gp.s.nation?.colors));
    el.innerHTML = `<div class="gp-unflags"><img src="${flagUrl('un')}" alt=""/><img src="${nationFlag}" alt=""/></div>
      <div class="gp-bhead"><img src="${portraitUrl}" alt=""/><div><small>NEW YORK · GENERAL ASSEMBLY</small><h2>Welcome to the United Nations</h2>
      <p>${esc(gp.nationName())} is now officially recognised by ${UN_GOAL} nations and takes its seat in the General Assembly. August's speech — “Taxation is theft, but the coffee here is great” — receives a standing ovation from at least four delegations.</p></div></div>
      <div class="gp-bstats"><div><small>Investment inflows</small><b class="pos">+₳15,000</b></div><div><small>Freedom · Tourism</small><b class="pos">+3 · +40</b></div><div><small>Commercial demand</small><b class="pos">+10</b></div></div>
      <div class="gp-done"><button class="btn gold" data-x>To the next chapter →</button></div>`;
    game.ui.openModal({ title: '🌐 A Seat at the Table', el, width: 620, kind: 'gp-result' });
    el.querySelector('[data-x]').onclick = () => game.ui.closeModal();
  }

  // ------------------------------------------------------------ tweets
  showTweet(id, text) {
    const c = COUNTRY[id];
    const old = document.querySelector('.gp-tweet'); if (old) old.remove();
    const el = document.createElement('div'); el.className = 'gp-tweet glass';
    const handle = '@' + (this.gp.shortName().replace(/[^A-Za-z]/g, '') || 'August') + 'Leader';
    el.innerHTML = `<img class="gp-tw-av" src="${portraitUrl}" alt=""/><div class="gp-tw-b">
      <div class="gp-tw-h"><b>August</b> <span class="gp-tw-ver">✔</span> <small>${esc(handle)} · now</small></div>
      <p>${esc(text)}</p>
      <div class="gp-tw-f"><span>💬 <i data-n="c">0</i></span><span>🔁 <i data-n="r">0</i></span><span>❤️ <i data-n="l">0</i></span><span class="gp-tw-to">${flagHtml(id, 'gp-inflag')} ${c.name} −12 · 🗽 meme boost</span></div></div>`;
    (document.getElementById('ui') || document.body).appendChild(el);
    const targets = { c: 1200 + Math.random() * 4000, r: 8000 + Math.random() * 30000, l: 40000 + Math.random() * 160000 };
    const t0 = performance.now();
    const step = (now) => {
      if (!el.isConnected) return;
      const k = Math.min(1, (now - t0) / 2600); const e = 1 - Math.pow(1 - k, 3);
      el.querySelectorAll('[data-n]').forEach(i => { const v = targets[i.dataset.n] * e; i.textContent = v >= 1000 ? (v / 1000).toFixed(1) + 'K' : Math.round(v); });
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 500); }, 7000);
    el.onclick = () => el.remove();
  }
}
