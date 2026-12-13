// Worlds & Profiles: every nation lives in the cloud, so any browser can open, rename or switch worlds.
//   install(game)  adds "🌍 Worlds & Profiles" to the ⚙️ menu and exposes game.worlds.open()
//   worldPicker({currentId, onPlay, onNew, compact}) -> HTMLElement   (also used by the intro title screen)
import './worlds/worlds.css';
import * as cloud from '../core/cloud.js';
import { dateOf } from '../core/sim.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.round(n || 0).toLocaleString('en-US');
const FLAG = { thailand: '🇹🇭', brazil: '🇧🇷', greece: '🇬🇷', caribbean: '🏝️', polynesia: '🌺', baltic: '🇩🇰' };

function ago(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + ' min ago';
  if (s < 86400) return Math.floor(s / 3600) + ' h ago';
  return Math.floor(s / 86400) + ' days ago';
}

export function worldPicker({ currentId = null, onPlay, onNew, onRenamed, compact = false } = {}) {
  const root = document.createElement('div');
  root.className = 'wp' + (compact ? ' compact' : '');
  root.innerHTML = `<div class="wp-list"><div class="wp-msg">☁️ Loading nations from the cloud…</div></div>
    ${onNew ? '<button class="wp-new">📜 Found a new nation</button>' : ''}`;
  const list = root.querySelector('.wp-list');
  if (onNew) root.querySelector('.wp-new').onclick = () => onNew();

  const render = (rows) => {
    if (!rows.length) { list.innerHTML = '<div class="wp-msg">No nations in the cloud yet. Be the first founder!</div>'; return; }
    list.innerHTML = '';
    for (const w of rows) {
      const cur = w.id === currentId;
      let date = ''; try { date = dateOf(w.day || 0).label; } catch {}
      const row = document.createElement('div');
      row.className = 'wp-row' + (cur ? ' cur' : '');
      row.innerHTML = `<div class="wp-flag">${FLAG[w.location] || '🏳️'}</div>
        <div class="wp-main">
          <div class="wp-name"><span class="wp-n">${esc(w.name)}</span>${cur ? '<span class="wp-tag">PLAYING NOW</span>' : ''}</div>
          <div class="wp-sub">President ${esc(w.leader || 'August')} · ${fmt(w.pop)} citizens · ${esc(date)} · saved ${esc(ago(w.updated_at))}</div>
        </div>
        <div class="wp-acts">
          <button class="wp-b ren" title="Rename this nation">✏️</button>
          <button class="wp-b arch" title="Archive (hide from this list)">🗄️</button>
          ${cur ? '' : '<button class="wp-b play">▶ Play</button>'}
        </div>`;
      row.querySelector('.ren').onclick = (e) => { e.stopPropagation(); rename(row, w); };
      let armed = false;
      row.querySelector(".arch").onclick = async (e) => {
        e.stopPropagation();
        const b = e.currentTarget;
        if (cur) { b.title = 'You cannot archive the nation you are playing'; b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 500); return; }
        if (!armed) { armed = true; b.textContent = 'Archive?'; b.classList.add('warn'); setTimeout(() => { armed = false; b.textContent = '🗄️'; b.classList.remove('warn'); }, 3000); return; }
        b.disabled = true;
        if (await cloud.patchWorld(w.id, { hidden: true })) row.remove(); else { b.disabled = false; b.textContent = '⚠️'; }
      };
      const play = row.querySelector('.play');
      if (play) { play.onclick = (e) => { e.stopPropagation(); play.disabled = true; play.textContent = '…'; onPlay?.(w); }; row.ondblclick = () => play.click(); }
      list.appendChild(row);
    }
  };

  const rename = (row, w) => {
    const n = row.querySelector('.wp-name');
    if (n.querySelector('input')) return;
    const inp = document.createElement('input');
    inp.className = 'wp-in'; inp.maxLength = 60; inp.value = w.name;
    n.innerHTML = ''; n.appendChild(inp); inp.focus(); inp.select();
    let finished = false;
    const done = async (save) => {
      if (finished) return; finished = true;
      const v = inp.value.trim().slice(0, 60);
      if (save && v && v !== w.name) { w.name = v; await cloud.patchWorld(w.id, { name: v }); onRenamed?.(w); }
      n.innerHTML = `<span class="wp-n">${esc(w.name)}</span>${w.id === currentId ? '<span class="wp-tag">PLAYING NOW</span>' : ''}`;
    };
    inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); };
    inp.onblur = () => done(true);
  };

  cloud.listWorlds().then(render).catch((e) => {
    console.warn(e);
    list.innerHTML = '<div class="wp-msg">⚠️ The cloud is unreachable right now. Your current nation is still saved on this device.</div>';
  });
  return root;
}

export function install(game) {
  const api = {
    open() {
      const g = game;
      const body = document.createElement('div');
      body.className = 'wp-modal';
      const link = g.worldId ? `${location.origin}${location.pathname}?world=${encodeURIComponent(g.worldId)}` : '';
      body.innerHTML = `<p class="wp-intro">Every nation is saved in the cloud ☁️, so any browser can open any world. Switching saves the current one first, so nothing is ever lost.</p>
        <div class="wp-status">${g.worldId ? (g.cloudOk === false ? '⚠️ Last cloud save failed (kept on this device; retrying automatically).' : '✅ This nation is backed up to the cloud.') : ''}</div>`;
      const picker = worldPicker({
        currentId: g.worldId,
        onPlay: (w) => { g.emit('sfx', 'click'); g.leaveWorld(w.id); },
        onNew: () => { g.emit('sfx', 'click'); g.leaveWorld(null); },
        onRenamed: (w) => {
          if (w.id === g.worldId) { g.state.nation.name = w.name; g.emit('nationRenamed', w.name); g.ui?.syncTop?.(); g.save(true, { cloud: 'force' }); }
        },
      });
      body.appendChild(picker);
      if (link) {
        const share = document.createElement('div');
        share.className = 'wp-share';
        share.innerHTML = `<span>🔗 Link to this nation:</span><input readonly value="${esc(link)}"/><button class="wp-b">Copy</button>`;
        share.querySelector('button').onclick = async (e) => {
          const inp = share.querySelector('input'); inp.select();
          try { await navigator.clipboard.writeText(link); } catch { try { document.execCommand('copy'); } catch {} }
          e.currentTarget.textContent = 'Copied ✓';
        };
        body.appendChild(share);
      }
      g.save(true, { cloud: 'force' }); // make the list show the freshest numbers for this nation
      g.ui.openModal({ title: '🌍 Worlds & Profiles', el: body, width: 720, kind: 'worlds' });
    },
  };
  game.worlds = api;
  game.on('menuOpen', (el) => {
    if (!el) return;
    const b = document.createElement('button');
    b.className = 'btn wp-menu-btn';
    b.innerHTML = '🌍 Worlds & Profiles <small>switch, rename, share</small>';
    b.onclick = () => { game.ui.closeModal(); setTimeout(() => api.open(), 0); };
    el.prepend(b);
  });
  return api;
}
