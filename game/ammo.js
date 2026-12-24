import { playDryFire } from './sound.js';

// Ammo for everything that is a gun. Each gun has its own kind, which lives beside the hotbar rather than in the
// inventory: what is loaded, and what is left to load. Guns load themselves when they run empty.
// `box` is how much a chest gives; `events` are the sounds of the reload, by how far through it they come.
export function createAmmo(guns, saved, speedOf = () => 1, onSpare = () => {}) { // onSpare(ammoName, n): the spare ammo, which is an inventory stack // speedOf(gun): how many times faster than usual it reloads
  const names = Object.keys(guns), state = {};
  const boxes = new Map(names.map((name) => ['b:' + guns[name].ammo, name]));
  let reload = 0, reloading = null; // seconds into the reload, and of which gun
  // Saves from before there was ammo get a full gun and two boxes; a new game carries none.
  const read = (s) => {
    for (const name of names) {
      const [a, b] = Array.isArray(s?.gunAmmo?.[name]) ? s.gunAmmo[name] : [], def = guns[name];
      state[name] = {
        loaded: Number.isInteger(a) ? Math.min(def.mag, Math.max(0, a)) : def.mag,
        spare: Number.isInteger(b) ? Math.max(0, b) : s ? def.box * 2 : 0, // a brand-new game starts with no spare ammo
      };
    }
    for (const name of names) onSpare(guns[name].ammo, state[name].spare);
    reloading = Object.hasOwn(guns, s?.gunReloading ?? '') ? s.gunReloading : null;
    reload = reloading && Number.isFinite(s.gunReloadT) ? Math.min(guns[reloading].reload, Math.max(0, s.gunReloadT)) : 0;
  };
  read(saved);

  const panel = document.createElement('div');
  panel.className = 'ammo-count'; // hidden in the sleigh (main.js)
  panel.style.cssText = 'position:fixed;left:calc(50% + 252px);bottom:20px;color:#fff;font:bold 24px sans-serif;text-shadow:0 0 3px #111,0 0 3px #111,0 2px 3px #111;pointer-events:none;user-select:none;line-height:1.05;white-space:nowrap;display:none;z-index:3';
  const count = document.createElement('div'), kind = document.createElement('div');
  kind.style.fontSize = '12px'; panel.append(count, kind); document.body.append(panel);
  let shown = '', asked = false; // asked: R was pressed to reload before the gun is empty

  return {
    ready: (name) => !guns[name] || (state[name].loaded > 0 && reloading !== name),
    spend(name) { if (guns[name]) state[name].loaded--; },
    dry(name) { if (guns[name] && reloading !== name && state[name].loaded < 1 && state[name].spare < 1) playDryFire(); },
    // `name`: the gun in hand, or null. `rested`: its last shot is over, so it may start loading.
    update(dt, name, rested) {
      const def = guns[name], s = state[name];
      if (reloading && reloading !== name) { reloading = null; reload = 0; } // put away partway: starts over
      if (!def) asked = false;
      if (def && !reloading && rested && (s.loaded < 1 || asked) && s.loaded < def.mag && s.spare > 0) { reloading = name; reload = 0; }
      if (reloading || !s || s.loaded >= def.mag || s.spare < 1) asked = false; // started, or nothing to load
      if (reloading) {
        const before = reload / def.reload; reload += dt * speedOf(name);
        for (const [at, sound] of def.events) if (before < at && reload / def.reload >= at) sound();
        if (reload >= def.reload) {
          const n = Math.min(def.mag - s.loaded, s.spare);
          s.loaded += n; s.spare -= n; reloading = null; reload = 0; onSpare(def.ammo, s.spare);
        }
      }
      const text = def ? `${s.loaded} / ${s.spare}|${def.ammo}` : '';
      if (text !== shown) {
        shown = text; panel.style.display = text ? 'block' : 'none';
        if (text) { [count.textContent, kind.textContent] = text.split('|'); count.style.color = s.loaded + s.spare ? '#fff' : '#ff7a6e'; }
      }
    },
    askReload() { asked = true; },
    progress: () => (reloading ? reload / guns[reloading].reload : 0), // 0..1 through a reload
    // The spare ammo as inventory items: 'b:Bullets' and so on.
    items: Object.fromEntries(names.map((name) => {
      const kind = guns[name].ammo, set = (n) => { state[name].spare = Math.max(0, n); onSpare(kind, state[name].spare); };
      return ['b:' + kind, { name: kind, have: () => state[name].spare, take: (n = 1) => set(state[name].spare - n), give: (n = 1) => set(state[name].spare + n), saved: (s) => s?.gunAmmo?.[name]?.[1] }];
    })),
    boxOf: (id) => guns[boxes.get(id)]?.box || 0,
    isBox: (id) => boxes.has(id),
    restore: read,
    save: () => ({ gunAmmo: Object.fromEntries(names.map((n) => [n, [state[n].loaded, state[n].spare]])), gunReloading: reloading, gunReloadT: +reload.toFixed(2) }),
  };
}
