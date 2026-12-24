// Test a projectile's whole movement step against the same solid geometry that
// keeps the player out of buildings. Sampling the segment prevents fast shots
// from skipping through thin walls between frames.
export function sweptWorldHit(from, to, radius, pushOut, probe) {
  if (typeof pushOut !== 'function') return false;
  const distance = from.distanceTo(to);
  const steps = Math.max(1, Math.ceil(distance / Math.max(0.08, radius)));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    probe.lerpVectors(from, to, t);
    const x = probe.x, y = probe.y, z = probe.z;
    pushOut(probe, radius, probe.y - radius);
    if (Math.hypot(probe.x - x, probe.y - y, probe.z - z) > 0.001) return true;
  }
  return false;
}

// Can a shot get from `from` to `to` without a wall in the way? `wallAt(x, y, z)` is an optional finer test.
export function clearShot(from, to, radius, pushOut, probe, wallAt) {
  if (sweptWorldHit(from, to, radius, pushOut, probe)) return false;
  if (wallAt) {
    const n = Math.ceil(from.distanceTo(to) / 0.4);
    for (let i = 1; i < n; i++) { probe.lerpVectors(from, to, i / n); if (wallAt(probe.x, probe.y, probe.z)) return false; }
  }
  return true;
}
