// Tutorial goal chain ("President's agenda"). Pure data + small predicates; the engine lives in ../tutorial.js.
// Each goal:
//   id, icon, title, text (August's voice), chapter
//   target + progress(ctx) -> number   (+ unit)       OR   steps: [{label, done(ctx)}]
//   reward: { money, perk?: {id, icon, name, desc, mod?, days?, income?} }, big?: bool (fanfare)
//   show(ctx)       -> "Show me": select tool + fly camera
//   activate(ctx)   -> optional, called once when the goal becomes the active one (store baselines in ctx.flags)
//   skip(ctx)       -> optional, true = goal not applicable (auto-skipped, no reward)
//   tip(ctx)        -> optional dynamic advice line
//   cheer           -> line shown when completed
//   cinematic       -> building type to fly the camera to on completion
import { BUILDINGS } from '../../core/catalog.js';

export const CHAPTERS = [
  { id: 'found', name: 'Founding Goals' },
  { id: 'nation', name: 'Nation Building' },
  { id: 'endless', name: 'Endless Ambition' },
];

const popGoal = (id, n, icon, title, text, reward, extra = {}) => ({
  id, icon, title, text, target: n, unit: 'citizens', progress: (c) => c.pop(), reward,
  show: (c) => c.showCity(), tip: (c) => c.growthTip(), ...extra,
});

const buildGoal = (id, types, icon, title, text, reward, extra = {}) => ({
  id, icon, title, text, target: extra.target || 1, unit: extra.unit || 'built',
  progress: (c) => types.reduce((a, t) => a + c.count(t), 0),
  show: (c) => c.showBuild(types.find(t => c.unlocked(t)) || types[0]),
  reward, ...extra,
});

export const CHAIN = [
  // ---------------------------------------------------------------- Founding Goals
  {
    id: 'zone_r', chapter: 'found', icon: '🏠', title: 'Paint the first neighbourhood',
    text: 'A country without citizens is just a very expensive campsite. Pick 🏠 Residential and drag over 20 tiles right next to the road.',
    target: 20, unit: 'tiles', progress: (c) => c.zoneTiles(1),
    show: (c) => c.showZone(1),
    reward: { money: 1000 },
    cheer: 'Urban planning without a single permit office. Denmark could never.',
  },
  popGoal('pop20', 20, '👥', 'Welcome the first citizens',
    'Hit ⏩ and watch them move in. The first homes run on the August Residence’s own 30 MW generator — a benevolent landlord with a diesel hobby.',
    { money: 1000 }, { chapter: 'found', cheer: 'Twenty brave souls. Zero of them filled out a form.' }),
  {
    id: 'power', chapter: 'found', icon: '⚡', title: 'Keep the lights on',
    text: 'The Residence’s generator won’t power a nation. Build a ☀️ Solar Farm (or a few 🌬️ Wind Turbines) — 60 MW of fresh, unsubsidised power.',
    target: 60, unit: 'MW', progress: (c) => c.newPower(),
    show: (c) => c.showBuild('solar'),
    reward: { money: 1500 },
    cheer: 'Energy independence achieved. Brussels is drafting a strongly worded letter.',
  },
  buildGoal('water', ['watertower', 'desal'], '🚰', 'Clean water, zero bureaucracy',
    'Citizens can’t drink freedom. Yet. Place a 🚰 Water Tower near the homes — it serves ~1,500 people within 11 tiles, and homes need water to grow taller.',
    { money: 1000 }, { chapter: 'found', cheer: 'Fresh water. No 40-page environmental impact study required.' }),
  {
    id: 'jobs', chapter: 'found', icon: '💼', title: 'Jobs, not handouts',
    text: 'Idle hands start reading Marx. Zone 🏬 shops near the homes and 🏭 industry a bit further away — factories don’t smell like hygge.',
    steps: [
      { label: 'Zone 8 Commercial tiles (blue)', done: (c) => c.zoneTiles(2) >= 8, count: (c) => Math.min(8, c.zoneTiles(2)), of: 8 },
      { label: 'Zone 8 Industrial tiles (yellow)', done: (c) => c.zoneTiles(3) >= 8, count: (c) => Math.min(8, c.zoneTiles(3)), of: 8 },
    ],
    show: (c) => c.showZone(c.zoneTiles(2) >= 8 ? 3 : 2),
    reward: { money: 1500 },
    cheer: 'An economy! With actual private-sector jobs! Moscow is taking notes.',
  },
  popGoal('pop100', 100, '🏘️', 'A village of 100',
    'Grow to 100 citizens. Watch the R/C/I demand bars in the top bar — they tell you exactly what people want more of.',
    { money: 2000, perk: { id: 'word_of_mouth', icon: '📣', name: 'Word of Mouth', desc: '+10 residential demand for a year', mod: { rDemand: 10 }, days: 360 } },
    { chapter: 'found', big: true, cheer: 'Word is spreading in expat Facebook groups from Bali to Lisbon.' }),
  {
    id: 'leisure', chapter: 'found', icon: '🌴', title: 'Hygge meets sanuk',
    text: 'Copenhagen has hygge, Bangkok has sanuk. We’ll have both — and no VAT on flat whites. Build a 🌴 Palm Park and a ☕ Nomad Coffee Co.',
    steps: [
      { label: 'Build a Palm Park', done: (c) => c.count('park') >= 1 },
      { label: 'Build a Nomad Coffee Co.', done: (c) => c.count('cafe') >= 1 },
    ],
    show: (c) => c.showBuild(c.count('park') ? 'cafe' : 'park', { nearHomes: true }),
    reward: { money: 1000, perk: { id: 'hygge', icon: '😌', name: 'Hygge & Sanuk', desc: '+2 happiness, forever', mod: { happiness: 2 } } },
    cheer: 'Hammocks, palm trees and oat-milk flat whites. Peak civilisation.',
  },
  {
    id: 'budget', chapter: 'found', icon: '📊', title: 'Set your own tax rates',
    text: 'Denmark takes 55% and calls it cosy. Here YOU decide. Open the Treasury (click ₳ in the top bar) and move a slider: lower taxes boost the 🗽 Freedom Index, higher ones pay the bills.',
    steps: [
      { label: 'Open the Treasury', done: (c) => !!c.flags.budgetOpened },
      { label: 'Change a tax rate', done: (c) => c.taxChanged() },
    ],
    activate: (c) => { c.flags.taxBase = { ...c.s.taxes }; },
    show: (c) => c.showBudget(),
    reward: { money: 1000, perk: { id: 'laffer', icon: '📈', name: 'Laffer Curve Believer', desc: '+3 Freedom Index, forever', mod: { freedom: 3 } } },
    cheer: 'Somewhere in Copenhagen, a tax official just felt a cold shiver.',
  },
  popGoal('pop250', 250, '🏙️', 'A real town: 250 citizens',
    'At 250 citizens the sculptors are ready for something big. Something golden. Something… with its arms crossed.',
    { money: 2500 }, { chapter: 'found', cheer: 'The sculptors have arrived. They brought a LOT of gold.' }),
  buildGoal('statue', ['statue'], '🗿', 'Statue of August',
    '30 metres of solid gold. Arms crossed. Visibly unimpressed by governments. Build the 🗿 Statue of August (Landmarks) where the whole nation can admire it.',
    { money: 3000, perk: { id: 'icon', icon: '📸', name: 'National Icon', desc: '+15 tourism, forever', mod: { tourism: 15 } } },
    { chapter: 'found', big: true, cinematic: 'statue', show: (c) => c.showBuild('statue', { nearCapital: true }), cheer: 'Tourists are already taking selfies with the arms-crossed pose.' }),
  {
    id: 'world', chapter: 'found', icon: '🌍', title: 'Go global',
    text: 'No nation is an island — well, some of ours literally are. Open the 🌍 World map and make a first friend: a trade deal or an embassy. Copenhagen, Bangkok, Brasília… even Brussels, if they behave.',
    steps: [
      { label: 'Open the World map', done: (c) => !!c.flags.worldOpened },
      { label: 'Sign a trade deal or open an embassy', done: (c) => c.dealMade() },
    ],
    activate: (c) => { c.flags.geoBase = c.geoScore(); c.flags.modBase = c.diploMods(); },
    skip: (c) => !c.hasWorld(),
    show: (c) => c.showWorld(),
    reward: { money: 2500, perk: { id: 'passport', icon: '🛂', name: 'Strong Passport', desc: '+5 residential & commercial demand', mod: { rDemand: 5, cDemand: 5 } } },
    cheer: 'Diplomatic relations established. The embassy wifi password is “freedom123”.',
  },
  {
    id: 'services', chapter: 'found', icon: '🎓', title: 'Healthy, wealthy & wise',
    text: 'Homes only reach their top level with education nearby. Build a 🏫 School and a 🩺 Clinic — Austrian economics and Muay Thai on the curriculum, obviously.',
    steps: [
      { label: 'Build a School', done: (c) => c.count('school') + c.count('university') >= 1 },
      { label: 'Build a Clinic', done: (c) => c.count('clinic') + c.count('hospital') >= 1 },
    ],
    show: (c) => c.showBuild(c.count('school') + c.count('university') ? 'clinic' : 'school', { nearHomes: true }),
    reward: { money: 2000 },
    cheer: 'First lesson in class: “What is a tax, and why is it so small here?”',
  },
  popGoal('pop500', 500, '🏛️', 'Mayor August',
    'Reach 500 citizens. Keep power, water and jobs ahead of growth — the card below always tells you what’s holding the city back.',
    { money: 3000, perk: { id: 'nomad_visa', icon: '💻', name: 'Digital Nomad Visa', desc: '+6 residential demand, forever', mod: { rDemand: 6 } } },
    { chapter: 'found', big: true, cheer: 'Mayor! Still no city council. Meetings are optional and end at 4pm.' }),
  buildGoal('economy', ['btcmine', 'coworking'], '₿', 'Hard money',
    'Build a ₿ Bitcoin Mine (hungry: 150 MW!) or a 💻 Coworking Hub (Economy). Laptops, lasers, and zero capital-gains tax.',
    { money: 2500, perk: { id: 'satoshi', icon: '🟧', name: 'Satoshi’s Blessing', desc: '+₳300 every month', income: 300 } },
    { chapter: 'found', cheer: 'Number go up. The central bankers of the world are confused.' }),
  popGoal('pop1000', 1000, '🎖️', 'Governor of a thousand',
    'A thousand free citizens. That’s bigger than the Vatican — and with better nightlife. Grow to 1,000 to become Governor.',
    { money: 5000, perk: { id: 'governor', icon: '🎖️', name: 'Governor’s Grace', desc: '+2 happiness, +₳500 every month', mod: { happiness: 2 }, income: 500 } },
    { chapter: 'found', big: true, cheer: 'The Founding Goals are done. Now we build an actual superpower.' }),

  // ---------------------------------------------------------------- Nation Building
  buildGoal('seaport', ['seaport'], '⚓', 'Free Trade Port',
    'Zero tariffs, zero paperwork. Build a ⚓ Free Trade Port on the coast and let the container ships roll in from Bangkok to Rotterdam.',
    { money: 4000 }, { chapter: 'nation', cheer: 'First container ship docked: 4,000 tons of mangoes and Danish butter cookies.' }),
  buildGoal('beach', ['beachclub', 'marina'], '🏖️', 'Brazilian beach energy',
    'Copacabana vibes, Thai sunsets. Build a 🏖️ Beach Club or 🛥️ Yacht Marina on the coast — tourists bring money and leave only footprints.',
    { money: 3000 }, { chapter: 'nation', cheer: 'Caipirinhas at sunset. Somewhere a Danish winter is very jealous.' }),
  popGoal('pop2500', 2500, '🎩', 'Mr. President',
    'Reach 2,500 citizens and the title becomes official: President August. Angelina says she always knew.',
    { money: 6000 }, { chapter: 'nation', big: true, cheer: 'President August. The business cards are already printed — in gold.' }),
  buildGoal('freedomtower', ['freedomtower'], '🗼', 'Freedom Tower',
    'The tallest building in Asia, visible from Bangkok on a clear day. Build the 🗼 Freedom Tower (Landmarks).',
    { money: 8000, perk: { id: 'skyline', icon: '🌆', name: 'Iconic Skyline', desc: '+20 tourism, +2 happiness', mod: { tourism: 20, happiness: 2 } } },
    { chapter: 'nation', big: true, cinematic: 'freedomtower', show: (c) => c.showBuild('freedomtower', { nearCapital: true }), cheer: 'Dubai called. They want to know your architect.' }),
  {
    id: 'annex', chapter: 'nation', icon: '🏝️', title: 'Annex an island',
    text: 'Isla Libertad isn’t going to liberate itself. Expand the Republic to one of the nearby islands — peacefully, with paperwork we wrote ourselves.',
    target: 2, unit: 'regions', progress: (c) => c.ownedRegions(),
    show: (c) => c.showIsland(),
    reward: { money: 5000 },
    cheer: 'New territory! The locals were promised lower taxes. Promise kept.',
  },
  {
    id: 'happy80', chapter: 'nation', icon: '😄', title: 'Happiest nation on Earth',
    text: 'Sorry, Denmark — the crown is ours. Get happiness to 80%: parks, plazas, services, low taxes, and keep the factories away from the bedrooms.',
    target: 80, unit: '% happy', progress: (c) => Math.round(c.s.happiness),
    show: (c) => c.showBuild('plaza', { nearHomes: true }),
    reward: { money: 4000 },
    cheer: 'Officially happier than Copenhagen. And it’s 31°C outside.',
  },
  popGoal('pop5000', 5000, '👑', 'Head of State',
    '5,000 citizens. Embassies want meetings, journalists want interviews, and your mum wants you to call more.',
    { money: 10000 }, { chapter: 'nation', big: true, cheer: 'Head of State August. Call your mum.' }),
  buildGoal('stadium', ['stadium'], '🥊', 'Friday night fights',
    'Build a 🥊 Muay Thai Stadium. Bread and circuses — but the bread is privately baked and the circus is profitable.',
    { money: 6000 }, { chapter: 'nation', cheer: 'Main event tonight: Freedom vs. Bureaucracy. Freedom by knockout in round 1.' }),
  buildGoal('airport', ['airport'], '✈️', 'Visa-free skies',
    'Build an ✈️ International Airport: direct flights from Copenhagen, Moscow, Bangkok and São Paulo. Tax collectors on the no-fly list.',
    { money: 10000 }, { chapter: 'nation', cheer: 'First arrival: a Danish family who just did the maths on their tax bill.' }),
  popGoal('pop10000', 10000, '🦅', 'Supreme Leader of Freedom',
    '10,000 citizens. A real country, built by voluntary cooperation. Grow to 10,000.',
    { money: 15000 }, { chapter: 'nation', big: true, cheer: 'Ten thousand free people. Ayn Rand is smiling somewhere.' }),
  buildGoal('spaceport', ['spaceport'], '🚀', 'August Space Program',
    'Mars needs a freedom-loving government too. Build the 🚀 August Space Program and plant the flag where no tax office has gone before.',
    { money: 25000 }, { chapter: 'nation', big: true, cinematic: 'spaceport', cheer: 'Mars colony charter, article 1: no income tax. Article 2: see article 1.' }),
];

// ---------------------------------------------------------------- Endless goals (generated, rotating)
const nice = (v) => { const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 1)); return Math.ceil(v / p) * p; };
const ENDLESS = [
  (c) => { const t = nice(Math.max(c.pop() * 1.5, c.pop() + 500)); return { kind: 'pop', target: t }; },
  (c) => { const t = nice(Math.max(1500, c.net() * 1.4 + 800)); return { kind: 'income', target: t }; },
  (c) => { const types = ['park', 'plaza', 'cafe', 'school', 'clinic', 'security', 'firestation', 'beachclub']; const k = types[(c.tut.endlessN || 0) % types.length]; const def = BUILDINGS[k]; const add = def.size[0] * def.size[1] <= 1 ? 3 : 1; return { kind: 'build', type: k, target: c.count(k) + add }; },
  (c) => ({ kind: 'freedom', target: Math.min(96, Math.max(80, Math.round(c.s.freedom) + 5)) }),
  (c) => { const t = nice(Math.max(c.pop() * 1.6, c.pop() + 800)); return { kind: 'pop', target: t }; },
  (c) => ({ kind: 'money', target: nice(Math.max(50000, c.s.money * 1.6)) }),
];

export function makeEndless(spec) {
  const R = (m) => ({ money: m });
  switch (spec.kind) {
    case 'pop': return { id: 'e_pop', chapter: 'endless', icon: '📈', title: `Grow to ${spec.target.toLocaleString('en-US')} citizens`, text: 'More citizens, more ideas, more coffee shops. Keep demand bars positive and services ahead of growth.', target: spec.target, unit: 'citizens', progress: (c) => c.pop(), show: (c) => c.showCity(), tip: (c) => c.growthTip(), reward: R(nice(spec.target * 1.2)), cheer: 'The border queue now has its own food trucks.' };
    case 'income': return { id: 'e_income', chapter: 'endless', icon: '💰', title: `Earn ₳${spec.target.toLocaleString('en-US')}/month`, text: 'A government that runs a surplus without high taxes? In this economy? Build enterprises (cafés, ports, casinos, Bitcoin) and grow the tax base.', target: spec.target, unit: '₳/mo', progress: (c) => Math.max(0, c.net()), show: (c) => c.showBudget(true), reward: R(nice(spec.target * 2)), cheer: 'Surplus! The IMF wants to know your secret. It’s “don’t spend it”.' };
    case 'build': { const d = BUILDINGS[spec.type]; return { id: 'e_build', chapter: 'endless', icon: d.icon, title: `Own ${spec.target} × ${d.name}`, text: `${d.desc || ''} Build more ${d.icon} ${d.name} around the city.`, target: spec.target, unit: 'built', progress: (c) => c.count(spec.type), show: (c) => c.showBuild(spec.type, { nearHomes: true }), reward: R(nice((d.cost || 500) * 2)), cheer: 'Citizens approve. Approval ratings that Western leaders can only dream of.' }; }
    case 'freedom': return { id: 'e_freedom', chapter: 'endless', icon: '🗽', title: `Freedom Index ${spec.target}`, text: 'Lower taxes and freedom-boosting buildings (Bitcoin Mine, Free University, Central Bank) push the Freedom Index up. Talent follows freedom.', target: spec.target, unit: 'freedom', progress: (c) => Math.round(c.s.freedom), show: (c) => c.showBudget(), reward: R(4000), cheer: 'Freedom Index ranking: #1. Switzerland asked for a rematch.' };
    case 'money': return { id: 'e_money', chapter: 'endless', icon: '🏦', title: `Treasury of ₳${spec.target.toLocaleString('en-US')}`, text: 'Save like a Swiss banker. Keep the treasury growing — hard money, sound budget.', target: spec.target, unit: '₳', progress: (c) => Math.round(c.s.money), show: (c) => c.showBudget(true), reward: R(nice(spec.target * 0.08)), cheer: 'A war chest this big makes Brussels nervous. Good.' };
  }
  return null;
}
export function nextEndlessSpec(ctx) { const n = ctx.tut.endlessN || 0; return ENDLESS[n % ENDLESS.length](ctx); }
