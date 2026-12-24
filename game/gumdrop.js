// The golden gumdrop trophy is loose inventory loot, so it never overwrites a fixed tool slot.
import * as THREE from 'three';

const NAME = 'Golden Gumdrop';

// The gumdrop shape (the same as the trophy in its case): flat bottom, sloping sides, rounded top. 1 wide, 0.88 tall.
const PROFILE = [[0, 0], [0.47, 0], [0.5, 0.04], [0.49, 0.2], [0.45, 0.42], [0.38, 0.6], [0.28, 0.75], [0.15, 0.85], [0, 0.88]];
export const gumdropGeo = () => new THREE.LatheGeometry(PROFILE.map(([x, y]) => new THREE.Vector2(x, y)), 28);
// How wide the gumdrop is (its radius) at height y.
export function gumdropRadius(y) {
  for (let i = 2; i < PROFILE.length; i++) {
    const [r0, y0] = PROFILE[i - 1], [r1, y1] = PROFILE[i];
    if (y <= y1) return r0 + (r1 - r0) * Math.max(0, (y - y0) / (y1 - y0));
  }
  return 0;
}
// Gold with a crust of sugar grains.
export function gumdropMat() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f5bd1e'; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = ['#fff3b4', '#ffdc5a', '#d99510'][i % 3];
    g.fillRect(Math.random() * 256, Math.random() * 128, 1 + Math.random() * 1.6, 1 + Math.random() * 1.6);
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.38, metalness: 0.18, emissive: 0x8a4b00, emissiveIntensity: 0.2 });
}

function gumdropIcon() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.lineJoin = 'round';
  g.fillStyle = '#17120a';
  g.beginPath(); g.moveTo(12, 51); g.quadraticCurveTo(13, 30, 21, 17); g.quadraticCurveTo(32, 3, 43, 17); g.quadraticCurveTo(51, 30, 52, 51); g.closePath(); g.fill();
  const grad = g.createLinearGradient(18, 12, 47, 51);
  grad.addColorStop(0, '#fff29b'); grad.addColorStop(0.35, '#ffd429'); grad.addColorStop(1, '#c98200');
  g.fillStyle = grad;
  g.beginPath(); g.moveTo(16, 49); g.quadraticCurveTo(17, 30, 24, 19); g.quadraticCurveTo(32, 9, 40, 19); g.quadraticCurveTo(47, 30, 48, 49); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.65)'; g.beginPath(); g.ellipse(27, 24, 4, 8, 0.45, 0, Math.PI * 2); g.fill();
  return c.toDataURL();
}

export function createGoldenGumdrop(hud, saved) {
  // Older saves only recorded that it left the display case. A placed trophy
  // must not reappear in the inventory on the next live swap.
  let has = saved?.goldenGumdropHeld !== undefined
    ? saved.goldenGumdropHeld === true
    : saved?.goldenGumdropTaken === true && !saved?.gardenPlaced?.gumdrop;
  const icon = gumdropIcon();
  const render = () => {
    hud.setBagItemInOpenSlot(NAME, icon, has ? 1 : 0, [5]);
  };
  render();
  return {
    icon,
    get has() { return has; },
    setHas(v) { has = v; render(); }, // thrown on the ground, or picked back up
    reset() { has = false; render(); },
    take() { if (has) return false; has = true; render(); hud.selectBag(NAME); return true; },
    place() { if (!has) return false; has = false; render(); return true; },
    save: () => ({ goldenGumdropHeld: has }),
  };
}
