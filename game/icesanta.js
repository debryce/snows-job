import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tex } from './townkit.js';

// A carved ice sculpture of Santa striking the classic "contemplating the skull" pose, except he
// holds a wrapped present up at arm's length and gazes at it, other fist on his hip.
// The figure is built from smooth parts merged into one mesh plus an ink shell (2 draw calls).

const iceTex = tex(256, 256, (g, w, h) => {
  g.fillStyle = '#bfeaf4'; g.fillRect(0, 0, w, h);
  let s = 29;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 160; i++) { // cloudy frost inside the ice
    g.fillStyle = `rgba(${235 + r() * 20},${248},${255},${0.12 + r() * 0.2})`;
    g.beginPath(); g.arc(r() * w, r() * h, 3 + r() * 16, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 70; i++) { // deeper blue pockets
    g.fillStyle = `rgba(90,175,210,${0.08 + r() * 0.12})`;
    g.beginPath(); g.arc(r() * w, r() * h, 2 + r() * 9, 0, Math.PI * 2); g.fill();
  }
  for (let v = 0; v < 14; v++) { // chisel marks and hairline cracks
    g.strokeStyle = v % 2 ? `rgba(255,255,255,${0.35 + r() * 0.3})` : `rgba(70,150,190,${0.2 + r() * 0.2})`;
    g.lineWidth = 0.6 + r() * 1.3;
    let x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 50; y += (r() - 0.5) * 50; g.lineTo(x, y); }
    g.stroke();
  }
});
const ICE = new THREE.MeshPhysicalMaterial({
  map: iceTex, color: 0xd6f4fb, roughness: 0.14, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.08,
  emissive: 0x2a6f8a, emissiveIntensity: 0.18,
});
const INK = new THREE.MeshBasicMaterial({ color: 0x16242c, side: THREE.BackSide });

export function buildIceSanta(scene, x, y, z, ry = 0, scale = 1.25) {
  const parts = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  let xf = null; // extra transform for a group of parts (the turned head)
  const push = (geo) => { if (!geo.index) geo = mergeGeometries([geo]); if (xf) geo.applyMatrix4(xf); parts.push(geo); };
  const put = (geo, [px, py, pz], [rx, ry2, rz] = [0, 0, 0], [sx, sy, sz] = [1, 1, 1]) =>
    push(geo.applyMatrix4(m4.compose(p.set(px, py, pz), q.setFromEuler(e.set(rx, ry2, rz)), sc.set(sx, sy, sz))));
  const S = (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h);
  const ring = (R, t) => new THREE.TorusGeometry(R, t, 10, 36).rotateX(Math.PI / 2);
  const lathe = (pts, n = 40, a0 = 0, a = Math.PI * 2) => new THREE.LatheGeometry(pts.map(([r, yy]) => new THREE.Vector2(r, yy)), n, a0, a);
  const up = new THREE.Vector3(0, 1, 0);
  const limb = (a, b, r0, r1) => {
    const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), d = Bv.clone().sub(A), len = d.length();
    const g = new THREE.CylinderGeometry(r1, r0, len, 18, 1, true).translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())).translate(A.x, A.y, A.z);
    push(g); put(S(r0, 16, 12), a); put(S(r1, 16, 12), b);
  };
  // A fur cuff ringed around a limb at point b, facing along a→b.
  const cuff = (a, b, R, t) => {
    const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize();
    const g = new THREE.TorusGeometry(R, t, 10, 30).rotateX(Math.PI / 2);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d)).translate(...b);
    push(g);
  };

  // ---- Legs in a relaxed stance: right leg takes the weight, left foot steps forward ----
  for (const [s, fz, turn] of [[-1, 0.28, -0.25], [1, -0.05, 0.12]]) {
    put(S(0.22), [s * 0.32, 0.13, fz + 0.14], [0, turn, 0], [1, 0.62, 1.55]);
    put(lathe([[0, 0], [0.23, 0], [0.22, 0.25], [0.2, 0.5], [0, 0.5]], 24), [s * 0.32, 0.05, fz]);
    put(ring(0.23, 0.08), [s * 0.32, 0.56, fz]);
    put(lathe([[0, 0], [0.22, 0], [0.24, 0.2], [0.27, 0.45], [0, 0.5]], 24), [s * 0.32, 0.6, fz * 0.6]);
  }

  // ---- Coat with belt, buckle, fur hem and placket ----
  const coat = [[0, 0.95], [0.8, 0.95], [0.88, 1.08], [0.94, 1.35], [0.98, 1.65], [0.96, 1.95], [0.88, 2.2], [0.74, 2.45], [0.56, 2.65], [0.36, 2.8], [0.2, 2.86], [0, 2.87]];
  put(lathe(coat, 48), [0, 0, 0], undefined, [1, 1, 0.84]);
  put(ring(0.83, 0.11), [0, 0.98, 0], undefined, [1, 1, 0.84]);
  put(lathe([[0.99, 1.53], [1.0, 1.55], [1.0, 1.77], [0.99, 1.79]], 48), [0, 0, 0], undefined, [1, 1, 0.84]);
  put(new THREE.TorusGeometry(0.17, 0.045, 8, 4), [0, 1.66, 0.86], [0, 0, Math.PI / 4], [1.15, 0.9, 1]);
  put(new THREE.BoxGeometry(0.06, 0.1, 0.04), [0, 1.66, 0.87]);
  put(lathe(coat.slice(1, 10).map(([r, yy]) => [r + 0.05, yy]), 6, -0.12, 0.24), [0, 0, 0], undefined, [1, 1, 0.84]);
  for (const [yy, bz] of [[2.0, 0.84], [2.3, 0.74]]) put(S(0.06, 12, 8), [0, yy, bz]); // half sunk into the placket
  put(ring(0.42, 0.14), [0, 2.78, 0.02]);

  // ---- Left arm raised forward, holding the present up at arm's length ----
  const lSh = [-0.74, 2.47, 0], lEl = [-1.08, 2.42, 0.5], lWr = [-0.86, 2.82, 0.98];
  put(S(0.31), [-0.72, 2.45, 0]);
  limb([-0.78, 2.45, 0], lEl, 0.21, 0.18);
  limb(lEl, lWr, 0.18, 0.15);
  cuff(lEl, lWr, 0.16, 0.07);
  // Open palm turned up, fingers curling around the bottom of the box, thumb up its side.
  const hand = [-0.82, 2.92, 1.07];
  put(S(0.17), hand, [0.2, 0, 0.1], [1.15, 0.5, 1.05]);
  for (let f = 0; f < 4; f++) {
    const fx = hand[0] + 0.15, fz = hand[2] - 0.1 + f * 0.075;
    put(new THREE.CapsuleGeometry(0.038, 0.1, 4, 8), [fx, hand[1] + 0.07, fz], [0, 0, -0.5]);
  }
  put(new THREE.CapsuleGeometry(0.045, 0.12, 4, 8), [hand[0] - 0.02, hand[1] + 0.12, hand[2] + 0.17], [0.6, 0, 0]);
  // The present: a box with crossed ribbons, a looping bow and trailing ribbon tails.
  {
    const bx = hand[0], by = hand[1] + 0.3, bz = hand[2], b = 0.46, rot = [0.12, 0.35, -0.08];
    const box = new THREE.Group(); box.position.set(bx, by, bz); box.rotation.set(...rot); box.updateMatrix();
    const inBox = (geo, pos, r = [0, 0, 0], s = [1, 1, 1]) => {
      geo.applyMatrix4(m4.compose(p.set(...pos), q.setFromEuler(e.set(...r)), sc.set(...s)));
      geo.applyMatrix4(box.matrix); push(geo);
    };
    inBox(new THREE.BoxGeometry(b, b, b, 2, 2, 2), [0, 0, 0]);
    inBox(new THREE.BoxGeometry(b + 0.06, b * 0.2 + 0.02, b + 0.06), [0, b * 0.36, 0]); // lid
    inBox(new THREE.BoxGeometry(0.08, b + 0.04, b + 0.04), [0, 0.01, 0]);
    inBox(new THREE.BoxGeometry(b + 0.04, b + 0.04, 0.08), [0, 0.01, 0]);
    inBox(new THREE.BoxGeometry(0.09, 0.025, b + 0.1), [0, b * 0.47 + 0.012, 0]);
    inBox(new THREE.BoxGeometry(b + 0.1, 0.025, 0.09), [0, b * 0.47 + 0.012, 0]);
    const top = b * 0.5 + 0.06;
    for (const s of [-1, 1]) {
      inBox(new THREE.TorusGeometry(0.1, 0.03, 8, 18), [s * 0.1, top + 0.06, 0], [0, 0, s * 0.55], [1.2, 0.9, 0.55]);
      inBox(new THREE.CapsuleGeometry(0.025, 0.16, 3, 6).scale(1.5, 1, 0.5), [s * 0.08, top - 0.02, 0.09], [0.4, 0, s * -1.1]);
    }
    inBox(S(0.055, 12, 8), [0, top + 0.02, 0]);
  }

  // ---- Right fist planted on the hip, elbow out ----
  put(S(0.31), [0.72, 2.45, 0]);
  limb([0.78, 2.45, 0], [1.24, 1.98, -0.16], 0.21, 0.18);
  limb([1.24, 1.98, -0.16], [0.96, 1.72, 0.3], 0.18, 0.16);
  cuff([1.24, 1.98, -0.16], [0.96, 1.72, 0.3], 0.17, 0.07);
  put(S(0.16), [0.9, 1.68, 0.38], [0, -0.4, 0], [0.9, 1.05, 0.8]);
  for (let f = 0; f < 4; f++) put(S(0.045, 10, 8), [0.86 + f * 0.02, 1.6 + f * 0.05, 0.5]); // knuckles

  // ---- Head turned toward the present and tipped forward, deep in thought ----
  const hy = 3.27, neck = new THREE.Vector3(0, 2.86, 0.02);
  xf = new THREE.Matrix4().makeTranslation(neck.x, neck.y, neck.z)
    .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.12, -0.62, 0.08, 'YXZ')))
    .multiply(new THREE.Matrix4().makeTranslation(-neck.x, -neck.y, -neck.z));
  put(S(0.42), [0, hy, 0.05]);
  put(S(0.44), [0, hy - 0.12, -0.08], undefined, [1.05, 0.85, 0.92]);
  for (const s of [-1, 1]) {
    put(S(0.13), [s * 0.2, hy - 0.08, 0.36]);
    put(S(0.06, 12, 10), [s * 0.14, hy + 0.1, 0.41], undefined, [1, 0.6, 0.5]);       // heavy lids
    put(S(0.07, 12, 8), [s * 0.15, hy + 0.19, 0.39], [0, 0, s * 0.18], [1.7, 0.55, 0.7]); // furrowed brows
    put(S(0.1, 12, 10), [s * 0.42, hy, 0.02], undefined, [0.45, 1, 0.75]);           // ears
  }
  put(S(0.11), [0, hy - 0.02, 0.47], undefined, [1, 0.9, 1.05]);
  for (const s of [-1, 1]) {
    put(S(0.12), [s * 0.14, hy - 0.16, 0.44], [0, s * 0.3, s * 0.35], [1.7, 0.6, 0.7]);
    put(S(0.06), [s * 0.31, hy - 0.11, 0.37]);
  }
  const beard = [[0.37, hy - 0.08], [0.43, hy - 0.3], [0.42, hy - 0.55], [0.34, hy - 0.8], [0.2, hy - 0.98], [0, hy - 1.05]];
  put(lathe(beard, 24, -Math.PI / 2, Math.PI), [0, 0, 0.16], undefined, [1, 1, 0.72]);
  const beardR = (yy) => { for (let i = 1; i < beard.length; i++) { const [r0, y0] = beard[i - 1], [r1, y1] = beard[i]; if (yy <= y0 && yy >= y1) return r0 + (r1 - r0) * (y0 - yy) / (y0 - y1); } return 0; };
  for (let row = 0; row < 6; row++) {
    const yy = hy - 0.32 - row * 0.12, r = beardR(yy), n = 7 - row;
    for (let i = 0; i < n; i++) {
      const a = (n > 1 ? i / (n - 1) - 0.5 : 0) * 1.9 + (row % 2) * 0.12;
      put(S(0.075, 10, 8), [Math.sin(a) * r, yy, 0.16 + Math.cos(a) * r * 0.72 + 0.01]);
    }
  }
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
  xf = null;

  for (const g of parts) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  const fig = mergeGeometries(parts);
  const ink = fig.clone(), ip = ink.attributes.position, nn = ink.attributes.normal;
  for (let i = 0; i < ip.count; i++) ip.setXYZ(i, ip.getX(i) + nn.getX(i) * 0.025, ip.getY(i) + nn.getY(i) * 0.025, ip.getZ(i) + nn.getZ(i) * 0.025);
  const statue = new THREE.Group();
  statue.add(new THREE.Mesh(fig, ICE), new THREE.Mesh(ink, INK));
  statue.traverse((c) => { c.userData.noInk = true; });
  statue.position.set(x, y, z);
  statue.rotation.y = ry;
  statue.scale.setScalar(scale);
  scene.add(statue);
  return statue;
}
