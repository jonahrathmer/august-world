// Procedural building models. Each model fn draws into a GB in footprint-local coords.
// fn(g, b) where b = { w, h, level, variant, rot }  (w,h in tiles)
import { GB } from './geo.js';

const WALLS = [0xf5f1e8, 0xf2e6d0, 0xe8d5b5, 0xffffff, 0xf0e0d0, 0xd9e8e2, 0xf6e3c6, 0xe3ecf2];
const ROOFS = [0xb5562f, 0xa0442a, 0x8c3b2a, 0x5a6470, 0x3f4a56, 0xc76a3a];
const GLASS = [0x2a4f6e, 0x2f5f7a, 0x35586e, 0x3a6d8a, 0x264861];
const ACCENT = [0x1e8c7e, 0xe8b931, 0xd9534f, 0x3d7dd8, 0x8e44ad, 0xf39c12];
const pick = (arr, v, s = 0) => arr[(v + s * 7) % arr.length];
const R = (v, s) => { let x = Math.sin(v * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x); };

export const MODELS = {};

// Zone-building style decorators (districts / cultures). Modules register:
//   ZONE_STYLES[styleId] = { palette?: {walls:[hex..], roofs:[hex..], accent:[hex..]}, decorate?(gb, opts, kind) }
// opts = {w,h,level,variant,rot:0,style}; kind = 'res'|'com'|'ind'. decorate adds extra geometry (lanterns, signs,
// onion domes, awnings...) in footprint-local coords (0..w, 0..h), after the base model is built.
export const ZONE_STYLES = {};

// ---------- RESIDENTIAL ----------
MODELS.res = (g, b) => {
  const v = b.variant;
  if (b.level === 1) {
    const wall = pick(WALLS, v), roof = pick(ROOFS, v, 1);
    const style = v % 3;
    if (style === 0) { // gable house
      g.box(0.5, 0, 0.45, 0.6, 0.32, 0.5, wall);
      g.gable(0.5, 0.32, 0.45, 0.66, 0.58, 0.22, roof);
      g.box(0.5, 0, 0.71, 0.14, 0.22, 0.02, 0x6b4a2b);
      g.quad(0.32, 0.18, 0.705, 0.12, 0.1, 0, 1, 0x35586e, 0xffcf80);
      g.quad(0.68, 0.18, 0.705, 0.12, 0.1, 0, 1, 0x35586e, R(v, 2) > 0.4 ? 0xffcf80 : null);
    } else if (style === 1) { // modern flat villa with pool
      g.box(0.38, 0, 0.42, 0.56, 0.3, 0.5, wall);
      g.box(0.48, 0.3, 0.38, 0.44, 0.22, 0.4, pick(WALLS, v, 3));
      g.box(0.38, 0.3, 0.42, 0.62, 0.03, 0.56, 0x444444);
      g.quad(0.48, 0.41, 0.585, 0.36, 0.14, 0, 1, 0x2f5f7a, 0xffd38a);
      g.quad(0.38, 0.15, 0.675, 0.4, 0.16, 0, 1, 0x2f5f7a, R(v, 3) > 0.3 ? 0xffd38a : null);
      g.box(0.82, 0, 0.5, 0.26, 0.03, 0.6, 0xdddddd);
      g.box(0.82, 0.03, 0.5, 0.2, 0.005, 0.52, 0x3ec7e0, 0x2266aa);
    } else { // thai style raised house
      for (const [x, z] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) g.box(x, 0, z, 0.05, 0.14, 0.05, 0x6b4a2b);
      g.box(0.5, 0.14, 0.5, 0.6, 0.24, 0.6, 0xc49a6c);
      g.pyramid(0.5, 0.38, 0.5, 0.8, 0.8, 0.3, roof);
      g.quad(0.5, 0.26, 0.805, 0.2, 0.1, 0, 1, 0x3a2a1a, 0xffbf60);
    }
    if (R(v, 5) > 0.5) { g.cyl(0.12, 0, 0.12, 0.02, 0.03, 0.5, 5, 0x8a6a42); g.cone(0.12, 0.45, 0.12, 0.2, 0.12, 6, 0x4caf3f); }
  } else if (b.level === 2) {
    const wall = pick(WALLS, v), floors = 4 + (v % 3);
    const fh = 0.16, hgt = floors * fh;
    g.box(0.5, 0, 0.5, 0.78, hgt, 0.72, wall);
    g.windows(0.5, 0, 0.5, 0.78, 0.72, floors, fh, { cols: 4, colsZ: 3, glass: pick(GLASS, v), litProb: 0.5, seed: v, winW: 0.55 });
    // balconies
    for (let f = 1; f < floors; f++) g.box(0.5, f * fh, 0.88, 0.7, 0.02, 0.08, 0xffffff);
    g.box(0.5, hgt, 0.5, 0.82, 0.04, 0.76, 0x666666);
    if (v % 2) { g.box(0.3, hgt + 0.04, 0.3, 0.2, 0.1, 0.2, 0x999999); }
    else { g.box(0.5, hgt + 0.04, 0.5, 0.5, 0.01, 0.4, 0x5cb85c); }
  } else {
    const floors = 14 + (v % 12), fh = 0.16, hgt = floors * fh;
    const wall = pick([0xf2f2f2, 0xe9e4da, 0xd5dde3, 0xffffff], v);
    const s = 0.62 + (v % 3) * 0.05;
    g.box(0.5, 0, 0.5, s, hgt, s, wall);
    g.windows(0.5, 0, 0.5, s, s, floors, fh, { cols: 4, colsZ: 4, glass: pick(GLASS, v, 2), litProb: 0.45, seed: v * 3, band: v % 2 === 0 });
    // stepped crown
    g.box(0.5, hgt, 0.5, s * 0.8, 0.2, s * 0.8, wall);
    g.box(0.5, hgt + 0.2, 0.5, s * 0.5, 0.18, s * 0.5, 0x888888);
    if (v % 3 === 0) g.box(0.5, hgt + 0.2, 0.5, s * 0.55, 0.012, s * 0.55, 0x3ec7e0, 0x1e88c8); // rooftop pool
    g.box(0.5, 0, 0.5, s + 0.12, 0.14, s + 0.12, pick(ACCENT, v));
  }
};

// ---------- COMMERCIAL ----------
MODELS.com = (g, b) => {
  const v = b.variant;
  if (b.level === 1) {
    const wall = pick(WALLS, v, 4), acc = pick(ACCENT, v);
    g.box(0.5, 0, 0.45, 0.8, 0.36, 0.6, wall);
    g.quad(0.5, 0.13, 0.755, 0.7, 0.2, 0, 1, 0x3a6d8a, 0xfff0c0);
    // awning
    g.box(0.5, 0.26, 0.82, 0.82, 0.03, 0.14, acc);
    // sign
    g.box(0.5, 0.36, 0.72, 0.5, 0.1, 0.03, 0x222222);
    g.quad(0.5, 0.41, 0.737, 0.44, 0.07, 0, 1, acc, acc, 1);
    g.box(0.5, 0.36, 0.45, 0.84, 0.03, 0.64, 0x777777);
  } else if (b.level === 2) {
    const floors = 5 + (v % 4), fh = 0.18, hgt = floors * fh;
    g.box(0.5, 0, 0.5, 0.8, hgt, 0.8, pick([0xdfe6ea, 0xcfd8dc, 0xeeeeee, 0xd6c9b5], v));
    g.windows(0.5, 0, 0.5, 0.8, 0.8, floors, fh, { glass: pick(GLASS, v), lit: 0xe8f4ff, litProb: 0.6, seed: v, band: true });
    g.box(0.5, 0, 0.5, 0.84, 0.2, 0.84, pick(ACCENT, v, 2));
    g.box(0.5, hgt, 0.5, 0.6, 0.12, 0.6, 0x666666);
    g.box(0.5, hgt + 0.12, 0.5, 0.3, 0.04, 0.3, 0x444444, 0xff3030, 0, 1);
  } else {
    const floors = 22 + (v % 18), fh = 0.17, hgt = floors * fh;
    const st = v % 3;
    const glass = pick([0x4d7ea8, 0x3a6d8a, 0x5c8fb0, 0x2b5a7d, 0x6a8fa8], v);
    if (st === 0) {
      g.box(0.5, 0, 0.5, 0.8, hgt * 0.6, 0.8, glass);
      g.windows(0.5, 0, 0.5, 0.8, 0.8, Math.floor(floors * 0.6), fh, { glass: 0x1f3c55, lit: 0xdff0ff, litProb: 0.6, seed: v, band: true, winH: 0.35 });
      g.box(0.5, hgt * 0.6, 0.5, 0.6, hgt * 0.3, 0.6, glass);
      g.windows(0.5, hgt * 0.6, 0.5, 0.6, 0.6, Math.floor(floors * 0.3), fh, { glass: 0x1f3c55, lit: 0xdff0ff, litProb: 0.6, seed: v + 1, band: true, winH: 0.35 });
      g.box(0.5, hgt * 0.9, 0.5, 0.36, hgt * 0.1, 0.36, glass);
      g.cyl(0.5, hgt, 0.5, 0.01, 0.03, 0.9, 4, 0xcccccc);
      g.sphere(0.5, hgt + 0.9, 0.5, 0.03, 0xff0000, 0xff2020, 1);
    } else if (st === 1) {
      g.cyl(0.5, 0, 0.5, 0.36, 0.4, hgt, 12, glass);
      for (let f = 0; f < floors; f += 1) g.cyl(0.5, f * fh, 0.5, 0.405, 0.405, 0.02, 12, 0xdddddd, R(v, f) > 0.4 ? 0xcfe6ff : null);
      g.cone(0.5, hgt, 0.5, 0.36, 0.6, 12, 0xbfc7cf);
    } else {
      g.box(0.5, 0, 0.5, 0.78, hgt, 0.78, 0x23313f);
      g.windows(0.5, 0, 0.5, 0.78, 0.78, floors, fh, { cols: 5, colsZ: 5, glass: 0x34495e, lit: 0xfff1d0, litProb: 0.55, seed: v * 7 });
      g.box(0.5, hgt, 0.5, 0.5, 0.3, 0.5, 0x2c3e50);
      g.box(0.5, hgt + 0.3, 0.5, 0.52, 0.06, 0.52, pick(ACCENT, v), pick(ACCENT, v), 0, 1);
    }
  }
};

// ---------- INDUSTRIAL ----------
MODELS.ind = (g, b) => {
  const v = b.variant;
  if (b.level === 1) {
    const c = pick([0xb0a89a, 0x9fa8a3, 0xc2b8a3, 0x8f9aa0], v);
    g.box(0.5, 0, 0.5, 0.84, 0.3, 0.7, c);
    for (let k = 0; k < 3; k++) g.gable(0.5, 0.3, 0.27 + k * 0.23, 0.84, 0.23, 0.1, 0x7a8288);
    g.box(0.2, 0, 0.86, 0.2, 0.18, 0.02, 0x555555);
    if (v % 2) { g.box(0.8, 0, 0.9, 0.24, 0.12, 0.12, pick(ACCENT, v)); }
  } else if (b.level === 2) {
    g.box(0.45, 0, 0.5, 0.7, 0.42, 0.8, 0xa9a39a);
    g.windows(0.45, 0, 0.5, 0.7, 0.8, 2, 0.2, { cols: 5, colsZ: 6, glass: 0x334455, lit: 0xffe2a0, litProb: 0.7, seed: v });
    g.cyl(0.85, 0, 0.25, 0.06, 0.08, 1.2, 8, 0x8a5a44);
    g.cyl(0.85, 1.1, 0.25, 0.065, 0.065, 0.06, 8, 0xffffff);
    g.cyl(0.85, 0, 0.7, 0.14, 0.14, 0.4, 10, 0xd0d0d0);
  } else {
    // high-tech: data center / chip fab
    g.box(0.5, 0, 0.5, 0.86, 0.5, 0.86, 0x2b2f36);
    for (let k = 0; k < 6; k++) g.quad(0.5, 0.06 + k * 0.07, 0.935, 0.8, 0.02, 0, 1, 0x112233, 0x33aaff, 1);
    for (let k = 0; k < 4; k++) g.box(0.2 + k * 0.2, 0.5, 0.5, 0.1, 0.08, 0.6, 0x888888);
    g.box(0.5, 0.5, 0.5, 0.86, 0.01, 0.86, 0x3a3f47);
  }
};

// ---------- POWER ----------
MODELS.solar = (g, b) => {
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
    const x = 0.35 + c * 0.65, z = 0.3 + r * 0.46;
    g.box(x, 0, z, 0.04, 0.12, 0.04, 0x888888);
    const p = g.box(x, 0.12, z, 0.55, 0.02, 0.32, 0x1a3a6b, null);
  }
  g.box(1, 0, 1.92, 1.9, 0.02, 0.06, 0xaaaaaa);
};
MODELS.wind = (g) => {
  g.cyl(0.5, 0, 0.5, 0.03, 0.06, 1.8, 8, 0xf4f4f4);
  g.box(0.5, 1.78, 0.5, 0.1, 0.08, 0.2, 0xeeeeee);
  g.sphere(0.5, 1.84, 0.5, 0.015, 0xff0000, 0xff2020, 1);
  g.box(0.5, 0, 0.5, 0.3, 0.04, 0.3, 0xbbbbbb);
};
MODELS.gas = (g, b) => {
  g.box(1.1, 0, 1.6, 1.8, 0.6, 1.0, 0x9aa1a8);
  g.windows(1.1, 0, 1.6, 1.8, 1.0, 2, 0.28, { cols: 9, colsZ: 5, glass: 0x334455, lit: 0xffe2a0, litProb: 0.6, seed: 4 });
  g.cyl(0.5, 0, 0.6, 0.22, 0.32, 1.4, 14, 0xd8d8d8);
  g.cyl(1.2, 0, 0.6, 0.22, 0.32, 1.4, 14, 0xd8d8d8);
  g.cyl(2.4, 0, 0.6, 0.08, 0.1, 2.4, 8, 0xb34a3a);
  g.cyl(2.4, 2.2, 0.6, 0.085, 0.085, 0.1, 8, 0xffffff);
  g.sphere(2.4, 2.45, 0.6, 0.03, 0xff0000, 0xff2020, 1);
  g.box(2.3, 0, 2.2, 0.8, 0.3, 1.2, 0x7c858c);
};
MODELS.nuclear = (g) => {
  g.cyl(1.0, 0, 1.0, 0.55, 0.85, 2.6, 20, 0xe8e8e8);
  g.cyl(1.0, 2.6, 1.0, 0.58, 0.58, 0.08, 20, 0xcfcfcf);
  g.halfSphere(2.9, 0, 1.0, 0.7, 0xdfe6ea);
  g.box(2.0, 0, 3.0, 3.4, 0.6, 1.4, 0xb8c2c8);
  g.windows(2.0, 0, 3.0, 3.4, 1.4, 2, 0.28, { cols: 14, colsZ: 6, glass: 0x334455, lit: 0xdff6ff, litProb: 0.7, seed: 8 });
  g.box(2.0, 0.6, 3.0, 3.4, 0.03, 1.4, 0x5c6b73);
  g.cyl(3.4, 0, 3.4, 0.05, 0.05, 0.6, 6, 0x999999);
  g.quad(2.0, 0.35, 3.705, 1.6, 0.08, 0, 1, 0x00ffcc, 0x00ffcc, 1);
};

// ---------- WATER ----------
MODELS.watertower = (g) => {
  for (const [x, z] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) g.cyl(x, 0, z, 0.025, 0.035, 0.9, 5, 0x8a8f94);
  g.cyl(0.5, 0.9, 0.5, 0.3, 0.22, 0.4, 14, 0x5fb4e0);
  g.cone(0.5, 1.3, 0.5, 0.3, 0.16, 14, 0x3d8fc0);
  g.cyl(0.5, 1.05, 0.5, 0.305, 0.305, 0.06, 14, 0xffffff);
};
MODELS.desal = (g) => {
  g.box(1.5, 0, 0.8, 2.6, 0.5, 1.2, 0xdde4e8);
  g.windows(1.5, 0, 0.8, 2.6, 1.2, 1, 0.4, { cols: 10, colsZ: 4, glass: 0x335566, lit: 0xcff2ff, litProb: 0.7, seed: 6 });
  for (let k = 0; k < 4; k++) g.cyl(0.5 + k * 0.65, 0, 2.2, 0.26, 0.26, 0.5, 14, 0x9cc9e0);
  for (let k = 0; k < 4; k++) g.cyl(0.5 + k * 0.65, 0.5, 2.2, 0.27, 0.27, 0.04, 14, 0xffffff);
};

// ---------- SERVICES ----------
function civic(g, w, h, color, accent, floors, signColor) {
  g.box(w / 2, 0, h / 2, w - 0.3, floors * 0.22, h - 0.4, color);
  g.windows(w / 2, 0, h / 2, w - 0.3, h - 0.4, floors, 0.22, { glass: 0x2f5f7a, lit: 0xfff3d6, litProb: 0.75, seed: w * 13 + floors });
  g.box(w / 2, floors * 0.22, h / 2, w - 0.24, 0.05, h - 0.34, accent);
  g.box(w / 2, 0, h - 0.18, w * 0.5, 0.12, 0.08, accent);
  if (signColor) g.box(w / 2, floors * 0.22 - 0.12, h - 0.19, 0.4, 0.1, 0.02, signColor, signColor, 0, 1);
}
MODELS.security = (g) => { civic(g, 2, 2, 0x34495e, 0x2c3e50, 2, 0x3498db); g.cyl(1.6, 0.44, 0.6, 0.01, 0.01, 0.5, 4, 0xcccccc); g.box(1.66, 0.85, 0.6, 0.12, 0.08, 0.01, 0xe8b931); };
MODELS.fire = (g) => { civic(g, 2, 2, 0xc0392b, 0xffffff, 2, 0xff5533); for (let k = 0; k < 3; k++) g.quad(0.5 + k * 0.5, 0.15, 1.805, 0.36, 0.28, 0, 1, 0x444444); g.box(1.7, 0, 0.5, 0.25, 1.0, 0.25, 0xa93226); };
MODELS.clinic = (g) => { civic(g, 2, 2, 0xf4f8fb, 0x16a085, 2, null); g.box(1, 0.44, 1.81, 0.3, 0.08, 0.02, 0xe74c3c, 0xff3b3b, 0, 1); g.box(1, 0.36, 1.81, 0.08, 0.24, 0.02, 0xe74c3c, 0xff3b3b, 0, 1); };
MODELS.hospital = (g) => {
  g.box(1.5, 0, 1.3, 2.4, 1.3, 1.6, 0xf4f8fb);
  g.windows(1.5, 0, 1.3, 2.4, 1.6, 6, 0.21, { glass: 0x3a6d8a, lit: 0xe8faff, litProb: 0.8, seed: 22, band: true });
  g.box(1.5, 1.3, 1.3, 1.0, 0.04, 1.0, 0x16a085);
  g.cyl(1.5, 1.34, 1.3, 0.35, 0.35, 0.01, 16, 0x666666); 
  g.box(1.5, 1.35, 1.3, 0.3, 0.01, 0.08, 0xffffff); g.box(1.5, 1.35, 1.3, 0.08, 0.01, 0.3, 0xffffff);
  g.box(1.5, 0.9, 2.11, 0.36, 0.1, 0.02, 0xe74c3c, 0xff3b3b, 0, 1); g.box(1.5, 0.86, 2.11, 0.1, 0.3, 0.02, 0xe74c3c, 0xff3b3b, 0, 1);
  g.box(1.5, 0, 2.5, 2.4, 0.02, 0.6, 0x555555);
};
MODELS.school = (g) => { civic(g, 2, 2, 0xe6b35a, 0xc0392b, 2, null); g.flat(1, 0.01, 0.35, 1.5, 0.5, 0x4caf50); g.cyl(0.25, 0, 0.3, 0.01, 0.01, 0.6, 4, 0xdddddd); g.box(0.33, 0.5, 0.3, 0.16, 0.1, 0.005, 0xe8b931); };
MODELS.university = (g) => {
  g.box(2, 0, 1.2, 3.4, 0.7, 1.4, 0xf0e6d2);
  g.windows(2, 0, 1.2, 3.4, 1.4, 3, 0.22, { glass: 0x2f5f7a, lit: 0xfff3d6, litProb: 0.7, seed: 31 });
  for (let k = 0; k < 8; k++) g.cyl(0.6 + k * 0.4, 0, 2.0, 0.05, 0.05, 0.7, 8, 0xffffff);
  g.box(2, 0.7, 1.5, 3.4, 0.08, 2.0, 0xe0d6c2);
  g.gable(2, 0.78, 1.5, 3.4, 2.0, 0.35, 0x8c3b2a);
  g.halfSphere(2, 1.1, 1.2, 0.45, 0xe8b931);
  g.flat(2, 0.01, 3.2, 3.6, 1.2, 0x5cb85c);
};

// ---------- LEISURE ----------
MODELS.park = (g, b) => {
  g.flat(0.5, 0.005, 0.5, 0.96, 0.96, 0x63b84a);
  g.box(0.5, 0, 0.5, 0.9, 0.012, 0.12, 0xd9c9a3); g.box(0.5, 0, 0.5, 0.12, 0.012, 0.9, 0xd9c9a3);
  for (const [x, z] of [[0.2, 0.2], [0.8, 0.8], [0.2, 0.8]]) { g.cyl(x, 0, z, 0.02, 0.03, 0.55, 5, 0x8a6a42); g.cone(x, 0.5, z, 0.22, 0.12, 7, 0x3f9f3f); }
  g.sphere(0.8, 0.12, 0.2, 0.12, 0x3f8f35);
  g.cyl(0.62, 0, 0.62, 0.008, 0.008, 0.22, 4, 0x333333); g.sphere(0.62, 0.23, 0.62, 0.02, 0xffffcc, 0xffe7a0);
};
MODELS.plaza = (g) => {
  g.flat(1, 0.006, 1, 1.96, 1.96, 0xe6dcc8);
  g.cyl(1, 0, 1, 0.5, 0.55, 0.1, 20, 0xcfc6b5);
  g.cyl(1, 0.1, 1, 0.45, 0.45, 0.005, 20, 0x48c9e8, 0x2a8ac8);
  g.cyl(1, 0, 1, 0.06, 0.08, 0.45, 8, 0xdddddd); g.sphere(1, 0.5, 1, 0.1, 0x8fd6f0, 0x66ccff);
  for (const [x, z] of [[0.25, 0.25], [1.75, 0.25], [0.25, 1.75], [1.75, 1.75]]) { g.cyl(x, 0, z, 0.02, 0.03, 0.6, 5, 0x8a6a42); g.cone(x, 0.55, z, 0.24, 0.12, 7, 0x4caf3f); }
  for (const [x, z] of [[1, 0.2], [1, 1.8], [0.2, 1], [1.8, 1]]) { g.cyl(x, 0, z, 0.01, 0.01, 0.3, 4, 0x222222); g.sphere(x, 0.31, z, 0.03, 0xffffee, 0xffe7a0); }
};
MODELS.beachclub = (g) => {
  g.box(1, 0, 1, 1.9, 0.05, 1.9, 0xc8a070);
  g.box(0.7, 0.05, 0.7, 1.0, 0.3, 0.8, 0xf5f1e8);
  g.pyramid(0.7, 0.35, 0.7, 1.3, 1.1, 0.35, 0xd8b56a);
  for (let k = 0; k < 4; k++) { const x = 0.25 + k * 0.45; g.cyl(x, 0.05, 1.7, 0.01, 0.01, 0.25, 4, 0xffffff); g.cone(x, 0.27, 1.7, 0.18, 0.08, 8, pick(ACCENT, k)); }
  g.box(1.5, 0.05, 0.6, 0.5, 0.01, 0.6, 0x3ec7e0, 0x2a9ad8);
  for (let k = 0; k < 6; k++) g.sphere(0.2 + k * 0.3, 0.42, 1.25, 0.025, 0xffffff, pick([0xff4fd8, 0x4fd8ff, 0xffe04f], k), 1);
};
MODELS.cafe = (g, b) => {
  g.box(0.5, 0, 0.42, 0.7, 0.3, 0.55, 0x2b2b2b);
  g.quad(0.5, 0.13, 0.697, 0.6, 0.18, 0, 1, 0x6b4a2b, 0xffc070);
  g.box(0.5, 0.26, 0.76, 0.74, 0.02, 0.14, 0xe8b931);
  g.box(0.5, 0.3, 0.42, 0.4, 0.08, 0.03, 0xffffff, 0xfff0d0, 0, 1);
  for (const x of [0.25, 0.75]) { g.cyl(x, 0, 0.88, 0.05, 0.05, 0.12, 8, 0x8a6a42); g.cyl(x, 0.12, 0.88, 0.01, 0.01, 0.18, 4, 0xffffff); g.cone(x, 0.28, 0.88, 0.14, 0.06, 8, 0xffffff); }
};
MODELS.stadium = (g) => {
  g.cyl(2, 0, 2, 1.8, 1.9, 0.7, 28, 0xe5e8ea);
  g.cyl(2, 0.7, 2, 1.85, 1.8, 0.1, 28, 0xd9534f);
  g.cyl(2, 0.02, 2, 1.3, 1.3, 0.69, 28, 0x9aa1a8);
  g.box(2, 0.05, 2, 0.8, 0.1, 0.8, 0x2255cc);
  g.box(2, 0.15, 2, 0.7, 0.01, 0.7, 0xffffff);
  for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + 0.78; g.cyl(2 + Math.cos(a) * 1.85, 0, 2 + Math.sin(a) * 1.85, 0.03, 0.03, 1.5, 4, 0xbbbbbb); g.box(2 + Math.cos(a) * 1.85, 1.5, 2 + Math.sin(a) * 1.85, 0.3, 0.12, 0.05, 0xffffff, 0xffffee, a, 0); }
};
MODELS.marina = (g) => {
  g.box(1.5, 0, 0.5, 2.6, 0.25, 0.8, 0xf2f2f2);
  g.windows(1.5, 0, 0.5, 2.6, 0.8, 1, 0.22, { glass: 0x3a6d8a, lit: 0xfff0c0, litProb: 0.8, seed: 41, band: true });
  g.box(1.5, 0.25, 0.5, 2.7, 0.03, 0.9, 0x1e8c7e);
  for (let k = 0; k < 3; k++) g.box(0.5 + k * 1.0, -0.05, 2.0, 0.12, 0.08, 1.9, 0xc8a070);
  g.box(1.5, -0.05, 1.1, 2.8, 0.08, 0.12, 0xc8a070);
};
MODELS.casino = (g) => {
  g.box(1.5, 0, 1.3, 2.6, 0.5, 1.8, 0x1a1a2e);
  g.box(1.5, 0.5, 1.3, 1.6, 1.4, 1.0, 0x16213e);
  g.windows(1.5, 0.5, 1.3, 1.6, 1.0, 7, 0.2, { glass: 0x2a2a4a, lit: 0xffd700, litProb: 0.7, seed: 51 });
  g.box(1.5, 1.9, 1.3, 1.7, 0.1, 1.1, 0xe8b931, 0xffc400, 0, 1);
  g.box(1.5, 0.35, 2.21, 2.2, 0.18, 0.02, 0xff2d75, 0xff2d75, 0, 1);
  g.cyl(1.5, 0, 2.6, 0.3, 0.35, 0.08, 16, 0xcfc6b5); g.cyl(1.5, 0.08, 2.6, 0.28, 0.28, 0.005, 16, 0x48c9e8, 0x48c9e8, 1);
};

// ---------- ECONOMY ----------
MODELS.coworking = (g) => {
  g.box(1, 0, 1, 1.5, 0.9, 1.4, 0xf5f1e8);
  g.windows(1, 0, 1, 1.5, 1.4, 4, 0.22, { glass: 0x3a6d8a, lit: 0xe8f4ff, litProb: 0.85, seed: 61, band: true });
  g.box(1, 0.9, 1, 1.5, 0.02, 1.4, 0x5cb85c);
  for (let k = 0; k < 4; k++) { g.cone(0.45 + k * 0.36, 0.92, 0.6, 0.1, 0.18, 6, 0x3f9f3f); }
  g.box(1, 0.62, 1.71, 0.8, 0.12, 0.02, 0x1e8c7e, 0x1ee8c8, 0, 1);
};
MODELS.btcmine = (g) => {
  for (let k = 0; k < 3; k++) {
    g.box(0.5 + k * 1.0, 0, 1.5, 0.8, 0.5, 2.6, 0x2c2f33);
    for (let r = 0; r < 8; r++) g.quad(0.5 + k * 1.0 + 0.405, 0.25, 0.4 + r * 0.31, 0.01, 0.3, 1, 0, 0x111111, 0xf7931a, 1);
  }
  g.cyl(1.5, 0.5, 1.5, 0.35, 0.35, 0.05, 16, 0xf7931a, 0xf7931a, 1);
};
MODELS.seaport = (g) => {
  g.box(2, 0, 2, 3.9, 0.04, 3.9, 0x8d8d8d);
  const cc = [0xc0392b, 0x2980b9, 0x27ae60, 0xf39c12, 0x8e44ad, 0x16a085];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) for (let s = 0; s < 1 + ((r + c) % 3); s++) g.box(0.5 + c * 0.55, 0.04 + s * 0.13, 0.6 + r * 0.32, 0.5, 0.13, 0.26, cc[(r * 5 + c + s) % 6]);
  for (let k = 0; k < 2; k++) {
    const x = 1 + k * 2;
    g.box(x - 0.25, 0, 3.3, 0.06, 1.6, 0.06, 0xe67e22); g.box(x + 0.25, 0, 3.3, 0.06, 1.6, 0.06, 0xe67e22);
    g.box(x, 1.6, 3.4, 0.6, 0.1, 1.4, 0xe67e22);
  }
};
MODELS.exchange = (g) => {
  g.box(1, 0, 1, 1.6, 0.5, 1.5, 0xf0e6d2);
  for (let k = 0; k < 6; k++) g.cyl(0.35 + k * 0.26, 0, 1.8, 0.05, 0.05, 0.5, 8, 0xffffff);
  g.box(1, 0.5, 1.2, 1.7, 0.08, 1.4, 0xe0d6c2);
  g.gable(1, 0.58, 1.2, 1.7, 1.4, 0.3, 0xe0d6c2);
  g.box(1, 0.58, 0.5, 1.2, 1.6, 0.8, 0x2b5a7d);
  g.windows(1, 0.58, 0.5, 1.2, 0.8, 8, 0.2, { glass: 0x1f3c55, lit: 0xdff0ff, litProb: 0.7, seed: 71, band: true });
  g.quad(1, 1.5, 0.905, 1.1, 0.25, 0, 1, 0x00ff88, 0x00ff88, 1);
};
MODELS.airport = (g) => {
  g.box(3, 0, 3.2, 5.8, 0.02, 0.6, 0x333333);
  for (let k = 0; k < 12; k++) g.box(0.5 + k * 0.45, 0.02, 3.2, 0.25, 0.005, 0.04, 0xffffff);
  for (let k = 0; k < 14; k++) { g.box(0.25 + k * 0.42, 0.02, 2.88, 0.04, 0.02, 0.04, 0x00ff66, 0x00ff66, 0, 1); g.box(0.25 + k * 0.42, 0.02, 3.52, 0.04, 0.02, 0.04, 0x00ff66, 0x00ff66, 0, 1); }
  g.box(2.5, 0, 1.0, 3.8, 0.5, 1.2, 0xdfe6ea);
  g.windows(2.5, 0, 1.0, 3.8, 1.2, 1, 0.45, { glass: 0x3a6d8a, lit: 0xe8f4ff, litProb: 1, seed: 81, band: true });
  g.halfSphere(2.5, 0.5, 1.0, 0.6, 0xbfc7cf);
  g.cyl(5.2, 0, 1.0, 0.1, 0.14, 1.5, 8, 0xdddddd); g.cyl(5.2, 1.5, 1.0, 0.25, 0.2, 0.25, 8, 0x3a6d8a, 0x88ccff);
  g.box(3, 0, 2.2, 5.8, 0.015, 0.9, 0x555555);
};
MODELS.spaceport = (g) => {
  g.box(2.5, 0, 2.5, 4.8, 0.06, 4.8, 0x8d8d8d);
  g.box(2.5, 0.06, 2.5, 1.4, 0.3, 1.4, 0x555555);
  g.box(3.6, 0, 2.5, 0.3, 4.4, 0.3, 0xc0392b);
  for (let k = 0; k < 8; k++) g.box(3.4, 0.5 + k * 0.5, 2.5, 0.4, 0.04, 0.1, 0xc0392b);
  g.cyl(2.5, 0.36, 2.5, 0.28, 0.32, 3.2, 16, 0xf4f4f4);
  g.cone(2.5, 3.56, 2.5, 0.28, 0.7, 16, 0x222222);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; g.box(2.5 + Math.cos(a) * 0.32, 0.36, 2.5 + Math.sin(a) * 0.32, 0.12, 0.5, 0.12, 0x333333); }
  g.box(2.5, 1.6, 2.5 + 0.29, 0.3, 0.6, 0.01, 0xe8b931);
  g.box(0.8, 0, 0.8, 1.2, 0.6, 1.0, 0xdfe6ea);
  g.windows(0.8, 0, 0.8, 1.2, 1.0, 2, 0.28, { glass: 0x3a6d8a, lit: 0xe8f4ff, litProb: 0.8, seed: 91 });
};

// ---------- LANDMARKS (base geometry; special extras added by landmarks module) ----------
MODELS.residence = (g) => {
  // the August Residence: white column building w/ sage-green glass, warm wall lamp
  g.box(1, 0, 1, 1.7, 0.06, 1.7, 0xe9e4da);
  g.box(1, 0.06, 0.95, 1.4, 1.1, 1.2, 0xf7f3ea);
  g.box(1, 0.06, 1.56, 1.2, 0.9, 0.02, 0x8fae9e, 0xffe2b0); // sage glass facade
  for (const x of [0.38, 1.0, 1.62]) g.box(x, 0.06, 1.6, 0.16, 1.15, 0.16, 0xfbf8f1);
  g.box(1, 1.16, 0.95, 1.5, 0.08, 1.3, 0xe0d9cc);
  g.box(1, 1.24, 0.95, 0.9, 0.22, 0.8, 0xf7f3ea);
  g.windows(1, 1.24, 0.95, 0.9, 0.8, 1, 0.22, { glass: 0x8fae9e, lit: 0xffe2b0, litProb: 1, seed: 3, band: true });
  g.box(1.0, 0.7, 1.69, 0.08, 0.2, 0.02, 0xfff3d0, 0xffd27a, 0, 1); // wall lamp
  g.box(0.38, 0.5, 1.69, 0.12, 0.07, 0.005, 0x333333); // sign
  g.cyl(1, 1.46, 0.95, 0.01, 0.01, 0.6, 4, 0xdddddd);
  for (const [x, z] of [[0.2, 0.2], [1.8, 0.2]]) { g.cyl(x, 0, z, 0.02, 0.03, 0.7, 5, 0x8a6a42); g.cone(x, 0.66, z, 0.24, 0.12, 7, 0x4caf3f); }
};
MODELS.statue = (g) => {
  g.box(1, 0, 1, 1.8, 0.08, 1.8, 0xe6dcc8);
  g.box(1, 0.08, 1, 0.9, 0.5, 0.9, 0xd9d0bf);
  g.box(1, 0.58, 1, 1.0, 0.06, 1.0, 0xc8bfae);
};
MODELS.centralbank = (g) => {
  g.box(1.5, 0, 1.5, 2.8, 0.1, 2.8, 0xe6dcc8);
  g.box(1.5, 0.1, 1.4, 2.2, 0.9, 1.8, 0xf2ead8);
  for (let k = 0; k < 7; k++) g.cyl(0.55 + k * 0.32, 0.1, 2.45, 0.06, 0.06, 0.9, 10, 0xffffff);
  g.box(1.5, 1.0, 1.6, 2.4, 0.08, 2.1, 0xe0d6c2);
  g.gable(1.5, 1.08, 1.6, 2.4, 2.1, 0.45, 0xf2ead8);
  g.cyl(1.5, 1.2, 2.66, 0.26, 0.26, 0.04, 20, 0xf7931a, 0xf7931a, 1);
};
MODELS.freedomtower = (g) => {
  const H = 12;
  g.box(1.5, 0, 1.5, 2.6, 0.3, 2.6, 0xd5dde3);
  const segs = 6;
  for (let k = 0; k < segs; k++) {
    const s = 1.6 - k * 0.2, y = k * (H / segs), h = H / segs;
    g.box(1.5, y + 0.3, 1.5, s, h, s, 0x6f9fc4);
    g.windows(1.5, y + 0.3, 1.5, s, s, Math.round(h / 0.2), 0.2, { glass: 0x2b5a7d, lit: 0xe8f4ff, litProb: 0.65, seed: 100 + k, band: true, winH: 0.4 });
    g.box(1.5, y + 0.3 + h - 0.04, 1.5, s + 0.06, 0.06, s + 0.06, 0xe8b931, 0xe8b931, 0, 1);
  }
  g.cyl(1.5, H + 0.3, 1.5, 0.02, 0.12, 2.6, 8, 0xdddddd);
  g.sphere(1.5, H + 2.9, 1.5, 0.08, 0xffffff, 0xffffff, 1);
};
MODELS.palace = (g) => {
  g.box(2.5, 0, 2.5, 4.8, 0.12, 4.8, 0xf2ead8);
  g.box(2.5, 0.12, 2.2, 3.6, 0.9, 2.2, 0xfaf3e0);
  g.windows(2.5, 0.12, 2.2, 3.6, 2.2, 3, 0.3, { glass: 0x6b4a2b, lit: 0xffd27a, litProb: 0.9, seed: 7 });
  g.box(2.5, 1.02, 2.2, 3.8, 0.1, 2.4, 0xe8b931);
  g.halfSphere(2.5, 1.12, 2.2, 0.9, 0xe8b931);
  g.cone(2.5, 1.95, 2.2, 0.12, 0.7, 8, 0xe8b931);
  for (const [x, z] of [[0.9, 1.1], [4.1, 1.1], [0.9, 3.3], [4.1, 3.3]]) { g.cyl(x, 0.12, z, 0.25, 0.25, 1.6, 10, 0xfaf3e0); g.cone(x, 1.72, z, 0.3, 0.6, 10, 0xe8b931); }
  g.flat(2.5, 0.13, 4.2, 2.5, 0.8, 0x5cb85c);
  g.box(2.5, 0.12, 4.2, 1.0, 0.01, 0.5, 0x48c9e8, 0x2a8ac8);
};

// ---------- MILITARY ----------
MODELS.battery = (g) => {
  g.box(1, 0, 1, 1.8, 0.2, 1.8, 0x6b705c);
  for (const [x, z] of [[0.6, 0.6], [1.4, 1.4]]) { g.cyl(x, 0.2, z, 0.25, 0.3, 0.15, 12, 0x5a5f4c); g.box(x + 0.25, 0.3, z, 0.5, 0.06, 0.06, 0x3c3f33); }
};
MODELS.barracks = (g) => {
  g.box(1.5, 0, 1.5, 2.9, 0.02, 2.9, 0x9c8f6e);
  for (let k = 0; k < 3; k++) { g.box(0.6 + k * 0.9, 0, 0.8, 0.7, 0.3, 1.2, 0x6b705c); g.gable(0.6 + k * 0.9, 0.3, 0.8, 1.2, 0.7, 0.15, 0x4b5040, Math.PI / 2); }
  g.cyl(2.6, 0, 2.5, 0.015, 0.015, 1.0, 4, 0xdddddd);
  g.box(2.75, 0.8, 2.5, 0.3, 0.18, 0.005, 0xe8b931);
  for (let k = 0; k < 3; k++) g.box(0.6 + k * 0.5, 0, 2.4, 0.3, 0.14, 0.18, 0x4b5320);
};
MODELS.navalbase = (g) => {
  g.box(1.2, 0, 1, 2.2, 0.4, 1.6, 0x7f8c8d);
  g.windows(1.2, 0, 1, 2.2, 1.6, 1, 0.3, { glass: 0x334455, lit: 0xffe2a0, litProb: 0.7, seed: 111 });
  g.box(3.2, -0.05, 2, 0.4, 0.1, 3.8, 0xaaaaaa);
  g.box(2.0, -0.05, 3.6, 2.2, 0.1, 0.3, 0xaaaaaa);
};
MODELS.airbase = (g) => {
  g.box(2.5, 0, 3.2, 4.8, 0.02, 0.5, 0x333333);
  for (let k = 0; k < 10; k++) g.box(0.4 + k * 0.45, 0.02, 3.2, 0.25, 0.005, 0.04, 0xffffff);
  for (let k = 0; k < 3; k++) g.halfSphere(0.9 + k * 1.4, 0.0, 1.2, 0.6, 0x6b705c);
  g.cyl(4.4, 0, 1.0, 0.08, 0.1, 1.0, 8, 0xdddddd); g.cyl(4.4, 1.0, 1.0, 0.2, 0.15, 0.2, 8, 0x3a6d8a, 0x88ccff);
};
MODELS.irondome = (g) => {
  g.box(1, 0, 1, 1.8, 0.1, 1.8, 0x6b705c);
  for (const [x, z] of [[0.55, 0.55], [1.45, 0.55], [0.55, 1.45]]) { g.box(x, 0.1, z, 0.4, 0.15, 0.3, 0x4b5320); g.box(x, 0.25, z, 0.4, 0.3, 0.3, 0x5a6340, null); }
  g.cyl(1.45, 0.1, 1.45, 0.05, 0.05, 0.5, 6, 0x888888);
  g.box(1.45, 0.6, 1.45, 0.5, 0.35, 0.05, 0xcccccc);
  g.sphere(1.45, 0.98, 1.45, 0.03, 0xff0000, 0xff2020, 1);
};

export function hasModel(key) { return !!MODELS[key]; }
