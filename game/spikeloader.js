import * as THREE from 'three';
import { mittOnLoad } from './mittgrip.js';

// The left hand that feeds an ice spike into the side of the ice sniper after each shot. Its group sits in the rifle's
// own space (see KIND['Ice Sniper'].turn in weaponmodels.js): -z is the muzzle, -x the side with the loading port.
const LENGTH = 0.085, PORT = new THREE.Vector3(-0.0085, 0.056, -0.035);
const AWAY = new THREE.Vector3(-0.24, -0.24, 0.1), READY = new THREE.Vector3(-0.122, 0.052, -0.03), IN = new THREE.Vector3(-0.022, 0.056, -0.035);
const ease = (p, from, to) => { const k = Math.min(1, Math.max(0, (p - from) / (to - from))); return k * k * (3 - 2 * k); };

export function createSpikeLoader(skin) {
  const group = new THREE.Group(), arm = new THREE.Group(), spike = new THREE.Group();
  group.rotation.set(0.3, -0.2, 0);
  group.visible = false;
  group.add(arm); arm.add(spike);
  const part = (geo, x, y, z) => { const m = new THREE.Mesh(geo, skin); m.position.set(x, y, z); arm.add(m); return m; };
  // A loose fist round the thick end of the spike, which points along +x.
  [[-0.004, 0.0054], [-0.0155, 0.006], [-0.027, 0.0057]].forEach(([x, t], i) => {
    const f = part(new THREE.TorusGeometry(0.0095 + t, t, 8, 16, 4.5), x, 0, 0);
    f.rotation.set(0, Math.PI / 2, 0); f.rotateZ(-2.6 + i * 0.12);
  });
  part(new THREE.SphereGeometry(1, 12, 10).scale(0.024, 0.012, 0.018), -0.018, -0.017, 0.004); // palm
  const thumb = part(new THREE.CapsuleGeometry(0.006, 0.026, 4, 8), -0.004, 0.003, 0.0165); thumb.rotation.z = -1.2;
  const dir = new THREE.Vector3(-0.55, -0.6, 0.5).normalize();
  const limb = part(new THREE.CylinderGeometry(0.0105, 0.012, 0.8, 9), 0, 0, 0);
  limb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  limb.position.set(-0.026, -0.016, 0.006).addScaledVector(dir, 0.4);
  arm.userData = { bare: arm.children.filter((m) => m !== limb && m !== spike), mitt: (name) => mittOnLoad(name, 0.0095, -0.017, dir) };
  // The spike: a long uneven crystal with two stubby shards at its thick end.
  const ice = new THREE.MeshStandardMaterial({ color: 0xa9e8ff, emissive: 0x3aa5d8, emissiveIntensity: 0.25, roughness: 0.15, flatShading: true });
  for (const [r, l, x, y, z, tilt] of [[0.0095, LENGTH, 0, 0, 0, 0], [0.005, 0.034, 0.002, 0.005, 0.003, 0.2], [0.0045, 0.026, 0.004, -0.004, 0.005, -0.25]]) {
    const geo = new THREE.ConeGeometry(r, l, 6, 3).translate(0, l / 2, 0), at = geo.attributes.position;
    for (let i = 0; i < at.count; i++) { const y0 = at.getY(i); at.setX(i, at.getX(i) + Math.sin(y0 * 110) * 0.0012); }
    const m = new THREE.Mesh(geo.rotateZ(-Math.PI / 2 + tilt), ice); m.position.set(x, y, z); spike.add(m);
  }
  return {
    group,
    jolt: 0, // the nudge the rifle gets as the spike locks in
    // p: 0..1 through the reload. Returns how far the rifle is turned over for loading, 0..1.
    pose(p) {
      group.visible = p > 0.1 && p < 0.92;
      this.jolt = 0;
      if (p <= 0) return 0;
      const push = ease(p, 0.5, 0.65);
      if (p < 0.68) arm.position.copy(AWAY).lerp(READY, ease(p, 0.12, 0.42)).lerp(IN, push);
      else arm.position.copy(IN).lerp(AWAY, ease(p, 0.7, 0.9));
      // Whatever has gone through the port is out of sight inside the rifle.
      const showing = p < 0.42 ? 1 : Math.min(1, (PORT.x - arm.position.x) / LENGTH);
      spike.visible = p < 0.65;
      spike.scale.x = Math.max(0.05, showing);
      this.jolt = p > 0.5 && p < 0.78 ? Math.sin((p - 0.5) / 0.28 * Math.PI) : 0;
      return ease(p, 0.08, 0.24) * (1 - ease(p, 0.84, 1));
    },
  };
}
