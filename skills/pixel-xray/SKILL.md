---
name: "pixel-xray"
description: "Make a pixel-art x-ray 'how it works' Short with no voiceover: a chunky pixel-shaded 3D gadget on a dark navy set, its shell turns see-through to show the parts, a game HUD (speed pill REAL SPEED -> SLOWING... -> 64x SLOWER -> x2 FASTER!, a segmented meter, a live counter that matches the slow motion), candy-striped title and numbered step banners, part labels with leader lines, dashed motion arcs, pop words, glows, a gauge card, and an original chiptune with sound effects. Free and local: three.js in headless Chromium, ffmpeg. 9:16 at 60 fps, plus a pixel-exact 4K master. Use when the user asks for a pixel x-ray / cutaway / see-through gadget explainer, a 'how does X work' Short without narration, a slow-motion inside-a-device video, or this pixel-xray style."
argument-hint: "[gadget] [what to explain]"
---

# pixel-xray

You make 25-40 s vertical Shorts that show how one gadget works from the inside, without a voice. The
gadget is built in code from simple parts, rendered as chunky pixel art, and its shell turns see-through
on cue. A game HUD across the top tells the viewer how slow the picture runs, and a counter shows the real
rate divided by that slow-down, so the number always matches what moves. The story is told in short
on-screen text: a title, 3 numbered steps, part labels, pop words. Music and sound effects are made in code.

Everything runs through `bin/pixel-xray.mjs` in this skill folder. Call it `PX="node <this skill dir>/bin/pixel-xray.mjs"`.
Pieces live in the user's project, e.g. `<project>/pieces/<name>/` (a `piece.json` + a `piece.js`).

## 0. Setup check
`$PX doctor` checks Node, ffmpeg, Playwright + Chromium, three.js, the fonts and whether WebGL runs on the GPU.
No Python, no voice models, no API keys.

## 1. Facts first
- Pick the one motion that explains the gadget (a crystal ringing, a motor turning, a lever swinging) and its
  real rate. That rate drives the HUD counter.
- Every number on screen needs a primary source (maker page or data sheet, service manual, patent, standard)
  plus a second reliable source. Write them in `sources.md` next to `piece.js`. If you can't verify a number,
  don't show it. Slow-motion factors are the video's own playback speeds, not facts.
- Plain words. 3-4 words per banner, one short sentence per explanation pill, 1-3 words per label. No brand
  names or logos on the object.

## 2. The recipe (`piece.js`)
`$PX new <piece-dir>` copies a 16 s starter; `--from quartz-watch` copies the full 35 s example. Read
`examples/quartz-watch/piece.js` before writing a new one. A piece has four parts:

1. **The object** (built once, never rebuilt per shot):
   - `XR.group(name, { parent, at })` and `XR.add(obj, { parent, name, at, rot, scale, outline: false })`.
     Named parts can be targeted by labels, x-ray, glows and arcs.
   - Parts kit `XR.parts`: `gear({ teeth, r, h, holes, pinion })`, `disc({ r, h, chamfer })` (cells, plates),
     `coil({ r, len, turns })`, `can({ r, len })`, `magnet({ r, h })` (red/blue halves), `block({ w, h, d, map })`,
     `plate(shape)`, `flatShape(points)` (hands, levers), `screw()`, `wire(points)`, `band(points)` (straps,
     ribbon cables), `lathe(profile)`, `extrude(shape, depth)`. Round parts spin around +Z, long parts run along +X.
   - Materials `XR.toon(colour, { metal, spec, rim, map, opacity, xray: 1 })`: a 4-band posterized ramp with
     dithered band edges on the pixel grid. `xray: 1` = always glass (front crystals, lenses).
   - Sets: `XR.set.room({ wall, curtain, y, z })` (tiled navy wall, curtain, counter), `XR.set.pedestal()`.
     Hide the set during close-ups inside the object.
2. **Motion from the machine clock**: `XR.animate((sim, t) => { ... })` runs every frame. Never animate from
   `t` directly: use `sim.phase(f)` (0..1 within the cycle of something that really runs at f Hz),
   `sim.wave(f)`, `sim.step()` (one step per machine second with a snap), `sim.since()`, `sim.blur(f)` (true when
   it is too fast to draw: show a blur instead) and `sim.rate(f)` (cycles per second on screen).
3. **The HUD clock**: `XR.speed({ rate, label: ['WIGGLES', 'A SECOND'], digits, icon, counterIcon, segments, sync })`.
   Segments: `{ t0, t1, kind: 'hold', value }` (value = how many times slower, 1 = real speed),
   `{ kind: 'ramp', from, to }` (SLOWING... with a rolling counter and a tape-stop in the music),
   `{ kind: 'steps', from, times: [...] }` (x2 FASTER! at each time). Pick slow-downs that divide the rate, so the
   counter shows whole numbers. `sync: { at, align }` nudges the stepping clock, while it is out of view, so
   ticks land on the beat once you are back at real speed. Icons: `clock`, `wave`, `bolt`, `gear`.
4. **Shots**: `XR.shot(t0, t1, (S) => { ... })`, times in seconds (120 bpm, so put changes on half seconds).
   Inside a shot, times are local seconds:
   - camera: `S.cam.keys([{ t, pos, look, fov }])`, `.orbit({ center, from, to, radius, height })`, `.move()`,
     `.set()`, `.fn(lt => ({ pos, look }))`; `S.blend(sec)` eases in from the previous shot. Orbit around the
     object instead of blending through it.
   - x-ray: `S.xray(part, { at, dur, axis: 'x'|'y'|'z' })` (a scan line sweeps across it), `S.solid(part, { at })`,
     `S.show / S.hide(part, { at })`.
   - text: `S.title({ lines: [[{ text, color }]], sub, at, until })`, `S.banner({ n, text, sub, subAt, at, until })`,
     `S.label(part, 'TEXT', { side: 'left'|'right', y, offset, accent, at, until })`,
     `S.pop('TICK!', { x, y, at, until, bounces: [...] })`, `S.gauge({ at, until, x, y, ticks })`.
   - marks: `S.arc(part, { radius, from, to, axis, offset, both })`, `S.path(points)`, `S.pulse(points, { at, dur })`
     (a glow dot travelling a path), `S.glow(part, { pulse })`, `S.ring(part)`, `S.emit(part, { pulse })`,
     `S.flashPart(part)`, `S.dust()`, `S.flash()`, `S.draw((ctx, lt, { sim }) => ...)`.
   - sound: banners, labels, pops, x-rays, pulses and the gauge add their own effects; add more with
     `S.sfx('click'|'tick'|'pop'|'ding'|'whoosh'|'thump'|'zap'|'scan'|'sparkle'|'crash'|'riser'|'step', at)`.
     Ticks and x2 steps come from the clock automatically. `piece.json` `music: { seed, prog, root }`
     picks the tune (`prog`: bright, bounce, tense).

A good structure (35 s): title on the object at real speed (2.5 s) -> pull back, a tick, SLOWING... (2 s) ->
1 WHAT ... ? (shell scans to glass, push in, 2 labels, the motion at 1 cycle per second) -> 2 ... (x2 FASTER!
steps with the gauge, back to REAL SPEED) -> 3 ... (the part that does the work) -> ALL TOGETHER (pull out,
5 labels, a pulse travels the power path) -> close the shell, back to the title (the loop point).

## 3. Look, check, fix
- `$PX sheet <piece> sheet.png --every 1.25 --cols 7` renders a contact sheet in seconds; `$PX still <piece> 5.2,9 out.png`
  shows frames at 2x. Look at every frame: subject cut by the edge, labels over the subject, text over text,
  a camera inside a part, empty frames. Add `--ref other.mp4` to put the same timestamps of a reference next
  to it (for your eyes only; never commit or publish a reference).
- `$PX check <piece>` must pass: text inside the Shorts safe zone (clear of the top bar, the right-hand buttons
  and the bottom fifth), no overlaps, every text on screen for at least 0.3 s a word and 1.2 s, the counter
  equal to the measured on-screen rate, no HUD jitter, identical frames on every render.

## 4. Export
`$PX export <piece> out.mp4 [--4k]` renders 540x960 frames (the UI grid; 3D pixels are 2x2 of it), scales
them up with nearest neighbour to 1080x1920 at 60 fps (H.264, slow preset, animation tune), writes the
audio at about -14 LUFS and `out.srt` from the on-screen text. `--4k` adds a 2160x3840 master
(medium preset, short lookahead, 4 threads, so x264 stays near 1.5 GB of RAM). The frame cache is deleted.
You can't hear the mix: say so and ask the user to listen once.

## 5. Deliver
Give the MP4 paths (and the 4K master), the sheet, the check output, `sources.md`, and the weakest shot.
Never upload or post anywhere without the user's go-ahead.

## Gotchas
- Build the whole object once; shots only move the camera, x-ray, hide/show and add 2D marks. State comes from
  `t` only, so any frame renders the same in any order (check verifies it).
- Use `core.RNG()` for anything random. Never `Math.random()` or clocks.
- The frame is narrow: keep labels in the left/right columns, the HUD owns the top 14%, banners sit at 17-27%,
  and the bottom 20% stays empty. Right-side labels below mid-frame stop at 0.84 of the width (the check knows).
- Glass needs depth behind it to read: give the inside parts strong colours (gold gears, copper coils, red/blue
  magnets, teal boards) and keep the shell a light tint.
- Fast real motion aliases at 60 fps. Above about 8 cycles a second on screen, draw a blur (`sim.blur`).
- Don't copy a channel's characters, logos, fonts, music or frames. The look here is a genre: pixel art, a
  game HUD, candy stripes, an x-ray shell.
