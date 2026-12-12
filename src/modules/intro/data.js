// Static content for the intro: locations, flag presets, name & motto suggestions, cinematic script.

export const DEFAULT_NAME = 'Free Republic of August';
export const DEFAULT_MOTTO = 'Libertas. Low Taxes. Good Vibes.';

// colours follow the HUD convention: [top, bottom, middle] (hud draws c1 / c3 / c2 horizontally)
export const FLAGS = [
  { id: 'gold', label: "Founder's Gold", colors: ['#e8b931', '#0e3b2e', '#ffffff'] },
  { id: 'dk', label: 'Dannebrog Tribute', colors: ['#c8102e', '#c8102e', '#ffffff'] },
  { id: 'ru', label: 'Tricolour Tribute', colors: ['#ffffff', '#d52b1e', '#0039a6'] },
  { id: 'siam', label: 'Siam Sunset', colors: ['#a51931', '#2d2a4a', '#f4f5f8'] },
  { id: 'samba', label: 'Samba Green', colors: ['#009c3b', '#002776', '#ffdf00'] },
];

export const NAME_SUGGESTIONS = ['Free Republic of August', 'Augustia', 'The Kingdom of August', 'Republic of Augustland', 'Sovereign State of August'];
export const MOTTO_SUGGESTIONS = [
  'Libertas. Low Taxes. Good Vibes.',
  'No Forms. Only Freedom.',
  'In August We Trust.',
  'Taxation Is Theft (Mostly).',
  'Sun, Sovereignty & Snacks.',
];

export const LOCATIONS = [
  { id: 'thailand', name: 'Gulf of Thailand', short: 'Thailand', icon: '🛕', lat: 10.2, lon: 101.6, climate: 'tropical',
    pitch: 'Pad thai, 32°C and zero snow shovelling. The bureaucrats here are on island time — permanently.' },
  { id: 'brazil', name: 'Florianópolis Coast', short: 'Brazil', icon: '🦜', lat: -27.7, lon: -47.6, climate: 'rainforest',
    pitch: 'Caipirinhas, samba and beaches that make Copenhagen weep. Pack sunscreen, not tax forms.' },
  { id: 'greece', name: 'Aegean Sea', short: 'Mediterranean', icon: '🏛️', lat: 36.6, lon: 25.2, climate: 'mediterranean',
    pitch: 'They invented democracy here. You are simply going to fix it. Olive oil included.' },
  { id: 'caribbean', name: 'The Caribbean', short: 'Caribbean', icon: '🏝️', lat: 15.8, lon: -73.5, climate: 'tropical',
    pitch: 'Where "offshore" was always a lifestyle. Rum-based economy, hurricane-based excitement.' },
  { id: 'polynesia', name: 'South Pacific', short: 'Polynesia', icon: '🌺', lat: -16.8, lon: -150.5, climate: 'tropical',
    pitch: "So remote that Brussels can't find you. Nearest tax office: roughly 4,000 km of open ocean." },
  { id: 'baltic', name: 'The Baltic Sea', short: 'Baltic', icon: '⚓', lat: 55.4, lon: 17.2, climate: 'mediterranean',
    pitch: 'Halfway between Copenhagen and Moscow — just like August. Neutral, cosy and herring-powered.' },
];
export const locById = (id) => LOCATIONS.find((l) => l.id === id) || LOCATIONS[0];

// Opening cinematic. Each beat: optional globe move, then typed lines.
export const SCRIPT = [
  { look: [56, 10], pin: 0xff5a4a, label: ['Denmark', '57% top tax rate'], lines: ['Denmark taxed him.'] },
  { look: [50.8, 4.4], pin: 0xff5a4a, label: ['Brussels', '14,000 pages of regulation'], lines: ['Bureaucracy delayed him.'] },
  { look: [55.7, 37.6], pin: 0xff5a4a, label: ['Moscow', 'Form 27-B, stamped thrice'], lines: ['Visas exhausted him.'] },
  { look: [13.7, 100.5], pin: 0xffd76a, label: ['Bangkok', 'almost perfect'], clear: true, lines: ['He searched the world for the perfect country.'] },
  { look: [-23, -46.6], pin: 0xffd76a, label: ['São Paulo', 'so close'], lines: ['Thailand. Brazil. Close — but never quite free.'] },
  { look: [20, 40], pin: null, zoomOut: true, clear: true, lines: ['So August did what any reasonable man would do.'] },
  { big: true, clear: true, lines: ['He started his own country.'] },
];

export const BIO = [
  '<b>Half Danish, half Russian</b> — fully sovereign.',
  '<b>Head of State,</b> Head of Government, Head of Vibes.',
  '<b>First Lady:</b> Angelina — Minister of Actually Running Things.',
  '<b>Favourite government form:</b> none. He hates forms.',
];
