# pixel-xray

Pixel-art x-ray "how it works" Shorts, drawn entirely in code. A chunky pixel-shaded 3D gadget sits on a dark navy set, its shell turns see-through to show the parts inside, and a game HUD across the top shows how slow the picture runs (REAL SPEED, SLOWING..., 32768x SLOWER, x2 FASTER!) next to a live counter that always matches what you see moving. No voiceover: the story is told in on-screen text (a striped title, numbered step banners, part labels, pop words) over an original chiptune with sound effects.

It's a free Claude Code skill. No paid APIs, no API keys, no stock footage, no voice models. Everything runs on your own computer: three.js builds the gadget, headless Chromium renders it, and ffmpeg makes the MP4.

![frames from the example video](docs/strip.jpg)

Demo: [docs/demo.mp4](docs/demo.mp4), a 540x960 preview of the example "How does a quartz watch keep time?" (35 s; the full render is 1080x1920 at 60 fps, with a pixel-exact 2160x3840 master). The facts in it and where they come from are in [examples/quartz-watch/sources.md](examples/quartz-watch/sources.md).

Demo Short: [How a quartz watch counts one second](https://youtube.com/shorts/5FJ5Y2aYipI) (public from December 11, 2026).

Write-up: https://haiderfarooq.dev/blog/pixel-xray-x-ray-how-it-works-shorts-in-code

## What you get

- A recipe that works for any gadget: build the object from parts, say which shell turns to glass, list the parts to label, write 3 step banners, and describe the slow-motion timeline. The skill does the rest.
- Pixel shading in 3D: every frame is rendered at 4x the pixel grid, box-averaged down to 270x480 pixels with a 1-pixel outline, then scaled up with nearest neighbour. Posterized 4-band lighting with dithered band edges, a fake chrome band for metal, a rim light, and an x-ray mode with a scan line that sweeps the shell into tinted glass.
- A parts kit: gears with pinions, coils, cans, two-pole magnets, button cells, boards, plates, screws, wires, straps, plus a tiled-wall room with a curtain.
- The HUD: a speed pill, a segmented meter, an LCD counter with dim leading zeros that rolls like an odometer while slowing down, all driven by one machine clock.
- Title and step banners with candy-striped caps and a numbered badge, red explanation pills, part labels with leader lines that follow the part, slanted pop words, dashed motion arcs, glows, travelling pulses, a gauge card and dust.
- An original 120 bpm chiptune, a tape-stop when the picture slows down, and effects for every pop, label, tick, scan and speed step, synthesized at render time (no samples), at about -14 LUFS.
- `check`: text inside the Shorts safe zone, no overlaps, every text on screen long enough to read (0.3 s a word, at least 1.2 s), the counter equal to the measured on-screen rate, no HUD jitter, identical frames on every render.
- 1080x1920 at 60 fps, an optional 2160x3840 master, and an SRT of the on-screen text.

## Install

```
git clone https://github.com/haiderfarooq3/pixel-xray ~/.claude/skills/pixel-xray
cd ~/.claude/skills/pixel-xray
npm install
npx playwright install chromium
```

You also need ffmpeg on your PATH. Check everything with:

```
node ~/.claude/skills/pixel-xray/bin/pixel-xray.mjs doctor
```

## Use

In Claude Code, ask for it: "make a pixel-xray short about how a computer mouse sees the desk". Or by hand:

```
PX="node ~/.claude/skills/pixel-xray/bin/pixel-xray.mjs"
$PX new pieces/mouse                      # a 16 s starter (or --from quartz-watch for the full example)
# edit pieces/mouse/piece.js, then:
$PX sheet pieces/mouse sheet.png --every 1.25 --cols 7
$PX check pieces/mouse
$PX export pieces/mouse mouse.mp4 --4k     # mouse.mp4 + mouse-4k.mp4 + mouse.srt
```

The speed timeline drives the parts and the HUD at the same time, so the number on screen can't drift from the motion:

```js
const XTAL = 32768; // checked: see sources.md
XR.animate((sim) => {                       // sim.phase(f): where something running at f Hz is in its cycle
  tineL.rotation.z = -Math.sin(Math.PI * 2 * sim.phase(XTAL)) * 0.08;
  secondHand.rotation.z = -sim.step() * Math.PI / 30;   // one step per machine second
});
XR.speed({
  rate: XTAL, label: ['WIGGLES', 'A SECOND'], digits: 5,
  segments: [
    { t0: 0, t1: 3.5, kind: 'hold', value: 1 },                     // REAL SPEED, counter 32768
    { t0: 3.5, t1: 4.5, kind: 'ramp', from: 1, to: XTAL },          // SLOWING...
    { t0: 4.5, t1: 13.5, kind: 'hold', value: XTAL },               // 32768x SLOWER, counter 1
    { t0: 13.5, t1: 19.5, kind: 'steps', from: XTAL, times: [13.5, 14.5 /* ... 15 steps */] }, // x2 FASTER!
  ],
});
XR.shot(4.5, 10.5, (S) => {
  S.banner({ n: 1, text: 'WHAT KEEPS THE BEAT?', sub: 'IT RINGS 32,768 TIMES A SECOND', subAt: 3.3 });
  S.xray('case', { at: 0.35, dur: 0.6 });   // the shell turns to glass behind a scan line
  S.label('xtal', 'QUARTZ CRYSTAL', { side: 'right', y: 0.7, at: 1.7, until: 3 });
  S.pop('BEND!', { x: 0.7, y: 0.46, at: 3.75, bounces: [4.25, 4.75, 5.25] });
});
```

See [SKILL.md](SKILL.md) for the whole kit, [references/look-breakdown.md](references/look-breakdown.md) for the look this style is built on, and [examples/quartz-watch/piece.js](examples/quartz-watch/piece.js) for a complete 35 s piece.

## Tested on

- Windows 11, NVIDIA GTX 1650 (ANGLE/D3D11), Node 24: the 35 s example renders its 2100 frames in 9 to 13 seconds with 3 workers, and the whole export (1080x1920 at 60 fps plus the 2160x3840 master) takes about 2 minutes. A contact sheet takes a few seconds, `check` about a minute.
- Software WebGL (SwiftShader) works too, just slower. `doctor` tells you which one you got.

## Windows notes

- Run the commands from PowerShell; no Git Bash or WSL needed. Paths with forward slashes work.
- ffmpeg: `winget install Gyan.FFmpeg`, then open a new terminal.
- Chromium is asked for the high-performance GPU (`--force_high_performance_gpu`), so laptops with two GPUs use the faster one.
- The 4K master uses x264's medium preset with a short lookahead and 4 threads, which keeps memory near 1.5 GB.

## Credits

- Fonts: Jersey 10 and Micro 5 by The Soft Type Project Authors, SIL Open Font License 1.1, bundled with their licence files in `engine/fonts/`.
- three.js (MIT), Playwright (Apache-2.0) and ffmpeg (LGPL/GPL builds), installed separately.
- Small helpers (seeded random, easing, the static server) come from my own MIT-licensed [pixel-spec](https://github.com/haiderfarooq3/pixel-spec).
- The example's facts: [examples/quartz-watch/sources.md](examples/quartz-watch/sources.md). No footage, frames, fonts or music from anyone else: every frame is built in code and the music is synthesized at render time.

## License

MIT. See [NOTICE.md](NOTICE.md).

Want one made for your product or channel instead? [Pick a style and say what it's for](https://haiderfarooq.dev/content?style=pixel-xray#start). Or ask for [a style of your own](https://haiderfarooq.dev/content?style=own#start), as finished videos or as a skill like this one.
