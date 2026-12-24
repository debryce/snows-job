// What the night animals sound like: huskies howl, bark, snarl and grumble; the polar bear roars, growls and groans.
// Every sound comes from where the animal is ({ x, z }).
import { audioCtx, soundAt, soundReady } from './sound.js';
import { throat } from './yetisound.js';

const rnd = (a, b) => a + Math.random() * (b - a);

// The dogs take turns: only one dog sound plays at a time. A bite or a hit grumble (cut) silences whatever was playing;
// anything else is skipped while another is still going. Returns where to play it, or null.
let dogNow = null; // { at, gate, end }
function hush() { if (dogNow) dogNow.gate.gain.setTargetAtTime(0, audioCtx().currentTime, 0.015); dogNow = null; }
function dogTurn(at, dur, cut = false, rolloff = 1) {
  const a = audioCtx();
  if (dogNow && a.currentTime < dogNow.end) { if (!cut) return null; hush(); }
  const gate = a.createGain(); gate.connect(soundAt(at, rolloff));
  dogNow = { at, gate, end: a.currentTime + dur + 0.1 };
  return gate;
}
// A dog that has been killed stops making any sound.
export function quietDog(at) { if (dogNow?.at === at) hush(); }

// A dog's voice: a bright buzz through two mouth resonances. f: pitch points [time 0-1, Hz].
function voice({ to, vol, dur, f, mouth, q = 3, vibrato = 0, attack = 0.1, delay = 0 }) {
  const a = audioCtx(), t = a.currentTime + 0.01 + delay, end = t + dur, out = a.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(vol, t + dur * attack);
  out.gain.setValueAtTime(vol, t + dur * 0.6);
  out.gain.exponentialRampToValueAtTime(0.0001, end);
  out.connect(to);
  const formants = [[1, 1], [2.3, 0.5]].map(([mul, v]) => {
    const b = a.createBiquadFilter(), g = a.createGain();
    b.type = 'bandpass'; b.Q.value = q; g.gain.value = v;
    mouth.forEach(([k, hz], i) => b.frequency[i ? 'linearRampToValueAtTime' : 'setValueAtTime'](hz * mul, t + k * dur));
    b.connect(g).connect(out);
    return b;
  });
  for (const [type, det, v] of [['sawtooth', 0, 0.5], ['triangle', 6, 0.9]]) {
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.detune.value = det; g.gain.value = v;
    f.forEach(([k, hz], i) => o.frequency[i ? 'linearRampToValueAtTime' : 'setValueAtTime'](hz, t + k * dur));
    if (vibrato) {
      const l = a.createOscillator(), lg = a.createGain();
      l.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(vibrato, end);
      l.connect(lg).connect(o.detune); l.start(t); l.stop(end + 0.05);
    }
    o.connect(g); for (const b of formants) g.connect(b);
    o.start(t); o.stop(end + 0.05);
  }
}

let hiss = null, grit = null, howlWave = null;
function setup(a) {
  if (hiss) return;
  hiss = a.createBuffer(1, a.sampleRate, a.sampleRate);
  const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  grit = new Float32Array(257); for (let i = 0; i < 257; i++) grit[i] = Math.tanh((i / 128 - 1) * 3);
  // A howl is almost a pure whistle-like tone with only a few soft overtones.
  howlWave = a.createPeriodicWave(new Float32Array(6), new Float32Array([0, 1, 0.34, 0.13, 0.05, 0.02]));
}
// Smooth curve through [time 0-1, value] points.
const curveOf = (pts, n, wobble = () => 0) => Float32Array.from({ length: n }, (_, i) => {
  const k = i / (n - 1); let j = 1; while (j < pts.length - 1 && pts[j][0] < k) j++;
  const [k0, v0] = pts[j - 1], [k1, v1] = pts[j], u = Math.min(1, Math.max(0, (k - k0) / (k1 - k0)));
  return (v0 + (v1 - v0) * u * u * (3 - 2 * u)) * (1 + wobble(k));
});

// "Ow-oooooooo": scoops up, breaks to its top note, holds it drifting a little, then slides down and fades.
// Faint echoes off the globe make it sound far away.
export function playHowl(at, pitch = 1) {
  if (!soundReady()) return;
  const a = audioCtx(), dur = rnd(3.4, 4.6), to = dogTurn(at, dur, false, 0.8);
  if (!to) return;
  setup(a);
  const t = a.currentTime + 0.02, p = pitch * rnd(0.92, 1.08), ph = rnd(0, 6), top = rnd(500, 560) * p;
  const out = a.createGain(), low = a.createBiquadFilter();
  out.gain.value = 0;
  out.gain.setValueCurveAtTime(curveOf([[0, 0], [0.1, 0.07], [0.22, 0.13], [0.6, 0.12], [0.85, 0.05], [1, 0]], 120), t, dur);
  low.type = 'lowpass'; low.Q.value = 0.8;
  low.frequency.setValueCurveAtTime(curveOf([[0, 500], [0.14, 1500], [0.3, 950], [0.75, 800], [1, 420]], 60), t, dur);
  low.connect(out); out.connect(to);
  for (const [delay, v] of [[0.23, 0.28], [0.47, 0.14]]) {
    const d = a.createDelay(1), g = a.createGain(); d.delayTime.value = delay; g.gain.value = v;
    out.connect(d).connect(g).connect(to);
  }
  const o = a.createOscillator(); o.setPeriodicWave(howlWave);
  o.frequency.setValueCurveAtTime(curveOf([[0, 270 * p], [0.12, 430 * p], [0.16, top * 1.06], [0.3, top], [0.62, top * 0.95], [1, 300 * p]], 240,
    (k) => 0.008 * Math.sin(k * 17 + ph) + 0.006 * Math.sin(k * dur * 27 + ph) * Math.max(0, k - 0.35)), t, dur);
  o.connect(low); o.start(t); o.stop(t + dur);
  // A little breath in it.
  const n = a.createBufferSource(), bp = a.createBiquadFilter(), ng = a.createGain();
  n.buffer = hiss; n.loop = true; bp.type = 'bandpass'; bp.frequency.value = top * 2; bp.Q.value = 2; ng.gain.value = 0.05;
  n.connect(bp).connect(ng).connect(out); n.start(t); n.stop(t + dur);
}

// One "woof": a hard, rough burst from the chest. The mouth snaps open and shut, with a cough of breath in it.
function woof(to, pitch, delay, vol) {
  const a = audioCtx(); setup(a);
  const dur = rnd(0.15, 0.2), t = a.currentTime + 0.01 + delay, end = t + dur;
  const out = a.createGain(), drive = a.createWaveShaper(); drive.curve = grit;
  out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  out.gain.setValueAtTime(vol, t + 0.05); out.gain.exponentialRampToValueAtTime(0.0001, end);
  out.connect(to);
  for (const [open, shut, q, v] of [[720, 380, 2.2, 1], [1350, 850, 3, 0.6], [2700, 2100, 3, 0.18]]) {
    const b = a.createBiquadFilter(), g = a.createGain(); b.type = 'bandpass'; b.Q.value = q; g.gain.value = v;
    b.frequency.setValueAtTime(shut, t); b.frequency.exponentialRampToValueAtTime(open, t + 0.035); b.frequency.exponentialRampToValueAtTime(shut, end);
    drive.connect(b).connect(g).connect(out);
  }
  const o = a.createOscillator(), og = a.createGain(), rough = a.createOscillator(), rg = a.createGain();
  o.type = 'sawtooth'; og.gain.value = 0.6;
  o.frequency.setValueAtTime(170 * pitch, t); o.frequency.exponentialRampToValueAtTime(310 * pitch, t + 0.035); o.frequency.exponentialRampToValueAtTime(130 * pitch, end);
  rough.frequency.value = rnd(62, 85); rg.gain.value = 55 * pitch; rough.connect(rg).connect(o.frequency); // hoarse, not a clean note
  o.connect(og).connect(drive); o.start(t); o.stop(end + 0.02); rough.start(t); rough.stop(end + 0.02);
  const n = a.createBufferSource(), ng = a.createGain(); n.buffer = hiss; n.loop = true; ng.gain.value = 0.45;
  n.connect(ng).connect(drive); n.start(t, Math.random() * 0.8); n.stop(end + 0.02);
}
export function playBark(at, pitch = 1) {
  if (!soundReady()) return;
  const n = 1 + Math.floor(Math.random() * 3), gap = rnd(0.3, 0.46), to = dogTurn(at, (n - 1) * gap + 0.2);
  if (!to) return;
  for (let i = 0, delay = 0; i < n; i++, delay += gap) woof(to, pitch * rnd(0.93, 1.07), delay, rnd(0.15, 0.2));
}
export function playYelp(at, pitch = 1) {
  if (!soundReady()) return;
  const dur = rnd(0.28, 0.4), to = dogTurn(at, dur, true);
  throat({ to, vol: 0.12, dur, f: [[0, 92 * pitch], [0.35, 125 * pitch], [1, 68 * pitch]], mouth: [[0, 390], [0.45, 610], [1, 320]], breath: 0.34, flutter: 25, depth: 0.65, attack: 0.12 });
}
export function playSnarl(at, pitch = 1, biting = false) {
  if (!soundReady()) return;
  const dur = rnd(0.5, 0.8), to = dogTurn(at, dur, biting);
  if (!to) return;
  throat({ to, vol: 0.15, dur, f: [[0, 105 * pitch], [0.5, 150 * pitch], [1, 95 * pitch]], mouth: [[0, 480], [0.5, 950], [1, 520]], breath: 0.45, flutter: 32, depth: 0.55 });
}

export function playBearRoar(at) {
  if (!soundReady()) return;
  throat({ at, vol: 0.28, rolloff: 0.8, dur: rnd(1.3, 1.7), f: [[0, 95], [0.2, 180], [0.55, 155], [1, 70]], mouth: [[0, 340], [0.22, 900], [0.65, 700], [1, 320]], breath: 0.5, flutter: 36 });
}
export function playBearGrowl(at) {
  if (!soundReady()) return;
  throat({ at, vol: 0.18, dur: rnd(0.7, 1.2), f: [[0, 74], [0.4, 100], [1, 60]], mouth: [[0, 300], [0.5, 560], [1, 320]], breath: 0.5, flutter: 27, depth: 0.5 });
}
export function playBearGroan(at, dying = false) {
  if (!soundReady()) return;
  throat({ at, vol: 0.24, dur: dying ? 1.7 : 0.45, f: [[0, 170], [0.3, 140], [1, dying ? 42 : 95]], mouth: [[0, 800], [0.4, 600], [1, 260]], breath: 0.4, flutter: 22 });
}
