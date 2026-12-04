# Look breakdown: the pixel x-ray "how it works" Short

Our own notes on the style this skill copies the *look* of. The reference was a 32 s, 1080x1920, 60 fps
vertical video about a small motorized household gadget. No frames, text, logos, fonts, music or characters from it are
used anywhere in this repo; everything here is rebuilt from scratch in code. The reference file stays private.

## Overall
- No voice. The story is told only in on-screen text: a title, numbered step banners, part labels and
  short pop words. Upbeat chiptune-style music runs the whole time, with satisfying sound effects on every
  pop, click and change of speed.
- One object, one dark set. A chunky 3D object, rendered at low resolution and scaled up so every pixel is a
  visible square (about 4 screen pixels at 1080 wide), with posterized shading, dithered band edges and a dark
  outline. The set is dark navy: a tiled wall, a dark red curtain, a counter.
- The shell turns see-through (tinted glass with a bright rim) to show the parts inside, which keep their own
  colours: gold gears, coral lever, red and blue magnets, copper coils, yellow battery, blue circuit board.
- The camera never stops: slow orbits and push-ins, whip moves between steps, one wide pull-out for the
  "all together" shot, and the last shot loops back to the first.

## The HUD (top of frame, about 11-15% down, always on)
- Left: a speed pill. A coloured square icon (red at real speed, teal while slowing, blue in slow motion,
  gold for a speed-up) plus a cream text box: REAL SPEED -> SLOWING... -> 64x SLOWER -> 32x SLOWER ->
  x2 FASTER! (flashed for about half a second at each doubling) -> 16x / 8x / 4x / 2x SLOWER -> REAL SPEED.
- Middle: a segmented meter (7 cells under a coral lid). Lit cells = how close to real speed (log scale);
  the last cell is gold.
- Right: a counter box. Two-line small label (what is counted, per what) + a mint LCD with dark digits,
  dim leading zeros, and a small blue icon square. The number always equals the real rate divided by the
  slow-down, so what you see moving matches the number. While SLOWING... the digits roll like an odometer.

## Title and banners
- Title: two lines in a heavy retro serif, key words in red, inside a cream banner with a gold frame and
  candy-striped end caps (red / white / teal diagonal stripes). A small red pill hangs under it on two
  little strings with the hook number. Sparkles on the corners.
- Step banners: the same striped frame, one line, with a red numbered badge on the top-left corner
  (1, 2, 3), then an unnumbered ALL TOGETHER. They drop in from above with a little bounce.
- Banner text is a question or a short statement (3-4 words). Each stays up for the whole step.

## Labels and motion marks
- Part labels: small cream boxes with a coloured accent bar on the left (colour of the part) and dark
  pixel text, parked at the left or right edge; a thin light leader line runs to a small square marker
  on the part. The marker follows the part as the camera moves; the box stays put.
- Motion marks: thin dashed arcs with arrowheads (gold for turning, blue for swinging), a small cross at
  a pivot, soft glow blobs on the active part, white rings pulsing out of a switch or contact.
- Pop words: big slanted pixel words with a dark outline and a coloured drop shadow (LEFT, RIGHT, POP!,
  CLICK!, x2, REAL SPEED), popping in with an overshoot on the beat.
- A gauge card during the final speed-up: a cream card with a half-moon dial (green to red zones),
  log-spaced tick numbers, a needle, and a blue bar with an LCD value (the counted motion per second).

## Timing (32 s at 120 bpm: every change lands on a half-second beat)
| time | what happens |
| --- | --- |
| 0.0-1.1 | Title over an extreme close-up of the object at work (real speed, particles flying) |
| 1.1-2.9 | Whip out to the object on its stand; a part pops off and clicks back on (pop words) |
| 2.9-3.5 | SLOWING...: counter rolls down, meter drains, music pitch-dives (tape stop) |
| 3.5-5.5 | 64x SLOWER: the motion shown at 1 cycle per beat with LEFT / RIGHT pop words and a dashed arc |
| 5.5-12 | Step 1: shell goes see-through, push down the inside to the mechanism, 3 labels, arcs |
| 12-15.5 | x2 FASTER! flash, then Step 2 at 32x SLOWER: the motor, 3 labels |
| 15.5-20.5 | Step 3: power path (switch glow, battery, charging coil with dashed rings) |
| 21-23 | ALL TOGETHER: pull out to the whole object, 5 labels, a glow travels the power path |
| 23.5-28.5 | Speed-up finale: gauge card, x2 FASTER! every second back to REAL SPEED, pop word REAL SPEED |
| 28.5-32 | Shell turns solid, back to the opening close-up, the title drops in again (loop) |

## Sound (no voice)
- 120 bpm chip-style loop, about -14 LUFS, steady loudness.
- A pitch-dive "tape stop" on SLOWING..., a short silence, then the beat drops in on the downbeat.
- Rising sweeps on the x-ray reveals, pops on pop words, little dings on labels, clicks on switches,
  a whoosh on banner changes, a sparkle and crash on REAL SPEED.

## What pixel-xray does with it
- The same ingredients, rebuilt as a recipe for any gadget: a parts model, x-ray layers with a scan
  line, a parts list with labels, step banners, and a speed/counter HUD driven by one machine clock
  (`engine/kit/clock.js`), so the animation and the counter can never disagree.
- Our own palette, our own icons, OFL pixel fonts (Jersey 10, Micro 5, Press Start 2P), our own music.
- `pixel-xray check` enforces what the reference does by eye: text inside the Shorts safe zone, no
  overlaps, every text on screen long enough to read (0.3 s a word, at least 1.2 s), counter = motion,
  a HUD that never jitters, and identical frames on every render.

