import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PointLight } from './gfx.js';
import { outlineHeld } from './hand.js';
import { bake } from './bake.js';
import { buildCookieJoe } from './enemies.js';

// Santa's Cookie Bakery, out on the east side of the globe: a brick factory you can walk into.
// The main hall has a whole cookie assembly line: a big mixer fed by pipes from the ingredient room,
// a dough sheet, a cutter press, a tunnel oven, icing, a cooling tower, then a second line back with
// sprinkles and a packing machine. Behind the partition is the ingredient room (pantry).
// Local frame: x -12..24 (door on the west end, x = -12), z -9..9, floor at y = 0.
export const BAKERY = { x: 73, z: 40, flat: 22 };
const EX = 24; // east end: behind the ingredient room is the dark storage room (x 12..24)
const WZ = -24; // the storage room runs on south into a wing, so it covers z -24..9

let sd = 11;
const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
const tex = (S, T, draw) => {
  const c = document.createElement('canvas'); c.width = S; c.height = T;
  draw(c.getContext('2d'), S, T);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
};
const brickTex = () => tex(256, 256, (g, S) => {
  g.fillStyle = '#d8d0c4'; g.fillRect(0, 0, S, S);
  const rh = S / 8, bw = S / 4;
  for (let i = 0; i < 8; i++) for (let j = -1; j < 5; j++) {
    const x = j * bw + (i % 2) * bw / 2, k = rnd();
    g.fillStyle = `rgb(${150 + k * 50 | 0},${55 + k * 25 | 0},${40 + k * 15 | 0})`;
    g.fillRect(x + 3, i * rh + 3, bw - 6, rh - 6);
    g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(x + 6, i * rh + 5, bw * 0.5, 3);
  }
});
const tileTex = () => tex(256, 256, (g, S) => {
  g.fillStyle = '#9a9184'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const k = 236 + rnd() * 14 | 0;
    g.fillStyle = `rgb(${k},${k - 6},${k - 20})`; g.fillRect(j * 64 + 2, i * 64 + 2, 60, 60);
  }
});
const floorTex = () => tex(256, 256, (g, S) => {
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    g.fillStyle = (i + j) % 2 ? '#b8312f' : '#f3ede2'; g.fillRect(j * 128, i * 128, 128, 128);
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 3; g.strokeRect(j * 128, i * 128, 128, 128);
  }
});
const shingleTex = () => tex(256, 256, (g, S) => {
  g.fillStyle = '#5a2a24'; g.fillRect(0, 0, S, S);
  const rows = 6, rh = S / rows, cw = S / 5;
  for (let i = 0; i < rows; i++) for (let j = -1; j < 6; j++) {
    const x = j * cw + (i % 2) * cw / 2, k = rnd();
    g.fillStyle = `rgb(${120 + k * 40 | 0},${45 + k * 15 | 0},${38 + k * 10 | 0})`;
    g.beginPath(); g.moveTo(x + 2, i * rh); g.lineTo(x + 2, i * rh + rh * 0.6);
    g.quadraticCurveTo(x + cw / 2, i * rh + rh * 1.25, x + cw - 2, i * rh + rh * 0.6); g.lineTo(x + cw - 2, i * rh); g.fill();
    g.strokeStyle = 'rgba(20,10,8,0.7)'; g.lineWidth = 2; g.stroke();
  }
});
const beltTex = () => tex(64, 64, (g, S) => {
  g.fillStyle = '#2c2f33'; g.fillRect(0, 0, S, S);
  g.fillStyle = '#41464c'; g.fillRect(0, 0, 10, S);
  g.fillStyle = 'rgba(255,255,255,0.05)'; for (let i = 0; i < 30; i++) g.fillRect(rnd() * S, rnd() * S, 2, 2);
});
const doughTex = () => tex(64, 64, (g, S) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 6; i++) { g.fillStyle = '#4a2a14'; g.beginPath(); g.arc(rnd() * S, rnd() * S, 2 + rnd() * 2, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(200,170,120,0.3)'; for (let i = 0; i < 20; i++) g.fillRect(rnd() * S, rnd() * S, 3, 1);
});
const cookieTex = () => tex(128, 128, (g, S) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(120,80,40,0.35)'; g.lineWidth = 2;
  for (let i = 0; i < 5; i++) { g.beginPath(); const x = 20 + rnd() * 88, y = 20 + rnd() * 88; g.moveTo(x, y); g.lineTo(x + rnd() * 20 - 10, y + rnd() * 20 - 10); g.stroke(); }
  for (let i = 0; i < 9; i++) { g.fillStyle = '#3d2210'; g.beginPath(); g.ellipse(18 + rnd() * 92, 18 + rnd() * 92, 6, 4.5, rnd() * 3, 0, 7); g.fill(); }
});
const roofCookieTex = () => tex(256, 256, (g, S) => {
  g.fillStyle = '#c98a4b'; g.fillRect(0, 0, S, S);
  // Subtle toasted mottling and a few hairline baking cracks.
  for (let i = 0; i < 180; i++) {
    const r = 1 + rnd() * 3;
    g.fillStyle = `rgba(${rnd() > 0.45 ? '91,48,22' : '255,214,145'},${0.025 + rnd() * 0.07})`;
    g.beginPath(); g.arc(rnd() * S, rnd() * S, r, 0, Math.PI * 2); g.fill();
  }
  g.strokeStyle = 'rgba(105,55,25,0.22)'; g.lineWidth = 1.5;
  for (let i = 0; i < 8; i++) {
    const x = 35 + rnd() * 186, y = 35 + rnd() * 186;
    g.beginPath(); g.moveTo(x, y);
    g.lineTo(x + rnd() * 14 - 7, y + rnd() * 14 - 7);
    g.lineTo(x + rnd() * 22 - 11, y + rnd() * 22 - 11); g.stroke();
  }
});
const sprinkleTex = () => tex(128, 128, (g, S) => {
  g.clearRect(0, 0, S, S);
  const cols = ['#e53935', '#43a047', '#1e88e5', '#fdd835', '#ec407a', '#ffffff'];
  for (let i = 0; i < 70; i++) {
    const a = rnd() * 6.3, r = rnd() * 52, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r;
    g.save(); g.translate(x, y); g.rotate(rnd() * 3); g.fillStyle = cols[i % cols.length]; g.fillRect(-5, -1.5, 10, 3); g.restore();
  }
});
const streamTex = () => tex(32, 128, (g, S, T) => {
  g.clearRect(0, 0, S, T);
  const cols = ['#e53935', '#43a047', '#1e88e5', '#fdd835', '#ec407a'];
  for (let i = 0; i < 40; i++) { g.fillStyle = cols[i % 5]; g.fillRect(rnd() * S, rnd() * T, 3, 7); }
});

const plankTex = () => tex(128, 128, (g, S) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = `rgba(90,60,40,${0.1 + rnd() * 0.2})`; g.fillRect(0, i * 32, S, 32);
    g.fillStyle = 'rgba(30,18,10,0.7)'; g.fillRect(0, i * 32, S, 2); g.fillRect(rnd() * S, i * 32, 2, 32);
    for (let k = 0; k < 6; k++) { g.fillStyle = 'rgba(40,25,15,0.25)'; g.fillRect(rnd() * S, i * 32 + 4 + rnd() * 24, 20 + rnd() * 40, 1); }
  }
});
// A cobweb: threads fanning out from the top-left corner, with sagging rings between them.
const webTex = () => tex(256, 256, (g, S) => {
  g.clearRect(0, 0, S, S);
  g.strokeStyle = 'rgba(235,235,240,0.85)'; g.lineWidth = 1.5;
  const angs = [0.02, 0.3, 0.6, 0.9, 1.2, 1.5];
  for (const a of angs) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * S * 1.4, Math.sin(a) * S * 1.4); g.stroke(); }
  g.lineWidth = 1;
  for (let r = 18; r < S * 1.3; r += 16 + r * 0.08) {
    g.beginPath();
    angs.forEach((a, i) => {
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (!i) g.moveTo(x, y);
      else { const m = (a + angs[i - 1]) / 2, rr = r * 0.9; g.quadraticCurveTo(Math.cos(m) * rr, Math.sin(m) * rr, x, y); }
    });
    g.stroke();
  }
});
// Planar UVs in metres (by face direction), so textures keep their size on any piece.
function meterUV(geo, tile = 1) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); } else if (ay >= az) { u = p.getX(i); v = p.getZ(i); } else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u / tile; uv[i * 2 + 1] = v / tile;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}
// A little hand-made wobble, so nothing is perfectly straight.
function wobble(geo, amt, s = rnd() * 10) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i, x + Math.sin(y * 2.1 + z * 1.3 + s) * amt, y + Math.sin(x * 1.7 + z * 2.3 + s * 1.7) * amt * 0.6, z + Math.sin(x * 2.6 + y * 1.4 + s * 0.6) * amt);
  }
  geo.computeVertexNormals();
  return geo;
}
export function createBakery(scene) {
  const root = new THREE.Group();
  root.position.set(BAKERY.x, 0, BAKERY.z);
  scene.add(root);

  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });
  const belt = beltTex(), dough = doughTex(), stream = streamTex();
  const M = {
    brick: std({ map: brickTex() }),
    plaster: std({ map: tileTex() }),
    floor: std({ map: floorTex(), roughness: 0.5 }),
    roof: std({ map: shingleTex() }),
    snow: std({ color: 0xf8fbff, roughness: 1 }),
    wood: std({ color: 0x8a5a36 }),
    steel: std({ color: 0xb9c2ca, roughness: 0.35, metalness: 0.45 }),
    dark: std({ color: 0x33393f, roughness: 0.6, metalness: 0.3 }),
    paint: std({ vertexColors: true, roughness: 0.6 }),
    matte: std({ vertexColors: true, roughness: 1 }), // dusty shelf stock: no shiny glare under the lanterns
    belt: std({ map: belt, roughness: 0.9 }),
    dough: std({ map: dough, color: 0xf1d9a8, roughness: 0.9 }),
    glow: std({ color: 0xffa040, emissive: 0xff6a10, emissiveIntensity: 1.6, side: THREE.DoubleSide }),
    window: std({ color: 0xffd47b, emissive: 0xffa52f, emissiveIntensity: 0.6, roughness: 0.25 }),
    frost: std({ color: 0xcfe9f7, roughness: 0.3, metalness: 0.2 }),
    stream: new THREE.MeshBasicMaterial({ map: stream, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }),
  };
  belt.repeat.set(1, 1); stream.repeat.set(1, 1);
  const col = new THREE.Color();
  // Add a piece: geometry, material (or a colour for the shared painted material), position, rotation.
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, parent = root) => {
    if (typeof m === 'number') {
      col.set(m);
      const n = geo.attributes.position.count, c = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
      geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
      m = M.paint;
    }
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz);
    parent.add(mesh);
    return mesh;
  };
  const small = (mesh) => { mesh.userData.noInk = true; return mesh; };
  const B = (w, h, d, sx = 1, sy = 1, sz = 1) => new THREE.BoxGeometry(w, h, d, sx, sy, sz);
  const C = (rt, rb, h, seg = 14) => new THREE.CylinderGeometry(rt, rb, h, seg);
  // Solid boxes the player bumps into, in local coordinates: [x0, z0, x1, z1].
  const solids = [];
  let joeSpot = { x: 22.55, z: 6.65, ry: -1.72 }; // Cookie Joe's hiding place, picked inside the shelf maze below
  const solid = (x0, z0, x1, z1) => solids.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]);
  // Tops that can be landed on in the storage-room parkour course.
  const storePlatforms = [], storeLadders = [];
  const platform = (x0, z0, x1, z1, y) => storePlatforms.push({
    x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), y,
  });
  // Raised course pieces need height-aware sides. Ordinary `solids` extend up
  // from the floor, so using those for rafters would also block the aisles
  // underneath them.
  const storeCourseSolids = [];
  // The plank stairs up to the rafters: on one, the boards at its top don't block, and a stride can take two steps.
  const storeStairs = [];
  const onStairs = (x, z, feetY) => storeStairs.some((s) => x > s.x0 - 0.22 && x < s.x1 + 0.22 && z > s.z0 && z < s.z1 && feetY > s.low - 0.1);
  const courseSolid = (x0, z0, x1, z1, y0, y1) => storeCourseSolids.push({
    x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1),
    y0: Math.min(y0, y1), y1: Math.max(y0, y1),
  });
  // A roof truss's beam: something to stand on, with its king post in the way in the middle. `high`: the bakers don't
  // plan routes over these, since they cross above the boards.
  const TRUSS = 9.55; // height of the beams' tops
  const trussTop = (x0, z0, x1, z1, posts = []) => {
    platform(x0, z0, x1, z1, TRUSS); storePlatforms[storePlatforms.length - 1].high = true;
    // Its sides only count for someone nearly up there (y0 is where their eyes are), not for heads bobbing underneath.
    storeCourseSolids.push({ x0, z0, x1, z1, y0: 10.2, y1: TRUSS - 0.24 });
    for (const [x, z] of posts) courseSolid(x, z, x, z, TRUSS, 13); // thin, so there is just room to edge past
  };
  // A wall box with brick outside and tile inside (the tile face is a thin panel on the inner side).
  const wall = (x0, z0, x1, z1, y0, y1, innerDir) => {
    const w = x1 - x0, d = z1 - z0, h = y1 - y0;
    add(wobble(meterUV(B(w, h, d, Math.ceil(w), 2, Math.ceil(d)), 2), 0.015), M.brick, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    if (innerDir) {
      const [ix, iz] = innerDir, t = 0.04;
      const pw = ix ? t : w, pd = iz ? t : d, ph = Math.min(h, 9.45 - y0);
      if (ph > 0) add(meterUV(B(pw, ph, pd), 1), M.plaster, (x0 + x1) / 2 + ix * (Math.abs(w) / 2 + t / 2), y0 + ph / 2, (z0 + z1) / 2 + iz * (Math.abs(d) / 2 + t / 2));
    }
    solid(x0, z0, x1, z1);
  };

  // ================= The building =================
  const H = 9.5, T = 0.4, DOOR_Z0 = 5.25, DOOR_Z1 = 6.55;
  const LONG_WINDOW_X = [-8.4, -2.8, 2.8, 8.4, 14, 19.6]; // the last two are outside-only, on the storage room
  wall(-12.2, -9.2, 12.2, -8.8, 0, H, [0, 1]);   // south wall
  wall(-12.2, 8.8, 12.2, 9.2, 0, H, [0, -1]);    // north wall
  wall(12.2, 8.8, EX + 0.2, 9.2, 0, H, null);      // storage room: bare brick
  wall(11.8, WZ - 0.2, 12.2, -9.2, 0, H, null);    // the storage wing's west wall
  wall(11.8, WZ - 0.2, EX + 0.2, WZ + 0.2, 0, H, null); // and its south wall
  wall(EX - 0.2, WZ + 0.2, EX + 0.2, 8.8, 0, H, null); // east wall, all the way down the wing
  // Wall between the ingredient room and the storage room, with a small door (z 5.25..6.55, 2.6 tall).
  wall(11.8, -8.8, 12.2, DOOR_Z0, 0, H, [-1, 0]);
  wall(11.8, DOOR_Z1, 12.2, 8.8, 0, H, [-1, 0]);
  add(meterUV(B(T, H - 2.6, DOOR_Z1 - DOOR_Z0), 2), M.brick, 12, 2.6 + (H - 2.6) / 2, (DOOR_Z0 + DOOR_Z1) / 2);
  for (const z of [DOOR_Z0, DOOR_Z1]) add(B(0.55, 2.7, 0.12), M.wood, 12, 1.35, z);
  add(B(0.55, 0.14, DOOR_Z1 - DOOR_Z0 + 0.24), M.wood, 12, 2.67, (DOOR_Z0 + DOOR_Z1) / 2);
  // West wall with the big front door opening (z -1.7..1.7, 3.8 tall).
  wall(-12.2, -8.8, -11.8, -1.7, 0, H, [1, 0]);
  wall(-12.2, 1.7, -11.8, 8.8, 0, H, [1, 0]);
  add(meterUV(B(T, H - 3.8, 3.4), 2), M.brick, -12, 3.8 + (H - 3.8) / 2, 0);
  // Partition between the hall and the ingredient room, with a doorway (z -1.3..1.3, 3 tall).
  wall(4.8, -8.8, 5.2, -1.3, 0, H, null);
  wall(4.8, 1.3, 5.2, 8.8, 0, H, null);
  add(meterUV(B(T, H - 3, 2.6), 1), M.plaster, 5, 3 + (H - 3) / 2, 0);
  for (const s of [-1, 1]) for (const fx of [4.75, 5.25]) {
    add(meterUV(B(0.06, H, 7.5)), M.plaster, fx, H / 2, s * 5.05); // tile both faces of the partition
  }
  for (const s of [-1, 1]) add(B(0.18, 3.1, 0.5), M.wood, 5, 1.55, s * 1.4); // door frame
  add(B(0.5, 0.2, 3.2), M.wood, 5, 3.05, 0);
  // Floor tiles.
  add(meterUV(new THREE.PlaneGeometry(23.6, 17.6).rotateX(-Math.PI / 2), 1.2), M.floor, 0, 0.015, 0).userData.noInk = true;
  // Gable ends and roof.
  const gable = new THREE.Shape([new THREE.Vector2(-9.2, 0), new THREE.Vector2(9.2, 0), new THREE.Vector2(0, 3.2)]);
  for (const s of [-1, 1]) {
    const g = new THREE.ExtrudeGeometry(gable, { depth: T, bevelEnabled: false }).translate(0, 0, -T / 2).rotateY(Math.PI / 2);
    g.attributes.uv.array.forEach((v, i, a) => { a[i] = v / 2; });
    add(g, M.brick, s < 0 ? -12 : EX, H, 0);
  }
  { // brick gable over the storage room's wall, so it's closed off from the bright rooms
    const g = new THREE.ExtrudeGeometry(gable, { depth: T, bevelEnabled: false }).translate(0, 0, -T / 2).rotateY(Math.PI / 2);
    g.attributes.uv.array.forEach((v, i, a) => { a[i] = v / 2; });
    add(g, M.brick, 12, H, 0);
  }
  const RL = EX + 12 + 1.4, RX = (EX - 12) / 2; // roof length and middle
  const a = Math.atan2(3.2, 9.2), L = Math.hypot(9.2, 3.2) + 0.8;
  for (const s of [-1, 1]) {
    const cz = s * Math.cos(a) * L / 2, cy = H + 3.2 - Math.sin(a) * L / 2 + 0.14;
    add(meterUV(B(RL, 0.28, L, 9, 1, 3), 2.2), M.roof, RX, cy, cz, s * a);
    add(wobble(B(RL - 0.2, 0.22, L - 0.5, 18, 1, 4), 0.05), M.snow, RX, cy + 0.22, cz - s * 0.1, s * a);
  }
  add(wobble(C(0.32, 0.32, RL, 10).rotateZ(Math.PI / 2), 0.03), M.snow, RX, H + 3.45, 0);
  // The storage wing's own gable roof, its ridge running south from under the main roof.
  const WX = (11.8 + EX + 0.2) / 2, WHW = (EX + 0.2 - 11.8) / 2, WRISE = 2.6, WN = -6.5;
  // Height of the sloping roof's underside.
  const roofY = (x, z) => (z < -9 ? H + WRISE * (1 - Math.abs(x - WX) / WHW) : H + 3.2 * (1 - Math.abs(z) / 9.2));
  {
    const a2 = Math.atan2(WRISE, WHW), L2 = Math.hypot(WHW, WRISE) + 0.7, LZ = WN - (WZ - 0.7), cz = (WN + WZ - 0.7) / 2;
    for (const s of [-1, 1]) {
      const cx = WX + s * Math.cos(a2) * L2 / 2, cy = H + WRISE - Math.sin(a2) * L2 / 2 + 0.14;
      add(meterUV(B(L2, 0.28, LZ, 3, 1, 9), 2.2), M.roof, cx, cy, cz, 0, 0, -s * a2);
      add(wobble(B(L2 - 0.5, 0.22, LZ - 0.2, 4, 1, 18), 0.05), M.snow, cx - s * 0.1, cy + 0.22, cz - 0.1, 0, 0, -s * a2);
    }
    add(wobble(C(0.32, 0.32, LZ, 10).rotateX(Math.PI / 2), 0.03), M.snow, WX, H + WRISE + 0.25, cz);
    // Brick gable ends: the south face, and one at the old wall line so the wing's attic is closed off.
    const wg = new THREE.Shape([new THREE.Vector2(-WHW, 0), new THREE.Vector2(WHW, 0), new THREE.Vector2(0, WRISE)]);
    for (const z of [WZ, -9]) {
      const g = new THREE.ExtrudeGeometry(wg, { depth: T, bevelEnabled: false }).translate(0, 0, -T / 2);
      g.attributes.uv.array.forEach((v, i, a) => { a[i] = v / 2; });
      add(g, M.brick, WX, H, z);
    }
    // Trusses across the wing.
    for (let z = -11.5; z > WZ + 1; z -= 4.2) {
      add(B(WHW * 2, 0.3, 0.25), M.wood, WX, H - 0.1, z);
      add(B(0.25, WRISE, 0.22), M.wood, WX, H + WRISE / 2, z);
      trussTop(WX - WHW, z - 0.125, WX + WHW, z + 0.125, [[WX, z]]);
    }
    courseSolid(11.8, -9.2, EX + 0.2, -8.8, H + 0.2, H + 4); // the brick gable between the two attics
  }
  // Roof trusses inside.
  for (const x of [-8, -3, 2, 8, 16, 20.5]) {
    add(B(0.25, 0.3, 18), M.wood, x, H - 0.1, 0);
    for (const s of [-1, 1]) add(B(0.22, 0.25, 9.6), M.wood, x, H + 1.55, s * 4.5, s * a);
    add(B(0.22, 3.1, 0.25), M.wood, x, H + 1.5, 0);
    trussTop(x - 0.125, -9, x + 0.125, 9, [[x, 0]]);
  }
  // Hanging factory lamps under the trusses, and warm lights so it's bright inside even at night.
  const bulbM = new THREE.MeshBasicMaterial({ color: 0xfff1c8 }), shadeM = std({ color: 0x2f5a3c, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide });
  for (const x of [-8, -3, 2, 8]) for (const z of [-3.2, 3.2]) {
    small(add(C(0.02, 0.02, 1.2, 5), M.dark, x, H - 0.85, z));
    add(new THREE.CylinderGeometry(0.12, 0.6, 0.45, 14, 1, true), shadeM, x, H - 1.6, z);
    small(add(new THREE.SphereGeometry(0.2, 12, 8), bulbM, x, H - 1.78, z));
  }
  for (const [x, z] of [[-7.5, 0], [-0.5, 0], [7.5, 0]]) {
    const l = new PointLight(0xfff0d0, 18, x > 5 ? 9.5 : 15.5, 1.2);
    l.position.set(x, H - 2, z); root.add(l);
  }
  // Two brick chimneys with snow caps.
  for (const [x, z] of [[-4.5, 3.5], [6, -4]]) {
    add(meterUV(B(1.1, 3.6, 1.1), 2), M.brick, x, H + 3.2, z);
    add(wobble(B(1.3, 0.25, 1.3, 3, 1, 3), 0.04), M.snow, x, H + 5.1, z);
  }
  // Glowing windows on the long walls.
  for (const s of [-1, 1]) for (const x of LONG_WINDOW_X) {
    if (s < 0 && x > 12) continue; // the storage wing joins on here
    const z = s * 9.25;
    add(B(1.9, 1.9, 0.12), M.wood, x, 3.4, z);
    small(add(B(1.6, 1.6, 0.05), M.window, x, 3.4, z + s * 0.05));
    add(B(0.08, 1.6, 0.08), M.wood, x, 3.4, z + s * 0.09);
    add(B(1.6, 0.08, 0.08), M.wood, x, 3.4, z + s * 0.09);
    add(wobble(B(2.1, 0.14, 0.4, 4, 1, 1), 0.02), M.snow, x, 4.4, z + s * 0.15);
  }
  addExterior();
  // A full wreath facing out (-x): leafy pine clusters and needles round a dark ring, red berries,
  // little pinecones, a dusting of snow along the top and a red ribbon bow at the bottom.
  function wreath(x, y, z, seed) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = -Math.PI / 2; root.add(g);
    const put = (geo, m, px, py, pz, rx = 0, ry = 0, rz = 0, parent = g) => add(geo, m, px, py, pz, rx, ry, rz, parent); // every piece hangs on the wreath, not the floor
    let sd = 977 + seed * 131; const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const R = 0.42, greens = [0x245f30, 0x2f7a3e, 0x3a8a48, 0x1d4f28];
    put(new THREE.TorusGeometry(R, 0.11, 8, 22), 0x1b4626, 0, 0, 0, 0, 0, 0, g);
    for (let i = 0; i < 30; i++) {
      const a = i / 30 * Math.PI * 2 + rr() * 0.15, r = R + (i % 3 - 1) * 0.07;
      const c = put(wobble(new THREE.IcosahedronGeometry(0.085, 0), 0.02), greens[i % 4], Math.cos(a) * r, Math.sin(a) * r, 0.04 + rr() * 0.05, 0, 0, a + rr());
      c.scale.set(1.25, 0.75, 0.6);
      if (i % 2) small(c);
    }
    for (let i = 0; i < 44; i++) { // needles poking out both edges
      const a = i / 44 * Math.PI * 2 + rr() * 0.1, out = i % 2 ? 1 : -1, r = R + out * 0.15;
      small(put(new THREE.ConeGeometry(0.018, 0.13, 4), greens[(i + 1) % 4], Math.cos(a) * r, Math.sin(a) * r, 0.03 + rr() * 0.04, 0, 0, a - Math.PI / 2 * out + (rr() - 0.5) * 0.6));
    }
    for (let i = 0; i < 7; i++) { // berry clusters
      const a = Math.PI * 0.15 + i / 7 * Math.PI * 1.7 + 0.2, r = R + (i % 2 ? 0.06 : -0.05);
      for (let j = 0; j < 3; j++) small(put(new THREE.SphereGeometry(0.032, 7, 5), j ? 0xc4161c : 0xe0242a, Math.cos(a) * r + (j - 1) * 0.04, Math.sin(a) * r + (j === 1 ? 0.04 : 0), 0.12));
    }
    for (const a of [0.55, 2.6, 4.1]) { // pinecones
      const pc = put(wobble(new THREE.ConeGeometry(0.05, 0.13, 7, 3), 0.008), 0x6b4226, Math.cos(a) * R, Math.sin(a) * R, 0.12, Math.PI / 2 - 0.4, 0, a);
      small(put(new THREE.SphereGeometry(0.05, 7, 4), 0x7d5030, 0, 0.06, 0, 0, 0, 0, pc));
    }
    for (let i = 0; i < 6; i++) { // snow resting along the top
      const a = Math.PI * 0.2 + i / 5 * Math.PI * 0.6, r = R + (rr() - 0.5) * 0.08;
      const d = small(put(new THREE.SphereGeometry(0.06, 8, 5), M.snow, Math.cos(a) * r, Math.sin(a) * r + 0.06, 0.07));
      d.scale.set(1.4, 0.5, 1);
    }
    // Ribbon bow: two loops, a knot and two notched tails.
    const bow = 0xc62828, by = -R - 0.02;
    for (const sx of [-1, 1]) {
      const loop = put(new THREE.TorusGeometry(0.075, 0.03, 6, 12), bow, sx * 0.09, by + 0.02, 0.16, 0, 0, sx * 0.35);
      loop.scale.set(1.3, 0.8, 0.6);
      const tail = put(B(0.07, 0.24, 0.025), bow, sx * 0.07, by - 0.14, 0.15, 0, 0, sx * 0.3);
      small(put(new THREE.ConeGeometry(0.045, 0.05, 3), 0x9a1b1f, 0, -0.12, 0, Math.PI, 0, 0, tail));
    }
    put(new THREE.SphereGeometry(0.045, 8, 6), 0xa81f22, 0, by + 0.02, 0.18).scale.set(1, 0.8, 0.7);
  }
  // Front: door frame, a striped awning and wreaths.
  add(B(0.25, 0.3, 4), M.wood, -12.25, 3.95, 0);
  for (const s of [-1, 1]) add(B(0.25, 3.9, 0.3), M.wood, -12.25, 1.95, s * 1.85);
  for (let i = 0; i < 6; i++) {
    const z = -2.1 + i * 0.7 + 0.35;
    add(B(1.3, 0.08, 0.7), i % 2 ? 0xffffff : 0xc62828, -12.85, 4.35, z, 0, 0, -0.35);
  }
  for (const s of [-1, 1]) {
    wreath(-12.32, 2.6, s * 2.9, s);
  }

  // A red-and-cream bakery path that is crisp at the door, then sinks into and fades into the snow.
  // Vertex colours let all of the little paving stones bake into the same scenery mesh.
  const pathRed = new THREE.Color(0xb72d31), pathCream = new THREE.Color(0xffedcf), pathSnow = new THREE.Color(0xf7fbff);
  {
    // Further from the door the stones get patchier: some missing, some knocked askew or half buried,
    // a few strays out to the sides, with snow drifting over the gaps.
    let sd = 7331;
    const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let row = 0; row < 17; row++) {
      const far = Math.max(0, (row - 2) / 14), x = -13.05 - row * 0.82;
      for (let lane = -2; lane <= 2; lane++) {
        const side = Math.abs(lane) === 2;
        const keep = side ? (row > 3 && rr() < 0.12 + far * 0.15) : rr() < 1 - far * (lane === 0 ? 0.75 : 0.9);
        if (!keep) {
          // A little drift of snow where a stone is missing.
          if (!side && row > 3 && rr() < 0.35) {
            const d = add(new THREE.SphereGeometry(0.4, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0xf7fbff, x + (rr() - 0.5) * 0.5, -0.02, lane * 1.02 + (rr() - 0.5) * 0.4);
            d.scale.set(1 + rr() * 0.6, 0.18 + rr() * 0.1, 0.8 + rr() * 0.5); d.rotation.y = rr() * 3; d.userData.noInk = true;
          }
          continue;
        }
        const base = (row + lane + 10) % 2 ? pathRed : pathCream;
        const c = base.clone().lerp(pathSnow, far * (0.25 + rr() * 0.3));
        const j = 0.04 + far * 0.25, sink = far * (0.02 + rr() * 0.07);
        const stone = add(wobble(B(0.76, 0.07, 0.98, 2, 1, 2), 0.018), c.getHex(),
          x + (rr() - 0.5) * j, 0.045 - sink, lane * 1.02 + (rr() - 0.5) * j * 1.3, (rr() - 0.5) * far * 0.12, (rr() - 0.5) * far * 0.9, (rr() - 0.5) * far * 0.12);
        stone.userData.noInk = true;
      }
    }
  }

  // ================= Outside details =================
  // Stone base, corner stones, shuttered windows with flower boxes, gingerbread icing under the eaves,
  // candy-cane door posts, lanterns, a round gable window and a giant cookie standing on the roof.
  function addExterior() {
    const stone = 0x8b8f96, quoin = 0xd8cfc0, red = 0xb3262b, white = 0xffffff, green = 0x2f6b3a;
    // Stone base, a little proud of the brick (skipping the door).
    add(meterUV(B(EX + 12.8, 0.9, 0.2), 1), stone, RX, 0.45, 9.3);
    add(meterUV(B(24.4, 0.9, 0.2), 1), stone, -0.1, 0.45, -9.3);
    add(meterUV(B(0.2, 0.9, 9.4 - WZ), 1), stone, EX + 0.3, 0.45, (9.4 + WZ) / 2);
    add(meterUV(B(0.2, 0.9, -9.2 - WZ + 0.2), 1), stone, 11.7, 0.45, (-9.4 + WZ) / 2);
    add(meterUV(B(EX - 11.4, 0.9, 0.2), 1), stone, (11.6 + EX + 0.4) / 2, 0.45, WZ - 0.3);
    for (const s of [-1, 1]) add(meterUV(B(0.2, 0.9, 7.0), 1), stone, -12.3, 0.45, s * 5.3);
    add(B(0.3, 0.12, EX + 13), 0x6d7178, RX, 0.95, 9.33).rotation.set(0, Math.PI / 2, 0);
    add(B(0.3, 0.12, 24.6), 0x6d7178, -0.1, 0.95, -9.33).rotation.set(0, Math.PI / 2, 0);
    // Corner stones stacked up each corner.
    for (const cx of [-1, 1]) for (const cz of [-1, 1]) for (let i = 0; i < 9; i++) {
      const y = 1.3 + i * 0.95, big = i % 2 === 0, Zc = cx > 0 && cz < 0 ? WZ - 0.2 : cz * 9.2;
      add(B(big ? 0.9 : 0.6, 0.8, 0.12), quoin, (cx < 0 ? -12.2 : EX + 0.2) - cx * (big ? 0.45 : 0.3), y, Zc + cz * 0.07);
      add(B(0.12, 0.8, big ? 0.6 : 0.9), quoin, cx < 0 ? -12.27 : EX + 0.27, y, Zc - cz * (big ? 0.3 : 0.45));
    }
    // A window on an outside wall: frame, glow, cross bars, red shutters, a flower box with snow and berries.
    // (x, z) on the wall face, (nx, nz) the outward direction.
    const win = (x, y, z, nx, nz, full = true) => {
      const ry = Math.atan2(nx, nz), tx = nz, tz = -nx; // tangent along the wall
      const at = (u, out) => [x + tx * u + nx * out, z + tz * u + nz * out];
      let [px, pz] = at(0, 0);
      if (full) {
        add(B(1.9, 1.9, 0.12), M.wood, px, y, pz, 0, ry);
        [px, pz] = at(0, 0.05); small(add(B(1.6, 1.6, 0.05), M.window, px, y, pz, 0, ry));
        [px, pz] = at(0, 0.09); add(B(0.08, 1.6, 0.08), M.wood, px, y, pz, 0, ry); add(B(1.6, 0.08, 0.08), M.wood, px, y, pz, 0, ry);
      }
      for (const sd of [-1, 1]) {
        [px, pz] = at(sd * 1.35, 0.08);
        add(B(0.7, 1.9, 0.08), red, px, y, pz, 0, ry);
        for (const dy of [-0.5, 0, 0.5]) { [px, pz] = at(sd * 1.35, 0.13); add(B(0.5, 0.06, 0.04), 0x7d1a1e, px, y + dy, pz, 0, ry); }
        [px, pz] = at(sd * 1.35, 0.14); small(add(new THREE.SphereGeometry(0.1, 8, 6), white, px, y + 0.75, pz)); // heart-ish knob of icing
      }
      [px, pz] = at(0, 0.3); add(B(2.0, 0.35, 0.4), 0x6b4226, px, y - 1.15, pz, 0, ry);
      for (let k = -2; k <= 2; k++) {
        [px, pz] = at(k * 0.38, 0.3);
        add(wobble(new THREE.IcosahedronGeometry(0.2, 0), 0.03), green, px, y - 0.88, pz);
        // A soft cap of snow sitting right on top of each bush.
        const cap = add(wobble(new THREE.SphereGeometry(0.19, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0.015), M.snow, px, y - 0.76, pz, 0, k * 1.3);
        cap.scale.set(1 + (k & 1) * 0.08, 0.5, 0.95);
        if (k % 2 === 0) { [px, pz] = at(k * 0.38 + 0.08, 0.45); small(add(new THREE.SphereGeometry(0.06, 6, 4), red, px, y - 0.78, pz)); }
      }
    };
    // Front windows either side of the door, and dress up the long walls' windows the same way.
    for (const z of [-5.9, 5.9]) win(-12.25, 2.6, z, -1, 0);
    for (const s of [-1, 1]) for (const x of LONG_WINDOW_X) if (s > 0 || x < 12) win(x, 3.4, s * 9.25, 0, s, false);
    // A second, slightly more formal row fills the broad brick upper storey. Keeping the same
    // warm panes, red shutters and snowy boxes makes them feel like part of the toy-town bakery.
    for (const s of [-1, 1]) for (const x of [-8.4, -2.8, 2.8, 8.4, 14, 19.6]) {
      if (s < 0 && x > 10) continue; // this face is covered by the projecting storage wing
      win(x, 7.05, s * 9.25, 0, s);
    }
    // Two upper front windows break up the tall gable wall without crowding the cookie crest.
    for (const z of [-5.6, 5.6]) win(-12.25, 6.65, z, -1, 0);
    // Shuttered windows on the storage wing (glowing from outside only, like the storage room's).
    for (const z of [-13.5, -19.5]) win(11.55, 3.4, z, -1, 0);
    for (const x of [15, 21]) win(x, 3.4, WZ - 0.25, 0, -1);
    for (const z of [-13.5, -19.5]) win(11.55, 6.9, z, -1, 0);
    for (const x of [15, 21]) win(x, 6.9, WZ - 0.25, 0, -1);

    // Red-and-cream cookie tiles form a cheerful belt course between the two floors.
    const tileBand = (x, z, nx, nz, count, step) => {
      const tx = nz, tz = -nx;
      for (let i = 0; i < count; i++) {
        const u = (i - (count - 1) / 2) * step;
        add(B(step * 0.82, 0.28, 0.1), i % 2 ? 0xffedcf : red,
          x + tx * u + nx * 0.08, 5.25, z + tz * u + nz * 0.08, 0, Math.atan2(nx, nz));
      }
    };
    // Each band stops short of the corner stones instead of running into them.
    tileBand(-12.25, 0, -1, 0, 19, 0.82);
    tileBand(RX, 9.25, 0, 1, 41, 0.82);
    tileBand(0.25, -9.25, 0, -1, 27, 0.82);
    // Gingerbread icing drips hanging along both eaves.
    for (const s of [-1, 1]) {
      add(B(EX + 13.2, 0.16, 0.12), white, RX, H + 0.05, s * 9.45);
      for (let x = -12.3; x <= EX + 0.3; x += 0.55) {
        const big = Math.round(x / 0.55) % 2 === 0;
        small(add(new THREE.SphereGeometry(big ? 0.17 : 0.12, 8, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), white, x, H - 0.02, s * 9.45)).scale.y = big ? 1.8 : 1.3;
      }
    }
    // And along the wing's two eaves.
    for (const x of [11.55, EX + 0.45]) {
      add(B(0.12, 0.16, -9.4 - WZ), white, x, H + 0.05, (-9.4 + WZ) / 2);
      for (let z = -9.6; z >= WZ - 0.2; z -= 0.55) {
        const big = Math.round(z / 0.55) % 2 === 0;
        small(add(new THREE.SphereGeometry(big ? 0.17 : 0.12, 8, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), white, x, H - 0.02, z)).scale.y = big ? 1.8 : 1.3;
      }
    }

    // Icing trim up the front gable edges, a round window and a wreath.
    const gA = Math.atan2(3.2, 9.2), gL = Math.hypot(9.2, 3.2);
    for (const s of [-1, 1]) {
      add(B(0.14, 0.2, gL + 0.3), white, -12.28, H + 1.6, s * 4.6, s * gA);
      add(B(0.14, 0.2, gL + 0.3), white, EX + 0.28, H + 1.6, s * 4.6, s * gA);
    }
    add(new THREE.CylinderGeometry(0.75, 0.75, 0.12, 20).rotateZ(Math.PI / 2), M.wood, -12.27, H + 1.2, 0);
    small(add(new THREE.CylinderGeometry(0.6, 0.6, 0.06, 20).rotateZ(Math.PI / 2), M.window, -12.32, H + 1.2, 0));
    for (const r of [0, Math.PI / 2]) add(B(0.06, 1.2, 0.07), M.wood, -12.36, H + 1.2, 0, r);
    // Candy-cane posts beside the door, with lanterns on top.
    for (const s of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const seg = add(C(0.16, 0.16, 0.45, 12), i % 2 ? white : red, -12.6, 0.23 + i * 0.45, s * 2.35);
        seg.rotation.y = i * 0.4;
      }
      add(B(0.4, 0.12, 0.4), 0x2b2b2b, -12.6, 3.88, s * 2.35);
      small(add(B(0.3, 0.42, 0.3), M.window, -12.6, 4.15, s * 2.35));
      add(new THREE.ConeGeometry(0.3, 0.3, 4), 0x2b2b2b, -12.6, 4.5, s * 2.35, 0, Math.PI / 4);
      solid(-12.8, s * 2.35 - 0.2, -12.4, s * 2.35 + 0.2);
    }
    // Giant chocolate chip cookie on the front point of the roof, facing the street, skewered on a fancy pole.
    const ck = new THREE.Group(); ck.position.set(-11.9, H + 3.2 + 2.7, 0); root.add(ck);
    const roofCookieM = std({ map: roofCookieTex(), roughness: 0.95 });
    add(wobble(new THREE.CylinderGeometry(2.3, 2.3, 0.45, 28, 1).rotateZ(Math.PI / 2), 0.06), roofCookieM, 0, 0, 0, 0, 0, 0, ck);
    add(wobble(new THREE.TorusGeometry(2.25, 0.12, 6, 28).rotateY(Math.PI / 2), 0.04), 0xa86d34, 0, 0, 0, 0, 0, 0, ck);
    let cs = 3;
    const r1 = () => { cs = (cs * 16807) % 2147483647; return cs / 2147483647; };
    for (const fx of [-1, 1]) for (let i = 0; i < 11; i++) {
      const a = r1() * Math.PI * 2, d = Math.sqrt(r1()) * 1.9;
      const chip = add(wobble(new THREE.IcosahedronGeometry(0.2 + r1() * 0.1, 0), 0.04), 0x3b2214, fx * 0.22, Math.sin(a) * d, Math.cos(a) * d, 0, 0, 0, ck);
      chip.scale.x = 0.6;
    }
    // A twisted candy-striped pole running up through the cookie, with gold collars, a gold ball and a star on top.
    const gold = std({ color: 0xd9a92e, metalness: 0.75, roughness: 0.3 });
    for (let i = 0; i < 14; i++) {
      add(C(0.14, 0.14, 0.45, 12), i % 2 ? white : red, 0, -2.9 + 0.225 + i * 0.45, 0, 0, i * 0.4, 0, ck);
    }
    add(C(0.32, 0.42, 0.25, 16), gold, 0, -2.85, 0, 0, 0, 0, ck); // base on the gable peak
    for (const y of [-2.45, 2.45]) {
      add(new THREE.TorusGeometry(0.22, 0.07, 8, 16).rotateX(Math.PI / 2), gold, 0, y, 0, 0, 0, 0, ck);
      add(C(0.26, 0.26, 0.12, 16), gold, 0, y + (y < 0 ? -0.12 : 0.12), 0, 0, 0, 0, ck);
    }
    add(new THREE.SphereGeometry(0.3, 16, 12), gold, 0, 3.55, 0, 0, 0, 0, ck);
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.22 : 0.55, t = i / 10 * Math.PI * 2;
      star[i ? 'lineTo' : 'moveTo'](Math.sin(t) * r, Math.cos(t) * r);
    }
    add(new THREE.ExtrudeGeometry(star, { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 })
      .translate(0, 0, -0.06).rotateY(Math.PI / 2), gold, 0, 4.35, 0, 0, 0, 0, ck);
  }

  // ================= Line A: mixer, dough, cutter, oven, icing, cooling tower =================
  const ZA = 5.5, ZB = -5.5, BELT_Y = 1.0;
  const conveyor = (x0, x1, z, reverse) => {
    const len = x1 - x0, cx = (x0 + x1) / 2;
    const top = new THREE.PlaneGeometry(len, 1.0).rotateX(-Math.PI / 2);
    const uv = top.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / 0.5);
    if (reverse) top.rotateY(Math.PI);
    small(add(top, M.belt, cx, BELT_Y, z));
    add(B(len, 0.16, 1.0), M.dark, cx, BELT_Y - 0.09, z);
    for (const s of [-1, 1]) add(B(len, 0.12, 0.08), M.steel, cx, BELT_Y + 0.03, z + s * 0.56);
    for (let x = x0 + 0.3; x < x1; x += 1.6) for (const s of [-1, 1]) add(B(0.1, BELT_Y - 0.15, 0.1), M.steel, x, (BELT_Y - 0.15) / 2, z + s * 0.45);
    for (let x = x0 + 0.3; x < x1; x += 0.8) small(add(C(0.06, 0.06, 1.0, 8).rotateX(Math.PI / 2), M.steel, x, BELT_Y - 0.16, z));
    solid(x0, z - 0.6, x1, z + 0.6);
  };
  conveyor(-9.3, 2.8, ZA, true);
  conveyor(-9.3, 2.6, ZB, false);

  // The big mixer at the start of line A.
  let paddle;
  {
    const mx = 3.4, mz = ZA + 0.9;
    add(wobble(B(1.6, 0.4, 1.6, 2, 1, 2), 0.02), 0xc62828, mx, 0.2, mz);
    add(B(0.5, 3.6, 0.5), 0xc62828, mx + 0.6, 1.8, mz + 0.55);
    add(B(0.6, 0.55, 1.3), 0xc62828, mx + 0.35, 3.6, mz + 0.15);
    add(C(0.25, 0.3, 0.3, 14), M.steel, mx, 3.25, mz);
    const pts = [[0.05, 0], [0.55, 0.05], [0.85, 0.35], [0.95, 0.8], [1.0, 1.1], [1.05, 1.15]].map(([r, y]) => new THREE.Vector2(r, y));
    const bowl = new THREE.LatheGeometry(pts, 24);
    add(bowl, M.steel, mx, 1.3, mz).material = M.steel;
    add(C(0.3, 0.45, 1.3, 12), M.dark, mx, 0.65, mz);
    add(wobble(new THREE.SphereGeometry(0.85, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0.05), M.dough, mx, 2.05, mz, Math.PI).scale.y = 0.6;
    paddle = new THREE.Group(); paddle.name = 'bakeryPaddle'; paddle.position.set(mx, 2.2, mz); root.add(paddle);
    add(C(0.06, 0.06, 1.0, 8), M.steel, 0, 0.55, 0, 0, 0, 0, paddle);
    add(new THREE.TorusGeometry(0.35, 0.05, 6, 14, Math.PI), M.steel, 0, -0.05, 0, 0, 0, Math.PI, paddle);
    // Chute from the bowl down onto the belt.
    add(B(0.9, 0.08, 1.4), M.steel, mx - 0.95, 1.45, ZA + 0.3, 0.0, 0, 0.5);
    solid(mx - 1.1, mz - 1.1, mx + 1.1, mz + 1.1);
    // Control panel with buttons.
    add(B(0.6, 1.2, 0.4), 0x6b7780, mx - 0.2, 0.6, 4.2);
    for (const [bx, c] of [[-0.15, 0xe53935], [0, 0x43a047], [0.15, 0xfdd835]]) small(add(C(0.05, 0.05, 0.05, 10).rotateX(Math.PI / 2), c, mx - 0.2 + bx, 1.0, 3.98));
    solid(mx - 0.5, 4.0, mx + 0.1, 4.4);
  }
  // Dough sheet running from the chute to the cutter press.
  const sheet = new THREE.PlaneGeometry(3.3, 0.85).rotateX(-Math.PI / 2);
  { const uv = sheet.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 3.3 / 0.5); }
  sheet.rotateY(Math.PI);
  small(add(sheet, M.dough, 0.85, BELT_Y + 0.03, ZA));
  add(C(0.14, 0.14, 1.1, 14).rotateX(Math.PI / 2), M.steel, 1.9, BELT_Y + 0.2, ZA); // flattening roller
  for (const s of [-1, 1]) add(B(0.12, 0.5, 0.12), M.steel, 1.9, BELT_Y + 0.15, ZA + s * 0.62);
  // Cutter press: a frame over the belt and a head that stamps down.
  const CUT_X = -0.6;
  for (const s of [-1, 1]) add(B(0.18, 2.5, 0.18), 0x1e6b3a, CUT_X, 1.25, ZA + s * 0.75);
  add(B(0.4, 0.3, 1.8), 0x1e6b3a, CUT_X, 2.5, ZA);
  add(C(0.12, 0.12, 0.6, 10), M.steel, CUT_X, 2.1, ZA);
  const cutter = new THREE.Group(); cutter.name = 'bakeryCutter'; cutter.position.set(CUT_X, 1.5, ZA); root.add(cutter);
  add(B(0.7, 0.14, 1.0), M.steel, 0, 0, 0, 0, 0, 0, cutter);
  for (const s of [-1, 1]) add(new THREE.TorusGeometry(0.16, 0.025, 6, 16), M.steel, 0, -0.09, s * 0.26, Math.PI / 2, 0, 0, cutter);
  // Tunnel oven.
  const O0 = -6.2, O1 = -2.3, OL = O1 - O0, OX = (O0 + O1) / 2;
  add(wobble(B(OL, 1.1, 2.0, 6, 2, 3), 0.02), 0x9e2b25, OX, 1.95, ZA);
  for (const s of [-1, 1]) add(wobble(B(OL, 1.4, 0.3, 6, 2, 1), 0.02), 0x9e2b25, OX, 0.7, ZA + s * 0.85);
  for (const ex of [O0, O1]) {
    add(B(0.12, 0.35, 1.5), M.dark, ex, 1.55, ZA);
    small(add(new THREE.PlaneGeometry(1.2, 0.35), M.glow, ex + (ex === O0 ? 0.3 : -0.3), 1.2, ZA, 0, Math.PI / 2));
  }
  small(add(B(OL - 0.2, 0.03, 0.9), M.glow, OX, 1.4, ZA)); // heat glowing inside
  for (const s of [-1, 1]) {
    small(add(B(OL - 0.8, 0.25, 0.04), M.glow, OX, 1.2, ZA + s * 1.01)); // little viewing windows
    add(B(OL - 0.6, 0.38, 0.04), M.dark, OX, 1.2, ZA + s * 1.0);
  }
  add(B(0.6, 0.4, 0.1), 0xe8e0cc, OX + 1, 2.0, ZA - 1.04);
  small(add(new THREE.CircleGeometry(0.12, 14), 0xffffff, OX - 0.3, 2.0, ZA - 1.06, 0, Math.PI));
  add(C(0.25, 0.25, H - 2.5, 10), M.steel, OX, 2.5 + (H - 2.5) / 2, ZA);
  solid(O0, ZA - 1.05, O1, ZA + 1.05);
  // Icing station.
  const ICE_X = -7.7;
  for (const s of [-1, 1]) add(B(0.15, 2.6, 0.15), M.steel, ICE_X, 1.3, ZA + s * 0.75);
  add(wobble(C(0.5, 0.5, 0.9, 16).rotateX(Math.PI / 2), 0.02), 0xf5f5f5, ICE_X, 2.5, ZA);
  for (const s of [-1, 1]) small(add(C(0.06, 0.02, 0.4, 8), M.steel, ICE_X, 1.85, ZA + s * 0.26));
  for (const s of [-1, 1]) small(add(C(0.015, 0.015, 0.7, 6), 0xffffff, ICE_X, 1.38, ZA + s * 0.26));
  // Cooling tower at the end of line A, a duct over the door, and the cooling tunnel starting line B.
  const TX = -10.4;
  add(wobble(C(1.2, 1.2, 5.4, 20), 0.02), M.frost, TX, 2.7, ZA);
  for (const y of [1.2, 2.6, 4.0]) add(new THREE.TorusGeometry(1.22, 0.06, 6, 22).rotateX(Math.PI / 2), M.steel, TX, y, ZA);
  add(B(0.08, 0.4, 0.95), M.dark, TX + 1.2, BELT_Y + 0.15, ZA);
  add(C(0.35, 0.35, ZA - ZB, 12).rotateX(Math.PI / 2), M.steel, TX, 5.8, 0);
  add(C(0.35, 0.35, 0.6, 12), M.steel, TX, 5.5, ZA);
  add(C(0.35, 0.35, 3.4, 12), M.steel, TX, 4.1, ZB);
  add(wobble(B(2.4, 2.4, 2.0, 3, 3, 3), 0.02), M.frost, TX, 1.2, ZB);
  add(B(0.08, 0.4, 0.95), M.dark, TX + 1.2, BELT_Y + 0.15, ZB);
  for (const s of [-1, 1]) small(add(wobble(new THREE.SphereGeometry(0.2, 8, 6), 0.03), M.snow, TX + 0.6 * s, 2.45, ZB + 0.5));
  solid(TX - 1.3, ZA - 1.25, TX + 1.25, ZA + 1.25);
  solid(TX - 1.3, ZB - 1.05, TX + 1.25, ZB + 1.05);

  // ================= Line B: sprinkles and packing =================
  const SPR_X = -5;
  for (const s of [-1, 1]) add(B(0.15, 2.8, 0.15), 0xc62828, SPR_X, 1.4, ZB + s * 0.75);
  add(new THREE.ConeGeometry(0.6, 0.9, 14).rotateX(Math.PI), 0xf3c1d8, SPR_X, 2.45, ZB);
  add(C(0.6, 0.6, 0.5, 14), 0xf3c1d8, SPR_X, 3.1, ZB);
  add(new THREE.TorusGeometry(0.6, 0.04, 6, 16).rotateX(Math.PI / 2), M.steel, SPR_X, 3.35, ZB);
  // Sprinkles raining out of the hopper: little coloured sticks tumbling down at random spots and speeds.
  const SPR_N = 90;
  const spr = new THREE.InstancedMesh(new THREE.BoxGeometry(0.025, 0.07, 0.025), new THREE.MeshBasicMaterial(), SPR_N);
  spr.name = 'bakerySprinkles'; spr.userData.noInk = true; spr.frustumCulled = false; spr.userData.within = true;
  root.add(spr);
  const SPR_COLS = [0xe53935, 0x43a047, 0xfdd835, 0x1e88e5, 0xffffff, 0xff80ab, 0xff9800].map((c) => new THREE.Color(c));
  const sprBits = Array.from({ length: SPR_N }, (_, i) => {
    spr.setColorAt(i, SPR_COLS[i % SPR_COLS.length]);
    return { t: Math.random(), life: 0.45 + Math.random() * 0.35, x: 0, z: 0, vx: 0, vz: 0, rx: 0, rz: 0, sp: 0 };
  });
  const sprQ = new THREE.Quaternion(), sprE = new THREE.Euler(), sprP = new THREE.Vector3(), sprS = new THREE.Vector3(1, 1, 1), sprM = new THREE.Matrix4();
  const resetBit = (b) => {
    b.t = 0; b.life = 0.45 + Math.random() * 0.35;
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.2;
    b.x = Math.cos(a) * r; b.z = Math.sin(a) * r;
    b.vx = (Math.random() - 0.5) * 0.5; b.vz = (Math.random() - 0.5) * 0.7;
    b.rx = Math.random() * 6; b.rz = Math.random() * 6; b.sp = 4 + Math.random() * 10;
  };
  sprBits.forEach((b) => { const t0 = b.t * b.life; resetBit(b); b.t = t0; });
  const updateSprinkles = (dt) => {
    sprBits.forEach((b, i) => {
      b.t += dt;
      if (b.t > b.life) resetBit(b);
      const k = b.t / b.life, y = 2.0 - 0.95 * k * k; // speeds up as it falls
      sprP.set(SPR_X + b.x + b.vx * b.t, y, ZB + b.z + b.vz * b.t);
      sprQ.setFromEuler(sprE.set(b.rx + b.t * b.sp, 0, b.rz + b.t * b.sp * 0.7));
      spr.setMatrixAt(i, sprM.compose(sprP, sprQ, sprS));
    });
    spr.instanceMatrix.needsUpdate = true;
  };
  updateSprinkles(0);
  // Packing machine at the end of line B.
  add(wobble(B(1.8, 2.2, 1.8, 2, 2, 2), 0.02), 0x2e6b9e, 3.5, 1.1, ZB);
  add(B(0.06, 0.5, 1.0), M.dark, 2.58, 1.2, ZB);
  add(B(1.2, 0.5, 0.06), 0xfdd835, 3.5, 1.7, ZB - 0.93);
  solid(2.6, ZB - 0.95, 4.4, ZB + 0.95);
  // Gift boxes of cookies stacked on a pallet, ready for the sleigh.
  add(B(2.6, 0.18, 1.6), M.wood, 2.8, 0.09, -8.0);
  sd = 41;
  for (let i = 0; i < 9; i++) {
    const bx = 1.95 + (i % 3) * 0.85, by = 0.18 + 0.32 + Math.floor(i / 3) * 0.62, bz = -8.0 + (rnd() - 0.5) * 0.15;
    if (Math.floor(i / 3) === 2 && i % 3 === 2) continue;
    add(wobble(B(0.78, 0.6, 1.1, 2, 2, 2), 0.01), i % 2 ? 0xc62828 : 0x2e7d32, bx, by, bz, 0, (rnd() - 0.5) * 0.1);
    add(B(0.8, 0.62, 0.12), 0xf2c64b, bx, by, bz);
    add(B(0.12, 0.62, 1.12), 0xf2c64b, bx, by, bz);
  }
  solid(1.5, -8.8, 4.1, -7.2);
  // A table with a plate of cookies and a glass of milk "for Santa".
  add(B(1.4, 0.08, 0.9), M.wood, -1.2, 0.85, -7.9);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(B(0.08, 0.85, 0.08), M.wood, -1.2 + sx * 0.6, 0.42, -7.9 + sz * 0.38);
  add(C(0.32, 0.26, 0.04, 20), 0xffffff, -1.35, 0.91, -7.9);
  for (let i = 0; i < 5; i++) small(add(C(0.1, 0.1, 0.03, 12), 0xc98a4b, -1.35 + Math.cos(i * 1.3) * 0.13, 0.95 + i * 0.02, -7.9 + Math.sin(i * 1.3) * 0.13));
  small(add(C(0.07, 0.06, 0.24, 12), 0xfafafa, -0.85, 1.01, -7.8));
  solid(-1.95, -8.4, -0.45, -7.4);

  // ================= Ingredient room =================
  sd = 77;
  // Two tall silos (flour and sugar) by the partition, piped through the wall into the mixer.
  for (const [z, li] of [[6.6, 0], [3.7, 1]]) {
    add(wobble(C(0.8, 0.8, 3.0, 18), 0.02), M.steel, 6.3, 2.6, z);
    add(new THREE.ConeGeometry(0.8, 0.8, 18).rotateX(Math.PI), M.steel, 6.3, 0.7, z);
    for (const s of [-1, 1]) for (const t of [-1, 1]) add(B(0.08, 1.3, 0.08), M.dark, 6.3 + s * 0.55, 0.65, z + t * 0.55);
    add(C(0.12, 0.12, 2.9, 8).rotateZ(Math.PI / 2), M.steel, 4.85, 4.3, z);
    add(C(0.12, 0.12, 0.5, 8), M.steel, 6.3, 4.25, z);
    solid(5.4, z - 0.85, 7.2, z + 0.85);
  }
  add(C(0.12, 0.12, 1.9, 8), M.steel, 3.4, 3.4, 5.15 + 1.25);
  add(C(0.12, 0.12, 2.9, 8).rotateX(Math.PI / 2), M.steel, 3.4, 4.3, 5.15);
  // Shelves of jars, bottles and tins along the east wall.
  const SX = 11.2;
  for (const s of [-1, 1]) for (const z of [-5, 0, 5]) add(B(0.08, 3.4, 0.08), M.wood, SX + s * 0.4, 1.7, z);
  for (const y of [0.3, 1.1, 1.9, 2.7]) {
    add(wobble(B(0.95, 0.06, 10.2, 1, 1, 8), 0.01), M.wood, SX, y, 0);
    for (let z = -4.7; z <= 4.7; z += 0.32) {
      const kind = rnd(), c = [0x6d3b1f, 0xf5f0e6, 0xb5651d, 0xe9c46a, 0xd94f4f, 0x8d6e63][rnd() * 6 | 0];
      if (kind < 0.5) { // a glass jar with something in it and a lid
        small(add(C(0.12, 0.12, 0.3, 10), 0xcfe7ef, SX, y + 0.18, z));
        small(add(C(0.11, 0.11, 0.2, 10), c, SX, y + 0.14, z));
        small(add(C(0.125, 0.125, 0.05, 10), 0xc62828, SX, y + 0.36, z));
      } else if (kind < 0.8) { // a bottle
        small(add(C(0.07, 0.08, 0.32, 8), c === 0xf5f0e6 ? 0x5d4037 : c, SX, y + 0.19, z));
        small(add(C(0.025, 0.04, 0.12, 6), 0x3e2723, SX, y + 0.4, z));
      } else small(add(C(0.12, 0.12, 0.28, 10), 0xb0bec5, SX, y + 0.17, z)); // a tin
    }
  }
  solid(10.7, -5.2, 11.8, 5.2);
  // Flour sacks piled on a pallet in the north-east corner.
  add(B(3.2, 0.18, 2.0), M.wood, 9.6, 0.09, 7.6);
  for (let i = 0; i < 7; i++) {
    const row = i < 4 ? 0 : 1, k = row ? i - 4 : i;
    const x = 8.4 + k * 0.78 + row * 0.4, y = 0.18 + 0.28 + row * 0.5;
    const sack = wobble(new THREE.SphereGeometry(0.5, 12, 8), 0.05); sack.scale(0.75, 0.55, 1.0);
    add(sack, 0xe8dcc0, x, y, 7.6 + (rnd() - 0.5) * 0.2, 0, (rnd() - 0.5) * 0.3);
  }
  solid(8.0, 6.6, 11.2, 8.8);
  // Egg crates and butter on the south side.
  for (let c = 0; c < 3; c++) {
    const x = 9.2 + c * 0.9;
    for (let h = 0; h < 2 + (c % 2); h++) {
      const y = 0.15 + h * 0.3;
      add(B(0.8, 0.28, 0.6), 0x9c7a54, x, y, -7.9);
      if (h === 1 + (c % 2)) for (let ex = 0; ex < 4; ex++) for (let ez = 0; ez < 3; ez++) small(add(new THREE.SphereGeometry(0.07, 8, 6).scale(1, 1.3, 1), 0xfff4e0, x - 0.27 + ex * 0.18, y + 0.18, -7.9 - 0.18 + ez * 0.18));
    }
  }
  add(B(1.6, 0.06, 0.7), M.wood, 7.0, 1.1, -8.3);
  for (const sx of [-1, 1]) add(B(0.06, 1.1, 0.6), M.wood, 7.0 + sx * 0.75, 0.55, -8.3);
  for (let i = 0; i < 5; i++) small(add(wobble(B(0.32, 0.16, 0.22, 2, 1, 2), 0.01), 0xffe082, 6.45 + i * 0.28, 1.21, -8.3));
  solid(6.1, -8.8, 12, -7.4);
  // Milk churns.
  for (const [x, z] of [[6.1, -6.4], [6.7, -6.9]]) {
    add(new THREE.LatheGeometry([[0, 0], [0.28, 0], [0.3, 0.6], [0.22, 0.75], [0.15, 0.85], [0.16, 0.95], [0, 0.95]].map(([r, y]) => new THREE.Vector2(r, y)), 16), 0xd8dde2, x, 0, z);
    small(add(C(0.17, 0.17, 0.06, 12), 0xc62828, x, 0.96, z));
  }
  solid(5.7, -7.3, 7.1, -6.0);
  // Barrels of chocolate chips and brown sugar.
  for (const [x, z, li] of [[8.8, 2.8, 2], [8.8, -2.8, 8], [9.9, 3.4, 9]]) {
    add(wobble(new THREE.CylinderGeometry(0.42, 0.42, 1.0, 16).translate(0, 0.5, 0), 0.02), M.wood, x, 0, z);
    for (const y of [0.15, 0.85]) small(add(new THREE.TorusGeometry(0.43, 0.025, 4, 18).rotateX(Math.PI / 2), M.dark, x, y, z));
    small(add(C(0.4, 0.4, 0.02, 16), li === 2 ? 0x3d2210 : li === 9 ? 0xf48fb1 : 0x8d5a2b, x, 1.0, z));
    solid(x - 0.45, z - 0.45, x + 0.45, z + 0.45);
  }

  let storeLight;
  const wingLights = [], mallowSpots = [];
  // ================= Storage room (behind the ingredient room) =================
  // Dark and dusty: old plank floor, tall cabinets, crates, barrels and sacks, cobwebs in the corners,
  // and one dim lantern. Reached through a heavy wooden door from the ingredient room.
  sd = 131;
  {
    const plank = std({ map: plankTex(), color: 0x6a5240, roughness: 0.95 });
    add(meterUV(new THREE.PlaneGeometry(EX - 12.4, 8.6 - WZ).rotateX(-Math.PI / 2), 1), plank, (12.2 + EX - 0.2) / 2, 0.016, (8.8 + WZ + 0.2) / 2).userData.noInk = true;
    const dk = 0x4a3324, dk2 = 0x3a281b, iron = 0x2a2a2e;
    // A tall cabinet with two panelled doors, knobs and a crown. Back against a wall facing (fx, fz).
    const cabinet = (x, z, ry, w = 1.8, h = 3.2, dpt = 0.7) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; root.add(g);
      add(wobble(B(w, h, dpt, 2, 3, 1), 0.015), dk, 0, h / 2, 0, 0, 0, 0, g);
      add(B(w + 0.16, 0.14, dpt + 0.12), dk2, 0, h + 0.07, 0, 0, 0, 0, g);
      add(B(w + 0.06, 0.12, dpt + 0.04), dk2, 0, 0.06, 0, 0, 0, 0, g);
      for (const sx of [-1, 1]) {
        add(B(w / 2 - 0.12, h - 0.5, 0.05), 0x55392a, sx * w / 4, h / 2 + 0.05, dpt / 2 + 0.02, 0, 0, 0, g);
        add(B(w / 2 - 0.36, h * 0.35, 0.04), 0x3f2b1e, sx * w / 4, h * 0.68, dpt / 2 + 0.05, 0, 0, 0, g);
        add(B(w / 2 - 0.36, h * 0.3, 0.04), 0x3f2b1e, sx * w / 4, h * 0.3, dpt / 2 + 0.05, 0, 0, 0, g);
        small(add(new THREE.SphereGeometry(0.05, 8, 6), 0xb08d3a, sx * 0.12, h / 2, dpt / 2 + 0.08, 0, 0, 0, g));
      }
      // Some odds and ends on top.
      add(B(0.5, 0.35, 0.4), 0x8a6a48, -w * 0.25, h + 0.32, 0, 0, 0.3, 0, g);
      add(wobble(C(0.15, 0.17, 0.4, 10), 0.01), 0x6b7c6a, w * 0.25, h + 0.34, 0.05, 0, 0, 0, g);
      return g;
    };
    // Long open shelving units running the whole length of a wall: uprights, plank shelves, cross braces,
    // and shelves crowded with jars, tins, boxes and flour sacks.
    const shelving = (x, z, ry, L, h = 3.0, dpt = 0.6, spots = null) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; root.add(g);
      // A second full tier sits above the old shelves. Its broad top plank is the
      // parkour route, while the lower tier remains packed with old supplies.
      const fullH = h + 1.45, levels = [0.15, 0.95, 1.75, 2.55, 3.35, 4.15];
      const n = Math.max(2, Math.round(L / 1.6)), seg = L / n, top = levels[levels.length - 1];
      const alongX = Math.abs(Math.cos(ry)) > 0.5;
      platform(x - (alongX ? L / 2 : dpt / 2), z - (alongX ? dpt / 2 : L / 2),
        x + (alongX ? L / 2 : dpt / 2), z + (alongX ? dpt / 2 : L / 2), top + 0.03);
      // Shelf-top candidates used when the marshmallows are distributed below.
      if (spots) for (let i = 0; i < n; i++) {
        const u = -L / 2 + (i + 0.5) * seg + (rnd() - 0.5) * seg * 0.4, off = dpt / 2 - 0.11;
        spots.push([x + u * Math.cos(ry) + off * Math.sin(ry), top + 0.16, z - u * Math.sin(ry) + off * Math.cos(ry)]);
      }
      for (let i = 0; i <= n; i++) for (const dz of [-1, 1]) add(B(0.08, fullH, 0.08), dk2, -L / 2 + i * seg, fullH / 2, dz * (dpt / 2 - 0.04), 0, 0, 0, g);
      for (const y of levels) add(wobble(B(L, 0.06, dpt, Math.ceil(L), 1, 1), 0.01), 0x5e4330, 0, y, 0, 0, 0, 0, g);
      for (let i = 0; i < n; i++) add(B(Math.hypot(seg, fullH * 0.9), 0.05, 0.03), dk2, -L / 2 + (i + 0.5) * seg, fullH / 2, -dpt / 2 + 0.02, 0, 0, Math.atan2(fullH * 0.9, seg) * (i % 2 ? 1 : -1), g);
      for (const y of levels.slice(0, -1)) for (let u = -L / 2 + 0.3; u < L / 2 - 0.25;) {
        const kind = rnd(), w = 0.22 + rnd() * 0.3;
        if (kind < 0.35) { // glass jar with a lid
          const jh = 0.25 + rnd() * 0.25;
          small(add(C(0.11, 0.11, jh, 10), [0x7f9984, 0xa88a55, 0x8a5a3a, 0x9c8f78][Math.floor(rnd() * 4)], u, y + 0.03 + jh / 2, 0.05, 0, 0, 0, g));
          small(add(C(0.12, 0.12, 0.05, 10), iron, u, y + 0.05 + jh, 0.05, 0, 0, 0, g));
        } else if (kind < 0.6) { // cardboard box
          const bh = 0.2 + rnd() * 0.35;
          add(wobble(B(w + 0.1, bh, 0.42, 1, 1, 1), 0.01), [0x8a6a48, 0x9c7b52, 0x765a3c][Math.floor(rnd() * 3)], u, y + 0.03 + bh / 2, 0, 0, (rnd() - 0.5) * 0.3, 0, g);
        } else if (kind < 0.8) { // stack of tins
          for (let k = 0; k < 1 + Math.floor(rnd() * 3); k++) small(add(C(0.09, 0.09, 0.16, 8), [0x8d2f2a, 0x3b5c7a, 0x66665f][(((k + Math.floor(u * 3)) % 3) + 3) % 3], u, y + 0.11 + k * 0.17, 0.05, 0, 0, 0, g));
        } else if (kind < 0.92) { // slumped flour sack
          const sk = wobble(new THREE.SphereGeometry(0.22, 8, 6), 0.04); sk.scale(1, 0.85, 0.9);
          // Brown burlap with a tied neck: pale round ones got mistaken for an extra marshmallow.
          add(sk, 0x76592f, u, y + 0.2, 0, 0, rnd(), 0, g);
          small(add(C(0.1, 0.045, 0.13, 8), 0x76592f, u, y + 0.42, 0, 0, 0, 0.12, g));
          small(add(C(0.055, 0.055, 0.03, 8), 0x8d2f2a, u, y + 0.375, 0, 0, 0, 0.12, g));
        } // otherwise an empty gap
        u += w + 0.12;
      }
      g.traverse((o) => { if (o.material === M.paint) o.material = M.matte; });
      return g;
    };
    // A low chest of drawers with brass pulls and odds and ends on top.
    const drawers = (x, z, ry, w = 1.8, h = 1.3, dpt = 0.6) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; root.add(g);
      add(wobble(B(w, h, dpt, 2, 2, 1), 0.012), dk, 0, h / 2, 0, 0, 0, 0, g);
      add(B(w + 0.12, 0.08, dpt + 0.1), dk2, 0, h + 0.04, 0, 0, 0, 0, g);
      for (let r = 0; r < 4; r++) for (const sx of [-1, 1]) {
        const y = 0.2 + r * (h - 0.25) / 4 + (h - 0.25) / 8;
        add(B(w / 2 - 0.1, (h - 0.25) / 4 - 0.06, 0.04), 0x5a3d2b, sx * w / 4, y, dpt / 2 + 0.02, 0, 0, 0, g);
        small(add(B(0.18, 0.04, 0.05), 0xb08d3a, sx * w / 4, y, dpt / 2 + 0.06, 0, 0, 0, g));
      }
      small(add(C(0.1, 0.12, 0.3, 8), 0x6b7c6a, -w * 0.3, h + 0.23, 0, 0, 0, 0, g));
      add(B(0.5, 0.12, 0.35), 0x7a2f2a, w * 0.2, h + 0.14, 0, 0, 0.2, 0, g); // an old book
      return g;
    };
    // A glass-fronted hutch: drawers below, a glazed cupboard of dusty plates and cups above.
    const hutch = (x, z, ry, w = 1.6, h = 3.0, dpt = 0.55) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; root.add(g);
      add(wobble(B(w, 1.1, dpt, 2, 1, 1), 0.012), dk, 0, 0.55, 0, 0, 0, 0, g);
      add(B(w + 0.14, 0.08, dpt + 0.1), dk2, 0, 1.14, 0, 0, 0, 0, g);
      for (const sx of [-1, 1]) { add(B(w / 2 - 0.1, 0.8, 0.04), 0x5a3d2b, sx * w / 4, 0.55, dpt / 2 + 0.02, 0, 0, 0, g); small(add(new THREE.SphereGeometry(0.04, 6, 4), 0xb08d3a, sx * 0.1, 0.6, dpt / 2 + 0.06, 0, 0, 0, g)); }
      const up = h - 1.18, d2 = dpt - 0.15;
      add(B(w - 0.06, 0.06, d2), dk2, 0, 1.2, -0.06, 0, 0, 0, g);
      for (const sx of [-1, 1]) add(B(0.08, up, d2), dk, sx * (w / 2 - 0.07), 1.18 + up / 2, -0.06, 0, 0, 0, g);
      add(B(w, 0.06, d2), dk, 0, h, -0.06, 0, 0, 0, g);
      add(B(w - 0.1, up, 0.04), dk2, 0, 1.18 + up / 2, -dpt / 2 + 0.02, 0, 0, 0, g);
      add(new THREE.ConeGeometry(0.12, 0.25, 4), dk2, 0, h + 0.15, -0.06, 0, Math.PI / 4, 0, g);
      for (const y of [1.85, 2.45]) {
        add(B(w - 0.16, 0.04, d2 - 0.04), 0x5e4330, 0, y, -0.06, 0, 0, 0, g);
        for (let k = -2; k <= 2; k++) small(add(C(0.17, 0.17, 0.03, 12).rotateX(Math.PI / 2 - 0.25), 0xd9d4c4, k * 0.27, y + 0.2, -0.12, 0, 0, 0, g));
      }
      for (let k = -2; k <= 2; k++) small(add(C(0.06, 0.05, 0.12, 8), 0xc8c0aa, k * 0.27, 1.29, 0.0, 0, 0, 0, g));
      const glass = new THREE.MeshStandardMaterial({ color: 0x9fb4ba, transparent: true, opacity: 0.22, roughness: 0.1, depthWrite: false });
      for (const sx of [-1, 1]) {
        small(add(B(w / 2 - 0.12, up - 0.14, 0.02), glass, sx * w / 4, 1.18 + up / 2, d2 / 2 - 0.04, 0, 0, 0, g));
        for (const yy of [1.25, h - 0.07]) add(B(w / 2 - 0.06, 0.06, 0.04), dk, sx * w / 4, yy, d2 / 2 - 0.03, 0, 0, 0, g);
        for (const xx of [0.06, w / 2 - 0.06]) add(B(0.06, up - 0.1, 0.04), dk, sx * xx, 1.18 + up / 2, d2 / 2 - 0.03, 0, 0, 0, g);
      }
      return g;
    };
    // East wall: one long shelving unit right across it.
    shelving(EX - 0.55, 0, -Math.PI / 2, 15.6, 3.1);
    courseSolid(EX - 0.9, -8.0, EX - 0.2, 8.0, 0, 4.18); // only as tall as the shelves, so the boards above reach the wall
    // South wall of the wing: a tall cabinet, a chest of drawers and a glass hutch.
    cabinet(14.6, WZ + 0.6, 0, 2.0, 3.4);
    drawers(17.6, WZ + 0.65, 0, 1.8, 1.2);
    hutch(20.6, WZ + 0.65, 0, 1.8, 3.0);
    // Each one is only as solid as it is tall, and can be stood on.
    const furniture = (x, z, w, d, y0, y1) => { courseSolid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y0, y1); platform(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y1); };
    furniture(14.6, WZ + 0.6, 2.16, 0.82, 0, 3.54);
    platform(13.85, WZ + 0.38, 14.35, WZ + 0.82, 3.9); // the box on top of the cabinet
    furniture(17.6, WZ + 0.65, 1.92, 0.7, 0, 1.28);
    furniture(20.6, WZ + 0.6, 1.94, 0.75, 0, 3.03);
    // North wall: a long run of shelving past the barrels.
    shelving(19.0, 8.45, Math.PI, 7.2, 2.9, 0.55);
    courseSolid(15.3, 8.0, 22.7, 8.8, 0, 4.18);
    // A maze of tall shelving fills everything south of the entrance area: a fixed (seeded) maze on a
    // 4 x 7 grid with a few extra gaps knocked through so there's always another way round.
    // Each wall is a double-sided shelving unit; a dark wood post stands where walls meet.
    {
      const COLS = 4, ROWS = 7, xs = [], zs = [];
      for (let i = 0; i <= COLS; i++) xs.push(12.2 + i * (EX - 0.2 - 12.2) / COLS);
      for (let j = 0; j <= ROWS; j++) zs.push(-1 - j * (-1 - (WZ + 0.2)) / ROWS);
      const vw = Array.from({ length: ROWS }, () => Array(COLS - 1).fill(true)); // wall east of cell (r, c)
      const hw = Array.from({ length: ROWS - 1 }, () => Array(COLS).fill(true)); // wall south of cell (r, c)
      const seen = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
      const stack = [[0, 1]]; seen[0][1] = true;
      while (stack.length) {
        const [r, c] = stack[stack.length - 1];
        const nb = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < ROWS && b < COLS && !seen[a][b]);
        if (!nb.length) { stack.pop(); continue; }
        const [a, b] = nb[Math.floor(rnd() * nb.length)];
        if (a !== r) hw[Math.min(a, r)][c] = false; else vw[r][Math.min(b, c)] = false;
        seen[a][b] = true; stack.push([a, b]);
      }
      // Knock a few loops through.
      for (let k = 0; k < 6; k++) {
        if (rnd() < 0.5) vw[Math.floor(rnd() * ROWS)][Math.floor(rnd() * (COLS - 1))] = false;
        else hw[Math.floor(rnd() * (ROWS - 1))][Math.floor(rnd() * COLS)] = false;
      }
      const P = 0.42, posts = new Set();
      const seg = (x0, z0, x1, z1) => {
        // Stop short of the long east-wall shelving where it runs down past the first rows.
        if (z0 === z1 && x1 > EX - 0.3 && z0 > -8.2) x1 = EX - 0.9 + P;
        const along
 = Math.abs(x1 - x0) > Math.abs(z1 - z0), L = Math.hypot(x1 - x0, z1 - z0);
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        shelving(cx, cz, along ? 0 : Math.PI / 2, L - 2 * P, 2.8, 0.8, mallowSpots);
        if (along) solid(Math.min(x0, x1) + P - 0.05, cz - 0.42, Math.max(x0, x1) - P + 0.05, cz + 0.42);
        else solid(cx - 0.42, Math.min(z0, z1) + P - 0.05, cx + 0.42, Math.max(z0, z1) - P + 0.05);
        for (const [px, pz] of [[x0, z0], [x1, z1]]) if (px > 12.3 && px < EX - 1 && pz > WZ + 0.3) posts.add(px.toFixed(2) + ',' + pz.toFixed(2));
      };
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS - 1; c++) if (vw[r][c]) seg(xs[c + 1], zs[r], xs[c + 1], zs[r + 1]);
      for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS; c++) if (hw[r][c]) seg(xs[c], zs[r + 1], xs[c + 1], zs[r + 1]);
      // Along the top, facing the entrance area: shelves with two ways in.
      for (const c of [0, 2]) seg(xs[c], zs[0], xs[c + 1], zs[0]);
      // Cookie Joe hides in a dead end a few rows in: the most closed-off cell, clear of the climbing towers.
      {
        const shut = (r, c) => [ // [wall there?, x direction, z direction] on each side
          [r === 0 ? c === 0 || c === 2 : hw[r - 1][c], 0, 1], [r === ROWS - 1 || hw[r][c], 0, -1],
          [c === 0 || vw[r][c - 1], -1, 0], [c === COLS - 1 || vw[r][c], 1, 0]];
        let best = -1;
        for (let r = 2; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
          if (16.65 > xs[c] && 16.65 < xs[c + 1] && -16.45 < zs[r] && -16.45 > zs[r + 1]) continue;
          const sides = shut(r, c), walls = sides.filter((s) => s[0]).length, score = walls * 10 - Math.abs(r - 4);
          if (score <= best) continue;
          best = score;
          const open = sides.find((s) => !s[0]);
          joeSpot = { x: (xs[c] + xs[c + 1]) / 2 - open[1] * 0.25, z: (zs[r] + zs[r + 1]) / 2 - open[2] * 0.25, ry: Math.atan2(open[1], open[2]) };
        }
      }
      for (const key of posts) {
        const [px, pz] = key.split(',').map(Number);
        add(wobble(B(0.62, 4.25, 0.62, 1, 5, 1), 0.015), dk, px, 2.125, pz);
        add(B(0.78, 0.14, 0.78), dk2, px, 4.18, pz);
        add(B(0.72, 0.12, 0.72), dk2, px, 0.06, pz);
        solid(px - 0.36, pz - 0.36, px + 0.36, pz + 0.36);
        platform(px - 0.39, pz - 0.39, px + 0.39, pz + 0.39, 4.18);
      }
    }
    // A crate on the chest of drawers, to get up onto the hutch from (unless a shelf already stands there).
    if (!solids.some(([x0, z0, x1, z1]) => x1 > 17.7 && x0 < 18.55 && z1 > WZ + 0.3 && z0 < WZ + 1)) {
      add(wobble(B(0.8, 0.8, 0.58, 2, 2, 2), 0.015), 0x8a6a44, 18.12, 1.68, WZ + 0.65);
      for (const y of [1.36, 2.0]) add(B(0.84, 0.09, 0.62), 0x5e4630, 18.12, y, WZ + 0.65);
      furniture(18.12, WZ + 0.65, 0.84, 0.62, 1.28, 2.08);
    }
    // Stacked crates, some with their lids off.
    const crate = (x, y, z, k = 1, rot = 0) => {
      add(wobble(B(0.9 * k, 0.8 * k, 0.9 * k, 2, 2, 2), 0.02), 0x8a6a44, x, y + 0.4 * k, z, 0, rot);
      for (const t of [-1, 1]) add(B(0.94 * k, 0.1 * k, 0.94 * k), 0x5e4630, x, y + 0.4 * k + t * 0.3 * k, z, 0, rot);
      // Each one blocks on its own and can be jumped onto.
      const e = 0.47 * k * (Math.abs(Math.cos(rot)) + Math.abs(Math.sin(rot)));
      solid(x - e, z - e, x + e, z + e);
      platform(x - e, z - e, x + e, z + e, y + 0.8 * k);
    };
    crate(16.5, 0, 1.0); crate(17.5, 0, 1.2, 1, 0.3); crate(16.9, 0.8, 1.1, 0.9, -0.2); crate(17.0, 0, 2.2, 0.8, 0.5);
    courseSolid(16.4, 1.2, 17.0, 2.2, 0, 0.64); // the slit between them is too narrow to squeeze into
    crate(20.5, 0, 4.2, 1.1); crate(20.5, 0.88, 4.2, 0.8, 0.4); crate(21.6, 0, 3.8, 0.8, -0.3);
    courseSolid(20.5, 3.45, 21.6, 4.15, 0, 0.64);

    // A readable staircase of battered crate towers leads onto the upper shelf
    // tier. Each rise is comfortably jumpable, but the turns still ask the
    // player to look and move around the room.
    const climbStack = (x, z, w, d, h, rot = 0) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; root.add(g);
      const layers = Math.max(1, Math.ceil(h / 0.72)), lh = h / layers;
      for (let i = 0; i < layers; i++) {
        add(wobble(B(w, lh - 0.035, d, 2, 1, 2), 0.018), i % 2 ? 0x76583a : 0x936d46,
          (i % 2 ? 0.04 : -0.03), i * lh + lh / 2, 0, 0, (i % 2 ? 0.08 : -0.06), 0, g);
        for (const yy of [i * lh + 0.07, (i + 1) * lh - 0.07]) add(B(w + 0.04, 0.075, d + 0.04), 0x57402c, 0, yy, 0, 0, 0, 0, g);
      }
      const reach = Math.abs(Math.sin(rot)) * d / 2 + Math.abs(Math.cos(rot)) * w / 2;
      const depth = Math.abs(Math.cos(rot)) * d / 2 + Math.abs(Math.sin(rot)) * w / 2;
      solid(x - reach, z - depth, x + reach, z + depth);
      platform(x - reach, z - depth, x + reach, z + depth, h);
    };
    climbStack(18.15, 4.9, 0.9, 0.9, 0.65, -0.08);
    climbStack(18.45, 3.75, 0.95, 0.95, 1.3, 0.12);
    climbStack(19.25, 2.85, 1.0, 1.0, 1.95, 0.08);
    climbStack(20.35, 1.85, 1.05, 1.0, 2.6, -0.12);
    climbStack(19.4, 0.7, 1.05, 1.0, 3.25, 0.08);
    climbStack(19.65, -0.25, 1.0, 0.9, 3.78, -0.06);

    // Narrow cross-planks link distant shelf runs, turning the maze itself into
    // a continuous route rather than requiring impossible aisle-width jumps.
    for (const [x, z, w, d] of [[16.65, -4.3, 3.15, 0.45], [19.55, -10.7, 0.45, 3.25], [16.65, -17.3, 3.15, 0.45]]) {
      add(wobble(B(w, 0.11, d, Math.ceil(w), 1, Math.ceil(d)), 0.012), 0x6b4b32, x, 4.2, z);
      platform(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 4.255);
    }
    // The high route: a second layer of floorboards spanning wall to wall across the storage room,
    // zig-zagging down its length on wall ledges, reached by tall crate towers from the shelf tops.
    {
      const UY = 6.5, XW = 12.2, XE = EX - 0.2;
      const boards = (x0, z0, x1, z1, y = UY) => { // a run of floorboards, laid along its long side
        const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), L = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        const sx = Math.min(x0, x1), sz = Math.min(z0, z1);
        for (let k = -1; k <= 1; k++) {
          const off = k * 0.205, sh = [0x7a5638, 0x6a4a30, 0x86603e][k + 1];
          add(wobble(B(alongX ? L : 0.19, 0.07, alongX ? 0.19 : L, Math.ceil(L), 1, 1), 0.01), sh,
            alongX ? cx : cx + off, y - 0.035 - (k === 0 ? 0.008 : 0), alongX ? cz + off : cz);
        }
        for (let u = 0.3; u < L - 0.1; u += 1.1) // cleats underneath, nailed across the boards
          add(B(alongX ? 0.1 : 0.66, 0.08, alongX ? 0.66 : 0.1), dk2, alongX ? sx + u : cx, y - 0.11, alongX ? cz : sz + u);
        platform(Math.min(x0, x1) - (alongX ? 0 : 0.31), Math.min(z0, z1) - (alongX ? 0.31 : 0), Math.max(x0, x1) + (alongX ? 0 : 0.31), Math.max(z0, z1) + (alongX ? 0.31 : 0), y);
        courseSolid(Math.min(x0, x1) - (alongX ? 0 : 0.31), Math.min(z0, z1) - (alongX ? 0.31 : 0),
          Math.max(x0, x1) + (alongX ? 0 : 0.31), Math.max(z0, z1) + (alongX ? 0.31 : 0), y - 0.16, y);
      };
      // Old maintenance ladders are dotted through the maze. They reach both
      // the shelf-top network and the rafters, giving the angry bakers a real
      // route up instead of leaving them circling below the player.
      const ladder = (x, z, ry, h = UY, foot = [x, z]) => { // foot: where the bakers stand to climb it
        const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; root.add(g);
        const ph = h < UY ? h + 0.3 : h; // a short one pokes up past the shelf top to grab
        for (const sx of [-0.28, 0.28]) add(C(0.045, 0.052, ph, 7), 0x65452e, sx, ph / 2, 0, 0, 0, 0, g);
        for (let y = 0.32; y < h; y += 0.38) add(C(0.035, 0.04, 0.64, 7), 0x795438, 0, y, 0, 0, 0, Math.PI / 2, g);
        // The local +z side is the clear approach side; enemies step through
        // the ladder onto the upper course at the same x/z after climbing.
        storeLadders.push({ x: foot[0], z: foot[1], y: h });
      };
      ladder(13.05, -2.55, 0);
      ladder(XE - 0.09, -9.58, -Math.PI / 2, UY, [23.3, -9.4]); // flat against the east wall, beside the end of the second run
      ladder(14.66, -15.55, -Math.PI / 2, 4.18); // short one by Cookie Joe: against the shelves, up to their tops only
      // An iron bracket bolted to a wall under a board: a plate, an arm and a diagonal strut.
      const bracket = (x, z, nx, nz, y = UY) => {
        add(B(nx ? 0.04 : 0.12, 0.55, nz ? 0.04 : 0.12), iron, x, y - 0.42, z);
        add(B(nx ? 0.5 : 0.07, 0.06, nz ? 0.5 : 0.07), iron, x + nx * 0.25, y - 0.17, z + nz * 0.25);
        add(B(nx ? 0.62 : 0.05, 0.05, nz ? 0.62 : 0.05), iron, x + nx * 0.22, y - 0.42, z + nz * 0.22, nz ? -nz * 0.8 : 0, 0, nx ? nx * 0.8 : 0);
      };
      const runs = [-2.55, -9.0, -15.55, -21.5];
      for (const z of runs) {
        bracket(XE - 0.02, z, -1, 0);
        if (z !== runs[3]) { boards(XW, z, XE, z); bracket(XW + 0.02, z, 1, 0); continue; }
        boards(21.2, z, XE, z); // the last run stops short, its loose end hung from the roof on a rod
        add(C(0.025, 0.025, 4.8, 5), iron, 21.35, UY + 2.35, z);
      }
      // Unbroken ledges down the side walls joining each run to the next, so the whole layer can be walked.
      const ledge = (x, nx, z0, z1) => {
        boards(x, z0, x, z1);
        for (let z = z0 - 0.35; z > z1 + 0.6; z -= 1.6) bracket(x - nx * 0.28, z, nx, 0);
        bracket(x - nx * 0.28, z1 + 0.2, nx, 0);
      };
      ledge(XE - 0.31, -1, runs[0] - 0.31, runs[1] + 0.31);
      ledge(XW + 0.31, 1, runs[1] - 0.31, runs[2] + 0.31);
      ledge(XE - 0.31, -1, runs[2] - 0.31, runs[3] + 0.31);
      // Plank stairs from each run of boards down to the shelf tops, hung beside a shelf so they never block it:
      // shallow enough to walk, with a small landing level with the shelf at the bottom.
      const stairs = (x0, x1, zTop, dir) => {
        const N = 8, low = 4.18, rise = (UY - low) / (N + 1), run = 0.27, cx = (x0 + x1) / 2, w = x1 - x0, len = N * run;
        for (let i = 1; i <= N; i++) {
          const y = UY - i * rise, z = zTop + dir * (i - 0.5) * run;
          add(B(w, 0.06, run + 0.03), [0x7a5638, 0x6a4a30, 0x86603e][i % 3], cx + (i % 2 ? 0.012 : -0.012), y - 0.03, z, 0, (i % 3 - 1) * 0.025, 0);
          platform(x0, z - run / 2, x1, z + run / 2, y);
        }
        const drop = UY - low, tilt = dir * Math.atan2(drop, len);
        for (const x of [x0 + 0.05, x1 - 0.05]) add(B(0.06, 0.16, Math.hypot(drop, len)), dk2, x, (UY + low) / 2 - 0.16, zTop + dir * len / 2, tilt, 0, 0);
        const z0 = zTop + dir * len, zc = z0 + dir * 0.3;
        storeStairs.push({ x0, x1, z0: Math.min(zTop - dir * 0.62, z0), z1: Math.max(zTop - dir * 0.62, z0), low });
        add(B(w, 0.07, 0.6), 0x6b4b32, cx, low - 0.02, zc);
        platform(x0, zc - 0.3, x1, zc + 0.3, low + 0.015);
        for (const z of [zc - 0.2, zc + 0.2]) add(B(w + 0.5, 0.09, 0.09), dk2, cx - 0.2, low - 0.1, z); // bearers nailed to the shelf
      };
      stairs(18.42, 19.14, runs[0] - 0.31, -1);
      stairs(18.42, 19.14, runs[1] + 0.31, 1);
      stairs(15.52, 16.24, runs[2] + 0.31, 1);
      stairs(21.33, 22.05, runs[3] + 0.31, 1);
      // Planks joining the shelves along the east and north walls to the rest.
      for (const [x, z, w, d] of [[22.1, -1, 2.5, 0.5], [22.95, 8.0, 1.3, 0.7]]) {
        add(B(w, 0.11, d), 0x6b4b32, x, 4.2, z);
        platform(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 4.255);
      }
      // Two ways up from the shelf tops: crate towers beside the low cross-planks, a jump below the boards.
      climbStack(16.65, -3.4, 0.9, 0.85, 5.35, 0.04);
      climbStack(16.65, -16.45, 0.9, 0.85, 5.35, -0.05);

      // Pairs of little boards hung from the roof on rods: the way from the high boards up onto the roof trusses.
      for (const [ax, az, bx, bz] of [[16.6, -1.75, 16.6, -0.75], [18.7, -10.0, 17.0, -10.7], [18.7, -14.6, 17.0, -14.7], [19.9, -21.0, 18.3, -20.7]]) {
        for (const [x, z, y] of [[ax, az, 7.5], [bx, bz, 8.5]]) {
          boards(x, z, x + 0.8, z, y);
          for (const rx of [x + 0.05, x + 0.75]) {
            const top = roofY(rx, z) + 0.05;
            add(C(0.02, 0.02, top - y, 5), iron, rx, (top + y) / 2, z);
          }
        }
      }

      // The top layer, across the far end wall: a step up off the last run in the east corner, then short
      // little boards with long jumps between them. Nothing to stand on in the west corner: the marshmallow in the
      // cobweb there has to be grabbed in mid-air with a leap off the last board.
      const TY = 7.4, TZ = WZ + 0.65;
      boards(XE - 0.8, TZ + 0.9, XE, TZ + 0.9, 6.95); bracket(XE - 0.02, TZ + 0.9, -1, 0, 6.95);
      for (const [x0, x1] of [[22.8, XE], [19.4, 20.1], [16.1, 16.8]]) {
        boards(x0, TZ, x1, TZ, TY);
        for (const x of [x0 + 0.2, x1 - 0.2]) bracket(x, WZ + 0.22, 0, 1, TY);
      }

      // Four are rewards up high (shelves, rafters, cobweb) and two are spread through
      // the lower maze, so the hunt uses the whole room instead of only its roof.
      const rafter = [15.2, UY + 0.01, runs[1]], chosen = [];
      const tops = mallowSpots.filter(([x, , z]) => [-3.4, -16.45].every((tz) => Math.hypot(x - 16.65, z - tz) > 1));
      const gap = (s) => Math.min(...[rafter, ...chosen].map((o) => Math.hypot(s[0] - o[0], s[2] - o[2])));
      for (let k = 0; k < 2; k++) chosen.push(tops.reduce((m, s) => (gap(s) > gap(m) ? s : m)));
      for (const s of chosen) s[1] -= 0.12; // resting on the top plank
      const floorCandidates = [];
      for (let z = WZ + 1.2; z < 7.5; z += 1.15) for (let x = 13.0; x < EX - 0.8; x += 1.05) {
        if (solids.some(([x0, z0, x1, z1]) => x > x0 - 0.48 && x < x1 + 0.48 && z > z0 - 0.48 && z < z1 + 0.48)) continue;
        if (Math.hypot(x - joeSpot.x, z - joeSpot.z) < 1.4) continue;
        floorCandidates.push([x, 0.08, z]);
      }
      const low = [];
      const lowGap = (s) => Math.min(...[rafter, ...chosen, ...low].map((o) => Math.hypot(s[0] - o[0], s[2] - o[2])));
      for (let k = 0; k < 2 && floorCandidates.length; k++) {
        const s = floorCandidates.reduce((m, q) => lowGap(q) > lowGap(m) ? q : m);
        low.push(s); floorCandidates.splice(floorCandidates.indexOf(s), 1);
      }
      // Keep the elevated ones first so an in-progress hunt that already took
      // upper pickups leaves the newly added floor finds available.
      // The last one is stuck in the cobweb up in the west corner, at the end of the top-layer jumps.
      mallowSpots.splice(0, mallowSpots.length, ...chosen, rafter, ...low, [XW + 0.42, 8.95, WZ + 0.55]);
    }
    // Old barrels, one on its side.
    for (const [x, z] of [[13.4, 7.6], [14.4, 7.8]]) {
      add(wobble(C(0.42, 0.42, 1.0, 14).translate(0, 0.5, 0), 0.02), 0x6b4a2c, x, 0, z);
      for (const y of [0.15, 0.85]) add(C(0.44, 0.44, 0.06, 14), iron, x, y, z);
    }
    solid(12.9, 7.0, 14.9, 8.4); platform(12.9, 7.0, 14.9, 8.4, 1.0);
    add(wobble(C(0.42, 0.42, 1.0, 14).rotateZ(Math.PI / 2), 0.02), 0x6b4a2c, 14.1, 0.42, 1.2, 0, 0.5);
    solid(13.6, 0.7, 14.6, 1.7); platform(13.6, 0.7, 14.6, 1.7, 0.84);
    // Lumpy old sacks slumped against the crates.
    for (const [x, z, r] of [[18.5, 0.9, 0.2], [18.4, 1.8, -0.4], [15.6, 3.0, 0.8]]) {
      const sk = wobble(new THREE.SphereGeometry(0.45, 10, 7), 0.07); sk.scale(0.8, 0.6, 1);
      add(sk, 0x9e8a68, x, 0.27, z, 0, r);
      platform(x - 0.3, z - 0.35, x + 0.3, z + 0.35, 0.5);
    }
    // Cobwebs: a pale web across the top of each corner and over some cabinets.
    const webM = new THREE.MeshBasicMaterial({ map: webTex(), transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, opacity: 0.85 });
    const webs = [];
    const web = (x, y, z, ax, az, size, down = false) => {
      // Triangle from the corner (x, y, z) out along +-x (ax) and +-z (az), dropping a little.
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, ax * size, -0.15, 0, 0, -0.15, az * size, 0, -size * 0.9, 0], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0, 0, 0.5, 0.5], 2));
      g.setIndex(down ? [0, 1, 3, 0, 3, 2] : [0, 1, 2]);
      webs.push(g.translate(x, y, z)); // all drawn as one, below
    };
    for (const [x, ax] of [[12.25, 1], [EX - 0.25, -1]]) for (const [z, az] of [[WZ + 0.25, 1], [8.75, -1]]) {
      web(x, H, z, ax, az, 1.8); web(x, H - 0.05, z, ax, az, 1.1, true);
    }
    web(12.25, 9.4, WZ + 0.25, 1, 1, 1.5, true); // extra thick where the last marshmallow is stuck
    web(12.25, 2.7, DOOR_Z1 + 0.05, 1, 1, 0.7);
    for (const x of [16, 20.5]) for (const s of [-1, 1]) web(x, H - 0.25, s * 0.15, 0, s, 1.4, true);
    const allWebs = new THREE.Mesh(mergeGeometries(webs), webM); allWebs.userData.noInk = true; root.add(allWebs);
    // One dim, flickering oil lantern hanging from a beam.
    add(B(4.5, 0.26, 0.24), 0x5a3b22, 18.25, H - 0.1, 0); // the beam it hangs from, between the two trusses
    trussTop(16, -0.12, 20.5, 0.12);
    add(C(0.015, 0.015, 1.0, 4), iron, 18, H - 0.75, 0);
    add(new THREE.ConeGeometry(0.2, 0.18, 6), iron, 18, H - 1.3, 0);
    small(add(C(0.14, 0.14, 0.32, 6), M.window, 18, H - 1.55, 0));
    add(C(0.18, 0.18, 0.05, 6), iron, 18, H - 1.73, 0);
    storeLight = new PointLight(0xffa850, 3.5, 12, 1.6);
    storeLight.position.set(18, H - 1.8, 0); root.add(storeLight);
    // Two more lanterns down the wing, hanging from its trusses.
    for (const z of [-11.5, -19.9]) {
      add(C(0.015, 0.015, 1.0, 4), iron, 18, H - 0.75, z);
      add(new THREE.ConeGeometry(0.2, 0.18, 6), iron, 18, H - 1.3, z);
      small(add(C(0.14, 0.14, 0.32, 6), M.window, 18, H - 1.55, z));
      add(C(0.18, 0.18, 0.05, 6), iron, 18, H - 1.73, z);
      const l = new PointLight(0xffa850, 3.5, 13, 1.6);
      l.position.set(18, H - 1.8, z); root.add(l); wingLights.push(l);
    }
  }
  // The door: planked on both faces with iron straps and a ring handle each side. Swings into the storage room.
  const door = new THREE.Group(); door.name = 'bakeryStoreDoor'; door.position.set(12, 0, DOOR_Z0 + 0.03); root.add(door);
  {
    const dw = DOOR_Z1 - DOOR_Z0 - 0.06;
    add(wobble(B(0.1, 2.55, dw, 1, 3, 3), 0.008), 0x5a3a22, 0, 1.28, dw / 2, 0, 0, 0, door);
    for (const sx of [-1, 1]) {
      for (let i = 1; i < 4; i++) add(B(0.02, 2.5, 0.02), 0x3a2414, sx * 0.055, 1.28, i * dw / 4, 0, 0, 0, door);
      for (const y of [0.45, 2.1]) {
        add(B(0.03, 0.12, dw * 0.85), 0x26262b, sx * 0.065, y, dw * 0.45, 0, 0, 0, door);
        for (const zz of [0.1, dw * 0.45, dw * 0.8]) small(add(new THREE.SphereGeometry(0.025, 6, 4), 0x55555c, sx * 0.085, y, zz, 0, 0, 0, door));
      }
      add(new THREE.TorusGeometry(0.07, 0.015, 6, 12), 0x26262b, sx * 0.09, 1.2, dw - 0.18, 0, Math.PI / 2, 0, door);
      add(B(0.02, 0.18, 0.1), 0x26262b, sx * 0.065, 1.28, dw - 0.18, 0, 0, 0, door);
    }
  }

  // ================= Moving cookies =================
  const A0 = CUT_X, A1 = TX + 1.2, LA = A0 - A1; // line A runs toward -x
  const B0 = TX + 1.2, B1 = 2.6, LB = B1 - B0;        // line B runs toward +x
  const GAP = 0.5, SPEED = 0.45;
  const nA = Math.floor(LA / GAP), nB = Math.floor(LB / GAP), N = (nA + nB) * 2;
  const cookieM = new THREE.MeshStandardMaterial({ map: cookieTex(), roughness: 0.9 });
  const cookies = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 16), cookieM, N);
  const icing = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.14, 0.015, 16), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }), N);
  const sprinkles = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.27, 0.27).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: sprinkleTex(), transparent: true, alphaTest: 0.4 }), N);
  for (const m of [cookies, icing, sprinkles]) { m.name = 'bakeryCookies'; m.userData.noInk = true; m.frustumCulled = false; m.userData.within = true; root.add(m); }
  const DOUGH = new THREE.Color(0xf1d9a8), BAKED = new THREE.Color(0xc98a4b), tmp = new THREE.Color(), mx4 = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  let t = 0, doorA = 0, doorOpen = false;
  function placeCookies() {
    let k = 0;
    for (const lane of [-0.26, 0.26]) {
      for (let i = 0; i < nA; i++) {
        // Both lanes are cut together: a new pair appears under the cutter at the moment it hits the dough.
        const s = (((t * SPEED / GAP) % 1) + i) * GAP, x = A0 - s, z = ZA + lane;
        mx4.makeTranslation(x, BELT_Y + 0.03, z); cookies.setMatrixAt(k, mx4);
        const bake = THREE.MathUtils.clamp((O1 - x) / OL, 0, 1);
        cookies.setColorAt(k, tmp.copy(DOUGH).lerp(BAKED, bake));
        icing.setMatrixAt(k, x < ICE_X ? mx4.makeTranslation(x, BELT_Y + 0.06, z) : zero);
        sprinkles.setMatrixAt(k, zero);
        k++;
      }
      for (let i = 0; i < nB; i++) {
        const s = (t * SPEED + i * GAP + (lane > 0 ? GAP / 2 : 0)) % LB, x = B0 + s, z = ZB + lane;
        mx4.makeTranslation(x, BELT_Y + 0.03, z); cookies.setMatrixAt(k, mx4);
        cookies.setColorAt(k, BAKED);
        icing.setMatrixAt(k, mx4.makeTranslation(x, BELT_Y + 0.06, z));
        sprinkles.setMatrixAt(k, x > SPR_X ? mx4.makeTranslation(x, BELT_Y + 0.072, z) : zero);
        k++;
      }
    }
    for (const m of [cookies, icing, sprinkles]) m.instanceMatrix.needsUpdate = true;
    cookies.instanceColor.needsUpdate = true;
  }
  placeCookies();

  outlineHeld(root, 0.03);

  // Cookie Joe is tucked into a dead end of the shelf maze (joeSpot). He is deliberately
  // separate from the baked scenery so he remains a character rather than part of the furniture.
  const cookieJoe = buildCookieJoe();
  cookieJoe.root.name = 'Cookie Joe';
  cookieJoe.root.position.set(joeSpot.x, 0.02, joeSpot.z);
  cookieJoe.root.rotation.y = joeSpot.ry;
  const cookieJoeRestYaw = cookieJoe.root.rotation.y;
  cookieJoe.root.scale.setScalar(1.34);
  root.add(cookieJoe.root);
  courseSolid(joeSpot.x - 0.6, joeSpot.z - 0.6, joeSpot.x + 0.6, joeSpot.z + 0.6, 0, 2.5); // the rafters above him stay clear

  M.belt.userData.own = M.dough.userData.own = true; // their pictures slide along
  bake(root, [cookies, icing, sprinkles, cutter, paddle, spr, door, cookieJoe.root]);

  // Chimney smoke: soft cartoon puffs (with an ink rim) that billow up out of both chimneys, swell, drift
  // downwind and shrink away.
  const CHIMS = [[-4.5, 3.5], [6, -4]], PUFFS = 11;
  const puffGeo = wobble(new THREE.IcosahedronGeometry(0.55, 2), 0.06);
  const puffs = new THREE.InstancedMesh(puffGeo, std({ color: 0xe9ecef, roughness: 1 }), CHIMS.length * PUFFS);
  const puffInk = new THREE.InstancedMesh(puffGeo, new THREE.MeshBasicMaterial({ color: 0x1a1a1a, side: THREE.BackSide }), CHIMS.length * PUFFS);
  for (const m of [puffs, puffInk]) { m.frustumCulled = false; m.userData.within = true; root.add(m); }
  const puffInfo = Array.from({ length: CHIMS.length * PUFFS }, (_, i) => ({ o: (i % PUFFS) / PUFFS + Math.random() * 0.05, sx: (Math.random() - 0.5) * 0.5, sz: (Math.random() - 0.5) * 0.5, r: Math.random() * 6 }));
  const puffM = new THREE.Matrix4(), puffQ = new THREE.Quaternion(), puffE = new THREE.Euler(), puffP = new THREE.Vector3(), puffS = new THREE.Vector3();
  const updateSmoke = (time) => {
    puffInfo.forEach((pf, i) => {
      const [cx, cz] = CHIMS[(i / PUFFS) | 0], age = (time * 0.18 + pf.o) % 1;
      const sc = Math.pow(Math.sin(age * Math.PI), 0.7) * (0.55 + age * 1.3);
      puffP.set(cx + pf.sx + age * age * 3.2 + Math.sin(time * 1.3 + pf.r) * 0.15 * age, H + 5.3 + age * 6, cz + pf.sz + Math.sin(time * 0.9 + pf.r) * 0.25 * age);
      puffQ.setFromEuler(puffE.set(pf.r, pf.r * 2 + time * 0.3, 0));
      puffM.compose(puffP, puffQ, puffS.setScalar(Math.max(0.001, sc)));
      puffs.setMatrixAt(i, puffM);
      puffM.compose(puffP, puffQ, puffS.setScalar(Math.max(0.001, sc * 1.09 + 0.02)));
      puffInk.setMatrixAt(i, puffM);
    });
    puffs.instanceMatrix.needsUpdate = puffInk.instanceMatrix.needsUpdate = true;
  };
  updateSmoke(0);

  const local = new THREE.Vector3();
  return {
    update(dt, playerPos) {
      if (playerPos && Math.hypot(playerPos.x - BAKERY.x, playerPos.z - BAKERY.z) > 70) return; // too far to see the details
      t += dt;
      belt.offset.x -= dt * SPEED / 0.5;
      dough.offset.x -= dt * SPEED / 0.5;
      stream.offset.y += dt * 1.5;
      updateSprinkles(dt);
      doorA += Math.sign((doorOpen ? 1 : 0) - doorA) * Math.min(Math.abs((doorOpen ? 1 : 0) - doorA), dt * 2.5);
      door.rotation.y = doorA * doorA * (3 - 2 * doorA) * Math.PI * 0.5;
      storeLight.intensity = 3.2 + Math.sin(t * 9) * 0.4 + Math.sin(t * 23) * 0.3;
      wingLights.forEach((l, i) => { l.intensity = 3.2 + Math.sin(t * 8 + i * 2) * 0.4 + Math.sin(t * 21 + i) * 0.3; });
      paddle.rotation.y += dt * 2.2;
      const ph = (t * SPEED / GAP) % 1; // one stamp per cookie gap, bottoming out just as the new pair appears
      cutter.position.y = 1.5 - 0.42 * Math.max(0, Math.cos(ph * Math.PI * 2)) ** 6;
      M.glow.emissiveIntensity = 1.5 + Math.sin(t * 7) * 0.15 + Math.sin(t * 13.3) * 0.1;
      placeCookies();
      updateSmoke(t);
    },
    // Is this point inside the dim storage room at the back?
    inStoreRoom(p, depth = 0) { // depth: how far past the doorway counts
      const x = p.x - BAKERY.x, z = p.z - BAKERY.z;
      return x > 12.1 + depth && x < EX && z < 9 && z > WZ && p.y < Math.max(H + 1, roofY(x, z) + 0.5);
    },
    // Keep the player out of the walls and machines.
    pushOut(p, rad, feetY = p.y - 1.7) {
      local.set(p.x - BAKERY.x, 0, p.z - BAKERY.z);
      if (local.x < -13 || local.x > EX + 1 || local.z > 10 || local.z < WZ - 1) return;
      for (const [x0, z0, x1, z1] of solids) {
        const a0 = x0 - rad, a1 = x1 + rad, b0 = z0 - rad, b1 = z1 + rad;
        if (local.x <= a0 || local.x >= a1 || local.z <= b0 || local.z >= b1) continue;
        // Once landed on a course piece, its footprint must stop behaving like
        // a floor-to-ceiling wall so the player can run across the top.
        const onTop = storePlatforms.some((q) => feetY >= q.y - 0.16 && x0 >= q.x0 - 0.08 && x1 <= q.x1 + 0.08 && z0 >= q.z0 - 0.08 && z1 <= q.z1 + 0.08);
        if (onTop) continue;
        const dx = Math.min(local.x - a0, a1 - local.x), dz = Math.min(local.z - b0, b1 - local.z);
        if (dx < dz) local.x = local.x - a0 < a1 - local.x ? a0 : a1;
        else local.z = local.z - b0 < b1 - local.z ? b0 : b1;
      }
      // Collide with the thin sides of raised shelves and rafters only while
      // the player's body overlaps their height, leaving the space below open.
      const climbing = onStairs(local.x, local.z, feetY);
      for (const q of storeCourseSolids) {
        if (climbing && q.y0 > 4.5) continue;
        if (feetY >= q.y1 - 0.04 || p.y <= q.y0 + 0.04) continue;
        const a0 = q.x0 - rad, a1 = q.x1 + rad, b0 = q.z0 - rad, b1 = q.z1 + rad;
        if (local.x <= a0 || local.x >= a1 || local.z <= b0 || local.z >= b1) continue;
        const dx = Math.min(local.x - a0, a1 - local.x), dz = Math.min(local.z - b0, b1 - local.z);
        if (dx < dz) local.x = local.x - a0 < a1 - local.x ? a0 : a1;
        else local.z = local.z - b0 < b1 - local.z ? b0 : b1;
      }
      // Up on the trusses the roof slopes down to head height: slide back toward the ridge.
      if (feetY > 9 && p.y > H + 1) {
        const wing = local.z < -9, full = wing ? WHW : 9.2, off = wing ? local.x - WX : local.z;
        const room = Math.max(0, full * (1 - (p.y + 0.3 - H) / (wing ? WRISE : 3.2))), over = Math.abs(off) - room;
        if (over > 0) { const back = Math.sign(off) * Math.min(over, 0.15); if (wing) local.x -= back; else local.z -= back; }
      }
      // The storage door: solid while closed, and its open leaf sticks into the storage room.
      const dbox = doorA < 0.5 ? [11.8, DOOR_Z0, 12.2, DOOR_Z1] : [12, DOOR_Z0 - 0.1, 13.3, DOOR_Z0 + 0.1];
      {
        const [x0, z0, x1, z1] = dbox, a0 = x0 - rad, a1 = x1 + rad, b0 = z0 - rad, b1 = z1 + rad;
        if (local.x > a0 && local.x < a1 && local.z > b0 && local.z < b1) {
          const dx = Math.min(local.x - a0, a1 - local.x), dz = Math.min(local.z - b0, b1 - local.z);
          if (dx < dz) local.x = local.x - a0 < a1 - local.x ? a0 : a1;
          else local.z = local.z - b0 < b1 - local.z ? b0 : b1;
        }
      }
      p.x = local.x + BAKERY.x; p.z = local.z + BAKERY.z;
    },
    groundAt(p, feetY) {
      const x = p.x - BAKERY.x, z = p.z - BAKERY.z;
      let best = -Infinity;
      const step = onStairs(x, z, feetY) ? 0.55 : 0.28;
      for (const q of storePlatforms) {
        if (x < q.x0 - 0.22 || x > q.x1 + 0.22 || z < q.z0 - 0.22 || z > q.z1 + 0.22) continue;
        if (feetY >= q.y - step && q.y > best) best = q.y;
      }
      return best;
    },
    // Height of the storage room's sloping roof above this spot, or null elsewhere (so jumps bump into it).
    roofAt(p) {
      if (!this.inStoreRoom(p)) return null;
      const x = p.x - BAKERY.x, z = p.z - BAKERY.z;
      return roofY(x, z);
    },
    // Is the player standing by the storage room door?
    nearDoor(p) {
      return Math.hypot(p.x - BAKERY.x - 12, p.z - BAKERY.z - (DOOR_Z0 + DOOR_Z1) / 2) < 1.9 && p.y < 4;
    },
    // Close and looking toward the frightened cookie hiding behind the storage shelves.
    nearCookieJoe(p, yaw) {
      if (!this.inStoreRoom(p) || p.y > 2.6) return false; // only from down on his level, not up on the shelves
      const wx = BAKERY.x + cookieJoe.root.position.x, wz = BAKERY.z + cookieJoe.root.position.z;
      const dx = wx - p.x, dz = wz - p.z, d = Math.hypot(dx, dz);
      if (d > 2.2 || d < 0.001) return false; // short, so he can't be talked to through a shelf
      if ((-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / d <= 0.42) return false;
      // And nothing solid (shelf, wall) between the player and him.
      const ax = p.x - BAKERY.x, az = p.z - BAKERY.z, bx = cookieJoe.root.position.x, bz = cookieJoe.root.position.z;
      const blocks = (x0, z0, x1, z1) => {
        if (bx >= x0 && bx <= x1 && bz >= z0 && bz <= z1) return false; // his own footprint
        if (ax >= x0 && ax <= x1 && az >= z0 && az <= z1) return false;
        let t0 = 0, t1 = 1;
        for (const [o, dd, lo, hi] of [[ax, bx - ax, x0, x1], [az, bz - az, z0, z1]]) {
          if (Math.abs(dd) < 1e-9) { if (o < lo || o > hi) return false; continue; }
          let u = (lo - o) / dd, v = (hi - o) / dd; if (u > v) [u, v] = [v, u];
          t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return false;
        }
        return true;
      };
      if (solids.some(([x0, z0, x1, z1]) => blocks(x0, z0, x1, z1))) return false;
      return !storeCourseSolids.some((q) => q.y0 < 1.6 && q.y1 > 0.6 && blocks(q.x0, q.z0, q.x1, q.z1));
    },
    faceCookieJoe(p) {
      const dx = p.x - (BAKERY.x + cookieJoe.root.position.x);
      const dz = p.z - (BAKERY.z + cookieJoe.root.position.z);
      if (Math.hypot(dx, dz) > 1e-4) cookieJoe.root.rotation.y = Math.atan2(dx, dz);
    },
    cookieJoeLookTarget(out) {
      return out.set(BAKERY.x + cookieJoe.root.position.x, 1.25, BAKERY.z + cookieJoe.root.position.z);
    },
    jimboHome(out) {
      return out.set(BAKERY.x + cookieJoe.root.position.x - 0.9, 0.03, BAKERY.z + cookieJoe.root.position.z + 0.35);
    },
    faceCookieJoeBack() { cookieJoe.root.rotation.y = cookieJoeRestYaw; },
    solids,
    get lowSolids() { return storeCourseSolids.filter((q) => q.y0 < 1).map((q) => [q.x0, q.z0, q.x1, q.z1]); },
    mallowSpots,
    storeLadders,
    storePlatforms,
    get doorOpen() { return doorOpen; },

    toggleDoor() { doorOpen = !doorOpen; },
    snapDoor(open) { doorOpen = open; doorA = open ? 1 : 0; door.rotation.y = doorA * Math.PI * 0.5; },
  };
}
