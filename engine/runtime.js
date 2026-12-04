// pixel-xray runtime: loads a piece (piece.json + piece.js), builds the gadget once, and renders any frame t
// on demand: tweens (x-ray, glow, visibility) + part animation driven by the machine clock, the pixel 3D
// pass, then the 2D layer (labels, arcs, banners, pop words, gauge) and the speed HUD on top.
// Deterministic: a frame depends only on t. Exposes window.TIMELINE, renderFrame, renderAudioWav,
// textBoxes, syncProbe and captionsSrt for tools/render.mjs.
import * as THREE from 'three';
import * as core from './kit/core.js';
import * as parts from './kit/parts.js';
import * as setKit from './kit/set.js';
import { toon, flat, SHARED } from './kit/toon.js';
import { makePixelRenderer } from './kit/pixel3d.js';
import * as hud from './kit/hud.js';
import * as pf from './kit/pixfont.js';
import { makeClock } from './kit/clock.js';
import { renderScore } from './kit/audio.js';

const { clamp, lerp, EASE, v3, DEG } = core;
const QS = new URLSearchParams(location.search);
const PIECE = await (await fetch('/piece/piece.json', { cache: 'no-store' })).json();
const FPS = +(QS.get('fps') || PIECE.fps || 60);
const GW = 270, GH = 480, UW = 540, UH = 960, SS = PIECE.ss || 4; // 3D pixel grid, UI grid (2x), supersampling
await pf.loadFonts();

const glCanvas = document.createElement('canvas');
const PR = makePixelRenderer({ canvas: glCanvas, gridW: GW, gridH: GH, ss: SS });
const out = document.getElementById('c'); out.width = UW; out.height = UH; out.style.width = '540px';
const ctx = out.getContext('2d', { willReadFrequently: true });
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, GW / GH, 0.05, 200);

const SHOTS = [], TWEENS = [], ANIMS = [], NAMED = {}, ALLMATS = new Set();
let LOOK = { bgTop: '#29305e', bgBot: '#0e1128', outline: '#0b0c1d', fog: [30, 80] }, CLOCK = null, HUDCFG = null, DURATION = PIECE.duration || 30, SYNC = null;
const XR = { THREE, core, parts, set: setKit, toon, flat, hud, PAL: hud.PAL, scene, piece: PIECE, fps: FPS, bpm: PIECE.bpm || 120, DEG };
XR.beat = 60 / XR.bpm; XR.b = (n) => n * XR.beat;
window.XR = XR;

// ---------- model ----------
const resolve = (tg) => (typeof tg === 'string' ? NAMED[tg] : tg);
const targets = (tg) => (Array.isArray(tg) ? tg.flatMap(targets) : [resolve(tg)].filter(Boolean));
XR.add = (obj, o = {}) => {
  (o.parent ? resolve(o.parent) : scene).add(obj);
  if (o.at) obj.position.set(...o.at); if (o.rot) obj.rotation.set(...o.rot.map((d) => d * DEG)); if (o.scale != null) (Array.isArray(o.scale) ? obj.scale.set(...o.scale) : obj.scale.setScalar(o.scale));
  if (o.name) { NAMED[o.name] = obj; obj.name = o.name; }
  if (o.outline !== false) PR.register(obj, { cls: o.cls || 0, shareId: o.shareId !== false });
  obj.traverse((m) => { if (m.isMesh) { m.userData.vis0 = m.visible; if (o.noId) m.userData.noId = true; if (m.material.userData.toon) ALLMATS.add(m.material); } });
  obj.userData.vis0 = obj.visible;
  return obj;
};
XR.group = (name, o = {}) => { const g = new THREE.Group(); return XR.add(g, { ...o, name }); };
XR.part = (name) => NAMED[name];
XR.look = (o) => { LOOK = { ...LOOK, ...o }; };
XR.duration = (d) => { DURATION = d; };
XR.animate = (fn) => ANIMS.push(fn);
// speed: { segments, rate, label: [line1, line2], digits, icon, counterIcon, tau0, sync: { at, align }, meter }
XR.speed = (o) => { HUDCFG = { counterLabel: o.label || ['PER', 'SECOND'], digits: o.digits || 5, icon: o.icon || 'clock', counterIcon: o.counterIcon || 'wave' }; SYNC = o; };

// ---------- tweens on parts ----------
// prop: xray | scan | emit | flash | visible ; value eased from the previous value to `to` over dur
function tween(tg, prop, t0, dur, to, o = {}) { for (const obj of targets(tg)) TWEENS.push({ obj, prop, t0, dur: Math.max(0, dur), to, ease: o.ease || 'inOut', fn: o.fn, t1: o.t1, i: TWEENS.length, axis: o.axis, range: o.range }); }
function mats(obj) { const m = []; obj.traverse((x) => { if (x.isMesh && x.material.userData.toon) m.push(x.material); }); return m; }
function scanFrame(obj, axisName = 'y') { // world-space axis + extent of the part, for the scan line
  const box = new THREE.Box3().setFromObject(obj), axis = new THREE.Vector3(axisName === 'x' ? 1 : 0, axisName === 'y' ? 1 : 0, axisName === 'z' ? 1 : 0);
  return { axis, range: axisName === 'x' ? [box.min.x, box.max.x] : axisName === 'z' ? [box.min.z, box.max.z] : [box.min.y, box.max.y] };
}
function applyTweens(t) {
  for (const m of ALLMATS) { const u = m.uniforms; u.uXray.value = m.userData.xray0 || 0; u.uScan.value = 0; u.uEmit.value = 0; u.uFlash.value = 0; }
  scene.traverse((o) => { if (o.userData.vis0 !== undefined) o.visible = o.userData.vis0; });
  const state = new Map();
  const ordered = TWEENS.filter((w) => w.t0 <= t).sort((a, b) => a.t0 - b.t0 || a.i - b.i);
  for (const w of ordered) {
    const key = w.obj.uuid + w.prop, prev = state.has(key) ? state.get(key) : (w.prop === 'visible' ? w.obj.userData.vis0 : 0);
    let v;
    if (w.prop === 'visible') v = w.to;
    else if (w.fn) v = t <= (w.t1 ?? Infinity) ? w.fn(t - w.t0) : prev;
    else { const k = w.dur > 0 ? (EASE[w.ease] || EASE.inOut)((t - w.t0) / w.dur) : 1; v = lerp(prev, w.to, k); if (w.prop === 'emit' && w.t1 != null && t > w.t1) v = 0; }
    state.set(key, v);
    if (w.prop === 'visible') { w.obj.visible = v; continue; }
    for (const m of mats(w.obj)) {
      const u = m.uniforms;
      if (w.prop === 'xray') u.uXray.value = v;
      else if (w.prop === 'scan') { if (v > 0 && v < 1) { u.uScan.value = v; u.uScanAxis.value.copy(w.axis); u.uScanRange.value.set(...w.range); } else u.uScan.value = 0; if (v >= 1) u.uXray.value = 1; }
      else if (w.prop === 'emit') u.uEmit.value = v;
      else if (w.prop === 'flash') u.uFlash.value = v;
    }
  }
  for (const m of ALLMATS) { const see = m.uniforms.uXray.value > 0 || m.uniforms.uScan.value > 0; m.transparent = see || m.userData.baseOpacity < 1; m.depthWrite = !see && m.userData.baseOpacity >= 1; }
}

// ---------- camera ----------
function makeCam(S) {
  let fn = () => ({ pos: v3([0, 0.5, 8]), look: v3([0, 0, 0]), fov: 30, roll: 0 });
  const span = (o, t) => (EASE[o.ease || 'inOut'] || EASE.inOut)((t - (o.t0 ?? 0)) / Math.max(1e-3, (o.t1 ?? S.dur) - (o.t0 ?? 0)));
  const C = {
    set(o) { fn = () => ({ pos: v3(o.pos), look: v3(o.look || [0, 0, 0]), fov: o.fov ?? 30, roll: o.roll || 0 }); return C; },
    move(o) { fn = (t) => { const k = span(o, t), a = o.from, b = o.to; return { pos: v3(a.pos).lerp(v3(b.pos), k), look: v3(a.look || [0, 0, 0]).lerp(v3(b.look || a.look || [0, 0, 0]), k), fov: lerp(a.fov ?? 30, b.fov ?? a.fov ?? 30, k), roll: lerp(a.roll || 0, b.roll ?? a.roll ?? 0, k) }; }; return C; },
    // orbit a centre: angles in degrees around +Y (0 = from +Z), radius, height, all easable
    orbit(o) { const c = v3(o.center || [0, 0, 0]); fn = (t) => { const k = span(o, t), a = lerp(o.from ?? -20, o.to ?? 20, k) * DEG, r = lerp(o.radius ?? 6, o.radiusTo ?? o.radius ?? 6, k), h = lerp(o.height ?? 0.5, o.heightTo ?? o.height ?? 0.5, k); return { pos: c.clone().add(new THREE.Vector3(Math.sin(a) * r, h, Math.cos(a) * r)), look: c.clone().add(v3(o.look || [0, 0, 0])), fov: lerp(o.fov ?? 30, o.fovTo ?? o.fov ?? 30, k), roll: lerp(o.roll || 0, o.rollTo ?? o.roll ?? 0, k) }; }; return C; },
    // keyframes: [{ t, pos, look, fov, roll }] with eased segments
    keys(list, ease = 'inOut') { fn = (t) => { let i = 0; while (i < list.length - 2 && t > list[i + 1].t) i++; const a = list[i], b = list[Math.min(i + 1, list.length - 1)], k = (EASE[b.ease || ease] || EASE.inOut)((t - a.t) / Math.max(1e-3, b.t - a.t)); return { pos: v3(a.pos).lerp(v3(b.pos), k), look: v3(a.look).lerp(v3(b.look), k), fov: lerp(a.fov ?? 30, b.fov ?? a.fov ?? 30, k), roll: lerp(a.roll || 0, b.roll ?? a.roll ?? 0, k) }; }; return C; },
    fn(f) { fn = (t) => { const c = f(t); return { pos: v3(c.pos), look: v3(c.look), fov: c.fov ?? 30, roll: c.roll || 0 }; }; return C; },
    get: (t) => fn(t),
  };
  return C;
}

// ---------- shots ----------
XR.shot = (t0, t1, build) => {
  const shot = { t0, t1, dur: t1 - t0, els: [], every: [], sfx: [], blend: 0, noHud: false, look: {}, index: SHOTS.length };
  const S = { t0, t1, dur: t1 - t0, b: XR.b, THREE, core, PAL: hud.PAL, XR };
  const A = (lt) => t0 + (typeof lt === 'number' ? lt : 0); // local -> absolute
  S.cam = makeCam(S); shot.cam = S.cam;
  S.blend = (sec, ease = 'inOut') => { shot.blend = sec; shot.blendEase = ease; return S; };
  S.hud = (on) => { shot.noHud = !on; return S; };
  S.look = (o) => { shot.look = { ...shot.look, ...o }; return S; };
  S.every = (f) => { shot.every.push(f); return S; };
  S.sfx = (name, at = 0, o = {}) => { shot.sfx.push({ name, t: A(at), ...o }); return S; };
  const add = (el) => { shot.els.push(el); return el; };
  const until = (o, d) => (o.until != null ? A(o.until) : t1 + (d ?? 0));
  // parts
  S.xray = (tg, o = {}) => { const at = A(o.at ?? 0), dur = o.dur ?? 0.5; if (o.scan !== false) { for (const obj of targets(tg)) { const f = scanFrame(obj, o.axis || 'y'); tween(obj, 'scan', at, dur, 1, { ease: 'linear', axis: f.axis, range: o.reverse ? [f.range[1], f.range[0]] : f.range }); } if (o.sfx !== false) S.sfx('scan', o.at ?? 0, { dur }); } else tween(tg, 'xray', at, dur, 1); return S; };
  S.solid = (tg, o = {}) => { tween(tg, 'scan', A(o.at ?? 0), 0, 0); tween(tg, 'xray', A(o.at ?? 0), 0, 1); tween(tg, 'xray', A(o.at ?? 0), o.dur ?? 0.4, 0); return S; };
  S.show = (tg, o = {}) => { tween(tg, 'visible', A(o.at ?? 0), 0, true); return S; };
  S.hide = (tg, o = {}) => { tween(tg, 'visible', A(o.at ?? 0), 0, false); return S; };
  S.emit = (tg, o = {}) => { const at = A(o.at ?? 0), end = until(o); if (o.pulse) tween(tg, 'emit', at, 0, 0, { fn: (lt) => (o.amount ?? 0.7) * Math.max(0, Math.sin(lt * Math.PI * 2 * o.pulse)) ** 2, t1: end }); else tween(tg, 'emit', at, o.dur ?? 0.15, o.amount ?? 0.7, { t1: end }); return S; };
  S.flashPart = (tg, o = {}) => { tween(tg, 'flash', A(o.at ?? 0), 0, 0, { fn: (lt) => Math.max(0, 1 - lt / (o.dur ?? 0.25)) * (o.amount ?? 0.8), t1: A(o.at ?? 0) + (o.dur ?? 0.25) }); return S; };
  // 2D layer
  S.title = (o) => { const el = add({ kind: 'title', read: true, text: o.lines.map((l) => l.map((p) => p.text).join(' ')).join(' '), sub: o.sub, t0: A(o.at ?? 0), t1: until(o), o }); el.o.t0 = el.t0; el.o.t1 = o.until != null ? el.t1 : null; el.draw = (x, t) => hud.drawTitle(x, el.o, t); el.rects = () => hud.titleRects(el.o); if (o.sfx !== false) { S.sfx('whoosh', o.at ?? 0); S.sfx('sparkle', (o.at ?? 0) + 0.25); } return S; };
  S.banner = (o) => {
    const el = add({ kind: 'banner', read: true, text: o.text, sub: o.sub, t0: A(o.at ?? 0), t1: until(o), o: { ...o } }); el.o.t0 = el.t0; el.o.t1 = o.until != null ? el.t1 : null; el.o.subAt = o.subAt != null ? A(o.subAt) : null; el.o.subUntil = o.subUntil != null ? A(o.subUntil) : null;
    el.subT0 = el.o.subAt ?? el.t0 + 0.3; el.subT1 = el.o.subUntil ?? el.t1;
    el.draw = (x, t) => hud.drawBanner(x, el.o, t); el.rects = (t) => hud.bannerRects(el.o).filter((r) => !r.sub || (t >= el.subT0 && t < el.subT1));
    if (o.sfx !== false) { S.sfx('whoosh', o.at ?? 0); S.sfx('thump', (o.at ?? 0) + 0.2); if (o.sub) S.sfx('pop', (o.subAt ?? (o.at ?? 0) + 0.3)); }
    return S;
  };
  S.label = (tg, textStr, o = {}) => {
    const obj = typeof tg === 'string' || (tg && tg.isObject3D) ? resolve(tg) : null, pt = obj ? null : tg, off = v3(o.offset || [0, 0, 0]);
    const el = add({ kind: 'label', read: true, text: textStr, t0: A(o.at ?? 0), t1: until(o), o: { ...o, text: textStr } }); el.o.t0 = el.t0; el.o.t1 = o.until != null ? el.t1 : null;
    el.target = () => (obj ? obj.localToWorld(off.clone()) : v3(typeof pt === 'function' ? pt() : pt));
    el.draw = (x, t) => hud.drawLabel(x, el.o, t, project(el.target()));
    el.rects = () => hud.labelRects(el.o);
    if (o.sfx !== false) S.sfx('ding', o.at ?? 0, { n: o.note ?? 0 });
    return S;
  };
  S.pop = (textStr, o = {}) => { const el = add({ kind: 'pop', read: true, text: textStr, t0: A(o.at ?? 0), t1: until(o), o: { ...o, text: textStr, x: o.x ?? 0.5, y: o.y ?? 0.5 } }); el.o.t0 = el.t0; el.o.t1 = el.t1; el.o.bounces = (o.bounces || []).map(A); el.draw = (x, t) => hud.drawPop(x, el.o, t); el.rects = () => hud.popRects(el.o); if (o.sfx !== false) { S.sfx('pop', o.at ?? 0); for (const b of o.bounces || []) S.sfx('pop', b, { vol: 0.6 }); } return S; };
  S.gauge = (o = {}) => { const el = add({ kind: 'gauge', read: false, text: 'gauge', t0: A(o.at ?? 0), t1: until(o), o: { x: 0.06, y: 0.165, ...o } }); el.o.t0 = el.t0; el.o.t1 = o.until != null ? el.t1 : null; el.o.value = o.value || ((t) => Math.log2(Math.max(1, CLOCK.hud(t).value)) / Math.log2(CLOCK.rate)); el.o.num = o.num || ((t) => CLOCK.hud(t).value); el.o.label = o.label || HUDCFG.counterLabel; el.draw = (x, t) => hud.drawGauge(x, el.o, t); el.rects = () => hud.gaugeRects(el.o); if (o.sfx !== false) S.sfx('pop', o.at ?? 0); return S; };
  // dashed arc around a part: centre = target (+ offset), circle in the plane normal to `axis` (local to the target)
  S.arc = (tg, o = {}) => {
    const obj = resolve(tg), r = o.radius ?? 0.5, a0 = (o.from ?? -60) * DEG, a1 = (o.to ?? 60) * DEG, n = 40;
    const el = add({ kind: 'arc', read: false, t0: A(o.at ?? 0), t1: until(o), layer: 'mid', o });
    el.draw = (x, t) => {
      const k = clamp((t - el.t0) / (o.grow ?? 0.25)); if (k <= 0 || t >= el.t1) return;
      const spin = o.spin ? (t - el.t0) * o.spin * DEG : 0, pts = [];
      const ax = v3(o.axis || [0, 0, 1]).normalize(), u = Math.abs(ax.y) < 0.9 ? new THREE.Vector3(0, 1, 0).cross(ax).normalize() : new THREE.Vector3(1, 0, 0).cross(ax).normalize(), w = ax.clone().cross(u);
      for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n) + spin; const p = v3(o.offset || [0, 0, 0]).addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r); pts.push(project(obj ? obj.localToWorld(p) : p)); }
      hud.dashed(x, o.reverse ? pts.reverse() : pts, { color: o.color || hud.PAL.gold, both: o.both, k, arrow: o.arrow !== false, dash: o.dash ?? 7, gap: o.gap ?? 5 });
    };
    return S;
  };
  // dashed path through 3D points (or parts), drawn on over `grow` seconds
  S.path = (pts, o = {}) => { const el = add({ kind: 'path', read: false, t0: A(o.at ?? 0), t1: until(o), layer: 'mid', o }); el.draw = (x, t) => { const k = clamp((t - el.t0) / (o.grow ?? 0.4)); if (k <= 0 || t >= el.t1) return; hud.dashed(x, pts.map((p) => project(pointOf(p))), { color: o.color || hud.PAL.cream, k, arrow: o.arrow !== false, both: o.both }); }; return S; };
  // a glow dot travelling along 3D points
  S.pulse = (pts, o = {}) => { const el = add({ kind: 'pulse', read: false, t0: A(o.at ?? 0), t1: A(o.at ?? 0) + (o.dur ?? 0.6) * (o.repeat || 1), layer: 'mid', o }); el.draw = (x, t) => { if (t < el.t0 || t >= el.t1) return; const k = (((t - el.t0) / (o.dur ?? 0.6)) % 1), P = pts.map((p) => project(pointOf(p))); let L = 0; const seg = []; for (let i = 1; i < P.length; i++) { const d = Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y); seg.push(d); L += d; } let s = k * L, i = 0; while (i < seg.length - 1 && s > seg[i]) { s -= seg[i]; i++; } const a = P[i], b = P[i + 1] || a, f = seg[i] ? s / seg[i] : 0, X = a.x + (b.x - a.x) * f, Y = a.y + (b.y - a.y) * f; hud.glow(x, X, Y, o.r ?? 26, o.rgb || '255,230,120', 0.9); hud.disc(x, X, Y, 3, o.color || '#fff6c8'); }; if (o.sfx !== false) S.sfx('zap', o.at ?? 0, { vol: 0.6 }); return S; };
  S.glow = (tg, o = {}) => { const el = add({ kind: 'glow', read: false, t0: A(o.at ?? 0), t1: until(o), layer: 'back', o }); el.draw = (x, t) => { if (t < el.t0 || t >= el.t1) return; const p = project(pointOf(tg, o.offset)), pk = o.pulse ? 0.55 + 0.45 * Math.sin((t - el.t0) * Math.PI * 2 * o.pulse) : 1; hud.glow(x, p.x, p.y, (o.r ?? 40) * (0.85 + 0.15 * pk), o.rgb || '255,230,140', (o.a ?? 0.55) * pk); }; return S; };
  S.ring = (tg, o = {}) => { const el = add({ kind: 'ring', read: false, t0: A(o.at ?? 0), t1: until(o), layer: 'mid', o }); el.draw = (x, t) => { if (t < el.t0 || t >= el.t1) return; const p = project(pointOf(tg, o.offset)), per = o.period ?? 0.5; for (let j = 0; j < (o.count ?? 3); j++) { const k = (((t - el.t0) / per + j / (o.count ?? 3)) % 1); if ((t - el.t0) / per < j / (o.count ?? 3)) continue; x.globalAlpha = 1 - k; hud.circle(x, p.x, p.y, (o.r0 ?? 8) + k * (o.r ?? 40), o.color || hud.PAL.cream, 2); x.globalAlpha = 1; } }; return S; };
  S.dust = (o = {}) => { const el = add({ kind: 'dust', read: false, t0: A(o.at ?? 0), t1: until(o), layer: 'back', o }); el.draw = (x, t) => { if (t >= el.t0 && t < el.t1) hud.dust(x, t, o); }; return S; };
  S.flash = (o = {}) => { const el = add({ kind: 'flash', read: false, t0: A(o.at ?? 0), t1: A(o.at ?? 0) + (o.dur ?? 0.2), layer: 'top', o }); el.draw = (x, t) => { if (t < el.t0 || t >= el.t1) return; x.globalAlpha = (1 - (t - el.t0) / (o.dur ?? 0.2)) * (o.amount ?? 0.85); x.fillStyle = o.color || '#ffffff'; x.fillRect(0, 0, UW, UH); x.globalAlpha = 1; }; return S; };
  S.draw = (fn, o = {}) => { const el = add({ kind: 'draw', read: false, t0: A(o.at ?? 0), t1: until(o), layer: o.layer || 'mid', o }); el.draw = (x, t) => { if (t >= el.t0 && t < el.t1) fn(x, t - t0, { project, sim: simAt(t) }); }; return S; };
  build(S);
  SHOTS.push(shot); SHOTS.sort((a, b) => a.t0 - b.t0);
  return S;
};
const pointOf = (p, off) => { if (typeof p === 'string' || (p && p.isObject3D)) { const o = resolve(p); return o ? o.localToWorld(v3(off || [0, 0, 0])) : v3([0, 0, 0]); } if (typeof p === 'function') return v3(p()); return v3(p); };
function project(p) { const v = p.clone().project(camera); return { x: Math.round(((v.x * 0.5 + 0.5) * UW) / 2) * 2, y: Math.round(((-v.y * 0.5 + 0.5) * UH) / 2) * 2, z: v.z }; }
XR.project = (p) => project(pointOf(p));

// ---------- the machine clock seen by the parts ----------
function simAt(t) {
  const slow = CLOCK ? CLOCK.slow(t) : 1, tau = CLOCK ? CLOCK.tau(t) : t, motor = CLOCK ? CLOCK.motor(t) : t;
  const frac = (x) => x - Math.floor(x);
  return {
    t, slow, tau, motor,
    rate: (f) => f / slow,                                      // on-screen cycles per second of something that really runs at f Hz
    phase: (f) => frac(f * tau),                                 // 0..1 within the current cycle
    wave: (f) => Math.sin(Math.PI * 2 * f * tau),
    blur: (f, lim = 12) => f / slow > lim,                       // too fast to draw as motion: draw it as a blur instead
    // a stepping part (one step per machine second): whole steps + a quick snap with a little overshoot
    step: (snap = 0.06) => { const s = Math.floor(motor), f = frac(motor); return s + EASE.back(clamp(f / snap)); },
    stepIndex: () => Math.floor(motor),
    since: () => frac(motor),                                    // machine seconds since the last step
  };
}
XR.sim = simAt;

// ---------- frame ----------
await import('/piece/piece.js');
if (SYNC) CLOCK = makeClock({ duration: DURATION, segments: SYNC.segments || [], rate: SYNC.rate || 1, tau0: SYNC.tau0 || 0, sync: SYNC.sync || null, meter: SYNC.meter || 8, flash: SYNC.flash ?? 0.45 });
const FRAMES = Math.round(DURATION * FPS);
const shotAt = (t) => { let s = SHOTS[0]; for (const x of SHOTS) if (t >= x.t0) s = x; return s; };
function camAt(shot, lt) {
  const c = shot.cam.get(lt);
  if (shot.blend > 0 && lt < shot.blend && shot.index > 0) {
    const prev = SHOTS[SHOTS.indexOf(shot) - 1], pc = prev.cam.get(prev.dur), k = (EASE[shot.blendEase] || EASE.inOut)(lt / shot.blend);
    return { pos: pc.pos.clone().lerp(c.pos, k), look: pc.look.clone().lerp(c.look, k), fov: lerp(pc.fov, c.fov, k), roll: lerp(pc.roll || 0, c.roll || 0, k) };
  }
  return c;
}
function place(t) {
  t = clamp(t, 0, DURATION - 1e-6);
  const shot = shotAt(t), lt = t - shot.t0;
  applyTweens(t);
  const sim = simAt(t);
  for (const f of ANIMS) f(sim, t);
  for (const f of shot.every) f(lt, t, sim);
  const c = camAt(shot, lt);
  camera.fov = c.fov; camera.aspect = GW / GH; camera.updateProjectionMatrix();
  camera.position.copy(c.pos); camera.up.set(0, 1, 0); camera.lookAt(c.look); if (c.roll) camera.rotateZ(c.roll * DEG);
  camera.updateMatrixWorld(); scene.updateMatrixWorld(true);
  return { shot, lt, sim };
}
const LAYERS = ['back', 'mid', 'label', 'front', 'top'];
const layerOf = (el) => el.layer || (el.kind === 'label' ? 'label' : 'front');
function renderFrame(t) {
  const { shot } = place(t);
  const look = { ...LOOK, ...shot.look };
  SHARED.uFogCol.value.set(look.fogColor || look.bgBot); SHARED.uFog.value.set(...(look.fog || [30, 80]));
  PR.render(scene, camera, look);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = false;
  ctx.drawImage(glCanvas, 0, 0, UW, UH);
  const vig = look.vignette ?? 0.32; if (vig > 0) { const g = ctx.createRadialGradient(UW / 2, UH * 0.52, UH * 0.28, UW / 2, UH * 0.52, UH * 0.62); g.addColorStop(0, 'rgba(6,7,20,0)'); g.addColorStop(1, `rgba(6,7,20,${vig})`); ctx.fillStyle = g; ctx.fillRect(0, 0, UW, UH); }
  for (const L of LAYERS) {
    if (L === 'top' && !shot.noHud && HUDCFG && CLOCK) hud.drawHud(ctx, { ...CLOCK.hud(t), ...HUDCFG });
    for (const el of shot.els) if (layerOf(el) === L) { ctx.save(); el.draw(ctx, t); ctx.restore(); }
  }
  return true;
}
window.renderFrame = renderFrame;
window.renderAudioWav = async () => {
  if (PIECE.music === false) return null;
  const events = [];
  for (const sh of SHOTS) for (const e of sh.sfx) events.push(e);
  if (CLOCK) {
    for (const t of CLOCK.ticks(PIECE.tickMaxSlow ?? 1.5)) events.push({ name: 'tick', t });
    CLOCK.stepTimes().forEach((t, i) => events.push({ name: 'step', t, n: Math.min(12, i) }));
  }
  return renderScore(DURATION, { bpm: XR.bpm, ...(PIECE.music || {}) }, events.sort((a, b) => a.t - b.t), CLOCK);
};
// text on screen at time t, for the safe-zone / overlap / reading-time check (UI grid coordinates)
window.textBoxes = (t) => {
  const { shot } = place(t), boxes = [];
  for (const el of shot.els) {
    if (!el.rects || t < el.t0 || t >= el.t1) continue;
    for (const r of el.rects(t)) boxes.push({ kind: r.sub ? 'sub' : el.kind, text: r.sub ? el.sub : el.text, x: r.x, y: r.y, w: r.w, h: r.h, group: el.o && el.o.group });
  }
  if (!shot.noHud && HUDCFG) for (const r of hud.hudRects()) boxes.push(r);
  return boxes;
};
// every text element with its on-screen time, for the reading-time check
window.textSpans = () => SHOTS.flatMap((sh) => sh.els.filter((e) => e.read).flatMap((e) => { const end = Math.min(e.t1, DURATION); const spans = [{ kind: e.kind, text: e.text, t0: e.t0, t1: end }]; if (e.sub) spans.push({ kind: 'sub', text: e.sub, t0: e.subT0 ?? e.t0 + 0.3, t1: Math.min(e.subT1 ?? end, end) }); return spans; }));
// counter vs animation: measure the on-screen rate of a part that really runs at `rate` Hz from its phase,
// and compare with the number the HUD shows at the same moment
window.syncProbe = (ts) => ts.map((t) => { const h = CLOCK.hud(t), d = 1 / 240, a = simAt(t), b = simAt(t + d); const cycles = (CLOCK.rate * (b.tau - a.tau)); return { t, shown: Math.round(h.value), measured: cycles / d, label: h.label }; });
window.captionsSrt = () => {
  const spans = window.textSpans().filter((s) => s.kind === 'title' || s.kind === 'banner' || s.kind === 'sub').map((s) => ({ ...s, t0: Math.max(0, s.t0), t1: Math.min(s.t1, DURATION) })).filter((s) => s.t1 > s.t0).sort((a, b) => a.t0 - b.t0);
  const ts = (x) => { const ms = Math.round(x * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
  return spans.map((s, i) => `${i + 1}\n${ts(s.t0)} --> ${ts(s.t1)}\n${s.text}\n`).join('\n');
};
window.TIMELINE = { fps: FPS, frames: FRAMES, width: UW, height: UH, grid: [GW, GH], duration: DURATION, shots: SHOTS.map((s) => ({ t0: +s.t0.toFixed(3), t1: +s.t1.toFixed(3), els: s.els.length })), name: PIECE.name || 'piece' };
if (!QS.has('export')) {
  if (QS.has('t')) renderFrame(parseFloat(QS.get('t')));
  else { const start = performance.now(); const tick = () => { renderFrame(((performance.now() - start) / 1000) % DURATION); requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
}
window.READY = true;


