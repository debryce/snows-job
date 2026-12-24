// Synthesized sound effects.
let ctx = null;
let noise = null;

function prepareAudio() {
  if (!ctx) {
    // A slightly bigger buffer than the default, so sound doesn't drop out while the PC is busy loading a new version.
    ctx = new AudioContext({ latencyHint: 0.045 });
    ctx.addEventListener('statechange', () => { if (!held && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {}); });
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return ctx;
}

function audio() {
  prepareAudio();
  if (!held && ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export const gameAudio = () => audio(); // for sounds kept in files of their own
// The pause menu holds all game sound: the context is frozen (everything picks up where it left off on resume).
let held = false;
export function holdAudio(on) {
  if (held === !!on) return;
  held = !!on;
  for (const c of [ctx, window.__audioCtx]) {
    if (!c || c.state === 'closed') continue;
    (held ? c.suspend() : c.resume()).catch(() => {});
  }
}
// Build the context and shared noise buffer while the game loads. Browsers keep the
// context suspended until the first gesture, but the first punch no longer has to do
// this relatively expensive setup before its whoosh can begin.
try { prepareAudio(); } catch { /* A gesture listener below will retry on strict browsers. */ }
// If the sound ever stops by itself, start it again: wake a sleeping context, and restart one whose clock stands still.
let lastClock = -1, stuck = 0;
setInterval(() => {
  if (!ctx || ctx.state === 'closed' || held) return;
  if (ctx.state !== 'running') { stuck = 0; ctx.resume().catch(() => {}); return; }
  stuck = ctx.currentTime === lastClock ? stuck + 1 : 0;
  lastClock = ctx.currentTime;
  if (stuck >= 2) { stuck = 0; ctx.suspend().catch(() => {}); } // the statechange listener resumes it
}, 400);
document.addEventListener('mousedown', () => audio());
document.addEventListener('keydown', () => audio());

function env(gain, t, peak, decay) {
  gain.gain.setValueAtTime(peak, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + decay);
}

// Short filtered noise burst at time t, routed to out.
function burst(a, out, t, type, freq, q, vol, dur, rate = 1) {
  const src = a.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = rate;
  const f = a.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * Math.max(0, 0.9 - dur / rate), dur + 0.05);
  return src;
}

// Reverb made from a decaying noise impulse, like a big hall (the snow globe).
let room = null;
function roomBus(a) {
  if (room) return room;
  const len = Math.floor(a.sampleRate * 1.6);
  const ir = a.createBuffer(2, len, a.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.5);
  }
  const conv = a.createConvolver();
  conv.buffer = ir;
  const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2500;
  const wet = a.createGain(); wet.gain.value = 0.35;
  room = a.createGain();
  room.connect(conv).connect(lp).connect(wet).connect(a.destination);
  return room;
}

// A simple swept tone: frequency f0 sliding to f1 over dur seconds.
function tone(type, f0, f1, dur, vol) {
  const a = audio(), t = a.currentTime;
  const o = a.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = a.createGain();
  env(g, t, vol, dur);
  o.connect(g).connect(a.destination);
  o.start(t); o.stop(t + dur + 0.02);
}

export const playMonsterDie = () => tone('sawtooth', 700, 80, 0.35, 0.12);
// The player getting hurt: a dull thump and a short, breathy "uh", a little different each time.
// soft: a small hurt, like poison or the heat of the fire: just the "uh", quieter.
export function playHurt(soft = false) {
  const a = audio(), t = a.currentTime + 0.005, p = 0.92 + Math.random() * 0.18, vol = soft ? 0.55 : 1.45;
  const out = a.createGain(); out.gain.value = vol; out.connect(a.destination);
  if (!soft) {
    burst(a, out, t, 'lowpass', 430 * p, 0.7, 0.7, 0.14);
    burst(a, out, t, 'bandpass', 1050 * p, 1.2, 0.2, 0.09, 1.15);
  }
  const o = a.createOscillator(), g = a.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(205 * p, t); o.frequency.exponentialRampToValueAtTime(118 * p, t + 0.2);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(soft ? 0.3 : 0.4, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.21);
  for (const [f, q, v] of [[620, 5, 1], [1150, 7, 0.5]]) { // the vowel
    const b = a.createBiquadFilter(), k = a.createGain();
    b.type = 'bandpass'; b.frequency.value = f * p; b.Q.value = q; k.gain.value = v;
    o.connect(b).connect(k).connect(g);
  }
  g.connect(out); o.start(t); o.stop(t + 0.23);
}

// A short, voiced "bleh" when the player dies: a lip-pop followed by a
// descending, deliberately unimpressive vowel.
export function playDeath() {
  const a = audio(), t = a.currentTime + 0.015, out = a.createGain();
  out.gain.value = 0.75; out.connect(a.destination);
  burst(a, out, t, 'lowpass', 700, 0.8, 0.22, 0.045);
  const o = a.createOscillator(), voice = a.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(155, t + 0.025);
  o.frequency.exponentialRampToValueAtTime(82, t + 0.48);
  voice.gain.setValueAtTime(0.0001, t);
  voice.gain.exponentialRampToValueAtTime(0.32, t + 0.045);
  voice.gain.setValueAtTime(0.28, t + 0.25);
  voice.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
  for (const [f, q, v] of [[520, 5, 1], [1450, 7, 0.46], [2350, 9, 0.14]]) {
    const formant = a.createBiquadFilter(), level = a.createGain();
    formant.type = 'bandpass'; formant.frequency.value = f; formant.Q.value = q; level.gain.value = v;
    o.connect(formant).connect(level).connect(voice);
  }
  voice.connect(out); o.start(t); o.stop(t + 0.52);
}
export const playMonsterBite = () => tone('square', 300, 120, 0.12, 0.08);

// The last of the candy: a longer, airy swoosh that rises and falls away, just after the throw itself.
export function playRunOut() {
  const a = audio(), t = a.currentTime + 0.16, src = a.createBufferSource(), filt = a.createBiquadFilter(), g = a.createGain();
  src.buffer = noise; src.loop = true;
  filt.type = 'bandpass'; filt.Q.value = 1.4;
  filt.frequency.setValueAtTime(450, t);
  filt.frequency.exponentialRampToValueAtTime(2600, t + 0.18);
  filt.frequency.exponentialRampToValueAtTime(260, t + 0.55);
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(0.42, t + 0.17);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.56);
  src.connect(filt).connect(g).connect(a.destination);
  src.start(t, Math.random() * 0.5); src.stop(t + 0.6);
}
// `volume` 0..1: quieter for things further off.
export function playWhoosh(volume = 1) {
  if (volume <= 0.01) return;
  const a = audio(), t = a.currentTime;
  const src = a.createBufferSource();
  src.buffer = noise;
  const filt = a.createBiquadFilter();
  filt.type = 'bandpass';
  filt.Q.value = 2;
  filt.frequency.setValueAtTime(500, t);
  filt.frequency.exponentialRampToValueAtTime(1800, t + 0.15);
  const g = a.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(0.25 * volume, t + 0.06);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  src.connect(filt).connect(g).connect(a.destination);
  src.start(t, Math.random() * 0.5, 0.2);
}

export const playPunchHit = () => tone('sine', 160, 50, 0.12, 0.6);

export function playGlassBreak() {
  const a = audio(), t = a.currentTime, out = a.createGain();
  out.gain.value = 0.32; out.connect(a.destination); out.connect(roomBus(a));
  burst(a, out, t, 'highpass', 1800, 0.7, 0.7, 0.22, 1.4);
  for (let i = 0; i < 6; i++) {
    const o = a.createOscillator(), g = a.createGain(), s = t + i * 0.018;
    o.type = 'triangle'; o.frequency.value = 1500 + i * 370;
    g.gain.setValueAtTime(0.18, s); g.gain.exponentialRampToValueAtTime(0.001, s + 0.11 + i * 0.018);
    o.connect(g).connect(out); o.start(s); o.stop(s + 0.16);
  }
}

// The globe's glass giving way: a huge sharp crack, splinters racing outward, a deep boom and falling glass.
export function playHugeCrack() {
  const a = audio(), t = a.currentTime + 0.01, out = a.createGain();
  out.gain.value = 0.9; out.connect(a.destination); out.connect(roomBus(a));
  burst(a, out, t, 'highpass', 900, 0.7, 0.9, 0.09);
  burst(a, out, t, 'bandpass', 2200, 0.8, 0.9, 0.2);
  burst(a, out, t + 0.015, 'lowpass', 700, 0.7, 0.9, 0.5);
  let s = t + 0.07;
  for (let i = 0; i < 12; i++) { // the crack running through the glass, snap after snap
    burst(a, out, s, 'bandpass', 1400 + Math.random() * 3200, 2, 0.75 * (1 - i / 15), 0.035 + Math.random() * 0.05);
    s += 0.025 + Math.random() * 0.03 + i * 0.004;
  }
  burst(a, out, t + 0.12, 'highpass', 2600, 0.7, 0.3, 1.5, 0.6);
  playBigThud(0.8);
}


// Happy little chime when a painting is saved.
export function playSaved() {
  const a = audio(), t = a.currentTime;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    const o = a.createOscillator();
    o.type = 'triangle';
    o.frequency.value = f;
    const g = a.createGain();
    const s = t + i * 0.08;
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(0.18, s + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, s + 0.5);
    o.connect(g).connect(a.destination);
    o.start(s); o.stop(s + 0.55);
  });
}

export function playDoor(opening, hall = true, vol = 0.3) {
  const a = audio(), t = a.currentTime;
  const out = a.createGain(); out.gain.value = vol;
  out.connect(a.destination); if (hall) out.connect(roomBus(a));
  // Latch click.
  const lt = opening ? t : t + 0.32;
  burst(a, out, lt, 'bandpass', 2600, 3, 0.35, 0.025);
  burst(a, out, lt + 0.035, 'bandpass', 1900, 3, 0.2, 0.02);
  // Soft air swish as the door swings.
  const src = a.createBufferSource(); src.buffer = noise;
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.5;
  const st = opening ? t + 0.05 : t;
  f.frequency.setValueAtTime(opening ? 350 : 700, st);
  f.frequency.linearRampToValueAtTime(opening ? 700 : 350, st + 0.35);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, st);
  g.gain.linearRampToValueAtTime(0.25, st + 0.15);
  g.gain.linearRampToValueAtTime(0.0001, st + 0.4);
  src.connect(f).connect(g).connect(out);
  src.start(st, Math.random() * 0.4, 0.45);
  if (!opening) {
    // Gentle hollow wooden knock as it shuts.
    const th = t + 0.3;
    const k = a.createOscillator(); k.type = 'sine';
    k.frequency.setValueAtTime(140, th); k.frequency.exponentialRampToValueAtTime(90, th + 0.12);
    const kg = a.createGain(); env(kg, th, 0.5, 0.16);
    k.connect(kg).connect(out); k.start(th); k.stop(th + 0.18);
    burst(a, out, th, 'lowpass', 600, 0.7, 0.3, 0.08);
  }
}

// One small pop of a crackling fire.
export function playCrackle(vol) {
  if (!ctx || ctx.state !== 'running') return;
  const a = ctx, t = a.currentTime;
  burst(a, a.destination, t, 'bandpass', 1500 + Math.random() * 3500, 1.5, vol * (0.3 + Math.random() * 0.7), 0.01 + Math.random() * 0.03, 0.5 + Math.random());
}

// The shared packed-snow footstep. Weight lowers the crunch and adds body without changing its character.
function snowStep(a, out, t, weight = 0) {
  const len = 0.09 + weight * 0.035 + Math.random() * 0.035;
  // Two close, dull compressions give the characteristic packed-snow "crrk".
  burst(a, out, t, 'bandpass', 750 - weight * 250 + Math.random() * 250, 0.8, 0.045 + weight * 0.025, len, 0.65 - weight * 0.08);
  burst(a, out, t + 0.018, 'bandpass', 1250 - weight * 320 + Math.random() * 350, 1.1, 0.025 + weight * 0.01, len * 0.72, 0.8 - weight * 0.08);
  // A few tiny ice grains, kept low enough not to resemble dry leaves.
  const n = 4 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) {
    burst(a, out, t + 0.008 + Math.random() * len * 0.65, 'bandpass', 1800 - weight * 300 + Math.random() * 1200, 1.8,
      0.006 + Math.random() * 0.005, 0.004 + Math.random() * 0.006, 0.65 + Math.random() * 0.25);
  }
}

// A small, muffled compression of powdery snow: short and granular, without a leafy hiss.
export function playStep(vol = 1) {
  if (!ctx || ctx.state !== 'running') return;
  const a = ctx, t = a.currentTime, out = a.createGain();
  out.gain.value = vol * (0.13 + Math.random() * 0.03); out.connect(a.destination);
  snowStep(a, out, t);
}

// Santa's boot on a wooden floor: a heavy heel thud and a leathery knock, with little sleigh bells jingling on the cuff.
export function playSantaStep(vol = 1, at = null) {
  if (!ctx || ctx.state !== 'running') return;
  const a = ctx, t = a.currentTime, out = a.createGain();
  out.gain.value = vol * (0.3 + Math.random() * 0.04); out.connect(at ? soundAt(at, 0.8) : a.destination);
  const thud = a.createOscillator(), g = a.createGain();
  thud.type = 'sine'; thud.frequency.setValueAtTime(110, t); thud.frequency.exponentialRampToValueAtTime(42, t + 0.16);
  env(g, t, 0.9, 0.2); thud.connect(g).connect(out); thud.start(t); thud.stop(t + 0.22);
  burst(a, out, t, 'lowpass', 700, 0.8, 0.5, 0.07); // heel knock
  burst(a, out, t + 0.03, 'bandpass', 1800, 1.5, 0.12, 0.05); // leather creak
  bootBells(a, out, t + 0.02);
}
// A strap of little brass sleigh bells giving one soft "ching" with every step. The shakes are worked out once, as finished
// recordings: each bell swells in and rings all the way down to silence, so nothing clicks or gets cut off.
const BOOT_BELLS = [2130, 2390, 2610, 2870, 3190, 3420], SHAKES = 4, shakes = [];
let lastShake = -1;
function makeShake(a) {
  const rate = a.sampleRate, buf = a.createBuffer(1, Math.ceil(rate * 0.85), rate), out = buf.getChannelData(0);
  const knock = (at, f0, vol) => {
    for (const [m, k, ring] of [[1, 1, 0.1], [1.48, 0.45, 0.07], [2.09, 0.22, 0.045]]) {
      const from = Math.floor(at * rate), n = Math.min(out.length - from, Math.floor(ring * 7 * rate));
      const w = 2 * Math.PI * f0 * m / rate, turn = 2 * Math.cos(w), fall = Math.exp(-1 / (ring * rate)), rise = 0.004 * rate;
      let s0 = 0, s1 = Math.sin(w), e = vol * k; // a sine, one step at a time
      for (let i = 0; i < n; i++) {
        out[from + i] += s0 * e * Math.min(1, i / rise) * Math.min(1, (n - i) / rise);
        const s2 = turn * s1 - s0; s0 = s1; s1 = s2; e *= fall;
      }
    }
  };
  // The whole strap together as the boot lands, then a lighter shake as it settles.
  for (const f of BOOT_BELLS) {
    const f0 = f * (0.99 + Math.random() * 0.02);
    knock(Math.random() * 0.03, f0, 0.03);
    knock(0.11 + Math.random() * 0.04, f0, 0.014);
  }
  return buf;
}
function bootBells(a, out, t) {
  lastShake = (lastShake + 1 + Math.floor(Math.random() * (SHAKES - 1))) % SHAKES; // never the same one twice running
  const src = a.createBufferSource(), g = a.createGain();
  src.buffer = shakes[lastShake] ??= makeShake(a);
  src.playbackRate.value = 0.98 + Math.random() * 0.04;
  g.gain.value = 0.8 + Math.random() * 0.2;
  src.connect(g).connect(out); src.start(t);
}

// The same snow crunch as the player, positioned at a dog's paws and pitched down for its extra weight.
export function playDogStep(at) {
  if (!ctx || ctx.state !== 'running' || !at || Math.hypot(at.x - ears.x, at.z - ears.z) > 34) return;
  const a = ctx, t = a.currentTime, out = a.createGain();
  out.gain.value = 0.22 + Math.random() * 0.025; out.connect(soundAt(at, 1.15));
  snowStep(a, out, t, 0.75);
  const thud = a.createOscillator(), g = a.createGain();
  thud.type = 'sine'; thud.frequency.setValueAtTime(95, t); thud.frequency.exponentialRampToValueAtTime(55, t + 0.1);
  env(g, t, 0.09, 0.12); thud.connect(g).connect(out); thud.start(t); thud.stop(t + 0.13);
}

// Slow, weighty Yeti footfall, panned from his position in the snow.
export function playYetiStep(source, listener, yaw = 0) {
  if (!ctx || ctx.state !== 'running' || !source || !listener) return;
  const dx = source.x - listener.x, dz = source.z - listener.z, d = Math.hypot(dx, dz);
  if (d > 55) return;
  const a = ctx, t = a.currentTime, out = a.createGain();
  out.gain.value = Math.max(0, 1 - d / 55) * 0.32;
  const pan = a.createStereoPanner?.();
  if (pan) {
    pan.pan.value = THREEPan(dx, dz, d, yaw);
    out.connect(pan).connect(a.destination);
  } else out.connect(a.destination);
  const thud = a.createOscillator(), tg = a.createGain();
  thud.type = 'sine'; thud.frequency.setValueAtTime(82, t); thud.frequency.exponentialRampToValueAtTime(38, t + 0.22);
  env(tg, t, 0.8, 0.28); thud.connect(tg).connect(out); thud.start(t); thud.stop(t + 0.3);
  burst(a, out, t + 0.015, 'lowpass', 480, 0.7, 0.42, 0.16, 0.55);
}

const THREEPan = (dx, dz, d, yaw) => d > 0.001
  ? Math.max(-1, Math.min(1, (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d)) * 0.9
  : 0;

// One mumbly syllable for talking snowmen; pitch is a base frequency for that voice.
export function playMurmur(pitch = 220, loud = 1) { // loud: over 1 to be heard over other noise, like the fire
  const c = audio(), t = c.currentTime;
  const f = pitch * (0.85 + Math.random() * 0.35);
  const o = c.createOscillator(), bp = c.createBiquadFilter(), g = c.createGain();
  o.type = 'triangle';
  o.frequency.setValueAtTime(f, t);
  o.frequency.linearRampToValueAtTime(f * (0.9 + Math.random() * 0.25), t + 0.05);
  bp.type = 'bandpass';
  bp.frequency.value = (500 + Math.random() * 900) * Math.min(1, pitch / 220); // a deep voice keeps its body
  bp.Q.value = 1.2;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.09 * loud, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
  o.connect(bp).connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + 0.07);
}

// The shared audio context, for the music studio.
export const audioCtx = () => audio();

// Where the player's ears are: kept up to date every frame, so a voice stays on its owner while the player turns.
const ears = { x: 0, y: 0, z: 0 };
export function setEars(p, yaw) {
  ears.x = p.x; ears.y = p.y; ears.z = p.z;
  if (!ctx) return;
  const l = ctx.listener, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  if (l.positionX) {
    l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z;
    l.forwardX.value = fx; l.forwardY.value = 0; l.forwardZ.value = fz;
    l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
  } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(fx, 0, fz, 0, 1, 0); }
}
// Where to send a sound made at `at` ({ x, z } in the world): from that direction, quieter further off. Without a place
// it plays straight to both ears. rolloff 0 = direction only, for sounds that already work out their own loudness.
export function soundAt(at, rolloff = 1) {
  const a = audio();
  if (!at || !Number.isFinite(at.x + at.z)) return a.destination;
  const p = a.createPanner();
  p.panningModel = 'equalpower'; p.distanceModel = 'inverse';
  p.refDistance = 4; p.rolloffFactor = rolloff;
  p.positionX.value = at.x; p.positionY.value = ears.y; p.positionZ.value = at.z;
  p.connect(a.destination);
  return p;
}

// A creature breaking up out of the snow (about 1.7 s, matching its climb): the ground rumbles and cracks, claws
// scrape, it bursts through with a deep whump and a groan, and lumps of snow patter down around it.
export function playDiggingUp(at = null) {
  const a = audio(), t = a.currentTime + 0.01, out = a.createGain(), p = 0.85 + Math.random() * 0.3;
  out.gain.value = 0.85;
  out.connect(soundAt(at, 0.65));
  const sweep = (type, s, f0, f1, vol, rise, dur, filter = 0) => {
    const o = a.createOscillator(), g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f1, s + dur);
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(vol, s + rise);
    g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
    if (filter) { const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; f.Q.value = 3; o.connect(f).connect(g); } else o.connect(g);
    g.connect(out); o.start(s); o.stop(s + dur + 0.02);
    return o;
  };
  // Underneath: a swelling rumble, with the packed snow cracking faster and faster.
  playSparkNoise(t, 90, 210 * p, 0.7, 0.75, 0.8, out);
  for (let i = 0; i < 6; i++) {
    const s = t + 0.42 * Math.sqrt(i / 6) + Math.random() * 0.02;
    burst(a, out, s, 'bandpass', (700 + Math.random() * 900) * p, 1.4, 0.16 + i * 0.03, 0.05);
    burst(a, out, s + 0.01, 'lowpass', 300 * p, 0.8, 0.2, 0.09, 0.7);
  }
  // Through the surface.
  const b = t + 0.45;
  sweep('sine', b, 125 * p, 38, 0.7, 0.012, 0.38);
  burst(a, out, b, 'lowpass', 750, 0.6, 0.6, 0.3, 0.8);
  burst(a, out, b + 0.01, 'bandpass', 2100 * p, 0.6, 0.22, 0.26);
  // A raspy groan as it hauls itself out.
  const groan = sweep('sawtooth', b + 0.12, 74 * p, 52 * p, 0.2, 0.2, 0.8, 520);
  const rasp = a.createOscillator(), depth = a.createGain();
  rasp.frequency.value = 23; depth.gain.value = 16;
  rasp.connect(depth).connect(groan.frequency); rasp.start(b + 0.12); rasp.stop(b + 0.95);
  // Lumps falling back down, fewer and softer.
  for (let i = 0; i < 11; i++) {
    const u = i / 11, s = b + 0.18 + u * 1.0 + Math.random() * 0.07;
    burst(a, out, s, 'lowpass', 380 + Math.random() * 500, 0.8, 0.2 * (1 - u * 0.75), 0.07, 0.7 + Math.random() * 0.4);
    burst(a, out, s + 0.006, 'bandpass', 1500 + Math.random() * 1300, 1, 0.07 * (1 - u * 0.7), 0.035);
  }
}

// The player's bare fist: a short, low, dull push of air, close up.
export function playPunchSwing() {
  const a = audio(), t = a.currentTime + 0.005, p = 0.92 + Math.random() * 0.16;
  playSparkNoise(t, 420 * p, 170 * p, 0.55, 0.15, 0.8);
  burst(a, a.destination, t + 0.03, 'lowpass', 260 * p, 0.6, 0.3, 0.08, 0.7);
}

// A candy zombie throwing, heard from where it stands. 'sugar': a soft, sinking whoosh with a hiss of powder trailing off it.
// Anything else (a sharp shard): a thin glassy zing.
export function playCandyThrow(kind, at = null) {
  const a = audio(), t = a.currentTime + 0.005, out = soundAt(at, 0.6), p = 0.92 + Math.random() * 0.16;
  const note = (type, s, f0, f1, vol, dur) => {
    const o = a.createOscillator(), g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0 * p, s); o.frequency.exponentialRampToValueAtTime(f1 * p, s + dur);
    env(g, s, vol, dur);
    o.connect(g).connect(out); o.start(s); o.stop(s + dur + 0.02);
  };
  if (kind === 'sugar') {
    // Two layers of noise that swell and sink: the heavy lump cutting the air, and fine powder streaming off behind it.
    for (const [type, q, f0, f1, vol, from, peak, len] of [
      ['bandpass', 0.9, 1300, 320, 0.6, 0, 0.09, 0.36],
      ['highpass', 0.5, 3200, 6500, 0.13, 0.04, 0.13, 0.46],
    ]) {
      const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), s = t + from;
      src.buffer = noise; src.loop = true; src.playbackRate.value = p;
      f.type = type; f.Q.value = q;
      f.frequency.setValueAtTime(f0 * p, s); f.frequency.exponentialRampToValueAtTime(f1 * p, s + len);
      g.gain.setValueAtTime(0, s);
      g.gain.linearRampToValueAtTime(vol, s + peak);
      g.gain.exponentialRampToValueAtTime(0.001, s + len);
      src.connect(f).connect(g).connect(out);
      src.start(s, Math.random() * 0.5); src.stop(s + len + 0.02);
    }
  } else {
    note('sine', t, 2900, 1700, 0.17, 0.28); note('sine', t, 4350, 2600, 0.08, 0.2);
    burst(a, out, t, 'highpass', 4200, 0.7, 0.2, 0.05);
  }
}

// Any item landing in the inventory: a short airy swoosh up into the pocket.
// Skipped if an item's own pickup sound just played.
let lastPickup = -1e9;
export function playItemPickup() {
  const now = performance.now();
  if (now - lastPickup < 250) return;
  lastPickup = now;
  const a = audio(), t = a.currentTime + 0.005, v = 0.92 + Math.random() * 0.16;
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = noise;
  f.type = 'bandpass'; f.Q.value = 1.2;
  f.frequency.setValueAtTime(450 * v, t); f.frequency.exponentialRampToValueAtTime(2400 * v, t + 0.2);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.09, t + 0.07);
  g.gain.linearRampToValueAtTime(0, t + 0.22);
  src.connect(f).connect(g).connect(a.destination);
  src.start(t, Math.random() * 0.7, 0.25);
}

// Picking up a stick: a dry wooden scrape off the floor, then a sharp hollow clack of wood.
export function playStickPickup() {
  lastPickup = performance.now();
  const a = audio(), t = a.currentTime;
  const out = a.createGain(); out.gain.value = 0.8; out.connect(a.destination);
  // Wood rings at a few close, inharmonic resonances for a split second after it's struck.
  const clack = (at, base, vol) => {
    for (const [mul, q, v, d] of [[1, 18, 1, 0.06], [1.58, 14, 0.7, 0.045], [2.41, 12, 0.5, 0.035], [3.9, 6, 0.4, 0.02]]) {
      burst(a, out, at, 'bandpass', base * mul, q, vol * v, d);
    }
  };
  // Scrape: rough, gritty drag along the ground in little grains.
  for (let i = 0; i < 9; i++) {
    const at = t + i * 0.014 + Math.random() * 0.006;
    burst(a, out, at, 'bandpass', 900 + Math.random() * 900, 1.5, 0.05 + Math.random() * 0.05, 0.012, 0.8);
  }
  clack(t + 0.13, 700 + Math.random() * 120, 0.9);
  clack(t + 0.19, 980 + Math.random() * 150, 0.45); // a small rattle as it settles in the hand
}

// Taking a carrot from the fridge: a soft little shuffle of things shifting on a shelf, and a light tap.
export function playCarrotPickup() {
  lastPickup = performance.now();
  // A soft little shift: two overlapping brushes of air that slide upward, with no clicks in them.
  const a = audio(), t0 = a.currentTime + 0.005, v = 0.93 + Math.random() * 0.14;
  for (const [at, from, to, vol, dur] of [[0, 500, 1100, 0.04, 0.15], [0.08, 800, 1700, 0.03, 0.17]]) {
    const t = t0 + at, src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    src.buffer = noise;
    f.type = 'bandpass'; f.Q.value = 0.9;
    f.frequency.setValueAtTime(from * v, t); f.frequency.exponentialRampToValueAtTime(to * v, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + dur * 0.4);
    g.gain.linearRampToValueAtTime(0, t + dur);
    src.connect(f).connect(g).connect(a.destination);
    src.start(t, Math.random() * 0.7, dur + 0.02);
  }
}

// The town bell striking noon: deep clock-tower bongs with a metallic strike and a long, slowly beating hum.
export function playBell(strikes = 3, gap = 2.4) {
  const a = audio(), t0 = a.currentTime + 0.05;
  const out = a.createGain(); out.gain.value = 0.045;
  const tone = a.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 3200;
  tone.connect(out); out.connect(a.destination); out.connect(roomBus(a));
  // Big-bell partials (hum, prime, minor third, fifth, nominal, upper partials) with long tails on the low ones.
  const F = 131;
  const parts = [[0.5, 0.7, 9], [1, 0.9, 6.5], [1.19, 0.55, 4.5], [1.5, 0.3, 3.2], [2, 0.45, 2.6], [2.66, 0.22, 1.4], [3.01, 0.16, 1], [4.2, 0.1, 0.6], [5.4, 0.07, 0.35]];
  for (let s = 0; s < strikes; s++) {
    const t = t0 + s * gap;
    for (const [mul, v, d] of parts) for (const det of [-0.9, 0.9]) {
      const o = a.createOscillator(); o.type = 'sine'; o.frequency.value = F * mul + det * mul;
      const g = a.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v * 0.5, t + 0.006);
      g.gain.exponentialRampToValueAtTime(v * 0.22, t + Math.min(0.5, d * 0.15)); // bright strike settles fast
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(tone); o.start(t); o.stop(t + d + 0.05);
    }
    burst(a, tone, t, 'bandpass', 2200, 4, 0.18, 0.03); // the clapper's clang
  }
}

// Soft rising whoosh as a new task slides onto the screen.
// "Day X" flying onto the screen: a big airy swoosh that peaks as the words land, then trails off.
export function playDaySwoosh() {
  const a = audio(), t = a.currentTime;
  const src = a.createBufferSource();
  src.buffer = noise; src.loop = true;
  const filt = a.createBiquadFilter();
  filt.type = 'bandpass'; filt.Q.value = 1.1;
  filt.frequency.setValueAtTime(350, t);
  filt.frequency.exponentialRampToValueAtTime(2600, t + 0.12);
  filt.frequency.exponentialRampToValueAtTime(450, t + 0.45);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.32, t + 0.1);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
  src.connect(filt).connect(g).connect(a.destination);
  src.start(t, Math.random() * 0.3); src.stop(t + 0.52);
}

export function playTaskWhoosh() {
  const a = audio(), t = a.currentTime;
  const src = a.createBufferSource();
  src.buffer = noise;
  const filt = a.createBiquadFilter();
  filt.type = 'bandpass'; filt.Q.value = 1.4;
  filt.frequency.setValueAtTime(300, t);
  filt.frequency.exponentialRampToValueAtTime(2200, t + 0.45);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.18, t + 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
  src.connect(filt).connect(g).connect(a.destination);
  src.start(t, Math.random() * 0.3, 0.65);
}

// One bite while eating, blocky-game style: a short, dry, crisp crunch — a quick cluster of tiny crackles
// (the food breaking) over a soft mouthy thump, quiet and slightly different every time.
// A light two-note confirmation when a collectible objective is finished.
export function playCheckmark() {
  const a = audio(), t = a.currentTime;
  [659.25, 987.77].forEach((freq, i) => {
    const start = t + i * 0.085;
    const o = a.createOscillator(); o.type = 'sine'; o.frequency.value = freq;
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(0.075, start + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
    o.connect(g).connect(a.destination); o.start(start); o.stop(start + 0.24);
  });
}

export function playChew() {
  const a = audio(), t = a.currentTime + 0.005, pitch = 0.85 + Math.random() * 0.3;
  const out = a.createGain(); out.gain.value = 0.16; out.connect(a.destination);
  // Soft low body of the bite.
  const body = a.createBufferSource(); body.buffer = noise;
  const bl = a.createBiquadFilter(); bl.type = 'bandpass'; bl.Q.value = 1.1; bl.frequency.value = 520 * pitch;
  const bg = a.createGain();
  bg.gain.setValueAtTime(0.0001, t); bg.gain.exponentialRampToValueAtTime(0.35, t + 0.006);
  bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  body.connect(bl).connect(bg).connect(out);
  body.start(t, Math.random() * 0.8, 0.1);
  // The crunch: a handful of tiny crackles in the first ~90 ms.
  const hp = a.createBiquadFilter(); hp.type = 'bandpass'; hp.Q.value = 0.9; hp.frequency.value = 2300 * pitch;
  const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200;
  hp.connect(lp).connect(out);
  const n = 4 + Math.floor(Math.random() * 4);
  for (let i = 0; i < n; i++) {
    const ct = t + Math.random() * 0.09 * (i / n + 0.3), len = 0.006 + Math.random() * 0.012;
    const c = a.createBufferSource(); c.buffer = noise;
    const g = a.createGain();
    const v = (0.5 + Math.random() * 0.5) * (1 - i / (n * 1.4));
    g.gain.setValueAtTime(0.0001, ct); g.gain.exponentialRampToValueAtTime(v, ct + 0.0015);
    g.gain.exponentialRampToValueAtTime(0.0001, ct + len);
    c.connect(g).connect(hp);
    c.start(ct, Math.random() * 0.9, len + 0.01);
  }
}
// One gulp of water: the throat closing on it ("g-"), the mouthful dropping through ("-lup"), and little bubbles trailing
// behind. Water sounds are air bubbles ringing, so it is all short gliding tones with round edges. No noise in it: filtered
// noise in short bursts sounds like footsteps in snow. The last one is slower and deeper.
export function playSlurp(last = false) {
  const a = audio(), t = a.currentTime + 0.005, p = (last ? 0.82 : 0.94) + Math.random() * 0.14, k = last ? 1.3 : 1;
  const out = a.createGain(), soft = a.createBiquadFilter();
  out.gain.value = 0.42; soft.type = 'lowpass'; soft.frequency.value = 1300; soft.Q.value = 0.5;
  soft.connect(out).connect(a.destination);
  // One bubble: glides through the pitches in `hz`, swells for `rise` seconds and dies away by `len`.
  const bubble = (at, len, rise, vol, hz, type = 'sine') => {
    const o = a.createOscillator(), g = a.createGain(), s = t + at * k, d = len * k;
    o.type = type; o.frequency.setValueAtTime(hz[0] * p, s);
    for (let i = 1; i < hz.length; i++) o.frequency.exponentialRampToValueAtTime(hz[i] * p, s + d * i / (hz.length - 1));
    g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(vol, s + rise * k);
    g.gain.setTargetAtTime(0, s + rise * k, (d - rise * k) / 4);
    o.connect(g).connect(soft); o.start(s); o.stop(s + d + 0.03);
  };
  bubble(0, 0.1, 0.012, 0.55, [330, 190, 135], 'triangle'); // the throat closes
  bubble(0.065, 0.13, 0.03, 0.75, [150, 230, 520]); // the mouthful goes down
  bubble(0.075, 0.11, 0.03, 0.2, [310, 480, 980]); // its hollow, wet edge
  for (let i = 0, n = last ? 5 : 3; i < n; i++) { // bubbles left behind
    const hz = 480 + Math.random() * 480;
    bubble(0.15 + i * 0.032 + Math.random() * 0.015, 0.045, 0.006, 0.13 - i * 0.015, [hz, hz * 1.5]);
  }
}
// The ice sniper: a hard rifle crack with a deep boom rolling off through the hall, and a frosty glint of ice on top.
export function playIceSniper() {
  const a = audio(), t = a.currentTime + 0.005, p = 0.96 + Math.random() * 0.08;
  const out = a.createGain(); out.gain.value = 0.6; out.connect(a.destination); out.connect(roomBus(a));
  burst(a, out, t, 'highpass', 1800, 0.5, 0.75, 0.05); // crack
  burst(a, out, t, 'bandpass', 850 * p, 0.6, 0.8, 0.16); // body of the blast
  burst(a, out, t + 0.01, 'lowpass', 380 * p, 0.6, 0.8, 0.65); // rumble rolling away
  const o = a.createOscillator(), g = a.createGain(); // boom
  o.frequency.setValueAtTime(170 * p, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.28);
  env(g, t, 0.85, 0.34); o.connect(g).connect(out); o.start(t); o.stop(t + 0.36);
  for (const [at, f, vol] of [[0.03, 2650, 0.05], [0.07, 3560, 0.04], [0.12, 4480, 0.03], [0.19, 5300, 0.02]]) { // ice ringing and splintering
    const i = a.createOscillator(), k = a.createGain(), s = t + at;
    i.type = 'triangle'; i.frequency.value = f * p;
    k.gain.setValueAtTime(0.0001, s); k.gain.exponentialRampToValueAtTime(vol, s + 0.004); k.gain.exponentialRampToValueAtTime(0.0001, s + 0.35);
    i.connect(k).connect(out); i.start(s); i.stop(s + 0.37);
    burst(a, out, s, 'highpass', 5200, 0.8, vol * 1.6, 0.03);
  }
}
// Loading an ice spike: it scrapes into the rifle, then locks with a clunk and a small icy tick.
export function playIceReload() {
  const a = audio(), t = a.currentTime + 0.005, p = 0.95 + Math.random() * 0.1, lock = t + 0.34;
  const out = a.createGain(); out.gain.value = 0.55; out.connect(a.destination);
  playSparkNoise(t, 1500 * p, 3600 * p, 0.22, 0.34, 2.5, out);
  burst(a, out, lock, 'bandpass', 420 * p, 1.5, 0.8, 0.09);
  burst(a, out, lock, 'highpass', 2600, 0.7, 0.35, 0.03);
  burst(a, out, lock + 0.07, 'bandpass', 1900 * p, 3, 0.45, 0.04);
  const o = a.createOscillator(), g = a.createGain();
  o.type = 'triangle'; o.frequency.value = 3300 * p;
  g.gain.setValueAtTime(0.0001, lock); g.gain.exponentialRampToValueAtTime(0.07, lock + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, lock + 0.25);
  o.connect(g).connect(out); o.start(lock); o.stop(lock + 0.27);
}
// A marshmallow squeezed into the launcher: a soft, round pop.
export function playMallowLoad() {
  const a = audio(), t = a.currentTime + 0.005, p = 0.9 + Math.random() * 0.25, o = a.createOscillator(), g = a.createGain();
  o.frequency.setValueAtTime(190 * p, t); o.frequency.exponentialRampToValueAtTime(470 * p, t + 0.07);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.12);
  burst(a, a.destination, t, 'lowpass', 500 * p, 0.6, 0.3, 0.07);
}
// Out of ammo: just a click.
export function playDryFire() {
  const a = audio(), t = a.currentTime + 0.005;
  burst(a, a.destination, t, 'bandpass', 2600, 2.5, 0.35, 0.02);
  burst(a, a.destination, t + 0.05, 'bandpass', 1500, 2.5, 0.2, 0.02);
}
// A snowball leaving the hand: a soft, low swish of air.
export function playSnowThrow() {
  const a = audio(), t = a.currentTime + 0.005, p = 0.92 + Math.random() * 0.16;
  playSparkNoise(t, 320 * p, 850 * p, 0.3, 0.24, 0.9);
  burst(a, a.destination, t, 'lowpass', 600 * p, 0.5, 0.14, 0.07);
}
// It bursting on something: a muffled thump and a powdery crunch of snow.
export function playSnowSplat() {
  const a = audio(), t = a.currentTime + 0.005, p = 0.9 + Math.random() * 0.2;
  burst(a, a.destination, t, 'lowpass', 420 * p, 0.6, 0.5, 0.12);
  burst(a, a.destination, t + 0.01, 'bandpass', 1700 * p, 0.6, 0.16, 0.16);
  for (let i = 0; i < 5; i++) burst(a, a.destination, t + 0.03 + Math.random() * 0.14, 'bandpass', (1300 + Math.random() * 1400) * p, 1.2, 0.07, 0.03);
}
// An angry gnome grumble: low growly syllables with a rough throat, no real words.
export function playGrumble(pitch = 1, dur = 1.6, at = null) {
  const c = audio(), t0 = c.currentTime;
  const out = c.createGain(); out.gain.value = 0.5; out.connect(soundAt(at));
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.connect(out);
  let t = t0;
  while (t < t0 + dur) {
    const len = 0.12 + Math.random() * 0.22, f = (85 + Math.random() * 45) * pitch;
    const o = c.createOscillator(), o2 = c.createOscillator(), bp = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o2.type = 'square';
    o.frequency.setValueAtTime(f * 1.15, t); o.frequency.exponentialRampToValueAtTime(f * (0.75 + Math.random() * 0.2), t + len);
    o2.frequency.setValueAtTime(f * 0.5, t); o2.frequency.exponentialRampToValueAtTime(f * 0.4, t + len);
    bp.type = 'bandpass'; bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(350 + Math.random() * 300, t); bp.frequency.linearRampToValueAtTime(250 + Math.random() * 500, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.03);
    g.gain.setValueAtTime(0.3, t + len * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const g2 = c.createGain(); g2.gain.value = 0.35;
    o.connect(bp); o2.connect(g2).connect(bp); bp.connect(g).connect(lp);
    burst(c, g, t, 'lowpass', 400, 0.7, 0.08, len); // gravelly rasp
    o.start(t); o2.start(t); o.stop(t + len + 0.02); o2.stop(t + len + 0.02);
    t += len + 0.03 + Math.random() * 0.08;
  }
}

// A tiny, sharp cookie-person complaint: squeaky and cross without being loud.
export function playGingerAngry(at = null) {
  // A tiny cartoon "hmph-grr!": a soft, squeaky little voice with a wobble, kept quiet and rounded.
  const c = audio(), t = c.currentTime + 0.01, dur = 0.28 + Math.random() * 0.1, f = 560 + Math.random() * 160;
  const o = c.createOscillator(), vib = c.createOscillator(), vg = c.createGain();
  o.type = 'triangle';
  o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.35, t + dur * 0.35);
  o.frequency.linearRampToValueAtTime(f * 0.8, t + dur);
  vib.frequency.value = 26; vg.gain.value = f * 0.05; vib.connect(vg).connect(o.frequency);
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800; lp.Q.value = 2;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.06, t + 0.04);
  g.gain.setValueAtTime(0.06, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(lp).connect(g).connect(soundAt(at));
  o.start(t); vib.start(t); o.stop(t + dur + 0.02); vib.stop(t + dur + 0.02);
}

// A knife pulled out: a bright metallic scrape that rings off.
export function playKnifeDraw() {
  const c = audio(), t = c.currentTime;
  const src = c.createBufferSource(); src.buffer = noise;
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 8;
  bp.frequency.setValueAtTime(2500, t); bp.frequency.exponentialRampToValueAtTime(7500, t + 0.35);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.4, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
  src.connect(bp).connect(g).connect(c.destination); src.start(t, 0, 0.45);
  for (const [f, v] of [[3200, 0.08], [4870, 0.05], [6900, 0.03]]) {
    const o = c.createOscillator(), og = c.createGain(); o.frequency.value = f;
    og.gain.setValueAtTime(0.0001, t + 0.3); og.gain.exponentialRampToValueAtTime(v, t + 0.32);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
    o.connect(og).connect(c.destination); o.start(t + 0.3); o.stop(t + 1.35);
  }
}

// A knife jab: a fast swish and a meaty thud.
export function playKnifeStab() {
  const c = audio(), t = c.currentTime;
  burst(c, c.destination, t, 'bandpass', 1800, 1.5, 0.25, 0.12, 1.6);
  tone('sine', 140, 55, 0.15, 0.4);
}

// How loud the yells of beaten mobs are (ones that are already quiet stay as they are).
const YELL = 0.45;
// A cartoon knock-out: a short "uuoohh..." that sags in pitch and wobbles, then a soft thud as they hit the ground.
// `pitch` scales the voice (elves high, gnomes low).
export function playDeathCry(pitch = 1, vol = 0.5, at = null) {
  const c = audio(), t = c.currentTime + 0.01, dur = 0.55;
  const f0 = 260 * pitch * (0.92 + Math.random() * 0.16);
  const out = c.createGain(); out.gain.value = Math.max(Math.min(vol, 0.1), vol * YELL); out.connect(soundAt(at));
  const o = c.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(f0 * 1.15, t);
  o.frequency.linearRampToValueAtTime(f0 * 1.25, t + 0.06);
  o.frequency.exponentialRampToValueAtTime(f0 * 0.45, t + dur);
  const vib = c.createOscillator(), vg = c.createGain();
  vib.frequency.setValueAtTime(7, t); vib.frequency.linearRampToValueAtTime(11, t + dur);
  vg.gain.value = f0 * 0.04; vib.connect(vg).connect(o.frequency);
  // Two formants sliding from "oh" to "oo" make it a voice rather than a buzz.
  const voice = c.createGain();
  voice.gain.setValueAtTime(0.0001, t);
  voice.gain.exponentialRampToValueAtTime(0.5, t + 0.03);
  voice.gain.setValueAtTime(0.45, t + dur * 0.55);
  voice.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  for (const [a, b, q, g] of [[600, 350, 6, 1], [1000, 750, 8, 0.45]]) {
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(a, t); f.frequency.linearRampToValueAtTime(b, t + dur);
    const fg = c.createGain(); fg.gain.value = g * 2.2;
    o.connect(f).connect(fg).connect(voice);
  }
  voice.connect(out);
  o.start(t); vib.start(t); o.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
  // The body hitting the snow.
  const thud = t + 0.42;
  burst(c, out, thud, 'lowpass', 300, 0.8, 0.5, 0.2);
  const k = c.createOscillator(), kg = c.createGain(); k.type = 'sine';
  k.frequency.setValueAtTime(110, thud); k.frequency.exponentialRampToValueAtTime(45, thud + 0.18);
  kg.gain.setValueAtTime(0.0001, thud); kg.gain.exponentialRampToValueAtTime(0.6, thud + 0.01); kg.gain.exponentialRampToValueAtTime(0.0001, thud + 0.22);
  k.connect(kg).connect(out); k.start(thud); k.stop(thud + 0.25);
}

// A zombie-ish monster dying: a gurgly, growling "blaagh" that drops off, then a thud in the snow.
export function playMonsterDeath(pitch = 1, vol = 0.5, at = null) {
  const c = audio(), t = c.currentTime + 0.01, dur = 0.75;
  const f0 = 95 * pitch * (0.9 + Math.random() * 0.2);
  const out = c.createGain(); out.gain.value = Math.max(Math.min(vol, 0.1), vol * YELL); out.connect(soundAt(at));
  const o = c.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(f0 * 1.3, t);
  o.frequency.linearRampToValueAtTime(f0 * 1.45, t + 0.12);
  o.frequency.exponentialRampToValueAtTime(f0 * 0.6, t + dur);
  // Rough, wet growl: a fast wobble on the pitch and the loudness.
  const grit = c.createOscillator(), gg = c.createGain(); grit.type = 'square';
  grit.frequency.value = 31; gg.gain.value = f0 * 0.18; grit.connect(gg).connect(o.frequency);
  const shape = c.createWaveShaper(), curve = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const x = i / 127.5 - 1; curve[i] = Math.tanh(x * 4); }
  shape.curve = curve;
  const voice = c.createGain();
  voice.gain.setValueAtTime(0.0001, t);
  voice.gain.exponentialRampToValueAtTime(0.6, t + 0.05); // the "bl" opening
  voice.gain.setValueAtTime(0.55, t + dur * 0.5);
  voice.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const trem = c.createOscillator(), tg = c.createGain(); trem.frequency.value = 23; tg.gain.value = 0.25;
  trem.connect(tg).connect(voice.gain);
  // Formants opening from "l" into a wide "aah".
  for (const [a, b, q, g] of [[350, 750, 5, 1], [900, 1150, 7, 0.5], [2400, 2500, 9, 0.2]]) {
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(a, t); f.frequency.linearRampToValueAtTime(b, t + 0.12); f.frequency.linearRampToValueAtTime(a * 1.1, t + dur);
    const fg = c.createGain(); fg.gain.value = g * 2.4;
    o.connect(shape).connect(f).connect(fg).connect(voice);
  }
  voice.connect(out);
  o.start(t); grit.start(t); trem.start(t);
  for (const n of [o, grit, trem]) n.stop(t + dur + 0.05);
  const thud = t + 0.6;
  burst(c, out, thud, 'lowpass', 300, 0.8, 0.5, 0.2);
  const k = c.createOscillator(), kg = c.createGain(); k.type = 'sine';
  k.frequency.setValueAtTime(100, thud); k.frequency.exponentialRampToValueAtTime(42, thud + 0.18);
  kg.gain.setValueAtTime(0.0001, thud); kg.gain.exponentialRampToValueAtTime(0.6, thud + 0.01); kg.gain.exponentialRampToValueAtTime(0.0001, thud + 0.22);
  k.connect(kg).connect(out); k.start(thud); k.stop(thud + 0.25);
}

// Something huge hitting the snowy ground: a deep boom with a soft, crunchy thump of snow.
export function playBigThud(vol = 0.6) {
  const a = audio(), t = a.currentTime + 0.01;
  const o = a.createOscillator(), g = a.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(85, t); o.frequency.exponentialRampToValueAtTime(32, t + 0.6);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.85);
  burst(a, a.destination, t, 'lowpass', 420, 0.7, vol * 0.7, 0.45, 0.6);
  burst(a, a.destination, t + 0.02, 'bandpass', 1400, 0.8, vol * 0.12, 0.3);
}

// Whether sound is already running (it only starts after the player's first click or key).
export const soundReady = () => !!ctx && ctx.state === 'running';

// Santa's magic gathering in his fists: a shimmering rise.
export function playMagicCharge(at = null) {
  const a = audio(), t = a.currentTime, out = a.createGain(); out.gain.value = 0.5; out.connect(soundAt(at));
  for (const [f, d] of [[220, 0], [331, 0.05], [442, 0.1]]) {
    const o = a.createOscillator(), g = a.createGain(), s = t + d;
    o.type = 'triangle'; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(f * 2.6, s + 0.8);
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.13, s + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.9);
    o.connect(g).connect(out); o.start(s); o.stop(s + 0.95);
  }
  playSparkNoise(t, 900, 5200, 0.12, 0.9, 2, out);
}
// One blast leaving his hand: a falling zap, a puff of air and a tiny sleigh-bell ping.
export function playMagicShot(at = null, pitch = 1) {
  const a = audio(), t = a.currentTime, out = a.createGain(); out.gain.value = 0.5; out.connect(soundAt(at));
  const p = pitch * (0.94 + Math.random() * 0.12);
  for (const [type, f0, f1, vol, dur] of [['sawtooth', 820, 130, 0.13, 0.26], ['sine', 1300, 240, 0.26, 0.24], ['triangle', 2900, 2800, 0.07, 0.4]]) {
    const o = a.createOscillator(), g = a.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0 * p, t); o.frequency.exponentialRampToValueAtTime(f1 * p, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  burst(a, out, t, 'bandpass', 1500 * p, 0.9, 0.3, 0.16);
}

// The lollipop staff: a soft, airy sigh of mist with two faint, round notes under it.
export function playMistPuff() {
  const a = audio(), t = a.currentTime + 0.005, p = 0.95 + Math.random() * 0.1;
  playSparkNoise(t, 260 * p, 620 * p, 0.09, 0.95, 0.7);
  for (const [f, wait] of [[392, 0], [523, 0.09]]) {
    const o = a.createOscillator(), g = a.createGain(), at = t + wait;
    o.type = 'sine'; o.frequency.value = f * p;
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.035, at + 0.09); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.7);
    o.connect(g).connect(a.destination); o.start(at); o.stop(at + 0.72);
  }
}

// A breath of noise at time t sweeping from f0 to f1, swelling and then fading.
export function playSparkNoise(t, f0, f1, vol, dur, q, out = null) {
  const a = audio(), src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = noise; src.loop = true;
  f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out || a.destination);
  src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
}

// Putting clothes on: one soft swish of cloth sliding on, sweeping up and fading out.
export function playWear() {
  const a = audio(), t = a.currentTime + 0.005, v = 0.9 + Math.random() * 0.2;
  playSparkNoise(t, 500 * v, 2600 * v, 0.2, 0.34, 1.1);
  playSparkNoise(t + 0.05, 1800 * v, 4200 * v, 0.06, 0.26, 1.6);
}
// Two pieces combining: two swishes rushing in from either side, a soft thump as they meet, then a rising shimmer.
export function playCombine() {
  const a = audio(), t = a.currentTime + 0.005;
  for (const [pan, f0] of [[-0.8, 600], [0.8, 750]]) {
    const p = a.createStereoPanner(); p.pan.setValueAtTime(pan, t); p.pan.linearRampToValueAtTime(0, t + 0.28); p.connect(a.destination);
    playSparkNoise(t, f0, f0 * 4, 0.16, 0.3, 1.3, p);
  }
  const o = a.createOscillator(), g = a.createGain(), m = t + 0.27;
  o.type = 'sine'; o.frequency.setValueAtTime(140, m); o.frequency.exponentialRampToValueAtTime(70, m + 0.18);
  g.gain.setValueAtTime(0.0001, t); g.gain.setValueAtTime(0.0001, m); g.gain.exponentialRampToValueAtTime(0.3, m + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, m + 0.22);
  o.connect(g).connect(a.destination); o.start(t); o.stop(m + 0.25);
  for (const [f, d] of [[660, 0.02], [990, 0.07], [1320, 0.12]]) {
    const c = a.createOscillator(), h = a.createGain(), s = m + d;
    c.type = 'triangle'; c.frequency.setValueAtTime(f, s);
    h.gain.setValueAtTime(0.0001, s); h.gain.exponentialRampToValueAtTime(0.07, s + 0.02); h.gain.exponentialRampToValueAtTime(0.0001, s + 0.45);
    c.connect(h).connect(a.destination); c.start(s); c.stop(s + 0.5);
  }
}

// The crafting table shaking: a deep rumble that grows for `dur` seconds, with stones rattling over it.
export function playForgeRumble(dur) {
  const a = audio(), t = a.currentTime, src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = noise; src.loop = true; src.playbackRate.value = 0.4;
  f.type = 'lowpass'; f.frequency.setValueAtTime(90, t); f.frequency.exponentialRampToValueAtTime(260, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 1.2);
  g.gain.linearRampToValueAtTime(0.6, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.3);
  src.connect(f).connect(g).connect(a.destination); src.start(t); src.stop(t + dur + 0.35);
  for (let i = 0; i < 26; i++) burst(a, a.destination, t + 0.2 + i * 0.07 + Math.random() * 0.04, 'bandpass', 500 + Math.random() * 900, 7, 0.05 + i * 0.004, 0.04);
}
// The parts whirling together: a warbling hum that climbs and beats faster and faster.
export function playForgeSpin(dur) {
  const a = audio(), t = a.currentTime, out = a.createGain(), beat = a.createGain(), lfo = a.createOscillator(), depth = a.createGain();
  out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.22, t + dur * 0.85); out.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
  beat.gain.value = 0.6; depth.gain.value = 0.4;
  lfo.frequency.setValueAtTime(2, t); lfo.frequency.exponentialRampToValueAtTime(18, t + dur);
  lfo.connect(depth).connect(beat.gain); beat.connect(out).connect(a.destination);
  lfo.start(t); lfo.stop(t + dur + 0.1);
  for (const [type, f0, v] of [['triangle', 110, 0.6], ['triangle', 165.5, 0.4], ['sine', 331, 0.35]]) {
    const o = a.createOscillator(), g = a.createGain(); o.type = type; g.gain.value = v;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 5, t + dur);
    o.connect(g).connect(beat); o.start(t); o.stop(t + dur + 0.1);
  }
}
// The ball bursting open: a boom, a spray of sparks and a bright rising chime for the key.
export function playForgeBurst() {
  playBigThud(0.6);
  const a = audio(), t = a.currentTime;
  playSparkNoise(t, 5200, 900, 0.25, 0.8, 1);
  [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
    const s = t + 0.1 + i * 0.09;
    for (const [m, v] of [[1, 0.13], [2.76, 0.035]]) {
      const o = a.createOscillator(), g = a.createGain(); o.frequency.value = f * m;
      g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(v, s + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, s + 1.3 / m);
      o.connect(g).connect(a.destination); o.start(s); o.stop(s + 1.35);
    }
  });
}

// A small soft button press for menus: a tiny tick and a low wooden tock.
// Menu clicks use their own little context, since the game's sound is held while the menu is open.
let uiCtx = null, uiNoise = null;
export function playButtonClick() {
  if (!uiCtx) {
    uiCtx = new AudioContext();
    uiNoise = uiCtx.createBuffer(1, uiCtx.sampleRate, uiCtx.sampleRate);
    const d = uiNoise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const a = uiCtx; if (a.state === 'suspended') a.resume().catch(() => {});
  const t = a.currentTime;
  const s = a.createBufferSource(); s.buffer = uiNoise;
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = 2;
  const g = a.createGain(); g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
  s.connect(f).connect(g).connect(a.destination); s.start(t, Math.random() * 0.5); s.stop(t + 0.03);
  const o = a.createOscillator(); o.type = 'triangle';
  o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(260, t + 0.05);
  const og = a.createGain(); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.09, t + 0.004); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  o.connect(og).connect(a.destination); o.start(t); o.stop(t + 0.08);
}

// A hit on Santa that does nothing: a hard, icy clang that rings on, nothing like the thud of a real hit.
let lastBlocked = -1;
export function playBlocked(at = null) {
  const a = audio(), t = a.currentTime + 0.005;
  if (t - lastBlocked < 0.06) return;
  lastBlocked = t;
  const out = soundAt(at, 0.4), p = 0.96 + Math.random() * 0.08;
  burst(a, out, t, 'highpass', 3000, 0.7, 0.35, 0.05);
  for (const [type, f, vol, dur] of [['square', 830, 0.1, 0.09], ['triangle', 1240, 0.28, 0.4], ['sine', 2090, 0.18, 0.55], ['sine', 3370, 0.09, 0.35]]) {
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f * p * 1.03, t); o.frequency.exponentialRampToValueAtTime(f * p, t + 0.04);
    env(g, t, vol, dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
}
