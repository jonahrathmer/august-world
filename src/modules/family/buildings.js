// Family module — family-friendly buildings: catalog entries, procedural models, carousel extra.
// Registered at import time (before the game boots) as required by catalog.registerBuilding.
import * as THREE from 'three';
import { registerBuilding } from '../../core/catalog.js';
import { MODELS } from '../../render/models.js';
import { EXTRAS } from '../../render/cityMesh.js';
import { GB } from '../../render/geo.js';

export const PLAYGROUND = registerBuilding({
  id: 'playground', name: 'Playground', cat: 'fun', icon: '🛝', size: [1, 1], cost: 250, upkeep: 5, model: 'fam_playground',
  fx: { service: 'fun', radius: 4, landValue: 7, rDemand: 1 },
  desc: 'Slides, swings and zero safety-permit paperwork. Young families move in nearby.',
});
export const KINDERGARTEN = registerBuilding({
  id: 'kindergarten', name: 'Little Liberty Kindergarten', cat: 'services', icon: '🧸', size: [2, 2], cost: 1400, upkeep: 40, model: 'fam_kindergarten',
  fx: { service: 'education', radius: 11, jobs: 15, happiness: 1, rDemand: 3, landValue: 6 },
  desc: 'Montessori meets Muay Thai. First lesson: "what is a tax?" Unlocks when the Royal Heir is born.',
  familyLocked: true,
});
export const FAMILY_PARK = registerBuilding({
  id: 'family_park', name: "Heir's Park", cat: 'fun', icon: '🎠', size: [2, 2], cost: 2000, upkeep: 25, unique: true, model: 'fam_park',
  fx: { service: 'fun', radius: 10, landValue: 18, happiness: 2, tourism: 10 },
  desc: 'A carousel, a golden family statue and a name plate reserved for a future heir. No pressure, Angelina.',
});

// ---------------------------------------------------------------- helpers
// tilted box (GB only supports yaw), uses GB's internal _add so it merges like everything else
function tiltBox(g, cx, cy, cz, sx, sy, sz, rx, ry, rz, color, emissive = null) {
  const geo = new THREE.BoxGeometry(sx, sy, sz);
  geo.rotateX(rx); geo.rotateZ(rz); geo.rotateY(ry);
  geo.translate(cx, cy, cz);
  return g._add(geo, color, emissive);
}
function arc(g, cx, cy, cz, r, tube, color, ry = 0) {
  const geo = new THREE.TorusGeometry(r, tube, 5, 18, Math.PI);
  geo.rotateY(ry); geo.translate(cx, cy, cz);
  return g._add(geo, color);
}
function tree(g, x, z, s = 1, col = 0x4caf3f) {
  g.cyl(x, 0, z, 0.02 * s, 0.03 * s, 0.32 * s, 5, 0x8a6a42);
  g.sphere(x, 0.38 * s, z, 0.14 * s, col, null, 0, 7, 5);
  g.sphere(x + 0.05 * s, 0.46 * s, z - 0.03 * s, 0.1 * s, col, null, 0, 7, 5);
}
function lamp(g, x, z) {
  g.cyl(x, 0, z, 0.008, 0.01, 0.26, 4, 0x2b2b2b);
  g.sphere(x, 0.27, z, 0.022, 0xfff6d8, 0xffe3a0);
}
const KID_COLORS = [0xff4d4d, 0xffc93c, 0x3d9be9, 0x4cd964, 0xb36bff, 0xff8a3d];

// ---------------------------------------------------------------- playground 1x1
MODELS.fam_playground = (g, b) => {
  const v = b.variant || 1;
  g.flat(0.5, 0.004, 0.5, 0.96, 0.96, 0x7cc576);
  g.box(0.5, 0, 0.5, 0.86, 0.012, 0.86, 0xf0d9a8);              // sand / soft surface
  g.box(0.32, 0.006, 0.3, 0.42, 0.01, 0.38, 0xff9a62);          // rubber tiles under tower
  // --- slide tower
  const tx = 0.24, tz = 0.28, ts = 0.16, th = 0.24;
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(tx + dx * ts / 2, 0, tz + dz * ts / 2, 0.022, th + 0.14, 0.022, 0xf5f5f5);
  g.box(tx, th, tz, ts + 0.03, 0.025, ts + 0.03, 0x3d9be9);
  g.box(tx, th + 0.025, tz - ts / 2, ts, 0.05, 0.01, 0xffc93c);  // railing
  g.pyramid(tx, th + 0.14, tz, ts + 0.08, ts + 0.08, 0.1, KID_COLORS[v % KID_COLORS.length]);
  // ladder (behind the tower, -x side)
  for (let k = 0; k < 4; k++) g.box(tx - ts / 2 - 0.02, 0.04 + k * 0.055, tz, 0.012, 0.012, 0.11, 0xffc93c);
  g.box(tx - ts / 2 - 0.02, 0, tz - 0.055, 0.012, th, 0.012, 0xffc93c);
  g.box(tx - ts / 2 - 0.02, 0, tz + 0.055, 0.012, th, 0.012, 0xffc93c);
  // the slide itself (tilted chute going +x)
  const L = 0.4, ang = Math.atan2(th - 0.02, 0.32);
  const cx = tx + ts / 2 + Math.cos(ang) * L / 2 - 0.01, cy = th - Math.sin(ang) * L / 2 + 0.012;
  tiltBox(g, cx, cy, tz, L, 0.014, 0.11, 0, 0, -ang, 0xff4d4d);
  tiltBox(g, cx, cy + 0.02, tz - 0.055, L, 0.035, 0.012, 0, 0, -ang, 0xd93636);
  tiltBox(g, cx, cy + 0.02, tz + 0.055, L, 0.035, 0.012, 0, 0, -ang, 0xd93636);
  // --- swing set along x at z=0.76
  const z0 = 0.76;
  for (const x of [0.36, 0.88]) {
    tiltBox(g, x, 0.18, z0 - 0.06, 0.022, 0.38, 0.022, 0.32, 0, 0, 0xe94e77);
    tiltBox(g, x, 0.18, z0 + 0.06, 0.022, 0.38, 0.022, -0.32, 0, 0, 0xe94e77);
  }
  g.box(0.62, 0.35, z0, 0.56, 0.022, 0.022, 0xe94e77);
  for (const [x, col] of [[0.52, 0xffc93c], [0.72, 0x4cd964]]) {
    g.box(x - 0.035, 0.1, z0, 0.006, 0.25, 0.006, 0x666666);
    g.box(x + 0.035, 0.1, z0, 0.006, 0.25, 0.006, 0x666666);
    g.box(x, 0.09, z0, 0.1, 0.014, 0.05, col);
  }
  // --- sandbox + bucket
  g.box(0.14, 0, 0.78, 0.2, 0.035, 0.2, 0xb5844f);
  g.box(0.14, 0.01, 0.78, 0.16, 0.03, 0.16, 0xf5dfa8);
  g.cyl(0.11, 0.03, 0.76, 0.022, 0.017, 0.04, 6, 0xff4d4d);
  g.sphere(0.18, 0.05, 0.82, 0.022, 0x3d9be9);
  // --- spring rider (little horse / elephant)
  g.cyl(0.78, 0, 0.3, 0.012, 0.012, 0.08, 5, 0x888888);
  g.box(0.78, 0.08, 0.3, 0.12, 0.06, 0.05, 0x4cd964);
  g.sphere(0.84, 0.14, 0.3, 0.035, 0x4cd964);
  // bench + tree
  g.box(0.86, 0, 0.55, 0.06, 0.05, 0.18, 0x8a5a33);
  tree(g, 0.9, 0.1, 0.75);
};

// ---------------------------------------------------------------- kindergarten 2x2
MODELS.fam_kindergarten = (g) => {
  g.flat(1, 0.004, 1, 1.96, 1.96, 0x86cf6a);
  // colourful fence
  for (let k = 0; k <= 12; k++) {
    const t = 0.06 + k * (1.88 / 12);
    const c = KID_COLORS[k % KID_COLORS.length];
    g.box(t, 0, 0.05, 0.035, 0.1, 0.02, c); g.box(0.05, 0, t, 0.02, 0.1, 0.035, c);
    g.box(1.95, 0, t, 0.02, 0.1, 0.035, c);
    if (t < 0.75 || t > 1.25) g.box(t, 0, 1.95, 0.035, 0.1, 0.02, c);
  }
  g.box(1, 0.07, 0.05, 1.9, 0.012, 0.01, 0xffffff);
  // main building (sections in different colours)
  const secs = [[0.42, 0xffd35c, 0xff4d4d], [0.86, 0xff9e7a, 0x3d9be9], [1.3, 0x8fd3ff, 0x4cd964]];
  for (const [x, wall, roof] of secs) {
    g.box(x, 0, 0.62, 0.44, 0.36, 0.78, wall);
    g.gable(x, 0.36, 0.62, 0.86, 0.48, 0.22, roof, Math.PI / 2);
    // windows with white frames (front)
    g.quad(x, 0.21, 1.012, 0.15, 0.15, 0, 1, 0xffffff);
    g.quad(x, 0.21, 1.016, 0.11, 0.11, 0, 1, 0x3a6d8a, 0xffe2a0);
  }
  // little tower with sun clock
  g.box(1.66, 0, 0.5, 0.36, 0.62, 0.36, 0xfff4e0);
  g.pyramid(1.66, 0.62, 0.5, 0.44, 0.44, 0.3, 0xb36bff);
  g.quad(1.66, 0.45, 0.685, 0.2, 0.2, 0, 1, 0xffc93c, 0xffd36a);
  g.quad(1.66, 0.45, 0.6875, 0.06, 0.06, 0, 1, 0xff8a3d);
  // entrance + rainbow arch over the gate
  g.box(0.86, 0, 1.03, 0.2, 0.26, 0.04, 0xff4d4d);
  g.quad(0.86, 0.11, 1.052, 0.12, 0.2, 0, 1, 0x6b3f22);
  const rb = [0xff4d4d, 0xff9a3d, 0xffd35c, 0x4cd964, 0x3d9be9, 0x8a5cff];
  rb.forEach((c, k) => arc(g, 1.0, 0.0, 1.95, 0.32 - k * 0.032, 0.016, c));
  // giant ABC blocks
  const blk = [[1.45, 0, 1.5, 0xff4d4d], [1.62, 0, 1.5, 0x3d9be9], [1.535, 0.15, 1.5, 0xffc93c]];
  for (const [x, y, z, c] of blk) { g.box(x, y, z, 0.15, 0.15, 0.15, c); g.box(x, y + 0.04, z + 0.076, 0.07, 0.07, 0.002, 0xffffff); }
  // mini slide + sandbox in the yard
  g.box(0.35, 0, 1.45, 0.4, 0.03, 0.4, 0xf2d7a0);
  g.box(0.35, 0.015, 1.45, 0.32, 0.02, 0.32, 0xf9e7bf);
  g.box(0.2, 0, 1.68, 0.1, 0.16, 0.1, 0xffc93c);
  tiltBox(g, 0.35, 0.09, 1.68, 0.3, 0.014, 0.08, 0, 0, -0.5, 0xff4d4d);
  // balloons
  for (const [x, z, c] of [[0.12, 1.12, 0xff4d4d], [0.18, 1.08, 0x3d9be9], [0.14, 1.02, 0xffc93c]]) { g.box(x, 0, z, 0.004, 0.42, 0.004, 0xdddddd); g.sphere(x, 0.46, z, 0.045, c, c); }
  tree(g, 1.78, 1.78, 0.9); tree(g, 0.15, 0.3, 0.8, 0x5cbf4a);
};

// ---------------------------------------------------------------- Heir's Park 2x2
const CAR = { x: 1.4, z: 0.56 };   // carousel position (footprint local, unrotated)
MODELS.fam_park = (g) => {
  g.flat(1, 0.004, 1, 1.96, 1.96, 0x6cc457);
  // paths: ring + spokes
  g.cyl(1, 0, 1, 0.62, 0.62, 0.008, 28, 0xe7d8b4);
  g.cyl(1, 0, 1, 0.46, 0.46, 0.012, 28, 0x72c95c);
  g.box(1, 0, 1.6, 0.16, 0.01, 0.75, 0xe7d8b4); g.box(0.4, 0, 1, 0.75, 0.01, 0.16, 0xe7d8b4);
  // flower beds inside ring
  for (let k = 0; k < 10; k++) {
    const a = k / 10 * Math.PI * 2; const c = [0xff4d6d, 0xffd35c, 0xffffff, 0xb36bff, 0xff8a3d][k % 5];
    g.sphere(1 + Math.cos(a) * 0.38, 0.03, 1 + Math.sin(a) * 0.38, 0.04, c, null, 0, 6, 4);
  }
  // statue of the First Family (gold) on a pedestal
  g.cyl(1, 0, 1, 0.2, 0.22, 0.06, 16, 0xd8d2c4);
  g.box(1, 0.06, 1, 0.22, 0.14, 0.16, 0xece6d8);
  const gold = 0xe8b931;
  const fig = (x, z, s) => {
    g.cyl(x, 0.2, z, 0.022 * s, 0.035 * s, 0.13 * s, 7, gold, 0x6a4a00);
    g.sphere(x, 0.2 + 0.16 * s, z, 0.03 * s, gold, 0x6a4a00, 0, 8, 6);
    g.box(x, 0.2, z, 0.012 * s, 0.07 * s, 0.03 * s, gold);
  };
  fig(0.93, 1, 1.25); fig(1.07, 1, 1.15); fig(1, 1.02, 0.7);
  g.box(1, 0.2 + 0.105, 1, 0.14, 0.012, 0.012, gold);   // linked arms
  g.sphere(0.93, 0.2 + 0.32, 1, 0.018, 0xffe9a0, 0xffd76a, 1); // crown spark
  // carousel base (rotating part is an EXTRA)
  g.cyl(CAR.x, 0, CAR.z, 0.33, 0.35, 0.05, 20, 0xf3ece0);
  g.cyl(CAR.x, 0.05, CAR.z, 0.3, 0.3, 0.01, 20, 0xd94f6b);
  // pond with ducks
  g.cyl(0.45, 0, 1.5, 0.28, 0.3, 0.02, 18, 0xbfb59c);
  g.cyl(0.45, 0.02, 1.5, 0.25, 0.25, 0.004, 18, 0x48c9e8, 0x1a6a9a);
  for (const [x, z] of [[0.38, 1.45], [0.52, 1.58]]) { g.sphere(x, 0.04, z, 0.025, 0xffe14d); g.sphere(x + 0.02, 0.065, z, 0.014, 0xffe14d); }
  // trees, lamps, benches
  tree(g, 0.25, 0.25, 1.1); tree(g, 1.78, 1.75, 1.15, 0x3f9f3f); tree(g, 1.3, 1.82, 0.8, 0x5cbf4a); tree(g, 0.15, 0.7, 0.8);
  for (const [x, z] of [[0.6, 0.6], [1.4, 1.4], [0.6, 1.4], [1.62, 1.0]]) lamp(g, x, z);
  g.box(1, 0, 0.3, 0.26, 0.05, 0.07, 0x8a5a33); g.box(1, 0.05, 0.27, 0.26, 0.06, 0.012, 0x8a5a33);
  // name plaque at the entrance
  g.box(1, 0, 1.92, 0.36, 0.12, 0.04, 0x0e3b2e);
  g.box(1, 0.03, 1.942, 0.3, 0.06, 0.004, gold, 0xb8860b, 0, 1);
};

// rotating carousel canopy + horses, one shared geometry, rendered with the city material
let carGeo = null;
function carouselGeometry() {
  if (carGeo) return carGeo;
  const g = new GB();
  // striped canopy cone: build the cone and colour every other segment
  const cone = new THREE.ConeGeometry(0.36, 0.17, 16, 1, true).toNonIndexed();
  const pos = cone.attributes.position; const n = pos.count;
  const col = new Float32Array(n * 3), em = new Float32Array(n * 4);
  const cA = new THREE.Color(0xe8304a), cB = new THREE.Color(0xfff6ea);
  for (let t = 0; t < n / 3; t++) {
    let ax = 0, az = 0; for (let j = 0; j < 3; j++) { ax += pos.getX(t * 3 + j); az += pos.getZ(t * 3 + j); }
    const seg = Math.floor(((Math.atan2(az, ax) + Math.PI) / (Math.PI * 2)) * 16);
    const c = seg % 2 ? cA : cB;
    for (let j = 0; j < 3; j++) { const i = t * 3 + j; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  }
  cone.translate(0, 0.52, 0);
  cone.setAttribute('color', new THREE.BufferAttribute(col, 3));
  cone.setAttribute('emissive', new THREE.BufferAttribute(em, 4));
  cone.deleteAttribute('uv');
  g.parts.push(cone);
  g.cyl(0, 0.42, 0, 0.36, 0.36, 0.035, 16, 0xffd35c);
  g.cyl(0, 0.05, 0, 0.05, 0.05, 0.4, 8, 0xffd35c);
  g.sphere(0, 0.62, 0, 0.03, 0xffd35c, 0xffd35c, 1);
  // bulbs around the rim
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; g.sphere(Math.cos(a) * 0.36, 0.42, Math.sin(a) * 0.36, 0.014, 0xfff3c0, 0xffd27a, 0, 5, 4); }
  // poles with little horses
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * Math.PI * 2, x = Math.cos(a) * 0.24, z = Math.sin(a) * 0.24;
    g.cyl(x, 0.05, z, 0.006, 0.006, 0.38, 4, 0xe8b931);
    const c = KID_COLORS[k % KID_COLORS.length], h = 0.16 + (k % 2) * 0.04;
    g.box(x, h, z, 0.05, 0.05, 0.12, c, null, -a);
    g.box(x + Math.cos(a + Math.PI / 2) * 0.06, h + 0.04, z - Math.sin(a + Math.PI / 2) * 0.06, 0.035, 0.06, 0.035, c, null, -a);
  }
  carGeo = g.build();
  carGeo.computeBoundingSphere();
  return carGeo;
}
EXTRAS.fam_park = (b, game) => {
  const mat = game.city?.mat; if (!mat) return null;
  const grp = new THREE.Group();
  const mesh = new THREE.Mesh(carouselGeometry(), mat);
  // replicate the model rotation used by cityMesh (rotateY(-rot*PI/2) about the footprint centre)
  const rot = b.w === b.h ? (b.rot || 0) : ((b.rot || 0) & 2);
  const a = -rot * Math.PI / 2, dx = CAR.x - b.w / 2, dz = CAR.z - b.h / 2;
  mesh.position.set(b.w / 2 + dx * Math.cos(a) + dz * Math.sin(a), 0, b.h / 2 - dx * Math.sin(a) + dz * Math.cos(a));
  grp.add(mesh);
  grp.userData.update = (dt) => { if (!game.paused) mesh.rotation.y += dt * 0.9; };
  return grp;
};
