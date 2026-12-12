// World map for the World Affairs modal: d3-geo Natural Earth projection drawn on a 2D canvas.
// Static layers are cached in offscreen canvases; only arcs/markers/star animate per frame.
import { geoNaturalEarth1, geoPath, geoGraticule10, geoContains } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import world from 'world-atlas/countries-110m.json';
import { COUNTRIES, COUNTRY, relColor, locationOf } from './data.js';
import { flagImg } from './flags.js';

let GEO = null;
function geoData() {
  if (GEO) return GEO;
  const all = feature(world, world.objects.countries).features.filter(f => f.properties.name !== 'Antarctica');
  const byName = new Map(all.map(f => [f.properties.name, f]));
  const owners = []; // {f, id}
  const byCountry = {};
  for (const c of COUNTRIES) {
    byCountry[c.id] = [];
    for (const n of c.atlas) { const f = byName.get(n); if (f) { byCountry[c.id].push(f); owners.push({ f, id: c.id }); } }
  }
  GEO = { all, land: feature(world, world.objects.land), borders: mesh(world, world.objects.countries, (a, b) => a !== b), owners, byCountry };
  return GEO;
}

export class WorldMap {
  // opts: { onSelect(id), onHover(id|null, x, y) }
  constructor(gp, wrap, opts = {}) {
    this.gp = gp; this.wrap = wrap; this.opts = opts;
    this.canvas = document.createElement('canvas'); this.canvas.className = 'gp-map';
    wrap.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.hover = null; this.selected = null;
    this.t = 0; this.running = false; this.dirtyRel = true;
    this.resize();
    this.canvas.addEventListener('mousemove', (e) => this.onMove(e));
    this.canvas.addEventListener('mouseleave', () => { this.setHover(null); });
    this.canvas.addEventListener('click', (e) => { const id = this.hit(e); if (id) this.opts.onSelect?.(id); });
  }

  resize() {
    const W = Math.max(300, Math.round(this.wrap.clientWidth || 780));
    const H = Math.round(W * 0.52);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = W; this.H = H; this.dpr = dpr;
    this.canvas.width = W * dpr; this.canvas.height = H * dpr;
    this.canvas.style.width = W + 'px'; this.canvas.style.height = H + 'px';
    const loc = this.gp.s.nation?.location;
    this.proj = geoNaturalEarth1().rotate([loc === 'pacific' ? 150 : -12, 0]).fitExtent([[6, 6], [W - 6, H - 6]], { type: 'Sphere' }).precision(0.3);
    this.base = null; this.relLayer = null; this.dirtyRel = true;
    this.markers = null;
  }

  // ---------- static layers ----------
  makeLayer() { const c = document.createElement('canvas'); c.width = this.W * this.dpr; c.height = this.H * this.dpr; const x = c.getContext('2d'); x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); return [c, x]; }
  buildBase() {
    const G = geoData(); const [c, x] = this.makeLayer(); const path = geoPath(this.proj, x);
    const W = this.W, H = this.H;
    // ocean sphere
    const og = x.createRadialGradient(W * 0.5, H * 0.45, 20, W * 0.5, H * 0.5, W * 0.55);
    og.addColorStop(0, '#13335f'); og.addColorStop(0.6, '#0b2346'); og.addColorStop(1, '#06142c');
    x.beginPath(); path({ type: 'Sphere' }); x.fillStyle = og; x.fill();
    x.save(); x.beginPath(); path({ type: 'Sphere' }); x.clip();
    x.beginPath(); path(geoGraticule10()); x.strokeStyle = 'rgba(140,190,255,0.07)'; x.lineWidth = 0.7; x.stroke();
    // coastal glow
    x.save(); x.filter = 'blur(6px)'; x.beginPath(); path(G.land); x.strokeStyle = 'rgba(60,170,220,0.35)'; x.lineWidth = 6; x.stroke(); x.restore();
    // land
    x.beginPath(); path(G.land); x.fillStyle = '#26344d'; x.fill();
    x.beginPath(); path(G.borders); x.strokeStyle = 'rgba(255,255,255,0.08)'; x.lineWidth = 0.6; x.stroke();
    x.beginPath(); path(G.land); x.strokeStyle = 'rgba(160,200,255,0.25)'; x.lineWidth = 0.6; x.stroke();
    x.restore();
    // rim
    x.beginPath(); path({ type: 'Sphere' }); x.strokeStyle = 'rgba(232,185,49,0.35)'; x.lineWidth = 1.2; x.stroke();
    this.base = c;
  }
  buildRel() {
    const G = geoData(); const [c, x] = this.makeLayer(); const path = geoPath(this.proj, x);
    const g = this.gp.g;
    for (const co of COUNTRIES) {
      const fs = G.byCountry[co.id]; if (!fs.length) continue;
      const col = g.war[co.id] ? 'rgb(200,40,40)' : relColor(this.gp.rel(co.id));
      x.beginPath(); for (const f of fs) path(f);
      x.globalAlpha = 0.85; x.fillStyle = col; x.fill();
      x.globalAlpha = 1; x.strokeStyle = 'rgba(255,255,255,0.35)'; x.lineWidth = 0.7; x.stroke();
    }
    this.relLayer = c; this.dirtyRel = false;
  }
  buildMarkers() {
    const loc = locationOf(this.gp.s);
    this.home = this.proj([loc.lon, loc.lat]);
    this.markers = COUNTRIES.map(c => { const p = this.proj([c.lon, c.lat]); return { id: c.id, x: p[0], y: p[1] }; });
    // arcs to every country (computed once; only drawn for partners/threats)
    this.arcs = {};
    for (const m of this.markers) {
      const [x0, y0] = this.home, x1 = m.x, y1 = m.y;
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1;
      // control point lifted "north" (screen up), proportional to distance
      let nx = -dy / len, ny = dx / len; if (ny > 0) { nx = -nx; ny = -ny; }
      const k = Math.min(140, len * 0.28);
      this.arcs[m.id] = { x0, y0, x1, y1, cx: (x0 + x1) / 2 + nx * k, cy: (y0 + y1) / 2 + ny * k };
    }
  }

  // ---------- interaction ----------
  pos(e) { const r = this.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  hit(e) {
    const [mx, my] = this.pos(e);
    if (!this.markers) this.buildMarkers();
    let best = null, bd = 13 * 13;
    for (const m of this.markers) { const d = (m.x - mx) ** 2 + (m.y - my) ** 2; if (d < bd) { bd = d; best = m.id; } }
    if (best) return best;
    const ll = this.proj.invert([mx, my]); if (!ll || isNaN(ll[0])) return null;
    // Denmark before the EU (it is listed separately)
    for (const o of geoData().owners) if (geoContains(o.f, ll)) return o.id;
    return null;
  }
  onMove(e) {
    const id = this.hit(e);
    const [mx, my] = this.pos(e);
    this.setHover(id, mx, my);
  }
  setHover(id, x, y) {
    if (id !== this.hover) { this.hover = id; this.canvas.style.cursor = id ? 'pointer' : 'default'; }
    this.opts.onHover?.(id, x, y);
  }

  // ---------- animation ----------
  start() {
    if (this.running) return; this.running = true;
    let last = performance.now();
    const loop = (now) => {
      if (!this.running) return;
      if (!this.canvas.isConnected) { this.running = false; return; }
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now; this.t += dt;
      this.draw();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
  stop() { this.running = false; }

  draw() {
    const x = this.ctx, t = this.t, gp = this.gp, g = gp.g;
    if (!this.base) this.buildBase();
    if (this.dirtyRel || gp.ui.relDirty || !this.relLayer) { this.buildRel(); gp.ui.relDirty = false; }
    if (!this.markers) this.buildMarkers();
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, this.canvas.width, this.canvas.height);
    x.drawImage(this.base, 0, 0); x.drawImage(this.relLayer, 0, 0);
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // hover / selection highlight
    const G = geoData(); const path = geoPath(this.proj, x);
    for (const id of [this.selected, this.hover]) {
      if (!id || !G.byCountry[id].length) continue;
      x.beginPath(); for (const f of G.byCountry[id]) path(f);
      x.fillStyle = id === this.hover ? 'rgba(255,255,255,0.16)' : 'rgba(255,215,106,0.12)'; x.fill();
      x.strokeStyle = id === this.selected ? '#ffd76a' : 'rgba(255,255,255,0.85)'; x.lineWidth = 1.4; x.stroke();
    }
    // routes
    const inv = g.inv;
    for (const c of COUNTRIES) {
      const a = this.arcs[c.id]; if (!a) continue;
      const threat = (inv && inv.from === c.id) || g.war[c.id];
      const trade = g.trade[c.id]; const emb = g.emb[c.id];
      if (!threat && !trade && !emb && this.hover !== c.id && this.selected !== c.id) continue;
      x.beginPath(); x.moveTo(a.x0, a.y0); x.quadraticCurveTo(a.cx, a.cy, a.x1, a.y1);
      if (threat) { x.setLineDash([7, 5]); x.lineDashOffset = t * 40; x.strokeStyle = 'rgba(255,80,80,0.95)'; x.lineWidth = 2; x.shadowColor = '#ff3030'; x.shadowBlur = 8; }
      else if (trade) { x.setLineDash([6, 6]); x.lineDashOffset = -t * 26; x.strokeStyle = 'rgba(255,215,106,0.95)'; x.lineWidth = 1.8; x.shadowColor = '#e8b931'; x.shadowBlur = 8; }
      else if (emb) { x.setLineDash([2, 5]); x.lineDashOffset = -t * 10; x.strokeStyle = 'rgba(180,210,255,0.45)'; x.lineWidth = 1; x.shadowBlur = 0; }
      else { x.setLineDash([3, 5]); x.lineDashOffset = -t * 14; x.strokeStyle = 'rgba(255,255,255,0.5)'; x.lineWidth = 1; x.shadowBlur = 0; }
      x.stroke(); x.setLineDash([]); x.shadowBlur = 0;
      // moving cargo ships / warships along the curve
      if (trade || threat) {
        const n = threat ? 3 : 2;
        for (let k = 0; k < n; k++) {
          let u = ((t * (threat ? 0.12 : 0.09)) + k / n) % 1; if (threat) u = 1 - u;
          const iu = 1 - u;
          const px = iu * iu * a.x0 + 2 * iu * u * a.cx + u * u * a.x1, py = iu * iu * a.y0 + 2 * iu * u * a.cy + u * u * a.y1;
          x.beginPath(); x.arc(px, py, threat ? 3 : 2.4, 0, Math.PI * 2);
          x.fillStyle = threat ? '#ff6060' : '#ffe9a8'; x.shadowColor = threat ? '#ff2020' : '#ffd76a'; x.shadowBlur = 10; x.fill(); x.shadowBlur = 0;
        }
      }
    }
    // capital markers: round flags with a relation ring
    for (const m of this.markers) {
      const r = this.hover === m.id || this.selected === m.id ? 10 : 7.5;
      const col = g.war[m.id] ? '#ff3b3b' : relColor(gp.rel(m.id));
      x.beginPath(); x.arc(m.x, m.y, r + 2, 0, Math.PI * 2); x.fillStyle = col; x.shadowColor = 'rgba(0,0,0,0.6)'; x.shadowBlur = 4; x.fill(); x.shadowBlur = 0;
      const im = flagImg(m.id);
      x.save(); x.beginPath(); x.arc(m.x, m.y, r, 0, Math.PI * 2); x.clip();
      if (im.complete && im.naturalWidth) x.drawImage(im, m.x - r * 1.5, m.y - r, r * 3, r * 2); else { x.fillStyle = '#334'; x.fill(); }
      x.restore();
      if (g.recog[m.id]) { x.font = '700 9px Inter, sans-serif'; x.fillStyle = '#9fe0ff'; x.fillText('✓', m.x + r - 1, m.y - r + 3); }
    }
    // your nation: pulsing gold star
    const [hx, hy] = this.home;
    const pulse = (t * 0.8) % 1;
    for (let k = 0; k < 2; k++) {
      const p = (pulse + k * 0.5) % 1;
      x.beginPath(); x.arc(hx, hy, 6 + p * 26, 0, Math.PI * 2); x.strokeStyle = `rgba(255,215,106,${(1 - p) * 0.8})`; x.lineWidth = 2; x.stroke();
    }
    const sr = 9 + Math.sin(t * 4) * 1.2;
    x.save(); x.translate(hx, hy); x.rotate(Math.sin(t * 0.7) * 0.15);
    x.beginPath();
    for (let i = 0; i < 10; i++) { const ang = -Math.PI / 2 + i * Math.PI / 5; const rr = i % 2 ? sr * 0.45 : sr; x.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr); }
    x.closePath(); x.fillStyle = '#ffd76a'; x.shadowColor = '#ffcc33'; x.shadowBlur = 18; x.fill(); x.shadowBlur = 0;
    x.strokeStyle = '#7a5600'; x.lineWidth = 1; x.stroke();
    x.restore();
    x.font = '700 12px "Playfair Display", Georgia, serif'; x.textAlign = 'center';
    const label = gp.nationName();
    x.lineWidth = 3; x.strokeStyle = 'rgba(5,10,25,0.85)'; x.strokeText(label, hx, hy + 24); x.fillStyle = '#ffd76a'; x.fillText(label, hx, hy + 24);
    x.textAlign = 'start';
  }
}
export { COUNTRY };
