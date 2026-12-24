// A temporary one-hit sword, always available in the sixth hotbar slot.
export const ONE_HIT_SLOT = 5;
export const ONE_HIT_RANGE = 4;
export const ONE_HIT_DAMAGE = 1000000;

export function swordIcon() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.translate(32, 32); g.rotate(Math.PI / 4); // diagonal, point to the top right
  g.lineJoin = 'round'; g.strokeStyle = '#17191c'; g.lineWidth = 3;
  // Blade with a needle point, a light and a shaded half, and a fuller groove.
  const blade = () => { g.beginPath(); g.moveTo(-3.5, 8); g.lineTo(-3.5, -18); g.lineTo(0, -29); g.lineTo(3.5, -18); g.lineTo(3.5, 8); g.closePath(); };
  blade(); g.fillStyle = '#eef5fb'; g.fill();
  g.fillStyle = '#aab8c4'; g.beginPath(); g.moveTo(0, 8); g.lineTo(0, -29); g.lineTo(3.5, -18); g.lineTo(3.5, 8); g.fill();
  g.fillStyle = '#7d8a96'; g.fillRect(-0.7, -16, 1.4, 22);
  blade(); g.stroke();
  // Gold crossguard with a ruby, leather grip and pommel.
  g.fillStyle = '#d9a62a'; g.beginPath(); g.roundRect(-12, 7, 24, 5, 2); g.fill(); g.stroke();
  g.fillStyle = '#d0102a'; g.beginPath(); g.arc(0, 9.5, 2.2, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#5a3018'; g.beginPath(); g.roundRect(-2.6, 12, 5.2, 13, 1.5); g.fill(); g.stroke();
  g.strokeStyle = '#2a160b'; g.lineWidth = 1.2; for (let y = 14; y < 25; y += 3) { g.beginPath(); g.moveTo(-2.6, y); g.lineTo(2.6, y + 1.5); g.stroke(); }
  g.strokeStyle = '#17191c'; g.lineWidth = 3;
  g.fillStyle = '#d9a62a'; g.beginPath(); g.arc(0, 27.5, 3.6, 0, Math.PI * 2); g.fill(); g.stroke();
  return c.toDataURL();
}

export function giveOneHitWeapon(hud, has = true) {
  hud.clearIcon(ONE_HIT_SLOT);
  if (!has) { hud.setName(ONE_HIT_SLOT, ''); return; }
  hud.setIcon(ONE_HIT_SLOT, swordIcon());
  hud.setName(ONE_HIT_SLOT, 'One-Hit Sword');
}
