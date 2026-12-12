// Generative soundtrack. Three moods:
//   'day'   — tropical lo-fi bossa: FM electric piano comping, mellow bass, brushed kit, marimba/kalimba melodies
//   'night' — slow ambient pads, sparse kalimba twinkles, soft Rhodes
//   'title' — cinematic: string ensemble, ostinato, timpani, brass/choir theme
// Notes are scheduled slightly ahead of time by scheduleUntil(t) (called from a lookahead timer).
import * as I from './instruments.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const chance = (p) => Math.random() < p;

// chord qualities: intervals above the root (root itself is played by the bass)
const Q = {
  maj9: [4, 7, 11, 14], maj7: [4, 7, 11], '69': [4, 7, 9, 14], m9: [3, 7, 10, 14], m7: [3, 7, 10], m11: [3, 10, 14, 17],
  '9': [4, 7, 10, 14], '13': [4, 10, 14, 21], '7#9': [4, 10, 15], '7#11': [4, 10, 14, 18], '9sus': [5, 7, 10, 14],
  '7b9': [4, 10, 13], m: [3, 7], M: [4, 7], madd9: [3, 7, 14], add9: [4, 7, 14], sus2: [2, 7],
};

const MAJ_PENTA = [0, 2, 4, 7, 9];
const MIN_PENTA = [0, 3, 5, 7, 10];

// [degree (semitones above key), quality]
const DAY_PROGS = [
  { chords: [[0, 'maj9'], [9, 'm9'], [2, 'm9'], [7, '13']], scale: MAJ_PENTA },
  { chords: [[2, 'm9'], [7, '13'], [0, 'maj9'], [0, '69']], scale: MAJ_PENTA },
  { chords: [[0, 'maj9'], [2, '7#11'], [2, 'm9'], [1, '9']], scale: MAJ_PENTA },          // Ipanema-ish
  { chords: [[5, 'maj9'], [4, '7#9'], [9, 'm9'], [7, '9sus']], scale: MAJ_PENTA },         // two-of-us-ish
  { chords: [[9, 'm9'], [5, 'maj9'], [2, 'm9'], [7, '9sus']], scale: MAJ_PENTA },
  { chords: [[0, 'm9'], [5, 'm9'], [10, '13'], [3, 'maj9']], scale: MIN_PENTA },          // minor bossa
  { chords: [[5, 'maj9'], [7, '9sus'], [4, 'm7'], [9, 'm9']], scale: MAJ_PENTA },
];
const NIGHT_PROGS = [
  { chords: [[0, 'maj9'], [5, 'maj9'], [9, 'm9'], [7, '9sus']], scale: MAJ_PENTA },
  { chords: [[9, 'm11'], [5, 'maj9'], [0, '69'], [7, 'add9']], scale: MAJ_PENTA },
  { chords: [[0, 'm9'], [8, 'maj9'], [3, 'maj9'], [10, '9sus']], scale: MIN_PENTA },
];
// title: D minor-ish epic progressions with a hand-written heroic theme (steps are 16ths inside a 2-bar chord)
const TITLE_PROGS = [
  {
    chords: [[0, 'madd9'], [8, 'add9'], [3, 'M'], [10, 'M']],
    theme: [
      [[0, 69, 8], [8, 74, 8], [16, 77, 12], [28, 76, 4]],
      [[0, 74, 12], [12, 72, 4], [16, 70, 8], [24, 65, 8]],
      [[0, 69, 8], [8, 72, 8], [16, 77, 8], [24, 79, 8]],
      [[0, 76, 16], [16, 79, 8], [24, 76, 8]],
    ],
  },
  {
    chords: [[0, 'm'], [8, 'M'], [5, 'm'], [7, 'M']],
    theme: [
      [[0, 81, 8], [8, 77, 8], [16, 74, 12], [28, 76, 4]],
      [[0, 77, 12], [12, 74, 4], [16, 70, 16]],
      [[0, 67, 8], [8, 70, 8], [16, 74, 8], [24, 79, 8]],
      [[0, 76, 8], [8, 73, 8], [16, 69, 16]],
    ],
  },
];

// bossa comping patterns: [step, length in 16ths]
const COMPS = [
  [[0, 5], [6, 4], [12, 4]],
  [[0, 3], [3, 3], [8, 2], [10, 6]],
  [[0, 2], [6, 2], [10, 4], [14, 2]],
  [[2, 4], [6, 2], [10, 4], [14, 2]],
  [[0, 6], [6, 6], [14, 2]],
];
const SPARSE_COMP = [[0, 10], [10, 6]];
const RHYTHMS = [
  [[0, 2], [2, 2], [4, 4], [10, 2], [12, 4]],
  [[0, 3], [3, 3], [6, 2], [8, 6]],
  [[2, 2], [4, 2], [6, 2], [8, 2], [10, 6]],
  [[0, 6], [6, 2], [8, 2], [10, 2], [12, 4]],
  [[4, 2], [6, 2], [8, 4], [12, 2], [14, 2]],
  [[0, 4], [6, 2], [8, 2], [12, 4]],
];

const DAY_SECTIONS = {
  intro: { bars: 4, ep: 'sparse', shaker: 0.6, pad: true, crackle: 1 },
  groove: { bars: 8, ep: 'comp', bass: 1, kick: 1, rim: 1, shaker: 1, brush: 1, crackle: 0.7 },
  melody: { bars: 8, ep: 'comp', bass: 1, kick: 1, rim: 1, shaker: 1, brush: 1, mel: 1, crackle: 0.6 },
  kalimba: { bars: 8, ep: 'comp', bass: 1, shaker: 0.8, rim: 0.6, arp: 1, crackle: 0.8 },
  break: { bars: 4, ep: 'sparse', bass: 0.6, pad: true, arp: 0.5, crackle: 1 },
};
const DAY_FORMS = [
  ['intro', 'groove', 'melody', 'kalimba', 'melody', 'break'],
  ['intro', 'kalimba', 'groove', 'melody', 'break', 'melody'],
  ['break', 'groove', 'melody', 'groove', 'kalimba', 'melody'],
];
const NIGHT_SECTIONS = {
  drift: { bars: 8, pad: 1, ep: 0.5, twinkle: 0.18 },
  stars: { bars: 8, pad: 1, ep: 0.3, twinkle: 0.4, bass: 1 },
  glow: { bars: 8, pad: 1, ep: 0.7, twinkle: 0.25, bass: 1, shaker: 0.25 },
};
const NIGHT_FORMS = [['drift', 'stars', 'glow', 'stars'], ['stars', 'drift', 'glow', 'drift']];
const TITLE_SECTIONS = {
  rise: { bars: 4, strings: 1, timp: 1, low: 1, brass: 1, glock: 0.5 },
  theme: { bars: 16, strings: 1, timp: 1, low: 1, ostinato: 1, theme: 'lead' },
  climax: { bars: 16, strings: 1, high: 1, timp: 1, low: 1, ostinato: 1, theme: 'brass', brass: 1, rolls: 1, glock: 1 },
  calm: { bars: 8, strings: 1, glock: 1, low: 1 },
};
const TITLE_FORM = ['rise', 'theme', 'climax', 'calm', 'theme', 'climax', 'calm'];

export const TRACK_NAMES = {
  day: [
    'Bossa Nova for a Flat Tax', 'Ipanema Free Port', 'Low-Tax Lo-Fi (beats to deregulate to)', 'Sunset over Koh Samui',
    'Copenhagen, but Warmer', 'Hygge in the Tropics', 'Samba de Laissez-Faire', 'No Paperwork Required',
    'The Invisible Hand Plays Rhodes', 'Minimal State, Maximal Chill', 'Pattaya Afterglow', 'Coconut Free Trade Agreement',
    'Mango Season, Zero VAT', 'Rio Without Customs Forms', 'Smørrebrød on the Beach', 'Angelina Hums Along',
  ],
  night: [
    'Stars over a Tax Haven', 'Nordic Lullaby for Tropical Nights', 'Bangkok, 3 AM', 'The Central Bank Is Asleep',
    "Angelina's Night Garden", 'Midnight in the Free Port', 'Moonlight Without Bureaucrats', 'White Nights, Warm Sea',
  ],
  title: ['Overture of the Free Republic', 'Anthem for a Nation of One', 'Fanfare for the Uncommon Founder'],
};

export class Music {
  constructor(E) {
    this.E = E;
    const ch = this.ch = {};
    ch.ep = E.channel('music', { gain: 0.95, wet: 0.28, autopan: 0.38, autopanRate: 0.17, filter: { type: 'lowpass', freq: 3400, Q: 0.4 } });
    ch.bass = E.channel('music', { gain: 0.72, wet: 0.04, filter: { type: 'lowpass', freq: 700, Q: 0.6 } });
    ch.kick = E.channel('music', { gain: 0.7, wet: 0.03 });
    ch.rim = E.channel('music', { gain: 0.42, wet: 0.18, pan: -0.28, filter: { type: 'bandpass', freq: 1900, Q: 2.5 } });
    ch.shaker = E.channel('music', { gain: 0.11, wet: 0.08, pan: 0.32, filter: { type: 'highpass', freq: 6200, Q: 0.8 } });
    ch.brush = E.channel('music', { gain: 0.1, wet: 0.22, pan: 0.08, filter: { type: 'bandpass', freq: 3000, Q: 0.6 } });
    ch.mel = E.channel('music', { gain: 0.85, wet: 0.32, pan: 0.18 });
    ch.arp = E.channel('music', { gain: 0.75, wet: 0.45, pan: -0.15, autopan: 0.3, autopanRate: 0.07 });
    ch.pad = E.channel('music', { gain: 0.75, wet: 0.55, filter: { type: 'lowpass', freq: 1300, Q: 0.6 } });
    ch.strings = E.channel('music', { gain: 0.85, wet: 0.6, filter: { type: 'lowpass', freq: 2300, Q: 0.5 } });
    ch.low = E.channel('music', { gain: 0.8, wet: 0.35, filter: { type: 'lowpass', freq: 900, Q: 0.5 } });
    ch.brass = E.channel('music', { gain: 0.8, wet: 0.45 });
    ch.lead = E.channel('music', { gain: 0.85, wet: 0.55, pan: 0.05 });
    ch.timp = E.channel('music', { gain: 0.95, wet: 0.4 });
    ch.timpN = E.channel('music', { gain: 0.7, wet: 0.35, filter: { type: 'lowpass', freq: 480 } });
    ch.glock = E.channel('music', { gain: 0.6, wet: 0.6, autopan: 0.5, autopanRate: 0.11 });
    // slow filter sweep on the pad: makes the night breathe
    this._lfo(ch.pad.filter.frequency, 0.045, 500);
    this._lfo(ch.strings.filter.frequency, 0.03, 700);

    // vinyl crackle loop (one persistent source)
    this.crackle = E.ctx.createGain(); this.crackle.gain.value = 0;
    const cs = E.ctx.createBufferSource(); cs.buffer = makeCrackle(E.ctx); cs.loop = true;
    const chp = E.ctx.createBiquadFilter(); chp.type = 'bandpass'; chp.frequency.value = 2600; chp.Q.value = 0.5;
    cs.connect(chp); chp.connect(this.crackle); this.crackle.connect(E.duck); cs.start();

    this.mood = null; this.pending = 'title'; this.pendingSection = null;
    this.enabled = true;
    this.nextTime = 0; this.s = 0; this.spb = 0.17; this.swing = 0;
    this.sustained = new Set();
    this.piece = null;
    this.onPiece = null; // callback(name, mood)
    this.drumLevel = 1;
  }

  _lfo(param, rate, depth) {
    const c = this.E.ctx;
    const o = c.createOscillator(); o.frequency.value = rate;
    const g = c.createGain(); g.gain.value = depth;
    o.connect(g); g.connect(param); o.start();
  }

  setMood(m) { if (m !== this.mood) this.pending = m; else this.pending = null; }

  // jump to a named section of the current piece at the next bar (e.g. follow the intro's story beats)
  jumpSection(name) { this.pendingSection = name; }

  // -------- scheduler --------
  scheduleUntil(tEnd) {
    const E = this.E;
    if (this.nextTime < E.now - 2) { // long stall (tab was hidden / just started): restart on a fresh bar
      this.nextTime = E.now + 0.06; this.s = 0;
    }
    let guard = 0;
    while (this.nextTime < tEnd && guard++ < 256) {
      if (this.s === 0) this._barStart(this.nextTime);
      // short main-thread stalls: keep the groove's grid, just drop the notes that are already late
      if (this.enabled && this.mood && E.voices < E.musicCap && this.nextTime > E.now - 0.01) {
        const swing = (this.s & 1) ? this.swing * this.spb : 0;
        const t = this.nextTime + swing;
        try {
          if (this.mood === 'day') this._dayStep(this.s, t);
          else if (this.mood === 'night') this._nightStep(this.s, t);
          else if (this.mood === 'title') this._titleStep(this.s, t);
        } catch (e) { if (!this._warned) { this._warned = true; console.warn('[audio] step', e); } }
      }
      this.nextTime += this.spb;
      this.s = (this.s + 1) & 15;
    }
  }

  releaseAll(at, r = 1.5) {
    for (const v of this.sustained) v.release(at, r);
    this.sustained.clear();
  }

  _barStart(t) {
    if (this.pending) {
      const m = this.pending; this.pending = null;
      this.releaseAll(t, m === 'title' ? 0.6 : 1.8);
      this.mood = m;
      this._newPiece(t);
    } else if (this.piece && this.pendingSection && this.piece.sections[this.pendingSection]) {
      const name = this.pendingSection; this.pendingSection = null;
      if (this.piece.form[this.secIdx] !== name) {
        const idx = this.piece.form.indexOf(name);
        this.secIdx = idx >= 0 ? idx : this.secIdx;
        this.sec = this.piece.sections[name];
        this.barInSec = 0;
        this.releaseAll(t, 1.0);
        // land on a chord boundary so the harmony restarts cleanly
        this.barInPiece = Math.ceil((this.barInPiece + 1) / (this.piece.chordBars * 4)) * this.piece.chordBars * 4;
      } else { this.barInSec++; this.barInPiece++; }
    } else if (this.piece) {
      this.barInSec++; this.barInPiece++;
      if (this.barInSec >= this.sec.bars) {
        this.barInSec = 0; this.secIdx++;
        if (this.secIdx >= this.piece.form.length) {
          if (this.mood === 'title') this.secIdx = 1; // loop back to the theme
          else { this._newPiece(t); return this._prepBar(t); }
        }
        this.sec = this.piece.sections[this.piece.form[this.secIdx]];
      }
    }
    this._prepBar(t);
  }

  _newPiece(t) {
    const m = this.mood;
    let p;
    if (m === 'day') {
      p = { prog: pick(DAY_PROGS), key: 48 + Math.floor(Math.random() * 8), bpm: Math.round(rnd(84, 92)), form: pick(DAY_FORMS), sections: DAY_SECTIONS, chordBars: 1 };
      p.comp = pick(COMPS); p.melInst = pick(['marimba', 'marimba', 'kalimba', 'glock']);
      this.swing = rnd(0.06, 0.14);
    } else if (m === 'night') {
      p = { prog: pick(NIGHT_PROGS), key: 48 + Math.floor(Math.random() * 7), bpm: Math.round(rnd(64, 72)), form: pick(NIGHT_FORMS), sections: NIGHT_SECTIONS, chordBars: 2 };
      this.swing = 0.05;
    } else if (m === 'title') {
      p = { prog: TITLE_PROGS[0], progB: TITLE_PROGS[1], key: 50, bpm: 66, form: TITLE_FORM, sections: TITLE_SECTIONS, chordBars: 2 };
      this.swing = 0;
    } else { p = null; }
    this.piece = p;
    if (!p) return;
    const names = TRACK_NAMES[m];
    let name = pick(names);
    if (this.piece && names.length > 1 && name === this.lastName) name = pick(names);
    this.lastName = name; p.name = name;
    this.spb = 60 / p.bpm / 4;
    this.secIdx = 0; this.barInSec = 0; this.barInPiece = 0;
    this.sec = p.sections[p.form[0]];
    this.motif = null;
    if (this.onPiece) { try { this.onPiece(name, m); } catch { /* ui */ } }
  }

  // per-bar preparation: current/next chord + voicings + melody bar
  _prepBar(t) {
    const p = this.piece; if (!p) return;
    const cb = p.chordBars;
    let prog = p.prog;
    // title alternates between the two progressions every pass of 4 chords
    if (this.mood === 'title' && p.progB && Math.floor(this.barInPiece / (cb * 4)) % 2 === 1) prog = p.progB;
    this.curProg = prog;
    const ci = Math.floor(this.barInPiece / cb) % prog.chords.length;
    const ni = Math.floor((this.barInPiece + 1) / cb) % prog.chords.length;
    this.chordIdx = ci;
    this.chordBar = this.barInPiece % cb; // which bar inside the chord
    this.cur = this._chord(prog.chords[ci], p.key);
    this.next = this._chord(prog.chords[ni], p.key);
    this.nextChanges = ni !== ci;
    // crackle level per section (day only)
    const cr = this.mood === 'day' && this.enabled ? (this.sec.crackle || 0) * 0.05 : 0;
    this.crackle.gain.setTargetAtTime(cr, t, 0.5);
    if (this.mood === 'day' && this.sec.mel) this._melodyBar();
    else this.melBar = null;
  }

  _chord([deg, q], key) {
    const root = key + deg;
    const iv = Q[q] || Q.M;
    return { root, iv, pcs: iv.map(i => (root + i) % 12), rootPc: root % 12 };
  }

  // close voicing around a centre pitch (smooth voice leading for free)
  _voice(ch, center = 63, withRoot = false) {
    const out = [];
    const pcs = withRoot ? [ch.rootPc, ...ch.pcs] : ch.pcs;
    for (const pc of pcs) {
      let n = center - 6 + ((pc - (center - 6)) % 12 + 12) % 12;
      out.push(n);
    }
    out.sort((a, b) => a - b);
    // drop duplicates
    return out.filter((n, i) => i === 0 || n !== out[i - 1]);
  }

  _bassNote(pc, lo = 36) { return lo + ((pc - lo) % 12 + 12) % 12; }

  // melody pool: scale + chord tones in a register
  _pool(ch, lo, hi) {
    const p = this.piece; const set = new Set();
    for (const s of this.curProg.scale || MAJ_PENTA) set.add((p.key + s) % 12);
    for (const pc of ch.pcs) set.add(pc);
    set.add(ch.rootPc);
    const out = [];
    for (let n = lo; n <= hi; n++) if (set.has(n % 12)) out.push(n);
    return out;
  }
  _snapChord(ch, n) {
    const tones = [ch.rootPc, ...ch.pcs];
    let best = n, bd = 99;
    for (let d = -3; d <= 3; d++) if (tones.includes(((n + d) % 12 + 12) % 12) && Math.abs(d) < bd) { bd = Math.abs(d); best = n + d; }
    return best;
  }

  _melodyBar() {
    const phraseBar = this.barInSec % 4;
    if (!this.motif || phraseBar === 0) {
      const rh = pick(RHYTHMS);
      let d = 0; const degs = [];
      for (let i = 0; i < rh.length; i++) { degs.push(d); d += pick([-2, -1, -1, 1, 1, 2, 0, 3]); d = Math.max(-4, Math.min(5, d)); }
      this.motif = { rh, degs };
    }
    const ch = this.cur;
    const pool = this._pool(ch, 67, 89);
    let anchor = 0, bd = 99;
    const target = 77 + (phraseBar === 2 ? 3 : 0);
    for (let i = 0; i < pool.length; i++) {
      const n = pool[i];
      if ((n % 12 === ch.pcs[0] || n % 12 === ch.pcs[1] || n % 12 === ch.rootPc) && Math.abs(n - target) < bd) { bd = Math.abs(n - target); anchor = i; }
    }
    let notes;
    if (phraseBar === 3) {
      // cadence: one or two notes landing on a chord tone, or breathe
      notes = chance(0.35) ? [] : [[0, 4, pool[anchor]], [6, 8, this._snapChord(ch, pool[Math.max(0, anchor - 1)])]];
    } else {
      const degs = phraseBar === 2 ? this.motif.degs.map((d, i) => d + (i === this.motif.degs.length - 1 ? 2 : 0) + (chance(0.3) ? pick([-1, 1]) : 0)) : this.motif.degs;
      notes = this.motif.rh.map(([s, len], i) => {
        let n = pool[Math.max(0, Math.min(pool.length - 1, anchor + degs[i]))];
        if (s % 8 === 0 || len >= 4) n = this._snapChord(ch, n);
        return [s, len, n];
      });
    }
    this.melBar = notes;
  }

  // ---------------- DAY ----------------
  _dayStep(s, t) {
    const E = this.E, ch = this.ch, sec = this.sec, spb = this.spb;
    const hz = () => t + rnd(0, 0.009);
    const dl = this.drumLevel;
    // electric piano comping
    if (sec.ep) {
      const pat = sec.ep === 'sparse' ? SPARSE_COMP : this.piece.comp;
      for (const [st, len] of pat) {
        if (st !== s) continue;
        const useNext = st >= 14 && this.nextChanges;
        const chord = useNext ? this.next : this.cur;
        const v = this._voice(chord, 64);
        const vel = (sec.ep === 'sparse' ? 0.45 : 0.55) * rnd(0.85, 1.1) * (st === 0 ? 1.08 : 0.92);
        const k = 1 / Math.sqrt(v.length);
        for (let i = 0; i < v.length; i++) I.ep(E, ch.ep.input, t + i * 0.009 + rnd(0, 0.004), v[i], vel * k * 1.6, len * spb * 0.92);
        // occasional melodic top-note embellishment
        if (sec.ep === 'comp' && chance(0.12)) I.ep(E, ch.ep.input, t + spb * 2, v[v.length - 1] + 12, 0.25, spb * 2);
      }
    }
    // bass
    if (sec.bass) {
      const root = this._bassNote(this.cur.rootPc);
      const fifth = root + 7 > 50 ? root - 5 : root + 7;
      const bv = 0.85 * sec.bass;
      if (sec.bass < 1) { if (s === 0) I.bass(E, ch.bass.input, hz(), root, bv, spb * 14); }
      else if (s === 0) I.bass(E, ch.bass.input, hz(), root, bv, spb * 5);
      else if (s === 6) I.bass(E, ch.bass.input, hz(), fifth, bv * 0.8, spb * 2);
      else if (s === 8) I.bass(E, ch.bass.input, hz(), chance(0.2) ? root + 12 : root, bv * 0.9, spb * 5);
      else if (s === 14) {
        let n = fifth;
        if (this.nextChanges && chance(0.45)) { const nr = this._bassNote(this.next.rootPc); n = nr + (chance(0.5) ? 1 : -1); }
        I.bass(E, ch.bass.input, hz(), n, bv * 0.75, spb * 2);
      }
    }
    // kit
    if (sec.kick) {
      if (s === 0) I.kick(E, ch.kick.input, t, 0.85 * dl);
      else if (s === 8) I.kick(E, ch.kick.input, t, 0.7 * dl);
      else if ((s === 6 || s === 14) && chance(0.4)) I.kick(E, ch.kick.input, t, 0.28 * dl);
    }
    if (sec.rim) {
      const odd = this.barInPiece & 1;
      const clave = odd ? (s === 4 || s === 10) : (s === 0 || s === 6 || s === 12);
      if (clave) I.rim(E, ch.rim.input, hz(), 0.6 * rnd(0.8, 1.05) * sec.rim * dl);
    }
    if (sec.shaker) {
      const acc = [0.55, 0.22, 0.38, 0.24][s & 3];
      I.noiseHit(E, ch.shaker.input, t, acc * rnd(0.75, 1.1) * sec.shaker * dl, { attack: 0.006, tau: 0.028, dur: 0.12 });
    }
    if (sec.brush && (s === 4 || s === 12)) {
      I.noiseHit(E, ch.brush.input, Math.max(0, t - 0.02), 0.55 * dl, { attack: 0.035, tau: 0.09, dur: 0.4, kind: 'pink' });
    }
    // melody
    if (this.melBar) {
      for (const [st, len, n] of this.melBar) {
        if (st !== s) continue;
        const inst = this.piece.melInst;
        const vel = rnd(0.7, 0.95) * (st % 4 === 0 ? 1 : 0.85);
        I.mallet(E, ch.mel.input, hz(), n, vel, inst);
        if (inst === 'marimba' && len >= 4 && chance(0.5)) I.mallet(E, ch.mel.input, t + spb, n, vel * 0.45, inst); // roll-ish
      }
    }
    // kalimba arpeggios
    if (sec.arp && (s & 1) === 0) {
      const pat = (this.barInPiece % 2) ? [0, 2, 4, 6, 10, 12] : [0, 4, 6, 8, 12, 14];
      if (pat.includes(s) && chance(0.85 * sec.arp)) {
        const v = this._voice(this.cur, 76, true);
        const i = pat.indexOf(s);
        const up = (this.barInPiece % 4) < 2;
        const n = up ? v[i % v.length] + (i >= v.length ? 12 : 0) : v[(v.length - 1) - (i % v.length)] + (i >= v.length ? -12 : 0) + 12;
        I.mallet(E, ch.arp.input, hz(), n, rnd(0.5, 0.8), 'kalimba');
      }
    }
    // soft pad bed
    if (sec.pad && s === 0) {
      this.sustained.clear(); // last bar's pads are already fading
      const v = this._voice(this.cur, 60);
      for (const n of v) {
        const h = I.pad(E, ch.pad.input, t, n, 0.5, spb * 16 * 0.95, { attack: 0.6, release: 0.8, type: 'triangle', layers: 2, spread: 7 });
        if (h) this.sustained.add(h);
      }
    }
  }

  // ---------------- NIGHT ----------------
  _nightStep(s, t) {
    const E = this.E, ch = this.ch, sec = this.sec, spb = this.spb;
    const chordStart = this.chordBar === 0 && s === 0;
    if (chordStart) {
      this.sustained.clear();
      const v = this._voice(this.cur, 62);
      const len = spb * 16 * this.piece.chordBars;
      for (const n of v) {
        const h = I.pad(E, ch.pad.input, t, n, 0.55, len * 0.92, { attack: 1.8, release: 1.6, type: 'sawtooth', layers: 2, spread: 9 });
        if (h) this.sustained.add(h);
      }
      // warm low root under every chord (so sections without bass don't feel hollow)
      const lowRoot = this._bassNote(this.cur.rootPc, 40);
      const hr = I.pad(E, ch.pad.input, t, lowRoot, 0.6, len * 0.92, { attack: 1.4, release: 1.6, type: 'triangle', layers: 1 });
      if (hr) this.sustained.add(hr);
      if (sec.bass) I.bass(E, ch.bass.input, t + spb * 2, this._bassNote(this.cur.rootPc), 0.3, len * 0.8);
      if (sec.ep && chance(0.85)) {
        const ev = this._voice(this.cur, 67);
        for (let i = 0; i < ev.length; i++) I.ep(E, ch.ep.input, t + 0.25 + i * 0.07, ev[i], 0.38 * sec.ep, spb * 12);
      }
    }
    if (sec.ep && this.chordBar === 1 && s === 8 && chance(0.4)) {
      const ev = this._voice(this.cur, 72);
      I.ep(E, ch.ep.input, t, ev[ev.length - 1], 0.3, spb * 8);
    }
    if ((s & 1) === 0 && chance(sec.twinkle)) {
      const pool = this._pool(this.cur, 74, 93);
      if (this.tw == null) this.tw = Math.floor(pool.length / 2);
      this.tw = Math.max(0, Math.min(pool.length - 1, this.tw + pick([-2, -1, 1, 1, 2, -1])));
      I.mallet(E, ch.arp.input, t + rnd(0, 0.03), pool[this.tw], rnd(0.35, 0.65), chance(0.7) ? 'kalimba' : 'glock');
    }
    if (sec.shaker && (s === 4 || s === 12)) I.noiseHit(E, ch.brush.input, t, 0.35 * sec.shaker * 2, { attack: 0.05, tau: 0.1, dur: 0.4, kind: 'pink' });
  }

  // ---------------- TITLE ----------------
  _titleStep(s, t) {
    const E = this.E, ch = this.ch, sec = this.sec, spb = this.spb;
    const cb = this.piece.chordBars;
    const chordStart = this.chordBar === 0 && s === 0;
    const step32 = this.chordBar * 16 + s;
    const chordLen = spb * 16 * cb;
    if (chordStart) {
      this.sustained.clear();
      if (sec.strings) {
        const v = this._voice(this.cur, 60, true);
        for (const n of v) { const h = I.pad(E, ch.strings.input, t, n, 0.75, chordLen * 0.97, { attack: 0.9, release: 1.1, type: 'sawtooth', layers: 3, spread: 11 }); if (h) this.sustained.add(h); }
      }
      if (sec.high) {
        const v = this._voice(this.cur, 76);
        for (const n of v) { const h = I.pad(E, ch.strings.input, t, n, 0.45, chordLen * 0.95, { attack: 1.6, release: 1.4, type: 'sawtooth', layers: 2, spread: 9 }); if (h) this.sustained.add(h); }
      }
      if (sec.low) {
        const r = this._bassNote(this.cur.rootPc, 33);
        const h = I.pad(E, ch.low.input, t, r, 1.0, chordLen * 0.97, { attack: 0.5, release: 1.2, type: 'sawtooth', layers: 2, spread: 6, sub: 0.8 });
        if (h) this.sustained.add(h);
      }
      if (sec.brass && (this.chordIdx % 2 === 0)) {
        const v = this._voice(this.cur, 60, true);
        for (const n of v) I.brass(E, ch.brass.input, t + 0.02, n, 0.5, chordLen * 0.8, { attack: 0.9, bright: 0.8 });
      }
    }
    // timpani: downbeat of each chord + pickup; rolls into the next chord on climax
    if (sec.timp) {
      const tr = this._bassNote(this.cur.rootPc, 38);
      if (step32 === 0) I.timpani(E, ch.timp.input, ch.timpN.input, t, tr, 0.95);
      else if (step32 === 24 && sec.ostinato) I.timpani(E, ch.timp.input, ch.timpN.input, t, tr - 5 < 33 ? tr + 7 : tr - 5, 0.55);
      if (sec.rolls && this.chordIdx % 2 === 1 && step32 >= 24) {
        const nr = this._bassNote(this.next.rootPc, 38);
        const k = (step32 - 24) / 8;
        I.timpani(E, ch.timp.input, ch.timpN.input, t, nr, 0.25 + 0.5 * k);
        I.timpani(E, ch.timp.input, ch.timpN.input, t + spb / 2, nr, 0.2 + 0.5 * k);
      }
    }
    // driving low ostinato in 8ths
    if (sec.ostinato && (s & 1) === 0) {
      const r = this._bassNote(this.cur.rootPc, 38);
      const pat = [r, r, r + 12, r, r, r + 7, r + 12, r];
      const n = pat[(step32 >> 1) & 7];
      I.bass(E, ch.low.input, t, n, (s % 8 === 0 ? 0.65 : 0.42), spb * 1.6);
    }
    // the theme
    if (sec.theme) {
      const prog = this.curProg;
      const line = prog.theme && prog.theme[this.chordIdx];
      if (line) for (const [st, n, len] of line) {
        if (st !== step32) continue;
        if (sec.theme === 'brass') { I.brass(E, ch.brass.input, t, n, 0.75, len * spb * 0.95, { attack: 0.05, bright: 1.1 }); I.lead(E, ch.lead.input, t, n + 12, 0.35, len * spb * 0.95); }
        else { I.lead(E, ch.lead.input, t, n, 0.85, len * spb * 0.95); }
      }
    }
    // twinkling glockenspiel
    if (sec.glock && (s & 1) === 0 && chance(0.3 * sec.glock)) {
      const v = this._voice(this.cur, 84, true);
      I.mallet(E, ch.glock.input, t, pick(v), rnd(0.4, 0.7), 'glock');
    }
  }
}

function makeCrackle(c) {
  const sr = c.sampleRate, n = Math.floor(sr * 3.7);
  const buf = c.createBuffer(1, n, sr);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) {
    d[i] = (Math.random() * 2 - 1) * 0.012; // faint hiss
    if (Math.random() < 0.00055) {
      const amp = (Math.random() < 0.15 ? 0.9 : 0.35) * (Math.random() < 0.5 ? -1 : 1);
      const len = 3 + Math.floor(Math.random() * 20);
      for (let k = 0; k < len && i + k < n; k++) d[i + k] += amp * Math.exp(-k / 4) * (k & 1 ? -0.6 : 1);
    }
  }
  return buf;
}
