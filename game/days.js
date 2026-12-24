// Counts the days. A new one begins at dawn (05:00) and its number pops up at the top middle of the screen.
import { playDaySwoosh } from './sound.js';
const isNight = (h) => h >= 20 || h < 5;
const SHOW = 3.6; // seconds on screen

export function createDays(saved, hours, onDay) {
  let day = 1, shown = false, nightShown = isNight(hours), wasNight = isNight(hours), t = 0;
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;left:50%;top:8.5%;display:none;pointer-events:none;z-index:6;white-space:nowrap;color:#fff;
    font:900 min(60px,6.5vw,5.5vh) "Trebuchet MS",sans-serif;letter-spacing:2px;-webkit-text-stroke:8px #141414;paint-order:stroke fill`;
  document.body.append(el);
  const hide = () => { t = 0; el.style.display = 'none'; };
  const load = (s, h) => {
    day = Number.isInteger(s?.day) && s.day > 0 ? s.day : 1;
    shown = s?.dayShown === true;
    // Old saves have no nightShown field. Treat an already-running night as
    // announced so a refresh does not pretend that night has just begun.
    nightShown = typeof s?.nightShown === 'boolean' ? s.nightShown : isNight(h);
    wasNight = isNight(h); hide(); onDay(day);
  };
  load(saved, hours);
  return {
    // Which night it is, or was last: night 1 follows day 1 and lasts until day 2 begins.
    nightNumber: (h) => (isNight(h) ? day : day - 1),
    restore: load,
    reset(h) { load(null, h); },
    // The clock was jumped: count a new day if it crossed dawn, but don't pop anything up.
    quiet(h) {
      const night = isNight(h);
      if (wasNight && !night) { day++; onDay(day); }
      wasNight = night; if (night) nightShown = true; else shown = true; hide();
    },
    save: () => ({ day, dayShown: shown, nightShown }),
    // canShow: the player is up and about, with nothing else filling the screen.
    update(dt, h, canShow) {
      const night = isNight(h);
      if (wasNight && !night) { day++; shown = false; nightShown = false; onDay(day); }
      if (!wasNight && night) nightShown = false;
      wasNight = night;
      if (canShow && ((night && !nightShown) || (!night && !shown))) {
        if (night) nightShown = true; else shown = true;
        t = SHOW; el.textContent = `${night ? 'Night' : 'Day'} ${day}`; el.style.display = 'block'; playDaySwoosh();
      }
      if (t <= 0) return;
      if ((t -= dt) <= 0) { hide(); return; }
      const on = SHOW - t, pop = on < 0.18 ? 0.5 + on / 0.18 * 0.62 : Math.max(1, 1.12 - (on - 0.18) * 0.8);
      el.style.opacity = Math.min(1, on / 0.15, t / 0.8);
      el.style.transform = `translate(-50%,-50%) rotate(-2deg) scale(${pop})`;
    },
  };
}
