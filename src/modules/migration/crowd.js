// Tiny citizens: one InstancedMesh of low-poly people (~90 tris each), animated in the vertex shader
// (walk cycle, idle, dance). Agents live near the camera target and walk along road sidewalks,
// stroll around parks/plazas/beaches/culture shops, arrive from ships, dance at parties and parades.
import * as THREE from 'three';
import { N, T, LAND_H, idx, inBounds } from '../../core/constants.js';
import { BUILDINGS } from '../../core/catalog.js';

export const CAP = 720;
const SHOW_DIST = 74;      // camera rig distance above which the crowd is hidden
const NEAR_R = 24;         // spawn radius (tiles) around the camera target

// modes
const M_OFF = 0, M_ROAD = 1, M_WANDER = 2, M_ARRIVE = 3, M_PUPPET = 4, M_PARTY = 5;

const HAIR = [0x1a1410, 0x2b1d14, 0x3b2a1e, 0x5a3c22, 0x8a6a3e, 0xc9a66b, 0x0d0d0d, 0x6e6e6e];
const PANTS = [0x2b3a55, 0x1f2430, 0x3d3d3d, 0x5a4a3a, 0x8a7d6a, 0x24324a, 0xe9e2d0];

// hats per culture: [type, color]; type 1 = wide brim (cowboy / sun hat), 2 = beanie / ushanka, 3 = head cloth
const HATS = {
  american: [[1, 0x7a5230], [1, 0x5c3d22]], russian: [[2, 0x6b5a48], [2, 0x3a3a3a]], jamaican: [[2, 0x1f9d55], [2, 0xfed100]],
  emirati: [[3, 0xffffff], [3, 0xf4efe6]], german: [[1, 0x3b5b2e]], thai: [[1, 0xe8d39a]], danish: [[2, 0x7d8597]],
  brazilian: [[1, 0xf2e6c8]], founders: [[1, 0xe8b931]], indian: [[3, 0xff9933], [3, 0xe63946]],
};
const HAT_CHANCE = { american: 0.35, russian: 0.45, jamaican: 0.35, emirati: 0.7, german: 0.25, thai: 0.2, danish: 0.15, brazilian: 0.15, founders: 0.12, indian: 0.2 };

// ---------- geometry ----------
function buildPersonGeometry() {
  const pos = [], nor = [], pm = [];
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  const pushTri = (a, b, c, part, mat) => {
    const ab = new THREE.Vector3().subVectors(b, a), ac = new THREE.Vector3().subVectors(c, a);
    n.crossVectors(ab, ac).normalize();
    for (const p of [a, b, c]) { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); pm.push(part, mat); }
  };
  // box with optional faces: sides always; top/bottom flags
  const box = (cx, y0, cz, sx, sy, sz, part, mat, top = true, bottom = false, matBottom = null) => {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, z0 = cz - sz / 2, z1 = cz + sz / 2, y1 = y0 + sy;
    const P = (x, y, z) => new THREE.Vector3(x, y, z);
    const quad = (a, b, c, d, m = mat) => { pushTri(a, b, c, part, m); pushTri(a, c, d, part, m); };
    // front (+z)
    quad(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1));
    // back (-z)
    quad(P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0));
    // right (+x)
    quad(P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1));
    // left (-x)
    quad(P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0));
    if (top) quad(P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0));
    if (bottom) quad(P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1), matBottom ?? mat);
  };
  // materials: 0 cloth, 1 skin, 2 pants, 3 hair, 4 hat, 5 shoes
  // parts: 0 static, 1 left leg, 2 right leg, 3 left arm, 4 right arm, 5 hat crown, 6 hat brim
  box(-0.014, 0.0, 0, 0.022, 0.052, 0.026, 1, 2, false);
  box(0.014, 0.0, 0, 0.022, 0.052, 0.026, 2, 2, false);
  box(0, 0.05, 0, 0.058, 0.05, 0.032, 0, 0, true, false);           // torso
  // arms: sleeve (cloth) on top portion, hands via a skin-coloured lower box face set
  box(-0.038, 0.072, 0, 0.016, 0.028, 0.018, 3, 0, false);
  box(-0.038, 0.054, 0, 0.0145, 0.018, 0.0165, 3, 1, false, true);
  box(0.038, 0.072, 0, 0.016, 0.028, 0.018, 4, 0, false);
  box(0.038, 0.054, 0, 0.0145, 0.018, 0.0165, 4, 1, false, true);
  // head: icosahedron; triangles on top/back = hair
  const ico = new THREE.IcosahedronGeometry(0.023, 0).toNonIndexed();
  const ip = ico.attributes.position.array; const hc = 0.124;
  for (let t = 0; t < ip.length; t += 9) {
    const a = new THREE.Vector3(ip[t], ip[t + 1] + hc, ip[t + 2]);
    const b = new THREE.Vector3(ip[t + 3], ip[t + 4] + hc, ip[t + 5]);
    const c = new THREE.Vector3(ip[t + 6], ip[t + 7] + hc, ip[t + 8]);
    const cy = (a.y + b.y + c.y) / 3 - hc, cz = (a.z + b.z + c.z) / 3;
    const hair = cy > 0.009 || (cz < -0.008 && cy > -0.006);
    pushTri(a, b, c, 0, hair ? 3 : 1);
  }
  ico.dispose();
  // hat crown (6-gon prism, top) + brim (8-gon disc)
  const crownR = 0.0225, crownY0 = 0.134, crownY1 = 0.152;
  for (let k = 0; k < 6; k++) {
    const a0 = k / 6 * Math.PI * 2, a1 = (k + 1) / 6 * Math.PI * 2;
    const p0 = new THREE.Vector3(Math.cos(a0) * crownR, crownY0, Math.sin(a0) * crownR), p1 = new THREE.Vector3(Math.cos(a1) * crownR, crownY0, Math.sin(a1) * crownR);
    const q0 = new THREE.Vector3(p0.x * 0.85, crownY1, p0.z * 0.85), q1 = new THREE.Vector3(p1.x * 0.85, crownY1, p1.z * 0.85);
    pushTri(p0, q1, p1, 5, 4); pushTri(p0, q0, q1, 5, 4);
    pushTri(new THREE.Vector3(0, crownY1 + 0.002, 0), q1, q0, 5, 4);
  }
  const brimR = 0.04, brimY = 0.135;
  for (let k = 0; k < 8; k++) {
    const a0 = k / 8 * Math.PI * 2, a1 = (k + 1) / 8 * Math.PI * 2;
    pushTri(new THREE.Vector3(0, brimY, 0), new THREE.Vector3(Math.cos(a1) * brimR, brimY, Math.sin(a1) * brimR), new THREE.Vector3(Math.cos(a0) * brimR, brimY, Math.sin(a0) * brimR), 6, 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aPM', new THREE.Float32BufferAttribute(pm, 2));
  g.computeBoundingSphere();
  return g;
}

function makeMaterial(uTime) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 aPM; attribute vec3 iSkin; attribute vec3 iCloth; attribute vec3 iPants; attribute vec3 iHair; attribute vec4 iHat; attribute vec2 iAnim;
        uniform float uTime; varying vec3 vPCol;
        mat2 rot2(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = vec3(position);
        float part = aPM.x; float mode = iAnim.y;
        float ph = uTime * (mode > 1.5 ? 11.0 : 8.5) + iAnim.x;
        float sw = sin(ph) * min(mode, 1.0);
        if (mode > 1.5) sw = sin(ph) * 0.6;
        // legs swing around hip
        if (part > 0.5 && part < 2.5) {
          float a = (part < 1.5 ? 1.0 : -1.0) * sw * 0.55;
          vec2 yz = vec2(transformed.y - 0.05, transformed.z); yz = rot2(a) * yz; transformed.y = yz.x + 0.05; transformed.z = yz.y;
        }
        // arms swing (or wave up when dancing)
        if (part > 2.5 && part < 4.5) {
          float side = part < 3.5 ? 1.0 : -1.0;
          float a = -side * sw * 0.7;
          if (mode > 1.5) a = 2.6 + side * sin(ph * 0.5) * 0.4;
          vec2 yz = vec2(transformed.y - 0.098, transformed.z); yz = rot2(a) * yz; transformed.y = yz.x + 0.098; transformed.z = yz.y;
        }
        // hats
        if (part > 4.5) {
          float ht = iHat.w;
          if (ht < 0.5) transformed = vec3(0.0, 0.13, 0.0);
          else if (part > 5.5) { // brim
            float s = ht < 1.5 ? 1.0 : 0.0; transformed.xz *= s;
          } else if (ht > 1.5 && ht < 2.5) { // beanie/ushanka: rounder, lower
            transformed.xz *= 1.18; transformed.y += 0.002;
          } else if (ht > 2.5) { // head cloth: wide & covers back of head
            transformed.xz *= 1.12; transformed.y -= 0.004; if (transformed.z < 0.0) transformed.y -= 0.018;
          }
        }
        // body bob (walking) / hop (dancing)
        float bob = mode > 1.5 ? abs(sin(ph * 0.5)) * 0.035 : abs(sin(ph)) * 0.006 * min(mode, 1.0);
        transformed.y += bob;
        float m = aPM.y;
        vPCol = m < 0.5 ? iCloth : m < 1.5 ? iSkin : m < 2.5 ? iPants : m < 3.5 ? iHair : m < 4.5 ? iHat.rgb : vec3(0.1);
      `);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vPCol;`)
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( diffuse * vPCol, opacity );');
  };
  mat.customProgramCacheKey = () => 'aug-crowd-v1';
  return mat;
}

const _col = new THREE.Color();
function setRGB(arr, i, hex) { _col.setHex(hex); arr[i * 3] = _col.r; arr[i * 3 + 1] = _col.g; arr[i * 3 + 2] = _col.b; }

export class Crowd {
  constructor(game, mig) {
    this.game = game; this.mig = mig;
    const gfx = game.gfx;
    this.uTime = { value: 0 };
    const geo = this.geo = buildPersonGeometry();
    this.trisPerPerson = geo.attributes.position.count / 3;
    const mk = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.aSkin = mk(3); this.aCloth = mk(3); this.aPants = mk(3); this.aHair = mk(3); this.aHat = mk(4); this.aAnim = mk(2);
    geo.setAttribute('iSkin', this.aSkin); geo.setAttribute('iCloth', this.aCloth); geo.setAttribute('iPants', this.aPants);
    geo.setAttribute('iHair', this.aHair); geo.setAttribute('iHat', this.aHat); geo.setAttribute('iAnim', this.aAnim);
    this.mesh = new THREE.InstancedMesh(geo, makeMaterial(this.uTime), CAP);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.castShadow = false;
    this.mesh.count = 0; this.mesh.name = 'migration-crowd';
    gfx.scene.add(this.mesh);
    this.mat4 = this.mesh.instanceMatrix.array;
    for (let i = 0; i < CAP; i++) this._zeroMatrix(i);

    // agent state (typed arrays, no per-frame allocation)
    this.mode = new Uint8Array(CAP); this.cult = new Int16Array(CAP);
    this.px = new Float32Array(CAP); this.pz = new Float32Array(CAP); this.py = new Float32Array(CAP); this.yaw = new Float32Array(CAP);
    this.gx = new Float32Array(CAP); this.gz = new Float32Array(CAP);         // current walk goal
    this.tx = new Int16Array(CAP); this.ty = new Int16Array(CAP);             // current road tile (goal tile)
    this.dx = new Int8Array(CAP); this.dy = new Int8Array(CAP);               // last move direction
    this.lat = new Float32Array(CAP); this.spd = new Float32Array(CAP); this.life = new Float32Array(CAP);
    this.wait = new Float32Array(CAP); this.scl = new Float32Array(CAP); this.delay = new Float32Array(CAP);
    this.ax = new Float32Array(CAP); this.az = new Float32Array(CAP); this.ar = new Float32Array(CAP); // wander/party anchor
    this.aw = new Float32Array(CAP); this.ah = new Float32Array(CAP);         // wander rect size (0 => circle)
    this.used = 0; this.active = 0;
    this.roadTiles = new Int32Array(0); this.roadCount = 0;
    this.hangouts = []; // {x,z,w,h,ring,y}
    this.cultures = []; // [{id, skin, outfit, weight}]
    this.cultureIdx = {};
    this.visible = false; this.fade = 0;
    this.colorsDirty = false;
    this.rebuildRoads(); this.rebuildHangouts();
    game.on('roadsChanged', () => { this.roadsDirty = true; });
    game.on('built', () => { this.hangDirty = true; });
    game.on('demolished', () => { this.hangDirty = true; this.roadsDirty = true; });
    this.dirtyTimer = 0;
  }

  _zeroMatrix(i) { const a = this.mat4, o = i * 16; for (let k = 0; k < 16; k++) a[o + k] = 0; }

  setCultures(list) { this.cultures = list; this.cultureIdx = {}; list.forEach((c, i) => { this.cultureIdx[c.id] = i; }); this.totalW = list.reduce((s, c) => s + c.weight, 0); }

  rebuildRoads() {
    const w = this.game.world; let n = 0;
    const arr = new Int32Array(N * N);
    for (let i = 0; i < N * N; i++) if (w.road[i]) arr[n++] = i;
    this.roadTiles = arr; this.roadCount = n; this.roadsDirty = false;
  }
  rebuildHangouts() {
    const g = this.game, w = g.world; const out = [];
    for (const b of Object.values(g.state.buildings)) {
      const d = BUILDINGS[b.type]; if (!d || d.grown) continue;
      if (b.type === 'park' || b.type === 'plaza') out.push({ x: b.x + 0.1, z: b.y + 0.1, w: b.w - 0.2, h: b.h - 0.2, ring: b.type === 'plaza' ? 0.62 : 0, cx: b.x + b.w / 2, cz: b.y + b.h / 2, y: LAND_H + 0.012, cult: -1 });
      else if (d.culture || d.cat === 'culture' || d.cat === 'fun' || b.type === 'cafe') out.push({ x: b.x - 0.16, z: b.y - 0.16, w: b.w + 0.32, h: b.h + 0.32, perim: true, cx: b.x + b.w / 2, cz: b.y + b.h / 2, y: LAND_H + 0.012, cult: d.culture ? (this.cultureIdx[d.culture] ?? -1) : -1 });
    }
    // beaches: sand tiles owned & near roads
    let beach = 0;
    for (let i = 0; i < N * N && beach < 400; i += 1) {
      if (w.terrain[i] === T.SAND && w.owned[i] === 1 && !w.bld[i] && !w.road[i] && w.roadDist[i] <= 5) {
        const x = i % N, y = (i / N) | 0; out.push({ x: x + 0.1, z: y + 0.1, w: 0.8, h: 0.8, ring: 0, cx: x + 0.5, cz: y + 0.5, y: LAND_H + 0.005, beach: true, cult: -1 }); beach++;
      }
    }
    this.hangouts = out; this.hangDirty = false;
  }

  // ---------- spawning ----------
  pickCulture(tileX, tileY) {
    const dc = this.mig.districtCultureAt(tileX, tileY);
    if (dc && this.cultureIdx[dc] != null && this.cultures[this.cultureIdx[dc]].weight > 0 && Math.random() < 0.62) return this.cultureIdx[dc];
    let r = Math.random() * (this.totalW || 1);
    for (let i = 0; i < this.cultures.length; i++) { r -= this.cultures[i].weight; if (r <= 0) return i; }
    return 0;
  }

  dress(i, ci, festive = null) {
    const c = this.cultures[ci] || this.cultures[0]; if (!c) return;
    this.cult[i] = ci;
    const h = (Math.random() * 1e9) | 0;
    setRGB(this.aSkin.array, i, c.skin[h % c.skin.length]);
    const outfit = festive || c.outfit;
    setRGB(this.aCloth.array, i, outfit[(h >>> 3) % outfit.length]);
    setRGB(this.aPants.array, i, PANTS[(h >>> 7) % PANTS.length]);
    const hair = c.id === 'danish' || c.id === 'german' || c.id === 'russian' ? [0x8a6a3e, 0xc9a66b, 0xd9b77a, 0x5a3c22, 0x3b2a1e][(h >>> 11) % 5] : HAIR[(h >>> 11) % 6];
    setRGB(this.aHair.array, i, Math.random() < 0.08 ? 0x9a9a9a : hair);
    const hats = HATS[c.id]; const ha = this.aHat.array;
    if (hats && Math.random() < (HAT_CHANCE[c.id] || 0)) { const [ty, col] = hats[(h >>> 15) % hats.length]; _col.setHex(col); ha[i * 4] = _col.r; ha[i * 4 + 1] = _col.g; ha[i * 4 + 2] = _col.b; ha[i * 4 + 3] = ty; }
    else ha[i * 4 + 3] = 0;
    this.aAnim.array[i * 2] = Math.random() * 6.28;
    this.scl[i] = Math.random() < 0.14 ? 0.68 + Math.random() * 0.08 : 0.92 + Math.random() * 0.16; // some kids
    this.colorsDirty = true;
  }

  freeSlot() {
    for (let i = 0; i < this.used; i++) if (this.mode[i] === M_OFF) return i;
    if (this.used < CAP) return this.used++;
    return -1;
  }

  spawnRoadAgent(i, near) {
    if (!this.roadCount) return false;
    const w = this.game.world; const rig = this.game.gfx.rig;
    let ti = -1;
    for (let k = 0; k < 24; k++) {
      const c = this.roadTiles[(Math.random() * this.roadCount) | 0];
      const x = c % N, y = (c / N) | 0;
      if (!near || Math.abs(x + 0.5 - rig.tx) < NEAR_R && Math.abs(y + 0.5 - rig.tz) < NEAR_R) { ti = c; break; }
    }
    if (ti < 0) return false;
    const x = ti % N, y = (ti / N) | 0;
    if (w.terrain[ti] === T.WATER && Math.random() < 0.7) return false; // fewer people on bridges
    this.dress(i, this.pickCulture(x, y));
    this.mode[i] = M_ROAD;
    this.lat[i] = (Math.random() < 0.5 ? -1 : 1) * (0.405 + Math.random() * 0.05);
    const dirs = this._dirs(x, y);
    const d = dirs.length ? dirs[(Math.random() * dirs.length) | 0] : 0;
    this.dx[i] = DX[d]; this.dy[i] = DY[d];
    // start somewhere along the tile's sidewalk
    const f = Math.random() - 0.5;
    this.px[i] = x + 0.5 + this.dx[i] * f - this.dy[i] * this.lat[i];
    this.pz[i] = y + 0.5 + this.dy[i] * f + this.dx[i] * this.lat[i];
    this.py[i] = LAND_H + 0.027;
    this.tx[i] = x; this.ty[i] = y;
    this._nextRoadGoal(i);
    this.spd[i] = 0.22 + Math.random() * 0.12;
    this.life[i] = 25 + Math.random() * 50; this.wait[i] = 0; this.delay[i] = 0;
    this.aAnim.array[i * 2 + 1] = 1;
    return true;
  }

  spawnWanderAgent(i, near) {
    const hs = this.hangouts; if (!hs.length) return false;
    const rig = this.game.gfx.rig;
    let h = null;
    for (let k = 0; k < 16; k++) {
      const c = hs[(Math.random() * hs.length) | 0];
      if (!near || Math.abs(c.cx - rig.tx) < NEAR_R && Math.abs(c.cz - rig.tz) < NEAR_R) { h = c; break; }
    }
    if (!h) return false;
    let ci = h.cult >= 0 && Math.random() < 0.7 ? h.cult : this.pickCulture(h.cx | 0, h.cz | 0);
    this.dress(i, ci);
    this.mode[i] = M_WANDER;
    this.ax[i] = h.x; this.az[i] = h.z; this.aw[i] = h.w; this.ah[i] = h.h; this.ar[i] = h.ring || 0;
    this.py[i] = h.y;
    this._wanderPoint(i, h.perim); this.px[i] = this.gx[i]; this.pz[i] = this.gz[i];
    this._wanderPoint(i, h.perim);
    this.wait[i] = Math.random() * 3; this.delay[i] = 0;
    this.spd[i] = 0.12 + Math.random() * 0.08;
    this.life[i] = 20 + Math.random() * 40;
    this.dx[i] = h.perim ? 1 : 0; // remember perimeter style
    return true;
  }

  _wanderPoint(i, perim) {
    const x = this.ax[i], z = this.az[i], w = this.aw[i], h = this.ah[i];
    if (perim) { // a point on the rectangle perimeter
      const L = 2 * (w + h); let t = Math.random() * L;
      if (t < w) { this.gx[i] = x + t; this.gz[i] = z; } else if ((t -= w) < h) { this.gx[i] = x + w; this.gz[i] = z + t; }
      else if ((t -= h) < w) { this.gx[i] = x + w - t; this.gz[i] = z + h; } else { t -= w; this.gx[i] = x; this.gz[i] = z + h - t; }
      return;
    }
    let gx = x + Math.random() * w, gz = z + Math.random() * h;
    const r = this.ar[i];
    if (r > 0) { // avoid the fountain
      const cx = x + w / 2, cz = z + h / 2; const ddx = gx - cx, ddz = gz - cz; const d = Math.hypot(ddx, ddz) || 1;
      if (d < r) { gx = cx + ddx / d * r; gz = cz + ddz / d * r; }
    }
    this.gx[i] = gx; this.gz[i] = gz;
  }

  _dirs(x, y) {
    const w = this.game.world; const out = _dirsBuf; out.length = 0;
    for (let d = 0; d < 4; d++) { const nx = x + DX[d], ny = y + DY[d]; if (inBounds(nx, ny) && w.road[idx(nx, ny)]) out.push(d); }
    return out;
  }

  _nextRoadGoal(i) {
    const x = this.tx[i], y = this.ty[i];
    const dirs = this._dirs(x, y);
    let pick = -1;
    if (dirs.length) {
      const ci = this.cult[i]; const myId = this.cultures[ci]?.id;
      let tot = 0; const wts = _wBuf;
      for (let k = 0; k < dirs.length; k++) {
        const d = dirs[k];
        let wt = (DX[d] === -this.dx[i] && DY[d] === -this.dy[i]) ? (dirs.length === 1 ? 1 : 0.06) : (DX[d] === this.dx[i] && DY[d] === this.dy[i] ? 2.2 : 1);
        if (myId) { const dc = this.mig.districtCultureAt(x + DX[d], y + DY[d]); if (dc === myId) wt *= 3; else if (dc && dc !== myId) wt *= 0.8; }
        wts[k] = wt; tot += wt;
      }
      let r = Math.random() * tot;
      for (let k = 0; k < dirs.length; k++) { r -= wts[k]; if (r <= 0) { pick = dirs[k]; break; } }
      if (pick < 0) pick = dirs[dirs.length - 1];
    }
    if (pick < 0) { // isolated road tile: turn around on the spot
      this.lat[i] = -this.lat[i]; this.gx[i] = x + 0.5 - this.dy[i] * this.lat[i]; this.gz[i] = y + 0.5 + this.dx[i] * this.lat[i]; return;
    }
    if (Math.random() < 0.05) this.lat[i] = -this.lat[i]; // cross the street
    this.dx[i] = DX[pick]; this.dy[i] = DY[pick];
    this.tx[i] = x + DX[pick]; this.ty[i] = y + DY[pick];
    // goal: far edge of next tile's sidewalk, so movement is continuous
    this.gx[i] = this.tx[i] + 0.5 + DX[pick] * 0.45 - DY[pick] * this.lat[i];
    this.gz[i] = this.ty[i] + 0.5 + DY[pick] * 0.45 + DX[pick] * this.lat[i];
  }

  // ---------- public helpers for arrivals / parties / parades ----------
  // spawn n people of a culture walking from (sx,sz) towards the nearest road around (rx,rz)
  spawnArrivals(cultureId, n, sx, sz, rx, rz, opts = {}) {
    const ci = this.cultureIdx[cultureId] ?? 0;
    const road = this.nearestRoad(rx, rz, 12);
    let made = 0;
    for (let k = 0; k < n; k++) {
      const i = this.freeSlot(); if (i < 0) break;
      this.dress(i, ci);
      this.mode[i] = M_ARRIVE;
      const ang = Math.random() * 6.28, rr = Math.random() * (opts.spread || 0.35);
      this.px[i] = sx + Math.cos(ang) * rr; this.pz[i] = sz + Math.sin(ang) * rr; this.py[i] = opts.y ?? LAND_H + 0.02;
      if (road) { this.tx[i] = road[0]; this.ty[i] = road[1]; this.gx[i] = road[0] + 0.5 + (Math.random() - 0.5) * 0.6; this.gz[i] = road[1] + 0.5 + (Math.random() - 0.5) * 0.6; }
      else { this.tx[i] = -1; this.gx[i] = rx + (Math.random() - 0.5) * 3; this.gz[i] = rz + (Math.random() - 0.5) * 3; }
      this.delay[i] = (opts.delay || 0) + k * (opts.stagger ?? 0.18);
      this.spd[i] = 0.3 + Math.random() * 0.12; this.life[i] = 90 + Math.random() * 60; this.wait[i] = 0;
      this.dx[i] = 0; this.dy[i] = 0;
      made++;
    }
    return made;
  }

  // a dancing crowd around a point for `dur` seconds
  spawnParty(cultureId, n, cx, cz, radius, dur, festive) {
    const ci = this.cultureIdx[cultureId] ?? 0; let made = 0;
    for (let k = 0; k < n; k++) {
      const i = this.freeSlot(); if (i < 0) break;
      this.dress(i, ci, festive);
      this.mode[i] = M_PARTY;
      this.ax[i] = cx; this.az[i] = cz; this.ar[i] = radius;
      const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * radius;
      this.px[i] = cx + Math.cos(a) * r; this.pz[i] = cz + Math.sin(a) * r;
      const tt = this.game.terrain.terrainHeight(this.px[i], this.pz[i]);
      this.py[i] = (tt > 0.1 ? tt : LAND_H) + 0.02;
      this.gx[i] = this.px[i]; this.gz[i] = this.pz[i];
      this.life[i] = dur * (0.8 + Math.random() * 0.4); this.wait[i] = Math.random() * 0.6; this.delay[i] = Math.random() * 0.8;
      this.spd[i] = 0.25; this.yaw[i] = Math.random() * 6.28;
      made++;
    }
    return made;
  }

  // reserve puppets controlled by someone else (parades). returns array of indices
  reservePuppets(cultureId, n, festive) {
    const ci = this.cultureIdx[cultureId] ?? 0; const out = [];
    for (let k = 0; k < n; k++) {
      const i = this.freeSlot(); if (i < 0) break;
      this.dress(i, ci, festive); this.mode[i] = M_PUPPET; this.delay[i] = 0; out.push(i);
    }
    return out;
  }
  setPuppet(i, x, y, z, yaw, anim) { this.px[i] = x; this.py[i] = y; this.pz[i] = z; this.yaw[i] = yaw; this.aAnim.array[i * 2 + 1] = anim; }
  releasePuppets(list) { for (const i of list) { if (this.mode[i] === M_PUPPET) { this.mode[i] = M_OFF; this._zeroMatrix(i); } } }

  nearestRoad(x, z, maxR) {
    const w = this.game.world; const cx = Math.floor(x), cz = Math.floor(z);
    for (let r = 0; r <= maxR; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const nx = cx + dx, ny = cz + dy; if (inBounds(nx, ny) && w.road[idx(nx, ny)] && w.terrain[idx(nx, ny)] !== T.WATER) return [nx, ny];
    }
    return null;
  }

  desiredCount() {
    const pop = this.game.state.stats.pop || 0;
    if (!this.roadCount && !this.hangouts.length) return 0;
    let n = Math.round(30 + pop * 0.16);
    if (this.game.gfx.night > 0.6) n = Math.round(n * 0.55);
    return Math.min(CAP - 40, n);
  }

  // ---------- frame ----------
  update(dt, t) {
    const g = this.game, rig = g.gfx.rig;
    this.uTime.value = t;
    this.dirtyTimer += dt;
    if (this.dirtyTimer > 0.5) {
      this.dirtyTimer = 0;
      if (this.roadsDirty) this.rebuildRoads();
      if (this.hangDirty) this.rebuildHangouts();
    }
    const show = rig.dist < SHOW_DIST && !!this.cultures.length;
    const targetFade = show ? 1 : 0;
    this.fade += (targetFade - this.fade) * Math.min(1, dt * 4);
    if (this.fade < 0.02 && !show) { if (this.mesh.visible) this.mesh.visible = false; this.lastHidden = true; return; }
    this.mesh.visible = true;
    // shrink people a bit as the camera zooms out, gentle fade-out near the limit
    const lod = Math.min(1, Math.max(0, (SHOW_DIST - rig.dist) / 14)) * this.fade;
    const zoomUp = 1 + Math.max(0, rig.dist - 22) * 0.012; // slightly exaggerated size when zoomed out
    const paused = g.paused;
    const step = paused ? 0 : dt * Math.min(2, g.speed || 1);

    // population management: count, cull far, respawn near
    const want = this.desiredCount();
    let active = 0;
    const R2 = (NEAR_R * 1.5) * (NEAR_R * 1.5);
    let respawnBudget = this.lastHidden ? 120 : 14; this.lastHidden = false;
    for (let i = 0; i < this.used; i++) {
      const m = this.mode[i]; if (m === M_OFF) continue;
      if (m === M_ROAD || m === M_WANDER) {
        const ddx = this.px[i] - rig.tx, ddz = this.pz[i] - rig.tz;
        if (this.life[i] <= 0 || ddx * ddx + ddz * ddz > R2 || active >= want) {
          this.mode[i] = M_OFF; this._zeroMatrix(i); continue;
        }
      } else if ((m === M_ARRIVE || m === M_PARTY) && this.life[i] <= 0) { this.mode[i] = M_OFF; this._zeroMatrix(i); continue; }
      active++;
    }
    while (active < want && respawnBudget-- > 0) {
      const i = this.freeSlot(); if (i < 0) break;
      const ok = (this.hangouts.length && Math.random() < 0.3) ? this.spawnWanderAgent(i, true) || this.spawnRoadAgent(i, true) : this.spawnRoadAgent(i, true) || this.spawnWanderAgent(i, true);
      if (ok) active++; else { this.mode[i] = M_OFF; this._zeroMatrix(i); }
    }
    this.active = active;

    const A = this.mat4; const anim = this.aAnim.array;
    let maxUsed = 0;
    for (let i = 0; i < this.used; i++) {
      const m = this.mode[i]; if (m === M_OFF) continue;
      maxUsed = i + 1;
      if (m !== M_PUPPET) this.life[i] -= step;
      let moving = 0;
      if (this.delay[i] > 0) { this.delay[i] -= step; this._zeroMatrix(i); continue; }
      if (m === M_ROAD || m === M_ARRIVE || m === M_WANDER) {
        if (this.wait[i] > 0) { this.wait[i] -= step; }
        else {
          const ddx = this.gx[i] - this.px[i], ddz = this.gz[i] - this.pz[i];
          const d = Math.sqrt(ddx * ddx + ddz * ddz);
          const s = this.spd[i] * step;
          if (d <= s || d < 1e-4) {
            this.px[i] = this.gx[i]; this.pz[i] = this.gz[i];
            if (m === M_ROAD) this._nextRoadGoal(i);
            else if (m === M_WANDER) { this._wanderPoint(i, this.dx[i] === 1); this.wait[i] = Math.random() < 0.5 ? 0.5 + Math.random() * 3 : 0; }
            else { // arrived at the road
              if (this.tx[i] >= 0) { this.mode[i] = M_ROAD; this.lat[i] = (Math.random() < 0.5 ? -1 : 1) * 0.42; this.dx[i] = 0; this.dy[i] = 0; this.py[i] = LAND_H + 0.027; this._nextRoadGoal(i); this.spd[i] = 0.22 + Math.random() * 0.12; }
              else { this.life[i] = Math.min(this.life[i], 4); this.wait[i] = 99; }
            }
          } else {
            this.px[i] += ddx / d * s; this.pz[i] += ddz / d * s;
            const ty = Math.atan2(ddx, ddz);
            let dy = ty - this.yaw[i]; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
            this.yaw[i] += dy * Math.min(1, step * 10);
            moving = step > 0 ? 1 : 0;
            if (m === M_ARRIVE) { const th = g.terrain.terrainHeight(this.px[i], this.pz[i]); this.py[i] = Math.max(this.py[i] - step * 0.2, (th > 0.1 ? th : LAND_H) + 0.02); }
          }
        }
        anim[i * 2 + 1] = moving;
      } else if (m === M_PARTY) {
        // hop around in place, turn towards neighbours, occasionally shuffle
        this.wait[i] -= step;
        if (this.wait[i] <= 0) {
          this.wait[i] = 0.8 + Math.random() * 1.6;
          const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * this.ar[i];
          this.gx[i] = this.ax[i] + Math.cos(a) * r; this.gz[i] = this.az[i] + Math.sin(a) * r;
        }
        const ddx = this.gx[i] - this.px[i], ddz = this.gz[i] - this.pz[i]; const d = Math.hypot(ddx, ddz);
        if (d > 0.02) { const s = Math.min(d, 0.3 * step); this.px[i] += ddx / d * s; this.pz[i] += ddz / d * s; this.yaw[i] = Math.atan2(ddx, ddz); }
        anim[i * 2 + 1] = paused ? 0 : 2;
      }
      // compose matrix (yaw rotation + uniform scale)
      const sc = this.scl[i] * lod * zoomUp * (m === M_ARRIVE || m === M_PARTY ? Math.min(1, (this.life[i] + 0.01) / 1.2) : 1) * (m === M_ROAD || m === M_WANDER ? Math.min(1, this.life[i] / 1.5) : 1);
      const c = Math.cos(this.yaw[i]) * sc, sn = Math.sin(this.yaw[i]) * sc; const o = i * 16;
      A[o] = c; A[o + 1] = 0; A[o + 2] = -sn; A[o + 3] = 0;
      A[o + 4] = 0; A[o + 5] = sc; A[o + 6] = 0; A[o + 7] = 0;
      A[o + 8] = sn; A[o + 9] = 0; A[o + 10] = c; A[o + 11] = 0;
      A[o + 12] = this.px[i]; A[o + 13] = this.py[i]; A[o + 14] = this.pz[i]; A[o + 15] = 1;
    }
    while (this.used > 0 && this.mode[this.used - 1] === M_OFF) this.used--;
    this.mesh.count = maxUsed;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.aAnim.needsUpdate = true;
    if (this.colorsDirty) {
      this.colorsDirty = false;
      this.aSkin.needsUpdate = true; this.aCloth.needsUpdate = true; this.aPants.needsUpdate = true; this.aHair.needsUpdate = true; this.aHat.needsUpdate = true;
    }
  }

  countByCulture() {
    const out = {}; for (let i = 0; i < this.used; i++) if (this.mode[i] !== M_OFF) { const id = this.cultures[this.cult[i]]?.id; out[id] = (out[id] || 0) + 1; }
    return out;
  }
}

const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
const _dirsBuf = []; const _wBuf = new Float32Array(4);
