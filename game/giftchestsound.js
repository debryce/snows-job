import { audioCtx, playSparkNoise, soundReady } from './sound.js';

// The unopened present's call: a steady, glassy, choir-like shimmer with little chimes glinting over it,
// getting louder as the player comes near and panning toward where it is.
const RANGE = 20;
let hum = null, refresh = 0, chime = 0;

function build(a) {
  const out = a.createGain(), pan = a.createStereoPanner();
  out.gain.value = 0;
  out.connect(pan).connect(a.destination);
  // A bright, open major chord; each note is a slightly detuned pair that swells at its own pace.
  [[440, 0.3], [659.25, 0.26], [880, 0.22], [1108.73, 0.15], [1318.5, 0.12], [1760, 0.06]].forEach(([f, v], i) => {
    const g = a.createGain(), lfo = a.createOscillator(), depth = a.createGain();
    g.gain.value = v * 0.6; lfo.frequency.value = 0.55 + i * 0.23; depth.gain.value = v * 0.38;
    lfo.connect(depth).connect(g.gain); g.connect(out); lfo.start();
    for (const det of [-5, 5]) {
      const o = a.createOscillator(); o.type = i < 2 ? 'triangle' : 'sine';
      o.frequency.value = f; o.detune.value = det; o.connect(g); o.start();
    }
  });
  return { out, pan };
}

// count: how many unopened ones are close by; a whole pile of them sings louder than one.
export function updateGiftShimmer(dt, distance, side, count = 1) {
  if (!soundReady()) return;
  const near = Math.max(0, 1 - distance / RANGE);
  if (!hum && !near) return;
  const a = audioCtx(), now = a.currentTime;
  hum ??= build(a);
  refresh -= dt; chime -= dt;
  if (refresh <= 0) {
    refresh = 0.12;
    const g = hum.out.gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(near * near * 0.013 * Math.min(1.8, 1 + Math.max(0, count - 1) * 0.1), now, 0.12);
    g.setTargetAtTime(0, now + 0.5, 0.15); // fades by itself if the game is paused or the player goes elsewhere
    hum.pan.pan.setTargetAtTime(side * 0.7 * Math.min(1, distance / 2), now, 0.08);
  }
  if (chime <= 0 && near) {
    chime = 0.26 + Math.random() * 0.38;
    const notes = [1760, 2217.5, 2637, 3520, 4434.9], o = a.createOscillator(), g = a.createGain();
    o.frequency.value = notes[Math.floor(Math.random() * notes.length)];
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.16 + Math.random() * 0.14, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
    o.connect(g).connect(hum.out); o.start(now); o.stop(now + 0.75);
  }
}

export function stopGiftShimmer() {
  if (!hum) return;
  const a = audioCtx(), g = hum.out.gain;
  g.cancelScheduledValues(a.currentTime); g.setTargetAtTime(0, a.currentTime, 0.06);
}

// Opening: a small papery pop as the lid comes free, an airy whoosh, then a sparkling run up as the item rises.
export function playGiftOpen() {
  const a = audioCtx(), t = a.currentTime;
  const o = a.createOscillator(), og = a.createGain();
  o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(420, t + 0.07);
  og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.2, t + 0.008); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
  o.connect(og).connect(a.destination); o.start(t); o.stop(t + 0.14);
  for (let i = 0; i < 4; i++) playSparkNoise(t + i * 0.03, 2600 + i * 500, 2600 + i * 500, 0.06, 0.05, 1);
  playSparkNoise(t + 0.1, 350, 2600, 0.2, 0.75, 1.1);
  [880, 1108.73, 1318.5, 1760, 2217.5, 2637].forEach((f, i) => {
    const s = t + 0.42 + i * 0.075, c = a.createOscillator(), g = a.createGain();
    c.type = i % 2 ? 'sine' : 'triangle'; c.frequency.value = f;
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.06, s + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.9);
    c.connect(g).connect(a.destination); c.start(s); c.stop(s + 0.95);
  });
}
