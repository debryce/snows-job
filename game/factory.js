import * as THREE from 'three';
import { PointLight } from './gfx.js';
import { bake } from './bake.js';
import { STATION_MATS, buildStations } from './workstations.js';
import { BACK_MATS, buildBackRoom } from './backroom.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tex } from './townkit.js';
import { createElves } from './elves.js';
import { createAlarms } from './alarm.js';

// Inside the castle: one giant factory hall. Corrugated steel walls over a brick band, steel columns
// and roof trusses, two long conveyor belts carrying presents past a hopper, stamping presses and
// a wrapping tunnel, huge riveted boilers with pipes, giant wall gears, a travelling crane and a
// catwalk. Static parts are merged per material with one ink shell; moving parts are separate.
// The entrance wall is at z = 10 (door in the middle); the hall runs back to z = -150, x from -30 to 30.
export const FACTORY = { X: 30, ZF: 10, ZB: -150, H: 20, WT: 1.8 }; // WT: thickness of the entrance wall
export const FACTORY_SKY = new THREE.HemisphereLight(0xfff2da, 0x4a4038, 1.25);

const T = (w, h, draw, size) => { const t = tex(w, h, draw); t.repeat.set(1 / size, 1 / size); return t; };
const concrete = T(256, 256, (g, w, h) => {
  g.fillStyle = '#8d9096'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { const v = 120 + Math.random() * 40 | 0; g.fillStyle = `rgba(${v},${v},${v + 4},0.35)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(40,35,30,0.08)'; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 30 + Math.random() * 30, 18, Math.random() * 3, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(50,50,55,0.6)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h);
}, 4);
const corrugated = T(128, 128, (g, w, h) => {
  for (let x = 0; x < w; x++) { const v = 128 + Math.sin(x / w * Math.PI * 8) * 30 | 0; g.fillStyle = `rgb(${v - 30},${v - 8},${v + 10})`; g.fillRect(x, 0, 1, h); }
  g.fillStyle = 'rgba(30,40,50,0.5)'; g.fillRect(0, h - 3, w, 3);
  for (let x = 4; x < w; x += 16) { g.fillStyle = '#2a3540'; g.fillRect(x, h - 8, 3, 3); }
  for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(120,70,30,0.12)'; g.fillRect(Math.random() * w, Math.random() * h, 3, 20 + Math.random() * 30); }
}, 3);
const brick = T(256, 128, (g, w, h) => {
  g.fillStyle = '#5a3a30'; g.fillRect(0, 0, w, h);
  for (let r = 0; r < 8; r++) for (let x = -(r % 2) * 16; x < w; x += 32) {
    const v = Math.random() * 30 | 0; g.fillStyle = `rgb(${150 + v},${70 + v / 2},${55 + v / 3})`; g.fillRect(x + 2, r * 16 + 2, 28, 12);
  }
}, 2);
const plate = T(128, 128, (g, w, h) => {
  g.fillStyle = '#4d5560'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#353b44'; g.lineWidth = 3; g.strokeRect(1, 1, w - 2, h - 2);
  g.fillStyle = '#6c7682'; for (const [x, y] of [[8, 8], [w - 8, 8], [8, h - 8], [w - 8, h - 8], [w / 2, 8], [w / 2, h - 8]]) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
}, 1.5);
const hazard = T(128, 128, (g, w, h) => {
  g.fillStyle = '#f2c21b'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#1b1b1b';
  for (let i = -w; i < w * 2; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i + 16 - h, h); g.lineTo(i - h, h); g.fill(); }
}, 1);
const crateTex = T(128, 128, (g, w, h) => {
  g.fillStyle = '#a77a48'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 21) { g.fillStyle = 'rgba(60,35,15,0.6)'; g.fillRect(0, y, w, 2); }
  g.strokeStyle = '#6d4a28'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
  g.beginPath(); g.moveTo(8, 8); g.lineTo(w - 8, h - 8); g.stroke();
}, 1.2);
const beltTex = (() => {
  const t = tex(64, 64, (g, w, h) => {
    g.fillStyle = '#26282c'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) { g.fillStyle = '#383b41'; g.fillRect(0, y, w, 3); }
  });
  t.repeat.set(1, 20);
  return t;
})();
const signTex = tex(512, 128, (g, w, h) => {
  g.fillStyle = '#7d1d1d'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#f2c443'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
  g.fillStyle = '#f7e7b0'; g.font = 'bold 64px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText("SANTA'S WORKSHOP", w / 2, h / 2 + 4, w - 40);
});

// Box-like UVs in metres, so every texture keeps the same scale on every part.
function metreUV(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ax >= ay && ax >= az ? [p.getZ(i), p.getY(i)] : ay >= az ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = u; uv[i * 2 + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}
function jiggle(geo, a, seed) {
  if (!a) return geo;
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = Math.sin(x * 1.3 + seed) * Math.sin(y * 1.1 + seed * 2) + 0.5 * Math.sin(z * 1.7 + seed * 3);
    p.setXYZ(i, x + n * a, y + n * a * 0.4, z + n * a);
  }
  return geo;
}
// An inside-out copy grown by a fixed few centimetres, for the ink outline.
function inkShell(geo, t = 0.05) {
  const k = new THREE.BufferGeometry().setAttribute('position', geo.attributes.position.clone());
  k.computeBoundingBox();
  const s = new THREE.Vector3(), c = new THREE.Vector3();
  k.boundingBox.getSize(s); k.boundingBox.getCenter(c);
  return k.translate(-c.x, -c.y, -c.z).scale((s.x + t * 2) / Math.max(s.x, 0.01), (s.y + t * 2) / Math.max(s.y, 0.01), (s.z + t * 2) / Math.max(s.z, 0.01)).translate(c.x, c.y, c.z);
}
export const VOID = new THREE.MeshBasicMaterial({ color: 0x000000 });
export const INK = new THREE.MeshBasicMaterial({ color: 0x141414, side: THREE.BackSide });
// A loose mesh (for moving parts) with its own ink shell.
export function inked(geo, mat, t = 0.04) {
  if (geo.index) geo = geo.toNonIndexed();
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.add(new THREE.Mesh(inkShell(geo, t), INK));
  return m;
}

const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };

// Built in steps (it yields between them), so that it can be done a little per frame ahead of time: see castle.js.
export function* createFactory(interior, frontWallGeo) {
  const { X, ZF, ZB, H, WT } = FACTORY;
  const M = {
    floor: new THREE.MeshStandardMaterial({ map: concrete, roughness: 0.95 }),
    wall: new THREE.MeshStandardMaterial({ map: corrugated, roughness: 0.6, metalness: 0.3 }),
    brick: new THREE.MeshStandardMaterial({ map: brick, roughness: 0.95 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x3d4652, roughness: 0.55, metalness: 0.5 }),
    plate: new THREE.MeshStandardMaterial({ map: plate, roughness: 0.6, metalness: 0.4 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xe8b21c, roughness: 0.55 }),
    red: new THREE.MeshStandardMaterial({ color: 0xb2312a, roughness: 0.55 }),
    green: new THREE.MeshStandardMaterial({ color: 0x3e6e52, roughness: 0.6 }),
    copper: new THREE.MeshStandardMaterial({ color: 0xb8703e, roughness: 0.4, metalness: 0.6 }),
    hazard: new THREE.MeshStandardMaterial({ map: hazard, roughness: 0.7 }),
    crate: new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.9 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf1ede2, roughness: 0.6 }),
    glow: new THREE.MeshStandardMaterial({ color: 0xfff1c8, emissive: 0xffdf96, emissiveIntensity: 1.6 }),
    sky: new THREE.MeshStandardMaterial({ color: 0xbfd3ea, emissive: 0x9fb8d8, emissiveIntensity: 0.6, roughness: 1 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.9 }),
    sign: new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6 }),
    voidBlack: VOID,
    ...STATION_MATS,
    ...BACK_MATS,
  };
  const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  let seed = 1;
  // add(kind, geometry, position, rotation, { ink, wob, scale }); each adder collects into its own merged meshes.
  const makeAdder = (lists, inks) => (kind, geo, [x, y, z], [rx, ry, rz] = [0, 0, 0], o = {}) => {
    if (geo.index) geo = geo.toNonIndexed();
    geo.computeVertexNormals();
    if (o.uv !== false) metreUV(geo);
    jiggle(geo, o.wob ?? 0.015, seed++);
    geo.computeVertexNormals();
    mm.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), o.scale ?? one);
    if (o.ink !== false) inks.push(inkShell(geo, o.inkT ?? 0.05).applyMatrix4(mm));
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    lists[kind].push(geo.applyMatrix4(mm));
  };
  const newLists = () => Object.fromEntries(Object.keys(M).map((k) => [k, []]));
  const lists = newLists(), inks = [], roomLists = newLists(), roomInks = [];
  const add = makeAdder(lists, inks), addRoom = makeAdder(roomLists, roomInks);
  // Santa's furniture and inner walls: their own merged meshes, so they can fade away for his fight.
  const decorLists = newLists(), decorInks = [], addDecor = makeAdder(decorLists, decorInks);
  const decor = new THREE.Group(); decor.name = 'santaDecor'; // put in the room once that exists
  const mergeInto = function* (group, lists, inks) {
    const still = new THREE.Group();
    for (const [k, list] of Object.entries(lists)) if (list.length) {
      const mesh = new THREE.Mesh(mergeGeometries(list), M[k]);
      mesh.userData.noInk = true; still.add(mesh);
      yield;
    }
    const ink = new THREE.Mesh(mergeGeometries(inks), INK);
    ink.userData.noInk = true; still.add(ink);
    yield;
    bake(still);
    group.add(...still.children);
  };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const C = (r0, r1, h, s = 16) => new THREE.CylinderGeometry(r0, r1, h, s);
  const solids = [];   // [x0, x1, z0, z1]
  const circles = [];  // [x, z, r]
  const solid = (x, z, w, d) => {
    const s = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
    solids.push(s);
    return s;
  };
  const moving = [];   // per-frame animators

  // --- Shell: floor, walls with a brick band, ceiling with skylights ---
  const L = ZF - ZB, CZ = (ZF + ZB) / 2;
  add('floor', new THREE.PlaneGeometry(X * 2, L).rotateX(-Math.PI / 2), [0, 0, CZ], undefined, { ink: false, wob: 0 });
  yield;
  for (const s of [-1, 1]) add('wall', B(1, H, L + 2), [s * (X + 0.5), H / 2, CZ], undefined, { ink: false, wob: 0 });
  add('wall', frontWallGeo, [0, 0, ZF], undefined, { ink: false, wob: 0 });
  yield;
  for (const s of [-1, 1]) add('brick', B(X - 3.3, 3, 0.2), [s * (X + 3.3) / 2, 1.5, ZB + 0.1], undefined, { wob: 0, inkT: 0.04 });
  for (const s of [-1, 1]) add('brick', B(0.2, 3, L), [s * (X - 0.1), 1.5, CZ], undefined, { wob: 0, inkT: 0.04 });
  yield;
  for (const s of [-1, 1]) add('brick', B(X - 1.6, 3, 0.2), [s * (X + 1.6) / 2, 1.5, ZF - 0.1], undefined, { wob: 0, inkT: 0.04 });
  // Ink seams along every room edge so the shell reads as cartoon too.
  const seam = 0.09;
  for (const [y, sy] of [[0.02, 1], [3, 1], [H - 0.02, 1]]) {
    for (const s of [-1, 1]) add('dark', B(X - 3.3, seam, seam), [s * (X + 3.3) / 2, y, ZB + (y === 3 ? 0.2 : 0)], undefined, { ink: false, wob: 0 });
    for (const s of [-1, 1]) add('dark', B(seam, seam, L), [s * (X - (y === 3 ? 0.2 : 0)), y, CZ], undefined, { ink: false, wob: 0 });
    for (const s of [-1, 1]) add('dark', B(X - 1.25, seam, seam), [s * (X + 1.25) / 2, y, ZF - (y === 3 ? 0.2 : 0)], undefined, { ink: false, wob: 0 });
  }
  yield;
  for (const sx of [-1, 1]) for (const z of [ZB, ZF]) add('dark', B(seam, H, seam), [sx * X, H / 2, z], undefined, { ink: false, wob: 0 });
  // Arched steel doorframe around the opening (matches the castle's arched doors: half width 1.2, arch from 2.6).
  {
    const fr = new THREE.Shape();
    fr.moveTo(-1.65, 0); fr.lineTo(-1.65, 2.6); fr.absarc(0, 2.6, 1.65, Math.PI, 0, true); fr.lineTo(1.65, 0); fr.lineTo(1.2, 0);
    fr.lineTo(1.2, 2.6); fr.absarc(0, 2.6, 1.2, 0, Math.PI, false); fr.lineTo(-1.2, 0); fr.closePath();
    add('yellow', new THREE.ExtrudeGeometry(fr, { depth: 0.25, bevelEnabled: false, curveSegments: 12 }), [0, 0, ZF - 0.2], undefined, { wob: 0, inkT: 0.04 });
  }
  yield;
  add('dark', B(X * 2 + 2, 1, L + 2), [0, H + 0.5, CZ], undefined, { ink: false, wob: 0 });
  for (let x = -20; x <= 20; x += 10) add('glow', B(2.2, 0.15, L - 8), [x, H - 0.1, CZ], undefined, { wob: 0, inkT: 0.06 });
  solids.push([-X - 1, -X + 0.2, ZB - 1, ZF + 1], [X - 0.2, X + 1, ZB - 1, ZF + 1], [-X, -1.25, ZF, ZF + WT], [1.25, X, ZF, ZF + WT], [-1.25, 1.25, ZF + WT - 0.05, ZF + WT + 0.3]);
  // Daylight past the doorway.
  yield;
  add('voidBlack', new THREE.PlaneGeometry(3, 4.2).rotateY(Math.PI), [0, 2.1, ZF + WT - 0.02], undefined, { ink: false, wob: 0 });

  // --- Steel: I-beam columns along the walls and down two aisles, trusses across the roof ---
  const ibeam = (x, z, h, ry = 0) => {
    add('steel', B(0.5, h, 0.08), [x, h / 2, z], [0, ry, 0], { wob: 0 });
    for (const s of [-1, 1]) add('steel', B(0.08, h, 0.45), [x + Math.cos(ry) * s * 0.25, h / 2, z - Math.sin(ry) * s * 0.25], [0, ry, 0], { wob: 0, inkT: 0.03 });
    add('steel', B(0.9, 0.2, 0.9), [x, 0.1, z], undefined, { wob: 0 });
  };
  const trussZ = [];
  for (let z = ZF - 6; z > ZB; z -= 10) {
    trussZ.push(z);
    for (const s of [-1, 1]) { ibeam(s * (X - 0.5), z, H - 1, Math.PI / 2); solid(s * X, z, 1.9, 0.9); } // solid right back into the wall
    for (const s of [-1, 1]) { ibeam(s * 16, z, H - 1); circles.push([s * 16, z, 0.45]); }
    add('steel', B(X * 2, 0.35, 0.35), [0, H - 5, z], undefined, { wob: 0 });
    add('steel', B(X * 2, 0.35, 0.35), [0, H - 1.2, z], undefined, { wob: 0 });
    for (let x = -X + 2.5, k = 0; x < X - 1; x += 5, k++) {
      add('steel', B(0.2, 3.8, 0.2), [x, H - 3.1, z], undefined, { wob: 0, inkT: 0.03 });
      add('steel', B(0.18, Math.hypot(5, 3.8) - 0.2, 0.18), [x + 2.5, H - 3.1, z], [0, 0, (k % 2 ? 1 : -1) * Math.atan2(5, 3.8)], { wob: 0, inkT: 0.03 });
    }
  }
  // Purlins running the length of the roof.
  yield;
  for (let x = -25; x <= 25; x += 12.5) add('steel', B(0.25, 0.25, L), [x, H - 0.9, CZ], undefined, { wob: 0, inkT: 0.03 });

  // --- Hanging lamps: green enamel shades on long rods ---
  for (const z of trussZ) for (const x of [-22, -8, 8, 22]) {
    add('steel', C(0.06, 0.06, 0.3, 6), [x, H - 5.25, z], undefined, { wob: 0, inkT: 0.02 });
    add('green', new THREE.ConeGeometry(0.9, 0.6, 14, 1, true), [x, H - 5.6, z], undefined, { wob: 0, inkT: 0.03 });
    add('glow', new THREE.SphereGeometry(0.28, 10, 8), [x, H - 5.85, z], undefined, { wob: 0, ink: false });
  }
  // (The hall's own soft light from above, FACTORY_SKY, is added to the world's in main.js: a light of its own here would
  // change how many there are, and every shader in the game would be made again at the door.)
  yield;
  for (const [x, z] of [[-10, -5], [10, -25], [-10, -45], [10, -62]]) {
    const l = new PointLight(0xffe2a8, 60, 45, 1.6);
    l.position.set(x, H - 6.5, z); interior.add(l);
  }

  // --- Conveyor belts carrying presents toward the door ---
  const BZ0 = -63.5, BZ1 = -5, HZ = -64.5, BL = BZ1 - BZ0, BW = 2.2, BH = 1.1;
  const belts = [];
  const riders = []; // presents on the belts, solid and stand-on-able while they ride
  for (const bx of [-7, 7]) {
    for (const s of [-1, 1]) {
      add('yellow', B(0.18, 0.35, BL + 0.4), [bx + s * (BW / 2 + 0.09), BH + 0.05, (BZ0 + BZ1) / 2], undefined, { wob: 0 });
      for (let z = BZ0 + 1; z < BZ1; z += 3) add('steel', B(0.15, BH - 0.1, 0.15), [bx + s * (BW / 2 - 0.1), (BH - 0.1) / 2, z], undefined, { wob: 0, inkT: 0.03 });
    }
    add('steel', B(BW, 0.25, BL), [bx, BH - 0.18, (BZ0 + BZ1) / 2], undefined, { wob: 0 });
    for (const z of [BZ0, BZ1]) add('steel', C(0.2, 0.2, BW, 12).rotateZ(Math.PI / 2), [bx, BH - 0.12, z], undefined, { wob: 0 });
    const beltMat = new THREE.MeshStandardMaterial({ map: beltTex.clone(), roughness: 0.8 });
    beltMat.map.repeat.set(1, BL / 2);
    const belt = new THREE.Mesh(new THREE.PlaneGeometry(BW, BL).rotateX(-Math.PI / 2), beltMat);
    belt.position.set(bx, BH + 0.01, (BZ0 + BZ1) / 2);
    interior.add(belt);
    belts.push(beltMat.map);
    add('hazard', new THREE.PlaneGeometry(BW + 2, BL + 2).rotateX(-Math.PI / 2), [bx, 0.012, (BZ0 + BZ1) / 2], undefined, { ink: false, wob: 0, uv: true });
    add('floor', new THREE.PlaneGeometry(BW + 1.2, BL + 1.2).rotateX(-Math.PI / 2), [bx, 0.02, (BZ0 + BZ1) / 2], undefined, { ink: false, wob: 0 });
    // The belt is a raised floor: jump up onto it and it carries you toward the door.
    solids.push([bx - BW / 2 - 0.2, bx + BW / 2 + 0.2, BZ0, BZ1, BH + 0.02]);

    // Hopper at the start: the belt runs into the red block and the boxes come out through a black screen.
    add('red', B(4, 3, 3), [bx, 1.5, HZ], undefined, { wob: 0.02 });
    add('plate', new THREE.CylinderGeometry(2.6, 0.9, 3, 4, 1, true).rotateY(Math.PI / 4), [bx, 4.5, HZ], undefined, { wob: 0.02 });
    add('yellow', B(1.6, 0.6, 1.6), [bx, 3.1, HZ + 1.2], undefined, { wob: 0 });
    add('dark', B(BW + 0.2, 1.15, 0.05), [bx, BH + 0.5, HZ + 1.52], undefined, { wob: 0, inkT: 0.03 });
    add('hazard', B(BW + 0.5, 0.2, 0.08), [bx, BH + 1.17, HZ + 1.53], undefined, { wob: 0, inkT: 0.02 });
    solid(bx, HZ, 4.2, 3.2);
    // A chute down from the roof that drops the boxes into the hopper's funnel.
    const CHZ = HZ + 0.3, CHB = 7.2;
    add('steel', C(0.7, 0.7, H - CHB, 16), [bx, CHB + (H - CHB) / 2, CHZ], undefined, { wob: 0 });
    for (const y of [CHB + 0.15, 11, 15, H - 0.4]) add('yellow', C(0.85, 0.85, 0.3, 16), [bx, y, CHZ], undefined, { wob: 0, inkT: 0.03 });
    add('plate', B(2.4, 0.3, 2.4), [bx, H - 0.15, CHZ], undefined, { wob: 0 });
    add('dark', new THREE.CircleGeometry(0.62, 16).rotateX(Math.PI / 2), [bx, CHB - 0.01, CHZ], undefined, { ink: false, wob: 0 });
    // Stamping press astride the belt, its ram thumping up and down.
    const pz = -35;
    for (const s of [-1, 1]) add('red', B(0.8, 5.2, 1.4), [bx + s * (BW / 2 + 0.7), 2.6, pz], undefined, { wob: 0.02 });
    add('red', B(BW + 2.6, 1.4, 1.8), [bx, 5.8, pz], undefined, { wob: 0.02 });
    add('hazard', B(BW + 2.7, 0.3, 1.9), [bx, 5.0, pz], undefined, { wob: 0 });
    add('steel', C(0.35, 0.35, 1.2, 12), [bx, 7, pz], undefined, { wob: 0 });
    const ram = new THREE.Group(); ram.position.set(bx, 0, pz); interior.add(ram);
    ram.add(at(inked(C(0.22, 0.22, 2.2, 12), M.steel), 0, 3.9, 0));
    ram.add(at(inked(B(1.6, 0.4, 1.2), M.plate), 0, 2.7, 0));
    for (const s of [-1, 1]) solid(bx + s * (BW / 2 + 0.7), pz, 0.8, 1.4);
    // Wrapping tunnel near the end of the line.
    const wz = -14;
    add('green', B(BW + 1.4, 3.2, 4), [bx, 1.6 + 0.9, wz], undefined, { wob: 0.02 });
    add('hazard', B(BW + 1.5, 0.35, 0.2), [bx, BH + 1.7, wz + 2.05], undefined, { wob: 0 });
    add('dark', B(BW, 1.5, 0.1), [bx, BH + 0.75, wz + 2.01], undefined, { wob: 0, inkT: 0.03 });
    add('glow', B(BW - 0.4, 0.12, 0.1), [bx, BH + 2.3, wz + 2.05], undefined, { wob: 0, ink: false });
    solid(bx, wz, BW + 1.6, 4.1); // too low to ride through standing up
    // Side panels on the wrapping machine: a control box with buttons, a gauge, vents and a ribbon spool.
    for (const s of [-1, 1]) {
      const fx = bx + s * (BW / 2 + 0.7);
      add('steel', B(0.25, 1.1, 1.4), [fx + s * 0.12, 2.2, wz + 0.6], undefined, { wob: 0, inkT: 0.03 });
      for (const [bz, kind] of [[0.15, 'red'], [0.6, 'yellow'], [1.05, 'green']])
        add(kind, C(0.09, 0.09, 0.1, 10).rotateZ(Math.PI / 2), [fx + s * 0.29, 2.45, wz + bz], undefined, { wob: 0, inkT: 0.015 });
      add('dark', B(0.05, 0.3, 1.0), [fx + s * 0.26, 1.95, wz + 0.6], undefined, { wob: 0, ink: false });
      add('glow', B(0.05, 0.08, 0.6), [fx + s * 0.28, 1.95, wz + 0.5], undefined, { wob: 0, ink: false });
      add('white', C(0.3, 0.3, 0.1, 16).rotateZ(Math.PI / 2), [fx + s * 0.05, 3.3, wz - 1.1], undefined, { wob: 0, inkT: 0.02 });
      add('dark', B(0.03, 0.24, 0.04), [fx + s * 0.11, 3.34, wz - 1.06], [0.8, 0, 0], { wob: 0, ink: false });
      for (let k = 0; k < 4; k++) add('dark', B(0.06, 0.08, 1.2), [fx + s * 0.03, 1.4 + k * 0.2, wz - 1.0], undefined, { wob: 0, ink: false });
      add('steel', C(0.08, 0.08, 0.5, 8).rotateZ(Math.PI / 2), [fx + s * 0.25, 3.0, wz + 1.4], undefined, { wob: 0, inkT: 0.02 });
      add('copper', C(0.32, 0.32, 0.3, 16).rotateZ(Math.PI / 2), [fx + s * 0.5, 3.0, wz + 1.4], undefined, { wob: 0, inkT: 0.02 });
      add('white', C(0.36, 0.36, 0.04, 16).rotateZ(Math.PI / 2), [fx + s * 0.67, 3.0, wz + 1.4], undefined, { wob: 0, inkT: 0.015 });
    }
    // Presents riding the belt, falling off its end into a wooden bin.
    const V = 2.48, Z0 = HZ + 0.3, ZE = BZ1 + 0.2, RIDE = (ZE - Z0) / V, DROP = 1.1, P = DROP + RIDE + 1.5;
    const binZ = ZE + V * 0.42, BWD = BW + 0.4, BD = 2.0, BHT = 0.8;
    // An open-topped bin with a black void instead of a bottom.
    const voidFloor = new THREE.Mesh(new THREE.PlaneGeometry(BWD, BD).rotateX(-Math.PI / 2), VOID);
    voidFloor.position.set(bx, 0.04, binZ); interior.add(voidFloor);
    for (const s of [-1, 1]) {
      add('crate', B(0.12, BHT, BD), [bx + s * BWD / 2, BHT / 2, binZ], undefined, { wob: 0.01, inkT: 0.03 });
      add('crate', B(BWD + 0.12, BHT, 0.12), [bx, BHT / 2, binZ + s * BD / 2], undefined, { wob: 0.01, inkT: 0.03 });
    }
    solid(bx, binZ, BWD + 0.3, BD + 0.3);
    // Presents riding the belt.
    const colors = [0xc62828, 0x1565c0, 0x2e7d32, 0xf9a825, 0x6a1b9a, 0xe65100];
    const ribbon = new THREE.MeshStandardMaterial({ color: 0xfff3c4, roughness: 0.5 });
    const pres = [];
    for (let i = 0; i < 12; i++) {
      const g = new THREE.Group(), sz = 0.5 + ((i * 7) % 4) * 0.12, hh = sz * 0.8;
      g.add(inked(B(sz, hh, sz), new THREE.MeshStandardMaterial({ color: colors[(i + (bx > 0 ? 3 : 0)) % 6], roughness: 0.7 }), 0.025));
      // Wrapping (ribbon + bow): only shown once the press has stamped the box.
      const wrap = new THREE.Group(); g.add(wrap);
      wrap.add(new THREE.Mesh(B(sz + 0.02, hh + 0.02, 0.08), ribbon), new THREE.Mesh(B(0.08, hh + 0.02, sz + 0.02), ribbon));
      const bow = new THREE.Group(); bow.position.y = hh / 2 + 0.01; wrap.add(bow);
      const bs = sz * 0.22;
      for (const side of [-1, 1]) {
        const loop = inked(new THREE.TorusGeometry(bs, bs * 0.32, 6, 14), ribbon, 0.012);
        loop.scale.set(1, 0.6, 1); loop.rotation.set(0, Math.PI / 2, side * 0.5);
        loop.position.set(side * bs * 0.95, bs * 0.45, 0); bow.add(loop);
        const tail = inked(B(bs * 0.35, 0.02, bs * 1.3), ribbon, 0.01);
        tail.position.set(side * bs * 0.4, 0.02, bs * 0.6); tail.rotation.y = side * 0.45; bow.add(tail);
      }
      bow.add(at(inked(new THREE.SphereGeometry(bs * 0.38, 8, 6), ribbon, 0.012), 0, bs * 0.3, 0));
      bake(wrap);
      g.position.set(bx, BH + hh / 2 + 0.02, 0); g.rotation.y = i * 0.7;
      interior.add(g);
      pres.push({ g, wrap, top: BH + hh + 0.02 });
      riders.push({ g, half: sz / 2, hh, y0: BH + hh / 2 + 0.02 });
      // Ride the belt, tip off the end and drop into the bin.
      const ry0 = g.rotation.y, y0 = BH + hh / 2 + 0.02, yBin = 0.12 + hh / 2, dx = ((i * 5) % 5 - 2) * 0.22;
      const tFall = Math.sqrt(2 * (y0 - yBin) / 9.8);
      moving.push((t) => {
        let c = (t + i / 12 * P) % P;
        g.visible = true;
        if (c < DROP) {
          // Falling out of the roof chute into the funnel (hidden once it is down inside).
          g.position.set(bx, 9 - 4.9 * c * c, CHZ); g.rotation.set(c * 0.8, ry0 + c, 0);
          g.visible = g.position.y > 4.6;
          wrap.visible = false;
          return;
        }
        c -= DROP;
        if (c < RIDE) {
          g.position.set(bx, y0, Z0 + c * V); g.rotation.set(0, ry0, 0);
        } else {
          // Off the end: it drops through the bin into the void and is gone.
          const f = c - RIDE, k = Math.min(1, f / tFall);
          g.position.set(bx + dx * k, y0 - 4.9 * f * f, ZE + V * Math.min(f, tFall));
          g.rotation.set(k * 1.3, ry0 + k * 0.6, k * 0.4 * (i % 2 ? 1 : -1));
          if (g.position.y < -sz) g.visible = false;
        }
        wrap.visible = g.position.z > pz;
      });
    }
    // The press only comes down when a box is passing under it, stopping on the box's lid.
    moving.push(() => {
      let y = 0;
      for (const p of pres) {
        const d = Math.abs(p.g.position.z - pz) / V;
        if (d < 0.22) y = Math.min(y, -(2.5 - p.top) * Math.sin((1 - d / 0.22) * Math.PI / 2));
      }
      ram.position.y = y;
    });
  }
  moving.push((t) => { for (const m of belts) m.offset.y = -t * 1.25; });

  // --- Boilers along the left wall: riveted tanks with domes, gauges and pipes to the roof ---
  for (const z of [-58, -42, -26]) { // only in the front half; toy-making stations fill the back
    const x = -24;
    add('copper', C(3, 3, 10, 20), [x, 5.6, z], undefined, { wob: 0.02 });
    add('copper', new THREE.SphereGeometry(3, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), [x, 10.6, z], undefined, { wob: 0.02 });
    for (const y of [2, 5.5, 9]) add('steel', new THREE.TorusGeometry(3.05, 0.12, 6, 28).rotateX(Math.PI / 2), [x, y, z], undefined, { wob: 0, inkT: 0.02 });
    add('steel', C(3.2, 3.4, 0.6, 20), [x, 0.3, z], undefined, { wob: 0 });
    add('steel', C(0.35, 0.35, H - 13, 10), [x, 13 + (H - 13) / 2 - 0.5, z], undefined, { wob: 0 });
    add('white', C(0.45, 0.45, 0.12, 16).rotateZ(Math.PI / 2), [x + 3.05, 4.5, z], undefined, { wob: 0, inkT: 0.03 });
    add('dark', B(0.03, 0.36, 0.05), [x + 3.13, 4.55, z + 0.05], [0.7, 0, 0], { wob: 0, ink: false });
    add('copper', C(0.25, 0.25, 9, 10).rotateZ(Math.PI / 2), [x + 7.5, 8, z], undefined, { wob: 0 });
    add('copper', C(0.25, 0.25, 8, 10), [x + 12, 4, z], undefined, { wob: 0 });
    add('red', new THREE.TorusGeometry(0.35, 0.08, 6, 12), [x + 12, 6.5, z + 0.3], undefined, { wob: 0, inkT: 0.02 });
    circles.push([x, z, 3.3], [x + 12, z, 0.35]);
  }
  // Long pipes along both walls, with flanges.
  yield;
  for (const s of [-1, 1]) for (const [y, r, k] of [[12, 0.35, 'copper'], [13.2, 0.25, 'steel']]) {
    add(k, C(r, r, L, 10).rotateX(Math.PI / 2), [s * (X - 1.2), y, CZ], undefined, { wob: 0 });
    for (let z = ZB + 4; z < ZF; z += 8) add('steel', C(r + 0.12, r + 0.12, 0.2, 10).rotateX(Math.PI / 2), [s * (X - 1.2), y, z], undefined, { wob: 0, inkT: 0.02 });
  }

  // --- Giant gears turning on the right wall ---
  const gearGeo = (r, teeth) => {
    const sh = new THREE.Shape();
    for (let i = 0; i < teeth * 4; i++) {
      const a = i / (teeth * 4) * Math.PI * 2, rr = (i % 4 < 2) ? r : r * 0.86;
      i ? sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    sh.closePath();
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * Math.PI * 2, hole = new THREE.Path();
      hole.absarc(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.2, 0, Math.PI * 2, true); sh.holes.push(hole);
    }
    return new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -0.25).rotateY(Math.PI / 2);
  };
  const gears = new Map(); // the ones of a size are copies, drawn together
  for (const [z, y, r, teeth, dir] of [0, -45, -90].flatMap((dz) => [[-50 + dz, 8, 4, 16, 1], [-43.1 + dz, 11.6, 2.6, 10, -1.54], [-37 + dz, 7.4, 3.3, 13, 1.21], [-31.4 + dz, 11.2, 1.8, 7, -2.2]])) {
    if (!gears.has(r)) { const made = new THREE.Group(); made.add(inked(gearGeo(r, teeth), M.steel, 0.04)); made.userData.crowd = true; gears.set(r, made); }
    const g = gears.get(r).clone();
    g.position.set(X - 0.6, y, z); interior.add(g);
    add('yellow', C(0.5, 0.5, 1.2, 12).rotateZ(Math.PI / 2), [X - 0.6, y, z], undefined, { wob: 0 });
    moving.push((t) => { g.rotation.x = t * 0.25 * dir; });
  }

  // --- Catwalk across the back wall with a railing, and the workshop sign above it ---
  yield;
  add('plate', B(X * 2 - 2, 0.2, 2.4), [0, 8, ZB + 1.2], undefined, { wob: 0 });
  add('yellow', B(X * 2 - 2, 0.1, 0.1), [0, 9.1, ZB + 2.35], undefined, { wob: 0, inkT: 0.02 });
  yield;
  add('yellow', B(X * 2 - 2, 0.08, 0.08), [0, 8.6, ZB + 2.35], undefined, { wob: 0, inkT: 0.02 });
  for (let x = -X + 2; x < X - 1; x += 2) add('yellow', B(0.08, 1.1, 0.08), [x, 8.6, ZB + 2.35], undefined, { wob: 0, inkT: 0.02 });
  yield;
  for (let x = -X + 4; x < X - 2; x += 8) add('steel', B(0.15, 0.15, 2.4), [x, 7.85, ZB + 1.2], [0.6, 0, 0], { wob: 0, inkT: 0.02 });
  add('sign', B(16.5, 4.1, 0.2), [0, 12.5, ZB + 0.15], undefined, { wob: 0, uv: false });

  // --- Overhead travelling crane: rails along both walls, a yellow bridge, trolley and hook ---
  yield;
  for (const s of [-1, 1]) add('steel', B(0.6, 0.6, L - 2), [s * (X - 2), 14.5, CZ], undefined, { wob: 0 });
  // It runs on its own rails between the two column rows, low enough to clear the trusses and lamps,
  // and its crate hangs above every machine, so nothing passes through anything.
  const CY = 13.2;
  for (const s of [-1, 1]) add('steel', B(0.4, 0.5, L - 2), [s * 15.2, CY, CZ], undefined, { wob: 0, inkT: 0.03 });
  // Its run stops short of the roof chutes over the hoppers.
  const crane = new THREE.Group(); interior.add(crane);
  crane.add(at(inked(B(30, 0.9, 1.2), M.yellow), 0, CY, 0));
  const trolley = new THREE.Group(); crane.add(trolley);
  trolley.add(at(inked(B(1.6, 1.1, 1.8), M.yellow), 0, CY - 0.1, 0));
  trolley.add(at(inked(C(0.04, 0.04, 0.9, 6), M.steel, 0.02), 0, CY - 0.95, 0));
  trolley.add(at(inked(new THREE.TorusGeometry(0.3, 0.09, 6, 14, Math.PI * 1.4), M.steel), 0, CY - 1.45, 0));
  const bigBox = inked(B(2, 1.4, 2), M.crate); bigBox.position.y = CY - 2.45; trolley.add(bigBox);
  moving.push((t) => { crane.position.z = -34.5 + Math.sin(t * 0.05) * 26.5; trolley.position.x = Math.sin(t * 0.13) * 12.5; });

  // --- Toy-making stations in the back half ---
  yield;
  yield* buildStations({ add, solid, moving, interior, inked, M });
  // The room behind the back door is its own world: a separate group, shown alone.
  const room = new THREE.Group();
  room.add(decor);
  const backRoom = yield* buildBackRoom({ add, addRoom, addDecor, decor, solids, interior, room, inked, M, X, ZB, H });

  // --- Crates, pallets and parcels stacked by the entrance ---
  for (const [x, z, stack] of [[-22, 2, 3], [-18.5, 4, 2], [-24, 6, 1], [20, 3, 2], [23.5, 1, 3], [18, 6.5, 1], [-26, -10, 2], [25, -12, 2]]) {
    add('crate', B(3, 0.25, 3), [x, 0.13, z], [0, 0.1, 0], { wob: 0 });
    for (let i = 0; i < stack; i++) add('crate', B(2.4, 2, 2.4), [x + Math.sin(i * 3 + x) * 0.15, 1.27 + i * 2, z], [0, Math.sin(i + z) * 0.15, 0], { wob: 0.02 });
    solid(x, z, 3.2, 3.2);
  }
  // --- Elf workbenches by the entrance: plank tops on trestle legs, littered with half-made toys ---
  const benchSpots = [];
  yield;
  for (const [x, z] of [[-11.5, 3], [11.5, 3], [-11.5, -1.5], [11.5, -1.5]]) {
    const w = 3.6, d = 1.3, top = 0.85;
    add('woodL', B(w, 0.14, d), [x, top, z], undefined, { wob: 0.01, inkT: 0.03 });
    for (const sx of [-1, 1]) {
      add('woodD', B(0.12, top - 0.07, d - 0.2), [x + sx * (w / 2 - 0.25), (top - 0.07) / 2, z], undefined, { wob: 0.01, inkT: 0.03 });
      add('woodD', B(0.1, 0.1, d - 0.1), [x + sx * (w / 2 - 0.25), 0.12, z], undefined, { wob: 0, inkT: 0.02 });
    }
    add('woodD', B(w - 0.5, 0.08, 0.08), [x, 0.3, z], undefined, { wob: 0, inkT: 0.02 });
    // Toys and tools on top.
    add('red', B(0.35, 0.3, 0.35), [x - 1.1, top + 0.22, z + 0.1], [0, 0.4, 0], { inkT: 0.02 });
    add('blue', B(0.3, 0.25, 0.3), [x + 0.9, top + 0.2, z - 0.2], [0, -0.3, 0], { inkT: 0.02 });
    add('yellow', C(0.12, 0.12, 0.35, 10), [x + 0.1, top + 0.25, z - 0.3], undefined, { inkT: 0.02 });
    add('green', new THREE.SphereGeometry(0.16, 10, 8), [x - 0.3, top + 0.23, z + 0.2], undefined, { inkT: 0.02 });
    add('steel', B(0.06, 0.06, 0.35), [x + 0.5, top + 0.1, z + 0.3], [0, 0.8, 0], { inkT: 0.015 });
    add('woodL', B(0.5, 0.05, 0.08), [x - 0.7, top + 0.1, z - 0.35], [0, -0.3, 0], { inkT: 0.015 });
    // Solid from the side, but the player can jump up and stand on the top ('still': it doesn't carry like a belt).
    solids.push([x - w / 2 - 0.03, x + w / 2 + 0.03, z - d / 2 - 0.03, z + d / 2 + 0.03, top + 0.07, 'still']);
    // Just one elf at each bench: the crowd is further in.
    benchSpots.push([x + (x > 0 ? -0.9 : 0.9), z - 1.05, 0]);
  }
  // Hazard stripes marking the doorway walk.
  add('hazard', new THREE.PlaneGeometry(4, 0.6).rotateX(-Math.PI / 2), [0, 0.015, ZF - 2.5], undefined, { ink: false, wob: 0 });

  yield;
  yield* mergeInto(interior, lists, inks);
  yield* mergeInto(room, roomLists, roomInks);
  yield;
  yield* mergeInto(decor, decorLists, decorInks);
  yield;
  const elves = createElves(interior, solids, circles, benchSpots);
  const alarms = createAlarms(interior, inked, FACTORY);

  // Raised things the player can stand on: belts (solids with a top) and the presents riding them.
  const STEP = 0.35, BELT_V = 2.48;
  const riding = (r) => r.g.visible && Math.abs(r.g.position.y - r.y0) < 0.01;
  function groundAt(p, feet) {
    let g = 0;
    for (const sd of solids) if (sd.length > 4 && p.x > sd[0] && p.x < sd[1] && p.z > sd[2] && p.z < sd[3] && feet >= sd[4] - STEP) g = Math.max(g, sd[4]);
    for (const r of riders) {
      if (!riding(r)) continue;
      const top = r.y0 + r.hh / 2;
      if (Math.abs(p.x - r.g.position.x) < r.half && Math.abs(p.z - r.g.position.z) < r.half && feet >= top - STEP) g = Math.max(g, top);
    }
    return g;
  }
  let t = 0;
  return {
    M, solids, circles, room, backRoom, groundAt, STEP, elves,
    // Push out of the presents riding the belts (unless high enough to step onto them).
    pushRiders(p, rad, feet) {
      for (const r of riders) {
        if (!riding(r) || feet >= r.y0 + r.hh / 2 - STEP || feet + 1.7 < r.y0 - r.hh / 2) continue;
        const x0 = r.g.position.x - r.half, x1 = r.g.position.x + r.half, z0 = r.g.position.z - r.half, z1 = r.g.position.z + r.half;
        const ex = Math.min(p.x - (x0 - rad), (x1 + rad) - p.x), ez = Math.min(p.z - (z0 - rad), (z1 + rad) - p.z);
        if (ex <= 0 || ez <= 0) continue;
        if (ex < ez) p.x = p.x - (x0 - rad) < (x1 + rad) - p.x ? x0 - rad : x1 + rad;
        else p.z = p.z - (z0 - rad) < (z1 + rad) - p.z ? z0 - rad : z1 + rad;
      }
    },
    // Belt speed under the player's feet (0 when on the floor).
    carry(p, feet) {
      if (solids.some((s) => s[5] === 'still' && p.x > s[0] && p.x < s[1] && p.z > s[2] && p.z < s[3])) return 0;
      const g = groundAt(p, feet); return g > 0.5 && Math.abs(feet - g) < 0.05 ? BELT_V : 0;
    },
    update(dt, p) { t += dt; for (const f of moving) f(t); elves.update(dt, p); alarms.update(dt, elves.alarm); backRoom.update(dt, p); },
  };
}
