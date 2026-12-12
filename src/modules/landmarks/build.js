// Landmarks module — small geometry helpers for extras: per-material merging, capsules between points,
// lathe profiles, and the rotation-aware "mount" wrapper every landmark extra goes through.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3();

// Collects geometries per material and merges them into one mesh per material (few draw calls per landmark).
export class MB {
  constructor() { this.lists = new Map(); }
  _push(mat, g) {
    let ng = g.index ? g.toNonIndexed() : g;
    if (ng !== g) g.dispose();
    for (const k of Object.keys(ng.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') ng.deleteAttribute(k);
    if (!ng.attributes.uv) ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ng.attributes.position.count * 2), 2));
    if (!ng.attributes.normal) ng.computeVertexNormals();
    ng.clearGroups();
    let l = this.lists.get(mat); if (!l) this.lists.set(mat, l = []);
    l.push(ng);
    return ng;
  }
  // add geometry with transform (position, euler rotation, scale)
  add(mat, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    _e.set(rx, ry, rz); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s); g.applyMatrix4(_m);
    return this._push(mat, g);
  }
  // add with an explicit quaternion
  addQ(mat, g, pos, quat, sx = 1, sy = 1, sz = 1) {
    _s.set(sx, sy, sz); _m.compose(pos, quat, _s); g.applyMatrix4(_m); return this._push(mat, g);
  }
  box(mat, cx, y, cz, sx, sy, sz, ry = 0) { return this.add(mat, new THREE.BoxGeometry(sx, sy, sz), cx, y + sy / 2, cz, 0, ry, 0); }
  cyl(mat, cx, y, cz, rt, rb, h, seg = 12) { return this.add(mat, new THREE.CylinderGeometry(rt, rb, h, seg), cx, y + h / 2, cz); }
  sphere(mat, cx, cy, cz, r, sx = 1, sy = 1, sz = 1, ws = 14, hs = 10) { return this.add(mat, new THREE.SphereGeometry(r, ws, hs), cx, cy, cz, 0, 0, 0, sx, sy, sz); }
  // capsule / rod from point a to point b
  rod(mat, a, b, r, seg = 10, capsule = true) {
    _a.fromArray(a); _b.fromArray(b); _d.subVectors(_b, _a); const len = _d.length(); _d.normalize();
    const g = capsule ? new THREE.CapsuleGeometry(r, Math.max(0.001, len), 4, seg) : new THREE.CylinderGeometry(r, r, len, seg, 1);
    _q.setFromUnitVectors(_up, _d); _p.addVectors(_a, _b).multiplyScalar(0.5);
    return this.addQ(mat, g, _p, _q);
  }
  lathe(mat, profile, cx, y, cz, seg = 16, sx = 1, sy = 1, sz = 1) {
    const pts = profile.map(([r, h]) => new THREE.Vector2(Math.max(0.0001, r), h));
    return this.add(mat, new THREE.LatheGeometry(pts, seg), cx, y, cz, 0, 0, 0, sx, sy, sz);
  }
  build(parent, { shadow = true } = {}) {
    for (const [mat, list] of this.lists) {
      const g = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (list.length > 1) for (const p of list) p.dispose();
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat);
      if (!shadow) m.userData.noShadow = true;
      parent.add(m);
    }
    this.lists.clear();
    return parent;
  }
}

// onion dome profile (radius, height) — base radius r, total height h
export function onionProfile(r, h, tip = 0.18) {
  const P = [];
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    // bulb: swell out then pinch into a long tip
    const bulge = Math.sin(Math.min(1, t * 1.55) * Math.PI) * 0.42;
    let rr = r * (0.82 + bulge) * (1 - Math.pow(t, 2.2) * 0.98);
    if (t > 0.72) rr *= 1 - (t - 0.72) / 0.28 * 0.85;
    P.push([rr, t * h * (1 - tip)]);
  }
  P.push([r * 0.035, h * (1 - tip * 0.4)]);
  P.push([0.0001, h]);
  return P;
}

// Wraps a landmark extra so that its children can be authored in footprint-local coords (x∈[0,w], z∈[0,h])
// and follow the building's rotation exactly like the merged chunk geometry does.
// build(inner, b) -> optional update(dt, t, b)
export function mount(b, build) {
  const root = new THREE.Group();
  const inner = new THREE.Group();
  root.position.set(b.w / 2, 0, b.h / 2);
  inner.position.set(-b.w / 2, 0, -b.h / 2);
  root.add(inner);
  const upd = build(inner, b);
  let rot = -1, first = true, vis = true;
  root.userData.update = (dt, t, bb) => {
    bb = bb || b;
    const r0 = bb.rot || 0;
    const r = bb.w === bb.h ? r0 : (r0 & 2);
    if (r !== rot) { rot = r; root.rotation.y = -r * Math.PI / 2; }
    if (first) {
      first = false;
      root.traverse(o => { if (o.userData.noShadow) { o.castShadow = false; o.receiveShadow = false; } });
    }
    const v = !bb.destroyed;
    if (v !== vis) { vis = v; root.visible = v; }
    if (vis && upd) upd(dt, t, bb);
  };
  return root;
}

export const rnd = (seed) => { let s = (seed * 9301 + 49297) % 233280 || 1; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; };
