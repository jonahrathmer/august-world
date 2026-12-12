// Pacing director: one shared place that decides WHEN story moments (modals, big cards) and noisy toasts may appear,
// so independent modules (family, events, geopolitics, migration, cult, tutorial...) don't stack popups on top of
// each other. Time is measured in real "play seconds" (unpaused, tab visible), independent of game speed.
//
// API (game.director):
//   playTime                       seconds of unpaused play since the session started
//   busy()                         true while a modal / intro / banner / welcome card / registered busy predicate is up
//   addBusy(fn)                    register a predicate () => bool that makes the director busy (e.g. tutorial how-to)
//   canStory(priority=1)           would a story moment be allowed right now? (no side effects)
//   tryStory(id, priority=1)       if allowed, records the story and returns true; otherwise false (try again later)
//        priority: 1 = flavour (cabinet events, cables, family side-events), 2 = important (Angelina, wedding, birth,
//        first immigrants), 3 = critical (invasion warning, player-requested) — critical ignores the gap but still
//        waits for busy() to clear.
//   storyDone(id)                  optional: call when the story modal closes (starts the cool-down from that moment)
//   toastOk(key, minGapSec)        rate-limit a recurring toast by key (returns true if it may show now)
//   gates: modules may also read game.director.earlyGame (true for the first ~3 minutes of play / until pop >= 60),
//        during which only priority >= 2 stories are allowed.
export const STORY_GAP = { 1: 75, 2: 35, 3: 0 };   // seconds since the last story ended
const EARLY_SECONDS = 150, EARLY_POP = 60;

export class Director {
  constructor(game) {
    this.game = game;
    this.playTime = 0;
    this.lastStoryEnd = -1e9;
    this.inStory = null;
    this.busyFns = [];
    this.toasts = new Map();
    this.log = [];
    game.on('modal', (open) => {
      if (!open && this.inStory) { this.lastStoryEnd = this.playTime; this.inStory = null; }
    });
  }
  update(dt) {
    const g = this.game;
    if (!g.paused && !document.hidden) this.playTime += Math.min(dt, 0.25);
    if (this.inStory && !this.modalOpen()) { this.lastStoryEnd = this.playTime; this.inStory = null; }
  }
  modalOpen() {
    const w = this.game.ui && this.game.ui.modalWrap;
    return !!(w && !w.classList.contains('hidden'));
  }
  addBusy(fn) { this.busyFns.push(fn); }
  busy() {
    if (this.modalOpen()) return true;
    if (document.getElementById('intro')) return true;
    if (document.querySelector('#ui .milestone, .ar-banner, .tut-howto-wrap')) return true;
    for (const f of this.busyFns) { try { if (f()) return true; } catch (e) { } }
    return false;
  }
  get earlyGame() {
    const pop = (this.game.state && this.game.state.stats && this.game.state.stats.pop) || 0;
    return this.playTime < EARLY_SECONDS && pop < EARLY_POP;
  }
  canStory(priority = 1) {
    if (this.busy()) return false;
    if (priority < 2 && this.earlyGame) return false;
    const gap = STORY_GAP[Math.max(1, Math.min(3, priority | 0))] ?? 75;
    return this.playTime - this.lastStoryEnd >= gap;
  }
  tryStory(id, priority = 1) {
    if (!this.canStory(priority)) return false;
    this.inStory = id; this.lastStoryEnd = this.playTime;
    this.log.push({ id, t: Math.round(this.playTime), day: this.game.state && this.game.state.day });
    if (this.log.length > 60) this.log.shift();
    return true;
  }
  storyDone() { this.lastStoryEnd = this.playTime; this.inStory = null; }
  toastOk(key, minGapSec = 60) {
    const last = this.toasts.get(key);
    if (last !== undefined && this.playTime - last < minGapSec) return false;
    this.toasts.set(key, this.playTime);
    return true;
  }
}
