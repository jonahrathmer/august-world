// Life module — procedural low-poly vehicle models (built with the core GB builder so they share the
// city material: vertex colours + emissive bits that glow at night). All models face +X, y=0 is the
// surface they stand on (road top or water line), centred on the origin.
import * as THREE from 'three';
import { GB } from '../../render/geo.js';

const W = 0xffffff;

function tri(gb, a, b, c, color, emissive = null) {
  // double-sided triangle (two windings) added through the GB pipeline
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...b], 3));
  g.computeVertexNormals();
  return gb._add(g, color, emissive);
}

export function carGeo() {
  const g = new GB();
  g.box(0, 0.014, 0, 0.26, 0.045, 0.13, W, null, 0, 0, 3);        // body (instance-tinted, glossy paint)
  g.box(-0.012, 0.059, 0, 0.145, 0.04, 0.118, 0x1c2430, null, 0, 0, 1); // glass house
  g.box(-0.016, 0.098, 0, 0.12, 0.01, 0.11, W, null, 0, 0, 3);    // roof
  for (const sx of [-0.08, 0.08]) for (const sz of [-0.062, 0.062]) g.box(sx, 0, sz, 0.05, 0.03, 0.016, 0x151515);
  for (const sz of [-0.042, 0.042]) {
    g.box(0.131, 0.03, sz, 0.006, 0.014, 0.03, 0xfff6dd, 0xfff2c0);
    g.box(-0.131, 0.034, sz, 0.006, 0.012, 0.03, 0x660000, 0xff1a1a);
  }
  return g.build();
}

export function tuktukGeo() {
  const g = new GB();
  g.box(0.01, 0.012, 0, 0.19, 0.035, 0.11, W);                    // chassis
  g.box(0.075, 0.047, 0, 0.05, 0.035, 0.08, W);                   // nose/cowl
  g.box(-0.035, 0.047, 0, 0.07, 0.03, 0.1, 0x2a1d14);             // bench seat
  for (const [x, z] of [[0.09, 0.045], [0.09, -0.045], [-0.07, 0.05], [-0.07, -0.05]]) g.box(x, 0.047, z, 0.008, 0.07, 0.008, 0x222222);
  g.box(0.005, 0.117, 0, 0.2, 0.014, 0.125, W);                   // canopy (instance colour)
  g.box(0.005, 0.131, 0, 0.17, 0.008, 0.1, 0x111111);
  g.box(0.1, 0, 0, 0.04, 0.03, 0.014, 0x151515);                  // single front wheel
  for (const sz of [-0.05, 0.05]) g.box(-0.06, 0, sz, 0.04, 0.03, 0.014, 0x151515);
  g.box(0.101, 0.052, 0, 0.006, 0.016, 0.02, 0xfff6dd, 0xfff2c0);
  for (const sz of [-0.045, 0.045]) g.box(-0.087, 0.03, sz, 0.006, 0.01, 0.02, 0x660000, 0xff1a1a);
  return g.build();
}

export function scooterGeo() {
  const g = new GB();
  g.box(0, 0.006, 0, 0.11, 0.028, 0.03, W);                       // scooter body
  g.box(0.045, 0.034, 0, 0.012, 0.04, 0.03, 0x333333);            // handlebar stem
  g.box(-0.01, 0.034, 0, 0.035, 0.05, 0.032, 0xf0d0b0);           // rider (skin)
  g.box(-0.012, 0.06, 0, 0.032, 0.035, 0.036, W);                 // rider shirt (instance colour)
  g.box(-0.008, 0.095, 0, 0.026, 0.024, 0.026, 0x1a1a1a);         // helmet
  g.box(0.058, 0.03, 0, 0.005, 0.012, 0.014, 0xfff6dd, 0xfff2c0);
  g.box(-0.057, 0.02, 0, 0.005, 0.01, 0.014, 0x660000, 0xff1a1a);
  return g.build();
}

export function busGeo() {
  const g = new GB();
  g.box(0, 0.016, 0, 0.44, 0.1, 0.14, W, null, 0, 0, 3);
  g.box(0, 0.06, 0.0705, 0.4, 0.035, 0.002, 0x1d2a38, 0xffe8b0);
  g.box(0, 0.06, -0.0705, 0.4, 0.035, 0.002, 0x1d2a38, 0xffe8b0);
  g.box(0.221, 0.05, 0, 0.002, 0.05, 0.12, 0x1d2a38);
  g.box(0, 0.116, 0, 0.42, 0.008, 0.13, 0xdddddd);
  for (const sx of [-0.14, 0.14]) for (const sz of [-0.066, 0.066]) g.box(sx, 0, sz, 0.055, 0.032, 0.016, 0x151515);
  for (const sz of [-0.05, 0.05]) {
    g.box(0.221, 0.03, sz, 0.004, 0.014, 0.025, 0xfff6dd, 0xfff2c0);
    g.box(-0.221, 0.03, sz, 0.004, 0.014, 0.025, 0x660000, 0xff1a1a);
  }
  return g.build();
}

export function truckGeo() {
  const g = new GB();
  g.box(0.14, 0.014, 0, 0.1, 0.085, 0.13, W);                    // cab (instance colour)
  g.box(0.188, 0.06, 0, 0.004, 0.03, 0.11, 0x1c2430);
  g.box(-0.05, 0.02, 0, 0.27, 0.11, 0.135, 0xd9d9d9);            // container
  g.box(-0.05, 0.02, 0.068, 0.25, 0.09, 0.002, 0xc0392b);
  g.box(-0.05, 0.02, -0.068, 0.25, 0.09, 0.002, 0xc0392b);
  for (const sx of [-0.13, -0.05, 0.14]) for (const sz of [-0.062, 0.062]) g.box(sx, 0, sz, 0.045, 0.03, 0.016, 0x151515);
  for (const sz of [-0.045, 0.045]) {
    g.box(0.191, 0.03, sz, 0.004, 0.014, 0.025, 0xfff6dd, 0xfff2c0);
    g.box(-0.186, 0.03, sz, 0.004, 0.012, 0.025, 0x660000, 0xff1a1a);
  }
  return g.build();
}

// ---------------- boats ----------------
export function sailboatGeo() {
  const g = new GB();
  g.box(-0.02, -0.04, 0, 0.4, 0.08, 0.14, W);
  g.box(0.2, -0.04, 0, 0.1, 0.08, 0.1, W, null, Math.PI / 4);
  g.box(-0.02, 0.04, 0, 0.36, 0.012, 0.12, 0xc8a070);            // teak deck
  g.box(-0.08, 0.05, 0, 0.12, 0.04, 0.08, 0xf4f4f4);
  g.cyl(0.04, 0.04, 0, 0.007, 0.009, 0.62, 5, 0xdddddd);
  tri(g, [0.045, 0.1, 0], [0.045, 0.64, 0], [-0.2, 0.1, 0], 0xfdfdf8);
  tri(g, [0.05, 0.1, 0], [0.05, 0.56, 0], [0.22, 0.08, 0], 0xf2efe6);
  g.sphere(0.04, 0.66, 0, 0.012, 0xffffff, 0xffffff);              // masthead light
  return g.build();
}

export function yachtGeo() {
  const g = new GB();
  g.box(-0.02, -0.05, 0, 0.6, 0.1, 0.18, W, null, 0, 0, 3);
  g.box(0.32, -0.05, 0, 0.13, 0.1, 0.13, W, null, Math.PI / 4);
  g.box(-0.04, 0.05, 0, 0.36, 0.07, 0.15, 0xfafafa);
  g.box(-0.04, 0.07, 0, 0.365, 0.025, 0.155, 0x1d2a38, 0xfff0c0);
  g.box(-0.07, 0.12, 0, 0.22, 0.05, 0.12, 0xf2f2f2);
  g.box(-0.07, 0.135, 0, 0.225, 0.02, 0.125, 0x1d2a38, 0xfff0c0);
  g.box(-0.09, 0.17, 0, 0.1, 0.012, 0.1, 0xe8b931);
  g.box(-0.29, 0.0, 0, 0.06, 0.012, 0.16, 0xc8a070);
  return g.build();
}

export function longtailGeo() {
  const g = new GB();
  g.box(0, -0.025, 0, 0.5, 0.05, 0.085, W);                      // wooden hull (instance tint)
  g.box(0.26, -0.01, 0, 0.08, 0.04, 0.05, W, null, Math.PI / 4);
  g.box(0.3, 0.0, 0, 0.06, 0.09, 0.02, W);                       // upswept prow
  g.box(0.32, 0.07, 0, 0.03, 0.03, 0.026, 0xe74c3c);             // garlands
  g.box(0.315, 0.05, 0, 0.026, 0.02, 0.03, 0xf1c40f);
  g.box(0.31, 0.035, 0, 0.024, 0.02, 0.03, 0x3498db);
  for (const x of [-0.08, 0.08]) for (const z of [-0.035, 0.035]) g.box(x, 0.025, z, 0.006, 0.07, 0.006, 0x553311);
  g.box(0, 0.095, 0, 0.22, 0.01, 0.09, 0x1f6f8b);                // canopy
  g.box(-0.26, 0.02, 0, 0.05, 0.04, 0.04, 0x333333);             // engine
  g.box(-0.34, 0.0, 0, 0.14, 0.008, 0.008, 0x444444, null, 0);    // long-tail shaft
  return g.build();
}

export function containerShipGeo(seed = 1) {
  const g = new GB();
  const hull = [0x1f3a5f, 0x7a1f1f, 0x2d4a2b, 0x222222][seed % 4];
  g.box(0, -0.18, 0, 3.0, 0.3, 0.56, hull);
  g.box(1.6, -0.18, 0, 0.4, 0.3, 0.4, hull, null, Math.PI / 4);
  g.box(0, 0.12, 0, 3.0, 0.02, 0.54, 0x8a8a8a);
  g.box(0, -0.18, 0, 3.02, 0.06, 0.57, 0xb03030);                // boot-top red
  const cc = [0xc0392b, 0x2980b9, 0x27ae60, 0xf39c12, 0x8e44ad, 0x16a085, 0xe67e22, 0xecf0f1];
  let s = seed * 7 + 3;
  const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  for (let c = 0; c < 9; c++) for (let row = 0; row < 3; row++) {
    const h = 1 + Math.floor(r() * 3);
    for (let k = 0; k < h; k++) g.box(-0.95 + c * 0.27, 0.14 + k * 0.1, -0.17 + row * 0.17, 0.25, 0.1, 0.16, cc[Math.floor(r() * cc.length)]);
  }
  g.box(-1.28, 0.14, 0, 0.32, 0.5, 0.5, 0xf2f2f2);               // bridge house
  g.box(-1.28, 0.5, 0, 0.33, 0.06, 0.51, 0x1d2a38, 0xffe8b0);
  g.box(-1.28, 0.64, 0, 0.36, 0.03, 0.6, 0xf2f2f2);
  g.cyl(-1.42, 0.64, 0, 0.07, 0.08, 0.25, 8, 0xe8b931);
  g.sphere(1.45, 0.3, 0, 0.03, 0xffffff, 0xffffff, 1);
  g.sphere(-1.28, 0.95, 0, 0.025, 0xff0000, 0xff3030, 1);
  return g.build();
}

export function cruiseShipGeo() {
  const g = new GB();
  g.box(0, -0.25, 0, 4.6, 0.45, 0.9, 0xf5f5f5);
  g.box(2.4, -0.25, 0, 0.6, 0.45, 0.64, 0xf5f5f5, null, Math.PI / 4);
  g.box(0, -0.25, 0, 4.62, 0.1, 0.91, 0x0e3b6e);
  for (let d = 0; d < 5; d++) {
    const len = 3.9 - d * 0.42, y = 0.2 + d * 0.17;
    g.box(-0.2 - d * 0.08, y, 0, len, 0.17, 0.82 - d * 0.06, 0xffffff);
    g.box(-0.2 - d * 0.08, y + 0.05, 0, len + 0.01, 0.06, 0.83 - d * 0.06, 0x16314f, d % 2 ? 0xffe2a0 : 0xbfe4ff);
  }
  g.box(-0.6, 1.05, 0, 0.6, 0.02, 0.42, 0x34c6e0, 0x34c6e0);     // pool deck
  g.cyl(-1.3, 1.05, 0, 0.16, 0.2, 0.42, 10, 0xe8b931);           // August-gold funnel
  g.cyl(-1.3, 1.45, 0, 0.165, 0.165, 0.06, 10, 0x0e3b2e);
  g.sphere(2.1, 0.5, 0, 0.04, 0xffffff, 0xffffff, 1);
  g.sphere(-1.3, 1.6, 0, 0.035, 0xff0000, 0xff3030, 1);
  return g.build();
}

// ---------------- air ----------------
export function planeGeo() {
  const g = new GB();
  g.box(0, 0.06, 0, 0.82, 0.1, 0.1, 0xf7f7f7);                   // fuselage
  g.box(0.43, 0.065, 0, 0.06, 0.08, 0.08, 0xf7f7f7, null, Math.PI / 4);
  g.box(0.36, 0.09, 0, 0.06, 0.03, 0.086, 0x1c2430);              // cockpit glass
  g.box(0.02, 0.06, 0, 0.18, 0.018, 0.86, 0xe8e8e8);             // wings
  g.box(-0.36, 0.07, 0, 0.1, 0.014, 0.3, 0xe8e8e8);              // tailplane
  g.box(-0.37, 0.11, 0, 0.12, 0.16, 0.014, 0xe8b931);            // gold tail fin (August Air)
  g.box(0.0, 0.03, 0.17, 0.14, 0.04, 0.05, 0xcfcfcf);            // engines
  g.box(0.0, 0.03, -0.17, 0.14, 0.04, 0.05, 0xcfcfcf);
  g.box(0, 0.075, 0.0505, 0.6, 0.015, 0.001, 0x0e3b2e);          // cheat line
  g.box(0, 0.075, -0.0505, 0.6, 0.015, 0.001, 0x0e3b2e);
  g.box(0.02, 0.06, 0.435, 0.03, 0.02, 0.01, 0x00aa00, 0x00ff44, 0, 1);  // nav lights
  g.box(0.02, 0.06, -0.435, 0.03, 0.02, 0.01, 0xaa0000, 0xff2020, 0, 1);
  return g.build();
}

export function gullGeo() {
  const g = new GB();
  const wing = (sx, sy, sz, x, z, tilt, color) => {
    const b = new THREE.BoxGeometry(sx, sy, sz); b.translate(x, 0, z); b.rotateX(tilt); g._add(b, color); b.dispose();
  };
  g.box(0, -0.008, 0, 0.06, 0.016, 0.018, 0xffffff);
  wing(0.035, 0.004, 0.09, 0, 0.05, -0.45, 0xf2f2f2);
  wing(0.035, 0.004, 0.09, 0, -0.05, 0.45, 0xf2f2f2);
  wing(0.03, 0.005, 0.02, -0.006, 0.098, -0.45, 0x333333);
  wing(0.03, 0.005, 0.02, -0.006, -0.098, 0.45, 0x333333);
  g.box(0.036, -0.003, 0, 0.012, 0.006, 0.006, 0xf1b40f);
  return g.build();
}

export function rocketGeo() {
  // matches the rocket baked into MODELS.spaceport (which the life module removes so this one can fly)
  const g = new GB();
  g.cyl(0, 0, 0, 0.28, 0.32, 3.2, 16, 0xf4f4f4);
  g.cone(0, 3.2, 0, 0.28, 0.7, 16, 0x222222);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; g.box(Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32, 0.12, 0.5, 0.12, 0x333333); }
  g.box(0, 1.24, 0.29, 0.3, 0.6, 0.01, 0xe8b931);
  g.box(0, 2.6, 0.285, 0.18, 0.18, 0.01, 0x0e3b2e);
  g.box(0, 2.6, -0.285, 0.18, 0.18, 0.01, 0x0e3b2e);
  return g.build();
}

export function personGeo() {
  const g = new GB();
  g.box(0, 0, 0, 0.022, 0.035, 0.016, 0x2b2b3a);                  // legs
  g.box(0, 0.035, 0, 0.026, 0.03, 0.018, W);                     // shirt (instance colour)
  g.box(0, 0.065, 0, 0.016, 0.016, 0.016, 0xe0b08a);              // head
  return g.build();
}
