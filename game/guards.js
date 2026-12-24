// Elf guards on the red carpet in front of Santa's door at the far end of the factory. They stand to attention
// with candy cane spears (the two by the door cross theirs over the carpet) and don't budge, whatever the rest
// of the factory is doing, until the player gets up close; then they run in and stab at the player with the spears.
import { struck, slowOf, passed } from './slow.js';
import * as THREE from 'three';
import { outlineHeld } from './hand.js';
import { playDeathCry, playWhoosh } from './sound.js';
import { chooseDeathPose, applyDeathPose } from './deathpose.js';
import { shoulder } from './mobnav.js';
import { stagger, reelStep, applyLean } from './stagger.js';

// How close they stand to the player, how far a thrust reaches, and what it does.
const STAND = 1.55, REACH = 2.1, DAMAGE = 10, HP = 80;
let onHit = null;
export const setOnGuardHit = (fn) => { onHit = fn; };

export const caneTex = (() => {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = '#fbf6ee'; g.fillRect(0, 0, 64, 256);
  g.fillStyle = '#d42a2a';
  for (let y = -64; y < 320; y += 48) { g.beginPath(); g.moveTo(0, y); g.lineTo(64, y + 40); g.lineTo(64, y + 58); g.lineTo(0, y + 18); g.fill(); }
  g.fillStyle = '#3f9a4a';
  for (let y = -40; y < 320; y += 48) { g.beginPath(); g.moveTo(0, y); g.lineTo(64, y + 40); g.lineTo(64, y + 44); g.lineTo(0, y + 4); g.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
})();

// A candy cane spear, built along +y with the grip at the origin: a straight striped shaft
// and a pointed peppermint spearhead.
function makeSpear() {
  const g = new THREE.Group();
  const cane = new THREE.MeshStandardMaterial({ map: caneTex, roughness: 0.35 });
  const mint = new THREE.MeshStandardMaterial({ color: 0xfbf6ee, roughness: 0.3 });
  const red = new THREE.MeshStandardMaterial({ color: 0xd42a2a, roughness: 0.35 });
  const shaftG = new THREE.CylinderGeometry(0.03, 0.035, 2.3, 10);
  const uv = shaftG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 6);
  const shaft = new THREE.Mesh(shaftG, cane); shaft.position.y = 0.4; g.add(shaft);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 10), red); collar.position.y = 1.56; g.add(collar);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.32, 4), mint); head.position.y = 1.75; head.rotation.y = Math.PI / 4; g.add(head);
  const stripe = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.1, 4), red); stripe.position.y = 1.64; stripe.rotation.y = Math.PI / 4; g.add(stripe);
  const butt = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), red); butt.position.y = -0.76; g.add(butt);
  outlineHeld(g, 0.012);
  return g;
}

const angTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export function createGuards(interior, looks, ZB, yell, clear) {
  // [post x, post z, crosses spear over the carpet]
  const SPOTS = [
    [-1.95, ZB + 1.9, true], [1.95, ZB + 1.9, true],
    [-2.5, ZB + 5.2, false], [2.5, ZB + 5.2, false],
    [-2.5, ZB + 8.5, false], [2.5, ZB + 8.5, false],
  ];
  // Walk, sliding along machines and walls. The strip by the door counts as open floor.
  const open = (x, z) => clear(x, z, 0.35) || (Math.abs(x) < 6 && z > ZB + 1.2 && z < ZB + 5);
  const move = (pos, dx, dz) => {
    if (open(pos.x + dx, pos.z + dz)) { pos.x += dx; pos.z += dz; }
    else if (open(pos.x + dx, pos.z)) pos.x += dx;
    else if (open(pos.x, pos.z + dz)) pos.z += dz;
  };
  const tmp = new THREE.Vector3();
  const oneSpear = makeSpear(); // the rest are copies, so they are drawn together
  const guards = SPOTS.map(([x, z, cross], i) => {
    const g = looks[(i + 1) % looks.length].clone();
    g.rotation.order = 'YXZ';
    const body = g.children.find((c) => c.type === 'Group');
    const arms = body.children.filter((c) => c.userData.idlePart === 'arm').sort((p, q) => p.position.x - q.position.x);
    for (const a of arms) a.userData.baseZ = a.rotation.z;
    const legs = g.children.filter((c) => c.userData.idlePart === 'leg').sort((p, q) => p.position.x - q.position.x);
    const yaw = x < 0 ? Math.PI / 2 : -Math.PI / 2; // facing in across the carpet
    g.position.set(x, 0, z); g.rotation.y = yaw;
    const spear = oneSpear.clone(); g.add(spear);
    interior.add(g);
    return { g, arms, legs, spear, post: { x, z, yaw }, cross, phase: i * 1.7, jab: 0,
      hp: HP, hurt: 0, dead: -1, atk: -1, wait: 0.2 + i * 0.25, speed: 3.6 + (i % 3) * 0.4 };
  });

  let alert = false, calm = 0, passive = false; // passive: they let the player by, until one is hit
  const inZone = (p, zMax, xMax = 5) => Math.abs(p.x) < xMax && p.z < ZB + zMax;
  return {
    reset(standDown = false) {
      passive = standDown; alert = false; calm = 0;
      for (const q of guards) { if (q.dead >= 0) continue; q.atk = -1; q.g.position.set(q.post.x, 0, q.post.z); q.g.rotation.set(0, q.post.yaw, 0); }
    },
    update(dt, p) {
      // When the player comes up the carpet they attack; they go back to their posts once the player has gone.
      for (let i = guards.length - 1; i >= 0; i--) {
        const q = guards[i];
        if (q.dead < 0) continue;
        // Knocked flat, lies still, then sinks away.
        q.dead += dt;
        const k = Math.min(1, q.dead / 0.45), sink = Math.max(0, Math.min(1, (q.dead - 1.15) / 1.35));
        applyDeathPose(q.g, q, k);
        const reel = reelStep(q, dt);
        move(q.g.position, reel.x, reel.z);
        applyLean(q.g, q.g.rotation.y, reel, 1 - k);
        q.g.position.y = Math.sin(k * Math.PI) * 0.15 - sink * 2.8;
        if (q.dead > 2.5) { q.g.removeFromParent(); guards.splice(i, 1); }
      }
      if (!alert && !passive && inZone(p, 13, 6) && guards.some((q) => q.dead < 0)) { alert = true; calm = 0;
        const up = guards.filter((q) => q.dead < 0);
        yell(0.16, up[0].g.position); setTimeout(() => yell(0.12, up[up.length - 1].g.position), 180);
      }
      if (alert && !inZone(p, 24, 16)) { if ((calm += dt) > 2) alert = false; } else calm = 0;
      const watch = !alert && inZone(p, 24, 9); // they turn their heads to track the player well before attacking
      const frameDt = dt;
      for (const q of guards) {
        if (q.dead >= 0) continue;
        const dt = frameDt * slowOf(q);
        q.phase += dt;
        const g = q.g, pos = g.position, [L, R] = q.arms;
        const reel = reelStep(q, dt, q.hurt > 0), go = reel.go;
        if (Math.abs(reel.x) + Math.abs(reel.z) > 1e-4) move(pos, reel.x, reel.z);
        const px = p.x - pos.x, pz = p.z - pos.z, pd = Math.hypot(px, pz);
        let walk = 0, dx = 0, dz = 0;
        if (alert) {
          // Run up to spear's length, and back off if the player walks right into them.
          if (pd > STAND + 0.15) { const st = Math.min(pd - STAND, q.speed * dt * go); move(pos, px / pd * st, pz / pd * st); walk = 1; }
          else if (pd < 1 && pd > 1e-4) { const st = Math.min(1 - pd, 3 * dt); move(pos, -px / pd * st, -pz / pd * st); }
          for (const o of guards) { // keep apart, so they spread out round the player
            if (o === q || o.dead >= 0) continue;
            const ox = pos.x - o.g.position.x, oz = pos.z - o.g.position.z, od = Math.hypot(ox, oz);
            if (od < 1 && od > 1e-4) { const st = Math.min((1 - od) * 0.5, 2 * dt); move(pos, ox / od * st, oz / od * st); }
          }
        } else {
          dx = q.post.x - pos.x; dz = q.post.z - pos.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.05) { const st = Math.min(d, 1.6 * dt); pos.x += dx / d * st; pos.z += dz / d * st; walk = d > 0.15 ? 1 : 0; }
        }
        const face = alert || (watch && !walk) ? Math.atan2(px, pz) : walk ? Math.atan2(dx, dz) : q.post.yaw;
        g.rotation.y = angTo(g.rotation.y, face, Math.min(1, dt * (alert ? 10 : 6)));
        const ph = q.phase * 11;
        pos.y = walk ? Math.abs(Math.sin(ph)) * 0.08 * go : 0;
        g.rotation.z = walk ? Math.sin(ph) * 0.1 * go : 0;
        const [LL, RL] = q.legs;
        if (walk) { LL.rotation.x = Math.sin(ph + Math.PI) * 0.8 * go; RL.rotation.x = Math.sin(ph) * 0.8 * go; }
        else for (const l of q.legs) l.rotation.x *= Math.max(0, 1 - dt * 8);
        // Attack: draw the spear back, thrust it (that's when it hurts), then recover.
        if (q.atk >= 0 || (alert && pd < REACH && (q.wait -= dt) <= 0)) {
          const was = Math.max(0, q.atk);
          q.atk = was + dt;
          if (was < 0.5 && q.atk >= 0.5) {
            playWhoosh();
            if (pd < REACH + 0.25 && p.y < 2.9) onHit?.(DAMAGE, q.g); // jumped over or stepped back: it misses
          }
          if (q.atk > 0.85) { q.atk = -1; q.wait = 0.5 + Math.random() * 0.9; }
        }
        const ss = THREE.MathUtils.smoothstep, a = q.atk;
        q.jab = a < 0 ? 0 : a < 0.38 ? -ss(a, 0, 0.38) * 0.6 : a < 0.5 ? -0.6 + ss(a, 0.38, 0.5) * 1.6 : 1 - ss(a, 0.55, 0.85);
        if (alert) { // spear levelled in both hands, pointing at the player
          L.rotation.set(-1.35, 0, L.userData.baseZ * 0.1); R.rotation.set(-1.25 - q.jab * 0.3, 0, R.userData.baseZ * 0.1);
          g.rotation.x = 0.08 + q.jab * 0.15;
        } else { // at attention, spear held upright (or crossed over the carpet) in the right hand
          L.rotation.set(0, 0, L.userData.baseZ * 0.6); R.rotation.set(-0.55, 0, R.userData.baseZ * 0.5);
          g.rotation.x = 0;
        }
        if (q.hurt > 0) q.hurt -= dt;
        applyLean(g, g.rotation.y, reel);
        // Spear sits in the right hand, aimed in the guard's own frame.
        g.updateWorldMatrix(true, true);
        tmp.set(0, -0.31, 0); R.localToWorld(tmp); g.worldToLocal(tmp);
        q.spear.position.copy(tmp);
        if (alert) { q.spear.position.y += 0.05; q.spear.position.z += q.jab * 0.4 - 0.55; q.spear.rotation.set(1.42, 0, 0); }
        else q.spear.rotation.set(q.cross && !walk ? 1.1 : 0.05, 0, 0);
      }
    },
    // The nearest living guard along a punch: { q, t }, or null.
    target(ray, maxT, rayHits) {
      let best = null;
      for (const q of guards) {
        if (q.dead >= 0 || passed(q)) continue;
        const t = rayHits(ray, q.g.position, 1, best ? best.t : maxT, q.g);
        if (t !== null) best = { q, t };
      }
      return best;
    },
    // Hits a guard found by target(). Returns the same as an elf's punch.
    hit(q, ray, damage) {
      const pos = q.g.position;
      struck(q);
      q.hp -= damage; q.hurt = 0.3; alert = true; passive = false; calm = 0;
      stagger(q, ray.direction, 0.45);
      if (q.hp > 0) { yell(0.12, pos); return { killed: false, x: pos.x, y: 0, z: pos.z }; }
      q.dead = 0; chooseDeathPose(q, Math.atan2(ray.direction.x, ray.direction.z));
      playDeathCry(1.1, 0.45, pos);
      return { killed: true, x: pos.x, y: 0, z: pos.z };
    },
    // Guards are solid, but only their own bodies (they step back too, so the player slides round them smoothly).
    pushOut(p, r) {
      for (const q of guards) {
        if (q.dead >= 0) continue;
        const dx = p.x - q.g.position.x, dz = p.z - q.g.position.z, d = Math.hypot(dx, dz), min = 0.2 + r;
        if (d >= min || d < 1e-4) continue;
        const to = { x: q.g.position.x, z: q.g.position.z };
        shoulder(p, to, dx / d, dz / d, min - d, { keepOut: () => {} });
        move(q.g.position, to.x - q.g.position.x, to.z - q.g.position.z); // only where there's room
      }
    },
  };
}
