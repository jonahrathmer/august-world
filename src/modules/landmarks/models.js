// Landmarks module — procedural base geometry (vertex coloured, merged into city chunks) for the
// landmark buildings. Shiny / textured / animated parts live in extras.js.
// All coordinates are footprint-local: x∈[0,w], z∈[0,h], y=0 = land surface. The "front" faces +z.
import { MODELS } from '../../render/models.js';

const R = (v, s) => { const x = Math.sin(v * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x); };

// windows on the +z face of a box: x0..x1, floors from y0, floor height fh
function frontWindows(g, x0, x1, z, y0, floors, fh, cols, { frame = 0xffffff, glass = 0x2b3d4f, lit = 0xffd59a, prob = 0.6, seed = 1, door = null } = {}) {
  const cw = (x1 - x0) / cols;
  for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
    if (door != null && f === 0 && c === door) continue;
    const cx = x0 + cw * (c + 0.5), cy = y0 + fh * (f + 0.55);
    g.quad(cx, cy, z + 0.004, cw * 0.56, fh * 0.58, 0, 1, frame);
    g.quad(cx, cy, z + 0.007, cw * 0.42, fh * 0.46, 0, 1, glass, R(seed * 31 + c, f) < prob ? lit : null);
  }
}

// ---------------------------------------------------------------- Statue of August: stepped plaza + granite plinth
MODELS.statue = (g) => {
  g.box(1, 0, 1, 1.98, 0.04, 1.98, 0xe9e1cf);
  // diagonal paving pattern
  for (let k = 0; k < 4; k++) g.box(1, 0.04, 1, 1.9, 0.004, 0.05, 0xd8ccb4, null, k * Math.PI / 4);
  g.box(1, 0.04, 1, 1.46, 0.07, 1.46, 0xd6ccb9);
  g.box(1, 0.11, 1, 1.24, 0.07, 1.24, 0xcbc0ab);
  g.box(1, 0.18, 1, 0.98, 0.05, 0.98, 0xb08a3a);            // bronze foot trim
  g.box(1, 0.23, 1, 0.9, 0.56, 0.9, 0x4a4744);              // dark granite plinth
  g.box(1, 0.79, 1, 0.98, 0.07, 0.98, 0xb08a3a);            // cap trim
  // hedges + flowers around the plaza edge
  for (const [x, z, sx, sz] of [[1, 0.1, 1.5, 0.12], [1, 1.9, 1.5, 0.12], [0.1, 1, 0.12, 1.5], [1.9, 1, 0.12, 1.5]]) {
    g.box(x, 0.04, z, sx, 0.1, sz, 0x3f7f3a);
  }
  for (let k = 0; k < 16; k++) {
    const t = k / 16 * Math.PI * 2;
    g.sphere(1 + Math.cos(t) * 0.86, 0.15, 1 + Math.sin(t) * 0.86, 0.035, [0xe84a5f, 0xffd166, 0xffffff, 0xf78fb3][k % 4]);
  }
  // lamp posts at the four corners
  for (const [x, z] of [[0.14, 0.14], [1.86, 0.14], [0.14, 1.86], [1.86, 1.86]]) {
    g.cyl(x, 0.04, z, 0.025, 0.035, 0.36, 6, 0x2b2b2b);
    g.box(x, 0.4, z, 0.08, 0.06, 0.08, 0x2b2b2b);
    g.box(x, 0.37, z, 0.06, 0.04, 0.06, 0xfff2cc, 0xffd27a);
  }
};

// ---------------------------------------------------------------- Little Copenhagen (Nyhavn), 4x2
const NYHAVN_COLS = [0xf0b93a, 0xc4493a, 0x3f78b0, 0xf3ead6, 0xe57f37, 0x8db7d6, 0xd8a74a, 0xb84a5e];
MODELS.nyhavn = (g) => {
  // quay + canal strip
  g.box(2, 0, 0.5, 4, 0.03, 1.0, 0x9c948a);
  g.box(2, 0, 1.05, 4, 0.07, 0.3, 0xa89f92);                // cobbled quay (raised)
  for (let k = 0; k < 20; k++) g.box(0.1 + k * 0.2, 0.07, 1.05, 0.006, 0.003, 0.28, 0x8f877c);
  g.box(2, 0, 1.22, 4, 0.08, 0.05, 0x77706a);               // quay wall cap
  g.box(2, 0, 1.6, 4, 0.012, 0.72, 0x1d4a5c);               // canal bed (dark) – water surface is an extra
  g.box(2, 0, 1.97, 4, 0.06, 0.06, 0x77706a);               // far canal edge
  // row of gabled canal houses
  let x = 0.04;
  for (let i = 0; i < 8; i++) {
    const w = 0.49, floors = 3 + ((i * 5) % 3 === 0 ? 1 : 0) + (i === 3 ? 1 : 0), fh = 0.2, hh = floors * fh + 0.06;
    const cx = x + w / 2, col = NYHAVN_COLS[i];
    g.box(cx, 0, 0.47, w - 0.01, hh, 0.78, col);
    g.box(cx, 0, 0.865, w - 0.01, 0.06, 0.01, 0x5a5048);                  // plinth
    frontWindows(g, x + 0.03, x + w - 0.03, 0.86, 0.04, floors, fh, 3, { seed: i + 3, prob: 0.55, door: 1 });
    g.quad(cx, 0.1, 0.866, 0.1, 0.16, 0, 1, [0x24452f, 0x5b3a22, 0x1f3550][i % 3]); // door
    g.box(cx, hh - 0.02, 0.47, w + 0.01, 0.03, 0.8, 0xfaf6ee);                 // white cornice
    const roof = i % 3 === 1 ? 0x3d4148 : 0x9a3d2a;
    if (i % 2 === 0) {
      g.gable(cx, hh, 0.47, w + 0.02, 0.84, 0.3, roof);                        // ridge along the quay
      g.box(cx, hh + 0.04, 0.84, 0.14, 0.12, 0.1, col);                        // dormer
      g.gable(cx, hh + 0.16, 0.84, 0.16, 0.12, 0.06, roof, Math.PI / 2);
      g.quad(cx, hh + 0.1, 0.892, 0.07, 0.06, 0, 1, 0x2b3d4f, R(i, 9) > 0.5 ? 0xffd59a : null);
    } else {
      // stepped Danish gable facing the canal
      g.box(cx, hh, 0.835, w - 0.01, 0.1, 0.05, col);
      g.box(cx, hh + 0.1, 0.835, w * 0.7, 0.1, 0.05, col);
      g.box(cx, hh + 0.2, 0.835, w * 0.4, 0.09, 0.05, col);
      g.gable(cx, hh, 0.47, 0.8, w + 0.02, 0.32, roof, Math.PI / 2);
      g.quad(cx, hh + 0.12, 0.866, 0.1, 0.09, 0, 1, 0x2b3d4f, R(i, 7) > 0.4 ? 0xffd59a : null);
    }
    g.box(x + 0.08, hh + 0.12, 0.3, 0.05, 0.16, 0.05, 0x7a4b3a);                // chimney
    x += w;
  }
  // café tables & parasols on the quay (hygge!)
  for (let k = 0; k < 7; k++) {
    const cx = 0.3 + k * 0.56;
    g.cyl(cx, 0.07, 1.02, 0.045, 0.045, 0.05, 8, 0xffffff);
    g.cyl(cx, 0.07, 1.02, 0.006, 0.006, 0.2, 4, 0xdddddd);
    g.cone(cx, 0.24, 1.02, 0.13, 0.06, 8, k % 2 ? 0xc8102e : 0xf4efe6);
    g.box(cx - 0.07, 0.07, 1.02, 0.03, 0.04, 0.03, 0x6b4a2b); g.box(cx + 0.07, 0.07, 1.02, 0.03, 0.04, 0.03, 0x6b4a2b);
  }
  for (let k = 0; k < 9; k++) g.cyl(0.2 + k * 0.45, 0.07, 1.19, 0.018, 0.022, 0.05, 6, 0x2b2b2b); // bollards
  // lantern posts
  for (let k = 0; k < 4; k++) { const cx = 0.55 + k * 1.0; g.cyl(cx, 0.07, 1.15, 0.01, 0.014, 0.34, 5, 0x222222); g.box(cx, 0.41, 1.15, 0.04, 0.05, 0.04, 0xfff0c8, 0xffcf7a); }
};

// ---------------------------------------------------------------- St. Angelina's Cathedral, 3x3
MODELS.cathedral = (g) => {
  const brick = 0xa8432e, brick2 = 0xb8513a, white = 0xf2ece0, stone = 0xe4dccb;
  g.box(1.5, 0, 1.5, 2.94, 0.06, 2.94, 0xd9d1c1);
  g.box(1.5, 0.06, 1.5, 2.5, 0.12, 2.5, stone);
  for (let k = 0; k < 4; k++) g.box(1.5, 0.06 + k * 0.03, 2.78 + k * -0.05, 0.9, 0.03, 0.12, stone); // steps
  // core block + gallery
  g.box(1.5, 0.18, 1.5, 1.5, 0.75, 1.5, brick);
  g.box(1.5, 0.9, 1.5, 1.56, 0.05, 1.56, white);
  g.box(1.5, 0.45, 1.5, 1.54, 0.03, 1.54, white);
  // big chapels on the four axes
  const big = [[1.5, 0.6], [1.5, 2.4], [0.6, 1.5], [2.4, 1.5]];
  for (const [x, z] of big) {
    g.cyl(x, 0.18, z, 0.36, 0.38, 0.92, 8, brick2);
    g.cyl(x, 0.5, z, 0.385, 0.385, 0.035, 8, white);
    g.cyl(x, 1.08, z, 0.4, 0.38, 0.06, 8, white);
    g.cyl(x, 1.14, z, 0.26, 0.28, 0.06, 8, stone);
    g.cyl(x, 1.2, z, 0.2, 0.2, 0.22, 8, brick);              // drum
    g.cyl(x, 1.4, z, 0.22, 0.22, 0.025, 8, white);
    // arched windows (lit at night)
    for (let a = 0; a < 8; a++) {
      const t = a / 8 * Math.PI * 2 + Math.PI / 8;
      const nx = Math.sin(t), nz = Math.cos(t);
      g.quad(x + nx * 0.372, 0.76, z + nz * 0.372, 0.09, 0.2, nx, nz, 0xf5efe0);
      g.quad(x + nx * 0.376, 0.76, z + nz * 0.376, 0.06, 0.16, nx, nz, 0x2c2a3a, R(x * 7 + z, a) < 0.65 ? 0xffc76a : null);
    }
  }
  // small chapels on the diagonals
  const small = [[0.72, 0.72], [2.28, 0.72], [0.72, 2.28], [2.28, 2.28]];
  for (const [x, z] of small) {
    g.cyl(x, 0.18, z, 0.22, 0.24, 0.72, 8, brick);
    g.cyl(x, 0.9, z, 0.25, 0.24, 0.04, 8, white);
    g.cyl(x, 0.94, z, 0.13, 0.14, 0.16, 8, brick2);
    g.cyl(x, 1.1, z, 0.15, 0.15, 0.02, 8, white);
  }
  // central tent tower
  g.cyl(1.5, 0.95, 1.5, 0.44, 0.48, 0.25, 8, white);
  g.cyl(1.5, 1.2, 1.5, 0.38, 0.4, 0.85, 8, brick2);
  for (let a = 0; a < 8; a++) {
    const t = a / 8 * Math.PI * 2 + Math.PI / 8; const nx = Math.sin(t), nz = Math.cos(t);
    g.quad(1.5 + nx * 0.385, 1.55, 1.5 + nz * 0.385, 0.1, 0.28, nx, nz, 0xf5efe0);
    g.quad(1.5 + nx * 0.39, 1.55, 1.5 + nz * 0.39, 0.065, 0.22, nx, nz, 0x2c2a3a, 0xffc76a);
  }
  g.cyl(1.5, 2.05, 1.5, 0.42, 0.42, 0.05, 8, white);
  g.cone(1.5, 2.1, 1.5, 0.4, 1.25, 8, 0xe9e1c4, Math.PI / 8);   // tent roof (ivory)
  g.cyl(1.5, 3.3, 1.5, 0.09, 0.1, 0.12, 8, 0xc9a24a);
  // portal
  g.box(1.5, 0.18, 2.62, 0.5, 0.55, 0.16, white);
  g.quad(1.5, 0.38, 2.705, 0.26, 0.36, 0, 1, 0x5b3320, 0xffb85c);
  g.gable(1.5, 0.73, 2.62, 0.16, 0.5, 0.16, brick, Math.PI / 2);
};

// ---------------------------------------------------------------- August's Beach Villa, 3x3 (coast)
MODELS.beach_villa = (g) => {
  const white = 0xf7f5f0, wood = 0x9b6b43, glass = 0x2f5f74;
  g.box(1.5, 0, 1.5, 2.96, 0.02, 2.96, 0x7fbf5a);               // lawn
  g.box(1.5, 0, 2.55, 2.96, 0.025, 0.85, 0xead7a6);             // private beach
  g.box(1.3, 0.02, 1.62, 2.5, 0.03, 0.82, 0xb98b5e);            // teak deck
  for (let k = 0; k < 25; k++) g.box(0.07 + k * 0.1, 0.05, 1.62, 0.004, 0.002, 0.8, 0x8f6a46);
  // ground floor volume (glass living room)
  g.box(1.05, 0.02, 0.68, 1.7, 0.42, 0.9, white);
  g.quad(1.05, 0.23, 1.134, 1.5, 0.34, 0, 1, glass, 0xffdca0);
  for (let k = 0; k < 6; k++) g.box(0.3 + k * 0.3, 0.02, 1.135, 0.02, 0.42, 0.01, 0xe8e4da);
  // upper cantilever (wood clad)
  g.box(1.45, 0.44, 0.62, 1.7, 0.34, 0.86, wood);
  for (let k = 0; k < 18; k++) g.box(0.62 + k * 0.095, 0.44, 1.055, 0.012, 0.34, 0.01, 0x7d5432);
  g.quad(1.45, 0.61, 1.064, 1.2, 0.24, 0, 1, glass, 0xffd59a);
  g.box(1.45, 0.78, 0.62, 1.8, 0.04, 0.96, white);              // roof slab overhang
  g.box(1.05, 0.42, 0.68, 1.76, 0.03, 0.96, white);             // first floor slab
  g.box(1.1, 0.82, 0.45, 0.5, 0.02, 0.35, 0x2a3440);            // rooftop solar
  // the nursery wing (pastel, round window) — for the future little Augusts
  g.box(2.55, 0.02, 0.7, 0.62, 0.36, 0.62, 0xf6dfe6);
  g.box(2.55, 0.38, 0.7, 0.68, 0.03, 0.68, white);
  g.cyl(2.55, 0.2, 1.015, 0.09, 0.09, 0.01, 14, 0xffffff);      // round window rim (in xz plane, visual dot)
  g.quad(2.55, 0.2, 1.013, 0.14, 0.14, 0, 1, 0x9fd3e8, 0xffe9b0);
  g.quad(2.38, 0.12, 1.012, 0.1, 0.2, 0, 1, 0x8ec5e6);           // baby-blue door
  // infinity pool basin (water surface is an extra)
  g.box(1.25, 0.02, 2.0, 2.1, 0.1, 0.06, white);                // far rim (glass edge sits on it)
  g.box(1.25, 0.02, 1.58, 2.1, 0.08, 0.04, white);
  g.box(0.22, 0.02, 1.79, 0.04, 0.08, 0.46, white);
  g.box(2.28, 0.02, 1.79, 0.04, 0.08, 0.46, white);
  g.box(1.25, 0.02, 1.79, 2.02, 0.03, 0.4, 0x1b7f9a);           // pool floor
  // sun loungers + parasol on the beach
  for (let k = 0; k < 3; k++) {
    const x = 0.6 + k * 0.42;
    g.box(x, 0.03, 2.45, 0.14, 0.04, 0.34, 0xffffff);
    g.box(x, 0.07, 2.33, 0.14, 0.08, 0.1, 0xffffff, null, 0);
  }
  g.cyl(1.93, 0.02, 2.45, 0.008, 0.008, 0.36, 4, 0xdddddd);
  g.cone(1.93, 0.33, 2.45, 0.24, 0.1, 10, 0xf2e8d5);
  // garden lights along the path
  for (let k = 0; k < 5; k++) g.box(2.7, 0.02, 1.3 + k * 0.32, 0.03, 0.08, 0.03, 0xfff3d6, 0xffcf80);
};

// ---------------------------------------------------------------- Carnaval Sambódromo, 4x2
MODELS.carnival = (g) => {
  const BR = [0x009c3b, 0xffdf00, 0x002776, 0xffffff, 0xff2d95];
  g.box(2, 0, 1, 4, 0.02, 2, 0xd8d0c2);
  // parade avenue with painted samba-school bands
  g.box(2, 0.02, 1, 4, 0.006, 0.74, 0xf0e6d6);
  for (let k = 0; k < 8; k++) g.box(0.25 + k * 0.5, 0.026, 1, 0.3, 0.002, 0.7, [0xffe9a8, 0xbfe8d0, 0xffd1e3, 0xcfe0ff][k % 4]);
  g.box(2, 0.027, 0.66, 4, 0.002, 0.03, 0xffdf00); g.box(2, 0.027, 1.34, 4, 0.002, 0.03, 0x009c3b);
  // grandstands, stepped away from the avenue on both sides
  for (const side of [-1, 1]) {
    for (let s = 0; s < 5; s++) {
      const z = 1 + side * (0.44 + s * 0.115), top = 0.06 + s * 0.07;
      g.box(2, 0, z, 3.5, top, 0.115, s % 2 ? 0xf4f1ea : 0xe9e4da);
      g.box(2, top, z, 3.5, 0.012, 0.105, BR[(s + (side > 0 ? 2 : 0)) % 5]);
      g.quad(2, top * 0.5, z - side * 0.0585, 3.5, top * 0.9, 0, -side, [0x009c3b, 0xffdf00, 0x002776, 0xff2d95, 0x00b3a4][s], null);
    }
    const zb = 1 + side * 0.99;
    g.box(2, 0, zb, 3.6, 0.42, 0.03, 0xf4f1ea);
    // outside mural: Brazilian green/yellow band with samba-school colour blocks
    const zo = zb + side * 0.0165;
    g.quad(2, 0.2, zo, 3.58, 0.26, 0, side, 0x009c3b);
    g.quad(2, 0.2, zo + side * 0.001, 3.58, 0.05, 0, side, 0xffdf00);
    for (let k = 0; k < 11; k++) g.quad(0.4 + k * 0.32, 0.2, zo + side * 0.002, 0.11, 0.11, 0, side, [0x002776, 0xff2d95, 0xffffff, 0x00b3a4][k % 4], k % 2 ? 0xff2d95 : null);
    // the crowd
    for (let k = 0; k < 64; k++) {
      const s = k % 5, cx = 0.32 + ((k * 37) % 64) / 64 * 3.36;
      const z = 1 + side * (0.44 + s * 0.115), h = 0.06 + s * 0.07 + 0.012;
      const c = [0xff3b6b, 0xffd23f, 0x2ec4b6, 0xffffff, 0x9b5de5, 0xff8c42, 0x00bb5e][(k * 3 + (side > 0 ? 2 : 0)) % 7];
      g.box(cx, h, z, 0.04, 0.065, 0.035, c);
      g.sphere(cx, h + 0.085, z, 0.021, [0x8a5a3c, 0xc68e5a, 0x5a3a26, 0xe0b48a][k % 4]);
    }
    // slim canopy over the top rows + poles
    g.box(2, 0.6, 1 + side * 0.9, 3.6, 0.02, 0.22, 0xffffff);
    for (let k = 0; k < 6; k++) g.cyl(0.25 + k * 0.7, 0, 1 + side * 0.985, 0.016, 0.016, 0.6, 5, 0xd0d0d0);
    // end towers
    for (const x of [0.12, 3.88]) { g.box(x, 0, 1 + side * 0.72, 0.22, 0.5, 0.56, 0xffffff); g.box(x, 0.5, 1 + side * 0.72, 0.24, 0.04, 0.58, BR[side > 0 ? 0 : 1]); }
  }
  // Apoteose arch pillars at the end of the avenue
  g.box(3.78, 0, 0.62, 0.09, 1.05, 0.09, 0xffffff);
  g.box(3.78, 0, 1.38, 0.09, 1.05, 0.09, 0xffffff);
};

// ---------------------------------------------------------------- Wat Freedom, 3x3 Thai temple
MODELS.temple = (g) => {
  const white = 0xf6f3ec, red = 0xb3261e, gold = 0xd9a520, green = 0x1d6b45;
  g.box(1.5, 0, 1.5, 2.96, 0.04, 2.96, 0xd8d0bf);
  g.box(1.5, 0.04, 1.4, 2.5, 0.14, 2.4, white);                 // terrace
  g.box(1.5, 0.04, 1.4, 2.54, 0.03, 2.44, red);
  for (let k = 0; k < 4; k++) g.box(1.2, 0.04 + k * 0.035, 2.66 + k * -0.05, 0.6, 0.035, 0.12, white); // stairs
  // naga balustrades
  for (const x of [0.86, 1.54]) { g.box(x, 0.04, 2.6, 0.05, 0.12, 0.32, gold); g.cone(x, 0.16, 2.75, 0.04, 0.14, 6, green); }
  // ubosot hall (front faces +z)
  const hx = 1.2, hz = 1.4, hw = 1.1, hd = 1.6;
  g.box(hx, 0.18, hz, hw, 0.6, hd, white);
  for (let k = 0; k < 6; k++) {                                // colonnade
    const z = hz - hd / 2 + 0.1 + k * (hd - 0.2) / 5;
    g.box(hx - hw / 2 - 0.08, 0.18, z, 0.06, 0.6, 0.06, white);
    g.box(hx + hw / 2 + 0.08, 0.18, z, 0.06, 0.6, 0.06, white);
    g.box(hx - hw / 2 - 0.08, 0.7, z, 0.08, 0.05, 0.08, gold); g.box(hx + hw / 2 + 0.08, 0.7, z, 0.08, 0.05, 0.08, gold);
  }
  // golden doors & windows
  g.quad(hx, 0.4, hz + hd / 2 + 0.004, 0.3, 0.42, 0, 1, gold, 0xffc860);
  for (let k = 0; k < 4; k++) {
    const z = hz - hd / 2 + 0.25 + k * 0.38;
    g.quad(hx + hw / 2 + 0.004, 0.46, z, 0.14, 0.22, 1, 0, gold, R(k, 3) < 0.7 ? 0xffc860 : null);
    g.quad(hx - hw / 2 - 0.004, 0.46, z, 0.14, 0.22, -1, 0, gold, R(k, 5) < 0.7 ? 0xffc860 : null);
  }
  // tiered roofs (ridge along z), red with green borders and gold eaves
  const tiers = [[0.76, 1.95, 1.5, 0.5, green], [0.84, 1.8, 1.36, 0.52, red], [0.98, 1.55, 1.12, 0.5, red], [1.14, 1.2, 0.86, 0.44, red]];
  for (const [y, len, wid, h, col] of tiers) {
    g.gable(hx, y, hz, len, wid, h, col, Math.PI / 2);
    g.box(hx - wid / 2, y - 0.02, hz, 0.03, 0.03, len, gold);
    g.box(hx + wid / 2, y - 0.02, hz, 0.03, 0.03, len, gold);
  }
  // gilded gable pediments front & back
  for (const s of [1, -1]) g.gable(hx, 0.8, hz + s * 0.985, 0.02, 1.16, 0.44, gold, Math.PI / 2);
  // chedi plinth (back right)
  g.box(2.35, 0.18, 0.75, 0.9, 0.1, 0.9, white);
  g.box(2.35, 0.28, 0.75, 0.74, 0.1, 0.74, white);
  g.box(2.35, 0.38, 0.75, 0.6, 0.06, 0.6, gold);
  // bodhi tree (front right)
  g.cyl(2.4, 0.18, 2.25, 0.05, 0.08, 0.5, 6, 0x6b4a2b);
  g.sphere(2.4, 0.85, 2.25, 0.38, 0x3f8f3a); g.sphere(2.2, 0.72, 2.15, 0.25, 0x4c9f40); g.sphere(2.6, 0.75, 2.35, 0.24, 0x3a8a37);
  g.box(2.4, 0.18, 2.25, 0.5, 0.06, 0.5, white);
  // lantern posts around the terrace
  for (const [x, z] of [[0.35, 0.3], [2.65, 1.5], [0.35, 2.5], [0.35, 1.4]]) {
    g.cyl(x, 0.18, z, 0.012, 0.016, 0.3, 5, 0x3a2a1a);
    g.box(x, 0.46, z, 0.05, 0.07, 0.05, 0xffd27a, 0xffa53d);
  }
};
