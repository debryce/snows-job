// The Yeti's red fanny pack: he drops it when he dies, and the player can pick it up.
import * as THREE from 'three';

const NAME = 'Fanny Pack';
function packIcon() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.lineJoin = g.lineCap = 'round';
  const strap = () => { g.beginPath(); g.moveTo(10, 34); g.bezierCurveTo(4, 6, 60, 6, 54, 34); g.stroke(); };
  g.strokeStyle = '#17191d'; g.lineWidth = 11; strap(); g.strokeStyle = '#74141d'; g.lineWidth = 5; strap();
  g.beginPath(); g.ellipse(32, 41, 25, 16, 0, 0, Math.PI * 2); g.fillStyle = '#b9232f'; g.fill(); g.strokeStyle = '#17191d'; g.lineWidth = 4; g.stroke();
  g.beginPath(); g.ellipse(32, 44, 20, 14, 0, Math.PI * 1.1, Math.PI * 1.9); g.strokeStyle = '#3a0c12'; g.lineWidth = 6; g.stroke();
  g.setLineDash([2, 3]); g.lineCap = 'butt'; g.strokeStyle = '#e0b65c'; g.lineWidth = 4; g.stroke();
  g.fillStyle = '#e0b65c'; g.fillRect(43, 33, 5, 11);
  return c.toDataURL();
}

// How it looks lying in the snow: pouch, strap, zipper and its pull.
export function makeFannyPack(looseStrap = true) {
  const g = new THREE.Group(), black = new THREE.MeshBasicMaterial({ color: 0x17191d, side: THREE.BackSide });
  const red = new THREE.MeshStandardMaterial({ color: 0xb9232f, roughness: 0.85 }), dark = new THREE.MeshStandardMaterial({ color: 0x74141d, roughness: 0.8 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd0a44c, metalness: 0.6, roughness: 0.35 });
  const put = (geo, mat, x, y, z, k) => {
    const m = new THREE.Mesh(geo, mat), o = new THREE.Mesh(geo, black);
    o.scale.setScalar(k); m.add(o); m.position.set(x, y, z); g.add(m);
  };
  put(new THREE.SphereGeometry(0.24, 14, 10).scale(1.4, 0.75, 0.6), red, 0, 0.02, 0.12, 1.08);
  if (looseStrap) put(new THREE.TorusGeometry(0.3, 0.035, 6, 24).rotateX(Math.PI / 2).scale(1.15, 1.3, 0.75), dark, 0, 0.05, -0.08, 1.05);
  put(new THREE.TorusGeometry(0.25, 0.016, 6, 20, Math.PI * 0.8).rotateZ(Math.PI * 0.1).rotateX(Math.PI / 2).scale(1.2, 1, 0.56), gold, 0, 0.1, 0.12, 1.03);
  put(new THREE.BoxGeometry(0.03, 0.09, 0.02), gold, 0.16, 0.05, 0.27, 1.3);
  return g;
}

// Worn round the player's snowman: the strap goes all the way round his big bottom ball, with the pouch at the front.
export function makeWornFannyPack() {
  const g = new THREE.Group(), geo = new THREE.TorusGeometry(0.485, 0.032, 8, 40).rotateX(Math.PI / 2).scale(1, 1.3, 0.96);
  const strap = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x74141d, roughness: 0.8 }));
  const ink = new THREE.Mesh(new THREE.TorusGeometry(0.485, 0.044, 8, 40).rotateX(Math.PI / 2).scale(1, 1.3, 0.96), new THREE.MeshBasicMaterial({ color: 0x17191d, side: THREE.BackSide }));
  const pouch = makeFannyPack(false);
  pouch.scale.setScalar(0.72); pouch.position.set(0.02, -0.01, 0.42); pouch.rotation.z = -0.05;
  g.add(strap, ink, pouch);
  g.position.y = 0.8; g.rotation.set(0.06, 0, 0.03);
  return g;
}

export function createFannyPack(hud, saved) {
  let dropped = false, has = false;
  const icon = packIcon();
  const render = () => hud.setBagItemInOpenSlot(NAME, icon, has ? 1 : 0);
  const read = (s) => { dropped = s?.fannyPack?.dropped === true; has = s?.fannyPack?.has === true; render(); };
  read(saved);
  return {
    icon,
    get has() { return has; },
    get dropped() { return dropped; },
    setHas(v) { has = !!v; render(); },
    drop() { if (dropped) return false; dropped = true; return true; },
    reset() { dropped = has = false; render(); },
    restore(s) { if (s?.fannyPack) read(s); },
    save: () => ({ fannyPack: { dropped, has } }),
  };
}
