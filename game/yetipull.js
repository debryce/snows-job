// After the string is tied to the Yeti's tooth: the string trails from his mouth to the player's hand, they sneak away
// until there's enough of it, then one click yanks the tooth out with a few good tugs.
import * as THREE from 'three';
import { audioCtx } from './sound.js';

const PULL_FROM = 8, MAX_LEN = 12.5, LOST = 22; // metres from the tooth: far enough to pull, end of the string, gone
const TUGS = 3, TUG_TIME = 0.28, SEGS = 18;

function creak(k) {
  const a = audioCtx(); if (!a) return;
  const t = a.currentTime, o = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(130 + k * 190, t); o.frequency.linearRampToValueAtTime(170 + k * 260, t + 0.07);
  f.type = 'bandpass'; f.frequency.value = 700 + k * 900; f.Q.value = 4;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
  o.connect(f).connect(g).connect(a.destination); o.start(t); o.stop(t + 0.12);
}

export function createYetiPull(scene, { onPulled, onLost }) {
  let tied = false, pulling = false, done = 0, left = 0, tug = 0, dist = 0, clicks = 0;
  const geo = new THREE.CylinderGeometry(1, 1, 1, 6).translate(0, 0.5, 0);
  const make = (mat) => {
    const m = new THREE.InstancedMesh(geo, mat, SEGS);
    m.frustumCulled = false; m.visible = false; m.userData.noInk = m.userData.outline = m.userData.noMap = true;
    scene.add(m); return m;
  };
  const cordMat = new THREE.MeshStandardMaterial({ color: 0xd7b477, roughness: 0.9 });
  const cord = make(cordMat), ink = make(new THREE.MeshBasicMaterial({ color: 0x1a1a1a, side: THREE.BackSide }));
  let coils = null; // the loops wound round the tooth itself
  const ringGeo = new THREE.TorusGeometry(0.025, 0.005, 6, 14).rotateX(Math.PI / 2);

  document.addEventListener('mousedown', (e) => { if (e.button === 0 && document.pointerLockElement) clicks++; });

  const a = new THREE.Vector3(), b = new THREE.Vector3(), p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), seg = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), s = new THREE.Vector3(), m4 = new THREE.Matrix4();
  const show = (on) => { cord.visible = ink.visible = on; if (coils) coils.visible = on; };
  const end = () => { tied = pulling = false; show(false); };

  function drawString(camera, tooth) {
    if (!coils) {
      coils = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const r = new THREE.Mesh(ringGeo, cordMat);
        r.position.y = -0.028 + i * 0.011; r.scale.setScalar(1.12 - i * 0.14); r.userData.noInk = true; coils.add(r);
      }
      tooth.add(coils);
    }
    show(true);
    b.set(0.24, -0.3 + tug * 0.03, -0.55 + tug * 0.14).applyQuaternion(camera.quaternion).add(camera.position); // the hand
    const sag = pulling ? 0.03 : Math.max(0.06, 0.9 * (1 - dist / MAX_LEN));
    const buzz = pulling ? 0.012 * tug : 0, now = performance.now() * 0.05;
    const at = (k, v) => { v.lerpVectors(a, b, k); v.y += Math.sin(k * Math.PI * 3 + now) * buzz - Math.sin(k * Math.PI) * sag; };
    for (let i = 0; i < SEGS; i++) {
      at(i / SEGS, p0); at((i + 1) / SEGS, p1);
      seg.subVectors(p1, p0); const len = seg.length();
      q.setFromUnitVectors(UP, seg.divideScalar(len || 1));
      const r = 0.006 + 0.012 * Math.min(1, (1 - i / SEGS) * 3); // thinner close to the eye, so it doesn't fill the view
      cord.setMatrixAt(i, m4.compose(p0, q, s.set(r, len * 1.02, r)));
      ink.setMatrixAt(i, m4.compose(p0, q, s.set(r * 1.6, len * 1.02, r * 1.6)));
    }
    cord.instanceMatrix.needsUpdate = ink.instanceMatrix.needsUpdate = true;
  }

  return {
    get tied() { return tied; },
    get pulling() { return pulling; },
    get ready() { return tied && !pulling && dist >= PULL_FROM; },
    tie() { tied = true; pulling = false; dist = 0; clicks = 0; },
    cancel: end,
    // Every frame. usable: he's still asleep (or being pulled on). Keeps the player within the string's length.
    update(dt, camera, tooth, usable) {
      const hits = clicks; clicks = 0;
      if (!tied) return;
      if (!tooth || !usable) { end(); onLost?.(); return; }
      tooth.getWorldPosition(a);
      const dx = camera.position.x - a.x, dz = camera.position.z - a.z;
      dist = Math.hypot(dx, dz);
      if (dist > LOST) { end(); onLost?.(); return; }
      if (dist > MAX_LEN) { camera.position.x = a.x + dx / dist * MAX_LEN; camera.position.z = a.z + dz / dist * MAX_LEN; dist = MAX_LEN; }
      tug = Math.max(0, tug - dt * 7);
      if (!pulling && hits > 0 && dist >= PULL_FROM) { pulling = true; done = 0; left = 0; }
      if (pulling) {
        left -= dt;
        if (left <= 0) {
          if (done >= TUGS) { const from = a.clone(); end(); onPulled(from); return; }
          done++; left = TUG_TIME; tug = 1; creak(done / TUGS);
        }
      }
      drawString(camera, tooth);
    },
  };
}
