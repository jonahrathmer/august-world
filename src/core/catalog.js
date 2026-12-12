// Building catalog. Every placeable/growable structure is defined here.
// fx keys: powerGen, powerUse, waterCap, radius, service ('safety'|'health'|'education'|'fire'|'fun'),
//          serviceStrength, landValue (radius bonus), pollution (radius), happiness, freedom, income (per month),
//          jobs, defense, tourism, rDemand, cDemand, iDemand
// terrain: 'land' | 'coast' | 'water'
// unique: only one allowed. unlockPop: population needed (cheat mode ignores).
// quip: optional one-liner "in August's own words" — shown by the HUD in tooltips, the inspector and his speech bubble.

export const CATEGORIES = [
  { id: 'roads', name: 'Roads', icon: '🛣️' },
  { id: 'zones', name: 'Zones', icon: '🏘️' },
  { id: 'power', name: 'Power', icon: '⚡' },
  { id: 'water', name: 'Water', icon: '💧' },
  { id: 'services', name: 'Services', icon: '🏥' },
  { id: 'fun', name: 'Leisure', icon: '🌴' },
  { id: 'economy', name: 'Economy', icon: '💰' },
  { id: 'landmarks', name: 'Landmarks', icon: '🗽' },
  { id: 'military', name: 'Defense', icon: '🛡️' },
  { id: 'culture', name: 'Districts & Culture', icon: '🏮' },
];

// Modules may add toolbar categories (call at import time, before the HUD is built)
export function registerCategory(c) { if (!CATEGORIES.find(x => x.id === c.id)) CATEGORIES.push(c); }

const B = [];
const def = (o) => { B.push({ size: [1, 1], terrain: 'land', upkeep: 0, unlockPop: 0, fx: {}, ...o }); };

// ---- Zone buildings (grown automatically, not in toolbar) ----
def({ id: 'res', name: 'Homes', cat: null, grown: true, zone: 1, model: 'res' });
def({ id: 'com', name: 'Business', cat: null, grown: true, zone: 2, model: 'com' });
def({ id: 'ind', name: 'Industry', cat: null, grown: true, zone: 3, model: 'ind' });

// ---- Power ----
def({ id: 'solar', name: "Sun Farm", cat: 'power', icon: '☀️', size: [2, 2], cost: 1500, upkeep: 40, model: 'solar', fx: { powerGen: 60, landValue: -2, radius: 3 }, desc: "The sun pays no taxes, files no forms and shows up every single day. August's favourite employee. 60 MW.", quip: "Finally, an energy source that doesn't send invoices." });
def({ id: 'wind', name: "Wind Turbine", cat: 'power', icon: '🌬️', size: [1, 1], cost: 700, upkeep: 15, model: 'wind', fx: { powerGen: 25 }, desc: "Free wind, spinning freely. In Denmark one of these needs a 400-page permit and a public hearing. Here: a handshake. 25 MW.", quip: "The only thing in my country allowed to go round in circles." });
def({ id: 'gas', name: "Gas Plant (Russian Tech)", cat: 'power', icon: '🏭', size: [3, 3], cost: 4500, upkeep: 120, model: 'gas', fx: { powerGen: 400, pollution: 30, radius: 9, jobs: 40 }, desc: "Russian technology, Danish paperwork, tropical address. Cheap & dirty: 400 MW and a smell officially named 'the aroma of energy independence'.", quip: "Babushka would approve. The Danish half of me filled out the emissions form anyway." });
def({ id: 'thorium', name: "Thorium Reactor", cat: 'power', icon: '☢️', size: [4, 4], cost: 22000, upkeep: 400, unlockPop: 4000, model: 'nuclear', fx: { powerGen: 2500, jobs: 120 }, desc: "Molten-salt reactor August sketched on a napkin during a Bangkok layover. 2,500 MW. Zero meltdowns. Zero environmental impact hearings.", quip: "Danish nuclear policy: 'no'. August nuclear policy: 'obviously'." });

// ---- Water ----
def({ id: 'watertower', name: "Water Tower", cat: 'water', icon: '🚰', size: [1, 1], cost: 500, upkeep: 10, model: 'watertower', fx: { waterCap: 1500, radius: 11 }, desc: "Tax-free H₂O for ~1,500 citizens within 11 tiles. No bottle deposit. No deposit of any kind, actually.", quip: "Water: the original free-market beverage." });
def({ id: 'desal', name: "Desalination Plant", cat: 'water', icon: '🌊', size: [3, 3], terrain: 'coast', cost: 6000, upkeep: 150, unlockPop: 800, model: 'desal', fx: { waterCap: 25000, radius: 40, jobs: 30 }, desc: "Turns the ocean into drinking water for 25,000 citizens. The ocean was not consulted. The ocean has no lobby.", quip: "The salt goes back to the sea — like taxes should go back to the people." });

// ---- Services ----
def({ id: 'security', name: "Private Security (Not the State)", cat: 'services', icon: '🛡️', size: [2, 2], cost: 1200, upkeep: 60, model: 'security', fx: { service: 'safety', radius: 14, jobs: 20 }, desc: "Voluntary, market-based protection. Officers are polite, well paid and contractually forbidden from saying 'papers, please'. Reduces crime.", quip: "They protect you and never fine you for parking. Revolutionary." });
def({ id: 'firestation', name: "Fire Station", cat: 'services', icon: '🚒', size: [2, 2], cost: 1200, upkeep: 60, model: 'fire', fx: { service: 'fire', radius: 14, jobs: 20 }, desc: "Puts out fires within 14 tiles — immediately, without forms. In Denmark you'd need a permit to be on fire.", quip: "We fight fire as hard as we fight VAT." });
def({ id: 'clinic', name: "Clinic (No Waiting List)", cat: 'services', icon: '🩺', size: [2, 2], cost: 1500, upkeep: 70, model: 'clinic', fx: { service: 'health', radius: 13, jobs: 25 }, desc: "Local healthcare. Average waiting time: 4 minutes. Danish visitors have been seen weeping with joy in the lobby.", quip: "The doctor will see you now. Not in 14 weeks. Now." });
def({ id: 'hospital', name: "Hospital of Excellence", cat: 'services', icon: '🏥', size: [3, 3], cost: 7000, upkeep: 250, unlockPop: 2000, model: 'hospital', fx: { service: 'health', radius: 28, jobs: 150, landValue: 4 }, desc: "World-class medical tourism hub. No waiting lists, no referral letters, no queue number 347. The hospital food is pad thai.", quip: "Danes fly in for knee surgery and somehow never fly back." });
def({ id: 'school', name: "Free School of August Studies", cat: 'services', icon: '🏫', size: [2, 2], cost: 1800, upkeep: 80, model: 'school', fx: { service: 'education', radius: 15, jobs: 30 }, desc: "Curriculum: reading, writing, compound interest, geopolitics and Advanced August (an elective with 100% enrolment). Educated citizens build taller cities.", quip: "Lesson one: if someone takes 40% of your homework, that's not 'sharing'." });
def({ id: 'university', name: "Free University of August", cat: 'services', icon: '🎓', size: [4, 4], cost: 12000, upkeep: 300, unlockPop: 3000, model: 'university', fx: { service: 'education', radius: 35, jobs: 200, landValue: 6, freedom: 2 }, desc: "Austrian economics, Bitcoin, Muay Thai and Comparative Visa Studies. Tuition payable in ₳ or vibes. Attracts geniuses from high-tax countries.", quip: "Every graduate gets a diploma and a framed portrait. Guess of whom." });

// ---- Leisure ----
def({ id: 'park', name: "Palm Park", cat: 'fun', icon: '🌴', size: [1, 1], cost: 150, upkeep: 5, model: 'park', fx: { service: 'fun', radius: 5, landValue: 8 }, desc: "Palm trees & hammocks. Hammock time is a constitutional right (Article 1, the only article). Boosts land value.", quip: "Peak productivity. I've studied it personally. For hours." });
def({ id: 'plaza', name: "Freedom Plaza", cat: 'fun', icon: '⛲', size: [2, 2], cost: 900, upkeep: 20, model: 'plaza', fx: { service: 'fun', radius: 9, landValue: 14, happiness: 1 }, desc: "Fountain plaza for public gatherings, protests against nothing in particular, and spontaneous applause whenever August walks by.", quip: "Water feature. Freedom feature. Selfie feature." });
def({ id: 'beachclub', name: "Beach Club", cat: 'fun', icon: '🏖️', size: [2, 2], terrain: 'coast', cost: 2500, upkeep: 30, model: 'beachclub', fx: { service: 'fun', radius: 10, landValue: 16, income: 300, tourism: 20, jobs: 15 }, desc: "Sunset DJ sets and coconuts. Cover charge: ₳0. Dress code: striped shirt (strongly encouraged, not enforced… mostly). Tourists love it.", quip: "Business meeting. On a sunbed. Officially." });
def({ id: 'cafe', name: "Nomad Coffee Co.", cat: 'fun', icon: '☕', size: [1, 1], cost: 600, upkeep: 0, model: 'cafe', fx: { service: 'fun', radius: 4, landValue: 6, income: 60, rDemand: 2, jobs: 5 }, desc: "Flat whites, fast wifi, and 47 people building startups about other startups. Digital nomads move in nearby.", quip: "Wifi password: lowtaxes123. Please don't tell Denmark." });
def({ id: 'stadium', name: "Muay Thai Stadium", cat: 'fun', icon: '🥊', size: [4, 4], cost: 15000, upkeep: 200, unlockPop: 1500, model: 'stadium', fx: { service: 'fun', radius: 30, happiness: 4, income: 1400, tourism: 60, jobs: 80 }, desc: "Friday night fights. August sits ringside and only flinches a little. The whole nation goes wild.", quip: "I could get in the ring. I choose not to. For the people." });
def({ id: 'marina', name: "Yacht Marina", cat: 'fun', icon: '🛥️', size: [3, 3], terrain: 'coast', cost: 9000, upkeep: 100, unlockPop: 1200, model: 'marina', fx: { landValue: 25, radius: 12, income: 900, tourism: 40, jobs: 40 }, desc: "Billionaires park their yachts here — and, more importantly, their capital. Harbour fee: a firm handshake.", quip: "Every yacht that docks here is a yacht that didn't dock in a tax haven. Wait. We ARE the tax haven." });
def({ id: 'casino', name: "Grand Casino", cat: 'fun', icon: '🎰', size: [3, 3], cost: 18000, upkeep: 150, unlockPop: 2500, model: 'casino', fx: { income: 2500, tourism: 70, happiness: 1, jobs: 120, service: 'fun', radius: 12 }, desc: "The house always wins. And the house is August. Profits are officially classified as 'luck'.", quip: "I never gamble. I own the table." });

// ---- Economy ----
def({ id: 'coworking', name: "Digital Nomad Hive", cat: 'economy', icon: '💻', size: [2, 2], cost: 2200, upkeep: 30, unlockPop: 150, model: 'coworking', fx: { jobs: 60, rDemand: 6, cDemand: 4, income: 200 }, desc: "Laptop warriors from 80 countries, every one of them on the run from a tax office. Boosts residential demand.", quip: "Every desk: sea view, fast wifi, and a motivational poster of me." });
def({ id: 'btcmine', name: "Bitcoin Mine", cat: 'economy', icon: '₿', size: [3, 3], cost: 8000, upkeep: 100, unlockPop: 500, model: 'btcmine', fx: { powerUse: 150, income: 2200, jobs: 10, freedom: 1 }, desc: "Turns electricity into hard money no central bank can touch. Needs 150 MW. Loud, hot, beautiful.", quip: "It's not gambling if you call it 'monetary sovereignty'." });
def({ id: 'seaport', name: "Free Trade Port", cat: 'economy', icon: '⚓', size: [4, 4], terrain: 'coast', cost: 12000, upkeep: 200, unlockPop: 1000, model: 'seaport', fx: { iDemand: 25, cDemand: 10, income: 1500, jobs: 150, pollution: 10, radius: 6 }, desc: "Zero tariffs. Container ships from everywhere. Customs officer: a parrot named Kurt who only ever says 'Welcome!'.", quip: "Kurt has processed 40,000 ships and zero forms. Employee of the year." });
def({ id: 'exchange', name: "August Stock Exchange", cat: 'economy', icon: '📈', size: [2, 2], cost: 20000, upkeep: 200, unlockPop: 5000, model: 'exchange', unique: true, fx: { cDemand: 30, income: 4000, jobs: 300, landValue: 20, radius: 10 }, desc: "Where capital flows freely. One ticker in particular keeps going up: $AUG.", quip: "Insider trading? I AM the insider." });
def({ id: 'airport', name: "Visa-Free International Airport", cat: 'economy', icon: '✈️', size: [6, 4], cost: 30000, upkeep: 500, unlockPop: 3000, model: 'airport', fx: { tourism: 150, rDemand: 25, cDemand: 15, income: 3000, jobs: 400, pollution: 12, radius: 8 }, desc: "Visa-free arrivals for everyone. Except tax collectors — they get a 90-page entry form. In Danish. Handwritten.", quip: "Arrivals: everyone. Departures: suspiciously few." });
def({ id: 'spaceport', name: "August Space Program", cat: 'economy', icon: '🚀', size: [5, 5], cost: 150000, upkeep: 2000, unlockPop: 15000, model: 'spaceport', unique: true, fx: { tourism: 300, income: 12000, jobs: 900, freedom: 5, happiness: 5 }, desc: "Mars has no taxes, no visas and no Danish weather. Mission: get there before the bureaucrats do.", quip: "One small step for August, one giant leap away from the tax office." });

// ---- Landmarks ----
def({ id: 'residence', name: "August Residence", cat: 'landmarks', icon: '🏛️', size: [2, 2], cost: 0, upkeep: 0, model: 'residence', unique: true, capital: true, fx: { landValue: 20, radius: 8, happiness: 2, powerGen: 30, waterCap: 400 }, desc: "Seat of government, home of August, and the only building whose sign just says who lives there. Where it all began.", quip: "Yes, the sign is real. Yes, I'm exactly that kind of guy." });
def({ id: 'statue', name: "Statue of August", cat: 'landmarks', icon: '🗿', size: [2, 2], cost: 5000, upkeep: 20, unlockPop: 250, unique: true, model: 'statue', fx: { landValue: 25, radius: 12, happiness: 3, tourism: 40, income: 400 }, desc: "Arms crossed. Unimpressed by governments. 30 metres of pure gold (tax-deductible, if taxes existed).", quip: "Too big? The people demanded it. All of them. Loudly. I checked." });
def({ id: 'centralbank', name: "Bitcoin Central Bank", cat: 'landmarks', icon: '🏦', size: [3, 3], cost: 15000, upkeep: 50, unlockPop: 1200, unique: true, model: 'centralbank', fx: { income: 2500, freedom: 4, landValue: 20, radius: 10, cDemand: 10 }, desc: "The only central bank that cannot print money. Its entire monetary policy committee is a sticky note that says 'NO'.", quip: "Our inflation target is zero and our sense of humour about it is also zero." });
def({ id: 'freedomtower', name: "Freedom Tower", cat: 'landmarks', icon: '🗼', size: [3, 3], cost: 40000, upkeep: 200, unlockPop: 2500, unique: true, model: 'freedomtower', fx: { landValue: 40, radius: 18, happiness: 5, tourism: 120, income: 3000, cDemand: 20 }, desc: "The tallest building in Asia. Visible from Bangkok. The penthouse is reserved for August's striped-shirt collection.", quip: "I needed somewhere to keep the shirts. Things escalated." });
def({ id: 'palace', name: "Golden Palace", cat: 'landmarks', icon: '👑', size: [5, 5], cost: 80000, upkeep: 500, unlockPop: 7000, unique: true, model: 'palace', fx: { landValue: 50, radius: 22, happiness: 6, tourism: 200, income: 5000, freedom: 3 }, desc: "A modest home for a modest leader. 400 rooms, 1 hammock, 0 tax forms. Angelina chose the curtains (and everything else).", quip: "Modest. Very modest. The most modest palace ever built, people say." });

// ---- Defense ----
def({ id: 'battery', name: "Coastal Battery", cat: 'military', icon: '💥', size: [2, 2], terrain: 'coast', cost: 3000, upkeep: 80, model: 'battery', fx: { defense: 15, jobs: 10 }, desc: "Keeps uninvited navies — and Danish tax auditors in rowing boats — at a polite distance.", quip: "A warning shot. Politely. We're Scandinavian about it." });
def({ id: 'barracks', name: "Freedom Militia Base", cat: 'military', icon: '🪖', size: [3, 3], cost: 6000, upkeep: 150, unlockPop: 400, model: 'barracks', fx: { defense: 30, jobs: 80, freedom: 1 }, desc: "A well-regulated militia of citizens who own their own boots. Strictly defensive — the only thing they ever attack is paperwork.", quip: "Our soldiers are volunteers. So is everyone. That's the whole point." });
def({ id: 'navalbase', name: "Naval Base", cat: 'military', icon: '⚓', size: [4, 4], terrain: 'coast', cost: 18000, upkeep: 400, unlockPop: 2000, model: 'navalbase', fx: { defense: 70, jobs: 200 }, desc: "Destroyers guarding your territorial waters. Flagship: 'The Unbothered'. Second ship: 'Also Unbothered'.", quip: "I spent 300 hours in Age of Empires for this moment." });
def({ id: 'airbase', name: "Air Force Base", cat: 'military', icon: '🛩️', size: [5, 4], cost: 30000, upkeep: 600, unlockPop: 4000, model: 'airbase', fx: { defense: 120, jobs: 300, pollution: 8, radius: 6 }, desc: "Fighter jets — the ultimate diplomatic argument. Pilots trained exclusively on Age of Empires build orders.", quip: "Diplomacy is just geopolitics with the safety off." });
def({ id: 'irondome', name: "Iron August Defense", cat: 'military', icon: '🛰️', size: [2, 2], cost: 25000, upkeep: 300, unlockPop: 3000, model: 'irondome', fx: { defense: 150 }, desc: "Intercepts 99% of incoming missiles, 100% of tax letters and every single Danish municipal reminder.", quip: "Digital Post from Denmark: blocked. Finally." });

export const BUILDINGS = Object.fromEntries(B.map(b => [b.id, b]));
export const BUILDING_LIST = B;

// zone growth stats per level (index 1..3)
export const ZONE_STATS = {
  res: { cap: [0, 10, 45, 160], powerUse: [0, 1, 3, 9] },
  com: { cap: [0, 8, 35, 140], powerUse: [0, 1, 4, 10] },
  ind: { cap: [0, 14, 45, 110], powerUse: [0, 3, 8, 14] },
};
export const ZONE_TYPE_BY_ZONE = [null, 'res', 'com', 'ind'];

export const ROAD_COST = 10;
export const BRIDGE_COST = 60;
export const ZONE_COST = 5;
export const BULLDOZE_COST = 5;
export const FOREST_CLEAR_COST = 3;

// Modules may add buildings at import time (top level of the module file), BEFORE the game boots:
//   registerBuilding({ id, name, cat, icon, size, cost, upkeep, unlockPop, model, fx, desc, terrain, unique })
// and register the model via MODELS[model] = fn (render/models.js) and/or EXTRAS[model] (render/cityMesh.js).
export function registerBuilding(def) {
  const d = { size: [1, 1], terrain: 'land', upkeep: 0, unlockPop: 0, fx: {}, ...def };
  if (BUILDINGS[d.id]) Object.assign(BUILDINGS[d.id], d);
  else { BUILDING_LIST.push(d); BUILDINGS[d.id] = d; }
  return d;
}
