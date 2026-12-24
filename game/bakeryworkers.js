import { ahead } from './ahead.js';
import { struck, slowOf, passed } from './slow.js';
import * as THREE from 'three';
import { playDeathCry, playMurmur, playGrumble } from './sound.js';
import { BAKERY } from './bakery.js';
import { elfLooks, rayHitsElf, elfYell } from './elves.js';
import { makeGnome } from './gnomecrowd.js';
import { mobStalled, separateMobs, shoulder, STAY } from './mobnav.js';
import { chooseDeathPose, applyDeathPose } from './deathpose.js';
import { stagger, reelStep, applyLean, softArms } from './stagger.js';

// Bakery life: elves and gnomes busy at the cookie lines and the ingredient room (never the back storage
// room), plus Cookie Joe's 6 marshmallows hidden around the storage shelves. Once Joe has told you about
// them you can take them, and every pickup brings elves and gnomes charging in through the storage door.
// Everything here works in bakery-local coordinates (the bakery isn't rotated, floor at y = 0).

const rnd = (a, b) => a + Math.random() * (b - a);
const angTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

// The open walkway down the middle of the hall, through the doorway and into the ingredient room.
const AISLE = [[-10.5, 0], [-7, 0], [-3, 0], [1, 0], [3.8, 0], [5, 0], [7.6, 0], [9.5, 0]];
// Work spots: [x, z, facing, aisle node].
const STATIONS = [
  [-7, 3.8, 0, 1], [-3, 3.8, 0, 2], [1, 3.8, 0, 3], [3.2, 3.5, 0, 4],
  [-7, -3.8, Math.PI, 1], [-3, -3.8, Math.PI, 2], [0.5, -3.8, Math.PI, 3],
  [7.6, 5.6, 0.78, 6], [10.1, -1.5, Math.PI / 2, 7], [10.1, 1.6, Math.PI / 2, 7], [9.8, -6.7, Math.PI, 7],
  [-10.3, 3.2, -0.6, 0],
];
// Elves and gnomes here are drawn this much bigger than their usual size.
const BIG = 1.45;
const SPAWN = [10.3, 5.9], DOOR_IN = [[11.4, 5.9], [12.8, 5.95]];

// Body parts for either kind of worker, so one animation drives both.
function makeWorker(kind, k) {
  if (kind === 'elf') {
    const looks = elfLooks();
    const g = looks[k % looks.length].clone();
    g.rotation.order = 'YXZ';
    const body = g.children.find((c) => c.type === 'Group');
    const arms = body.children.filter((c) => c.userData.idlePart === 'arm').sort((p, q) => p.position.x - q.position.x);
    const legs = g.children.filter((c) => c.userData.idlePart === 'leg').sort((p, q) => p.position.x - q.position.x);
    for (const a of arms) a.userData.baseZ = a.rotation.z;
    g.scale.setScalar((0.95 + Math.random() * 0.1) * BIG);
    return { kind, g, arms, legs, k: g.scale.x };
  }
  const gn = makeGnome(k);
  gn.root.rotation.order = 'YXZ';
  gn.root.scale.multiplyScalar(BIG);
  for (const a of gn.arms) a.userData.baseZ = a.rotation.z;
  return { kind, g: gn.root, arms: gn.arms, legs: gn.legs, k: 0.85 * BIG };
}

function mallowGeo() {
  const g = new THREE.CylinderGeometry(0.11, 0.11, 0.17, 16, 3);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z);
    // Puffy: rounded rim and a soft lumpy side.
    const puff = 1 + Math.sin(Math.atan2(z, x) * 3 + y * 9) * 0.04;
    const squash = Math.abs(y) > 0.08 && r > 0.07 ? 0.88 : 1;
    p.setXYZ(i, x * puff * squash, y, z * puff * squash);
  }
  g.computeVertexNormals();
  return g.translate(0, 0.085, 0);
}

function mallowIcon(big = false) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.lineJoin = 'round';
  if (big) { g.translate(32, 32); g.scale(1.55, 1.4); g.translate(-32, -32); }
  g.lineWidth = big ? 3.4 : 5;
  g.strokeStyle = '#211914';
  g.fillStyle = '#f5eee4';
  g.beginPath();
  g.moveTo(17, 18); g.quadraticCurveTo(32, 10, 47, 18);
  g.lineTo(47, 45); g.quadraticCurveTo(32, 54, 17, 45); g.closePath();
  g.stroke(); g.fill();
  g.fillStyle = 'rgba(255,255,255,.85)';
  g.beginPath(); g.ellipse(26, 23, 6, 4, -0.35, 0, Math.PI * 2); g.fill();
  return c.toDataURL();
}

export function createBakeryWorkers(scene, bakery, saved, hurt, hud, onJoeCall = () => {}, onMerge = () => {}) {
  const MALLOWS = bakery.mallowSpots;
  const st = saved?.bakeryMallows;
  const taken = MALLOWS.map((_, i) => Array.isArray(st?.taken) && st.taken[i] === true);
  let unlocked = st?.unlocked === true;
  const root = new THREE.Group(); root.position.set(BAKERY.x, 0, BAKERY.z); root.userData.upTo = 60; scene.add(root);

  // ----- Marshmallows -----
  const mGeo = mallowGeo();
  // A slight warm glow so the marshmallows stand out a little in the dim storeroom.
  const mMat = new THREE.MeshStandardMaterial({ color: 0xe8dfd2, roughness: 0.95, emissive: 0xffe6c8, emissiveIntensity: 0.28 });
  const inkMat = new THREE.MeshBasicMaterial({ color: 0x17120f, side: THREE.BackSide });
  const inkGeo = mGeo.clone().scale(1.12, 1.08, 1.12).translate(0, -0.006, 0);
  const mallows = MALLOWS.map(([x, y, z], i) => {
    const m = new THREE.Mesh(mGeo, mMat);
    m.position.set(x, y, z); m.rotation.y = i * 1.7;
    if (i % 3 === 1) { m.rotation.z = Math.PI / 2; m.position.y += 0.03; } // a few lying on their side
    m.add(new THREE.Mesh(inkGeo, inkMat));
    m.visible = !taken[i];
    root.add(m);
    return m;
  });
  const count = () => taken.filter(Boolean).length;
  let thrown = Number.isInteger(st?.thrown) ? Math.max(0, st.thrown) : 0; // found, but thrown on the ground since
  const icon = mallowIcon(), held = () => (merged ? 0 : Math.max(0, count() - thrown));
  // With all six in the bag they squash together into one big marshmallow, which is an item of its own.
  let merged = st?.merged === true, bigHas = merged && st?.bigHas !== false;
  const bigIcon = mallowIcon(true);
  const renderInventory = () => { hud.setBagItem('Marshmallow', icon, held()); hud.setBagItem('Big Marshmallow', bigIcon, bigHas ? 1 : 0); };
  function merge(show) {
    if (merged || held() < MALLOWS.length) return;
    merged = bigHas = true; thrown = 0;
    if (!show) return;
    hud.setBagItem('Marshmallow', icon, 0);
    hud.setBagItemInOpenSlot('Big Marshmallow', bigIcon, 1);
    hud.holdBag('Big Marshmallow');
    onMerge();
  }
  merge(false);
  renderInventory();

  // Counter shown while you're hunting for them.
  const counter = document.createElement('div');
  counter.style.cssText = `position:fixed;left:50%;top:18px;transform:translateX(-50%);padding:6px 16px;display:none;
    background:rgba(250,252,255,.92);color:#1c2633;border:3px solid #1c2633;border-radius:12px;font:bold 18px "Trebuchet MS",sans-serif;
    pointer-events:none;z-index:9`;
  document.body.append(counter);
  // Only while the game is actually running in that room: hide it whenever updates stop (dying, other screens).
  let counterSeen = 0;
  const counterWatch = () => { if (performance.now() - counterSeen > 250) counter.style.display = 'none'; requestAnimationFrame(counterWatch); };
  requestAnimationFrame(counterWatch);

  // Cookie Joe calls out from his hiding place when you come into the storage room, until you've found him.
  let joeFound = st?.joeFound === true, wasInStore = false;
  let joeCalled = !!st && st.joeCalled !== false; // he only ever calls once (saves from before this was kept have heard it)
  const call = document.createElement('div');
  call.textContent = '“Hey! Over here!”';
  call.style.cssText = `position:fixed;left:50%;top:30%;transform:translateX(-50%);opacity:0;color:#fff;
    font:italic bold 34px "Trebuchet MS",sans-serif;text-shadow:0 0 6px #000,0 2px 3px #000,0 0 14px #000;white-space:nowrap;pointer-events:none;z-index:9`;
  document.body.append(call);
  function joeCalls() {
    joeCalled = true;
    // First let the entrance animation look back and close the door. Joe only calls once it is shut.
    onJoeCall(5.7);
    setTimeout(() => {
      // Give the subtitle the same audible, wordless voice used by the snowmen.
      // The lower pitch makes the large cookie sound distinct without becoming real speech.
      [0, 150, 320, 570, 760].forEach((delay, i) => setTimeout(() => playMurmur(165 + (i % 2) * 16), delay));
      call.animate([
        { opacity: 0, transform: 'translate(-50%, 14px) scale(.9)' },
        { opacity: 1, transform: 'translate(-50%, 0) scale(1)', offset: 0.08 },
        { opacity: 1, transform: 'translate(-50%, 0) scale(1)', offset: 0.85 },
        { opacity: 0, transform: 'translate(-50%, -8px) scale(1)' },
      ], { duration: 4500, easing: 'ease-out' });
    }, 1100);
  }

  // ----- Workers busy in the hall and ingredient room -----
  let built = false, time = 0;
  const workers = [], taken0 = new Set();
  function build() {
    built = true;
    const kinds = ['elf', 'gnome', 'elf', 'gnome', 'elf', 'gnome', 'elf'];
    kinds.forEach((kind, i) => {
      let s; do s = Math.floor(Math.random() * STATIONS.length); while (taken0.has(s));
      taken0.add(s);
      addWorker(kind, i * 3 + 1, s, STATIONS[s][0], STATIONS[s][1], STATIONS[s][2]);
    });
    setMad(madLeft);
  }
  ahead(() => { if (!built) { root.visible = false; build(); } });
  ahead(() => { if (!blocked) buildGrid(); });
  function addWorker(kind, look, s, x, z, ry) {
    const w = makeWorker(kind, look);
    Object.assign(w, { look, s, x, y: 0, z, ry, path: [], wait: rnd(2, 9),
      l: rnd(-0.5, 0.5), speed: rnd(1.0, 1.35), phase: rnd(0, 6), job: Math.floor(Math.random() * 3),
      hp: kind === 'elf' ? 50 : 40, hurtT: 0, dead: -1, cool: 0.6, lunge: 0, angry: false, mad: false, home: null });
    root.add(w.g);
    workers.push(w);
    return w;
  }
  // Knocked-out workers are replaced after a while: someone new walks in from the storage room to take over.
  const refills = [];
  function calmWorker(w) {
    if (!w.angry) return;
    w.angry = false; w.path = []; w.hurtT = 0; w.lunge = 0;
    w.y = 0; w.upper = false; w.climbing = false; w.down = false; w.ladder = null; w.hopA = null; w.ghost = false; w.backT = 0;
    goHome(w);
  }
  // Did this baker see what happened to f? Close by they always notice; further off they have to be facing that way,
  // with no wall, machine or shut storage door in between.
  function saw(w, f) {
    const dx = f.x - w.x, dz = f.z - w.z, d = Math.hypot(dx, dz);
    if (d > 16) return false;
    if (inBack(w.x) !== inBack(f.x) && !bakery.doorOpen) return false;
    const crosses = ([x0, z0, x1, z1]) => {
      let a = 0, b = 1;
      for (const [o, v, lo, hi] of [[w.x, dx, x0, x1], [w.z, dz, z0, z1]]) {
        if (Math.abs(v) < 1e-6) { if (o < lo || o > hi) return false; continue; }
        const t0 = (lo - o) / v, t1 = (hi - o) / v;
        a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1));
      }
      return a < b && a > 0 && b < 1; // a box one of them is standing in or on doesn't hide them
    };
    if (d < 3 && inBack(w.x) === inBack(f.x)) return true;
    return (Math.sin(w.ry) * dx + Math.cos(w.ry) * dz) / (d || 1) > -0.2 && !bakery.solids.some(crosses);
  }
  function enrage(w) {
    if (w.dead >= 0 || w.angry) return;
    w.angry = true; w.path = []; w.home = null; w.cool = rnd(0.4, 1); fieldT = 0;
  }
  // ----- Out in the snow after the player -----
  // Once hit (or robbed) the bakers who saw it (w.mad) stay mad until the player dies: leaving only brings them out
  // of the front door. Whoever takes over from them later has no grudge, unless they turn up during the marshmallow hunt.
  const DOOR = [-12.3, 0], FRONT = [-13.8, 0], FEW = 4;
  let madLeft = Number.isInteger(st?.mad) ? st.mad : 0, pending = Array.isArray(st?.chasers) ? st.chasers : []; // pending: saved ones still to be put back
  const chasers = [];
  // How many of the bakers hold a grudge is what's saved; hand it out to that many of them.
  function setMad(n) { madLeft = n; workers.forEach((w, i) => { w.mad = i < n; if (!w.mad) calmWorker(w); }); }
  let world = { push: null, finder: null, ground: () => 0 };
  const out3 = { x: 0, y: 0, z: 0 };
  function keepOutside(f) {
    out3.x = f.x + BAKERY.x; out3.z = f.z + BAKERY.z; out3.y = f.y;
    if (world.push) world.push(out3, 0.35, f.y); else bakery.pushOut(out3, 0.35, f.y);
    const far = Math.hypot(out3.x, out3.z); if (far > 101) { out3.x *= 101 / far; out3.z *= 101 / far; }
    f.x = out3.x - BAKERY.x; f.z = out3.z - BAKERY.z;
  }
  function clearChasers() { for (const f of chasers) root.remove(f.g); chasers.length = 0; pending = []; }
  function putBackChasers() {
    for (const c of pending.slice(0, 14)) {
      if (!Number.isFinite(c?.x) || !Number.isFinite(c?.z)) continue;
      const kind = c.kind === 'gnome' ? 'gnome' : 'elf', look = Number.isInteger(c.look) && c.look >= 0 ? c.look : 1, w = makeWorker(kind, look);
      Object.assign(w, { look, x: c.x, y: 0, z: c.z, ry: 0, path: [], way: [], hp: Number.isFinite(c.hp) && c.hp > 0 ? c.hp : 40, hurtT: 0, dead: -1, cool: 0.8, lunge: 0,
        phase: rnd(0, 6), speed: kind === 'elf' ? 3.3 : 3.0, angry: true });
      root.add(w.g); chasers.push(w);
    }
    pending = [];
  }
  // At the front door on the way out: from here on they run over the snow.
  function goOut(list, i) {
    const f = list[i];
    if (f.dead >= 0 || f.upper || f.climbing || f.hopA || f.x > -10.9 || Math.abs(f.z) > 1.7) return false;
    list.splice(i, 1);
    if (list === workers) refills.push({ kind: f.kind, s: f.s, t: rnd(4, 8) });
    f.speed = f.kind === 'elf' ? 3.3 : 3.0; f.path = []; f.pacing = false; f.free = 0; f.way = f.x > -12.6 ? [{ x: FRONT[0], z: FRONT[1] }] : []; f.wayT = 0.5;
    chasers.push(f);
    return true;
  }
  function findWay(f, tx, tz) {
    const r = world.finder?.find(f.x + BAKERY.x, f.z + BAKERY.z, tx + BAKERY.x, tz + BAKERY.z);
    if (!r) return false;
    f.way = r.path.map((q) => ({ x: q.x - BAKERY.x, z: q.z - BAKERY.z })); f.wayT = 1;
    return true;
  }
  function chase(f, dt, lx, lz, feetY, inside) {
    const reel = reelStep(f, dt, f.hurtT > 0), way = (f.way ||= []);
    f.x += reel.x; f.z += reel.z;
    const pd = Math.hypot(lx - f.x, lz - f.z), tx = inside ? FRONT[0] : lx, tz = inside ? FRONT[1] : lz;
    const dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz);
    f.cool -= dt; f.lunge = Math.max(0, f.lunge - dt);
    let walk = 0;
    if (f.hurtT > 0) f.hurtT -= dt;
    else if (inside || pd > 1.2) {
      // Straight at the player (or back to the door), or along the way round whatever they got stuck on.
      if (d < 2 && f.x < -12.6) way.length = 0;
      // The player keeps moving, so a way round is soon out of date: drop it once the straight line is clear, or look again.
      if (way.length && f.x < -12.6 && (f.wayT = (f.wayT || 0) - dt) <= 0) {
        f.wayT = 0.4;
        const end = way[way.length - 1];
        if (!world.finder || world.finder.clear(f.x + BAKERY.x, f.z + BAKERY.z, tx + BAKERY.x, tz + BAKERY.z)) way.length = 0;
        else if (Math.hypot(end.x - tx, end.z - tz) > 2) findWay(f, tx, tz);
      }
      while (way.length && Math.hypot(way[0].x - f.x, way[0].z - f.z) < 0.3) way.shift();
      const wx = way.length ? way[0].x - f.x : dx, wz = way.length ? way[0].z - f.z : dz, wd = Math.hypot(wx, wz) || 1;
      const s = Math.min(wd, f.speed * dt * reel.go), x0 = f.x, z0 = f.z;
      f.x += wx / wd * s; f.z += wz / wd * s; walk = s > 1e-4 ? 1 : 0;
      f.moveYaw = Math.atan2(wx, wz);
      keepOutside(f);
      if (mobStalled(f, x0, z0, s, dt, 0.5)) {
        // Only held up by the others: keep pressing on towards the player instead of wandering off round them.
        if (!heldUp(f, chasers, tx, tz) && !findWay(f, tx, tz)) f.stallTime = 0.4;
      }
    }
    keepOutside(f);
    const floor = f.x > -12.3 && f.x < 24.3 && Math.abs(f.z) < 9.3 ? 0 : world.ground(f.x + BAKERY.x, f.z + BAKERY.z);
    f.y += (floor - f.y) * Math.min(1, dt * 14);
    f.ry = angTo(f.ry, walk && pd > 1.8 ? f.moveYaw : Math.atan2(lx - f.x, lz - f.z), Math.min(1, dt * 10));
    if (pd < 1.45 && Math.abs(feetY - f.y) < 1.25 && f.cool <= 0 && f.hurtT <= 0 && clearTo(f.x, f.z, lx, lz)) {
      f.cool = 1.1; f.lunge = 0.3; cry(f, true); hurt(f.kind === 'elf' ? 7 : 5, f.g);
    }
    poseFight(f, walk, dt, reel);
  }
  function updateChasers(dt, lx, lz, feetY, inside) {
    if (pending.length) putBackChasers();
    for (let i = chasers.length - 1; i >= 0; i--) {
      const f = chasers[i];
      if (f.dead >= 0) { if (fall(f, dt)) chasers.splice(i, 1); continue; }
      // The player went back in while this one was still in the doorway: turn round right there.
      if (inside && f.x > -12.4 && f.x < 24.3 && Math.abs(f.z) < 9.3) { chasers.splice(i, 1); f.y = 0; f.way = []; f.path = []; foes.push(f); continue; }
      // The player went back in: through the door after them.
      if (inside && f.x < -12 && Math.hypot(f.x - FRONT[0], f.z - FRONT[1]) < 1.2) {
        chasers.splice(i, 1); f.y = 0; f.way = []; f.path = [{ x: FRONT[0], z: 0 }, { x: -11.2, z: 0 }]; foes.push(f); continue;
      }
      chase(f, dt * slowOf(f), lx, lz, feetY, inside);
    }
    separateMobs(chasers, (f) => !(f.dead >= 0), 0.9, keepOutside);
  }
  // Find the way back to a work spot round the machines.
  function goHome(w) {
    if (!blocked) buildGrid();
    w.home = new Int16Array(NX * NZ);
    flood(STATIONS[w.s][0], STATIONS[w.s][1], w.home);
  }
  function nextStation(w) {
    const free = STATIONS.map((_, i) => i).filter((i) => !taken0.has(i));
    const t = free[Math.floor(Math.random() * free.length)];
    taken0.delete(w.s); taken0.add(t);
    const a = STATIONS[w.s][3], b = STATIONS[t][3], step = Math.sign(b - a);
    w.path = [];
    for (let n = a; ; n += step) { w.path.push({ x: AISLE[n][0], z: AISLE[n][1] + w.l }); if (n === b) break; }
    w.path.push({ x: STATIONS[t][0], z: STATIONS[t][1], face: STATIONS[t][2] });
    w.s = t; w.job = Math.floor(Math.random() * 3);
  }

  // ----- Attackers -----
  const foes = [];
  let spawnT = 0, fieldT = 0, wasHunted = false, wasInside = null;
  const CS = 0.25, GX0 = -12.4, GZ0 = -23.9, NX = Math.ceil((23.9 - GX0) / CS), NZ = Math.ceil((8.9 - GZ0) / CS);
  let blocked = null;
  const standX = new Float32Array(NX * NZ), standZ = new Float32Array(NX * NZ); // where in each floor cell there is room to stand
  const playerDist = new Int16Array(NX * NZ), queue = new Int32Array(NX * NZ);
  const cellOf = (x, z) => {
    const ix = Math.floor((x - GX0) / CS), iz = Math.floor((z - GZ0) / CS);
    return ix < 0 || iz < 0 || ix >= NX || iz >= NZ ? -1 : iz * NX + ix;
  };
  function buildGrid() {
    blocked = new Uint8Array(NX * NZ);
    const boxes = [...bakery.solids, ...bakery.lowSolids, [12, 5.15, 13.3, 5.35]], r = 0.3;
    for (let iz = 0; iz < NZ; iz++) for (let ix = 0; ix < NX; ix++) {
      const x = GX0 + (ix + 0.5) * CS, z = GZ0 + (iz + 0.5) * CS;
      const c = iz * NX + ix, h = CS / 2;
      standX[c] = x; standZ[c] = z;
      const near = boxes.filter(([x0, z0, x1, z1]) => x + h > x0 - r && x - h < x1 + r && z + h > z0 - r && z - h < z1 + r);
      const free = (px, pz) => !near.some(([x0, z0, x1, z1]) => px > x0 - r && px < x1 + r && pz > z0 - r && pz < z1 + r);
      if (free(x, z)) continue;
      // The middle is too close to something, but a tight gap may still run through the cell: stand in that.
      let bd = 1e9;
      for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
        const d = i * i + j * j, px = x + i * 0.024, pz = z + j * 0.024;
        if (d < bd && free(px, pz)) { bd = d; standX[c] = px; standZ[c] = pz; }
      }
      if (bd === 1e9) blocked[c] = 1;
    }
    buildLevels();
  }
  // Every level a baker can stand on: 0 the floor, 1 crates and shelf tops, 2 stairs and the high boards. A node is
  // level * cells + cell. navH is its height (-1: nothing there). One search from the player fills in, for every node,
  // the next node on the way to them (navNext) and how to get there (navVia: 0 walk, 1 hop, 2 + i ladder i).
  const CELLS = NX * NZ, NODES = CELLS * 3, STEP = 0.56; // STEP: the most they walk up or down, anything more is a hop
  const navH = new Float32Array(NODES).fill(-1), navD = new Int32Array(NODES).fill(-1), navNext = new Int32Array(NODES), navVia = new Uint8Array(NODES);
  const links = new Map(); // node -> [[node it can be reached from, cost, via]...]
  const nodeX = (n) => n < CELLS ? standX[n] : GX0 + ((n % CELLS) % NX + 0.5) * CS, nodeZ = (n) => n < CELLS ? standZ[n] : GZ0 + (((n % CELLS) / NX | 0) + 0.5) * CS;
  const link = (from, to, cost, via) => { if (!links.has(to)) links.set(to, []); links.get(to).push([from, cost, via]); };
  function buildLevels() {
    navH.fill(-1); links.clear();
    for (let c = 0; c < CELLS; c++) if (!blocked[c]) navH[c] = 0;
    for (const q of bakery.storePlatforms || []) {
      if (q.high) continue; // the roof trusses, above the boards
      const k = q.y > 4.6 ? 2 : 1;
      for (let iz = 0; iz < NZ; iz++) {
        const z = GZ0 + (iz + 0.5) * CS; if (z < q.z0 - 0.06 || z > q.z1 + 0.06) continue;
        for (let ix = 0; ix < NX; ix++) {
          const x = GX0 + (ix + 0.5) * CS; if (x < q.x0 - 0.06 || x > q.x1 + 0.06) continue;
          const n = k * CELLS + iz * NX + ix; if (q.y > navH[n]) navH[n] = q.y;
        }
      }
    }
    for (let c = 0; c < CELLS; c++) if (navH[CELLS + c] >= 0 && navH[2 * CELLS + c] >= 0 && navH[2 * CELLS + c] - navH[CELLS + c] < 1.2) navH[CELLS + c] = -1; // no headroom
    // Hops: over small gaps, up onto crates and down off edges (dear, so stairs and ladders win when they're close).
    for (let m = CELLS; m < NODES; m++) {
      const h = navH[m]; if (h < 0) continue;
      const cx = (m % CELLS) % NX, cz = (m % CELLS) / NX | 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let low = false;
        for (let i = 1; i <= 4; i++) {
          const xx = cx + dx * i, zz = cz + dz * i;
          if (xx < 0 || zz < 0 || xx >= NX || zz >= NZ) break;
          if (GX0 + (xx + 0.5) * CS < 12.3 || GZ0 + (zz + 0.5) * CS < -23.7) break; // that's through the wall
          const c = zz * NX + xx;
          let level = -1, under = -1;
          for (let k = 0; k < 3; k++) { const n = k * CELLS + c; if (navH[n] < 0) continue; if (Math.abs(navH[n] - h) <= STEP) level = n; else if (navH[n] < h) under = n; }
          if (level >= 0) { if (i > 1) { link(m, level, 8 + i, 1); link(level, m, 8 + i, 1); } break; }
          if (under >= 0 && !low) {
            low = true; const d = h - navH[under];
            link(m, under, 16 + Math.round(d * 12), 1);
            if (d <= 1.3) link(under, m, 14, 1);
          }
        }
      }
    }
    bakery.storeLadders.forEach((l, i) => {
      const foot = nodeAt(l.x, l.z, 0, 4, 0), top = nodeAt(l.x, l.z, l.y, 4, 1);
      if (foot >= 0 && top >= 0) { link(foot, top, 40, 2 + i); link(top, foot, 40, 2 + i); }
    });
  }
  // The closest node at about this height, looking up to r cells away. known: only ones with a way to the player.
  function nodeAt(x, z, y, r = 0, minLevel = 0, known = false) {
    const cx = Math.floor((x - GX0) / CS), cz = Math.floor((z - GZ0) / CS);
    let best = -1, bd = 1e9;
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const xx = cx + dx, zz = cz + dz; if (xx < 0 || zz < 0 || xx >= NX || zz >= NZ) continue;
      for (let k = minLevel; k < 3; k++) {
        const n = k * CELLS + zz * NX + xx; if (navH[n] < 0 || Math.abs(navH[n] - y) > 0.7 || (known && navD[n] < 0)) continue;
        const d = dx * dx + dz * dz + Math.abs(navH[n] - y);
        if (d < bd) { bd = d; best = n; }
      }
    }
    return best;
  }
  const buckets = Array.from({ length: 128 }, () => []); // longer than the dearest link
  function searchLevels(goal) {
    navD.fill(-1); for (const b of buckets) b.length = 0;
    navD[goal] = 0; navNext[goal] = goal; navVia[goal] = 0; buckets[0].push(goal);
    let left = 1;
    const reach = (m, n, cost, via) => {
      const d = navD[n] + cost;
      if (navD[m] >= 0 && navD[m] <= d) return;
      navD[m] = d; navNext[m] = n; navVia[m] = via; buckets[d % 128].push(m); left++;
    };
    for (let d = 0; left > 0; d++) {
      const b = buckets[d % 128];
      while (b.length) {
        const n = b.pop(); left--;
        if (navD[n] !== d) continue;
        const h = navH[n], c = n % CELLS, x = c % NX, z = c / NX | 0;
        const level = (xx, zz) => { for (let k = 0; k < 3; k++) { const m = k * CELLS + zz * NX + xx; if (navH[m] >= 0 && Math.abs(navH[m] - h) <= STEP) return true; } return false; };
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, zz = z + dz;
          if ((!dx && !dz) || xx < 0 || zz < 0 || xx >= NX || zz >= NZ) continue;
          if (dx && dz && (!level(xx, z) || !level(x, zz))) continue; // no cutting corners over gaps
          for (let k = 0; k < 3; k++) {
            const m = k * CELLS + zz * NX + xx;
            // The floor and a crate top never join by walking, only by a hop.
            if (navH[m] >= 0 && Math.abs(navH[m] - h) <= STEP && (k === 0) === (n < CELLS)) reach(m, n, dx && dz ? 3 : 2, 0);
          }
        }
        const extra = links.get(n); if (extra) for (const [m, cost, via] of extra) reach(m, n, cost, via);
      }
    }
  }
  // Where the player stands: a node, kept while they're in the air. playerUp: up off the floor.
  let playerNode = -1, playerUp = false, searched = -1;
  function findPlayer(lx, lz, feetY) {
    let n = -1;
    for (const y of [feetY, feetY - 0.6, feetY - 1.2]) if ((n = nodeAt(lx, lz, Math.max(0, y), 2, y > 0.35 ? 1 : 0)) >= 0) break;
    if (n < 0 && feetY < 0.35) n = nodeAt(lx, lz, 0, 10);
    if (n >= 0) playerNode = n;
    playerUp = playerNode >= CELLS;
    if (playerNode >= 0 && (playerUp || [...workers, ...foes].some((f) => f.upper || f.climbing || f.hopA))) { if (searched !== playerNode) searchLevels(searched = playerNode); }
    else if (searched >= 0) { navD.fill(-1); searched = -1; }
  }
  // A leap to another node, straight over whatever is between. Waits while someone is standing where it lands.
  function startHop(f, n) {
    const x = nodeX(n), z = nodeZ(n), y = navH[n];
    if ([...workers, ...foes].some((o) => o !== f && !(o.dead >= 0) && !(f.squeeze > 0) && (o.hopA ? Math.hypot(o.hopA.x1 - x, o.hopA.z1 - z) < 0.8 && Math.abs(o.hopA.y1 - y) < 1 : Math.hypot(o.x - x, o.z - z) < 0.7 && Math.abs((o.y || 0) - y) < 1))) return false;
    const y0 = f.y || 0;
    f.hopA = { x0: f.x, z0: f.z, y0, x1: x, z1: z, y1: y, up: n >= CELLS, t: 0, len: 0.34 + Math.abs(y - y0) * 0.09 };
    f.path = []; f.pacing = false;
    return true;
  }
  function hopStep(f, dt) {
    const a = f.hopA; a.t = Math.min(1, a.t + dt / a.len);
    f.x = a.x0 + (a.x1 - a.x0) * a.t; f.z = a.z0 + (a.z1 - a.z0) * a.t;
    f.y = a.y0 + (a.y1 - a.y0) * (a.y1 < a.y0 ? a.t * a.t : a.t) + Math.sin(a.t * Math.PI) * 0.4;
    f.ry = angTo(f.ry, Math.atan2(a.x1 - a.x0, a.z1 - a.z0), Math.min(1, dt * 12));
    if (a.t >= 1) { f.y = a.y1; f.upper = a.up; f.hopA = null; }
    animate(f, 0, dt, 2);
    for (const arm of f.arms) arm.rotation.x = -1.8;
  }
  function flood(px, pz, dist = playerDist) {
    dist.fill(-1);
    let c = cellOf(px, pz);
    if (c < 0) return false;
    if (blocked[c]) { // nearest open cell
      let best = -1, bd = 1e9; const cx = c % NX, cz = (c / NX) | 0;
      for (let dz = -10; dz <= 10; dz++) for (let dx = -10; dx <= 10; dx++) { // wide enough for the big crate towers
        const n = (cz + dz) * NX + cx + dx;
        if (cx + dx >= 0 && cx + dx < NX && cz + dz >= 0 && cz + dz < NZ && !blocked[n] && inBack(GX0 + (cx + dx + 0.5) * CS) === inBack(px) && dx * dx + dz * dz < bd) { bd = dx * dx + dz * dz; best = n; }
      }
      if (best < 0) return false;
      c = best;
    }
    let h = 0, t = 0; queue[t++] = c; dist[c] = 0;
    while (h < t) {
      const n = queue[h++], x = n % NX, z = (n / NX) | 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, zz = z + dz;
        if (xx < 0 || zz < 0 || xx >= NX || zz >= NZ) continue;
        const m = zz * NX + xx;
        if (blocked[m] || dist[m] >= 0) continue;
        dist[m] = dist[n] + 1; queue[t++] = m;
      }
    }
    return true;
  }
  // The next spot to walk to from (x, z) to get closer to where a flood started, or null when there (or off the map).
  function downhill(x, z, dist) {
    const c = cellOf(x, z);
    if (c < 0) return null;
    const cx = c % NX, cz = (c / NX) | 0, lost = dist[c] < 0; // lost: squeezed against something, step to any open cell
    let bd = lost ? 1e9 : dist[c], bn = -1;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const xx = cx + dx, zz = cz + dz;
      if (xx < 0 || zz < 0 || xx >= NX || zz >= NZ) continue;
      const m = zz * NX + xx;
      if (blocked[m] || dist[m] < 0 || (!lost && dx && dz && (blocked[cz * NX + xx] || blocked[zz * NX + cx]))) continue;
      if (dist[m] < bd) { bd = dist[m]; bn = m; }
    }
    return bn < 0 ? null : { x: standX[bn], z: standZ[bn] };
  }
  // Nothing solid between a fighter and the player (whatever the player is standing on doesn't count).
  function clearTo(x, z, lx, lz) {
    const n = Math.ceil(Math.hypot(lx - x, lz - z) / 0.12);
    for (const [x0, z0, x1, z1] of bakery.solids) {
      if (lx > x0 && lx < x1 && lz > z0 && lz < z1) continue;
      for (let i = 1; i < n; i++) {
        const px = x + (lx - x) * i / n, pz = z + (lz - z) * i / n;
        if (px > x0 && px < x1 && pz > z0 && pz < z1) return false;
      }
    }
    return true;
  }
  // The closest open spot that has a way through to the player.
  function nearestOpen(x, z) {
    const cx = Math.floor((x - GX0) / CS), cz = Math.floor((z - GZ0) / CS);
    let best = null, bd = 1e9;
    for (let iz = Math.max(0, cz - 10); iz <= Math.min(NZ - 1, cz + 10); iz++) for (let ix = Math.max(0, cx - 10); ix <= Math.min(NX - 1, cx + 10); ix++) {
      if (playerDist[iz * NX + ix] < 0) continue;
      const qx = standX[iz * NX + ix], qz = standZ[iz * NX + ix], d = Math.hypot(qx - x, qz - z);
      if (d < bd && inBack(qx) === inBack(x)) { bd = d; best = { x: qx, z: qz }; }
    }
    return best;
  }
  // Somewhere close by to pace to while the player is up out of reach.
  function paceSpot(x, z) {
    for (let k = 0; k < 12; k++) {
      const a = rnd(0, Math.PI * 2), d = rnd(1, 2.6), n = Math.ceil(d / 0.12);
      let ok = true;
      for (let i = 1; i <= n && ok; i++) {
        const c = cellOf(x + Math.sin(a) * d * i / n, z + Math.cos(a) * d * i / n);
        ok = c >= 0 && playerDist[c] >= 0;
      }
      if (ok) return { x: x + Math.sin(a) * d, z: z + Math.cos(a) * d };
    }
    return null;
  }
  // Nobody walks through the shut storage door: open it when coming up to it.
  let leftOpen = false; // one of them opened it, so they shut it behind them too
  const openDoor = () => { if (!bakery.doorOpen) { bakery.toggleDoor(); leftOpen = true; } };
  const openDoorFor = (w) => { if (Math.abs(w.x - 12) < 1.1 && Math.abs(w.z - 5.95) < 1.2) openDoor(); };
  function shutDoorBehind(lx, lz) {
    if (!bakery.doorOpen) leftOpen = false;
    const by = (x, z) => Math.hypot(x - 12, z - 5.95) < 1.7;
    if (!leftOpen || api.rushing || by(lx, lz) || workers.some((w) => by(w.x, w.z))) return;
    bakery.toggleDoor(); leftOpen = false;
  }
  let fieldOk = false;
  function spawnFoe() {
    const kind = Math.random() < 0.55 ? 'elf' : 'gnome';
    const w = makeWorker(kind, Math.floor(Math.random() * 20) + 5);
    Object.assign(w, { look: 1, x: SPAWN[0], y: 0, z: SPAWN[1] + rnd(-0.2, 0.2), ry: Math.PI / 2, path: DOOR_IN.map(([x, z]) => ({ x, z })),
      hp: kind === 'elf' ? 50 : 40, hurtT: 0, dead: -1, cool: 0.6, lunge: 0, phase: rnd(0, 6), speed: kind === 'elf' ? 3.3 : 3.0 });
    root.add(w.g);
    foes.push(w);
    openDoor();
  }
  function clearFoes() { for (const f of foes) root.remove(f.g); foes.length = 0; }

  const pp = { x: 0, y: 1.6, z: 0 }; // y: head height, so high shelves do not block them
  function animate(w, walk, dt, mode) {
    w.phase += dt;
    const ph = w.phase * 9 * (w.speed || 1.2) / 1.3, g = w.g;
    const amp = w.amp = (w.amp ?? walk) + (walk - (w.amp ?? walk)) * Math.min(1, dt * 14); // the waddle fades in and out
    g.position.set(w.x, (w.y || 0) + Math.abs(Math.sin(ph)) * 0.06 * amp, w.z);
    g.rotation.y = w.ry;
    g.rotation.z = Math.sin(ph) * 0.07 * amp;
    g.rotation.x = 0;
    const [LL, RL] = w.legs, [L, R] = w.arms;
    if (walk) {
      LL.rotation.x = Math.sin(ph + Math.PI) * 0.55 * amp; RL.rotation.x = Math.sin(ph) * 0.55 * amp;
      L.rotation.x = Math.sin(ph) * 0.6; R.rotation.x = Math.sin(ph + Math.PI) * 0.6;
    } else {
      for (const l of w.legs) l.rotation.x *= Math.max(0, 1 - dt * 8);
      if (mode === 0) { // kneading / working the belt with both hands
        L.rotation.x = -0.9 + Math.sin(w.phase * 6) * 0.3; R.rotation.x = -0.9 - Math.sin(w.phase * 6) * 0.3;
      } else if (mode === 1) { // reaching up and putting things down
        const s = Math.max(0, Math.sin(w.phase * 1.6));
        R.rotation.x = -0.6 - s * 1.2; L.rotation.x = -0.3 * s;
        g.rotation.x = -s * 0.06;
      } else { // checking the line, hands on hips, a little tap and look around
        L.rotation.x *= Math.max(0, 1 - dt * 6); R.rotation.x = Math.sin(w.phase * 2.2) > 0.6 ? -0.8 : R.rotation.x * Math.max(0, 1 - dt * 6);
        g.rotation.y = w.ry + Math.sin(w.phase * 0.7) * 0.35;
      }
    }
    L.rotation.z = L.userData.baseZ; R.rotation.z = R.userData.baseZ;
  }

  const keepOut = (f) => { pp.x = f.x + BAKERY.x; pp.z = f.z + BAKERY.z; bakery.pushOut(pp, 0.3, 0); f.x = pp.x - BAKERY.x; f.z = pp.z - BAKERY.z; };
  // Slides someone hit back, but not into the shelves.
  function slide(f, reel) {
    if (Math.abs(reel.x) + Math.abs(reel.z) < 1e-4) return;
    if (f.climbing || f.hopA || f.ghost) return;
    const x = f.x, z = f.z;
    f.x += reel.x; f.z += reel.z;
    if (!f.upper) keepOut(f);
    else if (nodeAt(f.x, f.z, f.y || 0, 0, 1) < 0) { f.x = x; f.z = z; } // stays up on the shelf
  }
  // Someone else is on this part of the ladder, or coming the other way: wait for them.
  const ladderBusy = (f, l, down) => [...workers, ...foes].some((o) => o !== f && o.dead < 0 && o.climbing && o.ladder === l
    && (!!o.down !== down || Math.abs((o.y || 0) - (f.y || 0)) < 1.9));
  // Everyone in the bakery is solid to everyone else, on the floor and up on the shelves alike.
  function keepApart(dt, lx, lz) {
    const live = [...workers, ...foes].filter((f) => !(f.dead >= 0)), was = live.map((f) => [f.x, f.z]);
    // Further along the way to the player (by the route up here, or as the crow flies).
    const ahead = (a, b) => (a.toGo >= 0 && b.toGo >= 0 && a.toGo !== b.toGo ? a.toGo < b.toGo : Math.hypot(a.x - lx, a.z - lz) < Math.hypot(b.x - lx, b.z - lz));
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
        const a = live[i], b = live[j];
        if (a.hopA || b.hopA || a.ghost || b.ghost || (a.climbing && b.climbing) || Math.abs((a.y || 0) - (b.y || 0)) > 1.3) continue;
        const min = a.squeeze > 0 || b.squeeze > 0 || byDoor(a) || byDoor(b) ? 0.42 : a.angry || b.angry || foes.includes(a) || foes.includes(b) ? 0.9 : 0.72;
        let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
        if (d >= min) continue;
        if (d < 1e-3) { const n = i * 2.4 + j * 1.7; dx = Math.sin(n); dz = Math.cos(n); d = 1; }
        const push = Math.min(d === 1 ? min : min - d, dt * 4);
        dx = dx / d * push; dz = dz / d * push;
        // Whoever is closer to the player holds their ground, so the ones behind queue up instead of shoving. A climber never gives way.
        const ka = a.climbing ? 0 : b.climbing ? 1 : ahead(a, b) ? 0.2 : 0.8, kb = 1 - ka;
        // A little to the side as well, so two meeting head-on step round each other.
        a.x -= (dx + dz * 0.35) * ka; a.z -= (dz - dx * 0.35) * ka;
        b.x += (dx + dz * 0.35) * kb; b.z += (dz - dx * 0.35) * kb;
      }
      live.forEach((f, i) => {
        if (f.climbing || f.hopA || f.ghost || (f.x === was[i][0] && f.z === was[i][1])) return;
        if (!f.upper) keepOut(f);
        else if (nodeAt(f.x, f.z, f.y || 0, 0, 1) < 0) { // not off the edge of a shelf: along it instead
          const [ox, oz] = was[i];
          if (nodeAt(f.x, oz, f.y || 0, 0, 1) >= 0) f.z = oz; else if (nodeAt(ox, f.z, f.y || 0, 0, 1) >= 0) f.x = ox; else { f.x = ox; f.z = oz; }
        }
      });
    }
    live.forEach((f, i) => { f.g.position.x += f.x - was[i][0]; f.g.position.z += f.z - was[i][1]; });
  }
  // Elves shout and gnomes grumble, exactly as loud as the ones everywhere else.
  function cry(f, attack = false) {
    const at = { x: BAKERY.x + f.x, z: BAKERY.z + f.z };
    if (f.kind === 'elf') elfYell(attack ? 0.1 : 0.12, at); else playGrumble(1.3, attack ? 0.5 : 0.6, at);
  }
  // The storage room is everything past the door (x = 12). In the narrow gap by the door they squeeze past each other.
  const inBack = (x) => x > 12;
  const byDoor = (f) => f.x > 10 && f.x < 14 && f.z > 5 && f.z < 7.2;
  // Still in the storage room long after the player left it: straight out through the door, whatever is in between.
  function breakOut(f, dt, speed) {
    f.y = 0; f.upper = f.climbing = f.down = f.pacing = false; f.ladder = f.hopA = null; f.path = []; f.free = 0;
    const atDoor = f.x < 13.4 && Math.abs(f.z - 5.95) < 0.3;
    if (atDoor) openDoor();
    const tx = atDoor || f.x < 12 ? 10.2 : 13.2, dx = tx - f.x, dz = 5.95 - f.z, d = Math.hypot(dx, dz) || 1, s = Math.min(d, speed * dt);
    f.x += dx / d * s; f.z += dz / d * s;
    f.ry = angTo(f.ry, Math.atan2(dx, dz), Math.min(1, dt * 10));
    if (f.x < 10.4) { f.ghost = false; f.backT = 0; }
  }
  // Is one of the others standing in this one's way to (tx, tz)?
  function heldUp(f, list, tx, tz) {
    const dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz) || 1;
    return list.some((o) => {
      if (o === f || o.dead >= 0 || Math.abs((o.y || 0) - (f.y || 0)) > 1.3) return false;
      const ox = o.x - f.x, oz = o.z - f.z, od = Math.hypot(ox, oz);
      return od < 1.15 && ox * dx + oz * dz > 0.3 * od * d;
    });
  }
  // Chase the player down and hit them.
  function fight(f, dt, lx, lz, playerFeet, speed, leaving = false) { // leaving: the spot is the front door, not the player
    const g = f.g, reel = reelStep(f, dt, f.hurtT > 0);
    slide(f, reel);
    const grounded = playerFeet < 1.5;
    // Only through the storage door when the player is on the other side of it.
    const crossing = inBack(f.x) !== inBack(lx);
    if (inBack(lx)) { f.ghost = false; f.backT = 0; }
    else if (inBack(f.x)) { if ((f.backT = (f.backT || 0) + dt) > 9) f.ghost = true; } else if (!f.ghost) f.backT = 0;
    if (f.ghost) {
      f.cool -= dt; f.lunge = Math.max(0, f.lunge - dt);
      if (f.hurtT > 0) f.hurtT -= dt; else breakOut(f, dt, speed);
      poseFight(f, f.hurtT > 0 ? 0 : 1, dt, reel); return;
    }
    if (!crossing && !inBack(lx) && f.path.some((q) => q.x > 11.5)) f.path = [];
    if (f.hopA) { hopStep(f, dt); return; }
    if (f.climbing) {
      const l = f.ladder, goal = f.down ? 0 : l.y;
      f.x += (l.x - f.x) * Math.min(1, dt * 8); f.z += (l.z - f.z) * Math.min(1, dt * 8);
      f.y = f.down ? Math.max(0, (f.y || 0) - dt * 2.6) : Math.min(goal, (f.y || 0) + dt * 2.25);
      f.ry = Math.atan2(l.x - f.x, l.z - f.z);
      animate(f, 0, dt, 2);
      const pull = Math.sin(time * 12);
      for (const a of f.arms) a.rotation.x = -1.2 + pull * 0.45;
      for (let i = 0; i < f.legs.length; i++) f.legs[i].rotation.x = pull * (i ? -0.55 : 0.55);
      if (f.down && f.y <= 0.02) { f.y = 0; f.climbing = f.down = false; f.upper = false; f.path = []; f.free = 0.8; }
      else if (!f.down && f.y >= goal - 0.02) { f.y = goal; f.climbing = false; f.upper = true; f.path = []; }
      return;
    }
    // The player or this one is up off the floor: follow the way through the levels.
    let tx = lx, tz = lz, nav = false, upIdle = false;
    f.toGo = -1; f.squeeze = Math.max(0, (f.squeeze || 0) - dt);
    if (f.upper || playerUp) {
      let n = nodeAt(f.x, f.z, f.y || 0, 0, f.upper ? 1 : 0, true);
      const off = n < 0; if (off) n = nodeAt(f.x, f.z, f.y || 0, 4, f.upper ? 1 : 0, true);
      if (n >= 0 && (f.upper || playerUp)) {
        nav = true;
        if (f.upper && !off) f.y = navH[n] > f.y ? Math.min(navH[n], f.y + dt * 10) : Math.max(navH[n], f.y - dt * 10);
        f.toGo = navD[n];
        // Held up in a crowd for a while: breathe in and squeeze past.
        if (f.toGo < 8 || Math.hypot(f.x - (f.heldX ?? 1e9), f.z - f.heldZ) > 0.5) { f.heldX = f.x; f.heldZ = f.z; f.heldT = 0; }
        else if ((f.heldT += dt) > 1.6) { f.squeeze = 1.2; f.heldT = 0; }
        const next = navNext[n], via = navVia[n];
        if (off) { tx = nodeX(n); tz = nodeZ(n); }
        else if (navD[n] === 0) upIdle = true;
        else if (via === 0) { tx = nodeX(next); tz = nodeZ(next); }
        else if (via === 1) { if (f.hurtT <= 0 && startHop(f, next)) { hopStep(f, dt); return; } upIdle = true; }
        else {
          const l = bakery.storeLadders[via - 2], down = navH[next] < navH[n]; tx = l.x; tz = l.z;
          if (Math.hypot(l.x - f.x, l.z - f.z) < 0.7) { if (!ladderBusy(f, l, down)) { f.ladder = l; f.climbing = true; f.down = down; f.path = []; } upIdle = true; }
        }
      } else if (f.upper) upIdle = true; // nowhere to go from here: wait for the player to come back into reach
    }
    if (!nav && !f.upper) {
      // On the floor: no closer to the player for a while means stuck in a crowd, so squeeze past.
      const c = cellOf(f.x, f.z), left = c >= 0 && fieldOk ? playerDist[c] : -1;
      if (left < 6 || Math.hypot(f.x - (f.heldX ?? 1e9), f.z - f.heldZ) > 0.5) { f.heldX = f.x; f.heldZ = f.z; f.heldT = 0; }
      else if ((f.heldT += dt) > 1) { f.squeeze = 1.2; f.heldT = 0; }
    }
    if (nav) { f.path = []; f.pacing = false; f.free = 0; }
    const pd = Math.hypot(lx - f.x, lz - f.z);
    if (f.pacing && (grounded || !f.path.length)) { f.pacing = false; f.path = []; }
    const sameTier = Math.abs(playerFeet - (f.y || 0)) < 1.25;
    const open = sameTier && pd < 1.6 && (f.upper || clearTo(f.x, f.z, lx, lz)); // close, with nothing in between
    if (open && !f.pacing) f.path = []; // right by the player: never mind the rest of the route
    let idle = false;
    f.free = Math.max(0, (f.free || 0) - dt);
    const out = !nav && !f.upper && f.free > 0 && fieldOk ? nearestOpen(f.x, f.z) : null;
    if (out) { tx = out.x; tz = out.z; if (Math.hypot(tx - f.x, tz - f.z) < 0.05) f.free = 0; } else if (f.path.length) {
      const q = f.path[0]; tx = q.x; tz = q.z;
      if (Math.hypot(q.x - f.x, q.z - f.z) < 0.3) f.path.shift();
    } else if (nav || f.upper) {
      if (upIdle) idle = true;
    } else if (!open && fieldOk) {
      // Follow the flood field toward the player round the machines and shelves.
      const q = downhill(f.x, f.z, playerDist);
      if (q) { tx = q.x; tz = q.z; }
      else if (!grounded) { // right underneath the player: prowl about instead of walking into the shelf
        const s = paceSpot(f.x, f.z);
        if (s) { f.path = [s]; f.pacing = true; tx = s.x; tz = s.z; } else idle = true;
      }
    }
    let walk = 0;
    f.cool -= dt; f.lunge = Math.max(0, f.lunge - dt);
    if (f.hurtT > 0) f.hurtT -= dt;
    else if (!idle && (pd > 1.2 || !open || f.path.length)) {
      if (crossing) openDoorFor(f);
      const dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz) || 1, s = Math.min(d, speed * dt * reel.go), x0 = f.x, z0 = f.z;
      f.x += dx / d * s; f.z += dz / d * s; walk = s > 1e-4 ? 1 : 0;
      if (walk) f.moveYaw = Math.atan2(dx, dz);
      if (!out && !f.upper) keepOut(f);
      if (!crossing && !inBack(lx)) f.x = Math.min(f.x, 11.5); // not into the doorway
      // Wedged against something: step clear of it to the nearest open floor.
      if (mobStalled(f, x0, z0, s, dt, 0.6)) { if (heldUp(f, [...workers, ...foes], tx, tz)) f.squeeze = 0.8; else f.free = 0.8; if (f.pacing) { f.pacing = false; f.path = []; } }
    }
    // Face the way they're walking; only turn to the player when close enough to swing.
    const face = walk && !(open && pd < 1.8) ? f.moveYaw : Math.atan2(lx - f.x, lz - f.z);
    f.ry = angTo(f.ry, face, Math.min(1, dt * 10));
    if (!leaving && !f.path.length && open && pd < 1.45 && sameTier && f.cool <= 0 && f.hurtT <= 0) {
      f.cool = 1.1; f.lunge = 0.3; cry(f, true); hurt(f.kind === 'elf' ? 7 : 5, f.g);
    }
    poseFight(f, walk, dt, reel);
  }
  function poseFight(f, walk, dt, reel) {
    const g = f.g;
    animate(f, walk, dt, 2);
    g.rotation.y = f.ry;
    const [L, R] = f.arms;
    if (walk) { L.rotation.x -= 0.6; R.rotation.x -= 0.6; } // arms out, grabbing
    if (f.lunge > 0) { const s = Math.sin(f.lunge / 0.3 * Math.PI); L.rotation.x = R.rotation.x = -1.6 * s; g.rotation.x = -0.25 * s; }
    applyLean(g, f.ry, reel);
    softArms(f.arms, reel, dt);
  }
  // Knocked out: topple over, then sink away. Returns true once they're gone.
  function fall(f, dt) {
    // Beaten in mid-leap or on a ladder: comes down first, then falls over.
    if (f.hopA) { hopStep(f, dt); return false; }
    if (f.climbing) {
      f.dropV = (f.dropV || 0) + 14 * dt; f.y = Math.max(0, (f.y || 0) - f.dropV * dt);
      f.g.position.y = f.y;
      if (f.y > 0) return false;
      f.climbing = false; f.upper = false;
    }
    f.dead += dt;
    const k = Math.min(1, f.dead / 0.45), sink = Math.max(0, Math.min(1, (f.dead - 1.15) / 1.35));
    applyDeathPose(f.g, f, k);
    const reel = reelStep(f, dt);
    slide(f, reel);
    applyLean(f.g, f.g.rotation.y, reel, 1 - k);
    f.g.position.set(f.x, (f.y || 0) + Math.sin(k * Math.PI) * 0.15 - sink * 2.8, f.z);
    if (f.dead <= 2.5) return false;
    root.remove(f.g);
    return true;
  }

  const ray = new THREE.Ray(), tmpV = new THREE.Vector3();
  const api = {
    icon,
    get count() { return count(); },
    get held() { return held(); },
    add(n) { thrown = Math.max(0, thrown - n); renderInventory(); if (n > 0) merge(true); },
    bigIcon,
    get hasBig() { return bigHas; },
    setBig(v) { bigHas = !!v; renderInventory(); },
    // A live swap: carry on from where the old version got to.
    restore(s) {
      const b = s?.bakeryMallows;
      if (!Array.isArray(b?.taken)) return;
      joeFound = b.joeFound === true;
      joeCalled = b.joeCalled !== false;
      unlocked = b.unlocked === true; thrown = Number.isInteger(b.thrown) ? Math.max(0, b.thrown) : 0;
      mallows.forEach((m, i) => { taken[i] = b.taken[i] === true; m.visible = !taken[i]; });
      setMad(Number.isInteger(b.mad) ? b.mad : 0); clearChasers(); pending = Array.isArray(b.chasers) ? b.chasers : [];
      merged = b.merged === true; bigHas = merged && b.bigHas !== false;
      merge(false);
      renderInventory();
    },
    // Cookie Joe has called, and there are still marshmallows to find.
    get hunting() { return (joeCalled || unlocked) && count() < MALLOWS.length; },
    foundJoe() { joeFound = joeCalled = true; },
    // Cookie Joe tells you about them. Returns true the first time.
    unlock() { if (unlocked) return false; unlocked = true; return true; },
    // Back to the start: all 6 around the storage room, and Cookie Joe hasn't told you about them yet.
    reset() { unlocked = false; joeFound = joeCalled = false; thrown = 0; merged = bigHas = false; taken.fill(false); mallows.forEach((m) => { m.visible = true; }); api.calm(); renderInventory(); },
    // Which marshmallow (if any) the player is looking at, within reach.
    mallowAt(r) {
      if (!unlocked) return -1; // only once Cookie Joe has asked for them
      let best = -1, bt = 2.8;
      mallows.forEach((m, i) => {
        if (taken[i]) return;
        tmpV.set(BAKERY.x + m.position.x, m.position.y + 0.09, BAKERY.z + m.position.z);
        const t = tmpV.clone().sub(r.origin).dot(r.direction);
        if (t < 0 || t > bt) return;
        if (r.distanceSqToPoint(tmpV) < 0.28 * 0.28) { bt = t; best = i; }
      });
      return best;
    },
    take(i) {
      if (i < 0 || taken[i]) return false;
      taken[i] = true; mallows[i].visible = false;
      renderInventory();
      if (count() === 1) spawnT = 1.2;
      merge(true);
      return true;
    },
    calm() { clearFoes(); clearChasers(); setMad(0); },
    // How they get about outside: push(p, r, feet) out of solid things, a pathfinder, and the snow's height.
    setWorld(push, finder, ground) { world = { push, finder, ground }; },
    // Someone is running for the door inside, so it has to stay open.
    get rushing() { return foes.length > 0 || workers.some((w) => w.angry); },
    // The bakers are solid: keep the player out of them.
    pushOut(p, radius, feetY) {
      if (!root.visible) return;
      for (const w of [...workers, ...chasers]) {
        if (w.dead >= 0 || feetY - (w.y || 0) > 1.5) continue;
        const wx = BAKERY.x + w.x, wz = BAKERY.z + w.z, dx = p.x - wx, dz = p.z - wz, d = Math.hypot(dx, dz), min = 0.38 + radius;
        if (d >= min) continue;
        if (d <= 0.0001) { p.z = wz + min; continue; }
        const fixed = w.upper || w.climbing || w.hopA;
        shoulder(p, w, dx / d, dz / d, min - d, fixed ? STAY(w) : { keepOut: chasers.includes(w) ? keepOutside : keepOut });
        if (!fixed) { w.g.position.x = w.x; w.g.position.z = w.z; }
      }
    },
    // A punch along the ray at the bakers and attackers. Returns null or { killed, elf, x, y, z }.
    punch(r, damage, maxT) {
      let best = null, bt = maxT;
      ray.origin.set(r.origin.x - BAKERY.x, r.origin.y, r.origin.z - BAKERY.z); ray.direction.copy(r.direction);
      for (const f of [...foes, ...workers, ...chasers]) {
        if (f.dead >= 0 || passed(f)) continue;
        const t = rayHitsElf(ray, f.g.position, f.k, bt, f.g);
        if (t !== null) { best = f; bt = t; }
      }
      if (!best) return null;
      const f = best;
      // Hit one of them and they come after you, along with every baker who saw it happen.
      for (const w of workers) if (w === f || (w.dead < 0 && saw(w, f))) { w.mad = true; enrage(w); }
      const gy = chasers.includes(f) ? f.y : 0;
      struck(f);
      f.hp -= damage; f.hurtT = 0.3; f.cool = Math.max(f.cool, 0.5);
      stagger(f, r.direction);
      if (f.hp <= 0) {
        f.dead = 0; chooseDeathPose(f, Math.atan2(r.direction.x, r.direction.z));
        playDeathCry(f.kind === 'elf' ? 1.25 : 0.75, 0.45, { x: BAKERY.x + f.x, z: BAKERY.z + f.z });
        return { killed: true, elf: f.kind === 'elf', x: BAKERY.x + f.x, y: gy, bodyY: f.y || 0, z: BAKERY.z + f.z };
      }
      cry(f);
      return { killed: false, x: BAKERY.x + f.x, y: gy, bodyY: f.y || 0, z: BAKERY.z + f.z };
    },
    update(dt, player, zone, feetY) {
      const lx = player.x - BAKERY.x, lz = player.z - BAKERY.z;
      const near = zone === 'surface' && (Math.hypot(lx - 4, lz) < 45 || chasers.length > 0 || pending.length > 0);
      const inStore = zone === 'surface' && bakery.inStoreRoom(player);
      const deepIn = zone === 'surface' && bakery.inStoreRoom(player, 3); // a few steps in before Joe calls
      if (deepIn && !wasInStore && !joeFound && !joeCalled) joeCalls();
      wasInStore = deepIn;
      const n = count();
      counterSeen = performance.now();
      counter.style.display = unlocked && inStore && n < MALLOWS.length && !api.hudBlocked?.() ? 'block' : 'none';
      if (counter.style.display === 'block') counter.textContent = `Marshmallows ${n}/${MALLOWS.length}`;
      root.visible = near;
      if (zone !== 'surface' && zone !== 'dev') clearChasers(); // gone somewhere they can't follow: they give up
      if (!near) { if (foes.length) clearFoes(); for (const w of workers) calmWorker(w); return; }
      if (!built) build();
      time += dt;

      const inside = (lx > -12.5 && lx < 24.5 && Math.abs(lz) < 9.5) || (lx > 11.5 && lx < 24.5 && lz < 0 && lz > -24.5);
      if (inside !== wasInside) { wasInside = inside; fieldT = 0; } // through the front door: everyone turns that way at once
      // From the first marshmallow until the last one, everyone in the bakery is after you while you're in the storage room,
      // newcomers too. Anyone new after you leave it doesn't mind you.
      const hunted = unlocked && inStore && n > 0 && n < MALLOWS.length;
      if (hunted) for (const w of workers) w.mad = true;
      else if (wasHunted && n >= MALLOWS.length) setMad(0);
      wasHunted = hunted;
      if (workers.some((w) => w.mad)) {
        let after = foes.length + chasers.length + workers.filter((w) => w.angry).length;
        for (const w of workers) if (w.mad && w.dead < 0 && !w.angry && (inside || (after < FEW && Math.hypot(lx - 4, lz) < 35))) { enrage(w); after++; }
      }
      // With the player outside, everyone after them heads for the front door.
      const gx = inside ? lx : DOOR[0], gz = inside ? lz : DOOR[1], gFeet = inside ? feetY : 0;
      if (foes.length || workers.some((w) => w.angry)) {
        if (!blocked) buildGrid();
        if ((fieldT -= dt) <= 0) {
          fieldOk = flood(gx, gz); fieldT = 0.25;
          findPlayer(gx, gz, gFeet);
        }
      }
      // During the marshmallow hunt nobody new turns up while this many are already after the player.
      const CROWD = 3, crowded = () => hunted && [...foes, ...workers].filter((f) => f.dead < 0).length >= CROWD;
      for (let i = refills.length - 1; i >= 0; i--) {
        const q = refills[i];
        if ((q.t -= dt) > 0 || Math.hypot(lx - 13.8, lz - 6) < 4 || crowded()) continue;
        refills.splice(i, 1);
        const w = addWorker(q.kind, Math.floor(Math.random() * 20), q.s, 13.8, 6, -Math.PI / 2);
        goHome(w);
      }

      for (let i = workers.length - 1; i >= 0; i--) {
        const w = workers[i];
        if (w.dead >= 0) {
          if (fall(w, dt)) { workers.splice(i, 1); refills.push({ kind: w.kind, s: w.s, t: rnd(7, 12) }); }
          continue;
        }
        if (w.angry) { if (inside || !goOut(workers, i)) fight(w, dt * slowOf(w), gx, gz, gFeet, w.kind === 'elf' ? 3.3 : 3.0, !inside); continue; }
        if (w.home && !w.path.length) {
          if (inBack(w.x)) openDoorFor(w);
          const q = downhill(w.x, w.z, w.home);
          if (q) w.path.push(q);
          else { w.home = null; const [x, z, face] = STATIONS[w.s]; w.path.push({ x, z, face }); }
        }
        let walk = 0;
        if (!w.path.length) {
          if ((w.wait -= dt) <= 0) { nextStation(w); w.wait = rnd(5, 14); }
        } else {
          const q = w.path[0], dx = q.x - w.x, dz = q.z - w.z, d = Math.hypot(dx, dz), s = w.speed * dt;
          if (d <= s) { w.x = q.x; w.z = q.z; w.path.shift(); if (q.face !== undefined) w.ry = q.face; }
          else { w.x += dx / d * s; w.z += dz / d * s; w.ry = angTo(w.ry, Math.atan2(dx, dz), Math.min(1, dt * 8)); walk = 1; }
        }
        animate(w, walk, dt, w.job);
      }

      // Raiders while the marshmallows are being taken.
      if (unlocked && n > 0 && n < MALLOWS.length && inStore) {
        spawnT -= dt;
        if (spawnT <= 0 && !crowded()) { spawnFoe(); spawnT = rnd(3, 4.5); }
      }
      for (let i = foes.length - 1; i >= 0; i--) {
        const f = foes[i];
        if (f.dead >= 0) { if (fall(f, dt)) foes.splice(i, 1); } else if (inside || !goOut(foes, i)) fight(f, dt * slowOf(f), gx, gz, gFeet, f.speed, !inside);
      }
      keepApart(dt, gx, gz);
      updateChasers(dt, lx, lz, feetY, inside);
      shutDoorBehind(lx, lz);
    },
    save() { return { bakeryMallows: { unlocked, taken: taken.slice(), thrown, joeFound, joeCalled, merged, bigHas, mad: built ? workers.filter((w) => w.mad && w.dead < 0).length : madLeft,
      chasers: [...pending, ...chasers.filter((f) => !(f.dead >= 0)).map((f) => ({ kind: f.kind, look: f.look, x: +f.x.toFixed(2), z: +f.z.toFixed(2), hp: f.hp }))] } }; },
    hudBlocked: null,
  };
  return api;
}
