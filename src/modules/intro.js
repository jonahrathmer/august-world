// Module: intro — title screen, opening cinematic, founding declaration and the in-game fly-in.
//   run(game, {hasSave, saveData}) -> Promise<{mode:'continue'} | {mode:'new', opts:{name,motto,location,climate,colors,seed}}>
//   afterStart(game, choice)       -> camera fly-in, fireworks, birth banner (returns immediately; runs on 'tick')
// URL params: ?skipintro=1 (resolve immediately: continue if a save exists, else new game with defaults),
//             ?new=1 (force a new game), ?seed=123 (fixed seed), ?loc=brazil (location for skipintro new games).
// Emits game events 'intro' ({phase}) so the audio module can follow along, plus 'sfx' (click, fanfare, build).
import './intro/intro.css';
import { Globe } from './intro/globe.js';
import { LOCATIONS, locById, FLAGS, NAME_SUGGESTIONS, MOTTO_SUGGESTIONS, DEFAULT_NAME, DEFAULT_MOTTO, SCRIPT, BIO } from './intro/data.js';
import { dateOf } from '../core/sim.js';
import * as cloud from '../core/cloud.js';
import { worldPicker } from './worlds.js';
import photoUrl from '../assets/august_photo.jpg';
import portraitUrl from '../assets/august_portrait.jpg';

const params = (() => { try { return new URLSearchParams(location.search); } catch { return new URLSearchParams(''); } })();
const SKIP = params.get('skipintro') === '1';
const FORCE_NEW = params.get('new') === '1';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.round(n || 0).toLocaleString('en-US');
const randSeed = () => Math.floor(Math.random() * 1e6);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function ensureState(game) {
  const s = game.state; if (!s) return null;
  s.mods = s.mods || {};
  const m = s.mods.intro = s.mods.intro && typeof s.mods.intro === 'object' ? s.mods.intro : {};
  m.version = 1;
  if (m.foundedAt == null) m.foundedAt = Date.now();
  if (!m.location) m.location = s.nation?.location || 'thailand';
  m.visits = (m.visits || 0);
  return m;
}

function defaultOpts() {
  const loc = locById(params.get('loc') || 'thailand');
  const seed = params.has('seed') ? (parseInt(params.get('seed'), 10) || 0) : randSeed();
  return { name: DEFAULT_NAME, motto: DEFAULT_MOTTO, location: loc.id, climate: loc.climate, colors: FLAGS[0].colors.slice(), seed };
}

function flagCss(c) { return `linear-gradient(180deg, ${c[0]} 0 33.4%, ${c[2] || '#fff'} 33.4% 66.6%, ${c[1]} 66.6%)`; }

// "Free Republic of August" -> "The Free Republic of August"; "Augustia" -> "Augustia"
function theName(name) {
  const n = String(name || DEFAULT_NAME).trim();
  if (/^the\s/i.test(n)) return 'The ' + n.slice(4);
  if (/^(free|republic|kingdom|sovereign|state|federation|empire|commonwealth|principality|united|grand|duchy|people|democratic|federal|royal|most)/i.test(n)) return 'The ' + n;
  return n;
}

const WAX_SVG = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><defs>
<radialGradient id="wxg" cx="38%" cy="32%" r="70%"><stop offset="0" stop-color="#e2474a"/><stop offset=".55" stop-color="#a5161d"/><stop offset="1" stop-color="#5e070c"/></radialGradient>
<radialGradient id="wxi" cx="50%" cy="50%" r="50%"><stop offset=".6" stop-color="#8d1016"/><stop offset="1" stop-color="#c32b30"/></radialGradient></defs>
<path fill="url(#wxg)" d="M50 3c6 0 8 4 13 5s10-1 13 3 2 8 5 12 8 5 9 10-3 8-2 13 5 9 3 14-7 6-9 10-2 10-7 12-9-1-13 1-7 7-12 7-8-4-13-5-10 2-13-2-2-8-5-12-8-5-9-10 3-8 2-13-5-9-3-14 7-6 9-10 2-10 7-12 9 1 13-1 7-7 12-7z"/>
<circle cx="50" cy="50" r="31" fill="url(#wxi)" stroke="#e86a5c" stroke-opacity=".35" stroke-width="1.2"/>
<circle cx="50" cy="50" r="26" fill="none" stroke="#5e070c" stroke-opacity=".55" stroke-width="1" stroke-dasharray="2 2.4"/>
<text x="50" y="61" text-anchor="middle" font-family="Playfair Display, Georgia, serif" font-weight="900" font-size="32" fill="#5e070c" fill-opacity=".9">A</text>
<text x="50" y="60" text-anchor="middle" font-family="Playfair Display, Georgia, serif" font-weight="900" font-size="32" fill="#f39a8e" fill-opacity=".55">A</text>
<path d="M27 37 L31 33 M69 33 L73 37" stroke="#f39a8e" stroke-opacity=".4" stroke-width="1.5"/></svg>`;

// ------------------------------------------------------------------------------------------------
// run(): title -> (cinematic -> founding) | continue
// ------------------------------------------------------------------------------------------------
export async function run(game, { hasSave, saveData } = {}) {
  const save = hasSave && saveData && saveData.state ? saveData : null;
  if (SKIP) {
    if (save && !FORCE_NEW) return { mode: 'continue', skip: true };
    return { mode: 'new', opts: defaultOpts(), skip: true };
  }
  // returning player: straight back into their nation (the continue fly-in runs in afterStart)
  if (save && !FORCE_NEW && params.get('title') !== '1') return { mode: 'continue' };
  try {
    const ui = new IntroUI(game, save);
    return await ui.start();
  } catch (e) {
    console.error('[intro] failed, falling back to defaults', e);
    document.getElementById('intro')?.remove();
    if (save && !FORCE_NEW) return { mode: 'continue' };
    return { mode: 'new', opts: defaultOpts() };
  }
}

class IntroUI {
  constructor(game, save) {
    this.game = game;
    this.save = save;
    this.opts = defaultOpts();
    this.opts.seed = randSeed();
    this.flagId = 'gold';
    this.skipped = false;
    this.wakers = new Set();
    this.phase = 'title';
    this.pinLabelEl = null;
  }

  sfx(n) { try { this.game.emit('sfx', n); } catch {} }
  phaseTo(p) { this.phase = p; try { this.game.emit('intro', { phase: p }); } catch {} }

  // skippable wait: resolves early when skip() is called
  wait(ms) {
    if (this.skipped) return Promise.resolve();
    return new Promise((res) => {
      const done = () => { clearTimeout(t); this.wakers.delete(done); res(); };
      const t = setTimeout(done, ms);
      this.wakers.add(done);
    });
  }
  skip() { if (this.skipped) return; this.skipped = true; for (const w of [...this.wakers]) w(); }

  el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; }

  async start() {
    const root = this.root = document.createElement('div');
    root.id = 'intro';
    root.innerHTML = `<div class="vignette"></div><div class="layer" id="ar-layer"></div>
      <div class="letterbox top"></div><div class="letterbox bot"></div>`;
    document.body.appendChild(root);
    this.layer = root.querySelector('#ar-layer');
    this.globe = new Globe(root);
    root.insertBefore(this.globe.canvas, root.firstChild);
    this.globe.onFrame = () => this.frame();
    // gentle drag-to-spin on the globe
    this.bindDrag();
    this.onKey = (e) => this.key(e);
    window.addEventListener('keydown', this.onKey);
    // avoid a flash of fallback fonts on the title
    try { await Promise.race([Promise.all([document.fonts.load('900 64px "Playfair Display"'), document.fonts.load('italic 500 24px "Playfair Display"'), document.fonts.load('700 16px Inter')]), sleep(1200)]); } catch {}

    return new Promise((resolve) => {
      this.resolve = (v) => { this.cleanup(); resolve(v); };
      this.showTitle();
    });
  }

  bindDrag() {
    let down = null;
    this.onDown = (e) => { if (e.target !== this.globe.canvas && e.target !== this.layer && !e.target.classList?.contains('vignette')) return; down = { x: e.clientX, ry: this.globe.tgt.ry }; };
    this.onMove = (e) => { if (!down || this.phase !== 'title') return; this.globe.tgt.ry = down.ry + (e.clientX - down.x) * 0.005; };
    this.onUp = () => { down = null; };
    this.root.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
  }

  key(e) {
    const k = e.key;
    const typing = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
    if (this.phase === 'title') {
      if (k === 'Enter') { if (e.target?.tagName === 'BUTTON') return; e.preventDefault(); (this.save ? this.btnContinue : this.btnNew)?.click(); }
      else if ((k === 'c' || k === 'C') && this.save) this.btnContinue?.click();
      else if (k === 'n' || k === 'N') this.btnNew?.click();
      else if ((k === 'o' || k === 'O') && this.btnWorlds?.style.display !== 'none') this.btnWorlds?.click();
    } else if (this.phase === 'cinematic') {
      if (k === 'Escape' || k === 'Enter' || k === ' ') { e.preventDefault(); this.skip(); }
    } else if (this.phase === 'founding') {
      if (k === 'Escape') { if (typing) e.target.blur(); else { this.sfx('click'); this.backToTitle(); } }
      else if (!typing && (k === 'ArrowRight' || k === 'ArrowLeft' || k === 'ArrowDown' || k === 'ArrowUp')) {
        e.preventDefault();
        const i = LOCATIONS.findIndex((l) => l.id === this.opts.location);
        const d = (k === 'ArrowRight' || k === 'ArrowDown') ? 1 : -1;
        this.pickLocation(LOCATIONS[(i + d + LOCATIONS.length) % LOCATIONS.length].id, true);
      } else if (k === 'Enter') {
        if (e.ctrlKey || e.metaKey || (!typing && e.target?.tagName !== 'BUTTON')) { e.preventDefault(); this.declare(); }
        else if (typing) { e.preventDefault(); e.target.blur(); }
      }
    }
  }

  frame() {
    if (this.pinLabelEl) {
      const p = this.globe.pinScreen();
      if (p) {
        this.pinLabelEl.style.left = p.x + 'px'; this.pinLabelEl.style.top = p.y + 'px';
        this.pinLabelEl.style.opacity = p.visible ? '1' : '0';
      }
    }
  }

  setPinLabel(name, sub) {
    if (!this.pinLabelEl) { this.pinLabelEl = this.el(`<div class="pinlabel"><div class="n"></div><div class="d"></div></div>`); this.root.appendChild(this.pinLabelEl); }
    this.pinLabelEl.querySelector('.n').textContent = name;
    this.pinLabelEl.querySelector('.d').textContent = sub || '';
    this.pinLabelEl.style.opacity = '0';
  }
  clearPinLabel() { this.pinLabelEl?.remove(); this.pinLabelEl = null; }

  clearLayer() { this.layer.innerHTML = ''; }

  // ---------------------------------------------------------------- TITLE
  showTitle() {
    this.phaseTo('title');
    this.root.classList.remove('cinema');
    this.clearLayer(); this.clearPinLabel();
    const g = this.globe;
    g.hidePin(); g.freeSpin(0.06, 0.28, 0.35); g.setView({ dist: 4.15, off: 0.2, fov: 34 }, 1.2);
    const s = this.save?.state;
    let cont = '';
    if (s) {
      const nat = s.nation || {};
      let dl = ''; try { dl = dateOf(s.day || 0).label; } catch {}
      const pop = s.stats?.pop || 0;
      cont = `<button class="abtn primary" data-a="continue">
          <span class="ic">🏛️</span>
          <span><span class="t">Continue</span><span class="s">${esc(nat.name || DEFAULT_NAME)} · ${fmt(pop)} citizens · ${esc(dl)}</span></span>
          <span class="kbd">C</span></button>`;
    }
    const wrap = this.el(`
      <div class="title-wrap fadein">
        <div class="eyebrow">A sovereign nation simulator</div>
        <h1 class="ar-title"><span>AUGUST</span><span class="l2">REPUBLIC</span></h1>
        <p class="tagline">Tired of taxes, visas and bureaucrats? <b>Build your own country.</b></p>
        <p class="subtag">Found a nation, zone it, power it, keep taxes criminally low — and out-negotiate Washington, Brussels and Moscow.</p>
        <div class="menu">
          ${cont}
          <button class="abtn ${s ? '' : 'primary'}" data-a="new">
            <span class="ic">📜</span>
            <span><span class="t">Found a New Nation</span><span class="s">${s ? 'Start over on a fresh island' : 'Declare independence. Paperwork optional.'}</span></span>
            <span class="kbd">N</span></button>
          <button class="abtn" data-a="worlds" style="display:none">
            <span class="ic">🌍</span>
            <span><span class="t">Open a Saved Nation</span><span class="s">Every republic lives in the cloud</span></span>
            <span class="kbd">O</span></button>
        </div>
      </div>`);
    const foot = this.el(`<div class="foot fadein"><span>Currency: <b>August Coin (₳)</b> · Bureaucrats: <b>0</b></span><span>Drag to spin the world · Enter to begin</span></div>`);
    const seal = this.el(`<div class="seal-mini fadein">Est. ${new Date().getFullYear()}<b>by the will of August</b></div>`);
    this.layer.append(wrap, foot, seal);
    this.btnContinue = wrap.querySelector('[data-a=continue]');
    this.btnNew = wrap.querySelector('[data-a=new]');
    let confirmNew = false;
    if (this.btnContinue) this.btnContinue.onclick = () => { this.sfx('click'); this.doContinue(); };
    this.btnNew.onclick = () => {
      this.sfx('click');
      if (s && !confirmNew) {
        confirmNew = true;
        this.btnNew.querySelector('.s').innerHTML = `Click again to abdicate <b>${esc(s.nation?.name || DEFAULT_NAME)}</b>`;
        this.btnNew.classList.add('warn');
        return;
      }
      if (this.seenCinematic) { this.layer.querySelectorAll('.title-wrap,.foot,.seal-mini').forEach((e) => e.classList.add('hide')); this.phaseTo('cinematic'); setTimeout(() => this.showFounding(), 500); }
      else this.startCinematic();
    };
    this.btnWorlds = wrap.querySelector('[data-a=worlds]');
    this.btnWorlds.onclick = () => { this.sfx('click'); this.showWorlds(); };
    cloud.listWorlds().then((rows) => {
      if (!rows?.length || !this.btnWorlds?.isConnected) return;
      this.btnWorlds.style.display = '';
      this.btnWorlds.querySelector('.s').textContent = `${rows.length} ${rows.length === 1 ? 'nation' : 'nations'} saved in the cloud · pick up where anyone left off`;
    }).catch(() => {});
    (this.btnContinue || this.btnNew).focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- SAVED NATIONS (cloud)
  showWorlds() {
    if (this.phase !== 'title') return;
    const wrap = this.layer.querySelector('.title-wrap');
    wrap?.classList.add('hide');
    const panel = this.el(`<div class="wp-intro-panel fadein"><h3>🌍 Saved Nations</h3><p>Pick any republic to jump straight in. Rename with ✏️.</p><button class="wp-b wp-back">✕ Back</button></div>`);
    panel.appendChild(worldPicker({
      onPlay: (w) => { cloud.setCurrentWorldId(w.id); location.href = location.pathname + '?world=' + encodeURIComponent(w.id); },
    }));
    panel.querySelector('.wp-back').onclick = () => { this.sfx('click'); panel.remove(); wrap?.classList.remove('hide'); };
    this.layer.appendChild(panel);
  }

  // ---------------------------------------------------------------- CONTINUE
  async doContinue() {
    if (this.phase !== 'title') return;
    this.phaseTo('leaving');
    const wrap = this.layer.querySelector('.title-wrap');
    wrap?.classList.add('hide');
    this.layer.querySelectorAll('.foot,.seal-mini').forEach((e) => e.classList.add('hide'));
    const loc = locById(this.save?.state?.nation?.location);
    const g = this.globe;
    g.lookAt(loc.lat, loc.lon); g.setRates({ ry: 2.2, rx: 2.2, az: 2 });
    g.setPin(loc.lat, loc.lon);
    g.setView({ dist: 2.4, off: 0, fov: 30 }, 2.2);
    await sleep(1300);
    g.setView({ dist: 1.2, fov: 18 }, 2.6);
    await sleep(900);
    await this.flash('white');
    this.resolve({ mode: 'continue' });
  }

  // ---------------------------------------------------------------- CINEMATIC
  async startCinematic() {
    if (this.phase !== 'title') return;
    this.phaseTo('cinematic');
    this.skipped = false;
    this.seenCinematic = true;
    this.layer.querySelectorAll('.title-wrap,.foot,.seal-mini').forEach((e) => e.classList.add('hide'));
    this.root.classList.add('cinema');
    const g = this.globe;
    g.setView({ dist: 3.3, off: 0, fov: 32 }, 0.9);
    g.setRates({ ry: 1.1, rx: 1.1, az: 1.1 });
    await this.wait(700);
    this.clearLayer();
    const shade = this.el(`<div class="cine-shade fadein"></div>`);
    const cine = this.el(`<div class="cine"></div>`);
    const skipBtn = this.el(`<button class="skip">Skip intro <kbd>Esc</kbd></button>`);
    skipBtn.onclick = () => { this.sfx('click'); this.skip(); };
    this.layer.append(shade, cine, skipBtn);

    for (const beat of SCRIPT) {
      if (this.skipped) break;
      if (beat.clear) {
        cine.querySelectorAll('.line').forEach((l) => l.classList.add('gone'));
        await this.wait(650);
        cine.innerHTML = '';
      }
      if (beat.look) {
        g.lookAt(beat.look[0], beat.look[1]);
        if (beat.pin != null) { g.setPin(beat.look[0], beat.look[1], beat.pin); this.setPinLabel(beat.label[0], beat.label[1]); }
        else { g.hidePin(); this.clearPinLabel(); }
        if (beat.zoomOut) g.setView({ dist: 3.9, fov: 32 }, 0.5);
        else g.setView({ dist: 2.6 }, 0.9);
      }
      if (beat.big) { g.hidePin(); this.clearPinLabel(); g.freeSpin(0.09, 0.3, 0.35); g.setView({ dist: 3.5, fov: 34 }, 0.8); }
      for (const text of beat.lines) {
        if (this.skipped) break;
        cine.querySelectorAll('.line').forEach((l) => l.classList.add('dim'));
        const line = this.el(`<div class="line${beat.big ? ' big' : ''}"></div>`);
        cine.appendChild(line);
        await this.type(line, text, beat.big ? 60 : 40);
        await this.wait(beat.big ? 1700 : 1000);
      }
    }
    if (!this.skipped) {
      cine.querySelectorAll('.line').forEach((l) => l.classList.add('gone'));
      await this.wait(500);
      await this.reveal();
    }
    this.clearPinLabel();
    skipBtn.remove();
    this.showFounding();
  }

  // typewriter driven by wall-clock time, so it keeps its pace even when frames are slow
  async type(el, text, cps) {
    const caret = '<span class="caret"></span>';
    const at = []; let t = 0;
    for (let i = 0; i < text.length; i++) { const ch = text[i]; t += (ch === '.' || ch === '—' || ch === ',') ? 260 : 1000 / cps * (0.7 + Math.random() * 0.6); at.push(t); }
    const t0 = performance.now(); let shown = -1;
    for (;;) {
      if (this.skipped) break;
      const el2 = performance.now() - t0;
      let n = 0; while (n < at.length && at[n] <= el2) n++;
      if (n !== shown) { shown = n; el.innerHTML = esc(text.slice(0, n)) + caret; }
      if (n >= at.length) break;
      await this.wait(Math.max(16, Math.min(60, at[n] - el2)));
    }
    el.innerHTML = esc(text);
  }

  async reveal() {
    this.phaseTo('cinematic');
    const rv = this.el(`
      <div class="reveal">
        <div class="frame"><img src="${photoUrl}" alt="August"/>
          <div class="stamp">FOUNDING FATHER<small>★ APPROVED ★</small></div></div>
        <div class="bio">
          <div class="k">The man. The myth. The President.</div>
          <h2>August</h2>
          <ul>${BIO.map((b) => `<li>${b}</li>`).join('')}</ul>
        </div>
      </div>`);
    this.layer.insertBefore(rv, this.layer.firstChild);
    const img = rv.querySelector('img');
    try { if (!img.complete) await Promise.race([img.decode(), sleep(1500)]); } catch {}
    void rv.offsetWidth;
    rv.classList.add('on');
    await this.wait(1900);
    const stamp = rv.querySelector('.stamp');
    if (!this.skipped) { stamp.classList.add('slam'); this.sfx('build'); await this.wait(180); rv.querySelector('.frame').classList.add('shake'); }
    const lis = rv.querySelectorAll('li');
    for (const li of lis) { if (this.skipped) break; await this.wait(480); li.classList.add('on'); }
    await this.wait(2400);
    rv.classList.remove('on');
    await this.wait(900);
    rv.remove();
  }

  // ---------------------------------------------------------------- FOUNDING
  showFounding() {
    this.phaseTo('founding');
    this.skipped = false;
    this.root.classList.remove('cinema');
    this.clearLayer();
    const o = this.opts;
    const g = this.globe;
    g.setRates({ ry: 1.6, rx: 1.6, az: 1.4 });
    g.setView({ dist: 3.0, off: 0.22, fov: 32 }, 1.1);
    const flagsHtml = FLAGS.map((f) => `<button class="flagopt${f.id === this.flagId ? ' sel' : ''}" data-flag="${f.id}" title="${esc(f.label)}"><span class="fl" style="background:${flagCss(f.colors)}"></span>${esc(f.label.split(' ')[0])}</button>`).join('')
      + `<button class="flagopt${this.flagId === 'custom' ? ' sel' : ''}" data-flag="custom" title="Design your own"><span class="fl custom" style="background:${flagCss(this.customColors || FLAGS[0].colors)}"></span>Custom</button>`;
    const found = this.el(`
      <div class="found">
        <div class="parch fadein">
          <div class="decl-head">
            <div class="portrait"><img src="${portraitUrl}" alt="August"/></div>
            <div>
              <div class="decl-k">In Congress · The Unanimous Declaration of One</div>
              <div class="decl-h">Declaration of Independence</div>
              <div class="decl-s">When in the course of human events it becomes necessary for one man to dissolve the paperwork which has connected him with another bureaucracy…</div>
            </div>
          </div>
          <div class="field">
            <label for="ar-name">Name of the Nation <i>choose wisely, it goes on the coins</i></label>
            <input type="text" id="ar-name" maxlength="40" spellcheck="false" autocomplete="off" value="${esc(o.name)}"/>
            <div class="chips">${NAME_SUGGESTIONS.map((n) => `<button class="chip" data-name="${esc(n)}">${esc(n)}</button>`).join('')}</div>
          </div>
          <div class="field">
            <label for="ar-motto">National Motto <i>Latin optional</i></label>
            <input type="text" class="motto" id="ar-motto" maxlength="60" spellcheck="false" autocomplete="off" value="${esc(o.motto)}"/>
            <div class="chips">${MOTTO_SUGGESTIONS.slice(1).map((n) => `<button class="chip" data-motto="${esc(n)}">${esc(n)}</button>`).join('')}</div>
          </div>
          <div class="field">
            <label>The Flag <i>three stripes, zero committees</i></label>
            <div class="flags">${flagsHtml}</div>
            <div class="custom-cols${this.flagId === 'custom' ? ' on' : ''}">
              <span>Top</span><input type="color" data-ci="0" value="${(this.customColors || FLAGS[0].colors)[0]}"/>
              <span>Middle</span><input type="color" data-ci="2" value="${(this.customColors || FLAGS[0].colors)[2]}"/>
              <span>Bottom</span><input type="color" data-ci="1" value="${(this.customColors || FLAGS[0].colors)[1]}"/>
            </div>
          </div>
          <div class="seedrow">
            <span>🏝️ Territory: <b class="loc-name"></b> · Island Nº <b class="seed-v"></b></span>
            <button class="reroll" title="Generate a different island">🎲 New island</button>
          </div>
          <div class="signrow">
            <div class="sig"><span>August</span><small>Signed, the Founding Father</small></div>
            <button class="declare">DECLARE INDEPENDENCE<small>NO NOTARY REQUIRED</small></button>
          </div>
          <div class="wax">${WAX_SVG}</div>
        </div>
      </div>`);
    const locs = this.el(`
      <div class="locs fadein">
        <h3>Choose your territory</h3>
        <div class="locgrid">${LOCATIONS.map((l) => `<button class="loc" data-loc="${l.id}"><span class="f">${l.icon}</span><span class="n">${esc(l.short)}</span><span class="c">${esc(l.climate)}</span></button>`).join('')}</div>
        <div class="pitch"><b></b><span></span></div>
      </div>`);
    const back = this.el(`<button class="back">← Title</button>`);
    back.onclick = () => { this.sfx('click'); this.backToTitle(); };
    this.layer.append(found, locs, back);
    this.found = found; this.locs = locs;

    const $ = (s) => found.querySelector(s);
    const nameIn = $('#ar-name'), mottoIn = $('#ar-motto');
    nameIn.oninput = () => { o.name = nameIn.value; };
    mottoIn.oninput = () => { o.motto = mottoIn.value; };
    found.querySelectorAll('[data-name]').forEach((b) => b.onclick = () => { this.sfx('click'); nameIn.value = o.name = b.dataset.name; this.pulse(nameIn); });
    found.querySelectorAll('[data-motto]').forEach((b) => b.onclick = () => { this.sfx('click'); mottoIn.value = o.motto = b.dataset.motto; this.pulse(mottoIn); });
    const custom = $('.custom-cols');
    found.querySelectorAll('[data-flag]').forEach((b) => b.onclick = () => {
      this.sfx('click');
      this.flagId = b.dataset.flag;
      found.querySelectorAll('[data-flag]').forEach((x) => x.classList.toggle('sel', x === b));
      if (this.flagId === 'custom') { this.customColors = this.customColors || FLAGS[0].colors.slice(); o.colors = this.customColors.slice(); custom.classList.add('on'); }
      else { o.colors = FLAGS.find((f) => f.id === this.flagId).colors.slice(); custom.classList.remove('on'); }
    });
    custom.querySelectorAll('input[type=color]').forEach((inp) => inp.oninput = () => {
      this.customColors = this.customColors || FLAGS[0].colors.slice();
      this.customColors[+inp.dataset.ci] = inp.value; o.colors = this.customColors.slice();
      found.querySelector('.fl.custom').style.background = flagCss(this.customColors);
    });
    const seedV = $('.seed-v');
    const showSeed = () => { seedV.textContent = String(o.seed).padStart(6, '0'); };
    showSeed();
    $('.reroll').onclick = () => { this.sfx('click'); o.seed = randSeed(); showSeed(); this.pulse(seedV); };
    $('.declare').onclick = () => this.declare();
    locs.querySelectorAll('[data-loc]').forEach((b) => b.onclick = () => { this.sfx('click'); this.pickLocation(b.dataset.loc, true); });
    this.pickLocation(o.location, false);
    setTimeout(() => { if (this.phase === 'founding') $('.declare').focus({ preventScroll: true }); }, 50);
  }

  pulse(el) { el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); }

  pickLocation(id, user) {
    const l = locById(id);
    const o = this.opts; o.location = l.id; o.climate = l.climate;
    this.locs?.querySelectorAll('[data-loc]').forEach((b) => b.classList.toggle('sel', b.dataset.loc === l.id));
    if (this.locs) { this.locs.querySelector('.pitch b').textContent = `${l.icon} ${l.name}`; this.locs.querySelector('.pitch span').textContent = l.pitch; if (user) this.pulse(this.locs.querySelector('.pitch')); }
    const ln = this.found?.querySelector('.loc-name'); if (ln) ln.textContent = l.name;
    this.globe.lookAt(l.lat, l.lon, { tiltLat: 0.85 });
    this.globe.setPin(l.lat, l.lon, 0xffd76a);
    this.setPinLabel(l.name, `${l.climate} · ${Math.abs(l.lat).toFixed(1)}°${l.lat >= 0 ? 'N' : 'S'} ${Math.abs(l.lon).toFixed(1)}°${l.lon >= 0 ? 'E' : 'W'}`);
  }

  backToTitle() {
    if (this.phase !== 'founding') return;
    this.found = this.locs = null;
    this.showTitle();
  }

  async declare() {
    if (this.phase !== 'founding') return;
    const o = this.opts;
    o.name = (o.name || '').trim().slice(0, 40) || DEFAULT_NAME;
    o.motto = (o.motto || '').trim().slice(0, 60) || DEFAULT_MOTTO;
    this.phaseTo('declaring');
    const f = this.found;
    f.querySelectorAll('input,button').forEach((x) => { x.disabled = true; });
    f.querySelector('.sig').classList.add('signed');
    this.sfx('click');
    await sleep(1000);
    f.querySelector('.wax').classList.add('on');
    this.sfx('build');
    await sleep(260);
    f.querySelector('.parch').classList.add('shake');
    this.sfx('fanfare');
    await sleep(1100);
    f.querySelector('.parch').classList.remove('shake', 'fadein');
    f.querySelector('.parch').classList.add('away');
    this.locs?.classList.add('hide');
    this.layer.querySelector('.back')?.classList.add('hide');
    const l = locById(o.location);
    const g = this.globe;
    g.lookAt(l.lat, l.lon, { tiltLat: 1 });
    g.setRates({ ry: 2.5, rx: 2.5, az: 2.5 });
    g.setView({ dist: 2.1, off: 0, fov: 30 }, 1.8);
    await sleep(1200);
    this.clearPinLabel();
    g.setView({ dist: 1.2, fov: 18 }, 2.4);
    await sleep(1000);
    await this.flash('white');
    this.resolve({ mode: 'new', opts: { name: o.name, motto: o.motto, location: o.location, climate: o.climate, colors: o.colors.slice(), seed: o.seed } });
  }

  // full-screen flash that survives the intro teardown; afterStart() fades it out over the game
  async flash(kind) {
    let fl = document.getElementById('intro-flash');
    if (!fl) { fl = document.createElement('div'); fl.id = 'intro-flash'; document.body.appendChild(fl); }
    fl.className = kind === 'dark' ? 'dark' : '';
    void fl.offsetWidth;
    fl.classList.add('on');
    await sleep(650);
    // safety: never leave the flash up if afterStart is not called
    setTimeout(() => { const f = document.getElementById('intro-flash'); if (f && !f.dataset.owned) fadeFlash(0); }, 9000);
  }

  cleanup() {
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    this.wakers.clear();
    try { this.globe.dispose(); } catch (e) { console.error(e); }
    this.globe = null;
    this.root.remove();
    this.root = this.layer = this.found = this.locs = this.pinLabelEl = null;
  }
}

function fadeFlash(delayMs = 0) {
  const fl = document.getElementById('intro-flash'); if (!fl) return;
  fl.dataset.owned = '1';
  setTimeout(() => { fl.classList.add('out'); fl.classList.remove('on'); setTimeout(() => fl.remove(), 1800); }, delayMs);
}

// ------------------------------------------------------------------------------------------------
// install / afterStart
// ------------------------------------------------------------------------------------------------
export function install(game) {
  game.on('gameStarted', () => ensureState(game));
  game.on('stateLoaded', () => ensureState(game));
  return { run, afterStart, theName };
}

// Runs a small timeline on game 'tick' (game time, real dt). Returns immediately so main can start the loop.
function timeline(game, events) {
  let t = 0; let i = 0;
  events.sort((a, b) => a.at - b.at);
  const off = game.on('tick', (dt) => {
    t += dt;
    while (i < events.length && t >= events[i].at) { try { events[i].fn(); } catch (e) { console.error('[intro]', e); } i++; }
    if (i >= events.length) off();
  });
  return off;
}

export async function afterStart(game, choice = {}) {
  const m = ensureState(game);
  if (m) {
    if (choice.mode === 'new') { m.foundedAt = Date.now(); m.visits = 1; m.location = game.state.nation?.location || m.location; m.climate = choice.opts?.climate || m.climate; m.seed = game.state.seed; }
    else m.visits = (m.visits || 0) + 1;
    m.lastPlayed = Date.now();
  }
  if (choice.skip || SKIP) { document.getElementById('intro-flash')?.remove(); return; }
  const gfx = game.gfx; if (!gfx) { fadeFlash(0); return; }
  const tools = game.tools;
  const cap = { x: 64, y: 64 };
  const nation = game.state?.nation || {};
  const yaw0 = Math.PI * 0.25;

  if (choice.mode === 'new') {
    Object.assign(gfx.rig, { tx: cap.x, tz: cap.y, dist: 160, pitch: 1.35, yaw: yaw0 - 1.1, goal: null });
    gfx.setTimeOfDay(0.275); // golden hour
    gfx.flyTo({ tx: cap.x, tz: cap.y, dist: 34, pitch: 0.9, yaw: yaw0 }, 4.6);
    if (tools) tools.enabled = false;
    fadeFlash(120);
    try { game.emit('intro', { phase: 'flyin' }); } catch {}
    const fw = () => game.emit('fx', { type: 'fireworks', x: cap.x, y: cap.y });
    timeline(game, [
      { at: 3.5, fn: () => { fw(); game.emit('sfx', 'fanfare'); showBanner(game); } },
      { at: 4.1, fn: fw },
      { at: 4.7, fn: () => { if (tools) tools.enabled = true; fw(); } },
      { at: 5.6, fn: fw },
      { at: 6.8, fn: fw },
      { at: 8.2, fn: fw },
      { at: 11.5, fn: () => { game.emit('fx', { type: 'confetti', x: cap.x, y: cap.y }); } },
    ]);
  } else {
    // continue: a shorter swoop down to wherever the capital is
    const goal = { tx: cap.x, tz: cap.y, dist: 46, pitch: 0.92, yaw: yaw0 };
    Object.assign(gfx.rig, { tx: cap.x, tz: cap.y, dist: 110, pitch: 1.25, yaw: yaw0 - 0.5, goal: null });
    gfx.flyTo(goal, 2.6);
    if (tools) tools.enabled = false;
    fadeFlash(80);
    try { game.emit('intro', { phase: 'flyin' }); } catch {}
    const pop = game.state?.stats?.pop || 0;
    const quips = [
      'The bureaucrats still have not found you.',
      'Taxes remain criminally low. Brussels is furious.',
      'Copenhagen called. We let it go to voicemail.',
      'Moscow sent a postcard. Bangkok sent mangoes.',
      'Angelina kept the lights on while you were away.',
    ];
    const quip = quips[(m?.visits || 0) % quips.length];
    timeline(game, [
      { at: 1.4, fn: () => game.notify(`<b>Welcome back, President August.</b> ${esc(theName(nation.name))} — ${fmt(pop)} citizens. ${quip}`, 'good', { icon: '🎩', duration: 6500 }) },
      { at: 2.7, fn: () => { if (tools) tools.enabled = true; } },
    ]);
  }
}

function showBanner(game) {
  const n = game.state?.nation || {};
  const colors = Array.isArray(n.colors) && n.colors.length >= 2 ? n.colors : FLAGS[0].colors;
  const b = document.createElement('div');
  b.className = 'ar-banner';
  b.innerHTML = `<div class="rib">
      <div class="k">A new nation is born</div>
      <h2><span class="fl" style="background:${flagCss(colors)}"></span>${esc(theName(n.name))} is born.</h2>
      <div class="s">Population: <b>1</b> · President: <b>August</b> · Taxes: <b>barely</b></div>
      <div class="m">“${esc(n.motto || DEFAULT_MOTTO)}”</div>
    </div>`;
  document.body.appendChild(b);
  setTimeout(() => { b.classList.add('out'); setTimeout(() => b.remove(), 1100); }, 7200);
}
