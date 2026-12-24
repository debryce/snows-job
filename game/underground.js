import * as THREE from 'three';
import { IGLOO_POS, IGLOO_ROT } from './igloo.js';
import { outlineHeld } from './hand.js';
import { bake } from './bake.js';
import { createTown } from './town.js';

// The secret snow cave under the igloo: a hole in the igloo floor, a shaft
// with a ladder built from snowman stick arms, a dark tunnel at its foot, and at the end of the tunnel
// a huge domed cavern holding the snowmen's town (town.js). The tunnel slopes down to the town floor.
export const CAVE_FLOOR = -10;
const SHAFT_R = 1.1;  // shaft radius
const SHAFT_X = -2;   // shaft position in igloo space (toward the back)
export const TOWN_FLOOR = -20;
const CA = 42;        // cavern half size along igloo x (toward the middle of the globe)
const CC = 49;        // cavern half size sideways
const CB = 18;        // cavern height
const CAVE_TOP = CAVE_FLOOR + CB; // (in the room group, which is shifted down to the town floor)
const DROP = TOWN_FLOOR - CAVE_FLOOR;
const TW = 1.6;       // tunnel half width
const TH = 3.6;       // tunnel height
const CAVE_WALL_DEPTH = 1.35;
const TX0 = -1.7;     // tunnel's closed end behind the ladder
const RX = 62;        // cavern centre, along igloo x
const WALL_X = RX - CA;
// The front wall is curved, so the top of the doorway is a little farther into the
// room than its feet.  TX1 is the furthest point used by collision; the mesh itself
// is fitted point-by-point to the ellipsoid below.
const TX1 = WALL_X + 0.75;
const SLOPE0 = 2.2, SLOPE1 = 19.7; // the tunnel floor slopes down between these
const tunnelFloor = (x) => {
  const t = Math.min(1, Math.max(0, (x - SLOPE0) / (SLOPE1 - SLOPE0)));
  return CAVE_FLOOR + DROP * t * t * (3 - 2 * t);
};
const cavernWallX = (y, z) => RX - CA * Math.sqrt(Math.max(0, 1 - (y / CB) ** 2 - (z / CC) ** 2));
const cavernOuterWallX = (y, z) => RX - (CA + CAVE_WALL_DEPTH) * Math.sqrt(Math.max(0,
  1 - (y / (CB + CAVE_WALL_DEPTH)) ** 2 - (z / (CC + CAVE_WALL_DEPTH)) ** 2));
// Every mesh at the town entrance uses this same arch, so the tunnel, wall opening,
// and the visible thickness of the cave wall cannot drift apart.
// Tunnel arch height at sideways offset z, and where each arch angle starts: on the
// shaft's cylinder where the shaft is in the way, otherwise at the x = 0 end wall.
// The tunnel starts exactly as wide as the shaft, so its walls flow straight out of
// the shaft's round wall, then widens to full width a few metres along.
const tunnelW = (x) => SHAFT_R + (TW - SHAFT_R) * THREE.MathUtils.smoothstep(x, SHAFT_R, 4.5);
const tunnelStartX = (a) => Math.sin(a) * SHAFT_R;
// Strata texture density per metre, shared by the shaft and tunnel so they read as one surface.
const TEX_U = 0.06, TEX_V = 0.18;
// Arch angles for the tunnel tube, including the exact angles where it meets the shaft's sides.
const ANGLES = (() => {
  const list = [];
  for (let j = 0; j <= 48; j++) list.push(Math.PI * j / 48);
  return list.sort((x, y) => x - y).filter((v, i, l) => i === 0 || v - l[i - 1] > 1e-4);
})();
const PATCH_CUT = 2.0, PATCH_OUT = 3.0; // dome hole size / fitted wall patch size (in arch scales)
const portalPoint = (a, scale = 1, outer = false) => {
  const y = Math.sin(a) * TH * scale;
  const z = Math.cos(a) * TW * scale;
  return [outer ? cavernOuterWallX(y, z) : cavernWallX(y, z), DROP + y, z];
};

function wobble(geo, amount, seed) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 3.1 + seed) * Math.sin(v.y * 2.7 + seed * 2) + 0.5 * Math.sin(v.z * 3.7 + seed * 3);
    p.setXYZ(i, v.x + n * amount, v.y + n * amount * 0.6, v.z + n * amount);
  }
  geo.computeVertexNormals();
  return geo;
}


// Broad wind-carved bands instead of the old polka-dot/speckled cave finish.
function caveStrataTex(repeat) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 256, 256);
  bg.addColorStop(0, '#d8e6f0'); bg.addColorStop(0.5, '#b9ccdc'); bg.addColorStop(1, '#e8f1f7');
  g.fillStyle = bg; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 18; i++) {
    const y = i * 15 + Math.sin(i * 2.4) * 7;
    g.strokeStyle = i % 3 ? 'rgba(255,255,255,0.22)' : 'rgba(75,115,150,0.16)';
    g.lineWidth = 3 + (i % 4);
    g.beginPath();
    for (let x = -10; x <= 266; x += 16) {
      const yy = y + Math.sin(x * 0.035 + i * 1.7) * (4 + i % 5);
      if (x < 0) g.moveTo(x, yy); else g.lineTo(x, yy);
    }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  return t;
}

function softSnowTex(repeat) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#edf4f8'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 28; i++) {
    const y = Math.random() * 256;
    g.strokeStyle = `rgba(150,185,210,${0.025 + Math.random() * 0.04})`;
    g.lineWidth = 2 + Math.random() * 5;
    g.beginPath(); g.moveTo(-10, y);
    for (let x = 0; x < 280; x += 28) g.lineTo(x, y + Math.sin(x * 0.035 + i) * 7);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  return t;
}

const carrotRay = new THREE.Raycaster();

export function createUnderground(scene) {
  const root = new THREE.Group();
  root.position.copy(IGLOO_POS);
  root.rotation.y = IGLOO_ROT;
  root.userData.underground = true;
  scene.add(root);
  const cave = new THREE.Group(); // centred under the shaft
  cave.position.x = SHAFT_X;
  root.add(cave);
  const props = new THREE.Group(); // gets ink outlines
  cave.add(props);
  const room = new THREE.Group(); // the big snowman room at the end of the tunnel
  room.position.set(RX, DROP, 0);
  props.add(room);
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });

  const wallMat = mat(0xffffff, { map: caveStrataTex([8, 4]), side: THREE.DoubleSide, flatShading: true });
  const floorMat = mat(0xffffff, { map: softSnowTex([12, 12]) });

  // Cave dome: half ellipsoid with an opening where the tunnel comes in.
  {
    // The entrance needs much smaller facets than the rest of the cavern.  This
    // keeps the cut edge tight to the tunnel instead of spanning it with a few
    // large triangles.
    const src = new THREE.SphereGeometry(1, 320, 140).toNonIndexed();
    const p = src.attributes.position, uv = src.attributes.uv;
    const P = [], PO = [], U = [], v = new THREE.Vector3();
    for (let t = 0; t < p.count; t += 3) {
      let cx = 0, cz = 0;
      for (let j = 0; j < 3; j++) { v.fromBufferAttribute(p, t + j); cx += v.x * CA; cz += v.z * CC; }
      let cy = 0;
      for (let j = 0; j < 3; j++) cy += p.getY(t + j) * CB / 3;
      // Cut the doorway a little outside the fitted tunnel ring.  The old opening
      // was smaller than the tube, leaving the cavern wall piercing through it.
      // The hole is cut generously (PATCH_CUT) and a finely fitted wall patch
      // (below) fills from the portal frame out past the jagged hole edge.
      let touchesDoor = false;
      for (let j = 0; j < 3; j++) {
        v.fromBufferAttribute(p, t + j);
        const z = v.z * CC, y = v.y * CB;
        if (v.x < 0 && y > -0.6 && (z / (TW * PATCH_CUT)) ** 2 + (y / (TH * PATCH_CUT)) ** 2 < 1) touchesDoor = true;
      }
      if (touchesDoor) continue;
      for (let j = 0; j < 3; j++) {
        v.fromBufferAttribute(p, t + j);
        let x = v.x * CA, z = v.z * CC;
        // No lumps near the doorway, so the dome meets the fitted patch exactly.
        const pr = v.x < 0 ? Math.hypot(z / TW, v.y * CB / TH) : 99;
        const lumpAmt = THREE.MathUtils.smoothstep(pr, PATCH_OUT + 0.3, PATCH_OUT + 2);
        const lump = 1 + lumpAmt * 0.05 * Math.sin(v.x * 9 + v.z * 5) * Math.cos(v.y * 7 + v.z * 3);
        if (v.y < 0.98) { x *= lump; z *= lump; }
        const y = v.y * CB * (v.y > 0.05 ? lump : 1);
        P.push(x, y, z);
        // A second ellipsoid behind the visible cave face gives the boundary real
        // volume instead of leaving a paper-thin, see-through surface.
        const nx = x / CA, ny = y / CB, nz = z / CC;
        const nl = Math.hypot(nx, ny, nz) || 1;
        PO.push(x + CAVE_WALL_DEPTH * nx / nl,
          y + CAVE_WALL_DEPTH * ny / nl,
          z + CAVE_WALL_DEPTH * nz / nl);
        U.push(uv.getX(t + j), uv.getY(t + j));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.computeVertexNormals();
    const dome = new THREE.Mesh(g, wallMat);
    dome.userData.noInk = true;
    dome.position.y = CAVE_FLOOR;
    room.add(dome);

    const og = new THREE.BufferGeometry();
    og.setAttribute('position', new THREE.Float32BufferAttribute(PO, 3));
    og.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    og.computeVertexNormals();
    const outerDome = new THREE.Mesh(og, wallMat);
    outerDome.userData.noInk = true;
    outerDome.position.y = CAVE_FLOOR;
    room.add(outerDome);
  }
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 64), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.scale.set(CA * 1.06, CC * 1.06, 1);
  floor.position.y = CAVE_FLOOR + 0.01;
  room.add(floor);

  // The dark tunnel: a lumpy arched tube from behind the ladder to the room, with a hole in its roof
  // where the shaft comes down.
  const tunnelMat = mat(0x9fb3c5, { map: caveStrataTex([6, 2]), side: THREE.DoubleSide, flatShading: true });
  {
    const NX = 72, NA = ANGLES.length - 1, P = [], U = [];
    const pt = (i, j) => {
      const a = ANGLES[j], x0 = tunnelStartX(a);
      const nominalX = x0 + (TX1 - x0) * i / NX;
      // Keep the shaft intersection mathematically exact; roughness resumes after
      // the two surfaces are safely overlapping.
      const lump = nominalX < SHAFT_R + 0.45 || nominalX > WALL_X - 1.25 ? 1
        : 1 + 0.07 * Math.sin(nominalX * 2.3 + j * 1.7) * Math.cos(nominalX * 1.1 - j);
      const y = tunnelFloor(nominalX) - CAVE_FLOOR + Math.sin(a) * TH * lump;
      const z = Math.cos(a) * tunnelW(nominalX) * lump;
      // Bend the last few rows onto the actual ellipsoid instead of ending on a
      // flat plane in front of it.
      const fit = THREE.MathUtils.smoothstep(i, NX - 4, NX);
      const wallX = cavernWallX(y - DROP, z);
      const x = THREE.MathUtils.lerp(nominalX, wallX, fit);
      return [x, y, z];
    };
    for (let i = 0; i < NX; i++) for (let j = 0; j < NA; j++) {
      const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1);
      P.push(...a, ...b, ...c, ...a, ...c, ...d);
      // World-scaled UVs: u along the passage, v up the wall (height), like the shaft.
      for (const q of [a, b, c, a, c, d]) U.push(q[0] * TEX_U + q[2] * TEX_U * 0.5, q[1] * TEX_V);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.computeVertexNormals();
    const tube = new THREE.Mesh(g, tunnelMat);
    tube.position.y = CAVE_FLOOR;
    cave.add(tube);
    // Let the floor run beneath the uneven feet of the arch.  The old floor ended at
    // exactly TW while the wobbled tunnel sometimes reached a little farther, leaving
    // bright cracks through to the empty scene.
    const floorLen = WALL_X - TX0 + 0.3;
    const tfg = new THREE.PlaneGeometry(floorLen, TW * 2.4, 60, 4);
    tfg.rotateX(-Math.PI / 2);
    const fp = tfg.attributes.position;
    for (let i = 0; i < fp.count; i++) fp.setY(i, tunnelFloor(fp.getX(i) + (TX0 + WALL_X) / 2) + 0.012);
    tfg.computeVertexNormals();
    const tf = new THREE.Mesh(tfg, tunnelMat);
    tf.position.set((TX0 + WALL_X) / 2, 0, 0);
    cave.add(tf);
    tf.userData.shaft = true;

    // A solid portal frame uses the same mathematical points as the last tunnel
    // row.  Its front face covers the tessellated doorway edge, while its reveal
    // runs through the full depth of the new three-dimensional cave wall.
    const collarP = [], collarU = [];
    for (let j = 0; j < NA; j++) {
      const a0 = Math.PI * j / NA, a1 = Math.PI * (j + 1) / NA;
      const o0 = portalPoint(a0, 1.12), o1 = portalPoint(a1, 1.12);
      const i0 = portalPoint(a0, 0.98), i1 = portalPoint(a1, 0.98);
      collarP.push(...o0, ...o1, ...i1, ...o0, ...i1, ...i0);
      collarU.push(j / NA, 0, (j + 1) / NA, 0, (j + 1) / NA, 1, j / NA, 0, (j + 1) / NA, 1, j / NA, 1);

      const d0 = portalPoint(a0, 1.12, true), d1 = portalPoint(a1, 1.12, true);
      collarP.push(...d0, ...d1, ...o1, ...d0, ...o1, ...o0);
      collarU.push(j / NA, 0, (j + 1) / NA, 0, (j + 1) / NA, 1, j / NA, 0, (j + 1) / NA, 1, j / NA, 1);
    }
    const collarG = new THREE.BufferGeometry();
    collarG.setAttribute('position', new THREE.Float32BufferAttribute(collarP, 3));
    collarG.setAttribute('uv', new THREE.Float32BufferAttribute(collarU, 2));
    collarG.computeVertexNormals();
    const collar = new THREE.Mesh(collarG, tunnelMat);
    // ringPoint is already expressed in cave-local height.
    collar.position.y = CAVE_FLOOR;
    cave.add(collar);
    // Fitted wall patch: a fine ring of small quads, every vertex placed exactly
    // on the cavern surface, running from the collar's outer edge out past the
    // dome's cut hole.  Nudged a hair into the room so it always wins over the
    // coarser dome facets it overlaps.
    {
      const NS = 24, PP = [], PU = [];
      const wp = (a, s) => {
        const y = Math.sin(a) * TH * s, z = Math.cos(a) * TW * s;
        const nx = (cavernWallX(y, z) - RX) / CA, ny = y / CB, nz = z / CC;
        const nl = Math.hypot(nx, ny, nz) || 1;
        // Pull toward the room centre by a few cm, more as we leave the frame.
        const k = 0.015 + 0.05 * (s - 1.12) / (PATCH_OUT - 1.12);
        return [cavernWallX(y, z) - k * nx / nl, DROP + y - k * ny / nl, z - k * nz / nl];
      };
      for (let i = 0; i < NS; i++) for (let j = 0; j < NA; j++) {
        const s0 = 1.12 + (PATCH_OUT - 1.12) * i / NS, s1 = 1.12 + (PATCH_OUT - 1.12) * (i + 1) / NS;
        const a0 = Math.PI * j / NA, a1 = Math.PI * (j + 1) / NA;
        const A = i === 0 ? portalPoint(a0, 1.12) : wp(a0, s0), B = i === 0 ? portalPoint(a1, 1.12) : wp(a1, s0);
        const C = wp(a1, s1), D = wp(a0, s1);
        PP.push(...A, ...D, ...C, ...A, ...C, ...B);
        // Same UVs the dome sphere uses there, so the wall texture runs straight across.
        for (const q of [A, D, C, A, C, B]) {
          const nx = (q[0] - RX) / CA, ny = (q[1] - DROP) / CB, nz = q[2] / CC;
          const nl = Math.hypot(nx, ny, nz) || 1;
          PU.push(Math.atan2(nz, -nx) / (Math.PI * 2), 1 - Math.acos(ny / nl) / Math.PI);
        }
      }
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.Float32BufferAttribute(PP, 3));
      pg.setAttribute('uv', new THREE.Float32BufferAttribute(PU, 2));
      pg.computeVertexNormals();
      const patch = new THREE.Mesh(pg, wallMat);
      patch.position.y = CAVE_FLOOR;
      cave.add(patch);
    }
    // A few faint blue ice crystals poking out of the tunnel walls.
    const crys = mat(0x8fc4ff, { emissive: 0x2a5a9a, emissiveIntensity: 0.6, roughness: 0.2, flatShading: true });
    for (let i = 0; i < 16; i++) {
      const x = 2 + i * (TX1 - 3) / 16, side = i % 2 ? 1 : -1;
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.12 + (i % 3) * 0.05, 0), crys);
      c.scale.y = 2;
      c.position.set(x, tunnelFloor(x) + 0.6 + (i * 0.37 % 1.4), side * (tunnelW(x) - 0.15));
      c.rotation.set(0.3 * side, i, 0.4 * side);
      props.add(c);
    }
  }
  // A single overlapping snow floor closes the last possible hairline beneath the
  // cylindrical shaft/tunnel union while keeping the ladder landing walkable.
  const junctionFloor = new THREE.Mesh(new THREE.CircleGeometry(SHAFT_R + 0.16, 32), tunnelMat);
  junctionFloor.rotation.x = -Math.PI / 2;
  junctionFloor.position.y = CAVE_FLOOR + 0.018;
  cave.add(junctionFloor);
  junctionFloor.userData.shaft = true;

  // One continuous shaft-and-tunnel shell. The back half of the shaft runs to the floor; its front
  // half stops exactly on the tunnel's arch, using the very same points where the tunnel tube starts,
  // so the two surfaces share one seam with nothing to see through.
  {
    const NY = 18, topY = 0.08, bottomY = CAVE_FLOOR - 0.12;
    const cols = []; // [x, z, bottom]
    for (let k = 0; k <= 12; k++) { // back half, z from +R round the back to -R
      const phi = Math.PI / 2 + Math.PI * k / 12;
      cols.push([Math.cos(phi) * SHAFT_R, Math.sin(phi) * SHAFT_R, bottomY]);
    }
    // Front half, from z = -R back to +R along the tunnel's own start points.
    for (let j = ANGLES.length - 1; j >= 0; j--) {
      const a = ANGLES[j];
      cols.push([tunnelStartX(a), Math.cos(a) * SHAFT_R, CAVE_FLOOR + Math.sin(a) * TH - 0.02]);
    }
    const P = [], U = [];
    const point = (i, c) => [c[0], topY + (c[2] - topY) * i / NY, c[1]];
    for (let i = 0; i < NY; i++) for (let j = 0; j < cols.length - 1; j++) {
      const a = point(i, cols[j]), b = point(i + 1, cols[j]), c = point(i + 1, cols[j + 1]), d = point(i, cols[j + 1]);
      P.push(...a, ...b, ...c, ...a, ...c, ...d);
      // Same world-scaled mapping as the tunnel (tunnel mesh sits CAVE_FLOOR lower).
      for (const q of [a, b, c, a, c, d]) U.push(q[0] * TEX_U + q[2] * TEX_U * 0.5, (q[1] - CAVE_FLOOR) * TEX_V);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.computeVertexNormals();
    const shaftMesh = new THREE.Mesh(g, tunnelMat); shaftMesh.userData.shaft = true;
    cave.add(shaftMesh);
  }
  // Snowy rim around the hole.
  const rim = new THREE.Mesh(wobble(new THREE.TorusGeometry(SHAFT_R + 0.12, 0.16, 8, 28), 0.03, 5), tunnelMat);
  rim.rotation.x = Math.PI / 2; rim.scale.z = 0.5; rim.position.y = 0.04;
  props.add(rim);
  rim.userData.shaft = true;

  // Ladder on the back side of the shaft, built from snowman stick arms: bent knobbly branch rails
  // and stick-arm rungs ending in little twig fingers.
  const LADDER_X = -SHAFT_R + 0.22;
  const sticks = [mat(0x6b4426), mat(0x5a3820), mat(0x7a5232)];
  let stageY = null; // pieces of one stick share a build stage, so a half-built ladder has no floating twigs
  const twig = (a, b, r0, r1, m, parent) => {
    const dir = new THREE.Vector3().subVectors(b, a), l = dir.length();
    const c = new THREE.Mesh(wobble(new THREE.CylinderGeometry(r1, r0, l, 6, Math.max(1, Math.round(l * 4))), r0 * 0.25, l * 7), m);
    c.position.copy(a).addScaledVector(dir, 0.5);
    c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    if (stageY !== null) c.userData.stageY = stageY;
    parent.add(c);
  };
  const ladder = new THREE.Group();
  ladder.position.x = LADDER_X;
  props.add(ladder);
  ladder.userData.shaft = true;
  const top = 0.9, bottom = CAVE_FLOOR;
  const W3 = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const s of [-1, 1]) {
    // Each rail is a few arms joined end to end, each slightly bent, with knots and side twigs.
    let y = bottom, k = 0, prev = W3(0, bottom, s * 0.34);
    while (y < top) {
      y = Math.min(top, y + 0.55);
      const next = W3(Math.sin(k * 2.3 + s) * 0.035, y, s * (0.34 + Math.sin(k * 1.7 + s * 2) * 0.03));
      stageY = (prev.y + next.y) / 2;
      twig(prev, next, 0.055, 0.05, sticks[(k + (s > 0 ? 1 : 0)) % 3], ladder);
      if (k % 3 === 1) {
        const knot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 7, 5), sticks[1]);
        knot.position.copy(next); knot.scale.set(1, 1.4, 1); knot.userData.stageY = stageY; ladder.add(knot);
      }
      if (k % 4 === 2) twig(next, next.clone().add(W3(0.04, 0.22, s * 0.16)), 0.022, 0.01, sticks[k % 3], ladder);
      prev = next; k++;
    }
  }
  for (let y = bottom + 0.3, i = 0; y < top - 0.1; y += 0.4, i++) {
    const m = sticks[i % 3], yy = y + Math.sin(i * 3.1) * 0.03, bend = Math.sin(i * 5.1) * 0.03;
    stageY = yy;
    const a = W3(0.03, yy, -0.42), mid = W3(0.05 + bend, yy + Math.sin(i * 2.2) * 0.025, 0), b = W3(0.03, yy + Math.sin(i * 4.4) * 0.02, 0.42);
    twig(a, mid, 0.03, 0.035, m, ladder);
    twig(mid, b, 0.035, 0.028, m, ladder);
    // Twig fingers sticking out past the rail on one end, like the hand end of a snowman arm.
    const end = i % 2 ? b : a, sd = i % 2 ? 1 : -1;
    twig(end, end.clone().add(W3(0.02, 0.09, sd * 0.13)), 0.016, 0.008, m, ladder);
    twig(end, end.clone().add(W3(0.03, -0.05, sd * 0.14)), 0.016, 0.008, m, ladder);
    twig(end, end.clone().add(W3(-0.04, 0.02, sd * 0.15)), 0.014, 0.007, m, ladder);
  }
  stageY = null;

  // Just a few isolated icicles near the outer roof; the main ceiling stays open and readable.
  const ice = mat(0xcfe8ff, { roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.9 });
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2, k = 0.68 + Math.random() * 0.2;
    const x = Math.cos(a) * CA * k, z = Math.sin(a) * CC * k;
    if (x < -CA * 0.6 && Math.abs(z) < TW + 0.5) continue;
    const roof = CAVE_FLOOR + CB * Math.sqrt(Math.max(0, 1 - (x / CA) ** 2 - (z / CC) ** 2)) - 0.05;
    const h = 0.4 + Math.random() * 1.4;
    const icicle = new THREE.Mesh(new THREE.ConeGeometry(0.1 + Math.random() * 0.12, h, 6), ice);
    icicle.rotation.x = Math.PI;
    icicle.position.set(x, roof - h / 2 + 0.05, z);
    room.add(icicle);
  }

  // Three snowmen, like the drawing: little black hat, purple hat, tall black top hat.
  const coal = mat(0x1b1b1b), carrot = mat(0xf07a1a), stick = mat(0x6b4426);
  const limb = (a, b, r0, r1, m, parent) => {
    const dir = new THREE.Vector3().subVectors(b, a), l = dir.length();
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, l, 6), m);
    c.position.copy(a).addScaledVector(dir, 0.5);
    c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    parent.add(c);
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const snowmen = [];
  const makeSnowman = (z, hat, scarf, seed, sizes) => {
    const g = new THREE.Group();
    g.position.set(-CA + 13 + Math.sin(seed) * 0.4, CAVE_FLOOR, z);
    g.rotation.y = -Math.PI / 2 + Math.sin(seed * 3) * 0.3; // face the tunnel
    room.add(g);
    const snow = mat(0xf7fbff, { roughness: 0.95 });
    let y = 0;
    const balls = [];
    sizes.forEach((r, i) => {
      const b = new THREE.Mesh(wobble(new THREE.SphereGeometry(r, 18, 14), r * 0.05, seed + i), snow);
      b.position.set(Math.sin(seed + i) * 0.05, y + r * 0.92, 0);
      b.scale.y = 0.92;
      g.add(b);
      balls.push([b.position.y, r]);
      y += r * 1.7;
    });
    const [hy, hr] = balls[2], [my, mr] = balls[1];
    // Face: coal eyes, carrot nose, coal smile.
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.12, 8, 6), coal);
      e.position.set(s * hr * 0.35, hy + hr * 0.25, hr * 0.88); g.add(e);
    }
    const nose = new THREE.Mesh(new THREE.ConeGeometry(hr * 0.13, hr * 0.8, 8), carrot);
    nose.rotation.x = Math.PI / 2 - 0.15; nose.position.set(0, hy, hr * 1.25); g.add(nose);
    for (let k = 0; k < 5; k++) {
      const a = -0.6 + k * 0.3;
      const m = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.06, 6, 4), coal);
      m.position.set(Math.sin(a) * hr * 0.55, hy - hr * 0.35 - Math.cos(a) * hr * 0.12 + hr * 0.12, Math.cos(a) * hr * 0.85);
      g.add(m);
    }
    // Buttons down the middle ball.
    for (let k = 0; k < 3; k++) {
      const bt = new THREE.Mesh(new THREE.SphereGeometry(mr * 0.09, 8, 6), coal);
      const a = 0.45 - k * 0.4;
      bt.position.set(0, my + Math.sin(a) * mr * 0.9, Math.cos(a) * mr * 0.93); g.add(bt);
    }
    // Stick arms with little twigs.
    for (const s of [-1, 1]) {
      const a = V(s * mr * 0.85, my + mr * 0.25, 0), b = V(s * mr * 2.1, my + mr * (0.7 + Math.sin(seed * s) * 0.3), 0.1);
      limb(a, b, 0.035, 0.022, stick, g);
      const mid = a.clone().lerp(b, 0.7);
      limb(mid, mid.clone().add(V(s * 0.15, 0.22, 0)), 0.02, 0.012, stick, g);
      limb(b, b.clone().add(V(s * 0.18, -0.05, 0.08)), 0.018, 0.01, stick, g);
    }
    // Knitted scarf with a hanging tail.
    const sc = mat(scarf);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(hr * 0.82, hr * 0.17, 8, 20), sc);
    ring.rotation.x = Math.PI / 2; ring.position.y = hy - hr * 0.75; g.add(ring);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(hr * 0.3, hr * 0.9, hr * 0.1), sc);
    tail.position.set(hr * 0.45, hy - hr * 1.15, hr * 0.75); tail.rotation.z = 0.2; g.add(tail);
    // Hat.
    const hm = mat(hat.color);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(hr * hat.brim, hr * hat.brim, hr * 0.06, 20), hm);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(hr * hat.top, hr * hat.top * 1.05, hr * hat.h, 20), hm);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(hr * hat.top * 1.07, hr * hat.top * 1.08, hr * 0.14, 20), mat(hat.band));
    const hatG = new THREE.Group();
    hatG.position.y = hy + hr * 0.82; hatG.rotation.z = Math.sin(seed * 5) * 0.15;
    brim.position.y = 0; crown.position.y = hr * hat.h / 2; band.position.y = hr * 0.1;
    hatG.add(brim, crown, band);
    g.add(hatG);
    snowmen.push(g);
  };
  // The three greeting snowmen are taken out for now (makeSnowman kept for later).
  // makeSnowman(-3.6, { color: 0x1d1d1d, band: 0x8a1c1c, brim: 0.6, top: 0.38, h: 0.35 }, 0x2e7d32, 1.3, [0.62, 0.45, 0.32]);
  // makeSnowman(3, { color: 0x7b2d8e, band: 0xe0c040, brim: 0.75, top: 0.45, h: 0.45 }, 0xc62828, 2.7, [0.6, 0.44, 0.33]);
  // makeSnowman(5.2, { color: 0x151515, band: 0x1565c0, brim: 0.7, top: 0.48, h: 1.0 }, 0x1565c0, 4.1, [0.66, 0.5, 0.36]);

  const town = createTown(room, CAVE_FLOOR, CAVE_TOP, CA, CC);

  // The ladder in LADDER_STAGES pieces from the bottom up, so it can be rebuilt one stick at a time.
  const LADDER_STAGES = 30;
  const ladderStages = [];
  for (let i = 0; i < LADDER_STAGES; i++) { const g = new THREE.Group(); ladderStages.push(g); }
  for (const c of [...ladder.children]) {
    const k = Math.max(0, Math.min(LADDER_STAGES - 1, Math.floor(((c.userData.stageY ?? c.position.y) - bottom) / (top - bottom) * LADDER_STAGES)));
    ladderStages[k].add(c);
  }
  for (const g of ladderStages) ladder.add(g);
  outlineHeld(props, 0.03);
  // Speed: merge the houses, shops, garden and ladder into a few meshes each (they never move).
  // Done a few at a time after the game starts, so loading (and every live swap) isn't held up by it.
  const toBake = [...town.still.map((s) => [s.root, s.keep]), ...ladderStages.map((g) => [g, []])];
  const bakeSome = () => {
    const t = performance.now();
    while (toBake.length && performance.now() - t < 6) bake(...toBake.shift());
    if (toBake.length) setTimeout(bakeSome, 16);
  };
  setTimeout(bakeSome, 300);
  // Everything past the shaft (the tunnel and the town), hidden while the player is up top.
  const deep = [...cave.children, ...props.children].filter((o) => o !== props && !o.userData.shaft);
  let deepShown = true;
  // Stop at the roots of hidden interiors instead of updating the whole town.
  for (const o of deep) {
    if (!o.children.length) continue;
    const update = o.updateMatrixWorld;
    o.updateMatrixWorld = function (force) {
      if (this.visible) update.call(this, force);
    };
  }

  root.updateMatrixWorld(true); // world positions are needed right away (hole, ladder), not after the first render
  const toLocal = new THREE.Matrix4().copy(cave.matrixWorld).invert();
  const L = new THREE.Vector3();
  const local = (p) => L.copy(p).applyMatrix4(toLocal);
  const shaftWorld = new THREE.Vector3(0, 0, 0).applyMatrix4(cave.matrixWorld);
  const ladderDir = new THREE.Vector3(-1, 0, 0).transformDirection(cave.matrixWorld);
  const snowmanSpots = snowmen.map((s) => [s.position.x + RX, s.position.z]);
  const STEP_UP = 0.7;
  const inBlock = (h, x, z, r) => {
    const dx = x - h.x, dz = z - h.z;
    return Math.abs(dx * h.cos - dz * h.sin) < h.hw + r && Math.abs(dx * h.sin + dz * h.cos) < h.hd + r;
  };
  const houses = town.colliders.map((c) => {
    const h = { ...c, x: c.x + RX, cos: Math.cos(c.ry), sin: Math.sin(c.ry) };
    for (const d of town.doors) if (d.collider === c) d.house = h;
    return h;
  });
  const setDoor = (d, open, autoClose = false) => {
    d.open = open;
    d.autoClose = open && autoClose ? 3.5 : 0;
    if (d.house) d.house.top = open ? -1 : 20;
  };
  // Start of the game: waking up in your bedroom in the big house, facing the bedroom doorway.
  // (Town layout: the big house sits at (24.5, -25.5) turned -90°, the bedroom is its -x end.)
  const HRY = -Math.PI / 2 - 0.02, hco = Math.cos(HRY), hsi = Math.sin(HRY);
  const houseToCave = (lx, lz) => new THREE.Vector3(24.5 + lx * hco + lz * hsi + RX, 0, -25.5 - lx * hsi + lz * hco);
  const start = houseToCave(-5.6, 1.0).applyMatrix4(cave.matrixWorld);
  start.y = TOWN_FLOOR + 1.7;
  const sDir = houseToCave(1, 1.0).sub(houseToCave(0, 1.0)).transformDirection(cave.matrixWorld);
  const startYaw = Math.atan2(-sDir.x, -sDir.z);

  const seatYaw = Math.atan2(-new THREE.Vector3(1, 0, 0).transformDirection(cave.matrixWorld).x, -new THREE.Vector3(1, 0, 0).transformDirection(cave.matrixWorld).z); // benches face +x
  return {
    ladderStages: LADDER_STAGES,
    // How many pieces of the ladder are standing (all of them unless it's being rebuilt).
    setLadderBuilt(n) { ladderStages.forEach((g, i) => { g.visible = i < n; }); },
    showDeep(down, up, player) {
      // From the surface the shaft is only visible through the small hole inside the igloo.
      root.visible = down || (up && Math.hypot(player.x - shaftWorld.x, player.z - shaftWorld.z) < 16);
      if (down === deepShown) return;
      deepShown = down;
      for (const o of deep) o.visible = down;
    },
    // Nearest bench seat within reach: where the player sits (feet), and where they stand back up.
    // The fridge the player is standing in front of, if any.
    fridgeNear(p, reach = 1.3) {
      const l = local(p);
      return town.fridges.find((f) => Math.hypot(l.x - (f.x + RX), l.z - f.z) < reach) || null;
    },
    fridgesOpen: () => town.fridges.map((f) => f.open),
    // The front door the player is standing at, with whether they're on the inside.
    doorNear(p, reach = 1.6) {
      const l = local(p);
      for (const d of town.doors) {
        if (Math.hypot(l.x - (d.x + RX), l.z - d.z) > reach) continue;
        const inside = Math.hypot(l.x - (d.inX + RX), l.z - d.inZ) < Math.hypot(l.x - (d.x + RX), l.z - d.z);
        return { door: d, inside };
      }
      return null;
    },
    setDoor,
    bandGuitar: town.guitar,
    bulb: town.bulb,
    doorsOpen: () => town.doors.map((d) => d.open),
    setDoorsOpen(list) { if (Array.isArray(list)) town.doors.forEach((d, i) => { setDoor(d, !!list[i]); d.a = d.open ? 1 : 0; }); },
    // The carrot in an open fridge that this ray points at, if any: { f, i }.
    carrotAt(ray, maxT = 2.6) {
      const objs = [];
      town.fridges.forEach((f, fi) => { if (f.a > 0.6) f.carrots.forEach((c, ci) => { if (c.visible) { c.userData.pick = [fi, ci]; objs.push(c); } }); });
      if (!objs.length) return null;
      carrotRay.set(ray.origin, ray.direction);
      carrotRay.far = maxT;
      const hit = carrotRay.intersectObjects(objs, true)[0];
      if (!hit) return null;
      let o = hit.object;
      while (o && !o.userData.pick) o = o.parent;
      return o ? { f: o.userData.pick[0], i: o.userData.pick[1] } : null;
    },
    takeCarrot(c) { const g = town.fridges[c.f]?.carrots[c.i]; if (g) g.visible = false; },
    // Which carrots are gone from each fridge.
    carrotsTaken: () => town.fridges.map((f) => f.carrots.map((c, i) => (c.visible ? -1 : i)).filter((i) => i >= 0)),
    restockFridges() { for (const f of town.fridges) for (const c of f.carrots) c.visible = true; },
    setCarrotsTaken(list) {
      if (!Array.isArray(list)) return;
      town.fridges.forEach((f, fi) => { if (Array.isArray(list[fi])) for (const i of list[fi]) if (f.carrots[i]) f.carrots[i].visible = false; });
    },
    setFridgesOpen(list) {
      if (Array.isArray(list)) town.fridges.forEach((f, i) => { f.open = !!list[i]; f.a = f.open ? 1 : 0; });
    },
    seatNear(p, reach = 1.6) {
      const l = local(p);
      let best = null, bd = reach;
      for (const s of town.seats) {
        const z = THREE.MathUtils.clamp(l.z, s.z - s.half, s.z + s.half), x = s.x + RX;
        const d = Math.hypot(l.x - x, l.z - z);
        if (d < bd) { bd = d; best = { x, z, top: s.top, standTop: s.standTop || 0 }; }
      }
      if (!best) return null;
      const seat = new THREE.Vector3(best.x, 0, best.z).applyMatrix4(cave.matrixWorld);
      seat.y = TOWN_FLOOR + best.top;
      const stand = new THREE.Vector3(best.x + 0.95, 0, best.z).applyMatrix4(cave.matrixWorld);
      stand.y = TOWN_FLOOR + best.standTop;
      return { seat, stand, yaw: seatYaw };
    },
    // Is a point in the open air of the shaft, tunnel or cavern (not in rock, snow houses or the ground)?
    containsPoint(p, margin = 0) {
      if (p.y > 0) return false;
      const l = local(p), y = p.y;
      const ry = (y - TOWN_FLOOR) / (CB - margin);
      if (y > TOWN_FLOOR + margin && ((l.x - RX) / (CA - margin)) ** 2 + (l.z / (CC - margin)) ** 2 + ry * ry < 1) {
        const above = y - TOWN_FLOOR;
        for (const h of houses) if (above < h.top && inBlock(h, l.x, l.z, 0)) return false;
        return true;
      }
      if (l.x > TX0 && l.x < TX1 + 0.5 && Math.abs(l.z) < tunnelW(l.x) - margin) {
        const f = tunnelFloor(l.x);
        if (y > f + margin && y < f + TH - margin) return true;
      }
      return Math.hypot(l.x, l.z) < SHAFT_R - margin && y > CAVE_FLOOR + margin;
    },
    hole: { x: shaftWorld.x, z: shaftWorld.z, r: SHAFT_R },
    ladderDir,
    // The thin contact volume follows the ladder face instead of capturing the whole shaft.
    onLadder(p, feet, r = 0.28) {
      const l = local(p);
      return feet >= CAVE_FLOOR - 0.05 && feet <= 0.9
        && Math.abs(l.x - (LADDER_X + 0.18)) < r + 0.32
        && Math.abs(l.z) < 0.58 + r;
    },
    // The ladder is solid: keep the body a hand's reach in front of it.
    pushLadder(p, r, feet) {
      if (feet > top) return;
      const l = local(p);
      if (Math.hypot(l.x, l.z) > SHAFT_R + 0.6 || Math.abs(l.z) > 0.55 + r) return;
      const minX = LADDER_X + 0.12 + r + 0.15;
      if (l.x >= minX || l.x < LADDER_X - 0.3) return;
      l.x = minX;
      const y = p.y;
      l.applyMatrix4(cave.matrixWorld);
      p.set(l.x, y, l.z);
    },
    // Where the player hangs while climbing, and where they step off at the top (on the igloo floor).
    climbSpot: new THREE.Vector3(LADDER_X + 0.45, 0, 0).applyMatrix4(cave.matrixWorld),
    topExit: new THREE.Vector3(SHAFT_R + 0.7, 0, 0).applyMatrix4(cave.matrixWorld),
    bottomExit: new THREE.Vector3(1.7, CAVE_FLOOR, 0).applyMatrix4(cave.matrixWorld), // at the foot of the ladder, facing down the tunnel
    // Inside the open hole (you fall in if you walk over it).
    inHole(p, r = 0) { const l = local(p); return Math.hypot(l.x, l.z) < SHAFT_R - r; },
    bottom: TOWN_FLOOR,
    start,
    startYaw,
    // A spot in the player's big house (house-local x, height above the floor, z) in the world, and the
    // camera yaw that looks along a house-local direction.
    houseToWorld: (lx, y, lz) => { const v = houseToCave(lx, lz).applyMatrix4(cave.matrixWorld); v.y = TOWN_FLOOR + y; return v; },
    houseYaw(dx, dz) {
      const d = houseToCave(dx, dz).sub(houseToCave(0, 0)).transformDirection(cave.matrixWorld);
      return Math.atan2(-d.x, -d.z);
    },
    // From the town's own layout coordinates (as used in town.js) to the world, and the turn between them.
    townToWorld: (x, y, z) => room.localToWorld(new THREE.Vector3(x, CAVE_FLOOR + y, z)),
    townYaw: IGLOO_ROT,
    update(dt, player) {
      town.update(dt);
      const lp = player ? local(player) : null;
      for (const d of town.doors) {
        if (!d.open || !(d.autoClose > 0)) continue;
        d.autoClose -= dt;
        if (d.autoClose > 0) continue;
        // Leave the door open while the player is still inside that house, then
        // close it as soon as they have walked back out.
        if (lp && d.house && inBlock(d.house, lp.x, lp.z, 0.2)) { d.autoClose = 0.2; continue; }
        setDoor(d, false);
      }
    },
    // Is this spot above the cavern, tunnel or shaft (so the player is allowed below the globe floor)?
    over(p) {
      const l = local(p);
      return ((l.x - RX) / CA) ** 2 + (l.z / CC) ** 2 < 1.05 || (l.x > TX0 - 0.3 && l.x < TX1 + 0.3 && Math.abs(l.z) < TW + 0.3) || Math.hypot(l.x, l.z) < SHAFT_R + 0.2;
    },
    // Height of the tunnel roof above this spot, or null where there's no low roof.
    ceilingAt(p) {
      const l = local(p);
      if (p.y > -3) return null; // up on the surface, above the tunnel: no roof
      if (l.x < SHAFT_R + 0.3 || l.x > WALL_X || Math.abs(l.z) > TW + 0.3) return null;
      const tw = tunnelW(l.x), k = Math.min(0.95, Math.abs(l.z) / tw);
      return tunnelFloor(l.x) + TH * 0.85 * Math.sqrt(1 - k * k);
    },
    // Ground under the feet, or null if this isn't the cave.
    groundAt(p, feet) {
      if (feet > -0.3) return this.inHole(p, 0.25) ? CAVE_FLOOR : null;
      const l = local(p);
      if (((l.x - RX) / CA) ** 2 + (l.z / CC) ** 2 < 1.05) {
        // Stand on the highest low solid (step, bench, stage, porch) the feet can reach.
        let top = 0;
        const fh = feet - TOWN_FLOOR + STEP_UP;
        for (const h of houses) if (!h.furn && h.top <= fh && h.top > top && inBlock(h, l.x, l.z, 0)) top = h.top;
        return TOWN_FLOOR + top;
      }
      if (l.x > TX0 - 0.3 && l.x < TX1 + 0.3 && Math.abs(l.z) < TW + 0.3) return tunnelFloor(l.x);
      return Math.hypot(l.x, l.z) < SHAFT_R + 0.2 ? CAVE_FLOOR : null;
    },
    // Keep a body inside the shaft, the tunnel and the cavern walls, and out of the houses and snowmen.
    constrain(p, r, feet) {
      if (feet > -0.3) return;
      const l = local(p);
      const head = feet + 1.8 - TOWN_FLOOR;
      const s = Math.sqrt(Math.max(0.05, 1 - (Math.max(0, head) / CB) ** 2));
      const ra = CA * s - r, rc = CC * s - r;
      const roomK = Math.hypot((l.x - RX) / ra, l.z / rc);
      const inTunnel = l.x >= 0 && l.x <= TX1 && Math.abs(l.z) <= TW;
      if (roomK > 1) {
        const abovePassage = feet > CAVE_FLOOR + 0.12;
        if (abovePassage && l.x < SLOPE0) {
          // Up in the shaft.
          const max = SHAFT_R - r, d = Math.hypot(l.x, l.z);
          if (d > max) { l.x *= max / d; l.z *= max / d; }
        } else {
          const tw = tunnelW(l.x) * 0.8 - r;
          // At the landing, the allowed shape is the circular shaft joined to one
          // forward-facing tunnel.  In particular, the back half of the semicircle
          // is solid and can no longer be walked through.
          const inShaft = Math.hypot(l.x, l.z) <= SHAFT_R - r;
          if (inShaft) {
            // Already inside the round landing: leave it alone.
          } else if (l.x >= 0 && l.x <= TX1 + 0.25 && (Math.abs(l.z) <= TW || l.x < WALL_X - 2)) {
            // The passage continues only from the forward side of the shaft.
            l.z = THREE.MathUtils.clamp(l.z, -tw, tw);
          } else if (l.x < 0) {
            const max = SHAFT_R - r, d = Math.hypot(l.x, l.z);
            if (d > max) { l.x *= max / d; l.z *= max / d; }
          } else {
            l.x = RX + (l.x - RX) / roomK;
            l.z /= roomK;
          }
        }
      } else {
        if (inTunnel) { const tw = tunnelW(l.x) * 0.8 - r; if (roomK > 1) l.z = THREE.MathUtils.clamp(l.z, -tw, tw); }
        for (const h of houses) {
          if (!h.furn && feet - TOWN_FLOOR + STEP_UP >= h.top) continue; // low enough to step onto (furniture never is)
          // Push out of the house's rotated footprint.
          const dx = l.x - h.x, dz = l.z - h.z;
          const lx = dx * h.cos - dz * h.sin, lz = dx * h.sin + dz * h.cos;
          const ex = h.hw + r, ez = h.hd + r;
          if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
            let nx = lx, nz = lz;
            if (ex - Math.abs(lx) < ez - Math.abs(lz)) nx = Math.sign(lx || 1) * ex; else nz = Math.sign(lz || 1) * ez;
            l.x = h.x + nx * h.cos + nz * h.sin;
            l.z = h.z - nx * h.sin + nz * h.cos;
          }
        }
      }
      for (const [sx, sz] of snowmanSpots) {
        const dx = l.x - sx, dz = l.z - sz, dd = Math.hypot(dx, dz), min = 0.65 + r;
        if (dd < min && dd > 1e-4) { l.x = sx + dx / dd * min; l.z = sz + dz / dd * min; }
      }
      const y = p.y;
      l.applyMatrix4(cave.matrixWorld);
      p.set(l.x, y, l.z);
    },
  };
}
