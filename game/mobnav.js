import { ahead } from './ahead.js';
// Shared help for roaming characters that get stuck.

// Watchdog: true when a mob that is trying to walk has got nowhere. That is either standing still against something
// for a moment, or shuffling about in the same small area for a while (bouncing between two buildings, say).
const AREA = 1.3, AREA_WALK = 4.5; // metres walked without ever leaving this radius
export function mobStalled(mob, x0, z0, intendedStep, dt, delay = 1.15) {
  const moved = Math.hypot(mob.x - x0, mob.z - z0);
  const blocked = intendedStep > 0.002 && moved < Math.min(0.025, intendedStep * 0.28);
  mob.stallTime = blocked ? (mob.stallTime || 0) + dt : Math.max(0, (mob.stallTime || 0) - dt * 2.5);
  if (mob.areaX === undefined || Math.hypot(mob.x - mob.areaX, mob.z - mob.areaZ) > AREA) {
    mob.areaX = mob.x; mob.areaZ = mob.z; mob.areaWalk = 0;
  } else mob.areaWalk += intendedStep;
  if (mob.stallTime < delay && mob.areaWalk < AREA_WALK) return false;
  mob.stallTime = 0; mob.areaWalk = 0; mob.areaX = mob.x; mob.areaZ = mob.z;
  return true;
}

// Resolve a crowd as round, physical bodies. Two passes keep a group that is all
// heading for the same target from merely passing the overlap on to its neighbour.
// `constrain` can push each body back out of walls after the crowd has moved it.
export function separateMobs(mobs, active, minDistance, constrain = null) {
  const live = mobs.filter(active), moved = constrain ? new Set() : null;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j];
      let dx = b.x - a.x, dz = b.z - a.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= minDistance * minDistance) continue;
      let d = Math.sqrt(d2);
      if (d < 0.0001) { const angle = (i * 2.399 + j * 1.731) % (Math.PI * 2); dx = Math.sin(angle); dz = Math.cos(angle); d = 1; }
      const push = (minDistance - d) * 0.5;
      dx /= d; dz /= d;
      a.x -= dx * push; a.z -= dz * push;
      b.x += dx * push; b.z += dz * push;
      if (moved) { moved.add(a); moved.add(b); }
    }
    if (!moved) continue;
    if (!moved.size) break; // nobody was touching (or they are apart now)
    for (const mob of moved) constrain(mob); // only those that were moved can have ended up in a wall
    moved.clear();
  }
  return live;
}

// ----- The player shouldering past mobs -----
// main.js keeps the player's speed here, and `push(p, radius, feetY)`, which moves a mob out of anything solid.
export const shove = { vx: 0, vz: 0, push: null };
// The player p overlaps a mob at m ({ x, z }) by `out` metres, and (nx, nz) points from the mob to the player. The mob
// takes most of it (`give`) and is swept aside, out of the way they're running; the player is only slowed a little.
// keepOut(m) puts the mob back out of walls. One pinned against a wall stays there, and can still be squeezed past.
export function shoulder(p, m, nx, nz, out, { give = 0.8, feet = 0, size = 0.35, keepOut = null } = {}) {
  p.x += nx * out * (1 - give); p.z += nz * out * (1 - give);
  let dx = -nx * out * give, dz = -nz * out * give;
  const v = Math.hypot(shove.vx, shove.vz);
  if (v > 0.5) {
    const fx = shove.vx / v, fz = shove.vz / v, ahead = -(nx * fx + nz * fz); // how squarely it is in the way
    if (ahead > 0) {
      const side = nx * fz - nz * fx > 0 ? -1 : 1; // whichever side it is already on
      dx += fz * side * out * give * ahead; dz -= fx * side * out * give * ahead;
    }
  }
  m.x += dx; m.z += dz;
  if (keepOut) keepOut(m);
  else if (shove.push) { const q = { x: m.x, y: feet + 1.7, z: m.z }; shove.push(q, size, feet); m.x = q.x; m.z = q.z; }
}
// For a mob that is busy somewhere it mustn't be moved from (a ladder, a doorway, a seat): only the player gives way, softly.
export const STAY = (m) => ({ keepOut: ((x, z) => () => { m.x = x; m.z = z; })(m.x, m.z) });

// Finds a walkable way round buildings, trees and fences (A* over a grid that is only worked out where it's needed).
// push(p, radius, feetY) moves p out of anything solid, so a spot it leaves alone is free to stand on.
// cell: grid size, coarser for big mobs. near: how close to the target counts as getting there.
const RADIUS = 0.42, BUDGET = 2500;
export function createPathfinder(push, heightAt, { cell: CELL = 0.6, near = CELL * 0.8 } = {}) {
  const HALF = Math.ceil(108 / CELL), N = HALF * 2;
  const known = new Uint8Array(N * N); // 0 not looked at yet, 1 free, 2 solid
  const cost = new Float32Array(N * N), from = new Int32Array(N * N), mark = new Uint32Array(N * N), shut = new Uint32Array(N * N);
  const p = { x: 0, y: 0, z: 0 };
  let run = 0, lastT = -1e9;
  const at = (c) => (c - HALF + 0.5) * CELL, cell = (v) => Math.floor(v / CELL) + HALF;
  const free = (i, j) => {
    if (i < 1 || j < 1 || i >= N - 1 || j >= N - 1) return false;
    const c = j * N + i;
    if (!known[c]) {
      const x = at(i), z = at(j);
      p.x = x; p.z = z; p.y = heightAt(x, z);
      push(p, RADIUS, p.y);
      known[c] = Math.hypot(p.x - x, p.z - z) < 0.04 && Math.hypot(x, z) < 102 ? 1 : 2;
    }
    return known[c] === 1;
  };
  // Which cells are free is looked up ahead of time, from the middle out, while nobody is waiting for it.
  ahead(function* () {
    let n = 0;
    for (let r = 0; r < HALF - 1; r++) for (let j = HALF - r; j <= HALF + r; j++) for (let i = HALF - r; i <= HALF + r; i += Math.abs(j - HALF) === r ? 1 : Math.max(1, 2 * r)) {
      if (Math.hypot(at(i), at(j)) < 102) { free(i, j); if (++n % 64 === 0) yield; }
    }
  }, true);
  return {
    // Something solid came or went here: look at these cells afresh.
    forget(x, z, r = 2.5) {
      for (let j = cell(z - r); j <= cell(z + r); j++) for (let i = cell(x - r); i <= cell(x + r); i++) if (i >= 0 && j >= 0 && i < N && j < N) known[j * N + i] = 0;
    },
    // Nothing solid on the straight line between these two spots (the spots themselves don't count).
    clear(x, z, tx, tz) {
      const d = Math.hypot(tx - x, tz - z), n = Math.ceil(d / (CELL * 0.5));
      for (let k = 2; k < n - 1; k++) if (!free(cell(x + (tx - x) * k / n), cell(z + (tz - z) * k / n))) return false;
      return true;
    },
    // Returns null if it's too soon to look again, otherwise { path: [{ x, z }...], reached, sealed }. If the target
    // can't be reached the path goes as near as it can; sealed means there is no way out of here on foot at all.
    find(x, z, tx, tz) {
      const now = performance.now();
      if (now - lastT < 60) return null; // never several searches in one frame
      lastT = now; run++;
      const si = cell(x), sj = cell(z);
      if (si < 1 || sj < 1 || si >= N - 1 || sj >= N - 1) return { path: [], reached: false, sealed: false };
      const heap = []; // [score, cell]
      const add = (s, c) => {
        let k = heap.length; heap.push(null);
        while (k > 0) { const u = (k - 1) >> 1; if (heap[u][0] <= s) break; heap[k] = heap[u]; k = u; }
        heap[k] = [s, c];
      };
      const take = () => {
        const top = heap[0], last = heap.pop(), n = heap.length;
        if (n) {
          let k = 0;
          for (;;) { let d = k * 2 + 1; if (d >= n) break; if (d + 1 < n && heap[d + 1][0] < heap[d][0]) d++; if (heap[d][0] >= last[0]) break; heap[k] = heap[d]; k = d; }
          heap[k] = last;
        }
        return top[1];
      };
      const left = (i, j) => Math.hypot(at(i) - tx, at(j) - tz);
      const start = sj * N + si;
      cost[start] = 0; from[start] = -1; mark[start] = run; add(left(si, sj), start);
      let best = start, bestD = Infinity, seen = 0, reached = false;
      while (heap.length && seen < BUDGET) {
        const c = take(); if (shut[c] === run) continue;
        shut[c] = run; seen++;
        const i = c % N, j = (c - i) / N, d = left(i, j);
        if (d < bestD) { bestD = d; best = c; }
        if (d < near) { reached = true; break; }
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const n = c + dj * N + di;
          if (shut[n] === run || !free(i + di, j + dj)) continue;
          if (di && dj && (!free(i + di, j) || !free(i, j + dj)) && c !== start) continue; // no cutting corners
          const g = cost[c] + (di && dj ? 1.414 : 1) * CELL;
          if (mark[n] === run && cost[n] <= g) continue;
          mark[n] = run; cost[n] = g; from[n] = c; add(g + left(i + di, j + dj) * 1.15, n);
        }
      }
      const sealed = !reached && seen < 120 && !heap.length;
      const path = [];
      for (let c = best, dir = 0; c !== start && c >= 0; c = from[c]) {
        const was = from[c] - c;
        if (was !== dir || !path.length) path.push({ x: at(c % N), z: at(Math.floor(c / N)), way: true }); // corners only
        dir = was;
      }
      return { path: path.reverse(), reached, sealed };
    },
  };
}

// Part of the way through a front door, where the wall around it mustn't push the mob back.
export const inDoorway = (q) => q.thru === true || 'gate' in q || 'openDoor' in q || 'closeDoor' in q || 'hide' in q;

// A walking mob (x, z, path) has stalled on its way to path[0]: put a way round in front of the rest of its route.
// If there isn't one it gives up on that trip, and its owner picks somewhere else to go.
export function escapeStall(mob, finder) {
  let k = 0; while (mob.path[k]?.way) k++; // the next real stop
  const q = mob.path[k];
  const r = q && (q.tries || 0) < 2 ? finder?.find(mob.x, mob.z, q.x, q.z) : undefined;
  if (r === null) { mob.stallTime = 1; return; } // look again in a moment
  if (r?.sealed) mob.ghost = 2.5; // shut in with no way out: let them squeeze through
  if (r?.reached && r.path.length) { q.tries = (q.tries || 0) + 1; mob.path.splice(0, k, ...r.path); return; }
  mob.path = r ? r.path : []; mob.wait = 0.2; mob.away = false;
}
