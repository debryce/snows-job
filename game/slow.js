// Slowing (ice blade, ice sniper, slowing snowball) belongs to the one mob that was hit, never to everyone.
// Each mob file calls struck(mob) when a hit lands, and runs that mob on dt * slowOf(mob).
const SLOWED = 0.25; // how fast a slowed mob still goes
const slows = new Map(); // mob -> seconds left
let last = null;

// A shot that goes through whoever it hits (the ice sniper): mobs it has been through already are looked past.
let through = null;
export const startPierce = () => { through = new Set(); };
export const endPierce = () => { through = null; };
export const passed = (mob) => through !== null && through.has(mob);
export const passedCount = () => through?.size ?? 0;

export const struck = (mob) => { last = mob; through?.add(mob); };
export const forgetStruck = () => { last = null; };
// Nothing slows this one just now (Santa behind his ornament shield): ends any slowing, and the hit that just landed won't start one.
export function shrugOff(mob) { slows.delete(mob); if (last === mob) last = null; }
// The one just hit was beaten: it falls over at its ordinary speed.
export function struckFell() { slows.delete(last); last = null; }
let fresh = null; // whoever a slowing hit has just landed on
export const takeSlowHit = (mob) => { const yes = fresh === mob; if (yes) fresh = null; return yes; };
export function slowStruck(seconds) { fresh = last; if (last) slows.set(last, Math.max(seconds, slows.get(last) || 0)); }
export const slowOf = (mob) => (slows.has(mob) ? SLOWED : 1);
export const slowLeft = () => Math.max(0, ...slows.values());
export function updateSlows(dt) {
  for (const [mob, t] of slows) if (t > dt) slows.set(mob, t - dt); else slows.delete(mob);
}
