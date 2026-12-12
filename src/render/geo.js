// GeoBuilder: accumulates primitive shapes into ONE non-indexed BufferGeometry with
// attributes: position, normal, color (vec3), emissive (vec4: rgb + packed flags)
// Coordinates are local to a building footprint: x in [0,w], z in [0,h], y=0 is ground (land level).
//
// emissive.a packs two things so the fast typed-array merge in cityMesh keeps working unchanged:
//   a = always + 2 * surf        always: 0 = glows at night only, 1 = always on (neon/signage)
//   surf: SURF.MATTE (0) | SURF.GLASS (1) | SURF.METAL (2) | SURF.GLOSS (3) | SURF.LED (4: animated always-on band)
// Legacy values (0 / 1) decode as matte, so old code and other modules keep working.
//
// Primitives box / quad / flat / prism / hip / gableRoof / rail / stamp write straight into growable arrays
// (no THREE geometry allocations), so cold-building hundreds of models stays fast. Curved primitives
// (cyl / cone / sphere / ...) go through THREE geometries + _add (same as before).
// A local transform (g.at(ox, oz, ry, fn)) lets models author a detail once and place it on any facade.
import * as THREE from 'three';

export const SURF = { MATTE: 0, GLASS: 1, METAL: 2, GLOSS: 3, LED: 4 };

const _c = new THREE.Color();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);

const _cc = new Map();
function hexRGB(color, out) {
  if (typeof color === 'number') {
    // sRGB hex -> linear (THREE.Color.setHex does the conversion with ColorManagement enabled); cached
    let c = _cc.get(color);
    if (!c) { _c.setHex(color); c = [_c.r, _c.g, _c.b]; if (_cc.size < 20000) _cc.set(color, c); }
    out[0] = c[0]; out[1] = c[1]; out[2] = c[2];
  } else { _c.set(color); out[0] = _c.r; out[1] = _c.g; out[2] = _c.b; }
  return out;
}

// growable typed buffers, pooled so building hundreds of models does not churn the GC
const _pool = [];
class FBuf {
  constructor(n = 8192) { this.a = new Float32Array(n); this.length = 0; }
  push(...v) { this._ensure(v.length); for (let i = 0; i < v.length; i++) this.a[this.length++] = v[i]; }
  _ensure(n) { if (this.length + n > this.a.length) { const b = new Float32Array(Math.max(this.a.length * 2, this.length + n)); b.set(this.a.subarray(0, this.length)); this.a = b; } }
  take() { return this.a.slice(0, this.length); }
}
const getBuf = () => { const b = _pool.pop() || new FBuf(); b.length = 0; return b; };
const putBuf = (b) => { if (_pool.length < 32 && b.a.length <= 1 << 20) _pool.push(b); };
const _rgb = [0, 0, 0], _erg = [0, 0, 0];
const UP = [0, 1, 0], DN = [0, -1, 0];
let _icoT = null;

export class GB {
  constructor() {
    this.parts = [];            // extra BufferGeometries pushed by external code (merged in build())
    this.P = getBuf(); this.N = getBuf(); this.C = getBuf(); this.E = getBuf();
    this.surf = 0;              // default surface for following primitives (see SURF)
    this._t = null;             // local transform {ox,oy,oz,c,s}
  }

  // ---------- low level ----------
  // run fn with a local transform: translate (ox,oy,oz) + rotate ry around Y (same convention as THREE rotateY)
  at(ox, oz, ry, fn, oy = 0) {
    const prev = this._t;
    let c = Math.cos(ry), s = Math.sin(ry), x = ox, y = oy, z = oz;
    if (prev) { // compose with parent
      const px = prev.ox + x * prev.c + z * prev.s, pz = prev.oz - x * prev.s + z * prev.c;
      const nc = prev.c * c - prev.s * s, ns = prev.s * c + prev.c * s;
      x = px; z = pz; y = prev.oy + y; c = nc; s = ns;
    }
    this._t = { ox: x, oy: y, oz: z, c, s };
    try { fn(this); } finally { this._t = prev; }
    return this;
  }
  // temporarily switch the default surface
  withSurf(surf, fn) { const p = this.surf; this.surf = surf; try { fn(this); } finally { this.surf = p; } return this; }

  _flags(always, surf) { return (always ? 1 : 0) + 2 * (surf == null ? this.surf : surf); }

  // push one triangle (positions already in local space; transform applied here). normal computed from winding.
  _tri(ax, ay, az, bx, by, bz, cx, cy, cz, rgb, erg, ea) {
    const t = this._t;
    if (t) {
      let x, z;
      x = ax; z = az; ax = t.ox + x * t.c + z * t.s; az = t.oz - x * t.s + z * t.c; ay += t.oy;
      x = bx; z = bz; bx = t.ox + x * t.c + z * t.s; bz = t.oz - x * t.s + z * t.c; by += t.oy;
      x = cx; z = cz; cx = t.ox + x * t.c + z * t.s; cz = t.oz - x * t.s + z * t.c; cy += t.oy;
    }
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const P = this.P, N = this.N, C = this.C, E = this.E;
    P._ensure(9); N._ensure(9); C._ensure(9); E._ensure(12);
    let o = P.length, pa = P.a, na = N.a, ca = C.a, e = E.a;
    pa[o] = ax; pa[o + 1] = ay; pa[o + 2] = az; pa[o + 3] = bx; pa[o + 4] = by; pa[o + 5] = bz; pa[o + 6] = cx; pa[o + 7] = cy; pa[o + 8] = cz;
    for (let k = 0; k < 9; k += 3) { na[o + k] = nx; na[o + k + 1] = ny; na[o + k + 2] = nz; ca[o + k] = rgb[0]; ca[o + k + 1] = rgb[1]; ca[o + k + 2] = rgb[2]; }
    P.length += 9; N.length += 9; C.length += 9;
    o = E.length;
    const er = erg ? erg[0] : 0, eg = erg ? erg[1] : 0, eb = erg ? erg[2] : 0;
    for (let k = 0; k < 12; k += 4) { e[o + k] = er; e[o + k + 1] = eg; e[o + k + 2] = eb; e[o + k + 3] = ea; }
    E.length += 12;
  }
  // planar polygon (convex, ordered). Oriented so its normal points away from (ox,oy,oz) if given,
  // or along (dx,dy,dz) if dir given.
  _poly(pts, rgb, erg, ea, ref, dir) {
    const a = pts[0], b = pts[1], c = pts[2];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    let flip = false;
    if (dir) flip = nx * dir[0] + ny * dir[1] + nz * dir[2] < 0;
    else if (ref) {
      let mx = 0, my = 0, mz = 0; for (const p of pts) { mx += p[0]; my += p[1]; mz += p[2]; }
      mx /= pts.length; my /= pts.length; mz /= pts.length;
      flip = nx * (mx - ref[0]) + ny * (my - ref[1]) + nz * (mz - ref[2]) < 0;
    }
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[0], q = flip ? pts[i + 1] : pts[i], r = flip ? pts[i] : pts[i + 1];
      this._tri(p[0], p[1], p[2], q[0], q[1], q[2], r[0], r[1], r[2], rgb, erg, ea);
    }
  }
  _cols(color, emissive) {
    const rgb = hexRGB(color, [0, 0, 0]);
    const erg = emissive != null ? hexRGB(emissive, [0, 0, 0]) : null;
    return [rgb, erg];
  }

  // Generic hexahedron from 8 corners: 0..3 bottom ring, 4..7 top ring (same order). color may be
  // a number or [side, top, bottom]. skipBottom omits the bottom face.
  hexa(cs, color, emissive = null, always = 0, skipBottom = false, surf) {
    const cSide = Array.isArray(color) ? color[0] : color;
    const cTop = Array.isArray(color) ? (color[1] ?? cSide) : color;
    const cBot = Array.isArray(color) ? (color[2] ?? cSide) : color;
    const ea = this._flags(always, surf);
    const erg = emissive != null ? hexRGB(emissive, _erg).slice() : null;
    let mx = 0, my = 0, mz = 0; for (const p of cs) { mx += p[0]; my += p[1]; mz += p[2]; }
    const ref = [mx / 8, my / 8, mz / 8];
    const side = hexRGB(cSide, [0, 0, 0]);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this._poly([cs[i], cs[j], cs[j + 4], cs[i + 4]], side, erg, ea, ref); }
    this._poly([cs[4], cs[5], cs[6], cs[7]], cTop === cSide ? side : hexRGB(cTop, [0, 0, 0]), erg, ea, ref);
    if (!skipBottom) this._poly([cs[0], cs[1], cs[2], cs[3]], cBot === cSide ? side : hexRGB(cBot, [0, 0, 0]), erg, ea, ref);
  }

  // _add: append an arbitrary THREE geometry (kept for compatibility with external modules)
  _add(geo, color, emissive, always = 0, surf) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (geo.index) geo.dispose();
    if (!g.attributes.normal) g.computeVertexNormals();
    const t = this._t;
    if (t) { _q.setFromAxisAngle(_v.set(0, 1, 0), Math.atan2(t.s, t.c)); _m.compose(_v.set(t.ox, t.oy, t.oz), _q, _one); g.applyMatrix4(_m); }
    const n = g.attributes.position.count;
    const p = g.attributes.position.array, nn = g.attributes.normal.array;
    const rgb = hexRGB(color, _rgb);
    const erg = emissive != null ? hexRGB(emissive, _erg) : null;
    const ea = this._flags(always, surf);
    const P = this.P, N = this.N, C = this.C, E = this.E;
    for (let i = 0; i < n; i++) {
      P.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); N.push(nn[i * 3], nn[i * 3 + 1], nn[i * 3 + 2]);
      C.push(rgb[0], rgb[1], rgb[2]);
      if (erg) E.push(erg[0], erg[1], erg[2], ea); else E.push(0, 0, 0, ea);
    }
    return g;
  }
  _place(geo, x, y, z, rx = 0, ry = 0, rz = 0) {
    _e.set(rx, ry, rz); _q.setFromEuler(_e);
    _m.compose(_v.set(x, y, z), _q, _one);
    geo.applyMatrix4(_m); return geo;
  }

  // ---------- primitives (original API, same signatures) ----------
  // box with bottom at y. color: number or [side, top, bottom]. Bottom face skipped when resting on the ground.
  box(cx, y, cz, sx, sy, sz, color, emissive = null, ry = 0, always = 0, surf) {
    const hx = sx / 2, hz = sz / 2, c = Math.cos(ry), s = Math.sin(ry);
    const cs = [];
    for (const yy of [y, y + sy]) for (const [lx, lz] of [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]) cs.push([cx + lx * c + lz * s, yy, cz - lx * s + lz * c]);
    this.hexa(cs, color, emissive, always, y <= 0.0005 && !(this._t && this._t.oy > 0.0005), surf);
    return this;
  }
  // tapered box: bottom size (sx,sz) top size (tx,tz)
  frustum(cx, y, cz, sx, sz, tx, tz, h, color, emissive = null, ry = 0, always = 0, surf) {
    const c = Math.cos(ry), s = Math.sin(ry), cs = [];
    for (const [yy, ax, az] of [[y, sx / 2, sz / 2], [y + h, tx / 2, tz / 2]]) for (const [lx, lz] of [[-ax, -az], [ax, -az], [ax, az], [-ax, az]]) cs.push([cx + lx * c + lz * s, yy, cz - lx * s + lz * c]);
    this.hexa(cs, color, emissive, always, y <= 0.0005, surf);
    return this;
  }
  // triangle with explicit per-vertex normals (smooth shading); transform applied
  _triN(a, b, c, na, nb, nc, rgb, erg, ea) {
    const t = this._t;
    const P = this.P, N = this.N, C = this.C, E = this.E;
    P._ensure(9); N._ensure(9); C._ensure(9); E._ensure(12);
    const o = P.length, pa = P.a, nn = N.a, ca = C.a;
    const vs = [a, b, c], ns = [na, nb, nc];
    for (let k = 0; k < 3; k++) {
      const v = vs[k], n = ns[k], j = o + k * 3;
      if (t) {
        pa[j] = t.ox + v[0] * t.c + v[2] * t.s; pa[j + 1] = t.oy + v[1]; pa[j + 2] = t.oz - v[0] * t.s + v[2] * t.c;
        nn[j] = n[0] * t.c + n[2] * t.s; nn[j + 1] = n[1]; nn[j + 2] = -n[0] * t.s + n[2] * t.c;
      } else { pa[j] = v[0]; pa[j + 1] = v[1]; pa[j + 2] = v[2]; nn[j] = n[0]; nn[j + 1] = n[1]; nn[j + 2] = n[2]; }
      ca[j] = rgb[0]; ca[j + 1] = rgb[1]; ca[j + 2] = rgb[2];
    }
    P.length += 9; N.length += 9; C.length += 9;
    const e = E.a; let q = E.length;
    for (let k = 0; k < 3; k++, q += 4) { e[q] = erg ? erg[0] : 0; e[q + 1] = erg ? erg[1] : 0; e[q + 2] = erg ? erg[2] : 0; e[q + 3] = ea; }
    E.length = q;
  }
  // cylinder / frustum (smooth sides, flat caps). Same vertex layout convention as THREE.CylinderGeometry.
  cyl(cx, y, cz, rt, rb, h, seg, color, emissive = null, always = 0, surf, bottom = null, top = true) {
    const rgb = hexRGB(color, [0, 0, 0]), erg = emissive != null ? hexRGB(emissive, [0, 0, 0]) : null, ea = this._flags(always, surf);
    const slope = (rb - rt) / (h || 1e-6), sl = Math.hypot(1, slope);
    const y1 = y + h;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      const s0 = Math.sin(a0), c0 = Math.cos(a0), s1 = Math.sin(a1), c1 = Math.cos(a1);
      const n0 = [s0 / sl, slope / sl, c0 / sl], n1 = [s1 / sl, slope / sl, c1 / sl];
      const b0 = [cx + s0 * rb, y, cz + c0 * rb], b1 = [cx + s1 * rb, y, cz + c1 * rb], t0 = [cx + s0 * rt, y1, cz + c0 * rt], t1 = [cx + s1 * rt, y1, cz + c1 * rt];
      if (rt > 1e-5) { this._triN(t0, b0, t1, n0, n0, n1, rgb, erg, ea); }
      this._triN(b0, b1, t1, n0, n1, n1, rgb, erg, ea);
      if (top && rt > 1e-5) this._triN([cx, y1, cz], t0, t1, UP, UP, UP, rgb, erg, ea);
      if ((bottom ?? (y > 0.0005 || (this._t && this._t.oy > 0.0005))) && rb > 1e-5) this._triN([cx, y, cz], b1, b0, DN, DN, DN, rgb, erg, ea);
    }
    return this;
  }
  cone(cx, y, cz, r, h, seg, color, ry = 0, emissive = null, always = 0, surf) {
    if (ry) return this.at(cx, cz, ry, g => g.cyl(0, y, 0, 0, r, h, seg, color, emissive, always, surf));
    return this.cyl(cx, y, cz, 0, r, h, seg, color, emissive, always, surf);
  }
  // UV sphere (smooth). phiMax = PI/2 for a dome.
  sphere(cx, cy, cz, r, color, emissive = null, always = 0, ws = 8, hs = 6, surf, thMax = Math.PI) {
    const rgb = hexRGB(color, [0, 0, 0]), erg = emissive != null ? hexRGB(emissive, [0, 0, 0]) : null, ea = this._flags(always, surf);
    const V = (i, j) => { const ph = i / ws * Math.PI * 2, th = j / hs * thMax; const n = [-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th)]; return [[cx + n[0] * r, cy + n[1] * r, cz + n[2] * r], n]; };
    for (let j = 0; j < hs; j++) for (let i = 0; i < ws; i++) {
      const [a, na] = V(i, j), [b, nb] = V(i, j + 1), [c, nc] = V(i + 1, j + 1), [d, nd] = V(i + 1, j);
      if (j > 0) this._triN(a, b, d, na, nb, nd, rgb, erg, ea);
      if (j < hs - 1 || thMax < Math.PI - 1e-3) this._triN(b, c, d, nb, nc, nd, rgb, erg, ea);
    }
    return this;
  }
  halfSphere(cx, y, cz, r, color, emissive = null, ws = 12, hs = 6, surf) {
    return this.sphere(cx, y, cz, r, color, emissive, 0, ws, hs, surf, Math.PI / 2);
  }
  // pitched roof (gable) along x axis; base at y, size sx x sz, ridge height h (no overhang; see gableRoof)
  gable(cx, y, cz, sx, sz, h, color, ry = 0) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const P = (lx, yy, lz) => [cx + lx * c + lz * s, yy, cz - lx * s + lz * c];
    const a = P(-sx / 2, y, -sz / 2), b = P(sx / 2, y, -sz / 2), d = P(sx / 2, y, sz / 2), e = P(-sx / 2, y, sz / 2);
    const r0 = P(-sx / 2, y + h, 0), r1 = P(sx / 2, y + h, 0);
    const rgb = hexRGB(color, [0, 0, 0]), ea = this._flags(0);
    const ref = [cx, y + h * 0.3, cz];
    this._poly([a, b, r1, r0], rgb, null, ea, ref);
    this._poly([e, d, r1, r0], rgb, null, ea, ref);
    this._poly([a, e, r0], rgb, null, ea, ref);
    this._poly([b, d, r1], rgb, null, ea, ref);
    return this;
  }
  // hip/pyramid roof
  pyramid(cx, y, cz, sx, sz, h, color, ry = 0) { return this.hip(cx, y, cz, sx, sz, h, color, 0, ry); }
  // flat quad facing direction (nx,nz) on a facade (for windows): center cx,cy,cz size w x h
  quad(cx, cy, cz, w, h, nx, nz, color, emissive = null, always = 0, surf) {
    const l = Math.hypot(nx, nz) || 1; const dx = nx / l, dz = nz / l;
    const tx = dz, tz = -dx; // tangent (right when looking at the face)
    const hw = w / 2, hh = h / 2;
    const pts = [[cx - tx * hw, cy - hh, cz - tz * hw], [cx + tx * hw, cy - hh, cz + tz * hw], [cx + tx * hw, cy + hh, cz + tz * hw], [cx - tx * hw, cy + hh, cz - tz * hw]];
    const rgb = hexRGB(color, [0, 0, 0]);
    const erg = emissive != null ? hexRGB(emissive, [0, 0, 0]) : null;
    this._poly(pts, rgb, erg, this._flags(always, surf), null, [dx, 0, dz]);
    return this;
  }
  // horizontal quad (top facing up)
  flat(cx, y, cz, sx, sz, color, emissive = null, always = 0, surf) {
    const pts = [[cx - sx / 2, y, cz - sz / 2], [cx + sx / 2, y, cz - sz / 2], [cx + sx / 2, y, cz + sz / 2], [cx - sx / 2, y, cz + sz / 2]];
    const rgb = hexRGB(color, [0, 0, 0]);
    const erg = emissive != null ? hexRGB(emissive, [0, 0, 0]) : null;
    this._poly(pts, rgb, erg, this._flags(always, surf), null, [0, 1, 0]);
    return this;
  }
  // window grid on all 4 sides of a box (center cx,cz, base y0, size sx,sz), floors from y0+startY
  windows(cx, y0, cz, sx, sz, floors, floorH, opts = {}) {
    const { cols = Math.max(1, Math.round(sx / 0.18)), colsZ = Math.max(1, Math.round(sz / 0.18)), glass = 0x2c4a66, lit = 0xffd38a, litProb = 0.55, seed = 1, startY = 0.05, winH = 0.6, winW = 0.62, band = false, sides = 15, frame = null } = opts;
    let s = seed * 9301 + 49297;
    const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    const off = 0.006;
    const L = (p) => (rnd() < p ? litVariant(lit, rnd()) : null);
    const prevSurf = this.surf; this.surf = SURF.GLASS;
    const fr = frame != null;
    for (let f = 0; f < floors; f++) {
      const cy = y0 + startY + f * floorH + floorH * 0.5;
      const wh = floorH * winH;
      if (band) {
        if (sides & 4) this.quad(cx, cy, cz + sz / 2 + off, sx * 0.94, wh, 0, 1, glass, L(litProb));
        if (sides & 1) this.quad(cx, cy, cz - sz / 2 - off, sx * 0.94, wh, 0, -1, glass, L(litProb));
        if (sides & 2) this.quad(cx + sx / 2 + off, cy, cz, sz * 0.94, wh, 1, 0, glass, L(litProb));
        if (sides & 8) this.quad(cx - sx / 2 - off, cy, cz, sz * 0.94, wh, -1, 0, glass, L(litProb));
        continue;
      }
      const cw = sx / cols, czw = sz / colsZ;
      for (let c = 0; c < cols; c++) {
        const x = cx - sx / 2 + cw * (c + 0.5);
        if (sides & 4) { if (fr) this.quad(x, cy, cz + sz / 2 + off * 0.5, cw * winW + 0.016, wh + 0.016, 0, 1, frame, null, 0, 0); this.quad(x, cy, cz + sz / 2 + off, cw * winW, wh, 0, 1, glass, L(litProb)); }
        if (sides & 1) { if (fr) this.quad(x, cy, cz - sz / 2 - off * 0.5, cw * winW + 0.016, wh + 0.016, 0, -1, frame, null, 0, 0); this.quad(x, cy, cz - sz / 2 - off, cw * winW, wh, 0, -1, glass, L(litProb)); }
      }
      for (let c = 0; c < colsZ; c++) {
        const z = cz - sz / 2 + czw * (c + 0.5);
        if (sides & 2) { if (fr) this.quad(cx + sx / 2 + off * 0.5, cy, z, czw * winW + 0.016, wh + 0.016, 1, 0, frame, null, 0, 0); this.quad(cx + sx / 2 + off, cy, z, czw * winW, wh, 1, 0, glass, L(litProb)); }
        if (sides & 8) { if (fr) this.quad(cx - sx / 2 - off * 0.5, cy, z, czw * winW + 0.016, wh + 0.016, -1, 0, frame, null, 0, 0); this.quad(cx - sx / 2 - off, cy, z, czw * winW, wh, -1, 0, glass, L(litProb)); }
      }
    }
    this.surf = prevSurf;
  }

  // ---------- new primitives ----------
  // hip roof: base rect (sx,sz) at y, height h, ridge along x of length ridge (0 => pyramid). Underside included.
  hip(cx, y, cz, sx, sz, h, color, ridge = -1, ry = 0, underside = null) {
    if (ridge < 0) ridge = Math.max(0, sx - sz);
    const c = Math.cos(ry), s = Math.sin(ry);
    const P = (lx, yy, lz) => [cx + lx * c + lz * s, yy, cz - lx * s + lz * c];
    const b0 = P(-sx / 2, y, -sz / 2), b1 = P(sx / 2, y, -sz / 2), b2 = P(sx / 2, y, sz / 2), b3 = P(-sx / 2, y, sz / 2);
    const r0 = P(-ridge / 2, y + h, 0), r1 = P(ridge / 2, y + h, 0);
    const rgb = hexRGB(color, [0, 0, 0]), ea = this._flags(0);
    const ref = [cx, y, cz];
    if (ridge > 0.001) { this._poly([b0, b1, r1, r0], rgb, null, ea, ref); this._poly([b3, b2, r1, r0], rgb, null, ea, ref); }
    else { this._poly([b0, b1, r0], rgb, null, ea, ref); this._poly([b3, b2, r0], rgb, null, ea, ref); }
    this._poly([b1, b2, r1], rgb, null, ea, ref);
    this._poly([b0, b3, r0], rgb, null, ea, ref);
    if (underside != null) this._poly([b0, b1, b2, b3], hexRGB(underside, [0, 0, 0]), null, ea, null, [0, -1, 0]);
    return this;
  }
  // gable roof with overhang & thickness: ridge along x. wall = colour of the gable triangles (null = none)
  gableRoof(cx, y, cz, sx, sz, h, color, ry = 0, wall = null, over = 0.04, thick = 0.018, wallSx = null) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const P = (lx, yy, lz) => [cx + lx * c + lz * s, yy, cz - lx * s + lz * c];
    const hx = sx / 2 + over, hz = sz / 2 + over, dropY = h * (over / (sz / 2));
    const rgb = hexRGB(color, [0, 0, 0]), ea = this._flags(0);
    const ref = [cx, y - 1, cz];
    for (const sgn of [-1, 1]) {
      // top slope
      const a = P(-hx, y - dropY, sgn * hz), b = P(hx, y - dropY, sgn * hz), r1 = P(hx, y + h, 0), r0 = P(-hx, y + h, 0);
      this._poly([a, b, r1, r0], rgb, null, ea, ref);
      // eave edge (thickness)
      const a2 = P(-hx, y - dropY - thick, sgn * hz), b2 = P(hx, y - dropY - thick, sgn * hz);
      this._poly([a2, b2, b, a], rgb, null, ea, null, [sgn * s, 0, sgn * c]);
      // gable-end edges (verge) for thickness
      for (const ex of [-hx, hx]) {
        const p0 = P(ex, y - dropY, sgn * hz), p1 = P(ex, y + h, 0), p2 = P(ex, y + h - thick, 0), p3 = P(ex, y - dropY - thick, sgn * hz);
        const dir = [Math.sign(ex) * c, 0, -Math.sign(ex) * s];
        this._poly([p0, p1, p2, p3], rgb, null, ea, null, dir);
      }
      // underside (soffit)
      const u0 = P(-hx, y - dropY - thick, sgn * hz), u1 = P(hx, y - dropY - thick, sgn * hz), u2 = P(hx, y + h - thick, 0), u3 = P(-hx, y + h - thick, 0);
      this._poly([u0, u1, u2, u3], hexRGB(0x5a4a3a, [0, 0, 0]), null, ea, null, [0, -1, 0]);
    }
    if (wall != null) {
      const wr = hexRGB(wall, [0, 0, 0]); const ws = (wallSx ?? sx) / 2;
      for (const ex of [-ws, ws]) {
        const t0 = P(ex, y, -sz / 2), t1 = P(ex, y, sz / 2), t2 = P(ex, y + h, 0);
        this._poly([t0, t1, t2], wr, null, ea, null, [Math.sign(ex) * c, 0, -Math.sign(ex) * s]);
      }
    }
    return this;
  }
  // extruded convex/concave-safe (fan from centroid) polygon footprint pts [[x,z],...] from y to y+h
  prism(pts, y, h, color, emissive = null, always = 0, surf, top = true) {
    const ea = this._flags(always, surf);
    const cSide = Array.isArray(color) ? color[0] : color, cTop = Array.isArray(color) ? (color[1] ?? cSide) : color;
    const side = hexRGB(cSide, [0, 0, 0]), tp = hexRGB(cTop, [0, 0, 0]);
    const erg = emissive != null ? hexRGB(emissive, [0, 0, 0]) : null;
    let mx = 0, mz = 0; for (const p of pts) { mx += p[0]; mz += p[1]; } mx /= pts.length; mz /= pts.length;
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const ex = b[0] - a[0], ez = b[1] - a[1];
      // outward normal for CCW-agnostic: compare with centroid
      let nx = ez, nz = -ex; const mxm = (a[0] + b[0]) / 2 - mx, mzm = (a[1] + b[1]) / 2 - mz;
      if (nx * mxm + nz * mzm < 0) { nx = -nx; nz = -nz; }
      this._poly([[a[0], y, a[1]], [b[0], y, b[1]], [b[0], y + h, b[1]], [a[0], y + h, a[1]]], side, erg, ea, null, [nx, 0, nz]);
    }
    if (top) for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      this._poly([[mx, y + h, mz], [a[0], y + h, a[1]], [b[0], y + h, b[1]]], tp, erg, ea, null, [0, 1, 0]);
    }
    return this;
  }
  // regular n-gon prism (flat shaded) — cheaper & crisper than cyl for buildings
  ngon(cx, y, cz, r, h, n, color, emissive = null, always = 0, surf, rot = 0, top = true) {
    const pts = []; for (let i = 0; i < n; i++) { const a = rot + i / n * Math.PI * 2; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
    return this.prism(pts, y, h, color, emissive, always, surf, top);
  }
  // thin rail / beam between two points (x0,z0)-(x1,z1) at height y, with cross-section t x hgt
  beam(x0, z0, x1, z1, y, t, hgt, color, emissive = null, always = 0, surf) {
    const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz);
    return this.box((x0 + x1) / 2, y, (z0 + z1) / 2, L, hgt, t, color, emissive, -Math.atan2(dz, dx), always, surf);
  }
  // railing along a segment: top bar + optional glass panel (glass=true) or balusters
  rail(x0, z0, x1, z1, y, h, color, glass = false) {
    const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1, nx = dz / L, nz = -dx / L;
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    // top bar: two faces (both sides) + top
    for (const sg of [1, -1]) this.quad(mx + nx * 0.004 * sg, y + h - 0.004, mz + nz * 0.004 * sg, L, 0.008, nx * sg, nz * sg, color);
    if (glass) { for (const sg of [1, -1]) this.quad(mx, y + (h - 0.008) / 2, mz, L, h - 0.008, nx * sg, nz * sg, 0x9fc4d6, null, 0, SURF.GLASS); }
    else {
      const n = Math.max(1, Math.round(L / 0.05));
      // balusters as double-sided slats facing the rail normal (4 tris instead of a 12-tri box)
      for (let i = 0; i <= n; i += 1) { const t = i / n, bx = x0 + dx * t, bz = z0 + dz * t; for (const sg of [1, -1]) this.quad(bx + nx * 0.002 * sg, y + h / 2, bz + nz * 0.002 * sg, 0.007, h, nx * sg, nz * sg, color); }
    }
    return this;
  }
  // striped awning on a facade facing +z (use g.at to orient): spans x in [x0,x1], attached at height y on wall z=wz
  awning(x0, x1, y, wz, depth, drop, c1, c2, stripes = 6, valance = 0.02) {
    const w = (x1 - x0) / stripes;
    const r1 = hexRGB(c1, [0, 0, 0]), r2 = hexRGB(c2, [0, 0, 0]), ea = this._flags(0, 0);
    for (let i = 0; i < stripes; i++) {
      const a = x0 + i * w, b = a + w, rgb = i % 2 ? r2 : r1;
      this._poly([[a, y, wz], [b, y, wz], [b, y - drop, wz + depth], [a, y - drop, wz + depth]], rgb, null, ea, null, [0, 1, 1]);
      this._poly([[a, y - drop, wz + depth], [b, y - drop, wz + depth], [b, y - drop - valance, wz + depth], [a, y - drop - valance, wz + depth]], rgb, null, ea, null, [0, 0, 1]);
      this._poly([[a, y, wz], [b, y, wz], [b, y - drop, wz + depth], [a, y - drop, wz + depth]], hexRGB(0x6a5a4a, [0, 0, 0]), null, ea, null, [0, -1, -1]);
    }
    return this;
  }

  // public planar polygon: pts [[x,y,z],...]; dir = facing hint [x,y,z] (or null = keep winding)
  poly(pts, color, dir = null, emissive = null, always = 0, surf) {
    this._poly(pts, hexRGB(color, [0, 0, 0]), emissive != null ? hexRGB(emissive, [0, 0, 0]) : null, this._flags(always, surf), null, dir);
    return this;
  }
  // low-poly faceted blob (icosahedron) — foliage, bushes, rocks
  ico(cx, cy, cz, r, color, sy = 1, emissive = null, always = 0, surf) {
    if (!_icoT) { const g = new THREE.IcosahedronGeometry(1, 0); _icoT = (g.index ? g.toNonIndexed() : g).attributes.position.array.slice(); g.dispose(); }
    const rgb = hexRGB(color, [0, 0, 0]), erg = emissive != null ? hexRGB(emissive, [0, 0, 0]) : null, ea = this._flags(always, surf);
    const T = _icoT, ry = r * sy;
    for (let i = 0; i < T.length; i += 9) {
      this._tri(cx + T[i] * r, cy + T[i + 1] * ry, cz + T[i + 2] * r, cx + T[i + 3] * r, cy + T[i + 4] * ry, cz + T[i + 5] * r, cx + T[i + 6] * r, cy + T[i + 7] * ry, cz + T[i + 8] * r, rgb, erg, ea);
    }
    return this;
  }
  // octahedron (8 tris): cheap blob for flowers, fruit, tiny foliage
  oct(cx, cy, cz, r, color, sy = 1, emissive = null, always = 0, surf) {
    const rgb = hexRGB(color, [0, 0, 0]), erg = emissive != null ? hexRGB(emissive, [0, 0, 0]) : null, ea = this._flags(always, surf);
    const ry = r * sy, T = cy + ry, B = cy - ry;
    const E = [[cx + r, cz], [cx, cz - r], [cx - r, cz], [cx, cz + r]];
    for (let i = 0; i < 4; i++) {
      const a = E[i], b = E[(i + 1) % 4];
      this._tri(a[0], cy, a[1], b[0], cy, b[1], cx, T, cz, rgb, erg, ea);
      this._tri(b[0], cy, b[1], a[0], cy, a[1], cx, B, cz, rgb, erg, ea);
    }
    return this;
  }
  // vertical half-disc (arch top) facing +z in local space at (cx, cy, cz), radius r
  arch(cx, cy, cz, r, color, emissive = null, always = 0, surf, seg = 6) {
    const pts = [];
    for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, cz]); }
    pts.push([cx, cy, cz]);
    const rgb = hexRGB(color, [0, 0, 0]), erg = emissive != null ? hexRGB(emissive, [0, 0, 0]) : null, ea = this._flags(always, surf);
    for (let i = 0; i < seg; i++) this._poly([[cx, cy, cz], pts[i], pts[i + 1]], rgb, erg, ea, null, [0, 0, 1]);
    return this;
  }

  // ---------- templates (prebuilt props stamped many times, very fast) ----------
  // Build a reusable template from a function fn(gb) in local coords around origin.
  static template(fn) {
    const g = new GB(); fn(g);
    const t = { P: g.P.take(), N: g.N.take(), C: g.C.take(), E: g.E.take() };
    g._release();
    return t;
  }
  // stamp template at (x,y,z) rotated ry, uniform scale s. tint (hex) multiplies the colour if given.
  stamp(tpl, x, y, z, ry = 0, s = 1, tint = null) {
    let c = Math.cos(ry), sn = Math.sin(ry), ox = x, oy = y, oz = z;
    const t = this._t;
    if (t) { ox = t.ox + x * t.c + z * t.s; oz = t.oz - x * t.s + z * t.c; oy = t.oy + y; const nc = t.c * c - t.s * sn, ns = t.s * c + t.c * sn; c = nc; sn = ns; }
    const { P, N, C, E } = tpl, n = P.length / 3;
    const tr = tint != null ? hexRGB(tint, [0, 0, 0]) : null;
    const OP = this.P, ON = this.N, OC = this.C, OE = this.E;
    OP._ensure(n * 3); ON._ensure(n * 3); OC._ensure(n * 3); OE._ensure(n * 4);
    const op = OP.a, on = ON.a, oc = OC.a, oe = OE.a;
    let o3 = OP.length, o4 = OE.length;
    for (let i = 0; i < n; i++, o3 += 3, o4 += 4) {
      const i3 = i * 3, px = P[i3] * s, py = P[i3 + 1] * s, pz = P[i3 + 2] * s;
      op[o3] = ox + px * c + pz * sn; op[o3 + 1] = oy + py; op[o3 + 2] = oz - px * sn + pz * c;
      const nx = N[i3], nz = N[i3 + 2];
      on[o3] = nx * c + nz * sn; on[o3 + 1] = N[i3 + 1]; on[o3 + 2] = -nx * sn + nz * c;
      if (tr) { oc[o3] = C[i3] * tr[0]; oc[o3 + 1] = C[i3 + 1] * tr[1]; oc[o3 + 2] = C[i3 + 2] * tr[2]; } else { oc[o3] = C[i3]; oc[o3 + 1] = C[i3 + 1]; oc[o3 + 2] = C[i3 + 2]; }
      oe[o4] = E[i * 4]; oe[o4 + 1] = E[i * 4 + 1]; oe[o4 + 2] = E[i * 4 + 2]; oe[o4 + 3] = E[i * 4 + 3];
    }
    OP.length = ON.length = OC.length = o3; OE.length = o4;
    return this;
  }

  get triCount() { return this.P.length / 9; }

  build() {
    // append externally pushed parts
    for (const part of this.parts) {
      const g = part.index ? part.toNonIndexed() : part;
      if (!g.attributes.normal) g.computeVertexNormals();
      const n = g.attributes.position.count, p = g.attributes.position.array, nn = g.attributes.normal.array;
      const col = g.attributes.color ? g.attributes.color.array : null, em = g.attributes.emissive ? g.attributes.emissive.array : null;
      for (let i = 0; i < n; i++) {
        this.P.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); this.N.push(nn[i * 3], nn[i * 3 + 1], nn[i * 3 + 2]);
        if (col) this.C.push(col[i * 3], col[i * 3 + 1], col[i * 3 + 2]); else this.C.push(1, 1, 1);
        if (em) this.E.push(em[i * 4], em[i * 4 + 1], em[i * 4 + 2], em[i * 4 + 3]); else this.E.push(0, 0, 0, 0);
      }
      part.dispose(); if (g !== part) g.dispose();
    }
    this.parts = [];
    const geo = new THREE.BufferGeometry();
    if (this.P.length) {
      geo.setAttribute('position', new THREE.BufferAttribute(this.P.take(), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(this.N.take(), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(this.C.take(), 3));
      geo.setAttribute('emissive', new THREE.BufferAttribute(this.E.take(), 4));
    }
    this._release();
    return geo;
  }
  // return scratch buffers to the pool (the builder can keep being used: fresh buffers are taken)
  _release() {
    putBuf(this.P); putBuf(this.N); putBuf(this.C); putBuf(this.E);
    this.P = getBuf(); this.N = getBuf(); this.C = getBuf(); this.E = getBuf();
  }
}

// lit-window colour jitter: varies brightness + warm/cool so night facades look lived-in, and gives every
// window a distinct emissive value (the shader hashes it to stagger lights switching on at dusk).
const _lc = new THREE.Color(), _lc2 = new THREE.Color();
const COOL = new THREE.Color(0xcfe6ff), WARM = new THREE.Color(0xffc77a);
export function litVariant(lit, r) {
  _lc.setHex(lit);
  const k = (r * 7.31) % 1;
  if (k < 0.18) _lc.lerp(COOL, 0.55); else if (k > 0.8) _lc.lerp(WARM, 0.5);
  _lc.multiplyScalar(0.62 + ((r * 13.7) % 1) * 0.45);
  return _lc2.copy(_lc).getHex();
}

// Shared material for all city geometry: vertex colors + emissive attribute modulated by night,
// per-vertex surface type (glass / metal / gloss / LED) decoded from emissive.a.
// Works with or without scene.environment: without an env map, glass & metal get a cheap analytic
// sky reflection (fog colour at the horizon → zenith blue), so towers still read as glass.
//
// opts.packed: the material reads the compact chunk layout written by render/perf/pack.js (cityMesh chunks):
//   position Uint16x4 normalized (chunk-quantized, the mesh transform restores world units)
//   normal Int8x4 normalized · color Uint8x4 normalized sRGB (decoded per vertex: exact for sRGB hex palettes)
//   emissive Uint8x4 normalized: rgb = linear emissive, a = (always + 2 * surf) / 255
// Float32 geometries (GB.build output, modules) keep using the default (unpacked) material.
export function makeCityMaterial(uniforms, opts = {}) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02 });
  if (opts.packed) mat.defines = { CITY_PACKED: '' };
  // opts.lod (block LOD walls): night-window glow is broken into storey-sized lit / dark patches in world space,
  // faded to the plain average once a patch gets smaller than ~1 px (no shimmer); mean brightness is preserved
  if (opts.lod) mat.defines = { ...(mat.defines || {}), CITY_LOD: '' };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = uniforms.uNight; sh.uniforms.uTime = uniforms.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 emissive;
varying vec4 vEm; varying float vSurf; varying float vAlw; varying float vWY; varying float vTh;
#ifdef CITY_LOD
varying vec3 vWP; varying vec3 vWN;
#endif`)
      .replace('#include <color_vertex>', `#include <color_vertex>
#ifdef CITY_PACKED
vColor.xyz = mix(vColor.xyz * 0.0773993808, pow(vColor.xyz * 0.9478672986 + 0.0521327014, vec3(2.4)), step(0.04045, vColor.xyz));
#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vEm = emissive;
#ifdef CITY_PACKED
vEm.a = floor(emissive.a * 255.0 + 0.5);
#endif
// per-window turn-on threshold, hashed per VERTEX (identical on all corners of a window) so the
// fragment stage never re-hashes interpolated colours (that produced speckle on some GPUs)
vTh = fract(sin(dot(floor(emissive.rgb * 255.0 + 0.5), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
vSurf = floor(vEm.a * 0.5 + 0.001);
vAlw = clamp(vEm.a - vSurf * 2.0, 0.0, 1.0);
vWY = (modelMatrix * vec4(transformed, 1.0)).y;
#ifdef CITY_LOD
vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = objectNormal;
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec4 vEm; varying float vSurf; varying float vAlw; varying float vWY; varying float vTh;
#ifdef CITY_LOD
varying vec3 vWP; varying vec3 vWN;
#endif
uniform float uNight;
uniform float uTime;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
#ifdef CITY_LOD
  // block walls average lit window colours into their albedo; at night that energy belongs to the emission
  if (abs(vWN.y) < 0.5 && dot(vEm.rgb, vec3(1.0)) > 0.002 && vAlw < 0.5) diffuseColor.rgb *= 1.0 - 0.6 * uNight;
#endif`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
if (vSurf > 0.5) {
  if (vSurf < 1.5) { roughnessFactor = 0.1; metalnessFactor = 0.35; }        // glass
  else if (vSurf < 2.5) { roughnessFactor = 0.3; metalnessFactor = 0.8; }    // metal
  else if (vSurf < 3.5) { roughnessFactor = 0.28; metalnessFactor = 0.0; }   // glossy paint / tiles / water
  else { roughnessFactor = 0.4; metalnessFactor = 0.0; }                     // LED
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  float th = vTh;
  float onF = max(vAlw, smoothstep(th * 0.55, th * 0.55 + 0.18, uNight));
  float led = 1.0;
  if (vSurf > 3.5) led = 0.55 + 0.45 * sin(uTime * 2.2 - vWY * 5.0);
#ifdef CITY_LOD
  if (abs(vWN.y) < 0.5 && vAlw < 0.5) {
    bool ax = abs(vWN.x) > 0.5;
    // window-sized cells (the GB windows() grid: ~0.18 columns x 0.2 storeys), a framed pane per cell and half of
    // them lit; the pattern mean is exactly 1 so it fades into the averaged band glow once cells get sub-pixel
    vec2 cell = vec2((ax ? vWP.z : vWP.x) / 0.18, vWP.y / 0.2);
    vec2 ci = floor(cell) + floor((ax ? vWP.x : vWP.z) * 4.0) * vec2(7.13, 3.71);
    float lit = step(fract(sin(dot(ci, vec2(12.9898, 78.233))) * 43758.5453), 0.5);
    vec2 cf = abs(fract(cell) - 0.5);
    float pane = step(cf.x, 0.31) * step(cf.y, 0.3);
    float aa = clamp(1.6 - 1.6 * max(fwidth(cell.x), fwidth(cell.y)), 0.0, 1.0);
    led = mix(1.0, lit * pane * 5.376, aa);
  }
#endif
  totalEmissiveRadiance += vEm.rgb * onF * (0.85 + vAlw * 0.45) * led;
#ifndef USE_ENVMAP
  if (vSurf > 0.5 && vSurf < 3.5) {
    vec3 vdir = normalize(vViewPosition);
    vec3 rr = inverseTransformDirection(reflect(-vdir, normal), viewMatrix);
    vec3 hor = vec3(0.78, 0.86, 0.95);
  #ifdef USE_FOG
    hor = fogColor;
  #endif
    vec3 zen = mix(vec3(0.20, 0.42, 0.78), vec3(0.015, 0.025, 0.07), uNight);
    vec3 sky = mix(hor, zen, smoothstep(0.02, 0.65, rr.y));
    sky = mix(sky, hor * 0.3 + vec3(0.03), smoothstep(0.0, -0.25, rr.y));
    float fres = pow(1.0 - clamp(dot(normal, vdir), 0.0, 1.0), 3.0);
    float k = vSurf < 1.5 ? 0.5 : (vSurf < 2.5 ? 0.3 : 0.18);
    totalEmissiveRadiance += sky * k * (0.25 + 0.75 * fres) * (1.0 - 0.75 * uNight);
  }
#endif
}`);
  };
  return mat;
}
