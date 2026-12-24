import { ahead } from './ahead.js';
import { struck, slowOf, passed } from './slow.js';
import * as THREE from 'three';
import { sweptWorldHit, clearShot } from './projectilecollision.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rayHitsElf } from './elves.js';
import { playDeathCry, playGrumble } from './sound.js';
import { ROOM } from './room.js';
import { mobStalled, escapeStall, inDoorway, separateMobs, shoulder, STAY } from './mobnav.js';
import { chooseDeathPose, applyDeathPose } from './deathpose.js';
import { stagger, reelStep, applyLean } from './stagger.js';

// The gnome village's townsfolk: floppy-hatted gnomes wandering between the mushroom houses (opening
// each round door and vanishing into the dark inside), plus a crowd sitting at the hall's tables.
// Built the first time the player comes near the village. Each gnome is a few merged meshes.

const inkM = new THREE.MeshBasicMaterial({ color: 0x17120f, side: THREE.BackSide });
const bodyM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
// Keep every use of this shared gnome model uniformly 50% larger.
const SCALE = 0.74 * 1.5;

let seed = 913;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// Merge coloured parts into one vertex-coloured geometry.
function merged(parts) {
  const geos = parts.map(([geo, color, m]) => {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(m);
    // Hand-made wobble so nothing is perfectly smooth.
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = Math.sin(x * 37 + y * 23) * Math.cos(z * 31 - y * 17) * 0.004;
      p.setXYZ(i, x + w, y + w, z - w);
    }
    g.computeVertexNormals();
    const c = new THREE.Color(color), col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  });
  return mergeGeometries(geos);
}
function inked(geo, t) {
  const mesh = new THREE.Mesh(geo, bodyM);
  const g = geo.clone(), p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * t, p.getY(i) + n.getY(i) * t, p.getZ(i) + n.getZ(i) * t);
  g.deleteAttribute('color');
  mesh.add(new THREE.Mesh(g, inkM));
  return mesh;
}
const M4 = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

const HATS = [0xd8302c, 0x2f5fc4, 0x3f8f4a, 0xe0a52c, 0x8e4fa8, 0xd8607f, 0x2f8f9a, 0xc4552a];
const TUNICS = [0x3a3d42, 0x5a4434, 0x3d5a46, 0x46506a, 0x6a4a3a, 0x50464e];

// A little forked wooden slingshot and the mushroom being pulled against its band.
// They live on the gnome model so the weapon can appear the instant the village turns hostile.
function giveSlingshot(g) {
  const sling = new THREE.Group();
  sling.position.set(0.19, 0.52, 0.3);
  sling.rotation.z = -0.18;
  sling.add(inked(merged([
    [new THREE.CylinderGeometry(0.025, 0.032, 0.28, 7), 0x85502b, M4(0, 0, 0)],
    // The forks flare upward into a Y; the old angles made them converge at the top.
    [new THREE.CylinderGeometry(0.022, 0.027, 0.22, 7), 0x85502b, M4(-0.07, 0.18, 0, 0, 0, 0.68)],
    [new THREE.CylinderGeometry(0.022, 0.027, 0.22, 7), 0x85502b, M4(0.07, 0.18, 0, 0, 0, -0.68)],
  ]), 0.009));
  sling.visible = false; g.root.add(sling);
  const ammo = inked(merged([
    [new THREE.CylinderGeometry(0.028, 0.045, 0.1, 8), 0xeee0bd, M4(0, -0.035, 0)],
    [new THREE.SphereGeometry(0.08, 10, 7), 0xc74435, M4(0, 0.035, 0, 0, 0, 0, 1, 0.55, 1)],
  ]), 0.008);
  ammo.position.set(0.19, 0.77, 0.3); ammo.visible = false; g.root.add(ammo);
  // One elastic strand runs from each fork to the mushroom pouch and stretches during the draw.
  const bandGeo = new THREE.BufferGeometry();
  bandGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
  const band = new THREE.LineSegments(bandGeo, new THREE.LineBasicMaterial({ color: 0x3b2118 }));
  band.visible = false; g.root.add(band);
  g.sling = sling; g.slingAmmo = ammo; g.slingBand = band;
}

function poseSlingshot(g, draw) {
  const x = THREE.MathUtils.lerp(0.19, -0.2, draw);
  const y = THREE.MathUtils.lerp(0.77, 0.48, draw);
  const z = THREE.MathUtils.lerp(0.3, -0.16, draw);
  g.slingAmmo.position.set(x, y, z);
  const p = g.slingBand.geometry.attributes.position;
  // Fork tips are in gnome-root space; both bands meet at the mushroom in the pulling hand.
  p.setXYZ(0, 0.05, 0.79, 0.3); p.setXYZ(1, x, y, z);
  p.setXYZ(2, 0.33, 0.79, 0.3); p.setXYZ(3, x, y, z);
  p.needsUpdate = true;
}

function makeFlyingMushroom() {
  return inked(merged([
    [new THREE.CylinderGeometry(0.045, 0.07, 0.18, 8), 0xeee0bd, M4(0, -0.07, 0)],
    [new THREE.SphereGeometry(0.13, 12, 8), 0xc74435, M4(0, 0.055, 0, 0, 0, 0, 1, 0.55, 1)],
    [new THREE.SphereGeometry(0.018, 6, 5), 0xffeee0, M4(-0.05, 0.09, 0.08)],
    [new THREE.SphereGeometry(0.014, 6, 5), 0xffeee0, M4(0.055, 0.07, 0.09)],
  ]), 0.012);
}

// A gnome: merged body/beard/hat, two swinging legs, two swinging arms. Faces +z.
export function makeGnome(i) {
  const hat = HATS[i % HATS.length], tunic = TUNICS[(i * 5 + 2) % TUNICS.length];
  const skin = [0xf2b49a, 0xe8a084, 0xd8906e, 0xf5c3a8][i % 4], beard = [0xf7f7f2, 0xe9e4da, 0xcfc8bf][i % 3];
  const lean = (i % 2 ? 1 : -1) * (0.6 + rnd() * 0.5), tall = 0.85 + rnd() * 0.3;
  const root = new THREE.Group(); root.scale.setScalar(SCALE);
  const parts = [];
  parts.push([new THREE.SphereGeometry(0.27, 14, 10), tunic, M4(0, 0.55, 0, 0, 0, 0, 1, 1.12, 0.9)]);
  // Belt and a gold buckle.
  parts.push([new THREE.CylinderGeometry(0.262, 0.27, 0.07, 16), 0x2b1d14, M4(0, 0.46, 0, 0, 0, 0, 1, 1, 0.9)]);
  parts.push([new THREE.BoxGeometry(0.09, 0.07, 0.03), 0xe6b640, M4(0, 0.46, 0.245)]);
  // Beard: a jagged plate down the front.
  const bs = new THREE.Shape();
  bs.moveTo(-0.22, 0.8); bs.lineTo(-0.2, 0.5); bs.lineTo(-0.11, 0.33); bs.lineTo(-0.03, 0.42); bs.lineTo(0.03, 0.29);
  bs.lineTo(0.11, 0.41); bs.lineTo(0.2, 0.5); bs.lineTo(0.22, 0.8); bs.closePath();
  const bg = new THREE.ExtrudeGeometry(bs, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2 });
  parts.push([bg, beard, M4(0, 0, 0.17)]);
  // Moustache curls and the round nose.
  for (const sx of [-1, 1]) parts.push([new THREE.SphereGeometry(0.06, 8, 6), beard, M4(sx * 0.07, 0.76, 0.27, 0, 0, sx * 0.5, 1.4, 0.7, 0.8)]);
  parts.push([new THREE.SphereGeometry(0.075, 10, 8), skin, M4(0, 0.81, 0.27, 0, 0, 0, 1, 0.9, 0.9)]);
  // Hat brim and the tall floppy cone.
  parts.push([new THREE.CylinderGeometry(0.25, 0.255, 0.09, 14), hat, M4(0, 0.88, 0)]);
  const hg = new THREE.ConeGeometry(0.225, 0.75 * tall, 10, 8), hp = hg.attributes.position;
  for (let k = 0; k < hp.count; k++) {
    const yy = hp.getY(k) + 0.375 * tall, t = yy / (0.75 * tall);
    hp.setX(k, hp.getX(k) + t * t * t * 0.3 * lean); hp.setY(k, yy - t ** 4 * 0.1);
  }
  parts.push([hg, hat, M4(0, 0.92, 0)]);
  const body = inked(merged(parts), 0.014); root.add(body);
  // Legs pivot at the hips; boots point forward.
  const legs = [], arms = [];
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(sx * 0.1, 0.32, 0); root.add(leg);
    leg.add(inked(merged([
      [new THREE.CylinderGeometry(0.055, 0.06, 0.26, 8), tunic, M4(0, -0.13, 0)],
      [new THREE.SphereGeometry(0.085, 10, 7), hat, M4(0, -0.27, 0.05, 0, 0, 0, 0.9, 0.65, 1.5)],
    ]), 0.01));
    legs.push(leg);
    const arm = new THREE.Group(); arm.position.set(sx * 0.235, 0.66, 0.02); arm.rotation.z = sx * 0.28; root.add(arm);
    arm.add(inked(merged([
      [new THREE.CylinderGeometry(0.05, 0.06, 0.3, 8), tunic, M4(0, -0.14, 0)],
      [new THREE.SphereGeometry(0.065, 9, 7), hat, M4(0, -0.31, 0.01)],
    ]), 0.01));
    arms.push(arm);
  }
  return { root, body, legs, arms };
}

export function createGnomeCrowd(scene, heightAt, house, saved = {}) {
  let built = false, met = false, time = 0, onAttack = () => {}, nextId = 100, respawnWait = 0;
  let worldPush = null, projectilePush = null, finder = null;
  let savedState = Array.isArray(saved?.gnomeWanderers) ? saved.gnomeWanderers : [];
  const WANDERERS = 10;
  const walkers = [], sitters = [];
  const mushrooms = [];
  const mushroomModel = makeFlyingMushroom();
  const refills = []; // knocked-out hall gnomes' places, waiting for someone new: { spot, t }
  const C = house.villageCenter;
  const doorPose = []; // per house: world points inside, at the door, and on the doorstep, plus its facing
  const tmp = new THREE.Vector3();
  const shotProbe = new THREE.Vector3();
  const doorUsers = []; // per house: the gnomes currently passing through its door
  let hallFloor = 0;
  const hallPts = {}; // world points along the hall's straight route, door to door
  // Open a door for a gnome, and only close it again once nobody else is in the doorway.
  const useDoor = (i, w) => { (doorUsers[i] ||= new Set()).add(w); house.setDoor(i, 1); };
  const leaveDoor = (i, w) => { const u = doorUsers[i]; if (u) u.delete(w); if (!u || !u.size) house.setDoor(i, 0); };
  const doorOpen = (i) => (house.houseDoors[i]?.open ?? 1) > 0.85;

  function build() {
    built = true;
    // Door points from each house's own frame (the door faces local +z).
    house.houseDoors.forEach((d, i) => {
      d.house.updateWorldMatrix(true, false);
      const at = (z) => { tmp.set(0, 0, z).applyMatrix4(d.house.matrixWorld); return { x: tmp.x, z: tmp.z }; };
      const c = at(0);
      doorPose.push({ i, c, inside: at(0.9), door: at(1.9), step: at(3.0), out: at(3.7) });
    });
    // The hall's route: in one arched doorway, straight across the floor between the tables, out the other.
    {
      const hall = house.hall; hall.updateWorldMatrix(true, false);
      const at = (z, y = 0) => tmp.set(0, y, z).applyMatrix4(hall.matrixWorld).clone();
      hallFloor = at(0, 0.095).y;
      for (const sd of [-1, 1]) hallPts[sd] = { out: at(sd * 5.6), door: at(sd * 4.1), mid: at(sd * 1.5) };
    }
    // Wanderers, each starting at home behind a door, or already out in the square.
    for (let k = 0; k < WANDERERS; k++) {
      const w = addWalker(k, k < 2, k % doorPose.length), s = savedState[k];
      if (s && [s.x, s.z, s.ry].every(Number.isFinite)) {
        w.x = s.x; w.z = s.z; w.ry = s.ry; w.inside = s.inside === true; w.away = s.away === true;
        w.home = Number.isInteger(s.home) ? Math.max(0, Math.min(doorPose.length - 1, s.home)) : w.home;
      }
    }
    // A crowd at the hall's tables, plus two standing chatting by the far table.
    const hall = house.hall; hall.updateWorldMatrix(true, false);
    const seats = house.hallSeats;
    seats.forEach((s, k) => {
      if (k === 4) return; // one stool left free
      const p = tmp.set(s.x, s.y, s.z).applyMatrix4(hall.matrixWorld).clone();
      const t = tmp.set(s.tx, 0, s.tz).applyMatrix4(hall.matrixWorld);
      addSitter(20 + k, { x: p.x, y: p.y - 0.3 * SCALE + 0.03, z: p.z, ry: Math.atan2(t.x - p.x, t.z - p.z), standing: false });
    });
    for (const [lx, lz, fx, fz] of [[2.75, 0.3, 2.1, -0.2], [2.1, -0.2, 2.75, 0.3]]) {
      const p = tmp.set(lx, 0.095, lz).applyMatrix4(hall.matrixWorld).clone();
      const f = tmp.set(fx, 0, fz).applyMatrix4(hall.matrixWorld);
      addSitter(40 + sitters.length, { x: p.x, y: p.y, z: p.z, ry: Math.atan2(f.x - p.x, f.z - p.z), standing: true });
    }
  }
  ahead(() => { if (!built) { build(); for (const g of [...walkers, ...sitters]) g.root.visible = false; } });
  // Someone at their place in the hall, on a stool or standing chatting.
  function addSitter(k, spot) {
    const g = makeGnome(k); scene.add(g.root);
    if (k % 4 === 1) giveSlingshot(g);
    g.root.position.set(spot.x, spot.y, spot.z); g.root.rotation.y = spot.ry;
    if (!spot.standing) for (const l of g.legs) l.rotation.x = -1.35;
    const s = { ...g, phase: rnd() * 6, standing: spot.standing, spot, grow: 1, ranged: !!g.sling, shootWait: 0.8 + rnd() };
    sitters.push(s);
    return s;
  }
  function addWalker(k, inside, home) {
    const g = makeGnome(k); scene.add(g.root);
    if (k % 4 === 1) giveSlingshot(g);
    const w = { ...g, x: 0, z: 0, ry: 0, path: [], wait: rnd() * 4, home, phase: rnd() * 6,
      speed: 1.05 + rnd() * 0.35, inside, state: 'idle', chat: 0, hp: 60, dead: -1, angry: false, hurt: 0, hitWait: 0,
      ranged: !!g.sling, shootWait: 0.8 + rnd() };
    if (w.inside) { const p = doorPose[w.home].inside; w.x = p.x; w.z = p.z; w.root.visible = false; }
    else { const p = ringPoint(rnd() * Math.PI * 2, 7 + rnd() * 2.5); w.x = p.x; w.z = p.z; }
    walkers.push(w);
    return w;
  }
  // A sitter jumps up and joins the walkers (to chase the player, or to fall over when knocked out).
  function standUp(s) {
    const i = sitters.indexOf(s);
    if (i < 0) return s;
    sitters.splice(i, 1);
    s.root.scale.setScalar(SCALE);
    const p = s.root.position;
    const wasSeated = !s.standing;
    // Leave the stool in a short, visible backward hop instead of snapping
    // straight from the seated pose to the hall floor.
    const dismount = wasSeated ? {
      t: 0, dur: 0.48, x0: p.x, y0: p.y, z0: p.z,
      x1: p.x - Math.sin(s.root.rotation.y) * 0.58,
      z1: p.z - Math.cos(s.root.rotation.y) * 0.58,
    } : null;
    const w = Object.assign(s, { x: p.x, z: p.z, ry: s.root.rotation.y, path: [], wait: 0, home: 0, speed: 1.2, inside: false,
      hp: 60, dead: -1, angry: false, hurt: 0, hitWait: 0, sitter: true, dismount, shootWait: 0.7 + rnd() });
    if (!wasSeated) for (const l of w.legs) l.rotation.x = 0;
    walkers.push(w);
    return w;
  }
  // Everyone nearby gets upset and comes after the player.
  function enrage(x, z) {
    for (const s of [...sitters]) if (Math.hypot(s.root.position.x - x, s.root.position.z - z) < 16) standUp(s);
    for (const w of walkers) if (w.dead < 0 && !w.inside && Math.hypot(w.x - x, w.z - z) < 16) { w.angry = true; w.path = []; }
  }

  // These gnomes never climb: a player on the hall's stairs, on its upper floor or up on a mushroom cap is out of their
  // reach. What the player stands on is used rather than their height, so jumping on the same floor is no way out.
  const STEP = 0.35, OVERHEAD = 1.15; // a jump is at most 1.1 high
  const standingOn = (player) => house.groundAt(player, player.y - 1.7);
  const overHead = (w, player) => { const y = groundOf(w); return standingOn(player) > y + STEP || player.y - 1.7 > y + OVERHEAD; };
  // On the hall's stairs or upstairs, where the slingshots don't reach either.
  const upInHall = (player) => Math.hypot(player.x - C.x, player.z - C.z) < C.hallR && standingOn(player) > hallFloor + STEP;
  const sightFrom = new THREE.Vector3(), sightTo = new THREE.Vector3();
  const canHit = (w, player) => clearShot(sightFrom.set(w.x, groundOf(w) + 0.82, w.z), sightTo.set(player.x, player.y - 0.55, player.z), 0.13, projectilePush, shotProbe);
  function throwMushroom(w, player) {
    const mesh = mushroomModel.clone(); scene.add(mesh);
    const pos = new THREE.Vector3(w.x, groundOf(w) + 0.82, w.z);
    const d = Math.max(1, Math.hypot(player.x - w.x, player.z - w.z));
    const travel = Math.max(0.35, d / 11);
    const vel = new THREE.Vector3((player.x - w.x) / travel, (player.y - 0.55 - pos.y) / travel + 4.5 * travel, (player.z - w.z) / travel);
    mesh.position.copy(pos); mesh.visible = true;
    mushrooms.push({ mesh, pos, vel, attacker: w.root, life: 4, spin: (rnd() - 0.5) * 10 });
  }
  // While gnomes are after the player, any calm one the player comes near takes their side and joins the crowd.
  const JOIN_R = 9;
  function joinCrowd(player) {
    if (!walkers.some((w) => w.angry && w.dead < 0) && !house.gamersAfter?.(player, 20)) return;
    const near = (p) => Math.hypot(p.x - player.x, p.z - player.z) < JOIN_R && Math.abs(player.y - 1.5 - p.y) < 3;
    for (const s of [...sitters]) if (s.grow >= 1 && near(s.root.position)) standUp(s);
    for (const w of walkers) {
      if (w.angry || w.dead >= 0 || w.inside || !near(w.root.position)) continue;
      if (doorUsers.some((u) => u?.has(w))) continue; // halfway through a house door: joins once he's clear of it
      w.angry = true; w.path = []; w.hitWait = 0.5;
      playGrumble(1.3, 0.5, w);
    }
  }
  // The hall's floor is a little higher than the snow around it.
  const groundOf = (w) => (Math.hypot(w.x - C.x, w.z - C.z) < house.villageCenter.hallR ? Math.max(heightAt(w.x, w.z), hallFloor) : heightAt(w.x, w.z));
  // An angry one is kept out of everything solid: the village's own walls, and away from the hall the rest of the world's
  // too (igloo, trees, buildings). A new point every time, since some walls remember which side a point was on.
  function keepOut(w, feet) {
    const p = { x: w.x, y: feet, z: w.z };
    house.pushOut?.(p, 0.35, feet);
    if (worldPush && w.angry && Math.hypot(p.x - C.x, p.z - C.z) > house.villageCenter.hallR + 1) { p.y = heightAt(p.x, p.z); worldPush(p, 0.38, p.y); }
    w.x = p.x; w.z = p.z;
  }
  const ringPoint = (a, r) => ({ x: C.x + Math.sin(a) * r, z: C.z + Math.cos(a) * r });
  const angleOf = (p) => Math.atan2(p.x - C.x, p.z - C.z);
  const worldPoint = () => {
    for (let n = 0; n < 20; n++) {
      const a = rnd() * Math.PI * 2, r = 18 + rnd() * 64, p = { x: Math.sin(a) * r, z: Math.cos(a) * r, y: 0 };
      const ox = p.x, oz = p.z;
      worldPush?.(p, 0.38, heightAt(p.x, p.z));
      if (Math.hypot(p.x - ox, p.z - oz) < 0.05) return { x: ox, z: oz };
    }
    return ringPoint(0, 10);
  };
  // Round the house from its doorstep to the side facing the square, then along the ring around the hall.
  function aroundHouse(dp, toward) {
    const pts = [], R = 3.4;
    let a0 = Math.atan2(dp.out.x - dp.c.x, dp.out.z - dp.c.z);
    const a1 = Math.atan2(toward.x - dp.c.x, toward.z - dp.c.z);
    let da = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
    const n = Math.ceil(Math.abs(da) / 0.6);
    for (let k = 1; k <= n; k++) { const a = a0 + da * k / n; pts.push({ x: dp.c.x + Math.sin(a) * R, z: dp.c.z + Math.cos(a) * R }); }
    return pts;
  }
  function ringPath(from, to, r) {
    const a0 = angleOf(from), a1 = angleOf(to), da = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)), pts = [];
    const n = Math.ceil(Math.abs(da) / 0.4);
    for (let k = 1; k < n; k++) pts.push(ringPoint(a0 + da * k / n, r));
    return pts;
  }
  // Pick the next trip for a wanderer.
  function plan(w) {
    const R = 8.4;
    const pos = { x: w.x, z: w.z };
    if (w.inside) {
      // Come out of the house and stroll to somewhere in the square.
      const dp = doorPose[w.home], dest = ringPoint(angleOf(dp.c) + (rnd() - 0.5) * 1.6, 7 + rnd() * 2.5);
      const ring = ringPoint(angleOf(dp.c), R);
      w.path = [{ ...dp.inside, pause: 0.7 }, { ...dp.door, gate: dp.i }, { ...dp.step, closeDoor: dp.i }, dp.out, ...aroundHouse(dp, ring), ring, ...ringPath(ring, dest, R), dest];
      w.inside = false;
      useDoor(dp.i, w);
      return;
    }
    if (w.away) {
      w.away = false;
      w.path = [ringPoint(rnd() * Math.PI * 2, 7 + rnd() * 2.5)];
      return;
    }
    if (rnd() < 0.12) {
      w.away = true;
      w.path = [worldPoint()];
      return;
    }
    const roll = rnd();
    if (roll < 0.15) {
      // Head home (or visit a neighbour) and go in.
      const home = rnd() < 0.6 ? w.home : (rnd() * doorPose.length) | 0, dp = doorPose[home];
      const ring = ringPoint(angleOf(dp.c), R), around = aroundHouse(dp, ring).reverse();
      w.path = [ringPoint(angleOf(pos), R), ...ringPath(pos, ring, R), ring, ...around.slice(1), dp.out,
        { ...dp.step, openDoor: home }, { ...dp.door, gate: home }, { ...dp.inside, hide: home, gate: home }];
      w.home = home;
      return;
    }
    if (roll < 0.45) {
      // Stroll through the big mushroom hall: in one door, across the floor, out the other side.
      const da = Math.atan2(Math.sin(angleOf(hallPts[1].out) - angleOf(pos)), Math.cos(angleOf(hallPts[1].out) - angleOf(pos)));
      const a = da * da < 2.4 ? 1 : -1, A = hallPts[a], B = hallPts[-a];
      const ringA = ringPoint(angleOf(A.out), R), ringB = ringPoint(angleOf(B.out), R);
      const dest = ringPoint(angleOf(B.out) + (rnd() - 0.5) * 1.4, 7 + rnd() * 2.5);
      w.path = [ringPoint(angleOf(pos), R), ...ringPath(pos, ringA, R), ringA, A.out, A.door, A.mid,
        { x: (A.mid.x + B.mid.x) / 2, z: (A.mid.z + B.mid.z) / 2, pause: rnd() < 0.5 ? 1 + rnd() * 2 : 0 },
        B.mid, B.door, B.out, ringB, ...ringPath(ringB, dest, R), dest];
      return;
    }
    // Wander across the square to chat somewhere else.
    const dest = ringPoint(angleOf(pos) + (rnd() - 0.5) * 2.4, 7 + rnd() * 2.5);
    w.path = [ringPoint(angleOf(pos), R), ...ringPath(pos, dest, R), dest];
  }

  return {
    setWorldNavigation(push, find = null, shotPush = push) {
      worldPush = typeof push === 'function' ? push : null;
      projectilePush = typeof shotPush === 'function' ? shotPush : worldPush;
      finder = find;
    },
    save: () => ({ gnomeWanderers: built ? walkers.filter((w) => !w.sitter).slice(0, WANDERERS).map((w) => ({ x: w.x, z: w.z, ry: w.ry, home: w.home, inside: w.inside, away: w.away === true })) : savedState }),
    restore(state) {
      savedState = Array.isArray(state?.gnomeWanderers) ? state.gnomeWanderers : savedState;
      if (!built) return;
      walkers.filter((w) => !w.sitter).slice(0, WANDERERS).forEach((w, i) => {
        const s = savedState[i]; if (!s || ![s.x, s.z, s.ry].every(Number.isFinite)) return;
        w.x = s.x; w.z = s.z; w.ry = s.ry; w.path = []; w.inside = s.inside === true; w.away = s.away === true;
      });
    },
    confine(fn) { walkers.forEach(fn); },
    calm() { for (const w of walkers) w.angry = false; },
    setOnAttack(fn) { onAttack = typeof fn === 'function' ? fn : () => {}; },
    // A hit along the ray. Returns null, or { killed }.
    punch(ray, damage, maxT) {
      if (!built) return null;
      let best = null, bestT = maxT;
      for (const g of [...walkers, ...sitters]) {
        if (g.dead >= 0 || g.inside || !g.root.visible || passed(g)) continue;
        const t = rayHitsElf(ray, g.root.position, SCALE * 1.25, bestT);
        if (t !== null) { best = g; bestT = t; }
      }
      if (!best) return null;
      const w = standUp(best);
      struck(w);
      w.hp -= damage; w.hurt = 0.3;
      stagger(w, ray.direction);
      enrage(w.x, w.z);
      if (w.hp <= 0) {
        w.dead = 0; chooseDeathPose(w, Math.atan2(ray.direction.x, ray.direction.z)); w.path = []; w.angry = false;
        playDeathCry(0.8, 0.45, w);
        return { killed: true, x: w.x, y: heightAt(w.x, w.z), z: w.z };
      }
      playGrumble(1.3, 0.6, w);
      return { killed: false, x: w.x, y: heightAt(w.x, w.z), z: w.z };
    },
    // Gnomes are solid: keep the player out of them.
    pushOut(p, radius, feetY) {
      if (!built) return;
      for (const g of [...walkers, ...sitters]) {
        if (g.dead >= 0 || g.inside || !g.root.visible) continue;
        const gp = g.root.position;
        if (feetY > gp.y + 1.5 || feetY + 1.7 < gp.y) continue;
        const dx = p.x - gp.x, dz = p.z - gp.z, min = 0.38 + radius, d = Math.hypot(dx, dz);
        if (d >= min) continue;
        if (d <= 0.0001) { p.z = gp.z + min; continue; }
        const fixed = !walkers.includes(g) || g.dismount || (g.path?.[0] && inDoorway(g.path[0]));
        shoulder(p, fixed ? gp : g, dx / d, dz / d, min - d, fixed ? STAY(gp) : { keepOut: (w) => keepOut(w, gp.y) });
        if (!fixed) { gp.x = g.x; gp.z = g.z; }
      }
    },
    update(dt, player, zone = 'surface', attacksPaused = false) {
      const t = (time += dt);
      const active = zone === 'surface' && player.y > -1, nearHome = active && Math.hypot(player.x - C.x, player.z - C.z) < 55;
      if (!met) { if (nearHome) met = true; else return; } // nobody there until the player first comes near
      if (!built) build();
      for (const g of [...walkers, ...sitters]) g.root.visible = active && (g.x === undefined || !g.inside);
      if (!active) for (const w of walkers) w.angry = false;
      if (!active) { for (const m of mushrooms) scene.remove(m.mesh); mushrooms.length = 0; return; }
      const upstairs = upInHall(player);
      // Mushroom shots arc through the air and use a swept player hit test so fast throws cannot tunnel through.
      for (let i = mushrooms.length - 1; i >= 0; i--) {
        const m = mushrooms[i], old = m.pos.clone();
        m.life -= dt; m.vel.y -= 9 * dt; m.pos.addScaledVector(m.vel, dt);
        m.mesh.position.copy(m.pos); m.mesh.rotation.x += m.spin * dt; m.mesh.rotation.z += 5 * dt;
        if (sweptWorldHit(old, m.pos, 0.13, projectilePush, shotProbe)) {
          scene.remove(m.mesh); mushrooms.splice(i, 1); continue;
        }
        const delta = m.pos.clone().sub(old), l2 = delta.lengthSq();
        const feet = new THREE.Vector3(player.x, player.y - 0.75, player.z);
        const k = l2 > 1e-8 ? THREE.MathUtils.clamp(feet.clone().sub(old).dot(delta) / l2, 0, 1) : 0;
        const near = old.addScaledVector(delta, k);
        if (!attacksPaused && !upstairs && Math.hypot(near.x - player.x, near.z - player.z) < 0.42 && near.y > player.y - 1.65 && near.y < player.y + 0.15) {
          onAttack(6, m.attacker); scene.remove(m.mesh); mushrooms.splice(i, 1); continue;
        }
        if (m.life <= 0 || m.pos.y <= heightAt(m.pos.x, m.pos.z) + 0.04) { scene.remove(m.mesh); mushrooms.splice(i, 1); }
      }
      // Fewer wanderers than usual: someone new comes out of one of the houses.
      if (walkers.filter((w) => w.dead < 0 && !w.sitter).length < WANDERERS) {
        if ((respawnWait -= dt) <= 0) { const w = addWalker(nextId++, true, (rnd() * doorPose.length) | 0); w.wait = 0.5 + rnd() * 1.5; respawnWait = 4 + rnd() * 4; }
      } else respawnWait = 4;
      for (let i = walkers.length - 1; i >= 0; i--) {
        const w = walkers[i];
        if (w.dead < 0) continue;
        // Knocked out: topple over, then sink into the snow and go away.
        w.dead += dt;
        const k = Math.min(1, w.dead / 0.45), sink = Math.max(0, Math.min(1, (w.dead - 1.15) / 1.35));
        w.root.rotation.order = 'YXZ';
        applyDeathPose(w.root, w, k);
        const reel = reelStep(w, dt);
        w.x += reel.x; w.z += reel.z;
        applyLean(w.root, w.root.rotation.y, reel, 1 - k);
        w.root.position.set(w.x, groundOf(w) + Math.sin(k * Math.PI) * 0.15 - sink * 2.2, w.z);
        w.root.visible = true;
        if (w.dead > 2.6) { scene.remove(w.root); walkers.splice(i, 1); if (w.spot) refills.push({ spot: w.spot, t: 5 + rnd() * 4 }); }
      }
      // Someone new takes a knocked-out hall gnome's place (once the player isn't standing in it), popping up to size.
      for (let i = refills.length - 1; i >= 0; i--) {
        const r = refills[i];
        if ((r.t -= dt) > 0 || Math.hypot(player.x - r.spot.x, player.z - r.spot.z) < 2) continue;
        refills.splice(i, 1);
        const s = addSitter(nextId++, r.spot); s.grow = 0; s.root.scale.setScalar(0.01);
      }
      for (const s of sitters) if (s.grow < 1) { s.grow = Math.min(1, s.grow + dt * 2.5); s.root.scale.setScalar(SCALE * Math.max(0.01, s.grow * (2 - s.grow))); }
      if (!attacksPaused) joinCrowd(player);
      const frameDt = dt;
      for (const w of walkers) {
        if (w.dead >= 0) continue;
        const dt = frameDt * slowOf(w);
        if (w.dismount) {
          const h = w.dismount;
          h.t = Math.min(h.dur, h.t + dt);
          const u = h.t / h.dur, smooth = u * u * (3 - 2 * u);
          w.x = THREE.MathUtils.lerp(h.x0, h.x1, smooth);
          w.z = THREE.MathUtils.lerp(h.z0, h.z1, smooth);
          const floor = groundOf({ x: h.x1, z: h.z1 });
          w.root.position.set(w.x, THREE.MathUtils.lerp(h.y0, floor, smooth) + Math.sin(u * Math.PI) * 0.38, w.z);
          w.root.rotation.set(0, w.ry, 0);
          // Unfold the tucked seated legs while airborne, ready to land.
          for (const leg of w.legs) leg.rotation.x = THREE.MathUtils.lerp(-1.35, 0, smooth);
          w.arms[0].rotation.x = w.arms[1].rotation.x = -0.35 * Math.sin(u * Math.PI);
          w.body.rotation.x = -0.12 * Math.sin(u * Math.PI);
          w.root.visible = true;
          if (h.t >= h.dur) { w.x = h.x1; w.z = h.z1; w.dismount = null; }
          continue;
        }
        if (w.angry) {
          // Most rush the player. Slingshot gnomes hold their ground and lob mushrooms instead.
          const dx = player.x - w.x, dz = player.z - w.z, d = Math.hypot(dx, dz);
          if (d > 35) { w.angry = false; continue; }
          w.hitWait = Math.max(0, w.hitWait - dt);
          if (w.hurt > 0) w.hurt -= dt;
          const reel = reelStep(w, dt, w.hurt > 0);
          w.x += reel.x; w.z += reel.z;
          if (w.hurt <= 0 && d > 0.01) {
            if (!w.ranged && d > 0.95) {
              // Straight at the player, or along the way round whatever they got stuck on.
              const way = (w.way ||= []);
              if (d < 2) way.length = 0;
              while (way.length && Math.hypot(way[0].x - w.x, way[0].z - w.z) < 0.25) way.shift();
              const wx = way.length ? way[0].x - w.x : dx, wz = way.length ? way[0].z - w.z : dz, wd = Math.hypot(wx, wz);
              const st = Math.min(3.1 * dt * reel.go, way.length ? wd : d - 0.9), ox = w.x, oz = w.z;
              w.x += wx / wd * st; w.z += wz / wd * st;
              keepOut(w, w.root.position.y);
              if (mobStalled(w, ox, oz, st, dt, 0.5)) { const r = finder?.find(w.x, w.z, player.x, player.z); if (r) w.way = r.path; else w.stallTime = 0.4; }
            }
            if (w.ranged && d > 8) { const st = Math.min(2.3 * dt * reel.go, d - 8); w.x += dx / d * st; w.z += dz / d * st; }
            if (w.ranged && d < 4) { const st = Math.min(1.8 * dt * reel.go, 4 - d); w.x -= dx / d * st; w.z -= dz / d * st; }
          }
          keepOut(w, w.root.position.y);
          w.ry += Math.atan2(Math.sin(Math.atan2(dx, dz) - w.ry), Math.cos(Math.atan2(dx, dz) - w.ry)) * Math.min(1, dt * 10);
          if (!attacksPaused && !w.ranged && d < 1.15 && w.hitWait <= 0 && !overHead(w, player)) { w.hitWait = 1.1; w.punchT = 0.3; onAttack(8, w.root); }
          if (w.ranged) {
            w.sling.visible = true;
            w.shootWait -= dt;
            const pull = w.shootWait > 0 && w.shootWait < 0.65;
            const draw = pull ? Math.min(1, (0.65 - w.shootWait) / 0.55) : 0;
            w.slingAmmo.visible = pull; w.slingBand.visible = pull;
            if (pull) poseSlingshot(w, draw);
            if (!attacksPaused && !upstairs && w.shootWait <= 0 && d < 18 && d > 2 && canHit(w, player)) {
              throwMushroom(w, player); w.shootWait = 1.7 + rnd() * 0.9;
              w.slingAmmo.visible = false; w.slingBand.visible = false;
            }
          }
          w.phase += dt * 3.1 * 7 * (0.25 + 0.75 * reel.go);
          const s = Math.sin(w.phase) * reel.go, back = reel.back;
          w.legs[0].rotation.x = s * 0.7; w.legs[1].rotation.x = -s * 0.7;
          // The right arm braces the slingshot while the left arm visibly pulls the mushroom back.
          const slingDraw = w.ranged && w.slingAmmo.visible ? Math.min(1, (0.65 - w.shootWait) / 0.55) : 0;
          w.arms[0].rotation.x = w.ranged ? THREE.MathUtils.lerp(-1.35, 0.75, slingDraw) : -1.1 - s * 0.3;
          w.punchT = Math.max(0, (w.punchT || 0) - dt);
          w.arms[1].rotation.x = w.ranged ? -1.5 : (w.punchT > 0 ? -1.6 : -1.1 + s * 0.3);
          // Reeling: arms fly up and one foot steps back to catch the weight.
          w.arms[0].rotation.x -= back * 0.9; w.arms[1].rotation.x -= back * 0.7;
          w.legs[0].rotation.x += back * 0.5; w.legs[1].rotation.x -= back * 0.25;
          w.body.rotation.z = s * 0.08;
          w.root.rotation.set(0, w.ry, 0);
          applyLean(w.root, w.ry, reel);
          const y = w.root.position.y, gy = groundOf(w) + Math.abs(Math.cos(w.phase)) * 0.05 * reel.go;
          w.root.position.set(w.x, y + (gy - y) * Math.min(1, dt * 18), w.z);
          w.root.visible = true;
          continue;
        }
        if (w.sling) { w.sling.visible = false; w.slingAmmo.visible = false; w.slingBand.visible = false; }
        if (w.sitter && !w.path.length) { const p = ringPoint(rnd() * Math.PI * 2, 7 + rnd() * 2.5); w.path = [p]; }
        if (!w.path.length) {
          w.wait -= dt;
          // Idle: shift weight and gesture to nobody in particular.
          w.legs[0].rotation.x *= 0.8; w.legs[1].rotation.x *= 0.8;
          w.arms[0].rotation.x = Math.sin(t * 2 + w.phase) * 0.25 - 0.1; w.arms[1].rotation.x = Math.sin(t * 1.6 + w.phase) * 0.1;
          w.body.rotation.z = Math.sin(t * 1.3 + w.phase) * 0.04;
          if (w.wait <= 0) { plan(w); w.wait = w.inside ? 8 + rnd() * 10 : 3 + rnd() * 5; }
        } else {
          const q = w.path[0];
          if (q.pause > 0) { q.pause -= dt; continue; }
          // Never walk through a shut door: wait on the step until it has swung open.
          if (q.gate !== undefined && !doorOpen(q.gate)) {
            house.setDoor(q.gate, 1);
            w.legs[0].rotation.x *= 0.8; w.legs[1].rotation.x *= 0.8; w.arms[0].rotation.x *= 0.8; w.arms[1].rotation.x *= 0.8;
            w.root.position.set(w.x, heightAt(w.x, w.z), w.z);
            continue;
          }
          const dx = q.x - w.x, dz = q.z - w.z, d = Math.hypot(dx, dz), step = w.speed * dt;
          if (q.openDoor !== undefined && d < 1.4) { useDoor(q.openDoor, w); q.openDoor = undefined; }
          const door = inDoorway(q);
          if (w.ghost > 0) w.ghost -= dt;
          if (d <= step || (!door && d < 0.25)) {
            if (door) { w.x = q.x; w.z = q.z; }
            w.path.shift();
            if (q.closeDoor !== undefined) leaveDoor(q.closeDoor, w);
            if (q.hide !== undefined) { w.inside = true; leaveDoor(q.hide, w); w.path.length = 0; }
          } else {
            const ox = w.x, oz = w.z;
            w.x += dx / d * step; w.z += dz / d * step;
            if (worldPush && !door && !(w.ghost > 0)) { const p = { x: w.x, y: heightAt(w.x, w.z), z: w.z }; worldPush(p, 0.38, p.y); w.x = p.x; w.z = p.z; }
            if (!door) ROOM.clampFloor(w, 0.88); // never through the glass
            if (mobStalled(w, ox, oz, step, dt)) escapeStall(w, finder); // find a way round it
            const want = Math.atan2(dx, dz), da = Math.atan2(Math.sin(want - w.ry), Math.cos(want - w.ry));
            w.ry += da * Math.min(1, dt * 8);
          }
          // Waddle: legs and arms swing opposite, with a little bob and side-to-side roll.
          w.phase += dt * w.speed * 7;
          const s = Math.sin(w.phase);
          w.legs[0].rotation.x = s * 0.55; w.legs[1].rotation.x = -s * 0.55;
          w.arms[0].rotation.x = -s * 0.45; w.arms[1].rotation.x = s * 0.45;
          w.body.rotation.z = s * 0.06;
        }
        w.root.visible = !w.inside;
        const bob = w.path.length ? Math.abs(Math.cos(w.phase)) * 0.035 : 0;
        w.root.position.set(w.x, groundOf(w) + bob, w.z);
        w.root.rotation.set(0, w.ry, 0);
      }
      // They are physical bodies, so a rush toward one point fans into a crowd
      // instead of drawing every gnome into the same spot.
      const live = separateMobs(walkers, (w) => w.dead < 0 && !w.inside && !w.dismount && w.root.visible, 0.76, (w) => {
        keepOut(w, groundOf(w));
      });
      for (const w of live) { w.root.position.x = w.x; w.root.position.z = w.z; }
      for (const s of sitters) {
        // Chatting at the tables: nodding, rocking and waving a hand now and then.
        s.body.rotation.x = Math.sin(t * 1.7 + s.phase) * 0.05;
        s.body.rotation.z = Math.sin(t * 1.1 + s.phase) * 0.04;
        const wave = Math.max(0, Math.sin(t * 0.7 + s.phase * 3));
        s.arms[1].rotation.x = -0.6 - wave * 0.9 + Math.sin(t * 7 + s.phase) * 0.15 * wave;
        s.arms[0].rotation.x = s.standing ? Math.sin(t + s.phase) * 0.1 : -0.7;
      }
    },
  };
}
