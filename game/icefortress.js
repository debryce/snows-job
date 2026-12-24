import * as THREE from 'three';
import { wobble, mat, tex } from './townkit.js';
import { ROOM } from './room.js';

// One huge ice fortress against the western glass, a single solid piece of ice: a thick shell whose outside
// grows great spikes straight out of its own surface, and whose inside is a smooth vaulted hall. A fanged
// doorway (the mouth) faces the middle of the globe.
export const ICE_FORT = { x: -89, z: -25, a: 10.5, b: 8.4 }; // a: half-length along the glass, b: half-depth toward the middle
// The bench outside where a penguin sits: u metres out of the door, t to the side, with its seat height.
export const ICE_BENCH = { u: 14.4, t: 3.4, seat: 0.46 };

export function buildIceFortress(root, add, heightAt) {
  const F = ICE_FORT;
  const d0 = Math.hypot(F.x, F.z);
  const ux = -F.x / d0, uz = -F.z / d0; // toward the middle (the doorway side)
  const tx = -uz, tz = ux;              // along the glass
  const toWorld = (lu, lt) => [F.x + ux * lu + tx * lt, F.z + uz * lu + tz * lt];
  const M = {
    shell: mat(0x8fdcf0, { roughness: 0.18, metalness: 0.05, emissive: 0x1b5a6e, emissiveIntensity: 0.55, side: THREE.DoubleSide, flatShading: true }),
    spike: mat(0x7fd3ea, { roughness: 0.15, emissive: 0x174f62, emissiveIntensity: 0.5, flatShading: true }),
    spikeDark: mat(0x3fa9c8, { roughness: 0.2, emissive: 0x0f3d4d, emissiveIntensity: 0.5, flatShading: true }),
    spikePale: mat(0xc4eef5, { roughness: 0.35, emissive: 0x2a6070, emissiveIntensity: 0.4, flatShading: true }),
    floor: mat(0xb5e8f2, { roughness: 0.08, metalness: 0.1, emissive: 0x1d4f5c, emissiveIntensity: 0.4 }),
    ink: new THREE.MeshBasicMaterial({ color: 0x17191c, side: THREE.BackSide }),
  };
  const g = new THREE.Group();
  g.position.set(F.x, 0, F.z);
  g.rotation.y = Math.atan2(-uz, ux); // local +x = toward the middle, local +z = along the glass
  root.add(g);
  g.updateMatrixWorld(true);

  let seed = 9137;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s) - 0.5; };

  // --- The shell. Walls up to WALL, then a roof climbing to TOP. ---
  const NP = 144, NS = 48, WALL = 8.5, TOP = 34, DOOR_W = 2.1, DOOR_H = 5;
  const profile = (s) => {
    if (s <= 0.3) return [1 - s * 0.12, s / 0.3 * WALL];
    const t = (s - 0.3) / 0.7;
    return [0.964 * Math.pow(1 - t, 1.25), WALL + (TOP - WALL) * Math.pow(t, 0.85)];
  };
  // Undisplaced outer surface point and its horizontal outward direction.
  const basePoint = (i, j) => {
    const phi = (i % NP) / NP * Math.PI * 2, [R, y] = profile(j / NS);
    const jit = 1 + hash(i % NP, j) * 0.05;
    return new THREE.Vector3(F.b * R * jit * Math.cos(phi), j === 0 ? -0.6 : y, F.a * R * jit * Math.sin(phi));
  };
  const outH = (phi) => new THREE.Vector3(Math.cos(phi) / F.b, 0, Math.sin(phi) / F.a).normalize();
  const inDoor = (i, j) => {
    const phi = i / NP * Math.PI * 2, [R, y] = profile(j / NS);
    return Math.cos(phi) > 0 && Math.abs(F.a * R * Math.sin(phi)) < DOOR_W && y < DOOR_H;
  };

  // Spikes grown out of the outer surface: each one pulls a patch of the surface out to a sharp point.
  const spikes = []; // [centre (Vector3), direction, height, base radius]
  const addSpike = (i, j, h, w, up) => {
    const c = basePoint(i, j), phi = (i % NP) / NP * Math.PI * 2;
    const dir = outH(phi).multiplyScalar(1 - up).add(new THREE.Vector3(0, up, 0)).normalize();
    // Keep every tip inside the glass.
    for (let k = 0; k < 6; k++) {
      const tip = g.localToWorld(c.clone().addScaledVector(dir, h));
      if (Math.hypot(tip.x, tip.z) < ROOM.radiusAt(tip.y) - 2.5) break;
      h *= 0.8;
    }
    spikes.push([c, dir, h, w]);
  };
  const doorish = (i, j) => { const phi = i / NP * Math.PI * 2; return Math.cos(phi) > 0.8 && j < 20; };
  for (let k = 0; k < 30; k++) { // round the walls, leaning out
    const i = Math.round(k / 30 * NP + rnd() * 3) % NP, j = 4 + Math.floor(rnd() * 10);
    if (doorish(i, j)) continue;
    const h = 4 + rnd() * 9;
    addSpike(i, j, h, h * (0.28 + rnd() * 0.08), 0.45 + rnd() * 0.3);
  }
  for (let k = 0; k < 34; k++) { // bursting out of the roof, pointing up
    const i = Math.floor(rnd() * NP), j = 16 + Math.floor(rnd() * 26);
    if (doorish(i, j)) continue;
    const h = (7 + rnd() * 14) * (1 - (j - 16) / 26 * 0.35);
    addSpike(i, j, h, h * (0.24 + rnd() * 0.08), 0.7 + rnd() * 0.25);
  }
  addSpike(0, NS, 22, 4.5, 1); // the summit spire

  const outer = [];
  for (let j = 0; j <= NS; j++) for (let i = 0; i < NP; i++) {
    const p = basePoint(i, j);
    if (j > 0) {
      const disp = new THREE.Vector3();
      for (const [c, dir, h, w] of spikes) {
        const d = p.distanceTo(c);
        if (d < w) disp.addScaledVector(dir, h * Math.pow(1 - d / w, 1.7));
      }
      // Craggy lumps everywhere else.
      p.addScaledVector(outH(i / NP * Math.PI * 2), hash(j, i) * 0.35 * (j < NS ? 1 : 0)).add(disp);
    }
    outer.push(p);
  }
  // Inner vault: a smooth, slightly smaller copy, with the same doorway cut through it.
  const inner = [];
  for (let j = 0; j <= NS; j++) for (let i = 0; i < NP; i++) {
    const phi = i / NP * Math.PI * 2, [R, y] = profile(j / NS), r = R * 0.9 * (1 + hash(i + 7, j) * 0.03);
    inner.push(new THREE.Vector3(F.b * r * Math.cos(phi), j === 0 ? -0.6 : y * 0.86, F.a * r * Math.sin(phi)));
  }
  const N = outer.length, pos = [], idx = [];
  for (const v of outer) pos.push(v.x, v.y, v.z);
  for (const v of inner) pos.push(v.x, v.y, v.z);
  const edgeUse = new Map();
  const edge = (a, b) => { const k = a < b ? a + ',' + b : b + ',' + a; edgeUse.set(k, (edgeUse.get(k) || 0) + 1); };
  for (let j = 0; j < NS; j++) for (let i = 0; i < NP; i++) {
    if (inDoor(i + 0.5, j + 0.5)) continue;
    const a = j * NP + i, b = j * NP + (i + 1) % NP, c = (j + 1) * NP + i, d = (j + 1) * NP + (i + 1) % NP;
    idx.push(a, c, b, b, c, d);
    idx.push(N + a, N + b, N + c, N + b, N + d, N + c);
    edge(a, b); edge(b, d); edge(d, c); edge(c, a);
  }
  const shellIdx = idx.length; // the ink outline skips the jambs (it would paint over them)
  // The doorway's jambs and lintel: join the two layers round the edge of the hole, so it reads as thick ice.
  for (const [k, n] of edgeUse) {
    if (n !== 1) continue;
    const [a, b] = k.split(',').map(Number);
    if (a < NP && b < NP) continue; // the buried bottom rim
    idx.push(a, b, N + b, a, N + b, N + a);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  // Ink outline: a copy pushed out along smooth normals (scaling would lift the spire tips off their outline).
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal, probe = 10 * NP + Math.round(NP / 2);
  const sign = nrm.getX(probe) < 0 ? 1 : -1; // the far side's normal should point away from the middle (-x)
  const inkPos = new Float32Array(pos.length);
  for (let v = 0; v < pos.length / 3; v++) for (let c = 0; c < 3; c++) inkPos[v * 3 + c] = pos[v * 3 + c] + nrm.array[v * 3 + c] * 0.12 * sign;
  const inkGeo = new THREE.BufferGeometry();
  inkGeo.setAttribute('position', new THREE.Float32BufferAttribute(inkPos, 3));
  inkGeo.setIndex(idx.slice(0, shellIdx));
  const body = new THREE.Mesh(geo, M.shell); g.add(body);
  const ink = new THREE.Mesh(inkGeo, M.ink); ink.userData.outline = true; g.add(ink);

  const blockers = [];
  // Fangs of ice hanging from the lintel, so the doorway reads as a mouth.
  for (let k = -3; k <= 3; k++) {
    const len = 0.7 + (3 - Math.abs(k)) * 0.2 + rnd() * 0.4, x = F.b * 0.96, z = k * 0.52;
    add(wobble(new THREE.ConeGeometry(0.17, len, 5, 2), 0.015, k + 40), M.spikePale, x, DOOR_H - len / 2 + 0.1, z, { parent: g, rot: [Math.PI, 0, 0] });
  }

  // --- Inside: the floor curves up into the walls like a bowl of ice (flat at the doorway), icicles hang
  // from the vault, and the hall is furnished in carved ice: beds, a kitchen, a dining table, a wardrobe. ---
  const BOWL = 0.92, RIM = 1.1;
  const rimAt = (lt) => RIM * THREE.MathUtils.smoothstep(Math.abs(lt), DOOR_W + 0.3, DOOR_W + 2.2);
  const bowlAt = (lu, lt) => { // local height of the ice floor, or null outside it
    const sN = Math.hypot(lu / (F.b * BOWL), lt / (F.a * BOWL));
    if (sN >= 1) return null;
    const k = THREE.MathUtils.smoothstep(sN, 0.7, 1);
    return 0.05 + k * k * (lu > 0 ? rimAt(lt) : RIM);
  };
  {
    const RS = 26, SEG = 96, bp = [], bi = [];
    for (let r = 0; r <= RS; r++) for (let k = 0; k < SEG; k++) {
      const sN = r / RS, phi = k / SEG * Math.PI * 2, x = F.b * BOWL * sN * Math.cos(phi), z = F.a * BOWL * sN * Math.sin(phi);
      bp.push(x, bowlAt(x * 0.9999, z * 0.9999) ?? (0.05 + (x > 0 ? rimAt(z) : RIM)), z);
    }
    for (let r = 0; r < RS; r++) for (let k = 0; k < SEG; k++) {
      const a0 = r * SEG + k, a1 = r * SEG + (k + 1) % SEG, b0 = a0 + SEG, b1 = a1 + SEG;
      bi.push(a0, b0, a1, a1, b0, b1);
    }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setIndex(bi); bg.computeVertexNormals();
    if (bg.attributes.normal.getY(5 * SEG) < 0) { bi.reverse(); bg.setIndex(bi); bg.computeVertexNormals(); }
    const floor = new THREE.Mesh(bg, M.floor); g.add(floor);
  }
  for (let k = 0; k < 30; k++) {
    const i = Math.floor(rnd() * NP), j = 18 + Math.floor(rnd() * 22), p = inner[j * NP + i];
    const len = 1 + rnd() * 3;
    add(wobble(new THREE.ConeGeometry(0.18 + len * 0.07, len, 5, 2), 0.03, k * 3), rnd() < 0.5 ? M.spikePale : M.spike,
      p.x * 0.97, p.y - len / 2 + 0.3, p.z * 0.97, { parent: g, rot: [Math.PI, rnd() * 6, 0] });
  }

  // Ice furniture.
  const I = {
    frost: mat(0xe4f6fa, { roughness: 0.45, emissive: 0x2a5f6c, emissiveIntensity: 0.35 }),
    clear: mat(0xa9e6f3, { roughness: 0.1, metalness: 0.1, emissive: 0x1d5566, emissiveIntensity: 0.45, flatShading: true }),
    deep: mat(0x2f8fb0, { roughness: 0.15, emissive: 0x0c3444, emissiveIntensity: 0.5, flatShading: true }),
  };
  let fs = 500;
  const box = (w, h, d, m, x, y, z, parent, o = {}) => add(wobble(new THREE.BoxGeometry(w, h, d, 2, 2, 2), o.wob ?? 0.012, fs++), m, x, y, z, { parent, rot: o.rot, scale: o.scale, ink: o.ink, inkT: o.inkT });
  const cyl = (r0, r1, h, m, x, y, z, parent, o = {}) => add(new THREE.CylinderGeometry(r0, r1, h, o.sides ?? 7), m, x, y, z, { parent, rot: o.rot, ink: o.ink });
  const ball = (r, m, x, y, z, parent, o = {}) => add(wobble(new THREE.IcosahedronGeometry(r, 1), r * 0.05, fs++), m, x, y, z, { parent, scale: o.scale, ink: o.ink });
  const spikeTop = (m, x, y, z, h, r, parent, rot) => add(new THREE.ConeGeometry(r, h, 5), m, x, y + h / 2, z, { parent, rot });
  // A piece of furniture at local (x, z), turned by ry, sitting on the bowl floor. Each circle also carries
  // the height of its walkable top, so the furniture is solid from the side but can be landed on from above.
  const piece = (x, z, ry, solids) => {
    const P = new THREE.Group(); P.position.set(x, bowlAt(x, z) ?? 0.05, z); P.rotation.y = ry; g.add(P);
    for (const [sx, sz, r, top = null] of solids) {
      const w = g.localToWorld(new THREE.Vector3(x + sx * Math.cos(ry) + sz * Math.sin(ry), 0, z - sx * Math.sin(ry) + sz * Math.cos(ry)));
      blockers.push({ x: w.x, z: w.z, r, top, piece: P });
    }
    return P;
  };
  const bed = (x, z, ry) => {
    // Low, compact beds sized for penguins rather than people.
    const B = piece(x, z, ry, [[0, -0.38, 0.5, 0.58], [0, 0.38, 0.5, 0.58]]);
    box(0.9, 0.18, 1.5, I.clear, 0, 0.22, 0, B);
    for (const sx of [-0.39, 0.39]) for (const sz of [-0.69, 0.69]) cyl(0.045, 0.035, 0.14, I.deep, sx, 0.07, sz, B);
    box(0.82, 0.16, 1.4, I.frost, 0, 0.39, 0.02, B, { wob: 0.018 });
    box(0.86, 0.045, 0.82, M.spikePale, 0, 0.49, 0.28, B, { wob: 0.015 });
    ball(0.31, I.frost, 0, 0.53, -0.5, B, { scale: [1.05, 0.3, 0.58] });
    // A short plain headboard and footboard, with no tall posts or crown of spikes.
    box(0.94, 0.46, 0.1, M.spike, 0, 0.35, -0.78, B);
    box(0.72, 0.22, 0.035, I.clear, 0, 0.38, -0.72, B, { ink: false });
    box(0.94, 0.24, 0.08, M.spike, 0, 0.22, 0.78, B);
  };
  // Four little penguin beds along the wall.  The end beds and bedside tables
  // are deliberately gone, leaving the corners open and the room less dorm-like.
  for (const x of [-2.4, -0.8, 0.8, 2.4]) bed(x, -6.7, 0);
  { // Wardrobe at the back, facing the hall.
    const W = piece(-5.7, -2.9, Math.atan2(5.7, 2.9), [[0, 0, 0.75, 2.25]]);
    box(1.25, 2.1, 0.62, M.spike, 0, 1.05, 0, W);
    box(1.4, 0.14, 0.72, I.frost, 0, 2.14, 0, W);
    for (const sx of [-0.31, 0.31]) {
      box(0.58, 1.75, 0.04, M.spikePale, sx, 1.1, 0.32, W);
      box(0.4, 0.6, 0.02, I.clear, sx, 1.45, 0.35, W, { ink: false });
      cyl(0.022, 0.022, 0.35, I.deep, sx * 0.25, 1.05, 0.37, W);
    }
    for (let k = -2; k <= 2; k++) spikeTop(M.spikePale, k * 0.26, 2.2, 0, 0.25 + (2 - Math.abs(k)) * 0.12, 0.07, W);
    for (const sx of [-0.55, 0.55]) cyl(0.07, 0.05, 0.12, I.deep, sx, 0.0, 0, W);
  }
  { // Kitchen along the other side: cabinets, sink, stove with a kettle, a tall fridge and a shelf of dishes.
    const K = piece(-0.8, 7.25, Math.PI, [[-1.0, 0, 0.55, 0.94], [0, 0, 0.55, 0.94], [1.0, 0, 0.55, 0.94], [2.05, 0, 0.6, 2.15]]);
    for (const cx of [-1, 0, 1]) {
      box(0.98, 0.86, 0.64, M.spike, cx, 0.43, 0, K);
      box(0.84, 0.66, 0.04, M.spikePale, cx, 0.42, 0.33, K, { ink: false });
      cyl(0.02, 0.02, 0.28, I.deep, cx + 0.3, 0.52, 0.37, K, { ink: false });
    }
    box(3.1, 0.08, 0.74, I.frost, 0, 0.9, 0.02, K);
    box(0.6, 0.03, 0.42, I.deep, 0, 0.945, 0.04, K, { ink: false }); // the sink basin
    cyl(0.03, 0.035, 0.32, I.clear, 0, 1.1, -0.24, K);
    add(new THREE.TorusGeometry(0.1, 0.025, 6, 10, Math.PI), I.clear, 0, 1.26, -0.14, { parent: K, rot: [0, Math.PI / 2, 0] });
    for (const sx of [-0.18, 0.18]) cyl(0.03, 0.03, 0.05, I.deep, sx, 0.97, -0.24, K, { ink: false });
    for (const [bx, bz] of [[-1.22, -0.12], [-0.8, -0.12], [-1.22, 0.18], [-0.8, 0.18]]) // stove rings
      add(new THREE.TorusGeometry(0.1, 0.022, 5, 14), I.deep, bx, 0.95, bz, { parent: K, rot: [Math.PI / 2, 0, 0], ink: false });
    for (let k = 0; k < 4; k++) cyl(0.035, 0.035, 0.05, I.deep, -1.35 + k * 0.23, 0.78, 0.36, K, { rot: [Math.PI / 2, 0, 0], ink: false });
    ball(0.15, I.clear, -0.8, 1.08, 0.18, K, { scale: [1, 0.85, 1] }); // kettle
    add(new THREE.ConeGeometry(0.04, 0.2, 6), I.clear, -0.62, 1.12, 0.18, { parent: K, rot: [0, 0, -1.1] });
    add(new THREE.TorusGeometry(0.08, 0.018, 5, 10, Math.PI), I.deep, -0.8, 1.2, 0.18, { parent: K, ink: false });
    // The fridge.
    box(0.92, 2.0, 0.76, I.frost, 2.05, 1.0, 0, K);
    box(0.94, 0.03, 0.03, I.deep, 2.05, 1.3, 0.39, K, { ink: false });
    for (const y of [0.65, 1.65]) cyl(0.025, 0.025, y > 1 ? 0.4 : 0.6, I.deep, 1.7, y, 0.42, K);
    // Shelf above the counter, with plates, cups and jars.
    box(2.9, 0.06, 0.32, M.spike, 0, 1.85, -0.22, K);
    for (const sx of [-1.3, 1.3]) box(0.06, 0.25, 0.28, I.deep, sx, 1.7, -0.22, K, { ink: false });
    for (let k = 0; k < 5; k++) cyl(0.13, 0.11, 0.018, I.clear, -1.1 + k * 0.03, 1.9 + k * 0.022, -0.22, K, { sides: 12, ink: false });
    for (let k = 0; k < 4; k++) { const cx = -0.45 + k * 0.24; cyl(0.06, 0.05, 0.12, I.clear, cx, 1.94, -0.22, K, { sides: 9 }); add(new THREE.TorusGeometry(0.035, 0.01, 4, 8), I.clear, cx + 0.07, 1.94, -0.22, { parent: K, ink: false }); }
    for (let k = 0; k < 3; k++) { const cx = 0.6 + k * 0.28; cyl(0.08, 0.08, 0.2 + k * 0.03, I.deep, cx, 1.98 + k * 0.015, -0.22, K); cyl(0.085, 0.085, 0.04, I.frost, cx, 2.1 + k * 0.03, -0.22, K, { ink: false }); }
  }
  { // Dining table with four chairs where the throne used to be.
    const T = piece(-4.3, 1.4, 0, [[0, -0.5, 0.75, 0.86], [0, 0.5, 0.75, 0.86]]);
    box(1.0, 0.08, 1.9, I.frost, 0, 0.8, 0, T);
    for (const sx of [-0.4, 0.4]) for (const sz of [-0.82, 0.82]) {
      cyl(0.06, 0.08, 0.76, I.deep, sx, 0.38, sz, T, { sides: 6 });
      ball(0.08, I.clear, sx, 0.08, sz, T, { ink: false });
    }
    box(0.6, 0.05, 1.6, I.clear, 0, 0.73, 0, T, { ink: false });
    for (let k = 0; k < 5; k++) spikeTop(k % 2 ? I.clear : M.spikePale, Math.sin(k * 2.4) * 0.09, 0.84, Math.cos(k * 2.4) * 0.09, 0.2 + (k % 3) * 0.1, 0.05, T, [(k % 3 - 1) * 0.25, 0, (k % 2 - 0.5) * 0.4]);
    for (const [cx, cz, cr] of [[-0.75, -0.45, Math.PI / 2], [-0.75, 0.45, Math.PI / 2], [0.75, -0.45, -Math.PI / 2], [0.75, 0.45, -Math.PI / 2]]) {
      const C = new THREE.Group(); C.position.set(cx, 0, cz); C.rotation.y = cr; T.add(C);
      box(0.46, 0.06, 0.46, M.spikePale, 0, 0.48, 0, C);
      for (const sx of [-0.19, 0.19]) for (const sz of [-0.19, 0.19]) cyl(0.03, 0.035, 0.46, I.deep, sx, 0.23, sz, C, { ink: false });
      box(0.46, 0.55, 0.06, M.spike, 0, 0.8, -0.21, C);
      for (let k = -1; k <= 1; k++) spikeTop(I.clear, k * 0.15, 1.07, -0.21, 0.16 + (k ? 0 : 0.1), 0.04, C);
    }
  }

  // An oval rug in the middle of the hall, woven out of ice: a thick frosty edge, patterned bands round a big
  // snowflake, and a fringe of little ice tassels.
  {
    const RX = 2.9, RZ = 2.0, y = bowlAt(0, 0) ?? 0.05;
    const rugTex = tex(1024, 1024, (q, w) => {
      const c = w / 2, disc = (r, col) => { q.fillStyle = col; q.beginPath(); q.arc(c, c, r, 0, Math.PI * 2); q.fill(); };
      const round = (n, r, draw) => { for (let k = 0; k < n; k++) { q.save(); q.translate(c, c); q.rotate(k / n * Math.PI * 2); q.translate(0, -r); draw(k); q.restore(); } };
      const diamond = (a, b) => { q.beginPath(); q.moveTo(0, -b); q.lineTo(a, 0); q.lineTo(0, b); q.lineTo(-a, 0); q.closePath(); };
      q.fillStyle = '#dff5fa'; q.fillRect(0, 0, w, w);
      disc(484, '#14506e'); disc(470, '#eefafd'); disc(452, '#2a86ad');
      round(36, 416, (k) => { q.fillStyle = k % 2 ? '#eefafd' : '#8fd8ea'; diamond(22, 28); q.fill(); q.strokeStyle = '#14506e'; q.lineWidth = 4; q.stroke(); });
      disc(380, '#14506e'); disc(370, '#eefafd'); disc(352, '#69bfd9');
      round(24, 322, () => { q.strokeStyle = '#eefafd'; q.lineWidth = 9; q.lineCap = 'round'; q.beginPath(); q.arc(0, 22, 34, Math.PI * 1.15, Math.PI * 1.85); q.stroke(); q.fillStyle = '#14506e'; q.beginPath(); q.arc(0, 16, 8, 0, 7); q.fill(); });
      disc(286, '#14506e'); disc(276, '#1d6688');
      // The snowflake.
      for (const [col, lw] of [['#0c3449', 34], ['#eefafd', 20]]) round(6, 0, () => {
        q.strokeStyle = col; q.lineWidth = lw; q.lineCap = q.lineJoin = 'round';
        q.beginPath(); q.moveTo(0, 0); q.lineTo(0, -238);
        for (const [a, b] of [[90, 48], [148, 62], [200, 38]]) { q.moveTo(-b, -a - b * 0.8); q.lineTo(0, -a); q.lineTo(b, -a - b * 0.8); }
        q.stroke();
      });
      round(6, 0, () => { q.save(); q.rotate(Math.PI / 6); q.translate(0, -150); q.fillStyle = '#8fd8ea'; diamond(18, 34); q.fill(); q.restore(); });
      round(6, 34, () => { q.fillStyle = '#69bfd9'; diamond(15, 26); q.fill(); });
      // Woven grain and a few frosty glints over everything.
      for (let k = 0; k < w; k += 8) { q.fillStyle = k % 16 ? 'rgba(255,255,255,0.07)' : 'rgba(10,50,75,0.09)'; q.fillRect(0, k, w, 4); q.fillRect(k, 0, 4, w); }
      for (let k = 0; k < 500; k++) { q.fillStyle = 'rgba(255,255,255,0.35)'; const s = 1 + Math.random() * 3; q.fillRect(Math.random() * w, Math.random() * w, s, s); }
    });
    rugTex.anisotropy = 8;
    const rugM = mat(0xffffff, { map: rugTex, roughness: 0.4, emissive: 0xffffff, emissiveMap: rugTex, emissiveIntensity: 0.18 });
    add(new THREE.CylinderGeometry(1, 1.01, 0.05, 64), I.frost, 0, y + 0.025, 0, { parent: g, scale: [RX, 1, RZ], ink: false });
    add(new THREE.CylinderGeometry(1, 1, 0.02, 64), M.ink.clone(), 0, y + 0.012, 0, { parent: g, scale: [RX + 0.035, 1, RZ + 0.035], ink: false }).material.side = THREE.FrontSide;
    add(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), rugM, 0, y + 0.056, 0, { parent: g, scale: [RX, 1, RZ], ink: false });
    for (let k = 0; k < 64; k++) {
      const a = k / 64 * Math.PI * 2, len = 0.17 + (k * 7 % 5) * 0.012;
      add(new THREE.ConeGeometry(0.035, len, 5), k % 2 ? I.frost : I.clear, Math.cos(a) * (RX + 0.08), y + 0.025, Math.sin(a) * (RZ + 0.08),
        { parent: g, rot: [Math.PI / 2, 0, -Math.atan2(Math.cos(a) / RX, Math.sin(a) / RZ) + (k % 3 - 1) * 0.1], ink: false });
    }
  }

  // Extra ice furnishings in the newly open side areas: a low bench, a storage
  // chest.
  {
    const B = piece(5.2, -3.4, -0.25, [[0, 0, 0.85, 0.79]]);
    box(1.9, 0.22, 0.65, I.frost, 0, 0.66, 0, B);
    for (const sx of [-0.72, 0.72]) box(0.2, 0.62, 0.48, M.spike, sx, 0.31, 0, B);
    box(1.75, 0.7, 0.12, I.clear, 0, 0.93, -0.27, B);
  }
  {
    const C2 = piece(4.9, 3.5, 0.25, [[0, 0, 0.72, 0.86]]);
    box(1.45, 0.72, 0.78, M.spike, 0, 0.36, 0, C2);
    box(1.52, 0.12, 0.84, I.frost, 0, 0.78, 0, C2);
    for (const sx of [-0.48, 0, 0.48]) ball(0.045, I.deep, sx, 0.48, 0.41, C2, { ink: false });
  }
  // --- Outside the door: two carved ice benches facing each other across the way in, with a frosty little table. ---
  for (const side of [1, -1]) {
    const B = piece(ICE_BENCH.u, ICE_BENCH.t * side, side > 0 ? Math.PI : 0, [[-0.6, -0.05, 0.42, ICE_BENCH.seat], [0, -0.05, 0.42, ICE_BENCH.seat], [0.6, -0.05, 0.42, ICE_BENCH.seat]]);
    const w = g.localToWorld(new THREE.Vector3(ICE_BENCH.u, 0, ICE_BENCH.t * side));
    B.position.y = heightAt ? heightAt(w.x, w.z) : 0;
    const top = ICE_BENCH.seat;
    box(2.1, 0.14, 0.84, I.frost, 0, top - 0.07, 0, B, { wob: 0.02 });
    for (const sx of [-0.8, 0.8]) { box(0.24, top - 0.12, 0.7, M.spike, sx, (top - 0.12) / 2, 0, B, { wob: 0.02 }); ball(0.12, I.clear, sx, 0.05, 0.36, B, { ink: false }); }
    box(2.0, 0.52, 0.13, I.clear, 0, top + 0.28, -0.47, B, { rot: [-0.12, 0, 0] });
    for (let k = -3; k <= 3; k++) spikeTop(k % 2 ? M.spikePale : M.spike, k * 0.28, top + 0.48, -0.5, 0.42 - Math.abs(k) * 0.06, 0.09, B, [-0.12, 0, k * -0.05]);
    for (const sx of [-1.0, 1.0]) { box(0.14, 0.3, 0.7, M.spike, sx, top + 0.13, -0.05, B); ball(0.1, I.frost, sx, top + 0.32, 0.26, B); }
    // Snow settled on one end, and icicles under the front edge.
    ball(0.26, I.frost, 0.62, top + 0.02, -0.22, B, { scale: [1.3, 0.28, 0.7], ink: false });
    for (let k = 0; k < 7; k++) add(new THREE.ConeGeometry(0.03, 0.12 + (k * 5 % 4) * 0.04, 5), M.spikePale, -0.6 + k * 0.2, top - 0.2, 0.38, { parent: B, rot: [Math.PI, 0, 0], ink: false });
  }
  {
    const u = ICE_BENCH.u + 2.2, t = ICE_BENCH.t, w = g.localToWorld(new THREE.Vector3(u, 0, t));
    const S = piece(u, t, 0.3, [[0, 0, 0.42, 0.55]]);
    S.position.y = heightAt ? heightAt(w.x, w.z) : 0;
    cyl(0.22, 0.32, 0.46, M.spike, 0, 0.23, 0, S);
    cyl(0.46, 0.4, 0.1, I.frost, 0, 0.5, 0, S, { sides: 9 });
    cyl(0.07, 0.055, 0.13, I.deep, 0.14, 0.615, 0.08, S, { sides: 9 }); // an icy mug
    add(new THREE.TorusGeometry(0.04, 0.012, 5, 10), I.deep, 0.22, 0.615, 0.08, { parent: S, ink: false });
  }

  // --- Outside: a field of ice crystal clusters on the ground all round the fortress (not on it), leaving the doorway clear. ---
  {
    const mats = [M.spike, M.spikeDark, M.spikePale];
    let placed = 0;
    for (let n = 0; n < 160 && placed < 75; n++) {
      const phi = rnd() * Math.PI * 2, q = 1.2 + rnd() * 1.4;
      const lu = Math.cos(phi) * F.b * q, lt = Math.sin(phi) * F.a * q;
      if (lu > 0 && Math.abs(lt) < 4.5) continue; // the way in
      const [wx, wz] = toWorld(lu, lt);
      if (Math.hypot(wx + 99.45, wz - 10.52) < 13 || Math.hypot(wx + 101.5, wz + 4) < 5) continue; // the igloo and its crystals
      // Strong size contrast makes the field feel naturally grown: tiny shards
      // sit between ordinary clusters and a handful of towering crystals.
      const sizeRoll = rnd();
      const size = sizeRoll < 0.28 ? 0.35 + rnd() * 0.38
        : sizeRoll > 0.82 ? 1.65 + rnd() * 0.75
          : 0.78 + rnd() * 0.72;
      if (Math.hypot(wx, wz) > ROOM.radiusAt(4 * size) - 3) continue; // stay inside the glass
      const y = heightAt ? heightAt(wx, wz) : 0;
      const C = new THREE.Group(); C.position.set(wx, y, wz);
      const seating = lu > 10.5 && lu < 19.5 && Math.abs(lt) < 7.5; // keep the benches clear (the rest stay where they were)
      if (!seating) root.add(C);
      const count = 3 + Math.floor(rnd() * 5);
      for (let i = 0; i < count; i++) {
        const a = i * 2.4 + rnd(), r = i === 0 ? 0 : (0.35 + rnd() * 0.7) * size;
        const h = (i === 0 ? 2.6 + rnd() * 1.8 : 1 + rnd() * 2.2) * size, sx = Math.sin(a) * r, sz = Math.cos(a) * r;
        add(wobble(new THREE.ConeGeometry(0.22 + h * 0.1, h, 5, 2), 0.02, placed * 13 + i), mats[(i + placed) % 3], sx, h / 2 - 0.15, sz,
          { parent: C, rot: [Math.cos(a) * 0.18 * (i ? 1 : 0.3), a, -Math.sin(a) * 0.18 * (i ? 1 : 0.3)] });
      }
      if (!seating) blockers.push({ x: wx, z: wz, r: 0.55 + size * 0.55, top: null, piece: null });
      placed++;
    }
  }

  // Walls: a band of the ellipse that can only be crossed through the doorway.
  const QI = 0.84, QO = 1.12;
  const localOf = (x, z) => { const rx = x - F.x, rz = z - F.z; return [rx * ux + rz * uz, rx * tx + rz * tz]; };
  // High up (the flying sled): the domed roof, the summit spire and the spikes sticking out are solid too.
  let spikeW = null; const sa = new THREE.Vector3(), sp = new THREE.Vector3();
  function pushOutHigh(p, radius, y) {
    const lu = (p.x - F.x) * ux + (p.z - F.z) * uz, lt = (p.x - F.x) * tx + (p.z - F.z) * tz;
    if (y < TOP) {
      const t = Math.pow(Math.min(1, Math.max(0, (y - WALL) / (TOP - WALL))), 1 / 0.85), R = 0.964 * Math.pow(1 - t, 1.25);
      const ea = F.b * R + radius, eb = F.a * R + radius, q = Math.hypot(lu / ea, lt / eb);
      if (q < 1) { const k = 1 / Math.max(q, 0.001), [wx, wz] = toWorld(q < 0.001 ? ea : lu * k, q < 0.001 ? 0 : lt * k); p.x = wx; p.z = wz; }
    }
    if (!spikeW) {
      g.updateMatrixWorld(true);
      spikeW = spikes.map(([c, dir, h, w]) => {
        const a = g.localToWorld(c.clone()), b = g.localToWorld(c.clone().addScaledVector(dir, h));
        return [a, b, w * 0.5];
      });
    }
    for (const [a, b, w] of spikeW) {
      // Closest point on the spike's axis at about this height; the spike thins to its tip.
      sa.subVectors(b, a); sp.set(p.x, y + 1, p.z).sub(a);
      const u = Math.min(1, Math.max(0, sp.dot(sa) / sa.lengthSq()));
      const cx = a.x + sa.x * u, cy = a.y + sa.y * u, cz = a.z + sa.z * u, r = w * (1 - u) + radius;
      if (Math.abs(y + 1 - cy) > r + 1) continue;
      const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
      if (d < r) { if (d < 0.001) p.x = cx + r; else { p.x = cx + dx / d * r; p.z = cz + dz / d * r; } }
    }
  }
  return {
    // The bowl-shaped ice floor inside (null when not over it).
    groundAt(p, radius = 0, feetY = -Infinity) {
      const [lu, lt] = localOf(p.x, p.z), bowl = bowlAt(lu, lt);
      let best = bowl === null ? null : bowl;
      for (const b of blockers) {
        if (b.top === null || Math.hypot(p.x - b.x, p.z - b.z) > b.r + radius * 0.2) continue;
        const top = b.piece.position.y + b.top;
        // It only becomes ground after a jump has brought the feet to its top. This avoids snapping a walking
        // player onto a table, while still catching them reliably as they come back down.
        if (feetY >= top - 0.22 && (best === null || top > best)) best = top;
      }
      return best;
    },
    isOnIce(x, z) { const [lu, lt] = localOf(x, z); return bowlAt(lu, lt) !== null; },
    pushOut(p, radius, feetY = -Infinity) {
      const rx = p.x - F.x, rz = p.z - F.z;
      if (Math.abs(rx) > 50 || Math.abs(rz) > 50) return;
      for (const b of blockers) {
        const dx = p.x - b.x, dz = p.z - b.z, dd = Math.hypot(dx, dz), min = b.r + radius;
        const top = b.top === null ? 5 : b.piece.position.y + b.top;
        if (dd < min && feetY < top - 0.12) { if (dd < 0.001) p.x = b.x + min; else { p.x = b.x + dx / dd * min; p.z = b.z + dz / dd * min; } }
      }
      if (feetY > WALL + 2) { if (Number.isFinite(feetY)) pushOutHigh(p, radius, feetY); return; }
      const lu = rx * ux + rz * uz, lt = rx * tx + rz * tz;
      const q = Math.hypot(lu / F.b, lt / F.a), m = radius / F.b;
      if (q <= QI - m || q >= QO + m) return;
      if (lu > 0 && feetY < DOOR_H) {
        const gap = DOOR_W - radius;
        if (Math.abs(lt) < gap) return; // walking through the doorway
        if (Math.abs(lt) - gap < 0.8) { const [wx, wz] = toWorld(lu, Math.sign(lt) * gap); p.x = wx; p.z = wz; return; } // the door jamb
      }
      const k = (q < (QI + QO) / 2 ? QI - m : QO + m) / Math.max(q, 0.001);
      const [wx, wz] = toWorld(lu * k, lt * k);
      p.x = wx; p.z = wz;
    },
  };
}
