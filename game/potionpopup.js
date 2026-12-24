// Bottom left: what a potion just did. Lasting ones fade after a moment; a timed one (Pure Red 40) stays with a countdown.
const label = (name) => (name === 'health' ? 'Max Health' : name[0].toUpperCase() + name.slice(1).replace(/[A-Z]/g, ' $&'));
const lines = (stats) => Object.entries(stats).map(([name, n]) => `+${n}${name === 'critical' ? '%' : ''} ${label(name)}`);

let sharedPopup = null;

export function createPotionPopup() {
  if (sharedPopup) return sharedPopup;
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:18px;bottom:18px;display:flex;flex-direction:column;gap:8px;pointer-events:none;z-index:6;font:bold 20px sans-serif;color:#fff';
  document.body.append(box);
  const card = (name, color) => {
    const c = document.createElement('div');
    c.style.cssText = `background:rgba(20,14,10,.82);border:2px solid ${color};border-radius:12px;padding:11px 16px;min-width:230px;text-shadow:0 1px 2px #000;transition:opacity .6s`;
    const t = document.createElement('div'); t.textContent = name; t.style.color = color; t.style.marginBottom = '3px';
    c.append(t); box.append(c);
    c.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 450, easing: 'ease-out' }); // fades in
    return c;
  };
  let red = null;
  sharedPopup = {
    // A potion was drunk: its effects show for a second, then fade.
    drank(name, potion, color = '#ffd76a') {
      if (potion.seconds) return; // the timed one has its own card (timer)
      const c = card(name, color);
      if (potion.heal) { const l = document.createElement('div'); l.textContent = `+${potion.heal} Health`; l.style.color = '#7dff8a'; c.append(l); }
      for (const text of lines(potion.stats)) { const l = document.createElement('div'); l.textContent = text; c.append(l); }
      setTimeout(() => { c.style.opacity = '0'; }, 2800);
      setTimeout(() => c.remove(), 3500);
    },
    // A small food pickup healed the player: use the same bottom-left card as potion effects.
    health(name, amount) {
      const c = card(name, '#ff7d9a');
      const l = document.createElement('div'); l.textContent = `+${amount} Health`; l.style.color = '#7dff8a'; c.append(l);
      setTimeout(() => { c.style.opacity = '0'; }, 2800);
      setTimeout(() => c.remove(), 3500);
    },
    // Seconds left on a timed potion (0 hides it), every frame.
    timer(name, potion, left) {
      if (left <= 0) { if (red) { red.remove(); red = null; } return; }
      if (!red) {
        red = card(name, '#ff4a4a');
        for (const text of lines(potion.stats)) { const l = document.createElement('div'); l.textContent = text; red.append(l); }
        if (potion.poison) { const l = document.createElement('div'); l.textContent = `-${potion.poison} Health every second`; l.style.color = '#ff8a8a'; red.append(l); }
        red.clock = document.createElement('div'); red.clock.style.cssText = 'font-size:26px;margin-top:4px;color:#ffd76a'; red.append(red.clock);
      }
      const text = `${Math.ceil(left)}s`;
      if (red.clock.textContent !== text) red.clock.textContent = text;
    },
  };
  return sharedPopup;
}
