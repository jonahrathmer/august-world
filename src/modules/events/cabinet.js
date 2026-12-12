// Cabinet Meeting events. Each event offers 2-3 choices.
// choice.fx: { money, approval, days, happiness, freedom, rDemand, cDemand, iDemand, tourism, defense, income }
//   money may be a function (game) => number. Lasting effects (everything except money/approval) apply as a
//   temporary sim modifier for fx.days (default 60).
// choice.roll: [{p, result, headline, fx}] random outcome (applied in addition to choice.fx)
// choice.later: {days, money, text, headline} delayed payoff
// choice.action(game, api) -> optional result text override (api: findSpot, place, fly)
// event.when(game) -> boolean (eligibility), event.max -> max times per game (default 1)

const pop = (g) => g.state.stats.pop;
const scale = (g, base) => Math.round(base * (1 + pop(g) / 2500) / 50) * 50;

export const EVENTS = [
  {
    id: 'tourist_boom', icon: '📸', title: 'Tourist Boom!', advisor: 'Minister of Vibes',
    text: (g) => `A famous travel guide just named us <b>"Best Country Nobody Has Heard Of"</b>. Flights from Copenhagen, São Paulo and Bangkok are sold out. Hotels are full. The Minister of Vibes is wearing three pairs of sunglasses.`,
    choices: [
      { label: 'Roll out the red carpet', fx: { money: (g) => -scale(g, 1200), tourism: 40, cDemand: 12, days: 90 }, result: 'Welcome banners everywhere. Shops can\'t stock coconuts fast enough.', headline: 'Tourist boom! Red carpet rolled out from airport to beach' },
      { label: 'Charge a "vibe fee"', fx: { money: (g) => scale(g, 2500), tourism: -10, happiness: -1, days: 60 }, result: 'Tourists pay up, grumbling. The treasury does not grumble.', headline: 'New "vibe fee" for tourists; treasury very relaxed about it' },
      { label: 'Let the market handle it', fx: { tourism: 15, freedom: 1, days: 45 }, result: 'Locals rent out their hammocks on an app. It works out fine.', headline: 'Locals rent out hammocks to tourists; government does nothing, everything fine' },
    ],
  },
  {
    id: 'crypto_crash', icon: '📉', title: 'Crypto Crash', advisor: 'Treasury Secretary',
    when: (g) => g.state.day > 120,
    text: () => `Bitcoin dropped <b>30% overnight</b>. Brussels economists are popping champagne. The Treasury Secretary is breathing into a paper bag. Twitter is in flames.`,
    choices: [
      { label: 'HODL. Diamond hands.', fx: { freedom: 3, happiness: -2, days: 90 }, result: 'August posts a single 💎🙌 emoji. Markets in the Republic stay calm.', headline: 'August responds to crypto crash with single emoji: 💎🙌' },
      { label: 'Buy the dip', fx: { money: (g) => -scale(g, 3000) }, later: { days: 150, money: (g) => scale(g, 9000), text: 'The dip you bought has mooned! 🚀', headline: 'August\'s "buy the dip" pays off big; Brussels economists silent' }, result: 'The treasury buys a pile of discounted coins. "See you in a few months," says August.', headline: 'Treasury buys the crypto dip; "patience is a monetary policy," says August' },
      { label: 'Panic sell', fx: { money: (g) => scale(g, 1500), freedom: -3, approval: -3, days: 60 }, result: 'You sold the bottom. Somewhere, a laser-eyed citizen weeps.', headline: 'Treasury panic-sells crypto at the bottom; citizens "disappointed but not surprised"' },
    ],
  },
  {
    id: 'crypto_boom', icon: '🚀', title: 'Bitcoin All-Time High!', advisor: 'Treasury Secretary',
    when: (g) => g.state.day > 200,
    text: (g) => `Bitcoin just smashed a new all-time high${g.state.policies?.bitcoin ? ' — and it\'s <b>our legal tender</b>' : ''}! Citizens are hugging strangers in the street. The national treasury wallet is glowing.`,
    choices: [
      { label: 'Take some profits', fx: { money: (g) => scale(g, g.state.policies?.bitcoin ? 9000 : 5000) }, result: 'The treasury cashes out a slice. Responsible, boring, rich.', headline: 'Treasury takes Bitcoin profits; finance minister buys a second hammock' },
      { label: 'Build a laser-eyed statue', fx: { money: (g) => -scale(g, 800), happiness: 5, tourism: 15, days: 120 }, result: 'A giant laser-eyed bull now guards the harbour. Tourists love it.', headline: 'Laser-eyed bull statue unveiled at harbour; Wall Street "confused"' },
      { label: 'HODL harder', fx: { freedom: 4, rDemand: 10, days: 120 }, result: 'Crypto millionaires worldwide notice. Some of them start packing.', headline: 'Crypto millionaires flock to the Republic after August says "HODL harder"' },
    ],
  },
  {
    id: 'influencer', icon: '🤳', title: 'Mega-Influencer Visit', advisor: 'Minister of Vibes',
    text: () => `An influencer with <b>40 million followers</b> wants to film a "Day in the Life in the World's Freest Country" at our beaches. She asks for a free villa, a drone permit, and "good light".`,
    choices: [
      { label: 'Free villa & drone permit', fx: { money: -800, tourism: 50, rDemand: 10, days: 60 }, result: 'The video goes viral. Comments: "how do I move there??"', headline: 'Influencer video goes viral: "I\'m never paying 52% tax again"' },
      { label: 'Charge her like everyone else', fx: { money: 1500, tourism: 12, freedom: 1, days: 40 }, result: 'She pays, posts a slightly passive-aggressive story. Still decent publicity.', headline: 'Influencer pays full price, calls the Republic "refreshingly fair"' },
      { label: 'Selfie-stick ban, sorry', fx: { happiness: 2, days: 30 }, result: 'Locals enjoy a quiet, filter-free sunset.', headline: 'Selfie sticks politely declined at the border' },
    ],
  },
  {
    id: 'muaythai_champ', icon: '🥊', title: 'Muay Thai World Championship', advisor: 'Minister of Sport',
    when: (g) => pop(g) >= 250,
    text: () => `The Muay Thai World Championship organisers want to hold this year's finals here. They also ask, nervously, whether <b>President August</b> would like to fight in the opening exhibition bout.`,
    choices: [
      { label: 'Host it in style', fx: { money: (g) => -scale(g, 2500), tourism: 60, happiness: 5, income: 600, days: 60 }, result: 'Sold-out arena, fireworks, a nation screaming "CHOK DEE!".', headline: 'Muay Thai World Championship a knockout success', sfx: 'fanfare', fireworks: true },
      {
        label: 'August fights the opening bout', fx: { money: -500 },
        roll: [
          { p: 0.7, result: '🥊 August lands a perfect teep kick and wins by KO in round 2! The crowd goes absolutely wild.', headline: 'AUGUST WINS BY KNOCKOUT! President\'s teep kick "a thing of beauty"', fx: { approval: 10, happiness: 8, tourism: 30, days: 90 }, fireworks: true },
          { p: 0.3, result: '😅 August loses on points after a brave fight. He demands a recount. There is no electoral commission to ask.', headline: 'August loses on points, demands recount; nobody to send it to', fx: { approval: 4, happiness: 3, days: 60 } },
        ],
        result: '',
      },
      { label: 'Politely decline', fx: { approval: -2 }, result: 'The championship goes to Bangkok. They send a postcard.', headline: 'Muay Thai finals go to Bangkok; Republic "focuses on hammocks instead"' },
    ],
  },
  {
    id: 'monsoon', icon: '🌧️', title: 'Monsoon Flooding', advisor: 'Minister of Infrastructure',
    when: (g) => pop(g) >= 80,
    text: () => `The monsoon arrived early and hard. Low-lying streets are flooding, tuk-tuks are floating, and a man was seen paddle-boarding to work.`,
    choices: [
      { label: 'Emergency drainage works', fx: { money: (g) => -scale(g, 1800), happiness: 2, days: 40 }, result: 'Pumps roar all night. By morning, the streets are merely damp.', headline: 'Emergency drainage saves the day; paddle-boarding commuters disappointed' },
      { label: 'Declare National Swimming Day', fx: { happiness: 1, cDemand: -6, iDemand: -6, days: 30 }, result: 'Everyone takes the day off and swims. Business suffers a bit. Morale soars.', headline: 'National Swimming Day declared as streets flood; citizens "honestly loving it"' },
      { label: 'Blame Brussels', fx: { freedom: 1, happiness: -4, days: 30 }, result: 'Brussels has no idea what you\'re talking about. Streets stay wet.', headline: 'Government blames Brussels for monsoon; Brussels "not even on this continent"' },
    ],
  },
  {
    id: 'yacht_marina', icon: '🛥️', title: 'Billionaire\'s Mega-Yacht Marina', advisor: 'Minister of Investment',
    when: (g) => pop(g) >= 350 && g.sim.count('marina') < 2,
    text: () => `A tech billionaire (definitely not fleeing anything) wants to build a <b>mega-yacht marina</b> on our coast. He'll pay for everything. He asks for exactly one thing: "no taxes, ever".`,
    choices: [
      {
        label: 'Deal. Build it now.', fx: { freedom: 2, days: 120 },
        action: (g, api) => {
          const spot = api.findSpot('marina', 3, 3, 'coast');
          if (spot && api.place('marina', spot.x, spot.y)) { api.fly(spot.x + 1.5, spot.y + 1.5); return 'Cranes arrive by sunrise. A gleaming Yacht Marina now sits on your coast — free of charge. 🛥️'; }
          g.state.money += 6000; return 'No coastline left for a marina, so he just sends a ₳6,000 "thank you" instead.';
        },
        result: '', headline: 'Billionaire builds mega-yacht marina for free; asks only for "no taxes, ever"', sfx: 'build',
      },
      { label: 'Deal — but he pays 5% tax', fx: { money: (g) => scale(g, 5000), freedom: -2, days: 90 }, result: 'He pays, mutters something about Monaco, and parks his yacht anyway.', headline: 'Billionaire agrees to 5% tax, still calls it "the best deal on Earth"' },
      { label: 'Just ask for a ride', fx: { happiness: 3, approval: 3, days: 30 }, result: 'August spends a weekend on the yacht. The photos are spectacular.', headline: 'August spotted on mega-yacht; "purely diplomatic", says spokesperson (August)' },
    ],
  },
  {
    id: 'danish_journalist', icon: '🇩🇰', title: 'A Danish Journalist Calls', advisor: 'Press Secretary',
    text: () => `A journalist from a big Copenhagen newspaper wants an interview about <b>"the Dane who escaped the tax system and founded his own country"</b>. Her editor wants a hit piece. Her heart wants to move here.`,
    choices: [
      { label: 'Charm offensive', fx: { rDemand: 14, happiness: 2, freedom: 2, days: 60 }, result: 'The article is glowing. 2,000 Danes Google "how to emigrate" that night.', headline: 'Copenhagen paper calls the Republic "annoyingly wonderful"; Danes start packing' },
      { label: 'Serve smørrebrød & hygge', fx: { money: -300, approval: 5, happiness: 3, days: 45 }, result: 'Rye bread, herring, candles. She cries a little. Very hyggeligt.', headline: 'Journalist served smørrebrød at the Residence, calls it "more Danish than Denmark"' },
      { label: '"No comment" from a hammock', fx: { freedom: 3, rDemand: -4, days: 45 }, result: 'The photo of August in a hammock saying "no comment" becomes a meme.', headline: '"No comment," says August from hammock; photo becomes national meme' },
    ],
  },
  {
    id: 'tax_refugees', icon: '🧳', title: 'Wave of Tax Refugees', advisor: 'Minister of Immigration',
    when: (g) => pop(g) >= 150,
    text: () => `Thousands of high-tax refugees from Europe have arrived at the border, clutching spreadsheets, sunscreen and stories of 52% marginal rates. Some are crying. Some are already asking about Wi-Fi speed.`,
    choices: [
      { label: 'Welcome them all', fx: { rDemand: 28, happiness: -2, days: 90 }, result: 'Hugs at the border. Housing demand explodes — zone more homes!', headline: 'Tax refugees welcomed with hugs and coconuts; housing demand explodes' },
      { label: 'Fast-track the rich ones', fx: { money: (g) => scale(g, 4000), rDemand: 10, freedom: -1, days: 90 }, result: 'A "Priority Lane" opens, staffed by one very busy man with a card reader.', headline: 'Priority Lane for wealthy tax refugees opens; card reader overheats' },
      { label: 'Test: "Do you hate paperwork?"', fx: { rDemand: 16, freedom: 2, days: 60 }, result: 'Everyone passes. The test was one question long, obviously.', headline: 'Border test "Do you hate paperwork?" has 100% pass rate' },
    ],
  },
  {
    id: 'mosquito', icon: '🦟', title: 'Mosquito Season', advisor: 'Minister of Health',
    text: () => `The mosquitoes are back, and they've brought friends. Citizens report that the national bird has been unofficially replaced. Tourists are slapping themselves rhythmically.`,
    choices: [
      { label: 'Fog the whole city', fx: { money: (g) => -scale(g, 1000), happiness: 2, days: 40 }, result: 'A cloud of citronella drifts over the nation. Smells like a spa.', headline: 'Citronella fog covers the city; nation smells like a luxury spa' },
      { label: 'Import a million geckos', fx: { money: -600, happiness: 3, tourism: 6, days: 60 }, result: 'Geckos everywhere, eating everything. "Gecko safaris" become a tourist hit.', headline: 'One million geckos deployed; "gecko safari" tours sell out' },
      { label: 'Tough it out', fx: { happiness: -4, days: 30 }, result: 'Citizens are itchy and grumpy. Repellent sales boom at least.', headline: 'Government tells citizens to "tough it out"; citizens scratch in protest' },
    ],
  },
  {
    id: 'power_surge', icon: '⚡', title: 'Power Grid Surge', advisor: 'Minister of Energy',
    when: (g) => g.state.stats.powerUse > g.state.stats.powerGen * 0.7 || g.sim.count('btcmine') > 0,
    text: () => `The power grid is groaning. The Bitcoin miners and every air conditioner in the country are locked in an epic battle for electrons. Sparks were seen at the substation.`,
    choices: [
      { label: 'Upgrade the grid', fx: { money: (g) => -scale(g, 2500), happiness: 2, iDemand: 5, days: 60 }, result: 'New transformers hum happily. The lights stay on.', headline: 'Grid upgraded overnight; Bitcoin miners and air-cons reach peace accord' },
      { label: 'Rolling blackouts', fx: { happiness: -5, cDemand: -5, days: 30 }, result: 'Candlelit dinners for everyone. Romantic, but people are annoyed.', headline: 'Rolling blackouts hit; Danish expats "honestly feel at home"' },
      { label: 'Let the market price it', fx: { money: 1500, freedom: 2, happiness: -2, days: 45 }, result: 'Surge pricing for electricity. People suddenly discover they can open a window.', headline: 'Free-market electricity pricing: citizens discover windows open' },
    ],
  },
  {
    id: 'film_studio', icon: '🎬', title: 'Action Movie Shoot', advisor: 'Minister of Culture',
    when: (g) => pop(g) >= 200,
    text: () => `A Hollywood-ish studio wants to shoot <b>"Fast & Freedom 12"</b> here: car chases through downtown, a speedboat jump over the harbour, and one very big explosion.`,
    choices: [
      { label: 'Close downtown, cash in', fx: { money: (g) => scale(g, 5000), tourism: 40, happiness: -2, days: 120 }, result: 'The explosion is huge (and controlled). The trailer gets 80M views.', headline: '"Fast & Freedom 12" shoots downtown; trailer hits 80M views', explosion: true },
      { label: 'Only if August gets a cameo', fx: { approval: 6, tourism: 25, days: 90 }, result: 'August delivers his one line: "In this country, we don\'t pay taxes." Cinemas erupt.', headline: 'August\'s cameo steals the show: "In this country, we don\'t pay taxes"' },
      { label: 'No thanks, too loud', fx: { happiness: 1, days: 20 }, result: 'The studio shoots in Bangkok instead. Downtown stays peaceful.', headline: 'Republic turns down blockbuster; citizens enjoy "a quiet Tuesday"' },
    ],
  },
  {
    id: 'brussels_regulation', icon: '🇪🇺', title: 'A Letter from Brussels', advisor: 'Foreign Minister',
    text: () => `A courier delivered a <b>400-page regulation</b> on the "Harmonisation of Bottle-Cap Tethering in Partner Territories". It is in 24 languages. It is not clear why it was sent to us.`,
    choices: [
      { label: 'Frame it in the toilet', fx: { freedom: 3, happiness: 2, days: 90 }, result: 'It\'s now the most-read document in the Residence.', headline: 'Brussels regulation framed in Residence bathroom; "finally useful"' },
      { label: 'Comply for a grant', fx: { money: (g) => scale(g, 2500), freedom: -5, days: 120 }, result: 'Bottle caps are now permanently attached. Citizens are furious, but the cheque cleared.', headline: 'Republic accepts Brussels grant; bottle caps now tethered, citizens furious' },
      { label: 'Reply with a meme', fx: { freedom: 2, happiness: 1, days: 60 }, result: 'The meme goes viral across Europe. Brussels "is not amused".', headline: 'August replies to Brussels with a meme; Europe laughs, Brussels does not' },
    ],
  },
  {
    id: 'washington_letter', icon: '🦅', title: 'Washington Wants to Know', advisor: 'Foreign Minister',
    when: (g) => pop(g) >= 300,
    text: () => `Washington sent a polite but firm letter: they would like a list of all their citizens' bank accounts in the Republic. "Just a quick look," it says. "For compliance."`,
    choices: [
      { label: 'Comply politely', fx: { freedom: -4, approval: -2, days: 90 }, result: 'A thick envelope is mailed. Some American residents quietly move on to Ko Freedom.', headline: 'Republic hands Washington bank data; American expats "feel betrayed"' },
      { label: 'Lose the letter', fx: { freedom: 3, rDemand: 6, days: 90 }, result: 'Lost. Somewhere. Possibly in the sea. Very unfortunate.', headline: 'Washington\'s letter "lost in the mail", Republic "deeply sorry" (not sorry)' },
      { label: 'Send a fruit basket instead', fx: { money: -200, happiness: 2, days: 45 }, result: 'Mango, durian and a note: "Thinking of you!" The durian causes an incident.', headline: 'Republic sends Washington a fruit basket; durian causes diplomatic incident' },
    ],
  },
  {
    id: 'songkran', icon: '💦', title: 'Songkran Water Festival', advisor: 'Minister of Fun',
    text: () => `It's Thai New Year! Every citizen has a water gun and a bucket. The Minister of Fun is already soaked and asks whether we should make it official.`,
    choices: [
      { label: 'Three-day national holiday!', fx: { happiness: 7, cDemand: -4, tourism: 20, days: 25 }, result: 'The whole nation is drenched and grinning for three days straight.', headline: 'Songkran holiday: entire nation soaked, grinning, unproductive', fireworks: true },
      { label: 'Sell official water guns', fx: { money: (g) => scale(g, 1200), happiness: 2, days: 20 }, result: 'Gold-plated August-branded water guns sell out in an hour.', headline: 'Official August water guns sell out in one hour' },
    ],
  },
  {
    id: 'carnival', icon: '🎉', title: 'Carnival from Rio', advisor: 'Minister of Fun',
    when: (g) => pop(g) >= 200,
    text: () => `Samba schools from Rio de Janeiro propose bringing a full <b>Carnival</b> to the Republic: drums, feathers, floats, five days of non-stop party. August's Brazilian heart skips a beat.`,
    choices: [
      { label: 'Full Carnival!', fx: { money: (g) => -scale(g, 2000), happiness: 7, tourism: 50, days: 35 }, result: 'Five days of samba. The nation will need a week to recover. Worth it.', headline: 'Carnival rocks the Republic; samba heard from Rio to Copenhagen', fireworks: true },
      { label: 'One-night street party', fx: { money: -400, happiness: 3, tourism: 10, days: 20 }, result: 'A lovely evening. August is seen attempting samba. Results: mixed.', headline: 'August attempts samba at street party; results "enthusiastic"' },
      { label: 'Maybe next year', fx: { approval: -2 }, result: 'The samba schools go home. Somewhere a drum sighs.', headline: 'Carnival postponed; samba drums "disappointed"' },
    ],
  },
  {
    id: 'bureaucrat', icon: '🗂️', title: 'A Bureaucrat Has Been Found', advisor: 'Minister of Freedom',
    when: (g) => pop(g) >= 120,
    text: () => `A man was discovered living in the archive basement, surrounded by rubber stamps. He insists on founding a <b>"Department of Forms"</b> and has already drafted Form A-1: "Application to Apply".`,
    choices: [
      { label: 'Give him a hammock & pension', fx: { money: -500, happiness: 2, days: 40 }, result: 'He retires to the beach. Two weeks later he admits he\'s never been happier.', headline: 'Last bureaucrat retires to the beach, "never been happier"' },
      { label: 'Exile him to Brussels', fx: { freedom: 3, days: 90 }, result: 'He fits in immediately. Brussels promotes him in a week.', headline: 'Bureaucrat exiled to Brussels, promoted within a week' },
      { label: 'Let him found the Department', fx: { money: (g) => scale(g, 1500), freedom: -6, happiness: -3, days: 120 }, result: 'Fees roll in. So do queues. Citizens are horrified.', headline: 'Department of Forms opens; first queue in national history forms' },
    ],
  },
  {
    id: 'unicorn', icon: '🦄', title: 'A Startup Unicorn', advisor: 'Minister of Investment',
    when: (g) => g.sim.count('coworking') > 0,
    text: () => `A startup founded in our Coworking Hub just hit a <b>₳1 billion valuation</b>. It's an app that tells you which hammock is free. The founders want to know how much tax they owe.`,
    choices: [
      { label: 'Nothing. Celebrate!', fx: { cDemand: 18, rDemand: 8, freedom: 2, days: 120 }, result: 'Startups worldwide hear about it. The coworking hub has a waiting list.', headline: 'Hammock-finder app becomes unicorn; owes ₳0 in tax, founders weep with joy' },
      { label: 'A small "thank you" tax', fx: { money: (g) => scale(g, 6000), freedom: -3, days: 90 }, result: 'They pay, but they start looking at Dubai.', headline: 'Unicorn pays "thank-you tax"; founders spotted browsing Dubai real estate' },
      {
        label: 'Invest the treasury in it', fx: { money: (g) => -scale(g, 3000) },
        roll: [
          { p: 0.6, result: 'You\'re an early investor! Returns will arrive in a few months.', later: { days: 120, money: (g) => scale(g, 11000), text: 'Your unicorn investment paid off big! 🦄', headline: 'Treasury\'s unicorn bet pays off; August "a natural venture capitalist"' } },
          { p: 0.4, result: 'The startup pivots to "AI for hammocks" and burns all the money. Oops.', headline: 'Unicorn pivots to "AI hammocks", burns treasury investment' },
        ],
        result: '',
      },
    ],
  },
  {
    id: 'heatwave', icon: '🥵', title: 'Heatwave!', advisor: 'Minister of Health',
    text: () => `It's 41°C in the shade and there is no shade. Citizens are melting. The statue of August is reportedly sweating. Danish expats are lying motionless in fountains.`,
    choices: [
      { label: 'Free ice cream for all', fx: { money: (g) => -scale(g, 700), happiness: 5, days: 20 }, result: 'Mango sorbet for 100% of the population. Morale skyrockets.', headline: 'Free mango ice cream for the whole nation during heatwave' },
      { label: 'Extend the siesta', fx: { happiness: 3, iDemand: -6, cDemand: -3, days: 30 }, result: 'Everyone naps until 17:00. Productivity: zero. Vibes: immaculate.', headline: 'Siesta extended to 17:00 during heatwave; economy "napping"' },
      { label: 'Open the fountains to swimmers', fx: { happiness: 2, tourism: 5, days: 20 }, result: 'Kids, grandmas and a few tourists cool off in the plaza. Lovely scenes.', headline: 'Fountains opened to swimmers; heatwave turns into a pool party' },
    ],
  },
  {
    id: 'babushka', icon: '👵', title: 'Angelina\'s Mother Is Visiting', advisor: 'Head of Household',
    text: () => `Angelina's mother has arrived from Russia with three suitcases of pickles, a fur hat (it is 33°C) and strong opinions about the state of the Residence. She wants to know when the grandchildren are coming.`,
    choices: [
      { label: 'Banya, pelmeni & a big dinner', fx: { money: -400, happiness: 4, approval: 4, days: 45 }, result: 'She approves of the pelmeni. Mostly. Angelina is very happy.', headline: 'First Mother-in-Law approves of pelmeni; nation breathes a sigh of relief' },
      { label: 'Give her a tour of the nation', fx: { tourism: 10, rDemand: 6, days: 60 }, result: 'She tells everyone in Moscow about it. Russian families start arriving.', headline: 'Visiting babushka gives the Republic "five stars, too hot"' },
      { label: 'Suddenly: urgent summit in Bangkok', fx: { freedom: 1, approval: -3, days: 30 }, result: 'August escapes to Bangkok for "talks". Angelina is not fooled.', headline: 'August called to "urgent Bangkok summit" during in-law visit; nobody fooled' },
    ],
  },
  {
    id: 'statue_offer', icon: '🗿', title: 'A Sculptor\'s Offer', advisor: 'Minister of Culture',
    when: (g) => pop(g) >= 150 && g.sim.count('statue') === 0,
    text: () => `A famous sculptor has created a 30-metre golden <b>Statue of August</b> — arms crossed, deeply unimpressed by governments. He offers to install it near the Residence for free, for the honour.`,
    choices: [
      {
        label: 'Accept (arms crossed, obviously)', fx: { approval: 4 },
        action: (g, api) => {
          const spot = api.findSpot('statue', 2, 2, 'land', { x: 64, y: 64 });
          if (spot && api.place('statue', spot.x, spot.y)) { api.fly(spot.x + 1, spot.y + 1); return 'The golden statue rises beside the Residence. Tourists are already queuing for selfies. 🗿'; }
          return 'No room near the Residence, so the sculptor leaves a miniature on August\'s desk instead.';
        },
        result: '', headline: 'Golden Statue of August unveiled; arms crossed, unimpressed, magnificent', sfx: 'fanfare', fireworks: true,
      },
      { label: 'Decline humbly', fx: { approval: 6, freedom: 1, days: 60 }, result: 'Humility! Approval rises. (You can still build it yourself later.)', headline: 'August declines free statue of himself: "I\'m not that kind of leader" (yet)' },
    ],
  },
  {
    id: 'furniture_giant', icon: '🛋️', title: 'Swedish-Style Furniture Giant', advisor: 'Minister of Investment',
    when: (g) => pop(g) >= 600,
    text: () => `A gigantic Scandinavian flat-pack furniture chain wants to open a megastore. They demand tax-free meatballs and an exemption from the national siesta.`,
    choices: [
      { label: 'Tax-free meatballs for all', fx: { cDemand: 20, happiness: 2, days: 120 }, result: 'The store opens. Everyone gets lost inside for 4 hours. Commerce booms.', headline: 'Flat-pack megastore opens; 3,000 citizens lost inside for hours' },
      { label: 'Only if assembly is optional', fx: { cDemand: 10, happiness: 4, days: 90 }, result: 'Pre-assembled furniture! The nation\'s marriages are saved.', headline: 'Pre-assembled furniture law saves countless marriages' },
    ],
  },
  {
    id: 'stray_dog', icon: '🐕', title: 'Dog Elected District Mayor', advisor: 'Minister of Democracy',
    when: (g) => pop(g) >= 400,
    text: () => `In a surprise write-in campaign, a golden retriever named <b>Satoshi</b> has been elected mayor of the harbour district. His platform: "woof". Approval ratings: 94%.`,
    choices: [
      { label: 'Respect democracy', fx: { happiness: 4, tourism: 8, days: 90 }, result: 'Mayor Satoshi\'s first act: a new park. Crime drops; tail-wagging soars.', headline: 'Mayor Satoshi (golden retriever) sworn in; first act: more parks' },
      { label: 'Make him Minister of Vibes', fx: { happiness: 3, approval: 5, days: 60 }, result: 'Best cabinet appointment in history. Cabinet meetings now include belly rubs.', headline: 'Golden retriever appointed Minister of Vibes; cabinet morale at all-time high' },
    ],
  },
  {
    id: 'nomad_wave', icon: '💻', title: 'Digital Nomad Invasion', advisor: 'Minister of Immigration',
    when: (g) => g.state.day > 90,
    text: () => `Five thousand digital nomads have arrived simultaneously after a viral "Top 10 Places With Fast Wi-Fi and No Taxes" video. Every café is full. Every table has a ring light.`,
    choices: [
      { label: 'Build fibre to every hammock', fx: { money: (g) => -scale(g, 1500), rDemand: 18, cDemand: 8, days: 90 }, result: '1 Gbit/s in every hammock. Nomads extend their visas indefinitely.', headline: 'Fibre-to-the-hammock rolled out; nomads never leaving' },
      { label: 'Charge a "laptop fee"', fx: { money: (g) => scale(g, 2000), rDemand: 4, days: 60 }, result: 'They pay it while complaining on Twitter. From our cafés.', headline: 'New laptop fee; nomads complain on Twitter from local cafés' },
      { label: 'Café time limits', fx: { happiness: 2, cDemand: 4, days: 45 }, result: 'Locals can finally get a table. Nomads discover the beach.', headline: 'Café time limits introduced; locals finally get a seat' },
    ],
  },
];
