// Simplified stand-ins for building / road geometries, computed once per cached GB geometry:
//
//  * lod    — a "2.5D" block model for far chunks: the footprint is cut along the real roof edges (x/z breakpoints of
//             the up-facing triangles), each cell takes the top-most solid span under its centre (a vertical ray walk
//             over up/down facing triangles, so stacked boxes, setbacks, floating crowns and awnings come out right),
//             equal cells merge into rectangles, rectangles get walls only where the neighbour is lower. Roofs keep the
//             colour of the triangle they hit; walls get height-banded averages of the model's vertical faces (colour,
//             glass / metal surface, and a night-window glow = average window emission of that band, so a far city
//             still twinkles floor by floor at dusk).
//  * shadow — the same blocks as a position-only shadow caster: walls + undersides only (tops are always front-facing
//             to a light above the horizon and the proxy material renders back faces into the shadow map, exactly like
//             three's default for FrontSide materials). Back-face shadow casting also means a proxy that is slightly
//             larger than the real surface never self-shadows it.
//
// If the block model would not be much cheaper than the original (round towers, domes) it is regenerated with a
// coarser grid / height quantisation; the last resort is a uniform 4-cells-per-tile grid.
import * as THREE from 'three';
import { linToSrgbByte, unitByte } from './pack.js';

const ATTEMPTS = [
  { eps: 0.03, hq: 0.01, band: 0.5, cq: 0 },
  { eps: 0.07, hq: 0.05, band: 0.75, cq: 2 },
  { eps: 0.14, hq: 0.12, band: 1.0, cq: 3 },
  { eps: 0.25, hq: 0.2, band: 1.5, cq: 4, uniform: 0.25 },
];

// growable builders
class Out {
  constructor() { this.p = []; this.n = []; this.c = []; this.e = []; }
  tri(a, b, c, nx, ny, nz, col, em) {
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    for (let k = 0; k < 3; k++) {
      this.n.push(nx, ny, nz, 0); this.c.push(col[0], col[1], col[2], 255); this.e.push(em[0], em[1], em[2], em[3]);
    }
  }
  // quad a,b,c,d (in order around the rim); winding fixed so the face points along (nx,ny,nz)
  quad(a, b, c, d, nx, ny, nz, col, em) {
    if (!facing(a, b, c, nx, ny, nz)) { const t = b; b = d; d = t; }
    const N = [Math.round(nx * 127), Math.round(ny * 127), Math.round(nz * 127)];
    this.tri(a, b, c, N[0], N[1], N[2], col, em); this.tri(a, c, d, N[0], N[1], N[2], col, em);
  }
  get triCount() { return this.p.length / 9; }
}

function facing(a, b, c, nx, ny, nz) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  return (uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz >= 0;
}
// position-only quad (shadow proxy), same winding rule
function quadP(arr, a, b, c, d, nx, ny, nz) {
  if (!facing(a, b, c, nx, ny, nz)) { const t = b; b = d; d = t; }
  arr.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
}

function lowerBound(arr, v) { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < v) lo = m + 1; else hi = m; } return lo; }

function breakpoints(raw, lo, hi, eps, uniform) {
  let out;
  if (!uniform) {
    raw.sort((a, b) => a - b);
    out = [lo];
    for (const v0 of raw) { const v = v0 < lo ? lo : v0 > hi ? hi : v0; if (v - out[out.length - 1] > eps) out.push(v); }
    if (hi - out[out.length - 1] > eps * 0.5) out.push(hi); else out[out.length - 1] = hi;
    if (out.length < 2) out = [lo, hi];
  }
  if (uniform || out.length > 34) {
    const step = uniform || 0.125, k = Math.max(1, Math.round((hi - lo) / step));
    out = []; for (let i = 0; i <= k; i++) out.push(lo + (hi - lo) * i / k);
  }
  // split wide intervals so sloped roofs step instead of flattening
  const res = [out[0]];
  for (let i = 1; i < out.length; i++) {
    const g = out[i] - out[i - 1], m = Math.max(1, Math.ceil(g / 0.25 - 1e-6));
    for (let s = 1; s <= m; s++) res.push(out[i - 1] + g * s / m);
  }
  return res;
}

export function analyzeGeo(g) {
  if (g.userData.lod) return g.userData.lod;
  const res = buildLod(g);
  g.userData.lod = res;
  return res;
}

function buildLod(g) {
  const pa = g.attributes.position;
  if (!pa || pa.count < 3) return { lod: null, shadow: null };
  const P = pa.array, NN = g.attributes.normal.array, C = g.attributes.color.array, E = g.attributes.emissive.array;
  const nt = (pa.count / 3) | 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < nt * 9; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2];
    if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  // classify triangles
  const up = [], dn = [], rawX = [], rawZ = [];
  const tArea = new Float32Array(nt);
  const vert = []; // [tri, area, cy]
  for (let t = 0; t < nt; t++) {
    const i = t * 9;
    const ux = P[i + 3] - P[i], uy = P[i + 4] - P[i + 1], uz = P[i + 5] - P[i + 2];
    const vx = P[i + 6] - P[i], vy = P[i + 7] - P[i + 1], vz = P[i + 8] - P[i + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    const len = Math.sqrt(cx * cx + cy * cy + cz * cz);
    if (len < 1e-10) continue;
    const area = len / 2;
    tArea[t] = area;
    const ny = (NN[i + 1] + NN[i + 4] + NN[i + 7]) / 3;
    if (ny > 0.3) {
      up.push(t);
      if (area > 0.0015) for (let k = 0; k < 9; k += 3) { rawX.push(P[i + k]); rawZ.push(P[i + k + 2]); }
    } else if (ny < -0.3) dn.push(t);
    if (ny < 0.5 && ny > -0.5) vert.push(t, area, (P[i + 1] + P[i + 4] + P[i + 7]) / 3);
  }
  const detailTris = nt;
  let best = null;
  for (let a = 0; a < ATTEMPTS.length; a++) {
    const r = attempt(ATTEMPTS[a], P, C, E, tArea, up, dn, vert, rawX.slice(), rawZ.slice(), minX, minY, minZ, maxX, maxY, maxZ);
    best = r;
    if (r.lod.triCount <= Math.max(36, detailTris * 0.28)) break;
  }
  const o = best.lod, s = best.shadow;
  const count = o.p.length / 3;
  const lod = count ? {
    pos: new Float32Array(o.p), n: new Int8Array(o.n), c: new Uint8Array(o.c), e: new Uint8Array(o.e), count,
    box: [minX, minY, minZ, maxX, maxY, maxZ],
  } : null;
  return { lod, shadow: s.length ? new Float32Array(s) : null, tris: count / 3, detailTris };
}

function attempt(A, P, C, E, tArea, up, dn, vert, rawX, rawZ, minX, minY, minZ, maxX, maxY, maxZ) {
  const xs = breakpoints(rawX, minX, maxX, A.eps, A.uniform), zs = breakpoints(rawZ, minZ, maxZ, A.eps, A.uniform);
  const nx = xs.length - 1, nz = zs.length - 1, ncell = nx * nz;
  const cxs = new Float64Array(nx), czs = new Float64Array(nz);
  for (let i = 0; i < nx; i++) cxs[i] = (xs[i] + xs[i + 1]) / 2;
  for (let j = 0; j < nz; j++) czs[j] = (zs[j] + zs[j + 1]) / 2;
  // vertical ray hits at cell centres
  const head = new Int32Array(ncell).fill(-1), next = [], hy = [], hd = [], ht = [];
  const raster = (list, dir) => {
    for (const t of list) {
      const i = t * 9;
      const ax = P[i], ay = P[i + 1], az = P[i + 2], bx = P[i + 3], by = P[i + 4], bz = P[i + 5], qx = P[i + 6], qy = P[i + 7], qz = P[i + 8];
      const x0 = Math.min(ax, bx, qx), x1 = Math.max(ax, bx, qx), z0 = Math.min(az, bz, qz), z1 = Math.max(az, bz, qz);
      const i0 = lowerBound(cxs, x0 - 1e-6), i1 = lowerBound(cxs, x1 + 1e-6) - 1;
      if (i0 > i1) continue;
      const j0 = lowerBound(czs, z0 - 1e-6), j1 = lowerBound(czs, z1 + 1e-6) - 1;
      if (j0 > j1) continue;
      const ux = bx - ax, uz = bz - az, vx = qx - ax, vz = qz - az;
      const den = ux * vz - vx * uz;
      if (den > -1e-12 && den < 1e-12) continue;
      const inv = 1 / den;
      for (let j = j0; j <= j1; j++) {
        const wz = czs[j] - az;
        for (let ii = i0; ii <= i1; ii++) {
          const wx = cxs[ii] - ax;
          const s = (wx * vz - vx * wz) * inv, r = (ux * wz - wx * uz) * inv;
          if (s < -1e-6 || r < -1e-6 || s + r > 1 + 1e-6) continue;
          const c = j * nx + ii;
          next.push(head[c]); head[c] = hy.length; hy.push(ay + s * (by - ay) + r * (qy - ay)); hd.push(dir); ht.push(t);
        }
      }
    }
  };
  raster(up, 1); raster(dn, -1);
  const cTop = new Float64Array(ncell), cBot = new Float64Array(ncell), cTri = new Int32Array(ncell).fill(-1);
  const H = [];
  for (let c = 0; c < ncell; c++) {
    H.length = 0;
    for (let h = head[c]; h >= 0; h = next[h]) H.push(h);
    if (!H.length) continue;
    H.sort((a, b) => hy[b] - hy[a]);
    let depth = 0, top = 0, tri = -1, lastY = Infinity, lastD = 0;
    const spans = [];
    for (const h of H) {
      const y = hy[h], d = hd[h];
      if (d === lastD && lastY - y < 2e-4) continue; // shared edge / duplicated face
      lastY = y; lastD = d;
      if (d > 0) { if (depth === 0) { top = y; tri = ht[h]; } depth++; }
      else if (depth > 0) { depth--; if (depth === 0) spans.push([top, y, tri]); }
    }
    if (depth > 0) spans.push([top, minY, tri]);
    if (!spans.length) continue;
    const s0 = spans[0];
    for (let k = 1; k < spans.length; k++) { if (s0[1] - spans[k][0] < 0.05) s0[1] = Math.min(s0[1], spans[k][1]); else break; }
    // surface colour: the largest up-facing triangle within a few mm of the top (roof, not the helipad marking on it)
    let bestA = tArea[s0[2]];
    for (const h of H) {
      if (hd[h] > 0 && hy[h] > s0[0] - 0.015 && hy[h] <= s0[0] + 1e-6 && tArea[ht[h]] > bestA * 2) { bestA = tArea[ht[h]]; s0[2] = ht[h]; }
    }
    const hq = A.hq;
    cTop[c] = Math.round(s0[0] / hq) * hq; cBot[c] = s0[1] <= minY + 0.02 ? minY : Math.round(s0[1] / hq) * hq; cTri[c] = s0[2];
    if (cTop[c] <= cBot[c]) cTop[c] = cBot[c] + Math.min(0.01, hq);
  }
  // cell surface keys
  const cq = A.cq;
  const cCol = new Int32Array(ncell), cEm = new Int32Array(ncell);
  for (let c = 0; c < ncell; c++) {
    const t = cTri[c]; if (t < 0) continue;
    const ci = t * 9, ei = t * 12;
    const r = linToSrgbByte(C[ci]) >> cq, gg = linToSrgbByte(C[ci + 1]) >> cq, b = linToSrgbByte(C[ci + 2]) >> cq;
    cCol[c] = (r << 16) | (gg << 8) | b;
    cEm[c] = ((unitByte(E[ei]) >> cq) << 24 | (unitByte(E[ei + 1]) >> cq) << 16 | (unitByte(E[ei + 2]) >> cq) << 8 | Math.round(E[ei + 3])) | 0;
  }
  // wall bands from vertical triangles
  const band = A.band, nb = Math.max(1, Math.ceil((maxY - minY) / band + 1e-6));
  const bA = new Float64Array(nb), bC = new Float64Array(nb * 3), bEN = new Float64Array(nb * 3), bEA = new Float64Array(nb * 3), bG = new Float64Array(nb * 3);
  const bAN = new Float64Array(nb), bAA = new Float64Array(nb), bGl = new Float64Array(nb), bMe = new Float64Array(nb);
  for (let k = 0; k < vert.length; k += 3) {
    const t = vert[k], ar = vert[k + 1];
    const b = Math.min(nb - 1, Math.max(0, Math.floor((vert[k + 2] - minY) / band)));
    const ci = t * 9, ei = t * 12;
    bA[b] += ar;
    const ea = E[ei + 3], surf = Math.floor(ea / 2 + 0.001), alw = ea - surf * 2 > 0.5;
    if (surf === 1) { bGl[b] += ar; bG[b * 3] += C[ci] * ar; bG[b * 3 + 1] += C[ci + 1] * ar; bG[b * 3 + 2] += C[ci + 2] * ar; }
    else { if (surf === 2) bMe[b] += ar; bC[b * 3] += C[ci] * ar; bC[b * 3 + 1] += C[ci + 1] * ar; bC[b * 3 + 2] += C[ci + 2] * ar; }
    if (E[ei] + E[ei + 1] + E[ei + 2] > 0.003) {
      if (alw) { bAA[b] += ar; bEA[b * 3] += E[ei] * ar; bEA[b * 3 + 1] += E[ei + 1] * ar; bEA[b * 3 + 2] += E[ei + 2] * ar; }
      else { bAN[b] += ar; bEN[b * 3] += E[ei] * ar; bEN[b * 3 + 1] += E[ei + 1] * ar; bEN[b * 3 + 2] += E[ei + 2] * ar; }
    }
  }
  const bandCol = [], bandEm = [];
  let lastGood = -1;
  for (let b = 0; b < nb; b++) {
    if (bA[b] > 1e-6) {
      const ar = bA[b], ga = bGl[b], gf = ga / ar;
      // glass panes read much lighter than their base colour (sky / env reflections) but a block wall is not a
      // mirror: mostly-glass bands stay glass, mixed facades become matte with the glass share lightened
      const surf = gf > 0.45 ? 1 : bMe[b] > ar * 0.5 ? 2 : 0;
      const gk = surf === 1 ? 1.15 : 1.6;
      const col = [0, 1, 2].map(q => (bC[b * 3 + q] + (ga > 0 ? bG[b * 3 + q] * gk : 0)) / ar);
      bandCol[b] = [linToSrgbByte(col[0]), linToSrgbByte(col[1]), linToSrgbByte(col[2])];
      let er = 0, eg = 0, eb = 0, alw = 0;
      if (bAA[b] > bAN[b] * 0.6 && bAA[b] > 0) { alw = 1; er = bEA[b * 3] / ar; eg = bEA[b * 3 + 1] / ar; eb = bEA[b * 3 + 2] / ar; }
      else if (bAN[b] > 0) {
        // window glow spread over the wall. Real windows are partly hidden by frames / recesses, so the visible
        // share is well below the area share (0.42 with the LOD shader's night albedo dimming matches the detail render's mean night luminance); floors get a
        // deterministic brightness jitter so a far facade still reads as individually lit storeys
        const hsh = Math.sin((b + 1) * 12.9898 + bA[b] * 78.233) * 43758.5453, jit = 0.45 + 1.1 * (hsh - Math.floor(hsh));
        const k = 0.42 * jit / ar; er = bEN[b * 3] * k; eg = bEN[b * 3 + 1] * k; eb = bEN[b * 3 + 2] * k;
      }
      // per-band jitter of the low bits keeps the shader's turn-on hash different floor to floor
      const j = (b * 37) & 3;
      bandEm[b] = er + eg + eb > 0.002 ? [Math.min(255, unitByte(er) + j), unitByte(eg), unitByte(eb), alw + 2 * surf] : [0, 0, 0, 2 * surf];
      lastGood = b;
    } else bandCol[b] = null;
  }
  // fill empty bands from neighbours
  for (let b = 0; b < nb; b++) if (!bandCol[b]) {
    let k = 1; let src = -1;
    while (src < 0 && k < nb) { if (b - k >= 0 && bandCol[b - k]) src = b - k; else if (b + k < nb && bandCol[b + k]) src = b + k; k++; }
    if (src >= 0) { bandCol[b] = bandCol[src]; bandEm[b] = bandEm[src]; }
    else { bandCol[b] = [200, 196, 188]; bandEm[b] = [0, 0, 0, 0]; }
  }
  // greedy rectangles
  const o = new Out(), sh = [];
  const used = new Uint8Array(ncell);
  const same = (a, b) => cTri[b] >= 0 && !used[b] && Math.abs(cTop[a] - cTop[b]) < 1e-6 && Math.abs(cBot[a] - cBot[b]) < 1e-6 && cCol[a] === cCol[b] && cEm[a] === cEm[b];
  const solid = (i, j) => (i < 0 || j < 0 || i >= nx || j >= nz) ? -1 : (cTri[j * nx + i] >= 0 ? j * nx + i : -1);
  const BB = minY;
  const wallPieces = (x0, z0, x1, z1, y0, y1, nX, nZ, cast) => {
    // shadow: one quad for the whole wall
    if (cast) quadP(sh, [x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], nX, 0, nZ);
    // visual: split at band boundaries, merging equal neighbours
    let ya = y0;
    while (ya < y1 - 1e-4) {
      const b = Math.min(nb - 1, Math.max(0, Math.floor((ya - BB) / band + 1e-6)));
      let yb = Math.min(y1, BB + (b + 1) * band);
      const col = bandCol[b], em = bandEm[b];
      // extend through following bands with identical attributes
      let b2 = b + 1;
      while (yb < y1 - 1e-4 && b2 < nb && bandCol[b2] === col) { yb = Math.min(y1, BB + (b2 + 1) * band); b2++; }
      o.quad([x0, ya, z0], [x1, ya, z1], [x1, yb, z1], [x0, yb, z0], nX, 0, nZ, col, em);
      ya = yb;
    }
  };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const c = j * nx + i;
    if (cTri[c] < 0 || used[c]) continue;
    let i2 = i; while (i2 + 1 < nx && same(c, j * nx + i2 + 1)) i2++;
    let j2 = j;
    for (;;) {
      if (j2 + 1 >= nz) break;
      let ok = true; for (let q = i; q <= i2; q++) if (!same(c, (j2 + 1) * nx + q)) { ok = false; break; }
      if (!ok) break; j2++;
    }
    for (let jj = j; jj <= j2; jj++) for (let ii = i; ii <= i2; ii++) used[jj * nx + ii] = 1;
    const x0 = xs[i], x1 = xs[i2 + 1], z0 = zs[j], z1 = zs[j2 + 1], top = cTop[c], bot = cBot[c];
    const t = cTri[c], ci = t * 9, ei = t * 12;
    const col = [linToSrgbByte(C[ci]), linToSrgbByte(C[ci + 1]), linToSrgbByte(C[ci + 2])];
    const em = [unitByte(E[ei]), unitByte(E[ei + 1]), unitByte(E[ei + 2]), Math.round(E[ei + 3])];
    o.quad([x0, top, z0], [x0, top, z1], [x1, top, z1], [x1, top, z0], 0, 1, 0, col, em);
    const floating = bot > minY + 0.03;
    if (floating) {
      const dcol = [col[0] >> 1, col[1] >> 1, col[2] >> 1];
      o.quad([x0, bot, z0], [x1, bot, z0], [x1, bot, z1], [x0, bot, z1], 0, -1, 0, dcol, [0, 0, 0, 0]);
      if (top - minY > 0.06) quadP(sh, [x0, bot, z0], [x1, bot, z0], [x1, bot, z1], [x0, bot, z1], 0, -1, 0);
    }
    // walls along the 4 sides; neighbour solid range decides how much is exposed
    const side = (count, cellAt, edge) => {
      let runStart = 0, runLo = null, runHi = null;
      const flush = (endIdx) => { if (runLo !== null && runHi - runLo > 0.02) edge(runStart, endIdx, runLo, runHi); };
      for (let q = 0; q < count; q++) {
        const nc = cellAt(q);
        let lo = bot;
        if (nc >= 0 && cBot[nc] <= bot + 0.01) lo = Math.max(bot, cTop[nc]);
        const hi = top;
        const lo2 = lo >= hi - 0.02 ? null : lo;
        if (lo2 !== runLo) { flush(q); runStart = q; runLo = lo2; runHi = hi; }
      }
      flush(count);
    };
    const exposed = top - minY > 0.06;
    // -z side (z = z0)
    side(i2 - i + 1, (q) => solid(i + q, j - 1), (a, b, lo, hi) => {
      wallPieces(xs[i + a], z0, xs[i + b], z0, lo, hi, 0, -1, exposed);
    });
    side(i2 - i + 1, (q) => solid(i + q, j2 + 1), (a, b, lo, hi) => {
      wallPieces(xs[i + a], z1, xs[i + b], z1, lo, hi, 0, 1, exposed);
    });
    side(j2 - j + 1, (q) => solid(i - 1, j + q), (a, b, lo, hi) => {
      wallPieces(x0, zs[j + a], x0, zs[j + b], lo, hi, -1, 0, exposed);
    });
    side(j2 - j + 1, (q) => solid(i2 + 1, j + q), (a, b, lo, hi) => {
      wallPieces(x1, zs[j + a], x1, zs[j + b], lo, hi, 1, 0, exposed);
    });
  }
  return { lod: o, shadow: sh };
}

// Hand-made far LOD from axis-aligned up-facing rectangles: [x0, z0, x1, z1, y, srgbHex, emissiveHex|null].
// Used for flat tiles (roads) where the block analyzer would merge kerb, asphalt and markings into one top.
export function flatLod(rects, box) {
  const o = new Out(), c = new THREE.Color();
  for (const [x0, z0, x1, z1, y, col, em] of rects) {
    const rgb = [(col >> 16) & 255, (col >> 8) & 255, col & 255];
    let e = [0, 0, 0, 0];
    if (em != null) { c.set(em); e = [unitByte(c.r), unitByte(c.g), unitByte(c.b), 0]; }
    o.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], 0, 1, 0, rgb, e);
  }
  const count = o.p.length / 3;
  const lod = { pos: new Float32Array(o.p), n: new Int8Array(o.n), c: new Uint8Array(o.c), e: new Uint8Array(o.e), count, box };
  return { lod, shadow: null, tris: count / 3, detailTris: 0 };
}
