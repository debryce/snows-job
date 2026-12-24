// The Big Bulb Band live: Ivy, Holly and Bruno all bash away at random. It is meant to sound awful. Louder the closer you stand.
import { audioCtx } from './sound.js';
import { piano, DRUMS, pluck, OPEN, CHORDS } from './music.js';

const DRUM_IDS = Object.keys(DRUMS), CHORD_IDS = Object.keys(CHORDS);
const LOOK = 0.25; // seconds scheduled ahead

export function createBandShow(stagePos) {
  let out = null, muff = null, live = false, mic = null, nextSing = 0, nextKey = 0, nextDrum = 0, nextGuitar = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);

  function bus(a) {
    if (out) return out;
    const comp = a.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 4;
    out = a.createGain(); out.gain.value = 0;
    // Snowplugs: a low-pass that closes right down when they're in.
    muff = a.createBiquadFilter(); muff.type = 'lowpass'; muff.frequency.value = 20000;
    out.connect(muff).connect(comp).connect(a.destination);
    return out;
  }
  // A twangy, slightly out of tune guitar hit that dies away fast.
  function guitarHit(a, o, t) {
    if (Math.random() < 0.6) {
      const frets = CHORDS[CHORD_IDS[(Math.random() * CHORD_IDS.length) | 0]];
      let k = 0;
      for (let s = 0; s < 6; s++) if (frets[s] >= 0) pluck(a, o, t + (k++) * rnd(0.01, 0.04), OPEN[s] + frets[s] + (Math.random() < 0.2 ? 1 : 0), 0.2, rnd(0.18, 0.35));
    } else pluck(a, o, t, OPEN[(Math.random() * 6) | 0] + ((Math.random() * 8) | 0), 0.3, rnd(0.12, 0.28));
  }

  // Pip's microphone: a bit of crunch, a boosted, nasal mid range and a slapback echo off the cave.
  function micChain(a, o) {
    if (mic) return mic;
    const hp = a.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 180;
    const pk = a.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 1800; pk.Q.value = 1; pk.gain.value = 9;
    const sh = a.createWaveShaper(), curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(x * 4); }
    sh.curve = curve;
    const boost = a.createGain(); boost.gain.value = 2.2;
    const dl = a.createDelay(1); dl.delayTime.value = 0.13;
    const fb = a.createGain(); fb.gain.value = 0.35;
    const wet = a.createGain(); wet.gain.value = 0.45;
    mic = a.createGain(); mic.gain.value = 1.6;
    mic.connect(hp).connect(pk).connect(sh).connect(boost);
    boost.connect(o); boost.connect(dl); dl.connect(fb).connect(dl); dl.connect(wet).connect(o);
    return mic;
  }
  // One mumbled syllable, like the snowmen talk, but sung (longer and held a little).
  function syllable(a, m, t, f, len) {
    const o = a.createOscillator(), bp = a.createBiquadFilter(), g = a.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f, t);
    o.frequency.linearRampToValueAtTime(f * rnd(0.88, 1.15), t + len);
    bp.type = 'bandpass'; bp.frequency.value = rnd(500, 1400); bp.Q.value = 1.2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.015);
    g.gain.setValueAtTime(0.12, t + len * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(bp).connect(g).connect(m);
    o.start(t); o.stop(t + len + 0.02);
  }

  return {
    update(on, song, listener, plugged = false, level = 1) {
            if (!on) { if (live && out) out.gain.setTargetAtTime(0, audioCtx().currentTime, 0.15); live = false; return; }
      const a = audioCtx(), o = bus(a), now = a.currentTime;
      if (!live) { live = true; nextSing = nextKey = nextDrum = nextGuitar = now + 0.5; }
      // Fade with distance from the stage.
      const d = listener.distanceTo(stagePos);
      o.gain.setTargetAtTime(level * (plugged ? 0.06 : 1) * 0.35 * Math.min(1, 6 / Math.max(6, d)) * (d > 60 ? 0 : 1), now, 0.1);
      muff.frequency.setTargetAtTime(plugged ? 350 : 20000, now, 0.1);
      const until = now + LOOK, slow = 1 / Math.max(0.2, level); // the band drags to a halt
      // Keyboard: random notes, now and then a clumsy two-note clash.
      while (nextKey < until) {
        if (nextKey >= now - 0.05) {
          const n = 58 + ((Math.random() * 26) | 0);
          piano(a, o, Math.max(now, nextKey), n);
          if (Math.random() < 0.3) piano(a, o, Math.max(now, nextKey + rnd(0, 0.04)), n + 1 + ((Math.random() * 3) | 0));
        }
        nextKey += (Math.random() < 0.12 ? rnd(0.8, 1.5) : rnd(0.2, 0.65)) * slow;
      }
      // Singer: mumbly phrases into the mic, with breaths in between.
      while (nextSing < until) {
        const len = Math.random() < 0.2 ? rnd(0.35, 0.7) : rnd(0.08, 0.2);
        if (nextSing >= now - 0.05) syllable(a, micChain(a, o), Math.max(now, nextSing), 260 * rnd(0.85, 1.3), len);
        nextSing += len * slow + (Math.random() < 0.1 ? rnd(0.7, 1.4) : rnd(0.01, 0.06));
      }
      // Drums: random whacks, sometimes two at once, never quite in time.
      while (nextDrum < until) {
        if (nextDrum >= now - 0.05) {
          DRUMS[DRUM_IDS[(Math.random() * DRUM_IDS.length) | 0]].play(a, o, Math.max(now, nextDrum));
          if (Math.random() < 0.25) DRUMS[DRUM_IDS[(Math.random() * DRUM_IDS.length) | 0]].play(a, o, Math.max(now, nextDrum + rnd(0, 0.05)));
        }
        nextDrum += (Math.random() < 0.15 ? rnd(0.6, 1.3) : rnd(0.12, 0.45)) * slow;
      }
      // Guitar: random stabs.
      while (nextGuitar < until) {
        if (nextGuitar >= now - 0.05) guitarHit(a, o, Math.max(now, nextGuitar));
        nextGuitar += rnd(0.25, 1.1) * slow;
      }
    },
  };
}
