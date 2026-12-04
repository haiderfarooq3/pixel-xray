#!/usr/bin/env node
// pixel-xray renderer: stills, contact sheets, checks and the final export, all through headless Chromium
// (GPU when available). Frames are captured on the 540x960 UI grid and scaled up with nearest neighbour
// by ffmpeg, so the 1080x1920 video and the 2160x3840 master are both pixel-exact.
//   node tools/render.mjs still   <piece> <t1,t2,..> <out.png> [--scale 1]
//   node tools/render.mjs sheet   <piece> <out.png> [--every 1.5 | --times a,b,c] [--cols 6] [--ref ref.mp4]
//   node tools/render.mjs check   <piece>
//   node tools/render.mjs export  <piece> [out.mp4] [--fps 60] [--workers 3] [--4k] [--crf 16] [--keep-frames]
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from './server.mjs';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(SKILL, 'package.json'));
const { chromium } = require('playwright');
const GPU_ARGS = process.platform === 'win32' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu']
  : process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=vulkan', '--enable-features=Vulkan', '--enable-gpu', '--ignore-gpu-blocklist'];

const argv = process.argv.slice(2), cmd = argv[0];
const VALUED = new Set(['--scale', '--workers', '--every', '--times', '--cols', '--fps', '--crf', '--ref', '--preset']);
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const flag = (k) => argv.includes('--' + k);
const pos = []; for (let i = 0; i < argv.length; i++) { if (VALUED.has(argv[i])) { i++; continue; } if (!argv[i].startsWith('--')) pos.push(argv[i]); }
const PIECE_DIR = path.resolve(pos[1] || '.');
if (!fs.existsSync(path.join(PIECE_DIR, 'piece.json'))) { console.error(`no piece.json in ${PIECE_DIR}`); process.exit(2); }
const PIECE = JSON.parse(fs.readFileSync(path.join(PIECE_DIR, 'piece.json'), 'utf8'));
const FPS = Number(opt('fps', PIECE.fps || 60));

async function start() {
  const srv = await serve({ '/engine/': path.join(SKILL, 'engine'), '/three/': path.join(SKILL, 'node_modules', 'three'), '/piece/': PIECE_DIR });
  const browser = await chromium.launch({ args: flag('no-gpu') ? [] : GPU_ARGS });
  return { srv, browser, done: async () => { await browser.close(); await srv.close(); } };
}
async function open(E) {
  const page = await E.browser.newPage({ viewport: { width: 600, height: 1000 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/willReadFrequently|X3595|gradient instruction/.test(m.text())) console.log(`  [page ${m.type()}] ${m.text().slice(0, 300)}`); });
  page.on('pageerror', (e) => console.log('  [page error]', e.message));
  await page.goto(`http://127.0.0.1:${E.srv.port}/engine/page.html?export=1&fps=${FPS}`);
  await page.waitForFunction(() => window.READY || window.LOAD_ERROR, null, { timeout: 120000 });
  const err = await page.evaluate(() => window.LOAD_ERROR || null);
  if (err) throw new Error('page failed to load: ' + err);
  return page;
}
const gpuName = (page) => page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return 'none'; const e = gl.getExtension('WEBGL_debug_renderer_info'); return String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); });
const framePng = (page, t) => page.evaluate((tt) => { window.renderFrame(tt); return document.getElementById('c').toDataURL('image/png').split(',')[1]; }, t);
const ff = (args, o = {}) => spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args], { stdio: 'inherit', ...o });

if (cmd === 'still' || cmd === 'sheet') {
  const E = await start(); const page = await open(E);
  const meta = await page.evaluate(() => window.TIMELINE);
  console.log(`gpu: ${await gpuName(page)} | ${meta.duration.toFixed(2)}s @ ${FPS}fps, ${meta.shots.length} shots`);
  let times, outPng;
  if (cmd === 'still') { times = String(pos[2] || '1').split(',').map(Number); outPng = path.resolve(pos[3] || path.join(PIECE_DIR, 'still.png')); }
  else { outPng = path.resolve(pos[2] || path.join(PIECE_DIR, 'sheet.png')); times = opt('times') ? opt('times').split(',').map(Number) : (() => { const ev = Number(opt('every', '1.5')), a = []; for (let t = 0.2; t < meta.duration; t += ev) a.push(+t.toFixed(2)); return a; })(); }
  const scale = Number(opt('scale', cmd === 'still' ? '2' : '0.5')), cols = Number(opt('cols', cmd === 'still' ? String(times.length) : '6'));
  const b64 = await page.evaluate(async ([ts, sc, cols]) => {
    const src = document.getElementById('c'), w = Math.round(src.width * sc), h = Math.round(src.height * sc), pad = 6, rows = Math.ceil(ts.length / cols);
    const sheet = document.createElement('canvas'); sheet.width = cols * (w + pad) + pad; sheet.height = rows * (h + pad + 22) + pad; const x = sheet.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, sheet.width, sheet.height); x.font = '600 16px Arial'; x.fillStyle = '#222'; x.imageSmoothingEnabled = false;
    ts.forEach((t, i) => { const cx = pad + (i % cols) * (w + pad), cy = pad + Math.floor(i / cols) * (h + pad + 22); window.renderFrame(t); x.drawImage(src, cx, cy, w, h); x.fillText(`${t.toFixed(2)}s`, cx + 4, cy + h + 17); });
    return sheet.toDataURL('image/png').split(',')[1];
  }, [times, scale, cols]);
  fs.writeFileSync(outPng, Buffer.from(b64, 'base64')); console.log('wrote', outPng);
  await E.done();
  // optional: the same timestamps from a reference video, side by side (for look comparisons; never commit it)
  if (opt('ref')) {
    const refOut = outPng.replace(/\.png$/i, '-ref.png'), tmp = path.join(path.dirname(outPng), '_refframes'); fs.mkdirSync(tmp, { recursive: true });
    times.forEach((t, i) => ff(['-ss', String(t), '-i', opt('ref'), '-frames:v', '1', '-vf', `scale=${Math.round(540 * scale)}:${Math.round(960 * scale)}`, path.join(tmp, `r${String(i).padStart(3, '0')}.png`)]));
    ff(['-framerate', '1', '-i', path.join(tmp, 'r%03d.png'), '-vf', `tile=${cols}x${Math.ceil(times.length / cols)}:padding=6:margin=6:color=white`, '-frames:v', '1', refOut]);
    fs.rmSync(tmp, { recursive: true, force: true }); console.log('wrote', refOut);
  }
} else if (cmd === 'check') {
  const E = await start(); const page = await open(E);
  const meta = await page.evaluate(() => window.TIMELINE); const W = meta.width, H = meta.height, issues = [];
  console.log(`gpu: ${await gpuName(page)} | ${meta.duration.toFixed(2)}s @ ${FPS}fps, ${meta.shots.length} shots`);
  // 1. safe zone + overlaps (Shorts: keep clear of the top bar, the right-hand buttons and the bottom caption area)
  const safe = { x0: W * 0.025, x1: W * 0.975, xLow: W * 0.86, yLow: H * 0.45, y0: H * 0.085, y1: H * 0.8 };
  let n = 0;
  for (let t = 0.05; t < meta.duration; t += 0.1) {
    const boxes = await page.evaluate((tt) => window.textBoxes(tt), t); n++;
    for (const b of boxes) { const x1 = b.y + b.h > safe.yLow ? safe.xLow : safe.x1; if (b.x < safe.x0 || b.x + b.w > x1 || b.y < safe.y0 || b.y + b.h > safe.y1) issues.push(`${b.kind} "${b.text}" outside the safe zone (${t.toFixed(1)}s)`); }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i], b = boxes[j]; if (a.group && a.group === b.group) continue; if (a.hud && b.hud) continue; if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) issues.push(`${a.kind} "${a.text}" overlaps ${b.kind} "${b.text}" (${t.toFixed(1)}s)`); }
  }
  // 2. reading time: 0.3 s a word, at least 1.2 s on screen
  const spans = await page.evaluate(() => window.textSpans()); const slow = [];
  for (const s of spans) { const words = String(s.text).split(/\s+/).filter(Boolean).length, need = Math.max(1.2, 0.3 * words); if (s.t1 - s.t0 + 1e-3 < need) slow.push(`${s.kind} "${s.text}" on screen ${(s.t1 - s.t0).toFixed(2)}s, needs ${need.toFixed(1)}s`); }
  // 3. counter vs animation: the HUD number must equal the measured on-screen rate (rate / slow) whenever it holds still
  const probe = []; for (let t = 0.1; t < meta.duration - 0.1; t += 0.25) probe.push(+t.toFixed(3));
  const sync = await page.evaluate((ts) => window.syncProbe ? window.syncProbe(ts) : [], probe); let worst = 0, bad = [];
  for (const s of sync) { if (/SLOWING|SPEEDING/.test(s.label)) continue; const err = Math.abs(s.measured - s.shown) / Math.max(1, s.shown); if (err > 0.02 && s.shown >= 1) bad.push(`${s.t.toFixed(2)}s shows ${s.shown} but moves at ${s.measured.toFixed(2)}/s`); worst = Math.max(worst, err); }
  // 4. HUD jitter: the HUD pixels must not move between two frames with the same HUD state
  const jitter = await page.evaluate(() => { const a = [], c = document.getElementById('c'), x = c.getContext('2d'); const grab = (t) => { window.renderFrame(t); return x.getImageData(16, 100, 508, 34).data; }; const ts = window.TIMELINE.duration; const pairs = [[ts * 0.3, ts * 0.3 + 1 / 60], [ts * 0.6, ts * 0.6 + 1 / 60]]; for (const [t1, t2] of pairs) { const d1 = grab(t1), d2 = grab(t2); let diff = 0; for (let i = 0; i < d1.length; i += 4) if (Math.abs(d1[i] - d2[i]) + Math.abs(d1[i + 1] - d2[i + 1]) + Math.abs(d1[i + 2] - d2[i + 2]) > 30) diff++; a.push(diff); } return a; });
  // 5. determinism: the same frames in a fresh page must match
  const sig = (p, t) => p.evaluate((tt) => { window.renderFrame(tt); const c = document.getElementById('c'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0, h = 0; for (let i = 0; i < d.length; i += 4) { s += d[i] + d[i + 1] * 3 + d[i + 2] * 7; h = (h * 31 + d[i]) % 1000003; } return [s, h]; }, t);
  const pts = [0.5, meta.duration * 0.37, meta.duration * 0.71].map((t) => Math.min(meta.duration - 0.05, t)), h1 = []; for (const t of pts) h1.push(await sig(page, t));
  const page2 = await open(E), h2 = []; for (const t of [...pts].reverse()) h2.unshift(await sig(page2, t));
  const det = h1.every((a, i) => a[0] === h2[i][0] && a[1] === h2[i][1]);
  const uniq = [...new Set(issues)];
  console.log(`text placement: ${uniq.length ? 'FAIL' : 'PASS'} (${n} samples)`); for (const u of uniq.slice(0, 25)) console.log('  -', u); if (uniq.length > 25) console.log(`  ... ${uniq.length - 25} more`);
  console.log(`reading time: ${slow.length ? 'FAIL' : 'PASS'} (${spans.length} text items, 0.3 s a word, min 1.2 s)`); for (const s of slow) console.log('  -', s);
  console.log(`counter matches the motion: ${bad.length ? 'FAIL' : 'PASS'} (${sync.length} samples, worst error ${(worst * 100).toFixed(2)}%)`); for (const b of bad.slice(0, 10)) console.log('  -', b);
  console.log(`hud jitter: ${jitter.every((d) => d === 0) ? 'PASS' : 'CHECK'} (changed HUD pixels between neighbouring frames: ${jitter.join(', ')})`);
  console.log(`deterministic: ${det}`);
  await E.done();
  process.exit(uniq.length || slow.length || bad.length || !det ? 1 : 0);
} else if (cmd === 'export') {
  const outMp4 = pos[2] ? path.resolve(pos[2]) : null, workers = Number(opt('workers', '3')), K4 = flag('4k'), crf = Number(opt('crf', '16'));
  const RENDERS = path.join(PIECE_DIR, 'renders'), FR = path.join(PIECE_DIR, 'frames-cache');
  fs.mkdirSync(RENDERS, { recursive: true }); fs.rmSync(FR, { recursive: true, force: true }); fs.mkdirSync(FR, { recursive: true });
  const E = await start(); const first = await open(E);
  const meta = await first.evaluate(() => window.TIMELINE);
  console.log(`gpu: ${await gpuName(first)} | ${meta.frames} frames @ ${meta.fps}fps (${meta.duration.toFixed(2)}s), workers ${workers}`);
  const pages = [first]; for (let i = 1; i < workers; i++) pages.push(await open(E));
  const t0 = Date.now(), N = meta.frames, per = Math.ceil(N / workers); let done = 0;
  await Promise.all(pages.map(async (page, w) => {
    for (let i = w * per; i < Math.min(N, (w + 1) * per); i++) {
      const b64 = await framePng(page, i / meta.fps);
      fs.writeFileSync(path.join(FR, `f${String(i).padStart(5, '0')}.png`), Buffer.from(b64, 'base64'));
      if (++done % 240 === 0) console.log(`  ${done}/${N} frames, ${((Date.now() - t0) / done).toFixed(0)} ms/frame`);
    }
  }));
  console.log(`frames in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  const wav = path.join(RENDERS, 'audio.wav'), score = path.join(RENDERS, 'score.wav');
  const sb64 = flag('no-audio') ? null : await first.evaluate(async () => await window.renderAudioWav());
  const srt = await first.evaluate(() => window.captionsSrt());
  await E.done();
  const dur = (N / meta.fps).toFixed(3);
  const measure = (f) => { const m = spawnSync('ffmpeg', ['-nostats', '-i', f, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'], { encoding: 'utf8' }); const x = /I:\s+(-?[\d.]+) LUFS/.exec(m.stderr || ''); return x ? +x[1] : null; };
  if (sb64) {
    fs.writeFileSync(score, Buffer.from(sb64, 'base64'));
    ff(['-i', score, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000', '-t', dur, wav]);
    const I0 = measure(wav); if (I0 != null && Math.abs(I0 + 14) > 0.3) { const fixed = path.join(RENDERS, 'audio-trim.wav'); if (ff(['-i', wav, '-af', `volume=${(-14 - I0).toFixed(2)}dB,alimiter=limit=0.84:level=false`, '-ar', '48000', fixed]).status === 0) fs.renameSync(fixed, wav); }
  }
  const enc = (size, file, preset, extra) => ff(['-framerate', String(meta.fps), '-i', path.join(FR, 'f%05d.png'), ...(sb64 ? ['-i', wav, '-map', '0:v:0', '-map', '1:a:0', '-c:a', 'aac', '-b:a', '192k'] : []),
    '-vf', `scale=${size}:flags=neighbor`, '-c:v', 'libx264', '-preset', preset, '-tune', 'animation', '-crf', String(crf), '-x264-params', `aq-mode=3:aq-strength=0.9:deblock=-1,-1${extra}`, '-pix_fmt', 'yuv420p', '-r', String(meta.fps), '-frames:v', String(N), '-movflags', '+faststart', file]);
  const final = path.join(RENDERS, 'final-1080x1920.mp4');
  if (enc('1080:1920', final, opt('preset', 'slow'), '').status !== 0) { console.error('encode failed'); process.exit(1); }
  fs.writeFileSync(path.join(RENDERS, 'captions.srt'), srt);
  let master = null;
  if (K4) { master = path.join(RENDERS, 'master-2160x3840.mp4'); if (enc('2160:3840', master, 'medium', ':rc-lookahead=20:threads=4').status !== 0) { console.error('4K encode failed'); master = null; } }
  if (!flag('keep-frames')) fs.rmSync(FR, { recursive: true, force: true });
  const I = sb64 ? measure(final) : null;
  console.log(`wrote ${final} (${(fs.statSync(final).size / 1e6).toFixed(1)} MB${I != null ? `, ${I} LUFS` : ''})${master ? ` + ${master} (${(fs.statSync(master).size / 1e6).toFixed(1)} MB)` : ''} in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  if (outMp4) { fs.copyFileSync(final, outMp4); fs.copyFileSync(path.join(RENDERS, 'captions.srt'), outMp4.replace(/\.mp4$/i, '.srt')); if (master) fs.copyFileSync(master, outMp4.replace(/\.mp4$/i, '-4k.mp4')); console.log('->', outMp4); }
} else {
  console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 9).join('\n'));
}
