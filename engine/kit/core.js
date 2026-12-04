// pixel-xray core: seeded randomness, easing, cached geometry, canvas textures. Deterministic: no Math.random(), no clocks.
// (Adapted from pixel-spec's core.js, MIT, github.com/haiderfarooq3/pixel-spec.)
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function RNG(...seed) {
  let a = hashStr(seed.join('|')) || 1;
  const f = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { f, r: (lo, hi) => lo + (hi - lo) * f(), i: (lo, hi) => Math.floor(lo + (hi - lo + 1) * f()), pick: (arr) => arr[Math.floor(f() * arr.length)], sign: () => (f() < 0.5 ? -1 : 1) };
}

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
export const EASE = {
  linear: (k) => clamp(k),
  in: (k) => { k = clamp(k); return k * k * k; },
  out: (k) => { k = clamp(k); return 1 - Math.pow(1 - k, 3); },
  inOut: (k) => { k = clamp(k); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; },
  sine: (k) => { k = clamp(k); return 0.5 - 0.5 * Math.cos(Math.PI * k); },
  smooth,
  back: (k) => { k = clamp(k); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); },
  steps: (k, n = 5, e = (x) => x) => e(Math.floor(clamp(k) * n) / n),
};
export const ev = (t, t0, d) => clamp((t - t0) / Math.max(1e-6, d));
export const v3 = (a) => (a instanceof THREE.Vector3 ? a.clone() : new THREE.Vector3(a[0] || 0, a[1] || 0, a[2] || 0));
export const DEG = Math.PI / 180;

// colours are used as plain sRGB numbers (ColorManagement is off in this engine)
export const rgb = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
export function hsl(hex) { const c = new THREE.Color(hex), o = {}; c.getHSL(o); return o; }
export function tone(hex, dl = 0, dh = 0, ds = 0) { // shift lightness / hue / saturation
  const o = hsl(hex); return new THREE.Color().setHSL((o.h + dh + 1) % 1, clamp(o.s + ds), clamp(o.l + dl));
}
export const css = (c) => '#' + new THREE.Color(c).getHexString();

const GEO = new Map();
const g = (key, make) => { if (!GEO.has(key)) GEO.set(key, make()); return GEO.get(key); };
export const geo = {
  sphere: (r = 1, ws = 32, hs = 20) => g(`s${r}|${ws}|${hs}`, () => new THREE.SphereGeometry(r, ws, hs)),
  capsule: (r, len, cs = 8, rs = 20) => g(`c${r}|${len}|${cs}|${rs}`, () => new THREE.CapsuleGeometry(r, len, cs, rs)),
  box: (w, h, d) => g(`b${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d)),
  rbox: (w, h, d, r = 0.03, seg = 3) => g(`rb${w}|${h}|${d}|${r}|${seg}`, () => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01))),
  cyl: (rt, rb, h, rs = 40, open = false, ts = 0, tl = Math.PI * 2) => g(`cy${rt}|${rb}|${h}|${rs}|${open}|${ts}|${tl}`, () => new THREE.CylinderGeometry(rt, rb, h, rs, 1, open, ts, tl)),
  cone: (r, h, rs = 32) => g(`co${r}|${h}|${rs}`, () => new THREE.ConeGeometry(r, h, rs)),
  torus: (r, tube, rs = 12, ts = 48, arc = Math.PI * 2) => g(`to${r}|${tube}|${rs}|${ts}|${arc}`, () => new THREE.TorusGeometry(r, tube, rs, ts, arc)),
  plane: (w, h, sx = 1, sy = 1) => g(`pl${w}|${h}|${sx}|${sy}`, () => new THREE.PlaneGeometry(w, h, sx, sy)),
};
export function group(parent, at, rot) { const gr = new THREE.Group(); if (at) gr.position.set(...at); if (rot) gr.rotation.set(...rot.map((d) => d * DEG)); if (parent) parent.add(gr); return gr; }

// canvas textures, nearest-filtered (pixel art), cached by key
const TEX = new Map();
export function canvasTex(key, w, h, draw, { repeat = [1, 1], smooth: sm = false } = {}) {
  const k = `${key}|${repeat}|${w}x${h}`;
  if (TEX.has(k)) return TEX.get(k);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat);
  if (!sm) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; }
  TEX.set(k, t); return t;
}
export function liveTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const x = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  let last = null;
  const live = { tex, canvas: cv, update(t) { if (t === last) return; last = t; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h); draw(x, w, h, t); tex.needsUpdate = true; } };
  live.update(0);
  return live;
}
export { THREE };
