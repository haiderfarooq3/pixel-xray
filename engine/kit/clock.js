// pixel-xray machine clock: the slow-motion timeline that drives BOTH the animation and the HUD.
// slow(t) = how many times slower than real life the picture runs at video time t (1 = real speed).
// tau(t)  = machine seconds that have passed by video time t = tau0 + integral of 1 / slow(t) dt.
// A part that really moves at f Hz is animated with phase f * tau(t), so on screen it moves at f / slow(t) Hz,
// which is exactly what the counter shows (rate / slow). The check step verifies the two agree.
//
// segments (absolute video seconds, in order, gaps hold the previous value):
//   { t0, t1, kind: 'hold', value }                          constant slow-down (value 1 = real speed)
//   { t0, t1, kind: 'ramp', from, to, ease }                 smooth change, eased in log space (SLOWING... / SPEEDING UP...)
//   { t0, t1, kind: 'steps', from, times: [t, ...], factor } instant x2 (or x factor) faster at each time
import { clamp, EASE } from './core.js';

export function makeClock({ duration, segments = [], rate = 1, tau0 = 0, flash = 0.45, meter = 8, maxSlow = null, sync = null, dt = 0.0005 }) {
  const segs = segments.map((s) => ({ ...s })).sort((a, b) => a.t0 - b.t0);
  const top = maxSlow || Math.max(2, ...segs.map((s) => Math.max(s.value || 1, s.from || 1, s.to || 1)));
  const segAt = (t) => { let cur = null; for (const s of segs) if (t >= s.t0) cur = s; return cur; };
  function slowAt(t) {
    const s = segAt(t); if (!s) return segs.length ? (segs[0].value ?? segs[0].from ?? 1) : 1;
    if (t > s.t1) { // after the segment: its end value
      if (s.kind === 'ramp') return s.to; if (s.kind === 'steps') return s.from / Math.pow(s.factor || 2, s.times.length); return s.value ?? 1;
    }
    if (s.kind === 'hold') return s.value ?? 1;
    if (s.kind === 'ramp') { const k = (EASE[s.ease || 'inOut'] || EASE.inOut)((t - s.t0) / Math.max(1e-6, s.t1 - s.t0)); return Math.exp(Math.log(s.from) + (Math.log(s.to) - Math.log(s.from)) * k); }
    if (s.kind === 'steps') { let n = 0; for (const x of s.times) if (t >= x) n++; return s.from / Math.pow(s.factor || 2, n); }
    return 1;
  }
  // integrate once, finely; tau() interpolates
  const N = Math.ceil(duration / dt) + 2, TAU = new Float64Array(N);
  TAU[0] = tau0; let prev = 1 / slowAt(0);
  for (let i = 1; i < N; i++) { const cur = 1 / slowAt(i * dt); TAU[i] = TAU[i - 1] + (prev + cur) * 0.5 * dt; prev = cur; }
  const tau = (t) => { const f = clamp(t, 0, duration) / dt, i = Math.min(N - 2, Math.floor(f)); return TAU[i] + (TAU[i + 1] - TAU[i]) * (f - i); };
  // optional phase sync: from video time sync.at on, the motor clock is nudged so that it crosses a whole
  // machine second exactly at video time sync.align (so ticks land on the beat). Put sync.at where the ticking
  // part is out of view (deep slow motion), because the nudge moves it.
  let delta = 0;
  if (sync) { const v = tau(sync.align); delta = Math.ceil(v) - v + (sync.phase || 0); }
  const motor = (t) => tau(t) + (sync && t >= sync.at ? delta : 0);
  function lastStep(t) { const s = segAt(t); if (!s || s.kind !== 'steps') return null; let l = null; for (const x of s.times) if (t >= x) l = x; return l; }
  const fmt = (v) => String(Math.round(v));
  // what the HUD shows at time t
  function hud(t) {
    const slow = slowAt(t), s = segAt(t), inSeg = s && t <= s.t1;
    let label, mode, roll = false;
    const ls = lastStep(t);
    if (inSeg && s.kind === 'ramp' && s.to > s.from) { label = 'SLOWING...'; mode = 'slowing'; roll = true; }
    else if (inSeg && s.kind === 'ramp' && s.to < s.from) { label = 'SPEEDING UP'; mode = 'fast'; roll = true; }
    else if (ls != null && t - ls < flash) { label = `x${s.factor || 2} FASTER!`; mode = 'fast'; }
    else if (Math.abs(slow - 1) < 1e-6) { label = 'REAL SPEED'; mode = 'real'; }
    else if (slow < 1) { label = `${fmt(1 / slow)}x FASTER`; mode = 'fast'; }
    else { label = `${fmt(slow)}x SLOWER`; mode = 'slow'; }
    const seg = 1 + (meter - 1) * clamp(1 - Math.log2(Math.max(1, slow)) / Math.log2(top));
    return { slow, label, mode, roll, value: rate / slow, seg, segs: meter };
  }
  // audio and check helpers
  const stepTimes = () => segs.filter((s) => s.kind === 'steps').flatMap((s) => s.times);
  const rampSpans = () => segs.filter((s) => s.kind === 'ramp').map((s) => ({ t0: s.t0, t1: s.t1, down: s.to > s.from }));
  // video times when the motor clock crosses a whole machine second, while slow <= maxSlow
  function ticks(maxSlowTick = 4, step = 1 / 240) {
    const out = []; let prevM = motor(0);
    for (let t = step; t < duration; t += step) { const m = motor(t); if (Math.floor(m) > Math.floor(prevM) && slowAt(t) <= maxSlowTick) out.push(+(t - step * ((m - Math.floor(m)) / Math.max(1e-9, m - prevM))).toFixed(4)); prevM = m; }
    return out;
  }
  return { slow: slowAt, tau, motor, hud, rate, stepTimes, rampSpans, ticks, segments: segs, maxSlow: top, delta: () => delta };
}
