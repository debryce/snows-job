// A mob reeling from a hit: it slides back and slows to a stop, rocks away from the blow on a soft spring, and gets its
// feet going again gradually, so nothing jumps from one pose to the next. State lives on the mob as `m.reel`.
const SLIDE = 7; // how quickly the slide dies down; the distance is speed / SLIDE
const reelOf = (m) => (m.reel ||= { vx: 0, vz: 0, dx: 0, dz: 1, lean: 0, leanV: 0, go: 1 });

export function stagger(m, dir, distance = 0.6) {
  const r = reelOf(m), d = Math.hypot(dir.x, dir.z) || 1;
  r.dx = dir.x / d; r.dz = dir.z / d;
  r.vx = r.dx * distance * SLIDE; r.vz = r.dz * distance * SLIDE;
  r.leanV = Math.min(9, r.leanV + 9);
}
// Moves the reeling on. Returns how far to slide this frame (x, z), how leaned back it is (back, 0..1) and how much of
// its own running it can do (go, 0..1).
export function reelStep(m, dt, held = false) {
  const r = reelOf(m), left = Math.exp(-SLIDE * dt), s = (1 - left) / SLIDE;
  r.x = r.vx * s; r.z = r.vz * s;
  r.vx *= left; r.vz *= left;
  for (let t = Math.min(dt, 0.1); t > 0; t -= 0.01) { // small steps keep the spring steady at any frame rate
    const h = Math.min(t, 0.01);
    r.leanV += (-130 * r.lean - 14 * r.leanV) * h; r.lean += r.leanV * h;
  }
  r.go += ((held ? 0 : 1) - r.go) * (1 - Math.exp(-(held ? 18 : 7) * dt));
  r.back = Math.max(0, Math.min(1, r.lean / 0.4));
  return r;
}
// Tips the whole body away from the blow, whichever way it is facing.
export function applyLean(root, yaw, r, k = 1) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  root.rotation.order = 'YXZ';
  root.rotation.x += (r.dx * s + r.dz * c) * r.lean * k;
  root.rotation.z -= (r.dx * c - r.dz * s) * r.lean * k;
}
// While reeling, arms ease from where they were into their next pose instead of snapping (out of a swing, say).
// Call it last, once the frame's arm pose is set.
export function softArms(arms, r, dt) {
  const was = (r.arms ||= arms.map((a) => a.rotation.x)), k = r.go < 0.97 ? Math.min(1, dt * 16) : 1;
  arms.forEach((a, i) => { a.rotation.x = was[i] += (a.rotation.x - r.back * 0.6 - was[i]) * k; });
}
