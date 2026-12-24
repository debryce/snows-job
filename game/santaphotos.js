import * as THREE from 'three';
import { tex } from './townkit.js';

// Framed holiday snapshots of Santa posing in front of famous places around the world, painted on canvases.

const W = 256, H = 192;
// Every snapshot is taken at night: a deep starry sky with a moon.
const sky = (g) => {
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#060a22'); gr.addColorStop(0.7, '#1c2654'); gr.addColorStop(1, '#2e3a6e'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) { g.globalAlpha = 0.5 + rnd() * 0.5; g.fillStyle = '#fff'; g.fillRect(rnd() * W, rnd() * 120, rnd() < 0.15 ? 2 : 1, rnd() < 0.15 ? 2 : 1); }
  g.globalAlpha = 1;
  g.shadowColor = '#fff6d0'; g.shadowBlur = 14; circ(g, '#fdf6dc', 28, 26, 11); g.shadowBlur = 0;
  circ(g, '#e6dcc0', 24, 23, 2.5); circ(g, '#e6dcc0', 31, 30, 1.8);
};
// Darkens everything already drawn (ground, buildings) to moonlit night.
const night = (g) => { g.globalCompositeOperation = 'multiply'; g.fillStyle = '#56619a'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; };
const glow = (g, c, b, fn) => { g.save(); g.shadowColor = c; g.shadowBlur = b; fn(); g.restore(); };
let pendingSanta = null;
const ground = (g, c, y = 150) => { g.fillStyle = c; g.fillRect(0, y, W, H - y); };
const poly = (g, c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
const circ = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };

// Santa, waving, standing at (x, footY).
function santa(g, x, y) { pendingSanta = [x, y]; }
function drawSanta(g, x, y) {
  g.lineWidth = 2; g.strokeStyle = '#1a1a1a';
  g.fillStyle = '#c4242c'; g.beginPath(); g.ellipse(x, y - 30, 20, 28, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = '#111'; g.fillRect(x - 20, y - 30, 40, 6); g.fillStyle = '#e8b21c'; g.fillRect(x - 5, y - 31, 10, 8);
  g.fillStyle = '#111'; g.fillRect(x - 14, y - 6, 11, 6); g.fillRect(x + 3, y - 6, 11, 6);
  // waving arm
  g.strokeStyle = '#c4242c'; g.lineWidth = 8; g.beginPath(); g.moveTo(x + 16, y - 44); g.lineTo(x + 30, y - 66); g.stroke();
  circ(g, '#f1ede2', x + 31, y - 69, 5);
  g.strokeStyle = '#c4242c'; g.beginPath(); g.moveTo(x - 16, y - 44); g.lineTo(x - 24, y - 22); g.stroke();
  circ(g, '#f2c8a8', x, y - 64, 12);
  g.fillStyle = '#f1ede2'; g.beginPath(); g.moveTo(x - 13, y - 62); g.quadraticCurveTo(x, y - 30, x + 13, y - 62); g.fill();
  circ(g, '#1a1a1a', x - 4, y - 67, 1.6); circ(g, '#1a1a1a', x + 4, y - 67, 1.6); circ(g, '#e07a6a', x, y - 62, 2.5);
  poly(g, '#c4242c', [[x - 13, y - 72], [x + 13, y - 72], [x + 20, y - 92]]);
  g.fillStyle = '#f1ede2'; g.fillRect(x - 14, y - 75, 28, 6); circ(g, '#f1ede2', x + 21, y - 92, 4);
}

const scenes = [
  (g) => { // Eiffel Tower, lit up gold at night
    sky(g); ground(g, '#4f7a3a', 152);
    g.fillStyle = '#c9b48a'; g.fillRect(0, 158, W, 6); // gravel path
    santa(g, 80, 170);
    return () => {
      const cx = 192, w = (y) => 1.5 + 42 * Math.pow((y - 14) / 138, 2.3);
      const gold = '#f7c44c';
      glow(g, '#ffb22e', 10, () => {
        g.strokeStyle = gold; g.lineCap = 'round';
        // outer edges, curving in to the top
        for (const sd of [-1, 1]) { g.lineWidth = 3; g.beginPath(); for (let y = 14; y <= 152; y += 2) { const x = cx + sd * w(y); y === 14 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); }
        // criss-cross iron lattice; below the first floor only inside the four legs
        g.lineWidth = 1;
        for (let y = 16; y < 152; y += 6) {
          const a = w(y), b = w(y + 6);
          if (y < 100) { g.beginPath(); g.moveTo(cx - a, y); g.lineTo(cx + b, y + 6); g.moveTo(cx + a, y); g.lineTo(cx - b, y + 6); g.stroke(); }
          else for (const sd of [-1, 1]) {
            const la = 7 + (y - 100) * 0.12, lb = 7 + (y + 6 - 100) * 0.12;
            g.beginPath(); g.moveTo(cx + sd * a, y); g.lineTo(cx + sd * (b - lb), y + 6); g.moveTo(cx + sd * (a - la), y); g.lineTo(cx + sd * b, y + 6); g.stroke();
            g.beginPath(); g.moveTo(cx + sd * (a - la), y); g.lineTo(cx + sd * (b - lb), y + 6); g.stroke();
          }
        }
        // the big arch between the legs
        g.lineWidth = 2.5; g.beginPath(); g.ellipse(cx, 152, w(152) - 13, 40, 0, Math.PI, 0); g.stroke();
        // platforms with railings
        for (const [y, ex] of [[100, 5], [62, 3], [26, 2]]) { g.fillStyle = gold; g.fillRect(cx - w(y) - ex, y - 2, (w(y) + ex) * 2, 4); g.fillStyle = '#7a4a10'; for (let x = cx - w(y) - ex + 2; x < cx + w(y) + ex; x += 4) g.fillRect(x, y - 1, 1, 2); }
        // spire and beacon
        g.lineWidth = 2; g.beginPath(); g.moveTo(cx, 14); g.lineTo(cx, 3); g.stroke();
      });
      glow(g, '#fff', 12, () => circ(g, '#fffbe8', cx, 4, 2.5));
      g.globalAlpha = 0.25; g.strokeStyle = '#fff3c8'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, 4); g.lineTo(cx - 80, 0); g.moveTo(cx, 4); g.lineTo(cx + 70, -6); g.stroke(); g.globalAlpha = 1;
    };
  },
  (g) => { // Pyramids
    sky(g, '#f2b46a', '#fbe3b0'); ground(g, '#e2c07a', 140);
    poly(g, '#d2a456', [[120, 140], [180, 60], [240, 140]]); poly(g, '#b8893f', [[180, 60], [240, 140], [205, 140]]);
    poly(g, '#d9ad62', [[200, 140], [235, 95], [270, 140]]);
    santa(g, 70, 170);
  },
  (g) => { // Big Ben
    sky(g, '#9db6cc', '#e4ecf2'); ground(g, '#7a8a6a', 160);
    g.fillStyle = '#c9a66b'; g.fillRect(170, 50, 36, 115);
    g.fillStyle = '#b08850'; for (let y = 60; y < 160; y += 14) g.fillRect(172, y, 32, 3);
    circ(g, '#f6f0dc', 188, 70, 12); g.strokeStyle = '#222'; g.lineWidth = 2; g.beginPath(); g.moveTo(188, 70); g.lineTo(188, 61); g.moveTo(188, 70); g.lineTo(195, 72); g.stroke();
    poly(g, '#3e4a56', [[166, 50], [210, 50], [188, 8]]);
    santa(g, 80, 172);
  },
  (g) => { // Leaning tower
    sky(g, '#86bde8', '#e2f0fa'); ground(g, '#78ad54');
    g.save(); g.translate(190, 152); g.rotate(0.18);
    g.fillStyle = '#f4f0e4'; g.fillRect(-20, -125, 40, 125);
    g.fillStyle = '#c8c2b0'; for (let y = -120; y < 0; y += 16) { g.fillRect(-20, y, 40, 3); for (let x = -16; x < 20; x += 8) g.fillRect(x, y + 5, 3, 8); }
    g.restore();
    santa(g, 78, 170);
  },
  (g) => { // Taj Mahal
    sky(g, '#f4c9a8', '#fdeedd'); ground(g, '#8fc07a', 152);
    g.fillStyle = '#7fb4d8'; g.fillRect(150, 152, 50, 40);
    g.fillStyle = '#f7f3ea'; g.fillRect(130, 95, 90, 57);
    circ(g, '#f7f3ea', 175, 92, 26); poly(g, '#f7f3ea', [[170, 68], [180, 68], [175, 52]]);
    g.fillStyle = '#d8d0c0'; g.beginPath(); g.ellipse(175, 125, 12, 22, 0, Math.PI, 0); g.fill(); g.fillRect(163, 125, 24, 27);
    for (const x of [118, 232]) { g.fillStyle = '#f7f3ea'; g.fillRect(x - 4, 70, 8, 82); circ(g, '#f7f3ea', x, 68, 6); }
    santa(g, 60, 176);
  },
  (g) => { // Statue of Liberty, seen from the island's waterfront path
    sky(g);
    g.fillStyle = '#3a5f8a'; g.fillRect(0, 128, W, 30); // harbour behind
    g.fillStyle = '#2a3a4a'; for (let x = 0; x < 120; x += 9) g.fillRect(x, 120 - (x * 7) % 11, 7, 10 + (x * 7) % 11); // distant city
    poly(g, '#5a8a48', [[140, 132], [250, 132], [256, 158], [130, 158]]); // the island
    g.fillStyle = '#8a8070'; g.fillRect(170, 104, 44, 30); g.fillStyle = '#7a7060'; g.fillRect(164, 126, 56, 8);
    poly(g, '#6fb5a0', [[176, 104], [208, 104], [200, 54], [184, 54]]);
    circ(g, '#6fb5a0', 192, 46, 9); for (let i = -2; i <= 2; i++) poly(g, '#6fb5a0', [[188 + i * 3, 40], [196 + i * 3, 40], [192 + i * 6, 28]]);
    g.fillStyle = '#6fb5a0'; g.fillRect(200, 20, 6, 40);
    // stone promenade Santa stands on, with a railing along the water
    g.fillStyle = '#8c8a80'; g.fillRect(0, 158, W, 34);
    g.fillStyle = '#76746a'; for (let x = 0; x < W; x += 22) g.fillRect(x, 158, 1, 34); g.fillRect(0, 172, W, 1);
    g.fillStyle = '#3a3a3a'; g.fillRect(0, 150, W, 2); for (let x = 4; x < W; x += 14) g.fillRect(x, 150, 2, 9);
    santa(g, 80, 180);
    return () => {
      glow(g, '#ffcc40', 14, () => circ(g, '#ffd860', 203, 16, 6)); // lit torch
      glow(g, '#ffd27a', 6, () => { g.fillStyle = '#ffe29a'; for (const x of [178, 188, 198]) g.fillRect(x, 110, 4, 6); });
      g.globalAlpha = 0.35; g.fillStyle = '#ffd860'; for (let y = 130; y < 150; y += 4) g.fillRect(196 + Math.sin(y) * 4, y, 14, 1); g.globalAlpha = 1; // reflection
    };
  },
  (g) => { // Great Wall
    sky(g, '#a6cbe8', '#eef6fb');
    poly(g, '#5f8f4a', [[0, 120], [60, 80], [120, 110], [180, 70], [256, 100], [256, 192], [0, 192]]);
    g.strokeStyle = '#9a9488'; g.lineWidth = 10; g.beginPath(); g.moveTo(0, 130); g.lineTo(60, 92); g.lineTo(120, 120); g.lineTo(180, 82); g.lineTo(256, 108); g.stroke();
    for (const [x, y] of [[60, 92], [180, 82]]) { g.fillStyle = '#8a8478'; g.fillRect(x - 8, y - 18, 16, 20); }
    santa(g, 110, 180);
  },
  (g) => { // Opera house by the harbour
    sky(g, '#6fb0e8', '#cfe8fa'); g.fillStyle = '#2f6fa8'; g.fillRect(0, 128, W, 64);
    g.fillStyle = '#d8cfb8'; g.fillRect(130, 120, 120, 10);
    for (const [x, s] of [[145, 38], [175, 46], [205, 40], [230, 30]]) poly(g, '#f6f4ee', [[x - s / 2, 122], [x + s / 2, 122], [x + s / 2 - 6, 122 - s * 1.2]]);
    g.fillStyle = '#c8b890'; g.fillRect(0, 150, 110, 42);
    santa(g, 60, 178);
  },
  (g) => { // Colosseum, floodlit
    sky(g); ground(g, '#8a7f6a', 156);
    g.fillStyle = '#c9a878'; g.beginPath(); g.moveTo(110, 156); g.lineTo(110, 70); g.quadraticCurveTo(180, 52, 250, 60); g.lineTo(250, 156); g.fill();
    poly(g, '#0b1028', [[200, 54], [250, 58], [250, 100], [228, 92]]); // the broken top edge
    santa(g, 60, 178);
    return () => {
      for (let r = 0; r < 3; r++) for (let x = 116; x < 248; x += 14) {
        if (r === 0 && x > 200) continue;
        glow(g, '#ffb040', 6, () => { g.fillStyle = '#ffcf70'; g.beginPath(); g.ellipse(x + 5, 140 - r * 26, 4, 8, 0, Math.PI, 0); g.fill(); g.fillRect(x + 1, 140 - r * 26, 8, 8); });
      }
    };
  },
  (g) => { // Mount Fuji under a full moon
    sky(g); ground(g, '#2f4a2c', 160);
    poly(g, '#4a5a80', [[40, 160], [150, 50], [176, 50], [256, 150], [256, 160]]);
    poly(g, '#eef2fa', [[132, 68], [150, 50], [176, 50], [196, 72], [184, 68], [174, 76], [162, 66], [150, 76]]);
    g.fillStyle = '#1e3a64'; g.fillRect(0, 150, W, 12); // lake
    for (const x of [214, 236]) { poly(g, '#1d3a22', [[x - 10, 160], [x + 10, 160], [x, 120]]); }
    santa(g, 70, 182);
    return () => { g.globalAlpha = 0.5; g.fillStyle = '#ffe9b0'; for (const x of [60, 90, 120]) g.fillRect(x, 152, 3, 2); g.globalAlpha = 1; };
  },
  (g) => { // Golden Gate Bridge, lights strung along the cables
    sky(g); g.fillStyle = '#1f3d66'; g.fillRect(0, 130, W, 62);
    g.fillStyle = '#4a6a3a'; g.fillRect(0, 160, 120, 32); // grassy lookout
    santa(g, 60, 180);
    return () => {
      g.fillStyle = '#c0442c'; for (const x of [150, 236]) { g.fillRect(x - 5, 30, 10, 105); g.fillRect(x - 7, 50, 14, 4); g.fillRect(x - 7, 80, 14, 4); }
      g.fillRect(90, 110, 166, 5);
      glow(g, '#ffd27a', 5, () => {
        g.strokeStyle = '#ffd27a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(90, 60); g.quadraticCurveTo(120, 108, 150, 32); g.quadraticCurveTo(193, 112, 236, 32); g.quadraticCurveTo(250, 70, 256, 80); g.stroke();
        g.fillStyle = '#fff0b8'; for (let x = 92; x < 256; x += 8) g.fillRect(x, 108, 2, 2);
      });
    };
  },
  (g) => { // Stonehenge under the stars
    sky(g); ground(g, '#3c5a34', 140);
    const stone = (x, h) => { g.fillStyle = '#8a8a86'; g.fillRect(x, 140 - h, 14, h); g.fillStyle = '#6e6e6a'; g.fillRect(x + 10, 140 - h, 4, h); };
    for (const [x, h] of [[130, 46], [150, 46], [176, 50], [196, 50], [222, 42], [240, 30]]) stone(x, h);
    g.fillStyle = '#7c7c78'; g.fillRect(128, 90, 38, 9); g.fillRect(174, 86, 38, 9);
    santa(g, 70, 178);
    return () => {};
  },
];

// Scene, then moonlit darkening, then anything that glows, then Santa lit by the camera flash.
const shoot = (draw) => (g) => {
  pendingSanta = null;
  const lights = draw(g);
  night(g);
  if (lights) lights();
  if (pendingSanta) drawSanta(g, ...pendingSanta);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = '#c4c8e0'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
};
export const PHOTO_MATS = Object.fromEntries(scenes.map((draw, i) => [`photo${i}`, new THREE.MeshStandardMaterial({ map: tex(W, H, shoot(draw)), roughness: 0.6 })]));

// spots: [x, y, z, ry] with the picture's front facing local +z after turning by ry.
export function hangPhotos(add, spots) {
  const frame = { wob: 0.01, inkT: 0.02 };
  spots.forEach(([x, y, z, ry], i) => {
    const c = Math.cos(ry), s = Math.sin(ry), off = (d) => [x + s * d, y, z + c * d];
    add('swoodD', new THREE.BoxGeometry(3.3, 2.5, 0.12), off(0.06), [0, ry, 0], frame);
    add('gold', new THREE.BoxGeometry(3.0, 2.2, 0.05), off(0.14), [0, ry, 0], { wob: 0, ink: false });
    add(`photo${i % scenes.length}`, new THREE.PlaneGeometry(2.7, 1.95), off(0.17), [0, ry, 0], { wob: 0, ink: false, uv: false });
    add('gold', new THREE.TorusGeometry(0.15, 0.025, 4, 10, Math.PI), [x, y + 1.25, z], [0, ry, 0], { wob: 0, ink: false }); // hanging hook
  });
}
