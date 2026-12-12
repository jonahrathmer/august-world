// Landmarks module — per-building EXTRAS: textured, metallic, glowing and animated parts.
// Registered at import time (before boot). Every extra goes through mount() so it is authored in
// footprint-local coordinates and follows the building's rotation (b.rot).
import * as THREE from 'three';
import { EXTRAS } from '../../render/cityMesh.js';
import { kit } from './kit.js';
import { MB, mount, onionProfile, chediProfile, rnd } from './build.js';

const PI = Math.PI;

// register, chaining any extra another module may already have registered for the same model key
function reg(key, fn) {
  const prev = EXTRAS[key];
  if (!prev) { EXTRAS[key] = fn; return; }
  EXTRAS[key] = (b, game) => {
    const g = new THREE.Group();
    let a = null, m = null;
    try { a = prev(b, game); } catch (e) { console.error(e); }
    try { m = fn(b, game); } catch (e) { console.error(e); }
    if (a) g.add(a); if (m) g.add(m);
    g.userData.update = (dt, t, bb) => { a?.userData.update?.(dt, t, bb); m?.userData.update?.(dt, t, bb); };
    return g;
  };
}

// glowing lamp heads helper
const lampPts = (list, o = {}) => list.map(p => ({ p, c: o.c ?? 0xffd890, s: o.s ?? 0.3, day: o.day ?? 0.05, duty: o.duty ?? 1, sp: o.sp ?? 0, ph: o.ph ?? 0 }));

// ======================================================================= STATUE OF AUGUST
reg('statue', (b, game) => {
  const k = kit(game);
  return mount(b, (g0) => {
    // the figure is authored around its own origin (feet centre) and scaled as a whole
    const g = new THREE.Group(); g.position.set(1, 0.86, 1); g.scale.set(1.12, 0.9, 1.12); g0.add(g);
    const mb = new MB();
    const cx = 0, cz = 0, yP = 0;
    const skin = k.gold, hair = k.goldSoft, shirt = k.goldShirt, pants = k.goldPants;
    const bronze = k.mat(0x5a3b16, { metalness: 0.9, roughness: 0.42 });
    // shoes
    for (const s of [-1, 1]) mb.add(bronze, new THREE.CapsuleGeometry(0.1, 0.2, 4, 8), cx + s * 0.17, yP + 0.08, cz + 0.07, PI / 2, 0, 0, 1, 1, 0.75);
    // loose linen trousers
    for (const s of [-1, 1]) mb.add(pants, new THREE.CylinderGeometry(0.158, 0.17, 1.66, 14), cx + s * 0.178, yP + 0.1 + 0.83, cz, 0, 0, s * 0.015, 1, 1, 0.92);
    mb.add(pants, new THREE.CylinderGeometry(0.35, 0.34, 0.34, 18), cx, yP + 1.78, cz, 0, 0, 0, 1, 1, 0.6);
    // striped shirt (untucked), shoulders, collar, pocket, buttons
    mb.add(shirt, new THREE.CylinderGeometry(0.4, 0.4, 1.3, 22), cx, yP + 2.48, cz, 0, 0, 0, 1, 1, 0.6);
    mb.add(shirt, new THREE.CylinderGeometry(0.4, 0.425, 0.22, 22), cx, yP + 1.74, cz, 0, 0, 0, 1, 1, 0.64);
    mb.add(shirt, new THREE.CapsuleGeometry(0.2, 0.6, 6, 14), cx, yP + 3.06, cz - 0.01, 0, 0, PI / 2, 1, 1, 0.78);
    mb.add(shirt, new THREE.TorusGeometry(0.15, 0.04, 6, 18), cx, yP + 3.17, cz + 0.01, PI / 2 - 0.3, 0, 0, 1, 1, 0.85);
    for (const s of [-1, 1]) mb.add(shirt, new THREE.BoxGeometry(0.15, 0.02, 0.16), cx + s * 0.085, yP + 3.1, cz + 0.2, -0.9, 0, s * 0.5);
    mb.box(shirt, cx + 0.2, yP + 2.78, cz + 0.232, 0.15, 0.17, 0.02);
    for (let i = 0; i < 6; i++) mb.sphere(hair, cx, yP + 1.78 + i * 0.22, cz + 0.243, 0.018, 1, 1, 0.5, 6, 4);
    // neck + head
    mb.add(skin, new THREE.CylinderGeometry(0.12, 0.13, 0.26, 12), cx, yP + 3.24, cz);
    const hy = yP + 3.64;
    mb.sphere(skin, cx, hy, cz, 0.36, 0.95, 1.08, 0.97, 22, 16);
    mb.sphere(skin, cx, hy - 0.17, cz + 0.06, 0.24, 1.05, 0.7, 1.0, 14, 10);            // jaw
    for (const s of [-1, 1]) mb.sphere(skin, cx + s * 0.315, hy - 0.01, cz - 0.01, 0.075, 0.45, 1, 0.8, 8, 6);  // ears
    // swept hair (side parting + quiff)
    mb.add(hair, new THREE.SphereGeometry(0.37, 22, 12, 0, PI * 2, 0, PI * 0.52), cx, hy + 0.05, cz - 0.03, -0.12, 0, 0, 0.97, 0.9, 1.03);
    mb.add(hair, new THREE.SphereGeometry(0.2, 16, 8), cx + 0.03, hy + 0.3, cz + 0.12, 0.25, 0, -0.18, 1.45, 0.5, 1.0);
    // arms crossed: upper arms down the sides, forearms folded across the chest
    const ShL = [cx - 0.47, yP + 3.0, cz], ShR = [cx + 0.47, yP + 3.0, cz];
    const ElL = [cx - 0.52, yP + 2.42, cz + 0.2], ElR = [cx + 0.52, yP + 2.38, cz + 0.16];
    const lerp3 = (a, bb, t) => [a[0] + (bb[0] - a[0]) * t, a[1] + (bb[1] - a[1]) * t, a[2] + (bb[2] - a[2]) * t];
    for (const [sh, el] of [[ShL, ElL], [ShR, ElR]]) {
      mb.rod(skin, sh, el, 0.112, 10);
      mb.rod(shirt, sh, lerp3(sh, el, 0.62), 0.145, 12);                       // short sleeve
      mb.rod(shirt, lerp3(sh, el, 0.5), lerp3(sh, el, 0.66), 0.155, 12, false); // rolled cuff
    }
    const HR = [cx - 0.36, yP + 2.55, cz + 0.33];   // his right hand tucks under the left arm
    const HL = [cx + 0.38, yP + 2.5, cz + 0.42];    // left forearm on top
    mb.rod(skin, ElR, HR, 0.1, 10);
    mb.rod(skin, ElL, HL, 0.102, 10);
    mb.sphere(skin, HL[0] + 0.04, HL[1] + 0.01, HL[2] - 0.04, 0.095, 1.2, 0.85, 1.0, 10, 8);
    mb.sphere(skin, HR[0] - 0.03, HR[1], HR[2] - 0.05, 0.09, 1.1, 0.85, 1.0, 10, 8);
    mb.build(g);

    // ---- his face, gilded (real photo, mapped onto a curved mask)
    const FR = 0.37, FA = 1.9, FH = 0.8, fy = hy + 0.03;
    const fg = new THREE.CylinderGeometry(FR, FR, FH, 24, 1, true, -FA / 2, FA);
    const face = new THREE.Mesh(fg, k.faceMat);
    face.position.set(cx, fy, cz); face.scale.set(0.92, 1, 1);
    g.add(face);
    // 3D glasses frames following the lenses in the photo
    const glassMat = k.mat(0x1b1510, { metalness: 0.7, roughness: 0.3 });
    const gm = new MB();
    const P = (px, py, r = 0.388) => { const th = -FA / 2 + (px / 250) * FA; return [cx + Math.sin(th) * FR * 0.92, fy + FH / 2 - (py / 270) * FH, cz + Math.cos(th) * r]; };
    const bar = (x0, y0, x1, y1) => { const n = 3; for (let i = 0; i < n; i++) { const a = P(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n), c = P(x0 + (x1 - x0) * (i + 1) / n, y0 + (y1 - y0) * (i + 1) / n); gm.rod(glassMat, a, c, 0.0085, 5); } };
    for (const [x0, x1, y0, y1] of [[43, 119, 121, 167], [126, 201, 118, 164]]) { bar(x0, y0, x1, y0); bar(x0, y1, x1, y1); bar(x0, y0, x0, y1); bar(x1, y0, x1, y1); }
    bar(119, 130, 126, 128);
    gm.rod(glassMat, P(43, 126), [cx - 0.3, hy + 0.02, cz - 0.04], 0.008, 5);
    gm.rod(glassMat, P(201, 123), [cx + 0.3, hy + 0.03, cz - 0.04], 0.008, 5);
    gm.build(g);

    // ---- plaque on the plinth
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.33), k.plaque('AUGUST', ['FOUNDER · FREE MAN · TAXPAYER Nº 0', '“Arms crossed. Still unimpressed', 'by governments.”'], { w: 640, h: 320 }));
    pl.position.set(1, 0.51, 1.452); g0.add(pl);
    // ---- night floodlights: corner lamps + uplight beams
    const lamps = [[0.14, 0.38, 0.14], [1.86, 0.38, 0.14], [0.14, 0.38, 1.86], [1.86, 0.38, 1.86]];
    g0.add(k.glow(lampPts(lamps, { s: 0.35 })));
    const ups = [[0.56, 0.86, 1.44], [1.44, 0.86, 1.44], [0.56, 0.86, 0.56], [1.44, 0.86, 0.56]];
    for (const u of ups) g0.add(k.beam(u, [1, 4.0, 1], 0.03, 0.55, 0xffe3a8, 0.16));
    g0.add(k.glow(lampPts(ups.map(u => [u[0], u[1] + 0.03, u[2]]), { s: 0.18, c: 0xfff0c8 })));
    return null;
  });
});

// ======================================================================= AUGUST RESIDENCE (capital)
reg('residence', (b, game) => {
  const k = kit(game);
  return mount(b, (g) => {
    const mb = new MB();
    const wall = k.mat(0xf6f2ea, { roughness: 0.75 });
    // white pillar panel carrying the real sign (like the photo)
    mb.box(wall, 0.4, 0.06, 1.705, 0.46, 1.0, 0.05);
    mb.box(k.mat(0xe7e1d4), 0.4, 1.06, 1.705, 0.5, 0.04, 0.07);
    // flagpole finial
    mb.sphere(k.gold, 1, 2.08, 0.95, 0.03);
    mb.build(g);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.267), k.signMat);
    sign.position.set(0.4, 0.66, 1.732); g.add(sign);
    // warm wall lamp glow + light pool on the facade
    g.add(k.glow([{ p: [1.0, 0.8, 1.72], c: 0xffc874, s: 0.45, day: 0.25 }, { p: [0.4, 1.0, 1.74], c: 0xffe2b0, s: 0.2, day: 0.0 }]));
    g.add(k.beam([1.0, 0.82, 1.715], [1.0, 0.1, 1.76], 0.02, 0.32, 0xffcf8a, 0.32));
    g.add(k.beam([1.0, 0.82, 1.715], [1.0, 1.25, 1.75], 0.02, 0.2, 0xffcf8a, 0.25));
    // national flag waving on the roof
    const f = k.flag(0.55); f.position.set(1.012, 2.04, 0.95); f.userData.noShadow = true; g.add(f);
    return null;
  });
});

// ======================================================================= FREEDOM TOWER
reg('freedomtower', (b, game) => {
  const k = kit(game);
  return mount(b, (g) => {
    const top = 12.3;
    const mb = new MB();
    mb.add(k.gold, new THREE.TorusGeometry(0.42, 0.04, 8, 32), 1.5, top + 0.12, 1.5, PI / 2, 0, 0);
    mb.cyl(k.gold, 1.5, top, 1.5, 0.16, 0.22, 0.26, 16);
    mb.build(g);
    // rotating twin searchlights
    const rotor = new THREE.Group(); rotor.position.set(1.5, top + 0.3, 1.5); g.add(rotor);
    for (const s of [0, PI]) {
      const arm = new THREE.Group(); arm.rotation.y = s; rotor.add(arm);
      const tilt = new THREE.Group(); tilt.rotation.z = -(PI / 2 - 0.32); arm.add(tilt);
      tilt.add(k.beamY(60, 0.09, 4.2, 0xffe6a6, 0.4));
    }
    // aircraft warning lights + beacon core
    const pts = [{ p: [1.5, 14.95, 1.5], c: 0xff2a1a, s: 0.7, duty: 0.45, sp: 0.75, day: 0.8 }, { p: [1.5, top + 0.32, 1.5], c: 0xffe6a6, s: 1.1, day: 0.0 }];
    for (const [x, z] of [[1.2, 1.2], [1.8, 1.2], [1.2, 1.8], [1.8, 1.8]]) pts.push({ p: [x, top + 0.02, z], c: 0xff2a1a, s: 0.35, duty: 0.45, sp: 0.75, ph: 0.5, day: 0.6 });
    for (const [x, z] of [[0.8, 0.8], [2.2, 0.8], [0.8, 2.2], [2.2, 2.2]]) pts.push({ p: [x, 6.3, z], c: 0xff2a1a, s: 0.3, duty: 0.45, sp: 0.75, ph: 0.25, day: 0.5 });
    g.add(k.glow(pts));
    return (dt) => { rotor.rotation.y += dt * 0.55; };
  });
});

// ======================================================================= BITCOIN CENTRAL BANK: spinning ₿ coin
reg('centralbank', (b, game) => {
  const k = kit(game);
  return mount(b, (g) => {
    const mb = new MB();
    mb.cyl(k.gold, 1.5, 1.45, 1.6, 0.05, 0.07, 0.42, 10);
    mb.cyl(k.gold, 1.5, 1.45, 1.6, 0.16, 0.2, 0.06, 16);
    mb.build(g);
    const coin = new THREE.Group(); coin.position.set(1.5, 2.42, 1.6); g.add(coin);
    const R0 = 0.56, T0 = 0.1;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(R0, R0, T0, 48, 1, true).rotateX(PI / 2), k.gold); coin.add(rim);
    const f1 = new THREE.Mesh(new THREE.CircleGeometry(R0, 48), k.coinFaceMat); f1.position.z = T0 / 2; coin.add(f1);
    const f2 = new THREE.Mesh(new THREE.CircleGeometry(R0, 48), k.coinFaceMat); f2.position.z = -T0 / 2; f2.rotation.y = PI; coin.add(f2);
    g.add(k.glow([{ p: [1.5, 2.42, 1.6], c: 0xffb347, s: 2.2, day: 0.0, duty: -1, sp: 0.25 }]));
    g.add(k.beam([1.5, 1.1, 2.75], [1.5, 2.4, 1.6], 0.04, 0.6, 0xffd27a, 0.15));
    let t0 = (b.id % 7) * 0.5;
    return (dt) => { t0 += dt; coin.rotation.y += dt * 0.7; coin.position.y = 2.42 + Math.sin(t0 * 1.3) * 0.04; };
  });
});

// ======================================================================= GOLDEN PALACE: gilded domes + waving flags
reg('palace', (b, game) => {
  const k = kit(game);
  return mount(b, (g) => {
    const mb = new MB();
    mb.add(k.gold, new THREE.SphereGeometry(0.915, 32, 14, 0, PI * 2, 0, PI / 2), 2.5, 1.12, 2.2);
    mb.add(k.gold, new THREE.ConeGeometry(0.125, 0.72, 16), 2.5, 1.95 + 0.36, 2.2);
    const towers = [[0.9, 1.1], [4.1, 1.1], [0.9, 3.3], [4.1, 3.3]];
    for (const [x, z] of towers) { mb.add(k.gold, new THREE.ConeGeometry(0.31, 0.62, 16), x, 1.72 + 0.31, z); mb.cyl(k.goldSoft, x, 2.28, z, 0.008, 0.012, 0.6, 5); }
    mb.cyl(k.goldSoft, 2.5, 2.6, 2.2, 0.01, 0.016, 0.95, 6);
    mb.build(g);
    for (const [x, z] of towers) { const f = k.flag(0.36); f.position.set(x + 0.012, 2.86, z); f.userData.noShadow = true; g.add(f); }
    const big = k.flag(0.62); big.position.set(2.515, 3.53, 2.2); big.userData.noShadow = true; g.add(big);
    g.add(k.glow(lampPts([[1.5, 0.3, 4.75], [3.5, 0.3, 4.75], [0.3, 0.3, 2.5], [4.7, 0.3, 2.5]], { s: 0.4 })));
    for (const [x, z] of [[1.2, 4.7], [3.8, 4.7]]) g.add(k.beam([x, 0.15, z], [2.5, 2.0, 2.2], 0.04, 0.9, 0xffe0a0, 0.13));
    return null;
  });
});

// ======================================================================= STOCK EXCHANGE: LED ticker + chart wall
let chartTex = null;
function makeChartTex() {
  const W = 512, H = 116, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const draw = () => {
    x.fillStyle = '#04100a'; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(80,255,160,0.12)'; x.lineWidth = 1;
    for (let i = 0; i < W; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); }
    for (let i = 0; i < H; i += 23) { x.beginPath(); x.moveTo(0, i); x.lineTo(W, i); x.stroke(); }
    let v = 90; const r = rnd(42);
    for (let i = 0; i < 34; i++) {
      const o = v; v = Math.max(18, v - (r() * 9 - 2.4) - i * 0.12); const up = v < o;
      const xx = 150 + i * 10;
      x.strokeStyle = x.fillStyle = up ? '#2bff7a' : '#ff4545';
      x.beginPath(); x.moveTo(xx + 3, Math.min(o, v) - 4 - r() * 5); x.lineTo(xx + 3, Math.max(o, v) + 4 + r() * 5); x.stroke();
      x.fillRect(xx, Math.min(o, v), 7, Math.max(2, Math.abs(o - v)));
    }
    x.font = '900 30px Inter, Arial, sans-serif'; x.fillStyle = '#e9ffe9'; x.textBaseline = 'top';
    x.fillText('₳ / USD', 12, 12);
    x.font = '900 34px Inter, Arial, sans-serif'; x.fillStyle = '#2bff7a'; x.fillText('▲ 420%', 12, 52);
    x.font = '700 13px Inter, Arial, sans-serif'; x.fillStyle = '#9fdcb4'; x.fillText('NO CIRCUIT BREAKERS', 12, 94);
    t.needsUpdate = true;
  };
  draw(); try { document.fonts?.ready.then(draw); } catch { /* ignore */ }
  return t;
}
reg('exchange', (b, game) => {
  const k = kit(game);
  return mount(b, (g) => {
    if (!chartTex) chartTex = makeChartTex();
    k.tickerTex.repeat.set(1, 1);
    // ticker band wrapping the tower (x 0.4..1.6, z 0.1..0.9), text flowing continuously around it
    const y = 2.02, hh = 0.15, uPer = 1 / 4.8;
    const faces = [[1.0, 0.906, 1.2, 0], [1.606, 0.5, 0.8, PI / 2], [1.0, 0.094, 1.2, PI], [0.394, 0.5, 0.8, -PI / 2]];
    let u = 0;
    const mb = new MB();
    for (const [x, z, w, ry] of faces) {
      const pg = new THREE.PlaneGeometry(w, hh);
      const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, u + uv.getX(i) * w * uPer);
      u += w * uPer;
      mb.add(k.tickerMat, pg, x, y, z, 0, ry, 0);
    }
    mb.build(g, { shadow: false });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.25), new THREE.MeshBasicMaterial({ map: chartTex, toneMapped: false }));
    scr.position.set(1, 1.5 + 0.125, 0.912); g.add(scr);
    return null;
  });
});

// ======================================================================= CASINO: neon sign + chasing marquee bulbs
reg('casino', (b, game) => {
  const k = kit(game);
  return mount(b, (g) => {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.47), k.neonMat);
    sign.position.set(1.5, 0.55 + 0.25, 2.19); g.add(sign);
    const mb = new MB();
    mb.box(k.mat(0x1a1a1a, { metalness: 0.6, roughness: 0.4 }), 1.5, 0.5, 2.17, 1.56, 0.05, 0.03);
    if (!k.neonStrip) k.neonStrip = new THREE.MeshBasicMaterial({ color: 0xff2d95, toneMapped: false });
    for (const [x, z] of [[0.7, 0.8], [2.3, 0.8], [0.7, 1.8], [2.3, 1.8]]) mb.box(k.neonStrip, x, 0.5, z, 0.03, 1.4, 0.03);
    mb.build(g, { shadow: false });
    // marquee bulbs around the podium roof edge, chasing
    const pts = [];
    const per = (x0, z0, x1, z1, n) => { for (let i = 0; i < n; i++) { const t = i / n; pts.push([x0 + (x1 - x0) * t, 0.53, z0 + (z1 - z0) * t]); } };
    per(0.2, 2.2, 2.8, 2.2, 20); per(2.8, 2.2, 2.8, 0.4, 14); per(2.8, 0.4, 0.2, 0.4, 20); per(0.2, 0.4, 0.2, 2.2, 14);
    g.add(k.glow(pts.map((p, i) => ({ p, c: i % 2 ? 0xffd36b : 0xfff1c4, s: 0.13, duty: 0.5, sp: 1.4, ph: (i % 8) / 8, day: 0.45 }))));
    return (dt, t) => { k.neonStrip.color.setHSL((t * 0.08) % 1, 1, 0.55); };
  });
});

// ======================================================================= SPACEPORT: idle rocket steam + floodlights
let steamMat = null;
const STEAM_VS = `attribute float aA; attribute float aS; varying float vA; uniform float uScale;
void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vA = aA; gl_PointSize = clamp(aS * uScale / max(0.1,-mv.z), 1.0, 300.0); gl_Position = projectionMatrix * mv; }`;
const STEAM_FS = `uniform sampler2D uTex; uniform float uNight; varying float vA;
void main(){ vec4 c = texture2D(uTex, gl_PointCoord); vec3 col = mix(vec3(0.96,0.97,1.0), vec3(0.55,0.58,0.7), uNight); gl_FragColor = vec4(col, c.a * vA); }`;
reg('spaceport', (b, game) => {
  const k = kit(game);
  return mount(b, (g) => {
    if (!steamMat) steamMat = new THREE.ShaderMaterial({ uniforms: { uTex: { value: k.puffTex }, uScale: k.uScale, uNight: k.U.uNight }, vertexShader: STEAM_VS, fragmentShader: STEAM_FS, transparent: true, depthWrite: false });
    const N0 = 26, pos = new Float32Array(N0 * 3), al = new Float32Array(N0), sz = new Float32Array(N0);
    const life = new Float32Array(N0), ang = new Float32Array(N0), spd = new Float32Array(N0);
    const r = rnd(b.id + 11);
    for (let i = 0; i < N0; i++) { life[i] = r(); ang[i] = r() * PI * 2; spd[i] = 0.6 + r() * 0.8; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aA', new THREE.BufferAttribute(al, 1));
    geo.setAttribute('aS', new THREE.BufferAttribute(sz, 1));
    const steam = new THREE.Points(geo, steamMat); steam.frustumCulled = false; steam.userData.noShadow = true; steam.renderOrder = 3;
    g.add(steam);
    const cx = 2.5, cz = 2.5, by = 0.4;
    g.add(k.glow([{ p: [3.6, 4.45, 2.5], c: 0xff2a1a, s: 0.45, duty: 0.4, sp: 0.8, day: 0.7 }, { p: [2.5, 0.45, 2.5], c: 0xffa040, s: 0.6, duty: -1, sp: 0.6, day: 0.1 }]));
    for (const [x, z] of [[0.6, 4.4], [4.4, 4.4]]) { g.add(k.beam([x, 0.1, z], [2.5, 2.6, 2.5], 0.05, 0.75, 0xeaf2ff, 0.16)); }
    g.add(k.glow(lampPts([[0.6, 0.12, 4.4], [4.4, 0.12, 4.4]], { s: 0.4, c: 0xeaf2ff })));
    return (dt) => {
      for (let i = 0; i < N0; i++) {
        let l = life[i] + dt * 0.22 * spd[i];
        if (l >= 1) { l -= 1; ang[i] = (ang[i] + 2.4) % (PI * 2); }
        life[i] = l;
        const rr = 0.32 + l * 1.1, a = ang[i] + l * 0.6;
        pos[i * 3] = cx + Math.cos(a) * rr; pos[i * 3 + 1] = by + l * l * 1.1 + l * 0.15; pos[i * 3 + 2] = cz + Math.sin(a) * rr;
        sz[i] = 0.35 + l * 1.3;
        al[i] = Math.min(1, l * 8) * (1 - l) * 0.55;
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.aA.needsUpdate = true; geo.attributes.aS.needsUpdate = true;
    };
  });
});

// ======================================================================= STADIUM: floodlights at night
let fieldGlow = null;
reg('stadium', (b, game) => {
  const k = kit(game);
  return mount(b, (g) => {
    const pts = [];
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * PI * 2 + 0.78;
      const x = 2 + Math.cos(a) * 1.85, z = 2 + Math.sin(a) * 1.85;
      const tx = -Math.cos(a), tz = -Math.sin(a);
      for (let j = -1; j <= 1; j++) pts.push({ p: [x + tx * 0.04 - tz * j * 0.09, 1.56, z + tz * 0.04 + tx * j * 0.09], c: 0xf2f6ff, s: 0.3, day: 0.0 });
      g.add(k.beam([x, 1.55, z], [2, 0.12, 2], 0.08, 0.95, 0xeef4ff, 0.14));
    }
    g.add(k.glow(pts));
    if (!fieldGlow) fieldGlow = new THREE.MeshBasicMaterial({ color: 0xbfd8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const fg = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4).rotateX(-PI / 2), fieldGlow);
    fg.position.set(2, 0.17, 2); fg.userData.noShadow = true; g.add(fg);
    return () => { fieldGlow.opacity = (game.gfx.night || 0) * 0.22; };
  });
});

// ======================================================================= BITCOIN MINE: blinking orange LEDs (one draw call)
reg('btcmine', (b, game) => {
  const k = kit(game);
  return mount(b, (g) => {
    const r = rnd(b.id * 3 + 1), pts = [];
    for (let c = 0; c < 3; c++) for (let row = 0; row < 8; row++) for (let j = 0; j < 2; j++) {
      pts.push({ p: [0.5 + c + 0.415, 0.13 + r() * 0.24, 0.4 + row * 0.31 + (j ? 0.08 : -0.08)], c: r() < 0.8 ? 0xf7931a : 0x35ff6a, s: 0.07, duty: 0.25 + r() * 0.5, sp: 0.6 + r() * 3, ph: r(), day: 0.7 });
    }
    g.add(k.glow(pts));
    return null;
  });
});

// ======================================================================= IRON DOME: rotating radar
reg('irondome', (b, game) => {
  const k = kit(game);
  return mount(b, (g) => {
    const steel = k.mat(0xd9dde0, { metalness: 0.55, roughness: 0.35 });
    const mb = new MB(); mb.cyl(k.mat(0x6b705c), 1.45, 0.95, 1.45, 0.03, 0.04, 0.2, 8); mb.build(g);
    const radar = new THREE.Group(); radar.position.set(1.45, 1.15, 1.45); g.add(radar);
    const rb = new MB();
    rb.add(steel, new THREE.SphereGeometry(0.3, 18, 8, 0, PI * 2, 0, PI * 0.32), 0, 0.02, 0.0, -PI / 2 + 0.25, 0, 0, 1, 1, 1);
    rb.rod(steel, [0, 0, 0], [0, 0.06, 0.24], 0.012, 5, false);
    rb.box(k.mat(0x3a3f33), 0, -0.05, 0, 0.12, 0.08, 0.12);
    rb.build(radar);
    radar.children.forEach(m => { m.material.side = THREE.DoubleSide; });
    g.add(k.glow([{ p: [1.45, 1.42, 1.45], c: 0xff2a1a, s: 0.25, duty: 0.4, sp: 1.2, day: 0.6 }]));
    return (dt) => { radar.rotation.y += dt * 1.6; };
  });
});

// ======================================================================= LITTLE COPENHAGEN (NYHAVN)
let boatHull = null;
function hullGeo() {
  if (boatHull) return boatHull.clone();
  const s = new THREE.Shape();
  s.moveTo(-0.3, 0); s.quadraticCurveTo(-0.26, 0.085, 0, 0.085); s.quadraticCurveTo(0.22, 0.085, 0.32, 0);
  s.quadraticCurveTo(0.22, -0.085, 0, -0.085); s.quadraticCurveTo(-0.26, -0.085, -0.3, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1, curveSegments: 8 });
  g.rotateX(-PI / 2);
  boatHull = g;
  return g.clone();
}
reg('nyhavn', (b, game) => {
  const k = kit(game);
  return mount(b, (g) => {
    if (!k.canalMat) k.canalMat = new THREE.MeshStandardMaterial({ map: k.poolTex, color: 0x1f5a70, roughness: 0.15, metalness: 0.25, envMap: k.env, envMapIntensity: 0.7 });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(3.98, 0.68).rotateX(-PI / 2), k.canalMat);
    water.position.set(2, 0.022, 1.6); water.receiveShadow = true; g.add(water);
    // wooden boats with Dannebrog flags, gently bobbing
    const boats = [];
    const cols = [[0x7a4a2a, 0xc8102e], [0x24486e, 0xf2e6c8], [0x2f5d3a, 0xe8b931], [0x6b2f2f, 0xffffff]];
    const r = rnd(b.id + 5);
    for (let i = 0; i < 4; i++) {
      const bt = new THREE.Group();
      bt.position.set(0.45 + i * 1.0 + (r() - 0.5) * 0.2, 0.02, i % 2 ? 1.74 : 1.45);
      bt.rotation.y = (r() - 0.5) * 0.15;
      const mb = new MB();
      const [hc, sc] = cols[i];
      mb.add(k.mat(hc, { roughness: 0.5 }), hullGeo());
      mb.add(k.mat(sc), hullGeo(), 0, 0.05, 0, 0, 0, 0, 1.02, 0.25, 1.02);
      mb.box(k.mat(0xb98b5e), 0, 0.075, 0, 0.5, 0.01, 0.13);
      if (i % 2 === 0) { mb.box(k.mat(0xf4efe6), -0.05, 0.08, 0, 0.18, 0.09, 0.12); mb.box(k.mat(0x2b3d4f), -0.05, 0.17, 0, 0.2, 0.01, 0.14); }
      mb.cyl(k.mat(0x8a6a42), 0.12, 0.08, 0, 0.008, 0.012, 0.55, 5);
      mb.build(bt);
      const f = k.flag(0.13, k.dkTex); f.position.set(0.126, 0.62, 0); f.userData.noShadow = true; bt.add(f);
      g.add(bt); boats.push([bt, r() * 6, bt.position.y]);
    }
    // hygge string lights along the quay (catenaries between the lantern posts)
    const pts = [];
    for (let s = 0; s < 3; s++) {
      const x0 = 0.55 + s * 1.0, x1 = x0 + 1.0;
      for (let i = 1; i < 12; i++) { const t = i / 12; pts.push({ p: [x0 + (x1 - x0) * t, 0.41 - Math.sin(t * PI) * 0.1, 1.15], c: [0xffd27a, 0xffb85c, 0xfff1c4][i % 3], s: 0.07, day: 0.15, duty: -1, sp: 0.2 + (i % 3) * 0.1, ph: i * 0.13 }); }
    }
    for (let i = 0; i < 4; i++) pts.push({ p: [0.55 + i * 1.0, 0.44, 1.15], c: 0xffcf7a, s: 0.22, day: 0.05 });
    g.add(k.glow(pts));
    // the canal reflects the warm windows at night
    g.add(k.glow([0.3, 1.0, 1.7, 2.4, 3.1, 3.7].map((x, i) => ({ p: [x, 0.03, 1.32 + (i % 2) * 0.08], c: 0xffb35c, s: 0.25, day: 0.0, duty: -1, sp: 0.4, ph: i * 0.17 }))));
    let t0 = 0;
    return (dt) => {
      t0 += dt;
      k.canalMat.envMapIntensity = 0.7 * (1 - 0.85 * (game.gfx.night || 0));
      for (const [bt, ph, y0] of boats) { bt.position.y = y0 + Math.sin(t0 * 1.3 + ph) * 0.008; bt.rotation.x = Math.sin(t0 * 1.1 + ph) * 0.04; }
    };
  });
});

// ======================================================================= ST. ANGELINA'S CATHEDRAL
reg('cathedral', (b, game) => {
  const k = kit(game);
  return mount(b, (g) => {
    const D = k.domeMats;
    const mb = new MB();
    const cross = (x, y, z, s) => {
      mb.cyl(k.gold, x, y, z, 0.008 * s, 0.01 * s, 0.26 * s, 5);
      mb.box(k.gold, x, y + 0.17 * s, z, 0.12 * s, 0.014 * s, 0.014 * s);
      mb.box(k.gold, x, y + 0.215 * s, z, 0.07 * s, 0.012 * s, 0.012 * s);
      mb.add(k.gold, new THREE.BoxGeometry(0.08 * s, 0.012 * s, 0.012 * s), x, y + 0.08 * s, z, 0, 0, 0.45);
    };
    const big = [[1.5, 0.6, 0], [1.5, 2.4, 1], [0.6, 1.5, 2], [2.4, 1.5, 3]];
    for (const [x, z, i] of big) {
      mb.lathe(D[i], onionProfile(0.215, 0.68, 0.95), x, 1.42, z, 20);
      mb.sphere(k.gold, x, 2.1, z, 0.03, 1, 1, 1, 8, 6);
      cross(x, 2.12, z, 1);
    }
    const small = [[0.72, 0.72, 4], [2.28, 0.72, 5], [0.72, 2.28, 1], [2.28, 2.28, 0]];
    for (const [x, z, i] of small) {
      mb.lathe(D[i], onionProfile(0.14, 0.44, 0.9), x, 1.12, z, 16);
      cross(x, 1.56, z, 0.7);
    }
    // patterned tent roof (ivory with green lattice and gold studs)
    if (!k.tentMat) {
      const c = document.createElement('canvas'); c.width = 128; c.height = 128; const x = c.getContext('2d');
      x.fillStyle = '#f1ead2'; x.fillRect(0, 0, 128, 128);
      x.strokeStyle = '#1f7a4c'; x.lineWidth = 7;
      x.beginPath(); x.moveTo(64, 0); x.lineTo(128, 64); x.lineTo(64, 128); x.lineTo(0, 64); x.closePath(); x.stroke();
      x.fillStyle = '#d4a017'; for (const [px, py] of [[64, 64], [0, 0], [128, 0], [0, 128], [128, 128]]) { x.beginPath(); x.arc(px, py, 9, 0, PI * 2); x.fill(); }
      x.fillStyle = '#b8402d'; x.beginPath(); x.arc(64, 64, 4, 0, PI * 2); x.fill();
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(8, 5); t.anisotropy = 4;
      k.tentMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0.05 });
    }
    mb.add(k.tentMat, new THREE.ConeGeometry(0.405, 1.26, 8, 1, true), 1.5, 2.1 + 0.63, 1.5, 0, PI / 8, 0);
    // gilded onion on top of the tent tower
    mb.lathe(k.gold, onionProfile(0.1, 0.32, 0.9), 1.5, 3.42, 1.5, 16);
    cross(1.5, 3.74, 1.5, 1.2);
    // kokoshnik arches (gold half-rings) around the tent base
    for (let a = 0; a < 8; a++) {
      const t = a / 8 * PI * 2;
      mb.add(k.goldSoft, new THREE.TorusGeometry(0.1, 0.012, 4, 12, PI), 1.5 + Math.sin(t) * 0.41, 2.07, 1.5 + Math.cos(t) * 0.41, 0, t, 0);
    }
    mb.build(g);
    // night: warm floodlights from the plaza corners + glowing lamps
    const corners = [[0.15, 0.1, 2.85], [2.85, 0.1, 2.85], [0.15, 0.1, 0.15], [2.85, 0.1, 0.15]];
    for (const c of corners) g.add(k.beam(c, [1.5, 1.3, 1.5], 0.04, 0.5, 0xffe2b0, 0.05));
    g.add(k.glow(lampPts(corners, { s: 0.35 })));
    return null;
  });
});

// ======================================================================= AUGUST'S BEACH VILLA
const _dir = new THREE.Vector3(), _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _pp = new THREE.Vector3();
function palm(k, mb, x, z, h, lean, dir, seed) {
  const trunk = k.mat(0x8d6e4a, { roughness: 0.95 }), leaf = k.palmLeaf || (k.palmLeaf = k.mat(0x3d9a3a, { roughness: 0.7, side: THREE.DoubleSide }));
  const segs = 6; let px = x, py = 0, pz = z;
  const dx = Math.cos(dir) * lean, dz = Math.sin(dir) * lean;
  for (let i = 0; i < segs; i++) {
    const t = (i + 1) / segs;
    const nx = x + dx * t * t * h, ny = h * t, nz = z + dz * t * t * h;
    mb.rod(trunk, [px, py, pz], [nx, ny, nz], 0.032 - i * 0.003, 6, false);
    px = nx; py = ny; pz = nz;
  }
  const r = rnd(seed);
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * PI * 2 + r() * 0.5, L = 0.32 + r() * 0.12;
    const e1 = 0.25 + r() * 0.35, e2 = -0.35 - r() * 0.45;
    let sx = px, sy = py, sz = pz;
    for (const [e, frac, w, first] of [[e1, 0.5, 0.06, true], [e2, 0.6, 0.06, false]]) {
      const len = L * frac;
      _dir.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
      _q.setFromUnitVectors(_up, _dir);
      const lg = first ? new THREE.CylinderGeometry(w, w * 0.12, len, 4, 1) : new THREE.ConeGeometry(w, len, 4, 1); lg.translate(0, len / 2, 0); lg.scale(1, 1, 0.2);
      _pp.set(sx, sy, sz); mb.addQ(leaf, lg, _pp, _q);
      sx += _dir.x * len * 0.85; sy += _dir.y * len * 0.85; sz += _dir.z * len * 0.85;
    }
  }
  for (let i = 0; i < 3; i++) mb.sphere(k.mat(0x5a3d1e), px + Math.cos(i * 2.1) * 0.04, py - 0.04, pz + Math.sin(i * 2.1) * 0.04, 0.028, 1, 1, 1, 6, 5);
  return [px, py, pz];
}
reg('beach_villa', (b, game) => {
  const k = kit(game);
  return mount(b, (g) => {
    // infinity pool
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.02, 0.38).rotateX(-PI / 2), k.poolMat);
    pool.position.set(1.25, 0.1, 1.79); g.add(pool);
    const glass = k.mat(0xbfe6f0, { transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.1, depthWrite: false });
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.16), glass); gl.position.set(1.25, 0.2, 2.03); gl.userData.noShadow = true; g.add(gl);
    // palms + hammock
    const mb = new MB();
    const A = palm(k, mb, 2.42, 2.86, 1.25, 0.18, -PI / 2, 3);
    const B = palm(k, mb, 2.88, 2.2, 1.1, 0.2, 0.2, 9);
    palm(k, mb, 0.14, 2.35, 1.35, 0.22, PI * 0.9, 17);
    palm(k, mb, 0.12, 0.14, 1.15, 0.15, PI * 1.25, 21);
    palm(k, mb, 2.88, 0.12, 1.0, 0.18, -0.4, 27);
    const ha = [2.42, 0.32, 2.86], hb = [2.88, 0.3, 2.2];
    if (!k.hammockMat) {
      const c = document.createElement('canvas'); c.width = 64; c.height = 16; const x = c.getContext('2d');
      const cols = ['#e2574c', '#f6efe0', '#f2b134', '#f6efe0', '#3aa1a8', '#f6efe0'];
      for (let i = 0; i < 16; i++) { x.fillStyle = cols[i % cols.length]; x.fillRect(i * 4, 0, 4, 16); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
      k.hammockMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide });
    }
    // sagging fabric ribbon between the two palms
    const NS = 16, hp = new Float32Array((NS + 1) * 2 * 3), huv = new Float32Array((NS + 1) * 2 * 2), hi = [];
    const dx = hb[0] - ha[0], dz = hb[2] - ha[2], L = Math.hypot(dx, dz), px = -dz / L, pz = dx / L;
    for (let i = 0; i <= NS; i++) {
      const t = i / NS, sag = Math.sin(t * PI), w = 0.03 + 0.07 * sag;
      const x0 = ha[0] + dx * t, z0 = ha[2] + dz * t, y0 = ha[1] + (hb[1] - ha[1]) * t - 0.2 * sag;
      for (let j = 0; j < 2; j++) {
        const sd = j ? 1 : -1, o = (i * 2 + j);
        hp[o * 3] = x0 + px * w * sd; hp[o * 3 + 1] = y0 + 0.035 * sag; hp[o * 3 + 2] = z0 + pz * w * sd;
        huv[o * 2] = j; huv[o * 2 + 1] = t;
      }
      if (i < NS) { const o = i * 2; hi.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    }
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(hp, 3)); hg.setAttribute('uv', new THREE.BufferAttribute(huv, 2)); hg.setIndex(hi); hg.computeVertexNormals();
    // re-centre the fabric's low point (the ribbon sags below the rope line)
    mb.add(k.hammockMat, hg);
    const rope = k.mat(0xe8dcc0);
    mb.rod(rope, ha, [ha[0] + dx * 0.12, ha[1] - 0.06, ha[2] + dz * 0.12], 0.006, 4, false);
    mb.rod(rope, hb, [hb[0] - dx * 0.12, hb[1] - 0.06, hb[2] - dz * 0.12], 0.006, 4, false);
    mb.build(g);
    // nursery sign
    if (!k.nurseryMat) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const draw = () => {
        x.fillStyle = '#fff7fa'; x.fillRect(0, 0, 256, 64); x.strokeStyle = '#f2a7bf'; x.lineWidth = 6; x.strokeRect(3, 3, 250, 58);
        x.fillStyle = '#7aa9d6'; x.font = 'italic 700 26px "Playfair Display", Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText('Nursery · soon ♥', 128, 33); t.needsUpdate = true;
      };
      draw(); try { document.fonts?.ready.then(draw); } catch { /* ignore */ }
      k.nurseryMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
    }
    const ns = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.14), k.nurseryMat); ns.position.set(2.55, 0.43, 1.045); g.add(ns);
    // pool + garden lights
    const pts = [];
    for (let i = 0; i < 6; i++) pts.push({ p: [0.4 + i * 0.34, 0.07, 1.62], c: 0x7fe8ff, s: 0.14, day: 0.0 });
    for (const [x, z] of [[0.25, 1.2], [1.9, 1.2], [2.25, 2.1]]) pts.push({ p: [x, 0.12, z], c: 0xffd28a, s: 0.25, day: 0.05 });
    g.add(k.glow(pts));
    return null;
  });
});

// ======================================================================= CARNAVAL SAMBÓDROMO
function floatObj(k, cols, seed) {
  const grp = new THREE.Group();
  const mb = new MB();
  mb.box(k.mat(cols[0], { roughness: 0.4 }), 0, 0.02, 0, 0.42, 0.07, 0.3);
  mb.box(k.gold, 0, 0.09, 0, 0.44, 0.015, 0.32);
  mb.sphere(k.mat(cols[1], { roughness: 0.35 }), 0, 0.22, 0, 0.11, 1, 1, 1, 12, 8);
  mb.build(grp);
  // feather fan
  const fan = new THREE.Group(); fan.position.set(-0.08, 0.12, 0); grp.add(fan);
  const fb = new MB();
  for (let i = 0; i < 9; i++) {
    const a = -PI / 2 + 0.25 + i / 8 * (PI - 0.5);
    const c = cols[2 + (i % (cols.length - 2))];
    const gg = new THREE.ConeGeometry(0.035, 0.38, 5); gg.translate(0, 0.19, 0); gg.scale(1, 1, 0.25);
    fb.add(k.mat(c, { roughness: 0.6 }), gg, 0, 0, 0, a, PI / 2, 0);
  }
  fb.build(fan);
  // dancers
  const r = rnd(seed);
  for (let i = 0; i < 3; i++) {
    const d = new MB(); const c = cols[2 + i % (cols.length - 2)];
    d.cyl(k.mat(c), 0, 0, 0, 0.012, 0.025, 0.07, 6); d.sphere(k.mat(0x8a5a3c), 0, 0.085, 0, 0.016, 1, 1, 1, 6, 4);
    const dg = new THREE.Group(); d.build(dg); dg.position.set(0.12 - i * 0.1, 0.1, (i - 1) * 0.1); grp.add(dg);
  }
  return [grp, fan];
}
reg('carnival', (b, game) => {
  const k = kit(game);
  return mount(b, (g) => {
    // Apoteose arch
    const white = k.mat(0xfbfbf8, { roughness: 0.4 });
    const mb = new MB();
    const mpts = [[0.62, 1.03], [0.66, 1.42], [0.76, 1.6], [0.88, 1.42], [1.0, 1.2], [1.12, 1.42], [1.24, 1.6], [1.34, 1.42], [1.38, 1.03]].map(([z, y]) => new THREE.Vector3(3.78, y, z));
    mb.add(white, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mpts), 40, 0.045, 8, false));
    mb.build(g);
    // parade floats
    const palettes = [
      [0x009c3b, 0xffdf00, 0xffdf00, 0x009c3b, 0x002776, 0xffffff],
      [0xff2d95, 0xffd23f, 0xff2d95, 0x9b5de5, 0xffd23f, 0x00f5d4],
      [0xff8c42, 0xffffff, 0xff3b3b, 0xffd23f, 0xff8c42, 0xffffff],
    ];
    const floats = palettes.map((p, i) => { const [o, fan] = floatObj(k, p, b.id + i); g.add(o); return { o, fan, x: 0.5 + i * 1.15 }; });
    // carnival string lights over the avenue (zig-zag between the canopy poles)
    const pts = [];
    const cc = [0xff2d95, 0xffd23f, 0x00f5d4, 0x9b5de5, 0x35ff6a, 0xff8c42];
    for (let s = 0; s < 5; s++) {
      const x0 = 0.25 + s * 0.7, x1 = x0 + 0.7;
      for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push({ p: [x0 + (x1 - x0) * t, 0.6 - Math.sin(t * PI) * 0.14, 0.12 + 1.76 * (s % 2 ? 1 - t : t)], c: cc[(i + s) % 6], s: 0.08, duty: 0.6, sp: 0.9, ph: ((i + s * 3) % 6) / 6, day: 0.35 }); }
    }
    for (const side of [-1, 1]) for (let i = 0; i < 18; i++) pts.push({ p: [0.3 + i * 0.2, 0.07, 1 + side * 0.385], c: cc[i % 6], s: 0.06, duty: -1, sp: 0.7, ph: i / 18, day: 0.1 });
    for (const side of [-1, 1]) for (const x of [0.12, 3.88]) { pts.push({ p: [x, 0.56, 1 + side * 0.45], c: 0xf2f6ff, s: 0.25, day: 0.0 }); }
    for (const side of [-1, 1]) g.add(k.beam([0.12, 0.56, 1 + side * 0.45], [2.0, 0.03, 1.0], 0.05, 0.7, 0xfff0f8, 0.12));
    g.add(k.glow(pts));
    let t0 = 0;
    return (dt) => {
      t0 += dt;
      for (const f of floats) {
        f.x += dt * 0.12; if (f.x > 3.55) f.x -= 3.2;
        const e = Math.min(1, (f.x - 0.35) / 0.2, (3.55 - f.x) / 0.2);
        f.o.position.set(f.x, 0.025 + Math.abs(Math.sin(t0 * 4 + f.x * 3)) * 0.01, 1.0);
        f.o.scale.setScalar(Math.max(0.01, e) * 1.3);
        f.fan.rotation.x = Math.sin(t0 * 2.2 + f.x) * 0.12;
      }
    };
  });
});

// ======================================================================= WAT FREEDOM (Thai temple)
reg('temple', (b, game) => {
  const k = kit(game);
  return mount(b, (g) => {
    const mb = new MB();
    // golden chedi on its plinth (2.35, 0.75)
    mb.lathe(k.gold, chediProfile(0.3, 1.95), 2.35, 0.44, 0.75, 24);
    // chofa finials at the ridge ends + roof spire
    const hx = 1.2, hz = 1.4;
    const tiers = [[0.76, 1.95, 0.5], [0.84, 1.8, 0.52], [0.98, 1.55, 0.5], [1.14, 1.2, 0.44]];
    for (const [y, len, h] of tiers) for (const s of [-1, 1]) {
      const gg = new THREE.ConeGeometry(0.018, 0.15, 6); gg.translate(0, 0.075, 0);
      mb.add(k.gold, gg, hx, y + h - 0.03, hz + s * len / 2, s * 0.35, 0, 0);
    }
    mb.add(k.gold, new THREE.ConeGeometry(0.035, 0.36, 8), hx, 1.58 + 0.18, hz);
    // gilded pediment sun discs
    for (const s of [1, -1]) mb.add(k.gold, new THREE.CircleGeometry(0.08, 20), hx, 0.98, hz + s * 0.998, 0, s > 0 ? 0 : PI, 0);
    mb.build(g);
    // lanterns + floodlight on the chedi
    g.add(k.glow(lampPts([[0.35, 0.5, 0.3], [2.65, 0.5, 1.5], [0.35, 0.5, 2.5], [0.35, 0.5, 1.4]], { s: 0.3, c: 0xffb347 })));
    g.add(k.beam([2.9, 0.2, 1.4], [2.35, 1.4, 0.75], 0.04, 0.55, 0xffe2a0, 0.14));
    g.add(k.beam([1.8, 0.2, 2.9], [1.2, 1.3, 1.4], 0.04, 0.8, 0xffd9a0, 0.1));
    return null;
  });
});
