// Contextual smart hints from August. Each: { id, cd (sec per-hint cooldown), test(ctx) -> message|null, covers?: goal ids }
// The engine shows at most one hint every ~40 seconds, never while a modal/how-to is open, and skips
// hints the active goal is already teaching.
const pct = (v) => Math.round(v * 100) + '%';
const fmt = (n) => Math.round(n).toLocaleString('en-US');

export const HINTS = [
  {
    id: 'nopower', cd: 150, covers: ['power'],
    test: (c) => {
      const st = c.s.stats; const n = c.unpowered();
      if (n >= 3 || (st.powerUse > st.powerGen && c.pop() > 15)) return `⚡ <b>${n || 'Some'} buildings are in the dark</b> (${fmt(st.powerGen)} MW made / ${fmt(st.powerUse)} MW needed). Even Copenhagen has electricity — at 3× the price. Build a ☀️ Solar Farm or 🌬️ Wind Turbines.`;
      return null;
    },
  },
  {
    id: 'water', cd: 150, covers: ['water'],
    test: (c) => {
      const st = c.s.stats; const pop = c.pop();
      if (pop > 60 && pop > st.waterCap * 0.95) return `💧 <b>${fmt(pop)} citizens, water for ${fmt(st.waterCap)}.</b> Build a 🚰 Water Tower before they start drinking Singha for breakfast. (They might anyway.)`;
      if (pop > 150 && c.dryHomes() > 0.35) return `💧 <b>${pct(c.dryHomes())} of homes have no running water</b> — they can’t grow taller. Put a 🚰 Water Tower closer to them (11-tile reach).`;
      return null;
    },
  },
  {
    id: 'unemployment', cd: 180, covers: ['jobs'],
    test: (c) => {
      const u = c.s.stats.unemployment;
      if (c.pop() > 80 && u > 0.22) return `💼 <b>${pct(u)} unemployment.</b> Idle hands write manifestos. Zone some 🏬 Commercial and 🏭 Industrial land.`;
      return null;
    },
  },
  {
    id: 'deficit', cd: 240, covers: ['budget'],
    test: (c) => {
      const net = c.net(); const lines = c.s.budget.lines || {};
      if (Object.keys(lines).length && net < -50) return `📉 <b>We’re spending ₳${fmt(-net)} more than we earn each month.</b> That’s what governments do. Not us. Open the Treasury (₳) — trim upkeep or nudge a tax up a notch.`;
      return null;
    },
  },
  {
    id: 'rdemand', cd: 120, covers: ['zone_r'],
    test: (c) => (c.s.demand.r > 35 && c.freeZoned(1) < 3 && c.pop() > 0) ? '🏠 <b>People are queueing at the border to move in!</b> Zone more 🏠 Residential land next to roads (max 3 tiles away).' : null,
  },
  {
    id: 'cdemand', cd: 150, covers: ['jobs'],
    test: (c) => (c.s.demand.c > 40 && c.freeZoned(2) < 2 && c.pop() > 40) ? '🛍️ <b>Shoppers want shops.</b> Zone more 🏬 Commercial land near the homes — commercial demand is high.' : null,
  },
  {
    id: 'idemand', cd: 150, covers: ['jobs'],
    test: (c) => (c.s.demand.i > 40 && c.freeZoned(3) < 2 && c.pop() > 40) ? '🏭 <b>Industry wants to set up shop.</b> Zone more 🏭 Industrial land — downwind from the homes, please.' : null,
  },
  {
    id: 'pollution', cd: 300,
    test: (c) => (c.pop() > 120 && c.homePollution() > 14) ? '☁️ <b>Homes are breathing factory smoke.</b> Even Moscow’s suburbs smell better. Keep 🏭 Industry away from homes and plant 🌴 Palm Parks between them.' : null,
  },
  {
    id: 'money', cd: 240,
    test: (c) => (!c.s.cheats && c.s.money < 2000) ? `🪙 <b>Treasury below ₳2,000.</b> Ease off construction, let taxes roll in, and build earners like ☕ Nomad Coffee Co. Bankruptcy is so… European.` : null,
  },
  {
    id: 'noroad', cd: 200,
    test: (c) => (c.farZones() >= 4) ? '🛣️ <b>Some zones are too far from a road</b> (max 3 tiles). Nothing grows without access — draw a 🛣️ Road through them.' : null,
  },
  {
    id: 'abandoned', cd: 300,
    test: (c) => (c.abandoned() >= 3) ? '🏚️ <b>Buildings are being abandoned</b> — usually no power or no road for weeks. Check the ⚡ power overlay on the left.' : null,
  },
  {
    id: 'speed', cd: 9999, once: true,
    test: (c) => (c.s.day > 25 && c.s.day < 200 && c.game.speed === 1 && !c.game.paused && c.pop() > 10 && c.pop() < 120) ? '⏩ <b>Pro tip:</b> press <b>2</b> or <b>3</b> to fast-forward time. Nation building is a marathon — but nobody said we can’t take a tuk-tuk.' : null,
  },
];
