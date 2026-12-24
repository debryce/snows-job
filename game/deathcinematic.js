import * as THREE from 'three';

// Dying, whatever did it: the player falls flat onto their back, lies there looking upward,
// and their eyes slowly close until everything is dark. Then `done` shows the death screen.
export function createDeathCinematic(scene, camera, eye, done) {
  let active = false, t = 0, floor = 0;
  const startRotation = new THREE.Euler(0, 0, 0, 'YXZ'), startPosition = new THREE.Vector3();

  // Eyelids: one closing down from the top, one up from the bottom, soft-edged.
  const lid = (top) => {
    const el = document.createElement('div');
    el.style.cssText = `position:fixed;left:0;right:0;${top ? 'top' : 'bottom'}:0;height:0;z-index:18;pointer-events:none;
      background:linear-gradient(${top ? '180deg' : '0deg'},#000 0%,#000 82%,rgba(0,0,0,0) 100%)`;
    document.body.append(el);
    return el;
  };
  const upper = lid(true), lower = lid(false);
  const dim = document.createElement('div');
  dim.style.cssText = 'position:fixed;inset:0;z-index:17;pointer-events:none;background:#000;opacity:0';
  document.body.append(dim);
  const setEyes = (shut) => { // 0 open, 1 closed
    upper.style.height = shut * 58 + 'vh';
    lower.style.height = shut * 58 + 'vh';
    dim.style.opacity = String(Math.min(1, shut * 1.1));
  };
  const PAUSE = 0, FALL = 0.7, LIE = 0.2, CLOSE = 0.8;

  function start(kind, at, attacker = null, groundY = null) {
    if (active) return;
    active = true; t = 0;
    startRotation.copy(camera.rotation);
    startPosition.copy(camera.position);
    floor = Number.isFinite(groundY) ? groundY : camera.position.y - eye;
  }

  function update(dt) {
    if (!active) return;
    t += Math.min(dt, 0.05);
    if (t < PAUSE) return; // a beat of standing there before the knees give
    const t0 = t; t -= PAUSE;
    try { step(); } finally { if (active) t = t0; }
  }
  function step() {
    // Knees give, then the body falls straight back and lands facing the sky.
    const f = THREE.MathUtils.clamp(t / FALL, 0, 1), fall = f * f;
    const bounce = t > FALL && t < FALL + 0.25 ? Math.sin((t - FALL) / 0.25 * Math.PI) * 0.04 : 0;
    camera.rotation.set(startRotation.x * (1 - f) + Math.PI / 2 * f, startRotation.y, 0);
    camera.position.y = floor + 0.28 + (startPosition.y - floor - 0.28) * (1 - fall) + bounce;
    camera.position.x = startPosition.x + Math.sin(startRotation.y) * 0.45 * fall;
    camera.position.z = startPosition.z + Math.cos(startRotation.y) * 0.45 * fall;
    // Lying still a moment, then the eyes droop shut with one heavy half-blink.
    const c = THREE.MathUtils.clamp((t - FALL - LIE) / CLOSE, 0, 1);
    const blink = c < 0.45 ? THREE.MathUtils.smoothstep(c, 0, 0.25) * 0.55 - THREE.MathUtils.smoothstep(c, 0.25, 0.45) * 0.25 : 0.3 + THREE.MathUtils.smoothstep(c, 0.45, 1) * 0.7;
    setEyes(blink);
    if (t >= FALL + LIE + CLOSE + 0.15) {
      active = false;
      camera.rotation.copy(startRotation); camera.position.copy(startPosition);
      done();
    }
  }

  // Everything stays dark under the death screen until the player wakes up.
  function wake() { setEyes(0); }
  function clear() { active = false; setEyes(0); }

  return { get active() { return active; },
    // Where the player stood before falling over (null when they aren't falling), for the save.
    get stood() { return active ? { p: startPosition, pitch: startRotation.x, yaw: startRotation.y } : null; }, start, update, clear, wake };
}
