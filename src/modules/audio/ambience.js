// Ambience: ocean waves (persistent filtered-noise layers with slow LFOs), city hum scaled by population,
// crickets at night (persistent AM oscillators), and occasional seagulls / tropical birds / distant horns.
const rnd = (a, b) => a + Math.random() * (b - a);

export class Ambience {
  constructor(E) {
    this.E = E;
    const c = E.ctx;
    const bus = E.bus.amb;
    const mk = (g = 0) => { const n = c.createGain(); n.gain.value = g; return n; };
    const flt = (type, f, q = 0.7) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
    const lfo = (rate, depth, param, wave = null) => {
      const o = c.createOscillator(); o.frequency.value = rate;
      if (wave) o.setPeriodicWave(wave);
      const g = mk(depth); o.connect(g); g.connect(param); o.start(); return o;
    };
    const loop = (buf) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, Math.random() * buf.duration * 0.9); return s; };
    // "swell" shape: quick rise (the wave breaking) and a long, smooth recede
    const sr = new Float32Array(12), si = new Float32Array(12);
    for (let n = 1; n < 12; n++) si[n] = Math.pow(-1, n) * Math.pow(0.72, n) / n;
    const swell = c.createPeriodicWave(sr, si);

    // sends to reverb
    const send = mk(0.18); send.connect(E.revIn);

    // ---------- ocean ----------
    this.ocean = mk(0); this.ocean.connect(bus); this.ocean.connect(send);
    const brown = loop(E.brown), white = loop(E.white);
    [[-0.6, 0.083], [0.6, 0.067]].forEach(([pan, rate]) => {
      const oceanHP = flt('highpass', 85, 0.5); loop(E.pink).connect(oceanHP);
      const p = c.createStereoPanner(); p.pan.value = pan; p.connect(this.ocean);
      // body of the wave
      const lp = flt('lowpass', 520, 0.3); const g = mk(0.3);
      oceanHP.connect(lp); lp.connect(g); g.connect(p);
      lfo(rate, 0.3, g.gain, swell);
      lfo(rate * 0.29, 0.06, g.gain);
      lfo(rate, 380, lp.frequency, swell); // brighter as the wave breaks
      // foam / wash
      const bp = flt('bandpass', 1700, 0.4); const gf = mk(0.035);
      white.connect(bp); bp.connect(gf); gf.connect(p);
      lfo(rate, 0.04, gf.gain, swell);
    });

    // ---------- city hum ----------
    this.city = mk(0); this.city.connect(bus); this.city.connect(send);
    const cityLow = flt('lowpass', 150, 0.5); const gl = mk(0.55);
    brown.connect(cityLow); cityLow.connect(gl); gl.connect(this.city);
    const traffic = flt('bandpass', 720, 0.5); const gt = mk(0.08);
    white.connect(traffic); traffic.connect(gt); gt.connect(this.city);
    lfo(0.05, 0.04, gt.gain); lfo(0.031, 220, traffic.frequency);
    // faint mains-like hum of a busy city (very low)
    const hum = c.createOscillator(); hum.frequency.value = 55; const hg = mk(0.025);
    hum.connect(hg); hg.connect(this.city); hum.start();

    // ---------- crickets ----------
    this.crickets = mk(0); this.crickets.connect(bus);
    const csend = mk(0.5); this.crickets.connect(csend); csend.connect(E.revIn);
    const duty = 0.32;
    const real = new Float32Array(24), imag = new Float32Array(24);
    for (let n = 1; n < 24; n++) real[n] = 2 * Math.sin(n * Math.PI * duty) / (n * Math.PI);
    const pulse = c.createPeriodicWave(real, imag, { disableNormalization: true });
    [[4520, 31, 1.9, -0.55], [4870, 27, 2.35, 0.5], [4210, 34, 1.55, 0.05]].forEach(([f, am, rate, pan]) => {
      const o = c.createOscillator(); o.frequency.value = f;
      const g1 = mk(0.5); const g2 = mk(duty); const g3 = mk(0.6);
      const p = c.createStereoPanner(); p.pan.value = pan;
      o.connect(g1); g1.connect(g2); g2.connect(g3); g3.connect(p); p.connect(this.crickets);
      lfo(am, 0.5, g1.gain);
      const gate = c.createOscillator(); gate.setPeriodicWave(pulse); gate.frequency.value = rate;
      gate.connect(g2.gain); gate.start();
      lfo(rnd(0.05, 0.12), 0.45, g3.gain); // they pause and resume
      o.start();
    });

    // ---------- one-shot critters ----------
    this.critter = mk(1);
    this.critPan = c.createStereoPanner();
    this.critter.connect(this.critPan); this.critPan.connect(bus);
    const cs = mk(0.35); this.critPan.connect(cs); cs.connect(E.revIn);
    this.gullT = rnd(4, 9); this.birdT = rnd(2, 6); this.hornT = rnd(20, 40);
    this.level = { ocean: -1, city: -1, crickets: -1 };
  }

  _set(node, key, v, tau = 1.2) {
    if (Math.abs(this.level[key] - v) < 0.004) return;
    this.level[key] = v;
    node.gain.setTargetAtTime(v, this.E.now, tau);
  }

  // env: { night 0..1, pop, zoom 0..1 (1 = close), title bool }
  update(dt, env) {
    const night = env.night || 0;
    const title = !!env.title;
    const zoom = env.zoom ?? 0.7;
    const popK = Math.min(1, Math.log10(1 + (env.pop || 0)) / 4.6);
    this._set(this.ocean, 'ocean', title ? 0.12 : (0.42 + 0.18 * (1 - zoom)) * (1 - 0.25 * night));
    this._set(this.city, 'city', title ? 0 : popK * (0.25 + 0.75 * zoom) * (1 - 0.45 * night) * 0.9);
    this._set(this.crickets, 'crickets', title ? 0 : Math.max(0, night - 0.35) / 0.65 * 0.05 * (0.6 + 0.4 * zoom), 2.5);
    if (title) return;
    const day = night < 0.3;
    this.gullT -= dt; this.birdT -= dt; this.hornT -= dt;
    if (this.gullT <= 0) { this.gullT = rnd(9, 24); if (day) this.gull(); }
    if (this.birdT <= 0) { this.birdT = rnd(5, 13); if (day && popK < 0.75) this.bird(0.6 * (1 - popK)); }
    if (this.hornT <= 0) { this.hornT = rnd(18, 50); if ((env.pop || 0) > 1500 && night < 0.6 && zoom > 0.35) this.horn(); }
  }

  gull() {
    const E = this.E, c = E.ctx, t = E.now + 0.05;
    if (!E.take(1)) return;
    this.critPan.pan.setValueAtTime(rnd(-0.8, 0.8), t);
    const calls = 2 + Math.floor(Math.random() * 3);
    const o = c.createOscillator(); o.type = 'sawtooth';
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 2.2;
    const g = c.createGain(); g.gain.value = 0;
    const vol = rnd(0.025, 0.05);
    let tt = t;
    const base = rnd(1150, 1450);
    for (let k = 0; k < calls; k++) {
      const len = k === calls - 1 ? 0.42 : rnd(0.2, 0.3);
      o.frequency.setValueAtTime(base, tt);
      o.frequency.linearRampToValueAtTime(base * 1.45, tt + 0.05);
      o.frequency.exponentialRampToValueAtTime(base * 0.72, tt + len);
      g.gain.setValueAtTime(0, tt);
      g.gain.linearRampToValueAtTime(vol, tt + 0.03);
      g.gain.setTargetAtTime(0, tt + len * 0.65, 0.05);
      tt += len + rnd(0.06, 0.16);
    }
    o.connect(bp); bp.connect(g); g.connect(this.critter);
    o.start(t); o.stop(tt + 0.3);
    E.track(o);
  }

  bird(vol = 0.5) {
    const E = this.E, c = E.ctx; let t = E.now + 0.05;
    if (!E.take(1)) return;
    this.critPan.pan.setValueAtTime(rnd(-0.9, 0.9), t);
    const o = c.createOscillator(); o.type = 'sine';
    const g = c.createGain(); g.gain.value = 0;
    const n = 3 + Math.floor(Math.random() * 5);
    const f0 = rnd(2600, 3600); const t0 = t;
    for (let k = 0; k < n; k++) {
      const len = rnd(0.05, 0.09);
      o.frequency.setValueAtTime(f0 * rnd(0.9, 1.05), t);
      o.frequency.exponentialRampToValueAtTime(f0 * rnd(1.25, 1.6), t + len);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.022 * vol, t + 0.01); g.gain.linearRampToValueAtTime(0, t + len);
      t += len + rnd(0.04, 0.12);
    }
    o.connect(g); g.connect(this.critter);
    o.start(t0); o.stop(t + 0.1);
    E.track(o);
  }

  horn() {
    const E = this.E, c = E.ctx; const t = E.now + 0.05;
    if (!E.take(1)) return;
    this.critPan.pan.setValueAtTime(rnd(-0.7, 0.7), t);
    const a = c.createOscillator(), b = c.createOscillator(); a.type = b.type = 'square';
    const f = rnd(380, 460); a.frequency.value = f; b.frequency.value = f * 1.26;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100;
    const g = c.createGain(); g.gain.value = 0;
    const v = 0.012;
    const beeps = Math.random() < 0.5 ? 1 : 2;
    let tt = t;
    for (let k = 0; k < beeps; k++) {
      const len = beeps === 1 ? 0.35 : 0.14;
      g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(v, tt + 0.01); g.gain.setValueAtTime(v, tt + len); g.gain.linearRampToValueAtTime(0, tt + len + 0.03);
      tt += len + 0.09;
    }
    a.connect(lp); b.connect(lp); lp.connect(g); g.connect(this.critter);
    a.start(t); b.start(t); a.stop(tt + 0.1); b.stop(tt + 0.1);
    E.track(a);
  }
}
