// Huskies (the wolves) and polar bears. Both are rare and turn up at any time of day, somewhere the player isn't looking:
// bears only in the north-west quarter of the map (A1 to E5), wolves anywhere in the trees. Bears mind their own
// business until the player comes close; wolves chase the player out of their patch of woods. Huskies make fast,
// clumsy attack passes while the polar bears pursue directly.
import { struck, slowOf, passed } from './slow.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildBear, buildHusky } from './enemies.js';
import { chooseDeathPose, applyDeathPose } from './deathpose.js';
import { mobStalled, shoulder } from './mobnav.js';
import { playHowl, playBark, playYelp, playSnarl, quietDog, playBearRoar, playBearGrowl, playBearGroan } from './nightsound.js';
import { playDogStep } from './sound.js';

const COATS = [0x4c5560, 0x1e2126, 0xa8653a];
const DOGS = 6, BEARS = 2, WORLD_R = 100, LAIR_R = 17;
const BEAR_WAIT = [70, 140], BEAR_CHANCE = 0.6, BEARS_OUT = 1;
const DOGS_OUT = 2, DOGS_A_NIGHT = 4, DOG_WAIT = [60, 120]; // rare: now and then one, at most two about at once
// How close the player can get before they notice (calm, then once angry), and how far wolves guard their patch.
const NOTICE = { bear: 11, dog: 18 }, MAD_RANGE = { bear: 22, dog: 30 }, PATCH = 16;
const inBearQuarter = (x, z) => x < -2 && z < -2; // map squares A1 to E5: west half, north half
const wooded = (trunks, x, z) => { let n = 0; for (const [tx, tz] of trunks) if (Math.hypot(tx - x, tz - z) < 9 && ++n >= 3) return true; return false; };
// stop: how close it gets; reach: how close it must be to bite; r, back, front: its solid spine
const KINDS = {
  dog: { scale: 1.18, hp: 60, speed: 6.8, rush: 9.4, flee: 9, damage: 8, shove: 3, wait: [0.9, 1.5], stop: 1.5, reach: 1.95, size: 0.38, r: 0.38, back: -0.6, front: 0.65, top: 1.3, mid: 0.77, side: 0.3, over: 1.24, legLen: 2.9 },
  bear: { scale: 1, hp: 180, speed: 4.8, flee: 6, damage: 20, shove: 9, wait: [1.6, 2.3], stop: 2.2, reach: 2.65, size: 0.6, r: 0.6, back: -0.8, front: 1.15, top: 1.8, mid: 1.1, side: 0.55, over: 1.75, legLen: 2.1 },
};
// The first few nights are gentle: no bears, and only a few slow, weak dogs.
const EASY_NIGHTS = 3, EASY_DOGS = [1, 1, 1], EASY = { speed: 0.55, hp: 0.5, damage: 0.4, wait: 2.5, size: 0.78 };
const DOG_HIT_PAD = 0.36; // generous aim around their quick, low silhouette
const SIGHT = 42; // how far they can see the player, with nothing in the way
const rnd = (a, b) => a + Math.random() * (b - a);
// Dawn starts at 05:00 in outside.js. From the first daylight onward every animal breaks off and runs for the woods.
const angTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

// Speed: everything on one moving part becomes one mesh with its colours painted on, plus one for its ink outline.
const furMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
function fuse(g, stops) {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), solid = [], inks = [], gone = [];
  let inkMat = null;
  const collect = (o) => {
    for (const c of o.children) {
      if (stops.includes(c)) continue;
      if (c.isMesh) {
        const isInk = c.material.side === THREE.BackSide;
        const geo = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone();
        for (const n of Object.keys(geo.attributes)) if (n !== 'position' && n !== 'normal') geo.deleteAttribute(n);
        geo.clearGroups(); geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, c.matrixWorld));
        if (isInk) { inkMat = c.material; inks.push(geo); } else {
          const n = geo.attributes.position.count, col = new Float32Array(n * 3);
          for (let i = 0; i < n; i++) c.material.color.toArray(col, i * 3);
          geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); solid.push(geo);
        }
      }
      collect(c);
      if (!stops.some((s) => { for (let p = s.parent; p; p = p.parent) if (p === c) return true; return false; })) gone.push(c);
    }
  };
  collect(g);
  for (const c of gone) c.removeFromParent();
  for (const [geos, m] of [[solid, furMat], [inks, inkMat]]) {
    if (!geos.length) continue;
    const mesh = new THREE.Mesh(mergeGeometries(geos), m);
    mesh.userData.noInk = mesh.userData.outline = true; g.add(mesh);
  }
}
function makeModel(built) {
  const { root, body, legs, tail } = built;
  let head = null; body.traverse((o) => { if (o.userData.idlePart === 'head') head = o; });
  const hips = legs.map((l) => l.hip), knees = legs.map((l) => l.knee).filter(Boolean);
  body.name = 'body'; head.name = 'head'; if (tail) tail.name = 'tail';
  hips.forEach((h, i) => { h.name = `hip${i}`; }); knees.forEach((k, i) => { k.name = `knee${i}`; });
  const stops = [body, head, tail, ...hips, ...knees].filter(Boolean);
  for (const s of stops) fuse(s, stops);
  return root;
}

export function createNightAnimals(scene, { heightAt, solids, trunks = [], finder, lair, forbidden = null, saved, onAttack, rabbits = null }) {
  const group = new THREE.Group(); group.userData.noMap = true; scene.add(group);
  const make = (kind, model) => {
    const root = model.clone(), get = (n) => root.getObjectByName(n);
    root.visible = false; root.rotation.order = 'YXZ'; root.scale.multiplyScalar(KINDS[kind].scale); group.add(root);
    const base = root.scale.x;
    const m = { kind, k: KINDS[kind], root, body: get('body'), head: get('head'), tail: get('tail'),
      hips: [0, 1, 2, 3].map((i) => get(`hip${i}`)), knees: [0, 1, 2, 3].map((i) => get(`knee${i}`)).filter(Boolean),
      out: false, x: 0, y: 0, z: 0, ry: 0, hp: KINDS[kind].hp, dead: 0, path: [], voice: rnd(0.88, 1.14), stride: rnd(0, 6), stepDist: rnd(0, 0.85), t: rnd(0, 9) };
    m.base = base; m.f = 1;
    m.headX = m.head.rotation.x; m.tailX = m.tail?.rotation.x ?? 0;
    return m;
  };
  const huskies = COATS.map((coat) => makeModel(buildHusky({ coat })));
  const all = Array.from({ length: DOGS }, (_, i) => make('dog', huskies[i % huskies.length]));
  const bearModel = makeModel(buildBear());
  for (let i = 0; i < BEARS; i++) all.push(make('bear', bearModel));
  const isBear = (m) => m.kind === 'bear';
  const p = new THREE.Vector3(), tmp = new THREE.Vector3();
  let nightNo = 1; // which night it is: later nights bring more of them, and more big ones
  let dogsTonight = 0, dogWait = rnd(30, 60), bearWait = rnd(...BEAR_WAIT), attackWait = 0, howlWait = rnd(18, 32), easy = false, night = false;

  const put = (m) => { m.y = heightAt(m.x, m.z); m.root.position.set(m.x, m.y, m.z); m.root.rotation.set(0, m.ry, 0); m.root.visible = m.out; };
  const hide = (m) => { m.out = false; m.dead = 0; m.path = []; m.prey = null; m.root.visible = false; };
  const blocked = (x, z, r) => { const y = heightAt(x, z); p.set(x, y + 1.7, z); solids(p, r, y); return Math.hypot(p.x - x, p.z - z) > 0.05; };
  // Can this animal see the player? Walks along the line between them (from the player's end) looking for anything solid.
  function canSee(m, player, feetY) {
    const dx = m.x - player.x, dz = m.z - player.z, d = Math.hypot(dx, dz);
    if (d > SIGHT) return false;
    let leaving = true; // whatever the player is sitting on or in doesn't hide them
    for (let t = 0; t < d - 0.3; t += 0.25) {
      const k = t / d, x = player.x + dx * k, z = player.z + dz * k, feet = feetY + (m.y - feetY) * k + 0.6;
      const q = new THREE.Vector3(x, feet + 1, z); // a new one each time: some walls remember which side a point was on
      solids(q, 0.08, feet);
      const hit = Math.hypot(q.x - x, q.z - z) > 0.002;
      if (!hit) leaving = false;
      else if (!leaving || t > 1.2) return false;
    }
    return true;
  }
  // Looks a few times a second. True while it sees the player, and for a moment after losing them.
  function aware(m, dt, player, feetY) {
    m.sawAgo = (m.sawAgo ?? Infinity) + dt; m.provoked = Math.max(0, (m.provoked || 0) - dt);
    if ((m.lookT = (m.lookT ?? 0) - dt) <= 0) {
      const range = m.mad ? MAD_RANGE[m.kind] : NOTICE[m.kind], d = Math.hypot(m.x - player.x, m.z - player.z);
      // A wolf only cares while the player is in or near its patch of woods.
      const trespass = isBear(m) || !Number.isFinite(m.hx) || Math.hypot(player.x - m.hx, player.z - m.hz) < PATCH + (m.mad ? 14 : 0);
      m.lookT = rnd(0.25, 0.4); m.sees = (m.provoked > 0 && d < SIGHT) || (trespass && d < range && canSee(m, player, feetY));
    }
    if (m.sees) { m.sawAgo = 0; m.lastX = player.x; m.lastZ = player.z; }
    const now = m.sawAgo < 1;
    if (now !== m.aware) {
      m.aware = now; m.path = []; m.rushT = m.recoverT = 0;
      m.roam = !now && Number.isFinite(m.lastX) ? { x: m.lastX, z: m.lastZ, t: 5, search: true } : null;
      m.roamWait = 0;
    }
    if (now) { m.mad = true; m.madT = 0; }
    else if (m.mad && (m.madT = (m.madT || 0) + dt) > 8) m.mad = false;
    return now;
  }
  // Hasn't noticed the player: checks where it last saw them, then just wanders about.
  function wander(m, dt) {
    m.bite = Math.max(0, m.bite - dt); m.howl = Math.max(0, m.howl - dt);
    if (m.howl > 0) return 0;
    if (m.path.length && (m.pathT -= dt) <= 0) m.path = [];
    if (!m.roam) {
      if ((m.roamWait -= dt) > 0) return 0;
      const a = m.ry + rnd(-1.8, 1.8), d = rnd(6, 13), x = m.x + Math.sin(a) * d, z = m.z + Math.cos(a) * d;
      const away = isBear(m) ? !inBearQuarter(x, z) : Number.isFinite(m.hx) && Math.hypot(x - m.hx, z - m.hz) > PATCH * 0.8;
      if (away) { m.ry = Math.atan2((isBear(m) ? -40 : m.hx) - m.x, (isBear(m) ? -40 : m.hz) - m.z) + rnd(-0.6, 0.6); m.roamWait = 0.1; return 0; }
      if (Math.hypot(x, z) > WORLD_R - 3 || inLair(x, z, m.k.size + 2) || blocked(x, z, m.k.size + 0.2)) { m.roamWait = 0.2; m.ry += 0.1; return 0; }
      m.roam = { x, z, t: 9 };
    }
    const q = m.roam;
    if ((q.t -= dt) <= 0 || Math.hypot(q.x - m.x, q.z - m.z) < 1) { m.roam = null; m.path = []; m.roamWait = rnd(1, 3.5); return 0; }
    return step(m, dt, q.x, q.z, m.k.speed * (q.search ? 0.65 : 0.35), q);
  }
  const inView = (x, z, player, yaw) => {
    const dx = x - player.x, dz = z - player.z, d = Math.hypot(dx, dz) || 1;
    return (dx * -Math.sin(yaw) + dz * -Math.cos(yaw)) / d > 0.45;
  };
  const inLair = (x, z, margin = 0) => forbidden
    ? forbidden(x, z, margin)
    : Math.hypot(x - lair.x, z - lair.z) < LAIR_R + margin;
  // Somewhere open, a little way off, that the player isn't looking at.
  function spot(m, player, yaw) {
    for (let i = 0; i < 24; i++) {
      let x, z;
      if (isBear(m)) { x = -rnd(6, WORLD_R - 4); z = -rnd(6, WORLD_R - 4); }
      else { if (!trunks.length) return false; const [tx, tz] = trunks[Math.floor(Math.random() * trunks.length)], a = rnd(0, 6.28); x = tx + Math.sin(a) * rnd(1.5, 3.5); z = tz + Math.cos(a) * rnd(1.5, 3.5); if (!wooded(trunks, x, z)) continue; }
      const d = Math.hypot(x - player.x, z - player.z);
      if (d < 24 || d > 70 || Math.hypot(x, z) > WORLD_R - 3 || inView(x, z, player, yaw) || inLair(x, z, m.k.size + 2) || blocked(x, z, m.k.size + 0.3)) continue;
      m.x = x; m.z = z; m.hx = x; m.hz = z; return true;
    }
    return false;
  }
  function comeOut(m, player, yaw) {
    if (!spot(m, player, yaw)) return false;
    // Sometimes a much bigger one: tougher and harder-hitting.
    const bigChance = Math.min(0.6, 0.28 + Math.max(0, nightNo - 3) * 0.07);
    sizeUp(m, easy && !isBear(m) ? EASY.size : Math.random() < bigChance ? rnd(1.35, 1.55 + Math.min(0.2, Math.max(0, nightNo - 4) * 0.04)) : 1);
    Object.assign(m, { out: true, dead: 0, hp: m.k.hp * m.f * m.f * (easy ? EASY.hp : 1), path: [], kick: 0, bite: 0, howl: 0, spawnRise: 1.25, biteWait: 0.5, talk: rnd(1.5, 4), away: 0, turn: 0, detour: 0, rushT: 0, recoverT: 0, rushHit: false, stallTime: 0, areaX: undefined,
      sawAgo: Infinity, lookT: 0, sees: false, aware: false, mad: false, madT: 0, lastX: undefined, roam: null, roamWait: rnd(0, 1) });
    m.ry = rnd(0, 6.28); put(m);
    if (!isBear(m) && Math.random() < 0.22) howl(m);
    return true;
  }
  function sizeUp(m, f) { m.f = f; m.root.scale.setScalar(m.base * f); }
  function howl(m) { if (!night) return; m.howl = 2.6; playHowl(m, m.voice); }

  // One step toward (tx, tz), round anything in the way. Returns how far it got.
  function step(m, dt, tx, tz, speed, player) {
    if (easy) speed *= EASY.speed;
    if (m.path.length && Math.hypot(m.path[0].x - m.x, m.path[0].z - m.z) < 0.5) m.path.shift();
    const q = m.path[0]; if (q) { tx = q.x; tz = q.z; }
    if (m.detour > 0 && (m.detour -= dt) <= 0) m.turn = 0;
    const dir = Math.atan2(tx - m.x, tz - m.z) + m.turn, st = speed * dt, ox = m.x, oz = m.z;
    // Rushes are fast enough to cross a thin building wall during a long frame. Sweep them in short pieces so
    // pushOut always catches the near face instead of finding the dog already inside (or beyond) the wall.
    const pieces = Math.max(1, Math.ceil(st / 0.16)), piece = st / pieces;
    for (let n = 0; n < pieces; n++) {
      const px = m.x, pz = m.z;
      p.set(px + Math.sin(dir) * piece, m.y + 1.7, pz + Math.cos(dir) * piece);
      solids(p, m.k.size, m.y);
      for (const o of all) {
        if (o === m || !o.out || o.dead) continue;
        const ex = p.x - o.x, ez = p.z - o.z, e = Math.hypot(ex, ez), min = m.k.size + o.k.size + 0.25;
        if (e < min && e > 1e-4) { p.x = o.x + ex / e * min; p.z = o.z + ez / e * min; }
      }
      // Separation from another animal must not shove this one through the wall we just resolved.
      solids(p, m.k.size, m.y);
      // The Yeti's cave and its tunnel are his: reject any step across the mouth.
      if (inLair(p.x, p.z, m.k.size + 0.2)) { p.x = px; p.z = pz; }
      const far = Math.hypot(p.x, p.z); if (far > WORLD_R) { p.x *= WORLD_R / far; p.z *= WORLD_R / far; }
      m.x = p.x; m.z = p.z;
    }
    const gone = Math.min(Math.hypot(m.x - ox, m.z - oz), st * 1.5);
    if (mobStalled(m, ox, oz, st, dt, 0.35)) {
      const r = finder.find(m.x, m.z, player.x, player.z);
      if (r === null) m.stallTime = 0.35; // look again in a moment
      else if (r.path.length) { m.path = r.path; m.pathT = 5; m.turn = 0; }
      else { m.turn = rnd(1.2, 2.2) * (Math.random() < 0.5 ? -1 : 1); m.detour = rnd(0.6, 1.2); }
    }
    m.ry = angTo(m.ry, dir, Math.min(1, dt * (isBear(m) ? 5 : 9)));
    return gone;
  }

  function pose(m, dt, went) {
    const { k } = m, pace = dt > 0 ? went / dt : 0, dog = !isBear(m);
    m.go = (m.go || 0) + (Math.min(1, pace / k.speed) - (m.go || 0)) * Math.min(1, dt * 9);
    m.stride += went * k.legLen; m.t += dt;
    if (dog && went > 0) {
      m.stepDist += went;
      if (m.stepDist >= 0.85) { m.stepDist %= 0.85; playDogStep(m); }
    }
    const go = m.go, s = m.stride;
    // Dogs gallop, front pair then back pair; the bear lumbers, legs crossing over.
    const beat = dog ? [0, 0.5, 2.7, 3.2] : [0, Math.PI, Math.PI * 1.25, Math.PI * 0.25];
    m.hips.forEach((h, i) => { h.rotation.x = Math.sin(s + beat[i]) * (dog ? 0.85 : 0.5) * go; });
    m.knees.forEach((n, i) => { n.rotation.x = Math.max(0, Math.cos(s + beat[i])) * 1.1 * go; });
    const lunge = m.bite > 0 ? Math.sin(m.bite / 0.4 * Math.PI) : 0, up = THREE.MathUtils.smoothstep(Math.min(m.howl, 2.6 - m.howl), 0, 0.35);
    m.body.position.set(0, (dog ? Math.abs(Math.sin(s * 0.5 + 0.4)) * 0.1 : Math.abs(Math.sin(s)) * 0.04) * go + lunge * 0.1, lunge * (dog ? 0.4 : 0.35));
    m.body.rotation.set((dog ? Math.sin(s + 1) * 0.09 * go : 0) - lunge * (dog ? 0.15 : 0.25), 0, dog ? 0 : Math.sin(s) * 0.06 * go);
    m.head.rotation.x = m.headX - up * 0.95 + lunge * 0.35 + (1 - up) * (go * 0.12 + Math.sin(m.t * 2) * 0.03);
    if (m.tail) { m.tail.rotation.x = m.tailX + go * 0.35; m.tail.rotation.y = Math.sin(m.t * 5) * 0.12; }
    const rise = m.spawnRise > 0 ? THREE.MathUtils.smoothstep(1.25 - m.spawnRise, 0, 1.25) : 1;
    m.root.position.set(m.x, m.y - (1 - rise) * (k.top + 0.45), m.z); m.root.rotation.set(0, m.ry, 0);
  }

  function fallen(m, dt) { // over on its side, or right onto its back, then down into the snow
    m.dead += dt;
    const { k } = m, fall = Math.min(1, m.dead / 0.45), sink = THREE.MathUtils.clamp((m.dead - 1.1) / 1.4, 0, 1);
    applyDeathPose(m.root, m, fall);
    const rest = Math.abs(m.fallX ?? 0) > 2 ? k.over : k.side;
    m.root.position.set(m.x, m.y + rest * fall + Math.sin(fall * Math.PI) * 0.2 - sink * (rest + k.top + 0.3), m.z);
    if (m.dead > 2.6) hide(m);
  }

  function hunt(m, dt, player, feetY) {
    const { k } = m;
    let dx = player.x - m.x, dz = player.z - m.z, d = Math.hypot(dx, dz);
    let went = 0;
    m.biteWait -= dt; m.bite = Math.max(0, m.bite - dt); m.howl = Math.max(0, m.howl - dt);
    if (m.path.length && ((m.pathT -= dt) <= 0 || d < 3)) m.path = [];
    if (m.kick > 0) {
      m.kick -= dt;
      const ox = m.x, oz = m.z;
      p.set(m.x + m.kx * dt * 6, m.y + 1.7, m.z + m.kz * dt * 6); solids(p, k.size, m.y);
      if (inLair(p.x, p.z, k.size + 0.2)) { p.x = ox; p.z = oz; }
      m.x = p.x; m.z = p.z;
    } else if (m.howl > 0 && d > 6) {
      m.ry = angTo(m.ry, Math.atan2(dx, dz), Math.min(1, dt * 4)); // stands and howls first
    } else if (!isBear(m)) {
      // A husky lines up, commits to a point well beyond the player, then needs a moment to swing around.
      // Its target stays fixed during the rush, so sidestepping works and it cannot brake at the player's feet.
      if (m.rushT > 0) {
        m.rushT -= dt;
        went = step(m, dt, m.rushX, m.rushZ, k.rush * (m.voice * 0.12 + 0.94), player);
        if (m.rushT <= 0 || Math.hypot(m.rushX - m.x, m.rushZ - m.z) < 0.8) {
          m.rushT = 0; m.recoverT = rnd(0.7, 1.15); m.path = [];
          const side = Math.random() < 0.5 ? -1 : 1;
          m.recoverX = m.x + Math.sin(m.ry) * 7 + Math.cos(m.ry) * side * 4;
          m.recoverZ = m.z + Math.cos(m.ry) * 7 - Math.sin(m.ry) * side * 4;
        }
      } else if (m.recoverT > 0) {
        m.recoverT -= dt;
        went = step(m, dt, m.recoverX, m.recoverZ, k.speed * 0.82, player);
      } else if (d < 10.5 && d > 0.01) {
        const nx = dx / d, nz = dz / d;
        m.rushX = player.x + nx * rnd(6.5, 8.5); m.rushZ = player.z + nz * rnd(6.5, 8.5);
        m.rushT = rnd(1.45, 1.8) / (easy ? EASY.speed : 1); m.rushHit = false; m.path = [];
        went = step(m, dt, m.rushX, m.rushZ, k.rush * (m.voice * 0.12 + 0.94), player);
      } else {
        went = step(m, dt, player.x, player.z, k.speed * 0.82, player);
      }
    } else if (d > k.stop) went = step(m, dt, player.x, player.z, k.speed, player);
    else m.ry = angTo(m.ry, Math.atan2(dx, dz), Math.min(1, dt * 8));
    dx = player.x - m.x; dz = player.z - m.z; d = Math.hypot(dx, dz);
    const canBite = isBear(m) || (m.rushT > 0 && !m.rushHit);
    if (canBite && m.sees && d < k.reach && m.biteWait <= 0 && attackWait <= 0 && Math.abs(feetY - m.y) < 1.3 && !blocked(m.x + dx * 0.6, m.z + dz * 0.6, 0.05)) {
      m.biteWait = rnd(...k.wait); attackWait = 0.4; m.bite = 0.4; m.talk = rnd(1, 2.5);
      m.rushHit = true;
      if (isBear(m)) playBearRoar(m); else playSnarl(m, m.voice, true);
      onAttack(Math.round(k.damage * m.f ** 1.5 * (easy ? EASY.damage : 1)), dx / (d || 1), dz / (d || 1), k.shove, m.root, m.kind);
    }
    if ((m.talk -= dt) <= 0) {
      m.talk = rnd(1.8, 4.5);
      if (isBear(m)) (Math.random() < 0.35 ? playBearRoar : playBearGrowl)(m);
      else if (d < 26) (d < 8 && Math.random() < 0.4 ? playSnarl : playBark)(m, m.voice);
    }
    return went;
  }

  // Now and then a dog that isn't busy with the player goes after a rabbit nearby instead. Returns how far it ran,
  // or null when it isn't chasing one.
  function chaseRabbit(m, dt, d) {
    if (isBear(m) || !rabbits) return null;
    if (!m.prey) {
      if (m.rushT > 0 || m.recoverT > 0) return null;
      if ((m.hungry = (m.hungry ?? rnd(1, 4)) - dt) > 0) return null;
      m.hungry = rnd(3, 7);
      if (d < 7 || m.howl > 0 || Math.random() < 0.35) return null;
      let best = null, bd = 30;
      for (const r of rabbits.list) { const e = Math.hypot(r.x - m.x, r.z - m.z); if (!r.dead && e < bd && !inLair(r.x, r.z, 0.5)) { best = r; bd = e; } }
      if (!best) return null;
      m.prey = best; m.preyT = rnd(6, 13); m.path = []; m.rushT = m.recoverT = 0;
    }
    const r = m.prey, e = Math.hypot(r.x - m.x, r.z - m.z);
    if (r.dead || (m.preyT -= dt) <= 0 || d < 4.5 || m.kick > 0) { m.prey = null; m.hungry = rnd(5, 10); m.path = []; return null; }
    m.bite = Math.max(0, m.bite - dt); m.howl = 0;
    if (m.path.length && ((m.pathT -= dt) <= 0 || e < 3)) m.path = [];
    if (e < 1.15) {
      rabbits.maul(r); m.bite = 0.4; playSnarl(m, m.voice, true);
      m.prey = null; m.hungry = rnd(10, 20); m.talk = rnd(1.5, 3);
      return 0;
    }
    if ((m.talk -= dt) <= 0) { m.talk = rnd(1.8, 4.5); if (d < 26) playBark(m, m.voice); }
    return step(m, dt, r.x, r.z, m.k.speed * (m.voice * 0.3 + 0.7), r);
  }

  const load = (s) => {
    const list = Array.isArray(s?.nightAnimals) ? s.nightAnimals : [];
    all.forEach((m, i) => {
      // Older saves stored eight dogs before the two bears. Keep the old bear
      // slots mapped to bears after shrinking the nightly dog pool.
      const o = list.length < BEARS ? undefined : isBear(m) ? list[list.length - BEARS + i - DOGS] : i < list.length - BEARS ? list[i] : undefined; // bears are always the last entries
      if (!o || ![o.x, o.z].every(Number.isFinite)) { if (s?.nightAnimals) hide(m); return; }
      if (inLair(o.x, o.z, m.k.size + 0.2)) { hide(m); return; }
      const was = m.out;
      m.out = true; m.x = o.x; m.z = o.z; m.ry = Number.isFinite(o.ry) ? o.ry : 0;
      sizeUp(m, Number.isFinite(o.f) ? THREE.MathUtils.clamp(o.f, EASY.size, 1.8) : 1);
      m.hp = Number.isFinite(o.hp) ? Math.min(m.k.hp * m.f * m.f, o.hp) : m.k.hp * m.f * m.f; m.dead = Number.isFinite(o.dead) ? Math.max(0, o.dead) : 0;
      if (!was) Object.assign(m, { kick: 0, bite: 0, howl: 0, spawnRise: 0, biteWait: 1, talk: rnd(1, 3), away: 0, turn: 0, detour: 0, rushT: 0, recoverT: 0, rushHit: false });
      m.path = []; m.areaX = undefined; m.mad = o.mad === true; m.madT = 0; m.hx = Number.isFinite(o.hx) ? o.hx : m.x; m.hz = Number.isFinite(o.hz) ? o.hz : m.z;
      if (isBear(m) && !inBearQuarter(m.x, m.z)) { hide(m); return; }
      for (const k of ['fallX', 'fallZ', 'fallYaw', 'fallTwist']) if (Number.isFinite(o[k])) m[k] = o[k];
      put(m);
    });
  };
  load(saved);
  if (Number.isInteger(saved?.dogsTonight)) dogsTonight = saved.dogsTonight;

  return {
    restore: load,
    get dogs() { return all.filter((m) => !isBear(m) && m.out && !m.dead); },
    save: () => ({ dogsTonight, nightAnimals: all.map((m) => (m.out ? { x: +m.x.toFixed(2), z: +m.z.toFixed(2), ry: +m.ry.toFixed(2), hp: m.hp, dead: +m.dead.toFixed(2), mad: m.mad === true, f: m.f, hx: m.hx, hz: m.hz,
      fallX: m.fallX, fallZ: m.fallZ, fallYaw: m.fallYaw, fallTwist: m.fallTwist } : null)) }),
    // Gone for now (the player died or jumped elsewhere); more turn up after a while if it's still night.
    calm() { for (const m of all) hide(m); dogWait = rnd(...DOG_WAIT); bearWait = rnd(...BEAR_WAIT); },
    punch(ray, damage, maxT) {
      let best = null, bestT = maxT;
      for (const m of all) {
        if (!m.out || m.dead || passed(m)) continue;
        for (const f of [m.k.back, 0, m.k.front]) { // along its whole length
          tmp.set(m.x + Math.sin(m.ry) * f, m.y + m.k.mid * m.f, m.z + Math.cos(m.ry) * f).sub(ray.origin);
          const t = tmp.dot(ray.direction); if (t < 0 || t > bestT) continue;
          tmp.addScaledVector(ray.direction, -t);
          const aimPad = isBear(m) ? 0.18 : DOG_HIT_PAD;
          if (Math.hypot(tmp.x, tmp.z) < m.k.size * m.f + aimPad && Math.abs(tmp.y) < m.k.mid * m.f + aimPad) { best = m; bestT = t; }
        }
      }
      if (!best) return null;
      const m = best, bearHit = isBear(m), len = Math.hypot(ray.direction.x, ray.direction.z) || 1;
      struck(m);
      m.hp -= damage; m.howl = 0;
      m.sees = true; m.lookT = 0.4; m.provoked = 10; m.mad = true; m.madT = 0; // it knows who did that
      m.kx = ray.direction.x / len; m.kz = ray.direction.z / len; m.kick = bearHit ? 0.06 : 0.2;
      const killed = m.hp <= 0;
      if (killed) { m.dead = 0.001; chooseDeathPose(m, m.ry - Math.PI, m.kind); } // falls from the way it was facing
      if (bearHit) playBearGroan(m, killed); else if (killed) quietDog(m); else playYelp(m, m.voice);
      return { killed, bear: bearHit, x: m.x, y: m.y, z: m.z };
    },
    confine(fn) { all.forEach(fn); },
    pushOut(q, radius, feetY) {
      for (const m of all) {
        if (!m.out || m.dead || feetY > m.y + m.k.top * m.f || feetY + 1.7 < m.y) continue;
        const sx = Math.sin(m.ry), sz = Math.cos(m.ry), t = THREE.MathUtils.clamp((q.x - m.x) * sx + (q.z - m.z) * sz, m.k.back, m.k.front);
        const cx = m.x + sx * t, cz = m.z + sz * t, dx = q.x - cx, dz = q.z - cz, d = Math.hypot(dx, dz), min = m.k.r * m.f + radius;
        if (d >= min || d < 1e-4) continue;
        const x0 = m.x, z0 = m.z;
        shoulder(q, m, dx / d, dz / d, min - d, { give: isBear(m) ? 0.45 : 0.8, feet: m.y, size: m.k.size }); // a bear is a lot to shift
        if (inLair(m.x, m.z, m.k.size + 0.2)) { m.x = x0; m.z = z0; }
      }
    },
    update(dt, player, yaw, feetY, hours, active, nightNumber = Infinity) {
      night = hours >= 20 || hours < 5; // they only howl in the dark
      easy = nightNumber <= EASY_NIGHTS;
      nightNo = Number.isFinite(nightNumber) ? nightNumber : 1;
      const later = Math.max(0, nightNo - EASY_NIGHTS);
      group.visible = active;
      if (!active) { for (const m of all) if (m.out) hide(m); dogWait = Math.max(dogWait, 4); return; } // they lose track of a player who leaves
      attackWait -= dt;
      if ((dogWait -= dt) <= 0) {
        const about = all.filter((o) => !isBear(o) && o.out).length;
        const m = about < Math.min(DOGS, DOGS_OUT + Math.floor(later / 2)) && all.find((o) => !isBear(o) && !o.out);
        const out = m && comeOut(m, player, yaw);
        dogWait = out || !m ? rnd(...DOG_WAIT) / (1 + later * 0.25) : 3;
      }
      if ((bearWait -= dt) <= 0) {
        bearWait = rnd(...BEAR_WAIT);
        const bear = all.filter((o) => isBear(o) && o.out).length < (later >= 3 ? BEARS : BEARS_OUT) && all.find((o) => isBear(o) && !o.out);
        if (bear && Math.random() < BEAR_CHANCE && !comeOut(bear, player, yaw)) bearWait = 3;
      }
      if ((howlWait -= dt) <= 0) { // now and then one further off stops to howl
        howlWait = rnd(25, 45);
        const m = all.find((o) => !isBear(o) && o.out && !o.dead && !o.howl && !o.aware && Math.hypot(o.x - player.x, o.z - player.z) > 9);
        if (m) howl(m);
      }
      const frameDt = dt;
      for (const m of all) {
        if (!m.out) continue;
        const dt = frameDt * slowOf(m);
        if (easy && isBear(m)) { hide(m); continue; }
        if (m.dead) { fallen(m, dt); continue; }
        if (m.spawnRise > 0) {
          m.spawnRise = Math.max(0, m.spawnRise - dt);
          pose(m, dt, 0);
          continue;
        }
        const dx = m.x - player.x, dz = m.z - player.z, d = Math.hypot(dx, dz) || 1;
        let went = 0;
        // Far off and out of sight: gone again, to turn up somewhere else another time.
        if (d > 85 && !m.aware && !inView(m.x, m.z, player, yaw)) { hide(m); continue; }
        const knows = aware(m, dt, player, feetY);
        went = chaseRabbit(m, dt, d) ?? (knows ? hunt(m, dt, player, feetY) : wander(m, dt));
        m.y += (heightAt(m.x, m.z) - m.y) * Math.min(1, dt * 14);
        pose(m, dt, went);
      }
    },
  };
}
