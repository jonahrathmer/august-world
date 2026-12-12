// Sound effects for 'sfx' events. All synthesized on the fly; each effect is a handful of short-lived nodes.
import { mtof } from './engine.js';
import * as I from './instruments.js';

const rnd = (a, b) => a + Math.random() * (b - a);

export class Sfx {
  constructor(E, music) {
    this.E = E; this.music = music;
    this.dry = E.channel('sfx', { gain: 1, wet: 0.12 });
    this.wet = E.channel('sfx', { gain: 0.9, wet: 0.45 });
    this.low = E.channel('sfx', { gain: 1, wet: 0.08, filter: { type: 'lowpass', freq: 900, Q: 0.7 } });
    this.hiss = E.channel('sfx', { gain: 0.8, wet: 0.15, filter: { type: 'bandpass', freq: 2200, Q: 0.8 } });
    this.crunch = E.channel('sfx', { gain: 0.9, wet: 0.12, filter: { type: 'lowpass', freq: 1600, Q: 1.5 } });
    this.last = Object.create(null);
    this.minGap = { click: 0.035, road: 0.09, zone: 0.09, build: 0.06, bulldoze: 0.12, error: 0.25, cash: 0.12, notify: 0.4, news: 1.2, fanfare: 1.5, alarm: 1.2, explosion: 0.15, baby: 4, war: 2, diplomacy: 0.8, launch: 3 };
    this.alias = { coin: 'cash', money: 'cash', success: 'build', place: 'build', fail: 'error', deny: 'error', boom: 'explosion', chime: 'diplomacy', toast: 'notify', siren: 'alarm', rocket: 'launch', milestone: 'fanfare', celebrate: 'fanfare', drums: 'war', lullaby: 'baby', demolish: 'bulldoze', select: 'click', pop: 'click' };
  }

  play(name) {
    name = this.alias[name] || name;
    const fn = this['_' + name];
    if (!fn) return false;
    const E = this.E, now = E.now;
    const gap = this.minGap[name] ?? 0.05;
    if (this.last[name] != null && now - this.last[name] < gap) return false;
    this.last[name] = now;
    fn.call(this, now + 0.005);
    return true;
  }

  duck(t, depth = 0.45, hold = 1.5, rec = 1.2) {
    const g = this.E.duck.gain;
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t); else g.cancelScheduledValues(t);
    g.setTargetAtTime(depth, t, 0.08);
    g.setTargetAtTime(1, t + hold, rec / 3);
  }

  // ---------- helpers ----------
  tone(dest, t, f, { type = 'sine', vel = 0.3, a = 0.004, tau = 0.1, dur = 0.5, f1 = null, glide = 0.1, detune = 0 } = {}) {
    const E = this.E; if (!E.take(1)) return null;
    const o = E.osc(type, f, t); if (detune) o.detune.value = detune;
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + glide);
    const g = E.gain(0);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + a); g.gain.setTargetAtTime(0, t + a, tau);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + Math.max(dur, a + tau * 6));
    E.track(o);
    return o;
  }

  // ---------- effects ----------
  _click(t) {
    this.tone(this.dry.input, t, 1500, { f1: 900, glide: 0.03, vel: 0.12, tau: 0.018, dur: 0.12 });
    this.tone(this.dry.input, t, 3100, { vel: 0.03, tau: 0.008, dur: 0.06, type: 'triangle' });
  }

  _build(t) {
    // thunk
    this.tone(this.low.input, t, 170, { f1: 52, glide: 0.14, vel: 0.65, tau: 0.09, dur: 0.6 });
    I.noiseHit(this.E, this.crunch.input, t, 0.4, { tau: 0.04, dur: 0.2, kind: 'brown' });
    // sparkle: rising major arpeggio on glock
    const base = 84 + Math.floor(Math.random() * 3) * 2;
    [0, 4, 7, 12].forEach((iv, i) => I.mallet(this.E, this.wet.input, t + 0.07 + i * 0.045, base + iv, 0.55 - i * 0.05, 'glock'));
    this.tone(this.wet.input, t + 0.25, mtof(base + 19), { vel: 0.03, tau: 0.25, dur: 1, type: 'sine' });
  }

  _road(t) {
    // gravel/asphalt "shhk" + soft tamp
    I.noiseHit(this.E, this.hiss.input, t, 0.45, { attack: 0.02, tau: 0.07, dur: 0.35, kind: 'white' });
    I.noiseHit(this.E, this.crunch.input, t + 0.05, 0.35, { tau: 0.05, dur: 0.25, kind: 'brown' });
    this.tone(this.low.input, t + 0.04, 120, { f1: 60, glide: 0.08, vel: 0.35, tau: 0.06, dur: 0.4 });
  }

  _zone(t) {
    // two-note marimba "bloop" from a pentatonic, like painting with colour
    const pent = [72, 74, 76, 79, 81];
    const a = pent[Math.floor(Math.random() * pent.length)];
    I.mallet(this.E, this.wet.input, t, a, 0.7, 'marimba');
    I.mallet(this.E, this.wet.input, t + 0.07, a + 7, 0.5, 'marimba');
    this.tone(this.dry.input, t, 400, { f1: 700, glide: 0.06, vel: 0.08, tau: 0.04, dur: 0.2, type: 'triangle' });
  }

  _bulldoze(t) {
    const E = this.E;
    // diesel rumble
    const o = this.tone(this.low.input, t, 48, { type: 'sawtooth', vel: 0.35, a: 0.03, tau: 0.25, dur: 0.9 });
    if (o) { const lfo = E.osc('square', 14, t); const lg = E.gain(12); lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + 0.9); }
    // crunch of collapsing walls
    for (let i = 0; i < 4; i++) I.noiseHit(E, this.crunch.input, t + 0.04 + i * rnd(0.05, 0.09), rnd(0.35, 0.6), { tau: rnd(0.03, 0.08), dur: 0.3, kind: i & 1 ? 'white' : 'brown', rate: rnd(0.5, 1) });
    I.noiseHit(E, this.low.input, t + 0.1, 0.5, { attack: 0.05, tau: 0.25, dur: 1.0, kind: 'brown' });
  }

  _error(t) {
    // polite but firm bureaucratic "nope"
    const lpDest = this.crunch.input;
    this.tone(lpDest, t, 311, { type: 'square', vel: 0.09, tau: 0.06, dur: 0.2 });
    this.tone(lpDest, t + 0.11, 233, { type: 'square', vel: 0.09, tau: 0.09, dur: 0.3 });
    this.tone(this.dry.input, t, 155, { vel: 0.15, tau: 0.1, dur: 0.4 });
  }

  _cash(t) {
    const E = this.E;
    // "cha" – coins rattling
    for (let i = 0; i < 3; i++) I.noiseHit(E, this.hiss.input, t + i * 0.025, 0.3, { tau: 0.015, dur: 0.06 });
    // "ching" – two bright metallic bells
    const bell = (tt, f, v) => {
      this.tone(this.wet.input, tt, f, { vel: v, tau: 0.35, dur: 1.6 });
      this.tone(this.wet.input, tt, f * 2.76, { vel: v * 0.35, tau: 0.12, dur: 0.8 });
      this.tone(this.wet.input, tt, f * 5.4, { vel: v * 0.15, tau: 0.05, dur: 0.4 });
    };
    bell(t + 0.07, mtof(95), 0.12);
    bell(t + 0.15, mtof(100), 0.14);
  }

  _fanfare(t) {
    const E = this.E, d = this.wet.input;
    this.duck(t, 0.3, 2.4, 2);
    const b = (tt, notes, dur, vel) => notes.forEach(n => I.brass(E, d, tt, n, vel, dur, { attack: 0.03, bright: 1.15 }));
    // da-da-da DAAA (in C, then lift to F)
    const s = 0.13;
    b(t, [67, 72], s * 0.8, 0.6); b(t + s, [67, 72], s * 0.8, 0.6); b(t + 2 * s, [67, 72], s * 0.8, 0.65);
    b(t + 3 * s, [60, 64, 67, 72], 0.75, 0.75);
    b(t + 3 * s + 0.8, [65, 69, 72, 77], 1.3, 0.85);
    // timpani + cymbal shimmer
    const tim = this.low.input;
    I.timpani(E, tim, this.crunch.input, t + 3 * s, 36, 0.9);
    I.timpani(E, tim, this.crunch.input, t + 3 * s + 0.8, 41, 1);
    I.noiseHit(E, this.hiss.input, t + 3 * s + 0.8, 0.25, { attack: 0.01, tau: 0.6, dur: 2.2 });
    [84, 88, 91, 96].forEach((n, i) => I.mallet(E, d, t + 3 * s + 0.82 + i * 0.06, n, 0.5, 'glock'));
  }

  _alarm(t) {
    const E = this.E;
    if (!E.take(1)) return;
    const o = E.osc('square', 660, t), lp = E.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
    const g = E.gain(0);
    for (let i = 0; i < 4; i++) { const tt = t + i * 0.36; o.frequency.setValueAtTime(i & 1 ? 520 : 690, tt); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.03); g.gain.setValueAtTime(0.07, t + 1.35); g.gain.linearRampToValueAtTime(0, t + 1.45);
    o.connect(lp); lp.connect(g); g.connect(this.wet.input);
    o.start(t); o.stop(t + 1.5); E.track(o);
  }

  _explosion(t) {
    const E = this.E;
    this.duck(t, 0.55, 0.6, 1);
    if (!E.take(1)) return;
    const s = E.noiseSrc('brown');
    const lp = E.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.8;
    lp.frequency.setValueAtTime(2600, t); lp.frequency.exponentialRampToValueAtTime(120, t + 1.6);
    const g = E.gain(0);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.95, t + 0.01); g.gain.setTargetAtTime(0, t + 0.05, 0.55);
    s.connect(lp); lp.connect(g); g.connect(this.wet.input);
    E.startNoise(s, t, 3); E.track(s);
    this.tone(this.dry.input, t, 90, { f1: 28, glide: 0.6, vel: 0.8, tau: 0.35, dur: 2 });
    I.noiseHit(E, this.hiss.input, t, 0.5, { tau: 0.05, dur: 0.2 });
  }

  _notify(t) {
    I.mallet(this.E, this.wet.input, t, 88, 0.42, 'glock');
    I.mallet(this.E, this.wet.input, t + 0.09, 95, 0.36, 'glock');
  }
  _news(t) { // subtler variant used for news toasts
    I.mallet(this.E, this.wet.input, t, 81, 0.25, 'kalimba');
    I.mallet(this.E, this.wet.input, t + 0.11, 88, 0.2, 'kalimba');
  }

  _baby(t) {
    // music-box Brahms lullaby (public domain) — for August & Angelina's little one
    const E = this.E, d = this.wet.input;
    const q = 0.34;
    const tune = [
      [76, 0.5], [76, 0.5], [79, 1.5], [76, 0.5], [76, 0.5], [79, 2], [76, 0.5], [79, 0.5], [84, 1], [83, 1.5], [81, 0.5], [81, 1], [79, 2],
    ];
    let tt = t;
    this.duck(t, 0.25, tune.reduce((a, n) => a + n[1], 0) * q + 0.5, 2.5);
    for (const [n, len] of tune) {
      I.mallet(E, d, tt, n + 12, 0.75, 'musicbox');
      tt += len * q;
    }
    // gentle bass notes underneath (I - V - I)
    [[60, 0], [64, 3], [60, 6], [65, 8.5], [67, 10]].forEach(([n, beat]) => I.mallet(E, d, t + beat * q, n, 0.32, 'musicbox'));
  }

  _war(t) {
    const E = this.E;
    this.duck(t, 0.4, 2.2, 1.5);
    const hit = (tt, f, v) => {
      this.tone(this.low.input, tt, f * 1.6, { f1: f, glide: 0.06, vel: v, tau: 0.22, dur: 1 });
      I.noiseHit(E, this.crunch.input, tt, v * 0.5, { tau: 0.04, dur: 0.15, kind: 'brown' });
    };
    const b = 0.16;
    const pat = [[0, 70, 0.9], [2, 70, 0.6], [3, 90, 0.5], [4, 70, 0.9], [6, 90, 0.6], [7, 90, 0.6], [8, 60, 1], [10, 70, 0.7], [11, 90, 0.6], [12, 60, 1]];
    for (const [s, f, v] of pat) hit(t + s * b, f, v);
    // low brass stab
    [43, 50].forEach(n => I.brass(E, this.wet.input, t + 12 * b, n, 0.7, 0.9, { attack: 0.02, bright: 0.9 }));
  }

  _diplomacy(t) {
    const notes = [74, 78, 81, 85, 88];
    notes.forEach((n, i) => I.mallet(this.E, this.wet.input, t + i * 0.085, n, 0.45 - i * 0.04, 'glock'));
    this.tone(this.wet.input, t, mtof(62), { vel: 0.05, a: 0.15, tau: 0.6, dur: 2.5, type: 'triangle' });
  }

  _launch(t) {
    const E = this.E;
    this.duck(t, 0.5, 3, 2);
    if (!E.take(1)) return;
    // rocket rumble swelling then receding
    const s = E.noiseSrc('brown');
    const lp = E.ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(180, t); lp.frequency.linearRampToValueAtTime(1400, t + 1.6); lp.frequency.exponentialRampToValueAtTime(250, t + 4.5);
    const g = E.gain(0);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.8, t + 1.4); g.gain.setTargetAtTime(0, t + 1.8, 0.9);
    s.connect(lp); lp.connect(g); g.connect(this.wet.input);
    E.startNoise(s, t, 5); E.track(s);
    this.tone(this.low.input, t, 38, { type: 'sawtooth', f1: 70, glide: 2.5, vel: 0.35, a: 0.8, tau: 0.8, dur: 4.5 });
    I.noiseHit(E, this.hiss.input, t + 0.4, 0.25, { attack: 0.6, tau: 0.6, dur: 3 });
  }
}
