import { struck, slowOf, passed } from './slow.js';
import * as THREE from 'three';
import { bake } from './bake.js';
import { buildPenguin } from './enemies.js';
import { ICE_FORT, ICE_BENCH } from './icefortress.js';
import { ROOM } from './room.js';
import { tex, mat } from './townkit.js';
import { playWenk } from './penguinsound.js';
import { chooseDeathPose, applyDeathPose } from './deathpose.js';
import { mobStalled, shoulder, STAY } from './mobnav.js';

// The penguins who live in the ice fortress. Two sleep in the beds, two potter about the kitchen, one sits on the
// bench outside, and the rest wander: a few strolls round home, then a trip somewhere far across the globe (waddling,
// or sliding on their bellies), and always back home again. Hit one and every penguin nearby, sleepers included, drops
// what it's doing and comes after the player; once they lose the player they go back to what they were doing.

const F = ICE_FORT, D0 = Math.hypot(F.x, F.z);
const UX = -F.x / D0, UZ = -F.z / D0, TX = -UZ, TZ = UX; // fortress directions: u = out of the door, t = along the glass
const W = (u, t) => ({ x: F.x + UX * u + TX * t, z: F.z + UZ * u + TZ * t });
const localOf = (x, z) => [(x - F.x) * UX + (z - F.z) * UZ, (x - F.x) * TX + (z - F.z) * TZ];
const FACE_T = Math.atan2(TX, TZ); // facing along +t (the kitchen side)
const indoors = (x, z) => { const [u, t] = localOf(x, z); return Math.hypot(u / F.b, t / F.a) < 0.98; };

const R = 0.36, WANDERERS = 15;
const HP = 50, ALARM_R = 15, GIVE_UP = 34, CHASE = 3.1, RESPAWN = 9; // seconds until a beaten one is back, sooner the more of them are down (see fallen)
const rnd = (a, b) => a + Math.random() * (b - a);
const angTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
// Where the wanderers stroll inside, and the kitchen jobs: [u, t, job].
const INSIDE = [[0, 0], [2.6, 1.6], [2.8, -2.4], [-1.6, -2.8], [0.6, 3.6], [-1.8, 3.8], [4.6, 0.6], [0.4, -4.6]];
const KITCHEN = [[0.15, 6.2, 'stir'], [-0.8, 6.2, 'wash'], [-1.8, 6.2, 'chop'], [-2.85, 6.05, 'fridge']];
// Buildings and the maze: nobody picks a spot inside these to walk to. [x, z, radius]
const AVOID = [[57, -57, 22], [28, -79, 23], [79, 40, 20], [91, 23, 11], [86, -4, 16], [-68, 65, 16], [-99.45, 10.52, 13], [2, 60, 17], [-20, 87, 14], [0, 0, 9]];

// solids(p, radius, feetY) pushes p out of everything solid on the surface; groundAt(x, z, y) is the height to stand at.
export function createPenguins(scene, solids, groundAt, saved, forbidden = () => false) {
  const group = new THREE.Group(); scene.add(group);
  group.userData.noMap = true;

  const proto = (asleep) => {
    const { root, body } = buildPenguin({ asleep });
    const wings = body.children.filter((c) => c.userData.idlePart === 'arm');
    const feet = root.children.filter((c) => c.userData.foot);
    bake(body, wings); bake(root, [body, ...feet]);
    body.userData.penguinBody = true;
    root.userData.crowd = true;
    return root;
  };
  const awakeProto = proto(false), asleepProto = proto(true);
  const make = (asleep = false) => {
    const root = (asleep ? asleepProto : awakeProto).clone();
    root.rotation.order = 'YXZ';
    root.scale.setScalar(rnd(0.92, 1.08));
    group.add(root);
    const body = root.children.find((c) => c.userData.penguinBody);
    const wings = body.children.filter((c) => c.userData.idlePart === 'arm').sort((a, b) => a.position.x - b.position.x);
    const feet = root.children.filter((c) => c.userData.foot).sort((a, b) => a.position.x - b.position.x);
    for (const w of wings) w.userData.z0 = w.rotation.z;
    return { root, body, wings, feet, phase: rnd(0, 9), x: 0, z: 0, y: 0, ry: 0,
      hp: HP, angry: false, dead: 0, up: true, voice: rnd(0.88, 1.14), kick: 0, kx: 0, kz: 0, peck: 0, peckWait: 0, hop: 1 };
  };

  // ---- Asleep in bed: on their backs, heads on the pillows, under a puffy quilt, snoring Zs ----
  const quiltM = mat(0xffffff, {
    roughness: 0.8, map: tex(128, 128, (g) => {
      g.fillStyle = '#4f9fc6'; g.fillRect(0, 0, 128, 128);
      g.strokeStyle = '#d7f1f8'; g.lineWidth = 4;
      for (let i = -128; i <= 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.moveTo(i + 128, 0); g.lineTo(i, 128); g.stroke(); }
      g.fillStyle = '#f4fbfd';
      for (let y = 0; y <= 128; y += 32) for (let x = 0; x <= 128; x += 32) { g.beginPath(); g.arc(x, y + 16, 4, 0, 7); g.fill(); }
    }, [3, 2]),
  });
  const inkM = new THREE.MeshBasicMaterial({ color: 0x17191c, side: THREE.BackSide });
  const quiltG = new THREE.SphereGeometry(1, 24, 14);
  const zTex = tex(64, 64, (g) => {
    g.font = 'bold 52px "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = '#17191c'; g.strokeText('Z', 32, 34); g.fillStyle = '#ffffff'; g.fillText('Z', 32, 34);
  });
  const bedroom = new THREE.Group(); group.add(bedroom);
  const sleepers = [-0.8, 2.4].map((u) => {
    const s = make(true), p = W(u, -6.7 + 0.55), bed = W(u, -6.7);
    bedroom.add(s.root);
    s.root.scale.setScalar(0.96);
    s.root.position.set(p.x, groundAt(bed.x, bed.z, 0) + 0.86, p.z);
    s.root.rotation.set(-Math.PI / 2, FACE_T, 0); // head toward the wall, belly up
    const quilt = new THREE.Mesh(quiltG, quiltM);
    quilt.position.set(0, 0.36, -0.02); quilt.scale.set(0.54, 0.5, 0.5);
    const line = new THREE.Mesh(quiltG, inkM); line.scale.setScalar(1.035); quilt.add(line);
    s.root.add(quilt); s.quilt = quilt;
    const head = W(u, -7.15);
    s.zs = [0, 1, 2].map((k) => {
      const z = new THREE.Sprite(new THREE.SpriteMaterial({ map: zTex, transparent: true, depthWrite: false }));
      z.userData.k = k; bedroom.add(z); return z;
    });
    s.hx = head.x; s.hz = head.z; s.hy = s.root.position.y + 0.35;
    return s;
  });

  // ---- The one on the bench outside, feet dangling ----
  const sitter = make();
  {
    const p = W(ICE_BENCH.u - 0.45, ICE_BENCH.t - 0.06);
    sitter.x = p.x; sitter.z = p.z; sitter.y = groundAt(p.x, p.z, 0) + ICE_BENCH.seat - 0.04; sitter.ry = FACE_T + Math.PI;
    sitter.root.position.set(p.x, sitter.y, p.z); sitter.root.rotation.y = sitter.ry;
    // Little legs from the heels back up into the body, only there while it sits with its feet out in front.
    const from = new THREE.Vector3(0, 0.02, 0.03), to = new THREE.Vector3(0, 0.14, -0.27), dir = to.clone().sub(from);
    const legG = new THREE.CylinderGeometry(0.058, 0.042, dir.length(), 7);
    sitter.legs = sitter.feet.map((f) => {
      const leg = new THREE.Mesh(legG, f.material), line = new THREE.Mesh(legG, inkM);
      leg.position.copy(from).add(to).multiplyScalar(0.5);
      leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      line.scale.set(1.2, 1.02, 1.2); leg.add(line); f.add(leg);
      return leg;
    });
    for (const f of sitter.feet) f.position.set(f.position.x, 0.055, 0.31);
  }

  // The sitter and the sleepers have a resting place to get up from and go back to. A sleeper lying in bed is its own
  // model, swapped for an ordinary penguin while it is up.
  const STROLL = { path: [], wait: 0, speed: 1, side: 1, detour: 0, turn: 0, legT: 0, legMax: 0, lost: 0, slide: 0, tilt: 0 };
  Object.assign(sitter, STROLL, { path: [], up: false, rest: {
    spot: W(ICE_BENCH.u - 0.45, ICE_BENCH.t - 0.95), x: sitter.x, y: sitter.y, z: sitter.z, ry: sitter.ry,
  } });
  const wakers = [-0.8, 2.4].map((u, i) => {
    const w = make(), bed = sleepers[i], p = W(u, -6.65);
    w.root.visible = false;
    return Object.assign(w, STROLL, { path: [], up: false, bed, rest: { spot: W(u, -5.0), x: p.x, y: bed.root.position.y, z: p.z, ry: FACE_T }, x: p.x, y: bed.root.position.y, z: p.z });
  });
  function getUp(w) {
    if (w.up) return;
    w.up = true; w.from = [w.rest.x, w.rest.y, w.rest.z]; w.hop = 0;
    w.x = w.rest.spot.x; w.z = w.rest.spot.z; w.y = groundAt(w.x, w.z, 0); w.ry = w.rest.ry;
    for (const f of w.feet) { f.rotation.x = 0; f.position.y = 0.005; f.position.z = 0.02; }
    for (const l of w.legs ?? []) l.visible = false;
    w.root.visible = true;
    if (w.bed) { w.bed.root.visible = false; for (const z of w.bed.zs) z.visible = false; }
  }
  function settle(w) {
    const r = w.rest;
    w.up = false; w.path = []; w.slide = 0; w.tilt = 0; w.hop = 1;
    w.x = r.x; w.y = r.y; w.z = r.z; w.ry = r.ry;
    w.root.position.set(r.x, r.y, r.z); w.root.rotation.set(0, r.ry, 0); w.body.rotation.set(0, 0, 0);
    for (const k of w.wings) k.rotation.x = 0;
    for (const f of w.feet) { f.position.y = 0.055; f.position.z = 0.31; }
    for (const l of w.legs ?? []) l.visible = true;
    w.root.visible = !w.bed;
    if (w.bed) { w.bed.root.visible = true; for (const z of w.bed.zs) z.visible = true; }
  }

  // ---- Kitchen hands ----
  const cooks = [0, 1].map((k) => {
    const c = make(), p = W(KITCHEN[k * 2][0], KITCHEN[k * 2][1]);
    return Object.assign(c, { x: p.x, z: p.z, ry: FACE_T, spot: k * 2, path: [], wait: rnd(6, 14), speed: 0.8, side: 1, detour: 0, turn: 0, legT: 0, legMax: 0, lost: 0, slide: 0 });
  });

  // ---- Wanderers ----
  const tmp = new THREE.Vector3();
  const free = (x, z) => { // is this a clear place to stand?
    if (!Number.isFinite(x + z)) return false;
    if (Math.hypot(x, z) > ROOM.radiusAt(groundAt(x, z, 0) + 1.5) - 1.5) return false;
    tmp.set(x, groundAt(x, z, 0) + 1.7, z);
    solids(tmp, R, tmp.y - 1.7);
    return Math.hypot(tmp.x - x, tmp.z - z) < 0.03;
  };
  const pick = (gen, fallback) => { for (let i = 0; i < 25; i++) { const p = gen(); if (free(p.x, p.z)) return p; } return fallback; };
  const nearHome = () => pick(() => W(rnd(11.5, 21), rnd(-12, 12)), W(12.5, 0));
  const farAway = () => pick(() => {
    const a = rnd(0, Math.PI * 2), r = Math.sqrt(Math.random()) * 92, x = Math.cos(a) * r, z = Math.sin(a) * r;
    return forbidden(x, z) || AVOID.some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar) ? { x: NaN, z: NaN } : { x, z };
  }, W(30, 0));
  const homeDist = (w) => Math.hypot(w.x - F.x, w.z - F.z);

  const old = Array.isArray(saved?.penguins) ? saved.penguins : [];
  const walkers = [];
  for (let i = 0; i < WANDERERS; i++) {
    const w = make(), s = old[i];
    const ok = s && [s.x, s.z, s.ry].every(Number.isFinite) && Math.hypot(s.x, s.z) < 105;
    const p = ok ? s : i < 2 ? W(...INSIDE[i * 2 + 1]) : nearHome();
    walkers.push(Object.assign(w, {
      x: p.x, z: p.z, ry: ok ? s.ry : rnd(0, 6), path: [], wait: rnd(0.5, 5), speed: rnd(0.85, 1.15),
      trips: ok && Number.isFinite(s.trips) ? s.trips : 0, linger: ok && Number.isFinite(s.linger) ? s.linger : 1 + i % 4,
      side: 1, detour: 0, turn: 0, legT: 0, legMax: 0, lost: 0, slide: 0, tilt: 0,
    }));
  }

  // Getting in or out always goes through the doorway.
  function route(w, to) {
    const a = indoors(w.x, w.z), b = indoors(to.x, to.z), j = rnd(-0.6, 0.6);
    const gate = [W(5.6, j), W(8.3, j), W(12, j)];
    w.path = a === b ? [to] : a ? [...gate, to] : [...gate.reverse(), to];
    w.legT = 0; w.legMax = 0;
  }
  function plan(w) {
    if (w.trips > 0) { w.trips--; route(w, farAway()); return; }
    if (homeDist(w) > 28) { w.linger = 2 + Math.floor(rnd(0, 4)); route(w, W(rnd(12, 14), rnd(-1.5, 1.5))); return; }
    if (w.linger > 0) {
      w.linger--;
      route(w, Math.random() < 0.45 ? W(...INSIDE[Math.floor(Math.random() * INSIDE.length)]) : nearHome());
      return;
    }
    w.trips = 1 + Math.floor(rnd(0, 3));
    w.trips--; route(w, farAway());
  }
  const all = [...walkers.slice(0, 6), ...cooks, sitter, ...wakers, ...walkers.slice(6)]; // later additions go last: saves go by position
  const others = () => all.filter((w) => !w.dead && (w.up || !w.bed));

  // One step toward the next stop, feeling its way round anything in the way. Returns whether it is moving.
  function walk(w, dt, player) {
    const q = w.path[0], dx = q.x - w.x, dz = q.z - w.z, d = Math.hypot(dx, dz);
    if (!w.legMax) { w.legT = 0; w.legMax = d / w.speed * 2.2 + 12; }
    w.legT += dt;
    if (d < 0.35) { w.path.shift(); w.legMax = 0; w.detour = 0; w.turn = 0; w.lost = 0; return true; }
    if (w.legT > w.legMax) { // can't get there
      w.path = []; w.legMax = 0; w.wait = 1; w.slide = 0;
      if (++w.lost > 3 && homeDist(w) > 28 && Math.hypot(player.x - w.x, player.z - w.z) > 45) {
        const h = W(12.5, 0); // hopelessly stuck and out of sight: back to the front door
        if (Math.hypot(player.x - h.x, player.z - h.z) > 45) { w.x = h.x; w.z = h.z; w.lost = 0; }
      }
      return false;
    }
    if (w.detour > 0) { w.detour -= dt; if (w.detour <= 0) w.turn = 0; }
    const dir = Math.atan2(dx, dz) + w.side * w.turn, st = Math.min((w.angry ? (w.slide > 0 ? 4.6 : CHASE * w.voice) : w.slide > 0 ? 3.4 : w.speed) * dt, d);
    const ox = w.x, oz = w.z;
    // Sweep fast slides in short pieces so a penguin cannot skip through a thin
    // wall, fence, present, or piece of furniture between two frames.
    const pieces = Math.max(1, Math.ceil(st / 0.14)), piece = st / pieces;
    tmp.set(ox, w.y + 1.7, oz);
    const rest = others();
    for (let n = 0; n < pieces; n++) {
      tmp.x += Math.sin(dir) * piece; tmp.z += Math.cos(dir) * piece;
      solids(tmp, R, w.y);
      for (const o of rest) {
        if (o === w) continue;
        const ex = tmp.x - o.x, ez = tmp.z - o.z, e = Math.hypot(ex, ez), min = R * 2;
        if (e < min && e > 1e-4) { tmp.x = o.x + ex / e * min; tmp.z = o.z + ez / e * min; }
      }
      { // step round the player
        const ex = tmp.x - player.x, ez = tmp.z - player.z, e = Math.hypot(ex, ez), min = R + 0.4;
        if (e < min && e > 1e-4 && Math.abs(player.y - 1.7 - w.y) < 1.5) { tmp.x = player.x + ex / e * min; tmp.z = player.z + ez / e * min; }
      }
      solids(tmp, R, w.y); // separation must not push it through the solid again
      const far = Math.hypot(tmp.x, tmp.z), lim = ROOM.radiusAt(w.y + 1.5) - 0.8;
      if (far > lim) { tmp.x *= lim / far; tmp.z *= lim / far; }
    }
    const made = (tmp.x - ox) * Math.sin(dir) + (tmp.z - oz) * Math.cos(dir);
    if (made < st * 0.5) { // blocked: turn further away until there's a way past, and keep to it a moment
      if (w.detour <= 0) w.side = Math.random() < 0.5 ? -1 : 1;
      w.turn = w.turn > 2.6 ? 0.5 : w.turn + 2.5 * dt + 0.05;
      w.detour = rnd(0.8, 1.8); w.slide = 0;
    }
    w.x = tmp.x; w.z = tmp.z;
    if (mobStalled(w, ox, oz, st, dt)) {
      // A full about-face gets a penguin out of corners that incremental
      // obstacle steering cannot escape. It will curve back to its route later.
      w.side = Math.random() < 0.5 ? -1 : 1;
      w.turn = Math.PI;
      w.detour = rnd(1.5, 2.3);
      w.slide = 0;
      w.legT = 0;
      w.legMax = 0;
    }
    w.ry = angTo(w.ry, dir, Math.min(1, dt * 6));
    return true;
  }

  // Waddling, belly-sliding and standing about.
  function pose(w, dt, walking) {
    const [L, Rr] = w.wings, [LF, RF] = w.feet;
    w.phase += dt;
    const sliding = w.slide > 0;
    w.tilt = (w.tilt || 0) + ((sliding ? 1 : 0) - (w.tilt || 0)) * Math.min(1, dt * 7);
    const ph = w.phase * 9 * (w.speed || 1), t = w.phase, go = walking && !sliding;
    w.root.position.set(w.x, w.y + w.tilt * 0.4, w.z);
    w.root.rotation.set(w.tilt * 1.42, w.ry + (go ? Math.sin(ph) * 0.1 : 0), 0);
    const k = Math.min(1, dt * 10), to = (o, key, v) => { o[key] += (v - o[key]) * k; };
    to(w.body.rotation, 'z', go ? Math.sin(ph) * 0.17 : sliding ? Math.sin(t * 5) * 0.08 : Math.sin(t * 0.9) * 0.03);
    LF.position.y = 0.005 + (go ? Math.max(0, Math.sin(ph)) * 0.07 : 0); RF.position.y = 0.005 + (go ? Math.max(0, -Math.sin(ph)) * 0.07 : 0);
    LF.position.z = 0.02 + (go ? Math.cos(ph) * 0.08 : 0); RF.position.z = 0.02 - (go ? Math.cos(ph) * 0.08 : 0);
    // Standing still: look about, and now and then a quick flap or a bow to preen.
    const flap = !walking && Math.sin(t * 0.7) > 0.93, preen = !walking && Math.sin(t * 0.43 + 2) > 0.9;
    to(w.body.rotation, 'y', walking ? 0 : Math.sin(t * 0.55) * 0.35);
    to(w.body.rotation, 'x', preen ? 0.3 : go ? 0.06 : 0);
    const out = sliding ? 0.9 : flap ? 0.7 + Math.sin(t * 26) * 0.5 : go ? 0.3 + Math.sin(ph * 2) * 0.08 : 0;
    to(L.rotation, 'z', L.userData.z0 - out); to(Rr.rotation, 'z', Rr.userData.z0 + out);
    to(L.rotation, 'x', 0); to(Rr.rotation, 'x', 0);
  }
  function work(c, dt, job) {
    pose(c, dt, false);
    const [L, Rr] = c.wings, t = c.phase, b = c.body.rotation;
    b.y = 0; b.x = 0.08;
    if (job === 'stir') { Rr.rotation.x = -1.35 + Math.sin(t * 5) * 0.2; Rr.rotation.z = Rr.userData.z0 + Math.cos(t * 5) * 0.2; b.z = Math.sin(t * 2.5) * 0.04; }
    else if (job === 'wash') { L.rotation.x = -1.2 + Math.sin(t * 9) * 0.25; Rr.rotation.x = -1.2 - Math.sin(t * 9) * 0.25; b.z = Math.sin(t * 4.5) * 0.04; }
    else if (job === 'chop') { L.rotation.x = -1.1; Rr.rotation.x = -1.3 - Math.abs(Math.sin(t * 7)) * 0.5; }
    else { Rr.rotation.x = -1.5; b.x = -0.05; b.y = Math.sin(t * 0.8) * 0.3; } // rummaging at the fridge
  }

  // ---- Fighting ----
  let onAttack = () => {}, attackWait = 0, angryVoice = 0, chatWait = rnd(2, 5);
  const distTo = (w, p) => Math.hypot(p.x - w.x, p.z - w.z);
  function alarm(x, z) {
    for (const w of all) {
      if (w.dead || w.angry || Math.hypot(w.x - x, w.z - z) > ALARM_R) continue;
      getUp(w);
      w.angry = true; w.path = []; w.slide = 0; w.detour = 0; w.turn = 0; w.peckWait = rnd(0.3, 0.9);
    }
  }
  function calmOne(w) { w.angry = false; w.path = []; w.legMax = 0; w.slide = 0; w.detour = 0; w.turn = 0; w.peck = 0; w.lost = 0; w.hp = HP; w.wait = rnd(0.8, 2.5); }
  const calm = () => { for (const w of all) if (w.angry) calmOne(w); };
  // In the hall, in the doorway, or outside: chasing between them goes through the door.
  const part = (x, z) => { const [u, t] = localOf(x, z); return Math.abs(t) < 1.4 && u > 5.2 && u < 11.5 ? 1 : indoors(x, z) ? 0 : 2; };
  function chaseTo(w, p) {
    const a = part(w.x, w.z), b = part(p.x, p.z);
    if (a === b) return p;
    if (a === 0) return W(5.8, 0);
    if (a === 1) return b === 0 ? W(4.6, 0) : W(12.5, 0);
    return Math.abs(localOf(w.x, w.z)[1]) > 1 ? W(12.6, 0) : W(10.5, 0);
  }
  // Hopping down from the bench or bed.
  function hop(w, dt) {
    if (w.hop >= 1) return;
    w.hop = Math.min(1, w.hop + dt / 0.4);
    const p = w.root.position, k = w.hop, [x, y, z] = w.from;
    p.set(x + (p.x - x) * k, y + (p.y - y) * k + Math.sin(k * Math.PI) * 0.4, z + (p.z - z) * k);
  }
  function fight(w, dt, player) {
    const d = distTo(w, player);
    if (d > GIVE_UP) { calmOne(w); return; }
    let walking = false;
    w.peckWait -= dt; w.peck = Math.max(0, w.peck - dt);
    if (w.kick > 0) {
      w.kick -= dt;
      const distance = dt * 6, pieces = Math.max(1, Math.ceil(distance / 0.14)), piece = distance / pieces;
      tmp.set(w.x, w.y + 1.7, w.z);
      for (let n = 0; n < pieces; n++) {
        tmp.x += w.kx * piece; tmp.z += w.kz * piece;
        solids(tmp, R, w.y);
      }
      w.x = tmp.x; w.z = tmp.z;
    } else if (d < 1.1 && Math.abs(player.y - 1.7 - w.y) < 1.4) {
      w.slide = 0; w.detour = 0; w.turn = 0;
      w.ry = angTo(w.ry, Math.atan2(player.x - w.x, player.z - w.z), Math.min(1, dt * 10));
      if (w.peckWait <= 0 && attackWait <= 0) {
        w.peckWait = rnd(1, 1.5); attackWait = 0.4; w.peck = 0.35;
        playWenk('angry', d, w.voice, w); onAttack(9, w.root);
      }
    } else {
      const to = chaseTo(w, player);
      w.path = [{ x: to.x, z: to.z }]; w.legT = 0; w.legMax = 9;
      w.slide = to === player && d > 8 && w.detour <= 0 ? 0.2 : 0; // belly-slide to close a long gap
      walking = walk(w, dt, player);
    }
    w.y += (groundAt(w.x, w.z, w.y) - w.y) * Math.min(1, dt * 12);
    w.phase += dt * 0.7;
    pose(w, dt, walking);
    if (w.slide <= 0) { // leaning in, flippers thrashing, and a lunge of the beak with each peck
      const jab = Math.sin(w.peck / 0.35 * Math.PI);
      w.body.rotation.x = 0.16 + jab * 0.6;
      w.root.position.x += Math.sin(w.ry) * jab * 0.22; w.root.position.z += Math.cos(w.ry) * jab * 0.22;
      w.wings.forEach((k, i) => { k.rotation.z = k.userData.z0 + (i ? 1 : -1) * (0.85 + Math.sin(w.phase * 14) * 0.45); });
    }
    hop(w, dt);
  }
  // Wanderers often turn up out in the snow a little way from the player instead of back home.
  const nearPlayer = (player) => pick(() => {
    const a = rnd(0, Math.PI * 2), r = rnd(26, 42), x = player.x + Math.cos(a) * r, z = player.z + Math.sin(a) * r;
    return Math.hypot(x, z) > 92 || forbidden(x, z) || AVOID.some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar) ? { x: NaN, z: NaN } : { x, z };
  }, nearHome());
  function respawn(w, player) {
    const p = w.rest ?? (cooks.includes(w) ? W(...KITCHEN[w.spot]) : Math.random() < 0.65 ? nearPlayer(player) : nearHome());
    if (Math.hypot(player.x - p.x, player.z - p.z) < 9) { w.dead = RESPAWN - 2; return; } // not right in front of them
    calmOne(w); w.dead = 0; w.kick = 0; w.hop = 1; w.tilt = 0; w.root.visible = true;
    if (w.rest) { settle(w); return; }
    w.x = p.x; w.z = p.z; w.y = groundAt(p.x, p.z, 0);
    w.root.rotation.set(0, w.ry, 0);
  }
  function fallen(w, dt, player) { // topples onto its back, then sinks into the snow
    w.dead += w.dead < 2.5 ? dt : dt * (1 + 0.25 * (all.filter((o) => o.dead).length - 1));
    if (w.dead > RESPAWN) { respawn(w, player); return; }
    w.root.visible = w.dead < 2.5;
    if (!w.root.visible) return;
    const fall = Math.min(1, w.dead / 0.4), sink = THREE.MathUtils.clamp((w.dead - 1) / 1.4, 0, 1);
    w.root.position.set(w.x, w.y + fall * 0.38 - sink * 1.1, w.z);
    applyDeathPose(w.root, w, fall);
    hop(w, dt);
  }
  // Back to the bench or bed once things have calmed down.
  function goBack(w, dt, player) {
    let walking = false;
    if (w.path.length) {
      walking = walk(w, dt, player);
      if (!w.path.length && Math.hypot(w.x - w.rest.spot.x, w.z - w.rest.spot.z) < 0.6) { settle(w); return; }
    } else if ((w.wait -= dt) <= 0) { route(w, w.rest.spot); w.wait = 1; }
    w.y += (groundAt(w.x, w.z, w.y) - w.y) * Math.min(1, dt * 12);
    pose(w, dt, walking);
    hop(w, dt);
  }
  function restoreFight(list) {
    if (!Array.isArray(list)) return;
    all.forEach((w, i) => {
      const s = list[i];
      if (!s || ![s.x, s.z, s.ry].every(Number.isFinite)) return;
      w.hp = Number.isFinite(s.hp) && s.hp > 0 ? Math.min(HP, s.hp) : HP;
      w.dead = s.dead > 0 ? Math.max(3, Math.min(RESPAWN, s.dead)) : 0;
      if (w.dead) {
        w.fallX = Number.isFinite(s.fallX) ? s.fallX : -Math.PI / 2;
        w.fallZ = Number.isFinite(s.fallZ) ? s.fallZ : 0;
        w.fallYaw = Number.isFinite(s.fallYaw) ? s.fallYaw : s.ry;
        w.fallTwist = Number.isFinite(s.fallTwist) ? s.fallTwist : 0;
      }
      w.angry = !w.dead && s.angry === true;
      w.root.visible = !w.dead && (w.up || !w.bed);
      if (w.rest) { if (s.up === true || w.dead) getUp(w); else { if (w.up) settle(w); return; } w.hop = 1; w.root.visible = !w.dead; }
      if (cooks.includes(w) && !w.angry && indoors(s.x, s.z)) return; // already at work
      w.x = s.x; w.z = s.z; w.ry = s.ry; w.y = groundAt(s.x, s.z, 0); w.path = []; w.legMax = 0; w.slide = 0;
    });
  }
  restoreFight(saved?.penguinFight);

  let tick = 0;
  return {
    setOnAttack(fn) { onAttack = fn; },
    alarm, calm,
    confine(fn) { all.forEach(fn); },
    // A hit along the ray. Three punches knock one down; everyone nearby takes it personally.
    punch(ray, damage, maxT) {
      let best = null, bestT = maxT;
      for (const w of all) {
        if (w.dead || passed(w)) continue;
        const lying = w.bed && !w.up;
        tmp.set(w.x, w.y + (lying ? 0.1 : 0.62), w.z).sub(ray.origin);
        const t = tmp.dot(ray.direction);
        if (t < 0 || t > bestT) continue;
        tmp.addScaledVector(ray.direction, -t);
        if (Math.hypot(tmp.x, tmp.z) < (lying ? 0.7 : 0.5) && Math.abs(tmp.y) < (lying ? 0.5 : 0.75)) { best = w; bestT = t; }
      }
      if (!best) return null;
      alarm(best.x, best.z);
      struck(best);
      best.hp -= damage;
      const len = Math.hypot(ray.direction.x, ray.direction.z) || 1;
      best.kx = ray.direction.x / len; best.kz = ray.direction.z / len; best.kick = 0.22;
      const killed = best.hp <= 0;
      if (killed) { best.dead = 0.001; best.angry = false; best.path = []; best.slide = 0; chooseDeathPose(best, best.ry, 'upright'); }
      playWenk(killed ? 'die' : 'hurt', bestT, best.voice, best);
      angryVoice = 0.35;
      return { killed, x: best.x, y: best.y, z: best.z };
    },
    restore(s) { restoreFight(s?.penguinFight); },
    // Solid to the player.
    pushOut(p, radius, feetY) {
      for (const w of others()) {
        if (feetY > w.y + 1.25 || feetY + 1.7 < w.y) continue;
        const dx = p.x - w.x, dz = p.z - w.z, d = Math.hypot(dx, dz), min = R + radius;
        if (d >= min) continue;
        const seated = !w.up && (w === sitter || wakers.includes(w));
        if (d > 1e-4) shoulder(p, w, dx / d, dz / d, min - d, seated ? STAY(w) : { feet: w.y }); else p.z = w.z + min;
      }
    },
    save: () => ({ penguins: walkers.map((w) => ({ x: w.x, z: w.z, ry: w.ry, trips: w.trips, linger: w.linger })),
      penguinFight: all.map((w) => ({ x: +w.x.toFixed(2), z: +w.z.toFixed(2), ry: +w.ry.toFixed(2), up: w.up, hp: w.hp, angry: w.angry, dead: +w.dead.toFixed(1),
        fallX: w.fallX, fallZ: w.fallZ, fallYaw: w.fallYaw, fallTwist: w.fallTwist })) }),
    update(dt, player, active) {
      if (!active) { calm(); return; }
      tick++;
      attackWait -= dt; angryVoice -= dt; chatWait -= dt;
      for (const w of all) if (w.dead) fallen(w, dt, player); else if (w.angry) fight(w, dt * slowOf(w), player);
      if (angryVoice <= 0) {
        const mad = all.filter((w) => w.angry && distTo(w, player) < 20);
        if (mad.length) { const w = mad[Math.floor(Math.random() * mad.length)]; playWenk('angry', distTo(w, player), w.voice, w); }
        angryVoice = rnd(0.7, 1.5);
      }
      if (chatWait <= 0) { // the odd wenk while going about their day
        const near = all.filter((w) => !w.angry && !w.dead && (w.up || !w.bed) && distTo(w, player) < 18);
        if (near.length) { const w = near[Math.floor(Math.random() * near.length)]; playWenk('chat', distTo(w, player), w.voice, w); }
        chatWait = rnd(2.5, 7);
      }
      walkers.forEach((w, i) => {
        if (w.dead || w.angry) return;
        // Far-off ones are stepped every few frames.
        const dist = Math.hypot(player.x - w.x, player.z - w.z);
        w.owed = (w.owed || 0) + dt;
        if (dist > 25 && (tick + i) % (dist > 45 ? 4 : 2)) return;
        const step = Math.min(w.owed, 0.25); w.owed = 0;
        let walking = false;
        if (w.path.length) {
          walking = walk(w, step, player);
          if (w.slide > 0) w.slide -= step;
          else if (walking && w.path.length === 1 && homeDist(w) > 24 && !w.detour && Math.random() < step * 0.07
            && Math.hypot(w.path[0].x - w.x, w.path[0].z - w.z) > 10) w.slide = rnd(1.8, 4);
          if (!w.path.length) { w.slide = 0; w.wait = rnd(2, 7); }
        } else if ((w.wait -= step) <= 0) { plan(w); w.wait = 1; }
        w.y += (groundAt(w.x, w.z, w.y) - w.y) * Math.min(1, step * 12);
        pose(w, step, walking);
      });
      for (const w of [sitter, ...wakers]) if (w.up && !w.angry && !w.dead) goBack(w, dt, player);
      // Everyone else is at the fortress: leave them be when the player is a long way off.
      const farOff = Math.hypot(player.x - F.x, player.z - F.z) > 60;
      for (const c of cooks) {
        if (c.dead || c.angry || (farOff && homeDist(c) < 12)) continue;
        let walking = false;
        if (c.path.length) {
          walking = walk(c, dt, player);
          if (!c.path.length) c.wait = rnd(7, 16);
        } else if ((c.wait -= dt) <= 0) {
          const opts = KITCHEN.map((_, i) => i).filter((i) => !cooks.some((o) => o.spot === i));
          c.spot = opts[Math.floor(Math.random() * opts.length)];
          const [u, t] = KITCHEN[c.spot];
          route(c, W(u, t - 1.0)); c.path.push(W(u, t)); c.wait = 8;
        }
        c.y = groundAt(c.x, c.z, c.y);
        const [su, st] = KITCHEN[c.spot], s = W(su, st);
        if (walking || c.path.length || Math.hypot(s.x - c.x, s.z - c.z) > 0.6) pose(c, dt, walking);
        else { c.ry = angTo(c.ry, FACE_T, Math.min(1, dt * 6)); work(c, dt, KITCHEN[c.spot][2]); }
      }
      bedroom.visible = !farOff;
      if (farOff) return;
      if (!sitter.up) { // On the bench: swinging feet, looking round, a little flap now and then.
        const s = sitter, t = (s.phase += dt);
        s.feet.forEach((f, i) => { f.rotation.x = 0.35 + Math.sin(t * 3 + i * Math.PI) * 0.4; });
        s.body.rotation.y = Math.sin(t * 0.5) * 0.45; s.body.rotation.z = Math.sin(t * 1.5) * 0.04;
        const flap = Math.sin(t * 0.6) > 0.94 ? 0.6 + Math.sin(t * 24) * 0.4 : 0;
        s.wings.forEach((w, i) => { w.rotation.z += (w.userData.z0 + (i ? 1 : -1) * flap - w.rotation.z) * Math.min(1, dt * 12); });
      }
      for (const s of sleepers) {
        if (!s.root.visible) continue;
        s.phase += dt;
        const breath = Math.sin(s.phase * 1.6);
        s.quilt.scale.z = 0.5 + breath * 0.025; s.body.scale.z = 1 + breath * 0.03;
        for (const z of s.zs) {
          const k = (s.phase * 0.28 + z.userData.k / 3) % 1;
          z.position.set(s.hx + Math.sin(k * 7 + z.userData.k) * 0.12, s.hy + k * 1.1, s.hz + k * 0.25);
          z.scale.setScalar(0.1 + k * 0.16); z.material.opacity = Math.min(1, k * 5) * (1 - k);
        }
      }
    },
  };
}
