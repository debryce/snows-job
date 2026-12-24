// Small collectible items found inside the gingerbread family's presents.
function candyCaneIcon() {
  const S = 128, W = 19, c = document.createElement('canvas'); c.width = c.height = S; // drawn big so it stays crisp
  const g = c.getContext('2d'); g.lineCap = 'round'; g.lineJoin = 'round';
  g.translate(S / 2, S / 2); g.rotate(0.3); g.translate(-S / 2, -S / 2);
  // The middle line of the cane: up the straight shaft, then round the hook.
  const X = 43, TOP = 42, R = 23, END = 114, HOOK = Math.PI * 1.08, shaft = END - TOP, total = shaft + R * HOOK;
  const at = (d) => { // point and sideways direction at distance d from the foot
    if (d <= shaft) return [X, END - d, -1, 0];
    const a = Math.PI + (d - shaft) / R;
    return [X + R + Math.cos(a) * R, TOP + Math.sin(a) * R, Math.cos(a), Math.sin(a)];
  };
  const cane = (w, style) => {
    g.beginPath(); g.moveTo(X, END); g.lineTo(X, TOP); g.arc(X + R, TOP, R, Math.PI, Math.PI + HOOK);
    g.lineWidth = w; g.strokeStyle = style; g.stroke();
  };
  cane(W + 11, '#1d1210'); cane(W, '#fff9ee');
  // Red stripes that wrap round the cane at a slant, following the bend.
  const h = W / 2, SLANT = 5, BAND = 9, STEP = 18.5;
  g.fillStyle = '#d3202c';
  for (let d = 3; d < total - 4; d += STEP) {
    g.beginPath();
    const edge = (d0, dir) => {
      for (let i = 0; i <= 8; i++) {
        const k = dir * (i / 4 - 1), [x, y, nx, ny] = at(Math.max(0, Math.min(total, d0 + k * SLANT)));
        g.lineTo(x - nx * k * h, y - ny * k * h);
      }
    };
    edge(d, 1); edge(d + BAND, -1); g.closePath(); g.fill();
  }
  // Soft shade down one side and a shine down the other.
  const along = (off, w, style, a, b) => {
    g.beginPath(); for (let d = a; d <= b; d += 2) { const [x, y, nx, ny] = at(d); g.lineTo(x + nx * off, y + ny * off); }
    g.lineWidth = w; g.strokeStyle = style; g.stroke();
  };
  along(-h + 2.5, 5, 'rgba(90,20,30,0.25)', 2, total - 2);
  along(h - 5, 3, 'rgba(255,255,255,0.8)', 12, total - 14);
  return c.toDataURL();
}

export function createGiftLoot(hud, saved) {
  let candyCanes = Number.isInteger(saved?.candyCanes) ? Math.max(0, saved.candyCanes) : 0;
  const icon = candyCaneIcon();
  const render = () => hud.setBagItem('Candy Cane', icon, candyCanes);
  render();
  return {
    heal: 35, // health for eating one (see eat.js)
    get candyCanes() { return candyCanes; },
    icon,
    add(n) { candyCanes = Math.max(0, candyCanes + n); render(); },
    addCandyCane() { candyCanes++; render(); },
    save: () => ({ candyCanes }),
  };
}
