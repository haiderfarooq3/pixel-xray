// pixel-xray sets: a small dark-navy room for the gadget to sit in (tiled back wall, a curtain, a counter),
// plus a plain pedestal. Pixel textures are drawn at low resolution and filtered nearest, so they stay chunky.
import * as THREE from 'three';
import { toon } from './toon.js';
import { canvasTex, RNG } from './core.js';

// room({ wall, grout, tile: [w, h] in units, floor, curtain, z (wall depth), y (counter top), w, h })
export function room(o = {}) {
  const g = new THREE.Group();
  const W = o.w ?? 16, H = o.h ?? 14, z = o.z ?? -2.5, y = o.y ?? -1.2, tw = o.tile?.[0] ?? 1.1, th = o.tile?.[1] ?? 0.55;
  const wallCol = o.wall || '#2d3566', grout = o.grout || '#1c2147';
  const tex = canvasTex(`tiles|${wallCol}|${grout}`, 32, 32, (x, w, h) => {
    x.fillStyle = wallCol; x.fillRect(0, 0, w, h);
    const R = RNG('tiles');
    for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) { const ox = (r % 2) * 8; x.fillStyle = R.f() < 0.5 ? '#323b70' : wallCol; x.fillRect((c * 16 + ox + 1) % 32, r * 16 + 1, 14, 14); }
    x.fillStyle = grout; for (let r = 0; r < 2; r++) { x.fillRect(0, r * 16, w, 1); for (let c = 0; c < 2; c++) x.fillRect((c * 16 + (r % 2) * 8) % 32, r * 16, 1, 16); }
    x.fillStyle = 'rgba(255,255,255,0.06)'; for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) x.fillRect((c * 16 + (r % 2) * 8 + 2) % 32, r * 16 + 2, 10, 1);
  }, { repeat: [W / (tw * 2), H / (th * 2)] });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), toon(wallCol, { map: tex, rim: 0, flat: 0.55 }));
  wall.position.set(0, y + H / 2 - 0.02, z); g.add(wall);
  // counter: a slab with a lighter front lip
  const top = new THREE.Mesh(new THREE.BoxGeometry(W, 0.25, 5), toon(o.floor || '#3a3263', { rim: 0.4, flat: 0.2 }));
  top.position.set(0, y - 0.125, z + 2.5); g.add(top);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(W, 0.06, 0.06), toon('#5a4f8c', { flat: 0.5 })); lip.position.set(0, y + 0.0, z + 5); g.add(lip);
  const front = new THREE.Mesh(new THREE.BoxGeometry(W, 4, 0.2), toon('#221d40', { flat: 0.5 })); front.position.set(0, y - 2.25, z + 4.95); g.add(front);
  if (o.curtain !== false) { // a velvet curtain hanging on the left: folds from a sine-displaced plane
    const cw = o.curtainW ?? 2.6, ch = H, geo = new THREE.PlaneGeometry(cw, ch, 48, 1), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9) * 0.09);
    geo.computeVertexNormals();
    const cur = new THREE.Mesh(geo, toon(o.curtain || '#8a2a3f', { rim: 0.25, side: THREE.DoubleSide }));
    cur.position.set(o.curtainX ?? -W * 0.18, y + ch / 2, z + 0.12); g.add(cur);
  }
  return g;
}
// a round pedestal (dark, lit edge)
export function pedestal({ r = 1.2, h = 0.3, color = '#2b2752' } = {}) {
  const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.04, h, 48), toon(color, { rim: 0.6 })); g.add(m); return g;
}

