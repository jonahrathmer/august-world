// Floating in-world island labels (territory view). DOM labels projected each frame only while active.
import * as THREE from 'three';
import { COUNTRY } from './data.js';
import { flagHtml } from './flags.js';

const _v = new THREE.Vector3();

export class IslandLabels {
  constructor(game, gp) {
    this.game = game; this.gp = gp;
    this.active = false; this.flashUntil = 0; this.items = [];
    this.el = document.createElement('div'); this.el.className = 'gp-labels hidden';
    this.bar = document.createElement('div'); this.bar.className = 'gp-terrbar glass hidden';
    this.bar.innerHTML = `<span>🏝️ Territory view — click an island to expand the Republic</span><button class="btn" data-x>✕ Exit</button>`;
    const ui = document.getElementById('ui') || document.body;
    ui.appendChild(this.el); ui.appendChild(this.bar);
    this.bar.querySelector('[data-x]').onclick = () => { game.emit('sfx', 'click'); this.toggle(false); };
    this.el.addEventListener('click', (e) => { const l = e.target.closest('[data-rid]'); if (l) { game.emit('sfx', 'click'); this.toggle(false); this.gp.ui.openWorld('territory'); } });
    this.updater = () => this.update();
    game.on('escape', () => { if (this.active) this.toggle(false); });
  }
  build() {
    const gp = this.gp; this.el.innerHTML = ''; this.items = [];
    for (const { r, claimant } of gp.islands()) {
      const d = document.createElement('div');
      d.className = 'gp-label' + (r.owned ? ' owned' : '');
      d.dataset.rid = r.id;
      d.innerHTML = r.owned ? `<b>👑 ${r.name}</b><small>${gp.shortName()}</small>`
        : `<b>${flagHtml(claimant, 'gp-inflag')} ${r.name}</b><small>${COUNTRY[claimant].name} · ₳${gp.islandPrice(r, claimant).toLocaleString('en-US')}</small>`;
      this.el.appendChild(d);
      this.items.push({ d, x: r.cx + 0.5, z: r.cy + 0.5 });
    }
  }
  toggle(on) {
    this.active = on;
    this.bar.classList.toggle('hidden', !on);
    this.sync();
  }
  flash(sec) { this.flashUntil = performance.now() + sec * 1000; this.sync(); setTimeout(() => this.sync(), sec * 1000 + 50); }
  sync() {
    const show = this.active || performance.now() < this.flashUntil;
    if (show) { this.build(); this.el.classList.remove('hidden'); this.game.gfx.updaters.add(this.updater); }
    else { this.el.classList.add('hidden'); this.game.gfx.updaters.delete(this.updater); }
  }
  update() {
    const cam = this.game.gfx.camera, W = window.innerWidth, H = window.innerHeight;
    for (const it of this.items) {
      _v.set(it.x, 1.2, it.z).project(cam);
      if (_v.z > 1 || _v.x < -1.1 || _v.x > 1.1 || _v.y < -1.1 || _v.y > 1.1) { it.d.style.display = 'none'; continue; }
      it.d.style.display = '';
      it.d.style.transform = `translate(${((_v.x + 1) / 2 * W).toFixed(1)}px, ${((1 - _v.y) / 2 * H).toFixed(1)}px) translate(-50%, -100%)`;
    }
  }
}
