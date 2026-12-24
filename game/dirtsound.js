import { gameAudio } from './sound.js';

// Digging in earth with the hands. Loose soil is heard as hundreds of tiny soft collisions, tumbling thickly at first and
// thinning out, over a dull, padded thump. So each sound is a cloud of grains, large ones low and small ones higher.
// What to stay away from: ringing notes or pitch slides (drops, bubbles), smooth swelling hiss (waves), hard sudden
// knocks and noise whose loudness jumps about (static, a crackling speaker), and anything bright above about 3 kHz.
// Each sound is worked out once in a few versions, then just played back.
const rnd = (a, b) => a + Math.random() * (b - a);

function make(seconds, fill) {
  const a = gameAudio(), sr = a.sampleRate, n = Math.floor(seconds * sr), d = new Float32Array(n);
  // A puff of noise between two pitches (lo..hi Hz), rounded at the start (rise) and dying away (fall), in seconds.
  const puff = (at, lo, hi, rise, fall, vol) => {
    const from = Math.floor(at * sr), len = Math.min(Math.floor((rise + fall * 5) * sr), n - from);
    const kh = 1 - Math.exp(-2 * Math.PI * hi / sr), kl = 1 - Math.exp(-2 * Math.PI * lo / sr), even = Math.sqrt((2 - kh) / kh);
    let h = 0, h2 = 0, l = 0;
    for (let i = 0; i < len; i++) {
      h += (Math.random() * 2 - 1 - h) * kh; h2 += (h - h2) * kh; l += (h2 - l) * kl;
      const s = i / sr, e = s < rise ? 0.5 - 0.5 * Math.cos(Math.PI * s / rise) : Math.exp(-(s - rise) / fall);
      d[from + i] += (h2 - l) * even * e * vol;
    }
  };
  // The weight of it: soft and low.
  const thump = (at, vol, fall = 0.03) => { puff(at, 45, 190, 0.006, fall, vol); puff(at, 150, 600, 0.004, fall * 0.5, vol * 0.4); };
  // Earth on the move: `count` grains between t0 and t1, thickest where shape(0..1) is highest. size: 0 fine .. 1 clods.
  const soil = (t0, t1, count, vol, shape, size = 0.35) => {
    for (let i = 0; i < count; i++) {
      let u, tries = 0;
      do u = Math.random(); while (Math.random() > shape(u) && ++tries < 30);
      const big = Math.min(1, Math.random() ** 2 * 1.4 * size + Math.random() * size * 0.5), mid = 2100 * (1 - big) ** 1.5 + 260;
      puff(t0 + u * (t1 - t0), mid * 0.45, mid * 1.3, 0.0012 + 0.002 * big, 0.0018 + 0.009 * big, vol * (0.3 + 0.7 * big) * rnd(0.3, 1));
    }
  };
  fill({ thump, soil });
  // Take off whatever fizz is left on top (a gentle 12 dB low-pass at 2.6 kHz).
  const w = 2 * Math.PI * 2600 / sr, c = Math.cos(w), al = Math.sin(w) / 1.414, a0 = 1 + al;
  const b0 = (1 - c) / 2 / a0, b1 = (1 - c) / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, top = 0;
  for (let i = 0; i < n; i++) {
    const x = d[i], y = b0 * x + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y; d[i] = y; top = Math.max(top, Math.abs(y));
  }
  // An even loudness without squashing it, with the ends faded so nothing clicks.
  for (let i = 0; i < n; i++) d[i] *= 0.9 / (top || 1) * Math.min(1, i / 60, (n - 1 - i) / (0.04 * sr));
  const b = a.createBuffer(1, n, sr); b.copyToChannel(d, 0);
  return b;
}

const KINDS = {
  // Fingers push into the earth, it gives way and comes up, and a little trickles back.
  dig: [7, 0.36, ({ thump, soil }) => {
    thump(0.012, 0.75);
    soil(0, 0.13, 150, 0.6, (u) => Math.min(1, u * 5) * (1 - u), 0.45);
    soil(0.09, 0.3, 60, 0.4, (u) => (1 - u) ** 2, 0.3);
  }],
  // A heap of loose earth shoved into the hole in one long push, clods first tumbling and then settling.
  push: [3, 0.95, ({ thump, soil }) => {
    soil(0, 0.5, 520, 0.55, (u) => Math.min(1, u * 4) * (1 - u) ** 0.8, 0.45);
    for (let i = 0; i < 6; i++) thump(0.16 + i * 0.075 + rnd(0, 0.04), rnd(0.25, 0.5), rnd(0.018, 0.03));
    soil(0.35, 0.88, 150, 0.4, (u) => (1 - u) ** 2, 0.4);
  }],
  // Patted down flat with the hands.
  pat: [3, 0.26, ({ thump, soil }) => {
    thump(0.002, 1, 0.036);
    soil(0, 0.08, 60, 0.35, (u) => 1 - u, 0.4);
    soil(0.05, 0.2, 14, 0.2, (u) => 1 - u, 0.25);
  }],
};
const made = {}, last = {};
const ready = (kind, i) => ((made[kind] ??= [])[i] ??= make(KINDS[kind][1], KINDS[kind][2]));
// Works them out one at a time ahead of the digging, so the first scoop doesn't stutter.
export function warmDirt() {
  const todo = Object.keys(KINDS).flatMap((k) => Array.from({ length: KINDS[k][0] }, (_, i) => [k, i]));
  const next = () => { const o = todo.shift(); if (o) { ready(...o); setTimeout(next, 120); } };
  setTimeout(next, 300);
}
let tailing = null; // the last scoop's volume
function play(kind, vol) {
  const a = gameAudio(), [count] = KINDS[kind];
  last[kind] = ((last[kind] ?? 0) + 1 + Math.floor(Math.random() * (count - 1))) % count; // never the same one twice running
  const s = a.createBufferSource(), g = a.createGain();
  s.buffer = ready(kind, last[kind]); s.playbackRate.value = rnd(0.92, 1.08); g.gain.value = vol * rnd(0.88, 1);
  s.connect(g).connect(a.destination); s.start();
  // Scoops come fast: the last one's trickle makes way for the next, so they don't pile up into a wash of noise.
  if (kind === 'dig') { tailing?.gain.setTargetAtTime(0, a.currentTime, 0.03); tailing = g; }
}
export const playDig = () => play('dig', 0.3);
export const playPushDirt = () => play('push', 0.45);
export const playPatDirt = () => play('pat', 0.45);
