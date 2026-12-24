import { struck, slowOf, passed } from './slow.js';
import * as THREE from 'three';
import { shoulder } from './mobnav.js';
import { playMonsterDie, playMonsterBite } from './sound.js';

// Little monsters that run around, chase the player and bite for 10 damage.
const COUNT = 0; // the old blob monsters are gone
const MAX_HP = 100;
const SIZE = 0.35; // hit radius

function buildMonster() {
  const hue = Math.random();
  const skin = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(hue, 0.65, 0.45), roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(hue, 0.6, 0.2), roughness: 0.7 });
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  const black = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.3 });

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const blob = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 14), skin);
  blob.scale.set(1, 0.9, 0.95);
  body.add(blob);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), white);
    eye.position.set(s * 0.1, 0.08, 0.22);
    body.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), black);
    pupil.position.set(s * 0.1, 0.08, 0.285);
    body.add(pupil);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 8), dark);
    horn.position.set(s * 0.14, 0.27, 0);
    horn.rotation.z = -s * 0.4;
    body.add(horn);
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.04), black);
  mouth.position.set(0, -0.06, 0.25);
  body.add(mouth);
  for (const s of [-1, 1]) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.035, 4), white);
    tooth.position.set(s * 0.04, -0.075, 0.265);
    tooth.rotation.x = Math.PI;
    body.add(tooth);
  }
  const feet = [-1, 1].map((s) => {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), dark);
    foot.scale.set(1, 0.6, 1.4);
    foot.position.set(s * 0.12, 0.04, 0);
    root.add(foot);
    return foot;
  });
  return { root, body, feet, mats: [skin, dark] };
}

export function createMonsters(scene, room, saved, onBitePlayer) {
  const list = [];
  const particles = [];

  function randomSpot(player, minDist) {
    for (let i = 0; i < 30; i++) {
      const [x, z] = room.randomFloor(SIZE);
      if (!player || Math.hypot(x - player.x, z - player.z) >= minDist) return [x, z];
    }
    return room.randomFloor(SIZE);
  }

  function spawn(m, player) {
    const [x, z] = randomSpot(player, 7);
    m.pos.set(x, 0, z);
    m.hp = MAX_HP;
    m.dead = false;
    m.dying = 0;
    m.root.visible = true;
    m.root.scale.setScalar(1);
  }

  const savedList = Array.isArray(saved?.monsters) ? saved.monsters : [];
  for (let i = 0; i < COUNT; i++) {
    const parts = buildMonster();
    parts.root.userData.noMap = true;
    const m = {
      ...parts, pos: new THREE.Vector3(), vel: new THREE.Vector3(), hp: MAX_HP, dead: false, dying: 0,
      respawn: 0, biteCool: 0, flash: 0, phase: Math.random() * 10, target: new THREE.Vector3(), retarget: 0,
      speed: 2.6 + Math.random() * 1.2, lunge: 0,
    };
    scene.add(m.root);
    list.push(m);
    const s = savedList[i];
    if (s && Number.isFinite(s.x) && Number.isFinite(s.z)) {
      room.clampFloor(m.pos.set(s.x, 0, s.z), SIZE);
      m.hp = Number.isFinite(s.hp) ? THREE.MathUtils.clamp(s.hp, 1, MAX_HP) : MAX_HP;
      m.dead = !!s.dead;
      m.respawn = m.dead ? 3 : 0;
      m.root.visible = !m.dead;
      m.lined = !!s.lined && !m.dead;
    } else {
      spawn(m, { x: 0, z: 0 });
    }
  }

  const sparkGeo = new THREE.SphereGeometry(0.04, 6, 4);
  function burst(point, color, n) {
    for (let i = 0; i < n; i++) {
      const p = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color }));
      p.position.copy(point);
      p.userData.vel = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(5);
      p.userData.life = 0.4 + Math.random() * 0.3;
      scene.add(p);
      particles.push(p);
    }
  }

  function hurt(m, damage, hit, pushX, pushZ) {
    m.hp -= damage;
    m.flash = 0.08;
    m.vel.x += pushX;
    m.vel.z += pushZ;
    burst(hit, m.mats[0].color, 4);
    if (m.hp <= 0) {
      m.dying = 0.25;
      burst(hit, m.mats[0].color, 18);
      playMonsterDie();
    }
  }

  const center = new THREE.Vector3();
  const tmp = new THREE.Vector3();

  return {
    // Fire a bullet along a ray; damages the nearest monster it hits.
    shoot(ray, damage, maxT = Infinity) {
      let best = null, bestT = maxT;
      for (const m of list) {
        if (m.dead || m.dying || passed(m)) continue;
        center.set(m.pos.x, m.body.position.y, m.pos.z);
        tmp.subVectors(center, ray.origin);
        const t = tmp.dot(ray.direction);
        if (t < 0) continue;
        const d2 = tmp.lengthSq() - t * t;
        if (d2 < SIZE * SIZE && t < bestT) { bestT = t; best = m; }
      }
      if (!best) return false;
      struck(best);
      const hit = ray.at(bestT, new THREE.Vector3());
      hurt(best, damage, hit, ray.direction.x * 2.5, ray.direction.z * 2.5);
      return { killed: !!best.dying, x: best.pos.x, y: 0, z: best.pos.z };
    },

    // Keep the player (feet at feetY) from walking through living monsters.
    pushOut(p, r, feetY) {
      if (feetY > 0.8) return;
      for (const m of list) {
        if (m.dead || m.dying) continue;
        const dx = p.x - m.pos.x, dz = p.z - m.pos.z, d = Math.hypot(dx, dz), min = SIZE + r;
        if (d >= min) continue;
        if (d < 1e-4) { p.x = m.pos.x + min; continue; }
        shoulder(p, m.pos, dx / d, dz / d, min - d);
      }
    },

    // Is any living monster within dist of this point?
    near(point, dist) {
      for (const m of list) {
        if (m.dead || m.dying) continue;
        center.set(m.pos.x, m.body.position.y, m.pos.z);
        if (center.distanceTo(point) < SIZE + dist) return true;
      }
      return false;
    },

    // Area damage from an explosion, weaker further from the center.
    explode(point, radius, damage) {
      for (const m of list) {
        if (m.dead || m.dying) continue;
        center.set(m.pos.x, m.body.position.y, m.pos.z);
        const d = center.distanceTo(point);
        if (d > radius + SIZE) continue;
        const k = 1 - Math.max(0, d - SIZE) / radius;
        const dx = center.x - point.x, dz = center.z - point.z, l = Math.hypot(dx, dz) || 1;
        hurt(m, damage * k, center.clone(), (dx / l) * 8 * k, (dz / l) * 8 * k);
      }
    },

    update(dt, player, playerOnGround) {
      const frameDt = dt;
      for (const m of list) {
        const dt = frameDt * slowOf(m);
        if (m.dead) continue; // dead monsters stay dead
        if (m.dying) {
          m.dying -= dt;
          const k = Math.max(0, m.dying / 0.25);
          m.root.scale.set(1 + (1 - k) * 0.6, k, 1 + (1 - k) * 0.6);
          if (m.dying <= 0) { m.dying = 0; m.dead = true; m.root.visible = false; m.respawn = 5; }
          continue;
        }
        m.phase += dt;
        if (m.lined) {
          // Standing in the line-up: stay put, face the player and bob a little.
          m.vel.set(0, 0, 0);
          m.root.rotation.y = Math.atan2(player.x - m.pos.x, player.z - m.pos.z);
          m.body.position.y = 0.33 + Math.abs(Math.sin(m.phase * 2)) * 0.03;
          m.body.position.z = 0; m.feet[0].position.z = m.feet[1].position.z = 0;
          m.root.position.copy(m.pos);
          m.flash -= dt;
          for (const mat of m.mats) mat.emissive.setScalar(m.flash > 0 ? 0.9 : 0);
          continue;
        }
        m.biteCool -= dt;
        m.lunge = Math.max(0, m.lunge - dt * 4);
        const dx = player.x - m.pos.x, dz = player.z - m.pos.z;
        const dist = Math.hypot(dx, dz);
        let dirX, dirZ;
        if (dist < 7) {
          // Chase, with a bit of zig-zag so they are harder to hit.
          const wig = Math.sin(m.phase * 3) * 0.6;
          dirX = dx / dist - dz / dist * wig;
          dirZ = dz / dist + dx / dist * wig;
        } else {
          m.retarget -= dt;
          if (m.retarget <= 0 || m.target.distanceTo(m.pos) < 0.5) {
            const [x, z] = randomSpot(null, 0);
            m.target.set(x, 0, z);
            m.retarget = 2 + Math.random() * 3;
          }
          dirX = m.target.x - m.pos.x;
          dirZ = m.target.z - m.pos.z;
        }
        const len = Math.hypot(dirX, dirZ) || 1;
        const stop = dist < 0.7 ? 0 : 1;
        m.vel.x += ((dirX / len) * m.speed * stop - m.vel.x) * Math.min(1, dt * 6);
        m.vel.z += ((dirZ / len) * m.speed * stop - m.vel.z) * Math.min(1, dt * 6);
        // Keep apart from each other.
        for (const o of list) {
          if (o === m || o.dead) continue;
          const ox = m.pos.x - o.pos.x, oz = m.pos.z - o.pos.z;
          const od = Math.hypot(ox, oz);
          if (od > 0.001 && od < 0.65) { m.pos.x += (ox / od) * (0.65 - od) * 0.5; m.pos.z += (oz / od) * (0.65 - od) * 0.5; }
        }
        m.pos.x += m.vel.x * dt;
        m.pos.z += m.vel.z * dt;
        room.clampFloor(m.pos, SIZE);

        // Bite the player when close.
        if (dist < 0.85 && playerOnGround && m.biteCool <= 0) {
          m.biteCool = 1;
          m.lunge = 1;
          playMonsterBite();
          onBitePlayer(10, m.root);
        }

        // Animate.
        const faceX = dist < 7 ? dx : m.vel.x, faceZ = dist < 7 ? dz : m.vel.z;
        m.root.rotation.y = Math.atan2(faceX, faceZ);
        const run = Math.hypot(m.vel.x, m.vel.z) / m.speed;
        const step = m.phase * 14;
        m.body.position.y = 0.33 + Math.abs(Math.sin(step)) * 0.08 * run + m.lunge * 0.12;
        m.body.position.z = m.lunge * 0.15;
        m.feet[0].position.z = Math.sin(step) * 0.1 * run;
        m.feet[1].position.z = -Math.sin(step) * 0.1 * run;
        m.root.position.copy(m.pos);
        m.flash -= dt;
        const e = m.flash > 0 ? 0.9 : 0;
        for (const mat of m.mats) mat.emissive.setScalar(e);
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.userData.life -= dt;
        p.userData.vel.y -= 12 * dt;
        p.position.addScaledVector(p.userData.vel, dt);
        if (p.position.y < 0.03) { p.position.y = 0.03; p.userData.vel.multiplyScalar(0.5); }
        p.scale.setScalar(Math.max(0.01, p.userData.life * 2));
        if (p.userData.life <= 0) { scene.remove(p); p.material.dispose(); particles.splice(i, 1); }
      }
    },

    // Send everyone away from the player (used when the player respawns).
    scatter(player) { for (const m of list) if (!m.dead) { m.lined = false; spawn(m, player); } },

    // Bring every monster back and stand them side by side in a row in front of the player.
    lineUp(player, yaw, ahead = 4, gap = 1.1) {
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      list.forEach((m, i) => {
        spawn(m, null);
        const o = (i - (list.length - 1) / 2) * gap;
        m.pos.set(player.x + fx * ahead + rx * o, 0, player.z + fz * ahead + rz * o);
        room.clampFloor(m.pos, SIZE);
        m.vel.set(0, 0, 0);
        m.lined = true;
        m.root.position.copy(m.pos);
      });
    },

    save: () => list.map((m) => ({ x: m.pos.x, z: m.pos.z, hp: m.hp, dead: m.dead || m.dying > 0, lined: !!m.lined })),
  };
}
