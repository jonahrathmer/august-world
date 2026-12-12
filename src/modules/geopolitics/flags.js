// Procedural SVG flags (emoji flags don't render on Windows Chrome, so we draw our own).
// flagSvg(id) -> svg string (viewBox 30x20) · flagUrl(id) -> data URI · flagImg(id) -> cached HTMLImageElement

function star(cx, cy, r, fill, rot = -Math.PI / 2) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = rot + i * Math.PI / 5; const rr = i % 2 ? r * 0.42 : r;
    d += (i ? 'L' : 'M') + (cx + Math.cos(a) * rr).toFixed(2) + ' ' + (cy + Math.sin(a) * rr).toFixed(2);
  }
  return `<path d="${d}Z" fill="${fill}"/>`;
}
const rect = (x, y, w, h, f) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"/>`;
const hstripes = (cols) => cols.map((c, i) => rect(0, i * 20 / cols.length, 30, 20 / cols.length + 0.05, c)).join('');

function unionJack(w = 30, h = 20) {
  return `<g><rect width="${w}" height="${h}" fill="#012169"/>
    <path d="M0 0L${w} ${h}M${w} 0L0 ${h}" stroke="#fff" stroke-width="${h * 0.2}"/>
    <path d="M0 0L${w} ${h}M${w} 0L0 ${h}" stroke="#C8102E" stroke-width="${h * 0.07}"/>
    <path d="M${w / 2} 0V${h}M0 ${h / 2}H${w}" stroke="#fff" stroke-width="${h * 0.33}"/>
    <path d="M${w / 2} 0V${h}M0 ${h / 2}H${w}" stroke="#C8102E" stroke-width="${h * 0.2}"/></g>`;
}

const FLAGS = {
  dk: () => rect(0, 0, 30, 20, '#C8102E') + rect(9, 0, 3, 20, '#fff') + rect(0, 8.5, 30, 3, '#fff'),
  ru: () => hstripes(['#fff', '#0039A6', '#D52B1E']),
  th: () => rect(0, 0, 30, 20, '#A51931') + rect(0, 3.33, 30, 13.34, '#F4F5F8') + rect(0, 6.67, 30, 6.66, '#2D2A4A'),
  br: () => rect(0, 0, 30, 20, '#009C3B') + `<path d="M3 10L15 2.2L27 10L15 17.8Z" fill="#FFDF00"/><circle cx="15" cy="10" r="4.6" fill="#002776"/><path d="M10.6 9.2Q15 7.6 19.4 10.6" stroke="#fff" stroke-width="0.8" fill="none"/>`,
  us: () => {
    let s = '';
    for (let i = 0; i < 13; i++) s += rect(0, i * 20 / 13, 30, 20 / 13 + 0.05, i % 2 ? '#fff' : '#B22234');
    s += rect(0, 0, 12, 10.77, '#3C3B6E');
    for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) s += `<circle cx="${1.1 + c * 1.95 + (r % 2) * 0.9}" cy="${1.2 + r * 2.1}" r="0.42" fill="#fff"/>`;
    return s;
  },
  eu: () => {
    let s = rect(0, 0, 30, 20, '#003399');
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; s += star(15 + Math.cos(a) * 6, 10 + Math.sin(a) * 6, 1.05, '#FFCC00'); }
    return s;
  },
  uk: () => unionJack(),
  cn: () => rect(0, 0, 30, 20, '#DE2910') + star(5, 5, 3, '#FFDE00') + star(10, 2, 1, '#FFDE00', 0.3) + star(12, 4, 1, '#FFDE00', 0.8) + star(12, 7, 1, '#FFDE00', 0) + star(10, 9, 1, '#FFDE00', 0.5),
  ch: () => rect(0, 0, 30, 20, '#DA291C') + rect(13.25, 4, 3.5, 12, '#fff') + rect(9, 8.25, 12, 3.5, '#fff'),
  sg: () => rect(0, 0, 30, 20, '#fff') + rect(0, 0, 30, 10, '#EF3340') + `<circle cx="6.2" cy="5" r="3.2" fill="#fff"/><circle cx="7.4" cy="5" r="3" fill="#EF3340"/>` +
    [[10, 2.6], [12, 4.1], [11.2, 6.4], [8.8, 6.4], [8, 4.1]].map(([x, y]) => star(x, y, 0.75, '#fff')).join(''),
  ae: () => hstripes(['#00732F', '#fff', '#000']) + rect(0, 0, 7.5, 20, '#FF0000'),
  sv: () => hstripes(['#0047AB', '#fff', '#0047AB']) + `<circle cx="15" cy="10" r="2.2" fill="none" stroke="#C9A227" stroke-width="0.7"/><path d="M13.6 10.9L15 8.4L16.4 10.9Z" fill="#2E8B57"/>`,
  ar: () => hstripes(['#74ACDF', '#fff', '#74ACDF']) + `<circle cx="15" cy="10" r="2" fill="#F6B40E"/>` +
    Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return `<path d="M${(15 + Math.cos(a) * 2.2).toFixed(2)} ${(10 + Math.sin(a) * 2.2).toFixed(2)}L${(15 + Math.cos(a) * 3.1).toFixed(2)} ${(10 + Math.sin(a) * 3.1).toFixed(2)}" stroke="#F6B40E" stroke-width="0.55"/>`; }).join(''),
  jp: () => rect(0, 0, 30, 20, '#fff') + `<circle cx="15" cy="10" r="6" fill="#BC002D"/>`,
  in: () => hstripes(['#FF9933', '#fff', '#138808']) + `<circle cx="15" cy="10" r="2.6" fill="none" stroke="#000080" stroke-width="0.55"/><circle cx="15" cy="10" r="0.5" fill="#000080"/>` +
    Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return `<path d="M15 10L${(15 + Math.cos(a) * 2.5).toFixed(2)} ${(10 + Math.sin(a) * 2.5).toFixed(2)}" stroke="#000080" stroke-width="0.22"/>`; }).join(''),
  au: () => rect(0, 0, 30, 20, '#00008B') + `<svg x="0" y="0" width="15" height="10" viewBox="0 0 30 20">${unionJack()}</svg>` + star(7.5, 15, 2.1, '#fff') +
    [[22.5, 16.5], [18.8, 9], [22.5, 4], [26, 8]].map(([x, y]) => star(x, y, 1.1, '#fff')).join('') + star(24, 11.5, 0.6, '#fff'),
  un: () => rect(0, 0, 30, 20, '#5B92E5') + `<circle cx="15" cy="10" r="5.2" fill="none" stroke="#fff" stroke-width="0.7"/><circle cx="15" cy="10" r="2.8" fill="none" stroke="#fff" stroke-width="0.6"/><path d="M15 4.8V15.2M9.8 10H20.2" stroke="#fff" stroke-width="0.5"/>`,
};

export function nationFlagSvg(colors) {
  const [c1, c2, c3] = colors || ['#e8b931', '#0e3b2e', '#ffffff'];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20">${hstripes([c1, c3 || '#fff', c2])}<text x="15" y="13.3" font-family="Georgia,serif" font-weight="900" font-size="9" text-anchor="middle" fill="rgba(0,0,0,0.55)">A</text></svg>`;
}

export function flagSvg(id) {
  const f = FLAGS[id]; if (!f) return '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20" preserveAspectRatio="none">${f()}</svg>`;
}
const urlCache = {};
export function flagUrl(id) {
  if (!urlCache[id]) urlCache[id] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(flagSvg(id));
  return urlCache[id];
}
const imgCache = {};
export function flagImg(id) {
  if (!imgCache[id]) { const im = new Image(); im.src = flagUrl(id); imgCache[id] = im; }
  return imgCache[id];
}
export function flagHtml(id, cls = 'gp-flag') { return `<img class="${cls}" src="${flagUrl(id)}" alt="" draggable="false"/>`; }
