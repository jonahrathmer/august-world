// Minimap: terrain + zones + roads + buildings, camera view marker, click to jump
import { N, T, idx } from '../core/constants.js';
import { BUILDINGS } from '../core/catalog.js';
import faceUrl from '../assets/august_face.jpg';

export class Minimap {
  constructor(game, root) {
    this.game = game;
    this.wrap = document.createElement('div');
    this.wrap.className = 'minimap glass';
    this.wrap.title = "Map of August's domain — click or drag to fly there";
    this.wrap.innerHTML = `<canvas width="${N * 2}" height="${N * 2}"></canvas><canvas class="mm-cam" width="${N * 2}" height="${N * 2}"></canvas>`;
    root.appendChild(this.wrap);
    this.cv = this.wrap.querySelector('canvas');
    this.cam = this.wrap.querySelector('.mm-cam');
    this.ctx = this.cv.getContext('2d'); this.cctx = this.cam.getContext('2d');
    this.img = this.ctx.createImageData(N, N);
    this.off = document.createElement('canvas'); this.off.width = N; this.off.height = N;
    this.dirty = true; this.t = 0; this.ct = 1;
    this.face = new Image(); this.face.src = faceUrl; // capital marker: August's face, obviously
    const mark = () => { this.dirty = true; };
    for (const ev of ['built', 'demolished', 'zoned', 'roadsChanged', 'upgraded', 'tilesChanged']) game.on(ev, mark);
    game.on('tick', (dt) => { this.t += dt; if (this.dirty && this.t > 0.5) { this.t = 0; this.dirty = false; this.draw(); } this.ct += dt; if (this.ct > 0.08) { this.ct = 0; this.drawCam(); } });
    const go = (e) => {
      const r = this.cam.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width * N, y = (e.clientY - r.top) / r.height * N;
      game.gfx.flyTo({ tx: x, tz: y }, 0.6);
    };
    let down = false;
    this.cam.addEventListener('pointerdown', (e) => { down = true; go(e); this.ct = 1; });
    window.addEventListener('pointerup', () => { down = false; });
    this.cam.addEventListener('pointermove', (e) => { if (down) { game.gfx.rig.goal = null; const r = this.cam.getBoundingClientRect(); game.gfx.rig.tx = (e.clientX - r.left) / r.width * N; game.gfx.rig.tz = (e.clientY - r.top) / r.height * N; } });
    this.draw();
  }
  draw() {
    const w = this.game.world, d = this.img.data, S = this.game.state;
    const ZC = [null, [96, 200, 100], [90, 150, 240], [230, 190, 70]];
    for (let i = 0; i < N * N; i++) {
      const t = w.terrain[i]; let c;
      if (t === T.WATER) c = w.owned[i] ? [40, 120, 190] : [24, 78, 140];
      else if (t === T.SAND) c = [228, 210, 160];
      else if (t === T.FOREST) c = [52, 110, 50];
      else if (t === T.MOUNTAIN) c = [130, 125, 110];
      else c = [96, 150, 70];
      if (w.zone[i]) c = ZC[w.zone[i]].map((v, k) => (v + c[k]) / 2);
      if (w.road[i]) c = [70, 72, 78];
      const id = w.bld[i];
      if (id) {
        const b = S.buildings[id];
        if (b) { const def = BUILDINGS[b.type]; c = def.grown ? ZC[def.zone].map(v => v * (0.6 + b.level * 0.15)) : [240, 220, 160]; if (def.capital || def.cat === 'landmarks') c = [255, 200, 40]; }
      }
      if (t !== T.WATER && !w.owned[i]) c = c.map(v => v * 0.55);
      const o = i * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
    }
    this.off.getContext('2d').putImageData(this.img, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.drawImage(this.off, 0, 0, N * 2, N * 2);
  }
  drawCam() {
    const g = this.game.gfx; if (!g) return;
    const c = this.cctx, s = 2; c.clearRect(0, 0, N * 2, N * 2);
    // project screen corners onto ground
    const pts = [[0, 0], [innerWidth, 0], [innerWidth, innerHeight], [0, innerHeight]].map(([x, y]) => g.pickTile(x, y)).filter(Boolean);
    const r = g.rig;
    c.strokeStyle = '#ffd76a'; c.lineWidth = 2;
    if (pts.length === 4) {
      c.beginPath(); pts.forEach((p, i) => { const x = Math.max(-50, Math.min(N + 50, p.wx)) * s, y = Math.max(-50, Math.min(N + 50, p.wz)) * s; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath(); c.stroke();
    }
    c.fillStyle = '#ffd76a'; c.beginPath(); c.arc(r.tx * s, r.tz * s, 3, 0, Math.PI * 2); c.fill();
    this.drawCapital(c, s);
  }
  // pulsing gold ring + tiny August face on the capital
  drawCapital(c, s) {
    const S = this.game.state; if (!S) return;
    if (!this.cap || this.capCheck-- <= 0) {
      this.capCheck = 40; this.cap = null;
      for (const id in S.buildings) { const b = S.buildings[id]; const d = BUILDINGS[b.type]; if (d && d.capital) { this.cap = b; break; } }
    }
    const b = this.cap; if (!b) return;
    const cx = (b.x + b.w / 2) * s, cy = (b.y + b.h / 2) * s, R = 11;
    const p = (performance.now() / 1000) % 1.6 / 1.6;
    c.strokeStyle = `rgba(255,215,106,${(1 - p) * 0.9})`; c.lineWidth = 2;
    c.beginPath(); c.arc(cx, cy, R + p * 14, 0, Math.PI * 2); c.stroke();
    c.save(); c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.closePath();
    c.fillStyle = '#e8b931'; c.fill();
    if (this.face.complete && this.face.naturalWidth) { c.clip(); c.drawImage(this.face, 30, 20, 190, 190, cx - R + 1.5, cy - R + 1.5, R * 2 - 3, R * 2 - 3); }
    c.restore();
    c.strokeStyle = '#ffd76a'; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();
  }
}
