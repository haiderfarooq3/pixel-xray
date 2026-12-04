# Notices

pixel-xray is MIT licensed (see LICENSE). It uses, but does not include, these open source projects:

- three.js (MIT), installed by `npm install`. The parts kit uses its `RoundedBoxGeometry` add-on.
- Playwright (Apache-2.0), installed by `npm install`, drives headless Chromium.
- ffmpeg (LGPL/GPL builds), installed separately, for scaling and encoding.

Bundled fonts, both under the SIL Open Font License 1.1 (https://openfontlicense.org), each with its license file in `engine/fonts/`:

- `Jersey10-Regular.ttf`: Jersey 10 by The Soft Type Project Authors (`Jersey10-OFL.txt`). Used for the HUD, banners, labels and pop words.
- `Micro5-Regular.ttf`: Micro 5 by The Soft Type Project Authors (`Micro5-OFL.txt`). Used for the small HUD and gauge labels.

Code from Haider Farooq's other skills (MIT):

- `tools/server.mjs` and parts of `engine/kit/core.js` (seeded random, easing, geometry cache, canvas textures) come from pixel-spec (https://github.com/haiderfarooq3/pixel-spec). The camera helpers in `engine/runtime.js` follow pixel-spec's design.

The look this style is built on is described in our own words in `references/look-breakdown.md`. No frames, text, logos, fonts or music from any other video are used: every frame is built in code, the gadget models are our own simple versions without brands, and the music is synthesized at render time. The example's facts come from the documents listed in `examples/quartz-watch/sources.md`.
