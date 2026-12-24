import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tex } from './townkit.js';

// A white marble statue of Santa on a plinth in the entrance hall, facing the front door (+z).
// The figure is sculpted from smooth lathed and rounded parts and kept as its own smooth-shaded mesh
// (the room's merged scenery is flat-shaded, which made the round forms look like faceted circles).

const marbleTex = tex(256, 256, (g, w, h) => {
  g.fillStyle = '#f2f0ec'; g.fillRect(0, 0, w, h);
  let s = 11;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${200 + r() * 40},${200 + r() * 40},${205 + r() * 40},0.25)`; g.beginPath(); g.arc(r() * w, r() * h, 4 + r() * 18, 0, Math.PI * 2); g.fill(); }
  for (let v = 0; v < 9; v++) { // grey veins
    g.strokeStyle = `rgba(120,120,135,${0.2 + r() * 0.25})`; g.lineWidth = 0.6 + r() * 1.2;
    let x = r() * w, y = 0; g.beginPath(); g.moveTo(x, y);
    while (y < h) { x += (r() - 0.5) * 30; y += 8 + r() * 14; g.lineTo(x, y); }
    g.stroke();
  }
});
const plaqueTex = tex(256, 80, (g, w, h) => {
  g.fillStyle = '#d9a93a'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#8a6418'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = '#5a3e0c'; g.font = 'bold 30px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('S. CLAUS', w / 2, h / 2 - 8); g.font = 'italic 14px Georgia, serif'; g.fillText('Est. long, long ago', w / 2, h / 2 + 20);
});

export const STATUE_MATS = {
  marbleD: new THREE.MeshStandardMaterial({ map: marbleTex, color: 0xcfcac4, roughness: 0.3 }),
  plaque: new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.35, metalness: 0.5 }),
};
const MARBLE = new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.28, metalness: 0.02 });
const INK = new THREE.MeshBasicMaterial({ color: 0x141414, side: THREE.BackSide });

export function buildSantaStatue(add, room, solids, x, z) {
  // --- Plinth (merged room scenery) ---
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const o = { wob: 0, inkT: 0.02 };
  // A low, short base so the big figure is the star.
  add('marbleD', B(2.7, 0.12, 2.7), [x, 0.06, z], undefined, o);
  add('marbleD', B(2.45, 0.4, 2.45), [x, 0.32, z], undefined, o);
  add('marbleD', B(2.6, 0.1, 2.6), [x, 0.57, z], undefined, o);

  // --- The figure: smooth pieces merged into one mesh, plus a normal-pushed ink shell ---
  const parts = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  const put = (geo, [px, py, pz], [rx, ry, rz] = [0, 0, 0], [sx, sy, sz] = [1, 1, 1]) => {
    if (!geo.index) geo = mergeGeometries([geo]); // keep everything indexed for merging
    parts.push(geo.applyMatrix4(m4.compose(p.set(px, py, pz), q.setFromEuler(e.set(rx, ry, rz)), sc.set(sx, sy, sz))));
  };
  const S = (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h);
  const ring = (R, t) => new THREE.TorusGeometry(R, t, 10, 36).rotateX(Math.PI / 2);
  const lathe = (pts, n = 40, a0 = 0, a = Math.PI * 2) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n, a0, a);
  // A rounded limb between two points, with ball joints at both ends.
  const up = new THREE.Vector3(0, 1, 0);
  const limb = (a, b, r0, r1) => {
    const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), d = Bv.clone().sub(A), len = d.length();
    const g = new THREE.CylinderGeometry(r1, r0, len, 18, 1, true).translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())).translate(A.x, A.y, A.z);
    parts.push(g); put(S(r0, 16, 12), a); put(S(r1, 16, 12), b);
  };

  // Boots with fold-over cuffs, then trouser legs.
  for (const s of [-1, 1]) {
    put(S(0.22), [s * 0.3, 0.13, 0.14], [0, s * 0.1, 0], [1, 0.62, 1.55]);
    put(lathe([[0, 0], [0.23, 0], [0.22, 0.25], [0.2, 0.5], [0, 0.5]], 24), [s * 0.3, 0.05, 0]);
    put(ring(0.23, 0.08), [s * 0.3, 0.56, 0]);
    put(lathe([[0, 0], [0.22, 0], [0.24, 0.2], [0.27, 0.45], [0, 0.5]], 24), [s * 0.3, 0.6, 0]);
  }
  // Coat: a lathed body that flares to the hem and rounds over the belly, slightly oval.
  const coat = [[0, 0.95], [0.8, 0.95], [0.88, 1.08], [0.94, 1.35], [0.98, 1.65], [0.96, 1.95], [0.88, 2.2], [0.74, 2.45], [0.56, 2.65], [0.36, 2.8], [0.2, 2.86], [0, 2.87]];
  put(lathe(coat, 48), [0, 0, 0], undefined, [1, 1, 0.84]);
  put(ring(0.83, 0.11), [0, 0.98, 0], undefined, [1, 1, 0.84]);              // fur hem
  put(lathe([[0.99, 1.53], [1.0, 1.55], [1.0, 1.77], [0.99, 1.79]], 48), [0, 0, 0], undefined, [1, 1, 0.84]); // belt
  put(new THREE.TorusGeometry(0.17, 0.045, 8, 4), [0, 1.66, 0.86], [0, 0, Math.PI / 4], [1.15, 0.9, 1]); // buckle
  put(new THREE.BoxGeometry(0.06, 0.1, 0.04), [0, 1.66, 0.87]);
  // Fur placket down the front: a thin slice of the coat profile, pushed out a little.
  put(lathe(coat.slice(1, 10).map(([r, y]) => [r + 0.05, y]), 6, -0.12, 0.24), [0, 0, 0], undefined, [1, 1, 0.84]);
  for (const [y, bz] of [[2.0, 0.84], [2.3, 0.74]]) put(S(0.06, 12, 8), [0, y, bz]); // buttons, half sunk into the placket
  put(ring(0.42, 0.14), [0, 2.78, 0.02]);                                     // fur collar
  // Right arm waving high, left hand resting on the belly.
  put(S(0.31), [0.72, 2.45, 0]);
  limb([0.78, 2.45, 0], [1.12, 2.92, 0.08], 0.21, 0.18);
  limb([1.12, 2.92, 0.08], [1.18, 3.38, 0.14], 0.18, 0.16);
  put(ring(0.17, 0.07), [1.18, 3.38, 0.14], [0, 0, -0.12]);
  put(S(0.15), [1.19, 3.56, 0.15], [0, 0, -0.1], [0.85, 1.2, 0.6]);           // mitten
  put(S(0.07), [1.06, 3.5, 0.18], [0, 0, 0.6], [0.8, 1.3, 0.8]);             // thumb
  put(S(0.31), [-0.72, 2.45, 0]);
  limb([-0.78, 2.42, 0], [-1.0, 1.95, 0.32], 0.21, 0.18);
  limb([-1.0, 1.95, 0.32], [-0.6, 1.88, 0.78], 0.18, 0.16);
  put(ring(0.17, 0.07), [-0.62, 1.88, 0.77], [0, 0, Math.PI / 2], [1, 1, 1]);
  put(S(0.16), [-0.42, 1.9, 0.86], undefined, [1.1, 0.85, 0.65]);            // hand on belly
  // Head: face, hair at the back, cheeks, nose, eyes, brows.
  const hy = 3.27;
  put(S(0.42), [0, hy, 0.05]);
  put(S(0.44), [0, hy - 0.12, -0.08], undefined, [1.05, 0.85, 0.92]);        // hair
  for (const s of [-1, 1]) {
    put(S(0.13), [s * 0.2, hy - 0.08, 0.36]);                                   // cheeks
    put(S(0.06, 12, 10), [s * 0.14, hy + 0.1, 0.41], undefined, [1, 0.7, 0.5]); // eyes (lids)
    put(S(0.07, 12, 8), [s * 0.15, hy + 0.2, 0.39], [0, 0, s * -0.25], [1.7, 0.55, 0.7]); // bushy brows
  }
  put(S(0.11), [0, hy - 0.02, 0.47], undefined, [1, 0.9, 1.05]);             // nose
  // Moustache: two swooping lobes curling up at the ends.
  for (const s of [-1, 1]) {
    put(S(0.12), [s * 0.14, hy - 0.16, 0.44], [0, s * 0.3, s * 0.35], [1.7, 0.6, 0.7]);
    put(S(0.06), [s * 0.31, hy - 0.11, 0.37]);
  }
  // Beard: a front half-lathe flowing down over the collar, covered in rows of curls.
  const beard = [[0.37, hy - 0.08], [0.43, hy - 0.3], [0.42, hy - 0.55], [0.34, hy - 0.8], [0.2, hy - 0.98], [0, hy - 1.05]];
  put(lathe(beard, 24, -Math.PI / 2, Math.PI), [0, 0, 0.16], undefined, [1, 1, 0.72]);
  const beardR = (y) => { for (let i = 1; i < beard.length; i++) { const [r0, y0] = beard[i - 1], [r1, y1] = beard[i]; if (y <= y0 && y >= y1) return r0 + (r1 - r0) * (y0 - y) / (y0 - y1); } return 0; };
  for (let row = 0; row < 6; row++) {
    const y = hy - 0.32 - row * 0.12, r = beardR(y), n = 7 - row;
    for (let i = 0; i < n; i++) {
      const a = (n > 1 ? i / (n - 1) - 0.5 : 0) * 1.9 + (row % 2) * 0.12;
      put(S(0.075, 10, 8), [Math.sin(a) * r, y, 0.16 + Math.cos(a) * r * 0.72 + 0.01]);
    }
  }
  // Floppy hat: a lathed cone bent back and to one side, fur brim and a pompom.
  const hat = lathe([[0.44, 0], [0.38, 0.25], [0.28, 0.55], [0.16, 0.85], [0.06, 1.08], [0, 1.12]], 28);
  const hp = hat.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    const t = hp.getY(i) / 1.12;
    hp.setXYZ(i, hp.getX(i) + 0.15 * t * t, hp.getY(i) * (1 - 0.2 * t * t), hp.getZ(i) - 0.6 * t * t);
  }
  hat.computeVertexNormals();
  put(hat, [0, hy + 0.22, 0]);
  put(ring(0.44, 0.13), [0, hy + 0.22, 0.02], [0.08, 0, 0]);
  put(S(0.15), [0.15, hy + 0.22 + 1.12 * 0.8, -0.6]);

  // Keep only the shared attributes, merge, and build the outline from vertices pushed along their normals.
  for (const g of parts) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  const fig = mergeGeometries(parts);
  const ink = fig.clone(), ip = ink.attributes.position, nn = ink.attributes.normal;
  for (let i = 0; i < ip.count; i++) ip.setXYZ(i, ip.getX(i) + nn.getX(i) * 0.025, ip.getY(i) + nn.getY(i) * 0.025, ip.getZ(i) + nn.getZ(i) * 0.025);
  const statue = new THREE.Group();
  statue.add(new THREE.Mesh(fig, MARBLE), new THREE.Mesh(ink, INK));
  statue.traverse((c) => { c.userData.noInk = true; });
  statue.position.set(x, 0.62, z);
  statue.scale.setScalar(1.6); // larger than life, but clear of the ceiling beams
  room.add(statue);
  solids.push([x - 1.6, x + 1.6, z - 1.4, z + 1.4]); // the wide coat overhangs the base
}
