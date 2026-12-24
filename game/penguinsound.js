import { audioCtx, playSparkNoise, soundAt, soundReady } from './sound.js';

// "Wenk!" The penguins' one word, in the style of the Ice King's penguins: a short, nasal, honking little voice.
// A buzzy falsetto is pushed through moving mouth shapes: a closed "w" opening into a flat "eh", pinched through the
// nose into "n", then cut dead by a click of a "k".
function wenk(t, vol, pitch, len, to) {
  const a = audioCtx(), f = 345 * pitch, end = t + len;
  const voice = a.createGain(), out = a.createGain();
  for (const [type, det, v] of [['sawtooth', 0, 0.7], ['square', 9, 0.3]]) {
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.detune.value = det; g.gain.value = v;
    o.frequency.setValueAtTime(f * 0.8, t);
    o.frequency.linearRampToValueAtTime(f * 1.22, t + len * 0.3);
    o.frequency.linearRampToValueAtTime(f * 1.1, t + len * 0.65);
    o.frequency.linearRampToValueAtTime(f * 0.86, end);
    o.connect(g).connect(voice); o.start(t); o.stop(end + 0.03);
  }
  // [w, eh, n] for each resonance of the mouth, then its sharpness and loudness.
  for (const [w, eh, n, q, v] of [[320, 720, 380, 4, 1], [750, 1850, 2250, 7, 1.3], [2300, 2750, 2850, 9, 0.7], [1050, 1100, 1150, 8, 0.45]]) {
    const b = a.createBiquadFilter(), g = a.createGain();
    b.type = 'bandpass'; b.Q.value = q; g.gain.value = v;
    b.frequency.setValueAtTime(w, t);
    b.frequency.exponentialRampToValueAtTime(eh, t + len * 0.32);
    b.frequency.setValueAtTime(eh, t + len * 0.55);
    b.frequency.exponentialRampToValueAtTime(n, t + len * 0.85);
    voice.connect(b).connect(g).connect(out);
  }
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(vol * 0.35, t + 0.025);
  out.gain.linearRampToValueAtTime(vol, t + len * 0.32);
  out.gain.linearRampToValueAtTime(vol * 0.5, t + len * 0.85);
  out.gain.linearRampToValueAtTime(0.0001, end);
  out.connect(to);
  playSparkNoise(end + 0.02, 2300, 1700, Math.max(0.001, vol * 0.3), 0.035, 2, to); // the "k"
}

// kind: 'chat' (one to three lazy wenks), 'angry' (quick and shrill), 'hurt' (one sharp one), 'die' (long and sinking).
export function playWenk(kind = 'chat', distance = 0, voice = 1, at = null) {
  const near = Math.max(0, 1 - distance / 24);
  if (!near || !soundReady()) return;
  const to = soundAt(at, 0), t = audioCtx().currentTime + 0.01, v = near * near, r = () => 0.95 + Math.random() * 0.1;
  if (kind === 'die') { wenk(t, 0.15 * v, voice * 1.15, 0.2, to); wenk(t + 0.27, 0.12 * v, voice * 0.78, 0.5, to); return; }
  if (kind === 'hurt') { wenk(t, 0.17 * v, voice * 1.35 * r(), 0.16, to); return; }
  const angry = kind === 'angry', n = angry ? 2 + Math.floor(Math.random() * 2) : 1 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) wenk(t + i * (angry ? 0.2 : 0.34), (angry ? 0.14 : 0.1) * v, voice * (angry ? 1.22 : 1) * r(), angry ? 0.15 : 0.23, to);
}
