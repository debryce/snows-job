import { playChew } from './sound.js';

// Eating carrots, candy canes and marshmallows: hold right click with one in hand. The hand lifts it to the mouth and the
// player chews for a moment; letting go early cancels. Finishing uses up one and heals.
const EAT_TIME = 1.3, HEAL = 20, STAMINA = 35; // HEAL: unless the food has a `heal` of its own
export function createEating(hand, hud) {
  let last = null, held = false, warned = false, t = 0, nextChew = 0, k = 0, warningTimer = 0;
  const warning = document.createElement('div');
  warning.style.cssText = 'position:fixed;left:50%;bottom:145px;transform:translateX(-50%);padding:9px 17px;border-radius:7px;background:rgba(0,0,0,.72);color:white;font:bold 19px Arial,sans-serif;text-shadow:0 1px 2px black;pointer-events:none;z-index:12;opacity:0;transition:opacity .2s';
  document.body.append(warning);
  document.addEventListener('mousedown', (e) => { if (e.button === 2 && document.pointerLockElement) held = true; });
  document.addEventListener('mouseup', (e) => { if (e.button === 2) { held = false; warned = false; } });
  document.addEventListener('contextmenu', (e) => { if (document.pointerLockElement) e.preventDefault(); });
  window.addEventListener('blur', () => { held = false; });
  return {
    get eating() { return k > 0.3; }, // by the hand, so it stays true between one bite and the next
    // food: what's in hand to eat (something with add(n)), or null. A warning blocks eating a story item.
    update(dt, food, warningText = '') {
      if (food !== last) { last = food; t = 0; nextChew = 0; }
      if (held && warningText) {
        if (!warned) {
          warned = true;
          warning.textContent = warningText;
          warning.style.opacity = '1';
          clearTimeout(warningTimer);
          warningTimer = setTimeout(() => { warning.style.opacity = '0'; }, 2300);
        }
        t = 0; nextChew = 0;
      } else if (held && food) {
        t += dt;
        nextChew -= dt;
        if (t > 0.15 && nextChew <= 0) { playChew(); nextChew = 0.19 + Math.random() * 0.04; }
        if (t >= EAT_TIME) {
          food.add(-1);
          hud.setHealth(hud.health + (food.heal ?? HEAL));
          hud.setStamina(hud.stamina + STAMINA);
          // Minecraft-style eating ends on one last crunchy bite, without a
          // separate gulp/burp sound.
          t = 0; nextChew = 0; playChew();
        }
      } else { t = 0; nextChew = 0; }
      // Ease the hand up to the mouth and back down.
      k += ((t > 0 ? 1 : 0) - k) * Math.min(1, dt * 12);
      hand.setEat(k, t / EAT_TIME);
    },
  };
}
