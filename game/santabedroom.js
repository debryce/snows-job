import * as THREE from 'three';
import { PointLight } from './gfx.js';
import { tex } from './townkit.js';

// The spare bedroom off the office with the Nice List, through a door in that room's right-hand wall. The player can
// sleep in its bed to wake up there from then on. Everything is merged with Santa's furniture through add; only the
// door leaf moves. The numbers are fixed here so wakeup.js can use the bed before the castle's inside is built.
const WX = 25;                    // the office's right wall (inner face); it is 1 thick
const DZ = -166;                  // the middle of the doorway, the room and the bed
export const DOOR_HW = 1.25, DOOR_TOP = 3.8;
const X0 = WX + 1, X1 = X0 + 13, Z0 = DZ - 6.5, Z1 = DZ + 6.5, H = 6;
const BED = { x0: X1 - 4.9, x1: X1, z0: DZ - 1.75, z1: DZ + 1.75, top: 1.2 };

const yawTo = (x, z) => Math.atan2(-x, -z);
export const santaBed = {
  stand: () => new THREE.Vector3(X1 - 2.7, 1.7, DZ + 2.6),
  // Getting up: head on the pillow, sit up, swing round to the edge, stand, face the room and its door.
  rise: () => [
    { at: 0, pos: [X1 - 1.1, 1.65, DZ], yaw: yawTo(-1, 0), pitch: 0.95 },
    { at: 1.0, pos: [X1 - 1.6, 2.1, DZ], yaw: yawTo(-1, 0), pitch: -0.12 },
    { at: 1.8, pos: [X1 - 2.2, 2.0, DZ + 1.2], yaw: yawTo(-0.3, 1), pitch: -0.25 },
    { at: 2.7, pos: [X1 - 2.7, 1.7, DZ + 2.6], yaw: yawTo(-0.3, 1), pitch: 0 },
    { at: 3.4, pos: [X1 - 2.7, 1.7, DZ + 2.6], yaw: yawTo(-1, -0.25), pitch: 0 },
  ].map((k) => ({ ...k, pos: new THREE.Vector3(...k.pos) })),
  // Sitting down on whichever side of the bed they came from.
  sit: (from) => ({ pos: new THREE.Vector3(X1 - 2.2, 2.0, DZ + (from.z < DZ ? -0.8 : 0.8)), yaw: yawTo(-1, 0), pitch: -0.3 }),
  near: (p) => p.x > X0 && p.x > BED.x0 - 0.9 && p.x < X1 && p.z > BED.z0 - 0.9 && p.z < BED.z1 + 0.9,
};

export const inBedroom = (p) => p.x > X0 && p.x < X1 && p.z > Z0 && p.z < Z1;
export const inDoorway = (p) => p.x >= WX - 0.5 && p.x <= X0 + 0.5 && Math.abs(p.z - DZ) < DOOR_HW;
export const nearBedroomDoor = (p) => Math.abs(p.z - DZ) < DOOR_HW + 0.8 && p.x > WX - 2 && p.x < X0 + 2.4;
export const BEDROOM = { x0: X0, x1: X1, z0: Z0, z1: Z1, doorZ: DZ };
// Keeps something in here, once it is on this side of the wall. Returns false if it isn't.
export function keepInBedroom(p, r) {
  if (inDoorway(p)) { p.z = Math.min(DZ + DOOR_HW - r, Math.max(DZ - DOOR_HW + r, p.z)); return true; }
  if (p.x < WX + 0.5 || p.x > X1 + 4 || p.z < Z0 - 4 || p.z > Z1 + 4) return false;
  p.x = Math.min(X1 - r, Math.max(X0 + r, p.x)); p.z = Math.min(Z1 - r, Math.max(Z0 + r, p.z));
  return true;
}

// Deep green wallpaper with stripes and little snowflakes, one metre to a tile.
const paperTex = tex(128, 128, (g, w, h) => {
  g.fillStyle = '#2f5a48'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#28503f'; g.fillRect(0, 0, w / 2, h);
  g.strokeStyle = '#c9a94e'; g.lineWidth = 1.5;
  for (const x of [1, w / 2]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  g.strokeStyle = '#dfe9dc'; g.lineWidth = 2;
  for (const [x, y] of [[32, 34], [96, 98]]) for (let i = 0; i < 3; i++) {
    const a = i * Math.PI / 3, c = Math.cos(a) * 11, s = Math.sin(a) * 11;
    g.beginPath(); g.moveTo(x - c, y - s); g.lineTo(x + c, y + s); g.stroke();
  }
});
// Patchwork: blue and cream squares with stars and stitched seams.
const patchTex = tex(256, 256, (g, w, h) => {
  const cols = ['#2f5f8e', '#efe4cc', '#b2312a', '#efe4cc'];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const c = (i + j) % 2 ? 1 : (i + j) % 4 ? 2 : 0;
    g.fillStyle = cols[c]; g.fillRect(i * 64, j * 64, 64, 64);
    g.fillStyle = c === 1 ? '#2f6b45' : '#f6ecd2';
    g.beginPath();
    for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, r = k % 2 ? 8 : 19; g.lineTo(i * 64 + 32 + Math.cos(a) * r, j * 64 + 32 + Math.sin(a) * r); }
    g.fill();
    g.strokeStyle = 'rgba(40,30,20,0.55)'; g.lineWidth = 1.5; g.setLineDash([5, 4]); g.strokeRect(i * 64 + 4, j * 64 + 4, 56, 56);
  }
}, [0.5, 0.5]);
// The paintings: loose brush dabs over simple scenes.
const ART_W = 384, ART_H = 256;
const dabs = (g, n, cols, x0, y0, w, h, len) => {
  for (let i = 0; i < n; i++) {
    g.strokeStyle = cols[i % cols.length]; g.globalAlpha = 0.5; g.lineWidth = 3 + Math.random() * 5; g.lineCap = 'round';
    const x = x0 + Math.random() * w, y = y0 + Math.random() * h, l = len * (0.5 + Math.random());
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 3, x + l, y + Math.random() * 4); g.stroke();
  }
  g.globalAlpha = 1;
};
const blob = (g, col, x, y, rx, ry = rx, a = 0) => {
  g.fillStyle = col; g.strokeStyle = '#2a211c'; g.lineWidth = 2.5; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill(); g.stroke();
};
const poly = (g, col, ...p) => {
  g.fillStyle = col; g.strokeStyle = '#2a211c'; g.lineWidth = 2.5; g.beginPath();
  for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.closePath(); g.fill(); g.stroke();
};
const fir = (g, x, y, k) => {
  poly(g, '#5b3a24', x - 4 * k, y, x + 4 * k, y, x + 4 * k, y - 14 * k, x - 4 * k, y - 14 * k);
  for (let i = 0; i < 3; i++) {
    const b = y - (12 + i * 20) * k, r = (28 - i * 7) * k;
    poly(g, '#2c5b45', x - r, b, x + r, b, x, b - 34 * k);
    poly(g, '#eef4f6', x - r * 0.35, b - 22 * k, x + r * 0.35, b - 22 * k, x, b - 34 * k);
  }
};
const ART = [
  // Northern lights over a snowed-in cottage.
  (g, w, h) => {
    g.fillStyle = '#17264d'; g.fillRect(0, 0, w, h);
    dabs(g, 130, ['#1d3060', '#22396e', '#131f42'], -20, 0, w, 170, 40);
    for (const [y, c] of [[52, '#58d6a0'], [74, '#3fb4b0'], [94, '#8a68c8']]) for (let x = 0; x < w; x += 5) {
      const top = y + Math.sin(x * 0.022 + y) * 22;
      g.globalAlpha = 0.45; g.strokeStyle = c; g.lineWidth = 6; g.beginPath(); g.moveTo(x, top); g.lineTo(x + 4, top + 34 + Math.sin(x * 0.2) * 10); g.stroke();
    }
    g.globalAlpha = 1; g.fillStyle = '#fff6d8';
    for (let i = 0; i < 45; i++) g.fillRect(Math.random() * w, Math.random() * 130, 2, 2);
    poly(g, '#8ba3c4', -5, 175, 70, 110, 130, 165, 215, 100, 300, 168, 350, 128, w + 5, 172, w + 5, h, -5, h);
    g.fillStyle = '#dfe9f3'; g.beginPath(); g.moveTo(0, 185); g.quadraticCurveTo(190, 150, w, 190); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    dabs(g, 90, ['#ffffff', '#c3d4e8', '#cfe4e6'], -10, 192, w, 60, 36);
    fir(g, 60, 212, 1.1); fir(g, 105, 200, 0.75); fir(g, 335, 214, 1.2);
    poly(g, '#8a5232', 180, 212, 265, 212, 265, 168, 180, 168);
    poly(g, '#a33a30', 248, 142, 260, 142, 260, 118, 248, 118);
    poly(g, '#f4f8fb', 168, 172, 277, 172, 250, 134, 196, 134);
    for (const x of [190, 238]) poly(g, '#ffce5a', x, 196, x + 16, 196, x + 16, 180, x, 180);
    poly(g, '#4a2c1c', 214, 212, 230, 212, 230, 184, 214, 184);
    g.fillStyle = 'rgba(255,206,90,0.35)'; g.beginPath(); g.ellipse(222, 224, 50, 9, 0, 0, 7); g.fill();
  },
  // A reindeer's portrait.
  (g, w, h) => {
    g.fillStyle = '#7a2f2b'; g.fillRect(0, 0, w, h);
    dabs(g, 200, ['#8c3a32', '#692622', '#96483a'], -20, 0, w, h, 34);
    g.lineCap = 'round';
    for (const [lw, c] of [[13, '#2a211c'], [8, '#d3b184']]) for (const s of [-1, 1]) {
      g.strokeStyle = c; g.lineWidth = lw; g.beginPath();
      g.moveTo(192 + s * 18, 92); g.quadraticCurveTo(192 + s * 80, 72, 192 + s * 74, 16);
      g.moveTo(192 + s * 60, 66); g.lineTo(192 + s * 104, 42);
      g.moveTo(192 + s * 42, 80); g.lineTo(192 + s * 38, 42); g.stroke();
    }
    poly(g, '#7b4f30', 150, 262, 158, 150, 226, 150, 236, 262);
    for (const s of [-1, 1]) { blob(g, '#8c5b38', 192 + s * 58, 108, 25, 11, s * -0.25); blob(g, '#e0b494', 192 + s * 58, 109, 15, 5, s * -0.25); }
    blob(g, '#94623d', 192, 126, 38, 46); blob(g, '#c49a70', 192, 160, 27, 24);
    for (const s of [-1, 1]) { blob(g, '#fbf7ec', 192 + s * 16, 117, 8, 10); blob(g, '#1d1714', 192 + s * 15, 119, 4, 6); }
    blob(g, '#d8332c', 192, 150, 12, 10); g.fillStyle = '#ffb3a8'; g.fillRect(186, 144, 5, 3);
    g.lineWidth = 3; g.strokeStyle = '#2a211c'; g.beginPath(); g.arc(192, 163, 11, 0.3, 2.8); g.stroke();
    poly(g, '#2f6b45', 146, 204, 238, 204, 242, 226, 142, 226);
    for (let x = 156; x < 240; x += 18) blob(g, '#f2c443', x, 228, 7);
  },
  // A tall ship among icebergs at sunset.
  (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, 160);
    sky.addColorStop(0, '#5a5a94'); sky.addColorStop(0.55, '#e58a6a'); sky.addColorStop(1, '#ffd58a');
    g.fillStyle = sky; g.fillRect(0, 0, w, 160);
    dabs(g, 60, ['#f3a57c', '#ffc98c', '#8a6a9c'], -20, 20, w, 110, 60);
    g.fillStyle = '#fff0b8'; g.beginPath(); g.arc(285, 138, 26, 0, 7); g.fill();
    g.fillStyle = '#2f6480'; g.fillRect(0, 155, w, h);
    dabs(g, 170, ['#3f7c96', '#265470', '#5c9cae'], -20, 162, w, 94, 34);
    dabs(g, 26, ['#ffd58a', '#f3a57c'], 255, 162, 40, 80, 24);
    poly(g, '#d8ecf2', 8, 172, 30, 112, 52, 126, 66, 96, 96, 172); poly(g, '#a5cbdb', 66, 96, 96, 172, 62, 172);
    poly(g, '#d8ecf2', 318, 168, 340, 128, 360, 140, 380, 168);
    g.strokeStyle = '#2a211c'; g.lineWidth = 5;
    for (const x of [150, 192, 230]) { g.beginPath(); g.moveTo(x, 190); g.lineTo(x, 48 + Math.abs(x - 192) * 0.5); g.stroke(); }
    for (const [x, k] of [[150, 0.8], [192, 1], [230, 0.8]]) for (let i = 0; i < 3; i++) {
      const y = 172 - i * 36 * k, r = (22 - i * 4) * k;
      poly(g, i % 2 ? '#c8443a' : '#f7ecd4', x - r, y, x + r, y, x + r * 0.8 + 5, y - 30 * k, x - r * 0.8 + 5, y - 30 * k);
    }
    poly(g, '#7a4528', 112, 182, 270, 182, 250, 214, 134, 214); poly(g, '#e0b048', 112, 182, 270, 182, 267, 188, 116, 188);
    dabs(g, 30, ['#e8f5f6', '#5c9cae'], 105, 212, 150, 10, 24);
  },
];

// A painting in a carved gold frame, w by h, its back at (x, y, z) on a wall; ry turns it to face the room.
function hangPainting(add, art, w, h, x, y, z, ry) {
  const c = Math.cos(ry), s = Math.sin(ry), turn = [0, ry, 0];
  const put = (kind, geo, u, v, out, o) => add(kind, geo, [x + u * c + out * s, y + v, z - u * s + out * c], turn, o);
  const box = (a, b, d) => new THREE.BoxGeometry(a, b, d), flat = { wob: 0, ink: false }, frame = { wob: 0.01, inkT: 0.02 };
  put('swoodD', box(w + 0.42, h + 0.42, 0.08), 0, 0, 0.04, frame);
  put(art, new THREE.PlaneGeometry(w, h), 0, 0, 0.115, { ...flat, uv: false });
  for (const e of [-1, 1]) {
    put('gold', box(w + 0.32, 0.16, 0.12), 0, e * (h / 2 + 0.07), 0.12, frame);
    put('gold', box(0.16, h + 0.32, 0.12), e * (w / 2 + 0.07), 0, 0.12, frame);
    put('swoodL', box(w, 0.035, 0.05), 0, e * (h / 2 - 0.02), 0.12, flat);
    put('swoodL', box(0.035, h, 0.05), e * (w / 2 - 0.02), 0, 0.12, flat);
    for (const f of [-1, 1]) put('gold', new THREE.SphereGeometry(0.15, 10, 8).scale(1, 1, 0.6), e * (w / 2 + 0.07), f * (h / 2 + 0.07), 0.17, { wob: 0, inkT: 0.02 });
  }
  put('gold', box(0.5, 0.13, 0.04), 0, -h / 2 - 0.07, 0.2, { wob: 0, inkT: 0.012 }); // name plate
}

export const BEDROOM_MATS = {
  ...Object.fromEntries(ART.map((draw, i) => [`bedArt${i}`, new THREE.MeshStandardMaterial({ map: tex(ART_W, ART_H, draw), roughness: 0.8 })])),
  bedPaper: new THREE.MeshStandardMaterial({ map: paperTex, roughness: 0.95 }),
  patchwork: new THREE.MeshStandardMaterial({ map: patchTex, roughness: 1 }),
  mirror: new THREE.MeshStandardMaterial({ color: 0xbcd3e2, roughness: 0.12, metalness: 0.35 }),
};

// hangDoor: puts up the door leaf (passed in, as yarddoor.js can't be imported here without going round in a circle).
export function buildBedroom(add, group, solids, hangDoor) {
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const C = (r0, r1, h, s = 12) => new THREE.CylinderGeometry(r0, r1, h, s);
  const S = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
  const flat = { wob: 0, ink: false }, thin = { wob: 0, inkT: 0.02 }, soft = { wob: 0.03, inkT: 0.02 };
  const cx = (X0 + X1) / 2, W = X1 - X0, D = Z1 - Z0;

  // --- Shell: floor, papered walls and a ceiling that only faces down, so the map can see in from above ---
  add('plank', B(W + 1, 0.1, D), [cx - 0.5, -0.05, DZ], undefined, flat);
  add('cream', new THREE.PlaneGeometry(W, D).rotateX(Math.PI / 2), [cx, H, DZ], undefined, flat);
  add('bedPaper', B(1, H, D + 2), [X1 + 0.5, H / 2, DZ], undefined, flat);
  for (const s of [-1, 1]) add('bedPaper', B(W, H, 1), [cx, H / 2, DZ + s * (D / 2 + 0.5)], undefined, flat);
  const side = D / 2 - DOOR_HW, sideZ = DOOR_HW + side / 2;
  for (const s of [-1, 1]) add('bedPaper', B(0.06, H, side), [X0 + 0.03, H / 2, DZ + s * sideZ], undefined, flat);
  add('bedPaper', B(0.06, H - DOOR_TOP, DOOR_HW * 2), [X0 + 0.03, (H + DOOR_TOP) / 2, DZ], undefined, flat);
  // Skirting and a gold crown.
  for (const [k, y, h] of [['swoodD', 0.22, 0.44], ['gold', H - 0.12, 0.24]]) {
    add(k, B(0.12, h, D), [X1 - 0.06, y, DZ], undefined, thin);
    for (const s of [-1, 1]) add(k, B(W, h, 0.12), [cx, y, DZ + s * (D / 2 - 0.06)], undefined, thin);
    if (y > 1) add(k, B(0.12, h, D), [X0 + 0.1, y, DZ], undefined, thin);
    else for (const s of [-1, 1]) add(k, B(0.12, h, side - 0.2), [X0 + 0.1, y, DZ + s * (sideZ + 0.1)], undefined, thin);
  }
  for (let i = 0; i < 3; i++) add('swoodD', B(0.35, 0.3, D), [X0 + 2.2 + i * 4.3, H - 0.16, DZ], undefined, { wob: 0.01, inkT: 0.02 });

  // --- Door frame on both faces of the wall, and its leaf, which swings into the bedroom ---
  for (const x of [WX - 0.06, X0 + 0.1]) {
    for (const s of [-1, 1]) add('swoodD', B(0.2, DOOR_TOP + 0.15, 0.28), [x, (DOOR_TOP + 0.15) / 2, DZ + s * (DOOR_HW + 0.12)], undefined, thin);
    add('swoodD', B(0.24, 0.3, DOOR_HW * 2 + 0.75), [x, DOOR_TOP + 0.15, DZ], undefined, thin);
  }
  // Stops round the opening on the office side, covering the gaps round the shut leaf.
  for (const s of [-1, 1]) add('swoodD', B(0.1, DOOR_TOP, 0.11), [X0 - 0.25, DOOR_TOP / 2, DZ + s * (DOOR_HW - 0.055)], undefined, flat);
  add('swoodD', B(0.1, 0.11, DOOR_HW * 2 - 0.22), [X0 - 0.25, DOOR_TOP - 0.055, DZ], undefined, flat);
  hangDoor({ w: DOOR_HW * 2 - 0.14, top: DOOR_TOP - 0.05 }, new THREE.Vector3(X0 - 0.1, 0.02, DZ - DOOR_HW + 0.08), -Math.PI / 2, 1);

  // --- The bed: head against the far wall, candy-striped posts, a patchwork quilt and plump pillows ---
  const bx = (BED.x0 + BED.x1) / 2 - 0.05, bl = 4.5;
  add('swoodD', B(bl, 0.45, 3.2), [bx, 0.5, DZ], undefined, { wob: 0.01 });
  add('white', B(bl - 0.15, 0.42, 3.05), [bx, 0.92, DZ], undefined, soft);
  add('patchwork', B(3.0, 0.2, 3.2), [bx - 0.68, 1.14, DZ], undefined, { wob: 0.04, inkT: 0.02 });
  for (const s of [-1, 1]) add('patchwork', B(3.0, 0.66, 0.1), [bx - 0.68, 0.88, DZ + s * 1.62], undefined, soft);
  add('white', B(0.5, 0.23, 3.24), [bx + 0.95, 1.15, DZ], undefined, soft); // turned-down sheet
  for (const s of [-1, 1]) {
    add('white', S(1, 16, 10).scale(0.5, 0.2, 0.7), [X1 - 0.95, 1.26, DZ + s * 0.76], [0, s * 0.06, 0.25], soft);
    for (const e of [-1, 1]) add('red', S(0.07, 6, 5), [X1 - 0.95 + e * 0.3, 1.25, DZ + s * 0.76 + s * 0.62], undefined, flat); // tassels
  }
  add('swoodD', B(0.24, 2.5, 3.4), [X1 - 0.25, 1.25, DZ], undefined, { wob: 0.01 });
  add('velvet', B(0.1, 1.2, 2.7), [X1 - 0.4, 1.95, DZ], undefined, { wob: 0.02, inkT: 0.02 });
  add('swoodD', C(1.7, 1.7, 0.24, 24).rotateZ(Math.PI / 2).scale(1, 0.32, 1), [X1 - 0.25, 2.5, DZ], undefined, thin); // rounded top
  add('gold', S(0.2, 10, 8).scale(0.5, 1, 1), [X1 - 0.42, 2.74, DZ], undefined, thin);
  add('swoodD', B(0.2, 1.3, 3.4), [BED.x0 + 0.15, 0.65, DZ], undefined, { wob: 0.01 });
  for (const s of [-1, 1]) for (const [x, h] of [[X1 - 0.25, 3], [BED.x0 + 0.15, 1.9]]) {
    add('white', C(0.13, 0.14, h), [x, h / 2, DZ + s * 1.72], undefined, thin);
    for (let y = 0.25; y < h - 0.1; y += 0.42) add('red', C(0.143, 0.146, 0.19), [x, y, DZ + s * 1.72], [s * 0.18, 0, 0.12], flat);
    add('gold', S(0.19), [x, h + 0.12, DZ + s * 1.72], undefined, thin);
  }
  solids.push([BED.x0, BED.x1, BED.z0, BED.z1, BED.top]);

  // --- Nightstands: a lamp on each, a clock on one, a book on the other ---
  for (const s of [-1, 1]) {
    const nx = X1 - 0.7, nz = DZ + s * 2.65;
    add('swoodD', B(1.0, 1.05, 1.05), [nx, 0.55, nz], undefined, { wob: 0.01, inkT: 0.03 });
    add('swoodL', B(1.12, 0.08, 1.17), [nx, 1.1, nz], undefined, thin);
    for (const y of [0.35, 0.8]) {
      add('swoodL', B(0.05, 0.36, 0.85), [nx - 0.51, y, nz], undefined, thin);
      add('gold', S(0.05, 6, 4), [nx - 0.56, y, nz], undefined, flat);
    }
    add('gold', C(0.14, 0.2, 0.08), [nx + 0.15, 1.18, nz], undefined, thin);
    add('red', S(0.17), [nx + 0.15, 1.36, nz], undefined, thin);
    add('gold', C(0.03, 0.03, 0.3, 6), [nx + 0.15, 1.6, nz], undefined, flat);
    add('glow', C(0.17, 0.33, 0.42, 14), [nx + 0.15, 1.9, nz], undefined, thin);
    if (s > 0) {
      add('red', C(0.15, 0.15, 0.1, 14).rotateZ(Math.PI / 2), [nx - 0.25, 1.32, nz - 0.25], undefined, thin);
      add('white', C(0.12, 0.12, 0.02, 14).rotateZ(Math.PI / 2), [nx - 0.31, 1.32, nz - 0.25], undefined, flat);
      add('black', B(0.01, 0.09, 0.015), [nx - 0.325, 1.35, nz - 0.25], undefined, flat);
      add('black', B(0.01, 0.015, 0.07), [nx - 0.325, 1.32, nz - 0.22], undefined, flat);
      for (const e of [-1, 1]) add('gold', S(0.05, 6, 5), [nx - 0.25, 1.48, nz - 0.25 + e * 0.09], undefined, flat); // bells
    } else {
      add('pine', B(0.36, 0.08, 0.5), [nx - 0.24, 1.18, nz + 0.2], [0, 0.3, 0], thin);
      add('white', B(0.33, 0.05, 0.47), [nx - 0.24, 1.18, nz + 0.21], [0, 0.3, 0], flat);
    }
    solids.push([nx - 0.55, X1, nz - 0.58, nz + 0.58, 1.14]);
  }

  // --- Rug at the foot of the bed, and slippers on it ---
  add('rug', B(5.2, 0.03, 4.6), [X0 + 4.6, 0.016, DZ], undefined, { ...flat, uv: false });
  for (const s of [-1, 1]) {
    add('red', S(0.17).scale(1.7, 0.7, 0.9), [X1 - 3.4, 0.1, DZ + 2.35 + s * 0.2], [0, s * 0.12, 0], thin);
    add('white', new THREE.TorusGeometry(0.12, 0.05, 6, 12).rotateX(Math.PI / 2), [X1 - 3.27, 0.19, DZ + 2.35 + s * 0.2], undefined, flat);
  }

  // --- Three paintings: a big one opposite the dresser, one past the mirror and one beside the door ---
  hangPainting(add, 'bedArt0', 3.6, 2.4, X0 + 6, 3.1, Z1, Math.PI);
  hangPainting(add, 'bedArt1', 2.1, 1.5, X0 + 9.9, 3.2, Z0, 0);
  hangPainting(add, 'bedArt2', 2.4, 1.7, X0 + 0.06, 3.1, DZ + 3.9, Math.PI / 2);

  // --- Dresser with an oval mirror (left-hand wall) ---
  const dx = X0 + 6, dz = Z0 + 0.7;
  add('swoodD', B(3.6, 1.35, 1.1), [dx, 0.78, dz], undefined, { wob: 0.01, inkT: 0.03 });
  add('swoodL', B(3.8, 0.1, 1.25), [dx, 1.5, dz], undefined, thin);
  for (const ox of [-1, 1]) for (let r = 0; r < 3; r++) {
    add('swoodL', B(1.6, 0.36, 0.06), [dx + ox * 0.87, 0.36 + r * 0.43, dz + 0.56], undefined, thin);
    for (const s of [-1, 1]) add('gold', S(0.05, 6, 4), [dx + ox * 0.87 + s * 0.4, 0.36 + r * 0.43, dz + 0.62], undefined, flat);
  }
  add('gold', C(1, 1, 0.1, 28).rotateX(Math.PI / 2).scale(0.95, 1.2, 1), [dx, 3.05, Z0 + 0.12], undefined, thin);
  add('mirror', C(1, 1, 0.04, 28).rotateX(Math.PI / 2).scale(0.82, 1.06, 1), [dx, 3.05, Z0 + 0.19], undefined, flat);
  add('white', C(0.16, 0.12, 0.36), [dx - 1.3, 1.73, dz], undefined, thin); // vase of holly
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    add('pine', new THREE.ConeGeometry(0.1, 0.5, 5), [dx - 1.3 + Math.cos(a) * 0.12, 2.08, dz + Math.sin(a) * 0.12], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5], { wob: 0.01, inkT: 0.012 });
    add('red', S(0.05, 6, 5), [dx - 1.3 + Math.cos(a + 0.5) * 0.17, 2.0, dz + Math.sin(a + 0.5) * 0.17], undefined, flat);
  }
  solids.push([dx - 1.9, dx + 1.9, Z0, dz + 0.65, 1.55]);

  // Garland over the headboard wall, with berries and coloured lights.
  const N = 44;
  for (let i = 0; i <= N; i++) {
    const z = Z0 + 0.6 + (D - 1.2) * i / N, y = 4.9 - Math.abs(Math.sin(i / N * Math.PI * 3)) * 0.55;
    add(i % 2 ? 'garland' : 'garlandD', new THREE.IcosahedronGeometry(0.19, 0), [X1 - 0.2, y, z], [i, i * 2, 0], { wob: 0.02, inkT: 0.012 });
    if (i % 3 === 1) add(['bulbR', 'bulbG', 'bulbB', 'bulbY'][i % 4], S(0.075, 7, 5).scale(1, 1.4, 1), [X1 - 0.38, y - 0.18, z], undefined, flat);
  }

  const lamp = new PointLight(0xffdca0, 26, 16, 1.3);
  lamp.position.set(cx + 1, H - 1.4, DZ); group.add(lamp);
}

// The office wall's solid either side of the doorway, the bedroom's walls, and the door shut or standing open.
export function bedroomSolids(zBack, zFront) {
  return {
    walls: [[WX, X0, zBack, DZ - DOOR_HW], [WX, X0, DZ + DOOR_HW, zFront],
      [X1, X1 + 1, Z0 - 1, Z1 + 1], [X0, X1, Z0 - 1, Z0], [X0, X1, Z1, Z1 + 1]],
    shut: [X0 - 0.2, X0, DZ - DOOR_HW, DZ + DOOR_HW],
    open: [X0, X0 + DOOR_HW * 2 - 0.15, DZ - DOOR_HW - 0.06, DZ - DOOR_HW + 0.12],
  };
}
