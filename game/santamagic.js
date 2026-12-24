import * as THREE from 'three';
import { outlineHeld } from './hand.js';
import { bake } from './bake.js';
import { playBigThud } from './sound.js';

// Everything Santa throws around in his fight (santaboss.js): lumps of coal, the red circles that warn where something
// is about to land, shockwaves to jump over, falling presents and puffs of snow. All pooled, so nothing is built mid-fight.
const MAX_ORBS = 320, MAX_PUFFS = 140, TRAIL = 1;
export const MAGIC = { frost: 0x6fd2ff, red: 0xff4a3d, green: 0x4fdc6a, gold: 0xffc93a, snow: 0xffffff, soot: 0x4a4550 };

// solids: the room's boxes [x0, x1, z0, z1, top]; skip: the box round Santa himself.
export function createSantaMagic(room, solids, skip) {
  const g = new THREE.Group(); g.name = 'santaMagic'; g.userData.noMap = true; room.add(g);
  const col = new THREE.Color(), mx = new THREE.Matrix4();
  const basic = (o = {}) => new THREE.MeshBasicMaterial({ color: 0xffffff, ...o });
  const many = (geo, mat, n, tinted) => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.frustumCulled = false; m.userData.noInk = m.userData.outline = m.userData.noMap = true;
    if (tinted) for (let i = 0; i < n; i++) m.setColorAt(i, col.setHex(0xffffff));
    m.count = 0; g.add(m); return m;
  };
  // Damaging shots are craggy lumps of coal pitted with little holes, or sharp ice spikes.
  const coal = new THREE.IcosahedronGeometry(1, 3);
  {
    const cp = coal.attributes.position, n = new THREE.Vector3(), c = new THREE.Vector3(), cols = [];
    const pits = Array.from({ length: 9 }, (_, k) => {
      const yy = 1 - (k + 0.5) / 9 * 2, rr = Math.sqrt(1 - yy * yy), a = k * 2.4;
      return { d: new THREE.Vector3(Math.cos(a) * rr, yy, Math.sin(a) * rr), s: 0.2 + (k % 3) * 0.06 };
    });
    for (let i = 0; i < cp.count; i++) {
      n.fromBufferAttribute(cp, i).normalize();
      let r = 1 + Math.sin(n.x * 7.3 + n.y * 3.1) * 0.06 + Math.sin(n.z * 9.7 - n.x * 4.4) * 0.05, shade = 0.16;
      for (const q of pits) {
        const t = n.angleTo(q.d) / q.s;
        if (t < 1) { r -= 0.26 * (1 - t * t); shade = Math.min(shade, 0.03 + t * 0.1); }
        else if (t < 1.35) shade = Math.max(shade, 0.3); // a lighter rim round each hole
      }
      c.copy(n).multiplyScalar(r); cp.setXYZ(i, c.x * 0.95, c.y * 0.82, c.z * 0.92);
      cols.push(shade, shade * 0.96, shade * 0.92);
    }
    coal.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    coal.computeVertexNormals();
  }
  const body = many(coal, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), MAX_ORBS * TRAIL);
  const ink = many(coal, basic({ color: 0x090807, side: THREE.BackSide }), MAX_ORBS);
  const shine = many(new THREE.DodecahedronGeometry(1, 0), basic({ color: 0x77736c }), MAX_ORBS);
  // Ice spike: a long jagged crystal pointing along +y, with a paler core and a dark outline.
  const spikeGeo = new THREE.ConeGeometry(0.32, 2.6, 6, 3).translate(0, 0.5, 0);
  { const sp = spikeGeo.attributes.position; for (let i = 0; i < sp.count; i++) { const y = sp.getY(i); if (y > -0.75 && y < 1.7) { sp.setX(i, sp.getX(i) * (1 + (i % 3) * 0.12)); sp.setZ(i, sp.getZ(i) * (1 + (i % 2) * 0.15)); } } spikeGeo.computeVertexNormals(); }
  const ice = many(spikeGeo, new THREE.MeshLambertMaterial({ color: 0x9fdcff, emissive: 0x1d4a6a, flatShading: true, transparent: true, opacity: 0.8 }), MAX_ORBS);
  const iceInk = many(spikeGeo, basic({ color: 0x163a55, side: THREE.BackSide }), MAX_ORBS);
  const iceCore = many(spikeGeo, basic({ color: 0xf2fbff }), MAX_ORBS);
  const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), qq = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3();
  const putSpike = (m, i, o, r, k) => { dir.set(o.vx, o.vy, o.vz).normalize(); qq.setFromUnitVectors(up, dir); m.setMatrixAt(i, mx.compose(pos.set(o.x, o.y, o.z), qq, scl.set(r * k, r, r * k))); };
  const dust = many(new THREE.SphereGeometry(1, 7, 5), basic(), MAX_PUFFS, true);
  const put = (m, i, x, y, z, sx, sy = sx, sz = sx) => m.setMatrixAt(i, mx.makeScale(sx, sy, sz).setPosition(x, y, z));
  const orbs = [], puffs = [];

  // Warning circles: a ring, and a disc that grows to fill it just as the hit lands.
  // Those under a falling present also have a picture of one, so it's plain what is coming.
  const giftIcon = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'); x.lineWidth = 7; x.lineJoin = x.lineCap = 'round'; x.strokeStyle = '#17120f';
    const box = (color, ...r) => { x.fillStyle = color; x.beginPath(); x.rect(...r); x.fill(); x.stroke(); };
    box('#e0303a', 25, 57, 79, 53); box('#f0444c', 18, 40, 92, 21); box('#ffd23c', 55, 41, 18, 69);
    x.fillStyle = '#ffd23c';
    for (const s of [-1, 1]) { x.beginPath(); x.moveTo(64, 39); x.bezierCurveTo(64 + s * 12, 6, 64 + s * 48, 10, 64 + s * 34, 31); x.quadraticCurveTo(64 + s * 24, 41, 64, 39); x.fill(); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const iconGeo = new THREE.PlaneGeometry(1.25, 1.25).rotateX(-Math.PI / 2), iconMat = basic({ map: giftIcon, transparent: true, depthWrite: false });
  const marks = Array.from({ length: 48 }, () => {
    const o = new THREE.Group(); o.visible = false; g.add(o);
    const flat = (geo, opacity, color) => {
      const m = new THREE.Mesh(geo.rotateX(-Math.PI / 2), basic({ color, transparent: true, opacity, depthWrite: false }));
      m.userData.noInk = true; o.add(m); return m;
    };
    flat(new THREE.CircleGeometry(1, 36), 0.22, 0xff2a1c);
    const fill = flat(new THREE.CircleGeometry(1, 36), 0.4, 0xff4a2c); fill.position.y = 0.006;
    flat(new THREE.RingGeometry(0.93, 1.02, 40), 0.95, 0xfff0d0).position.y = 0.012;
    const icon = new THREE.Mesh(iconGeo, iconMat); icon.position.y = 0.02; icon.renderOrder = 1; icon.userData.noInk = true; o.add(icon);
    return { o, fill, icon, t: 0, T: 0 };
  });
  // Shockwaves: a low wall of frost racing outward, with a jagged top.
  const waveGeo = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true).translate(0, 0.5, 0);
  { const p = waveGeo.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.5) p.setY(i, i % 2 ? 1.1 : 0.6); }
  const waves = Array.from({ length: 4 }, () => {
    const m = new THREE.Mesh(waveGeo, basic({ color: 0xa9e6ff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    m.visible = false; m.userData.noInk = true; g.add(m); return { m, on: false };
  });
  // Presents that drop from the ceiling.
  const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...o });
  const ribbon = M(0xf2c443, { metalness: 0.4, roughness: 0.35 });
  const gifts = Array.from({ length: 40 }, (_, i) => [0xc92a2a, 0x2f8a4a, 0x2f62b8, 0x8a3fb0, 0xd9772b][i % 5]).map((c) => {
    const o = new THREE.Group(), wrap = M(c);
    const add = (geo, m, x, y, z, rz = 0) => { const k = new THREE.Mesh(geo, m); k.position.set(x, y, z); k.rotation.z = rz; o.add(k); };
    add(new THREE.BoxGeometry(1.1, 0.9, 1.1), wrap, 0, 0, 0); add(new THREE.BoxGeometry(1.2, 0.22, 1.2), wrap, 0, 0.46, 0);
    add(new THREE.BoxGeometry(0.2, 1.16, 1.23), ribbon, 0, 0.02, 0); add(new THREE.BoxGeometry(1.23, 1.16, 0.2), ribbon, 0, 0.02, 0);
    for (const s of [-1, 1]) add(new THREE.TorusGeometry(0.2, 0.06, 6, 14).scale(1.3, 0.8, 1), ribbon, s * 0.24, 0.74, 0, s * 0.5);
    outlineHeld(o, 0.035); bake(o); o.traverse((k) => { k.userData.noInk = true; });
    o.visible = false; g.add(o); return { o, t: 0, T: 0, x: 0, z: 0, burst: 0, spike: false };
  });

  const blocked = (x, y, z) => solids.some((b) => b !== skip && x > b[0] && x < b[1] && z > b[2] && z < b[3] && y < (b[4] ?? Infinity));
  function puff(x, y, z, n, color = MAGIC.snow, speed = 2.5, size = 0.16) {
    for (let i = 0; i < n; i++) {
      if (puffs.length >= MAX_PUFFS) puffs.shift();
      const a = Math.random() * 6.28, v = speed * (0.4 + Math.random() * 0.8);
      puffs.push({ x, y, z, vx: Math.cos(a) * v, vy: Math.random() * speed * 0.8, vz: Math.sin(a) * v, t: 0, T: 0.45 + Math.random() * 0.5, r: size * (0.6 + Math.random()), color });
    }
  }
  // The boss chooses ice or coal once per attack and passes it in here. The extra
  // speed keeps the projectiles threatening in the smaller arena.
  function shoot(x, y, z, vx, vy, vz, { r = 0.26, color = MAGIC.frost, home = 0, life = 7, damage = 17, shove = 18, spike = false, freeze = false } = {}) {
    const f = 3;
    if (orbs.length < MAX_ORBS) orbs.push({ x, y, z, vx: vx * f, vy: vy * f, vz: vz * f, r, color: spike || freeze ? MAGIC.frost : color, home, life: life / f, damage, shove, t: 0, spike: spike || freeze, freeze });
  }
  // A warning on the floor for T seconds.
  function mark(x, z, r, T) {
    const m = marks.find((k) => !k.o.visible) || marks[0];
    m.t = 0; m.T = T; m.icon.visible = false; m.o.visible = true; m.o.position.set(x, 0.045, z); m.o.scale.set(r, 1, r); m.fill.scale.setScalar(0.01);
    return m;
  }
  function stopAll() {
    orbs.length = 0;
    for (const m of marks) m.o.visible = false;
    for (const w of waves) { w.on = false; w.m.visible = false; }
    for (const k of gifts) { k.T = 0; k.o.visible = false; }
  }
  return {
    puff, shoot, mark,
    wave(x, z, speed, max, damage = 10) {
      const w = waves.find((k) => !k.on) || waves[0];
      Object.assign(w, { on: true, x, z, r: 0.6, speed, max, damage });
    },
    // A present lands on (x, z) in T seconds; burst: how many blasts fly out of it.
    // r: how wide it hits; from: where the player is, so the picture on the floor is the right way up for them.
    gift(x, z, T, burst, spike = false, { damage = 18, r = 1.6, from = null } = {}) {
      const k = gifts.find((q) => !q.T); if (!k) return;
      const m = mark(x, z, r, T); m.icon.visible = true; m.icon.rotation.y = from ? Math.atan2(from.x - x, from.z - z) : 0;
      k.o.scale.setScalar(r / 1.4); Object.assign(k, { x, z, t: 0, T, burst, spike, damage, r });
    },
    clear() { stopAll(); puffs.length = 0; for (const m of [body, ink, shine, ice, iceInk, iceCore, dust]) m.count = 0; },
    // Every blast in the air bursts harmlessly (he's changing, or beaten).
    fizzle() { for (const o of orbs) puff(o.x, o.y, o.z, 1, o.color, 1.5, 0.12); stopAll(); },
    // p: the player's eyes; feet: their height off the floor; hit(damage, dx, dz, shove)
    update(dt, p, feet, hit) {
      const shoveFrom = (x, z, damage, shove) => { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz) || 1; hit(damage, dx / d, dz / d, shove); };
      for (let i = orbs.length - 1; i >= 0; i--) {
        const o = orbs[i]; o.t += dt;
        if (o.home && o.t < 4) { // steers toward the player, but only so sharply
          const dx = p.x - o.x, dy = p.y - 0.6 - o.y, dz = p.z - o.z, d = Math.hypot(dx, dy, dz) || 1, v = Math.hypot(o.vx, o.vy, o.vz), k = Math.min(1, o.home * dt);
          o.vx += (dx / d * v - o.vx) * k; o.vy += (dy / d * v - o.vy) * k; o.vz += (dz / d * v - o.vz) * k;
        }
        o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
        const near = Math.hypot(p.x - o.x, p.z - o.z) < o.r + 0.3 && o.y + o.r > feet && o.y - o.r < p.y + 0.12;
        if (near) { const v = Math.hypot(o.vx, o.vz) || 1; hit(o.damage, o.vx / v, o.vz / v, o.shove, o.freeze ? 'freeze' : o.spike); }
        if (near || o.t > o.life || o.y < o.r * 0.6 || o.y > 10 || blocked(o.x, o.y, o.z)) { puff(o.x, o.y, o.z, 4, o.color, 2, 0.1); orbs.splice(i, 1); }
      }
      for (const w of waves) {
        if (!w.on) continue;
        w.r += w.speed * dt;
        if (Math.abs(Math.hypot(p.x - w.x, p.z - w.z) - w.r) < 0.4 && feet < 0.4) shoveFrom(w.x, w.z, w.damage, 34); // jump over it
        w.on = w.m.visible = w.r < w.max;
        w.m.position.set(w.x, 0.02, w.z); w.m.scale.set(w.r, 0.5, w.r); w.m.material.opacity = 0.85 * Math.min(1, Math.max(0, w.max - w.r) / 2);
      }
      for (const k of gifts) {
        if (!k.T) continue;
        k.t += dt; const a = Math.min(1, k.t / k.T);
        k.o.visible = a > 0.2; k.o.position.set(k.x, 0.5 + 9.5 * (1 - a * a), k.z); k.o.rotation.y += dt * 4; k.o.rotation.x = Math.sin(k.t * 5) * 0.25;
        if (a < 1) continue;
        k.T = 0; k.o.visible = false; playBigThud(0.28);
        puff(k.x, 0.5, k.z, 8, MAGIC.gold, 4, 0.14); puff(k.x, 0.5, k.z, 6, MAGIC.red, 4, 0.14);
        if (Math.hypot(p.x - k.x, p.z - k.z) < k.r + 0.1 && feet < 1.8) shoveFrom(k.x, k.z, k.damage, 52);
        for (let i = 0; i < k.burst; i++) { const b = i / k.burst * 6.283 + k.x; shoot(k.x, 0.6, k.z, Math.cos(b) * 5, 0, Math.sin(b) * 5, { color: MAGIC.gold, r: 0.2, life: 2.5, spike: k.spike }); }
      }
      for (const m of marks) if (m.o.visible) { m.t += dt; m.fill.scale.setScalar(Math.max(0.01, Math.min(1, m.t / m.T))); if (m.t >= m.T) m.o.visible = false; }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const q = puffs[i]; if ((q.t += dt) >= q.T) { puffs.splice(i, 1); continue; }
        const drag = Math.max(0, 1 - dt * 2.5); q.vx *= drag; q.vz *= drag; q.vy -= dt * 1.5;
        q.x += q.vx * dt; q.y = Math.max(0.05, q.y + q.vy * dt); q.z += q.vz * dt;
      }
      // Draw each shot as an inked, uneven coal chunk with a small grey facet catching the light.
      let nc = 0, ns = 0;
      orbs.forEach((o, i) => {
        const r = o.r * Math.min(1, o.t * 7 + 0.3), w = Math.sin(o.t * 16 + i) * 0.1;
        if (o.spike) {
          putSpike(ice, ns, o, r, 1); putSpike(iceInk, ns, o, r * 1.12, 1.15); putSpike(iceCore, ns, o, r * 0.9, 0.45); ns++;
          return;
        }
        put(body, nc * TRAIL, o.x, o.y, o.z, r * (1 + w), r * (1 - w), r * (1 + w));
        put(ink, nc, o.x, o.y, o.z, r * (1 + w) + 0.035, r * (1 - w) + 0.035, r * (1 + w) + 0.035);
        put(shine, nc, o.x - r * 0.2, o.y + r * 0.5, o.z - r * 0.2, r * 0.12, r * 0.05, r * 0.12);
        nc++;
      });
      puffs.forEach((q, i) => { put(dust, i, q.x, q.y, q.z, q.r * Math.sin(Math.PI * (0.25 + 0.75 * q.t / q.T))); dust.setColorAt(i, col.setHex(q.color)); });
      body.count = nc * TRAIL; ink.count = shine.count = nc; ice.count = iceInk.count = iceCore.count = ns; dust.count = puffs.length;
      for (const m of [body, ink, shine, ice, iceInk, iceCore, dust]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    },
  };
}
