// Landmarks module — shared rendering kit: materials, procedural textures, glow points, light beams, flags.
// Everything here is created ONCE (lazily, on first use) and shared by all landmark extras.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import faceUrl from '../../assets/august_face.jpg';
import signUrl from '../../assets/august_sign.jpg';

let K = null;
export const kit = (game) => K || (K = makeKit(game));
export const getKit = () => K;

const SERIF = '"Playfair Display", Georgia, "Times New Roman", serif';
const SANS = 'Inter, "Helvetica Neue", Arial, sans-serif';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function canvasTex(c, { repeat = false, srgb = true, aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = aniso;
  return t;
}
// redraw a canvas texture once web fonts are available (Playfair / Inter come from Google Fonts)
function whenFonts(fn) {
  try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { try { fn(); } catch (e) { console.error(e); } }); } catch { /* ignore */ }
}
function loadImage(url, cb) { const im = new Image(); im.onload = () => cb(im); im.src = url; return im; }

// ---------------------------------------------------------------- shaders
const GLOW_VS = `
attribute vec3 aColor; attribute float aSize; attribute float aPhase; attribute float aSpeed; attribute float aDuty; attribute float aDay;
uniform float uTime; uniform float uNight; uniform float uScale;
varying vec3 vColor; varying float vA;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float f = fract(uTime * aSpeed + aPhase);
  float on = aDuty >= 1.0 ? 1.0 : (aDuty < 0.0 ? 0.55 + 0.45 * sin(6.2831 * f) : step(f, aDuty));
  vA = on * mix(aDay, 1.0, uNight);
  vColor = aColor;
  gl_PointSize = clamp(aSize * uScale / max(0.1, -mv.z), 1.0, 256.0) * (0.6 + 0.4 * vA);
  gl_Position = projectionMatrix * mv;
}`;
const GLOW_FS = `
varying vec3 vColor; varying float vA;
void main(){
  vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0;
  if (r > 1.0 || vA < 0.01) discard;
  float core = smoothstep(0.35, 0.0, r); float halo = pow(1.0 - r, 2.2);
  vec3 c = vColor * halo * 1.1 + vec3(1.0) * core * 0.85;
  gl_FragColor = vec4(c * vA, 1.0);
}`;
const BEAM_VS = `
varying float vV; varying vec3 vN; varying vec3 vP;
void main(){ vV = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vP = mv.xyz; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }`;
const BEAM_FS = `
uniform vec3 uColor; uniform float uOpacity;
varying float vV; varying vec3 vN; varying vec3 vP;
void main(){
  float edge = abs(dot(normalize(vN), normalize(-vP)));
  edge = pow(edge, 2.0);
  float along = pow(clamp(1.0 - vV, 0.0, 1.0), 1.6);
  float a = edge * along * uOpacity;
  gl_FragColor = vec4(uColor * a, 1.0);
}`;

function makeKit(game) {
  const gfx = game.gfx;
  const U = gfx.uniforms; // { uTime, uNight }
  const k = { game, U };
  k.uScale = { value: 600 };

  // ---------------------------------------------------------- environment map for metals
  try {
    const pm = new THREE.PMREMGenerator(gfx.renderer);
    const room = new RoomEnvironment();
    k.env = pm.fromScene(room, 0.035).texture;
    room.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    pm.dispose();
  } catch (e) { console.warn('landmarks: env map failed', e); k.env = null; }

  // ---------------------------------------------------------- cached plain materials
  const mats = new Map();
  k.mat = (color, o = {}) => {
    const key = color + '|' + JSON.stringify(o);
    let m = mats.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.0, ...o });
      if (o.metalness > 0.3 && k.env) m.envMap = k.env;
      mats.set(key, m);
    }
    return m;
  };

  // ---------------------------------------------------------- gold (metal + env + slow gleam + night floodlight)
  k.goldMats = [];
  k.makeGold = ({ color = 0xf3c35b, roughness = 0.25, map = null, gleam = 0.55, nightGlow = 0.06 } = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, metalness: 1, roughness, map, envMap: k.env, envMapIntensity: 1.25 });
    const uG = { value: gleam }, uNG = { value: nightGlow };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = U.uTime; sh.uniforms.uNight = U.uNight; sh.uniforms.uGleam = uG; sh.uniforms.uNGlow = uNG;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLmW;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvLmW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vLmW;\nuniform float uTime; uniform float uNight; uniform float uGleam; uniform float uNGlow;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float lmS = sin(vLmW.y * 0.85 + (vLmW.x + vLmW.z) * 0.3 - uTime * 0.7);
          float lmG = pow(max(0.0, lmS), 70.0) * (0.6 + 0.4 * sin(uTime * 0.37));
          totalEmissiveRadiance += vec3(1.0, 0.84, 0.5) * lmG * uGleam * (1.0 + uNight * 0.3);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.8, 0.5) * uNight * uNGlow;`);
    };
    m.customProgramCacheKey = () => 'lm-gold';
    m.userData.baseEnv = 1.25;
    k.goldMats.push(m);
    return m;
  };
  k.gold = k.makeGold();
  k.goldSoft = k.makeGold({ color: 0xe0ad45, roughness: 0.4, gleam: 0.35, nightGlow: 0.05 });

  // ---------------------------------------------------------- glow points (lamps, LEDs, aircraft lights, bulbs)
  k.glowMat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uNight: U.uNight, uScale: k.uScale },
    vertexShader: GLOW_VS, fragmentShader: GLOW_FS,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  // pts: [{p:[x,y,z], c:hex, s:worldSize, ph:phase0..1, sp:cycles/sec, duty: 1 steady | 0..1 blink | -1 pulse, day: 0..1 daytime visibility}]
  const _c = new THREE.Color();
  k.glow = (pts) => {
    const n = pts.length;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), ph = new Float32Array(n), sp = new Float32Array(n), duty = new Float32Array(n), day = new Float32Array(n);
    pts.forEach((q, i) => {
      pos.set(q.p, i * 3); _c.set(q.c ?? 0xffd890); col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
      size[i] = q.s ?? 0.3; ph[i] = q.ph ?? 0; sp[i] = q.sp ?? 0; duty[i] = q.duty ?? 1; day[i] = q.day ?? 0.1;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    g.setAttribute('aSpeed', new THREE.BufferAttribute(sp, 1));
    g.setAttribute('aDuty', new THREE.BufferAttribute(duty, 1));
    g.setAttribute('aDay', new THREE.BufferAttribute(day, 1));
    const p = new THREE.Points(g, k.glowMat);
    p.frustumCulled = false; p.renderOrder = 5;
    p.userData.noShadow = true;
    return p;
  };

  // ---------------------------------------------------------- volumetric-ish light beams (night only)
  const beamMats = new Map();
  k.beamMats = [];
  k.beamMat = (color, strength = 0.45) => {
    const key = color + '|' + strength;
    let m = beamMats.get(key);
    if (!m) {
      m = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: 0 } },
        vertexShader: BEAM_VS, fragmentShader: BEAM_FS,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      });
      m.userData.strength = strength;
      beamMats.set(key, m); k.beamMats.push(m);
    }
    return m;
  };
  // beam from `from` toward `to` (local coords), cone radius r0 at source, r1 at the far end
  const _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
  k.beam = (from, to, r0, r1, color = 0xfff1c8, strength = 0.45, lenMul = 1) => {
    _d.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const len = _d.length() * lenMul; _d.normalize();
    const geo = new THREE.CylinderGeometry(r1, r0, len, 18, 1, true);
    geo.translate(0, len / 2, 0);
    const m = new THREE.Mesh(geo, k.beamMat(color, strength));
    m.position.set(from[0], from[1], from[2]);
    m.quaternion.setFromUnitVectors(_up, _d);
    m.renderOrder = 4; m.userData.noShadow = true;
    return m;
  };
  // beam pointing along +y from the origin (for rotating searchlights; orient the parent)
  k.beamY = (len, r0, r1, color, strength) => {
    const geo = new THREE.CylinderGeometry(r1, r0, len, 16, 1, true); geo.translate(0, len / 2, 0);
    const m = new THREE.Mesh(geo, k.beamMat(color, strength)); m.renderOrder = 4; m.userData.noShadow = true; return m;
  };

  // ---------------------------------------------------------- waving flags (vertex shader cloth)
  k.flagTex = canvasTex(canvas(256, 170));
  k.flagColors = '';
  k.drawFlag = () => {
    const cols = (game.state && game.state.nation && game.state.nation.colors) || ['#e8b931', '#0e3b2e', '#ffffff'];
    const key = cols.join(',');
    if (key === k.flagColors) return;
    k.flagColors = key;
    const c = k.flagTex.image, x = c.getContext('2d');
    const [c1, c2, c3] = cols; const W = c.width, H = c.height;
    x.fillStyle = c1; x.fillRect(0, 0, W, H / 3 + 1);
    x.fillStyle = c3 || '#ffffff'; x.fillRect(0, H / 3, W, H / 3 + 1);
    x.fillStyle = c2; x.fillRect(0, (2 * H) / 3, W, H / 3 + 1);
    // emblem: gold ring with the 'A'
    x.save(); x.translate(W / 2, H / 2);
    x.beginPath(); x.arc(0, 0, H * 0.27, 0, Math.PI * 2); x.fillStyle = '#e8b931'; x.fill();
    x.lineWidth = 5; x.strokeStyle = 'rgba(80,50,0,0.55)'; x.stroke();
    x.fillStyle = 'rgba(40,25,0,0.85)'; x.font = `900 ${Math.round(H * 0.34)}px ${SERIF}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('A', 0, H * 0.02);
    x.restore();
    // subtle fabric folds
    const gr = x.createLinearGradient(0, 0, W, 0);
    for (let i = 0; i <= 6; i++) gr.addColorStop(i / 6, i % 2 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.06)');
    x.fillStyle = gr; x.fillRect(0, 0, W, H);
    k.flagTex.needsUpdate = true;
  };
  k.drawFlag();
  whenFonts(() => { k.flagColors = ''; k.drawFlag(); });

  // Danish Dannebrog (for Little Copenhagen)
  k.dkTex = (() => {
    const c = canvas(256, 170), x = c.getContext('2d');
    x.fillStyle = '#c8102e'; x.fillRect(0, 0, 256, 170);
    x.fillStyle = '#ffffff'; x.fillRect(74, 0, 26, 170); x.fillRect(0, 72, 256, 26);
    return canvasTex(c);
  })();

  const flagMats = new Map();
  k.flagMat = (tex) => {
    let m = flagMats.get(tex.uuid);
    if (m) return m;
    m = new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.85 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = U.uTime;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float fk = uv.x;
          float fph = modelMatrix[3].x * 1.7 + modelMatrix[3].z * 1.3;
          float fw = sin(uv.x * 7.0 - uTime * 5.5 + fph) * 0.09 + sin(uv.x * 13.0 - uTime * 8.1 + fph + uv.y * 2.5) * 0.03;
          transformed.z += fw * fk;
          transformed.y -= fk * fk * 0.05 + fw * fk * 0.15;`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
          float fd = cos(uv.x * 7.0 - uTime * 5.5 + modelMatrix[3].x * 1.7 + modelMatrix[3].z * 1.3) * 0.63 * uv.x;
          objectNormal = normalize(vec3(-fd, 0.0, 1.0));`);
    };
    m.customProgramCacheKey = () => 'lm-flag';
    flagMats.set(tex.uuid, m);
    return m;
  };
  // a flag hanging from (x,y,z) (top of the hoist), extending +x (local); size = width in world units
  k.flag = (size = 0.4, tex = k.flagTex) => {
    const geo = new THREE.PlaneGeometry(1, 0.66, 14, 6);
    geo.translate(0.5, -0.33, 0);
    const m = new THREE.Mesh(geo, k.flagMat(tex));
    m.scale.setScalar(size);
    return m;
  };

  // ---------------------------------------------------------- August's face (gilded) for the statue
  k.faceTex = canvasTex(canvas(256, 288));
  loadImage(faceUrl, (im) => {
    const c = k.faceTex.image, x = c.getContext('2d'); const W = c.width, H = c.height;
    x.clearRect(0, 0, W, H);
    x.drawImage(im, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H), p = d.data;
    // gilded duotone: luminance -> bronze..gold..highlight, keep a hint of the real warmth
    const cx = W * 0.5, cy = H * 0.5, rx = W * 0.43, ry = H * 0.5;
    for (let i = 0; i < p.length; i += 4) {
      const r = p[i], gg = p[i + 1], b = p[i + 2];
      let l = (0.3 * r + 0.59 * gg + 0.11 * b) / 255;
      l = Math.min(1, Math.max(0, (l - 0.12) * 1.35));
      // gold ramp
      const gr = l < 0.5 ? 90 + l * 2 * (230 - 90) : 230 + (l - 0.5) * 2 * 25;
      const gG = l < 0.5 ? 55 + l * 2 * (170 - 55) : 170 + (l - 0.5) * 2 * 70;
      const gB = l < 0.5 ? 15 + l * 2 * (60 - 15) : 60 + (l - 0.5) * 2 * 120;
      const keep = 0.16;
      p[i] = gr * (1 - keep) + r * keep; p[i + 1] = gG * (1 - keep) + gg * keep; p[i + 2] = gB * (1 - keep) + b * keep;
      const px = (i / 4) % W, py = Math.floor(i / 4 / W);
      const e = Math.hypot((px - cx) / rx, (py - cy) / ry);
      p[i + 3] = 255 * Math.min(1, Math.max(0, (1 - e) / 0.12));
    }
    x.putImageData(d, 0, 0);
    k.faceTex.needsUpdate = true;
  });
  k.faceMat = new THREE.MeshStandardMaterial({ map: k.faceTex, transparent: true, metalness: 0.55, roughness: 0.38, envMap: k.env, envMapIntensity: 0.8, depthWrite: true, alphaTest: 0.05 });
  k.faceMat.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = U.uNight;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (0.18 + uNight * 0.45);');
  };
  k.faceMat.customProgramCacheKey = () => 'lm-face';

  // ---------------------------------------------------------- the real "august residence" sign photo
  k.signTex = new THREE.TextureLoader().load(signUrl);
  k.signTex.colorSpace = THREE.SRGBColorSpace; k.signTex.anisotropy = 8;
  k.signMat = new THREE.MeshStandardMaterial({ map: k.signTex, roughness: 0.55, metalness: 0.0 });
  k.signMat.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = U.uNight;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uNight;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1.0,0.85,0.6) * uNight * 0.55;');
  };
  k.signMat.customProgramCacheKey = () => 'lm-sign';

  // ---------------------------------------------------------- engraved plaques
  k.plaque = (title, lines, { w = 512, h = 256, bg = '#3b2a17', fg = '#f1cf73', border = '#c9a24a' } = {}) => {
    const c = canvas(w, h); const t = canvasTex(c);
    const draw = () => {
      const x = c.getContext('2d');
      const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, bg); gr.addColorStop(1, '#22170b');
      x.fillStyle = gr; x.fillRect(0, 0, w, h);
      x.strokeStyle = border; x.lineWidth = 10; x.strokeRect(12, 12, w - 24, h - 24);
      x.lineWidth = 2; x.strokeRect(26, 26, w - 52, h - 52);
      x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.shadowColor = 'rgba(0,0,0,0.6)'; x.shadowOffsetY = 2; x.shadowBlur = 2;
      x.font = `900 ${Math.round(h * 0.2)}px ${SERIF}`; x.fillText(title, w / 2, h * 0.3);
      x.font = `italic 600 ${Math.round(h * 0.085)}px ${SERIF}`;
      lines.forEach((ln, i) => x.fillText(ln, w / 2, h * (0.55 + i * 0.13)));
      t.needsUpdate = true;
    };
    draw(); whenFonts(draw);
    return new THREE.MeshStandardMaterial({ map: t, metalness: 0.6, roughness: 0.45, envMap: k.env });
  };

  // ---------------------------------------------------------- striped shirt (gold relief of his striped shirt)
  k.shirtTex = (() => {
    const c = canvas(128, 32), x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, 128, 32);
    for (let i = 0; i < 16; i++) { x.fillStyle = '#c99a62'; x.fillRect(i * 8 + 1, 0, 4, 32); }
    const t = canvasTex(c, { repeat: true }); t.repeat.set(3, 1); return t;
  })();
  k.goldShirt = k.makeGold({ color: 0xffd27a, roughness: 0.3, map: k.shirtTex, gleam: 0.5 });
  k.goldPants = k.makeGold({ color: 0xdcb76e, roughness: 0.38, gleam: 0.4 });

  // ---------------------------------------------------------- ₿ coin face
  k.coinTex = (() => {
    const S = 256, c = canvas(S, S), x = c.getContext('2d');
    const draw = () => {
      const gr = x.createRadialGradient(S * 0.4, S * 0.35, 10, S / 2, S / 2, S / 2);
      gr.addColorStop(0, '#fff2b8'); gr.addColorStop(0.55, '#f7b733'); gr.addColorStop(1, '#a8650c');
      x.fillStyle = gr; x.fillRect(0, 0, S, S);
      x.strokeStyle = '#8a4f06'; x.lineWidth = 10; x.beginPath(); x.arc(S / 2, S / 2, S * 0.44, 0, Math.PI * 2); x.stroke();
      for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; x.fillStyle = '#ffe9a0'; x.beginPath(); x.arc(S / 2 + Math.cos(a) * S * 0.4, S / 2 + Math.sin(a) * S * 0.4, 3, 0, Math.PI * 2); x.fill(); }
      x.font = `900 ${S * 0.56}px ${SANS}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = '#7a4405'; x.fillText('₿', S / 2 + 4, S / 2 + 8);
      x.fillStyle = '#fff4cf'; x.fillText('₿', S / 2, S / 2 + 4);
      t.needsUpdate = true;
    };
    const t = canvasTex(c); draw(); whenFonts(draw); return t;
  })();
  k.coinFaceMat = new THREE.MeshStandardMaterial({ map: k.coinTex, metalness: 0.85, roughness: 0.3, envMap: k.env, emissive: 0x6b3d00, emissiveIntensity: 0.25 });

  // ---------------------------------------------------------- stock ticker LED strip
  k.tickerTex = (() => {
    const W = 2048, H = 64, c = canvas(W, H), x = c.getContext('2d');
    const items = [['AUG', '+420%', 1], ['TAX', '-99%', 0], ['FREEDOM', '+1776%', 1], ['RED TAPE', '-87%', 0], ['₳ COIN', '+69%', 1], ['BUREAUCRACY', '-100%', 0],
      ['HYGGE', '+33%', 1], ['SAMBA', '+58%', 1], ['VAT', '-25%', 0], ['MUAY THAI', '+12%', 1], ['PAPERWORK', '-404%', 0], ['BTC', '+210%', 1], ['SMØRREBRØD', '+7%', 1]];
    const draw = () => {
      x.fillStyle = '#050805'; x.fillRect(0, 0, W, H);
      x.font = `800 40px ${SANS}`; x.textBaseline = 'middle';
      let px = 10;
      for (const [n, v, up] of items) {
        x.fillStyle = '#e6f0e6'; x.fillText(n, px, H / 2); px += x.measureText(n).width + 14;
        x.fillStyle = up ? '#2bff7a' : '#ff3d3d'; const s = (up ? '▲ ' : '▼ ') + v; x.fillText(s, px, H / 2); px += x.measureText(s).width + 40;
        if (px > W - 50) break;
      }
      // LED dot matrix mask
      x.fillStyle = 'rgba(0,0,0,0.55)';
      for (let yy = 0; yy < H; yy += 4) x.fillRect(0, yy, W, 1);
      for (let xx = 0; xx < W; xx += 4) x.fillRect(xx, 0, 1, H);
      t.needsUpdate = true;
    };
    const t = canvasTex(c, { repeat: true }); t.repeat.set(0.3, 1); draw(); whenFonts(draw); return t;
  })();
  k.tickerMat = new THREE.MeshBasicMaterial({ map: k.tickerTex, toneMapped: false, color: 0xffffff });

  // ---------------------------------------------------------- casino neon sign
  k.neonTex = (() => {
    const W = 512, H = 160, c = canvas(W, H), x = c.getContext('2d');
    const draw = () => {
      x.clearRect(0, 0, W, H); x.fillStyle = 'rgba(10,4,20,0.92)'; x.fillRect(0, 0, W, H);
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = `900 italic 86px ${SERIF}`;
      x.shadowColor = '#ff2d95'; x.shadowBlur = 24; x.lineWidth = 6; x.strokeStyle = '#ff6ec4'; x.strokeText('CASINO', W / 2, H * 0.46);
      x.shadowBlur = 8; x.fillStyle = '#ffe1f4'; x.fillText('CASINO', W / 2, H * 0.46);
      x.font = `800 26px ${SANS}`; x.shadowColor = '#ffd23f'; x.shadowBlur = 14; x.fillStyle = '#fff3b0';
      x.fillText('★ THE HOUSE IS YOU ★', W / 2, H * 0.86);
      x.shadowBlur = 0; x.strokeStyle = '#38e8ff'; x.lineWidth = 4; x.strokeRect(8, 8, W - 16, H - 16);
      t.needsUpdate = true;
    };
    const t = canvasTex(c); draw(); whenFonts(draw); return t;
  })();
  k.neonMat = new THREE.MeshBasicMaterial({ map: k.neonTex, toneMapped: false, color: 0xffffff });

  // ---------------------------------------------------------- onion dome patterns (lathe UVs -> stripes become spirals)
  const domeTex = (kind, a, b, c3) => {
    const S = 256, c = canvas(S, S), x = c.getContext('2d');
    x.fillStyle = a; x.fillRect(0, 0, S, S);
    if (kind === 'spiral') {
      x.fillStyle = b;
      for (let i = -8; i < 16; i++) { x.beginPath(); x.moveTo(i * 32, S); x.lineTo(i * 32 + 16, S); x.lineTo(i * 32 + 16 + S * 0.6, 0); x.lineTo(i * 32 + S * 0.6, 0); x.fill(); }
      if (c3) { x.fillStyle = c3; for (let i = -8; i < 16; i++) { x.beginPath(); x.moveTo(i * 32 + 16, S); x.lineTo(i * 32 + 20, S); x.lineTo(i * 32 + 20 + S * 0.6, 0); x.lineTo(i * 32 + 16 + S * 0.6, 0); x.fill(); } }
    } else if (kind === 'chevron') {
      x.strokeStyle = b; x.lineWidth = 12;
      for (let yy = -32; yy < S + 32; yy += 36) { x.beginPath(); for (let xx = 0; xx <= S; xx += 32) x.lineTo(xx, yy + ((xx / 32) % 2 ? 16 : 0)); x.stroke(); }
      if (c3) { x.strokeStyle = c3; x.lineWidth = 4; for (let yy = -14; yy < S + 32; yy += 36) { x.beginPath(); for (let xx = 0; xx <= S; xx += 32) x.lineTo(xx, yy + ((xx / 32) % 2 ? 16 : 0)); x.stroke(); } }
    } else if (kind === 'diamond') {
      x.fillStyle = b;
      for (let yy = 0; yy < S; yy += 32) for (let xx = 0; xx < S; xx += 32) { x.beginPath(); x.moveTo(xx + 16, yy + 2); x.lineTo(xx + 30, yy + 16); x.lineTo(xx + 16, yy + 30); x.lineTo(xx + 2, yy + 16); x.fill(); }
      if (c3) { x.fillStyle = c3; for (let yy = 0; yy < S; yy += 32) for (let xx = 0; xx < S; xx += 32) { x.beginPath(); x.arc(xx + 16, yy + 16, 4, 0, Math.PI * 2); x.fill(); } }
    } else if (kind === 'scales') {
      x.fillStyle = b;
      for (let yy = 0; yy < S + 16; yy += 20) for (let xx = (yy / 20) % 2 ? 0 : 16; xx < S + 32; xx += 32) { x.beginPath(); x.arc(xx, yy, 14, 0, Math.PI); x.fill(); }
      if (c3) { x.strokeStyle = c3; x.lineWidth = 2; for (let yy = 0; yy < S + 16; yy += 20) for (let xx = (yy / 20) % 2 ? 0 : 16; xx < S + 32; xx += 32) { x.beginPath(); x.arc(xx, yy, 14, 0, Math.PI); x.stroke(); } }
    }
    const t = canvasTex(c, { repeat: true });
    return t;
  };
  k.domeMats = [
    ['spiral', '#1f8a4c', '#f4f1e6', '#d4a017', 2],
    ['spiral', '#c62a2a', '#f6e7b0', null, 2],
    ['chevron', '#1f4fa8', '#f4f1e6', '#e8b931', 1],
    ['diamond', '#e8a51b', '#1b7a43', '#c62a2a', 1],
    ['scales', '#2a9d8f', '#f2d16b', '#145a52', 1],
    ['spiral', '#7b2d8b', '#f6d24a', null, 2],
  ].map(([kind, a, b, c3, rep]) => {
    const t = domeTex(kind, a, b, c3); t.repeat.set(rep, 1);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.35, metalness: 0.15, envMap: k.env, envMapIntensity: 0.6 });
  });

  // ---------------------------------------------------------- pool water (animated caustics)
  k.poolTex = (() => {
    const S = 128, c = canvas(S, S), x = c.getContext('2d');
    x.fillStyle = '#3fd0e6'; x.fillRect(0, 0, S, S);
    x.strokeStyle = 'rgba(255,255,255,0.55)'; x.lineWidth = 2;
    let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 26; i++) {
      x.beginPath(); let px = rnd() * S, py = rnd() * S; x.moveTo(px, py);
      for (let j = 0; j < 4; j++) { px += (rnd() - 0.5) * 40; py += (rnd() - 0.5) * 40; x.quadraticCurveTo(px + (rnd() - 0.5) * 20, py + (rnd() - 0.5) * 20, px, py); }
      x.stroke();
    }
    const t = canvasTex(c, { repeat: true }); t.repeat.set(2, 1); return t;
  })();
  k.poolMat = new THREE.MeshStandardMaterial({ map: k.poolTex, roughness: 0.08, metalness: 0.1, envMap: k.env, envMapIntensity: 0.9, emissive: 0x0c6f86, emissiveIntensity: 0.25 });

  // ---------------------------------------------------------- soft puff sprite (rocket steam)
  k.puffTex = (() => {
    const S = 64, c = canvas(S, S), x = c.getContext('2d');
    const gr = x.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.5, 'rgba(240,244,250,0.5)'); gr.addColorStop(1, 'rgba(230,236,245,0)');
    x.fillStyle = gr; x.fillRect(0, 0, S, S);
    return canvasTex(c);
  })();

  // ---------------------------------------------------------- global per-frame update (cheap, no allocations)
  let flagCheck = 0;
  k.update = (dt) => {
    const night = gfx.night || 0;
    const cam = gfx.camera; const h = gfx.renderer.domElement.height || 900;
    k.uScale.value = h / (2 * Math.tan((cam.fov * Math.PI) / 360));
    for (const m of k.goldMats) m.envMapIntensity = m.userData.baseEnv * (1 - 0.86 * night);
    for (const m of k.beamMats) { m.uniforms.uOpacity.value = night * m.userData.strength; m.visible = night > 0.04; }
    k.tickerTex.offset.x = (k.tickerTex.offset.x + dt * 0.045) % 1;
    k.poolTex.offset.x = (k.poolTex.offset.x + dt * 0.02) % 1; k.poolTex.offset.y = (k.poolTex.offset.y + dt * 0.013) % 1;
    k.poolMat.emissiveIntensity = 0.2 + night * 0.55;
    // casino neon: slow hue drift + occasional flicker
    const t = U.uTime.value;
    const fl = (Math.sin(t * 23.0) > 0.97 && Math.sin(t * 0.7) > 0.6) ? 0.35 : 1;
    k.neonMat.color.setHSL((0.92 + 0.08 * Math.sin(t * 0.35)) % 1, 0.25, 0.5 + 0.5 * fl * (0.6 + 0.4 * night));
    if ((flagCheck += dt) > 1.5) { flagCheck = 0; k.drawFlag(); }
  };
  gfx.updaters.add(k.update);
  return k;
}
