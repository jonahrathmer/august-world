// Culture architecture for grown zone buildings (res / com / ind, levels 1-3).
// Registered into ZONE_STYLES (render/models.js). decorate() reads what the base model drew
// (kit.body) and adds culture-specific geometry on top: eaves, domes, signs, balconies...
// Budget: <= ~400 extra triangles per building. Neon/signs use the always-on emissive flag.
import { ZONE_STYLES } from '../../render/models.js';
import { CULTURES } from '../cultures.js';
import { R, pick, seg, wire, cylAxis, onion, dome, star, flag, flagV, nordicFlag, pole, palm, car, bike, umbrella, stripedAwning, body, sub, lathe } from './kit.js';

const FZ = 0.006; // facade offset
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- shared little pieces ----------
export function frontQuad(g, B, x, y, w, h, color, em = null, always = 0, z = B.z1) { g.quad(x, y, z + FZ, w, h, 0, 1, color, em, always); }
// sign sticking out of the facade (perpendicular), glowing letters on both faces
export function blade(g, x, y, z, h, bg, glow, always = 1, d = 0.075) {
  g.box(x, y, z + d / 2, 0.014, h, d, bg);
  g.quad(x + 0.008, y + h / 2, z + d / 2, d * 0.7, h * 0.86, 1, 0, glow, glow, always);
  g.quad(x - 0.008, y + h / 2, z + d / 2, d * 0.7, h * 0.86, -1, 0, glow, glow, always);
  seg(g, x, y + h, z, x, y + h, z + d, 0.006, 0x333333);
}
// flat fascia sign on facade
export function fascia(g, B, y, w, h, bg, glow, always = 0, z) {
  const zz = (z ?? B.z1) + 0.012;
  g.box(B.cx, y, zz, w, h, 0.02, bg);
  if (glow) g.quad(B.cx, y + h / 2, zz + 0.011, w * 0.86, h * 0.62, 0, 1, glow, glow, always);
}
export function lanternC(g, x, y, z, col = 0xd0021b, glow = 0xff5a2a, r = 0.026, h = 0.045) {
  g.cyl(x, y - h, z, r * 0.8, r * 0.8, h, 6, col, glow);
  g.box(x, y - 0.006, z, r * 0.9, 0.008, r * 0.9, 0xf5c518);
}
// flared Chinese/Korean eave skirt with upturned corner tips
export function eave(g, cx, y, cz, sx, sz, color, tipCol, ext = 0.07, h = 0.06) {
  g.pyramid(cx, y, cz, sx + ext * 2, sz + ext * 2, h, color);
  const hx = sx / 2 + ext, hz = sz / 2 + ext;
  for (const [ax, az] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const x = cx + ax * hx * 0.72, z = cz + az * hz * 0.72;
    seg(g, x, y + 0.004, z, x + ax * 0.06, y + 0.04, z + az * 0.06, 0.016, tipCol);
  }
}
// two-tier steep Thai temple-ish roof with gold trims & finials
export function thaiRoof(g, cx, y, cz, sx, sz, c1, c2, gold = 0xd4a017, h = 0.15) {
  const a = sx + 0.1, b = sz + 0.1;
  g.pyramid(cx, y, cz, a, b, h, c1);
  g.pyramid(cx, y + h * 0.55, cz, a * 0.62, b * 0.62, h, c2);
  g.box(cx, y - 0.012, cz + b / 2 - 0.01, a, 0.016, 0.016, gold);
  g.box(cx, y - 0.012, cz - b / 2 + 0.01, a, 0.016, 0.016, gold);
  for (const [ax, az] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) seg(g, cx + ax * a * 0.47, y - 0.01, cz + az * b * 0.47, cx + ax * a * 0.56, y + 0.07, cz + az * b * 0.56, 0.012, gold);
  g.cyl(cx, y + h * 1.4, cz, 0.003, 0.014, 0.14, 4, gold);
}
export function spiritHouse(g, x, z, s = 1) {
  sub(g, () => {
    g.cyl(0, 0, 0, 0.012, 0.016, 0.12, 5, 0xf3eee2);
    g.box(0, 0.12, 0, 0.09, 0.012, 0.09, 0xd4a017);
    g.box(0, 0.132, 0, 0.055, 0.05, 0.055, 0xf7f1e3);
    g.quad(0, 0.155, 0.029, 0.022, 0.03, 0, 1, 0x6b3a1a, 0xffb347);
    g.pyramid(0, 0.182, 0, 0.08, 0.08, 0.06, 0xb3261e);
    g.cyl(0, 0.24, 0, 0.002, 0.008, 0.05, 4, 0xd4a017);
    g.box(0.03, 0.132, 0.035, 0.012, 0.018, 0.012, 0xff6b9d); // garland offering
  }, x, 0, z, 0, s);
}
export function speakerStack(g, x, z, s = 1, ry = 0) {
  sub(g, () => {
    for (let k = 0; k < 3; k++) {
      g.box(0, k * 0.07, 0, 0.1, 0.068, 0.07, 0x161616);
      g.quad(-0.022, k * 0.07 + 0.034, 0.0355, 0.04, 0.04, 0, 1, 0x555555);
      g.quad(-0.022, k * 0.07 + 0.034, 0.0365, 0.018, 0.018, 0, 1, 0x222222);
      g.quad(0.028, k * 0.07 + 0.034, 0.0355, 0.028, 0.028, 0, 1, 0x777777);
    }
    g.box(0, 0.212, 0.036, 0.08, 0.01, 0.004, 0x009b3a, 0x00ff66, 0);
  }, x, 0, z, ry, s);
}
export function generator(g, x, y, z, s = 1) {
  sub(g, () => {
    g.box(0, 0, 0, 0.1, 0.065, 0.065, pick([0xf2c500, 0xd7263d, 0x2e8b57], x * 31 + z * 7));
    g.quad(0, 0.033, 0.034, 0.07, 0.04, 0, 1, 0x222222);
    g.cyl(0.035, 0.065, -0.015, 0.006, 0.006, 0.05, 4, 0x444444);
    g.box(-0.02, 0.065, 0, 0.03, 0.01, 0.04, 0x333333);
  }, x, y, z, 0, s);
}
export function waterTank(g, x, y, z, col = 0x1b1b1b, r = 0.05, h = 0.08) {
  g.box(x, y, z, r * 1.8, 0.03, r * 1.8, 0x666666);
  g.cyl(x, y + 0.03, z, r, r, h, 7, col);
  g.cyl(x, y + 0.03 + h, z, r * 0.4, r * 0.95, 0.018, 7, col);
}
export function usFlag(g, x, y, z, w, h, dir = 'z') {
  const st = []; for (let k = 0; k < 7; k++) st.push(k % 2 ? 0xffffff : 0xb22234);
  flag(g, x, y, z, w, h, st, dir, { color: 0x3c3b6e, w: 0.42, h: 0.57 });
}
export function flagPole(g, x, z, h, drawFlag) { pole(g, x, 0, z, h, 0xe5e5e5); g.sphere(x, h + 0.008, z, 0.009, 0xe8c14a, null, 0, 5, 3); drawFlag(x + 0.004, h - 0.01, z); }
export function onggi(g, x, z, n, v) {
  for (let k = 0; k < n; k++) {
    const r = 0.018 + R(v, k) * 0.012, px = x + (k % 3) * 0.05, pz = z - Math.floor(k / 3) * 0.05;
    lathe(g, [[r * 0.6, 0], [r, r * 0.9], [r * 0.9, r * 1.7], [r * 0.55, r * 2]], px, 0, pz, 6, 0x6b3a22);
  }
}
export function vending(g, x, z, col, glow, ry = 0) {
  sub(g, () => { g.box(0, 0, 0, 0.06, 0.13, 0.045, col); g.quad(0, 0.08, 0.0235, 0.045, 0.07, 0, 1, glow, glow, 1); g.quad(0, 0.025, 0.0235, 0.04, 0.012, 0, 1, 0x222222); }, x, 0, z, ry);
}
export function recycleBins(g, x, z) {
  [0xf2c500, 0x2a6fdb, 0x7a4a24, 0x6d6d6d].forEach((c, k) => { g.box(x + k * 0.034, 0, z, 0.03, 0.05, 0.03, c); g.box(x + k * 0.034, 0.05, z, 0.032, 0.006, 0.032, 0x333333); });
}
export function fachwerk(g, B, x0, x1, y0, y1, floors, beam = 0x4a2c17, z = B.z1) {
  const zz = z + 0.004, t = 0.014;
  const fh = (y1 - y0) / floors;
  for (let f = 0; f <= floors; f++) g.box((x0 + x1) / 2, y0 + f * fh - t / 2, zz, x1 - x0 + 0.01, t, 0.01, beam);
  const cols = 3;
  for (let c = 0; c <= cols; c++) { const x = x0 + (x1 - x0) * c / cols; g.box(x, y0, zz, t, y1 - y0, 0.01, beam); }
  for (let f = 0; f < floors; f++) {
    const ya = y0 + f * fh, yb = ya + fh;
    const xa = x0, xb = x0 + (x1 - x0) / cols, xc = x1 - (x1 - x0) / cols;
    seg(g, xa, ya, zz, xb, yb, zz, 0.011, beam); seg(g, x1, ya, zz, xc, yb, zz, 0.011, beam);
  }
}
function fachwerkSide(g, B, y0, y1, floors, beam = 0x4a2c17) {
  const fh = (y1 - y0) / floors;
  for (const sx of [B.x0 - 0.004, B.x1 + 0.004]) {
    for (let f = 0; f <= floors; f++) g.box(sx, y0 + f * fh - 0.007, B.cz, 0.01, 0.014, B.sz, beam);
    seg(g, sx, y0, B.z0, sx, y0 + fh, B.cz, 0.011, beam);
  }
}
export function shutters(g, B, x, y, w, h, col, glass = 0x35586e, lit = 0xffcf80) {
  frontQuad(g, B, x, y, w, h, glass, lit);
  frontQuad(g, B, x - w * 0.78, y, w * 0.5, h * 1.05, col, null, 0, B.z1 + 0.001);
  frontQuad(g, B, x + w * 0.78, y, w * 0.5, h * 1.05, col, null, 0, B.z1 + 0.001);
}
export function flowerBox(g, x, y, z, w, cols = [0xd7263d, 0xff6fb5, 0xf2c500]) {
  g.box(x, y, z, w, 0.018, 0.025, 0x7a4a24);
  g.box(x, y + 0.018, z, w * 0.9, 0.014, 0.02, 0x3f8f35);
  for (let k = 0; k < 3; k++) g.box(x - w * 0.3 + k * w * 0.3, y + 0.026, z, 0.018, 0.014, 0.018, cols[k % cols.length]);
}
export function laundry(g, x0, y0, z0, x1, y1, z1, v) {
  const cols = [0xffffff, 0xe63946, 0x2a6fdb, 0xf2c500, 0xff6fb5, 0x2a9d8f];
  wire(g, x0, y0, z0, x1, y1, z1, 0.02, 2, 0.003, 0xdddddd, (x, y, z, k) => {
    if (k % 2) return;
    const dx = x1 - x0, dz = z1 - z0, alongX = Math.abs(dx) > Math.abs(dz);
    g.quad(x, y - 0.022, z, 0.03, 0.04, alongX ? 0 : 1, alongX ? 1 : 0, pick(cols, v, k));
    g.quad(x, y - 0.022, z, 0.03, 0.04, alongX ? 0 : -1, alongX ? -1 : 0, pick(cols, v, k));
  });
}
export function garland(g, x0, y0, z0, x1, y1, z1, sag = 0.03) {
  wire(g, x0, y0, z0, x1, y1, z1, sag, 3, 0.012, 0xff9f1a, (x, y, z, k) => { if (k % 2 === 0) g.box(x, y - 0.01, z, 0.016, 0.02, 0.016, k % 4 ? 0xffc61a : 0xff7a1a); });
}
export function arches(g, B, n, y0, h, col, z = B.z1) {
  const w = B.sx * 0.8 / n;
  for (let k = 0; k < n; k++) {
    const x = B.cx - B.sx * 0.4 + w * (k + 0.5);
    const zz = z + 0.008;
    g.box(x - w * 0.42, y0, zz, 0.018, h, 0.016, col);
    g.box(x + w * 0.42, y0, zz, 0.018, h, 0.016, col);
    seg(g, x - w * 0.42, y0 + h, zz, x, y0 + h + w * 0.42, zz, 0.016, col);
    seg(g, x + w * 0.42, y0 + h, zz, x, y0 + h + w * 0.42, zz, 0.016, col);
  }
}
export function billboard(g, x, y, z, w, h, cols, ry = 0) {
  sub(g, () => {
    pole(g, -w * 0.3, 0, 0, h * 0.6, 0x555555, 0.01); pole(g, w * 0.3, 0, 0, h * 0.6, 0x555555, 0.01);
    g.box(0, h * 0.6, 0, w, h, 0.02, 0x333333);
    const n = cols.length;
    for (let k = 0; k < n; k++) g.quad(-w / 2 + w * (k + 0.5) / n, h * 1.1, 0.011, w / n * 0.98, h * 0.9, 0, 1, cols[k], cols[k], 0);
  }, x, y, z, ry);
}
export function satDish(g, x, y, z) { g.cyl(x, y, z, 0.003, 0.003, 0.04, 3, 0x999999); lathe(g, [[0.004, 0], [0.025, 0.008], [0.032, 0.016]], x, y + 0.04, z + 0.004, 6, 0xdddddd); }
export function solarPanels(g, cx, y, cz, sx, sz, n = 2) {
  for (let k = 0; k < n; k++) seg(g, cx - sx / 2 + sx * (k + 0.5) / n, y + 0.02, cz - sz * 0.35, cx - sx / 2 + sx * (k + 0.5) / n, y + 0.06, cz + sz * 0.2, 0.004, 0x1a3a6b);
  for (let k = 0; k < n; k++) g.box(cx - sx / 2 + sx * (k + 0.5) / n, y + 0.035, cz - 0.07, sx / n * 0.85, 0.008, sz * 0.5, 0x1a3a6b, null);
}
export function pumpjack(g, x, z, ry = 0) {
  sub(g, () => {
    g.box(0, 0, 0, 0.2, 0.02, 0.07, 0x6b6b6b);
    seg(g, -0.02, 0.02, -0.025, 0, 0.13, 0, 0.012, 0x333333); seg(g, -0.02, 0.02, 0.025, 0, 0.13, 0, 0.012, 0x333333);
    seg(g, -0.1, 0.11, 0, 0.09, 0.15, 0, 0.018, 0x222222);
    g.box(0.1, 0.11, 0, 0.03, 0.07, 0.03, 0x222222);
    g.box(-0.08, 0.02, 0, 0.05, 0.05, 0.05, 0xc0392b);
  }, x, 0, z, ry);
}
export function miniTurbine(g, x, y, z) {
  g.cyl(x, y, z, 0.006, 0.01, 0.3, 4, 0xf4f4f4);
  for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3 + 0.4; seg(g, x, y + 0.3, z + 0.012, x + Math.cos(a) * 0.12, y + 0.3 + Math.sin(a) * 0.12, z + 0.012, 0.012, 0xf4f4f4); }
}
function gableFront(g, B, y, h, col, trim = 0xffffff, z = B.z1) {
  g.gable(B.cx, y, z - 0.02, 0.04, B.sx, h, col, Math.PI / 2);
  seg(g, B.x0, y, z + 0.003, B.cx, y + h, z + 0.003, 0.014, trim);
  seg(g, B.x1, y, z + 0.003, B.cx, y + h, z + 0.003, 0.014, trim);
  g.quad(B.cx, y + h * 0.38, z + 0.004, 0.05, 0.06, 0, 1, 0x35586e, 0xffd28a);
}
export function steepRoof(g, B, y, h, col) { g.gable(B.cx, y, B.cz, B.sz + 0.06, B.sx + 0.04, h, col, Math.PI / 2); }
export function stackedSigns(g, B, x, y0, n, cols, w = 0.12, h = 0.05, z = B.z1) {
  for (let k = 0; k < n; k++) { const c = cols[k % cols.length]; g.box(x, y0 + k * (h + 0.01), z + 0.008, w, h, 0.012, 0x222222); g.quad(x, y0 + k * (h + 0.01) + h / 2, z + 0.0145, w * 0.9, h * 0.75, 0, 1, c, c, 1); }
}

// ---------- per culture decorators ----------
const D = {};

D.chinese = (g, o, kind) => {
  const B = body(g, o.level), v = o.variant, L = o.level;
  const RED = 0xc8102e, GOLD = 0xf5c518, JADE = 0x1d6e4a;
  const roofC = R(v, 1) > 0.5 ? JADE : 0x9c1b1b;
  if (L === 1) {
    eave(g, B.cx, B.wallTop - 0.01, B.cz, B.sx, B.sz, roofC, GOLD);
    g.cyl(B.x0 + 0.03, 0, B.z1 + 0.03, 0.016, 0.016, B.wallTop - 0.01, 6, RED);
    g.cyl(B.x1 - 0.03, 0, B.z1 + 0.03, 0.016, 0.016, B.wallTop - 0.01, 6, RED);
    lanternC(g, B.x0 + 0.08, B.wallTop - 0.03, B.z1 + 0.05); lanternC(g, B.x1 - 0.08, B.wallTop - 0.03, B.z1 + 0.05);
    if (kind === 'com') { blade(g, B.x1 - 0.02, B.wallTop * 0.3, B.z1, B.wallTop * 0.75, RED, GOLD); fascia(g, B, B.wallTop * 0.62, B.sx * 0.6, 0.06, RED, GOLD, 1); }
    else if (kind === 'res') { g.box(B.cx, 0, B.gz1 + 0.04, 0.12, 0.005, 0.06, RED); }
    else { blade(g, B.x0 + 0.04, B.wallTop * 0.2, B.z1, B.wallTop * 0.7, RED, GOLD, 0); }
    if (R(v, 3) > 0.5) g.sphere(B.cx, B.roof + 0.015, B.cz, 0.02, GOLD, null, 0, 6, 4);
  } else if (L === 2) {
    const bands = kind === 'ind' ? 1 : 2;
    for (let k = 1; k <= bands; k++) eave(g, B.cx, B.top * k / (bands + 1), B.cz, B.sx, B.sz, roofC, GOLD, 0.05, 0.03);
    eave(g, B.crown.cx, B.top, B.crown.cz, B.crown.sx * 0.9, B.crown.sz * 0.9, roofC, GOLD, 0.06, 0.14);
    g.cyl(B.crown.cx, B.top + 0.13, B.crown.cz, 0.004, 0.014, 0.12, 4, GOLD);
    for (let k = 0; k < 3; k++) lanternC(g, B.x0 + B.sx * (k + 0.5) / 3, 0.2, B.gz1 + 0.04);
    if (kind === 'com') { blade(g, B.x1 - 0.02, 0.2, B.z1, Math.min(0.6, B.top * 0.6), RED, GOLD); blade(g, B.x0 + 0.02, 0.25, B.z1, Math.min(0.45, B.top * 0.5), 0xf5c518, 0xff3030); }
  } else {
    const c = B.crown;
    eave(g, c.cx, B.top, c.cz, c.sx, c.sz, roofC, GOLD, 0.06, 0.12);
    eave(g, c.cx, B.top + 0.1, c.cz, c.sx * 0.6, c.sz * 0.6, roofC, GOLD, 0.05, 0.12);
    g.cyl(c.cx, B.top + 0.2, c.cz, 0.004, 0.018, 0.3, 4, GOLD);
    g.sphere(c.cx, B.top + 0.5, c.cz, 0.02, GOLD, 0xffcc33, 1, 6, 4);
    eave(g, B.cx, Math.max(0.3, B.top * 0.5), B.cz, B.sx, B.sz, roofC, GOLD, 0.04, 0.03);
    blade(g, B.x1 - 0.015, 0.25, B.z1, Math.min(1.2, B.top * 0.35), RED, GOLD);
    for (let k = 0; k < 3; k++) lanternC(g, B.x0 + B.sx * (k + 0.5) / 3, Math.max(0.22, B.gh + 0.06), B.gz1 + 0.04);
  }
};

D.thai = (g, o, kind) => {
  const B = body(g, o.level), v = o.variant, L = o.level;
  const GOLD = 0xd4a017, c1 = R(v, 2) > 0.5 ? 0xb3261e : 0x1f6b3a, c2 = c1 === 0xb3261e ? 0x1f6b3a : 0xb3261e;
  if (L === 1) {
    if (kind !== 'ind') thaiRoof(g, B.cx, B.wallTop, B.cz, B.sx, B.sz, c1, c2, GOLD, 0.13);
    if (kind === 'com') {
      // the legally-required convenience store stripes
      const y = B.wallTop * 0.72;
      frontQuad(g, B, B.cx, y + 0.03, B.sx * 0.96, 0.022, 0xf58220, 0xf58220);
      frontQuad(g, B, B.cx, y + 0.008, B.sx * 0.96, 0.022, 0x00843d, 0x00a050);
      frontQuad(g, B, B.cx, y - 0.014, B.sx * 0.96, 0.022, 0xe4002b, 0xe4002b);
      if (R(v, 5) > 0.45) blade(g, B.x1 - 0.02, 0.06, B.z1, 0.2, 0xff4fa3, 0xff7fc8); // massage, 100% legit
    }
    if (kind === 'ind') { thaiRoof(g, B.cx, B.wallTop, B.cz, B.sx * 0.5, B.sz * 0.5, c1, c2, GOLD, 0.1); }
    spiritHouse(g, 0.1, 0.9);
  } else {
    const c = B.crown;
    thaiRoof(g, c.cx, B.top, c.cz, c.sx * 0.85, c.sz * 0.85, c1, c2, GOLD, L === 3 ? 0.22 : 0.16);
    g.box(B.cx, B.top * 0.5, B.cz, B.sx + 0.02, 0.02, B.sz + 0.02, GOLD);
    if (kind === 'com') {
      const y = Math.max(0.2, (B.gh || 0.2) * 0.8);
      frontQuad(g, B, B.cx, y, B.sx * 0.9, 0.03, 0xf58220, 0xf58220, 0, B.gz1);
      frontQuad(g, B, B.cx, y - 0.03, B.sx * 0.9, 0.03, 0x00843d, 0x00a050, 0, B.gz1);
      blade(g, B.x1 - 0.02, 0.3, B.z1, 0.35, 0xff4fa3, 0xff7fc8);
      blade(g, B.x0 + 0.02, 0.35, B.z1, 0.3, 0x2d2a7a, 0xffc61a);
    } else {
      for (let k = 1; k < Math.min(6, Math.floor(B.top / 0.18)); k += 2) flowerBox(g, B.cx, k * 0.17, B.z1 + 0.02, B.sx * 0.7, [0xff4fa3, 0xffc61a, 0xff8c1a]);
    }
    spiritHouse(g, 0.07, 0.93, 0.9);
  }
};

D.russian = (g, o, kind) => {
  const B = body(g, o.level), v = o.variant, L = o.level;
  const domeC = pick([0x2f6b3f, 0x3a5da8, 0xd4af37, 0x2f6b3f, 0x3a5da8], v);
  if (L === 1) {
    // carved window frames (nalichniki)
    for (const s of [-1, 1]) {
      const x = B.cx + s * B.sx * 0.26, y = B.wallTop * 0.55;
      frontQuad(g, B, x, y, 0.12, 0.13, 0xffffff, null, 0, B.z1 + 0.001);
      frontQuad(g, B, x, y, 0.075, 0.085, 0x3a5da8, 0xffd28a);
      g.box(x, y + 0.065, B.z1 + 0.012, 0.13, 0.02, 0.02, 0x3a5da8);
    }
    if (kind === 'res') {
      for (let k = 0; k < 5; k++) g.box(0.12 + k * 0.19, 0, 0.97, 0.012, 0.08, 0.012, 0x3a5da8);
      g.box(0.5, 0.05, 0.97, 0.9, 0.012, 0.008, 0x3a5da8);
      satDish(g, B.x1 - 0.06, B.roof - 0.04, B.cz);
      if (R(v, 4) > 0.6) onion(g, B.cx, B.roof - 0.02, B.cz, 0.04, domeC);
    } else if (kind === 'com') {
      // the kiosk that sells everything
      g.box(0.84, 0, 0.88, 0.16, 0.13, 0.12, 0xe9e4da);
      g.box(0.84, 0.13, 0.88, 0.19, 0.015, 0.15, 0x3a5da8);
      g.quad(0.84, 0.075, 0.941, 0.12, 0.06, 0, 1, 0x223344, 0xffb347);
      g.quad(0.84, 0.118, 0.942, 0.12, 0.012, 0, 1, 0xd52b1e, 0xff3020, 1);
      onion(g, B.cx, B.roof - 0.02, B.cz, 0.05, domeC);
    } else {
      g.cyl(B.x1 - 0.06, 0, B.z0 + 0.06, 0.03, 0.035, 0.18, 6, 0xd52b1e); g.cyl(B.x1 - 0.06, 0.18, B.z0 + 0.06, 0.028, 0.03, 0.12, 6, 0xffffff); g.cyl(B.x1 - 0.06, 0.3, B.z0 + 0.06, 0.026, 0.028, 0.12, 6, 0xd52b1e);
      star(g, B.cx, B.wallTop * 0.6, B.z1 + 0.012, 0.05, 0xd52b1e, 0xff2020);
    }
  } else if (L === 2) {
    if (kind === 'res') {
      // Soviet panel block: panel seams + a patchwork of DIY glazed balconies
      const floors = clamp(Math.round(B.top / 0.16), 3, 8), fh = B.wallTop / floors;
      for (let f = 1; f < floors; f++) g.box(B.cx, f * fh, B.z1 + 0.002, B.sx + 0.004, 0.006, 0.006, 0x9aa0a6);
      for (let f = 1; f < floors; f++) g.box(B.x1 + 0.002, f * fh, B.cz, 0.006, 0.006, B.sz, 0x9aa0a6);
      const bc = [0x8fd3e8, 0xf2d16b, 0x9ccc65, 0x5c8fd6, 0xffffff, 0xb98a5e, 0xe57373];
      for (let f = 1; f < floors; f++) for (const s of [-1, 1]) {
        if (R(v + f, s + 3) < 0.25) continue;
        const x = B.cx + s * B.sx * 0.24, y = f * fh + 0.01;
        g.box(x, y, B.z1 + 0.035, B.sx * 0.36, fh * 0.75, 0.06, pick(bc, v + f * 3, s + 5));
        g.quad(x, y + fh * 0.5, B.z1 + 0.066, B.sx * 0.32, fh * 0.38, 0, 1, 0x9fc4d8, R(v, f) > 0.5 ? 0xffd28a : null);
      }
      satDish(g, B.x1 - 0.08, B.top, B.z1 - 0.06);
    } else {
      onion(g, B.crown.cx, B.top, B.crown.cz, Math.min(0.1, B.crown.sx * 0.22), domeC);
      fascia(g, B, Math.min(0.32, B.top * 0.3), B.sx * 0.7, 0.07, 0x1b1b1b, 0xd52b1e, 1);
    }
  } else {
    // Stalinist "Seven Sisters" wedding-cake crown with a red star
    const c = B.crown, y = B.top;
    g.box(c.cx, y, c.cz, c.sx * 0.78, 0.22, c.sz * 0.78, 0xe9e4da);
    for (const [ax, az] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const px = c.cx + ax * c.sx * 0.36, pz = c.cz + az * c.sz * 0.36; g.cyl(px, y + 0.22, pz, 0.012, 0.02, 0.08, 4, 0xe9e4da); g.cone(px, y + 0.3, pz, 0.02, 0.08, 4, 0xd4af37); }
    g.box(c.cx, y + 0.22, c.cz, c.sx * 0.5, 0.24, c.sz * 0.5, 0xddd5c4);
    g.box(c.cx, y + 0.46, c.cz, c.sx * 0.28, 0.2, c.sz * 0.28, 0xd4af37);
    g.cyl(c.cx, y + 0.66, c.cz, 0.004, 0.03, 0.55, 6, 0xd4af37);
    star(g, c.cx, y + 1.25, c.cz, 0.06, 0xd52b1e, 0xff2020, 1);
    star(g, c.cx, y + 1.25, c.cz, 0.06, 0xd52b1e, 0xff2020, 1, Math.PI / 2);
    if (kind === 'com') onion(g, B.cx, Math.max(0.18, B.gh), B.gz1 - 0.08, 0.05, domeC);
  }
};

D.brazilian = (g, o, kind) => {
  const B = body(g, o.level), v = o.variant, L = o.level;
  const cols = [0xffd23f, 0x3bceac, 0xee4266, 0x0ead69, 0xf4f1de, 0x5c8fd6, 0xff8c42, 0xb5653a];
  const boxy = (x, y, z, w, h, d, k) => {
    const c = pick(cols, v, k);
    g.box(x, y, z, w, h, d, c);
    g.box(x, y + h, z, w + 0.012, 0.008, d + 0.012, 0x9a9a9a);
    g.quad(x - w * 0.18, y + h * 0.55, z + d / 2 + 0.003, w * 0.24, h * 0.35, 0, 1, 0x35586e, R(v, k + 9) > 0.4 ? 0xffd28a : null);
  };
  const pitch = (cx, y, cz, sx, sz) => {
    g.box(cx, y, cz, sx, 0.012, sz, 0x2f9e44);
    g.box(cx, y + 0.012, cz, 0.004, 0.002, sz * 0.9, 0xffffff);
    g.box(cx, y + 0.012, cz - sz * 0.45, sx * 0.9, 0.002, 0.004, 0xffffff); g.box(cx, y + 0.012, cz + sz * 0.45, sx * 0.9, 0.002, 0.004, 0xffffff);
    for (const s of [-1, 1]) { g.box(cx + s * sx * 0.45, y + 0.012, cz, 0.006, 0.04, sz * 0.3, 0xffffff); }
    for (const s of [-1, 1]) for (const t of [-1, 1]) pole(g, cx + s * sx * 0.5, y, cz + t * sz * 0.5, 0.08, 0x444444, 0.004);
    g.sphere(cx + 0.03, y + 0.02, cz, 0.01, 0xffffff, null, 0, 5, 3);
  };
  if (kind === 'res' && L <= 2) {
    // stacked favela-style boxes climbing over the house
    const n = L === 1 ? 3 : 5;
    for (let k = 0; k < n; k++) {
      const w = 0.16 + R(v, k) * 0.12, h = 0.13 + R(v, k + 3) * 0.06;
      const onTop = k % 2 === 0;
      const x = clamp(B.cx + (R(v, k + 7) - 0.5) * B.sx * 0.8, 0.12, 0.88);
      const y = onTop ? B.top + Math.floor(k / 2) * 0.14 : Math.floor(k / 2) * 0.14;
      const z = onTop ? B.cz + (R(v, k + 11) - 0.5) * 0.2 : clamp(B.z1 + 0.08, 0.1, 0.88);
      if (!onTop && z + 0.08 > 0.97) continue;
      boxy(x, y, z, w, h, 0.14, k);
    }
    waterTank(g, B.x0 + 0.08, B.top + (L === 1 ? 0.14 : 0.28), B.z0 + 0.1, 0x2a6fd6, 0.04, 0.06);
    if (L === 2) seg(g, B.x0 - 0.02, 0.05, B.z1, B.x0 - 0.02, B.top + 0.2, B.z1, 0.004, 0x222222);
    if (L === 1) { flag(g, B.x1 + 0.004, B.wallTop * 0.9, B.z1 + 0.01, 0.1, 0.07, [0x009c3b]); g.quad(B.x1 + 0.054, B.wallTop * 0.9 - 0.035, B.z1 + 0.013, 0.05, 0.05, 0, 1, 0xffdf00); }
  } else if (kind === 'res') {
    const c = B.crown; pitch(c.cx, B.top, c.cz, c.sx * 0.9, c.sz * 0.8);
    const floors = clamp(Math.round(B.top / 0.16), 4, 30);
    for (let f = 2; f < floors; f += 3) g.box(B.cx, f * 0.16, B.z1 + 0.03, B.sx * 0.9, 0.012, 0.06, pick(cols, v, f));
  } else if (kind === 'com') {
    if (L === 1) {
      stripedAwning(g, B.x0, B.x1, B.wallTop * 0.65, B.z1, 0.13, 0x009c3b, 0xffdf00, 6);
      blade(g, B.x1 - 0.02, 0.08, B.z1, 0.22, 0x5b2a86, 0xb36bff);
      boxy(B.x0 + 0.1, B.top, B.cz, 0.18, 0.12, 0.2, 3);
    } else { pitch(B.crown.cx, B.top, B.crown.cz, B.crown.sx * 0.9, B.crown.sz * 0.8); blade(g, B.x1 - 0.02, 0.25, B.z1, 0.4, 0x009c3b, 0xffdf00); }
  } else {
    const n = 4; for (let k = 0; k < n; k++) frontQuad(g, B, B.x0 + B.sx * (k + 0.5) / n, B.wallTop * 0.45, B.sx / n, B.wallTop * 0.5, pick(cols, v, k + 20));
    if (L >= 2) pitch(B.crown.cx, B.top, B.crown.cz, B.crown.sx * 0.8, B.crown.sz * 0.7);
  }
};

D.nigerian = (g, o, kind) => {
  const B = body(g, o.level), v = o.variant, L = o.level;
  const bright = [0x0f9d58, 0xf2a900, 0xd7263d, 0x1b998b, 0xff6fb5, 0x2a6fdb];
  if (L === 1) {
    frontQuad(g, B, B.cx, 0.04, B.sx, 0.08, pick(bright, v, 1));
    frontQuad(g, B, B.cx, 0.085, B.sx, 0.012, 0xffffff);
    generator(g, B.x1 + 0.08 > 0.95 ? B.x0 - 0.07 : B.x1 + 0.07, 0, B.cz + 0.1);
    g.box(B.x0 + 0.06, B.top, B.z0 + 0.08, 0.06, 0.06, 0.06, 0x555555);
    waterTank(g, B.x0 + 0.06, B.top + 0.06, B.z0 + 0.08, 0x111111, 0.04, 0.06);
    satDish(g, B.x1 - 0.06, B.roof - 0.03, B.cz);
    if (kind === 'com') {
      for (let k = 0; k < 3; k++) { const x = 0.2 + k * 0.3; umbrella(g, x, 0, 0.9, 0.09, pick(bright, v, k + 2), 0.15); g.box(x, 0, 0.9, 0.1, 0.05, 0.06, 0x8a6a42); g.box(x, 0.05, 0.9, 0.08, 0.015, 0.05, pick([0xff6a00, 0xf2c500, 0x0f9d58, 0xd7263d], v, k)); }
      fascia(g, B, B.wallTop * 0.7, B.sx * 0.8, 0.07, 0xf2a900, 0xd7263d, 0);
    }
  } else {
    const c = B.crown;
    for (let k = 0; k < (L === 2 ? 2 : 3); k++) generator(g, c.x0 + 0.08 + k * 0.12, B.top, c.z1 - 0.07);
    waterTank(g, c.x1 - 0.08, B.top, c.z0 + 0.08, 0x111111, 0.05, 0.09);
    if (kind !== 'res' || L === 3) billboard(g, c.cx, B.top, c.z0 + 0.06, Math.min(0.5, c.sx * 0.9), 0.16, [0x0f9d58, 0xffffff, 0xf2a900]);
    frontQuad(g, B, B.cx, 0.1, B.sx, 0.2, pick(bright, v, 4), null, 0, B.gz1);
    if (kind === 'com') { stackedSigns(g, B, B.x1 - 0.09, 0.22, 3, [0xf2a900, 0x0f9d58, 0xd7263d], 0.13, 0.045); }
  }
};

D.jamaican = (g, o, kind) => {
  const B = body(g, o.level), v = o.variant, L = o.level;
  const RG = [0xd7263d, 0xfed100, 0x009b3a];
  const jamFlag = (x, y, z) => { flag(g, x, y, z, 0.12, 0.07, [0x009b3a], 'z'); seg(g, x, y, z + 0.003, x + 0.12, y - 0.07, z + 0.003, 0.01, 0xfed100); seg(g, x, y - 0.07, z + 0.003, x + 0.12, y, z + 0.003, 0.01, 0xfed100); };
  if (L === 1) {
    const h = B.wallTop * 0.5;
    RG.forEach((c, k) => frontQuad(g, B, B.cx, h - k * h / 3 + h / 6 - 0.01, B.sx, h / 3, c));
    if (kind === 'res' || kind === 'com') speakerStack(g, B.x1 + 0.08 > 0.94 ? 0.86 : B.x1 + 0.07, B.z1 + 0.1 > 0.94 ? 0.88 : B.z1 + 0.1, 0.8);
    if (kind === 'com') {
      // jerk drum grill
      cylAxis(g, 0.22, 0.09, 0.9, 0.04, 0.12, 'x', 7, 0x1b1b1b);
      g.box(0.22, 0, 0.9, 0.1, 0.07, 0.006, 0x444444);
      g.box(0.22, 0.13, 0.9, 0.1, 0.004, 0.06, 0xff6a00, 0xff3a00);
      blade(g, B.x0 + 0.02, 0.08, B.z1, 0.2, 0x009b3a, 0xfed100);
    }
    flagPole(g, 0.08, 0.92, 0.38, (x, y, z) => jamFlag(x, y, z));
  } else {
    const c = B.crown;
    for (let k = 0; k < 3; k++) g.box(B.x1 + 0.004, 0, B.z1 - 0.04 - k * 0.04, 0.006, B.top * 0.98, 0.04, RG[k]);
    speakerStack(g, c.cx - 0.08, c.cz, 1.0, 0); speakerStack(g, c.cx + 0.08, c.cz, 1.0, 0);
    g.box(c.cx, B.top, c.cz, c.sx * 0.8, 0.01, c.sz * 0.8, 0x333333);
    speakerStack(g, 0.12, 0.9, 0.8);
    if (kind === 'com') blade(g, B.x1 - 0.02, 0.25, B.z1, 0.4, 0x009b3a, 0xfed100);
  }
};

D.indian = (g, o, kind) => {
  const B = body(g, o.level), v = o.variant, L = o.level;
  const cols = [0xff9933, 0xe63946, 0x138808, 0xf1c40f, 0x8e44ad, 0x2a6fdb];
  if (L === 1) {
    arches(g, B, 2, 0, B.wallTop * 0.45, 0xffffff);
    garland(g, B.x0 + 0.04, B.wallTop * 0.85, B.z1 + 0.02, B.x1 - 0.04, B.wallTop * 0.85, B.z1 + 0.02, 0.05);
    waterTank(g, B.x1 - 0.08, B.top, B.z0 + 0.08, 0x1b1b1b, 0.045, 0.07);
    if (kind === 'com') {
      stackedSigns(g, B, B.cx, B.wallTop * 0.55, 2, [pick(cols, v), pick(cols, v, 3)], B.sx * 0.8, 0.05);
      stripedAwning(g, B.x0, B.x1, B.wallTop * 0.5, B.z1, 0.1, 0xff9933, 0xffffff, 5);
    } else if (kind === 'ind') {
      car(g, 0.5, 0, 0.9, 0.26, 0xff9933, { pickup: true, roof: 0x138808 });
    } else satDish(g, B.x0 + 0.06, B.roof - 0.03, B.cz);
  } else {
    const c = B.crown;
    // rooftop: black water tanks + a little domed chhatri
    waterTank(g, c.x0 + 0.08, B.top, c.z0 + 0.08, 0x1b1b1b, 0.05, 0.08); waterTank(g, c.x1 - 0.08, B.top, c.z0 + 0.08, 0x1b1b1b, 0.05, 0.08);
    for (const [ax, az] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) g.box(c.cx + ax * 0.05, B.top, c.cz + 0.05 + az * 0.05, 0.012, 0.1, 0.012, 0xfff5e0);
    dome(g, c.cx, B.top + 0.1, c.cz + 0.05, 0.08, 0xf7c59f);
    g.cyl(c.cx, B.top + 0.17, c.cz + 0.05, 0.002, 0.008, 0.05, 4, 0xd4a017);
    const floors = clamp(Math.round(B.top / 0.17), 3, 12);
    if (kind === 'res') for (let f = 1; f < floors; f += 2) laundry(g, B.x0 + 0.03, f * 0.17 + 0.12, B.z1 + 0.04, B.x1 - 0.03, f * 0.17 + 0.12, B.z1 + 0.04, v + f);
    else stackedSigns(g, B, B.x1 - 0.1, 0.2, Math.min(5, floors), cols, 0.16, 0.06);
    garland(g, B.x0, 0.2, B.gz1 + 0.02, B.x1, 0.2, B.gz1 + 0.02, 0.04);
  }
};

D.japanese = (g, o, kind) => {
  const B = body(g, o.level), v = o.variant, L = o.level;
  const neon = [0xff4f86, 0x3ef0ff, 0xffe14a, 0x9b5cff, 0x5cff8f];
  const noren = (x, y, z, w) => { g.box(x, y + 0.002, z + 0.02, w + 0.04, 0.01, 0.05, 0x2e3440); for (let k = 0; k < 3; k++) g.quad(x - w / 3 + k * w / 3, y - 0.03, z + 0.012, w / 3 - 0.006, 0.06, 0, 1, 0x1f2d5a); };
  if (L === 1) {
    if (kind === 'res') {
      eave(g, B.cx, B.wallTop - 0.01, B.cz, B.sx, B.sz, 0x3b4252, 0x3b4252, 0.05, 0.05);
      noren(B.cx, B.wallTop * 0.55, B.z1, 0.1);
      vending(g, B.x1 + 0.05 > 0.95 ? 0.9 : B.x1 + 0.05, 0.9, 0xf4f4f4, 0x9fd8ff);
      g.cyl(0.12, 0, 0.88, 0.008, 0.01, 0.08, 4, 0x6b4a2b); g.cone(0.12, 0.06, 0.88, 0.05, 0.06, 6, 0x2f6b3f);
    } else {
      noren(B.cx, B.wallTop * 0.6, B.z1, B.sx * 0.5);
      g.cyl(B.x0 + 0.06, B.wallTop * 0.35, B.z1 + 0.04, 0.03, 0.03, 0.07, 7, 0xd52b1e, 0xff4a2a); // akachochin
      blade(g, B.x1 - 0.02, B.wallTop * 0.25, B.z1, Math.max(0.25, B.wallTop * 0.8), 0x111111, pick(neon, v));
      vending(g, 0.18, 0.92, 0xd52b1e, 0xffffff); vending(g, 0.26, 0.92, 0x2a6fdb, 0xbfe6ff);
    }
  } else {
    const floors = clamp(Math.round(B.top / 0.17), 3, 40);
    if (kind === 'res') {
      // balconies with the obligatory AC units
      for (let f = 1; f < Math.min(floors, 14); f++) { g.box(B.cx, f * 0.17 - 0.03, B.z1 + 0.02, B.sx * 0.9, 0.06, 0.04, 0xdcd6cc); g.box(B.x1 - 0.08, f * 0.17 - 0.03 + 0.06, B.z1 + 0.02, 0.06, 0.04, 0.03, 0xf4f4f4); }
      blade(g, B.x0 + 0.02, 0.2, B.z1, 0.3, 0x111111, pick(neon, v));
    } else {
      blade(g, B.x1 - 0.015, 0.25, B.z1, Math.min(1.1, B.top * 0.55), 0x111111, pick(neon, v));
      blade(g, B.x0 + 0.015, 0.3, B.z1, Math.min(0.8, B.top * 0.4), 0x111111, pick(neon, v, 2));
      stackedSigns(g, B, B.cx, Math.max(0.2, B.top * 0.25), 2, [pick(neon, v, 3), pick(neon, v, 4)], B.sx * 0.5, 0.06);
      const c = B.crown;
      g.box(c.cx, B.top, c.z1 - 0.02, c.sx * 0.8, 0.18, 0.02, 0x222222);
      g.quad(c.cx, B.top + 0.09, c.z1 - 0.009, c.sx * 0.76, 0.16, 0, 1, pick(neon, v, 5), pick(neon, v, 5), 1);
    }
    if (L === 3) { g.cyl(B.crown.cx, B.top, B.crown.cz, 0.006, 0.02, 0.5, 4, 0xe8402a); g.sphere(B.crown.cx, B.top + 0.5, B.crown.cz, 0.012, 0xff2020, 0xff2020, 1, 5, 3); }
    vending(g, B.x1 > 0.85 ? 0.08 : 0.92, 0.94, 0xf4f4f4, 0x9fd8ff);
  }
};

D.korean = (g, o, kind) => {
  const B = body(g, o.level), v = o.variant, L = o.level;
  const neon = [0xff6fb5, 0x3ef0ff, 0xb04cff, 0xffe14a, 0x5cff8f, 0xff5a3a];
  if (L === 1) {
    if (kind === 'res') {
      eave(g, B.cx, B.wallTop - 0.01, B.cz, B.sx, B.sz, 0x2c3440, 0xf2f2f2, 0.06, 0.07);
      g.box(B.cx, B.wallTop + 0.05, B.cz, B.sx * 0.5, 0.014, 0.02, 0xf2f2f2);
      onggi(g, 0.08, 0.92, 5, v);
    } else {
      stackedSigns(g, B, B.cx, 0.04, 3, [pick(neon, v), pick(neon, v, 1), pick(neon, v, 2)], B.sx * 0.86, 0.045);
      blade(g, B.x1 - 0.02, B.wallTop * 0.3, B.z1, B.wallTop * 0.7, 0x111111, pick(neon, v, 3));
      if (kind === 'ind') g.box(B.cx, B.wallTop - 0.04, B.z1 + 0.006, B.sx, 0.04, 0.01, 0x0047a0, 0x2a6fff, 0, 1);
    }
  } else {
    const floors = clamp(Math.round(B.top / 0.17), 3, 40), c = B.crown;
    if (kind === 'com') {
      // facade covered in stacked signboards + a giant screen
      for (let f = 1; f < Math.min(floors, 6); f++) g.box(B.cx, f * 0.17, B.z1 + 0.012, B.sx * 0.94, 0.1, 0.014, pick(neon, v, f), pick(neon, v, f), 0, 1);
      const sw = Math.min(0.7, B.sx * 0.9), sh = Math.min(0.9, B.top * 0.25), sy = B.top * 0.6;
      g.box(B.x1 + 0.012, sy, B.cz, 0.02, sh, sw, 0x111111);
      for (let k = 0; k < 3; k++) g.quad(B.x1 + 0.0235, sy + sh * (k + 0.5) / 3, B.cz, sw * 0.94, sh / 3 * 0.96, 1, 0, pick(neon, v, k + 7), pick(neon, v, k + 7), 1);
    } else if (kind === 'res') {
      // apartment-complex brand stripe + number plate
      g.box(B.x1 + 0.004, B.top - 0.18, B.cz, 0.008, 0.1, B.sz * 0.9, 0x0047a0);
      g.box(B.x1 + 0.004, B.top - 0.24, B.cz, 0.008, 0.03, B.sz * 0.9, 0x34c3a0);
      g.quad(B.x1 + 0.009, B.top - 0.13, B.cz, 0.12, 0.06, 1, 0, 0xffffff, 0xffffff, 0);
      g.box(c.cx, B.top, c.cz, 0.3, 0.08, 0.02, 0x222222, pick(neon, v), 0, 1);
    } else { g.box(B.cx, B.wallTop - 0.08, B.z1 + 0.006, B.sx, 0.06, 0.01, 0x0047a0, 0x2a6fff, 0, 1); }
    blade(g, B.x0 + 0.02, 0.18, B.gz1, 0.3, 0x111111, pick(neon, v, 4));
  }
};

D.italian = (g, o, kind) => {
  const B = body(g, o.level), v = o.variant, L = o.level;
  const SH = pick([0x2f6b3f, 0x3c7a4a, 0x7a9a5a, 0x4a6f8a], v), TERRA = 0xb5532a;
  if (L === 1) {
    for (const s of [-1, 1]) shutters(g, B, B.cx + s * B.sx * 0.26, B.wallTop * 0.6, 0.07, 0.09, SH);
    flowerBox(g, B.cx + B.sx * 0.26, B.wallTop * 0.42, B.z1 + 0.015, 0.1);
    if (!B.pitched) g.pyramid(B.cx, B.top, B.cz, B.sx + 0.06, B.sz + 0.06, 0.1, TERRA);
    if (kind === 'com') {
      stripedAwning(g, B.x0, B.x1, B.wallTop * 0.42, B.z1, 0.12, 0x009246, 0xffffff, 7);
      for (const x of [0.25, 0.7]) { umbrella(g, x, 0, 0.92, 0.07, 0xffffff, 0.15); g.cyl(x, 0, 0.92, 0.03, 0.03, 0.05, 6, 0xeeeeee); }
      flagV(g, B.x1 - 0.12, B.wallTop * 0.98, B.z1 + 0.02, 0.12, 0.03, [0x009246, 0xffffff, 0xce2b37]);
    } else if (kind === 'res') {
      pole(g, 0.92, 0, 0.92, 0.3, 0x8a6a42, 0.005);
      laundry(g, B.x1, B.wallTop * 0.8, B.z1 - 0.02, 0.92, 0.29, 0.92, v);
      g.cyl(0.1, 0, 0.9, 0.025, 0.02, 0.04, 6, 0xb5532a); g.sphere(0.1, 0.06, 0.9, 0.03, 0x3f8f35, null, 0, 6, 4);
    } else flagV(g, B.cx - 0.15, B.wallTop * 0.95, B.z1 + 0.012, 0.3, 0.06, [0x009246, 0xffffff, 0xce2b37]);
  } else {
    const floors = clamp(Math.round(B.top / 0.16), 3, 10);
    const fh = B.wallTop / Math.max(floors, 1);
    for (let f = 1; f < Math.min(floors, 7); f++) for (const s of [-1, 1]) shutters(g, B, B.cx + s * B.sx * 0.26, f * fh + fh * 0.5, 0.06, fh * 0.5, SH);
    for (let f = 1; f < Math.min(floors, 7); f += 2) { g.box(B.cx, f * fh, B.z1 + 0.035, B.sx * 0.7, 0.012, 0.07, 0xe9dcc4); flowerBox(g, B.cx, f * fh + 0.012, B.z1 + 0.06, B.sx * 0.6); }
    if (floors > 3) laundry(g, B.x0 + 0.03, fh * 2.8, B.z1 + 0.05, B.x1 - 0.03, fh * 2.8, B.z1 + 0.05, v);
    const c = B.crown;
    g.pyramid(c.cx, B.top, c.cz, c.sx + 0.05, c.sz + 0.05, L === 3 ? 0.18 : 0.1, TERRA);
    if (kind === 'com') { stripedAwning(g, B.x0, B.x1, Math.min(0.2, B.gh), B.gz1, 0.1, 0x009246, 0xffffff, 7); }
    if (L === 3) { pole(g, c.cx, B.top + 0.18, c.cz, 0.3, 0xdddddd); flagV(g, c.cx + 0.004, B.top + 0.46, c.cz, 0.15, 0.09, [0x009246, 0xffffff, 0xce2b37]); }
  }
};

D.german = (g, o, kind) => {
  const B = body(g, o.level), v = o.variant, L = o.level;
  const roofC = pick([0x7a2e1f, 0x8b3a2a, 0x4a4a4a], v);
  if (L === 1) {
    if (kind !== 'ind') {
      fachwerk(g, B, B.x0, B.x1, 0.02, B.wallTop, 2);
      fachwerkSide(g, B, 0.02, B.wallTop, 2);
      if (!B.pitched) steepRoof(g, B, B.wallTop, 0.28, roofC);
      flowerBox(g, B.cx, B.wallTop * 0.42, B.z1 + 0.016, 0.14, [0xd7263d, 0xd7263d, 0xffffff]);
    }
    if (kind === 'com') {
      // pretzel sign on a wrought-iron bracket + beer bench
      seg(g, B.x1 - 0.02, B.wallTop * 0.8, B.z1, B.x1 - 0.02, B.wallTop * 0.8, B.z1 + 0.09, 0.008, 0x222222);
      g.sphere(B.x1 - 0.02, B.wallTop * 0.8 - 0.05, B.z1 + 0.08, 0.035, 0xb5651d, null, 0, 6, 4);
      g.box(0.5, 0.04, 0.9, 0.3, 0.01, 0.07, 0xc9a06a); g.box(0.5, 0, 0.9, 0.02, 0.04, 0.05, 0x8a6a42);
      g.box(0.5, 0.025, 0.85, 0.3, 0.008, 0.025, 0xc9a06a); g.box(0.5, 0.025, 0.95, 0.3, 0.008, 0.025, 0xc9a06a);
    }
    if (kind === 'ind') solarPanels(g, B.cx, B.roof, B.cz, B.sx * 0.8, B.sz, 3);
    recycleBins(g, 0.06, 0.92);
  } else if (L === 2) {
    const floors = clamp(Math.round(B.wallTop / 0.17), 2, 4);
    if (kind !== 'ind') { fachwerk(g, B, B.x0, B.x1, B.wallTop - floors * 0.17, B.wallTop, floors); steepRoof(g, B, B.top, 0.32, roofC); }
    else solarPanels(g, B.cx, B.top, B.cz, B.sx * 0.8, B.sz, 3);
    if (kind === 'com') fascia(g, B, 0.18, B.sx * 0.6, 0.05, 0x1b1b1b, 0xffce00, 0);
    recycleBins(g, 0.06, 0.93);
  } else {
    const c = B.crown;
    g.pyramid(c.cx, B.top, c.cz, c.sx + 0.02, c.sz + 0.02, 0.45, 0x5f9e8a);
    g.cyl(c.cx, B.top + 0.4, c.cz, 0.004, 0.012, 0.25, 4, 0xd4af37);
    g.box(B.cx, B.top * 0.5, B.z1 + 0.012, 0.12, 0.12, 0.02, 0xffffff, 0xffffee, 0);
    g.box(B.cx, B.top * 0.5 + 0.06, B.z1 + 0.024, 0.004, 0.05, 0.004, 0x111111);
    recycleBins(g, 0.06, 0.93);
  }
};

D.american = (g, o, kind) => {
  const B = body(g, o.level), v = o.variant, L = o.level;
  const truckC = pick([0xb22234, 0x1d3f8f, 0x3a3a3a, 0xf4f4f4, 0x6b4423], v);
  if (L === 1) {
    if (kind === 'com') {
      // chrome diner band + red neon
      g.box(B.cx, B.wallTop * 0.35, B.z1 + 0.004, B.sx + 0.01, 0.03, 0.012, 0xd8dde2);
      g.box(B.cx, B.wallTop - 0.012, B.z1 + 0.008, B.sx, 0.01, 0.01, 0xff2a2a, 0xff2a2a, 0, 1);
      blade(g, B.x1 - 0.02, B.wallTop * 0.5, B.z1, 0.3, 0xb22234, 0xffffff);
      car(g, 0.25, 0, 0.9, 0.24, truckC, { pickup: true });
    } else if (kind === 'res') {
      g.box(B.cx, B.wallTop * 0.55, B.z1 + 0.06, B.sx + 0.04, 0.015, 0.12, 0x8a6a42);
      for (const s of [-1, 1]) g.box(B.cx + s * (B.sx / 2), 0, B.z1 + 0.11, 0.015, B.wallTop * 0.55, 0.015, 0xffffff);
      car(g, 0.78, 0, 0.9, 0.28, truckC, { pickup: true, ry: 0 });
      flagPole(g, 0.08, 0.9, 0.4, (x, y, z) => usFlag(g, x, y, z, 0.13, 0.08));
      g.box(0.4, 0, 0.97, 0.008, 0.06, 0.008, 0x555555); g.box(0.4, 0.06, 0.97, 0.03, 0.02, 0.04, 0x3c3b6e);
    } else { pumpjack(g, 0.5, 0.88); }
  } else {
    const c = B.crown;
    star(g, c.cx, B.top + 0.1, c.cz, 0.09, 0xd4af37, 0xffd700, 0);
    star(g, c.cx, B.top + 0.1, c.cz, 0.09, 0xd4af37, 0xffd700, 0, Math.PI / 2);
    pole(g, c.x0 + 0.05, B.top, c.z1 - 0.05, 0.4, 0xe5e5e5);
    usFlag(g, c.x0 + 0.054, B.top + 0.38, c.z1 - 0.05, 0.2, 0.12);
    if (kind !== 'res') billboard(g, B.cx, Math.max(0, Math.min(B.top, 0)), 0.94, 0.4, 0.14, [0xb22234, 0xffffff, 0x3c3b6e]);
    if (kind === 'ind') pumpjack(g, 0.2, 0.9);
    else car(g, 0.8, 0, 0.92, 0.24, truckC, { pickup: true });
  }
};

D.emirati = (g, o, kind) => {
  const B = body(g, o.level), v = o.variant, L = o.level;
  const GOLD = 0xd4af37, sport = pick([0xff7a00, 0x9be22d, 0xffd700, 0xe10600, 0x1b1b1b], v);
  if (L === 1) {
    g.box(B.cx, B.wallTop - 0.02, B.cz, B.sx + 0.03, 0.025, B.sz + 0.03, GOLD);
    arches(g, B, 2, 0, B.wallTop * 0.5, GOLD);
    if (kind !== 'ind') dome(g, B.cx, B.roof, B.cz, Math.min(0.14, B.sx * 0.3), GOLD);
    palm(g, 0.1, 0, 0.88, 0.38);
    if (kind !== 'ind') car(g, 0.68, 0, 0.9, 0.24, sport, { roof: sport });
  } else {
    const c = B.crown;
    for (let k = 1; k <= 2; k++) g.box(B.cx, B.top * k / 3, B.cz, B.sx + 0.02, 0.02, B.sz + 0.02, GOLD);
    if (L === 2) { dome(g, c.cx, B.top, c.cz, Math.min(0.16, c.sx * 0.35), GOLD); g.cyl(c.cx, B.top + 0.15, c.cz, 0.002, 0.008, 0.08, 4, GOLD); }
    else {
      // Burj-style needle
      g.cyl(c.cx, B.top, c.cz, c.sx * 0.25, c.sx * 0.34, 0.35, 6, 0xd8dde2);
      g.cyl(c.cx, B.top + 0.35, c.cz, c.sx * 0.12, c.sx * 0.22, 0.4, 6, 0xd8dde2);
      g.cyl(c.cx, B.top + 0.75, c.cz, 0.006, c.sx * 0.1, 0.9, 6, GOLD);
      g.sphere(c.cx, B.top + 1.66, c.cz, 0.012, 0xffffff, 0xffffff, 1, 5, 3);
    }
    palm(g, 0.08, 0, 0.92, 0.42); palm(g, 0.92, 0, 0.92, 0.42);
    if (kind === 'com') car(g, 0.5, 0, 0.93, 0.24, sport, { roof: sport });
  }
};

D.danish = (g, o, kind) => {
  const B = body(g, o.level), v = o.variant, L = o.level;
  const facade = pick([0xf2c14e, 0xe86a33, 0xd7263d, 0x5fa8d3, 0xf7f1e3, 0x8fbf6a], v);
  const dk = (x, y, z) => nordicFlag(g, x, y, z, 0.11, 0.075, 0xc8102e, 0xffffff);
  if (L === 1) {
    if (kind !== 'ind') {
      frontQuad(g, B, B.cx, B.wallTop / 2, B.sx, B.wallTop, facade, null, 0, B.z1 - 0.003);
      gableFront(g, B, B.wallTop, 0.2, facade);
      if (!B.pitched) steepRoof(g, B, B.wallTop, 0.2, 0x3a3a3a);
      for (const s of [-1, 1]) frontQuad(g, B, B.cx + s * B.sx * 0.24, B.wallTop * 0.55, 0.07, 0.09, 0x35586e, 0xffc070);
    } else miniTurbine(g, B.x1 - 0.08, B.roof, B.cz);
    bike(g, 0.3, 0, 0.92, pick([0x2a6fdb, 0x1b1b1b, 0xc8102e, 0x2a9d8f], v));
    if (kind === 'com') {
      // pølsevogn — the hot dog wagon
      g.box(0.78, 0.02, 0.88, 0.16, 0.09, 0.09, 0xffffff); g.box(0.78, 0.11, 0.88, 0.18, 0.012, 0.11, 0xc8102e);
      g.quad(0.78, 0.07, 0.926, 0.12, 0.03, 0, 1, 0xc8102e, 0xff4040, 0);
      for (const s of [-1, 1]) cylAxis(g, 0.78 + s * 0.05, 0.02, 0.88, 0.02, 0.1, 'z', 6, 0x222222);
    } else if (kind === 'res') flagPole(g, 0.9, 0.9, 0.4, dk);
  } else {
    const c = B.crown;
    if (L === 2) {
      // stepped gable on the front
      for (let k = 0; k < 3; k++) g.box(B.cx, B.top + k * 0.07, B.z1 - 0.03, B.sx * (0.85 - k * 0.25), 0.07, 0.05, facade);
      frontQuad(g, B, B.cx, B.top + 0.1, 0.05, 0.06, 0x35586e, 0xffc070, 0, B.z1 - 0.004);
      steepRoof(g, B, B.top, 0.2, 0x3a3a3a);
    } else {
      g.cyl(c.cx, B.top, c.cz, c.sx * 0.3, c.sx * 0.3, 0.12, 8, 0x5f9e8a);
      g.cone(c.cx, B.top + 0.12, c.cz, c.sx * 0.3, 0.7, 8, 0x5f9e8a);
      g.sphere(c.cx, B.top + 0.84, c.cz, 0.02, 0xd4af37, null, 0, 6, 4);
    }
    for (let k = 0; k < 2; k++) bike(g, 0.2 + k * 0.08, 0, 0.94, pick([0x2a6fdb, 0x1b1b1b, 0xc8102e, 0x2a9d8f, 0xf2c14e], v, k), Math.PI / 2);
    if (kind === 'ind') miniTurbine(g, c.x1 - 0.08, B.top, c.cz);
  }
};

// ---------- register ----------
for (const c of CULTURES) {
  const fn = D[c.id];
  ZONE_STYLES[c.id] = { palette: c.palette, decorate: fn || null };
}
export const DECORATORS = D;
