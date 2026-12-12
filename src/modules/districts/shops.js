// Culture shops & landmarks (category 'culture'). Registered at import time with procedural MODELS
// (merged into city chunks) + EXTRAS (readable canvas signs and a few cheap animations).
// def.culture = culture id → must be built inside / touching that district (rule enforced by districts.js).
// fx.attract = pull on that culture's immigrants (read by the migration module).
import * as THREE from 'three';
import { registerBuilding } from '../../core/catalog.js';
import { MODELS } from '../../render/models.js';
import { EXTRAS } from '../../render/cityMesh.js';
import { CULTURE_BY_ID } from '../cultures.js';
import { seg, wire, cylAxis, lathe, onion, dome, star, flag, flagV, nordicFlag, pole, palm, car, bike, umbrella, stripedAwning, sub, signMesh } from './kit.js';
import { eave, thaiRoof, spiritHouse, speakerStack, generator, waterTank, usFlag, lanternC, vending, garland, arches, flowerBox, fachwerk, steepRoof, recycleBins, stackedSigns, laundry, flagPole } from './styles.js';

// ------------------------------------------------------------------ helpers
// shop shell: box with lit shopfront, door, cornice. front face at z = cz + d/2
function shell(g, o) {
  const { x = 0.5, z = 0.45, w = 0.78, d = 0.6, h = 0.34, wall = 0xf2e6d0, trim = 0xffffff, glass = 0x3a6d8a, lit = 0xfff0c0, door = 0x6b4a2b, cornice = true } = o;
  const fz = z + d / 2;
  g.box(x, 0, z, w, h, d, wall);
  g.quad(x - w * 0.12, h * 0.36, fz + 0.005, w * 0.6, h * 0.42, 0, 1, glass, lit);
  g.box(x + w * 0.32, 0, fz + 0.002, w * 0.16, h * 0.6, 0.01, door);
  if (cornice) g.box(x, h, z, w + 0.03, 0.025, d + 0.03, trim);
  return fz;
}
function windowsRow(g, x0, x1, y, z, n, h = 0.08, glass = 0x35586e, lit = 0xffd38a) {
  const w = (x1 - x0) / n;
  for (let k = 0; k < n; k++) g.quad(x0 + w * (k + 0.5), y, z + 0.005, w * 0.6, h, 0, 1, glass, lit);
}
function tables(g, xs, z, top = 0xffffff, umb = null) {
  for (const x of xs) { g.cyl(x, 0, z, 0.03, 0.03, 0.045, 6, top); g.cyl(x, 0, z, 0.006, 0.006, 0.045, 3, 0x555555); if (umb) umbrella(g, x, 0, z, 0.06, umb, 0.14); }
}
function bulbs(g, x0, x1, y, z, n, col = 0xfff2b0, sag = 0.02) {
  wire(g, x0, y, z, x1, y, z, sag, Math.max(1, n >> 1), 0.003, 0x333333, (x, yy, zz) => g.box(x, yy - 0.012, zz, 0.014, 0.014, 0.014, 0xffffee, col, 0, 1));
}
const C = (id) => CULTURE_BY_ID[id];

// ------------------------------------------------------------------ catalogue
// sign: [{t: text, s: sub, bg, fg, x, y, z, w, h, ry, font}]  (front-facing planes in footprint coords)
export const SHOPS = [
  // ================= CHINATOWN =================
  { id: 'cn_gate', culture: 'chinese', name: 'Chinatown Gate', icon: '🏯', size: [2, 1], cost: 3000, upkeep: 20,
    fx: { landValue: 12, radius: 8, tourism: 15, happiness: 1, attract: 5 },
    desc: 'A 3-storey paifang with dragons, gold leaf and lanterns. Every tourist takes the same photo. Every uncle says "they overcharged us, but it is beautiful".',
    sign: [{ t: 'CHINATOWN', s: '唐 人 街', bg: '#0e3b2e', fg: '#f5c518', x: 1, y: 0.73, z: 0.56, w: 0.62, h: 0.15, border: '#f5c518' }],
    model(g) {
      for (const [x, r, hh] of [[0.18, 0.05, 0.78], [1.82, 0.05, 0.78], [0.62, 0.04, 0.58], [1.38, 0.04, 0.58]]) {
        g.box(x, 0, 0.5, r * 3, 0.06, r * 3, 0xcfc6b5);
        g.cyl(x, 0.06, 0.5, r, r, hh - 0.06, 8, 0xc8102e);
      }
      g.box(1, 0.6, 0.5, 1.84, 0.06, 0.1, 0xc8102e);
      g.box(1, 0.84, 0.5, 1.84, 0.05, 0.1, 0x1d6e4a);
      g.box(1, 0.66, 0.5, 0.76, 0.16, 0.08, 0xc8102e);
      g.box(1, 0.66, 0.5, 0.7, 0.03, 0.09, 0xf5c518);
      eave(g, 1, 0.89, 0.5, 1.9, 0.14, 0x1d6e4a, 0xf5c518, 0.07, 0.1);
      eave(g, 1, 1.0, 0.5, 0.8, 0.1, 0x1d6e4a, 0xf5c518, 0.06, 0.1);
      g.box(1, 0.89, 0.5, 0.9, 0.11, 0.08, 0xc8102e);
      g.cyl(1, 1.08, 0.5, 0.004, 0.025, 0.08, 6, 0xf5c518); g.sphere(1, 1.17, 0.5, 0.025, 0xf5c518, 0xffcc33, 0, 8, 6);
      eave(g, 0.4, 0.62, 0.5, 0.36, 0.1, 0x1d6e4a, 0xf5c518, 0.05, 0.07); eave(g, 1.6, 0.62, 0.5, 0.36, 0.1, 0x1d6e4a, 0xf5c518, 0.05, 0.07);
      for (const x of [0.4, 0.82, 1.18, 1.6]) lanternC(g, x, 0.58, 0.5, 0xd0021b, 0xff5a2a, 0.035, 0.06);
      for (const x of [0.1, 1.9]) { g.box(x, 0, 0.85, 0.1, 0.06, 0.1, 0xbdb5a5); g.sphere(x, 0.12, 0.85, 0.05, 0xb8a98a, null, 0, 7, 5); } // guardian lions (budget edition)
    } },
  { id: 'cn_dimsum', culture: 'chinese', name: 'Dim Sum Palace', icon: '🥟', size: [2, 2], cost: 4500, upkeep: 40, unlockPop: 200,
    fx: { income: 450, jobs: 25, service: 'fun', radius: 8, landValue: 10, tourism: 20, attract: 3 },
    desc: 'Grandma pushes the trolley, you point at things. 47 dumplings later you still don\'t know what you ate. Open till 3 am. Delicious.',
    sign: [{ t: 'DIM SUM PALACE', s: '點心 · open till 3 am', bg: '#b3101e', fg: '#ffd34d', x: 1, y: 0.62, z: 1.73, w: 1.1, h: 0.2, border: '#ffd34d' }],
    model(g) {
      g.box(1, 0, 1, 1.7, 0.5, 1.4, 0xf1e6cf);
      g.box(1, 0, 1.71, 1.6, 0.04, 0.02, 0xc8102e);
      for (let k = 0; k < 6; k++) g.cyl(0.25 + k * 0.3, 0, 1.76, 0.025, 0.025, 0.5, 6, 0xc8102e);
      g.quad(1, 0.2, 1.705, 1.5, 0.26, 0, 1, 0x5a2a1a, 0xffc070);
      eave(g, 1, 0.5, 1, 1.7, 1.4, 0x1d6e4a, 0xf5c518, 0.1, 0.12);
      g.box(1, 0.56, 1, 1.2, 0.3, 0.9, 0xf1e6cf);
      for (const x of [0.6, 1.0, 1.4]) { g.cyl(x, 0.66, 1.45, 0.06, 0.06, 0.01, 10, 0xf5c518); g.quad(x, 0.71, 1.456, 0.08, 0.08, 0, 1, 0x5a2a1a, 0xffc070); }
      eave(g, 1, 0.86, 1, 1.2, 0.9, 0x1d6e4a, 0xf5c518, 0.09, 0.2);
      g.cyl(1, 1.04, 1, 0.004, 0.02, 0.14, 6, 0xf5c518);
      for (let k = 0; k < 6; k++) lanternC(g, 0.25 + k * 0.3, 0.5, 1.85, 0xd0021b, 0xff5a2a, 0.03, 0.05);
      g.box(1, 0, 1.92, 0.5, 0.005, 0.12, 0xc8102e);
    } },
  { id: 'cn_mahjong', culture: 'chinese', name: 'Mahjong Parlour', icon: '🀄', size: [1, 1], cost: 900, upkeep: 5,
    fx: { income: 120, jobs: 6, service: 'fun', radius: 5, landValue: 4, attract: 2 },
    desc: 'The clacking can be heard three districts away. The aunties in here have ended more fortunes than the stock market.',
    sign: [{ t: '麻將', s: 'MAHJONG', bg: '#0f5a3a', fg: '#ffe680', x: 0.5, y: 0.47, z: 0.765, w: 0.5, h: 0.14, border: '#ffe680' }],
    model(g) {
      const fz = shell(g, { w: 0.76, d: 0.6, h: 0.4, wall: 0xe9d8b6, trim: 0xc8102e, glass: 0x1f4a2e, lit: 0x9cff9c });
      eave(g, 0.5, 0.42, 0.45, 0.76, 0.6, 0x9c1b1b, 0xf5c518, 0.06, 0.08);
      lanternC(g, 0.15, 0.4, fz + 0.04); lanternC(g, 0.85, 0.4, fz + 0.04);
      for (const x of [0.25, 0.7]) { g.box(x, 0, 0.9, 0.12, 0.05, 0.08, 0x1d6e4a); for (let k = 0; k < 4; k++) g.box(x - 0.045 + k * 0.03, 0.05, 0.9, 0.02, 0.012, 0.014, 0xfffbe8); }
    } },

  // ================= LITTLE BANGKOK =================
  { id: 'th_seven', culture: 'thai', name: 'Seven-Augusten', icon: '🏪', size: [1, 1], cost: 400, upkeep: 0,
    fx: { income: 90, jobs: 4, cDemand: 2, landValue: 3, radius: 3, attract: 1 },
    desc: 'Legally required every 50 m. Ham-and-cheese toasties, iced coffee in a bag, and air-con so strong it is a tourist attraction.',
    sign: [{ t: 'SEVEN-AUGUSTEN', s: 'always open · always cold', bg: ['#f58220', '#00843d', '#e4002b'], fg: '#ffffff', x: 0.5, y: 0.36, z: 0.79, w: 0.74, h: 0.1 }],
    model(g) {
      g.box(0.5, 0, 0.47, 0.84, 0.36, 0.62, 0xf7f7f7);
      g.quad(0.5, 0.15, 0.785, 0.78, 0.24, 0, 1, 0x7fb3d5, 0xbfdcea);
      g.box(0.5, 0.29, 0.785, 0.84, 0.03, 0.02, 0xf58220, 0xf58220);
      g.box(0.5, 0.26, 0.785, 0.84, 0.03, 0.02, 0x00843d, 0x00a050);
      g.box(0.5, 0.23, 0.785, 0.84, 0.03, 0.02, 0xe4002b, 0xe4002b);
      g.box(0.5, 0.36, 0.47, 0.86, 0.02, 0.64, 0xe0e0e0);
      g.box(0.25, 0.38, 0.3, 0.14, 0.06, 0.1, 0xcfcfcf); g.box(0.7, 0.38, 0.3, 0.14, 0.06, 0.1, 0xcfcfcf); // the legendary AC units
      for (const x of [0.2, 0.32]) { g.box(x, 0, 0.88, 0.04, 0.05, 0.04, 0x2266cc); }
      g.box(0.8, 0, 0.9, 0.12, 0.05, 0.08, 0xd52b1e); g.quad(0.8, 0.035, 0.941, 0.1, 0.03, 0, 1, 0xffffff, 0xffffff, 1); // ice box
      spiritHouse(g, 0.08, 0.92);
    } },
  { id: 'th_tuktuk', culture: 'thai', name: 'Tuk-Tuk Rank', icon: '🛺', size: [2, 1], cost: 600, upkeep: 0,
    fx: { tourism: 10, income: 80, jobs: 8, attract: 1 },
    desc: 'Fixed price: whatever the driver feels like today. Every ride includes a free detour to his cousin\'s tailor shop.',
    sign: [{ t: 'TUK-TUK', s: 'same same but different', bg: '#2d2a7a', fg: '#ffc61a', x: 0.35, y: 0.38, z: 0.36, w: 0.5, h: 0.12 }],
    anim: 'tuktuk',
    model(g) {
      g.box(1, 0, 0.5, 1.96, 0.01, 0.96, 0x8d8d8d);
      for (const x of [0.12, 0.58]) g.cyl(x, 0, 0.3, 0.012, 0.012, 0.32, 5, 0xd4a017);
      g.box(0.35, 0.32, 0.3, 0.6, 0.02, 0.22, 0xb3261e);
      thaiRoof(g, 0.35, 0.34, 0.3, 0.5, 0.14, 0xb3261e, 0x1f6b3a, 0xd4a017, 0.07);
      g.box(0.35, 0, 0.26, 0.4, 0.04, 0.06, 0x8a6a42);
      for (const [x, c] of [[1.15, 0x1f6b3a], [1.45, 0x2d6cdf], [1.75, 0xb3261e]]) tukTuk(g, x, 0.3, c, 0);
      for (let k = 0; k < 5; k++) g.box(0.2 + k * 0.4, 0.011, 0.75, 0.2, 0.002, 0.02, 0xffffff);
    } },
  { id: 'th_massage', culture: 'thai', name: 'Thai Massage', icon: '💆', size: [1, 1], cost: 700, upkeep: 5,
    fx: { service: 'fun', radius: 5, income: 110, jobs: 6, tourism: 6, attract: 1 },
    desc: '"100% legit, sir." Foot massage, Thai massage, oil massage, and a fourth option nobody asks about. The pink neon is visible from orbit.',
    sign: [{ t: 'MASSAGE', s: '100% LEGIT, SIR', bg: '#2a0a1e', fg: '#ff6fc0', x: 0.5, y: 0.5, z: 0.762, w: 0.56, h: 0.13, font: '900 60px Inter, Arial, sans-serif' }],
    model(g) {
      shell(g, { w: 0.7, d: 0.6, h: 0.42, wall: 0xfff1d6, trim: 0xd4a017, glass: 0x5a1a3a, lit: 0xff7fc8 });
      g.box(0.5, 0.56, 0.45, 0.6, 0.01, 0.5, 0xd4a017);
      thaiRoof(g, 0.5, 0.44, 0.45, 0.7, 0.6, 0xb3261e, 0x1f6b3a, 0xd4a017, 0.1);
      g.box(0.5, 0.42, 0.765, 0.62, 0.012, 0.012, 0xff4fa3, 0xff4fa3, 0, 1);
      for (const x of [0.25, 0.45, 0.65]) { g.box(x, 0, 0.88, 0.12, 0.04, 0.08, 0xc49a6c); g.box(x, 0.04, 0.86, 0.12, 0.05, 0.02, 0xc49a6c); }
      g.cyl(0.9, 0, 0.9, 0.04, 0.03, 0.05, 6, 0xb5532a); g.cone(0.9, 0.05, 0.9, 0.05, 0.12, 6, 0x2f8f3f);
    } },
  { id: 'th_nightmarket', culture: 'thai', name: 'Night Market', icon: '🍢', size: [2, 2], cost: 3500, upkeep: 30, unlockPop: 300,
    fx: { service: 'fun', radius: 10, income: 400, tourism: 35, jobs: 30, landValue: 8, happiness: 1, attract: 4 },
    desc: 'Mango sticky rice, fake watches, fried crickets and a man selling one (1) phone case. Opens at sunset, peaks at chaos.',
    sign: [{ t: 'NIGHT MARKET', s: 'ตลาดนัด · cheap cheap', bg: '#1b1446', fg: '#ffc61a', x: 1, y: 0.62, z: 1.93, w: 0.9, h: 0.16, border: '#ff4fa3' }],
    model(g) {
      g.box(1, 0, 1, 1.96, 0.012, 1.96, 0x9a8f80);
      const tarps = [0xd7263d, 0x2d6cdf, 0xffc61a, 0x1f9d55, 0xff8c1a, 0xff4fa3];
      let k = 0;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        const x = 0.36 + c * 0.64, z = 0.36 + r * 0.6;
        for (const [dx, dz] of [[-0.2, -0.16], [0.2, -0.16], [-0.2, 0.16], [0.2, 0.16]]) g.cyl(x + dx, 0, z + dz, 0.006, 0.006, 0.2, 3, 0x777777);
        g.pyramid(x, 0.2, z, 0.48, 0.4, 0.08, tarps[k % tarps.length]);
        g.box(x, 0, z, 0.36, 0.08, 0.2, 0x8a6a42);
        g.box(x, 0.08, z, 0.34, 0.02, 0.18, tarps[(k + 2) % tarps.length]);
        g.box(x, 0.14, z + 0.12, 0.02, 0.02, 0.02, 0xffffee, 0xfff0a0);
        k++;
      }
      for (let r = 0; r < 4; r++) bulbs(g, 0.05, 1.95, 0.3, 0.05 + r * 0.6, 8, r % 2 ? 0xffe08a : 0xff9ad0);
      g.cyl(0.08, 0, 1.92, 0.01, 0.01, 0.5, 4, 0x555555); g.cyl(1.92, 0, 1.92, 0.01, 0.01, 0.5, 4, 0x555555);
    } },

  // ================= LITTLE MOSCOW =================
  { id: 'ru_banya', culture: 'russian', name: 'Banya', icon: '🧖', size: [1, 1], cost: 800, upkeep: 5,
    fx: { service: 'fun', radius: 5, income: 90, jobs: 5, attract: 2 },
    desc: 'Sit at 110 °C, get whipped with birch branches, then jump into a snowdrift. Russians call this "relaxing". Comes with tea and existential dread.',
    sign: [{ t: 'БАНЯ', s: 'BANYA · 110°C', bg: '#5a3a1e', fg: '#ffe2a8', x: 0.42, y: 0.4, z: 0.76, w: 0.42, h: 0.12 }],
    anim: 'steam',
    model(g) {
      for (let k = 0; k < 5; k++) cylAxis(g, 0.42, 0.035 + k * 0.065, 0.72, 0.034, 0.64, 'x', 6, k % 2 ? 0x9a6a3a : 0x8a5a2e);
      g.box(0.42, 0, 0.46, 0.62, 0.33, 0.5, 0x8a5a2e);
      g.gable(0.42, 0.33, 0.46, 0.72, 0.64, 0.18, 0x5a4636);
      g.box(0.42, 0, 0.735, 0.12, 0.22, 0.03, 0x4a2c17);
      g.quad(0.24, 0.2, 0.752, 0.08, 0.07, 0, 1, 0x3a2a1a, 0xff9040);
      g.box(0.62, 0.35, 0.36, 0.07, 0.25, 0.07, 0x6b6b6b);
      g.box(0.87, 0, 0.5, 0.18, 0.04, 0.4, 0xffffff); // snow pile for the brave
      g.sphere(0.87, 0.05, 0.5, 0.08, 0xf4f8ff, null, 0, 7, 5);
      seg(g, 0.12, 0.15, 0.77, 0.08, 0.05, 0.8, 0.01, 0x8a7a5a); g.sphere(0.075, 0.04, 0.8, 0.03, 0x6b8e3a, null, 0, 5, 4); // venik
    } },
  { id: 'ru_matryoshka', culture: 'russian', name: 'Matryoshka Souvenirs', icon: '🪆', size: [1, 1], cost: 600, upkeep: 0,
    fx: { tourism: 10, income: 80, jobs: 3, attract: 1 },
    desc: 'Open the big doll: a smaller doll. Open that: a smaller doll. At the very end there is a tiny doll who owes you money.',
    sign: [{ t: 'MATRYOSHKA', s: 'souvenirs · ushankas · caviar(ish)', bg: '#c8102e', fg: '#ffe680', x: 0.42, y: 0.41, z: 0.765, w: 0.6, h: 0.11 }],
    anim: 'spinDoll',
    model(g) {
      shell(g, { x: 0.42, w: 0.66, d: 0.6, h: 0.36, wall: 0xf2e8d5, trim: 0x3a5da8, glass: 0x2a3a5a, lit: 0xffd28a });
      g.box(0.42, 0.38, 0.45, 0.7, 0.015, 0.64, 0x3a5da8);
      g.cyl(0.85, 0, 0.82, 0.08, 0.09, 0.03, 8, 0xcfc6b5);
    } },
  { id: 'ru_vodka', culture: 'russian', name: 'Vodka & Chill', icon: '🍸', size: [1, 1], cost: 350, upkeep: 0,
    fx: { income: 70, jobs: 2, cDemand: 1, attract: 1 },
    desc: '24/7 kiosk. Sells vodka, sunflower seeds, phone cards and life advice from Babushka Galina. Smiling is not included in the price.',
    sign: [{ t: 'VODKA & CHILL', s: '24/7 · ПРОДУКТЫ', bg: '#0039a6', fg: '#ffffff', x: 0.5, y: 0.33, z: 0.735, w: 0.5, h: 0.09 }],
    model(g) {
      g.box(0.5, 0, 0.6, 0.5, 0.28, 0.26, 0xe9e4da);
      g.box(0.5, 0.28, 0.6, 0.56, 0.02, 0.32, 0x3a5da8);
      g.quad(0.5, 0.15, 0.732, 0.42, 0.14, 0, 1, 0x223344, 0xffb347);
      g.box(0.5, 0.06, 0.74, 0.12, 0.02, 0.03, 0x888888);
      g.cyl(0.25, 0, 0.85, 0.035, 0.03, 0.06, 6, 0x2a5a2a); g.box(0.75, 0, 0.85, 0.08, 0.06, 0.06, 0x8a6a42);
      for (let k = 0; k < 4; k++) g.cyl(0.32 + k * 0.05, 0.08, 0.735, 0.008, 0.008, 0.05, 5, 0xddeeff, 0xaaccff);
      g.box(0.15, 0, 0.35, 0.12, 0.08, 0.3, 0x6b4a2b); // the bench where opinions are formed
    } },
  { id: 'ru_metro', culture: 'russian', name: 'Little Moscow Metro', icon: '🚇', size: [2, 2], cost: 6000, upkeep: 60, unlockPop: 600,
    fx: { landValue: 18, radius: 10, rDemand: 4, cDemand: 4, tourism: 20, jobs: 20, attract: 4 },
    desc: 'The entrance alone has more chandeliers than the Golden Palace. Marble, mosaics, trains every 90 seconds — and nowhere to go yet.',
    sign: [{ t: 'M', bg: '#d52b1e', fg: '#ffffff', x: 1, y: 0.97, z: 1.48, w: 0.22, h: 0.22, font: '900 110px Inter, Arial, sans-serif', w2: 128 },
      { t: 'МЕТРО · METRO', bg: '#f3ead8', fg: '#7a1a12', x: 1, y: 0.7, z: 1.607, w: 0.8, h: 0.075 }],
    model(g) {
      g.box(1, 0, 1, 1.9, 0.04, 1.9, 0xd9d0bf);
      g.box(1, 0.04, 1.1, 1.5, 0.66, 0.9, 0xf3ead8);
      for (let k = 0; k < 6; k++) g.cyl(0.36 + k * 0.256, 0.04, 1.58, 0.04, 0.045, 0.62, 8, 0xffffff);
      g.box(1, 0.66, 1.25, 1.62, 0.08, 0.7, 0xe9dcc4);
      g.box(1, 0.74, 1.1, 1.3, 0.06, 0.8, 0xd4af37);
      onion(g, 1, 0.8, 1.1, 0.16, 0x2f6b3f);
      for (const x of [0.5, 1.5]) onion(g, x, 0.74, 0.8, 0.07, 0xd4af37);
      for (let k = 0; k < 3; k++) { const x = 0.55 + k * 0.45; g.box(x, 0.04, 1.553, 0.3, 0.46, 0.01, 0x3a2a1a); g.sphere(x, 0.38, 1.5, 0.05, 0xfff2c0, 0xffd27a, 1, 8, 6); }
      g.box(1, 0.04, 1.8, 0.8, 0.02, 0.3, 0x8a8a8a);
      for (const x of [0.18, 1.82]) { pole(g, x, 0, 1.82, 0.6, 0x1e1e1e, 0.01); g.sphere(x, 0.62, 1.82, 0.04, 0xfff3d0, 0xffd27a, 0, 6, 4); }
    } },

  // ================= LITTLE RIO =================
  { id: 'br_churrasco', culture: 'brazilian', name: 'Churrascaria Rodízio', icon: '🥩', size: [2, 1], cost: 2200, upkeep: 20,
    fx: { income: 300, jobs: 18, service: 'fun', radius: 6, attract: 3 },
    desc: 'Waiters with swords of meat keep coming until you flip your card to red. Vegetarians cry. Cardiologists open practices next door.',
    sign: [{ t: 'CHURRASCARIA', s: 'RODÍZIO · all you can meat', bg: '#7a1a12', fg: '#ffdf00', x: 0.9, y: 0.48, z: 0.81, w: 1.0, h: 0.13, border: '#009c3b' }],
    model(g) {
      g.box(1, 0, 0.45, 1.8, 0.42, 0.7, 0xf4f1de);
      g.quad(0.9, 0.18, 0.805, 1.3, 0.22, 0, 1, 0x5a2a1a, 0xffb060);
      g.gable(1, 0.42, 0.45, 1.86, 0.76, 0.16, 0xc1440e);
      stripedAwning(g, 0.15, 1.85, 0.36, 0.8, 0.12, 0x009c3b, 0xffdf00, 10);
      g.box(1.7, 0.42, 0.3, 0.12, 0.28, 0.12, 0xb5653a); // smoking grill chimney
      tables(g, [0.3, 0.7, 1.1, 1.5], 0.92, 0xffffff, 0x009c3b);
    } },
  { id: 'br_pitch', culture: 'brazilian', name: 'Favela Football Pitch', icon: '⚽', size: [2, 2], cost: 1500, upkeep: 15,
    fx: { service: 'fun', radius: 9, happiness: 1, landValue: 6, attract: 3 },
    desc: 'Concrete pitch, rooftop grandstands and a 9-year-old who will nutmeg your entire defence. Future Ballon d\'Or winners: 4.',
    sign: [{ t: 'FUTEBOL', s: 'o jogo bonito', bg: '#009c3b', fg: '#ffdf00', x: 1, y: 0.42, z: 0.12, w: 0.6, h: 0.12, ry: 0 }],
    anim: 'ball',
    model(g) {
      g.box(1, 0, 1, 1.9, 0.015, 1.5, 0x8fa0a8);
      g.box(1, 0.015, 1, 1.7, 0.003, 1.3, 0x3a9a4a);
      g.box(1, 0.018, 1, 0.012, 0.002, 1.3, 0xffffff);
      g.box(1, 0.018, 0.36, 1.7, 0.002, 0.012, 0xffffff); g.box(1, 0.018, 1.64, 1.7, 0.002, 0.012, 0xffffff);
      g.box(0.16, 0.018, 1, 0.012, 0.002, 1.3, 0xffffff); g.box(1.84, 0.018, 1, 0.012, 0.002, 1.3, 0xffffff);
      for (const x of [0.17, 1.83]) { seg(g, x, 0, 0.88, x, 0.12, 0.88, 0.012, 0xffffff); seg(g, x, 0, 1.12, x, 0.12, 1.12, 0.012, 0xffffff); seg(g, x, 0.12, 0.88, x, 0.12, 1.12, 0.012, 0xffffff); }
      const cols = [0xffd23f, 0x3bceac, 0xee4266, 0x0ead69, 0x5c8fd6, 0xff8c42];
      for (let k = 0; k < 6; k++) { const x = 0.18 + k * 0.33; g.box(x, 0, 0.12, 0.3, 0.18 + (k % 3) * 0.08, 0.2, cols[k]); g.box(x, 0, 1.88, 0.3, 0.14 + ((k + 1) % 3) * 0.07, 0.2, cols[(k + 3) % 6]); g.quad(x, 0.1, 1.775, 0.08, 0.06, 0, -1, 0x35586e, 0xffd28a); }
      for (const x of [0.05, 1.95]) for (const z of [0.3, 1.7]) { pole(g, x, 0, z, 0.55, 0x555555, 0.008); g.box(x, 0.55, z, 0.06, 0.04, 0.03, 0xeeeeee, 0xffffee); }
      flag(g, 1.5, 0.4, 0.02, 0.2, 0.13, [0x009c3b], 'z'); g.quad(1.6, 0.335, 0.025, 0.09, 0.09, 0, 1, 0xffdf00); g.quad(1.6, 0.335, 0.03, 0.05, 0.05, 0, 1, 0x002776);
    } },
  { id: 'br_acai', culture: 'brazilian', name: 'Açaí Bar', icon: '🍧', size: [1, 1], cost: 500, upkeep: 0,
    fx: { income: 80, jobs: 4, service: 'fun', radius: 4, landValue: 4, attract: 1 },
    desc: 'Purple frozen happiness with granola and banana. Calories don\'t count if eaten in flip-flops.',
    sign: [{ t: 'AÇAÍ', s: 'na tigela · 300 ml of joy', bg: '#4a1a6e', fg: '#c6ff4a', x: 0.5, y: 0.45, z: 0.765, w: 0.5, h: 0.13 }],
    model(g) {
      shell(g, { w: 0.7, d: 0.6, h: 0.38, wall: 0x3bceac, trim: 0xffd23f, glass: 0x3a2a5a, lit: 0xe0b0ff });
      stripedAwning(g, 0.15, 0.85, 0.3, 0.76, 0.1, 0x5b2a86, 0xffffff, 6);
      tables(g, [0.3, 0.72], 0.92, 0xffd23f, 0xee4266);
      palm(g, 0.92, 0, 0.12, 0.5);
    } },

  // ================= LITTLE LAGOS =================
  { id: 'ng_jollof', culture: 'nigerian', name: 'Jollof HQ', icon: '🍛', size: [1, 1], cost: 700, upkeep: 0,
    fx: { income: 120, jobs: 6, service: 'fun', radius: 4, attract: 2 },
    desc: 'Superior to Ghana\'s — do not @ us. Smoky party jollof certified by a council of 300 aunties. Comes with plantain, obviously.',
    sign: [{ t: 'JOLLOF HQ', s: 'better than Ghana · no debate', bg: '#008751', fg: '#ffffff', x: 0.5, y: 0.46, z: 0.765, w: 0.6, h: 0.13, border: '#f2a900' }],
    model(g) {
      shell(g, { w: 0.74, d: 0.6, h: 0.4, wall: 0xf9d5a7, trim: 0x008751, glass: 0x5a2a1a, lit: 0xffb060 });
      g.cyl(0.18, 0, 0.88, 0.06, 0.05, 0.08, 8, 0x333333); g.cyl(0.18, 0.08, 0.88, 0.05, 0.05, 0.01, 8, 0xd7263d, 0xff5a20); // the giant party pot
      generator(g, 0.88, 0, 0.3); waterTank(g, 0.3, 0.42, 0.3, 0x111111, 0.045, 0.07);
      umbrella(g, 0.7, 0, 0.9, 0.08, 0xf2a900, 0.15);
    } },
  { id: 'ng_nollywood', culture: 'nigerian', name: 'Nollywood Studio', icon: '🎬', size: [2, 2], cost: 5000, upkeep: 50, unlockPop: 400,
    fx: { income: 700, jobs: 40, tourism: 25, attract: 4 },
    desc: 'Makes 40 movies a week. Every plot: a village, a betrayal, a wealthy uncle and the same dramatic zoom-in, twelve times.',
    sign: [{ t: 'NOLLYWOOD', s: 'STUDIOS · 40 films a week', bg: '#111111', fg: '#f2a900', x: 1, y: 0.86, z: 1.61, w: 1.2, h: 0.18, border: '#008751' }],
    anim: 'searchlight',
    model(g) {
      g.box(0.8, 0, 0.9, 1.4, 0.7, 1.3, 0xe0c9a6);
      g.gable(0.8, 0.7, 0.9, 1.44, 1.34, 0.18, 0x8c4a2f);
      g.box(0.8, 0, 1.56, 0.5, 0.42, 0.02, 0x555555);
      g.box(1.75, 0, 0.6, 0.4, 0.4, 0.6, 0xf5e6cc); g.quad(1.75, 0.2, 0.905, 0.3, 0.15, 0, 1, 0x35586e, 0xffd38a);
      for (let k = 0; k < 3; k++) generator(g, 1.62 + k * 0.12, 0, 1.2);
      g.box(1.75, 0, 1.75, 0.08, 0.3, 0.08, 0x222222); g.box(1.75, 0.3, 1.75, 0.16, 0.1, 0.1, 0x111111); // film camera
      g.cyl(1.71, 0.36, 1.75, 0.04, 0.04, 0.02, 8, 0x333333); g.cyl(1.81, 0.36, 1.75, 0.04, 0.04, 0.02, 8, 0x333333);
      for (const x of [0.1, 1.5]) g.box(x, 0, 1.85, 0.1, 0.02, 0.1, 0x333333);
    } },
  { id: 'ng_balogun', culture: 'nigerian', name: 'Balogun Market', icon: '🛍️', size: [2, 2], cost: 3000, upkeep: 25, unlockPop: 200,
    fx: { income: 450, jobs: 50, cDemand: 6, tourism: 10, attract: 3 },
    desc: 'Anything you want, at "last price". Haggling is mandatory: paying the first price is an insult to the seller\'s ancestors.',
    sign: [{ t: 'BALOGUN MARKET', s: 'last price! last price!', bg: '#f2a900', fg: '#111111', x: 1, y: 0.5, z: 1.95, w: 0.9, h: 0.14 }],
    model(g) {
      g.box(1, 0, 1, 1.96, 0.012, 1.96, 0x9a8a70);
      const cols = [0xd7263d, 0xf2a900, 0x1b998b, 0x2a6fdb, 0xff6fb5, 0x0f9d58, 0xff8c1a];
      let k = 0;
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
        const x = 0.26 + c * 0.49 + (r % 2) * 0.06, z = 0.26 + r * 0.48;
        umbrella(g, x, 0, z, 0.17, cols[k % cols.length], 0.2, 6);
        g.box(x, 0, z, 0.22, 0.07, 0.16, 0x8a6a42);
        for (let q = 0; q < 3; q++) g.box(x - 0.07 + q * 0.07, 0.07, z, 0.05, 0.03 + (q % 2) * 0.02, 0.1, cols[(k + q + 2) % cols.length]);
        k++;
      }
      generator(g, 1.9, 0, 0.1); generator(g, 0.1, 0, 1.9);
      for (const x of [0.6, 1.4]) g.box(x, 0, 1.94, 0.025, 0.44, 0.015, 0x333333);
    } },

  // ================= LITTLE KINGSTON =================
  { id: 'jm_jerk', culture: 'jamaican', name: 'Jerk Chicken Shack', icon: '🍗', size: [1, 1], cost: 600, upkeep: 0,
    fx: { income: 100, jobs: 5, service: 'fun', radius: 4, attract: 2 },
    desc: 'Oil-drum grills, pimento-wood smoke and scotch bonnets that cause religious experiences. Festival dumplings on the side.',
    sign: [{ t: 'JERK SHACK', s: 'hot · hotter · scotch bonnet', bg: '#009b3a', fg: '#fed100', x: 0.45, y: 0.44, z: 0.73, w: 0.56, h: 0.12, border: '#000000' }],
    anim: 'steam',
    model(g) {
      g.box(0.45, 0, 0.45, 0.66, 0.36, 0.54, 0xffe066);
      for (const [c, k] of [[0xd7263d, 0], [0xfed100, 1], [0x009b3a, 2]]) g.quad(0.45, 0.04 + k * 0.05, 0.725, 0.66, 0.05, 0, 1, c);
      g.box(0.45, 0.36, 0.45, 0.74, 0.02, 0.62, 0x9aa1a8);
      g.quad(0.45, 0.24, 0.726, 0.44, 0.1, 0, 1, 0x3a2a1a, 0xffb060);
      for (const x of [0.62, 0.84]) { cylAxis(g, x, 0.09, 0.88, 0.045, 0.14, 'x', 8, 0x1b1b1b); g.box(x, 0, 0.88, 0.12, 0.07, 0.006, 0x444444); g.box(x, 0.135, 0.88, 0.12, 0.004, 0.07, 0xff6a00, 0xff3a00); }
      palm(g, 0.1, 0, 0.88, 0.5);
    } },
  { id: 'jm_sound', culture: 'jamaican', name: 'Sound System Yard', icon: '🔊', size: [2, 1], cost: 1800, upkeep: 10,
    fx: { service: 'fun', radius: 9, happiness: 1, tourism: 8, pollution: 4, attract: 3 },
    desc: 'Speaker walls taller than the house. Neighbours three districts away get free dub whether they like it or not. (Noise counts as pollution.)',
    sign: [{ t: 'IRIE SOUND', s: 'SYSTEM · bass for days', bg: '#000000', fg: '#fed100', x: 1, y: 0.68, z: 0.42, w: 0.6, h: 0.13, border: '#009b3a' }],
    anim: 'bass',
    model(g) {
      g.box(1, 0, 0.5, 1.96, 0.012, 0.96, 0x7a6a5a);
      for (const x of [0.25, 0.55, 1.45, 1.75]) speakerStack(g, x, 0.3, 1.4);
      g.box(1, 0, 0.3, 0.5, 0.1, 0.2, 0x3a2a1a); g.box(1, 0.1, 0.3, 0.4, 0.02, 0.16, 0x111111, 0x33ff66, 0); // DJ booth
      g.box(1, 0.4, 0.3, 0.9, 0.3, 0.02, 0x222222);
      for (const [c, k] of [[0xd7263d, 0], [0xfed100, 1], [0x009b3a, 2]]) g.box(0.2 + k * 0.8, 0.02, 0.8, 0.5, 0.004, 0.2, c);
      bulbs(g, 0.05, 1.95, 0.5, 0.65, 6, 0x9cff9c);
    } },
  { id: 'jm_sprint', culture: 'jamaican', name: 'Sprint Academy', icon: '🏃', size: [2, 2], cost: 2800, upkeep: 30, unlockPop: 300,
    fx: { service: 'fun', radius: 8, happiness: 1, tourism: 15, jobs: 10, attract: 3 },
    desc: 'Graduates run 100 m in 9.6 s. The coach takes two hours to arrive. Both happen on Jamaica time.',
    sign: [{ t: 'SPRINT ACADEMY', s: '9.58 or go home', bg: '#fed100', fg: '#000000', x: 1, y: 0.33, z: 1.9, w: 0.8, h: 0.12 }],
    anim: 'runner',
    model(g) {
      g.box(1, 0, 1, 1.9, 0.01, 1.9, 0x3a9a4a);
      const tr = new THREE.RingGeometry(0.62, 0.86, 24, 1); tr.rotateX(-Math.PI / 2); tr.scale(1.0, 1, 0.95); tr.translate(1, 0.012, 1); g._add(tr, 0xc0392b);
      const ln = new THREE.RingGeometry(0.735, 0.745, 24, 1); ln.rotateX(-Math.PI / 2); ln.scale(1.0, 1, 0.95); ln.translate(1, 0.014, 1); g._add(ln, 0xffffff);
      g.box(1, 0, 0.06, 1.2, 0.1, 0.1, 0xffe066); g.box(1, 0.1, 0.06, 1.2, 0.06, 0.06, 0x009b3a);
      g.box(1, 0.2, 0.06, 1.2, 0.015, 0.14, 0x111111);
      for (const x of [0.15, 1.85]) { pole(g, x, 0, 1.85, 0.5, 0x555555, 0.008); g.box(x, 0.5, 1.85, 0.06, 0.04, 0.03, 0xeeeeee, 0xffffee); }
      for (const x of [0.66, 1.34]) g.box(x, 0, 1.89, 0.025, 0.28, 0.015, 0x333333);
    } },

  // ================= LITTLE MUMBAI =================
  { id: 'in_curry', culture: 'indian', name: 'Curry House', icon: '🍛', size: [1, 1], cost: 600, upkeep: 0,
    fx: { income: 110, jobs: 6, service: 'fun', radius: 4, attract: 2 },
    desc: 'Spice levels: mild, medium, hot, Indian hot, and "please sign this waiver". Free chai refills until you can feel your tongue again.',
    sign: [{ t: 'CURRY HOUSE', s: 'butter chicken · waiver available', bg: '#ff9933', fg: '#5a0a0a', x: 0.5, y: 0.47, z: 0.765, w: 0.6, h: 0.12, border: '#138808' }],
    model(g) {
      shell(g, { w: 0.74, d: 0.6, h: 0.42, wall: 0xf7c59f, trim: 0x9c2c2c, glass: 0x5a2a1a, lit: 0xffb060 });
      arches(g, { cx: 0.5, sx: 0.74, z1: 0.75 }, 3, 0.0, 0.16, 0xffffff);
      garland(g, 0.15, 0.4, 0.78, 0.85, 0.4, 0.78, 0.05);
      waterTank(g, 0.7, 0.445, 0.3, 0x1b1b1b, 0.045, 0.07);
      tables(g, [0.3, 0.7], 0.92, 0xffffff);
    } },
  { id: 'in_bollywood', culture: 'indian', name: 'Bollywood Cinema', icon: '🎥', size: [2, 2], cost: 4000, upkeep: 40, unlockPop: 300,
    fx: { service: 'fun', radius: 10, income: 500, tourism: 20, happiness: 1, jobs: 25, attract: 3 },
    desc: '3 h 40 min films, 9 dance numbers and an intermission samosa. Spontaneous synchronised dancing in the aisles is mandatory.',
    sign: [{ t: 'BOLLYWOOD', s: 'now showing: AUGUST 3 — TAX RETURN', bg: '#8e0e3a', fg: '#ffd34d', x: 1, y: 0.9, z: 1.66, w: 1.3, h: 0.22, border: '#ffd34d' }],
    anim: 'marquee',
    model(g) {
      g.box(1, 0, 0.95, 1.7, 0.9, 1.3, 0xffe5b4);
      g.box(1, 0.9, 0.95, 1.76, 0.05, 1.36, 0xd4a017);
      for (const x of [0.35, 1.65]) { g.box(x, 0.95, 1.5, 0.14, 0.12, 0.14, 0xf9a03f); dome(g, x, 1.07, 1.5, 0.08, 0xd4a017); }
      dome(g, 1, 0.95, 0.95, 0.28, 0xf9a03f, 10);
      g.box(1, 0.55, 1.68, 1.4, 0.05, 0.16, 0x8e0e3a);
      for (let k = 0; k < 14; k++) g.box(0.37 + k * 0.097, 0.53, 1.765, 0.025, 0.025, 0.012, 0xfff2b0, 0xffe07a, 0, 1);
      arches(g, { cx: 1, sx: 1.4, z1: 1.6 }, 4, 0, 0.32, 0xd4a017);
      g.quad(1, 0.2, 1.605, 1.3, 0.3, 0, 1, 0x5a1a1a, 0xffc070);
      for (let k = 0; k < 4; k++) g.box(0.3 + k * 0.47, 0.45, 1.61, 0.18, 0.28, 0.02, [0xff4fa3, 0x2a6fdb, 0xffc61a, 0x138808][k], [0xff4fa3, 0x2a6fdb, 0xffc61a, 0x138808][k], 0, 0);
    } },
  { id: 'in_itower', culture: 'indian', name: 'IT Outsourcing Tower', icon: '🖥️', size: [1, 1], cost: 3000, upkeep: 30, unlockPop: 500,
    fx: { jobs: 80, income: 500, cDemand: 4, attract: 3 },
    desc: '"Have you tried turning it off and on again?" 2,000 engineers, 24/7, chai on tap. Your entire government IT now runs from floor 14.',
    sign: [{ t: 'SUPPORT 24/7', s: 'have you tried turning it off and on?', bg: '#000080', fg: '#ffffff', x: 0.5, y: 0.14, z: 0.875, w: 0.66, h: 0.11 }],
    model(g) {
      g.box(0.5, 0, 0.5, 0.82, 0.24, 0.72, 0xeeeeee);
      g.box(0.5, 0.24, 0.5, 0.66, 2.3, 0.6, 0x2b5a7d);
      g.windows(0.5, 0.24, 0.5, 0.66, 0.6, 14, 0.16, { glass: 0x1f3c55, lit: 0xdff0ff, litProb: 0.92, seed: 77, band: true, winH: 0.55 });
      g.box(0.5, 2.54, 0.5, 0.7, 0.05, 0.64, 0xff9933);
      g.box(0.5, 2.59, 0.5, 0.4, 0.14, 0.3, 0x666666);
      waterTank(g, 0.3, 2.59, 0.35, 0x1b1b1b, 0.05, 0.08);
      for (let k = 0; k < 3; k++) g.cyl(0.7, 2.59, 0.35 + k * 0.08, 0.002, 0.002, 0.2, 3, 0xcccccc);
      g.box(0.5, 1.3, 0.805, 0.66, 0.06, 0.012, 0x138808, 0x33ff66, 0, 1);
    } },

  // ================= LITTLE TOKYO =================
  { id: 'jp_sushi', culture: 'japanese', name: 'Conveyor Sushi', icon: '🍣', size: [1, 1], cost: 700, upkeep: 0,
    fx: { income: 110, jobs: 5, service: 'fun', radius: 4, attract: 1 },
    desc: 'Plates circle forever. The tuna is perfect, the chef shouts "irasshaimase!" 400 times an hour and nobody has ever seen the end of the belt.',
    sign: [{ t: '回転寿司', s: 'KAITEN SUSHI', bg: '#f4efe6', fg: '#bc002d', x: 0.5, y: 0.48, z: 0.77, w: 0.56, h: 0.13, border: '#2e3440' }],
    model(g) {
      shell(g, { w: 0.74, d: 0.6, h: 0.42, wall: 0xdcd6cc, trim: 0x2e3440, glass: 0x2a2a2a, lit: 0xfff4dc });
      eave(g, 0.5, 0.42, 0.45, 0.74, 0.6, 0x2e3440, 0x2e3440, 0.05, 0.06);
      for (let k = 0; k < 3; k++) g.quad(0.38 + k * 0.08, 0.25, 0.763, 0.075, 0.1, 0, 1, 0x1f2d5a);
      g.cyl(0.18, 0.18, 0.8, 0.035, 0.035, 0.08, 8, 0xd52b1e, 0xff4a2a);
      vending(g, 0.88, 0.88, 0xf4f4f4, 0x9fd8ff, -Math.PI / 2);
    } },
  { id: 'jp_karaoke', culture: 'japanese', name: 'Karaoke Box', icon: '🎤', size: [1, 1], cost: 800, upkeep: 5,
    fx: { service: 'fun', radius: 5, income: 120, jobs: 4, attract: 1 },
    desc: 'Private rooms, unlimited melon soda, and a salaryman crying through "My Way" at 4 am. Tambourines provided, dignity not.',
    sign: [{ t: 'KARAOKE', s: 'カラオケ · free tambourine · no shame', bg: '#14003a', fg: '#ff4fd8', x: 0.5, y: 0.9, z: 0.812, w: 0.6, h: 0.14 }],
    anim: 'disco',
    model(g) {
      g.box(0.5, 0, 0.5, 0.74, 1.0, 0.6, 0x2a2a3a);
      g.windows(0.5, 0, 0.5, 0.74, 0.6, 5, 0.19, { glass: 0x1a1030, lit: 0xff4fd8, litProb: 0.8, seed: 31, band: true, winH: 0.5 });
      g.box(0.5, 0, 0.82, 0.5, 0.02, 0.06, 0xff4fd8, 0xff4fd8, 0, 1);
      g.box(0.9, 0.1, 0.8, 0.02, 0.8, 0.07, 0x111111);
      g.quad(0.911, 0.5, 0.835, 0.05, 0.72, 1, 0, 0x3ef0ff, 0x3ef0ff, 1);
      g.box(0.5, 1.0, 0.5, 0.78, 0.03, 0.64, 0x111111);
    } },
  { id: 'jp_capsule', culture: 'japanese', name: 'Capsule Hotel', icon: '🛏️', size: [1, 1], cost: 1200, upkeep: 10,
    fx: { tourism: 12, income: 160, rDemand: 2, jobs: 4, attract: 1 },
    desc: 'Sleep in a high-tech drawer: 1.2 m² of pure efficiency. Includes slippers, pyjamas and complimentary existential reflection.',
    sign: [{ t: 'CAPSULE', s: 'HOTEL · 1.2 m² of luxury', bg: '#ffffff', fg: '#bc002d', x: 0.5, y: 1.0, z: 0.815, w: 0.6, h: 0.12 }],
    model(g) {
      g.box(0.5, 0, 0.5, 0.74, 1.1, 0.6, 0xf2efe9);
      for (let r = 0; r < 7; r++) for (let c = 0; c < 4; c++) { const x = 0.23 + c * 0.18, y = 0.12 + r * 0.13; g.box(x, y, 0.8, 0.15, 0.1, 0.01, 0xdcd6cc); g.cyl(x, y + 0.05, 0.806, 0.035, 0.035, 0.002, 8, 0x223344, (r * 4 + c) % 3 ? 0xffe2b0 : null); }
      g.box(0.5, 1.1, 0.5, 0.78, 0.03, 0.64, 0xbc002d);
    } },
  { id: 'jp_catcafe', culture: 'japanese', name: 'Cat Café', icon: '🐈', size: [1, 1], cost: 650, upkeep: 5,
    fx: { service: 'fun', radius: 4, income: 70, attract: 1 },
    desc: 'Pay ₳15 to be ignored by twelve cats. Best value in the republic. The cats are unionised and on a permanent nap strike.',
    sign: [{ t: 'NEKO CAFÉ', s: 'ねこカフェ · 12 cats · 0 interest', bg: '#ffd6e2', fg: '#5a2a3a', x: 0.5, y: 0.47, z: 0.77, w: 0.56, h: 0.13 }],
    model(g) {
      shell(g, { w: 0.74, d: 0.6, h: 0.42, wall: 0xfff5f8, trim: 0xffb7c5, glass: 0x5a3a4a, lit: 0xffe0b0 });
      g.box(0.5, 0.42, 0.45, 0.6, 0.12, 0.4, 0xffb7c5);
      for (const s of [-1, 1]) g.cone(0.5 + s * 0.16, 0.54, 0.45, 0.07, 0.12, 4, 0xffb7c5); // cat ears on the roof
      for (const [x, c] of [[0.25, 0xf4a460], [0.38, 0x333333], [0.72, 0xffffff]]) { g.sphere(x, 0.03, 0.88, 0.03, c, null, 0, 6, 4); g.sphere(x + 0.03, 0.05, 0.88, 0.018, c, null, 0, 6, 4); }
    } },

  // ================= LITTLE SEOUL =================
  { id: 'kr_bbq', culture: 'korean', name: 'K-BBQ', icon: '🥓', size: [1, 1], cost: 700, upkeep: 0,
    fx: { income: 120, jobs: 6, service: 'fun', radius: 4, attract: 2 },
    desc: 'Grill your own pork belly, wrap it in lettuce, add soju. Your clothes will smell like this until 2031. Worth it.',
    sign: [{ t: '고기 K-BBQ', s: 'samgyeopsal · soju · regret', bg: '#cd2e3a', fg: '#ffffff', x: 0.5, y: 0.46, z: 0.765, w: 0.6, h: 0.12 }],
    anim: 'steam',
    model(g) {
      shell(g, { w: 0.74, d: 0.6, h: 0.4, wall: 0xf5f5f5, trim: 0x34495e, glass: 0x3a2a1a, lit: 0xffb060 });
      for (const x of [0.28, 0.72]) { g.cyl(x, 0, 0.9, 0.05, 0.05, 0.05, 8, 0x555555); g.cyl(x, 0.05, 0.9, 0.035, 0.035, 0.005, 8, 0x222222, 0xff5a20); g.cyl(x, 0.08, 0.9, 0.008, 0.008, 0.25, 4, 0xaaaaaa); }
      g.box(0.85, 0, 0.3, 0.08, 0.6, 0.08, 0x888888);
    } },
  { id: 'kr_kpop', culture: 'korean', name: 'K-Pop Academy', icon: '🎶', size: [2, 2], cost: 4500, upkeep: 40, unlockPop: 400,
    fx: { tourism: 30, income: 450, jobs: 20, service: 'education', radius: 8, attract: 3 },
    desc: 'Trainees practise 14 hours a day. Debut group: AUGUST BOYZ (9 members, 1 is a hologram). The fan club already has a fan club.',
    sign: [{ t: 'AUGUST BOYZ', s: 'DEBUT TONIGHT · 9 members · 1 hologram', bg: ['#ff6fb5', '#b04cff', '#3ef0ff'], fg: '#ffffff', x: 1, y: 1.05, z: 1.47, w: 1.3, h: 0.5, font: '900 66px Inter, Arial, sans-serif', scroll: true }],
    model(g) {
      g.box(1, 0, 1, 1.5, 1.4, 0.9, 0xe8eef3);
      g.windows(1, 0, 1, 1.5, 0.9, 7, 0.19, { glass: 0x2a3a5a, lit: 0xffe0ff, litProb: 0.8, seed: 55, band: true, winH: 0.45 });
      g.box(1, 0.78, 1.455, 1.4, 0.56, 0.02, 0x111111);
      g.box(1, 1.4, 1, 1.54, 0.05, 0.94, 0x34495e);
      g.box(1, 0, 1.75, 1.6, 0.06, 0.4, 0xdfe7ef);
      for (let k = 0; k < 5; k++) g.box(0.4 + k * 0.3, 0.06, 1.75, 0.03, 0.03, 0.03, 0xffffff, [0xff6fb5, 0x3ef0ff, 0xb04cff, 0xffe14a, 0x5cff8f][k], 0, 1);
    } },
  { id: 'kr_pcbang', culture: 'korean', name: 'PC Bang', icon: '🎮', size: [1, 1], cost: 650, upkeep: 5,
    fx: { income: 100, jobs: 3, service: 'fun', radius: 4, attract: 1 },
    desc: '200 gaming PCs, instant ramyeon delivered to your seat, and pro players who have not seen daylight since 2019.',
    sign: [{ t: 'PC방', s: 'PC BANG · 24H · 1000 FPS', bg: '#0a0a2a', fg: '#3ef0ff', x: 0.5, y: 0.75, z: 0.815, w: 0.56, h: 0.14 }],
    model(g) {
      g.box(0.5, 0, 0.5, 0.74, 0.86, 0.6, 0xdfe7ef);
      g.windows(0.5, 0, 0.5, 0.74, 0.6, 4, 0.2, { glass: 0x0a0a2a, lit: 0x6a5cff, litProb: 1, seed: 9, band: true, winH: 0.5 });
      stackedSigns(g, { z1: 0.8 }, 0.5, 0.06, 2, [0xff6fb5, 0xffe14a], 0.6, 0.06);
      g.box(0.5, 0.86, 0.5, 0.78, 0.03, 0.64, 0x34495e);
    } },

  // ================= LITTLE ITALY =================
  { id: 'it_pizza', culture: 'italian', name: 'Pizzeria Nonna', icon: '🍕', size: [1, 1], cost: 650, upkeep: 0,
    fx: { income: 110, jobs: 6, service: 'fun', radius: 5, attract: 2 },
    desc: 'Wood-fired since 1952 (the oven moved here, Nonna did not). Pineapple requests are reported directly to the authorities.',
    sign: [{ t: 'PIZZERIA NONNA', s: 'forno a legna · no pineapple', bg: '#f6e7c1', fg: '#ce2b37', x: 0.5, y: 0.47, z: 0.765, w: 0.62, h: 0.12, border: '#009246' }],
    anim: 'steam',
    model(g) {
      shell(g, { w: 0.74, d: 0.6, h: 0.42, wall: 0xe9b872, trim: 0xf6e7c1, glass: 0x5a2a1a, lit: 0xffa050 });
      g.pyramid(0.5, 0.445, 0.45, 0.78, 0.64, 0.12, 0xb5532a);
      g.box(0.78, 0.44, 0.3, 0.08, 0.2, 0.08, 0xb5532a);
      stripedAwning(g, 0.13, 0.87, 0.3, 0.75, 0.1, 0x009246, 0xffffff, 7);
      tables(g, [0.25, 0.75], 0.92, 0xffffff, 0xce2b37);
    } },
  { id: 'it_espresso', culture: 'italian', name: 'Espresso Bar', icon: '☕', size: [1, 1], cost: 450, upkeep: 0,
    fx: { income: 80, jobs: 3, cDemand: 1, service: 'fun', radius: 3, attract: 1 },
    desc: 'Standing room only, 40 seconds per visit. Ordering a cappuccino after 11 am is a crime punishable by disappointed looks.',
    sign: [{ t: 'BAR ESPRESSO', s: 'no cappuccino after 11:00', bg: '#1b1b1b', fg: '#f6e7c1', x: 0.5, y: 0.42, z: 0.765, w: 0.56, h: 0.11 }],
    model(g) {
      shell(g, { w: 0.74, d: 0.6, h: 0.36, wall: 0xf2d0a4, trim: 0x2f6b3f, glass: 0x3a2a1a, lit: 0xffc070 });
      g.pyramid(0.5, 0.385, 0.45, 0.78, 0.64, 0.1, 0xb5532a);
      for (const x of [0.25, 0.7]) { g.cyl(x, 0, 0.9, 0.025, 0.025, 0.09, 6, 0x1b1b1b); g.cyl(x, 0.09, 0.9, 0.035, 0.035, 0.006, 8, 0xffffff); }
      flagV(g, 0.12, 0.34, 0.78, 0.1, 0.06, [0x009246, 0xffffff, 0xce2b37]);
    } },
  { id: 'it_vespa', culture: 'italian', name: 'Vespa Dealer', icon: '🛵', size: [1, 1], cost: 900, upkeep: 5,
    fx: { income: 130, jobs: 4, landValue: 4, radius: 4, attract: 1 },
    desc: 'Scooters in seven pastel colours. Traffic rules sold separately (out of stock since 1961).',
    sign: [{ t: 'SCOOTERI', s: 'la dolce vita · 0% interest', bg: '#9fd8c8', fg: '#1b1b1b', x: 0.5, y: 0.47, z: 0.765, w: 0.56, h: 0.12 }],
    model(g) {
      shell(g, { w: 0.74, d: 0.6, h: 0.42, wall: 0xf6e7c1, trim: 0xb5532a, glass: 0x3a6d8a, lit: 0xfff0c0 });
      const cols = [0x9fd8c8, 0xffb7c5, 0xf2d16b, 0xce2b37];
      cols.forEach((c, k) => sub(g, () => { g.box(0, 0.015, 0, 0.09, 0.03, 0.04, c); g.box(0.01, 0.045, 0, 0.04, 0.02, 0.035, c); g.box(-0.04, 0.035, 0, 0.004, 0.035, 0.04, 0x333333); cylAxis(g, -0.035, 0.012, 0, 0.012, 0.01, 'z', 6, 0x111111); cylAxis(g, 0.035, 0.012, 0, 0.012, 0.01, 'z', 6, 0x111111); }, 0.17 + k * 0.22, 0, 0.9, 0.3));
    } },

  // ================= KLEINDEUTSCHLAND =================
  { id: 'de_biergarten', culture: 'german', name: 'Biergarten', icon: '🍺', size: [2, 2], cost: 2500, upkeep: 20,
    fx: { service: 'fun', radius: 9, happiness: 1, income: 300, jobs: 15, attract: 3 },
    desc: 'Litre glasses, pretzels the size of steering wheels and a brass band. Closes at 22:00 sharp — the neighbours have a form for that.',
    sign: [{ t: 'BIERGARTEN', s: 'Prost! · Ruhezeit ab 22:00', bg: '#2a6fdb', fg: '#ffffff', x: 1, y: 0.55, z: 0.65, w: 0.8, h: 0.13, border: '#ffffff' }],
    model(g) {
      g.box(1, 0, 1, 1.94, 0.012, 1.94, 0xc9b38a);
      g.box(1, 0, 0.35, 1.4, 0.4, 0.55, 0xf4efe6);
      fachwerk(g, { z1: 0.625, cx: 1 }, 0.3, 1.7, 0.02, 0.4, 2);
      g.gable(1, 0.4, 0.35, 1.46, 0.62, 0.26, 0x7a2e1f);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
        const x = 0.55 + c * 0.9, z = 0.95 + r * 0.32;
        g.box(x, 0.06, z, 0.6, 0.01, 0.1, 0xc9a06a); for (const dz of [-0.09, 0.09]) g.box(x, 0.035, z + dz, 0.6, 0.008, 0.04, 0xc9a06a);
        for (const dx of [-0.2, 0.2]) g.box(x + dx, 0, z, 0.02, 0.06, 0.08, 0x8a6a42);
        for (let q = 0; q < 3; q++) { g.cyl(x - 0.15 + q * 0.15, 0.07, z, 0.012, 0.01, 0.035, 5, 0xf2c14e); g.cyl(x - 0.15 + q * 0.15, 0.105, z, 0.012, 0.012, 0.008, 5, 0xffffff); }
      }
      // maypole
      g.cyl(1.85, 0, 1.85, 0.012, 0.018, 0.9, 6, 0xffffff);
      for (let k = 0; k < 6; k++) g.cyl(1.85, 0.1 + k * 0.13, 1.85, 0.0195, 0.0195, 0.06, 6, 0x2a7fd4);
      g.cone(1.85, 0.9, 1.85, 0.06, 0.1, 6, 0x2f6b3f);
      for (let k = 0; k < 3; k++) bulbs(g, 0.1, 1.9, 0.35, 0.9 + k * 0.33, 6, 0xffe08a);
    } },
  { id: 'de_amt', culture: 'german', name: 'Bürgeramt', icon: '📋', size: [1, 1], cost: 1500, upkeep: 60,
    fx: { jobs: 25, freedom: -2, attract: 1 },
    desc: 'Appointments available in 2031. Bring form A38, three passport photos and a stamped confirmation that you own a stamp. Reduces Freedom (−2). Very orderly though.',
    sign: [{ t: 'BÜRGERAMT', s: 'Termine ab 2031 · Wartenummer 4.711', bg: '#f4f4f4', fg: '#1b1b1b', x: 0.5, y: 0.58, z: 0.8, w: 0.6, h: 0.1, border: '#000000' }],
    model(g) {
      g.box(0.5, 0, 0.5, 0.8, 0.66, 0.56, 0xd6cfc4);
      g.windows(0.5, 0, 0.5, 0.8, 0.56, 3, 0.2, { cols: 5, colsZ: 3, glass: 0x35586e, lit: 0xf0f8ff, litProb: 0.95, seed: 4 });
      g.box(0.5, 0.66, 0.5, 0.84, 0.03, 0.6, 0x4a4a4a);
      flagPole(g, 0.1, 0.9, 0.5, (x, y, z) => flag(g, x, y, z, 0.12, 0.075, [0x000000, 0xdd0000, 0xffce00]));
      for (let k = 0; k < 6; k++) g.box(0.3 + k * 0.06, 0, 0.88 + (k % 2) * 0.01, 0.02, 0.06, 0.02, [0x2a6fdb, 0x6b4423, 0x3b5b2e, 0x7d8597, 0x1b1b1b, 0xc8102e][k]); // the queue (since 6 am)
      recycleBins(g, 0.72, 0.93);
    } },
  { id: 'de_bakery', culture: 'german', name: 'Bäckerei', icon: '🥨', size: [1, 1], cost: 500, upkeep: 0,
    fx: { income: 80, jobs: 4, service: 'fun', radius: 3, landValue: 4, attract: 1 },
    desc: '47 kinds of bread, all dense enough to stop a bullet. Opens at 6:00, sold out of Brezeln at 6:05.',
    sign: [{ t: 'BÄCKEREI', s: 'seit 1871 · Brot ist Leben', bg: '#6b4423', fg: '#ffe2a8', x: 0.42, y: 0.34, z: 0.765, w: 0.5, h: 0.1 }],
    model(g) {
      shell(g, { x: 0.45, w: 0.7, d: 0.6, h: 0.42, wall: 0xf4efe6, trim: 0x4a2c17, glass: 0x5a3a1a, lit: 0xffc070 });
      fachwerk(g, { z1: 0.75, cx: 0.45 }, 0.1, 0.8, 0.28, 0.42, 1);
      steepRoof(g, { cx: 0.45, cz: 0.45, sx: 0.7, sz: 0.6 }, 0.42, 0.26, 0x7a2e1f);
      seg(g, 0.85, 0.35, 0.75, 0.85, 0.35, 0.85, 0.008, 0x222222);
      const pr = new THREE.TorusGeometry(0.04, 0.012, 4, 10); pr.translate(0.85, 0.3, 0.84); g._add(pr, 0xb5651d); // the pretzel
    } },

  // ================= LITTLE TEXAS =================
  { id: 'us_diner', culture: 'american', name: 'Freedom Burger Diner', icon: '🍔', size: [2, 1], cost: 1400, upkeep: 10,
    fx: { income: 220, jobs: 12, service: 'fun', radius: 5, freedom: 1, attract: 2 },
    desc: 'Burgers bigger than your head, bottomless coffee, and tips start at 30%. The milkshake has its own zip code.',
    sign: [{ t: 'EAT', bg: '#b22234', fg: '#ffffff', x: 1.72, y: 0.62, z: 0.55, w: 0.22, h: 0.16, font: '900 90px Inter, Arial, sans-serif' },
      { t: 'FREEDOM BURGER', s: 'open 25 hrs a day', bg: '#ffffff', fg: '#b22234', x: 0.85, y: 0.4, z: 0.79, w: 0.9, h: 0.11, border: '#3c3b6e' }],
    model(g) {
      g.box(0.85, 0, 0.5, 1.5, 0.34, 0.56, 0xd8dde2);
      g.box(0.85, 0.08, 0.782, 1.5, 0.04, 0.01, 0xb22234);
      g.quad(0.85, 0.2, 0.785, 1.3, 0.12, 0, 1, 0x35586e, 0xfff0c0);
      g.box(0.85, 0.335, 0.5, 1.56, 0.02, 0.62, 0xb22234, 0xff2a2a, 0, 1);
      g.box(1.72, 0, 0.5, 0.03, 0.55, 0.03, 0x888888);
      car(g, 0.4, 0, 0.92, 0.3, 0x3c3b6e, { pickup: true });
      pole(g, 1.9, 0, 0.9, 0.6, 0xe5e5e5); usFlag(g, 1.904, 0.58, 0.9, 0.16, 0.1);
    } },
  { id: 'us_bbq', culture: 'american', name: 'BBQ Pit', icon: '🍖', size: [1, 1], cost: 700, upkeep: 0,
    fx: { income: 120, jobs: 5, attract: 2 },
    desc: 'Brisket smoked for 18 hours by a man named Earl who has not spoken since 1997. Sauce is considered cheating.',
    sign: [{ t: "EARL'S BBQ", s: 'smoked 18 hrs · no sauce', bg: '#3a2414', fg: '#ffcc66', x: 0.45, y: 0.4, z: 0.735, w: 0.56, h: 0.12 }],
    anim: 'steam',
    model(g) {
      g.box(0.45, 0, 0.45, 0.66, 0.34, 0.56, 0x8a5a3a);
      g.gable(0.45, 0.34, 0.45, 0.72, 0.62, 0.14, 0x5c3d2e);
      g.quad(0.45, 0.17, 0.735, 0.4, 0.12, 0, 1, 0x3a2a1a, 0xffb060);
      cylAxis(g, 0.8, 0.1, 0.85, 0.06, 0.22, 'x', 8, 0x1b1b1b); g.box(0.8, 0, 0.85, 0.2, 0.06, 0.008, 0x333333);
      g.box(0.92, 0.1, 0.85, 0.03, 0.2, 0.03, 0x1b1b1b);
      for (let k = 0; k < 4; k++) g.box(0.2 + k * 0.08, 0, 0.92, 0.06, 0.06, 0.06, 0x8a6a42); // firewood
    } },
  { id: 'us_chapel', culture: 'american', name: 'Drive-thru Wedding Chapel', icon: '💒', size: [2, 1], cost: 1600, upkeep: 10,
    fx: { income: 200, happiness: 1, tourism: 12, rDemand: 3, attract: 2 },
    desc: 'Married in 4 minutes without leaving your pickup. An Elvis impersonator officiates. Divorce lane coming soon.',
    sign: [{ t: 'DRIVE-THRU', s: 'WEDDINGS · 4 min · Elvis incl.', bg: '#ff4fa3', fg: '#ffffff', x: 0.55, y: 0.64, z: 0.76, w: 0.66, h: 0.14, border: '#ffffff' }],
    model(g) {
      g.box(0.55, 0, 0.45, 0.8, 0.42, 0.6, 0xffffff);
      g.gable(0.55, 0.42, 0.45, 0.86, 0.66, 0.2, 0xff8fc0, 0);
      g.box(0.55, 0.42, 0.72, 0.12, 0.36, 0.1, 0xffffff); g.cone(0.55, 0.78, 0.72, 0.08, 0.22, 4, 0xff8fc0);
      g.box(1.35, 0.28, 0.5, 0.7, 0.03, 0.6, 0xff4fa3, 0xff4fa3, 0, 0);
      for (const x of [1.05, 1.65]) for (const z of [0.24, 0.76]) g.cyl(x, 0, z, 0.012, 0.012, 0.28, 5, 0xffffff);
      g.box(1.35, 0.005, 0.5, 0.66, 0.004, 0.7, 0xff9ac8);
      car(g, 1.35, 0, 0.5, 0.32, 0xffffff, { pickup: true, roof: 0xffffff });
      for (const x of [1.2, 1.5]) g.sphere(x, 0.32, 0.5, 0.04, 0xff4fa3, null, 0, 6, 4);
    } },

  // ================= LITTLE DUBAI =================
  { id: 'ae_souk', culture: 'emirati', name: 'Gold Souk', icon: '💰', size: [2, 2], cost: 6000, upkeep: 30, unlockPop: 600,
    fx: { income: 900, tourism: 30, landValue: 15, radius: 8, jobs: 20, attract: 4 },
    desc: 'Necklaces heavier than toddlers, bargaining in five currencies, and even the shopping bags are 18-carat.',
    sign: [{ t: 'GOLD SOUK', s: '24 carat or nothing · haggling encouraged', bg: '#1b1b1b', fg: '#ffd34d', x: 1, y: 0.86, z: 1.82, w: 0.9, h: 0.15, border: '#d4af37' }],
    model(g) {
      g.box(1, 0, 1, 1.8, 0.62, 1.6, 0xf3e5c8);
      g.box(1, 0.62, 1, 1.86, 0.05, 1.66, 0xd4af37);
      arches(g, { cx: 1, sx: 1.7, z1: 1.8 }, 5, 0, 0.36, 0xd4af37);
      g.quad(1, 0.2, 1.805, 1.6, 0.36, 0, 1, 0x5a3a1a, 0xffd36a);
      dome(g, 1, 0.67, 1, 0.42, 0xd4af37, 12);
      g.cyl(1, 1.08, 1, 0.003, 0.012, 0.15, 4, 0xd4af37);
      for (const x of [0.2, 1.8]) { g.cyl(x, 0, 1.75, 0.05, 0.06, 0.95, 8, 0xf3e5c8); dome(g, x, 0.95, 1.75, 0.07, 0xd4af37); }
      for (let k = 0; k < 5; k++) g.box(0.3 + k * 0.35, 0.66, 1.85, 0.06, 0.03, 0.01, 0xffd700, 0xffd700, 0, 1);
      palm(g, 0.15, 0, 0.2, 0.55); palm(g, 1.85, 0, 0.2, 0.55);
    } },
  { id: 'ae_shawarma', culture: 'emirati', name: 'Shawarma King', icon: '🌯', size: [1, 1], cost: 500, upkeep: 0,
    fx: { income: 100, jobs: 4, service: 'fun', radius: 4, attract: 2 },
    desc: 'Open until 4 am, with garlic sauce strong enough to repel tax collectors. Rated #1 by everyone leaving a nightclub.',
    sign: [{ t: 'SHAWARMA KING', s: 'open till 4 am · extra garlic', bg: '#00732f', fg: '#ffffff', x: 0.5, y: 0.45, z: 0.765, w: 0.62, h: 0.12, border: '#d4af37' }],
    model(g) {
      shell(g, { w: 0.74, d: 0.6, h: 0.4, wall: 0xfaf3e0, trim: 0xd4af37, glass: 0x5a3a1a, lit: 0xffc070 });
      g.cyl(0.3, 0.06, 0.73, 0.035, 0.025, 0.14, 8, 0x9a5a2a); g.cyl(0.3, 0.06, 0.73, 0.004, 0.004, 0.18, 3, 0xcccccc); // the spit
      g.box(0.5, 0.4, 0.45, 0.78, 0.02, 0.64, 0xd4af37);
      tables(g, [0.25, 0.75], 0.92, 0xffffff);
    } },
  { id: 'ae_supercar', culture: 'emirati', name: 'Supercar Showroom', icon: '🏎️', size: [2, 1], cost: 5000, upkeep: 20, unlockPop: 800,
    fx: { income: 600, landValue: 10, radius: 6, freedom: 1, tourism: 10, attract: 3 },
    desc: 'Gold-wrapped Italian supercars on a turntable. The police cars here are faster than yours. Financing available in camels.',
    sign: [{ t: 'HYPERCARS', s: 'gold wrap included', bg: '#111111', fg: '#d4af37', x: 1, y: 0.4, z: 0.54, w: 0.9, h: 0.1 }],
    anim: 'turntable',
    model(g) {
      g.box(1, 0, 0.33, 1.84, 0.46, 0.4, 0x23313f);
      g.quad(1, 0.21, 0.535, 1.76, 0.38, 0, 1, 0x9fc4d8, 0xf0f8ff);
      for (let k = 0; k < 5; k++) g.box(0.2 + k * 0.4, 0, 0.535, 0.02, 0.44, 0.02, 0xd4af37);
      g.box(1, 0.46, 0.4, 1.9, 0.03, 0.62, 0xd4af37);
      for (const x of [0.1, 1.9]) g.cyl(x, 0, 0.68, 0.012, 0.012, 0.46, 5, 0xd4af37);
      g.box(1, 0, 0.78, 1.84, 0.012, 0.36, 0xeeeeee);
      g.cyl(1, 0.012, 0.76, 0.26, 0.27, 0.025, 16, 0x1b1b1b, 0xd4af37, 0);
      car(g, 0.35, 0.012, 0.8, 0.26, 0xff7a00, {}); car(g, 1.65, 0.012, 0.8, 0.26, 0x9be22d, {});
    } },

  // ================= HYGGE QUARTER =================
  { id: 'dk_smorrebrod', culture: 'danish', name: 'Smørrebrød Hygge Café', icon: '🥪', size: [1, 1], cost: 600, upkeep: 0,
    fx: { service: 'fun', radius: 5, income: 90, jobs: 5, attract: 2 },
    desc: 'Open sandwiches built with surgical precision, candles lit at 2 pm, and Danes complaining about weather they secretly love. Hygge level: maximum.',
    sign: [{ t: 'SMØRREBRØD', s: 'hygge · candles · rugbrød', bg: '#f7f1e3', fg: '#c8102e', x: 0.5, y: 0.38, z: 0.765, w: 0.56, h: 0.1 }],
    model(g) {
      shell(g, { w: 0.74, d: 0.6, h: 0.42, wall: 0xf2c14e, trim: 0xffffff, glass: 0x5a3a1a, lit: 0xffb060 });
      gableFrontAt(g, 0.5, 0.75, 0.74, 0.42, 0.24, 0xf2c14e);
      g.gable(0.5, 0.42, 0.45, 0.6, 0.76, 0.24, 0x3a3a3a, Math.PI / 2);
      for (const x of [0.25, 0.75]) { g.cyl(x, 0, 0.9, 0.03, 0.03, 0.045, 6, 0xffffff); g.cyl(x, 0.045, 0.9, 0.006, 0.006, 0.02, 4, 0xfff8e0, 0xffb040); }
      g.box(0.5, 0, 0.84, 0.06, 0.03, 0.03, 0x8a6a42);
    } },
  { id: 'dk_bikes', culture: 'danish', name: 'Bike Shop', icon: '🚲', size: [1, 1], cost: 500, upkeep: 0,
    fx: { income: 70, jobs: 3, landValue: 4, radius: 4, rDemand: 1, attract: 1 },
    desc: 'In Copenhagen there are more bikes than people. This shop is working hard to fix the imbalance. Cargo bikes for your 3 future kids.',
    sign: [{ t: 'CYKLER', s: 'bikes · cargo bikes · more bikes', bg: '#2a9d8f', fg: '#ffffff', x: 0.5, y: 0.38, z: 0.765, w: 0.5, h: 0.1 }],
    model(g) {
      shell(g, { w: 0.74, d: 0.6, h: 0.42, wall: 0x5fa8d3, trim: 0xffffff, glass: 0x35586e, lit: 0xfff0c0 });
      gableFrontAt(g, 0.5, 0.75, 0.74, 0.42, 0.24, 0x5fa8d3);
      g.gable(0.5, 0.42, 0.45, 0.6, 0.76, 0.24, 0x3a3a3a, Math.PI / 2);
      const cols = [0xc8102e, 0x1b1b1b, 0xf2c14e, 0x2a9d8f, 0xffffff];
      for (let k = 0; k < 5; k++) bike(g, 0.12 + k * 0.17, 0, 0.9, cols[k], Math.PI / 2);
    } },
  { id: 'dk_bakery', culture: 'danish', name: 'Pastry Bakery', icon: '🥐', size: [1, 1], cost: 550, upkeep: 0,
    fx: { income: 90, jobs: 4, service: 'fun', radius: 3, attract: 1 },
    desc: 'Cinnamon snails, "Danish" pastries (here they are called Viennese bread — don\'t ask) and the smell of butter for a 200 m radius.',
    sign: [{ t: 'BAGERI', s: 'kanelsnegle · wienerbrød', bg: '#c8102e', fg: '#ffffff', x: 0.5, y: 0.38, z: 0.765, w: 0.5, h: 0.1 }],
    model(g) {
      shell(g, { w: 0.74, d: 0.6, h: 0.42, wall: 0xe86a33, trim: 0xffffff, glass: 0x5a3a1a, lit: 0xffc070 });
      gableFrontAt(g, 0.5, 0.75, 0.74, 0.42, 0.24, 0xe86a33);
      g.gable(0.5, 0.42, 0.45, 0.6, 0.76, 0.24, 0x3a3a3a, Math.PI / 2);
      const pr = new THREE.TorusGeometry(0.04, 0.012, 4, 10); pr.translate(0.86, 0.3, 0.83); g._add(pr, 0xd4a017, 0xffd060); // golden kringle sign
      seg(g, 0.86, 0.36, 0.75, 0.86, 0.36, 0.83, 0.008, 0x222222);
      flagPole(g, 0.08, 0.9, 0.42, (x, y, z) => nordicFlag(g, x, y, z, 0.1, 0.07, 0xc8102e, 0xffffff));
    } },
];

// Danish gable front helper (for shells)
function gableFrontAt(g, cx, fz, w, y, h, col) {
  g.gable(cx, y, fz - 0.02, 0.04, w, h, col, Math.PI / 2);
  seg(g, cx - w / 2, y, fz + 0.003, cx, y + h, fz + 0.003, 0.014, 0xffffff);
  seg(g, cx + w / 2, y, fz + 0.003, cx, y + h, fz + 0.003, 0.014, 0xffffff);
  g.quad(cx, y + h * 0.38, fz + 0.004, 0.05, 0.06, 0, 1, 0x35586e, 0xffd28a);
}
function tukTuk(g, x, z, c, ry) {
  sub(g, () => {
    g.box(0, 0.02, 0, 0.13, 0.05, 0.07, c);
    g.box(0.015, 0.075, 0, 0.11, 0.008, 0.08, 0x2d2a7a);
    for (const zz of [-0.035, 0.035]) seg(g, 0.06, 0.02, zz, 0.06, 0.075, zz, 0.005, 0x222222);
    seg(g, -0.04, 0.07, -0.035, -0.04, 0.075, -0.035, 0.005, 0x222222);
    cylAxis(g, 0.055, 0.02, 0, 0.018, 0.012, 'z', 6, 0x111111); cylAxis(g, -0.045, 0.02, -0.035, 0.018, 0.012, 'z', 6, 0x111111); cylAxis(g, -0.045, 0.02, 0.035, 0.018, 0.012, 'z', 6, 0x111111);
    g.box(0.068, 0.04, 0, 0.004, 0.012, 0.03, 0xffffee, 0xfff2c0);
  }, x, 0, z, ry);
}

// ------------------------------------------------------------------ registration
export const SHOP_IDS = [];
export const SHOPS_BY_CULTURE = {};
for (const s of SHOPS) {
  const c = C(s.culture);
  const def = registerBuilding({
    id: s.id, name: s.name, cat: 'culture', culture: s.culture, icon: s.icon, size: s.size, cost: s.cost, upkeep: s.upkeep || 0,
    unlockPop: s.unlockPop || 0, model: s.id, fx: s.fx,
    desc: `${s.desc} 📍 Must be built in ${c.district}.`,
  });
  MODELS[s.id] = (g, b) => { try { s.model(g, b); } catch (e) { console.warn('culture model failed', s.id, e); g.box(0.5, 0, 0.5, 0.6, 0.4, 0.6, 0xff00ff); } };
  EXTRAS[s.id] = (b, game) => makeExtra(s, b, game);
  SHOP_IDS.push(s.id);
  (SHOPS_BY_CULTURE[s.culture] || (SHOPS_BY_CULTURE[s.culture] = [])).push(def);
}

// ------------------------------------------------------------------ extras: signs + cheap animations
const shared = {};
function sharedMat(key, mk) { return shared[key] || (shared[key] = mk()); }
function makeExtra(s, b, game) {
  const root = new THREE.Group();
  const pivot = new THREE.Group(); root.add(pivot);
  const inner = new THREE.Group(); pivot.add(inner);
  pivot.position.set(b.w / 2, 0, b.h / 2); inner.position.set(-b.w / 2, 0, -b.h / 2);
  for (const sg of s.sign || []) {
    const m = signMesh(sg.t, { bg: sg.bg, fg: sg.fg, border: sg.border || null, sub: sg.s || null, font: sg.font || undefined, w: sg.w2 || Math.min(1024, Math.max(128, Math.round(128 * sg.w / sg.h / 32) * 32)), h: sg.w2 || 128 }, sg.w, sg.h);
    m.position.set(sg.x, sg.y, sg.z); if (sg.ry) m.rotation.y = sg.ry;
    if (sg.scroll) { m.material = m.material.clone(); m.material.map = m.material.map.clone(); m.material.map.wrapS = THREE.RepeatWrapping; m.material.map.needsUpdate = true; m.userData.scroll = true; }
    inner.add(m);
  }
  const upd = [];
  const A = s.anim;
  if (A === 'steam') {
    const mat = sharedMat('steam', () => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }));
    const geo = sharedMat('steamGeo', () => new THREE.IcosahedronGeometry(0.05, 0));
    const puffs = [];
    const sx = s.id === 'ru_banya' ? 0.62 : s.id === 'jm_jerk' ? 0.73 : s.id === 'kr_bbq' ? 0.85 : s.id === 'it_pizza' ? 0.78 : 0.92, sz = s.id === 'ru_banya' ? 0.36 : s.id === 'jm_jerk' ? 0.88 : s.id === 'kr_bbq' ? 0.3 : s.id === 'it_pizza' ? 0.3 : 0.85;
    const sy = s.id === 'ru_banya' ? 0.6 : s.id === 'jm_jerk' ? 0.16 : s.id === 'kr_bbq' ? 0.6 : s.id === 'it_pizza' ? 0.64 : 0.3;
    for (let k = 0; k < 3; k++) { const p = new THREE.Mesh(geo, mat); p.castShadow = false; inner.add(p); puffs.push(p); }
    const ph = (b.id * 0.37) % 1;
    upd.push((dt, t) => { for (let k = 0; k < 3; k++) { const f = (t * 0.35 + k / 3 + ph) % 1; const p = puffs[k]; p.position.set(sx + Math.sin(t + k) * 0.03 * f, sy + f * 0.45, sz + f * 0.05); p.scale.setScalar(0.4 + f * 1.4); } });
  } else if (A === 'ball') {
    const ball = new THREE.Mesh(sharedMat('ballGeo', () => new THREE.SphereGeometry(0.018, 8, 6)), sharedMat('white', () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 })));
    const kids = [];
    const kc = [0xffdf00, 0x009c3b, 0xffdf00, 0x009c3b];
    for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(sharedMat('kidGeo', () => new THREE.CapsuleGeometry(0.014, 0.04, 2, 6)), sharedMat('kid' + k, () => new THREE.MeshStandardMaterial({ color: kc[k] }))); inner.add(m); kids.push(m); }
    inner.add(ball);
    upd.push((dt, t) => {
      const a = t * 0.9;
      const bx = 1 + Math.sin(a) * 0.6, bz = 1 + Math.sin(a * 1.7) * 0.35;
      ball.position.set(bx, 0.035 + Math.abs(Math.sin(t * 4)) * 0.08, bz);
      for (let k = 0; k < 4; k++) { const kx = 1 + Math.sin(a - 0.3 - k * 0.9) * 0.62, kz = 1 + Math.sin((a - 0.3 - k * 0.9) * 1.7) * 0.37 + (k - 1.5) * 0.06; kids[k].position.set(kx, 0.04, kz); }
    });
  } else if (A === 'runner') {
    const mats = [0xfed100, 0x009b3a, 0xd7263d].map((c, k) => sharedMat('run' + k, () => new THREE.MeshStandardMaterial({ color: c })));
    const rs = mats.map(m => { const r = new THREE.Mesh(sharedMat('kidGeo', () => new THREE.CapsuleGeometry(0.014, 0.04, 2, 6)), m); inner.add(r); return r; });
    upd.push((dt, t) => { rs.forEach((r, k) => { const a = t * (1.6 - k * 0.12) + k * 0.4; r.position.set(1 + Math.cos(a) * (0.7 + k * 0.05), 0.045, 1 + Math.sin(a) * (0.66 + k * 0.05)); }); });
  } else if (A === 'tuktuk') {
    const g = new THREE.Group(); inner.add(g);
    const body = new THREE.Mesh(sharedMat('ttGeo', () => new THREE.BoxGeometry(0.13, 0.06, 0.07)), sharedMat('ttMat', () => new THREE.MeshStandardMaterial({ color: 0xff8c1a })));
    const roof = new THREE.Mesh(sharedMat('ttRoof', () => new THREE.BoxGeometry(0.12, 0.01, 0.08)), sharedMat('ttRoofM', () => new THREE.MeshStandardMaterial({ color: 0x2d2a7a })));
    body.position.y = 0.05; roof.position.y = 0.11; g.add(body, roof);
    upd.push((dt, t) => { const a = t * 0.8; g.position.set(1 + Math.cos(a) * 0.75, 0, 0.62 + Math.sin(a) * 0.22); g.rotation.y = -a - Math.PI / 2; });
  } else if (A === 'spinDoll') {
    const doll = new THREE.Mesh(sharedMat('dollGeo', () => {
      const pts = [[0.001, 0], [0.07, 0.005], [0.085, 0.06], [0.075, 0.13], [0.055, 0.17], [0.06, 0.21], [0.05, 0.26], [0.02, 0.285], [0.001, 0.29]].map(([r, y]) => new THREE.Vector2(r, y));
      return new THREE.LatheGeometry(pts, 12);
    }), sharedMat('dollMat', () => {
      const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d');
      x.fillStyle = '#c8102e'; x.fillRect(0, 0, 128, 128);
      x.fillStyle = '#ffd34d'; x.fillRect(0, 70, 128, 6); x.fillRect(0, 30, 128, 5);
      x.fillStyle = '#f6dccb'; x.beginPath(); x.ellipse(32, 30, 18, 14, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#2a2a2a'; x.fillRect(26, 27, 3, 3); x.fillRect(36, 27, 3, 3); x.fillStyle = '#e0405a'; x.fillRect(29, 35, 6, 2);
      x.fillStyle = '#ff6fb5'; x.beginPath(); x.arc(22, 33, 3, 0, 7); x.arc(42, 33, 3, 0, 7); x.fill();
      x.fillStyle = '#ffffff'; for (let k = 0; k < 4; k++) { x.beginPath(); x.arc(20 + k * 30, 98, 8, 0, 7); x.fill(); }
      x.fillStyle = '#2a6fdb'; for (let k = 0; k < 4; k++) { x.beginPath(); x.arc(20 + k * 30, 98, 3.5, 0, 7); x.fill(); }
      const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshStandardMaterial({ map: tx, roughness: 0.35 });
    }));
    doll.position.set(0.85, 0.03, 0.82); doll.scale.setScalar(1.1); inner.add(doll);
    upd.push((dt) => { doll.rotation.y += dt * 0.6; });
  } else if (A === 'disco') {
    const ball = new THREE.Mesh(sharedMat('discoGeo', () => new THREE.IcosahedronGeometry(0.06, 1)), sharedMat('discoMat', () => new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 1, roughness: 0.15, emissive: 0xff4fd8, emissiveIntensity: 0.6, flatShading: true })));
    ball.position.set(0.5, 1.12, 0.5); inner.add(ball);
    upd.push((dt) => { ball.rotation.y += dt * 1.5; });
  } else if (A === 'bass') {
    const ring = new THREE.Mesh(sharedMat('ringGeo', () => new THREE.RingGeometry(0.9, 1, 32).rotateX(-Math.PI / 2)), sharedMat('ringMat', () => new THREE.MeshBasicMaterial({ color: 0xfed100, transparent: true, opacity: 0.4, depthWrite: false })));
    ring.position.set(1, 0.03, 0.4); inner.add(ring); ring.castShadow = false;
    upd.push((dt, t) => { const f = (t * 1.2) % 1; ring.scale.setScalar(0.2 + f * 1.4); });
    // pulse shared opacity once per frame for all yards
    upd.push((dt, t) => { ring.material.opacity = 0.45 * (1 - ((t * 1.2) % 1)) * (0.4 + 0.6 * game.gfx.night); });
  } else if (A === 'searchlight') {
    const beam = new THREE.Mesh(sharedMat('beamGeo', () => { const gg = new THREE.ConeGeometry(0.25, 3, 10, 1, true); gg.translate(0, -1.5, 0); gg.rotateX(Math.PI); return gg; }), sharedMat('beamMat', () => new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })));
    const piv = new THREE.Group(); piv.position.set(1.8, 0.4, 1.75); piv.add(beam); inner.add(piv); beam.castShadow = false;
    upd.push((dt, t) => { piv.rotation.z = Math.sin(t * 0.7 + b.id) * 0.5; piv.rotation.x = Math.cos(t * 0.5 + b.id) * 0.4; beam.visible = game.gfx.night > 0.3; });
  } else if (A === 'marquee') {
    // chasing bulbs: shared material whose emissive flickers
    const mat = sharedMat('marqMat', () => new THREE.MeshBasicMaterial({ color: 0xffe07a }));
    const geo = sharedMat('marqGeo', () => new THREE.SphereGeometry(0.014, 6, 4));
    const bs = [];
    for (let k = 0; k < 10; k++) { const m = new THREE.Mesh(geo, mat); m.position.set(0.42 + k * 0.129, 1.03, 1.68); m.castShadow = false; inner.add(m); bs.push(m); }
    upd.push((dt, t) => { const on = Math.floor(t * 6) % 3; for (let k = 0; k < bs.length; k++) bs[k].visible = (k % 3) !== on; });
  } else if (A === 'turntable') {
    const tt = new THREE.Group(); tt.position.set(1, 0.037, 0.76); inner.add(tt);
    const gold = sharedMat('goldCar', () => new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.9, roughness: 0.25 }));
    const glass = sharedMat('carGlass', () => new THREE.MeshStandardMaterial({ color: 0x1a2533, metalness: 0.5, roughness: 0.1 }));
    const bodyG = sharedMat('carBody', () => { const s2 = new THREE.Shape(); s2.moveTo(-0.17, 0); s2.lineTo(0.17, 0); s2.lineTo(0.18, 0.035); s2.lineTo(0.06, 0.05); s2.lineTo(-0.02, 0.085); s2.lineTo(-0.12, 0.08); s2.lineTo(-0.18, 0.045); s2.lineTo(-0.17, 0); const gg = new THREE.ExtrudeGeometry(s2, { depth: 0.12, bevelEnabled: false }); gg.translate(0, 0.012, -0.06); return gg; });
    const car1 = new THREE.Mesh(bodyG, gold); tt.add(car1);
    const cab = new THREE.Mesh(sharedMat('cabG', () => new THREE.BoxGeometry(0.12, 0.03, 0.1)), glass); cab.position.set(-0.05, 0.075, 0); tt.add(cab);
    upd.push((dt) => { tt.rotation.y += dt * 0.5; });
  }
  const scrollers = []; inner.traverse(o => { if (o.userData.scroll) scrollers.push(o); });
  if (scrollers.length) upd.push((dt, t) => { for (const o of scrollers) o.material.map.offset.x = (t * 0.08) % 1; });
  let appliedRot = -1;
  root.userData.update = (dt, t, bb) => {
    const rot = bb.w === bb.h ? (bb.rot || 0) : ((bb.rot || 0) & 2);
    if (rot !== appliedRot) { appliedRot = rot; pivot.rotation.y = -rot * Math.PI / 2; }
    for (const f of upd) f(dt, t);
  };
  root.userData.update(0, 0, b);
  root.traverse(o => { o.castShadow = false; });
  return root;
}
void lathe; void onion; void star; void flagV; void bike; void laundry; void flowerBox; void steepRoof; void wire;
