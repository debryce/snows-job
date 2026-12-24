import { playButtonClick } from './sound.js';
// The game's name: fat, slightly tumbling cartoon letters. Each word is drawn three times: a dark block behind for depth,
// a thick ink outline, then the letters themselves, swollen by an outline of their own colour.
const logoWord = (word, x, y, size, dy, rotate, fill) => {
  const line = (drop, paint, width) => `<text x="${x}" y="${y + drop}" dy="${dy}" rotate="${rotate}" font-size="${size}" fill="${paint}" stroke="${paint}" stroke-width="${width}">${word}</text>`;
  return line(11, '#16263a', 27) + line(0, '#273849', 25) + line(0, `url(#${fill})`, 8);
};
export const LOGO = `<svg viewBox="0 0 580 310" role="img" aria-label="Snow’s Job" style="display:block;width:min(36vw,75vh);min-width:300px;margin:0 0 30px -10px;
    overflow:visible;filter:drop-shadow(0 10px 14px rgba(0,0,0,.45))">
  <defs>
    <linearGradient id="logoIce" x1="0" y1="0" x2="0" y2="1"><stop offset=".3" stop-color="#fff"/><stop offset=".85" stop-color="#a9dcf5"/></linearGradient>
    <linearGradient id="logoRed" x1="0" y1="0" x2="0" y2="1"><stop offset=".25" stop-color="#ff7468"/><stop offset=".85" stop-color="#cf2f38"/></linearGradient>
  </defs>
  <g font-family="'Segoe UI Black','Arial Black','Trebuchet MS',sans-serif" font-weight="900" stroke-linejoin="round" letter-spacing="7">
    ${logoWord('SNOW’S', 18, 122, 122, '0 5 -7 6 -4 3', '-5 3 -3 4 6 5', 'logoIce')}
    ${logoWord('JOB', 22, 272, 164, '0 -5 6', '-4 4 -4', 'logoRed')}
  </g>
</svg>`;
// Escape menu. While the mouse is captured the browser often keeps the Escape press to itself and only lets go of
// the mouse, so losing the mouse without the game asking for it also counts as Escape. Other screens release the
// mouse on purpose (document.exitPointerLock), and those releases never open the menu.
// The same overlay also holds the title screen (shown on boot and from "Return to Menu"): Continue / New Game / Quit.
export function createPauseMenu(canResume, onResume, onNewGame = () => {}, hasSave = () => true, song = { volume: 1 }) {
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;inset:0;display:none;align-items:center;justify-content:center;
    background:linear-gradient(rgba(15,27,43,.5),rgba(19,31,49,.68));backdrop-filter:blur(3px);
    -webkit-backdrop-filter:blur(3px);font-family:"Trebuchet MS",sans-serif;user-select:none;z-index:22`;
  el.innerHTML = `
    <div style="position:relative;width:min(330px,calc(100vw - 48px));padding:48px 42px 38px;
      border:3px solid #273849;border-radius:26px;background:linear-gradient(155deg,#f9fcff,#dbe9f0);
      box-shadow:0 14px 0 #1c2b39,0 24px 55px rgba(0,0,0,.42),inset 0 2px 0 #fff;text-align:center">
      <div style="position:relative;font-size:15px;font-weight:800;letter-spacing:5px;color:#7390a1;margin-bottom:5px">GAME</div>
      <div style="position:relative;font-size:52px;line-height:1;font-weight:900;letter-spacing:2px;color:#233748;
        text-shadow:0 3px 0 #fff;margin-bottom:34px">PAUSED</div>
      <button data-resume style="display:block;width:100%;font-size:21px;font-weight:800;padding:14px 24px;margin:0 0 14px;
        border:3px solid #273849;border-radius:14px;background:#fff;color:#233748;box-shadow:0 5px 0 #273849;cursor:pointer">Resume</button>
      <button data-menu style="display:block;width:100%;font-size:19px;font-weight:800;padding:12px 24px;margin:0 0 14px;
        border:3px solid #273849;border-radius:14px;background:#cfe3ee;color:#233748;box-shadow:0 5px 0 #273849;cursor:pointer">Return to Menu</button>
      <label style="display:block;margin:4px 0 18px;font-size:16px;font-weight:800;color:#233748;text-align:left">
        <span style="display:flex;justify-content:space-between;margin-bottom:6px"><span>Music Volume</span><span data-volnum></span></span>
        <input data-vol type="range" min="0" max="100" style="display:block;width:100%;height:22px;margin:0;accent-color:#5f9fc4;cursor:pointer">
      </label>
      <button data-quit style="display:block;width:100%;font-size:19px;font-weight:800;padding:12px 24px;
        border:3px solid #733d3d;border-radius:14px;background:#d9827d;color:#fff6f2;box-shadow:0 5px 0 #733d3d;cursor:pointer">Quit Game</button>
    </div>`;
  const pausePanel = el.firstElementChild;
  // Title screen: full screen, over a live picture of the snow globe (drawn by the game into the backdrop canvas).
  const titlePanel = document.createElement('div');
  titlePanel.style.cssText = `position:fixed;inset:0;display:none;background:#14233a;overflow:hidden`;
  const big = (bg, fg, edge, size = 24) => `display:block;width:100%;font-size:${size}px;font-weight:800;padding:15px 26px;margin:0 0 16px;
    border:3px solid ${edge};border-radius:14px;background:${bg};color:${fg};box-shadow:0 5px 0 ${edge};cursor:pointer;text-align:left`;
  titlePanel.innerHTML = `
    <canvas data-bg style="position:absolute;inset:0;width:100%;height:100%;display:block;filter:brightness(1.3) saturate(1.05)"></canvas>
    <div style="position:absolute;inset:0;background:linear-gradient(90deg,rgba(12,22,38,.55) 0%,rgba(12,22,38,.28) 30%,rgba(12,22,38,0) 52%),
      radial-gradient(ellipse at center,rgba(0,0,0,0) 65%,rgba(0,0,0,.2) 100%)"></div>
    <div style="position:absolute;left:7vw;top:50%;transform:translateY(-50%);width:min(380px,calc(100vw - 14vw))">
      <div style="font-size:26px;letter-spacing:12px;color:#cfe3ee;margin-bottom:4px">❄ ❄ ❄</div>
      ${LOGO}
      <button data-continue style="${big('#fff', '#233748', '#273849')}">Continue Game</button>
      <button data-new style="${big('#8fc98a', '#fff', '#3d6b3a')}">New Game</button>
      <button data-tquit style="${big('#d9827d', '#fff6f2', '#733d3d', 22)};margin:0">Quit Game</button>
    </div>
    <div data-sure style="position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:rgba(8,14,26,.6)">
      <div style="width:min(420px,calc(100vw - 48px));padding:34px 34px 28px;border:3px solid #733d3d;border-radius:22px;
        background:linear-gradient(155deg,#fff8f6,#f1dcd8);box-shadow:0 10px 0 #4e2626,0 24px 55px rgba(0,0,0,.5);text-align:center">
        <div style="font-size:30px;font-weight:900;color:#733d3d;margin-bottom:10px">Are you sure?</div>
        <div style="font-size:18px;font-weight:700;color:#4a2b2b;margin-bottom:24px">Your game progress will be deleted.</div>
        <button data-yes style="font-size:19px;font-weight:800;padding:10px 30px;margin:0 8px;border:3px solid #733d3d;border-radius:12px;background:#d9827d;color:#fff;box-shadow:0 4px 0 #733d3d;cursor:pointer">Yes, start over</button>
        <button data-no style="font-size:19px;font-weight:800;padding:10px 30px;margin:0 8px;border:3px solid #273849;border-radius:12px;background:#fff;color:#233748;box-shadow:0 4px 0 #273849;cursor:pointer">No</button>
      </div>
    </div>`;
  const bg = titlePanel.querySelector('[data-bg]'), bgCtx = bg.getContext('2d');
  el.append(titlePanel);
  document.body.append(el);
  let title = false;
  const sure = titlePanel.querySelector('[data-sure]');
  const setPanel = (t) => {
    title = t;
    pausePanel.style.display = t ? 'none' : 'block'; titlePanel.style.display = t ? 'block' : 'none';
    el.style.backdropFilter = el.style.webkitBackdropFilter = t ? 'none' : 'blur(3px)';
    titlePanel.querySelector('[data-continue]').style.display = hasSave() ? 'block' : 'none';
    sure.style.display = 'none';
  };
  for (const button of el.querySelectorAll('button')) {
    const restingShadow = button.style.boxShadow;
    button.addEventListener('mouseenter', () => { button.style.filter = 'brightness(1.06)'; button.style.transform = 'translateY(-1px)'; });
    button.addEventListener('mouseleave', () => { button.style.filter = ''; button.style.transform = ''; });
    button.addEventListener('mousedown', () => { playButtonClick(); button.style.transform = 'translateY(4px)'; if (restingShadow) button.style.boxShadow = '0 1px 0 ' + (button.dataset.quit === undefined && button.dataset.tquit === undefined ? '#273849' : '#733d3d'); });
    button.addEventListener('mouseup', () => { button.style.transform = ''; button.style.boxShadow = restingShadow; });
  }
  const vol = el.querySelector('[data-vol]'), volNum = el.querySelector('[data-volnum]');
  const showVolume = () => { vol.value = Math.round(song.volume * 100); volNum.textContent = vol.value + '%'; };
  vol.addEventListener('input', () => { song.volume = vol.value / 100; volNum.textContent = vol.value + '%'; });
  vol.addEventListener('change', () => vol.blur());
  let open = false;
  const show = () => { open = true; showVolume(); setPanel(false); el.style.display = 'flex'; };
  const showTitle = () => { open = true; setPanel(true); el.style.display = 'flex'; if (document.pointerLockElement) document.exitPointerLock(); };
  // Resume closes the menu right away. Browsers won't let the Escape key itself grab the mouse, so if
  // that fails the game recaptures it on the next key press or click (see main.js), no clicking needed.
  const resume = () => {
    if (!open) return;
    open = false; title = false;
    el.style.display = 'none';
    onResume();
  };
  // Quit closes the window if the browser allows it; otherwise it blacks out the game with a goodbye.
  const bye = document.createElement('div');
  bye.style.cssText = `position:fixed;inset:0;display:none;align-items:center;justify-content:center;background:#000;
    color:#fff;font:bold 48px sans-serif;z-index:11;user-select:none;cursor:pointer`;
  bye.textContent = 'Thanks for playing! (click to come back)';
  document.body.append(bye);
  bye.addEventListener('click', () => { bye.style.display = 'none'; });
  const quit = (e) => {
    e.stopPropagation();
    if (window.host?.quit) { host.quit(); return; } // the app closes itself
    if (typeof host !== 'undefined' && host.quit) { host.quit(); return; }
    window.close();
    bye.style.display = 'flex';
  };
  el.querySelector('[data-quit]').addEventListener('click', quit);
  titlePanel.querySelector('[data-tquit]').addEventListener('click', quit);
  el.querySelector('[data-menu]').addEventListener('click', (e) => { e.stopPropagation(); showTitle(); });
  titlePanel.querySelector('[data-continue]').addEventListener('click', (e) => { e.stopPropagation(); resume(); });
  // New Game: straight in on a first run, otherwise ask first (it wipes the save).
  titlePanel.querySelector('[data-new]').addEventListener('click', (e) => { e.stopPropagation(); if (!hasSave()) onNewGame(); else sure.style.display = 'flex'; });
  titlePanel.querySelector('[data-yes]').addEventListener('click', (e) => { e.stopPropagation(); onNewGame(); });
  titlePanel.querySelector('[data-no]').addEventListener('click', (e) => { e.stopPropagation(); sure.style.display = 'none'; });
  el.querySelector('[data-resume]').addEventListener('click', (e) => {
    e.stopPropagation();
    resume();
  });
  let wasLocked = !!document.pointerLockElement, askedAt = -1e9, shownAt = -1e9;
  const release = document.exitPointerLock.bind(document);
  document.exitPointerLock = () => { if (document.pointerLockElement) askedAt = performance.now(); return release(); };
  document.addEventListener('pointerlockchange', () => {
    const locked = !!document.pointerLockElement, lost = wasLocked && !locked;
    wasLocked = locked;
    if (locked) { if (open) document.exitPointerLock(); return; } // a capture that came through after the menu opened
    if (!lost) return;
    const asked = performance.now() - askedAt < 1000;
    askedAt = -1e9;
    if (asked) return;
    // Losing the mouse because the window lost focus (the talk key, another window) is not the player pausing.
    // Wait a moment so a blur that arrives just after the lock change is seen too.
    setTimeout(() => {
      const focusLost = performance.now() - blurAt < 800; // a real switch away fires blur; a stale hasFocus() must not swallow Escape
      if (!focusLost && !document.pointerLockElement && !open && canResume()) { show(); shownAt = performance.now(); }
    }, 250);
  });
  let blurAt = -1e9;
  window.addEventListener('blur', () => { blurAt = performance.now(); });
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Escape') return;
    if (e.repeat) return;
    if (open && performance.now() - shownAt < 300) return; // the same press that just opened it
    if (open && title) return; // the title screen only closes through its buttons
    if (open) resume();
    else if (canResume()) { show(); if (document.pointerLockElement) document.exitPointerLock(); } // opens even if the mouse wasn't captured yet
  });
  return {
    get open() { return open; },
    get title() { return open && title; },
    show, showTitle, resume, showVolume,
    // Copy the frame just drawn into the title screen's background.
    paintBackdrop(src) {
      if (!title || !open) return;
      if (bg.width !== src.width || bg.height !== src.height) { bg.width = src.width; bg.height = src.height; }
      bgCtx.drawImage(src, 0, 0);
    },
  };
}
