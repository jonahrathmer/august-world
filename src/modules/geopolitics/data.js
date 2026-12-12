// Geopolitics data: countries, locations, cables, flavour text.
// Pure data + tiny helpers. No DOM, no THREE.

// Where the player's nation sits on the world map (state.nation.location)
export const LOCATIONS = {
  thailand: { lat: 7.6, lon: 96.4, label: 'Andaman Sea' },
  brazil: { lat: -4.2, lon: -31.5, label: 'South Atlantic' },
  mediterranean: { lat: 35.2, lon: 18.6, label: 'Ionian Sea' },
  caribbean: { lat: 15.2, lon: -68.5, label: 'Caribbean Sea' },
  pacific: { lat: -16.5, lon: -149.0, label: 'South Pacific' },
  baltic: { lat: 56.6, lon: 19.6, label: 'Baltic Sea' },
};
export function locationOf(state) {
  return LOCATIONS[state?.nation?.location] || LOCATIONS.thailand;
}

const EU_MEMBERS = ['France', 'Germany', 'Italy', 'Spain', 'Portugal', 'Netherlands', 'Belgium', 'Luxembourg', 'Ireland', 'Austria', 'Poland', 'Czechia', 'Slovakia', 'Hungary', 'Slovenia', 'Croatia', 'Romania', 'Bulgaria', 'Greece', 'Cyprus', 'Sweden', 'Finland', 'Estonia', 'Latvia', 'Lithuania'];

// power: military 0..100 · econ: economy 0..100 · tax: top income tax % · base: starting relation
// trade: base monthly trade income (₳) · recog: relation needed for recognition
export const COUNTRIES = [
  {
    id: 'dk', name: 'Denmark', long: 'Kingdom of Denmark', capital: 'Copenhagen', lat: 55.68, lon: 12.57, atlas: ['Denmark'],
    power: 18, econ: 38, tax: 56, base: 30, trade: 420, recog: 40,
    stance: 'Nostalgic homeland · mildly offended',
    bio: 'Where August grew up. Hygge, rye bread, cycling in sideways rain, and a tax office that still has his file open. Proud of him. Also a little hurt.',
    lines: {
      good: ['“Kom hjem til jul, August. Mor has made risalamande.”', '“We are not crying, it is just the wind off Øresund.”', '“Proud of you. The Tax Agency is too, in its own way.”'],
      mid: ['“You know, 56% is basically a subscription to happiness.”', '“The Danish Tax Agency would like a word. Several, actually.”'],
      bad: ['“We have re-classified you as a ‘tax tourist’.”', '“The Little Mermaid has turned her back on you. Literally.”'],
    },
    gifts: ['a wheel of Danish blue cheese', 'a LEGO model of your capital', 'a crate of Carlsberg (alcohol-free, for diplomacy)', 'a thank-you card for the free education'],
    tweets: ['Denmark: where the government takes 56% and calls it “hygge”. 🕯️', 'Miss you, Denmark. Not your tax rate though. 💸', 'Copenhagen asked me to come home. I asked Copenhagen for a refund.'],
  },
  {
    id: 'ru', name: 'Russia', long: 'Russian Federation', capital: 'Moscow', lat: 55.75, lon: 37.62, atlas: ['Russia'],
    power: 86, econ: 32, tax: 15, base: 25, trade: 520, recog: 38, rivals: ['us', 'eu', 'uk'],
    stance: 'Family roots · bear hugs, firm ones',
    bio: 'August’s other half — and Angelina’s homeland. Babushka’s pelmeni, winters that build character, and paperwork that builds even more character. Flat tax, complicated everything else.',
    lines: {
      good: ['“Angelina’s babushka sends pelmeni. 400 of them. Do not argue.”', '“Comrade August! We are proud of the Russian half.”', '“Na zdorovye to the freest island on Earth!”'],
      mid: ['“Interesting little country you have. Very… independent.”', '“Your paperwork is suspiciously short. We are watching.”'],
      bad: ['“Angelina’s babushka is disappointed. That is worse than sanctions.”', '“Our admirals have started looking at maps of your beaches.”'],
    },
    gifts: ['a matryoshka of August (7 layers of freedom)', 'Angelina’s family borscht recipe', 'a fur ushanka in national gold', 'a samovar for the August Residence'],
    tweets: ['Moscow, I love your ballet, your borscht and my Angelina. Not your forms in triplicate. 📄📄📄', 'Russian winter vs. my tropical beach. No contest. 🏖️', 'Dear Moscow: a flat tax is nice. A zero tax is nicer. 😎'],
  },
  {
    id: 'th', name: 'Thailand', long: 'Kingdom of Thailand', capital: 'Bangkok', lat: 13.75, lon: 100.5, atlas: ['Thailand'],
    power: 28, econ: 30, tax: 35, base: 30, trade: 380, recog: 30,
    stance: 'Land of smiles · August’s happy place',
    bio: 'Mango sticky rice, Muay Thai, island sunsets, and the eternal visa run. One of August’s favourite places on Earth.',
    lines: {
      good: ['“Sawasdee krub, August! Your visa run is now officially a state visit.”', '“Same same, but freer!”', '“Mango sticky rice for life. Signed and stamped.”'],
      mid: ['“Mai pen rai… but please fill in form TM.30 again.”', '“Nice island. Has it considered more 7-Elevens?”'],
      bad: ['“Your tourists no longer get the farang discount.”', '“The tuk-tuk drivers have been informed.”'],
    },
    gifts: ['10,000 portions of mango sticky rice', 'golden Muay Thai gloves', 'a rescue elephant sanctuary donation', 'a lifetime supply of Thai red curry paste'],
    tweets: ['Thailand, why does a visa run need 3 forms, 2 photos and a full moon? 🌕', 'Bangkok traffic is so slow my tuk-tuk applied for residency. 🛺', 'Dear Thailand: I love you, but TM.30 is a crime against freedom.'],
  },
  {
    id: 'br', name: 'Brazil', long: 'Federative Republic of Brazil', capital: 'Brasília', lat: -15.8, lon: -47.9, atlas: ['Brazil'],
    power: 34, econ: 42, tax: 28, base: 25, trade: 460, recog: 30,
    stance: 'Samba energy · byzantine taxes',
    bio: 'Beaches, football, açaí and the warmest people on Earth — wrapped in the most complicated tax code ever written. August loves it anyway.',
    lines: {
      good: ['“Tudo bem, August! Carnival is cancelled until you visit.”', '“Joga bonito — your economy plays beautiful football.”', '“Açaí bowls on us. Forever.”'],
      mid: ['“Please fill in our 3,000-page tax form. Bring snacks.”', '“We like your beaches. Ours are bigger, though.”'],
      bad: ['“We have stopped sending you samba.”', '“Our football team will remember this.”'],
    },
    gifts: ['a signed football jersey', 'a ton of açaí', 'a Carnival float shaped like your capital', 'Copacabana sand (enough for one beach towel)'],
    tweets: ['Brazil: world-class beaches, world-record tax code. 3,000 pages of samba. 💃📚', 'Dear Brasília, a tax form shouldn’t need a sequel. 📖', 'I asked a Brazilian accountant how long my return would take. He said “next Carnival”. 🎭'],
  },
  {
    id: 'us', name: 'United States', long: 'United States of America', capital: 'Washington', lat: 38.9, lon: -77.04, atlas: ['United States of America'],
    power: 100, econ: 100, tax: 37, base: 8, trade: 900, recog: 50, rivals: ['cn', 'ru'],
    stance: 'Superpower · taxes you even on Mars',
    bio: 'Freedom™, burgers, 800 overseas bases and the only tax agency that follows you to the Moon. Respects strength, rewards friendship, invoices everyone.',
    lines: {
      good: ['“Washington salutes the freest little country on Earth. 🦅”', '“You’re basically Texas with better beaches.”', '“The Pentagon would love to park a carrier near you. As friends.”'],
      mid: ['“We noticed your island. We notice all islands.”', '“FATCA would like to know your location.”'],
      bad: ['“A carrier group is ‘just passing by’. Indefinitely.”', '“Your name has been added to a very long spreadsheet.”'],
    },
    gifts: ['a bald eagle (on loan)', 'a lifetime supply of freedom fries', 'a signed copy of the Bill of Rights (replica)', 'a Texas-sized barbecue grill'],
    tweets: ['USA: land of the free* (*terms, conditions & IRS apply — even on Mars). 🦅', 'Washington just taxed my vacation photos. 📸💸', 'The IRS found my island before Google Maps did. 🗺️'],
  },
  {
    id: 'eu', name: 'European Union', long: 'European Union', capital: 'Brussels', lat: 50.85, lon: 4.35, atlas: EU_MEMBERS,
    power: 62, econ: 90, tax: 50, base: 0, trade: 850, recog: 55, rivals: ['ru'],
    stance: 'Regulatory superpower · loves forms',
    bio: '27 countries, 24 languages, one Ever Closer Union and approximately 4 million pages of regulation. Exports cheese, wine and cookie banners.',
    lines: {
      good: ['“The Commission welcomes you. Please accept all cookies.”', '“A committee has formed to admire you. It meets Tuesdays.”'],
      mid: ['“Your bananas are insufficiently straight. A directive follows.”', '“Please complete form EU-27/B in all 24 official languages.”'],
      bad: ['“Brussels has opened 14 investigations. Into your vibes.”', '“You have been fined for excessive freedom.”'],
    },
    gifts: ['a perfectly straight banana', 'a wheel of 27 cheeses', 'a USB-C charger (mandatory)', 'a hand-written cookie banner'],
    tweets: ['Brussels just regulated the curvature of my patience. 🍌', 'EU: Accept all cookies ✅ Accept all taxes ✅ Accept all forms ✅ Freedom ❌', 'Funny how the EU can standardise chargers but not common sense. 🔌'],
  },
  {
    id: 'uk', name: 'United Kingdom', long: 'United Kingdom', capital: 'London', lat: 51.5, lon: -0.12, atlas: ['United Kingdom'],
    power: 54, econ: 58, tax: 45, base: 12, trade: 560, recog: 45,
    stance: 'Tea, queues & dry wit',
    bio: 'Left the EU, kept the drizzle. Excellent at queueing, sarcasm and naval history. Secretly jealous of your weather.',
    lines: {
      good: ['“Jolly good show, old chap. Tea at four?”', '“Rule, Augustia! Augustia rules the waves!”'],
      mid: ['“We had an empire once, you know. Bigger than your island.”', '“Mustn’t grumble. Well, maybe a little.”'],
      bad: ['“We are terribly disappointed. Which is British for furious.”', '“The Royal Navy has been told to ‘pop over’.”'],
    },
    gifts: ['a crate of Earl Grey', 'a corgi-shaped teapot', 'a red phone box for the capital', 'an umbrella (you won’t need it)'],
    tweets: ['UK: you left the EU, now leave my DMs. ☕', 'Britain invented queueing. I invented a 3-minute company registration. 🇬🇧⏱️', 'Dear London, it’s sunny here. That’s it. That’s the tweet. ☀️'],
  },
  {
    id: 'cn', name: 'China', long: 'People’s Republic of China', capital: 'Beijing', lat: 39.9, lon: 116.4, atlas: ['China'],
    power: 92, econ: 92, tax: 45, base: 0, trade: 820, recog: 60, rivals: ['us', 'jp', 'in'],
    stance: 'Builder of ports · collector of IOUs',
    bio: 'The world’s factory. Will build you a port in 9 days. The fine print is longer than the port.',
    lines: {
      good: ['“A 5-year plan has been made for our friendship. It is very detailed.”', '“We built you a bridge. You didn’t ask, but you’re welcome.”'],
      mid: ['“Your internet is very… open. Interesting choice.”', '“We have studied your island. Lovely port potential.”'],
      bad: ['“Your app has been banned from our app stores. All 1.4 billion of them.”', '“Fishing fleets have discovered your waters.”'],
    },
    gifts: ['a panda (rental agreement attached)', 'a high-speed train set', 'a silk flag of your nation', 'a crate of Pu’er tea aged 30 years'],
    tweets: ['Beijing’s firewall is impressive. Mine is called “freedom”. 🔥🧱', 'China built a port in 9 days. My company registration takes 9 minutes. 🏁', 'Dear Beijing: social credit score? We only do Bitcoin credit. ₿'],
  },
  {
    id: 'ch', name: 'Switzerland', long: 'Swiss Confederation', capital: 'Bern', lat: 46.95, lon: 7.45, atlas: ['Switzerland'],
    power: 14, econ: 52, tax: 40, base: 18, trade: 480, recog: 32,
    stance: 'Neutral · discreet · punctual',
    bio: 'Mountains, chocolate, direct democracy and very quiet bank vaults. Neutral on everything except cheese quality.',
    lines: {
      good: ['“Grüezi! Your account has been opened. Nobody will know.”', '“We have held a referendum. 63% of us like you.”'],
      mid: ['“We are neutral about you. Very, very neutral.”', '“Your clocks are 0.4 seconds late.”'],
      bad: ['“We remain neutral. Coldly neutral.”', '“Your fondue privileges have been suspended.”'],
    },
    gifts: ['a cuckoo clock that tweets', 'a gold bar (Swiss-certified)', 'a Swiss Army knife with a tax-exemption tool', '100 kg of chocolate'],
    tweets: ['Switzerland: neutral on everything except cheese pricing. 🧀', 'The Swiss held a referendum on my tweet. It passed. 🗳️', 'Bern, your cantons compete on tax. Respect. 🫡'],
  },
  {
    id: 'sg', name: 'Singapore', long: 'Republic of Singapore', capital: 'Singapore', lat: 1.35, lon: 103.82, atlas: [],
    power: 20, econ: 45, tax: 24, base: 18, trade: 520, recog: 35,
    stance: 'Efficient · spotless · gum-free',
    bio: 'A tiny island that became a giant. Low taxes, high standards, and strong opinions about chewing gum. A role model — mostly.',
    lines: {
      good: ['“Your efficiency is almost Singaporean. Highest compliment.”', '“Lah, you very power one.”'],
      mid: ['“Please do not chew gum near our diplomats.”', '“Your streets: 87% clean. Room for improvement.”'],
      bad: ['“You have been fined S$500. For vibes.”', '“Our hawker centres no longer serve your citizens.”'],
    },
    gifts: ['a hawker-centre chilli crab feast', 'an orchid named after August', 'a very clean broom', 'a Singapore Sling recipe'],
    tweets: ['Singapore fined me for *thinking* about chewing gum. 🫢', 'Singapore: freedom to do business, not to chew. 🍬🚫', 'Dear Singapore, you’re the second-best island. 🥈'],
  },
  {
    id: 'ae', name: 'UAE', long: 'United Arab Emirates', capital: 'Abu Dhabi', lat: 24.45, lon: 54.38, atlas: ['United Arab Emirates'],
    power: 30, econ: 46, tax: 0, base: 20, trade: 560, recog: 30,
    stance: 'Zero tax · infinite ambition',
    bio: 'Built skyscrapers in the desert, ski slopes in malls and a tax rate of zero. Your friendly rival for the title of Freest Wallet on Earth.',
    lines: {
      good: ['“Habibi! Zero tax brothers forever.”', '“We will build a 1 km tower in your honour. Next week.”'],
      mid: ['“Cute skyline. Have you tried adding a 900-metre tower?”', '“Our golden visa is shinier than yours.”'],
      bad: ['“We are building a bigger island. Shaped like your defeat.”', '“Your citizens are no longer allowed in our indoor ski slope.”'],
    },
    gifts: ['a gold-plated Lamborghini', 'a falcon with a passport', 'a mall with a ski slope (model)', 'a lifetime supply of dates'],
    tweets: ['Dubai built an indoor ski slope. We built a tax-free beach. Your move. 🏂🏖️', 'Abu Dhabi: zero tax. Us: zero tax AND zero traffic. 😏', 'Dear UAE, your tallest building is impressive. Our lowest tax is too. 🏙️'],
  },
  {
    id: 'sv', name: 'El Salvador', long: 'Republic of El Salvador', capital: 'San Salvador', lat: 13.7, lon: -89.2, atlas: ['El Salvador'],
    power: 7, econ: 12, tax: 30, base: 40, trade: 220, recog: 12,
    stance: 'Bitcoin bro · first to say hello',
    bio: 'The first nation to make Bitcoin legal tender, surfing at El Zonte and volcano-powered mining. Your earliest, loudest fan.',
    lines: {
      good: ['“HODL the line, hermano! 🧡”', '“Stack sats, not taxes!”', '“Our volcano mines Bitcoin for your freedom.”'],
      mid: ['“Bro. You haven’t bought the dip yet?”', '“Lightning payment pending… ⚡”'],
      bad: ['“You sold your sats? Unforgivable.”', '“We’ve muted you on Nostr.”'],
    },
    gifts: ['a cold wallet with 0.21 BTC', 'a surfboard from El Zonte', 'a volcano-mined Bitcoin', 'a laser-eyes profile pic'],
    tweets: ['El Salvador, buy the dip they said. I am the dip now. 📉', 'Volcano Bitcoin hits different. 🌋₿', 'Dear San Salvador: we were laser-eyed before it was cool. 👀'],
  },
  {
    id: 'ar', name: 'Argentina', long: 'Argentine Republic', capital: 'Buenos Aires', lat: -34.6, lon: -58.38, atlas: ['Argentina'],
    power: 18, econ: 26, tax: 35, base: 28, trade: 300, recog: 22,
    stance: 'Chainsaw reformers · steak diplomacy',
    bio: 'Tango, steak, Malbec and a sudden, passionate love for abolishing ministries. Learning freedom the fast way.',
    lines: {
      good: ['“¡Viva la libertad, carajo!”', '“We abolished three ministries in your honour.”', '“Asado this Sunday. Bring the chainsaw.”'],
      mid: ['“We have inflation. You have inspiration.”', '“Your peso… sorry, your ₳ looks stable. Teach us.”'],
      bad: ['“The tango is off.”', '“No more Malbec for you.”'],
    },
    gifts: ['a golden chainsaw (symbolic)', 'a full asado for 500', 'a crate of Malbec', 'tango lessons for August & Angelina'],
    tweets: ['Argentina’s inflation is so high the chainsaw needs a raise. 🪚', 'Buenos Aires, love the steak, hate the exchange rate tables. 🥩', 'Argentina: 9 different exchange rates. Us: one coin. ₳'],
  },
  {
    id: 'jp', name: 'Japan', long: 'Japan', capital: 'Tokyo', lat: 35.68, lon: 139.69, atlas: ['Japan'],
    power: 42, econ: 72, tax: 55, base: 16, trade: 620, recog: 40, rivals: ['cn'],
    stance: 'Polite · punctual · fax-powered',
    bio: 'Bullet trains, bento, perfect manners — and government offices that still run on fax machines and hanko stamps.',
    lines: {
      good: ['“Your nation is very kawaii. Respectfully.”', '“We bow 45 degrees to your growth rate.”'],
      mid: ['“Please send your proposal by fax.”', '“Your trains were 4 seconds late. We are concerned.”'],
      bad: ['“A strongly-worded fax has been sent.”', '“We have stopped bowing.”'],
    },
    gifts: ['a bonsai tree aged 300 years', 'a hanko stamp reading “FREEDOM”', 'a bullet-train model', 'a Wagyu beef feast'],
    tweets: ['Japan: bullet trains on time to the second, tax forms by fax. 📠', 'Tokyo, love your efficiency. Now do it to your 55% tax rate. 🚄', 'I sent Japan an email. They replied by fax. 📠'],
  },
  {
    id: 'in', name: 'India', long: 'Republic of India', capital: 'New Delhi', lat: 28.61, lon: 77.21, atlas: ['India'],
    power: 64, econ: 64, tax: 39, base: 12, trade: 560, recog: 36, rivals: ['cn'],
    stance: 'Rising giant · coding genius',
    bio: 'Brilliant engineers, booming startups, cricket fever and paperwork so elaborate it has its own festival.',
    lines: {
      good: ['“Namaste, August! Our coders would love to move in.”', '“Your growth rate is very good. Almost Indian.”'],
      mid: ['“Please attach form 27-B, photocopied, attested, in triplicate.”', '“Cricket? No? A pity.”'],
      bad: ['“Your visa application is now in a queue. Since 2019.”', '“We have stopped sending you biryani.”'],
    },
    gifts: ['a cricket bat signed by a legend', 'a mountain of biryani', 'a Bollywood dance troupe', '10,000 cups of chai'],
    tweets: ['India, I applied for a visa in 2019. My file is now a national monument. 🏛️', 'New Delhi, your coders are geniuses. Your forms are labyrinths. 🌀', 'India: please attest this tweet in triplicate. 📄'],
  },
  {
    id: 'au', name: 'Australia', long: 'Commonwealth of Australia', capital: 'Canberra', lat: -35.28, lon: 149.13, atlas: ['Australia'],
    power: 38, econ: 48, tax: 45, base: 14, trade: 500, recog: 40,
    stance: 'Laid-back · secretly very strict',
    bio: 'Surf, barbecues and wildlife that wants to kill you. Also a lot of rules about where you may and may not have a barbie.',
    lines: {
      good: ['“G’day mate! Throw another shrimp on the barbie for August.”', '“No worries, legend.”'],
      mid: ['“Your beaches are alright. Bit small.”', '“Is that a permit for that barbecue, mate?”'],
      bad: ['“Strewth. You’ve upset us, mate.”', '“We’re sending a very angry kangaroo.”'],
    },
    gifts: ['a jar of Vegemite (good luck)', 'a surfboard from Bondi', 'a koala (cuddly, sleepy)', 'a slab of beer for the parliament'],
    tweets: ['Australia: everything wants to kill you, including the tax office. 🦘🐍', 'Canberra needs a permit to approve a permit. 📋', 'Dear Australia, our spiders are tax-free. And friendly. 🕷️'],
  },
];
export const COUNTRY = Object.fromEntries(COUNTRIES.map(c => [c.id, c]));

// Who claims the unowned islands near each location
export const CLAIMANTS = {
  thailand: ['th', 'in', 'cn', 'sg', 'au', 'jp'],
  brazil: ['br', 'ar', 'us', 'uk', 'eu', 'sv'],
  mediterranean: ['eu', 'uk', 'ru', 'ae', 'ch', 'us'],
  caribbean: ['us', 'uk', 'eu', 'sv', 'br', 'ar'],
  pacific: ['us', 'au', 'jp', 'cn', 'uk', 'sg'],
  baltic: ['dk', 'ru', 'eu', 'uk', 'ch', 'us'],
};

export const UN_GOAL = 10;

// Diplomatic cables. `when(ctx)` -> bool optional. options: {label, hint, fx}
// fx: {rel:{id:delta}, money, freedom, happiness, mod:{key,...modifier, days}, result}
export const CABLES = [
  {
    id: 'dk_tax2019', from: 'dk', title: 'Re: Unpaid taxes, fiscal year 2019',
    body: 'Dear Mr. August,\n\nThe Danish Tax Agency (Skattestyrelsen) notes an outstanding balance of DKK 36,412 from 2019, plus interest, plus a small fee for sending this letter, plus a fee for the fee.\n\nWe would like to remind you that Denmark gave you free healthcare, free education and a lifetime supply of rain.\n\nKind regards (mostly),\nCopenhagen',
    options: [
      { label: 'Pay it. With a smile.', fx: { money: -4850, rel: { dk: 20 }, result: 'Copenhagen is touched. Mor cried a little. Your accountant cried a lot.' } },
      { label: 'Ignore it. Freedom.', fx: { rel: { dk: -12 }, freedom: 2, result: 'The letter is placed in a drawer labelled “2019 problems”.' } },
      { label: 'Frame it on the wall of the Residence.', fx: { rel: { dk: -6 }, mod: { key: 'gp_framed_letter', happiness: 2, tourism: 12, days: 365 }, result: 'Tourists queue to see “The Letter”. It becomes your most popular museum.' } },
    ],
  },
  {
    id: 'eu_gdpr', from: 'eu', title: 'Directive 2027/412: Cookie Consent Compliance',
    body: 'To the Government of the island nation formerly known as “that place with no paperwork”,\n\nThe European Commission requires all websites in your territory to display GDPR cookie consent banners, in all 24 official EU languages, including on websites selling actual cookies.\n\nNon-compliance will result in a fine, a strongly-worded memo and a 400-page impact assessment.\n\nBrussels',
    options: [
      { label: 'Comply. Banners everywhere.', fx: { rel: { eu: 15 }, freedom: -3, mod: { key: 'gp_cookie_banners', happiness: -1, days: 180 }, result: 'Citizens click “Accept all” 40 times a day. Productivity drops 3%. Brussels is delighted.' } },
      { label: 'Refuse. Cookies are free speech.', fx: { rel: { eu: -15 }, freedom: 3, result: 'Your bakeries celebrate. Brussels forms a committee to be upset about it.' } },
      { label: 'One banner: “Cookies = freedom. Click OK.”', fx: { rel: { eu: -6 }, mod: { key: 'gp_cookie_meme', happiness: 2, days: 120 }, result: 'The banner goes viral. 12 million people click OK. Brussels is confused but technically satisfied.' } },
    ],
  },
  {
    id: 'us_fatca', from: 'us', title: 'FATCA Reporting Requirement',
    body: 'Greetings from Washington!\n\nUnder the Foreign Account Tax Compliance Act, your banks must report every account held by a U.S. person — including the guy who visited Florida once in 1998.\n\nWe’d hate for your banks to be cut off from the dollar system. That would be a real shame. Really.\n\nGod bless,\nWashington',
    options: [
      { label: 'Comply. Send the spreadsheet.', fx: { rel: { us: 15 }, freedom: -3, result: 'Washington sends a thank-you eagle. Your bankers develop a nervous twitch.' } },
      { label: 'Refuse. Privacy is a human right.', fx: { rel: { us: -18 }, freedom: 3, mod: { key: 'gp_us_exiles', rDemand: 12, days: 120 }, result: 'American expats flood in, waving tiny flags of your nation.' } },
      { label: 'Reply with a Bitcoin address.', fx: { rel: { us: -8, sv: 8 }, freedom: 1, mod: { key: 'gp_btc_reply', income: 250, days: 240 }, result: 'Washington doesn’t get the joke. El Salvador does. Bitcoin tourism spikes.' } },
    ],
  },
  {
    id: 'ru_parade', from: 'ru', title: 'Invitation: “Friendly” Naval Parade',
    body: 'Dear August,\n\nMoscow invites you to a naval parade in your honour. It will be held in your territorial waters. Do not worry, the submarines are very friendly.\n\nP.S. Angelina’s babushka asks when the grandchildren are coming. She is counting.\n\nWarmly (−30 °C),\nMoscow',
    options: [
      { label: 'Attend. Wave from the yacht.', fx: { rel: { ru: 15, us: -8, eu: -6 }, result: 'Great photos. Washington and Brussels have unfollowed you.' } },
      { label: 'Send Angelina’s borscht instead.', fx: { rel: { ru: 9 }, mod: { key: 'gp_borscht', happiness: 1, days: 90 }, result: 'Babushka approves the borscht. Diplomacy achieved through beetroot.' } },
      { label: 'Politely decline.', fx: { rel: { ru: -8, us: 5 }, result: 'Moscow sulks. Washington sends a 👍.' } },
    ],
  },
  {
    id: 'th_visa', from: 'th', title: 'Proposal: The Eternal Visa Run Treaty',
    body: 'Sawasdee krub, August!\n\nBangkok proposes a treaty: Thai citizens may visit your island visa-free; in return, your citizens may do visa runs to Thailand forever, with no form TM.30.\n\nAlso, one Muay Thai gym per district. This is non-negotiable.\n\nKhop khun krub,\nBangkok',
    options: [
      { label: 'Sign it! Sticky rice for all.', fx: { rel: { th: 15 }, mod: { key: 'gp_th_visa', tourism: 25, happiness: 1, days: null }, result: 'Thai tourists, street food carts and Muay Thai gyms arrive. Everyone is happier.' } },
      { label: 'Counter: add a mango treaty.', fx: { rel: { th: 10 }, mod: { key: 'gp_mango', happiness: 2, days: 240 }, result: 'The Mango Accords are signed. Historians call it “sweet”.' } },
      { label: 'Decline. We have our own visas.', fx: { rel: { th: -10 }, result: 'Bangkok shrugs. Mai pen rai.' } },
    ],
  },
  {
    id: 'br_carnival', from: 'br', title: 'Carnival Twinning Programme',
    body: 'Olá August!\n\nBrasília proposes twinning our Carnival with your capital. One samba school, three drum bands and 200 dancers will arrive next month. They will not leave quietly.\n\nCost: one budget for feathers.\n\nBeijos,\nBrasília',
    options: [
      { label: 'Bring the samba! (₳2,000)', fx: { money: -2000, rel: { br: 15 }, mod: { key: 'gp_carnival', happiness: 4, tourism: 20, days: 90 }, result: 'Your capital dances for 5 days straight. Productivity: zero. Happiness: infinite.' } },
      { label: 'Just send açaí.', fx: { rel: { br: 5 }, result: 'Brazil sends 40 tons of açaí. Purple smiles everywhere.' } },
      { label: 'Too loud. No thanks.', fx: { rel: { br: -10 }, result: 'Brasília is heartbroken. The drummers drum sadly.' } },
    ],
  },
  {
    id: 'cn_port', from: 'cn', title: 'Belt, Road & Your Beach',
    body: 'Respected August,\n\nBeijing offers to build a deep-water port on your island. Free of charge*.\n\n*Charges may apply. Port may contain cables. Cables may contain other cables.\n\nWith 5,000 years of patience,\nBeijing',
    options: [
      { label: 'Accept the “free” port. (+₳15,000)', fx: { money: 15000, rel: { cn: 20, us: -15, jp: -6 }, freedom: -4, mod: { key: 'gp_cn_port', iDemand: 20, days: 365 }, result: 'Cranes appear overnight. So do some very curious engineers.' } },
      { label: 'Accept, but inspect every cable.', fx: { money: 6000, rel: { cn: 4, us: -4 }, result: 'Inspectors find 14 cables, 3 of them unexplained. The port is smaller but yours.' } },
      { label: 'Decline politely.', fx: { rel: { cn: -10, us: 6 }, freedom: 1, result: 'Beijing nods. Beijing remembers.' } },
    ],
  },
  {
    id: 'uk_commonwealth', from: 'uk', title: 'An Invitation, Over Tea',
    body: 'My dear August,\n\nLondon wonders whether you might fancy joining the Commonwealth. There is tea, cricket and a rather nice summit every couple of years.\n\nNo pressure. Well, some pressure. British pressure. Very polite.\n\nCheerio,\nLondon',
    options: [
      { label: 'Join. Pass the scones.', fx: { rel: { uk: 18, au: 8, in: 5 }, mod: { key: 'gp_commonwealth', tourism: 15, defense: 10, days: null }, result: 'You receive a tiny crown emoji and a standing invitation to tea.' } },
      { label: 'Send a corgi instead.', fx: { rel: { uk: 8 }, result: 'The corgi is a hit in London. It now has more followers than you.' } },
      { label: 'Decline: we drink coffee.', fx: { rel: { uk: -8 }, result: 'London is “not upset”. London is upset.' } },
    ],
  },
  {
    id: 'ch_bank', from: 'ch', title: 'A Very Discreet Offer',
    body: 'Grüezi,\n\nBern would like to offer your national treasury a numbered account. Excellent interest, excellent chocolate, excellent silence.\n\nWe would also like to borrow your idea of zero bureaucracy. For research.\n\nNeutrally yours,\nBern',
    options: [
      { label: 'Open the account. (+₳350/mo)', fx: { rel: { ch: 12 }, mod: { key: 'gp_swiss_acct', income: 350, days: null }, result: 'Your treasury earns quiet, steady, punctual interest.' } },
      { label: 'Trade: zero bureaucracy for chocolate.', fx: { rel: { ch: 15 }, mod: { key: 'gp_chocolate', happiness: 2, days: 180 }, result: 'Swiss chocolate floods your shops. Swiss cantons start deleting forms.' } },
      { label: 'Decline. We use Bitcoin.', fx: { rel: { ch: -6, sv: 6 }, freedom: 1, result: 'Bern is neutral about it. Very neutral.' } },
    ],
  },
  {
    id: 'sv_coin', from: 'sv', title: 'Proposal: August Coin as Legal Tender',
    body: '¡Hola hermano!\n\nSan Salvador proposes making August Coin (₳) our second legal tender, next to Bitcoin. Laser eyes all round.\n\nWashington will frown. Let them frown.\n\nStay humble, stack sats,\nSan Salvador',
    options: [
      { label: 'Let’s go! 🧡 (+₳5,000)', fx: { money: 5000, rel: { sv: 20, us: -6 }, freedom: 2, result: '₳ now buys pupusas in El Salvador. Your coin is officially an international currency.' } },
      { label: 'Only via Lightning ⚡', fx: { rel: { sv: 12 }, mod: { key: 'gp_lightning', income: 200, days: null }, result: 'Instant, near-free payments between the two freest wallets on Earth.' } },
      { label: 'Not yet, we’re still building.', fx: { rel: { sv: -5 }, result: 'El Salvador says “few understand”. You are not among the few. Yet.' } },
    ],
  },
  {
    id: 'sg_gum', from: 'sg', title: 'Request: Chewing Gum Harmonisation',
    body: 'Dear August,\n\nSingapore notes that chewing gum is sold freely in your nation. This is causing anxiety among our diplomats.\n\nWe kindly request a nationwide ban. Fines for violations would also be acceptable. And appreciated.\n\nSpotlessly,\nSingapore',
    options: [
      { label: 'Ban gum. Clean streets!', fx: { rel: { sg: 14 }, freedom: -2, result: 'Your streets sparkle. Your citizens chew… their nails.' } },
      { label: 'Refuse. Chew freely!', fx: { rel: { sg: -8 }, freedom: 2, result: 'A Gum Liberation Parade is held. It is very sticky.' } },
      { label: 'Tax gum at 0% (just to annoy).', fx: { rel: { sg: -3 }, mod: { key: 'gp_gum', happiness: 1, days: 120 }, result: 'Singapore recognises the joke. Barely.' } },
    ],
  },
  {
    id: 'ae_ski', from: 'ae', title: 'An Ambitious Proposal',
    body: 'Habibi August,\n\nAbu Dhabi wishes to invest in your nation: an indoor ski slope on a tropical island. Why? Because we can. You will own 51%.\n\nWe also propose a zero-tax alliance. Zero friends, zero taxes. Wait, no — many friends, zero taxes.\n\nWith gold,\nAbu Dhabi',
    options: [
      { label: 'Build the ski slope! (+₳8,000)', fx: { money: 8000, rel: { ae: 14 }, mod: { key: 'gp_ski', tourism: 30, days: null }, result: 'Snow on a tropical island. Instagram explodes. Tourists arrive in ski boots and flip-flops.' } },
      { label: 'Zero-tax alliance only.', fx: { rel: { ae: 18, dk: -4, eu: -4 }, freedom: 1, result: 'The two zero-tax nations shake hands. Copenhagen and Brussels clutch their pearls.' } },
      { label: 'Decline, we prefer beaches.', fx: { rel: { ae: -6 }, result: 'Abu Dhabi builds a bigger beach just to make a point.' } },
    ],
  },
  {
    id: 'jp_train', from: 'jp', title: 'Technology Offer: Shinkansen',
    body: 'Dear August-san,\n\nTokyo offers bullet-train technology to your nation, on one condition: trains must never be more than 15 seconds late. Ever.\n\nPlease reply by fax.\n\nWith a 45-degree bow,\nTokyo',
    options: [
      { label: 'Accept. Punctuality is freedom.', fx: { money: -3000, rel: { jp: 16 }, mod: { key: 'gp_shinkansen', cDemand: 12, happiness: 2, days: null }, result: 'A gleaming bullet train glides along the coast. Late by 0.2 s. Tokyo forgives you.' } },
      { label: 'Reply by email.', fx: { rel: { jp: -6 }, result: 'Tokyo prints the email, stamps it with a hanko and faxes it back.' } },
      { label: 'Ask for robots instead.', fx: { rel: { jp: 6 }, mod: { key: 'gp_robots', iDemand: 10, days: 240 }, result: 'Polite robots arrive. They bow to everyone, including lamp posts.' } },
    ],
  },
  {
    id: 'in_coders', from: 'in', title: 'Proposal: Tech Talent Corridor',
    body: 'Namaste August,\n\n50,000 brilliant software engineers from Bengaluru wish to move to your nation, attracted by your zero-bureaucracy visa (one form, no stamps!).\n\nThey bring startups, biryani and cricket. Please confirm, ideally in triplicate.\n\nNew Delhi',
    options: [
      { label: 'Welcome them all!', fx: { rel: { in: 16 }, mod: { key: 'gp_coders', rDemand: 25, cDemand: 10, days: 180 }, result: 'Startups bloom. Every café is now a coworking space. Cricket is played on the beach.' } },
      { label: 'Only the ones who love Bitcoin.', fx: { rel: { in: 6, sv: 4 }, mod: { key: 'gp_coders_btc', rDemand: 10, days: 120 }, result: 'Bitcoin developers arrive with laptops and hot takes.' } },
      { label: 'Not now, we’re full.', fx: { rel: { in: -8 }, result: 'New Delhi files the decline. In triplicate.' } },
    ],
  },
  {
    id: 'ar_chainsaw', from: 'ar', title: 'Request for Technical Assistance',
    body: '¡Hola August!\n\nBuenos Aires is abolishing ministries at record speed. We request your technical advice: how do you run a nation with only 3 forms?\n\nWe will pay in steak.\n\n¡Viva la libertad!\nBuenos Aires',
    options: [
      { label: 'Send the manual (it’s 1 page).', fx: { rel: { ar: 15 }, freedom: 1, result: 'Argentina abolishes 4 ministries before lunch. Steaks arrive by the ton.' } },
      { label: 'Send a golden chainsaw.', fx: { money: -1500, rel: { ar: 22 }, mod: { key: 'gp_asado', happiness: 2, days: 120 }, result: 'The chainsaw is displayed in Buenos Aires. Weekly asados are held in your honour.' } },
      { label: 'Charge consulting fees. (+₳4,000)', fx: { money: 4000, rel: { ar: -5 }, result: 'Argentina pays… in pesos. By the time it clears, it’s ₳4,000. Barely.' } },
    ],
  },
  {
    id: 'au_kangaroo', from: 'au', title: 'Complaint: Noise Pollution',
    body: 'G’day,\n\nCanberra has received complaints that your beach parties are disturbing our kangaroos. We are aware that we are thousands of kilometres apart. The kangaroos are very sensitive.\n\nPlease keep it down, mate.\n\nCanberra',
    options: [
      { label: 'Apologise to the kangaroos.', fx: { rel: { au: 10 }, result: 'A formal apology is read to a kangaroo. It seems unimpressed but accepts.' } },
      { label: 'Invite the kangaroos.', fx: { rel: { au: 14 }, mod: { key: 'gp_roos', tourism: 10, days: 180 }, result: 'Twelve kangaroos arrive on a diplomatic flight. Instant tourist attraction.' } },
      { label: 'Turn the music up.', fx: { rel: { au: -10 }, mod: { key: 'gp_party', happiness: 2, days: 60 }, result: 'Your DJ dedicates the next set to Canberra.' } },
    ],
  },
  {
    id: 'dk_christmas', from: 'dk', title: 'Jul i Danmark?',
    body: 'Kære August,\n\nCopenhagen wonders if you are coming home for Christmas. Mor has bought the duck. The candles are lit. The rain is horizontal, as tradition demands.\n\nAlso, bring Angelina. Everyone wants to meet her.\n\nGlædelig jul,\nCopenhagen',
    when: (c) => c.day > 200,
    options: [
      { label: 'Fly home for Christmas.', fx: { money: -1200, rel: { dk: 18, ru: 4 }, mod: { key: 'gp_hygge', happiness: 3, days: 60 }, result: 'Risalamande, gløgg, and Angelina wins the almond. Pure hygge.' } },
      { label: 'Invite the family over instead.', fx: { rel: { dk: 10 }, mod: { key: 'gp_family_visit', tourism: 10, days: 60 }, result: 'Your Danish family discovers 30 °C Christmas. Uncle Henrik refuses to leave.' } },
      { label: 'Send a video call.', fx: { rel: { dk: -4 }, result: 'Mor says the connection was bad. Mor says that every year.' } },
    ],
  },
  {
    id: 'eu_banana', from: 'eu', title: 'Regulation: Banana Curvature',
    body: 'To whom it may concern,\n\nBananas exported from your nation exhibit a curvature exceeding EU tolerances by 4.2 degrees.\n\nPlease straighten all bananas or label them “artisanal”. A 230-page guidance document is attached.\n\nBrussels',
    when: (c) => c.seen.eu_gdpr,
    options: [
      { label: 'Straighten the bananas.', fx: { rel: { eu: 10 }, freedom: -1, result: 'A state-of-the-art Banana Straightening Facility opens. Nobody is proud.' } },
      { label: 'Label them “Freedom Bananas”.', fx: { rel: { eu: -6 }, mod: { key: 'gp_freedom_bananas', income: 180, days: 240 }, result: 'Freedom Bananas become a cult brand in Berlin. Sales soar.' } },
      { label: 'Reply with a single banana emoji.', fx: { rel: { eu: -10 }, freedom: 1, mod: { key: 'gp_banana_meme', happiness: 1, days: 60 }, result: '🍌' } },
    ],
  },
  {
    id: 'us_base', from: 'us', title: 'A Small Request',
    body: 'Hey buddy!\n\nWashington would like to build a small military base on your island. Just a little one. With a runway. And a Burger King.\n\nIn return: protection, and we’ll stop asking about FATCA. For now.\n\nYour pal,\nWashington',
    when: (c) => c.pop > 600,
    options: [
      { label: 'Sure, build the base.', fx: { rel: { us: 18, cn: -12, ru: -12 }, freedom: -2, mod: { key: 'gp_us_base', defense: 60, income: 300, days: null }, result: 'A base appears. So does a Burger King. Defence rises; so does cholesterol.' } },
      { label: 'Only the Burger King.', fx: { rel: { us: 4 }, mod: { key: 'gp_bk', happiness: 1, days: 180 }, result: 'Washington is confused but sends the Whopper.' } },
      { label: 'No foreign bases. Ever.', fx: { rel: { us: -10, cn: 4, ru: 4 }, freedom: 2, result: 'Washington writes your name in a very small notebook.' } },
    ],
  },
  {
    id: 'ru_wedding', from: 'ru', title: 'Babushka’s Question',
    body: 'August,\n\nThis is not a diplomatic cable. This is Angelina’s babushka using the diplomatic channel because you do not answer the phone.\n\nWhen are the grandchildren coming? I am knitting. I need to know how many.\n\nWith love and impatience,\nBabushka (via Moscow)',
    when: (c) => c.day > 150,
    options: [
      { label: '“Soon, Babushka. Very soon.”', fx: { rel: { ru: 12 }, mod: { key: 'gp_babushka', happiness: 2, days: 120 }, result: 'Babushka knits 14 baby blankets. Just in case.' } },
      { label: 'Send flowers and a photo.', fx: { money: -500, rel: { ru: 8, dk: 3 }, result: 'The photo is printed, framed and shown to the entire apartment block.' } },
      { label: 'Pretend the line is bad.', fx: { rel: { ru: -6 }, result: 'Babushka sees through it. Babushka always sees through it.' } },
    ],
  },
];

// Immigration wave flavours
export const WAVES = {
  dk: 'Danish families fleeing 56% tax and endless drizzle',
  ru: 'Russian programmers with excellent chess skills',
  th: 'Thai chefs (instant street-food upgrade)',
  br: 'Brazilian digital nomads who discovered your beaches',
  us: 'Americans fleeing the IRS (they brought guns and barbecues)',
  eu: 'European entrepreneurs tired of paperwork',
  uk: 'British pensioners seeking sunshine',
  cn: 'Chinese factory engineers with big plans',
  ch: 'Swiss bankers looking for even more discretion',
  sg: 'Singaporean fintech founders',
  ae: 'Emirati investors with gold-plated suitcases',
  sv: 'Bitcoin maximalists with laser eyes',
  ar: 'Argentine economists who finally feel at home',
  jp: 'Japanese robotics engineers (they bow a lot)',
  in: 'Indian software engineers who code at warp speed',
  au: 'Australian surfers chasing better waves',
};

export const relColor = (r) => {
  // red -> grey -> green
  const t = Math.max(-1, Math.min(1, r / 100));
  const grey = [125, 134, 150], red = [226, 72, 72], green = [62, 196, 110];
  const to = t < 0 ? red : green; const k = Math.abs(t);
  const c = grey.map((g, i) => Math.round(g + (to[i] - g) * Math.min(1, k * 1.25)));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
};
export const relLabel = (r, war) => war ? 'AT WAR' : r >= 60 ? 'Ally' : r >= 25 ? 'Friendly' : r > -25 ? 'Neutral' : r > -60 ? 'Tense' : 'Hostile';
