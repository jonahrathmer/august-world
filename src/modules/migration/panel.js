// Immigration Office UI: modal with communities / recruitment / visas / festivals, the Welcome Party
// culture picker, and resident blurbs for the building inspector.
import { BUILDINGS } from '../../core/catalog.js';
import { MONTHS } from '../../core/constants.js';
import { RESIDENTS } from './data.js';
import css from './migration.css?inline';

export function injectCSS() {
  if (document.getElementById('mig-css')) return;
  const s = document.createElement('style'); s.id = 'mig-css'; s.textContent = css; document.head.appendChild(s);
}

const hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0');
const fmt = (n) => Math.round(n).toLocaleString();
const money = (n) => '₳' + Math.round(n).toLocaleString();

export function openPanel(M, tab) {
  const g = M.game;
  M.tab = tab || M.tab || 'people';
  g.ui.openModal({ title: '🛂 Immigration Office', width: 820, kind: 'migration', onClose: () => { clearInterval(M.statusTimer); M.statusTimer = null; } });
  renderPanel(M, true);
  clearInterval(M.statusTimer);
  M.statusTick = 0;
  M.statusTimer = setInterval(() => rotateStatus(M), 3200);
}

function rotateStatus(M) {
  const g = M.game; if (g.ui.modalKind !== 'migration') { clearInterval(M.statusTimer); return; }
  M.statusTick++;
  g.ui.modalWrap.querySelectorAll('.mig-status[data-c]').forEach((el, k) => {
    const lines = M.STATUS[el.dataset.c]; if (!lines) return;
    el.classList.add('flip');
    setTimeout(() => { el.textContent = lines[(M.statusTick + k * 3) % lines.length]; el.classList.remove('flip'); }, 180);
  });
}

export function renderPanel(M, first) {
  const g = M.game, s = g.state, m = M.st;
  const body = g.ui.modalWrap.querySelector('.modal-body'); if (!body) return;
  const scroll = body.querySelector('.mig-tabbody')?.scrollTop || 0;
  const tot = M.totals(); const div = M.diversity(); const pend = M.pendingTotal();
  const ring = (v) => { const C = 2 * Math.PI * 26; return `<svg viewBox="0 0 64 64" class="mig-ring"><circle cx="32" cy="32" r="26" class="bg"/><circle cx="32" cy="32" r="26" class="fg" stroke-dasharray="${C * v / 100} ${C}"/></svg>`; };
  const divLabel = div > 80 ? 'Glorious melting pot' : div > 60 ? 'Very cosmopolitan' : div > 40 ? 'Getting spicy' : div > 20 ? 'A few new flavours' : 'Mostly founders';
  const fest = m.festival ? M.FESTIVALS.find(f => f.id === m.festival.id) : null;
  body.innerHTML = `<div class="mig">
    <div class="mig-head">
      <div class="mig-tile big"><div class="mig-ringwrap">${ring(div)}<b>${div}</b></div><div><small>MELTING-POT INDEX</small><h3>${divLabel}</h3><span class="hint">${Object.values(m.comm).filter(v => v >= 1).length} communities in the republic</span></div></div>
      <div class="mig-tile"><small>CITIZENS</small><h3>${fmt(tot)}</h3><span class="hint">${fmt(m.yearArrivals)} newcomers this year</span></div>
      <div class="mig-tile"><small>ARRIVING</small><h3>${fmt(pend)}</h3><span class="hint">${pend ? 'waiting for housing (zone more homes!)' : 'everyone has a home'}</span></div>
      <div class="mig-tile"><small>${fest ? 'FESTIVAL' : 'NEXT WAVE'}</small><h3>${fest ? fest.icon + ' ' + fest.name : M.arrival ? '🚢 arriving now' : m.firstWaveDone ? `in ~${Math.max(1, m.nextWaveDay - s.day)} days` : 'soon…'}</h3><span class="hint">${m.waves} waves so far</span></div>
    </div>
    <div class="mig-tabs">${[['people', '👥 Communities'], ['recruit', '📢 Recruit abroad'], ['visa', '🛂 Visa policy'], ['fest', `🎉 Festivals & requests${m.request ? ' <i class="dot"></i>' : ''}`]].map(([id, n]) => `<button data-tab="${id}" class="${M.tab === id ? 'on' : ''}">${n}</button>`).join('')}</div>
    <div class="mig-tabbody">${tabHTML(M)}</div>
  </div>`;
  const tb = body.querySelector('.mig-tabbody'); if (!first) tb.scrollTop = scroll;
  body.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { M.tab = b.dataset.tab; g.emit('sfx', 'click'); renderPanel(M, true); });
  body.onclick = (e) => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    const act = a.dataset.act, id = a.dataset.id;
    if (act === 'invite') { g.ui.closeModal(); startInvite(M, id); }
    if (act === 'campaign') { if (M.runCampaign(id)) renderPanel(M); }
    if (act === 'visa') { M.toggleVisa(id); renderPanel(M); }
    if (act === 'build') { g.ui.closeModal(); g.tools.setTool('build:' + id); g.notify(`Place a ${BUILDINGS[id].name} to keep everyone happy`, 'info'); }
    if (act === 'party') { g.ui.closeModal(); openPicker(M); }
  };
}

function tabHTML(M) {
  const g = M.game, s = g.state, m = M.st;
  if (M.tab === 'people') {
    const tot = Math.max(1, M.totals());
    const rows = M.ALL.map(c => ({ c, n: m.comm[c.id] || 0, p: m.pending[c.id] || 0 })).sort((a, b) => (b.n + b.p) - (a.n + a.p));
    const present = rows.filter(r => r.n >= 0.5 || r.p >= 0.5), absent = rows.filter(r => r.n < 0.5 && r.p < 0.5);
    const tick = M.statusTick || 0;
    return `<div class="mig-list">${present.map((r, k) => {
      const mood = M.moodOf(r.c.id); const col = hex(r.c.palette?.accent?.[0] ?? 0xe8b931); const share = r.n / tot * 100;
      const lines = M.STATUS[r.c.id] || [''];
      return `<div class="mig-row">
        <div class="mig-flag">${r.c.flag}</div>
        <div class="mig-name"><b>${r.c.id === 'founders' ? r.c.name : r.c.demonym}</b><small>${r.c.district || ''}</small></div>
        <div class="mig-mid"><div class="mig-bar"><i style="width:${Math.max(1.5, share).toFixed(1)}%;background:${col}"></i></div>
          <div class="mig-status" data-c="${r.c.id}">${lines[(tick + k * 3) % lines.length]}</div></div>
        <div class="mig-num"><b>${fmt(r.n)}</b><small>${share.toFixed(1)}%${r.p >= 1 ? ` · +${fmt(r.p)} arriving` : ''}</small></div>
        <div class="mig-mood" title="Mood ${Math.round(mood)}%">${M.moodEmoji(mood)}<small>${Math.round(mood)}%</small></div>
        ${r.c.id !== 'founders' ? `<button class="mig-mini" data-act="invite" data-id="${r.c.id}" title="Throw a Welcome Party">🎉</button>` : '<span class="mig-mini ghost"></span>'}
      </div>`;
    }).join('')}</div>
    ${absent.length ? `<div class="mig-sub">Not here yet — throw a 🎉 Welcome Party or advertise abroad</div><div class="mig-chips">${absent.map(r => `<button class="mig-chip" data-act="invite" data-id="${r.c.id}">${r.c.flag} ${r.c.demonym}</button>`).join('')}</div>` : ''}`;
  }
  if (M.tab === 'recruit') {
    const cost = M.campaignCost();
    return `<p class="hint">Rent billboards abroad. Each campaign boosts that community's attraction for 90 days and sends an arrival wave within ~2 weeks. Cost: <b>${money(cost)}</b> each.</p>
    <div class="mig-grid">${M.CAMPAIGNS.map(c => {
      const cu = M.BY_ID[c.culture]; const cd = M.campaignCooldown(c.id); const col = hex(cu.palette?.accent?.[0] ?? 0xe8b931);
      return `<button class="mig-card ${cd ? 'cool' : ''}" data-act="campaign" data-id="${c.id}" style="--acc:${col}">
        <div class="mig-card-top"><span class="f">${cu.flag}</span><span><b>Advertise in ${c.city}</b><small>${cu.demonym}</small></span></div>
        <div class="mig-slogan">${c.slogan}</div>
        <div class="mig-card-foot">${cd ? `⏳ billboard up · ${cd} days` : `📢 ${money(cost)}`}</div>
      </button>`;
    }).join('')}</div>`;
  }
  if (M.tab === 'visa') {
    return `<p class="hint">Visa policies stack. Costs are charged monthly in the budget. Each policy attracts different communities.</p>
    <div class="mig-visas">${M.VISAS.map(v => {
      const on = !!m.visas[v.id];
      const likes = Object.keys(v.likes).map(k => k === '*' ? '🌍 everyone' : M.BY_ID[k]?.flag).join(' ');
      const fx = Object.entries(v.mod).map(([k, val]) => `<span class="${val >= 0 ? 'pos' : 'neg'}">${({ rDemand: '🏠 Res demand', cDemand: '🏬 Com demand', iDemand: '🏭 Ind demand', tourism: '📸 Tourism', happiness: '😊 Happiness', freedom: '🗽 Freedom' })[k] || k} ${val > 0 ? '+' : ''}${val}</span>`).join('');
      return `<div class="mig-visa ${on ? 'on' : ''}">
        <div class="ic">${v.icon}</div>
        <div class="tx"><b>${v.name}${v.id === 'taxrefugee' ? ' <em class="fav">August\'s favourite</em>' : ''}</b><p>${v.desc}</p><div class="fx">${fx}<span>${v.monthly ? (v.monthly > 0 ? `<span class="pos">+${money(v.monthly)}/mo</span>` : `<span class="neg">${money(v.monthly)}/mo</span>`) : v.perArrival ? `<span class="pos">+${money(v.perArrival)} per arrival</span>` : ''}</span><span class="likes">Attracts ${likes}</span></div></div>
        <button class="mig-toggle ${on ? 'on' : ''}" data-act="visa" data-id="${v.id}"><i></i></button>
      </div>`;
    }).join('')}</div>`;
  }
  // festivals & requests
  const r = m.request; const day = s.day; const month = Math.floor(day / 30) % 12;
  const reqHTML = r ? (() => {
    const cu = M.BY_ID[r.culture]; const left = Math.max(0, r.until - day); const prog = 1 - left / Math.max(1, r.until - r.since);
    return `<div class="mig-req"><div class="mig-req-h">${cu.flag} <b>Request from the ${cu.demonym}</b><span class="hint">${left} days left · reward ${money(r.reward)}</span></div>
      <p>“${r.text}”</p><div class="mig-bar thin"><i style="width:${(prog * 100).toFixed(0)}%;background:linear-gradient(90deg,#4ade80,#f87171)"></i></div>
      <div class="mig-req-b">${r.need.map(id => `<button class="btn gold" data-act="build" data-id="${id}">${BUILDINGS[id].icon || '🏗️'} Build ${BUILDINGS[id].name}</button>`).join('')}</div></div>`;
  })() : `<div class="mig-req empty">📭 No pending requests. Communities will tell you what they want. Loudly.</div>`;
  const fest = m.festival ? M.FESTIVALS.find(f => f.id === m.festival.id) : null;
  return `${reqHTML}
    ${fest ? `<div class="mig-now">${fest.icon} <b>${fest.name}</b> is happening now! <span class="hint">until day ${m.festival.until}</span></div>` : ''}
    <div class="mig-sub">Festival calendar — celebrated when the community is big enough (biggest community wins the month)</div>
    <div class="mig-cal">${MONTHS.map((mn, k) => {
      const fs = M.FESTIVALS.filter(f => f.month === k);
      return `<div class="mig-month ${k === month ? 'now' : ''}"><small>${mn}</small>${fs.map(f => { const cu = M.BY_ID[f.culture]; const ok = (m.comm[f.culture] || 0) >= 12; return `<div class="mig-fest ${ok ? 'ok' : ''}" title="${f.text.replace(/"/g, '&quot;')}">${f.icon} ${f.name}<em>${cu.flag}</em></div>`; }).join('') || '<div class="mig-fest none">—</div>'}</div>`;
    }).join('')}</div>`;
}

export function startInvite(M, id) {
  const g = M.game; const c = M.BY_ID[id]; if (!c) return;
  g.tools.setTool('mod:invite:' + id);
  g.notify(`🎉 Click near homes to throw a ${c.demonym} Welcome Party (${money(M.inviteCost())})`, 'info');
}

export function openPicker(M) {
  const g = M.game;
  const html = `<div class="mig-pick"><p class="hint">Who's invited? They'll settle near where you throw the party, and nearby homes expand. Cost: <b>${money(M.inviteCost())}</b></p>
    <div class="mig-pick-grid">${M.ALL.filter(c => c.id !== 'founders').map(c => `<button data-id="${c.id}" style="--acc:${hex(c.palette?.accent?.[0] ?? 0xe8b931)}"><span class="f">${c.flag}</span><b>${c.demonym}</b><small>${c.perk || ''}</small></button>`).join('')}</div></div>`;
  const md = g.ui.openModal({ title: '🎉 Welcome Party — invite a community', width: 760, html, kind: 'mig-picker' });
  md.el.querySelectorAll('[data-id]').forEach(b => b.onclick = () => { g.emit('sfx', 'click'); g.ui.closeModal(); startInvite(M, b.dataset.id); });
}

// deterministic resident blurbs for homes
export function residentSection(M, b) {
  if (!b || b.type !== 'res' || b.abandoned) return null;
  const m = M.st; if (!m) return null;
  let seed = (b.id * 2654435761 + b.variant * 97) >>> 0;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const tot = M.totals();
  const pickShare = () => {
    if (tot < 1) return 'founders';
    let r = rand() * tot; for (const c of M.ALL) { r -= m.comm[c.id] || 0; if (r <= 0) return c.id; } return 'founders';
  };
  const dc = M.districtCultureAt(b.x, b.y);
  const entries = b.level === 1 ? 1 : b.level === 2 ? 2 : 3;
  const out = []; const used = new Set();
  for (let k = 0; k < entries; k++) {
    const cid = dc && rand() < 0.75 ? dc : pickShare();
    const R = RESIDENTS[cid] || RESIDENTS.founders; const cu = M.BY_ID[cid] || M.BY_ID.founders;
    const job = R.jobs[(rand() * R.jobs.length) | 0];
    if (rand() < 0.25) out.push(`<li><span>${cu.flag}</span><div><b>${R.single[(rand() * R.single.length) | 0]}</b> — ${job.replace(/^(run|have|are|own|cook|build|teach|sell|make|tend|deliver|enforce|sort|reserve|brew|drive|tip|fly|cycle|light|eat|play|judge|argue|grow|guard|pickle|think|insist|fix|organise|ask|remember|collect|campaign|import|lead|drink|clean|bow|apologise|practise|host|operate|added|built|turned|filed|air-condition|park|coach|are)\b/, (w) => singular(w))}</div></li>`);
    else { const size = 2 + ((rand() * 5) | 0); let fam = R.fam[(rand() * R.fam.length) | 0]; for (let t = 0; t < 5 && used.has(fam); t++) fam = R.fam[(rand() * R.fam.length) | 0]; used.add(fam); out.push(`<li><span>${cu.flag}</span><div><b>The ${fam} family</b> (${size}) — ${job}</div></li>`); }
  }
  const more = b.level === 3 ? `<li class="more">…and ${20 + ((rand() * 40) | 0)} more households arguing about the lift</li>` : b.level === 2 ? `<li class="more">…plus ${3 + ((rand() * 6) | 0)} more flats</li>` : '';
  return `<div class="mig-res"><h4>🏠 Who lives here</h4><ul>${out.join('')}${more}</ul></div>`;
}
function singular(w) {
  const map = { built: 'built', have: 'has', are: 'is', do: 'does', fix: 'fixes', teach: 'teaches', guard: 'guards', apologise: 'apologises', practise: 'practises', organise: 'organises' };
  if (map[w]) return map[w];
  if (/(s|sh|ch|x)$/.test(w)) return w + 'es';
  if (/(ed)$/.test(w)) return w;
  if (/[^aeiou]y$/.test(w)) return w.slice(0, -1) + 'ies';
  return w + 's';
}
