// Geometry helpers for district / culture art, built on top of the core GB (render/geo.js).
// Everything here writes into a GB (vertex colours + emissive attribute, merged into city chunks),
// so it costs zero extra draw calls. Keep triangle counts low: box=12, cyl(6)=24, seg=12.
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
const _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), _e = new THREE.Euler();

export const R = (v, s = 0) => { const x = Math.sin(v * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x); };
export const pick = (arr, v, s = 0) => arr[Math.floor(R(v, s) * arr.length) % arr.length];

export function addGeo(g, geo, color, em = null, always = 0) { return g._add(geo, color, em, always); }

// generic transformed geometry
export function place(g, geo, x, y, z, rx, ry, rz, color, em = null, always = 0) {
  _e.set(rx, ry, rz); _q.setFromEuler(_e); _m.compose(_v.set(x, y, z), _q, _one); geo.applyMatrix4(_m);
  return g._add(geo, color, em, always);
}

// thin beam between two points (t = thickness)
export function seg(g, x0, y0, z0, x1, y1, z1, t, color, em = null, always = 0) {
  _d.set(x1 - x0, y1 - y0, z1 - z0); const len = _d.length(); if (len < 1e-5) return null;
  const geo = new THREE.BoxGeometry(t, len, t);
  _q.setFromUnitVectors(_up, _d.multiplyScalar(1 / len));
  _m.compose(_v.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), _q, _one);
  geo.applyMatrix4(_m);
  return g._add(geo, color, em, always);
}

// sagging wire with N pieces between two points; calls onPoint(x,y,z,k) at piece joints
export function wire(g, x0, y0, z0, x1, y1, z1, sag, n, t, color, onPoint) {
  let px = x0, py = y0, pz = z0;
  for (let k = 1; k <= n; k++) {
    const f = k / n, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f, y = y0 + (y1 - y0) * f - Math.sin(f * Math.PI) * sag;
    seg(g, px, py, pz, x, y, z, t, color);
    px = x; py = y; pz = z;
  }
  if (onPoint) for (let k = 0; k < n * 2 + 1; k++) {
    const f = (k + 0.5) / (n * 2 + 1), x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f, y = y0 + (y1 - y0) * f - Math.sin(f * Math.PI) * sag;
    onPoint(x, y, z, k);
  }
}

// cylinder lying along an axis ('x' | 'z')
export function cylAxis(g, x, y, z, r, len, axis, segs, color, em = null, always = 0) {
  const geo = new THREE.CylinderGeometry(r, r, len, segs);
  if (axis === 'x') geo.rotateZ(Math.PI / 2); else geo.rotateX(Math.PI / 2);
  geo.translate(x, y, z);
  return g._add(geo, color, em, always);
}

// lathe around Y from [[r,y],...] profile
export function lathe(g, pts, x, y, z, segs, color, em = null, always = 0) {
  const geo = new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(Math.max(0.0005, r), h)), segs);
  geo.translate(x, y, z);
  return g._add(geo, color, em, always);
}

// Russian onion dome sitting on y (radius r), with a gold spike
export function onion(g, x, y, z, r, color, tip = 0xe8c14a) {
  lathe(g, [[r * 0.62, 0], [r * 0.95, r * 0.35], [r * 1.05, r * 0.75], [r * 0.82, r * 1.15], [r * 0.42, r * 1.5], [r * 0.12, r * 1.82], [0.004, r * 2.15]], x, y, z, 8, color);
  g.cyl(x, y + r * 2.05, z, 0.004, 0.008, r * 0.9, 4, tip);
}

// a simple dome (half-ish sphere via lathe, cheaper than halfSphere)
export function dome(g, x, y, z, r, color, segs = 8, em = null, always = 0) {
  const pts = []; for (let k = 0; k <= 4; k++) { const a = k / 4 * Math.PI / 2; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  lathe(g, pts, x, y, z, segs, color, em, always);
}

// five-point star, extruded, facing +z, centre at (x,y,z)
const _starCache = new Map();
export function star(g, x, y, z, r, color, em = null, always = 0, ry = 0) {
  let base = _starCache.get(r);
  if (!base) {
    const s = new THREE.Shape();
    for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.42 : r; const px = Math.cos(a) * rr, py = Math.sin(a) * rr; k ? s.lineTo(px, py) : s.moveTo(px, py); }
    base = new THREE.ExtrudeGeometry(s, { depth: r * 0.18, bevelEnabled: false }); base.translate(0, 0, -r * 0.09);
    _starCache.set(r, base);
  }
  const geo = base.clone(); if (ry) geo.rotateY(ry); geo.translate(x, y, z);
  return g._add(geo, color, em, always);
}

// flag made of horizontal stripes (top -> bottom), hanging in the plane facing +z / -z (dir 'z') or +x/-x (dir 'x')
// x,y,z = top-left attach point at the pole. w,h size. canton: {color, w, h} optional
export function flag(g, x, y, z, w, h, stripes, dir = 'z', canton = null, em = null) {
  const n = stripes.length, sh = h / n;
  for (let k = 0; k < n; k++) {
    const cy = y - sh * (k + 0.5);
    if (dir === 'z') { g.quad(x + w / 2, cy, z, w, sh, 0, 1, stripes[k], em); g.quad(x + w / 2, cy, z, w, sh, 0, -1, stripes[k], em); }
    else { g.quad(x, cy, z + w / 2, w, sh, 1, 0, stripes[k], em); g.quad(x, cy, z + w / 2, w, sh, -1, 0, stripes[k], em); }
  }
  if (canton) {
    const cw = w * canton.w, ch = h * canton.h, o = 0.002;
    if (dir === 'z') { g.quad(x + cw / 2, y - ch / 2, z + o, cw, ch, 0, 1, canton.color); g.quad(x + cw / 2, y - ch / 2, z - o, cw, ch, 0, -1, canton.color); }
    else { g.quad(x + o, y - ch / 2, z + cw / 2, cw, ch, 1, 0, canton.color); g.quad(x - o, y - ch / 2, z + cw / 2, cw, ch, -1, 0, canton.color); }
  }
}
// vertical tricolour (stripes left -> right)
export function flagV(g, x, y, z, w, h, cols, dir = 'z') {
  const n = cols.length, sw = w / n;
  for (let k = 0; k < n; k++) {
    if (dir === 'z') { g.quad(x + sw * (k + 0.5), y - h / 2, z, sw, h, 0, 1, cols[k]); g.quad(x + sw * (k + 0.5), y - h / 2, z, sw, h, 0, -1, cols[k]); }
    else { g.quad(x, y - h / 2, z + sw * (k + 0.5), sw, h, 1, 0, cols[k]); g.quad(x, y - h / 2, z + sw * (k + 0.5), sw, h, -1, 0, cols[k]); }
  }
}
// Nordic cross flag (Dannebrog)
export function nordicFlag(g, x, y, z, w, h, bg, cross, dir = 'z') {
  flag(g, x, y, z, w, h, [bg], dir);
  const t = h * 0.22, o = 0.002;
  const nz = dir === 'z' ? 1 : 0, nx = dir === 'z' ? 0 : 1;
  for (const s of [1, -1]) {
    if (dir === 'z') { g.quad(x + w / 2, y - h / 2, z + o * s, w, t, 0, s, cross); g.quad(x + w * 0.37, y - h / 2, z + o * s, t, h, 0, s, cross); }
    else { g.quad(x + o * s, y - h / 2, z + w / 2, w, t, s, 0, cross); g.quad(x + o * s, y - h / 2, z + w * 0.37, t, h, s, 0, cross); }
  }
  void nz; void nx;
}

export function pole(g, x, y, z, h, color = 0xdddddd, r = 0.006) { g.cyl(x, y, z, r, r * 1.2, h, 4, color); }

// palm tree (≈90 tris)
export function palm(g, x, y, z, h = 0.5, s = 1) {
  g.cyl(x, y, z, 0.012 * s, 0.02 * s, h, 5, 0x8a6a42);
  const top = y + h;
  for (let k = 0; k < 5; k++) {
    const a = k / 5 * Math.PI * 2 + 0.3;
    seg(g, x, top, z, x + Math.cos(a) * 0.15 * s, top - 0.05 * s, z + Math.sin(a) * 0.15 * s, 0.03 * s, 0x3f9f3f);
  }
  g.sphere(x, top, z, 0.025 * s, 0x6b4a2b, null, 0, 5, 3);
}

// Draw with fn() in local coords around the origin, then rotate (Y) & move it (uses GB.at local transforms).
export function sub(g, fn, x, y, z, ry = 0) {
  if (g.at) g.at(x, z, ry, () => fn(), y);
  else { // legacy GB fallback
    const n0 = g.parts.length; fn();
    for (let i = n0; i < g.parts.length; i++) { const p = g.parts[i]; if (ry) p.rotateY(ry); p.translate(x, y, z); }
  }
}
export function surf(g, s, fn) { if (g.withSurf) g.withSurf(s, fn); else fn(g); }

// small car / pickup (length along x, centred on origin when used via sub). ~80 tris
export function car(g, x, y, z, len, color, opts = {}) {
  sub(g, () => {
    const w = opts.w || len * 0.46;
    g.box(0, 0.012, 0, len, len * 0.17, w, color);
    if (opts.pickup) {
      g.box(len * 0.12, 0.012 + len * 0.17, 0, len * 0.36, len * 0.16, w * 0.94, opts.roof || color);
      g.box(len * 0.12, 0.016 + len * 0.19, 0, len * 0.37, len * 0.08, w * 0.96, 0x23313f);
      g.box(-len * 0.28, 0.012 + len * 0.17, 0, len * 0.42, 0.006, w * 0.9, 0x333333);
    } else {
      g.box(-len * 0.04, 0.012 + len * 0.17, 0, len * 0.55, len * 0.14, w * 0.9, opts.roof || color);
      g.box(-len * 0.04, 0.016 + len * 0.18, 0, len * 0.56, len * 0.08, w * 0.92, 0x23313f);
    }
    for (const sx of [-0.32, 0.32]) for (const sz of [-0.5, 0.5]) g.box(sx * len, 0, sz * w, len * 0.17, len * 0.11, 0.012, 0x1a1a1a);
    if (opts.lights !== false) { g.box(len / 2 + 0.002, 0.03, w * 0.3, 0.004, 0.012, w * 0.22, 0xffffee, 0xfff2c0); g.box(len / 2 + 0.002, 0.03, -w * 0.3, 0.004, 0.012, w * 0.22, 0xffffee, 0xfff2c0); }
  }, x, y, z, opts.ry || 0);
}

// bicycle along x (≈110 tris)
export function bike(g, x, y, z, color = 0x2a6fdb, ry = 0) {
  sub(g, () => {
    for (const wx of [-0.045, 0.045]) { const geo = new THREE.TorusGeometry(0.032, 0.004, 2, 8); geo.translate(wx, 0.034, 0); g._add(geo, 0x1b1b1b); }
    const a = [-0.045, 0.034, 0], b = [0, 0.034, 0], c = [0.035, 0.075, 0], d = [-0.01, 0.075, 0], e = [0.045, 0.034, 0];
    seg(g, ...a, ...b, 0.005, color); seg(g, ...b, ...c, 0.005, color); seg(g, ...b, ...d, 0.005, color); seg(g, ...d, ...c, 0.005, color); seg(g, ...c, ...e, 0.005, color);
    g.box(0.035, 0.078, 0, 0.006, 0.004, 0.035, 0x222222);
    g.box(-0.012, 0.077, 0, 0.02, 0.005, 0.01, 0x222222);
  }, x, y, z, ry);
}

// umbrella (market / cafe)
export function umbrella(g, x, y, z, r, color, h = 0.16, segs = 6) {
  g.cyl(x, y, z, 0.004, 0.004, h, 3, 0xdddddd);
  g.cone(x, y + h - 0.01, z, r, r * 0.35, segs, color);
}

// awning with alternating stripes along x, sticking out toward +z from facade z0
export function stripedAwning(g, x0, x1, y, z0, depth, colA, colB, n = 6) {
  const w = (x1 - x0) / n;
  for (let k = 0; k < n; k++) g.box(x0 + w * (k + 0.5), y, z0 + depth / 2, w, 0.02, depth, k % 2 ? colB : colA);
}

// ------------------------------------------------------------------
// Inspect what the base zone model already drew into the GB so decorations adapt to ANY base
// geometry (the base models are being redesigned). Works on the raw triangle soup (g.P / g.N):
//  1. rasterise up-facing triangles into a 24x24 height map over the footprint (flat & any-slope maps)
//  2. biggest connected "mass" of cells taller than 0.07 = the building
//  3. refine facade planes from large vertical triangles (walls) so props sit exactly on the wall
// Returns {x0,x1,z0,z1,cx,cz,sx,sz, wallTop, top, roof, pitched, gz1, gh, crown:{...}}
// ------------------------------------------------------------------
const GR = 24, GC = 1 / GR;
const _hf = new Float32Array(GR * GR), _ha = new Float32Array(GR * GR), _lab = new Int32Array(GR * GR);
export function body(g, level = 1, w = 1, h = 1) {
  // GB stores flat arrays either as plain arrays or as growable typed buffers ({a, length})
  const P = (g.P && g.P.a) || g.P || [], Nn = (g.N && g.N.a) || g.N || [];
  _hf.fill(0); _ha.fill(0);
  const triCount = Math.floor(((g.P && g.P.length) || 0) / 9);
  for (let t = 0; t < triCount; t++) {
    const o = t * 9, ny = Nn[o + 1];
    if (ny < 0.3) continue;
    const ax = P[o], ay = P[o + 1], az = P[o + 2], bx = P[o + 3], by = P[o + 4], bz = P[o + 5], cx = P[o + 6], cy = P[o + 7], cz = P[o + 8];
    const area = Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) / 2;
    if (area < 0.0012) continue;
    const ymax = Math.max(ay, by, cy);
    const i0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) / w * GR + 0.2)), i1 = Math.min(GR - 1, Math.floor(Math.max(ax, bx, cx) / w * GR - 0.2));
    const j0 = Math.max(0, Math.floor(Math.min(az, bz, cz) / h * GR + 0.2)), j1 = Math.min(GR - 1, Math.floor(Math.max(az, bz, cz) / h * GR - 0.2));
    const flat = ny > 0.97;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * GR + i;
      if (ymax > _ha[k]) _ha[k] = ymax;
      if (flat && ymax > _hf[k]) _hf[k] = ymax;
    }
  }
  // connected masses
  _lab.fill(-1);
  let best = -1, bestVol = 0; const comps = [];
  const stack = [];
  for (let k0 = 0; k0 < GR * GR; k0++) {
    if (_lab[k0] >= 0 || _ha[k0] < 0.07) continue;
    const id = comps.length; let vol = 0; const cells = [];
    stack.push(k0); _lab[k0] = id;
    while (stack.length) {
      const k = stack.pop(); cells.push(k); vol += _ha[k];
      const i = k % GR, j = (k / GR) | 0;
      if (i > 0 && _lab[k - 1] < 0 && _ha[k - 1] >= 0.07) { _lab[k - 1] = id; stack.push(k - 1); }
      if (i < GR - 1 && _lab[k + 1] < 0 && _ha[k + 1] >= 0.07) { _lab[k + 1] = id; stack.push(k + 1); }
      if (j > 0 && _lab[k - GR] < 0 && _ha[k - GR] >= 0.07) { _lab[k - GR] = id; stack.push(k - GR); }
      if (j < GR - 1 && _lab[k + GR] < 0 && _ha[k + GR] >= 0.07) { _lab[k + GR] = id; stack.push(k + GR); }
    }
    comps.push(cells);
    if (vol > bestVol) { bestVol = vol; best = id; }
  }
  if (best < 0) {
    const hh = [0, 0.35, 0.8, 3][level] || 0.4;
    const B = { x0: 0.2, x1: 0.8, z0: 0.2, z1: 0.75, cx: 0.5, cz: 0.475, sx: 0.6, sz: 0.55, top: hh, roof: hh, wallTop: hh, pitched: false, gz1: 0.75, gh: hh };
    B.crown = { ...B }; return B;
  }
  const cells = comps[best];
  let i0 = GR, i1 = -1, j0 = GR, j1 = -1;
  const flats = [], alls = [];
  for (const k of cells) { const i = k % GR, j = (k / GR) | 0; if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; flats.push(_hf[k]); alls.push(_ha[k]); }
  flats.sort((a, b) => b - a); alls.sort((a, b) => b - a);
  const q = Math.min(cells.length - 1, Math.max(2, Math.floor(cells.length * 0.06)));
  let top = flats[q] || alls[q], roof = alls[Math.min(cells.length - 1, 1)];
  if (top < 0.05) top = alls[q];
  // approximate footprint (cell bbox)
  let x0 = i0 * GC * w, x1 = (i1 + 1) * GC * w, z0 = j0 * GC * h, z1 = (j1 + 1) * GC * h;
  // refine facade planes from big vertical wall triangles inside the mass
  let fx0 = 9, fx1 = -9, fz0 = 9, fz1 = -9, gz1 = -9, gh = 0;
  for (let t = 0; t < triCount; t++) {
    const o = t * 9, nx = Nn[o], ny = Nn[o + 1], nz = Nn[o + 2];
    if (Math.abs(ny) > 0.1) continue;
    const ax = P[o], ay = P[o + 1], az = P[o + 2], bx = P[o + 3], by = P[o + 4], bz = P[o + 5], cx = P[o + 6], cy = P[o + 7], cz = P[o + 8];
    const mx = (ax + bx + cx) / 3, mz = (az + bz + cz) / 3, my = (ay + by + cy) / 3;
    if (mx < x0 - 0.04 || mx > x1 + 0.04 || mz < z0 - 0.04 || mz > z1 + 0.04 || my > top + 0.01) continue;
    const ex = Math.hypot(bx - ax, by - ay, bz - az), ey = Math.hypot(cx - ax, cy - ay, cz - az);
    const area = ex * ey * 0.5;
    if (area < 0.008) continue;
    const ymin = Math.min(ay, by, cy);
    if (nz > 0.95) { if (mz > fz1) fz1 = mz; if (ymin < 0.03 && mz > gz1) { gz1 = mz; gh = Math.max(ay, by, cy); } }
    else if (nz < -0.95) { if (mz < fz0) fz0 = mz; }
    else if (nx > 0.95) { if (mx > fx1) fx1 = mx; }
    else if (nx < -0.95) { if (mx < fx0) fx0 = mx; }
  }
  if (fz1 > -9 && Math.abs(fz1 - z1) < 0.09) z1 = fz1;
  if (fz0 < 9 && Math.abs(fz0 - z0) < 0.09) z0 = fz0;
  if (fx1 > -9 && Math.abs(fx1 - x1) < 0.09) x1 = fx1;
  if (fx0 < 9 && Math.abs(fx0 - x0) < 0.09) x0 = fx0;
  if (gz1 < z1 - 0.01 || gz1 > 0.99) { gz1 = z1; gh = top; }
  // the wall top: flat height at the centre cell (top of the main walls / under a pitched roof)
  const ci = Math.min(GR - 1, Math.floor((x0 + x1) / 2 / w * GR)), cj = Math.min(GR - 1, Math.floor((z0 + z1) / 2 / h * GR));
  let wallTop = _hf[cj * GR + ci]; if (wallTop < 0.05 || wallTop > top + 0.001) wallTop = top;
  // crown = cells whose flat height is near the top
  let c0 = GR, c1 = -1, d0 = GR, d1 = -1;
  for (const k of cells) if (_hf[k] >= top - 0.03) { const i = k % GR, j = (k / GR) | 0; if (i < c0) c0 = i; if (i > c1) c1 = i; if (j < d0) d0 = j; if (j > d1) d1 = j; }
  const B = { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, sx: x1 - x0, sz: z1 - z0, wallTop, top, roof: Math.max(roof, top), pitched: roof - top > 0.05, gz1, gh };
  if (c1 >= 0) { const a = Math.max(x0, c0 * GC * w), b = Math.min(x1, (c1 + 1) * GC * w), e = Math.max(z0, d0 * GC * h), f = Math.min(z1, (d1 + 1) * GC * h); B.crown = { x0: a, x1: b, z0: e, z1: f, cx: (a + b) / 2, cz: (e + f) / 2, sx: b - a, sz: f - e }; }
  else B.crown = { x0, x1, z0, z1, cx: B.cx, cz: B.cz, sx: B.sx, sz: B.sz };
  return B;
}

// ------------------------------------------------------------------
// Canvas text signs for EXTRAS (textured planes). Textures cached per text.
// ------------------------------------------------------------------
const _texCache = new Map();
export function signTexture(text, { bg = '#b3261e', fg = '#ffd34d', font = '800 54px Inter, Arial, sans-serif', w = 512, h = 128, border = null, sub = null, subFont = '600 26px Inter, Arial, sans-serif', vertical = false } = {}) {
  const key = [text, bg, fg, font, w, h, border, sub, vertical].join('|');
  let t = _texCache.get(key); if (t) return t;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  if (Array.isArray(bg)) { const gr = x.createLinearGradient(0, 0, w, 0); bg.forEach((col, i) => gr.addColorStop(i / (bg.length - 1), col)); x.fillStyle = gr; } else x.fillStyle = bg;
  x.fillRect(0, 0, w, h);
  if (border) { x.strokeStyle = border; x.lineWidth = Math.max(6, h * 0.06); x.strokeRect(x.lineWidth / 2 + 3, x.lineWidth / 2 + 3, w - x.lineWidth - 6, h - x.lineWidth - 6); }
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (vertical) {
    const chars = [...text]; const step = h / (chars.length + 0.5);
    x.font = font; chars.forEach((ch, i) => x.fillText(ch, w / 2, step * (i + 0.75)));
  } else {
    x.font = font;
    let fs = parseInt(font.match(/(\d+)px/)[1], 10);
    while (x.measureText(text).width > w * 0.9 && fs > 10) { fs -= 2; x.font = font.replace(/\d+px/, fs + 'px'); }
    x.fillText(text, w / 2, sub ? h * 0.4 : h * 0.53);
    if (sub) { x.font = subFont; let sf = parseInt(subFont.match(/(\d+)px/)[1], 10); while (x.measureText(sub).width > w * 0.9 && sf > 9) { sf -= 2; x.font = subFont.replace(/\d+px/, sf + 'px'); } x.globalAlpha = 0.9; x.fillText(sub, w / 2, h * 0.78); x.globalAlpha = 1; }
  }
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  _texCache.set(key, t);
  return t;
}
const _signMat = new Map();
const _planeGeo = new THREE.PlaneGeometry(1, 1);
export function signMesh(text, opts, w, h) {
  const key = JSON.stringify([text, opts]);
  let m = _signMat.get(key);
  if (!m) { m = new THREE.MeshBasicMaterial({ map: signTexture(text, opts), toneMapped: false, color: 0xe6e6e6 }); _signMat.set(key, m); }
  const mesh = new THREE.Mesh(_planeGeo, m); mesh.scale.set(w, h, 1);
  mesh.castShadow = false;
  return mesh;
}
