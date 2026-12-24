import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Christmas decorations for every room of Santa's quarters: leafy garland swags with coloured lights
// along the top of every wall, red bows and baubles, wreaths over the doorways and by the front door,
// and a sprig of mistletoe in the hall. Everything is merged into one mesh per material.

const bulb = (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.4, roughness: 0.3 });
export const DECOR_MATS = {
  bulbR: bulb(0xff3030), bulbG: bulb(0x30ff60), bulbB: bulb(0x3a7bff), bulbY: bulb(0xffc830),
  garland: new THREE.MeshStandardMaterial({ color: 0x24603a, roughness: 0.95, flatShading: true }),
  garlandD: new THREE.MeshStandardMaterial({ color: 0x184a2a, roughness: 0.95, flatShading: true }),
  bowRed: new THREE.MeshStandardMaterial({ color: 0xc4202a, roughness: 0.5 }),
  berry: new THREE.MeshStandardMaterial({ color: 0xf4f2ea, roughness: 0.4 }),
};

export function* buildDecor(add, { RW, RH, z0, z1, crossZ }) {
  const bins = {};
  const put = (m, geo) => (bins[m] ||= []).push(geo);
  let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  const place = (geo, pos, rot = [0, 0, 0], s = [1, 1, 1]) => geo.applyMatrix4(m4.compose(p.set(...pos), q.setFromEuler(e.set(...rot)), sc.set(...s)));
  // A pointy tuft of needles poking out from a point in a random direction.
  const sprig = (x, y, z, len = 0.32) => put(rnd() < 0.5 ? 'garland' : 'garlandD',
    place(new THREE.ConeGeometry(0.07, len, 4).translate(0, len / 2, 0), [x, y, z], [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28]));
  const BULBS = ['bulbR', 'bulbG', 'bulbB', 'bulbY'];
  let bi = 0;

  // Swags along one wall face: from (ax, az) to (bx, bz), pushed `out` off the wall toward the room.
  const top = RH - 0.85, sag = 0.55, swagLen = 3.2;
  const run = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / swagLen));
    const dx = (bx - ax) / len, dz = (bz - az) / len;
    const pts = [];
    for (let i = 0; i <= n * 10; i++) {
      const t = i / (n * 10), d = t * len, y = top - sag * Math.abs(Math.sin(Math.PI * t * n));
      pts.push(new THREE.Vector3(ax + dx * d, y, az + dz * d));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    put('garland', new THREE.TubeGeometry(curve, n * 24, 0.12, 6));
    // Needles all along, and a string of lights hanging just under the garland.
    const steps = Math.floor(len / 0.16);
    for (let i = 0; i <= steps; i++) {
      const c = curve.getPoint(i / steps);
      sprig(c.x, c.y, c.z);
      if (i % 3 === 0) {
        put(BULBS[bi++ % 4], place(new THREE.SphereGeometry(0.07, 8, 6), [c.x, c.y - 0.2, c.z], undefined, [1, 1.45, 1]));
        put('black', place(new THREE.CylinderGeometry(0.035, 0.035, 0.07, 6), [c.x, c.y - 0.11, c.z]));
      }
    }
    // A red bow at every hanging point, and a bauble dangling under every other one.
    for (let k = 0; k <= n; k++) {
      const d = (k / n) * len, x = ax + dx * d, z = az + dz * d, ry = Math.atan2(dx, dz) + Math.PI / 2;
      for (const s of [-1, 1]) put('bowRed', place(new THREE.SphereGeometry(0.16, 10, 6), [x + dx * s * 0.17, top + 0.02, z + dz * s * 0.17], [0, ry, s * 0.5], [1.4, 0.75, 0.45]));
      put('bowRed', place(new THREE.SphereGeometry(0.09, 8, 6), [x, top, z]));
      for (const s of [-1, 1]) put('bowRed', place(new THREE.BoxGeometry(0.1, 0.45, 0.03), [x, top - 0.25, z], [0, ry, s * 0.25]));
      if (k % 2 === 0) {
        put(k % 4 === 0 ? 'gold' : 'bowRed', place(new THREE.SphereGeometry(0.17, 12, 8), [x, top - 0.75, z]));
        put('gold', place(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8), [x, top - 0.56, z]));
        put('gold', place(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 4), [x, top - 0.28, z]));
      }
    }
  };
  const o = 0.22, w = 0.175 + o; // offset from a thin interior wall's centre line
  // Outer walls (inner faces at ±RW, z1, z0).
  yield;
  for (const s of [-1, 1]) { run(s * (RW - o), z1 + 0.3, s * (RW - o), crossZ - 0.4); run(s * (RW - o), crossZ + 0.4, s * (RW - o), z0 - 0.3); }
  yield;
  run(-RW + 0.3, z1 + o, -9.4, z1 + o); run(-8.6, z1 + o, -2.7, z1 + o); run(2.7, z1 + o, RW - 0.3, z1 + o);
  yield;
  run(-RW + 0.3, z0 - o, -6.4, z0 - o); run(-5.6, z0 - o, 5.6, z0 - o); run(6.4, z0 - o, RW - 0.3, z0 - o);
  // Divider between bedroom and living room, both faces.
  yield;
  for (const s of [-1, 1]) run(-9 + s * w, z1 + 0.3, -9 + s * w, crossZ - 0.4);
  // Cross wall: the back-room side, then the front side split by the hall walls.
  yield;
  run(-RW + 0.3, crossZ - w, -9.4, crossZ - w); run(-8.6, crossZ - w, RW - 0.3, crossZ - w);
  yield;
  run(-RW + 0.3, crossZ + w, -6.4, crossZ + w); run(-5.6, crossZ + w, 5.6, crossZ + w); run(6.4, crossZ + w, RW - 0.3, crossZ + w);
  // Hall walls, both faces.
  yield;
  for (const hx of [-6, 6]) for (const s of [-1, 1]) run(hx + s * w, crossZ + 0.4, hx + s * w, z0 - 0.4);

  // Wreaths: needled ring, red berries and a big bow at the bottom. Faces +z after turning by ry.
  const wreath = (x, y, z, ry, r = 0.65) => {
    const fx = Math.sin(ry), fz = Math.cos(ry), rx = Math.cos(ry), rz = -Math.sin(ry);
    put('garland', place(new THREE.TorusGeometry(r, 0.2, 8, 24), [x, y, z], [0, ry, 0]));
    for (let i = 0; i < 70; i++) {
      const a = (i / 70) * Math.PI * 2, rr = r + (rnd() - 0.5) * 0.3;
      sprig(x + rx * Math.cos(a) * rr + fx * 0.1, y + Math.sin(a) * rr, z + rz * Math.cos(a) * rr + fz * 0.1, 0.28);
    }
    for (let i = 0; i < 12; i++) {
      const a = rnd() * Math.PI * 2, rr = r + (rnd() - 0.5) * 0.25;
      put('bowRed', place(new THREE.SphereGeometry(0.055, 6, 4), [x + rx * Math.cos(a) * rr + fx * 0.2, y + Math.sin(a) * rr, z + rz * Math.cos(a) * rr + fz * 0.2]));
    }
    const by = y - r, bx = x + fx * 0.22, bz = z + fz * 0.22;
    for (const s of [-1, 1]) put('bowRed', place(new THREE.SphereGeometry(0.2, 10, 6), [bx + rx * s * 0.2, by + 0.05, bz + rz * s * 0.2], [0, ry, s * 0.45], [1.3, 0.75, 0.45]));
    put('bowRed', place(new THREE.SphereGeometry(0.1, 8, 6), [bx, by, bz]));
    for (const s of [-1, 1]) put('bowRed', place(new THREE.BoxGeometry(0.12, 0.6, 0.03), [bx + rx * s * 0.12, by - 0.3, bz + rz * s * 0.12], [0, ry, s * 0.2]));
  };
  const hp = Math.PI / 2;
  yield;
  for (const s of [-1, 1]) wreath(s * 4.05, 4.0, z0 - 0.3, Math.PI); // either side of the front door, halfway to the hall walls
  for (const dx of [-17.5, 14.5]) { wreath(dx, 5.3, crossZ + 0.45, 0); wreath(dx, 5.3, crossZ - 0.45, Math.PI); }
  yield;
  wreath(-9 + 0.45, 5.3, z1 + 17.5, hp); wreath(-9 - 0.45, 5.3, z1 + 17.5, -hp);
  yield;
  for (const hx of [-6, 6]) { wreath(hx + 0.45, 5.3, z0 - 5.5, hp); wreath(hx - 0.45, 5.3, z0 - 5.5, -hp); }

  // Mistletoe hanging from the ceiling in the hall, tied with a red ribbon.
  const mx = 0, mz = z0 - 8.5, my = RH - 2.6;
  put('bowRed', place(new THREE.CylinderGeometry(0.02, 0.02, RH - my, 4), [mx, (RH + my) / 2, mz]));
  put('garland', place(new THREE.SphereGeometry(0.3, 10, 8), [mx, my - 0.25, mz]));
  yield;
  for (let i = 0; i < 40; i++) {
    const a = rnd() * 6.28, b = rnd() * 3.14, r = 0.3;
    const x = mx + Math.sin(b) * Math.cos(a) * r, y = my - 0.25 + Math.cos(b) * r, z = mz + Math.sin(b) * Math.sin(a) * r;
    put(i % 2 ? 'garland' : 'garlandD', place(new THREE.SphereGeometry(0.1, 6, 4), [x, y, z], [rnd() * 6, rnd() * 6, 0], [1, 0.3, 0.55]));
    if (i % 3 === 0) put('berry', place(new THREE.SphereGeometry(0.045, 6, 4), [x * 1, y - 0.03, z]));
  }
  yield;
  for (const s of [-1, 1]) put('bowRed', place(new THREE.SphereGeometry(0.14, 10, 6), [mx + s * 0.15, my + 0.1, mz], [0, 0, s * 0.5], [1.3, 0.7, 0.45]));

  yield;
  for (const [m, list] of Object.entries(bins)) {
    for (const g of list) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    add(m, mergeGeometries(list), [0, 0, 0], undefined, { wob: 0, ink: false, uv: false });
  }
}
