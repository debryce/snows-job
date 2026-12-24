// "You died" screen with a respawn button.
export function createDeathScreen(onRespawn) {
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;
    gap:22px;background:radial-gradient(ellipse at center, rgba(70,0,0,0.55) 0%, rgba(20,0,0,0.92) 75%);
    font-family:'Trebuchet MS',sans-serif;user-select:none;z-index:20;opacity:0;transition:opacity 0.8s`;
  el.innerHTML = `
    <div style="font-size:84px;font-weight:bold;color:#fff;letter-spacing:4px;text-shadow:0 0 18px #c00,0 4px 12px #000">You Died</div>
    <div style="font-size:22px;color:#f3d6d6;text-shadow:0 2px 6px #000">You'll wake up back in your bed.</div>
    <button style="font-size:24px;font-weight:bold;padding:12px 44px;border:3px solid #17120f;border-radius:10px;background:#f4efe6;color:#17120f;cursor:pointer;box-shadow:0 4px 0 #17120f">Continue</button>`;
  document.body.append(el);
  const button = el.querySelector('button');
  // Any click (even with the mouse still captured) or Enter / Space / E carries on. Listened for first, so nothing else eats it.
  let shownAt = 0;
  const ready = () => shown && performance.now() - shownAt > 400; // not the very click or key that was going on as it appeared
  window.addEventListener('pointerdown', (e) => { if (ready()) { e.preventDefault(); e.stopImmediatePropagation(); respawn(); } }, true);
  window.addEventListener('keydown', (e) => { if (ready() && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE')) { e.preventDefault(); e.stopImmediatePropagation(); respawn(); } }, true);

  let shown = false;
  function respawn() {
    if (!shown) return;
    shown = false;
    el.style.display = 'none';
    try { onRespawn(); } catch (err) { console.warn('respawn', err); }
  }
  return {
    get shown() { return shown; },
    show() {
      shown = true; shownAt = performance.now();
      el.style.display = 'flex';
      el.style.opacity = '0';
      requestAnimationFrame(() => { el.style.opacity = '1'; });
      document.exitPointerLock();
    },
  };
}
