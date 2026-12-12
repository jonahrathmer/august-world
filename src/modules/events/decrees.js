// Decrees (laws/policies). Each decree, when enacted, sets game.state.policies[id] = true and
// installs sim modifier 'policy_<id>'. Extra non-modifier effects are handled in events.js:
//   lockResTax (residential tax forced to 0), landValue (+ to every land tile), health (+ coverage everywhere),
//   seasonal (modifier refreshed monthly).
// mod keys: rDemand cDemand iDemand happiness freedom income tourism defense
export const DECREES = [
  {
    id: 'zeroTax', icon: '💸', name: 'Zero Income Tax Act', cost: 0, upkeep: 0, unlockPop: 0,
    desc: 'The founding dream. Residential tax is locked at 0%. Copenhagen\'s tax office sends a sympathy card.',
    mod: { freedom: 6, rDemand: 10 }, lockResTax: true,
    chips: ['🏠 Residential tax locked at 0%', '💸 No residential tax income'],
    headline: 'ZERO INCOME TAX! Danish accountants weep as August abolishes the income tax',
  },
  {
    id: 'daylight', icon: '⏰', name: 'Abolish Daylight Saving Time', cost: 0, upkeep: 0, unlockPop: 0,
    desc: 'The clocks stay where they are. Forever. The nation gains 4% more sleep and 100% less confusion.',
    mod: { happiness: 2 },
    headline: 'Clocks frozen by decree; nation finally knows what time it is',
  },
  {
    id: 'cookies', icon: '🍪', name: 'Ban Cookie Banners', cost: 0, upkeep: 0, unlockPop: 0,
    desc: 'Websites now just… load. No pop-ups, no "manage preferences". Brussels faints.',
    mod: { freedom: 2, happiness: 2, cDemand: 3 },
    headline: 'Cookie banners banned; Brussels hospitalised, internet briefly usable',
  },
  {
    id: 'nomadVisa', icon: '💻', name: 'Digital Nomad Visa', cost: 1000, upkeep: 50, unlockPop: 0,
    desc: 'Bring a laptop, a ring light and an opinion about flat whites. Stay as long as you like.',
    mod: { rDemand: 12, cDemand: 4 },
    headline: 'Digital Nomad Visa launched; 4,000 laptops open simultaneously at the beach',
  },
  {
    id: 'siesta', icon: '😴', name: 'Mandatory Siesta', cost: 0, upkeep: 0, unlockPop: 100,
    desc: 'From 13:00 to 15:00 the entire nation lies horizontally. Factories grumble; everyone else is very relaxed.',
    mod: { happiness: 5, iDemand: -8, cDemand: -2 },
    headline: 'Mandatory Siesta decreed; nation horizontal from 13:00 to 15:00',
  },
  {
    id: 'freeSpeech', icon: '🗣️', name: 'Free Speech Charter', cost: 0, upkeep: 0, unlockPop: 150,
    desc: 'Say what you want. Yes, even about pineapple on pizza. Especially about Brussels.',
    mod: { freedom: 5, happiness: 1 },
    headline: 'Free Speech Charter signed; first exercised to criticise pineapple pizza',
  },
  {
    id: 'hygge', icon: '🕯️', name: 'The Hygge Act', cost: 800, upkeep: 60, unlockPop: 200,
    desc: 'Danish cosiness, by law. Candles, blankets, cinnamon buns. Extra cosy (and extra happy) in winter, Nov–Feb.',
    mod: { happiness: 2 }, seasonal: true,
    chips: ['❄️ 😊 +6 in winter'],
    headline: 'The Hygge Act passes; candle shortage reported in Copenhagen',
  },
  {
    id: 'bitcoin', icon: '₿', name: 'Bitcoin as Legal Tender', cost: 2500, upkeep: 0, unlockPop: 250,
    desc: 'Pay for your coconut in sats. Washington frowns, Brussels drafts a 900-page report, the cafés install Lightning.',
    mod: { freedom: 4, cDemand: 8, tourism: 10 },
    chips: ['🌍 Washington & Brussels frown'],
    headline: 'BITCOIN NOW LEGAL TENDER — Washington "concerned", Bangkok "curious"',
  },
  {
    id: 'muayThai', icon: '🥊', name: 'Muay Thai in Schools', cost: 1500, upkeep: 100, unlockPop: 300,
    desc: 'Every child learns the teep kick. Discipline up, bullying down to exactly zero.',
    mod: { happiness: 2, defense: 10, tourism: 5 },
    headline: 'Muay Thai added to school curriculum; playground disputes now settled in 3 rounds',
  },
  {
    id: 'banya', icon: '🧖', name: 'Banya Bathhouses', cost: 3000, upkeep: 120, unlockPop: 400,
    desc: 'Russian sauna culture: birch branches, steam and philosophical arguments. Angelina approves. Health everywhere.',
    mod: { happiness: 3, tourism: 5 }, health: 0.25,
    chips: ['🩺 Health +25% everywhere'],
    headline: 'Public banyas open nationwide; Moscow aunties declare the steam "correct"',
  },
  {
    id: 'parking', icon: '🅿️', name: 'Abolish Parking Minimums', cost: 500, upkeep: 0, unlockPop: 500,
    desc: 'Fewer empty asphalt deserts, more cafés and palm trees. Urbanists everywhere weep with joy.',
    mod: { cDemand: 4 }, landValue: 6,
    chips: ['💎 Land value +6 everywhere'],
    headline: 'Parking minimums abolished; car parks become cafés overnight',
  },
  {
    id: 'fourDay', icon: '📅', name: '4-Day Work Week', cost: 0, upkeep: 0, unlockPop: 600,
    desc: 'Friday is now officially beach day. Shops and factories produce a bit less, citizens smile a lot more.',
    mod: { happiness: 6, rDemand: 4, cDemand: -4, iDemand: -6 },
    headline: '4-Day Work Week: Friday officially renamed "Beach Day"',
  },
  {
    id: 'noExtradition', icon: '🏝️', name: 'No Extradition Treaty', cost: 0, upkeep: 0, unlockPop: 800,
    desc: 'Wealthy "misunderstood" individuals arrive with heavy suitcases. Great for property prices. Washington is not amused.',
    mod: { rDemand: 8, income: 400, freedom: 2 },
    chips: ['🦅 Washington not amused'],
    headline: 'No Extradition: suspiciously well-dressed newcomers buy up beachfront villas',
  },
  {
    id: 'openBorders', icon: '🌍', name: 'Open Borders', cost: 0, upkeep: 0, unlockPop: 1000,
    desc: 'Anyone can come, work and build. Immigration office replaced by a welcome hammock. A bit crowded at first.',
    mod: { rDemand: 20, iDemand: 6, happiness: -2 },
    headline: 'Open Borders declared; immigration office replaced by a single welcome hammock',
  },
  {
    id: 'goldenVisa', icon: '🛂', name: 'Golden Visa', cost: 0, upkeep: 0, unlockPop: 1500,
    desc: 'Buy a condo, get a passport and a free coconut. Pure profit, slightly smug.',
    mod: { income: 1200, rDemand: 6, happiness: -1 },
    headline: 'Golden Visa programme opens; first applicant pays in gold bars and Bitcoin',
  },
  {
    id: 'bonfire', icon: '🔥', name: 'Bonfire of Regulations', cost: 5000, upkeep: 0, unlockPop: 2000,
    desc: 'Burn 40,000 pages of inherited rules in a public ceremony. Smells like liberty. Business booms.',
    mod: { freedom: 6, cDemand: 10, iDemand: 8, happiness: 1 },
    headline: 'Bonfire of Regulations lights up the night; 40,000 pages of rules reduced to ash',
  },
  {
    id: 'spaceRace', icon: '🚀', name: 'Space Race', cost: 50000, upkeep: 1500, unlockPop: 10000,
    desc: 'Mars needs a freedom-loving government too. First colony income tax: 0%. Tourism goes interplanetary.',
    mod: { tourism: 80, freedom: 4, happiness: 4, rDemand: 10 },
    headline: 'SPACE RACE! August announces Mars colony; Washington and Moscow "not worried, totally fine"',
  },
];

export const DECREE_BY_ID = Object.fromEntries(DECREES.map(d => [d.id, d]));
