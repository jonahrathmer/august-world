// Cult of August — placeable worship infrastructure. Registered at import time (before the HUD is built):
// category "Glory to August" + 7 buildings with vertex-coloured MODELS and textured/animated EXTRAS.
import * as THREE from 'three';
import { registerBuilding, registerCategory, BUILDINGS } from '../../core/catalog.js';
import { MODELS } from '../../render/models.js';
import { EXTRAS } from '../../render/cityMesh.js';
import { SURF } from '../../render/geo.js';
import { kit, mount, mesh, cellPlane, glowPoints } from './kit.js';
import { PARTY_POSTER, PARTY_BANNERS } from './art.js';

export const CULT_TYPES = ['august_billboard', 'august_bust', 'burger_august', 'ministry_august', 'august_blimp_hangar', 'temple_of_august', 'mount_augustmore'];
// default unlock populations (the cult script may unlock some earlier: see cult.js)
export const UNLOCK = { ministry_august: 400, august_blimp_hangar: 600, temple_of_august: 700, mount_augustmore: 1000 };

// shared live flags read by EXTRAS (party mode during Augustmonth)
export const CULT_FLAGS = { party: false };

registerCategory({ id: 'august', name: 'Glory to August', icon: '🙇' });

registerBuilding({
  id: 'august_billboard', name: 'Giant August Billboard', cat: 'august', icon: '📢', size: [1, 1], cost: 250, upkeep: 3, model: 'august_billboard',
  fx: { happiness: 0.5, landValue: 3, radius: 3 },
  desc: 'Double-sided, floodlit, 6 metres of pure leadership. Citizens report a 40% increase in feeling seen. Lit all night, because greatness doesn’t sleep.',
});
registerBuilding({
  id: 'august_bust', name: 'Golden Bust of August', cat: 'august', icon: '🗿', size: [1, 1], cost: 400, upkeep: 4, model: 'august_bust',
  fx: { service: 'fun', radius: 4, landValue: 6, happiness: 0.5 },
  desc: 'A pocket-sized golden bust in a tiny park. Glasses included. Pigeons are contractually forbidden.',
});
registerBuilding({
  id: 'burger_august', name: 'McAugust’s', cat: 'august', icon: '🍔', size: [1, 1], cost: 900, upkeep: 0, model: 'burger_august',
  fx: { service: 'fun', radius: 3, income: 120, jobs: 10, cDemand: 2, landValue: 2 },
  desc: 'Home of the Big August: two patties, zero VAT. The golden glasses are visible from the motorway. I’m lovin’ freedom.',
});
registerBuilding({
  id: 'ministry_august', name: 'Ministry of August Appreciation', cat: 'august', icon: '🏛️', size: [2, 2], cost: 4000, upkeep: 90, unlockPop: UNLOCK.ministry_august, unique: true, model: 'ministry_august',
  fx: { jobs: 80, happiness: 2, landValue: 10, radius: 8, tourism: 10 },
  desc: 'Staffed by 400 civil servants whose only job is to compliment August. Ironically, the only bureaucracy he likes.',
});
registerBuilding({
  id: 'august_blimp_hangar', name: 'August Blimp Hangar', cat: 'august', icon: '🎈', size: [3, 2], cost: 3500, upkeep: 40, unlockPop: UNLOCK.august_blimp_hangar, model: 'august_blimp_hangar',
  fx: { tourism: 25, income: 150, jobs: 15, happiness: 1 },
  desc: 'Launches a slow, majestic blimp with August’s face on it. Max altitude: above all criticism. Blimp rides ₳15, tax-free.',
});
registerBuilding({
  id: 'temple_of_august', name: 'Temple of August', cat: 'august', icon: '🕯️', size: [3, 3], cost: 8000, upkeep: 60, unlockPop: UNLOCK.temple_of_august, unique: true, model: 'temple_of_august',
  fx: { happiness: 3, tourism: 40, income: 300, landValue: 15, radius: 10, jobs: 12 },
  desc: 'Definitely not a religion. Citizens just light candles near a giant golden portrait of August for, um, tax reasons. Candle sales: brisk.',
});
registerBuilding({
  id: 'mount_augustmore', name: 'Mount Augustmore', cat: 'august', icon: '⛰️', size: [4, 4], cost: 25000, upkeep: 120, unlockPop: UNLOCK.mount_augustmore, unique: true, model: 'mount_augustmore',
  fx: { tourism: 150, happiness: 4, landValue: 20, radius: 14, income: 800, jobs: 30 },
  desc: 'No suitable mountain? August ordered one. Delivered pre-carved with his face, glasses and all. Four presidents? Amateurs. One August.',
});

// ======================================================================= MODELS (vertex coloured, merged)
const STEEL = 0x3c4249, CONC = 0xbdb8ad, GRASS = 0x6aa84f, GOLD = 0xe8b931, CREAM = 0xf4efe2;

MODELS.august_billboard = (g) => {
  g.box(0.5, 0, 0.5, 0.5, 0.05, 0.22, CONC);
  for (const x of [0.28, 0.72]) g.box(x, 0.05, 0.5, 0.05, 0.62, 0.05, STEEL, null, 0, 0, SURF.METAL);
  g.box(0.5, 0.42, 0.5, 0.46, 0.03, 0.03, STEEL, null, 0, 0, SURF.METAL);
  // catwalk + frame
  g.box(0.5, 0.67, 0.5, 1.0, 0.025, 0.2, STEEL, null, 0, 0, SURF.METAL);
  g.box(0.5, 0.69, 0.5, 1.0, 0.64, 0.06, 0x23272c, null, 0, 0, SURF.METAL);
  // floodlights on arms (always lit)
  for (const x of [0.2, 0.5, 0.8]) for (const s of [-1, 1]) {
    g.box(x, 1.33, 0.5 + s * 0.08, 0.02, 0.02, 0.16, STEEL);
    g.box(x, 1.31, 0.5 + s * 0.17, 0.07, 0.035, 0.04, 0x222222, 0xfff0c0, 0, 1);
  }
};

MODELS.august_bust = (g) => {
  g.flat(0.5, 0.004, 0.5, 0.98, 0.98, GRASS);
  // gravel circle
  g.cyl(0.5, 0, 0.5, 0.33, 0.33, 0.012, 20, 0xd9cdb0);
  // hedges + flowers
  for (const [x, z] of [[0.12, 0.12], [0.88, 0.12], [0.12, 0.88], [0.88, 0.88]]) {
    g.sphere(x, 0.08, z, 0.09, 0x3f7f3a);
    g.sphere(x + (x < 0.5 ? 0.1 : -0.1), 0.05, z, 0.05, [0xff6b8a, 0xffd34d, 0xff8a3d][Math.round(x * 3 + z * 7) % 3]);
  }
  // plinth
  g.box(0.5, 0, 0.5, 0.3, 0.06, 0.3, 0xe7e1d3);
  g.box(0.5, 0.06, 0.5, 0.22, 0.26, 0.22, 0xf2ede2, null, 0, 0, SURF.GLOSS);
  g.box(0.5, 0.32, 0.5, 0.27, 0.04, 0.27, 0xe7e1d3);
  // lamps
  for (const x of [0.2, 0.8]) { g.cyl(x, 0, 0.72, 0.008, 0.01, 0.3, 5, 0x333333); g.sphere(x, 0.31, 0.72, 0.025, 0xfff3d0, 0xffd27a); }
};

MODELS.burger_august = (g) => {
  g.box(0.5, 0, 0.5, 0.98, 0.02, 0.98, 0x9aa0a6);
  // parking stripes
  for (let k = 0; k < 3; k++) g.box(0.2 + k * 0.3, 0.021, 0.88, 0.02, 0.003, 0.16, 0xffffff);
  g.box(0.48, 0.02, 0.4, 0.72, 0.34, 0.5, 0xd6001c);
  g.box(0.48, 0.02, 0.656, 0.62, 0.22, 0.012, 0x2a4f6e, 0xffe3a0, 0, 0, SURF.GLASS);
  g.box(0.48, 0.36, 0.4, 0.8, 0.05, 0.58, 0xffc72c, 0xffc72c, 0, 0, SURF.GLOSS);
  // striped awning (red/white like his shirt)
  g.awning(0.12, 0.84, 0.3, 0.665, 0.1, 0.05, 0xffffff, 0xb85a4a, 7);
  // drive-thru window
  g.box(0.86, 0.02, 0.35, 0.02, 0.16, 0.14, 0x2a4f6e, 0xffe3a0, 0, 0, SURF.GLASS);
  // sign pole
  g.cyl(0.86, 0, 0.82, 0.025, 0.03, 1.15, 8, 0x8a8f96, null, 0, SURF.METAL);
};

MODELS.ministry_august = (g) => {
  // podium & steps
  g.box(1, 0, 1, 1.96, 0.06, 1.96, 0xd8d2c4);
  g.box(1, 0.06, 0.95, 1.8, 0.06, 1.7, 0xe4dfd2);
  g.box(1, 0.12, 0.92, 1.66, 0.06, 1.5, 0xefeadf);
  // main hall
  g.box(1, 0.18, 0.8, 1.5, 0.72, 1.0, CREAM);
  g.windows(1, 0.25, 0.8, 1.5, 1.0, 3, 0.2, { lit: 0xffe0a0, glass: 0x35586e, sides: 11, frame: 0xe8e0cc });
  // portico columns
  for (let k = 0; k < 6; k++) g.cyl(0.36 + k * 0.256, 0.18, 1.55, 0.05, 0.055, 0.68, 10, 0xffffff, null, 0, SURF.GLOSS);
  g.box(1, 0.86, 1.48, 1.5, 0.08, 0.22, 0xf2ede2);
  g.gable(1, 0.94, 1.45, 1.52, 0.34, 0.22, 0xf2ede2, 0);
  // gold dome on drum
  g.cyl(1, 0.9, 0.75, 0.36, 0.38, 0.22, 20, CREAM);
  g.halfSphere(1, 1.12, 0.75, 0.36, GOLD, 0x5a3c00, 20, 10, SURF.METAL);
  g.cyl(1, 1.46, 0.75, 0.02, 0.03, 0.2, 6, GOLD, null, 0, SURF.METAL);
  // flags
  for (const x of [0.12, 1.88]) { g.cyl(x, 0.06, 1.8, 0.012, 0.014, 0.9, 5, 0xdddddd); g.box(x + 0.09, 0.78, 1.8, 0.17, 0.11, 0.01, 0xb3121f); g.box(x + 0.09, 0.81, 1.8, 0.17, 0.035, 0.012, GOLD); }
  // red carpet
  g.box(1, 0.121, 1.78, 0.22, 0.01, 0.4, 0xb3121f);
};

MODELS.august_blimp_hangar = (g) => {
  g.box(1.5, 0, 1, 2.96, 0.03, 1.96, 0x8d9096);
  // runway markings
  for (let k = 0; k < 5; k++) g.box(2.55, 0.032, 0.25 + k * 0.38, 0.06, 0.003, 0.2, 0xffffff);
  g.cyl(2.55, 0.03, 1.0, 0.3, 0.3, 0.004, 24, 0xe8b931);
  // mooring mast
  g.cyl(2.55, 0.03, 1.0, 0.03, 0.05, 1.05, 6, 0xc23b22, null, 0, SURF.METAL);
  g.sphere(2.55, 1.1, 1.0, 0.05, 0xffeeaa, 0xffcc55, 1);
};

MODELS.temple_of_august = (g) => {
  // three tiers
  g.cyl(1.5, 0, 1.5, 1.45, 1.48, 0.12, 32, 0xd8d0bf);
  g.cyl(1.5, 0.12, 1.5, 1.28, 1.3, 0.12, 32, 0xe4dccb);
  g.cyl(1.5, 0.24, 1.5, 1.1, 1.12, 0.1, 32, 0xf1ebdd, null, 0, SURF.GLOSS);
  // front stairs
  g.box(1.5, 0, 2.85, 0.6, 0.12, 0.3, 0xe4dccb); g.box(1.5, 0.12, 2.68, 0.6, 0.12, 0.25, 0xf1ebdd);
  // ring of columns
  const n = 12;
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI * 2; if (Math.abs(Math.sin(a) - 1) < 0.05 && Math.cos(a) > -0.1 && Math.cos(a) < 0.1) continue;
    const x = 1.5 + Math.cos(a) * 0.95, z = 1.5 + Math.sin(a) * 0.95;
    g.cyl(x, 0.34, z, 0.055, 0.065, 1.0, 10, 0xffffff, null, 0, SURF.GLOSS);
    g.box(x, 1.34, z, 0.15, 0.04, 0.15, 0xf2ede2);
  }
  // entablature ring + golden dome
  g.cyl(1.5, 1.38, 1.5, 1.08, 1.08, 0.12, 32, 0xf2ede2);
  g.cyl(1.5, 1.5, 1.5, 1.0, 1.04, 0.05, 32, GOLD, null, 0, SURF.METAL);
  g.halfSphere(1.5, 1.55, 1.5, 0.98, GOLD, 0x4a3000, 28, 12, SURF.METAL);
  g.cyl(1.5, 2.5, 1.5, 0.05, 0.08, 0.3, 8, GOLD, null, 0, SURF.METAL);
  // candle racks (always-lit flames)
  for (let k = 0; k < 10; k++) {
    const a = Math.PI * 0.15 + k / 9 * Math.PI * 0.7; const x = 1.5 + Math.cos(a) * 1.36, z = 1.5 + Math.sin(a) * 1.36;
    g.box(x, 0.12, z, 0.07, 0.04, 0.07, 0xf8f1e3);
    g.box(x, 0.16, z, 0.014, 0.025, 0.014, 0xffc35a, 0xffb040, 0, 1);
  }
};

MODELS.mount_augustmore = (g, b) => {
  const v = b.variant || 1;
  const rnd = (k) => { const x = Math.sin(v * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  // foothills + trees
  g.flat(2, 0.003, 2, 3.98, 3.98, 0x7aa35a);
  g.frustum(2, 0, 1.75, 3.9, 3.3, 3.0, 2.3, 0.5, [0x8f887c, 0x9a9386]);
  // main massif: back part rises higher; the front (z+) is a steep cliff for the carved face
  g.frustum(2, 0.5, 1.6, 3.0, 2.3, 2.2, 1.5, 1.6, [0x948d81, 0xa39c8f]);
  g.frustum(2, 2.1, 1.45, 2.2, 1.5, 1.1, 0.8, 1.1, [0x9d968a, 0xb2ab9e]);
  g.frustum(2, 3.2, 1.35, 1.1, 0.8, 0.35, 0.3, 0.45, [0xe8eef2, 0xffffff]);
  // side ridges / boulders
  for (let k = 0; k < 9; k++) {
    const side = k % 2 ? 1 : -1; const x = 2 + side * (1.2 + rnd(k) * 0.6), z = 0.6 + rnd(k + 9) * 2.6;
    g.ico(x, 0.25 + rnd(k + 3) * 0.6, z, 0.25 + rnd(k + 5) * 0.35, 0x8a8478, 0.9);
  }
  // pine trees at the foot
  for (let k = 0; k < 14; k++) {
    const x = 0.2 + rnd(k + 20) * 3.6, z = rnd(k + 40) < 0.5 ? 0.15 + rnd(k + 60) * 0.3 : 3.55 + rnd(k + 60) * 0.35;
    if (z > 3.4 && x > 1.1 && x < 2.9) continue; // keep the viewing plaza clear
    g.cyl(x, 0, z, 0.02, 0.025, 0.12, 5, 0x5b3d22);
    g.cone(x, 0.1, z, 0.1, 0.3, 6, 0x2f6b3a);
  }
  // viewing plaza
  g.box(2, 0.003, 3.62, 1.7, 0.03, 0.6, 0xe7e1d3);
  for (let k = 0; k < 5; k++) g.box(1.3 + k * 0.35, 0.03, 3.85, 0.02, 0.12, 0.02, 0x333333);
  g.box(2, 0.03, 3.86, 1.5, 0.015, 0.015, 0x333333);
};

// ======================================================================= EXTRAS (textured / animated)
const POSTER_CELLS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11];

EXTRAS.august_billboard = (b) => mount(b, (root) => {
  const k = kit();
  const i0 = POSTER_CELLS[b.variant % POSTER_CELLS.length], i1 = POSTER_CELLS[(b.variant + 5) % POSTER_CELLS.length];
  const W = 0.94, H = W / 1.6;
  const front = mesh(cellPlane('p', i0, W, H), k.poster, 0.5, 1.01, 0.535);
  const back = mesh(cellPlane('p', i1, W, H), k.poster, 0.5, 1.01, 0.465, Math.PI);
  root.add(front, back);
  let party = false;
  return () => {
    if (CULT_FLAGS.party !== party) {
      party = CULT_FLAGS.party;
      front.geometry = cellPlane('p', party ? PARTY_POSTER : i0, W, H);
      back.geometry = cellPlane('p', party ? PARTY_POSTER : i1, W, H);
    }
  };
});

EXTRAS.august_bust = (b) => mount(b, (root) => {
  const k = kit();
  const bust = new THREE.Group(); bust.position.set(0.5, 0.36, 0.5); root.add(bust);
  // shoulders + chest
  const chest = mesh(new THREE.SphereGeometry(0.13, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), k.gold, 0, 0, 0); chest.scale.set(1.25, 0.75, 0.75); bust.add(chest);
  bust.add(mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.08, 10), k.gold, 0, 0.12, 0));
  const head = mesh(new THREE.SphereGeometry(0.085, 18, 14), k.gold, 0, 0.215, 0); head.scale.set(0.92, 1.1, 0.95); bust.add(head);
  const hair = mesh(new THREE.SphereGeometry(0.088, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), k.goldDark, 0, 0.235, -0.008); hair.scale.set(0.96, 0.85, 1.0); hair.rotation.x = -0.15; bust.add(hair);
  const quiff = mesh(new THREE.SphereGeometry(0.05, 10, 6), k.goldDark, 0.012, 0.29, 0.035); quiff.scale.set(1.4, 0.5, 1); bust.add(quiff);
  // the glasses (black, of course)
  const lens = new THREE.TorusGeometry(0.026, 0.0055, 6, 14);
  for (const s of [-1, 1]) { const l = mesh(lens, k.black, s * 0.033, 0.222, 0.079); l.scale.set(1.15, 0.8, 1); bust.add(l); }
  bust.add(mesh(new THREE.BoxGeometry(0.016, 0.006, 0.006), k.black, 0, 0.226, 0.082));
  for (const s of [-1, 1]) { const t = mesh(new THREE.BoxGeometry(0.006, 0.006, 0.08), k.black, s * 0.074, 0.224, 0.04); bust.add(t); }
  // coin medallion on the plinth front
  const med = mesh(new THREE.CircleGeometry(0.075, 24), k.coin, 0.5, 0.2, 0.612); root.add(med);
  return null;
});

EXTRAS.burger_august = (b) => mount(b, (root) => {
  const k = kit();
  const s = 0.42;
  const sign = new THREE.Group(); sign.position.set(0.86, 1.36, 0.82); root.add(sign);
  sign.add(mesh(new THREE.BoxGeometry(s + 0.04, s + 0.04, 0.04), k.steel, 0, 0, 0));
  sign.add(mesh(new THREE.PlaneGeometry(s, s), k.logo, 0, 0, 0.021));
  sign.add(mesh(new THREE.PlaneGeometry(s, s), k.logo, 0, 0, -0.021, Math.PI));
  // golden glasses on the roof ("the golden glasses")
  const gl = new THREE.Group(); gl.position.set(0.48, 0.58, 0.45); root.add(gl);
  const ring = new THREE.TorusGeometry(0.1, 0.022, 8, 24);
  for (const x of [-0.12, 0.12]) { const r = mesh(ring, k.gold, x, 0, 0); r.scale.set(1.15, 0.78, 1); gl.add(r); }
  gl.add(mesh(new THREE.BoxGeometry(0.06, 0.02, 0.02), k.gold, 0, 0.03, 0));
  for (const x of [-0.11, 0.11]) gl.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 6), k.gold, x, -0.13, 0));
  sign.rotation.y = 0.35;
  return (dt, t) => { gl.position.y = 0.58 + Math.sin(t * 2) * 0.012; };
});

EXTRAS.ministry_august = (b) => mount(b, (root) => {
  const k = kit();
  // gold plaque in the pediment
  root.add(mesh(new THREE.PlaneGeometry(0.62, 0.31), k.plaque, 1, 0.705, 1.592));
  // two huge portrait banners on the facade (between the end columns and the corners)
  for (const [x, cell] of [[0.165, 0], [1.835, 1]]) root.add(mesh(cellPlane('b', cell, 0.2, 0.4), k.banner, x, 0.55, 1.565));
  // spinning gold coin on top of the dome
  const coin = new THREE.Group(); coin.position.set(1, 1.82, 0.75); root.add(coin);
  coin.add(mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 32).rotateX(Math.PI / 2), k.gold));
  coin.add(mesh(new THREE.CircleGeometry(0.15, 32), k.coin, 0, 0, 0.016));
  coin.add(mesh(new THREE.CircleGeometry(0.15, 32), k.coin, 0, 0, -0.016, Math.PI));
  const lamps = glowPoints([[0.3, 0.3, 1.95], [1.7, 0.3, 1.95], [0.36, 0.2, 1.62], [1.64, 0.2, 1.62]], 0.12, 0xffd890);
  root.add(lamps);
  return (dt) => { coin.rotation.y += dt * 1.1; };
});

// one hangar: half-cylinder shed + docked mini blimp (the flying blimps are in sky.js)
EXTRAS.august_blimp_hangar = (b) => mount(b, (root) => {
  const k = kit();
  const sg = new THREE.CylinderGeometry(0.85, 0.85, 1.7, 24, 1, true, Math.PI / 2, Math.PI); sg.rotateX(Math.PI / 2);
  const shed = mesh(sg, k.silver, 0.95, 0.03, 1.0); root.add(shed);
  const rib = new THREE.TorusGeometry(0.86, 0.02, 4, 20, Math.PI);
  for (let j = 0; j < 5; j++) root.add(mesh(rib, k.steel, 0.95, 0.03, 0.2 + j * 0.4));
  const back = mesh(new THREE.CircleGeometry(0.85, 24, 0, Math.PI), k.white, 0.95, 0.03, 0.15); root.add(back);
  // gold stripe + sign
  root.add(mesh(cellPlane('p', 6, 0.64, 0.4), k.poster, 0.95, 0.42, 1.86));
  // docked mini blimp at the mast
  const bl = makeBlimp(0.32);
  bl.position.set(2.2, 1.06, 1.0); bl.rotation.y = 0; root.add(bl);
  return (dt, t) => { bl.rotation.y = Math.sin(t * 0.3) * 0.25 + Math.PI; bl.position.y = 1.06 + Math.sin(t * 0.8) * 0.02; };
});

// plane bent around the x axis (radius R), facing +z, UVs natural (u along +x)
function bentPanel(w, h, R, L) {
  const g = new THREE.PlaneGeometry(w, h, 16, 8); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), r = R * Math.sqrt(Math.max(0.05, 1 - (x / L) * (x / L))), a = y / r;
    p.setXYZ(i, x, r * Math.sin(a), r * Math.cos(a));
  }
  g.computeVertexNormals(); return g;
}
// a blimp model (shared by sky.js): length ~ 10*s along +x
export function makeBlimp(s = 1) {
  const k = kit();
  const g = new THREE.Group();
  const body = mesh(new THREE.SphereGeometry(1, 28, 16), k.silver); body.scale.set(5 * s, 1.3 * s, 1.3 * s); g.add(body);
  // gold nose / tail bands
  const band = mesh(new THREE.TorusGeometry(1.29 * s, 0.05 * s, 6, 28), k.gold, 3.2 * s, 0, 0); band.rotation.y = Math.PI / 2; band.scale.set(0.76, 0.76, 1); g.add(band);
  const band2 = mesh(new THREE.TorusGeometry(1.29 * s, 0.05 * s, 6, 28), k.gold, -3.2 * s, 0, 0); band2.rotation.y = Math.PI / 2; band2.scale.set(0.76, 0.76, 1); g.add(band2);
  // side skins with his face (curved panels hugging the hull)
  const skinA = mesh(bentPanel(4.6 * s, 1.7 * s, 1.318 * s, 5 * s), k.blimpSkin); g.add(skinA);
  const skinB = mesh(bentPanel(4.6 * s, 1.7 * s, 1.318 * s, 5 * s), k.blimpSkin); skinB.rotation.y = Math.PI; g.add(skinB);
  // fins
  const fin = new THREE.BoxGeometry(1.1 * s, 0.9 * s, 0.06 * s);
  for (const [ry, rx] of [[0, 0], [0, Math.PI / 2]]) { const f = mesh(fin, k.red, -4.3 * s, 0, 0); f.rotation.x = rx; g.add(f); }
  // gondola
  const gon = mesh(new THREE.CapsuleGeometry(0.22 * s, 0.9 * s, 4, 10), k.white, 0.3 * s, -1.35 * s, 0); gon.rotation.z = Math.PI / 2; g.add(gon);
  const win = mesh(new THREE.BoxGeometry(0.8 * s, 0.1 * s, 0.46 * s), k.black, 0.3 * s, -1.32 * s, 0); g.add(win);
  // nav lights
  const red = new THREE.MeshBasicMaterial({ color: 0xff3030 }), green = new THREE.MeshBasicMaterial({ color: 0x30ff60 });
  g.add(mesh(new THREE.SphereGeometry(0.08 * s, 6, 4), red, 0, 0, 1.33 * s));
  g.add(mesh(new THREE.SphereGeometry(0.08 * s, 6, 4), green, 0, 0, -1.33 * s));
  return g;
}

EXTRAS.temple_of_august = (b) => mount(b, (root) => {
  const k = kit();
  // the giant golden portrait on its altar, facing the stairs (z+)
  root.add(mesh(new THREE.BoxGeometry(0.62, 0.86, 0.1), k.goldDark, 1.5, 0.78, 1.45));
  root.add(mesh(new THREE.PlaneGeometry(0.54, 0.675), k.altar, 1.5, 0.79, 1.502));
  root.add(mesh(new THREE.BoxGeometry(0.5, 0.18, 0.4), k.white, 1.5, 0.43, 1.55));
  // candles all around (flickering glow)
  const pts = [];
  for (let j = 0; j < 10; j++) { const a = Math.PI * 0.15 + j / 9 * Math.PI * 0.7; pts.push([1.5 + Math.cos(a) * 1.36, 0.22, 1.5 + Math.sin(a) * 1.36]); }
  for (let j = 0; j < 14; j++) pts.push([1.24 + (j % 7) * 0.087, 0.55 + Math.floor(j / 7) * 0.03, 1.72 + Math.floor(j / 7) * 0.05]);
  root.add(glowPoints(pts, 0.09));
  // a soft beam of holy light from the dome oculus
  const beam = mesh(new THREE.CylinderGeometry(0.08, 0.5, 6, 20, 1, true), k.beam, 1.5, 5.4, 1.5);
  beam.userData.noShadow = true; root.add(beam);
  return null;
});

EXTRAS.mount_augustmore = (b) => mount(b, (root) => {
  const k = kit();
  // carved face on the front cliff (z+ side). The cliff slopes back; tilt the face to match
  const face = mesh(new THREE.PlaneGeometry(2.0, 2.0), k.stoneFace, 2, 1.65, 2.62);
  face.rotation.x = -0.24; root.add(face);
  // spotlights for night
  root.add(glowPoints([[1.3, 0.12, 3.5], [2.7, 0.12, 3.5], [2.0, 0.12, 3.75]], 0.16, 0xfff0c0));
  const up = mesh(new THREE.CylinderGeometry(0.9, 0.12, 2.2, 16, 1, true), k.beam, 2, 1.35, 3.1); up.rotation.x = 0.35; up.userData.noShadow = true; root.add(up);
  return null;
});

// keep defs in sync when the cult unlocks something early
export function setUnlocked(id, on, pop) {
  const d = BUILDINGS[id]; if (!d) return;
  if (on) d.unlockPop = Math.min(UNLOCK[id] || 0, Math.max(0, Math.floor(pop || 0)));
  else d.unlockPop = UNLOCK[id] || 0;
}
