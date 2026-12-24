import { whenQuiet } from './quiet.js';
import * as THREE from 'three';
import { V, TAU, keys, profile, sheet, spun, tube, rope, ball, ring, piece, moved, pom, sew } from './clothkit.js';

// Everything the player can wear, from drawings.
// Sizes are the player's snowman's own. Coats are built round the middle snowball with sleeves along each arm,
// hats on the brow, scarves round the neck, and mitts along +y from the wrist with the thumb towards `th`.

const at = (x, y, z, rz = 0, ry = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, ry, rz)).setPosition(x, y, z);
const list = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));

// ---- Coats ----
const BODY = profile([[0.475, -0.345], [0.48, -0.3], [0.468, -0.2], [0.462, -0.08], [0.466, 0.02], [0.45, 0.1], [0.408, 0.18], [0.335, 0.245], [0.255, 0.29]]);
const FLAT = 0.96;
const on = (v, phi, out = 0) => { const [r, y] = BODY(v); return [(r + out) * Math.sin(phi), y, (r + out) * Math.cos(phi) * FLAT]; };
const onV = (...a) => V(...on(...a));
// The body of a coat, open at the front by gap(v) radians each side.
const shell = (gap, uv = [8, 4]) => sheet(40, 14, (u, v) => { const g = gap(v); return on(v, g + u * (TAU - 2 * g)); }, uv);
// A panel lying on the body between two angles, with a dark edge.
const panel = (v0, v1, left, right, color, out = 0.012) => {
  const mk = (pad, o) => sheet(6, 10, (u, v) => { const a = left(v) - pad, b = right(v) + pad, vp = pad * 0.45; return on(v0 - vp + (v1 - v0 + vp * 2) * v, a + (b - a) * u, o); }, [2, 2]);
  return [piece(mk(0.022, out - 0.004), 0x15161a, 'plain', false), piece(mk(0, out), color, 'plain', false)];
};
const button = (v, phi, color, out = 0.012, r = 0.021, fabric = 'plain') => piece(ball(...on(v, phi, out), r, r, r * 0.8, 8), color, fabric);
const arm = (prof, color, fabric, uv = [4, 4], nV = 12) => piece(spun(16, nV, prof, uv).rotateZ(-Math.PI / 2), color, fabric);
const cuff = (x, R, r, color, fabric = 'knit', wide = 1) => piece(ring(R, r, 0, wide, 18).translate(0, x, 0).rotateZ(-Math.PI / 2), color, fabric);
const SLEEVE = profile([[0.125, -0.08], [0.128, 0.05], [0.115, 0.2], [0.1, 0.35], [0.092, 0.46]]);
const line = (v0, v1, phi, n = 8, out = 0.004) => list(n + 1, (i) => { const v = v0 + (v1 - v0) * i / n; return onV(v, phi(v), out); });
const lapels = (gap, v0, color, w = 0.3) => [1, -1].flatMap((s) => {
  const v1 = 0.97, wide = (t) => (t < 0.68 ? w * (0.12 + t / 0.68 * 0.88) : t < 0.74 ? w * 0.62 : w * 0.9), g = (t) => gap(v0 + (v1 - v0) * t);
  return s > 0 ? panel(v0, v1, g, (t) => g(t) + wide(t), color, 0.016) : panel(v0, v1, (t) => -g(t) - wide(t), (t) => -g(t), color, 0.016);
});
const pocket = (v0, v1, phi, half, color) => panel(v0, v1, () => phi - half, () => phi + half, color);

function puffer() {
  const C = 0x2c313b, D = 0x171a20, bulge = (v, n) => Math.sqrt(Math.abs(Math.sin(v * n * Math.PI)));
  const tint = (n) => (u, v) => (Math.abs(Math.sin(v * n * Math.PI)) < 0.3 ? D : C);
  return {
    main: [piece(sheet(40, 42, (u, v) => on(v, u * TAU, -0.012 + 0.04 * bulge(v, 7))), tint(7), 'puffy'),
      piece(ring(0.268, 0.024, 0.272), D, 'knit'), piece(ring(0.462, 0.022, -0.35), D, 'knit'),
      ...panel(0, 0.97, () => -0.035, () => 0.035, 0xaab3bd, 0.036), piece(tube([onV(0.86, 0, 0.05), onV(0.78, 0, 0.055)], 0.012, 0.006, { n: 3, m: 6 }), 0xe3e8ee, 'puffy')],
    sleeve: () => [arm((v) => { const [r, x] = SLEEVE(v); return [r + 0.004 + 0.034 * bulge(v, 5), x]; }, tint(5), 'puffy', [1, 1], 30), cuff(0.47, 0.082, 0.018, D)],
  };
}
const GREEN = 0x2c7a38;
const sweater = () => ({
  main: [piece(shell(() => 0, [1, 1]), 0xffffff, 'sweater'), piece(ring(0.265, 0.042, 0.295), GREEN, 'knit'), piece(ring(0.462, 0.034, -0.335), GREEN, 'knit')],
  sleeve: () => [arm(SLEEVE, 0xffffff, 'sweater', [0.5, 1]), cuff(0.46, 0.088, 0.02, GREEN, 'knit', 1.7)],
});
function santaCoat() {
  const red = 0xc92a2f, dark = 0x9f1f25, white = 0xf5f2e9, black = 0x202024, gold = 0xe5b62e;
  return {
    main: [piece(shell(() => 0, [8, 5]), red, 'knit'),
      piece(ring(0.274, 0.065, 0.278), white, 'knit'), piece(ring(0.463, 0.07, -0.325), white, 'knit'),
      ...panel(0.02, 0.96, () => -0.075, () => 0.075, white, 0.02),
      piece(ring(0.47, 0.055, -0.03, 1, 36), black, 'leather'),
      piece(new THREE.BoxGeometry(0.15, 0.13, 0.035).translate(0, -0.03, 0.47), gold, 'gold'),
      piece(new THREE.BoxGeometry(0.085, 0.065, 0.043).translate(0, -0.03, 0.475), black, 'leather'),
      ...[1, -1].flatMap((s) => pocket(0.18, 0.27, s * 0.95, 0.18, dark))],
    sleeve: () => [arm(SLEEVE, red, 'knit'), cuff(0.455, 0.105, 0.045, white, 'knit', 1.35)],
  };
}
function suit() { // like the mayor's, with a tie
  const gap = (v) => 0.09 + 0.42 * v * v, blue = 0x2c47b0, dark = 0x22388e, tie = 0x15171f, white = 0xf8f8f4;
  const half = (t) => (t < 0.14 ? 0.004 + t / 0.14 * 0.1 : 0.104 - 0.05 * t);
  return {
    main: [piece(shell(gap), blue), piece(sheet(14, 12, (u, v) => on(v, -0.75 + 1.5 * u, -0.014), [3, 3]), white), piece(ring(0.25, 0.034, 0.295), white),
      ...lapels(gap, 0.36, dark), ...[1, -1].map((s) => piece(rope(line(0, 0.98, (v) => s * gap(v)), 0.009, 16), dark)),
      ...panel(0.2, 0.93, (t) => -half(t), half, tie), piece(ball(...on(0.95, 0, 0.018), 0.036, 0.03, 0.024), tie),
      ...pocket(0.62, 0.66, 0.95, 0.13, dark), piece(ball(...on(0.67, 0.95, 0.008), 0.034, 0.026, 0.014, 8), white),
      ...[1, -1].flatMap((s) => pocket(0.2, 0.26, s * 0.85, 0.17, dark)), button(0.3, -gap(0.3) - 0.07, tie), button(0.17, -gap(0.17) - 0.07, tie)],
    sleeve: () => [arm(SLEEVE, blue, 'plain'), cuff(0.475, 0.08, 0.016, white, 'plain', 1.4), cuff(0.45, 0.089, 0.009, dark, 'plain')],
  };
}
function purple() { // hangs open, with a low stand-up collar
  const gap = (v) => 0.3 + 0.1 * v, C = 0x7a2aa6, D = 0x521a75, gold = 0xe2b13c, g0 = 0.5;
  const top = (u) => 0.32 + 0.035 * Math.exp(-((Math.min(u, 1 - u) / 0.07) ** 2));
  const collar = (u, v) => { const a = g0 + u * (TAU - 2 * g0), r = 0.262 + 0.085 * Math.pow(v, 0.8); return [r * Math.sin(a), 0.235 + (top(u) - 0.235) * v, r * Math.cos(a) * FLAT]; };
  return {
    main: [piece(shell(gap), C), piece(sheet(32, 7, collar, [6, 2]), D), piece(rope(list(33, (i) => V(...collar(i / 32, 1))), 0.011, 48), gold, 'gold'),
      ...[1, -1].map((s) => piece(rope(line(0, 0.97, (v) => s * gap(v)), 0.013, 16), gold, 'gold')), piece(rope(list(25, (i) => onV(0.01, gap(0) + i / 24 * (TAU - 2 * gap(0)), 0.002)), 0.011, 48), gold, 'gold'),
      ...[0.18, 0.4, 0.62].flatMap((v) => [1, -1].map((s) => button(v, s * (gap(v) + 0.13), gold, 0.008, 0.026, 'gold'))), ...[1, -1].flatMap((s) => pocket(0.2, 0.28, s, 0.17, D))],
    sleeve: () => [arm(SLEEVE, C, 'plain'), piece(spun(16, 4, (v) => [0.122 - 0.018 * v, 0.35 + 0.11 * v]).rotateZ(-Math.PI / 2), D), cuff(0.35, 0.122, 0.01, gold, 'gold'), cuff(0.46, 0.1, 0.01, gold, 'gold')],
  };
}
function tank() { // thin cloth, close to the snow (the coats' BODY stands well off it)
  const SNUG = profile([[0.45, -0.345], [0.405, -0.28], [0.38, -0.2], [0.41, -0.08], [0.428, 0.02], [0.41, 0.1], [0.362, 0.18], [0.295, 0.245], [0.235, 0.29]]);
  const C = 0xf7efcd, T = 0xe6d9a4, stops = [[0, 0.04], [0.35, 0.09], [0.55, 0.25], [0.8, 0.25], [1.1, 0.06], [1.57, -0.01], [2.05, 0.06], [2.32, 0.25], [2.6, 0.25], [2.8, 0.16], [3.15, 0.12]];
  const top = (phi) => { const a = Math.abs(Math.atan2(Math.sin(phi), Math.cos(phi))); let i = 0; while (i < stops.length - 2 && a > stops[i + 1][0]) i++; const [a0, y0] = stops[i], [a1, y1] = stops[i + 1], k = (a - a0) / (a1 - a0); return y0 + (y1 - y0) * k * k * (3 - 2 * k); };
  const rows = list(81, (i) => SNUG(i / 80));
  const rAt = (y) => { let i = 0; while (i < 79 && rows[i + 1][1] < y) i++; const [r0, y0] = rows[i], [r1, y1] = rows[i + 1]; return r0 + (r1 - r0) * Math.max(0, Math.min(1, (y - y0) / (y1 - y0 || 1))); };
  const pt = (phi, y, out = 0) => { const r = rAt(y) + out; return [r * Math.sin(phi), y, r * Math.cos(phi) * FLAT]; };
  return {
    main: [piece(sheet(72, 14, (u, v) => { const a = u * TAU; return pt(a, -0.345 + (top(a) + 0.345) * v); }, [30, 5]), C, 'knit'),
      piece(rope(list(73, (i) => V(...pt(i / 72 * TAU, top(i / 72 * TAU), 0.001))), 0.006, 144), T, 'knit'), piece(rope(list(41, (i) => V(...pt(i / 40 * TAU, -0.342, 0.001))), 0.007, 80), T, 'knit'),
      ...[1, -1].map((s) => piece(tube([V(...pt(s * 0.675, 0.235, 0.006)), V(s * 0.212, 0.275, 0.13), V(s * 0.222, 0.29, 0), V(s * 0.212, 0.275, -0.13), V(...pt(s * 2.46, 0.235, 0.006))], 0.042, 0.006, { n: 12, uv: [4, 4] }), C, 'knit'))],
  };
}
function gray() {
  const gap = (v) => 0.006 + 0.46 * Math.max(0, (v - 0.5) / 0.5), C = 0x868b92, D = 0x5d626a, K = 0x2c2f35;
  return {
    main: [piece(shell(gap, [14, 6]), C, 'knit'), ...lapels(gap, 0.48, D, 0.36),
      piece(rope(line(0, 0.5, () => 0.012), 0.008, 12), D), ...[1, -1].map((s) => piece(rope(line(0.5, 0.97, (v) => s * gap(v)), 0.01, 12), D)),
      ...[0.14, 0.3, 0.45].flatMap((v) => [1, -1].map((s) => button(v, s * 0.17, K, 0.012, 0.027))),
      ...[1, -1].flatMap((s) => pocket(0.16, 0.25, s * 0.85, 0.2, D)), piece(ring(0.462, 0.014, -0.34), D)],
    sleeve: () => [arm(SLEEVE, C, 'knit', [5, 6]), cuff(0.45, 0.093, 0.016, D, 'plain', 2), piece(ball(0.45, 0.02, 0.105, 0.016), K)],
  };
}

// ---- Hats (y 0 is the brow line) ----
const dome = (r, h, uv = [8, 3]) => spun(28, 9, (v) => [r * Math.cos(v * Math.PI * 0.4995), h * Math.sin(v * Math.PI / 2)], uv);
function brim(r0, r1, lift) {
  const p = profile([[r0, 0], [(r0 + r1) / 2, -0.004], [r1, 0.004], [r1 + 0.012, 0.016], [r1, 0.028], [(r0 + r1) / 2, 0.022], [r0, 0.026]]);
  return sheet(36, 14, (u, v) => { const [r, y] = p(v), a = u * TAU; return [r * Math.sin(a), y + lift * (r * Math.sin(a) / r1) ** 2, r * Math.cos(a)]; }, [8, 2]);
}
const topHat = () => ({ y: 0.17, main: [piece(brim(0.22, 0.42, 0.055), 0x22242b),
  piece(spun(28, 16, profile([[0.262, 0.01], [0.252, 0.12], [0.256, 0.28], [0.278, 0.42], [0.272, 0.447], [0.2, 0.452], [0.002, 0.446]]), [8, 4]), 0x22242b),
  piece(spun(28, 3, (v) => [0.27 - 0.008 * v, 0.03 + 0.085 * v], [8, 1]), 0xc62f34), piece(ball(0.262, 0.075, 0.07, 0.016, 0.04, 0.045, 8), 0xa02026)] });
const bowler = () => ({ y: 0.165, main: [piece(brim(0.21, 0.35, 0.05), 0x26272e), piece(dome(0.258, 0.205), 0x26272e),
  piece(spun(28, 2, (v) => [0.268 - 0.005 * v, 0.02 + 0.045 * v], [8, 1]), 0x4a4d58), piece(ball(-0.262, 0.045, 0.05, 0.014, 0.026, 0.04, 8), 0x4a4d58)] });
function cap() {
  const C = 0x2f49c4, D = 0x1d2f8a, R = 0.272, H = 0.225;
  // The bill grows straight forward out of the cap's rim: no wider than the cap, shrinking to nothing at its two ends.
  const bill = (a, v) => { const k = Math.sqrt(Math.max(0, 1 - a * a)), b = a * 1.15; return [R * Math.sin(b), 0.012 - (0.015 + 0.04 * a * a) * k * v, R * Math.cos(b) + 0.25 * k * v]; };
  const seam = (k) => list(8, (i) => { const b = i / 7 * Math.PI / 2, a = k * TAU / 6; return V((R + 0.002) * Math.cos(b) * Math.sin(a), (H + 0.002) * Math.sin(b), (R + 0.002) * Math.cos(b) * Math.cos(a)); });
  return { y: 0.145, main: [piece(dome(R, H), C), piece(ring(R, 0.014, 0.005), D), piece(sheet(20, 8, (u, v) => bill(1 - 2 * u, v), [4, 2]), C), piece(rope(list(21, (i) => V(...bill(1 - i / 10, 1))), 0.011, 40), D),
    ...[0.45, 0.72].map((k) => piece(rope(list(17, (i) => V(...bill(0.9 - i / 16 * 1.8, k)).add(V(0, 0.003, 0))), 0.004, 24, 4), D, 'plain', false)),
    ...list(6, (k) => piece(rope(seam(k), 0.006, 14, 5), D, 'plain', false)),
    piece(ball(0, H + 0.005, 0, 0.026, 0.016, 0.026), D), ...[1, -1].map((s) => piece(ball(s * 0.17, 0.165, 0.12, 0.011), D, 'plain', false))] };
}
const beanie = () => ({ y: 0.135, main: [piece(dome(0.276, 0.265, [20, 6]), 0x3f9c48, 'knit'), piece(ring(0.274, 0.05, 0.02), 0x2f8038, 'knit'), ...pom(0, 0.31, 0, 0.085, 0xd8373a)] });
function trapper() { // ear flaps with braids hanging off them
  const C = 0x1f6230, F = 0xdfe9d8, out = [piece(dome(0.282, 0.25, [20, 6]), C, 'knit'), piece(ring(0.28, 0.048, 0.025), F, 'knit'), ...pom(0, 0.29, 0, 0.07, F)];
  for (const s of [1, -1]) {
    const flap = (u, v) => { const t = 1 - v, w = 0.78 - 0.56 * t * t, a = s * Math.PI / 2 + (u * 2 - 1) * w, r = 0.295 + 0.03 * t; return [r * Math.sin(a), -0.28 * t, r * Math.cos(a)]; };
    const edge = [...list(9, (i) => V(...flap(0, 1 - i / 8))), ...list(5, (i) => V(...flap((i + 1) / 6, 0))), ...list(9, (i) => V(...flap(1, i / 8)))];
    out.push(piece(sheet(12, 10, flap, [7, 5]), C, 'knit'), piece(rope(edge, 0.019, 44), F, 'knit'));
    out.push(piece(tube([V(s * 0.325, -0.27, 0), V(s * 0.345, -0.35, 0.03), V(s * 0.375, -0.43, 0.05)], (t) => 0.016 + 0.005 * Math.abs(Math.sin(t * 14)), undefined, { n: 18, m: 7 }), C, 'knit'), ...pom(s * 0.385, -0.455, 0.055, 0.036, F));
  }
  return { y: 0.14, main: out };
}
function santaHat() {
  // One long cone, wide at the brow, that thins out as it flops over to the side. Its width runs along z, so it never twists in the bend.
  const W = 0xffffff, cone = [V(0, 0, 0), V(0, 0.12, 0), V(0.02, 0.24, 0), V(0.075, 0.35, 0), V(0.165, 0.42, 0), V(0.265, 0.425, 0), V(0.345, 0.36, 0), V(0.385, 0.27, 0)];
  const wide = profile([[0.275, 0], [0.262, 1], [0.215, 2], [0.158, 3], [0.114, 4], [0.082, 5], [0.056, 6], [0.036, 7]]);
  return { y: 0.145, main: [piece(tube(cone, (t) => wide(t)[0], undefined, { side: V(0, 0, 1), n: 36, m: 28, uv: [8, 10] }), 0xcf2a2e, 'knit'), piece(ring(0.272, 0.05, 0.01), W, 'knit', false),
    ...list(22, (i) => { const a = i / 22 * TAU; return piece(ball(Math.sin(a) * 0.28, 0.01 + Math.sin(i * 2.3) * 0.01, Math.cos(a) * 0.28, 0.055 + (i % 3) * 0.005, undefined, undefined, 8), W, 'knit'); }),
    ...pom(0.395, 0.235, 0, 0.072, W)] };
}

// ---- Mitts ----
const wrist = (color, fabric = 'knit', w = 0.066) => piece(tube([V(0, -0.055, 0), V(0, -0.01, 0), V(0, 0.035, 0)], (t) => w + 0.006 * Math.sin(t * 9), (t) => w * 0.72 + 0.006 * Math.sin(t * 9), { n: 8, m: 14, uv: [8, 2] }), color, fabric);
const PALM = keys([0.058, 0.072, 0.082, 0.088, 0.09, 0.087, 0.078, 0.058, 0.004]), THUMB = keys([0.034, 0.036, 0.036, 0.03, 0.003]), GLOVE = keys([0.055, 0.068, 0.077, 0.081, 0.074]);
function mitten(th, C, K, fabric = 'knit', k = 1) {
  const quilt = fabric === 'quilt';
  return [piece(tube([V(0, 0, 0), V(0, 0.08, 0), V(-th * 0.004, 0.17, 0), V(-th * 0.008, 0.26, 0)], (t) => PALM(t) * k, (t) => PALM(t) * 0.58 * k, { n: 18, m: 16, uv: quilt ? [4, 3] : [10, 7] }), C, fabric),
    piece(tube([V(th * 0.035, 0.05, 0), V(th * 0.095, 0.1, 0.005), V(th * 0.14, 0.17, 0.012)], (t) => THUMB(t) * k, undefined, { n: 10, uv: quilt ? [2, 1] : [5, 4] }), C, fabric), wrist(K, 'knit', 0.066 * k)];
}
function glove(th, C, K, fabric = 'knit') {
  const tip = (r) => (t) => r * Math.sqrt(Math.max(0.002, 1 - Math.pow(t, 7))), finger = { n: 12, m: 9, uv: [4, 4] };
  // Cartoon gloves have three fingers and a thumb. (Closed round something: mittgrip.js.)
  const digits = [[0.046, 0.094, 0.24], [0.002, 0.116, 0], [-0.044, 0.088, -0.25]];
  const fingerPath = (x, len, lean) => [V(th * x, 0.115, 0), V(th * (x + lean * len * 0.45), 0.125 + len * 0.55, 0.004), V(th * (x + lean * len), 0.125 + len, 0.012)];
  const thumbPath = [V(th * 0.035, 0.045, 0), V(th * 0.095, 0.085, 0.005), V(th * 0.135, 0.14, 0.014)];
  return [piece(tube([V(0, 0, 0), V(0, 0.07, 0), V(0, 0.14, 0)], GLOVE, (t) => GLOVE(t) * 0.5, { n: 10, m: 14, uv: [8, 4] }), C, fabric), wrist(K, fabric),
    ...digits.map(([x, len, lean]) => piece(tube(fingerPath(x, len, lean), tip(0.023), undefined, finger), C, fabric)),
    piece(tube(thumbPath, tip(0.026), undefined, finger), C, fabric)];
}
const baking = (th) => [...mitten(th, 0x2c7d3a, 0xf3ead2, 'quilt'), piece(new THREE.TorusGeometry(0.028, 0.008, 6, 16).translate(-th * 0.075, -0.06, 0), 0xf3ead2)];
const leather = (th) => [...glove(th, 0x2a2624, 0x2a2624, 'leather'), piece(ring(0.072, 0.012, 0.02, 1, 20).scale(1, 1, 0.76), 0x15110f, 'leather'), piece(ball(0, 0.02, 0.058, 0.02, 0.018, 0.009, 8), 0xc9ccd2, 'puffy'),
  ...[-1, 0, 1].flatMap((i) => [1, -1].map((z) => piece(rope([V(i * 0.022, 0.06, z * 0.037), V(i * 0.027, 0.085, z * 0.04), V(i * 0.031, 0.11, z * 0.041)], 0.0035, 6, 5), 0x6b6058, 'plain', false)))];
const mitts = (make) => ({ hand: make, main: [...moved(make(1), at(-0.17, -0.1, 0, 0.1)), ...moved(make(-1), at(0.17, -0.1, 0, -0.1))] });

// ---- Scarves (y 0 is the neck) ----
function scarf(C, S) {
  const tail = [V(0.1, -0.01, 0.31), V(0.12, -0.12, 0.415), V(0.135, -0.27, 0.485), V(0.13, -0.44, 0.51)];
  return { main: [piece(ring(0.285, 0.068, 0, 1, 36), C, 'knit'), piece(ring(0.272, 0.05, 0.06, 1, 36).rotateZ(0.1), C, 'knit'), piece(ball(0.1, -0.005, 0.315, 0.072, 0.062, 0.055, 12), C, 'knit'),
    piece(tube(tail, 0.074, 0.02, { n: 24, m: 12, uv: [6, 9] }), (u, v) => ((v > 0.62 && v < 0.7) || (v > 0.8 && v < 0.88) ? S : C), 'knit'),
    ...[1, -1].map((s) => piece(tube([V(0.13 + s * 0.034, -0.41, 0.508), V(0.13 + s * 0.04, -0.48, 0.51), V(0.13 + s * 0.052, -0.55, 0.505)], (t) => 0.04 - 0.034 * t, (t) => 0.02 - 0.01 * t, { n: 6, m: 8, uv: [3, 2] }), C, 'knit'))] };
}
function wreath() {
  const R = 0.31, up = V(0, 1, 0), q = new THREE.Quaternion(), red = 0xd0282e, out = [piece(ring(R, 0.052, 0, 1, 36), 0x1d5a2a)];
  for (let i = 0; i < 140; i++) {
    const a = i / 140 * TAU, b = i * 2.39996, rad = V(Math.sin(a), 0, Math.cos(a)), n = rad.clone().multiplyScalar(Math.cos(b)).addScaledVector(up, Math.sin(b));
    const dir = n.clone().multiplyScalar(0.75).add(V(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(i % 2 ? 0.75 : -0.5)).normalize(), p = rad.multiplyScalar(R).addScaledVector(n, 0.038);
    out.push(piece(new THREE.ConeGeometry(0.024, 0.11 + (i % 4) * 0.01, 5).translate(0, 0.05, 0).applyQuaternion(q.setFromUnitVectors(up, dir)).translate(p.x, p.y, p.z), [0x2f8a3c, 0x256f31, 0x3fa04c][i % 3]));
  }
  for (let i = 0; i < 18; i++) { const a = i / 18 * TAU + 0.3 + (i % 2) * 0.12, b = 0.3 + (i % 3) * 0.55, r = R + Math.cos(b) * 0.095; out.push(piece(ball(Math.sin(a) * r, Math.sin(b) * 0.095, Math.cos(a) * r, 0.024, undefined, undefined, 8), red, 'puffy')); }
  const z = 0.425, x = 0.06; // the red bow
  for (const s of [1, -1]) {
    out.push(piece(new THREE.TorusGeometry(0.05, 0.02, 7, 18).scale(1.35, 0.85, 1.2).rotateZ(s * 0.35).translate(x + s * 0.072, 0.02, z), red));
    out.push(piece(tube([V(x, 0, z), V(x + s * 0.035, -0.12, z + 0.035), V(x + s * 0.085, -0.28, z + 0.05)], (t) => 0.02 + 0.016 * t, 0.009, { n: 10, m: 8 }), red));
  }
  out.push(piece(ball(x, 0.01, z + 0.012, 0.034, 0.034, 0.028), 0xa81c22));
  return { main: out };
}
function shiesty() { // low behind the neck, rising over the mouth at the front; y 0 is the middle of the head
  const C = 0x2a2b31, D = 0x17181c, rows = [[-0.31, 0.326], [-0.27, 0.285], [-0.22, 0.274], [-0.16, 0.29], [-0.09, 0.314], [-0.03, 0.321], [0.05, 0.319], [0.09, 0.3]];
  const rAt = (y) => { let i = 0; while (i < rows.length - 2 && y > rows[i + 1][0]) i++; const [y0, r0] = rows[i], [y1, r1] = rows[i + 1]; return r0 + (r1 - r0) * (y - y0) / (y1 - y0); };
  const top = (a) => -0.06 + 0.12 * Math.cos(a);
  const pt = (a, v) => { const y = -0.31 + (top(a) + 0.31) * v, r = rAt(y) + (y < -0.08 ? 0.011 * Math.sin(y * 75 + 1.5 * Math.sin(a * 2)) : 0); return [r * Math.sin(a), y, r * Math.cos(a)]; };
  const hem = (v, r) => piece(rope(list(41, (i) => V(...pt(i / 40 * TAU, v))), r, 80), D, 'knit');
  return { at: 'head', main: [piece(sheet(40, 28, (u, v) => pt(u * TAU, v), [16, 8]), C, 'knit'), hem(1, 0.014), hem(0, 0.013)] };
}
function cape() {
  const C = 0xc4232b, D = 0x8e151c, gold = 0xe2b13c, p = profile([[0.69, -1.38], [0.665, -1.2], [0.63, -0.9], [0.58, -0.6], [0.535, -0.35], [0.485, -0.2], [0.37, -0.07], [0.275, 0.01]]);
  const open = (v) => { const t = 1 - v; return t < 0.14 ? 0.95 : t < 0.42 ? 0.95 + (t - 0.14) / 0.28 : 1.95 - (t - 0.42) * 0.25; }; // behind the arms
  const pt = (u, v) => { const t = 1 - v, [r0, y0] = p(v), g = open(v), a = g + u * (TAU - 2 * g), r = r0 + 0.05 * t * Math.cos(a * 9); return [r * Math.sin(a), y0 + (v < 0.25 ? (1 - v * 4) * 0.045 * Math.sin(a * 7 + 1) : 0), r * Math.cos(a)]; };
  const along = (f, n) => list(n + 1, (i) => V(...f(i / n)));
  return { main: [piece(sheet(72, 24, pt, [12, 8]), (u, v) => (v < 0.05 ? D : C)), piece(ring(0.278, 0.054, 0.015), D, 'knit'), piece(rope(along((u) => pt(u, 0), 60), 0.013, 100), D),
    ...[0, 1].map((u) => piece(rope(along((v) => pt(u, v), 24), 0.011, 36), D)), ...[1, -1].map((s) => piece(ball(s * 0.085, -0.01, 0.325, 0.036, 0.036, 0.02), gold, 'gold')),
    piece(rope([V(-0.085, -0.015, 0.34), V(0, -0.045, 0.355), V(0.085, -0.015, 0.34)], 0.009, 10), gold, 'gold')] };
}

const kind = (slot, makes) => Object.entries(makes).map(([name, make]) => [name, { slot, make }]);
export const CLOTHES = Object.fromEntries([
  ...kind('coat', { 'Puffer Jacket': puffer, 'Christmas Sweater': sweater, "Santa's Coat": santaCoat, 'Suit Jacket': suit, 'Purple Coat': purple, 'Wife Beater': tank, 'Gray Coat': gray }),
  ...kind('hat', { 'Top Hat': topHat, 'Bowler Hat': bowler, 'Sports Cap': cap, 'Green Beanie': beanie, 'Trapper Hat': trapper, "Santa's Hat": santaHat }),
  ...kind('mitts', {
    'Gray Mittens': () => mitts((th) => mitten(th, 0x8f949c, 0x25272d)), 'Blue Gloves': () => mitts((th) => glove(th, 0x2450b4, 0x183a88)), 'Red Mittens': () => mitts((th) => mitten(th, 0xd0333a, 0xa01f27)),
    'Baking Mitts': () => mitts(baking), 'Golden Gloves': () => mitts((th) => glove(th, 0xf6c433, 0xdda01e, 'gold')), 'Leather Gloves': () => mitts(leather),
  }),
  ...kind('scarf', { 'Purple Scarf': () => scarf(0x8a35b5, 0xd9a8ee), 'Blue Scarf': () => scarf(0x3b9be8, 0xd6eeff), Wreath: wreath, Shiesty: shiesty, 'Black Scarf': () => scarf(0x2b2d34, 0x72767f), 'Red Cape': cape }),
]);
// Which slot an inventory item is worn in, or null.
export const clothesSlot = (id) => (id?.startsWith('b:') && Object.hasOwn(CLOTHES, id.slice(2)) ? CLOTHES[id.slice(2)].slot : null);

// A right mitt fitted over the separate first-person hand. Its long axis points forward from the wrist;
// baking mitts are deliberately much bulkier than the ordinary gloves and mittens.
export function firstPersonMitt(name) {
  const entry = CLOTHES[name];
  if (!entry || entry.slot !== 'mitts') return null;
  const made = entry.make(), g = new THREE.Group();
  g.add(sew(made.hand(-1), 0.003, 0.003));
  g.rotation.x = -Math.PI / 2;
  g.position.set(0, 0, 0.018);
  g.scale.setScalar(name === 'Baking Mitts' ? 0.62 : 0.46);
  return g;
}

// The item by itself, centred: on the ground, in the hand and in its icon. All share one shape. Everything in a slot
// is shrunk by the same amount (SPAN, the widest of its kind), so all coats match, all hats match and so on.
const SPAN = { coat: 1.64, hat: 0.88, mitts: 0.66, scarf: 0.88 };
const shown = new Map();
export function clothesModel(name, size = 1) {
  if (!shown.has(name)) {
    const c = CLOTHES[name].make(), parts = [...c.main];
    if (c.sleeve) for (const s of [1, -1]) parts.push(...moved(c.sleeve(), at(s * 0.339, 0.06, 0, -0.28 * s, 0).multiply(at(0, 0, 0, 0, s > 0 ? 0 : Math.PI))));
    const box = new THREE.Box3();
    for (const p of parts) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); }
    const mid = box.getCenter(V(0, 0, 0)), d = box.getSize(V(0, 0, 0)), k = 1 / Math.max(SPAN[CLOTHES[name].slot], d.x, d.y, d.z); // (the cape is far longer, so it just fits)
    moved(parts, new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-mid.x, -mid.y, -mid.z)));
    shown.set(name, sew(parts, 0.014, 0.004));
  }
  const g = shown.get(name).clone(); g.scale.setScalar(size);
  return g;
}

// Puts clothes on the player's snowman (npcs.js buildPlayer), one per slot.
export function createWardrobe(me) {
  const made = new Map(), worn = {};
  const forearms = me.shoulders.map((s) => s.children.find((c) => !c.isMesh));
  function build(name) {
    const { slot, make } = CLOTHES[name], c = make(), out = [];
    const put = (parent, parts, x = 0, y = 0, z = 0, rz = 0) => { const g = sew(parts, 0.011, slot === 'mitts' ? 0.003 : 0.006); g.position.set(x, y, z); g.rotation.z = rz; parent.add(g); out.push(g); };
    if (slot === 'mitts') for (const f of forearms) put(f, c.hand(-1), 0.19, 0, 0, -Math.PI / 2); // thumbs up
    else if (slot === 'hat') put(me.head, c.main, 0, c.y, 0);
    else if (slot === 'scarf') { if (c.at === 'head') put(me.head, c.main); else put(me.body, c.main, 0.025, 1.51, 0); } else {
      put(me.body, c.main, 0.022, 1.215, 0);
      if (c.sleeve) for (const s of me.shoulders) put(s, c.sleeve());
    }
    return out;
  }
  return (slot, name) => {
    if (worn[slot] === name) return;
    for (const g of made.get(worn[slot]) || []) g.visible = false;
    worn[slot] = name;
    if (name) { if (!made.has(name)) made.set(name, build(name)); for (const g of made.get(name)) g.visible = true; }
    if (slot === 'mitts') for (const f of forearms) f.children.forEach((c, i) => { if (i > 0 && c.isMesh) c.visible = !name; }); // twig fingers tuck inside
  };
}

// ---- Icons: little pictures of the real models ----
const icons = new Map();
let shot = null;
function studio() {
  if (shot) return shot;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(112, 112, false);
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-0.56, 0.56, 0.56, -0.56, 0.1, 10);
  camera.position.set(0, 0.7, 3); camera.lookAt(0, 0, 0);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8797b5, 2.2));
  const key = new THREE.DirectionalLight(0xfff3e0, 2); key.position.set(-2, 4, 4); scene.add(key);
  return (shot = { renderer, scene, camera });
}
// An inventory picture of any model about 1 across.
export function pictureOf(g) {
  const { renderer, scene, camera } = studio();
  scene.add(g); renderer.render(scene, camera); scene.remove(g);
  return renderer.domElement.toDataURL();
}
// The pictures as they were last time are used until there is a quiet moment to take them again.
let oldIcons = {};
try { oldIcons = JSON.parse(localStorage.getItem('clothesIcons')) || {}; } catch { /* none yet */ }
function iconOf(name, fresh = false) {
  if (!icons.has(name) && oldIcons[name] && !fresh) return oldIcons[name];
  if (!icons.has(name)) {
    const g = clothesModel(name);
    if (name === 'Red Cape') g.rotation.y = -0.5;
    if (name === 'Sports Cap') g.rotation.y = 0.7;
    icons.set(name, pictureOf(g));
  }
  return icons.get(name);
}

// Which clothes the player owns.
export function createClothes(hud, saved) {
  const has = new Map(), items = {}; // name -> how many
  const set = (name, n) => { if (n > 0) has.set(name, n); else has.delete(name); hud.setBagItemInOpenSlot(name, n > 0 ? iconOf(name) : '', Math.max(0, n)); };
  const inSave = (s, name) => s.clothes.reduce((n, o) => n + (o === name), 0);
  for (const name of Object.keys(CLOTHES)) {
    const have = () => has.get(name) || 0;
    items['b:' + name] = { name, have, take: (n = 1) => set(name, have() - n), give: (n = 1) => set(name, have() + n), saved: (s) => (Array.isArray(s.clothes) ? inSave(s, name) : undefined) };
    if (Array.isArray(saved?.clothes) && saved.clothes.includes(name)) set(name, inSave(saved, name));
  }
  // The other pictures are taken one at a time in the background, so picking something up never stutters.
  const rest = Object.keys(CLOTHES);
  const next = () => { while (rest.length && icons.has(rest[0])) rest.shift(); 
    if (rest.length) { const name = rest.shift(); iconOf(name, true); if (has.has(name) && icons.get(name) !== oldIcons[name]) set(name, has.get(name)); whenQuiet(next, 120); return; }
    try { localStorage.setItem('clothesIcons', JSON.stringify(Object.fromEntries(icons))); } catch { /* no room: they're just taken again */ }
  };
  whenQuiet(next, 3000);
  return { items, save: () => ({ clothes: [...has].flatMap(([name, n]) => Array(n).fill(name)) }) };
}
