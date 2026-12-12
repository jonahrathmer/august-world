// Street decorations for road tiles inside districts. One InstancedMesh per decoration type, all sharing
// the city material (vertex colours + emissive night glow), so a whole Chinatown full of lantern strings
// costs a single draw call. Geometry is authored for a N-S road tile (road runs along z) in tile-local
// coords (0..1); E-W tiles get the instance rotated 90° around the tile centre.
import * as THREE from 'three';
import { GB } from '../../render/geo.js';
import { N, T, LAND_H, idx } from '../../core/constants.js';
import { CULTURES } from '../cultures.js';
import { seg, wire, cylAxis, flag, flagV, nordicFlag, pole, palm, bike, umbrella, lathe, star, car } from './kit.js';

// sidewalks are x∈[0,0.14] and [0.86,1]; poles at 0.06 / 0.94
const PL = 0.055, PR = 0.945;

function stringAcross(g, y, sag, n, color, bead) {
  pole(g, PL, 0, 0.5, y + 0.02, 0x3a3a3a, 0.007); pole(g, PR, 0, 0.5, y + 0.02, 0x3a3a3a, 0.007);
  wire(g, PL, y, 0.5, PR, y, 0.5, sag, n, 0.004, color, bead);
}
function pennants(cols, size = 0.03) {
  return (g) => stringAcross(g, 0.4, 0.06, 4, 0xeeeeee, (x, y, z, k) => {
    const c = cols[k % cols.length];
    g.cone(x, y - size * 1.3, z, size * 0.55, size * 1.2, 3, c, 0); // little triangular pennant (pointing up -> flip)
  });
}
// pennants pointing down: build cone then flip by drawing with negative height is not supported → use thin quads
function bunting(cols, size = 0.032) {
  return (g) => stringAcross(g, 0.42, 0.07, 4, 0xf4f4f4, (x, y, z, k) => {
    const c = cols[k % cols.length];
    g.poly ? g.poly([[x - size / 2, y, z], [x + size / 2, y, z], [x, y - size * 1.25, z]], c, [0, 0, 1]) : g.quad(x, y - size / 2, z, size, size, 0, 1, c);
    g.poly ? g.poly([[x - size / 2, y, z], [x + size / 2, y, z], [x, y - size * 1.25, z]], c, [0, 0, -1]) : g.quad(x, y - size / 2, z, size, size, 0, -1, c);
  });
}

// hard cap of instances per decoration type (keeps a fully painted 128x128 city cheap)
const MAX_PER_TYPE = 1024;
export const DECOR = {
  // ---------------- Chinatown ----------------
  lanterns: (g) => stringAcross(g, 0.44, 0.08, 4, 0x2b2b2b, (x, y, z, k) => {
    if (k % 2) return;
    g.box(x, y - 0.012, z, 0.006, 0.012, 0.006, 0x2b2b2b);
    g.cyl(x, y - 0.06, z, 0.026, 0.026, 0.046, 6, 0xd0021b, 0xff4a1a);
    g.box(x, y - 0.066, z, 0.03, 0.006, 0.03, 0xf5c518); g.box(x, y - 0.014, z, 0.03, 0.006, 0.03, 0xf5c518);
    g.box(x, y - 0.09, z, 0.004, 0.026, 0.004, 0xf5c518);
  }),
  chinaPost: (g) => { for (const x of [PL, PR]) { g.cyl(x, 0, 0.5, 0.012, 0.014, 0.36, 6, 0xc8102e); g.box(x, 0.36, 0.5, 0.05, 0.012, 0.05, 0xf5c518); g.cyl(x, 0.32, 0.5, 0.03, 0.03, 0.05, 7, 0xd0021b, 0xff5a2a); } },
  // ---------------- Thai ----------------
  thaiBunting: bunting([0xffc61a, 0xe4002b, 0x2d2a7a, 0xffffff, 0xff8c1a]),
  spiritPost: (g) => {
    const x = 0.07, z = 0.75;
    g.cyl(x, 0, z, 0.01, 0.014, 0.13, 5, 0xf3eee2);
    g.box(x, 0.13, z, 0.08, 0.01, 0.08, 0xd4a017);
    g.box(x, 0.14, z, 0.05, 0.045, 0.05, 0xf7f1e3);
    g.quad(x + 0.026, 0.16, z, 0.02, 0.026, 1, 0, 0x6b3a1a, 0xffb347);
    g.pyramid(x, 0.185, z, 0.07, 0.07, 0.055, 0xb3261e);
    g.cyl(x, 0.24, z, 0.002, 0.007, 0.045, 4, 0xd4a017);
    g.box(x + 0.02, 0.14, z - 0.025, 0.012, 0.016, 0.012, 0xff6b9d);
    // tuk-tuk parked on the other side
    const tx = 0.93, tz = 0.3;
    g.box(tx, 0.02, tz, 0.07, 0.05, 0.13, 0x1f6b3a);
    g.box(tx, 0.07, tz + 0.015, 0.08, 0.008, 0.11, 0x2d2a7a);
    for (const zz of [tz - 0.035, tz + 0.04]) pole(g, tx - 0.035, 0.07, zz, 0.0, 0x222222);
    cylAxis(g, tx, 0.02, tz - 0.055, 0.018, 0.012, 'x', 6, 0x111111); cylAxis(g, tx - 0.03, 0.02, tz + 0.045, 0.018, 0.012, 'x', 6, 0x111111); cylAxis(g, tx + 0.03, 0.02, tz + 0.045, 0.018, 0.012, 'x', 6, 0x111111);
  },
  // ---------------- Russia ----------------
  rusLamp: (g) => {
    for (const [x, d] of [[PL, 1], [PR, -1]]) {
      g.cyl(x, 0, 0.5, 0.008, 0.016, 0.4, 6, 0x1e1e1e);
      g.box(x, 0, 0.5, 0.03, 0.04, 0.03, 0x1e1e1e);
      seg(g, x, 0.38, 0.5, x, 0.38, 0.45, 0.006, 0x1e1e1e); seg(g, x, 0.38, 0.5, x, 0.38, 0.55, 0.006, 0x1e1e1e);
      for (const z of [0.45, 0.55]) g.sphere(x, 0.36, z, 0.02, 0xfff3d0, 0xffd27a, 0, 6, 4);
      g.sphere(x, 0.43, 0.5, 0.022, 0xfff3d0, 0xffd27a, 0, 6, 4);
      // tricolour banner hanging from the lamp post (both faces)
      for (const f of [1, -1]) [0xffffff, 0x0039a6, 0xd52b1e].forEach((c, k) => g.quad(x + f * 0.012, 0.31 - k * 0.04, 0.5, 0.07, 0.04, f, 0, c));
    }
  },
  // ---------------- Brazil ----------------
  brBunting: bunting([0x009c3b, 0xffdf00, 0x009c3b, 0xffdf00, 0x002776]),
  brBall: (g) => { // street football goal + ball on the sidewalk (games happen everywhere)
    const x = 0.07;
    seg(g, x, 0, 0.4, x, 0.08, 0.4, 0.008, 0xffffff); seg(g, x, 0, 0.6, x, 0.08, 0.6, 0.008, 0xffffff); seg(g, x, 0.08, 0.4, x, 0.08, 0.6, 0.008, 0xffffff);
    g.sphere(0.1, 0.012, 0.66, 0.012, 0xffffff, null, 0, 6, 4);
    g.cyl(0.93, 0, 0.3, 0.03, 0.03, 0.006, 6, 0xffdf00); g.cyl(0.93, 0, 0.3, 0.004, 0.004, 0.2, 3, 0xdddddd); g.cone(0.93, 0.18, 0.3, 0.07, 0.05, 6, 0x009c3b);
  },
  // ---------------- Lagos ----------------
  lagosStalls: (g) => {
    const cols = [0xd7263d, 0xf2a900, 0x1b998b, 0x2a6fdb, 0xff6fb5, 0x0f9d58];
    let k = 0;
    for (const x of [0.07, 0.93]) for (const z of [0.28, 0.72]) {
      umbrella(g, x, 0, z, 0.075, cols[k % cols.length], 0.16, 6);
      g.box(x, 0, z, 0.09, 0.05, 0.07, 0x8a6a42);
      g.box(x, 0.05, z, 0.08, 0.014, 0.06, cols[(k + 3) % cols.length]);
      k++;
    }
  },
  danfo: (g) => { // the yellow danfo minibus, black stripes
    const x = 0.93, z = 0.5;
    g.box(x, 0.012, z, 0.08, 0.1, 0.22, 0xf2c500);
    g.box(x, 0.06, z, 0.082, 0.012, 0.222, 0x111111);
    g.box(x, 0.085, z + 0.02, 0.083, 0.02, 0.16, 0x23313f);
    for (const zz of [z - 0.07, z + 0.07]) cylAxis(g, x, 0.02, zz, 0.02, 0.085, 'x', 6, 0x111111);
    g.box(x, 0.112, z, 0.06, 0.01, 0.18, 0x8a6a42); // luggage on the roof
    g.box(x, 0.122, z - 0.04, 0.04, 0.02, 0.05, 0xd7263d);
  },
  // ---------------- Kingston ----------------
  rastaFlags: (g) => {
    for (const x of [PL, PR]) {
      pole(g, x, 0, 0.5, 0.42, 0xdddddd, 0.006);
      flag(g, x + 0.004, 0.4, 0.5, 0.11, 0.075, [0xd7263d, 0xfed100, 0x009b3a], 'x');
    }
  },
  rastaBunting: bunting([0xd7263d, 0xfed100, 0x009b3a]),
  // ---------------- Mumbai ----------------
  marigold: (g) => {
    pole(g, PL, 0, 0.5, 0.44, 0x6b4a2b, 0.007); pole(g, PR, 0, 0.5, 0.44, 0x6b4a2b, 0.007);
    for (const [yy, sg] of [[0.42, 0.08], [0.38, 0.11]]) wire(g, PL, yy, 0.5, PR, yy, 0.5, sg, 4, 0.014, 0xff9f1a, (x, y, z, k) => { g.box(x, y - 0.012, z, 0.02, 0.024, 0.02, k % 2 ? 0xffc61a : 0xff7a1a, null); });
    for (const x of [PL, PR]) g.cyl(x, 0.44, 0.5, 0.016, 0.016, 0.016, 6, 0xff7a1a);
  },
  rickshaw: (g) => {
    const x = 0.93, z = 0.4;
    g.box(x, 0.02, z, 0.07, 0.05, 0.12, 0x138808);
    g.box(x, 0.07, z + 0.005, 0.075, 0.05, 0.1, 0xffcc00);
    g.box(x, 0.12, z + 0.005, 0.08, 0.008, 0.11, 0x111111);
    cylAxis(g, x, 0.02, z - 0.05, 0.016, 0.01, 'x', 6, 0x111111); cylAxis(g, x - 0.03, 0.02, z + 0.045, 0.016, 0.01, 'x', 6, 0x111111); cylAxis(g, x + 0.03, 0.02, z + 0.045, 0.016, 0.01, 'x', 6, 0x111111);
    g.box(0.07, 0, 0.7, 0.05, 0.04, 0.05, 0xb5651d); g.cyl(0.07, 0.04, 0.7, 0.015, 0.015, 0.03, 6, 0x8a6a42); // chai stall
  },
  // ---------------- Tokyo ----------------
  jpNeon: (g) => {
    const cols = [[0xff4f86, 0x3ef0ff], [0xffe14a, 0x9b5cff]];
    [PL, PR].forEach((x, i) => {
      const c = cols[i];
      g.box(x, 0.06, 0.5, 0.02, 0.36, 0.06, 0x141414);
      g.quad(x + 0.011, 0.24, 0.5, 0.045, 0.32, 1, 0, c[0], c[0], 1);
      g.quad(x - 0.011, 0.24, 0.5, 0.045, 0.32, -1, 0, c[1], c[1], 1);
      g.cyl(x, 0, 0.5, 0.006, 0.006, 0.06, 4, 0x333333);
    });
  },
  vending: (g) => {
    for (const [x, ry, c, gl] of [[0.07, Math.PI / 2, 0xd52b1e, 0xffffff], [0.07, Math.PI / 2, 0x2a6fdb, 0xbfe6ff], [0.93, -Math.PI / 2, 0xf4f4f4, 0x9fd8ff]]) {
      const z = c === 0x2a6fdb ? 0.43 : 0.36;
      g.at ? g.at(x, z, ry, () => { g.box(0, 0, 0, 0.06, 0.13, 0.045, c); g.quad(0, 0.08, 0.0235, 0.045, 0.07, 0, 1, gl, gl, 1); g.quad(0, 0.025, 0.0235, 0.04, 0.012, 0, 1, 0x222222); }) : g.box(x, 0, z, 0.045, 0.13, 0.06, c, gl, 0, 1);
    }
  },
  // ---------------- Seoul ----------------
  krNeon: (g) => {
    const cs = [0xff6fb5, 0x3ef0ff, 0xb04cff, 0xffe14a];
    [PL, PR].forEach((x, i) => {
      for (let k = 0; k < 3; k++) {
        const c = cs[(k + i * 2) % 4];
        g.box(x, 0.1 + k * 0.09, 0.5, 0.02, 0.07, 0.1, 0x111111);
        g.quad(x + 0.011 * (i ? -1 : 1), 0.135 + k * 0.09, 0.5, 0.085, 0.055, i ? -1 : 1, 0, c, c, 1);
      }
      g.cyl(x, 0, 0.5, 0.006, 0.006, 0.1, 4, 0x333333);
    });
  },
  pojangmacha: (g) => { // orange street-food tent
    const x = 0.93, z = 0.5;
    g.box(x, 0, z, 0.1, 0.12, 0.2, 0xff7a1a, 0xff9a3a);
    g.box(x, 0.12, z, 0.11, 0.02, 0.21, 0xe86a10);
    g.quad(x - 0.051, 0.07, z, 0.12, 0.06, -1, 0, 0xffd28a, 0xffc070);
    for (const zz of [0.3, 0.7]) { g.cyl(0.07, 0, zz, 0.02, 0.02, 0.035, 6, 0x6b3a22); }
  },
  // ---------------- Little Italy ----------------
  itBunting: bunting([0x009246, 0xffffff, 0xce2b37]),
  itLaundry: (g) => {
    pole(g, PL, 0, 0.5, 0.46, 0xb5532a, 0.007); pole(g, PR, 0, 0.5, 0.46, 0xb5532a, 0.007);
    const cols = [0xffffff, 0xe63946, 0x2a6fdb, 0xf2c500, 0xff6fb5, 0xffffff, 0x2a9d8f];
    wire(g, PL, 0.45, 0.5, PR, 0.45, 0.5, 0.06, 4, 0.003, 0xdddddd, (x, y, z, k) => { if (k % 3 === 2) return; const c = cols[k % cols.length]; g.quad(x, y - 0.025, z, 0.035, 0.045, 0, 1, c); g.quad(x, y - 0.025, z, 0.035, 0.045, 0, -1, c); });
    g.at ? g.at(0.07, 0.3, Math.PI / 2, () => { g.box(0, 0.015, 0, 0.09, 0.03, 0.04, 0x9fd8c8); g.box(0.01, 0.045, 0, 0.04, 0.02, 0.035, 0x9fd8c8); g.box(-0.04, 0.035, 0, 0.004, 0.03, 0.04, 0x333333); cylAxis(g, -0.035, 0.012, 0, 0.012, 0.01, 'z', 6, 0x111111); cylAxis(g, 0.035, 0.012, 0, 0.012, 0.01, 'z', 6, 0x111111); }) : null;
  },
  // ---------------- Kleindeutschland ----------------
  beerBench: (g) => {
    for (const x of [0.07, 0.93]) {
      g.box(x, 0.045, 0.5, 0.055, 0.008, 0.36, 0xc9a06a);
      for (const z of [0.36, 0.64]) g.box(x, 0, z, 0.045, 0.045, 0.01, 0x8a6a42);
      for (const dx of [-0.035, 0.035]) g.box(x + dx, 0.028, 0.5, 0.02, 0.006, 0.36, 0xc9a06a);
      for (const z of [0.42, 0.58]) { g.cyl(x, 0.053, z, 0.007, 0.006, 0.022, 5, 0xf2c14e); g.cyl(x, 0.075, z, 0.007, 0.007, 0.004, 5, 0xffffff); }
    }
  },
  bavBunting: bunting([0x2a7fd4, 0xffffff]),
  // ---------------- Little Texas ----------------
  usFlags: (g) => {
    const st = []; for (let k = 0; k < 7; k++) st.push(k % 2 ? 0xffffff : 0xb22234);
    for (const x of [PL, PR]) {
      pole(g, x, 0, 0.5, 0.46, 0xe5e5e5, 0.006); g.sphere(x, 0.465, 0.5, 0.009, 0xd4af37, null, 0, 5, 3);
      flag(g, x + 0.004, 0.44, 0.5, 0.13, 0.08, st, 'x', { color: 0x3c3b6e, w: 0.42, h: 0.57 });
    }
  },
  txTruck: (g) => { car(g, 0.93, 0, 0.5, 0.24, 0xb22234, { pickup: true, ry: Math.PI / 2 }); g.box(0.07, 0, 0.3, 0.012, 0.07, 0.012, 0x555555); g.box(0.07, 0.07, 0.3, 0.04, 0.03, 0.05, 0x3c3b6e); },
  // ---------------- Little Dubai ----------------
  goldLamp: (g) => {
    for (const x of [PL, PR]) {
      g.cyl(x, 0, 0.5, 0.008, 0.018, 0.44, 6, 0xd4af37);
      g.box(x, 0, 0.5, 0.04, 0.03, 0.04, 0xd4af37);
      g.cyl(x, 0.4, 0.5, 0.03, 0.022, 0.06, 6, 0xd4af37, 0xffc84a);
      g.cone(x, 0.46, 0.5, 0.032, 0.04, 6, 0xd4af37);
    }
  },
  palmPlanter: (g) => {
    for (const x of [0.07, 0.93]) { g.box(x, 0, 0.5, 0.08, 0.05, 0.08, 0xf3e5c8); g.box(x, 0.05, 0.5, 0.085, 0.008, 0.085, 0xd4af37); palm(g, x, 0.05, 0.5, 0.36, 1); }
  },
  // ---------------- Hygge Quarter ----------------
  bikes: (g) => {
    const cols = [0x2a6fdb, 0x1b1b1b, 0xc8102e, 0x2a9d8f, 0xf2c14e, 0x7d8597];
    for (let k = 0; k < 2; k++) bike(g, 0.07, 0, 0.32 + k * 0.12, cols[k], Math.PI / 2 + 0.25);
    bike(g, 0.93, 0, 0.55, cols[3], -Math.PI / 2 - 0.2);
  },
  dkBunting: (g) => stringAcross(g, 0.42, 0.07, 4, 0xf4f4f4, (x, y, z, k) => {
    const s = 0.03;
    for (const d of [1, -1]) {
      g.poly([[x - s / 2, y, z], [x + s / 2, y, z], [x, y - s * 1.3, z]], 0xc8102e, [0, 0, d]);
    }
    g.box(x, y - s * 0.55, z, s * 0.55, 0.006, 0.002, 0xffffff);
  }),
};

// culture -> [[decorId, rule]] ; rule: 'a' straight tiles with parity 0, 'b' parity 1, 's' every straight tile
const PLAN = {
  chinese: [['lanterns', 's'], ['chinaPost', 'j']],
  thai: [['thaiBunting', 'a'], ['spiritPost', 'b']],
  russian: [['rusLamp', 'a']],
  brazilian: [['brBunting', 'a'], ['brBall', 'b']],
  nigerian: [['lagosStalls', 'a'], ['danfo', 'b']],
  jamaican: [['rastaFlags', 'a'], ['rastaBunting', 'b']],
  indian: [['marigold', 'a'], ['rickshaw', 'b']],
  japanese: [['jpNeon', 'a'], ['vending', 'b']],
  korean: [['krNeon', 'a'], ['pojangmacha', 'b']],
  italian: [['itBunting', 'a'], ['itLaundry', 'b']],
  german: [['beerBench', 'a'], ['bavBunting', 'b']],
  american: [['usFlags', 'a'], ['txTruck', 'b']],
  emirati: [['goldLamp', 'a'], ['palmPlanter', 'b']],
  danish: [['bikes', 'a'], ['dkBunting', 'b']],
};

export class StreetDecor {
  constructor(game, cultureAt) {
    this.game = game; this.cultureAt = cultureAt;
    this.group = new THREE.Group(); this.group.name = 'district-streets';
    game.gfx.scene.add(this.group);
    this.meshes = new Map(); // decorId -> InstancedMesh
    this.geos = new Map();
    this.dirty = true; this.timer = 0;
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1); this._up = new THREE.Vector3(0, 1, 0);
  }
  geo(id) {
    let g = this.geos.get(id);
    if (!g) {
      const gb = new GB();
      try { DECOR[id](gb); } catch (e) { console.warn('street decor failed', id, e); }
      g = gb.build(); g.computeBoundingSphere();
      this.geos.set(id, g);
    }
    return g;
  }
  mesh(id, need) {
    let m = this.meshes.get(id);
    if (m && m.instanceMatrix.count >= need) return m;
    const cap = Math.min(MAX_PER_TYPE, Math.max(32, 1 << Math.ceil(Math.log2(Math.max(need, 1) * 1.3))));
    if (m) { this.group.remove(m); m.dispose(); }
    m = new THREE.InstancedMesh(this.geo(id), this.game.city.mat, cap);
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0;
    m.name = 'district-' + id;
    this.group.add(m); this.meshes.set(id, m);
    return m;
  }
  markDirty() { this.dirty = true; }
  update(dt) {
    this.timer += dt;
    if (!this.dirty || this.timer < 0.25) return;
    this.timer = 0; this.dirty = false; this.rebuild();
  }
  rebuild() {
    const w = this.game.world; if (!w) return;
    const lists = new Map();
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      const i = idx(x, y);
      if (!w.road[i] || w.terrain[i] === T.WATER) continue;
      let c = this.cultureAt(x, y);
      if (!c) { // unpainted road: adopt the culture painted on both sides of the street
        const a = this.cultureAt(x - 1, y), b = this.cultureAt(x + 1, y), d = this.cultureAt(x, y - 1), e = this.cultureAt(x, y + 1);
        c = (a && a === b) ? a : (d && d === e) ? d : '';
      }
      if (!c || !PLAN[c]) continue;
      const n = w.road[idx(x, y - 1)], s = w.road[idx(x, y + 1)], ee = w.road[idx(x + 1, y)], ww = w.road[idx(x - 1, y)];
      const ns = (n || s) && !ee && !ww, ew = (ee || ww) && !n && !s;
      const straight = ns || ew;
      const par = (x + y) & 1;
      for (const [id, rule] of PLAN[c]) {
        let ok = false;
        if (rule === 's') ok = straight; else if (rule === 'a') ok = straight && par === 0; else if (rule === 'b') ok = straight && par === 1; else if (rule === 'j') ok = !straight;
        if (!ok) continue;
        let L = lists.get(id); if (!L) lists.set(id, L = []);
        L.push(x, y, ew ? 1 : 0);
      }
    }
    for (const [id, m] of this.meshes) if (!lists.has(id)) m.count = 0;
    const M = this._m, Q = this._q, Pp = this._p;
    for (const [id, L] of lists) {
      const total = L.length / 3, n = Math.min(total, MAX_PER_TYPE), m = this.mesh(id, n), step = total / n;
      for (let k = 0; k < n; k++) {
        const j = Math.floor(k * step) * 3; // evenly thin out when a huge city exceeds the per-type cap
        const x = L[j], y = L[j + 1], ew = L[j + 2];
        // rotate around the tile centre: local (0..1) -> world
        const ang = ew ? Math.PI / 2 : 0;
        Q.setFromAxisAngle(this._up, ang);
        // with rotation about Y by +90°, local (lx, lz) -> (lz, -lx); offset so tile centre maps to tile centre
        if (ew) Pp.set(x, LAND_H, y + 1); else Pp.set(x, LAND_H, y);
        M.compose(Pp, Q, this._s);
        m.setMatrixAt(k, M);
      }
      m.count = n; m.instanceMatrix.needsUpdate = true;
    }
  }
  stats() { let inst = 0, tris = 0, calls = 0; for (const [id, m] of this.meshes) { if (!m.count) continue; calls++; inst += m.count; tris += m.count * m.geometry.attributes.position.count / 3; } return { calls, inst, tris }; }
  dispose() { for (const m of this.meshes.values()) { this.group.remove(m); m.dispose(); } this.meshes.clear(); for (const g of this.geos.values()) g.dispose(); this.geos.clear(); }
}
export const STREET_PLAN = PLAN;
void flagV; void nordicFlag; void lathe; void star; void pennants;
