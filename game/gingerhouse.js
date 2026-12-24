import { drawHammer } from './hammer.js';
import { createRoomPresents, makeCane, makeHammerItem } from './giftchest.js';
import * as THREE from 'three';
import { PointLight } from './gfx.js';
import { playDoor } from './sound.js';
import { bake } from './bake.js';
import { createGingerFolk } from './gingerfolk.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { wobble, tex, mat, worldUV } from './townkit.js';

// A giant gingerbread house out by the east glass. Thick baked walls with real arched windows cut
// through them (glowing sugar glass, piped icing frames, chocolate shutters, candy dots), a steep roof of
// pastel wafer shingles under dripping icing, a gumdrop ridge, a gingerbread-pillared porch over a chocolate
// door that really opens (E), and a cosy furnished room inside under a flat beamed ceiling.
// Outside: gumdrops everywhere, gumdrop trees, jelly beans in the snow and a sugar-cookie path.
// Its front (local +z) faces the middle of the globe.
export const GINGER_HOUSE = { x: 86, z: -4, flat: 19 };
const W = 22, D = 18, WH = 8, T = 0.5, PEAK = 15.3, B = 0.06; // B: base of the walls
const F = 0.16;                                                  // top of the indoor floor
const DW = 2.4, DH = 3.9;                                          // doorway
const EX = W / 2 + 1, EY = WH - (PEAK - WH) * (EX - W / 2) / (W / 2); // roof eave point (roof underside meets wall tops)

let sd = 77;
const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);

// Draw something at (x, y) and its wrapped copies, so textures tile without seams.
const wrapped = (w, h, x, y, f) => { for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) f(x + ox, y + oy); };
const gingerTex = () => tex(256, 256, (g, w, h) => {
  g.fillStyle = '#a8612d'; g.fillRect(0, 0, w, h);
  // Very gentle bake variation, so it reads as one smooth cookie rather than spots.
  for (let i = 0; i < 40; i++) {
    const x = rnd() * w, y = rnd() * h, r = 40 + rnd() * 60, dark = rnd() < 0.5;
    wrapped(w, h, x, y, (px, py) => {
      const gr = g.createRadialGradient(px, py, 0, px, py, r);
      gr.addColorStop(0, dark ? 'rgba(120,62,24,0.1)' : 'rgba(205,135,75,0.1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }
  // Fine crumb grain over everything.
  const img = g.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 14; d[i] += n; d[i + 1] += n * 0.8; d[i + 2] += n * 0.6; }
  g.putImageData(img, 0, 0);
  // A handful of tiny baked pores.
  for (let i = 0; i < 26; i++) {
    const x = rnd() * w, y = rnd() * h;
    wrapped(w, h, x, y, (px, py) => { g.fillStyle = 'rgba(95,48,18,0.35)'; g.beginPath(); g.ellipse(px, py, 1.4, 1, rnd() * 3, 0, 7); g.fill(); });
  }
});
const chocTex = () => tex(128, 256, (g, w, h) => {
  g.fillStyle = '#3e2012'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) {
    const x = 8 + i * 60, y = 8 + j * 62;
    g.fillStyle = '#5a3020'; g.fillRect(x, y, 52, 54);
    g.fillStyle = 'rgba(255,220,190,0.14)'; g.fillRect(x, y, 52, 6); g.fillRect(x, y, 6, 54);
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x, y + 48, 52, 6); g.fillRect(x + 46, y, 6, 54);
  }
});
const floorTex = () => tex(256, 256, (g, w) => {
  const s = w / 2;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const x = i * s, y = j * s;
    g.fillStyle = (i + j) % 2 ? '#c98c4e' : '#d39857'; g.fillRect(x, y, s, s);
    g.fillStyle = 'rgba(255,230,190,0.22)'; g.fillRect(x + 4, y + 4, s - 8, 5); g.fillRect(x + 4, y + 4, 5, s - 8);
    g.fillStyle = 'rgba(90,45,15,0.25)'; g.fillRect(x + 4, y + s - 9, s - 8, 5); g.fillRect(x + s - 9, y + 4, 5, s - 8);
    // Perforation line down the middle and neat rows of docking holes.
    g.fillStyle = 'rgba(110,58,22,0.55)';
    for (let k = 10; k < s - 8; k += 9) g.fillRect(x + s / 2 - 1, y + k, 2, 4);
    for (const fx of [0.25, 0.75]) for (const fy of [0.25, 0.5, 0.75]) { g.beginPath(); g.arc(x + s * fx, y + s * fy, 2.2, 0, 7); g.fill(); }
    g.strokeStyle = '#6b3a18'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, s - 3, s - 3);
  }
});
// A braided rag rug: rings of red, cream and green.
const rugTex = () => tex(256, 256, (g, w) => {
  const cols = ['#b3242c', '#f3e6cc', '#2f6e3a', '#f3e6cc', '#d9a441'];
  for (let r = w / 2, k = 0; r > 0; r -= 9, k++) {
    g.fillStyle = cols[k % cols.length]; g.beginPath(); g.arc(w / 2, w / 2, r, 0, 7); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 1.5;
    for (let a = 0; a < Math.PI * 2; a += 0.12 * 120 / Math.max(r, 20)) { g.beginPath(); g.moveTo(w / 2 + Math.cos(a) * r, w / 2 + Math.sin(a) * r); g.lineTo(w / 2 + Math.cos(a + 0.05) * (r - 8), w / 2 + Math.sin(a + 0.05) * (r - 8)); g.stroke(); }
  }
});
// A framed cookie portrait.
const pictureTex = (bg) => tex(128, 160, (g, w, h) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = '#a8612d'; g.strokeStyle = '#2a160a'; g.lineWidth = 3;
  const man = () => { g.beginPath(); g.arc(64, 48, 20, 0, 7); g.moveTo(40, 72); g.roundRect(36, 66, 56, 52, 18); g.fill(); g.stroke(); };
  man();
  g.lineCap = 'round'; g.lineWidth = 10; g.strokeStyle = '#a8612d';
  for (const [a, b, c, d] of [[40, 80, 22, 98], [88, 80, 106, 98], [52, 114, 44, 140], [76, 114, 84, 140]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
  g.fillStyle = '#111'; for (const x of [57, 71]) { g.beginPath(); g.arc(x, 46, 2.6, 0, 7); g.fill(); }
  g.fillStyle = '#e0303a'; for (const y of [82, 96]) { g.beginPath(); g.arc(64, y, 4, 0, 7); g.fill(); }
  g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.arc(64, 52, 8, 0.3, Math.PI - 0.3); g.stroke();
});
// Sugar crust for the gumdrops: white, tinted by each material's colour, with sparkly crystals.
const sugarTex = () => tex(128, 128, (g, w, h) => {
  g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) {
    g.fillStyle = rnd() < 0.6 ? 'rgba(255,255,255,0.9)' : 'rgba(150,150,150,0.5)';
    g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
  }
}, [3, 2]);
// Golden sugar cookie with rainbow sprinkles (for the path).
const cookieTex = () => tex(128, 128, (g, w) => {
  g.fillStyle = '#e2b066'; g.fillRect(0, 0, w, w);
  const gr = g.createRadialGradient(w / 2, w / 2, w * 0.2, w / 2, w / 2, w * 0.5);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(150,85,30,0.45)'); g.fillStyle = gr; g.fillRect(0, 0, w, w);
  const cols = ['#e0303a', '#37b24d', '#f4c430', '#7b4bd6', '#3aa0e0', '#ff7ab0'];
  g.lineCap = 'round'; g.lineWidth = 3;
  for (let i = 0; i < 40; i++) {
    const a = rnd() * 7, r = rnd() * w * 0.36, x = w / 2 + Math.cos(a) * r, y = w / 2 + Math.sin(a) * r, b = rnd() * 7;
    g.strokeStyle = cols[i % cols.length]; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * 6, y + Math.sin(b) * 6); g.stroke();
  }
});

// A gumdrop: flat bottom, slight flare, soft dome. About 1 wide and 0.9 tall at scale 1.
let gumGeoCache = null;
const gumGeo = () => gumGeoCache || (gumGeoCache = new THREE.LatheGeometry(
  [[0, 0], [0.47, 0], [0.5, 0.04], [0.49, 0.2], [0.45, 0.42], [0.38, 0.6], [0.28, 0.75], [0.15, 0.85], [0, 0.88]].map(([x, y]) => new THREE.Vector2(x, y)), 18));

// A sheet of poured icing: a soft band whose lower edge runs into drips of uneven length and width, each
// fattening into a rounded bead, all one puffy piece. Top edge at y = 0, centred on x, back face at z = 0.
function dripSheet(len, h, maxL, gap = 0.3) {
  const drips = [];
  for (let u = 0.08 + rnd() * gap * 0.6; u < len - 0.06; u += gap * (0.55 + rnd() * 1.1))
    drips.push([u, 0.045 + rnd() * 0.05, (0.15 + rnd() * rnd() * 0.85 + (rnd() < 0.3 ? 0.25 : 0)) * maxL]);
  const sh = new THREE.Shape(), N = Math.ceil(len / 0.025), ph = rnd() * 9;
  sh.moveTo(0, 0);
  for (let i = 0; i <= N; i++) {
    const u = i / N * len;
    let y = -h * (1 + 0.25 * Math.sin(u * 7 + ph) + 0.12 * Math.sin(u * 19 + ph * 2));
    for (const [c, w, L] of drips) {
      const t = (u - c) / w;
      if (Math.abs(t) < 1) y -= L * Math.pow(1 - t * t, 0.42);
      if (Math.abs(t) < 2.2) y -= 0.035 * (1 - Math.abs(t) / 2.2) ** 2; // the band swells into each drip
    }
    sh.lineTo(u, y);
  }
  sh.lineTo(len, 0); sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.015, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.028, bevelSegments: 2, curveSegments: 4 });
  return wobble(geo.translate(-len / 2, 0, 0.035), 0.012, ph);
}

// Arch outline (straight sides, round top) into a Shape/Path.
const archPath = (p, x, y0, w, h) => {
  p.moveTo(x - w / 2, y0); p.lineTo(x + w / 2, y0); p.lineTo(x + w / 2, y0 + h - w / 2);
  p.absarc(x, y0 + h - w / 2, w / 2, 0, Math.PI, false); p.lineTo(x - w / 2, y0);
  return p;
};
// A wall slab (local x along it, z through it), optionally with a gable, the doorway and window holes.
// g grows it outwards (and the holes inwards) for its ink shell.
function wallGeo(len, gable, door, wins, circle, g = 0) {
  const hw = len / 2 + g, sh = new THREE.Shape();
  sh.moveTo(-hw, 0);
  if (door) { const d = DW / 2 - g, sp = DH - DW / 2; sh.lineTo(-d, 0); sh.lineTo(-d, sp); sh.absarc(0, sp, d, Math.PI, 0, true); sh.lineTo(d, 0); }
  sh.lineTo(hw, 0); sh.lineTo(hw, WH + g);
  if (gable) sh.lineTo(0, PEAK + g * 1.6);
  sh.lineTo(-hw, WH + g); sh.closePath();
  for (const [x, y0, w, h] of wins) sh.holes.push(archPath(new THREE.Path(), x, y0 + g, w - 2 * g, h - 2 * g));
  if (circle) { const p = new THREE.Path(); p.absarc(circle[0], circle[1], circle[2] - g, 0, Math.PI * 2, false); sh.holes.push(p); }
  const geo = new THREE.ExtrudeGeometry(sh, { depth: T + 2 * g, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -(T + 2 * g) / 2);
  return worldUV(geo, 2.6);
}

export function createGingerHouse(scene, heightAt, saved = {}) {
  const { x: HX, z: HZ } = GINGER_HOUSE;
  const root = new THREE.Group();
  const ry = Math.atan2(-HX, -HZ);
  root.position.set(HX, heightAt(HX, HZ) - 0.02, HZ);
  root.rotation.y = ry;
  scene.add(root);

  const ink = new THREE.MeshBasicMaterial({ color: 0x1a120c, side: THREE.BackSide });
  const sugar = sugarTex();
  const M = {
    ginger: mat(0xffffff, { map: gingerTex(), roughness: 0.95 }),
    icing: mat(0xfbf8f4, { roughness: 0.55 }),
    choc: mat(0xffffff, { map: chocTex(), roughness: 0.6 }),
    chocPlain: mat(0x4a2716, { roughness: 0.6 }),
    floor: mat(0xffffff, { map: floorTex(), roughness: 0.5 }),
    cookie: mat(0xffffff, { map: cookieTex(), roughness: 0.8 }),
    glass: mat(0xffc65a, { emissive: 0xffa630, emissiveIntensity: 0.85, roughness: 0.3, side: THREE.DoubleSide }),
    green: mat(0x2f7a3a, { roughness: 0.8 }),
    red: mat(0xd61f2c, { roughness: 0.4 }),
    pretzel: mat(0x8a4a1c, { roughness: 0.7 }),
    dark: mat(0x1a0e08, { roughness: 1 }),
    fire: mat(0xff8a2a, { emissive: 0xff6010, emissiveIntensity: 1.6 }),
    pink: mat(0xf4a6c4, { roughness: 0.9 }),
    gold: mat(0xe0b040, { roughness: 0.3, metalness: 0.6 }),
  };
  const CANDY = [0xf28bb5, 0x8fe0c0, 0xfff1a8, 0xc6a8ef, 0xff9b6a, 0x9fd0ff].map((c) => mat(c, { roughness: 0.45 }));
  const GUM = [0xe0303a, 0x37b24d, 0xf4c430, 0x7b4bd6, 0xff7a1a, 0x3aa0e0, 0xff7ab0].map((c) => mat(c, { map: sugar, roughness: 0.6 }));
  const gumMat = () => GUM[(rnd() * GUM.length) | 0];

  // Place a mesh; give it an ink shell grown evenly by t around its own bounding box.
  const add = (geo, m, x, y, z, o = {}) => {
    const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z);
    if (o.rot) mesh.rotation.set(...o.rot); if (o.scale) mesh.scale.set(...o.scale);
    (o.parent || root).add(mesh);
    const t = o.ink === undefined ? 0.05 : o.ink;
    if (t) {
      if (!geo.boundingBox) geo.computeBoundingBox();
      const b = geo.boundingBox, s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
      const sc = mesh.scale, k = (v, f) => (v * f + 2 * t) / Math.max(v * f, 0.001);
      const kx = k(s.x, sc.x), kyy = k(s.y, sc.y), kz = k(s.z, sc.z);
      const sh = new THREE.Mesh(geo, ink); sh.scale.set(kx, kyy, kz);
      sh.position.set(c.x * (1 - kx), c.y * (1 - kyy), c.z * (1 - kz));
      mesh.add(sh);
    }
    return mesh;
  };
  const gum = (x, y, z, s, o = {}) => add(gumGeo(), o.m || gumMat(), x, y, z, { scale: [s, s * (o.tall || 1), s], parent: o.parent, ink: 0.02 + s * 0.02 });
  const circles = []; // solid round things in local space [x, z, r]
  const rects = [];   // solid boxes in local space [x0, x1, z0, z1]
  const group = (x, y, z, ryG) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ryG; root.add(g); return g; };
  const tube = (pts, r, closed, segs = 64) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, 'centripetal'), segs, r, 7, closed);

  // Several shapes of icing merged into one piece with one outline: a top layer and the drips running off it.
  // parts: [geometry, position, rotation?, scale?]
  const frostPiece = (parent, m, parts, inkT = 0.015) => add(mergeGeometries(parts.map(([geo, pos, rot, scl]) => {
    const o = new THREE.Object3D(); o.position.set(...pos); if (rot) o.rotation.set(...rot); if (scl) o.scale.set(...scl); o.updateMatrix();
    const gg = (geo.index ? geo.toNonIndexed() : geo).applyMatrix4(o.matrix);
    for (const k of Object.keys(gg.attributes)) if (!['position', 'normal', 'uv'].includes(k)) gg.deleteAttribute(k);
    return gg;
  })), m, 0, 0, 0, { parent, ink: inkT });

  // ---- Icing foundation ----
  add(wobble(new THREE.BoxGeometry(W + 1.4, 0.2, D + 1.4, 10, 1, 10), 0.05, 3), M.icing, 0, B - 0.1, 0, { ink: 0.04 });

  // ---- Walls with real window holes, each with its own decorations ----
  const winDeco = (g, x, y0, w, h) => {
    add(new THREE.ShapeGeometry(archPath(new THREE.Shape(), x, y0, w, h), 10), M.glass, 0, 0, 0, { parent: g, ink: false });
    // Icing mullions, seen from both sides.
    add(new THREE.BoxGeometry(0.12, h - 0.05, 0.2), M.icing, x, y0 + h / 2 - 0.03, 0, { parent: g, ink: 0.02 });
    add(new THREE.BoxGeometry(w, 0.12, 0.2), M.icing, x, y0 + (h - w / 2) * 0.62, 0, { parent: g, ink: 0.02 });
    // Piped icing frame round the opening on both faces.
    const pts = archPath(new THREE.Path(), x, y0, w + 0.12, h + 0.06).getPoints(10).map((p) => new THREE.Vector3(p.x, p.y, 0));
    pts.pop();
    for (const f of [1, -1]) add(tube(pts, 0.13, true), M.icing, 0, 0, f * (T / 2 + 0.04), { parent: g, ink: 0.025 });
    // Iced sill with drips outside, a cookie ledge inside.
    frostPiece(g, M.icing, [[wobble(new THREE.BoxGeometry(w + 0.8, 0.22, 0.55, 4, 1, 2), 0.03, x + y0), [x, y0 - 0.12, T / 2 + 0.22]],
      [dripSheet(w + 0.7, 0.05, 0.4, 0.28), [x, y0 - 0.04, T / 2 + 0.46]]], 0.02);
    add(new THREE.BoxGeometry(w + 0.4, 0.14, 0.32), M.ginger, x, y0 - 0.08, -(T / 2 + 0.14), { parent: g, ink: 0.02 });
    // A rainbow of candy dots round the arch.
    const cy = y0 + h - w / 2, r = w / 2 + 0.42;
    for (let k = 0; k <= 8; k++) {
      const a = k / 8 * Math.PI;
      add(new THREE.SphereGeometry(0.11, 10, 8), GUM[k % GUM.length], x + Math.cos(a) * r, cy + Math.sin(a) * r, T / 2 + 0.06, { parent: g, ink: 0.015 });
    }
    // Chocolate-bar shutters with raised slats.
    const sw = w * 0.42;
    for (const s of [1, -1]) {
      const sx = x + s * (w / 2 + sw / 2 + 0.3), sy = y0 + h / 2 - 0.1;
      add(new THREE.BoxGeometry(sw, h - 0.1, 0.12), M.choc, sx, sy, T / 2 + 0.08, { parent: g, ink: 0.025 });
      for (let k = 0; k < 6; k++) add(new THREE.BoxGeometry(sw - 0.16, 0.06, 0.06), M.chocPlain, sx, y0 + 0.35 + k * (h - 0.8) / 5, T / 2 + 0.16, { parent: g, ink: false });
    }
  };
  const roundDeco = (g, x, y, r) => {
    add(new THREE.CircleGeometry(r, 28), M.glass, x, y, 0, { parent: g, ink: false });
    add(new THREE.BoxGeometry(r * 2, 0.12, 0.2), M.icing, x, y, 0, { parent: g, ink: 0.02 });
    add(new THREE.BoxGeometry(0.12, r * 2, 0.2), M.icing, x, y, 0, { parent: g, ink: 0.02 });
    for (const f of [1, -1]) add(new THREE.TorusGeometry(r + 0.06, 0.15, 8, 32), M.icing, x, y, f * (T / 2 + 0.04), { parent: g, ink: 0.025 });
    for (let k = 0; k < 14; k++) {
      const a = k / 14 * Math.PI * 2;
      add(new THREE.SphereGeometry(0.11, 10, 8), GUM[k % GUM.length], x + Math.cos(a) * (r + 0.45), y + Math.sin(a) * (r + 0.45), T / 2 + 0.06, { parent: g, ink: 0.015 });
    }
  };
  const wall = (len, gable, door, wins, circle, x, z, ryW) => {
    const g = group(x, 0, z, ryW); g.userData.straight = true;
    add(wallGeo(len, gable, door, wins, circle), M.ginger, 0, 0, 0, { parent: g, ink: false });
    add(wallGeo(len, gable, door, wins, circle, 0.06), ink, 0, 0, 0, { parent: g, ink: false });
    for (const wv of wins) winDeco(g, ...wv);
    if (circle) roundDeco(g, ...circle);
    return g;
  };
  const SIDE = D - 2 * T;
  const front = wall(W, true, true, [[-6.3, 2.3, 2.2, 3.7], [6.3, 2.3, 2.2, 3.7]], [0, 10.9, 1.3], 0, D / 2 - T / 2, 0);
  wall(W, true, false, [[-6.5, 2.3, 2.2, 3.7], [6.5, 2.3, 2.2, 3.7]], [0, 10.9, 1.3], 0, -(D / 2 - T / 2), Math.PI);
  for (const s of [1, -1]) wall(SIDE, false, false, [[-5, 2.3, 2, 3.5], [0, 2.3, 2, 3.5], [5, 2.3, 2, 3.5]], null, s * (W / 2 - T / 2), 0, s * Math.PI / 2);
  rects.push([-W / 2 - 0.75, -DW / 2, D / 2 - T, D / 2 + 0.75], [DW / 2, W / 2 + 0.75, D / 2 - T, D / 2 + 0.75],
    [-W / 2 - 0.75, W / 2 + 0.75, -D / 2 - 0.75, -D / 2 + T], [-W / 2 - 0.75, -W / 2 + T, -D / 2, D / 2], [W / 2 - T, W / 2 + 0.75, -D / 2, D / 2]);

  // ---- Piped icing on the walls: thick strips up the corners, swags with gumdrops under the eaves, a candy-button band and a base bead ----
  for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    add(wobble(new THREE.CapsuleGeometry(0.34, WH - 0.4, 6, 12, 24), 0.05, cx * 3 + cz), M.icing, cx * (W / 2 + 0.04), WH / 2 + 0.05, cz * (D / 2 + 0.04), { ink: 0.025 });
  }
  // Runs along the outside of each wall: [x0, z0, x1, z1, outward x, outward z]
  const runs = [[-W / 2, D / 2, W / 2, D / 2, 0, 1], [W / 2, -D / 2, -W / 2, -D / 2, 0, -1], [W / 2, D / 2, W / 2, -D / 2, 1, 0], [-W / 2, -D / 2, -W / 2, D / 2, -1, 0]];
  for (const [x0, z0, x1, z1, ox, oz] of runs) {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 1.4), rotY = Math.atan2(ox, oz);
    const at = (t, out) => [x0 + (x1 - x0) * t + ox * out, z0 + (z1 - z0) * t + oz * out];
    for (let i = 0; i < n; i++) {
      const [x, z] = at((i + 0.5) / n, 0.07);
      add(new THREE.TorusGeometry(len / n / 2, 0.09, 6, 16, Math.PI), M.icing, x, WH - 0.35, z, { rot: [0, rotY, Math.PI], ink: 0.02 });
      const [gx, gz] = at(i / n, 0.12);
      if (i) add(new THREE.SphereGeometry(0.2, 12, 8), gumMat(), gx, WH - 0.33, gz, { ink: 0.02 });
    }
    // Candy-button band at waist height, broken by the door.
    const band = [];
    for (let i = 0; i <= n * 2; i++) {
      const t = i / (n * 2), [x, z] = at(t, 0.08);
      if (oz > 0 && Math.abs(x) < DW / 2 + 0.25) continue;
      band.push([x, z]);
      add(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 12), GUM[i % GUM.length], x + ox * 0.04, 1.35, z + oz * 0.04, { rot: ox ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0], ink: 0.012 });
    }
    // Wavy piped lines above and below the buttons.
    for (const y of [1.08, 1.62]) {
      const pts = band.map(([x, z], i) => new THREE.Vector3(x, y + (i % 2 ? 0.05 : -0.05), z));
      for (let k = 0, run = []; k <= pts.length; k++) { // split where the door breaks the band
        if (k === pts.length || (run.length && pts[k].distanceTo(run[run.length - 1]) > 1.5)) {
          if (run.length > 1) add(tube(run, 0.05, false, run.length * 4), M.icing, 0, 0, 0, { ink: 0.012 });
          run = [];
        }
        if (k < pts.length) run.push(pts[k]);
      }
    }
    add(new THREE.CapsuleGeometry(0.15, len - 0.3, 3, 8), M.icing, (x0 + x1) / 2 + ox * 0.06, 0.25, (z0 + z1) / 2 + oz * 0.06, { rot: [ox ? Math.PI / 2 : 0, 0, oz ? Math.PI / 2 : 0], ink: 0.02 });
  }

  // ---- Roof: two thick slabs, candy wafer shingles, dripping icing at the eaves, ridge with gumdrops ----
  const top = PEAK, ang = Math.atan2(top - EY, EX), len = Math.hypot(EX, top - EY) + 0.25, RD = D + 2, TH = 0.4;
  const wafer = new THREE.CylinderGeometry(0.55, 0.55, 0.1, 10);
  for (const s of [1, -1]) {
    const side = new THREE.Group();
    side.position.set(s * (EX / 2 + Math.sin(ang) * TH / 2), (top + EY) / 2 + Math.cos(ang) * TH / 2, 0);
    side.rotation.z = -s * ang;
    root.add(side);
    add(worldUV(new THREE.BoxGeometry(len, TH, RD), 2.6), M.ginger, 0, 0, 0, { parent: side, ink: 0.06 });
    const rows = Math.round(len / 0.82), n = Math.round(RD / 0.95);
    for (let r = 0; r < rows; r++) {
      const u = s * (-len / 2 + 0.6 + r * (len - 1.1) / (rows - 1)), off = (r % 2) * 0.5;
      for (let i = 0; i < n; i++) {
        const z = -RD / 2 + 0.55 + (i + off) * (RD - 1.1) / (n - 0.5);
        add(wafer, CANDY[(r * 3 + i * 2 + ((rnd() * 2) | 0)) % CANDY.length], u, TH / 2 + 0.06 + r * 0.004, z, { parent: side, rot: [0, 0, s * 0.16], ink: 0.015 });
      }
    }
    side.updateMatrix();
    const eave = new THREE.Vector3(s * (len / 2), TH / 2, 0).applyMatrix4(side.matrix);
    frostPiece(root, M.icing, [[wobble(new THREE.CapsuleGeometry(0.26, RD - 0.2, 4, 10, 40), 0.04, s * 5), [eave.x, eave.y, 0], [Math.PI / 2, 0, 0]],
      [dripSheet(RD - 0.4, 0.12, 0.9, 0.42), [eave.x - s * 0.04, eave.y - 0.05, 0], [0, s * Math.PI / 2, 0]]], 0.025);
    for (const zs of [1, -1]) for (let k = 0; k <= 30; k++) {
      const t = k / 30, x = s * EX * t, y = top + (EY - top) * t + 0.48;
      add(new THREE.SphereGeometry(0.19, 10, 8), M.icing, x, y, zs * (RD / 2 + 0.02), { ink: 0.02 });
      if (k % 5 === 2) gum(x, y - 0.25, zs * (RD / 2 + 0.25), 0.32, {});
    }
  }
  add(new THREE.CapsuleGeometry(0.42, RD - 0.1, 4, 12), M.icing, 0, top + 0.25, 0, { rot: [Math.PI / 2, 0, 0], ink: 0.04 });
  for (let k = 0; k < 13; k++) gum(0, top + 0.5, -RD / 2 + 0.8 + k * (RD - 1.6) / 12, 0.75, { m: GUM[k % GUM.length] });

  // ---- Chimney: gingerbread, icing collar and drips, gumdrops on the rim ----
  {
    const cx = 2.6, cz = -6, ys = top - cx * (top - EY) / EX - 1.2;
    add(worldUV(new THREE.BoxGeometry(1.9, 4.4, 1.9), 2.6), M.ginger, cx, ys + 2.2, cz, { ink: 0.05 });
    frostPiece(root, M.icing, [[wobble(new THREE.BoxGeometry(2.3, 0.4, 2.3, 4, 1, 4), 0.05, 8), [cx, ys + 4.55, cz]],
      ...[0, 1, 2, 3].map((k) => { const a = k * Math.PI / 2; return [dripSheet(2.2, 0.05, 0.5, 0.3), [cx + Math.sin(a) * 1.12, ys + 4.42, cz + Math.cos(a) * 1.12], [0, a, 0]]; })], 0.04);
    add(new THREE.BoxGeometry(1.3, 0.1, 1.3), M.dark, cx, ys + 4.78, cz, { ink: false });
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) gum(cx + dx * 0.95, ys + 4.72, cz + dz * 0.95, 0.38, {});
    for (let k = 0; k < 3; k++) add(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 12), GUM[k + 1], cx - 0.5 + k * 0.5, ys + 3.2, cz + 0.97, { rot: [Math.PI / 2, 0, 0], ink: 0.012 });
  }

  // ---- The front door: a chocolate leaf on a hinge that swings inward ----
  const FZ = D / 2 - T / 2, leafW = DW - 0.06, leafH = DH - F - 0.04;
  const hinge = new THREE.Group(); hinge.name = 'gingerDoor';
  hinge.position.set(-DW / 2 + 0.03, F, FZ); root.add(hinge);
  {
    const sh = archPath(new THREE.Shape(), leafW / 2, 0, leafW, leafH);
    const leaf = new THREE.ExtrudeGeometry(sh, { depth: 0.22, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -0.11);
    const p = leaf.attributes.position, uv = leaf.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / leafW, p.getY(i) / leafH);
    add(leaf, M.choc, 0, 0, 0, { parent: hinge, ink: 0.03 });
    const inner = archPath(new THREE.Path(), leafW / 2, 0.18, leafW - 0.36, leafH - 0.34).getPoints(10).map((q) => new THREE.Vector3(q.x, q.y, 0));
    inner.pop();
    for (const f of [1, -1]) {
      add(tube(inner, 0.05, true), M.icing, 0, 0, f * 0.13, { parent: hinge, ink: 0.012 });
      gum(leafW - 0.3, 1.7, f * 0.13, 0.22, { parent: hinge, m: GUM[2] }).rotation.x = f * Math.PI / 2;
    }
    // Wreath with berries and a bow on the outside face.
    add(new THREE.TorusGeometry(0.42, 0.14, 8, 22), M.green, leafW / 2, 2.95, 0.2, { parent: hinge, ink: 0.025 });
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; add(new THREE.SphereGeometry(0.065, 8, 6), M.red, leafW / 2 + Math.cos(a) * 0.42, 2.95 + Math.sin(a) * 0.42, 0.33, { parent: hinge, ink: false }); }
    for (const s of [1, -1]) add(new THREE.ConeGeometry(0.14, 0.3, 8), M.red, leafW / 2 + s * 0.15, 2.53, 0.33, { parent: hinge, rot: [0, 0, s * Math.PI / 2], ink: 0.015 });
  }
  // Icing arch round the doorway, both faces.
  {
    const pts = [];
    const sp = DH - DW / 2, r = DW / 2 + 0.12;
    pts.push(new THREE.Vector3(-r, 0.15, 0));
    for (let i = 0; i <= 16; i++) { const a = Math.PI - i / 16 * Math.PI; pts.push(new THREE.Vector3(Math.cos(a) * r, sp + Math.sin(a) * r, 0)); }
    pts.push(new THREE.Vector3(r, 0.15, 0));
    for (const f of [1, -1]) add(tube(pts, 0.17, false), M.icing, 0, 0, FZ + f * (T / 2 + 0.05), { parent: undefined, ink: 0.025 });
  }
  // Iced doorstep.
  add(wobble(new THREE.BoxGeometry(DW + 1, 0.16, 1.1, 4, 1, 2), 0.04, 21), M.icing, 0, B + 0.02, D / 2 + 0.55, { ink: 0.025 });

  // ---- Porch: two stacked-candy pillars holding a little wafer-tiled roof over the door ----
  {
    const px = DW / 2 + 1.0, pz = D / 2 + 1.7, ph = 4.7;
    for (const s of [1, -1]) {
      add(worldUV(wobble(new THREE.CylinderGeometry(0.3, 0.34, ph, 14, 6), 0.02, 40 + s), 1.3), M.ginger, s * px, B + ph / 2, pz, { ink: 0.03 });
      for (const y of [1.2, 2.4, 3.6]) add(new THREE.TorusGeometry(0.33, 0.06, 6, 20), M.icing, s * px, y, pz, { rot: [Math.PI / 2, 0, 0], ink: 0.012 });
      add(new THREE.CylinderGeometry(0.42, 0.42, 0.18, 16), M.icing, s * px, ph + 0.1, pz, { ink: 0.02 });
      add(new THREE.CylinderGeometry(0.42, 0.42, 0.18, 16), M.icing, s * px, B + 0.1, pz, { ink: 0.02 });
      circles.push([s * px, pz, 0.35]);
    }
    const hw = px + 0.7, rise = 1.4, cy = ph + 0.2, L = Math.hypot(hw, rise) + 0.1, a = Math.atan2(rise, hw), depth = pz - D / 2 + 0.9;
    for (const s of [1, -1]) {
      const g = new THREE.Group(); g.position.set(s * hw / 2, cy + rise / 2 + 0.15, D / 2 + depth / 2 - 0.05); g.rotation.z = -s * a; root.add(g);
      add(worldUV(new THREE.BoxGeometry(L, 0.28, depth), 2.6), M.ginger, 0, 0, 0, { parent: g, ink: 0.04 });
      for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++)
        add(wafer, CANDY[(r + i * 2) % CANDY.length], s * (-L / 2 + 0.55 + r * (L - 1) / 3), 0.2, -depth / 2 + 0.5 + (i + (r % 2) * 0.5) * (depth - 1) / 3.5, { parent: g, rot: [0, 0, s * 0.16], scale: [0.8, 1, 0.8], ink: 0.015 });
      g.updateMatrix();
      const e = new THREE.Vector3(s * L / 2, 0.14, 0).applyMatrix4(g.matrix);
      frostPiece(root, M.icing, [[wobble(new THREE.CapsuleGeometry(0.18, depth, 4, 8, 16), 0.03, s * 7), [e.x, e.y, g.position.z], [Math.PI / 2, 0, 0]],
        [dripSheet(depth - 0.2, 0.08, 0.45, 0.32), [e.x - s * 0.03, e.y - 0.04, g.position.z], [0, s * Math.PI / 2, 0]]], 0.02);
    }
    // Icing trim along the porch's front gable, and a big gumdrop on the peak.
    const fz = D / 2 + depth - 0.05;
    add(tube([new THREE.Vector3(-hw, cy + 0.15, fz), new THREE.Vector3(0, cy + rise + 0.25, fz), new THREE.Vector3(hw, cy + 0.15, fz)], 0.16, false, 24), M.icing, 0, 0, 0, { ink: 0.02 });
    add(new THREE.CapsuleGeometry(0.22, depth, 4, 8), M.icing, 0, cy + rise + 0.35, D / 2 + depth / 2, { rot: [Math.PI / 2, 0, 0], ink: 0.02 });
    gum(0, cy + rise + 0.45, fz - 0.1, 0.6, { m: GUM[0] });
  }

  // ---- Gumdrops all round the base (gap at the porch) ----
  const ring = [];
  for (let u = -W / 2 + 0.5; u <= W / 2 - 0.3; u += 0.8) { ring.push([u, D / 2 + 0.45]); ring.push([u, -D / 2 - 0.45]); }
  for (let u = -D / 2 + 0.5; u <= D / 2 - 0.3; u += 0.8) { ring.push([W / 2 + 0.45, u]); ring.push([-W / 2 - 0.45, u]); }
  ring.forEach(([x, z], i) => {
    if (z > 0 && Math.abs(x) < DW / 2 + 1.5 && z < D / 2 + 1) return;
    gum(x, B, z, 0.55 + rnd() * 0.15, { m: GUM[i % GUM.length], tall: 1.1 });
  });

  // ---- Yard: sugar-cookie path lined with big gumdrops, gumdrop trees, candy piles and jelly beans ----
  const pathEnd = D / 2 + 13;
  for (let k = 0, z = D / 2 + 1.6; z < pathEnd; k++, z += 1.35) {
    const x = Math.sin(k * 1.3) * 0.2;
    add(new THREE.CylinderGeometry(0.6, 0.62, 0.1, 24), M.cookie, x, 0.06, z, { rot: [0, k, 0], ink: 0.025 });
    add(new THREE.TorusGeometry(0.58, 0.05, 6, 24), M.icing, x, 0.11, z, { rot: [Math.PI / 2, 0, 0], ink: false });
    if (z > D / 2 + 3) for (const s of [1, -1]) {
      const gx = s * (1.6 + rnd() * 0.2);
      gum(gx, 0, z, 0.75, { m: GUM[(k * 2 + (s > 0 ? 0 : 1)) % GUM.length], tall: 1.15 });
      circles.push([gx, z, 0.35]);
    }
  }
  const gumTree = (x, z, h) => {
    add(wobble(new THREE.CylinderGeometry(0.16, 0.26, h, 8, 4), 0.04, x), M.pretzel, x, h / 2, z, { ink: 0.025 });
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2 + x, y = h * (0.45 + (k % 3) * 0.16), L = 1.0 + (k % 2) * 0.3;
      const tip = new THREE.Vector3(x + Math.cos(a) * L, y + 0.7, z + Math.sin(a) * L);
      add(tube([new THREE.Vector3(x, y, z), new THREE.Vector3(x + Math.cos(a) * L * 0.6, y + 0.25, z + Math.sin(a) * L * 0.6), tip], 0.07, false, 8), M.pretzel, 0, 0, 0, { ink: 0.015 });
      gum(tip.x, tip.y - 0.05, tip.z, 0.45, {});
    }
    gum(x, h - 0.05, z, 0.6, {});
    circles.push([x, z, 0.35]);
  };
  gumTree(-W / 2 + 1, D / 2 + 4, 3.4); gumTree(W / 2 - 1, D / 2 + 4, 3.0); gumTree(-W / 2 - 2.5, D / 2 - 3, 3.2);
  gumTree(W / 2 + 2.6, D / 2 - 2, 3.6); gumTree(-W / 2 - 2.8, -D / 2 + 4, 2.9); gumTree(W / 2 + 2.8, -D / 2 + 3, 3.3);
  // Piles of gumdrops.
  for (const [x, z] of [[-5.5, D / 2 + 5], [5.8, D / 2 + 6.5], [-8, D / 2 + 9], [8.5, D / 2 + 3], [W / 2 + 2, D / 2 + 6]]) {
    gum(x, 0, z, 1.0, { tall: 1.1 });
    for (let k = 0; k < 4; k++) { const a = k * 1.6 + x; gum(x + Math.cos(a) * 0.85, 0, z + Math.sin(a) * 0.85, 0.55, {}); }
    circles.push([x, z, 0.9]);
  }
  // Jelly beans scattered in the snow.
  const bean = new THREE.CapsuleGeometry(0.07, 0.12, 3, 8);
  for (let i = 0; i < 50; i++) {
    const a = rnd() * Math.PI * 2, r = 1 + rnd() * 9;
    const x = Math.cos(a) * r * 1.2, z = D / 2 + 3 + Math.abs(Math.sin(a)) * r;
    if (Math.abs(x) < 1) continue;
    add(bean, GUM[i % GUM.length], x, 0.07, z, { rot: [Math.PI / 2, rnd() * 3, rnd() * 3], ink: 0.012 });
  }

  // ---- Inside: graham-cracker floor, flat iced ceiling with gingerbread beams, and a cosy furnished room ----
  const IX = W / 2 - T, IZ = D / 2 - T; // inner wall faces
  add(worldUV(new THREE.BoxGeometry(IX * 2 + 0.1, 0.5, IZ * 2 + 0.1), 3), M.floor, 0, F - 0.25, 0, { ink: false });
  add(worldUV(new THREE.BoxGeometry(DW, 0.5, T + 0.1), 3), M.floor, 0, F - 0.25, FZ, { ink: false }); // threshold
  const CEIL = WH - 0.6;
  add(new THREE.BoxGeometry(IX * 2 + 0.1, 0.3, IZ * 2 + 0.1), M.icing, 0, CEIL + 0.15, 0, { ink: false });
  for (let k = -2; k <= 2; k++) add(worldUV(new THREE.BoxGeometry(0.4, 0.4, IZ * 2), 2.6), M.ginger, k * 4.2, CEIL - 0.2, 0, { ink: 0.03 });
  // Icing trim where the walls meet the ceiling and the floor.
  for (const [len, x, z, rx] of [[IX * 2, 0, IZ - 0.05, 0], [IX * 2, 0, -IZ + 0.05, 0], [IZ * 2, IX - 0.05, 0, 1], [IZ * 2, -IX + 0.05, 0, 1]]) {
    const rot = rx ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2];
    add(new THREE.CapsuleGeometry(0.1, len - 0.2, 3, 8), M.icing, x, CEIL - 0.02, z, { rot, ink: 0.015 });
    add(new THREE.BoxGeometry(rx ? 0.12 : len, 0.22, rx ? len : 0.12), M.chocPlain, x, F + 0.11, z, { ink: 0.015 });
  }

  // Braided rug in the middle (under the tree) and, in the front-right corner, a sugar-cookie table with gumdrop stools, plates of cookies and mugs of cocoa.
  add(new THREE.CylinderGeometry(3.3, 3.3, 0.04, 40), mat(0xffffff, { map: rugTex(), roughness: 0.95 }), 0, F + 0.02, 0.5, { ink: 0.02 });
  const TX = IX - 1.8, TZ = IZ - 1.8; // the table (the stools match SEATS in gingerfolk.js)
  add(new THREE.CylinderGeometry(1.25, 1.25, 0.16, 28), M.cookie, TX, F + 1.0, TZ, { ink: 0.025 });
  add(new THREE.TorusGeometry(1.24, 0.06, 6, 36), M.icing, TX, F + 1.08, TZ, { rot: [Math.PI / 2, 0, 0], ink: false });
  add(wobble(new THREE.CylinderGeometry(0.12, 0.2, 0.95, 10, 3), 0.02, 3), M.pretzel, TX, F + 0.47, TZ, { ink: 0.02 });
  add(new THREE.CylinderGeometry(0.55, 0.6, 0.08, 16), M.pretzel, TX, F + 0.04, TZ, { ink: 0.02 });
  circles.push([TX, TZ, 1.25]);
  for (const [dx, dz] of [[-1.95, 0], [0, -1.95], [-1.38, -1.38]]) { gum(TX + dx, F, TZ + dz, 0.85, {}); circles.push([TX + dx, TZ + dz, 0.42]); }
  const plate = (x, z) => {
    add(new THREE.CylinderGeometry(0.34, 0.26, 0.04, 20), M.icing, x, F + 1.1, z, { ink: 0.012 });
    for (let k = 0; k < 3; k++) {
      const cx = x + Math.cos(k * 2.1) * 0.13, cz = z + Math.sin(k * 2.1) * 0.13;
      add(new THREE.CylinderGeometry(0.11, 0.11, 0.035, 14), M.ginger, cx, F + 1.14 + k * 0.035, cz, { ink: 0.01 });
      add(new THREE.TorusGeometry(0.08, 0.012, 4, 14), M.icing, cx, F + 1.16 + k * 0.035, cz, { rot: [Math.PI / 2, 0, 0], ink: false });
    }
  };
  plate(TX - 0.5, TZ - 0.3); plate(TX + 0.45, TZ + 0.35);
  const mug = (x, z, m) => {
    add(new THREE.CylinderGeometry(0.12, 0.11, 0.24, 14), m, x, F + 1.2, z, { ink: 0.012 });
    add(new THREE.CylinderGeometry(0.105, 0.105, 0.02, 14), M.chocPlain, x, F + 1.31, z, { ink: false });
    add(new THREE.TorusGeometry(0.07, 0.02, 5, 10), m, x + 0.14, F + 1.2, z, { ink: 0.008 });
    for (let k = 0; k < 3; k++) add(new THREE.BoxGeometry(0.05, 0.05, 0.05), M.icing, x - 0.04 + k * 0.04, F + 1.33, z + (k % 2) * 0.04 - 0.02, { rot: [k, k * 2, 0], ink: 0.006 });
  };
  mug(TX + 0.5, TZ - 0.45, M.red); mug(TX - 0.35, TZ + 0.5, M.green);

  // ---- Candy furniture ----
  const frostPink = mat(0xf7a8c8, { roughness: 0.45 }), frostCream = mat(0xfff4e2, { roughness: 0.45 });
  // Little candies: shiny twist-wrapped bonbons, candy corn and lollipops.
  const WRAP = [0xe0303a, 0x37b24d, 0xf4c430, 0x7b4bd6, 0x3aa0e0, 0xff7ab0, 0xe8e8f0].map((c) => mat(c, { roughness: 0.2, metalness: 0.35 }));
  const cornM = [mat(0xf6c21c, { roughness: 0.5 }), mat(0xf27a1a, { roughness: 0.5 }), mat(0xfbf6ea, { roughness: 0.5 })];
  const bonbon = (x, y, z, ry, parent) => {
    const g = new THREE.Group(); g.position.set(x, y + 0.075, z); g.rotation.y = ry; (parent || root).add(g);
    const m = WRAP[(rnd() * WRAP.length) | 0];
    add(new THREE.SphereGeometry(0.09, 12, 8), m, 0, 0, 0, { parent: g, scale: [1.35, 0.82, 0.82], ink: 0.01 });
    for (const s of [1, -1]) add(new THREE.ConeGeometry(0.075, 0.13, 8), m, s * 0.17, 0, 0, { parent: g, rot: [0, 0, s * Math.PI / 2], scale: [1, 1, 0.55], ink: 0.008 });
  };
  const candyCorn = (x, y, z, ry, parent) => {
    const g = new THREE.Group(); g.position.set(x, y + 0.055, z); g.rotation.set(0, ry, Math.PI / 2 - 0.12); (parent || root).add(g);
    [[0.075, 0.062], [0.062, 0.04], [0.04, 0.006]].forEach(([r0, r1], i) => add(new THREE.CylinderGeometry(r1, r0, 0.06, 10), cornM[i], 0, -0.06 + i * 0.06, 0, { parent: g, scale: [1, 1, 0.6], ink: 0.008 }));
  };
  const lolly = (x, y, z, ry, parent) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; (parent || root).add(g);
    const m = WRAP[(rnd() * 6) | 0];
    add(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 20), m, 0, 0.03, 0, { parent: g, ink: 0.01 });
    add(new THREE.TorusGeometry(0.1, 0.018, 5, 18), M.icing, 0, 0.056, 0, { parent: g, rot: [Math.PI / 2, 0, 0], ink: false });
    add(new THREE.CylinderGeometry(0.016, 0.016, 0.4, 6), M.icing, 0.34, 0.025, 0, { parent: g, rot: [0, 0, Math.PI / 2], ink: 0.006 });
  };
  const candy = (x, y, z, parent) => { const r = rnd(), ry = rnd() * Math.PI * 2; (r < 0.5 ? bonbon : r < 0.8 ? candyCorn : lolly)(x, y, z, ry, parent); };
  // A one-piece couch: the seat and back are one rounded profile and the rolled arms are merged into it, so the
  // whole body is a single cookie with one outline. One long marshmallow seat pad and back pad, candy tuft
  // buttons, and thick frosting poured over the top, the arms and the front, dripping down the sides.
  // Local +z is the front. Returns the half-length over the arms.
  const couch = (g, Lin, armW, body, uvS, frost, seed) => {
    const bev = { bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 3, curveSegments: 10 };
    const prof = (pts) => { // pts as [z, y] or ['q', cz, cy, z, y]; shape u = -z so it ends up facing +z
      const s = new THREE.Shape();
      pts.forEach((p, i) => p[0] === 'q' ? s.quadraticCurveTo(-p[1], p[2], -p[3], p[4]) : i ? s.lineTo(-p[0], p[1]) : s.moveTo(-p[0], p[1]));
      return s;
    };
    const ext = (shape, len, x) => new THREE.ExtrudeGeometry(shape, { ...bev, depth: len }).translate(0, 0, -len / 2).rotateY(Math.PI / 2).translate(x, 0, 0);
    const seatBack = prof([[1.0, 0.3], [1.0, 0.78], [-0.45, 0.82], [-0.62, 2.45], ['q', -0.66, 2.68, -0.82, 2.68], ['q', -1.0, 2.68, -1.0, 2.45], [-1.0, 0.3]]);
    const arm = prof([[1.05, 0.3], [1.05, 1.3], ['q', 1.05, 1.62, 0.75, 1.62], [-0.85, 1.5], ['q', -1.0, 1.5, -1.0, 1.3], [-1.0, 0.3]]);
    const ax = Lin / 2 + armW / 2 - 0.12, Lh = Lin / 2 - 0.12 + armW;
    const parts = [ext(seatBack, Lin, 0), ext(arm, armW - 0.24, ax), ext(arm, armW - 0.24, -ax)];
    add(worldUV(wobble(mergeGeometries(parts), 0.02, seed), uvS), body, 0, 0, 0, { parent: g, ink: 0.035 });
    for (const sx of [1, -1]) for (const sz of [1, -1]) gum(sx * (Lh - 0.3), 0, sz * 0.82, 0.3, { parent: g, m: M.chocPlain, tall: 0.65 });
    // Marshmallow pads.
    add(wobble(new RoundedBoxGeometry(Lin - 0.28, 0.36, 1.5, 3, 0.15), 0.02, seed + 1), M.icing, 0, 1.08, 0.42, { parent: g, ink: 0.02 });
    add(wobble(new RoundedBoxGeometry(Lin - 0.28, 1.15, 0.34, 3, 0.15), 0.02, seed + 2), M.icing, 0, 1.83, -0.25, { parent: g, rot: [-0.1, 0, 0], ink: 0.02 });
    const nB = Math.max(1, Math.round(Lin / 1.3));
    for (let k = 0; k < nB; k++) add(new THREE.SphereGeometry(0.07, 8, 6), GUM[k % GUM.length], -Lin / 2 + (k + 0.5) * Lin / nB, 1.85, -0.06, { parent: g, ink: 0.008 });
    // Frosting poured along the top of the back and running down its front, all one piece.
    frostPiece(g, frost, [[wobble(new THREE.CapsuleGeometry(0.2, Lin + 0.1, 4, 10), 0.03, seed + 3), [0, 2.76, -0.78], [0, 0, Math.PI / 2], [0.8, 1, 1.35]],
      [dripSheet(Lin + 0.1, 0.07, 0.32, 0.38), [0, 2.82, -0.56], [-0.12, 0, 0]]]);
    // A thick slab of frosting over each whole arm top, running down the outside, the inside and the scrolled front.
    for (const s of [1, -1]) frostPiece(g, frost, [
      [wobble(new RoundedBoxGeometry(armW + 0.16, 0.2, 2.42, 3, 0.09), 0.02, seed + 4 + s), [s * ax, 1.72, 0.03], [-0.075, 0, 0]],
      [dripSheet(2.3, 0.06, 0.38, 0.34), [s * Lh, 1.75, 0.03], [-0.075, s * Math.PI / 2, 0]],
      [dripSheet(armW, 0.05, 0.3, 0.3), [s * ax, 1.8, 1.16], [0, 0, 0]],
      [dripSheet(1.5, 0.04, 0.16, 0.4), [s * (Lin / 2 - 0.12), 1.74, 0.3], [-0.075, -s * Math.PI / 2, 0]],
    ]);
    // A frosting lip under the seat pad, running down the front.
    frostPiece(g, frost, [[wobble(new THREE.CapsuleGeometry(0.1, Lin - 0.1, 4, 10), 0.02, seed + 7), [0, 0.88, 1.12], [0, 0, Math.PI / 2], [0.8, 1, 1]],
      [dripSheet(Lin - 0.05, 0.05, 0.34, 0.36), [0, 0.92, 1.1]]], 0.012);
    return Lh;
  };

  // The big gingerbread couch against the left wall, facing into the room, with a pink throw pillow.
  {
    const g = group(-IX + 1.15, F, 0, Math.PI / 2);
    const Lh = couch(g, 5.4, 0.7, M.ginger, 2.6, M.icing, 61);
    add(wobble(new THREE.CapsuleGeometry(0.26, 0.55, 4, 10), 0.03, 64), M.pink, -2.15, 1.62, 0.05, { parent: g, rot: [0.35, 0, 1.25], scale: [1, 1, 0.6], ink: 0.015 });
    rects.push([-IX, -IX + 2.3, -Lh, Lh]);
  }
  // A chocolate-bar armchair against the right wall with pink frosting, facing the couch.
  {
    const g = group(IX - 1.15, F, 0.6, -Math.PI / 2);
    const Lh = couch(g, 1.6, 0.6, M.choc, 1.3, frostPink, 141);
    rects.push([IX - 2.3, IX, 0.6 - Lh, 0.6 + Lh]);
  }
  // A macaron coffee table in front of the couch: two mint shells with ruffled feet and a cream filling.
  {
    const x = -6.4, z = 0, mint = mat(0x9fe3c8, { roughness: 0.6 });
    const shell = new THREE.LatheGeometry([[0, 0], [0.7, 0], [0.78, 0.04], [0.8, 0.12], [0.77, 0.2], [0.62, 0.29], [0.35, 0.34], [0, 0.35]].map(([a, b]) => new THREE.Vector2(a, b)), 32);
    add(shell, mint, x, F + 0.35, z, { rot: [Math.PI, 0, 0], ink: 0.02 });
    add(shell, mint, x, F + 0.53, z, { ink: 0.02 });
    for (const y of [0.37, 0.55]) add(wobble(new THREE.TorusGeometry(0.75, 0.06, 6, 40), 0.03, y * 10), mint, x, F + y, z, { rot: [Math.PI / 2, 0, 0], ink: 0.012 });
    add(wobble(new THREE.CylinderGeometry(0.72, 0.72, 0.16, 32), 0.02, 151), frostCream, x, F + 0.46, z, { ink: 0.012 });
    for (let k = 0; k < 3; k++) gum(x + Math.cos(k * 2.1) * 0.25, F + 0.86, z + Math.sin(k * 2.1) * 0.25, 0.3, {});
    circles.push([x, z, 0.82]);
  }
  // Cupcake ottomans: fluted paper liners, a domed cake, swirled frosting, sprinkles and a cherry on top.
  const cupcake = (x0, z0, liner, frost) => {
    const cg = group(x0, 0, z0, 0); cg.userData.straight = true;
    const x = 0, z = 0, put = (geo, m, px, py, pz, o = {}) => add(geo, m, px, py, pz, { ...o, parent: cg });
    const lg = new THREE.CylinderGeometry(0.56, 0.42, 0.5, 48, 1), p = lg.attributes.position;
    for (let k = 0; k < p.count; k++) { const a = Math.atan2(p.getZ(k), p.getX(k)), f = 1 + 0.05 * Math.cos(a * 16); p.setX(k, p.getX(k) * f); p.setZ(k, p.getZ(k) * f); }
    lg.computeVertexNormals();
    put(lg, liner, x, F + 0.25, z, { ink: 0.02 });
    put(new THREE.SphereGeometry(0.56, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.ginger, x, F + 0.5, z, { scale: [1, 0.35, 1], ink: 0.015 });
    [[0.5, 0.15, 0.62], [0.36, 0.14, 0.8], [0.2, 0.12, 0.95]].forEach(([r, t, y], i) => put(wobble(new THREE.TorusGeometry(r, t, 8, 24), 0.02, i + x), frost, x, F + y, z, { rot: [Math.PI / 2, 0, i], ink: 0.012 }));
    put(new THREE.SphereGeometry(0.14, 10, 8), frost, x, F + 1.02, z, { scale: [1, 1.2, 1], ink: 0.01 });
    // A glossy cherry pressed into the frosting peak, with a little shine.
    put(new THREE.SphereGeometry(0.13, 14, 10), mat(0xc8101e, { roughness: 0.2 }), x, F + 1.24, z, { scale: [1, 0.9, 1], ink: 0.012 });
    put(new THREE.SphereGeometry(0.03, 8, 6), M.icing, x - 0.05, F + 1.31, z + 0.06, { scale: [1, 0.7, 1], ink: false });
    for (let k = 0; k < 14; k++) {
      const a = rnd() * Math.PI * 2, r = 0.15 + rnd() * 0.35;
      put(new THREE.CapsuleGeometry(0.018, 0.05, 2, 4), GUM[k % GUM.length], x + Math.cos(a) * r, F + 0.95 - r * 0.55, z + Math.sin(a) * r, { rot: [rnd() * 3, rnd() * 3, rnd() * 3], ink: false });
    }
    circles.push([x0, z0, 0.6]);
  };
  cupcake(IX - 3.5, 0.6, mat(0x8fe0c0, { roughness: 0.8 }), frostPink);
  cupcake(-6.2, 2.6, mat(0xc6a8ef, { roughness: 0.8 }), frostCream);
  // A candy-cane post by the end of the couch, hooked over the arm.
  {
    const x = -IX + 0.55, z = -4.4;
    const stripes = tex(64, 64, (g2, w) => {
      g2.fillStyle = '#fbf6ef'; g2.fillRect(0, 0, w, w); g2.fillStyle = '#d61f2c';
      for (const o of [-w, 0, w]) { g2.beginPath(); g2.moveTo(o, 0); g2.lineTo(o + 22, 0); g2.lineTo(o + 22 + w, w); g2.lineTo(o + w, w); g2.fill(); }
    }, [14, 1]);
    const cane = [[0, 0.1, 0], [0, 1.5, 0], [0, 3.0, 0], [0, 3.25, 0.12], [0, 3.38, 0.38], [0, 3.25, 0.64], [0, 3.02, 0.72]].map(([a, b, c]) => new THREE.Vector3(x + a, F + b, z + c));
    add(tube(cane, 0.07, false, 64), mat(0xffffff, { map: stripes, roughness: 0.35 }), 0, 0, 0, { ink: 0.015 });
    add(new THREE.CylinderGeometry(0.4, 0.45, 0.12, 24), M.chocPlain, x, F + 0.06, z, { ink: 0.015 });
    circles.push([x, z, 0.45]);
  }
  // A pink wafer-cookie bench under the back-left window, iced along the front with a few gumdrops on it.
  {
    const x = -6.4, z = -IZ + 0.55, bw = 2.6;
    const wafer = tex(128, 128, (g2, w) => {
      g2.fillStyle = '#f4a6c4'; g2.fillRect(0, 0, w, w); g2.fillStyle = '#fff1dc';
      for (let k = 0; k < 4; k++) g2.fillRect(0, k * 32 + 13, w, 6);
      g2.fillStyle = 'rgba(150,60,90,0.25)'; for (let k = 0; k < 4; k++) g2.fillRect(k * 32 + 14, 0, 3, w);
    });
    const g = group(x, F, z, 0);
    add(worldUV(wobble(new RoundedBoxGeometry(bw, 0.42, 0.8, 2, 0.06), 0.015, 171), 0.6), mat(0xffffff, { map: wafer, roughness: 0.8 }), 0, 0.72, 0, { parent: g, ink: 0.02 });
    for (const sx of [1, -1]) for (const sz of [1, -1]) add(new THREE.CylinderGeometry(0.07, 0.07, 0.52, 10), M.chocPlain, sx * (bw / 2 - 0.2), 0.26, sz * 0.25, { parent: g, ink: 0.012 });
    // A little spread of candies on the seat.
    bonbon(-0.9, 0.93, 0.1, 0.3, g); bonbon(-0.6, 0.93, -0.15, 2.0, g); lolly(0.05, 0.93, 0.05, 2.6, g);
    candyCorn(0.55, 0.93, -0.1, 0.8, g); candyCorn(0.75, 0.93, 0.15, 2.2, g); bonbon(1.0, 0.93, -0.05, 1.1, g);
    rects.push([x - bw / 2, x + bw / 2, -IZ, -IZ + 1.0]);
  }

  let folkAngry = saved?.gingerFolkAngry === true;
  const giftSpots = []; // where the presents stand, in local space [x, z, facing, version]
  let ovenDoor = null, ovenGlow = null, ovenDoorAmount = 0, ovenDoorTarget = 0, ovenOpen = false;

  // A gingerbread trophy case on the back wall, displaying the prized golden gumdrop.
  let trophyCase = null, trophyShell = null, trophyGlass = null, goldenGumdrop = null, trophyLight = null;
  const glassShards = new THREE.Group();
  let caseBroken = saved?.gingerCaseBroken === true;
  let breakAnim = caseBroken ? 9 : -1;
  let gumdropTaken = saved?.goldenGumdropTaken === true;
  let trophyRect = null;
  {
    const g = group(0, F, -IZ + 0.34, 0), bw = 2.8, bh = 3.65, d = 1.24; g.userData.straight = true;
    g.name = 'breakableTrophyCase'; trophyCase = g;
    const shell = new THREE.Group(); g.add(shell); trophyShell = shell;
    const glass = new THREE.Group(); g.add(glass); trophyGlass = glass;
    const prize = new THREE.Group(); g.add(prize); goldenGumdrop = prize; prize.name = 'goldenGumdrop';
    const gold = mat(0xffc928, { color: 0xffc928, emissive: 0x8a4b00, emissiveIntensity: 0.28, metalness: 0.75, roughness: 0.2 });
    const caseGlass = mat(0xdff8ff, { transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.05, side: THREE.DoubleSide, depthWrite: false });
    // Chocolate back and gingerbread cabinet frame.
    add(worldUV(new THREE.BoxGeometry(bw, bh, 0.1), 2.6), M.chocPlain, 0, bh / 2, -0.3, { parent: shell, ink: 0.02 });
    for (const x of [-bw / 2, bw / 2]) add(worldUV(new THREE.BoxGeometry(0.18, bh, d), 2.6), M.ginger, x, bh / 2, 0, { parent: shell, ink: 0.025 });
    for (const y of [0.09, bh - 0.09]) add(worldUV(new THREE.BoxGeometry(bw + 0.18, 0.18, d), 2.6), M.ginger, 0, y, 0, { parent: shell, ink: 0.025 });
    add(new THREE.CapsuleGeometry(0.08, bw, 3, 8), M.icing, 0, bh + 0.08, d / 2 - 0.02, { parent: shell, rot: [0, 0, Math.PI / 2], ink: 0.012 });
    // Clear front and side panes make the trophy visibly enclosed.
    add(new THREE.PlaneGeometry(bw - 0.28, bh - 0.3), caseGlass, 0, bh / 2, d / 2 + 0.012, { parent: glass, ink: false });
    for (const x of [-bw / 2 + 0.1, bw / 2 - 0.1]) add(new THREE.PlaneGeometry(d - 0.18, bh - 0.3), caseGlass, x, bh / 2, 0, { parent: glass, rot: [0, Math.PI / 2, 0], ink: false });
    // A gingerbread pedestal with a plaque (it stays when the glass is smashed), and on top a small gold
    // gumdrop sitting on its own little gold stand, small enough to pick up.
    add(new THREE.CylinderGeometry(0.42, 0.5, 0.16, 18), M.chocPlain, 0, 0.26, 0.02, { parent: g, ink: 0.015 });
    add(worldUV(new THREE.BoxGeometry(0.52, 1.0, 0.52), 2.6), M.ginger, 0, 0.84, 0.02, { parent: g, ink: 0.02 });
    add(new THREE.CylinderGeometry(0.4, 0.36, 0.12, 18), M.chocPlain, 0, 1.4, 0.02, { parent: g, ink: 0.015 });
    add(new THREE.CapsuleGeometry(0.035, 0.5, 3, 8), M.icing, 0, 1.33, 0.3, { parent: g, rot: [0, 0, Math.PI / 2], ink: 0.008 });
    add(new THREE.BoxGeometry(0.34, 0.16, 0.03), gold, 0, 0.98, 0.295, { parent: g, ink: 0.006 });
    add(new THREE.CylinderGeometry(0.11, 0.13, 0.04, 16), gold, 0, 1.48, 0.02, { parent: prize, ink: 0.008 });
    add(new THREE.CylinderGeometry(0.03, 0.05, 0.07, 10), gold, 0, 1.535, 0.02, { parent: prize, ink: 0.006 });
    add(new THREE.CylinderGeometry(0.09, 0.07, 0.025, 14), gold, 0, 1.58, 0.02, { parent: prize, ink: 0.006 });
    add(gumGeo(), gold, 0, 1.59, 0.02, { parent: prize, scale: [0.22, 0.22, 0.22], ink: 0.01 });
    // A soft golden glow catches the trophy through the glass.
    trophyLight = new PointLight(0xffca55, 1.0, 3.5, 2); trophyLight.position.set(0, 2.3, 0.4); g.add(trophyLight);
    // Jagged sugar-glass remains appear when the cabinet is punched apart.
    const shardMat = mat(0xcff4ff, { transparent: true, opacity: 0.48, roughness: 0.08, side: THREE.DoubleSide, depthWrite: false });
    for (let i = 0; i < 13; i++) {
      const sw = 0.12 + (i % 4) * 0.055, sh = 0.18 + (i % 3) * 0.09;
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-sw, 0, 0), new THREE.Vector3(sw, 0, 0), new THREE.Vector3((i % 2 ? -0.35 : 0.4) * sw, sh, 0)]);
      geo.setIndex([0, 1, 2]); geo.computeVertexNormals();
      const shard = new THREE.Mesh(geo, shardMat);
      const start = new THREE.Vector3(-1.05 + (i % 5) * 0.52, 0.45 + Math.floor(i / 5) * 1.12, d / 2 + 0.04);
      const end = new THREE.Vector3(-1.25 + (i % 7) * 0.4, 0.025 + Math.floor(i / 7) * 0.035, 0.5 + (i % 3) * 0.2);
      shard.userData.start = start; shard.userData.end = end;
      shard.userData.vx = (i % 5 - 2) * 0.34; shard.userData.vy = 1.15 + (i % 4) * 0.22; shard.userData.vz = 0.75 + (i % 3) * 0.22;
      shard.position.copy(caseBroken ? end : start);
      shard.rotation.set(caseBroken ? -Math.PI / 2 : 0, (i * 1.7) % Math.PI, (i % 4) * 0.3);
      glassShards.add(shard);
    }
    g.add(glassShards);
    trophyRect = [-bw / 2 - 0.1, bw / 2 + 0.1, -IZ, -IZ + d + 0.12];
    rects.push(trophyRect);

    // Round prohibition sign with a clearly rendered claw hammer beneath the red slash.
    const warning = tex(256, 256, (q, w, h) => {
      q.clearRect(0, 0, w, h);
      q.fillStyle = '#fffdf4'; q.beginPath(); q.arc(128, 128, 112, 0, Math.PI * 2); q.fill();
      q.strokeStyle = '#d9232e'; q.lineWidth = 18; q.beginPath(); q.arc(128, 128, 103, 0, Math.PI * 2); q.stroke();

      drawHammer(q, 128, 126, 150, 0.55, '#1b1b1b', true);

      // The prohibition bar sits above the icon and crosses the full middle of the circle.
      q.lineCap = 'round'; q.strokeStyle = '#d9232e'; q.lineWidth = 20;
      q.beginPath(); q.moveTo(53, 52); q.lineTo(203, 204); q.stroke();
      q.strokeStyle = 'rgba(120,0,8,0.28)'; q.lineWidth = 3; q.beginPath(); q.moveTo(57, 48); q.lineTo(207, 200); q.stroke();
    });
    add(new THREE.PlaneGeometry(1.55, 1.55), mat(0xffffff, { map: warning, transparent: true, roughness: 0.75 }), 2.35, 2.55, -0.235, { parent: g, ink: false });
  }

  // A large bakery oven against the left wall. Its deep, dark opening is also the
  // entrance the gingerbread family use when they first arrive.
  {
    const g = group(-IX + 0.8, F, 5.8, Math.PI / 2), L = 4.8, H = 2.45, depth = 1.55;
    g.userData.straight = true;
    add(worldUV(new THREE.BoxGeometry(L, H, depth), 2.6), M.ginger, 0, H / 2, 0, { parent: g, ink: 0.04 });
    add(wobble(new THREE.BoxGeometry(L + 0.25, 0.18, depth + 0.18, 7, 1, 2), 0.025, 71), M.icing, 0, H + 0.09, 0, { parent: g, ink: 0.025 });
    // A real recessed cavity, wide and tall enough for the cookies to run through.
    add(new THREE.BoxGeometry(2.75, 1.62, 0.08), M.dark, -0.55, 1.12, depth / 2 + 0.045, { parent: g, ink: 0.02 });
    for (const x of [-2.03, 0.93]) add(new THREE.BoxGeometry(0.2, 1.85, 0.18), M.chocPlain, x, 1.15, depth / 2 + 0.12, { parent: g, ink: 0.018 });
    add(new THREE.BoxGeometry(3.15, 0.2, 0.18), M.chocPlain, -0.55, 2.02, depth / 2 + 0.12, { parent: g, ink: 0.018 });
    // The fire inside, which shows as the door comes down (a painted glow, not a light).
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 80;
    const q = cv.getContext('2d'), fire = q.createRadialGradient(64, 80, 6, 64, 72, 84);
    fire.addColorStop(0, '#ffe08a'); fire.addColorStop(0.35, '#ff9a2e'); fire.addColorStop(0.7, '#b63a0c'); fire.addColorStop(1, '#3a0f06');
    q.fillStyle = fire; q.fillRect(0, 0, 128, 80);
    q.strokeStyle = '#2a0d06'; q.lineWidth = 3; // the wire rack at the back
    for (const y of [26, 50]) { q.beginPath(); q.moveTo(0, y); q.quadraticCurveTo(64, y + 3, 128, y - 1); q.stroke(); }
    const fireMap = new THREE.CanvasTexture(cv); fireMap.colorSpace = THREE.SRGBColorSpace;
    ovenGlow = add(new THREE.PlaneGeometry(2.7, 1.58), new THREE.MeshBasicMaterial({ map: fireMap, transparent: true, opacity: 0 }), -0.55, 1.12, depth / 2 + 0.1, { parent: g, ink: false });
    ovenGlow.name = 'gingerOvenGlow'; ovenGlow.userData.noInk = true;
    // Bottom-hinged chocolate door: it lowers into a little ramp as the family emerges.
    ovenDoor = new THREE.Group(); ovenDoor.name = 'gingerOvenDoor';
    ovenDoor.position.set(-0.55, 0.3, depth / 2 + 0.15); g.add(ovenDoor);
    add(new THREE.BoxGeometry(2.92, 1.42, 0.14), M.choc, 0, 0.71, 0, { parent: ovenDoor, ink: 0.025 });
    add(new THREE.BoxGeometry(2.35, 0.92, 0.03), M.glass, 0, 0.72, 0.085, { parent: ovenDoor, ink: 0.012 });
    add(new THREE.CapsuleGeometry(0.055, 1.55, 3, 8), M.icing, 0, 1.22, 0.13, { parent: ovenDoor, rot: [0, 0, Math.PI / 2], ink: 0.009 });
    // Oversized burner top and candy controls make the new appliance read clearly as a stove.
    add(new THREE.BoxGeometry(3.9, 0.08, 1.18), M.dark, 0, H + 0.23, 0, { parent: g, ink: 0.016 });
    for (const x of [-1.2, 0, 1.2]) for (const z of [-0.3, 0.3])
      add(new THREE.TorusGeometry(0.28, 0.045, 6, 16), M.chocPlain, x, H + 0.3, z, { parent: g, rot: [Math.PI / 2, 0, 0], ink: 0.009 });
    // Raised side console: temperature display, chunky knobs, status lamps and a candy-cane lever.
    add(new THREE.BoxGeometry(0.9, 2.05, 0.16), M.chocPlain, 1.72, 1.28, depth / 2 + 0.1, { parent: g, ink: 0.024 });
    add(new THREE.BoxGeometry(0.66, 0.38, 0.05), M.dark, 1.72, 1.94, depth / 2 + 0.205, { parent: g, ink: 0.012 });
    for (let k = 0; k < 5; k++)
      add(new THREE.BoxGeometry(0.07, 0.05 + k * 0.035, 0.025), M.red, 1.5 + k * 0.11, 1.83 + k * 0.012, depth / 2 + 0.24, { parent: g, ink: false });
    for (const [x, y, r] of [[1.54, 1.38, -0.5], [1.9, 1.38, 0.75], [1.54, 0.93, 1.2], [1.9, 0.93, -1.0]]) {
      add(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 12), M.icing, x, y, depth / 2 + 0.24, { parent: g, rot: [Math.PI / 2, 0, r], ink: 0.012 });
      add(new THREE.BoxGeometry(0.035, 0.15, 0.035), M.dark, x, y + 0.045, depth / 2 + 0.31, { parent: g, rot: [0, 0, r], ink: false });
    }
    for (const [x, color] of [[1.52, M.red], [1.72, M.green], [1.92, M.gold]])
      add(new THREE.SphereGeometry(0.065, 10, 7), color, x, 0.57, depth / 2 + 0.23, { parent: g, scale: [1, 1, 0.55], ink: 0.008 });
    add(new THREE.CylinderGeometry(0.045, 0.045, 0.48, 8), M.icing, 2.08, 1.7, depth / 2 + 0.29, { parent: g, rot: [0, 0, -0.45], ink: 0.008 });
    gum(2.18, 1.91, depth / 2 + 0.3, 0.11, { parent: g });
    // Hinges, heat vents and feet keep the appliance from reading as one plain box.
    for (const x of [-1.65, 0.55]) for (const y of [0.52, 1.68])
      add(new THREE.CylinderGeometry(0.075, 0.075, 0.2, 8), M.icing, x, y, depth / 2 + 0.24, { parent: g, rot: [Math.PI / 2, 0, 0], ink: 0.009 });
    for (let k = 0; k < 5; k++)
      add(new THREE.BoxGeometry(0.42, 0.045, 0.035), M.dark, -2.03, 0.72 + k * 0.22, depth / 2 + 0.18, { parent: g, ink: 0.006 });
    for (const x of [-1.8, 1.8]) add(new THREE.BoxGeometry(0.34, 0.24, 0.92), M.chocPlain, x, 0.12, 0, { parent: g, ink: 0.018 });
    rects.push([-IX, -IX + depth + 0.12, 5.8 - L / 2, 5.8 + L / 2]);
  }

  // A chocolate dresser under the back-right window, with gumdrop knobs and a jar of candy on top.
  {
    const g = group(IX - 0.4, F, -5, -Math.PI / 2), L = 2.4; g.userData.straight = true;
    add(worldUV(new THREE.BoxGeometry(L, 1.3, 0.75), 2.6), M.ginger, 0, 0.65, 0, { parent: g, ink: 0.03 });
    add(wobble(new THREE.BoxGeometry(L + 0.15, 0.12, 0.85, 5, 1, 2), 0.02, 81), M.icing, 0, 1.36, 0.02, { parent: g, ink: 0.02 });
    for (let r = 0; r < 3; r++) for (let k = 0; k < 2; k++) {
      const dx = -0.55 + k * 1.1, dy = 0.28 + r * 0.38;
      add(new THREE.BoxGeometry(1.0, 0.32, 0.05), M.choc, dx, dy, 0.39, { parent: g, ink: 0.012 });
      gum(dx, dy - 0.04, 0.42, 0.1, { parent: g }).rotation.x = Math.PI / 2;
    }
    for (let k = 0; k < 4; k++) gum(-0.6 + (k % 2) * 0.2, 1.42 + (k >> 1) * 0.14, (k % 2) * 0.1, 0.2, { parent: g });
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 8), M.pretzel, 0.6, 1.77, 0, { parent: g, ink: 0.01 });
    add(new THREE.SphereGeometry(0.28, 14, 10), M.pink, 0.6, 2.2, 0, { parent: g, scale: [1, 0.8, 1], ink: 0.015 });
    rects.push([IX - 0.8, IX, -5 - L / 2, -5 + L / 2]);
  }

  // A full, bushy Christmas tree in the middle of the room: six drooping tiers of scalloped boughs with snowy
  // tips, a spiral string of glowing bulbs, shiny baubles dotted about, a flat five-point star facing the door,
  // a red tree skirt and three distinctive family presents round it.
  {
    const tx = 0, tz = 0.5, base = 0.75, topY = 6.0, R0 = 1.85;
    const envR = (y) => R0 * Math.max(0, (topY - y) / (topY - base));
    add(wobble(new THREE.CylinderGeometry(0.16, 0.24, 1.0, 8), 0.02, 91), M.pretzel, tx, F + 0.5, tz, { ink: 0.02 });
    // Skirt: a wobbly red felt circle with a white fluffy rim.
    add(wobble(new THREE.CylinderGeometry(1.5, 1.5, 0.04, 28), 0.04, 90), M.red, tx, F + 0.06, tz, { ink: 0.015 });
    add(new THREE.TorusGeometry(1.5, 0.08, 6, 36), M.icing, tx, F + 0.09, tz, { rot: [Math.PI / 2, 0, 0], ink: 0.012 });
    // Tier: a cone whose bottom rim droops into rounded scallops, like bough tips.
    const tier = (r, h, seed) => {
      const g = new THREE.ConeGeometry(r, h, 24, 3), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const x = p.getX(k), y = p.getY(k), z = p.getZ(k), rr = Math.hypot(x, z);
        if (rr < 1e-3) continue;
        const a = Math.atan2(z, x), f = (0.5 - y / h) ; // 1 at the rim, 0 at the tip
        const sc = 1 + 0.1 * Math.cos(a * 12 + seed) * f * f;
        p.setXYZ(k, x * sc, y - 0.14 * f * f * (0.6 + 0.4 * Math.cos(a * 12 + seed)), z * sc);
      }
      return wobble(g, 0.03, seed);
    };
    const greens = [mat(0x2c7a3c, { roughness: 0.85 }), mat(0x23683a, { roughness: 0.85 })];
    const tiers = 6;
    for (let i = 0; i < tiers; i++) {
      const y0 = base + i * (topY - base - 0.9) / tiers, h = 1.55 - i * 0.08, r = envR(y0) * 1.05 + 0.15;
      add(tier(r, h, 92 + i * 1.7), greens[i % 2], tx, F + y0 + h / 2, tz, { ink: 0.03 });
      // Snow resting on the bough tips.
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * Math.PI * 2 + i * 0.4;
        add(new THREE.SphereGeometry(0.13, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), M.icing, tx + Math.cos(a) * r * 0.86, F + y0 + 0.05, tz + Math.sin(a) * r * 0.86, { scale: [1.5, 0.6, 1], rot: [0, -a, 0], ink: false });
      }
    }
    // Spiral string of lights.
    const wire = [], bulbs = [];
    const LIGHT = [0xff4040, 0x40ff60, 0xffd040, 0x4090ff, 0xff70d0].map((c) => mat(c, { emissive: c, emissiveIntensity: 1.3 }));
    for (let t = 0; t <= 1.0001; t += 0.01) {
      const y = base + 0.35 + t * (topY - base - 0.9), a = t * Math.PI * 2 * 4.5, r = envR(y) * 0.95 + 0.12;
      wire.push(new THREE.Vector3(tx + Math.cos(a) * r, F + y, tz + Math.sin(a) * r));
    }
    add(tube(wire, 0.018, false, 200), mat(0x173a1c), 0, 0, 0, { ink: false });
    wire.forEach((v, k) => { if (k % 2 === 0) bulbs.push(v); });
    bulbs.forEach((v, k) => add(new THREE.SphereGeometry(0.06, 8, 6), LIGHT[k % LIGHT.length], v.x, v.y - 0.04, v.z, { scale: [1, 1.4, 1], ink: 0.008 }));
    // Shiny baubles scattered about (not on every branch), each with a little gold cap.
    const BAUBLE = [0xc8202a, 0x2f5fd0, 0xe0b040, 0x8a3fc0, 0xe0e0f0].map((c) => mat(c, { roughness: 0.15, metalness: 0.45 }));
    for (let k = 0; k < 16; k++) {
      const y = base + 0.4 + rnd() * (topY - base - 1.5), a = rnd() * Math.PI * 2, r = envR(y) * 0.92 + 0.15, s = 0.09 + rnd() * 0.06;
      const x = tx + Math.cos(a) * r, z = tz + Math.sin(a) * r;
      add(new THREE.SphereGeometry(s, 12, 9), BAUBLE[k % BAUBLE.length], x, F + y - 0.1, z, { ink: 0.012 });
      add(new THREE.CylinderGeometry(s * 0.35, s * 0.35, 0.05, 8), M.gold, x, F + y - 0.1 + s, z, { ink: false });
    }
    // Flat five-point star turned to face the door.
    const star = new THREE.Shape();
    for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? 0.17 : 0.42; k ? star.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : star.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    add(new THREE.ExtrudeGeometry(star, { depth: 0.1, bevelEnabled: false }).translate(0, 0, -0.05), mat(0xffd23a, { emissive: 0xffb000, emissiveIntensity: 0.8 }), tx, F + topY - 0.25, tz, { rot: [0, 0, 0], ink: 0.02 });
    // These use the mint-and-chocolate family wrapping, unlike any ordinary chest.
    for (const [dx, dz, v] of [[-2.0, 2.1, 6], [-2.1, -2.0, 7], [2.1, -1.45, 8]]) giftSpots.push([tx + dx, tz + dz, Math.atan2(dx, dz), v]);
    circles.push([tx, tz, 1.75]);
  }

  // Framed cookie portraits either side of the door, and one over the sofa.
  for (const [x, y, z, rY, bg] of [[-3.3, 3.6, IZ - 0.06, Math.PI, '#8fd0c0'], [3.3, 3.6, IZ - 0.06, Math.PI, '#f4c0d4'], [-IX + 0.06, 3.9, -3.0, Math.PI / 2, '#fff1a8']]) {
    const g = group(x, y, z, rY); g.userData.straight = true;
    add(new THREE.BoxGeometry(1.2, 1.5, 0.08), M.ginger, 0, 0, 0.04, { parent: g, ink: 0.02 });
    add(new THREE.PlaneGeometry(0.9, 1.15), mat(0xffffff, { map: pictureTex(bg), roughness: 0.8 }), 0, 0, 0.085, { parent: g, ink: false });
    add(new THREE.TorusGeometry(0.62, 0.035, 4, 4), M.icing, 0, 0, 0.09, { parent: g, rot: [0, 0, Math.PI / 4], scale: [1, 1.25, 1], ink: false });
  }

  // A candy chandelier hanging from the middle beam, which lights the room: a red licorice wheel on a licorice
  // rope, candy-cane arms curling up to a gumdrop crown, glowing hard-candy lollipops for candles, and strings of
  // gumdrops swinging underneath.
  {
    const cy = CEIL - 1.05, cz = 0.5, // high enough to clear the star on the tree below
       lic = mat(0xb3141f, { roughness: 0.45 });
    const cane = mat(0xffffff, { map: tex(64, 64, (g2, w) => {
      g2.fillStyle = '#fbf6ef'; g2.fillRect(0, 0, w, w); g2.fillStyle = '#d61f2c';
      for (const o of [-w, 0, w]) { g2.beginPath(); g2.moveTo(o, 0); g2.lineTo(o + 22, 0); g2.lineTo(o + 22 + w, w); g2.lineTo(o + w, w); g2.fill(); }
    }, [6, 1]), roughness: 0.35 });
    add(new THREE.CylinderGeometry(0.045, 0.045, 0.55, 8), lic, 0, cy + 0.8, cz, { ink: 0.01 });
    add(new THREE.TorusGeometry(0.95, 0.1, 10, 36), lic, 0, cy, cz, { rot: [Math.PI / 2, 0, 0], ink: 0.02 });
    for (let k = 0; k < 18; k++) { const a = k / 18 * Math.PI * 2; add(new THREE.TorusGeometry(0.1, 0.02, 4, 10), mat(0x8a0d16), Math.cos(a) * 0.95, cy, cz + Math.sin(a) * 0.95, { rot: [0, -a, 0], ink: false }); }
    for (let k = 0; k < 4; k++) {
      const a = k / 4 * Math.PI * 2 + Math.PI / 4;
      add(tube([new THREE.Vector3(Math.cos(a) * 0.95, cy + 0.05, cz + Math.sin(a) * 0.95), new THREE.Vector3(Math.cos(a) * 0.6, cy + 0.55, cz + Math.sin(a) * 0.6), new THREE.Vector3(Math.cos(a) * 0.15, cy + 0.6, cz + Math.sin(a) * 0.15), new THREE.Vector3(0, cy + 0.5, cz)], 0.045, false, 24), cane, 0, 0, 0, { ink: 0.01 });
    }
    gum(0, cy + 0.45, cz, 0.45, { m: GUM[0] });
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2, x = Math.cos(a) * 0.95, z = cz + Math.sin(a) * 0.95, c = [0xff4050, 0x50e070, 0xffd040, 0x60a0ff][k % 4];
      add(new THREE.CylinderGeometry(0.02, 0.02, 0.32, 6), M.icing, x, cy + 0.24, z, { ink: 0.006 });
      add(new THREE.SphereGeometry(0.12, 14, 10), mat(c, { emissive: c, emissiveIntensity: 0.9, roughness: 0.15, transparent: true, opacity: 0.9 }), x, cy + 0.48, z, { ink: 0.012 });
      if (k % 2) {
        add(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 4), M.icing, x, cy - 0.3, z, { ink: false });
        for (let j = 0; j < 3; j++) gum(x, cy - 0.2 - j * 0.17, z, 0.13, {});
      }
    }
  }
  const lamp = new PointLight(0xffb060, 16, 22, 1.5); lamp.position.set(0, CEIL - 0.75, 0.5); root.add(lamp);

  // Candies dropped about the floor, away from the furniture.
  for (let n = 0, tries = 0; n < 40 && tries < 400; tries++) {
    const x = (rnd() * 2 - 1) * (IX - 0.4), z = (rnd() * 2 - 1) * (IZ - 0.4);
    if (rects.some(([x0, x1, z0, z1]) => x > x0 - 0.3 && x < x1 + 0.3 && z > z0 - 0.3 && z < z1 + 0.3)) continue;
    if (circles.some(([cx, cz2, r]) => Math.hypot(x - cx, z - cz2) < r + 0.3)) continue;
    if (giftSpots.some(([gx, gz]) => Math.hypot(x - gx, z - gz) < 1.1)) continue;
    candy(x, F, z); n++;
  }
  // A hand-made touch: every smaller piece sits a little off true (a slight tilt, twist and nudge), so the
  // house looks decorated by hand rather than stamped out. Big parts (walls, roof, floor) and the door stay put.
  {
    let js = 4242; const jr = () => ((js = (js * 16807) % 2147483647) / 2147483647 - 0.5);
    const sz = new THREE.Vector3();
    root.traverse((o) => {
      if (!o.isMesh || o.material === ink || o.parent?.isMesh) return;
      for (let p = o.parent; p && p !== root; p = p.parent) if (p === hinge || p.userData.straight) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      o.geometry.boundingBox.getSize(sz).multiply(o.scale);
      const big = Math.max(sz.x, sz.y, sz.z);
      if (big > 4) return;
      const k = Math.min(1, 0.5 / Math.max(big, 0.2)), m = Math.min(1, big * 2);
      o.rotation.x += jr() * 0.09 * k; o.rotation.z += jr() * 0.09 * k; o.rotation.y += jr() * 0.14;
      o.position.x += jr() * 0.04 * m; o.position.y += jr() * 0.02 * m; o.position.z += jr() * 0.04 * m;
    });
  }
  bake(root, [hinge, ovenDoor, trophyCase]);

  const c = Math.cos(ry), s = Math.sin(ry);
  const toLocal = (x, z) => { const dx = x - HX, dz = z - HZ; return [dx * c - dz * s, dx * s + dz * c]; };
  const toWorld = (lx, lz) => [HX + lx * c + lz * s, HZ - lx * s + lz * c];
  // ---- The three presents: one holds the hammer item and exactly two hold candy canes ----
  const floorY = root.position.y + F;
  const indoors = (p) => { const [x, z] = toLocal(p.x, p.z); return Math.abs(x) < IX && Math.abs(z) < IZ && p.y < root.position.y + 9; };
  const presents = createRoomPresents(scene, floorY, giftSpots.map(([x, z, a, v]) => { const [wx, wz] = toWorld(x, z); return { x: wx, z: wz, ry: a + ry, v }; }), saved?.gingerChests, indoors);
  const pickPresent = () => Math.floor(Math.random() * presents.length);
  let hammerIn = -1;
  const hideHammer = (i) => { if (i === hammerIn) return; hammerIn = i; presents.forEach((p, k) => p.setItem(k === i ? makeHammerItem() : makeCane())); };
  const validPresent = (i) => Number.isInteger(i) && i >= 0 && i < presents.length;
  hideHammer(validPresent(saved?.gingerHammerIn) ? saved.gingerHammerIn : pickPresent());
  const solidAt = new THREE.Vector3();
  // ---- Door state ----
  let doorOpen = false, doorA = 0;
  const setDoor = () => { const e = doorA * doorA * (3 - 2 * doorA); hinge.rotation.y = e * Math.PI * 0.5; };

  const folk = createGingerFolk(root, F, saved?.gingerFolkDead, rects, circles, {
    skipEntrance: saved?.gingerFolkSpawned ?? (folkAngry || presents.some((p) => p.opened) || (Array.isArray(saved?.gingerFolkDead) && saved.gingerFolkDead.length > 0) || Array.isArray(saved?.gingerFolkWalkers)),
    savedWalkers: saved?.gingerFolkWalkers,
    savedGuards: saved?.gingerFolkGuards,
    solid: (w, r) => {
      const [x, z] = toWorld(w.x, w.z); solidAt.set(x, floorY, z);
      for (const p of presents) p.pushOut(solidAt, r, floorY);
      if (solidAt.x !== x || solidAt.z !== z) [w.x, w.z] = toLocal(solidAt.x, solidAt.z);
    },
    onOven: (amount) => { ovenDoorTarget = amount; },
    onCalm: () => { folkAngry = false; },
    onFrontDoor: (open) => { doorOpen = !!open; },
    frontDoorOpen: () => doorA > 0.88,
    ifDoorOpen: (fn) => { const was = doorA; doorA = 1; fn(); doorA = was; }, // what would be solid with the door open
  });
  folk.setAngry(folkAngry);
  root.updateMatrixWorld(true);
  trophyShell.visible = true;
  trophyGlass.visible = !caseBroken;
  glassShards.visible = caseBroken;
  goldenGumdrop.visible = !gumdropTaken;
  trophyLight.intensity = gumdropTaken ? 0 : 1.0; // off by brightness, not by hiding: changing how many lights there are freezes the game while every material recompiles

  const trophyRay = new THREE.Raycaster();
  const gumdropAim = new THREE.Vector3();
  return {
    punch(ray, maxDistance = 2.2, hasHammer = false) {
      if (caseBroken || gumdropTaken) return false;
      if (!hasHammer) return false;
      trophyRay.ray.copy(ray); trophyRay.near = 0; trophyRay.far = maxDistance;
      if (!trophyRay.intersectObject(trophyGlass, true).length) return false;
      caseBroken = true; breakAnim = 0; trophyGlass.visible = false; glassShards.visible = true;
      for (const shard of glassShards.children) { shard.position.copy(shard.userData.start); shard.rotation.x = 0; }
      // Smashing the family trophy case is an immediate alarm, even if the
      // player has left all of their presents alone: more of them storm out of the oven.
      folkAngry = true; folk.alarm();
      return true;
    },
    presents,
    presentLook(ray) { // the closest sealed one being looked at
      if (!indoors(ray.origin)) return null;
      let best = null, bd = Infinity;
      for (const p of presents) { const d = p.look(ray); if (d < bd) { bd = d; best = p; } }
      return best;
    },
    openPresent(ray) {
      if (!this.presentLook(ray)?.open()) return false;
      folkAngry = true; folk.setAngry(true); // opening one alerts the whole family
      return true;
    },
    // What's floating over an open one the player is looking at: 'hammer', 'candyCane' or null.
    giftItemLook(ray) {
      const i = indoors(ray.origin) ? presents.findIndex((p) => p.lookItem(ray)) : -1;
      return i < 0 ? null : i === hammerIn ? 'hammer' : 'candyCane';
    },
    takeGiftItem(ray) {
      const what = this.giftItemLook(ray);
      return what && presents.find((p) => p.lookItem(ray)).take() ? what : null;
    },
    caseLook(ray, maxDistance = 2.7) {
      if (caseBroken || gumdropTaken) return false;
      trophyRay.ray.copy(ray); trophyRay.near = 0; trophyRay.far = maxDistance;
      return trophyRay.intersectObject(trophyGlass, true).length > 0;
    },
    gumdropLook(ray, maxDistance = 8) {
      if (!caseBroken || gumdropTaken) return false;
      // Aim at the visible gumdrop rather than the prize group's origin down on the pedestal.
      gumdropAim.set(0, 1.69, 0.02);
      goldenGumdrop.localToWorld(gumdropAim);
      const along = gumdropAim.clone().sub(ray.origin).dot(ray.direction);
      return along > 0 && along < maxDistance && ray.distanceToPoint(gumdropAim) < 0.7;
    },
    takeGumdrop() {
      if (!caseBroken || gumdropTaken) return false;
      gumdropTaken = true; goldenGumdrop.visible = false; trophyLight.intensity = 0; return true;
    },
    save: () => ({ gingerCaseBroken: caseBroken, goldenGumdropTaken: gumdropTaken, gingerChests: presents.map((p) => p.save()), gingerHammerIn: hammerIn, gingerFolkAngry: folkAngry, gingerFolkDead: folk.deadList, gingerFolkSpawned: folk.spawned, gingerFolkWalkers: folk.walkerState, gingerFolkGuards: folk.guardState }),
    restoreFolk(state) {
      if (validPresent(state?.gingerHammerIn)) hideHammer(state.gingerHammerIn);
      if (Array.isArray(state?.gingerChests)) presents.forEach((p, i) => p.restore(state.gingerChests[i]));
      folk.restoreWalkers(state?.gingerFolkWalkers);
      folk.restoreGuards(state?.gingerFolkGuards);
    },
    setOnAttack(fn) { folk.setOnAttack(fn); },
    // the house as it was before any raid: case whole, gumdrop on show, presents wrapped, family calm.
    resetAll() {
      caseBroken = false; breakAnim = -1; gumdropTaken = false;
      trophyShell.visible = true; trophyGlass.visible = true; glassShards.visible = false;
      for (const shard of glassShards.children) { shard.position.copy(shard.userData.start); shard.rotation.x = 0; }
      goldenGumdrop.visible = true; trophyLight.intensity = 1.0;
      for (const p of presents) p.restore({ opened: false });
      hideHammer(pickPresent());
      folkAngry = false; folk.reset();
      ovenDoorAmount = ovenDoorTarget = 0; if (ovenDoor) ovenDoor.rotation.x = 0;
    },
    calmFolk() { folkAngry = false; folk.setAngry(false); },
    setWorldCollision(fn) { folk.setWorldCollision(fn); },
    pushFolk(p, radius) { folk.pushOut(p, radius); },
    punchFolk(ray, damage, maxT) { const r = folk.punch(ray, damage, maxT); if (r) { folkAngry = true; } return r; },
    pushOut(p, r, feet = p.y - 1.7) {
      if (Math.abs(p.x - HX) > 30 || Math.abs(p.z - HZ) > 30) return;
      let [lx, lz] = toLocal(p.x, p.z);
      const doorRect = doorA < 0.5 ? [-DW / 2, DW / 2, FZ - T / 2, FZ + T / 2] : [-DW / 2, -DW / 2 + 0.3, FZ - leafW, FZ];
      for (const box of [...rects, doorRect]) {
        if (caseBroken && box === trophyRect) continue;
        const [x0, x1, z0, z1] = box;
        const ex = Math.min(lx - (x0 - r), x1 + r - lx), ez = Math.min(lz - (z0 - r), z1 + r - lz);
        if (ex > 0 && ez > 0) {
          if (ex < ez) lx = lx - (x0 - r) < x1 + r - lx ? x0 - r : x1 + r;
          else lz = lz - (z0 - r) < z1 + r - lz ? z0 - r : z1 + r;
        }
      }
      for (const [x, z, cr] of circles) {
        const dx = lx - x, dz = lz - z, d = Math.hypot(dx, dz), min = cr + r;
        if (d < min) { if (d < 1e-4) lz = z + min; else { lx = x + dx / d * min; lz = z + dz / d * min; } }
      }
      [p.x, p.z] = toWorld(lx, lz);
      for (const g of presents) g.pushOut(p, r, feet);
    },
    // The indoor floor (and the doorway threshold) are raised a little above the snow.
    groundAt(p, r = 0.3, feet = -Infinity) {
      if (Math.abs(p.x - HX) > 15 || Math.abs(p.z - HZ) > 15) return -Infinity;
      const onPresent = Math.max(...presents.map((g) => g.groundAt(p, r, feet)));
      if (onPresent > -Infinity) return onPresent;
      const [lx, lz] = toLocal(p.x, p.z);
      return Math.abs(lx) < W / 2 - T + 0.05 && Math.abs(lz) < D / 2 + 0.05 && (lz < D / 2 - T || Math.abs(lx) < DW / 2) ? root.position.y + F : -Infinity;
    },
    // A spot out in front of the door, and the door itself to look at.
    frontSpawn() { const [x, z] = toWorld(0, D / 2 + 6), [lx, lz] = toWorld(0, D / 2); return { x, z, lookX: lx, lookZ: lz }; },
    nearDoor(p) {
      const [lx, lz] = toLocal(p.x, p.z);
      return Math.hypot(lx, lz - FZ) < 2.6 && p.y - root.position.y < 5;
    },
    get doorOpen() { return doorOpen; },
    toggleDoor() { doorOpen = !doorOpen; },
    snapDoor(open) { doorOpen = !!open; doorA = doorOpen ? 1 : 0; setDoor(); },
    update(dt, p) {
      folk.update(dt, !!p && Math.hypot(p.x - HX, p.z - HZ) < 35, p);
      ovenDoorAmount += (ovenDoorTarget - ovenDoorAmount) * Math.min(1, dt * 5.5);
      if (ovenDoor) ovenDoor.rotation.x = ovenDoorAmount * Math.PI * 0.565; // all the way down, its top edge on the floor
      if (ovenGlow) ovenGlow.material.opacity = Math.min(1, ovenDoorAmount * 1.6);
      if (ovenOpen !== ovenDoorTarget > 0) {
        ovenOpen = ovenDoorTarget > 0;
        if (p && Math.hypot(p.x - HX, p.z - HZ) < 14) playDoor(ovenOpen);
      }
      if (breakAnim >= 0 && breakAnim < 1.25) {
        breakAnim = Math.min(1.25, breakAnim + dt);
        for (let i = 0; i < glassShards.children.length; i++) {
          const shard = glassShards.children[i], u = shard.userData, t = breakAnim;
          if (t < 0.72) {
            shard.position.set(u.start.x + u.vx * t, Math.max(u.end.y, u.start.y + u.vy * t - 5.5 * t * t), u.start.z + u.vz * t);
            shard.rotation.x += dt * (5 + i % 4); shard.rotation.z += dt * (3 + i % 3);
          } else {
            const k = Math.min(1, (t - 0.72) / 0.28); shard.position.lerp(u.end, k);
            shard.rotation.x += (-Math.PI / 2 - shard.rotation.x) * k;
          }
        }
      }
      const to = doorOpen ? 1 : 0;
      if (doorA === to) return;
      doorA = to > doorA ? Math.min(1, doorA + dt / 0.7) : Math.max(0, doorA - dt / 0.7);
      setDoor();
    },
  };
}
