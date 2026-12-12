// Procedural building models. Each model fn draws into a GB in footprint-local coords.
// fn(g, b) where b = { w, h, level, variant, rot, style, palette }  (w,h in tiles; front faces +z)
//
// Grown zone models (res / com / ind) have 6 hand-designed variants per level ("design = (variant-1) % 6");
// any higher variant numbers only reshuffle colours, so raising VARIANTS in cityMesh adds colour variety for free.
// District palettes (opts.palette = {walls, roofs, accent}) replace the default colour sets deterministically.
import { GB, SURF, litVariant } from './geo.js';

const GLS = SURF.GLASS, MET = SURF.METAL, GLO = SURF.GLOSS, LED = SURF.LED;
const PI = Math.PI;

// ---------- colour library (sRGB hex) ----------
const WALLS = [0xf7f0e3, 0xf3e0c4, 0xf2cfb0, 0xe8d2ad, 0xdcebe3, 0xd7e6ef, 0xf6e2a6, 0xf1c8b8, 0xe7dcef, 0xfaf7f0];
const ROOFS = [0xb8552f, 0xc96d3d, 0x8f3d2b, 0x4b5866, 0x2f716b, 0x6a4a3a, 0x9c3f2c];
const ACCENT = [0x1f9e89, 0xe76f51, 0xe9b949, 0x2a5d7c, 0x3d7dd8, 0xd94f70, 0x6aa84f, 0xf08a24];
const BRIGHT = [0xd9553b, 0xf2b134, 0x3c7a9c, 0xe98a3d, 0x5f9e6e, 0xf0e4c8, 0xb64a5a, 0x7fb3c8];
const OFFICE = [0xe4e1da, 0xd8d2c4, 0xc9cdd2, 0xefe9de, 0xd6c3a5, 0xb9c3c9];
const INDW = [0xc9c3b6, 0xb7bcb8, 0xd3c7ae, 0xa9b2b6, 0xc7b8a2, 0xd9d6cf];
const GLASS = [0x2d4a5e, 0x35566b, 0x2a4458, 0x3d5f73, 0x24394a];
const TGLASS = [0x5d86a6, 0x4f7c99, 0x6e93ad, 0x3f6a8a, 0x7da2ba, 0x4a6f7e];
const WARM = 0xffcf87, COOL = 0xdfeaff, TRIM = 0xfbf8f1, WOOD = 0x8f5e3c, DWOOD = 0x5e3d28, DARK = 0x2d3238, CONC = 0xc9c4ba;
const GRASS = 0x86b85e, STONE = 0xdcd2bf, PAVE = 0xc8c0b0, ASPH = 0x4a4e54, LEAF = 0x4f9a3f, LEAF2 = 0x67b24b, HEDGE = 0x4d8a3b;
const WATER = 0x38bdd8, WATER_N = 0x0f6d94, METAL = 0xb9c0c6, STEEL = 0x8e979e, ROOFG = 0x8a9096;

const RES_PAL = { walls: WALLS, roofs: ROOFS, accent: ACCENT };
const COM_PAL = { walls: OFFICE, roofs: [0x4b5866, 0x6b7480, 0x3a4048, 0x8f3d2b], accent: ACCENT };
const IND_PAL = { walls: INDW, roofs: [0x7d868d, 0x6b747b, 0x8f989e, 0x5f676d], accent: [0xf08a24, 0x2a5d7c, 0x1f9e89, 0xd9553b, 0xe9b949] };

const pick = (arr, v, s = 0) => arr[(((v + s * 7) % arr.length) + arr.length) % arr.length];
const dimHex = (c, k) => (Math.round(((c >> 16) & 255) * k) << 16) | (Math.round(((c >> 8) & 255) * k) << 8) | Math.round((c & 255) * k);
const R = (v, s) => { const x = Math.sin(v * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x); };
const rng = (seed) => { let s = Math.abs(Math.floor(seed * 9301 + 49297)) % 233280 || 7; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; };

export const MODELS = {};

// Zone-building style decorators (districts / cultures). Modules register:
//   ZONE_STYLES[styleId] = { palette?: {walls:[hex..], roofs:[hex..], accent:[hex..]}, decorate?(gb, opts, kind) }
// opts = {w,h,level,variant,rot:0,style}; kind = 'res'|'com'|'ind'. decorate adds extra geometry (lanterns, signs,
// onion domes, awnings...) in footprint-local coords (0..w, 0..h), after the base model is built.
export const ZONE_STYLES = {};

// deterministic palette for a zone building: district palette wins, else the default set for its kind
function pal(b, def) {
  const P = b.palette || null;
  const W = (P && P.walls && P.walls.length) ? P.walls : def.walls;
  const Rf = (P && P.roofs && P.roofs.length) ? P.roofs : def.roofs;
  const A = (P && P.accent && P.accent.length) ? P.accent : def.accent;
  const v = (b.variant || 1) - 1 + (b.level || 1) * 3;
  const p = (arr, k) => arr[(v * 5 + k * 3) % arr.length];
  return { wall: p(W, 0), wall2: p(W, 1), wall3: p(W, 2), roof: p(Rf, 0), roof2: p(Rf, 1), acc: p(A, 0), acc2: p(A, 1), acc3: p(A, 2), styled: !!P, W, A, Rf };
}

// ---------- prop templates (built once, stamped everywhere) ----------
const TPL = {};
const tpl = (name, fn) => TPL[name] || (TPL[name] = GB.template(fn));
function frond(g, ox, oy, oz, a, L, w, droop, color) {
  const dx = Math.cos(a), dz = Math.sin(a), px = -dz * w, pz = dx * w;
  const p0 = [ox, oy, oz], pm = [ox + dx * L * 0.5, oy + 0.03, oz + dz * L * 0.5], p1 = [ox + dx * L, oy - droop, oz + dz * L];
  const pl = [pm[0] + px, pm[1] - 0.014, pm[2] + pz], pr = [pm[0] - px, pm[1] - 0.014, pm[2] - pz];
  g.poly([p0, pl, pm], color, [0, 1, 0]); g.poly([pm, pl, p1], color, [0, 1, 0]);
  g.poly([p0, pm, pr], color, [0, 1, 0]); g.poly([pm, p1, pr], color, [0, 1, 0]);
}
const T_PALM = () => tpl('palm', g => {
  const tr = 0x8d6e4f;
  // capless trunk segments (tops hidden by the next segment / the crown)
  g.cyl(0, 0, 0, 0.012, 0.018, 0.17, 5, tr, null, 0, 0, false, false); g.cyl(0.01, 0.17, 0, 0.011, 0.012, 0.15, 5, tr, null, 0, 0, false, false); g.cyl(0.026, 0.32, 0, 0.009, 0.011, 0.13, 5, 0x9a7a58, null, 0, 0, false, false);
  for (let i = 0; i < 8; i++) frond(g, 0.034, 0.45, 0, i / 8 * PI * 2 + 0.2, 0.17 + (i % 2) * 0.03, 0.03, 0.08, i % 2 ? 0x3f9a45 : 0x5cb84e);
  g.oct(0.034, 0.435, 0, 0.022, 0x6b4a2a, 0.8);
});
const T_TREE = () => tpl('tree', g => {
  g.cyl(0, 0, 0, 0.011, 0.017, 0.14, 5, 0x7a5a3c, null, 0, 0, false, false);
  g.ico(0, 0.2, 0, 0.1, LEAF, 0.9); g.ico(0.035, 0.27, 0.02, 0.065, LEAF2, 0.9); g.ico(-0.04, 0.17, -0.03, 0.06, 0x3f8a3a);
});
const T_CYPRESS = () => tpl('cypress', g => { g.cyl(0, 0, 0, 0.008, 0.01, 0.05, 4, 0x6a4a30, null, 0, 0, false, false); g.ico(0, 0.16, 0, 0.05, 0x3a7a3a, 2.4); });
const T_BUSH = () => tpl('bush', g => { g.ico(0, 0.03, 0, 0.045, 0x4f8f3f, 0.75); g.oct(0.03, 0.03, 0.02, 0.03, 0x66a84a, 0.9); });
const T_FLOWERBUSH = () => tpl('fbush', g => { g.ico(0, 0.03, 0, 0.042, 0x4f8f3f, 0.75); for (let i = 0; i < 4; i++) g.oct(Math.cos(i * 1.7) * 0.026, 0.05, Math.sin(i * 1.7) * 0.026, 0.013, 0xffffff); });
const T_CAR = () => tpl('car', g => {
  g.box(0, 0.012, 0, 0.19, 0.034, 0.095, 0xffffff, null, 0, 0, GLO);
  g.box(-0.01, 0.046, 0, 0.1, 0.03, 0.085, 0x1c2633, null, 0, 0, GLS);
  g.box(-0.012, 0.075, 0, 0.088, 0.006, 0.08, 0xffffff, null, 0, 0, GLO);
  for (const sx of [-0.06, 0.06]) g.box(sx, 0, 0, 0.036, 0.026, 0.102, 0x161616); // axle = both wheels
  for (const sz of [-0.03, 0.03]) { g.quad(0.0955, 0.029, sz, 0.02, 0.01, 1, 0, 0xfff6dd, 0xfff0c0); g.quad(-0.0955, 0.03, sz, 0.02, 0.008, -1, 0, 0x770000, 0xff2a2a); }
});
const T_TRUCK = () => tpl('truck', g => {
  g.box(0.12, 0.015, 0, 0.08, 0.075, 0.1, 0xffffff, null, 0, 0, GLO);
  g.box(0.155, 0.055, 0, 0.012, 0.03, 0.085, 0x1c2633, null, 0, 0, GLS);
  g.box(-0.06, 0.02, 0, 0.27, 0.1, 0.105, 0xe9e9e9);
  for (const x of [-0.14, -0.1, 0.12]) g.box(x, 0, 0, 0.034, 0.03, 0.112, 0x161616);
  g.quad(0.1605, 0.036, 0, 0.07, 0.012, 1, 0, 0xfff6dd, 0xfff0c0);
});
const T_UMBRELLA = () => tpl('umb', g => {
  g.cyl(0, 0, 0, 0.022, 0.022, 0.035, 6, 0xffffff); g.cyl(0, 0, 0, 0.003, 0.003, 0.1, 3, 0xeeeeee, null, 0, 0, false, false);
  g.cone(0, 0.085, 0, 0.065, 0.03, 8, 0xffffff);
  for (const a of [0, 2.1, 4.2]) g.box(Math.cos(a) * 0.035, 0, Math.sin(a) * 0.035, 0.014, 0.022, 0.014, 0x3a3a3a);
});
const T_AC = () => tpl('ac', g => { g.box(0, 0, 0, 0.045, 0.03, 0.032, 0xd8dadb); g.quad(0, 0.015, 0.0165, 0.024, 0.022, 0, 1, 0x3a3f44); });
const T_TANK = () => tpl('tank', g => { g.box(0, 0, 0, 0.05, 0.03, 0.05, 0x666b70); g.cyl(0, 0.03, 0, 0.032, 0.032, 0.05, 7, 0xdfe3e6, null, 0, 0, false, false); g.cyl(0, 0.08, 0, 0, 0.034, 0.016, 7, 0xc9cfd4, null, 0, 0, true); });
const T_CONTAINER = () => tpl('cont', g => {
  g.box(0, 0, 0, 0.2, 0.062, 0.07, 0xffffff);
  for (let i = -2; i <= 2; i++) { g.quad(i * 0.036, 0.031, 0.0355, 0.006, 0.058, 0, 1, 0xd0d0d0); g.quad(i * 0.026, 0.031, -0.0355, 0.006, 0.058, 0, -1, 0xd0d0d0); }
  g.quad(0.1005, 0.031, 0, 0.066, 0.058, 1, 0, 0xbbbbbb);
});
const T_FORKLIFT = () => tpl('fork', g => {
  g.box(0, 0.01, 0, 0.06, 0.03, 0.04, 0xf2b134); g.box(-0.01, 0.04, 0, 0.03, 0.03, 0.036, 0x2d3238);
  g.box(0.035, 0, 0, 0.006, 0.09, 0.03, 0x333333); g.box(0.05, 0.005, 0, 0.03, 0.004, 0.03, 0x555555);
  for (const x of [-0.02, 0.02]) for (const z of [-0.022, 0.022]) g.box(x, 0, z, 0.018, 0.016, 0.008, 0x161616);
});
const T_LOUNGER = () => tpl('loung', g => { g.box(0, 0.012, 0, 0.07, 0.008, 0.026, 0xffffff); g.box(-0.032, 0.012, 0, 0.012, 0.03, 0.026, 0xffffff, null, 0); });
const T_PALLETS = () => tpl('pall', g => { g.box(0, 0, 0, 0.06, 0.012, 0.06, 0xb08a5a); g.box(0, 0.012, 0, 0.055, 0.045, 0.055, 0xc9a77a); g.box(0.07, 0, 0, 0.06, 0.012, 0.06, 0xb08a5a); g.box(0.07, 0.012, 0, 0.055, 0.03, 0.055, 0x7f9fb8); });

// current footprint (set by the MODELS wrapper) so foliage never spills onto roads
const FP = { w: 1, h: 1 };
const edgeD = (x, z) => Math.min(x, z, FP.w - x, FP.h - z);
const fit = (x, z, s, R) => Math.max(0.3, Math.min(s, (edgeD(x, z) - 0.02) / R));
const palm = (g, x, z, s = 1, ry = 0) => g.stamp(T_PALM(), x, 0, z, ry, fit(x, z, s, 0.24));
const tree = (g, x, z, s = 1, ry = 0) => g.stamp(T_TREE(), x, 0, z, ry, fit(x, z, s, 0.15));
const cypress = (g, x, z, s = 1) => g.stamp(T_CYPRESS(), x, 0, z, 0, s);
const bush = (g, x, z, s = 1, y = 0) => g.stamp(T_BUSH(), x, y, z, x * 7, s);
const fbush = (g, x, z, tint, s = 1) => g.stamp(T_FLOWERBUSH(), x, 0, z, x * 5, s, null) && null;
const car = (g, x, z, ry, color, y = 0) => g.stamp(T_CAR(), x, y, z, ry, 1, color);
const truck = (g, x, z, ry, color) => g.stamp(T_TRUCK(), x, 0, z, ry, 1, color);
const umbrella = (g, x, z, color, y = 0, s = 1) => g.stamp(T_UMBRELLA(), x, y, z, 0, s, color);
const ac = (g, x, y, z, ry = 0) => g.stamp(T_AC(), x, y, z, ry);
const tank = (g, x, y, z, s = 1) => g.stamp(T_TANK(), x, y, z, 0, s);
const container = (g, x, y, z, ry, color) => g.stamp(T_CONTAINER(), x, y, z, ry, 1, color);
const CARS = [0xd23a3a, 0xf2f2f2, 0x2b5fae, 0x1d1d1f, 0xe8b931, 0x9aa4ad, 0x3f8f6a, 0xe76f51];
const CONT = [0xc0392b, 0x2980b9, 0x27ae60, 0xf39c12, 0x8e44ad, 0x16a085, 0xd35400, 0x34495e];

// ---------- facade helpers ----------
// run fn on each side of box (cx,cz,sx,sz). fn(g, L, side) works in local coords: wall plane z=0, x∈[-L/2,L/2], facing +z
// side 0 = front (+z), 1 = +x, 2 = back (-z), 3 = -x. mask bit (1<<side).
function sides(g, cx, cz, sx, sz, fn, mask = 15) {
  if (mask & 1) g.at(cx, cz + sz / 2, 0, gg => fn(gg, sx, 0));
  if (mask & 2) g.at(cx + sx / 2, cz, PI / 2, gg => fn(gg, sz, 1));
  if (mask & 4) g.at(cx, cz - sz / 2, PI, gg => fn(gg, sx, 2));
  if (mask & 8) g.at(cx - sx / 2, cz, -PI / 2, gg => fn(gg, sz, 3));
}
// a window on a local facade (z=0 plane). o = {frame, glass, lit, r, litP, sill, shut, mull, ww, wh}
function win(g, x, yc, ww, wh, o) {
  if (o.frame != null) g.quad(x, yc, 0.003, ww + 0.016, wh + 0.016, 0, 1, o.frame, null, 0, 0);
  const on = o.r() < (o.litP ?? 0.5);
  g.quad(x, yc, 0.0055, ww, wh, 0, 1, o.glass ?? 0x2d4a5e, on ? litVariant(o.lit ?? WARM, o.r()) : null, 0, GLS);
  if (o.mull) { g.quad(x, yc, 0.007, 0.006, wh, 0, 1, o.frame ?? TRIM, null, 0, 0); if (o.mull > 1) g.quad(x, yc + wh * 0.1, 0.007, ww, 0.006, 0, 1, o.frame ?? TRIM, null, 0, 0); }
  if (o.sill != null) { const sy = yc - wh / 2 - 0.006; g.quad(x, sy - 0.005, 0.018, ww + 0.026, 0.01, 0, 1, o.sill, null, 0, 0); g.poly([[x - ww / 2 - 0.013, sy, 0], [x + ww / 2 + 0.013, sy, 0], [x + ww / 2 + 0.013, sy, 0.018], [x - ww / 2 - 0.013, sy, 0.018]], o.sill, [0, 1, 0]); }
  if (o.shut != null) { const sw = ww * 0.46; g.quad(x - ww / 2 - sw / 2 - 0.004, yc, 0.004, sw, wh + 0.006, 0, 1, o.shut, null, 0, 0); g.quad(x + ww / 2 + sw / 2 + 0.004, yc, 0.004, sw, wh + 0.006, 0, 1, o.shut, null, 0, 0); }
  if (o.box != null) g.box(x, yc - wh / 2 - 0.03, 0.016, ww + 0.02, 0.022, 0.026, o.box); // flower box
}
function row(g, L, yc, n, o, pad = 0) {
  const ww = o.ww ?? (L - pad * 2) / n * 0.5, wh = o.wh ?? 0.08;
  for (let i = 0; i < n; i++) { if (o.skip && o.skip(i)) continue; win(g, -L / 2 + pad + (L - pad * 2) * (i + 0.5) / n, yc, ww, wh, o); }
}
function door(g, x, h, w, color, lamp = true, y = 0) {
  g.quad(x, y + h / 2 + 0.003, 0.004, w + 0.016, h + 0.012, 0, 1, TRIM);
  g.quad(x, y + h / 2, 0.006, w, h, 0, 1, color);
  if (lamp) g.quad(x + w / 2 + 0.018, y + h * 0.8, 0.007, 0.012, 0.016, 0, 1, 0xfff1c9, 0xffc46b);
}
function lawn(g, color = GRASS, m = 0.05) { g.flat(0.5, 0.004, 0.5, 1 - m * 2, 1 - m * 2, color); }
function pave(g, color = PAVE, m = 0.04) { g.flat(0.5, 0.004, 0.5, 1 - m * 2, 1 - m * 2, color); }
function hedge(g, x0, z0, x1, z1, h = 0.045, c = HEDGE) { g.beam(x0, z0, x1, z1, 0, 0.035, h, c); }
function parapet(g, cx, y, cz, sx, sz, h, c, t = 0.018) {
  g.box(cx, y, cz + sz / 2 - t / 2, sx, h, t, c); g.box(cx, y, cz - sz / 2 + t / 2, sx, h, t, c);
  g.box(cx + sx / 2 - t / 2, y, cz, t, h, sz - 2 * t, c); g.box(cx - sx / 2 + t / 2, y, cz, t, h, sz - 2 * t, c);
}
// tilted solar panel; low edge toward +z
function solar(g, cx, y, cz, w, d, tilt = 0.35, color = 0x1d3a66) {
  const c = Math.cos(tilt), s = Math.sin(tilt), hz = d / 2 * c, t = 0.008;
  const cs = [[cx - w / 2, y, cz + hz], [cx + w / 2, y, cz + hz], [cx + w / 2, y + d * s, cz - hz], [cx - w / 2, y + d * s, cz - hz]];
  const all = [...cs.map(p => [p[0], p[1] - t, p[2]]), ...cs];
  g.hexa([all[0], all[1], all[2], all[3], all[4], all[5], all[6], all[7]].map(p => p), [0xaab2ba, color], null, 0, false, GLS);
  g.box(cx, y - 0.03, cz - hz * 0.6, 0.008, d * s + 0.03, 0.008, 0x777777);
}
function roofJunk(g, cx, y, cz, sx, sz, r, n = 3) {
  for (let i = 0; i < n; i++) {
    const x = cx + (r() - 0.5) * sx * 0.7, z = cz + (r() - 0.5) * sz * 0.7, k = r();
    if (k < 0.45) ac(g, x, y, z, r() * PI);
    else if (k < 0.7) tank(g, x, y, z, 0.9 + r() * 0.4);
    else g.box(x, y, z, 0.05 + r() * 0.06, 0.03 + r() * 0.03, 0.05 + r() * 0.05, 0xb7b9b8);
  }
}
// curtain-wall shaft: glass box + floor spandrels + mullions + lit window overlays (only lit ones cost tris)
function curtain(g, cx, cz, sx, sz, y0, floors, fh, o) {
  const H = floors * fh, glass = o.glass, r = o.r;
  g.box(cx, y0, cz, sx, H, sz, glass, null, 0, 0, GLS);
  const bandH = fh * (o.band ?? 0.22), bandC = o.bandC ?? 0xe8ecef, cols = o.cols ?? 4;
  sides(g, cx, cz, sx, sz, (g, L) => {
    for (let f = 0; f <= floors; f++) if (f % (o.bandEvery || 1) === 0) g.quad(0, y0 + f * fh, 0.003, L + 0.004, bandH, 0, 1, bandC, null, 0, o.bandSurf ?? 0);
    const mc = o.mullCols ?? cols;
    for (let c = 1; c < mc; c++) g.quad(-L / 2 + L * c / mc, y0 + H / 2, 0.004, o.mullW ?? 0.008, H, 0, 1, o.mullC ?? bandC, null, 0, o.mullSurf ?? 0);
    for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
      if (r() < (o.litP ?? 0.4)) g.quad(-L / 2 + L * (c + 0.5) / cols, y0 + f * fh + fh * 0.55, 0.0025, L / cols * 0.86, fh * 0.62, 0, 1, glass, litVariant(o.lit ?? COOL, r()), 0, GLS);
    }
  });
}
// punched-window shaft: wall box + window grid
function punched(g, cx, cz, sx, sz, y0, floors, fh, o) {
  g.box(cx, y0, cz, sx, floors * fh, sz, o.wall);
  sides(g, cx, cz, sx, sz, (g, L, s) => {
    const n = o.cols ?? Math.max(2, Math.round(L / 0.14));
    for (let f = 0; f < floors; f++) row(g, L, y0 + f * fh + fh * 0.55, n, { ...o, wh: fh * (o.whk ?? 0.55), ww: o.ww ?? L / n * 0.55 });
  }, o.mask ?? 15);
}
// horizontal cornice / slab band around a box
const slab = (g, cx, y, cz, sx, sz, h, c, ry = 0) => g.box(cx, y, cz, sx, h, sz, c, null, ry);

// =====================================================================================
// RESIDENTIAL
// =====================================================================================
const RES1 = [
  // 0: Mediterranean villa with veranda & pool
  (g, b, p, r) => {
    lawn(g); g.flat(0.42, 0.006, 0.86, 0.1, 0.17, STONE);
    g.box(0.42, 0, 0.42, 0.6, 0.03, 0.5, 0xbfae92);
    g.box(0.42, 0.03, 0.42, 0.56, 0.25, 0.44, p.wall);
    sides(g, 0.42, 0.42, 0.56, 0.44, (g, L, s) => {
      const o = { frame: TRIM, r, litP: 0.55, shut: p.acc, sill: TRIM, ww: 0.06, wh: 0.1 };
      if (s === 0) { win(g, -0.18, 0.16, 0.06, 0.1, o); win(g, 0.18, 0.16, 0.06, 0.1, o); door(g, 0, 0.14, 0.07, WOOD, true, 0.03); }
      else row(g, L, 0.16, 2, o, 0.06);
    });
    g.hip(0.42, 0.28, 0.42, 0.7, 0.58, 0.16, p.roof, -1, 0, 0xefe6d6);
    g.box(0.42, 0, 0.74, 0.58, 0.028, 0.17, STONE);
    for (const x of [0.16, 0.42, 0.68]) g.box(x, 0.028, 0.81, 0.024, 0.2, 0.024, TRIM);
    g.box(0.42, 0.228, 0.75, 0.62, 0.02, 0.18, [TRIM, p.roof]);
    // pool
    g.flat(0.84, 0.007, 0.34, 0.17, 0.5, 0xeadfc8);
    g.box(0.84, 0, 0.34, 0.12, 0.014, 0.4, [0xe3eef2, WATER], WATER_N, 0, 0, GLO);
    g.stamp(T_LOUNGER(), 0.84, 0, 0.66, PI / 2); g.stamp(T_LOUNGER(), 0.9, 0, 0.66, PI / 2);
    palm(g, 0.86, 0.84, 1.0, 1); palm(g, 0.1, 0.1, 0.85, 2);
    for (const x of [0.12, 0.24, 0.6, 0.7]) bush(g, x, 0.9, 0.9);
  },
  // 1: Modern cubist villa, cantilevered upper floor, infinity pool, solar, car
  (g, b, p, r) => {
    lawn(g, 0x8cbf63); g.flat(0.18, 0.006, 0.72, 0.18, 0.44, 0xb8b2a6);
    g.box(0.5, 0, 0.42, 0.62, 0.17, 0.46, TRIM);
    g.box(0.58, 0.17, 0.38, 0.52, 0.15, 0.44, p.styled ? p.wall : 0xf4f1ea);
    g.box(0.36, 0.17, 0.38, 0.16, 0.15, 0.36, 0x9a6a46); // wood clad block
    g.box(0.52, 0.32, 0.38, 0.6, 0.018, 0.5, [0xe9e6df, 0xd4d0c8]);
    g.box(0.5, 0.17, 0.42, 0.66, 0.012, 0.52, 0xe9e6df);
    g.at(0.5, 0.65, 0, g => { win(g, 0.04, 0.085, 0.44, 0.13, { r, litP: 0.8, frame: DARK, mull: 1 }); });
    g.at(0.58, 0.6, 0, g => { win(g, 0.02, 0.245, 0.42, 0.09, { r, litP: 0.6, frame: DARK }); });
    g.at(0.5, 0.19, PI, g => { win(g, 0, 0.085, 0.4, 0.12, { r, litP: 0.5, frame: DARK, mull: 1 }); });
    g.at(0.81, 0.42, PI / 2, g => { win(g, 0, 0.085, 0.2, 0.11, { r, litP: 0.5, frame: DARK }); win(g, 0, 0.245, 0.24, 0.08, { r, litP: 0.5, frame: DARK }); });
    // infinity pool + deck
    g.box(0.62, 0, 0.8, 0.56, 0.02, 0.2, 0xd8c7a6);
    g.box(0.64, 0.02, 0.8, 0.46, 0.006, 0.14, WATER, WATER_N, 0, 0, GLO);
    for (const x of [0.66, 0.74]) solar(g, x, 0.345, 0.36, 0.07, 0.2, 0.4);
    car(g, 0.18, 0.66, PI / 2, pick(CARS, b.variant, 1));
    palm(g, 0.9, 0.12, 0.9); bush(g, 0.08, 0.1); bush(g, 0.3, 0.9); hedge(g, 0.3, 0.94, 0.94, 0.94);
  },
  // 2: Thai teak stilt house with layered roof + spirit house
  (g, b, p, r) => {
    lawn(g, 0x7fb257);
    const wall = p.styled ? p.wall : 0xb07a4c, roof = p.styled ? p.roof : 0xa8322a;
    for (const [x, z] of [[0.26, 0.26], [0.7, 0.26], [0.26, 0.62], [0.7, 0.62], [0.48, 0.26], [0.48, 0.62]]) g.box(x, 0, z, 0.03, 0.12, 0.03, DWOOD);
    g.box(0.48, 0.12, 0.5, 0.54, 0.02, 0.56, 0x9c6b42);
    g.box(0.48, 0.14, 0.44, 0.46, 0.17, 0.36, wall);
    sides(g, 0.48, 0.44, 0.46, 0.36, (g, L, s) => { row(g, L, 0.23, s % 2 ? 2 : 3, { r, litP: 0.6, frame: DWOOD, shut: DWOOD, ww: 0.05, wh: 0.08, lit: 0xffb862 }); });
    g.rail(0.22, 0.77, 0.74, 0.77, 0.14, 0.05, DWOOD); g.rail(0.22, 0.63, 0.22, 0.77, 0.14, 0.05, DWOOD); g.rail(0.74, 0.63, 0.74, 0.77, 0.14, 0.05, DWOOD);
    g.gableRoof(0.48, 0.31, 0.44, 0.5, 0.4, 0.2, roof, 0, wall, 0.06);
    g.gableRoof(0.48, 0.26, 0.44, 0.6, 0.52, 0.12, p.styled ? p.roof2 : 0xd4a017, 0, null, 0.03);
    for (const x of [0.2, 0.76]) g.cone(x, 0.5, 0.44, 0.012, 0.06, 4, 0xe9b949);
    g.box(0.48, 0, 0.84, 0.08, 0.12, 0.06, DWOOD); // steps
    // spirit house
    g.box(0.84, 0, 0.82, 0.016, 0.16, 0.016, TRIM); g.box(0.84, 0.16, 0.82, 0.07, 0.05, 0.06, 0xe9b949, 0xffb040);
    g.gable(0.84, 0.21, 0.82, 0.08, 0.07, 0.05, 0xc0392b);
    palm(g, 0.12, 0.88, 0.8); palm(g, 0.9, 0.12, 1.05); bush(g, 0.1, 0.2); bush(g, 0.86, 0.6, 1.2);
  },
  // 3: Danish cottage — coloured walls, steep slate roof, white frames, chimney, picket fence, flag
  (g, b, p, r) => {
    lawn(g, 0x8cc063);
    const wall = p.styled ? p.wall : pick([0xe0a63a, 0xb5412f, 0xf2c14e, 0xf3ead8, 0x7fa7b8], b.variant);
    g.flat(0.45, 0.006, 0.84, 0.08, 0.18, STONE);
    g.box(0.45, 0, 0.44, 0.6, 0.025, 0.38, 0x6d6a66);
    g.box(0.45, 0.025, 0.44, 0.58, 0.2, 0.36, wall);
    sides(g, 0.45, 0.44, 0.58, 0.36, (g, L, s) => {
      const o = { r, litP: 0.6, frame: TRIM, mull: 2, ww: 0.06, wh: 0.085, sill: TRIM };
      if (s === 0) { row(g, L, 0.13, 4, { ...o, skip: i => i === 1 }); door(g, -L / 8, 0.13, 0.06, 0x2f4f3f, true, 0.025); }
      else if (s === 2) row(g, L, 0.13, 4, o); else row(g, L, 0.13, 1, o);
    });
    g.gableRoof(0.45, 0.225, 0.44, 0.58, 0.36, 0.2, p.styled ? p.roof : 0x3b4148, 0, wall, 0.035);
    g.box(0.45, 0.3, 0.6, 0.1, 0.07, 0.06, wall); g.gable(0.45, 0.37, 0.6, 0.1, 0.08, 0.04, p.styled ? p.roof : 0x3b4148, PI / 2); // dormer
    g.at(0.45, 0.63, 0, g => win(g, 0, 0.335, 0.05, 0.045, { r, litP: 0.5, frame: TRIM }));
    g.box(0.63, 0.3, 0.38, 0.05, 0.16, 0.05, 0xa0523d); g.box(0.63, 0.46, 0.38, 0.06, 0.012, 0.06, 0x5a5a5a);
    // picket fence (front)
    for (const [x0, x1] of [[0.06, 0.4], [0.5, 0.94]]) { g.box((x0 + x1) / 2, 0.035, 0.93, x1 - x0, 0.01, 0.01, TRIM); for (let x = x0; x <= x1 + 0.001; x += 0.034) { g.quad(x, 0.0275, 0.934, 0.01, 0.055, 0, 1, TRIM); g.quad(x, 0.0275, 0.926, 0.01, 0.055, 0, -1, TRIM); } }
    // Dannebrog
    g.box(0.88, 0, 0.12, 0.008, 0.42, 0.008, TRIM);
    g.at(0.92, 0.12, 0, g => { g.quad(0, 0.39, 0, 0.08, 0.05, 0, 1, 0xc8102e); g.quad(0, 0.39, -0.0005, 0.08, 0.05, 0, -1, 0xc8102e); g.quad(-0.012, 0.39, 0.001, 0.01, 0.05, 0, 1, 0xffffff); g.quad(0, 0.39, 0.001, 0.08, 0.01, 0, 1, 0xffffff); });
    tree(g, 0.12, 0.2, 1.0); bush(g, 0.78, 0.82); g.stamp(T_FLOWERBUSH(), 0.2, 0, 0.84, 0, 1, 0xffffff); g.stamp(T_FLOWERBUSH(), 0.7, 0, 0.7, 1);
  },
  // 4: L-shaped bungalow with carport (solar roof) and car
  (g, b, p, r) => {
    lawn(g); g.flat(0.78, 0.006, 0.6, 0.24, 0.66, 0xb9b3a8);
    g.box(0.38, 0, 0.36, 0.56, 0.2, 0.3, p.wall);
    g.box(0.24, 0, 0.62, 0.28, 0.2, 0.3, p.wall2);
    sides(g, 0.38, 0.36, 0.56, 0.3, (g, L, s) => row(g, L, 0.11, s % 2 ? 1 : 3, { r, litP: 0.5, frame: TRIM, ww: 0.07, wh: 0.08, sill: TRIM }), 0b1110);
    sides(g, 0.24, 0.62, 0.28, 0.3, (g, L, s) => { if (s === 0) { win(g, -0.06, 0.11, 0.08, 0.08, { r, litP: 0.6, frame: TRIM, sill: TRIM }); door(g, 0.08, 0.14, 0.06, p.acc); } else row(g, L, 0.11, 1, { r, litP: 0.5, frame: TRIM, ww: 0.07, wh: 0.08 }); }, 0b1001);
    g.at(0.52, 0.51, 0, g => row(g, 0.28, 0.11, 2, { r, litP: 0.6, frame: TRIM, ww: 0.07, wh: 0.08 }));
    g.hip(0.38, 0.2, 0.36, 0.64, 0.38, 0.13, p.roof, -1, 0, 0xe8dfd0);
    g.hip(0.24, 0.2, 0.64, 0.36, 0.38, 0.12, p.roof, -1, PI / 2, 0xe8dfd0);
    for (const [x, z] of [[0.68, 0.34], [0.9, 0.34], [0.68, 0.86], [0.9, 0.86]]) g.box(x, 0, z, 0.016, 0.17, 0.016, DARK);
    g.box(0.79, 0.17, 0.6, 0.27, 0.012, 0.58, DARK);
    for (const z of [0.44, 0.6, 0.76]) solar(g, 0.79, 0.19, z, 0.24, 0.13, 0.25);
    car(g, 0.79, 0.62, PI / 2, pick(CARS, b.variant, 3));
    tree(g, 0.12, 0.12, 0.9); bush(g, 0.42, 0.88); bush(g, 0.52, 0.88); g.stamp(T_FLOWERBUSH(), 0.08, 0, 0.9);
  },
  // 5: Two-storey family house, ridge along z, balcony, trampoline & garden
  (g, b, p, r) => {
    lawn(g, 0x8cbf63); g.flat(0.4, 0.006, 0.86, 0.08, 0.16, STONE);
    g.box(0.4, 0, 0.48, 0.42, 0.34, 0.46, p.wall);
    g.box(0.4, 0.165, 0.48, 0.44, 0.014, 0.48, p.styled ? p.acc2 : TRIM);
    sides(g, 0.4, 0.48, 0.42, 0.46, (g, L, s) => {
      const o = { r, litP: 0.55, frame: TRIM, mull: 2, ww: 0.075, wh: 0.09, sill: TRIM };
      if (s === 0) { win(g, 0.1, 0.08, 0.08, 0.09, o); door(g, -0.08, 0.13, 0.065, p.acc); win(g, 0, 0.25, 0.22, 0.1, { ...o, mull: 1 }); }
      else row(g, L, 0.08, 2, o, 0.05), row(g, L, 0.25, 2, o, 0.05);
    });
    g.box(0.4, 0.16, 0.76, 0.34, 0.016, 0.1, TRIM); g.rail(0.23, 0.81, 0.57, 0.81, 0.176, 0.05, DARK, true);
    g.gableRoof(0.4, 0.34, 0.48, 0.46, 0.42, 0.17, p.roof, PI / 2, p.wall, 0.04);
    // trampoline + swing
    g.cyl(0.8, 0.04, 0.3, 0.09, 0.09, 0.01, 10, 0x2a5d7c); g.cyl(0.8, 0.0, 0.3, 0.096, 0.096, 0.04, 10, 0x333333);
    tree(g, 0.84, 0.74, 1.1); bush(g, 0.1, 0.4); bush(g, 0.1, 0.6); palm(g, 0.12, 0.88, 0.7);
    hedge(g, 0.06, 0.06, 0.94, 0.06);
  },
];

const RES2 = [
  // 0: Nyhavn-style row of 3 gabled canal houses
  (g, b, p, r) => {
    pave(g, 0xd3cab8);
    const cols = p.styled ? [p.W[0], p.W[1 % p.W.length], p.W[2 % p.W.length]] : [0, 1, 2].map(k => pick(BRIGHT, b.variant * 3 + k));
    const ws = [0.28, 0.27, 0.29]; let x = 0.07;
    for (let k = 0; k < 3; k++) {
      const w = ws[k], cx = x + w / 2, fl = 4 + ((b.variant + k) % 2), fh = 0.145, H = fl * fh, c = cols[k];
      g.box(cx, 0, 0.5, w - 0.004, H, 0.66, c);
      g.box(cx, 0, 0.5, w + 0.004, 0.05, 0.67, 0x8a8178);
      sides(g, cx, 0.5, w - 0.004, 0.66, (g, L, s) => {
        for (let f = 0; f < fl; f++) {
          if (f === 0 && s === 0) { door(g, -0.06, 0.12, 0.05, pick([0x2f4f3f, 0x7a2a2a, 0x2a3f6a], k + b.variant)); win(g, 0.06, 0.08, 0.07, 0.09, { r, litP: 0.7, frame: TRIM, lit: WARM }); continue; }
          row(g, L, f * fh + fh * 0.55, 2, { r, litP: 0.5, frame: TRIM, mull: 2, ww: 0.055, wh: 0.085 });
        }
      }, 0b0101);
      g.gableRoof(cx, H, 0.5, 0.66, w, 0.13, p.styled ? p.roof : pick([0xb8552f, 0x3b4148, 0x8f3d2b], k + b.variant), PI / 2, c, 0.02);
      g.at(cx, 0.835, 0, g => win(g, 0, H + 0.04, 0.05, 0.05, { r, litP: 0.4, frame: TRIM }));
      if ((k + b.variant) % 2) g.box(cx + 0.04, H, 0.4, 0.04, 0.1, 0.04, 0xa0523d);
      x += w;
    }
    for (const xx of [0.2, 0.5, 0.8]) g.stamp(T_FLOWERBUSH(), xx, 0, 0.9, 0, 0.8);
  },
  // 1: Balcony apartment block, glass rails, rooftop pergola terrace
  (g, b, p, r) => {
    pave(g); lawn(g, 0x86b85e, 0.07);
    const fl = 4 + (b.variant % 2), fh = 0.15, H = fl * fh;
    g.box(0.5, 0, 0.5, 0.74, H, 0.6, p.wall);
    g.box(0.5, 0, 0.5, 0.76, 0.06, 0.62, p.styled ? p.acc2 : 0x8b8f93);
    sides(g, 0.5, 0.5, 0.74, 0.6, (g, L, s) => {
      for (let f = 0; f < fl; f++) {
        const y = f * fh + fh * 0.5 + 0.005;
        if (s % 2 === 0) row(g, L, y, 3, { r, litP: 0.5, frame: DARK, mull: 1, ww: 0.16, wh: fh * 0.66, glass: 0x34505f });
        else row(g, L, y, 2, { r, litP: 0.5, frame: TRIM, ww: 0.08, wh: fh * 0.5 });
      }
    });
    for (let f = 1; f < fl; f++) for (const zs of [1, -1]) {
      const z = 0.5 + zs * 0.36;
      g.box(0.5, f * fh, z, 0.7, 0.016, 0.12, [TRIM]);
      g.rail(0.15, z + zs * 0.058, 0.85, z + zs * 0.058, f * fh + 0.016, 0.05, 0xdadfe2, true);
      if (r() < 0.6) bush(g, 0.2 + r() * 0.6, z, 0.6, f * fh + 0.016);
    }
    g.box(0.5, H, 0.5, 0.78, 0.02, 0.64, [0xe4e1da, 0xb8b2a6]);
    parapet(g, 0.5, H + 0.02, 0.5, 0.78, 0.64, 0.035, TRIM);
    for (const x of [0.3, 0.5, 0.7]) for (const z of [0.6, 0.78]) g.box(x, H + 0.02, z, 0.012, 0.1, 0.012, WOOD);
    for (let k = 0; k < 6; k++) g.box(0.5, H + 0.12, 0.58 + k * 0.04, 0.46, 0.008, 0.012, WOOD);
    umbrella(g, 0.3, 0.35, p.acc, H + 0.02, 0.9); roofJunk(g, 0.62, H + 0.02, 0.32, 0.3, 0.2, r, 2);
    bush(g, 0.1, 0.1); bush(g, 0.9, 0.9); palm(g, 0.92, 0.1, 0.9);
  },
  // 2: Mediterranean shuttered block with hip roof & French balconies
  (g, b, p, r) => {
    pave(g, 0xd9cfbd);
    const fl = 5, fh = 0.14, H = fl * fh, wall = p.wall, sh = p.acc;
    g.box(0.5, 0, 0.5, 0.76, H, 0.66, wall);
    g.box(0.5, 0, 0.5, 0.78, fh, 0.68, p.styled ? p.wall2 : 0xe3d3b6);
    for (let f = 1; f < fl; f++) g.box(0.5, f * fh - 0.008, 0.5, 0.775, 0.012, 0.675, TRIM);
    sides(g, 0.5, 0.5, 0.76, 0.66, (g, L, s) => {
      for (let f = 0; f < fl; f++) {
        const n = s % 2 ? 3 : 4;
        if (f === 0) { if (s === 0) { for (let i = 0; i < 4; i++) { const x = -L / 2 + L * (i + 0.5) / 4; g.arch(x, 0.08, 0.006, 0.035, 0x34505f, r() < 0.6 ? litVariant(WARM, r()) : null, 0, GLS); g.quad(x, 0.045, 0.006, 0.07, 0.07, 0, 1, 0x34505f, r() < 0.6 ? litVariant(WARM, r()) : null, 0, GLS); } } else row(g, L, fh * 0.5, n, { r, litP: 0.4, frame: TRIM, ww: 0.06, wh: 0.07 }); continue; }
        row(g, L, f * fh + fh * 0.5, n, { r, litP: 0.5, frame: TRIM, shut: sh, ww: 0.055, wh: 0.085, box: (f + s) % 2 ? null : 0x8b3a2a });
        if (s === 0 && f % 2 === 1) for (let i = 0; i < n; i++) { const x = -L / 2 + L * (i + 0.5) / n; g.box(x, f * fh + 0.02, 0.02, 0.09, 0.008, 0.035, TRIM); g.rail(x - 0.045, 0.036, x + 0.045, 0.036, f * fh + 0.028, 0.035, DARK); }
      }
    });
    g.hip(0.5, H, 0.5, 0.84, 0.74, 0.18, p.roof, -1, 0, 0xe8dfcf);
    g.box(0.36, H + 0.06, 0.42, 0.05, 0.14, 0.05, wall);
    tree(g, 0.08, 0.92, 0.8); cypress(g, 0.92, 0.92, 1.1);
  },
  // 3: L-shaped courtyard block, rooftop water tanks / AC / dish, courtyard tree
  (g, b, p, r) => {
    pave(g, 0xcbc4b5);
    const fl = 4, fh = 0.15, H = fl * fh, wall = p.styled ? p.wall : pick([0xc4704f, 0xd9a47a, 0xe7d3b0, 0xb9c8c0], b.variant);
    g.box(0.5, 0, 0.27, 0.84, H, 0.36, wall); g.box(0.27, 0, 0.65, 0.38, H, 0.44, wall);
    for (let f = 1; f <= fl; f++) { g.box(0.5, f * fh - 0.01, 0.27, 0.85, 0.012, 0.37, TRIM); g.box(0.27, f * fh - 0.01, 0.65, 0.39, 0.012, 0.45, TRIM); }
    const o = { r, litP: 0.5, frame: TRIM, ww: 0.06, wh: 0.085, sill: TRIM };
    sides(g, 0.5, 0.27, 0.84, 0.36, (g, L, s) => { for (let f = 0; f < fl; f++) row(g, L, f * fh + fh * 0.5, s % 2 ? 2 : 5, o, s === 0 ? 0 : 0); }, 0b0110);
    g.at(0.73, 0.45, 0, g => { for (let f = 0; f < fl; f++) row(g, 0.38, f * fh + fh * 0.5, 2, o); });
    sides(g, 0.27, 0.65, 0.38, 0.44, (g, L, s) => { for (let f = 0; f < fl; f++) row(g, L, f * fh + fh * 0.5, s === 0 ? 2 : 3, o); if (s === 0) door(g, 0, 0.12, 0.07, DWOOD); }, 0b1001);
    g.at(0.46, 0.65, PI / 2, g => { for (let f = 0; f < fl; f++) row(g, 0.44, f * fh + fh * 0.5, 3, o); });
    for (let f = 1; f < fl; f++) for (let k = 0; k < 2; k++) ac(g, 0.6 + k * 0.2, f * fh + 0.02, 0.47);
    parapet(g, 0.5, H, 0.27, 0.84, 0.36, 0.03, TRIM); parapet(g, 0.27, H, 0.65, 0.38, 0.44, 0.03, TRIM);
    tank(g, 0.2, H, 0.2, 1.3); tank(g, 0.32, H, 0.2, 1.3); ac(g, 0.7, H, 0.2); ac(g, 0.78, H, 0.3);
    g.cyl(0.25, H, 0.7, 0.002, 0.004, 0.06, 4, 0x777777); g.sphere(0.25, H + 0.06, 0.7, 0.03, 0xe8e8e8, null, 0, 6, 3);
    tree(g, 0.72, 0.72, 1.3); bush(g, 0.88, 0.88); bush(g, 0.58, 0.88, 0.8);
  },
  // 4: Stepped terrace apartments with planters
  (g, b, p, r) => {
    lawn(g, 0x86b85e, 0.05);
    const fh = 0.15, wall = p.wall, wood = 0xa77a52;
    const tiers = [[0.84, 0.74, 0.5], [0.84, 0.6, 0.43], [0.84, 0.46, 0.36], [0.84, 0.32, 0.29], [0.6, 0.22, 0.24]];
    tiers.forEach(([sx, sz, cz], f) => {
      const y = f * fh;
      g.box(0.5, y, cz, sx, fh, sz, wall);
      g.at(0.5, cz + sz / 2, 0, g => {
        row(g, sx, y + fh * 0.5, 4, { r, litP: 0.55, frame: DARK, mull: 1, ww: 0.15, wh: fh * 0.66, glass: 0x34505f });
        if (f % 2) g.quad(0, y + fh * 0.5, 0.004, sx, fh * 0.94, 0, 1, wood);
      });
      g.at(0.5, cz + sz / 2, 0, g => { if (f % 2) row(g, sx, y + fh * 0.5, 4, { r, litP: 0.55, frame: DARK, mull: 1, ww: 0.15, wh: fh * 0.66, glass: 0x34505f }); });
      if (f > 0) { const zz = tiers[f - 1][2] + tiers[f - 1][1] / 2 - 0.03; g.box(0.5, y, zz, sx - 0.02, 0.03, 0.04, CONC); for (let k = 0; k < 4; k++) bush(g, 0.16 + k * 0.22, zz, 0.6, y + 0.02); }
      g.at(0.5 + sx / 2, cz, PI / 2, g => row(g, sz, y + fh * 0.5, Math.max(1, Math.round(sz / 0.18)), { r, litP: 0.4, frame: TRIM, ww: 0.06, wh: 0.08 }));
      g.at(0.5 - sx / 2, cz, -PI / 2, g => row(g, sz, y + fh * 0.5, Math.max(1, Math.round(sz / 0.18)), { r, litP: 0.4, frame: TRIM, ww: 0.06, wh: 0.08 }));
    });
    g.box(0.5, 5 * fh, 0.24, 0.62, 0.015, 0.24, TRIM);
    solar(g, 0.4, 5 * fh + 0.02, 0.24, 0.16, 0.14); solar(g, 0.6, 5 * fh + 0.02, 0.24, 0.16, 0.14);
    for (let k = 0; k < 4; k++) bush(g, 0.16 + k * 0.22, 0.9, 0.7);
  },
  // 5: Asian shophouse: ground-floor shop + awning + sign, bay windows, AC units, rooftop tank
  (g, b, p, r) => {
    pave(g, 0xc8c0b0);
    const fl = 4, fh = 0.15, H = fl * fh, wall = p.styled ? p.wall : pick([0xf3e6c8, 0xe9d8b6, 0xd7e6ef, 0xf2cfb0], b.variant);
    g.box(0.5, 0, 0.48, 0.82, H, 0.7, wall);
    g.box(0.5, 0, 0.48, 0.83, fh, 0.71, p.styled ? p.wall2 : 0xe7e2d8);
    g.at(0.5, 0.83, 0, g => {
      g.quad(0, 0.07, 0.004, 0.7, 0.11, 0, 1, 0x34505f, litVariant(WARM, r()), 0, GLS);
      for (const x of [-0.24, 0, 0.24]) g.quad(x, 0.07, 0.006, 0.008, 0.11, 0, 1, DARK);
      g.awning(-0.38, 0.38, fh - 0.005, 0, 0.1, 0.035, p.acc, TRIM, 8);
      g.box(0, fh + 0.01, 0.006, 0.5, 0.05, 0.012, DARK); g.quad(0, fh + 0.035, 0.013, 0.46, 0.035, 0, 1, p.acc2, p.acc2, 1);
      for (let f = 1; f < fl; f++) {
        g.box(0, f * fh + 0.02, 0.025, 0.3, fh * 0.75, 0.05, TRIM);
        g.at(0, 0.05, 0, g => win(g, 0, f * fh + fh * 0.5, 0.26, fh * 0.55, { r, litP: 0.55, frame: null, lit: WARM, mull: 1 }));
        for (const x of [-0.29, 0.29]) win(g, x, f * fh + fh * 0.5, 0.08, fh * 0.55, { r, litP: 0.5, frame: TRIM });
        ac(g, r() < 0.5 ? -0.29 : 0.29, f * fh + 0.012, 0.02);
      }
    });
    sides(g, 0.5, 0.48, 0.82, 0.7, (g, L) => { for (let f = 1; f < fl; f++) row(g, L, f * fh + fh * 0.5, 3, { r, litP: 0.4, frame: TRIM, ww: 0.06, wh: 0.08 }); }, 0b1110);
    parapet(g, 0.5, H, 0.48, 0.82, 0.7, 0.04, wall);
    tank(g, 0.3, H, 0.3, 1.5); tank(g, 0.42, H, 0.3, 1.5); roofJunk(g, 0.6, H, 0.5, 0.3, 0.3, r, 3);
    g.box(0.75, H, 0.25, 0.008, 0.06, 0.25, 0x777777); // washing line post
    for (let k = 0; k < 4; k++) g.quad(0.75, H + 0.04, 0.16 + k * 0.05, 0.035, 0.03, 1, 0, pick(BRIGHT, k + b.variant));
  },
];

function lobby(g, cx, cz, sx, sz, h, p, r, glass = 0x3a5868) {
  g.box(cx, 0, cz, sx, h, sz, glass, null, 0, 0, GLS);
  sides(g, cx, cz, sx, sz, (g, L) => {
    g.quad(0, h * 0.5, 0.003, L, h * 0.9, 0, 1, glass, litVariant(WARM, r()), 0, GLS);
    for (let k = 1; k < 5; k++) g.quad(-L / 2 + L * k / 5, h / 2, 0.005, 0.008, h, 0, 1, DARK);
  });
}
const RES3 = [
  // 0: wrap-around balconies, rooftop pool + crown frame
  (g, b, p, r) => {
    pave(g, 0xcfc8ba);
    const fl = 15 + (b.variant % 4) * 2, fh = 0.15, H = fl * fh, s = 0.56;
    lobby(g, 0.5, 0.5, s - 0.04, s - 0.04, fh * 1.2, p, r);
    g.box(0.5, fh * 1.2, 0.5, s, H - fh * 1.2, s, p.wall);
    sides(g, 0.5, 0.5, s, s, (g, L) => {
      for (let f = 1; f < fl; f++) {
        const y = f * fh;
        g.quad(0, y + fh * 0.48, 0.004, L * 0.9, fh * 0.62, 0, 1, 0x34505f, r() < 0.45 ? litVariant(WARM, r()) : null, 0, GLS);
        g.quad(0, y + 0.045, 0.06, L + 0.1, 0.05, 0, 1, 0x9fc4d6, null, 0, GLS);
      }
    });
    for (let f = 1; f < fl; f++) g.box(0.5, f * fh, 0.5, s + 0.12, 0.014, s + 0.12, [TRIM, 0xd8d4cc]);
    g.box(0.5, H, 0.5, s + 0.12, 0.02, s + 0.12, TRIM);
    g.box(0.5, H + 0.02, 0.5, 0.42, 0.012, 0.3, [0xe9e2d4, WATER], WATER_N, 0, 0, GLO);
    for (const [x, z] of [[0.24, 0.24], [0.76, 0.24], [0.24, 0.76], [0.76, 0.76]]) g.box(x, H, z, 0.03, 0.3, 0.03, TRIM);
    g.box(0.5, H + 0.3, 0.24, 0.55, 0.03, 0.03, TRIM); g.box(0.5, H + 0.3, 0.76, 0.55, 0.03, 0.03, TRIM);
    g.box(0.24, H + 0.3, 0.5, 0.03, 0.03, 0.55, TRIM); g.box(0.76, H + 0.3, 0.5, 0.03, 0.03, 0.55, TRIM);
    g.quad(0.5, H + 0.315, 0.766, 0.5, 0.012, 0, 1, p.acc, p.acc, 1);
    g.stamp(T_PALM(), 0.3, H + 0.02, 0.5, 0, 0.55); g.stamp(T_PALM(), 0.7, H + 0.02, 0.5, 1, 0.55);
    palm(g, 0.1, 0.9, 0.9); palm(g, 0.9, 0.1, 0.9); bush(g, 0.9, 0.9); bush(g, 0.1, 0.1);
  },
  // 1: podium + setback tower + roof garden, accent vertical fins
  (g, b, p, r) => {
    pave(g);
    const fl = 16 + (b.variant % 3) * 2, fh = 0.15, H = fl * fh;
    g.box(0.5, 0, 0.5, 0.86, fh * 2, 0.86, p.styled ? p.wall2 : 0xd8cfbf);
    sides(g, 0.5, 0.5, 0.86, 0.86, (g, L) => { g.quad(0, fh * 0.6, 0.003, L * 0.9, fh * 0.9, 0, 1, 0x3a5868, litVariant(WARM, r()), 0, GLS); row(g, L, fh * 1.5, 6, { r, litP: 0.5, frame: TRIM, ww: 0.07, wh: 0.08 }); });
    g.flat(0.5, fh * 2 + 0.002, 0.5, 0.84, 0.84, 0x7fb35a);
    for (let k = 0; k < 4; k++) bush(g, 0.12 + k * 0.25, 0.12, 0.8, fh * 2);
    const s = 0.56, y1 = fh * 2, top = fl - 4;
    punched(g, 0.5, 0.52, s, s, y1, top - 2, fh, { wall: p.wall, r, litP: 0.45, frame: null, cols: 4, ww: 0.08, glass: 0x34505f });
    sides(g, 0.5, 0.52, s, s, (g, L) => { for (const x of [-L / 2 + 0.01, L / 2 - 0.01]) g.box(x, y1, 0.01, 0.025, (top - 2) * fh, 0.03, p.acc); });
    const y2 = y1 + (top - 2) * fh;
    g.box(0.5, y2, 0.52, s + 0.04, 0.02, s + 0.04, TRIM);
    curtain(g, 0.5, 0.5, 0.4, 0.4, y2 + 0.02, 4, fh, { glass: pick(TGLASS, b.variant), r, litP: 0.5, lit: WARM, cols: 3, bandC: TRIM });
    const y3 = y2 + 0.02 + 4 * fh;
    g.box(0.5, y3, 0.5, 0.44, 0.02, 0.44, [TRIM, 0x7fb35a]);
    tree(g, 0.38, 0.4, 0.7); tree(g, 0.62, 0.62, 0.6); g.stamp(T_PALM(), 0.62, y3 + 0.02, 0.36, 0, 0.5);
    for (const [x, z] of [[0.36, 0.4], [0.62, 0.62]]) g.box(x, y3, z, 0.001, 0.001, 0.001, LEAF);
    g.stamp(T_TREE(), 0.4, y3 + 0.02, 0.6, 0, 0.6);
    palm(g, 0.08, 0.92, 0.8);
  },
  // 2: "Jenga" stacked rotated blocks
  (g, b, p, r) => {
    pave(g, 0xd3cab8);
    const blocks = 8 + (b.variant % 3), fh = 0.15, per = 2, s = 0.52;
    lobby(g, 0.5, 0.5, 0.46, 0.46, fh, p, r);
    for (let k = 0; k < blocks; k++) {
      const y = fh + k * per * fh, ry = (k % 2 ? 0.13 : -0.13) * (k % 3 === 2 ? 0.4 : 1);
      g.at(0.5, 0.5, ry, g => {
        g.box(0, y, 0, s, per * fh, s, [k % 2 ? p.wall : TRIM, 0xcfcac2]);
        sides(g, 0, 0, s, s, (g, L) => { for (let f = 0; f < per; f++) { g.quad(0, y + f * fh + fh * 0.52, 0.003, L * 0.86, fh * 0.6, 0, 1, 0x34505f, r() < 0.45 ? litVariant(WARM, r()) : null, 0, GLS); g.quad(0, y + f * fh + fh * 0.52, 0.006, 0.008, fh * 0.6, 0, 1, DARK); } });
        if (k % 2 === 0) bush(g, 0.2, 0.2, 0.7, y + per * fh);
      });
    }
    const H = fh + blocks * per * fh;
    g.box(0.5, H, 0.5, 0.3, 0.12, 0.3, p.acc);
    g.box(0.5, H + 0.12, 0.5, 0.34, 0.012, 0.34, TRIM);
    palm(g, 0.1, 0.9, 0.9); palm(g, 0.88, 0.88, 0.8);
  },
  // 3: octagon tower with slab rings & LED crown
  (g, b, p, r) => {
    pave(g, 0xcfc8ba); lawn(g, 0x86b85e, 0.12);
    const fl = 18 + (b.variant % 3) * 2, fh = 0.15, H = fl * fh, R0 = 0.28, gl = pick(TGLASS, b.variant + 2);
    g.ngon(0.5, 0, 0.5, R0, H, 8, gl, null, 0, GLS, PI / 8, false);
    for (let f = 0; f <= fl; f++) g.ngon(0.5, f * fh, 0.5, R0 + 0.03, 0.016, 8, f === 0 ? DARK : TRIM, null, 0, 0, PI / 8);
    for (let f = 1; f < fl; f++) for (let i = 0; i < 8; i++) {
      if (r() > 0.42) continue;
      const a = PI / 8 + (i + 0.5) / 8 * PI * 2, rr = R0 * Math.cos(PI / 8) + 0.002;
      g.quad(0.5 + Math.cos(a) * rr, f * fh + fh * 0.55, 0.5 + Math.sin(a) * rr, 2 * R0 * Math.sin(PI / 8) * 0.9, fh * 0.6, Math.cos(a), Math.sin(a), gl, litVariant(WARM, r()), 0, GLS);
    }
    g.ngon(0.5, H, 0.5, R0 + 0.01, 0.2, 8, p.wall, null, 0, 0, PI / 8);
    g.ngon(0.5, H + 0.2, 0.5, R0 + 0.035, 0.03, 8, p.acc, p.acc, 1, LED, PI / 8);
    g.ngon(0.5, H + 0.23, 0.5, 0.12, 0.25, 8, p.wall, null, 0, 0, PI / 8);
    g.cyl(0.5, H + 0.48, 0.5, 0.004, 0.012, 0.35, 4, METAL); g.sphere(0.5, H + 0.84, 0.5, 0.016, 0xff3030, 0xff2020, 1);
    for (const [x, z] of [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]]) palm(g, x, z, 0.85);
  },
  // 4: twin towers on a podium with a glass skybridge
  (g, b, p, r) => {
    pave(g);
    const fh = 0.15, f1 = 16 + (b.variant % 3) * 2, f2 = f1 - 3;
    g.box(0.5, 0, 0.5, 0.86, fh * 1.5, 0.5, p.styled ? p.wall2 : 0xdcd4c6);
    sides(g, 0.5, 0.5, 0.86, 0.5, (g, L) => g.quad(0, fh * 0.7, 0.003, L * 0.92, fh * 1.0, 0, 1, 0x3a5868, litVariant(WARM, r()), 0, GLS));
    const T = (cx, fl) => {
      punched(g, cx, 0.5, 0.32, 0.36, fh * 1.5, fl, fh, { wall: p.wall, r, litP: 0.45, cols: 3, ww: 0.06, glass: 0x34505f, mask: 15 });
      sides(g, cx, 0.5, 0.32, 0.36, (g, L) => { for (let f = 2; f < fl; f += 2) g.box(0, fh * 1.5 + f * fh, 0.01, L, 0.012, 0.03, TRIM); });
      const H = fh * 1.5 + fl * fh;
      g.box(cx, H, 0.5, 0.34, 0.03, 0.38, p.acc); g.box(cx, H + 0.03, 0.5, 0.2, 0.1, 0.2, p.wall);
      return H;
    };
    T(0.27, f1); T(0.73, f2);
    const yb = fh * 1.5 + (f2 - 4) * fh;
    g.box(0.5, yb, 0.5, 0.16, fh * 1.2, 0.16, 0x6e93ad, null, 0, 0, GLS);
    g.quad(0.5, yb + fh * 0.6, 0.581, 0.16, fh * 0.8, 0, 1, 0x6e93ad, litVariant(WARM, r()), 0, GLS);
    palm(g, 0.1, 0.12, 0.8); palm(g, 0.9, 0.88, 0.8); bush(g, 0.5, 0.88); bush(g, 0.5, 0.12);
  },
  // 5: terracotta fins tower with stepped crown & spire
  (g, b, p, r) => {
    pave(g, 0xd9cfbd);
    const fl = 17 + (b.variant % 3) * 2, fh = 0.15, H = fl * fh, s = 0.56, fin = p.styled ? p.acc : pick([0xc8693c, 0xb8552f, 0xd39b6a], b.variant);
    lobby(g, 0.5, 0.5, s - 0.02, s - 0.02, fh * 1.3, p, r);
    curtain(g, 0.5, 0.5, s, s, fh * 1.3, fl - 1, fh, { glass: 0x3f5f70, r, litP: 0.45, lit: WARM, cols: 4, bandC: p.wall, band: 0.3 });
    sides(g, 0.5, 0.5, s, s, (g, L) => { for (let k = 0; k <= 4; k++) g.box(-L / 2 + L * k / 4, fh * 1.3, 0.012, 0.022, H - fh * 1.3, 0.024, fin); });
    g.box(0.5, H, 0.5, 0.5, 0.15, 0.5, fin);
    g.box(0.5, H + 0.15, 0.5, 0.38, 0.15, 0.38, p.wall);
    g.box(0.5, H + 0.3, 0.5, 0.24, 0.12, 0.24, fin);
    g.cyl(0.5, H + 0.42, 0.5, 0.004, 0.02, 0.5, 6, METAL); g.sphere(0.5, H + 0.93, 0.5, 0.015, 0xff3030, 0xff2020, 1);
    sides(g, 0.5, 0.5, 0.5, 0.5, (g, L) => g.quad(0, H + 0.13, 0.004, L * 0.8, 0.015, 0, 1, WARM, WARM, 0));
    tree(g, 0.1, 0.1, 0.9); tree(g, 0.9, 0.9, 0.9); palm(g, 0.9, 0.1, 0.9);
  },
];

MODELS.res = (g, b) => {
  const lv = Math.min(3, Math.max(1, b.level | 0)), d = ((b.variant || 1) - 1) % 6;
  const p = pal(b, RES_PAL), r = rng(b.variant * 131 + lv * 17 + 3);
  [RES1, RES2, RES3][lv - 1][d](g, b, p, r);
};

// =====================================================================================
// COMMERCIAL
// =====================================================================================
function shopfront(g, L, h, p, r, o = {}) {
  g.quad(0, h * 0.48, 0.004, L * 0.86, h * 0.74, 0, 1, 0x3a5868, litVariant(o.lit ?? WARM, r()), 0, GLS);
  const n = o.mull ?? 3;
  for (let k = 1; k < n; k++) g.quad(-L * 0.43 + L * 0.86 * k / n, h * 0.48, 0.006, 0.008, h * 0.74, 0, 1, o.frame ?? DARK);
  g.quad(0, h * 0.11 + 0.004, 0.006, L * 0.86, 0.008, 0, 1, o.frame ?? DARK);
}
function sign(g, x, y, z, w, h, c, glow = true) {
  g.box(x, y, z, w + 0.02, h + 0.02, 0.014, DARK);
  g.quad(x, y + h / 2 + 0.01, z + 0.0075, w, h, 0, 1, c, glow ? c : null, glow ? 1 : 0);
}
function cafeTables(g, x0, x1, z, colors, n = 3) {
  for (let i = 0; i < n; i++) umbrella(g, x0 + (x1 - x0) * (i + 0.5) / n, z, colors[i % colors.length], 0, 0.9);
}
const COM1 = [
  // 0: café with striped awning & umbrella terrace
  (g, b, p, r) => {
    pave(g, 0xd8cdb8);
    g.box(0.5, 0, 0.36, 0.78, 0.3, 0.5, p.wall);
    g.box(0.5, 0.3, 0.36, 0.8, 0.02, 0.52, [p.wall, 0x9a948a]);
    g.at(0.5, 0.61, 0, g => {
      shopfront(g, 0.78, 0.2, p, r); door(g, 0.3, 0.15, 0.06, DWOOD, false);
      g.awning(-0.38, 0.38, 0.215, 0, 0.13, 0.05, p.acc, TRIM, 9);
      sign(g, 0, 0.23, 0.0, 0.36, 0.05, p.acc2);
      row(g, 0.78, 0.26, 3, { r, litP: 0.3, frame: TRIM, ww: 0.08, wh: 0.03 });
    });
    sides(g, 0.5, 0.36, 0.78, 0.5, (g, L) => row(g, L, 0.18, 2, { r, litP: 0.4, frame: TRIM, ww: 0.08, wh: 0.1 }), 0b1010);
    cafeTables(g, 0.12, 0.88, 0.8, [p.acc, TRIM, p.acc2], 3);
    for (const x of [0.07, 0.93]) g.stamp(T_FLOWERBUSH(), x, 0, 0.66, 0, 0.8);
    ac(g, 0.3, 0.32, 0.2); ac(g, 0.7, 0.32, 0.28);
    g.box(0.88, 0, 0.66, 0.05, 0.08, 0.01, DARK); // menu board
  },
  // 1: corner minimart — glowing stripe sign, parking with cars
  (g, b, p, r) => {
    g.flat(0.5, 0.004, 0.5, 0.92, 0.92, ASPH);
    for (const x of [0.32, 0.56, 0.8]) g.flat(x, 0.006, 0.84, 0.008, 0.16, 0xffffff);
    g.box(0.5, 0, 0.32, 0.84, 0.26, 0.46, TRIM);
    g.at(0.5, 0.55, 0, g => {
      shopfront(g, 0.84, 0.19, p, r, { lit: 0xf2f7ff, mull: 5 });
      for (let k = 0; k < 3; k++) g.quad(0, 0.215 + k * 0.016, 0.006, 0.84, 0.014, 0, 1, [p.acc, p.acc2, p.acc3][k], [p.acc, p.acc2, p.acc3][k], 1);
    });
    g.box(0.5, 0.26, 0.32, 0.86, 0.025, 0.48, [p.acc, 0x8e8e8e]);
    roofJunk(g, 0.5, 0.285, 0.3, 0.6, 0.3, r, 3);
    car(g, 0.44, 0.84, PI / 2, pick(CARS, b.variant, 2)); car(g, 0.68, 0.84, -PI / 2, pick(CARS, b.variant, 5));
    g.box(0.12, 0, 0.6, 0.08, 0.06, 0.05, TRIM); g.quad(0.12, 0.035, 0.626, 0.06, 0.04, 0, 1, 0x7fc4e8, 0x7fc4e8, 0); // ice box
    sign(g, 0.08, 0.0, 0.94, 0.04, 0.28, p.acc);
  },
  // 2: two shops side by side, one with a flat upstairs
  (g, b, p, r) => {
    pave(g, 0xd3cab8);
    const A = (cx, w, h, c, aw, aw2, up) => {
      g.box(cx, 0, 0.42, w, h, 0.6, c);
      g.at(cx, 0.72, 0, g => {
        shopfront(g, w, 0.18, p, r, { mull: 2 });
        g.awning(-w / 2 + 0.02, w / 2 - 0.02, 0.2, 0, 0.11, 0.045, aw, aw2, 6);
        sign(g, 0, 0.215, 0, w * 0.7, 0.04, aw);
        if (up) row(g, w, 0.33, 2, { r, litP: 0.5, frame: TRIM, shut: aw, ww: 0.07, wh: 0.09, box: 0x8b3a2a });
      });
      g.box(cx, h, 0.42, w + 0.01, 0.02, 0.61, [c, 0x9a948a]);
    };
    A(0.28, 0.42, 0.42, p.wall, p.acc, TRIM, true); A(0.71, 0.42, 0.26, p.wall2, p.acc2, TRIM, false);
    g.gableRoof(0.28, 0.44, 0.42, 0.6, 0.42, 0.1, p.styled ? p.roof : 0xb8552f, PI / 2, p.wall, 0.02);
    roofJunk(g, 0.71, 0.28, 0.4, 0.3, 0.4, r, 2);
    bush(g, 0.5, 0.9, 0.7); g.box(0.5, 0, 0.88, 0.12, 0.03, 0.03, WOOD);
  },
  // 3: restaurant / beer garden — pitched roof, pergola with string lights, long tables
  (g, b, p, r) => {
    pave(g, 0xc9b99a);
    const wall = p.styled ? p.wall : 0xe9dcc4;
    g.box(0.36, 0, 0.32, 0.6, 0.26, 0.44, wall);
    g.at(0.36, 0.54, 0, g => { row(g, 0.6, 0.12, 3, { r, litP: 0.9, frame: DWOOD, mull: 2, ww: 0.1, wh: 0.12, lit: 0xffb862 }); door(g, 0.22, 0.16, 0.06, DWOOD, true); });
    sides(g, 0.36, 0.32, 0.6, 0.44, (g, L) => row(g, L, 0.13, 2, { r, litP: 0.7, frame: DWOOD, ww: 0.07, wh: 0.1, lit: 0xffb862 }), 0b1010);
    g.gableRoof(0.36, 0.26, 0.32, 0.6, 0.44, 0.16, p.styled ? p.roof : 0x8f3d2b, 0, wall, 0.04);
    g.box(0.5, 0.42, 0.24, 0.05, 0.08, 0.05, 0xa0523d);
    // pergola
    for (const [x, z] of [[0.1, 0.62], [0.9, 0.62], [0.1, 0.9], [0.9, 0.9], [0.5, 0.9]]) g.box(x, 0, z, 0.02, 0.2, 0.02, WOOD);
    for (const z of [0.62, 0.76, 0.9]) g.box(0.5, 0.2, z, 0.82, 0.012, 0.012, WOOD);
    for (let k = 0; k < 9; k++) for (const z of [0.66, 0.84]) g.oct(0.12 + k * 0.095, 0.19 - (k % 2) * 0.008, z, 0.009, 0xfff3c0, 1, 0xffd27a);
    for (const z of [0.7, 0.84]) { g.box(0.5, 0.05, z, 0.6, 0.012, 0.05, WOOD); g.box(0.5, 0, z, 0.56, 0.05, 0.01, DWOOD); g.box(0.5, 0, z + 0.04, 0.6, 0.03, 0.015, WOOD); g.box(0.5, 0, z - 0.04, 0.6, 0.03, 0.015, WOOD); }
    tree(g, 0.86, 0.2, 0.9); sign(g, 0.08, 0.02, 0.56, 0.08, 0.05, p.acc);
  },
  // 4: boutique with arched windows, flower boxes, gold sign (2 storeys)
  (g, b, p, r) => {
    pave(g, 0xe3d9c6);
    const wall = p.styled ? p.wall : pick([0xf1e6d2, 0xe9cfc0, 0xdce6ea, 0xf3e2b8], b.variant);
    g.box(0.5, 0, 0.42, 0.8, 0.44, 0.6, wall);
    g.box(0.5, 0.21, 0.42, 0.82, 0.016, 0.62, TRIM); g.box(0.5, 0.43, 0.42, 0.84, 0.025, 0.64, TRIM);
    sides(g, 0.5, 0.42, 0.8, 0.6, (g, L, s) => {
      const n = s === 0 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const x = -L / 2 + L * (i + 0.5) / n, on = r() < 0.85 ? litVariant(WARM, r()) : null;
        g.quad(x, 0.07, 0.004, 0.13, 0.13, 0, 1, TRIM); g.arch(x, 0.135, 0.004, 0.065, TRIM);
        g.quad(x, 0.07, 0.006, 0.11, 0.12, 0, 1, 0x3a5868, on, 0, GLS); g.arch(x, 0.13, 0.006, 0.055, 0x3a5868, on, 0, GLS);
        win(g, x, 0.31, 0.07, 0.1, { r, litP: 0.5, frame: TRIM, shut: p.acc, box: 0xc0392b });
      }
    });
    g.at(0.5, 0.72, 0, g => { g.box(0, 0.22, 0.004, 0.36, 0.04, 0.012, DARK); g.quad(0, 0.24, 0.011, 0.32, 0.024, 0, 1, 0xe8b931, 0xffc400, 1); });
    for (const x of [0.15, 0.85]) cypress(g, x, 0.86, 0.8);
    g.stamp(T_FLOWERBUSH(), 0.5, 0, 0.86, 0, 0.8);
  },
  // 5: night-market food hall — open shed, colourful stalls, lanterns
  (g, b, p, r) => {
    pave(g, 0xbfb6a6);
    for (const [x, z] of [[0.1, 0.12], [0.9, 0.12], [0.1, 0.88], [0.9, 0.88], [0.5, 0.12], [0.5, 0.88]]) g.box(x, 0, z, 0.025, 0.3, 0.025, DARK);
    g.gableRoof(0.5, 0.3, 0.5, 0.84, 0.8, 0.12, p.styled ? p.roof : 0x2f716b, 0, null, 0.04);
    const cols = [p.acc, p.acc2, p.acc3, 0xe9b949, 0xd94f70, 0x3d7dd8];
    for (let i = 0; i < 6; i++) {
      const x = 0.22 + (i % 3) * 0.28, z = i < 3 ? 0.3 : 0.7, c = cols[(i + b.variant) % cols.length];
      g.box(x, 0, z, 0.2, 0.08, 0.12, 0xe8e2d6); g.box(x, 0.08, z, 0.21, 0.01, 0.13, 0x8a6a4a);
      for (const xx of [x - 0.09, x + 0.09]) g.box(xx, 0.09, z, 0.008, 0.08, 0.008, 0x777777);
      g.box(x, 0.17, z, 0.22, 0.012, 0.14, c);
      g.quad(x, 0.13, z + 0.071, 0.16, 0.03, 0, 1, c, c, 1);
    }
    for (let k = 0; k < 8; k++) g.oct(0.15 + k * 0.1, 0.26, 0.5, 0.017, k % 2 ? 0xd0021b : 0xf5c518, 1.25, k % 2 ? 0xff3030 : 0xffc400);
    for (let k = 0; k < 4; k++) g.box(0.2 + k * 0.2, 0, 0.5, 0.1, 0.04, 0.05, 0xb5895a);
  },
];

const COM2 = [
  // 0: stone & glass office: 2-storey stone podium, glass curtain, rooftop glowing sign
  (g, b, p, r) => {
    pave(g, 0xd2cbbd);
    const fl = 6 + (b.variant % 3), fh = 0.17, H = fl * fh, stone = p.styled ? p.wall : pick([0xd9cfbd, 0xcfc6b5, 0xe3dccf], b.variant);
    g.box(0.5, 0, 0.5, 0.82, fh * 2, 0.8, stone);
    sides(g, 0.5, 0.5, 0.82, 0.8, (g, L) => { for (let k = 0; k < 4; k++) { const x = -L / 2 + L * (k + 0.5) / 4; g.quad(x, fh * 0.95, 0.004, L / 4 * 0.7, fh * 1.6, 0, 1, 0x34505f, r() < 0.7 ? litVariant(COOL, r()) : null, 0, GLS); } });
    g.box(0.5, fh * 2, 0.5, 0.86, 0.025, 0.84, TRIM);
    curtain(g, 0.5, 0.5, 0.76, 0.74, fh * 2 + 0.025, fl - 2, fh, { glass: pick(TGLASS, b.variant), r, litP: 0.5, lit: COOL, cols: 5, bandC: stone, band: 0.28 });
    sides(g, 0.5, 0.5, 0.76, 0.74, (g, L) => { g.box(-L / 2 + 0.02, fh * 2, 0.01, 0.04, H - fh * 2, 0.03, stone); g.box(L / 2 - 0.02, fh * 2, 0.01, 0.04, H - fh * 2, 0.03, stone); });
    g.box(0.5, H + 0.025, 0.5, 0.8, 0.03, 0.78, stone);
    g.box(0.5, H + 0.055, 0.45, 0.4, 0.1, 0.3, 0x9aa1a8);
    g.box(0.5, H + 0.055, 0.76, 0.5, 0.08, 0.02, DARK); g.quad(0.5, H + 0.095, 0.771, 0.46, 0.05, 0, 1, p.acc, p.acc, 1);
    g.at(0.5, 0.9, 0, g => { g.box(0, fh * 1.2, 0.05, 0.3, 0.015, 0.1, DARK); });
    tree(g, 0.08, 0.92, 0.7); tree(g, 0.92, 0.92, 0.7);
  },
  // 1: hotel — balconies, vertical blade sign, rooftop bar with umbrellas + pool
  (g, b, p, r) => {
    pave(g, 0xd8cdb8);
    const fl = 7 + (b.variant % 2), fh = 0.155, H = fl * fh, wall = p.styled ? p.wall : pick([0xf4efe6, 0xf0e2cc, 0xe8eef2], b.variant);
    g.box(0.5, 0, 0.46, 0.8, H, 0.66, wall);
    lobby(g, 0.5, 0.82, 0.5, 0.06, fh, p, r);
    sides(g, 0.5, 0.46, 0.8, 0.66, (g, L, s) => {
      for (let f = 1; f < fl; f++) row(g, L, f * fh + fh * 0.5, s % 2 ? 3 : 5, { r, litP: 0.55, frame: DARK, ww: s % 2 ? 0.08 : 0.1, wh: fh * 0.62, glass: 0x34505f, lit: WARM });
    });
    for (let f = 1; f < fl; f++) for (let i = 0; i < 5; i++) { const x = 0.18 + i * 0.16; g.box(x, f * fh, 0.82, 0.13, 0.012, 0.06, TRIM); g.rail(x - 0.065, 0.85, x + 0.065, 0.85, f * fh + 0.012, 0.04, 0xdadfe2, true); }
    g.box(0.5, 0, 0.88, 0.4, 0.012, 0.08, DARK); g.box(0.5, fh * 0.9, 0.87, 0.44, 0.015, 0.12, DARK);
    // blade sign
    g.box(0.91, fh * 1.5, 0.82, 0.03, fh * (fl - 2.2), 0.08, DARK);
    g.quad(0.926, fh * 1.5 + fh * (fl - 2.2) / 2, 0.82, 0.07, fh * (fl - 2.6), 1, 0, p.acc, p.acc, 1);
    g.quad(0.894, fh * 1.5 + fh * (fl - 2.2) / 2, 0.82, 0.07, fh * (fl - 2.6), -1, 0, p.acc, p.acc, 1);
    g.box(0.5, H, 0.46, 0.84, 0.02, 0.7, [TRIM, 0xc9b99a]);
    parapet(g, 0.5, H + 0.02, 0.46, 0.84, 0.7, 0.04, 0xdadfe2, 0.008);
    g.box(0.36, H + 0.02, 0.36, 0.34, 0.012, 0.28, [0xe9e2d4, WATER], WATER_N, 0, 0, GLO);
    umbrella(g, 0.7, 0.35, p.acc2, H + 0.02, 0.8); umbrella(g, 0.7, 0.6, p.acc2, H + 0.02, 0.8); umbrella(g, 0.36, 0.64, p.acc2, H + 0.02, 0.8);
    for (let k = 0; k < 6; k++) g.sphere(0.2 + k * 0.12, H + 0.1, 0.78, 0.008, 0xfff3c0, 0xffd27a, 0, 4, 3);
    palm(g, 0.1, 0.9, 0.85); bush(g, 0.9, 0.9, 0.8);
  },
  // 2: mini mall — glass atrium, LED band, rooftop parking
  (g, b, p, r) => {
    pave(g, 0xcfc8ba);
    const fh = 0.2, H = 3 * fh, wall = p.styled ? p.wall : pick([0xe7e3dc, 0xd8d2c4, 0xefe9de], b.variant);
    g.box(0.5, 0, 0.48, 0.88, H, 0.8, wall);
    sides(g, 0.5, 0.48, 0.88, 0.8, (g, L, s) => {
      g.quad(0, H - 0.05, 0.004, L, 0.05, 0, 1, p.acc, p.acc, 1, LED);
      if (s === 0) { g.quad(0, H * 0.42, 0.004, 0.4, H * 0.78, 0, 1, 0x5d86a6, litVariant(COOL, r()), 0, GLS); for (let k = 1; k < 5; k++) g.quad(-0.2 + 0.08 * k, H * 0.42, 0.006, 0.008, H * 0.78, 0, 1, METAL); for (let f = 1; f < 3; f++) g.quad(0, f * fh, 0.006, 0.4, 0.01, 0, 1, METAL); for (const x of [-0.33, 0.33]) { g.quad(x, 0.1, 0.004, 0.18, 0.14, 0, 1, 0x3a5868, litVariant(WARM, r()), 0, GLS); sign(g, x, 0.18, 0, 0.14, 0.025, pick(ACCENT, b.variant + x * 10)); } }
      else for (let f = 0; f < 2; f++) g.quad(0, f * fh + fh * 0.5, 0.004, L * 0.9, fh * 0.4, 0, 1, 0x3a5868, r() < 0.6 ? litVariant(COOL, r()) : null, 0, GLS);
    });
    g.box(0.5, 0, 0.9, 0.44, 0.012, 0.06, DARK); g.box(0.5, fh * 0.9, 0.9, 0.46, 0.015, 0.1, METAL, null, 0, 0, MET);
    g.flat(0.5, H + 0.002, 0.48, 0.84, 0.76, 0x6b6f74);
    for (let k = 0; k < 6; k++) g.flat(0.18 + k * 0.13, H + 0.004, 0.3, 0.008, 0.2, 0xffffff);
    for (let k = 0; k < 6; k++) g.flat(0.18 + k * 0.13, H + 0.004, 0.66, 0.008, 0.2, 0xffffff);
    for (const [x, z, k] of [[0.245, 0.3, 0], [0.505, 0.3, 1], [0.635, 0.3, 2], [0.375, 0.66, 3], [0.765, 0.66, 4]]) car(g, x, z, PI / 2 + PI * (k % 2), pick(CARS, b.variant + k), H);
    parapet(g, 0.5, H, 0.48, 0.88, 0.8, 0.03, wall);
    g.box(0.2, H, 0.48, 0.08, 0.14, 0.08, wall); // stair core
    tree(g, 0.08, 0.94, 0.6); tree(g, 0.92, 0.94, 0.6);
  },
  // 3: art deco stepped tower with piers and gold trims
  (g, b, p, r) => {
    pave(g, 0xd9cfbd);
    const fh = 0.16, st = p.styled ? p.wall : pick([0xe8dcc0, 0xd9c7a2, 0xeee4d0], b.variant);
    const tiers = [[0.84, 0.8, 5], [0.66, 0.62, 2], [0.5, 0.46, 1]];
    let y = 0;
    tiers.forEach(([sx, sz, n], t) => {
      g.box(0.5, y, 0.5, sx, n * fh, sz, st);
      sides(g, 0.5, 0.5, sx, sz, (g, L) => {
        const piers = Math.round(L / 0.12);
        for (let k = 0; k <= piers; k++) g.box(-L / 2 + L * k / piers, y, 0.008, 0.022, n * fh, 0.018, st);
        for (let f = 0; f < n; f++) for (let k = 0; k < piers; k++) { const x = -L / 2 + L * (k + 0.5) / piers; g.quad(x, y + f * fh + fh * 0.52, 0.004, L / piers * 0.6, fh * 0.66, 0, 1, 0x2e4656, r() < 0.5 ? litVariant(WARM, r()) : null, 0, GLS); }
      });
      y += n * fh;
      g.box(0.5, y, 0.5, sx + 0.02, 0.02, sz + 0.02, 0xd4a83a, null, 0, 0, MET);
    });
    g.frustum(0.5, y + 0.02, 0.5, 0.3, 0.3, 0.06, 0.06, 0.3, st);
    g.cyl(0.5, y + 0.32, 0.5, 0.004, 0.012, 0.22, 4, 0xd4a83a, null, 0, MET);
    sides(g, 0.5, 0.5, 0.84, 0.8, (g, L, s) => { if (s === 0) { g.quad(0, 0.09, 0.012, 0.18, 0.15, 0, 1, 0x2e4656, litVariant(WARM, r()), 0, GLS); g.box(0, 0.17, 0.02, 0.24, 0.02, 0.05, 0xd4a83a, null, 0, 0, MET); } }, 1);
    g.quad(0.5, y - 0.12, 0.736, 0.3, 0.012, 0, 1, 0xffd27a, 0xffc46b, 1);
    cypress(g, 0.06, 0.94, 0.7); cypress(g, 0.94, 0.94, 0.7);
  },
  // 4: brise-soleil office: wooden louvres, glass, roof garden
  (g, b, p, r) => {
    pave(g, 0xd0c9bb);
    const fl = 6 + (b.variant % 2), fh = 0.165, H = fl * fh, wood = p.styled ? p.acc : 0xb07a4c;
    g.box(0.5, 0, 0.5, 0.8, H, 0.76, 0x46606e, null, 0, 0, GLS);
    sides(g, 0.5, 0.5, 0.8, 0.76, (g, L, s) => {
      for (let f = 0; f < fl; f++) {
        for (let c = 0; c < 4; c++) if (r() < 0.5) g.quad(-L / 2 + L * (c + 0.5) / 4, f * fh + fh * 0.5, 0.003, L / 4 * 0.9, fh * 0.6, 0, 1, 0x46606e, litVariant(COOL, r()), 0, GLS);
        g.box(0, f * fh, 0.02, L + 0.04, 0.014, 0.05, TRIM);
        if (s % 2 === 0) for (let k = 0; k < 2; k++) g.box(0, f * fh + fh * (0.4 + k * 0.3), 0.045, L, 0.008, 0.02, wood);
      }
      if (s % 2 === 1) for (let k = 0; k <= 8; k++) g.box(-L / 2 + L * k / 8, 0.0, 0.03, 0.012, H, 0.04, wood);
    });
    g.box(0.5, H, 0.5, 0.86, 0.02, 0.82, [TRIM, 0x7fb35a]);
    for (let k = 0; k < 3; k++) tree(g, 0.25 + k * 0.25, 0.5, 0.55);
    g.box(0.5, H, 0.5, 0.001, 0.001, 0.001, LEAF);
    for (let k = 0; k < 6; k++) g.stamp(T_BUSH(), 0.15 + k * 0.14, H + 0.02, 0.2, 0, 0.6);
    tree(g, 0.06, 0.94, 0.6);
  },
  // 5: media building with giant billboard screens
  (g, b, p, r) => {
    pave(g, 0xc6c0b4);
    const fl = 6, fh = 0.17, H = fl * fh, wall = p.styled ? p.wall : pick([0x4a5866, 0x6b5a7a, 0x3e5f66], b.variant);
    g.box(0.5, 0, 0.5, 0.8, H, 0.8, wall);
    sides(g, 0.5, 0.5, 0.8, 0.8, (g, L, s) => { for (let f = 0; f < fl; f++) row(g, L, f * fh + fh * 0.5, 5, { r, litP: 0.55, frame: null, ww: 0.1, wh: fh * 0.55, glass: 0x34505f, lit: COOL }); }, 0b1100);
    const scr = [p.acc, 0xff2d75, 0x2de0ff, 0xffd400, 0x7cff4f];
    // an "ad": dim backdrop, bright product blob, headline bar and a price tag
    const ad = (w, h, k) => {
      const c0 = scr[k % 5], c1 = scr[(k + 2) % 5];
      g.quad(0, 0, 0.012, w, h, 0, 1, 0x101820, dimHex(c0, 0.35), 1);
      g.quad(-w * 0.2, -h * 0.05, 0.014, w * 0.45, h * 0.62, 0, 1, c1, dimHex(c1, 0.8), 1);
      g.quad(w * 0.24, h * 0.22, 0.014, w * 0.4, h * 0.14, 0, 1, 0xffffff, 0xd8d8d8, 1);
      g.quad(w * 0.24, -h * 0.02, 0.014, w * 0.3, h * 0.08, 0, 1, 0xffffff, 0xa0a0a0, 1);
      g.quad(w * 0.3, -h * 0.28, 0.014, w * 0.18, h * 0.16, 0, 1, 0xffd400, 0xc8a000, 1);
    };
    g.at(0.5, 0.9, 0, g => {
      g.box(0, fh * 1.5, -0.002, 0.8, fh * 3.5, 0.012, DARK);
      g.at(0, 0, 0, () => ad(0.74, fh * 3.2, b.variant), fh * 3.25);
      lobby(g, 0, -0.03, 0.6, 0.04, fh * 1.2, p, r);
    });
    g.at(0.9, 0.5, PI / 2, g => { g.box(0, fh * 2, -0.002, 0.6, fh * 3, 0.012, DARK); g.at(0, 0, 0, () => ad(0.56, fh * 2.8, b.variant + 3), fh * 3.5); });
    for (let f = 1; f < fl; f++) sides(g, 0.5, 0.5, 0.8, 0.8, (g, L) => g.quad(0, f * fh, 0.004, L, 0.01, 0, 1, scr[(f + b.variant) % 5], scr[(f + b.variant) % 5], 1, LED), 0b1100);
    g.box(0.5, H, 0.5, 0.82, 0.03, 0.82, DARK); roofJunk(g, 0.5, H + 0.03, 0.5, 0.6, 0.6, r, 4);
    g.box(0.3, H + 0.03, 0.3, 0.01, 0.25, 0.01, METAL); g.sphere(0.3, H + 0.28, 0.3, 0.012, 0xff3030, 0xff2020, 1);
  },
];

const COM3 = [
  // 0: setback glass tower with spire
  (g, b, p, r) => {
    pave(g, 0xcfc8ba);
    const fl = 26 + (b.variant % 4) * 3, fh = 0.17, gl = pick(TGLASS, b.variant);
    const f1 = Math.floor(fl * 0.55), f2 = Math.floor(fl * 0.3), f3 = fl - f1 - f2;
    lobby(g, 0.5, 0.5, 0.82, 0.82, fh * 1.4, p, r, 0x3f5f70);
    g.box(0.5, fh * 1.4, 0.5, 0.86, 0.02, 0.86, METAL, null, 0, 0, MET);
    const y1 = fh * 1.4 + 0.02;
    curtain(g, 0.5, 0.5, 0.78, 0.78, y1, f1, fh, { glass: gl, r, litP: 0.42, cols: 6, bandC: 0xdfe6ea, band: 0.12, mullC: 0xb9c3c9 });
    const y2 = y1 + f1 * fh;
    g.box(0.5, y2, 0.5, 0.8, 0.03, 0.8, METAL, null, 0, 0, MET);
    curtain(g, 0.5, 0.5, 0.6, 0.6, y2 + 0.03, f2, fh, { glass: gl, r, litP: 0.42, cols: 5, bandC: 0xdfe6ea, band: 0.12, mullC: 0xb9c3c9 });
    const y3 = y2 + 0.03 + f2 * fh;
    g.box(0.5, y3, 0.5, 0.62, 0.03, 0.62, METAL, null, 0, 0, MET);
    curtain(g, 0.5, 0.5, 0.4, 0.4, y3 + 0.03, f3, fh, { glass: gl, r, litP: 0.42, cols: 3, bandC: 0xdfe6ea, band: 0.12 });
    const y4 = y3 + 0.03 + f3 * fh;
    sides(g, 0.5, 0.5, 0.42, 0.42, (g, L) => g.quad(0, y4 - 0.02, 0.006, L, 0.03, 0, 1, p.acc, p.acc, 1, LED));
    g.frustum(0.5, y4, 0.5, 0.36, 0.36, 0.1, 0.1, 0.4, 0xdfe6ea, null, 0, 0, MET);
    g.cyl(0.5, y4 + 0.4, 0.5, 0.005, 0.02, 1.0, 6, METAL, null, 0, MET);
    g.sphere(0.5, y4 + 1.4, 0.5, 0.02, 0xff3030, 0xff2020, 1);
    tree(g, 0.06, 0.94, 0.6); tree(g, 0.94, 0.06, 0.6);
  },
  // 1: cylindrical glass tower with LED rings and dome crown
  (g, b, p, r) => {
    pave(g, 0xd0c9bb);
    const fl = 26 + (b.variant % 4) * 3, fh = 0.17, H = fl * fh, gl = pick(TGLASS, b.variant + 3), R0 = 0.36;
    g.ngon(0.5, 0, 0.5, 0.42, fh * 1.5, 12, 0x3f5f70, litVariant(WARM, r()), 0, GLS);
    g.ngon(0.5, fh * 1.5, 0.5, R0, H - fh * 1.5, 12, gl, null, 0, GLS, 0, false);
    for (let f = 2; f <= fl; f++) g.ngon(0.5, f * fh, 0.5, R0 + 0.012, 0.012, 12, f % 6 === 0 ? p.acc : 0xe2e8ec, f % 6 === 0 ? p.acc : null, f % 6 === 0 ? 1 : 0, f % 6 === 0 ? LED : 0);
    for (let f = 2; f < fl; f++) for (let i = 0; i < 12; i++) {
      if (r() > 0.4) continue;
      const a = (i + 0.5) / 12 * PI * 2, rr = R0 * Math.cos(PI / 12) + 0.002;
      g.quad(0.5 + Math.cos(a) * rr, f * fh + fh * 0.55, 0.5 + Math.sin(a) * rr, 2 * R0 * Math.sin(PI / 12) * 0.92, fh * 0.6, Math.cos(a), Math.sin(a), gl, litVariant(COOL, r()), 0, GLS);
    }
    g.halfSphere(0.5, H, 0.5, R0, 0x8fb3c9, null, 12, 4, GLS);
    g.cyl(0.5, H + R0 - 0.02, 0.5, 0.004, 0.016, 0.7, 6, METAL, null, 0, MET);
    g.sphere(0.5, H + R0 + 0.68, 0.5, 0.018, 0xff3030, 0xff2020, 1);
    for (const [x, z] of [[0.08, 0.08], [0.92, 0.92], [0.92, 0.08], [0.08, 0.92]]) palm(g, x, z, 0.8);
  },
  // 2: black glass + gold mullions, glowing crown lantern
  (g, b, p, r) => {
    pave(g, 0x8a8f94);
    const fl = 28 + (b.variant % 4) * 3, fh = 0.17, H = fl * fh, s = 0.72;
    const gold = p.styled ? p.acc : 0xd4a83a;
    g.box(0.5, 0, 0.5, s + 0.06, fh * 2, s + 0.06, 0x1d2329);
    sides(g, 0.5, 0.5, s + 0.06, s + 0.06, (g, L) => { g.quad(0, fh * 0.8, 0.004, L * 0.7, fh * 1.4, 0, 1, 0x26323c, litVariant(WARM, r()), 0, GLS); g.quad(0, fh * 1.6, 0.006, L * 0.74, 0.012, 0, 1, gold, null, 0, MET); });
    curtain(g, 0.5, 0.5, s, s, fh * 2, fl - 2, fh, { glass: 0x34506a, r, litP: 0.38, lit: WARM, cols: 6, bandC: 0x404c58, band: 0.1, mullC: gold, mullSurf: MET, mullW: 0.01, bandEvery: 1 });
    sides(g, 0.5, 0.5, s, s, (g, L) => { for (const x of [-L / 2, L / 2]) g.box(x, fh * 2, 0, 0.02, H - fh * 2, 0.02, gold, null, 0, 0, MET); });
    g.box(0.5, H, 0.5, s, 0.03, s, gold, null, 0, 0, MET);
    g.box(0.5, H + 0.03, 0.5, s - 0.12, 0.35, s - 0.12, 0x26323c, gold, 1, GLS);
    sides(g, 0.5, 0.5, s - 0.12, s - 0.12, (g, L) => { for (let k = 0; k <= 5; k++) g.box(-L / 2 + L * k / 5, H + 0.03, 0.004, 0.012, 0.35, 0.012, gold, null, 0, 0, MET); });
    g.frustum(0.5, H + 0.38, 0.5, s - 0.1, s - 0.1, 0.12, 0.12, 0.3, 0x1d2329);
    g.cyl(0.5, H + 0.68, 0.5, 0.004, 0.014, 0.4, 6, gold, null, 0, MET);
    g.sphere(0.5, H + 1.08, 0.5, 0.016, 0xff3030, 0xff2020, 1);
  },
  // 3: twisting tower (rotated floor plates)
  (g, b, p, r) => {
    pave(g, 0xd5cec0); lawn(g, 0x86b85e, 0.1);
    const fl = 24 + (b.variant % 4) * 3, fh = 0.17, per = 2, n = Math.floor(fl / per), s = 0.56, gl = pick(TGLASS, b.variant + 1);
    lobby(g, 0.5, 0.5, 0.6, 0.6, fh * 1.2, p, r, 0x3f5f70);
    for (let k = 0; k < n; k++) {
      const y = fh * 1.2 + k * per * fh, ry = k * 0.055;
      g.at(0.5, 0.5, ry, g => {
        g.box(0, y, 0, s, per * fh, s, gl, null, 0, 0, GLS);
        g.box(0, y, 0, s + 0.03, 0.014, s + 0.03, TRIM);
        sides(g, 0, 0, s, s, (g, L) => { for (let f = 0; f < per; f++) for (let c = 0; c < 4; c++) if (r() < 0.42) g.quad(-L / 2 + L * (c + 0.5) / 4, y + (f + 0.55) * fh, 0.003, L / 4 * 0.86, fh * 0.6, 0, 1, gl, litVariant(COOL, r()), 0, GLS); g.quad(-L / 2 + 0.005, y + per * fh / 2, 0.004, 0.01, per * fh, 0, 1, TRIM); });
      });
    }
    const H = fh * 1.2 + n * per * fh;
    g.at(0.5, 0.5, n * 0.055, g => { g.box(0, H, 0, s + 0.03, 0.03, s + 0.03, TRIM); g.box(0, H + 0.03, 0, 0.3, 0.12, 0.3, 0x9aa1a8); sides(g, 0, 0, s + 0.03, s + 0.03, (g, L) => g.quad(0, H + 0.015, 0.003, L, 0.02, 0, 1, p.acc, p.acc, 1, LED)); });
    g.cyl(0.5, H + 0.15, 0.5, 0.004, 0.012, 0.5, 6, METAL); g.sphere(0.5, H + 0.66, 0.5, 0.016, 0xff3030, 0xff2020, 1);
    palm(g, 0.1, 0.9, 0.8); palm(g, 0.9, 0.1, 0.8);
  },
  // 4: tapered tower with helipad on top
  (g, b, p, r) => {
    pave(g, 0xc9c2b4);
    const fl = 26 + (b.variant % 4) * 3, fh = 0.17, H = fl * fh, gl = pick(TGLASS, b.variant + 4);
    g.box(0.5, 0, 0.5, 0.86, fh * 3, 0.86, p.styled ? p.wall : 0xd8d4cc);
    sides(g, 0.5, 0.5, 0.86, 0.86, (g, L) => { for (let f = 0; f < 3; f++) g.quad(0, f * fh + fh * 0.5, 0.004, L * 0.9, fh * 0.6, 0, 1, 0x3f5f70, r() < 0.7 ? litVariant(WARM, r()) : null, 0, GLS); });
    g.frustum(0.5, fh * 3, 0.5, 0.74, 0.74, 0.48, 0.48, H - fh * 3, gl, null, 0, 0, GLS);
    const seg = 6, hh = (H - fh * 3) / seg;
    for (let k = 1; k <= seg; k++) { const t = k / seg, w = 0.74 + (0.48 - 0.74) * t + 0.016; g.box(0.5, fh * 3 + k * hh - 0.012, 0.5, w, 0.014, w, 0xe2e8ec); }
    for (let k = 0; k < seg * 3; k++) {
      const t = (k + 0.5) / (seg * 3), w = 0.74 + (0.48 - 0.74) * t, y = fh * 3 + (H - fh * 3) * t;
      sides(g, 0.5, 0.5, w + 0.004, w + 0.004, (g, L) => { for (let c = 0; c < 4; c++) if (r() < 0.38) g.quad(-L / 2 + L * (c + 0.5) / 4, y, 0.002, L / 4 * 0.85, hh / 3 * 0.55, 0, 1, gl, litVariant(COOL, r()), 0, GLS); });
    }
    g.box(0.5, H, 0.5, 0.5, 0.04, 0.5, 0x3b4148);
    g.cyl(0.5, H + 0.04, 0.5, 0.2, 0.2, 0.004, 16, 0x2b2f33); g.cyl(0.5, H + 0.044, 0.5, 0.17, 0.17, 0.002, 16, 0xe9b949);
    g.cyl(0.5, H + 0.0445, 0.5, 0.155, 0.155, 0.002, 16, 0x2b2f33);
    g.box(0.46, H + 0.046, 0.5, 0.02, 0.002, 0.12, 0xffffff); g.box(0.54, H + 0.046, 0.5, 0.02, 0.002, 0.12, 0xffffff); g.box(0.5, H + 0.046, 0.5, 0.08, 0.002, 0.02, 0xffffff);
    for (const [x, z] of [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]]) g.sphere(x, H + 0.05, z, 0.01, 0xff3030, 0xff2020, 1, 4, 3);
    tree(g, 0.06, 0.06, 0.6); tree(g, 0.94, 0.94, 0.6);
  },
  // 5: twin blades with vertical LED stripes and sky lobby
  (g, b, p, r) => {
    pave(g, 0xcfc8ba);
    const fl = 28 + (b.variant % 4) * 3, fh = 0.17, H = fl * fh, gl = pick(TGLASS, b.variant + 5);
    lobby(g, 0.5, 0.5, 0.84, 0.6, fh * 1.6, p, r, 0x3f5f70);
    const B = (cx, cz, sx, sz, n) => {
      curtain(g, cx, cz, sx, sz, fh * 1.6, n, fh, { glass: gl, r, litP: 0.4, cols: 3, bandC: 0xe2e8ec, band: 0.1 });
      sides(g, cx, cz, sx, sz, (g, L) => g.quad(-L / 2 + 0.012, fh * 1.6 + n * fh / 2, 0.006, 0.012, n * fh, 0, 1, p.acc, p.acc, 1, LED), 0b0101);
      return fh * 1.6 + n * fh;
    };
    const h1 = B(0.31, 0.44, 0.34, 0.6, fl - 2), h2 = B(0.69, 0.56, 0.34, 0.6, fl - 6);
    g.frustum(0.31, h1, 0.44, 0.34, 0.6, 0.34, 0.1, 0.5, gl, null, 0, 0, GLS);
    g.frustum(0.69, h2, 0.56, 0.34, 0.6, 0.34, 0.1, 0.4, gl, null, 0, 0, GLS);
    const ys = fh * 1.6 + (fl - 12) * fh;
    g.box(0.5, ys, 0.5, 0.06, fh * 2, 0.3, 0x8fb3c9, litVariant(WARM, r()), 0, GLS);
    g.cyl(0.31, h1 + 0.5, 0.44, 0.004, 0.012, 0.6, 4, METAL); g.sphere(0.31, h1 + 1.1, 0.44, 0.016, 0xff3030, 0xff2020, 1);
    palm(g, 0.08, 0.92, 0.85); palm(g, 0.92, 0.92, 0.85);
  },
];

MODELS.com = (g, b) => {
  const lv = Math.min(3, Math.max(1, b.level | 0)), d = ((b.variant || 1) - 1) % 6;
  const p = pal(b, COM_PAL), r = rng(b.variant * 173 + lv * 29 + 5);
  [COM1, COM2, COM3][lv - 1][d](g, b, p, r);
};

// =====================================================================================
// INDUSTRIAL  (life/fx.js emits smoke at: L1 designs 0 & 3 -> (0.8, 0.42, 0.3); all L2 -> (0.85, 1.18, 0.25))
// =====================================================================================
function sawtooth(g, cx, y, cz, sx, sz, n, roofC, glassC = 0x6f8fa3) {
  const d = sz / n;
  for (let i = 0; i < n; i++) {
    const z0 = cz - sz / 2 + i * d, z1 = z0 + d, h = d * 0.55;
    const pts = [[cx - sx / 2, y, z0], [cx + sx / 2, y, z0], [cx + sx / 2, y + h, z0], [cx - sx / 2, y + h, z0]];
    g.poly(pts, glassC, [0, 0, -1], r0 => null, 0, GLS);
    g.poly([[cx - sx / 2, y + h, z0], [cx + sx / 2, y + h, z0], [cx + sx / 2, y, z1], [cx - sx / 2, y, z1]], roofC, [0, 1, 0.6]);
    g.poly([[cx - sx / 2, y, z0], [cx - sx / 2, y + h, z0], [cx - sx / 2, y, z1]], roofC, [-1, 0, 0]);
    g.poly([[cx + sx / 2, y, z0], [cx + sx / 2, y + h, z0], [cx + sx / 2, y, z1]], roofC, [1, 0, 0]);
  }
}
function rollDoor(g, x, w, h, c = 0x9aa1a8) {
  g.quad(x, h / 2, 0.004, w + 0.02, h + 0.01, 0, 1, 0x3b4148);
  g.quad(x, h / 2, 0.006, w, h, 0, 1, c);
  for (let k = 1; k < 5; k++) g.quad(x, h * k / 5, 0.007, w, 0.004, 0, 1, 0x7d868d);
}
function chimney(g, x, z, y0, top, r0 = 0.05, c1 = 0xb34a3a, c2 = 0xf2f2f2) {
  const h = top - y0, bands = 4;
  for (let k = 0; k < bands; k++) g.cyl(x, y0 + h * k / bands, z, r0 * (1 - (k + 1) * 0.06), r0 * (1 - k * 0.06), h / bands, 7, k % 2 ? c2 : c1, null, 0, 0, false, false);
  g.cyl(x, top - 0.02, z, r0 * 0.85, r0 * 0.8, 0.02, 7, 0x333333, null, 0, 0, false);
}
function pipe(g, x0, z0, x1, z1, y, rr = 0.012, c = 0xb9c0c6) { g.beam(x0, z0, x1, z1, y, rr * 2, rr * 2, c, null, 0, MET); }
const IND1 = [
  // 0: sawtooth warehouse with loading docks, truck & containers (+ chimney)
  (g, b, p, r) => {
    g.flat(0.5, 0.004, 0.5, 0.92, 0.92, 0x8f8f8a);
    const wall = p.wall;
    g.box(0.42, 0, 0.42, 0.72, 0.24, 0.6, wall);
    g.box(0.42, 0, 0.42, 0.73, 0.04, 0.61, 0x8a8178);
    sawtooth(g, 0.42, 0.24, 0.42, 0.72, 0.6, 4, p.roof);
    g.at(0.42, 0.72, 0, g => { for (const x of [-0.22, 0, 0.22]) rollDoor(g, x, 0.14, 0.15, p.acc); for (const x of [-0.22, 0, 0.22]) g.box(x, 0, 0.02, 0.16, 0.05, 0.04, 0x55585b); g.box(0, 0.18, 0.03, 0.66, 0.012, 0.06, DARK); });
    sides(g, 0.42, 0.42, 0.72, 0.6, (g, L) => row(g, L, 0.18, 4, { r, litP: 0.5, frame: null, ww: 0.1, wh: 0.04, glass: 0x5f7f93, lit: COOL }), 0b1010);
    chimney(g, 0.8, 0.3, 0, 0.42, 0.035, 0x8a8178, 0x9a9188);
    truck(g, 0.3, 0.86, 0, pick(CONT, b.variant));
    container(g, 0.86, 0, 0.62, PI / 2, pick(CONT, b.variant, 1)); container(g, 0.86, 0.062, 0.62, PI / 2, pick(CONT, b.variant, 2));
    g.stamp(T_FORKLIFT(), 0.7, 0, 0.86, PI);
  },
  // 1: container yard with site office and gantry
  (g, b, p, r) => {
    g.flat(0.5, 0.004, 0.5, 0.92, 0.92, 0x8a8a84);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) for (let s = 0; s < 1 + ((i + j + b.variant) % 3); s++) container(g, 0.24 + i * 0.24, s * 0.062, 0.24 + j * 0.13, 0, pick(CONT, i * 3 + j * 5 + s + b.variant));
    // gantry
    for (const x of [0.1, 0.9]) for (const z of [0.12, 0.42]) g.box(x, 0, z, 0.025, 0.3, 0.025, 0xf2b134);
    g.box(0.5, 0.3, 0.12, 0.84, 0.03, 0.03, 0xf2b134); g.box(0.5, 0.3, 0.42, 0.84, 0.03, 0.03, 0xf2b134);
    g.box(0.4, 0.27, 0.27, 0.06, 0.04, 0.32, 0x333333);
    // portacabin office
    g.box(0.3, 0, 0.72, 0.36, 0.12, 0.16, p.styled ? p.wall : 0xf2f2f2);
    g.at(0.3, 0.8, 0, g => { row(g, 0.36, 0.07, 3, { r, litP: 0.6, frame: DARK, ww: 0.06, wh: 0.05, lit: COOL }); });
    g.box(0.3, 0.12, 0.72, 0.38, 0.01, 0.18, 0x777777);
    g.stamp(T_FORKLIFT(), 0.7, 0, 0.62, 0.6); truck(g, 0.68, 0.84, 0, pick(CONT, b.variant + 3));
    tank(g, 0.08, 0, 0.9, 1.2);
  },
  // 2: brick workshop with gable roof, big door, pallets & crates
  (g, b, p, r) => {
    g.flat(0.5, 0.004, 0.5, 0.92, 0.92, 0x9a9590);
    const brick = p.styled ? p.wall : pick([0xa0523d, 0xb5654a, 0x8f4a38], b.variant);
    g.box(0.45, 0, 0.4, 0.7, 0.26, 0.5, brick);
    g.gableRoof(0.45, 0.26, 0.4, 0.7, 0.5, 0.14, p.roof, 0, brick, 0.03);
    g.at(0.45, 0.65, 0, g => { rollDoor(g, -0.14, 0.2, 0.19, 0x2f5f4f); row(g, 0.7, 0.16, 4, { r, litP: 0.5, frame: TRIM, mull: 2, ww: 0.06, wh: 0.07, lit: 0xffb862, skip: i => i < 2 }); door(g, 0.24, 0.11, 0.05, DWOOD); sign(g, 0.05, 0.27, 0.01, 0.3, 0.035, p.acc, false); });
    sides(g, 0.45, 0.4, 0.7, 0.5, (g, L) => row(g, L, 0.15, 3, { r, litP: 0.5, frame: TRIM, mull: 2, ww: 0.08, wh: 0.09, lit: 0xffb862 }), 0b1010);
    g.box(0.25, 0.3, 0.3, 0.04, 0.12, 0.04, brick);
    g.stamp(T_PALLETS(), 0.78, 0, 0.82); g.stamp(T_PALLETS(), 0.12, 0, 0.84, 0.3);
    for (let k = 0; k < 3; k++) g.box(0.86, 0, 0.2 + k * 0.08, 0.06, 0.05 + (k % 2) * 0.04, 0.06, 0xb08a5a);
    car(g, 0.5, 0.86, 0, pick(CARS, b.variant, 7));
  },
  // 3: steel quonset garage with cars (+ chimney)
  (g, b, p, r) => {
    g.flat(0.5, 0.004, 0.5, 0.92, 0.92, 0x7f7f7a);
    const steel = p.styled ? p.roof : pick([0x9aa4ad, 0x8b9da8, 0xa8a196], b.variant);
    g.at(0.4, 0.45, 0, g => {
      const pts = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * PI; pts.push([Math.cos(a) * 0.3, Math.sin(a) * 0.26]); }
      for (let i = 0; i < 8; i++) g.poly([[pts[i][0], pts[i][1], -0.3], [pts[i + 1][0], pts[i + 1][1], -0.3], [pts[i + 1][0], pts[i + 1][1], 0.3], [pts[i][0], pts[i][1], 0.3]], steel, [(pts[i][0] + pts[i + 1][0]), (pts[i][1] + pts[i + 1][1]), 0], null, 0, MET);
      for (const zz of [0.3, -0.3]) for (let i = 0; i < 8; i++) g.poly([[0, 0, zz], [pts[i][0], pts[i][1], zz], [pts[i + 1][0], pts[i + 1][1], zz]], p.wall, [0, 0, zz]);
      g.at(0, 0.3, 0, g => { rollDoor(g, 0, 0.26, 0.18, p.acc); g.quad(0, 0.22, 0.004, 0.16, 0.03, 0, 1, 0x5f7f93, litVariant(COOL, r()), 0, GLS); });
    });
    chimney(g, 0.8, 0.3, 0, 0.42, 0.03, 0x666b70, 0x7d868d);
    car(g, 0.82, 0.62, PI / 2, pick(CARS, b.variant, 2)); car(g, 0.3, 0.86, 0.1, pick(CARS, b.variant, 4)); car(g, 0.58, 0.86, -0.1, pick(CARS, b.variant, 6));
    for (let k = 0; k < 4; k++) g.cyl(0.1, 0, 0.2 + k * 0.04, 0.03, 0.03, 0.015, 8, 0x1a1a1a);
  },
  // 4: lumber yard — open shed, timber stacks, logs
  (g, b, p, r) => {
    g.flat(0.5, 0.004, 0.5, 0.92, 0.92, 0xa08a6a);
    for (const [x, z] of [[0.1, 0.1], [0.9, 0.1], [0.1, 0.5], [0.9, 0.5], [0.5, 0.1], [0.5, 0.5]]) g.box(x, 0, z, 0.02, 0.22, 0.02, DWOOD);
    g.gableRoof(0.5, 0.22, 0.3, 0.84, 0.44, 0.08, p.roof, 0, null, 0.02);
    for (let i = 0; i < 3; i++) for (let s = 0; s < 3; s++) g.box(0.22 + i * 0.28, s * 0.035, 0.3, 0.22, 0.032, 0.3, s % 2 ? 0xd9b98a : 0xc9a777);
    for (let k = 0; k < 5; k++) { g.at(0.35 + (k % 3) * 0.05, 0.72 + Math.floor(k / 3) * 0.0, PI / 2, g => g.cyl(0, 0.03 + Math.floor(k / 3) * 0.05, 0, 0.025, 0.025, 0.4, 7, 0x8d6e4f)); }
    for (let k = 0; k < 5; k++) { const x = 0.25 + (k % 3) * 0.055 + (k > 2 ? 0.0275 : 0), y = k > 2 ? 0.045 : 0; g.at(x, 0.72, 0, g => { g._t && 0; }); }
    for (let k = 0; k < 6; k++) { const x = 0.24 + (k % 3) * 0.055 + (k > 2 ? 0.027 : 0), y = k > 2 ? 0.047 : 0; g.at(x, 0.72, 0, g2 => { }, 0); const cg = g; cg.box(x, y, 0.72, 0.05, 0.05, 0.36, 0x9a7653); cg.quad(x, y + 0.025, 0.9005, 0.045, 0.045, 0, 1, 0xd9b98a); }
    g.stamp(T_FORKLIFT(), 0.72, 0, 0.72, PI / 2); truck(g, 0.6, 0.88, 0, 0x2f6f4f);
  },
  // 5: small depot with horizontal tanks and pipes
  (g, b, p, r) => {
    g.flat(0.5, 0.004, 0.5, 0.92, 0.92, 0x8f8f8a);
    g.box(0.3, 0, 0.7, 0.4, 0.2, 0.3, p.wall);
    g.at(0.3, 0.85, 0, g => { row(g, 0.4, 0.12, 3, { r, litP: 0.6, frame: DARK, ww: 0.07, wh: 0.06, lit: COOL }); door(g, 0.15, 0.1, 0.05, p.acc); });
    g.box(0.3, 0.2, 0.7, 0.42, 0.015, 0.32, 0x777777);
    for (const z of [0.22, 0.42]) { g.at(0.55, z, 0, g => { g.box(-0.2, 0, 0, 0.03, 0.06, 0.06, 0x666b70); g.box(0.2, 0, 0, 0.03, 0.06, 0.06, 0x666b70); }); g.at(0.55, z, PI / 2, g => g.cyl(0, 0.0, 0, 0.0, 0.0, 0.0, 3, 0)); }
    for (const z of [0.22, 0.42]) { g.at(0.55, z, 0, g => { const rr = 0.07; for (let i = 0; i < 10; i++) { const a0 = i / 10 * PI * 2, a1 = (i + 1) / 10 * PI * 2; g.poly([[-0.25, 0.1 + Math.cos(a0) * rr, Math.sin(a0) * rr], [0.25, 0.1 + Math.cos(a0) * rr, Math.sin(a0) * rr], [0.25, 0.1 + Math.cos(a1) * rr, Math.sin(a1) * rr], [-0.25, 0.1 + Math.cos(a1) * rr, Math.sin(a1) * rr]], i % 5 === 0 ? p.acc : 0xe8ecef, [0, Math.cos((a0 + a1) / 2), Math.sin((a0 + a1) / 2)], null, 0, GLO); } }); }
    pipe(g, 0.3, 0.32, 0.9, 0.32, 0.18); pipe(g, 0.9, 0.32, 0.9, 0.8, 0.18); g.box(0.9, 0, 0.8, 0.02, 0.2, 0.02, 0x777777);
    g.box(0.75, 0, 0.75, 0.12, 0.1, 0.12, 0x777f86); tank(g, 0.75, 0.1, 0.75, 1.2);
  },
];

const IND2 = [
  // 0: factory hall with red/white chimney & office front
  (g, b, p, r) => {
    g.flat(0.5, 0.004, 0.5, 0.92, 0.92, 0x8a8a84);
    g.box(0.42, 0, 0.45, 0.7, 0.36, 0.7, p.wall);
    sawtooth(g, 0.42, 0.36, 0.45, 0.7, 0.7, 5, p.roof);
    g.at(0.42, 0.8, 0, g => { rollDoor(g, -0.2, 0.18, 0.2, p.acc); rollDoor(g, 0.02, 0.18, 0.2, p.acc); g.box(0, 0.32, 0.004, 0.7, 0.04, 0.01, p.acc); });
    sides(g, 0.42, 0.45, 0.7, 0.7, (g, L) => { row(g, L, 0.12, 5, { r, litP: 0.6, frame: null, ww: 0.09, wh: 0.07, lit: 0xffe2a0, glass: 0x334455 }); row(g, L, 0.26, 5, { r, litP: 0.6, frame: null, ww: 0.09, wh: 0.07, lit: 0xffe2a0, glass: 0x334455 }); }, 0b1010);
    chimney(g, 0.85, 0.25, 0, 1.18, 0.06);
    g.cyl(0.85, 0.62, 0.25, 0.075, 0.075, 0.03, 8, 0x555555);
    pipe(g, 0.77, 0.25, 0.85, 0.25, 0.3);
    truck(g, 0.6, 0.9, PI, pick(CONT, b.variant, 2));
  },
  // 1: grain silos with conveyor
  (g, b, p, r) => {
    g.flat(0.5, 0.004, 0.5, 0.92, 0.92, 0x9a948a);
    for (let k = 0; k < 3; k++) { const x = 0.22 + k * 0.2; g.cyl(x, 0, 0.3, 0.085, 0.085, 0.72, 12, 0xd8d8d2, null, 0, MET); g.cone(x, 0.72, 0.3, 0.09, 0.08, 12, 0xb9c0c6); for (let s = 1; s < 5; s++) g.cyl(x, s * 0.15, 0.3, 0.088, 0.088, 0.01, 12, 0xa8aeb3); }
    g.box(0.42, 0.8, 0.3, 0.5, 0.06, 0.08, 0x9aa1a8);
    g.box(0.4, 0, 0.72, 0.5, 0.3, 0.3, p.wall);
    g.at(0.4, 0.87, 0, g => { rollDoor(g, -0.1, 0.16, 0.18, p.acc); row(g, 0.5, 0.24, 4, { r, litP: 0.6, frame: null, ww: 0.07, wh: 0.05, lit: 0xffe2a0 }); });
    g.hip(0.4, 0.3, 0.72, 0.52, 0.32, 0.08, p.roof);
    g.frustum(0.62, 0.3, 0.52, 0.06, 0.06, 0.06, 0.06, 0.0, 0x777777);
    g.hexa([[0.5, 0.3, 0.62], [0.56, 0.3, 0.62], [0.56, 0.3, 0.56], [0.5, 0.3, 0.56], [0.42, 0.82, 0.34], [0.48, 0.82, 0.34], [0.48, 0.82, 0.28], [0.42, 0.82, 0.28]], 0x8e979e);
    chimney(g, 0.85, 0.25, 0, 1.18, 0.045, 0x8a8178, 0xa09890);
  },
  // 2: refinery: spherical tank, cylinders, pipe rack, flare stack
  (g, b, p, r) => {
    g.flat(0.5, 0.004, 0.5, 0.92, 0.92, 0x8f8f8a);
    g.sphere(0.28, 0.22, 0.3, 0.17, 0xeef0f1, null, 0, 12, 8, GLO);
    for (let k = 0; k < 4; k++) { const a = k * PI / 2 + 0.6; g.box(0.28 + Math.cos(a) * 0.13, 0, 0.3 + Math.sin(a) * 0.13, 0.015, 0.2, 0.015, 0x777777); }
    for (let k = 0; k < 2; k++) { g.cyl(0.25 + k * 0.22, 0, 0.72, 0.09, 0.09, 0.22, 12, 0xe8ecef, null, 0, GLO); g.cyl(0.25 + k * 0.22, 0.22, 0.72, 0.09, 0.09, 0.006, 12, 0xb9c0c6); g.box(0.25 + k * 0.22, 0.12, 0.81, 0.18, 0.02, 0.003, p.acc); }
    for (const z of [0.5, 0.56]) pipe(g, 0.08, z, 0.92, z, 0.14, 0.01, z > 0.52 ? 0xd9a441 : 0xb9c0c6);
    for (let k = 0; k < 4; k++) g.box(0.12 + k * 0.25, 0, 0.53, 0.02, 0.14, 0.1, 0x777777);
    g.box(0.6, 0, 0.28, 0.14, 0.3, 0.14, 0x9aa1a8); g.box(0.6, 0.3, 0.28, 0.16, 0.02, 0.16, 0x666666);
    chimney(g, 0.85, 0.25, 0, 1.18, 0.03, 0x9aa1a8, 0xb9c0c6);
    g.cone(0.85, 1.16, 0.25, 0.025, 0.08, 6, 0xffa030, 0, 0xff7a1a, 1);
  },
  // 3: Danish-style brewery — brick hall, copper kettles behind glass, tall chimney
  (g, b, p, r) => {
    g.flat(0.5, 0.004, 0.5, 0.92, 0.92, 0x9a948a);
    const brick = p.styled ? p.wall : 0xa0523d, copper = 0xc8793c;
    g.box(0.4, 0, 0.5, 0.64, 0.4, 0.6, brick);
    for (let k = 0; k < 3; k++) g.box(0.4, 0.1 + k * 0.1, 0.5, 0.65, 0.008, 0.61, 0x8f4a38);
    g.gableRoof(0.4, 0.4, 0.5, 0.64, 0.6, 0.16, p.roof, 0, brick, 0.03);
    g.at(0.4, 0.8, 0, g => { g.quad(0, 0.17, 0.004, 0.5, 0.26, 0, 1, 0x3a5868, litVariant(WARM, r()), 0, GLS); for (let k = 1; k < 5; k++) g.quad(-0.25 + k * 0.1, 0.17, 0.006, 0.008, 0.26, 0, 1, DARK); for (let k = 0; k < 3; k++) { g.cyl(-0.15 + k * 0.15, 0, -0.06, 0.05, 0.05, 0.22, 10, copper, null, 0, MET); g.halfSphere(-0.15 + k * 0.15, 0.22, -0.06, 0.05, copper, null, 8, 3, MET); } sign(g, 0, 0.32, 0.005, 0.36, 0.05, 0x1f6b3a); });
    chimney(g, 0.85, 0.25, 0, 1.18, 0.05, 0xa0523d, 0x8f4a38);
    for (let k = 0; k < 3; k++) g.cyl(0.82, 0, 0.55 + k * 0.12, 0.04, 0.04, 0.05, 8, 0x8d6e4f);
    truck(g, 0.6, 0.9, PI, 0x1f6b3a);
  },
  // 4: mini cooling towers + power hall
  (g, b, p, r) => {
    g.flat(0.5, 0.004, 0.5, 0.92, 0.92, 0x8f8f8a);
    for (const [x, z] of [[0.28, 0.7], [0.62, 0.72]]) { g.cyl(x, 0, z, 0.12, 0.17, 0.28, 14, 0xdcdedd); g.cyl(x, 0.28, z, 0.13, 0.12, 0.14, 14, 0xdcdedd); g.cyl(x, 0.41, z, 0.13, 0.13, 0.01, 14, 0x9aa1a8); }
    g.box(0.42, 0, 0.3, 0.6, 0.3, 0.32, p.wall);
    sides(g, 0.42, 0.3, 0.6, 0.32, (g, L) => row(g, L, 0.2, 5, { r, litP: 0.6, frame: null, ww: 0.07, wh: 0.08, lit: 0xffe2a0, glass: 0x334455 }), 0b1011);
    g.box(0.42, 0.3, 0.3, 0.62, 0.02, 0.34, p.roof);
    roofJunk(g, 0.4, 0.32, 0.3, 0.4, 0.2, r, 3);
    chimney(g, 0.85, 0.25, 0, 1.18, 0.05);
    pipe(g, 0.42, 0.46, 0.42, 0.62, 0.15); pipe(g, 0.28, 0.46, 0.62, 0.46, 0.15);
  },
  // 5: logistics hub — big shed with many docks, trucks, solar roof
  (g, b, p, r) => {
    g.flat(0.5, 0.004, 0.5, 0.92, 0.92, 0x7f7f7a);
    g.box(0.45, 0, 0.42, 0.8, 0.3, 0.6, p.wall);
    g.box(0.45, 0.3, 0.42, 0.82, 0.02, 0.62, p.roof);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) solar(g, 0.22 + i * 0.22, 0.34, 0.3 + j * 0.24, 0.18, 0.18, 0.3);
    g.at(0.45, 0.72, 0, g => { for (let k = 0; k < 5; k++) rollDoor(g, -0.32 + k * 0.16, 0.11, 0.14, p.acc); g.box(0, 0.2, 0.03, 0.8, 0.01, 0.06, DARK); });
    sides(g, 0.45, 0.42, 0.8, 0.6, (g, L) => g.quad(0, 0.25, 0.004, L * 0.9, 0.03, 0, 1, p.acc, null), 0b1010);
    truck(g, 0.28, 0.87, 0, pick(CONT, b.variant, 1)); truck(g, 0.66, 0.87, PI, pick(CONT, b.variant, 4));
    chimney(g, 0.85, 0.25, 0.32, 1.18, 0.03, 0x9aa1a8, 0xb9c0c6);
  },
];

const IND3 = [
  // 0: data center: dark volume, LED strips, rooftop fans & generators
  (g, b, p, r) => {
    pave(g, 0x8a8f94);
    const c = p.styled ? p.wall : 0x2b2f36, led = p.styled ? p.acc : 0x2de0ff;
    g.box(0.5, 0, 0.45, 0.84, 0.42, 0.66, c);
    sides(g, 0.5, 0.45, 0.84, 0.66, (g, L) => { for (let k = 0; k < 4; k++) g.quad(0, 0.07 + k * 0.1, 0.004, L * 0.92, 0.012, 0, 1, 0x112233, led, 1, LED); });
    g.at(0.5, 0.78, 0, g => { g.quad(0, 0.1, 0.006, 0.24, 0.16, 0, 1, 0x3a5868, litVariant(COOL, r()), 0, GLS); });
    g.box(0.5, 0.42, 0.45, 0.86, 0.02, 0.68, 0x3a3f47);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const x = 0.2 + i * 0.2, z = 0.3 + j * 0.3; g.box(x, 0.44, z, 0.15, 0.05, 0.15, 0x6b737b); g.cyl(x, 0.49, z, 0.06, 0.06, 0.006, 10, 0x22272c); g.box(x, 0.495, z, 0.11, 0.002, 0.012, 0x888888, null, 0.4 * i); }
    for (let k = 0; k < 3; k++) g.box(0.25 + k * 0.25, 0, 0.88, 0.18, 0.08, 0.08, 0xe8ecef);
  },
  // 1: gigafactory: long white hall, solar roof, logo band, glass entrance
  (g, b, p, r) => {
    pave(g, 0xbfbab0);
    g.box(0.5, 0, 0.46, 0.88, 0.36, 0.7, 0xf2f2f0);
    sides(g, 0.5, 0.46, 0.88, 0.7, (g, L, s) => { g.quad(0, 0.29, 0.004, L, 0.04, 0, 1, p.acc, s === 0 ? p.acc : null, s === 0 ? 1 : 0); g.quad(0, 0.14, 0.004, L * 0.94, 0.12, 0, 1, 0x3a5868, r() < 0.7 ? litVariant(COOL, r()) : null, 0, GLS); });
    g.box(0.5, 0.36, 0.46, 0.9, 0.02, 0.72, 0xdadada);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) solar(g, 0.17 + i * 0.22, 0.4, 0.22 + j * 0.22, 0.2, 0.18, 0.25);
    g.box(0.5, 0, 0.87, 0.3, 0.16, 0.06, 0x5d86a6, litVariant(COOL, r()), 0, GLS);
    for (let k = 0; k < 4; k++) car(g, 0.12 + k * 0.1 + (k > 1 ? 0.5 : 0), 0.9, PI / 2, pick(CARS, k + b.variant));
  },
  // 2: chip fab — clean white blocks, blue glass band, exhaust stacks, tanks
  (g, b, p, r) => {
    pave(g, 0xd5d3ce);
    g.box(0.42, 0, 0.42, 0.68, 0.3, 0.6, 0xf4f6f8);
    sides(g, 0.42, 0.42, 0.68, 0.6, (g, L) => g.quad(0, 0.2, 0.004, L * 0.96, 0.07, 0, 1, 0x3d7dd8, litVariant(COOL, r()), 0, GLS));
    g.box(0.42, 0.3, 0.42, 0.5, 0.12, 0.42, 0xe8ecef);
    for (let k = 0; k < 4; k++) g.cyl(0.24 + k * 0.12, 0.42, 0.3, 0.025, 0.03, 0.22, 8, 0xc9d0d6, null, 0, MET);
    for (let k = 0; k < 3; k++) { g.cyl(0.86, 0, 0.2 + k * 0.16, 0.055, 0.055, 0.26, 10, 0xe8ecef, null, 0, GLO); g.box(0.86, 0.1, 0.2 + k * 0.16, 0.002, 0.02, 0.11, p.acc); }
    pipe(g, 0.76, 0.3, 0.86, 0.3, 0.22, 0.008); pipe(g, 0.76, 0.46, 0.86, 0.46, 0.22, 0.008);
    g.box(0.42, 0, 0.82, 0.24, 0.12, 0.1, 0x5d86a6, litVariant(COOL, r()), 0, GLS);
    tree(g, 0.1, 0.9, 0.6); tree(g, 0.75, 0.9, 0.6);
  },
  // 3: round tech campus HQ with courtyard garden & solar
  (g, b, p, r) => {
    lawn(g, 0x86b85e, 0.04);
    const n = 16, R1 = 0.4, R2 = 0.26, H = 0.3, gl = pick(TGLASS, b.variant);
    for (let i = 0; i < n; i++) {
      const a0 = i / n * PI * 2, a1 = (i + 1) / n * PI * 2;
      const o0 = [0.5 + Math.cos(a0) * R1, 0.5 + Math.sin(a0) * R1], o1 = [0.5 + Math.cos(a1) * R1, 0.5 + Math.sin(a1) * R1];
      const i0 = [0.5 + Math.cos(a0) * R2, 0.5 + Math.sin(a0) * R2], i1 = [0.5 + Math.cos(a1) * R2, 0.5 + Math.sin(a1) * R2];
      const am = (a0 + a1) / 2, on = r() < 0.6 ? litVariant(COOL, r()) : null;
      g.poly([[o0[0], 0, o0[1]], [o1[0], 0, o1[1]], [o1[0], H, o1[1]], [o0[0], H, o0[1]]], gl, [Math.cos(am), 0, Math.sin(am)], on, 0, GLS);
      g.poly([[i0[0], 0, i0[1]], [i1[0], 0, i1[1]], [i1[0], H, i1[1]], [i0[0], H, i0[1]]], gl, [-Math.cos(am), 0, -Math.sin(am)], r() < 0.6 ? litVariant(COOL, r()) : null, 0, GLS);
      g.poly([[o0[0], H, o0[1]], [o1[0], H, o1[1]], [i1[0], H, i1[1]], [i0[0], H, i0[1]]], 0xe9ecef, [0, 1, 0]);
      for (const f of [0.1, 0.2]) g.poly([[o0[0], f * 1.5, o0[1]], [o1[0], f * 1.5, o1[1]], [o1[0], f * 1.5 - 0.012, o1[1]], [o0[0], f * 1.5 - 0.012, o0[1]]].map(q => [0.5 + (q[0] - 0.5) * 1.01, q[1], 0.5 + (q[2] - 0.5) * 1.01]), 0xeef2f4, [Math.cos(am), 0, Math.sin(am)]);
      if (i % 2 === 0) solar(g, 0.5 + Math.cos(am) * 0.33, H + 0.01, 0.5 + Math.sin(am) * 0.33, 0.06, 0.06, 0.3);
    }
    tree(g, 0.5, 0.5, 0.8); bush(g, 0.42, 0.56); bush(g, 0.58, 0.44);
    for (const [x, z] of [[0.06, 0.06], [0.94, 0.94], [0.94, 0.06], [0.06, 0.94]]) tree(g, x, z, 0.6);
  },
  // 4: robotics plant — sawtooth with solar slopes, robot arms in the yard
  (g, b, p, r) => {
    pave(g, 0xb5b1a8);
    g.box(0.45, 0, 0.4, 0.8, 0.3, 0.56, 0xeef0f1);
    sides(g, 0.45, 0.4, 0.8, 0.56, (g, L) => g.quad(0, 0.15, 0.004, L * 0.95, 0.1, 0, 1, 0x3a5868, litVariant(COOL, r()), 0, GLS), 0b1011);
    sawtooth(g, 0.45, 0.3, 0.4, 0.8, 0.56, 4, 0x1d3a66, 0x8fb3c9);
    g.at(0.45, 0.68, 0, g => { g.quad(0, 0.26, 0.006, 0.8, 0.025, 0, 1, p.acc, p.acc, 1, LED); });
    for (let k = 0; k < 3; k++) { const x = 0.2 + k * 0.25; g.cyl(x, 0, 0.82, 0.03, 0.035, 0.03, 8, 0x333333); g.box(x, 0.03, 0.82, 0.025, 0.1, 0.025, 0xf08a24); g.box(x + 0.04, 0.12, 0.82, 0.1, 0.02, 0.02, 0xf08a24, null, 0.3); g.box(x + 0.09, 0.07, 0.83, 0.015, 0.05, 0.015, 0x333333); }
    g.box(0.85, 0, 0.78, 0.12, 0.06, 0.12, 0xe9b949);
  },
  // 5: battery / green hydrogen plant — rows of battery cubes, H2 tanks, small control building
  (g, b, p, r) => {
    pave(g, 0xbdb9b0);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const x = 0.14 + i * 0.16, z = 0.16 + j * 0.2; g.box(x, 0, z, 0.13, 0.1, 0.14, 0xf2f4f5); g.quad(x, 0.07, z + 0.0705, 0.13, 0.012, 0, 1, 0x1f9e89, 0x2de0a0, 1, LED); g.box(x, 0.1, z, 0.06, 0.012, 0.06, 0x888888); }
    for (let k = 0; k < 2; k++) { g.at(0.84, 0.2 + k * 0.2, 0, g => { g.cyl(0, 0, 0, 0.06, 0.06, 0.3, 10, 0xe8ecef, null, 0, GLO); g.halfSphere(0, 0.3, 0, 0.06, 0xe8ecef, null, 8, 3, GLO); g.box(0, 0.15, 0.06, 0.04, 0.03, 0.004, 0x3d7dd8); }); }
    g.box(0.4, 0, 0.82, 0.5, 0.16, 0.14, 0xe8ecef);
    g.at(0.4, 0.89, 0, g => row(g, 0.5, 0.09, 4, { r, litP: 0.6, frame: DARK, ww: 0.08, wh: 0.06, lit: COOL }));
    solar(g, 0.3, 0.17, 0.82, 0.2, 0.1); solar(g, 0.52, 0.17, 0.82, 0.2, 0.1);
    pipe(g, 0.7, 0.3, 0.84, 0.3, 0.05, 0.008);
  },
];

MODELS.ind = (g, b) => {
  const lv = Math.min(3, Math.max(1, b.level | 0)), d = ((b.variant || 1) - 1) % 6;
  const p = pal(b, IND_PAL), r = rng(b.variant * 197 + lv * 31 + 11);
  [IND1, IND2, IND3][lv - 1][d](g, b, p, r);
};

// =====================================================================================
// POWER
// =====================================================================================
MODELS.solar = (g, b) => {
  g.flat(1, 0.004, 1, 1.92, 1.92, 0xb5ad98);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 2; c++) {
    const x = 0.52 + c * 0.96, z = 0.24 + r * 0.36;
    for (const dx of [-0.35, 0, 0.35]) g.box(x + dx, 0, z, 0.02, 0.08, 0.02, 0x888888);
    solar(g, x, 0.08, z, 0.86, 0.24, 0.42, 0x1b3a6b);
  }
  g.box(1.84, 0, 1.84, 0.16, 0.12, 0.12, 0xe8ecef); g.box(1.84, 0.12, 1.84, 0.17, 0.01, 0.13, 0x9aa1a8);
  for (let k = 0; k <= 8; k++) { g.box(0.04 + k * 0.24, 0, 0.04, 0.012, 0.08, 0.012, 0x777777); g.box(0.04 + k * 0.24, 0, 1.96, 0.012, 0.08, 0.012, 0x777777); }
};
MODELS.wind = (g) => {
  g.flat(0.5, 0.004, 0.5, 0.5, 0.5, 0xb9b3a6);
  g.cyl(0.5, 0, 0.5, 0.16, 0.17, 0.04, 12, 0xbbbbbb);
  g.cyl(0.5, 0.04, 0.5, 0.028, 0.06, 1.76, 12, 0xf6f6f4, null, 0, GLO);
  g.box(0.5, 1.76, 0.52, 0.1, 0.09, 0.22, 0xf0f0ee, null, 0, 0, GLO);
  g.box(0.5, 1.81, 0.42, 0.07, 0.02, 0.04, 0xdddddd);
  g.sphere(0.5, 1.87, 0.46, 0.014, 0xff0000, 0xff2020, 1, 4, 3);
  g.box(0.5, 0.04, 0.56, 0.05, 0.08, 0.005, 0x777777);
  g.box(0.68, 0, 0.66, 0.1, 0.1, 0.08, 0xe8ecef); g.box(0.68, 0.1, 0.66, 0.11, 0.008, 0.09, 0x9aa1a8);
};
MODELS.gas = (g, b) => {
  g.flat(1.5, 0.004, 1.5, 2.9, 2.9, 0x8f8f8a);
  // turbine hall
  g.box(1.1, 0, 1.6, 1.8, 0.6, 1.0, 0x9aa1a8);
  g.box(1.1, 0.6, 1.6, 1.84, 0.03, 1.04, 0x6b747b);
  sides(g, 1.1, 1.6, 1.8, 1.0, (g, L) => { for (let k = 0; k < Math.round(L / 0.06); k++) g.quad(-L / 2 + (k + 0.5) * 0.06, 0.3, 0.003, 0.012, 0.58, 0, 1, 0x8a9198); row(g, L, 0.45, Math.round(L / 0.2), { r: rng(4), litP: 0.6, frame: null, ww: 0.12, wh: 0.06, lit: 0xffe2a0, glass: 0x334455 }); });
  g.quad(1.1, 0.52, 2.106, 1.0, 0.06, 0, 1, 0xe8b931, 0xffc400, 1);
  // cooling towers (smoke at (0.5,1.42,0.6) & (1.2,1.42,0.6))
  for (const x of [0.5, 1.2]) { g.cyl(x, 0, 0.6, 0.24, 0.32, 0.9, 16, 0xdcdedd); g.cyl(x, 0.9, 0.6, 0.22, 0.24, 0.5, 16, 0xdcdedd); g.cyl(x, 1.38, 0.6, 0.225, 0.225, 0.03, 16, 0x9aa1a8); }
  // chimney (smoke at (2.4,2.5,0.6))
  chimney(g, 2.4, 0.6, 0, 2.3, 0.1);
  g.cyl(2.4, 2.2, 0.6, 0.085, 0.085, 0.1, 8, 0xffffff);
  g.sphere(2.4, 2.45, 0.6, 0.03, 0xff0000, 0xff2020, 1);
  // transformer yard
  g.box(2.3, 0, 2.2, 0.8, 0.3, 1.2, 0x7c858c);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { g.box(2.05 + i * 0.25, 0.3, 1.9 + j * 0.55, 0.12, 0.1, 0.12, 0x5f676d); for (let k = 0; k < 3; k++) g.cyl(2.02 + i * 0.25 + k * 0.03, 0.4, 1.9 + j * 0.55, 0.008, 0.008, 0.08, 4, 0xc9a777); }
  for (const z of [1.9, 2.45]) g.box(2.3, 0.62, z, 0.8, 0.02, 0.02, 0x777777);
  for (const x of [1.92, 2.68]) for (const z of [1.9, 2.45]) g.box(x, 0.3, z, 0.02, 0.34, 0.02, 0x777777);
  pipe(g, 0.5, 0.95, 2.4, 0.95, 0.25, 0.03, 0xb9c0c6); pipe(g, 2.4, 0.6, 2.4, 0.95, 0.25, 0.03);
  for (const x of [0.2, 2.8]) g.cyl(x, 0, 2.7, 0.14, 0.14, 0.24, 12, 0xe8ecef, null, 0, GLO);
};
MODELS.nuclear = (g) => {
  g.flat(2, 0.004, 2, 3.9, 3.9, 0x9a9a94);
  g.cyl(1.0, 0, 1.0, 0.55, 0.85, 1.6, 24, 0xe8e8e8);
  g.cyl(1.0, 1.6, 1.0, 0.58, 0.55, 1.0, 24, 0xe8e8e8);
  g.cyl(1.0, 2.6, 1.0, 0.6, 0.6, 0.06, 24, 0xcfcfcf);
  g.cyl(1.0, 0.8, 1.0, 0.705, 0.712, 0.06, 24, 0xd94f3a);
  g.halfSphere(2.9, 0.3, 1.0, 0.7, 0xdfe6ea, null, 20, 8, GLO); g.cyl(2.9, 0, 1.0, 0.7, 0.7, 0.3, 20, 0xd0d8dc);
  g.cyl(2.9, 0.98, 1.0, 0.1, 0.1, 0.06, 8, 0x9aa1a8);
  g.box(2.0, 0, 3.0, 3.4, 0.6, 1.4, 0xb8c2c8);
  g.windows(2.0, 0, 3.0, 3.4, 1.4, 2, 0.28, { cols: 14, colsZ: 6, glass: 0x334455, lit: 0xdff6ff, litProb: 0.7, seed: 8 });
  g.box(2.0, 0.6, 3.0, 3.44, 0.03, 1.44, 0x5c6b73);
  for (let k = 0; k < 4; k++) solar(g, 1.0 + k * 0.65, 0.66, 3.0, 0.55, 0.5, 0.3);
  g.cyl(3.4, 0, 3.4, 0.05, 0.05, 0.6, 6, 0x999999);
  g.quad(2.0, 0.35, 3.705, 1.6, 0.08, 0, 1, 0x00ffcc, 0x00ffcc, 1, LED);
  pipe(g, 1.6, 1.0, 2.2, 1.0, 0.3, 0.04);
  for (let k = 0; k < 3; k++) g.cyl(3.6, 0, 1.9 + k * 0.32, 0.12, 0.12, 0.3, 12, 0xe8ecef, null, 0, GLO);
};

// =====================================================================================
// WATER
// =====================================================================================
MODELS.watertower = (g) => {
  g.flat(0.5, 0.004, 0.5, 0.7, 0.7, 0xbab4a6);
  for (const [x, z] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) g.cyl(x, 0, z, 0.022, 0.03, 0.92, 6, 0x8a8f94, null, 0, MET);
  for (const y of [0.3, 0.6]) { g.beam(0.3, 0.3, 0.7, 0.7, y, 0.01, 0.01, 0x8a8f94); g.beam(0.7, 0.3, 0.3, 0.7, y, 0.01, 0.01, 0x8a8f94); }
  g.cyl(0.5, 0, 0.5, 0.04, 0.04, 0.92, 6, 0x9aa1a8);
  g.cyl(0.5, 0.9, 0.5, 0.31, 0.2, 0.08, 16, 0x5fb4e0, null, 0, GLO);
  g.cyl(0.5, 0.98, 0.5, 0.31, 0.31, 0.3, 16, 0x5fb4e0, null, 0, GLO);
  g.cyl(0.5, 1.05, 0.5, 0.315, 0.315, 0.06, 16, 0xffffff);
  g.cone(0.5, 1.28, 0.5, 0.32, 0.16, 16, 0x3d8fc0);
  g.sphere(0.5, 1.45, 0.5, 0.015, 0xff3030, 0xff2020, 1, 4, 3);
  g.cyl(0.5, 1.21, 0.5, 0.33, 0.33, 0.012, 16, 0xdddddd);
};
MODELS.desal = (g) => {
  g.flat(1.5, 0.004, 1.5, 2.9, 2.9, 0xb9b3a6);
  g.box(1.5, 0, 0.8, 2.6, 0.5, 1.2, 0xe8eef0);
  g.box(1.5, 0.5, 0.8, 2.64, 0.03, 1.24, 0x5f8fa8);
  sides(g, 1.5, 0.8, 2.6, 1.2, (g, L) => { g.quad(0, 0.3, 0.004, L * 0.94, 0.14, 0, 1, 0x335566, litVariant(0xcff2ff, 0.5), 0, GLS); g.quad(0, 0.06, 0.004, L, 0.04, 0, 1, 0x2a9ad8); });
  for (let k = 0; k < 4; k++) { const x = 0.5 + k * 0.65; g.cyl(x, 0, 2.2, 0.27, 0.27, 0.06, 16, 0xcfcfcf); g.cyl(x, 0.06, 2.2, 0.25, 0.25, 0.005, 16, 0x6fc9e8, 0x1a6fa0, 0, GLO); g.cyl(x, 0.06, 2.2, 0.015, 0.015, 0.06, 4, 0x888888); g.box(x, 0.11, 2.2, 0.48, 0.01, 0.015, 0x888888, null, k); }
  for (let k = 0; k < 6; k++) g.cyl(0.4 + k * 0.42, 0.55, 0.8, 0.04, 0.04, 0.12, 8, 0x9aa1a8);
  pipe(g, 0.3, 1.5, 2.7, 1.5, 0.08, 0.03, 0x2a9ad8);
};

// =====================================================================================
// SERVICES
// =====================================================================================
function civic(g, w, h, color, accent, floors, signColor, o = {}) {
  const r = rng(w * 13 + floors + (o.seed || 0));
  g.flat(w / 2, 0.004, h / 2, w - 0.08, h - 0.08, o.ground ?? 0xd8d0c0);
  g.box(w / 2, 0, h / 2, w - 0.3, floors * 0.22, h - 0.4, color);
  g.box(w / 2, 0, h / 2, w - 0.28, 0.05, h - 0.38, o.base ?? 0x9a948a);
  sides(g, w / 2, h / 2, w - 0.3, h - 0.4, (g, L) => { for (let f = 0; f < floors; f++) row(g, L, f * 0.22 + 0.12, Math.round(L / 0.2), { r, litP: 0.75, frame: o.frame ?? TRIM, ww: 0.1, wh: 0.11, lit: 0xfff3d6 }); });
  g.box(w / 2, floors * 0.22, h / 2, w - 0.24, 0.05, h - 0.34, accent);
  g.box(w / 2, 0, h - 0.18, w * 0.5, 0.012, 0.12, 0xb9b3a6);
  g.box(w / 2, 0.2, h - 0.18, w * 0.5, 0.02, 0.1, accent);
  for (const x of [w / 4 + 0.04, w * 3 / 4 - 0.04]) g.box(x, 0, h - 0.14, 0.02, 0.2, 0.02, TRIM);
  if (signColor) g.box(w / 2, floors * 0.22 - 0.12, h - 0.19, 0.4, 0.1, 0.02, signColor, signColor, 0, 1);
  roofJunk(g, w / 2, floors * 0.22 + 0.05, h / 2, w - 0.6, h - 0.8, r, 3);
}
MODELS.security = (g) => {
  civic(g, 2, 2, 0x34495e, 0x2c3e50, 2, 0x3498db, { frame: 0x9aa1a8, seed: 1 });
  g.cyl(1.6, 0.44, 0.6, 0.01, 0.01, 0.5, 4, 0xcccccc); g.box(1.66, 0.85, 0.6, 0.12, 0.08, 0.01, 0xe8b931);
  for (let k = 0; k < 3; k++) car(g, 0.4 + k * 0.3, 1.88, 0, k === 1 ? 0x1d1d1f : 0xf2f2f2);
  g.box(0.5, 0.49, 0.5, 0.06, 0.02, 0.06, 0x3498db, 0x3498db, 0, 1);
};
MODELS.fire = (g) => {
  civic(g, 2, 2, 0xc0392b, 0xffffff, 2, 0xff5533, { seed: 2, frame: TRIM });
  g.at(1, 1.6, 0, g => { for (let k = 0; k < 3; k++) rollDoor(g, -0.5 + k * 0.5, 0.36, 0.28, 0xc9ced2); });
  g.box(1.7, 0, 0.5, 0.25, 1.0, 0.25, 0xa93226); g.box(1.7, 1.0, 0.5, 0.29, 0.04, 0.29, 0xffffff);
  g.at(1.7, 0.625, 0, g => win(g, 0, 0.8, 0.08, 0.12, { r: rng(3), litP: 0.8, frame: TRIM }));
  for (let k = 0; k < 2; k++) g.stamp(T_TRUCK(), 0.55 + k * 0.7, 0, 1.86, 0, 1, 0xd0281e);
};
MODELS.clinic = (g) => {
  civic(g, 2, 2, 0xf4f8fb, 0x16a085, 2, null, { seed: 3 });
  g.box(1, 0.44, 1.81, 0.3, 0.08, 0.02, 0xe74c3c, 0xff3b3b, 0, 1); g.box(1, 0.36, 1.81, 0.08, 0.24, 0.02, 0xe74c3c, 0xff3b3b, 0, 1);
  palm(g, 0.15, 1.85, 1.1); palm(g, 1.85, 1.85, 1.1); bush(g, 0.15, 0.2); bush(g, 1.85, 0.2);
};
MODELS.hospital = (g) => {
  const r = rng(22);
  g.flat(1.5, 0.004, 1.5, 2.9, 2.9, 0xd8d0c0);
  g.box(1.5, 0, 1.3, 2.4, 0.3, 1.6, 0xe9eef1);
  g.box(1.5, 0.3, 1.3, 2.4, 1.0, 1.6, 0xf4f8fb);
  curtain(g, 1.5, 1.3, 2.4, 1.6, 0.3, 5, 0.2, { glass: 0x5d86a6, r, litP: 0.7, lit: 0xe8faff, cols: 10, bandC: 0xf4f8fb, band: 0.45, mullC: 0xf4f8fb });
  sides(g, 1.5, 1.3, 2.4, 1.6, (g, L) => g.quad(0, 0.15, 0.004, L * 0.9, 0.18, 0, 1, 0x3a5868, litVariant(COOL, r()), 0, GLS));
  g.box(1.5, 1.3, 1.3, 2.44, 0.03, 1.64, 0x16a085);
  g.cyl(1.5, 1.33, 1.3, 0.35, 0.35, 0.01, 16, 0x666666);
  g.box(1.5, 1.34, 1.3, 0.3, 0.004, 0.08, 0xffffff); g.box(1.5, 1.34, 1.3, 0.08, 0.004, 0.3, 0xffffff);
  g.box(1.5, 0.9, 2.11, 0.36, 0.1, 0.02, 0xe74c3c, 0xff3b3b, 0, 1); g.box(1.5, 0.86, 2.11, 0.1, 0.3, 0.02, 0xe74c3c, 0xff3b3b, 0, 1);
  g.box(1.5, 0, 2.5, 2.4, 0.012, 0.6, 0x555555);
  g.box(1.5, 0.26, 2.2, 0.8, 0.02, 0.3, 0x16a085); for (const x of [1.15, 1.85]) g.box(x, 0, 2.32, 0.03, 0.26, 0.03, TRIM);
  g.stamp(T_TRUCK(), 0.7, 0, 2.6, 0, 0.9, 0xffffff); car(g, 2.2, 2.6, 0, 0xf2f2f2);
  for (const x of [0.2, 2.8]) for (const z of [0.25, 1.4, 2.6]) palm(g, x, z, 1.1);
};
MODELS.school = (g) => {
  civic(g, 2, 2, 0xe6b35a, 0xc0392b, 2, null, { seed: 4 });
  g.flat(1, 0.008, 0.35, 1.5, 0.5, 0x4caf50); g.flat(1, 0.01, 0.35, 1.2, 0.006, 0xffffff); g.flat(1, 0.01, 0.35, 0.006, 0.4, 0xffffff);
  for (const x of [0.32, 1.68]) g.box(x, 0, 0.35, 0.01, 0.12, 0.12, 0xffffff);
  g.cyl(0.25, 0, 0.3, 0.01, 0.01, 0.6, 4, 0xdddddd); g.box(0.33, 0.5, 0.3, 0.16, 0.1, 0.005, 0xe8b931);
  g.stamp(T_TRUCK(), 1.5, 0, 1.86, PI, 0.8, 0xf2b134);
  tree(g, 0.15, 1.8, 1.1); tree(g, 1.85, 1.8, 1.1);
};
MODELS.university = (g) => {
  const r = rng(31);
  g.flat(2, 0.004, 2, 3.9, 3.9, 0xd9cfbd);
  g.box(2, 0, 1.2, 3.4, 0.7, 1.4, 0xf0e6d2);
  sides(g, 2, 1.2, 3.4, 1.4, (g, L) => { for (let f = 0; f < 3; f++) row(g, L, f * 0.22 + 0.13, Math.round(L / 0.2), { r, litP: 0.7, frame: TRIM, ww: 0.08, wh: 0.12, lit: 0xfff3d6, sill: TRIM }); });
  g.box(2, 0, 1.95, 3.2, 0.04, 0.3, 0xe6dcc8);
  for (let k = 0; k < 8; k++) { g.cyl(0.6 + k * 0.4, 0.04, 2.0, 0.05, 0.05, 0.66, 10, 0xffffff); g.box(0.6 + k * 0.4, 0.04, 2.0, 0.12, 0.03, 0.12, 0xe6dcc8); }
  g.box(2, 0.7, 1.5, 3.4, 0.08, 2.0, 0xe0d6c2);
  g.gable(2, 0.78, 1.5, 3.4, 2.0, 0.35, 0x8c3b2a);
  g.at(2, 2.5, 0, g => g.poly([[-1.7, 0.78, 0.001], [1.7, 0.78, 0.001], [0, 1.13, 0.001]], 0xf0e6d2, [0, 0, 1]));
  g.cyl(2, 1.0, 1.2, 0.48, 0.5, 0.14, 16, 0xf0e6d2);
  g.halfSphere(2, 1.1, 1.2, 0.45, 0xe8b931, null, 16, 6, MET);
  g.cyl(2, 1.55, 1.2, 0.02, 0.03, 0.25, 6, 0xe8b931, null, 0, MET);
  g.flat(2, 0.008, 3.2, 3.6, 1.2, 0x5cb85c);
  g.flat(2, 0.01, 3.2, 0.2, 1.2, 0xd9cfbd); g.flat(2, 0.01, 3.2, 3.6, 0.15, 0xd9cfbd);
  for (const x of [0.4, 1.2, 2.8, 3.6]) tree(g, x, 2.8, 1.2);
  for (const x of [0.4, 1.2, 2.8, 3.6]) tree(g, x, 3.6, 1.1);
};

// =====================================================================================
// LEISURE
// =====================================================================================
MODELS.park = (g, b) => {
  g.flat(0.5, 0.005, 0.5, 0.96, 0.96, 0x6fbf4f);
  g.box(0.5, 0, 0.5, 0.9, 0.012, 0.1, 0xe2d3ad); g.box(0.5, 0, 0.5, 0.1, 0.012, 0.9, 0xe2d3ad);
  g.cyl(0.5, 0, 0.5, 0.12, 0.12, 0.014, 12, 0xe2d3ad);
  g.cyl(0.5, 0.014, 0.5, 0.06, 0.07, 0.05, 10, 0xcfc6b5); g.cyl(0.5, 0.05, 0.5, 0.05, 0.05, 0.004, 10, WATER, WATER_N, 0, GLO);
  palm(g, 0.2, 0.2, 1.05); palm(g, 0.8, 0.8, 1.15, 2); tree(g, 0.2, 0.8, 0.9);
  g.stamp(T_FLOWERBUSH(), 0.8, 0, 0.2, 0, 1.4); bush(g, 0.7, 0.3); bush(g, 0.3, 0.68, 0.9);
  // hammock between palms
  g.beam(0.24, 0.24, 0.38, 0.32, 0.1, 0.03, 0.006, 0xe76f51);
  for (const [x, z] of [[0.62, 0.62]]) { g.cyl(x, 0, z, 0.006, 0.008, 0.22, 4, 0x333333); g.sphere(x, 0.23, z, 0.018, 0xffffcc, 0xffe7a0, 0, 5, 4); }
  g.box(0.36, 0, 0.62, 0.1, 0.03, 0.03, WOOD); g.box(0.36, 0.03, 0.605, 0.1, 0.03, 0.006, WOOD);
};
MODELS.plaza = (g) => {
  g.flat(1, 0.006, 1, 1.96, 1.96, 0xe6dcc8);
  for (let k = 0; k < 6; k++) { g.flat(1, 0.008, 1, 1.9 - k * 0.3, 0.012, 0xd6cab2); g.flat(1, 0.008, 1, 0.012, 1.9 - k * 0.3, 0xd6cab2); }
  g.cyl(1, 0, 1, 0.5, 0.55, 0.1, 20, 0xcfc6b5);
  g.cyl(1, 0.1, 1, 0.45, 0.45, 0.005, 20, 0x48c9e8, 0x2a8ac8, 0, GLO);
  g.cyl(1, 0, 1, 0.06, 0.08, 0.45, 8, 0xdddddd); g.cyl(1, 0.3, 1, 0.16, 0.12, 0.03, 12, 0xdddddd); g.sphere(1, 0.5, 1, 0.1, 0x8fd6f0, 0x66ccff, 0, 8, 6, GLO);
  for (const [x, z] of [[0.25, 0.25], [1.75, 0.25], [0.25, 1.75], [1.75, 1.75]]) { g.cyl(x, 0, z, 0.1, 0.1, 0.05, 8, 0xcfc6b5); palm(g, x, z, 1.25, x * 3); }
  for (const [x, z] of [[1, 0.2], [1, 1.8], [0.2, 1], [1.8, 1]]) { g.cyl(x, 0, z, 0.01, 0.012, 0.32, 4, 0x222222); g.sphere(x, 0.33, z, 0.03, 0xffffee, 0xffe7a0, 0, 6, 4); }
  for (const [x, z, ry] of [[0.6, 0.45, 0], [1.4, 1.55, 0], [0.45, 1.4, PI / 2], [1.55, 0.6, PI / 2]]) g.box(x, 0, z, 0.2, 0.035, 0.05, WOOD, null, ry);
};
MODELS.beachclub = (g) => {
  g.box(1, 0, 1, 1.9, 0.05, 1.9, 0xc8a070);
  g.box(0.7, 0.05, 0.7, 1.0, 0.3, 0.8, 0xf5f1e8);
  g.at(0.7, 1.1, 0, g => { g.quad(0, 0.18, 0.004, 0.8, 0.18, 0, 1, 0x3a5868, 0xffc070, 0, GLS); });
  g.hip(0.7, 0.35, 0.7, 1.3, 1.1, 0.35, 0xd8b56a, -1, 0, 0xc49a52);
  for (let k = 0; k < 4; k++) { const x = 0.25 + k * 0.45; umbrella(g, x, 1.7, pick(ACCENT, k), 0.05, 1.6); g.stamp(T_LOUNGER(), x + 0.12, 0.05, 1.55, PI / 2); }
  g.box(1.5, 0.05, 0.6, 0.5, 0.012, 0.6, [0xeae2d2, 0x3ec7e0], 0x2a9ad8, 0, 0, GLO);
  for (let k = 0; k < 6; k++) g.sphere(0.2 + k * 0.3, 0.42, 1.25, 0.025, 0xffffff, pick([0xff4fd8, 0x4fd8ff, 0xffe04f], k), 1);
  palm(g, 1.85, 0.2, 1.3); palm(g, 1.8, 1.2, 1.2); palm(g, 0.15, 1.3, 1.1);
  g.box(1.5, 0.05, 1.1, 0.3, 0.12, 0.1, DWOOD); // bar
};
MODELS.cafe = (g, b) => {
  pave(g, 0xd8cdb8);
  g.box(0.5, 0, 0.42, 0.7, 0.3, 0.55, 0x2b2b2b);
  g.quad(0.5, 0.13, 0.697, 0.6, 0.18, 0, 1, 0x6b4a2b, 0xffc070, 0, GLS);
  g.at(0.5, 0.695, 0, g => g.awning(-0.36, 0.36, 0.26, 0, 0.12, 0.04, 0xe8b931, 0x2b2b2b, 8));
  g.box(0.5, 0.3, 0.42, 0.4, 0.08, 0.03, 0xffffff, 0xfff0d0, 0, 1);
  g.box(0.5, 0.3, 0.42, 0.72, 0.012, 0.57, 0x444444);
  for (const x of [0.25, 0.75]) umbrella(g, x, 0.88, 0xffffff, 0, 1.1);
  g.stamp(T_FLOWERBUSH(), 0.08, 0, 0.92, 0, 0.8); g.stamp(T_FLOWERBUSH(), 0.92, 0, 0.92, 0, 0.8);
};
MODELS.stadium = (g) => {
  g.cyl(2, 0, 2, 1.8, 1.9, 0.7, 28, 0xe5e8ea);
  for (let k = 0; k < 3; k++) g.cyl(2, 0.15 + k * 0.2, 2, 1.905 - k * 0.01, 1.91 - k * 0.01, 0.03, 28, 0xc9ced2);
  g.cyl(2, 0.7, 2, 1.85, 1.8, 0.1, 28, 0xd9534f);
  g.cyl(2, 0.02, 2, 1.3, 1.3, 0.69, 28, 0x9aa1a8);
  g.box(2, 0.05, 2, 0.8, 0.1, 0.8, 0x2255cc);
  g.box(2, 0.15, 2, 0.7, 0.01, 0.7, 0xffffff);
  for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + 0.78; g.cyl(2 + Math.cos(a) * 1.85, 0, 2 + Math.sin(a) * 1.85, 0.03, 0.03, 1.5, 4, 0xbbbbbb); g.box(2 + Math.cos(a) * 1.85, 1.5, 2 + Math.sin(a) * 1.85, 0.3, 0.12, 0.05, 0xffffff, 0xffffee, a, 0); }
};
MODELS.marina = (g) => {
  const r = rng(41);
  g.box(1.5, 0, 0.5, 2.6, 0.25, 0.8, 0xf2f2f2);
  g.windows(1.5, 0, 0.5, 2.6, 0.8, 1, 0.22, { glass: 0x3a6d8a, lit: 0xfff0c0, litProb: 0.8, seed: 41, band: true });
  g.box(1.5, 0.25, 0.5, 2.7, 0.03, 0.9, 0x1e8c7e);
  for (let k = 0; k < 4; k++) umbrella(g, 0.5 + k * 0.6, 0.6, 0xffffff, 0.28, 0.9);
  for (let k = 0; k < 3; k++) g.box(0.5 + k * 1.0, -0.05, 2.0, 0.12, 0.08, 1.9, 0xc8a070);
  g.box(1.5, -0.05, 1.1, 2.8, 0.08, 0.12, 0xc8a070);
  for (let k = 0; k < 3; k++) for (const z of [1.5, 2.2]) g.box(0.5 + k * 1.0, -0.05, z, 0.04, 0.14, 0.04, DWOOD);
  palm(g, 0.15, 0.95, 1.2); palm(g, 2.85, 0.95, 1.2);
};
MODELS.casino = (g) => {
  g.box(1.5, 0, 1.3, 2.6, 0.5, 1.8, 0x1a1a2e);
  g.box(1.5, 0.5, 1.3, 1.6, 1.4, 1.0, 0x16213e);
  g.windows(1.5, 0.5, 1.3, 1.6, 1.0, 7, 0.2, { glass: 0x2a2a4a, lit: 0xffd700, litProb: 0.7, seed: 51 });
  g.box(1.5, 1.9, 1.3, 1.7, 0.1, 1.1, 0xe8b931, 0xffc400, 0, 1);
  g.box(1.5, 0.35, 2.21, 2.2, 0.18, 0.02, 0xff2d75, 0xff2d75, 0, 1);
  g.quad(1.5, 0.3, 2.221, 2.1, 0.02, 0, 1, 0xffd700, 0xffd700, 1, LED);
  g.cyl(1.5, 0, 2.6, 0.3, 0.35, 0.08, 16, 0xcfc6b5); g.cyl(1.5, 0.08, 2.6, 0.28, 0.28, 0.005, 16, 0x48c9e8, 0x48c9e8, 1);
  for (const x of [0.3, 2.7]) palm(g, x, 2.6, 1.2);
};

// =====================================================================================
// ECONOMY
// =====================================================================================
MODELS.coworking = (g) => {
  const r = rng(61);
  g.flat(1, 0.004, 1, 1.9, 1.9, 0xd8cdb8);
  g.box(1, 0, 1, 1.5, 0.9, 1.4, 0xf5f1e8);
  curtain(g, 1, 1, 1.5, 1.4, 0, 4, 0.22, { glass: 0x4f7c99, r, litP: 0.8, lit: 0xe8f4ff, cols: 6, bandC: 0xf5f1e8, band: 0.3, mullC: 0xb07a4c });
  g.box(1, 0.88, 1, 1.54, 0.03, 1.44, [TRIM, 0x7fb35a]);
  for (let k = 0; k < 4; k++) { g.cone(0.45 + k * 0.36, 0.91, 0.6, 0.1, 0.18, 6, 0x3f9f3f); }
  for (let k = 0; k < 3; k++) umbrella(g, 0.6 + k * 0.4, 1.3, 0xe76f51, 0.91, 0.9);
  g.box(1, 0.62, 1.71, 0.8, 0.12, 0.02, 0x1e8c7e, 0x1ee8c8, 0, 1);
  for (let k = 0; k < 5; k++) g.box(0.4 + k * 0.08, 0, 1.85, 0.02, 0.04, 0.05, [0xe76f51, 0x3d7dd8, 0xe9b949][k % 3]); // bikes/scooters
  palm(g, 0.15, 0.15, 1.1); palm(g, 1.85, 1.85, 1.1);
};
MODELS.btcmine = (g) => {
  for (let k = 0; k < 3; k++) {
    g.box(0.5 + k * 1.0, 0, 1.5, 0.8, 0.5, 2.6, 0x2c2f33);
    g.box(0.5 + k * 1.0, 0.5, 1.5, 0.82, 0.02, 2.62, 0x3a3f47);
    for (let r = 0; r < 8; r++) g.quad(0.5 + k * 1.0 + 0.405, 0.25, 0.4 + r * 0.31, 0.01, 0.3, 1, 0, 0x111111, 0xf7931a, 1);
    for (let r = 0; r < 4; r++) g.cyl(0.5 + k * 1.0, 0.52, 0.5 + r * 0.66, 0.12, 0.12, 0.04, 10, 0x55595e);
  }
  g.cyl(1.5, 0.5, 1.5, 0.35, 0.35, 0.05, 16, 0xf7931a, 0xf7931a, 1);
};
MODELS.seaport = (g) => {
  g.box(2, 0, 2, 3.9, 0.04, 3.9, 0x8d8d8d);
  for (let k = 0; k < 6; k++) g.flat(2, 0.045, 0.3 + k * 0.6, 3.8, 0.012, 0xe9b949);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) for (let s = 0; s < 1 + ((r + c) % 3); s++) container(g, 0.5 + c * 0.55, 0.04 + s * 0.062, 0.6 + r * 0.32, 0, CONT[(r * 5 + c + s) % 8]);
  for (let k = 0; k < 2; k++) {
    const x = 1 + k * 2;
    for (const dx of [-0.25, 0.25]) for (const dz of [2.75, 3.85]) g.box(x + dx, 0, dz, 0.06, 1.6, 0.06, 0xe67e22);
    g.box(x, 1.6, 3.4, 0.6, 0.1, 1.4, 0xe67e22); g.box(x, 1.5, 3.9, 0.3, 0.12, 0.2, 0x333333);
    g.box(x, 1.7, 3.2, 0.2, 0.1, 0.2, 0xf2f2f2); g.sphere(x, 1.85, 3.2, 0.02, 0xff3030, 0xff2020, 1, 4, 3);
  }
  truck(g, 3.4, 1.0, PI / 2, 0xc0392b); truck(g, 3.6, 1.6, PI / 2, 0x2980b9);
  g.box(3.5, 0, 0.4, 0.6, 0.3, 0.4, 0xe8ecef); g.at(3.5, 0.6, 0, g => row(g, 0.6, 0.2, 4, { r: rng(77), litP: 0.7, frame: DARK, ww: 0.08, wh: 0.07, lit: COOL }));
};
MODELS.exchange = (g) => {
  g.box(1, 0, 1, 1.6, 0.5, 1.5, 0xf0e6d2);
  for (let k = 0; k < 6; k++) g.cyl(0.35 + k * 0.26, 0, 1.8, 0.05, 0.05, 0.5, 8, 0xffffff);
  g.box(1, 0.5, 1.2, 1.7, 0.08, 1.4, 0xe0d6c2);
  g.gable(1, 0.58, 1.2, 1.7, 1.4, 0.3, 0xe0d6c2);
  g.box(1, 0.58, 0.5, 1.2, 1.6, 0.8, 0x2b5a7d, null, 0, 0, GLS);
  g.windows(1, 0.58, 0.5, 1.2, 0.8, 8, 0.2, { glass: 0x1f3c55, lit: 0xdff0ff, litProb: 0.7, seed: 71, band: true });
  g.quad(1, 1.5, 0.905, 1.1, 0.25, 0, 1, 0x00ff88, 0x00ff88, 1);
};
MODELS.airport = (g) => {
  g.flat(3, 0.004, 2, 5.9, 3.9, 0x9a9a94);
  g.box(3, 0, 3.2, 5.8, 0.02, 0.6, 0x333333);
  for (let k = 0; k < 12; k++) g.box(0.5 + k * 0.45, 0.02, 3.2, 0.25, 0.005, 0.04, 0xffffff);
  for (let k = 0; k < 14; k++) { g.box(0.25 + k * 0.42, 0.02, 2.88, 0.04, 0.02, 0.04, 0x00ff66, 0x00ff66, 0, 1); g.box(0.25 + k * 0.42, 0.02, 3.52, 0.04, 0.02, 0.04, 0x00ff66, 0x00ff66, 0, 1); }
  g.box(2.5, 0, 1.0, 3.8, 0.5, 1.2, 0xdfe6ea);
  g.windows(2.5, 0, 1.0, 3.8, 1.2, 1, 0.45, { glass: 0x3a6d8a, lit: 0xe8f4ff, litProb: 1, seed: 81, band: true });
  g.halfSphere(2.5, 0.5, 1.0, 0.6, 0xbfc7cf, null, 16, 6, MET);
  for (let k = 0; k < 3; k++) { g.box(1.2 + k * 1.2, 0.2, 1.75, 0.08, 0.06, 0.5, 0xdfe6ea); }
  g.cyl(5.2, 0, 1.0, 0.1, 0.14, 1.5, 8, 0xdddddd); g.cyl(5.2, 1.5, 1.0, 0.25, 0.2, 0.25, 8, 0x3a6d8a, 0x88ccff, 0, GLS);
  g.box(3, 0, 2.2, 5.8, 0.015, 0.9, 0x555555);
  for (let k = 0; k < 6; k++) car(g, 0.4 + k * 0.2, 0.25, 0, pick(CARS, k));
};
MODELS.spaceport = (g) => {
  g.box(2.5, 0, 2.5, 4.8, 0.06, 4.8, 0x8d8d8d);
  g.box(2.5, 0.06, 2.5, 1.4, 0.3, 1.4, 0x555555);
  g.box(3.6, 0, 2.5, 0.3, 4.4, 0.3, 0xc0392b);
  for (let k = 0; k < 8; k++) g.box(3.4, 0.5 + k * 0.5, 2.5, 0.4, 0.04, 0.1, 0xc0392b);
  g.cyl(2.5, 0.36, 2.5, 0.28, 0.32, 3.2, 16, 0xf4f4f4, null, 0, GLO);
  g.cone(2.5, 3.56, 2.5, 0.28, 0.7, 16, 0x222222);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; g.box(2.5 + Math.cos(a) * 0.32, 0.36, 2.5 + Math.sin(a) * 0.32, 0.12, 0.5, 0.12, 0x333333); }
  g.box(2.5, 1.6, 2.5 + 0.29, 0.3, 0.6, 0.01, 0xe8b931);
  g.box(0.8, 0, 0.8, 1.2, 0.6, 1.0, 0xdfe6ea);
  g.windows(0.8, 0, 0.8, 1.2, 1.0, 2, 0.28, { glass: 0x3a6d8a, lit: 0xe8f4ff, litProb: 0.8, seed: 91 });
};

// ---------- LANDMARKS (base geometry; special extras added by landmarks module — keep dimensions) ----------
MODELS.residence = (g) => {
  // the August Residence: white column building w/ sage-green glass, warm wall lamp
  g.box(1, 0, 1, 1.7, 0.06, 1.7, 0xe9e4da);
  g.box(1, 0.06, 0.95, 1.4, 1.1, 1.2, 0xf7f3ea);
  g.box(1, 0.06, 1.56, 1.2, 0.9, 0.02, 0x8fae9e, 0xffe2b0, 0, 0, GLS); // sage glass facade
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
  sides(g, 1.5, 1.4, 2.2, 1.8, (g, L) => row(g, L, 0.55, Math.round(L / 0.3), { r: rng(5), litP: 0.7, frame: 0xe0d6c2, ww: 0.1, wh: 0.3, lit: 0xffe2b0 }), 0b1110);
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
    g.box(1.5, y + 0.3, 1.5, s, h, s, 0x6f9fc4, null, 0, 0, GLS);
    g.windows(1.5, y + 0.3, 1.5, s, s, Math.round(h / 0.2), 0.2, { glass: 0x2b5a7d, lit: 0xe8f4ff, litProb: 0.65, seed: 100 + k, band: true, winH: 0.4 });
    g.box(1.5, y + 0.3 + h - 0.04, 1.5, s + 0.06, 0.06, s + 0.06, 0xe8b931, 0xe8b931, 0, 1);
  }
  g.cyl(1.5, H + 0.3, 1.5, 0.02, 0.12, 2.6, 8, 0xdddddd, null, 0, MET);
  g.sphere(1.5, H + 2.9, 1.5, 0.08, 0xffffff, 0xffffff, 1);
};
MODELS.palace = (g) => {
  g.box(2.5, 0, 2.5, 4.8, 0.12, 4.8, 0xf2ead8);
  g.box(2.5, 0.12, 2.2, 3.6, 0.9, 2.2, 0xfaf3e0);
  g.windows(2.5, 0.12, 2.2, 3.6, 2.2, 3, 0.3, { glass: 0x6b4a2b, lit: 0xffd27a, litProb: 0.9, seed: 7, frame: 0xe8b931 });
  g.box(2.5, 1.02, 2.2, 3.8, 0.1, 2.4, 0xe8b931, null, 0, 0, MET);
  g.halfSphere(2.5, 1.12, 2.2, 0.9, 0xe8b931, null, 16, 8, MET);
  g.cone(2.5, 1.95, 2.2, 0.12, 0.7, 8, 0xe8b931, 0, null, 0, MET);
  for (const [x, z] of [[0.9, 1.1], [4.1, 1.1], [0.9, 3.3], [4.1, 3.3]]) { g.cyl(x, 0.12, z, 0.25, 0.25, 1.6, 10, 0xfaf3e0); g.cone(x, 1.72, z, 0.3, 0.6, 10, 0xe8b931, 0, null, 0, MET); }
  g.flat(2.5, 0.13, 4.2, 2.5, 0.8, 0x5cb85c);
  g.box(2.5, 0.12, 4.2, 1.0, 0.01, 0.5, 0x48c9e8, 0x2a8ac8, 0, 0, GLO);
  for (const x of [0.5, 4.5]) for (const z of [3.8, 4.5]) palm(g, x, z, 1.3);
};

// =====================================================================================
// MILITARY
// =====================================================================================
MODELS.battery = (g) => {
  g.box(1, 0, 1, 1.8, 0.2, 1.8, 0x6b705c);
  for (let k = 0; k < 6; k++) g.box(0.2 + k * 0.32, 0.2, 0.15, 0.2, 0.08, 0.12, 0xb8a77a); // sandbags
  for (const [x, z] of [[0.6, 0.6], [1.4, 1.4]]) { g.cyl(x, 0.2, z, 0.25, 0.3, 0.15, 12, 0x5a5f4c); g.box(x + 0.25, 0.3, z, 0.5, 0.06, 0.06, 0x3c3f33); g.box(x, 0.35, z, 0.18, 0.08, 0.18, 0x4b5040); }
  g.box(1.5, 0.2, 0.5, 0.3, 0.15, 0.25, 0x4b5040);
};
MODELS.barracks = (g) => {
  g.box(1.5, 0, 1.5, 2.9, 0.02, 2.9, 0x9c8f6e);
  for (let k = 0; k < 3; k++) {
    g.box(0.6 + k * 0.9, 0, 0.8, 0.7, 0.3, 1.2, 0x6b705c);
    g.gable(0.6 + k * 0.9, 0.3, 0.8, 1.2, 0.7, 0.15, 0x4b5040, Math.PI / 2);
    g.at(0.6 + k * 0.9, 1.4, 0, g => { door(g, 0, 0.18, 0.1, 0x3c3f33); });
    g.at(0.6 + k * 0.9 + 0.35, 0.8, PI / 2, g => row(g, 1.2, 0.17, 4, { r: rng(k + 9), litP: 0.7, frame: 0x4b5040, ww: 0.1, wh: 0.08 }));
  }
  g.cyl(2.6, 0, 2.5, 0.015, 0.015, 1.0, 4, 0xdddddd);
  g.box(2.75, 0.8, 2.5, 0.3, 0.18, 0.005, 0xe8b931);
  for (let k = 0; k < 3; k++) g.box(0.6 + k * 0.5, 0, 2.4, 0.3, 0.14, 0.18, 0x4b5320);
  for (const [x, z] of [[0.12, 0.12], [2.88, 0.12], [0.12, 2.88], [2.88, 2.88]]) { g.box(x, 0, z, 0.12, 0.5, 0.12, 0x6b705c); g.box(x, 0.5, z, 0.18, 0.1, 0.18, 0x4b5040); }
};
MODELS.navalbase = (g) => {
  g.box(1.2, 0, 1, 2.2, 0.4, 1.6, 0x7f8c8d);
  g.windows(1.2, 0, 1, 2.2, 1.6, 1, 0.3, { glass: 0x334455, lit: 0xffe2a0, litProb: 0.7, seed: 111 });
  g.box(1.2, 0.4, 1, 2.24, 0.03, 1.64, 0x5f6b6c);
  g.box(0.6, 0.43, 0.6, 0.2, 0.4, 0.2, 0x7f8c8d); g.cyl(0.6, 0.83, 0.6, 0.004, 0.006, 0.3, 4, 0xcccccc);
  g.box(3.2, -0.05, 2, 0.4, 0.1, 3.8, 0xaaaaaa);
  g.box(2.0, -0.05, 3.6, 2.2, 0.1, 0.3, 0xaaaaaa);
  for (let k = 0; k < 4; k++) g.box(3.32, 0.05, 0.5 + k * 1.0, 0.06, 0.05, 0.06, 0x333333);
};
MODELS.airbase = (g) => {
  g.box(2.5, 0, 3.2, 4.8, 0.02, 0.5, 0x333333);
  for (let k = 0; k < 10; k++) g.box(0.4 + k * 0.45, 0.02, 3.2, 0.25, 0.005, 0.04, 0xffffff);
  for (let k = 0; k < 3; k++) { g.halfSphere(0.9 + k * 1.4, 0.0, 1.2, 0.6, 0x6b705c, null, 14, 5); g.at(0.9 + k * 1.4, 1.2 + 0.0, 0, g => g.quad(0, 0.15, 0.6, 0.6, 0.3, 0, 1, 0x3c3f33)); }
  g.cyl(4.4, 0, 1.0, 0.08, 0.1, 1.0, 8, 0xdddddd); g.cyl(4.4, 1.0, 1.0, 0.2, 0.15, 0.2, 8, 0x3a6d8a, 0x88ccff, 0, GLS);
  g.box(2.5, 0, 2.3, 4.6, 0.012, 0.6, 0x555555);
};
MODELS.irondome = (g) => {
  g.box(1, 0, 1, 1.8, 0.1, 1.8, 0x6b705c);
  for (const [x, z] of [[0.55, 0.55], [1.45, 0.55], [0.55, 1.45]]) { g.box(x, 0.1, z, 0.4, 0.15, 0.3, 0x4b5320); g.box(x, 0.25, z, 0.4, 0.3, 0.3, 0x5a6340, null); for (let i = 0; i < 4; i++) g.quad(x - 0.15 + i * 0.1, 0.4, z + 0.151, 0.07, 0.07, 0, 1, 0x2a2d22); }
  g.cyl(1.45, 0.1, 1.45, 0.05, 0.05, 0.5, 6, 0x888888);
  g.box(1.45, 0.6, 1.45, 0.5, 0.35, 0.05, 0xcccccc);
  g.sphere(1.45, 0.98, 1.45, 0.03, 0xff0000, 0xff2020, 1);
};

// set the footprint for foliage fitting before every model build
for (const k of Object.keys(MODELS)) {
  const fn = MODELS[k];
  MODELS[k] = (g, b) => { FP.w = (b && b.w) || 1; FP.h = (b && b.h) || 1; return fn(g, b); };
}

export function hasModel(key) { return !!MODELS[key]; }
