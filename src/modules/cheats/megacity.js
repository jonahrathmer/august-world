// INSTANT MEGACITY — plans a full metropolis on the main island and builds it in a ~6 s outward wave
// while the camera orbits (letterboxed cinematic). Everything goes through sim APIs (buildRoad,
// placeBuilding, _create) so other modules hear about it; heavy work is spread over frames.
import { BUILDINGS, ZONE_STATS } from '../../core/catalog.js';
import { N, T, idx, inBounds, DAYS_PER_MONTH } from '../../core/constants.js';

const GRID = 5;                 // a road every 5 tiles -> 4x4 blocks
const ROAD_T = [0.25, 1.9];     // seconds: avenue sweep
const BUILD_T = [1.3, 6.4];     // seconds: building sweep
const CINE_LEN = 13.5;          // total cinematic length (s)

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
const angDiff = (a, b) => { let d = Math.abs(a - b) % (Math.PI * 2); return d > Math.PI ? Math.PI * 2 - d : d; };

// mulberry32 — deterministic per megacity (seeded from the world seed + count)
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const PHASES = [
  [0.0, 'Paving the avenues · no permits required'],
  [1.6, 'Raising the skyline · zero zoning hearings'],
  [3.6, 'Plugging in the reactors · Denmark is furious'],
  [5.2, 'Inviting citizens · visa: a handshake'],
];

export class Megacity {
  constructor(game, cheats) {
    this.game = game; this.cheats = cheats;
    this.running = false;
    this._upd = (dt) => this.update(dt);
    game.on('escape', () => { if (this.running) this.skip(); });
  }

  // ------------------------------------------------------------------ planning
  plan() {
    const g = this.game, w = g.world, s = g.state, B = BUILDINGS;
    const R = rng((s.seed || 1) * 31 + (this.cheats.st.megacities || 0) * 977 + 7);
    // capital anchors the grid
    let capB = null;
    for (const b of Object.values(s.buildings)) if (B[b.type]?.capital) { capB = b; break; }
    const cx = capB ? capB.x + capB.w / 2 : N / 2, cy = capB ? capB.y + capB.h / 2 : N / 2;
    const colMod = capB ? ((capB.x - 2) % GRID + GRID) % GRID : 1;
    const rowMod = capB ? ((capB.y + capB.h) % GRID + GRID) % GRID : 0;
    const main = w.region[idx(Math.floor(cx), Math.floor(cy))];
    const RAD = 33;
    const ph = R() * 6.28;
    const radAt = (a) => RAD * (0.9 + 0.1 * Math.sin(a * 3 + ph) + 0.05 * Math.sin(a * 7 + ph * 2));

    const S = N * N;
    const land = new Uint8Array(S), inR = new Uint8Array(S), occ = new Uint8Array(S), road = new Uint8Array(S);
    const dist = new Float32Array(S), ang = new Float32Array(S);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = idx(x, y), t = w.terrain[i];
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      dist[i] = Math.hypot(dx, dy); ang[i] = Math.atan2(dy, dx);
      land[i] = (t === T.GRASS || t === T.SAND || t === T.FOREST) && w.region[i] === main && w.owned[i] === 1 ? 1 : 0;
      inR[i] = land[i] && dist[i] <= radAt(ang[i]) ? 1 : 0;
      occ[i] = w.bld[i] || w.road[i] ? 1 : 0;
    }
    // industrial sector: the direction with the most buildable land far from downtown
    let indA = 0, best = -1;
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2; let n = 0;
      for (let r = 18; r <= 32; r += 2) for (let da = -0.4; da <= 0.4; da += 0.2) {
        const x = Math.floor(cx + Math.cos(a + da) * r), y = Math.floor(cy + Math.sin(a + da) * r);
        if (inBounds(x, y) && inR[idx(x, y)] && w.coastDist[idx(x, y)] > 3) n++;
      }
      if (n > best) { best = n; indA = a; }
    }

    // 1) avenue grid
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = idx(x, y);
      if (!inR[i] || occ[i]) continue;
      if ((x % GRID) === colMod || (y % GRID) === rowMod) road[i] = 1;
    }
    // drop 1-tile road stubs poking into the sea / dead pixels
    for (let pass = 0; pass < 2; pass++) for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      const i = idx(x, y); if (!road[i]) continue;
      const nb = (road[i - 1] || w.road[i - 1] ? 1 : 0) + (road[i + 1] || w.road[i + 1] ? 1 : 0) + (road[i - N] || w.road[i - N] ? 1 : 0) + (road[i + N] || w.road[i + N] ? 1 : 0);
      if (nb === 0) road[i] = 0;
    }

    const builds = [];
    const used = {};
    const can = (type) => { const d = B[type]; if (!d) return false; if (d.unique && (g.sim.count(type) > 0 || used[type])) return false; return true; };
    const fits = (x0, y0, bw, bh, allowRoad, needR = true) => {
      for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) {
        if (!inBounds(x, y)) return false; const i = idx(x, y);
        if (!land[i] || occ[i] || (needR && !inR[i]) || (!allowRoad && road[i])) return false;
        if (w.terrain[i] === T.MOUNTAIN) return false;
      }
      return true;
    };
    const touchesWater = (x0, y0, bw, bh) => {
      for (let y = y0 - 1; y <= y0 + bh; y++) for (let x = x0 - 1; x <= x0 + bw; x++) if (w.t(x, y) === T.WATER) return true;
      return false;
    };
    const claim = (type, x0, y0, rot = 0) => {
      const d = B[type]; const [bw, bh] = d.size;
      for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) { const i = idx(x, y); occ[i] = 1; road[i] = 0; }
      used[type] = (used[type] || 0) + 1;
      builds.push({ k: 'b', type, x: x0, y: y0, rot, d: Math.hypot(x0 + bw / 2 - cx, y0 + bh / 2 - cy) });
    };
    // block-aligned candidates (interior top-left corners of every block)
    const blocks = [];
    for (let by = rowMod + 1 - GRID; by < N; by += GRID) for (let bx = colMod + 1 - GRID; bx < N; bx += GRID) {
      if (bx < 0 || by < 0) continue;
      const mx = bx + 2, my = by + 2; if (!inBounds(mx, my)) continue;
      blocks.push([bx, by]);
    }
    const placeBlock = (type, tx, ty) => {
      if (!can(type)) return false;
      const [bw, bh] = B[type].size;
      let bestC = null, bd = 1e9;
      for (const [bx, by] of blocks) {
        const dd = (bx + 2 - tx) ** 2 + (by + 2 - ty) ** 2; if (dd > bd + 40) continue;
        const cand = [[bx, by], [bx + GRID - 1 - bw, by], [bx, by + GRID - 1 - bh], [bx + GRID - 1 - bw, by + GRID - 1 - bh]];
        for (const [x0, y0] of cand) {
          const d2 = (x0 + bw / 2 - tx) ** 2 + (y0 + bh / 2 - ty) ** 2;
          if (d2 < bd && fits(x0, y0, bw, bh, false)) { bd = d2; bestC = [x0, y0]; }
        }
      }
      if (!bestC) return false;
      claim(type, bestC[0], bestC[1], Math.floor(R() * 4));
      return true;
    };
    const placeFree = (type, tx, ty, maxR = 14) => {   // big footprints: may cut through planned avenues
      if (!can(type)) return false;
      const [bw, bh] = B[type].size;
      for (let r = 0; r <= maxR; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x0 = Math.round(tx - bw / 2 + dx), y0 = Math.round(ty - bh / 2 + dy);
        if (fits(x0, y0, bw, bh, true)) { claim(type, x0, y0, 0); return true; }
      }
      return false;
    };
    // coastal spots (all tiles land & touching the sea), nearest to an angle
    const coastCands = () => {
      const out = [];
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const i = idx(x, y); if (!land[i] || w.coastDist[i] > 2 || dist[i] > RAD + 8) continue;
        out.push([x, y]);
      }
      return out;
    };
    const coastAll = coastCands();
    const placeCoast = (type, a) => {
      if (!can(type)) return false;
      const [bw, bh] = B[type].size;
      let bestC = null, bd = 1e9;
      for (const [x, y] of coastAll) {
        const i = idx(x, y);
        const sc = angDiff(ang[i], a) * 30 + Math.abs(dist[i] - 26) * 0.4;
        if (sc >= bd) continue;
        if (fits(x, y, bw, bh, true, false) && touchesWater(x, y, bw, bh)) { bd = sc; bestC = [x, y]; }
      }
      if (!bestC) return false;
      claim(type, bestC[0], bestC[1], 0);
      return true;
    };
    const polar = (a, r) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    const spread = (type, n, r0, r1, a0 = R() * 6.28, arc = Math.PI * 2) => {
      for (let k = 0; k < n; k++) {
        const a = a0 + (arc >= 6.28 ? k / n * arc : (n > 1 ? (k / (n - 1) - 0.5) * arc : 0)) + (R() - 0.5) * 0.3;
        const [tx, ty] = polar(a, r0 + R() * (r1 - r0));
        placeBlock(type, tx, ty);
      }
    };

    // ---- 2) the skyline's crown jewels (near the capital)
    const capFacing = R() * 6.28;
    placeFree('palace', ...polar(capFacing + Math.PI, 9), 8);
    for (const [type, r] of [['freedomtower', 6], ['statue', 4], ['centralbank', 7], ['exchange', 5], ['plaza', 3], ['plaza', 8]]) {
      placeBlock(type, ...polar(R() * 6.28, r));
    }
    // other modules' unique landmarks (Nyhavn, cathedral, temples, Mount Augustmore, …)
    const extraLandmarks = Object.values(B).filter(d => d.unique && !d.capital && !d.grown && !d.familyLocked && d.size[0] <= 4 && d.size[1] <= 4
      && (d.cat === 'landmarks' || d.cat === 'august' || d.cat === 'fun') && !['exchange', 'spaceport', 'palace', 'statue', 'freedomtower', 'centralbank'].includes(d.id));
    let la = R() * 6.28;
    for (const d of extraLandmarks) {
      la += 1.1 + R() * 0.6;
      if (d.terrain === 'coast') placeCoast(d.id, la);
      else if (d.terrain === 'land') placeBlock(d.id, ...polar(la, 8 + R() * 10));
    }

    // ---- 3) outskirts megaprojects
    const farFree = (type, a, r) => { for (let k = 0; k < 10; k++) { if (placeFree(type, ...polar(a + k * 0.55 * (k % 2 ? 1 : -1), r - k * 0.6), 6)) return; } };
    farFree('airport', indA + 1.6, 26);
    farFree('spaceport', indA - 1.7, 25);

    // ---- 4) power, water & industry
    const estTiles = inR.reduce((a, v) => a + v, 0) * 0.62;
    const nReactors = clamp(Math.ceil(estTiles * 7 / 2500), 2, 9);
    spread('thorium', nReactors, 22, 32, indA - 0.5, 1.0);
    spread('gas', 1, 24, 30, indA, 0.2);
    spread('btcmine', 2, 20, 28, indA, 0.8);
    spread('solar', 4, 27, 33, indA + Math.PI, 2.4);
    const estPop = estTiles * 0.55 * 110;
    for (let k = 0, n = clamp(Math.ceil(estPop / 25000), 2, 5); k < n; k++) placeCoast('desal', indA + (k - (n - 1) / 2) * 0.7);
    spread('watertower', 8, 8, 30);

    // ---- 5) services & leisure (evenly around)
    spread('hospital', 2, 10, 20);
    spread('university', 1, 13, 20);
    spread('stadium', 1, 12, 18, indA + Math.PI);
    spread('casino', 1, 7, 12);
    spread('school', 7, 8, 30);
    spread('clinic', 6, 6, 30);
    spread('security', 7, 5, 31);
    spread('firestation', 7, 6, 31);
    spread('coworking', 3, 6, 14);
    spread('plaza', 5, 10, 28);
    spread('cafe', 9, 4, 24);
    spread('barracks', 1, 24, 30, indA + 2.4, 0.3);
    spread('irondome', 2, 14, 24);
    // culture: August's four homelands + a few monuments to himself
    for (const id of ['dk_smorrebrod', 'dk_bikes', 'dk_bakery', 'ru_banya', 'ru_matryoshka', 'ru_metro', 'th_seven', 'th_massage', 'th_nightmarket', 'th_tuktuk', 'br_churrasco', 'br_acai', 'br_pitch',
      'august_billboard', 'august_billboard', 'august_bust', 'august_bust', 'burger_august', 'august_blimp_hangar']) {
      if (B[id]) placeBlock(id, ...polar(R() * 6.28, 5 + R() * 22));
    }
    // coast life
    for (const [type, n] of [['beachclub', 4], ['marina', 2], ['seaport', 1], ['navalbase', 1], ['battery', 2]]) {
      for (let k = 0; k < n; k++) placeCoast(type, (type === 'seaport' || type === 'navalbase' ? indA : indA + Math.PI) + (k - (n - 1) / 2) * 1.1 + (R() - 0.5) * 0.4);
    }
    // wind turbines along the outer ring
    for (let k = 0; k < 10; k++) { const a = indA + (k / 10 - 0.5) * 2.2; const [tx, ty] = polar(a, radAt(a) - 1.5); placeFree('wind', tx, ty, 3); }

    // ---- 6) zones: fill every remaining block tile
    const zones = [];
    let pop = 0, resN = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = idx(x, y);
      if (!inR[i] || occ[i] || road[i] || w.zone[i] && w.bld[i]) continue;
      // must touch the planned/real road network within 2 tiles
      let near = false;
      for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx, yy = y + dy; if (!inBounds(xx, yy)) continue; const j = idx(xx, yy);
        if (road[j] || w.road[j]) { near = true; break; }
      }
      if (!near) continue;
      const d = dist[i], a = ang[i], coast = w.coastDist[i];
      const besideMajor = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const xx = x + dx, yy = y + dy; return inBounds(xx, yy) && road[idx(xx, yy)] && ((((xx - colMod) % (GRID * 3)) + GRID * 3) % (GRID * 3) === 0 || ((((yy - rowMod) % (GRID * 3)) + GRID * 3) % (GRID * 3) === 0)); });
      let z, lvl;
      const r = R();
      if (d > 17 && angDiff(a, indA) < 0.62 && coast > 3) { z = 3; lvl = r < 0.55 ? 3 : 2; }
      else if (d < 9.5) { z = 2; lvl = d < 7 || r < 0.85 ? 3 : 2; }
      else if (besideMajor && d < 30 && r < 0.8) { z = 2; lvl = R() < clamp(1.15 - d / 26, 0.15, 0.9) ? 3 : 2; }
      else {
        if (r < 0.045 && d > 6) { builds.push({ k: 'b', type: 'park', x, y, rot: 0, d }); occ[i] = 1; continue; }
        z = 1;
        // skyline gradient: towers downtown & on the beachfront, mid-rise suburbs, a few villas at the fringe
        const r2 = R();
        lvl = coast <= 2 ? (r2 < 0.6 ? 3 : 2) : r2 < clamp(1.05 - d / 24, 0.08, 0.9) ? 3 : d > RAD - 7 && r2 > 0.62 ? 1 : 2;
      }
      occ[i] = 1;
      zones.push({ k: 'z', x, y, z, lvl, d: d + R() * 1.2 });
      if (z === 1) { pop += ZONE_STATS.res.cap[lvl]; resN++; }
    }

    const roads = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = idx(x, y); if (road[i] && !occ[i]) roads.push([x, y, dist[i]]); }
    roads.sort((a, b) => a[2] - b[2]);
    const acts = builds.concat(zones).sort((a, b) => a.d - b.d);
    const maxD = acts.length ? acts[acts.length - 1].d : 1;
    const maxRoadD = roads.length ? roads[roads.length - 1][2] : 1;
    return { cx, cy, roads, acts, maxD, maxRoadD, pop, resN, nBuild: builds.length, indA };
  }

  // ------------------------------------------------------------------ run
  start() {
    const g = this.game;
    if (this.running) return;
    let plan;
    try { plan = this.plan(); } catch (e) { console.error('megacity plan failed', e); g.notify('The architects got into a fight. Try again.', 'bad'); return; }
    if (!plan.acts.length && !plan.roads.length) { g.notify('🏙️ Not a single free tile left on the mainland. You already ARE the megacity.', 'info'); return; }
    this.plan_ = plan;
    this.running = true; this.t = 0; this.ri = 0; this.ai = 0; this.built = 0; this.fwT = 0; this.sfxT = 0;
    this.finishedBuild = false; this.ending = false;
    const gfx = g.gfx, rig = gfx.rig;
    this.cam0 = { tx: rig.tx, tz: rig.tz, dist: rig.dist, yaw: rig.yaw, pitch: rig.pitch };
    rig.goal = null;
    this.yaw0 = rig.yaw;
    this.tod0 = gfx.timeOfDay;
    this.prevSpeed = g.paused ? 0 : g.speed;
    this.prevTools = g.tools ? g.tools.enabled : true;
    if (g.tools) { g.tools.setTool('select'); g.tools.enabled = false; }
    try { g.ui.closeModal(); g.ui.closeFlyout?.(); g.ui.hideInspector?.(); } catch {}
    g.setSpeed(0); // freeze the calendar during the show (milestone banners wait for the curtain call)
    // letterbox
    const cine = document.createElement('div');
    cine.className = 'ch-cine';
    cine.innerHTML = `<div class="prog"></div><div class="cap"><small>WELCOME TO</small><b>AUGUSTOPOLIS</b><span></span></div><div class="skip">Skip ▸</div>`;
    document.body.appendChild(cine);
    document.body.classList.add('ch-cinematic');
    requestAnimationFrame(() => cine.classList.add('on'));
    cine.querySelector('.skip').onclick = () => this.skip();
    this.cine = cine; this.progEl = cine.querySelector('.prog'); this.phase = -1;
    gfx.updaters.add(this._upd);
    g.emit('sfx', 'launch');
    g.notify('🏙️ Instant Megacity authorised. Permits filed: 0. Hearings held: 0. Cranes deployed: all of them.', 'good', { duration: 6000 });
  }

  update(dt) {
    if (!this.running) return;
    const g = this.game, P = this.plan_, gfx = g.gfx, rig = gfx.rig;
    dt = Math.min(dt, 0.1);
    this.t += dt;
    const t = this.t;
    // phase caption
    let ph = 0; for (let k = 0; k < PHASES.length; k++) if (t >= PHASES[k][0]) ph = k;
    if (ph !== this.phase && t < BUILD_T[1] + 0.3) { this.phase = ph; this.progEl.textContent = PHASES[ph][1]; this.progEl.classList.add('show'); }
    if (t > BUILD_T[1] + 0.3 && this.progEl.classList.contains('show')) this.progEl.classList.remove('show');

    // -------- construction
    if (!this.finishedBuild) {
      const s = g.state; const cheats0 = s.cheats; s.cheats = true; // everything free during the show
      try {
        // roads
        const rk = clamp((t - ROAD_T[0]) / (ROAD_T[1] - ROAD_T[0]), 0, 1);
        const rd = ease(rk) * (P.maxRoadD + 0.01);
        const path = [];
        while (this.ri < P.roads.length && P.roads[this.ri][2] <= rd) { const r = P.roads[this.ri++]; path.push([r[0], r[1]]); }
        if (path.length) g.sim.buildRoad(path);
        // buildings & zones
        const bk = clamp((t - BUILD_T[0]) / (BUILD_T[1] - BUILD_T[0]), 0, 1);
        const bd = (bk < 1 ? bk * (2 - bk) : 1) * (P.maxD + 0.01);
        let n = 0;
        while (this.ai < P.acts.length && P.acts[this.ai].d <= bd && n < 400) { this.exec(P.acts[this.ai++]); n++; }
        if (rk >= 1 && bk >= 1 && this.ai >= P.acts.length && this.ri >= P.roads.length) this.finishBuild();
      } catch (e) { console.error('megacity build', e); this.finishBuild(); }
      finally { s.cheats = cheats0; }
      // construction ambience
      this.sfxT -= dt;
      if (this.sfxT <= 0 && t > ROAD_T[0]) { this.sfxT = 0.32; g.emit('sfx', t < BUILD_T[0] ? 'road' : 'build'); }
      this.fwT -= dt;
      if (this.fwT <= 0 && t > BUILD_T[0] + 0.6) {
        this.fwT = 0.55;
        const a = Math.random() * 6.28, r = Math.random() * 10;
        g.emit('fx', { type: 'fireworks', x: P.cx + Math.cos(a) * r, y: P.cy + Math.sin(a) * r });
      }
    }

    // -------- cinematic camera (orbit + descent)
    if (!this.ending) {
      const k1 = ease(clamp(t / 1.6, 0, 1));             // swing out
      const k2 = ease(clamp((t - 1.2) / 8.5, 0, 1));     // slow descent over the build
      const distFar = 112, distNear = 66;
      rig.goal = null;
      rig.tx = this.cam0.tx + (P.cx - this.cam0.tx) * k1;
      rig.tz = this.cam0.tz + (P.cy - this.cam0.tz) * k1;
      rig.dist = this.cam0.dist + (distFar - this.cam0.dist) * k1 + (distNear - distFar) * k2;
      rig.pitch = this.cam0.pitch + (0.95 - this.cam0.pitch) * k1 + (0.5 - 0.95) * k2;
      rig.yaw = this.yaw0 + t * 0.16 + k1 * 0.3;
      gfx.updateCamera();
      // golden hour
      if (!this.cheats.st.freeze) {
        const target = 0.715;
        let d0 = target - this.tod0; if (d0 > 0.5) d0 -= 1; if (d0 < -0.5) d0 += 1;
        gfx.setTimeOfDay(this.tod0 + d0 * ease(clamp(t / 6, 0, 1)) + Math.max(0, t - 6) * 0.004);
      }
      if (this.finishedBuild && !this.capShown && t > BUILD_T[1] + 0.6) this.showCaption();
      if (t > CINE_LEN) this.end();
    }
  }

  exec(a) {
    const g = this.game, w = g.world, sim = g.sim, s = g.state;
    if (a.k === 'z') {
      const i = idx(a.x, a.y);
      if (w.bld[i] || w.road[i]) return;
      w.zone[i] = a.z;
      const type = a.z === 1 ? 'res' : a.z === 2 ? 'com' : 'ind';
      sim._create(type, a.x, a.y, { level: a.lvl, built: s.day - 40 });
      this.built++;
    } else {
      const res = sim.placeBuilding(a.type, a.x, a.y, { free: true, ignoreOwnership: true });
      if (res && res.ok) {
        res.building.rot = a.rot || 0;
        const d = BUILDINGS[a.type];
        if (d.size[0] * d.size[1] >= 9) g.emit('fx', { type: 'build', x: a.x, y: a.y, w: d.size[0], h: d.size[1] });
        this.built++;
      }
    }
  }

  finishBuild() {
    if (this.finishedBuild) return;
    const g = this.game, s = g.state, P = this.plan_;
    // flush anything left (skip / slow machines)
    const cheats0 = s.cheats; s.cheats = true;
    try {
      const path = []; while (this.ri < P.roads.length) { const r = P.roads[this.ri++]; path.push([r[0], r[1]]); }
      if (path.length) g.sim.buildRoad(path);
      while (this.ai < P.acts.length) this.exec(P.acts[this.ai++]);
    } catch (e) { console.error(e); }
    s.cheats = cheats0;
    this.finishedBuild = true;
    try {
      g.sim.computePower(); g.sim.computeServices();
      g.city.rebuildAll();
      g.terrain.refreshOverlay();
      g.treesDirty = true;
    } catch (e) { console.error(e); }
    g.emit('megacity', { built: this.built, pop: P.pop });
    g.emit('sfx', 'fanfare');
    for (let k = 0; k < 10; k++) setTimeout(() => {
      const a = Math.random() * 6.28, r = 2 + Math.random() * 14;
      g.emit('fx', { type: 'fireworks', x: P.cx + Math.cos(a) * r, y: P.cy + Math.sin(a) * r });
    }, k * 260);
  }

  showCaption() {
    this.capShown = true;
    const P = this.plan_, cap = this.cine?.querySelector('.cap'); if (!cap) return;
    const secs = Math.max(1, Math.round(BUILD_T[1]));
    cap.querySelector('span').textContent = `${this.built.toLocaleString('en-US')} buildings · ~${Math.round(P.pop / 1000).toLocaleString('en-US')}k future admirers · built in ${secs} seconds · permits filed: 0`;
    cap.classList.add('show');
  }

  skip() {
    if (!this.running) return;
    if (!this.finishedBuild) this.finishBuild();
    this.end();
  }

  end() {
    if (this.ending) return;
    this.ending = true;
    const g = this.game, P = this.plan_;
    if (!this.finishedBuild) this.finishBuild();
    const cine = this.cine;
    if (cine) { cine.classList.remove('on'); cine.querySelector('.cap')?.classList.remove('show'); setTimeout(() => cine.remove(), 1000); }
    document.body.classList.remove('ch-cinematic');
    g.gfx.flyTo({ tx: P.cx, tz: P.cy + 2, dist: 58, pitch: 0.72, yaw: g.gfx.rig.yaw + 0.25 }, 2.2);
    if (g.tools) g.tools.enabled = this.prevTools !== false;
    g.gfx.updaters.delete(this._upd);
    this.running = false;
    g.setSpeed(this.prevSpeed || 1);
    try { g.sim.computeStats(); } catch {}
    const pop = g.state.stats?.pop || P.pop;
    g.notify(`🏙️ <b>Augustopolis</b> is open for business: ${this.built.toLocaleString('en-US')} new buildings, ${pop.toLocaleString('en-US')} citizens. Copenhagen has requested a "brief explanation". You sent a postcard.`, 'good', { duration: 9000 });
    g.emit('fx', { type: 'confetti', x: P.cx, y: P.cy });
    void DAYS_PER_MONTH;
  }
}
