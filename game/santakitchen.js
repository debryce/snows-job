import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tex } from './townkit.js';

// More of Santa's kitchen: along the front wall a rounded old-fashioned fridge, a china hutch with
// plates and hanging mugs, a wall clock and a pantry rack; and a butcher-block island with stools.

const clockTex = tex(128, 128, (g, w, h) => {
  g.fillStyle = '#f6efdc'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#2a2a2a';
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.fillRect(w / 2 + Math.sin(a) * 50 - 2, h / 2 - Math.cos(a) * 50 - 5, 4, 10); }
  g.strokeStyle = '#2a2a2a'; g.lineCap = 'round';
  g.lineWidth = 6; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + 22, 64 - 18); g.stroke();
  g.lineWidth = 4; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 - 6, 64 - 42); g.stroke();
  g.fillStyle = '#c4202a'; g.beginPath(); g.arc(64, 64, 6, 0, Math.PI * 2); g.fill();
});
const checkTex = tex(64, 64, (g, w, h) => {
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#c4202a' : '#f6efdc'; g.fillRect(x * 16, y * 16, 16, 16); }
});

export const KITCHEN_MATS = {
  fridge: new THREE.MeshStandardMaterial({ color: 0xeee6d2, roughness: 0.35 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xdfe4ea, roughness: 0.15, metalness: 0.9 }),
  clockFace: new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.6 }),
  check: new THREE.MeshStandardMaterial({ map: checkTex, roughness: 0.9 }),
  plateBlue: new THREE.MeshStandardMaterial({ color: 0xf4f4f8, roughness: 0.3 }),
  plateRim: new THREE.MeshStandardMaterial({ color: 0x3a62b8, roughness: 0.3 }),
  carrot: new THREE.MeshStandardMaterial({ color: 0xe8731c, roughness: 0.7 }),
  apple: new THREE.MeshStandardMaterial({ color: 0xc8202a, roughness: 0.4 }),
  sack: new THREE.MeshStandardMaterial({ color: 0xd8c8a0, roughness: 1 }),
};

// fz: face of the front wall (things stand on the -z side of it). RW: half width of the room.
export function buildKitchenExtras(add, room, solids, RW, fz, plates = []) {
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const C = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n);
  const S = (r, w = 12, h = 8) => new THREE.SphereGeometry(r, w, h);
  const thin = { wob: 0, inkT: 0.02 }, tiny = { wob: 0, ink: false }, soft = { wob: 0.015, inkT: 0.02 };

  // --- Old-fashioned rounded fridge ---
  const fx = -21.6, fzc = fz - 0.8;
  add('fridge', B(1.9, 3.3, 1.5), [fx, 1.75, fzc], undefined, soft);
  add('fridge', new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.95, 0.35, 0.75), [fx, 3.4, fzc], undefined, soft); // domed top
  add('dark', B(1.95, 0.05, 0.04), [fx, 2.45, fzc - 0.76], undefined, tiny); // door seam
  add('chrome', B(0.1, 0.7, 0.1), [fx + 0.7, 2.95, fzc - 0.82], undefined, thin);
  add('chrome', B(0.1, 0.9, 0.1), [fx + 0.7, 1.6, fzc - 0.82], undefined, thin);
  add('chrome', B(1.6, 0.06, 0.04), [fx, 0.25, fzc - 0.76], undefined, tiny);
  add('dark', B(1.8, 0.12, 1.4), [fx, 0.06, fzc], undefined, tiny);
  // A child's drawing and a list held on with magnets.
  add('white', B(0.5, 0.65, 0.02), [fx - 0.3, 2.9, fzc - 0.76], [0, 0, 0.06], tiny);
  add('red', S(0.05), [fx - 0.3, 3.2, fzc - 0.78], undefined, tiny);
  add('check', B(0.45, 0.55, 0.02), [fx + 0.1, 1.6, fzc - 0.76], [0, 0, -0.08], tiny);
  add('gold', S(0.05), [fx + 0.1, 1.85, fzc - 0.78], undefined, tiny);
  solids.push([fx - 1, fx + 1, fz - 1.6, fz]);

  // --- China hutch: closed cupboard below, open plate shelves above with mugs on hooks ---
  const hx = -17.2, hd = 1.1, hw = 3.6;
  add('swoodD', B(hw, 1.4, hd), [hx, 0.7, fz - hd / 2], undefined, { wob: 0.01 });
  add('swoodL', B(hw + 0.2, 0.1, hd + 0.15), [hx, 1.45, fz - hd / 2 - 0.05], undefined, thin);
  for (const s of [-1, 1]) {
    add('swoodL', B(hw / 2 - 0.25, 1.0, 0.05), [hx + s * hw / 4, 0.72, fz - hd - 0.01], undefined, thin);
    add('gold', S(0.06, 6, 4), [hx + s * 0.25, 0.85, fz - hd - 0.06], undefined, tiny);
  }
  add('swoodD', B(hw, 3.2, 0.12), [hx, 3.1, fz - 0.08], undefined, { wob: 0.01 }); // back board
  for (const s of [-1, 1]) add('swoodD', B(0.12, 3.2, 0.55), [hx + s * (hw / 2 - 0.06), 3.1, fz - 0.3], undefined, thin);
  add('swoodD', B(hw + 0.3, 0.2, 0.7), [hx, 4.75, fz - 0.33], undefined, thin); // crown
  for (const sy of [2.4, 3.4]) {
    add('swoodL', B(hw - 0.2, 0.07, 0.5), [hx, sy, fz - 0.3], undefined, thin);
    add('swoodD', B(hw - 0.2, 0.05, 0.03), [hx, sy + 0.12, fz - 0.45], undefined, tiny); // plate rail
    for (let i = 0; i < 5; i++) {
      const px = hx - 1.3 + i * 0.65;
      add('plateBlue', C(0.27, 0.27, 0.03, 18).rotateX(Math.PI / 2 - 0.2), [px, sy + 0.3, fz - 0.27], undefined, thin);
      add('plateRim', new THREE.TorusGeometry(0.25, 0.02, 4, 18).rotateX(-0.2), [px, sy + 0.3, fz - 0.25], undefined, tiny);
    }
  }
  for (let i = 0; i < 5; i++) { // mugs hanging under the bottom shelf
    const mx = hx - 1.3 + i * 0.65;
    add('gold', C(0.01, 0.01, 0.12, 4), [mx, 2.27, fz - 0.35], undefined, tiny);
    add(i % 2 ? 'red' : 'white', C(0.11, 0.1, 0.22, 10), [mx, 2.06, fz - 0.35], undefined, thin);
    add(i % 2 ? 'red' : 'white', new THREE.TorusGeometry(0.07, 0.02, 4, 8), [mx + 0.12, 2.06, fz - 0.35], undefined, tiny);
  }
  solids.push([hx - hw / 2, hx + hw / 2, fz - hd, fz]);

  // --- Wall clock between the hutch and the pantry ---
  const cx = -13.6;
  add('swoodD', C(0.62, 0.62, 0.12, 24).rotateX(Math.PI / 2), [cx, 4.6, fz - 0.07], undefined, thin);
  add('clockFace', C(0.52, 0.52, 0.02, 24).rotateX(Math.PI / 2).rotateY(Math.PI), [cx, 4.6, fz - 0.14], undefined, { wob: 0, ink: false, uv: false });

  // --- Pantry rack: sacks of flour and sugar, jars of cookies and candy canes, a stack of tins ---
  const px = -11.2;
  for (const s of [-1, 1]) add('swoodD', B(0.1, 3.6, 0.9), [px + s * 1.25, 1.8, fz - 0.45], undefined, thin);
  for (const y of [0.25, 1.35, 2.45, 3.5]) add('swoodL', B(2.5, 0.08, 0.9), [px, y, fz - 0.45], undefined, thin);
  for (const [dx, k] of [[-0.6, 'sack'], [0.35, 'sack']]) {
    add(k, S(0.42, 12, 8).scale(1, 1.2, 0.8), [px + dx, 0.75, fz - 0.45], undefined, soft);
    add(k, C(0.12, 0.25, 0.25, 8), [px + dx, 1.25, fz - 0.45], undefined, soft);
    add('rope', C(0.13, 0.13, 0.05, 8), [px + dx, 1.18, fz - 0.45], undefined, tiny);
  }
  [['bear', -0.75], ['red', -0.25], ['white', 0.25], ['pine', 0.75]].forEach(([k, dx]) => {
    add('glass', C(0.18, 0.18, 0.55, 12), [px + dx, 1.67, fz - 0.45], undefined, thin);
    add(k, C(0.15, 0.15, 0.35, 10), [px + dx, 1.6, fz - 0.45], undefined, tiny);
    add('swoodD', C(0.19, 0.19, 0.06, 12), [px + dx, 1.97, fz - 0.45], undefined, tiny);
  });
  for (let i = 0; i < 3; i++) add(['red', 'pine', 'gold'][i], C(0.3, 0.3, 0.22, 16), [px - 0.4, 2.6 + i * 0.23, fz - 0.45], undefined, thin);
  for (let i = 0; i < 6; i++) add(i % 2 ? 'red' : 'white', C(0.035, 0.035, 0.6, 6), [px + 0.5 + i * 0.06, 2.8, fz - 0.45], [0, 0, (i - 2.5) * 0.06], tiny);
  add('glass', C(0.22, 0.22, 0.4, 12), [px + 0.65, 2.7, fz - 0.45], undefined, thin);
  solids.push([px - 1.35, px + 1.35, fz - 0.95, fz]);

  // --- Kitchen island in front of the counter, with stools on its far side ---
  const ix = -19.6, iz = fz - 6.6, iw = 2.2, il = 4.6;
  add('swoodD', B(iw - 0.2, 1.0, il - 0.2), [ix, 0.5, iz], undefined, { wob: 0.01 });
  add('swoodL', B(iw + 0.2, 0.16, il + 0.2), [ix, 1.08, iz], undefined, { wob: 0.01 }); // butcher-block top
  for (let i = 0; i < 6; i++) add('swoodD', B(iw + 0.21, 0.02, 0.02), [ix, 1.08, iz - il / 2 + 0.4 + i * 0.75], undefined, tiny);
  for (let i = 0; i < 3; i++) {
    const dz = (i - 1) * 1.45;
    add('swoodL', B(0.05, 0.75, 1.25), [ix - iw / 2 + 0.08, 0.5, iz + dz], undefined, thin);
    add('gold', S(0.05, 6, 4), [ix - iw / 2 + 0.03, 0.75, iz + dz], undefined, tiny);
  }
  add('dark', B(iw - 0.3, 0.1, il - 0.3), [ix, 0.05, iz], undefined, tiny);
  // On top: a cake on a stand, a bowl of apples and a cutting board of carrots with a knife.
  add('white', C(0.08, 0.2, 0.3, 12), [ix, 1.31, iz - 1.3], undefined, thin);
  add('white', C(0.45, 0.45, 0.04, 18), [ix, 1.47, iz - 1.3], undefined, thin);
  add('bear', C(0.38, 0.38, 0.35, 18), [ix, 1.67, iz - 1.3], undefined, thin);
  add('white', C(0.39, 0.39, 0.08, 18), [ix, 1.86, iz - 1.3], undefined, tiny);
  for (let i = 0; i < 6; i++) add('red', S(0.05, 6, 4), [ix + Math.cos(i) * 0.25, 1.92, iz - 1.3 + Math.sin(i) * 0.25], undefined, tiny);
  add('white', new THREE.SphereGeometry(0.4, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), [ix - 0.75, 1.55, iz + 0.2], undefined, thin);
  for (let i = 0; i < 6; i++) add('apple', S(0.13), [ix - 0.75 + Math.cos(i * 1.1) * 0.2, 1.6 + (i > 3 ? 0.12 : 0), iz + 0.2 + Math.sin(i * 1.1) * 0.2], undefined, thin);
  add('swoodL', B(0.8, 0.05, 1.2), [ix + 0.1, 1.19, iz + 1.4], undefined, thin);
  // Keep these loose instead of baking them with the room so they can be picked up.  They use the
  // same orange root and leafy green top as the carrots found in the town fridges.
  const kitchenCarrots = [], carrotRay = new THREE.Raycaster(), carrotTo = new THREE.Vector3();
  // One shape with the colours in it, shared by every carrot, so each is a single mesh.
  const tinted = (geo, color) => {
    const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) c.toArray(a, k * 3);
    return geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  };
  const up = new THREE.Vector3(0, 1, 0);
  const carrotGeo = mergeGeometries([
    tinted(new THREE.ConeGeometry(0.06, 0.55, 10, 3).rotateZ(Math.PI / 2), 0xf07a24),
    ...[[1, 0.5, 0], [1, -0.18, 0.55], [1, 0.08, -0.58]].map((d0) => {
      const d = new THREE.Vector3(...d0).normalize();
      return tinted(new THREE.ConeGeometry(0.025, 0.18, 5).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d)).translate(0.275 + d.x * 0.09, d.y * 0.09, d.z * 0.09), 0x4f9a3c);
    }),
  ]);
  const carrotMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, flatShading: true });
  const inkGeo = new THREE.BufferGeometry().setAttribute('position', carrotGeo.attributes.position.clone()).setIndex(carrotGeo.index);
  for (let k = 0, p = inkGeo.attributes.position, n = carrotGeo.attributes.normal; k < p.count; k++) p.setXYZ(k, p.getX(k) + n.getX(k) * 0.009, p.getY(k) + n.getY(k) * 0.009, p.getZ(k) + n.getZ(k) * 0.009);
  const carrotInk = new THREE.MeshBasicMaterial({ color: 0x141414, side: THREE.BackSide });
  const layCarrot = (x, y, z, ry, size = 1) => {
    const cg = new THREE.Group(), m = new THREE.Mesh(carrotGeo, carrotMat);
    cg.position.set(x, y, z); cg.rotation.y = ry; cg.scale.setScalar(size);
    m.castShadow = true; m.userData.kitchenCarrot = kitchenCarrots.length;
    const ink = new THREE.Mesh(inkGeo, carrotInk); ink.userData.kitchenCarrot = kitchenCarrots.length; ink.userData.noInk = ink.userData.outline = true;
    cg.add(m, ink); room.add(cg); kitchenCarrots.push(cg);
  };
  for (let i = 0; i < 3; i++) layCarrot(ix + 0.1, 1.27, iz + 1.1 + i * 0.22, (i - 1) * 0.2);
  // One or two on every plate of the dining table, leaves towards the seat. Saves know carrots by number: add new ones last.
  plates.forEach(({ x, y, z, a }, i) => {
    const two = i % 2 === 0;
    for (const s of two ? [-1, 1] : [0]) {
      const side = s * 0.1, out = -0.05 + s * 0.02;
      layCarrot(x + Math.cos(a) * out - Math.sin(a) * side, y + 0.055, z + Math.sin(a) * out + Math.cos(a) * side, -a + (two ? s * 0.14 : 0.35), 0.85);
    }
  });
  add('chrome', B(0.05, 0.02, 0.45), [ix + 0.35, 1.23, iz + 1.7], [0, 0.3, 0], tiny);
  solids.push([ix - iw / 2 - 0.1, ix + iw / 2 + 0.1, iz - il / 2 - 0.1, iz + il / 2 + 0.1, 1.16]);
  for (let i = 0; i < 3; i++) {
    const sx = ix + iw / 2 + 0.55, sz = iz + (i - 1) * 1.4;
    add('velvet', C(0.32, 0.3, 0.12, 14), [sx, 0.98, sz], undefined, soft);
    add('swoodD', C(0.06, 0.08, 0.9, 8), [sx, 0.47, sz], undefined, thin);
    add('swoodD', new THREE.TorusGeometry(0.22, 0.025, 4, 12).rotateX(Math.PI / 2), [sx, 0.35, sz], undefined, tiny);
    add('swoodD', C(0.25, 0.28, 0.05, 12), [sx, 0.03, sz], undefined, tiny);
  }
  return {
    at(ray, maxT = 2.6) {
      const visible = kitchenCarrots.filter((c) => c.visible);
      if (!visible.length) return -1;
      carrotRay.set(ray.origin, ray.direction); carrotRay.far = maxT;
      const hit = carrotRay.intersectObjects(visible, true)[0];
      if (hit) return hit.object.userData.kitchenCarrot;
      // Not looking right at one: the one in reach nearest to where the player looks, as long as it's roughly ahead.
      let best = -1, most = 0.78; // cosine of about 39 degrees
      for (const c of visible) {
        const to = c.getWorldPosition(carrotTo).sub(ray.origin), d = to.length();
        if (d > maxT) continue;
        const ahead = to.dot(ray.direction) / (d || 1);
        if (ahead > most) { most = ahead; best = kitchenCarrots.indexOf(c); }
      }
      return best;
    },
    take(i) { if (!kitchenCarrots[i]?.visible) return false; kitchenCarrots[i].visible = false; return true; },
    taken: () => kitchenCarrots.map((c, i) => c.visible ? -1 : i).filter((i) => i >= 0),
    setTaken(list) {
      for (const c of kitchenCarrots) c.visible = true;
      if (Array.isArray(list)) for (const i of list) if (kitchenCarrots[i]) kitchenCarrots[i].visible = false;
    },
  };
}
