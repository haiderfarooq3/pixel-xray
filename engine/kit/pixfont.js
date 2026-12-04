// pixel-xray text: OFL pixel fonts drawn at whole multiples of their pixel size, alpha thresholded so every
// pixel is fully on or off, then outlined / shadowed / slanted on the pixel grid. Sprites are cached.
export const FONTS = {
  big: { family: 'XRJersey', file: 'Jersey10-Regular.ttf', unit: 10 },     // banners, HUD, pop words (sizes 20/30/40/50/60)
  small: { family: 'XRMicro', file: 'Micro5-Regular.ttf', unit: 10 },       // little HUD labels, gauge numbers (10/20/30)
};
export async function loadFonts(base = '/engine/fonts/') {
  for (const f of Object.values(FONTS)) { const ff = new FontFace(f.family, `url(${base}${f.file})`); await ff.load(); document.fonts.add(ff); }
}
const CACHE = new Map();
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };
// a 1-bit mask of the text: { cv, w, h, base } where base = baseline row
function mask(str, font, size, track = 0) {
  const k = `m|${str}|${font}|${size}|${track}`; if (CACHE.has(k)) return CACHE.get(k);
  const F = FONTS[font] || FONTS.big, m = canvas(4, 4).getContext('2d');
  m.font = `${size}px ${F.family}`; m.letterSpacing = `${track}px`;
  const mt = m.measureText(str), asc = Math.ceil(size * 1.05), desc = Math.ceil(size * 0.35), w = Math.ceil(mt.width) + 4, h = asc + desc + 2;
  const cv = canvas(w, h), x = cv.getContext('2d'); x.font = m.font; x.letterSpacing = `${track}px`; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff'; x.fillText(str, 2, asc);
  const id = x.getImageData(0, 0, w, h), d = id.data; let top = h, bot = 0, left = w, right = 0;
  for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) { const i = (yy * w + xx) * 4 + 3; const on = d[i] >= 128; d[i] = on ? 255 : 0; d[i - 1] = d[i - 2] = d[i - 3] = 255; if (on) { top = Math.min(top, yy); bot = Math.max(bot, yy); left = Math.min(left, xx); right = Math.max(right, xx); } }
  x.putImageData(id, 0, 0);
  const r = { cv, w, h, asc, top, bot, left, right, adv: Math.round(mt.width) };
  CACHE.set(k, r); return r;
}
function tint(src, color) { const c = canvas(src.width, src.height), x = c.getContext('2d'); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); return c; }
function shear(src, slant) { // pixel italic: shift each row right by floor((h - y) * slant)
  if (!slant) return src; const extra = Math.ceil(src.height * slant) + 1, c = canvas(src.width + extra, src.height), x = c.getContext('2d');
  for (let y = 0; y < src.height; y++) x.drawImage(src, 0, y, src.width, 1, Math.floor((src.height - y) * slant), y, src.width, 1);
  return c;
}
// sprite(str, { font, size, color, outline, ow, shadow, sx, sy, slant, track }) -> { cv, ox, oy, w, h }
// (ox, oy) = where the text origin (left, cap top) sits inside the sprite, so callers can place by cap box.
export function sprite(str, o = {}) {
  const key = `s|${str}|${JSON.stringify(o)}`; if (CACHE.has(key)) return CACHE.get(key);
  const font = o.font || 'big', size = o.size || 20, M = mask(String(str), font, size, o.track || 0);
  const base = shear(M.cv, o.slant || 0), ow = o.outline ? (o.ow ?? Math.max(1, Math.round(size / 15))) : 0, sx = o.shadow ? (o.sx ?? Math.max(1, Math.round(size / 12))) : 0, sy = o.shadow ? (o.sy ?? sx) : 0;
  const pad = ow + Math.max(sx, sy) + 1, c = canvas(base.width + pad * 2, base.height + pad * 2), x = c.getContext('2d');
  const stamp = (col, dx, dy, grow) => { const tt = tint(base, col); if (!grow) { x.drawImage(tt, pad + dx, pad + dy); return; } for (let j = -grow; j <= grow; j++) for (let i = -grow; i <= grow; i++) x.drawImage(tt, pad + dx + i, pad + dy + j); };
  if (o.shadow) stamp(o.shadow, sx, sy, ow);
  if (o.outline) stamp(o.outline, 0, 0, ow);
  stamp(o.color || '#ffffff', 0, 0, 0);
  const r = { cv: c, w: c.width, h: c.height, ox: pad + M.left, oy: pad + M.top, tw: M.right - M.left + 1, th: M.bot - M.top + 1, adv: M.adv };
  CACHE.set(key, r); return r;
}
// draw text with its cap box at (x, y) aligned: align 'left'|'center'|'right', valign 'top'|'middle'|'bottom'
export function text(ctx, str, x, y, o = {}) {
  const s = sprite(str, o), a = o.align || 'left', v = o.valign || 'middle';
  const bx = a === 'center' ? x - s.tw / 2 : a === 'right' ? x - s.tw : x, by = v === 'middle' ? y - s.th / 2 : v === 'bottom' ? y - s.th : y;
  ctx.drawImage(s.cv, Math.round(bx - s.ox), Math.round(by - s.oy));
  return { x: Math.round(bx), y: Math.round(by), w: s.tw, h: s.th };
}
export const measure = (str, o = {}) => { const s = sprite(str, o); return { w: s.tw, h: s.th }; };

