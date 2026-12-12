// Terrain (2x subdivided heightfield, fully procedural splat shading), stylised ocean, instanced vegetation.
//
// Terrain shading is driven by a per-tile mask texture (sand / forest / developed / mountain) + baked tileable noise,
// so it reacts to zoning/roads/buildings without rebuilding geometry (refresh on tilesChanged / roadsChanged).
import * as THREE from 'three';
import { N, T, LAND_H, idx, inBounds } from '../core/constants.js';
import { makeNoise2D, hash2, mulberry32 } from '../core/noise.js';
import { SKY_UNIFORMS_GLSL, SKY_FN_GLSL } from './renderer.js';

const S2 = 2;              // vertices per tile edge
const V = N * S2 + 1;      // vertex grid size
const DEEP = -3.6;         // ocean floor depth at the map border
const TREE_CH = 32;        // tree culling chunk (tiles)

const PALETTES = {
  tropical: {
    grass: [0x4c8a30, 0x6f9e40], dry: 0xa6ab5a, forest: [0x2a5a22, 0x3c6e2a], sand: [0xf4e2b0, 0xe8d29a], rock: [0x8a7f6c, 0x6a6a58],
    floor: [0xe9dcae, 0x1d5c7a], shallow: 0x37e3d2, deep: 0x0a4a8c, paved: 0xc9c2b4, lawn: 0x6dbb4a, snow: 0, snowH: 9,
    leaf: [0x3a8a30, 0x4e9c38], pine: 0x2a5e34, palmLeaf: 0x52a036, blossom: 0xf08cb4,
  },
  mediterranean: {
    grass: [0x7d9a46, 0x98aa58], dry: 0xb8a86c, forest: [0x4a6e30, 0x5d7f3c], sand: [0xf0e2bc, 0xe2d0a2], rock: [0xa89c86, 0xc2b8a2],
    floor: [0xe3d9b5, 0x1a4f78], shallow: 0x3ccbe6, deep: 0x0a3a7a, paved: 0xd8d0c0, lawn: 0x84b052, snow: 0.6, snowH: 3.6,
    leaf: [0x557d32, 0x6a8f3a], pine: 0x2f5a2c, palmLeaf: 0x6a9a3a, blossom: 0xb48ce0,
  },
  rainforest: {
    grass: [0x3a8a2e, 0x529e36], dry: 0x84a044, forest: [0x184e1c, 0x255f24], sand: [0xeedaa2, 0xdcc48a], rock: [0x6e705a, 0x585e46],
    floor: [0xd9cfa0, 0x174f63], shallow: 0x30cdb8, deep: 0x0b4a6e, paved: 0xc0bcae, lawn: 0x5cb444, snow: 0, snowH: 9,
    leaf: [0x2f8a2c, 0x46a034], pine: 0x24603a, palmLeaf: 0x4caa36, blossom: 0xffa040,
  },
};

// ---------------------------------------------------------------- CPU texture generators
function periodicNoise(size, period, seed) {
  // value noise with integer period (tileable)
  const g = new Float32Array(period * period); const r = mulberry32(seed);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const fx = x / size * period, fy = y / size * period;
    const ix = Math.floor(fx), iy = Math.floor(fy); let tx = fx - ix, ty = fy - iy;
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const x0 = ix % period, x1 = (ix + 1) % period, y0 = iy % period, y1 = (iy + 1) % period;
    const a = g[y0 * period + x0], b = g[y0 * period + x1], c = g[y1 * period + x0], d = g[y1 * period + x1];
    out[y * size + x] = (a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * ty;
  }
  return out;
}
function fbmTex(size, base, oct, seed) {
  const out = new Float32Array(size * size); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const n = periodicNoise(size, base << o, seed + o * 17);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    tot += amp; amp *= 0.5;
  }
  let mn = 1e9, mx = -1e9; for (let i = 0; i < out.length; i++) { out[i] /= tot; mn = Math.min(mn, out[i]); mx = Math.max(mx, out[i]); }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - mn) / (mx - mn); // normalise contrast 0..1
  return out;
}
function makeNoiseTexture() {
  const S = 256;
  const ch = [fbmTex(S, 4, 4, 11), fbmTex(S, 16, 3, 23), fbmTex(S, 64, 2, 37), fbmTex(S, 128, 1, 51)];
  const d = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) for (let c = 0; c < 4; c++) d[i * 4 + c] = Math.round(ch[c][i] * 255);
  const tex = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  return tex;
}
function makeWaterNormalTexture() {
  const S = 256;
  const h1 = fbmTex(S, 8, 4, 101), h2 = fbmTex(S, 32, 2, 131);
  const H = new Float32Array(S * S); for (let i = 0; i < H.length; i++) H[i] = h1[i] * 0.8 + h2[i] * 0.2;
  const foam = fbmTex(S, 16, 3, 171);
  const d = new Uint8Array(S * S * 4); const k = 2.6;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const xl = H[y * S + ((x - 1 + S) % S)], xr = H[y * S + ((x + 1) % S)], yu = H[((y - 1 + S) % S) * S + x], yd = H[((y + 1) % S) * S + x];
    let nx = (xl - xr) * k * S / 64, ny = (yu - yd) * k * S / 64, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l;
    const i = (y * S + x) * 4;
    d[i] = Math.round((nx * 0.5 + 0.5) * 255); d[i + 1] = Math.round((ny * 0.5 + 0.5) * 255); d[i + 2] = Math.round(foam[y * S + x] * 255); d[i + 3] = 255;
  }
  const tex = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------- tiny geometry kit for vegetation (non-indexed, vertex colours)
class VG {
  constructor() { this.p = []; this.n = []; this.c = []; }
  tri(a, b, c, na, nb, nc, ca, cb, cc) {
    this.p.push(...a, ...b, ...c); this.n.push(...na, ...nb, ...nc); this.c.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  }
  // tapered tube along a list of centre points
  tube(pts, radii, sides, colA, colB, ringCol) {
    const rings = pts.map((p, i) => {
      const nx = pts[Math.min(i + 1, pts.length - 1)], pv = pts[Math.max(i - 1, 0)];
      const dir = new THREE.Vector3().subVectors(nx, pv).normalize();
      const side = new THREE.Vector3(1, 0, 0); if (Math.abs(dir.x) > 0.9) side.set(0, 0, 1);
      const u = new THREE.Vector3().crossVectors(dir, side).normalize(), w = new THREE.Vector3().crossVectors(dir, u).normalize();
      const r = [];
      for (let s = 0; s < sides; s++) {
        const a = s / sides * Math.PI * 2;
        const n = new THREE.Vector3().addScaledVector(u, Math.cos(a)).addScaledVector(w, Math.sin(a));
        r.push({ p: p.clone().addScaledVector(n, radii[i]), n });
      }
      return r;
    });
    for (let i = 0; i < rings.length - 1; i++) {
      const ca = new THREE.Color().lerpColors(colA, colB, i / (rings.length - 1));
      const cb = new THREE.Color().lerpColors(colA, colB, (i + 1) / (rings.length - 1));
      if (ringCol && i % 2) ca.multiplyScalar(0.82);
      for (let s = 0; s < sides; s++) {
        const a0 = rings[i][s], a1 = rings[i][(s + 1) % sides], b0 = rings[i + 1][s], b1 = rings[i + 1][(s + 1) % sides];
        this.tri(a0.p.toArray(), b0.p.toArray(), a1.p.toArray(), a0.n.toArray(), b0.n.toArray(), a1.n.toArray(), ca, cb, ca);
        this.tri(a1.p.toArray(), b0.p.toArray(), b1.p.toArray(), a1.n.toArray(), b0.n.toArray(), b1.n.toArray(), ca, cb, cb);
      }
    }
  }
  // low-poly blob with spherical normals (reads soft & fluffy), dark underside, light top
  blob(cx, cy, cz, rx, ry, rz, col, seed, detail = 0, spots = null) {
    let g = new THREE.IcosahedronGeometry(1, detail); if (g.index) g = g.toNonIndexed();
    const P = g.attributes.position.array; const rnd = mulberry32(seed);
    const jit = new Map();
    const dark = col.clone().multiplyScalar(0.55), light = col.clone().multiplyScalar(1.18);
    for (let i = 0; i < P.length; i += 9) {
      const spot = spots && rnd() < spots.p ? spots.col[Math.floor(rnd() * spots.col.length)] : null;
      const vs = [], ns = [], cs = [];
      for (let k = 0; k < 3; k++) {
        const x = P[i + k * 3], y = P[i + k * 3 + 1], z = P[i + k * 3 + 2];
        const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
        if (!jit.has(key)) jit.set(key, 0.85 + rnd() * 0.3);
        const j = jit.get(key);
        vs.push([cx + x * rx * j, cy + y * ry * j, cz + z * rz * j]);
        ns.push([x, y * 0.8 + 0.25, z]);
        cs.push(spot || new THREE.Color().lerpColors(dark, light, THREE.MathUtils.clamp(y * 0.5 + 0.5, 0, 1)));
      }
      this.tri(vs[0], vs[1], vs[2], ns[0], ns[1], ns[2], cs[0], cs[1], cs[2]);
    }
    g.dispose();
  }
  cone(cx, cy, cz, r, h, sides, col, colTip) {
    const tip = [cx, cy + h, cz];
    for (let s = 0; s < sides; s++) {
      const a0 = s / sides * Math.PI * 2, a1 = (s + 1) / sides * Math.PI * 2;
      const p0 = [cx + Math.cos(a0) * r, cy, cz + Math.sin(a0) * r], p1 = [cx + Math.cos(a1) * r, cy, cz + Math.sin(a1) * r];
      const n0 = [Math.cos(a0), 0.6, Math.sin(a0)], n1 = [Math.cos(a1), 0.6, Math.sin(a1)], nt = [Math.cos((a0 + a1) / 2), 0.9, Math.sin((a0 + a1) / 2)];
      this.tri(p0, tip, p1, n0, nt, n1, col, colTip, col);
      // underside
      this.tri(p1, [cx, cy - h * 0.05, cz], p0, [0, -1, 0], [0, -1, 0], [0, -1, 0], col.clone().multiplyScalar(0.5), col.clone().multiplyScalar(0.5), col.clone().multiplyScalar(0.5));
    }
  }
  // drooping palm frond: folded strip along a parabola
  frond(base, ang, len, rise, droop, width, colIn, colOut, seg = 3) {
    const dir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang)), side = new THREE.Vector3(-dir.z, 0, dir.x);
    const spine = [];
    for (let i = 0; i <= seg; i++) { const s = i / seg; spine.push(base.clone().addScaledVector(dir, len * s).add(new THREE.Vector3(0, rise * s - droop * s * s, 0))); }
    for (let i = 0; i < seg; i++) {
      const s0 = i / seg, s1 = (i + 1) / seg;
      const w0 = width * Math.sin(Math.PI * Math.min(0.95, s0 * 0.9 + 0.08)), w1 = width * Math.sin(Math.PI * Math.min(0.95, s1 * 0.9 + 0.08));
      const c0 = new THREE.Color().lerpColors(colIn, colOut, s0), c1 = new THREE.Color().lerpColors(colIn, colOut, s1);
      const a = spine[i], b = spine[i + 1];
      const la = a.clone().addScaledVector(side, w0).add(new THREE.Vector3(0, -w0 * 0.45, 0)), lb = b.clone().addScaledVector(side, w1).add(new THREE.Vector3(0, -w1 * 0.45, 0));
      const ra = a.clone().addScaledVector(side, -w0).add(new THREE.Vector3(0, -w0 * 0.45, 0)), rb = b.clone().addScaledVector(side, -w1).add(new THREE.Vector3(0, -w1 * 0.45, 0));
      const up = [0, 1, 0];
      const nl = side.clone().multiplyScalar(0.35).add(new THREE.Vector3(0, 1, 0)).normalize().toArray(), nr = side.clone().multiplyScalar(-0.35).add(new THREE.Vector3(0, 1, 0)).normalize().toArray();
      this.tri(a.toArray(), la.toArray(), b.toArray(), up, nl, up, c0, c0, c1);
      this.tri(b.toArray(), la.toArray(), lb.toArray(), up, nl, nl, c1, c0, c1);
      this.tri(a.toArray(), b.toArray(), ra.toArray(), up, up, nr, c0, c1, c0);
      this.tri(b.toArray(), rb.toArray(), ra.toArray(), up, nr, nr, c1, c1, c0);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    const n = new Float32Array(this.n); for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  }
}
const C = (h) => new THREE.Color().setHex(h);

function makeTreeGeos(pal) {
  const geos = {};
  const bark = C(0x6b4a2e), barkL = C(0x8a6a48);
  // broadleaf: clustered blobs
  {
    const g = new VG(); const leaf = C(pal.leaf[0]);
    g.tube([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.01, 0.25, 0), new THREE.Vector3(0.02, 0.45, 0.01)], [0.06, 0.045, 0.035], 5, bark, barkL);
    g.blob(0, 0.66, 0, 0.31, 0.3, 0.31, leaf, 1);
    g.blob(0.17, 0.5, 0.07, 0.19, 0.17, 0.19, leaf.clone().multiplyScalar(0.92), 2);
    g.blob(-0.15, 0.53, -0.1, 0.2, 0.18, 0.2, leaf.clone().multiplyScalar(1.04), 3);
    geos.broad = g.geometry();
  }
  // blossom tree (frangipani / jacaranda vibes)
  {
    const g = new VG(); const bl = C(pal.blossom), leaf = C(pal.leaf[1]);
    g.tube([new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.03, 0.28, 0.02), new THREE.Vector3(0.02, 0.48, 0)], [0.055, 0.042, 0.032], 5, bark, barkL);
    g.blob(0, 0.62, 0, 0.32, 0.22, 0.32, bl, 5, 0, { p: 0.3, col: [leaf, leaf.clone().multiplyScalar(0.8)] });
    g.blob(0.16, 0.74, 0.08, 0.2, 0.15, 0.2, bl.clone().multiplyScalar(1.1), 6, 0, { p: 0.25, col: [leaf] });
    g.blob(-0.15, 0.7, -0.08, 0.2, 0.15, 0.2, bl.clone().multiplyScalar(0.95), 7, 0, { p: 0.25, col: [leaf] });
    geos.blossom = g.geometry();
  }
  // pine: stacked cones
  {
    const g = new VG(); const pc = C(pal.pine);
    g.tube([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.3, 0)], [0.05, 0.035], 5, bark, barkL);
    g.cone(0, 0.22, 0, 0.3, 0.42, 8, pc.clone().multiplyScalar(0.85), pc.clone().multiplyScalar(1.1));
    g.cone(0, 0.44, 0, 0.24, 0.38, 8, pc, pc.clone().multiplyScalar(1.2));
    g.cone(0, 0.66, 0, 0.16, 0.34, 7, pc.clone().multiplyScalar(1.1), pc.clone().multiplyScalar(1.35));
    geos.pine = g.geometry();
  }
  // palm: curved ringed trunk + drooping fronds + coconuts
  {
    const g = new VG(); const pts = [], radii = []; const lean = 0.2;
    for (let i = 0; i <= 5; i++) { const s = i / 5; pts.push(new THREE.Vector3(lean * s * s, s * 1.0, 0)); radii.push(0.05 - s * 0.022); }
    g.tube(pts, radii, 5, C(0x7a6046), C(0xa08462), true);
    const top = pts[pts.length - 1].clone().add(new THREE.Vector3(0, 0.02, 0));
    const lc = C(pal.palmLeaf);
    for (let k = 0; k < 7; k++) {
      const a = k / 7 * Math.PI * 2 + (k % 2) * 0.2;
      const len = 0.42 + (k % 3) * 0.06;
      g.frond(top, a, len, 0.14, 0.42 + (k % 2) * 0.1, 0.07, lc.clone().multiplyScalar(0.75), lc.clone().multiplyScalar(1.15));
    }
    // two young upright fronds
    g.frond(top, 0.7, 0.28, 0.22, 0.12, 0.05, lc.clone().multiplyScalar(0.9), lc.clone().multiplyScalar(1.25));
    geos.palm = g.geometry();
  }
  // shrubs
  {
    const g = new VG(); const sc = C(pal.leaf[0]).multiplyScalar(0.9);
    g.blob(0, 0.07, 0, 0.13, 0.09, 0.13, sc, 11);
    g.blob(0.09, 0.05, 0.05, 0.08, 0.06, 0.08, sc.clone().multiplyScalar(1.1), 12);
    geos.shrub = g.geometry();
  }
  {
    const g = new VG(); const sc = C(pal.leaf[1]);
    const flowers = [C(0xff6fae), C(0xffd84a), C(0xffffff), C(0xff8a3c)];
    g.blob(0, 0.07, 0, 0.12, 0.085, 0.12, sc, 13, 0, { p: 0.35, col: [flowers[0], flowers[1]] });
    g.blob(-0.08, 0.05, 0.06, 0.08, 0.06, 0.08, sc, 14, 0, { p: 0.35, col: [flowers[2], flowers[3]] });
    geos.flower = g.geometry();
  }
  return geos;
}

// low-detail versions used when the camera is far out (same silhouettes, ~1/3 of the triangles)
function makeTreeGeosLo(pal) {
  const geos = {};
  const bark = C(0x6b4a2e), barkL = C(0x8a6a48);
  { const g = new VG(); const leaf = C(pal.leaf[0]);
    g.tube([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.02, 0.45, 0.01)], [0.06, 0.035], 3, bark, barkL);
    g.blob(0, 0.64, 0, 0.36, 0.33, 0.36, leaf, 1); geos.broad = g.geometry(); }
  { const g = new VG(); const bl = C(pal.blossom), leaf = C(pal.leaf[1]);
    g.tube([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.02, 0.48, 0)], [0.055, 0.032], 3, bark, barkL);
    g.blob(0, 0.66, 0, 0.36, 0.26, 0.36, bl, 5, 0, { p: 0.3, col: [leaf] }); geos.blossom = g.geometry(); }
  { const g = new VG(); const pc = C(pal.pine);
    g.cone(0, 0.18, 0, 0.3, 0.5, 6, pc.clone().multiplyScalar(0.85), pc.clone().multiplyScalar(1.1));
    g.cone(0, 0.5, 0, 0.2, 0.5, 6, pc, pc.clone().multiplyScalar(1.3)); geos.pine = g.geometry(); }
  { const g = new VG(); const pts = [], radii = [];
    for (let i = 0; i <= 3; i++) { const s = i / 3; pts.push(new THREE.Vector3(0.2 * s * s, s, 0)); radii.push(0.05 - s * 0.022); }
    g.tube(pts, radii, 3, C(0x7a6046), C(0xa08462), true);
    const top = pts[3].clone(); const lc = C(pal.palmLeaf);
    for (let k = 0; k < 5; k++) g.frond(top, k / 5 * Math.PI * 2, 0.46, 0.14, 0.45, 0.08, lc.clone().multiplyScalar(0.75), lc.clone().multiplyScalar(1.15), 2);
    geos.palm = g.geometry(); }
  { const g = new VG(); g.blob(0, 0.07, 0, 0.15, 0.1, 0.15, C(pal.leaf[0]).multiplyScalar(0.9), 11); geos.shrub = g.geometry(); }
  { const g = new VG(); g.blob(0, 0.07, 0, 0.14, 0.1, 0.14, C(pal.leaf[1]), 13, 0, { p: 0.35, col: [C(0xff6fae), C(0xffd84a)] }); geos.flower = g.geometry(); }
  return geos;
}

// ---------------------------------------------------------------- terrain shader pieces
const NOISE_GLSL = /* glsl */`
float th12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float caustic(vec2 p, float t) {
  vec2 i = p; float c = 1.0; float inten = 0.005;
  for (int n = 0; n < 3; n++) {
    float tt = t * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
  }
  c /= 3.0; c = 1.17 - pow(c, 1.4);
  return clamp(pow(abs(c), 8.0), 0.0, 1.0);
}`;

export class Terrain {
  constructor(game) {
    this.game = game;
    this.gfx = game.gfx; this.world = game.world;
    this.pal = PALETTES[this.world.climate] || PALETTES.tropical;
    this.group = new THREE.Group();
    this.gfx.scene.add(this.group);
    // overlay texture
    this.overlayData = new Uint8Array(N * N * 4);
    this.overlayTex = new THREE.DataTexture(this.overlayData, N, N, THREE.RGBAFormat);
    this.overlayTex.magFilter = THREE.NearestFilter; this.overlayTex.minFilter = THREE.NearestFilter;
    this.overlayTex.needsUpdate = true;
    this.overlayMode = 'zones'; // zones | power | landValue | pollution | safety | health | education | fun | water | none
    this.uGrid = { value: 0 };
    // splat mask (sand, forest, developed, mountain) per tile
    this.maskData = new Uint8Array(N * N * 4);
    this.maskTex = new THREE.DataTexture(this.maskData, N, N, THREE.RGBAFormat);
    this.maskTex.magFilter = THREE.LinearFilter; this.maskTex.minFilter = THREE.LinearFilter;
    this.noiseTex = makeNoiseTexture();
    this.waterNrm = makeWaterNormalTexture();
    this.uCaustic = { value: 1 };
    this.build();
    this.buildWater();
    this.buildTrees();
    // urban ground follows zoning / roads / buildings
    this.maskDirty = false; this._maskT = 0;
    const dirty = () => { this.maskDirty = true; };
    for (const ev of ['tilesChanged', 'roadsChanged', 'zoned', 'built', 'demolished']) game.on?.(ev, dirty);
    this.gfx.updaters.add((dt) => {
      this._maskT += dt;
      if (this.maskDirty && this._maskT > 0.15) { this.maskDirty = false; this._maskT = 0; this.updateMask(); }
      this.uCaustic.value = THREE.MathUtils.smoothstep(this.gfx.sunDir.y, -0.02, 0.2) * 0.85 + 0.12 * this.gfx.night;
    });
  }

  // vertex height at tile corner (vx,vy): land if any adjacent tile is land (kept for compatibility)
  heightAt(vx, vy) {
    const w = this.world;
    let land = 0, mount = 0, elevSum = 0;
    for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
      const x = vx + dx, y = vy + dy;
      const t = w.t(x, y);
      if (t !== T.WATER) land++;
      if (t === T.MOUNTAIN) { mount++; elevSum += w.elev[idx(x, y)]; }
    }
    if (land === 0) return null;
    if (mount === 4) return LAND_H + Math.min(4.5, Math.max(0.35, (elevSum / 4 - 0.88) * 7));
    return LAND_H;
  }

  updateMask() {
    const w = this.world, d = this.maskData;
    for (let i = 0; i < N * N; i++) {
      const t = w.terrain[i], o = i * 4;
      d[o] = t === T.SAND ? 255 : 0;
      d[o + 1] = t === T.FOREST ? 255 : 0;
      d[o + 2] = (t !== T.WATER && (w.zone[i] || w.road[i] || w.bld[i])) ? 255 : 0;
      d[o + 3] = t === T.MOUNTAIN ? 255 : 0;
    }
    this.maskTex.needsUpdate = true;
  }

  build() {
    const w = this.world;
    const noise = makeNoise2D(w.seed + 5), noise2 = makeNoise2D(w.seed + 77);
    // --- classify vertices of the subdivided grid
    const isLand = new Uint8Array(V * V), isMount = new Uint8Array(V * V);
    for (let vy = 0; vy < V; vy++) for (let vx = 0; vx < V; vx++) {
      const fx = vx / S2, fy = vy / S2;
      const x0 = Math.ceil(fx) - 1, x1 = Math.floor(fx), y0 = Math.ceil(fy) - 1, y1 = Math.floor(fy);
      let land = 0, mount = 0, cnt = 0;
      for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
        cnt++; const t = w.t(tx, ty);
        if (t !== T.WATER) land++;
        if (t === T.MOUNTAIN) mount++;
      }
      const i = vy * V + vx;
      isLand[i] = land > 0 ? 1 : 0; isMount[i] = (mount === cnt && cnt > 0) ? 1 : 0;
    }
    // --- chamfer distance transforms (in vertex units): water->land, mountain->non-mountain
    const chamfer = (src, val) => {
      const D = new Float32Array(V * V);
      for (let i = 0; i < D.length; i++) D[i] = src[i] === val ? 0 : 1e6;
      const a = 1, b = 1.4142;
      for (let y = 0; y < V; y++) for (let x = 0; x < V; x++) {
        const i = y * V + x; let v = D[i];
        if (x > 0) v = Math.min(v, D[i - 1] + a);
        if (y > 0) { v = Math.min(v, D[i - V] + a); if (x > 0) v = Math.min(v, D[i - V - 1] + b); if (x < V - 1) v = Math.min(v, D[i - V + 1] + b); }
        D[i] = v;
      }
      for (let y = V - 1; y >= 0; y--) for (let x = V - 1; x >= 0; x--) {
        const i = y * V + x; let v = D[i];
        if (x < V - 1) v = Math.min(v, D[i + 1] + a);
        if (y < V - 1) { v = Math.min(v, D[i + V] + a); if (x < V - 1) v = Math.min(v, D[i + V + 1] + b); if (x > 0) v = Math.min(v, D[i + V - 1] + b); }
        D[i] = v;
      }
      return D;
    };
    const dLand = chamfer(isLand, 1);
    const dFlat = chamfer(isMount, 0);
    // smoothed landness (separable box blur x2 ~ gaussian, radius ~1 tile) -> rounded, organic shorelines
    let G = new Float32Array(V * V); for (let i = 0; i < G.length; i++) G[i] = isLand[i];
    const blur = (src, R) => {
      const tmp = new Float32Array(V * V), out = new Float32Array(V * V), k = 1 / (2 * R + 1);
      for (let y = 0; y < V; y++) for (let x = 0; x < V; x++) { let a = 0; for (let j = -R; j <= R; j++) a += src[y * V + Math.min(V - 1, Math.max(0, x + j))]; tmp[y * V + x] = a * k; }
      for (let y = 0; y < V; y++) for (let x = 0; x < V; x++) { let a = 0; for (let j = -R; j <= R; j++) a += tmp[Math.min(V - 1, Math.max(0, y + j)) * V + x]; out[y * V + x] = a * k; }
      return out;
    };
    G = blur(blur(G, 2), 2);
    // legacy distance field (tile-corner grid, tiles) kept for any consumer
    const S = N + 1; this.distLand = new Float32Array(S * S);
    for (let vy = 0; vy <= N; vy++) for (let vx = 0; vx <= N; vx++) this.distLand[vy * S + vx] = dLand[(vy * S2) * V + vx * S2] / S2;

    // --- heights
    const H = this.H = new Float32Array(V * V);
    const elevAt = (fx, fy) => { // bilinear tile-centre elevation
      const gx = fx - 0.5, gy = fy - 0.5; const ix = Math.floor(gx), iy = Math.floor(gy); const tx = gx - ix, ty = gy - iy;
      const e = (x, y) => w.elev[idx(THREE.MathUtils.clamp(x, 0, N - 1), THREE.MathUtils.clamp(y, 0, N - 1))];
      return (e(ix, iy) * (1 - tx) + e(ix + 1, iy) * tx) * (1 - ty) + (e(ix, iy + 1) * (1 - tx) + e(ix + 1, iy + 1) * tx) * ty;
    };
    for (let vy = 0; vy < V; vy++) for (let vx = 0; vx < V; vx++) {
      const i = vy * V + vx, fx = vx / S2, fy = vy / S2;
      let h;
      if (!isLand[i]) {
        const d = dLand[i] / S2;
        const nz = noise(fx * 0.11, fy * 0.11) * 0.5 + noise2(fx * 0.37, fy * 0.37) * 0.25;
        const far = LAND_H - 0.58 * Math.pow(d, 0.82) + nz * 0.35 * Math.min(1, d / 2.5);
        // near the coast the seabed follows the blurred land field: smooth, rounded beaches instead of tile staircases
        const wig = noise2(fx * 0.9, fy * 0.9) * 0.06 + noise(fx * 2.3, fy * 2.3) * 0.03;
        const cG = Math.min(LAND_H - 0.035, -0.36 + 1.25 * (G[i] + wig));
        h = THREE.MathUtils.lerp(far, cG, THREE.MathUtils.smoothstep(G[i], 0.0, 0.14));
        h = Math.min(h, LAND_H - 0.035);
        const edge = Math.min(fx, fy, N - fx, N - fy);
        h = Math.max(DEEP, Math.min(h, DEEP + edge * 0.45));
      } else if (isMount[i]) {
        const e = elevAt(fx, fy);
        let mh = Math.min(4.6, Math.max(0.4, (e - 0.88) * 7.2));
        const ridge = 1 - Math.abs(noise(fx * 0.22 + 9, fy * 0.22));
        mh += (ridge * ridge - 0.4) * 0.7 * Math.min(1, mh) + noise2(fx * 0.9, fy * 0.9) * 0.12;
        const k = THREE.MathUtils.smoothstep(dFlat[i] / S2, 0, 1.6);
        h = LAND_H + Math.max(0, mh) * k;
      } else h = LAND_H;
      H[i] = h;
    }
    // --- geometry
    const pos = new Float32Array(V * V * 3);
    for (let vy = 0; vy < V; vy++) for (let vx = 0; vx < V; vx++) { const i = vy * V + vx; pos[i * 3] = vx / S2; pos[i * 3 + 1] = H[i]; pos[i * 3 + 2] = vy / S2; }
    const idxs = new Uint32Array((V - 1) * (V - 1) * 6); let q = 0;
    for (let y = 0; y < V - 1; y++) for (let x = 0; x < V - 1; x++) {
      const a = y * V + x, b = a + 1, d = a + V, e = d + 1;
      if ((x + y) & 1) { idxs[q++] = a; idxs[q++] = d; idxs[q++] = b; idxs[q++] = b; idxs[q++] = d; idxs[q++] = e; }
      else { idxs[q++] = a; idxs[q++] = d; idxs[q++] = e; idxs[q++] = a; idxs[q++] = e; idxs[q++] = b; }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const coastA = new Float32Array(V * V); for (let i = 0; i < V * V; i++) coastA[i] = G[i];
    geo.setAttribute('aCoast', new THREE.BufferAttribute(coastA, 1));
    geo.setIndex(new THREE.BufferAttribute(idxs, 1)); geo.computeVertexNormals();
    geo.computeBoundingSphere();
    if (!this.mat) this.mat = this.makeTerrainMaterial();
    if (this.mesh) { this.group.remove(this.mesh); this.mesh.geometry.dispose(); }
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.receiveShadow = true; this.mesh.castShadow = true;
    this.group.add(this.mesh);
    // ocean floor beyond the map
    if (!this.floor) {
      this.floor = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), new THREE.MeshBasicMaterial({ color: new THREE.Color(this.pal.deep).multiplyScalar(0.5) }));
      this.floor.rotation.x = -Math.PI / 2; this.floor.position.set(N / 2, DEEP - 0.05, N / 2);
      this.floor.userData.noAO = true;
      this.group.add(this.floor);
    }
    // height texture for water depth (half float: always linearly filterable)
    const hh = new Uint16Array(V * V);
    for (let i = 0; i < V * V; i++) hh[i] = THREE.DataUtils.toHalfFloat(H[i]);
    if (!this.hTex) {
      this.hTex = new THREE.DataTexture(hh, V, V, THREE.RedFormat, THREE.HalfFloatType);
      this.hTex.magFilter = THREE.LinearFilter; this.hTex.minFilter = THREE.LinearFilter;
    } else this.hTex.image.data.set(hh);
    this.hTex.needsUpdate = true;
    this.updateMask();
    this.refreshOverlay();
  }

  makeTerrainMaterial() {
    const pal = this.pal;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93, metalness: 0 });
    const col = (h) => new THREE.Color().setHex(h);
    const U = {
      uOverlay: { value: this.overlayTex }, uGrid: this.uGrid, tMask: { value: this.maskTex }, tNoise: { value: this.noiseTex },
      uTime: this.gfx.uniforms.uTime, uNight: this.gfx.uniforms.uNight, uCaustic: this.uCaustic,
      uGrassA: { value: col(pal.grass[0]) }, uGrassB: { value: col(pal.grass[1]) }, uDry: { value: col(pal.dry) },
      uForestA: { value: col(pal.forest[0]) }, uForestB: { value: col(pal.forest[1]) },
      uSandA: { value: col(pal.sand[0]) }, uSandB: { value: col(pal.sand[1]) },
      uRockA: { value: col(pal.rock[0]) }, uRockB: { value: col(pal.rock[1]) },
      uFloorA: { value: col(pal.floor[0]) }, uFloorB: { value: col(pal.floor[1]) },
      uPaved: { value: col(pal.paved) }, uLawn: { value: col(pal.lawn) }, uSnow: { value: pal.snow }, uSnowH: { value: pal.snowH },
    };
    this.terrainUniforms = U;
    const NN = N.toFixed(1), LH = LAND_H.toFixed(3);
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aCoast; varying vec3 vWPos; varying vec3 vWN; varying float vCoast;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal); vCoast = aCoast;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vWPos; varying vec3 vWN; varying float vCoast;
          uniform sampler2D uOverlay; uniform float uGrid; uniform sampler2D tMask; uniform sampler2D tNoise;
          uniform float uTime; uniform float uNight; uniform float uCaustic;
          uniform vec3 uGrassA, uGrassB, uDry, uForestA, uForestB, uSandA, uSandB, uRockA, uRockB, uFloorA, uFloorB, uPaved, uLawn;
          uniform float uSnow; uniform float uSnowH;
          ${NOISE_GLSL}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 wp = vWPos.xz; float wy = vWPos.y;
          vec4 nA = texture2D(tNoise, wp / 64.0);
          vec4 nB = texture2D(tNoise, wp / 340.0 + 0.37);
          float camD = length(vWPos - cameraPosition);
          float dFade = 1.0 - smoothstep(20.0, 110.0, camD);
          float fine = mix(0.5, nA.a, dFade), mid = nA.b;
          vec4 m = texture2D(tMask, wp / ${NN});
          float warp = (nA.g - 0.5) * 0.55 + (mid - 0.5) * 0.25;
          float wSand = smoothstep(0.36, 0.64, m.r + warp);
          float wForest = smoothstep(0.28, 0.62, m.g + warp * 1.2);
          float wMount = smoothstep(0.3, 0.6, m.a + warp * 0.8);
          bool inMap = wp.x > 0.0 && wp.y > 0.0 && wp.x < ${NN} && wp.y < ${NN};
          float dev = inMap ? texture2D(tMask, (floor(wp) + 0.5) / ${NN}).b : 0.0;
          // grass: macro patches, dry spots, fine speckle
          vec3 grass = mix(uGrassA, uGrassB, smoothstep(0.2, 0.8, nA.r * 0.7 + nB.r * 0.3));
          grass = mix(grass, uDry, smoothstep(0.58, 0.85, nB.g) * 0.55);
          grass *= 0.86 + 0.22 * fine + 0.08 * (mid - 0.5);
          // lush forest floor: deep greens with leaf-litter
          vec3 forest = mix(uForestA, uForestB, nA.g) * (0.8 + 0.3 * mid);
          forest = mix(forest, vec3(0.16, 0.12, 0.06), smoothstep(0.62, 0.9, fine) * 0.35);
          vec3 sand = mix(uSandA, uSandB, nA.g * 0.6 + fine * 0.4) * (0.95 + 0.08 * fine);
          // rock with strata
          float strata = sin(wy * 8.5 + nA.g * 5.0 + nA.r * 3.0) * 0.5 + 0.5;
          vec3 rock = mix(uRockA, uRockB, strata * 0.55 + mid * 0.45) * (0.85 + 0.25 * fine);
          vec3 tc = grass;
          tc = mix(tc, forest, wForest);
          tc = mix(tc, sand, wSand);
          // mountains: scrubby alpine meadow on flats, rock on slopes, snow on peaks
          float slope = 1.0 - clamp(vWN.y, 0.0, 1.0);
          tc = mix(tc, mix(grass * 0.8, rock, 0.45 + 0.3 * (mid - 0.5)), wMount);
          float rockW = clamp(smoothstep(0.12, 0.35, slope + (nA.g - 0.5) * 0.25) + smoothstep(${LH} + 1.6, ${LH} + 3.0, wy) * 0.6, 0.0, 1.0);
          rockW *= smoothstep(${LH} + 0.05, ${LH} + 0.3, wy);
          tc = mix(tc, rock, rockW);
          float snowW = smoothstep(uSnowH, uSnowH + 0.5, wy + (nA.g - 0.5) * 0.9) * smoothstep(0.6, 0.3, slope) * uSnow;
          tc = mix(tc, vec3(0.93, 0.95, 1.0), snowW);
          // coast: beach slope with wet-sand band, underwater sand & seabed
          // beach band follows the smoothed coast field (vCoast = blurred landness), not the tile staircase
          float beach = max(1.0 - smoothstep(${LH} - 0.05, ${LH} - 0.005, wy), smoothstep(0.66, 0.56, vCoast + (nA.g - 0.5) * 0.12 + (fine - 0.5) * 0.04) * (1.0 - wMount));
          vec3 wet = mix(uSandA, uSandB, 0.5) * vec3(0.6, 0.57, 0.52);
          float wetK = smoothstep(0.1, 0.01, wy);
          vec3 coast = mix(sand, wet, wetK);
          float wetness = beach * wetK;
          if (wy < 0.0) {
            float dep = -wy;
            vec3 sea = mix(uFloorA, uFloorB, smoothstep(0.1, 3.0, dep)) * (0.88 + 0.24 * nA.g);
            sea = mix(sea, sea * vec3(0.7, 0.85, 0.75), smoothstep(0.6, 0.8, nB.b) * smoothstep(0.3, 1.0, dep)); // seagrass / reef patches
            coast = mix(wet, sea, smoothstep(0.0, 0.3, dep));
            float cs = caustic(wp * 3.2 + nA.g * 1.5, uTime * 0.5);
            coast += vec3(0.75, 0.95, 1.0) * cs * 0.55 * uCaustic * smoothstep(0.02, 0.15, dep) * (1.0 - smoothstep(0.6, 2.4, dep));
            wetness = 0.0;
          }
          tc = mix(tc, coast, beach);
          // developed land: paving & manicured lawn lots with curbs
          if (dev > 0.5 && wy > ${LH} - 0.03) {
            vec2 cell = floor(wp);
            float hsh = th12(cell + 17.0);
            vec2 fr = abs(fract(wp) - 0.5);
            float curb = smoothstep(0.44, 0.48, max(fr.x, fr.y));
            vec3 paved = uPaved * (0.9 + 0.12 * mid + 0.06 * (hsh - 0.5));
            float slab = smoothstep(0.46, 0.5, max(abs(fract(wp.x * 4.0) - 0.5), abs(fract(wp.y * 4.0) - 0.5))) * dFade;
            paved *= 1.0 - slab * 0.08;
            vec3 lawn = uLawn * (0.9 + 0.2 * fine);
            float lawnK = step(0.55, hsh) * (1.0 - curb) * smoothstep(0.42, 0.38, max(fr.x, fr.y));
            tc = mix(paved, lawn, lawnK);
            tc = mix(tc, uPaved * 0.78, curb * 0.7);
          }
          diffuseColor.rgb = tc;
          // overlay & build grid on flat land
          vec2 ouv = wp / ${NN};
          if (inMap && wy > ${(LAND_H - 0.05).toFixed(2)} && wy < ${(LAND_H + 0.2).toFixed(2)}) {
            vec4 ov = texture2D(uOverlay, ouv);
            diffuseColor.rgb = mix(diffuseColor.rgb, ov.rgb, ov.a);
            if (uGrid > 0.0) {
              vec2 f = abs(fract(wp) - 0.5);
              float line = smoothstep(0.47, 0.5, max(f.x, f.y));
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), line * 0.22 * uGrid);
            }
          }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, 0.32, wetness * 0.9);
          roughnessFactor = mix(roughnessFactor, 0.75, dev * 0.6);`);
    };
    return mat;
  }

  buildWater() {
    const pal = this.pal, gfx = this.gfx;
    const geo = new THREE.PlaneGeometry(14000, 14000, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        ...gfx.skyUniforms, ...gfx.lightUniforms,
        uTime: gfx.uniforms.uTime, uNight: gfx.uniforms.uNight,
        uH: { value: this.hTex }, uNrm: { value: this.waterNrm },
        uShallow: { value: new THREE.Color(pal.shallow) }, uDeep: { value: new THREE.Color(pal.deep) },
        uSunK: this.uCaustic,
      },
      vertexShader: `
        varying vec3 vW;
        #include <fog_pars_vertex>
        void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform float uTime; uniform float uNight; uniform sampler2D uH; uniform sampler2D uNrm;
        uniform vec3 uShallow; uniform vec3 uDeep; uniform vec3 uLightDir; uniform vec3 uLightCol; uniform vec3 uAmbCol; uniform float uSunK;
        ${SKY_UNIFORMS_GLSL}
        varying vec3 vW;
        #include <fog_pars_fragment>
        ${SKY_FN_GLSL}
        void main(){
          vec2 uv = (vW.xz * ${S2.toFixed(1)} + 0.5) / ${V.toFixed(1)};
          float h = ${DEEP.toFixed(2)};
          if (vW.x > 0.0 && vW.z > 0.0 && vW.x < ${N.toFixed(1)} && vW.z < ${N.toFixed(1)}) h = texture2D(uH, uv).r;
          float depth = max(-h, 0.0);
          float t = uTime;
          vec2 p = vW.xz;
          float dist = length(cameraPosition - vW);
          vec2 n = (texture2D(uNrm, p * 0.021 + vec2(t * 0.0045, t * 0.003)).xy * 2.0 - 1.0) * 0.38
                 + (texture2D(uNrm, p * 0.057 + vec2(-t * 0.009, t * 0.007)).xy * 2.0 - 1.0) * 0.45
                 + (texture2D(uNrm, p * 0.16 + vec2(t * 0.017, -t * 0.013)).xy * 2.0 - 1.0) * 0.3;
          n *= mix(1.0, 0.3, smoothstep(50.0, 700.0, dist)) * mix(0.45, 1.0, smoothstep(0.0, 1.0, depth));
          vec3 Nw = normalize(vec3(n.x, 1.0, n.y));
          vec3 Vw = normalize(cameraPosition - vW);
          vec3 Nf = normalize(mix(Nw, vec3(0.0, 1.0, 0.0), 0.65)); // calmer normal for fresnel/reflection
          float NdV = max(dot(Nf, Vw), 0.0);
          float fres = 0.02 + 0.98 * pow(1.0 - NdV, 5.0);
          vec3 R = reflect(-Vw, Nf); R.y = max(R.y, 0.0);
          vec3 sky = skyGradient(normalize(R + vec3(0.0, 0.015, 0.0)));
          // water body: turquoise lagoon -> deep ocean blue
          float shallowK = exp(-depth * 0.95);
          vec3 body = mix(uDeep, uShallow, shallowK);
          vec3 lit = uAmbCol * 0.75 + uLightCol * max(uLightDir.y, 0.0) * 0.3;
          vec3 col = body * lit;
          // light scattering through wave crests
          col += uShallow * lit * 0.18 * max(n.x + n.y, 0.0) * (1.0 - shallowK * 0.5);
          col = mix(col, sky, clamp(fres * 0.85, 0.0, 1.0));
          // sun specular + glitter
          vec3 Hs = normalize(uSunDir + Vw);
          float ndh = max(dot(Nw, Hs), 0.0);
          float spec = pow(ndh, 1400.0) * 14.0 + pow(ndh, 160.0) * 0.35;
          col += uSunCol * spec * uSunK;
          // moon glitter path
          vec3 Hm = normalize(uMoonDir + Vw);
          col += vec3(0.55, 0.65, 1.0) * (pow(max(dot(Nw, Hm), 0.0), 1200.0) * 2.0 + pow(max(dot(Nw, Hm), 0.0), 60.0) * 0.06) * uStarK;
          // animated shoreline foam
          vec4 fz = texture2D(uNrm, p * 0.45 + vec2(t * 0.015, -t * 0.01));
          float fn = fz.b;
          float edge = 1.0 - smoothstep(0.0, 0.025 + fn * 0.03, depth);
          float waves = smoothstep(0.86, 0.99, sin(depth * 34.0 - t * 1.7 + fn * 5.0) * 0.5 + 0.5) * (1.0 - smoothstep(0.02, 0.14, depth));
          float foam = clamp(edge * 0.9 + waves * 0.7 * smoothstep(0.35, 0.7, fn), 0.0, 1.0) * step(${(DEEP + 0.1).toFixed(2)}, h);
          vec3 foamCol = uAmbCol * 0.9 + uLightCol * max(uLightDir.y, 0.0) * 0.55 + vec3(0.02);
          col = mix(col, foamCol, foam * 0.92);
          float alpha = mix(0.58, 1.0, smoothstep(0.03, 2.2, depth));
          alpha = max(alpha, clamp(fres, 0.0, 1.0));
          alpha = max(alpha, foam);
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    this.water = new THREE.Mesh(geo, mat);
    this.water.position.set(N / 2, 0, N / 2);
    this.water.renderOrder = 2;
    this.water.userData.aoKeep = true;
    this.water.frustumCulled = false;
    this.group.add(this.water);
  }

  // ---- vegetation ----
  makeTreeMaterials() {
    const U = { uTime: this.gfx.uniforms.uTime, uWind: { value: 1 } };
    this.treeUniforms = U;
    const inject = (sh) => {
      sh.uniforms.uTime = U.uTime; sh.uniforms.uWind = U.uWind;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uWind;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
            float hh = max(position.y, 0.0);
            vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
            float ph = dot(ip, vec2(0.37, 0.23));
            float gust = 0.65 + 0.35 * sin(uTime * 0.31 + ip.x * 0.04 + ip.y * 0.03);
            float sw = (sin(uTime * 1.5 + ph) * 0.6 + sin(uTime * 3.1 + ph * 1.7) * 0.22) * gust * uWind;
            transformed.x += sw * hh * hh * 0.07;
            transformed.z += sw * hh * hh * 0.045;
          #endif`);
    };
    this.treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0, side: THREE.DoubleSide });
    this.treeMat.onBeforeCompile = inject;
    this.treeDepthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    this.treeDepthMat.onBeforeCompile = inject;
  }

  buildTrees() {
    const w = this.world;
    if (!this.treeGeos) {
      this.treeGeosHi = makeTreeGeos(this.pal); this.treeGeosLo = makeTreeGeosLo(this.pal); this.treeGeos = this.treeGeosHi; this.makeTreeMaterials();
      this.treeLod = 0;
      // swap to low-detail vegetation when zoomed far out (hysteresis to avoid flicker)
      this.gfx.updaters.add(() => {
        const d = this.gfx.rig.dist, want = this.treeLod ? (d > 72 ? 1 : 0) : (d > 80 ? 1 : 0);
        if (want !== this.treeLod) { this.treeLod = want; this.applyTreeLod(); }
      });
    }
    if (this.trees) for (const m of this.trees) { this.group.remove(m); m.dispose(); }
    const clim = w.climate;
    const palmy = clim !== 'mediterranean';
    const spots = { broad: [], palm: [], pine: [], blossom: [], shrub: [], flower: [] };
    const add = (k, x, z, sc, s) => spots[k].push([x, z, sc, s]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = idx(x, y); const t = w.terrain[i];
      if (w.bld[i] || w.road[i] || w.zone[i]) continue;
      const hsh = hash2(x, y, 9);
      if (t === T.FOREST) {
        const n = 2 + Math.floor(hsh * 2.2);
        for (let k = 0; k < n; k++) {
          const r = hash2(x, y, k + 20), px = x + 0.15 + hash2(x, y, k) * 0.7, pz = y + 0.15 + hash2(y, x, k) * 0.7, sc = 0.75 + hash2(x, y, k + 7) * 0.6;
          let kind = 'broad';
          if (clim === 'mediterranean') kind = r < 0.5 ? 'pine' : 'broad';
          else if (clim === 'rainforest') kind = r < 0.12 ? 'palm' : 'broad';
          else kind = r < 0.3 ? 'palm' : 'broad';
          if (kind === 'broad' && hash2(x, y, k + 60) < 0.035) kind = 'blossom';
          add(kind, px, pz, sc * (kind === 'broad' && clim === 'rainforest' ? 1.2 : 1), k);
        }
        if (hsh < 0.5) add('shrub', x + hash2(x, y, 31), y + hash2(x, y, 32), 0.8 + hash2(x, y, 33) * 0.6, 0);
      } else if (t === T.SAND) {
        if (palmy && hsh < 0.22) add('palm', x + 0.3 + hash2(x, y, 12) * 0.4, y + 0.3 + hash2(x, y, 13) * 0.4, 0.8 + hash2(x, y, 14) * 0.5, 0);
        else if (hsh > 0.9) add('shrub', x + 0.5, y + 0.5, 0.6 + hash2(x, y, 15) * 0.3, 0);
      } else if (t === T.GRASS) {
        if (hsh < 0.045) add(hash2(x, y, 16) < 0.18 ? 'blossom' : (clim === 'mediterranean' && hash2(x, y, 17) < 0.4 ? 'pine' : 'broad'), x + 0.5, y + 0.5, 0.6 + hash2(x, y, 14) * 0.4, 0);
        else if (palmy && hsh < 0.06) add('palm', x + 0.5, y + 0.5, 0.7 + hash2(x, y, 18) * 0.4, 0);
        else if (hsh < 0.2) {
          const n = 1 + Math.floor(hash2(x, y, 19) * 3);
          for (let k = 0; k < n; k++) add(hash2(x, y, k + 40) < 0.3 ? 'flower' : 'shrub', x + 0.15 + hash2(x, y, k + 41) * 0.7, y + 0.15 + hash2(x, y, k + 42) * 0.7, 0.6 + hash2(x, y, k + 43) * 0.7, k);
        }
      } else if (t === T.MOUNTAIN && hsh < 0.3) {
        const h = this.terrainHeight(x + 0.5, y + 0.5);
        if (h < LAND_H + 2.8) add(clim === 'mediterranean' || h > LAND_H + 1.2 ? 'pine' : 'broad', x + 0.5, y + 0.5, 0.6 + hsh, 0);
      }
    }
    // caps (keep vegetation within budget on huge forests)
    const CAP = { broad: 6500, palm: 2600, pine: 3500, blossom: 500, shrub: 3500, flower: 1500 };
    for (const k in spots) if (spots[k].length > CAP[k]) { const a = spots[k]; const step = a.length / CAP[k]; const b = []; for (let i = 0; i < CAP[k]; i++) b.push(a[Math.floor(i * step)]); spots[k] = b; }
    this.treeSpots = spots;

    const meshes = [];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler(), c = new THREE.Color();
    const nC = N / TREE_CH;
    for (const kind in spots) {
      const list = spots[kind]; if (!list.length) continue;
      const buckets = Array.from({ length: nC * nC }, () => []);
      for (const it of list) { const cx = Math.min(nC - 1, Math.floor(it[0] / TREE_CH)), cz = Math.min(nC - 1, Math.floor(it[1] / TREE_CH)); buckets[cz * nC + cx].push(it); }
      for (const b of buckets) {
        if (!b.length) continue;
        const im = new THREE.InstancedMesh((this.treeLod ? this.treeGeosLo : this.treeGeosHi)[kind], this.treeMat, b.length);
        im.userData.treeKind = kind;
        im.customDepthMaterial = this.treeDepthMat;
        b.forEach(([x, z, sc, sk], k) => {
          const r1 = hash2(Math.floor(x * 97), Math.floor(z * 89), 1), r2 = hash2(Math.floor(z * 61), Math.floor(x * 53), 2), r3 = hash2(Math.floor(x * 31 + z * 17), sk, 3);
          const hgt = this.terrainHeight(x, z);
          const tilt = kind === 'palm' ? 0.12 : 0.05;
          e.set((r2 - 0.5) * tilt, r1 * Math.PI * 2, (r3 - 0.5) * tilt);
          q.setFromEuler(e);
          const sy = sc * (0.9 + r2 * 0.25);
          p.set(x, hgt - 0.01, z); s.set(sc, sy, sc);
          m4.compose(p, q, s); im.setMatrixAt(k, m4);
          // per-instance tint: brightness + slight hue drift (yellow-green <-> blue-green)
          const br = 0.82 + r1 * 0.32, hue = (r3 - 0.5) * 0.16;
          c.setRGB(br * (1 + hue), br * (1 + hue * 0.2), br * (1 - hue));
          im.setColorAt(k, c);
        });
        im.castShadow = kind !== 'shrub' && kind !== 'flower'; im.receiveShadow = true;
        if (!im.castShadow) im.userData.noAO = true; // tiny: skip in shadow + AO passes
        im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
        im.computeBoundingSphere();
        this.group.add(im); meshes.push(im);
      }
    }
    this.trees = meshes;
  }

  applyTreeLod() {
    const set = this.treeLod ? this.treeGeosLo : this.treeGeosHi;
    for (const m of this.trees || []) m.geometry = set[m.userData.treeKind];
  }

  // world-space ground height (flat land = LAND_H, water = 0, mountains interpolated from the mesh)
  terrainHeight(x, z) {
    const tx = Math.floor(x), ty = Math.floor(z);
    if (!inBounds(tx, ty)) return -1;
    const t = this.world.terrain[idx(tx, ty)];
    if (t === T.MOUNTAIN && this.H) {
      const gx = THREE.MathUtils.clamp(x * S2, 0, V - 1.001), gy = THREE.MathUtils.clamp(z * S2, 0, V - 1.001);
      const ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy, H = this.H;
      const a = H[iy * V + ix], b = H[iy * V + ix + 1], c = H[(iy + 1) * V + ix], d = H[(iy + 1) * V + ix + 1];
      return Math.max(LAND_H, (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy);
    }
    return t === T.WATER ? 0 : LAND_H;
  }

  // ---- overlay ----
  setOverlay(mode) { this.overlayMode = mode; this.refreshOverlay(); }
  refreshOverlay() {
    const w = this.world, d = this.overlayData, mode = this.overlayMode;
    const ZC = [null, [80, 220, 90], [70, 150, 255], [250, 200, 50]];
    for (let i = 0; i < N * N; i++) {
      const o = i * 4; let r = 0, g = 0, b = 0, a = 0;
      const own = w.owned[i];
      if (w.terrain[i] !== T.WATER) {
        if (mode === 'zones' || mode === 'none') {
          const z = w.zone[i];
          if (z && !w.bld[i] && mode === 'zones') { [r, g, b] = ZC[z]; a = 110; }
          else if (z && mode === 'zones') { [r, g, b] = ZC[z]; a = 22; }
        } else {
          let v = 0, good = true;
          if (mode === 'power') v = w.power[i] ? 1 : 0;
          else if (mode === 'water') v = w.water[i] ? 1 : 0;
          else if (mode === 'landValue') v = w.landValue[i] / 100;
          else if (mode === 'pollution') { v = Math.min(1, w.pollution[i] / 40); good = false; }
          else v = Math.min(1, w[mode]?.[i] || 0);
          const hot = good ? [40 + 200 * (1 - v), 60 + 190 * v, 60] : [60 + 190 * v, 200 * (1 - v) + 40, 60];
          [r, g, b] = hot; a = 150;
          if ((mode === 'power' || mode === 'water') && !w.bld[i] && !w.zone[i] && !w.road[i]) a = v ? 70 : 0;
        }
        if (!own) { r = r * 0.4 + 10; g = g * 0.4 + 10; b = b * 0.4 + 20; a = Math.max(a, 95); }
      }
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = a;
    }
    this.overlayTex.needsUpdate = true;
  }
}
