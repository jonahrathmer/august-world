// Synth voices. Each function schedules one note at absolute time t into `dest` (a channel input).
// They create only short-lived nodes and stop them, so the browser can collect them.
import { mtof } from './engine.js';

const rnd = (a, b) => a + Math.random() * (b - a);

// Electric piano: 2-operator FM (ratio 1) for the warm "bark" + a quiet high tine partial.
export function ep(E, dest, t, m, vel = 0.6, dur = 1) {
  if (!E.take(1)) return;
  const c = E.ctx, f = mtof(m);
  const car = E.osc('sine', f, t); car.detune.value = rnd(-5, 5);
  const mod = E.osc('sine', f, t);
  const mg = c.createGain();
  const idx = f * (0.9 + vel * 1.6);
  mg.gain.setValueAtTime(idx, t);
  mg.gain.setTargetAtTime(f * 0.18, t + 0.005, 0.28);
  mod.connect(mg); mg.connect(car.frequency);
  const tine = E.osc('sine', f * 4.0, t);
  const tg = c.createGain();
  tg.gain.setValueAtTime(0, t); tg.gain.linearRampToValueAtTime(0.12 * vel, t + 0.002); tg.gain.setTargetAtTime(0, t + 0.003, 0.05);
  const amp = c.createGain();
  const peak = 0.16 * vel;
  const body = Math.max(0.5, 2.2 - (m - 48) * 0.035); // low notes ring longer
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(peak, t + 0.004);
  amp.gain.setTargetAtTime(peak * 0.25, t + 0.01, body);
  const rel = t + Math.max(0.08, dur);
  amp.gain.setTargetAtTime(0, rel, 0.14);
  car.connect(amp); tine.connect(tg); tg.connect(amp); amp.connect(dest);
  const end = rel + 0.9;
  car.start(t); mod.start(t); tine.start(t);
  car.stop(end); mod.stop(end); tine.stop(t + 0.3);
  E.track(car);
}

// Mellow upright-ish bass: triangle + sine sub with a soft pluck.
export function bass(E, dest, t, m, vel = 0.7, dur = 0.5) {
  if (!E.take(1)) return;
  const c = E.ctx, f = mtof(m);
  const a = E.osc('triangle', f, t);
  const b = E.osc('sine', f, t);
  const amp = c.createGain();
  const pk = 0.42 * vel;
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(pk, t + 0.012);
  amp.gain.setTargetAtTime(pk * 0.55, t + 0.02, 0.18);
  const rel = t + Math.max(0.1, dur);
  amp.gain.setTargetAtTime(0, rel, 0.07);
  const bg = c.createGain(); bg.gain.value = 0.9;
  a.connect(amp); b.connect(bg); bg.connect(amp); amp.connect(dest);
  const end = rel + 0.45;
  a.start(t); b.start(t); a.stop(end); b.stop(end);
  E.track(a);
}

// Marimba (wood) / kalimba (metal tine) / musicbox: decaying sines with an inharmonic upper partial.
const MALLET = {
  marimba: { p2: 3.99, g2: 0.28, tau: 0.32, tau2: 0.05, peak: 0.22 },
  kalimba: { p2: 5.43, g2: 0.16, tau: 0.75, tau2: 0.09, peak: 0.17 },
  musicbox: { p2: 3.0, g2: 0.32, tau: 0.9, tau2: 0.25, peak: 0.16, p3: 6.8, g3: 0.08 },
  glock: { p2: 2.76, g2: 0.3, tau: 1.3, tau2: 0.35, peak: 0.12, p3: 5.4, g3: 0.1 },
};
export function mallet(E, dest, t, m, vel = 0.6, kind = 'marimba') {
  if (!E.take(1)) return;
  const c = E.ctx, f = mtof(m), k = MALLET[kind] || MALLET.marimba;
  const o1 = E.osc('sine', f, t);
  const o2 = E.osc('sine', f * k.p2, t);
  const g1 = c.createGain(), g2 = c.createGain();
  g1.gain.setValueAtTime(0, t); g1.gain.linearRampToValueAtTime(k.peak * vel, t + 0.002); g1.gain.setTargetAtTime(0, t + 0.004, k.tau);
  g2.gain.setValueAtTime(0, t); g2.gain.linearRampToValueAtTime(k.peak * vel * k.g2, t + 0.001); g2.gain.setTargetAtTime(0, t + 0.002, k.tau2);
  o1.connect(g1); o2.connect(g2); g1.connect(dest); g2.connect(dest);
  const end = t + k.tau * 6;
  o1.start(t); o2.start(t); o1.stop(end); o2.stop(t + k.tau2 * 7 + 0.05);
  if (k.p3) {
    const o3 = E.osc('sine', f * k.p3, t); const g3 = c.createGain();
    g3.gain.setValueAtTime(0, t); g3.gain.linearRampToValueAtTime(k.peak * vel * k.g3, t + 0.001); g3.gain.setTargetAtTime(0, t + 0.002, k.tau2 * 0.6);
    o3.connect(g3); g3.connect(dest); o3.start(t); o3.stop(t + k.tau2 * 5 + 0.05);
  }
  E.track(o1);
}

// Sustained ensemble voice (pads / strings). Returns a handle with release(t) so moods can fade it out early.
export function pad(E, dest, t, m, vel = 0.5, dur = 4, { attack = 1.2, release = 2.2, type = 'sawtooth', spread = 8, layers = 2, sub = 0 } = {}) {
  if (!E.take(1)) return null;
  const c = E.ctx, f = mtof(m);
  const amp = c.createGain();
  const pk = 0.07 * vel;
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(pk, t + attack);
  const oscs = [];
  for (let i = 0; i < layers; i++) {
    const o = E.osc(type, f, t);
    o.detune.value = layers === 1 ? 0 : (i / (layers - 1) * 2 - 1) * spread + rnd(-2, 2);
    o.connect(amp); oscs.push(o);
  }
  if (sub) { const o = E.osc('sine', f / 2, t); const sg = c.createGain(); sg.gain.value = sub; o.connect(sg); sg.connect(amp); oscs.push(o); }
  amp.connect(dest);
  let end = t + dur + release * 4;
  amp.gain.setTargetAtTime(0, t + dur, release);
  for (const o of oscs) { o.start(t); o.stop(end); }
  E.track(oscs[0]);
  return {
    release(at, r = 1.2) {
      if (at >= end) return;
      try {
        if (amp.gain.cancelAndHoldAtTime) amp.gain.cancelAndHoldAtTime(at); else amp.gain.cancelScheduledValues(at);
        amp.gain.setTargetAtTime(0, at, r / 3);
        const e2 = at + r * 2;
        if (e2 < end) for (const o of oscs) o.stop(e2);
        end = e2;
      } catch { /* already stopped */ }
    },
  };
}

// Brass: detuned saws through a per-voice lowpass whose cutoff "blats" open.
export function brass(E, dest, t, m, vel = 0.7, dur = 1, { attack = 0.06, bright = 1 } = {}) {
  if (!E.take(1)) return;
  const c = E.ctx, f = mtof(m);
  const a = E.osc('sawtooth', f, t), b = E.osc('sawtooth', f, t);
  a.detune.value = -6; b.detune.value = 6;
  // gentle vibrato coming in late
  const vib = E.osc('sine', 5.2, t); const vg = c.createGain();
  vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(9, t + Math.min(0.6, dur));
  vib.connect(vg); vg.connect(a.detune); vg.connect(b.detune);
  const flt = c.createBiquadFilter(); flt.type = 'lowpass'; flt.Q.value = 1.2;
  const fc = Math.min(5200, f * 6 * bright);
  flt.frequency.setValueAtTime(f * 1.2, t);
  flt.frequency.linearRampToValueAtTime(fc, t + attack + 0.04);
  flt.frequency.setTargetAtTime(fc * 0.6, t + attack + 0.05, 0.3);
  const amp = c.createGain(); const pk = 0.1 * vel;
  amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(pk, t + attack);
  amp.gain.setTargetAtTime(pk * 0.75, t + attack, 0.25);
  amp.gain.setTargetAtTime(0, t + dur, 0.12);
  a.connect(flt); b.connect(flt); flt.connect(amp); amp.connect(dest);
  const end = t + dur + 0.8;
  a.start(t); b.start(t); vib.start(t); a.stop(end); b.stop(end); vib.stop(end);
  E.track(a);
}

// Lead "choir/flute": sine+triangle with vibrato, soft attack.
export function lead(E, dest, t, m, vel = 0.5, dur = 1) {
  if (!E.take(1)) return;
  const c = E.ctx, f = mtof(m);
  const a = E.osc('triangle', f, t), b = E.osc('sine', f * 2, t);
  const vib = E.osc('sine', 5.0, t); const vg = c.createGain();
  vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(12, t + Math.min(0.8, dur * 0.7));
  vib.connect(vg); vg.connect(a.detune); vg.connect(b.detune);
  const bg = c.createGain(); bg.gain.value = 0.18;
  const amp = c.createGain(); const pk = 0.12 * vel;
  amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(pk, t + 0.09);
  amp.gain.setTargetAtTime(0, t + dur, 0.18);
  a.connect(amp); b.connect(bg); bg.connect(amp); amp.connect(dest);
  const end = t + dur + 1;
  a.start(t); b.start(t); vib.start(t); a.stop(end); b.stop(end); vib.stop(end);
  E.track(a);
}

// ---- percussion ----
export function kick(E, dest, t, vel = 0.8, { f0 = 115, f1 = 44, tau = 0.13 } = {}) {
  if (!E.take(1)) return;
  const c = E.ctx;
  const o = E.osc('sine', f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + 0.11);
  const g = c.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.75 * vel, t + 0.004); g.gain.setTargetAtTime(0, t + 0.01, tau);
  o.connect(g); g.connect(dest);
  o.start(t); o.stop(t + tau * 7);
  E.track(o);
}

// noise burst through the channel's own filter (shaker / rim / brush / crunch)
export function noiseHit(E, dest, t, vel = 0.5, { attack = 0.002, tau = 0.03, dur = 0.2, kind = 'white', rate = 1 } = {}) {
  if (!E.take(1)) return;
  const c = E.ctx;
  const s = E.noiseSrc(kind); s.playbackRate.value = rate;
  const g = c.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + attack); g.gain.setTargetAtTime(0, t + attack, tau);
  s.connect(g); g.connect(dest);
  E.startNoise(s, t, dur);
  E.track(s);
}

export function rim(E, dest, t, vel = 0.5) {
  noiseHit(E, dest, t, 0.5 * vel, { tau: 0.012, dur: 0.08 });
  if (!E.take(1)) return;
  const c = E.ctx;
  const o = E.osc('triangle', 1720, t); const g = c.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22 * vel, t + 0.001); g.gain.setTargetAtTime(0, t + 0.002, 0.012);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.1);
  E.track(o);
}

export function timpani(E, dest, noiseDest, t, m, vel = 0.8) {
  if (!E.take(1)) return;
  const c = E.ctx, f = mtof(m);
  const a = E.osc('sine', f * 1.05, t), b = E.osc('sine', f * 1.5, t);
  a.frequency.exponentialRampToValueAtTime(f, t + 0.12);
  const g = c.createGain(), g2 = c.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.6 * vel, t + 0.008); g.gain.setTargetAtTime(0, t + 0.02, 0.55);
  g2.gain.setValueAtTime(0, t); g2.gain.linearRampToValueAtTime(0.18 * vel, t + 0.006); g2.gain.setTargetAtTime(0, t + 0.01, 0.25);
  a.connect(g); b.connect(g2); g.connect(dest); g2.connect(dest);
  a.start(t); b.start(t); a.stop(t + 3.5); b.stop(t + 1.8);
  E.track(a);
  noiseHit(E, noiseDest, t, 0.35 * vel, { tau: 0.05, dur: 0.3, kind: 'brown' });
}
