// The gingerbread-house hammer, found in a present and carried in the last hotbar slot.
export const HAMMER_SLOT = 8;

// A classic claw hammer drawn upright: wooden handle with a rubber grip, a steel head with a round striking face on
// one side and a curved split claw on the other. Drawn in a 100-unit box centred on (cx, cy), scaled by `size / 100`.
// With `flat` set it is a plain one-colour pictogram (for signs).
export function drawHammer(g, cx, cy, size, angle = 0, ink = '#17120f', flat = false) {
  g.save(); g.translate(cx, cy); g.rotate(angle); g.scale(size / 100, size / 100);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const handle = () => { g.beginPath(); g.roundRect(-7, -14, 14, 62, 6); };
  const neck = () => { g.beginPath(); g.roundRect(-11, -36, 22, 24, 3); };
  const face = () => { g.beginPath(); g.moveTo(10, -32); g.lineTo(34, -31); g.lineTo(34, -17); g.lineTo(10, -16); g.closePath(); };
  const cap = () => { g.beginPath(); g.roundRect(33, -35, 9, 22, 3); };
  const claw = () => {
    g.beginPath(); g.moveTo(-10, -36);
    g.quadraticCurveTo(-30, -36, -46, -20); g.lineTo(-44, -15);
    g.quadraticCurveTo(-30, -24, -10, -18); g.closePath();
  };
  // Thick ink outline behind everything.
  g.strokeStyle = ink; g.lineWidth = 9;
  for (const f of [handle, neck, face, cap, claw]) { f(); g.stroke(); if (flat) { g.fillStyle = ink; g.fill(); } }
  if (flat) { g.restore(); return; }
  // Wooden handle, then a dark rubber grip on the lower half.
  handle(); g.fillStyle = '#a8662f'; g.fill();
  g.fillStyle = '#d99a5a'; g.fillRect(-4, -12, 3, 28);
  g.fillStyle = '#2d2a2a'; g.beginPath(); g.roundRect(-7, 18, 14, 30, 6); g.fill();
  g.strokeStyle = '#4a4646'; g.lineWidth = 2;
  for (let y = 23; y < 46; y += 5) { g.beginPath(); g.moveTo(-6, y); g.lineTo(6, y); g.stroke(); }
  // Steel head.
  for (const f of [claw, face, neck]) { f(); g.fillStyle = '#7f8a92'; g.fill(); }
  cap(); g.fillStyle = '#5c666e'; g.fill();
  g.fillStyle = '#d5dde2'; g.fillRect(-9, -33, 4, 18); g.fillRect(12, -29, 20, 3);
  // The V notch splitting the claw.
  g.strokeStyle = ink; g.lineWidth = 3; g.beginPath(); g.moveTo(-45, -18); g.quadraticCurveTo(-34, -26, -22, -26); g.stroke();
  g.restore();
}

function hammerIcon() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  drawHammer(c.getContext('2d'), 32, 30, 58, 0.5);
  return c.toDataURL();
}

export function createHammer(hud, saved) {
  let has = saved?.gingerHammerHas === true;
  const icon = hammerIcon();
  const render = () => {
    hud.clearIcon(HAMMER_SLOT);
    if (has) hud.setIcon(HAMMER_SLOT, icon);
    hud.setName(HAMMER_SLOT, has ? 'Hammer' : '');
  };
  render();
  return {
    icon,
    get has() { return has; },
    setHas(v) { has = v; render(); }, // thrown on the ground, or picked back up
    reset() { has = false; render(); },
    take() { if (has) return false; has = true; render(); hud.select(HAMMER_SLOT); return true; },
    save: () => ({ gingerHammerHas: has }),
  };
}
