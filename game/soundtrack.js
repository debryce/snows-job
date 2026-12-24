// The game's background music: the player's own songs from the music maker (studio.js), round and round. main.js says
// which one belongs where. They are played live from what is written there, so a change to a song is heard at once, a
// little ahead of time and through an audio context of their own, so they carry on over the menus (which hold every
// other sound).
import { bankPianoKey } from './studiosounds.js';

const FADE_IN = 8; // seconds for the music to come in, gently at first
const SWELL = 2, SWELL_IN = 9.5; // how much louder the ending's music gets, and over how long (the melt and the reindeer leaving)
const LOUD = 0.04; // with the volume slider at 100%: well behind everything else
// Song 1, the main one, is mixed by instrument: [loudness, how much of it goes to the big hall]. The low ones stay
// nearly dry, or they would turn to mud.
const MIX = { piano: [1, 0.5], perc: [1, 0.28], low: [1, 0.05], bells: [1, 0.65], church: [1, 0.6], trumpet: [1, 0.6], strings: [1, 0.7], bass: [1.8, 0.06] };
// Song 4's strings play the very same low notes as its bass, which buried them: they are lifted well up, with the rumble
// they share taken out and the bowing brought forward.
const LOW_STRINGS = { loud: 2.3, hall: 0.35 }, SONG4_BASS = 1.3;
const LOW = new Set(['kick', 'floor', 'timpani']);
const AHEAD = 1.5; // seconds lined up ahead, so a busy moment in the game never trips it

export function createSoundtrack(saved, tuneOf) { // tuneOf(i): song i + 1, see `tune` in studio.js
  let a = null, input = null, master = null, bigHall = null, bus = null, level = 1;
  let volume = 1, knob = null, swell = null, swelled = false; // the player's own setting, 0 to 1, from the pause menu
  let at = 0, pos = 0, posAt = 0; // the song, the beat it is lined up to, and when that beat sounds
  let endAt = Infinity; // when the song first gets to its end (it goes round again after that)
  let startAt = 0; // when a song that is about to begin does
  let keysFor = null, keys = []; // piano keys the song still needs worked out
  const volumeFrom = (s) => { if (Number.isFinite(s?.musicVolume)) volume = Math.max(0, Math.min(1, s.musicVolume)); };
  const from = (s) => {
    if (Number.isInteger(s?.songOn)) at = Math.max(0, s.songOn);
    if (Number.isFinite(s?.songBeat)) pos = Math.max(0, s.songBeat);
  };
  volumeFrom(saved); from(saved);

  // What the song plays into: a dry way out, a way to the big hall, and a channel for each instrument that needs one.
  // Takes hold of a volume wherever it is now, for a new fade to start from.
  function hold(g) {
    const t = a.currentTime, v = g.value;
    g.cancelScheduledValues(t); g.setValueAtTime(v, t);
    return v;
  }
  function rise(g, to, secs, wait = 0, from = null) {
    const v = from ?? hold(g), t = a.currentTime + wait;
    g.setValueAtTime(v, t);
    g.linearRampToValueAtTime(v + (to - v) * 0.22, t + secs * 0.5); g.linearRampToValueAtTime(to, t + secs);
  }
  function newBus() {
    bus = { dry: a.createGain(), wet: a.createGain(), channels: new Map() };
    bus.dry.connect(input); bus.wet.connect(bigHall);
  }
  function lowStrings() {
    let c = bus.channels.get('strings');
    if (!c) {
      const thin = a.createBiquadFilter(), bow = a.createBiquadFilter(), send = a.createGain();
      c = a.createGain(); c.gain.value = LOW_STRINGS.loud; send.gain.value = LOW_STRINGS.hall;
      thin.type = 'highpass'; thin.frequency.value = 150; thin.Q.value = 0.5;
      bow.type = 'peaking'; bow.frequency.value = 900; bow.Q.value = 0.6; bow.gain.value = 5;
      c.connect(thin).connect(bow); bow.connect(bus.dry); bow.connect(send).connect(bus.wet);
      bus.channels.set('strings', c);
    }
    return c;
  }
  function channel(n) {
    if (at === 3 && n.s.id === 'strings') return lowStrings();
    if (at === 3 && n.s.id === 'bass') {
      let c = bus.channels.get('bass');
      if (!c) { c = a.createGain(); c.gain.value = SONG4_BASS; c.connect(bus.dry); bus.channels.set('bass', c); }
      return c;
    }
    if (at !== 0) return bus.dry;
    const id = n.s.id === 'perc' && LOW.has(n.key) ? 'low' : n.s.id;
    let c = bus.channels.get(id);
    if (!c) {
      const [loud, hall] = MIX[id] || [1, 0.4], send = a.createGain();
      c = a.createGain(); c.gain.value = loud; send.gain.value = hall;
      c.connect(bus.dry); c.connect(send).connect(bus.wet);
      bus.channels.set(id, c);
    }
    return c;
  }
  // The sound of a room: noise dying away over `secs`, `soft` being how dull its walls are.
  function room(secs, soft, curve) {
    const sr = a.sampleRate, len = Math.floor(sr * secs), ir = a.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const r = ir.getChannelData(c); let l = 0;
      for (let i = 0; i < len; i++) { l += (Math.random() * 2 - 1 - l) * soft; r[i] = l * (1 - i / len) ** curve; }
    }
    const hall = a.createConvolver(); hall.buffer = ir;
    return hall;
  }
  function start(fade = FADE_IN) {
    if (a) { if (a.state === 'suspended') a.resume().catch(() => {}); return; }
    a = new AudioContext({ latencyHint: 'playback' });
    // The same soft room and levelling as in the music maker.
    const hall = room(1.6, 0.5, 3), wet = a.createGain(), comp = a.createDynamicsCompressor();
    wet.gain.value = 0.22; comp.threshold.value = -14; comp.ratio.value = 4;
    input = a.createGain(); master = a.createGain(); knob = a.createGain(); swell = a.createGain();
    input.connect(comp); input.connect(hall).connect(wet).connect(comp);
    comp.connect(master).connect(knob).connect(swell).connect(a.destination);
    // The big hall: it answers a moment after the note, and without the rumble.
    bigHall = a.createDelay(0.1); bigHall.delayTime.value = 0.025;
    const thin = a.createBiquadFilter(); thin.type = 'highpass'; thin.frequency.value = 220;
    bigHall.connect(thin).connect(room(3.2, 0.45, 3.5)).connect(comp);
    knob.gain.value = volume ** 2; swell.gain.value = swelled ? SWELL : 1;
    master.gain.value = 0; master.gain.setValueAtTime(0, a.currentTime); if (level) rise(master.gain, LOUD * level, fade, 0, 0);
    newBus();
    a.resume().catch(() => {});
    setInterval(fill, 150);
  }
  function fill() {
    if (a.state !== 'running') return;
    const tune = tuneOf(at), now = a.currentTime;
    if (!tune?.notes.length) { pos = 0; return; }
    if (keysFor !== tune) { keysFor = tune; keys = [...new Set(tune.notes.filter((n) => n.s.id === 'piano').map((n) => n.key))]; }
    while (keys.length && !bankPianoKey(a, keys.pop())); // one new one at a time, they take a moment
    const beat = 60 / tune.tempo;
    if (posAt < now) posAt = now + 0.1;
    if (pos >= tune.end) pos = 0;
    while (posAt < now + AHEAD) {
      const to = Math.min(tune.end, pos + (now + AHEAD - posAt) / beat + 0.01);
      for (const n of tune.notes) {
        if (n.t < pos || n.t >= to) continue;
        const t = posAt + (n.t - pos) * beat;
        n.s.play(a, channel(n), t, n.key, n.v, tune.kit).off(t + n.d * beat);
      }
      posAt += (to - pos) * beat;
      if (to >= tune.end) endAt = Math.min(endAt, posAt);
      pos = to >= tune.end ? 0 : to;
    }
  }
  // Lets go of what is playing, and begins the song again in `wait` seconds.
  function fromTheTop(wait) {
    const old = bus, t = a.currentTime;
    for (const g of [old.dry, old.wet]) { hold(g.gain); g.gain.setTargetAtTime(0, t, 0.4); setTimeout(() => g.disconnect(), 4000); }
    newBus(); pos = 0; posAt = startAt = t + wait; endAt = Infinity;
  }
  // The beat being heard right now.
  function sounding() {
    const tune = a && tuneOf(at);
    if (!tune?.notes.length || posAt <= a.currentTime) return pos;
    if (a.currentTime < startAt) return 0;
    const b = pos - (posAt - a.currentTime) * tune.tempo / 60;
    return b < 0 ? Math.max(0, b + tune.end) : b;
  }
  // A new version of the game loads hidden behind the one being played. It stays quiet until it is really on screen:
  // when it is handed the player (restore), or when the first key or mouse event reaches it.
  for (const type of ['keydown', 'mousedown', 'mousemove']) window.addEventListener(type, () => start(), { capture: true, passive: true });

  return {
    save: () => ({ songOn: at, songBeat: Math.round(sounding() * 1000) / 1000, musicVolume: volume }),
    // Has song i, now playing, been heard right through to its end? (One with nothing in it counts.)
    playedOnce(i) { return !!a && at === i && (a.currentTime >= endAt || !tuneOf(at)?.notes.length); },
    get volume() { return volume; },
    set volume(v) { volumeFrom({ musicVolume: v }); knob?.gain.setTargetAtTime(volume ** 2, a.currentTime, 0.03); }, // squared: even steps to the ear
    restore(s) { if (Number.isFinite(s?.musicVolume)) this.volume = s.musicVolume; if (!a) from(s); start(2); }, // carries on from the same place in the song
    // Another song, from its beginning, as the last one fades away.
    setSong(i) {
      if (i === at) return;
      at = i; pos = 0; endAt = Infinity;
      if (!a) return;
      const t = a.currentTime;
      if (level && t < startAt) rise(master.gain, LOUD * level, FADE_IN, 0.9); // the last one was still waiting to begin
      fromTheTop(0.9);
      for (const g of [bus.dry, bus.wet]) { g.gain.value = 0; g.gain.setValueAtTime(0, t); rise(g.gain, 1, FADE_IN, 0.9, 0); }
    },
    // The music rises for the end of the story, and stays up through the credits.
    setSwell(on) {
      if (on === swelled) return;
      swelled = on;
      if (!a) return;
      hold(swell.gain); swell.gain.linearRampToValueAtTime(on ? SWELL : 1, a.currentTime + (on ? SWELL_IN : 1.5));
    },
    // After a silence the song begins again from the top, `wait` seconds later.
    setLevel(v, wait = 0.9) {
      if (v === level) return;
      level = v;
      if (!a) return;
      if (v) { fromTheTop(wait); rise(master.gain, LOUD * v, FADE_IN, wait); }
      else { hold(master.gain); master.gain.setTargetAtTime(0, a.currentTime, 0.6); } // out over a couple of seconds
    },
  };
}
