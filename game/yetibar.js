// The Yeti's boss health bar at the top middle of the screen, there while he is angry about his pulled tooth and the player is near him: an icy
// bar with a pale strip that shows how much the last hits took. It empties and fades away when he is beaten.
const NEAR = 45, FAR = 55; // metres: comes up within the first, goes away past the second
let el = null, fill, chip, shown = false, at = 1, chipAt = 1, fade = 0, shake = 0, drawn = '';
function build() {
  el = document.createElement('div');
  el.style.cssText = `position:fixed;left:50%;top:16px;width:min(560px,46vw);transform:translateX(-50%);display:none;pointer-events:none;
    z-index:4;text-align:center;user-select:none`;
  el.innerHTML = `
    <div style="color:#fff;font:900 32px 'Trebuchet MS',sans-serif;letter-spacing:10px;text-indent:10px;line-height:1;
      -webkit-text-stroke:7px #17120f;paint-order:stroke fill;margin-bottom:5px">YETI</div>
    <div style="position:relative;height:11px;border:3px solid #17120f;border-radius:8px;background:#14283a;overflow:hidden;box-shadow:0 0 0 2px #aed8f2,0 5px 14px rgba(0,0,0,.45)">
      <div class="ch" style="position:absolute;inset:0;background:#ffe9b0;transform-origin:left"></div>
      <div class="fl" style="position:absolute;inset:0;background:linear-gradient(rgba(255,255,255,.45),transparent 45%,rgba(0,0,0,.22)),repeating-linear-gradient(115deg,#4aa9e0 0 18px,#8fd3f5 18px 27px)"></div>
    </div>`;
  document.body.append(el);
  fill = el.querySelector('.fl'); chip = el.querySelector('.ch');
}
function hide() { if (shown) { shown = false; el.style.display = 'none'; } }
export const yetiBar = {
  hide,
  // k: his health 0..1; angry: he is after the player, and his tooth is out; dead: beaten; dist: how far away he is.
  update(dt, k, angry, dead, dist) {
    if (!shown) {
      if (!angry || dead || dist > NEAR) return;
      if (!el) build();
      shown = true; fade = shake = 0; at = chipAt = k; drawn = ''; el.style.display = 'block';
    }
    if (dead) { k = 0; fade += dt; } else if (!angry || dist > FAR) { hide(); return; }
    if (fade > 2.6) { hide(); return; }
    if (k < at - 0.001 && shake <= 0 && at - k > 0.01) shake = 0.25;
    at = k > at ? k : Math.max(k, at - dt * 4);
    chipAt = Math.max(at, chipAt - dt * 0.22);
    shake = Math.max(0, shake - dt);
    const j = shake * 22, now = [at, chipAt, fade, j].join();
    if (now === drawn) return;
    drawn = now;
    fill.style.clipPath = `inset(0 ${(1 - at) * 100}% 0 0)`;
    chip.style.transform = `scaleX(${chipAt})`;
    el.style.opacity = Math.min(1, (2.6 - fade) / 0.9);
    el.style.transform = `translate(calc(-50% + ${(Math.random() - 0.5) * j}px),${(Math.random() - 0.5) * j}px)`;
  },
};
