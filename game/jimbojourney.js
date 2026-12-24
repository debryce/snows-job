import * as THREE from 'three';
import { buildCookieJimbo } from './enemies.js';
import { playCrackle } from './sound.js';

// Jimbo's trip from Santa's table to Cookie Joe.  He is kept separate from the
// baked room/bakery scenery because he crosses between those two worlds.
export function createJimboJourney(scene, saved = {}) {
  const jimbo = buildCookieJimbo();
  const root = jimbo.root;
  root.name = 'Rescued Cookie Jimbo';
  root.visible = false;
  root.userData.anyZone = true;
  root.rotation.order = 'YXZ'; // tilt (x) is around his own side, after he turns to face (y)
  scene.add(root);

  const old = saved?.jimboJourney || {};
  let phase = typeof old.phase === 'string' ? old.phase : (saved?.jimboFreed ? 'talk' : 'tied');
  let t = Number.isFinite(old.t) ? old.t : 0;
  let whistled = old.whistled === true;
  let needsPlacement = !saved?.jimboJourney && saved?.jimboFreed === true;
  if (Array.isArray(old.position) && old.position.length === 3) root.position.fromArray(old.position);

  const caption = document.createElement('div');
  caption.style.cssText = 'position:fixed;left:50%;bottom:15%;transform:translateX(-50%);max-width:720px;padding:12px 20px;border-radius:14px;background:rgba(26,12,8,.86);border:2px solid #e8bd69;color:white;font:bold 22px Georgia,serif;text-align:center;text-shadow:0 2px 2px #000;z-index:8;display:none;pointer-events:none';
  document.body.append(caption);

  let hopV = 0, stride = 0, swing = 0, asked = false; // asked: his talk box has been opened this phase
  // Legs swing back and forth while he walks, and settle when he stops.
  const stepLegs = (dt) => {
    swing += dt * 10;
    const a = Math.sin(swing) * 0.6 * stride;
    jimbo.legs[0].rotation.x = a; jimbo.legs[1].rotation.x = -a;
  };
  const spot = new THREE.Vector3(), lastP = new THREE.Vector3();
  let lastSet = false, backX = 0, backZ = 1;
  const desired = new THREE.Vector3(), target = new THREE.Vector3(), delta = new THREE.Vector3();
  const show = (text) => { caption.textContent = text; caption.style.display = text ? 'block' : 'none'; };
  const face = (p) => { const dx = p.x - root.position.x, dz = p.z - root.position.z; if (Math.hypot(dx, dz) > .01) root.rotation.y = Math.atan2(dx, dz); };
  const walkTo = (p, speed, dt) => {
    delta.copy(p).sub(root.position); delta.y = 0;
    const d = delta.length();
    stride = d > .02 ? Math.min(1, stride + dt * 6) : Math.max(0, stride - dt * 6);
    if (d > .02) {
      const step = Math.min(d, speed * dt);
      root.position.addScaledVector(delta, step / d);
      root.rotation.y = Math.atan2(delta.x, delta.z);
      root.rotation.z = Math.sin(swing) * .08;
      root.position.y = p.y + Math.abs(Math.sin(swing)) * .035;
    }
    return d;
  };

  // One hit and he crumbles: 100 bits of cookie (dough, darker crust, chocolate chips) spray out and stay on the floor.
  const CRUMBS = 100;
  let crumbs = null; const bits = [];
  const cm = new THREE.Matrix4(), cq = new THREE.Quaternion(), ce = new THREE.Euler(), cs = new THREE.Vector3(), cp = new THREE.Vector3();
  function buildCrumbs() {
    if (crumbs) return;
    const geo = new THREE.DodecahedronGeometry(0.07, 0);
    { const P = geo.attributes.position; for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) * (0.8 + (i * 37 % 7) / 14), P.getY(i) * (0.55 + (i * 13 % 5) / 10), P.getZ(i) * (0.8 + (i * 29 % 6) / 12)); geo.computeVertexNormals(); }
    const body = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), CRUMBS);
    const ink = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0x2a1608, side: THREE.BackSide }), CRUMBS);
    const cols = [0xd39a55, 0xc48443, 0xe0ad6a, 0x9a5f2c, 0x3b2214];
    for (let i = 0; i < CRUMBS; i++) body.setColorAt(i, new THREE.Color(cols[i % 9 === 0 ? 4 : i % 4]));
    for (const m of [body, ink]) { m.frustumCulled = false; m.count = 0; m.userData.noInk = true; m.userData.anyZone = true; }
    crumbs = new THREE.Group(); crumbs.name = 'Jimbo crumbs'; crumbs.add(body, ink); crumbs.userData.anyZone = true; scene.add(crumbs);
    crumbs.userData.body = body; crumbs.userData.ink = ink;
  }
  // settled: lay them straight down where they'd have landed (after a reload).
  function shatter(dx, dz, settled = false) {
    buildCrumbs();
    const o = root.position, floor = o.y;
    let seed = 7; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    bits.length = 0;
    for (let i = 0; i < CRUMBS; i++) {
      const a = r() * Math.PI * 2, sp = 1 + r() * 3.5, h = r() * 1.0;
      const b = { x: o.x + Math.cos(a) * 0.15, y: floor + 0.15 + h * 0.9, z: o.z + Math.sin(a) * 0.15,
        vx: Math.cos(a) * sp + dx * 2.5, vy: 1.5 + r() * 4, vz: Math.sin(a) * sp + dz * 2.5,
        rx: r() * 6, ry: r() * 6, sx: (r() - 0.5) * 14, sy: (r() - 0.5) * 14, k: 0.6 + r() * (i % 9 === 0 ? 0.5 : 1.4), floor, still: false };
      if (settled) { const tt = 0.7; b.x += b.vx * tt * 0.6; b.z += b.vz * tt * 0.6; b.y = floor + 0.03 * b.k; b.still = true; }
      bits.push(b);
    }
    crumbs.userData.body.count = crumbs.userData.ink.count = CRUMBS;
    root.visible = false;
    drawCrumbs();
  }
  function drawCrumbs() {
    const { body, ink } = crumbs.userData;
    bits.forEach((b, i) => {
      cq.setFromEuler(ce.set(b.rx, b.ry, 0));
      body.setMatrixAt(i, cm.compose(cp.set(b.x, b.y, b.z), cq, cs.setScalar(b.k)));
      ink.setMatrixAt(i, cm.compose(cp, cq, cs.setScalar(b.k * 1.22)));
    });
    body.instanceMatrix.needsUpdate = ink.instanceMatrix.needsUpdate = true;
  }
  function stepCrumbs(dt) {
    let moving = false;
    for (const b of bits) {
      if (b.still) continue; moving = true;
      b.vy -= 14 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.rx += b.sx * dt; b.ry += b.sy * dt;
      const low = b.floor + 0.03 * b.k;
      if (b.y < low) { b.y = low; b.vy *= -0.3; b.vx *= 0.55; b.vz *= 0.55; b.sx *= 0.5; b.sy *= 0.5; if (Math.abs(b.vy) < 0.4 && Math.hypot(b.vx, b.vz) < 0.3) b.still = true; }
    }
    if (moving) drawCrumbs();
  }
  const hc = new THREE.Vector3(), hp = new THREE.Vector3();
  // Anything the player swings or shoots at him: he only has 1 HP.
  function hit(ray, maxT = Infinity) {
    if (phase !== 'follow' || !root.visible) return false;
    hc.copy(root.position); hc.y += 0.55;
    ray.closestPointToPoint(hc, hp);
    const along = hp.clone().sub(ray.origin).dot(ray.direction);
    if (along < 0 || along > maxT || hp.distanceToSquared(hc) > 0.42 * 0.42) return false;
    phase = 'dead'; t = 0; show('');
    const d = Math.hypot(ray.direction.x, ray.direction.z) || 1;
    shatter(ray.direction.x / d, ray.direction.z / d);
    playCrackle?.(1); playCrackle?.(0.7);
    return true;
  }

  function freed(at) {
    phase = 'talk'; t = 0; root.visible = true; hopV = 0; asked = false;
    root.position.set(at.x, Math.max(0, at.y - 0.45), at.z); root.rotation.set(0, 0, 0); // standing on the table top
  }

  function arriveYard(yardPoint) {
    phase = 'yard'; t = 0; root.visible = true; asked = false;
    yardPoint(root.position, 1.1, -23.2, 0.08);
    root.rotation.set(0, 0, 0);
  }

  function update(dt, ctx) {
    t += dt;
    if (phase === 'dead') { root.visible = false; if (crumbs) crumbs.visible = ctx.zone === 'workroom'; stepCrumbs(dt); show(''); return; }
    if (phase === 'talk' || phase === 'home' || phase === 'yard' && t < 6.5) stride = Math.max(0, stride - dt * 6);
    stepLegs(dt);
    root.visible = phase !== 'tied' && (ctx.zone === 'workroom' || ctx.zone === 'surface');
    show('');

    if (phase === 'talk' || phase === 'follow') {
      if (ctx.zone !== 'workroom') return;
      if (needsPlacement) {
        root.position.set(ctx.player.x + Math.sin(ctx.camera.rotation.y) * 1.4, 0, ctx.player.z + Math.cos(ctx.camera.rotation.y) * 1.4);
        needsPlacement = false;
      }
      if (phase === 'talk') {
        // Older saves left him at floor height inside the table: lift him back onto its top.
        if (root.position.y < 0.05 && ctx.jimboSpot?.(spot)) root.position.set(spot.x, Math.max(0, spot.y - 0.45), spot.z);
        face(ctx.player);
        // Stands up first: from lying on his back he sits up, catches his breath, then gets to his feet.
        const R = 2.6;
        if (t < R) {
          const ez = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
          const sit = ez(t / 0.9), stand = ez((t - 1.4) / 1.0);
          const tilt = -Math.PI / 2 * (1 - 0.55 * sit) * (1 - stand);
          root.rotation.x = tilt + (t > 0.9 && t < 1.4 ? Math.sin((t - 0.9) * 18) * 0.05 : 0);
          root.rotation.z = t < 0.9 ? Math.sin(t * 22) * 0.06 : 0; // wriggling free
          root.position.y = (ctx.jimboSpot?.(spot) ? Math.max(0, spot.y - 0.45) : root.position.y) + 0.09 * (1 - stand) + Math.sin(stand * Math.PI) * 0.06;
          return;
        }
        root.rotation.x = 0;
        root.rotation.z = Math.sin(t * 3) * .035;
        // A normal talk box; once the player has read it and closed it, he follows.
        if (!asked) { asked = true; if (!ctx.talking?.()) ctx.say?.('start'); }
        else if (!ctx.talking?.()) { asked = false; phase = 'follow'; t = 0; hopV = root.position.y > 0.05 ? 3.2 : 0; }
      } else {
        // Behind the player from the way they last walked (not where they look); he stands still once there.
        const mx = ctx.player.x - lastP.x, mz = ctx.player.z - lastP.z, md = Math.hypot(mx, mz);
        if (!lastSet || md > 3) { lastP.copy(ctx.player); lastSet = true; }
        else if (md > 0.25) { backX = -mx / md; backZ = -mz / md; lastP.copy(ctx.player); }
        desired.set(ctx.player.x + backX * 1.6, 0, ctx.player.z + backZ * 1.6);
        if (Math.hypot(desired.x - root.position.x, desired.z - root.position.z) < 0.45 && root.position.y <= 0.05 && hopV <= 0) {
          stride = Math.max(0, stride - dt * 6); face(ctx.player); return;
        }
        const airY = root.position.y;
        if (airY > 0.05 || hopV > 0) {
          // Hop down off the table, then walk after the player.
          hopV -= 13 * dt;
          walkTo(desired, 2.4, dt);
          root.position.y = Math.max(0, airY + hopV * dt);
          if (root.position.y <= 0) hopV = 0;
        } else {
          if (desired.distanceTo(root.position) > 7) root.position.copy(desired);
          walkTo(desired, 2.7, dt);
        }
      }
      return;
    }

    if (phase === 'yard') {
      if (ctx.zone !== 'surface') return;
      // Thank the player, then cross the yard to the right.  At the iron fence Jimbo turns
      // sideways and carefully squeezes between two bars before walking on.
      if (t < 6.5) {
        root.rotation.x = 0;
        face(ctx.player);
        if (!asked) { if (t > 1.2) { asked = true; if (!ctx.talking?.()) ctx.say?.('yard'); } } // once the camera has turned to him
        else if (!ctx.talking?.() && t < 6.4) t = 6.4; // read and closed: on he goes
        else if (ctx.talking?.()) t = Math.min(t, 6.3); // waits for the player to finish reading
      } else {
        const w = t - 6.5;
        // Out to the right: across the yard to the right-hand fence and through it.
        if (w < 4.8) ctx.yardPoint(target, 13.4, -27, 0.08);
        else if (w < 6.25) ctx.yardPoint(target, 17.6, -27, 0.08);
        else ctx.yardPoint(target, 21.5, -27, 0.08);
        walkTo(target, w < 4.8 ? 2.9 : 1.65, dt);
        root.scale.x = w > 4.45 && w < 6.45 ? .28 : .64;
        if (w > 4.45 && w < 6.45) root.rotation.y += Math.PI / 2;
        if (w >= 8.7) { phase = 'bakery'; t = 0; root.scale.setScalar(.64); }
      }
      target.copy(root.position); target.y += .88;
      const to = target.sub(ctx.camera.position);
      const wantYaw = Math.atan2(-to.x, -to.z), wantPitch = Math.atan2(to.y, Math.hypot(to.x, to.z));
      const k = 1 - Math.exp(-dt * 4.5);
      ctx.camera.rotation.y += Math.atan2(Math.sin(wantYaw - ctx.camera.rotation.y), Math.cos(wantYaw - ctx.camera.rotation.y)) * k;
      ctx.camera.rotation.x += (wantPitch - ctx.camera.rotation.x) * k;
      ctx.camera.rotation.z = 0;
      return;
    }

    if (phase === 'bakery') {
      if (ctx.zone !== 'surface') return;
      // Once he is through the gate he makes his own way across the globe.  The
      // final point is beside Cookie Joe in the storage room.
      const joe = ctx.joePoint(target);
      const d = joe.distanceTo(root.position);
      walkTo(joe, d > 35 ? 4.1 : 2.6, dt);
      if (d < .35) { phase = 'home'; t = 0; root.position.copy(joe); root.rotation.z = 0; }
      return;
    }

    if (phase === 'home') {
      if (ctx.zone === 'surface') ctx.joePoint(root.position);
      root.rotation.z = Math.sin(t * 2.2) * .025;
    }
  }

  if (phase === 'dead') shatter(0, 0, true);

  return {
    freed,
    arriveYard,
    update,
    hit,
    reset() { if (crumbs) crumbs.userData.body.count = crumbs.userData.ink.count = 0; bits.length = 0; phase = 'tied'; t = 0; whistled = false; needsPlacement = false; root.visible = false; root.scale.setScalar(.64); show(''); },
    restore(s) {
      const j = s?.jimboJourney;
      if (!j || typeof j.phase !== 'string') return;
      phase = j.phase; t = Number.isFinite(j.t) ? j.t : 0; whistled = j.whistled === true; needsPlacement = false;
      if (Array.isArray(j.position) && j.position.length === 3) root.position.fromArray(j.position);
      if (phase === 'dead') shatter(0, 0, true);
    },
    whistle() { if (!this.needsWhistle) return false; whistled = true; return true; },
    get whistled() { return whistled; },
    get cutsceneActive() { return phase === 'talk' || phase === 'yard'; },
    get needsWhistle() { return (phase === 'bakery' || phase === 'home' || phase === 'dead') && !whistled; },
    get escaped() { return phase === 'bakery' || phase === 'home' || phase === 'dead'; }, // (crumbled counts too: the story goes on)
    get following() { return phase === 'talk' || phase === 'follow'; },
    save: () => ({ jimboJourney: { phase, t, whistled, position: root.position.toArray() } }),
  };
}
