import * as THREE from 'three';
import { heightAt, CAMP } from './terrain.js';
import { bake } from './bake.js';

// A little camping ground on the hillside west of the middle: three tents round a burnt-out campfire
// (ring of stones, charred logs, ash, a pot hanging from a tripod), log seats, a cooler with a lantern,
// a stack of firewood, a folding chair, a rolled sleeping bag and a backpack.

const ink = new THREE.MeshBasicMaterial({ color: 0x141414, side: THREE.BackSide });
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...extra });

// Wobble every vertex a little by a hash of its position, so nothing is perfectly straight.
function wob(geo, amount, seed) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  const h = (x) => { const s = Math.sin(x * 127.1 + seed * 311.7) * 43758.5453; return (s - Math.floor(s)) - 0.5; };
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = v.x * 3.1 + v.y * 5.3 + v.z * 7.7;
    p.setXYZ(i, v.x + h(k) * amount, v.y + h(k + 1.3) * amount, v.z + h(k + 2.7) * amount);
  }
  geo.computeVertexNormals();
  return geo;
}
let seed = 1;
function part(parent, geo, material, pos = [0, 0, 0], rot = [0, 0, 0], k = 1.05, rough = 0.02) {
  const m = new THREE.Mesh(wob(geo, rough, seed++), material);
  m.position.set(...pos); m.rotation.set(...rot);
  const o = new THREE.Mesh(m.geometry, ink); o.scale.setScalar(k); m.add(o);
  parent.add(m);
  return m;
}

const M = {
  stone: mat(0x8a8f96), stone2: mat(0x6f747b), char: mat(0x1c1a18, { roughness: 1 }), ash: mat(0x9a9894, { roughness: 1 }),
  bark: mat(0x6b4a36), wood: mat(0xb88a5a), endGrain: mat(0xe0c08a), metal: mat(0x3a3d42, { metalness: 0.4, roughness: 0.5 }),
  coolerBlue: mat(0x2f6fc4), white: mat(0xf4f4f0), red: mat(0xc9362e), green: mat(0x3c8a4a), orange: mat(0xe8742a),
  yellow: mat(0xf2c443), cloth: mat(0x2a5a8a), dark: mat(0x15171a), glass: mat(0xfff2b0, { emissive: 0x332a10 }),
  snow: mat(0xf6f9ff),
};

// A-frame tent: a triangular prism of fabric with an open door flap, ridge pole, stakes and guy lines.
function tent(color, trim) {
  const g = new THREE.Group();
  const L = 2.6, Wd = 2.2, H = 1.7;
  const s = new THREE.Shape();
  s.moveTo(-Wd / 2, 0); s.lineTo(Wd / 2, 0); s.lineTo(0, H); s.closePath();
  const body = new THREE.ExtrudeGeometry(s, { depth: L, bevelEnabled: false, steps: 3 });
  body.translate(0, 0, -L / 2);
  part(g, body, color, [0, 0, 0], [0, 0, 0], 1.03, 0.03);
  // Dark doorway on the front, with one flap pinned open to the side.
  const ds = new THREE.Shape();
  ds.moveTo(-0.55, 0); ds.lineTo(0.55, 0); ds.lineTo(0, H * 0.82); ds.closePath();
  const door = new THREE.Mesh(new THREE.ShapeGeometry(ds), M.dark);
  door.position.set(0, 0.01, L / 2 + 0.01); g.add(door);
  const fs = new THREE.Shape();
  fs.moveTo(0, 0); fs.lineTo(0.75, 0); fs.lineTo(0, H * 0.82); fs.closePath();
  const flap = part(g, new THREE.ExtrudeGeometry(fs, { depth: 0.03, bevelEnabled: false }), trim, [0.5, 0.01, L / 2 + 0.02], [0, 0.5, 0], 1.06, 0.01);
  // Ridge pole poking out each end, and a strip of snow along the top.
  part(g, new THREE.CylinderGeometry(0.035, 0.035, L + 0.5, 6), M.metal, [0, H, 0], [Math.PI / 2, 0, 0], 1.15, 0);
  for (const z of [-1, 1]) part(g, new THREE.CylinderGeometry(0.03, 0.03, H + 0.25, 6), M.metal, [0, (H + 0.25) / 2, z * (L / 2 + 0.2)], [0, 0, 0], 1.15, 0);
  const sn = part(g, new THREE.BoxGeometry(0.35, 0.1, L * 0.9), M.snow, [0, H - 0.03, 0], [0, 0, 0], 1.05, 0.03);
  sn.scale.x = 1.2;
  // Guy lines from the ridge ends out to wooden stakes in the snow.
  for (const z of [-1, 1]) {
    const top = new THREE.Vector3(0, H + 0.2, z * (L / 2 + 0.2)), peg = new THREE.Vector3(0, 0.05, z * (L / 2 + 1.1));
    const len = top.distanceTo(peg), mid = top.clone().add(peg).multiplyScalar(0.5);
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, len, 4), M.white);
    line.position.copy(mid); line.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(peg).normalize());
    g.add(line);
    part(g, new THREE.CylinderGeometry(0.03, 0.015, 0.3, 5), M.wood, [0, 0.05, z * (L / 2 + 1.1)], [z * 0.3, 0, 0], 1.15, 0);
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) // corner stakes
    part(g, new THREE.CylinderGeometry(0.025, 0.012, 0.2, 5), M.wood, [x * (Wd / 2 + 0.1), 0.05, z * (L / 2 - 0.1)], [0, 0, -x * 0.4], 1.15, 0);
  return g;
}

function log(len, r, s) {
  const g = new THREE.Group();
  part(g, new THREE.CylinderGeometry(r, r * 1.05, len, 9, 2), M.bark, [0, 0, 0], [0, 0, Math.PI / 2], 1.05, r * 0.15);
  for (const e of [-1, 1]) part(g, new THREE.CylinderGeometry(r * 0.85, r * 0.85, 0.02, 9), M.endGrain, [e * len / 2, 0, 0], [0, 0, Math.PI / 2], 1.02, 0);
  return g;
}

export function createCampsite(scene) {
  const root = new THREE.Group();
  scene.add(root);
  const solids = []; // [x, z, radius] in world space
  const place = (obj, lx, lz, ry = 0, sink = 0.05) => {
    const x = CAMP.x + lx, z = CAMP.z + lz;
    obj.position.set(x, heightAt(x, z) - sink, z); obj.rotation.y = ry;
    root.add(obj);
    return obj;
  };

  // --- The burnt-out campfire ---
  const fire = new THREE.Group();
  const ashBed = part(fire, new THREE.CylinderGeometry(0.75, 0.8, 0.08, 12), M.ash, [0, 0.03, 0], [0, 0, 0], 1.02, 0.04);
  for (let i = 0; i < 11; i++) {
    const a = i / 11 * Math.PI * 2, st = part(fire, new THREE.IcosahedronGeometry(0.2, 0), i % 2 ? M.stone : M.stone2,
      [Math.cos(a) * 0.95, 0.1, Math.sin(a) * 0.95], [i, i * 2, 0], 1.08, 0.05);
    st.scale.set(1.1, 0.75, 1);
  }
  for (let i = 0; i < 4; i++) { // charred logs leaning together, collapsed
    const a = i / 4 * Math.PI * 2 + 0.3;
    part(fire, new THREE.CylinderGeometry(0.07, 0.09, 0.9, 6), M.char, [Math.cos(a) * 0.22, 0.14, Math.sin(a) * 0.22], [Math.sin(a) * 1.25, 0, -Math.cos(a) * 1.25], 1.08, 0.02);
  }
  for (let i = 0; i < 6; i++) part(fire, new THREE.IcosahedronGeometry(0.06, 0), M.char, [Math.sin(i * 2.3) * 0.45, 0.08, Math.cos(i * 1.7) * 0.45], [i, i, 0], 1.1, 0.01);
  // Tripod over the fire with a pot hanging from a chain.
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2, leg = new THREE.Group(); leg.position.set(Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9);
    leg.rotation.y = -a; fire.add(leg);
    part(leg, new THREE.CylinderGeometry(0.03, 0.04, 1.75, 6), M.wood, [-0.38, 0.8, 0], [0, 0, 0.5], 1.12, 0.01);
  }
  part(fire, new THREE.CylinderGeometry(0.008, 0.008, 0.5, 4), M.metal, [0, 1.25, 0], [0, 0, 0], 1.3, 0);
  const pot = part(fire, new THREE.SphereGeometry(0.22, 10, 6, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65), M.metal, [0, 1.05, 0], [0, 0, 0], 1.06, 0.005);
  pot.material.side = THREE.DoubleSide;
  part(fire, new THREE.TorusGeometry(0.2, 0.012, 4, 12, Math.PI), M.metal, [0, 1.0, 0], [0, 0, 0], 1.2, 0);
  place(fire, 0, 0);
  solids.push([CAMP.x, CAMP.z, 1.1]);

  // --- Tents round the fire, doors facing it ---
  for (const [a, d, c, t] of [[0.9, 5.2, M.orange, M.yellow], [2.6, 5.4, M.green, M.orange], [4.3, 5.0, M.cloth, M.red]]) {
    const lx = Math.cos(a) * d, lz = Math.sin(a) * d;
    place(tent(c, t), lx, lz, Math.atan2(-lx, -lz), 0.15);
    solids.push([CAMP.x + lx, CAMP.z + lz, 1.4]);
  }

  // --- Log seats ---
  for (const [a, ry] of [[1.75, 0], [3.5, 0], [5.4, 0]]) {
    const lx = Math.cos(a) * 2.3, lz = Math.sin(a) * 2.3;
    place(log(1.6, 0.2), lx, lz, -a + Math.PI / 2, -0.12);
    solids.push([CAMP.x + lx, CAMP.z + lz, 0.6]);
  }

  // --- Cooler with a lantern on it ---
  const cooler = new THREE.Group();
  part(cooler, new THREE.BoxGeometry(0.8, 0.45, 0.5), M.coolerBlue, [0, 0.23, 0], [0, 0, 0], 1.04, 0.01);
  part(cooler, new THREE.BoxGeometry(0.84, 0.1, 0.54), M.white, [0, 0.5, 0], [0, 0, 0], 1.05, 0.01);
  for (const s of [-1, 1]) part(cooler, new THREE.BoxGeometry(0.06, 0.06, 0.2), M.white, [s * 0.43, 0.38, 0], [0, 0, 0], 1.1, 0);
  const lan = new THREE.Group(); lan.position.set(0.2, 0.55, 0); cooler.add(lan);
  part(lan, new THREE.CylinderGeometry(0.1, 0.11, 0.05, 8), M.red, [0, 0.025, 0], [0, 0, 0], 1.1, 0);
  part(lan, new THREE.CylinderGeometry(0.07, 0.07, 0.2, 8), M.glass, [0, 0.15, 0], [0, 0, 0], 1.08, 0);
  part(lan, new THREE.ConeGeometry(0.1, 0.08, 8), M.red, [0, 0.29, 0], [0, 0, 0], 1.1, 0);
  part(lan, new THREE.TorusGeometry(0.06, 0.01, 4, 10, Math.PI), M.metal, [0, 0.33, 0], [0, 0, 0], 1.2, 0);
  place(cooler, 3.2, 1.2, 0.4);
  solids.push([CAMP.x + 3.2, CAMP.z + 1.2, 0.55]);

  // --- Firewood stack between two stakes ---
  const wood = new THREE.Group();
  let n = 0;
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++)
    { const l = log(1.1, 0.12); l.rotation.y = Math.PI / 2; l.position.set(-0.36 + i * 0.25 + row * 0.12, 0.12 + row * 0.21, (n++ % 2) * 0.04); wood.add(l); }
  for (const s of [-1, 1]) part(wood, new THREE.CylinderGeometry(0.04, 0.04, 0.9, 5), M.wood, [s * 0.62, 0.42, 0], [0, 0, 0], 1.1, 0.01);
  place(wood, -1.2, -4.4, 0.3, 0);
  solids.push([CAMP.x - 1.2, CAMP.z - 4.4, 0.9]);

  // --- Folding camp chair ---
  const chair = new THREE.Group();
  for (const [x, z, rz, rx] of [[-0.25, 0.2, 0, -0.35], [0.25, 0.2, 0, -0.35], [-0.25, -0.2, 0, 0.35], [0.25, -0.2, 0, 0.35]])
    part(chair, new THREE.CylinderGeometry(0.02, 0.02, 0.6, 5), M.metal, [x, 0.28, z], [rx, 0, rz], 1.2, 0);
  part(chair, new THREE.BoxGeometry(0.55, 0.04, 0.45), M.red, [0, 0.48, 0], [0, 0, 0], 1.08, 0.005);
  part(chair, new THREE.BoxGeometry(0.55, 0.5, 0.04), M.red, [0, 0.75, -0.27], [-0.2, 0, 0], 1.08, 0.005);
  for (const s of [-1, 1]) part(chair, new THREE.BoxGeometry(0.05, 0.04, 0.4), M.metal, [s * 0.3, 0.62, -0.02], [0, 0, 0], 1.1, 0);
  place(chair, -2.6, 1.9, 2.3);
  solids.push([CAMP.x - 2.6, CAMP.z + 1.9, 0.45]);

  // --- Rolled sleeping bag and a backpack by the orange tent ---
  const bag = part(new THREE.Group(), new THREE.CylinderGeometry(0.22, 0.22, 0.8, 10), M.green, [0, 0.22, 0], [0, 0, Math.PI / 2], 1.05, 0.02).parent;
  for (const s of [-1, 1]) part(bag, new THREE.TorusGeometry(0.225, 0.02, 4, 12), M.dark, [s * 0.22, 0.22, 0], [0, Math.PI / 2, 0], 1.1, 0);
  place(bag, 4.8, 3.8, 1.1);
  const pack = new THREE.Group();
  part(pack, new THREE.BoxGeometry(0.45, 0.6, 0.28), M.red, [0, 0.32, 0], [0, 0, 0], 1.05, 0.03);
  part(pack, new THREE.BoxGeometry(0.47, 0.18, 0.3), M.red, [0, 0.66, 0.01], [0, 0, 0], 1.05, 0.02);
  part(pack, new THREE.BoxGeometry(0.3, 0.25, 0.1), M.orange, [0, 0.25, 0.18], [0, 0, 0], 1.08, 0.01);
  part(pack, new THREE.CylinderGeometry(0.1, 0.1, 0.5, 8), M.cloth, [0, 0.8, 0], [0, 0, Math.PI / 2], 1.08, 0.01);
  place(pack, 5.6, 2.6, -0.6);
  solids.push([CAMP.x + 5.6, CAMP.z + 2.6, 0.35]);

  bake(root);

  return {
    pushOut(p, r, feetY) {
      if (Math.hypot(p.x - CAMP.x, p.z - CAMP.z) > CAMP.r + 3) return;
      for (const [x, z, sr] of solids) {
        if (feetY > heightAt(x, z) + 2) continue;
        const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), min = sr + r;
        if (d < min) { if (d < 1e-4) p.x = x + min; else { p.x = x + dx / d * min; p.z = z + dz / d * min; } }
      }
    },
  };
}
