// The Yeti's voice: deep snores in bed, a snort when he stirs, a roar when he wakes, growls on the chase, a dying groan.
import * as THREE from 'three';
import { audioCtx, soundAt } from './sound.js';

let noise = null, curve = null;
function setup(a) {
  if (noise) return;
  noise = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  curve = new Float32Array(257); for (let i = 0; i < 257; i++) curve[i] = Math.tanh((i / 128 - 1) * 2.5);
}
// One throat sound, played from `at` in the world if given (otherwise just panned). f: pitch points [time 0-1, Hz]; mouth: how open it is [time 0-1, Hz]; flutter: throat rattle in Hz.
export function throat({ vol, dur, f, mouth, breath = 0.3, flutter = 26, depth = 0.45, attack = 0.12, pan = 0, at = null, rolloff = 1, to = null }) {
  const a = audioCtx(); if (!a || vol < 0.004) return;
  setup(a);
  const t = a.currentTime + 0.01, end = t + dur;
  const out = a.createGain(), p = a.createStereoPanner(); p.pan.value = pan;
  out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(vol, t + dur * attack);
  out.gain.setValueAtTime(vol, t + dur * 0.55); out.gain.exponentialRampToValueAtTime(0.0001, end);
  const rattle = a.createGain(); rattle.gain.value = 1 - depth;
  const lfo = a.createOscillator(), lg = a.createGain(); lfo.type = 'triangle';
  lfo.frequency.setValueAtTime(flutter * 1.2, t); lfo.frequency.linearRampToValueAtTime(flutter * 0.8, end);
  lg.gain.value = depth; lfo.connect(lg).connect(rattle.gain);
  const drive = a.createWaveShaper(); drive.curve = curve;
  const f1 = a.createBiquadFilter(), f2 = a.createBiquadFilter(), low = a.createBiquadFilter(), mix = a.createGain();
  f1.type = f2.type = 'bandpass'; f1.Q.value = 1.6; f2.Q.value = 2.5; low.type = 'lowpass'; low.frequency.value = 260;
  mouth.forEach(([k, hz], i) => {
    const m = i ? 'linearRampToValueAtTime' : 'setValueAtTime';
    f1.frequency[m](hz, t + k * dur); f2.frequency[m](hz * 2.4, t + k * dur);
  });
  const g2 = a.createGain(); g2.gain.value = 0.5;
  drive.connect(f1).connect(mix); drive.connect(f2).connect(g2).connect(mix); drive.connect(low).connect(mix);
  mix.connect(rattle).connect(out).connect(p).connect(to || (at ? soundAt(at, rolloff) : a.destination));
  for (const [type, mul, lev] of [['sawtooth', 1, 0.5], ['sawtooth', 1.015, 0.4], ['square', 0.5, 0.35]]) {
    const o = a.createOscillator(), g = a.createGain(); o.type = type; g.gain.value = lev * (1 - breath);
    f.forEach(([k, hz], i) => o.frequency[i ? 'linearRampToValueAtTime' : 'setValueAtTime'](hz * mul, t + k * dur));
    o.connect(g).connect(drive); o.start(t); o.stop(end + 0.05);
  }
  const n = a.createBufferSource(), ng = a.createGain(); n.buffer = noise; n.loop = true; ng.gain.value = breath;
  n.connect(ng).connect(drive); n.start(t, Math.random()); n.stop(end + 0.05);
  lfo.start(t); lfo.stop(end + 0.05);
}

const roar = (vol, pan) => throat({ vol, pan, dur: 2, f: [[0, 75], [0.18, 150], [0.5, 125], [1, 48]], mouth: [[0, 300], [0.2, 780], [0.6, 640], [1, 260]], breath: 0.4, flutter: 30 });
const growl = (vol, pan) => { const p = 0.9 + Math.random() * 0.3; throat({ vol, pan, dur: 0.8 + Math.random() * 0.5, f: [[0, 62 * p], [0.4, 84 * p], [1, 46 * p]], mouth: [[0, 260], [0.5, 480], [1, 280]], breath: 0.35, flutter: 22, depth: 0.5 }); };
const groan = (vol, pan) => throat({ vol, pan, dur: 2.3, f: [[0, 135], [0.25, 115], [1, 32]], mouth: [[0, 720], [0.4, 520], [1, 200]], breath: 0.35, flutter: 18 });
const snoreIn = (vol, pan) => throat({ vol, pan, dur: 1.5, f: [[0, 48], [1, 66]], mouth: [[0, 260], [1, 520]], breath: 0.7, flutter: 24, depth: 0.5, attack: 0.5 });
const snoreOut = (vol, pan) => throat({ vol: vol * 0.55, pan, dur: 1.6, f: [[0, 52], [1, 38]], mouth: [[0, 600], [1, 300]], breath: 0.9, flutter: 8, depth: 0.15, attack: 0.15 });
export const yetiSnort = (vol = 0.35) => throat({ vol, dur: 0.5, f: [[0, 70], [0.5, 105], [1, 60]], mouth: [[0, 420], [0.5, 800], [1, 380]], breath: 0.75, flutter: 34, depth: 0.5, attack: 0.3 });

// Follows what the Yeti is doing and makes the right noise for it, louder the nearer he is.
export function createYetiVoice() {
  let wasAngry = null, wasDead = null, next = 1, inhale = true;
  const to = new THREE.Vector3();
  return {
    update(dt, yeti, { angry, sleeping, here }, camera) {
      if (!yeti) return;
      const first = wasAngry === null;
      to.copy(yeti.root.position).sub(camera.position);
      const d = Math.hypot(to.x, to.z), near = here ? 1 / (1 + (d / 9) ** 2) : 0, yaw = camera.rotation.y;
      const pan = d > 0.5 ? THREE.MathUtils.clamp((to.x * Math.cos(yaw) - to.z * Math.sin(yaw)) / d, -1, 1) * 0.7 : 0;
      if (!first && here) {
        if (angry && !wasAngry) { roar(0.25 + 0.4 * near, pan); next = 2.4; }
        if (yeti.dead && !wasDead) groan(0.6 * Math.max(near, 0.3), pan);
      }
      wasAngry = angry; wasDead = yeti.dead;
      if (yeti.dead || !here || (next -= dt) > 0) return;
      if (sleeping) { (inhale ? snoreIn : snoreOut)(0.34 * near, pan); next = inhale ? 1.65 : 2.2; inhale = !inhale; }
      else if (angry) { if (Math.random() < 0.3) roar(0.45 * near, pan); else growl(0.42 * near, pan); next = 1.6 + Math.random() * 1.6; }
      else { growl(0.16 * near, pan); next = 5 + Math.random() * 7; }
    },
  };
}
