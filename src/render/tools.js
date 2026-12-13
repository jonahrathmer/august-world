// Input handling: camera controls + building tools with live previews
import * as THREE from 'three';
import { N, T, LAND_H, idx, inBounds } from '../core/constants.js';
import { BUILDINGS, ROAD_COST, BRIDGE_COST, ZONE_COST } from '../core/catalog.js';

export class Tools {
  constructor(game) {
    this.game = game; this.gfx = game.gfx;
    this.tool = 'select'; this.rot = 0;
    this.hover = null; this.dragStart = null; this.dragging = false;
    this.keys = new Set();
    this.enabled = true;
    // highlight instanced quads
    const hg = new THREE.PlaneGeometry(0.96, 0.96); hg.rotateX(-Math.PI / 2);
    this.hlMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false });
    this.hl = new THREE.InstancedMesh(hg, this.hlMat, 1024);
    this.hl.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(1024 * 3), 3);
    this.hl.count = 0; this.hl.renderOrder = 5; this.hl.frustumCulled = false;
    this.gfx.scene.add(this.hl);
    this.ghost = null;
    this.ghostMat = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.6, emissive: 0x224422, depthWrite: false });
    this.radiusRing = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.6, depthWrite: false }));
    this.radiusRing.visible = false; this.gfx.scene.add(this.radiusRing);
    this.label = document.createElement('div'); this.label.className = 'cursor-label'; document.body.appendChild(this.label);
    this.bind();
    this.gfx.updaters.add((dt) => this.updateKeys(dt));
  }

  // Module tools: tools.registerTool('mod:name', {rect:true, tileOk(x,y)->bool, color:0xRRGGBB, label(count)->string, apply(tiles,a,b)->{ok,why}})
  // Activate with setTool('mod:name') or setTool('mod:name:arg') (spec receives arg via this.toolArg).
  registerTool(id, spec) { (this.custom || (this.custom = {}))[id] = spec; }
  customSpec(t) { if (!this.custom || !t || !t.startsWith('mod:')) return null; const p = t.split(':'); return this.custom[p[0] + ':' + p[1]] || null; }

  setTool(t) {
    this.tool = t; this.cancelDrag();
    this.toolArg = t && t.startsWith('mod:') ? t.split(':').slice(2).join(':') : '';
    if (this.ghost) { this.gfx.scene.remove(this.ghost); this.ghost = null; }
    this.game.terrain.uGrid.value = t === 'select' ? 0 : 1;
    if (t.startsWith('build:')) {
      const def = BUILDINGS[t.slice(6)];
      const b = { type: def.id, w: def.size[0], h: def.size[1], level: 1, variant: 1, rot: 0 };
      const geo = this.game.city.buildingGeo(b);
      this.ghost = new THREE.Mesh(geo, this.ghostMat);
      this.ghost.renderOrder = 6;
      this.gfx.scene.add(this.ghost);
    }
    this.game.emit('tool', t);
    this.refreshPreview();
  }

  cancelDrag() { this.dragStart = null; this.dragging = false; this.hl.count = 0; }

  bind() {
    const el = this.gfx.renderer.domElement;
    let rDrag = null, mDrag = null;
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      el.setPointerCapture(e.pointerId);
      if (e.button === 2 || (e.button === 0 && e.altKey && false)) { rDrag = { x: e.clientX, y: e.clientY, moved: false }; return; }
      if (e.button === 1) { mDrag = { x: e.clientX, y: e.clientY }; e.preventDefault(); return; }
      if (e.button === 0) {
        const t = this.gfx.pickTile(e.clientX, e.clientY); if (!t) return;
        if (this.tool === 'select') { this.inspect(t.x, t.y); panStart = { x: e.clientX, y: e.clientY, tx: this.gfx.rig.tx, tz: this.gfx.rig.tz, moved: false }; return; }
        this.dragStart = t; this.dragging = true; this.refreshPreview();
      }
    });
    let panStart = null;
    el.addEventListener('pointermove', (e) => {
      if (rDrag || (panStart && this.tool === 'select')) {
        const d = rDrag || panStart;
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
        if (d.moved) { this.pan(-dx, -dy); d.x = e.clientX; d.y = e.clientY; }
      }
      if (mDrag) {
        const dx = e.clientX - mDrag.x, dy = e.clientY - mDrag.y;
        this.gfx.rig.yaw += dx * 0.006; this.gfx.rig.pitch = THREE.MathUtils.clamp(this.gfx.rig.pitch + dy * 0.004, 0.25, 1.45);
        mDrag.x = e.clientX; mDrag.y = e.clientY;
      }
      const t = this.gfx.pickTile(e.clientX, e.clientY);
      this.mouse = { x: e.clientX, y: e.clientY };
      if (t && (!this.hover || t.x !== this.hover.x || t.y !== this.hover.y)) { this.hover = t; this.refreshPreview(); }
      this.label.style.left = (e.clientX + 18) + 'px'; this.label.style.top = (e.clientY + 18) + 'px';
    });
    el.addEventListener('pointerup', (e) => {
      if (e.button === 2) { rDrag = null; return; }
      if (e.button === 1) { mDrag = null; return; }
      if (panStart) { panStart = null; }
      if (e.button === 0 && this.dragging) {
        const t = this.gfx.pickTile(e.clientX, e.clientY) || this.hover;
        this.apply(this.dragStart, t);
        this.cancelDrag(); this.refreshPreview();
      }
    });
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = this.gfx.rig; const f = Math.exp(e.deltaY * 0.0012);
      r.dist = THREE.MathUtils.clamp(r.dist * f, 6, 170);
    }, { passive: false });
    el.addEventListener('pointerleave', () => { this.label.style.display = 'none'; });
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      if (this.game.ui?.modalKind && k !== 'escape') return; // no tool or pan keys behind a modal
      this.keys.add(k);
      if (k === 'escape') { if (this.dragging) this.cancelDrag(); else this.setTool('select'); this.game.emit('escape'); }
      if (k === 'r' && this.tool.startsWith('build:')) { this.rot = (this.rot + 1) % 4; this.refreshPreview(); }
      if (k === 'b') this.setTool('bulldoze');
      if (k === 'x') this.setTool('road');
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
  }

  pan(dx, dy) {
    const r = this.gfx.rig; const s = r.dist * 0.0018;
    const fx = -Math.cos(r.yaw), fz = -Math.sin(r.yaw); // forward on ground
    const rx = -fz, rz = fx; // screen right
    r.tx = THREE.MathUtils.clamp(r.tx + (rx * dx - fx * dy) * s, -20, N + 20);
    r.tz = THREE.MathUtils.clamp(r.tz + (rz * dx - fz * dy) * s, -20, N + 20);
    r.goal = null;
  }

  updateKeys(dt) {
    if (!this.enabled) return;
    const r = this.gfx.rig; const sp = 600 * dt;
    const k = this.keys;
    if (k.has('w') || k.has('arrowup')) this.pan(0, -sp);
    if (k.has('s') || k.has('arrowdown')) this.pan(0, sp);
    if (k.has('a') || k.has('arrowleft')) this.pan(-sp, 0);
    if (k.has('d') || k.has('arrowright')) this.pan(sp, 0);
    if (k.has('q')) r.yaw -= dt * 1.4;
    if (k.has('e')) r.yaw += dt * 1.4;
    if (k.has('z') || k.has('=') || k.has('+')) r.dist = Math.max(6, r.dist * (1 - dt * 1.5));
    if (k.has('c') || k.has('-')) r.dist = Math.min(170, r.dist * (1 + dt * 1.5));
  }

  roadPath(a, b) {
    const path = [];
    if (!a || !b) return path;
    const dx = b.x - a.x, dy = b.y - a.y;
    const horizFirst = Math.abs(dx) >= Math.abs(dy);
    const sx = Math.sign(dx), sy = Math.sign(dy);
    let x = a.x, y = a.y; path.push([x, y]);
    if (horizFirst) { while (x !== b.x) { x += sx; path.push([x, y]); } while (y !== b.y) { y += sy; path.push([x, y]); } }
    else { while (y !== b.y) { y += sy; path.push([x, y]); } while (x !== b.x) { x += sx; path.push([x, y]); } }
    return path.slice(0, 400);
  }

  rectTiles(a, b) {
    const out = []; if (!a || !b) return out;
    const [x0, x1] = [Math.min(a.x, b.x), Math.max(a.x, b.x)], [y0, y1] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { out.push([x, y]); if (out.length >= 1024) return out; }
    return out;
  }

  refreshPreview() {
    const h = this.hover; const w = this.game.world; const S = this.game.state;
    const m = new THREE.Matrix4(); const col = new THREE.Color();
    let n = 0; let labelText = '';
    const put = (x, y, c, yy = LAND_H + 0.04) => {
      if (n >= 1024 || !inBounds(x, y)) return;
      const t = w.terrain[idx(x, y)];
      m.makeTranslation(x + 0.5, (t === T.MOUNTAIN ? this.game.terrain.terrainHeight(x + 0.5, y + 0.5) : t === T.WATER && !w.road[idx(x, y)] ? 0.06 : yy) + 0.02, y + 0.5);
      this.hl.setMatrixAt(n, m); col.set(c); this.hl.setColorAt(n, col); n++;
    };
    this.radiusRing.visible = false;
    if (this.ghost) this.ghost.visible = false;
    if (h) {
      const tool = this.tool;
      if (tool === 'road') {
        const path = this.dragging ? this.roadPath(this.dragStart, h) : [[h.x, h.y]];
        let cost = 0;
        for (const [x, y] of path) {
          if (!inBounds(x, y)) continue;
          const i = idx(x, y);
          const ok = w.owned[i] && !w.bld[i] && w.terrain[i] !== T.MOUNTAIN;
          if (ok && !w.road[i]) cost += w.terrain[i] === T.WATER ? BRIDGE_COST : ROAD_COST;
          put(x, y, ok ? 0x9fd0ff : 0xff5050);
        }
        labelText = `Road  ₳${cost.toLocaleString()}`;
      } else if (tool.startsWith('zone_') || tool === 'dezone' || tool === 'bulldoze') {
        const tiles = this.dragging ? this.rectTiles(this.dragStart, h) : [[h.x, h.y]];
        const zc = { zone_r: 0x50dc5a, zone_c: 0x4696ff, zone_i: 0xfac832, dezone: 0xdddddd, bulldoze: 0xff6040 }[tool];
        let cnt = 0;
        for (const [x, y] of tiles) {
          const i = idx(x, y); if (!inBounds(x, y)) continue;
          let ok = !!w.owned[i];
          if (tool.startsWith('zone_')) ok = ok && w.owned[i] === 1 && !w.road[i] && !w.bld[i] && w.terrain[i] !== T.WATER && w.terrain[i] !== T.MOUNTAIN;
          if (ok) cnt++;
          put(x, y, ok ? zc : 0xff3030);
        }
        if (tool.startsWith('zone_')) labelText = `${cnt} tiles  ₳${(cnt * ZONE_COST).toLocaleString()}`;
        else if (tool === 'bulldoze') labelText = 'Bulldoze';
        else labelText = 'De-zone';
      } else if (tool.startsWith('build:')) {
        const def = BUILDINGS[tool.slice(6)]; const [bw, bh] = def.size;
        const x0 = h.x - Math.floor((bw - 1) / 2), y0 = h.y - Math.floor((bh - 1) / 2);
        const can = w.canPlace(x0, y0, bw, bh, { terrain: def.terrain });
        const unlocked = this.game.sim.isUnlocked(def);
        const unique = def.unique && this.game.sim.count(def.id) > 0;
        const afford = this.game.sim.canAfford(def.cost);
        const ok = can.ok && unlocked && !unique && afford;
        for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) put(x, y, ok ? 0x60ff80 : 0xff4040);
        if (this.ghost) {
          this.ghost.visible = true;
          this.ghost.position.set(x0, LAND_H + 0.01, y0);
          this.ghostMat.emissive.set(ok ? 0x113311 : 0x551111);
        }
        if (def.fx.radius) {
          this.radiusRing.visible = true;
          this.radiusRing.position.set(x0 + bw / 2, LAND_H + 0.06, y0 + bh / 2);
          this.radiusRing.scale.setScalar(def.fx.radius);
        }
        labelText = ok ? `${def.name}  ₳${def.cost.toLocaleString()}` : (!unlocked ? `🔒 ${def.unlockPop.toLocaleString()} citizens` : unique ? 'Already built' : !afford ? 'Not enough ₳' : can.why);
      } else if (this.customSpec(tool)) {
        const spec = this.customSpec(tool);
        const tiles = spec.rect === false || !this.dragging ? [[h.x, h.y]] : this.rectTiles(this.dragStart, h);
        let cnt = 0;
        for (const [x, y] of tiles) {
          if (!inBounds(x, y)) continue;
          const ok = spec.tileOk ? spec.tileOk(x, y, this.toolArg) : true;
          if (ok) cnt++;
          put(x, y, ok ? (typeof spec.color === 'function' ? spec.color(this.toolArg) : (spec.color || 0xffd166)) : 0xff3030);
        }
        labelText = spec.label ? spec.label(cnt, this.toolArg) : '';
      } else if (tool === 'select') {
        put(h.x, h.y, 0xffffff);
        const b = this.game.sim.bAt(h.x, h.y);
        labelText = b ? (BUILDINGS[b.type].name + (BUILDINGS[b.type].grown ? ` (L${b.level})` : '')) : '';
      }
    }
    this.hl.count = n; this.hl.instanceMatrix.needsUpdate = true; if (this.hl.instanceColor) this.hl.instanceColor.needsUpdate = true;
    this.label.textContent = labelText; this.label.style.display = labelText ? 'block' : 'none';
  }

  apply(a, b) {
    const sim = this.game.sim; const tool = this.tool; let res = null;
    if (!a || !b) return;
    if (tool === 'road') { res = sim.buildRoad(this.roadPath(a, b)); if (res.ok) this.game.emit('sfx', 'road'); }
    else if (tool.startsWith('zone_')) { res = sim.zoneRect(a.x, a.y, b.x, b.y, { zone_r: 1, zone_c: 2, zone_i: 3 }[tool]); if (res.ok) this.game.emit('sfx', 'zone'); }
    else if (tool === 'dezone') { res = sim.zoneRect(a.x, a.y, b.x, b.y, 0); }
    else if (tool === 'bulldoze') { res = sim.bulldozeRect(a.x, a.y, b.x, b.y); if (res.ok) { this.game.emit('sfx', 'bulldoze'); this.game.emit('fx', { type: 'dust', x: b.x, y: b.y }); } }
    else if (this.customSpec(tool)) {
      const spec = this.customSpec(tool);
      const tiles = spec.rect === false ? [[b.x, b.y]] : this.rectTiles(a, b);
      try { res = spec.apply(tiles.filter(([x, y]) => inBounds(x, y) && (!spec.tileOk || spec.tileOk(x, y, this.toolArg))), a, b, this.toolArg) || null; }
      catch (e) { console.error('tool apply failed', tool, e); }
    }
    else if (tool.startsWith('build:')) {
      const def = BUILDINGS[tool.slice(6)]; const [bw, bh] = def.size;
      const x0 = b.x - Math.floor((bw - 1) / 2), y0 = b.y - Math.floor((bh - 1) / 2);
      res = sim.placeBuilding(def.id, x0, y0, { rot: this.rot });
      if (res.ok) {
        res.building.rot = this.rot; this.game.city.markRect(x0, y0, bw, bh);
        this.game.emit('sfx', 'build'); this.game.emit('fx', { type: 'build', x: x0, y: y0, w: bw, h: bh });
        this.game.emit('placed', { building: res.building });
      }
      else { this.game.notify(res.why || 'Cannot build here', 'bad'); this.game.emit('sfx', 'error'); }
    }
    if (res && res.ok) { this.game.terrain.refreshOverlay(); this.game.treesDirty = true; }
    else if (res && !res.ok && res.why) this.game.notify(res.why, 'bad');
  }

  inspect(x, y) {
    const b = this.game.sim.bAt(x, y);
    this.game.emit('selected', { x, y, building: b });
    this.game.emit('sfx', 'click');
  }
}
