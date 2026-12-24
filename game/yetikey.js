// The Yeti's removable tooth and the string used to pull it. The tooth keeps the
// old logical inventory slot so older inventory layouts remain valid.
export const TOOTH_SLOT = 3;
export const STRING_GOAL = 10, LONG_STRING = 'Long String';

function icon(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); draw(g); return c.toDataURL();
}
function toothIcon() {
  return icon((g) => {
    g.lineJoin = 'round';
    g.beginPath(); g.moveTo(17, 11); g.quadraticCurveTo(32, 5, 47, 11); g.quadraticCurveTo(46, 34, 32, 56); g.quadraticCurveTo(18, 34, 17, 11); g.closePath();
    g.fillStyle = '#17191d'; g.strokeStyle = '#17191d'; g.lineWidth = 8; g.stroke();
    g.fillStyle = '#f5f0d7'; g.fill();
    g.beginPath(); g.moveTo(22, 15); g.quadraticCurveTo(31, 11, 39, 14); g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.stroke();
  });
}
export function stringIcon() {
  return icon((g) => {
    g.strokeStyle = '#17130d'; g.lineWidth = 9; g.lineCap = 'round';
    g.beginPath(); g.ellipse(32, 31, 20, 15, -0.25, 0, Math.PI * 2); g.moveTo(15, 43); g.bezierCurveTo(25, 55, 42, 48, 51, 57); g.stroke();
    g.strokeStyle = '#d7b477'; g.lineWidth = 5; g.stroke();
    g.strokeStyle = '#fff0c4'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(32, 29, 19, 14, -0.25, Math.PI * 1.1, Math.PI * 1.75); g.stroke();
  });
}
export function createYetiTooth(hud, saved) {
  const s = saved?.yetiTooth || {};
  let extracted = s.extracted === true, has = s.has === true;
  const icon = toothIcon();
  const render = () => {
    hud.clearIcon(TOOTH_SLOT); if (has) hud.setIcon(TOOTH_SLOT, icon);
    hud.setName(TOOTH_SLOT, has ? "Yeti's Tooth" : '');
  };
  render();
  return {
    get extracted() { return extracted; }, get has() { return has; }, icon,
    setHas(v) { has = !!v; render(); },
    extract() { extracted = true; has = false; render(); },
    reset() { extracted = false; has = false; render(); },
    restore(s) { if (!s?.yetiTooth) return; extracted = s.yetiTooth.extracted === true; has = s.yetiTooth.has === true; render(); },
    save: () => ({ yetiTooth: { extracted, has } }),
  };
}
// The finished string: a fat bundle of loops, tied round the middle.
function longStringIcon() {
  return icon((g) => {
    g.lineCap = 'round';
    const loops = (style, w) => {
      g.strokeStyle = style; g.lineWidth = w;
      for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(31 + (k % 2), 19 + k * 7, 23 - Math.abs(k - 1.5) * 2, 9, -0.12 + k * 0.05, 0, Math.PI * 2); g.stroke(); }
      g.beginPath(); g.moveTo(49, 44); g.bezierCurveTo(58, 50, 46, 54, 56, 60); g.stroke();
    };
    loops('#17130d', 9); loops('#d7b477', 5); loops('#fff0c4', 1.2);
    g.strokeStyle = '#17130d'; g.lineWidth = 12; g.beginPath(); g.moveTo(30, 11); g.quadraticCurveTo(26, 30, 31, 49); g.stroke();
    g.strokeStyle = '#b98a4a'; g.lineWidth = 7; g.stroke();
  });
}
// Loose pieces are collected first. With enough of them they wind together into one long string, an item of its own.
export function createYetiString(hud, saved, onForm = () => {}) {
  const pieces = (s) => Math.max(0, Math.min(STRING_GOAL, s.yetiString));
  let count = Number.isInteger(saved?.yetiString) ? pieces(saved) : 0, long = saved?.yetiStringLong === true;
  const icon = stringIcon(), longIcon = longStringIcon();
  hud.setGoal('String', STRING_GOAL);
  const render = (first = false) => {
    if (first) hud.setBagItemInOpenSlot('String', icon, count); else hud.setBagItem('String', icon, count);
    hud.setBagItem(LONG_STRING, longIcon, long ? 1 : 0);
  };
  render(true);
  return {
    get count() { return count; }, get has() { return long; }, get complete() { return long || count >= STRING_GOAL; }, icon, longIcon,
    add(n) { count = Math.max(0, Math.min(STRING_GOAL, count + n)); render(); },
    setLong(v) { long = !!v; render(); },
    use() { if (!long) return false; long = false; render(); return true; },
    update(holding) {
      if (count >= STRING_GOAL && !long) {
        count = 0; long = true;
        hud.setBagItem('String', icon, 0);
        hud.setBagItemInOpenSlot(LONG_STRING, longIcon, 1);
        hud.holdBag(LONG_STRING);
        onForm();
      } else if (holding) hud.setAmmo(`${count} / ${STRING_GOAL}`);
    },
    restore(s) { if (Number.isInteger(s?.yetiString)) { count = pieces(s); long = s.yetiStringLong === true; render(); } },
    save: () => ({ yetiString: count, yetiStringLong: long }),
  };
}
