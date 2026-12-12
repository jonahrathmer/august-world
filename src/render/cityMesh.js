// Builds merged chunk meshes for buildings + roads; manages per-building "extras" (animated/special objects)
//
// Performance layout (see render/perf/*):
//  * chunk meshes use a compact packed vertex layout (20 B/vertex instead of 52) and the packed variant of the city
//    material (this.chunkMat). this.mat stays the Float32 material that modules use with GB geometries.
//  * chunk meshes do NOT cast shadows. Each building's cached geometry gets a cheap block proxy (perf/lod.js); the
//    proxies of 2x2 chunks are merged into one shadow-caster mesh that is skipped in every colour pass (it only
//    draws into the shadow map). Chunks still receive shadows.
//  * far chunks (camera distance > LOD_DIST[quality] * lodBias) swap to a block LOD built lazily from the same
//    per-building analysis (roof colours, banded wall colours, night-window glow), with hysteresis.
//  * dirty chunks rebuild nearest-first under a per-frame time budget; model generation is resumable, so one frame
//    never pays for a whole cold chunk.
import * as THREE from 'three';
import { N, T, CHUNK, LAND_H, idx, inBounds } from '../core/constants.js';
import { BUILDINGS } from '../core/catalog.js';
import { GB, makeCityMaterial } from './geo.js';
import { MODELS, ZONE_STYLES } from './models.js';
import { mergePacked, packedAttrs, placePacked } from './perf/pack.js';
import { analyzeGeo, flatLod } from './perf/lod.js';

// distance (camera -> chunk) beyond which a chunk shows its block LOD; scaled by viewport height and gfx.lodBias
const LOD_DIST = { low: 80, medium: 105, high: 135, ultra: 175 };
const LOD_HYST = 0.86;           // switch back to detail below LOD_DIST * LOD_HYST
const SG = 2;                    // shadow-proxy groups are SG x SG chunks
const FRAME_BUDGET_MS = 6;       // chunk work per frame during play (boot / full rebuilds get more)

// Registry for special per-building objects (textures, animations). Modules may register:
//   EXTRAS[modelKey] = (building, game) => THREE.Object3D   (object positioned in footprint-local coords; we move it)
//   object.userData.update?(dt, t, building)
export const EXTRAS = {};

const VARIANTS = 18;

export class CityMesh {
  constructor(game) {
    this.game = game;
    this.mat = makeCityMaterial(game.gfx.uniforms);                    // Float32 GB geometries (modules)
    this.chunkMat = makeCityMaterial(game.gfx.uniforms, { packed: true }); // packed chunk meshes
    this.lodMat = makeCityMaterial(game.gfx.uniforms, { packed: true, lod: true }); // block LOD meshes
    // shadow-only proxy material: never writes colour/depth (and the proxy meshes skip their colour-pass draw)
    this.proxyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    this.group = new THREE.Group();
    game.gfx.scene.add(this.group);
    this.chunks = new Map();     // key -> detail mesh
    this.lods = new Map();       // key -> block LOD mesh (built lazily)
    this.info = new Map();       // key -> { lodParts, proxy, lod }
    this.shadowGroups = new Map(); // group key -> shadow proxy mesh
    this.shadowDirty = new Set();
    this.lodBias = 1;            // >1 keeps detail further out
    this.lodEnabled = true;
    this.budgetMs = FRAME_BUDGET_MS;
    this._boost = 0;             // larger budget until a rebuildAll completes
    this._msPerVert = 2.5e-5;    // running estimate of chunk assembly cost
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
    this._boost = 1;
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
    if (g.attributes.position) g.computeBoundingBox();
    g.userData.miss = true; // freshly generated (rebuildChunk uses this for its time budget)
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
    g.computeBoundingBox();
    if (!bridge) {
      // far LOD: kerb + asphalt as flat quads at their real heights (markings dropped, lamp head kept for night)
      const A = 0.14, B = 0.86, ya = y0 + 0.03, ys = y0 + 0.025;
      const r = [[0, 0, 1, 1, ys, side], [A, A, B, B, ya, asphalt]];
      if (n) r.push([A, 0, B, A, ya, asphalt]);
      if (s) r.push([A, B, B, 1, ya, asphalt]);
      if (w) r.push([0, A, A, B, ya, asphalt]);
      if (e) r.push([B, A, 1, B, ya, asphalt]);
      if (lights) r.push([0.165, 0.085, 0.215, 0.115, 0.42, 0xfff4d0, 0xffd27a]);
      g.userData.lod = flatLod(r, [0, 0, 0, 1, lights ? 0.42 : 0.03, 1]);
    }
    this.cache.set(key, g);
    return g;
  }

  // Rebuild one chunk. With a deadline, model generation / analysis is resumable: returns false if the deadline hit
  // before the chunk could be assembled (the chunk stays dirty and the old meshes stay on screen).
  rebuildChunk(k, deadline = 0) {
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
          parts.push([g0, x, LAND_H, y, true]);
          if (g0.userData.miss) { g0.userData.miss = false; if (deadline && performance.now() > deadline) return false; }
        }
      }
    }
    // per-geometry packed attributes + block analysis (cached on the geometry; resumable)
    for (const p of parts) {
      const g = p[0];
      if (g.userData.pk && g.userData.lod) continue;
      packedAttrs(g); analyzeGeo(g);
      if (deadline && performance.now() > deadline) return false;
    }
    const wasLod = this.info.get(k)?.lod || false;
    this.disposeChunk(k);
    if (!parts.length) return true;
    const detail = [], lodParts = [];
    let shN = 0;
    for (const [g, ox, oy, oz, isB] of parts) {
      const bb = g.boundingBox;
      detail.push([{ pos: g.attributes.position.array, n: g.userData.pk.n, c: g.userData.pk.c, e: g.userData.pk.e, count: g.attributes.position.count, box: [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z] }, ox, oy, oz]);
      const L = g.userData.lod;
      if (L.lod) lodParts.push([L.lod, ox, oy, oz]);
      if (isB && L.shadow) shN += L.shadow.length;
    }
    const m = mergePacked(detail);
    const mesh = new THREE.Mesh(m.geo, this.chunkMat);
    placePacked(mesh, m);
    mesh.castShadow = false; mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    this.group.add(mesh); this.chunks.set(k, mesh);
    // shadow proxy positions (world space)
    let proxy = null;
    if (shN) {
      proxy = new Float32Array(shN);
      let o = 0;
      for (const [g, ox, oy, oz, isB] of parts) {
        const S = isB && g.userData.lod.shadow; if (!S) continue;
        for (let j = 0; j < S.length; j += 3) { proxy[o + j] = S[j] + ox; proxy[o + j + 1] = S[j + 1] + oy; proxy[o + j + 2] = S[j + 2] + oz; }
        o += S.length;
      }
    }
    this.info.set(k, { lodParts, proxy, lod: false });
    this.shadowDirty.add(this.groupKey(k));
    if (wasLod && this.lodEnabled) this.setLod(k, true);
    return true;
  }

  groupKey(k) { const cx = k % 1000, cy = Math.floor(k / 1000); return Math.floor(cy / SG) * 1000 + Math.floor(cx / SG); }

  disposeChunk(k) {
    const old = this.chunks.get(k);
    if (old) { this.group.remove(old); old.geometry.dispose(); this.chunks.delete(k); }
    const lod = this.lods.get(k);
    if (lod) { this.group.remove(lod); lod.geometry.dispose(); this.lods.delete(k); }
    if (this.info.has(k)) { this.info.delete(k); this.shadowDirty.add(this.groupKey(k)); }
  }

  // block LOD mesh for a chunk (built on first use, dropped when the chunk rebuilds)
  ensureLod(k) {
    let mesh = this.lods.get(k);
    if (mesh) return mesh;
    const inf = this.info.get(k);
    if (!inf || !inf.lodParts.length) return null;
    const m = mergePacked(inf.lodParts);
    mesh = new THREE.Mesh(m.geo, this.lodMat);
    placePacked(mesh, m);
    mesh.castShadow = false; mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.userData.lod = true;
    mesh.visible = false;
    this.group.add(mesh); this.lods.set(k, mesh);
    return mesh;
  }

  setLod(k, on) {
    const inf = this.info.get(k), det = this.chunks.get(k);
    if (!inf || !det) return;
    const lod = on ? this.ensureLod(k) : this.lods.get(k);
    if (on && !lod) on = false;
    inf.lod = on;
    det.visible = !on;
    if (lod) lod.visible = on;
  }

  // merged shadow-caster proxies per SG x SG chunk group
  rebuildShadowGroup(gk) {
    const old = this.shadowGroups.get(gk);
    if (old) { this.group.remove(old); old.geometry.dispose(); this.shadowGroups.delete(gk); }
    const gx = gk % 1000, gy = Math.floor(gk / 1000);
    const arrs = []; let n = 0;
    for (let cy = gy * SG; cy < gy * SG + SG; cy++) for (let cx = gx * SG; cx < gx * SG + SG; cx++) {
      const inf = this.info.get(this.key(cx, cy));
      if (inf && inf.proxy) { arrs.push(inf.proxy); n += inf.proxy.length; }
    }
    if (!n) return;
    const pos = new Float32Array(n); let o = 0;
    for (const a of arrs) { pos.set(a, o); o += a.length; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.computeBoundingSphere();
    geo.attributes.position.onUploadCallback = function () { this.array = null; };
    const mesh = new THREE.Mesh(geo, this.proxyMat);
    mesh.castShadow = true; mesh.receiveShadow = false;
    mesh.matrixAutoUpdate = false;
    mesh.userData.noAO = true; mesh.userData.shadowProxy = true; mesh.userData.bytes = n * 4;
    // colour passes: skip the draw entirely (drawStart beyond the end -> renderBufferDirect returns before drawing);
    // shadow pass: full range
    mesh.onBeforeRender = () => { geo.drawRange.start = 1e9; geo.drawRange.count = 0; };
    mesh.onBeforeShadow = () => { geo.drawRange.start = 0; geo.drawRange.count = Infinity; };
    this.group.add(mesh); this.shadowGroups.set(gk, mesh);
  }

  // detail <-> block LOD by camera distance (hysteresis); LOD meshes are built lazily within the frame budget
  updateLod(deadline) {
    const gfx = this.game.gfx;
    const cam = gfx.camera.position;
    const h = (typeof window !== 'undefined' && window.innerHeight) || 900;
    const base = (LOD_DIST[gfx.quality] || LOD_DIST.high) * this.lodBias * Math.min(1.6, Math.max(0.75, h / 900));
    for (const [k, det] of this.chunks) {
      const inf = this.info.get(k); if (!inf) continue;
      let want = false;
      if (this.lodEnabled && inf.lodParts.length) {
        const d = cam.distanceTo(det.userData.center) - det.userData.radius * 0.5;
        want = inf.lod ? d > base * LOD_HYST : d > base;
      }
      if (want === inf.lod) continue;
      if (want && !this.lods.has(k) && performance.now() > deadline) continue; // build next frame
      this.setLod(k, want);
    }
  }

  lodState() {
    let lod = 0, detail = 0, lodTris = 0, detailTris = 0;
    for (const [k, det] of this.chunks) {
      const inf = this.info.get(k);
      if (inf && inf.lod) { lod++; lodTris += this.lods.get(k).geometry.attributes.position.count / 3; } else { detail++; detailTris += det.geometry.attributes.position.count / 3; }
    }
    let proxyTris = 0; for (const m of this.shadowGroups.values()) proxyTris += m.geometry.attributes.position.count / 3;
    return { lod, detail, lodTris, detailTris, proxyTris, shadowGroups: this.shadowGroups.size };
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
    const t0 = performance.now();
    // first build (load): big slices so the city appears at once; full rebuilds: a bigger slice; play: a small slice
    const budget = !this._booted ? 250 : this._boost ? Math.max(this.budgetMs, 24) : this.budgetMs;
    const deadline = t0 + budget;
    if (this.dirty.size) {
      let keys = [...this.dirty];
      if (keys.length > 1) {
        // nearest to the camera target first
        const { tx, tz } = this.game.gfx.rig;
        const d = (k) => { const cx = (k % 1000 + 0.5) * CHUNK - tx, cy = (Math.floor(k / 1000) + 0.5) * CHUNK - tz; return cx * cx + cy * cy; };
        keys.sort((a, b) => d(a) - d(b));
      }
      let first = true;
      for (const k of keys) {
        const now = performance.now();
        if (now > deadline) break;
        // don't start a big merge late in the frame (cost predicted from the chunk's last vertex count)
        const prev = this.chunks.get(k);
        if (!first && prev && now + prev.geometry.attributes.position.count * this._msPerVert > deadline) break;
        first = false;
        const v0 = performance.now();
        if (this.rebuildChunk(k, deadline) !== false) {
          this.dirty.delete(k);
          const m = this.chunks.get(k), nv = m ? m.geometry.attributes.position.count : 0;
          if (nv > 20000) this._msPerVert = this._msPerVert * 0.7 + 0.3 * Math.min(1e-4, (performance.now() - v0) / nv);
        }
      }
    }
    if (!this.dirty.size) { this._boost = 0; this._booted = true; }
    for (const gk of this.shadowDirty) this.rebuildShadowGroup(gk);
    this.shadowDirty.clear();
    this.updateLod(deadline);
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
