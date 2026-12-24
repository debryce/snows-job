import * as THREE from 'three';
import { outlineHeld } from './hand.js';
import { santaSays } from './santavoice.js';
import { playDoor, playKnifeDraw, playMagicCharge, playSantaStep } from './sound.js';
import { yardDoor } from './yarddoor.js';
import { createSantaBoss } from './santaboss.js';
import { dressSanta, strokeTex, wobbly } from './santafigure.js';

// The cutscene in Santa's living room: he comes in from the yard, walks round to the couch, sits down in front of
// Cookie Jimbo (pulling the table up to him), takes out a fork and knife and leans in. Everything follows from one
// number, the time t since it began, so it can be picked up anywhere. From DINNER_END on he sits there sawing away very
// slowly, until the player gets close: then he sees them, gets angry
// and gets up to fight (santaboss.js).
export const DINNER_END = 15.5;
const WALK_AT = 1, SPEED = 2.9, STAND_Y = 0.78, SIT_Y = 0.62;
const SEE = 3.3; // how close the player gets before he notices
const UPPER = 0.4, FORE = 0.48; // arm lengths

const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const mix = (a, b, k) => a + (b - a) * k;
const angMix = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

function buildFigure() {
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });
  const red = mat(0xffffff, { map: strokeTex('#c92a2a', ['#b02222', '#d83a3a'], 900, 6, 2) });
  const white = mat(0xffffff, { map: strokeTex('#f4f4f4', ['#ffffff', '#dcdcdc', '#e9e9e9'], 1400, 7, 3), roughness: 1 });
  const gold = mat(0xf2c230, { metalness: 0.5, roughness: 0.35 }), black = mat(0x1d1d1d, { roughness: 0.5 }), leather = mat(0x2a1a12, { roughness: 0.6 });
  const silver = mat(0xdfe4ea, { metalness: 0.75, roughness: 0.2 });
  const keep = new Set(), K = (o) => { keep.add(o); return o; }, noInk = (o) => { o.userData.outline = true; return o; };
  const add = (geo, m, x, y, z, parent, rx = 0, ry = 0, rz = 0) => {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); parent.add(o); return o;
  };
  const up = new THREE.Vector3(0, 1, 0), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const limb = (a, b, r1, r2, m, parent, joint = true) => {
    const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
    const o = add(new THREE.CylinderGeometry(r2, r1, len, 12), m, 0, 0, 0, parent);
    o.position.copy(a).addScaledVector(dir, 0.5); o.quaternion.setFromUnitVectors(up, dir.normalize());
    if (joint) add(new THREE.SphereGeometry(r2, 12, 8), m, b.x, b.y, b.z, parent);
    return o;
  };
  const santa = new THREE.Group(); santa.rotation.order = 'YXZ'; // faces -z
  const skin = mat(0xf3c5a5);
  const head = dressSanta({ mat, red, white, gold, black, skin, cheek: mat(0xf08f8f), noseMat: mat(0xe8807a), eyeWhite: mat(0xffffff, { roughness: 0.3 }), add, limb, noInk, K, V }, santa);
  head.rotation.order = 'YXZ';
  const brows = head.children.filter((o) => Math.abs(o.position.y - 0.17) < 1e-4 && Math.abs(Math.abs(o.position.x) - 0.12) < 1e-4);
  // Legs with knees. Thigh and shin are one unit long and stretched to fit (short under the coat, longer when he sits).
  const legs = [-1, 1].map((s) => {
    const hip = new THREE.Group(), knee = new THREE.Group(), foot = new THREE.Group(); santa.add(hip); hip.add(knee); knee.add(foot);
    const thigh = K(add(new THREE.CylinderGeometry(0.17, 0.165, 1, 12).translate(0, -0.5, 0), red, 0, 0, 0, hip));
    add(new THREE.SphereGeometry(0.165, 12, 8), red, 0, 0, 0, knee);
    const shin = K(add(new THREE.CylinderGeometry(0.16, 0.145, 1, 12).translate(0, -0.5, 0), red, 0, 0, 0, knee));
    add(new THREE.TorusGeometry(0.15, 0.06, 6, 14), white, 0, 0.02, 0, foot, Math.PI / 2);
    K(add(wobbly(new THREE.CapsuleGeometry(0.15, 0.22, 4, 10), 0.03, s + 2), black, 0, -0.12, -0.08, foot, Math.PI / 2)).scale.set(1, 1.1, 0.85);
    add(new THREE.BoxGeometry(0.3, 0.05, 0.5), leather, 0, -0.24, -0.08, foot);
    return { s, hip, knee, foot, thigh, shin };
  });
  // Arms with elbows, fur cuffs and black mittens.
  const arms = [-1, 1].map((s) => {
    const shoulder = new THREE.Group(), elbow = new THREE.Group(), hand = new THREE.Group(), tool = new THREE.Group();
    shoulder.position.set(s * 0.46, 0.85, 0.02); santa.add(shoulder);
    elbow.position.y = -0.4; elbow.rotation.order = 'YXZ'; shoulder.add(elbow);
    hand.position.y = -0.48; elbow.add(hand); hand.add(tool);
    add(new THREE.SphereGeometry(0.17, 12, 8), red, 0, 0, 0, shoulder);
    K(limb(V(0, 0, 0), V(0, -0.4, 0), 0.16, 0.14, red, shoulder));
    K(limb(V(0, 0, 0), V(0, -0.36, 0), 0.14, 0.12, red, elbow, false));
    add(new THREE.TorusGeometry(0.12, 0.055, 6, 14), white, 0, -0.36, 0, elbow, Math.PI / 2);
    K(add(new THREE.SphereGeometry(0.125, 12, 8), black, 0, 0, 0, hand));
    add(new THREE.CapsuleGeometry(0.045, 0.1, 4, 6), black, -s * 0.06, 0.02, -0.1, hand, 0, 0, Math.PI / 2 - s * 0.3); // thumb round the handle
    // The cutlery stands upright in his fist: a knife in the right hand, a fork in the left.
    K(add(wobbly(new THREE.CapsuleGeometry(0.032, 0.26, 4, 8), 0.04, s), silver, 0, 0.02, 0, tool));
    add(new THREE.SphereGeometry(0.042, 8, 6), gold, 0, -0.14, 0, tool);
    if (s > 0) {
      const b = new THREE.Shape(); b.moveTo(-0.035, 0); b.lineTo(-0.04, 0.42); b.quadraticCurveTo(0.01, 0.46, 0.06, 0.34); b.lineTo(0.055, 0.02); b.closePath();
      K(add(new THREE.ExtrudeGeometry(b, { depth: 0.016, bevelEnabled: false }).translate(0, 0, -0.008), silver, 0, 0.17, 0, tool));
      add(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 10), gold, 0, 0.17, 0, tool);
    } else {
      K(add(new THREE.CylinderGeometry(0.018, 0.024, 0.2, 8), silver, 0, 0.26, 0, tool));
      K(add(wobbly(new THREE.BoxGeometry(0.17, 0.06, 0.025), 0.03, 4), silver, 0, 0.37, 0, tool));
      for (let i = 0; i < 4; i++) K(add(new THREE.CylinderGeometry(0.006, 0.013, 0.2, 6), silver, -0.069 + i * 0.046, 0.49, 0, tool));
    }
    return { s, shoulder, elbow, hand, tool };
  });
  santa.traverse((o) => { if (o.isMesh && !keep.has(o)) noInk(o); });
  outlineHeld(santa, 0.02);
  // Magic gathering in his fists, for the fight.
  const glow = arms.map(({ hand }) => {
    const o = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0x6fd2ff, transparent: true, opacity: 0.6, depthWrite: false }));
    o.position.y = 0.3; o.visible = false; hand.add(o); return o;
  });
  // Angry: red in the face, eyebrows slammed down.
  const calmSkin = skin.color.clone(), angrySkin = new THREE.Color(0xe0553f);
  const setAnger = (anger) => {
    skin.color.copy(calmSkin).lerp(angrySkin, anger);
    for (const b of brows) {
      const s = Math.sign(b.position.x);
      b.position.y = 0.17 - 0.035 * anger; b.position.z = -0.27 - 0.03 * anger;
      b.rotation.z = Math.PI / 2 + s * (0.25 + 0.4 * anger);
    }
  };
  // k: how brightly he lights up (hit, or furious).
  const setFlash = (k) => { for (const m of [red, white, skin]) m.emissive.setRGB(k, k * 0.35, k * 0.3); };
  return { santa, head, legs, arms, glow, setAnger, setFlash };
}

// Arm poses: [time, upper arm forward, elbow bend, upper arm outward, forearm inward, cutlery tilt outward].
const ARM_KEYS = [
  [8.0, 0.1, 0.35, 0.32, 0.1, 0], [9.0, 0.6, 0.8, 0.3, 0.2, 0],    // down at his sides, then hands on his knees
  [9.4, 0.6, 0.8, 0.3, 0.2, 0], [10.0, 0.35, 1.8, 0.35, 0.95, 0],  // into his coat
  [10.3, 0.35, 1.8, 0.35, 0.95, 0], [11.0, 0.85, 1.25, 0.35, 0.0, 0.25], // out with the cutlery
  [11.6, 0.75, 1.2, 0.35, 0.2, 0.12],                               // both fists up, ready
];

// Built with the room. couch: { x, z } of its middle; table: its group, tableSolids: the boxes that move with it; doorX and wallZ: the yard door. Adds his own solid.
export function createSantaDinner(room, solids, { couch, table, tableSolids, tabY, doorX, wallZ, area }) {
  const fig = buildFigure(), { santa, head, legs, arms, setAnger, glow, setFlash } = fig;
  santa.visible = false; santa.userData.noMap = true; santa.traverse((o) => { o.userData.noInk = true; });
  room.add(santa);
  const seatX = couch.x + 0.25, frontZ = couch.z - 1.95, seatZ = couch.z - 0.75;
  // The table starts far enough out for him to walk in behind it; he pulls it up as he sits down.
  const farZ = table.position.z, nearZ = couch.z - 2.43, viewZ = couch.z - 3.1;
  const moveTable = (z) => {
    const d = z - table.position.z; if (Math.abs(d) < 1e-6) return;
    table.position.z = z; for (const b of tableSolids) { b[2] += d; b[3] += d; }
  };
  const path = [[doorX, wallZ - 1.5], [doorX, couch.z - 4.2], [couch.x + 3.6, frontZ], [seatX, frontZ]];
  const lens = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
  const total = lens.reduce((a, b) => a + b, 0), arrive = WALK_AT + total / SPEED; // about 7.6
  const block = [1e6, 1e6, 1e6, 1e6]; block.keep = true; solids.push(block); // where he sits, once he does
  const boss = createSantaBoss(room, solids, fig, block, { seatX, seatZ, area });
  const spot = (d, out) => {
    let i = 0; while (i < lens.length - 1 && d > lens[i]) d -= lens[i++];
    const k = Math.min(1, d / lens[i]), [ax, az] = path[i], [bx, bz] = path[i + 1];
    out.x = mix(ax, bx, k); out.z = mix(az, bz, k); return out;
  };
  const here = { x: 0, z: 0 }, ahead = { x: 0, z: 0 }, target = new THREE.Vector3();
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), tiltE = new THREE.Euler(), tableQ = new THREE.Quaternion();
  const inv = new THREE.Matrix4(), goal = new THREE.Vector3(), bent = new THREE.Vector3(), basis = new THREE.Matrix4();
  const bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
  let seated = false, shot = false; const sp = new THREE.Vector3(), sq = new THREE.Vector3(); // shot: hit from afar, so he gets up wherever they are
  // After an earlier fight he doesn't get straight up: he sits there powering up first, so the player has time to find
  // their things. Hitting him gets him up at once.
  const POWER = 6;
  let power = 0, woken = false;
  let wasIn = true; // was the player in the living room a frame ago?
  let clock = 0, last = 0, mad = false, madT = 0, anger = 0, growl = 0, lookYaw = 0, lookPitch = 0;
  // Bend an arm so its hand gets to (or as near as it can to) a point in the room, blended in by k.
  function reach({ s, shoulder, elbow }, x, y, z, k) {
    goal.set(x, y, z).applyMatrix4(inv).sub(shoulder.position);
    const D = Math.min(UPPER + FORE - 0.01, Math.max(0.25, goal.length())); goal.normalize();
    const bend = Math.acos(Math.min(1, Math.max(-1, (D * D - UPPER * UPPER - FORE * FORE) / (2 * UPPER * FORE))));
    bent.set(0, -UPPER - FORE * Math.cos(bend), -FORE * Math.sin(bend)).normalize();
    qa.setFromUnitVectors(bent, goal).premultiply(qb.setFromAxisAngle(goal, -s * 0.5)); // elbows a little out
    shoulder.quaternion.slerp(qa, k); elbow.quaternion.slerp(qb.setFromAxisAngle(X, bend), k);
  }

  function pose(t) {
    santa.visible = t > 0;
    if (t <= 0) { block.fill(1e6); moveTable(farZ); return; }
    const done = t >= DINNER_END;
    if (done) { block[0] = seatX - 0.6; block[1] = seatX + 0.6; block[2] = seatZ - 0.6; block[3] = seatZ + 0.7; } else block.fill(1e6);
    const d = Math.min(total, Math.max(0, t - WALK_AT) * SPEED), walking = d > 0 && d < total;
    spot(d, here); spot(Math.min(total, d + 0.6), ahead);
    const step = d * 2.6, sit = ss(8.15, 9.0, t), cut = ss(11.8, 13.8, t) * (1 - anger), turned = ss(arrive - 0.15, arrive + 0.4, t);
    if (d < total - 0.05) santa.rotation.y = Math.atan2(-(ahead.x - here.x), -(ahead.z - here.z));
    else santa.rotation.y = angMix(Math.PI / 2, 0, turned);
    const breathe = Math.sin(clock * 1.7) * 0.012;
    santa.position.set(here.x, mix(STAND_Y, SIT_Y, sit) + Math.sin(sit * Math.PI) * 0.2 + cut * 0.08 + Math.sin(anger * Math.PI) * 0.14 - (ss(8.95, 9.05, t) - ss(9.05, 9.35, t)) * 0.07 + (walking ? Math.abs(Math.sin(step)) * 0.05 : breathe), mix(here.z, seatZ, sit));
    santa.rotation.x = -0.4 * cut - 0.1 * anger - 0.25 * Math.sin(sit * Math.PI);
    santa.rotation.z = walking ? Math.sin(step) * 0.05 : anger * Math.sin(clock * 23) * 0.012;
    moveTable(mix(farZ, nearZ, sit));
    santa.updateMatrix(); inv.copy(santa.matrix).invert();
    // Once he sits, his shins reach from the knees to the floor however far he leans.
    const lean = -santa.rotation.x, shinLen = santa.position.y + 0.14 * Math.cos(lean) - 0.35 * Math.sin(lean) - 0.265;
    for (const { s, hip, knee, foot, thigh, shin } of legs) {
      const swing = walking ? Math.sin(step) * s * 0.5 : 0, tl = mix(0.3, 0.45, sit), sl = mix(0.32, shinLen, sit);
      hip.position.set(s * 0.25, 0.12 + 0.02 * sit, -0.35 * sit);
      hip.rotation.x = swing + sit * Math.PI / 2 - santa.rotation.x * sit;
      knee.position.y = -tl; thigh.scale.y = tl; knee.rotation.x = -sit * Math.PI / 2 - (walking ? Math.max(0, -swing) * 0.6 : 0);
      foot.position.y = -sl; shin.scale.y = sl;
    }
    // Arms: blend between the two poses round t.
    let i = 0; while (i < ARM_KEYS.length - 2 && t > ARM_KEYS[i + 1][0]) i++;
    const A = ARM_KEYS[i], Z = ARM_KEYS[i + 1], k = ss(A[0], Z[0], t), v = (n) => mix(A[n], Z[n], k);
    const grip = ss(7.75, 8.1, t) * (1 - ss(8.65, 9.0, t)), saw = Math.sin(clock * 1.3) * 0.08;
    for (const { s, shoulder, elbow, hand, tool } of arms) {
      const swing = walking ? -Math.sin(step) * s * 0.45 : 0;
      shoulder.rotation.set(v(1) + swing + breathe + (s > 0 ? anger * (0.55 + Math.sin(clock * 21) * 0.08) : 0), 0, s * v(3));
      elbow.rotation.set(v(2), s * v(4), 0);
      if (grip > 0) reach(arms[s > 0 ? 1 : 0], santa.position.x + s * 0.35, tabY + 0.05, table.position.z + 0.6, grip);
      // Cutting: the fork holds the cookie down while the knife saws back and forth, its edge downward.
      if (cut > 0) {
        if (s > 0) by.set(-0.1, -0.55, -0.83).normalize(); else by.set(0.15, -0.75, -0.64).normalize();
        goal.set(table.position.x + (s > 0 ? 0.52 : 0.2), tabY + 0.15, table.position.z + (s > 0 ? 0.32 : 0.4));
        if (s > 0) { goal.z += saw * 0.83; goal.y += saw * 0.2; }
        goal.addScaledVector(by, -0.6);
        reach(arms[s > 0 ? 1 : 0], goal.x, goal.y, goal.z, cut);
      }
      // Keep the cutlery standing upright however the arm is turned.
      qa.copy(shoulder.quaternion).multiply(elbow.quaternion).invert();
      tiltE.set(-0.15, 0, -s * v(5)); hand.quaternion.copy(qa).multiply(qb.setFromEuler(tiltE));
      if (cut > 0) {
        if (s > 0) bx.set(0, -1, 0); else bx.set(1, 0, 0);
        bx.addScaledVector(by, -bx.dot(by)).normalize(); bz.crossVectors(bx, by);
        qb.copy(santa.quaternion).invert().multiply(tableQ.setFromRotationMatrix(basis.makeBasis(bx, by, bz)));
        hand.quaternion.slerp(qa.multiply(qb), cut);
      }
      const outK = ss(10.2, 10.5, t); tool.visible = outK > 0; tool.scale.setScalar(Math.max(0.01, outK));
    }
    // Watches where he's going, then his cutlery, then the cookie.
    head.rotation.x = mix(-0.18 * ss(8.2, 9, t) - 0.2 * cut + breathe, lookPitch, anger);
    head.rotation.y = mix(walking ? Math.sin(t * 1.3) * 0.15 : Math.sin(clock * 0.6) * 0.08, lookYaw, anger);
    head.rotation.z = 0.12 * cut + anger * Math.sin(clock * 27) * 0.02;
    setAnger(anger);
  }

  // Magic gathers in his fists, brighter and quicker the closer he is to getting up.
  function powerUp(dt) {
    const before = power; power += dt;
    if (power >= POWER) { setFlash(0); for (const o of glow) o.visible = false; return; }
    const k = power / POWER, every = k < 0.6 ? 3 : 2;
    if (Math.floor(before / every) !== Math.floor(power / every)) playMagicCharge(santa.position);
    const beat = 0.5 + 0.5 * Math.sin(clock * (2 + k * 7));
    setFlash(k * 0.22 * beat);
    glow.forEach((o, i) => { o.visible = true; o.scale.setScalar(0.03 + k * (0.17 + 0.03 * Math.sin(clock * 25 + i))); });
    santa.rotation.z += Math.sin(clock * 60) * 0.02 * k;
  }

  const crossed = (a, t) => last < a && t >= a;
  return {
    // One frame of the cutscene: moves him and the camera, and plays the sounds.
    play(t, dt, camera) {
      boss.sync(null); wasIn = true;
      clock += dt; mad = false; madT = 0; anger = 0;
      if (last > t || t - last > 0.5) last = t - dt; // just started or resumed
      if (crossed(0.35, t)) { yardDoor.open = true; playDoor(true); }
      if (crossed(3.6, t)) { yardDoor.open = false; playDoor(false); }
      const stride = (x) => Math.floor(Math.min(total, Math.max(0, x - WALK_AT) * SPEED) * 2.6 / Math.PI);
      if (stride(t) > stride(last)) playSantaStep(1);
      if (crossed(10.2, t)) playKnifeDraw();
      last = t;
      pose(t);
      // The camera backs away from the door ahead of him, then comes round to face the couch and creeps closer.
      const a = ss(1.5, 8, t), b = ss(9, DINNER_END, t);
      camera.position.set(mix(mix(doorX - 5.2, couch.x - 2.6, a), couch.x - 1.0, b), mix(2.3, 1.95, b), mix(mix(wallZ + 7.5, viewZ - 2.8, a), viewZ - 1.9, b));
      const seated = ss(8, 9.2, t);
      target.set(mix(santa.position.x, seatX, seated), mix(1.8, 1.2, seated), mix(Math.max(santa.position.z, wallZ), seatZ - 0.6, seated));
      camera.lookAt(target);
    },
    // Outside the cutscene: not there yet, or already on the couch, cutting. p: the player. angry: he has seen them
    // before. fight: the saved state of the fight (see `fight` below); feet and hit: see update in santaboss.js.
    // left: how worn down an earlier try left him, or null. alive: the player is. Returns whether he has seen them by now.
    rest(done, dt, p, angry, fight, feet, hit, left, alive = true) {
      clock += dt;
      if (boss.sync(done ? fight : null)) { mad = false; madT = 0; anger = 0; }
      if (!left || !alive || boss.on) { if (power > 0) { setFlash(0); for (const o of glow) o.visible = false; } power = 0; woken = false; }
      if (boss.on) { moveTable(nearZ); boss.update(dt, p, feet, hit); return true; }
      seated = done;
      if (!done) { mad = false; shot = false; anger = 0; if (santa.visible) pose(0); return false; }
      const dx = p.x - santa.position.x, dz = p.z - santa.position.z, d = Math.hypot(dx, dz);
      // Coming back in, or after an earlier fight: he knows them, and is up after the shortest of glares.
      const isIn = alive && p.x > area.x0 - 1 && p.z < area.z1 - 0.5 && p.z > area.z0 - 1.2; // not out in the yard
      if (!mad && dt > 0 && isIn && (left || !wasIn)) { mad = shot = true; growl = 4; madT = 0.7; }
      if (dt > 0) wasIn = isIn;
      if (!mad && (angry || d < SEE)) { mad = true; growl = angry ? 4 : 0; }
      anger = Math.min(1, Math.max(0, anger + (mad ? dt : -dt) * 3.5));
      if (mad) {
        // He glares at the player wherever they go, and growls now and then while they stay near.
        const k = Math.min(1, dt * 8), yaw = Math.min(1.45, Math.max(-1.45, Math.atan2(-dx, -dz)));
        lookYaw += (yaw - lookYaw) * k;
        lookPitch += (Math.min(0.4, Math.max(-0.5, Math.atan2(p.y - santa.position.y - 1.4, Math.max(d, 0.5)))) - lookPitch) * k;
        if ((growl -= dt) <= 0 && (d < 8 || shot)) { growl = 4 + Math.random() * 3; santaSays(['growl', 'hmph'], santa.position, 0.7); }
      }
      pose(DINNER_END);
      if (left && mad && !woken && dt > 0 && power < POWER) { powerUp(dt); return mad; }
      // A moment of glaring, then he's up.
      if (mad && (d < 9 || shot) && (madT += dt) > 1) { shot = false; boss.start(left); }
      return mad;
    },
    // How the fight stands (null: there isn't one), kept up to date in place so the game can save it.
    get fight() { return boss.state; },
    get grab() { return boss.grab; }, // { x, z } the lasso is reeling the player to, or null
    get attacker() { return santa; },
    // Hitting him on his couch (a shot from across the room, too) gets him up for the fight.
    punch(ray, damage, maxT) {
      if (boss.on) return boss.punch(ray, damage, maxT);
      if (!seated || !santa.visible) return null;
      santa.getWorldPosition(sp);
      // Lap, belly, chest, head and hat, wherever they are as he leans over his plate.
      for (const [part, y, z, rad] of [[santa, 0, -0.35, 0.45], [santa, 0.35, 0, 0.72], [santa, 0.85, 0, 0.58], [head, 0, 0, 0.44], [head, 0.45, 0.12, 0.32]]) {
        part.localToWorld(sq.set(0, y, z));
        if (ray.distanceSqToPoint(sq) < rad * rad && sq.sub(ray.origin).dot(ray.direction) < maxT + rad) {
          mad = true; shot = woken = true; growl = 0; madT = 1;
          return { x: sp.x, y: sp.y, z: sp.z, killed: false, woke: true };
        }
      }
      return null;
    },
  };
}
