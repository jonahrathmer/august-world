// GeoBuilder: accumulates primitive shapes into ONE non-indexed BufferGeometry with
// attributes: position, normal, color (vec3), emissive (vec4: rgb + alwaysOn flag)
// Coordinates are local to a building footprint: x in [0,w], z in [0,h], y=0 is ground (land level).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const _c = new THREE.Color();
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();

export class GB {
  constructor() { this.parts = []; }
  _add(geo, color, emissive, always = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (geo.index) geo.dispose();
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3), em = new Float32Array(n * 4);
    _c.set(color);
    const ec = emissive != null ? new THREE.Color(emissive) : null;
    for (let i = 0; i < n; i++) {
      col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
      if (ec) { em[i * 4] = ec.r; em[i * 4 + 1] = ec.g; em[i * 4 + 2] = ec.b; em[i * 4 + 3] = always; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('emissive', new THREE.BufferAttribute(em, 4));
    if (g.attributes.uv) g.deleteAttribute('uv');
    if (!g.attributes.normal) g.computeVertexNormals();
    this.parts.push(g);
    return g;
  }
  _place(geo, x, y, z, rx = 0, ry = 0, rz = 0) {
    _e.set(rx, ry, rz); _q.setFromEuler(_e);
    _m.compose(new THREE.Vector3(x, y, z), _q, new THREE.Vector3(1, 1, 1));
    geo.applyMatrix4(_m); return geo;
  }
  // box with bottom at y
  box(cx, y, cz, sx, sy, sz, color, emissive = null, ry = 0, always = 0) {
    const g = new THREE.BoxGeometry(sx, sy, sz);
    this._place(g, cx, y + sy / 2, cz, 0, ry, 0);
    return this._add(g, color, emissive, always);
  }
  cyl(cx, y, cz, rt, rb, h, seg, color, emissive = null, always = 0) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg);
    this._place(g, cx, y + h / 2, cz);
    return this._add(g, color, emissive, always);
  }
  cone(cx, y, cz, r, h, seg, color, ry = 0) {
    const g = new THREE.ConeGeometry(r, h, seg);
    this._place(g, cx, y + h / 2, cz, 0, ry, 0);
    return this._add(g, color);
  }
  sphere(cx, cy, cz, r, color, emissive = null, always = 0, ws = 8, hs = 6) {
    const g = new THREE.SphereGeometry(r, ws, hs);
    this._place(g, cx, cy, cz);
    return this._add(g, color, emissive, always);
  }
  halfSphere(cx, y, cz, r, color, emissive = null) {
    const g = new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    this._place(g, cx, y, cz);
    return this._add(g, color, emissive);
  }
  // pitched roof (gable) along x axis; base at y, size sx x sz, ridge height h
  gable(cx, y, cz, sx, sz, h, color, ry = 0) {
    const shape = new THREE.Shape();
    shape.moveTo(-sz / 2, 0); shape.lineTo(sz / 2, 0); shape.lineTo(0, h); shape.lineTo(-sz / 2, 0);
    const g = new THREE.ExtrudeGeometry(shape, { depth: sx, bevelEnabled: false });
    g.translate(0, 0, -sx / 2); g.rotateY(Math.PI / 2);
    this._place(g, cx, y, cz, 0, ry, 0);
    return this._add(g, color);
  }
  // hip/pyramid roof
  pyramid(cx, y, cz, sx, sz, h, color, ry = 0) {
    const g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1);
    g.rotateY(Math.PI / 4); g.scale(sx, h, sz); 
    this._place(g, cx, y + h / 2, cz, 0, ry, 0);
    return this._add(g, color);
  }
  // flat quad facing direction (nx,nz) on a facade (for windows): center cx,cy,cz size w x h
  quad(cx, cy, cz, w, h, nx, nz, color, emissive = null, always = 0) {
    const g = new THREE.PlaneGeometry(w, h);
    const ry = Math.atan2(nx, nz);
    this._place(g, cx, cy, cz, 0, ry, 0);
    return this._add(g, color, emissive, always);
  }
  // horizontal quad (top facing up)
  flat(cx, y, cz, sx, sz, color, emissive = null, always = 0) {
    const g = new THREE.PlaneGeometry(sx, sz); g.rotateX(-Math.PI / 2);
    this._place(g, cx, y, cz);
    return this._add(g, color, emissive, always);
  }
  // window grid on all 4 sides of a box (center cx,cz, base y0, size sx,sz), floors from y0+startY
  windows(cx, y0, cz, sx, sz, floors, floorH, opts = {}) {
    const { cols = Math.max(1, Math.round(sx / 0.18)), colsZ = Math.max(1, Math.round(sz / 0.18)), glass = 0x2c4a66, lit = 0xffd38a, litProb = 0.55, seed = 1, startY = 0.05, winH = 0.6, winW = 0.62, band = false } = opts;
    let s = seed * 9301 + 49297;
    const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    const off = 0.006;
    for (let f = 0; f < floors; f++) {
      const cy = y0 + startY + f * floorH + floorH * 0.5;
      const wh = floorH * winH;
      if (band) {
        // continuous glass band
        const on = rnd() < litProb;
        this.quad(cx, cy, cz + sz / 2 + off, sx * 0.94, wh, 0, 1, glass, on ? lit : null);
        this.quad(cx, cy, cz - sz / 2 - off, sx * 0.94, wh, 0, -1, glass, rnd() < litProb ? lit : null);
        this.quad(cx + sx / 2 + off, cy, cz, sz * 0.94, wh, 1, 0, glass, rnd() < litProb ? lit : null);
        this.quad(cx - sx / 2 - off, cy, cz, sz * 0.94, wh, -1, 0, glass, rnd() < litProb ? lit : null);
        continue;
      }
      const cw = sx / cols, czw = sz / colsZ;
      for (let c = 0; c < cols; c++) {
        const x = cx - sx / 2 + cw * (c + 0.5);
        this.quad(x, cy, cz + sz / 2 + off, cw * winW, wh, 0, 1, glass, rnd() < litProb ? lit : null);
        this.quad(x, cy, cz - sz / 2 - off, cw * winW, wh, 0, -1, glass, rnd() < litProb ? lit : null);
      }
      for (let c = 0; c < colsZ; c++) {
        const z = cz - sz / 2 + czw * (c + 0.5);
        this.quad(cx + sx / 2 + off, cy, z, czw * winW, wh, 1, 0, glass, rnd() < litProb ? lit : null);
        this.quad(cx - sx / 2 - off, cy, z, czw * winW, wh, -1, 0, glass, rnd() < litProb ? lit : null);
      }
    }
  }
  build() {
    if (!this.parts.length) return new THREE.BufferGeometry();
    const g = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    return g;
  }
}

// Shared material for all city geometry: vertex colors + emissive attribute modulated by night
export function makeCityMaterial(uniforms) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.05 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = uniforms.uNight; sh.uniforms.uTime = uniforms.uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 emissive;\nvarying vec4 vEm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEm = emissive;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vEm;\nuniform float uNight;\nuniform float uTime;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float onF = max(uNight, vEm.a);
        totalEmissiveRadiance += vEm.rgb * onF * (0.75 + vEm.a * 0.55);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.55, uNight * (1.0 - step(0.01, vEm.r + vEm.g + vEm.b)) * 0.0);`);
  };
  return mat;
}
