import * as THREE from 'three';
import { buildPlayer } from './npcs.js';
import { createWardrobe } from './clothes.js';
import { playWhoosh } from './sound.js';

// Riding Santa's sleigh: the player's own snowman hops up onto the bench, the sleigh lifts off on its own,
// then the player gets the controls. Seen in third person from behind; Space dashes forward.
// Built the first time the player climbs in.
const HOP = 1.1, LIFT_TO = 14, LIFT_MAX = 5;

export function createSledRider(scene, santa, wornName) {
  let me = null, dress = null, phase = 'off', t = 0, dashT = 0, dashK = 0, dashCd = 0, spaceWas = false, kick = 0;
  const from = new THREE.Vector3(), to = new THREE.Vector3(), dir = new THREE.Vector3(), off = new THREE.Vector3();
  function build() {
    if (me) return;
    me = buildPlayer(); dress = createWardrobe(me);
    me.root.name = 'Player on sleigh'; me.root.userData.anyZone = true; me.root.visible = false;
  }
  // Jebediah's carrot (his nose, no leafy top) in the snowman's right hand, held up for the ride.
  let carrot = null, drips = null, meltK = 0;
  function buildCarrot() {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128;
    const g = c.getContext('2d'); g.fillStyle = '#f07a24'; g.fillRect(0, 0, 64, 128);
    g.strokeStyle = '#c4581a'; g.lineWidth = 4;
    for (let i = 0; i < 9; i++) { const y = 10 + i * 13; g.beginPath(); g.moveTo((i * 23) % 40, y); g.lineTo((i * 23) % 40 + 18, y + 3); g.stroke(); }
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.ConeGeometry(0.06, 0.42, 12, 4);
    const pos = geo.attributes.position; // a little crooked, like a real carrot
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); pos.setX(i, pos.getX(i) + Math.sin(y * 9) * 0.008); pos.setZ(i, pos.getZ(i) * (1 + Math.sin(y * 23 + pos.getX(i) * 40) * 0.08)); }
    geo.computeVertexNormals();
    const grp = new THREE.Group(); grp.name = "Jebediah's carrot";
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, map, roughness: 0.75 }));
    const ink = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.BackSide })); ink.scale.setScalar(1.12);
    grp.add(m, ink);
    m.rotation.z = ink.rotation.z = -Math.PI / 2; // tip out past the twig fingers
    return grp;
  }
  function holdCarrot() {
    const sh = me.shoulders.find((o) => o.rotation.y === 0) ?? me.shoulders[0];
    if (!sh) return;
    const el = sh.children.find((o) => o.isGroup);
    if (!carrot) carrot = buildCarrot();
    (el ?? sh).add(carrot);
    carrot.position.set(el ? 0.34 : 0.6, 0.02, 0);
    sh.rotation.z = 1.0; // arm raised so the carrot shows over the side of the sleigh
  }
  function buildDrips() {
    drips = new THREE.Group(); drips.name = 'Melt drips';
    const dm = new THREE.MeshStandardMaterial({ color: 0xbfe6ff, roughness: 0.1, transparent: true, opacity: 0.8 });
    const dg = new THREE.SphereGeometry(0.045, 8, 6); dg.scale(1, 1.6, 1);
    for (let i = 0; i < 10; i++) {
      const d = new THREE.Mesh(dg, dm); d.userData.noInk = true;
      const a = i / 10 * Math.PI * 2;
      d.userData.a = a; d.userData.t = Math.random(); d.userData.sp = 0.25 + Math.random() * 0.3;
      drips.add(d);
    }
    me.root.add(drips);
  }
  function wear() { for (const slot of ['hat', 'scarf', 'coat', 'mitts']) dress(slot, wornName(slot)); }
  return {
    get phase() { return phase; },
    get flying() { return phase === 'fly'; },
    // feet: where the player stood. instant: straight to flying (after a reload).
    start(feet, instant = false) {
      build(); wear(); me.root.visible = true; dashT = dashCd = dashK = 0; kick = 0; holdCarrot(); this.melt(0);
      if (instant) { santa.seatRider(me.root); phase = 'fly'; t = 1; return; }
      scene.add(me.root); me.root.position.copy(feet); from.copy(feet);
      phase = 'hop'; t = 0;
    },
    stop() { phase = 'off'; if (me) { me.root.visible = false; me.root.removeFromParent(); } },
    // Returns what the sleigh should do this frame: { f, r, u, dash } or null while the player drives.
    step(dt, camera, keys) {
      t += dt; dashCd = Math.max(0, dashCd - dt); dashT = Math.max(0, dashT - dt);
      const space = keys.has('KeyE'); // E boosts
      if (phase === 'hop') {
        // A run-up hop in an arc over the side and down onto the bench.
        const k = Math.min(1, t / HOP), e = k * k * (3 - 2 * k);
        santa.seatWorld(to);
        me.root.position.lerpVectors(from, to, e); me.root.position.y += Math.sin(k * Math.PI) * 1.6;
        me.root.rotation.set(-Math.sin(k * Math.PI) * 0.3, santa.yaw + Math.PI + (1 - e) * 1.2, 0);
        if (k >= 1) { santa.seatRider(me.root); phase = 'lift'; t = 0; }
        this.aim(camera, dt, 0.12);
        return { f: 0, r: 0, u: 0, dash: 0 };
      }
      if (phase === 'lift') {
        // Straight up on its own, the team galloping on the air.
        this.aim(camera, dt, -0.15);
        if (santa.altitude > LIFT_TO || t > LIFT_MAX) { phase = 'fly'; t = 0; kick = 1.2; return { f: 1, r: 0, u: 0, dash: 0, gave: true }; }
        return { f: 0.15, r: 0, u: 1, dash: 0 };
      }
      // Flying: E (pressed) dashes forward for a moment.
      if (space && !spaceWas && dashCd <= 0) { dashT = 0.7; dashCd = 1.4; playWhoosh(0.9); }
      spaceWas = space;
      kick = Math.max(0, kick - dt);
      // A smooth 0..1 boost amount: quick to build, eases off afterwards, so nothing snaps.
      dashK += ((dashT > 0 ? 1 : 0) - dashK) * Math.min(1, dt * (dashT > 0 ? 7 : 3));
      me.root.rotation.x = dashK * 0.15; // leans back as it shoots off
      return null;
    },
    // 0 = whole, 1 = a puddle of snow: squashes down and spreads, with drips running off.
    melt(k, dt = 0) {
      if (!me) return;
      meltK = Math.max(0, Math.min(1, k));
      me.root.scale.set(1 + meltK * 0.35, 1 - meltK * 0.6, 1 + meltK * 0.35);
      if (meltK <= 0) { if (drips) drips.visible = false; return; }
      if (!drips) buildDrips();
      drips.visible = true;
      for (const d of drips.children) {
        d.userData.t += dt * d.userData.sp * (0.6 + meltK);
        if (d.userData.t > 1) { d.userData.t = 0; d.userData.a += 1.7; }
        const t = d.userData.t, y = 1.7 * (1 - t) + 0.1, r = 0.3 + 0.28 * Math.sin(Math.min(1, t) * Math.PI * 0.8 + 0.3);
        d.position.set(Math.cos(d.userData.a) * r, y, Math.sin(d.userData.a) * r);
        d.scale.setScalar(0.6 + meltK * 0.8);
      }
    },
    get meltLevel() { return meltK; },
    get model() { return me; },
    get carrot() { return carrot; },
    get dashing() { return dashT > 0; },
    get dashAmount() { return phase === 'fly' ? dashK : 0; },
    get kick() { return kick > 0; }, // just got the controls: it starts forward on its own
    // Turn the view to look along the sleigh from behind (cutscene parts).
    aim(camera, dt, pitch) {
      const k = 1 - Math.exp(-dt * 3);
      camera.rotation.y += Math.atan2(Math.sin(santa.yaw - camera.rotation.y), Math.cos(santa.yaw - camera.rotation.y)) * k;
      camera.rotation.x += (pitch - camera.rotation.x) * k;
    },
    // Draw from behind and above the sleigh instead of from the seat, then put the camera back.
    view(camera, draw) {
      camera.getWorldDirection(dir);
      const dk = phase === 'fly' ? dashK : 0, back = phase === 'hop' ? 7 : 11 + dk * 2.5;
      off.copy(dir).multiplyScalar(-back); off.y += 3.2;
      const fov = camera.fov; camera.fov = fov + dk * 12; camera.updateProjectionMatrix();
      camera.position.add(off); camera.updateMatrixWorld();
      try { draw(); } finally { camera.position.sub(off); camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); }
    },
  };
}
