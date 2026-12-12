// The August Times — headline content: evergreen satire, ledes, and state-driven headlines.
import { BUILDINGS } from '../../core/catalog.js';
import { MILESTONES } from '../../core/sim.js';

export const fmt = (n) => Math.round(n).toLocaleString('en-US');
export const money = (n) => (n < 0 ? '-' : '') + '₳' + Math.abs(Math.round(n)).toLocaleString('en-US');

// {nation} is replaced with the (short) nation name.
export const EVERGREEN = [
  'Local man discovers he can just not pay 52% tax',
  'Danish tax authority still searching for August; last seen "somewhere warm"',
  'Bangkok visa office reports record low stress',
  'Bitcoin up, bureaucracy down',
  'Brussels publishes 400-page guide to curved bananas; {nation} replies with a single banana emoji',
  'Study: 9 out of 10 citizens prefer hammocks to paperwork',
  'Ministry of Forms abolished; nobody notices for three weeks',
  'Copenhagen economists baffled: "Low taxes and people are... happy?"',
  'Washington asks for "just a quick look" at the treasury; request lost in the mail, again',
  'Moscow grandmother rates local pelmeni "acceptable" — highest honour in the Russian language',
  'Weather: 31°C, sunny, 0% chance of new taxes',
  'Local café accepts Bitcoin, August Coin and sincere compliments',
  'Digital nomad drains laptop battery, declares it "a very productive day"',
  'Rio samba school opens a branch; citizens\' hips "never the same again"',
  'Tuk-tuk drivers form a union, immediately vote to abolish it',
  'Survey: 0% of citizens can name a single regulation. Government delighted',
  'Parliament session lasts 4 minutes; members return to the beach',
  'Inflation hits record low of "what is inflation?"',
  'Elderly Dane moves in, asks where to hand in his 52%; is gently shown the beach',
  'Tax return form reduced to one question: "Are you having a good time?"',
  'Muay Thai gyms report surge in members after August spotted shadowboxing at dawn',
  'Man reads the entire Terms & Conditions of {nation}; finds nothing — there aren\'t any',
  'Central banker applies for job, told "we don\'t have one of those"',
  'Coconut prices stable for 48th straight month',
  'Journalist asks "who regulates the regulators?", is told "there are none, have a mango"',
  'Brazilian football scouts spotted at local beach match',
  'Satoshi\'s identity still unknown; August "not ruling anything out"',
  'Opposition party founded, dissolves after agreeing with everything',
  'Citizens report "suspicious lack of queues" at the only government office',
  'Expats from Stockholm, Berlin and Copenhagen form support group: Recovering Taxpayers Anonymous',
  'Local cat elected neighbourhood-watch captain; crime down 4%',
  'Treasury switches from spreadsheets to vibes; results "surprisingly fine"',
  'Bangkok street-food legend opens 14th stall, still has not filled in a single form',
  'Scientists confirm the hammock is the optimal shape for human productivity',
  'August reportedly "still not impressed" by any government except this one',
  'Visiting Russian aunties declare {nation} "too warm, but fine"',
  'Danish delegation asks where the bike lanes are; is handed an electric scooter',
  'Real-estate agents report record demand for "anything near the beach"',
  'Weekend extended to Monday after nobody showed up to object',
  'Visa application now one click; the second click is optional',
  'National debt remains at zero; accountants report severe boredom',
  'New study: sunshine reduces the need for government by 37%',
  'Supreme Court rules pineapple on pizza "a matter of personal liberty"',
  'Brussels proposes harmonised sand standards; beaches respectfully decline',
  'Washington lobbyist lost in {nation}; last heard asking "who do I even bribe here?"',
  'Copenhagen weather report: rain. {nation} weather report: lol',
  'Hammock imports hit all-time high',
  'Mango-backed stablecoin launched; ripens nicely',
  'Ministry of Silly Rules has zero rules, asks permission to close; permission not required',
  'Jaywalker fined ₳0 and told "just look both ways, mate"',
  'Thai–Danish fusion restaurant opens: smørrebrød with som tam, "surprisingly brilliant"',
  'Fireworks budget exceeds bureaucracy budget by infinity percent',
  'Banya attendance up 300%; Ministry of Steam celebrates with more steam',
  'Paperwork shortage reported nationwide; citizens "devastated" (they are not)',
  'Pigeons granted residency after passing the national vibes test',
  'Brazilian barbecue wins National Food of the Month — again',
  'Weather: humid, with scattered outbreaks of freedom',
  'Lost tourist from Brussels finds the beach, refuses to go home',
  'Expert warns of "too much freedom"; is offered a coconut, calms down',
  'New ferry to Ko Freedom carries 0 tax inspectors and 400 surfers',
  'Hygge consultants from Copenhagen install 40,000 candles; fire brigade on standby',
  'Local fisherman who sold one fish for Bitcoin in 2013 now owns the harbour',
  'Bureaucrat spotted in the wild for the first time in years; experts urge calm',
  'August Coin voted "least annoying currency on Earth" by people holding August Coin',
  'Citizens complain the only problem is "too many sunsets to watch"',
  'Moscow sends snow as a goodwill gift; it melts at customs',
  'Laser-eyed statue proposal passes a committee of one',
  'Study finds Danes who move here smile 4× more; Copenhagen demands a recount',
  'Bangkok taxi driver gives directions to {nation}: "go south, turn left at freedom"',
  'Kids asked what they want to be when they grow up: "not a tax inspector"',
  'Government website loads in 0.2 seconds; citizens suspect a trick',
  'Startup founder pitches "Uber for hammocks"; raises ₳2M in seed funding',
];

// Generic satirical "ledes" for newspaper bodies
export const LEDES = {
  event: [
    'The Cabinet — August, a whiteboard and a coconut — met in emergency session and reached a decision in under eleven minutes.',
    'Officials stressed that no forms were filled in during the making of this decision.',
    'Observers in Brussels requested the minutes of the meeting. There were none. It was mostly vibes.',
  ],
  decree: [
    'The decree was signed with a single pen stroke, which the Ministry of Paperwork called "reckless". The Ministry of Paperwork does not exist.',
    'Legal scholars note the new law is shorter than the average Danish parking ticket.',
    'Citizens celebrated in the traditional way: an extra-long lunch followed by a siesta.',
  ],
  milestone: [
    'Crowds gathered outside the August Residence. The President appeared briefly, arms crossed, visibly unimpressed by governments — except this one.',
    'Foreign capitals sent congratulations, and in Copenhagen\'s case, a strongly worded tax form.',
  ],
  economy: [
    'Economists in Copenhagen called the figures "impossible", then quietly asked about residency.',
    'The Treasury, a single laptop running on solar power, confirmed the numbers between naps.',
    'Markets reacted calmly. Mostly because the market is a beach bar.',
    'Analysts in Brussels have opened a working group to understand how anything works without a working group.',
  ],
  world: [
    'Diplomats in Washington, Brussels and Moscow are said to be "monitoring the situation", mostly via Instagram.',
    'A spokesperson for the Foreign Ministry (August\'s phone) declined to comment, citing "beach o\'clock".',
  ],
  life: [
    'Residents interviewed by the Times described the mood as "relaxed, sunny, and suspiciously tax-free".',
    'Sources close to the Residence (August, in a hammock) confirmed the news over a coconut.',
    'Asked for comment, the Ministry of Paperwork could not be reached, as it does not exist.',
    'A passing tourist from Copenhagen was overheard asking "wait, is this legal?". It is. Everything is.',
    'Neighbours gathered to discuss the news over grilled fish, cold coconuts and zero forms.',
    'The President was unavailable for comment, reportedly mid-teep-kick at the Muay Thai gym.',
  ],
  fire: [
    'Firefighters — or rather, a neighbour with a garden hose and a can-do attitude — arrived as fast as they could.',
    'Insurance experts reminded citizens that in a free country, you are your own insurance. Also: build a fire station.',
  ],
};

export function shortName(name) {
  return (name || 'the Republic').replace(/^(the\s+)?(free\s+)?(republic|kingdom|federation|state|principality|commonwealth|union)\s+of\s+/i, '') || name;
}

function pick(arr, r = Math.random()) { return arr[Math.floor(r * arr.length) % arr.length]; }

// State-driven headlines. Each: {t, c, i}
export function stateHeadlines(game) {
  const s = game.state, st = s.stats, out = [];
  const nation = shortName(s.nation.name);
  const pop = st.pop, title = MILESTONES[s.milestone]?.title || 'Founder';
  const add = (t, c = 'life', i = '📰') => out.push({ t, c, i });
  const d = game.date;

  // population
  if (pop < 1) add(`${nation} awaits its first citizens; welcome coconuts chilled, paperwork not required`, 'life', '🥥');
  else if (pop < 30) add(`Founding Father August personally greets every new citizen of ${nation}; handshake count: ${fmt(pop)}`, 'life', '🤝');
  else if (pop < 300) add(`${nation} population hits ${fmt(pop)}; immigration queue "mostly people carrying laptops and surfboards"`, 'life', '👥');
  else if (pop < 2000) add(`${fmt(pop)} citizens and counting: ${title} August's experiment "working suspiciously well"`, 'life', '👥');
  else add(`Population ${fmt(pop)}: ${nation} now bigger than some EU member states' patience`, 'life', '👥');

  // money
  const net = (s.budget.income || 0) - (s.budget.expense || 0);
  if (s.cheats) add('Treasury reports "infinite money"; economists from Copenhagen hospitalised', 'economy', '♾️');
  else if (s.money < 0) add(`Treasury in the red at ${money(s.money)}; Finance Minister asks "have we tried not spending?"`, 'economy', '📉');
  else if (s.money < 4000) add(`Treasury down to ${money(s.money)}; Finance Minister sells his scooter, keeps the hammock`, 'economy', '🪙');
  else if (s.money > 150000) add(`Treasury overflowing at ${money(s.money)}; August considers gold-plating the hammock`, 'economy', '💰');
  if (s.budget.lines && Object.keys(s.budget.lines).length) {
    if (net > 0) add(`Monthly surplus of ${money(net)}; Copenhagen "deeply confused"`, 'economy', '📈');
    else if (net < -200) add(`Budget deficit of ${money(-net)}/month — "we'll fix it after the siesta", says Treasury`, 'economy', '📉');
  }

  // taxes
  const tx = s.taxes, avg = (tx.r + tx.c + tx.i) / 3;
  if (tx.r === 0) add('Zero income tax: Danish accountants weep openly in Copenhagen', 'economy', '💸');
  if (avg >= 12) add(`Taxes climb to ${Math.round(avg)}%; protesters chant "THIS IS HOW DENMARK STARTED"`, 'economy', '😠');
  else if (avg <= 3) add(`Average tax just ${avg.toFixed(1)}% — tax refugees reportedly swimming in from Europe`, 'economy', '🏊');

  // demand hints (gameplay help, newspaper style)
  if (s.demand.r > 45) add('Housing shortage! Newcomers sleeping in hammocks — experts urge more residential zones 🏠', 'life', '🏠');
  if (s.demand.c > 45) add('Shoppers wander aimlessly; entrepreneurs beg for commercial zones 🏬', 'economy', '🏬');
  if (s.demand.i > 45) add('Industrialists circling the coast looking for factory land 🏭', 'economy', '🏭');
  if (s.demand.r < -35) add('Too many empty homes: realtors start throwing in free mangoes', 'life', '🥭');
  if (st.powerUse > st.powerGen && st.powerUse > 0) add('Blackouts! Citizens fan themselves with unused tax forms — build more power ⚡', 'life', '⚡');
  if (pop > 50 && pop > st.waterCap) add('Taps running dry; Ministry of Water suggests "maybe a water tower?" 🚰', 'life', '🚰');
  if (st.unemployment > 0.15 && pop > 100) add(`Unemployment at ${Math.round(st.unemployment * 100)}%: citizens demand jobs, shops and factories`, 'economy', '💼');

  // mood
  if (s.happiness > 80) add(`Happiness at ${Math.round(s.happiness)}%: ${nation} named world's chillest nation`, 'life', '😄');
  else if (s.happiness < 40) add(`Grumbling in the streets as happiness slips to ${Math.round(s.happiness)}%`, 'life', '😠');
  if (s.freedom > 85) add(`Freedom Index hits ${Math.round(s.freedom)} — highest on Earth, says nobody official, because there is nobody official`, 'world', '🗽');
  else if (s.freedom < 45) add(`Freedom Index slumps to ${Math.round(s.freedom)}; citizens fear "creeping Brussels-ism"`, 'world', '🗽');

  // buildings
  const has = (t) => game.sim.count(t) > 0;
  if (has('statue')) add('Statue of August draws record crowds; arms still crossed, still unimpressed', 'life', '🗿');
  if (has('btcmine')) add(`${game.sim.count('btcmine')} Bitcoin mine(s) hum day and night, heating the treasury`, 'economy', '₿');
  if (has('stadium')) add('Friday Night Fights sold out again at the Muay Thai Stadium', 'life', '🥊');
  if (has('beachclub')) add('Beach club DJ plays sunset set for 9 hours straight; nobody complains', 'life', '🏖️');
  if (has('casino')) add('Grand Casino reports the house always wins — and the house is August', 'economy', '🎰');
  if (has('freedomtower')) add('Freedom Tower visible from Bangkok, say pilots; Bangkok "a bit jealous"', 'world', '🗼');
  if (has('centralbank')) add('Bitcoin Central Bank prints exactly 0 new coins this month, as usual', 'economy', '🏦');
  if (has('airport')) add('International Airport records zero arrivals of tax inspectors, again', 'world', '✈️');
  if (has('university')) add('Free University adds course: "Austrian Economics & Advanced Teep Kicks"', 'life', '🎓');
  if (has('spaceport')) add('August Space Program announces Mars colony with 0% income tax', 'world', '🚀');

  // policies
  const P = s.policies || {};
  if (P.bitcoin) add('Bitcoin as legal tender: coffee now priced in sats; baristas fluent in Lightning', 'economy', '₿');
  if (P.siesta) add('Mandatory Siesta observed nationwide between 13:00 and 15:00; productivity "spiritually higher"', 'life', '😴');
  if (P.hygge) add(d.month >= 10 || d.month <= 1 ? 'Hygge season! Candles lit in every window, Danish expats emotional' : 'Hygge Act: citizens cosy even at 31°C, "it is a state of mind"', 'life', '🕯️');
  if (P.banya) add('Banya bathhouses packed; birch-branch sales soar, Moscow aunties approve', 'life', '🧖');
  if (P.noExtradition) add('Washington "not amused" by No Extradition Treaty; new residents mysteriously well-dressed', 'world', '🏝️');
  if (P.openBorders) add('Open Borders: immigration office replaced by a welcome hammock', 'world', '🌍');
  if (P.muayThai) add('Schoolchildren master the teep kick; playground disputes resolved in 3 rounds', 'life', '🥊');

  // seasonal
  if (d.month === 3) add('Songkran! National water fight leaves everyone soaked and happy', 'life', '💦');
  if (d.month === 1) add('Carnival season: samba drums heard all the way to Rio', 'life', '🎉');
  if (d.month === 11) add('Christmas in the tropics: Danish expats build a snowman out of coconut shavings', 'life', '🎄');
  if (d.month === 0) add(`Happy New Year ${d.year}! Resolution of the nation: "fewer forms, more beaches"`, 'life', '🎆');

  // other modules (defensive probes; their state may not exist)
  try { geoHeadlines(s.mods?.geopolitics, add); } catch {}
  try { familyHeadlines(s.mods?.family, add); } catch {}
  return out;
}

function geoHeadlines(geo, add) {
  if (!geo || typeof geo !== 'object') return;
  const rel = geo.relations && typeof geo.relations === 'object' ? geo.relations : null;
  if (rel) {
    const entries = Object.entries(rel).map(([k, v]) => [k, typeof v === 'number' ? v : (v && typeof v.score === 'number' ? v.score : (v && typeof v.value === 'number' ? v.value : null))]).filter(e => e[1] != null);
    if (entries.length) {
      entries.sort((a, b) => b[1] - a[1]);
      const nm = (k) => String(k).replace(/^\w/, c => c.toUpperCase());
      add(`Foreign Ministry: relations with ${nm(entries[0][0])} "never better"`, 'world', '🤝');
      if (entries.length > 1 && entries[entries.length - 1][1] < 0) add(`Tensions with ${nm(entries[entries.length - 1][0])}; ambassador seen eating angrily`, 'world', '😤');
    }
  }
  const treaties = Array.isArray(geo.treaties) ? geo.treaties.length : (geo.treaties && typeof geo.treaties === 'object' ? Object.keys(geo.treaties).length : 0);
  if (treaties) add(`${treaties} treaty/treaties signed — each one shorter than a Danish tax form`, 'world', '📜');
  const allies = Array.isArray(geo.allies) ? geo.allies : null;
  if (allies && allies.length) add(`Alliance network grows to ${allies.length}; Brussels "taking notes"`, 'world', '🌐');
}

function familyHeadlines(fam, add) {
  if (!fam || typeof fam !== 'object') return;
  const kids = Array.isArray(fam.children) ? fam.children : Array.isArray(fam.kids) ? fam.kids : null;
  if (kids && kids.length) {
    const names = kids.map(k => (k && (k.name || k.n)) || '').filter(Boolean);
    add(names.length ? `First Family update: little ${names.join(' & ')} already negotiating bedtime like a diplomat` : `First Family now has ${kids.length} child(ren); nation celebrates with fireworks`, 'life', '👶');
  }
  if (fam.married || fam.wedding) add('First Couple August & Angelina spotted dancing at a beach bar; nation swoons', 'life', '💍');
  else if (fam.pregnant || fam.expecting) add('Rumours from the Residence: the First Family may be growing!', 'life', '🍼');
}

export function lede(cat) { return pick(LEDES[cat] || LEDES.life); }
