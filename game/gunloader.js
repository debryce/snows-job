import * as THREE from 'three';
import { createSpikeLoader } from './spikeloader.js';
import { mittOnLoad } from './mittgrip.js';

// The left hand reloading each gun, in the gun's own space (-z is the muzzle, see KIND in weaponmodels.js):
// a fresh magazine up into the pistol's grip, marshmallows one by one into the launcher's side hatch, and the ice
// sniper's spike (spikeloader.js).
const ease = (p, from, to) => { const k = Math.min(1, Math.max(0, (p - from) / (to - from))); return k * k * (3 - 2 * k); };
export const MALLOWS = 4;
const TURN = [0.3, -0.2, 0];

// A loose fist holding something that points along +x, with its forearm going back to the lower left.
function makeFist(skin) {
  const arm = new THREE.Group();
  const part = (geo, x, y, z) => { const m = new THREE.Mesh(geo, skin); m.position.set(x, y, z); arm.add(m); return m; };
  [[-0.004, 0.0054], [-0.0155, 0.006], [-0.027, 0.0057]].forEach(([x, t], i) => {
    const f = part(new THREE.TorusGeometry(0.0115 + t, t, 8, 16, 4.5), x, 0, 0);
    f.rotation.set(0, Math.PI / 2, 0); f.rotateZ(-2.6 + i * 0.12);
  });
  part(new THREE.SphereGeometry(1, 12, 10).scale(0.024, 0.012, 0.018), -0.018, -0.019, 0.004);
  part(new THREE.CapsuleGeometry(0.006, 0.026, 4, 8), -0.006, 0.003, 0.0185).rotation.z = -1.2;
  const dir = new THREE.Vector3(-0.55, -0.6, 0.5).normalize();
  const limb = part(new THREE.CylinderGeometry(0.0105, 0.012, 0.8, 9), 0, 0, 0);
  limb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  limb.position.set(-0.026, -0.018, 0.006).addScaledVector(dir, 0.4);
  arm.userData = { bare: arm.children.filter((m) => m !== limb), mitt: (name) => mittOnLoad(name, 0.0115, -0.019, dir) };
  return arm;
}

// The pistol's magazine: a worn steel box with a lip at the bottom and brass rounds showing at the top. Along +x.
function makeMagazine() {
  const g = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: 0x59616c, roughness: 0.45, metalness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b2e34, roughness: 0.6 }), brass = new THREE.MeshStandardMaterial({ color: 0xe0a63a, roughness: 0.35, metalness: 0.3 });
  const add = (geo, m, x, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  add(new THREE.BoxGeometry(0.07, 0.02, 0.012), steel, 0.018);
  add(new THREE.BoxGeometry(0.006, 0.026, 0.016), dark, -0.018).rotation.z = 0.05;
  for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(0.003, 0.012, 0.0126), dark, 0.012 + i * 0.01).userData.noInk = true; // little windows
  for (const [x, y] of [[0.054, 0.001], [0.0585, -0.001]]) { const b = add(new THREE.CapsuleGeometry(0.0036, 0.011, 4, 8), brass, x, y); b.rotation.z = 0.08; }
  return g;
}

function pistol(skin) {
  const group = new THREE.Group(), arm = makeFist(skin), old = new THREE.Group();
  const mag = makeMagazine(); arm.add(mag);
  // +x becomes up, with the forearm still off to the lower left.
  const up = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0)));
  arm.quaternion.copy(up); old.quaternion.copy(up); old.add(makeMagazine());
  group.add(arm, old);
  const AWAY = new THREE.Vector3(-0.22, -0.34, 0.12), READY = new THREE.Vector3(-0.012, -0.142, 0.022), IN = new THREE.Vector3(0, -0.054, 0.01);
  return {
    group, jolt: 0,
    pose(p) {
      group.visible = p > 0.08 && p < 0.94;
      if (p <= 0) { this.jolt = 0; return 0; }
      const fall = Math.max(0, (p - 0.14) / 0.24); // the empty one drops out of the grip
      old.visible = p < 0.4;
      old.position.set(-0.01 * fall, -0.042 - 0.42 * fall * fall, 0.01 + 0.02 * fall);
      if (p < 0.66) arm.position.copy(AWAY).lerp(READY, ease(p, 0.26, 0.5)).lerp(IN, ease(p, 0.53, 0.62));
      else arm.position.copy(IN).lerp(AWAY, ease(p, 0.69, 0.86));
      mag.visible = p < 0.67; // stays in the gun
      this.jolt = p > 0.58 && p < 0.7 ? Math.sin((p - 0.58) / 0.12 * Math.PI) : p > 0.84 && p < 0.94 ? -Math.sin((p - 0.84) / 0.1 * Math.PI) : 0;
      return ease(p, 0.02, 0.16) * (1 - ease(p, 0.88, 1));
    },
  };
}

function launcher(skin) {
  const group = new THREE.Group(), arm = makeFist(skin); group.add(arm);
  const pts = [[0, -0.014], [0.011, -0.0145], [0.0145, -0.011], [0.0152, 0], [0.0143, 0.011], [0.0112, 0.0145], [0, 0.014]].map(([r, y]) => new THREE.Vector2(r, y));
  const sweet = new THREE.Mesh(new THREE.LatheGeometry(pts, 20).rotateZ(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xfff8ec, roughness: 0.95, emissive: 0xffe9d6, emissiveIntensity: 0.12 }));
  sweet.position.x = 0.014; sweet.scale.set(1.05, 1, 0.95); arm.add(sweet);
  const AWAY = new THREE.Vector3(-0.26, -0.2, 0.1), READY = new THREE.Vector3(-0.115, 0.074, -0.008), IN = new THREE.Vector3(-0.047, 0.078, -0.015);
  return {
    group, jolt: 0,
    pose(p) {
      group.visible = p > 0.06 && p < 0.96;
      if (p <= 0) { this.jolt = 0; return 0; }
      const c = Math.min(MALLOWS - 0.001, Math.max(0, (p - 0.1) / 0.8 * MALLOWS)), k = c % 1; // through this marshmallow
      if (k < 0.7) arm.position.copy(AWAY).lerp(READY, ease(k, 0, 0.45)).lerp(IN, ease(k, 0.45, 0.62));
      else arm.position.copy(IN).lerp(AWAY, ease(k, 0.72, 1));
      sweet.visible = k < 0.7;
      this.jolt = k > 0.55 && k < 0.8 ? Math.sin((k - 0.55) / 0.25 * Math.PI) : 0;
      return ease(p, 0, 0.12) * (1 - ease(p, 0.88, 1));
    },
  };
}

// How each gun is brought in to be loaded: roll, pitch, and shift.
const HOLD = {
  Gun: { roll: 0.12, pitch: 0.3, move: [-0.075, 0.085, -0.03] },
  'Marshmallow Launcher': { roll: -0.45, pitch: 0.2, move: [-0.05, 0.03, -0.05] },
  'Ice Sniper': { roll: -0.45, pitch: 0.28, move: [-0.07, 0.025, -0.03] },
};
export function createGunLoader(skin) {
  const group = new THREE.Group(), loaders = { Gun: pistol(skin), 'Marshmallow Launcher': launcher(skin), 'Ice Sniper': createSpikeLoader(skin) };
  for (const l of Object.values(loaders)) { l.group.rotation.set(...TURN); l.group.visible = false; group.add(l.group); }
  const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion();
  const arms = [], mitts = new Map(); // each loader's hand, and per kind of mitt the ones made for them
  group.traverse((o) => { if (o.userData.mitt) arms.push(o); });
  return {
    group,
    // The loading hand wears the same mitts as the other one (null: none).
    setMitts(name) {
      if (name && !mitts.has(name)) mitts.set(name, arms.map((arm) => { const m = arm.userData.mitt(name); arm.add(m); return m; }));
      for (const [n, list] of mitts) for (const m of list) m.visible = n === name;
      for (const arm of arms) for (const m of arm.userData.bare) m.visible = !name;
    },
    // Poses the hand for whatever is held, p 0..1 through its reload, and brings the gun (`grip`) in with it.
    pose(holding, p, grip) {
      for (const [name, l] of Object.entries(loaders)) {
        const turn = l.pose(name === holding ? p : 0);
        if (!(turn > 0)) continue;
        const { roll, pitch, move } = HOLD[name];
        grip.quaternion.premultiply(q.setFromAxisAngle(Z, roll * turn)).premultiply(q.setFromAxisAngle(X, pitch * turn));
        grip.position.x += (move[0] + (name === 'Gun' ? 0 : l.jolt * 0.008)) * turn;
        grip.position.y += (move[1] + (name === 'Gun' ? l.jolt * 0.01 : 0)) * turn;
        grip.position.z += move[2] * turn;
      }
    },
  };
}
