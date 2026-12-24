import * as THREE from 'three';
import { bake } from './bake.js';
import { gumdropGeo, gumdropMat } from './gumdrop.js';
import { makeWrappingSheet } from './wrapping.js';
import { makeBigMarshmallow, tooth as makeYetiTooth } from './helditems.js';
import { wobble, tex, mat } from './townkit.js';

// The castle garden: a large snow-capped hedge maze beside the castle, lined up with its walls.
// Two gated entrances lead in to a stone courtyard in the middle with a frozen basin and topiaries.
export const GARDEN = { x: 28, z: -79, ry: Math.atan2(-47, 47), half: 15.3 };
const N = 9, CELL = (GARDEN.half * 2) / N, TH = 0.9, HH = 2.4;

function leafTex() {
  return tex(256, 256, (g, w, h) => {
    g.fillStyle = '#285b2f'; g.fillRect(0, 0, w, h);
    let s = 7;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 1400; i++) {
      const c = ['#1d4824', '#326b36', '#3d7a3e', '#1a3f20', '#4a8a47'][(r() * 5) | 0];
      g.fillStyle = c;
      g.beginPath(); g.ellipse(r() * w, r() * h, 3 + r() * 5, 2 + r() * 3, r() * 3, 0, Math.PI * 2); g.fill();
    }
  }, [1, 1]);
}

// Seeded random for the canvas textures below.
const rng = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// Courtyard paving: rings of rough flagstones with mortar joints, a darker border band, wear and snow dust.
function pavingTex() {
  return tex(1024, 1024, (g, w) => {
    const r = rng(11), c = w / 2;
    g.fillStyle = '#4d535b'; g.fillRect(0, 0, w, w);
    const tones = ['#8a929c', '#7d858f', '#959da6', '#727a84', '#868079', '#9a958e'];
    const ring = (r0, r1, n, palette, off) => {
      for (let k = 0; k < n; k++) {
        const a0 = (k + off) / n * Math.PI * 2 + 0.012, a1 = (k + 1 + off) / n * Math.PI * 2 - 0.012;
        const i0 = r0 + 3, i1 = r1 - 3;
        g.fillStyle = palette[(r() * palette.length) | 0];
        g.beginPath(); g.arc(c, c, i1, a0, a1); g.arc(c, c, i0, a1, a0, true); g.closePath(); g.fill();
        // Speckles and a highlight edge on each stone.
        for (let q = 0; q < 14; q++) {
          const a = a0 + r() * (a1 - a0), d = i0 + r() * (i1 - i0);
          g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.12)';
          g.beginPath(); g.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, 1 + r() * 3, 0, 7); g.fill();
        }
        g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 2;
        g.beginPath(); g.arc(c, c, i1 - 1, a0, a1); g.stroke();
        if (r() < 0.25) { // a hairline crack
          const a = a0 + r() * (a1 - a0);
          g.strokeStyle = 'rgba(30,32,36,0.5)'; g.lineWidth = 1.5; g.beginPath();
          g.moveTo(c + Math.cos(a) * i0, c + Math.sin(a) * i0);
          g.lineTo(c + Math.cos(a + 0.03) * (i0 + i1) / 2, c + Math.sin(a + 0.03) * (i0 + i1) / 2);
          g.lineTo(c + Math.cos(a - 0.01) * i1, c + Math.sin(a - 0.01) * i1); g.stroke();
        }
      }
    };
    let rr = w * 0.22, n = 18;
    while (rr < w * 0.44) { const h = 34 + r() * 8; ring(rr, rr + h, n, tones, r()); rr += h; n += 4; }
    ring(w * 0.44, w * 0.5, 56, ['#5b6068', '#646a72', '#555a61'], 0); // border band
    // A star of lighter stone pointing to each entrance.
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2, L = k % 2 ? w * 0.36 : w * 0.43;
      g.fillStyle = k % 2 ? 'rgba(200,190,170,0.35)' : 'rgba(225,215,195,0.45)';
      g.beginPath(); g.moveTo(c + Math.cos(a) * w * 0.23, c + Math.sin(a) * w * 0.23);
      g.lineTo(c + Math.cos(a + 0.09) * w * 0.27, c + Math.sin(a + 0.09) * w * 0.27);
      g.lineTo(c + Math.cos(a) * L, c + Math.sin(a) * L);
      g.lineTo(c + Math.cos(a - 0.09) * w * 0.27, c + Math.sin(a - 0.09) * w * 0.27); g.closePath(); g.fill();
    }
    // Snow dust drifted into the joints and over the edges.
    for (let q = 0; q < 260; q++) {
      const a = r() * Math.PI * 2, d = w * (0.25 + r() * 0.25);
      g.fillStyle = `rgba(245,249,253,${0.15 + r() * 0.35})`;
      g.beginPath(); g.ellipse(c + Math.cos(a) * d, c + Math.sin(a) * d, 4 + r() * 18, 3 + r() * 8, a, 0, 7); g.fill();
    }
  });
}

// Weathered stone blocks for the basin rim and gate pillars.
function stoneTex() {
  return tex(256, 256, (g, w, h) => {
    const r = rng(23);
    g.fillStyle = '#929ba5'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = ['#7f8892', '#a3abb4', '#8a929b', '#b2b9c1', '#737b85'][(r() * 5) | 0];
      g.globalAlpha = 0.5; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 4, 0, 7); g.fill();
    }
    g.globalAlpha = 1; g.strokeStyle = 'rgba(60,64,70,0.55)'; g.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 40; y += r() * 30; g.lineTo(x, y); }
      g.stroke();
    }
    g.fillStyle = 'rgba(70,110,70,0.25)'; // a bit of moss at the bottom
    for (let i = 0; i < 60; i++) { g.beginPath(); g.arc(r() * w, h - r() * r() * 70, 2 + r() * 5, 0, 7); g.fill(); }
  });
}

// Frozen water: deep blue centre, pale edge, white cracks and frost streaks.
function iceTex() {
  return tex(512, 512, (g, w) => {
    const r = rng(41), c = w / 2;
    const gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, '#6cc4dc'); gr.addColorStop(0.75, '#9fe0ef'); gr.addColorStop(1, '#e4f6fb');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
    g.strokeStyle = 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 14; i++) {
      let x = c + (r() - 0.5) * w * 0.6, y = c + (r() - 0.5) * w * 0.6; g.lineWidth = 1 + r() * 2;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 70; y += (r() - 0.5) * 70; g.lineTo(x, y); }
      g.stroke();
    }
    for (let i = 0; i < 40; i++) {
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.beginPath(); g.ellipse(r() * w, r() * w, 10 + r() * 30, 2 + r() * 4, 0.6, 0, 7); g.fill();
    }
  });
}

// Loose, dark gravel under the crafting table, with enough individual stones to
// read clearly against the courtyard's broad flagstones.
function gravelTex() {
  return tex(512, 512, (g, w) => {
    const r = rng(73);
    g.fillStyle = '#45494c'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 1500; i++) {
      const x = r() * w, y = r() * w, rx = 2 + r() * 7, ry = 1.5 + r() * 5;
      g.fillStyle = ['#777b7d', '#62676a', '#92918b', '#53585b', '#85827a'][(r() * 5) | 0];
      g.beginPath(); g.ellipse(x, y, rx, ry, r() * Math.PI, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(20,22,23,.45)'; g.lineWidth = 1; g.stroke();
      g.fillStyle = 'rgba(255,255,255,.13)';
      g.beginPath(); g.ellipse(x - rx * .2, y - ry * .25, rx * .45, ry * .25, 0, 0, Math.PI * 2); g.fill();
    }
  });
}

function slotSymbol(kind) {
  return tex(256, 256, (g, w) => {
    g.clearRect(0, 0, w, w);
    g.scale(2, 2); // drawn in 128 units
    g.lineCap = 'round'; g.lineJoin = 'round';
    // Every mark is a cut groove, with a pale lower-right lip and a dark
    // upper-left wall, matching the large engraved key in the centre.
    const groove = (draw, width = 8) => {
      g.save(); g.translate(3, 3); g.lineWidth = width + 5; g.strokeStyle = 'rgba(235,238,242,.6)'; g.beginPath(); draw(); g.stroke(); g.restore();
      g.lineWidth = width + 3; g.strokeStyle = '#141619'; g.beginPath(); draw(); g.stroke();
      g.save(); g.translate(-1.5, -1.5); g.lineWidth = width; g.strokeStyle = '#2a2d32'; g.beginPath(); draw(); g.stroke(); g.restore();
    };
    if (kind === 'controller') {
      const body = () => { g.moveTo(25, 50); g.quadraticCurveTo(64, 34, 103, 50); g.quadraticCurveTo(116, 59, 108, 91); g.quadraticCurveTo(103, 106, 88, 80); g.quadraticCurveTo(64, 73, 40, 80); g.quadraticCurveTo(25, 106, 20, 91); g.quadraticCurveTo(12, 59, 25, 50); };
      groove(body); groove(() => { g.moveTo(34, 62); g.lineTo(34, 79); g.moveTo(25, 70.5); g.lineTo(43, 70.5); }, 4);
      groove(() => { g.arc(91, 64, 3, 0, 7); g.moveTo(101, 71); g.arc(101, 71, 3, 0, 7); }, 4);
    } else if (kind === 'paper') {
      groove(() => { g.rect(31, 19, 67, 90); });
      for (const [x, y] of [[50,44],[80,63],[53,87]]) groove(() => { g.moveTo(x-7,y); g.lineTo(x+7,y); g.moveTo(x,y-7); g.lineTo(x,y+7); }, 3);
    } else if (kind === 'gumdrop') {
      groove(() => { g.moveTo(29,98); g.quadraticCurveTo(31,38,64,27); g.quadraticCurveTo(97,38,99,98); g.closePath(); });
    } else if (kind === 'mallow') {
      groove(() => { g.roundRect(30, 27, 68, 77, 23); });
      groove(() => { g.ellipse(64, 42, 27, 9, 0, 0, 7); }, 4);
    } else if (kind === 'tooth') {
      // The Yeti's long, curved fang: broad raw root tapering to a hooked tip.
      groove(() => {
        g.moveTo(34, 24);
        g.quadraticCurveTo(62, 15, 86, 32);
        g.quadraticCurveTo(91, 67, 66, 106);
        g.quadraticCurveTo(74, 69, 55, 43);
        g.quadraticCurveTo(45, 31, 34, 24);
        g.closePath();
      });
      groove(() => { g.moveTo(42, 36); g.quadraticCurveTo(57, 29, 70, 38); }, 3);
    }
  });
}

// The whole maze as one slab built from a tile grid: only outside faces are made, so there are no seams or
// overlapping pieces. Tiles alternate between wall strips (even) and open cells (odd) along each axis.
// grow pushes every exposed side outwards (used for the snow blanket and the ink outline).
function slab(solid, n, xAt, y0, y1, grow, bottom, uvs) {
  const pos = [], uv = [], idx = [];
  const quad = (o, u, v, ul, vl, nrm) => {
    const su = Math.max(1, Math.round(ul * 1.5)), sv = Math.max(1, Math.round(vl * 1.6)), base = pos.length / 3;
    for (let b = 0; b <= sv; b++) for (let a = 0; a <= su; a++) {
      const x = o[0] + u[0] * ul * a / su + v[0] * vl * b / sv;
      const y = o[1] + u[1] * ul * a / su + v[1] * vl * b / sv;
      const z = o[2] + u[2] * ul * a / su + v[2] * vl * b / sv;
      pos.push(x, y, z);
      if (nrm[0]) uv.push(z, y); else if (nrm[2]) uv.push(x, y); else uv.push(x, z);
    }
    for (let b = 0; b < sv; b++) for (let a = 0; a < su; a++) {
      const i = base + b * (su + 1) + a, j = i + su + 1;
      idx.push(i, i + 1, j + 1, i, j + 1, j);
    }
  };
  const on = (a, b) => a >= 0 && b >= 0 && a <= n && b <= n && solid(a, b);
  for (let a = 0; a <= n; a++) for (let b = 0; b <= n; b++) {
    if (!solid(a, b)) continue;
    const W = !on(a - 1, b), E = !on(a + 1, b), S = !on(a, b - 1), Nn = !on(a, b + 1);
    const x0 = xAt(a)[0] - (W ? grow : 0), x1 = xAt(a)[1] + (E ? grow : 0);
    const z0 = xAt(b)[0] - (S ? grow : 0), z1 = xAt(b)[1] + (Nn ? grow : 0);
    const h = y1 - y0;
    // Winding is chosen so every face points outwards.
    if (W) quad([x0, y0, z0], [0, 0, 1], [0, 1, 0], z1 - z0, h, [-1, 0, 0]);
    if (E) quad([x1, y0, z1], [0, 0, -1], [0, 1, 0], z1 - z0, h, [1, 0, 0]);
    if (S) quad([x1, y0, z0], [-1, 0, 0], [0, 1, 0], x1 - x0, h, [0, 0, -1]);
    if (Nn) quad([x0, y0, z1], [1, 0, 0], [0, 1, 0], x1 - x0, h, [0, 0, 1]);
    quad([x0, y1, z1], [1, 0, 0], [0, 0, -1], x1 - x0, z1 - z0, [0, 1, 0]);
    if (bottom) quad([x0, y0, z0], [1, 0, 0], [0, 0, 1], x1 - x0, z1 - z0, [0, -1, 0]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export function createCastleGarden(scene, heightAt, saved) {
  const root = new THREE.Group();
  const y0 = heightAt(GARDEN.x, GARDEN.z);
  root.position.set(GARDEN.x, y0, GARDEN.z);
  root.rotation.y = GARDEN.ry;
  scene.add(root);

  const ink = new THREE.MeshBasicMaterial({ color: 0x17191c, side: THREE.BackSide });
  const leaves = leafTex();
  const M = {
    hedge: mat(0xffffff, { map: leaves, roughness: 0.95 }),
    snow: mat(0xf5f9fd, { roughness: 0.9 }),
    stone: mat(0xffffff, { map: stoneTex(), roughness: 0.95 }),
    stone2: mat(0xc9ced4, { map: stoneTex(), roughness: 0.95 }),
    ice: mat(0xffffff, { map: iceTex(), roughness: 0.15 }),
    paving: mat(0xffffff, { map: pavingTex(), roughness: 0.95 }),
    gravel: mat(0xffffff, { map: gravelTex(), roughness: 1 }),
    trunk: mat(0x6b4a32, { roughness: 0.95 }),
  };
  const add = (geo, material, x, y, z, o = {}) => {
    const m = new THREE.Mesh(geo, material); m.position.set(x, y, z);
    if (o.rot) m.rotation.set(...o.rot); if (o.scale) m.scale.set(...o.scale);
    root.add(m);
    if (o.ink !== false) {
      const k = o.ink || 1.04;
      const sh = new THREE.Mesh(geo, ink); sh.scale.setScalar(k); m.add(sh);
    }
    return m;
  };
  // Solid boxes in garden space [x0, x1, z0, z1, top].  A finite top makes
  // scenery physical only where it is visible, and lets the player land on it.
  const rects = [];
  const circles = []; // solid circles in garden space [x, z, r]

  // --- The maze: a seeded depth-first maze over an N x N grid of cells. ---
  let seed = 4242;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // h[j][i]: wall on the north edge (-z) of row j, cell i (j = 0..N). v[j][i]: wall on the west edge of cell i (i = 0..N).
  const hW = Array.from({ length: N + 1 }, () => Array(N).fill(true));
  const vW = Array.from({ length: N }, () => Array(N + 1).fill(true));
  const seen = Array.from({ length: N }, () => Array(N).fill(false));
  const stack = [[0, 0]]; seen[0][0] = true;
  while (stack.length) {
    const [j, i] = stack[stack.length - 1];
    const opts = [[j - 1, i], [j + 1, i], [j, i - 1], [j, i + 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < N && !seen[a][b]);
    if (!opts.length) { stack.pop(); continue; }
    const [a, b] = opts[(rnd() * opts.length) | 0];
    if (a < j) hW[j][i] = false; else if (a > j) hW[a][i] = false;
    else if (b < i) vW[j][i] = false; else vW[j][b] = false;
    seen[a][b] = true; stack.push([a, b]);
  }
  // A few extra openings so it isn't a single long corridor.
  for (let k = 0; k < 7; k++) {
    const j = 1 + ((rnd() * (N - 1)) | 0), i = (rnd() * N) | 0; hW[j][i] = false;
  }
  // Open courtyard in the middle 3 x 3 cells, with a gap on each side.
  const c0 = (N - 3) / 2, c1 = c0 + 3;
  for (let j = c0; j < c1; j++) for (let i = c0; i < c1; i++) {
    if (j > c0) hW[j][i] = false;
    if (i > c0) vW[j][i] = false;
  }
  hW[c0][c0 + 1] = false; hW[c1][c0 + 1] = false; vW[c0 + 1][c0] = false; vW[c0 + 1][c1] = false;
  // Entrances: the middle of the side facing the middle of the globe (+z) and the side facing the castle (+x).
  const mid = (N - 1) / 2;
  hW[N][mid] = false; vW[mid][N] = false;

  const H = GARDEN.half, cx = (i) => -H + i * CELL;
  const hedgeRun = (x0, z0, x1, z1) => {
    const along = Math.abs(x1 - x0) > Math.abs(z1 - z0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    rects.push(along ? [Math.min(x0, x1) - TH / 2, Math.max(x0, x1) + TH / 2, mz - TH / 2, mz + TH / 2, HH + 0.24]
      : [mx - TH / 2, mx + TH / 2, Math.min(z0, z1) - TH / 2, Math.max(z0, z1) + TH / 2, HH + 0.24]);
  };
  // One seamless hedge for the whole maze, with one outline around it and one snow blanket on top.
  const tileAt = (a) => {
    const i = a >> 1;
    return a % 2 ? [cx(i) + TH / 2, cx(i + 1) - TH / 2] : [cx(i) - TH / 2, cx(i) + TH / 2];
  };
  const solid = (a, b) => {
    const i = a >> 1, j = b >> 1;
    if (a % 2 && b % 2) return false;
    if (a % 2) return hW[j][i];
    if (b % 2) return vW[j][i];
    return !!((i > 0 && hW[j][i - 1]) || (i < N && hW[j][i]) || (j > 0 && vW[j - 1][i]) || (j < N && vW[j][i]));
  };
  const T = 2 * N, WS = 31;
  add(wobble(slab(solid, T, tileAt, 0, HH, 0, false), 0.06, WS), M.hedge, 0, 0, 0, { ink: false });
  add(wobble(slab(solid, T, tileAt, -0.02, HH + 0.04, 0.05, false), 0.06, WS), ink, 0, 0, 0, { ink: false });
  add(wobble(slab(solid, T, tileAt, HH - 0.05, HH + 0.21, 0.1, true), 0.06, WS), M.snow, 0, 0, 0, { ink: false });
  add(wobble(slab(solid, T, tileAt, HH - 0.08, HH + 0.24, 0.13, true), 0.06, WS), ink, 0, 0, 0, { ink: false });
  for (let j = 0; j <= N; j++) {
    let start = -1;
    for (let i = 0; i <= N; i++) {
      const on = i < N && hW[j][i];
      if (on && start < 0) start = i;
      if (!on && start >= 0) { hedgeRun(cx(start), cx(j), cx(i), cx(j)); start = -1; }
    }
  }
  for (let i = 0; i <= N; i++) {
    let start = -1;
    for (let j = 0; j <= N; j++) {
      const on = j < N && vW[j][i];
      if (on && start < 0) start = j;
      if (!on && start >= 0) { hedgeRun(cx(i), cx(start), cx(i), cx(j)); start = -1; }
    }
  }

  // --- Stone gate pillars with ball finials at both entrances, and a flagstone path leading in. ---
  // Wide enough that the hedge's snow blanket and outline end inside the pillar, not poking out its sides.
  const pillar = (x, z, s) => {
    add(wobble(new THREE.BoxGeometry(1.45, 3.1, 1.45, 2, 3, 2), 0.03, s), M.stone, x, 1.55, z);
    add(new THREE.BoxGeometry(1.7, 0.22, 1.7), M.stone2, x, 3.15, z);
    add(new THREE.SphereGeometry(0.5, 12, 8), M.stone, x, 3.7, z);
    add(wobble(new THREE.SphereGeometry(0.43, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0.03, s + 3), M.snow, x, 3.87, z, { scale: [1, 0.55, 1], ink: false });
    add(new THREE.BoxGeometry(1.75, 0.1, 1.75), M.snow, x, 3.3, z, { ink: false });
    rects.push([x - 0.72, x + 0.72, z - 0.72, z + 0.72, 4.02]);
  };
  const gx = cx(mid) + CELL / 2;
  pillar(gx - CELL / 2, H + 0.1, 50); pillar(gx + CELL / 2, H + 0.1, 52);
  pillar(H + 0.1, gx - CELL / 2, 54); pillar(H + 0.1, gx + CELL / 2, 56);
  for (let k = 0; k < 7; k++) {
    const t = k * 0.85;
    add(wobble(new THREE.CylinderGeometry(0.42 + (k % 2) * 0.08, 0.45, 0.08, 7), 0.03, 60 + k), k % 2 ? M.stone : M.stone2,
      gx + Math.sin(k * 1.7) * 0.4, 0.04, H + 1.2 + t, { ink: false });
    add(wobble(new THREE.CylinderGeometry(0.42 + (k % 3) * 0.06, 0.45, 0.08, 7), 0.03, 80 + k), k % 2 ? M.stone2 : M.stone,
      H + 1.2 + t, 0.04, gx + Math.sin(k * 2.1) * 0.4, { ink: false });
  }

  // --- The courtyard: paved floor and a central crafting table. ---
  const cm = 0; // courtyard centre (garden space)
  const CR = CELL * 1.45;
  add(new THREE.CylinderGeometry(CR, CR, 0.06, 64), M.paving, cm, 0.03, cm, { ink: false });
  add(new THREE.CircleGeometry(1.78, 40), M.gravel, 0, 0.065, 0, { rot: [-Math.PI / 2, 0, 0], ink: false });
  // A low kerb of cut stones around the paving, with gaps at the four openings.
  for (let k = 0; k < 40; k++) {
    const a = (k + 0.5) / 40 * Math.PI * 2;
    if (Math.abs(Math.sin(a * 2)) < 0.2) continue; // leave the paths open (garden axes)
    add(wobble(new THREE.BoxGeometry(CR * 2 * Math.PI / 40 - 0.06, 0.16, 0.32), 0.015, 200 + k), k % 3 ? M.stone : M.stone2,
      Math.sin(a) * (CR - 0.1), 0.08, Math.cos(a) * (CR - 0.1), { rot: [0, a, 0], ink: 1.06 });
  }
  // Little snow drifts banked against the kerb.
  for (let k = 0; k < 10; k++) {
    const a = k / 10 * Math.PI * 2 + 0.31;
    if (Math.abs(Math.sin(a * 2)) < 0.3) continue;
    add(wobble(new THREE.SphereGeometry(0.55, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0.05, 240 + k), M.snow,
      Math.sin(a) * (CR - 0.45), 0.02, Math.cos(a) * (CR - 0.45), { scale: [1.4, 0.35, 0.8], rot: [0, a, 0], ink: false });
  }
  // A wooden lectern explains the purpose of the key-crafting table: a stone page of writing on a sloping desk, facing
  // whoever stands at the table.
  const LX = 2.75, tabletPoint = new THREE.Vector3(LX, 1.12, 0);
  const lectern = new THREE.Group(); lectern.position.set(LX, 0, 0); lectern.rotation.y = -Math.PI / 2; root.add(lectern); // its reader is at +z
  const desk = new THREE.Group(); desk.position.y = 1.1; desk.rotation.x = 0.5; lectern.add(desk);
  const oak = mat(0xffffff, { roughness: 0.9, map: tex(256, 256, (g, w) => {
    const r = rng(77);
    for (let k = 0; k < 4; k++) { // four planks with wavy grain, a knot and a nail at each end
      const y = k * 64;
      g.fillStyle = ['#a8763f', '#9b6b38', '#b08048', '#a07040'][k]; g.fillRect(0, y, w, 64);
      g.lineWidth = 2;
      for (let q = 0; q < 7; q++) {
        const gy = y + 7 + q * 8 + r() * 4, f = r() * 6;
        g.strokeStyle = `rgba(82,48,20,${0.2 + r() * 0.3})`; g.beginPath();
        for (let x = 0; x <= w; x += 16) g.lineTo(x, gy + Math.sin(x * 0.03 + f) * 2.5);
        g.stroke();
      }
      const kx = 50 + r() * 150;
      g.fillStyle = '#6d4420'; g.beginPath(); g.ellipse(kx, y + 32, 9, 5, 0, 0, 7); g.fill();
      g.fillStyle = '#3a2a1c'; for (const x of [10, w - 10]) { g.beginPath(); g.arc(x, y + 32, 3.5, 0, 7); g.fill(); }
      g.fillStyle = '#4a2d14'; g.fillRect(0, y, w, 3);
    }
  }, [1, 1]) });
  const part = (to, w, h, d, x, y, z, m, seed, o = {}) =>
    to.add(add(wobble(new THREE.BoxGeometry(w, h, d, 2, 2, 2), o.wob ?? 0.012, seed), m, x, y, z, { ink: o.ink ?? 1.05 }));
  part(lectern, 0.8, 0.14, 0.72, 0, 0.13, 0, oak, 270);
  part(lectern, 0.52, 0.1, 0.46, 0, 0.25, 0, oak, 271);
  part(lectern, 0.32, 0.86, 0.2, 0, 0.66, 0, oak, 272, { ink: 1.03 });
  part(lectern, 0.44, 0.09, 0.3, 0, 0.86, 0, oak, 273);
  part(desk, 1.02, 0.09, 0.84, 0, 0, 0, oak, 274, { ink: 1.035 });
  part(desk, 1.02, 0.15, 0.07, 0, 0.05, 0.42, oak, 275, { ink: 1.05 }); // the ledge that keeps the page from sliding off
  part(desk, 0.86, 0.05, 0.7, 0, 0.068, 0.02, M.stone, 276, { wob: 0.005, ink: 1.03 });
  const tabletTex = tex(512, 416, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = g.strokeStyle = '#25282d';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 56px Georgia, serif'; g.fillText('WORKSHOP KEY', w / 2, 52, w - 30);
    g.lineCap = 'round'; g.lineWidth = 7;
    [1, 0.94, 0.98, 0.88, 0.96, 0.55].forEach((len, k) => { // lines of writing, drawn by a slightly shaky hand
      const y = 124 + k * 50; g.beginPath();
      for (let x = 0; x <= 1.001; x += 0.05) g.lineTo(36 + x * len * (w - 72), y + Math.sin(x * 17 + k * 2.3) * 2.2);
      g.stroke();
    });
  }, [1, 1]);
  const tabletWriting = new THREE.MeshStandardMaterial({ map: tabletTex, transparent: true, roughness: 1, depthWrite: false });
  desk.add(add(new THREE.PlaneGeometry(0.78, 0.63).rotateX(-Math.PI / 2), tabletWriting, 0, 0.104, 0.01, { ink: false }));
  // The page is sloped along the garden x axis after the lectern is turned.
  // Use that same slope for collision instead of an infinitely tall box.
  const lecternTop = (x) => 1.19 - (LX - x) * Math.sin(0.5);
  rects.push([LX - 0.42, LX + 0.4, -0.5, 0.5, lecternTop]);
  // Crafting table: a heavy round stone table with five square slots set
  // around a key engraved into the middle of its top.
  const TOP = 1.0, TR = 1.35;
  add(wobble(new THREE.CylinderGeometry(0.75, 0.95, 0.2, 14), 0.02, 300), M.stone2, 0, 0.1, 0);
  add(wobble(new THREE.CylinderGeometry(0.42, 0.55, 0.7, 12), 0.02, 301), M.stone, 0, 0.55, 0);
  add(wobble(new THREE.CylinderGeometry(0.85, 0.45, 0.16, 14), 0.02, 302), M.stone2, 0, 0.82, 0);
  add(wobble(new THREE.CylinderGeometry(TR, TR - 0.05, 0.2, 32), 0.015, 303), M.stone, 0, TOP - 0.1, 0, { ink: 1.03 });
  add(new THREE.TorusGeometry(TR - 0.02, 0.05, 6, 40), M.stone2, 0, TOP, 0, { rot: [Math.PI / 2, 0, 0], ink: false });
  // Snow dusting caught on the rim.
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * Math.PI * 2 + 0.4;
    add(wobble(new THREE.SphereGeometry(0.2, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0.03, 310 + k), M.snow,
      Math.sin(a) * (TR - 0.06), TOP, Math.cos(a) * (TR - 0.06), { scale: [1.3, 0.35, 0.6], rot: [0, a, 0], ink: false });
  }
  // Engraved Workshop Key: its jeweled bow, straight striped shaft, collar and
  // teeth replace the unrelated antique-key symbol that used to be here.
  const keyTex = tex(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256);
    const keyPath = (ox, oy) => {
      g.save(); g.translate(128 + ox, 128 + oy); g.rotate(-0.18);
      g.beginPath();
      g.arc(-66, 0, 31, 0, Math.PI * 2);
      g.moveTo(-66 + 15, 0); g.arc(-66, 0, 15, 0, Math.PI * 2, true);
      g.rect(-35, -9, 116, 18);
      g.rect(-28, -17, 15, 34); // red collar beside the bow
      g.rect(52, 9, 13, 28);
      g.rect(72, 9, 9, 19);
      g.restore();
    };
    g.fillStyle = 'rgba(235,238,242,0.55)'; keyPath(3, 3); g.fill('evenodd');
    g.fillStyle = 'rgba(28,30,34,0.9)'; keyPath(0, 0); g.fill('evenodd');
    g.fillStyle = 'rgba(60,64,70,0.9)'; keyPath(-2, -2); g.fill('evenodd');
  }, [1, 1]);
  const keyMat = new THREE.MeshStandardMaterial({ map: keyTex, transparent: true, roughness: 0.95, depthWrite: false });
  add(new THREE.CircleGeometry(0.62, 32), keyMat, 0, TOP + 0.004, 0, { rot: [-Math.PI / 2, 0, 0], ink: false });
  // Five slots framed by raised stone lips, each with its item's outline carved into the stone floor.
  const slotFloor = mat(0xa4a9af, { map: M.stone.map, roughness: 1 });
  const symbols = ['controller', 'paper', 'gumdrop', 'mallow', 'tooth'];
  const requirements = ['Controller', 'Wrapping Paper', 'Golden Gumdrop', 'Big Marshmallow', "A Yeti's Tooth"];
  for (let k = 0; k < 5; k++) {
    const a = k / 5 * Math.PI * 2, x = Math.sin(a) * 0.98, z = Math.cos(a) * 0.98, S = 0.36;
    add(new THREE.BoxGeometry(S, 0.01, S), slotFloor, x, TOP + 0.003, z, { rot: [0, a, 0], ink: false });
    const symbolMat = new THREE.MeshStandardMaterial({ map: slotSymbol(symbols[k]), transparent: true, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    // Laid flat first, then turned to its slot (turning it in the same rotation stood it up out of the table).
    add(new THREE.PlaneGeometry(S * 0.9, S * 0.9).rotateX(-Math.PI / 2), symbolMat, x, TOP + 0.0105, z, { rot: [0, a, 0], ink: false });
    for (const [ox, oz, w, d] of [[0, S / 2, S + 0.08, 0.04], [0, -S / 2, S + 0.08, 0.04], [S / 2, 0, 0.04, S], [-S / 2, 0, 0.04, S]]) {
      add(new THREE.BoxGeometry(w, 0.05, d), M.stone2,
        x + ox * Math.cos(a) + oz * Math.sin(a), TOP + 0.02, z - ox * Math.sin(a) + oz * Math.cos(a),
        { rot: [0, a, 0], ink: 1.08 });
    }
  }
  bake(root);
  // On the map the maze is plain green: this lid over the snow is only there while the map's photo is taken.
  const mapHedge = add(slab(solid, T, tileAt, HH + 0.2, HH + 0.4, 0.15, false), new THREE.MeshBasicMaterial({ color: 0x1f5e2a }), 0, 0, 0, { ink: false }); // the same green as the pines
  mapHedge.name = 'mapHedge'; mapHedge.visible = false; mapHedge.userData.mapOnly = true; mapHedge.userData.noInk = true;

  // Quest pieces remain separate from the baked stone so they can appear as
  // they are placed into their matching recesses.
  const placed = {
    paper: !!saved?.gardenPlaced?.paper,
    gumdrop: !!saved?.gardenPlaced?.gumdrop,
    mallow: !!saved?.gardenPlaced?.mallow,
    tooth: !!saved?.gardenPlaced?.tooth,
  };
  const paper = new THREE.Group(), sheet = makeWrappingSheet();
  sheet.rotation.x = -Math.PI / 2; sheet.scale.setScalar(1.75); paper.add(sheet);
  const gumdrop = new THREE.Mesh(gumdropGeo(), gumdropMat()); gumdrop.scale.setScalar(0.3);
  { // ink outline, grown evenly along the surface
    const g = gumdropGeo(), p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * 0.025, p.getY(i) + n.getY(i) * 0.025, p.getZ(i) + n.getZ(i) * 0.025);
    gumdrop.add(new THREE.Mesh(g, ink));
  }
  const mallow = makeBigMarshmallow(); mallow.scale.setScalar(2); // as wide as the gumdrop, just fits its slot
  const tooth = new THREE.Group(), fang = makeYetiTooth(); // lies on its side along its carving, tip resting on the stone
  fang.scale.setScalar(1.75); fang.rotation.set(Math.PI / 2 + 0.1, Math.PI, 0); fang.position.set(0.009, 0, -0.149); tooth.add(fang);
  const placedMeshes = { paper, gumdrop, mallow, tooth };
  let forged = false; // the parts are being, or have been, turned into the key (keyforge.js)
  let tabletRead = saved?.gardenTabletRead === true;
  for (const [kind, mesh] of Object.entries(placedMeshes)) {
    const k = { paper: 1, gumdrop: 2, mallow: 3, tooth: 4 }[kind], a = k / 5 * Math.PI * 2;
    const lift = kind === 'gumdrop' ? 0.009 : kind === 'mallow' ? 0.123 : kind === 'tooth' ? 0.048 : 0.025;
    mesh.position.set(Math.sin(a) * 0.98, TOP + lift, Math.cos(a) * 0.98);
    mesh.rotation.y = a; mesh.visible = placed[kind]; root.add(mesh);
  }

  root.updateMatrixWorld(true);
  const c = Math.cos(GARDEN.ry), s = Math.sin(GARDEN.ry);
  return {
    table: { root, top: TOP, meshes: placedMeshes },
    setForged(v) { forged = v; },
    lookTablet(ray) {
      const world = root.localToWorld(tabletPoint.clone());
      const d = world.clone().sub(ray.origin), t = d.dot(ray.direction);
      return t > 0 && t < 3.5 && ray.distanceSqToPoint(world) < 0.55 * 0.55;
    },
    readTablet() { const first = !tabletRead; tabletRead = true; return first; },
    lookSlot(ray, kind) {
      if (placed[kind] || !placedMeshes[kind]) return false;
      const k = { paper: 1, gumdrop: 2, mallow: 3, tooth: 4 }[kind], a = k / 5 * Math.PI * 2;
      const local = new THREE.Vector3(Math.sin(a) * 0.98, TOP, Math.cos(a) * 0.98);
      const world = root.localToWorld(local);
      const d = world.clone().sub(ray.origin), t = d.dot(ray.direction);
      return t > 0 && t < 3.5 && ray.distanceSqToPoint(world) < 0.3 * 0.3;
    },
    requirementAt(ray) {
      if (forged) return '';
      for (let k = 0; k < requirements.length; k++) {
        const a = k / 5 * Math.PI * 2;
        const world = root.localToWorld(new THREE.Vector3(Math.sin(a) * 0.98, TOP, Math.cos(a) * 0.98));
        const d = world.clone().sub(ray.origin), t = d.dot(ray.direction);
        if (t > 0 && t < 3.5 && ray.distanceSqToPoint(world) < 0.3 * 0.3) return requirements[k];
      }
      return '';
    },
    place(kind) { if (placed[kind] || !placedMeshes[kind]) return false; placed[kind] = true; placedMeshes[kind].visible = true; return true; },
    isPlaced: (kind) => !!placed[kind],
    restore(s) {
      if (typeof s?.gardenTabletRead === 'boolean') tabletRead = s.gardenTabletRead;
      for (const [kind, mesh] of Object.entries(placedMeshes)) {
        if (typeof s?.gardenPlaced?.[kind] !== 'boolean') continue;
        placed[kind] = s.gardenPlaced[kind]; mesh.visible = placed[kind];
      }
    },
    save: () => ({ gardenPlaced: { ...placed }, gardenTabletRead: tabletRead }),
    // Hedges, pillars and the basin are solid.
    pushOut(p, r, feet = p.y - 1.7) {
      const dx = p.x - GARDEN.x, dz = p.z - GARDEN.z;
      if (Math.hypot(dx, dz) > H * 1.5 + 3) return;
      let lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.max(Math.abs(lx), Math.abs(lz)) > H + 3) return;
      // The pedestal blocks the player at floor level, but once a jump lifts
      // their feet over the rim they can pass above it and land on the top.
      if (feet < y0 + TOP - 0.08) {
        const d = Math.hypot(lx, lz), min = TR + r;
        if (d < min) { if (d < 1e-4) lx = min; else { lx *= min / d; lz *= min / d; } }
      }
      for (const [x0, x1, z0, z1, top] of rects) {
        const surface = typeof top === 'function' ? top(lx, lz) : top;
        if (Number.isFinite(surface) && feet >= y0 + surface - 0.35) continue;
        const ex = Math.min(lx - (x0 - r), (x1 + r) - lx), ez = Math.min(lz - (z0 - r), (z1 + r) - lz);
        if (ex <= 0 || ez <= 0) continue;
        if (ex < ez) lx = lx - (x0 - r) < (x1 + r) - lx ? x0 - r : x1 + r;
        else lz = lz - (z0 - r) < (z1 + r) - lz ? z0 - r : z1 + r;
      }
      for (const [x, z, cr] of circles) {
        const ddx = lx - x, ddz = lz - z, d = Math.hypot(ddx, ddz), min = cr + r;
        if (d < min) { if (d < 1e-4) lx = x + min; else { lx = x + ddx / d * min; lz = z + ddz / d * min; } }
      }
      p.x = GARDEN.x + lx * c + lz * s;
      p.z = GARDEN.z - lx * s + lz * c;
    },
    groundAt(p, feet) {
      const dx = p.x - GARDEN.x, dz = p.z - GARDEN.z;
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      let ground = Math.hypot(lx, lz) < TR - 0.08 && feet >= y0 + TOP - 0.3 ? y0 + TOP : -Infinity;
      for (const [x0, x1, z0, z1, top] of rects) {
        if (!Number.isFinite(top) && typeof top !== 'function') continue;
        if (lx <= x0 || lx >= x1 || lz <= z0 || lz >= z1) continue;
        const surface = y0 + (typeof top === 'function' ? top(lx, lz) : top);
        if (feet >= surface - 0.35) ground = Math.max(ground, surface);
      }
      return ground;
    },
    // True if a point is solid (used to move a restored player out of a hedge).
    blocked(x, z) {
      const dx = x - GARDEN.x, dz = z - GARDEN.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
      return rects.some(([x0, x1, z0, z1]) => lx > x0 && lx < x1 && lz > z0 && lz < z1);
    },
  };
}
