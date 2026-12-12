// Cult of August — August's face EVERYWHERE: rooftop billboards on taller zone buildings and giant
// vertical portrait banners on facades near the capital. Two InstancedMeshes each (poster + frame),
// a per-instance atlas-cell attribute, always-on glow at night. Rebuilt (debounced) on city changes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BUILDINGS } from '../../core/catalog.js';
import { LAND_H, N } from '../../core/constants.js';
import { posterTex, bannerTex, posterCellUV, bannerCellUV, PARTY_POSTER, PARTY_BANNERS } from './art.js';

const MAX_BB = 160, MAX_BN = 140;
const BB_CELLS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11];
const BN_CELLS = [0, 1, 2, 3, 4, 5];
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

    const mark = () => { this.dirty = true; };
    for (const ev of ['built', 'upgraded', 'demolished', 'stateLoaded', 'gameStarted']) game.on(ev, mark);
    game.on('tilesChanged', () => { this.dirty = true; });
  }

  setLevel(a) { if (Math.abs(a - this.level) >= 2) { this.level = a; this.dirty = true; } else this.level = a; }
  setParty(on) { if (on !== this.party) { this.party = on; this.dirty = true; } }
  setEnabled(on) { if (on !== this.enabled) { this.enabled = on; this.dirty = true; } }
  force(id) { this.forced.add(id); this.dirty = true; }

  topOf(b) {
    const city = this.game.city; if (!city) return 0.5;
    const g = city.buildingGeo(b); if (!g) return 0.5;
    let t = this.tops.get(g);
    if (t == null) {
      if (!g.boundingBox) g.computeBoundingBox();
      const bb = g.boundingBox; t = bb && isFinite(bb.max.y) ? { y: bb.max.y, minX: bb.min.x, maxX: bb.max.x, minZ: bb.min.z, maxZ: bb.max.z } : { y: 0.5, minX: 0, maxX: b.w, minZ: 0, maxZ: b.h };
      this.tops.set(g, t);
    }
    return t;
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
