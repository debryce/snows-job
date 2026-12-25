import * as THREE from 'three';
import { bake } from './bake.js';
import { YETI_CAVE, heightAt } from './terrain.js';

// A craggy little snow-capped mountain up on the forest hillside, with a rough rocky tunnel in its side
// leading into the Yeti's cave: a big dark hollow, tall enough for the Yeti to stand in.
const RM = 24, HM = 22, SINK = 1;   // mound radius, height above its centre, how far its centre sits below the floor
const RC = 15.75, HC = 15;             // cave radius and ceiling height
const S = RC / 10.5;                 // how much bigger the cave is than the original lair layout
// Broad enough for the Yeti's shoulders, with a high arch that clears him while
// still making him duck a little as he walks through it.
const W = 2.65, SH = 3.7, O = W + 1; // tunnel half width, height of its straight sides, outer half width
const T_IN = RC * Math.sqrt(1 - ((SH + W + 0.4) / HC) ** 2) - 0.3; // tunnel starts just inside the cave (T_OUT, where it ends, is worked out below)

const T_COL = RC * Math.sqrt(1 - (W / RC) ** 2) - 0.8; // where the tunnel's walls start, seen from inside the cave
const C = new THREE.Vector3(YETI_CAVE.x, YETI_CAVE.y, YETI_CAVE.z);
const FACE = Math.atan2(-C.z, -C.x); // the entrance faces the middle of the globe
const dir = new THREE.Vector3(Math.cos(FACE), 0, Math.sin(FACE));
// Where the Yeti stands: at the back of the cave, glaring out of the entrance.
export const YETI_HOME = { x: C.x - dir.x * 4 * S, y: C.y, z: C.z - dir.z * 4 * S, ry: Math.atan2(dir.x, dir.z) };
const worldAt = (x, z, y = 0) => new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), -FACE).add(C);
const BED_X = -3.9 * S, BED_Z = 5.5 * S;
// His model pivots at the feet.  When it is laid lengthwise, move that pivot
// toward the foot of the bed so his head rests by the headboard instead of
// hanging beyond it.
const bedAt = worldAt(BED_X + 1.35, BED_Z);
export const YETI_BED = { x: bedAt.x, y: C.y, z: bedAt.z, ry: -FACE };

export const YETI_ROOM = { x: C.x, y: C.y, z: C.z }; // the middle of his cave

const inkMat = new THREE.MeshBasicMaterial({ color: 0x141414, side: THREE.BackSide });

// The mountain, the tunnel and the cave are one mesh. An arch is cut exactly out of the mountain's surface and out of
// the cave's wall, and the tunnel wall is then stretched from the one cut edge to the other, so there is nothing to line up.
const A = W + 0.25, DIG = -1; // half width of the cut arch, and how far below the floor it goes
const ARCH = (() => { // [z, y] round the arch, from one foot over the top to the other (a convex outline)
  const pts = [[A, DIG], [A, SH]];
  for (let k = 1; k < 16; k++) { const a = k / 16 * Math.PI; pts.push([Math.cos(a) * A, SH + Math.sin(a) * A]); }
  return [...pts, [-A, SH], [-A, DIG]];
})();
const SIDES = ARCH.map(([z, y], k) => { // the last side is the one underground
  const [z2, y2] = ARCH[(k + 1) % ARCH.length], len = Math.hypot(z2 - z, y2 - y);
  return { z, y, dz: (z2 - z) / len, dy: (y2 - y) / len, len };
});
// Cuts the arch (on the entrance side) out of a surface. Returns what's left, and for each side of the arch the cut
// edge as [distance along the side, x] points.
function cutArch(g) {
  const p = g.attributes.position, c = g.attributes.color, pos = [], col = [], edges = SIDES.map(() => []);
  const emit = (poly, i) => {
    for (let j = 1; j < poly.length - 1; j++) for (const v of [poly[0], poly[j], poly[j + 1]]) {
      pos.push(...v);
      if (c) col.push(c.getX(i), c.getY(i), c.getZ(i));
    }
  };
  const off = (v, e) => (v[2] - e.z) * e.dy - (v[1] - e.y) * e.dz; // above 0 is outside this side
  for (let i = 0; i < p.count; i += 3) {
    let poly = [0, 1, 2].map((j) => [p.getX(i + j), p.getY(i + j), p.getZ(i + j)]);
    if (poly[0][0] + poly[1][0] + poly[2][0] <= 0) { emit(poly, i); continue; }
    if (SIDES.some((e) => poly.every((v) => off(v, e) >= 0))) { emit(poly, i); continue; }
    const outs = [];
    for (const e of SIDES) {
      const out = [], inn = [];
      for (let j = 0; j < poly.length; j++) {
        const a = poly[j], b = poly[(j + 1) % poly.length], da = off(a, e), db = off(b, e);
        if (da >= 0) out.push(a);
        if (da <= 0) inn.push(a);
        if (da * db < 0) { const t = da / (da - db), m = a.map((v, q) => v + (b[q] - v) * t); out.push(m); inn.push(m); }
      }
      if (out.length > 2) outs.push(out);
      poly = inn;
      if (poly.length < 3) break;
    }
    for (const o of outs) emit(o, i);
    if (poly.length < 3) continue;
    SIDES.forEach((e, k) => { for (const v of poly) if (Math.abs(off(v, e)) < 1e-6) edges[k].push([(v[2] - e.z) * e.dz + (v[1] - e.y) * e.dy, v[0]]); });
  }
  for (const e of edges) e.sort((a, b) => a[0] - b[0]);
  return { pos, col, edges };
}
const edgeX = (e, s) => { // where the cut edge is at distance s along its side
  let k = 1;
  while (k < e.length - 1 && e[k][0] < s) k++;
  const [s0, x0] = e[k - 1], [s1, x1] = e[k];
  return s1 - s0 < 1e-7 ? x1 : x0 + (x1 - x0) * THREE.MathUtils.clamp((s - s0) / (s1 - s0), 0, 1);
};
// The tunnel wall between the cave's cut edge and the mountain's: rough along the way, exactly on the edges at both ends.
function tunnelWall(from, to, deep, rock) {
  const N = 16, pos = [], col = [], c = new THREE.Color();
  for (let k = 0; k < SIDES.length - 1; k++) {
    const e = SIDES[k], stops = [0, e.len], parts = Math.ceil(e.len / 0.6);
    for (let j = 1; j < parts; j++) stops.push(e.len * j / parts);
    for (const [s] of [...from[k], ...to[k]]) if (s > 1e-4 && s < e.len - 1e-4) stops.push(s);
    stops.sort((a, b) => a - b);
    const cols = stops.filter((s, j) => !j || s - stops[j - 1] > 1e-5).map((s) => {
      const z = e.z + e.dz * s, y = e.y + e.dy * s, x0 = edgeX(from[k], s), x1 = edgeX(to[k], s);
      const up = Math.max(0, y - SH), l = Math.hypot(z, up) || 1;
      return Array.from({ length: N + 1 }, (_, n) => {
        const t = n / N, x = x0 + (x1 - x0) * t;
        const b = n && n < N ? Math.min(1, t * 5, (1 - t) * 5) * 0.16 * (1.3 + Math.sin(x * 1.9 + y * 1.3) * Math.cos(y * 1.7 - z * 1.1 + x) + 0.3 * Math.sin(x * 4.1 - y * 2.3 + z)) : 0;
        return [x, y + up / l * b, z + z / l * b];
      });
    });
    for (let j = 0; j < cols.length - 1; j++) for (let n = 0; n < N; n++) {
      const a = cols[j], b = cols[j + 1];
      pos.push(...a[n], ...b[n], ...b[n + 1], ...a[n], ...b[n + 1], ...a[n + 1]);
      c.copy(deep).lerp(rock, THREE.MathUtils.smoothstep(n / (N - 1), 0.25, 1));
      for (let q = 0; q < 6; q++) col.push(c.r, c.g, c.b);
    }
  }
  return { pos, col };
}

// Lumpy ellipsoid.
function shell(rx, ry, cy, lump, seed) {
  const g = new THREE.IcosahedronGeometry(1, 5).toNonIndexed();
  const p = g.attributes.position, v = new THREE.Vector3();
  const n = (x, y, z) => Math.sin(x * 2.3 + seed) * Math.cos(z * 2.1 - seed) + 0.5 * Math.sin(y * 3.7 + x * 1.3 + seed * 2);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + n(v.x, v.y, v.z) * lump;
    p.setXYZ(i, v.x * rx * k, v.y * ry * k + cy, v.z * rx * k);
  }
  return g;
}

// Multi-octave bumpy noise for crags.
const crag = (x, y, z, s) => Math.sin(x * 2.3 + s) * Math.cos(z * 2.1 - s) + 0.5 * Math.sin(y * 3.7 + x * 1.3 + s * 2)
  + 0.35 * Math.sin(x * 6.1 - z * 4.7 + s) * Math.cos(y * 5.3 + s) + 0.2 * Math.abs(Math.sin(z * 9.3 + y * 7.1 + s));

// The mountain: a lumpy dome pushed up into a lopsided peak toward the back, with craggy ridges,
// coloured grey rock on its steep faces and snow on the flatter ones.
function mountainGeo() {
  const g = new THREE.IcosahedronGeometry(1, 5).toNonIndexed();
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + crag(v.x, v.y, v.z, 3) * 0.09;
    const side = Math.abs(v.z);
    const up = v.y > 0 ? 1 + 0.4 * Math.max(0, -v.x + 0.2) * v.y
      + 0.42 * Math.pow(side, 2.4) * v.y * (v.z > 0 ? 1 : 0.82) : 1;
    const tip = v.y > 0.5 ? 1 + (v.y - 0.5) * (1.1 + 0.55 * Math.pow(side, 2)) : 1;
    // The wide, raised shoulders form the two side summits as part of this same
    // closed surface, rather than placing two detached cone mountains beside it.
    const spread = 1 + 0.48 * Math.pow(side, 1.7) * (0.75 + 0.25 * Math.max(0, -v.x));
    p.setXYZ(i, v.x * RM * k, v.y * (HM + SINK) * k * up * tip - SINK, v.z * RM * k * spread);
  }
  g.computeVertexNormals();
  const n = g.attributes.normal, col = [], rock = new THREE.Color(0x737a86), rock2 = new THREE.Color(0x5b616c), snowC = new THREE.Color(0xf2f6fb);
  for (let i = 0; i < n.count; i += 3) {
    const ny = n.getY(i), y = g.attributes.position.getY(i);
    const c = ny > 0.62 - Math.min(0.25, y * 0.02) ? snowC : (Math.sin(i * 0.37) > 0 ? rock : rock2);
    for (let j = 0; j < 3; j++) col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

let MG0 = null; // the uncut mountain, also used for the collision height map
const T_OUT = (() => {
  MG0 = mountainGeo();
  const p = MG0.attributes.position;
  let mx = RM;
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i)) < O + 1.5 && p.getY(i) < SH + O + 1) mx = Math.max(mx, p.getX(i));
  return mx - 1.25;
})();
// A broad loop outside the entrance, threading through the woods without crossing the mountain.
export const YETI_WOODS_PATH = [
  worldAt(T_OUT + 3, 0), worldAt(T_OUT + 9, -8), worldAt(T_OUT + 17, -13),
  worldAt(T_OUT + 23, -4), worldAt(T_OUT + 21, 10), worldAt(T_OUT + 13, 15),
  worldAt(T_OUT + 7, 8), worldAt(T_OUT + 3, 0), worldAt(T_IN - 1, 0), YETI_HOME,
].map((p) => ({ x: p.x, y: heightAt(p.x, p.z), z: p.z }));

// Height of the cave floor: gently rough, lifted clear of the ground, settling down at the wall.
function floorH(x, z, disc = true) {
  const edgeFade = disc ? THREE.MathUtils.smoothstep(RC + 0.25 - Math.hypot(x, z), 0, 1.4) : 1;
  return (0.08 * Math.sin(x * 1.1 + z * 1.4) + 0.04 * Math.sin(x * 2.1 - z * 1.7) + 0.2) * edgeFade;
}

// Flat, ragged patches of snow scattered here and there over the cave floor (one merged mesh).
function snowPatches() {
  const pos = [];
  let sd = 17;
  const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  for (let n = 0; n < 60 && pos.length < 16 * 3 * 3 * 14; n++) {
    const a = rnd() * Math.PI * 2, d = 2 + Math.sqrt(rnd()) * (RC - 3);
    const cx = Math.cos(a) * d, cz = Math.sin(a) * d;
    if (Math.abs(cx - BED_X) < 4.7 && Math.abs(cz - BED_Z) < 2.8) continue; // and the bed
    if (Math.hypot(cx + 4 * S, cz) < 1.6) continue;                // and the Yeti's feet
    const R = 0.35 + rnd() * 0.75, seg = 14, ph = rnd() * 9, sx = 0.7 + rnd() * 0.6;
    const pt = (k) => {
      const t = k / seg * Math.PI * 2, rr = R * (1 + 0.28 * Math.sin(t * 3 + ph) + 0.15 * Math.sin(t * 5 - ph));
      const x = cx + Math.cos(t) * rr * sx, z = cz + Math.sin(t) * rr;
      return [x, floorH(x, z) + 0.055, z];
    };
    const half = (k) => { const [x, , z] = pt(k), hx = (x + cx) / 2, hz = (z + cz) / 2; return [hx, floorH(hx, hz) + 0.07, hz]; };
    const mid = [cx, floorH(cx, cz) + 0.08, cz];
    for (let k = 0; k < seg; k++) pos.push(...mid, ...half(k + 1), ...half(k), ...half(k), ...half(k + 1), ...pt(k + 1), ...half(k), ...pt(k + 1), ...pt(k));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// Wobble a geometry's vertices a little for a hand-made look.
function wob(g, amt, seed) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = x * 3.1 + y * 5.3 + z * 7.7 + seed;
    p.setXYZ(i, x + Math.sin(k * 12.9) * amt, y + Math.sin(k * 7.3 + 1) * amt, z + Math.sin(k * 9.1 + 2) * amt);
  }
  g.computeVertexNormals();
  return g;
}

// The Yeti's lair furniture, including the log bed he returns to at night.
function buildLair(root) {
  const bark = new THREE.MeshStandardMaterial({ color: 0x5a3b26, roughness: 1, flatShading: true });
  const endWood = new THREE.MeshStandardMaterial({ color: 0xc79a62, roughness: 0.9, flatShading: true });
  const pelt = new THREE.MeshStandardMaterial({ color: 0x8d8a86, roughness: 1, flatShading: true });
  const straw = new THREE.MeshStandardMaterial({ color: 0xc8a552, roughness: 1, flatShading: true });
  const add = (parent, geo, m, x, y, z, ink = 1.05) => {
    const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z); parent.add(mesh);
    if (ink) { const o = new THREE.Mesh(geo, inkMat); o.scale.setScalar(ink); mesh.add(o); }
    return mesh;
  };
  // Tree-trunk log: bark sides, pale ringed ends; lying along x or z.
  const log = (r, len, alongX, seed) => {
    const g = wob(new THREE.CylinderGeometry(r, r * 1.05, len, 10, 3), r * 0.06, seed);
    return alongX ? g.rotateZ(Math.PI / 2) : g.rotateX(Math.PI / 2);
  };

  // ---- Bed ----
  const bed = new THREE.Group(); bed.position.set(BED_X, 0.15, BED_Z); root.add(bed);
  for (const x of [-3.8, 0, 3.8]) add(bed, log(0.34, 4.7, false, x), [bark, endWood, endWood], x, 0.3, 0);
  for (let k = 0; k < 7; k++) add(bed, log(0.3, 8.2 + (k % 2) * 0.3, true, 10 + k), [bark, endWood, endWood], 0, 0.85, -1.8 + k * 0.6);
  // Headboard: two upright stumps with a log across them.
  for (const z of [-2.05, 2.05]) {
    add(bed, wob(new THREE.CylinderGeometry(0.34, 0.38, 2.6, 10, 3), 0.02, z), [bark, endWood, endWood], -4.3, 1.3, z);
  }
  add(bed, log(0.28, 4.5, false, 30), [bark, endWood, endWood], -4.3, 2.3, 0);
  // A big grey fur pelt and a straw-stuffed pillow.
  const fur = wob(new THREE.BoxGeometry(7.5, 0.24, 4.05, 14, 1, 8), 0.06, 4);
  add(bed, fur, pelt, 0.1, 1.22, 0);
  const pillow = wob(new THREE.SphereGeometry(0.65, 12, 8), 0.05, 8); pillow.scale(1.35, 0.5, 2.35);
  add(bed, pillow, straw, -3.25, 1.52, 0);
  for (let k = 0; k < 6; k++) { // stray straw poking out
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.35, 4), straw);
    st.position.set(-3.25 + Math.sin(k * 2.1) * 0.45, 1.58, -0.8 + k * 0.32); st.rotation.set(k * 0.9, 0, 1.2 + k * 0.4); bed.add(st);
  }

  // ---- Yeti furniture, all lashed together from logs, stumps and sticks ----
  const stoneM = new THREE.MeshStandardMaterial({ color: 0x6d737c, roughness: 1, flatShading: true });
  const ash = new THREE.MeshStandardMaterial({ color: 0x2a2826, roughness: 1, flatShading: true });
  const ember = new THREE.MeshStandardMaterial({ color: 0xff7a2a, emissive: 0xff5a10, emissiveIntensity: 0.9, flatShading: true });
  const bone = new THREE.MeshStandardMaterial({ color: 0xe8e0c8, roughness: 0.8, flatShading: true });
  const twine = new THREE.MeshStandardMaterial({ color: 0x9a8a5a, roughness: 1, flatShading: true });
  const W3 = [bark, endWood, endWood];
  const F = new THREE.Group(); root.add(F); // merged into a few meshes once built
  const furn = [];                      // extra solid footprints (local x0, z0, x1, z1)
  const stick = (parent, a, b, r, seed) => { // a crooked stick between two points
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B);
    const m = add(parent, wob(new THREE.CylinderGeometry(r * 0.85, r, len, 6, 3), r * 0.25, seed), bark, 0, 0, 0, 1.12);
    m.position.copy(A).add(B).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
    return m;
  };
  const lash = (parent, x, y, z, r) => { const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 4, 10), twine); t.position.set(x, y, z); t.rotation.x = Math.PI / 2; parent.add(t); };
  const stump = (parent, r, h, x, z, seed) => add(parent, wob(new THREE.CylinderGeometry(r * 0.95, r * 1.08, h, 11, 2), r * 0.05, seed), W3, x, h / 2, z);
  const facing = (g) => { g.rotation.y = Math.atan2(-g.position.x, -g.position.z); }; // front (+z) toward the middle

  // A big split-log table with stump legs, cross-braced with sticks; supper on top.
  {
    const g = new THREE.Group(); g.position.set(-3, 0.15, -8); F.add(g);
    for (const [lx, lz] of [[-1.5, -0.6], [1.5, -0.6], [-1.5, 0.6], [1.5, 0.6]]) stump(g, 0.2, 1.3, lx, lz, lx * 3 + lz);
    for (let k = 0; k < 4; k++) add(g, log(0.2, 3.6 + (k % 2) * 0.2, true, 40 + k), W3, (k % 2) * 0.08, 1.48, -0.6 + k * 0.4);
    for (const lz of [-0.6, 0.6]) stick(g, [-1.5, 0.45, lz], [1.5, 0.45, lz], 0.06, 50 + lz);
    stick(g, [-1.5, 0.35, -0.6], [1.5, 0.9, 0.6], 0.05, 53);
    // A carved wooden bowl, a gnawed bone and a stump mug.
    const bowl = add(g, new THREE.SphereGeometry(0.32, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), endWood, -0.6, 2.0, 0.1);
    bowl.material = new THREE.MeshStandardMaterial({ color: 0xa8763f, roughness: 0.9, flatShading: true, side: THREE.DoubleSide });
    add(g, new THREE.CircleGeometry(0.28, 12).rotateX(-Math.PI / 2), straw, -0.6, 1.88, 0.1, 0);
    stick(g, [0.3, 1.74, -0.2], [1.1, 1.74, 0.15], 0.06, 55).material = bone;
    for (const e of [[0.3, -0.2], [1.1, 0.15]]) for (const o of [-0.06, 0.06]) add(g, new THREE.SphereGeometry(0.075, 6, 5), bone, e[0], 1.74, e[1] + o);
    stump(g, 0.16, 0.36, 1.4, -0.4, 57).position.y = 1.85;
    furn.push([-3 - 1.85, -8 - 0.85, -3 + 1.85, -8 + 0.85]);
    // Two chunky stump stools, one each end.
    for (const sx of [-1, 1]) {
      const st = stump(F, 0.5, 0.95, -3 + sx * 2.7, -8, 60 + sx); st.position.y += 0.15;
      add(F, wob(new THREE.CylinderGeometry(0.42, 0.45, 0.05, 11), 0.02, 62 + sx), endWood, -3 + sx * 2.7, 1.13, -8, 0);
      furn.push([-3 + sx * 2.7 - 0.55, -8.55, -3 + sx * 2.7 + 0.55, -7.45]);
    }
  }

  // A tall shelf of poles and split logs against the wall, with clay pots, pine cones and bundled sticks.
  {
    const g = new THREE.Group(); g.position.set(-10.5, 0.15, -6.8); facing(g); F.add(g);
    for (const sx of [-1, 1]) { stick(g, [sx * 1.3, 0, 0.35], [sx * 1.32, 3.4, 0.3], 0.11, 70 + sx); stick(g, [sx * 1.3, 0, -0.35], [sx * 1.28, 3.4, -0.3], 0.11, 72 + sx); }
    const potM = new THREE.MeshStandardMaterial({ color: 0x9c5a3a, roughness: 0.9, flatShading: true });
    [0.9, 1.9, 2.9].forEach((y, k) => {
      for (const lz of [-0.18, 0.18]) add(g, log(0.13, 2.9, true, 80 + k * 3 + lz), W3, 0, y, lz);
      for (const sx of [-1, 1]) for (const lz of [-0.32, 0.32]) lash(g, sx * 1.3, y, lz, 0.13);
      // things on each shelf
      if (k === 0) { for (const px of [-0.8, -0.2]) { const pot = add(g, wob(new THREE.SphereGeometry(0.26, 10, 8), 0.02, px * 9), potM, px, y + 0.35, 0); pot.scale.y = 1.15; } }
      if (k === 1) for (let c = 0; c < 4; c++) { const cone = add(g, wob(new THREE.ConeGeometry(0.1, 0.26, 7, 3), 0.015, c), bark, -0.9 + c * 0.25, y + 0.25, 0.05); cone.rotation.z = c * 0.5; }
      if (k === 2) { for (let c = 0; c < 7; c++) stick(g, [0.1 + c * 0.03, y + 0.2 + (c % 3) * 0.05, -0.2], [0.1 + c * 0.03, y + 0.2 + (c % 2) * 0.05, 0.2], 0.035, 90 + c); lash(g, 0.2, y + 0.25, 0, 0.12); }
      if (k === 0) add(g, wob(new THREE.CylinderGeometry(0.24, 0.24, 0.4, 10), 0.02, 95), W3, 0.7, y + 0.33, 0);
    });
    furn.push([-10.5 - 1.5, -6.8 - 1.5, -10.5 + 1.5, -6.8 + 1.5]);
  }

  // A stone-ringed fire pit with charred sticks and glowing embers, and a heap of firewood beside it.
  {
    const g = new THREE.Group(); g.position.set(4, 0.15, -7); F.add(g);
    for (let k = 0; k < 9; k++) {
      const a = k / 9 * Math.PI * 2;
      const st = add(g, wob(new THREE.DodecahedronGeometry(0.28, 0), 0.04, k), stoneM, Math.cos(a) * 0.95, 0.15, Math.sin(a) * 0.95);
      st.scale.set(1.1, 0.7, 0.9); st.rotation.y = a;
    }
    add(g, wob(new THREE.CylinderGeometry(0.8, 0.85, 0.08, 12), 0.03, 7), ash, 0, 0.05, 0, 0);
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; stick(g, [Math.cos(a) * 0.6, 0.1, Math.sin(a) * 0.6], [Math.cos(a) * 0.05, 1.0, Math.sin(a) * 0.05], 0.06, 100 + k); }
    for (let k = 0; k < 7; k++) add(g, new THREE.DodecahedronGeometry(0.07 + (k % 3) * 0.03, 0), ember, Math.sin(k * 2.3) * 0.35, 0.13, Math.cos(k * 1.7) * 0.35, 0);
    furn.push([4 - 1.25, -7 - 1.25, 4 + 1.25, -7 + 1.25]);
    // Firewood heap: short split logs stacked against each other.
    for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++)
      add(F, log(0.19, 1.3 + ((i + row) % 2) * 0.15, false, 110 + row * 5 + i), W3, 6.4 + i * 0.38 + row * 0.19, 0.34 + row * 0.33, -7.2);
    furn.push([6.1, -7.95, 7.9, -6.45]);
  }

  // A stick drying rack with a pelt slung over it and a couple of fish hanging from the rail.
  {
    const g = new THREE.Group(); g.position.set(5, 0.15, -8); facing(g); F.add(g);
    for (const sx of [-1.4, 1.4]) { stick(g, [sx, 0, -0.6], [sx, 2.4, 0], 0.08, 120 + sx); stick(g, [sx, 0, 0.6], [sx, 2.4, 0], 0.08, 122 + sx); lash(g, sx, 2.35, 0, 0.1); }
    stick(g, [-1.7, 2.4, 0], [1.7, 2.4, 0], 0.07, 125);
    const hide = wob(new THREE.BoxGeometry(1.5, 0.05, 1.6, 6, 1, 6), 0.04, 126);
    { const p = hide.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); p.setY(i, p.getY(i) - z * z * 1.6); } hide.computeVertexNormals(); }
    add(g, hide, pelt, -0.5, 2.48, 0);
    const fishM = new THREE.MeshStandardMaterial({ color: 0x8fa3b3, roughness: 0.5, flatShading: true });
    for (const fx of [0.6, 1.05]) {
      stick(g, [fx, 2.4, 0], [fx, 2.05, 0], 0.012, 130 + fx).material = twine;
      const f = add(g, wob(new THREE.SphereGeometry(0.16, 8, 6), 0.01, fx), fishM, fx, 1.75, 0); f.scale.set(0.45, 1.6, 0.25);
      const tail = add(g, new THREE.ConeGeometry(0.12, 0.2, 4), fishM, fx, 1.42, 0); tail.scale.z = 0.3;
    }
    furn.push([5 - 1.7, -8 - 1.7, 5 + 1.7, -8 + 1.7]);
  }
  bake(F);

  return {
    boxes: [...furn, [-3.9 * S - 3.25, 5.5 * S - 1.6, -3.9 * S + 3.2, 5.5 * S + 1.6]],
    showInterior(near) { F.visible = bed.visible = near; },
  };
}

export function createYetiCave(scene) {
  const root = new THREE.Group();
  root.position.copy(C);
  root.rotation.y = -FACE; // local +x points out of the entrance
  scene.add(root);

  const snow = new THREE.MeshStandardMaterial({ color: 0xf2f6fb, roughness: 1, flatShading: true });
  const mountain = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1, flatShading: true, side: THREE.DoubleSide }); // also seen from inside
  const rockM = new THREE.MeshStandardMaterial({ color: 0x4c525c, roughness: 1, flatShading: true, side: THREE.DoubleSide });
  const darkFloor = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1 });

  // Mountain, tunnel and cave wall: one closed skin, one mesh.
  const deep = new THREE.Color(0x141a24), rock = new THREE.Color(0x59616d);
  const hill = cutArch(MG0), lair = cutArch(shell(RC, HC, 0, 0.05, 9));
  const wall = tunnelWall(lair.edges, hill.edges, deep, rock);
  const skin = new THREE.BufferGeometry(), skinPos = [], skinCol = [];
  for (const list of [hill.pos, wall.pos, lair.pos]) for (const v of list) skinPos.push(v);
  for (const list of [hill.col, wall.col]) for (const v of list) skinCol.push(v);
  for (let i = 0; i < lair.pos.length; i += 3) skinCol.push(deep.r, deep.g, deep.b);
  skin.setAttribute('position', new THREE.Float32BufferAttribute(skinPos, 3));
  skin.setAttribute('color', new THREE.Float32BufferAttribute(skinCol, 3));
  skin.computeVertexNormals();
  root.add(new THREE.Mesh(skin, mountain));
  // Where the tunnel comes out at walking height, on whichever side the rock stops first.
  // Sampled along the cut edge: the mountain's triangles are big, so it may have no corners of its own at that height.
  const MOUTH = Math.min(...[0, SIDES.length - 2].flatMap((k) => [-0.3, 0.4, 1.1, 1.8, 2.5]
    .map((y) => edgeX(hill.edges[k], (y - SIDES[k].y) / SIDES[k].dy))));

  // Ink outline round the whole mountain.
  const inkGeo = new THREE.BufferGeometry();
  inkGeo.setAttribute('position', new THREE.Float32BufferAttribute(hill.pos, 3));
  { const p = inkGeo.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3(0, -SINK, 0);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).sub(c);
      v.setLength(v.length() + 0.2).add(c);
      p.setXYZ(i, v.x, v.y, v.z);
    } }
  root.add(new THREE.Mesh(inkGeo, inkMat));

  // Boulders tumbled around the entrance.
  const boulders = new THREE.Group(); root.add(boulders);
  for (const [bx, bz, br] of [[T_OUT + 0.6, O + 1.2, 1.1], [T_OUT - 0.4, -O - 1.4, 1.4], [T_OUT + 1.6, -O - 0.4, 0.6], [T_OUT - 1.5, O + 2.4, 0.9]]) {
    const bg = new THREE.IcosahedronGeometry(br, 1);
    const bp = bg.attributes.position;
    for (let i = 0; i < bp.count; i++) { const f = 1 + 0.18 * Math.sin(bp.getX(i) * 4 + bz) * Math.cos(bp.getZ(i) * 3 + bx); bp.setXYZ(i, bp.getX(i) * f, bp.getY(i) * f * 0.75, bp.getZ(i) * f); }
    bg.computeVertexNormals();
    const b = new THREE.Mesh(bg, rockM); b.position.set(bx, br * 0.3, bz); b.rotation.y = bx; boulders.add(b);
    const bi = new THREE.Mesh(bg, inkMat); bi.scale.setScalar(1.06); b.add(bi);
  }
  bake(boulders);

  // Dark floor: black in the cave, fading to snow toward the tunnel mouth.
  const floor = new THREE.Group();
  root.add(floor);
  const disc = new THREE.BufferGeometry(), discPos = [], floorR = RC + 0.3, floorSeg = 120, floorRings = 22;
  for (let ring = 0; ring < floorRings; ring++) for (let s = 0; s < floorSeg; s++) {
    const a0 = s / floorSeg * Math.PI * 2, a1 = (s + 1) / floorSeg * Math.PI * 2;
    const r0 = floorR * ring / floorRings, r1 = floorR * (ring + 1) / floorRings;
    const p0 = [Math.cos(a0) * r0, 0, Math.sin(a0) * r0], p1 = [Math.cos(a0) * r1, 0, Math.sin(a0) * r1];
    const p2 = [Math.cos(a1) * r1, 0, Math.sin(a1) * r1], p3 = [Math.cos(a1) * r0, 0, Math.sin(a1) * r0];
    if (ring === 0) discPos.push(...p0, ...p2, ...p1); // wound to face up
    else discPos.push(...p0, ...p2, ...p1, ...p0, ...p3, ...p2);
  }
  disc.setAttribute('position', new THREE.Float32BufferAttribute(discPos, 3));
  const strip = new THREE.PlaneGeometry(MOUTH - T_IN + 1, (A + 0.25) * 2, 22, 6).toNonIndexed(); strip.rotateX(-Math.PI / 2);
  strip.translate((T_IN + MOUTH) / 2 - 0.5, 0, 0); // reaches into the walls on both sides
  const lo = new THREE.Color(0x0b0f15), hi = new THREE.Color(0xdfe6ef);
  for (const g of [disc, strip]) {
    const p = g.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      p.setY(i, g === disc ? floorH(x, z) : floorH(x, z, false) * (1 - THREE.MathUtils.smoothstep(x, MOUTH - 3, MOUTH - 0.5)) - 0.12 * THREE.MathUtils.smoothstep(x, MOUTH - 1.5, MOUTH));
      const c = lo.clone().lerp(hi, THREE.MathUtils.smoothstep(p.getX(i), RC + 1, MOUTH));
      col.push(c.r, c.g, c.b);
    }
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, darkFloor);
    m.position.y = g === disc ? 0.04 : 0.05;
    floor.add(m);
  }

  // Sporadic little drifts of snow blown in across the dark floor, and the Yeti's log bed.
  root.add(new THREE.Mesh(snowPatches(), snow));
  const props = buildLair(root);

  const inv = new THREE.Matrix4();
  root.updateMatrixWorld(true);
  inv.copy(root.matrixWorld).invert();
  const local = new THREE.Vector3();
  const sides = new WeakMap();
  const lastLocal = new WeakMap();
  const ring = (rx, ry, h) => rx * Math.sqrt(Math.max(0, 1 - (h / ry) ** 2));
  // Top of the actual rock over each spot (local frame), so the wall matches what you see exactly.
  const HG = 0.5, HN = Math.ceil((RM * 1.9) * 2 / HG), H0 = -RM * 1.9;
  let topMap = null, botMap = null; // highest and lowest rock surface over each spot
  const buildTop = () => {
    const raw = new Float32Array(HN * HN).fill(-99), low = new Float32Array(HN * HN).fill(99), q = MG0.attributes.position;
    for (let i = 0; i < q.count; i += 3) {
      const ax = q.getX(i), ay = q.getY(i), az = q.getZ(i), bx = q.getX(i + 1), by = q.getY(i + 1), bz = q.getZ(i + 1), cx = q.getX(i + 2), cy = q.getY(i + 2), cz = q.getZ(i + 2);
      const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(den) < 1e-9) continue;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - H0) / HG)), i1 = Math.min(HN - 1, Math.ceil((Math.max(ax, bx, cx) - H0) / HG));
      const j0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - H0) / HG)), j1 = Math.min(HN - 1, Math.ceil((Math.max(az, bz, cz) - H0) / HG));
      for (let j = j0; j <= j1; j++) for (let ii = i0; ii <= i1; ii++) {
        const x = H0 + ii * HG, z = H0 + j * HG;
        const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den, l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den, l3 = 1 - l1 - l2;
        if (l1 < -0.02 || l2 < -0.02 || l3 < -0.02) continue;
        const y = l1 * ay + l2 * by + l3 * cy, k = j * HN + ii;
        if (y > raw[k]) raw[k] = y;
        if (y < low[k]) low[k] = y;
      }
    }
    topMap = raw; botMap = low;
  };
  // Is there rock in the body's height band (knees to head) within radius r of (x, z)?
  // Overhanging rock high above your head doesn't stop you walking underneath it.
  const rockAt = (x, z, r, h) => {
    const hit = (px, pz) => {
      if (px > 0 && Math.abs(pz) < A && h < SH) return false; // the tunnel's opening
      const fx = (px - H0) / HG, fz = (pz - H0) / HG, i = Math.round(fx), j = Math.round(fz);
      if (i < 0 || j < 0 || i >= HN || j >= HN) return false;
      const k = j * HN + i;
      return topMap[k] > h + 0.7 && botMap[k] < h + 2;
    };
    if (hit(x, z)) return true;
    for (let a = 0; a < 8; a++) if (hit(x + Math.cos(a * Math.PI / 4) * r, z + Math.sin(a * Math.PI / 4) * r)) return true;
    return false;
  };

  return {
    showInterior(player) {
      props.showInterior(Math.hypot(player.x - C.x, player.z - C.z) < 65);
    },
    // The lair proper and its entrance tunnel are reserved for the Yeti. This
    // uses the same local frame and dimensions as the visible cave geometry.
    containsLair(x, z, margin = 0) {
      local.set(x, C.y, z).applyMatrix4(inv);
      return Math.hypot(local.x, local.z) < RC + margin
        || (local.x > T_IN - margin && local.x < MOUTH + margin && Math.abs(local.z) < W + margin);
    },
    // Standing in the furniture (getting up off his bed, say)?
    inFurniture(p, r) {
      local.set(p.x, C.y, p.z).applyMatrix4(inv);
      return props.boxes.some(([x0, z0, x1, z1]) => local.x > x0 - r && local.x < x1 + r && local.z > z0 - r && local.z < z1 + r);
    },
    // Keep a body of radius r (feet at feetY) out of the mound; the tunnel leads inside, the cave keeps it in.
    pushOut(pt, r, feetY) {
      local.copy(pt).applyMatrix4(inv);
      const h = feetY - C.y;
      // Downhill of the mound the ground drops below its base, so the wall must still hold there
      // (it used to switch off below 3 m, letting a jump suddenly snap the player out of the rock).
      if (h > HM * 1.35 || h < -12 || Math.hypot(local.x, local.z) > RM * 1.7 + 3) return;
      const prev = lastLocal.get(pt);
      const d = Math.hypot(local.x, local.z), az = Math.abs(local.z), sg = Math.sign(local.z) || 1;
      const caveLim = ring(RC * 0.92, HC * 0.92, Math.max(0, h) + 1.8) - r - 0.3; // lumpy wall at head height, never at its outermost bulge
      const wasBetween = prev && Math.abs(prev.z) <= W - r + 0.02 && prev.x > T_COL && prev.x < MOUTH && Math.hypot(prev.x - local.x, prev.z - local.z) < 1.5;
      const corridor = local.x > 0 && h < SH && local.x < MOUTH && (az < W || wasBetween);
      if (corridor) {
        // In the tunnel (or its opening into the cave): stay between the walls.
        if (local.x > Math.min(T_COL, caveLim) && az > W - r) local.z = sg * (W - r);
        // Everything up to halfway down it counts as inside. (Going by the round wall's reach put the corner where the
        // tunnel opens into the cave "outside", and turning there threw the player out through the rock.)
        sides.set(pt, local.x < (T_COL + MOUTH) / 2);
      } else {
        let wasIn = sides.get(pt);
        if (wasIn === undefined) wasIn = d < (RC + ring(RM, HM + SINK, h + SINK)) / 2;
        if (wasIn) {
          // Inside the cave: its round wall keeps you in, right up to where the tunnel walls begin.
          if (d > caveLim) {
            if (d > 1e-4) { local.x *= caveLim / d; local.z *= caveLim / d; } else local.x = caveLim;
          }
        } else {
          // Outside: blocked only where the real rock rises above your knees. Slide along it.
          if (!topMap) buildTop();
          if (rockAt(local.x, local.z, r, h)) {
            if (prev && !rockAt(prev.x, prev.z, r, h)) {
              if (!rockAt(local.x, prev.z, r, h)) local.z = prev.z;
              else if (!rockAt(prev.x, local.z, r, h)) local.x = prev.x;
              else { local.x = prev.x; local.z = prev.z; }
            } else if (d > 1e-4) {
              // Already in the rock (e.g. just loaded): walk straight outward until clear.
              const ux = local.x / d, uz = local.z / d;
              let dd = d;
              while (dd < RM * 1.9 && rockAt(ux * dd, uz * dd, r, h)) dd += 0.25;
              local.x = ux * dd; local.z = uz * dd;
            }
          }
        }
        sides.set(pt, wasIn);
      }
      lastLocal.set(pt, { x: local.x, z: local.z });
      if (h < 1.6) for (const [x0, z0, x1, z1] of props.boxes) {
        if (local.x < x0 - r || local.x > x1 + r || local.z < z0 - r || local.z > z1 + r) continue;
        const push = [[x0 - r - local.x, 0], [x1 + r - local.x, 0], [0, z0 - r - local.z], [0, z1 + r - local.z]]
          .sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]))[0];
        local.x += push[0]; local.z += push[1];
      }
      const y = pt.y;
      local.applyMatrix4(root.matrixWorld);
      // Navigation also probes with lightweight {x,y,z} points, not only Vector3s.
      if (typeof pt.set === 'function') pt.set(local.x, y, local.z);
      else { pt.x = local.x; pt.y = y; pt.z = local.z; }
    },
  };
}
