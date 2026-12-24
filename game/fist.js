import { playWhoosh, playPunchSwing, playPunchHit } from './sound.js';

// Punching with the bare hand: left-click when no weapon is out.
const DURATION = 0.35;
const HIT_AT = 0.1;
export const PUNCH_RANGE = 2.2;
export const PUNCH_DAMAGE = 10;

export function createFist(hand) {
  let pressed = false, held = false;
  document.addEventListener('mousedown', (e) => {
    if (e.button === 0 && document.pointerLockElement) { pressed = true; held = true; }
  });
  document.addEventListener('mouseup', (e) => { if (e.button === 0) held = false; });
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) held = false; });
  window.addEventListener('blur', () => { held = false; });
  let wait = 0, every = 1; // time left until the next swing may start, out of `every`
  let t = -1; // time into the punch, -1 = idle
  let grip = 0;
  const restPosition = hand.hand.position.clone();
  const restRotation = hand.hand.rotation.clone();

  return {
    // Forget any click or swing left over from before.
    clear() { pressed = held = false; t = -1; hand.setSwing(0, 0); },
    // 1..0 through the wait for the next swing, and whether the arm has finished moving.
    get left() { return Math.max(0, wait / every); },
    get resting() { return t < 0; },
    get every() { return every; },
    // `pace` is the time from one swing to the next; `speed` is how much faster than usual the swing itself plays (more if it wouldn't fit in the pace).
    // Returns true on the frame the punch should land.
    update(dt, active, holdingWeapon, ready = true, style = 'punch', pace = DURATION, speed = 1) {
      wait = Math.max(0, wait - dt);
      let land = false;
      hand.hand.position.copy(restPosition);
      hand.hand.rotation.copy(restRotation);
      // Fists and every held weapon repeat while the button is held. 
      if (active && ready && (pressed || held) && t < 0 && wait <= 0) { t = 0; wait = every = pace; pressed = false; if (style === 'punch' && !holdingWeapon) playPunchSwing(); else playWhoosh(); }
      if (!active || wait <= 0 || wait > 0.2) pressed = false; // a click just before it's ready still counts
      if (!active) { t = -1; hand.setSwing(0, 0); }
      const weapon = style === 'hammer' || style === 'sword';
      const dur = style === 'hammer' ? 0.72 : weapon ? 0.42 : DURATION;
      const hitAt = style === 'hammer' ? 0.16 : weapon ? 0.16 : HIT_AT;
      let wantGrip = holdingWeapon ? 0.85 : 0;
      if (t >= 0) {
        const before = t;
        t += dt * Math.max(speed, dur / every);
        if (before < hitAt && t >= hitAt) land = true;
        if (weapon) {
          // Lift it back, chop it forward and down onto the target, then bring it back up (hand.js poses the arm).
          const wind = t < 0.08 ? Math.sin(t / 0.08 * Math.PI / 2) : t < hitAt ? 1 - (t - 0.08) / (hitAt - 0.08) : 0;
          const recover = Math.max(0, Math.min(1, (t - hitAt) / (dur - hitAt)));
          const strike = t < 0.08 ? 0 : t < hitAt
            ? Math.sin((t - 0.08) / (hitAt - 0.08) * Math.PI / 2)
            : style === 'hammer'
              ? 1 - recover * recover * (3 - 2 * recover)
              : Math.max(0, 1 - (t - hitAt) / (dur - hitAt)) ** 1.5;
          hand.setSwing(wind, strike);
        } else {
          // Fast jab out, slower pull back.
          const k = t < HIT_AT ? t / HIT_AT : Math.max(0, 1 - (t - HIT_AT) / (DURATION - HIT_AT));
          const e = Math.sin(k * Math.PI / 2);
          hand.hand.position.set(restPosition.x - 0.12 * e, restPosition.y + 0.08 * e, restPosition.z - 0.22 * e);
          hand.hand.rotation.set(restRotation.x - 0.25 * e, restRotation.y, restRotation.z - 0.4 * e);
        }
        wantGrip = 1;
        if (t >= dur) { t = -1; hand.setSwing(0, 0); }
      }
      grip += (wantGrip - grip) * Math.min(1, dt * 25);
      hand.setFist(grip);
      return land;
    },
    hitSound: playPunchHit,
  };
}
