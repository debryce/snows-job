// Santa's voice: a big man's shouts, grunts, growls, groans and laughs, never words. Each one is worked out like a real
// throat does it: vocal cords opening and slapping shut (unevenly, rougher the more he growls) plus breath, sent through a
// mouth that changes shape from one vowel to the next. Every time comes out a little different.
import { gameAudio, soundAt } from './sound.js';

const RATE = 32000, SIZE = 0.91; // a big man has a long throat, so everything in it rings lower
// Where the mouth rings for each shape (Hz).
const MOUTH = {
  ah: [760, 1120, 2450], aw: [600, 880, 2420], oh: [470, 820, 2400], oo: [320, 800, 2250], uh: [620, 1180, 2400],
  ae: [680, 1650, 2420], r: [330, 1080, 1500], er: [480, 1250, 1680], mm: [260, 1000, 2200],
};
const WIDE = [95, 115, 170, 260, 320];
// Each noise: how deep (Hz), and moments along it: [seconds, mouth, pitch, voice, breath, growl]
const h = (t, m, p = 1) => [t, m, p, 0, 0.5, 0]; // a puff of breath
const NOISES = {
  rah: [128, [[0, 'r', 0.85, 0, 0, 0.6], [0.05, 'r', 0.9, 0.55, 0.05, 0.7], [0.17, 'ah', 1.35, 1, 0.1, 0.45], [0.42, 'ah', 1.28, 0.95, 0.12, 0.55], [0.68, 'aw', 0.85, 0, 0.12, 0.8]]],
  hah: [132, [h(0, 'ah'), h(0.05, 'ah', 1.1), [0.09, 'ah', 1.4, 1, 0.2, 0.3], [0.2, 'ah', 1.2, 0.8, 0.15, 0.4], [0.32, 'uh', 0.85, 0, 0.12, 0.4]]],
  hup: [120, [h(0, 'uh'), [0.06, 'uh', 1.1, 0.9, 0.2, 0.3], [0.17, 'uh', 1.45, 1, 0.1, 0.3], [0.25, 'mm', 1.3, 0, 0, 0.2]]],
  oof: [118, [[0, 'uh', 1.35, 0, 0.1, 0.4], [0.03, 'uh', 1.3, 1, 0.2, 0.4], [0.13, 'oh', 1.05, 0.7, 0.3, 0.5], [0.24, 'oo', 0.8, 0, 0.4, 0.5], [0.34, 'oo', 0.8, 0, 0, 0]]],
  argh: [125, [[0, 'ae', 1.2, 0, 0.1, 0.5], [0.04, 'ae', 1.45, 1, 0.1, 0.5], [0.18, 'ah', 1.3, 0.9, 0.1, 0.7], [0.42, 'er', 0.85, 0, 0.1, 0.9]]],
  ugh: [105, [[0, 'uh', 1, 0, 0, 0.5], [0.03, 'uh', 1.15, 1, 0.1, 0.6], [0.2, 'uh', 0.85, 0, 0.25, 0.8], [0.28, 'uh', 0.8, 0, 0, 0]]],
  growl: [78, [[0, 'er', 0.9, 0, 0, 1], [0.12, 'er', 1, 0.8, 0.12, 1], [0.6, 'r', 1.12, 1, 0.15, 1], [0.95, 'er', 0.95, 0.7, 0.15, 1], [1.2, 'mm', 0.8, 0, 0.05, 1]]],
  hmph: [98, [[0, 'mm', 1.05, 0, 0, 0.3], [0.05, 'mm', 1.2, 0.9, 0, 0.3], [0.22, 'mm', 0.9, 0.5, 0.1, 0.5], [0.27, 'uh', 0.85, 0, 0.45, 0.4], [0.42, 'uh', 0.8, 0, 0, 0]]],
  roar: [112, [[0, 'r', 0.75, 0, 0, 1], [0.16, 'r', 0.9, 0.55, 0.1, 1], [0.42, 'ah', 1.4, 1, 0.15, 0.75], [1.05, 'ah', 1.55, 1, 0.18, 0.7], [1.45, 'aw', 1.15, 0.8, 0.2, 0.95], [1.8, 'er', 0.7, 0, 0.15, 1]]],
  groan: [92, [[0, 'uh', 1, 0, 0.1, 0.4], [0.12, 'uh', 1.25, 0.9, 0.15, 0.4], [0.45, 'oh', 1.02, 0.8, 0.12, 0.5], [0.75, 'uh', 1.18, 0.85, 0.12, 0.3], [1.15, 'oh', 0.85, 0.5, 0.15, 0.7], [1.45, 'mm', 0.7, 0, 0.05, 0.8]]],
  laugh: [104, [...[0, 0.3, 0.6].flatMap((t, i) => [h(t, 'oh', 1.2), [t + 0.06, 'oh', 1.35 - i * 0.1, 1, 0.15, 0.3], [t + 0.17, 'aw', 1.15 - i * 0.1, 0.85, 0.12, 0.4], [t + 0.25, 'oh', 0.95 - i * 0.08, 0, 0.3, 0.4]]), [1, 'oh', 0.8, 0, 0, 0]]],
  death: [122, [[0, 'ae', 1.2, 0, 0.1, 0.6], [0.06, 'ae', 1.55, 1, 0.15, 0.6], [0.45, 'ah', 1.6, 1, 0.15, 0.5], [0.95, 'ah', 1.25, 0.9, 0.2, 0.7], [1.4, 'uh', 0.9, 0.6, 0.25, 0.9], [1.9, 'oh', 0.6, 0, 0.2, 1], [2.2, 'oh', 0.6, 0, 0, 0]]],
};

function render(kind) {
  const [deep, marks] = NOISES[kind], slow = 0.92 + Math.random() * 0.2, base = deep * (0.94 + Math.random() * 0.12);
  const end = marks[marks.length - 1][0] * slow, n = Math.ceil((end + 0.12) * RATE), d = new Float32Array(n);
  const mouth = [0, 0, 0, 3250 * SIZE, 3900 * SIZE], A = new Float64Array(5), B = new Float64Array(5), C = new Float64Array(5), y1 = new Float64Array(5), y2 = new Float64Array(5);
  let k = 0, phase = 0, flow = 0, beat = 1, odd = 0, wobble = 1, soft = 0, dull = 0, pitch = base, voice = 0, breath = 0, growl = 0, last = 0;
  const from = Math.random() * 9;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    if (i % 32 === 0) { // the mouth, a thousand times a second
      while (k < marks.length - 2 && t >= marks[k + 1][0] * slow) k++;
      const a = marks[k], b = marks[k + 1], u = Math.min(1, Math.max(0, (t / slow - a[0]) / (b[0] - a[0]))), s = u * u * (3 - 2 * u), m = (q) => a[q] + (b[q] - a[q]) * s;
      pitch = base * m(2) * (1 + 0.012 * Math.sin((t + from) * 33) + 0.015 * Math.sin((t + from) * 11)); voice = m(3); breath = m(4); growl = m(5);
      for (let j = 0; j < 5; j++) {
        if (j < 3) mouth[j] = (MOUTH[a[1]][j] + (MOUTH[b[1]][j] - MOUTH[a[1]][j]) * s) * SIZE;
        const r = Math.exp(-Math.PI * WIDE[j] / RATE);
        C[j] = -r * r; B[j] = 2 * r * Math.cos(2 * Math.PI * mouth[j] / RATE); A[j] = 1 - B[j] - C[j];
      }
    }
    // The cords: open slowly, close with a slap. No two swings are the same, and in a growl every other one is weak.
    phase += pitch * wobble / RATE;
    if (phase >= 1) {
      phase -= 1; odd ^= 1;
      wobble = 1 + (Math.random() - 0.5) * (0.02 + 0.11 * growl);
      beat = (1 - (odd ? 0.5 * growl : 0)) * (1 - Math.random() * (0.06 + 0.3 * growl));
    }
    const open = phase < 0.4 ? 0.5 - 0.5 * Math.cos(Math.PI * phase / 0.4) : phase < 0.56 ? Math.cos(Math.PI / 2 * (phase - 0.4) / 0.16) : 0;
    const slap = (open - flow) * beat; flow = open;
    const air = Math.random() * 2 - 1; soft += (air - soft) * 0.5;
    dull += (slap * voice * 9 - dull) * (0.35 + 0.35 * voice); // a louder voice is a sharper one
    let x = dull + soft * (breath * 0.09 + growl * voice * 0.05) * (0.4 + open);
    for (let j = 0; j < 5; j++) { const y = A[j] * x + B[j] * y1[j] + C[j] * y2[j]; y2[j] = y1[j]; y1[j] = y; x = y; }
    d[i] = x + (x - last) * 3 * voice; last = x; // a shout has an edge to it
  }
  let top = 1e-6;
  for (const x of d) top = Math.max(top, Math.abs(x));
  for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i] / top * 2.2) * 0.85; // straining
  // The walls of the room answering.
  for (const [late, much] of [[0.019, 0.16], [0.034, 0.12], [0.057, 0.09]]) { const o = Math.round(late * RATE); for (let i = n - 1; i >= o; i--) d[i] += d[i - o] * much; }
  for (let i = 0; i < 640; i++) d[n - 1 - i] *= i / 640;
  return d;
}

let now = null; // what he's in the middle of: he only has one mouth
// kind: one of NOISES, or a list to pick from. polite: say nothing if he's still busy with another
// ('after': wait until he's done).
export function santaSays(kind, at = null, vol = 0.8, polite = false) {
  const a = gameAudio(), t = a.currentTime;
  let from = t;
  if (now && now.end > t) {
    if (polite === 'after') from = now.end - 0.08;
    else if (polite) return;
    else { now.g.gain.setTargetAtTime(0, t, 0.015); now.s.stop(t + 0.1); }
  }
  const d = render(Array.isArray(kind) ? kind[Math.floor(Math.random() * kind.length)] : kind);
  const b = a.createBuffer(1, d.length, RATE), s = a.createBufferSource(), g = a.createGain();
  b.copyToChannel(d, 0); s.buffer = b; g.gain.value = vol;
  s.connect(g).connect(soundAt(at)); s.start(from);
  now = { s, g, end: from + b.duration };
}
