// Terrain mesh (vertex colored, overlay texture + build grid), animated water, trees
import * as THREE from 'three';
import { N, T, LAND_H, idx, inBounds } from '../core/constants.js';
import { makeNoise2D, hash2 } from '../core/noise.js';

const PALETTES = {
  tropical: { grass: [0x5f9e3f, 0x86b552], forest: [0x3a7a30, 0x4b8a38], sand: [0xf1dfa8, 0xe6cf8f], rock: [0x7d7a6a, 0x5f6b4a], floor: [0xe9dcae, 0x1d5c7a], shallow: 0x3fe0d0, deep: 0x0a4f8a },
  mediterranean: { grass: [0x8aa84c, 0xa3b65a], forest: [0x4f7a35, 0x5d8a3e], sand: [0xefe0b8, 0xe0cf9c], rock: [0x9a8f7c, 0xb5aa95], floor: [0xe3d9b5, 0x1a4f78], shallow: 0x46c9e0, deep: 0x0b3f7a },
  rainforest: { grass: [0x3f9a35, 0x58b03a], forest: [0x1f6a25, 0x2c7d2c], sand: [0xe8d39a, 0xd9c283], rock: [0x6a6f55, 0x56603f], floor: [0xd9cfa0, 0x174f63], shallow: 0x3cc9b5, deep: 0x0b4a6e },
};

export class Terrain {
  constructor(game) {
    this.game = game;
    this.gfx = game.gfx; this.world = game.world;
    this.pal = PALETTES[this.world.climate] || PALETTES.tropical;
    this.group = new THREE.Group();
    this.gfx.scene.add(this.group);
    // overlay texture
    this.overlayData = new Uint8Array(N * N * 4);
    this.overlayTex = new THREE.DataTexture(this.overlayData, N, N, THREE.RGBAFormat);
    this.overlayTex.magFilter = THREE.NearestFilter; this.overlayTex.minFilter = THREE.NearestFilter;
    this.overlayTex.needsUpdate = true;
    this.overlayMode = 'zones'; // zones | power | landValue | pollution | safety | health | education | fun | water | none
    this.uGrid = { value: 0 };
    this.build();
    this.buildWater();
    this.buildTrees();
  }

  heightAt(vx, vy) {
    // vertex height: land if any adjacent tile is land
    const w = this.world;
    let land = 0, mount = 0, cnt = 0, elevSum = 0;
    for (const [dx, dy] of [[-1,-1],[0,-1],[-1,0],[0,0]]) {
      const x = vx + dx, y = vy + dy;
      const t = w.t(x, y); cnt++;
      if (t !== T.WATER) land++;
      if (t === T.MOUNTAIN) { mount++; elevSum += w.elev[idx(x, y)]; }
    }
    if (land === 0) return null;
    if (mount === 4) return LAND_H + Math.min(4.5, Math.max(0.35, (elevSum / 4 - 0.88) * 7));
    return LAND_H;
  }

  build() {
    const w = this.world, pal = this.pal;
    const noise = makeNoise2D(w.seed + 5);
    // distance-to-land for water depth
    const dl = new Float32Array((N + 1) * (N + 1)).fill(99);
    const S = N + 1;
    const q = []; 
    for (let vy = 0; vy <= N; vy++) for (let vx = 0; vx <= N; vx++) if (this.heightAt(vx, vy) !== null) { dl[vy * S + vx] = 0; q.push(vy * S + vx); }
    for (let h = 0; h < q.length; h++) {
      const i = q[h]; const x = i % S, y = (i / S) | 0; const d = dl[i]; if (d > 12) continue;
      for (const [ax, ay] of [[1,0],[-1,0],[0,1],[0,-1]]) { const nx = x + ax, ny = y + ay; if (nx < 0 || ny < 0 || nx > N || ny > N) continue; const j = ny * S + nx; if (dl[j] > d + 1) { dl[j] = d + 1; q.push(j); } }
    }
    this.distLand = dl;
    const pos = [], col = [], idxs = [];
    const c = new THREE.Color(), c2 = new THREE.Color();
    const hm = new Float32Array(N * N); // tile center height for water shader
    for (let vy = 0; vy <= N; vy++) for (let vx = 0; vx <= N; vx++) {
      let h = this.heightAt(vx, vy);
      const nz = noise(vx * 0.15, vy * 0.15) * 0.5 + 0.5;
      const nz2 = hash2(vx, vy, 3);
      if (h === null) {
        const d = dl[vy * S + vx];
        h = -0.35 - Math.min(d, 10) * 0.32 + nz * 0.15;
        c.setHex(pal.floor[0]).lerp(c2.setHex(pal.floor[1]), Math.min(1, (d - 1) / 5));
      } else {
        // color by dominant adjacent tile
        let tc = { [T.SAND]: 0, [T.GRASS]: 0, [T.FOREST]: 0, [T.MOUNTAIN]: 0 };
        for (const [dx, dy] of [[-1,-1],[0,-1],[-1,0],[0,0]]) { const t = w.t(vx + dx, vy + dy); if (t !== T.WATER) tc[t]++; }
        const sand = tc[T.SAND] > 0 && tc[T.SAND] >= tc[T.GRASS] + tc[T.FOREST] - 1;
        if (tc[T.MOUNTAIN] >= 3) {
          c.setHex(pal.rock[0]).lerp(c2.setHex(pal.rock[1]), nz);
          if (h > LAND_H + 4) c.lerp(c2.setHex(0xe8eef0), Math.min(1, (h - LAND_H - 4) / 3) * (w.climate === 'mediterranean' ? 0.6 : 0.25));
          h += (nz - 0.5) * 0.35 * Math.min(1, (h - LAND_H));
        } else if (sand) c.setHex(pal.sand[0]).lerp(c2.setHex(pal.sand[1]), nz);
        else if (tc[T.FOREST] >= 2) c.setHex(pal.forest[0]).lerp(c2.setHex(pal.forest[1]), nz);
        else c.setHex(pal.grass[0]).lerp(c2.setHex(pal.grass[1]), nz);
        c.multiplyScalar(0.92 + nz2 * 0.12);
      }
      pos.push(vx, h, vy); col.push(c.r, c.g, c.b);
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const a = y * S + x, b = a + 1, d = a + S, e = d + 1;
      // alternate diagonal for nicer slopes
      if ((x + y) & 1) { idxs.push(a, d, b, b, d, e); } else { idxs.push(a, d, e, a, e, b); }
      hm[idx(x, y)] = (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[d * 3 + 1] + pos[e * 3 + 1]) / 4;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idxs); geo.computeVertexNormals();
    if (!this.mat) {
      this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
      const ov = this.overlayTex, ug = this.uGrid;
      this.mat.onBeforeCompile = (sh) => {
        sh.uniforms.uOverlay = { value: ov }; sh.uniforms.uGrid = ug;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed,1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWPos; uniform sampler2D uOverlay; uniform float uGrid;`)
          .replace('#include <color_fragment>', `#include <color_fragment>
            vec2 ouv = vWPos.xz / ${N.toFixed(1)};
            if (ouv.x > 0.0 && ouv.y > 0.0 && ouv.x < 1.0 && ouv.y < 1.0 && vWPos.y > ${(LAND_H - 0.05).toFixed(2)} && vWPos.y < ${(LAND_H + 0.2).toFixed(2)}) {
              vec4 ov = texture2D(uOverlay, ouv);
              diffuseColor.rgb = mix(diffuseColor.rgb, ov.rgb, ov.a);
              if (uGrid > 0.0) {
                vec2 f = abs(fract(vWPos.xz) - 0.5);
                float line = smoothstep(0.47, 0.5, max(f.x, f.y));
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), line * 0.22 * uGrid);
              }
            }`);
      };
    }
    if (this.mesh) { this.group.remove(this.mesh); this.mesh.geometry.dispose(); }
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.receiveShadow = true; this.mesh.castShadow = true;
    this.group.add(this.mesh);
    // ocean floor skirt far away
    if (!this.floor) {
      this.floor = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), new THREE.MeshStandardMaterial({ color: pal.floor[1], roughness: 1 }));
      this.floor.rotation.x = -Math.PI / 2; this.floor.position.set(N / 2, -3.8, N / 2);
      this.group.add(this.floor);
    }
    // height texture for water
    if (!this.hTex) {
      this.hTex = new THREE.DataTexture(hm, N, N, THREE.RedFormat, THREE.FloatType);
      this.hTex.magFilter = THREE.LinearFilter; this.hTex.minFilter = THREE.LinearFilter;
    } else this.hTex.image.data.set(hm);
    this.hTex.needsUpdate = true;
    this.refreshOverlay();
  }

  buildWater() {
    const pal = this.pal;
    const geo = new THREE.PlaneGeometry(1600, 1600, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uTime: this.gfx.uniforms.uTime, uNight: this.gfx.uniforms.uNight,
        uH: { value: this.hTex }, uSunDir: { value: this.gfx.sunDir }, uShallow: { value: new THREE.Color(pal.shallow) }, uDeep: { value: new THREE.Color(pal.deep) },
        uSky: { value: new THREE.Color(0x9fd0ff) },
      }]),
      vertexShader: `
        varying vec3 vW; 
        #include <fog_pars_vertex>
        void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform float uTime; uniform float uNight; uniform sampler2D uH; uniform vec3 uSunDir; uniform vec3 uShallow; uniform vec3 uDeep; uniform vec3 uSky;
        varying vec3 vW;
        #include <fog_pars_fragment>
        float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x), mix(hsh(i+vec2(0,1)),hsh(i+vec2(1,1)),f.x), f.y); }
        void main(){
          vec2 uv = vW.xz / ${N.toFixed(1)};
          float h = -4.0;
          if (uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0) h = texture2D(uH, uv).r;
          float depth = clamp(-h, 0.0, 4.0);
          // normals from layered noise
          vec2 p = vW.xz * 0.6;
          float t = uTime;
          float e = 0.08;
          float n1 = vn(p + vec2(t*0.35, t*0.2)) + 0.5*vn(p*2.3 - vec2(t*0.5, -t*0.3));
          float nx = vn(p + vec2(e,0.0) + vec2(t*0.35, t*0.2)) + 0.5*vn((p+vec2(e,0.0))*2.3 - vec2(t*0.5, -t*0.3));
          float nz = vn(p + vec2(0.0,e) + vec2(t*0.35, t*0.2)) + 0.5*vn((p+vec2(0.0,e))*2.3 - vec2(t*0.5, -t*0.3));
          vec3 N = normalize(vec3((n1-nx)*1.2, 1.0, (n1-nz)*1.2));
          vec3 V = normalize(cameraPosition - vW);
          float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
          float df = smoothstep(0.0, 2.2, depth);
          vec3 col = mix(uShallow, uDeep, df);
          vec3 sky = mix(uSky, vec3(0.05,0.08,0.18), uNight);
          col = mix(col, sky, fres * 0.55);
          vec3 L = normalize(uSunDir);
          vec3 H = normalize(L + V);
          float spec = pow(max(dot(N, H), 0.0), 180.0) * step(0.0, L.y);
          col += vec3(1.0, 0.92, 0.8) * spec * 2.5;
          col *= mix(1.0, 0.18, uNight);
          // shoreline foam
          float foam = smoothstep(0.32, 0.0, depth - 0.02) * (0.6 + 0.4*sin(t*2.0 + vW.x*3.0 + vW.z*2.0));
          foam *= step(-3.9, h);
          col = mix(col, vec3(1.0), foam * 0.7 * (1.0 - uNight*0.7));
          float alpha = mix(0.55, 0.96, smoothstep(0.0, 1.6, depth));
          alpha = max(alpha, foam*0.8);
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    this.water = new THREE.Mesh(geo, mat);
    this.water.position.set(N / 2, 0, N / 2);
    this.water.renderOrder = 2;
    this.group.add(this.water);
  }

  // ---- trees ----
  buildTrees() {
    const w = this.world;
    if (this.trees) { for (const m of this.trees) { this.group.remove(m); m.geometry.dispose(); } }
    const palm = this.world.climate !== 'mediterranean';
    const spots = { round: [], palm: [], pine: [] };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = idx(x, y); const t = w.terrain[i];
      if (w.bld[i] || w.road[i] || w.zone[i]) continue;
      if (t === T.FOREST) {
        const n = 1 + Math.floor(hash2(x, y, 9) * 3);
        for (let k = 0; k < n; k++) spots[hash2(x, y, k + 20) < 0.25 && palm ? 'palm' : (w.climate === 'mediterranean' && hash2(x,y,k+40) < 0.5 ? 'pine' : 'round')].push([x + 0.2 + hash2(x, y, k) * 0.6, y + 0.2 + hash2(y, x, k) * 0.6, 0.7 + hash2(x, y, k + 7) * 0.6]);
      } else if (t === T.SAND && palm && hash2(x, y, 11) < 0.18) spots.palm.push([x + 0.5, y + 0.5, 0.8 + hash2(x, y, 12) * 0.5]);
      else if (t === T.GRASS && hash2(x, y, 13) < 0.04) spots.round.push([x + 0.5, y + 0.5, 0.6 + hash2(x, y, 14) * 0.4]);
      else if (t === T.MOUNTAIN && hash2(x, y, 15) < 0.25) spots[w.climate === 'mediterranean' ? 'pine' : 'round'].push([x + 0.5, y + 0.5, 0.7]);
    }
    this.treeSpots = spots;
    const meshes = [];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const mk = (geo, color, list, yOff, isTrunk) => {
      if (!list.length) return;
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true });
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach(([x, z, sc], k) => {
        const hgt = this.terrainHeight(x, z);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), hash2(k, 3, 1) * 6.28);
        p.set(x, hgt + yOff * sc, z); s.set(sc, sc, sc);
        m4.compose(p, q, s); im.setMatrixAt(k, m4);
        if (!isTrunk) im.setColorAt(k, new THREE.Color(color).multiplyScalar(0.8 + hash2(k, 5, 2) * 0.4));
      });
      im.castShadow = true; im.receiveShadow = true;
      im.instanceMatrix.needsUpdate = true;
      this.group.add(im); meshes.push(im);
    };
    // round tree
    const trunk = new THREE.CylinderGeometry(0.05, 0.07, 0.4, 5); trunk.translate(0, 0.2, 0);
    const crown = new THREE.IcosahedronGeometry(0.32, 0); crown.translate(0, 0.55, 0);
    mk(trunk, 0x6b4a2b, spots.round, 0, true); mk(crown, 0x3f8f35, spots.round, 0, false);
    // palm
    const ptrunk = new THREE.CylinderGeometry(0.035, 0.06, 0.9, 5); ptrunk.translate(0, 0.45, 0);
    const leaves = new THREE.ConeGeometry(0.45, 0.22, 7, 1, true); leaves.translate(0, 0.86, 0);
    mk(ptrunk, 0x8a6a42, spots.palm, 0, true); mk(leaves, 0x4caf3f, spots.palm, 0, false);
    // pine
    const pine = new THREE.ConeGeometry(0.25, 0.8, 6); pine.translate(0, 0.55, 0);
    mk(trunk, 0x5b3a1b, spots.pine, 0, true); mk(pine, 0x2e5e2a, spots.pine, 0, false);
    this.trees = meshes;
  }

  terrainHeight(x, z) {
    const tx = Math.floor(x), ty = Math.floor(z);
    if (!inBounds(tx, ty)) return -1;
    const t = this.world.terrain[idx(tx, ty)];
    if (t === T.MOUNTAIN) { const h = this.heightAt(Math.round(x), Math.round(z)); return h ?? LAND_H; }
    return t === T.WATER ? 0 : LAND_H;
  }

  // ---- overlay ----
  setOverlay(mode) { this.overlayMode = mode; this.refreshOverlay(); }
  refreshOverlay() {
    const w = this.world, d = this.overlayData, mode = this.overlayMode;
    const ZC = [null, [80, 220, 90], [70, 150, 255], [250, 200, 50]];
    for (let i = 0; i < N * N; i++) {
      const o = i * 4; let r = 0, g = 0, b = 0, a = 0;
      const own = w.owned[i];
      if (w.terrain[i] !== T.WATER) {
        if (mode === 'zones' || mode === 'none') {
          const z = w.zone[i];
          if (z && !w.bld[i] && mode === 'zones') { [r, g, b] = ZC[z]; a = 120; }
          else if (z && mode === 'zones') { [r, g, b] = ZC[z]; a = 40; }
        } else {
          let v = 0, good = true;
          if (mode === 'power') v = w.power[i] ? 1 : 0;
          else if (mode === 'water') v = w.water[i] ? 1 : 0;
          else if (mode === 'landValue') v = w.landValue[i] / 100;
          else if (mode === 'pollution') { v = Math.min(1, w.pollution[i] / 40); good = false; }
          else v = Math.min(1, w[mode]?.[i] || 0);
          const hot = good ? [40 + 200 * (1 - v), 60 + 190 * v, 60] : [60 + 190 * v, 200 * (1 - v) + 40, 60];
          [r, g, b] = hot; a = 150;
          if ((mode === 'power' || mode === 'water') && !w.bld[i] && !w.zone[i] && !w.road[i]) a = v ? 70 : 0;
        }
        if (!own) { r = r * 0.4 + 10; g = g * 0.4 + 10; b = b * 0.4 + 20; a = Math.max(a, 110); }
      }
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = a;
    }
    this.overlayTex.needsUpdate = true;
  }
}
