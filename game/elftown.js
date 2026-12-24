import { ahead } from './ahead.js';
import { struck, slowOf, passed } from './slow.js';
import * as THREE from 'three';
import { playDeathCry } from './sound.js';
import { elfLooks, rayHitsElf, elfYell } from './elves.js';
import { ROOM } from './room.js';
import { mobStalled, escapeStall, inDoorway, separateMobs, shoulder, STAY } from './mobnav.js';
import { chooseDeathPose, applyDeathPose } from './deathpose.js';
import { stagger, reelStep, applyLean, softArms } from './stagger.js';

// Elves living in the south village: they stroll up and down the two streets, open their front doors (pitch
// black inside), go in, and come back out a while later. They can be knocked out (dropping wrapping paper) and
// someone new comes out of a house a little later. Built the first time the player comes near.
const SX = 2, BZ = 86;           // main street (x = SX, z from 36 to BZ) and the west street (z = BZ, x from -38 to SX)
const COUNT = 11;
const angTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
// An elf's blow: both arms go up overhead, then come down on the player, and the hit lands as they do.
const RAISE = 0.28, HIT = 0.4, BLOW = 0.75;
const smooth = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const rnd = (a, b) => a + Math.random() * (b - a);

export function createElfTown(scene, heightAt, village, saved = {}) {
  let built = false, met = false, onAttack = () => {};
  let worldPush = null, finder = null;
  let savedState = Array.isArray(saved?.elfTown) ? saved.elfTown : [];
  const elves = [], doors = village.doors;

  // A point on the street network, nudged into the elf's own lane so they don't all walk the same line.
  const sid = (p) => (Math.abs(p.x - SX) < 2.5 && p.z < BZ - 2 ? 'main' : 'west');
  const lane = (p, l) => (sid(p) === 'main' ? { x: SX + l, z: p.z } : { x: p.x, z: BZ + l });
  const route = (from, to, l) => {
    const pts = [lane(from, l)];
    if (sid(from) !== sid(to)) pts.push({ x: SX + l, z: BZ + l });
    pts.push(lane(to, l));
    return pts;
  };
  const randomStreet = () => (Math.random() < 0.6 ? { x: SX, z: rnd(38, BZ - 3) } : { x: rnd(-37, SX - 3), z: BZ });
  const parkTrip = (here, e) => {
    const P = village.park, street = { x: SX, z: 58 }, side = Math.random() < 0.5 ? -1 : 1, l = e.l * 0.35, stop = 1 + Math.floor(Math.random() * 5);
    // Round behind the houses and in at the north gate, half way round the fir on the gravel with a stop to look, out at
    // the south gate and back to the street, so this reads as a complete walk.
    const ring = Array.from({ length: 7 }, (_, i) => {
      const a = i / 6 * Math.PI, r = P.ring + l;
      return { x: P.x + side * Math.sin(a) * r, z: P.z - Math.cos(a) * r, pause: i === stop ? rnd(2, 5) : 0 };
    });
    return [...route(here, street, e.l), { x: 18.8, z: 57.8 + l }, { x: 19.2 + l, z: 46.5 }, { x: P.x + l, z: P.z - P.rz - 1.8 }, { x: P.x + l, z: P.z - P.rz + 1.6 },
      ...ring, { x: P.x + l, z: P.z + P.rz - 1.6 }, { x: P.x + l, z: P.z + P.rz + 1.8 }, { x: 19.6 + l, z: 69 }, { x: 18.8, z: 58.2 - l }, lane(street, e.l)];
  };
  const randomWorld = () => {
    for (let n = 0; n < 20; n++) {
      const a = rnd(0, Math.PI * 2), r = rnd(18, 82), p = { x: Math.sin(a) * r, z: Math.cos(a) * r, y: 0 };
      const before = { x: p.x, z: p.z };
      worldPush?.(p, 0.36, heightAt(p.x, p.z));
      if (Math.hypot(p.x - before.x, p.z - before.z) < 0.05) return before;
    }
    return { x: 0, z: 25 };
  };

  function makeElf(k) {
    const looks = elfLooks();
    const g = looks[k % looks.length].clone();
    g.rotation.order = 'YXZ';
    const body = g.children.find((c) => c.type === 'Group');
    const arms = body.children.filter((c) => c.userData.idlePart === 'arm').sort((p, q) => p.position.x - q.position.x);
    for (const a of arms) a.userData.baseZ = a.rotation.z;
    const legs = g.children.filter((c) => c.userData.idlePart === 'leg').sort((p, q) => p.position.x - q.position.x);
    g.scale.setScalar((0.95 + Math.random() * 0.1) * 1.4); // bigger than the factory elves: these ones get fought
    scene.add(g);
    return { g, arms, legs, x: 0, z: 0, ry: 0, path: [], wait: rnd(0, 4), inside: false, home: k % doors.length,
      l: rnd(-1, 1), speed: rnd(1.1, 1.5), phase: rnd(0, 6), hp: 60, hurt: 0, blow: -1, dead: -1, respawn: 0 };
  }
  function goInside(e, home) {
    const d = doors[home];
    e.home = home; e.inside = true; e.path = []; e.x = d.inside.x; e.z = d.inside.z; e.g.visible = false;
    e.g.rotation.set(0, 0, 0); e.wait = rnd(3, 9);
  }
  function build() {
    built = true;
    for (let k = 0; k < COUNT; k++) {
      const e = makeElf(k);
      const s = savedState[k];
      if (s && [s.x, s.z, s.ry].every(Number.isFinite)) {
        e.x = s.x; e.z = s.z; e.ry = s.ry; e.home = Number.isInteger(s.home) ? Math.max(0, Math.min(doors.length - 1, s.home)) : e.home;
        e.inside = s.inside === true; e.away = s.away === true;
        e.g.visible = !e.inside;
      } else if (k < 4) goInside(e, (k * 3) % doors.length);
      else { const p = lane(randomStreet(), e.l); e.x = p.x; e.z = p.z; e.ry = rnd(0, 6); }
      elves.push(e);
    }
  }
  ahead(() => { if (!built) { build(); for (const e of elves) e.g.visible = false; } });
  let round = 0;
  // Keep an elf out of everything solid.
  const pushAt = { x: 0, y: 0, z: 0 };
  function pushElf(e) {
    if (e.ghost > 0) { ROOM.clampFloor(e, 0.86); return; } // squeezing through things, but never the glass
    pushAt.x = e.x; pushAt.z = e.z; pushAt.y = heightAt(e.x, e.z);
    if (worldPush) worldPush(pushAt, 0.36, pushAt.y); else village.pushOut?.(pushAt, 0.36);
    e.x = pushAt.x; e.z = pushAt.z;
  }
  // Slides a hit elf back, stopping at the walls.
  function slide(e, reel) {
    if (Math.abs(reel.x) + Math.abs(reel.z) < 1e-4) return;
    e.x += reel.x; e.z += reel.z;
    pushElf(e);
  }
  // Upset elves each come at the player from their own side, so they spread out and surround them instead of running
  // in one line. `slot` is that side: the way they already are, pushed apart from everyone else's.
  const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  function spreadOut(player, dt) {
    const mad = elves.filter((e) => {
      if (e.angry && e.dead < 0 && !e.inside) return true;
      e.slot = undefined; return false;
    });
    for (const e of mad) {
      e.bearing = Math.atan2(e.x - player.x, e.z - player.z);
      e.slot = e.slot === undefined ? e.bearing : e.slot + turn(e.bearing - e.slot) * Math.min(1, dt * 1.5);
    }
    const gap = Math.min(1.1, Math.PI * 2 / Math.max(1, mad.length) * 0.95);
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < mad.length; i++) for (let j = i + 1; j < mad.length; j++) {
      const d = turn(mad[j].slot - mad[i].slot), short = gap - Math.abs(d);
      if (short <= 0) continue;
      const k = (d < 0 ? -1 : 1) * short * Math.min(0.5, dt * 6);
      mad[i].slot -= k; mad[j].slot += k;
    }
  }
  // Pick what an elf does next.
  function plan(e) {
    const here = { x: e.x, z: e.z };
    if (e.inside) {
      // Open the door fully before the elf becomes visible and steps outside.
      const d = doors[e.home];
      village.setDoor(e.home, 1);
      e.inside = false;
      e.emerging = true;
      e.path = [{ ...d.inside, gate: e.home, pause: 0.25 }, { ...d.door, thru: true }, { ...d.step, closeDoor: e.home }, d.path, d.street, ...route(d.street, randomStreet(), e.l)];
      return;
    }
    if (e.away) {
      e.away = false;
      e.path = [randomStreet()];
      return;
    }
    // Most trips remain around elf town, with an occasional long walk across
    // the globe before the elf heads back to its own streets.
    if (Math.random() < 0.14) {
      e.away = true;
      e.path = [randomWorld()];
      return;
    }
    if (Math.random() < 0.3) {
      e.path = parkTrip(here, e);
      return;
    }
    if (Math.random() < 0.45) {
      // Head to a house (often their own) and go in.
      const home = Math.random() < 0.6 ? e.home : Math.floor(Math.random() * doors.length), d = doors[home];
      e.path = [...route(here, d.street, e.l), d.street, d.path, { ...d.step, openDoor: home }, { ...d.door, thru: true }, { ...d.inside, hide: home }];
      return;
    }
    e.path = route(here, randomStreet(), e.l);
  }

  return {
    setWorldNavigation(push, find = null) { worldPush = typeof push === 'function' ? push : null; finder = find; },
    save: () => ({ elfTown: built ? elves.map((e) => ({ x: e.x, z: e.z, ry: e.ry, home: e.home, inside: e.inside, away: e.away === true })) : savedState }),
    restore(state) {
      savedState = Array.isArray(state?.elfTown) ? state.elfTown : savedState;
      if (!built) return;
      elves.forEach((e, i) => {
        const s = savedState[i]; if (!s || ![s.x, s.z, s.ry].every(Number.isFinite)) return;
        e.x = s.x; e.z = s.z; e.ry = s.ry; e.path = []; e.inside = s.inside === true; e.away = s.away === true;
      });
    },
    confine(fn) { elves.forEach(fn); },
    calm() { for (const e of elves) e.angry = false; },
    setOnAttack(fn) { onAttack = typeof fn === 'function' ? fn : () => {}; },
    // Elves are solid: keep the player out of them.
    pushOut(p, radius, feetY) {
      for (const e of elves) {
        if (e.dead >= 0 || e.inside || !e.g.visible) continue;
        const gp = e.g.position;
        if (feetY > gp.y + 1.6 || feetY + 1.7 < gp.y) continue;
        const dx = p.x - gp.x, dz = p.z - gp.z, min = 0.36 + radius, d = Math.hypot(dx, dz);
        if (d >= min) continue;
        if (d <= 0.0001) { p.z = gp.z + min; continue; }
        const x0 = e.x, z0 = e.z, fixed = e.emerging || (e.path?.[0] && inDoorway(e.path[0]));
        shoulder(p, e, dx / d, dz / d, min - d, fixed ? STAY(e) : { keepOut: pushElf });
        gp.x += e.x - x0; gp.z += e.z - z0;
      }
    },
    // A punch along the ray at the village's elves. Returns null, or { killed, x, y, z }.
    punch(ray, damage, maxT) {
      let best = null, bestT = maxT;
      for (const e of elves) {
        if (e.dead >= 0 || e.inside || passed(e)) continue;
        const t = rayHitsElf(ray, e.g.position, e.g.scale.x, bestT, e.g);
        if (t !== null) { best = e; bestT = t; }
      }
      if (!best) return null;
      const e = best;
      struck(e);
      e.hp -= damage; e.hurt = 0.3;
      // Everyone nearby gets upset and comes after the player.
      for (const o of elves) if (o.dead < 0 && !o.inside && !o.emerging && Math.hypot(o.x - e.x, o.z - e.z) < 16) { if (!o.angry) o.way = []; o.angry = true; o.path = []; }
      stagger(e, ray.direction);
      if (e.hp <= 0) {
        e.angry = false; e.dead = 0; chooseDeathPose(e, Math.atan2(ray.direction.x, ray.direction.z)); e.path = [];
        playDeathCry(1.25, 0.45, e);
        // Word gets round: another elf comes out of one of the houses to see what happened.
        if (elves.length < COUNT * 2) {
          const n = makeElf(elves.length);
          goInside(n, Math.floor(Math.random() * doors.length)); n.wait = rnd(1, 3);
          elves.push(n);
        }
        return { killed: true, x: e.x, y: heightAt(e.x, e.z), z: e.z };
      }
      elfYell(0.12, e);
      return { killed: false, x: e.x, y: heightAt(e.x, e.z), z: e.z };
    },
    update(dt, player, zone) {
      village.updateDoors(dt);
      const active = zone === 'surface', nearHome = active && Math.hypot(player.x - SX, player.z - 66) < 70;
      if (!met) { if (!nearHome) return; met = true; for (const e of elves) e.g.visible = !e.inside; } // nobody there until the player first comes near
      if (!built) build();
      const frameDt = dt;
      if (active) spreadOut(player, dt);
      round++;
      for (const e of elves) {
        // Calm ones a good way off are moved every few frames only, by all the time that has gone by since.
        let mine = frameDt;
        if (active && !e.angry && e.dead < 0 && !(e.hurt > 0)) {
          const far = Math.max(Math.abs(e.x - player.x), Math.abs(e.z - player.z)), every = far > 60 ? 6 : far > 32 ? 3 : 1;
          e.owed = (e.owed || 0) + frameDt;
          if (every > 1 && (round + e.home) % every) continue;
          mine = Math.min(e.owed, 0.15);
        }
        e.owed = 0;
        const dt = mine * slowOf(e);
        const g = e.g;
        if (e.dead >= 0) {
          e.dead += dt;
          if (e.dead < 2.5) {
            const k = Math.min(1, e.dead / 0.45);
            const sink = Math.max(0, Math.min(1, (e.dead - 1.15) / 1.35));
            applyDeathPose(g, e, k);
            const reel = reelStep(e, dt);
            slide(e, reel);
            applyLean(g, g.rotation.y, reel, 1 - k);
            g.position.set(e.x, heightAt(e.x, e.z) + Math.sin(k * Math.PI) * 0.15 - sink * 2.8, e.z);
            g.visible = active;
          } else if (e.dead < 2.6) { g.visible = false; e.respawn = rnd(3, 7); e.dead = 3; }
          else if ((e.respawn -= dt) <= 0) {
            // Someone new lives here now.
            e.dead = -1; e.hp = 60; goInside(e, Math.floor(Math.random() * doors.length)); e.wait = rnd(0.5, 2);
          }
          continue;
        }
        if (!active) { g.visible = false; e.angry = false; continue; }
        let walk = 0;
        const reel = reelStep(e, dt, e.hurt > 0);
        if (!e.inside && !e.emerging) slide(e, reel);
        if (e.ghost > 0) e.ghost -= dt;
        if (!e.angry || e.hurt > 0) e.blow = -1; // calmed down, or knocked out of the swing
        if (e.angry) {
          // Upset: run at the player and hit them.
          const dx = player.x - e.x, dz = player.z - e.z, d = Math.hypot(dx, dz);
          if (d > 35) e.angry = false;
          else {
            e.hitWait = Math.max(0, (e.hitWait || 0) - dt);
            let face = Math.atan2(dx, dz);
            if (e.hurt <= 0 && d > 0.95) { 
              // Straight at the player, or along the way round whatever they got stuck on.
              const way = (e.way ||= []);
              if (d < 2) way.length = 0;
              while (way.length && Math.hypot(way[0].x - e.x, way[0].z - e.z) < 0.25) way.shift();
              // Head for their own side of the player, curving round rather than cutting through the middle.
              const side = e.bearing + Math.max(-0.9, Math.min(0.9, turn(e.slot - e.bearing))), R = Math.max(0.9, Math.min(4, d * 0.6));
              const wx = way.length ? way[0].x - e.x : dx + Math.sin(side) * R, wz = way.length ? way[0].z - e.z : dz + Math.cos(side) * R;
              const wd = Math.max(1e-4, Math.hypot(wx, wz));
              const st = Math.min(3.95 * dt * reel.go, wd), ox = e.x, oz = e.z;
              e.x += wx / wd * st; e.z += wz / wd * st; walk = 1; face = d < 2 ? face : Math.atan2(wx, wz);
              pushElf(e);
              if (mobStalled(e, ox, oz, st, dt, 0.5)) {
                const r = finder?.find(e.x, e.z, player.x, player.z);
                if (r) { e.way = r.path; if (r.sealed) e.ghost = 1.5; } else e.stallTime = 0.4;
              }
            } else pushElf(e);
            e.ry = angTo(e.ry, face, Math.min(1, dt * 10));
            if (e.blow >= 0) {
              const before = e.blow; e.blow += dt;
              if (before < HIT && e.blow >= HIT && d < 1.6) onAttack(8, e.root); // step back in time and it misses
              if (e.blow >= BLOW) { e.blow = -1; e.hitWait = rnd(0.25, 0.55); }
            } else if (d < 1.2 && e.hitWait <= 0 && e.hurt <= 0) { e.blow = 0; elfYell(0.1, e); }
          }
        } else if (!e.path.length) {
          if ((e.wait -= dt) <= 0) { plan(e); e.wait = e.inside ? rnd(4, 10) : rnd(1.5, 5); }
        } else {
          const q = e.path[0];
          if (q.gate !== undefined && doors[q.gate]?.open < 0.9) {
            village.setDoor(q.gate, 1);
          } else if (q.pause > 0) {
            e.emerging = false;
            q.pause -= dt;
          }
          else {
            e.emerging = false;
            const dx = q.x - e.x, dz = q.z - e.z, d = Math.hypot(dx, dz), st = e.speed * dt;
            if (q.openDoor !== undefined && d < 1.6) { village.setDoor(q.openDoor, 1); q.openDoor = undefined; }
            const door = inDoorway(q);
            if (d <= st || (!door && d < 0.25)) {
              if (door) { e.x = q.x; e.z = q.z; }
              e.path.shift();
              if (q.closeDoor !== undefined) village.setDoor(q.closeDoor, 0);
              if (q.hide !== undefined) { goInside(e, q.hide); village.setDoor(q.hide, 0); }
            } else {
              const ox = e.x, oz = e.z;
              e.x += dx / d * st; e.z += dz / d * st;
              if (!door) pushElf(e);
              if (mobStalled(e, ox, oz, st, dt)) escapeStall(e, finder);
              e.ry = angTo(e.ry, Math.atan2(dx, dz), Math.min(1, dt * 8));
              walk = 1;
            }
          }
        }
        g.visible = !e.inside && !e.emerging;
        if (e.inside) continue;
        e.phase += dt;
        const ph = e.phase * 9 * (e.angry ? 2.8 : e.speed) / 1.3;
        const amp = e.amp = (e.amp ?? walk) + (walk * reel.go - (e.amp ?? walk)) * Math.min(1, dt * 14); // the waddle fades in and out
        g.position.set(e.x, heightAt(e.x, e.z) + Math.abs(Math.sin(ph)) * 0.06 * amp, e.z);
        g.rotation.y = e.ry;
        g.rotation.z = Math.sin(ph) * 0.08 * amp;
        g.rotation.x = 0;
        if (e.hurt > 0) e.hurt -= dt;
        const [LL, RL] = e.legs, [L, R] = e.arms;
        if (walk) {
          LL.rotation.x = Math.sin(ph + Math.PI) * 0.55 * amp; RL.rotation.x = Math.sin(ph) * 0.55 * amp;
          L.rotation.x = Math.sin(ph) * 0.6; R.rotation.x = Math.sin(ph + Math.PI) * 0.6;
        } else {
          for (const l of e.legs) l.rotation.x *= Math.max(0, 1 - dt * 8);
          // Idle: a little wave or scratch of the head now and then.
          L.rotation.x *= Math.max(0, 1 - dt * 6);
          R.rotation.x = Math.max(0, Math.sin(e.phase * 0.8)) * -1.2;
        }
        let tuck = 1;
        if (e.angry && e.blow >= 0) {
          const down = smooth(RAISE, HIT, e.blow), back = smooth(HIT + 0.1, BLOW, e.blow);
          const from = -2.1 - smooth(0, RAISE * 0.8, e.blow) * 0.95; // fists up, then right overhead
          const x = from + (-1.0 - from) * down; // slammed down in front
          L.rotation.x = x + (-2.1 - x) * back; R.rotation.x = L.rotation.x - 0.12 * (1 - down);
          tuck = 1 - 0.75 * down * (1 - back);
          // Leans back as the arms go up, then throws their whole weight into it.
          const lunge = down * (1 - back);
          e.tip = -0.2 * smooth(0, RAISE, e.blow) * (1 - down) + 0.38 * lunge; e.reach = 0.22 * lunge;
        } else if (e.angry) { // fists up, shaking
          const f = Math.sin(e.phase * 14) * (walk ? 0.4 : 0.12);
          L.rotation.x = -2.1 + f; R.rotation.x = -2.1 - f;
        }
        if (!(e.blow >= 0)) { const f = Math.max(0, 1 - dt * 14); e.tip = (e.tip || 0) * f; e.reach = (e.reach || 0) * f; } // eases out of a broken-off swing
        g.rotation.x += e.tip; g.position.x += Math.sin(e.ry) * e.reach; g.position.z += Math.cos(e.ry) * e.reach;
        applyLean(g, e.ry, reel);
        softArms(e.arms, reel, dt);
        L.rotation.z = L.userData.baseZ * tuck; R.rotation.z = R.userData.baseZ * tuck;
      }
      // Keep the whole crowd solid even when every elf is chasing the same player.
      // Upset ones keep a good arm's length apart, so one swing or shot doesn't catch several.
      separateMobs(elves, (e) => e.angry && e.dead < 0 && !e.inside && !e.emerging && e.g.visible, 1.05, pushElf);
      const live = separateMobs(elves, (e) => e.dead < 0 && !e.inside && !e.emerging && e.g.visible, 0.72, pushElf);
      for (const e of live) { e.g.position.x = e.x + Math.sin(e.ry) * (e.reach || 0); e.g.position.z = e.z + Math.cos(e.ry) * (e.reach || 0); }
    },
  };
}
