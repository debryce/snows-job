import * as THREE from 'three';
import { V, TAU, sheet, tube, ball, piece, sew } from './clothkit.js';

// Mitts closed round what the first-person hand is holding: the mitten's body (or each glove finger) really wraps the
// object, with the thumb over the near side and a knitted cuff on the branch arm. The open mitts are in clothes.js.
const STYLE = { // colour, cuff, fabric, separate fingers?, how bulky
  'Gray Mittens': [0x8f949c, 0x25272d, 'knit', false, 1], 'Red Mittens': [0xd0333a, 0xa01f27, 'knit', false, 1],
  'Baking Mitts': [0x2c7d3a, 0xf3ead2, 'quilt', false, 1.25], 'Blue Gloves': [0x2450b4, 0x183a88, 'knit', true, 1],
  'Golden Gloves': [0xf6c433, 0xdda01e, 'gold', true, 1], 'Leather Gloves': [0x2a2624, 0x15110f, 'leather', true, 1],
};
const cap = (t, p) => Math.max(0.03, Math.sqrt(Math.max(0, 1 - Math.abs(2 * t - 1) ** p))); // rounded at both ends, the shorter the higher p

// A padded strip lying on a surface and going round it from angle a0 to a1. surface(a, y, out) -> [x, y, z] is the point
// `out` away from the held thing; y runs along it. half: half the strip's width, thick: half its thickness.
function strip(surface, a0, a1, y0, y1, half, thick, uv, lift = 0) {
  const way = a1 > a0 ? 1 : -1;
  let long = 0; // how long it is, so that the ends of a long one are as round as those of a short one
  for (let i = 0, was = null; i <= 12; i++) { const p = V(...surface(a0 + (a1 - a0) * i / 12, (y0 + y1) / 2, 0)); if (was) long += p.distanceTo(was); was = p; }
  const round = Math.max(5, long / half * 0.85);
  return sheet(16, 36, (u, v) => {
    const t = v - 0.6 * Math.sin(v * TAU) / TAU, b = u * TAU * way, k = cap(t, round); // more rows towards the ends
    return surface(a0 + (a1 - a0) * t, y0 + (y1 - y0) * t + Math.cos(b) * half * k, thick * (1 - k) * 0.6 + thick * k * (1 + Math.sin(b)) + lift * t);
  }, uv);
}
const padded = (at, size, uv) => {
  const g = ball(...at, ...size, 18), a = g.attributes.uv;
  for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * uv[0], a.getY(i) * uv[1]);
  return g;
};
const tip = (r) => (t) => r * Math.sqrt(Math.max(0.003, 1 - t ** 7));

// surface: see strip. wrap: [from, to] angles of the fingers. ys: the fingers' middles along the held thing. half: the
// mitten's half width there. thumb: [from, to, y0, y1] round the surface, or a list of points. palm: [middle, size].
// arm: [start, direction]. index: an extra finger path that only gloves have.
function build(name, { surface, wrap, ys, half, thumb, palm, arm, index, plump = 1 }) {
  const [C, K, fabric, fingers, bulk] = STYLE[name], quilt = fabric === 'quilt', uv = (a, b) => (quilt ? [a / 3, b / 3] : [a, b]);
  const thick = 0.0072 * bulk * plump, parts = [], add = (g, color = C, f = fabric) => parts.push(piece(g, color, f));
  if (fingers) for (const y of ys) add(strip(surface, wrap[0], wrap[1] - (y === ys[1] ? 0 : 0.12) * Math.sign(wrap[1] - wrap[0]), y, y, 0.0098 * plump, 0.0068 * plump, [3, 7]));
  else add(strip(surface, ...wrap, ys[1], ys[1], half * (1 + (bulk - 1) * 0.4), thick, uv(6, 7)));
  if (fingers && index) add(tube(index.map((p) => V(...p)), tip(0.0085), undefined, { n: 18, m: 10, uv: [3, 5] }));
  if (Array.isArray(thumb[0])) add(tube(thumb.map((p) => V(...p)), tip(0.0092 * bulk), undefined, { side: V(0, 0, 1), n: 20, m: 12, uv: uv(3, 5) }));
  else add(strip(surface, ...thumb, 0.0098 * bulk, 0.0068 * bulk, uv(3, 5), 0.006));
  add(padded(palm[0], palm[1].map((s) => s * (1 + (bulk - 1) * 0.5)), uv(7, 5)));
  const start = V(...arm[0]), dir = arm[1].clone().normalize(), along = (d) => start.clone().addScaledVector(dir, d);
  const rib = (r) => (t) => (r + 0.0011 * Math.sin(t * 16)) * bulk;
  add(tube([along(-0.004), along(0.014), along(0.034)], (t) => 0.0178 * bulk * Math.min(1, 0.6 + t * 1.2), undefined, { n: 6, m: 14, uv: uv(7, 3) }));
  add(tube([along(0.028), along(0.045), along(0.062)], rib(0.0202), undefined, { n: 16, m: 16, uv: [9, 3] }), K, quilt ? 'knit' : fabric);
  return sew(parts, 0.0017, 0);
}

const upright = (radiusAt) => (a, y, out) => { const r = radiusAt(y) + out; return [Math.cos(a) * r, y, -Math.sin(a) * r]; };

// Round a weapon's handle (the weapon fist's space: handle up the y axis).
export const mittOnHandle = (name, armStart, armDir) => build(name, {
  // The fingers come all the way round to the near side, and the thumb lies across above them.
  surface: upright(() => 0.0122), wrap: [-0.5, 4.75], ys: [-0.022, -0.002, 0.018], half: 0.033, thumb: [-0.1, -2.2, 0.026, 0.036], plump: 1.14,
  palm: [[0.023, 0, 0.007], [0.0155, 0.035, 0.02]], arm: [armStart, armDir],
});
// Round a potion or the golden gumdrop, standing on y 0.
export function mittOnRound(name, radiusAt) {
  const r = radiusAt(0.024), hug = (y) => Math.max(radiusAt(Math.max(0.006, y)), r - 0.014);
  return build(name, {
    surface: upright(hug), wrap: [-0.3, 4.1], ys: [0.013, 0.031, 0.049], half: 0.027, thumb: [-0.1, -1.65, 0.022, 0.036],
    palm: [[r + 0.011, 0.024, 0.003], [0.0155, 0.029, 0.023]], arm: [[r + 0.012, 0.012, 0.006], V(0.42, -0.62, 0.6)],
  });
}
// Round the right edge of a flat bag, `w` half wide and `d` half deep: fingers behind it, thumb across its front.
export const mittOnBag = (name, { w, d }) => build(name, {
  surface: (a, y, out) => [Math.cos(a) * (w + out), y, -Math.sin(a) * (d + out)],
  wrap: [-0.3, 1.9], ys: [0.013, 0.031, 0.049], half: 0.027, thumb: [-0.1, -1.25, 0.022, 0.036],
  palm: [[w + 0.011, 0.024, 0.003], [0.0155, 0.029, 0.023]], arm: [[w + 0.012, 0.012, 0.006], V(0.42, -0.62, 0.6)],
});
// Round the controller's right handle, coming up between the handles, thumb on the stick.
export const mittOnPad = (name, armDir) => build(name, {
  surface: (a, z, out) => [0.0765 + (z - 0.03) * 0.25 + Math.cos(a) * (0.0145 + out), 0.0175 + Math.sin(a) * (0.0135 + out), z],
  wrap: [0.5, -3.75], ys: [0.035, 0.046, 0.057], half: 0.021,
  thumb: [[0.102, 0.016, 0.044], [0.098, 0.036, 0.037], [0.077, 0.049, 0.026], [0.054, 0.056, 0.016], [0.034, 0.061, 0.009]],
  palm: [[0.104, 0.013, 0.046], [0.0155, 0.02, 0.027]], arm: [[0.102, 0.006, 0.055], armDir],
  index: [[0.105, 0.009, 0.034], [0.107, 0.011, 0], [0.095, 0.015, -0.036], [0.07, 0.018, -0.052]],
});
// The left hand that loads the guns: a loose fist round something of radius R along the x axis (gunloader.js).
export const mittOnLoad = (name, R, palmY, armDir) => build(name, {
  surface: (a, x, out) => [x, Math.sin(a) * (R + out), -Math.cos(a) * (R + out)],
  wrap: [-2.4, 2.1], ys: [-0.006, -0.0175, -0.029], half: 0.021,
  thumb: [[-0.032, palmY + 0.004, 0.012], [-0.022, -0.004, 0.0215], [-0.008, 0.004, 0.0225], [0.006, 0.008, 0.019]],
  palm: [[-0.018, palmY, 0.004], [0.0255, 0.0145, 0.0205]], arm: [[-0.026, palmY + 0.001, 0.006], armDir],
});
// Deep enough to close off the front of the wrist, so no bare arm shows through the back of the glove.
const STICK_PALM = [[0, -0.006, -0.011], [0.031, 0.022, 0.029]];
// Round something thin lying across the ordinary hand's fist (along the x axis at y -0.031, z -0.036).
export const mittOnStick = (name) => build(name, {
  surface: (a, x, out) => [x, -0.031 + Math.cos(a) * (0.0125 + out), -0.036 + Math.sin(a) * (0.0125 + out)],
  wrap: [0.6, -3.9], ys: [-0.02, 0, 0.02], half: 0.032,
  thumb: [[-0.018, -0.004, -0.004], [-0.034, -0.012, -0.03], [-0.03, -0.024, -0.054], [-0.012, -0.036, -0.066]],
  palm: STICK_PALM, arm: [[0, 0, 0], V(0, 0, 1)],
});
// The same fist closed tighter, round the Workshop Key's thin shaft.
export const mittOnKey = (name) => build(name, {
  surface: (a, x, out) => [x, -0.031 + Math.cos(a) * (0.0062 + out), -0.036 + Math.sin(a) * (0.0062 + out)],
  wrap: [0.8, -3.9], ys: [-0.02, 0, 0.02], half: 0.032,
  thumb: [[-0.018, -0.004, -0.004], [-0.033, -0.012, -0.028], [-0.029, -0.024, -0.05], [-0.01, -0.035, -0.06]],
  palm: STICK_PALM, arm: [[0, 0, 0], V(0, 0, 1)],
});
