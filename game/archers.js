// A dozen elf archers lined up along the catwalk over Santa's door. They have candy cane bows strung with
// liquorice, and shoot peppermint-stick arrows with candy corn tips at the player.
import * as THREE from 'three';
import { bake } from './bake.js';
import { outlineHeld } from './hand.js';
import { caneTex } from './guards.js';
import { audioCtx, soundAt } from './sound.js';

const COUNT = 12, SCALE = 1.25, DECK = 8.1; // DECK: top of the catwalk's plating
const RANGE = 75, SPEED = 30, GRAV = 6, DAMAGE = 4, MAX_ARROWS = 48, STUCK_TIME = 5;
const BOW_Y = 0.76, BOW_Z = 0.44, TIP_Y = 0.42, TIP_Z = -0.14, DRAW = 0.14;

let onHit = null;
export const setOnArcherHit = (fn) => { onHit = fn; };

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, ...o });

// The arrow: nock at the origin, pointing along +z.
function makeArrow(cane) {
  const g = new THREE.Group();
  const add = (geo, m, z) => { const o = new THREE.Mesh(geo, m); o.position.z = z; g.add(o); return o; };
  const shaft = new THREE.CylinderGeometry(0.016, 0.016, 0.5, 8).rotateX(Math.PI / 2);
  add(shaft, cane, 0.25);
  // Candy corn tip: yellow base, orange middle, white point.
  add(new THREE.CylinderGeometry(0.038, 0.05, 0.05, 8).rotateX(Math.PI / 2), std(0xf7c531), 0.52);
  add(new THREE.CylinderGeometry(0.022, 0.038, 0.06, 8).rotateX(Math.PI / 2), std(0xf58a1f), 0.575);
  add(new THREE.ConeGeometry(0.022, 0.06, 8).rotateX(Math.PI / 2), std(0xfff6e6), 0.635);
  // Feathers: the twisted ends of a sweet wrapper.
  const wrap = std(0x43c06a);
  for (let i = 0; i < 3; i++) {
    const f = add(new THREE.BoxGeometry(0.008, 0.06, 0.12), wrap, 0.07);
    const a = i / 3 * Math.PI * 2;
    f.rotation.z = a; f.position.x = -Math.sin(a) * 0.035; f.position.y = Math.cos(a) * 0.035;
  }
  outlineHeld(g, 0.009);
  bake(g);
  return g;
}

// The bow: grip at the origin, standing along y, shooting along +z. Only the limbs are in the returned group.
function makeLimbs(cane, ink) {
  const g = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([[-TIP_Y, TIP_Z], [-0.34, -0.04], [-0.17, 0.03], [0, 0], [0.17, 0.03], [0.34, -0.04], [TIP_Y, TIP_Z]]
    .map(([y, z]) => new THREE.Vector3(0, y, z)));
  const tube = new THREE.TubeGeometry(curve, 28, 0.026, 8), uv = tube.attributes.uv;
  for (let i = 0; i < uv.count; i++) { const u = uv.getX(i); uv.setXY(i, uv.getY(i), u * 3); }
  g.add(new THREE.Mesh(tube, cane));
  const shell = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.038, 8), ink); g.add(shell);
  shell.userData.outline = true;
  const fancy = new THREE.Group(); g.add(fancy);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.13, 8), std(0x3f9a4a)); fancy.add(grip);
  const gum = std(0xe0479a);
  for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), gum); b.position.set(0, s * TIP_Y, TIP_Z); fancy.add(b); }
  outlineHeld(fancy, 0.011);
  bake(g);
  return g;
}

// A springy string twang, quieter from far off.
function twang(vol, at) {
  const a = audioCtx(); if (!a || vol < 0.004) return;
  const t = a.currentTime, o = a.createOscillator(), g = a.createGain(), f0 = 250 + Math.random() * 90;
  o.type = 'triangle';
  o.frequency.setValueAtTime(f0 * 1.7, t); o.frequency.exponentialRampToValueAtTime(f0, t + 0.06);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
  o.connect(g).connect(soundAt(at, 0)); o.start(t); o.stop(t + 0.3);
}

export function createArchers(interior, looks, ZB, solids = []) {
  const cane = new THREE.MeshStandardMaterial({ map: caneTex, roughness: 0.35 });
  const ink = new THREE.MeshBasicMaterial({ color: 0x1a1a1a, side: THREE.BackSide });
  const liquorice = std(0xb3122a);
  const limbsModel = makeLimbs(cane, ink), arrowModel = makeArrow(cane);
  const stringGeo = new THREE.CylinderGeometry(0.008, 0.008, 1, 5).translate(0, 0.5, 0);

  const archers = [];
  for (let i = 0; i < COUNT; i++) {
    // Odd spots, so each one stands between two railing posts.
    const x = i < COUNT / 2 ? -23 + i * 4 : 3 + (i - COUNT / 2) * 4;
    const g = looks[i % looks.length].clone();
    g.rotation.order = 'YXZ';
    const body = g.children.find((c) => c.type === 'Group');
    const arms = body.children.filter((c) => c.userData.idlePart === 'arm').sort((p, q) => p.position.x - q.position.x);
    g.scale.setScalar(SCALE * (0.96 + Math.random() * 0.08));
    g.position.set(x, DECK, ZB + 1.45);
    const bow = new THREE.Group(); bow.position.set(0, BOW_Y, BOW_Z); bow.rotation.z = -0.3; g.add(bow);
    const limbs = limbsModel.clone(); bow.add(limbs);
    const strings = [1, -1].map((s) => { const m = new THREE.Mesh(stringGeo, liquorice); m.userData.side = s; bow.add(m); return m; });
    const arrow = arrowModel.clone(); bow.add(arrow);
    interior.add(g);
    archers.push({ g, arms, bow, limbs, strings, arrow, t: -Math.random() * 3, rest: 1.5 + Math.random() * 1.5, kick: 0, phase: i * 1.3 });
  }

  // Arrows in flight and stuck in the floor: one instanced mesh per arrow material.
  arrowModel.updateMatrixWorld(true);
  const flying = [];
  arrowModel.traverse((m) => {
    if (!m.isMesh) return;
    const im = new THREE.InstancedMesh(m.geometry, m.material, MAX_ARROWS);
    im.userData.noInk = true; im.userData.part = m.matrixWorld.clone();
    im.frustumCulled = false; im.count = 0;
    interior.add(im); flying.push(im);
  });
  const shots = []; // { pos, vel, stuck }
  const FWD = new THREE.Vector3(0, 0, 1), dir = new THREE.Vector3(), q = new THREE.Quaternion(), size = new THREE.Vector3();
  const mx = new THREE.Matrix4(), out = new THREE.Matrix4(), last = new THREE.Vector3(), vel = new THREE.Vector3(), prev = new THREE.Vector3();
  let seen = false;

  // Swept arrow/board test in the floor plane.  Only the tall work-station panels carry coverH;
  // ordinary movement solids do not magically stop arrows above their visible geometry.
  const hitsCover = (a, b) => {
    for (const s of solids) {
      if (!s.coverH || Math.min(a.y, b.y) > s.coverH || Math.max(a.y, b.y) < 0) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      let lo = 0, hi = 1;
      for (const [p, v, mn, mx2] of [[a.x, dx, s[0], s[1]], [a.z, dz, s[2], s[3]]]) {
        if (Math.abs(v) < 1e-8) { if (p < mn || p > mx2) { lo = 2; break; } continue; }
        let t0 = (mn - p) / v, t1 = (mx2 - p) / v;
        if (t0 > t1) [t0, t1] = [t1, t0];
        lo = Math.max(lo, t0); hi = Math.min(hi, t1);
      }
      if (lo <= hi && hi >= 0 && lo <= 1) return true;
    }
    return false;
  };

  // The catwalk's plating (z from ZB to ZB + 2.4, just under DECK): nothing they shoot can go down through it.
  const DECK_Z1 = ZB + 2.4 + 0.15, bowAt = new THREE.Vector3();
  const throughDeck = (a, b) => {
    if ((a.y - DECK) * (b.y - DECK) > 0) return false;
    const k = (a.y - DECK) / (a.y - b.y || 1e-6), x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
    return z < DECK_Z1 && z > ZB - 0.2 && Math.abs(x) < 30;
  };
  const canSee = (a, p) => { a.bow.getWorldPosition(bowAt); return !throughDeck(bowAt, { x: p.x, y: p.y - 0.5, z: p.z }); };

  // Draw: 0 = string at rest, 1 = pulled right back. Bends the bow, and puts both hands where they belong.
  const pose = (a, draw) => {
    const bend = 1 + draw * 0.45, nock = TIP_Z - draw * DRAW;
    a.limbs.scale.set(1, 1 - draw * 0.06, bend);
    const tipY = TIP_Y * a.limbs.scale.y, dz = TIP_Z * bend - nock;
    for (const s of a.strings) {
      s.position.z = nock;
      s.rotation.x = Math.atan2(dz, s.userData.side * tipY);
      s.scale.y = Math.hypot(tipY, dz);
    }
    a.arrow.position.z = nock;
    const reach = (arm, z, side) => { // stretch an arm from its shoulder to a point on the bow's line
      arm.rotation.set(-1.6, 0, -side * Math.atan2(0.14, z));
      arm.scale.y = Math.hypot(0.14, z) / 0.31;
    };
    reach(a.arms[1], BOW_Z, 1);
    reach(a.arms[0], BOW_Z + nock, -1);
  };

  const shoot = (a, p, dist) => {
    if (shots.length >= MAX_ARROWS) shots.shift();
    const pos = a.bow.localToWorld(new THREE.Vector3(0, 0, 0.1));
    const t = Math.max(0.15, pos.distanceTo(p) / SPEED);
    // Aim a little ahead of a running player, and not perfectly, so they can be dodged.
    const miss = 0.15 + dist * 0.012, r = () => (Math.random() - 0.5) * 2 * miss;
    const v = new THREE.Vector3(
      (p.x + vel.x * t * 0.6 + r() - pos.x) / t,
      (p.y - 0.5 + r() * 0.5 - pos.y) / t + 0.5 * GRAV * t,
      (p.z + vel.z * t * 0.6 + r() - pos.z) / t);
    shots.push({ pos, vel: v, stuck: 0, attacker: a.g });
    twang(0.16 * Math.max(0.12, 1 - dist / 60), pos);
  };

  for (const a of archers) pose(a, 0);
  return {
    // The player has just walked in: bows down, no arrows about.
    reset() { shots.length = 0; seen = false; for (const a of archers) { a.t = -Math.random() * 2.5; a.kick = 0; } },
    update(dt, p, hold) {
      if (seen && dt > 0) { vel.subVectors(p, last).divideScalar(dt); if (vel.length() > 15) vel.set(0, 0, 0); } // not a teleport
      last.copy(p); seen = true;
      for (const a of archers) {
        const pos = a.g.position, dx = p.x - pos.x, dz = p.z - pos.z, d = Math.hypot(dx, dz);
        a.phase += dt;
        const yaw = Math.atan2(dx, dz), k = Math.min(1, dt * 7);
        a.g.rotation.y += Math.atan2(Math.sin(yaw - a.g.rotation.y), Math.cos(yaw - a.g.rotation.y)) * k;
        const lean = Math.min(0.5, Math.atan2(pos.y + 1 - p.y, Math.max(d, 1)));
        a.kick = Math.max(0, a.kick - dt * 4);
        a.g.rotation.x += (lean - a.kick * 0.12 - a.g.rotation.x) * k;
        a.g.rotation.z = Math.sin(a.phase * 1.7) * 0.025;
        // Load, pull back, hold a moment, let go.
        if (hold || d > RANGE || !canSee(a, p)) a.t = Math.min(a.t, 0); else a.t += dt;
        const pull = THREE.MathUtils.smoothstep(a.t, 0.3, 1.2);
        if (a.t >= 1.6) {
          shoot(a, p, d);
          a.t = -a.rest - Math.random(); a.kick = 1;
          pose(a, 0);
        } else pose(a, pull);
        a.arrow.visible = a.kick <= 0;
      }
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        if (s.stuck > 0) { if ((s.stuck += dt) > STUCK_TIME) shots.splice(i, 1); continue; }
        prev.copy(s.pos);
        s.vel.y -= GRAV * dt;
        s.pos.addScaledVector(s.vel, dt);
        if (hitsCover(prev, s.pos) || prev.y > DECK && throughDeck(prev, s.pos)) { shots.splice(i, 1); continue; }
        // Closest the arrow came to the player during this step.
        const sx = s.pos.x - prev.x, sz = s.pos.z - prev.z, l2 = sx * sx + sz * sz;
        const k = l2 > 1e-8 ? THREE.MathUtils.clamp(((p.x - prev.x) * sx + (p.z - prev.z) * sz) / l2, 0, 1) : 0;
        const y = prev.y + (s.pos.y - prev.y) * k;
        if (Math.hypot(prev.x + sx * k - p.x, prev.z + sz * k - p.z) < 0.38 && y < p.y + 0.2 && y > p.y - 1.7) {
          shots.splice(i, 1); onHit?.(DAMAGE, s.attacker); continue;
        }
        if (Math.abs(s.pos.x) > 29.8 || s.pos.z > 9.8) { shots.splice(i, 1); continue; }
        if (s.pos.y < 0.02) { s.pos.y = 0.02; s.stuck = 0.001; } // sticks in the floor for a while
      }
      for (const im of flying) im.count = shots.length;
      for (let i = 0; i < shots.length; i++) {
        const s = shots[i];
        q.setFromUnitVectors(FWD, dir.copy(s.vel).normalize());
        const z = SCALE * (s.stuck ? Math.min(1, Math.max(0.01, (STUCK_TIME - s.stuck) * 3)) : 1);
        // Drawn back from its tip, so a stuck arrow stands out of the floor.
        prev.copy(s.pos).addScaledVector(dir, -0.58 * z);
        mx.compose(prev, q, size.setScalar(z));
        for (const im of flying) im.setMatrixAt(i, out.multiplyMatrices(mx, im.userData.part));
      }
      for (const im of flying) im.instanceMatrix.needsUpdate = true;
    },
  };
}
