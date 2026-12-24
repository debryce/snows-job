// Carrots taken from fridges: kept in the first hotbar slot with a count.
const SLOT = 0;

function carrotIcon(leafy = true) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.translate(32, 32); g.rotate(-0.75);
  // Leafy top.
  g.fillStyle = '#4f9a3c'; g.strokeStyle = '#1b1b1b'; g.lineWidth = 2.5;
  if (leafy) for (const a of [-0.45, 0, 0.45]) { g.save(); g.translate(0, -16); g.rotate(a); g.beginPath(); g.ellipse(0, -8, 3.5, 9, 0, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore(); }
  // Orange root with a few ridges.
  g.fillStyle = '#f07a24';
  g.beginPath(); g.moveTo(-8, -16); g.quadraticCurveTo(-9, 0, 0, 26); g.quadraticCurveTo(9, 0, 8, -16); g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = '#c4581a'; g.lineWidth = 2;
  for (const y of [-8, 0, 8, 15]) { g.beginPath(); g.moveTo(-6 + y * 0.2, y); g.lineTo(-1, y + 1.5); g.stroke(); }
  return c.toDataURL();
}

export const JEB_SLOT = 1;

export function createCarrots(hud, saved) {
  let count = Number.isInteger(saved?.carrots) && saved.carrots > 0 ? saved.carrots : 0;
  // Jebediah's carrot (his nose) is its own item. Older saves counted it in with the others.
  if (typeof saved?.jebCarrot !== 'boolean' && saved?.noseTaken && count > 0) count--;
  // Jebediah's carrot is picked up from him in the caves; from the first climb up the ladder on it is kept for good (keep()).
  let jeb = saved?.jebCarrot === true || (typeof saved?.jebCarrot !== 'boolean' && !!saved?.noseTaken), kept = false;
  const icon = carrotIcon(), jebIcon = carrotIcon(false);
  let shown = false;
  function render() {
    if (count > 0 && !shown) { hud.setIcon(SLOT, icon); hud.setName(SLOT, count > 1 ? 'Carrots' : 'Carrot'); shown = true; }
    if (count === 0 && shown) { hud.clearIcon(SLOT); hud.setName(SLOT, ''); shown = false; }
    hud.setCount(SLOT, count > 1 ? count : 0);
  }
  render();
  if (jeb) { hud.setIcon(JEB_SLOT, jebIcon); hud.setName(JEB_SLOT, "Jebediah's Carrot"); }
  return {
    icon, jebIcon,
    get count() { return count; },
    get jeb() { return jeb; },
    add(n = 1) { count += n; render(); },
    clear() { count = 0; render(); },
    get kept() { return kept; },
    keep() { kept = true; if (!jeb) this.addJeb(); },
    // Only taken away before the first climb (force).
    removeJeb(force = false) {
      if (kept && !force) return;
      if (force) kept = false;
      if (!jeb) return;
      jeb = false; hud.clearIcon(JEB_SLOT); hud.setName(JEB_SLOT, '');
    },
    addJeb() { jeb = true; hud.setIcon(JEB_SLOT, jebIcon); hud.setName(JEB_SLOT, "Jebediah's Carrot"); },
    save: () => ({ carrots: count, jebCarrot: jeb }),
  };
}
