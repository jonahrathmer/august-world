// Family module — procedural portrait art (SVG strings). No photos except August's own.
//   angelinaSVG()  elegant monogram portrait with a Khokhloma / Matryoshka floral frame
//   kidSVG(kid, day)  cute generated child avatar that grows up with the game years
//   flagSVG(code)  tiny vector flags (emoji flags do not render on Windows Chrome)
//   kidFlagSVG(seed) a crayon "new national flag" drawn by a child
let UID = 0;
const uid = (p) => `${p}${++UID}`;

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// ---------------------------------------------------------------- Angelina
export function angelinaSVG(size = 120, opts = {}) {
  const u = uid('ang');
  const petals = [];
  const n = 14;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 360;
    petals.push(`<g transform="rotate(${a} 100 100)">
      <path d="M100 6 C 108 14, 108 24, 100 32 C 92 24, 92 14, 100 6 Z" fill="url(#${u}g)" stroke="#5a3a05" stroke-width=".6"/>
      <path d="M100 11 L100 27" stroke="#7a1010" stroke-width="1.1" stroke-linecap="round" opacity=".55"/>
    </g>`);
    const b = a + 180 / n;
    petals.push(`<g transform="rotate(${b} 100 100)">
      <circle cx="100" cy="14" r="5.2" fill="#d4182f" stroke="#ffd76a" stroke-width=".8"/>
      <circle cx="98.4" cy="12.4" r="1.4" fill="#fff" opacity=".55"/>
      <path d="M95 24 q5 -4 10 0" stroke="#2f7a3a" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    </g>`);
  }
  const flowers = [-1, 1].map(s => `<g transform="translate(${100 + s * 30} 156)">
      ${[0, 72, 144, 216, 288].map(r => `<ellipse cx="0" cy="-5.2" rx="3.1" ry="5.4" fill="#e8304a" transform="rotate(${r})"/>`).join('')}
      <circle r="2.8" fill="#ffd76a"/>
      <path d="M${-s * 4} 6 q${-s * 8} 2 ${-s * 12} -4" stroke="#d9a520" stroke-width="1.4" fill="none"/>
    </g>`).join('');
  return `<svg class="fam-svg" viewBox="0 0 200 200" width="${size}" height="${size}" aria-label="Angelina" role="img">
    <defs>
      <radialGradient id="${u}r" cx="50%" cy="38%" r="65%"><stop offset="0" stop-color="#c8183a"/><stop offset=".65" stop-color="#8e0f27"/><stop offset="1" stop-color="#4a0614"/></radialGradient>
      <linearGradient id="${u}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff1b8"/><stop offset=".45" stop-color="#f2c544"/><stop offset="1" stop-color="#b8860b"/></linearGradient>
      <linearGradient id="${u}t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d6"/><stop offset=".5" stop-color="#ffd76a"/><stop offset="1" stop-color="#c8961e"/></linearGradient>
    </defs>
    <circle cx="100" cy="100" r="98" fill="#140707"/>
    <circle cx="100" cy="100" r="96" fill="none" stroke="url(#${u}g)" stroke-width="2.4"/>
    ${petals.join('')}
    <circle cx="100" cy="100" r="64" fill="url(#${u}r)" stroke="url(#${u}g)" stroke-width="3"/>
    <circle cx="100" cy="100" r="57" fill="none" stroke="#ffd76a" stroke-width="1" stroke-dasharray="1 4.5" opacity=".7"/>
    <path d="M78 66 L84 52 L92 62 L100 46 L108 62 L116 52 L122 66 Z" fill="url(#${u}t)" stroke="#8a5a00" stroke-width=".8"/>
    <circle cx="100" cy="46" r="3" fill="#fff" stroke="#c8961e" stroke-width=".8"/><circle cx="84" cy="52" r="2.2" fill="#fff"/><circle cx="116" cy="52" r="2.2" fill="#fff"/>
    <text x="100" y="134" text-anchor="middle" font-family="'Playfair Display', Georgia, serif" font-style="italic" font-weight="700" font-size="74" fill="url(#${u}t)" stroke="#5a3a05" stroke-width=".6">A</text>
    ${flowers}
    ${opts.veil ? `<path d="M40 62 Q100 0 160 62" stroke="#fff" stroke-width="2" fill="none" opacity=".6"/>` : ''}
  </svg>`;
}

// ---------------------------------------------------------------- kids
const HAIR = ['#f1d27a', '#e6c068', '#c99a5a', '#9a6438', '#5a3a22', '#d8894a'];
const BG = ['#ffd6e0', '#cfe8ff', '#d7f5d0', '#fff0b8', '#e7d6ff', '#ffe0c2'];

export function kidAgeDays(kid, day) { return Math.max(0, day - kid.born); }
export function kidAgeLabel(kid, day) {
  const d = kidAgeDays(kid, day);
  if (d < 30) return d <= 1 ? 'newborn' : `${d} days old`;
  if (d < 360) { const m = Math.floor(d / 30); return `${m} month${m > 1 ? 's' : ''} old`; }
  const y = Math.floor(d / 360); const m = Math.floor((d % 360) / 30);
  return `${y} yr${y > 1 ? 's' : ''}${m && y < 3 ? ` ${m} mo` : ''} old`;
}

export function kidSVG(kid, day, size = 64) {
  const u = uid('kid');
  const r = rng(kid.seed || 7);
  const hair = HAIR[kid.hair ?? Math.floor(r() * HAIR.length)];
  const bg = BG[(kid.seed || 0) % BG.length];
  const age = kidAgeDays(kid, day);
  const baby = age < 360, toddler = age < 360 * 3;
  const girl = kid.sex === 'f';
  const faceR = baby ? 27 : 29;
  const cy = baby ? 58 : 56;
  let hairBack = '', hairFront = '', extra = '';
  if (baby) {
    hairFront = `<path d="M50 ${cy - faceR + 2} q-6 -10 4 -14 q-2 6 4 8" stroke="${hair}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
    extra = `<circle cx="50" cy="${cy + 13}" r="6.5" fill="#7ec8f0" stroke="#fff" stroke-width="1.6"/><circle cx="50" cy="${cy + 13}" r="2.4" fill="#fff"/>`;
  } else if (girl) {
    hairBack = `<circle cx="${50 - faceR - 3}" cy="${cy - 2}" r="${toddler ? 8 : 10}" fill="${hair}"/><circle cx="${50 + faceR + 3}" cy="${cy - 2}" r="${toddler ? 8 : 10}" fill="${hair}"/>
      <circle cx="${50 - faceR + 2}" cy="${cy - 10}" r="3.2" fill="#ff5c8a"/><circle cx="${50 + faceR - 2}" cy="${cy - 10}" r="3.2" fill="#ff5c8a"/>`;
    hairFront = `<path d="M${50 - faceR} ${cy - 2} Q${50 - faceR} ${cy - faceR - 6} 50 ${cy - faceR - 4} Q${50 + faceR} ${cy - faceR - 6} ${50 + faceR} ${cy - 2} Q${50 + 10} ${cy - faceR + 10} 50 ${cy - faceR + 6} Q${50 - 14} ${cy - faceR + 12} ${50 - faceR} ${cy - 2} Z" fill="${hair}"/>`;
  } else {
    hairFront = `<path d="M${50 - faceR + 1} ${cy - 4} Q${50 - faceR} ${cy - faceR - 6} 50 ${cy - faceR - 5} Q${50 + faceR} ${cy - faceR - 6} ${50 + faceR - 1} ${cy - 4} L${50 + 18} ${cy - faceR + 7} L${50 + 10} ${cy - faceR + 11} L${50 + 2} ${cy - faceR + 7} L${50 - 7} ${cy - faceR + 12} L${50 - 16} ${cy - faceR + 8} Z" fill="${hair}"/>
      <path d="M50 ${cy - faceR - 5} q4 -7 9 -5" stroke="${hair}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  }
  const crown = kid.heir ? `<path d="M36 ${cy - faceR - 2} L38 ${cy - faceR - 14} L44 ${cy - faceR - 7} L50 ${cy - faceR - 17} L56 ${cy - faceR - 7} L62 ${cy - faceR - 14} L64 ${cy - faceR - 2} Z" fill="url(#${u}c)" stroke="#8a5a00" stroke-width=".8"/>
    <circle cx="50" cy="${cy - faceR - 17}" r="2" fill="#e8304a"/>` : '';
  return `<svg class="fam-svg" viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="${kid.name || 'baby'}">
    <defs><linearGradient id="${u}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset="1" stop-color="#e0a81e"/></linearGradient>
      <radialGradient id="${u}b" cx="50%" cy="35%" r="70%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="${bg}"/></radialGradient></defs>
    <circle cx="50" cy="50" r="49" fill="url(#${u}b)"/>
    <path d="M18 100 Q22 ${cy + faceR - 4} 50 ${cy + faceR - 6} Q78 ${cy + faceR - 4} 82 100 Z" fill="${girl ? '#ff8fb1' : '#6fb6ff'}"/>
    ${hairBack}
    <circle cx="50" cy="${cy}" r="${faceR}" fill="#ffe3cf"/>
    ${hairFront}
    <ellipse cx="${50 - 10}" cy="${cy + 2}" rx="${baby ? 2.6 : 3}" ry="${baby ? 2.2 : 3.6}" fill="#2a2030"/>
    <ellipse cx="${50 + 10}" cy="${cy + 2}" rx="${baby ? 2.6 : 3}" ry="${baby ? 2.2 : 3.6}" fill="#2a2030"/>
    <circle cx="${50 - 9}" cy="${cy + 0.6}" r="1" fill="#fff"/><circle cx="${50 + 11}" cy="${cy + 0.6}" r="1" fill="#fff"/>
    <ellipse cx="${50 - 17}" cy="${cy + 10}" rx="5" ry="3.2" fill="#ff9aa8" opacity=".6"/><ellipse cx="${50 + 17}" cy="${cy + 10}" rx="5" ry="3.2" fill="#ff9aa8" opacity=".6"/>
    ${baby ? extra : `<path d="M${50 - 7} ${cy + 11} Q50 ${cy + 18} ${50 + 7} ${cy + 11}" stroke="#a0404e" stroke-width="2.4" fill="none" stroke-linecap="round"/>`}
    ${crown}
  </svg>`;
}

// ---------------------------------------------------------------- flags
export function flagSVG(code, w = 22) {
  const h = Math.round(w * 2 / 3);
  const wrap = (inner, vb = '0 0 30 20') => `<svg class="fam-flag" viewBox="${vb}" width="${w}" height="${h}" preserveAspectRatio="none">${inner}</svg>`;
  switch (code) {
    case 'dk': return wrap(`<rect width="37" height="28" fill="#c8102e"/><rect x="12" width="4" height="28" fill="#fff"/><rect y="12" width="37" height="4" fill="#fff"/>`, '0 0 37 28');
    case 'ru': return wrap(`<rect width="30" height="20" fill="#fff"/><rect y="6.67" width="30" height="6.67" fill="#0039a6"/><rect y="13.33" width="30" height="6.67" fill="#d52b1e"/>`);
    case 'th': return wrap(`<rect width="30" height="20" fill="#a51931"/><rect y="3.33" width="30" height="13.33" fill="#f4f5f8"/><rect y="6.67" width="30" height="6.67" fill="#2d2a4a"/>`);
    case 'br': return wrap(`<rect width="30" height="20" fill="#009b3a"/><path d="M15 2 L28 10 L15 18 L2 10 Z" fill="#fedf00"/><circle cx="15" cy="10" r="4.4" fill="#002776"/><path d="M10.8 9.2 Q15 8 19.2 10.4" stroke="#fff" stroke-width=".7" fill="none"/>`);
    default: return wrap(`<rect width="30" height="20" fill="#e8b931"/><text x="15" y="15" text-anchor="middle" font-size="13" font-family="Georgia,serif" font-weight="900" fill="#0e3b2e">A</text>`);
  }
}
export function nationFlagSVG(colors, w = 22) {
  const [c1, c2, c3] = colors || ['#e8b931', '#0e3b2e', '#fff'];
  return `<svg class="fam-flag" viewBox="0 0 30 20" width="${w}" height="${Math.round(w * 2 / 3)}"><rect width="30" height="7" fill="${c1}"/><rect y="6.6" width="30" height="7" fill="${c3 || '#fff'}"/><rect y="13.3" width="30" height="6.7" fill="${c2}"/><text x="15" y="14.4" text-anchor="middle" font-size="9" font-family="Georgia,serif" font-weight="900" fill="rgba(0,0,0,.55)">A</text></svg>`;
}

// ---------------------------------------------------------------- crayon flag drawn by a child
const CRAYON = ['#ff3b3b', '#ff9f1c', '#ffd60a', '#2ec4b6', '#3a86ff', '#8338ec', '#ff5ca8', '#2bb34a'];
export function kidFlagColors(seed) {
  const r = rng(seed * 31 + 5);
  const pool = CRAYON.slice();
  const out = [];
  for (let k = 0; k < 3; k++) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  return out;
}
export function kidFlagSVG(seed, w = 260) {
  const r = rng(seed * 31 + 5);
  const [a, b, c] = kidFlagColors(seed);
  const jit = (v, s = 3) => (v + (r() - 0.5) * s).toFixed(1);
  const stripe = (y0, y1, col) => {
    let d = `M${jit(8)} ${jit(y0)}`;
    for (let x = 30; x <= 292; x += 26) d += ` L${jit(x)} ${jit(y0)}`;
    for (let x = 292; x >= 8; x -= 26) d += ` L${jit(x)} ${jit(y1)}`;
    // scribble hatching to look like crayon
    let h = '';
    for (let x = 14; x < 292; x += 7) h += `M${jit(x, 4)} ${jit(y0 + 2, 2)} L${jit(x - 6, 4)} ${jit(y1 - 2, 2)} `;
    return `<path d="${d} Z" fill="${col}" opacity=".78"/><path d="${h}" stroke="${col}" stroke-width="2.2" opacity=".55" fill="none" stroke-linecap="round"/>`;
  };
  const sx = 70 + r() * 30, sy = 62;
  let rays = '';
  for (let k = 0; k < 10; k++) { const an = k / 10 * Math.PI * 2; rays += `M${(sx + Math.cos(an) * 24).toFixed(1)} ${(sy + Math.sin(an) * 24).toFixed(1)} L${(sx + Math.cos(an) * 34).toFixed(1)} ${(sy + Math.sin(an) * 34).toFixed(1)} `; }
  const fig = (x, hgt, col) => `<g stroke="${col}" stroke-width="3" fill="none" stroke-linecap="round"><circle cx="${x}" cy="${140 - hgt}" r="${hgt * 0.16}"/><path d="M${x} ${140 - hgt * 0.84} L${x} ${140 - hgt * 0.38} M${x - hgt * 0.2} ${140 - hgt * 0.66} L${x + hgt * 0.2} ${140 - hgt * 0.66} M${x} ${140 - hgt * 0.38} L${x - hgt * 0.14} ${140 - 4} M${x} ${140 - hgt * 0.38} L${x + hgt * 0.14} ${140 - 4}"/></g>`;
  return `<svg class="fam-kidflag" viewBox="0 0 300 190" width="${w}" height="${Math.round(w * 190 / 300)}">
    <rect x="2" y="2" width="296" height="186" rx="6" fill="#fffdf6" stroke="#e5dcc4" stroke-width="2"/>
    ${stripe(14, 70, a)}${stripe(68, 124, b)}${stripe(122, 176, c)}
    <circle cx="${sx.toFixed(1)}" cy="${sy}" r="19" fill="#ffd60a" stroke="#ff9f1c" stroke-width="3"/>
    <path d="${rays}" stroke="#ff9f1c" stroke-width="4" stroke-linecap="round"/>
    <circle cx="${(sx - 6).toFixed(1)}" cy="${sy - 4}" r="2.2" fill="#333"/><circle cx="${(sx + 6).toFixed(1)}" cy="${sy - 4}" r="2.2" fill="#333"/>
    <path d="M${(sx - 7).toFixed(1)} ${sy + 5} Q${sx.toFixed(1)} ${sy + 12} ${(sx + 7).toFixed(1)} ${sy + 5}" stroke="#333" stroke-width="2.2" fill="none" stroke-linecap="round"/>
    <path d="M226 48 c-10 -16 -32 -4 -18 14 l18 18 l18 -18 c14 -18 -8 -30 -18 -14 z" fill="#ff3b6b" stroke="#c9184a" stroke-width="2.4"/>
    ${fig(186, 58, '#222')}${fig(214, 52, '#222')}${fig(242, 30, '#222')}
    <text x="150" y="184" text-anchor="middle" font-family="'Comic Sans MS','Chalkboard SE',cursive" font-size="11" fill="#555">OUR CONTREE ♥</text>
  </svg>`;
}

// a small Angelina avatar for toasts
export function angelinaIcon(size = 30) { return `<span class="fam-ti">${angelinaSVG(size)}</span>`; }
export function kidIcon(kid, day, size = 30) { return `<span class="fam-ti">${kidSVG(kid, day, size)}</span>`; }
