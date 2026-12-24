import * as THREE from 'three';
import { outlineHeld } from './hand.js';
import { bake } from './bake.js';
import { MAGIC } from './santamagic.js';
import { playGlassBreak, playMagicShot, playBlocked } from './sound.js';

// What decides when Santa can be hurt in his fight (santaboss.js): magic ornaments that float round the room and feed
// a bubble round him until they are all smashed, and the stars that circle his head while he's worn out and wide open.
const COLORS = [0xd3212c, 0x2f8a4a, 0x2f62b8, 0xf2c443, 0x8a3fb0], HP = 130, R = 0.55;

export function createSantaShield(room, magic) {
  const g = new THREE.Group(); g.name = 'santaShield'; g.userData.noMap = true; g.visible = false; room.add(g);
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.3, ...o });
  const gold = std(0xe0ac35, { metalness: 0.5 }), white = std(0xfff6e8);
  const see = (color, opacity, o = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, ...o });
  const beamGeo = new THREE.CylinderGeometry(0.05, 0.05, 1, 6, 1, true), up = new THREE.Vector3(0, 1, 0);
  const plain = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.userData.noInk = m.userData.noMap = true; m.frustumCulled = false; return m; };
  const ornaments = COLORS.map((c, i) => {
    const o = new THREE.Group(), shell = std(c, { emissive: c, emissiveIntensity: 0.25 });
    const add = (geo, m, y = 0, rx = 0) => { const k = new THREE.Mesh(geo, m); k.position.y = y; k.rotation.x = rx; o.add(k); };
    // A slightly lopsided glass ball with a zigzag painted round its middle, two stripes, a crimped cap and a hook.
    add(new THREE.SphereGeometry(R, 24, 16).scale(1, 0.94 + i * 0.03, 1.03), shell);
    const zig = new THREE.TorusGeometry(R * 1.0, 0.045, 6, 48).rotateX(Math.PI / 2), at = zig.attributes.position;
    for (let k = 0; k < at.count; k++) at.setY(k, at.getY(k) + Math.asin(Math.sin(Math.atan2(at.getZ(k), at.getX(k)) * 8)) * 0.055);
    zig.computeVertexNormals(); add(zig, white);
    for (const s of [-1, 1]) add(new THREE.TorusGeometry(R * 0.86, 0.03, 6, 32), gold, s * R * 0.52, Math.PI / 2 + 0.04 * s);
    add(new THREE.CylinderGeometry(0.15, 0.18, 0.16, 12), gold, R + 0.03);
    add(new THREE.TorusGeometry(0.09, 0.025, 6, 14), gold, R + 0.18);
    outlineHeld(o, 0.025); bake(o); o.traverse((k) => { k.userData.noInk = true; });
    const beam = plain(beamGeo, see(c, 0.5));
    o.visible = beam.visible = false; g.add(o, beam);
    return { o, beam, shell, on: false, hp: HP, x: 0, z: 0, flash: 0, wait: 0, grow: 1 };
  });
  const bubble = plain(new THREE.SphereGeometry(1, 28, 18), see(0x8fdcff, 0.2)); g.add(bubble);
  const rim = plain(new THREE.SphereGeometry(1.03, 28, 18), see(0xd9f5ff, 0.35, { side: THREE.BackSide })); g.add(rim);
  // The whirl of his last change: two barrels of slanting snow streaks turning against each other. Weapons that are
  // thrown or shot bounce off it. Every block lights the whole shell up and sends a snowball flying back.
  const streaks = document.createElement('canvas'); streaks.width = 512; streaks.height = 256;
  {
    const c = streaks.getContext('2d'); c.lineCap = 'round';
    for (let i = 0; i < 34; i++) {
      const x0 = Math.random() * 512, y0 = 14 + Math.random() * 205, len = 90 + Math.random() * 190, w = 3 + Math.random() * 9;
      for (const [grow, color] of [[5, 'rgba(38,96,140,0.75)'], [0, i % 3 ? '#ffffff' : '#a5e4ff']]) {
        c.strokeStyle = color; c.lineWidth = w + grow;
        for (const s of [-512, 0, 512]) { c.beginPath(); c.moveTo(x0 + s, y0); c.quadraticCurveTo(x0 + s + len * 0.5, y0 + 4, x0 + s + len, y0 + 24); c.stroke(); }
      }
    }
  }
  const barrel = new THREE.LatheGeometry([[0.62, -1], [0.88, -0.6], [1, -0.1], [0.96, 0.4], [0.72, 0.85], [0.5, 1]].map(([a, b]) => new THREE.Vector2(a, b)), 32);
  const whirls = [1, -1].map((way) => {
    const map = new THREE.CanvasTexture(streaks); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping; map.repeat.x = way * 2;
    const m = plain(barrel, see(0xffffff, 0.5, { map, side: THREE.DoubleSide })); m.visible = false; g.add(m); return { m, way };
  });
  const ballGeo = new THREE.IcosahedronGeometry(0.17, 1), ballMat = new THREE.MeshBasicMaterial({ color: 0xf4fbff }), ballInk = new THREE.MeshBasicMaterial({ color: 0x17120f, side: THREE.BackSide });
  const bounced = Array.from({ length: 6 }, () => {
    const m = plain(ballGeo, ballMat), ink = plain(ballGeo, ballInk); ink.scale.setScalar(1.25); m.add(ink); m.visible = false; g.add(m);
    return { m, v: new THREE.Vector3(), t: 0 };
  });
  let flare = 0, reach = 3, nextBall = 0;
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.1 : 0.23; starShape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const starGeo = new THREE.ShapeGeometry(starShape), starMat = new THREE.MeshBasicMaterial({ color: 0xffd84a, side: THREE.DoubleSide }), inkMat = new THREE.MeshBasicMaterial({ color: 0x17120f, side: THREE.BackSide });
  const stars = Array.from({ length: 5 }, () => {
    const s = new THREE.Group(), b = plain(starGeo, inkMat); b.material = inkMat.clone(); b.material.side = THREE.DoubleSide; b.scale.setScalar(1.35); b.position.z = -0.012;
    s.add(plain(starGeo, starMat), b); s.visible = false; g.add(s); return s;
  });
  const v = new THREE.Vector3(), to = new THREE.Vector3();
  let clock = 0;
  const left = () => ornaments.reduce((n, k) => n + k.on, 0);
  // wait: seconds until it appears and swells up to its full size; null: it's simply there.
  const place = (k, s, wait) => { k.wait = wait ?? 0; k.grow = wait === null ? 1 : 0; k.on = true; k.hp = HP; k.x = s.x; k.z = s.z; k.flash = 0; k.o.visible = k.beam.visible = k.grow === 1; k.o.scale.setScalar(Math.max(0.01, k.grow)); k.o.position.set(s.x, 1.5, s.z); };
  const out = () => ornaments.some((k) => k.on && k.wait <= 0); // the first has appeared
  return {
    get up() { return left() > 0; },
    get left() { return left(); },
    get out() { return out(); },
    // delay: seconds until the first one appears, the others following one by one. Null: all there at once (a loaded fight).
    raise(spots, delay = null) { spots.slice(0, ornaments.length).forEach((s, i) => place(ornaments[i], s, delay === null ? null : delay + i * 0.5)); },
    clear() { for (const k of ornaments) k.on = k.o.visible = k.beam.visible = false; for (const s of stars) s.visible = false; for (const b of bounced) b.m.visible = false; for (const w of whirls) w.m.visible = false; flare = 0; g.visible = false; },
    save: () => ornaments.filter((k) => k.on).map((k) => ({ x: +k.x.toFixed(2), z: +k.z.toFixed(2) })),
    // The nearest ornament along the ray: { t, k } or null.
    aim(ray, maxT) {
      let best = null;
      for (const k of ornaments) {
        if (!k.on || k.grow < 0.5 || ray.distanceSqToPoint(k.o.position) > (R + 0.2) ** 2) continue;
        const t = Math.max(0, v.copy(k.o.position).sub(ray.origin).dot(ray.direction) - R);
        if (t <= maxT && (!best || t < best.t)) best = { t, k };
      }
      return best;
    },
    strike({ k }, damage) {
      k.hp -= damage; k.flash = 0.15;
      const p = k.o.position;
      magic.puff(p.x, p.y, p.z, 5, MAGIC.gold, 2.5, 0.09);
      if (k.hp <= 0) { k.on = k.o.visible = k.beam.visible = false; magic.puff(p.x, p.y, p.z, 16, MAGIC.gold, 5, 0.14); playGlassBreak(); if (!left()) playMagicShot({ x: p.x, y: 1, z: p.z }, 0.6); }
      return { x: p.x, y: p.y - 1, z: p.z, killed: false, dealt: damage };
    },
    // Something hit him from `from` and did nothing: the shell flares, clangs and throws it back. shot: it was thrown or shot.
    block(from, body, shot) {
      flare = 1; to.copy(from).sub(body).setY(0); if (to.lengthSq() < 0.01) to.set(0, 0, 1); to.normalize();
      const gap = Math.max(0.5, Math.min(reach, Math.hypot(from.x - body.x, from.z - body.z) - 0.4)), px = body.x + to.x * gap, pz = body.z + to.z * gap;
      magic.puff(px, from.y, pz, 12, MAGIC.frost, 5, 0.15); magic.puff(px, from.y, pz, 8, MAGIC.snow, 3.5, 0.12);
      playBlocked({ x: px, z: pz });
      if (!shot) return;
      const b = bounced[nextBall++ % bounced.length], turn = (Math.random() - 0.5) * 1.6, c = Math.cos(turn), s = Math.sin(turn);
      b.t = 1.1; b.m.visible = true; b.m.position.set(px, from.y, pz); b.v.set((to.x * c + to.z * s) * 7, 4.5, (to.z * c - to.x * s) * 7);
    },
    // stormy: the snow whirls round him. body: his middle; size: how big the bubble is; open: he's worn out; crown: how high the stars circle.
    update(dt, body, size, open, crown, shown, stormy) {
      clock += dt; const on = left() > 0; g.visible = true; reach = size * (out() ? 1 : 0.8);
      flare = Math.max(0, flare - dt * 2.6);
      for (const { m, way } of whirls) {
        m.visible = stormy && shown && !out(); if (!m.visible) continue;
        const s = size * (way > 0 ? 0.74 : 0.82) * (1 + flare * 0.12);
        m.position.copy(body); m.scale.set(s, size * 0.98 * (1 + flare * 0.06), s); m.rotation.y = clock * way * (way > 0 ? 4.2 : 2.6);
        m.material.opacity = 0.42 + flare * 0.55; m.material.color.setRGB(1 + flare, 1 + flare, 1 + flare);
      }
      for (const b of bounced) {
        if (!b.m.visible) continue;
        b.t -= dt; b.v.y -= 14 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += dt * 9;
        if (b.t <= 0 || b.m.position.y < 0.15) { b.m.visible = false; magic.puff(b.m.position.x, Math.max(0.15, b.m.position.y), b.m.position.z, 5, MAGIC.snow, 2, 0.1); }
      }
      bubble.visible = rim.visible = out() && shown;
      if (bubble.visible) { const s = size * (1 + Math.sin(clock * 4) * 0.02 + flare * 0.08); bubble.material.opacity = 0.24 + flare * 0.5; rim.material.opacity = 0.4 + flare * 0.5; bubble.position.copy(body); rim.position.copy(body); bubble.scale.setScalar(s); rim.scale.setScalar(s); }
      ornaments.forEach((k, i) => {
        if (!k.on) return;
        if (k.wait > 0) {
          if ((k.wait -= dt) > 0) return;
          magic.puff(k.x, 1.5, k.z, 14, MAGIC.gold, 3.5, 0.12); playMagicShot({ x: k.x, y: 1.5, z: k.z }, 1.3 + i * 0.12);
        }
        if (k.grow < 1) { // swells up with a little overshoot
          k.grow = Math.min(1, k.grow + dt / 0.6); const u = k.grow - 1;
          k.o.visible = true; k.o.scale.setScalar(Math.max(0.01, 1 + 2.7 * u ** 3 + 1.7 * u ** 2));
        }
        k.flash = Math.max(0, k.flash - dt); k.shell.emissiveIntensity = k.flash > 0 ? 1.4 : 0.25 + 0.15 * Math.sin(clock * 5 + i);
        k.o.position.y = 1.5 + Math.sin(clock * 1.8 + i * 2) * 0.18; k.o.rotation.set(Math.sin(clock * 2 + i) * 0.12, clock * 0.9 + i, Math.cos(clock * 1.7 + i) * 0.12);
        k.beam.visible = shown && k.grow >= 1; if (!k.beam.visible) return;
        to.copy(body).sub(k.o.position); const d = to.length() || 1;
        k.beam.position.copy(k.o.position).addScaledVector(to, 0.5); k.beam.quaternion.setFromUnitVectors(up, to.divideScalar(d)); k.beam.scale.set(1 + Math.sin(clock * 12 + i) * 0.4, d, 1 + Math.sin(clock * 12 + i) * 0.4);
      });
      stars.forEach((s, i) => {
        s.visible = open; if (!open) return;
        const a = clock * 3 + i / stars.length * Math.PI * 2;
        s.position.set(body.x + Math.cos(a) * 1.35, crown + Math.sin(clock * 5 + i) * 0.1, body.z + Math.sin(a) * 1.35); s.rotation.y = -a + Math.PI / 2;
      });
    },
  };
}
