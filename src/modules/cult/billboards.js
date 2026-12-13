// Cult of August — August's face EVERYWHERE: rooftop billboards on taller zone buildings, giant vertical
// portrait banners on facades near the capital, and (early game, before anything tall exists) free-standing
// "stands" on poles next to the Residence. InstancedMeshes (poster + frame, banner + rod, poles), a per-instance
// atlas-cell attribute, always-on glow at night. Rebuilt (debounced) on city changes.
// Billboards sit on the real roof: roofOf(geometry) finds the highest WIDE up-facing surface (ignores spires,
// antennas, chimneys) and is cached per geometry.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BUILDINGS } from '../../core/catalog.js';
import { LAND_H, N } from '../../core/constants.js';
import { posterTex, bannerTex, posterCellUV, bannerCellUV, PARTY_POSTER, PARTY_BANNERS } from './art.js';

const MAX_BB = 160, MAX_BN = 140, MAX_POLES = 8;
const BB_CELLS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11];
const BN_CELLS = [0, 1, 2, 3, 4, 5];
const _roofs = new WeakMap();
// roof of a building geometry (footprint-local): { y, cx, cz, minX, maxX, minZ, maxZ, top }
//   y/cx/cz: height + centroid of the highest up-facing surface whose area is a real roof (>= 18% of the
//   footprint, min 0.1 tiles); top: bbox max y (spire tip). Cached per geometry object.
export function roofOf(g) {
  if (!g) return null;
  let r = _roofs.get(g); if (r) return r;
  if (!g.boundingBox) g.computeBoundingBox();
  const bb = g.boundingBox, ok = bb && isFinite(bb.max.y);
  r = ok ? { y: bb.max.y, cx: (bb.min.x + bb.max.x) / 2, cz: (bb.min.z + bb.max.z) / 2, minX: bb.min.x, maxX: bb.max.x, minZ: bb.min.z, maxZ: bb.max.z, top: bb.max.y }
    : { y: 0.5, cx: 0.5, cz: 0.5, minX: 0, maxX: 1, minZ: 0, maxZ: 1, top: 0.5 };
  const pos = g.attributes && g.attributes.position;
  if (ok && pos && pos.array) {
    const P = pos.array, I = g.index ? g.index.array : null, nTri = Math.floor((I ? I.length : pos.count) / 3);
    const buckets = new Map();   // y*50 -> [area, sx, sz]
    for (let t = 0; t < nTri; t++) {
      const a = (I ? I[t * 3] : t * 3) * 3, b = (I ? I[t * 3 + 1] : t * 3 + 1) * 3, c = (I ? I[t * 3 + 2] : t * 3 + 2) * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz); if (len < 1e-9 || Math.abs(ny) < 0.72 * len) continue;  // only (near-)horizontal faces
      const area = Math.abs(ny) / 2; const y = (P[a + 1] + P[b + 1] + P[c + 1]) / 3;
      const key = Math.round(y * 50); let e = buckets.get(key); if (!e) buckets.set(key, e = [0, 0, 0]);
      e[0] += area; e[1] += area * (P[a] + P[b] + P[c]) / 3; e[2] += area * (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
    }
    const fp = Math.max(0.25, (bb.max.x - bb.min.x) * (bb.max.z - bb.min.z));
    const need = Math.max(0.1, 0.18 * fp);
    const keys = [...buckets.keys()].sort((p, q) => q - p);
    for (const k of keys) { const e = buckets.get(k); if (e[0] >= need) { r.y = k / 50; r.cx = e[1] / e[0]; r.cz = e[2] / e[0]; break; } }
  }
  _roofs.set(g, r);
  return r;
}
const hash = (a, b = 0) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

function cellMaterial(map, glow) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.6, metalness: 0, side: THREE.FrontSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGlow = glow;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aCell;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = aCell.xy + vMapUv * aCell.zw;\n#endif');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uGlow;');
  };
  m.customProgramCacheKey = () => 'cult-cell-v1';
  return m;
}

export class Billboards {
  constructor(game) {
    this.game = game;
    this.glow = { value: 0.12 };
    this.group = new THREE.Group(); this.group.name = 'cult-billboards';
    game.gfx.scene.add(this.group);
    this.tops = new WeakMap();
    this.forced = new Set();       // building ids that always get a billboard (scripted beats)
    this.level = 0;                // Augustism 0..100+
    this.party = false;
    this.enabled = false;          // until the first poster beat
    this.dirty = true; this.timer = 0;
    this.list = [];                // [{b, x,y,z, ry, s, cell}] for billboards (used for focus / bubbles)
    this.stands = [];              // free-standing early-game boards next to the Residence: 'poster' | 'billboard'
    this.standPos = [];            // world positions of the stands after the last rebuild [{x,z,y}]
    this.forcedBanner = null;      // building id that always carries a facade banner (the first 'poster')

    // --- billboard: poster panel + frame/legs
    const W = 1, H = 0.625;
    // double-sided: the same poster on front and back (a dark back looked like a hole in the skyline)
    const pf = new THREE.PlaneGeometry(W, H).translate(0, H / 2 + 0.14, 0.021);
    const pb = new THREE.PlaneGeometry(W, H).rotateY(Math.PI).translate(0, H / 2 + 0.14, -0.021);
    const panel = mergeGeometries([pf, pb]);
    panel.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(MAX_BB * 4), 4));
    this.bbMat = cellMaterial(posterTex(), this.glow);
    this.bb = new THREE.InstancedMesh(panel, this.bbMat, MAX_BB);
    const fr = [];
    fr.push(new THREE.BoxGeometry(W + 0.05, H + 0.05, 0.035).translate(0, H / 2 + 0.14, 0));
    for (const x of [-0.3, 0.3]) fr.push(new THREE.BoxGeometry(0.035, 0.16, 0.035).translate(x, 0.08, 0));
    fr.push(new THREE.BoxGeometry(W, 0.02, 0.12).translate(0, 0.13, 0.05));
    for (const x of [-0.35, 0, 0.35]) fr.push(new THREE.BoxGeometry(0.05, 0.03, 0.05).translate(x, H + 0.2, 0.09)); // floodlights
    const frame = mergeGeometries(fr.map(g => g.toNonIndexed()));
    this.frMat = new THREE.MeshStandardMaterial({ color: 0x262a30, metalness: 0.6, roughness: 0.45 });
    this.fr = new THREE.InstancedMesh(frame, this.frMat, MAX_BB);
    for (const m of [this.bb, this.fr]) { m.count = 0; m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false; this.group.add(m); }

    // --- banner: portrait cloth + top rod
    const bpanel = new THREE.PlaneGeometry(1, 1); bpanel.translate(0, 0, 0.012);
    bpanel.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(MAX_BN * 4), 4));
    this.bnMat = cellMaterial(bannerTex(), this.glow);
    this.bn = new THREE.InstancedMesh(bpanel, this.bnMat, MAX_BN);
    const rod = new THREE.BoxGeometry(1.08, 0.03, 0.03).translate(0, 0.5, 0.02);
    this.rod = new THREE.InstancedMesh(rod, new THREE.MeshStandardMaterial({ color: 0xe8b931, metalness: 1, roughness: 0.3 }), MAX_BN);
    for (const m of [this.bn, this.rod]) { m.count = 0; m.castShadow = false; m.frustumCulled = false; this.group.add(m); }

    // poles for the free-standing stands
    this.poles = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 1, 0.06).translate(0, 0.5, 0), this.frMat, MAX_POLES);
    this.poles.count = 0; this.poles.castShadow = true; this.poles.frustumCulled = false; this.group.add(this.poles);

    const mark = () => { this.dirty = true; };
    for (const ev of ['built', 'upgraded', 'demolished', 'stateLoaded', 'gameStarted']) game.on(ev, mark);
    game.on('tilesChanged', () => { this.dirty = true; });
  }

  setLevel(a) { if (Math.abs(a - this.level) >= 2) { this.level = a; this.dirty = true; } else this.level = a; }
  setParty(on) { if (on !== this.party) { this.party = on; this.dirty = true; } }
  setEnabled(on) { if (on !== this.enabled) { this.enabled = on; this.dirty = true; } }
  force(id) { this.forced.add(id); this.dirty = true; }
  setStands(list) { this.stands = list.slice(); this.dirty = true; }
  setForcedBanner(id) { this.forcedBanner = id; this.dirty = true; }

  topOf(b) {
    const city = this.game.city; if (!city) return { y: 0.5, cx: b.w / 2, cz: b.h / 2, minX: 0, maxX: b.w, minZ: 0, maxZ: b.h, top: 0.5 };
    let g = null; try { g = city.buildingGeo(b); } catch { /* ignore */ }
    return roofOf(g) || { y: 0.5, cx: b.w / 2, cz: b.h / 2, minX: 0, maxX: b.w, minZ: 0, maxZ: b.h, top: 0.5 };
  }

  // free tiles right next to the Residence for the early stands (camera-facing sides first)
  standSpots(n) {
    const S = this.game.state, w = this.game.world; const out = [];
    let r = null; for (const k in S.buildings) { const b = S.buildings[k]; if (b.type === 'residence') { r = b; break; } }
    if (!r || !w) return out;
    const cand = [[2, 1], [2, 0], [-1, 1], [2, -1], [-1, 0], [3, 1], [0, -1], [1, -1], [3, 0], [-2, 1], [2, 3], [-1, 3], [3, -1], [-1, -1]];
    for (const [dx, dy] of cand) {
      if (out.length >= n) break;
      const x = r.x + dx, y = r.y + dy; if (x < 0 || y < 0 || x >= N || y >= N) continue;
      const i = y * N + x;
      if (w.bld[i] || w.road[i] || w.terrain[i] === 0) continue;
      out.push({ x: x + 0.5, z: y + 0.5 });
    }
    return out;
  }

  update(dt, night) {
    this.glow.value = 0.1 + 0.85 * night;
    // debounce on wall-clock time (frame dt is clamped, so slow machines would wait forever)
    const now = performance.now();
    if (this.dirty && now - this.timer > 1200) { this.timer = now; this.dirty = false; try { this.rebuild(); } catch (e) { console.error('cult billboards', e); } }
  }

  rebuild() {
    const g = this.game, S = g.state; if (!S) return;
    const A = this.level;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const cellA = this.bb.geometry.attributes.aCell, bnA = this.bn.geometry.attributes.aCell;
    let nb = 0, nn = 0;
    this.list = [];
    // capital position
    let cx = N / 2, cy = N / 2;
    for (const b of Object.values(S.buildings)) if (b.type === 'residence') { cx = b.x + 1; cy = b.y + 1; break; }
    const fB = !this.enabled ? 0 : A < 8 ? 0.04 : 0.06 + 0.4 * Math.min(1, A / 100);
    const fN = !this.enabled ? 0 : 0.12 + 0.5 * Math.min(1, A / 100);
    const bnRadius = 7 + Math.min(1.2, A / 100) * 26;
    const blds = Object.values(S.buildings);
    for (const b of blds) {
      if (b.destroyed || b.abandoned) continue;
      const def = BUILDINGS[b.type]; if (!def) continue;
      const forced = this.forced.has(b.id);
      if (!forced && !def.grown && b.type !== 'residence') continue;
      const h1 = hash(b.id, 1), h2 = hash(b.id, 2), h3 = hash(b.id, 3);
      const tall = def.grown && ((b.type === 'com' && b.level >= 2) || (b.level >= 3) || (b.type === 'res' && b.level >= 2 && A >= 60));
      // ---- rooftop billboard
      if (nb < MAX_BB && (forced || (tall && h1 < fB))) {
        const t = this.topOf(b);
        const s = Math.min(1.0, 0.55 + b.level * 0.14) * (b.w > 1 ? 1.2 : 1);
        const ry = [0, Math.PI / 2, 0, Math.PI / 2, Math.PI, -Math.PI / 2][Math.floor(h2 * 6)];
        v.set(b.x + b.w / 2, LAND_H + t.y - 0.02, b.y + b.h / 2);
        e.set(0, ry, 0); q.setFromEuler(e); sc.set(s, s, s);
        m4.compose(v, q, sc);
        this.bb.setMatrixAt(nb, m4); this.fr.setMatrixAt(nb, m4);
        let cell = forced && this.list.length === 0 ? 0 : BB_CELLS[Math.floor(h3 * BB_CELLS.length)];
        if (this.party && (b.id % 2 === 0)) cell = PARTY_POSTER;
        const c = posterCellUV(cell); cellA.setXYZW(nb, c.u, c.v, c.su, c.sv);
        this.list.push({ b, x: v.x, y: v.y + 0.5 * s, z: v.z });
        nb++;
      }
      // ---- the Residence itself: two portraits between the front columns + one on the side wall
      if (b.type === 'residence' && this.enabled && nn + 3 <= MAX_BN) {
        const r = -((b.rot || 0) % 4) * Math.PI / 2, cr = Math.cos(r), sr = Math.sin(r);
        for (const [lx, ly, lz, ry, w, h, cell] of [[0.69, 0.6, 1.63, 0, 0.36, 0.7, 0], [1.31, 0.6, 1.63, 0, 0.36, 0.7, 1], [1.706, 0.64, 0.95, Math.PI / 2, 0.44, 0.8, 2]]) {
          const dx = lx - b.w / 2, dz = lz - b.h / 2;
          v.set(b.x + b.w / 2 + dx * cr + dz * sr, LAND_H + ly, b.y + b.h / 2 - dx * sr + dz * cr);
          e.set(0, ry + r, 0); q.setFromEuler(e); sc.set(w, h, 1); m4.compose(v, q, sc);
          this.bn.setMatrixAt(nn, m4); this.rod.setMatrixAt(nn, m4);
          const c = bannerCellUV(this.party ? PARTY_BANNERS[nn % 2] : cell); bnA.setXYZW(nn, c.u, c.v, c.su, c.sv);
          nn++;
        }
        continue;
      }
      // ---- facade banner (taller buildings near the capital, spreading as Augustism grows)
      if (nn < MAX_BN && def.grown && this.enabled) {
        const d = Math.hypot(b.x + 0.5 - cx, b.y + 0.5 - cy);
        if (d > bnRadius) continue;
        const t = this.topOf(b);
        if (t.y < 0.42) continue;
        if (hash(b.id, 5) > fN) continue;
        const hgt = Math.min(1.5, (t.y - 0.12) * 0.62), wid = hgt * 0.5;
        // pick the camera-friendly face (+z or +x)
        const face = hash(b.id, 6) < 0.5;
        const ry = face ? 0 : Math.PI / 2;
        const px = face ? b.x + b.w / 2 : b.x + Math.min(b.w, t.maxX) + 0.004;
        const pz = face ? b.y + Math.min(b.h, t.maxZ) + 0.004 : b.y + b.h / 2;
        v.set(px, LAND_H + t.y * 0.55 + 0.05, pz);
        e.set(0, ry, 0); q.setFromEuler(e); sc.set(wid, hgt, 1);
        m4.compose(v, q, sc);
        this.bn.setMatrixAt(nn, m4);
        sc.set(wid, hgt, 1); m4.compose(v, q, sc); this.rod.setMatrixAt(nn, m4);
        let cell = BN_CELLS[Math.floor(hash(b.id, 7) * BN_CELLS.length)];
        if (this.party) cell = PARTY_BANNERS[b.id % 2];
        const c = bannerCellUV(cell); bnA.setXYZW(nn, c.u, c.v, c.su, c.sv);
        nn++;
      }
    }
    this.bb.count = nb; this.fr.count = nb; this.bn.count = nn; this.rod.count = nn;
    for (const m of [this.bb, this.fr, this.bn, this.rod]) m.instanceMatrix.needsUpdate = true;
    cellA.needsUpdate = true; bnA.needsUpdate = true;
    this.counts = { billboards: nb, banners: nn };
  }
}
