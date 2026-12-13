import * as THREE from 'three';
import { Game } from './core/game.js';
import { Gfx } from './render/renderer.js';
import { Terrain } from './render/terrain.js';
import { CityMesh } from './render/cityMesh.js';
import { Tools } from './render/tools.js';
import { HUD } from './ui/hud.js';
import { N } from './core/constants.js';

import * as intro from './modules/intro.js';
import * as landmarks from './modules/landmarks.js';
import * as life from './modules/life.js';
import * as audio from './modules/audio.js';
import * as geopolitics from './modules/geopolitics.js';
import * as events from './modules/events.js';
import * as family from './modules/family.js';
import * as tutorial from './modules/tutorial.js';
import * as cheats from './modules/cheats.js';
import * as districts from './modules/districts.js';
import * as migration from './modules/migration.js';
import * as cult from './modules/cult.js';

const MODULES = { intro, landmarks, districts, migration, cult, life, audio, geopolitics, events, family, tutorial, cheats };

async function boot() {
  const game = new Game();
  window.game = game; // handy for debugging / QA
  // audio must exist early so the intro can play music after first click
  try { audio.preinstall?.(game); } catch (e) { console.error(e); }

  const choice = await intro.run(game, { hasSave: game.hasSave(), saveData: game.loadSaveData() });
  let loadFailed = false;
  if (choice.mode === 'continue') {
    try { game.loadFrom(game.loadSaveData()); }
    catch (e) {
      console.error('save load failed, starting fresh', e);
      game.backupSave(String(e && e.message));
      loadFailed = true; choice.mode = 'new'; choice.opts = choice.opts || {};
      game.newWorld(choice.opts);
    }
  } else {
    game.deleteSave();
    game.newWorld(choice.opts || {});
  }

  const app = document.getElementById('app');
  game.gfx = new Gfx(game, app);
  game.terrain = new Terrain(game);
  game.city = new CityMesh(game);
  game.tools = new Tools(game);
  if (choice.mode !== 'continue') game.foundCapital();
  game.ui = new HUD(game);
  game.on('built', () => { game.treesDirty = true; });
  game.on('demolished', () => { game.treesDirty = true; });
  game.on('zoned', () => { game.treesDirty = true; game.terrain.refreshOverlay(); });
  let ovTimer = 0;
  game.on('day', () => { if (++ovTimer % 3 === 0) game.terrain.refreshOverlay(); });

  for (const [name, m] of Object.entries(MODULES)) {
    try { game.modules[name] = m.install ? (m.install(game) || m) : m; }
    catch (e) {
      console.error('module install failed:', name, e);
      // a damaged save slice must not disable a module for good: reset its slice and retry once
      if (game.state.mods && game.state.mods[name] !== undefined) {
        delete game.state.mods[name];
        try { game.modules[name] = m.install ? (m.install(game) || m) : m; console.warn('module', name, 'recovered with fresh state'); }
        catch (e2) { console.error('module install failed again:', name, e2); }
      }
    }
  }
  game.city.rebuildAll();
  game.terrain.buildTrees();
  game.terrain.refreshOverlay();
  game.started = true;
  game.emit(choice.mode === 'continue' ? 'stateLoaded' : 'gameStarted', game.state);
  try { await intro.afterStart?.(game, choice); } catch (e) { console.error(e); }
  if (loadFailed) setTimeout(() => game.notify('Your old save was damaged, so a fresh republic was founded. (A backup copy was kept.)', 'bad'), 1500);

  // autosave
  setInterval(() => { if (game.started && !game.skipSaveOnUnload) game.save(true); }, 45000);
  window.addEventListener('beforeunload', () => { if (!game.skipSaveOnUnload) game.save(true); });

  // main loop
  const clock = new THREE.Clock();
  let t = 0;
  const loop = () => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, clock.getDelta());
    t += dt;
    game.update(dt);
    game.gfx.frame(dt, t);
  };
  loop();
}

boot().catch(e => {
  console.error(e);
  document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;inset:20px;color:#f88;background:#111;padding:20px;z-index:999;white-space:pre-wrap">${e.stack || e}</pre>`);
});
