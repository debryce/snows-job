import { struckFell } from './slow.js';
import * as THREE from 'three';

// Little cartoon numbers that pop off a mob when the player hits it. They are page text placed over the
// mob's spot in the world, so they cost no draw calls and work in every zone.
const LIFE = 0.95;
export function createDamageNumbers(camera) {
  const live = [], v = new THREE.Vector3();
  let running = false, last = 0;
  function tick(now) {
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    camera.updateMatrixWorld();
    for (let i = live.length - 1; i >= 0; i--) {
      const n = live[i];
      n.t += dt;
      if (n.t >= LIFE) { n.el.remove(); live.splice(i, 1); continue; }
      const k = n.t / LIFE;
      v.copy(n.pos); v.y += 0.6 * (1 - (1 - k) * (1 - k));
      v.project(camera);
      const seen = v.z > -1 && v.z < 1;
      n.el.style.display = seen ? 'block' : 'none';
      if (!seen) continue;
      const pop = n.t < 0.1 ? 0.4 + n.t * 9 : Math.max(1, 1.3 - (n.t - 0.1) * 3);
      const x = (v.x * 0.5 + 0.5) * innerWidth + n.side * k * 34, y = (0.5 - v.y * 0.5) * innerHeight;
      n.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${n.tilt}deg) scale(${pop})`;
      n.el.style.opacity = k < 0.65 ? 1 : (1 - k) / 0.35;
    }
    if (live.length) requestAnimationFrame(tick); else running = false;
  }
  return {
    critical: false, // whether the hit being dealt is a critical one (gold instead of white)
    lastHit: null, // where the latest number went: { x, z, height }
    // at: the mob's feet (bodyY: their real height, if what it drops lands lower); height: how far up its body the number starts.
    // blocked: it did nothing at all, so a big word pops up instead of a number ('small': a little one).
    show(at, damage, height = 1.35, blocked = false) {
      if (at?.killed) struckFell();
      if (!Number.isFinite(at?.x + at?.y + at?.z)) return;
      this.lastHit = { x: at.x, z: at.z, height };
      const side = Math.random() < 0.5 ? -1 : 1;
      const el = document.createElement('div');
      el.textContent = blocked ? 'BLOCKED!' : Math.round(damage).toLocaleString('en-US');
      el.style.cssText = `position:fixed;left:0;top:0;display:none;pointer-events:none;z-index:4;white-space:nowrap;
        font:900 ${blocked === 'small' ? 24 : blocked ? 44 : this.critical ? 38 : 30}px "Comic Sans MS","Trebuchet MS",sans-serif;color:${blocked ? '#7fdcff' : this.critical ? '#ffc928' : '#fff'};-webkit-text-stroke:6px #1c2633;paint-order:stroke fill`;
      document.body.append(el);
      // Beside the mob rather than over its face.
      const pos = new THREE.Vector3(side * (0.3 + Math.random() * 0.15), 0, 0).applyQuaternion(camera.quaternion);
      pos.x += at.x; pos.z += at.z; pos.y = (at.bodyY ?? at.y) + height + Math.random() * 0.15;
      live.push({ el, pos, side, tilt: side * (3 + Math.random() * 8), t: 0 });
      if (!running) { running = true; last = performance.now(); requestAnimationFrame(tick); }
    },
  };
}
