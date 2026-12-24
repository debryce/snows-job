import * as THREE from 'three';
import { bake } from './bake.js';
import { tex, wobble, mat } from './townkit.js';

// A black wrought-iron fence in a ring round the presents under the Christmas tree, with an arched double gate held
// shut by a big brass lock. Nobody gets through it until the Workshop Key opens it; then both leaves swing outward.
export const FENCE_R = 7.25;
const GATE_A = -0.316; // the way the gate faces, as an angle round the tree (0 = +z)
const HINGE = 1.08, LEAF = 1.05, SWING = 1.75;
const HALF = 1.2, TOP = 2.6, STEP = 0.29;

export function createTreeFence(scene, cx, cz, heightAt, startOpen = false) {
  let open = startOpen, swing = startOpen ? 1 : 0;
  const root = new THREE.Group(); root.position.set(cx, heightAt(cx, cz), cz); root.userData.noMap = true;
  const iron = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.35, map: tex(64, 64, (g, w) => {
    g.fillStyle = '#24262d'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 70; i++) { // hammered iron
      g.fillStyle = i % 2 ? 'rgba(95,100,118,0.22)' : 'rgba(0,0,0,0.3)';
      g.beginPath(); g.ellipse(Math.random() * w, Math.random() * w, 2 + Math.random() * 4, 1.5 + Math.random() * 3, Math.random() * 3, 0, 7); g.fill();
    }
  }) });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd9a537, roughness: 0.35, metalness: 0.45 });
  const dark = new THREE.MeshBasicMaterial({ color: 0x0c0b0a, side: THREE.DoubleSide });
  const ink = new THREE.MeshBasicMaterial({ color: 0x0c0b0a, side: THREE.BackSide }), snow = mat(0xf4f8fc);
  const Y = new THREE.Vector3(0, 1, 0), V = (x, y, z) => new THREE.Vector3(x, y, z);
  let seed = 77;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;

  const add = (g, geo, m, x, y, z, rot) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); if (rot) o.rotation.set(...rot); g.add(o); return o; };
  const bar = (g, a, b, r) => {
    const d = b.clone().sub(a), o = add(g, new THREE.CylinderGeometry(r, r, d.length(), 6), iron, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    o.quaternion.setFromUnitVectors(Y, d.normalize());
  };
  const spearG = new THREE.ConeGeometry(0.055, 0.2, 4), collarG = new THREE.SphereGeometry(0.04, 6, 4);
  const picket = (g, x, z, top) => { // slightly crooked, with a collar and a spear point
    const lean = V(rnd() * 0.03, 0, rnd() * 0.03);
    bar(g, V(x, 0.02, z), V(x, top, z).add(lean), 0.021);
    add(g, collarG, iron, x + lean.x, top, z + lean.z);
    add(g, spearG, iron, x + lean.x, top + 0.11, z + lean.z, [0, rnd(), 0]);
  };
  const post = (g, x, z, h, r) => {
    const round = (geo, y, t = 0.022) => {
      add(g, geo, iron, x, y, z);
      geo.computeBoundingBox(); const s = geo.boundingBox.getSize(V(0, 0, 0));
      add(g, geo, ink, x, y, z).scale.set(1 + t * 2 / s.x, 1 + t * 2 / s.y, 1 + t * 2 / s.z);
    };
    round(wobble(new THREE.CylinderGeometry(r, r * 1.12, h, 8, 5), 0.012, x * 3 + z), h / 2);
    round(new THREE.CylinderGeometry(r * 1.7, r * 2, 0.16, 8), 0.08);
    round(new THREE.CylinderGeometry(r * 1.6, r * 1.2, 0.08, 8), h);
    round(new THREE.SphereGeometry(r * 1.45, 12, 8), h + r * 1.5);
    add(g, new THREE.SphereGeometry(r * 1.53, 10, 4, 0, Math.PI * 2, 0, 1.05), snow, x, h + r * 1.54, z);
  };

  // ---- The fence: from one gate post all the way round to the other ----
  const fence = new THREE.Group(); root.add(fence);
  const onGate = (x) => V(Math.sin(GATE_A) * FENCE_R + Math.cos(GATE_A) * x, 0, Math.cos(GATE_A) * FENCE_R - Math.sin(GATE_A) * x);
  const PANELS = 19, gap = Math.asin(HALF / FENCE_R), at = [onGate(HALF)];
  for (let i = 1; i < PANELS; i++) {
    const a = GATE_A + gap + (Math.PI * 2 - gap * 2) * i / PANELS;
    at.push(V(Math.sin(a) * FENCE_R, 0, Math.cos(a) * FENCE_R));
    post(fence, at[i].x, at[i].z, 2.35, 0.065);
  }
  at.push(onGate(-HALF));
  const ringG = new THREE.TorusGeometry(0.085, 0.014, 5, 14);
  for (let i = 0; i < PANELS; i++) {
    const a = at[i], b = at[i + 1], len = a.distanceTo(b), n = Math.round(len / STEP), turn = -Math.atan2(b.z - a.z, b.x - a.x);
    for (const y of [0.2, 1.72, 1.94]) bar(fence, a.clone().setY(y + rnd() * 0.03), b.clone().setY(y + rnd() * 0.03), 0.028);
    for (let k = 1; k < n; k++) { const p = a.clone().lerp(b, k / n); picket(fence, p.x, p.z, 2.2 + (k % 2) * 0.14); }
    for (let k = 0; k < n; k++) { const p = a.clone().lerp(b, (k + 0.5) / n); add(fence, ringG, iron, p.x, 1.83, p.z, [0, turn, 0]); }
  }

  // ---- The gate, facing +z in its own space ----
  const gate = new THREE.Group(); gate.name = 'treeGate'; root.add(gate);
  gate.position.copy(onGate(0)); gate.rotation.y = GATE_A;
  for (const s of [-1, 1]) post(gate, s * HALF, 0, 2.75, 0.11);
  // Each leaf turns on its hinge; its parts are laid out in the gate's space. The lock rides on the right one.
  const leaves = [-1, 1].map((s) => {
    const pivot = new THREE.Group(), parts = new THREE.Group(); pivot.name = 'treeGateLeaf';
    pivot.position.x = s * HINGE; parts.position.x = -s * HINGE; pivot.add(parts); gate.add(pivot);
    return { s, pivot, parts };
  });
  const arch = (x) => 2.1 + 0.6 * Math.cos(x / HALF * Math.PI / 2);
  for (const { s, parts: gate } of leaves) {
    const x0 = s * 0.04, x1 = s * 1.05, pts = [];
    for (let i = 0; i <= 10; i++) { const x = x0 + (x1 - x0) * i / 10; pts.push(V(x, arch(x), 0)); }
    add(gate, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.036, 6), iron, 0, 0, 0);
    for (const x of [x0, x1]) bar(gate, V(x, 0.08, 0), V(x, arch(x), 0), 0.036);
    for (const y of [0.12, 0.85, 1.45]) bar(gate, V(x0, y, 0), V(x1, y, 0), 0.028);
    for (let k = 1; k < 5; k++) { const x = x0 + (x1 - x0) * k / 5; picket(gate, x, 0, arch(x) + 0.08); }
    for (const y of [0.45, 1.95]) add(gate, new THREE.CylinderGeometry(0.06, 0.06, 0.16, 8), iron, s * 1.08, y, 0); // hinges
    // Curling scrolls between the two upper rails.
    for (const [x, f] of [[0.42, 1], [0.8, -1]]) {
      const c = [];
      for (let i = 0; i <= 26; i++) { const t = i / 26, a = t * Math.PI * 3.4, r = 0.21 * (1 - t * 0.8); c.push(V(s * x + Math.cos(a) * r * f, 1.15 + Math.sin(a) * r, 0.03)); }
      add(gate, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), 34, 0.017, 5), iron, 0, 0, 0);
    }
  }
  { // The lock: a chunky brass case over the join, riveted, with a keyhole on both faces.
    const y = 1.15, w = 0.4, h = 0.5, d = 0.2, gate = leaves[1].parts;
    add(gate, wobble(new THREE.BoxGeometry(w, h, d, 3, 3, 1), 0.012, 5), brass, 0, y, 0);
    add(gate, wobble(new THREE.BoxGeometry(w + 0.05, h + 0.05, d + 0.04, 3, 3, 1), 0.012, 5), ink, 0, y, 0);
    const slot = new THREE.Shape();
    slot.moveTo(-0.022, 0); slot.lineTo(-0.045, -0.15); slot.lineTo(0.045, -0.15); slot.lineTo(0.022, 0); slot.closePath();
    for (const s of [-1, 1]) {
      const z = s * (d / 2 + 0.022);
      add(gate, new THREE.TorusGeometry(0.115, 0.016, 6, 20), iron, 0, y, z);
      add(gate, new THREE.CircleGeometry(0.05, 14), dark, 0, y + 0.035, z);
      add(gate, new THREE.ShapeGeometry(slot), dark, 0, y + 0.03, z);
      for (const rx of [-1, 1]) for (const ry of [-1, 1]) add(gate, new THREE.SphereGeometry(0.024, 8, 6), iron, rx * 0.155, y + ry * 0.2, z - s * 0.008);
      for (const rx of [-1, 1]) add(gate, new THREE.TorusGeometry(0.085, 0.017, 6, 16), brass, rx * 0.34, y - 0.02, s * 0.05, [0.12 * s, 0, 0]); // pull rings
    }
  }
  bake(gate); bake(fence); for (const l of leaves) bake(l.parts);
  const pose = () => { const k = swing * swing * (3 - 2 * swing); for (const l of leaves) l.pivot.rotation.y = l.s * SWING * k; };
  pose();
  root.traverse((o) => { o.userData.noInk = true; });
  scene.add(root);

  const front = onGate(0), sinA = Math.sin(GATE_A), cosA = Math.cos(GATE_A);
  function pushOpen(p, radius) {
    const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
    if (d > FENCE_R + 2 + radius || d < FENCE_R - 1 - radius) return;
    // In the gate's own space: x across the opening, z outward from it.
    let x = dx * cosA - dz * sinA, z = dx * sinA + dz * cosA - FENCE_R;
    const way = HINGE - 0.04 - radius, band = 0.1 + radius;
    if (z > -2 && Math.abs(x) < HALF) {
      if (Math.abs(z) < band) x = Math.max(-way, Math.min(way, x));
    } else if (Math.abs(d - FENCE_R) < band) {
      const k = (d >= FENCE_R ? FENCE_R + band : FENCE_R - band) / d;
      x *= k; z = (z + FENCE_R) * k - FENCE_R;
    }
    for (const { s, pivot } of leaves) { // the swung-out leaves
      const a = pivot.rotation.y, ux = -s * Math.cos(a), uz = s * Math.sin(a);
      const t = Math.max(0, Math.min(LEAF, (x - s * HINGE) * ux + z * uz));
      const ex = x - s * HINGE - ux * t, ez = z - uz * t, e = Math.hypot(ex, ez), r = radius + 0.05;
      if (e < r && e > 1e-4) { x += ex / e * (r - e); z += ez / e * (r - e); }
    }
    z += FENCE_R;
    p.x = cx + x * cosA + z * sinA; p.z = cz - x * sinA + z * cosA;
  }
  return {
    get open() { return open; },
    unlock() { if (open) return false; open = true; return true; },
    restore(on = true) { open = on; swing = on ? 1 : 0; pose(); }, // straight to open or shut, no swinging
    // For every creature: the whole ring is off limits, whether the gate is open or not.
    keepOut(p, radius) {
      const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz), min = FENCE_R + 0.1 + radius;
      if (d >= min) return;
      if (d < 0.001) { p.x = cx + sinA * min; p.z = cz + cosA * min; return; }
      p.x = cx + dx / d * min; p.z = cz + dz / d * min;
    },
    update(dt) { if (open && swing < 1) { swing = Math.min(1, swing + dt / 1.1); pose(); } },
    // Shut tight, whatever is at the ring or inside it is put back outside. Once open, only the bars and leaves are solid.
    pushOut(p, radius, feet = -Infinity) {
      if (feet >= root.position.y + TOP) return;
      if (open) { pushOpen(p, radius); return; }
      const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz), min = FENCE_R + 0.1 + radius;
      if (d >= min) return;
      if (d < 0.001) { p.x = cx + Math.sin(GATE_A) * min; p.z = cz + Math.cos(GATE_A) * min; return; }
      p.x = cx + dx / d * min; p.z = cz + dz / d * min;
    },
    inside: (p) => Math.hypot(p.x - cx, p.z - cz) < FENCE_R,
    nearGate: (p) => Math.hypot(p.x - cx - front.x, p.z - cz - front.z) < 1.9 && Math.abs(p.y - root.position.y) < 4,
  };
}
