import * as THREE from 'three';
import { PointLight } from './gfx.js';
import { bake } from './bake.js';
import { playCrackle } from './sound.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const mergeGeos = (...g) => mergeGeometries(g);

// A campfire based on drawings: grey stones in a ring,
// crossed brown logs with a few green twigs, and red/orange/yellow flames that flicker.
export const FIREPIT_RADIUS = 1.0;
export const FIREPIT_TOP = 0.45; // you can stand on the logs and stones

function lumpy(geo, amount, seed) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 7 + seed) * Math.sin(v.y * 6 + seed * 2) + 0.6 * Math.sin(v.z * 9 + v.x * 3 + seed * 3);
    v.multiplyScalar(1 + n * amount);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Soft flame-shaped sprite texture.
export function flameTexture() {
  const S = 128, c = document.createElement('canvas');
  c.width = S; c.height = S * 2;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(S / 2, S * 1.55, 4, S / 2, S * 1.4, S * 0.55);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.7)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(S / 2, 4);
  g.bezierCurveTo(S * 0.62, S * 0.6, S * 0.98, S * 1.1, S * 0.9, S * 1.5);
  g.bezierCurveTo(S * 0.82, S * 1.95, S * 0.18, S * 1.95, S * 0.1, S * 1.5);
  g.bezierCurveTo(S * 0.02, S * 1.1, S * 0.38, S * 0.6, S / 2, 4);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFirepit(scene, pos) {
  const ink = new THREE.MeshBasicMaterial({ color: 0x1a1a1a, side: THREE.BackSide });
  const outline = (mesh, k = 1.06) => { const o = new THREE.Mesh(mesh.geometry, ink); o.scale.setScalar(k); mesh.add(o); return mesh; };
  const root = new THREE.Group();
  root.position.copy(pos);
  scene.add(root);

  // Bare earth around the fire. A soft painted texture: trampled dirt with a little grain, crumbs, small
  // pebbles and a scorched patch by the fire, whose ragged edge breaks up into slushy, half-melted snow
  // patches before fading into the snow, so there is no hard line.
  const dirtTex = (() => {
    const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), img = g.createImageData(S, S), d = img.data;
    const n2 = (x, y) => Math.sin(x * 0.051 + 1.3) * Math.sin(y * 0.047 + 0.7) + 0.5 * Math.sin(x * 0.13 + y * 0.09 + 2.1)
      + 0.35 * Math.sin(x * 0.29 - y * 0.23 + 4) + 0.2 * Math.sin(x * 0.61 + y * 0.53);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = x / S * 2 - 1, dy = y / S * 2 - 1, r = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
      const edge = 0.72 + 0.07 * Math.sin(ang * 5 + 1) + 0.05 * Math.sin(ang * 11 + 2) + 0.03 * Math.sin(ang * 23);
      const n = n2(x, y), grain = (Math.random() - 0.5) * 16;
      let R = 112 + n * 9 + grain, G = 72 + n * 6 + grain * 0.8, B = 45 + n * 4 + grain * 0.6;
      const burn = Math.max(0, 1 - r / 0.32); R -= burn * 40; G -= burn * 30; B -= burn * 18;
      // Past the edge, slush and snow patches take over, then it fades out entirely.
      const t = Math.min(1, Math.max(0, (r - edge + n * 0.06) / 0.2)), snow = Math.min(1, t * 1.4 + (n > 0.3 ? t * 0.5 : 0));
      R += (236 - R) * snow; G += (242 - G) * snow; B += (248 - B) * snow;
      const i = (y * S + x) * 4;
      d[i] = R; d[i + 1] = G; d[i + 2] = B; d[i + 3] = 255 * Math.max(0, Math.min(1, (1 - r) / 0.12));
    }
    g.putImageData(img, 0, 0);
    // Crumbs, small pebbles and a few footprints scuffed into the dirt.
    for (let k = 0; k < 260; k++) {
      const a = Math.random() * 7, r = Math.sqrt(Math.random()) * 0.66 * S / 2, x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r;
      const peb = k % 5 === 0, sz = peb ? 2 + Math.random() * 2.5 : 1 + Math.random() * 1.5;
      g.fillStyle = peb ? `rgb(${135 + Math.random() * 30 | 0},${128 + Math.random() * 25 | 0},${120 + Math.random() * 20 | 0})` : (Math.random() < 0.5 ? 'rgba(70,42,24,0.6)' : 'rgba(150,104,70,0.5)');
      g.beginPath(); g.ellipse(x, y, sz, sz * 0.75, Math.random() * 3, 0, 7); g.fill();
      if (peb) { g.strokeStyle = 'rgba(40,28,20,0.6)'; g.lineWidth = 0.8; g.stroke(); }
    }
    for (let k = 0; k < 10; k++) {
      const a = Math.random() * 7, r = (0.35 + Math.random() * 0.25) * S / 2, x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r;
      g.fillStyle = 'rgba(80,50,30,0.25)'; g.beginPath(); g.ellipse(x, y, 7, 12, a, 0, 7); g.fill();
    }
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
    return tx;
  })();
  const dirt = new THREE.Mesh(
    new THREE.CircleGeometry(5.8, 48),
    new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  dirt.rotation.x = -Math.PI / 2;
  dirt.position.y = 0.008;
  root.add(dirt);

  // Stones
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8a8a8a, roughness: 1 });
  const N = 11;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + Math.random() * 0.2;
    const s = outline(new THREE.Mesh(lumpy(new THREE.IcosahedronGeometry(0.22 + Math.random() * 0.08, 1), 0.12, i), stoneMat.clone()));
    s.material.color.offsetHSL(0, 0, (Math.random() - 0.5) * 0.12);
    s.position.set(Math.cos(a) * 0.8, 0.12, Math.sin(a) * 0.8);
    s.scale.set(1.2, 0.75, 1);
    s.rotation.set(Math.random(), Math.random() * 3, Math.random());
    root.add(s);
  }
  // Ash bed
  const ash = new THREE.Mesh(new THREE.CircleGeometry(0.72, 24), new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 1 }));
  ash.rotation.x = -Math.PI / 2;
  ash.position.y = 0.015;
  root.add(ash);

  // Logs, crossed and leaning in
  const logMat = new THREE.MeshStandardMaterial({ color: 0x6b4530, roughness: 0.9 });
  const charMat = new THREE.MeshStandardMaterial({ color: 0x1c1410, roughness: 1, emissive: 0x501800 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const log = outline(new THREE.Mesh(lumpy(new THREE.CylinderGeometry(0.07, 0.085, 1.0, 8, 3), 0.06, i), i % 2 ? logMat : charMat), 1.08);
    log.position.set(Math.cos(a) * 0.25, 0.28, Math.sin(a) * 0.25);
    log.rotation.set(0, -a, 0);
    log.rotateZ(1.0 + Math.random() * 0.2);
    root.add(log);
  }
  // A couple of green twigs like in the drawing
  const twigMat = new THREE.MeshStandardMaterial({ color: 0x3f9a3a, roughness: 0.8 });
  for (let i = 0; i < 3; i++) {
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 5), twigMat);
    tw.position.set(-0.3 + i * 0.12, 0.12, -0.25 + i * 0.05);
    tw.rotation.set(Math.PI / 2 - 0.2, i * 0.7, 0.3);
    root.add(tw);
  }

  bake(root); // Combine the static logs, twigs and stone outlines before adding sprites.

  // Flames: layered sprites, red outside, yellow inside.
  const tex = flameTexture();
  const flames = [];
  const layers = [
    [0xe53935, 1.05, 2.0, 5], [0xfb8c00, 0.8, 1.55, 5], [0xfdd835, 0.5, 1.1, 4],
  ];
  for (const [color, w, h, count] of layers) {
    for (let i = 0; i < count; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      const a = Math.random() * Math.PI * 2, r = Math.random() * 0.18;
      const f = { sp, x: Math.cos(a) * r, z: Math.sin(a) * r, w: w * (0.7 + Math.random() * 0.4), h: h * (0.75 + Math.random() * 0.4), ph: Math.random() * 10, sp2: 6 + Math.random() * 6 };
      sp.center.set(0.5, 0.02);
      root.add(sp);
      flames.push(f);
    }
  }

  // Embers
  const emberMat = new THREE.SpriteMaterial({ color: 0xffa040, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  const embers = [];
  for (let i = 0; i < 14; i++) {
    const e = new THREE.Sprite(emberMat);
    e.scale.setScalar(0.05);
    root.add(e);
    embers.push({ e, t: Math.random() * 2, life: 1.2 + Math.random(), vx: (Math.random() - 0.5) * 0.3, vz: (Math.random() - 0.5) * 0.3 });
  }

  // Seats: big flat-topped boulders in a ring round the fire, merged into one mesh plus one ink shell.
  const SEAT_R = 2.5, SEAT_TOP = 0.5, seats = [];
  const rockGeos = [], rockInk = [];
  const seatN = 5;
  for (let i = 0; i < seatN; i++) {
    const a = (i / seatN) * Math.PI * 2 + 0.4;
    const g = lumpy(new THREE.IcosahedronGeometry(0.5, 1), 0.1, 40 + i * 3);
    g.scale(1.25 + (i % 2) * 0.15, 0.6, 1);
    const p = g.attributes.position; // squash the top flat to sit on
    for (let j = 0; j < p.count; j++) if (p.getY(j) > 0.18) p.setY(j, 0.18 + (p.getY(j) - 0.18) * 0.25);
    g.computeVertexNormals();
    const col = new THREE.Color(0x8d8a86).offsetHSL(0, 0, (i % 3 - 1) * 0.05), cols = new Float32Array(p.count * 3);
    for (let j = 0; j < cols.length; j += 3) col.toArray(cols, j);
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const m = new THREE.Matrix4().makeRotationY(-a + Math.PI / 2).setPosition(Math.cos(a) * SEAT_R, 0.28, Math.sin(a) * SEAT_R);
    const shell = g.clone().scale(1.07, 1.12, 1.07).applyMatrix4(m); shell.deleteAttribute('color');
    rockInk.push(shell);
    rockGeos.push(g.applyMatrix4(m));
    seats.push({ x: pos.x + Math.cos(a) * SEAT_R, z: pos.z + Math.sin(a) * SEAT_R, a });
  }
  root.add(new THREE.Mesh(mergeGeos(...rockGeos), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true })));
  root.add(new THREE.Mesh(mergeGeos(...rockInk), ink));

  const light = new PointLight(0xff8a30, 25, 14, 1.6);
  light.position.set(0, 1.0, 0);
  root.add(light);

  let t = 0;
  return {
    update(dt, listener) {
      t += dt;
      // Gentle crackling, quieter the further away the player is.
      if (listener && Math.random() < dt * 9) {
        const d = Math.hypot(listener.x - pos.x, listener.z - pos.z);
        const v = 0.18 / (1 + d * d * 0.05);
        if (v > 0.004) playCrackle(v);
      }
      for (const f of flames) {
        const k = 0.85 + 0.15 * Math.sin(t * f.sp2 + f.ph) + 0.08 * Math.sin(t * 17 + f.ph * 2);
        f.sp.scale.set(f.w * (0.9 + 0.1 * Math.sin(t * 9 + f.ph)), f.h * k, 1);
        f.sp.position.set(f.x + Math.sin(t * 3 + f.ph) * 0.04, 0.18, f.z);
        f.sp.material.opacity = 0.75 + 0.25 * Math.sin(t * 11 + f.ph);
      }
      for (const m of embers) {
        m.t += dt;
        if (m.t > m.life) { m.t = 0; m.vx = (Math.random() - 0.5) * 0.3; m.vz = (Math.random() - 0.5) * 0.3; }
        m.e.position.set(m.vx * m.t * 2 + Math.sin(m.t * 5) * 0.05, 0.4 + m.t * 1.6, m.vz * m.t * 2);
        m.e.material.opacity = 1 - m.t / m.life;
      }
      light.intensity = 22 + Math.sin(t * 13) * 4 + Math.sin(t * 29) * 3;
    },
    // Height of the surface under (x, z): the top of the fire, or 0 off it.
    groundAt(p, r) {
      return Math.hypot(p.x - pos.x, p.z - pos.z) < FIREPIT_RADIUS + r ? FIREPIT_TOP : 0;
    },
    // Is a point with these feet standing in the flames?
    burning(p, r, feet) {
      return feet < FIREPIT_TOP + 0.3 && feet > pos.y - 1 && Math.hypot(p.x - pos.x, p.z - pos.z) < FIREPIT_RADIUS * 0.8 + r;
    },
    // True only while positioned on one of the boulder seats around this fire.
    seatedByFire(p) {
      return seats.some((s) => Math.hypot(p.x - s.x, p.z - s.z) < 0.35);
    },
    // The rock seat the player is close enough to sit on: facing the fire, standing back up just outside it.
    seatNear(p, reach = 1.4) {
      let best = null, bd = reach;
      for (const s of seats) { const d = Math.hypot(p.x - s.x, p.z - s.z); if (d < bd) { bd = d; best = s; } }
      if (!best) return null;
      const c = Math.cos(best.a), sn = Math.sin(best.a);
      return {
        seat: new THREE.Vector3(best.x, pos.y + SEAT_TOP, best.z),
        stand: new THREE.Vector3(pos.x + c * (SEAT_R + 1), pos.y, pos.z + sn * (SEAT_R + 1)),
        yaw: Math.atan2(c, sn),
      };
    },
    pushOut(p, r) {
      for (const s of seats) {
        const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), min = 0.6 + r;
        if (d < min && d > 1e-4) { p.x = s.x + dx / d * min; p.z = s.z + dz / d * min; }
      }
      const dx = p.x - pos.x, dz = p.z - pos.z, d = Math.hypot(dx, dz), min = FIREPIT_RADIUS + r;
      if (d >= min) return;
      if (d < 1e-4) { p.x = pos.x + min; return; }
      p.x = pos.x + (dx / d) * min; p.z = pos.z + (dz / d) * min;
    },
  };
}
