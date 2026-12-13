// Main HUD: top bar, build toolbar, info panel, notifications, overlays, budget, menu.
// Everything here is written in the voice of the Republic's Ministry of August Appreciation.
// Modules can extend via game.ui API:
//   ui.addTopButton({id, icon, label, onClick})      -> button in the top-right cluster ({el, setBadge})
//   ui.openModal({title, html|el, width, kind, onClose}) -> centered modal; returns {el, close}
//   ui.closeModal()
//   ui.addPanelSection(fn(building, {x,y}) -> html|null) -> extra info in building inspector
//   ui.addFlyoutItem(cat, {id,name,icon,desc,cost,size,tool,locked?,onClick?})
//   ui.onPortraitClick(fn({el, close, game}))         -> called after August's dossier opens (el = dossier extras slot).
//                                                       The bus also emits game.emit('portraitClick', {el, close}).
//   ui.say(text, {ms, force})                         -> August's speech bubble under his portrait
//   ui.openDossier()                                  -> open President August's dossier
//   game.notify(msg, type, {icon:'august'})           -> toast with August's face as icon ('news'/'good' get it by default)
import { BUILDINGS, CATEGORIES, BUILDING_LIST, ZONE_STATS } from '../core/catalog.js';
import { CURRENCY, ZONE_NAMES } from '../core/constants.js';
import { MILESTONES } from '../core/sim.js';
import portraitUrl from '../assets/august_portrait.jpg';
import faceUrl from '../assets/august_face.jpg';
import fullUrl from '../assets/august_full.jpg';
import { Minimap } from './minimap.js';
import './hud.css';

const fmt = (n) => Math.round(n).toLocaleString('en-US');
const fmtMoney = (n) => (n < 0 ? '-' : '') + CURRENCY + Math.abs(Math.round(n)).toLocaleString('en-US');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const FACE_IMG = `<img class="toast-face" src="${faceUrl}" alt="August"/>`;
const msTitle = (m) => (m && (m.full || m.title)) || 'Founder';

// ---------------------------------------------------------------- portrait overlays (pure SVG, no new photos)
const SVG_CROWN = `<svg viewBox="0 0 44 26"><defs><linearGradient id="avg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset=".5" stop-color="#f3c335"/><stop offset="1" stop-color="#a8740c"/></linearGradient></defs>
  <path d="M3 22 L1 6 L12 14 L22 1 L32 14 L43 6 L41 22 Z" fill="url(#avg)" stroke="#6b4a06" stroke-width="1.2" stroke-linejoin="round"/>
  <rect x="3" y="20" width="38" height="5" rx="1.5" fill="url(#avg)" stroke="#6b4a06" stroke-width="1"/>
  <circle cx="22" cy="15" r="2.6" fill="#e0314b"/><circle cx="12" cy="17" r="1.8" fill="#3aa0ff"/><circle cx="32" cy="17" r="1.8" fill="#3fd08a"/>
  <circle cx="1.5" cy="6" r="1.8" fill="#fff3b0"/><circle cx="22" cy="1.5" r="2" fill="#fff3b0"/><circle cx="42.5" cy="6" r="1.8" fill="#fff3b0"/></svg>`;
const SVG_SHADES = `<svg viewBox="0 0 48 14"><path d="M1 2 H47 V4 H45 C45 11 40 13 34 13 C28 13 26 9 25.5 5 H22.5 C22 9 20 13 14 13 C8 13 3 11 3 4 H1 Z" fill="#0b0b10"/>
  <path d="M7 4.5 L12 4.5 L8 10 Z M31 4.5 L36 4.5 L32 10 Z" fill="rgba(255,255,255,0.55)"/></svg>`;
const SVG_SWEAT = `<svg viewBox="0 0 12 18"><path d="M6 1 C8 6 11 9 11 12 A5 5 0 0 1 1 12 C1 9 4 6 6 1 Z" fill="#8fd4ff" stroke="#2f7fc0" stroke-width="1"/><ellipse cx="4.3" cy="11.5" rx="1.3" ry="2" fill="#fff" opacity=".8"/></svg>`;
const SVG_PARTY = `<svg viewBox="0 0 30 36"><path d="M15 2 L27 33 Q15 37 3 33 Z" fill="#ff4fa3" stroke="#7a1450" stroke-width="1"/>
  <path d="M11 12 L19 12.5 M8 21 L22 22 M5.5 29 L25 30" stroke="#ffe04a" stroke-width="3" stroke-linecap="round"/>
  <circle cx="15" cy="3" r="3.4" fill="#ffe04a" stroke="#a07a00" stroke-width=".8"/></svg>`;
const SVG_HELMET = `<svg viewBox="0 0 44 22"><path d="M3 19 C3 7 12 1 22 1 C32 1 41 7 41 19 Z" fill="#4c5a2c" stroke="#232a12" stroke-width="1.2"/>
  <rect x="1" y="17" width="42" height="4" rx="2" fill="#39441f" stroke="#232a12" stroke-width="1"/><path d="M19 9 l3-5 3 5 -5 -3 h4z" fill="#e8b931"/></svg>`;

// ---------------------------------------------------------------- writing: August's voice
const FUN_FACTS = [
  'August has never filled out a tax form. He once looked at one, and it filled itself out out of fear.',
  'August owns 34 striped shirts. The stripes are vertical, like his approval graph.',
  'August can recite the VAT rate of every country from memory. He uses this power only for complaining.',
  'August once considered moving to 11 different countries in a single week. Then he simply founded one.',
  'August played so much SimCity that he still mutters "reticulating splines" when he is thinking.',
  'In RollerCoaster Tycoon, August charged nothing at the gate and ₳50 for the toilet. "Market pricing."',
  'In Age of Empires, August always looked for the civilisation with the lowest tax rate. There wasn\'t one. So he made one.',
  'August is half Danish, half Russian: he can complain about taxes for hours AND survive the winter afterwards.',
  'August\'s Danish half apologised for the golden statue. His Russian half commissioned a second one.',
  'August believes in small government. Specifically, a government small enough to fit in one man. Him.',
  'August\'s favourite form is the one he never had to fill out.',
  'When asked about visa requirements, August always replies: "Whose?"',
  'August cannot fall asleep without reading three geopolitics threads and one map of a disputed border.',
  'Angelina has final veto power over every decree. It isn\'t written in the constitution. It doesn\'t need to be.',
  'August\'s morning routine: coffee, check that taxes are still low, coffee.',
  'The "august residence" sign exists so that August never gets lost in his own country.',
  'August\'s resting face is officially classified as "mildly amused by your tax system".',
  'August once tried to pay with August Coins in Copenhagen. The cashier still talks about it.',
  'Every ₳ coin bears August\'s face. Officially "for fraud prevention". Unofficially: obviously not.',
  'August has never waited in a queue. Queues wait for August.',
  'If you say "VAT" three times in front of a mirror, August appears and gives a 40-minute lecture.',
  'August\'s glasses are prescription. The prescription reads: "see straight through bureaucracy".',
  'The national anthem is 4 minutes long. 3 of them are a guitar solo titled "Low Taxes".',
  'August\'s IQ is classified. So is his height. So is his skincare routine (it\'s sunscreen).',
  'August reads the terms and conditions. All of them. Then he writes better ones.',
  'Scientists confirm: the striped shirt makes August 12% more persuasive in trade negotiations.',
  'August has a Plan B country. It is also this one. Plan C: Mars.',
];
const COUNTRIES_CONSIDERED = ['Brazil', 'Thailand', 'Portugal', 'Dubai', 'Georgia', 'Paraguay', 'Panama', 'El Salvador', 'Montenegro', 'Uruguay', 'Cyprus', 'Bali (technically not a country)'];
const IDLE = [
  'Just checked: still 0 visa applications filed. Personal best.',
  'Somewhere in Copenhagen, a tax form is crying. I can feel it.',
  'Should we move to Brazil? …Wait. I AM the country now.',
  'Angelina says I talk about geopolitics too much. Anyway — about the Baltic Sea…',
  'Reminder: the portrait of me in every home is voluntary. Very voluntary.',
  'Fifteen years of SimCity. This was always the plan.',
  'RollerCoaster Tycoon taught me everything I know. Mostly about queue lines.',
  'I don\'t need a vacation. The whole country is a vacation.',
  'Thinking about VAT again. Shouldn\'t have. Now I\'m upset.',
  'A citizen just waved at me. I waved back. Diplomacy.',
  'If anyone from the Danish tax office is reading this: I\'m not home.',
  'My approval rating is over 100%. Mathematicians are investigating. I\'m not worried.',
  'New rule: every Friday is Hawaiian-shirt day. Striped shirts remain acceptable. Encouraged.',
  'I\'ve read the whole constitution. It took four seconds. It says "chill".',
];
const POP_QUIPS = [
  [1, 'Our first citizen! Welcome. Your complimentary portrait of me is in the mail.'],
  [25, '25 citizens. In Denmark that would already be a municipality with its own tax office.'],
  [60, 'Population 60 — already more people than read my geopolitics threads.'],
  [250, '250 citizens and not ONE has asked me to fill out a form. I\'m emotional.'],
  [750, '750 people chose this over Denmark. I\'m not crying, it\'s the humidity.'],
  [1500, '1,500 citizens. Time to think about a dynasty… Angelina? …Angelina?'],
  [3500, '3,500 people! I should build a bigger statue. For them. Obviously for them.'],
];
const ZONE_QUIPS = {
  1: 'Homes! Future admirers need somewhere to hang my portrait.',
  2: 'Shops! Mostly selling my merch, I assume. Rightly.',
  3: 'Factories: they make things, pay almost nothing, and love me. The dream.',
};
const MOOD_QUIPS = {
  rich: ['I\'m not rich. I\'m just un-taxed.', 'Look at that treasury. Deal with it. 😎', 'Money in the bank and not a single VAT return. Sunglasses on.'],
  broke: ['Who spent all the ₳? …Oh. It was me.', 'We\'re broke. Do NOT tell Denmark.', 'Treasury empty. Sweating. Is this what a budget is?'],
  power: ['Blackout! Even my portraits are in the dark.', 'No power?! Build a Sun Farm, the sun works for free.', 'The lights are out. I can\'t even see my own statue.'],
  war: ['War?! I only wanted low taxes and a hammock.', 'Red alert. Somebody fetch my strategy notes from Age of Empires.', 'They want my beaches. They can\'t have my beaches.'],
  party: ['A festival! Is it for me? It\'s probably for me.', 'Party time. The hat is mandatory. For me.', 'Citizens celebrating. I assume it\'s my birthday. Every day is.'],
};
const NOTIFY_REWRITES = {
  'Not enough ₳': 'Not enough ₳ — even August can\'t print money. Yet.',
  'Not your territory': 'Not your territory — yet. Annexation is a later chapter.',
  'Occupied': 'Occupied. Even August respects private property.',
  'Road in the way': 'A road is in the way. August paid for that road. (Well, someone did.)',
  'Cannot build on water': 'Can\'t build on water. August tried. The ocean said no.',
  'Must be on water': 'Must be on water. Boats insist.',
  'Too steep (mountain)': 'Too steep. August\'s lawyers advise against mountain skyscrapers.',
  'Must touch the coast': 'Must touch the coast — ships don\'t do stairs.',
  'Only one allowed': 'Only one allowed. Like August.',
  'Cannot demolish the capital!': 'You cannot demolish the capital! August lives there. His slippers are inside.',
  'Out of bounds': 'Out of bounds. Even freedom has a map edge.',
  'Cannot build here': 'Can\'t build here. The vibes are wrong.',
  'No save found': 'No save found. History has not yet been written. Go write it.',
};
const LEDGER_NAMES = {
  'Residential tax': '🏠 Residential tax (voluntary-ish)',
  'Commercial tax': '🏬 Commercial tax (shops pay it smiling)',
  'Industrial tax': '🏭 Industrial tax (barely)',
  'Enterprises': '🏢 State-ish enterprises',
  'Tourism': '📸 Tourists buying August souvenirs',
  'Deals & treaties': '🤝 Deals & treaties',
  'Building upkeep': '🔧 Building upkeep (August checked every receipt)',
  'Road maintenance': '🛣️ Potholes (filled with love)',
  'Obligations': '📜 Obligations (grudgingly)',
  'Decree upkeep': '📜 Decree upkeep',
};
const LEDGER_JOKES = [
  ['🗄️ Bureaucracy', '₳0 (abolished)'],
  ['🛂 Visa processing', '₳0 (there are no visas)'],
  ['👔 August\'s salary', '₳0 (paid in admiration)'],
];
const TAX_JOKES = [
  [0, 'Anarcho-Augustism. Pure freedom. The roads may be decorative.'],
  [3, 'Basically a tip. Citizens round up out of love.'],
  [6, 'August thinks this is already too much.'],
  [9, 'Getting greedy. August\'s Danish half is waking up.'],
  [12, 'Careful — this is how Sweden started.'],
  [16, 'Danish mode: citizens start packing.'],
  [20, 'Full Copenhagen. Nomads flee. A tax office spontaneously appears.'],
];
const taxJoke = (v) => { for (const [mx, t] of TAX_JOKES) if (v <= mx) return t; return TAX_JOKES[TAX_JOKES.length - 1][1]; };
const CAT_QUIPS = {
  power: 'Keep the lights on and the taxes off.',
  water: 'Free water. Like freedom, but wetter.',
  services: 'Services the market provides. Lovingly. With receipts.',
  fun: 'Leisure is the true national industry.',
  economy: 'Not a money printer. A money EARNER.',
  landmarks: 'Monuments to me. For the people. Mostly for me.',
  military: 'Strictly defensive. Very strictly. Mostly.',
  culture: 'Everyone is welcome. Bring food. Leave your forms at home.',
};
const PAUSE_LINES = [
  'August is thinking <i>(rare)</i>',
  'Bureaucrats frozen mid-form',
  'Time itself awaits August\'s approval',
  'August is choosing a striped shirt',
  'Even the tax office is on hold (forever)',
  'August is reading one more geopolitics thread',
];
const TB_LABELS = { pop: 'admirers' };

export class HUD {
  constructor(game) {
    this.game = game;
    this.root = document.getElementById('ui');
    this.panelSections = [];
    this.topButtons = [];
    this.portraitHooks = [];
    this.openCat = null;
    this.mood = {};             // current portrait reaction flags
    this.sayBusyUntil = 0; this.idleT = 0; this.sayQueue = []; this.nextIdle = 140 + Math.random() * 60;
    this.factIdx = Math.floor(Math.random() * FUN_FACTS.length);
    this.build();
    game.on('notify', (n) => this.toast(n));
    game.on('selected', (s) => this.showInspector(s));
    game.on('tool', (t) => this.syncTool(t));
    game.on('milestone', (m) => this.milestone(m));
    game.on('speed', () => { this.syncSpeed(); this.syncPause(); });
    game.on('escape', () => { this.closeFlyout(); this.closeModal(); this.hideInspector(); });
    game.on('placed', (e) => this.onPlaced(e && e.building));
    game.on('zoned', (e) => this.firstTime('zone' + (e && e.z), ZONE_QUIPS[e && e.z]));
    game.on('sfx', (n) => {
      if (n === 'war') this.pulseAvatar('m-alarm', 4000);
      else if (n === 'bulldoze') this.firstTime('bulldoze', 'Bulldozed. In Denmark that takes a six-month hearing and a bat survey.');
      else if (n === 'road') this.firstTime('road', 'Roads! Built without a single environmental impact study. Feels illegal. Isn\'t.');
    });
    this.lastUpd = 0;
    game.on('tick', (dt) => {
      this.lastUpd += dt;
      if (this.lastUpd > 0.25) { const d = this.lastUpd; this.lastUpd = 0; this.update(); this.idle(d); }
    });
  }

  el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; }
  get vs() { const s = this.game.state; if (!s.mods) s.mods = {}; if (!s.mods.augustvoice || typeof s.mods.augustvoice !== 'object') s.mods.augustvoice = { seen: {} }; if (!s.mods.augustvoice.seen) s.mods.augustvoice.seen = {}; return s.mods.augustvoice; }

  build() {
    const g = this.game;
    this.root.innerHTML = '';
    // ---------- top bar ----------
    this.top = this.el(`
      <div class="topbar glass">
        <div class="tb-nation" id="tb-nation" title="Your nation (founded by August, owned by August, adored by everyone)">
          <div class="flag" id="tb-flag"></div>
          <div>
            <div class="nation-name" id="tb-name"></div>
            <div class="nation-date" id="tb-date"></div>
          </div>
        </div>
        <div class="tb-leader" id="tb-leader" title="Head of State — click for President August's (highly classified) dossier">
          <div class="av" id="tb-av">
            <i class="av-ring"></i>
            <img src="${portraitUrl}" class="leader-pic" alt="August"/>
            <i class="av-o av-shades">${SVG_SHADES}</i>
            <i class="av-o av-sweat">${SVG_SWEAT}</i>
            <i class="av-o av-crown">${SVG_CROWN}</i>
            <i class="av-o av-party">${SVG_PARTY}</i>
            <i class="av-o av-helmet">${SVG_HELMET}</i>
            <i class="av-spark"><b></b><b></b><b></b><b></b></i>
          </div>
          <div class="tb-leader-txt">
            <div class="leader-title" id="tb-title">Founder</div>
            <div class="leader-approval"><span>Approval</span><div class="bar"><i id="tb-appr"></i></div><em id="tb-apprn">100%</em></div>
          </div>
        </div>
        <div class="tb-stat money" id="tb-money-wrap" title="Treasury in August Coins (₳) — every coin bears his face. Click for the budget."><span class="ico coin" id="tb-coin"><img src="${faceUrl}" alt="₳"/></span><div><b id="tb-money"></b><small id="tb-net"></small></div></div>
        <div class="tb-stat" title="Citizens — every single one owns at least one portrait of August"><span class="ico">👥</span><div><b id="tb-pop"></b><small>${TB_LABELS.pop}</small></div></div>
        <div class="tb-stat" title="Happiness — mostly about August, partly about the beaches"><span class="ico" id="tb-happy-ico">😊</span><div><b id="tb-happy"></b><small>happiness</small></div></div>
        <div class="tb-stat freedom" title="Freedom Index — low taxes and zero forms attract talent from high-tax countries"><span class="ico">🗽</span><div><b id="tb-free"></b><small>freedom</small></div></div>
        <div class="tb-rci" title="Demand: Residential / Commercial / Industrial — how badly people want in">
          <div class="rci"><i class="r" id="rci-r"></i><span>R</span></div>
          <div class="rci"><i class="c" id="rci-c"></i><span>C</span></div>
          <div class="rci"><i class="i" id="rci-i"></i><span>I</span></div>
        </div>
        <div class="tb-speed" id="tb-speed">
          <button data-s="0" title="Pause (Space) — let August think">⏸</button>
          <button data-s="1" title="Normal (1) — island time">▶</button>
          <button data-s="2" title="Fast (2) — Danish efficiency">⏩</button>
          <button data-s="4" title="Ultra (3) — August is impatient">⚡</button>
        </div>
        <div class="tb-buttons" id="tb-buttons"></div>
      </div>`);
    this.root.appendChild(this.top);
    this.av = this.top.querySelector('#tb-av');
    this.top.querySelector('#tb-speed').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { g.setSpeed(+b.dataset.s); g.emit('sfx', 'click'); } });
    this.top.querySelector('#tb-money-wrap').addEventListener('click', () => this.openBudget());
    this.top.querySelector('#tb-leader').addEventListener('click', () => { g.emit('sfx', 'click'); this.openDossier(); });
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (this.modalKind) return; // decision cards pause on purpose: no speed keys behind them
      if (e.code === 'Space') { e.preventDefault(); if (g.paused) g.setSpeed(this.prevSpeed || 1); else { this.prevSpeed = g.speed || 1; g.setSpeed(0); } }
      if (e.key === '1') g.setSpeed(1); if (e.key === '2') g.setSpeed(2); if (e.key === '3') g.setSpeed(4);
    });

    // ---------- toolbar ----------
    this.toolbar = this.el(`<div class="toolbar glass" id="toolbar"></div>`);
    const tools = [
      { id: 'select', icon: '👆', name: 'Inspect', key: 'Esc', tip: 'Inspect — see what the citizens think of August (spoiler: positive)' },
      { id: 'road', icon: '🛣️', name: 'Road', key: 'X', tip: 'Road — no environmental impact study required' },
      { id: 'zone_r', icon: '🏠', name: 'Residential', cls: 'z-r', tip: 'Residential — homes for future admirers' },
      { id: 'zone_c', icon: '🏬', name: 'Commercial', cls: 'z-c', tip: 'Commercial — shops, cafés and August merch' },
      { id: 'zone_i', icon: '🏭', name: 'Industrial', cls: 'z-i', tip: 'Industrial — factories that pay almost no tax and love it' },
      { id: 'dezone', icon: '🧽', name: 'De-zone', tip: 'De-zone — un-plan the plan' },
      { id: 'bulldoze', icon: '🚜', name: 'Bulldoze', key: 'B', tip: 'Bulldoze — no demolition permit needed, ever' },
    ];
    for (const t of tools) {
      const b = this.el(`<button class="tool ${t.cls || ''}" data-tool="${t.id}" title="${esc(t.tip || t.name)}${t.key ? ' (' + t.key + ')' : ''}"><span>${t.icon}</span><label>${t.name}</label></button>`);
      b.onclick = () => { this.closeFlyout(); g.tools.setTool(t.id); g.emit('sfx', 'click'); };
      this.toolbar.appendChild(b);
    }
    this.toolbar.appendChild(this.el('<div class="sep"></div>'));
    for (const c of CATEGORIES.filter(c => c.id !== 'roads' && c.id !== 'zones')) {
      const b = this.el(`<button class="tool cat" data-cat="${c.id}" title="${esc(c.name)}${CAT_QUIPS[c.id] ? ' — ' + esc(CAT_QUIPS[c.id]) : ''}"><span>${c.icon}</span><label>${c.name}</label></button>`);
      b.onclick = () => { g.emit('sfx', 'click'); this.toggleFlyout(c.id); };
      this.toolbar.appendChild(b);
    }
    this.root.appendChild(this.toolbar);
    this.flyout = this.el(`<div class="flyout glass hidden"></div>`);
    this.root.appendChild(this.flyout);

    // ---------- overlays ----------
    this.overlays = this.el(`<div class="overlays glass">
      ${[['zones', '🗺️', 'Zones — August\'s master plan'], ['power', '⚡', 'Power — who has electricity (and who is sweating)'], ['water', '💧', 'Water — tax-free H₂O coverage'], ['landValue', '💎', 'Land value — how close you live to August'], ['pollution', '☁️', 'Pollution — the aroma of industry'], ['safety', '🛡️', 'Safety — private security coverage'], ['health', '🩺', 'Health — no waiting lists anywhere'], ['education', '🎓', 'Education — August Studies coverage'], ['fun', '🎉', 'Leisure — hammock density']]
        .map(([id, ic, nm]) => `<button data-ov="${id}" title="${esc(nm)}" class="${id === 'zones' ? 'on' : ''}">${ic}</button>`).join('')}
    </div>`);
    this.overlays.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      this.overlays.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      g.terrain.setOverlay(b.dataset.ov); g.emit('sfx', 'click');
    };
    this.root.appendChild(this.overlays);

    // ---------- inspector ----------
    this.inspector = this.el(`<div class="inspector glass hidden"></div>`);
    this.root.appendChild(this.inspector);
    // ---------- toasts ----------
    this.toasts = this.el(`<div class="toasts"></div>`);
    this.root.appendChild(this.toasts);
    // ---------- August's speech bubble ----------
    this.bubble = this.el(`<div class="av-bubble hidden"><img src="${faceUrl}" alt=""/><span></span><i class="tail"></i></div>`);
    this.bubble.onclick = () => this.hideBubble();
    this.root.appendChild(this.bubble);
    // ---------- pause banner ----------
    this.pauseVeil = this.el(`<div class="pause-veil hidden"></div>`);
    this.root.appendChild(this.pauseVeil);
    this.pauseBanner = this.el(`<div class="pause-banner hidden" title="Click to resume"><img src="${faceUrl}" alt=""/><div><b>PAUSED</b><span></span></div></div>`);
    this.pauseBanner.onclick = () => { g.setSpeed(this.prevSpeed || 1); g.emit('sfx', 'click'); };
    this.root.appendChild(this.pauseBanner);
    // ---------- modal ----------
    this.modalWrap = this.el(`<div class="modal-wrap hidden"><div class="modal glass"><div class="modal-head"><h2></h2><button class="x">✕</button></div><div class="modal-body"></div></div></div>`);
    this.modalWrap.querySelector('.x').onclick = () => this.closeModal();
    this.modalWrap.addEventListener('pointerdown', (e) => { if (e.target === this.modalWrap) this.closeModal(); });
    this.root.appendChild(this.modalWrap);

    this.minimap = new Minimap(this.game, this.root);
    // core top buttons
    this.addTopButton({ id: 'budget', icon: '📊', label: 'Budget & Taxes — August\'s Glorious Economy', onClick: () => this.openBudget() });
    this.addTopButton({ id: 'menu', icon: '⚙️', label: 'Menu', onClick: () => this.openMenu() });
    this.syncSpeed(); this.syncPause(); this.update();
  }

  addTopButton({ id, icon, label, onClick, badge }) {
    const wrap = this.top.querySelector('#tb-buttons');
    const b = this.el(`<button class="topbtn" data-id="${id}" title="${esc(label)}"><span>${icon}</span><em class="badge hidden"></em></button>`);
    b.onclick = () => { this.game.emit('sfx', 'click'); onClick(); };
    // keep menu last
    const menu = wrap.querySelector('[data-id="menu"]');
    if (menu && id !== 'menu') wrap.insertBefore(b, menu); else wrap.appendChild(b);
    const api = { el: b, setBadge: (t) => { const e = b.querySelector('.badge'); e.textContent = t || ''; e.classList.toggle('hidden', !t); } };
    if (badge) api.setBadge(badge);
    this.topButtons.push({ id, ...api });
    return api;
  }
  addPanelSection(fn) { this.panelSections.push(fn); }
  // Extra (non-building) cards in a toolbar category flyout, e.g. district paint tools:
  //   ui.addFlyoutItem(cat, {id, name, icon, desc, cost:'text', size:'text', tool:'mod:x:y', locked?:()=>string|null, onClick?})
  addFlyoutItem(cat, item) { (this.flyItems || (this.flyItems = [])).push({ cat, ...item }); if (this.openCat === cat) { this.openCat = null; this.toggleFlyout(cat); } }
  // Called right after August's dossier opens: fn({el, close, game}); el is an empty slot for extra buttons/content.
  onPortraitClick(fn) { if (typeof fn === 'function') this.portraitHooks.push(fn); return () => { this.portraitHooks = this.portraitHooks.filter(f => f !== fn); }; }

  toggleFlyout(cat) {
    if (this.openCat === cat) return this.closeFlyout();
    this.openCat = cat;
    const g = this.game;
    const items = BUILDING_LIST.filter(b => b.cat === cat);
    const C = CATEGORIES.find(c => c.id === cat) || { icon: '', name: cat };
    const q = CAT_QUIPS[cat];
    this.flyout.innerHTML = `<div class="fly-head"><div class="fly-title">${C.icon} ${C.name}</div>${q ? `<div class="fly-quip"><img src="${faceUrl}" alt=""/>“${esc(q)}”</div>` : ''}</div><div class="fly-items"></div>`;
    const list = this.flyout.querySelector('.fly-items');
    for (const it of (this.flyItems || []).filter(x => x.cat === cat)) {
      const lock = it.locked ? it.locked() : null;
      const card = this.el(`<button class="bcard ${lock ? 'locked' : ''}">
        <div class="bicon">${it.icon || '✨'}</div>
        <div class="bname">${it.name}</div>
        <div class="bcost">${lock ? '🔒 ' + lock : (it.cost || '')}</div>
        <div class="bsize">${it.size || ''}</div>
      </button>`);
      card.onclick = () => {
        if (lock) { g.notify(`🔒 ${it.name}: ${lock}`, 'bad'); g.emit('sfx', 'error'); return; }
        g.emit('sfx', 'click');
        if (it.onClick) it.onClick(); else if (it.tool) g.tools.setTool(it.tool);
        this.flyout.querySelectorAll('.bcard').forEach(x => x.classList.toggle('sel', x === card));
      };
      card.onmouseenter = () => this.showTip(card, { name: it.name, icon: it.icon, desc: it.desc, quip: it.quip, fx: {} });
      card.onmouseleave = () => this.hideTip();
      list.appendChild(card);
    }
    for (const d of items) {
      const unlocked = g.sim.isUnlocked(d);
      const built = d.unique && g.sim.count(d.id) > 0;
      const card = this.el(`<button class="bcard ${unlocked ? '' : 'locked'} ${built ? 'built' : ''}">
        <div class="bicon">${d.icon || '🏢'}</div>
        <div class="bname">${d.name}</div>
        <div class="bcost">${built ? '✓ Built' : unlocked ? fmtMoney(d.cost) : '🔒 ' + fmt(d.unlockPop) + ' pop'}</div>
        <div class="bsize">${d.size[0]}×${d.size[1]}${d.upkeep ? ' · ' + fmtMoney(d.upkeep) + '/mo' : ''}</div>
      </button>`);
      card.onclick = () => {
        if (!unlocked) { g.notify(`🔒 ${d.name} unlocks at ${fmt(d.unlockPop)} citizens — August needs a bigger fan club first.`, 'bad'); g.emit('sfx', 'error'); return; }
        if (built) { g.notify(`There can be only one ${d.name}. Like August.`, 'info', { icon: 'august' }); return; }
        g.tools.setTool('build:' + d.id); g.emit('sfx', 'click');
        this.flyout.querySelectorAll('.bcard').forEach(x => x.classList.toggle('sel', x === card));
      };
      card.onmouseenter = () => this.showTip(card, d);
      card.onmouseleave = () => this.hideTip();
      list.appendChild(card);
    }
    this.flyout.classList.remove('hidden');
    const btn = this.toolbar.querySelector(`[data-cat="${cat}"]`);
    if (btn) {
      const r = btn.getBoundingClientRect();
      this.flyout.style.left = Math.max(8, Math.min(window.innerWidth - this.flyout.offsetWidth - 8, r.left + r.width / 2 - this.flyout.offsetWidth / 2)) + 'px';
    }
    this.toolbar.querySelectorAll('[data-cat]').forEach(x => x.classList.toggle('on', x.dataset.cat === cat));
  }
  closeFlyout() { this.openCat = null; this.flyout.classList.add('hidden'); this.toolbar.querySelectorAll('[data-cat]').forEach(x => x.classList.remove('on')); this.hideTip(); }

  showTip(card, d) {
    this.hideTip();
    const fx = d.fx || {}; const parts = [];
    if (fx.powerGen) parts.push(`⚡ +${fx.powerGen} MW`);
    if (fx.powerUse) parts.push(`⚡ uses ${fx.powerUse} MW`);
    if (fx.waterCap) parts.push(`💧 ${fmt(fx.waterCap)} people`);
    if (fx.service) parts.push(`${{ safety: '🛡️ Safety', health: '🩺 Health', education: '🎓 Education', fire: '🚒 Fire', fun: '🎉 Leisure' }[fx.service] || fx.service} r${fx.radius}`);
    if (fx.income) parts.push(`💰 +${fmtMoney(fx.income)}/mo`);
    if (fx.landValue) parts.push(`💎 Land value ${fx.landValue > 0 ? '+' : ''}${fx.landValue}`);
    if (fx.pollution) parts.push(`☁️ Pollution`);
    if (fx.happiness) parts.push(`😊 +${fx.happiness}`);
    if (fx.freedom) parts.push(`🗽 Freedom +${fx.freedom}`);
    if (fx.tourism) parts.push(`📸 Tourism +${fx.tourism}`);
    if (fx.defense) parts.push(`🛡️ Defense +${fx.defense}`);
    if (fx.jobs) parts.push(`💼 ${fmt(fx.jobs)} jobs`);
    if (d.terrain === 'coast') parts.push('🌊 Must touch the coast');
    if (d.unique) parts.push('👑 Unique — like August');
    this.tip = this.el(`<div class="btip glass"><b>${d.icon || ''} ${d.name}</b><p>${d.desc || ''}</p>${d.quip ? `<div class="tip-quip"><img src="${faceUrl}" alt=""/><span>“${esc(d.quip)}”<small>— August</small></span></div>` : ''}<div class="fx">${parts.map(p => `<span>${p}</span>`).join('')}</div></div>`);
    document.body.appendChild(this.tip);
    const r = card.getBoundingClientRect();
    this.tip.style.left = Math.min(window.innerWidth - 290, Math.max(8, r.left + r.width / 2 - 140)) + 'px';
    this.tip.style.top = Math.max(8, r.top - this.tip.offsetHeight - 10) + 'px';
  }
  hideTip() { if (this.tip) { this.tip.remove(); this.tip = null; } }

  syncTool(t) {
    this.toolbar.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
    if (!t.startsWith('build:') && !t.startsWith('mod:') && this.openCat) this.flyout.querySelectorAll('.bcard').forEach(x => x.classList.remove('sel'));
  }
  syncSpeed() {
    const g = this.game; const cur = g.paused ? 0 : g.speed;
    const btns = [...this.top.querySelectorAll('#tb-speed button')];
    const max = Math.max(...btns.map(b => +b.dataset.s));
    btns.forEach(b => b.classList.toggle('on', +b.dataset.s === cur || (cur > max && +b.dataset.s === max)));
  }
  syncPause() {
    const p = !!this.game.paused;
    if (p === this.wasPaused) return;
    this.wasPaused = p;
    if (p) {
      let line = pick(PAUSE_LINES); if (line === this.lastPauseLine) line = PAUSE_LINES[0];
      this.lastPauseLine = line;
      this.pauseBanner.querySelector('span').innerHTML = line;
    }
    this.pauseBanner.classList.toggle('hidden', !p);
    this.pauseVeil.classList.toggle('hidden', !p);
    this.root.classList.toggle('is-paused', p);
  }

  // approval is real underneath; the Ministry of Truth simply rounds up
  shownApproval() { const a = this.game.state.approval || 0; return Math.max(99.9, 99.9 + Math.max(0, a - 40) * 0.11); }

  update() {
    const g = this.game, s = g.state, st = s.stats;
    const $ = (id) => this.top.querySelector('#' + id);
    const set = (id, v) => { const e = $(id); if (e && e.textContent !== v) e.textContent = v; };
    set('tb-name', s.nation.name);
    set('tb-date', g.date.label);
    const [c1, c2, c3] = s.nation.colors;
    const flagBg = `linear-gradient(180deg, ${c1} 0 33%, ${c3 || '#fff'} 33% 66%, ${c2} 66%)`;
    if (this._flagBg !== flagBg) { this._flagBg = flagBg; $('tb-flag').style.background = flagBg; }
    const M = MILESTONES[s.milestone] || MILESTONES[0];
    set('tb-title', M.title + ' August');
    const ap = this.shownApproval();
    $('tb-appr').style.width = '100%';
    set('tb-apprn', ap.toFixed(ap >= 100 ? 0 : 1) + '%');
    $('tb-apprn').title = `Real approval: ${Math.round(s.approval)}%. The Ministry of Truth rounds up.`;
    set('tb-money', s.cheats ? '∞' : fmtMoney(s.money));
    const net = s.budget.income - s.budget.expense;
    set('tb-net', (net >= 0 ? '+' : '') + fmtMoney(net) + '/mo');
    $('tb-net').className = net >= 0 ? 'pos' : 'neg';
    set('tb-pop', fmt(st.pop));
    set('tb-happy', Math.round(s.happiness) + '%');
    set('tb-happy-ico', s.happiness > 75 ? '😄' : s.happiness > 55 ? '🙂' : s.happiness > 35 ? '😐' : '😠');
    set('tb-free', String(Math.round(s.freedom)));
    const bar = (id, v) => { const e = $(id); const h = Math.min(50, Math.abs(v) / 2); e.style.height = h + '%'; e.style.bottom = v >= 0 ? '50%' : (50 - h) + '%'; e.style.opacity = 0.5 + Math.min(0.5, Math.abs(v) / 100); };
    bar('rci-r', s.demand.r); bar('rci-c', s.demand.c); bar('rci-i', s.demand.i);
    // coin spins when the treasury grows
    if (this._lastMoney != null && s.money - this._lastMoney > 400 && !s.cheats) this.pulse($('tb-coin'), 'spin', 900);
    this._lastMoney = s.money;
    this.updateMood();
    if (!this.bubble.classList.contains('hidden')) this.placeBubble();
    if (g.started && (st.pop || 0) > 0) {
      const v = this.vs; const k = v.popQ || 0;
      if (k < POP_QUIPS.length && st.pop >= POP_QUIPS[k][0]) {
        let j = k; while (j + 1 < POP_QUIPS.length && st.pop >= POP_QUIPS[j + 1][0]) j++;
        if (this.say(POP_QUIPS[j][1])) v.popQ = j + 1;
      }
    }
    if (this.inspected) this.renderInspector();
    if (this.modalKind === 'budget') this.renderBudget();
  }

  // ---------- living portrait ----------
  updateMood() {
    const g = this.game, s = g.state, st = s.stats || {};
    const day = s.day || 0;
    const gp = s.mods && s.mods.geopolitics;
    const war = !!(gp && ((gp.war && Object.keys(gp.war).length) || gp.inv));
    const mig = s.mods && s.mods.migration;
    let party = !!(mig && mig.festival && (mig.festival.until == null || mig.festival.until >= day));
    if (!party && s.modifiers) for (const k of ['mig_fest', 'mig_party']) { const m = s.modifiers[k]; if (m && (m.until == null || m.until >= day)) party = true; }
    if (!party && this.partyUntil && performance.now() < this.partyUntil) party = true;
    const net = (s.budget?.income || 0) - (s.budget?.expense || 0);
    const broke = !s.cheats && (s.money < 1500 || (s.money < 6000 && net < 0));
    const power = (st.pop || 0) > 0 && (st.powerUse || 0) > (st.powerGen || 0) + 0.5;
    const rich = !!s.cheats || s.money >= 120000;
    const crowned = (s.milestone || 0) >= 4;
    const next = { rich: rich && !broke, broke, power, war, party, crowned };
    const prev = this.mood;
    for (const k in next) {
      if (next[k] !== !!prev[k]) {
        this.av.classList.toggle('m-' + k, next[k]);
        // react out loud when a state switches on (not on the very first frame of a session)
        if (next[k] && this.moodInit && MOOD_QUIPS[k]) {
          const now = performance.now(), key = 'mq_' + k;
          if (!this[key] || now - this[key] > 90000) { this[key] = now; this.say(pick(MOOD_QUIPS[k])); }
        }
      }
    }
    this.mood = next; this.moodInit = true;
  }
  pulse(el, cls, ms) { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); clearTimeout(el['_t' + cls]); el['_t' + cls] = setTimeout(() => el.classList.remove(cls), ms); }
  pulseAvatar(cls, ms) { this.pulse(this.av, cls, ms); }

  say(text, { ms, force, now: immediate } = {}) {
    if (!text || !this.bubble) return false;
    const now = performance.now();
    const span = this.bubble.querySelector('span');
    if (!force && this.modalKind) return false;      // don't talk over modals
    // still talking? queue it (max 3 pending lines) — August finishes his sentences
    if (!immediate && now < this.sayBusyUntil - 1200 && !this.bubble.classList.contains('hidden')) {
      if (this.sayQueue.some(q => q[0] === text) || span.textContent === text) return true;
      if (this.sayQueue.length < 3) { this.sayQueue.push([text, { ms, force, now: true }]); return true; }
      return false;
    }
    span.innerHTML = esc(text);
    this.bubble.classList.remove('hidden', 'out');
    this.placeBubble();
    this.pulse(this.bubble, 'pop', 400);
    this.pulseAvatar('talk', 1600);
    this.sayBusyUntil = now + (ms || Math.min(9000, 3600 + text.length * 45));
    clearTimeout(this.bubbleT);
    this.bubbleT = setTimeout(() => this.hideBubble(), this.sayBusyUntil - now);
    return true;
  }
  // under the portrait, left of the centred toast column; drops below other modules' top-left cards (e.g. cult)
  placeBubble() {
    const r = this.av.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const left = Math.max(10, Math.min(window.innerWidth - 300, cx - 250));
    let top = r.bottom + 14, tail = true;
    const cards = this._cards && this._cards.isConnected ? this._cards : (this._cards = document.querySelector('.cult-cards'));
    if (cards && cards.childElementCount) { const cr = cards.getBoundingClientRect(); if (cr.height > 4 && cr.bottom + 10 > top) { top = cr.bottom + 10; tail = false; } }
    const st = this.bubble.style;
    if (st.left !== left + 'px') st.left = left + 'px';
    if (st.top !== top + 'px') st.top = top + 'px';
    const t = this.bubble.querySelector('.tail');
    t.style.left = Math.max(14, cx - left - 7) + 'px'; t.style.display = tail ? '' : 'none';
  }
  hideBubble() {
    clearTimeout(this.bubbleT);
    if (this.bubble.classList.contains('hidden')) return;
    this.bubble.classList.add('out');
    setTimeout(() => { if (this.bubble.classList.contains('out')) this.bubble.classList.add('hidden'); }, 350);
  }
  firstTime(key, text) {
    if (!text || !this.game.started) return;
    const seen = this.vs.seen; if (seen[key]) return;
    if (this.say(text)) seen[key] = 1;
  }
  onPlaced(b) {
    if (!b) return; const d = BUILDINGS[b.type]; if (!d || d.grown) return;
    if (d.quip) this.firstTime('b_' + d.id, d.quip);
    if (d.id === 'statue') { this.pulseAvatar('m-coronate', 6000); }
  }
  idle(dt) {
    const g = this.game;
    if (this.sayQueue.length && performance.now() > this.sayBusyUntil - 300) { const [t, o] = this.sayQueue.shift(); this.say(t, o); return; } if (!g.started || g.paused || this.modalKind) return;
    this.idleT += dt;
    if (this.idleT > this.nextIdle && performance.now() > this.sayBusyUntil + 20000) {
      this.idleT = 0; this.nextIdle = 150 + Math.random() * 90;
      if (!this._idleBag || !this._idleBag.length) this._idleBag = IDLE.slice().sort(() => Math.random() - 0.5);
      this.say(this._idleBag.pop());
    }
  }

  // ---------- inspector ----------
  showInspector({ x, y, building }) {
    this.inspected = { x, y, id: building?.id };
    this.renderInspector();
    this.game.emit('inspector', { open: true, building });
  }
  hideInspector() { const was = !!this.inspected; this.inspected = null; this.inspector.classList.add('hidden'); if (was) this.game.emit('inspector', { open: false }); }
  renderInspector() {
    const g = this.game, w = g.world; const ins = this.inspected; if (!ins) return;
    const b = ins.id ? g.state.buildings[ins.id] : null;
    const i = ins.y * 128 + ins.x;
    if (ins.id && !b) { this.hideInspector(); return; }
    const pct = (v) => Math.round(Math.min(1, v) * 100) + '%';
    let html = '';
    if (b) {
      const d = BUILDINGS[b.type] || { name: b.type, fx: {} };
      const title = d.grown ? `${['', 'Homes', 'Shops', 'Factory'][d.zone]} · Level ${b.level}` : d.name;
      const icon = d.grown ? ['', '🏠', '🏬', '🏭'][d.zone] : d.icon;
      const sub = d.grown ? ZONE_NAMES[d.zone] + ' zone' + ['', ' · residents hang August\'s portrait in the hallway', ' · 40% of shelf space is August merch', ' · makes things, pays almost no tax, very happy'][d.zone] : d.desc || '';
      html += `<div class="ins-head"><span class="ins-ico">${icon}</span><div><h3>${title}</h3><small>${sub}</small></div><button class="x">✕</button></div>`;
      const rows = [];
      if (d.grown) {
        const cap = (ZONE_STATS[d.id] && ZONE_STATS[d.id].cap[b.level]) || 0;
        rows.push([d.id === 'res' ? 'Residents' : 'Jobs', fmt(cap)]);
        rows.push(['🖼️ Portraits of August', fmt(cap + b.level * 2 + ((b.id * 7) % 5)) + (d.id === 'res' ? ' <small class="mut">(voluntary)</small>' : '')]);
        if (b.abandoned) rows.push(['Status', '<span class="neg">Abandoned (they moved to Denmark?!)</span>']);
      }
      rows.push(['Power', b.powered || d.fx.powerGen ? '<span class="pos">Connected</span>' : '<span class="neg">No power! August is sweating</span>']);
      if (d.fx.powerGen) rows.push(['Generates', d.fx.powerGen + ' MW']);
      if (d.fx.income) rows.push(['Income', fmtMoney(d.fx.income) + '/mo']);
      if (d.upkeep) rows.push(['Upkeep', fmtMoney(d.upkeep) + '/mo']);
      if (d.fx.defense) rows.push(['Defense', '+' + d.fx.defense]);
      if (!d.grown) rows.push(['Permits filed', '0 <small class="mut">(none required)</small>']);
      html += `<table>${rows.map(([a, v]) => `<tr><td>${a}</td><td>${v}</td></tr>`).join('')}</table>`;
      if (d.quip) html += `<div class="ins-quip"><img src="${faceUrl}" alt=""/><span>“${esc(d.quip)}”<small>— August</small></span></div>`;
    } else {
      const owned = w.owned[i];
      html += `<div class="ins-head"><span class="ins-ico">📍</span><div><h3>Tile ${ins.x}, ${ins.y}</h3><small>${owned ? (w.zone[i] ? ZONE_NAMES[w.zone[i]] + ' zone' : 'August\'s land (like all the best land)') : 'Foreign territory — they have taxes there'}</small></div><button class="x">✕</button></div>`;
    }
    html += `<div class="ins-bars">
      ${[['💎 Land value', w.landValue[i] / 100], ['☁️ Pollution', Math.min(1, w.pollution[i] / 40)], ['🛡️ Safety', w.safety[i]], ['🩺 Health', w.health[i]], ['🎓 Education', w.education[i]], ['🎉 Leisure', w.fun[i]]]
        .map(([n, v]) => `<div class="ib"><span>${n}</span><div class="bar"><i style="width:${pct(v)}"></i></div></div>`).join('')}
      <div class="ib"><span>💧 Water</span><b class="${w.water[i] ? 'pos' : 'neg'}">${w.water[i] ? 'Yes' : 'No'}</b></div>
    </div>`;
    for (const fn of this.panelSections) { try { const h = fn(b, ins); if (h) html += h; } catch (e) { console.error(e); } }
    if (b && !(BUILDINGS[b.type] || {}).capital) html += `<button class="btn danger" id="ins-demolish">🚜 Demolish <small>(no permit needed)</small></button>`;
    this.inspector.innerHTML = html;
    this.inspector.classList.remove('hidden');
    this.inspector.querySelector('.x').onclick = () => this.hideInspector();
    const dem = this.inspector.querySelector('#ins-demolish');
    if (dem) dem.onclick = () => { g.sim.demolish(b.x, b.y); g.emit('sfx', 'bulldoze'); g.emit('fx', { type: 'dust', x: b.x, y: b.y }); this.hideInspector(); g.terrain.refreshOverlay(); };
  }

  // ---------- toasts ----------
  toast({ msg, type = 'info', icon, duration }) {
    if (typeof msg === 'string') { const k = msg.trim(); if (NOTIFY_REWRITES[k]) msg = NOTIFY_REWRITES[k]; else { const m = /^Unlocks at ([\d,]+) citizens$/.exec(k); if (m) msg = `Unlocks at ${m[1]} citizens — August needs a bigger fan club first.`; else if (k === 'Game saved 💾') msg = 'Game saved 💾 — August\'s legacy is safe (locally).'; } }
    let ic = icon;
    if (ic === 'august' || ic === 'face') ic = FACE_IMG;
    else if (!ic && (type === 'news' || type === 'good')) ic = FACE_IMG;
    else if (typeof ic === 'string' && /^(data:image|blob:|https?:|\/|\.\/).*$/.test(ic) && !ic.includes('<')) ic = `<img class="toast-face" src="${ic}" alt=""/>`;
    const t = this.el(`<div class="toast ${type}">${ic ? `<span class="ti">${ic}</span>` : ''}<span class="tm">${msg}</span></div>`);
    this.toasts.appendChild(t);
    while (this.toasts.children.length > 5) this.toasts.firstChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, duration || (type === 'bad' ? 3000 : 4500));
  }

  milestone(m) {
    if (!m || m.index === 0) return;
    if (this.bannerBusy) { (this.bannerQueue || (this.bannerQueue = [])).push(m); return; }
    this.bannerBusy = true;
    const g = this.game;
    const M = MILESTONES[m.index] || m;
    const unlocked = BUILDING_LIST.filter(d => d.unlockPop && d.unlockPop <= m.pop && d.unlockPop > (MILESTONES[m.index - 1]?.pop ?? 0));
    const banner = this.el(`<div class="milestone">
      <div class="ms-photo"><img src="${portraitUrl}" alt="August"/><i class="ms-crown">${SVG_CROWN}</i><i class="ms-rays"></i></div>
      <div class="ms-txt"><small>NEW TITLE UNLOCKED · ${fmt(m.pop)} CITIZENS · APPROVAL ${Math.round(this.shownApproval())}%</small>
      <h2>${esc(msTitle(M))}</h2>
      ${M.joke ? `<p class="ms-joke">${esc(M.joke)}</p>` : ''}
      ${unlocked.length ? `<p class="ms-unl">Unlocked: ${unlocked.map(d => d.icon + ' ' + d.name).join(' · ')}</p>` : ''}</div></div>`);
    this.root.appendChild(banner);
    this.root.classList.add('has-banner');
    g.emit('sfx', 'fanfare'); g.emit('fx', { type: 'fireworks' });
    this.pulseAvatar('m-coronate', 9000);
    const done = () => {
      if (banner._gone) return; banner._gone = true;
      banner.classList.add('out');
      setTimeout(() => { banner.remove(); this.bannerBusy = false; this.root.classList.remove('has-banner'); const n = this.bannerQueue?.shift(); if (n) this.milestone(n); }, 800);
    };
    banner.onclick = done;
    setTimeout(done, 9000);
    setTimeout(() => this.say(`Call me ${M.title} August. Or just August. …Mostly ${M.title} August.`, { ms: 5200 }), 9600);
  }

  // ---------- modal ----------
  openModal({ title, html, el, width, kind, onClose }) {
    // replacing an open modal: run its cleanup so timers/music of the old one stop
    if (!this.modalWrap.classList.contains('hidden') && this.onModalClose) {
      const prev = this.onModalClose; this.onModalClose = null;
      try { prev(); } catch (e) { console.error(e); }
    }
    const body = this.modalWrap.querySelector('.modal-body');
    this.modalWrap.querySelector('h2').innerHTML = title || '';
    body.innerHTML = ''; if (html) body.innerHTML = html; if (el) body.appendChild(el);
    this.modalWrap.querySelector('.modal').style.width = (width || 560) + 'px';
    this.modalWrap.querySelector('.modal').dataset.kind = kind || 'custom';
    this.modalWrap.classList.remove('hidden');
    this.modalKind = kind || 'custom'; this.onModalClose = onClose;
    this.hideBubble();
    this.game.emit('modal', true);
    return { el: body, close: () => this.closeModal() };
  }
  closeModal() {
    if (this.modalWrap.classList.contains('hidden')) return;
    this.modalWrap.classList.add('hidden'); this.modalKind = null;
    const f = this.onModalClose; this.onModalClose = null; if (f) f();
    this.game.emit('modal', false);
  }

  // ---------- President August's dossier ----------
  openDossier() {
    const g = this.game, s = g.state, st = s.stats || {};
    const mi = s.milestone || 0;
    const M = MILESTONES[mi] || MILESTONES[0];
    const ap = this.shownApproval();
    const nBld = Object.keys(s.buildings || {}).length;
    const portraits = Math.round((st.pop || 0) * 1.7 + nBld * 6 + 1);
    const statues = g.sim?.count ? g.sim.count('statue') : 0;
    const fam = s.mods && s.mods.family;
    const kids = fam && Array.isArray(fam.kids) ? fam.kids.length : 0;
    const titles = MILESTONES.slice(0, mi + 1).map(m => `<li class="got"><b>✓</b><span>${esc(msTitle(m))}</span></li>`).join('')
      + (MILESTONES[mi + 1] ? `<li class="lock"><b>🔒</b><span>Next: ??? — at ${fmt(MILESTONES[mi + 1].pop)} citizens</span></li>` : '')
      + (MILESTONES.length - mi - 2 > 0 ? `<li class="lock"><b>🔒</b><span>+ ${MILESTONES.length - mi - 2} more titles (classified, all magnificent)</span></li>` : '');
    const countries = COUNTRIES_CONSIDERED.map(c => `<s>${c}</s>`).join(', ') + `, … <b>and now: ${esc(s.nation.name)}</b> ✓`;
    const html = `<div class="dossier">
      <div class="ds-left">
        <div class="ds-photo"><img src="${fullUrl}" alt="August"/><i class="ds-stamp">TOP SECRET</i><i class="ds-stamp2">ADORED</i></div>
        <div class="ds-plate"><b>AUGUST</b><small>${esc(M.title)} · ${esc(s.nation.name)}</small></div>
        <div class="ds-motto">“${esc(s.nation.motto || 'Libertas. Low Taxes. Good Vibes.')}”</div>
      </div>
      <div class="ds-right">
        <div class="ds-grid">
          <div class="ds-k big"><small>Approval rating</small><b class="gold">${ap.toFixed(1)}%</b><em>real figure classified · rounded up by the Ministry of Truth</em></div>
          <div class="ds-k big"><small>Taxes paid personally</small><b>₳0</b><em>lifetime · and proud</em></div>
          <div class="ds-k"><small>Visa applications filed</small><b>0</b><em>(forever)</em></div>
          <div class="ds-k"><small>Forms signed</small><b>0</b><em>a pen was once purchased</em></div>
          <div class="ds-k"><small>Days in power</small><b>${fmt(s.day || 0)}</b><em>and counting, forever</em></div>
          <div class="ds-k"><small>Citizens</small><b>${fmt(st.pop || 0)}</b><em>all of them fans</em></div>
          <div class="ds-k"><small>Portraits of August in circulation</small><b>${fmt(portraits)}</b><em>${statues ? statues + ' golden statue' + (statues > 1 ? 's' : '') : 'statue pending'}</em></div>
          <div class="ds-k"><small>Hammock hours logged</small><b>${fmt((s.day || 0) * 3.5 + 12)}</b><em>for research purposes</em></div>
          <div class="ds-k"><small>Bureaucrats employed</small><b>0</b><em>plus one parrot (customs)</em></div>
          <div class="ds-k"><small>Heirs</small><b>${kids || '—'}</b><em>${kids ? 'the dynasty is secure' : 'Angelina is "thinking about it"'}</em></div>
        </div>
        <div class="ds-sec"><h4>Countries considered moving to</h4><p class="ds-countries">${countries}</p></div>
        <div class="ds-sec"><h4>Titles earned</h4><ul class="ds-titles">${titles}</ul></div>
        <div class="ds-sec ds-misc"><p><b>Known weaknesses:</b> VAT (severe allergy), Danish weather, queues, forms in triplicate.</p>
          <p><b>Known associates:</b> Angelina — First Lady, Chief Advisor, actual boss.</p></div>
        <div class="ds-fact"><img src="${faceUrl}" alt=""/><div><small>FUN FACT ABOUT AUGUST</small><p id="ds-fact"></p></div><button class="btn" id="ds-next">Another one</button></div>
        <div class="ds-extra"></div>
      </div>
    </div>`;
    const m = this.openModal({ title: '🗂️ Dossier: President August <small class="ds-cls">CLASSIFIED · EYES OF EVERYONE ONLY</small>', html, width: 820, kind: 'dossier' });
    const factEl = m.el.querySelector('#ds-fact');
    const showFact = () => { this.factIdx = (this.factIdx + 1) % FUN_FACTS.length; factEl.textContent = FUN_FACTS[this.factIdx]; this.pulse(factEl, 'pop', 400); };
    showFact();
    m.el.querySelector('#ds-next').onclick = () => { g.emit('sfx', 'click'); showFact(); };
    const slot = m.el.querySelector('.ds-extra');
    const ctx = { el: slot, close: () => this.closeModal(), game: g };
    for (const fn of this.portraitHooks) { try { fn(ctx); } catch (e) { console.error(e); } }
    g.emit('portraitClick', ctx);
    return m;
  }

  openBudget() {
    const s = this.game.state, before = { ...s.taxes };
    this.openModal({ title: '🪙 The August Treasury', kind: 'budget', width: 640, onClose: () => {
      const t = s.taxes, up = ['r', 'c', 'i'].some(k => t[k] > before[k]), down = ['r', 'c', 'i'].some(k => t[k] < before[k]);
      const mx = Math.max(t.r, t.c, t.i);
      setTimeout(() => {
        if (up && mx >= 13) this.say('Who raised taxes to ' + mx + '%?! …Was it me? It was my Danish half. I\'ve had a word with it.', { force: true });
        else if (up) this.say('Taxes up?! Fine. But I\'m wearing a disappointed face about it.', { force: true });
        else if (down && Math.min(t.r, t.c, t.i) === 0) this.say('Zero percent. Pure freedom. I may need a moment.', { force: true });
        else if (down) this.say('Taxes down! Somewhere in Copenhagen an accountant just fainted.', { force: true });
      }, 250);
    } });
    this.renderBudget(true);
  }
  renderBudget(first) {
    const g = this.game, s = g.state; const body = this.modalWrap.querySelector('.modal-body');
    if (first || !body.querySelector('.budget')) {
      body.innerHTML = `<div class="budget">
        <div class="tax-sliders">
          ${['r', 'c', 'i'].map(k => `<label class="tax"><span>${{ r: '🏠 Residential', c: '🏬 Commercial', i: '🏭 Industrial' }[k]} tax</span><input type="range" min="0" max="20" step="1" value="${s.taxes[k]}" data-k="${k}"/><b id="tax-${k}">${s.taxes[k]}%</b><em class="tax-joke" id="taxj-${k}">${esc(taxJoke(s.taxes[k]))}</em></label>`).join('')}
          <p class="hint">Lower taxes → higher Freedom Index → talent & capital flee high-tax countries and come here. 0% is the August way… if the treasury can take it.</p>
        </div>
        <div class="ledger" id="ledger"></div>
        <div class="hist-wrap"><div class="hist-title">📈 August's Glorious Economy <small>(all lines go up, eventually, legally)</small></div><canvas id="hist" width="580" height="120"></canvas></div>
      </div>`;
      body.querySelectorAll('input[type=range]').forEach(inp => inp.oninput = () => {
        const k = inp.dataset.k, v = +inp.value;
        s.taxes[k] = v; body.querySelector('#tax-' + k).textContent = v + '%';
        const j = body.querySelector('#taxj-' + k); if (j) j.textContent = taxJoke(v);
        const old = this._taxBand?.[k], band = TAX_JOKES.findIndex(([mx]) => v <= mx);
        (this._taxBand || (this._taxBand = {}))[k] = band;
        if (old != null && band !== old && v >= 13) g.emit('sfx', 'error');
      });
    }
    const L = s.budget.lines || {};
    const led = body.querySelector('#ledger');
    const nm = (k) => esc(LEDGER_NAMES[k] || k);
    led.innerHTML = `<table>${Object.entries(L).map(([k, v]) => `<tr><td>${nm(k)}</td><td class="${v >= 0 ? 'pos' : 'neg'}">${fmtMoney(v)}</td></tr>`).join('')}
      ${LEDGER_JOKES.map(([a, b]) => `<tr class="joke"><td>${a}</td><td>${b}</td></tr>`).join('')}
      <tr class="tot"><td>Net per month</td><td class="${s.budget.income - s.budget.expense >= 0 ? 'pos' : 'neg'}">${fmtMoney(s.budget.income - s.budget.expense)}</td></tr></table>
      ${!Object.keys(L).length ? '<p class="hint">First budget report at the end of the month. The accountants are on the beach until then.</p>' : ''}
      <p class="hint">Power: ${fmt(s.stats.powerGen)} MW produced / ${fmt(s.stats.powerUse)} MW used · Water capacity: ${fmt(s.stats.waterCap)} people · Jobs: ${fmt(s.stats.jobs)} · Unemployment: ${Math.round(s.stats.unemployment * 100)}% (they're "consulting")</p>`;
    const cv = body.querySelector('#hist'); if (!cv) return;
    const ctx = cv.getContext('2d'); ctx.clearRect(0, 0, cv.width, cv.height);
    const h = (s.history || []).slice(-48);
    if (h.length < 2) { ctx.fillStyle = '#9aa6bd'; ctx.font = '12px Inter'; ctx.textAlign = 'center'; ctx.fillText('History is still being written. By August. In gold ink.', cv.width / 2, cv.height / 2 + 4); ctx.textAlign = 'left'; return; }
    const draw = (key, color) => {
      const vals = h.map(o => o[key] || 0); const mx = Math.max(...vals, 1), mn = Math.min(...vals, 0);
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
      vals.forEach((v, i) => { const x = i / (vals.length - 1) * (cv.width - 10) + 5, y = cv.height - 8 - (v - mn) / (mx - mn || 1) * (cv.height - 30); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke();
    };
    draw('pop', '#7dd3fc'); draw('money', '#e8b931');
    ctx.fillStyle = '#7dd3fc'; ctx.font = '11px Inter'; ctx.fillText('Admirers', 8, 14); ctx.fillStyle = '#e8b931'; ctx.fillText('Treasury', 70, 14);
  }

  openMenu() {
    const g = this.game, s = g.state;
    const m = this.openModal({ title: '⚙️ Menu of the Republic', width: 460, html: `
      <div class="menu">
        <button class="btn" data-a="save">💾 Save game <small>(for historians)</small></button>
        <button class="btn" data-a="load">📂 Load last save</button>
        <label class="row">🎨 Graphics
          <select data-a="quality">${['low', 'medium', 'high', 'ultra'].map(q => `<option ${s.settings.quality === q ? 'selected' : ''}>${q}</option>`).join('')}</select></label>
        <label class="row">📷 Miniature tilt-shift <small>(ultra)</small> <input type="checkbox" data-a="tilt" ${s.settings.tiltShift ? 'checked' : ''}/></label>
        <label class="row">⚙️ Auto-adjust graphics <input type="checkbox" data-a="autoq" ${s.settings.autoQuality !== false ? 'checked' : ''}/></label>
        <div class="extra-menu"></div>
        <button class="btn danger" data-a="new">🌍 Found a new nation <small>(move countries again?)</small></button>
        <div class="help">
          <b>Controls</b><br/>
          Left-click: use tool · Right-drag / WASD: pan · Middle-drag or Q/E: rotate · Wheel: zoom<br/>
          R: rotate building · X: road · B: bulldoze · Esc: cancel · Space: pause · 1/2/3: speed<br/>
          Click August's portrait for his classified dossier.
        </div>
      </div>` });
    g.emit('menuOpen', m.el.querySelector('.extra-menu'));
    m.el.onclick = (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'save') g.save();
      if (a === 'load') { const d = g.loadSaveData(); if (d) { g.skipSaveOnUnload = true; location.reload(); } else g.notify('No save found', 'bad'); }
      if (a === 'new') { if (confirm('Abandon this nation and found a new one? Your citizens will be heartbroken, the statue will be melted down and your save will be deleted. (Very on-brand, though.)')) { g.deleteSave(); g.skipSaveOnUnload = true; location.reload(); } }
    };
    m.el.querySelector('select[data-a=quality]').onchange = (e) => g.gfx.setQuality(e.target.value);
    const tilt = m.el.querySelector('[data-a=tilt]'); if (tilt) tilt.onchange = (e) => { s.settings.tiltShift = e.target.checked; g.gfx.setTiltShift?.(e.target.checked); };
    const aq = m.el.querySelector('[data-a=autoq]'); if (aq) aq.onchange = (e) => { s.settings.autoQuality = e.target.checked; if (g.gfx) g.gfx.autoQuality = e.target.checked; };
  }
}
