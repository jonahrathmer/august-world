// DISTRICTS & CULTURE — paint ethnic neighbourhoods (Chinatown, Little Bangkok, Little Moscow...),
// restyle grown buildings with culture architecture (ZONE_STYLES), decorate their streets, and
// build culture shops & landmarks that must stand inside their district.
//
// Public API (game.districts): cultureAt(x,y) -> id|'' · tileCounts() -> {id:n} · CULTURES ·
//   paint(x0,y0,x1,y1,id|'') · districtName(id) · clusters()
// Persisted: game.state.mods.districts = { v:1, grid: base64(Uint8Array N*N; 0 = none, 1+index = culture) }
import * as THREE from 'three';
import { N, T, LAND_H, idx, inBounds } from '../core/constants.js';
import { BUILDINGS } from '../core/catalog.js';
import { CULTURES, CULTURE_BY_ID } from './cultures.js';
import './districts/styles.js';
import { StreetDecor } from './districts/streets.js';
import { SHOP_IDS, SHOPS_BY_CULTURE } from './districts/shops.js';

export const PAINT_COST = 2; // ₳ per tile
const IDX = Object.fromEntries(CULTURES.map((c, i) => [c.id, i + 1]));

function b64encode(u8) {
  let s = ''; const CH = 0x8000;
  for (let i = 0; i < u8.length; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
  return btoa(s);
}
function b64decode(str, len) {
  const out = new Uint8Array(len);
  try { const s = atob(str); for (let i = 0; i < Math.min(len, s.length); i++) out[i] = s.charCodeAt(i); } catch (e) { console.warn('districts: bad save grid', e); }
  return out;
}

const CSS = `
.dist-labels { position: fixed; inset: 0; pointer-events: none; z-index: 4; }
.dist-label { position: absolute; transform: translate(-50%, -50%); padding: 5px 12px 5px 9px; border-radius: 999px;
  font: 800 13px var(--sans, Inter, sans-serif); letter-spacing: .02em; color: #fff; white-space: nowrap;
  background: rgba(10,14,28,.72); border: 1.5px solid var(--dc, #e8b931); box-shadow: 0 6px 22px rgba(0,0,0,.35), 0 0 18px color-mix(in srgb, var(--dc) 45%, transparent);
  backdrop-filter: blur(6px); transition: opacity .25s; }
.dist-label i { font-style: normal; margin-right: 6px; }
.dist-label small { opacity: .7; font-weight: 600; margin-left: 6px; }
.cult-tabs { display: flex; flex-wrap: wrap; gap: 4px; margin: 0 4px 8px; max-width: 860px; }
.cult-tabs button { border: 1px solid var(--line, rgba(255,255,255,.15)); background: rgba(255,255,255,.05); color: #e9eef7; border-radius: 999px;
  padding: 4px 10px 4px 7px; font: 700 11.5px var(--sans, Inter, sans-serif); cursor: pointer; transition: all .15s; display: flex; align-items: center; gap: 5px; }
.cult-tabs button:hover { background: rgba(255,255,255,.14); }
.cult-tabs button.on { background: color-mix(in srgb, var(--dc) 30%, transparent); border-color: var(--dc); box-shadow: 0 0 12px color-mix(in srgb, var(--dc) 40%, transparent); }
.cult-tabs button em { font-style: normal; font-size: 14px; }
.cult-tabs button b { font-weight: 800; color: var(--gold2, #ffd76a); font-size: 10px; }
.cult-blurb { margin: -2px 6px 8px; font-size: 11.5px; color: #cdd5e3; max-width: 820px; line-height: 1.35; }
.cult-blurb b { color: var(--gold2, #ffd76a); }
.bcard.dist-paint { border-color: var(--dc); background: linear-gradient(160deg, color-mix(in srgb, var(--dc) 28%, transparent), rgba(255,255,255,.04)); }
.ins-district { margin: 8px 0 4px; padding: 8px 10px; border-radius: 10px; background: color-mix(in srgb, var(--dc) 18%, rgba(255,255,255,.04)); border: 1px solid color-mix(in srgb, var(--dc) 60%, transparent); font-size: 12px; line-height: 1.4; }
.ins-district b { font-size: 13px; }
`;

export function install(game) {
  const st = { grid: new Uint8Array(N * N), clusters: [], counts: {} };
  const cultureAt = (x, y) => { if (!inBounds(x, y)) return ''; const v = st.grid[idx(x, y)]; return v ? CULTURES[v - 1].id : ''; };

  // ---------------- persistence ----------------
  function save() { (game.state.mods || (game.state.mods = {})).districts = { v: 1, grid: b64encode(st.grid) }; }
  function load() {
    const d = game.state?.mods?.districts;
    st.grid = d && d.grid ? b64decode(d.grid, N * N) : new Uint8Array(N * N);
    recount();
  }
  function recount() {
    const counts = {}; for (const c of CULTURES) counts[c.id] = 0;
    for (let i = 0; i < N * N; i++) { const v = st.grid[i]; if (v && CULTURES[v - 1]) counts[CULTURES[v - 1].id]++; }
    st.counts = counts;
    computeClusters();
  }
  function computeClusters() {
    const seen = new Uint8Array(N * N), out = [], stack = [];
    for (let i0 = 0; i0 < N * N; i0++) {
      const v = st.grid[i0]; if (!v || seen[i0]) continue;
      let n = 0, sx = 0, sy = 0; stack.push(i0); seen[i0] = 1;
      while (stack.length) {
        const i = stack.pop(); const x = i % N, y = (i / N) | 0; n++; sx += x; sy += y;
        for (const j of [i - 1, i + 1, i - N, i + N]) { if (j < 0 || j >= N * N || seen[j] || st.grid[j] !== v) continue; if (Math.abs((j % N) - x) > 1) continue; seen[j] = 1; stack.push(j); }
      }
      out.push({ id: CULTURES[v - 1].id, n, x: sx / n + 0.5, y: sy / n + 0.5 });
    }
    out.sort((a, b) => b.n - a.n);
    st.clusters = out;
  }

  // ---------------- core API ----------------
  game.styleAt = (b) => (b ? cultureAt(b.x, b.y) : '');
  const paintable = (x, y) => {
    if (!inBounds(x, y)) return false;
    const w = game.world, i = idx(x, y);
    return w.owned[i] === 1 && w.terrain[i] !== T.WATER && w.terrain[i] !== T.MOUNTAIN;
  };
  function paint(x0, y0, x1, y1, id, opts = {}) {
    const v = id ? IDX[id] : 0; if (id && !v) return { ok: false, why: 'Unknown culture' };
    const [ax, bx] = [Math.min(x0, x1), Math.max(x0, x1)], [ay, by] = [Math.min(y0, y1), Math.max(y0, y1)];
    const tiles = [];
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) if (paintable(x, y) && st.grid[idx(x, y)] !== v) tiles.push(idx(x, y));
    if (!tiles.length) return { ok: false, why: id ? 'Already part of this district' : 'Nothing to clear' };
    let n = tiles.length;
    const cost = id && !opts.free ? n * PAINT_COST : 0;
    if (cost && !game.sim.canAfford(cost)) {
      n = Math.floor((game.state.money || 0) / PAINT_COST);
      if (n <= 0) return { ok: false, why: 'Not enough ₳ for the lantern budget' };
      tiles.length = n;
    }
    if (cost) game.sim.spend(n * PAINT_COST, 'districts');
    const wasEmpty = id ? !st.counts[id] : false;
    for (const i of tiles) st.grid[i] = v;
    recount(); save();
    game.city.markRect(ax, ay, bx - ax + 1, by - ay + 1);
    streets.markDirty(); overlay.refresh();
    game.emit('districtsChanged', { id, x: ax, y: ay, w: bx - ax + 1, h: by - ay + 1, n });
    if (!opts.silent) {
      if (id) {
        const c = CULTURE_BY_ID[id];
        if (wasEmpty) {
          game.notify(c.welcome || `${c.district} founded!`, 'good', { icon: c.icon, duration: 6000 });
          game.emit('fx', { type: 'confetti', x: (ax + bx) / 2, y: (ay + by) / 2 });
          game.emit('sfx', 'fanfare');
        } else { game.notify(`${c.icon} ${c.district} +${n} tiles (₳${(n * PAINT_COST).toLocaleString()})`, 'info', { duration: 2200 }); game.emit('sfx', 'zone'); }
      } else { game.notify(`🧽 Cleared ${n} district tiles`, 'info', { duration: 2000 }); game.emit('sfx', 'bulldoze'); }
    }
    return { ok: true, n, cost: id ? n * PAINT_COST : 0 };
  }

  // ---------------- street decorations ----------------
  const streets = new StreetDecor(game, cultureAt);
  game.on('roadsChanged', () => streets.markDirty());
  game.on('tilesChanged', () => streets.markDirty());

  // ---------------- overlay (district map while painting) ----------------
  const overlay = makeOverlay(game, st);

  // ---------------- labels ----------------
  if (!document.getElementById('districts-css')) { const s = document.createElement('style'); s.id = 'districts-css'; s.textContent = CSS; document.head.appendChild(s); }
  const labelWrap = document.createElement('div'); labelWrap.className = 'dist-labels'; document.body.appendChild(labelWrap);
  let labelEls = [];
  function rebuildLabels() {
    labelWrap.innerHTML = ''; labelEls = [];
    const shown = st.clusters.filter(c => c.n >= 3).slice(0, 24);
    for (const c of shown) {
      const cu = CULTURE_BY_ID[c.id];
      const el = document.createElement('div'); el.className = 'dist-label';
      el.style.setProperty('--dc', '#' + cu.color.toString(16).padStart(6, '0'));
      el.innerHTML = `<i>${cu.icon}</i>${cu.district}<small>${c.n}</small>`;
      labelWrap.appendChild(el); labelEls.push({ el, c });
    }
  }
  const isDistrictTool = () => (game.tools?.tool || '').startsWith('mod:district');
  game.on('tool', (t) => {
    const on = (t || '').startsWith('mod:district');
    overlay.setVisible(on);
    if (on) rebuildLabels(); else { labelWrap.innerHTML = ''; labelEls = []; }
  });
  game.on('districtsChanged', () => { if (isDistrictTool()) rebuildLabels(); });

  game.gfx.updaters.add((dt) => {
    streets.update(dt);
    overlay.update(dt);
    if (labelEls.length) {
      for (const { el, c } of labelEls) {
        const p = game.gfx.worldToScreen(c.x, LAND_H + 0.8, c.y);
        if (!p.visible) { el.style.display = 'none'; continue; }
        el.style.display = 'block'; el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
      }
    }
  });

  // ---------------- the paint tool ----------------
  game.tools.registerTool('mod:district', {
    rect: true,
    tileOk: (x, y) => paintable(x, y),
    color: (arg) => (arg && CULTURE_BY_ID[arg] ? CULTURE_BY_ID[arg].color : 0xdddddd),
    label: (count, arg) => {
      const h = game.tools.hover; const here = h ? cultureAt(h.x, h.y) : '';
      const hereTxt = here ? `  ·  📍 ${CULTURE_BY_ID[here].icon} ${CULTURE_BY_ID[here].district}` : '';
      if (!arg || !CULTURE_BY_ID[arg]) return `🧽 Clear district · ${count} tiles${hereTxt}`;
      const c = CULTURE_BY_ID[arg];
      return `${c.icon} ${c.district} · ${count} tiles · ₳${(count * PAINT_COST).toLocaleString()}${hereTxt}`;
    },
    apply: (tiles, a, b, arg) => {
      const id = arg && CULTURE_BY_ID[arg] ? arg : '';
      if (!a || !b) return { ok: false };
      const r = paint(a.x, a.y, b.x, b.y, id);
      return r.ok ? { ok: true } : { ok: false, why: r.why };
    },
  });

  // ---------------- flyout cards ----------------
  game.ui.addFlyoutItem('culture', { id: 'district-clear', name: 'Clear District', icon: '🧽', desc: 'Un-paint a district. The lanterns go back in the box. Free.', cost: 'Free', size: 'drag', tool: 'mod:district:none' });
  for (const c of CULTURES) {
    const shops = (SHOPS_BY_CULTURE[c.id] || []).map(d => d.icon + ' ' + d.name).join(', ');
    game.ui.addFlyoutItem('culture', {
      id: 'district-' + c.id, name: c.district, icon: c.icon, cost: `₳${PAINT_COST}/tile`, size: 'drag to paint',
      desc: `<b>Paint the ${c.district} district.</b> ${c.tagline || ''}<br><br>🏗️ Homes & shops grown here get ${c.name} architecture.<br>🛍️ Unlocks: ${shops || '—'}<br>✈️ Attracts ${c.demonym}. ${c.perk || ''}`,
      tool: 'mod:district:' + c.id,
    });
  }
  enhanceFlyout(game, st);

  // ---------------- district requirement for culture shops ----------------
  installPlacementRule(game, cultureAt);

  // ---------------- inspector ----------------
  game.ui.addPanelSection?.((b, ins) => {
    const x = b ? b.x : ins?.x, y = b ? b.y : ins?.y;
    const id = cultureAt(x, y); if (!id) return null;
    const c = CULTURE_BY_ID[id], def = b ? BUILDINGS[b.type] : null;
    const col = '#' + c.color.toString(16).padStart(6, '0');
    const extra = def?.grown ? `<br><small>${c.name} style ${['', 'home', 'shop', 'workshop'][def.zone] || 'building'}. ${c.perk || ''}</small>` : `<br><small>${c.tagline || ''}</small>`;
    return `<div class="ins-district" style="--dc:${col}"><b>${c.icon} ${c.district}</b>${extra}</div>`;
  });

  // ---------------- lifecycle ----------------
  const reload = () => { load(); installPlacementRule(game, cultureAt); game.city.markRect(0, 0, N, N); streets.markDirty(); overlay.refresh(); };
  game.on('stateLoaded', reload);
  game.on('gameStarted', () => { if (!game.state.mods?.districts) { st.grid = new Uint8Array(N * N); recount(); save(); } else load(); streets.markDirty(); overlay.refresh(); });
  game.on('beforeSave', () => save());
  load();

  const api = {
    CULTURES, CULTURE_BY_ID, PAINT_COST, SHOP_IDS, SHOPS_BY_CULTURE,
    cultureAt,
    tileCounts: () => ({ ...st.counts }),
    clusters: () => st.clusters.map(c => ({ ...c })),
    districtName: (id) => CULTURE_BY_ID[id]?.district || '',
    paint: (x0, y0, x1, y1, id, opts) => paint(x0, y0, x1, y1, id || '', opts),
    streetStats: () => streets.stats(),
    _streets: streets, _overlay: overlay,
  };
  game.districts = api;
  return api;
}

// ---------------------------------------------------------------------------
// Overlay: one transparent plane over the map, coloured per tile from a 128x128 DataTexture.
// Fill + glowing borders between different districts + animated diagonal stripes on the hovered culture.
// ---------------------------------------------------------------------------
function makeOverlay(game, st) {
  const data = new Uint8Array(N * N * 4);
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uMap: { value: tex }, uTime: game.gfx.uniforms.uTime, uSel: { value: new THREE.Color(0xffffff) }, uHasSel: { value: 0 } },
    vertexShader: `varying vec2 vW; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `
      uniform sampler2D uMap; uniform float uTime; uniform vec3 uSel; uniform float uHasSel; varying vec2 vW;
      vec4 at(vec2 t){ if (t.x < 0.0 || t.y < 0.0 || t.x > ${N - 1}.0 || t.y > ${N - 1}.0) return vec4(0.0); return texture2D(uMap, (t + 0.5) / ${N}.0); }
      void main(){
        vec2 tile = floor(vW); vec2 f = fract(vW);
        vec4 c = at(tile);
        float e = 0.0; float bw = 0.09;
        vec4 l = at(tile + vec2(-1.0, 0.0)), r = at(tile + vec2(1.0, 0.0)), d = at(tile + vec2(0.0, -1.0)), u = at(tile + vec2(0.0, 1.0));
        if (f.x < bw && distance(l, c) > 0.01) e = 1.0;
        if (f.x > 1.0 - bw && distance(r, c) > 0.01) e = 1.0;
        if (f.y < bw && distance(d, c) > 0.01) e = 1.0;
        if (f.y > 1.0 - bw && distance(u, c) > 0.01) e = 1.0;
        if (c.a < 0.01) discard;
        float stripe = step(0.5, fract((vW.x + vW.y) * 1.6 - uTime * 0.6));
        float sel = uHasSel * (1.0 - step(0.06, distance(c.rgb, uSel)));
        float a = 0.30 + stripe * 0.10 + sel * 0.12 + e * 0.55;
        vec3 col = mix(c.rgb, vec3(1.0), e * 0.35);
        gl_FragColor = vec4(col * (1.0 + sel * 0.25), a);
      }`,
  });
  const geo = new THREE.PlaneGeometry(N, N); geo.rotateX(-Math.PI / 2); geo.translate(N / 2, 0, N / 2);
  const mesh = new THREE.Mesh(geo, mat); mesh.position.y = LAND_H + 0.05; mesh.renderOrder = 4; mesh.visible = false; mesh.frustumCulled = false;
  game.gfx.scene.add(mesh);
  const col = new THREE.Color();
  function refresh() {
    for (let i = 0; i < N * N; i++) {
      const v = st.grid[i];
      if (!v) { data[i * 4 + 3] = 0; continue; }
      col.setHex(CULTURES[v - 1].color);
      data[i * 4] = col.r * 255; data[i * 4 + 1] = col.g * 255; data[i * 4 + 2] = col.b * 255; data[i * 4 + 3] = 255;
    }
    tex.needsUpdate = true;
  }
  refresh();
  return {
    mesh, refresh,
    setVisible(v) { mesh.visible = v; },
    update() {
      if (!mesh.visible) return;
      const arg = game.tools?.toolArg; const c = arg && CULTURE_BY_ID[arg];
      if (c) { mat.uniforms.uSel.value.setHex(c.color); mat.uniforms.uHasSel.value = 1; } else mat.uniforms.uHasSel.value = 0;
    },
  };
}

// ---------------------------------------------------------------------------
// Culture shops must be built inside (or touching) their district. We wrap world.canPlace so both the
// build preview (red ghost + reason) and sim.placeBuilding enforce it. Programmatic placements with
// {free} / {ignoreOwnership} / {ignoreDistrict} bypass the rule.
// ---------------------------------------------------------------------------
function installPlacementRule(game, cultureAt) {
  const w = game.world, sim = game.sim;
  if (!w || !sim) return;
  let ctx; // undefined = infer from active tool, null = no rule, def = check this def
  if (!sim.placeBuilding.__districts) {
    const orig = sim.placeBuilding;
    const wrapped = function (type, x, y, opts = {}) {
      const def = BUILDINGS[type];
      ctx = (opts.free || opts.ignoreOwnership || opts.ignoreDistrict) ? null : (def || null);
      try { return orig.call(this, type, x, y, opts); } finally { ctx = undefined; }
    };
    wrapped.__districts = true; sim.placeBuilding = wrapped;
  }
  if (!w.canPlace.__districts) {
    const orig = w.canPlace;
    const wrapped = function (x, y, bw, bh, opts = {}) {
      const r = orig.call(this, x, y, bw, bh, opts);
      if (!r || !r.ok || opts.ignoreOwnership || opts.ignoreDistrict) return r;
      let def = ctx;
      if (def === undefined) { const t = game.tools?.tool || ''; def = t.startsWith('build:') ? BUILDINGS[t.slice(6)] : null; }
      if (!def || !def.culture || def.size[0] !== bw || def.size[1] !== bh) return r;
      for (let yy = y - 1; yy <= y + bh; yy++) for (let xx = x - 1; xx <= x + bw; xx++) {
        const corner = (xx === x - 1 || xx === x + bw) && (yy === y - 1 || yy === y + bh);
        if (!corner && cultureAt(xx, yy) === def.culture) return r;
      }
      const c = CULTURE_BY_ID[def.culture];
      return { ok: false, why: `Must be built in ${c.district} — paint the district first! ${c.icon}` };
    };
    wrapped.__districts = true; w.canPlace = wrapped;
  }
}

// ---------------------------------------------------------------------------
// Culture flyout: group the ~60 cards into culture tabs (paint card + that culture's shops).
// ---------------------------------------------------------------------------
function enhanceFlyout(game, st) {
  const ui = game.ui; if (!ui || typeof ui.toggleFlyout !== 'function' || ui.toggleFlyout.__districts) return;
  const orig = ui.toggleFlyout;
  let current = CULTURES[0].id;
  const nameToCulture = new Map();
  for (const c of CULTURES) { nameToCulture.set(c.district, c.id); for (const d of SHOPS_BY_CULTURE[c.id] || []) nameToCulture.set(d.name, c.id); }
  const wrapped = function (cat) {
    const r = orig.call(this, cat);
    try {
      if (cat === 'culture' && this.openCat === 'culture') decorate.call(this);
      else this.flyout?.querySelector('.cult-tabs')?.remove();
    } catch (e) { console.warn('districts flyout', e); }
    return r;
  };
  function decorate() {
    const fly = this.flyout; const list = fly.querySelector('.fly-items'); if (!list) return;
    fly.querySelector('.cult-tabs')?.remove(); fly.querySelector('.cult-blurb')?.remove();
    const cards = [...list.children];
    const tagged = cards.map(el => { const nm = el.querySelector('.bname')?.textContent?.trim() || ''; return { el, nm, cid: nameToCulture.get(nm) || '' }; });
    for (const t of tagged) if (t.cid && t.nm === CULTURE_BY_ID[t.cid].district) { t.el.classList.add('dist-paint'); t.el.style.setProperty('--dc', '#' + CULTURE_BY_ID[t.cid].color.toString(16).padStart(6, '0')); }
    const tabs = document.createElement('div'); tabs.className = 'cult-tabs';
    const blurb = document.createElement('div'); blurb.className = 'cult-blurb';
    const show = (cid) => {
      current = cid;
      for (const t of tagged) t.el.style.display = !t.cid || t.cid === cid ? '' : 'none';
      tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.c === cid));
      const c = CULTURE_BY_ID[cid];
      blurb.innerHTML = `<b>${c.icon} ${c.district}</b> — ${c.tagline || ''}`;
      const btn = this.toolbar?.querySelector('[data-cat="culture"]');
      if (btn) { const rr = btn.getBoundingClientRect(); fly.style.left = Math.max(8, Math.min(window.innerWidth - fly.offsetWidth - 8, rr.left + rr.width / 2 - fly.offsetWidth / 2)) + 'px'; }
    };
    for (const c of CULTURES) {
      const b = document.createElement('button'); b.dataset.c = c.id;
      b.style.setProperty('--dc', '#' + c.color.toString(16).padStart(6, '0'));
      const n = st.counts[c.id] || 0;
      b.innerHTML = `<em>${c.icon}</em>${c.district.replace(/^Little /, '')}${n ? ` <b>${n}</b>` : ''}`;
      b.title = c.district;
      b.onclick = (e) => { e.stopPropagation(); game.emit('sfx', 'click'); show(c.id); const paintCard = tagged.find(t => t.cid === c.id && t.nm === c.district); paintCard?.el.click(); };
      tabs.appendChild(b);
    }
    const title = fly.querySelector('.fly-title');
    (title || list).after ? (title ? title.after(tabs) : list.before(tabs)) : fly.prepend(tabs);
    tabs.after(blurb);
    show(current);
  }
  wrapped.__districts = true;
  ui.toggleFlyout = wrapped;
}
