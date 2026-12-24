// Keeps the game smooth on slower graphics cards by drawing a little less sharply when, and only when, the card is what
// holds it up. On a card that keeps up nothing ever changes.
const STEPS = [1, 0.85, 0.7, 0.58], SLOW = 1000 / 48, LOOK = 90; // LOOK: frames measured before deciding anything
export function createSharpness(renderer, apply) {
  const full = Math.min(window.devicePixelRatio, 1.5); // very sharp screens cost a lot of fill for little gain
  let step = 0, n = 0, time = 0, work = 0, last = 0, before = 0, done = false;
  const set = (k) => { step = k; renderer.setPixelRatio(full * STEPS[k]); apply(); n = time = work = 0; };
  renderer.setPixelRatio(full);
  return {
    get step() { return step; },
    // Once a frame while playing: now, and how long the processor worked on this frame. playing: false starts over.
    frame(now, busy, playing) {
      const gap = now - last; last = now;
      if (done || !playing || gap > 250) { n = time = work = 0; return; }
      time += gap; work += busy;
      if (++n < LOOK) return;
      const each = time / n, used = work / n;
      n = time = work = 0;
      if (before) { // the last step has to have helped, or it was something else and goes back
        if (each > before * 0.93) { done = true; set(step - 1); return; }
        before = 0;
      }
      if (each > SLOW && used < each * 0.6 && step < STEPS.length - 1) { before = each; set(step + 1); }
    },
  };
}
