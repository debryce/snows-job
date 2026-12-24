import * as THREE from 'three';
import { playWhoosh, playPunchHit } from './sound.js';
import { flailBall, setFlailOut, flailTip } from './weaponmodels.js';

// The ball and chain's throw: a short wind-up, the ball flies out on its chain toward the crosshair, smashes through up to
// PIERCE things in its way (until it lands in the snow or runs out of chain), and is hauled back into the hand.
const PIERCE = 3, PAST = 1.1; // how many it can hit in one throw, and how far on it goes before it can hit again
const WIND = 0.14, OUT = 0.3, BACK = 0.55, LINKS = 150, BALL = 0.21;
const Y = new THREE.Vector3(0, 1, 0), HAND_TAN = Math.tan(Math.PI / 6); // the hand is drawn with a 60 degree view of its own

export function createFlail(scene, world) {
  const group = new THREE.Group(), ball = flailBall(BALL);
  const link = new THREE.TorusGeometry(0.036, 0.011, 7, 12).scale(0.8, 1.35, 1), edge = new THREE.TorusGeometry(0.036, 0.018, 6, 12).scale(0.8, 1.35, 1);
  const chain = new THREE.InstancedMesh(link, new THREE.MeshStandardMaterial({ color: 0xa5adb6, roughness: 0.4 }), LINKS);
  const ink = new THREE.InstancedMesh(edge, new THREE.MeshBasicMaterial({ color: 0x17191d, side: THREE.BackSide }), LINKS);
  chain.count = ink.count = 0; chain.frustumCulled = ink.frustumCulled = false;
  group.add(ball, chain, ink);
  group.traverse((o) => { o.userData.noInk = o.userData.noMap = o.userData.outline = true; });
  group.userData.castleInterior = true; // belongs to no zone: it is wherever the player is
  group.visible = false; scene.add(group);

  let phase = '', t = 0, range = 0, damage = 0, reached = 0, zone = '', hits = 0, stray = null; // stray(dir, camera): how Accuracy throws off the aim
  const eye = new THREE.Vector3(), dir = new THREE.Vector3(), far = new THREE.Vector3(), tip = new THREE.Vector3(), line = new THREE.Vector3();
  const ray = new THREE.Ray(); ray.shot = true; // thrown, not a blow struck by hand: Santa can block it (santaboss.js)
  const q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), m = new THREE.Matrix4();
  const twist = [new THREE.Quaternion(), new THREE.Quaternion().setFromAxisAngle(Y, Math.PI / 2)];
  const stop = () => { phase = ''; group.visible = false; setFlailOut(false); };

  function drawChain(sag) {
    line.subVectors(ball.position, tip);
    const length = line.length(); if (length < 0.01) { chain.count = ink.count = 0; return; }
    q.setFromUnitVectors(Y, line.divideScalar(length));
    let n = 0;
    for (let d = 0; d < length - BALL * 0.8 && n < LINKS; n++) {
      const size = Math.min(1, 0.22 + d * 0.5); // finer near the hand, to match the handle there
      p.copy(tip).addScaledVector(line, d); p.y -= Math.sin(d / length * Math.PI) * sag * length;
      m.compose(p, twist[n % 2].clone().premultiply(q), s.setScalar(size));
      chain.setMatrixAt(n, m); ink.setMatrixAt(n, m);
      d += 0.082 * size;
    }
    chain.count = ink.count = n; chain.instanceMatrix.needsUpdate = ink.instanceMatrix.needsUpdate = true;
  }
  return {
    get busy() { return !!phase; },
    stop,
    throw(def, wobble = null) { stray = wobble; phase = 'wind'; t = 0; range = def.range; damage = def.damage; zone = world.zone(); },
    // How the arm is posed: [wound back, thrown forward], 0 to 1 each.
    swing() {
      if (phase === 'wind') return [Math.sin(t / WIND * Math.PI / 2), 0];
      if (phase === 'out') { const k = Math.min(1, t / 0.08); return [1 - k, 0.6 * k]; }
      if (phase === 'back') return [0, 0.6 * (1 - Math.min(1, t / BACK))];
      return [0, 0];
    },
    update(dt, camera) {
      if (!phase) return;
      if (world.zone() !== zone) { stop(); return; }
      t += dt;
      if (phase === 'wind') {
        if (t < WIND) return;
        phase = 'out'; t = 0; reached = 0; hits = 0; eye.copy(camera.position); camera.getWorldDirection(dir); stray?.(dir, camera); far.copy(eye).addScaledVector(dir, range);
        setFlailOut(true); group.visible = true; playWhoosh();
      }
      // Where the end of the handle shows on screen, as a place in the world.
      camera.updateMatrixWorld(); flailTip(tip);
      const k = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / HAND_TAN; tip.x *= k; tip.y *= k;
      camera.localToWorld(tip);
      if (phase === 'out') {
        const u = Math.min(1, t / OUT), way = 1 - (1 - u) ** 1.6, now = way * range;
        ball.position.lerpVectors(tip, far, way);
        let hit = false;
        if (now > reached) {
          ray.set(p.copy(eye).addScaledVector(dir, reached), dir);
          hit = world.hit(ray, damage, now - reached + BALL);
          reached = hit ? now + PAST : now; // carries on through, clear of whoever it just hit
          if (hit) hits++;
        }
        const ground = world.groundY(ball.position.x, ball.position.z) + BALL * 0.8, landed = ball.position.y < ground;
        if (landed) ball.position.y = ground;
        if (hit || landed) playPunchHit();
        if (hits >= PIERCE || landed || u >= 1) { phase = 'back'; t = 0; far.copy(ball.position); }
      } else {
        const u = t / BACK;
        if (u >= 1) { stop(); return; }
        ball.position.lerpVectors(far, tip, u * u * (1.6 - 0.6 * u));
      }
      ball.scale.setScalar(Math.min(1, 0.25 + ball.position.distanceTo(tip) * 0.4)); // the size it was in the hand, as it leaves and returns
      ball.rotation.x -= dt * 9; ball.rotation.z += dt * 4;
      drawChain(phase === 'back' ? 0.09 * Math.sin(Math.min(1, t / BACK) * Math.PI) : 0.02);
    },
  };
}
