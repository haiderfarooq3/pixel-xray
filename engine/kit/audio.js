// pixel-xray sound: an original upbeat chiptune loop and the sound effects, all synthesized in an
// OfflineAudioContext (no samples, deterministic). The music follows the slow-motion clock: it plays,
// "tape-stops" (pitch dives) on a SLOWING... ramp, and drops back in on the next downbeat.
// Effects: tick, click, pop, ding, whoosh, thump, zap, scan, sparkle, crash, riser, step, plus a tone that
// climbs one octave per x2 step (the counter made audible; music.climb = false turns it off).
import { RNG, clamp } from './core.js';

const MIDI = (m) => 440 * 2 ** ((m - 69) / 12);
const SCALE = [0, 2, 4, 5, 7, 9, 11];
const PROGS = { bright: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], bounce: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7]], tense: [[9, 12, 16], [5, 9, 12], [0, 4, 7], [7, 11, 14]] };

function pulseWave(ac, duty) {
  const n = 64, re = new Float32Array(n), im = new Float32Array(n);
  for (let k = 1; k < n; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
  return ac.createPeriodicWave(re, im);
}
// a little synth bound to one audio context
function synth(ac, seed) {
  const sr = ac.sampleRate, R = RNG('hits', seed);
  const noise = ac.createBuffer(1, sr, sr); { const d = noise.getChannelData(0), RR = RNG('noise'); for (let i = 0; i < d.length; i++) d[i] = RR.f() * 2 - 1; }
  const W25 = pulseWave(ac, 0.25), W12 = pulseWave(ac, 0.125);
  const env = (g, t0, a, peak, hold, rel) => { g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(peak, t0 + a); g.gain.setValueAtTime(peak, t0 + a + hold); g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + hold + rel); };
  const osc = (wave, f, t0, dur, peak, dest, { a = 0.004, rel = 0.05, f1 = null, vib = 0 } = {}) => {
    const o = ac.createOscillator(); if (typeof wave === 'string') o.type = wave; else o.setPeriodicWave(wave);
    o.frequency.setValueAtTime(f, t0); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    if (vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 5.5; lg.gain.value = f * vib; l.connect(lg); lg.connect(o.frequency); l.start(t0 + 0.08); l.stop(t0 + dur + rel + 0.02); }
    const g = ac.createGain(); env(g, t0, a, peak, Math.max(0, dur - a), rel); o.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + dur + rel + 0.03); return o;
  };
  const hit = (t0, dur, peak, dest, f0 = 7000, type = 'highpass', q = 0.8) => { const s = ac.createBufferSource(); s.buffer = noise; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f0; fl.Q.value = q; const g = ac.createGain(); env(g, t0, 0.002, peak, 0.004, dur); s.connect(fl); fl.connect(g); g.connect(dest); s.start(t0, R.f() * 0.5); s.stop(t0 + dur + 0.05); };
  const kick = (t, peak, dest) => { const o = ac.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.13); const g = ac.createGain(); env(g, t, 0.002, peak, 0.02, 0.17); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.3); };
  return { ac, noise, W25, W12, env, osc, hit, kick };
}
// the band: lead motif + 16th arp + bass + drums from `from` to `to`, starting on bar index startBar
function band(S, dest, { bpm, root, prog, seed, from, to, startBar = 0, energy = 1, gain = 0.85 }) {
  const { ac, W25, W12, osc, hit, kick } = S, beat = 60 / bpm, six = beat / 4, bar = beat * 4;
  const bus = ac.createGain(); bus.gain.value = gain; bus.connect(dest);
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200; lp.connect(bus);
  const echo = ac.createDelay(1); echo.delayTime.value = beat * 0.75; const fb = ac.createGain(); fb.gain.value = 0.2; const wet = ac.createGain(); wet.gain.value = 0.18;
  echo.connect(fb); fb.connect(echo); echo.connect(wet); wet.connect(lp);
  const leadBus = ac.createGain(); leadBus.connect(lp); leadBus.connect(echo);
  const MR = RNG('melody', seed);
  const motif = Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? MR.pick([0, 2, 4]) : MR.f() < 0.7 ? MR.pick([0, 1, 2, 3, 4, 5]) : -1));
  const answer = motif.map((m, i) => (m < 0 ? (MR.f() < 0.35 ? MR.pick([1, 3]) : -1) : (m + (i % 8 === 4 ? 2 : 0)) % 6));
  for (let b = 0; from + b * bar < to - 0.01; b++) {
    const t0 = from + b * bar, bi = startBar + b, chord = prog[bi % prog.length], mot = Math.floor(bi / 2) % 2 ? answer : motif;
    for (let s = 0; s < 16; s++) {
      const tt = t0 + s * six; if (tt >= to - 0.01) break;
      const m = mot[s];
      if (m >= 0 && (energy > 0.6 || s % 4 === 0)) { const deg = chord[0] + [0, 2, 4, 5, 7, 9][m]; const semi = Math.floor(deg / 7) * 12 + SCALE[((deg % 7) + 7) % 7]; osc(W25, MIDI(root + 12 + semi - (chord[0] > 6 ? 12 : 0)), tt, six * (s % 4 === 0 ? 1.7 : 0.8), 0.05 * energy, leadBus, { rel: 0.05, vib: s % 4 === 0 ? 0.006 : 0 }); }
      osc(W12, MIDI(root + chord[s % 3] + (s % 6 < 3 ? 0 : 12)), tt, six * 0.6, 0.022 * energy, lp, { rel: 0.03 });
      if (s % 2 === 0) osc('triangle', MIDI(root - 24 + chord[0] + (s % 4 === 2 ? 12 : 0)), tt, six * 1.5, 0.2 * Math.min(1, energy + 0.3), lp, { rel: 0.03 });
      if (s % 4 === 0) kick(tt, 0.36 * energy, bus);
      if (s === 4 || s === 12) hit(tt, 0.11, 0.09 * energy, bus, 1900, 'bandpass', 0.9);
      if (s % 2 === 1) hit(tt, 0.035, 0.05 * energy, bus, 8000);
    }
  }
}

// music: { bpm, root, prog, seed, gain, sfx, tapeStop, climb, drop }; events: [{ t, name, vol, n, f, dur }]
export async function renderScore(duration, music = {}, events = [], clock = null) {
  const sr = 48000, len = Math.ceil((duration + 0.25) * sr), bpm = music.bpm || 120, beat = 60 / bpm;
  const base = { bpm, root: music.root ?? 60, prog: PROGS[music.prog || 'bright'] || PROGS.bright, seed: music.seed ?? 'xr', gain: music.gain ?? 0.85 };
  const ac = new OfflineAudioContext(2, len, sr), S = synth(ac, base.seed);
  const master = ac.createGain(); master.gain.value = 0.9;
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.12;
  master.connect(comp); comp.connect(ac.destination);
  const down = clock ? clock.rampSpans().find((r) => r.down) : null;
  if (down && music.tapeStop !== false) {
    // section A (before the slow-down) is rendered on its own and played through a varispeed that dives
    const aEnd = down.t1 + 0.6, A = new OfflineAudioContext(2, Math.ceil(aEnd * sr), sr), SA = synth(A, base.seed);
    band(SA, A.destination, { ...base, from: 0, to: aEnd, energy: music.introEnergy ?? 0.8 });
    const bufA = await A.startRendering();
    const src = ac.createBufferSource(); src.buffer = bufA; const g = ac.createGain(); src.connect(g); g.connect(master);
    src.playbackRate.setValueAtTime(1, 0); src.playbackRate.setValueAtTime(1, down.t0); src.playbackRate.exponentialRampToValueAtTime(0.07, down.t1);
    g.gain.setValueAtTime(1, down.t0 + (down.t1 - down.t0) * 0.5); g.gain.linearRampToValueAtTime(0.0001, down.t1);
    src.start(0); src.stop(down.t1 + 0.05);
    const drop = music.drop ?? Math.ceil((down.t1 + 0.01) / beat) * beat;
    band(S, master, { ...base, from: drop, to: duration, startBar: Math.round(drop / (beat * 4)) });
  } else band(S, master, { ...base, from: 0, to: duration });
  // the counter made audible: a soft tone one octave up per x2 step (only where it is audible)
  if (clock && music.climb !== false) {
    const steps = clock.stepTimes();
    if (steps.length) {
      const o = ac.createOscillator(); o.type = 'triangle'; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2500; const g = ac.createGain(); g.gain.value = 0;
      o.connect(lp); lp.connect(g); g.connect(master);
      for (const t of steps) { const f = clock.hud(t + 0.001).value; o.frequency.setValueAtTime(clamp(f, 20, 15000), t); g.gain.setValueAtTime(f >= 30 && f <= 5000 ? 0.06 * Math.min(1, 1500 / f) : 0, t); }
      const end = steps[steps.length - 1] + 0.5; g.gain.setValueAtTime(0, end); o.start(steps[0]); o.stop(end + 0.05);
    }
  }
  const fx = ac.createGain(); fx.gain.value = music.sfx ?? 1; fx.connect(master);
  const { osc, hit, env, noise, W25, W12 } = S;
  for (const e of events) {
    const t = Math.max(0, e.t); if (t > duration) continue; const v = e.vol ?? 1;
    switch (e.name) {
      case 'tick': hit(t, 0.018, 0.24 * v, fx, 5200, 'bandpass', 2.5); osc('square', 2600, t, 0.008, 0.05 * v, fx, { rel: 0.01 }); osc('sine', 190, t, 0.03, 0.13 * v, fx, { rel: 0.03 }); break;
      case 'click': hit(t, 0.03, 0.2 * v, fx, 3200, 'bandpass', 1.5); osc('square', 1800, t, 0.012, 0.05 * v, fx, { rel: 0.01 }); break;
      case 'pop': osc(W25, 420, t, 0.09, 0.08 * v, fx, { f1: 1500 }); break;
      case 'ding': { const f = e.f || MIDI(84 + (e.n || 0)); osc('sine', f, t, 0.02, 0.09 * v, fx, { rel: 0.5 }); osc('sine', f * 2.01, t, 0.02, 0.035 * v, fx, { rel: 0.3 }); break; }
      case 'whoosh': { const s = ac.createBufferSource(); s.buffer = noise; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(3200, t + (e.dur || 0.3)); const g = ac.createGain(); env(g, t, 0.06, 0.16 * v, 0.06, 0.2); s.connect(f); f.connect(g); g.connect(fx); s.start(t); s.stop(t + 0.6); break; }
      case 'thump': { const o = ac.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.22); const g = ac.createGain(); env(g, t, 0.003, 0.3 * v, 0.03, 0.25); o.connect(g); g.connect(fx); o.start(t); o.stop(t + 0.4); break; }
      case 'zap': osc('square', 1400, t, 0.09, 0.05 * v, fx, { f1: 180 }); hit(t, 0.06, 0.07 * v, fx, 2400, 'bandpass', 3); break;
      case 'scan': osc('sine', 260, t, e.dur || 0.5, 0.05 * v, fx, { f1: 1300, a: 0.03, rel: 0.08 }); osc(W12, 520, t, e.dur || 0.5, 0.015 * v, fx, { f1: 2600, a: 0.03 }); break;
      case 'sparkle': [0, 4, 7, 12, 16].forEach((n, i) => osc(W25, MIDI(84 + n), t + i * 0.045, 0.05, 0.035 * v, fx, { rel: 0.08 })); break;
      case 'crash': hit(t, 0.9, 0.12 * v, fx, 5000, 'highpass'); break;
      case 'riser': { const s = ac.createBufferSource(); s.buffer = noise; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2; const d = e.dur || 0.5; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(5000, t + d); const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12 * v, t + d); g.gain.linearRampToValueAtTime(0, t + d + 0.03); s.connect(f); f.connect(g); g.connect(fx); s.start(t); s.stop(t + d + 0.1); break; }
      case 'step': osc(W25, MIDI(72 + (e.n || 0)), t, 0.07, 0.06 * v, fx, { rel: 0.06 }); osc(W25, MIDI(79 + (e.n || 0)), t + 0.06, 0.08, 0.05 * v, fx, { rel: 0.08 }); break;
      default: break;
    }
  }
  const buf = await ac.startRendering();
  return encodeWav(buf.getChannelData(0), buf.getChannelData(1), sr, Math.ceil(duration * sr));
}

function encodeWav(L, Rr, sr, n) {
  n = Math.min(n, L.length);
  const buf = new ArrayBuffer(44 + n * 4), v = new DataView(buf);
  const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); ws(8, 'WAVE'); ws(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); ws(36, 'data'); v.setUint32(40, n * 4, true);
  let o = 44; for (let i = 0; i < n; i++) { v.setInt16(o, Math.round(clamp(L[i], -1, 1) * 32767), true); v.setInt16(o + 2, Math.round(clamp(Rr[i], -1, 1) * 32767), true); o += 4; }
  const bytes = new Uint8Array(buf); let s = ''; const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(s);
}
