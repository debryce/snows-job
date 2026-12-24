// The instruments of the music maker (studio.js), all synthesized. Every voice is play(a, out, t, note, vel) and gives back
// off(time): let go of the note. Bells and drums ring out by themselves whatever the note's length.
import { DRUMS, hiss, thump } from './music.js';

const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const banks = new WeakMap(); // each audio context has its own
function wave(a, name, amp, n = 28) {
  if (!banks.has(a)) banks.set(a, new Map());
  const waves = banks.get(a);
  if (!waves.has(name)) {
    const re = new Float32Array(n + 1), im = new Float32Array(n + 1);
    for (let i = 1; i <= n; i++) im[i] = amp(i);
    waves.set(name, a.createPeriodicWave(re, im));
  }
  return waves.get(name);
}
// A note that can be let go of: `rel` seconds to fade once it is.
function voice(a, out, t, rel) {
  const g = a.createGain(), src = [];
  g.connect(out);
  return {
    g,
    add(o, stop) { src.push([o, stop ?? Infinity]); o.start(t); if (stop) o.stop(stop); return o; },
    off(at) {
      at = Math.max(at, t + 0.02);
      g.gain.setValueAtTime(1, at); g.gain.setTargetAtTime(0, at, rel / 4);
      for (const [o, stop] of src) o.stop(Math.min(stop, at + rel * 1.5));
    },
  };
}
const osc = (a, shape, f, cents = 0) => {
  const o = a.createOscillator();
  if (typeof shape === 'string') o.type = shape; else o.setPeriodicWave(shape);
  o.frequency.value = f; o.detune.value = cents;
  return o;
};
const filter = (a, type, f, q = 0.5) => { const b = a.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };

// The piano is worked out string by string the first time a key is needed, and kept: one recording for every three keys.
const PIANO_RATE = 32000, pianoLife = (m) => clamp(10 * 2 ** (-(m - 36) / 18), 1.8, 10);
function strike(m) {
  const f = hz(m), life = pianoLife(m), len = Math.floor(Math.min(9, life * 1.6) * PIANO_RATE), d = new Float32Array(len);
  const stiff = clamp(0.0003 * 2 ** ((m - 60) / 10), 0.00008, 0.004); // stiff strings: the overtones run a little sharp
  for (let n = 1; n <= 24; n++) {
    const fn = n * f * Math.sqrt((1 + stiff * n * n) / (1 + stiff));
    if (fn > 13000) break;
    // Where the hammer lands, how soft its felt is, and a soundboard that can't carry the lowest tones.
    const amp = (0.12 + Math.abs(Math.sin(Math.PI * n / 8.3))) / n ** 0.9 * Math.exp(-n * f / 2400) * fn * fn / (fn * fn + 8100);
    const damp = 1 + (n - 1) * f / 262 * 0.22; // high overtones die first, so the note mellows as it rings
    // Two strings a hair apart: one gives its sound away quickly, the other sings on.
    for (const [part, ring, cents] of [[0.72, 0.2, -0.4], [0.28, 0.5, 0.4]]) {
      const w = 2 * Math.PI * fn * 2 ** (cents * Math.min(1, 262 / f) / 1200) / PIANO_RATE, tau = ring * life / damp * PIANO_RATE, r = Math.exp(-1 / tau);
      const c = 2 * r * Math.cos(w), rr = r * r, end = Math.min(len, Math.ceil(tau * 7));
      let y2 = 0, y1 = amp * part * r * Math.sin(w);
      for (let i = 1; i < end; i++) { d[i] += y1; const y = c * y1 - rr * y2; y2 = y1; y1 = y; }
    }
  }
  let top = 0;
  for (let i = 0; i < len; i++) top = Math.max(top, Math.abs(d[i]));
  // The knock of the key and hammer in the wooden case.
  let soft = 0;
  for (let i = 0; i < PIANO_RATE * 0.12; i++) {
    const t = i / PIANO_RATE;
    soft += (Math.random() * 2 - 1 - soft) * 0.16;
    d[i] = d[i] / top + (soft * 0.16 * Math.exp(-t / 0.012) + 0.05 * Math.sin(2 * Math.PI * 105 * t) * Math.exp(-t / 0.03)) * Math.min(1, t / 0.002);
  }
  for (let i = Math.floor(PIANO_RATE * 0.12); i < len; i++) d[i] /= top;
  const fade = Math.floor(len * 0.35);
  for (let i = 0; i < fade; i++) d[len - 1 - i] *= i / fade;
  return d;
}
const strung = new Map();
function pianoKey(a, m) {
  let b = strung.get(m);
  if (!b) { const d = strike(m); b = a.createBuffer(1, d.length, PIANO_RATE); b.copyToChannel(d, 0); strung.set(m, b); }
  return b;
}
// Gets every key ready bit by bit, middle ones first, so none has to be worked out while playing.
let warmed = false;
export function warmPiano(a) {
  if (warmed) return;
  warmed = true;
  const keys = Array.from({ length: 21 }, (_, i) => 36 + i * 3).sort((p, q) => Math.abs(p - 62) - Math.abs(q - 62));
  keys.forEach((k, i) => setTimeout(() => pianoKey(a, k), 50 + i * 90));
  SLEIGH.forEach((_, i) => setTimeout(() => strap(a, i), 2000 + i * 200));
}
const nearKey = (m) => 36 + Math.round((m - 36) / 3) * 3;
// Works out what one key needs, for the soundtrack. True if that wasn't done already.
export function bankPianoKey(a, m) {
  if (strung.has(nearKey(m))) return false;
  pianoKey(a, nearKey(m));
  return true;
}
function piano(a, out, t, m, vel) {
  const near = nearKey(m), b = pianoKey(a, near), rate = 2 ** ((m - near) / 12);
  const v = voice(a, out, t, 0.38), g = a.createGain(), lp = filter(a, 'lowpass', 1200 + 9000 * vel ** 1.5, 0.3), s = a.createBufferSource();
  s.buffer = b; s.playbackRate.value = rate;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.36 * vel ** 1.2, t + 0.004); // played harder: louder and brighter
  v.add(s, t + b.duration / rate).connect(lp).connect(g).connect(v.g);
  return v;
}

// Struck metal: pure tones that don't line up, the high ones dying first.
function metal(a, out, t, f, vel, partials, life) {
  const g = a.createGain(); g.gain.value = vel; g.connect(out);
  for (const [mul, vol, long] of partials) {
    if (f * mul > 17000) continue;
    const o = osc(a, 'sine', f * mul), e = a.createGain(), d = life * long;
    e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(vol, t + 0.003); e.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(e).connect(g); o.start(t); o.stop(t + d + 0.02);
  }
  return { off() {} };
}
const bells = (a, out, t, m, vel) => metal(a, out, t, hz(m), vel, [[1, 0.24, 1], [2.76, 0.09, 0.45], [5.4, 0.05, 0.16], [8.93, 0.025, 0.07]], 2.6);
const church = (a, out, t, m, vel) => metal(a, out, t, hz(m), vel,
  [[0.5, 0.08, 1], [1, 0.2, 0.85], [1.0008, 0.08, 0.9], [1.5, 0.025, 0.4], [2, 0.13, 0.5], [3, 0.06, 0.28], [4, 0.05, 0.18], [6, 0.03, 0.09], [8, 0.02, 0.05]], 5.5); // tuned: every tone belongs to the note

let air = null; // two seconds of noise going round: breath, and slowed right down, an unsteady lip
function noise(a, rate = 1) {
  if (!air) {
    air = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
    const d = air.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const n = a.createBufferSource();
  n.buffer = air; n.loop = true; n.loopStart = Math.random(); n.playbackRate.value = rate;
  return n;
}
function trumpet(a, out, t, m, vel) {
  const f = hz(m), v = voice(a, out, t, 0.14), g = a.createGain();
  const gain = (x) => { const q = a.createGain(); q.gain.value = x; return q; };
  // The lips make a buzz full of harmonics. The high ones speak a moment after the low ones, and more of them the harder
  // it is blown, so two filters open one after the other with the breath.
  const buzz = wave(a, 'lips', (i) => (i === 1 ? 0.7 : i === 2 ? 0.95 : 1) / i ** 0.62, 40);
  const lp = filter(a, 'lowpass', f, 0.6), lp2 = filter(a, 'lowpass', f * 2, 0.5);
  const bright = Math.min(7500, 900 + f * (1.6 + 2.6 * vel)), slow = 0.03 + 0.02 * (1 - vel);
  lp.frequency.setValueAtTime(f * 0.9, t); lp.frequency.setTargetAtTime(bright * 1.25, t + 0.008, slow); lp.frequency.setTargetAtTime(bright, t + 0.13, 0.15);
  lp2.frequency.setValueAtTime(f * 1.5, t); lp2.frequency.setTargetAtTime(bright * 1.7, t + 0.015, slow * 1.3);
  // The tube and bell ring at the same places whatever the note.
  const low = filter(a, 'highpass', 190, 0.6), body = filter(a, 'peaking', 1250, 1.1), bell = filter(a, 'peaking', 2500, 1.4), top = filter(a, 'highshelf', 5200);
  body.gain.value = 5; bell.gain.value = 3.5; top.gain.value = -9;
  // Tongued, settling, then swelling slightly as the note is held.
  const loud = 0.18 * vel;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud * 1.12, t + 0.045);
  g.gain.setTargetAtTime(loud * 0.86, t + 0.06, 0.07); g.gain.setTargetAtTime(loud, t + 0.35, 0.35);
  const lips = v.add(osc(a, buzz, f, Math.random() * 6 - 3));
  // It slides up into the note, and is never perfectly steady.
  lips.frequency.setValueAtTime(f * 0.982, t); lips.frequency.linearRampToValueAtTime(f * 1.003, t + 0.04); lips.frequency.linearRampToValueAtTime(f, t + 0.11);
  const drift = gain(16);
  v.add(noise(a, 0.0006)).connect(drift).connect(lips.detune);
  // Vibrato comes in late, in the loudness and brightness as much as the pitch.
  const vib = v.add(osc(a, 'sine', 4.9 + Math.random() * 0.5)), depth = gain(0), inPitch = gain(7), inTone = gain(bright * 0.09), inLoud = gain(loud * 0.07);
  depth.gain.setValueAtTime(0, t + 0.4); depth.gain.linearRampToValueAtTime(1, t + 1.1);
  vib.connect(depth); depth.connect(inPitch).connect(lips.detune); depth.connect(inTone).connect(lp.frequency); depth.connect(inLoud).connect(g.gain);
  // Breath, mostly at the start.
  const breath = gain(0), hush = filter(a, 'bandpass', 2300, 0.6);
  breath.gain.setValueAtTime(0, t); breath.gain.linearRampToValueAtTime(0.16, t + 0.012); breath.gain.setTargetAtTime(0.022, t + 0.03, 0.03);
  v.add(noise(a)).connect(hush).connect(breath).connect(low);
  lips.connect(lp).connect(lp2).connect(low).connect(body).connect(bell).connect(top).connect(g).connect(v.g);
  return v;
}
function strings(a, out, t, m, vel) {
  const f = hz(m), v = voice(a, out, t, 0.5), g = a.createGain(), lp = filter(a, 'lowpass', 1400 + 2200 * vel, 0.3);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06 * vel, t + 0.13);
  for (const c of [-9, 0, 8]) v.add(osc(a, 'sawtooth', f, c)).connect(lp);
  lp.connect(g).connect(v.g);
  return v;
}
function bass(a, out, t, m, vel) {
  const f = hz(m), v = voice(a, out, t, 0.12), g = a.createGain(), lp = filter(a, 'lowpass', 800, 1);
  lp.frequency.setValueAtTime(f * 9, t); lp.frequency.exponentialRampToValueAtTime(f * 2.2, t + 0.35);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.42 * vel, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
  v.add(osc(a, 'triangle', f), t + 2.8).connect(lp); v.add(osc(a, wave(a, 'brass', (i) => 1 / i), f, 2), t + 2.8).connect(lp);
  lp.connect(g).connect(v.g);
  return v;
}

// Sleigh bells: a strap of little round brass bells, no two alike, each with a pellet rattling about inside. One shake
// throws every pellet against its bell at nearly the same moment, then they bounce and fall back. Worked out once per kind.
// low..high: the bells' pitches; ring: how long they sing, in seconds; shakes: [when, how hard].
const SLEIGH = [
  { bells: 16, low: 2300, high: 4300, ring: 0.13, shakes: [[0, 1], [0.105, 0.4]] }, // one shake, and the strap falling back
  { bells: 14, low: 2400, high: 4500, ring: 0.1, shakes: [[0, 1], [0.09, 0.55], [0.18, 0.8], [0.27, 0.45], [0.36, 0.6], [0.45, 0.3]] }, // a long shake
  { bells: 11, low: 1350, high: 2700, ring: 0.24, shakes: [[0, 1], [0.13, 0.4]] }, // bigger bells
];
const SLEIGH_RATE = 44100, shaken = [];
function shakeStrap({ bells: count, low, high, ring, shakes }) {
  const len = Math.floor((shakes[shakes.length - 1][0] + 0.12 + ring * 5) * SLEIGH_RATE), d = new Float32Array(len);
  const rnd = (p, q) => p + Math.random() * (q - p);
  for (let b = 0; b < count; b++) {
    const f = low * (high / low) ** ((b + Math.random() * 0.8) / count), life = ring * rnd(0.75, 1.25);
    // A slit ball of brass: a clear main tone, a close second one, and a bright edge that dies at once.
    const tones = [[1, 1, 1], [rnd(1.012, 1.02), 0.45, 0.9], [rnd(1.62, 1.74), 0.4, 0.55], [rnd(2.35, 2.55), 0.28, 0.3], [rnd(3.3, 3.6), 0.14, 0.15]];
    for (const [when, hard] of shakes) {
      let at = when + (b < 3 ? rnd(0, 0.003) : rnd(0, 0.028)), loud = hard * rnd(0.55, 1); // a few land right on the beat
      for (let hit = 0; hit < 3; hit++) { // the pellet bounces
        const from = Math.floor(at * SLEIGH_RATE);
        for (const [mul, amp, long] of tones) {
          const w = 2 * Math.PI * f * mul / SLEIGH_RATE, tau = life * long * SLEIGH_RATE, q = Math.exp(-1 / tau);
          if (w > 2.4) continue; // too high to hear
          const c = 2 * q * Math.cos(w), qq = q * q, end = Math.min(len, from + Math.ceil(tau * (5 - hit)));
          let y2 = 0, y1 = amp * loud * Math.sin(w);
          for (let i = from; i < end; i++) { d[i] += y1; const y = c * y1 - qq * y2; y2 = y1; y1 = y; }
        }
        at += rnd(0.012, 0.034); loud *= rnd(0.3, 0.55);
      }
    }
  }
  let top = 0;
  for (let i = 0; i < len; i++) top = Math.max(top, Math.abs(d[i]));
  const fade = Math.floor(len * 0.2);
  for (let i = 0; i < len; i++) d[i] *= Math.min(1, (len - 1 - i) / fade) / top;
  return d;
}
function strap(a, kind) {
  if (!shaken[kind]) { const d = shakeStrap(SLEIGH[kind]); shaken[kind] = a.createBuffer(1, d.length, SLEIGH_RATE); shaken[kind].copyToChannel(d, 0); }
  return shaken[kind];
}
const jingle = (kind) => (a, o, t) => {
  const s = a.createBufferSource(), g = a.createGain();
  s.buffer = strap(a, kind); s.playbackRate.value = 0.985 + Math.random() * 0.03; g.gain.value = 0.5; // never quite the same shake twice
  s.connect(g).connect(o); s.start(t);
};
const drum = (id) => [DRUMS[id].label, DRUMS[id].play];
export const PERCUSSION = {
  kick: drum('kick'), snare: drum('snare'),
  rim: ['Rimshot', (a, o, t) => { thump(a, o, t, 1750, 1650, 0.4, 0.04, 'triangle'); hiss(a, o, t, 'bandpass', 3200, 0.4, 0.03); }],
  clap: ['Clap', (a, o, t) => { for (const dt of [0, 0.012, 0.025]) hiss(a, o, t + dt, 'bandpass', 1500, 0.6, dt > 0.02 ? 0.2 : 0.02, 1.1); }],
  hat: drum('hat'), open: drum('open'), crash: drum('crash'), ride: drum('ride'),
  tom1: drum('tom1'), tom2: drum('tom2'), floor: drum('floor'),
  timpani: ['Timpani', (a, o, t) => { thump(a, o, t, 104, 98, 0.9, 1.7); thump(a, o, t, 157, 148, 0.3, 0.9); hiss(a, o, t, 'lowpass', 500, 0.4, 0.06); }],
  bongoHi: ['High bongo', (a, o, t) => { thump(a, o, t, 430, 370, 0.6, 0.16); hiss(a, o, t, 'bandpass', 1900, 0.15, 0.02); }],
  bongoLo: ['Low bongo', (a, o, t) => { thump(a, o, t, 300, 250, 0.7, 0.22); hiss(a, o, t, 'bandpass', 1300, 0.15, 0.02); }],
  sleigh: ['Sleigh bells', jingle(0)],
  tamb: ['Tambourine', (a, o, t) => { hiss(a, o, t, 'highpass', 6500, 0.3, 0.05); hiss(a, o, t + 0.015, 'bandpass', 9000, 0.4, 0.22, 3); }],
  shaker: ['Shaker', (a, o, t) => { hiss(a, o, t, 'bandpass', 5500, 0.12, 0.05, 1); hiss(a, o, t + 0.035, 'bandpass', 6500, 0.3, 0.07, 1); }],
  triangle: ['Triangle', (a, o, t) => metal(a, o, t, 2650, 1, [[1, 0.06, 0.6], [1.93, 0.09, 1], [2.81, 0.06, 0.8], [4.1, 0.03, 0.5]], 1.8)],
  cowbell: ['Cowbell', (a, o, t) => {
    const b = filter(a, 'bandpass', 1100, 1.2); b.connect(o);
    thump(a, b, t, 562, 560, 0.3, 0.3, 'square'); thump(a, b, t, 845, 843, 0.3, 0.25, 'square');
  }],
  block: ['Wood block', (a, o, t) => { thump(a, o, t, 1050, 960, 0.55, 0.07); thump(a, o, t, 1660, 1600, 0.2, 0.04); }],
};
// The other sounds of each drum: right clicking its name in the music maker goes round them.
const T = thump, N = hiss;
const MORE = {
  kick: [(a, o, t) => { T(a, o, t, 125, 36, 1, 1.1); }, // long and deep
    (a, o, t) => { T(a, o, t, 380, 50, 1, 0.2); N(a, o, t, 'highpass', 3000, 0.3, 0.012); }, // tight and clicky
    (a, o, t) => { T(a, o, t, 92, 50, 0.95, 0.3); N(a, o, t, 'lowpass', 400, 0.3, 0.05); }], // soft and woolly
  snare: [(a, o, t) => { T(a, o, t, 215, 180, 0.5, 0.14); N(a, o, t, 'highpass', 4200, 0.45, 0.13); }, // snappy machine
    (a, o, t) => { T(a, o, t, 185, 115, 0.7, 0.24, 'triangle'); N(a, o, t, 'bandpass', 1500, 0.75, 0.34, 0.5); }, // big and fat
    (a, o, t) => { N(a, o, t, 'bandpass', 4600, 0.5, 0.17, 0.5); N(a, o, t + 0.02, 'bandpass', 3000, 0.25, 0.12, 0.6); }], // brushes
  rim: [(a, o, t) => { T(a, o, t, 820, 780, 0.6, 0.05, 'triangle'); N(a, o, t, 'bandpass', 1800, 0.3, 0.02); }, (a, o, t) => { T(a, o, t, 2500, 2400, 0.45, 0.03, 'square'); }],
  clap: [(a, o, t) => { N(a, o, t, 'bandpass', 2300, 0.8, 0.09, 1.6); }, // one dry clap
    (a, o, t) => { for (let i = 0; i < 6; i++) N(a, o, t + i * 0.013, 'bandpass', 1000 + i * 210, 0.45, i > 4 ? 0.42 : 0.05, 0.9); }], // a crowd
  hat: [(a, o, t) => N(a, o, t, 'highpass', 10500, 0.4, 0.028), (a, o, t) => { N(a, o, t, 'bandpass', 6200, 0.45, 0.09, 2.5); T(a, o, t, 5300, 5200, 0.04, 0.05, 'square'); }],
  open: [(a, o, t) => N(a, o, t, 'highpass', 10000, 0.35, 0.22), (a, o, t) => { N(a, o, t, 'bandpass', 6000, 0.4, 0.8, 2); N(a, o, t, 'highpass', 9000, 0.12, 0.6); }],
  crash: [(a, o, t) => N(a, o, t, 'highpass', 7500, 0.45, 0.6), // small splash
    (a, o, t) => { N(a, o, t, 'bandpass', 3300, 0.5, 2, 0.6); N(a, o, t, 'highpass', 6500, 0.25, 1.9); T(a, o, t, 410, 395, 0.08, 1.6); }], // dark and wide
  ride: [(a, o, t) => metal(a, o, t, 1450, 1, [[1, 0.07, 0.8], [1.51, 0.08, 1], [2.47, 0.07, 0.8], [3.9, 0.05, 0.4]], 1.3), // the bell of it
    (a, o, t) => { N(a, o, t, 'bandpass', 9000, 0.3, 0.35, 2); T(a, o, t, 4100, 4000, 0.05, 0.12); }],
  tom1: [(a, o, t) => T(a, o, t, 420, 150, 0.6, 0.3), (a, o, t) => { T(a, o, t, 270, 225, 0.6, 0.6); N(a, o, t, 'bandpass', 1500, 0.25, 0.04); }],
  tom2: [(a, o, t) => T(a, o, t, 300, 100, 0.65, 0.35), (a, o, t) => { T(a, o, t, 190, 155, 0.65, 0.7); N(a, o, t, 'bandpass', 1200, 0.25, 0.04); }],
  floor: [(a, o, t) => T(a, o, t, 210, 62, 0.8, 0.5), (a, o, t) => { T(a, o, t, 120, 96, 0.8, 0.9); N(a, o, t, 'bandpass', 900, 0.3, 0.05); }],
  timpani: [(a, o, t) => { T(a, o, t, 78, 73, 0.95, 2); T(a, o, t, 117, 110, 0.3, 1); N(a, o, t, 'lowpass', 400, 0.4, 0.06); }, // lower
    (a, o, t) => { for (let i = 0; i < 9; i++) T(a, o, t + i * 0.06, 104, 100, 0.25 + i * 0.05, i > 7 ? 1.3 : 0.2); }], // a roll
  bongoHi: [(a, o, t) => { T(a, o, t, 520, 490, 0.5, 0.07); N(a, o, t, 'bandpass', 2700, 0.4, 0.03); }, (a, o, t) => T(a, o, t, 340, 460, 0.6, 0.24)],
  bongoLo: [(a, o, t) => { T(a, o, t, 350, 320, 0.6, 0.08); N(a, o, t, 'bandpass', 2000, 0.4, 0.03); }, (a, o, t) => T(a, o, t, 215, 175, 0.8, 0.38)],
  sleigh: [jingle(1), jingle(2)], // a long shake; bigger bells
  tamb: [(a, o, t) => { for (let i = 0; i < 4; i++) N(a, o, t + i * 0.035, 'bandpass', 9200, 0.4, 0.07, 3); }, (a, o, t) => { T(a, o, t, 330, 270, 0.4, 0.1); N(a, o, t, 'bandpass', 8000, 0.45, 0.3, 2.5); }],
  shaker: [(a, o, t) => N(a, o, t, 'highpass', 8500, 0.25, 0.05), (a, o, t) => { N(a, o, t, 'bandpass', 3300, 0.2, 0.08, 1); N(a, o, t + 0.05, 'bandpass', 4000, 0.4, 0.12, 1); }],
  triangle: [(a, o, t) => metal(a, o, t, 2650, 1, [[1, 0.07, 1], [1.93, 0.1, 1], [2.81, 0.06, 0.8]], 0.14), (a, o, t) => metal(a, o, t, 1900, 1, [[1, 0.07, 0.8], [2.1, 0.09, 1], [3.3, 0.05, 0.7]], 2.6)],
  cowbell: [(a, o, t) => metal(a, o, t, 400, 1, [[1, 0.25, 1], [1.52, 0.2, 0.8], [2.6, 0.12, 0.5], [4.3, 0.06, 0.2]], 0.5), (a, o, t) => { T(a, o, t, 1130, 1125, 0.14, 0.2, 'square'); T(a, o, t, 1690, 1685, 0.1, 0.14, 'square'); }],
  block: [(a, o, t) => { T(a, o, t, 620, 560, 0.65, 0.09); T(a, o, t, 1010, 960, 0.2, 0.05); }, (a, o, t) => { T(a, o, t, 1750, 1650, 0.45, 0.05); T(a, o, t + 0.07, 1350, 1270, 0.4, 0.06); }],
};
export const KIT = {}; // which sound each drum is on, 0 being its first
export const soundsOf = (id) => 1 + (MORE[id]?.length || 0);
function percussion(a, out, t, id, vel, kit = KIT) {
  const g = a.createGain(); g.gain.value = 0.75 * vel; g.connect(out);
  (MORE[id]?.[(kit[id] || 0) - 1] || PERCUSSION[id][1])(a, g, t);
  return { off() {} };
}

// Top to bottom on the roll. Pitched ones go from `low` to `high`; `base` is where the computer keys start.
export const SECTIONS = [
  { id: 'piano', name: 'Piano', color: '#6fb7ff', low: 36, high: 96, base: 60, play: piano },
  { id: 'perc', name: 'Percussion', color: '#ff9d5c', keys: Object.keys(PERCUSSION), play: percussion },
  { id: 'bells', name: 'Bells', color: '#ffe066', low: 72, high: 96, base: 72, play: bells },
  { id: 'church', name: 'Church Bells', color: '#d9a6ff', low: 48, high: 72, base: 48, play: church },
  { id: 'trumpet', name: 'Trumpets', color: '#ff7f8e', low: 52, high: 84, base: 60, play: trumpet },
  { id: 'strings', name: 'Strings', color: '#7fe0a8', low: 36, high: 84, base: 60, play: strings },
  { id: 'bass', name: 'Bass', color: '#8f9cff', low: 28, high: 55, base: 36, play: bass },
];
export function click(a, out, t, strong) { thump(a, out, t, strong ? 1800 : 1200, strong ? 1700 : 1150, 0.35, 0.04); }
