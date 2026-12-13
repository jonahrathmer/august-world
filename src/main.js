import * as THREE from 'three';
import { Game } from './core/game.js';
import { Gfx } from './render/renderer.js';
import { Terrain } from './render/terrain.js';
import { CityMesh } from './render/cityMesh.js';
import { Tools } from './render/tools.js';
import { HUD } from './ui/hud.js';
import { N } from './core/constants.js';
import * as cloud from './core/cloud.js';
import * as worlds from './modules/worlds.js';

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

const MODULES = { worlds, intro, landmarks, districts, migration, cult, life, audio, geopolitics, events, family, tutorial, cheats };

async function boot() {
  const game = new Game();
  window.game = game; // handy for debugging / QA
  // audio must exist early so the intro can play music after first click
  try { audio.preinstall?.(game); } catch (e) { console.error(e); }

  // ---- which world? URL ?world=ID > the world this browser played last > none (first visit: full intro)
  const params = new URLSearchParams(location.search);
  const forceNew = params.get('new') === '1';
  const qaMode = params.has('skipintro'); // automated tests: never touch the shared cloud
  if (params.get('world') && !forceNew) cloud.setCurrentWorldId(params.get('world'));
  let worldId = forceNew || qaMode ? null : cloud.currentWorldId();
  let saveData = game.loadSaveData();
  if (saveData && !saveData.worldId && !forceNew && !qaMode) { worldId = worldId || cloud.newWorldId(); saveData.worldId = worldId; cloud.setCurrentWorldId(worldId); } // adopt pre-cloud saves
  if (saveData && !qaMode && saveData.worldId !== worldId) saveData = null;
  if (worldId && !forceNew) {
    showBootLoader();
    try {
      const c = await Promise.race([cloud.loadWorld(worldId), new Promise((r) => setTimeout(() => r('timeout'), 12000))]);
      if (c && c !== 'timeout' && c.data?.state && (!saveData || (c.data.t || 0) > (saveData.t || 0))) {
        saveData = { ...c.data, worldId };
        if (c.meta?.name && saveData.state.nation) saveData.state.nation.name = c.meta.name;
      } else if (saveData && saveData.state?.nation && c && c !== 'timeout' && c.meta?.name) saveData.state.nation.name = c.meta.name;
      if (!c && !saveData) { console.warn('world not found in cloud:', worldId); worldId = null; cloud.setCurrentWorldId(null); }
    } catch (e) { console.warn('[cloud] load failed, using local save', e); }
    hideBootLoader();
  }
  if (['world', 'new', 'title'].some((k) => params.has(k)) && !params.has('skipintro')) {
    try { history.replaceState(null, '', location.pathname); } catch {}
  }
  const choice = await intro.run(game, { hasSave: !!saveData, saveData });
  let loadFailed = false;
  if (choice.mode === 'continue') {
    try { game.loadFrom(saveData); game.worldId = worldId || saveData.worldId || cloud.newWorldId(); }
    catch (e) {
      console.error('save load failed, starting fresh', e);
      game.backupSave(String(e && e.message));
      loadFailed = true; choice.mode = 'new'; choice.opts = choice.opts || {};
      game.newWorld(choice.opts);
      game.worldId = cloud.newWorldId(); // never overwrite the damaged world in the cloud
    }
  } else {
    game.deleteSave();
    game.newWorld(choice.opts || {});
    game.worldId = cloud.newWorldId();
  }
  if (qaMode) game.worldId = null; else cloud.setCurrentWorldId(game.worldId);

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

  // first upload right away so a brand-new nation shows up in everyone's world list
  setTimeout(() => { if (!game.skipSaveOnUnload) game.save(true, { cloud: 'force' }); }, 4000);
  // autosave: local every 30 s, cloud at most every ~25 s, plus whenever the tab is hidden or closed
  setInterval(() => { if (game.started && !game.skipSaveOnUnload) game.save(true); }, 30000);
  document.addEventListener('visibilitychange', () => { if (document.hidden && game.started && !game.skipSaveOnUnload) game.save(true, { cloud: 'force' }); });
  window.addEventListener('pagehide', () => { if (game.started && !game.skipSaveOnUnload) game.save(true, { cloud: 'force' }); });
  window.addEventListener('beforeunload', () => { if (!game.skipSaveOnUnload) game.save(true, { cloud: false }); });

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

function showBootLoader() {
  if (document.getElementById('boot-loader')) return;
  const d = document.createElement('div'); d.id = 'boot-loader';
  d.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:14px;background:radial-gradient(ellipse at center,#16324a 0%,#060b14 75%);color:#f3d27a;font:600 15px Inter,system-ui,sans-serif;letter-spacing:.08em;z-index:50';
  d.innerHTML = '<div style="font:900 44px \'Playfair Display\',Georgia,serif;letter-spacing:.06em">AUGUST REPUBLIC</div><div style="opacity:.75">☁️ Retrieving your nation from the cloud…</div>';
  document.body.appendChild(d);
}
function hideBootLoader() { document.getElementById('boot-loader')?.remove(); }

boot().catch(e => {
  console.error(e);
  document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;inset:20px;color:#f88;background:#111;padding:20px;z-index:999;white-space:pre-wrap">${e.stack || e}</pre>`);
});
