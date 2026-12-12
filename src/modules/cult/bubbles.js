// Cult of August — citizens' speech bubbles: DOM bubbles anchored above random homes/shops in view,
// 1-2 at a time, fading in & out. Clicking one flies the camera to the building.
import * as THREE from 'three';
import { BUILDINGS } from '../../core/catalog.js';
import { LAND_H } from '../../core/constants.js';

const WHO = ['🧑', '👩', '👵', '🧔', '👩‍🦰', '🧓', '👨‍🍳', '👩‍💻', '🧑‍🎨', '👨‍🌾', '👷', '🧕', '👱‍♀️', '🧑‍🦱', '👴', '🙋', '💁', '🕵️', '🧑‍🚀', '👰'];
const NAMES = ['Mette', 'Sergei', 'Somchai', 'Lars', 'Olga', 'João', 'Freja', 'Dmitri', 'Ana', 'Niran', 'Søren', 'Katya', 'Pedro', 'Ida', 'Boris', 'Mai', 'Rasmus', 'Tatiana', 'Lucas', 'Anong'];
const _v = new THREE.Vector3();

export class Bubbles {
  constructor(game, el) {
    this.game = game;
    this.root = el;
    this.active = [];
  }

  // anchor: {x,y,z} world or a building; returns bubble or null
  say(text, anchor, opts = {}) {
    if (!text) return null;
    if (this.active.length >= (opts.max || 2)) this.kill(this.active[0]);
    const g = this.game;
    let a = anchor, b = null;
    if (anchor && anchor.type) { b = anchor; a = this.anchorOf(b); }
    if (!a) return null;
    const who = opts.who || WHO[(Math.random() * WHO.length) | 0];
    const name = opts.name === false ? '' : (opts.name || NAMES[(Math.random() * NAMES.length) | 0]);
    const el = document.createElement('div');
    el.className = 'cult-bub' + (opts.gold ? ' gold' : '');
    el.innerHTML = `<div class="card"><span class="who">${who}</span><span class="txt">${name ? `<b>${name}:</b> ` : ''}${text}</span></div>`;
    el.title = 'Click to visit';
    el.firstChild.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      try { g.gfx.flyTo({ tx: a.x, tz: a.z, dist: Math.max(10, Math.min(g.gfx.rig.dist, 18)) }, 1.4); } catch { /* ignore */ }
      g.emit('sfx', 'click');
      this.kill(bub);
    });
    this.root.appendChild(el);
    const life = opts.life || Math.min(12, 4.5 + text.length * 0.055);
    const bub = { el, a, b, age: 0, life, w: 0 };
    this.active.push(bub);
    this.place(bub);
    requestAnimationFrame(() => el.classList.add('in'));
    return bub;
  }

  anchorOf(b) {
    let top = 0.6;
    try {
      const geo = this.game.city.buildingGeo(b);
      if (geo) { if (!geo.boundingBox) geo.computeBoundingBox(); top = geo.boundingBox.max.y; }
    } catch { /* ignore */ }
    return { x: b.x + b.w / 2, y: LAND_H + top + 0.15, z: b.y + b.h / 2 };
  }

  kill(bub) {
    const i = this.active.indexOf(bub); if (i < 0) return;
    this.active.splice(i, 1);
    bub.el.classList.remove('in'); bub.el.classList.add('out');
    setTimeout(() => bub.el.remove(), 450);
  }
  clear() { for (const b of this.active.slice()) this.kill(b); }

  // a random building in view (homes/shops), away from the HUD edges
  pickVisible(filter) {
    const g = this.game, S = g.state, cam = g.gfx.camera;
    const W = window.innerWidth, H = window.innerHeight;
    const all = [];
    for (const b of Object.values(S.buildings)) {
      if (b.destroyed || b.abandoned) continue;
      const d = BUILDINGS[b.type]; if (!d) continue;
      if (filter ? !filter(b, d) : !(d.grown && (b.type === 'res' || b.type === 'com'))) continue;
      all.push(b);
    }
    for (let k = 0; k < 40 && all.length; k++) {
      const b = all[(Math.random() * all.length) | 0];
      _v.set(b.x + b.w / 2, LAND_H + 0.8, b.y + b.h / 2).project(cam);
      if (_v.z > 1) continue;
      const x = (_v.x + 1) / 2 * W, y = (1 - _v.y) / 2 * H;
      if (x > 400 && x < W - 340 && y > 170 && y < H - 190) return b; // clear of cards (left), agenda (right), bars
    }
    return null;
  }

  place(bub) {
    const cam = this.game.gfx.camera;
    _v.set(bub.a.x, bub.a.y, bub.a.z).project(cam);
    const x = (_v.x + 1) / 2 * window.innerWidth, y = (1 - _v.y) / 2 * window.innerHeight;
    const vis = _v.z < 1 && _v.x > -1.1 && _v.x < 1.1 && y > 120 && y < window.innerHeight - 110; // never under the top bar / toolbar
    bub.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    bub.el.style.visibility = vis ? 'visible' : 'hidden';
  }

  update(dt) {
    for (const bub of this.active.slice()) {
      bub.age += dt;
      if (bub.age > bub.life) { this.kill(bub); continue; }
      this.place(bub);
    }
  }
}
