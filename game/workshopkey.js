import * as THREE from 'three';

// The key to Santa's Workshop front door: kept in the fifth hotbar slot until it unlocks the door for good.
export const WORKSHOP_KEY_SLOT = 4;

// flat: the ring lies in the same plane as the teeth, for a key lying on a table.
export function makeWorkshopKey(flat = false) {
  const ring = flat ? 0 : Math.PI / 2 - 0.25;
  const root = new THREE.Group(), c = document.createElement('canvas');
  c.width = 128; c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#c4202a'; g.fillRect(0, 0, 128, 32); g.fillStyle = '#fff';
  for (let x = -32; x < 160; x += 22) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 9, 0); g.lineTo(x + 23, 32); g.lineTo(x + 14, 32); g.fill(); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const striped = new THREE.MeshStandardMaterial({ map, roughness: 0.35 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc4202a, roughness: 0.35 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf6f2ea, roughness: 0.4 });
  const gem = new THREE.MeshStandardMaterial({ color: 0x2e9b46, roughness: 0.15, emissive: 0x0b3315 });
  const ink = new THREE.MeshBasicMaterial({ color: 0x141414, side: THREE.BackSide });
  const add = (geo, material, x, y, z, rx = 0, ry = 0, rz = 0, inkS = 1.12) => {
    const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); root.add(m);
    const o = new THREE.Mesh(geo, ink); o.scale.setScalar(inkS); m.add(o);
  };
  add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.13, 10), striped, 0.025, 0, 0, 0, 0, Math.PI / 2, 1.18);
  add(new THREE.TorusGeometry(0.022, 0.0065, 8, 20), red, -0.062, 0, 0, ring, 0, 0, 1.1);
  add(new THREE.TorusGeometry(0.022, 0.0025, 6, 20), white, -0.062, flat ? 0 : 0.003, flat ? 0.005 : 0, ring, 0, 0, 1);
  add(new THREE.SphereGeometry(0.008, 10, 8), gem, -0.062, 0, 0, 0, 0, 0, 1.2);
  add(new THREE.CylinderGeometry(0.009, 0.009, 0.008, 12), red, -0.036, 0, 0, 0, 0, Math.PI / 2, 1.15);
  add(new THREE.BoxGeometry(0.008, 0.018, 0.005), red, 0.07, -0.011, 0, 0, 0, 0.05, 1.2);
  add(new THREE.BoxGeometry(0.007, 0.012, 0.005), white, 0.083, -0.008, 0, 0, 0, -0.06, 1.2);
  add(new THREE.SphereGeometry(0.0065, 8, 6), red, 0.09, 0, 0, 0, 0, 0, 1.15);
  return root;
}

function keyIcon() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.lineCap = 'round'; g.lineJoin = 'round';
  const shape = (w) => {
    g.lineWidth = w;
    g.beginPath(); g.arc(17, 21, 10, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(24, 28); g.lineTo(53, 55); g.moveTo(43, 46); g.lineTo(37, 52); g.moveTo(49, 51); g.lineTo(44, 57); g.stroke();
  };
  g.strokeStyle = '#1b1b1b'; shape(11);
  g.strokeStyle = '#c4202a'; shape(6);
  // candy-cane stripes along the shaft
  g.strokeStyle = '#ffffff'; g.lineWidth = 3;
  for (let i = 0; i < 4; i++) { const t = 0.15 + i * 0.22, x = 24 + 29 * t, y = 28 + 27 * t; g.beginPath(); g.moveTo(x - 2, y + 2); g.lineTo(x + 2, y - 2); g.stroke(); }
  g.fillStyle = '#2e8b3a'; g.beginPath(); g.arc(17, 21, 3.5, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#ffd7d7'; g.lineWidth = 1.5; g.beginPath(); g.arc(17, 21, 10, Math.PI * 1.1, Math.PI * 1.6); g.stroke();
  return c.toDataURL();
}

export function createWorkshopKey(hud, saved) {
  const s = saved?.workshopKey || {};
  let unlocked = s.unlocked === true, has = !!saved && s.has !== false; // a new game starts without it
  const icon = keyIcon();
  const render = () => {
    hud.clearIcon(WORKSHOP_KEY_SLOT);
    if (has) hud.setIcon(WORKSHOP_KEY_SLOT, icon);
    hud.setName(WORKSHOP_KEY_SLOT, has ? 'Workshop Key' : '');
  };
  render();
  return {
    icon,
    get has() { return has; },
    setHas(v) { has = v; render(); }, // thrown on the ground, or picked back up
    get unlocked() { return unlocked; },
    relock() { unlocked = false; has = true; render(); },
    openForGood() { unlocked = true; }, // been inside already: no key needed from now on
    unlock() { if (!has) return false; unlocked = true; render(); return true; },
    save: () => ({ workshopKey: { has, unlocked } }),
  };
}
