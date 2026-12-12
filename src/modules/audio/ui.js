// Audio settings popover ("Ministry of Vibes") + the tiny title-screen sound toggle.

const CSS = `
.aud-pop { position: fixed; z-index: 60; width: 300px; padding: 14px 16px 14px; pointer-events: auto; background: rgba(14, 20, 38, 0.93);
  transform-origin: top right; animation: audPop .18s ease-out; color: var(--txt, #eef2f8); font-family: var(--sans, Inter, sans-serif); }
@keyframes audPop { from { opacity: 0; transform: translateY(-6px) scale(.97); } to { opacity: 1; transform: none; } }
.aud-pop .aud-hd { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.aud-pop .aud-t { font: 700 17px/1.1 var(--serif, Georgia, serif); color: var(--gold2, #ffd76a); }
.aud-pop .aud-s { font-size: 11px; color: var(--mut, #9aa6bd); margin-top: 3px; }
.aud-pop .aud-now { display: flex; align-items: center; gap: 10px; margin: 12px 0 10px; padding: 9px 10px; border-radius: 12px;
  background: linear-gradient(135deg, rgba(232,185,49,.16), rgba(70,150,255,.10)); border: 1px solid rgba(232,185,49,.25); }
.aud-pop .aud-np { min-width: 0; }
.aud-pop .aud-np small { display: block; font-size: 9.5px; letter-spacing: .12em; text-transform: uppercase; color: var(--mut, #9aa6bd); }
.aud-pop .aud-np b { display: block; font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.aud-eq { display: flex; align-items: flex-end; gap: 2px; height: 18px; width: 20px; flex: none; }
.aud-eq i { flex: 1; background: var(--gold, #e8b931); border-radius: 1px; height: 30%; animation: audEq 1s ease-in-out infinite; }
.aud-eq i:nth-child(2) { animation-delay: -.35s; } .aud-eq i:nth-child(3) { animation-delay: -.7s; } .aud-eq i:nth-child(4) { animation-delay: -.15s; }
.aud-eq.off i { animation: none; height: 15%; opacity: .5; }
@keyframes audEq { 0%,100% { height: 25%; } 50% { height: 100%; } }
.aud-row { display: grid; grid-template-columns: 96px 1fr 38px; align-items: center; gap: 8px; padding: 6px 0; font-size: 13px; cursor: pointer; }
.aud-row em { font-style: normal; font-size: 11.5px; color: var(--mut, #9aa6bd); text-align: right; font-variant-numeric: tabular-nums; }
.aud-row input[type=range] { -webkit-appearance: none; appearance: none; width: 100%; height: 6px; border-radius: 4px; outline: none; cursor: pointer;
  background: linear-gradient(90deg, var(--gold, #e8b931) var(--p, 50%), rgba(255,255,255,.14) var(--p, 50%)); }
.aud-row input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 16px; height: 16px; border-radius: 50%; background: #fff;
  border: 3px solid var(--gold, #e8b931); box-shadow: 0 2px 8px rgba(0,0,0,.4); }
.aud-row input[type=range]::-moz-range-thumb { width: 12px; height: 12px; border-radius: 50%; background: #fff; border: 3px solid var(--gold, #e8b931); }
.aud-pop.muted .aud-row { opacity: .45; }
.aud-foot { display: flex; align-items: center; justify-content: space-between; margin-top: 10px; gap: 10px; }
.aud-foot .aud-mute { padding: 8px 12px; border-radius: 10px; border: 1px solid var(--line, rgba(255,255,255,.12)); background: rgba(255,255,255,.08);
  font-size: 12.5px; font-weight: 600; }
.aud-foot .aud-mute:hover { background: rgba(255,255,255,.16); }
.aud-pop.muted .aud-mute { background: var(--gold, #e8b931); color: #111; border-color: transparent; }
.aud-foot kbd { font: 600 10.5px var(--sans, sans-serif); padding: 2px 6px; border-radius: 5px; background: rgba(255,255,255,.1); border: 1px solid rgba(255,255,255,.18); }
.aud-foot .aud-k { font-size: 11px; color: var(--mut, #9aa6bd); }
.aud-title-btn { position: fixed; right: 18px; bottom: 18px; z-index: 100000; width: 42px; height: 42px; border-radius: 50%;
  border: 1px solid rgba(255,255,255,.25); background: rgba(10,14,30,.55); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
  color: #fff; font-size: 18px; cursor: pointer; display: grid; place-items: center; transition: transform .15s, background .15s; pointer-events: auto; }
.aud-title-btn:hover { transform: scale(1.08); background: rgba(10,14,30,.8); }
.aud-title-btn.waiting::after { content: ''; position: absolute; inset: -5px; border-radius: 50%; border: 2px solid rgba(232,185,49,.7); animation: audPulse 1.8s ease-out infinite; }
@keyframes audPulse { from { transform: scale(.85); opacity: 1; } to { transform: scale(1.35); opacity: 0; } }
`;

let styled = false;
export function injectCSS() {
  if (styled || typeof document === 'undefined') return;
  styled = true;
  const s = document.createElement('style'); s.id = 'audio-module-style'; s.textContent = CSS;
  document.head.appendChild(s);
}

const ROWS = [
  ['music', '🎵 Music'],
  ['amb', '🌊 Ambience'],
  ['sfx', '🔔 Effects'],
];

export class AudioPopover {
  constructor(dir, anchorEl) {
    this.dir = dir; this.anchor = anchorEl; this.el = null;
    this._outside = (e) => {
      if (!this.el) return;
      if (this.el.contains(e.target) || (this.anchor && this.anchor.contains(e.target))) return;
      this.close();
    };
    this._reposition = () => this.position();
  }
  get open() { return !!this.el; }
  toggle() { this.open ? this.close() : this.show(); }
  show() {
    injectCSS();
    const d = this.dir, s = d.settings;
    const el = document.createElement('div');
    el.className = 'aud-pop glass';
    el.innerHTML = `
      <div class="aud-hd"><div><div class="aud-t">Ministry of Vibes</div><div class="aud-s">The only ministry August kept. Zero sound tax.</div></div></div>
      <div class="aud-now"><div class="aud-eq"><i></i><i></i><i></i><i></i></div>
        <div class="aud-np"><small>Now playing</small><b class="aud-track"></b></div></div>
      ${ROWS.map(([k, label]) => `<label class="aud-row"><span>${label}</span><input type="range" min="0" max="100" step="1" data-k="${k}"><em data-v="${k}"></em></label>`).join('')}
      <div class="aud-foot"><button class="aud-mute"></button><span class="aud-k"><kbd>M</kbd> mute anywhere</span></div>`;
    for (const inp of el.querySelectorAll('input[type=range]')) {
      const k = inp.dataset.k;
      inp.value = Math.round((s[k] ?? 0.7) * 100);
      inp.addEventListener('input', () => { d.setVolume(k, inp.value / 100); this.refresh(); });
      inp.addEventListener('change', () => { if (k === 'sfx') d.play('zone'); });
    }
    el.querySelector('.aud-mute').addEventListener('click', () => { d.toggleMute(); this.refresh(); });
    document.body.appendChild(el);
    this.el = el;
    this.position();
    this.refresh();
    setTimeout(() => document.addEventListener('pointerdown', this._outside, true), 0);
    window.addEventListener('resize', this._reposition);
  }
  position() {
    if (!this.el) return;
    const r = this.anchor ? this.anchor.getBoundingClientRect() : { bottom: 70, right: window.innerWidth - 10 };
    this.el.style.top = Math.round(r.bottom + 12) + 'px';
    this.el.style.right = Math.max(8, Math.round(window.innerWidth - r.right - 8)) + 'px';
  }
  refresh() {
    if (!this.el) return;
    const d = this.dir, s = d.settings;
    this.el.classList.toggle('muted', !!s.muted);
    for (const inp of this.el.querySelectorAll('input[type=range]')) {
      const k = inp.dataset.k; const v = Math.round((s[k] ?? 0) * 100);
      if (+inp.value !== v && document.activeElement !== inp) inp.value = v;
      inp.style.setProperty('--p', inp.value + '%');
      const em = this.el.querySelector(`em[data-v="${k}"]`); if (em) em.textContent = inp.value + '%';
    }
    this.el.querySelector('.aud-mute').textContent = s.muted ? '🔊 Unmute' : '🔇 Mute all';
    const tr = this.el.querySelector('.aud-track');
    tr.textContent = d.running ? (s.music > 0 ? (d.trackName || '…') : 'Music off — just the sea and the city') : 'Click anywhere to wake the band';
    this.el.querySelector('.aud-eq').classList.toggle('off', !d.running || s.muted || !(s.music > 0));
  }
  close() {
    if (!this.el) return;
    this.el.remove(); this.el = null;
    document.removeEventListener('pointerdown', this._outside, true);
    window.removeEventListener('resize', this._reposition);
  }
}
