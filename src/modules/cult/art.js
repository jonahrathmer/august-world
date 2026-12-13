// Cult of August — procedural propaganda art made at runtime from August's photos:
// billboard poster atlas, vertical facade banners, the August coin, banknotes, stamps, stone face for
// Mount Augustmore, blimp skin, the August-Signal. Everything is drawn once into canvases (and redrawn
// once the photos + web fonts are loaded) and shared as THREE.CanvasTextures.
import * as THREE from 'three';
import headUrl from '../../assets/cult_head.png';
import bodyUrl from '../../assets/cult_body.png';
import faceUrl from '../../assets/august_face.jpg';
import portraitUrl from '../../assets/august_portrait.jpg';

export const SERIF = '"Playfair Display", Georgia, serif';
export const SANS = 'Inter, "Helvetica Neue", Arial, sans-serif';

// ---------------------------------------------------------------- atlas layout
export const PW = 512, PH = 320, PCOLS = 4, PROWS = 3;          // billboard posters (landscape)
export const BW = 256, BH = 512, BCOLS = 8;                     // facade banners (portrait)
export const POSTERS = [
  { id: 'knows', title: 'August Knows Best' },
  { id: 'love', title: 'Taxes Are Theft. August Is Love.' },
  { id: 'island', title: 'One Man. One Island. Zero VAT.' },
  { id: 'thanked', title: 'Have You Thanked August Today?' },
  { id: 'visa', title: 'Visa-Free Since Day 1' },
  { id: 'warhol', title: 'August ×4 (after Warhol)' },
  { id: 'hero', title: 'Our Modest Leader' },
  { id: 'soviet', title: 'Вперёд! Forward to Lower Taxes' },
  { id: 'hygge', title: 'Hygge. No VAT. Tak, August.' },
  { id: 'watching', title: 'August Is Watching (You Look Great)' },
  { id: 'party', title: 'Happy Augustmonth!' },
  { id: 'trust', title: 'In August We Trust' },
];
export const PARTY_POSTER = 10;
export const PARTY_BANNERS = [6, 7];

let A = null;           // images
let ready = false;
const waiters = [];
export function onArtReady(fn) { if (ready) fn(); else waiters.push(fn); }
export function artReady() { return ready; }

function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function loadImg(url) { return new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = url; }); }

// ---------------------------------------------------------------- filters
function lum(r, g, b) { return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }
function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
// duotone with optional contrast; keeps alpha
function duotone(img, dark, light, { contrast = 1.25, w, h, mid } = {}) {
  w = w || img.width; h = h || img.height;
  const c = cv(w, h), x = c.getContext('2d'); x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h), p = d.data;
  const D = hexToRgb(dark), L = hexToRgb(light), M = mid ? hexToRgb(mid) : null;
  for (let i = 0; i < p.length; i += 4) {
    let l = lum(p[i], p[i + 1], p[i + 2]);
    l = Math.min(1, Math.max(0, (l - 0.5) * contrast + 0.5));
    if (M) {
      if (l < 0.5) { const t = l * 2; p[i] = D[0] + (M[0] - D[0]) * t; p[i + 1] = D[1] + (M[1] - D[1]) * t; p[i + 2] = D[2] + (M[2] - D[2]) * t; }
      else { const t = (l - 0.5) * 2; p[i] = M[0] + (L[0] - M[0]) * t; p[i + 1] = M[1] + (L[1] - M[1]) * t; p[i + 2] = M[2] + (L[2] - M[2]) * t; }
    } else { p[i] = D[0] + (L[0] - D[0]) * l; p[i + 1] = D[1] + (L[1] - D[1]) * l; p[i + 2] = D[2] + (L[2] - D[2]) * l; }
  }
  x.putImageData(d, 0, 0); return c;
}
// hard posterize into a 4-colour palette (Warhol)
function posterize(img, pal, { w, h } = {}) {
  w = w || img.width; h = h || img.height;
  const c = cv(w, h), x = c.getContext('2d'); x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h), p = d.data; const P = pal.map(hexToRgb);
  for (let i = 0; i < p.length; i += 4) {
    const l = lum(p[i], p[i + 1], p[i + 2]);
    const k = l < 0.28 ? 0 : l < 0.5 ? 1 : l < 0.72 ? 2 : 3;
    p[i] = P[k][0]; p[i + 1] = P[k][1]; p[i + 2] = P[k][2];
  }
  x.putImageData(d, 0, 0); return c;
}
// stone relief: grayscale, emboss-ish shading, noise
function stone(img, w, h) {
  const c = cv(w, h), x = c.getContext('2d'); x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h), p = d.data;
  const L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = lum(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]);
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) {
    const i = y * w + xx;
    const a = L[Math.max(0, i - w - 1)], b = L[Math.min(w * h - 1, i + w + 1)];
    let v = 0.42 + L[i] * 0.5 + (a - b) * 1.6;
    const n = (Math.sin(xx * 12.9898 + y * 78.233) * 43758.5453) % 1;
    v += (n - 0.5) * 0.08;
    v = Math.max(0, Math.min(1, v));
    p[i * 4] = 120 + v * 115; p[i * 4 + 1] = 112 + v * 110; p[i * 4 + 2] = 100 + v * 100;
  }
  x.putImageData(d, 0, 0); return c;
}

// ---------------------------------------------------------------- text helpers
function font(x, size, weight = 900, fam = SERIF, style = '') { x.font = `${style} ${weight} ${size}px ${fam}`; }
function fit(x, text, maxW, size, weight = 900, fam = SERIF, style = '') {
  let s = size; font(x, s, weight, fam, style);
  while (s > 8 && x.measureText(text).width > maxW) { s -= 1; font(x, s, weight, fam, style); }
  return s;
}
function txt(x, text, X, Y, maxW, size, color, { weight = 900, fam = SERIF, align = 'center', stroke, sw = 4, style = '', shadow } = {}) {
  fit(x, text, maxW, size, weight, fam, style);
  x.textAlign = align; x.textBaseline = 'middle';
  if (shadow) { x.shadowColor = shadow; x.shadowBlur = 8; x.shadowOffsetY = 2; }
  if (stroke) { x.lineJoin = 'round'; x.strokeStyle = stroke; x.lineWidth = sw; x.strokeText(text, X, Y); }
  x.fillStyle = color; x.fillText(text, X, Y);
  x.shadowColor = 'transparent'; x.shadowBlur = 0; x.shadowOffsetY = 0;
}
function rays(x, cx, cy, n, r, c1, c2, rot = 0) {
  for (let k = 0; k < n; k++) {
    const a0 = rot + k * Math.PI * 2 / n, a1 = a0 + Math.PI / n;
    x.fillStyle = k % 2 ? c1 : c2;
    x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r); x.lineTo(cx + Math.cos(a1) * r, cy + Math.sin(a1) * r); x.closePath(); x.fill();
  }
}
function star(x, cx, cy, r, color) {
  x.fillStyle = color; x.beginPath();
  for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.42 : r; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  x.closePath(); x.fill();
}
function heart(x, cx, cy, s, color) {
  x.fillStyle = color; x.beginPath();
  x.moveTo(cx, cy + s * 0.35);
  x.bezierCurveTo(cx - s, cy - s * 0.35, cx - s * 0.45, cy - s, cx, cy - s * 0.45);
  x.bezierCurveTo(cx + s * 0.45, cy - s, cx + s, cy - s * 0.35, cx, cy + s * 0.35);
  x.fill();
}
// draw image "cover" into rect
function cover(x, img, X, Y, W, H, fx = 0.5, fy = 0.5) {
  const s = Math.max(W / img.width, H / img.height); const w = img.width * s, h = img.height * s;
  x.drawImage(img, X + (W - w) * fx, Y + (H - h) * fy, w, h);
}
function frame(x, W, H, color, lw = 10) { x.strokeStyle = color; x.lineWidth = lw; x.strokeRect(lw / 2, lw / 2, W - lw, H - lw); }
function partyHat(x, cx, top, s) {
  x.save(); x.translate(cx, top); x.rotate(-0.25);
  x.fillStyle = '#ff3d7f'; x.beginPath(); x.moveTo(0, -s * 1.3); x.lineTo(-s * 0.55, 0); x.lineTo(s * 0.55, 0); x.closePath(); x.fill();
  x.fillStyle = '#ffd34d'; for (let k = 0; k < 3; k++) { x.beginPath(); x.arc(-s * 0.15 + k * 0.15 * s, -s * 0.3 - k * s * 0.3, s * 0.08, 0, 7); x.fill(); }
  x.fillStyle = '#7df9ff'; x.beginPath(); x.arc(0, -s * 1.3, s * 0.14, 0, 7); x.fill();
  x.restore();
}
function confettiDots(x, W, H, n, seed = 1) {
  const cols = ['#ffd34d', '#ff3d7f', '#7df9ff', '#9dff7a', '#ffffff', '#b78cff'];
  for (let k = 0; k < n; k++) {
    const r = (s) => { const v = Math.sin((k + 1) * 12.9898 + s * 78.233 + seed) * 43758.5453; return v - Math.floor(v); };
    x.fillStyle = cols[k % cols.length]; x.save(); x.translate(r(1) * W, r(2) * H); x.rotate(r(3) * 6); x.fillRect(-4, -2, 8, 4); x.restore();
  }
}

// ---------------------------------------------------------------- the posters (512 x 320 each)
const P = [];
// 0 AUGUST KNOWS BEST
P[0] = (x, W, H, I) => {
  x.fillStyle = '#b3121f'; x.fillRect(0, 0, W, H);
  rays(x, 120, 200, 18, 420, 'rgba(255,210,90,0.10)', 'rgba(0,0,0,0)', 0.1);
  x.drawImage(I.headGold, -30, 20, 300, 300);
  txt(x, 'AUGUST', 375, 92, 240, 74, '#ffd34d', { stroke: '#5a0008', sw: 6 });
  txt(x, 'KNOWS', 375, 160, 240, 58, '#fff', {});
  txt(x, 'BEST', 375, 222, 240, 74, '#fff', {});
  x.fillStyle = '#ffd34d'; x.fillRect(268, 268, 214, 4);
  txt(x, 'and he’s not even trying', 375, 290, 230, 18, '#ffd9a0', { weight: 500, style: 'italic' });
  frame(x, W, H, '#ffd34d', 8);
};
// 1 TAXES ARE THEFT. AUGUST IS LOVE.
P[1] = (x, W, H, I) => {
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#ffe3ea'); g.addColorStop(1, '#ffb3c7');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let k = 0; k < 14; k++) heart(x, 30 + (k * 97) % W, 30 + (k * 61) % H, 10 + (k % 3) * 5, 'rgba(255,60,120,0.18)');
  heart(x, 390, 190, 150, '#ff3d7f');
  x.drawImage(I.head, 270, 40, 260, 260);
  txt(x, 'TAXES ARE', 140, 70, 250, 44, '#2a1030', { fam: SANS, weight: 800 });
  txt(x, 'THEFT.', 140, 120, 250, 60, '#2a1030', { fam: SANS, weight: 800 });
  txt(x, 'AUGUST', 140, 196, 250, 58, '#ff3d7f', { stroke: '#fff', sw: 6 });
  txt(x, 'IS LOVE.', 140, 252, 250, 50, '#ff3d7f', { stroke: '#fff', sw: 6 });
  frame(x, W, H, '#fff', 8);
};
// 2 ONE MAN. ONE ISLAND. ZERO VAT.
P[2] = (x, W, H, I) => {
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#ff9a3d'); g.addColorStop(0.55, '#ffd07a'); g.addColorStop(0.56, '#17a2b8'); g.addColorStop(1, '#0b5d77');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // the August sun
  x.fillStyle = 'rgba(255,240,160,0.9)'; x.beginPath(); x.arc(256, 150, 92, 0, 7); x.fill();
  x.save(); x.beginPath(); x.arc(256, 150, 88, 0, 7); x.clip(); x.drawImage(I.headGold, 156, 48, 200, 200); x.restore();
  // island + palm
  x.fillStyle = '#f4d58d'; x.beginPath(); x.ellipse(256, 182, 120, 16, 0, 0, 7); x.fill();
  x.strokeStyle = '#3b2a14'; x.lineWidth = 6; x.beginPath(); x.moveTo(330, 180); x.quadraticCurveTo(342, 130, 360, 104); x.stroke();
  x.fillStyle = '#1f6b3a'; for (let k = 0; k < 5; k++) { x.save(); x.translate(360, 104); x.rotate(-2.6 + k * 0.9); x.beginPath(); x.ellipse(24, 0, 28, 7, 0, 0, 7); x.fill(); x.restore(); }
  txt(x, 'ONE MAN.  ONE ISLAND.', 256, 236, 470, 40, '#fff', { fam: SANS, weight: 800, stroke: '#063b4e', sw: 5 });
  txt(x, 'ZERO VAT.', 256, 284, 470, 52, '#ffd34d', { stroke: '#063b4e', sw: 6 });
};
// 3 HAVE YOU THANKED AUGUST TODAY?
P[3] = (x, W, H, I) => {
  x.fillStyle = '#ffd400'; x.fillRect(0, 0, W, H);
  rays(x, 400, 330, 24, 600, '#ffc400', '#ffe14d');
  x.drawImage(I.head, 270, 40, 280, 280);
  txt(x, 'HAVE YOU', 150, 62, 270, 46, '#111', { fam: SANS, weight: 800 });
  txt(x, 'THANKED', 150, 118, 270, 60, '#111', { fam: SANS, weight: 800 });
  txt(x, 'AUGUST', 150, 180, 270, 64, '#d6001c', { stroke: '#111', sw: 3 });
  txt(x, 'TODAY?', 150, 238, 270, 52, '#111', { fam: SANS, weight: 800 });
  // speech bubble "you're welcome"
  x.fillStyle = '#fff'; x.beginPath(); x.roundRect(318, 18, 170, 46, 14); x.fill();
  x.beginPath(); x.moveTo(380, 60); x.lineTo(392, 82); x.lineTo(400, 60); x.fill();
  txt(x, 'you’re welcome', 403, 41, 155, 20, '#111', { weight: 700, style: 'italic' });
  frame(x, W, H, '#111', 8);
};
// 4 VISA-FREE SINCE DAY 1
P[4] = (x, W, H, I) => {
  x.fillStyle = '#123a75'; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(255,255,255,0.07)'; x.lineWidth = 1; for (let k = -H; k < W; k += 12) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k + H, H); x.stroke(); }
  // passport photo page
  x.fillStyle = '#efe6cf'; x.fillRect(24, 28, 200, 264);
  x.fillStyle = '#cfd8e0'; x.fillRect(40, 44, 168, 190);
  x.drawImage(I.portrait, 40, 44, 168, 190);
  txt(x, 'AUGUST', 124, 254, 170, 22, '#123a75', { fam: SANS, weight: 800 });
  txt(x, 'Occupation: Legend', 124, 276, 170, 13, '#444', { fam: SANS, weight: 600 });
  // stamp
  x.save(); x.translate(170, 120); x.rotate(-0.35); x.strokeStyle = '#d61f3a'; x.lineWidth = 5; x.strokeRect(-70, -26, 140, 52);
  txt(x, 'APPROVED', 0, 1, 130, 30, '#d61f3a', { fam: SANS, weight: 800 }); x.restore();
  txt(x, 'VISA-FREE', 372, 92, 260, 54, '#fff', {});
  txt(x, 'SINCE', 372, 152, 260, 36, '#ffd34d', { fam: SANS, weight: 800 });
  txt(x, 'DAY 1', 372, 210, 260, 64, '#fff', {});
  txt(x, 'No forms. No queues. No “please wait”.', 372, 268, 260, 15, '#bcd0ff', { fam: SANS, weight: 600 });
};
// 5 WARHOL 4-UP
P[5] = (x, W, H, I) => {
  const cells = [I.war[0], I.war[1], I.war[2], I.war[3]];
  const bgs = ['#ff3d7f', '#2ec4ff', '#ffd400', '#7dff6a'];
  const cw = W / 2, ch = (H - 34) / 2;
  for (let k = 0; k < 4; k++) {
    const X = (k % 2) * cw, Y = Math.floor(k / 2) * ch;
    x.fillStyle = bgs[k]; x.fillRect(X, Y, cw, ch);
    x.save(); x.beginPath(); x.rect(X, Y, cw, ch); x.clip(); x.drawImage(cells[k], X + cw / 2 - 75, Y - 6, 150, 150); x.restore();
  }
  x.fillStyle = '#111'; x.fillRect(0, H - 34, W, 34);
  txt(x, 'AUGUST  AUGUST  AUGUST  AUGUST', W / 2, H - 17, W - 30, 22, '#fff', { fam: SANS, weight: 800 });
};
// 6 HERO: gold full body
P[6] = (x, W, H, I) => {
  x.fillStyle = '#0d0b08'; x.fillRect(0, 0, W, H);
  rays(x, 140, 120, 28, 520, 'rgba(232,185,49,0.22)', 'rgba(0,0,0,0)');
  x.drawImage(I.bodyGold, 50, 8, 180, 360);
  txt(x, 'OUR', 375, 70, 240, 34, '#e8b931', { fam: SANS, weight: 800 });
  txt(x, 'MODEST', 375, 128, 240, 62, '#ffe7a0', {});
  txt(x, 'LEADER', 375, 194, 240, 62, '#ffe7a0', {});
  x.fillStyle = '#e8b931'; x.fillRect(285, 232, 180, 3);
  txt(x, '(he asked for a smaller poster)', 375, 256, 230, 15, '#bfa361', { weight: 500, style: 'italic' });
  frame(x, W, H, '#e8b931', 6);
};
// 7 SOVIET CONSTRUCTIVIST
P[7] = (x, W, H, I) => {
  x.fillStyle = '#efe0c2'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#c4161c'; x.beginPath(); x.moveTo(0, 0); x.lineTo(300, 0); x.lineTo(170, H); x.lineTo(0, H); x.closePath(); x.fill();
  x.fillStyle = '#111'; x.beginPath(); x.moveTo(300, 0); x.lineTo(330, 0); x.lineTo(200, H); x.lineTo(170, H); x.closePath(); x.fill();
  x.save(); x.translate(256, 160); x.rotate(-0.12); x.fillStyle = '#111'; x.fillRect(-300, 90, 600, 10); x.restore();
  x.drawImage(I.headRed, -10, 30, 290, 290);
  star(x, 455, 60, 34, '#c4161c');
  txt(x, 'АВГУСТ', 380, 132, 230, 66, '#c4161c', { fam: SANS, weight: 800 });
  txt(x, 'ВПЕРЁД!', 380, 186, 230, 36, '#111', { fam: SANS, weight: 800 });
  txt(x, 'FORWARD TO', 385, 236, 220, 26, '#111', { fam: SANS, weight: 800 });
  txt(x, 'LOWER TAXES!', 385, 270, 220, 30, '#c4161c', { fam: SANS, weight: 800 });
};
// 8 DANISH HYGGE
P[8] = (x, W, H, I) => {
  x.fillStyle = '#c8102e'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#fff'; x.fillRect(150, 0, 36, H); x.fillRect(0, 142, W, 36);
  // cosy window light
  x.fillStyle = 'rgba(255,200,120,0.25)'; x.beginPath(); x.arc(380, 150, 140, 0, 7); x.fill();
  x.drawImage(I.headWarm, 260, 30, 270, 270);
  // candles
  for (let k = 0; k < 3; k++) {
    const cx = 40 + k * 46; x.fillStyle = '#f8f1e3'; x.fillRect(cx - 9, 250 - k * 8, 18, 60 + k * 8);
    x.fillStyle = '#ffcc40'; x.beginPath(); x.ellipse(cx, 238 - k * 8, 6, 12, 0, 0, 7); x.fill();
  }
  txt(x, 'HYGGE.', 86, 60, 160, 40, '#fff', {});
  txt(x, 'NO VAT.', 86, 104, 160, 36, '#ffe08a', {});
  x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(196, 262, 300, 44);
  txt(x, 'Tak, August ♥', 346, 284, 280, 30, '#fff', { style: 'italic' });
};
// 9 AUGUST IS WATCHING (YOU LOOK GREAT)
P[9] = (x, W, H, I) => {
  x.fillStyle = '#1b2230'; x.fillRect(0, 0, W, H);
  x.drawImage(I.headGray, 140, -10, 340, 340);
  const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#1b2230'); g.addColorStop(0.45, 'rgba(27,34,48,0.7)'); g.addColorStop(0.7, 'rgba(27,34,48,0)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  txt(x, 'AUGUST', 140, 78, 250, 56, '#fff', { fam: SANS, weight: 800 });
  txt(x, 'IS WATCHING', 140, 130, 250, 38, '#ffd34d', { fam: SANS, weight: 800 });
  txt(x, '(and he thinks', 140, 196, 250, 26, '#cfd8e6', { style: 'italic', weight: 700 });
  txt(x, 'you look great)', 140, 230, 250, 26, '#cfd8e6', { style: 'italic', weight: 700 });
  x.fillStyle = '#ffd34d'; x.fillRect(30, 280, 50, 6);
};
// 10 HAPPY AUGUSTMONTH
P[10] = (x, W, H, I) => {
  const g = x.createRadialGradient(256, 160, 20, 256, 160, 320); g.addColorStop(0, '#6a2cff'); g.addColorStop(1, '#22085a');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  confettiDots(x, W, H, 90, 3);
  x.drawImage(I.head, 150, 60, 212, 212);
  partyHat(x, 262, 80, 56);
  txt(x, 'HAPPY', 256, 34, 300, 34, '#ffd34d', { fam: SANS, weight: 800, stroke: '#22085a', sw: 5 });
  txt(x, 'AUGUSTMONTH!', 256, 288, 480, 50, '#fff', { stroke: '#ff3d7f', sw: 7 });
};
// 11 IN AUGUST WE TRUST
P[11] = (x, W, H, I) => {
  x.fillStyle = '#dfe9d3'; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(30,80,50,0.18)'; x.lineWidth = 1;
  for (let k = 0; k < 40; k++) { x.beginPath(); x.ellipse(256, 160, 40 + k * 7, 20 + k * 4, 0, 0, 7); x.stroke(); }
  x.strokeStyle = '#2b5a3a'; x.lineWidth = 6; x.strokeRect(12, 12, W - 24, H - 24); x.lineWidth = 2; x.strokeRect(22, 22, W - 44, H - 44);
  x.fillStyle = '#efe9d6'; x.beginPath(); x.ellipse(256, 150, 92, 112, 0, 0, 7); x.fill();
  x.save(); x.beginPath(); x.ellipse(256, 150, 86, 106, 0, 0, 7); x.clip(); x.drawImage(I.headGreen, 156, 44, 200, 200); x.restore();
  x.strokeStyle = '#2b5a3a'; x.lineWidth = 4; x.beginPath(); x.ellipse(256, 150, 90, 110, 0, 0, 7); x.stroke();
  txt(x, '₳100', 74, 64, 100, 44, '#2b5a3a', {}); txt(x, '₳100', W - 74, 64, 100, 44, '#2b5a3a', {});
  txt(x, 'IN AUGUST', 90, 176, 130, 22, '#2b5a3a', { fam: SANS, weight: 800 }); txt(x, 'WE TRUST', W - 90, 176, 130, 22, '#2b5a3a', { fam: SANS, weight: 800 });
  txt(x, 'NOT LEGAL TENDER IN DENMARK · VALID EVERYWHERE COOL', 256, 286, 440, 13, '#2b5a3a', { fam: SANS, weight: 700 });
};

// ---------------------------------------------------------------- banners (256 x 512, vertical)
const BN = [];
const bannerBase = (x, W, H, bg, edge) => {
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  x.fillStyle = edge; x.fillRect(0, 0, W, 14); x.fillRect(0, H - 14, W, 14); x.fillRect(0, 0, 10, H); x.fillRect(W - 10, 0, 10, H);
};
BN[0] = (x, W, H, I) => { bannerBase(x, W, H, '#b3121f', '#ffd34d'); x.drawImage(I.headGold, -30, 60, 316, 316); star(x, W / 2, 46, 22, '#ffd34d'); txt(x, 'AUGUST', W / 2, 430, 220, 54, '#ffd34d', {}); txt(x, '★ ★ ★', W / 2, 478, 200, 22, '#ffd34d', { fam: SANS }); };
BN[1] = (x, W, H, I) => { bannerBase(x, W, H, '#e8b931', '#7a4b00'); rays(x, W / 2, 200, 20, 300, 'rgba(255,255,255,0.18)', 'rgba(0,0,0,0)'); x.drawImage(I.head, -20, 50, 296, 296); txt(x, 'GLORY', W / 2, 410, 220, 50, '#3d2100', {}); txt(x, 'TO AUGUST', W / 2, 458, 220, 32, '#3d2100', { fam: SANS, weight: 800 }); };
BN[2] = (x, W, H, I) => { bannerBase(x, W, H, '#123a75', '#ffffff'); x.drawImage(I.headBlue, -20, 40, 296, 296); txt(x, 'THE', W / 2, 380, 200, 30, '#fff', { fam: SANS, weight: 800 }); txt(x, 'FOUNDER', W / 2, 430, 220, 46, '#ffd34d', {}); txt(x, 'zero taxes · zero visas', W / 2, 474, 220, 15, '#bcd0ff', { fam: SANS, weight: 600 }); };
BN[3] = (x, W, H, I) => { bannerBase(x, W, H, '#0e3b2e', '#e8b931'); x.drawImage(I.bodyGold, 18, 30, 220, 440); txt(x, 'LIBERTY', W / 2, 470, 220, 34, '#e8b931', {}); };
BN[4] = (x, W, H, I) => { bannerBase(x, W, H, '#c4161c', '#111'); x.drawImage(I.headRed, -40, 90, 336, 336); txt(x, 'АВГУСТ', W / 2, 60, 220, 46, '#fff', { fam: SANS, weight: 800 }); txt(x, 'ВПЕРЁД!', W / 2, 470, 220, 36, '#fff', { fam: SANS, weight: 800 }); };
BN[5] = (x, W, H, I) => { bannerBase(x, W, H, '#ffffff', '#c8102e'); x.fillStyle = '#c8102e'; x.fillRect(10, 330, W - 20, 30); x.drawImage(I.headWarm, -20, 30, 296, 296); txt(x, 'TAK,', W / 2, 400, 200, 40, '#c8102e', {}); txt(x, 'AUGUST', W / 2, 452, 220, 48, '#c8102e', {}); };
BN[6] = (x, W, H, I) => { bannerBase(x, W, H, '#4b1cc4', '#ffd34d'); confettiDots(x, W, H, 60, 7); x.drawImage(I.head, -10, 110, 276, 276); partyHat(x, 136, 126, 60); txt(x, 'AUGUST', W / 2, 430, 220, 50, '#ffd34d', { stroke: '#22085a', sw: 5 }); txt(x, 'MONTH!', W / 2, 476, 220, 36, '#fff', { fam: SANS, weight: 800 }); };
BN[7] = (x, W, H, I) => { bannerBase(x, W, H, '#ff3d7f', '#fff'); confettiDots(x, W, H, 60, 9); x.drawImage(I.headGold, -10, 60, 276, 276); partyHat(x, 140, 76, 56); txt(x, 'PARTY', W / 2, 400, 220, 50, '#fff', {}); txt(x, 'TIME', W / 2, 452, 220, 50, '#ffd34d', { stroke: '#7a0030', sw: 5 }); };

// ---------------------------------------------------------------- shared canvases / textures
const C = {};
export function posterCanvas() { return C.posters || (C.posters = placeholder(PW * PCOLS, 1024, '#b3121f')); }
export function bannerCanvas() { return C.banners || (C.banners = placeholder(BW * BCOLS, BH, '#e8b931')); }
function placeholder(w, h, col) { const c = cv(w, h); const x = c.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, w, h); return c; }

const T = {};
function tex(key, canvasFn, srgb = true) {
  if (T[key]) return T[key];
  const t = new THREE.CanvasTexture(canvasFn());
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return (T[key] = t);
}
export const posterTex = () => tex('posters', posterCanvas);
export const bannerTex = () => tex('banners', bannerCanvas);
export const stoneTex = () => tex('stone', () => C.stone || (C.stone = placeholder(512, 512, '#9a948a')));
export const blimpTex = () => tex('blimp', () => C.blimp || (C.blimp = placeholder(512, 192, '#ffffff')));
export const signalTex = () => tex('signal', () => C.signal || (C.signal = placeholder(256, 256, '#000000')));
export const coinTex = () => tex('coin', () => C.coin || (C.coin = placeholder(256, 256, '#e8b931')));
export const plaqueTex = () => tex('plaque', () => C.plaque || (C.plaque = placeholder(256, 128, '#e8b931')));
export const logoTex = () => tex('logo', () => C.logo || (C.logo = placeholder(256, 256, '#d6001c')));
export const altarTex = () => tex('altar', () => C.altar || (C.altar = placeholder(256, 320, '#e8b931')));
// the Residence's giant founder portrait: 3 cells of 512x640 (0 front: real photo in a gold frame, 1 back, 2 unveiling curtain)
export const FW = 512, FH = 640;
export const founderTex = () => tex('founder', () => C.founder || (C.founder = placeholder(FW * 3, FH, '#8a0f1a')));

export function posterCellUV(i) { const c = i % PCOLS, r = Math.floor(i / PCOLS); return { u: c * PW / (PW * PCOLS), v: 1 - (r + 1) * PH / 1024, su: 1 / PCOLS, sv: PH / 1024 }; }
export function bannerCellUV(i) { return { u: i / BCOLS, v: 0, su: 1 / BCOLS, sv: 1 }; }

// data URLs (for DOM)
const URLS = {};
export function posterURL(i) {
  const k = 'p' + i; if (URLS[k] && ready) return URLS[k];
  const c = cv(PW, PH); const x = c.getContext('2d');
  const col = i % PCOLS, row = Math.floor(i / PCOLS);
  x.drawImage(posterCanvas(), col * PW, row * PH, PW, PH, 0, 0, PW, PH);
  return (URLS[k] = c.toDataURL('image/jpeg', 0.85));
}
export function coinURL() { if (URLS.coin && ready) return URLS.coin; return (URLS.coin = (C.coin || coinTex().image).toDataURL('image/png')); }
export function noteURL() { if (URLS.note && ready) return URLS.note; return (URLS.note = (C.note || placeholder(200, 96, '#7fb27f')).toDataURL('image/png')); }
export function stampCanvas() { return C.stamp || placeholder(150, 180, '#fff'); }
export function headImg() { return A && A.head; }
export const URL_HEAD = headUrl, URL_PORTRAIT = portraitUrl, URL_BODY = bodyUrl, URL_FACE = faceUrl;

// ---------------------------------------------------------------- one-off art
function drawCoin(I) {
  const S = 256, c = C.coin || (C.coin = cv(S, S)), x = c.getContext('2d');
  x.clearRect(0, 0, S, S);
  const g = x.createRadialGradient(S * 0.4, S * 0.35, 10, S / 2, S / 2, S / 2); g.addColorStop(0, '#fff3b8'); g.addColorStop(0.5, '#e8b931'); g.addColorStop(1, '#8a5a00');
  x.fillStyle = g; x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 2, 0, 7); x.fill();
  x.fillStyle = '#c9971c'; x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 22, 0, 7); x.fill();
  // beads
  x.fillStyle = '#fff0a8'; for (let k = 0; k < 48; k++) { const a = k / 48 * Math.PI * 2; x.beginPath(); x.arc(S / 2 + Math.cos(a) * (S / 2 - 11), S / 2 + Math.sin(a) * (S / 2 - 11), 2.6, 0, 7); x.fill(); }
  x.save(); x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 24, 0, 7); x.clip();
  x.drawImage(I.headCoin, 34, 40, 188, 188);
  x.restore();
  // curved text
  const t = '★ IN AUGUST WE TRUST ★ ₳1 ';
  x.fillStyle = '#5a3a00'; font(x, 15, 800, SANS); x.textAlign = 'center'; x.textBaseline = 'middle';
  const R = S / 2 - 33;
  for (let k = 0; k < t.length; k++) {
    const a = -Math.PI * 0.95 + k * (Math.PI * 1.9 / t.length);
    if (Math.sin(a) > 0.55) continue; // keep the bottom clear for the bust
    x.save(); x.translate(S / 2 + Math.cos(a) * R, S / 2 + Math.sin(a) * R); x.rotate(a + Math.PI / 2); x.fillText(t[k], 0, 0); x.restore();
  }
}
function drawNote(I) {
  const W = 200, H = 96, c = C.note || (C.note = cv(W, H)), x = c.getContext('2d');
  x.fillStyle = '#cfe3c4'; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(40,90,50,0.25)'; for (let k = 0; k < 20; k++) { x.beginPath(); x.ellipse(W / 2, H / 2, 20 + k * 6, 10 + k * 3, 0, 0, 7); x.stroke(); }
  x.strokeStyle = '#2b5a3a'; x.lineWidth = 3; x.strokeRect(4, 4, W - 8, H - 8);
  x.fillStyle = '#efe9d6'; x.beginPath(); x.ellipse(W / 2, H / 2, 30, 38, 0, 0, 7); x.fill();
  x.save(); x.beginPath(); x.ellipse(W / 2, H / 2, 28, 36, 0, 0, 7); x.clip(); x.drawImage(I.headGreen, W / 2 - 40, H / 2 - 38, 80, 80); x.restore();
  txt(x, '₳100', 34, 26, 60, 22, '#2b5a3a', {}); txt(x, '₳100', W - 34, H - 24, 60, 22, '#2b5a3a', {});
  txt(x, 'AUGUST', 34, H - 22, 60, 12, '#2b5a3a', { fam: SANS, weight: 800 }); txt(x, 'RESERVE', W - 34, 24, 60, 12, '#2b5a3a', { fam: SANS, weight: 800 });
}
function drawStamp(I) {
  const W = 150, H = 180, c = C.stamp || (C.stamp = cv(W, H)), x = c.getContext('2d');
  x.clearRect(0, 0, W, H);
  x.fillStyle = '#fffaf0'; x.fillRect(0, 0, W, H);
  x.globalCompositeOperation = 'destination-out';
  for (let k = 0; k <= 15; k++) { x.beginPath(); x.arc(k * W / 15, 0, 4.5, 0, 7); x.fill(); x.beginPath(); x.arc(k * W / 15, H, 4.5, 0, 7); x.fill(); }
  for (let k = 0; k <= 18; k++) { x.beginPath(); x.arc(0, k * H / 18, 4.5, 0, 7); x.fill(); x.beginPath(); x.arc(W, k * H / 18, 4.5, 0, 7); x.fill(); }
  x.globalCompositeOperation = 'source-over';
  x.fillStyle = '#b3121f'; x.fillRect(12, 12, W - 24, H - 24);
  x.drawImage(I.headGold, 0, 20, 150, 150);
  txt(x, 'AUGUST REPUBLIC', W / 2, 26, W - 30, 12, '#ffd34d', { fam: SANS, weight: 800 });
  txt(x, '₳2', W - 32, H - 28, 40, 22, '#fff', {});
}
function drawStone(I) {
  const S = 512, c = C.stone || (C.stone = cv(S, S)), x = c.getContext('2d');
  // rock background
  x.fillStyle = '#8f887c'; x.fillRect(0, 0, S, S);
  for (let k = 0; k < 900; k++) {
    const r = (s) => { const v = Math.sin((k + 1) * 12.9898 + s * 78.233) * 43758.5453; return v - Math.floor(v); };
    x.fillStyle = `rgba(${r(1) > 0.5 ? '255,250,240' : '40,36,30'},${0.04 + r(2) * 0.08})`;
    x.beginPath(); x.ellipse(r(3) * S, r(4) * S, 4 + r(5) * 26, 2 + r(6) * 10, r(7) * 3, 0, 7); x.fill();
  }
  const face = stone(I.head, 420, 420);
  // mask the carved face with the cut-out alpha
  const m = cv(420, 420), mx = m.getContext('2d'); mx.drawImage(face, 0, 0); mx.globalCompositeOperation = 'destination-in'; mx.drawImage(I.head, 0, 0, 420, 420);
  x.shadowColor = 'rgba(0,0,0,0.55)'; x.shadowBlur = 18; x.shadowOffsetX = 6; x.shadowOffsetY = 10;
  x.drawImage(m, 46, 40);
  x.shadowColor = 'transparent';
  // soft vignette into rock
  const g = x.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S * 0.72); g.addColorStop(0, 'rgba(143,136,124,0)'); g.addColorStop(1, 'rgba(143,136,124,0.95)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
}
function drawBlimp(I) {
  const W = 512, H = 192, c = C.blimp || (C.blimp = cv(W, H)), x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#e8b931'; x.fillRect(0, 0, W, 16); x.fillRect(0, H - 16, W, 16);
  x.drawImage(I.head, 6, 6, 186, 186);
  txt(x, 'AUGUST', 350, 78, 300, 76, '#b3121f', { stroke: '#fff', sw: 2 });
  txt(x, 'IS LOVE ♥ ZERO VAT', 350, 140, 300, 28, '#123a75', { fam: SANS, weight: 800 });
}
function drawSignal(I) {
  const S = 256, c = C.signal || (C.signal = cv(S, S)), x = c.getContext('2d');
  x.clearRect(0, 0, S, S);
  const g = x.createRadialGradient(S / 2, S / 2, 10, S / 2, S / 2, S / 2); g.addColorStop(0, 'rgba(255,236,150,1)'); g.addColorStop(0.72, 'rgba(255,214,90,0.9)'); g.addColorStop(0.86, 'rgba(255,200,60,0.35)'); g.addColorStop(1, 'rgba(255,200,60,0)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  // silhouette of the head (black) using cutout alpha
  const m = cv(190, 190), mx = m.getContext('2d'); mx.drawImage(I.head, 0, 0, 190, 190); mx.globalCompositeOperation = 'source-in'; mx.fillStyle = '#000'; mx.fillRect(0, 0, 190, 190);
  x.globalAlpha = 0.92; x.drawImage(m, 33, 40); x.globalAlpha = 1;
  // glasses glint (the signature)
  x.strokeStyle = 'rgba(255,236,150,0.95)'; x.lineWidth = 4;
  x.beginPath(); x.roundRect(80, 103, 38, 22, 6); x.stroke(); x.beginPath(); x.roundRect(126, 100, 40, 22, 6); x.stroke();
  x.beginPath(); x.moveTo(118, 112); x.lineTo(126, 110); x.stroke();
}
function drawPlaque(I) {
  const W = 256, H = 128, c = C.plaque || (C.plaque = cv(W, H)), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#fff0b0'); g.addColorStop(1, '#b07d10');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.drawImage(I.headGold, 0, 0, 128, 128);
  txt(x, 'MINISTRY OF', 190, 34, 120, 16, '#3d2100', { fam: SANS, weight: 800 });
  txt(x, 'AUGUST', 190, 64, 120, 30, '#3d2100', {});
  txt(x, 'APPRECIATION', 190, 96, 120, 15, '#3d2100', { fam: SANS, weight: 800 });
}
function drawLogo(I) {
  const S = 256, c = C.logo || (C.logo = cv(S, S)), x = c.getContext('2d');
  x.fillStyle = '#d6001c'; x.beginPath(); x.roundRect(0, 0, S, S, 30); x.fill();
  x.drawImage(I.head, 20, 18, 216, 216);
  // golden glasses "arches"
  x.strokeStyle = '#ffc72c'; x.lineWidth = 12; x.lineJoin = 'round';
  x.beginPath(); x.roundRect(74, 98, 52, 34, 10); x.stroke(); x.beginPath(); x.roundRect(134, 94, 54, 34, 10); x.stroke();
  x.beginPath(); x.moveTo(126, 112); x.lineTo(134, 110); x.stroke();
  txt(x, 'McAUGUST’S', S / 2, 226, 230, 34, '#ffc72c', { fam: SANS, weight: 800, stroke: '#7a0010', sw: 5 });
}
function drawAltar(I) {
  const W = 256, H = 320, c = C.altar || (C.altar = cv(W, H)), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#3a0a10'); g.addColorStop(1, '#120306');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  rays(x, W / 2, 140, 30, 340, 'rgba(255,215,100,0.22)', 'rgba(0,0,0,0)');
  x.fillStyle = 'rgba(255,220,120,0.35)'; x.beginPath(); x.arc(W / 2, 128, 100, 0, 7); x.fill();
  x.drawImage(I.headGold, 8, 18, 240, 240);
  x.strokeStyle = '#e8b931'; x.lineWidth = 10; x.strokeRect(5, 5, W - 10, H - 10);
  txt(x, 'AUGUST', W / 2, 284, 220, 40, '#ffd34d', {});
}

// ---------------------------------------------------------------- the Residence portrait (gold frame, real photo)
function goldFrame(x, X, Y, W, H, t) {
  const g = x.createLinearGradient(X, Y, X + W, Y + H); g.addColorStop(0, '#fff1b0'); g.addColorStop(0.3, '#d9a520'); g.addColorStop(0.55, '#fff6c8'); g.addColorStop(0.8, '#a8740c'); g.addColorStop(1, '#f2cf5a');
  x.fillStyle = g; x.fillRect(X, Y, W, H);
  x.fillStyle = 'rgba(80,45,0,0.55)'; x.fillRect(X + t - 4, Y + t - 4, W - 2 * t + 8, H - 2 * t + 8);
  // beads along the frame
  x.fillStyle = 'rgba(255,250,215,0.9)';
  for (let k = 0; k < 2 * (W + H) / 22; k++) {
    const d = k * 22; let px, py;
    if (d < W) { px = X + d; py = Y + t / 2; } else if (d < W + H) { px = X + W - t / 2; py = Y + d - W; } else if (d < 2 * W + H) { px = X + W - (d - W - H); py = Y + H - t / 2; } else { px = X + t / 2; py = Y + H - (d - 2 * W - H); }
    x.beginPath(); x.arc(px, py, 3.2, 0, 7); x.fill();
  }
  // corner rosettes
  for (const [cx, cy] of [[X + t / 2, Y + t / 2], [X + W - t / 2, Y + t / 2], [X + t / 2, Y + H - t / 2], [X + W - t / 2, Y + H - t / 2]]) { star(x, cx, cy, t * 0.55, '#fff3b8'); x.fillStyle = '#b8860b'; x.beginPath(); x.arc(cx, cy, t * 0.16, 0, 7); x.fill(); }
}
function drawFounder(I) {
  const W = FW, H = FH, c = C.founder || (C.founder = cv(W * 3, H)), x = c.getContext('2d');
  // --- cell 0: the real photo in an ornate gold frame, red velvet plaque
  x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip();
  goldFrame(x, 0, 0, W, H, 34);
  const PX = 40, PY = 40, PWd = W - 80, PHt = H - 200;
  x.save(); x.beginPath(); x.rect(PX, PY, PWd, PHt); x.clip();
  const bg = x.createRadialGradient(W / 2, PY + PHt * 0.45, 20, W / 2, PY + PHt * 0.45, PHt * 0.8); bg.addColorStop(0, '#fff3c4'); bg.addColorStop(1, '#c98a12');
  x.fillStyle = bg; x.fillRect(PX, PY, PWd, PHt);
  rays(x, W / 2, PY + PHt * 0.42, 26, 520, 'rgba(255,255,255,0.22)', 'rgba(0,0,0,0)');
  cover(x, I.portrait, PX, PY, PWd, PHt, 0.5, 0.25);
  const vg = x.createLinearGradient(0, PY + PHt * 0.75, 0, PY + PHt); vg.addColorStop(0, 'rgba(60,20,0,0)'); vg.addColorStop(1, 'rgba(60,20,0,0.45)');
  x.fillStyle = vg; x.fillRect(PX, PY, PWd, PHt);
  x.restore();
  x.strokeStyle = '#5a3400'; x.lineWidth = 4; x.strokeRect(PX, PY, PWd, PHt);
  // plaque
  const py = PY + PHt + 14;
  const rg = x.createLinearGradient(0, py, 0, py + 112); rg.addColorStop(0, '#c4161c'); rg.addColorStop(1, '#6e0a10');
  x.fillStyle = rg; x.beginPath(); x.roundRect(PX + 6, py, PWd - 12, 112, 12); x.fill();
  x.strokeStyle = '#ffd34d'; x.lineWidth = 3; x.beginPath(); x.roundRect(PX + 14, py + 8, PWd - 28, 96, 9); x.stroke();
  txt(x, 'AUGUST', W / 2, py + 44, PWd - 60, 62, '#ffd34d', { stroke: '#3a0005', sw: 5 });
  txt(x, 'OUR FOUNDER · ZERO TAXES · ZERO VISAS', W / 2, py + 86, PWd - 60, 19, '#fff3d0', { fam: SANS, weight: 800 });
  x.restore();
  // --- cell 1 (back): gold head on red rays, "GLORY TO AUGUST"
  x.save(); x.translate(W, 0); x.beginPath(); x.rect(0, 0, W, H); x.clip();
  goldFrame(x, 0, 0, W, H, 34);
  x.save(); x.beginPath(); x.rect(40, 40, W - 80, H - 80); x.clip();
  x.fillStyle = '#b3121f'; x.fillRect(40, 40, W - 80, H - 80);
  rays(x, W / 2, 250, 28, 560, 'rgba(255,210,90,0.16)', 'rgba(0,0,0,0)', 0.1);
  x.drawImage(I.headGold, 40, 40, W - 80, W - 80);
  txt(x, 'GLORY', W / 2, H - 150, W - 120, 74, '#ffd34d', { stroke: '#4a0006', sw: 6 });
  txt(x, 'TO AUGUST', W / 2, H - 88, W - 120, 46, '#fff', { fam: SANS, weight: 800, stroke: '#4a0006', sw: 4 });
  x.restore(); x.restore();
  // --- cell 2: red velvet unveiling curtain with gold fringe + monogram
  x.save(); x.translate(W * 2, 0); x.beginPath(); x.rect(0, 0, W, H); x.clip();
  for (let k = 0; k < W; k += 2) { const f = 0.5 + 0.5 * Math.sin(k / W * Math.PI * 9); x.fillStyle = `rgb(${110 + f * 70 | 0},${8 + f * 14 | 0},${18 + f * 16 | 0})`; x.fillRect(k, 0, 2, H); }
  const sh = x.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(0,0,0,0.35)'); sh.addColorStop(0.3, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.25)');
  x.fillStyle = sh; x.fillRect(0, 0, W, H);
  x.fillStyle = '#e8b931'; x.fillRect(0, 0, W, 22); x.fillRect(0, H - 46, W, 10);
  for (let k = 0; k < W; k += 16) { x.fillStyle = k % 32 ? '#ffd34d' : '#b8860b'; x.fillRect(k + 3, H - 36, 9, 36); }
  x.fillStyle = 'rgba(255,211,77,0.95)'; x.beginPath(); x.arc(W / 2, H * 0.42, 92, 0, 7); x.fill();
  x.fillStyle = '#7a0a12'; x.beginPath(); x.arc(W / 2, H * 0.42, 80, 0, 7); x.fill();
  txt(x, 'A', W / 2, H * 0.42 + 6, 120, 120, '#ffd34d', {});
  txt(x, 'UNVEILING…', W / 2, H * 0.68, W - 80, 44, '#ffd34d', { fam: SANS, weight: 800, stroke: '#3a0005', sw: 4 });
  x.restore();
}

let _redraws = [];
// called by textures users to refresh after redraw
export function onRedraw(fn) { _redraws.push(fn); }

function drawAll() {
  const I = A;
  const pc = posterCanvas(), px = pc.getContext('2d');
  for (let i = 0; i < POSTERS.length; i++) {
    const col = i % PCOLS, row = Math.floor(i / PCOLS);
    px.save(); px.translate(col * PW, row * PH); px.beginPath(); px.rect(0, 0, PW, PH); px.clip();
    try { P[i](px, PW, PH, I); } catch (e) { console.warn('cult poster', i, e); }
    px.restore();
  }
  const bc = bannerCanvas(), bx = bc.getContext('2d');
  for (let i = 0; i < BCOLS; i++) {
    bx.save(); bx.translate(i * BW, 0); bx.beginPath(); bx.rect(0, 0, BW, BH); bx.clip();
    try { BN[i](bx, BW, BH, I); } catch (e) { console.warn('cult banner', i, e); }
    bx.restore();
  }
  for (const f of [drawCoin, drawNote, drawStamp, drawStone, drawBlimp, drawSignal, drawPlaque, drawLogo, drawAltar, drawFounder]) { try { f(I); } catch (e) { console.warn('cult art', f.name, e); } }
  for (const k in T) T[k].needsUpdate = true;
  for (const k in URLS) delete URLS[k];
  for (const f of _redraws) { try { f(); } catch (e) { console.warn(e); } }
}

let started = false;
export function loadArt() {
  if (started) return; started = true;
  Promise.all([loadImg(headUrl), loadImg(bodyUrl), loadImg(faceUrl), loadImg(portraitUrl)]).then(([head, body, face, portrait]) => {
    if (!head || !body || !portrait) { console.warn('cult: photos failed to load'); return; }
    const S = 320;
    A = {
      head, body, face, portrait,
      headGold: duotone(head, '#3a1d00', '#ffe08a', { mid: '#c98a12', contrast: 1.2 }),
      headRed: duotone(head, '#140000', '#ffb0a0', { mid: '#c4161c', contrast: 1.5 }),
      headGray: duotone(head, '#05070c', '#f2f4f8', { contrast: 1.3 }),
      headBlue: duotone(head, '#06142e', '#d8e6ff', { mid: '#3d7dd8', contrast: 1.2 }),
      headWarm: duotone(head, '#2a0f05', '#fff0d8', { mid: '#d88a5a', contrast: 1.05 }),
      headGreen: duotone(head, '#0f2a18', '#efe9d6', { contrast: 1.3 }),
      headCoin: duotone(head, '#5a3800', '#fff6c8', { mid: '#d9a320', contrast: 1.45 }),
      bodyGold: duotone(body, '#2a1500', '#ffe08a', { mid: '#c98a12', contrast: 1.2 }),
      war: [['#14002a', '#ff3d7f', '#ffd34d', '#fff5fb'], ['#001a33', '#2ec4ff', '#ff6b3d', '#f4fdff'], ['#2a1500', '#ff8a00', '#2ec4ff', '#fffbe0'], ['#00260f', '#7d3dff', '#ffd400', '#f3fff0']].map(p => posterize(head, p, { w: S, h: S })),
    };
    // keep alpha of cutouts on the posterized versions
    for (const c of A.war) { const x = c.getContext('2d'); x.globalCompositeOperation = 'destination-in'; x.drawImage(head, 0, 0, S, S); }
    const go = () => { drawAll(); if (!ready) { ready = true; for (const f of waiters.splice(0)) { try { f(); } catch (e) { console.warn(e); } } } };
    go();
    // redraw once web fonts are in (posters use Playfair / Inter)
    try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => setTimeout(drawAll, 50)); } catch { /* ignore */ }
  });
}
