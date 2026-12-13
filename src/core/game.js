// The Game object ties everything together. Modules receive `game` and use its API:
//   game.on(ev, fn) / game.emit(ev, ...args)       event bus (see core/bus.js)
//   game.state                                      serializable state (money, stats, nation, mods...)
//   game.world / game.sim / game.gfx / game.city / game.terrain / game.tools / game.ui
//   game.notify(msg, type='info'|'good'|'bad'|'news', opts)
//   game.save() / game.load()
import { Director } from './director.js';
import * as cloud from './cloud.js';
import { Bus } from './bus.js';
import { World } from './world.js';
import { Sim, newState, dateOf } from './sim.js';
import { SEC_PER_DAY, SEC_PER_VISUAL_DAY, N } from './constants.js';
import { BUILDINGS } from './catalog.js';

const SAVE_KEY = 'august-republic-save-v1';

export class Game {
  constructor() {
    this.bus = new Bus();
    this.director = new Director(this);
    this.speed = 1; this.paused = false;
    this.dayAcc = 0;
    this.modules = {};
    this.started = false;
    this.treesDirty = false; this.treeTimer = 0;
  }
  on(ev, fn) { return this.bus.on(ev, fn); }
  emit(ev, ...a) { this.bus.emit(ev, ...a); }
  notify(msg, type = 'info', opts = {}) { this.emit('notify', { msg, type, ...opts }); }
  get date() { return dateOf(this.state.day); }

  newWorld(opts = {}) {
    this.state = newState(opts);
    this.state.seed = opts.seed ?? Math.floor(Math.random() * 1e6);
    this.world = new World(this.state.seed, opts.climate || 'tropical');
    this.world.generate();
    this.sim = new Sim(this);
  }

  // place starting capital & a road stub
  foundCapital() {
    const c = N / 2;
    const x = c - 1, y = c - 1;
    this.sim._create('residence', x, y, { level: 1 });
    const path = []; for (let k = -6; k <= 7; k++) path.push([c + k, c + 1]);
    const money = this.state.money; this.sim.buildRoad(path); this.state.money = money;
    this.sim.computePower(); this.sim.computeServices(); this.sim.computeStats();
  }

  hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; } }
  // Keep a copy of a save that failed to load, so a bad build never destroys progress for good.
  backupSave(reason = '') {
    try { const raw = localStorage.getItem(SAVE_KEY); if (raw) localStorage.setItem(SAVE_KEY + '-backup', raw); console.warn('save backed up:', reason); } catch {}
  }
  // save(silent, {cloud:'auto'|'force'|false}) -> local save always, cloud upload throttled (~25 s) or forced
  save(silent = false, { cloud: cloudMode = 'auto' } = {}) {
    let data = null;
    try {
      data = { state: this.state, world: this.world.serialize(), t: Date.now(), worldId: this.worldId || null };
      this.emit('beforeSave', data);
    } catch (e) { console.error(e); return false; }
    const now = Date.now();
    if (this.worldId && cloudMode && (cloudMode === 'force' || now - (this._lastCloud || 0) > 25000)) {
      this._lastCloud = now;
      this.lastCloudSave = cloud.saveWorld(this.worldId, data).then((ok) => {
        if (ok) { this.cloudOk = true; this._cloudWarned = false; }
        else if (!this._cloudWarned) { this._cloudWarned = true; this.cloudOk = false; if (!silent) this.notify('Cloud save unreachable — your progress is kept on this device and will upload when the connection returns.', 'bad'); }
        return ok;
      });
    }
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      if (!silent) this.notify('Game saved 💾' + (this.worldId ? ' (and backed up to the cloud ☁️)' : ''), 'good');
      return true;
    } catch (e) {
      console.error(e);
      if (!silent || !this._saveWarned) { this._saveWarned = true; this.notify('Save failed — the browser refused storage (private mode or disk full). Progress may not persist.', 'bad'); }
      return false;
    }
  }
  loadSaveData() {
    try { const raw = localStorage.getItem(SAVE_KEY); return raw ? JSON.parse(raw) : null; } catch { return null; }
  }
  // Backfill root fields an older or partial save may lack (one level deep for plain objects).
  static repairState(st) {
    const def = newState();
    if (!st || typeof st !== 'object') return def;
    for (const [k, v] of Object.entries(def)) {
      const cur = st[k];
      if (cur === undefined || cur === null || (typeof v === 'object' && !Array.isArray(v) && (typeof cur !== 'object' || Array.isArray(cur)))) st[k] = v;
      else if (Array.isArray(v) && !Array.isArray(cur)) st[k] = v;
      else if (typeof v === 'number' && !Number.isFinite(cur)) st[k] = v;
      else if (v && typeof v === 'object' && !Array.isArray(v)) { for (const [kk, vv] of Object.entries(v)) if (cur[kk] === undefined) cur[kk] = vv; }
    }
    for (const [name, slice] of Object.entries(st.mods)) if (slice !== undefined && (slice === null || typeof slice !== 'object')) delete st.mods[name];
    for (const [id, b] of Object.entries(st.buildings)) {
      if (!b || typeof b !== 'object' || !Number.isFinite(b.x) || !Number.isFinite(b.y)) { delete st.buildings[id]; continue; }
      if (!Number.isFinite(b.w)) b.w = BUILDINGS[b.type]?.w || 1;
      if (!Number.isFinite(b.h)) b.h = BUILDINGS[b.type]?.h || 1;
      if (b.id === undefined) b.id = +id;
    }
    if (!Number.isFinite(st.nextId) || st.nextId <= Math.max(0, ...Object.keys(st.buildings).map(Number).filter(Number.isFinite))) st.nextId = Math.max(0, ...Object.keys(st.buildings).map(Number).filter(Number.isFinite)) + 1;
    return st;
  }
  loadFrom(data) {
    if (!data || !data.state || !data.world) throw new Error('save is missing its state or world');
    this.state = Game.repairState(data.state);
    this.world = World.deserialize(data.world);
    // restore building tile occupancy
    for (const b of Object.values(this.state.buildings)) {
      if (!BUILDINGS[b.type]) { delete this.state.buildings[b.id]; continue; }
      if (b.x < 0 || b.y < 0 || b.x + b.w > N || b.y + b.h > N) { delete this.state.buildings[b.id]; continue; }
      for (let yy = b.y; yy < b.y + b.h; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) this.world.bld[yy * N + xx] = b.id;
    }
    this.sim = new Sim(this);
    for (const b of Object.values(this.state.buildings)) if (BUILDINGS[b.type].grown && b.rot === undefined) b.rot = this.sim.faceRoad(b.x, b.y);
    this.sim.computePower(); this.sim.computeServices(); this.sim.computeStats();
  }
  // Leave this world for another one (or for the founding screen when id is null). The current world is
  // uploaded first; if the cloud can't be reached we stay put so nothing is ever lost.
  async leaveWorld(id) {
    if (this.worldId) {
      this.save(true, { cloud: 'force' });
      const ok = await (this.lastCloudSave || Promise.resolve(false));
      if (!ok) { this.notify("Couldn't reach the cloud, so you're staying here to keep this world safe. Try again in a moment.", 'bad'); return false; }
    }
    this.skipSaveOnUnload = true;
    this.deleteSave();
    cloud.setCurrentWorldId(id || null);
    location.href = location.pathname + (id ? '?world=' + encodeURIComponent(id) : '');
    return true;
  }
  deleteSave() { try { localStorage.removeItem(SAVE_KEY); } catch {} }

  setSpeed(s) { this.speed = s; this.paused = s === 0; this.emit('speed', s); }

  update(dt) {
    if (!this.started) return;
    this.director.update(dt);
    const sp = this.paused ? 0 : this.speed;
    if (sp > 0) {
      this.dayAcc += dt * sp;
      let n = 0;
      while (this.dayAcc >= SEC_PER_DAY && n < 4) { this.dayAcc -= SEC_PER_DAY; this.sim.dailyTick(); n++; }
      if (this.dayAcc > SEC_PER_DAY * 4) this.dayAcc = 0;
      this.gfx.setTimeOfDay(this.gfx.timeOfDay + dt * Math.min(sp, 3) / SEC_PER_VISUAL_DAY);
    }
    this.treeTimer += dt;
    if (this.treesDirty && this.treeTimer > 1.2) { this.treesDirty = false; this.treeTimer = 0; this.terrain.buildTrees(); }
    this.emit('tick', dt);
  }
}
