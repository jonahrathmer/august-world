// Module: life — makes the republic ALIVE.
//   traffic (cars, taxis, tuk-tuks, scooters, buses, trucks) on the road grid, boats & ships at sea,
//   airport planes / jets with contrails, seagulls, drifting clouds, pedestrians, rocket launches,
//   and every visual effect fired through game.emit('fx', {type, x, y, w, h, ...}):
//     build · dust · fireworks · confetti · explosion · smoke  (+ sparkle, launch)
//   plus chimney smoke / cooling-tower steam and a little dust puff when zones grow.
// Public API (game.modules.life): fx(type, opts), launchRocket(), counts()
// Persistent data: game.state.mods.life = { launches, nextLaunchDay, cruiseAnnounced }
import * as THREE from 'three';
import { makeCityMaterial } from '../render/geo.js';
import { BUILDINGS } from '../core/catalog.js';
import { ParticlePool, GlowLayer } from './life/particles.js';
import { Traffic } from './life/traffic.js';
import { Sea } from './life/sea.js';
import { Sky } from './life/sky.js';
import { FX } from './life/fx.js';
import { Rockets, patchSpaceportModel } from './life/rocket.js';
import { People } from './life/people.js';

const CHIMNEY_TYPES = new Set(['ind', 'gas', 'thorium']);
const PEOPLE_TYPES = new Set(['plaza', 'park', 'beachclub', 'cafe', 'stadium', 'casino', 'statue', 'palace', 'residence']);
const VEHICLE_SITES = new Set(['airport', 'seaport', 'marina', 'spaceport', 'beachclub']);
const _night = new THREE.Color(0.3, 0.33, 0.45), _gold = new THREE.Color(1, 0.86, 0.72);

class Life {
  constructor(game) {
    this.game = game; this.gfx = game.gfx;
    this.group = new THREE.Group(); this.group.name = 'life';
    this.gfx.scene.add(this.group);
    this.mat = makeCityMaterial(this.gfx.uniforms);
    this.smoke = new ParticlePool(this.gfx, { capacity: 4500, renderOrder: 3 });
    this.glow = new ParticlePool(this.gfx, { capacity: 4000, additive: true, renderOrder: 3 });
    this.lights = new GlowLayer(this.gfx, 2200, 3);
    this.wind = { x: 0.3, z: 0.12 };
    this.time = 0;
    this.byType = null;
    this.dirty = { sites: true, chimneys: true, people: true };
    this.scanT = 0; this.peopleT = 0;
    this.errors = {};

    this.fx = new FX(this);
    this.traffic = new Traffic(this);
    this.sea = new Sea(this);
    this.sky = new Sky(this);
    this.rockets = new Rockets(this);
    this.people = new People(this);

    const g = game;
    g.on('fx', (e) => { try { this.fx.handle(e); } catch (err) { console.error('life fx', err); } });
    g.on('roadsChanged', () => this.traffic.rebuild());
    const onB = (ev, kind) => {
      const b = ev && ev.building; if (!b) return;
      this.byType = null;
      const def = BUILDINGS[b.type];
      if (CHIMNEY_TYPES.has(b.type) || (def && (def.model === 'gas' || def.model === 'nuclear'))) this.dirty.chimneys = true;
      if (PEOPLE_TYPES.has(b.type)) this.dirty.people = true;
      if (VEHICLE_SITES.has(b.type)) this.dirty.sites = true;
      if (kind === 'built' && def && def.grown && g.started) this.fx.growPuff(b);
      if (kind === 'upgraded' && def && def.grown && g.started && Math.random() < 0.5) this.fx.growPuff(b, true);
    };
    g.on('built', (e) => onB(e, 'built'));
    g.on('demolished', (e) => onB(e, 'demolished'));
    g.on('upgraded', (e) => onB(e, 'upgraded'));
    g.on('day', () => { try { this.rockets.onDay(); } catch (err) { console.error(err); } });
    const reset = () => {
      this.ensureState(); this.byType = null;
      this.dirty.sites = this.dirty.chimneys = this.dirty.people = true;
      this.traffic.rebuild(); this.sky.gulls.scan();
    };
    g.on('gameStarted', reset);
    g.on('stateLoaded', reset);
    this.ensureState();
    this.gfx.updaters.add((dt, t) => this.update(dt, t));
  }

  ensureState() {
    const s = this.game.state; if (!s) return null;
    if (!s.mods) s.mods = {};
    if (!s.mods.life || typeof s.mods.life !== 'object') s.mods.life = {};
    const L = s.mods.life;
    if (typeof L.launches !== 'number') L.launches = 0;
    if (L.nextLaunchDay === undefined) L.nextLaunchDay = null;
    return L;
  }
  st() { return this.ensureState() || {}; }

  find(type) {
    if (!this.byType) {
      const m = new Map();
      const B = this.game.state && this.game.state.buildings;
      if (B) for (const b of Object.values(B)) { if (b.destroyed) continue; let a = m.get(b.type); if (!a) m.set(b.type, a = []); a.push(b); }
      this.byType = m;
    }
    return this.byType.get(type) || [];
  }
  capital() { return this.find('residence')[0] || null; }
  puffAt(x, y, z, n, size) { this.fx.puffAt(x, y, z, n, size); }

  simMul() {
    const g = this.game;
    if (g.paused || !g.started) return 0;
    const s = g.speed || 1;
    return s <= 1 ? 1 : s <= 2 ? 1.45 : 2.1;
  }

  safe(name, fn) {
    if ((this.errors[name] || 0) > 5) return;
    try { fn(); } catch (err) { this.errors[name] = (this.errors[name] || 0) + 1; console.error('life:' + name, err); }
  }

  update(dt, t) {
    if (!this.game.state || !this.game.world) return;
    this.time += dt;
    const mul = this.simMul();
    // wind slowly veers
    const wa = 0.35 + Math.sin(this.time * 0.013) * 0.6;
    this.wind.x = Math.cos(wa) * 0.35; this.wind.z = Math.sin(wa) * 0.35;
    this.smoke.windX = this.glow.windX = this.wind.x; this.smoke.windZ = this.glow.windZ = this.wind.z;

    // deferred rescans
    this.scanT -= dt; this.peopleT -= dt;
    if (this.scanT <= 0) {
      this.scanT = 0.5;
      if (this.dirty.sites) { this.dirty.sites = false; this.safe('sites', () => { this.sky.syncAirports(); this.rockets.sync(); this.sea.retarget = 0; }); }
      if (this.dirty.chimneys) { this.dirty.chimneys = false; this.safe('chimneys', () => this.fx.rebuildChimneys()); }
    }
    if (this.peopleT <= 0 && (this.dirty.people || this.peopleT < -20)) { this.peopleT = 2; this.dirty.people = false; this.safe('people', () => this.people.rebuild()); }

    // smoke lighting follows the sun
    const night = this.gfx.night, sunY = this.gfx.sunDir.y;
    const golden = Math.max(0, 1 - Math.abs(sunY - 0.1) / 0.25) * (sunY > -0.1 ? 1 : 0);
    const L = this.smoke.uniforms.uLight.value;
    L.setRGB(1, 1, 1).lerp(_gold, golden * 0.6).lerp(_night, night * 0.85);

    this.lights.begin();
    this.safe('traffic', () => this.traffic.update(dt, mul));
    this.safe('sea', () => this.sea.update(dt, mul));
    this.safe('sky', () => this.sky.update(dt, t, mul));
    this.safe('rockets', () => this.rockets.update(dt, mul));
    this.safe('people', () => this.people.update(dt, mul));
    this.safe('fx', () => this.fx.update(dt, mul));
    this.lights.end();
    this.smoke.update(dt);
    this.glow.update(dt);
  }

  counts() {
    return {
      cars: this.traffic.total, carTarget: this.traffic.target,
      boats: this.sea.lists.reduce((a, l) => a + l.length, 0), ships: this.sea.ships.filter(s => s.mesh.visible).length, cruise: !!this.sea.cruise,
      planes: this.sky.planes.size, gulls: this.sky.gulls.mesh.count, people: this.people.mesh.count,
      smoke: this.smoke.n, glow: this.glow.n, lights: this.lights.n, chimneys: this.fx.chimneys.length, emitters: this.fx.emitters.length,
      rocket: this.rockets.state,
    };
  }
}

export function install(game) {
  patchSpaceportModel();
  const life = new Life(game);
  return {
    life,
    fx: (type, opts = {}) => life.fx.handle({ ...opts, type }),
    launchRocket: () => life.rockets.launch(true),
    counts: () => life.counts(),
  };
}
