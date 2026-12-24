import { ahead } from './ahead.js';

// Slowed by the cold: ice creeps in from the edges of the screen over a cold blue glow, shivers a little while it
// lasts, and draws back as it wears off. The picture is painted once and then only faded, stretched and nudged about.
const W = 1280, H = 720;
const rnd = (a, b) => a + Math.random() * (b - a);

function paint(canvas) {
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d');
  c.lineCap = c.lineJoin = 'round';
  // Somewhere on the border, `u` (0..1) of the way round, and which way is inward.
  const edge = (u) => {
    let s = (((u % 1) + 1) % 1) * 2 * (W + H);
    if (s < W) return { x: s, y: 0, a: Math.PI / 2 };
    if ((s -= W) < H) return { x: W, y: s, a: Math.PI };
    if ((s -= H) < W) return { x: W - s, y: H, a: -Math.PI / 2 };
    return { x: 0, y: H - (s - W), a: 0 };
  };
  const inCorner = (e) => 1 - Math.min(1, Math.hypot(Math.min(e.x, W - e.x), Math.min(e.y, H - e.y)) / 330); // the ice is thickest there
  // Feathery frost: a wobbly stem with side twigs, inked dark first and then white on top.
  const twigs = [];
  const grow = (x, y, a, len, width, depth) => {
    const pts = [[x, y]], steps = 5;
    for (let i = 1; i <= steps; i++) {
      a += rnd(-0.13, 0.13);
      x += Math.cos(a) * len / steps; y += Math.sin(a) * len / steps;
      pts.push([x, y]);
      if (depth > 0 && i < steps) for (const side of [-1, 1]) grow(x, y, a + side * rnd(0.75, 1.05), len * (0.5 - i * 0.07) * rnd(0.7, 1.1), width * 0.65, depth - 1);
    }
    twigs.push({ pts, width });
  };
  for (let i = 0; i < 46; i++) {
    const e = edge((i + rnd(-0.3, 0.3)) / 46);
    grow(e.x, e.y, e.a + rnd(-0.4, 0.4), rnd(60, 110) + 90 * inCorner(e), 3.4, 2);
  }
  for (const [more, colour] of [[2.6, 'rgba(38,84,130,.5)'], [0, 'rgba(226,246,255,.92)']]) {
    c.strokeStyle = colour;
    for (const { pts, width } of twigs) {
      c.lineWidth = width + more; c.beginPath();
      pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
    }
  }
  // Chunky ice shards along the very edge, each with a lighter side.
  for (let i = 0; i < 74; i++) {
    const e = edge((i + rnd(-0.35, 0.35)) / 74), a = e.a + rnd(-0.3, 0.3), long = rnd(22, 48) + 48 * inCorner(e), wide = rnd(15, 27);
    const sx = Math.cos(e.a + Math.PI / 2) * wide, sy = Math.sin(e.a + Math.PI / 2) * wide, bx = e.x - Math.cos(e.a) * 8, by = e.y - Math.sin(e.a) * 8;
    const tip = [e.x + Math.cos(a) * long, e.y + Math.sin(a) * long];
    const shape = (points, fill) => { c.beginPath(); points.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fillStyle = fill; c.fill(); };
    const whole = [[bx - sx, by - sy], tip, [bx + sx, by + sy]];
    shape(whole, 'rgba(142,208,242,.9)');
    shape([[bx - sx, by - sy], tip, [bx + sx * 0.1, by + sy * 0.1]], 'rgba(222,245,255,.92)');
    c.lineWidth = 3; c.strokeStyle = 'rgba(28,62,98,.85)'; c.stroke(new Path2D(`M${whole.map((q) => q.join(' ')).join('L')}Z`));
  }
}

export function createChillFrost() {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:3;display:none;overflow:hidden';
  const glow = document.createElement('div');
  glow.style.cssText = 'position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(70,160,235,0) 42%,rgba(70,160,235,.34) 74%,rgba(45,120,215,.72) 100%)';
  const ice = document.createElement('canvas');
  ice.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;will-change:transform,opacity';
  el.append(glow, ice);
  document.body.append(el);
  let painted = false, amount = 0, clock = 0, last = performance.now();
  const ready = () => { if (!painted) { painted = true; paint(ice); } };
  ahead(ready);
  return {
    // left: seconds of being slowed still to go.
    update(left) {
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
      const want = Math.min(1, left / 0.9); // thaws over the last moment
      if (amount === 0 && want === 0) return;
      ready();
      clock += dt;
      amount += (want - amount) * (1 - Math.exp(-dt * (want > amount ? 7 : 5)));
      if (want === 0 && amount < 0.01) amount = 0;
      el.style.display = amount ? 'block' : 'none';
      // Shivers come in short fits.
      const fit = Math.max(0, Math.sin(clock * 5)) ** 2 * amount, sx = Math.sin(clock * 71) * 2.2 * fit, sy = Math.sin(clock * 83 + 1) * 1.6 * fit;
      ice.style.opacity = Math.min(1, amount * 1.2).toFixed(3);
      ice.style.transform = `translate(${sx.toFixed(2)}px,${sy.toFixed(2)}px) scale(${(1.012 + 0.3 * (1 - amount)).toFixed(4)})`; // creeps in from outside the screen
      glow.style.opacity = (amount * (0.88 + 0.12 * Math.sin(clock * 3.2))).toFixed(3);
    },
  };
}
