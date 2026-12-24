// Close-up minigame in the style of Flappy Bird: the loose end of the string flies through the sleeping Yeti's mouth and
// the player clicks (or taps Space) to lift it through the gaps between his teeth. The string trails along behind it.
// Past the last pair it loops itself round the loose tooth. Bumping a single tooth wakes him.
import { audioCtx } from './sound.js';
import { yetiSnort } from './yetisound.js';

const W = 720, H = 480, TURN = Math.PI * 2, INK = '#141414';
const ROOF = 66, FLOOR = 424;                              // where the gums begin
const PAIRS = 10, FIRST = 560, SPACING = 245, HALF = 36;   // pairs of teeth to get through, and half a tooth's width
const SPEED = 200, GRAVITY = 1350, FLAP = -400, HEAD_X = 190, R = 11, TRIES = 1; // bumps before he wakes
const GOAL = FIRST + PAIRS * SPACING + 60, GOAL_TIP = 250; // the loose tooth at the end

function blip(from, to, dur, vol, type = 'triangle') {
  const a = audioCtx(); if (!a) return;
  const t = a.currentTime, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}

// Half the width of a tooth d pixels back from its tip.
const halfAt = (d, w = HALF) => d <= 0 ? 0 : w * Math.min(1, d / 75) ** 0.55;

export function createYetiWrap(onWrapped, onWoken, onClose) {
  const shade = document.createElement('div');
  shade.style.cssText = 'position:fixed;inset:0;z-index:30;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.62);cursor:none';
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  cv.style.cssText = 'width:min(820px,88vw,120vh);border-radius:22px;border:5px solid #141414;box-shadow:0 8px 35px #000';
  shade.append(cv); document.body.append(shade);
  const g = cv.getContext('2d');
  // mode: ready (hovering until the first click), fly, crash, loop (going round the loose tooth by itself)
  let open = false, mode = 'ready', t = 0, u = 0, x = 0, y = 0, vy = 0, cam = 0, passed = 0, bumps = 0, flap = false;
  let pairs = [], trail = [], loopFrom = null;

  shade.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); if (open) flap = true; });
  window.addEventListener('keydown', (e) => {
    if (!open || e.code !== 'Space') return;
    e.preventDefault(); e.stopPropagation();
    if (!e.repeat) flap = true;
  }, true);

  const close = () => { open = false; shade.style.display = 'none'; onClose?.(); };
  const restart = () => {
    mode = 'ready'; u = 0; x = 0; y = 235; vy = 0; cam = -HEAD_X; passed = 0; flap = false;
    trail = [[-260, 265], [-120, 245], [0, 235]];
  };
  const layout = () => {
    pairs = []; let mid = 245;
    for (let i = 0; i < PAIRS; i++) {
      const gap = 156 - i * 3, lo = ROOF + 34 + gap / 2, hi = FLOOR - 34 - gap / 2;
      let next = mid + (Math.random() < 0.5 ? -1 : 1) * (35 + Math.random() * 75);
      if (next < lo || next > hi) next = 2 * mid - next;
      mid = Math.max(lo, Math.min(hi, next));
      pairs.push({ x: FIRST + i * SPACING, top: mid - gap / 2, bot: mid + gap / 2, lean: (Math.random() - 0.5) * 8, stain: Math.random() });
    }
  };
  const touching = () => {
    if (y + R > FLOOR) return true;
    const r = R * 0.75;
    return pairs.some((p) => {
      const dx = Math.abs(x - p.x);
      if (dx > HALF + R) return false;
      const up = p.top - (y - r), down = (y + r) - p.bot;
      return (up > 0 && dx < halfAt(up) + r) || (down > 0 && dx < halfAt(down) + r);
    });
  };

  const ink = (fill, w = 6) => { g.fillStyle = fill; g.fill(); g.lineWidth = w; g.strokeStyle = INK; g.stroke(); };
  const oval = (cx, cy, rx, ry, rot = 0) => { g.beginPath(); g.ellipse(cx, cy, rx, ry, rot, 0, TURN); };
  const cord = (w = 8) => {
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = w + 6; g.strokeStyle = INK; g.stroke();
    g.lineWidth = w; g.strokeStyle = '#d7b477'; g.stroke();
  };
  // A tooth growing out of the gum at `base`, with its tip at `tip`.
  function tooth(cx, tip, base, w, lean, stain, fill = '#f6f0d9') {
    const dir = Math.sign(base - tip), len = Math.abs(base - tip), side = [];
    for (let i = 0; i <= 12; i++) { const d = len * (i / 12) ** 1.6; side.push([d, halfAt(d, w)]); }
    const px = (d) => cx + lean * Math.max(0, 1 - d / 75);
    g.beginPath(); g.moveTo(px(0), tip);
    for (const [d, h] of side) g.lineTo(px(d) + h, tip + dir * d);
    for (const [d, h] of side.reverse()) g.lineTo(px(d) - h, tip + dir * d);
    g.closePath(); g.lineJoin = 'round'; ink(fill);
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx - w * 0.5, tip + dir * Math.min(len, 46)); g.lineTo(cx - w * 0.55, tip + dir * Math.max(50, len - 14)); g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke();
    g.beginPath(); g.ellipse(cx + w * 0.3, tip + dir * (len * (0.55 + stain * 0.25)), 7, 11, 0.3, 0, TURN); g.fillStyle = 'rgba(196,168,96,.45)'; g.fill();
    g.beginPath(); g.moveTo(cx + w * 0.1, tip + dir * 34); g.lineTo(cx + w * 0.22, tip + dir * 50); g.lineTo(cx + w * 0.08, tip + dir * 62); g.lineWidth = 2.5; g.strokeStyle = 'rgba(20,20,20,.4)'; g.stroke();
  }
  // A bumpy strip of gum, bulging round the root of every tooth. Scrolls with the mouth.
  function gum(edge, out, breath) {
    const dir = Math.sign(edge - out);
    g.beginPath(); g.moveTo(-20, out);
    for (let sx = -20; sx <= W + 20; sx += 10) {
      const wx = sx + cam;
      let b = Math.sin(wx * 0.031) * 4 + Math.sin(wx * 0.083 + 1) * 2;
      for (const p of pairs) { const d = Math.abs(wx - p.x); if (d < 62) b += 11 * Math.cos(d / 62 * Math.PI / 2); }
      g.lineTo(sx, edge + dir * (b + breath));
    }
    g.lineTo(W + 20, out); g.closePath(); ink('#d9707c');
  }

  function draw() {
    const jolt = mode === 'crash' ? Math.max(0, 1 - u / 0.6) : 0, breath = Math.sin(t * 1.5) * 2;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#3a1418'; g.fillRect(0, 0, W, H);
    g.translate(Math.sin(t * 60) * 7 * jolt, Math.cos(t * 47) * 5 * jolt);
    // The ridged roof of his mouth, further back so it slides by slower.
    for (let i = -1; i < 8; i++) {
      const sx = i * 120 - ((cam * 0.45) % 120 + 120) % 120 + 60;
      g.beginPath(); g.ellipse(sx, 245, 46, 215, 0, 0, TURN); g.lineWidth = 16; g.strokeStyle = '#4d1d23'; g.stroke();
    }
    // Tongue.
    g.beginPath(); g.moveTo(-20, H);
    for (let sx = -20; sx <= W + 20; sx += 20) g.lineTo(sx, 388 + Math.sin((sx + cam * 0.75) * 0.013) * 15 + breath * 2);
    g.lineTo(W + 20, H); g.closePath(); ink('#8a3440', 5);

    const seen = (wx) => wx > cam - 80 && wx < cam + W + 80;
    for (const p of pairs) if (seen(p.x)) {
      tooth(p.x - cam, p.top, ROOF - 14, HALF, p.lean, p.stain);
      tooth(p.x - cam, p.bot, FLOOR + 14, HALF, -p.lean, 1 - p.stain);
    }

    // The string so far, weaving back between the teeth.
    g.beginPath();
    trail.forEach(([wx, wy], i) => { i ? g.lineTo(wx - cam, wy) : g.moveTo(wx - cam, wy); });
    if (mode !== 'loop') g.lineTo(x - cam, y);
    cord();

    // The loose tooth, with the string going round it.
    const gx = GOAL - cam, turns = mode === 'loop' ? Math.max(0, (u - 0.5) / 0.3) : 0, coilY = (i) => 372 - i * 20;
    if (seen(GOAL)) {
      const coil = (i, part, front) => { g.beginPath(); g.ellipse(gx, coilY(i), 49, 11, -0.08, front ? 0 : Math.PI, (front ? 0 : Math.PI) + Math.PI * part); cord(); };
      for (let i = 0; i < 3; i++) if (turns > i) coil(i, Math.min(1, (turns - i) * 2), false);
      tooth(gx + Math.sin(t * 9) * 2, GOAL_TIP, FLOOR + 14, 44, Math.sin(t * 9) * 5, 0.5, '#fff3b8');
      for (let i = 0; i < 3; i++) if (turns > i + 0.5) coil(i, Math.min(1, (turns - i) * 2 - 1), true);
      if (turns >= 3) {
        const k = Math.min(1, (turns - 3) * 1.5);
        for (const s of [-1, 1]) { g.beginPath(); g.ellipse(gx + s * 18 * k, coilY(2) - 2, 17 * k + 1, 10 * k + 1, s * 0.5, 0, TURN); cord(6); }
        oval(gx, coilY(2) + 4, 9, 9); ink('#d7b477', 4);
      }
      for (let i = 0; i < 3; i++) { // glints
        const a = t * 1.3 + i * 2.1, sx = gx + Math.cos(a) * 66, sy = 290 + Math.sin(a * 1.3) * 46, r = 5 + Math.sin(t * 6 + i * 2) * 3;
        g.beginPath(); g.moveTo(sx - r, sy); g.lineTo(sx + r, sy); g.moveTo(sx, sy - r); g.lineTo(sx, sy + r); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke();
      }
    }
    gum(ROOF, -20, breath); gum(FLOOR, H + 20, breath);

    // The end of the string: a little loop with a knot and a frayed tip.
    if (turns < 3) {
      g.save();
      if (mode === 'loop' && turns > 0) { const a = Math.PI + turns * TURN; g.translate(gx + Math.cos(a) * 52, coilY(Math.min(2, Math.floor(turns))) + Math.sin(a) * 11); }
      else { g.translate(x - cam, y); g.rotate(Math.max(-0.5, Math.min(1.1, vy / 520))); }
      for (const s of [-1, 0, 1]) { g.beginPath(); g.moveTo(10, 0); g.lineTo(21, s * 6); g.lineWidth = 3; g.strokeStyle = INK; g.stroke(); }
      oval(2, 0, 13, 10); cord(6);
      oval(-11, 0, 6, 7); ink('#f1d49a', 4);
      g.restore();
    }

    g.setTransform(1, 0, 0, 1, 0, 0);
    const say = (s, sx, sy, size, color, align = 'center') => {
      g.textAlign = align; g.lineJoin = 'round'; g.font = `bold ${size}px "Trebuchet MS", sans-serif`;
      g.lineWidth = 8; g.strokeStyle = INK; g.strokeText(s, sx, sy); g.fillStyle = color; g.fillText(s, sx, sy);
    };
    say(`${passed}/${PAIRS}`, W / 2, 44, 36, '#ffffff');
    // How deeply he's sleeping: one Z less for every bump.
    (bumps >= TRIES ? '' : 'Zzz').split('').forEach((z, i) => say(z, 26 + i * 27, 44 + Math.sin(t * 2 + i) * 4, 34, '#bfe4ff', 'left'));
    if (mode === 'ready') say('Click to lift the string through his teeth', W / 2, 150, 28, '#ffffff');
    else if (mode === 'crash') say(bumps >= TRIES ? "He's awake!" : "Careful! Don't wake him!", W / 2, 150, 32, '#ff8a7a');
  }

  function step(dt) {
    vy += GRAVITY * dt; x += SPEED * dt; y += vy * dt; cam = x - HEAD_X;
    if (y < ROOF + R) { y = ROOF + R; vy = Math.max(0, vy); }
    const last = trail[trail.length - 1];
    if (x - last[0] > 7) { trail.push([x, y]); if (trail.length > 70) trail.shift(); }
    while (passed < PAIRS && x > pairs[passed].x + HALF) { passed++; blip(620 + passed * 45, 900 + passed * 60, 0.12, 0.1); }
    if (touching()) { mode = 'crash'; u = 0; bumps++; vy = -200; yetiSnort(0.2 + bumps * 0.12); blip(190, 60, 0.16, 0.25, 'square'); }
    else if (passed >= PAIRS && x > pairs[PAIRS - 1].x + HALF + 25) { mode = 'loop'; u = 0; loopFrom = { x, y, cam }; }
  }

  return {
    get open() { return open; },
    start() {
      if (open) return;
      open = true; t = 0; bumps = 0; layout(); restart();
      shade.style.display = 'flex';
      if (document.pointerLockElement) document.exitPointerLock();
      draw();
    },
    update(dt) {
      if (!open) return;
      t += dt; u += dt;
      if (mode === 'ready') { y = 235 + Math.sin(t * 4) * 7; if (flap) mode = 'fly'; }
      if (mode === 'fly') {
        if (flap) { vy = FLAP; blip(300, 470, 0.09, 0.09); }
        const n = Math.max(1, Math.ceil(dt / 0.008));
        for (let i = 0; i < n && mode === 'fly'; i++) step(dt / n);
      } else if (mode === 'crash') {
        vy += GRAVITY * dt; y = Math.min(FLOOR - R, y + vy * dt);
        if (u > 0.85) { if (bumps >= TRIES) { close(); onWoken?.(); return; } restart(); }
      } else if (mode === 'loop') {
        // Glides over to the loose tooth, winds round it three times and ties itself off.
        const k = Math.min(1, u / 0.5), e = k * k * (3 - 2 * k);
        x = loopFrom.x + (GOAL - 52 - loopFrom.x) * e; y = loopFrom.y + (372 - loopFrom.y) * e; vy = 0;
        cam = loopFrom.cam + (GOAL - W / 2 - loopFrom.cam) * e;
        if (x > trail[trail.length - 1][0] + 1) trail.push([x, y]);
        if (u > 2.3) { close(); onWrapped?.(); return; }
      }
      flap = false;
      draw();
    },
  };
}
