#!/usr/bin/env node
// pixel-xray: pixel-art x-ray "how it works" videos drawn in code. Free and local (three.js, Chromium, ffmpeg).
//   pixel-xray doctor                                    check Node, ffmpeg, Playwright + Chromium, three.js and WebGL
//   pixel-xray new <piece-dir> [--from quartz-watch]     copy the starter (or an example) into <piece-dir>
//   pixel-xray still <piece> <t1,t2,..> <out.png>         frames at those times, side by side (--scale 2)
//   pixel-xray sheet <piece> <out.png> [--every 1.5] [--ref ref.mp4]   a contact sheet (+ the same times from a reference)
//   pixel-xray check <piece>                              safe zone, overlaps, reading time, counter vs motion, HUD jitter, determinism
//   pixel-xray export <piece> [out.mp4] [--fps 60] [--4k] [--workers 3]
//                                                        1080x1920 MP4 (+ 2160x3840 master with --4k), -14 LUFS, captions.srt; frame cache deleted
import { spawnSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2), cmd = argv[0] || 'help', rest = argv.slice(1), WIN = process.platform === 'win32';
const opt = (k, d) => { const i = rest.indexOf('--' + k); return i >= 0 ? rest[i + 1] : d; };
const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
const node = (args) => { const r = spawnSync(process.execPath, args, { stdio: 'inherit' }); return r.status ?? 1; };

switch (cmd) {
  case 'doctor': {
    let ok = true; const line = (good, what, fix) => { console.log(`  ${good ? 'ok     ' : 'MISSING'} ${what}${good ? '' : `  ->  ${fix}`}`); if (!good) ok = false; };
    console.log(`pixel-xray doctor (${SKILL})`);
    line(+process.versions.node.split('.')[0] >= 18, `node ${process.versions.node}`, 'install Node 18+');
    line(spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0, 'ffmpeg', WIN ? 'winget install Gyan.FFmpeg' : 'brew install ffmpeg / apt install ffmpeg');
    const req = createRequire(path.join(SKILL, 'package.json'));
    let pw = null; try { pw = req('playwright'); } catch {}
    line(!!pw, 'playwright (skill)', `cd "${SKILL}" && npm install`);
    line(!!pw && exists(pw.chromium.executablePath()), 'chromium for playwright', `cd "${SKILL}" && npx playwright install chromium`);
    line(exists(path.join(SKILL, 'node_modules', 'three', 'build', 'three.module.js')), 'three.js (skill)', `cd "${SKILL}" && npm install`);
    for (const f of ['Jersey10-Regular.ttf', 'Micro5-Regular.ttf']) line(exists(path.join(SKILL, 'engine', 'fonts', f)), `font ${f}`, 'restore engine/fonts from the repo');
    if (pw && exists(pw.chromium.executablePath())) {
      const args = WIN ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] : process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=vulkan', '--enable-features=Vulkan', '--enable-gpu', '--ignore-gpu-blocklist'];
      const b = await pw.chromium.launch({ args }); const p = await b.newPage();
      const r = await p.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return 'none'; const e = gl.getExtension('WEBGL_debug_renderer_info'); return String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); });
      await b.close();
      const soft = /swiftshader|llvmpipe|software|none/i.test(r);
      console.log(`  ${soft ? 'slow   ' : 'ok     '} WebGL2: ${r}${soft ? '  (software rendering: correct, just slower)' : ''}`);
      if (r === 'none') ok = false;
    }
    console.log(ok ? 'all good' : 'fix the MISSING lines above'); process.exit(ok ? 0 : 1);
  }
  case 'new': {
    const dest = path.resolve(rest[0] || ''); if (!rest[0]) { console.error('usage: pixel-xray new <piece-dir> [--from quartz-watch]'); process.exit(2); }
    const from = opt('from') ? path.join(SKILL, 'examples', opt('from')) : path.join(SKILL, 'templates', 'starter');
    if (!exists(from)) { console.error(`no example "${opt('from')}" (have: ${fs.readdirSync(path.join(SKILL, 'examples')).join(', ')})`); process.exit(2); }
    if (exists(dest)) { console.error(`${dest} already exists`); process.exit(1); }
    fs.cpSync(from, dest, { recursive: true, filter: (s) => !/[\\/](renders|frames-cache)$/.test(s) });
    console.log(`new piece: ${dest} (from ${path.relative(SKILL, from)}). Next: edit piece.js, then: pixel-xray sheet ${rest[0]} sheet.png`); break;
  }
  case 'still': case 'sheet': case 'check': case 'export':
    process.exit(node([path.join(SKILL, 'tools', 'render.mjs'), cmd, ...rest]));
  default:
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 11).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
}

