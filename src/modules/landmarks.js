// Module: landmarks — makes August's landmarks breathtaking and personal.
//  * new landmark buildings (registered at import time, before boot): Little Copenhagen (Nyhavn),
//    St. Angelina's Cathedral, August's Beach Villa, Carnaval Sambódromo, Wat Freedom
//  * EXTRAS (textured / metallic / animated parts) for statue, residence, freedom tower, central bank,
//    palace, exchange, casino, spaceport, stadium, btc mine, iron dome + the new buildings
//  * a little celebration + flavour text when a landmark is completed
// Files: landmarks/kit.js (shared materials & textures), build.js (geometry helpers),
//        models.js (vertex-coloured base geometry), extras.js (per-building extras)
import { registerBuilding, BUILDINGS } from '../core/catalog.js';
import './landmarks/models.js';
import './landmarks/extras.js';
import { kit } from './landmarks/kit.js';

// ----------------------------------------------------------------------------- new buildings
registerBuilding({
  id: 'nyhavn', name: 'Little Copenhagen (Nyhavn)', cat: 'landmarks', icon: '⛵', size: [4, 2], terrain: 'coast',
  cost: 7500, upkeep: 60, unlockPop: 300, unique: true, model: 'nyhavn',
  fx: { landValue: 22, radius: 11, happiness: 3, tourism: 45, income: 900, jobs: 40 },
  desc: 'Candy-coloured canal houses, wooden boats and outdoor cafés where August grew up. Hygge level: maximum. Danish income tax: not included.',
});
registerBuilding({
  id: 'cathedral', name: "St. Angelina's Cathedral", cat: 'landmarks', icon: '⛪', size: [3, 3],
  cost: 12000, upkeep: 80, unlockPop: 800, unique: true, model: 'cathedral',
  fx: { landValue: 24, radius: 14, happiness: 4, tourism: 55, income: 600, jobs: 20 },
  desc: 'Striped onion domes for Angelina and the Russian half of the family. Built on time and on budget — a first for the region.',
});
registerBuilding({
  id: 'beach_villa', name: "August's Beach Villa", cat: 'landmarks', icon: '🏝️', size: [3, 3], terrain: 'coast',
  cost: 9000, upkeep: 40, unlockPop: 600, unique: true, model: 'beach_villa',
  fx: { landValue: 30, radius: 9, happiness: 3, freedom: 1, tourism: 15, rDemand: 6, income: 250 },
  desc: 'Infinity pool, palms, a hammock with your name on it — and a pastel nursery wing, ready for the next generation of Augusts. Property tax: 0%.',
});
registerBuilding({
  id: 'carnival', name: 'Carnaval Sambódromo', cat: 'fun', icon: '🎭', size: [4, 2],
  cost: 14000, upkeep: 150, unlockPop: 2000, unique: true, model: 'carnival',
  fx: { service: 'fun', radius: 22, happiness: 5, tourism: 95, income: 1700, jobs: 70 },
  desc: 'Rio called. Feathers, drums and floats every night. The only parade where the government is not invited.',
});
registerBuilding({
  id: 'temple', name: 'Wat Freedom', cat: 'landmarks', icon: '🛕', size: [3, 3],
  cost: 10000, upkeep: 50, unlockPop: 1000, unique: true, model: 'temple',
  fx: { landValue: 22, radius: 14, happiness: 4, tourism: 65, income: 650, freedom: 1 },
  desc: 'Tiered red-and-gold roofs and a golden chedi, inspired by Bangkok. Inner peace, outer low taxes.',
});

// ----------------------------------------------------------------------------- flavour
const LORE = {
  statue: { msg: 'The Statue of August is unveiled! Arms crossed, glasses on, unimpressed by governments forever.', line: 'Gold-plated. Tax-free. Visible from the Ministry of Paperwork (which no longer exists).' },
  residence: { line: 'The original. The sign is real. The coffee is strong.' },
  nyhavn: { msg: 'Little Copenhagen opens! Hygge levels are off the charts — and nobody is paying 52% income tax.', line: 'Smørrebrød, canal boats and zero bureaucracy. Better than the original.' },
  cathedral: { msg: "St. Angelina's Cathedral is consecrated! Angelina approves (she says the domes need more gold).", line: 'Seven colourful domes. One for every time Moscow asked you to fill out a form.' },
  beach_villa: { msg: "August's Beach Villa is ready. The hammock is tested, the pool is warm, the nursery is waiting.", line: 'Future residents: tiny Augusts and Angelinas. Expected bedtime: never.' },
  carnival: { msg: 'The Sambódromo roars to life! Brazil sends its regards — and its best drummers.', line: 'Samba schools compete nightly. Judges are bribed only with caipirinhas.' },
  temple: { msg: 'Wat Freedom glitters in the sun. Bangkok sends a congratulatory tuk-tuk.', line: 'Remove your shoes, keep your freedoms.' },
  freedomtower: { msg: 'The Freedom Tower is complete! Its searchlights are visible from Bangkok. Brussels has filed a complaint.', line: 'Searchlights sweep the night sky looking for tax collectors.' },
  centralbank: { msg: 'The Bitcoin Central Bank opens. Monetary policy: none. Inflation target: zero. Printer: not found.', line: 'The giant ₿ spins at exactly one revolution per block. Probably.' },
  palace: { msg: 'The Golden Palace is complete. Modest, tasteful, roughly 40 tonnes of gold leaf.', line: 'Flags fly in the national colours on every tower.' },
  exchange: { line: 'Ticker: AUG ▲420% · TAX ▼99% · RED TAPE ▼87%' },
  casino: { line: 'The house always wins. The house is you.' },
};
const CELEBRATE = new Set(Object.keys(LORE).filter(k => LORE[k].msg));

function ensureState(game) {
  const s = game.state;
  if (!s) return null;
  if (!s.mods) s.mods = {};
  const m = s.mods.landmarks || (s.mods.landmarks = {});
  if (!m.celebrated || typeof m.celebrated !== 'object') m.celebrated = {};
  return m;
}

export function install(game) {
  // warm up the shared kit (materials/textures) once the renderer exists
  try { kit(game); } catch (e) { console.error('landmarks kit failed', e); }

  const onStart = () => {
    const m = ensureState(game);
    if (!m) return;
    // landmarks already standing in a loaded game count as celebrated
    for (const b of Object.values(game.state.buildings || {})) if (CELEBRATE.has(b.type)) m.celebrated[b.type] = true;
  };
  game.on('gameStarted', onStart);
  game.on('stateLoaded', onStart);

  game.on('placed', ({ building }) => {
    if (!building || !CELEBRATE.has(building.type)) return;
    const m = ensureState(game); if (!m || m.celebrated[building.type]) return;
    m.celebrated[building.type] = true;
    const def = BUILDINGS[building.type];
    const cx = building.x + building.w / 2, cy = building.y + building.h / 2;
    setTimeout(() => {
      try {
        game.notify(LORE[building.type].msg, 'good', { icon: def.icon, duration: 7000 });
        game.emit('sfx', 'fanfare');
        game.emit('fx', { type: 'fireworks', x: cx, y: cy });
        game.emit('fx', { type: 'confetti', x: building.x, y: building.y, w: building.w, h: building.h });
      } catch (e) { console.error(e); }
    }, 600);
  });

  // inspector flavour line
  const addPanel = () => {
    if (!game.ui?.addPanelSection) return;
    game.ui.addPanelSection((b) => {
      if (!b) return null;
      const l = LORE[b.type];
      if (!l || !l.line) return null;
      return `<div class="hint" style="margin:6px 0 8px;font-style:italic;opacity:.9">${l.line}</div>`;
    });
  };
  addPanel();

  return { kit: () => kit(game), lore: LORE };
}
