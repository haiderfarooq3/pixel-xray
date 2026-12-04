// pixel-xray parts kit: small procedural builders for gadget insides. Every builder returns a THREE.Group of
// toon-shaded meshes. Axis conventions: round parts spin around +Z (they face the camera by default), long
// parts (coils, cans, cells on their side) run along +X. Sizes are in scene units; pick one unit = the gadget's
// main radius and keep the rest in proportion.
import * as THREE from 'three';
import { toon, flat } from './toon.js';
import { canvasTex, DEG } from './core.js';

const mesh = (g, m, at, rot) => { const x = new THREE.Mesh(g, m); if (at) x.position.set(...at); if (rot) x.rotation.set(...rot.map((d) => d * DEG)); return x; };
export const M = { mesh };

// extrude a 2D shape along +Z, centred on z = 0
export function extrude(shape, depth, { bevel = 0, curve = 24 } = {}) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: curve });
  g.translate(0, 0, -depth / 2); g.computeVertexNormals(); return g;
}
// revolve a profile [[r, z], ...] around +Z
export function lathe(profile, seg = 48) {
  const g = new THREE.LatheGeometry(profile.map(([r, z]) => new THREE.Vector2(r, z)), seg);
  g.rotateX(Math.PI / 2); g.computeVertexNormals(); return g;
}

// ---------- gears ----------
export function gearShape({ teeth = 20, r = 1, depth = 0.12, bore = 0.12, holes = 0, holeR = 0.2, holeAt = 0.55 }) {
  const s = new THREE.Shape(), n = teeth, rr = r - depth, step = (Math.PI * 2) / n;
  for (let i = 0; i < n; i++) {
    const a = i * step;
    const pts = [[rr, a], [rr, a + step * 0.12], [r, a + step * 0.3], [r, a + step * 0.58], [rr, a + step * 0.76]];
    pts.forEach(([R, A], j) => { const x = Math.cos(A) * R, y = Math.sin(A) * R; if (i === 0 && j === 0) s.moveTo(x, y); else s.lineTo(x, y); });
  }
  s.closePath();
  if (bore > 0) { const h = new THREE.Path(); h.absarc(0, 0, bore, 0, Math.PI * 2, true); s.holes.push(h); }
  for (let i = 0; i < holes; i++) { const a = (i / holes) * Math.PI * 2 + 0.3, h = new THREE.Path(); h.absarc(Math.cos(a) * r * holeAt, Math.sin(a) * r * holeAt, r * holeR, 0, Math.PI * 2, true); s.holes.push(h); }
  return s;
}
// a gear: wheel + hub (+ optional pinion: a small gear on the same arbor)
export function gear({ teeth = 24, r = 1, h = 0.12, color = '#f4b73a', bore = 0, holes = 0, hub = true, pinion = null, metal = 0.55, arbor = 0 } = {}) {
  const g = new THREE.Group();
  const mat = toon(color, { metal, spec: 0.5, rim: 0.4 });
  g.add(mesh(extrude(gearShape({ teeth, r, depth: Math.min(0.14 * r, (Math.PI * r) / teeth * 0.9), bore, holes, holeR: 0.17, holeAt: 0.56 }), h), mat));
  if (hub) g.add(mesh(new THREE.CylinderGeometry(r * 0.2, r * 0.2, h * 1.8, 20), toon(color, { metal, spec: 0.5 }), [0, 0, 0], [90, 0, 0]));
  if (pinion) { const p = gear({ teeth: pinion.teeth || 8, r: pinion.r || r * 0.3, h: pinion.h || h * 1.4, color: pinion.color || '#c9ced8', hub: false, metal: 0.7 }); p.position.z = pinion.z ?? -h * 1.4; g.add(p); }
  if (arbor) g.add(mesh(new THREE.CylinderGeometry(0.035 * r + 0.01, 0.035 * r + 0.01, arbor, 12), toon('#c9ced8', { metal: 0.7 }), [0, 0, 0], [90, 0, 0]));
  return g;
}

// ---------- round and long parts ----------
export function disc({ r = 1, h = 0.2, color = '#c9ced8', chamfer = 0.15, metal = 0.6, spec = 0.5, seg = 48, map = null } = {}) {
  const c = Math.min(chamfer * h, r * 0.2);
  const prof = [[0, -h / 2], [r - c, -h / 2], [r, -h / 2 + c], [r, h / 2 - c], [r - c, h / 2], [0, h / 2]];
  const g = new THREE.Group(); g.add(mesh(lathe(prof, seg), toon(color, { metal, spec, map })));
  return g;
}
// copper coil wound on a bobbin, along +X: stripes are a pixel texture so the turns read at any size
export function coil({ r = 0.2, len = 1, color = '#e48a4a', flange = 1.35, core = '#9aa3b5', turns = 26 } = {}) {
  const g = new THREE.Group();
  const tex = canvasTex(`coil|${color}|${turns}`, 4, turns * 2, (x, w, h) => { for (let i = 0; i < h; i++) { x.fillStyle = i % 2 ? '#c06a34' : '#ffffff'; x.fillRect(0, i, w, 1); } });
  const body = mesh(new THREE.CylinderGeometry(r, r, len, 28, 1, false), toon(color, { map: tex, spec: 0.3, rim: 0.5 }), [0, 0, 0], [0, 0, 90]);
  g.add(body);
  for (const sx of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(r * flange, r * flange, len * 0.05, 28), toon('#3b3f5c', { rim: 0.3 }), [sx * len * 0.52, 0, 0], [0, 0, 90]));
  g.add(mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.45, len * 1.18, 16), toon(core, { metal: 0.6 }), [0, 0, 0], [0, 0, 90]));
  return g;
}
// a metal can with rounded ends along +X (crystal can, capacitor, etc.)
export function can({ r = 0.1, len = 0.5, color = '#d8dde6', metal = 0.7 } = {}) {
  const prof = []; const n = 6;
  for (let i = 0; i <= n; i++) { const a = (i / n) * (Math.PI / 2); prof.push([Math.sin(a) * r, -len / 2 + r - Math.cos(a) * r]); }
  prof.push([r, len / 2 - r * 0.2]); prof.push([r * 0.8, len / 2]); prof.push([0, len / 2]);
  const geo = new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a, b)), 32); geo.rotateZ(-Math.PI / 2); geo.computeVertexNormals();
  const g = new THREE.Group(); g.add(mesh(geo, toon(color, { metal, spec: 0.6 }))); return g;
}
// box with rounded corners
export function block({ w = 1, h = 0.5, d = 0.2, color = '#3b3f5c', r = 0.03, map = null, metal = 0, spec = 0, rim = 0.35 } = {}) {
  const shape = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r;
  shape.moveTo(-x, -h / 2); shape.lineTo(x, -h / 2); shape.absarc(x, -y, r, -Math.PI / 2, 0); shape.lineTo(w / 2, y); shape.absarc(x, y, r, 0, Math.PI / 2); shape.lineTo(-x, h / 2); shape.absarc(-x, y, r, Math.PI / 2, Math.PI); shape.lineTo(-w / 2, -y); shape.absarc(-x, -y, r, Math.PI, Math.PI * 1.5);
  const geo = extrude(shape, d, { curve: 6 });
  if (map) { const pos = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5); }
  const g = new THREE.Group(); g.add(mesh(geo, toon(color, { map, metal, spec, rim }))); return g;
}
// a two-pole disc magnet (red north half, blue south half) spinning around +Z
export function magnet({ r = 0.2, h = 0.12, n = '#e5484d', s = '#3f7bea' } = {}) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(r, r, h, 28, 1, false, 0, Math.PI), toon(n, { rim: 0.5, spec: 0.3 }), [0, 0, 0], [90, 0, 0]));
  g.add(mesh(new THREE.CylinderGeometry(r, r, h, 28, 1, false, Math.PI, Math.PI), toon(s, { rim: 0.5, spec: 0.3 }), [0, 0, 0], [90, 0, 0]));
  return g;
}
// a flat plate cut from a shape (stators, bridges, brackets)
export function plate(shape, { h = 0.05, color = '#9aa3b5', metal = 0.6, spec = 0.4 } = {}) { const g = new THREE.Group(); g.add(mesh(extrude(shape, h, { curve: 32 }), toon(color, { metal, spec }))); return g; }
// a screw head
export function screw({ r = 0.06, h = 0.04, color = '#b9c0cf' } = {}) {
  const g = new THREE.Group(); g.add(mesh(lathe([[0, -h / 2], [r, -h / 2], [r, h * 0.1], [r * 0.6, h / 2], [0, h / 2]], 16), toon(color, { metal: 0.7, spec: 0.5 })));
  g.add(mesh(new THREE.BoxGeometry(r * 1.4, r * 0.25, h * 0.4), toon('#4a4f68'), [0, 0, h * 0.42])); return g;
}
// a thin wire/trace following points (a tube)
export function wire(points, { r = 0.012, color = '#ffd34d' } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.1);
  const g = new THREE.Group(); g.add(mesh(new THREE.TubeGeometry(curve, Math.max(8, points.length * 8), r, 6, false), toon(color, { rim: 0.2 }))); g.userData.curve = curve; return g;
}
export { toon, flat };

// a flat band swept along points in the YZ plane (straps, ribbon cables): width along X, thickness along the normal
export function band(points, { w = 0.6, h = 0.06, color = '#b0703c', map = null, rim = 0.3 } = {}) {
  const P = points.map((p) => new THREE.Vector3(...p)), n = P.length, pos = [], idx = [], uv = [];
  let along = 0;
  for (let i = 0; i < n; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], T = b.clone().sub(a).normalize(), N = new THREE.Vector3(1, 0, 0).cross(T).normalize();
    if (i) along += P[i].distanceTo(P[i - 1]);
    for (const [sx, sn] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = P[i].clone().add(new THREE.Vector3(sx * w / 2, 0, 0)).addScaledVector(N, sn * h / 2); pos.push(v.x, v.y, v.z); uv.push(sx < 0 ? 0 : 1, along / w); }
  }
  for (let i = 0; i < n - 1; i++) for (let f = 0; f < 4; f++) { const a = i * 4 + f, b = i * 4 + ((f + 1) % 4), c = (i + 1) * 4 + ((f + 1) % 4), d = (i + 1) * 4 + f; idx.push(a, b, c, a, c, d); }
  idx.push(0, 2, 1, 0, 3, 2); const L = (n - 1) * 4; idx.push(L, L + 1, L + 2, L, L + 2, L + 3);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const g = new THREE.Group(); g.add(mesh(geo, toon(color, { map, rim, side: THREE.DoubleSide }))); return g;
}
// a flat shape (hands, levers, springs seen from above) from a list of [x, y] points, extruded along Z
export function flatShape(pts, { h = 0.02, color = '#1d2140', holes = [], rim = 0.3, metal = 0, spec = 0 } = {}) {
  const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath();
  for (const [hx, hy, hr] of holes) { const p = new THREE.Path(); p.absarc(hx, hy, hr, 0, Math.PI * 2, true); s.holes.push(p); }
  const g = new THREE.Group(); g.add(mesh(extrude(s, h, { curve: 16 }), toon(color, { rim, metal, spec }))); return g;
}
