// Workshop tools some factory elves carry: a wrench, a hammer or a screwdriver, gripped in the right mitten
// (the arm hangs along -y, the hand is at y = -0.31). Each is a couple of merged meshes plus one ink shell.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const metal = new THREE.MeshStandardMaterial({ color: 0xa9b2ba, metalness: 0.75, roughness: 0.32 });
const wood = new THREE.MeshStandardMaterial({ color: 0x9a6233, roughness: 0.8 });
const redGrip = new THREE.MeshStandardMaterial({ color: 0xd8342b, roughness: 0.5 });
const ink = new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.BackSide });

// A little wobble so nothing is perfectly machined.
function wobble(geo, amt, seed) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(x * 41 + y * 23 + z * 37 + seed) * amt;
    p.setXYZ(i, x + n, y + n * 0.5, z - n);
  }
  g.deleteAttribute('uv'); g.computeVertexNormals();
  return g;
}
const at = (geo, x, y, z, rx = 0, ry = 0, rz = 0) => geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
const strip = (g) => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (k !== 'position' && k !== 'normal') o.deleteAttribute(k); return o; };
const merged = (list, seed) => wobble(mergeGeometries(list.map(strip)), 0.004, seed);
const grown = (geo, t) => {
  const g = geo.clone(), p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * t, p.getY(i) + n.getY(i) * t, p.getZ(i) + n.getZ(i) * t);
  return g;
};

const SHAPES = {
  wrench() {
    const jaw = [];
    jaw.push(at(new THREE.BoxGeometry(0.035, 0.3, 0.018, 1, 4, 1), 0, -0.4, 0));
    // An open ring head with a gap in it.
    jaw.push(at(new THREE.TorusGeometry(0.045, 0.016, 6, 12, Math.PI * 1.45), 0, -0.58, 0, 0, 0, -Math.PI * 0.22 + Math.PI / 2));
    jaw.push(at(new THREE.TorusGeometry(0.03, 0.012, 6, 10), 0, -0.25, 0)); // ring spanner at the other end
    return [[merged(jaw, 1), metal]];
  },
  hammer() {
    const handle = merged([at(new THREE.CylinderGeometry(0.017, 0.021, 0.36, 7, 3), 0, -0.42, 0)], 2);
    const head = merged([
      at(new THREE.BoxGeometry(0.17, 0.055, 0.055, 3, 1, 1), 0.02, -0.6, 0),
      at(new THREE.CylinderGeometry(0.034, 0.03, 0.04, 8), -0.085, -0.6, 0, 0, 0, Math.PI / 2),
    ], 3);
    return [[handle, wood], [head, metal]];
  },
  screwdriver() {
    const grip = merged([at(new THREE.CylinderGeometry(0.026, 0.022, 0.14, 8, 2), 0, -0.33, 0), at(new THREE.SphereGeometry(0.026, 8, 6), 0, -0.26, 0)], 4);
    const shaft = merged([at(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 6), 0, -0.51, 0), at(new THREE.ConeGeometry(0.011, 0.04, 4), 0, -0.64, 0, Math.PI)], 5);
    return [[grip, redGrip], [shaft, metal]];
  },
};
// How hard a hit with each one is (bare mittens do FIST).
export const FIST = 3;
export const TOOL_DAMAGE = { wrench: 7, hammer: 9, screwdriver: 6 };
export const TOOLS = Object.keys(SHAPES);

const built = {};
export function makeTool(kind) {
  if (!built[kind]) {
    const parts = SHAPES[kind]();
    const shell = mergeGeometries(parts.map(([g]) => grown(g, 0.007)));
    built[kind] = [...parts.map(([g, m]) => new THREE.Mesh(g, m)), new THREE.Mesh(shell, ink)];
    for (const m of built[kind]) m.userData.noInk = true;
  }
  const g = new THREE.Group();
  for (const m of built[kind]) g.add(m.clone());
  return g;
}
