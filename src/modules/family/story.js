// Family module — all the words. Witty, warm, geopolitics-nerd, freedom-loving.
// Effects are applied through the `F` helper API passed in from family.js.

export const NAMES = {
  f: [['Freja', 'dk'], ['Mila', 'ru'], ['Anya', 'ru'], ['Sasha', 'ru'], ['Ingrid', 'dk'], ['Malee', 'th'], ['Luna', 'br'], ['Isabela', 'br'], ['Astrid', 'dk'], ['Katya', 'ru']],
  m: [['Nikolai', 'ru'], ['Oskar', 'dk'], ['Leo', 'dk'], ['Sasha', 'ru'], ['Magnus', 'dk'], ['Mikhail', 'ru'], ['Thiago', 'br'], ['Kai', 'th'], ['Ivan', 'ru'], ['Lukas', 'dk']],
};
export const NAME_NOTES = {
  Malee: 'Thai for "jasmine flower"', Kai: 'also Thai for "chicken". Bold.', Luna: 'Rio beach energy', Freja: 'Norse goddess of love (and gold)',
  Sasha: 'works for both, very efficient', Nikolai: 'like the great-grandpa', Oskar: 'very Danish, very tall', Thiago: 'future samba king',
};

export const SLOGANS = [
  'Born free. Taxed never.',
  'Hygge. Svoboda. Sanuk.',
  'Heir to the Republic — not to the debt.',
  'Danish manners, Russian winters, Thai summers.',
  'Citizen #1 of the Free World.',
];

export const WEDDINGS = [
  { id: 'thai', flag: 'th', name: 'Thai Beach Wedding', cost: 3000, emoji: '🏝️',
    blurb: 'Barefoot on white sand, orchids, a monk blessing and a sunset that looks photoshopped.',
    fx: '😊 +6 happiness (holiday) · 📸 +25 tourism forever (honeymoon capital)',
    apply: (F) => { F.mod('fam_wedding', { tourism: 25 }); F.mod('fam_holiday', { happiness: 6, tourism: 20 }, 30); } },
  { id: 'ru', flag: 'ru', name: 'Russian Orthodox Wedding', cost: 2500, emoji: '⛪',
    blurb: 'Golden crowns held over your heads, a choir, then three days of feasting and 140 toasts.',
    fx: '😊 +8 happiness (holiday) · 💞 +10 extra love · 🛡️ Uncle Vanya joins coastal watch (+10 defense)',
    apply: (F) => { F.mod('fam_wedding', { defense: 10 }); F.mod('fam_holiday', { happiness: 8 }, 30); F.love(10); } },
  { id: 'dk', flag: 'dk', name: 'Danish Hygge Wedding', cost: 800, emoji: '🕯️',
    blurb: 'Candles, smørrebrød, a cake made of 800 kransekage rings, and everyone home by 22:00.',
    fx: '😊 +5 happiness (holiday) · 🏠 Scandinavians move in for the 0% tax (+8 R-demand forever)',
    apply: (F) => { F.mod('fam_wedding', { rDemand: 8 }); F.mod('fam_holiday', { happiness: 5 }, 30); } },
  { id: 'br', flag: 'br', name: 'Brazilian Carnival Wedding', cost: 5000, emoji: '🎉',
    blurb: 'Samba drums, feathers, a parade float shaped like a giant August Coin. Nobody sleeps.',
    fx: '😊 +10 happiness (holiday) · 📸 +80 tourism for 2 months, +10 forever',
    apply: (F) => { F.mod('fam_wedding', { tourism: 10 }); F.mod('fam_holiday', { happiness: 10, tourism: 80 }, 60); } },
];

export const DATES = [
  { id: 'bkk', icon: '🌅', name: 'Sunset dinner, Bangkok style', cost: 600, love: 10, quote: 'Mango sticky rice on a rooftop? Okay, you are forgiven for the zoning plan.' },
  { id: 'pel', icon: '🥟', name: 'Pelmeni night & Soviet cartoons', cost: 150, love: 6, quote: '"Nu, pogodi!" and 60 pelmeni. This is my love language, darling.' },
  { id: 'hyg', icon: '🕯️', name: 'Danish hygge evening', cost: 50, love: 4, quote: 'Candles, a blanket and rain sounds from a speaker — because it never rains here. Cosy.' },
  { id: 'samba', icon: '💃', name: 'Samba lessons on the beach', cost: 300, love: 8, quote: 'You dance like a central banker. But a cute one.' },
];

// Angelina's advisor tips — contextual first, generic otherwise.
// each: {id, when(s, F) -> bool, text(s, F) -> string}
export const TIPS = [
  { id: 'power', when: (s) => s.stats.powerUse > s.stats.powerGen && s.stats.pop > 30, text: () => 'Darling, the lights are flickering. In Moscow we\'d call this a Tuesday. Build a power plant? ⚡' },
  { id: 'water', when: (s) => s.stats.pop > s.stats.waterCap && s.stats.pop > 50, text: () => 'The shower made a sad noise and gave up. A water tower, please, my love. 💧' },
  { id: 'jobs', when: (s) => s.stats.unemployment > 0.18 && s.stats.pop > 120, text: () => 'Half the neighbours are "between opportunities". Zone some shops or industry, darling.' },
  { id: 'tax', when: (s) => (s.taxes.r + s.taxes.c + s.taxes.i) / 3 > 10, text: (s) => `Taxes at ${Math.round((s.taxes.r + s.taxes.c + s.taxes.i) / 3)}%? Even Copenhagen is blushing. Lower them before I call my mother.` },
  { id: 'grumpy', when: (s) => s.happiness < 48 && s.stats.pop > 80, text: () => 'People look grumpier than a Danish bus driver in February. Parks, darling. Parks.' },
  { id: 'rdemand', when: (s) => s.demand.r > 60 && s.stats.pop > 40, text: () => 'Everyone wants to move here! Zone more homes before they settle for Portugal. 🏠' },
  { id: 'broke', when: (s) => s.money < 1500 && !s.cheats, text: () => 'The treasury is emptier than a Moscow supermarket in \'91. Careful with spending, darling.' },
  { id: 'playground', when: (s, F) => s.stats.pop > 150 && F.count('playground') === 0, text: () => 'This country needs a playground. For… research purposes. 🛝 (Leisure menu)' },
  { id: 'kinder', when: (s, F) => F.kids().length > 0 && F.count('kindergarten') === 0, text: (s, F) => `${F.kids()[0].name} needs a kindergarten. One without a 40-page enrolment form. 🧸 (Services menu)` },
  { id: 'clinic', when: (s, F) => s.stats.pop > 400 && F.count('clinic') === 0 && F.count('hospital') === 0, text: () => 'No clinic yet? Babushka\'s mustard plasters only go so far. 🩺' },
  { id: 'park', when: (s, F) => F.kids().length > 0 && F.count('family_park') === 0, text: (s, F) => `A park with ${F.kids()[0].name}'s name on it would be very sweet. Just saying. 🎠` },
];
export const GENERIC_TIPS = [
  'Denmark has 25% VAT and calls it hygge. Here we call it robbery, darling.',
  'I told my mother we live in a country with single-digit taxes. She crossed herself twice.',
  'Copenhagen called. They want to know how we build things without a 400-page permit.',
  'Brussels sent us 300 pages on the correct curvature of bananas. I used them to level the dining table.',
  'A nation is like borscht: it needs time, good ingredients and absolutely no bureaucrats.',
  'My babushka survived three five-year plans. You can survive one budget deficit.',
  'Every tax cut is a little love letter to our future children. 💌',
  'If you zone one more factory next to our bedroom, I am moving to Rio.',
  'Bangkok has better street food than us. For now. Build more shops, darling.',
  'Washington wants to "partner" with us. I checked: it means paperwork.',
  'In Russia we say "trust, but verify". I verified. The roads are lovely. Keep going.',
  'Nobody in this country has filled in a form in weeks. I think this is what happiness is.',
  'I put a Matryoshka in your office. Inside is a smaller Matryoshka. Inside that: the budget.',
  'Remember to eat something today that is not coffee and geopolitics. ❤️',
];
export const LOVE_LOW = [
  'You\'ve been staring at zoning maps all week. I could be a zoning map. Just saying.',
  'Date night? You remember those? Candles, food, no talk of tariffs?',
  'You named a road after yourself. And a bridge. And a holiday. Still waiting for the "Angelina Boulevard", darling.',
  'I made pelmeni. You were in a cabinet meeting. The cat ate the pelmeni. The cat is now Minister of Romance.',
  'My mother asked if you are still alive. I said "technically, he is building a nation".',
  'Even the Danish tax office writes to you more often than you talk to me. And they only want money.',
];

// pregnancy whispers at progress thresholds
export const PREG_NOTES = [
  { at: 0.25, icon: '🥭', text: 'Angelina is craving pelmeni dipped in mango sticky rice. The royal chef has resigned.' },
  { at: 0.5, icon: '🤰', text: 'Royal scan: the heir is the size of a coconut and already opposes the inheritance tax.' },
  { at: 0.75, icon: '🧶', text: 'Babushka has knitted 14 tiny hats. In a tropical country. She is not stopping.' },
  { at: 0.92, icon: '🧳', text: 'Angelina packed the hospital bag. Twice. Any day now, Mr President.' },
];

// Cute kid events (after the heir is born). `min` = minimum age (days) of the featured kid.
// text/choices receive (k = kid, F). choice.apply returns a short toast string.
export const KID_EVENTS = [
  { id: 'sleepless', min: 15, max: 300, icon: '🍼', title: (k) => 'Sleepless in the Republic',
    text: (k) => `${k.name} has discovered that 3 a.m. is the perfect time for a state address. Loudly. The cabinet meets in pyjamas.`,
    choices: [
      { icon: '🌙', label: 'Take the night shift yourself', sub: '💞 +8 love · leaders change diapers too', apply: (F) => { F.love(8); return 'You sang Danish lullabies until sunrise. Angelina slept 9 hours and calls you a hero.'; } },
      { icon: '🏛️', label: 'Create a Ministry of Diapers', sub: '₳500 · 😊 +2 happiness · 🗽 −1 freedom (a ministry, August?!)', cost: 500, apply: (F) => { F.mod('fam_k_diapers', { happiness: 2, freedom: -1 }, 120); return 'The Ministry of Diapers has 3 employees and a logo. Libertarians everywhere are disappointed.'; } },
    ] },
  { id: 'bedtime', min: 90, icon: '📚', title: (k) => 'Bedtime Story Diplomacy',
    text: (k) => `${k.name} wants a bedtime story. Both grandmothers have strong opinions about which one.`,
    choices: [
      { icon: '🧜‍♀️', flag: 'dk', label: 'H.C. Andersen — The Little Mermaid', sub: '😊 +1 happiness forever', apply: (F) => { F.mod('fam_k_story', { happiness: 1 }); return 'Danish classic. Slightly traumatic ending. Very authentic.'; } },
      { icon: '🧙‍♀️', flag: 'ru', label: 'Baba Yaga and her chicken-leg hut', sub: '🛡️ +5 defense (the kid is fearless now)', apply: (F) => { F.mod('fam_k_story', { defense: 5 }); return 'Nothing scares this child anymore. Not even tax inspectors.'; } },
      { icon: '📕', label: 'Atlas Shrugged (picture-book edition)', sub: '🗽 +1 freedom forever', apply: (F) => { F.mod('fam_k_story', { freedom: 1 }); return 'Out like a light by page 3. As intended.'; } },
    ] },
  { id: 'firstword', min: 220, icon: '🗣️', title: (k) => `${k.name}'s First Word`,
    text: (k) => 'The whole Residence holds its breath. Little lips move. The national news is live. And the first word is…',
    choices: [
      { icon: '🗽', label: '"Svoboda!" (Russian for freedom)', sub: '🗽 +1 freedom forever', apply: (F, k) => { F.mod('fam_k_word', { freedom: 1 }); return `${k.name} said "Svoboda!" — Angelina cried, August cried, the news anchor cried.`; } },
      { icon: '👩', label: '"Mama"', sub: '💞 +10 love', apply: (F) => { F.love(10); return 'Angelina has won the most important election of her life.'; } },
      { icon: '🕯️', label: '"Hygge"', sub: '😊 +1 happiness forever', apply: (F) => { F.mod('fam_k_word', { happiness: 1 }); return 'The Danish side of the family is insufferable about it now.'; } },
      { icon: '🪙', label: '"Tax-free!"', sub: '🏠 +3 R-demand forever', apply: (F) => { F.mod('fam_k_word', { rDemand: 3 }); return 'The clip went viral in 40 high-tax countries. Applications are pouring in.'; } },
    ] },
  { id: 'grandmas', min: 60, icon: '👵', title: () => 'Both Grandmothers Arrive. At Once.',
    text: (k) => `Babushka flew in from Russia with a suitcase of pirozhki. Farmor flew in from Denmark with a suitcase of rye bread. They are both holding ${k.name}. Neither is letting go.`,
    choices: [
      { icon: '🥟', flag: 'ru', label: 'Side with Babushka', sub: '💞 +8 love · 😊 +2 happiness (3 months)', apply: (F) => { F.love(8); F.mod('fam_k_grand', { happiness: 2 }, 90); return 'Angelina is delighted. Farmor is "not upset". She is upset.'; } },
      { icon: '🥪', flag: 'dk', label: 'Side with Farmor', sub: '😊 +3 happiness (3 months) · 💞 −3 love', apply: (F) => { F.love(-3); F.mod('fam_k_grand', { happiness: 3 }, 90); return 'Smørrebrød diplomacy wins. Angelina will remember this.'; } },
      { icon: '🍜', flag: 'th', label: 'Order Thai takeaway for everyone', sub: '😊 +4 happiness (3 months) · peace in our time', apply: (F) => { F.mod('fam_k_grand', { happiness: 4 }, 90); return 'Pad thai achieved what 70 years of diplomacy could not. Both grannies ask for the recipe.'; } },
    ] },
  { id: 'flag', min: 300, icon: '🖍️', title: (k) => `${k.name} Drew a New Flag`, special: 'flag',
    text: (k) => `${k.name} spent all morning on this masterpiece (and partly on the wall). It is titled "Our Contree". The family is in it. So is the sun.`,
    choices: [
      { icon: '🏳️', label: 'Adopt it as the national flag!', sub: '😊 +3 happiness (1 year) · the HUD flag changes', apply: (F, k) => { F.adoptKidFlag(k); F.mod('fam_k_flag', { happiness: 3 }, 360); return `By decree of ${k.name}, aged ${F.ageYears(k)}: the Republic has a new flag. Vexillologists are weeping (happily).`; } },
      { icon: '🖼️', label: 'Frame it in the Residence', sub: '💞 +5 love', apply: (F) => { F.love(5); return 'It now hangs next to the Constitution. Honestly, it\'s more readable.'; } },
    ] },
  { id: 'muaythai', min: 420, icon: '🥊', title: (k) => `Little ${k.name} Wants a Muay Thai Gym`,
    text: (k) => `${k.name} watched one Friday-night fight and has been practising elbows on the palace furniture. Demands: a gym, tiny gloves, and a nickname.`,
    choices: [
      { icon: '🥊', flag: 'th', label: 'Build the Junior Muay Thai Gym', sub: '₳1,200 · 😊 +1 happiness · 📸 +8 tourism forever', cost: 1200, apply: (F, k) => { F.mod('fam_k_gym', { happiness: 1, tourism: 8 }); return `"${k.name} the Little Tiger" is now undefeated against cushions.`; } },
      { icon: '🩰', flag: 'ru', label: 'Ballet instead (Angelina\'s idea)', sub: '💞 +6 love · 😊 +1 happiness forever', apply: (F) => { F.love(6); F.mod('fam_k_gym', { happiness: 1 }); return 'Bolshoi-level pliés. Also, secretly, some Muay Thai elbows.'; } },
    ] },
  { id: 'lemonade', min: 560, icon: '🍋', title: (k) => 'Unlicensed Lemonade Stand',
    text: (k) => `${k.name} opened a lemonade stand outside the Residence. Price: ₳1. A junior clerk arrives: "Where is your trading permit, form B-27?"`,
    choices: [
      { icon: '🗽', label: 'Abolish form B-27. And the clerk\'s job.', sub: '🗽 +2 freedom · 🏬 +4 C-demand forever', apply: (F, k) => { F.mod('fam_k_lemon', { freedom: 2, cDemand: 4 }); return `${k.name}'s first act of deregulation. The clerk now runs a very successful lemonade franchise.`; } },
      { icon: '🧾', label: 'Pay the ₳5 fee as a life lesson', sub: '₳5 · 💞 +3 love', cost: 5, apply: (F, k) => { F.love(3); return `${k.name} paid ₳5 and now understands taxation. ${k.name} is now a libertarian.`; } },
    ] },
  { id: 'snow', min: 640, icon: '❄️', title: (k) => '"Papa, What Is Snow?"',
    text: (k) => `Born in the tropics, ${k.name} has never seen snow. The Danish AND Russian sides of the family consider this a national emergency.`,
    choices: [
      { icon: '✈️', flag: 'dk', label: 'Christmas in Copenhagen', sub: '₳1,000 · 💞 +8 love · 😊 +2 happiness (2 months)', cost: 1000, apply: (F, k) => { F.love(8); F.mod('fam_k_snow', { happiness: 2 }, 60); return `${k.name} saw snow, ate æbleskiver and asked why everything costs 25% more. Good question.`; } },
      { icon: '⛷️', label: 'Build an indoor ski dome', sub: '₳3,000 · 📸 +20 tourism forever', cost: 3000, apply: (F) => { F.mod('fam_k_snow', { tourism: 20 }); return 'The only ski slope within 2,000 km. Tourists from Bangkok are queueing.'; } },
      { icon: '🧊', label: 'Open the freezer and say "like this, but bigger"', sub: 'free', apply: () => 'Peak parenting efficiency. The child seems satisfied.' },
    ] },
  { id: 'samba', min: 480, icon: '💃', title: (k) => `${k.name} Discovered Samba`,
    text: (k) => `${k.name} found a Rio carnival video and has been dancing for six hours straight. The security detail is exhausted.`,
    choices: [
      { icon: '🥁', flag: 'br', label: 'Declare "Samba Saturday"', sub: '😊 +2 happiness · 📸 +10 tourism forever', apply: (F) => { F.mod('fam_k_samba', { happiness: 2, tourism: 10 }); return 'Every Saturday the whole nation dances. Productivity: down. Vibes: immaculate.'; } },
      { icon: '🎻', flag: 'ru', label: 'Teach "Kalinka" instead', sub: '💞 +5 love', apply: (F) => { F.love(5); return 'Kalinka-samba fusion is born. It is honestly incredible.'; } },
    ] },
  { id: 'pet', min: 800, icon: '🐾', title: (k) => `${k.name} Wants a Pet`,
    text: (k) => `${k.name} has drafted a 3-page petition (in crayon) demanding a pet. It has more signatures than most EU directives.`,
    choices: [
      { icon: '🐘', flag: 'th', label: 'A baby elephant (Thai-style)', sub: '₳2,000 · 📸 +15 tourism forever', cost: 2000, apply: (F, k) => { F.mod('fam_k_pet', { tourism: 15 }); return `${k.name} named the elephant "Libertarian". Tourists queue for selfies.`; } },
      { icon: '🐈', flag: 'ru', label: 'A Russian Blue cat', sub: '💞 +6 love · 😊 +1 happiness forever', apply: (F) => { F.love(6); F.mod('fam_k_pet', { happiness: 1 }); return 'The cat immediately took the best chair in the cabinet room. Respect.'; } },
      { icon: '🧱', flag: 'dk', label: 'A Lego dog (no walking required)', sub: 'free · 🏬 +2 C-demand (toy shops boom)', apply: (F) => { F.mod('fam_k_pet', { cDemand: 2 }); return 'Zero vet bills. Maximum Danish efficiency.'; } },
    ] },
  { id: 'piggybank', min: 900, icon: '🐷', title: (k) => 'The Piggy Bank Question',
    text: (k) => `${k.name} noticed that ₳10 buys fewer sweets than last year and demands an explanation from the head of state.`,
    choices: [
      { icon: '₿', label: 'Explain sound money with a toy ledger', sub: '🗽 +1 freedom forever', apply: (F, k) => { F.mod('fam_k_piggy', { freedom: 1 }); return `${k.name} now refers to the neighbour kid's pocket money as "fiat".`; } },
      { icon: '🍭', label: 'Just buy more sweets', sub: '😊 +1 happiness (2 months)', apply: (F) => { F.mod('fam_k_piggy', { happiness: 1 }, 60); return 'Crisis averted. Monetary policy postponed until after dessert.'; } },
    ] },
  { id: 'geography', min: 1000, icon: '🌍', title: (k) => `${k.name}, Geopolitics Prodigy`,
    text: (k) => `${k.name} memorised every capital on Earth and ranked them by tax rate. Copenhagen came near the bottom. Farfar is "not offended". Washington, Brussels and Moscow are now asking for tutoring.`,
    choices: [
      { icon: '🗺️', label: 'Found the Junior Geopolitics Club', sub: '₳800 · 🗽 +1 freedom · 🏠 +3 R-demand forever', cost: 800, apply: (F) => { F.mod('fam_k_geo', { freedom: 1, rDemand: 3 }); return 'First club motion: "Borders are lines, taxes are choices." Passed unanimously.'; } },
      { icon: '✈️', flag: 'th', label: 'Family trip to Bangkok to see it live', sub: '₳1,500 · 💞 +8 love · 😊 +2 happiness (3 months)', cost: 1500, apply: (F, k) => { F.love(8); F.mod('fam_k_geo', { happiness: 2 }, 90); return `${k.name} rated the Grand Palace "almost as nice as ours". Tuk-tuk drivers were charmed.`; } },
    ] },
  { id: 'firstday', min: 700, icon: '🎒', title: (k) => `${k.name}'s First Day of Kindergarten`, special: 'kinder',
    text: (k, F) => F.count('kindergarten') > 0
      ? `Tiny backpack, tiny shoes, huge speech prepared: "Hello, I am ${k.name} and I do not consent to nap time."`
      : `${k.name} is ready for kindergarten. The Republic, however, does not have one. Awkward.`,
    choices: [
      { icon: '🎒', label: 'Walk them to the gate together', sub: '💞 +6 love · 😊 +2 happiness (6 months)', needs: 'kindergarten', apply: (F) => { F.love(6); F.mod('fam_k_school', { happiness: 2 }, 180); return 'Angelina cried. August "had something in his eye". Very statesmanlike.'; } },
      { icon: '🧸', label: 'Build a kindergarten now', sub: 'opens the build tool', needsNot: 'kindergarten', apply: (F) => { F.buildTool('kindergarten'); return 'Pick a nice spot — close to the Residence, far from the Bitcoin mine.'; } },
      { icon: '🏡', label: 'Homeschool: "Austrian economics for toddlers"', sub: '🗽 +1 freedom forever', apply: (F) => { F.mod('fam_k_school', { freedom: 1 }); return 'Lesson one: "Why is your piggy bank worth less every year?" Lesson two: nap.'; } },
    ] },
];
