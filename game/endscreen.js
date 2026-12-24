import { LOGO } from './pausemenu.js';
// The end of the game: a fade to black, "Fin" in a fancy hand, then movie credits rolling bottom to top.
const CREDITS = [
  ['A Game By', 'debryce'],
  ['Directed By', 'debryce'],
  ['Written By', 'debryce'],
  ['Produced By', 'debryce'],
  ['Executive Producer', 'debryce'],
  ['Code', 'Claude', 'Codex'],
  ['Game Design', 'debryce'],
  ['Art Direction', 'debryce'],
  ['Music', 'debryce'],
];

export function createEndScreen(onFinished = () => {}) {
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;inset:0;background:#000;opacity:0;display:none;z-index:40;overflow:hidden;
    pointer-events:none;color:#fff;user-select:none`;
  const fin = document.createElement('div');
  fin.textContent = 'Fin';
  fin.style.cssText = `position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);text-align:center;opacity:0;
    font:400 clamp(150px,25vw,380px)/1.3 serif;
    font-family:"Edwardian Script ITC","Kunstler Script","Vivaldi","Monotype Corsiva","Segoe Script",cursive !important; /* beats index.html's font for everything */
    -webkit-text-stroke:1.5px #fff;
    text-shadow:0 0 24px rgba(255,240,210,.35)`;
  const roll = document.createElement('div');
  roll.style.cssText = `position:absolute;left:0;right:0;top:100%;text-align:center;font-family:Georgia,"Times New Roman",serif;opacity:0`;
  roll.innerHTML = `<div style="display:flex;justify-content:center;margin-bottom:90px">${LOGO.replace('margin:0 0 30px -10px', 'margin:0').replace(/logo(Ice|Red)/g, 'credits$1').replace(/<text x="\d+"/g, '<text text-anchor="middle" x="293"')}</div>` + // the same lettering as on the title screen, but with both words centred
    CREDITS.map(([role, ...names]) => `<div style="margin-bottom:54px">
      <div style="font-size:17px;letter-spacing:4px;text-transform:uppercase;color:#c9b998;margin-bottom:10px">${role}</div>
      ${names.map((n) => `<div style="font-size:32px">${n}</div>`).join('')}</div>`).join('') +
    `<div style="font-size:32px;margin-top:120px">Thanks for playing.</div>`;
  el.append(fin, roll);
  document.body.append(el);

  let phase = 'off', t = 0, timer = 0;
  const FADE = 2.5, FIN_IN = 1.5, FIN_HOLD = 4, FIN_OUT = 1.5, SPEED = 71.5, // credits: pixels per second
    WAIT = 3, REVEAL = 3; // seconds of black after the credits, then of fading into the main menu
  const hide = () => {
    clearTimeout(timer); phase = 'off';
    el.style.display = 'none'; el.style.transition = ''; el.style.pointerEvents = 'none';
  };
  // The menu opens behind the black, which then fades away. Runs on its own: the game doesn't call update in the menu.
  const reveal = () => {
    phase = 'reveal';
    roll.style.opacity = '0';
    el.style.pointerEvents = 'auto'; // no pressing menu buttons that can't be seen yet
    onFinished();
    timer = setTimeout(() => { // a moment for the menu's picture to be drawn first
      el.style.transition = `opacity ${REVEAL}s ease-in-out`; el.style.opacity = '0';
      timer = setTimeout(hide, REVEAL * 1000);
    }, 400);
  };
  return {
    get active() { return phase !== 'off'; },
    get revealing() { return phase === 'reveal'; }, // already fading into the main menu
    start() {
      if (phase !== 'off') return;
      phase = 'fade'; t = 0;
      el.style.display = 'block'; el.style.opacity = '0'; fin.style.opacity = '0'; roll.style.opacity = '0'; roll.style.transform = '';
      if (document.pointerLockElement) document.exitPointerLock();
    },
    stop() { hide(); },
    update(dt) {
      if (phase === 'off') return;
      t += dt;
      if (phase === 'fade') {
        el.style.opacity = String(Math.min(1, t / FADE));
        if (t > FADE + 0.8) { phase = 'fin'; t = 0; }
      } else if (phase === 'fin') {
        const k = t < FIN_IN ? t / FIN_IN : t < FIN_IN + FIN_HOLD ? 1 : 1 - (t - FIN_IN - FIN_HOLD) / FIN_OUT;
        fin.style.opacity = String(Math.max(0, k));
        if (t > FIN_IN + FIN_HOLD + FIN_OUT + 0.8) { phase = 'roll'; t = 0; roll.style.opacity = '1'; }
      } else if (phase === 'roll') {
        const y = t * SPEED;
        roll.style.transform = `translateY(${-y}px)`;
        if (y > roll.offsetHeight + window.innerHeight) { phase = 'wait'; t = 0; }
      } else if (phase === 'wait') {
        if (t > WAIT) reveal();
      }
    },
  };
}
