import * as THREE from 'three';
import { bake } from './bake.js';
import { nearby } from './nearby.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Rolling snow countryside over the whole globe and a pine forest along the
// north / north-west glass. Layout is seeded so it's the same every load.
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
// Point on the floor by angle from north (-z) toward west (-x), and distance from the middle.
const at = (phi, r) => [-Math.sin(phi) * r, -Math.cos(phi) * r];

// Landscape like a map: a big high hillside under the forest (north / north-west), the rest of the
// border raised into broad rolling banks of uneven height, and a few wide, gentle swells and lower
// dips inside. Flattened around the buildings.
const SWELLS = [ // x, z, radius, height (wide and low)
  [-20, -12, 15, 1.4],
  [18, -22, 16, 1.8],
  [-6, 26, 14, 1.1],
  [28, 20, 13, 1.3],
  [-48, -30, 25, 2.2],
  [24, -60, 28, 2.5],
  [-62, 22, 24, 2.0],
  [52, 35, 29, 2.2],
  [-18, 68, 27, 1.9],
  [72, 4, 22, 1.7],
];
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const FLAT = [
  [0, 0, 11],         // start, and the giant Christmas tree in the middle
  [-8, 58, 11],       // original cabin in the south village
  [-25, 59, 6],        // campfire and its ring of rock seats, west of the cabin
  [2, 60, 30],         // south village: main street and its two rows of homes
  [-20, 87, 22],       // the street turning west near the glass, and its homes
  [0, -8.5, 3],       // easel
  [-99.45, 10.52, 11.5], // igloo and its tunnel (IGLOO_POS), out at the west edge
  [57, -57, 27],       // castle and its deep footprint near the north-east glass
  [-1, -66, 7],        // northern woodcutter workshop and its worked-earth yard
  [-68, 65, 20],       // the mushroom village (gnomehouse.js)
  [79, 40, 22],        // Santa's cookie bakery on the east side (bakery.js)
  [91, 23, 11],        // the bakery storage room's south wing
  [-89, -25, 16],      // the ice fortress against the western glass (icefortress.js)
  [-3, -94, 9],        // the camping ground at E1/F1 (CAMP)
  [28, -79, 22],       // the castle garden's hedge maze (castlegarden.js)
  [86, -4, 19],        // the giant gingerbread house by the east glass (gingerhouse.js)
];
// Scenery that must stay open without flattening the surrounding terrain.
const TREE_CLEAR = [[25, -7, 7.5], [53, -28, 6.5]]; // frozen pond and its footbridge; the big ice Santa statue
// World [x, z] of a spot beside the castle: `side` steps to its right (minus = left, toward the garden) as you
// face its front door, `back` steps past the front wall (minus = out in front).
export const byCastle = (side, back) => [47 + (back + side) * Math.SQRT1_2, -47 + (side - back) * Math.SQRT1_2];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function baseHeight(x, z) {
  // Level ground first: it is the commonest answer, and then none of the rest matters.
  // The snow banks run right out into the glass all the way round: no gap to walk down into behind them.
  // Long, feathered shoulders keep foundations level without drawing obvious circular
  // cut-outs in the hills when the terrain is seen from the map camera.
  let mask = 1;
  for (let i = 0; i < FLAT.length; i++) {
    const f = FLAT[i], dx = x - f[0], dz = z - f[1], fr = f[2], d2 = dx * dx + dz * dz;
    if (d2 <= fr * fr) return 0;
    if (d2 < (fr + 16) * (fr + 16)) mask *= smooth(fr, fr + 16, Math.sqrt(d2));
  }
  const r = Math.hypot(x, z), phi = Math.atan2(-x, -z); // 0 = north, + toward west
  // Rolling raised border, uneven all the way around.
  const rimH = 2.6 + 1.4 * Math.sin(phi * 2 + 1.3) + 0.9 * Math.sin(phi * 3 - 0.7) + 0.5 * Math.sin(phi * 5 + 2);
  let h = smooth(65, 103, r) * Math.max(0.4, rimH * 1.35);
  // The forest hillside: wide and high, climbing toward the glass.
  const da = angDiff(phi, 0.55);
  h = Math.max(h, Math.exp(-da * da / 0.35) * smooth(30, 103, r) * 11.5);
  // Broad gentle swells inside.
  for (let i = 0; i < SWELLS.length; i++) {
    const s = SWELLS[i], dx = x - s[0], dz = z - s[1], sr = s[2], d2 = dx * dx + dz * dz;
    if (d2 >= sr * sr) continue; // out of its reach: adds nothing
    const c = Math.cos(Math.sqrt(d2) / sr * Math.PI) * 0.5 + 0.5;
    h += s[3] * c * Math.sqrt(c);
  }
  return h * mask;
}
// The Yeti's snow mound up on the forest hillside near the north-west glass: the ground under it is
// levelled off (not dropped to zero) so the cave floor is flat. Its trees are cleared too.
// The camping ground on the hillside west of the middle (campsite.js): kept clear of trees.
export const CAMP = { x: -3, z: -94, r: 8 }; // on the line between map squares E1 and F1
export const YETI_CAVE = { x: -48.8, z: -67.6, r: 27 };
YETI_CAVE.y = baseHeight(YETI_CAVE.x, YETI_CAVE.z);
// Two craggy peaks flanking the Yeti's mountain, one each side of it (seen from its entrance), a little behind.
export const YETI_PEAKS = (() => {
  const d = Math.hypot(YETI_CAVE.x, YETI_CAVE.z), dx = -YETI_CAVE.x / d, dz = -YETI_CAVE.z / d; // toward the middle
  return [[1, 13, 24, 3], [-1, 12, 21, 7]].map(([s, r, h, seed]) => ({
    x: YETI_CAVE.x - dx * 3 - dz * s * 34, z: YETI_CAVE.z - dz * 3 + dx * s * 34, r, h, seed,
  }));
})();
export function heightAt(x, z) {
  const h = baseHeight(x, z);
  const t = smooth(YETI_CAVE.r, YETI_CAVE.r + 16, Math.hypot(x - YETI_CAVE.x, z - YETI_CAVE.z));
  return YETI_CAVE.y + (h - YETI_CAVE.y) * t;
}

export function createTerrain(scene, room, hole) {
  const root = new THREE.Group();
  scene.add(root);

  // One continuous grid, coloured exactly like the old flat floor, with soft shading on the slopes.
  const SIZE = 244, SEG = 344; // reaches the glass even where the dome bulges out above the floor
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)));
  geo.computeVertexNormals();
  const snow = new THREE.ShaderMaterial({
    uniforms: { R: { value: room.radius }, CY: { value: room.centerY }, EDGE: { value: room.radius + 1 },
      hole: { value: new THREE.Vector3(hole.x, hole.z, hole.r) }, light: { value: 1 } },
    vertexShader: `
      varying vec3 p; varying vec3 n;
      void main() { p = (modelMatrix * vec4(position, 1.0)).xyz; n = normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `
      uniform float R, CY, EDGE, light;
      uniform vec3 hole;
      varying vec3 p; varying vec3 n;
      void main() {
        if (length(p.xz) > min(EDGE, sqrt(max(0.0, R*R - (p.y-CY)*(p.y-CY)))) || length(p.xz - hole.xy) < hole.z) discard; // trimmed at the glass
        float seam = exp(-max(p.y, sqrt(max(0.0, R*R - (p.y-CY)*(p.y-CY))) - length(p.xz)) * 0.6);
        vec3 c = mix(vec3(0.93, 0.95, 0.98), vec3(1.0), clamp(p.y / (CY + R), 0.0, 1.0));
        c *= 1.0 - 0.14 * seam;
        vec3 L = normalize(vec3(0.45, 1.0, 0.3));
        c *= 1.0 + 0.9 * (dot(normalize(n), L) - L.y); // slopes facing away from the light get a soft shadow
        gl_FragColor = vec4(c * light, 1.0);
      }`,
  });
  // Share vertices and normals across tile seams. Only the indices and bounds differ.
  const tile = SEG / 2;
  for (let z = 0; z < SEG; z += tile) for (let x = 0; x < SEG; x += tile) {
    const part = new THREE.BufferGeometry();
    part.setAttribute('position', p);
    part.setAttribute('normal', geo.attributes.normal);
    const indices = new Uint32Array(tile * tile * 6);
    const bounds = new THREE.Box3(), point = new THREE.Vector3();
    for (let row = 0; row <= tile; row++) {
      const start = ((z + row) * SEG + x) * 6;
      if (row < tile) indices.set(geo.index.array.subarray(start, start + tile * 6), row * tile * 6);
      for (let col = 0; col <= tile; col++) {
        bounds.expandByPoint(point.fromBufferAttribute(p, (z + row) * (SEG + 1) + x + col));
      }
    }
    part.setIndex(new THREE.BufferAttribute(indices, 1));
    part.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
    root.add(new THREE.Mesh(part, snow));
  }

  // --- Pine trees: tall bare trunk at the bottom, then jagged stacked tiers of needles with snow on top ---
  const trees = new THREE.Group();
  root.add(trees);
  const trunks = [];
  const greens = [0x1f5e2a, 0x24692f, 0x1a5224, 0x2a7034];
  const barks = [0x4a2f24, 0x6b4a36, 0x7a5640];
  const wobble = (geo, amt, s) => {
    const p = geo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = Math.sin(v.x * 3 + s) * Math.cos(v.z * 3.3 + s * 2) + 0.6 * Math.sin(v.y * 2.1 + s * 3);
      p.setXYZ(i, v.x * (1 + n * amt), v.y, v.z * (1 + n * amt));
    }
    geo.computeVertexNormals();
    return geo;
  };

  // A thick forest on the hillside, then a scattering of lone pines around the rest of the globe.
  const spots = [];
  for (let n = 0; n < 180; n++) spots.push(at(-0.35 + rnd() * 1.8, 55 + rnd() * 52));
  for (let n = 0; n < 150; n++) spots.push(at(rnd() * Math.PI * 2, 25 + rnd() * 80));
  // Keep the pine that used to grow through the frozen pond, but move it beyond the far bank.
  for (let i = 0; i < spots.length; i++) {
    const dx = spots[i][0] - 25, dz = spots[i][1] + 7, d = Math.hypot(dx, dz);
    if (d >= 7.5) continue;
    const a = d > .01 ? Math.atan2(dz, dx) : i * 2.4, r = 9.5 + i % 3;
    spots[i] = [25 + Math.cos(a) * r, -7 + Math.sin(a) * r];
  }
  // A little grove round the campfire in the corner west of the cabin (inside the village's flat ground).
  const grove = [[-33, 52], [-35.5, 60], [-32.5, 67.5], [-27, 49.5], [-19.5, 48], [-39, 54], [-37, 68.5], [-28.5, 70.5], [-40.5, 62]];
  // Irregular woodland around the mushroom village. These are deliberately
  // placed just beyond its ring of houses so the lane and the approach remain
  // open while the village feels tucked into the surrounding forest.
  const mushroomGrove = [
    [-84, 48], [-79, 44], [-73, 42], [-67, 45], [-61, 43], [-55, 47],
    [-49, 51], [-46, 57], [-44, 64], [-46, 71], [-49, 78], [-54, 84],
    [-60, 88], [-67, 86], [-75, 79], [-81, 74], [-84, 68], [-85, 59],
    [-77, 47], [-70, 49], [-57, 50], [-51, 61], [-51, 72], [-59, 82],
  ];
  // Pines behind the outer village homes and around the open snow at the end
  // of the street. Kept irregular and far enough from the walls to leave a
  // walkable strip around every house.
  const outerVillageGrove = [
    [-39, 98], [-30, 102], [-20, 104], [-10, 104.5], [2, 104.5],
    [20, 102], [29, 98], [34, 91], [31, 82],
    [22, 75], [23, 63], [22, 51], [21.5, 40],
  ];
  // Dense rings of pines around the Yeti's mountain. Leave a winding lane in
  // front of the cave for the Yeti's daily walk through the woods.
  const cd = Math.hypot(YETI_CAVE.x, YETI_CAVE.z), cfx = -YETI_CAVE.x / cd, cfz = -YETI_CAVE.z / cd;
  const cpx = -cfz, cpz = cfx;
  const trail = [[27, 0], [33, -8], [41, -13], [47, -4], [45, 10], [37, 15], [31, 8]];
  const yetiGrove = [];
  for (const [ring, count, off] of [[30, 18, 0.13], [37, 23, 0.31], [44, 27, 0.07]]) for (let k = 0; k < count; k++) {
    const a = k / count * Math.PI * 2 + off;
    const f = Math.cos(a) * ring, s = Math.sin(a) * ring;
    if (f > 24 && Math.abs(s) < 8) continue;
    if (trail.some(([tf, ts]) => Math.hypot(f - tf, s - ts) < 5.2)) continue;
    const x = YETI_CAVE.x + cfx * f + cpx * s, z = YETI_CAVE.z + cfz * f + cpz * s;
    if (YETI_PEAKS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 2)) continue;
    yetiGrove.push([x, z]);
  }
  // A few pines round the camping ground at E1/F1.
  const campGrove = [];
  for (let k = 0; k < 11; k++) {
    const a = k / 11 * Math.PI * 2 + 0.4, r = 14.5 + (k % 3) * 1.6;
    campGrove.push([-3 + Math.cos(a) * r, -94 + Math.sin(a) * r]);
  }
  // Sporadic pines round the castle, clear of its path, the garden's two gates and the ice Santa.
  const castleGrove = [
    [22, 3], [27, -3], [24, 11], [31, 6], [35, -5], [29, 15], [21, 19], [34, 14], [26, 24], [37, 3], [19, -20], [10, -22], [30, -12], // right
    [-16.5, -5], [-12, -11], [-17, -17], [-25, -14], [-30, -11], [-42, -12], [-47, -17], [-28, -22], [-10, -24], [-56, -2], [-58, 8], [-55, 16], // left
  ].map(([s, b]) => byCastle(s, b));
  const forced = spots.length;
  spots.push(...campGrove, ...grove, ...mushroomGrove, ...outerVillageGrove, ...yetiGrove, ...castleGrove);
  // Keep the tree beside the Yeti cave's outer wall from clipping into the mound.
  const treeExclusions = [[-74.75, -41.23, 3], [-89, -25, 21]]; // ...and the ice fortress
  const clear = (x, z) => FLAT.every(([fx, fz, fr]) => Math.hypot(x - fx, z - fz) > fr + 4)
    && TREE_CLEAR.every(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) > cr)
    && Math.hypot(x - hole.x, z - hole.z) > hole.r + 5 && Math.hypot(x - YETI_CAVE.x, z - YETI_CAVE.z) > YETI_CAVE.r + 2 && YETI_PEAKS.every((k) => Math.hypot(x - k.x, z - k.z) > k.r + 2) && Math.hypot(x - CAMP.x, z - CAMP.z) > CAMP.r + 2 && Math.hypot(x, z) < 108;
  const groves = new Map();
  const tmpM = new THREE.Matrix4();
  for (let i = 0; i < spots.length; i++) {
    const [x, z] = spots[i];
    if (treeExclusions.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr)) continue;
    if ((i < forced && !clear(x, z)) || trunks.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 3.4)) continue;
    const H = 8 + rnd() * 6;            // total height
    const W = 1.6 + rnd() * 1.4;        // widest tier radius
    const bare = H * (0.18 + rnd() * 0.12); // bare trunk below the needles
    { // Every tree, branches and tip included, stays inside the glass.
      const y0 = heightAt(x, z), d = Math.hypot(x, z);
      if (d + W + 0.6 > room.radiusAt(y0 + 1) || d + 0.6 > room.radiusAt(y0 + H)) continue;
    }
    const t = new THREE.Group();
    t.position.set(x, heightAt(x, z) - 0.15, z);
    t.rotation.y = rnd() * 6.28;
    t.rotation.z = (rnd() - 0.5) * 0.06;

    const tg = wobble(new THREE.CylinderGeometry(0.16, 0.3, H * 0.85, 8, 6), 0.08, i).toNonIndexed();
    const bc = new THREE.Color(barks[i % 3]), bcol = new Float32Array(tg.attributes.position.count * 3);
    for (let q = 0; q < bcol.length; q += 3) bcol.set([bc.r, bc.g, bc.b], q);
    tg.setAttribute('color', new THREE.BufferAttribute(bcol, 3));
    const trunk = new THREE.Mesh(tg);
    trunk.position.y = H * 0.425;
    t.add(trunk);

    const tiers = 5 + Math.floor(rnd() * 3);
    const span = H - bare;
    for (let k = 0; k < tiers; k++) {
      const f = k / tiers;
      const r = W * (1 - f * 0.85) * (0.9 + rnd() * 0.2);
      const h = span / tiers * 1.7;
      const y = bare + span * f + h / 2;
      // Jagged skirt: alternate long and short points around the bottom edge.
      let geo = new THREE.ConeGeometry(r, h, 26, 4);
      const p = geo.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const yy = p.getY(j);
        if (yy < -h / 2 + 0.01) {
          const a = Math.atan2(p.getZ(j), p.getX(j));
          const s = 1 + 0.18 * Math.sin(a * 7 + k * 2.1 + i);
          p.setX(j, p.getX(j) * s); p.setZ(j, p.getZ(j) * s);
          p.setY(j, yy - 0.15 * (s - 0.82));
        }
      }
      geo = wobble(geo, 0.05, k + i * 3).toNonIndexed();
      geo.computeVertexNormals();
      // Heavy, uneven snow cover across nearly every bough, with a few green facets still showing.
      const col = new Float32Array(geo.attributes.position.count * 3);
      const gc = new THREE.Color(greens[i % 4]), wc = new THREE.Color(0xf6f9ff), pp = geo.attributes.position;
      for (let j = 0; j < pp.count; j += 3) {
        const cy = (pp.getY(j) + pp.getY(j + 1) + pp.getY(j + 2)) / 3 / h + 0.5; // 0 bottom .. 1 tip
        const cx = (pp.getX(j) + pp.getX(j + 1) + pp.getX(j + 2)) / 3, cz = (pp.getZ(j) + pp.getZ(j + 1) + pp.getZ(j + 2)) / 3;
        const n = Math.sin(cx * 9 + k * 1.7 + i) * Math.cos(cz * 8 - i) * 0.5 + 0.5;
        const snowy = cy > 0.08 && n > 0.14 + (1 - cy) * 0.08;
        const c = snowy ? wc : gc;
        for (let q = 0; q < 3; q++) col.set([c.r, c.g, c.b], (j + q) * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const tier = new THREE.Mesh(geo);
      tier.position.y = y;
      tier.rotation.y = rnd() * 6.28;
      t.add(tier);
    }
    trunks.push([x, z]);
    const cell = Math.floor(x / 80) + ',' + Math.floor(z / 80);
    if (!groves.has(cell)) groves.set(cell, [[], [], []]);
    const [trunkGeos, needleGeos, inkGeos] = groves.get(cell);
    // Bake this tree into the shared meshes, with an ink shell (a slightly bigger, inside-out copy) per piece.
    t.updateMatrixWorld(true);
    t.traverse((m) => {
      if (!m.isMesh) return;
      const g = m.geometry; g.deleteAttribute('uv');
      g.computeBoundingBox();
      const size = g.boundingBox.getSize(new THREE.Vector3()), c = g.boundingBox.getCenter(new THREE.Vector3());
      const k = (v) => (v + 0.1) / v;
      const ink = new THREE.BufferGeometry();
      ink.setAttribute('position', g.attributes.position.clone());
      ink.applyMatrix4(tmpM.makeTranslation(-c.x, -c.y, -c.z)).scale(k(size.x), k(size.y), k(size.z)).translate(c.x, c.y, c.z);
      inkGeos.push(ink.applyMatrix4(m.matrixWorld));
      (m === trunk ? trunkGeos : needleGeos).push(g.applyMatrix4(m.matrixWorld));
    });
  }
  const barkM = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.95 });
  const needleM = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.9 }); // (its shapes are faceted already)
  const inkM = new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.BackSide });
  for (const [trunkGeos, needleGeos, inkGeos] of groves.values()) {
    const grove = new THREE.Group(), line = new THREE.Mesh(mergeGeometries(inkGeos), inkM);
    grove.add(new THREE.Mesh(mergeGeometries(trunkGeos), barkM), new THREE.Mesh(mergeGeometries(needleGeos), needleM));
    bake(grove);
    trees.add(...grove.children, line);
  }

  let near = null;

  return {
    heightAt,
    trunks, // [x, z] of every pine
    // Day/night brightness for the unlit snow ground (1 = full day).
    // The shader writes display colours directly, so the light level is converted the same way lit
    // materials' output is (gamma), keeping the snow exactly as dim as everything else.
    setLight(k) { snow.uniforms.light.value = Math.pow(k, 1 / 2.2); },
    // Don't walk through the trunks.
    pushOut(p, r) {
      if (!near || near.size !== trunks.length) near = nearby(trunks, ([x, z]) => [x, z, 0.35]);
      for (const [x, z] of near(p.x, p.z)) {
        const dx = p.x - x, dz = p.z - z, min = 0.35 + r;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min) {
          const d = Math.sqrt(d2);
          if (d < 1e-4) p.x = x + min;
          else { p.x = x + dx / d * min; p.z = z + dz / d * min; }
        }
      }
    },
  };
}
