import { struck, slowOf, passed } from './slow.js';
import * as THREE from 'three';
import { bake } from './bake.js';
import { buildBunny } from './enemies.js';
import { chooseDeathPose, applyDeathPose } from './deathpose.js';

const COUNT = 5;
const HOMES = [[-31, -48], [-66, -42], [-20, -72], [-78, -7], [12, -55]];
const rnd = (a, b) => a + Math.random() * (b - a);

export function createRabbits(scene, heightAt, solids, saved, forbidden = () => false) {
  const group = new THREE.Group(); group.userData.noMap = true; scene.add(group);
  const made = buildBunny(); bake(made.root);
  const old = Array.isArray(saved?.woodlandRabbits) ? saved.woodlandRabbits : [];
  const rabbits = Array.from({ length: COUNT }, (_, i) => {
    const root = made.root.clone(), s = old[i], h = HOMES[i]; group.add(root);
    const x = Number.isFinite(s?.x) ? s.x : h[0] + rnd(-5, 5), z = Number.isFinite(s?.z) ? s.z : h[1] + rnd(-5, 5);
    const r = { root, homeX: h[0], homeZ: h[1], x, z, ry: Number.isFinite(s?.ry) ? s.ry : rnd(-Math.PI, Math.PI),
      phase: rnd(0, 4), dodge: 0, dodgeT: 0, hop: rnd(0, 1), wait: rnd(0.2, 2.5), speed: rnd(1.8, 2.5), hp: Number.isFinite(s?.hp) ? s.hp : 20,
      dead: Number.isFinite(s?.dead) ? Math.max(0, s.dead) : 0, fallX: s?.fallX, fallZ: s?.fallZ, fallYaw: s?.fallYaw, fallTwist: s?.fallTwist };
    root.scale.setScalar(rnd(0.78, 0.96)); root.position.set(x, heightAt(x, z), z); root.rotation.y = r.ry;
    return r;
  });
  const probe = new THREE.Vector3(), tmp = new THREE.Vector3();

  function turn(r) {
    const home = Math.atan2(r.homeX - r.x, r.homeZ - r.z);
    r.ry = home + rnd(-1.15, 1.15); r.wait = rnd(0.25, 1.4);
  }
  function respawn(r, player) {
    if (Math.hypot(player.x - r.homeX, player.z - r.homeZ) < 8) return;
    const x = r.homeX + rnd(-4, 4), z = r.homeZ + rnd(-4, 4);
    if (forbidden(x, z)) return; // not in the Yeti's cave: another spot next frame
    r.x = x; r.z = z; r.hp = 20; r.dead = 0; r.wait = rnd(1, 3);
    r.root.position.set(r.x, heightAt(r.x, r.z), r.z); r.root.rotation.set(0, r.ry, 0); r.root.visible = true;
  }
  return {
    list: rabbits,
    // Caught by a dog.
    maul(r) { if (r.dead) return; r.hp = 0; r.dead = 0.001; chooseDeathPose(r, r.ry, 'upright'); },
    punch(ray, damage, maxT) {
      let best = null, bestT = maxT;
      for (const r of rabbits) {
        if (r.dead || !r.root.visible || passed(r)) continue;
        tmp.set(r.x, r.root.position.y + 0.42, r.z).sub(ray.origin);
        const t = tmp.dot(ray.direction); if (t < 0 || t > bestT) continue;
        tmp.addScaledVector(ray.direction, -t);
        if (tmp.lengthSq() < 0.28) { best = r; bestT = t; }
      }
      if (!best) return null;
      struck(best);
      best.hp -= damage;
      if (best.hp <= 0) { best.dead = 0.001; chooseDeathPose(best, best.ry, 'upright'); return { killed: true, x: best.x, y: best.root.position.y, z: best.z }; }
      best.ry += Math.PI; best.wait = 0;
      return { killed: false, x: best.x, y: best.root.position.y, z: best.z };
    },
    confine(fn) { rabbits.forEach(fn); },
    restore(state) {
      const list = Array.isArray(state?.woodlandRabbits) ? state.woodlandRabbits : [];
      rabbits.forEach((r, i) => { const s = list[i]; if (!s || ![s.x, s.z].every(Number.isFinite)) return; r.x = s.x; r.z = s.z; r.ry = Number.isFinite(s.ry) ? s.ry : r.ry;
        r.hp = Number.isFinite(s.hp) ? s.hp : 20; r.dead = Number.isFinite(s.dead) ? Math.max(0, s.dead) : 0;
        for (const k of ['fallX', 'fallZ', 'fallYaw', 'fallTwist']) if (Number.isFinite(s[k])) r[k] = s[k];
        r.root.position.set(r.x, heightAt(r.x, r.z), r.z); r.root.visible = r.dead < 2.4; });
    },
    save: () => ({ woodlandRabbits: rabbits.map((r) => ({ x: +r.x.toFixed(2), z: +r.z.toFixed(2), ry: +r.ry.toFixed(2), hp: r.hp, dead: +r.dead.toFixed(2),
      fallX: r.fallX, fallZ: r.fallZ, fallYaw: r.fallYaw, fallTwist: r.fallTwist })) }),
    // dogs: the ones out and about ({ x, z }); rabbits bolt when one comes near.
    update(dt, player, active, dogs = []) {
      group.visible = active;
      if (!active) return;
      const frameDt = dt;
      for (const r of rabbits) {
        const dt = frameDt * slowOf(r);
        if (r.dead) {
          if (r.dead < 0.01 && r.hop > 0 && r.hop < 1) { // caught in mid-hop: lands first, then falls over
            r.hop = Math.min(1, Math.max(r.hop, 1 - r.hop) + dt * 3);
            r.root.position.y = heightAt(r.x, r.z) + Math.max(0, Math.sin(r.hop * Math.PI)) * 0.28;
            if (r.hop < 1) continue;
            r.hop = 0;
          }
          r.dead += dt; const fall = Math.min(1, r.dead / 0.38), sink = THREE.MathUtils.clamp((r.dead - 1) / 1.25, 0, 1);
          applyDeathPose(r.root, r, fall); r.root.position.y = heightAt(r.x, r.z) + Math.sin(fall * Math.PI) * 0.1 - sink * 1.3;
          if (r.dead > 2.4) r.root.visible = false;
          if (r.dead > 6) respawn(r, player);
          continue;
        }
        let near = null, nearD = r.scared ? 14 : 10;
        for (const o of dogs) { const d = Math.hypot(o.x - r.x, o.z - r.z); if (d < nearD) { near = o; nearD = d; } }
        r.scared = !!near;
        if (near) {
          if ((r.dodgeT -= dt) <= 0) { r.dodge = rnd(-0.5, 0.5); r.dodgeT = rnd(0.4, 0.9); } // zigzags
          r.ry = Math.atan2(r.x - near.x, r.z - near.z) + r.dodge; r.wait = 0;
        }
        if ((r.wait -= dt) > 0) { r.root.position.y = heightAt(r.x, r.z); continue; }
        r.hop += dt * (near ? 4.2 : 2.4);
        const step = (near ? 5.3 : r.speed) * dt, nx = r.x + Math.sin(r.ry) * step, nz = r.z + Math.cos(r.ry) * step;
        // Hops are swept so a long frame cannot carry a rabbit through a thin prop.
        let blocked = false, sx = r.x, sz = r.z;
        const pieces = Math.max(1, Math.ceil(step / 0.14));
        for (let n = 0; n < pieces; n++) {
          const px = r.x + (nx - r.x) * (n + 1) / pieces, pz = r.z + (nz - r.z) * (n + 1) / pieces;
          probe.set(px, heightAt(px, pz), pz); solids(probe, 0.22, probe.y);
          if (Math.hypot(probe.x - px, probe.z - pz) > 0.08 || Math.hypot(px, pz) > 102) { blocked = true; break; }
          sx = px; sz = pz;
        }
        const homeD = Math.hypot(nx - r.homeX, nz - r.homeZ);
        if (blocked && near) { r.dodge = (r.dodge > 0 ? -1 : 1) * rnd(1.1, 1.9); r.dodgeT = rnd(0.4, 0.8); }
        else if (!near && homeD > 15 && homeD > Math.hypot(r.x - r.homeX, r.z - r.homeZ)) turn(r); // strayed: heads back home
        else if (blocked) { r.ry += Math.PI + rnd(-0.7, 0.7); r.wait = rnd(0.2, 0.8); }
        else { r.x = sx; r.z = sz; if (!near && Math.random() < dt * 0.16) turn(r); }
        const arc = Math.max(0, Math.sin(r.hop * Math.PI)) * 0.28;
        r.root.position.set(r.x, heightAt(r.x, r.z) + arc, r.z); r.root.rotation.set(-Math.sin(r.hop * Math.PI * 2) * 0.08, r.ry, 0);
        if (r.hop >= 1) { r.hop = 0; r.wait = near ? 0 : rnd(0.08, 0.45); }
      }
    },
  };
}
