// Audio engine: master chain (bus gains -> compressor -> limiter -> mute -> out), generated reverb,
// shared noise buffers, reusable "channels" (insert filter + pan + reverb send) and voice accounting.
// Everything is created once; per-note code only creates the unavoidable one-shot source nodes.

export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class AudioEngine {
  constructor(ctx) {
    this.ctx = ctx;
    const c = ctx;
    this.sr = c.sampleRate;
    this.voices = 0;          // active transient voices (for polyphony caps)
    this.maxVoices = 110;   // hard cap for everything
    this.musicCap = 64;     // music stops adding notes above this so SFX always have headroom

    // ---- master chain ----
    this.sum = c.createGain(); this.sum.gain.value = 0.9;
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -18; this.comp.knee.value = 14; this.comp.ratio.value = 3;
    this.comp.attack.value = 0.008; this.comp.release.value = 0.28;
    this.limiter = c.createDynamicsCompressor();
    this.limiter.threshold.value = -2.5; this.limiter.knee.value = 0; this.limiter.ratio.value = 20;
    this.limiter.attack.value = 0.002; this.limiter.release.value = 0.12;
    this.master = c.createGain(); this.master.gain.value = 1;
    this.sum.connect(this.comp); this.comp.connect(this.limiter); this.limiter.connect(this.master);
    this.master.connect(c.destination);

    // ---- reverb (generated impulse response) ----
    this.revIn = c.createGain(); this.revIn.gain.value = 1;
    const lowcut = c.createBiquadFilter(); lowcut.type = 'highpass'; lowcut.frequency.value = 220;
    this.reverb = c.createConvolver();
    this.reverb.normalize = true;
    this.reverb.buffer = makeImpulse(c, 3.0, 2.6);
    const revOut = c.createGain(); revOut.gain.value = 0.55;
    this.revIn.connect(lowcut); lowcut.connect(this.reverb); this.reverb.connect(revOut); revOut.connect(this.sum);

    // ---- buses ----
    this.bus = {};
    for (const name of ['music', 'amb', 'sfx']) {
      const g = c.createGain(); g.gain.value = 0;
      g.connect(this.sum); this.bus[name] = g;
    }
    // music has an extra ducking stage (fanfares / lullaby push the music down a bit)
    this.duck = c.createGain(); this.duck.gain.value = 1;
    this.duck.connect(this.bus.music);

    // ---- noise buffers ----
    this.white = makeNoise(c, 2.5, 'white');
    this.brown = makeNoise(c, 6, 'brown');
    this.pink = makeNoise(c, 4, 'pink');
  }

  get now() { return this.ctx.currentTime; }

  // A reusable mixer channel: input -> [filter] -> gain -> [pan] -> bus (+ reverb send)
  channel(busName, { gain = 1, wet = 0.2, pan = 0, filter = null, autopan = 0, autopanRate = 0.2 } = {}) {
    const c = this.ctx;
    const input = c.createGain();
    let node = input;
    let flt = null;
    if (filter) {
      flt = c.createBiquadFilter();
      flt.type = filter.type || 'lowpass';
      flt.frequency.value = filter.freq ?? 2000;
      flt.Q.value = filter.Q ?? 0.7;
      if (filter.gain != null) flt.gain.value = filter.gain;
      node.connect(flt); node = flt;
    }
    const g = c.createGain(); g.gain.value = gain;
    node.connect(g); node = g;
    let panner = null;
    if (pan || autopan) {
      panner = c.createStereoPanner(); panner.pan.value = pan;
      if (autopan) {
        const lfo = c.createOscillator(); lfo.frequency.value = autopanRate;
        const lg = c.createGain(); lg.gain.value = autopan;
        lfo.connect(lg); lg.connect(panner.pan); lfo.start();
      }
      node.connect(panner); node = panner;
    }
    const dest = busName === 'music' ? this.duck : this.bus[busName];
    node.connect(dest);
    const send = c.createGain(); send.gain.value = wet;
    node.connect(send); send.connect(this.revIn);
    return { input, gain: g, filter: flt, send, pan: panner };
  }

  // voice accounting: call when creating a transient voice; returns false if over budget
  take(n = 1) { if (this.voices + n > this.maxVoices) return false; this.voices += n; return true; }
  // attach to the node that ends last
  track(src, n = 1) { src.onended = () => { this.voices -= n; }; }

  osc(type, freq, t) {
    const o = this.ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    return o;
  }
  gain(v = 0) { const g = this.ctx.createGain(); g.gain.value = v; return g; }
  noiseSrc(kind = 'white', t = 0, loop = false) {
    const s = this.ctx.createBufferSource();
    s.buffer = this[kind] || this.white;
    s.loop = loop;
    return s;
  }
  // start a noise source at a random offset inside the buffer
  startNoise(src, t, dur) {
    const len = src.buffer.duration;
    const off = Math.random() * Math.max(0.01, len - dur - 0.05);
    src.start(t, off);
    src.stop(t + dur + 0.02);
  }
}

// ---- buffer generators ----
function makeNoise(c, seconds, kind) {
  const n = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  if (kind === 'white') {
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  } else if (kind === 'brown') {
    let last = 0;
    for (let i = 0; i < n; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) * 0.997;
      d[i] = last * 3.2;
    }
  } else { // pink (Paul Kellet economy)
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18;
    }
  }
  // crossfade the ends so the buffer loops seamlessly
  const xf = Math.floor(c.sampleRate * 0.25);
  for (let i = 0; i < xf; i++) {
    const a = i / xf;
    d[i] = d[i] * a + d[n - xf + i] * (1 - a);
  }
  // normalise
  let peak = 0; for (let i = 0; i < n - xf; i++) peak = Math.max(peak, Math.abs(d[i]));
  const k = peak > 0 ? 0.9 / peak : 1;
  const out = c.createBuffer(1, n - xf, c.sampleRate);
  const o = out.getChannelData(0);
  for (let i = 0; i < n - xf; i++) o[i] = d[i] * k;
  return out;
}

// Stereo hall-ish impulse: pre-delay, early reflections, exponentially decaying noise that darkens over time.
function makeImpulse(c, seconds, decay) {
  const sr = c.sampleRate;
  const n = Math.floor(sr * seconds);
  const buf = c.createBuffer(2, n, sr);
  const pre = Math.floor(sr * 0.022);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = pre; i < n; i++) {
      const t = (i - pre) / sr;
      const env = Math.pow(1 - t / (seconds), decay) * Math.exp(-t * 1.6);
      // one-pole lowpass whose cutoff falls over time -> darker tail
      const k = 0.62 - 0.5 * Math.min(1, t / seconds);
      lp += k * ((Math.random() * 2 - 1) - lp);
      d[i] = lp * env;
    }
    // a few early reflections
    for (let r = 0; r < 8; r++) {
      const at = pre + Math.floor(sr * (0.008 + Math.random() * 0.07));
      if (at < n) d[at] += (Math.random() < 0.5 ? -1 : 1) * (0.5 - r * 0.05);
    }
  }
  return buf;
}
