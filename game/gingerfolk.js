import { struck, slowOf, passed } from './slow.js';
import { buildGinger } from './enemies.js';
import * as THREE from 'three';
import { mobStalled, createPathfinder } from './mobnav.js';
import { playGingerAngry, playDeathCry, playWhoosh } from './sound.js';
import { chooseDeathPose, applyDeathPose } from './deathpose.js';

// The gingerbread family at home in the gingerbread house: some stroll about between favourite spots
// (admiring the trophy, warming by the tree, baking at the counter), others sit at the table, on the couch
// and in the armchair, chatting and sipping cocoa. Built the first time the player comes near.
// Works in the house's local frame (front = +z, floor at F).

const rnd = (a, b) => a + Math.random() * (b - a);
const angTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const LOOKS = [
  { dough: 0xb8692e }, { dough: 0xc27434, buttons: [0x2f5fc4, 0xf2c84b] }, { dough: 0xa85d28, buttons: [0x3b2216, 0x3b2216, 0x3b2216] },
  { dough: 0xc47a3c, buttons: [0xff7ab0, 0x8fe0c0, 0xff7ab0] }, { dough: 0xb06030, buttons: [0xf2c84b, 0xd8302c] },
  { dough: 0xbd7236, boss: true, buttons: [0xd8302c, 0xd8302c] }, { dough: 0xa86a34 }, { dough: 0xc98446, buttons: [0x7b4bd6, 0x3c9a4e, 0x7b4bd6] },
];
// A loop round the tree that everyone walks along, then out to each spot.
const ENTRY_SPEED = 2.6;
const FOLK_HP = 80;
// Their own trick: crouch and shake, then dive at where the player is standing. The aim is fixed just before the jump, so
// a step aside dodges it, and they lie sprawled for a moment after. They stop short with their head at the player's knees
// (touch: from their feet to the player), never flying on into the player's eyes.
const LUNGE = { touch: 1.45, side: 0.75, range: 4.4, wind: 0.6, aim: 0.42, leap: 0.42, rest: 0.8, damage: 22, atOnce: 2 };
const HUB = [[-3.8, -3.5], [3.8, -3.5], [3.8, 4.5], [-3.8, 4.5]];
const FRONT = { inner: [0, 7.5], door: [0, 8.65], step: [0, 10.1] };
const OUTSIDE = [[-5.5, 13], [5.5, 13.5], [-8, 16], [7, 17], [0, 18]];

export function createGingerFolk(root, F, deadSaved = [], rects = [], circles = [], options = {}) {
  const SPOTS = [ // [x, z, facing, hub, job]  job 0 look, 1 hands busy, 2 reach up
    [0, -6.4, Math.PI, 0, 0], [4.3, 4.0, Math.atan2(-4.3, -3.5), 2, 0], [-8.6, 6.1, -Math.PI / 2, 3, 1],
    [8.5, -5, Math.PI / 2, 1, 1], [-6.4, -7.0, Math.PI, 0, 0], [-5.0, -1.6, Math.atan2(-1.4, 1.6), 0, 0], [3.0, 6.6, Math.PI, 2, 0],
  ];
  const SEATS = [ // [x, y, z, facing]
    [6.75, 0.77, 6.7, Math.PI / 2], [8.7, 0.77, 4.75, 0], // at the corner table, right on top of the gumdrop stools
    [-8.7, 1.26, -1.3, Math.PI / 2], [-8.7, 1.26, 1.1, Math.PI / 2], [8.7, 1.26, 0.6, -Math.PI / 2],
  ];
  let built = false;
  let angry = false, onAttack = () => {}, attackWait = 0, voiceWait = 0;
  let entranceDone = options.skipEntrance === true, entranceClock = 0;
  let familyIn = entranceDone; // the family itself has come out (guards may still be on their way)
  let respawnWait = -1;
  let worldSolid = null;
  const walkers = [], sitters = [], used = new Set(), all = [];
  const deadIds = new Set(Array.isArray(deadSaved) ? deadSaved : []);
  // Furious extra ones who storm out of the oven when the trophy glass is broken. Once calm they go back in.
  const GUARDS = 4, OVEN = { x: -7.45, z: 5.8 };
  let savedGuards = Array.isArray(options.savedGuards) ? options.savedGuards : [], guardId = 100;
  let savedWalkers = Array.isArray(options.savedWalkers) ? options.savedWalkers : [];
  const hitRay = new THREE.Raycaster();
  const make = (i, browTilt = 0.15) => {
    const gm = buildGinger({ legs: true, browTilt, scale: 0.9 + Math.random() * 0.2, arms: [0.5, 0.5], ...LOOKS[i % LOOKS.length] });
    for (const a of gm.arms) a.userData.baseZ = a.rotation.z;
    gm.root.rotation.order = 'YXZ';
    root.add(gm.root);
    const g = { ...gm, phase: rnd(0, 6), id: i, hp: FOLK_HP, dead: deadIds.has(i) ? 99 : 0, kick: 0, kx: 0, kz: 0 };
    all.push(g);
    return g;
  };
  function makeGuard(x, z, ry) {
    const g = Object.assign(make(guardId++, 0.8), { guard: true, x, z, ry, speed: rnd(1.1, 1.3), think: 0 });
    g.root.position.set(x, F, z); g.root.rotation.y = ry;
    return g;
  }
  function placeGuards() {
    for (const s of savedGuards.slice(0, 12)) {
      if (!s || ![s.x, s.z, s.ry].every(Number.isFinite)) continue;
      const inOven = s.x < OVEN.x, g = makeGuard(inOven ? OVEN.x : s.x, inOven ? OVEN.z : s.z, s.ry);
      if (s.hp > 0) g.hp = Math.min(FOLK_HP, s.hp);
    }
    savedGuards = [];
  }
  function removeGuard(g) { root.remove(g.root); all.splice(all.indexOf(g), 1); }
  // Calm again: back to the oven and in.
  function guardHome(g, live, dt) {
    if (!g.leaving) {
      const to = heading(g, OVEN, dt), dx = to.x - g.x, dz = to.z - g.z, d = Math.hypot(dx, dz);
      if (d > 0.01) { stepToward(g, dx, dz, d, Math.min(d, g.speed * 1.8 * dt), live, dt); g.ry = angTo(g.ry, Math.atan2(dx, dz), Math.min(1, dt * 7)); }
      g.walkedHome = (g.walkedHome || 0) + dt;
      if (Math.hypot(OVEN.x - g.x, OVEN.z - g.z) < 0.6) g.leaving = true;
      else if (g.walkedHome > 45) { removeGuard(g); return; }
    } else {
      g.x -= g.speed * 1.5 * dt; g.z += (OVEN.z - g.z) * Math.min(1, dt * 6); g.ry = angTo(g.ry, -Math.PI / 2, Math.min(1, dt * 9));
      if (g.x < -9.5) { removeGuard(g); return; }
    }
    g.phase += dt; const ph = g.phase * 8, up = g.x < -7.35 ? 0.37 * Math.min(1, (-7.35 - g.x) / 1.4) : 0;
    g.body.rotation.x = 0;
    g.root.position.set(g.x, F + up + Math.abs(Math.sin(ph)) * 0.05, g.z); g.root.rotation.set(0, g.ry, Math.sin(ph) * 0.09);
    g.legs[0].rotation.x = Math.sin(ph) * 0.5; g.legs[1].rotation.x = -Math.sin(ph) * 0.5;
    g.arms[0].rotation.x = -Math.sin(ph) * 0.5; g.arms[1].rotation.x = Math.sin(ph) * 0.5;
  }
  function build() {
    built = true;
    placeGuards();
    for (let i = 0; i < 4; i++) {
      let s; do s = Math.floor(Math.random() * SPOTS.length); while (used.has(s));
      used.add(s);
      const g = make(i);
      walkers.push(Object.assign(g, { s, x: SPOTS[s][0], z: SPOTS[s][1], ry: SPOTS[s][2], path: [], wait: rnd(2, 10), speed: rnd(0.8, 1.05) }));
    }
    SEATS.forEach(([x, y, z, ry], k) => {
      if (k === 1) return; // one stool left free
      const g = make(4 + k);
      g.seat = { x, z, ry, y: y - 0.47 * g.root.scale.x + 0.02 };
      g.speed = rnd(0.95, 1.15);
      sitDown(g);
      sitters.push(g);
    });
    walkers.forEach((w, i) => {
      const s = savedWalkers[i];
      if (!s || ![s.x, s.z, s.ry].every(Number.isFinite)) return;
      w.x = s.x; w.z = s.z; w.ry = s.ry; w.outside = s.outside === true; w.path = [];
      w.root.position.set(w.x, F, w.z); w.root.rotation.y = w.ry;
    });
    if (!entranceDone) {
      // Everyone starts inside the oven, then walks to their spot or seat.
      entranceClock = 0;
      all.filter((w) => !w.dead).forEach((w, i) => {
        w.entering = true; w.out = false; w.seated = false; w.sat = 0;
        w.body.rotation.x = 0;
        for (const l of w.legs) l.rotation.x = 0;
        w.x = -9.5; w.z = 5.8; w.ry = Math.PI / 2; w.root.visible = false;
        w.entryDelay = 0.75 + i * 0.6; // the door is down before the first one steps out
        w.entryPath = [{ x: -7.45, z: 5.8 }];
        if (w.seat) {
          const { x, z } = w.seat, side = Math.sign(x);
          w.entryPath.push({ x: HUB[3][0], z: HUB[3][1] });
          if (side > 0) w.entryPath.push({ x: HUB[2][0], z: HUB[2][1] });
          w.entryPath.push({ x: side * 3.8, z });
          if (Math.abs(x) > 8) w.entryPath.push({ x: side * 7.3, z });
          w.entryPath.push({ x, z, sit: true });
        } else {
          const [x, z, face, hub] = SPOTS[w.s];
          w.entryPath.push(...hubRoute(3, hub), { x, z, face });
        }
        w.root.position.set(w.x, F, w.z);
      });
    }
  }
  function sitDown(g) {
    const { x, y, z, ry } = g.seat;
    g.x = x; g.z = z; g.ry = ry; g.sat = y; g.seated = true;
    g.root.position.set(x, F + y, z); g.root.rotation.set(0, ry, 0);
    g.body.rotation.x = -0.08;
    for (const l of g.legs) l.rotation.x = -Math.PI / 2 + 0.15;
  }
  // The stops round the tree from hub a to hub b, the short way.
  function hubRoute(a, b) {
    const dir = ((b - a + 4) % 4) <= 2 ? 1 : -1, stops = [];
    for (let n = a; ; n = (n + dir + 4) % 4) { stops.push({ x: HUB[n][0], z: HUB[n][1] }); if (n === b) return stops; }
  }
  const waiting = (w) => w.entering && !w.out; // still inside the oven
  // One step of the walk out of the oven.
  function enter(w, dt) {
    if (entranceClock < w.entryDelay) { w.root.visible = false; return; }
    w.out = true;
    if (angry && w.x > -7.5) { w.entering = false; return; } // clear of the oven: join the fight
    const q = w.entryPath[0], dx = q.x - w.x, dz = q.z - w.z, d = Math.hypot(dx, dz), st = ENTRY_SPEED * dt;
    let y = 0;
    if (q.sit) { // hop up onto the seat
      q.from ??= Math.max(d, 0.01);
      const t = 1 - d / q.from;
      y = w.seat.y * t + Math.sin(t * Math.PI) * 0.25;
    }
    w.phase += dt; const ph = w.phase * 8;
    if (d <= st) {
      w.x = q.x; w.z = q.z; w.entryPath.shift();
      if (q.face !== undefined) w.ry = q.face;
      if (!w.entryPath.length) { w.entering = false; w.wait = rnd(3, 9); if (w.seat) { sitDown(w); return; } }
    } else { w.x += dx / d * st; w.z += dz / d * st; w.ry = angTo(w.ry, Math.atan2(dx, dz), Math.min(1, dt * 10)); }
    if (w.x < -7.35) y += 0.37 * Math.min(1, (-7.35 - w.x) / 1.4); // down the lowered oven door like a ramp
    w.root.position.set(w.x, F + y + Math.abs(Math.sin(ph)) * 0.06, w.z);
    w.root.rotation.set(0, w.ry, Math.sin(ph) * 0.1);
    w.legs[0].rotation.x = Math.sin(ph) * 0.62; w.legs[1].rotation.x = -Math.sin(ph) * 0.62;
    w.arms[0].rotation.x = -Math.sin(ph) * 0.48; w.arms[1].rotation.x = Math.sin(ph) * 0.48;
  }
  function plan(w) {
    // Only one of the four mobile family members makes an outside trip at a
    // time.  Everyone else remains busy in the house.
    if (w.outside) {
      w.outside = false;
      const [x, z, face, hub] = SPOTS[w.s];
      w.path = [
        { x: FRONT.step[0], z: FRONT.step[1], openFront: true },
        { x: FRONT.door[0], z: FRONT.door[1], frontGate: true },
        { x: FRONT.inner[0], z: FRONT.inner[1], closeFront: true },
        ...hubRoute(2, hub), { x, z, face },
      ];
      return;
    }
    const anotherOutside = walkers.some((o) => o !== w && o.outside);
    if (w.id === 0 && !anotherOutside && Math.random() < 0.24) {
      const q = OUTSIDE[Math.floor(Math.random() * OUTSIDE.length)];
      w.outside = true;
      w.path = [
        ...hubRoute(SPOTS[w.s][3], 2),
        { x: FRONT.inner[0], z: FRONT.inner[1], openFront: true },
        { x: FRONT.door[0], z: FRONT.door[1], frontGate: true },
        { x: FRONT.step[0], z: FRONT.step[1], closeFront: true },
        { x: q[0], z: q[1] },
      ];
      return;
    }
    const free = SPOTS.map((_, i) => i).filter((i) => !used.has(i));
    const t = free[Math.floor(Math.random() * free.length)];
    used.delete(w.s); used.add(t);
    w.path = hubRoute(SPOTS[w.s][3], SPOTS[t][3]);
    w.path.push({ x: SPOTS[t][0], z: SPOTS[t][1], face: SPOTS[t][2] });
    w.s = t;
  }

  // Solid: keep a moving cookie out of the furniture, the presents and the other cookies.
  // Returns how far it was shoved this frame.
  const R = 0.3;
  function furniture(w, R) {
    for (const [a0, a1, b0, b1] of rects) {
      const ex = Math.min(w.x - (a0 - R), a1 + R - w.x), ez = Math.min(w.z - (b0 - R), b1 + R - w.z);
      if (ex > 0 && ez > 0) {
        if (ex < ez) w.x = w.x - (a0 - R) < a1 + R - w.x ? a0 - R : a1 + R;
        else w.z = w.z - (b0 - R) < b1 + R - w.z ? b0 - R : b1 + R;
      }
    }
    for (const [cx, cz, cr] of circles) {
      const dx = w.x - cx, dz = w.z - cz, d = Math.hypot(dx, dz), min = cr + R;
      if (d < min) { if (d < 1e-4) w.z = cz + min; else { w.x = cx + dx / d * min; w.z = cz + dz / d * min; } }
    }
  }
  function collide(w, live) {
    const x0 = w.x, z0 = w.z;
    furniture(w, R);
    for (const o of live) {
      if (o === w || o.seated) continue;
      const dx = w.x - o.x, dz = w.z - o.z, d = Math.hypot(dx, dz), min = R * 2;
      if (d < min) {
        const k = (min - d) / 2, nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0;
        w.x += nx * k; w.z += nz * k; o.x -= nx * k; o.z -= nz * k;
        options.solid?.(o, R);
      }
    }
    options.solid?.(w, R); // the presents, last so nobody is shoved into one
    if (worldSolid) {
      const world = root.localToWorld(new THREE.Vector3(w.x, F, w.z));
      worldSolid(world, R, world.y);
      const local = root.worldToLocal(world);
      w.x = local.x; w.z = local.z;
    }
    return Math.hypot(w.x - x0, w.z - z0);
  }
  // Heading for (tx, tz): step there, sliding round anything in the way instead of walking through it.
  function stepToward(w, dx, dz, d, st, live, dt) {
    const x0 = w.x, z0 = w.z;
    const mx = dx / d, mz = dz / d;
    w.x += mx * st; w.z += mz * st;
    if (collide(w, live) > st * 0.5) { // blocked: slip sideways round it
      const side = (w.id % 2 ? 1 : -1);
      w.x += -mz * side * st; w.z += mx * side * st;
      collide(w, live);
    }
    return mobStalled(w, x0, z0, st, dt);
  }

  function startLunge(w) { w.lunge = { t: 0, dx: 0, dz: 1, far: 0, gone: 0, hit: false, hop: 0.5, y: 0, tilt: 0, arms: w.arms[0].rotation.x, legs: w.legs[0].rotation.x }; w.trail = null; }
  // The crouch, the dive and the sprawl after it. `target` is the player, in the house's own frame.
  function lungeStep(w, target, live, dt) {
    const l = w.lunge, dx = target.x - w.x, dz = target.z - w.z, d = Math.hypot(dx, dz) || 1;
    const was = l.t; l.t += dt;
    let y = 0, tilt = 0, arms = 0, legs = 0, shake = 0;
    if (l.t < LUNGE.wind) {
      const k = l.t / LUNGE.wind;
      if (l.t < LUNGE.aim || !was) { l.dx = dx / d; l.dz = dz / d; l.far = Math.min(LUNGE.range + 0.8, d + 0.9); w.ry = angTo(w.ry, Math.atan2(dx, dz), Math.min(1, dt * 12)); }
      if (d < 2.2) { w.x -= l.dx * dt * 2.6; w.z -= l.dz * dt * 2.6; } // backs off for a run-up
      collide(w, live);
      tilt = -0.4 * k; arms = 0.9 * k; legs = 0.35 * k; shake = Math.sin(l.t * 55) * 0.07 * k;
    } else if (l.t < LUNGE.wind + LUNGE.leap) {
      if (was < LUNGE.wind) { playWhoosh(0.8); l.hop = 0.5 * THREE.MathUtils.smoothstep(d, 0.8, 2); } // no room to jump up right against the player
      const k = (l.t - LUNGE.wind) / LUNGE.leap;
      w.ry = angTo(w.ry, Math.atan2(l.dx, l.dz), Math.min(1, dt * 20));
      let left = l.far * k - l.gone;
      while (left > 0.001) { // small steps, so it never dives through a wall
        // The player is right in front of it: that's the hit, and as far as it goes.
        const tx = target.x - w.x, tz = target.z - w.z, ahead = tx * l.dx + tz * l.dz;
        if (ahead > -0.2 && ahead < LUNGE.touch && Math.abs(tx * l.dz - tz * l.dx) < LUNGE.side) {
          if (!l.hit && target.y - 1.7 < F + 1.1) { l.hit = true; onAttack(LUNGE.damage, w.root); }
          l.t = LUNGE.wind + LUNGE.leap; break;
        }
        const st = Math.min(0.2, left); left -= st; l.gone += st;
        w.x += l.dx * st; w.z += l.dz * st;
        if (collide(w, live) > st * 0.7) { l.t = LUNGE.wind + LUNGE.leap; break; } // flat against something
      }
      y = Math.max(Math.sin(k * Math.PI) * l.hop, 0.16 * k); tilt = 0.35 + k * 0.8; arms = -2.8; legs = 0.35;
    } else {
      const k = Math.min(1, (l.t - LUNGE.wind - LUNGE.leap) / LUNGE.rest), up = THREE.MathUtils.smoothstep(k, 0.55, 1);
      collide(w, live);
      tilt = 1.3 * (1 - up); y = 0.16 * (1 - up); arms = -2.9 * (1 - up); legs = (0.3 + Math.sin(l.t * 22) * 0.25) * (1 - up); // kicking to get up
      if (k >= 1) { w.lunge = null; w.lungeWait = rnd(1.4, 3); }
    }
    // Eased from one pose into the next, so it never jumps between them, however suddenly the dive ends.
    const ease = 1 - Math.exp(-dt * 16);
    l.y += (y - l.y) * ease; l.tilt += (tilt - l.tilt) * ease; l.arms += (arms - l.arms) * ease; l.legs += (legs - l.legs) * ease;
    w.root.position.set(w.x, F + l.y, w.z);
    w.root.rotation.set(l.tilt, w.ry, shake);
    w.body.rotation.x = 0.1; w.head.rotation.z = shake * 2;
    w.legs[0].rotation.x = l.legs; w.legs[1].rotation.x = l.t < LUNGE.wind ? -l.legs : l.legs * 0.6;
    w.arms[0].rotation.x = l.arms; w.arms[1].rotation.x = l.arms;
  }

  // ----- Finding the way, in and out through the front door as well -----
  // The grid is in the house's own frame, and takes the front door as open: whoever comes up to it opens it.
  let finder = null;
  const spot = new THREE.Vector3();
  const wayFinder = () => (finder ||= createPathfinder((p, r) => {
    furniture(p, r);
    if (!worldSolid) return;
    root.localToWorld(spot.set(p.x, F, p.z));
    const push = () => worldSolid(spot, r, spot.y);
    if (options.ifDoorOpen) options.ifDoorOpen(push); else push();
    root.worldToLocal(spot); p.x = spot.x; p.z = spot.z;
  }, () => F, { cell: 0.5 }));
  const DOOR_Z = 8.75, within = (q) => Math.abs(q.x) < 10.75 && Math.abs(q.z) < DOOR_Z;
  function openDoorFor(w, to) {
    if (within(w) !== within(to) && Math.hypot(w.x, w.z - DOOR_Z) < 2.2 && !options.frontDoorOpen?.()) options.onFrontDoor?.(true);
  }
  // Where to head right now to get to `to`: straight there if nothing is in between, otherwise the next corner on the way.
  function heading(w, to, dt) {
    openDoorFor(w, to);
    w.think = (w.think ?? w.id * 0.07) - dt;
    if (w.think <= 0) {
      if (wayFinder().clear(w.x, w.z, to.x, to.z)) { w.trail = null; w.think = 0.3; }
      else {
        const r = finder.find(w.x, w.z, to.x, to.z);
        if (r) { w.trail = r.path; w.think = rnd(0.7, 1.1); } else w.think = 0.03; // another one was just looking
      }
    }
    while (w.trail?.length && Math.hypot(w.trail[0].x - w.x, w.trail[0].z - w.z) < 0.25) w.trail.shift();
    return w.trail?.[0] || to;
  }
  // One who sits at home but got up to fight walks back to their seat.
  function goHome(s, live, dt) {
    const { x, z } = s.seat, to = heading(s, s.seat, dt), dx = to.x - s.x, dz = to.z - s.z, d = Math.hypot(dx, dz);
    s.walkedHome = (s.walkedHome || 0) + dt;
    if ((within(s) && Math.hypot(x - s.x, z - s.z) < 2) || s.walkedHome > 45) { s.walkedHome = 0; s.trail = null; sitDown(s); return; }
    if (d > 0.01) { stepToward(s, dx, dz, d, Math.min(d, s.speed * 1.6 * dt), live, dt); s.ry = angTo(s.ry, Math.atan2(dx, dz), Math.min(1, dt * 7)); }
    s.phase += dt; const ph = s.phase * 8;
    s.body.rotation.x = 0;
    s.root.position.set(s.x, F + Math.abs(Math.sin(ph)) * 0.05, s.z); s.root.rotation.set(0, s.ry, Math.sin(ph) * 0.09);
    s.legs[0].rotation.x = Math.sin(ph) * 0.5; s.legs[1].rotation.x = -Math.sin(ph) * 0.5;
    s.arms[0].rotation.x = -Math.sin(ph) * 0.5; s.arms[1].rotation.x = Math.sin(ph) * 0.5;
  }

  return {
    setAngry(on) {
      angry = !!on;
      if (!angry) for (const w of all) if (w.lunge) { w.lunge = null; if (!w.dead) w.root.rotation.x = 0; }
    },
    // The trophy glass was broken: more of them storm out of the oven, furious.
    alarm() {
      if (!built) build();
      angry = true; voiceWait = 0; respawnWait = -1;
      if (entranceDone) { entranceDone = false; entranceClock = 0; }
      for (let i = 0; i < GUARDS; i++) {
        const g = makeGuard(-9.5, OVEN.z, Math.PI / 2);
        g.root.visible = false; g.entering = true; g.out = false;
        g.entryDelay = entranceClock + 0.45 + i * 0.5; g.entryPath = [{ ...OVEN }];
      }
    },
    get guardState() { return built ? all.filter((g) => g.guard && !g.dead).map((g) => ({ x: g.x, z: g.z, ry: g.ry, hp: g.hp })) : savedGuards; },
    restoreGuards(state) {
      if (!Array.isArray(state)) return;
      savedGuards = state;
      if (!built) return;
      for (const g of all.filter((o) => o.guard)) removeGuard(g);
      placeGuards();
    },
    setWorldCollision(fn) { worldSolid = typeof fn === 'function' ? fn : null; },
    // Everyone back alive, calm and in their places (rebuilt the next time the player is near).
    reset() {
      angry = false; deadIds.clear(); attackWait = 0;
      for (const g of all) root.remove(g.root);
      all.length = 0; walkers.length = 0; sitters.length = 0; used.clear();
      built = false; entranceDone = familyIn = false; savedGuards = []; entranceClock = 0; respawnWait = -1; options.onOven?.(0);
    },
    // Gingerbread folk are solid, but light enough for a running player to shoulder
    // aside. Most of an overlap moves the cookie, leaving only a small correction on
    // the player so a crowd cannot pin them against furniture or a wall.
    pushOut(p, radius) {
      if (!built) return;
      const local = root.worldToLocal(new THREE.Vector3(p.x, p.y, p.z));
      const live = all.filter((g) => !g.dead && g.root.visible);
      for (const g of all) {
        if (g.dead || !g.root.visible) continue;
        if (local.y - 1.7 > F + 1.2 || local.y < F) continue;
        let dx = g.x - local.x, dz = g.z - local.z;
        const min = 0.3 + radius, d = Math.hypot(dx, dz);
        if (d >= min) continue;
        if (d < 0.0001) { dx = (g.id & 1) ? 1 : -1; dz = 0; }
        else { dx /= d; dz /= d; }
        const overlap = min - d;
        g.x += dx * overlap * 0.82;
        g.z += dz * overlap * 0.82;
        collide(g, live);
        // Some of any overlap left after furniture and other cookies constrain the shove: a pinned cookie can be squeezed past.
        dx = local.x - g.x; dz = local.z - g.z;
        const left = Math.hypot(dx, dz);
        if (left < min) {
          const to = left + (min - left) * 0.3;
          if (left > 0.0001) { local.x = g.x + dx / left * to; local.z = g.z + dz / left * to; }
          else local.z = g.z + min;
        }
      }
      const world = root.localToWorld(local);
      p.x = world.x; p.z = world.z;
    },
    get deadList() { return [...deadIds]; },
    get spawned() { return familyIn; },
    get walkerState() { return built ? walkers.map((w) => ({ x: w.x, z: w.z, ry: w.ry, outside: w.outside === true })) : savedWalkers; },
    restoreWalkers(state) {
      savedWalkers = Array.isArray(state) ? state : savedWalkers;
      if (!built) return;
      walkers.forEach((w, i) => {
        const s = savedWalkers[i]; if (!s || ![s.x, s.z, s.ry].every(Number.isFinite)) return;
        w.x = s.x; w.z = s.z; w.ry = s.ry; w.outside = s.outside === true; w.path = [];
      });
    },
    // A hit along the ray (world space). Three hits knock one down; it falls over and sinks into the floor.
    punch(ray, damage, maxT) {
      if (!built) return null;
      hitRay.ray.copy(ray); hitRay.near = 0; hitRay.far = maxT;
      let best = null, bestD = Infinity;
      for (const g of all) {
        if (g.dead || !g.root.visible || passed(g)) continue;
        const h = hitRay.intersectObject(g.root, true)[0];
        if (h && h.distance < bestD) { bestD = h.distance; best = g; }
      }
      if (!best) {
        // Forgiving aim: anyone whose body is close to the swing counts too.
        const c = new THREE.Vector3(), q = new THREE.Vector3();
        for (const g of all) {
          if (g.dead || !g.root.visible || passed(g)) continue;
          g.root.getWorldPosition(c); c.y += 0.6 * g.root.scale.y;
          const t = Math.max(0, ray.direction.dot(q.copy(c).sub(ray.origin)));
          if (t > maxT + 0.3) continue;
          const off = ray.at(t, q).distanceTo(c);
          if (off < 0.55 && t < bestD) { bestD = t; best = g; }
        }
      }
      if (!best) return null;
      struck(best);
      best.hp -= damage;
      const at = best.root.getWorldPosition(new THREE.Vector3());
      const d = root.worldToLocal(ray.origin.clone().add(ray.direction)).sub(root.worldToLocal(ray.origin.clone()));
      const len = Math.hypot(d.x, d.z) || 1;
      best.kx = d.x / len; best.kz = d.z / len; best.kick = 0.25;
      if (best.hp <= 0) { best.dead = 0.001; chooseDeathPose(best, best.ry); if (!best.guard) deadIds.add(best.id); playDeathCry(1.9, 0.1, at); }
      else playGingerAngry(at);
      angry = true;
      return { killed: best.hp <= 0, x: at.x, y: at.y, z: at.z };
    },
    setOnAttack(fn) { onAttack = typeof fn === 'function' ? fn : () => {}; },
    update(dt, near, player) {
      if (!built) { if (!near) return; build(); }
      for (const w of all) { w.root.visible = near && w.dead < 3; w.root.userData.rushing = !!w.lunge; } // (gfx.js)
      if (!near) return;
      // Every new batch comes out of the oven: its door lowers, they walk out one
      // after another, and it closes behind the last one.
      if (!entranceDone) {
        entranceClock += dt;
        for (const w of all) if (w.entering && !w.dead) enter(w, dt);
        const coming = all.filter((w) => w.entering && !w.dead);
        options.onOven?.(coming.some((w) => !w.out || w.x < -6) ? Math.min(1, entranceClock / 0.32) : 0);
        if (!coming.length) entranceDone = familyIn = true;
      }
      for (const w of all) {
        if (!w.dead) continue;
        if (w.dead >= 3) continue;
        if (w.lunge) { // beaten in the middle of a dive: lands first
          w.dropV = (w.dropV || 0) + 14 * dt;
          const y = w.root.position.y - w.dropV * dt;
          w.root.rotation.x *= Math.max(0, 1 - dt * 10);
          if (y > F) { w.root.position.y = y; continue; }
          w.lunge = null; w.root.position.y = F;
        }
        // Knocked down: topple backwards, then sink into the floor.
        w.dead += dt;
        const fall = Math.min(1, w.dead / 0.45), sink = Math.max(0, Math.min(1, (w.dead - 1.0) / 1.6));
        w.root.position.set(w.x, F + (w.sat ?? 0) * (1 - fall) - sink * 1.4, w.z);
        applyDeathPose(w.root, w, fall);
        for (const l of w.legs) l.rotation.x *= 0.9;
      }
      const live = all.filter((w) => !w.dead);
      // A defeated batch is replaced after the last body has sunk. The replacement
      // family comes briskly through the oven as a fresh, peaceful group.
      if (!live.length && all.length) {
        if (respawnWait < 0) respawnWait = 2.2;
        respawnWait -= dt;
        if (respawnWait <= 0) {
          for (const g of all) root.remove(g.root);
          all.length = 0; walkers.length = 0; sitters.length = 0; used.clear(); deadIds.clear();
          angry = false; attackWait = 0; voiceWait = 0; entranceDone = familyIn = false; entranceClock = 0;
          respawnWait = -1; built = false; options.onCalm?.(); options.onOven?.(0);
        }
        return;
      }
      respawnWait = -1;
      if (angry && player) {
        voiceWait -= dt;
        if (voiceWait <= 0) { if (live.length) playGingerAngry(live[Math.floor(Math.random() * live.length)].root.getWorldPosition(new THREE.Vector3())); voiceWait = 2.2 + Math.random() * 2.5; }
        const target = root.worldToLocal(new THREE.Vector3(player.x, player.y, player.z));
        let closest = Infinity;
        const fighters = live.filter((w) => !w.entering);
        if (entranceDone) options.onOven?.(0);
        const frameDt = dt;
        for (const w of fighters) {
          w.leaving = false; w.walkedHome = 0;
          const dt = frameDt * slowOf(w);
          if (w.kick > 0) { w.kick -= dt; w.x += w.kx * dt * 6; w.z += w.kz * dt * 6; }
          const dx = target.x - w.x, dz = target.z - w.z, d = Math.hypot(dx, dz), st = (w.kick > 0 ? 0 : w.speed * 2.7) * dt;
          w.seated = false; w.sat = 0;
          if (w.lunge) { lungeStep(w, target, fighters, dt); continue; }
          w.lungeWait = (w.lungeWait ?? rnd(0.3, 1.6)) - dt;
          if (w.lungeWait <= 0 && d < LUNGE.range && target.y - 1.7 < F + 1.5) {
            const busy = fighters.filter((o) => o.lunge && o.lunge.t < LUNGE.wind + LUNGE.leap).length;
            if (busy < LUNGE.atOnce && wayFinder().clear(w.x, w.z, target.x, target.z)) { startLunge(w); lungeStep(w, target, fighters, dt); continue; }
            w.lungeWait = 0.25; // wait for a turn, or a clear run at them
          }
          if (d > 0.58) {
            const to = heading(w, target, dt), hx = to.x - w.x, hz = to.z - w.z, h = Math.hypot(hx, hz);
            if (h > 0.01) stepToward(w, hx, hz, h, Math.min(st, to === target ? d - 0.55 : h), fighters, dt);
            if (to !== target) { w.ry = angTo(w.ry, Math.atan2(hx, hz), Math.min(1, dt * 9)); w.turned = true; }
          }
          else collide(w, fighters);
          if (w.turned) w.turned = false; else w.ry = angTo(w.ry, Math.atan2(dx, dz), Math.min(1, dt * 9)); // it looks where it's going
          w.phase += dt; const ph = w.phase * 8;
          w.root.position.set(w.x, F + Math.abs(Math.sin(ph)) * 0.055, w.z);
          w.root.rotation.set(0, w.ry, Math.sin(ph) * 0.1);
          w.body.rotation.x = 0.15;
          w.head.rotation.z = Math.sin(ph * 0.35) * 0.08;
          w.legs[0].rotation.x = Math.sin(ph) * 0.62; w.legs[1].rotation.x = -Math.sin(ph) * 0.62;
          w.arms[0].rotation.x = -0.65 - Math.sin(ph) * 0.45; w.arms[1].rotation.x = -0.65 + Math.sin(ph) * 0.45;
          closest = Math.min(closest, d);
        }
        attackWait = Math.max(0, attackWait - dt);
        if (closest < 0.82 && attackWait <= 0) {
          attackWait = 0.75;
          let attacker = null, best = Infinity;
          for (const w of fighters) {
            if (w.lunge) continue;
            const d = Math.hypot(target.x - w.x, target.z - w.z);
            if (d < best) { best = d; attacker = w.root; }
          }
          onAttack(14, attacker);
        }
        return;
      }
      const guards = live.filter((g) => g.guard && !g.entering);
      if (guards.length) {
        for (const g of guards) guardHome(g, live.filter((o) => !waiting(o) && !o.leaving), dt);
        if (entranceDone) options.onOven?.(all.some((g) => g.guard && !g.dead && (g.leaving || Math.hypot(OVEN.x - g.x, OVEN.z - g.z) < 2)) ? 1 : 0);
      }
      for (const w of walkers) {
        if (w.dead || w.entering) continue;
        let walk = 0;
        if (!w.path.length) { if ((w.wait -= dt) <= 0) { plan(w); w.wait = rnd(5, 13); } }
        else {
          const q = w.path[0], dx = q.x - w.x, dz = q.z - w.z, d = Math.hypot(dx, dz), st = w.speed * dt;
          if (q.openFront && d < 1.5) { options.onFrontDoor?.(true); q.openFront = false; }
          if (q.frontGate && !options.frontDoorOpen?.()) {
            options.onFrontDoor?.(true);
            w.legs[0].rotation.x *= Math.max(0, 1 - dt * 8); w.legs[1].rotation.x *= Math.max(0, 1 - dt * 8);
            continue;
          }
          openDoorFor(w, q);
          if (d <= st) { w.x = q.x; w.z = q.z; w.path.shift(); if (q.face !== undefined) w.ry = q.face; }
          else {
            if (stepToward(w, dx, dz, d, st, all.filter((o) => !o.dead && !waiting(o)), dt)) {
              // Stuck: look for a way round to the next real stop, and only give up on the trip if there is none.
              let k = 0; while (w.path[k]?.way) k++;
              const stop = w.path[k], r = stop && (stop.tries || 0) < 4 ? wayFinder().find(w.x, w.z, stop.x, stop.z) : undefined;
              if (r === null) w.stallTime = 1; // look again in a moment
              else if (r?.reached && r.path.length) { stop.tries = (stop.tries || 0) + 1; w.path.splice(0, k, ...r.path); }
              else { w.path = []; w.wait = 0.2; w.ry += Math.PI; }
            }
            w.ry = angTo(w.ry, Math.atan2(dx, dz), Math.min(1, dt * 7)); walk = 1;
          }
          if (d <= st && q.closeFront) options.onFrontDoor?.(false);
        }
        w.phase += dt;
        const ph = w.phase * 7 * w.speed, [LL, RL] = w.legs, [L, R] = w.arms, job = SPOTS[w.s][4];
        w.root.position.set(w.x, F + (walk ? Math.abs(Math.sin(ph)) * 0.05 : 0), w.z);
        w.root.rotation.y = w.ry + (!walk && job === 0 ? Math.sin(w.phase * 0.6) * 0.25 : 0);
        w.root.rotation.z = walk ? Math.sin(ph) * 0.09 : 0; // a stiff little cookie waddle
        if (walk) {
          LL.rotation.x = Math.sin(ph) * 0.5; RL.rotation.x = -Math.sin(ph) * 0.5;
          L.rotation.x = -Math.sin(ph) * 0.5; R.rotation.x = Math.sin(ph) * 0.5;
        } else {
          LL.rotation.x *= Math.max(0, 1 - dt * 8); RL.rotation.x *= Math.max(0, 1 - dt * 8);
          if (job === 1) { L.rotation.x = -0.9 + Math.sin(w.phase * 5) * 0.25; R.rotation.x = -0.9 - Math.sin(w.phase * 5) * 0.25; }
          else if (job === 2) { const s = Math.max(0, Math.sin(w.phase * 1.3)); R.rotation.x = -0.4 - s * 1.3; L.rotation.x = -0.2 * s; }
          else { L.rotation.x *= Math.max(0, 1 - dt * 5); R.rotation.x = Math.sin(w.phase * 0.9) > 0.85 ? -1.0 : R.rotation.x * Math.max(0, 1 - dt * 5); }
        }
        w.head.rotation.z = walk ? 0 : Math.sin(w.phase * 0.8) * 0.1;
      }
      for (const s of sitters) {
        if (s.dead || s.entering) continue;
        if (!s.seated) { goHome(s, all.filter((o) => !o.dead && !waiting(o)), dt); continue; }
        s.phase += dt;
        const [L, R] = s.arms, t = s.phase;
        // Chatting: a nod, a gesture, now and then a sip from a mug.
        s.head.rotation.z = Math.sin(t * 1.1) * 0.12;
        s.body.rotation.x = -0.08 + Math.sin(t * 0.7) * 0.04;
        R.rotation.x = Math.sin(t * 0.5) > 0.6 ? -1.2 + Math.sin(t * 6) * 0.15 : R.rotation.x * Math.max(0, 1 - dt * 4);
        L.rotation.x = Math.sin(t * 0.37 + 2) > 0.8 ? -0.7 : L.rotation.x * Math.max(0, 1 - dt * 4);
        for (const l of s.legs) l.rotation.x = -Math.PI / 2 + 0.15 + Math.max(0, Math.sin(t * 2 + l.position.x * 9)) * 0.12;
      }
    },
  };
}
