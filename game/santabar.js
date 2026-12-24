// Santa's boss health bar at the top middle of the screen: a candy-cane bar that fills up as the fight starts, with a
// pale strip that shows how much the last hits took, and marks where he gets angrier.
let el = null, note, fill, chip, name, shown = false, want = 1, at = 0, chipAt = 0, shake = 0, nope = 0, fade = 0;
function build() {
  el = document.createElement('div');
  el.style.cssText = `position:fixed;left:50%;top:16px;width:min(560px,46vw);transform:translateX(-50%);display:none;pointer-events:none;
    z-index:6;text-align:center;user-select:none`;
  el.innerHTML = `
    <div class="nm" style="color:#fff;font:900 32px 'Trebuchet MS',sans-serif;letter-spacing:10px;text-indent:10px;line-height:1;
      -webkit-text-stroke:7px #17120f;paint-order:stroke fill;margin-bottom:5px">SANTA</div>
    <div style="position:relative;height:11px;border:3px solid #17120f;border-radius:8px;background:#3a1418;overflow:hidden;box-shadow:0 0 0 2px #f2c443,0 5px 14px rgba(0,0,0,.45)">
      <div class="ch" style="position:absolute;inset:0;background:#ffe9b0;transform-origin:left"></div>
      <div class="fl" style="position:absolute;inset:0;background:linear-gradient(rgba(255,255,255,.4),transparent 45%,rgba(0,0,0,.22)),repeating-linear-gradient(115deg,#d3212c 0 18px,#f7efe6 18px 27px)"></div>
      <i style="position:absolute;left:60%;top:0;bottom:0;width:3px;background:#17120f"></i>
      <i style="position:absolute;left:25%;top:0;bottom:0;width:3px;background:#17120f"></i>
    </div>
    <div class="nt" style="color:#bfeaff;font:900 17px 'Trebuchet MS',sans-serif;-webkit-text-stroke:5px #17120f;paint-order:stroke fill;margin-top:9px;transform-origin:top"></div>`;
  document.body.append(el);
  fill = el.querySelector('.fl'); chip = el.querySelector('.ch'); name = el.querySelector('.nm'); note = el.querySelector('.nt');
}
export const santaBar = {
  get shown() { return shown; },
  // k: his health 0..1; full: show it straight away instead of filling up.
  show(k, full) { if (!el) build(); shown = true; fade = shake = nope = 0; want = k; at = chipAt = full ? k : 0; el.style.display = 'block'; },
  hide() { if (!shown) return; shown = false; el.style.display = 'none'; },
  hit() { shake = 0.3; },
  block() { nope = 1; }, // a hit did nothing: the line that says why jumps out
  // phase 1..3; over: he's beaten, so it fades away. text: a line under the bar; blue while he's shielded.
  update(dt, k, phase, over, text = '', shielded = false) {
    if (!shown) return;
    if (note.textContent !== text) { note.textContent = text; fill.style.filter = shielded ? 'hue-rotate(200deg) saturate(.6)' : ''; }
    want = k;
    at = want > at ? Math.min(want, at + dt * 0.4) : Math.max(want, at - dt * 4);
    chipAt = at > chipAt ? at : Math.max(at, chipAt - dt * 0.22);
    shake = Math.max(0, shake - dt); nope = Math.max(0, nope - dt * 1.4);
    note.style.transform = `scale(${1 + nope * 0.55})`; note.style.color = nope > 0 ? '#ffe04a' : '#bfeaff';
    if (over && (fade += dt) > 2.6) { this.hide(); return; }
    fill.style.clipPath = `inset(0 ${(1 - at) * 100}% 0 0)`;
    chip.style.transform = `scaleX(${chipAt})`;
    name.style.color = ['#fff', '#fff', '#ffd27a', '#ff7a66'][phase];
    el.style.opacity = over ? Math.min(1, (2.6 - fade) / 0.9) : 1;
    const j = shake * 22;
    el.style.transform = `translate(calc(-50% + ${(Math.random() - 0.5) * j}px),${(Math.random() - 0.5) * j}px)`;
  },
};
