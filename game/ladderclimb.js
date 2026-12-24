// Climbing the igloo ladder between the surface and the caves: a short climb, a fade to black while the
// other world is switched in (and its shaders get ready), then the rest of the climb and stepping off.
import * as THREE from 'three';
import { compileScene } from './gfx.js';
import { playStep } from './sound.js';
import { CAVE_FLOOR } from './underground.js';

const EYE = 1.7, RUNG = 0.42, CLIMB = 2.2;
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const angLerp = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

export function createLadderClimb(camera, underground, swap) {
  const fade = document.createElement('div');
  fade.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:4';
  document.body.append(fade);
  const d = underground.ladderDir;
  const ladderYaw = Math.atan2(-d.x, -d.z);
  let anim = null;

  // Feet height along a climb, moving one rung at a time like hand-over-hand climbing.
  const rungs = (from, to, u) => {
    const n = Math.abs(to - from) / RUNG, s = u * n, k = Math.floor(s);
    return from + Math.sign(to - from) * Math.min(n, k + smooth((s - k) * 1.4)) * RUNG;
  };

  return {
    get active() { return !!anim; },
    get waiting() { return !!anim && anim.phase === 1 && !anim.ready; }, // black screen while shaders are made
    start(dir) {
      const p = camera.position;
      const startFeet = p.y - EYE;
      anim = {
        dir, phase: 0, t: 0, ready: false, rungAt: 0,
        x0: p.x, z0: p.z, yaw0: camera.rotation.y, pitch0: camera.rotation.x,
        f0: dir === 'down' ? Math.min(startFeet, 0.3) : startFeet,
      };
    },
    update(dt, renderer, scene) {
      const a = anim, p = camera.position, spot = underground.climbSpot;
      a.t += dt;
      const down = a.dir === 'down';
      const lookPitch = down ? -0.45 : 0.4;
      if (a.phase === 0) { // first part of the climb, fading out
        const u = Math.min(1, a.t / 1.4), g = smooth(u / 0.3);
        p.x = THREE.MathUtils.lerp(a.x0, spot.x, g); p.z = THREE.MathUtils.lerp(a.z0, spot.z, g);
        camera.rotation.y = angLerp(a.yaw0, ladderYaw, g);
        camera.rotation.x = THREE.MathUtils.lerp(a.pitch0, lookPitch, g);
        p.y = rungs(a.f0, a.f0 + (down ? -CLIMB : CLIMB), u) + EYE;
        fade.style.opacity = smooth((u - 0.45) / 0.55);
        if (u >= 1) {
          a.phase = 1; a.t = 0;
          swap(down ? 'below' : 'surface');
          p.y = (down ? CAVE_FLOOR + CLIMB : -CLIMB + 0.3) + EYE;
          // Let the newly shown world get its shaders ready while the screen is black.
          const done = () => { a.ready = true; };
          setTimeout(done, 3000);
          compileScene(renderer, scene, camera).catch(() => {}).finally(done);
        }
      } else if (a.phase === 1) { // rest of the climb, fading back in
        if (!a.ready) { a.t = 0; return; }
        const u = Math.min(1, a.t / 1.3);
        const from = down ? CAVE_FLOOR + CLIMB : -CLIMB + 0.3, to = down ? CAVE_FLOOR : 0.3;
        p.x = spot.x; p.z = spot.z;
        camera.rotation.y = ladderYaw; camera.rotation.x = lookPitch;
        p.y = rungs(from, to, u) + EYE;
        fade.style.opacity = 1 - smooth(u / 0.6);
        if (u >= 1) { a.phase = 2; a.t = 0; }
      } else { // step off and turn around
        const u = Math.min(1, a.t / 0.7), g = smooth(u), exit = down ? underground.bottomExit : underground.topExit;
        p.x = THREE.MathUtils.lerp(spot.x, exit.x, g); p.z = THREE.MathUtils.lerp(spot.z, exit.z, g);
        p.y = (down ? CAVE_FLOOR : 0.3 - 0.3 * g + Math.sin(g * Math.PI) * 0.15) + EYE;
        camera.rotation.y = angLerp(ladderYaw, ladderYaw + Math.PI, g);
        camera.rotation.x = THREE.MathUtils.lerp(lookPitch, 0, g);
        fade.style.opacity = 0;
        if (u >= 1) { anim = null; playStep(0.8); return; }
      }
      // A soft creak of snow and stick on every rung.
      if (a.phase < 2 && fade.style.opacity < 0.95) {
        a.rungAt -= dt;
        if (a.rungAt <= 0) { a.rungAt = 0.36; playStep(0.45); }
      }
    },
  };
}
