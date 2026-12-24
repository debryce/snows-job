// Y: the band's music studio. A piano keyboard, a big drum kit and a guitar, all synthesized,
// with a record button that layers takes on top of each other. The song is kept in the save
// and in files/song.json.
import { audioCtx } from './sound.js';

const FILE = 'song.json';
const NOTE = (n) => 440 * 2 ** ((n - 69) / 12);

// ---- Instruments ----
export function piano(a, out, t, midi) {
  const f = NOTE(midi), g = a.createGain(), lp = a.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 8, t); lp.frequency.exponentialRampToValueAtTime(f * 2, t + 1.2);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.28, t + 0.005); g.gain.exponentialRampToValueAtTime(0.001, t + 2.2);
  for (const [type, mul, vol] of [['triangle', 1, 1], ['sine', 2, 0.35], ['sine', 3, 0.12]]) {
    const o = a.createOscillator(), og = a.createGain();
    o.type = type; o.frequency.value = f * mul; o.detune.value = (Math.random() - 0.5) * 4; og.gain.value = vol;
    o.connect(og).connect(lp); o.start(t); o.stop(t + 2.3);
  }
  lp.connect(g).connect(out);
}

const noiseBuf = (a, secs) => {
  const b = a.createBuffer(1, a.sampleRate * secs, a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
};
let noise = null;
export function hiss(a, out, t, type, freq, vol, dur, q = 0.8) {
  noise ||= noiseBuf(a, 2);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + dur + 0.05);
}
export function thump(a, out, t, f0, f1, vol, dur, type = 'sine') {
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.7);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
}
export const DRUMS = {
  kick: { label: 'Kick', play: (a, o, t) => { thump(a, o, t, 160, 42, 1, 0.45); hiss(a, o, t, 'lowpass', 900, 0.15, 0.03); } },
  snare: { label: 'Snare', play: (a, o, t) => { thump(a, o, t, 260, 160, 0.35, 0.12, 'triangle'); hiss(a, o, t, 'bandpass', 2600, 0.55, 0.22, 0.6); } },
  hat: { label: 'Hi-hat', play: (a, o, t) => hiss(a, o, t, 'highpass', 8000, 0.3, 0.06) },
  open: { label: 'Open hat', play: (a, o, t) => hiss(a, o, t, 'highpass', 7500, 0.25, 0.45) },
  tom1: { label: 'High tom', play: (a, o, t) => thump(a, o, t, 300, 190, 0.6, 0.35) },
  tom2: { label: 'Mid tom', play: (a, o, t) => thump(a, o, t, 210, 130, 0.65, 0.4) },
  floor: { label: 'Floor tom', play: (a, o, t) => thump(a, o, t, 140, 85, 0.75, 0.55) },
  crash: { label: 'Crash', play: (a, o, t) => { hiss(a, o, t, 'highpass', 5000, 0.35, 1.6, 0.5); hiss(a, o, t, 'bandpass', 9000, 0.15, 1.2, 1.5); } },
  ride: { label: 'Ride', play: (a, o, t) => { hiss(a, o, t, 'bandpass', 6500, 0.2, 0.7, 3); thump(a, o, t, 3200, 3000, 0.03, 0.5); } },
};

// Plucked string (Karplus-Strong), cached per pitch.
const strCache = new Map();
export function pluck(a, out, t, midi, vol = 0.35, decay = 0) {
  const f = NOTE(midi), key = midi;
  let buf = strCache.get(key);
  if (!buf) {
    const n = Math.floor(a.sampleRate * 2.2), p = Math.max(2, Math.round(a.sampleRate / f));
    buf = a.createBuffer(1, n, a.sampleRate);
    const d = buf.getChannelData(0), line = new Float32Array(p);
    for (let i = 0; i < p; i++) line[i] = Math.random() * 2 - 1;
    for (let i = 0, k = 0; i < n; i++, k = (k + 1) % p) {
      const nx = (k + 1) % p;
      d[i] = line[k];
      line[k] = (line[k] + line[nx]) * 0.4985;
    }
    strCache.set(key, buf);
  }
  const s = a.createBufferSource(), g = a.createGain(), tone = a.createBiquadFilter();
  s.buffer = buf; tone.type = 'lowpass'; tone.frequency.value = 3800;
  g.gain.value = vol;
  if (decay) { g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + decay); }
  s.connect(tone).connect(g).connect(out); s.start(t);
  if (decay) s.stop(t + decay + 0.05);
}
// Open strings E A D G B E, and chord shapes as frets per string (-1 = muted).
export const OPEN = [40, 45, 50, 55, 59, 64];
export const CHORDS = {
  C: [-1, 3, 2, 0, 1, 0], G: [3, 2, 0, 0, 0, 3], D: [-1, -1, 0, 2, 3, 2], A: [-1, 0, 2, 2, 2, 0],
  E: [0, 2, 2, 1, 0, 0], Am: [-1, 0, 2, 2, 1, 0], Em: [0, 2, 2, 0, 0, 0], Dm: [-1, -1, 0, 2, 3, 1], F: [1, 3, 3, 2, 1, 1],
};
const CHORD_KEYS = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyU', 'KeyI', 'KeyO', 'KeyP'];
function strum(a, out, t, chord, down = true) {
  const frets = CHORDS[chord];
  if (!frets) return;
  const order = down ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0];
  let k = 0;
  for (const s of order) if (frets[s] >= 0) pluck(a, out, t + (k++) * 0.016, OPEN[s] + frets[s], 0.22);
}

// Piano: two octaves from C4. Computer keys: bottom row whites, home row blacks, then the top row for the next octave.
const PIANO_LOW = 60, PIANO_N = 25;
const PIANO_KEYS = {
  KeyZ: 60, KeyS: 61, KeyX: 62, KeyD: 63, KeyC: 64, KeyV: 65, KeyG: 66, KeyB: 67, KeyH: 68, KeyN: 69, KeyJ: 70, KeyM: 71,
  Comma: 72, KeyL: 73, Period: 74, Semicolon: 75, Slash: 76,
};
const DRUM_KEYS = { Digit1: 'kick', Space: 'kick', Digit2: 'snare', Digit3: 'hat', Digit4: 'open', Digit5: 'tom1', Digit6: 'tom2', Digit7: 'floor', Digit8: 'crash', Digit9: 'ride' };

export function createMusic(saved, onClose) {
  const st = saved?.music || {};
  let song = Array.isArray(st.song) ? st.song.filter((e) => Array.isArray(e) && Number.isFinite(e[0])) : [];
  let open = false, recording = false, playing = false, startAt = 0, lastChord = 'C', playTimers = [];
  let out = null;
  const ctx = () => {
    const a = audioCtx();
    if (!out) {
      out = a.createDynamicsCompressor();
      out.threshold.value = -14; out.ratio.value = 4;
      const vol = a.createGain(); vol.gain.value = 0.9;
      out.connect(vol).connect(a.destination);
    }
    return a;
  };

  // Play one event: [time, instrument, value, extra].
  function sound(inst, v, x, when = 0) {
    const a = ctx(), t = a.currentTime + when;
    if (inst === 'p') piano(a, out, t, v);
    else if (inst === 'd') DRUMS[v]?.play(a, out, t);
    else if (inst === 'g') strum(a, out, t, v, x !== 'u');
    else if (inst === 's') pluck(a, out, t, v, 0.3);
    flash(inst, v);
  }
  function hit(inst, v, x) {
    sound(inst, v, x);
    if (recording) song.push([+((performance.now() - startAt) / 1000).toFixed(3), inst, v, x ?? null]);
  }

  // ---- Screen ----
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;inset:0;display:none;align-items:center;justify-content:center;background:rgba(8,13,22,.78);
    font-family:Arial,sans-serif;color:white;z-index:26;user-select:none`;
  el.innerHTML = `
  <div style="width:min(1060px,96vw);max-height:94vh;overflow:auto;background:linear-gradient(#22324a,#182436);border:3px solid #a9cdee;border-radius:18px;box-shadow:0 14px 40px #000;padding:18px 22px">
    <div style="display:flex;align-items:center;gap:14px;margin-bottom:14px">
      <div style="font-size:26px;font-weight:bold;letter-spacing:1px">❄ Big Bulb Band Studio</div>
      <div style="flex:1"></div>
      <div class="rec ctl" title="Record" style="background:#7a2630"><span class="dot" style="display:inline-block;width:14px;height:14px;border-radius:50%;background:#ff4a4a;margin-right:8px;vertical-align:-2px"></span>Record</div>
      <div class="play ctl" style="background:#2d6a48">▶ Play</div>
      <div class="stop ctl" style="background:#45546a">■ Stop</div>
      <div class="clear ctl" style="background:#4a3a3a">Clear</div>
      <div class="time" style="font:bold 20px monospace;min-width:86px;text-align:right">0:00.0</div>
    </div>
    <div class="info" style="font-size:13px;color:#b9cbe0;margin:-6px 0 12px">Press Record and play: every take layers on top of the song. Y or Escape to close.</div>
    <div style="display:flex;gap:16px;flex-wrap:wrap">
      <div style="flex:1.25;min-width:420px;background:#0f1826;border-radius:14px;padding:12px">
        <div class="lbl">DRUMS <span>keys 1-9, Space = kick</span></div>
        <div class="kit" style="position:relative;height:300px"></div>
      </div>
      <div style="flex:1;min-width:330px;background:#0f1826;border-radius:14px;padding:12px">
        <div class="lbl">GUITAR <span>Q W E R T U I O P strum, click a string to pluck it</span></div>
        <div class="chords" style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-bottom:10px"></div>
        <div class="neck" style="position:relative;height:168px;border-radius:10px;background:linear-gradient(90deg,#e9f3fb,#cfe0ee);overflow:hidden"></div>
        <div style="display:flex;gap:6px;margin-top:8px">
          <div class="down ctl" style="flex:1;text-align:center;background:#3c5a7a">↓ Strum down</div>
          <div class="up ctl" style="flex:1;text-align:center;background:#3c5a7a">↑ Strum up</div>
        </div>
      </div>
    </div>
    <div style="background:#0f1826;border-radius:14px;padding:12px;margin-top:16px">
      <div class="lbl">KEYBOARD <span>Z X C V B N M , . / white, S D G H J L ; black</span></div>
      <div class="piano" style="position:relative;height:150px"></div>
    </div>
  </div>`;
  const style = document.createElement('style');
  style.textContent = `.ctl{padding:8px 14px;border-radius:9px;cursor:pointer;font-weight:bold;font-size:15px;box-shadow:0 2px 0 #0006}
    .ctl:hover{filter:brightness(1.2)} .ctl:active{transform:translateY(1px)}
    .lbl{font-weight:bold;letter-spacing:2px;font-size:14px;color:#cfe6ff;margin-bottom:8px} .lbl span{font-weight:normal;letter-spacing:0;color:#7f97b2;font-size:12px;margin-left:8px}`;
  document.head.append(style);
  document.body.append(el);
  const $ = (s) => el.querySelector(s);
  const timeEl = $('.time'), recBtn = $('.rec'), playBtn = $('.play');

  // Drum kit, laid out like a real kit seen from the drummer's stool.
  const pads = {};
  const kit = $('.kit');
  const pad = (id, key, x, y, w, h, cymbal) => {
    const d = document.createElement('div');
    d.style.cssText = `position:absolute;left:${x}%;top:${y}px;width:${w}px;height:${h}px;border-radius:50%;cursor:pointer;
      display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:13px;font-weight:bold;transition:transform .05s;
      ${cymbal ? 'background:radial-gradient(circle,#fff6c8,#d9c56a 55%,#9c8a3a);color:#4a3d10;border:2px solid #fff3b0'
        : 'background:radial-gradient(circle,#ffffff,#dbe7f1 60%,#a9bccd);color:#2b3e52;border:6px solid #c0392b;box-shadow:0 5px 0 #6f1f18'}`;
    d.innerHTML = `${DRUMS[id].label}<span style="font-size:11px;opacity:.7">${key}</span>`;
    d.onmousedown = (e) => { e.preventDefault(); hit('d', id); };
    kit.append(d);
    pads[id] = d;
  };
  pad('crash', '8', 2, 6, 120, 120, true);
  pad('ride', '9', 76, 8, 125, 125, true);
  pad('tom1', '5', 30, 14, 92, 92);
  pad('tom2', '6', 52, 14, 98, 98);
  pad('hat', '3', 1, 140, 100, 100, true);
  pad('open', '4', 13, 222, 70, 70, true);
  pad('snare', '2', 22, 130, 110, 110);
  pad('kick', '1', 41, 120, 160, 160);
  pad('floor', '7', 72, 145, 128, 128);

  // Guitar: chord buttons and six strings.
  const chordEls = {};
  Object.keys(CHORDS).forEach((c, i) => {
    const b = document.createElement('div');
    b.className = 'ctl';
    b.style.cssText = 'text-align:center;background:#2f4560;padding:8px 0';
    b.innerHTML = `${c}<div style="font-size:10px;opacity:.6">${CHORD_KEYS[i].slice(3)}</div>`;
    b.onmousedown = (e) => { e.preventDefault(); lastChord = c; hit('g', c, 'd'); drawChords(); };
    $('.chords').append(b);
    chordEls[c] = b;
  });
  const drawChords = () => { for (const [c, b] of Object.entries(chordEls)) b.style.background = c === lastChord ? '#5b86b8' : '#2f4560'; };
  drawChords();
  const strings = [];
  for (let s = 5; s >= 0; s--) {
    const row = document.createElement('div');
    const top = 12 + (5 - s) * 28;
    row.style.cssText = `position:absolute;left:0;right:0;top:${top}px;height:24px;cursor:pointer`;
    row.innerHTML = `<div style="position:absolute;left:0;right:0;top:${11 - (s < 3 ? 1 : 0)}px;height:${s < 3 ? 3 : 2}px;background:#7f8c99"></div>`;
    row.onmousedown = (e) => { e.preventDefault(); const f = CHORDS[lastChord][s]; hit('s', OPEN[s] + Math.max(0, f)); };
    $('.neck').append(row);
    strings[s] = row;
  }
  for (let i = 1; i < 6; i++) {
    const fret = document.createElement('div');
    fret.style.cssText = `position:absolute;top:0;bottom:0;left:${i * 16.6}%;width:3px;background:#a7b6c4;pointer-events:none`;
    $('.neck').append(fret);
  }
  $('.down').onmousedown = (e) => { e.preventDefault(); hit('g', lastChord, 'd'); };
  $('.up').onmousedown = (e) => { e.preventDefault(); hit('g', lastChord, 'u'); };

  // Piano keys.
  const keyEls = {};
  const pianoEl = $('.piano');
  const isBlack = (m) => [1, 3, 6, 8, 10].includes(m % 12);
  const whites = [];
  for (let m = PIANO_LOW; m < PIANO_LOW + PIANO_N; m++) if (!isBlack(m)) whites.push(m);
  const ww = 100 / whites.length;
  const keyName = (m) => Object.entries(PIANO_KEYS).find(([, v]) => v === m)?.[0].replace(/^Key/, '').replace('Comma', ',').replace('Period', '.').replace('Semicolon', ';').replace('Slash', '/') || '';
  whites.forEach((m, i) => {
    const k = document.createElement('div');
    k.style.cssText = `position:absolute;left:${i * ww}%;width:calc(${ww}% - 3px);top:0;height:150px;background:linear-gradient(#ffffff,#e6eef5);
      border-radius:0 0 8px 8px;cursor:pointer;color:#7a8a9a;font-size:12px;display:flex;align-items:flex-end;justify-content:center;padding-bottom:6px;box-sizing:border-box`;
    k.textContent = keyName(m);
    k.onmousedown = (e) => { e.preventDefault(); hit('p', m); };
    pianoEl.append(k); keyEls[m] = k; k.dataset.base = k.style.background;
  });
  whites.forEach((m, i) => {
    if (!isBlack(m + 1) || m + 1 >= PIANO_LOW + PIANO_N) return;
    const k = document.createElement('div');
    k.style.cssText = `position:absolute;left:calc(${(i + 1) * ww}% - ${ww * 0.32}%);width:${ww * 0.62}%;top:0;height:92px;background:linear-gradient(#5d6f84,#2c3a4b);
      border-radius:0 0 6px 6px;cursor:pointer;z-index:1;color:#c8d6e4;font-size:11px;display:flex;align-items:flex-end;justify-content:center;padding-bottom:5px;box-sizing:border-box`;
    k.textContent = keyName(m + 1);
    k.onmousedown = (e) => { e.preventDefault(); hit('p', m + 1); };
    pianoEl.append(k); keyEls[m + 1] = k; k.dataset.base = k.style.background;
  });

  // Little press flashes.
  function flash(inst, v) {
    if (!open) return;
    const pulse = (d, css) => {
      if (!d) return;
      d.style.transform = 'scale(0.93)'; d.style.filter = css;
      clearTimeout(d._ft); d._ft = setTimeout(() => { d.style.transform = ''; d.style.filter = ''; }, 110);
    };
    if (inst === 'd') pulse(pads[v], 'brightness(1.25)');
    else if (inst === 'p') pulse(keyEls[v], 'brightness(0.8) sepia(1) hue-rotate(170deg)');
    else if (inst === 'g') { pulse(chordEls[v], 'brightness(1.4)'); strings.forEach((s) => pulse(s, 'brightness(1.6)')); }
    else if (inst === 's') { const s = OPEN.findIndex((o, i) => v - o >= 0 && v - o < 5 && (i === 5 || v - OPEN[i + 1] < 0)); pulse(strings[s], 'brightness(1.6)'); }
  }

  // ---- Record / play ----
  function stopPlayback() { for (const t of playTimers) clearTimeout(t); playTimers = []; playing = false; }
  function playSong(fromNow = true) {
    stopPlayback();
    playing = true;
    if (fromNow) startAt = performance.now();
    for (const [t, inst, v, x] of song) playTimers.push(setTimeout(() => sound(inst, v, x), t * 1000));
    const end = song.reduce((m, e) => Math.max(m, e[0]), 0);
    if (!recording) playTimers.push(setTimeout(() => { playing = false; drawButtons(); }, end * 1000 + 1500));
  }
  function stopAll() {
    const was = recording;
    recording = false; stopPlayback(); drawButtons();
    if (was) { song.sort((a, b) => a[0] - b[0]); host.saveFile(FILE, JSON.stringify({ song }, null, 0)).catch(() => {}); }
  }
  function drawButtons() {
    recBtn.style.background = recording ? '#d23a48' : '#7a2630';
    recBtn.lastChild.textContent = recording ? 'Recording…' : 'Record';
    playBtn.style.background = playing && !recording ? '#3f9b66' : '#2d6a48';
  }
  recBtn.onclick = () => {
    if (recording) { stopAll(); return; }
    recording = true; startAt = performance.now();
    playSong(false); // hear the earlier takes while recording the new one
    drawButtons();
  };
  playBtn.onclick = () => { if (recording) return; playSong(); drawButtons(); };
  $('.stop').onclick = stopAll;
  $('.clear').onclick = () => { stopAll(); song = []; host.saveFile(FILE, JSON.stringify({ song })).catch(() => {}); };
  (function tick() {
    requestAnimationFrame(tick);
    if (!open) return;
    const s = recording || playing ? (performance.now() - startAt) / 1000 : 0;
    timeEl.textContent = `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
    timeEl.style.color = recording ? '#ff7a84' : 'white';
  })();

  // Keys play instruments while the studio is open, and never reach the game.
  window.addEventListener('keydown', (e) => {
    if (!open) return;
    if (e.code === 'AltLeft' || e.code === 'KeyV') return; // the talk key belongs to the app
    e.stopImmediatePropagation(); e.preventDefault();
    if (e.code === 'Escape' || e.code === 'KeyY') { if (!e.repeat) close(); return; }
    if (e.repeat) return;
    if (PIANO_KEYS[e.code]) hit('p', PIANO_KEYS[e.code]);
    else if (DRUM_KEYS[e.code]) hit('d', DRUM_KEYS[e.code]);
    else if (CHORD_KEYS.includes(e.code)) { lastChord = Object.keys(CHORDS)[CHORD_KEYS.indexOf(e.code)]; drawChords(); hit('g', lastChord, 'd'); }
  }, true);
  window.addEventListener('keyup', (e) => { if (open && e.code !== 'AltLeft' && e.code !== 'KeyV') e.stopImmediatePropagation(); }, true);

  // A song saved to files/ comes back even if the save was lost.
  if (!Array.isArray(st.song)) (async () => {
    try {
      const names = ((await host.listFiles()) || []).map((f) => String(typeof f === 'string' ? f : f?.name).split('/').pop());
      if (!names.includes(FILE)) return;
      const data = await (await fetch('/files/' + FILE)).json();
      if (Array.isArray(data?.song)) song = data.song;
    } catch { /* start empty */ }
  })();

  function show() { open = true; el.style.display = 'flex'; document.exitPointerLock(); drawButtons(); }
  function close() { if (!open) return; stopAll(); open = false; el.style.display = 'none'; onClose(); }
  if (st.open) show();

  return {
    get open() { return open; },
    show, close,
    toggle() { open ? close() : show(); },
    get song() { return song; },
    save: () => ({ music: { open, song } }),
  };
}
