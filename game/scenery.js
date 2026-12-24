import * as THREE from 'three';
import { nearby } from './nearby.js';
import { PointLight } from './gfx.js';
import { bake } from './bake.js';
import { wobble, mat } from './townkit.js';
import { byCastle } from './terrain.js';
import { buildIceSanta } from './icesanta.js';
import { buildIceFortress } from './icefortress.js';

// Small storybook landmarks scattered through the open snow.  They are kept in
// one baked group so the extra detail does not turn into hundreds of draw calls.
export function createSnowGlobeScenery(scene, heightAt) {
  const root = new THREE.Group();
  scene.add(root);
  const ink = new THREE.MeshBasicMaterial({ color: 0x17191c, side: THREE.BackSide });
  const M = {
    wood: mat(0x754724), darkWood: mat(0x452a1b), end: mat(0xb9834d), iron: mat(0x29323a, { metalness: 0.25 }),
    stone: mat(0x71808b), stone2: mat(0x9aa8b1), stoneDark: mat(0x5a646d), plank2: mat(0x8a5a32), snow: mat(0xf4f8fc), ice: mat(0x82d9ec, { roughness: 0.25, metalness: 0.05 }),
    iceDark: mat(0x3daecb, { roughness: 0.22 }), icePale: mat(0xb8e6eb, { roughness: .48 }), iceDeep: mat(0x397d8b, { roughness: .3 }),
    red: mat(0xb72d2c), green: mat(0x27683c), green2: mat(0x3b7948), gold: mat(0xd8a93f),
    rope: mat(0x9c7a4c), berry: mat(0xb7242b), reed: mat(0x80683b), glow: mat(0xffd06a, { emissive: 0xff9b32, emissiveIntensity: 1.5 }),
    earth: mat(0x6a5135), chips: mat(0xc49357), bark: mat(0x39251a), mortar: mat(0x46525a), copper: mat(0x8c542f, { metalness: 0.35 }),
  };
  const blockers = [];
  const rockTops = []; // boulders: solid from the side, but you can stand on top
  const icePatches = [];
  const walkableBridges = [];
  const bridgeRails = []; // [centre x, centre z] of bridges whose side rails can't be walked through
  const add = (geo, material, x, y, z, o = {}) => {
    const m = new THREE.Mesh(geo, material); m.position.set(x, y, z);
    if (o.rot) m.rotation.set(...o.rot); if (o.scale) m.scale.set(...o.scale);
    (o.parent || root).add(m);
    if (o.ink !== false) {
      const shell = new THREE.Mesh(geo, ink); shell.scale.set(1.035, 1.035, 1.035); shell.userData.outline = true; m.add(shell);
    }
    return m;
  };
  const cylinderBetween = (a, b, r, material, parent = root, sides = 8) => {
    const d = new THREE.Vector3().subVectors(b, a), m = add(new THREE.CylinderGeometry(r, r, d.length(), sides), material, 0, 0, 0, { parent });
    m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m;
  };
  const base = (x, z) => heightAt(x, z);

  // An irregular frozen pond, ringed with stones, cattails and a little bowed footbridge.
  {
    const x = 25, z = -7, y = base(x, z), g = new THREE.Group(); g.position.set(x, y, z); root.add(g);
    add(wobble(new THREE.CylinderGeometry(5.2, 5.35, 0.11, 24), 0.14, 14), M.ice, 0, 0.04, 0, { parent: g, scale: [1, 1, 0.66] });
    icePatches.push([x, z, 5.25, 3.5, 0]); // slippery, except up on the bridge
    // A dense, hand-placed-looking border of mixed stones: rounded boulders, flat slabs, angular chunks
    // and tall leaning shards, half sunk in the snow, some snow-capped, with pebbles between. The two
    // bridge landings are kept clear.
    {
      const hr = (k) => { const v = Math.sin(k * 127.1 + 31.7) * 43758.5453; return v - Math.floor(v); };
      const stoneMats = [M.stone, M.stone2, M.stoneDark];
      const onLanding = (px, pz) => Math.abs(px + 2.55) < 1.75 && Math.abs(pz) > 2.2;
      const rock = (i, px, pz, size) => {
        if (onLanding(px, pz)) return;
        const kind = i % 5, m = stoneMats[Math.floor(hr(i + 9) * 3)], ry = hr(i + 3) * 6.28;
        let geo, sc, yy;
        if (kind === 0) { geo = wobble(new THREE.IcosahedronGeometry(size, 1), size * .12, i); sc = [1.2, .7, 1]; yy = size * .3; }
        else if (kind === 1) { geo = wobble(new THREE.BoxGeometry(size * 2.1, size * .55, size * 1.5, 2, 1, 2), size * .1, i); sc = [1, 1, 1]; yy = size * .18; }
        else if (kind === 2) { geo = wobble(new THREE.DodecahedronGeometry(size, 0), size * .1, i); sc = [1, .85, 1.1]; yy = size * .45; }
        else if (kind === 3) { geo = wobble(new THREE.OctahedronGeometry(size, 0), size * .08, i); sc = [1.45, .55, .9]; yy = size * .3; }
        else { geo = wobble(new THREE.TetrahedronGeometry(size * 1.1, 1), size * .12, i); sc = [1.1, .75, 1]; yy = size * .35; }
        const tilt = (hr(i + 5) - .5) * .2;
        add(geo, m, px, yy, pz, { parent: g, rot: [tilt, ry, (hr(i + 6) - .5) * .2], scale: sc });
        // Solid from the side, but low enough to hop onto and over.
        rockTops.push([x + px, z + pz, size * Math.max(sc[0], sc[2]) * (kind === 1 ? .95 : .85), y, y + size * [1, .46, 1.15, .8, 1][kind]]);
        if (hr(i + 11) > .55) // a cap of snow on top
          add(wobble(new THREE.SphereGeometry(size * .7, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), size * .05, i + 3), M.snow,
            px, yy + size * sc[1] * (kind === 1 ? .3 : .55), pz, { parent: g, rot: [0, ry, 0], scale: [1.05, .35, .9], ink: false });
      };
      const N = 58;
      for (let i = 0; i < N; i++) {
        const a = (i + (hr(i) - .5) * .3) / N * Math.PI * 2, rr = 1 + hr(i + 1) * .04;
        rock(i, Math.cos(a) * 5.65 * rr, Math.sin(a) * 3.8 * rr, .32 + hr(i + 2) * .34);
      }
      for (let i = 0; i < 40; i++) { // a second row of smaller stones packed just behind
        const a = (i + hr(i + 40) * .6) / 40 * Math.PI * 2, rr = 1.1 + hr(i + 41) * .05;
        rock(100 + i, Math.cos(a) * 5.65 * rr, Math.sin(a) * 3.8 * rr, .16 + hr(i + 42) * .2);
      }
      for (let i = 0; i < 40; i++) { // pebbles tucked between them
        const a = hr(i + 70) * Math.PI * 2, rr = 1.03 + hr(i + 71) * .08, px = Math.cos(a) * 5.65 * rr, pz = Math.sin(a) * 3.8 * rr;
        if (onLanding(px, pz)) continue;
        add(new THREE.DodecahedronGeometry(.07 + hr(i + 72) * .07, 0), i % 2 ? M.stone : M.stoneDark, px, .04, pz,
          { parent: g, rot: [hr(i) * 3, hr(i + 1) * 3, 0], scale: [1, .6, 1], ink: false });
      }
    }
    // Fine blue cracks under the ice.
    for (const [ax, az, bx, bz] of [[-2.6,-.6,-.4,.2],[-.4,.2,.9,-.6],[.9,-.6,2.4,-.3],[-.4,.2,.1,1.3],[.9,-.6,1.2,-1.55]])
      cylinderBetween(new THREE.Vector3(ax, .115, az), new THREE.Vector3(bx, .115, bz), .035, M.iceDark, g, 5);
    // An arched timber footbridge: stone landings, two curved stringers, gapped planks with nail heads,
    // posts with snowy caps, a curved handrail with spindles, and snow along the rails.
    {
      const BX = -2.55, L = 3.1, deckY = (zz) => .26 + Math.sin((zz + L) / (2 * L) * Math.PI) * .62;
      const slope = (zz) => Math.atan(Math.cos((zz + L) / (2 * L) * Math.PI) * Math.PI / (2 * L) * .62);
      // Stone landings at each end, the planks resting on them.
      for (const e of [-1, 1]) {
        for (let k = 0; k < 4; k++)
          add(wobble(new THREE.BoxGeometry(.62, .34, .55, 2, 1, 2), .03, 300 + k + e * 7), k % 2 ? M.stone : M.stone2,
            BX - .95 + k * .63, .12, e * (L + .05), { parent: g, rot: [0, (k - 1.5) * .05, 0] });
        add(wobble(new THREE.BoxGeometry(2.6, .08, .6, 3, 1, 2), .03, 320 + e), M.snow, BX, .3, e * (L + .1), { parent: g, ink: false });
      }
      // Two curved stringers under the deck.
      for (const sx of [-.78, .78]) for (let i = 0; i < 12; i++) {
        const z0 = -L + i / 12 * 2 * L, z1 = -L + (i + 1) / 12 * 2 * L;
        cylinderBetween(new THREE.Vector3(BX + sx, deckY(z0) - .14, z0), new THREE.Vector3(BX + sx, deckY(z1) - .14, z1), .09, M.darkWood, g, 6);
      }
      // Planks with small gaps, each a slightly different shade, length and angle, with nail heads.
      const plankMats = [M.wood, M.end, M.wood, M.plank2];
      const n = 16;
      for (let i = 0; i < n; i++) {
        const zz = -L + (i + .5) / n * 2 * L, yy = deckY(zz), w = 2.1 + Math.sin(i * 3.1) * .08;
        add(wobble(new THREE.BoxGeometry(w, .1, 2 * L / n - .05, 3, 1, 1), .012, 340 + i), plankMats[i % 4],
          BX + Math.sin(i * 5.7) * .04, yy + .015, zz, { parent: g, rot: [-slope(zz), Math.sin(i * 2.3) * .03, 0], inkT: .012 });
        for (const sx of [-.78, .78]) add(new THREE.CylinderGeometry(.025, .025, .02, 6), M.iron, BX + sx, yy + .075, zz, { parent: g, rot: [-slope(zz), 0, 0], ink: false });
      }
      // Posts, spindles and a curved handrail on each side.
      const railY = (zz) => deckY(zz) + .9;
      for (const sx of [-1.02, 1.02]) {
        for (const zz of [-L + .05, -1.55, 0, 1.55, L - .05]) {
          const b = deckY(zz);
          add(new THREE.BoxGeometry(.16, 1.15, .16), M.darkWood, BX + sx, b + .5, zz, { parent: g });
          add(new THREE.ConeGeometry(.15, .16, 4), M.darkWood, BX + sx, b + 1.15, zz, { parent: g, rot: [0, Math.PI / 4, 0] });
          add(wobble(new THREE.SphereGeometry(.13, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), .01, 360), M.snow, BX + sx, b + 1.2, zz, { parent: g, scale: [1, .6, 1], ink: false });
        }
        for (let i = 0; i < 14; i++) {
          const z0 = -L + i / 14 * 2 * L, z1 = -L + (i + 1) / 14 * 2 * L;
          cylinderBetween(new THREE.Vector3(BX + sx, railY(z0), z0), new THREE.Vector3(BX + sx, railY(z1), z1), .06, M.wood, g, 6);
          cylinderBetween(new THREE.Vector3(BX + sx, railY(z0) + .07, z0), new THREE.Vector3(BX + sx, railY(z1) + .07, z1), .045, M.snow, g, 5);
          // A lower rail and turned spindles between.
          cylinderBetween(new THREE.Vector3(BX + sx, deckY(z0) + .3, z0), new THREE.Vector3(BX + sx, deckY(z1) + .3, z1), .035, M.wood, g, 5);
          const zm = (z0 + z1) / 2;
          if (Math.abs(zm) > .2 && Math.abs(Math.abs(zm) - 1.55) > .2)
            cylinderBetween(new THREE.Vector3(BX + sx, deckY(zm) + .05, zm), new THREE.Vector3(BX + sx, railY(zm) - .04, zm), .028, M.darkWood, g, 5);
        }
      }
      // A little lantern hanging from the middle posts.
      for (const sx of [-1, 1]) {
        const ly = deckY(0) + 1.0;
        add(new THREE.BoxGeometry(.16, .22, .16), M.glow, BX + sx * 1.18, ly, 0, { parent: g });
        add(new THREE.ConeGeometry(.15, .12, 4), M.iron, BX + sx * 1.18, ly + .17, 0, { parent: g, rot: [0, Math.PI / 4, 0] });
        cylinderBetween(new THREE.Vector3(BX + sx * 1.02, ly + .25, 0), new THREE.Vector3(BX + sx * 1.18, ly + .25, 0), .02, M.iron, g, 4);
      }
    }
    walkableBridges.push([x - 2.55, z, y]);
    bridgeRails.push([x - 2.55, z]);
    for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
      const rx = 4.2 + i * .24, rz = side * (1.45 + (i % 2) * .35);
      cylinderBetween(new THREE.Vector3(rx, .1, rz), new THREE.Vector3(rx + .12, 1.15 + i % 3 * .15, rz), .035, M.reed, g, 5);
      add(new THREE.CapsuleGeometry(.08, .24, 3, 6), M.darkWood, rx + .12, 1.23 + i % 3 * .15, rz, { parent: g });
    }
  }

  // A snow-capped wishing well with a working-looking windlass, bucket and uneven fieldstone wall.
  {
    // Set just off the main street at the village entrance, close to the homes without blocking the path.
    const x = 7, z = 35, y = base(x, z), g = new THREE.Group(); g.position.set(x, y, z); root.add(g);
    // A rough stone apron and a dark inner shaft make the well feel set into the ground rather than perched on it.
    add(wobble(new THREE.CylinderGeometry(1.52, 1.62, .13, 18), .035, 120), M.mortar, 0, .055, 0, { parent: g });
    add(new THREE.CylinderGeometry(.79, .84, .82, 18, 1, true), M.mortar, 0, .62, 0, { parent: g, ink: false });
    for (let row = 0; row < 4; row++) for (let i = 0; i < 13; i++) {
      const a = (i + row * .5) / 13 * Math.PI * 2;
      const wide = .62 + ((i * 7 + row * 3) % 4) * .045;
      const high = .24 + ((i * 5 + row) % 3) * .035;
      add(wobble(new THREE.BoxGeometry(wide, high, .42), .045, 130 + i + row * 20),
        (i + row) % 3 ? M.stone : M.stone2,
        Math.sin(a) * 1.08, .17 + row * .255, Math.cos(a) * 1.08,
        { parent: g, rot: [(i % 3 - 1) * .025, a, ((i + row) % 3 - 1) * .035] });
    }
    // Heavy capstones, each slightly different, with a soft bank of snow caught along their outer edge.
    for (let i = 0; i < 13; i++) {
      const a = i / 13 * Math.PI * 2;
      add(wobble(new THREE.BoxGeometry(.73, .19, .58), .035, 230 + i), i % 3 ? M.stone2 : M.stone,
        Math.sin(a) * 1.08, 1.12 + (i % 2) * .018, Math.cos(a) * 1.08, { parent: g, rot: [0, a, 0] });
    }
    add(new THREE.TorusGeometry(1.19, .15, 7, 26), M.snow, 0, 1.27, 0, { parent: g, rot: [Math.PI / 2, 0, 0], scale: [1, .82, 1] });

    // Crooked timber uprights with feet, iron straps and diagonal braces.
    for (const sx of [-1, 1]) {
      add(wobble(new THREE.CylinderGeometry(.14, .2, 3.75, 8), .025, 270 + sx), M.darkWood, sx * 1.35, 1.95, 0,
        { parent: g, rot: [0, 0, -sx * .025] });
      add(new THREE.CylinderGeometry(.25, .28, .12, 8), M.wood, sx * 1.35, .09, 0, { parent: g });
      for (const yy of [1.42, 2.52]) add(new THREE.TorusGeometry(.17, .035, 5, 9), M.iron, sx * 1.35, yy, 0,
        { parent: g, rot: [Math.PI / 2, 0, 0] });
      cylinderBetween(new THREE.Vector3(sx * 1.34, 3.2, 0), new THREE.Vector3(sx * .62, 3.68, 0), .075, M.wood, g, 7);
    }

    // A proper gabled roof made from overlapping red boards, with a lumpy snow blanket and ridge beam.
    const roofAngle = .48;
    for (const side of [-1, 1]) {
      add(new THREE.BoxGeometry(3.55, .14, 1.48), M.red, 0, 3.72, side * .55,
        { parent: g, rot: [side * roofAngle, 0, 0] });
      for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(3.38, .045, .055), M.darkWood, 0,
        3.49 + i * .12, side * (.91 - i * .17), { parent: g, rot: [side * roofAngle, 0, 0], ink: false });
      // Offset the blanket along the roof panel's outward normal so it sits fully on top instead of intersecting underneath it.
      add(wobble(new THREE.BoxGeometry(3.48, .09, 1.36), .035, 300 + side), M.snow, -.06, 3.86, side * .62,
        { parent: g, rot: [side * roofAngle, 0, 0], scale: [1.02, 1, .98], ink: false });
    }
    cylinderBetween(new THREE.Vector3(-1.86, 4.08, 0), new THREE.Vector3(1.86, 4.08, 0), .1, M.darkWood, g, 8);
    for (const sx of [-1.76, 1.76]) add(new THREE.ConeGeometry(.15, .28, 6), M.snow, sx, 4.18, 0, { parent: g });

    // Windlass: faceted wooden drum, axle pins, crank, turning grip, wound rope and a banded bucket.
    cylinderBetween(new THREE.Vector3(-1.48, 2.42, 0), new THREE.Vector3(1.58, 2.42, 0), .085, M.iron, g);
    add(new THREE.CylinderGeometry(.3, .3, .76, 10), M.wood, 0, 2.42, 0, { parent: g, rot: [0, 0, Math.PI / 2] });
    for (const xx of [-.32, -.2, -.08, .04, .16, .28]) add(new THREE.TorusGeometry(.31, .025, 6, 12), M.rope, xx, 2.42, 0,
      { parent: g, rot: [0, Math.PI / 2, 0], ink: false });
    add(new THREE.CylinderGeometry(.36, .36, .12, 10), M.copper, 1.67, 2.42, 0, { parent: g, rot: [0, 0, Math.PI / 2] });
    cylinderBetween(new THREE.Vector3(1.72, 2.42, 0), new THREE.Vector3(1.72, 2.42, .62), .065, M.iron, g);
    cylinderBetween(new THREE.Vector3(1.72, 2.42, .62), new THREE.Vector3(1.72, 2.18, .62), .065, M.iron, g);
    add(new THREE.CylinderGeometry(.09, .09, .34, 8), M.wood, 1.72, 2.02, .62, { parent: g });
    cylinderBetween(new THREE.Vector3(0, 2.37, 0), new THREE.Vector3(0, 1.35, 0), .035, M.rope, g, 6);
    add(new THREE.CylinderGeometry(.3, .24, .45, 10), M.wood, 0, 1.24, 0, { parent: g });
    for (const yy of [1.04, 1.43]) add(new THREE.TorusGeometry(.27, .025, 6, 12), M.iron, 0, yy, 0,
      { parent: g, rot: [Math.PI / 2, 0, 0], ink: false });
    add(new THREE.TorusGeometry(.27, .025, 6, 12, Math.PI), M.iron, 0, 1.5, 0,
      { parent: g, rot: [0, 0, Math.PI / 2] });
    blockers.push([x, z, 1.35]);
  }

  // A hand-built woodcutting workshop on the northern edge: crooked shelter,
  // rough log stacks, chopping block, detailed axe and a floor of trampled earth and chips.
  {
    const x = -1, z = -66, y = base(x, z), g = new THREE.Group();
    g.position.set(x, y, z); g.rotation.y = .18; root.add(g);

    // An irregular patch of bare, compacted ground with bark, chips and short split offcuts.
    add(wobble(new THREE.CylinderGeometry(3.75, 3.9, .07, 18), .1, 601), M.earth, 0, .025, .15,
      { parent: g, scale: [1.18, 1, .78] });
    for (let i = 0; i < 34; i++) {
      const a = i * 2.37, r = .55 + (i % 9) * .31, cx = Math.cos(a) * r * 1.13, cz = Math.sin(a) * r * .72;
      add(wobble(new THREE.BoxGeometry(.08 + i % 3 * .025, .025, .27 + i % 4 * .045), .012, 620 + i),
        i % 5 ? M.chips : M.bark, cx, .095, cz, { parent: g, rot: [0, a + i * .31, (i % 3 - 1) * .12], ink: false });
    }

    // Four different knotty posts, connected by uneven beams and diagonal braces.
    const posts = [[-2.25,-1.15,2.78,-.055,.035],[2.2,-1.08,2.61,.045,-.02],[-2.08,1.08,2.7,-.035,-.025],[2.08,1.04,2.55,.055,.03]];
    for (let i = 0; i < posts.length; i++) {
      const [px,pz,h,rz,rx] = posts[i];
      add(wobble(new THREE.CylinderGeometry(.14 + i * .008, .2 - i * .007, h, 8), .025, 700 + i), M.darkWood,
        px, h / 2, pz, { parent: g, rot: [rx, 0, rz] });
      add(new THREE.CylinderGeometry(.22, .25, .08, 8), M.end, px + rz * h / 2, h + .015, pz - rx * h / 2,
        { parent: g, rot: [rx, 0, rz], inkT: .015 });
    }
    cylinderBetween(new THREE.Vector3(-2.28,2.65,-1.14), new THREE.Vector3(2.22,2.53,-1.07), .13, M.wood, g, 8);
    cylinderBetween(new THREE.Vector3(-2.1,2.59,1.08), new THREE.Vector3(2.1,2.45,1.03), .13, M.wood, g, 8);
    cylinderBetween(new THREE.Vector3(-2.19,.58,-1.13), new THREE.Vector3(-2.1,2.47,1.07), .075, M.wood, g, 7);
    cylinderBetween(new THREE.Vector3(2.16,.52,-1.08), new THREE.Vector3(2.09,2.34,1.03), .075, M.wood, g, 7);

    // The roof is visibly assembled from mismatched planks rather than one perfect slab.
    for (let i = 0; i < 9; i++) {
      const px = -2.2 + i * .55, yy = 2.76 - i * .018 + Math.sin(i * 2.1) * .035;
      add(wobble(new THREE.BoxGeometry(.58, .13 + (i % 3) * .018, 2.78 + (i % 2) * .16), .025, 740 + i),
        i % 3 === 0 ? M.darkWood : M.wood, px, yy, -.02, { parent: g, rot: [0, (i % 3 - 1) * .018, -.035] });
      add(wobble(new THREE.BoxGeometry(.55, .055, 2.65 + (i % 2) * .15), .035, 760 + i), M.snow,
        px - .04, yy + .105, -.07, { parent: g, rot: [0, (i % 3 - 1) * .018, -.035], ink: false });
    }

    // Stacked logs vary in length, thickness, tilt and colour; exposed ends carry growth rings.
    for (let row = 0; row < 4; row++) for (let i = 0; i < 6 - (row % 2); i++) {
      // Packed tight: each row rests in the grooves of the one below, every log touching its neighbours.
      const rad = .215 + ((i + row * 2) % 3) * .008, len = 1.68 + ((i * 3 + row) % 4) * .09, cz = .38 + (((i * 5 + row * 3) % 3) - 1) * .06;
      const px = -1.08 + i * .43 + (row % 2) * .215, py = .3 + row * .372;
      add(wobble(new THREE.CylinderGeometry(rad * .97, rad * 1.02, len, 9), .012, 800 + row * 10 + i),
        (i + row) % 4 ? M.wood : M.darkWood, px, py, cz, { parent: g, rot: [Math.PI / 2, 0, 0] });
      for (const sd of [1, -1]) { // pale ringed cut ends on both sides
        add(new THREE.CircleGeometry(rad * .95, 9), M.end, px, py, cz + sd * (len / 2 + .012), { parent: g, rot: [0, sd > 0 ? 0 : Math.PI, (i + row) * .4], ink: false });
        for (let ring = 1; ring <= 2; ring++) add(new THREE.TorusGeometry(rad * (.27 + ring * .22), .009, 5, 9), M.bark,
          px, py, cz + sd * (len / 2 + .019 + ring * .002), { parent: g, rot: [0, 0, (i + row) * .4], ink: false });
      }
    }

    // Chopping block with bark rim, scarred top and several split pieces waiting beside it.
    add(wobble(new THREE.CylinderGeometry(.68, .78, .62, 12), .04, 901), M.bark, 2.75, .32, .25, { parent: g });
    add(wobble(new THREE.CylinderGeometry(.62, .68, .045, 12), .025, 902), M.end, 2.75, .65, .25, { parent: g });
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4;
      add(new THREE.BoxGeometry(.025, .018, .42 - i % 3 * .05), M.bark, 2.75 + Math.sin(a) * .22, .681,
        .25 + Math.cos(a) * .12, { parent: g, rot: [0, a, 0], ink: false });
    }
    for (const [px,pz,ry] of [[1.95,.62,.35],[2.18,.92,-.42],[3.25,.78,.74],[-2.65,.55,-.25]]) {
      add(wobble(new THREE.CylinderGeometry(.18,.22,.85,6),.018,930 + px * 10), M.wood, px,.22,pz,
        { parent:g, rot:[Math.PI/2,ry,Math.PI/2], scale:[1,1,.62] });
      add(new THREE.CircleGeometry(.17,6),M.end,px + Math.cos(ry) * .28,.22,pz - Math.sin(ry) * .28,
        {parent:g,rot:[0,ry + Math.PI/2,0],ink:false});
    }

    // Axe buried blade-first in the block, its haft sloping up and away: shaped steel cheek and cutting edge.
    const axe = new THREE.Group(); axe.position.set(1.65,1.66,.25); axe.rotation.set(.03,-.12,-1.92); g.add(axe);
    cylinderBetween(new THREE.Vector3(0,.02,0), new THREE.Vector3(.08,1.48,.03), .075, M.darkWood, axe, 9);
    add(new THREE.CylinderGeometry(.092,.092,.22,9), M.end, .085,1.39,.03, {parent:axe,rot:[0,0,-.055],inkT:.012});
    const axeShape = new THREE.Shape();
    axeShape.moveTo(-.08,-.2); axeShape.lineTo(.18,-.17); axeShape.lineTo(.58,-.35);
    axeShape.quadraticCurveTo(.72,0,.57,.36); axeShape.lineTo(.16,.18); axeShape.lineTo(-.08,.2); axeShape.closePath();
    add(new THREE.ExtrudeGeometry(axeShape,{depth:.13,bevelEnabled:true,bevelSize:.025,bevelThickness:.018,bevelSegments:1}),
      M.iron,.08,1.42,-.065,{parent:axe,rot:[0,0,.08],inkT:.018});
    add(new THREE.BoxGeometry(.055,.65,.145), M.stone2, .69,1.42,0, {parent:axe,rot:[0,0,.08],ink:false});
    for (const yy of [.22,.32,.42]) add(new THREE.TorusGeometry(.082,.012,5,10), M.rope, .02,yy,.01,{parent:axe,rot:[Math.PI/2,0,0],ink:false});

    blockers.push([x, z, 3.1]);
  }

  // An ice sculpture of Santa on a carved ice plinth, gazing at the present he holds aloft.
  {
    // Big, and turned to face the middle of the globe.
    const x = 53, z = -28, y = base(x, z), K = 1.8, ry = Math.atan2(-x, -z), g = new THREE.Group();
    g.position.set(x, y, z); g.scale.setScalar(K); root.add(g);
    add(wobble(new THREE.CylinderGeometry(2.1, 2.3, .3, 8), .03, 61), M.stone, 0, .15, 0, { parent: g, rot: [0, Math.PI / 8, 0] });
    add(new THREE.CylinderGeometry(1.75, 1.9, .3, 8), M.icePale, 0, .45, 0, { parent: g, rot: [0, Math.PI / 8, 0] });
    add(new THREE.CylinderGeometry(1.5, 1.6, .5, 8), M.ice, 0, .85, 0, { parent: g, rot: [0, Math.PI / 8, 0] });
    add(new THREE.CylinderGeometry(1.68, 1.55, .14, 8), M.icePale, 0, 1.17, 0, { parent: g, rot: [0, Math.PI / 8, 0] });
    add(wobble(new THREE.CylinderGeometry(2.05, 2.15, .09, 16), .05, 62), M.snow, 0, .32, 0, { parent: g, ink: false });
    buildIceSanta(scene, x, y + 1.24 * K, z, ry, 1.2 * K);
    blockers.push([x, z, 2.2 * K]);
  }

  // Tall natural ice crystals near the western glass, with warm lanterns among them.
  {
    // Set beside the igloo rather than crowding the narrow space directly behind its dome.
    const x = -101.5, z = -4, y = base(x, z), g = new THREE.Group(); g.position.set(x, y, z); root.add(g);
    for (let i = 0; i < 19; i++) {
      const a = i * 2.4, r = .45 + (i % 6) * .62, h = 1.5 + (i * 7 % 11) * .42;
      const sx = Math.sin(a) * r, sz = Math.cos(a) * r;
      add(new THREE.ConeGeometry(.25 + h * .105, h, 5), i % 3 ? M.ice : M.iceDark, sx, h / 2, sz,
        { parent: g, rot: [(i % 3 - 1) * .11, a, (i % 2 ? 1 : -1) * .09] });
      blockers.push([x + sx, z + sz, .25 + h * .105]);
      if (i % 4 === 0) {
        const bx = sx + Math.cos(a) * .65, bz = sz - Math.sin(a) * .65;
        add(new THREE.ConeGeometry(.2 + h * .07, h * .58, 5), M.ice, bx,
          h * .29, bz, { parent: g, rot: [-.08, a + .4, .14] });
        blockers.push([x + bx, z + bz, .2 + h * .07]);
      }
    }
    for (const [lx, lz] of [[-2.7,1.8],[2.5,-1.5]]) {
      add(new THREE.CylinderGeometry(.06, .09, 1.35, 7), M.iron, lx, .67, lz, { parent: g });
      add(new THREE.BoxGeometry(.32, .42, .32), M.glow, lx, 1.48, lz, { parent: g });
      add(new THREE.ConeGeometry(.3, .24, 4), M.iron, lx, 1.79, lz, { parent: g, rot: [0, Math.PI / 4, 0] });
      const light = new PointLight(0xffb955, 4, 8, 2); light.position.set(lx, 1.5, lz); g.add(light);
      blockers.push([x + lx, z + lz, .22]);
    }
  }

  // The huge fused ice fortress along the western glass (icefortress.js), hollow so you can walk in.
  const iceFort = buildIceFortress(root, add, base);

  // A broad, weathered skating pond between the igloo and the village.
  {
    const x = -86.5, z = 24, y = base(x, z), rx = 6.8, rz = 4.25;
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = -.08; root.add(g);
    // The ice reaches right under the ring of stones, following the same wavy
    // outline, so no snow shows between the water and its border.
    const pondGeo = new THREE.CylinderGeometry(1, 1, .12, 72, 1);
    const pp = pondGeo.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const px = pp.getX(i), pz = pp.getZ(i), d = Math.hypot(px, pz);
      if (d > .5) {
        const a = Math.atan2(pz, px);
        const edgeNoise = .18 * Math.sin(a * 3 + .7) + .1 * Math.sin(a * 7 - 1.4);
        pp.setXYZ(i, Math.cos(a) * (rx + .5 + edgeNoise), pp.getY(i), Math.sin(a) * (rz + .44 + edgeNoise * .55));
      }
    }
    pondGeo.computeVertexNormals();
    add(pondGeo, M.ice, 0, .055, 0, { parent: g, inkT: 0 });
    // Smooth glassy surface with just a hint of cloudiness and one fine crack.
    add(wobble(new THREE.CylinderGeometry(1, 1.04, .012, 18), .055, 511), M.icePale,
      -2.15, .118, .42, { parent: g, scale: [1.5, 1, .6], rot: [0, -.18, 0], ink: false });
    // A close-set, hand-laid rim. Every stone differs in size, lean, colour and distance from the water.
    const rimCount = 40;
    for (let i = 0; i < rimCount; i++) {
      const a = i / rimCount * Math.PI * 2 + Math.sin(i * 5.3) * .018;
      const edgeNoise = .18 * Math.sin(a * 3 + .7) + .1 * Math.sin(a * 7 - 1.4);
      const rr = .39 + ((i * 7) % 6) * .027;
      const rimX = rx + .55 + edgeNoise, rimZ = rz + .48 + edgeNoise * .55;
      add(wobble(new THREE.IcosahedronGeometry(rr, 1), .055, 430 + i), i % 5 === 0 ? M.stone2 : M.stone,
        Math.cos(a) * rimX, .18 + (i % 4) * .018, Math.sin(a) * rimZ,
        { parent: g, scale: [1.38 + (i % 3) * .08, .55 + (i % 4) * .045, .92 + (i % 2) * .13],
          rot: [(i % 3 - 1) * .09, a + (i % 5) * .21, (i % 4 - 1.5) * .055] });
    }
    // Wind-blown snow has collected in uneven pockets outside the stones, not as a perfect halo.
    for (const [a,sx,sz] of [[.25,1.25,.42],[1.05,.8,.32],[2.25,1.4,.38],[3.52,.95,.3],[4.62,1.3,.4],[5.55,.72,.28]]) {
      const bx = Math.cos(a) * (rx + .95), bz = Math.sin(a) * (rz + .85);
      add(wobble(new THREE.SphereGeometry(1, 10, 5), .05, 570 + a * 10), M.snow, bx, .12, bz,
        { parent: g, scale: [sx, .16, sz], rot: [0, a, 0], ink: false });
    }
    for (const [[ax, az], [bx, bz]] of [[[1.4, -.6], [2.9, -.1]], [[2.9, -.1], [3.6, -1.1]]])
      cylinderBetween(new THREE.Vector3(ax, .118, az), new THREE.Vector3(bx, .118, bz), .014, M.iceDark, g, 4);
    icePatches.push([x, z, rx + .2, rz + .2, g.rotation.y]);
  }

  // Big weathered boulders: a few around the skating pond, and the odd
  // cluster scattered through the open snow. Each is solid.
  {
    let seed = 9071;
    let skip = false; // the cluster in front of the igloo was removed; its random draws still run so the others stay put
    const put = (...args) => skip ? null : add(...args);
    const r01 = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // Each boulder is one of several kinds: a rounded boulder, a flat slab, an angular broken chunk, a slab with
    // a stone resting on it, or a rock split in two. Every one gets a scatter of little stones round its foot.
    const snowCap = (x, y, z, w, d, ry, flat) => put(wobble(new THREE.SphereGeometry(.62, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), .06, Math.floor(r01() * 900)), M.snow,
      x, y, z, { scale: [w, flat ? .14 : .35, d], rot: [0, ry, 0], ink: false });
    const stoneM = () => { const v = r01(); return v < .45 ? M.stone : v < .8 ? M.stone2 : M.stoneDark; };
    const rock = (kind, x, z, size, y0) => {
      const y = y0 ?? base(x, z), ry = r01() * Math.PI * 2, seed = Math.floor(r01() * 900);
      if (kind === 'slab') {
        const sx = 1.3 + r01() * .4, sy = .28 + r01() * .14, sz = 1 + r01() * .35;
        put(wobble(new THREE.IcosahedronGeometry(size, 1), .07, seed), stoneM(), x, y + size * sy * .55, z, { scale: [sx, sy, sz], rot: [(r01() - .5) * .12, ry, (r01() - .5) * .12] });
        snowCap(x, y + size * sy * 1.05, z, size * sx * .9, size * sz * .9, ry, true);
        return [size * Math.max(sx, sz) * .9, y + size * sy * 1.1];
      }
      if (kind === 'chunk') {
        const sx = .95 + r01() * .35, sy = .6 + r01() * .25, sz = .8 + r01() * .25;
        put(wobble(new THREE.DodecahedronGeometry(size, 0), .1, seed), stoneM(), x, y + size * sy * .5, z, { scale: [sx, sy, sz], rot: [(r01() - .5) * .45, ry, (r01() - .5) * .45] });
        snowCap(x + size * .1, y + size * sy * 1.12, z, size * sx * .7, size * sz * .7, ry, false);
        return [size * Math.max(sx, sz) * .9, y + size * sy * 1.3];
      }
      const sy = .62 + r01() * .25, sx = 1 + r01() * .35, sz = .85 + r01() * .25;
      put(wobble(new THREE.IcosahedronGeometry(size, 1), .09, seed), stoneM(), x, y + size * sy * .55, z, { scale: [sx, sy, sz], rot: [(r01() - .5) * .2, ry, (r01() - .5) * .2] });
      snowCap(x, y + size * sy * 1.32, z, size * sx * .62 * .95, size * sz * .62 * .95, ry, false);
      return [size * Math.max(sx, sz) * .92, y + size * sy * 1.4];
    };
    const pebbles = (x, z, size) => {
      const n = 4 + Math.floor(r01() * 5);
      for (let i = 0; i < n; i++) {
        const a = r01() * Math.PI * 2, d = size * (1.25 + r01() * .9), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        const s = .12 + r01() * .22, flat = r01() < .5, geo = r01() < .5 ? new THREE.DodecahedronGeometry(s, 0) : new THREE.IcosahedronGeometry(s, 0);
        put(wobble(geo, .03, Math.floor(r01() * 900)), stoneM(), px, base(px, pz) + s * (flat ? .15 : .35), pz,
          { scale: [1 + r01() * .4, flat ? .35 + r01() * .15 : .6 + r01() * .3, .8 + r01() * .3], rot: [(r01() - .5) * .4, r01() * 6, (r01() - .5) * .4] });
      }
    };
    const boulder = (x, z, size) => {
      const v = r01();
      // Solid rocks you can jump up onto: [x, z, radius, foot height, top height].
      const solid = (bx, bz, [rr, top], y0 = base(bx, bz)) => { if (!skip) rockTops.push([bx, bz, rr, y0, top]); };
      if (v < .3) solid(x, z, rock('round', x, z, size));
      else if (v < .5) solid(x, z, rock('slab', x, z, size));
      else if (v < .75) solid(x, z, rock('chunk', x, z, size));
      else if (v < .88) { // a stone resting on a slab
        const slab = rock('slab', x, z, size * 1.1), sx = x + (r01() - .5) * size * .4, sz = z + (r01() - .5) * size * .4;
        const stone = rock(r01() < .5 ? 'round' : 'chunk', sx, sz, size * .45, slab[1] - size * .12);
        solid(x, z, slab); solid(sx, sz, stone, slab[1]);
      } else { // split in two, the halves leaning a little apart
        const a = r01() * Math.PI, ox = Math.cos(a) * size * .55, oz = Math.sin(a) * size * .55;
        const r1 = rock('chunk', x + ox, z + oz, size * .7), r2 = rock('chunk', x - ox, z - oz, size * .62);
        solid(x + ox, z + oz, r1); solid(x - ox, z - oz, r2);
      }
      pebbles(x, z, size);
    };
    const cluster = (x, z, size) => {
      boulder(x, z, size);
      const n = 1 + Math.floor(r01() * 2);
      for (let i = 0; i < n; i++) {
        const a = r01() * Math.PI * 2, d = size * (1.6 + r01() * .5);
        boulder(x + Math.cos(a) * d, z + Math.sin(a) * d, size * (.4 + r01() * .25));
      }
    };
    // Around the skating pond.
    for (const [x, z, s] of [[-75, 31, 1.5], [-95, 35, 1.8], [-76, 15, 1.3], [-90, 12.5, 1.1], [-99, 26, 1.4]]) { skip = x === -90; cluster(x, z, s); skip = false; }
    // Elsewhere in the globe.
    for (const [x, z, s] of [[40, 15, 1.7], [-30, 20, 1.5], [15, -30, 1.4], [-42, -28, 1.8], [55, -19, 1.5],
      [-62, 2, 1.6], [-28, -48, 1.4], [20, 25, 1.2], [-44, 38, 1.4], [45, 66, 1.6], [20, -55, 1.5]]) cluster(x, z, s);
    // Beside the castle: to its right, then to its left and round the garden.
    for (const [side, back, s] of [[21, -2.5, 1.2], [33, 1, 1.5], [24, 15.5, 1.1], [12, -17, 1.1],
      [-22, -11, 1.2], [-50, -12, 1.4], [-13, -20, .9], [-57, 3, 1.3]]) cluster(...byCastle(side, back), s);
  }

  // Snowy stumps and fallen logs among the trees beside the castle.
  for (const [i, side, back, r] of [[0, 28.5, 10, .5], [1, 15.5, -20, .42], [2, -32, -17, .55], [3, -21, -19.5, .4]]) {
    const [x, z] = byCastle(side, back), h = .55 + (i % 3) * .14, g = new THREE.Group();
    g.position.set(x, base(x, z), z); g.rotation.y = i * 1.9; root.add(g);
    add(wobble(new THREE.CylinderGeometry(r * .88, r * 1.12, h + .2, 11, 2), .05, 1000 + i), M.bark, 0, h / 2 - .1, 0, { parent: g });
    add(wobble(new THREE.CylinderGeometry(r * .78, r * .82, .05, 11), .015, 1010 + i), M.end, 0, h + .02, 0, { parent: g, ink: false });
    for (let k = 1; k <= 3; k++) add(new THREE.TorusGeometry(r * k * .2, .011, 4, 12), M.wood, .02, h + .05, 0, { parent: g, rot: [Math.PI / 2, 0, 0], ink: false });
    for (let k = 0; k < 5; k++) { // roots gripping the snow
      const a = k * 1.257 + i * .4;
      cylinderBetween(new THREE.Vector3(Math.cos(a) * r * .8, .22, Math.sin(a) * r * .8),
        new THREE.Vector3(Math.cos(a) * r * 1.75, -.06, Math.sin(a) * r * 1.75), .085 + (k % 2) * .025, M.bark, g, 6);
    }
    add(wobble(new THREE.SphereGeometry(.5, 10, 5), .04, 1020 + i), M.snow, r * .25, h + .05, r * .2, { parent: g, scale: [r * 1.15, .22, r * .85], ink: false });
    blockers.push([x, z, r * 1.1]);
  }
  for (const [i, side, back, ry, len] of [[0, 31, -7.8, .5, 3.6], [1, -44, -20.5, 2.2, 3.1]]) {
    const [x, z] = byCastle(side, back), g = new THREE.Group(), r = .36;
    const dx = Math.cos(ry), dz = -Math.sin(ry), hi = base(x + dx * len / 2, z + dz * len / 2), lo = base(x - dx * len / 2, z - dz * len / 2);
    g.position.set(x, (hi + lo) / 2, z); g.rotation.set(0, ry, Math.atan2(hi - lo, len), 'YXZ'); root.add(g);
    add(wobble(new THREE.CylinderGeometry(r * .85, r, len, 10, 5), .05, 1040 + i), M.bark, 0, r * .7, 0, { parent: g, rot: [0, 0, -Math.PI / 2] });
    for (const sd of [-1, 1]) { // ringed cut ends
      const er = sd > 0 ? r * .76 : r * .9;
      add(new THREE.CircleGeometry(er, 10), M.end, sd * (len / 2 + .045), r * .7, 0, { parent: g, rot: [0, sd * Math.PI / 2, 0], ink: false });
      for (let k = 1; k <= 2; k++) add(new THREE.TorusGeometry(er * k * .3, .011, 4, 10), M.wood, sd * (len / 2 + .05), r * .7, 0, { parent: g, rot: [0, Math.PI / 2, 0], ink: false });
    }
    // Broken branch stubs, and snow lying along the top in uneven lumps.
    for (const [bx, up, out] of [[-len * .22, .55, .38], [len * .12, .3, -.6], [len * .33, .62, .2]])
      cylinderBetween(new THREE.Vector3(bx, r * .8, out * .3), new THREE.Vector3(bx + .18, r * .8 + up, out), .06, M.bark, g, 6);
    for (let k = 0; k < 4; k++) add(wobble(new THREE.SphereGeometry(.5, 9, 5), .04, 1060 + i * 5 + k), M.snow,
      (k - 1.5) * len * .23, r * 1.55, (k % 2 - .5) * .08, { parent: g, scale: [len * (.24 + k % 2 * .07), .26, .48], ink: false });
    for (let k = -2; k <= 2; k++) blockers.push([x + dx * k * len * .22, z + dz * k * len * .22, r + .06]);
  }

  // Storybook birdhouses and berry thickets fill the remaining long empty walks.
  for (const [i, x, z, c] of [[0,7,-46,M.red],[1,-54,29,M.green],[3,-68,-18,M.red]]) {
    const y = base(x, z), g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = i * 1.3; root.add(g);
    // Knobbly post, cross-braces and a small mounting block make it feel built rather than planted.
    add(wobble(new THREE.CylinderGeometry(.105, .15, 2.35, 8), .025, 90 + i), M.darkWood, 0, 1.15, 0, { parent: g });
    add(new THREE.CylinderGeometry(.24, .3, .16, 8), M.wood, 0, .08, 0, { parent: g, scale: [1.35, 1, 1] });
    for (const sx of [-1, 1]) cylinderBetween(new THREE.Vector3(0, 1.68, 0), new THREE.Vector3(sx * .44, 2.02, 0), .045, M.wood, g, 6);
    add(new THREE.BoxGeometry(1.02, .12, .86), M.darkWood, 0, 2.03, 0, { parent: g });

    // Deep timber box with corner boards, a framed opening and a proper two-sided roof.
    add(wobble(new THREE.BoxGeometry(.9, .82, .72), .018, 120 + i), c, 0, 2.48, 0, { parent: g });
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(.075, .84, .075), M.end, sx * .42, 2.48, .385, { parent: g });
    add(new THREE.BoxGeometry(.72, .065, .07), M.end, 0, 2.14, .39, { parent: g });
    add(new THREE.TorusGeometry(.165, .042, 7, 16), M.end, 0, 2.56, .39, { parent: g });
    add(new THREE.CircleGeometry(.13, 16), M.darkWood, 0, 2.56, .438, { parent: g, ink: false });
    // Little snow lip over the entrance and a branch perch with a rounded end.
    add(new THREE.CapsuleGeometry(.045, .34, 3, 7), M.snow, 0, 2.79, .43, { parent: g, rot: [0, 0, Math.PI / 2], scale: [1, .55, 1], ink: false });
    cylinderBetween(new THREE.Vector3(0, 2.29, .41), new THREE.Vector3(0, 2.29, .82), .045, M.wood, g, 7);
    add(new THREE.SphereGeometry(.052, 7, 5), M.end, 0, 2.29, .84, { parent: g });
    // Roof boards and thick, uneven snow blankets.
    for (const sx of [-1, 1]) {
      add(new THREE.BoxGeometry(.69, .1, 1.02), M.darkWood, sx * .27, 2.94, -.02, { parent: g, rot: [0, 0, -sx * .56] });
      add(wobble(new THREE.BoxGeometry(.7, .09, 1.06), .025, 150 + i * 3 + sx), M.snow, sx * .285, 3.03, -.04, { parent: g, rot: [0, 0, -sx * .56] });
    }
    add(new THREE.CapsuleGeometry(.07, .82, 3, 7), M.snow, 0, 3.22, -.04, { parent: g, rot: [Math.PI / 2, 0, 0], ink: false });
    // A small brass address tag varies on each house.
    add(new THREE.BoxGeometry(.17, .11, .025), M.gold, .29, 2.24, .43, { parent: g, rot: [0, 0, (i - 1.5) * .04] });

    // Low thickets: varied woody forks, overlapping leaves and lumpy snow.
    for (let b = 0; b < 5; b++) {
      const a = b * 2.4, bx = Math.sin(a) * (.65 + b * .08), bz = Math.cos(a) * (.65 + b * .08);
      const by = .28 + b % 2 * .1;
      cylinderBetween(new THREE.Vector3(bx, .08, bz), new THREE.Vector3(bx - .1, by + .32, bz + .06), .026, M.darkWood, g, 5);
      for (const s of [-1, 1]) cylinderBetween(new THREE.Vector3(bx - .04, by + .18, bz + .03), new THREE.Vector3(bx + s * .23, by + .39, bz + .08), .018, M.wood, g, 5);
      const leafCount = 2 + b % 3;
      for (let l = 0; l < leafCount; l++) {
        const la = a + l * Math.PI * 2 / leafCount, lx = bx + Math.sin(la) * (.14 + (b % 2) * .06), lz = bz + Math.cos(la) * (.13 + (b % 3) * .025);
        const leafSize = .24 + (l === 0 ? .09 : 0) + (b % 2) * .025;
        add(wobble(new THREE.IcosahedronGeometry(leafSize, b % 2 ? 0 : 1), .025, i * 30 + b * 5 + l), b % 2 ? M.green2 : M.green,
          lx, by + .16 + l * (.12 / leafCount), lz, { parent: g, scale: b % 3 === 1 ? [1.4, .65, .82] : [1.05, .82, 1.12] });
      }
      const snowCount = b % 3 === 2 ? 1 : 2;
      for (let s = 0; s < snowCount; s++) add(wobble(new THREE.SphereGeometry(.2 + .025 * (b % 2), 9, 6), .018, 220 + b * 2 + s), M.snow,
        bx + (s - (snowCount - 1) / 2) * .27, by + .45 + s * .025, bz - .015, { parent: g, scale: b % 2 ? [1.35, .25, .9] : [1.1, .32, 1.08] });
    }
    // Keep the post and its dense thicket tangible after the detailed meshes are baked.
    blockers.push([x, z, .82]);
  }

  bake(root);
  // A boulder's walkable surface: a flattened dome from its foot at the rim up to its top.
  const rockSurf = ([x, z, r, y0, top], px, pz) => {
    if (px - x > r || x - px > r || pz - z > r || z - pz > r) return -Infinity;
    const d = Math.hypot(px - x, pz - z);
    return d >= r ? -Infinity : y0 + (top - y0) * Math.min(1, 1.4 * Math.sqrt(1 - (d / r) ** 2));
  };
  const nearRocks = nearby(rockTops, (b) => [b[0], b[1], b[2]]), nearBlocks = nearby(blockers, (b) => [b[0], b[1], b[2]]);
  const nearRails = nearby(bridgeRails, (b) => [b[0], b[1], 3.3]);
  const onRock = (b, feetY, sy) => feetY >= sy - .3 && feetY >= b[3] + (b[4] - b[3]) * .5;
  return {
    groundAt(p, radius = 0, feetY = -Infinity) {
      let best = iceFort.groundAt(p, radius, feetY);
      for (const b of nearRocks(p.x, p.z)) {
        const sy = rockSurf(b, p.x, p.z);
        if (sy > -Infinity && onRock(b, feetY, sy) && (best === null || sy > best)) best = sy;
      }
      for (const [x, z, y] of walkableBridges) {
        const lx = p.x - x, lz = p.z - z;
        // The snowy landings at the ends are wider than the deck, reaching past the posts.
        if (Math.abs(lx) <= (Math.abs(lz) > 3.05 ? 1.3 : 1.075 - radius * .25) && Math.abs(lz) <= 3.35 + radius) {
          const t = THREE.MathUtils.clamp((lz + 3.1) / 6.2, 0, 1);
          return Math.max(best ?? -Infinity, y + .325 + Math.sin(t * Math.PI) * .62);
        }
      }
      return best;
    },
    isOnIce(x, z) {
      if (iceFort.isOnIce(x, z)) return true;
      if (walkableBridges.some(([bx, bz]) => Math.abs(x - bx) <= 1.075 && Math.abs(z - bz) <= 3.45)) return false;
      return icePatches.some(([cx, cz, rx, rz, rot]) => {
        const dx = x - cx, dz = z - cz, c = Math.cos(rot), s = Math.sin(rot);
        const lx = dx * c + dz * s, lz = -dx * s + dz * c;
        return (lx * lx) / (rx * rx) + (lz * lz) / (rz * rz) < 1;
      });
    },
    pushOut(p, radius, feetY = -Infinity) {
      iceFort.pushOut(p, radius, feetY);
      for (const b of nearRocks(p.x, p.z)) {
        const [x, z, r] = b, dx = p.x - x, dz = p.z - z, min = r + radius * .5;
        if (dx > min || dx < -min || dz > min || dz < -min) continue;
        const d = Math.hypot(dx, dz);
        if (d >= min || onRock(b, feetY, rockSurf(b, p.x, p.z))) continue;
        if (d < .001) p.x = x + min; else { p.x = x + dx / d * min; p.z = z + dz / d * min; }
      }
      // Bridge rails: a thin wall along each side with rounded ends, so walking into an end post
      // stops you or slides you round it instead of snapping you sideways.
      for (const [bx, bz] of nearRails(p.x, p.z)) {
        for (const side of [-1.02, 1.02]) {
          const lz = p.z - bz, dx = p.x - bx - side, dz = lz - THREE.MathUtils.clamp(lz, -3.08, 3.08);
          const d = Math.hypot(dx, dz), min = radius + .09;
          if (d >= min) continue;
          if (d < .001) p.x = bx + side - Math.sign(side) * min;
          else { p.x = bx + side + dx / d * min; p.z += dz / d * min - dz; }
        }
      }
      for (const [x, z, r] of nearBlocks(p.x, p.z)) {
        const dx = p.x - x, dz = p.z - z, min = r + radius;
        if (dx > min || dx < -min || dz > min || dz < -min) continue;
        const d = Math.hypot(dx, dz);
        if (d < min) { if (d < .001) p.x = x + min; else { p.x = x + dx / d * min; p.z = z + dz / d * min; } }
      }
    },
  };
}
