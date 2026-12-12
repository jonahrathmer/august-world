// Module: audio — 100% procedural WebAudio (no sound files).
//   preinstall(game): called before the intro. Sets up listeners; the AudioContext is created lazily on the
//                     first user gesture (autoplay policy), then the cinematic title theme starts.
//   install(game):    adds the 🔊 top button + "Ministry of Vibes" popover, hooks news toasts, state, etc.
// Public API (also on game.audio):
//   play(name)            same as game.emit('sfx', name)
//   setMood(m|null)       force 'title' | 'day' | 'night' (null = automatic: title before start, then day/night)
//   setVolume(kind, 0..1) kind: 'music' | 'amb' | 'sfx'     toggleMute() / setMuted(bool)
//   trackName             current procedural track title
import { AudioEngine } from './audio/engine.js';
import { Music } from './audio/music.js';
import { Ambience } from './audio/ambience.js';
import { Sfx } from './audio/sfx.js';
import { AudioPopover, injectCSS } from './audio/ui.js';

const LS_KEY = 'august-republic-audio-v1';
const DEFAULTS = { music: 0.65, amb: 0.6, sfx: 0.8, muted: false };
const LOOKAHEAD = 0.22;   // seconds of notes scheduled ahead (covers typical main-thread hiccups)
const TICK_MS = 25;

function loadSettings() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      const out = { ...DEFAULTS };
      for (const k of ['music', 'amb', 'sfx']) if (typeof s[k] === 'number' && isFinite(s[k])) out[k] = Math.max(0, Math.min(1, s[k]));
      out.muted = !!s.muted;
      return out;
    }
  } catch { /* private mode etc. */ }
  return { ...DEFAULTS };
}

class AudioDirector {
  constructor(game) {
    this.game = game;
    this.settings = loadSettings();
    this.ctx = null; this.E = null; this.music = null; this.amb = null; this.sfx = null;
    this.failed = false;
    this.moodOverride = null;
    this.curMood = null;
    this.trackName = '';
    this.lastPump = 0; this.ambAcc = 0;
    this.popover = null;
    this.titleBtn = null;
    this.topBtn = null;
    this._timer = null;
  }

  get running() { return !!this.ctx && this.ctx.state === 'running'; }

  // ---------- lifecycle ----------
  attach() {
    const g = this.game;
    const gesture = () => this.unlock();
    for (const ev of ['pointerdown', 'keydown', 'touchend', 'click']) window.addEventListener(ev, gesture, { capture: true, passive: true });
    this._gesture = gesture;
    window.addEventListener('keydown', (e) => this.onKey(e));
    document.addEventListener('visibilitychange', () => this.onVisibility());
    g.on('sfx', (name) => this.play(name));
    g.on('notify', (n) => { if (n && n.type === 'news') this.play('news'); });
    // follow the intro's story beats with the title score
    g.on('intro', (e) => {
      const sec = { cinematic: 'calm', founding: 'theme', declaring: 'climax' }[e && e.phase];
      if (sec && this.music && this.curMood === 'title') this.music.jumpSection(sec);
    });
    g.on('gameStarted', () => { this.titleOff(); this.pump(true); });
    g.on('stateLoaded', () => { this.titleOff(); this.pump(true); });
    this._timer = setInterval(() => this.pump(), TICK_MS);
    this.mountTitleButton();
  }

  unlock() {
    if (this.failed) return;
    try {
      if (!this.ctx) this.create();
      if (this.ctx && this.ctx.state === 'suspended' && !this.settings.muted && !document.hidden) {
        this.ctx.resume().then(() => this.onRunning()).catch(() => {});
      }
    } catch (e) {
      this.failed = true;
      console.warn('[audio] WebAudio unavailable:', e && e.message);
    }
  }

  create() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.failed = true; return; }
    this.ctx = new AC({ latencyHint: 'playback' });
    this.E = new AudioEngine(this.ctx);
    this.music = new Music(this.E);
    this.music.onPiece = (name, mood) => {
      this.trackName = name;
      const st = this.game.state;
      if (st) { st.mods = st.mods || {}; const m = (st.mods.audio = st.mods.audio || {}); m.lastTrack = name; m.tracksHeard = (m.tracksHeard || 0) + 1; }
      if (this.popover) this.popover.refresh();
    };
    this.amb = new Ambience(this.E);
    this.sfx = new Sfx(this.E, this.music);
    this.applyVolumes(true);
    this.ctx.onstatechange = () => { this.syncButtons(); if (this.running) this.onRunning(); };
    this.music.setMood(this.decideMood());
    this.curMood = this.decideMood();
    if (this.ctx.state === 'running') this.onRunning();
  }

  onRunning() {
    if (this.titleBtn) this.titleBtn.classList.remove('waiting');
    this.syncButtons();
    if (this.popover) this.popover.refresh();
  }

  onVisibility() {
    if (!this.ctx) return;
    try {
      if (document.hidden) { if (this.ctx.state === 'running') this.ctx.suspend(); }
      else if (!this.settings.muted) this.ctx.resume().catch(() => {});
    } catch { /* ignore */ }
  }

  // ---------- scheduling pump (runs on a timer so it also works on the title screen) ----------
  pump(force = false) {
    if (!this.running) return;
    const E = this.E;
    const nowMs = performance.now();
    const dt = this.lastPump ? Math.min(0.5, (nowMs - this.lastPump) / 1000) : 0.025;
    this.lastPump = nowMs;
    const mood = this.decideMood();
    if (mood !== this.curMood) { this.curMood = mood; this.music.setMood(mood); }
    const night = this.night();
    this.music.drumLevel = 1 - 0.65 * smooth(0.12, 0.6, night);
    try { this.music.scheduleUntil(E.now + LOOKAHEAD); } catch (e) { console.warn('[audio] music', e); }
    this.ambAcc += dt;
    if (this.ambAcc > 0.25 || force) {
      const g = this.game;
      const dist = g.gfx && g.gfx.rig ? g.gfx.rig.dist : 48;
      const zoom = Math.max(0, Math.min(1, 1.25 - dist / 90));
      try {
        this.amb.update(this.ambAcc, { night, pop: g.state && g.state.stats ? g.state.stats.pop : 0, zoom, title: !g.started });
      } catch (e) { console.warn('[audio] amb', e); }
      this.ambAcc = 0;
    }
  }

  night() { const gfx = this.game.gfx; return gfx && typeof gfx.night === 'number' ? gfx.night : 0; }

  decideMood() {
    if (this.moodOverride) return this.moodOverride;
    if (!this.game.started) return 'title';
    const n = this.night();
    if (this.curMood === 'night') return n < 0.35 ? 'day' : 'night';
    return n > 0.62 ? 'night' : 'day';
  }

  // ---------- public API ----------
  play(name) {
    if (!name || !this.running || this.settings.muted || !(this.settings.sfx > 0)) return false;
    try { return this.sfx.play(String(name)); } catch (e) { console.warn('[audio] sfx', name, e); return false; }
  }

  setMood(m) { this.moodOverride = m || null; }

  setVolume(kind, v) {
    if (!(kind in DEFAULTS) || kind === 'muted') return;
    this.settings[kind] = Math.max(0, Math.min(1, +v || 0));
    this.applyVolumes();
    this.saveSettings();
  }

  setMuted(m) {
    this.settings.muted = !!m;
    this.applyVolumes();
    this.saveSettings();
    if (this.ctx) {
      try {
        if (m) { setTimeout(() => { if (this.settings.muted && this.ctx.state === 'running') this.ctx.suspend(); }, 180); }
        else { if (!this.ctx) this.unlock(); else this.ctx.resume().catch(() => {}); }
      } catch { /* ignore */ }
    } else if (!m) this.unlock();
    this.syncButtons();
    if (this.popover) this.popover.refresh();
  }
  toggleMute() { this.setMuted(!this.settings.muted); }

  applyVolumes(instant = false) {
    if (!this.E) return;
    const s = this.settings, E = this.E, t = E.now;
    const set = (param, v) => { if (instant) param.setValueAtTime(v, t); else param.setTargetAtTime(v, t, 0.06); };
    const curve = (v) => v * v;
    set(E.bus.music.gain, curve(s.music) * 0.95);
    set(E.bus.amb.gain, curve(s.amb) * 1.1);
    set(E.bus.sfx.gain, curve(s.sfx) * 1.0);
    set(E.master.gain, s.muted ? 0 : 1);
    this.music.enabled = s.music > 0.001;
  }

  saveSettings() { try { localStorage.setItem(LS_KEY, JSON.stringify(this.settings)); } catch { /* ignore */ } }

  onKey(e) {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key !== 'm' && e.key !== 'M') return;
    const tg = e.target;
    if (tg && (tg.tagName === 'TEXTAREA' || tg.isContentEditable || (tg.tagName === 'INPUT' && tg.type !== 'range' && tg.type !== 'checkbox' && tg.type !== 'button'))) return;
    this.toggleMute();
    if (this.game.started && this.game.ui) {
      this.game.notify(this.settings.muted ? 'Sound muted. Enjoy the silence — it\'s tax-free.' : 'Sound on. The band is back from its siesta.', 'info', { icon: this.settings.muted ? '🔇' : '🔊', duration: 2200 });
    }
  }

  // ---------- UI ----------
  icon() { return this.settings.muted ? '🔇' : (this.running ? '🔊' : '🔈'); }
  syncButtons() {
    const ic = this.icon();
    if (this.topBtn) { const sp = this.topBtn.el.querySelector('span'); if (sp && sp.textContent !== ic) sp.textContent = ic; }
    if (this.titleBtn && this.titleBtn.textContent !== ic) this.titleBtn.textContent = ic;
  }

  mountTitleButton() {
    if (typeof document === 'undefined' || this.game.started) return;
    injectCSS();
    const b = document.createElement('button');
    b.className = 'aud-title-btn waiting';
    b.title = 'Sound (M)';
    b.textContent = this.icon();
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.running && !this.settings.muted) { this.unlock(); return; }
      this.toggleMute();
    });
    document.body.appendChild(b);
    this.titleBtn = b;
  }
  titleOff() { if (this.titleBtn) { this.titleBtn.remove(); this.titleBtn = null; } }

  mountTopButton() {
    const ui = this.game.ui;
    if (!ui || !ui.addTopButton || this.topBtn) return;
    this.topBtn = ui.addTopButton({ id: 'audio', icon: this.icon(), label: 'Sound — Ministry of Vibes (M to mute)', onClick: () => this.togglePopover() });
    this.topBtn.el.id = 'audio';
    this.popover = null;
  }
  togglePopover() {
    if (!this.topBtn) return;
    if (!this.popover) this.popover = new AudioPopover(this, this.topBtn.el);
    this.popover.toggle();
  }
}

function smooth(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

function ensureDirector(game) {
  if (!game.__audioDirector) {
    const d = new AudioDirector(game);
    game.__audioDirector = d;
    d.attach();
    const api = {
      play: (n) => d.play(n),
      setMood: (m) => d.setMood(m),
      setVolume: (k, v) => d.setVolume(k, v),
      setMuted: (m) => d.setMuted(m),
      toggleMute: () => d.toggleMute(),
      get settings() { return { ...d.settings }; },
      get trackName() { return d.trackName; },
      get mood() { return d.curMood; },
      get running() { return d.running; },
      _director: d,
    };
    game.audio = api;
  }
  return game.__audioDirector;
}

export function preinstall(game) {
  try { ensureDirector(game); } catch (e) { console.warn('[audio] preinstall failed', e); }
}

export function install(game) {
  const d = ensureDirector(game);
  const initState = (st) => {
    if (!st) return;
    st.mods = st.mods || {};
    st.mods.audio = st.mods.audio || {};
    if (st.mods.audio.lastTrack && !d.trackName) d.trackName = st.mods.audio.lastTrack;
  };
  game.on('gameStarted', initState);
  game.on('stateLoaded', initState);
  game.on('escape', () => { if (d.popover && d.popover.open) d.popover.close(); });
  try { d.mountTopButton(); } catch (e) { console.warn('[audio] ui', e); }
  return game.audio;
}
