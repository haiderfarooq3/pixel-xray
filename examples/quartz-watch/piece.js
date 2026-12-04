// How does a quartz watch keep time? A pixel-xray example: a 35 s, 60 fps Short, no voice.
// Every number on screen is checked against a maker document plus a second source (see sources.md):
//   32,768 vibrations a second (Epson; NXP app note AN2606; Wikipedia "Quartz clock")
//   halved 15 times = 1 pulse a second (Bulova Accutron Quartz 242 service manual; NXP AN2606)
//   each pulse turns the motor's magnet half a turn (patents EP0298189B1 and EP0380928; Witschi "Testing methods for electronic watches")
//   1.55 V silver oxide cell (Energizer 377/376 and Renata 377 data sheets)
// The slow-motion factors (32768x slower, x2 faster) are the video's own playback speeds, not facts.
const { THREE, parts: P, toon, set, core, PAL, DEG } = XR;
const { clamp, lerp, EASE, canvasTex } = core;
const B = XR.b; // beats -> seconds (120 bpm: 1 beat = 0.5 s)

XR.duration(35);
XR.look({ bgTop: '#2a3163', bgBot: '#0d1027', fog: [24, 70] });

// ============ the gadget ============
const watch = XR.group('watch');
const mesh = (g, m, at) => { const x = new THREE.Mesh(g, m); if (at) x.position.set(...at); return x; };

// case: steel shell (lathe) + lugs + crown. This is the part that turns see-through.
const caseG = new THREE.Group(), steel = toon('#c3cada', { metal: 0.6, spec: 0.6, rim: 0.5, glassA: 0.1, glass: '#8ea2e4' });
caseG.add(mesh(P.lathe([[0, -0.24], [0.8, -0.24], [0.92, -0.22], [0.99, -0.16], [1.03, -0.06], [1.04, 0.06], [1.02, 0.14], [0.97, 0.19], [0.9, 0.205], [0.86, 0.19], [0.86, 0.15]], 72), steel));
for (const sx of [-1, 1]) for (const sy of [-1, 1]) caseG.add(mesh(new THREE.BoxGeometry(0.2, 0.34, 0.22), steel, [sx * 0.42, sy * 0.97, -0.03]));
const crownTex = canvasTex('knurl', 8, 2, (x, w, h) => { for (let i = 0; i < w; i++) { x.fillStyle = i % 2 ? '#7c8496' : '#e8ecf4'; x.fillRect(i, 0, 1, h); } }, { repeat: [3, 1] });
const crown = mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.15, 16), toon('#c3cada', { map: crownTex, metal: 0.4 }), [1.1, 0, 0]); crown.rotation.z = Math.PI / 2; caseG.add(crown);
caseG.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 12), steel, [1.03, 0, 0])); caseG.children.at(-1).rotation.z = Math.PI / 2;
const backTex = canvasTex('caseback', 64, 64, (x, w, h) => { x.fillStyle = '#c3cada'; x.fillRect(0, 0, w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const d = Math.hypot(i - 31.5, j - 31.5); if ([12, 13, 21, 27].some((r) => Math.abs(d - r) < 0.6)) { x.fillStyle = d > 20 ? '#8b93a8' : '#9aa2b6'; x.fillRect(i, j, 1, 1); } } for (let a = 0; a < 6; a++) { const an = (a / 6) * Math.PI * 2; x.fillStyle = '#6f7790'; x.fillRect(Math.round(31.5 + Math.cos(an) * 29) - 1, Math.round(31.5 + Math.sin(an) * 29) - 1, 3, 3); } });
const back = mesh(new THREE.CircleGeometry(0.8, 64), toon('#c3cada', { map: backTex, metal: 0.45, spec: 0.5, rim: 0.3 }), [0, 0, -0.2405]); back.rotation.y = Math.PI; caseG.add(back);
XR.add(caseG, { parent: 'watch', name: 'case' });

// dial: cream face with pixel hour bars and minute dots (no logo, no brand)
const dialTex = canvasTex('dial', 96, 96, (x, w, h) => {
  const c = w / 2; x.fillStyle = '#f3ead2'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#e3d6b4'; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const d = Math.hypot(i - c + 0.5, j - c + 0.5); if (d > 44 && d < 46) x.fillRect(i, j, 1, 1); }
  for (let m = 0; m < 60; m++) { const a = (m / 60) * Math.PI * 2, r = 42; x.fillStyle = '#5a5e7a'; x.fillRect(Math.round(c + Math.sin(a) * r - 0.5), Math.round(c - Math.cos(a) * r - 0.5), 1, 1); }
  for (let hh = 0; hh < 12; hh++) { const a = (hh / 12) * Math.PI * 2, big = hh % 3 === 0; x.fillStyle = '#1d2140'; for (let r = big ? 31 : 34; r <= 40; r += 0.5) { const px = Math.round(c + Math.sin(a) * r - 1), py = Math.round(c - Math.cos(a) * r - 1); x.fillRect(px, py, big ? 3 : 2, big ? 3 : 2); } }
  x.fillStyle = '#e8453c'; x.fillRect(c - 1, 22, 2, 2);
});
XR.add(mesh(new THREE.CircleGeometry(0.86, 72), toon('#f3ead2', { map: dialTex, rim: 0, flat: 0.25 }), [0, 0, 0.075]), { parent: 'watch', name: 'dial' });
// hands: hour, minute, second (pivot groups at the centre)
const handG = (name, z) => { const g = new THREE.Group(); g.position.z = z; XR.add(g, { parent: 'watch', name }); return g; };
const hourG = handG('hour', 0.088), minG = handG('minute', 0.1), secG = handG('second', 0.114);
XR.add(P.flatShape([[-0.04, -0.09], [0.04, -0.09], [0.035, 0.4], [0, 0.47], [-0.035, 0.4]], { h: 0.012, color: '#1d2140' }), { parent: hourG });
XR.add(P.flatShape([[-0.016, 0.06], [0.016, 0.06], [0.014, 0.36], [-0.014, 0.36]], { h: 0.014, color: '#f6ecd0' }), { parent: hourG });
XR.add(P.flatShape([[-0.03, -0.11], [0.03, -0.11], [0.024, 0.66], [0, 0.72], [-0.024, 0.66]], { h: 0.012, color: '#1d2140' }), { parent: minG });
XR.add(P.flatShape([[-0.012, 0.08], [0.012, 0.08], [0.01, 0.6], [-0.01, 0.6]], { h: 0.014, color: '#f6ecd0' }), { parent: minG });
XR.add(P.flatShape([[-0.009, -0.2], [0.009, -0.2], [0.007, 0.78], [-0.007, 0.78]], { h: 0.008, color: '#e8453c' }), { parent: secG });
XR.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.012, 20), toon('#e8453c'), [0, -0.14, 0]), { parent: secG }); secG.children.at(-1).rotation.x = Math.PI / 2;
XR.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 20), toon('#e8453c', { spec: 0.5 })), { parent: secG }); secG.children.at(-1).rotation.x = Math.PI / 2;
// front glass: always see-through, with a bright rim
XR.add(mesh(P.lathe([[0, 0.198], [0.55, 0.194], [0.87, 0.18]], 64), toon('#d8e6ff', { xray: 1, glassA: 0.05, rimA: 0.45 })), { parent: 'watch', name: 'glass' });

// movement (the back of the plate faces -Z; seen from behind, +X is on screen left)
const plate = P.disc({ r: 0.84, h: 0.05, color: '#2b2f5a', metal: 0, spec: 0, chamfer: 0.3 }); plate.children[0].material = toon('#2b2f5a', { light: '#383e72', shade: '#22264b', deep: '#1a1d3c', rim: 0.25 });
XR.add(plate, { parent: 'watch', name: 'plate', at: [0, 0, 0.03] });
// the cell (silver oxide button cell)
const cell = P.disc({ r: 0.28, h: 0.1, color: '#d5d9e2', metal: 0.65, spec: 0.6, chamfer: 0.25 });
cell.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.004, 40), toon('#eef1f6', { metal: 0.3 }), [0, 0, -0.051])); cell.children.at(-1).rotation.x = Math.PI / 2;
XR.add(cell, { parent: 'watch', name: 'cell', at: [-0.42, -0.36, -0.05] });
// circuit board with gold traces
const traceTex = canvasTex('traces', 48, 18, (x, w, h) => { x.fillStyle = '#1f6f68'; x.fillRect(0, 0, w, h); x.fillStyle = '#e3b64a'; for (const [a, b, c, d] of [[2, 4, 20, 1], [20, 4, 1, 6], [20, 10, 18, 1], [6, 13, 30, 1], [36, 6, 1, 8], [38, 3, 8, 1], [4, 8, 10, 1], [44, 9, 3, 1]]) x.fillRect(a, b, c, d); x.fillStyle = '#7fd6bf'; x.fillRect(1, 1, w - 2, 1); });
XR.add(P.block({ w: 0.95, h: 0.34, d: 0.02, color: '#1f6f68', map: traceTex, r: 0.06, rim: 0.3 }), { parent: 'watch', name: 'board', at: [0.05, 0.47, -0.01] });
// chip: black epoxy block; inside, a die with 15 halving stages
XR.add(P.block({ w: 0.2, h: 0.2, d: 0.05, color: '#23232f', r: 0.035, rim: 0.4 }), { parent: 'watch', name: 'chip', at: [0.18, 0.5, -0.045] });
XR.add(P.block({ w: 0.15, h: 0.15, d: 0.008, color: '#c9a03c', r: 0.01, metal: 0.6 }), { parent: 'watch', name: 'dieFrame', at: [0.18, 0.5, -0.04] });
XR.add(P.block({ w: 0.13, h: 0.13, d: 0.01, color: '#39406a', r: 0.008 }), { parent: 'watch', name: 'die', at: [0.18, 0.5, -0.045] });
const CELLS = [];
for (let k = 0; k < 15; k++) { // 5 x 3, snaking so the chain reads left to right, row by row
  const row = Math.floor(k / 5), col = row % 2 ? 4 - (k % 5) : k % 5;
  const c = mesh(new THREE.BoxGeometry(0.018, 0.018, 0.012), toon('#2a2f4a', { emissive: '#ffe066', rim: 0.2 }), [0.18 + (col - 2) * 0.024, 0.5 + (1 - row) * 0.034, -0.053]);
  XR.add(c, { parent: 'watch', name: `cell${k + 1}` }); CELLS.push(c);
}
// crystal: a steel can; inside, a quartz tuning fork with gold electrodes
XR.add(P.can({ r: 0.05, len: 0.32 }), { parent: 'watch', name: 'xtal', at: [-0.28, 0.52, -0.072] });
const fork = XR.group('fork', { parent: 'watch', at: [-0.3, 0.52, -0.072] });
const quartz = '#efe6ff';
XR.add(mesh(new THREE.BoxGeometry(0.05, 0.05, 0.012), toon(quartz, { rim: 0.4 })), { parent: fork, at: [-0.085, 0, 0] });
const tines = [];
for (const sy of [-1, 1]) {
  const piv = new THREE.Group(); piv.position.set(-0.062, sy * 0.013, 0); fork.add(piv);
  const tine = mesh(new THREE.BoxGeometry(0.17, 0.014, 0.01), toon(quartz, { rim: 0.5 }), [0.085, 0, 0]); piv.add(tine);
  tine.add(mesh(new THREE.BoxGeometry(0.12, 0.007, 0.012), toon('#f2c14e', { metal: 0.5 }), [-0.01, 0, 0]));
  XR.add(piv, { parent: fork, name: `tine${sy}` }); tines.push(piv);
}
// ghost tines for the blur when the fork is too fast to draw
const ghosts = [];
for (const sy of [-1, 1]) for (const s of [-1, 1]) { const piv = new THREE.Group(); piv.position.set(-0.062, sy * 0.013, 0); piv.add(mesh(new THREE.BoxGeometry(0.17, 0.014, 0.01), toon(quartz, { opacity: 0.35 }), [0.085, 0, 0])); piv.rotation.z = s * 5 * DEG; XR.add(piv, { parent: fork, outline: false }); piv.visible = false; ghosts.push(piv); }
// motor: coil on an iron stator, a two-pole magnet in the stator hole
XR.add(P.coil({ r: 0.06, len: 0.5, turns: 22 }), { parent: 'watch', name: 'coil', at: [0.2, -0.6, -0.09] });
const statorShape = new THREE.Shape(); [[-0.12, -0.67], [0.52, -0.67], [0.6, -0.6], [0.61, -0.3], [0.55, -0.12], [0.35, -0.12], [0.29, -0.28], [0.37, -0.54], [-0.12, -0.54]].forEach(([x, y], i) => (i ? statorShape.lineTo(x, y) : statorShape.moveTo(x, y)));
{ const h = new THREE.Path(); h.absarc(0.45, -0.25, 0.085, 0, Math.PI * 2, true); statorShape.holes.push(h); }
XR.add(P.plate(statorShape, { h: 0.02, color: '#9aa3b5' }), { parent: 'watch', name: 'stator', at: [0, 0, -0.015] });
const rotor = XR.group('rotor', { parent: 'watch', at: [0.45, -0.25, -0.03] });
XR.add(P.magnet({ r: 0.072, h: 0.05 }), { parent: rotor, name: 'magnet' });
XR.add(P.gear({ teeth: 8, r: 0.045, h: 0.02, color: '#c9ced8', hub: false, metal: 0.7 }), { parent: rotor, at: [0, 0, -0.035] });
// gear train: rotor pinion -> intermediate wheel -> seconds wheel (centre), plus a third wheel
const W1 = XR.add(P.gear({ teeth: 40, r: 0.2, h: 0.018, holes: 4, pinion: { teeth: 8, r: 0.05, z: 0.035 } }), { parent: 'watch', name: 'wheel1', at: [0.281, -0.073, -0.065] });
const W2 = XR.add(P.gear({ teeth: 48, r: 0.24, h: 0.018, holes: 5, color: '#f1c24a' }), { parent: 'watch', name: 'wheel2', at: [0, 0, -0.03] });
const W3 = XR.add(P.gear({ teeth: 30, r: 0.14, h: 0.018, holes: 3, color: '#e9a23b' }), { parent: 'watch', name: 'wheel3', at: [-0.33, 0.2, -0.045] });
for (const at of [[0.62, 0.32, -0.02], [-0.64, 0.28, -0.02], [-0.08, -0.62, -0.02]]) XR.add(P.screw({ r: 0.04, h: 0.03 }), { parent: 'watch', at });
// gold wires: cell -> board, board -> coil
XR.add(P.wire([[-0.3, -0.12, -0.1], [-0.2, 0.08, -0.06], [-0.12, 0.3, -0.03]], { r: 0.01 }), { parent: 'watch', name: 'wireA' });
XR.add(P.wire([[0.42, 0.33, -0.03], [0.62, 0.05, -0.05], [0.66, -0.45, -0.08], [0.47, -0.6, -0.1]], { r: 0.01 }), { parent: 'watch', name: 'wireB' });

// the set: room, a cushion and the strap (hidden while we look inside)
XR.add(set.room({ y: -1.25, z: -2.6, wall: '#2d3566', curtain: '#8a2a3f', curtainX: -2.4 }), { name: 'room', outline: true, shareId: false });
const pillow = new THREE.Mesh(new THREE.CapsuleGeometry(0.95, 1.1, 8, 28), toon('#3b3570', { rim: 0.5 })); pillow.rotation.z = Math.PI / 2;
XR.add(pillow, { name: 'pillow', at: [0, -0.3, -1.25] });
const strapTop = [[0, 1.08, -0.06], [0, 1.2, -0.16], [0, 1.27, -0.36], [0, 1.24, -0.62], [0, 1.12, -0.9], [0, 0.95, -1.15]];
const strapBot = [[0, -1.08, -0.06], [0, -1.2, -0.16], [0, -1.26, -0.3], [0, -1.27, -0.5]];
XR.add(P.band(strapTop, { w: 0.62, h: 0.07, color: '#a8643a' }), { parent: 'watch', name: 'strapTop' });
XR.add(P.band(strapBot, { w: 0.62, h: 0.07, color: '#a8643a' }), { parent: 'watch', name: 'strapBot' });

// ============ motion: everything moves from the machine clock ============
// the fork rings at 32,768 Hz; the motor steps once per machine second; the train turns the hands
const XTAL = 32768;
const forkPhase0 = { v: null };
XR.animate((sim, t) => {
  // hands: 10:09:30 at the start, the second hand steps once per machine second
  const st = sim.step(0.05);
  secG.rotation.z = -(30 + st) * 6 * DEG;
  minG.rotation.z = -(9.5 + sim.motor / 60) * 6 * DEG;
  hourG.rotation.z = -(10 + (9.5 + sim.motor / 60) / 60) * 30 * DEG;
  // motor: half a turn per step; the train: 5x then 6x down to the seconds wheel (30 rotor half-turns... = one minute)
  rotor.rotation.z = -st * Math.PI;
  W1.rotation.z = (st * Math.PI) / 5;
  W2.rotation.z = -(st * Math.PI) / 30;
  W3.rotation.z = (st * Math.PI) / 30 * (0.24 / 0.14);
  // coil + stator light up for a moment on each pulse (alternating colour)
  const since = sim.since(), on = sim.slow < 8 ? Math.max(0, 1 - since * sim.slow / 0.28) : 0;
  for (const m of [XR.part('coil')]) m.traverse((x) => { if (x.isMesh && x.material.uniforms) { x.material.uniforms.uEmit.value = Math.max(x.material.uniforms.uEmit.value, on * 0.55); x.material.uniforms.uEmisCol.value.set('#ffd27a'); } });
  XR.part('stator').traverse((x) => { if (x.isMesh) { x.material.uniforms.uEmit.value = on * 0.5; x.material.uniforms.uEmisCol.value.set(sim.stepIndex() % 2 ? '#ff6b6b' : '#6aa8ff'); } });
  // quartz fork: bends in and out; when it is too fast to see, draw a blur instead
  if (forkPhase0.v === null) forkPhase0.v = XR.sim(4.5).phase(XTAL); // so the slow-motion peaks land on the beat
  const blur = sim.blur(XTAL, 6), ph = sim.phase(XTAL) - forkPhase0.v, amp = 4.5 * DEG;
  tines[0].rotation.z = blur ? 0 : -Math.sin(Math.PI * 2 * ph) * amp;
  tines[1].rotation.z = blur ? 0 : Math.sin(Math.PI * 2 * ph) * amp;
  for (const g of ghosts) g.visible = blur;
  // divider: stage k is a square wave at 32768 / 2^k Hz; too fast to see = half lit
  CELLS.forEach((c, i) => { const f = XTAL / 2 ** (i + 1), fast = sim.rate(f) > 8, on2 = Math.floor(2 * f * sim.tau) % 2 === 1; c.material.uniforms.uEmit.value = fast ? 0.45 + 0.1 * (Math.floor(t * 30 + i) % 2) : on2 ? 0.95 : 0; });
});

// ============ speed + counter HUD ============
const STEPS = [13.5, 14.5, 15.5, 16.0, 16.5, 17.0, 17.5, 17.75, 18.0, 18.25, 18.5, 18.75, 19.0, 19.25, 19.5]; // 15 x2 steps
XR.speed({
  rate: XTAL, label: ['WIGGLES', 'A SECOND'], digits: 5, icon: 'clock', counterIcon: 'wave',
  segments: [
    { t0: 0, t1: 3.5, kind: 'hold', value: 1 },
    { t0: 3.5, t1: 4.5, kind: 'ramp', from: 1, to: XTAL, ease: 'inOut' },
    { t0: 4.5, t1: 13.5, kind: 'hold', value: XTAL },
    { t0: 13.5, t1: 19.5, kind: 'steps', from: XTAL, times: STEPS },
    { t0: 19.5, t1: 35, kind: 'hold', value: 1 },
  ],
  sync: { at: 6.0, align: 20.0 }, // ticks land on the beat once we are back at real speed
});

// ============ shots ============
const RED = PAL.red, INK = PAL.ink;
const FRONT = { pos: [1.0, 0.35, 8.6], look: [0.05, 0.92, 0], fov: 30 };
const BACK = (x, y, d) => ({ pos: [x, y, -d], look: [x, y, -0.05] });
const V3 = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
const ORB = (deg, r, y, c = [0, 0.15, 0]) => [c[0] + Math.sin(deg * DEG) * r, y, c[2] + Math.cos(deg * DEG) * r];
const SETVIS = (S, on, at = 0) => { for (const n of ['room', 'pillow', 'strapTop', 'strapBot', 'dial', 'hour', 'minute', 'second', 'glass']) (on ? S.show : S.hide)(n, { at }); };

// A: title on the watch face, real speed
XR.shot(0, 2.5, (S) => {
  S.cam.keys([{ t: 0, ...FRONT }, { t: 2.5, pos: [0.55, 0.3, 7.6], look: [0.03, 0.9, 0], fov: 30 }]);
  S.title({ lines: [[{ text: 'HOW DOES A' }, { text: 'QUARTZ', color: RED }], [{ text: 'WATCH', color: RED }, { text: 'KEEP TIME?' }]], sub: '32,768 WIGGLES EVERY SECOND', at: -0.4, until: 2.4, sfx: false });
  S.dust({ n: 30, seed: 'title', area: [0, 300, 540, 900], vy: -10 });
  S.ring('second', { offset: [0, 0.72, 0], at: 0.98, until: 1.5, period: 0.5, count: 1, r: 26 });
  S.ring('second', { offset: [0, 0.72, 0], at: 1.98, until: 2.5, period: 0.5, count: 1, r: 26 });
});
// B: pull back to the room; tick; then SLOWING...
XR.shot(2.5, 4.5, (S) => {
  S.blend(0.45, 'out');
  S.cam.fn((lt) => { // wide on the front, then orbit round to the back while it slows down
    if (lt < 1.0) { const k = EASE.inOut(lt / 1.0); return { pos: V3([2.4, 1.3, 11.0], [1.01, 0.55, 6.37], k), look: V3([0, 0.5, -0.4], [0, 0.15, 0], k) }; }
    const k = EASE.inOut((lt - 1.0) / 1.0); return { pos: ORB(lerp(9, 180, k), lerp(6.45, 7.4, k), lerp(0.55, 0.35, k)), look: [0, 0.15, 0] };
  });
  S.flash({ at: 1.0, dur: 0.18, amount: 0.6 }); for (const n of ['room', 'pillow', 'strapTop', 'strapBot']) S.hide(n, { at: 1.02 });
  S.sfx('whoosh', 0);
  S.pop('TICK!', { x: 0.7, y: 0.36, at: 0.5, until: 1.75, size: 50, shadow: PAL.blue });
  S.ring('second', { offset: [0, 0.72, 0], at: 0.48, until: 1.0, period: 0.5, count: 1, r: 22 });
  S.dust({ n: 24, seed: 'room', area: [0, 300, 540, 900], vy: -6 });
});
// C: step 1, the crystal
XR.shot(4.5, 10.5, (S) => {
  SETVIS(S, false, 0);
  S.cam.keys([
    { t: 0, pos: [0.1, 0.35, -7.4], look: [0, 0.15, 0], fov: 30 },
    { t: 1.1, pos: [0.05, 0.3, -6.6], look: [0, 0.18, 0], fov: 30 },
    { t: 2.0, pos: [-0.4, 0.3, -1.9], look: [-0.26, 0.45, -0.07], fov: 30 },
    { t: 3.2, pos: [-0.33, 0.36, -1.25], look: [-0.27, 0.47, -0.07], fov: 30 },
    { t: 6.0, pos: [-0.22, 0.36, -1.12], look: [-0.27, 0.47, -0.07], fov: 30 },
  ]);
  S.blend(0.5, 'inOut');
  S.banner({ n: 1, text: 'WHAT KEEPS THE BEAT?', at: 0.2, until: 5.9, sub: 'IT RINGS 32,768 TIMES A SECOND', subAt: 3.3 });
  S.xray('case', { at: 0.35, dur: 0.6, axis: 'y' });
  S.label('xtal', 'QUARTZ CRYSTAL', { side: 'right', y: 0.7, at: 1.7, until: 3.0, offset: [0.05, 0, -0.05], accent: PAL.teal });
  S.xray('xtal', { at: 2.3, dur: 0.5, axis: 'x' });
  S.label('fork', 'TINY QUARTZ FORK', { side: 'left', y: 0.72, at: 3.0, until: 5.9, offset: [0.07, -0.02, 0], accent: '#c7a6ff', note: 2 });
  S.pop('BEND!', { x: 0.7, y: 0.46, at: 3.75, until: 5.95, bounces: [4.25, 4.75, 5.25, 5.75], size: 50, shadow: PAL.blue });
  S.arc('fork', { offset: [0.11, 0.035, 0], axis: [0, 0, 1], radius: 0.03, from: -70, to: 70, both: true, at: 3.4, until: 5.9, color: PAL.gold });
  S.arc('fork', { offset: [0.11, -0.035, 0], axis: [0, 0, 1], radius: 0.03, from: 110, to: 250, both: true, at: 3.4, until: 5.9, color: PAL.gold });
  S.glow('fork', { offset: [-0.06, 0, 0], at: 3.0, until: 5.9, r: 60, pulse: 2, rgb: '200,170,255', a: 0.45 });
});
// D: step 2, the chip halves the beat 15 times (x2 faster per halving) until real speed
XR.shot(10.5, 21.0, (S) => {
  S.cam.keys([
    { t: 0, pos: [-0.12, 0.5, -0.95], look: [0.02, 0.5, -0.05], fov: 30 },
    { t: 1.0, pos: [0.2, 0.42, -0.7], look: [0.18, 0.52, -0.05], fov: 30 },
    { t: 3.0, pos: [0.2, 0.4, -0.6], look: [0.18, 0.53, -0.05], fov: 30 },
    { t: 10.5, pos: [0.17, 0.41, -0.52], look: [0.18, 0.53, -0.05], fov: 30 },
  ]);
  S.blend(0.6, 'inOut');
  S.banner({ n: 2, text: 'HOW DOES IT COUNT?', at: 0.2, until: 3.0, sub: 'IT HALVES THE BEAT 15 TIMES', subAt: 0.8 });
  S.label('chip', 'CHIP', { side: 'left', y: 0.72, at: 0.8, until: 2.2, offset: [0.085, -0.085, -0.03], accent: PAL.gold }); // seen from behind, +X is on the left
  S.xray('chip', { at: 1.0, dur: 0.5, axis: 'x' });
  S.gauge({ at: 3.05, until: 10.4, x: 0.035, y: 0.165, ticks: [{ at: 0, text: '1' }, { at: 0.2 }, { at: 0.4 }, { at: 0.6 }, { at: 0.8 }, { at: 1, text: '32768' }] });
  // ring on the stage that blinks once a second right now (after k halvings, stage k)
  S.draw((x, lt, { sim }) => {
    const k = Math.round(Math.log2(32768 / sim.slow)); if (k < 1 || k > 15) return;
    const p = XR.project(CELLS[k - 1]); const pulse = Math.floor(lt * 4) % 2;
    XR.hud.circle(x, p.x, p.y, 20 + pulse * 2, PAL.cream, 2);
  }, { at: 3.0, until: 10.5 });
  S.pop('REAL SPEED!', { x: 0.52, y: 0.5, at: 9.0, until: 10.45, size: 60, shadow: PAL.red });
  S.flash({ at: 9.0, dur: 0.25, amount: 0.7 }); S.sfx('crash', 9.0); S.sfx('sparkle', 9.05);
  S.label('cell15', '1 PULSE A SECOND', { side: 'right', y: 0.7, at: 9.1, until: 10.45, offset: [0, 0, -0.01], accent: PAL.red, note: 4 });
});
// E: step 3, the motor
XR.shot(21.0, 27.5, (S) => {
  S.cam.keys([
    { t: 0, pos: [0.3, 0.1, -3.9], look: [0.3, -0.1, -0.05], fov: 30 },
    { t: 1.2, pos: [0.38, -0.5, -3.3], look: [0.3, -0.24, -0.05], fov: 30 },
    { t: 3.8, pos: [0.46, -0.46, -3.1], look: [0.3, -0.24, -0.05], fov: 30 },
    { t: 4.8, pos: [0.25, -0.2, -3.2], look: [0.2, 0.02, -0.05], fov: 30 },
    { t: 6.5, pos: [0.14, -0.18, -3.0], look: [0.18, 0.02, -0.05], fov: 30 },
  ]);
  S.blend(0.6, 'inOut');
  S.banner({ n: 3, text: 'WHAT MOVES THE HANDS?', at: 0.2, until: 3.4, sub: 'EACH PULSE FLIPS A MAGNET HALF A TURN', subAt: 0.8 });
  S.label('coil', 'COIL', { side: 'right', y: 0.74, at: 1.3, until: 3.4, offset: [-0.1, 0, -0.06], accent: '#e8894b' });
  S.label('magnet', 'MAGNET', { side: 'left', y: 0.4, at: 1.8, until: 4.4, offset: [0.03, 0.03, -0.03], accent: PAL.red, note: 2 });
  S.arc('rotor', { radius: 0.11, from: 200, to: 20, at: 1.8, until: 4.4, color: PAL.gold, spin: 0 });
  S.label('wheel1', 'GEARS', { side: 'left', y: 0.62, at: 4.4, until: 6.45, offset: [0.12, 0.1, -0.01], accent: PAL.gold, note: 4 });
  S.arc('wheel1', { radius: 0.24, from: 30, to: 150, at: 4.6, until: 6.45, color: PAL.gold });
  S.pop('TICK!', { x: 0.72, y: 0.52, at: 1.0, until: 4.3, bounces: [2.0, 3.0, 4.0], size: 60, shadow: PAL.blue });
  for (let k = 0; k < 6; k++) S.pulse(['chip', [0.42, 0.33, -0.03], [0.62, 0.05, -0.05], [0.66, -0.45, -0.08], [0.47, -0.6, -0.1]], { at: k - 0.3 + (k === 0 ? 0.3 : 0), dur: 0.3 });
});
// F: all together
XR.shot(27.5, 32.0, (S) => {
  S.cam.keys([{ t: 0, pos: [0.9, 0.4, -6.4], look: [0, -0.05, 0], fov: 30 }, { t: 4.5, pos: [2.9, 1.5, -6.6], look: [0.05, -0.05, 0], fov: 30 }]);
  S.blend(0.7, 'inOut');
  S.banner({ text: 'ALL TOGETHER', at: 0.2, until: 4.4 });
  S.label('cell', '1.55 V CELL', { side: 'right', y: 0.66, at: 0.7, until: 4.4, offset: [0, 0, -0.06], accent: '#d5d9e2' });
  S.label('xtal', 'CRYSTAL', { side: 'right', y: 0.36, at: 1.0, until: 4.4, accent: PAL.teal, note: 1 });
  S.label('chip', 'CHIP', { side: 'left', y: 0.36, at: 1.3, until: 4.4, offset: [0, 0, -0.03], accent: PAL.gold, note: 2 });
  S.label('coil', 'COIL', { side: 'left', y: 0.7, at: 1.6, until: 4.4, offset: [0, 0, -0.06], accent: '#e8894b', note: 3 });
  S.label('wheel2', 'GEARS', { side: 'left', y: 0.53, at: 1.9, until: 4.4, offset: [0.1, 0.1, -0.01], accent: PAL.gold, note: 4 });
  for (let k = 0; k < 4; k++) S.pulse(['cell', [-0.2, 0.08, -0.06], 'chip', 'xtal', 'chip', [0.62, 0.05, -0.05], [0.66, -0.45, -0.08], 'coil'], { at: 0.5 + k, dur: 0.95, r: 22 });
});
// G: close the case (still from behind), then cut to the face and the title again (the loop point)
XR.shot(32.0, 32.8, (S) => {
  S.cam.keys([{ t: 0, pos: [2.9, 1.5, -6.6], look: [0.05, -0.05, 0], fov: 30 }, { t: 0.8, pos: [3.3, 1.7, -6.9], look: [0.05, -0.05, 0], fov: 30 }]);
  S.solid('case', { at: 0, dur: 0.3 }); S.solid(['xtal', 'chip'], { at: 0 });
  S.sfx('click', 0.3);
});
XR.shot(32.8, 35.0, (S) => {
  SETVIS(S, true, 0);
  S.cam.keys([{ t: 0, pos: [1.7, 0.6, 10.6], look: [0.05, 0.9, 0], fov: 30 }, { t: 2.2, ...FRONT }]);
  S.flash({ at: 0, dur: 0.2, amount: 0.65 }); S.sfx('whoosh', 0);
  S.title({ lines: [[{ text: 'HOW DOES A' }, { text: 'QUARTZ', color: RED }], [{ text: 'WATCH', color: RED }, { text: 'KEEP TIME?' }]], sub: '32,768 WIGGLES EVERY SECOND', at: 0.05 });
  S.dust({ n: 30, seed: 'title', area: [0, 300, 540, 900], vy: -10 });
});





