import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawEverything } from './gfx.js';
import { tex } from './townkit.js';
import { addYardLeaf, bedroomDoor, yardDoor } from './yarddoor.js';
import { SANTA_MATS, buildSantaRoom } from './santaroom.js';
import { BEDROOM, DOOR_HW, DOOR_TOP, bedroomSolids, buildBedroom, inBedroom, inDoorway, keepInBedroom } from './santabedroom.js';

// The workshop's back wall: a grand arched double door (red lacquer, gold trim) that swings open as the
// player walks up. Stepping through swaps to a separate world: an empty room (its own group, shown alone),
// with a matching double door back into the workshop.

const plank = tex(128, 128, (g, w, h) => {
  g.fillStyle = '#9a6a42'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 32) {
    g.fillStyle = y % 64 ? '#a87650' : '#8f6140'; g.fillRect(0, y, w, 31);
    g.fillStyle = '#5a3b24'; g.fillRect(0, y + 30, w, 2); g.fillRect((y * 37) % w, y, 2, 32);
  }
});
const damask = tex(128, 128, (g, w, h) => {
  g.fillStyle = '#efe4cc'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#e2d3b2';
  for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 14, h);
});

export const BACK_MATS = {
  lacquer: new THREE.MeshStandardMaterial({ color: 0x8e1b22, roughness: 0.35, metalness: 0.1 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xf2c443, metalness: 0.6, roughness: 0.3 }),
  cream: new THREE.MeshStandardMaterial({ map: damask, roughness: 0.9 }),
  plank: new THREE.MeshStandardMaterial({ map: plank, roughness: 0.85 }),
  ...SANTA_MATS,
};

const DW = 2, DS = 4.4;          // door half width, arch spring height
const RW = 25, RD = 45, RH = 11; // Santa's living quarters: half width, depth, height

// A rectangle with an arched hole at its bottom middle.
function archWall(hw, h, depth, holeHW, spring) {
  const sh = new THREE.Shape();
  sh.moveTo(-hw, 0); sh.lineTo(-holeHW, 0); sh.lineTo(-holeHW, spring); sh.absarc(0, spring, holeHW, Math.PI, 0, true);
  sh.lineTo(holeHW, 0); sh.lineTo(hw, 0); sh.lineTo(hw, h); sh.lineTo(-hw, h); sh.closePath();
  return new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 16 });
}
// An arched ring (frame molding) between two radii.
function archRing(r0, r1, spring, depth) {
  const sh = new THREE.Shape();
  sh.moveTo(-r1, 0); sh.lineTo(-r1, spring); sh.absarc(0, spring, r1, Math.PI, 0, true); sh.lineTo(r1, 0); sh.lineTo(r0, 0);
  sh.lineTo(r0, spring); sh.absarc(0, spring, r0, 0, Math.PI, false); sh.lineTo(-r0, 0); sh.closePath();
  return new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 16 });
}
function starGeo(r, depth) {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
    i ? sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  return new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
}

export function* buildBackRoom({ add, addRoom, addDecor, decor, solids, interior, room, inked, M, X, ZB, H }) {
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const flat = { ink: false, wob: 0 };

  // --- Back wall with the arched opening (factory side corrugated, room side cream) ---
  add('wall', archWall(X + 1, H, 1, DW, DS), [0, 0, ZB - 1], undefined, flat);
  solids.push([-X, -DW, ZB - 1.05, ZB], [DW, X, ZB - 1.05, ZB]);

  // --- Fancy surround on the factory side: white columns, gold capitals, gold arch, star keystone ---
  const FZ = ZB + 0.05;
  yield;
  for (const s of [-1, 1]) {
    const cx = s * (DW + 0.55);
    add('white', new THREE.CylinderGeometry(0.32, 0.36, DS, 16), [cx, DS / 2, FZ + 0.3], undefined, { wob: 0, inkT: 0.03 });
    add('gold', B(0.95, 0.3, 0.95), [cx, 0.15, FZ + 0.3], undefined, { wob: 0, inkT: 0.03 });
    add('gold', B(0.95, 0.28, 0.95), [cx, DS + 0.14, FZ + 0.3], undefined, { wob: 0, inkT: 0.03 });
    add('gold', new THREE.TorusGeometry(0.34, 0.06, 6, 16).rotateX(Math.PI / 2), [cx, DS - 0.15, FZ + 0.3], undefined, { wob: 0, inkT: 0.02 });
    solids.push([cx - 0.5, cx + 0.5, ZB, ZB + 0.8]);
  }
  add('lacquer', archRing(DW, DW + 0.9, DS, 0.3), [0, 0, FZ], undefined, { wob: 0, inkT: 0.03 });
  yield;
  add('gold', archRing(DW + 0.9, DW + 1.15, DS, 0.4), [0, 0, FZ], undefined, { wob: 0, inkT: 0.03 });
  add('gold', archRing(DW - 0.02, DW + 0.12, DS, 0.4), [0, 0, FZ], undefined, { wob: 0, inkT: 0.02 });
  yield;
  add('gold', starGeo(0.75, 0.25), [0, DS + DW + 0.5, FZ + 0.45], undefined, { wob: 0, inkT: 0.03 });
  // Little gold studs around the red arch band.
  for (let k = 0; k <= 10; k++) {
    const a = Math.PI - k / 10 * Math.PI, r = DW + 0.45;
    add('gold', new THREE.SphereGeometry(0.09, 8, 6), [Math.cos(a) * r, DS + Math.sin(a) * r, FZ + 0.33], undefined, { wob: 0, ink: false });
  }
  // Red carpet runner leading up to the door.
  yield;
  add('lacquer', B(3.2, 0.03, 10), [0, 0.016, ZB + 5.2], undefined, { wob: 0, ink: false });
  for (const s of [-1, 1]) add('gold', B(0.12, 0.035, 10), [s * 1.6, 0.018, ZB + 5.2], undefined, { wob: 0, ink: false });

  // Black vestibules behind each doorway: the other world is never drawn, only darkness past the doors.
  const vestibule = (parent, z0, z1) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(DW * 2 + 0.4, DS + DW + 0.6, Math.abs(z1 - z0)), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide }));
    m.position.set(0, (DS + DW + 0.6) / 2 - 0.05, (z0 + z1) / 2); parent.add(m);
  };
  vestibule(interior, ZB - 1, ZB - 4.6);
  solids.push([-DW, DW, ZB - 1.05, ZB]); // shut doors: E opens them and the swap walks the player through
  // A threshold across the doorway so no darkness shows under the doors.
  yield;
  add('plank', B(DW * 2, 0.05, 1), [0, 0.02, ZB - 0.5], undefined, flat);

  // --- The empty room (its own world) ---
  const z0 = ZB - 1, z1 = z0 - RD, cz = (z0 + z1) / 2;
  addRoom('plank', B(RW * 2, 0.1, RD).translate(0, -0.05, 0), [0, 0, cz], undefined, flat);
  yield;
  addRoom('cream', archWall(RW + 1, RH, 1, DW, DS), [0, 0, z0], undefined, flat);
  // The rear wall has a real back doorway from the living room into Santa's private yard.
  const backX = 14, backHW = 1.35, yardDepth = 18, yardLeft = 3, yardRight = 25;
  addRoom('cream', B(backX - backHW + RW, RH, 1), [(-RW + backX - backHW) / 2, RH / 2, z1 - 0.5], undefined, flat);
  yield;
  addRoom('cream', B(RW - backX - backHW, RH, 1), [(backX + backHW + RW) / 2, RH / 2, z1 - 0.5], undefined, flat);
  addRoom('cream', B(backHW * 2, RH - 3.8, 1), [backX, 3.8 + (RH - 3.8) / 2, z1 - 0.5], undefined, flat);
  yield;
  addRoom('cream', B(1, RH, RD + 2), [-RW - 0.5, RH / 2, cz], undefined, flat);
  // The right wall has the bedroom's doorway in it. Its pieces are cut from one wall, so the wallpaper lines up.
  const bedZ0 = BEDROOM.doorZ - DOOR_HW, bedZ1 = BEDROOM.doorZ + DOOR_HW;
  for (const [a, b, y0] of [[z1 - 1, bedZ0, 0], [bedZ1, z0 + 1, 0], [bedZ0, bedZ1, DOOR_TOP]])
    addRoom('cream', B(1, RH - y0, b - a).translate(0, y0 / 2, (a + b) / 2 - cz), [RW + 0.5, RH / 2, cz], undefined, flat);
  yield;
  addRoom('woodD', B(RW * 2 + 2, 0.6, RD + 2), [0, RH + 0.3, cz], undefined, flat);
  // Dark wood skirting and gold crown trim, with ink seams at the corners.
  for (const [y, h, k] of [[0.25, 0.5, 'woodD'], [RH - 0.15, 0.3, 'gold']]) {
    // Leave the rear back-door opening clear at floor level; crown molding may continue above it.
    if (y > 1) addRoom(k, B(RW * 2, h, 0.1), [0, y, z1 + 0.05], undefined, { wob: 0, inkT: 0.02 });
    else {
      addRoom(k, B(backX - backHW + RW, h, 0.1), [(-RW + backX - backHW) / 2, y, z1 + 0.05], undefined, { wob: 0, inkT: 0.02 });
      addRoom(k, B(RW - backX - backHW, h, 0.1), [(backX + backHW + RW) / 2, y, z1 + 0.05], undefined, { wob: 0, inkT: 0.02 });
    }
    for (const s of [-1, 1]) {
      if (s < 0 || y > 1) addRoom(k, B(0.1, h, RD), [s * (RW - 0.05), y, cz], undefined, { wob: 0, inkT: 0.02 });
      else for (const [a, b] of [[z1, bedZ0 - 0.2], [bedZ1 + 0.2, z0]]) addRoom(k, B(0.1, h, b - a), [RW - 0.05, y, (a + b) / 2], undefined, { wob: 0, inkT: 0.02 });
      addRoom(k, B(RW - DW - 0.3, h, 0.1), [s * (RW + DW + 0.3) / 2, y, z0 - 0.05], undefined, { wob: 0, inkT: 0.02 });
    }
  }
  yield;
  for (const sx of [-1, 1]) for (const z of [z0, z1]) addRoom('dark', B(0.08, RH, 0.08), [sx * RW, RH / 2, z], undefined, flat);
  // Gold arch trim round the room side of the doorway.
  addDecor('gold', archRing(DW - 0.02, DW + 0.3, DS, 0.15), [0, 0, z0 - 0.1], undefined, { wob: 0, inkT: 0.02 });
  yield;
  addDecor('gold', starGeo(0.5, 0.2), [0, DS + DW + 0.6, z0 - 0.1], undefined, { wob: 0, inkT: 0.03 });
  vestibule(room, z0 + 1, z0 + 4.6);
  const bedWalls = bedroomSolids(z1 - 1, z0 + 1);
  const roomSolids = [[-RW - 1, -RW, z1 - 1, z0 + 1], ...bedWalls.walls, bedWalls.shut, bedWalls.open,
    [-RW, backX - backHW, z1 - 1, z1], [backX + backHW, RW, z1 - 1, z1],
    [-RW, -DW, z0, z0 + 1], [DW, RW, z0, z0 + 1], [-DW, DW, z0, z0 + 1]];
  addRoom('plank', B(DW * 2, 0.05, 1), [0, 0.02, z0 + 0.5], undefined, flat);

  const solidsBefore = roomSolids.length;
  const santa = yield* buildSantaRoom({ add: addDecor, room: decor, stage: room, solids: roomSolids, RW, z0, z1, RH });
  yield;
  buildBedroom(addDecor, decor, roomSolids, (size, pos, base, dir) => addYardLeaf(decor, size, pos, base, dir, bedroomDoor));
  const decorSolids = roomSolids.slice(solidsBefore).filter((s) => !s.keep); // all but Santa's own

  // This is a real exit now, not a second indoor copy of the backyard. The wooden
  // leaf makes the destination read as a door; walking up to it swaps to the
  // actual open-air yard built behind the surface castle.
  // A hinged plank door (E opens and shuts it) swinging into the room, darkness beyond it until you step through.
  // This is the one object that remains when the room transforms: the wooden
  // door beside the tree.  Put it on the permanent room layer, not fading decor.
  addYardLeaf(room, { w: backHW * 2 - 0.08, top: 3.74 }, new THREE.Vector3(backX - backHW + 0.04, 0, z1 + 0.1), 0, -1);
  yield;
  {
    const m = new THREE.Mesh(new THREE.BoxGeometry(backHW * 2 + 0.2, 4, 3), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide }));
    m.position.set(backX, 1.95, z1 - 2.4); decor.add(m);
  }
  // In the fight the rear opening closes behind its still-visible wooden door.
  const patch = new THREE.Group(); patch.visible = false; room.add(patch);
  patch.add(new THREE.Mesh(new THREE.BoxGeometry(backHW * 2, 3.8, 1).translate(backX, 1.9, z1 - 0.5), M.cream));
  patch.add(new THREE.Mesh(new THREE.BoxGeometry(backHW * 2, 0.5, 0.1).translate(backX, 0.25, z1 + 0.05), M.woodD));
  // And the front doorway too: no way out at all until he's beaten.
  patch.add(new THREE.Mesh(new THREE.BoxGeometry(DW * 2, DS + DW + 0.1, 1).translate(0, (DS + DW + 0.1) / 2, z0 + 0.5), M.cream));
  patch.add(new THREE.Mesh(new THREE.BoxGeometry(DW * 2, 0.5, 0.1).translate(0, 0.25, z0 - 0.05), M.woodD));
  // The arena is only the living room: walls close it off from the rest of the quarters.
  const AX = -8.75, AZ = z1 + 21.75; // its left wall and front wall (inner faces)
  patch.add(new THREE.Mesh(new THREE.BoxGeometry(1, RH, AZ - z1).translate(AX - 0.5, RH / 2, (AZ + z1) / 2), M.cream));
  patch.add(new THREE.Mesh(new THREE.BoxGeometry(RW - AX + 1, RH, 1).translate((RW + AX - 1) / 2, RH / 2, AZ + 0.5), M.cream));
  // These two walls appear only as the room changes into the arena. They match the room's own walls exactly:
  // the same wallpaper, a walnut skirting board and a gold crown, nothing else.
  const patchBox = (mat, w, h, d, x, y, z) => {
    const o = new THREE.Mesh(B(w, h, d), mat); o.position.set(x, y, z); patch.add(o); return o;
  };
  const leftLen = AZ - z1, frontLen = RW - AX;
  for (const [y, h, mat] of [[0.25, 0.5, M.swoodD], [RH - 0.15, 0.3, M.gold]]) {
    patchBox(mat, 0.2, h, leftLen, AX + 0.1, y, (AZ + z1) / 2);
    patchBox(mat, frontLen, h, 0.2, (RW + AX) / 2, y, AZ - 0.1);
  }
  const arenaSolids = [[AX - 1, AX, z1 - 1, AZ + 1], [AX - 1, RW + 1, AZ, AZ + 1]];
  // Wallpaper at the same metre scale as the room's walls (factory.js metreUV), so the stripes line up in width.
  patch.traverse((o) => {
    o.userData.noInk = true;
    if (!o.isMesh || o.material !== M.cream) return;
    const g = o.geometry, p = g.attributes.position, nn = g.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(nn.getX(i)), ay = Math.abs(nn.getY(i)), az = Math.abs(nn.getZ(i));
      const [u, v] = ax >= ay && ax >= az ? [p.getZ(i), p.getY(i)] : ay >= az ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
      uv[i * 2] = u; uv[i * 2 + 1] = v;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  });
  // Fading: main.js draws the room both ways and blends the two pictures (crossfade.js); nothing here turns see-through.
  let shown = 1, arenaKnown = false;
  const yardBlock = [backX - backHW, backX + backHW, z1 - 1, z1 + 0.18];
  roomSolids.push(yardBlock);

  // --- Door leaves on hinges, merged per material per leaf ---
  // dir +1 swings them toward -z (factory side, into the dark), -1 toward +z (room side, into the dark).
  function makeLeaves(parent, HZ, dir) {
  const leaves = [];
  for (const s of [-1, 1]) {
    // Leaf from its hinge (x = 0) toward the middle; mirrored for the right-hand leaf.
    const sx = -s, w = DW - 0.02, sh = new THREE.Shape();
    sh.moveTo(0, 0); sh.lineTo(0, DS);
    for (let k = 0; k <= 12; k++) { const a = Math.PI - k / 12 * Math.PI / 2; sh.lineTo(sx * Math.min(w, DW + Math.cos(a) * DW), DS + Math.sin(a) * DW - 0.02); }
    sh.lineTo(sx * w, 0); sh.closePath();
    const red = [new THREE.ExtrudeGeometry(sh, { depth: 0.18, bevelEnabled: false }).translate(0, 0, -0.09)];
    const gold = [];
    const put = (list, geo, x, y, z) => list.push((geo.index ? geo.toNonIndexed() : geo).translate(x, y, z));
    for (const f of [-1, 1]) {
      const fz = f * 0.1;
      // Gold border along hinge edge, meeting edge and bottom.
      put(gold, B(0.1, DS, 0.04), sx * 0.08, DS / 2, fz);
      put(gold, B(0.1, DS + 1.6, 0.04), sx * (w - 0.08), (DS + 1.6) / 2, fz);
      put(gold, B(w, 0.12, 0.04), sx * w / 2, 0.1, fz);
      // Two raised panels with gold frames.
      for (const [py, ph] of [[1.35, 1.9], [3.6, 1.6]]) {
        put(red, B(w - 0.7, ph, 0.06), sx * w / 2, py, f * 0.12);
        for (const dy of [-1, 1]) put(gold, B(w - 0.6, 0.06, 0.05), sx * w / 2, py + dy * ph / 2, f * 0.14);
        for (const dx of [-1, 1]) put(gold, B(0.06, ph, 0.05), sx * (w / 2 + dx * (w - 0.6) / 2), py, f * 0.14);
      }
      // Ring handle near the middle, and a gold snowflake star on the upper panel.
      put(gold, new THREE.TorusGeometry(0.16, 0.035, 6, 14), sx * (w - 0.3), 2.5, f * 0.17);
      put(gold, new THREE.CylinderGeometry(0.07, 0.07, 0.06, 10).rotateX(Math.PI / 2), sx * (w - 0.3), 2.66, f * 0.15);
      put(gold, starGeo(0.28, 0.05), sx * w / 2, 3.6, f * 0.16);
    }
    for (const g of [...red, ...gold]) { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); }
    const hinge = new THREE.Group(); hinge.position.set(s * DW, 0, HZ); parent.add(hinge);
    hinge.add(inked(mergeGeometries(red.map((g) => g.index ? g.toNonIndexed() : g)), M.lacquer, 0.03));
    hinge.add(inked(mergeGeometries(gold), M.gold, 0.015));
    leaves.push({ hinge, s });
  }
  // a: 0 shut .. 1 open, eased toward `to`.
  const d = { a: 0, to: 0, step(dt) {
    if (d.a === d.to) return;
    d.a = d.to > d.a ? Math.min(d.to, d.a + dt / 0.6) : Math.max(d.to, d.a - dt / 0.9);
    d.set(d.a);
  }, set(a) {
    d.a = a; const e = a * a * (3 - 2 * a) * Math.PI * 0.47 * dir;
    for (const { hinge, s } of leaves) hinge.rotation.y = s < 0 ? e : -e;
  } };
  return d;
  }
  const factoryDoor = makeLeaves(interior, ZB - 0.85, 1);
  const roomDoor = makeLeaves(decor, z0 + 0.85, -1); // fades away with the furniture in Santa's fight

  return {
    factoryDoor, roomDoor, dinner: santa.dinner, kitchenCarrots: santa.kitchenCarrots,
    jimboNear: (p, ray) => santa.jimboNear(p, ray),
    jimboTarget: (out) => santa.jimboTarget(out),
    setJimboFreed: (on) => santa.setJimboFreed(on),
    animateJimbo: (t) => santa.animateJimbo(t),
    roomSpawn: new THREE.Vector3(0, 1.7, z0 - 1.6), roomYaw: 0,
    backSpawn: new THREE.Vector3(0, 1.7, ZB + 1.6), backYaw: Math.PI,
    toRoomWalk: new THREE.Vector3(0, 0, ZB - 0.6), toFactoryWalk: new THREE.Vector3(0, 0, z0 + 0.4),
    // Close enough to the shut doors to press E.
    atFactoryDoor(p) { return Math.abs(p.x) < DW + 0.5 && p.z < ZB + 2.2; },
    atRoomDoor(p) { return Math.abs(p.x) < DW + 0.5 && p.z > z0 - 2.2; },
    yardWalkTo: new THREE.Vector3(backX, 0, z1 - 0.35),
    yardSpawn: new THREE.Vector3(backX, 1.7, z1 + 1.55), yardYaw: Math.PI,
    nearYardDoor(p) { return Math.abs(p.x - backX) < backHW + 1 && p.z < z1 + 3 && p.z > z1 - 0.5; },
    // Things lying about never leave these rooms, not even through a wall into the space behind it.
    keepIn(p, r) {
      if (keepInBedroom(p, r)) return;
      p.x = Math.min(RW - r, Math.max(-RW + r, p.x)); p.z = Math.min(z0 - r, Math.max(z1 + r, p.z));
    },
    // Find a nearby patch of floor that will still be clear after the room's furniture returns.
    // taken: points that already have something lying on them. fighting: only spots inside the arena, never behind its walls.
    // living: only spots in the living room, where Santa is (the arena is the same floor), except for things in the bedroom.
    clearDropSpot(p, r = 0.75, taken = [], fighting = false, living = fighting) {
      const bed = !fighting && inBedroom(p); // what lies in the bedroom stays in there
      const left = bed ? BEDROOM.x0 : living ? AX : -RW, right = bed ? BEDROOM.x1 : RW;
      const rear = bed ? BEDROOM.z0 : z1, front = bed ? BEDROOM.z1 : living ? AZ : z0;
      p.x = Math.min(right - r - 0.01, Math.max(left + r + 0.01, p.x)); p.z = Math.min(front - r - 0.01, Math.max(rear + r + 0.01, p.z));
      const free = (x, z) => x > left + r && x < right - r && z > rear + r && z < front - r &&
        !decorSolids.some(([x0, x1, a0, a1]) => x > x0 - r && x < x1 + r && z > a0 - r && z < a1 + r) &&
        !taken.some((o) => Math.hypot(o.x - x, o.z - z) < 0.8);
      if (free(p.x, p.z)) return p;
      for (let ring = 1; ring <= 70; ring++) { // far enough to cross the whole room, so things never end up in one heap
        const d = ring * 0.65;
        for (let i = 0; i < 24; i++) {
          const a = i / 24 * Math.PI * 2, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
          if (free(x, z)) return p.set(x, p.y, z);
        }
      }
      return p;
    },
    inRoom(p) { return (Math.abs(p.x) < RW && p.z < z0 + 0.5 && p.z > z1) || (p.x > yardLeft && p.x < yardRight && p.z <= z1 && p.z > z1 - yardDepth); },
    groundAt(p, feet) {
      let g = 0;
      for (const [x0, x1, a0, a1, top] of roomSolids)
        if (Number.isFinite(top) && p.x > x0 && p.x < x1 && p.z > a0 && p.z < a1 && feet >= top - 0.35) g = Math.max(g, top);
      return g;
    },
    pushOut(p, r, feet = 0) {
      for (const box of roomSolids) {
        const [x0, x1, a0, a1, top] = box;
        if (box === yardBlock && yardDoor.open) continue;
        if (box === (bedroomDoor.open ? bedWalls.shut : bedWalls.open)) continue;
        if (Number.isFinite(top) && feet >= top - 0.35) continue;
        const ex = Math.min(p.x - (x0 - r), (x1 + r) - p.x), ez = Math.min(p.z - (a0 - r), (a1 + r) - p.z);
        if (ex <= 0 || ez <= 0) continue;
        if (ex < ez) p.x = p.x - (x0 - r) < (x1 + r) - p.x ? x0 - r : x1 + r;
        else p.z = p.z - (a0 - r) < (a1 + r) - p.z ? a0 - r : a1 + r;
      }
      if (roomSolids.includes(arenaSolids[0])) { // shut in the arena: anyone left outside it is brought in
        p.x = Math.min(RW - r, Math.max(AX + r, p.x)); p.z = Math.min(AZ - r, Math.max(z1 + r, p.z)); // knocked through a wall: back in
      }
      const indoors = Math.abs(p.x) < RW && p.z < z0 + 0.5 && p.z > z1;
      const inYard = p.x > yardLeft && p.x < yardRight && p.z <= z1 && p.z > z1 - yardDepth;
      if (indoors || inYard || inBedroom(p) || inDoorway(p) || keepInBedroom(p, r)) return;
      if (Math.abs(p.x) < RW + 4 && p.z < z0 + 4 && p.z > z1 - 4) this.keepIn(p, r); // just through a wall: back in at the same place
      else { p.x = 0; p.z = z0 - 1.6; }
    },
    lockExits() {
      // Santa's fight is an arena: shut both ways out and let their existing
      // colliders keep the player in the living quarters.
      roomDoor.to = 0;
      yardDoor.open = false;
    },
    update(dt) { factoryDoor.step(dt); },
    updateRoom(dt) { santa.update(dt, shown); bedroomDoor.step(dt); },
    get shown() { return shown; }, // 1 furnished, 0 the bare arena, in between while one fades into the other
    showLayer(furnished) { decor.visible = furnished; patch.visible = !furnished; },
    // Draws everything here once, furniture and arena walls alike, wherever the player looks. Otherwise whatever has
    // been hidden so far loads the moment it first fades in, which freezes the game.
    warm(draw) {
      const d = decor.visible, p = patch.visible;
      decor.visible = patch.visible = true;
      try { drawEverything(draw); } finally { decor.visible = d; patch.visible = p; }
    },
    // Santa's fight keeps exactly the tree-room footprint. Furniture, inner frames and the front doors fade away;
    // only the locked wooden door by the tree remains against the rear wall.
    resetArena() { arenaKnown = false; }, // the next arena() call snaps straight to its state
    arena(dt, on) {
      const was = shown, first = !arenaKnown;
      shown = first ? (on ? 0 : 1) : Math.min(1, Math.max(0, shown + (on ? -dt / 6 : dt / 2.5)));
      arenaKnown = true;
      if (!first && shown === was) return;
      decor.visible = shown > 0; patch.visible = shown < 1;
      const removed = !roomSolids.includes(decorSolids[0]);
      if (shown < 0.5 && !removed) for (const s of decorSolids) roomSolids.splice(roomSolids.indexOf(s), 1);
      if (shown >= 0.5 && removed) roomSolids.push(...decorSolids);
      const walled = roomSolids.includes(arenaSolids[0]);
      if (shown < 1 && !walled) roomSolids.push(...arenaSolids);
      if (shown >= 1 && walled) for (const k of arenaSolids) roomSolids.splice(roomSolids.indexOf(k), 1);
    },
  };
}
