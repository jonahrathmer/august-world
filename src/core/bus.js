// Tiny event bus. Events used across modules (documented in ARCHITECTURE.md):
//  'tick' (dtRealSeconds)        every frame, after sim
//  'day' (state)                 every game day
//  'month' (state)               every game month (after finances)
//  'year' (state)
//  'built' ({building})          a building was placed (zone growth or player)
//  'demolished' ({building})
//  'tool' (toolId)               tool changed
//  'notify' ({msg,type})
//  'milestone' ({pop,title})
//  'selected' ({x,y,building})   player clicked a tile with info tool
//  'stateLoaded' (state)
//  'gameStarted' (state)
export class Bus {
  constructor() { this.h = new Map(); }
  on(ev, fn) { if (!this.h.has(ev)) this.h.set(ev, new Set()); this.h.get(ev).add(fn); return () => this.h.get(ev).delete(fn); }
  emit(ev, ...a) {
    const s = this.h.get(ev); if (!s) return;
    for (const fn of [...s]) { try { fn(...a); } catch (e) { console.error('[bus]', ev, e); } }
  }
}
