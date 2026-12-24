// I: the music maker. One big piano roll over the whole screen with every instrument on it, one under the other, and a
// keyboard along the bottom that plays the chosen instrument (mouse, computer keys, or a real MIDI keyboard).
// What is written there is a pattern. The song view lays patterns out on tracks to make the whole song.
// There can be many songs. "Song 2" on screen is songs[1] in files/studio-song.json, which is where to find them when one
// is to be played somewhere in the game: { song: the one open, songs: [song] }. A song, all in beats: { tempo, patterns: [{ notes: [[section, note, start, length,
// loudness]] }], clips: [[pattern, track, start]], kit: { drum: which of its sounds },
// swing: true if every off-beat is played late, see swung() }.
import { audioCtx } from './sound.js';
import { SECTIONS, PERCUSSION, KIT, soundsOf, click, warmPiano } from './studiosounds.js';

const FILE = 'studio-song.json';
const TRACKS = 12, TH = 52, COLORS = ['#6fb7ff', '#ff9d5c', '#7fe0a8', '#ff7f8e', '#ffe066', '#d9a6ff', '#7fe3e6', '#ffb3d9'];
const KW = 230, RULER = 28, RH = 20, HEAD = 30, BEATS = 4, INK = '#0a111b';
const FONT = '"Trebuchet MS", sans-serif';
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const isBlack = (m) => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);
const noteName = (m) => NAMES[m % 12] + (Math.floor(m / 12) - 1);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const CODES = ['KeyZ', 'KeyS', 'KeyX', 'KeyD', 'KeyC', 'KeyV', 'KeyG', 'KeyB', 'KeyH', 'KeyN', 'KeyJ', 'KeyM', 'Comma', 'KeyL', 'Period', 'Semicolon', 'Slash'];
const LETTERS = 'ZSXDCVGBHNJM,L.;/';
const SNAPS = [['Bar', 4], ['Beat', 1], ['1/2 beat', 0.5], ['1/3 beat', 1 / 3], ['1/4 beat', 0.25], ['1/8 beat', 0.125], ['Off', 0]];

// Every line of the roll, top to bottom.
const ROWS = [], ROW_AT = new Map();
let rollH = 0;
for (const s of SECTIONS) {
  s.top = rollH; rollH += HEAD;
  const keys = s.keys || Array.from({ length: s.high - s.low + 1 }, (_, i) => s.high - i);
  s.first = ROWS.length;
  for (const key of keys) {
    const row = { s, key, y: rollH, i: ROWS.length, black: !s.keys && isBlack(key), label: s.keys ? PERCUSSION[key][0] : noteName(key) };
    ROW_AT.set(s.id + ':' + key, row); ROWS.push(row); rollH += RH;
  }
  s.last = ROWS.length - 1;
}

const unpack = (list) => (Array.isArray(list) ? list : []).slice(0, 6000).map((n) => {
  const row = Array.isArray(n) && ROW_AT.get(n[0] + ':' + n[1]);
  if (!row || !Number.isFinite(n[2]) || !Number.isFinite(n[3])) return null;
  return { row, t: Math.max(0, n[2]), d: Math.max(0.03, n[3]), v: Number.isFinite(n[4]) ? clamp(n[4], 0.05, 1) : 0.8 };
}).filter(Boolean);
const labelOf = (row) => (row.s.keys ? row.label + ' ' + ((KIT[row.key] || 0) + 1) : row.label);
// Swing: the first half of each beat takes two thirds of it, so the notes in between come late. From written beats to
// played ones, and back.
const swung = (b) => { const w = Math.floor(b), p = b - w; return w + (p < 0.5 ? p * 4 / 3 : (p + 0.5) * 2 / 3); };
const unswung = (b) => { const w = Math.floor(b), p = b - w; return w + (p < 2 / 3 ? p * 3 / 4 : p * 3 / 2 - 0.5); };
const r3 = (x) => Math.round(x * 1000) / 1000;

export function createStudio(saved, onClose) {
  let patterns = [{ notes: [] }], pat = patterns[0], notes = pat.notes; // the pattern on the roll, and its notes
  let clips = []; // the song: { pat, track, t }
  let tempo = 120, section = SECTIONS[0], shift = 0;
  // The roll and the song view each keep their own zoom, playhead, snap and scroll; the current one's are in the variables.
  let mode = 'roll', snap = 0.25, ppb = 90, cursor = 0;
  const views = { roll: { snap, ppb, cursor, x: 0, y: null }, song: { snap: BEATS, ppb: 24, cursor: 0, x: 0, y: 0 } };
  let open = false, dirty = true, lastLen = 1, packed = null;
  let swing = false; // for the whole song
  const heard = (b) => (swing ? swung(b) : b), written = (b) => (swing ? unswung(b) : b);
  const undo = [], sel = new Set();
  let songs = [null], songAt = 0; // every song as it is stored; the open one's place is only filled in when leaving it
  let clip = [];
  let range = null; // whole bars marked along the top: { a, b, from: the bar the drag began on }, in beats
  let aim = null; // where a paste goes: the marker, once it is put somewhere, or right after the ones just copied or pasted

  const setNotes = (list) => { notes = pat.notes = list; };
  const lengthOf = (p) => Math.max(BEATS, Math.ceil(p.notes.reduce((m, n) => Math.max(m, n.t + n.d), 0) / BEATS - 1e-6) * BEATS);
  const nameOf = (p) => 'Pattern ' + (patterns.indexOf(p) + 1), colorOf = (p) => COLORS[patterns.indexOf(p) % COLORS.length];
  function loadDoc(st) {
    const list = Array.isArray(st?.patterns) ? st.patterns : [{ notes: st?.notes }]; // from before there were patterns
    patterns = list.slice(0, 200).map((p) => ({ notes: unpack(p?.notes) }));
    if (!patterns.length) patterns.push({ notes: [] });
    clips = (Array.isArray(st?.clips) ? st.clips : []).filter((c) => Array.isArray(c) && patterns[c[0]] && Number.isFinite(c[2]))
      .map((c) => ({ pat: patterns[c[0]], track: clamp(Math.round(c[1]) || 0, 0, TRACKS - 1), t: Math.max(0, c[2]) }));
    for (const id of Object.keys(PERCUSSION)) KIT[id] = Number.isInteger(st?.kit?.[id]) ? clamp(st.kit[id], 0, soundsOf(id) - 1) : 0;
    swing = st?.swing === true;
    pat = patterns[0]; notes = pat.notes; sel.clear(); range = null; packed = null; dirty = true;
  }
  function load(st) {
    songs = [null]; songAt = 0;
    if (Array.isArray(st?.songs) && st.songs.length) {
      songs = st.songs.map((q) => (q && typeof q === 'object' ? q : null));
      songAt = Number.isInteger(st.song) ? clamp(st.song, 0, songs.length - 1) : 0;
      if (songs[songAt]) st = { ...st, ...songs[songAt] };
    }
    loadDoc(st);
    if (Number.isInteger(st?.cur) && patterns[st.cur]) { pat = patterns[st.cur]; notes = pat.notes; }
    tempo = Number.isFinite(st?.tempo) ? clamp(Math.round(st.tempo), 40, 240) : 120;
    section = SECTIONS.find((s) => s.id === st?.section) || section;
    for (const [id, v] of Object.entries(views)) {
      const from = st?.views?.[id];
      const step = SNAPS.find(([, b]) => Math.abs(b - from?.snap) < 1e-3);
      if (step) v.snap = step[1];
      if (Number.isFinite(from?.ppb)) v.ppb = zoomed(from.ppb, id);
      if (Number.isFinite(from?.cursor)) v.cursor = Math.max(0, from.cursor);
      for (const k of ['x', 'y']) if (Number.isFinite(from?.[k])) v[k] = from[k];
    }
    mode = st?.mode === 'song' ? 'song' : 'roll';
    if (Array.isArray(st?.copied?.list)) { // what was copied is still there after a live swap
      const c = st.copied, num = (v) => (Number.isFinite(v) ? Math.max(0, v) : 0);
      clip = c.mode === 'song' ? c.list.filter((q) => q && Number.isInteger(q.p) && Number.isInteger(q.track) && Number.isFinite(q.t)) : unpack(c.list);
      Object.assign(clip, { mode: c.mode === 'song' ? 'song' : 'roll', from: c.from, start: num(c.start), bars: num(c.bars), end: num(c.end) });
    }
    aim = Number.isFinite(st?.aim) ? Math.max(0, st.aim) : null;
    ({ snap, ppb, cursor } = views[mode]);
  }
  function zoomed(v, view = mode) { return view === 'song' ? clamp(v, 4, 120) : clamp(v, 14, 420); }
  const packClip = () => (clip.length ? { mode: clip.mode, from: clip.from, start: clip.start, bars: clip.bars, end: clip.end,
    list: clip.mode === 'song' ? [...clip] : clip.map((n) => [n.row.s.id, n.row.key, r3(n.t), r3(n.d), r3(n.v)]) } : null);
  const pack = () => (packed ||= {
    patterns: patterns.map((p) => ({ notes: p.notes.map((n) => [n.row.s.id, n.row.key, r3(n.t), r3(n.d), r3(n.v)]) })),
    clips: clips.map((c) => [patterns.indexOf(c.pat), c.track, r3(c.t)]), kit: { ...KIT }, swing,
  });
  // A whole song laid out for the game to play (soundtrack.js): { notes: [{ s: section, key, t, d, v }], end, tempo, kit },
  // in beats as they are heard, swing included. The same object comes back until the song is changed.
  const tunes = [];
  function tune(i) {
    const doc = i === songAt ? pack() : songs[i], bpm = i === songAt ? tempo : doc?.tempo;
    if (!doc) return null;
    if (tunes[i]?.doc === doc && tunes[i].bpm === bpm) return tunes[i];
    const pats = (doc.patterns || []).map((p) => { const q = { notes: unpack(p?.notes) }; q.len = lengthOf(q); return q; });
    const on = (b) => (doc.swing === true ? swung(b) : b), list = [];
    let end = BEATS;
    for (const c of doc.clips || []) {
      const p = Array.isArray(c) && Number.isFinite(c[2]) && pats[c[0]];
      if (!p) continue;
      end = Math.max(end, c[2] + p.len);
      for (const n of p.notes) list.push({ s: n.row.s, key: n.row.key, t: on(c[2] + n.t), d: on(c[2] + n.t + n.d) - on(c[2] + n.t), v: n.v });
    }
    return (tunes[i] = { doc, bpm, notes: list, end: on(end), tempo: Number.isFinite(bpm) ? clamp(bpm, 40, 240) : 120, kit: doc.kit || {} });
  }
  const changed = () => { packed = null; dirty = true; };
  const keep = () => { undo.push({ doc: pack(), cur: patterns.indexOf(pat), mode }); if (undo.length > 80) undo.shift(); };
  // The file is kept up to date while writing too, not only on closing, so nothing is lost however the game ends.
  let filed = null, filedTempo = 0, filedAt = 0;
  const write = () => {
    const doc = pack(); filed = doc; filedTempo = tempo; filedAt = performance.now();
    const again = () => { if (filed === doc) filed = null; }; // did not work: the next autosave tries again
    try { host.saveFile(FILE, JSON.stringify({ song: songAt, songs: songs.map((q, i) => (i === songAt ? { tempo, ...doc } : q)) }))?.catch?.(again); } catch { again(); }
  };
  const autosave = () => { if (performance.now() - filedAt > 1500 && (pack() !== filed || tempo !== filedTempo)) write(); };

  // ---- Sound ----
  let bus = null, song = null;
  function sound() {
    const a = audioCtx();
    if (!bus) {
      bus = a.createGain();
      const comp = a.createDynamicsCompressor(), vol = a.createGain(), hall = a.createConvolver(), wet = a.createGain();
      comp.threshold.value = -14; comp.ratio.value = 4; vol.gain.value = 0.85; wet.gain.value = 0.22;
      const n = Math.floor(a.sampleRate * 1.6), ir = a.createBuffer(2, n, a.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { l += (Math.random() * 2 - 1 - l) * 0.5; d[i] = l * (1 - i / n) ** 3; } }
      hall.buffer = ir;
      bus.connect(comp); bus.connect(hall).connect(wet).connect(comp); comp.connect(vol).connect(a.destination);
    }
    return a;
  }
  // Notes being held down by hand: who holds it -> { row, voice, from }
  const held = new Map(), pedal = new Set();
  let pedalDown = false;
  function press(who, row, vel = 0.8) {
    if (!row) return;
    release(who, true);
    const a = sound();
    held.set(who, { row, vel, voice: row.s.play(a, bus, a.currentTime, row.key, vel), from: play ? beatNow(true) : 0 });
    dirty = true;
  }
  function release(who, now) {
    const h = held.get(who);
    if (!h) return;
    if (pedalDown && !now && String(who).startsWith('midi')) { pedal.add(who); return; }
    pedal.delete(who); held.delete(who); dirty = true;
    h.voice.off(audioCtx().currentTime);
    if (!play?.rec) return;
    const to = beatNow(true);
    let t = h.from, d = Math.max(0.06, to - h.from);
    if (snap) { t = Math.round(t / snap) * snap; d = Math.max(snap, Math.round(d / snap) * snap); }
    notes.push({ row: h.row, t: Math.max(0, t), d, v: h.vel }); changed();
  }
  const releaseAll = () => { pedalDown = false; for (const w of [...held.keys()]) release(w, true); };
  function preview(row, d = 0.35, v = 0.8) { const a = sound(); row.s.play(a, bus, a.currentTime, row.key, v).off(a.currentTime + Math.min(d * 60 / tempo, 0.5)); }

  // ---- Play and record ----
  let play = null; // { rec, at: sound clock time of `beat`, beat, next: beat lined up so far }
  // How long whatever is on screen lasts: the pattern, or the whole song.
  const songEnd = () => (mode === 'song' ? clips.reduce((m, c) => Math.max(m, c.t + lengthOf(c.pat)), BEATS) : lengthOf(pat));
  function eachNote(from, to, fn) {
    if (mode !== 'song') { for (const n of notes) if (n.t >= from && n.t < to) fn(n, n.t); return; }
    for (const c of clips) if (c.t < to) for (const n of c.pat.notes) if (c.t + n.t >= from && c.t + n.t < to) fn(n, c.t + n.t);
  }
  const rawBeat = (ear) => { const a = audioCtx(); return written(heard(play.beat) + (a.currentTime - (ear ? a.outputLatency || 0 : 0) - play.at) * tempo / 60); };
  function beatNow(heard) {
    const b = rawBeat(heard);
    return play.wrapped && b < 0 ? Math.max(0, play.wrapped + b) : Math.max(play.wrapped ? 0 : play.start, b);
  }
  function start(rec) {
    stop();
    const a = sound();
    if (rec) keep();
    else if (cursor >= songEnd()) cursor = 0;
    song = a.createGain(); song.connect(bus);
    play = { rec, at: a.currentTime + 0.1, beat: cursor, start: cursor, next: cursor, wrapped: 0 };
    schedule(); buttons();
  }
  function stop() {
    if (!play) return;
    releaseAll(); // still held: ends here, and is written down if recording
    const rec = play.rec, a = audioCtx(), s = song;
    play = null; song = null;
    s.gain.setTargetAtTime(0, a.currentTime, 0.03); setTimeout(() => s.disconnect(), 250);
    if (rec) write();
    buttons();
  }
  function schedule() {
    if (!play) return;
    const horizon = 0.16 * tempo / 60;
    for (let guard = 0; guard < 4; guard++) {
      const end = play.rec ? Infinity : songEnd(), to = Math.min(end, rawBeat() + horizon);
      if (to > play.next) {
        const when = (b) => play.at + (heard(b) - heard(play.beat)) * 60 / tempo;
        eachNote(play.next, to, (n, t) => n.row.s.play(audioCtx(), song, when(t), n.row.key, n.v).off(when(t + n.d)));
        if (play.rec) for (let b = Math.ceil(play.next); b < to; b++) click(audioCtx(), song, when(b), b % BEATS === 0);
        play.next = to;
      }
      if (play.next < end) return;
      play.at += (heard(end) - heard(play.beat)) * 60 / tempo; play.beat = 0; play.next = 0; play.wrapped = end; // round again
    }
  }
  setInterval(() => { if (play) schedule(); }, 25);
  function setTempo(v) {
    if (play) { const b = rawBeat(); play.at = audioCtx().currentTime; play.beat = b; }
    tempo = v; dirty = true;
  }

  function setSwing(on) {
    keep();
    if (play) { const b = rawBeat(); play.at = audioCtx().currentTime; play.beat = b; }
    swing = on; changed();
  }

  // ---- Screen ----
  const el = document.createElement('div');
  el.className = 'mm';
  el.style.display = 'none';
  el.innerHTML = `
    <div class="mm-bar">
      <b class="mm-title">♪ Music Maker</b>
      <select class="mm-songs"></select><button class="mm-newsong">+ New Song</button>
      <span class="mm-views"><button data-view="roll">Piano Roll</button><button data-view="song">Song</button></span>
      <button class="mm-play"></button><button class="mm-rec"></button>
      <label>Tempo <input type="range" min="40" max="240"><b class="mm-bpm"></b></label>
      <label class="mm-swing"><input type="checkbox">Swing</label>
      <label>Snap <select>${SNAPS.map(([n], i) => `<option value="${i}">${n}</option>`).join('')}</select></label>
      <button class="mm-undo">Undo</button><button class="mm-clear">Clear</button>
      <span class="mm-midi"></span><i></i><button class="mm-x">✕</button>
    </div>
    <div class="mm-pats"></div>
    <div class="mm-tabs"></div>
    <div class="mm-scroll"><div class="mm-space"><canvas></canvas></div></div>
    <div class="mm-hint"></div>
    <canvas class="mm-keys"></canvas>`;
  const style = document.createElement('style');
  style.textContent = `.mm{position:fixed;inset:0;z-index:60;flex-direction:column;background:#152132;color:#eaf4ff;user-select:none;cursor:default}
    .mm-bar{display:flex;align-items:center;gap:8px;padding:9px 14px;background:#22344d;border-bottom:3px solid ${INK}} .mm-bar i{flex:1}
    .mm-title{font-size:21px;margin-right:8px} .mm label{display:flex;align-items:center;gap:7px;font-size:14px} .mm-bpm{min-width:34px;font-size:17px}
    .mm button,.mm select{font-size:15px;font-weight:bold;color:#eaf4ff;background:#3b587c;border:2.5px solid ${INK};border-radius:11px 9px 12px 8px;padding:6px 13px;cursor:pointer;outline:none}
    .mm button:hover{filter:brightness(1.18)} .mm button:active{transform:translateY(1px)} .mm-play{min-width:92px} .mm-rec{min-width:122px}
    .mm-tabs{display:flex;gap:7px;padding:7px 14px;background:#1b2a3f;border-bottom:3px solid ${INK}} .mm-tabs button{flex:1;color:#13202f;padding:5px 4px}
    .mm-pats{display:flex;gap:7px;padding:7px 14px 0;background:#1b2a3f;overflow-x:auto;flex:none} .mm-pats button{flex:none;color:#13202f;padding:5px 12px} .mm-pats .mm-new{color:#eaf4ff}
    .mm-del{margin-left:9px;padding:1px 5px;border-radius:7px;font-size:13px} .mm-del:hover{background:#e0364a;color:#fff}
    .mm-bar button,.mm-bar select{white-space:nowrap;flex:none} .mm-title{white-space:nowrap}
    .mm-swing,.mm-swing input{cursor:pointer} .mm-swing input{width:18px;height:18px;margin:0;accent-color:#6f9fd2}
    .mm-views{display:flex} .mm-views button:first-child{border-radius:11px 0 0 8px;margin-right:-2px} .mm-views button:last-child{border-radius:0 9px 12px 0}
    .mm-midi{font-size:13px;color:#8fd9a8} .mm-hint{font-size:12.5px;color:#9db4cd;background:#1b2a3f;padding:4px 14px;border-top:3px solid ${INK};flex:none}
    .mm-scroll{flex:1;min-height:0;overflow:scroll;overscroll-behavior:none} .mm-scroll canvas{position:sticky;left:0;top:0;display:block;touch-action:none}
    .mm-keys{height:138px;width:100%;flex:none;touch-action:none;cursor:pointer}`;
  document.head.append(style); document.body.append(el);
  const $ = (s) => el.querySelector(s);
  const scroll = $('.mm-scroll'), space = $('.mm-space'), cv = $('.mm-scroll canvas'), g = cv.getContext('2d'), kb = $('.mm-keys'), k = kb.getContext('2d');
  const tempoIn = $('input'), snapIn = $('label select'), songIn = $('.mm-songs'), swingIn = $('.mm-swing input');
  // Nothing done in here reaches the game behind it.
  for (const type of ['mousedown', 'click', 'wheel', 'contextmenu', 'dblclick']) el.addEventListener(type, (e) => { e.stopPropagation(); if (type === 'contextmenu') e.preventDefault(); });

  const tabs = SECTIONS.map((s) => {
    const b = document.createElement('button');
    b.textContent = s.name; b.style.background = s.color;
    b.onclick = () => { choose(s); scroll.scrollTop = s.keys ? s.top : clamp(ROW_AT.get(s.id + ':' + Math.min(s.high, s.base + 18)).y - HEAD, s.top, rollH); };
    $('.mm-tabs').append(b);
    return b;
  });
  const HINTS = {
    roll: 'Right click a pattern: copy it into a new one &nbsp;·&nbsp; click: add or drag a note &nbsp;·&nbsp; drag its end: longer &nbsp;·&nbsp; right click: remove &nbsp;·&nbsp; right click a drum\'s name: change its sound &nbsp;·&nbsp; click a bar number on top: select that bar, Shift+click: select up to there &nbsp;·&nbsp; Ctrl+drag: select notes &nbsp;·&nbsp; Ctrl+C / Ctrl+V: copy, paste (nothing selected: the whole pattern) &nbsp;·&nbsp; wheel: up and down, +Shift: sideways, +Ctrl: zoom &nbsp;·&nbsp; Space: play &nbsp;·&nbsp; ← →: octave',
    song: 'Right click a pattern: copy it into a new one &nbsp;·&nbsp; pick a pattern above, then click a track to place it &nbsp;·&nbsp; drag: move &nbsp;·&nbsp; right click: remove &nbsp;·&nbsp; click a bar number on top: select that bar, Shift+click: select up to there, Ctrl+C / Ctrl+V: copy, paste &nbsp;·&nbsp; Shift+wheel: sideways, Ctrl+wheel: zoom &nbsp;·&nbsp; Space: play the song',
  };
  const stash = () => Object.assign(views[mode], { snap, ppb, cursor }, open ? { x: Math.round(scroll.scrollLeft), y: Math.round(scroll.scrollTop) } : null);
  function unstash() { // puts the current view on screen the way it was left
    ({ snap, ppb, cursor } = views[mode]);
    const { x, y } = views[mode];
    $('.mm-tabs').style.display = mode === 'roll' ? '' : 'none'; kb.style.display = mode === 'roll' ? 'block' : 'none';
    $('.mm-rec').style.display = mode === 'roll' ? '' : 'none'; $('.mm-hint').innerHTML = HINTS[mode];
    buttons(); layout(); scroll.scrollLeft = x; scroll.scrollTop = y ?? ROW_AT.get('piano:78').y;
  }
  function setView(to) {
    if (to === mode) return;
    stop(); releaseAll(); stash(); drag = null; sel.clear(); range = null; mode = to; unstash();
  }
  for (const b of el.querySelectorAll('[data-view]')) b.onclick = () => setView(b.dataset.view);
  function openPattern(p) {
    if (p === pat) return;
    if (play?.rec) stop();
    pat = p; notes = p.notes; sel.clear(); range = aim = null; drag = null; buttons();
  }
  function deletePattern(p) { // and everywhere it was placed in the song; Undo brings it all back
    const at = patterns.indexOf(p), name = nameOf(p);
    if (at < 0) return;
    if (play && (play.rec || (mode === 'roll' && p === pat))) stop();
    keep(); drag = null; sel.clear(); range = null;
    patterns.splice(at, 1); clips = clips.filter((c) => c.pat !== p);
    if (!patterns.length) patterns.push({ notes: [] });
    // What was copied remembers patterns by number.
    const moved = (i) => (i === at ? -1 : i > at ? i - 1 : i);
    if (clip.mode === 'song') for (const c of clip) c.p = moved(c.p);
    clip.from = moved(clip.from);
    changed(); patsShown = '';
    if (p === pat) openPattern(patterns[Math.min(at, patterns.length - 1)]); else buttons();
    write(); tell(`${name} deleted: Undo brings it back`);
  }
  // Songs are saved as they are written; this puts the open one away and opens another.
  function openSong(i) {
    if (i === songAt || i < 0 || i > songs.length) return;
    stop(); releaseAll(); stash();
    const left = songAt + 1;
    songs[songAt] = { tempo, ...pack() };
    if (i === songs.length) songs.push(null);
    songAt = i; drag = null; aim = null; undo.length = 0;
    if (clip.mode === 'song') clip = []; else clip.from = -1; // notes can be taken along to another song
    loadDoc(songs[i]);
    tempo = Number.isFinite(songs[i]?.tempo) ? clamp(Math.round(songs[i].tempo), 40, 240) : 120;
    for (const v of Object.values(views)) { v.cursor = 0; v.x = 0; }
    patsShown = ''; unstash(); write(); tell(`Song ${left} saved: this is Song ${i + 1}`);
  }
  // One button per pattern, and one that starts a new one (patterns are saved as they are made).
  let patsShown = '';
  function patternButtons() {
    const now = patterns.length + ':' + patterns.indexOf(pat);
    if (now === patsShown) return;
    patsShown = now;
    const row = $('.mm-pats');
    row.replaceChildren(...patterns.map((p) => {
      const b = document.createElement('button');
      b.textContent = nameOf(p); b.style.background = colorOf(p);
      b.style.opacity = p === pat ? 1 : 0.5; b.style.boxShadow = p === pat ? 'inset 0 0 0 2px #fff' : '';
      b.onclick = () => { openPattern(p); sel.clear(); range = aim = null; dirty = true; }; // nothing marked: Ctrl+C takes all of it
      b.oncontextmenu = () => { // the whole pattern again, as a new one
        if (play?.rec) stop();
        keep(); const twin = { notes: p.notes.map((n) => ({ ...n })) }; patterns.push(twin); changed();
        openPattern(twin); write(); tell(`${nameOf(p)} copied into ${nameOf(twin)}`);
      };
      const x = document.createElement('span');
      x.className = 'mm-del'; x.textContent = '✕';
      x.onclick = (e) => { e.stopPropagation(); deletePattern(p); };
      b.append(x);
      return b;
    }));
    const add = document.createElement('button');
    add.className = 'mm-new'; add.textContent = '+ Save & New Pattern';
    add.onclick = () => {
      if (play?.rec) stop();
      keep(); const p = { notes: [] }; patterns.push(p); changed();
      if (mode === 'song') setView('roll'); // to write it
      cursor = 0; openPattern(p); write();
    };
    row.append(add);
    row.children[patterns.indexOf(pat)].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function choose(s) { if (s !== section) { section = s; shift = 0; } buttons(); }
  function buttons() {
    patternButtons();
    if (songIn.options.length !== songs.length) songIn.replaceChildren(...songs.map((_, i) => new Option('Song ' + (i + 1), i)));
    songIn.value = songAt;
    for (const b of el.querySelectorAll('[data-view]')) b.style.background = b.dataset.view === mode ? '#6f9fd2' : '';
    $('.mm-play').textContent = play && !play.rec ? '■ Stop' : '▶ Play';
    $('.mm-rec').textContent = play?.rec ? '■ Stop' : '● Record';
    $('.mm-rec').style.background = play?.rec ? '#e0364a' : '#8a2f3d';
    $('.mm-bpm').textContent = tempo; tempoIn.value = tempo; swingIn.checked = swing;
    snapIn.value = SNAPS.findIndex(([, v]) => v === snap);
    tabs.forEach((b, i) => { b.style.opacity = SECTIONS[i] === section ? 1 : 0.5; b.style.boxShadow = SECTIONS[i] === section ? '0 0 0 2px #fff' : ''; });
    dirty = true;
  }
  $('.mm-play').onclick = () => (play && !play.rec ? stop() : start(false));
  $('.mm-rec').onclick = () => (play?.rec ? stop() : start(true));
  songIn.onchange = () => { songIn.blur(); openSong(Number(songIn.value)); };
  $('.mm-newsong').onclick = () => openSong(songs.length);
  $('.mm-undo').onclick = () => undoOne();
  $('.mm-clear').onclick = () => { if (!(mode === 'song' ? clips : notes).length) return; stop(); keep(); if (mode === 'song') clips = []; else setNotes([]); sel.clear(); range = aim = null; cursor = 0; changed(); };
  $('.mm-x').onclick = () => close();
  tempoIn.oninput = () => { setTempo(Number(tempoIn.value)); $('.mm-bpm').textContent = tempo; };
  swingIn.onchange = () => { swingIn.blur(); setSwing(swingIn.checked); };
  snapIn.onchange = () => { snap = SNAPS[snapIn.value][1]; snapIn.blur(); dirty = true; };
  function undoOne() {
    let last; do last = undo.pop(); while (last && last.doc === pack());
    if (!last) return;
    if (play?.rec) stop();
    drag = null; loadDoc(last.doc); pat = patterns[last.cur] || patterns[0]; notes = pat.notes;
    patsShown = ''; setView(last.mode); buttons();
  }
  function nextSound(row) { // right click on a drum: its next sound
    keep(); KIT[row.key] = ((KIT[row.key] || 0) + 1) % soundsOf(row.key); changed(); preview(row);
  }

  let W = 0, H = 0, KBW = 0;
  const KBH = 138;
  const fit = (c, ctx, w, h) => {
    const d = window.devicePixelRatio || 1, pw = Math.round(w * d), ph = Math.round(h * d);
    if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; c.style.width = w + 'px'; c.style.height = h + 'px'; }
    ctx.setTransform(d, 0, 0, d, 0, 0);
  };
  function layout() {
    W = scroll.clientWidth; H = scroll.clientHeight; KBW = el.clientWidth;
    fit(cv, g, W, H); fit(kb, k, KBW, KBH);
    // Always some empty bars after the end to write in.
    const beats = Math.max((mode === 'song' ? 64 : 32) * BEATS, songEnd() + 16 * BEATS, play ? beatNow() + 8 * BEATS : 0);
    const w = Math.round(KW + beats * ppb) + 'px', h = RULER + (mode === 'song' ? TRACKS * TH : rollH) + 'px';
    if (space.style.width !== w) space.style.width = w;
    if (space.style.height !== h) space.style.height = h;
  }
  scroll.addEventListener('scroll', () => { dirty = true; });
  window.addEventListener('resize', () => { dirty = true; });

  // ---- Drawing ----
  const X = (beat) => KW + beat * ppb - scroll.scrollLeft, Y = (y) => RULER + y - scroll.scrollTop;
  const box = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
  function draw() {
    layout();
    const beat = play ? beatNow(true) : cursor, sx = scroll.scrollLeft / ppb, ex = sx + (W - KW) / ppb;
    if (mode === 'song') { drawSong(beat, sx, ex); drawTop(beat, sx, ex); return; }
    const lit = new Set([...held.values()].map((h) => h.row));
    if (play) for (const n of notes) if (n.t <= beat && beat < n.t + Math.max(n.d, 0.12)) lit.add(n.row);
    const seen = ROWS.filter((r) => Y(r.y) > RULER - RH && Y(r.y) < H);
    g.fillStyle = '#1a2839'; g.fillRect(0, 0, W, H);
    for (const r of seen) {
      const y = Y(r.y);
      g.fillStyle = r.black || (r.s.keys && r.i % 2) ? '#17243a' : '#203149'; g.fillRect(KW, y, W, RH - 1);
      if (lit.has(r)) { g.globalAlpha = 0.16; g.fillStyle = r.s.color; g.fillRect(KW, y, W, RH - 1); g.globalAlpha = 1; }
      if (!r.s.keys && r.key % 12 === 0) { g.fillStyle = '#4a6485'; g.fillRect(KW, y + RH - 1, W, 1); }
    }
    let step = snap && snap <= 1 ? snap : 1;
    while (step * ppb < 9) step = step < 1 ? 1 : step * 4;
    for (let i = Math.floor(sx / step); i * step <= ex; i++) {
      const b = i * step, whole = Math.abs(b - Math.round(b)) < 1e-6, bar = whole && Math.round(b) % BEATS === 0;
      g.fillStyle = bar ? '#6d8db3' : whole ? '#3a5270' : '#28394f'; g.fillRect(Math.round(X(b)), RULER, bar ? 2 : 1, H);
    }
    // Notes
    g.lineWidth = 2; g.textBaseline = 'middle';
    for (const n of notes) {
      const x = X(n.t), w = Math.max(5, n.d * ppb), y = Y(n.row.y);
      if (x > W || x + w < KW || y > H || y < RULER - RH) continue;
      const on = play && n.t <= beat && beat < n.t + n.d;
      box(g, x + 1, y + 1, w - 2, RH - 3, [6, 4, 6, 5]);
      g.fillStyle = on || sel.has(n) ? '#ffffff' : n.row.s.color; g.globalAlpha = 0.45 + 0.55 * n.v; g.fill(); g.globalAlpha = 1;
      g.strokeStyle = sel.has(n) ? '#ff5fa2' : INK; g.stroke();
      if (w > 34) { g.fillStyle = INK; g.font = 'bold 11px ' + FONT; g.fillText(labelOf(n.row), x + 7, y + RH / 2, w - 12); }
    }
    for (const h of held.values()) if (play?.rec) { g.fillStyle = '#ff5f70'; g.fillRect(X(h.from), Y(h.row.y) + 2, Math.max(3, (beat - h.from) * ppb), RH - 5); }
    if (drag?.mode === 'select') {
      const x = Math.min(drag.x, drag.x2) - scroll.scrollLeft, y = Math.min(drag.y, drag.y2) - scroll.scrollTop, w = Math.abs(drag.x2 - drag.x), h = Math.abs(drag.y2 - drag.y);
      g.fillStyle = 'rgba(255,95,162,.18)'; g.fillRect(x, y, w, h); g.strokeStyle = '#ff5fa2'; g.strokeRect(x, y, w, h);
    }
    // Instrument names between the parts
    for (const s of SECTIONS) {
      const y = Y(s.top);
      if (y > H || y < RULER - HEAD) continue;
      g.fillStyle = s.color; g.fillRect(0, y, W, HEAD - 1); g.fillStyle = INK; g.fillRect(0, y, W, 2); g.fillRect(0, y + HEAD - 3, W, 2);
      g.font = 'bold 17px ' + FONT; g.fillText(s.name, 14, y + HEAD / 2);
    }
    drawSideKeys(seen, lit);
    drawTop(beat, sx, ex);
    drawKeyboard(lit);
  }
  // The song: tracks from top to bottom, with patterns laid out along them.
  function drawSong(beat, sx, ex) {
    g.textBaseline = 'middle'; g.fillStyle = '#121c2b'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < TRACKS; i++) { g.fillStyle = i % 2 ? '#1b2a3f' : '#203149'; g.fillRect(KW, Y(i * TH), W, TH - 1); }
    const bottom = Math.min(H, Y(TRACKS * TH));
    let step = 1; while (step * ppb < 9) step *= 4;
    for (let b = Math.floor(sx / step) * step; b <= ex; b += step) {
      const bar = b % BEATS === 0;
      g.fillStyle = b % (BEATS * 4) === 0 ? '#6d8db3' : bar ? '#41597a' : '#2a3b52'; g.fillRect(Math.round(X(b)), RULER, bar ? 2 : 1, bottom - RULER);
    }
    g.lineWidth = 2.5;
    for (const c of clips) {
      const len = lengthOf(c.pat), x = X(c.t), w = len * ppb, y = Y(c.track * TH);
      if (x > W || x + w < KW || y > H || y + TH < RULER) continue;
      const on = play && c.t <= beat && beat < c.t + len;
      g.save(); box(g, x + 1.5, y + 2, w - 3, TH - 6, [9, 6, 10, 7]);
      g.fillStyle = colorOf(c.pat); g.globalAlpha = on ? 1 : 0.82; g.fill(); g.globalAlpha = 1;
      g.strokeStyle = sel.has(c) ? '#ff5fa2' : on ? '#fff' : INK; g.lineWidth = sel.has(c) ? 5 : 2.5; g.stroke(); g.clip();
      g.fillStyle = INK; g.font = 'bold 13px ' + FONT; g.fillText(nameOf(c.pat), Math.max(x, KW) + 8, y + 13);
      if (c.pat.notes.length) { // a little picture of its notes
        let top = Infinity, low = -Infinity;
        for (const n of c.pat.notes) { top = Math.min(top, n.row.i); low = Math.max(low, n.row.i); }
        for (const n of c.pat.notes) g.fillRect(x + n.t * ppb + 2, y + 23 + (low > top ? (n.row.i - top) / (low - top) : 0.5) * (TH - 33), Math.max(2, n.d * ppb - 1), 2.5);
      }
      g.restore();
    }
    for (let i = 0; i < TRACKS; i++) {
      const y = Y(i * TH);
      g.fillStyle = INK; g.fillRect(0, y, KW, TH); box(g, 3, y + 1, KW - 8, TH - 3, 9); g.fillStyle = '#30486a'; g.fill();
      g.fillStyle = '#eaf4ff'; g.font = 'bold 16px ' + FONT; g.fillText('Track ' + (i + 1), 16, y + TH / 2);
    }
  }
  function drawTop(beat, sx, ex) {
    // Bars along the top, and where the song is
    g.fillStyle = '#2c4362'; g.fillRect(0, 0, W, RULER); g.fillStyle = INK; g.fillRect(0, RULER - 2, W, 2);
    if (range) {
      const x1 = Math.max(KW, X(range.a)), x2 = Math.min(W, X(range.b));
      if (x2 > x1) {
        g.fillStyle = 'rgba(255,95,162,.13)'; g.fillRect(x1, RULER, x2 - x1, H);
        g.fillStyle = '#d1427f'; g.fillRect(x1, 0, x2 - x1, RULER - 2);
      }
    }
    g.font = 'bold 13px ' + FONT;
    const every = Math.max(1, Math.ceil(34 / (ppb * BEATS)));
    for (let b = Math.floor(sx / BEATS); b * BEATS <= ex; b++) if (b % every === 0 && X(b * BEATS) >= KW) { g.fillStyle = '#cfe4fb'; g.fillText(b + 1, X(b * BEATS) + 5, RULER / 2); }
    const px = X(beat);
    if (px >= KW - 1) {
      g.fillStyle = play?.rec ? '#ff5f70' : '#ffffff'; g.fillRect(px - 1, 0, 2, H);
      g.beginPath(); g.moveTo(px - 8, 2); g.lineTo(px + 8, 2); g.lineTo(px, RULER - 4); g.fill();
    }
    const secs = beat * 60 / tempo;
    g.fillStyle = '#2c4362'; g.fillRect(0, 0, KW, RULER - 2); g.fillStyle = '#fff'; g.font = 'bold 15px ' + FONT;
    g.fillText(`${Math.floor(secs / 60)}:${(Math.floor(secs % 60 * 10) / 10).toFixed(1).padStart(4, '0')}    bar ${Math.floor(beat / BEATS) + 1}`, 14, RULER / 2);
    g.fillStyle = INK; g.fillRect(KW - 2, 0, 3, H);
  }
  // The keys down the left side: a real piano on its side for tuned instruments, named pads for percussion.
  function drawSideKeys(seen, lit) {
    for (const r of seen) {
      const y = Y(r.y);
      if (r.s.keys) {
        g.fillStyle = INK; g.fillRect(0, y, KW, RH);
        box(g, 3, y + 1, KW - 8, RH - 2, 6); g.fillStyle = lit.has(r) ? r.s.color : '#4b3a34'; g.fill();
        g.fillStyle = lit.has(r) ? INK : '#ffe3cf'; g.font = 'bold 13px ' + FONT; g.fillText(labelOf(r), 14, y + RH / 2);
      } else if (!r.black) {
        // White keys reach half way under the black ones beside them.
        const up = r.key < r.s.high && isBlack(r.key + 1) ? RH / 2 : 0, down = r.key > r.s.low && isBlack(r.key - 1) ? RH / 2 : 0;
        g.fillStyle = lit.has(r) ? r.s.color : '#f7fbff'; g.fillRect(0, y - up, KW, RH + up + down);
        g.fillStyle = INK; g.fillRect(0, y - up - 1, KW, 1.5); g.fillRect(0, y + RH + down - 1, KW, 1.5);
        g.fillStyle = r.key % 12 === 0 ? '#13202f' : '#8496a8'; g.font = (r.key % 12 === 0 ? 'bold 14px ' : '12px ') + FONT; g.fillText(r.label, KW - 38, y + RH / 2);
      }
    }
    for (const r of seen) if (r.black) {
      const y = Y(r.y);
      box(g, -6, y, KW * 0.62 + 6, RH - 1, 5); g.fillStyle = lit.has(r) ? r.s.color : '#25303d'; g.fill(); g.strokeStyle = INK; g.stroke();
      if (!lit.has(r)) { g.fillStyle = '#46566a'; g.fillRect(4, y + 3, KW * 0.62 - 12, 3); }
    }
  }
  // The keyboard along the bottom. Each key: { row, x, y, w, h, black, letter }
  const LOW = 24, HIGH = 96;
  function bottomKeys() {
    const out = [], letter = (i) => LETTERS[i] ?? '';
    if (section.keys) {
      const cols = Math.ceil(section.keys.length / 2), w = KBW / cols, h = KBH / 2;
      section.keys.forEach((key, i) => out.push({ row: ROW_AT.get(section.id + ':' + key), x: (i % cols) * w, y: Math.floor(i / cols) * h, w, h, letter: letter(i) }));
      return out;
    }
    let whites = 0; for (let m = LOW; m <= HIGH; m++) if (!isBlack(m)) whites++;
    const w = KBW / whites, blacks = [], first = section.base + shift * 12;
    let x = 0;
    for (let m = LOW; m <= HIGH; m++) {
      const key = { m, row: ROW_AT.get(section.id + ':' + m), y: 0, letter: letter(m - first), black: isBlack(m) };
      if (key.black) blacks.push(Object.assign(key, { x: x - w * 0.31, w: w * 0.62, h: KBH * 0.6 }));
      else { out.push(Object.assign(key, { x, w, h: KBH })); x += w; }
    }
    return out.concat(blacks);
  }
  function drawKeyboard(lit) {
    k.fillStyle = INK; k.fillRect(0, 0, KBW, KBH); k.textAlign = 'center'; k.textBaseline = 'middle'; k.lineWidth = 2; k.strokeStyle = INK;
    for (const key of bottomKeys()) {
      const on = key.row && lit.has(key.row), mid = key.x + key.w / 2;
      box(k, key.x + 1, key.y + (section.keys ? 2 : -6), key.w - 2, key.h + (section.keys ? -4 : 3), section.keys ? 10 : 6);
      k.fillStyle = on ? section.color : section.keys ? '#4b3a34' : key.black ? (key.row ? '#25303d' : '#4a5563') : key.row ? '#f7fbff' : '#8695a5';
      k.fill(); k.stroke();
      if (section.keys) {
        k.fillStyle = on ? INK : '#ffe3cf'; k.font = 'bold 14px ' + FONT; k.fillText(labelOf(key.row), mid, key.y + key.h / 2 - 8, key.w - 8);
        k.font = 'bold 13px ' + FONT; k.fillStyle = on ? INK : '#c79a80'; k.fillText(key.letter, mid, key.y + key.h / 2 + 14);
        continue;
      }
      if (key.letter && key.row) { k.font = 'bold 15px ' + FONT; k.fillStyle = key.black ? '#fff' : '#2f6fb5'; k.fillText(key.letter, mid, key.h - (key.black ? 16 : 38)); }
      if (key.m % 12 === 0) { k.font = 'bold 12px ' + FONT; k.fillStyle = '#44566a'; k.fillText(noteName(key.m), mid, KBH - 16); }
    }
  }
  function keyUnder(e) {
    const r = kb.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    return bottomKeys().reverse().find((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h)?.row;
  }
  kb.addEventListener('pointerdown', (e) => {
    if (e.button === 2 && section.keys) { const row = keyUnder(e); if (row) nextSound(row); }
    if (e.button) return; kb.setPointerCapture(e.pointerId); press('mouse', keyUnder(e)); });
  kb.addEventListener('pointermove', (e) => { if (!(e.buttons & 1)) return; const row = keyUnder(e); if (row !== held.get('mouse')?.row) row ? press('mouse', row) : release('mouse'); });
  for (const t of ['pointerup', 'pointercancel']) kb.addEventListener(t, () => release('mouse'));

  // ---- Writing notes with the mouse ----
  let drag = null;
  const where = (e) => {
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, cy = y - RULER + scroll.scrollTop;
    return { x, y, beat: Math.max(0, (x - KW + scroll.scrollLeft) / ppb), row: ROWS.find((q) => cy >= q.y && cy < q.y + RH) };
  };
  const noteAt = (p) => { for (let i = notes.length - 1; i >= 0; i--) { const n = notes[i]; if (n.row === p.row && p.beat >= n.t && p.beat < n.t + Math.max(n.d, 6 / ppb)) return n; } return null; };
  const onEnd = (n, p) => { const w = n.d * ppb; return p.x - X(n.t) > w - Math.min(10, w * 0.35); };
  const near = (b) => (snap ? Math.round(b / snap) * snap : b), under = (b) => (snap ? Math.floor(b / snap + 1e-6) * snap : b);
  const wipe = (p) => { const n = noteAt(p); if (n) { notes.splice(notes.indexOf(n), 1); sel.delete(n); changed(); } };
  // On the song view: patterns instead of notes.
  const trackAt = (p) => Math.floor((p.y - RULER + scroll.scrollTop) / TH);
  const clipAt = (p) => { const tr = trackAt(p); for (let i = clips.length - 1; i >= 0; i--) { const c = clips[i]; if (c.track === tr && p.beat >= c.t && p.beat < c.t + lengthOf(c.pat)) return c; } return null; };
  const wipeClip = (p) => { const c = clipAt(p); if (c) { clips.splice(clips.indexOf(c), 1); changed(); } };
  // Clicking a bar number marks that bar, and Shift+click or right-dragging marks more: whole bars, and everything that starts in them.
  function pickRange() { sel.clear(); for (const q of mode === 'song' ? clips : notes) if (q.t >= range.a - 1e-3 && q.t < range.b - 1e-3) sel.add(q); }
  function markTo(b) {
    const bar = Math.floor(b / BEATS) * BEATS;
    range.a = Math.min(range.from, bar); range.b = Math.max(range.from, bar) + BEATS; aim = range.a; if (!play) cursor = aim; pickRange();
  }
  function markBar(b) { range = { from: Math.floor(b / BEATS) * BEATS }; markTo(b); }
  function songDown(e, p) {
    if (p.x < KW || trackAt(p) >= TRACKS) return;
    sel.clear(); range = null; keep();
    if (e.button === 2) { drag = { mode: 'wipe' }; wipeClip(p); return; }
    let c = clipAt(p);
    if (!c) { c = { pat, track: trackAt(p), t: under(p.beat) }; clips.push(c); changed(); }
    openPattern(c.pat);
    drag = { mode: 'clip', c, t: c.t, beat: p.beat };
  }
  cv.addEventListener('pointerdown', (e) => {
    const p = where(e);
    if (e.button !== 0 && e.button !== 2) return;
    e.preventDefault(); cv.setPointerCapture(e.pointerId); dirty = true;
    if (p.y < RULER) {
      if (p.x < KW) return;
      if (e.shiftKey && range) { drag = { mode: 'range' }; markTo(p.beat); return; }
      if (e.button === 2 || e.shiftKey) { markBar(p.beat); drag = { mode: 'range' }; } else { drag = { mode: 'seek' }; putMarker(p.beat); }
      return;
    }
    if (mode === 'song') { songDown(e, p); return; }
    if (e.button === 2 && p.x < KW && p.row?.s.keys) { choose(p.row.s); nextSound(p.row); return; }
    if (p.x < KW) { if (p.row) { choose(p.row.s); drag = { mode: 'keys' }; press('mouse', p.row); } return; }
    range = null;
    if (e.button === 2) { keep(); drag = { mode: 'wipe' }; wipe(p); return; }
    if (e.ctrlKey) { sel.clear(); drag = { mode: 'select', x: p.x + scroll.scrollLeft, y: p.y + scroll.scrollTop }; drag.x2 = drag.x; drag.y2 = drag.y; return; }
    if (!p.row) return;
    choose(p.row.s); keep();
    let n = noteAt(p);
    const fresh = !n;
    if (!n) { n = { row: p.row, t: under(p.beat), d: lastLen, v: 0.8 }; notes.push(n); changed(); }
    if (!sel.has(n)) sel.clear();
    lastLen = n.d;
    preview(n.row, n.d, n.v);
    const group = (sel.size ? [...sel] : [n]).map((q) => ({ n: q, t: q.t, d: q.d, i: q.row.i }));
    drag = { mode: !fresh && onEnd(n, p) ? 'size' : 'move', n, group, beat: p.beat, i: p.row.i };
  });
  cv.addEventListener('pointermove', (e) => {
    const p = where(e);
    if (!drag && mode === 'song') { cv.style.cursor = p.y < RULER ? 'pointer' : p.x < KW ? 'default' : clipAt(p) ? 'move' : 'crosshair'; return; }
    if (!drag) {
      const n = p.x >= KW && p.y >= RULER && noteAt(p);
      cv.style.cursor = p.x < KW ? 'pointer' : n ? (onEnd(n, p) ? 'ew-resize' : 'move') : p.y < RULER ? 'pointer' : 'crosshair';
      return;
    }
    dirty = true;
    if (drag.mode === 'seek') putMarker(p.beat);
    else if (drag.mode === 'range') {
      if (p.x > W - 24) scroll.scrollLeft += 24; else if (p.x < KW + 12) scroll.scrollLeft -= 24;
      markTo(where(e).beat);
    }
    else if (drag.mode === 'keys') { if (p.row && p.row !== held.get('mouse')?.row) press('mouse', p.row); }
    else if (drag.mode === 'wipe') { if (p.x >= KW && p.y >= RULER) (mode === 'song' ? wipeClip : wipe)(p); }
    else if (drag.mode === 'clip') { drag.c.t = Math.max(0, drag.t + near(p.beat - drag.beat)); drag.c.track = clamp(trackAt(p), 0, TRACKS - 1); changed(); }
    else if (drag.mode === 'select') {
      drag.x2 = Math.max(KW, p.x) + scroll.scrollLeft; drag.y2 = p.y + scroll.scrollTop;
      const [x1, x2] = [drag.x, drag.x2].sort((a, b) => a - b).map((x) => (x - KW) / ppb), [y1, y2] = [drag.y, drag.y2].sort((a, b) => a - b).map((y) => y - RULER);
      sel.clear(); for (const n of notes) if (n.t < x2 && n.t + n.d > x1 && n.row.y < y2 && n.row.y + RH > y1) sel.add(n);
    } else if (drag.mode === 'size') {
      const by = near(p.beat - drag.beat);
      for (const q of drag.group) q.n.d = Math.max(snap || 0.06, q.d + by);
      lastLen = drag.n.d; changed();
    } else if (drag.mode === 'move') {
      const was = drag.n.row;
      let by = near(p.beat - drag.beat), rows = p.row ? p.row.i - drag.i : drag.rows || 0;
      by = Math.max(by, -Math.min(...drag.group.map((q) => q.t)));
      rows = clamp(rows, -Math.min(...drag.group.map((q) => q.i)), ROWS.length - 1 - Math.max(...drag.group.map((q) => q.i)));
      drag.rows = rows;
      for (const q of drag.group) { q.n.t = q.t + by; q.n.row = ROWS[q.i + rows]; }
      if (drag.n.row !== was) { preview(drag.n.row, 0.3, drag.n.v); choose(drag.n.row.s); }
      changed();
    }
  });
  for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => { release('mouse'); drag = null; dirty = true; });
  // The marker goes on the snap line nearest the mouse, or on the bar line when its number is clicked. Pastes start there.
  function putMarker(b) {
    const line = Math.round(b / BEATS) * BEATS, off = (b - line) * ppb;
    b = off > -6 && off < Math.min(14, ppb * 0.4) ? line : near(b);
    markBar(b); aim = b; seek(b);
  }
  function seek(b) { const rec = play?.rec; if (rec) return; cursor = near(b); if (play) start(false); dirty = true; }
  scroll.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    const x = e.clientX - cv.getBoundingClientRect().left - KW, b = (x + scroll.scrollLeft) / ppb;
    ppb = zoomed(ppb * Math.exp(-e.deltaY * 0.0015));
    layout(); scroll.scrollLeft = b * ppb - x; dirty = true;
  }, { passive: false });

  let telling = 0;
  function tell(text) { // a few words in the line of hints, for a moment
    const hint = $('.mm-hint');
    hint.textContent = text; hint.style.color = '#ffe066';
    clearTimeout(telling); telling = setTimeout(() => { hint.innerHTML = HINTS[mode]; hint.style.color = ''; dirty = true; }, 3500);
    dirty = true;
  }
  function removeSelected() {
    if (!sel.size) return;
    keep();
    if (mode === 'song') clips = clips.filter((c) => !sel.has(c)); else setNotes(notes.filter((n) => !sel.has(n)));
    sel.clear(); range = null; changed();
  }
  // Patterns are remembered by number, since undoing makes them anew.
  function copy(cut) {
    if (range) { pickRange(); if (!sel.size) range = null; } // nothing in those bars
    // Nothing marked: the whole pattern, to paste into another one.
    const whole = !range && !sel.size && !cut, kind = whole ? 'roll' : mode;
    if (whole && mode === 'roll') for (const n of notes) sel.add(n);
    const all = whole ? [...notes] : [...sel];
    if (!all.length) { tell('Nothing here to copy'); return; }
    const first = whole ? 0 : range ? range.a : under(Math.min(...all.map((n) => n.t)));
    clip = all.map((n) => (kind === 'song' ? { p: patterns.indexOf(n.pat), track: n.track, t: n.t - first } : { ...n, t: n.t - first }));
    clip.from = patterns.indexOf(pat); clip.start = first;
    clip.mode = kind; clip.bars = range ? range.b - range.a : 0;
    clip.end = range ? range.b : Math.max(...all.map((n) => n.t + n.d));
    if (range && !play) cursor = cut ? range.a : range.b; // the copy goes right after, unless the playhead is put elsewhere
    aim = range ? (cut ? range.a : range.b) : null;
    tell(`${cut ? 'Cut' : 'Copied'} ${all.length} ${kind === 'song' ? 'pattern' : 'note'}${all.length > 1 ? 's' : ''}: click the numbers on top where it should go, then Ctrl+V`);
    dirty = true;
  }
  // Pastes exactly at the marker if it was put somewhere since copying, otherwise straight after what was copied (or in
  // another pattern, at the same place it had in the first). Pasting again carries on after that.
  function paste() {
    if (!clip.length) { tell('Nothing copied yet: select something and press Ctrl+C'); return; }
    if (clip.mode === 'song' && mode !== 'song') { tell('Those are patterns from the song: paste them in the Song view'); return; }
    if (clip.mode !== mode) setView('roll'); // notes go into the chosen pattern: show it
    keep();
    const other = mode === 'roll' && clip.from !== patterns.indexOf(pat);
    const at = aim ?? (other ? clip.start : clip.bars || (!play && cursor > 0) ? cursor : Math.ceil(clip.end / BEATS - 1e-6) * BEATS);
    sel.clear(); range = null;
    for (const c of clip) {
      if (mode === 'song' && !patterns[c.p]) continue;
      const n = mode === 'song' ? { pat: patterns[c.p], track: c.track, t: c.t + at } : { ...c, t: c.t + at };
      const list = mode === 'song' ? clips : notes;
      // Already there, the same: not twice on top of each other.
      const same = list.find((q) => Math.abs(q.t - n.t) < 1e-3 && (mode === 'song' ? q.pat === n.pat && q.track === n.track : q.row === n.row && Math.abs(q.d - n.d) < 1e-3));
      if (!same) list.push(n);
      sel.add(same || n);
    }
    if (!sel.size) { tell('The copied patterns were deleted'); return; }
    if (clip.bars) { clip.end = at + clip.bars; range = { a: at, b: clip.end, from: at }; }
    else clip.end = Math.max(...[...sel].map((n) => n.t + n.d));
    clip.from = patterns.indexOf(pat);
    aim = clip.bars ? clip.end : Math.ceil(clip.end / BEATS - 1e-6) * BEATS;
    if (!play) cursor = aim;
    changed(); layout();
    if (!play && (X(at) > W - 60 || X(at) < KW)) scroll.scrollLeft = Math.max(0, at * ppb - 80);
    if (mode === 'roll' && sel.size) { // bring them into view if they are all further up or down
      const ys = [...sel].map((n) => n.row.y);
      if (!ys.some((y) => Y(y) >= RULER && Y(y) < H - RH)) scroll.scrollTop = Math.max(0, Math.min(...ys) - 80);
    }
    tell(`Pasted at bar ${Math.floor(at / BEATS + 1e-6) + 1}`);
  }

  // ---- Computer keys ----
  function rowFor(i) { // i: how many keys up from the first one
    if (section.keys) return ROW_AT.get(section.id + ':' + section.keys[i]);
    return ROW_AT.get(section.id + ':' + (section.base + shift * 12 + i));
  }
  window.addEventListener('keydown', (e) => {
    if (!open || e.code === 'AltLeft') return; // the talk key belongs to the app
    e.stopImmediatePropagation(); e.preventDefault();
    if (e.ctrlKey) {
      if (e.code === 'KeyZ') undoOne();
      else if (e.repeat) return;
      else if (e.code === 'KeyC') copy();
      else if (e.code === 'KeyX') { copy(true); removeSelected(); } else if (e.code === 'KeyV') paste();
      else if (e.code === 'KeyA' && mode === 'roll') { range = null; for (const n of notes) sel.add(n); dirty = true; }
      return;
    }
    if (e.repeat) return;
    if (e.code === 'Escape' || e.code === 'KeyI') close();
    else if (e.code === 'Space') play ? stop() : start(false);
    else if (e.code === 'Delete' || e.code === 'Backspace') removeSelected();
    else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      const to = shift + (e.code === 'ArrowLeft' ? -1 : 1), low = section.base + to * 12;
      if (!section.keys && low + 12 > section.low && low < section.high) { shift = to; dirty = true; }
    } else if (CODES.includes(e.code)) press(e.code, rowFor(CODES.indexOf(e.code)));
  }, true);
  window.addEventListener('keyup', (e) => { if (!open || e.code === 'AltLeft') return; e.stopImmediatePropagation(); e.preventDefault(); release(e.code); }, true);
  window.addEventListener('blur', () => { if (open) releaseAll(); });

  // ---- A real MIDI keyboard, if one is plugged in ----
  let midi = null;
  function midiRow(m) {
    if (section.keys) return rowFor((((m - 36) % section.keys.length) + section.keys.length) % section.keys.length);
    while (m < section.low) m += 12;
    while (m > section.high) m -= 12;
    return ROW_AT.get(section.id + ':' + m);
  }
  function onMidi(e) {
    if (!open || !e.data) return;
    const [status, n, v] = e.data, kind = status & 0xf0;
    if (kind === 0x90 && v > 0) press('midi' + n, midiRow(n), clamp(v / 127, 0.1, 1));
    else if (kind === 0x80 || kind === 0x90) release('midi' + n);
    else if (kind === 0xb0 && n === 64) { pedalDown = v >= 64; if (!pedalDown) for (const w of [...pedal]) release(w); }
  }
  function plug() {
    const ins = [...midi.inputs.values()].filter((i) => i.state !== 'disconnected');
    for (const i of ins) i.onmidimessage = onMidi;
    $('.mm-midi').textContent = ins.length ? '🎹 ' + ins.map((i) => i.name || 'MIDI keyboard').join(', ') : '';
  }
  function findMidi() {
    if (midi || !navigator.requestMIDIAccess) return;
    navigator.requestMIDIAccess().then((m) => { midi = m; m.onstatechange = plug; plug(); }).catch(() => {});
  }

  function show() {
    if (open) return;
    open = true; el.style.display = 'flex'; document.exitPointerLock?.();
    unstash(); findMidi(); warmPiano(audioCtx());
  }
  function hide() { stash(); stop(); releaseAll(); drag = null; open = false; el.style.display = 'none'; }
  function close() { if (!open) return; hide(); write(); onClose(); }

  (function tick() {
    requestAnimationFrame(tick);
    if (!open) return;
    if (document.pointerLockElement) document.exitPointerLock(); // a capture asked for just before opening
    if (play) {
      const x = X(beatNow(true));
      if (!drag && (x > W - 60 || x < KW)) scroll.scrollLeft = Math.max(0, beatNow(true) * ppb - 40); // turn the page
      dirty = true;
    }
    if (dirty) { dirty = false; draw(); }
    autosave();
  })();

  load(saved?.studio);
  filed = pack(); filedTempo = tempo;
  // A song saved to files/ comes back even if the save was lost or empty, or the game was started over.
  const nothing = () => songs.length === 1 && !clips.length && patterns.length === 1 && !notes.length;
  if (nothing()) (async () => {
    try {
      const names = ((await host.listFiles()) || []).map((f) => String(typeof f === 'string' ? f : f?.name).split('/').pop());
      if (!names.includes(FILE)) return;
      const data = await (await fetch('/files/' + FILE)).json();
      if (nothing()) { load(data); patsShown = ''; if (open) unstash(); }
    } catch { /* start empty */ }
  })();

  return {
    get open() { return open; },
    show, close, tune,
    // The version taking over gets the song as it was at the moment of the swap.
    restore(st) {
      if (!st) return;
      if (open) hide();
      if (Array.isArray(st.patterns || st.notes)) { load(st); patsShown = ''; }
      if (st.open) show();
    },
    save() {
      stash();
      return { studio: { open, ...pack(), song: songAt, songs: songs.map((q, i) => (i === songAt ? null : q)), copied: packClip(), aim, tempo, section: section.id, cur: patterns.indexOf(pat), mode, views: { roll: { ...views.roll }, song: { ...views.song } } } };
    },
  };
}
