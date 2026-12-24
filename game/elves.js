// Santa's elves in the factory hall: some wander about between the machines, some work at the conveyor belts.
// The first time the player comes in, they all carry on for a second, then stop dead, turn and stare at them.
import { ahead } from './ahead.js';
import { struck, slowOf, passed } from './slow.js';
import * as THREE from 'three';
import { bake } from './bake.js';
import { buildElf } from './enemies.js';
import { audioCtx, playDeathCry, soundAt } from './sound.js';
import { createGuards } from './guards.js';
import { createArchers } from './archers.js';
import { FACTORY } from './factory.js';
import { chooseDeathPose, applyDeathPose } from './deathpose.js';
import { stagger, reelStep, applyLean, softArms } from './stagger.js';
import { makeTool, TOOLS, TOOL_DAMAGE, FIST } from './elftools.js';

let onHit = null;
export const setOnElfHit = (fn) => { onHit = fn; }; // onHit(damage, elf group): a factory elf landed a blow

// A shouted word from an elf ("Hey!", "Get him!", "Yaaah!", "Stop!"): a voice-like pulse source with breath noise,
// shaped by three vowel formants that glide between vowels, so it sounds like a person yelling rather than a tone.
const VOW = { ah: [850, 1250, 2700], eh: [560, 1900, 2600], ee: [330, 2300, 3000], oh: [520, 900, 2500], ih: [420, 2000, 2650], oo: [360, 950, 2400] };
const WORDS = [
  { v: ['eh', 'ee'], h: true, d: 0.42 },            // "Hey!"
  { v: ['eh', 'ih'], h: false, d: 0.5, k: true },   // "Get 'im!"
  { v: ['ee', 'ah', 'ah'], h: false, d: 0.7 },      // "Yaaah!"
  { v: ['oh', 'ah'], h: false, d: 0.45, s: true },  // "Stop!"
  { v: ['ah', 'oo'], h: true, d: 0.6 },             // "Hoo-ah!"
];
let noiseBuf = null;
function elfYell(vol, at = null) {
  const a = audioCtx(); if (!a || vol < 0.01) return;
  const w = WORDS[Math.floor(Math.random() * WORDS.length)];
  const t = a.currentTime + 0.01, dur = w.d * (0.85 + Math.random() * 0.35), f0 = 170 + Math.random() * 190;
  const out = a.createGain(); out.gain.value = vol;
  out.connect(soundAt(at)); // from the elf who shouted
  // Voice source: sawtooth with pitch shout-contour (up then falling) plus jitter.
  const o = a.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(f0 * 0.85, t); o.frequency.linearRampToValueAtTime(f0 * 1.2, t + dur * 0.25); o.frequency.linearRampToValueAtTime(f0 * 0.75, t + dur);
  const vib = a.createOscillator(), vg = a.createGain(); vib.frequency.value = 4 + Math.random() * 2; vg.gain.value = f0 * 0.015;
  vib.connect(vg).connect(o.frequency);
  // Breath noise for the "h"/"s" and a raspy edge.
  if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const n = a.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
  const voiced = a.createGain(), breath = a.createGain();
  const v0 = w.h || w.s ? t + 0.07 : t;
  voiced.gain.setValueAtTime(0, t); voiced.gain.linearRampToValueAtTime(1, v0 + 0.03); voiced.gain.setValueAtTime(1, t + dur * 0.7); voiced.gain.linearRampToValueAtTime(0, t + dur);
  breath.gain.setValueAtTime(w.h || w.s ? 0.9 : 0.25, t); breath.gain.linearRampToValueAtTime(0.25, v0 + 0.03); breath.gain.linearRampToValueAtTime(0, t + dur);
  if (w.k) { voiced.gain.setValueAtTime(0, t + dur * 0.55); voiced.gain.linearRampToValueAtTime(1, t + dur * 0.6); } // the stop in "get 'im"
  // Soften the buzzy source like a throat does, and let the voice crack and rasp a little.
  const throat = a.createBiquadFilter(); throat.type = 'lowpass'; throat.frequency.value = 2800; throat.Q.value = 0.5;
  const rasp = a.createOscillator(), rg = a.createGain(), ra = a.createGain(); rasp.type = 'triangle'; rasp.frequency.value = 23 + Math.random() * 12; rg.gain.value = 0.25; ra.gain.value = 0.75;
  rasp.connect(rg).connect(ra.gain); rasp.start(t); rasp.stop(t + dur + 0.05);
  o.connect(throat).connect(ra).connect(voiced); n.connect(breath);
  const src = a.createGain(); voiced.connect(src); breath.connect(src);
  // Formants gliding through the word's vowels.
  [1, 0.6, 0.3].forEach((amp, i) => {
    const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = [5, 8, 10][i];
    w.v.forEach((v, j) => bp.frequency.linearRampToValueAtTime(VOW[v][i], t + dur * (j / Math.max(1, w.v.length - 1)) * 0.8 + 0.02));
    bp.frequency.setValueAtTime(VOW[w.v[0]][i], t);
    const g = a.createGain(); g.gain.value = amp * 3; src.connect(bp).connect(g).connect(out);
  });
  o.start(t); vib.start(t); n.start(t);
  for (const x of [o, vib, n]) x.stop(t + dur + 0.05);
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const angTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
// Entrance timeline: they stop and stare (1s), the player looks back as bars drop over the door, turns round again,
// and half a second later they charge.
const STARE_STOP = 1.0, STARE_END = 6.1;

// The player's own elves (the drawn ones from enemies.js), baked so each costs only a few draw calls.
const VARIANTS = [
  { skin: 0xffeaa8, flop: 1 },
  { skin: 0xffe48a, hair: 0xf2c84b, longHair: true, browTilt: 0.3, flop: -1 },
  { skin: 0xb07a4e, hair: 0x1a1410, flop: 0.6 },
  { skin: 0xf3c89a, hair: 0x15110e, longHair: true, flop: -0.8 },
];
function template(o) {
  const { root, body } = buildElf(o);
  const arms = body.children.filter((c) => c.userData.idlePart === 'arm');
  // Gather each leg (trouser leg, shoe, curled toe) under a hip pivot so it can swing when walking.
  const legs = [-1, 1].map((s) => {
    const hip = new THREE.Group(); hip.position.set(s * 0.09, 0.33, 0); hip.userData.idlePart = 'leg';
    for (const c of root.children.filter((c) => c !== body && c.isMesh && Math.abs(c.position.x - s * 0.09) < 0.02)) {
      hip.add(c); c.position.sub(hip.position);
    }
    root.add(hip);
    return hip;
  });
  for (const a of [...arms, ...legs]) bake(a);
  bake(root, [...arms, ...legs]);
  root.userData.crowd = true; // every elf made from this one is drawn together with the others (gfx.js)
  return root;
}

// The four elf looks, built once and shared (clone them to place an elf).
let lookCache = null;
export const elfLooks = () => (lookCache ??= VARIANTS.map((o, i) => early[i] || template(o)));
const early = [];
VARIANTS.forEach((o, i) => ahead(() => { if (!lookCache) early[i] = template(o); }));
export { elfYell };

// Ray test against an elf standing at pos (scale k): a tall capsule from the shoes to well up the hat. root: the
// elf itself, if it may be leaning (they tip forward as they run). Returns the hit distance or null.
const segA = new THREE.Vector3(), segB = new THREE.Vector3(), onRay = new THREE.Vector3(), onSeg = new THREE.Vector3();
export function rayHitsElf(ray, pos, k = 1, maxT = Infinity, root = null) {
  segA.set(0, 0.25 * k, 0); segB.set(0, 1.4 * k, 0);
  if (root) { segA.applyQuaternion(root.quaternion); segB.applyQuaternion(root.quaternion); }
  segA.add(pos); segB.add(pos);
  const d2 = ray.distanceSqToSegment(segA, segB, onRay, onSeg);
  const t = onRay.distanceTo(ray.origin);
  return d2 < (0.3 * k) ** 2 && t <= maxT ? t : null;
}

export function createElves(interior, solids, circles, benches = []) {
  const looks = elfLooks();
  // Walkable test: not inside any machine, belt, column or wall (with a margin).
  const clear = (x, z, m = 0.45) => {
    if (x < -30 || x > 30 || z < -150 || z > 11.8) return false; // the walls themselves are among the solids
    for (const s of solids) if (x > s[0] - m && x < s[1] + m && z > s[2] - m && z < s[3] + m) return false;
    for (const [cx, cz, cr] of circles) if (Math.hypot(x - cx, z - cz) < cr + m) return false;
    return true;
  };
  const pathClear = (x0, z0, x1, z1) => {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.35);
    for (let i = 1; i <= n; i++) if (!clear(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n)) return false;
    return true;
  };
  // A walkability grid over the hall (quarter-metre cells) for finding a way round the machines.
  // BODY: how close they get to things. A little slimmer than the player, so they fit through every gap the player does.
  const BODY = 0.22, CELL = 0.25, GX0 = -30, GZ0 = -150, NX = 240, NZ = 648;
  const free = new Uint8Array(NX * NZ), dist = new Int32Array(NX * NZ).fill(-1), queue = new Int32Array(NX * NZ);
  free.fill(1);
  const block = (x0, x1, z0, z1, hit) => { // mark the cells whose middle is inside
    const i0 = Math.max(0, Math.ceil((x0 - GX0) / CELL - 0.5)), i1 = Math.min(NX - 1, Math.floor((x1 - GX0) / CELL - 0.5));
    const j0 = Math.max(0, Math.ceil((z0 - GZ0) / CELL - 0.5)), j1 = Math.min(NZ - 1, Math.floor((z1 - GZ0) / CELL - 0.5));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!hit || hit(GX0 + (i + 0.5) * CELL, GZ0 + (j + 0.5) * CELL)) free[j * NX + i] = 0;
  };
  for (const s of solids) block(s[0] - BODY, s[1] + BODY, s[2] - BODY, s[3] + BODY);
  for (const [cx, cz, cr] of circles) { const q = cr + BODY; block(cx - q, cx + q, cz - q, cz + q, (x, z) => Math.hypot(x - cx, z - cz) < q); }
  const cellOf = (x, z) => {
    const i = Math.floor((x - GX0) / CELL), j = Math.floor((z - GZ0) / CELL);
    return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i;
  };
  const freeAt = (x, z) => { const c = cellOf(x, z); return c >= 0 && free[c] === 1; };
  const sightClear = (x0, z0, x1, z1) => { // straight line over free cells only
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (CELL * 0.7));
    for (let i = 1; i < n; i++) if (!freeAt(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n)) return false;
    return true;
  };
  let flowCell = -2, flowT = 0;
  // Distances (in cells) from the player to every free cell.
  const buildFlow = (px, pz) => {
    dist.fill(-1);
    const c0 = cellOf(px, pz); if (c0 < 0) return;
    let head = 0, tail = 0; dist[c0] = 0; queue[tail++] = c0;
    if (!free[c0]) { // up on a bench or belt, or squeezed against something: lead to the nearest open floor around the player
      const ci = c0 % NX, cj = (c0 - ci) / NX;
      for (let r = 1, last = 24; r <= last; r++) for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= NX || j >= NZ) continue;
        const c = j * NX + i;
        if (free[c] && dist[c] < 0) { dist[c] = 0; queue[tail++] = c; last = Math.min(last, r + 1); }
      }
    }
    while (head < tail) {
      const c = queue[head++], i = c % NX, j = (c - i) / NX, d = dist[c] + 1;
      if (i > 0 && free[c - 1] && dist[c - 1] < 0) { dist[c - 1] = d; queue[tail++] = c - 1; }
      if (i < NX - 1 && free[c + 1] && dist[c + 1] < 0) { dist[c + 1] = d; queue[tail++] = c + 1; }
      if (j > 0 && free[c - NX] && dist[c - NX] < 0) { dist[c - NX] = d; queue[tail++] = c - NX; }
      if (j < NZ - 1 && free[c + NX] && dist[c + NX] < 0) { dist[c + NX] = d; queue[tail++] = c + NX; }
    }
  };
  // The neighbouring cell nearest the player, or -1 if none is nearer.
  const nextCell = (c) => {
    const i = c % NX, j = (c - i) / NX;
    let best = dist[c] >= 0 ? dist[c] : 1e9, to = -1;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= NX || nj >= NZ) continue;
      const n = nj * NX + ni;
      if (!free[n] || dist[n] < 0) continue;
      if (di && dj && free[c] && (!free[j * NX + ni] || !free[nj * NX + i])) continue; // no cutting corners
      const dd = dist[n] + (di && dj ? 0.4 : 0);
      if (dd < best) { best = dd; to = n; }
    }
    return to;
  };
  // Direction an elf at (x, z) should run to get round things toward the player, or null if it has no route.
  // It heads for the furthest of the next few cells on the way that it can run straight to.
  const flowDir = (x, z, out) => {
    let c = cellOf(x, z), found = false; if (c < 0) return null;
    for (let k = 0; k < 8; k++) {
      c = nextCell(c); if (c < 0) break;
      const i = c % NX, cx = GX0 + (i + 0.5) * CELL, cz = GZ0 + ((c - i) / NX + 0.5) * CELL;
      if (k && !sightClear(x, z, cx, cz)) break;
      out.x = cx - x; out.z = cz - z; found = true;
    }
    if (!found) return null;
    const l = Math.hypot(out.x, out.z) || 1; out.x /= l; out.z /= l;
    return out;
  };
  const fd = { x: 0, z: 0 };
  const rnd = (a, b) => a + Math.random() * (b - a);
  // How far down the hall an elf goes: only a few by the entrance, steadily more the deeper the player gets.
  const deepZ = () => 5 - 150 * Math.sqrt(Math.random());
  const randomSpot = () => {
    for (let k = 0; k < 80; k++) {
      const x = rnd(-27, 27), z = deepZ();
      if (z < FACTORY.ZB + 13 && Math.abs(x) < 6) continue; // the guards' carpet
      if (clear(x, z) && !elves.some((e) => Math.hypot(e.home.x - x, e.home.z - z) < 1.2)) return [x, z];
    }
    return null;
  };

  const elves = [], tools = new Map();
  const make = (x, z, yaw, worker) => {
    const g = looks[elves.length % looks.length].clone();
    g.rotation.order = 'YXZ';
    const body = g.children.find((c) => c.type === 'Group');
    const arms = body.children.filter((c) => c.userData.idlePart === 'arm').sort((p, q) => p.position.x - q.position.x);
    for (const a of arms) a.userData.baseZ = a.rotation.z;
    const legs = g.children.filter((c) => c.userData.idlePart === 'leg').sort((p, q) => p.position.x - q.position.x);
    g.scale.setScalar(0.95 + Math.random() * 0.1);
    g.position.set(x, 0, z); g.rotation.y = yaw;
    interior.add(g);
    // About one in three carries a tool, which hits harder than a bare mitten.
    const tool = elves.length % 3 === 1 ? TOOLS[(elves.length / 3 | 0) % TOOLS.length] : null;
    if (tool) {
      if (!tools.has(tool)) tools.set(tool, makeTool(tool));
      arms[1].add(tools.get(tool).clone()); // copies of one, so they are drawn together
    }
    elves.push({ g, arms, legs, worker, tool, hitT: rnd(0.3, 0.9), yaw, hp: 60, hurt: 0, dead: -1, home: { x, z, yaw }, tx: x, tz: z, wait: rnd(0, 2), speed: rnd(1.1, 1.6), run: rnd(3.75, 4.9),
      reach: rnd(0.95, 1.5), phase: rnd(0, 6), walking: false, st: -1, end: STARE_END, delay: rnd(0, 0.45), chargeDelay: rnd(0, 0.25), pitch: 0, tilt: 0 });
  };
  // Workers along the conveyor belts, facing them.
  for (const bx of [-7, 7]) for (const side of [-1, 1]) {
    let placed = 0;
    for (let k = 0; k < 120 && placed < 8; k++) {
      const x = bx + side * 1.75, z = deepZ();
      if (z > -7 || !clear(x, z, 0.3) || elves.some((e) => Math.hypot(e.home.x - x, e.home.z - z) < 3.5)) continue;
      make(x, z, side > 0 ? -Math.PI / 2 : Math.PI / 2, true); placed++;
    }
  }
  // Workers at the benches by the entrance: [x, z, yaw] spots handed in by the factory.
  for (const [x, z, yaw] of benches) make(x, z, yaw, true);
  // A loose crowd down the middle aisle, in plain view of the front door, so the stare is impossible to miss.
  for (const [x, z] of [[-1.6, 0.8], [1.9, 0.2], [0.2, -2], [-3.3, -2.6], [3.4, -3.2], [-1.5, -5], [1.6, -5.8], [-3, -8.2], [0.1, -8.8], [3.1, -9.4]]) {
    if (clear(x, z)) make(x, z, rnd(0, Math.PI * 2), false);
  }
  // Wanderers.
  while (elves.length < 100) { const s = randomSpot(); if (!s) break; make(s[0], s[1], rnd(0, Math.PI * 2), false); }

  const guards = createGuards(interior, looks, FACTORY.ZB, elfYell, clear);
  const archers = createArchers(interior, looks, FACTORY.ZB, solids); // up on the catwalk

  // stareT: time since the player came in (-1 = calm). After the stare they charge at the player.
  let stareT = -1, yellT = 0, passive = false;
  const cam = new THREE.Vector3();
  const step = (pos, dx, dz) => {
    if (clear(pos.x + dx, pos.z + dz, BODY)) { pos.x += dx; pos.z += dz; }
    else if (clear(pos.x + dx, pos.z, BODY)) pos.x += dx;
    else if (clear(pos.x, pos.z + dz, BODY)) pos.z += dz;
  };
  return {
    get staring() { return stareT >= 0 && stareT < STARE_END; },
    get angry() { return stareT >= STARE_END; },
    get stareTime() { return stareT; },
    get alarm() { return stareT >= STARE_END; }, // from the charge until the player leaves, however many elves are left
    // The player walked in: everyone back at their posts, working, then the stare begins.
    guards,
    // A punch along the ray: the nearest living elf in reach flinches and loses health. Returns null for a miss,
    // otherwise { killed, x, y, z } (where it fell, for the wrapping paper it drops).
    punch(ray, damage, maxT) {
      let best = null, bestT = maxT;
      for (const e of elves) {
        if (e.dead >= 0 || passed(e)) continue;
        const t = rayHitsElf(ray, e.g.position, e.g.scale.x, bestT, e.g);
        if (t !== null) { best = e; bestT = t; }
      }
      const guard = guards.target(ray, bestT, rayHitsElf);
      if (guard) return guards.hit(guard.q, ray, damage);
      if (!best) return null;
      const e = best, pos = e.g.position;
      struck(e);
      e.hp -= damage; e.hurt = 0.3;
      stagger(e, ray.direction);
      if (e.hp <= 0) {
        e.dead = 0; chooseDeathPose(e, Math.atan2(ray.direction.x, ray.direction.z));
        playDeathCry(1.25, 0.45, pos);
        return { killed: true, x: pos.x, y: 0, z: pos.z };
      }
      elfYell(0.12, pos);
      return { killed: false, x: pos.x, y: 0, z: pos.z };
    },
    // Everyone at work and nobody minding the player, until the next time they walk in the front door.
    get passive() { return passive; },
    calm() {
      stareT = -1; passive = true;
      guards.reset(true); archers.reset();
      for (const e of elves) {
        if (e.dead >= 0) continue;
        e.g.position.set(e.home.x, 0, e.home.z); e.g.rotation.set(0, e.home.yaw, 0); e.walking = false; e.tx = e.home.x; e.tz = e.home.z; e.pitch = e.tilt = 0;
        e.st = -1; e.end = STARE_END;
      }
    },
    stare() {
      stareT = 0; passive = false;
      guards.reset(); archers.reset();
      for (const e of elves) {
        if (e.dead >= 0) continue;
        e.g.position.set(e.home.x, 0, e.home.z); e.g.rotation.set(0, e.home.yaw, 0); e.walking = false; e.tx = e.home.x; e.tz = e.home.z; e.pitch = e.tilt = 0;
        // Only the elves near the entrance see the player come in; the ones further down notice them later.
        const near = e.home.z > -28; e.st = near ? 0 : -1; e.end = STARE_END;
      }
    },
    update(dt, p) {
      // In here without having come through the front door (a refresh or a new version): the hunt carries on.
      if (stareT < 0 && !passive) {
        stareT = STARE_END;
        for (const e of elves) if (e.dead < 0 && e.home.z > -28) e.st = e.end = 0;
      }
      guards.update(dt, p);
      if (stareT >= 0) stareT += dt;
      archers.update(dt, p, passive || stareT >= 0 && stareT < STARE_END);
      // While they chase, a random running elf yells every so often (quiet, a few at a time).
      if (stareT >= STARE_END && (yellT -= dt) <= 0) {
        yellT = 0.25 + Math.random() * 0.45;
        const e = elves[Math.floor(Math.random() * elves.length)];
        if (e && e.st >= e.end) elfYell(0.12, e.g.position);
      }
      cam.copy(p);
      // Refresh the route map when the player moves to another cell (at most a few times a second).
      if (stareT >= STARE_END) {
        flowT -= dt; const pc = cellOf(p.x, p.z);
        if (pc !== flowCell && flowT <= 0) { buildFlow(p.x, p.z); flowCell = pc; flowT = 0.2; }
      }
      for (let i = elves.length - 1; i >= 0; i--) {
        const e = elves[i];
        if (e.dead < 0) continue;
        e.g.resting = false;
        // Knocked flat: topple backwards, lie still, then sink into the snow.
        e.dead += dt;
        const k = Math.min(1, e.dead / 0.45);
        const sink = Math.max(0, Math.min(1, (e.dead - 1.15) / 1.35));
        applyDeathPose(e.g, e, k);
        const reel = reelStep(e, dt);
        step(e.g.position, reel.x, reel.z);
        applyLean(e.g, e.g.rotation.y, reel, 1 - k);
        e.g.position.y = Math.sin(k * Math.PI) * 0.15 - sink * 2.8;
        if (e.dead > 2.5) { e.g.removeFromParent(); elves.splice(i, 1); }
      }
      const frameDt = dt;
      for (const e of elves) {
        if (e.dead >= 0) continue;
        const g = e.g, pos = g.position;
        // Speed: far from the player they move every second or third frame, by as much as they missed. `resting` tells the
        // drawing (gfx.js) that nothing on them moved. Up close, or just hit, it is every frame.
        const far = Math.hypot(cam.x - pos.x, cam.z - pos.z), every = e.hurt > 0 ? 1 : far > 30 ? 3 : far > 16 && e.st < e.end ? 2 : 1;
        e.missed = (e.missed ?? 0) + frameDt; e.turn = (e.turn ?? elves.indexOf(e)) + 1;
        g.resting = every > 1 && e.turn % every !== 0;
        if (g.resting) continue;
        const dt = Math.min(0.1, e.missed) * slowOf(e); e.missed = 0;
        e.phase += dt;
        const reel = reelStep(e, dt, e.hurt > 0), go = reel.go;
        if (Math.abs(reel.x) + Math.abs(reel.z) > 1e-4) step(pos, reel.x, reel.z);
        const dxp = cam.x - pos.x, dzp = cam.z - pos.z, dp = Math.hypot(dxp, dzp);
        // An elf that hasn't seen the player yet notices them once they come close and charges straight away.
        if (stareT >= 0 && e.st < 0 && dp < 13) { e.st = 0; e.end = 0; e.chargeDelay = 0; }
        if (e.st >= 0) e.st += dt;
        const frozen = e.st >= STARE_STOP && e.st < e.end, angry = e.st >= e.end;
        const toward = Math.atan2(dxp, dzp);
        let walk = 0, work = 0, run = 0, punch = 0;
        if (frozen || (angry && e.st < e.end + e.chargeDelay)) {
          // Stop dead, turn and stare up at the player, head cocked.
          const k = smooth(STARE_STOP + e.delay, STARE_STOP + e.delay + 0.5, e.st);
          if (k > 0) g.rotation.y = angTo(g.rotation.y, toward, Math.min(1, dt * 6));
          e.pitch = k * -Math.atan2(cam.y - 1.0, Math.max(dp, 0.5));
          e.tilt = k * Math.sin(e.delay * 20) * 0.12;
        } else if (angry) {
          // Charge! Run at the player, then swing away once in reach.
          e.pitch *= Math.max(0, 1 - dt * 5); e.tilt = 0;
          if (dp > e.reach) {
            // Straight at the player when nothing is in the way, otherwise round the machines.
            let mx = dxp / dp, mz = dzp / dp;
            if (!sightClear(pos.x, pos.z, cam.x, cam.z) && flowDir(pos.x, pos.z, fd)) { mx = fd.x; mz = fd.z; }
            const st = Math.min(dp - e.reach, e.run * dt * go);
            step(pos, mx * st, mz * st);
            g.rotation.y = angTo(g.rotation.y, Math.atan2(mx, mz), Math.min(1, dt * 10));
            run = 1;
          } else { punch = 1; g.rotation.y = angTo(g.rotation.y, toward, Math.min(1, dt * 10)); }
          // A blow every so often while in reach (not if the player has jumped up out of it).
          if (dp < e.reach + 0.35 && cam.y < 2.9) { if ((e.hitT -= dt) <= 0) { e.hitT = e.tool ? rnd(1.1, 1.5) : rnd(0.8, 1.2); onHit?.(e.tool ? TOOL_DAMAGE[e.tool] : FIST, g); } }
          else e.hitT = Math.max(e.hitT, 0.35);
          // Shove apart from each other so they crowd round instead of stacking up.
          for (const o of elves) {
            if (o === e) continue;
            const ox = pos.x - o.g.position.x, oz = pos.z - o.g.position.z, od = Math.hypot(ox, oz);
            if (od < 0.7 && od > 1e-4) step(pos, ox / od * (0.7 - od) * 0.5, oz / od * (0.7 - od) * 0.5);
          }
        } else {
          e.pitch *= Math.max(0, 1 - dt * 4); e.tilt *= Math.max(0, 1 - dt * 4);
          if (e.worker) {
            work = 1;
            g.rotation.y = angTo(g.rotation.y, e.home.yaw, Math.min(1, dt * 4));
          } else if (e.walking) {
            const dx = e.tx - pos.x, dz = e.tz - pos.z, d = Math.hypot(dx, dz);
            if (d < 0.15) { e.walking = false; e.wait = rnd(0.6, 2.5); }
            else {
              const st = Math.min(d, e.speed * dt);
              pos.x += dx / d * st; pos.z += dz / d * st;
              g.rotation.y = angTo(g.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 8));
              walk = 1;
            }
          } else if ((e.wait -= dt) <= 0) {
            for (let k = 0; k < 12; k++) {
              const a = rnd(0, Math.PI * 2), r = rnd(3, 14), x = pos.x + Math.sin(a) * r, z = pos.z + Math.cos(a) * r;
              if (Math.abs(z - e.home.z) > 10) continue; // stay in their own part of the hall, so the crowd stays thickest at the far end
              if (clear(x, z) && pathClear(pos.x, pos.z, x, z)) { e.tx = x; e.tz = z; e.walking = true; break; }
            }
            if (!e.walking) e.wait = 0.5;
          }
        }
        const ph = e.phase * (run ? 16 : 9 * e.speed / 1.3);
        pos.y = walk || run ? Math.abs(Math.sin(ph)) * (run ? 0.1 : 0.06) * go : 0;
        g.rotation.z = walk || run ? Math.sin(ph) * (run ? 0.12 : 0.08) * go : e.tilt;
        const tip = run ? 0.25 * go : punch ? 0.1 + Math.sin(e.phase * 14) * 0.06 : work ? 0.12 : Math.min(0, e.pitch) * 0.35;
        g.rotation.x = e.tip = (e.tip ?? tip) + (tip - (e.tip ?? tip)) * Math.min(1, dt * 14);
        if (e.hurt > 0) e.hurt -= dt;
        applyLean(g, g.rotation.y, reel);
        const [LL, RL] = e.legs, sw = (run ? 0.9 : walk ? 0.55 : 0) * go;
        if (sw) { LL.rotation.x = Math.sin(ph + Math.PI) * sw; RL.rotation.x = Math.sin(ph) * sw; }
        else for (const l of e.legs) l.rotation.x *= Math.max(0, 1 - dt * 8);
        const [L, R] = e.arms;
        if (run) { // fists up, flailing
          L.rotation.x = -2.3 + Math.sin(ph) * 0.5; R.rotation.x = -2.3 + Math.sin(ph + Math.PI) * 0.5;
          L.rotation.z = L.userData.baseZ * 0.4; R.rotation.z = R.userData.baseZ * 0.4;
        } else if (punch) { // alternating jabs
          const q = e.phase * 12;
          L.rotation.x = -1.5 - Math.max(0, Math.sin(q)) * 0.6; R.rotation.x = -1.5 - Math.max(0, Math.sin(q + Math.PI)) * 0.6;
          L.rotation.z = L.userData.baseZ * 0.15; R.rotation.z = R.userData.baseZ * 0.15;
        } else if (walk) { L.rotation.x = Math.sin(ph) * 0.6; R.rotation.x = Math.sin(ph + Math.PI) * 0.6; L.rotation.z = L.userData.baseZ; R.rotation.z = R.userData.baseZ; }
        else if (work) {
          L.rotation.x = -1.1 + Math.sin(e.phase * 7) * 0.35; R.rotation.x = -1.0 + Math.sin(e.phase * 7 + 2) * 0.3;
          L.rotation.z = L.userData.baseZ * 0.3; R.rotation.z = R.userData.baseZ * 0.3;
        } else for (const a of e.arms) { a.rotation.x *= Math.max(0, 1 - dt * 6); a.rotation.z = a.userData.baseZ; }
        softArms(e.arms, reel, dt);
      }
    },
  };
}
