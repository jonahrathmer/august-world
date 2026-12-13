// Cult of August — shared rendering kit: materials (night-lit poster materials, gold, stone), cell-UV
// plane geometries for the atlases, rotation-aware mount() for EXTRAS, and a tiny flicker-glow Points layer.
import * as THREE from 'three';
import { posterTex, bannerTex, stoneTex, blimpTex, signalTex, coinTex, plaqueTex, logoTex, altarTex, founderTex, posterCellUV, bannerCellUV, PW, PH, BW, BH } from './art.js';

let K = null;
const lit = [];        // [material, dayIntensity, nightIntensity]
export function kit() { return K || (K = makeKit()); }

// per-frame: drive emissive intensity of lit materials from uNight (called by cult.js updater)
export function updateKit(night) {
  if (!K) return;
  for (const [m, d, n] of lit) m.emissiveIntensity = d + (n - d) * night;
  K.uNight.value = night;
}

function litMat(map, day = 0.1, night = 0.95, opts = {}) {
  const m = new THREE.MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: day, roughness: 0.55, metalness: 0, ...opts });
  lit.push([m, day, night]);
  return m;
}

function makeKit() {
  const k = {};
  k.uNight = { value: 0 }; k.uTime = { value: 0 };
  k.poster = litMat(posterTex(), 0.12, 0.9);
  k.banner = litMat(bannerTex(), 0.08, 0.75, { side: THREE.DoubleSide });
  k.blimpSkin = litMat(blimpTex(), 0.1, 0.8);
  k.plaque = new THREE.MeshStandardMaterial({ map: plaqueTex(), metalness: 0.6, roughness: 0.35 });
  k.logo = litMat(logoTex(), 0.15, 1.1);
  k.altar = litMat(altarTex(), 0.25, 1.2);
  k.founder = litMat(founderTex(), 0.1, 0.8);
  k.coin = new THREE.MeshStandardMaterial({ map: coinTex(), metalness: 0.75, roughness: 0.3, emissive: 0x332200, emissiveIntensity: 0.4 });
  k.stoneFace = new THREE.MeshStandardMaterial({ map: stoneTex(), roughness: 0.95, metalness: 0 });
  k.gold = new THREE.MeshStandardMaterial({ color: 0xf0c040, metalness: 1, roughness: 0.26, emissive: 0x3a2600, emissiveIntensity: 0.6 });
  k.goldDark = new THREE.MeshStandardMaterial({ color: 0xb88a1e, metalness: 1, roughness: 0.35, emissive: 0x2a1a00, emissiveIntensity: 0.5 });
  k.black = new THREE.MeshStandardMaterial({ color: 0x15171c, metalness: 0.5, roughness: 0.35 });
  k.silver = new THREE.MeshStandardMaterial({ color: 0xe8edf2, metalness: 0.55, roughness: 0.35 });
  k.white = new THREE.MeshStandardMaterial({ color: 0xf7f4ec, roughness: 0.7 });
  k.red = new THREE.MeshStandardMaterial({ color: 0xc4161c, roughness: 0.6 });
  k.steel = new THREE.MeshStandardMaterial({ color: 0x3c4249, metalness: 0.7, roughness: 0.45 });
  k.lamp = new THREE.MeshBasicMaterial({ color: 0xfff1c4 });
  k.signal = new THREE.MeshBasicMaterial({ map: signalTex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  k.beam = new THREE.ShaderMaterial({
    uniforms: { uNight: k.uNight, uColor: { value: new THREE.Color(0xffe7a0) } },
    vertexShader: 'varying float vV; void main(){ vV = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform float uNight; uniform vec3 uColor; varying float vV; void main(){ float a = (0.08 + 0.22 * vV) * uNight; gl_FragColor = vec4(uColor * a, 1.0); }',
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  k.cells = new Map();
  return k;
}

// plane geometry showing one atlas cell. kind: 'p' (poster) | 'b' (banner) | 'f' (founder portrait, 3 cells)
export function cellPlane(kind, i, w, h) {
  const kk = kit(); const key = `${kind}|${i}|${w}|${h}`;
  let g = kk.cells.get(key); if (g) return g;
  g = new THREE.PlaneGeometry(w, h);
  const c = kind === 'p' ? posterCellUV(i) : kind === 'f' ? { u: i / 3, v: 0, su: 1 / 3, sv: 1 } : bannerCellUV(i);
  const uv = g.attributes.uv;
  for (let j = 0; j < uv.count; j++) uv.setXY(j, c.u + uv.getX(j) * c.su, c.v + uv.getY(j) * c.sv);
  kk.cells.set(key, g);
  return g;
}
export const POSTER_ASPECT = PW / PH, BANNER_ASPECT = BW / BH;

// rotation-aware wrapper for EXTRAS (author in footprint-local coords, follows b.rot like buildingGeo)
export function mount(b, build) {
  const root = new THREE.Group();
  const inner = new THREE.Group();
  root.position.set(b.w / 2, 0, b.h / 2);
  inner.position.set(-b.w / 2, 0, -b.h / 2);
  root.add(inner);
  const upd = build(inner, b);
  let rot = -1, vis = true, first = true;
  root.userData.update = (dt, t, bb) => {
    bb = bb || b;
    if (first) { first = false; root.traverse(o => { if (o.userData.noShadow || (o.material && o.material.blending === THREE.AdditiveBlending)) { o.castShadow = false; o.receiveShadow = false; } }); }
    const r0 = bb.rot || 0; const r = bb.w === bb.h ? r0 : (r0 & 2);
    if (r !== rot) { rot = r; root.rotation.y = -r * Math.PI / 2; }
    const v = !bb.destroyed;
    if (v !== vis) { vis = v; root.visible = v; }
    if (vis && upd) upd(dt, t, bb);
  };
  return root;
}

export function mesh(geo, mat, x = 0, y = 0, z = 0, ry = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; return m; }

// ---------------------------------------------------------------- flickering candle / lamp glow points
const GLOW_VS = `
attribute float aPhase; attribute float aSize;
uniform float uTime; uniform float uNight;
varying float vA;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float f = 0.72 + 0.28 * sin(uTime * (7.0 + aPhase * 5.0) + aPhase * 30.0) * sin(uTime * 3.1 + aPhase * 11.0);
  vA = f * (0.35 + 0.65 * uNight);
  gl_PointSize = clamp(aSize * 520.0 / max(0.1, -mv.z), 1.0, 64.0);
  gl_Position = projectionMatrix * mv;
}`;
const GLOW_FS = `
uniform vec3 uColor; varying float vA;
void main(){
  vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0; if (r > 1.0) discard;
  float c = pow(1.0 - r, 2.4); gl_FragColor = vec4((uColor * c + vec3(1.0) * smoothstep(0.35, 0.0, r) * 0.7) * vA, 1.0);
}`;
let glowMat = null;
export function glowPoints(pts, size = 0.12, color = 0xffc35a) {
  const kk = kit();
  if (!glowMat) glowMat = new THREE.ShaderMaterial({ uniforms: { uTime: kk.uTime, uNight: kk.uNight, uColor: { value: new THREE.Color(color) } }, vertexShader: GLOW_VS, fragmentShader: GLOW_FS, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(pts.length * 3), ph = new Float32Array(pts.length), sz = new Float32Array(pts.length);
  pts.forEach((p, i) => { pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2]; ph[i] = (i * 0.618) % 1; sz[i] = size * (0.8 + ((i * 0.37) % 1) * 0.5); });
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1)); g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
  const p = new THREE.Points(g, glowMat); p.frustumCulled = false; p.userData.noShadow = true;
  return p;
}
export function setKitTime(t) { if (K) K.uTime.value = t; }
