# AUGUST REPUBLIC — Architecture

A browser city-builder (SimCity-style) + geopolitics game made for **August**: a freedom-loving,
anti-big-government guy (half Danish, half Russian, grew up in Denmark) who keeps looking for the
perfect country to live in (Thailand, Brazil…). His partner **Angelina** is originally from Russia;
they want to have kids soon. The player IS August: he founds his own nation and builds it.

Stack: Vite + vanilla ES modules + Three.js 0.170. `npm run dev` / `npm run build` (dist/) /
`SINGLE=1 npm run build` (one-file HTML in dist-single/). Images in `src/assets/` are imported
via `import url from '../assets/x.jpg'`.

## Photos of August (src/assets)
- `august_portrait.jpg` 384² head & shoulders (glasses, striped shirt) — use for advisor/leader UI
- `august_face.jpg` 250×270 tight face crop — for statues/billboards/stamps
- `august_full.jpg` 340×680 standing, arms crossed — for intro/cinematics
- `august_photo.jpg` full original photo (him next to the “august residence” sign)
- `august_sign.jpg` the “august residence” sign on a white pillar
No photo of Angelina exists — represent her with a stylish illustrated avatar/emoji/initial monogram, never a fake photo.

## Core (owned by the lead — do NOT edit unless your task says so; request changes in your report)
- `src/core/constants.js` N=128 map, LAND_H=0.25, tile types `T`, zones `Z`, `idx(x,y)`.
- `src/core/world.js` `World`: typed arrays per tile (`terrain, zone, road, bld, owned, region, power, water,
  landValue, pollution, safety, health, education, fun`), `regions[]` (islands: {id,name,owned,cx,cy,size,main}),
  `recomputeOwned()`, `canPlace(x,y,w,h,{terrain})`.
- `src/core/catalog.js` building defs `BUILDINGS`, `BUILDING_LIST`, `CATEGORIES`, `registerBuilding(def)`.
  fx keys: powerGen, powerUse, waterCap, radius, service, landValue, pollution, happiness, freedom,
  income (₳/month), jobs, defense, tourism, rDemand, cDemand, iDemand.
- `src/core/sim.js` `Sim`: `placeBuilding(type,x,y,{free,ignoreOwnership})`, `demolish(x,y,{force,free})`,
  `zoneRect`, `buildRoad(path)`, `bulldozeRect`, `bAt(x,y)`, `count(type)`, `isUnlocked(def)`, `spend(c)`,
  `addModifier(key, {rDemand,cDemand,iDemand,happiness,freedom,income,tourism,defense, until: day|null})`,
  `removeModifier(key)`, `setLevel(b, lvl)`, `_remove(b)`. `MILESTONES`, `dateOf(day)`.
- `src/core/game.js` `Game`: `on/emit`, `notify(msg, type, {icon,duration})` (type: info|good|bad|news),
  `state`, `world`, `sim`, `gfx`, `terrain`, `city`, `tools`, `ui`, `speed`, `paused`, `setSpeed(s)`, `save()`, `date`.
- `src/render/renderer.js` `Gfx`: `scene`, `camera`, `rig {tx,tz,dist,yaw,pitch}`, `flyTo(goal, sec)`,
  `timeOfDay` (0..1, 0.5 noon) / `setTimeOfDay`, `night` (0..1), `uniforms.uTime/uNight`, `updaters` (Set of fn(dt,t)),
  `worldToScreen(x,y,z)`, `pickTile(cx,cy)`, `sun`, `renderer`.
- `src/render/terrain.js` `Terrain`: `terrainHeight(x,z)`, `refreshOverlay()`, `setOverlay(mode)`, `build()` (rebuild mesh after terrain/ownership change), `buildTrees()`.
- `src/render/geo.js` `GB` geometry builder (box/cyl/cone/sphere/gable/pyramid/quad/flat/windows) with vertex colors + emissive.
- `src/render/models.js` `MODELS[key] = (g:GB, b) => void` procedural models in footprint-local coords (x∈[0,w], z∈[0,h], y=0 ground).
- `src/render/cityMesh.js` chunk merging; `EXTRAS[modelKey] = (building, game) => THREE.Object3D` for
  special per-building objects (textures, animation via `obj.userData.update(dt,t,b)`); position in
  footprint-local coords (the city adds b.x, LAND_H, b.y).
- `src/render/tools.js` input tools; `game.tools.setTool('select'|'road'|'zone_r'|'zone_c'|'zone_i'|'dezone'|'bulldoze'|'build:<id>')`, `tools.enabled`.
- `src/ui/hud.js` + `hud.css` HUD. API on `game.ui`: `addTopButton({id,icon,label,onClick}) -> {el,setBadge}`,
  `openModal({title, html|el, width, kind, onClose}) -> {el, close}`, `closeModal()`, `addPanelSection(fn(building,{x,y}) -> html)`.
  CSS vars: --gold #e8b931, --glass, --serif 'Playfair Display', --sans 'Inter'. Classes: .glass .btn .btn.gold .hint .pos .neg

## World coordinates
Tile (x,y) covers world X∈[x,x+1], Z∈[y,y+1]. Land surface Y=LAND_H(0.25); sea level 0. Map centre (64,64) holds the
capital "August Residence" (2x2 at 63,63). A house is ~0.5 tall, skyscrapers 3–7, Freedom Tower ~15.

## Events (game.on)
`tick(dt)` every frame · `day(state)` · `month(state)` · `year(state)` · `budget(lines)` (mutate lines object to add
income/expense rows, e.g. lines['Trade with Denmark'] = 500) · `built/demolished/upgraded({building})` ·
`placed({building})` (player placed) · `zoned` · `roadsChanged` · `tilesChanged({x,y,w,h})` · `milestone({pop,title,index})` ·
`selected({x,y,building})` · `tool(id)` · `speed(s)` · `modal(open)` · `menuOpen(containerEl)` (append buttons to the menu) ·
`escape` · `gameStarted(state)` / `stateLoaded(state)` · `beforeSave(data)` ·
`sfx(name)` (audio plays: click, build, road, zone, bulldoze, error, cash, fanfare, alarm, explosion, notify, baby, war, diplomacy, launch) ·
`fx({type, x, y, w, h, ...})` (life module renders: build, dust, fireworks (at x,y or capital), explosion, smoke, confetti).

## Modules (src/modules/*.js) — each exports `install(game)`; installed after core & HUD exist.
Persist module data in `game.state.mods.<module>` (plain JSON). Must work after load (`stateLoaded`) and for new games (`gameStarted`).
Inject module CSS via a `<style>` tag or an imported `.css` file named after the module.
- intro.js: `run(game,{hasSave,saveData}) -> Promise<{mode:'continue'}|{mode:'new',opts:{name,motto,location,climate,colors,seed}}>` and `afterStart(game, choice)`.
- landmarks.js · life.js · audio.js (also `preinstall(game)`) · geopolitics.js · events.js · family.js · tutorial.js · cheats.js

## Rules for contributors
- Stay inside your own files. Never rewrite core files. Keep everything client-side; no network calls except Google Fonts.
- Performance matters (target 60fps on a laptop): prefer InstancedMesh, reuse materials, cap particle counts.
- Make it FUN and personal for August; tone: witty, warm, freedom/low-tax libertarian humour, geopolitics nerd. Not mean-spirited.
- Test in Chromium via Playwright (pre-installed): `require('playwright')`, launch with
  `args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']`. `window.game` is exposed.

## Extension hooks added for districts / cultures (v2)
- `registerCategory({id,name,icon})` in `core/catalog.js` (call at import time). A `culture` category ("Districts & Culture", 🏮) already exists.
- `ZONE_STYLES[styleId] = { palette?, decorate?(gb, opts, kind) }` in `render/models.js`. Grown zone buildings (res/com/ind)
  ask `game.styleAt(building)` (set by the districts module; returns a style id or '') — the style is part of the geometry
  cache key. Zone models receive `opts.palette = {walls:[], roofs:[], accent:[]}` and must use it when present.
  `decorate` adds extra geometry in footprint-local coords before rotation. After changing styles of tiles call
  `game.city.markRect(x,y,w,h)` to rebuild those chunks.
- Module tools: `game.tools.registerTool('mod:<name>', {rect, tileOk(x,y,arg), color, label(count,arg), apply(tiles,a,b,arg)->{ok,why}})`,
  activated with `game.tools.setTool('mod:<name>:<arg>')`.
- Flyout cards that are not buildings: `game.ui.addFlyoutItem(cat, {id,name,icon,desc,cost,size,tool,locked?,onClick?})`.
- Shared culture data: `src/modules/cultures.js` (`CULTURES`, `CULTURE_BY_ID`).
- EXTRAS objects: set `userData.noShadow` (on the root or a mesh) to skip shadow flags; geometries with `geometry.userData.shared` or roots with `userData.sharedGeo` are not disposed on removal; optional `userData.dispose()` is called on removal.
- `game.migration` (migration module): `wave(cultureId,{mode})`, `invite(cultureId,[x,y])`, `startFestival(id)`, `runCampaign(i)`, `toggleVisa(id)`, `debugInfo()`; communities in `state.mods.migration.comm`.
- `game.districts` (districts module): `cultureAt(x,y)`, `tileCounts()`, `paint(...)`, `CULTURES`, `SHOPS_BY_CULTURE`...

## Pacing director (game.director) — REQUIRED for story modals and recurring toasts
See src/core/director.js. Before opening any story modal (cabinet events, cables, family events, festivals with cards,
community requests...) call `game.director.tryStory(id, priority)`; if it returns false, retry on a later day/tick.
Priorities: 1 flavour (gap 75 s of play), 2 important (gap 35 s), 3 critical (no gap). During `director.earlyGame`
(first 150 s of play while pop < 60) only priority ≥ 2 is allowed. Recurring toasts: `game.director.toastOk(key, gapSec)`.
`game.director.busy()` tells whether any modal/banner/intro/welcome card is up; `addBusy(fn)` registers extra blockers.

## Cloud worlds & deployment
- `src/core/cloud.js` stores every nation in the Supabase table `public.august_worlds` (project "whyland"), gzip+base64 in `data`.
  Anyone can list/open/update/rename/archive (`hidden`) any world; there is no delete permission.
- Boot (`src/main.js`): `?world=ID` > `localStorage['august-world-id']` > no world (full intro). Newer of cloud/local wins.
  `?skipintro=1` (QA) never touches the cloud.
- `game.save(silent, {cloud:'auto'|'force'|false})`, `game.leaveWorld(id|null)`; UI in `src/modules/worlds.js` (⚙️ Menu → Worlds & Profiles, title screen "Open a Saved Nation").
- `.github/workflows/sync-production.yml` mirrors the game branch to `main`; Vercel deploys `main` to production.
