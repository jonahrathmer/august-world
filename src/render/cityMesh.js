// Builds merged chunk meshes for buildings + roads; manages per-building "extras" (animated/special objects)
import * as THREE from 'three';
import { N, T, CHUNK, LAND_H, idx, inBounds } from '../core/constants.js';
import { BUILDINGS } from '../core/catalog.js';
import { GB, makeCityMaterial } from './geo.js';
import { MODELS, ZONE_STYLES } from './models.js';

// Registry for special per-building objects (textures, animations). Modules may register:
//   EXTRAS[modelKey] = (building, game) => THREE.Object3D   (object positioned in footprint-local coords; we move it)
//   object.userData.update?(dt, t, building)
export const EXTRAS = {};

const VARIANTS = 18;

export class CityMesh {
  constructor(game) {
    this.game = game;
    this.mat = makeCityMaterial(game.gfx.uniforms);
    this.group = new THREE.Group();
    game.gfx.scene.add(this.group);
    this.chunks = new Map();     // key -> mesh
    this.dirty = new Set();
    this.cache = new Map();      // model geometry cache
    this.extras = new Map();     // building id -> Object3D
    this.extraGroup = new THREE.Group(); game.gfx.scene.add(this.extraGroup);
    game.on('tilesChanged', ({ x, y, w, h }) => this.markRect(x, y, w, h));
    game.on('built', ({ building }) => this.syncExtra(building));
    game.on('upgraded', ({ building }) => this.syncExtra(building, true));
    game.on('demolished', ({ building }) => this.removeExtra(building.id));
    game.gfx.updaters.add((dt, t) => this.update(dt, t));
    this.rebuildAll();
  }

  key(cx, cy) { return cy * 1000 + cx; }
  markRect(x, y, w = 1, h = 1) {
    // include neighbors because big buildings belong to origin chunk and roads depend on neighbors
    for (let yy = y - 1; yy <= y + h; yy++) for (let xx = x - 1; xx <= x + w; xx++) {
      if (!inBounds(xx, yy)) continue;
      this.dirty.add(this.key(Math.floor(xx / CHUNK), Math.floor(yy / CHUNK)));
      const id = this.game.world.bld[idx(xx, yy)];
      if (id) { const b = this.game.state.buildings[id]; if (b) this.dirty.add(this.key(Math.floor(b.x / CHUNK), Math.floor(b.y / CHUNK))); }
    }
  }
  rebuildAll() {
    for (let cy = 0; cy < N / CHUNK; cy++) for (let cx = 0; cx < N / CHUNK; cx++) this.dirty.add(this.key(cx, cy));
    for (const [id, o] of this.extras) { this.extraGroup.remove(o); }
    this.extras.clear();
    for (const b of Object.values(this.game.state.buildings)) this.syncExtra(b);
  }

  // geometry for a building (cached)
  buildingGeo(b) {
    const def = BUILDINGS[b.type]; if (!def) return null;
    const v = b.variant % VARIANTS;
    const rot = b.w === b.h ? (b.rot || 0) : ((b.rot || 0) & 2);
    // district / culture style for grown zone buildings (game.styleAt(b) -> style id string or '')
    const style = def.grown && this.game.styleAt ? (this.game.styleAt(b) || '') : '';
    const key = `${def.model}|${b.level}|${v}|${rot}|${b.abandoned ? 1 : 0}|${b.destroyed ? 1 : 0}|${style}`;
    let g = this.cache.get(key);
    if (g) return g;
    const gb = new GB();
    if (b.destroyed) {
      // rubble
      for (let k = 0; k < 6 * b.w; k++) gb.box(0.2 + ((k * 37) % 10) / 10 * (b.w - 0.4), 0, 0.2 + ((k * 53) % 10) / 10 * (b.h - 0.4), 0.2, 0.08 + (k % 3) * 0.05, 0.18, k % 2 ? 0x555555 : 0x6b5b4b, null, k);
    } else {
      const fn = MODELS[def.model];
      const opts = { w: b.w, h: b.h, level: b.level, variant: v + 1, rot, style, palette: style && ZONE_STYLES[style] ? ZONE_STYLES[style].palette : null };
      if (fn) fn(gb, opts);
      else gb.box(b.w / 2, 0, b.h / 2, b.w * 0.8, 0.5, b.h * 0.8, 0xff00ff);
      if (style && ZONE_STYLES[style] && ZONE_STYLES[style].decorate && !b.abandoned) {
        try { ZONE_STYLES[style].decorate(gb, opts, def.model); } catch (e) { console.warn('style decorate failed', style, e); }
      }
    }
    g = gb.build();
    if (b.abandoned) {
      const c = g.attributes.color; for (let i = 0; i < c.count * 3; i++) c.array[i] = c.array[i] * 0.45 + 0.05;
      g.attributes.emissive.array.fill(0);
    }
    if (rot) {
      g.translate(-b.w / 2, 0, -b.h / 2); g.rotateY(-rot * Math.PI / 2); g.translate(b.w / 2, 0, b.h / 2);
    }
    this.cache.set(key, g);
    return g;
  }

  roadGeo(mask, bridge, lights) {
    const key = `road|${mask}|${bridge}|${lights}`;
    let g = this.cache.get(key); if (g) return g;
    const gb = new GB();
    const asphalt = 0x3b3f45, side = 0xb9b4a8, line = 0xf2d24b;
    const n = mask & 1, e = mask & 2, s = mask & 4, w = mask & 8;
    const y0 = 0.0;
    if (bridge) {
      gb.box(0.5, -0.06, 0.5, 1.0, 0.08, 1.0, 0x8d9096);
      gb.box(0.5, -1.4, 0.5, 0.14, 1.34, 0.14, 0x9da0a6);
    }
    gb.box(0.5, y0, 0.5, 1.0, 0.025, 1.0, side);
    gb.box(0.5, y0 + 0.005, 0.5, 0.72, 0.025, 0.72, asphalt);
    // extend asphalt to connected edges
    if (n) gb.box(0.5, y0 + 0.005, 0.07, 0.72, 0.025, 0.14, asphalt);
    if (s) gb.box(0.5, y0 + 0.005, 0.93, 0.72, 0.025, 0.14, asphalt);
    if (w) gb.box(0.07, y0 + 0.005, 0.5, 0.14, 0.025, 0.72, asphalt);
    if (e) gb.box(0.93, y0 + 0.005, 0.5, 0.14, 0.025, 0.72, asphalt);
    const cnt = (n ? 1 : 0) + (e ? 1 : 0) + (s ? 1 : 0) + (w ? 1 : 0);
    const ly = y0 + 0.032;
    if (cnt <= 2 && ((n && s && !e && !w) || (!n && !s))) {
      // straight N-S or E-W (or dead end)
      if (n || s || (!e && !w)) { for (const z of [0.15, 0.5, 0.85]) gb.box(0.5, ly, z, 0.03, 0.004, 0.16, line); }
      else { for (const x of [0.15, 0.5, 0.85]) gb.box(x, ly, 0.5, 0.16, 0.004, 0.03, line); }
    } else if (cnt === 2) {
      // corner
      if (n) gb.box(0.5, ly, 0.25, 0.03, 0.004, 0.45, line);
      if (s) gb.box(0.5, ly, 0.75, 0.03, 0.004, 0.45, line);
      if (w) gb.box(0.25, ly, 0.5, 0.45, 0.004, 0.03, line);
      if (e) gb.box(0.75, ly, 0.5, 0.45, 0.004, 0.03, line);
    } else if (cnt >= 3) {
      // intersection: crosswalks
      for (let k = 0; k < 5; k++) {
        const o = 0.22 + k * 0.14;
        if (n) gb.box(o, ly, 0.1, 0.07, 0.004, 0.12, 0xffffff);
        if (s) gb.box(o, ly, 0.9, 0.07, 0.004, 0.12, 0xffffff);
        if (w) gb.box(0.1, ly, o, 0.12, 0.004, 0.07, 0xffffff);
        if (e) gb.box(0.9, ly, o, 0.12, 0.004, 0.07, 0xffffff);
      }
    }
    if (lights) {
      gb.cyl(0.1, 0, 0.1, 0.012, 0.015, 0.42, 4, 0x555b61);
      gb.box(0.15, 0.42, 0.1, 0.1, 0.02, 0.03, 0x555b61);
      gb.box(0.19, 0.405, 0.1, 0.05, 0.012, 0.03, 0xfff4d0, 0xffd27a);
    }
    if (bridge) { gb.box(0.5, 0.02, 0.03, 1.0, 0.08, 0.03, 0xdddddd); gb.box(0.5, 0.02, 0.97, 1.0, 0.08, 0.03, 0xdddddd); }
    g = gb.build();
    this.cache.set(key, g);
    return g;
  }

  rebuildChunk(k) {
    const cx = k % 1000, cy = Math.floor(k / 1000);
    const w = this.game.world, S = this.game.state;
    const parts = []; // [geometry, ox, oy, oz]
    const x0 = cx * CHUNK, y0 = cy * CHUNK;
    const seen = new Set();
    for (let y = y0; y < y0 + CHUNK; y++) for (let x = x0; x < x0 + CHUNK; x++) {
      const i = idx(x, y);
      if (w.road[i]) {
        const mask = (w.isRoad(x, y - 1) ? 1 : 0) | (w.isRoad(x + 1, y) ? 2 : 0) | (w.isRoad(x, y + 1) ? 4 : 0) | (w.isRoad(x - 1, y) ? 8 : 0);
        const bridge = w.terrain[i] === T.WATER;
        const lights = ((x * 7 + y * 13) % 3 === 0);
        parts.push([this.roadGeo(mask, bridge, lights), x, LAND_H, y]);
      }
      const id = w.bld[i];
      if (id && !seen.has(id)) {
        seen.add(id);
        const b = S.buildings[id];
        if (b && b.x === x && b.y === y) {
          const g0 = this.buildingGeo(b); if (!g0 || !g0.attributes.position) continue;
          parts.push([g0, x, LAND_H, y]);
        }
      }
    }
    const old = this.chunks.get(k);
    if (old) { this.group.remove(old); old.geometry.dispose(); this.chunks.delete(k); }
    if (!parts.length) return;
    // fast merge: preallocate and copy with translation
    let n = 0; for (const [g] of parts) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), em = new Float32Array(n * 4);
    let o = 0;
    for (const [g, ox, oy, oz] of parts) {
      const c = g.attributes.position.count;
      const p = g.attributes.position.array;
      for (let j = 0; j < c; j++) { const a = j * 3, b = (o + j) * 3; pos[b] = p[a] + ox; pos[b + 1] = p[a + 1] + oy; pos[b + 2] = p[a + 2] + oz; }
      nor.set(g.attributes.normal.array, o * 3);
      col.set(g.attributes.color.array, o * 3);
      em.set(g.attributes.emissive.array, o * 4);
      o += c;
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    merged.setAttribute('color', new THREE.BufferAttribute(col, 3));
    merged.setAttribute('emissive', new THREE.BufferAttribute(em, 4));
    merged.computeBoundingSphere(); merged.computeBoundingBox();
    // free CPU-side copies once uploaded to the GPU (nothing reads merged chunk arrays back)
    const free = function () { this.array = null; };
    for (const k of ['position', 'normal', 'color', 'emissive']) merged.attributes[k].onUploadCallback = free;
    const mesh = new THREE.Mesh(merged, this.mat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.group.add(mesh); this.chunks.set(k, mesh);
  }

  // per-building extras (animated parts, textured statues, etc.)
  syncExtra(b, replace = false) {
    const def = BUILDINGS[b.type]; if (!def) return;
    const fn = EXTRAS[def.model];
    if (!fn) return;
    if (this.extras.has(b.id)) { if (!replace) return; this.removeExtra(b.id); }
    try {
      const o = fn(b, this.game);
      if (!o) return;
      o.position.x += b.x; o.position.y += LAND_H; o.position.z += b.y;
      o.userData.building = b;
      o.traverse(c => { if (c.isMesh && !c.userData.noShadow && !o.userData.noShadow) { c.castShadow = true; c.receiveShadow = true; } });
      this.extraGroup.add(o); this.extras.set(b.id, o);
    } catch (e) { console.error('extra failed', def.model, e); }
  }
  removeExtra(id) {
    const o = this.extras.get(id); if (!o) return;
    this.extraGroup.remove(o);
    o.traverse(c => { if (c.geometry && !c.geometry.userData?.shared && !c.userData.sharedGeo && !o.userData.sharedGeo) c.geometry.dispose(); });
    if (o.userData.dispose) { try { o.userData.dispose(); } catch (e) { } }
    this.extras.delete(id);
  }

  update(dt, t) {
    // rebuild a few dirty chunks per frame
    let n = 0;
    const t0 = performance.now();
    for (const k of this.dirty) { this.rebuildChunk(k); this.dirty.delete(k); if (++n >= 8 || performance.now() - t0 > 8) break; }
    for (const o of this.extras.values()) if (o.userData.update) o.userData.update(dt, t, o.userData.building);
  }
}

// default extras: spinning wind turbine blades
EXTRAS.wind = (b) => {
  const g = new THREE.Group();
  const hub = new THREE.Group(); hub.position.set(0.5, 1.82, 0.62);
  const mat = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.6 });
  for (let k = 0; k < 3; k++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.75, 0.015), mat);
    blade.geometry.translate(0, 0.37, 0);
    blade.rotation.z = k * Math.PI * 2 / 3; hub.add(blade);
  }
  g.add(hub);
  const speed = 1.5 + (b.variant % 5) * 0.2;
  g.userData.update = (dt) => { hub.rotation.z += dt * speed; };
  return g;
};
