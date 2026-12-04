// pixel-xray 2D layer: the game HUD (speed pill + meter + live counter), the candy-striped title and step
// banners, explanation pills, part labels with leader lines, pop words, a gauge card, dashed motion arcs,
// glows, dust and flashes. Everything is drawn on the UI grid (2 x the 3D pixel grid) on whole pixels,
// so it stays crisp when the frame is scaled up with nearest neighbour.
import { text, measure, sprite } from './pixfont.js';
import { clamp, EASE, RNG } from './core.js';

export const PAL = {
  ink: '#12142b', cream: '#f6ecd0', creamDk: '#d8c69c', gold: '#f2b12e', goldDk: '#a8661a', red: '#e8453c', redDk: '#9f2430',
  teal: '#2fc6b5', blue: '#3d7bf0', blueDk: '#2347a8', mint: '#93f2bb', mintDk: '#123a2c', mintDim: '#6cc697', coral: '#f2706a', white: '#fffaf0', navy: '#1b1f45',
};
const R = (v) => Math.round(v);
export function box(x, X, Y, w, h, fill, lineCol = PAL.ink, lw = 2) { x.fillStyle = lineCol; x.fillRect(R(X), R(Y), R(w), R(h)); x.fillStyle = fill; x.fillRect(R(X + lw), R(Y + lw), R(w - 2 * lw), R(h - 2 * lw)); }
// a box with clipped corners (reads as rounded at pixel scale)
export function pbox(x, X, Y, w, h, fill, lineCol = PAL.ink, lw = 2, c = 2) {
  X = R(X); Y = R(Y); w = R(w); h = R(h);
  if (lw > 0) { x.fillStyle = lineCol; x.fillRect(X + c, Y, w - 2 * c, h); x.fillRect(X, Y + c, w, h - 2 * c); }
  const ci = Math.max(0, c - 1);
  x.fillStyle = fill; x.fillRect(X + lw + ci, Y + lw, w - 2 * (lw + ci), h - 2 * lw); x.fillRect(X + lw, Y + lw + ci, w - 2 * lw, h - 2 * (lw + ci));
}
// pixel line (Bresenham), w x w squares
export function line(x, x0, y0, x1, y1, color, w = 1) {
  x0 = R(x0); y0 = R(y0); x1 = R(x1); y1 = R(y1); x.fillStyle = color;
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let err = dx + dy, n = 0;
  for (;;) { x.fillRect(x0 - (w >> 1), y0 - (w >> 1), w, w); if ((x0 === x1 && y0 === y1) || ++n > 4000) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } }
}
export function circle(x, cx, cy, r, color, w = 1) { // pixel ring
  cx = R(cx); cy = R(cy); r = R(r); x.fillStyle = color; let px = r, py = 0, err = 1 - r;
  while (px >= py) { for (const [a, b] of [[px, py], [py, px], [-py, px], [-px, py], [-px, -py], [-py, -px], [py, -px], [px, -py]]) x.fillRect(cx + a - (w >> 1), cy + b - (w >> 1), w, w); py++; if (err < 0) err += 2 * py + 1; else { px--; err += 2 * (py - px) + 1; } }
}
export function disc(x, cx, cy, r, color) { cx = R(cx); cy = R(cy); x.fillStyle = color; for (let j = -r; j <= r; j++) { const w = Math.floor(Math.sqrt(Math.max(0, r * r - j * j + r * 0.6))); x.fillRect(cx - w, cy + j, w * 2 + 1, 1); } }
// candy stripes (diagonal) inside a rect
export function stripes(x, X, Y, w, h, cols, sw = 3, off = 0) {
  X = R(X); Y = R(Y); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { x.fillStyle = cols[Math.floor((i + j + off) / sw) % cols.length]; x.fillRect(X + i, Y + j, 1, 1); }
}
// stepped pop-in: 0 -> overshoot -> 1 in a few frames
export const pop = (t, t0, d = 0.22) => (t < t0 ? 0 : EASE.steps((t - t0) / d, 6, EASE.back));
const outK = (t, t1, d = 0.18) => (t1 == null ? 1 : clamp((t1 - t) / d));

// ---------- icons (12 x 12, 'o' = filled) ----------
export const ICONS = {
  clock: ['   oooooo   ', '  o      o  ', ' o   oo   o ', 'o    oo    o', 'o    oo    o', 'o    oooo  o', 'o          o', 'o          o', ' o        o ', '  o      o  ', '   oooooo   ', '            '],
  wave: ['            ', '            ', ' oo      oo ', 'o  o    o  o', 'o  o    o  o', '    o  o    ', '    o  o    ', '     oo     ', '            ', 'oooooooooooo', '            ', '            '],
  bolt: ['      ooo   ', '     ooo    ', '    ooo     ', '   ooo      ', '  oooooooo  ', '      ooo   ', '     ooo    ', '    ooo     ', '   ooo      ', '  oo        ', ' o          ', '            '],
  gear: ['    oooo    ', ' oo oooo oo ', ' oooooooooo ', '  ooo  ooo  ', 'oooo    oooo', 'ooo      ooo', 'ooo      ooo', 'oooo    oooo', '  ooo  ooo  ', ' oooooooooo ', ' oo oooo oo ', '    oooo    '],
};
export function icon(x, name, X, Y, color, s = 2) { const art = ICONS[name] || ICONS.clock; x.fillStyle = color; for (let j = 0; j < art.length; j++) for (let i = 0; i < art[j].length; i++) if (art[j][i] === 'o') x.fillRect(R(X + i * s), R(Y + j * s), s, s); }

// ---------- the speed HUD ----------
const MODE = { real: { c: PAL.red, t: PAL.redDk }, slowing: { c: PAL.teal, t: '#17736a' }, slow: { c: PAL.blue, t: PAL.ink }, fast: { c: PAL.gold, t: PAL.red } };
export const HUD = { y: 100, h: 34 };
export function hudRects() { const y = HUD.y; return [{ kind: 'hud', text: 'speed pill', x: 16, y, w: 232, h: 34, hud: true }, { kind: 'hud', text: 'meter', x: 256, y, w: 96, h: 34, hud: true }, { kind: 'hud', text: 'counter', x: 360, y, w: 164, h: 34, hud: true }]; }
// st = { label, mode, seg, segs, value, digits, roll, counterLabel: [l1, l2], icon, counterIcon }
export function drawHud(x, st) {
  const y = HUD.y, h = HUD.h, m = MODE[st.mode] || MODE.slow;
  pbox(x, 16, y, 34, h, m.c); icon(x, st.icon || 'clock', 21, y + 5, PAL.white);
  pbox(x, 52, y, 196, h, PAL.cream); x.fillStyle = PAL.creamDk; x.fillRect(56, y + h - 6, 188, 2);
  text(x, st.label, 62, y + h / 2 - 1, { font: 'big', size: 30, color: m.t });
  const mx = 256, segs = st.segs || 8, on = clamp(Math.round(st.seg), 0, segs);
  pbox(x, mx, y, 96, 8, PAL.coral); x.fillStyle = '#ffb2a8'; x.fillRect(mx + 3, y + 2, 90, 2);
  pbox(x, mx, y + 10, 96, 24, PAL.navy);
  const sw = Math.floor((96 - 8 - (segs - 1) * 2) / segs);
  for (let i = 0; i < segs; i++) {
    const sx = mx + 4 + i * (sw + 2), lit = i < on;
    x.fillStyle = lit ? (i === segs - 1 ? PAL.gold : PAL.white) : '#2e3566'; x.fillRect(sx, y + 14, sw, 16);
    if (lit) { x.fillStyle = i === segs - 1 ? PAL.goldDk : PAL.creamDk; x.fillRect(sx, y + 27, sw, 3); }
  }
  const cx = 360; pbox(x, cx, y, 136, h, PAL.cream);
  const [l1, l2] = st.counterLabel || ['PER', 'SECOND'];
  text(x, l1, cx + 9, y + 10, { font: 'small', size: 20, color: PAL.blueDk }); text(x, l2, cx + 9, y + 24, { font: 'small', size: 20, color: PAL.blueDk });
  const lw = 66, lx = cx + 136 - lw - 4; box(x, lx, y + 4, lw, h - 8, PAL.mint, PAL.ink, 2);
  lcd(x, st.value, st.digits || 5, lx + lw - 5, y + h / 2, { roll: st.roll, size: 30, dim: PAL.mintDim, color: PAL.mintDk });
  pbox(x, cx + 138, y, 26, h, PAL.blue); icon(x, st.counterIcon || 'wave', cx + 139, y + 6, PAL.white, 2);
}
// LCD digits, right-aligned at (X, Ymid); leading zeros dim; roll = odometer roll for fast-changing values
export function lcd(x, value, digits, X, Ym, o = {}) {
  const size = o.size || 30, v = Math.max(0, value), str = String(Math.floor(v + 1e-9)).padStart(digits, '0').slice(-digits);
  const m0 = measure('0', { font: 'big', size }), dw = m0.w + 2, dh = m0.h, top = Math.round(Ym - dh / 2);
  const first = str.search(/[1-9]/), firstSig = first < 0 ? digits - 1 : first;
  x.save(); x.beginPath(); x.rect(R(X - digits * dw - 2), top - 1, digits * dw + 4, dh + 2); x.clip();
  for (let i = 0; i < digits; i++) {
    const p = digits - 1 - i, dx = R(X - (i + 1) * dw + 1), col = p >= firstSig ? o.color : o.dim;
    if (o.roll) {
      const dv = v / Math.pow(10, i), d = Math.floor(dv) % 10;
      const fr = i === 0 ? dv - Math.floor(dv) : clamp((v / Math.pow(10, i - 1)) % 10 - 9);
      const off = R(fr * (dh + 3));
      text(x, String(d), dx, top - off, { font: 'big', size, color: col, valign: 'top' });
      text(x, String((d + 1) % 10), dx, top - off + dh + 3, { font: 'big', size, color: col, valign: 'top' });
    } else text(x, str[p], dx, top, { font: 'big', size, color: col, valign: 'top' });
  }
  x.restore();
}

// ---------- banners ----------
const STRIPES = [PAL.red, PAL.cream, PAL.teal, PAL.cream];
function frame(x, X, Y, w, h, t) { // gold frame + cream body + candy end caps
  pbox(x, X + 3, Y + 4, w, h, 'rgba(8,9,22,0.55)', null, 0, 3);
  pbox(x, X, Y, w, h, PAL.gold, PAL.ink, 2, 3);
  x.fillStyle = '#ffd36b'; x.fillRect(R(X + 4), R(Y + 3), R(w - 8), 2);
  box(x, X + 5, Y + 5, w - 10, h - 10, PAL.cream, PAL.goldDk, 2);
  const cw = 14; stripes(x, X + 7, Y + 7, cw, h - 14, STRIPES, 3, Math.floor(t * 12)); stripes(x, X + w - 7 - cw, Y + 7, cw, h - 14, STRIPES, 3, Math.floor(t * 12));
  x.fillStyle = PAL.goldDk; x.fillRect(R(X + 7 + cw), R(Y + 7), 2, R(h - 14)); x.fillRect(R(X + w - 9 - cw), R(Y + 7), 2, R(h - 14));
}
// title: lines = [[{ text, color }], ...]; sub = small red pill hanging under it
export function titleLayout(o) {
  const fits = (sz) => Math.max(...o.lines.map((ln) => ln.reduce((a, p, i) => a + measure(p.text, { font: 'big', size: sz }).w + (i ? 10 : 0), 0))) + 64 <= 512;
  const size = o.size || (fits(50) ? 50 : 40), lh = Math.round(size * 1.02);
  const widths = o.lines.map((ln) => ln.reduce((a, p, i) => a + measure(p.text, { font: 'big', size }).w + (i ? 10 : 0), 0));
  const w = Math.min(512, Math.max(...widths) + 64), h = lh * o.lines.length + 22, X = R(270 - w / 2), Y = o.y ?? 158;
  let sub = null; if (o.sub) { const ss = measure(o.sub, { font: 'big', size: 30 }).w <= 452 ? 30 : 20, sw = measure(o.sub, { font: 'big', size: ss }).w + 28; sub = { x: R(270 - sw / 2), y: Y + h + 10, w: sw, h: ss === 30 ? 34 : 26, size: ss }; }
  return { X, Y, w, h, lh, size, widths, sub };
}
export function drawTitle(x, o, t) {
  const k = pop(t, o.t0, 0.3), ko = outK(t, o.t1); if (k <= 0 || ko <= 0) return;
  const L = titleLayout(o), dy = R((1 - k) * -20) * 2 + R((1 - ko) * -30) * 2;
  x.save(); x.translate(0, dy);
  frame(x, L.X, L.Y, L.w, L.h, t);
  o.lines.forEach((ln, i) => { let px = 270 - L.widths[i] / 2; const py = L.Y + 11 + L.lh * i + L.lh / 2; ln.forEach((p) => { const r = text(x, p.text, px, py, { font: 'big', size: L.size, color: p.color || PAL.ink, shadow: 'rgba(18,20,43,0.25)', sx: 2, sy: 2 }); px += r.w + 10; }); });
  if (L.sub && t >= o.t0 + 0.25) {
    const s = L.sub; x.fillStyle = PAL.goldDk; x.fillRect(s.x + 14, L.Y + L.h, 2, 10); x.fillRect(s.x + s.w - 16, L.Y + L.h, 2, 10);
    pbox(x, s.x, s.y, s.w, s.h, PAL.red, PAL.ink, 2, 2); x.fillStyle = '#ff8a7a'; x.fillRect(s.x + 4, s.y + 3, s.w - 8, 2);
    text(x, o.sub, 270, s.y + s.h / 2, { font: 'big', size: s.size, color: PAL.cream, align: 'center' });
  }
  const tw = Math.floor(t * 4) % 2; x.fillStyle = PAL.white;
  if (tw) { x.fillRect(L.X - 2, L.Y - 6, 2, 10); x.fillRect(L.X - 6, L.Y - 2, 10, 2); } else { x.fillRect(L.X + L.w - 2, L.Y + L.h - 6, 2, 10); x.fillRect(L.X + L.w - 6, L.Y + L.h - 2, 10, 2); }
  x.restore();
}
export function titleRects(o) { const L = titleLayout(o), r = [{ x: L.X, y: L.Y, w: L.w + 3, h: L.h + 4 }]; if (L.sub) r.push({ ...L.sub, sub: true }); return r; }
// step banner: { n, text, y, sub, subAt }
export function bannerLayout(o) {
  const size = o.size || (measure(o.text, { font: 'big', size: 50 }).w + 72 <= (o.n != null ? 466 : 500) ? 50 : 40), tw = measure(o.text, { font: 'big', size }).w, w = tw + 72, h = size === 50 ? 56 : 48, X = R(270 - w / 2 + (o.n != null ? 10 : 0)), Y = o.y ?? 160;
  let sub = null;
  if (o.sub) { const ss = o.subSize || (measure(o.sub, { font: 'big', size: 30 }).w <= 452 ? 30 : 20), sw = measure(o.sub, { font: 'big', size: ss }).w + 28; sub = { x: R(270 - sw / 2), y: Y + h + 10, w: sw, h: ss === 30 ? 34 : 28, size: ss }; }
  return { X, Y, w, h, size, tw, sub };
}
export function drawBanner(x, o, t) {
  const k = pop(t, o.t0, 0.26), ko = outK(t, o.t1); if (k <= 0 || ko <= 0) return;
  const L = bannerLayout(o), dy = R((1 - k) * -18) * 2 + R((1 - ko) * -25) * 2;
  x.save(); x.translate(0, dy);
  frame(x, L.X, L.Y, L.w, L.h, t);
  text(x, o.text, L.X + L.w / 2, L.Y + L.h / 2, { font: 'big', size: L.size, color: PAL.ink, align: 'center', shadow: 'rgba(18,20,43,0.22)', sx: 2, sy: 2 });
  if (o.n != null) {
    const bx = L.X - 2, by = L.Y + 2; disc(x, bx, by, 17, PAL.ink); disc(x, bx, by, 15, PAL.gold); disc(x, bx, by, 12, PAL.red);
    x.fillStyle = '#ff8a7a'; x.fillRect(bx - 6, by - 9, 8, 2);
    text(x, String(o.n), bx + 1, by + 1, { font: 'big', size: 30, color: PAL.white, align: 'center', outline: PAL.redDk, ow: 1 });
  }
  const sAt = o.subAt ?? o.t0 + 0.3;
  if (L.sub && t >= sAt && (o.subUntil == null || t < o.subUntil)) {
    const s = L.sub, sk = pop(t, sAt, 0.2);
    if (sk > 0) {
      const sy = s.y + R((1 - sk) * -4) * 2;
      pbox(x, s.x, sy, s.w, s.h, PAL.red, PAL.ink, 2, 2); x.fillStyle = '#ff8a7a'; x.fillRect(s.x + 4, sy + 3, s.w - 8, 2);
      text(x, o.sub, 270, sy + s.h / 2, { font: 'big', size: s.size, color: PAL.cream, align: 'center' });
    }
  }
  x.restore();
}
export function bannerRects(o) { const L = bannerLayout(o), r = [{ x: L.X - 19, y: L.Y - 15, w: L.w + 22, h: L.h + 19 }]; if (L.sub) r.push({ x: L.sub.x, y: L.sub.y, w: L.sub.w, h: L.sub.h, sub: true }); return r; }

// ---------- part labels: { text, side, y (0..1 of the frame), accent }, P = target point on the UI grid ----------
export function labelLayout(o) {
  const ls = o.size || 30, tw = measure(o.text, { font: 'big', size: ls }).w, w = tw + 26, h = ls === 30 ? 34 : 26;
  const Y = R((o.y ?? 0.5) * 960 - h / 2), right = Y + h > 432 ? 456 : 520; // keep clear of the Shorts buttons on the lower right
  const X = o.x != null ? R(o.x * 540 - (o.side === 'right' ? w : 0)) : o.side === 'right' ? right - w : 16;
  return { X, Y, w, h, tw, ls };
}
export function drawLabel(x, o, t, P) {
  const k = pop(t, o.t0, 0.2), ko = outK(t, o.t1, 0.12); if (k <= 0 || ko <= 0) return;
  const L = labelLayout(o), acc = o.accent || PAL.gold;
  const ax = o.side === 'right' ? L.X : L.X + L.w, ay = L.Y + L.h / 2;
  if (P && k >= 1 && ko >= 1) {
    const lk = clamp((t - o.t0 - 0.1) / 0.18), ex = ax + (P.x - ax) * lk, ey = ay + (P.y - ay) * lk;
    line(x, ax + 1, ay + 1, ex + 1, ey + 1, 'rgba(10,11,26,0.85)', 2); line(x, ax, ay, ex, ey, PAL.cream, 2);
    if (lk >= 1) { box(x, P.x - 4, P.y - 4, 9, 9, PAL.cream, PAL.ink, 2); x.fillStyle = acc; x.fillRect(R(P.x - 1), R(P.y - 1), 3, 3); }
  }
  const sc = k < 1 ? 0.8 + 0.2 * k : ko, w = R(L.w * sc), h = L.h;
  pbox(x, L.X + 3, L.Y + 3, w, h, 'rgba(8,9,22,0.5)', null, 0, 2);
  pbox(x, L.X, L.Y, w, h, PAL.cream, PAL.ink, 2, 2);
  x.fillStyle = acc; x.fillRect(L.X + 2, L.Y + 2, 7, h - 4);
  if (k >= 1 && ko >= 1) text(x, o.text, L.X + 15, L.Y + h / 2, { font: 'big', size: L.ls, color: PAL.ink });
}
export function labelRects(o) { const L = labelLayout(o); return [{ x: L.X, y: L.Y, w: L.w + 3, h: L.h + 3 }]; }

// ---------- pop words ----------
const popSprite = (o) => sprite(o.text, { font: 'big', size: o.size || 50, color: o.color || PAL.white, outline: PAL.ink, ow: 2, shadow: o.shadow || PAL.red, sx: 4, sy: 4, slant: o.slant ?? 0.22 });
export function drawPop(x, o, t) {
  const ko = outK(t, o.t1, 0.12); if (t < o.t0 || ko <= 0) return;
  let since = t - o.t0; for (const b of o.bounces || []) if (t >= b) since = Math.min(since, t - b);
  const sc = since < 0.05 ? 0.6 : since < 0.1 ? 1.25 : since < 0.15 ? 1.1 : 1;
  const s = popSprite(o), w = R(s.w * sc * ko), h = R(s.h * sc * ko), cx = R(o.x * 540), cy = R(o.y * 960);
  x.imageSmoothingEnabled = false; x.drawImage(s.cv, R(cx - w / 2), R(cy - h / 2), w, h);
}
export function popRects(o) { const s = popSprite(o); return [{ x: R(o.x * 540 - s.w / 2), y: R(o.y * 960 - s.h / 2), w: s.w, h: s.h }]; }

// ---------- gauge card: { x, y, value(t) 0..1, num(t), label: [l1, l2], ticks: [{ at: 0..1, text }] } ----------
export const GAUGE = { w: 168, h: 136 };
export function drawGauge(x, o, t) {
  const k = pop(t, o.t0, 0.25), ko = outK(t, o.t1, 0.2); if (k <= 0 || ko <= 0) return;
  const X = R(o.x * 540), Y = R(o.y * 960 + (1 - ko) * -140), W = GAUGE.w, H = GAUGE.h;
  x.save(); if (k < 1) { x.translate(X + W / 2, Y + H / 2); x.scale(k, k); x.translate(-X - W / 2, -Y - H / 2); }
  pbox(x, X + 3, Y + 4, W, H, 'rgba(8,9,22,0.5)', null, 0, 3);
  pbox(x, X, Y, W, H, PAL.cream, PAL.ink, 2, 3);
  const cx = X + W / 2, cy = Y + 84, r0 = 50, r1 = 60;
  const zones = ['#5fd08a', '#9ee06a', '#f6d24a', '#f6a33a', '#ef6a3a', '#e33b3b'];
  for (let j = -r1; j <= 0; j++) for (let i = -r1; i <= r1; i++) { const d = Math.hypot(i, j); if (d < r0 || d > r1) continue; const a = Math.atan2(-j, -i) / Math.PI; x.fillStyle = zones[Math.min(zones.length - 1, Math.max(0, Math.floor(a * zones.length)))]; x.fillRect(cx + i, cy + j, 1, 1); }
  for (const tk of o.ticks || []) {
    const a = Math.PI * (1 - tk.at), ca = Math.cos(a), sa = Math.sin(a);
    line(x, cx + ca * (r0 - 1), cy - sa * (r0 - 1), cx + ca * (r1 + 3), cy - sa * (r1 + 3), PAL.ink, 2);
    if (tk.text) text(x, tk.text, cx + ca * (r0 - 13), cy - sa * (r0 - 13), { font: 'small', size: 20, color: PAL.blueDk, align: 'center' });
  }
  const v = clamp(o.value(t)), a = Math.PI * (1 - v); line(x, cx, cy, cx + Math.cos(a) * (r0 - 4), cy - Math.sin(a) * (r0 - 4), PAL.redDk, 3); disc(x, cx, cy, 5, PAL.ink); disc(x, cx, cy, 3, PAL.white);
  const by = Y + H - 38; pbox(x, X, by, W, 38, PAL.blue, PAL.ink, 2, 3);
  box(x, X + 8, by + 6, 72, 26, PAL.mint, PAL.ink, 2); lcd(x, o.num(t), 5, X + 75, by + 19, { size: 30, color: PAL.mintDk, dim: PAL.mintDim });
  const [l1, l2] = o.label || ['PER', 'SECOND']; text(x, l1, X + 88, by + 13, { font: 'small', size: 20, color: PAL.white }); text(x, l2, X + 88, by + 26, { font: 'small', size: 20, color: PAL.white });
  x.restore();
}
export function gaugeRects(o) { return [{ x: R(o.x * 540), y: R(o.y * 960), w: GAUGE.w + 3, h: GAUGE.h + 4 }]; }

// ---------- motion marks ----------
// dashed polyline through screen points; arrowhead at the end (and the start with both: true); k = how much is drawn
export function dashed(x, pts, { color = PAL.gold, dash = 7, gap = 5, w = 2, arrow = true, both = false, k = 1, shadow = 'rgba(10,11,26,0.7)' } = {}) {
  if (pts.length < 2) return;
  const total = pts.reduce((a, p, i) => (i ? a + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 0), 0), lim = total * k;
  const pass = (col, ox, oy) => {
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 1e-6) continue;
      for (let s = 0; s < L; s += 1) { if (acc > lim) break; if ((acc % (dash + gap)) < dash) { x.fillStyle = col; x.fillRect(R(a.x + (b.x - a.x) * s / L) - (w >> 1) + ox, R(a.y + (b.y - a.y) * s / L) - (w >> 1) + oy, w, w); } acc++; }
    }
    const head = (p, q) => { const ang = Math.atan2(p.y - q.y, p.x - q.x); for (const s of [-0.6, 0.6]) line(x, p.x + ox, p.y + oy, p.x - Math.cos(ang + s) * 10 + ox, p.y - Math.sin(ang + s) * 10 + oy, col, w); };
    if (arrow && k >= 1) head(pts[pts.length - 1], pts[Math.max(0, pts.length - 4)]);
    if (both && k >= 1) head(pts[0], pts[Math.min(pts.length - 1, 3)]);
  };
  if (shadow) pass(shadow, 1, 1); pass(color, 0, 0);
}
export function glow(x, X, Y, r, color = '255,236,150', a = 0.6) {
  const g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, `rgba(${color},${a})`); g.addColorStop(0.45, `rgba(${color},${a * 0.35})`); g.addColorStop(1, `rgba(${color},0)`);
  x.save(); x.globalCompositeOperation = 'lighter'; x.fillStyle = g; x.fillRect(X - r, Y - r, r * 2, r * 2); x.restore();
}
export function dust(x, t, { n = 40, seed = 'dust', area = [0, 0, 540, 960], color = '#ffe7a8', vy = -6, vx = 3 } = {}) {
  const Rr = RNG(seed), W = area[2] - area[0], H = area[3] - area[1];
  for (let i = 0; i < n; i++) {
    const px = Rr.r(0, W), py = Rr.r(0, H), ph = Rr.f() * 10, sp = Rr.r(0.6, 1.4), big = Rr.f() < 0.2;
    const X = area[0] + (((px + t * vx * sp) % W) + W) % W, Y = area[1] + (((py + t * vy * sp) % H) + H) % H;
    const on = Math.floor(t * 3 * sp + ph) % 4; if (on === 0) continue;
    x.fillStyle = color; x.globalAlpha = on === 1 ? 0.5 : 0.9; x.fillRect(R(X / 2) * 2, R(Y / 2) * 2, big ? 4 : 2, big ? 4 : 2);
  }
  x.globalAlpha = 1;
}





