// pixel-xray starter: a toy motor in a see-through shell, 16 s. Copy it, then swap in your gadget.
// RATE below is a PLACEHOLDER. Before anything goes public, replace it (and the title pill) with a number you
// checked in a maker document plus a second source, and list both at the top of this file.
const { THREE, parts: P, toon, core, PAL, DEG } = XR;
const { EASE, lerp } = core;
const RATE = 128; // PLACEHOLDER: turns a second at real speed (pick slow-downs that divide it, so the counter shows whole numbers)

XR.duration(16);
XR.look({ bgTop: '#2a3163', bgBot: '#0d1027' });

// 1. the object: a shell (it will turn see-through) and the parts inside
XR.group('toy');
const shell = new THREE.Group(); shell.add(new THREE.Mesh(P.lathe([[0, -1.05], [0.62, -1.05], [0.72, -0.92], [0.72, 0.92], [0.62, 1.05], [0, 1.05]], 48), toon('#e8453c', { spec: 0.5, rim: 0.5 })));
XR.add(shell, { parent: 'toy', name: 'shell', rot: [-90, 0, 0] }); // lathe parts spin around +Z; stand this one up
XR.add(P.coil({ r: 0.16, len: 0.6 }), { parent: 'toy', name: 'coil', at: [0, -0.2, 0], rot: [0, 0, 90] });
XR.add(P.magnet({ r: 0.2, h: 0.12 }), { parent: 'toy', name: 'magnet', at: [0, 0.35, 0.1] });
XR.add(P.gear({ teeth: 20, r: 0.32, h: 0.06 }), { parent: 'toy', name: 'gear', at: [0, 0.35, 0.2] });
XR.add(P.disc({ r: 0.3, h: 0.12, chamfer: 0.2 }), { parent: 'toy', name: 'cell', at: [0, -0.65, 0.05] });

// 2. motion from the machine clock: real parts turn at RATE turns a second, the clock slows the picture
XR.animate((sim) => {
  XR.part('magnet').rotation.z = sim.phase(RATE) * Math.PI * 2;
  XR.part('gear').rotation.z = -sim.phase(RATE / 4) * Math.PI * 2;
});

// 3. the HUD: counter = RATE / slow-down, so the number always matches what moves
XR.speed({
  rate: RATE, label: ['TURNS', 'A SECOND'], digits: 3, icon: 'gear', counterIcon: 'bolt',
  segments: [
    { t0: 0, t1: 2, kind: 'hold', value: 1 },
    { t0: 2, t1: 3, kind: 'ramp', from: 1, to: 64, ease: 'inOut' },
    { t0: 3, t1: 10, kind: 'hold', value: 64 },
    { t0: 10, t1: 13, kind: 'steps', from: 64, times: [10, 10.5, 11, 11.5, 12, 12.5] },
    { t0: 13, t1: 16, kind: 'hold', value: 1 },
  ],
});

// 4. shots: camera + text + marks, times in seconds inside each shot
XR.shot(0, 3, (S) => {
  S.cam.keys([{ t: 0, pos: [1.2, 0.4, 7.5], look: [0, 0.5, 0] }, { t: 3, pos: [0.4, 0.3, 6.2], look: [0, 0.4, 0] }]);
  S.title({ lines: [[{ text: 'HOW DOES IT' }], [{ text: 'WORK?', color: PAL.red }]], sub: 'YOUR CHECKED NUMBER HERE', at: -0.4, until: 2.9 });
});
XR.shot(3, 10, (S) => {
  S.cam.orbit({ center: [0, 0, 0], from: 20, to: -25, radius: 4.2, height: 0.6, look: [0, 0.35, 0] });
  S.blend(0.5);
  S.banner({ n: 1, text: 'WHAT SPINS IT?', at: 0.2, until: 6.8, sub: 'A MAGNET AND A COIL', subAt: 1.6 });
  S.xray('shell', { at: 0.4, dur: 0.6 });
  S.label('coil', 'COIL', { side: 'left', y: 0.62, at: 1.4, until: 6.8 });
  S.label('magnet', 'MAGNET', { side: 'right', y: 0.4, at: 2.0, until: 6.8, accent: PAL.red });
  S.arc('gear', { radius: 0.42, from: 30, to: 150, at: 2.4, until: 6.8 });
});
XR.shot(10, 16, (S) => {
  S.cam.orbit({ center: [0, 0, 0], from: -25, to: 25, radius: 5.2, height: 0.8, look: [0, 0.45, 0] });
  S.blend(0.5);
  S.banner({ text: 'ALL TOGETHER', at: 0.2, until: 5.8 });
  S.gauge({ at: 0.2, until: 3.2, x: 0.035, y: 0.29, ticks: [{ at: 0, text: '1' }, { at: 0.5 }, { at: 1, text: String(RATE) }] });
  S.pop('REAL SPEED!', { x: 0.5, y: 0.55, at: 2.6, until: 4.0, size: 60 });
  S.solid('shell', { at: 4.2, dur: 0.4 });
});


