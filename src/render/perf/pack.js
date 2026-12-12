// Compact vertex layout for merged city chunks (see makeCityMaterial(..., { packed: true }) in geo.js).
//
//   position  Uint16 x4 normalized  (quantized over the chunk's bounding cube; mesh.position + uniform scale restore it)
//   normal    Int8   x4 normalized
//   color     Uint8  x4 normalized  sRGB bytes (decoded per vertex in the shader; alpha = 255)
//   emissive  Uint8  x4 normalized  rgb = linear emissive bytes, a = always + 2 * surf  (0..9)
//
// 20 bytes per vertex instead of 52 (Float32 3+3+3+4). Every attribute has 4 components so D3D11 (ANGLE)
// and Metal can use the buffers directly (no 3-component formats -> no CPU-side vertex conversion).
// Building geometries stay Float32 in the CityMesh cache (modules render them with city.mat); their
// packed copy is computed once per cached geometry and memcpy'd into chunks.

import * as THREE from 'three';

// linear [0,1] -> sRGB byte, 4096-entry table (dark values keep full precision: the table is linear-indexed
// but sRGB bytes are coarse near black, so 1/4095 steps are finer than one output step everywhere)
const LUT = new Uint8Array(4096);
for (let i = 0; i < 4096; i++) {
  const c = i / 4095;
  const s = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  LUT[i] = Math.max(0, Math.min(255, Math.round(s * 255)));
}
export const linToSrgbByte = (v) => LUT[v <= 0 ? 0 : v >= 1 ? 4095 : (v * 4095 + 0.5) | 0];
export const unitByte = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0);
export const snormByte = (v) => (v <= -1 ? -127 : v >= 1 ? 127 : Math.round(v * 127));

// packed normal / color / emissive of a Float32 GB geometry (cached on geometry.userData.pk)
export function packedAttrs(g) {
  let pk = g.userData.pk;
  if (pk) return pk;
  const n = g.attributes.position.count;
  const N = g.attributes.normal.array, C = g.attributes.color.array, E = g.attributes.emissive.array;
  const pn = new Int8Array(n * 4), pc = new Uint8Array(n * 4), pe = new Uint8Array(n * 4);
  for (let i = 0, i3 = 0, i4 = 0; i < n; i++, i3 += 3, i4 += 4) {
    pn[i4] = snormByte(N[i3]); pn[i4 + 1] = snormByte(N[i3 + 1]); pn[i4 + 2] = snormByte(N[i3 + 2]);
    pc[i4] = linToSrgbByte(C[i3]); pc[i4 + 1] = linToSrgbByte(C[i3 + 1]); pc[i4 + 2] = linToSrgbByte(C[i3 + 2]); pc[i4 + 3] = 255;
    pe[i4] = unitByte(E[i4]); pe[i4 + 1] = unitByte(E[i4 + 1]); pe[i4 + 2] = unitByte(E[i4 + 2]);
    pe[i4 + 3] = Math.max(0, Math.min(255, Math.round(E[i4 + 3])));
  }
  pk = g.userData.pk = { n: pn, c: pc, e: pe };
  return pk;
}

// Merge parts [{ pos: Float32Array(xyz), n: Int8Array, c: Uint8Array, e: Uint8Array, count }, ox, oy, oz]
// into one packed BufferGeometry. Returns { geo, min: [x,y,z], size: [x,y,z], scale, bytes } — the caller places
// the mesh at min with uniform scale `scale` (placePacked).
export function mergePacked(parts, freeAfterUpload = true) {
  let n = 0;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (const [p, ox, oy, oz] of parts) {
    n += p.count;
    const b = p.box; // [minx,miny,minz,maxx,maxy,maxz] local
    if (b[0] + ox < x0) x0 = b[0] + ox; if (b[1] + oy < y0) y0 = b[1] + oy; if (b[2] + oz < z0) z0 = b[2] + oz;
    if (b[3] + ox > x1) x1 = b[3] + ox; if (b[4] + oy > y1) y1 = b[4] + oy; if (b[5] + oz > z1) z1 = b[5] + oz;
  }
  if (!n) return null;
  // one scale for all axes: normals are stored in world orientation, and a non-uniform mesh scale would bend
  // slanted normals through the normal matrix (16 m chunk / 65535 -> 0.3 mm steps, plenty)
  const sx = Math.max(x1 - x0, 1e-3), sy = Math.max(y1 - y0, 1e-3), sz = Math.max(z1 - z0, 1e-3);
  const sc = Math.max(sx, sy, sz);
  const kx = 65535 / sc, ky = kx, kz = kx;
  const pos = new Uint16Array(n * 4), nor = new Int8Array(n * 4), col = new Uint8Array(n * 4), em = new Uint8Array(n * 4);
  let o = 0;
  for (const [p, ox, oy, oz] of parts) {
    const c = p.count, P = p.pos;
    const bx = (ox - x0) * kx + 0.5, by = (oy - y0) * ky + 0.5, bz = (oz - z0) * kz + 0.5;
    for (let j = 0, a = 0, b = o * 4; j < c; j++, a += 3, b += 4) {
      pos[b] = P[a] * kx + bx; pos[b + 1] = P[a + 1] * ky + by; pos[b + 2] = P[a + 2] * kz + bz;
    }
    nor.set(p.n, o * 4); col.set(p.c, o * 4); em.set(p.e, o * 4);
    o += c;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 4, true));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  geo.setAttribute('emissive', new THREE.BufferAttribute(em, 4, true));
  // bounds are known from the parts' boxes: set them analytically (no per-vertex pass)
  const bx = sx / sc, by = sy / sc, bz = sz / sc;
  geo.boundingBox = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(bx, by, bz));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(bx / 2, by / 2, bz / 2), Math.hypot(bx, by, bz) / 2);
  if (freeAfterUpload) {
    const free = function () { this.array = null; };
    for (const k of ['position', 'normal', 'color', 'emissive']) geo.attributes[k].onUploadCallback = free;
  }
  return { geo, min: [x0, y0, z0], size: [sx, sy, sz], scale: sc, bytes: n * 20, count: n };
}

// Place a packed chunk mesh (uniform scale, so geometry.boundingSphere maps exactly to world space for
// frustum culling) and remember its world centre / radius for LOD distance tests.
export function placePacked(mesh, m) {
  mesh.position.set(m.min[0], m.min[1], m.min[2]);
  mesh.scale.setScalar(m.scale);
  mesh.updateMatrix(); mesh.updateMatrixWorld(true);
  mesh.userData.center = new THREE.Vector3(m.min[0] + m.size[0] / 2, m.min[1] + m.size[1] / 2, m.min[2] + m.size[2] / 2);
  mesh.userData.radius = Math.hypot(m.size[0], m.size[1], m.size[2]) / 2;
  mesh.userData.bytes = m.bytes;
}
