// In front of the game: what shell/host.js gives it while it is being made (window.host), here straight from the app.
(() => {
  let init = {};
  try { init = JSON.parse(decodeURIComponent(location.hash.slice(1))) || {}; } catch {} // New Game loads the page again with { saved: null }
  history.replaceState(null, '', location.pathname);
  const describe = (e) => (e && e.stack ? e.stack : String(e));

  // Errors go in the log. One before the first picture means the game won't start: the app offers a way out.
  let up = false, told = 0;
  const problem = (m) => { if (told++ < 20) app.log(`error: ${m}`); if (!up) app.failed(m); };
  addEventListener('error', (e) => problem(e.target && e.target !== window ? `Failed to load ${e.target.src || e.target.href || e.target.tagName}` : e.error ? describe(e.error) : e.message), true);
  addEventListener('unhandledrejection', (e) => problem(describe(e.reason)));

  window.host = {
    player: true, // no developer tools
    saved: 'saved' in init ? init.saved : app.load(),
    onSave: null,
    saveFile: async () => {},
    listFiles: async () => window.__files || [],
    quit: async () => app.quit(), // saves on the way out
  };
  const fresh = 'saved' in init;
  window.__state = () => { try { return host.onSave ? JSON.stringify(host.onSave()) : null; } catch (e) { problem(`save: ${describe(e)}`); return null; } };
  setInterval(() => { if (up) { const s = window.__state(); if (s) app.save(s); } }, 1000);

  // Up and running once frames keep coming.
  let frames = 0;
  const count = () => { if (++frames > 30 && host.onSave) { up = true; app.started(); } else requestAnimationFrame(count); };
  requestAnimationFrame(count);
  if (fresh) app.log('new game');

  // The game asks for the mouse at any moment; the app passes it on as something the player did.
  const lock = Element.prototype.requestPointerLock;
  let target = null;
  Element.prototype.requestPointerLock = function () { target = this; app.lock(); return Promise.resolve(); };
  window.__lockMouse = async () => {
    if (!target || document.pointerLockElement === target || !document.hasFocus()) return;
    // Raw mouse input where there is any: the ordinary kind can jump while turning.
    try { await lock.call(target, { unadjustedMovement: true }); } catch (e) { if (e.name === 'NotSupportedError') await lock.call(target).catch(() => {}); }
  };

  // Keys that would otherwise do something to the page or the window (Tab, Alt, F-keys, Ctrl and W) belong to the game.
  addEventListener('keydown', (e) => {
    if (document.pointerLockElement || e.code === 'Tab' || e.altKey || /^F\d/.test(e.code) || e.code.startsWith('Alt') || (e.ctrlKey && !/^(INPUT|TEXTAREA)$/.test(e.target?.tagName))) e.preventDefault();
  }, true);
  addEventListener('keyup', (e) => { if (e.code.startsWith('Alt')) e.preventDefault(); }, true);
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('dragstart', (e) => e.preventDefault());
})();
