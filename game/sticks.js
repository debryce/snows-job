// Stick arms picked up from the melted snowmen after the bulb fire: kept in the third hotbar slot with a count.
export const STICK_SLOT = 2;

function stickIcon() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.lineCap = 'round'; g.lineJoin = 'round';
  const path = () => { g.beginPath(); g.moveTo(8, 54); g.lineTo(30, 33); g.lineTo(56, 14); g.moveTo(30, 33); g.lineTo(34, 18); g.moveTo(44, 23); g.lineTo(54, 30); };
  g.strokeStyle = '#1b1b1b'; g.lineWidth = 9; path(); g.stroke();
  g.strokeStyle = '#6b4526'; g.lineWidth = 5; path(); g.stroke();
  g.strokeStyle = '#8d6238'; g.lineWidth = 2; g.beginPath(); g.moveTo(10, 51); g.lineTo(29, 33); g.stroke();
  return c.toDataURL();
}

export function createSticks(hud, saved) {
  let count = Number.isInteger(saved?.sticks) && saved.sticks > 0 ? saved.sticks : 0;
  const icon = stickIcon();
  let shown = false;
  function render() {
    if (count > 0 && !shown) { hud.setIcon(STICK_SLOT, icon); hud.setName(STICK_SLOT, count > 1 ? 'Sticks' : 'Stick'); shown = true; }
    if (count > 1) hud.setName(STICK_SLOT, 'Sticks');
    if (count === 0 && shown) { hud.clearIcon(STICK_SLOT); hud.setName(STICK_SLOT, ''); shown = false; }
    hud.setCount(STICK_SLOT, count > 1 ? count : 0);
  }
  render();
  return {
    icon,
    get count() { return count; },
    add(n = 1) { count += n; render(); },
    take() { if (count <= 0) return false; count--; render(); return true; },
    clear() { count = 0; render(); },
    save: () => ({ sticks: count }),
  };
}
