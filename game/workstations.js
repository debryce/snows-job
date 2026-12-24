import * as THREE from 'three';
import { bake } from './bake.js';
import { MORE_MATS, buildMoreStations } from './stations2.js';

// Toy-making stations in the back half of the workshop: woodworking, toy-soldier painting, teddy sewing,
// a lathe with rocking horses, building blocks and spinning tops, and a toy-train assembly bench.
// Static parts are merged by the factory (`add`); moving parts are separate inked meshes.

export const STATION_MATS = {
  woodL: new THREE.MeshStandardMaterial({ color: 0xd2a56c, roughness: 0.85 }),
  woodD: new THREE.MeshStandardMaterial({ color: 0x7e5232, roughness: 0.9 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x2f5fc4, roughness: 0.6 }),
  pink: new THREE.MeshStandardMaterial({ color: 0xe48fb0, roughness: 0.9 }),
  bear: new THREE.MeshStandardMaterial({ color: 0xa8743e, roughness: 1 }),
  skin: new THREE.MeshStandardMaterial({ color: 0xf2c49a, roughness: 0.8 }),
  black: new THREE.MeshStandardMaterial({ color: 0x1a1a1e, roughness: 0.5 }),
  ...MORE_MATS,
};

export function* buildStations({ add, solid, moving, interior, inked, M }) {
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const C = (r0, r1, h, s = 12) => new THREE.CylinderGeometry(r0, r1, h, s);
  const S = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
  const thin = { wob: 0, inkT: 0.02 };

  // Tall cover boards through the archer gauntlet.  The old workbenches and stools in front of
  // them made it impossible to tuck in close, so the toys now sit on a very shallow wall shelf.
  const bench = (x, z, w = 4.4, d = 1.8) => {
    const boardZ = z - d / 2 + 0.05;
    add('woodD', B(w, 2.35, 0.12), [x, 2.275, boardZ], undefined, { wob: 0 });
    // The workbench itself: a thick plank top on four legs with a footrail, backed onto the board.
    add('woodL', B(w, 0.12, d), [x, 1.04, z + 0.05], undefined, { wob: 0.01 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add('woodD', B(0.12, 0.98, 0.12), [x + sx * (w / 2 - 0.18), 0.49, z + 0.05 + sz * (d / 2 - 0.18)], undefined, { wob: 0.01 });
    add('woodD', B(w - 0.36, 0.08, 0.08), [x, 0.25, z + 0.05 + d / 2 - 0.18], undefined, thin);
    add('woodD', B(w - 0.36, 0.08, 0.08), [x, 0.25, z + 0.05 - d / 2 + 0.18], undefined, thin);
    solid(x, z + 0.05, w + 0.1, d + 0.1);
    // Tools on the pegboard: hammers, a saw and a wrench.
    const py = 2.1, pz = z - d / 2 + 0.14;
    for (const k of [-1.6, -1.1]) {
      add('woodL', B(0.06, 0.6, 0.05), [x + k, py - 0.05, pz], undefined, thin);
      add('steel', B(0.28, 0.1, 0.08), [x + k, py + 0.27, pz], undefined, thin);
    }
    add('steel', B(0.9, 0.3, 0.02), [x - 0.2, py + 0.1, pz], [0, 0, 0.1], thin);
    add('red', B(0.12, 0.3, 0.06), [x + 0.3, py + 0.15, pz], undefined, thin);
    add('steel', B(0.08, 0.55, 0.04), [x + 1.0, py, pz], [0, 0, 0.3], thin);
    add('yellow', B(0.5, 0.12, 0.06), [x + 1.5, py + 0.3, pz], undefined, thin);
    const cover = solid(x, boardZ, w + 0.3, 0.24);
    cover.coverH = 3.45;
  };
  const stool = () => {}; // keep the approach to every cover board completely clear
  const TOP = 1.1; // bench top surface

  // 1. Woodworking: plank stack, a vise, a half-built wooden toy train and a table saw with a spinning blade.
  yield;
  {
    const x = -8, z = -82;
    bench(x, z); stool(x, z + 1.6);
    add('steel', B(0.5, 0.35, 0.4), [x - 1.6, TOP + 0.17, z + 0.5], undefined, thin);
    add('woodL', B(0.9, 0.12, 0.25), [x - 1.6, TOP + 0.4, z + 0.5], undefined, thin);
    // Toy train being built.
    add('woodL', B(0.8, 0.3, 0.4), [x + 0.2, TOP + 0.25, z + 0.2], undefined, thin);
    add('woodL', B(0.35, 0.35, 0.4), [x - 0.05, TOP + 0.55, z + 0.2], undefined, thin);
    add('woodD', C(0.08, 0.1, 0.3, 8), [x + 0.5, TOP + 0.55, z + 0.2], undefined, thin);
    for (const wx of [-0.1, 0.45]) for (const s of [-1, 1]) add('red', C(0.12, 0.12, 0.06, 12).rotateX(Math.PI / 2), [x + wx, TOP + 0.12, z + 0.2 + s * 0.23], undefined, thin);
    add('woodD', B(0.5, 0.06, 0.2), [x + 1.3, TOP + 0.03, z + 0.4], [0, 0.4, 0], thin); // spare blocks
    add('woodL', B(0.25, 0.25, 0.25), [x + 1.5, TOP + 0.12, z - 0.1], [0, 0.6, 0], thin);
    // Plank stack on the floor.
    for (let i = 0; i < 6; i++) add(i % 2 ? 'woodD' : 'woodL', B(3, 0.14, 0.5), [x - 4.2, 0.07 + i * 0.14, z - 0.4 + (i % 3) * 0.05], [0, Math.PI / 2 + (i % 2) * 0.05, 0], thin);
    solid(x - 4.2, z - 0.4, 0.9, 3.2);
    // Table saw.
    const sx = x + 4.2;
    add('steel', B(1.6, 0.9, 1.4), [sx, 0.45, z], undefined, { wob: 0 });
    add('plate', B(1.9, 0.08, 1.7), [sx, 0.94, z], undefined, { wob: 0 });
    add('yellow', B(0.06, 0.1, 1.7), [sx + 0.45, 1.03, z], undefined, thin);
    add('woodL', B(0.5, 0.06, 1.2), [sx - 0.4, 1.01, z + 0.3], undefined, thin);
    const blade = inked(C(0.35, 0.35, 0.03, 18).rotateZ(Math.PI / 2), M.steel, 0.015);
    blade.position.set(sx, 1.0, z - 0.2); interior.add(blade);
    moving.push((t) => { blade.rotation.x = -t * 18; });
    solid(sx, z, 2.1, 1.9);
    // Sawdust piles.
    for (const [dx, dz, r] of [[0.9, 0.9, 0.35], [-0.6, 1.1, 0.25], [1.4, -0.6, 0.2]]) add('woodL', new THREE.ConeGeometry(r, r * 0.4, 9), [sx + dx, r * 0.2, z + dz], undefined, { wob: 0.02, inkT: 0.015 });
  }

  // 2. Painting toy soldiers: paint cans, brushes, a row of soldiers half painted, and a drying shelf.
  yield;
  {
    const x = 8, z = -82;
    bench(x, z); stool(x, z + 1.6);
    const soldier = (px, py, pz, painted) => {
      add(painted ? 'red' : 'woodL', C(0.1, 0.11, 0.32, 10), [px, py + 0.24, pz], undefined, thin);
      add(painted ? 'blue' : 'woodL', C(0.11, 0.11, 0.08, 10), [px, py + 0.04, pz], undefined, thin);
      add(painted ? 'skin' : 'woodL', S(0.09, 10, 8), [px, py + 0.48, pz], undefined, thin);
      add(painted ? 'black' : 'woodL', C(0.09, 0.09, 0.22, 10), [px, py + 0.66, pz], undefined, thin);
    };
    for (let i = 0; i < 6; i++) soldier(x - 1.6 + i * 0.32, TOP, z + 0.35, i < 3);
    // Paint cans with their lids off and a brush in one.
    [['red', -1.0], ['blue', -0.6], ['green', -0.2], ['yellow', 0.2]].forEach(([k, dx], i) => {
      add('steel', C(0.15, 0.15, 0.26, 12), [x + 0.9 + dx * 0.9, TOP + 0.13, z - 0.3], undefined, thin);
      add(k, C(0.13, 0.13, 0.02, 12), [x + 0.9 + dx * 0.9, TOP + 0.265, z - 0.3], undefined, { wob: 0, ink: false });
      if (i === 1) add('woodL', C(0.02, 0.02, 0.45, 6), [x + 0.9 + dx * 0.9 + 0.05, TOP + 0.4, z - 0.3], [0, 0, -0.35], thin);
    });
    for (const k of [0, 1]) add('woodL', C(0.02, 0.02, 0.4, 6).rotateZ(Math.PI / 2), [x + 1.4, TOP + 0.03, z + 0.4 + k * 0.12], [0, 0.3, 0], thin);
    // Drying shelf beside the bench with finished soldiers.
    const dx = x + 3.6;
    for (const sy of [0.4, 1.2, 2.0]) {
      add('woodD', B(1.6, 0.08, 0.7), [dx, sy, z - 0.3], undefined, thin);
      for (let i = 0; i < 4; i++) soldier(dx - 0.55 + i * 0.37, sy + 0.04, z - 0.3, true);
    }
    for (const s of [-1, 1]) add('woodD', B(0.1, 2.5, 0.7), [dx + s * 0.8, 1.25, z - 0.3], undefined, thin);
    solid(dx, z - 0.3, 1.9, 0.9);
  }

  // 3. Teddy bears: a sewing machine, fabric rolls, stuffing and finished bears in a pile.
  const teddy = (x, y, z, k = 1, ry = 0) => {
    const c = Math.cos(ry), s = Math.sin(ry), at = (dx, dy, dz) => [x + dx * c + dz * s, y + dy, z - dx * s + dz * c];
    add('bear', S(0.22 * k), at(0, 0.22 * k, 0), undefined, thin);
    add('bear', S(0.17 * k), at(0, 0.55 * k, 0.02 * k), undefined, thin);
    add('woodL', S(0.08 * k, 8, 6), at(0, 0.5 * k, 0.16 * k), undefined, thin);
    add('black', S(0.03 * k, 6, 4), at(0, 0.54 * k, 0.23 * k), undefined, { wob: 0, ink: false });
    for (const e of [-1, 1]) {
      add('bear', S(0.07 * k, 8, 6), at(e * 0.13 * k, 0.7 * k, 0), undefined, thin);
      add('black', S(0.025 * k, 6, 4), at(e * 0.07 * k, 0.6 * k, 0.15 * k), undefined, { wob: 0, ink: false });
      add('bear', S(0.08 * k, 8, 6), at(e * 0.21 * k, 0.33 * k, 0.06 * k), undefined, thin);
      add('bear', S(0.09 * k, 8, 6), at(e * 0.12 * k, 0.07 * k, 0.17 * k), undefined, thin);
    }
    add('red', B(0.24 * k, 0.06 * k, 0.04 * k), at(0, 0.42 * k, 0.14 * k), undefined, { wob: 0, ink: false });
  };
  yield;
  {
    const x = -8, z = -102;
    bench(x, z); stool(x, z + 1.6);
    // Sewing machine.
    add('white', B(0.9, 0.18, 0.4), [x - 0.6, TOP + 0.09, z], undefined, thin);
    add('white', B(0.18, 0.45, 0.35), [x - 0.95, TOP + 0.4, z], undefined, thin);
    add('white', B(0.85, 0.16, 0.3), [x - 0.6, TOP + 0.65, z], undefined, thin);
    add('white', B(0.12, 0.3, 0.12), [x - 0.25, TOP + 0.45, z], undefined, thin);
    add('steel', C(0.015, 0.015, 0.2, 6), [x - 0.25, TOP + 0.25, z], undefined, { wob: 0, ink: false });
    add('pink', C(0.06, 0.06, 0.12, 10), [x - 0.7, TOP + 0.79, z], undefined, thin);
    add('steel', C(0.14, 0.14, 0.06, 14).rotateZ(Math.PI / 2), [x - 1.08, TOP + 0.55, z], undefined, thin);
    add('pink', B(0.7, 0.02, 0.6), [x - 0.3, TOP + 0.19, z + 0.3], [0, 0.3, 0], { wob: 0, inkT: 0.01 });
    // A bear on the bench getting stitched, and stuffing.
    teddy(x + 0.7, TOP, z + 0.1, 1.1, 0.4);
    for (const [dx, dz] of [[1.5, 0.4], [1.7, 0.1], [1.4, -0.2]]) add('white', S(0.13, 8, 6), [x + dx, TOP + 0.1, z + dz], undefined, { wob: 0.03, inkT: 0.015 });
    // Fabric rolls lying on the shelf below and leaning beside.
    [['pink', -1.2], ['blue', -0.4], ['red', 0.4], ['green', 1.2]].forEach(([k, dx]) => add(k, C(0.16, 0.16, 1.3, 12).rotateX(Math.PI / 2), [x + dx, 0.5, z], undefined, thin));
    // Pile of finished bears on the floor.
    const px = x - 4.6, pz = z + 0.2;
    // Finished bears sitting side by side, each with room of its own.
    teddy(px - 1.65, 0, pz + 0.3, 1.4, 0.25); teddy(px - 0.55, 0, pz + 0.3, 1.6, 0.05);
    teddy(px + 0.55, 0, pz + 0.3, 1.5, -0.05); teddy(px + 1.65, 0, pz + 0.3, 1.3, -0.25);
    solid(px, pz + 0.3, 4.2, 1.2);
  }

  // 4. Lathe turning wooden parts, with rocking horses (one rocking) on the floor.
  const horse = (g, ink) => {
    const put = (kind, geo, x, y, z, rx = 0, rz = 0) => {
      const m = ink ? inked(geo, M[kind], 0.02) : new THREE.Mesh(geo, M[kind]);
      m.position.set(x, y, z); m.rotation.set(rx, 0, rz); g.add(m);
    };
    for (const s of [-1, 1]) put('red', new THREE.TorusGeometry(1.4, 0.05, 6, 24, 1.3).rotateZ(-Math.PI / 2 - 0.65).rotateY(Math.PI / 2), s * 0.28, 1.43, 0);
    for (const s of [-1, 1]) for (const f of [-1, 1]) put('woodL', C(0.06, 0.06, 0.6, 8), s * 0.22, 0.42, f * 0.38, f * -0.25, s * 0.1);
    put('woodL', B(0.42, 0.38, 1.1), 0, 0.85, 0);
    put('woodL', B(0.26, 0.6, 0.3), 0, 1.25, 0.45, -0.35);
    put('woodL', B(0.24, 0.24, 0.45), 0, 1.5, 0.65);
    put('woodD', B(0.08, 0.55, 0.4), 0, 1.35, 0.3, -0.35);
    put('red', B(0.46, 0.06, 0.4), 0, 1.05, -0.05);
    put('woodD', C(0.03, 0.08, 0.4, 6), 0, 0.85, -0.65, -1.0);
    for (const s of [-1, 1]) put('black', S(0.035, 6, 4), s * 0.12, 1.58, 0.75);
  };
  yield;
  {
    const x = 8, z = -102;
    bench(x, z); stool(x, z + 1.6);
    // Lathe: bed, headstock, tailstock and a spinning wooden spindle.
    add('steel', B(2.4, 0.15, 0.4), [x - 0.3, TOP + 0.08, z], undefined, thin);
    add('green', B(0.5, 0.6, 0.5), [x - 1.4, TOP + 0.4, z], undefined, thin);
    add('green', B(0.3, 0.4, 0.4), [x + 0.8, TOP + 0.3, z], undefined, thin);
    add('steel', B(0.3, 0.3, 0.3), [x - 0.3, TOP + 0.25, z + 0.15], undefined, thin);
    const spindle = new THREE.Group(); spindle.position.set(x - 0.3, TOP + 0.55, z); interior.add(spindle);
    const sp = inked(C(0.09, 0.09, 1.8, 10).rotateZ(Math.PI / 2), M.woodL, 0.015); spindle.add(sp);
    for (const dx of [-0.4, 0.1, 0.5]) spindle.add(at(inked(C(0.14, 0.14, 0.12, 10).rotateZ(Math.PI / 2), M.woodL, 0.015), dx, 0, 0));
    bake(spindle);
    moving.push((t) => { spindle.rotation.x = t * 14; });
    for (let i = 0; i < 4; i++) add('woodL', C(0.08, 0.08, 0.7, 8).rotateZ(Math.PI / 2), [x + 1.4, TOP + 0.08, z + 0.1 + i * 0.17 - (i > 2 ? 0.1 : 0)], undefined, thin);
    // A finished rocking horse, rocking gently, and a still one.
    const rock = new THREE.Group(); rock.position.set(x + 4.2, 0, z + 0.4); interior.add(rock);
    const body = new THREE.Group(); body.position.y = 0.05; rock.add(body); horse(body, true); bake(body);
    moving.push((t) => { rock.rotation.x = Math.sin(t * 2) * 0.18; });
    const still = new THREE.Group(); still.position.set(x - 4.2, 0.05, z + 0.2); still.rotation.y = 0.7; interior.add(still); horse(still, true); bake(still);
    solid(x + 4.2, z + 0.4, 1.0, 2.4); solid(x - 4.2, z + 0.2, 1.6, 2.2);
  }

  // 5. Building blocks and spinning tops.
  yield;
  {
    const x = -8, z = -122;
    bench(x, z); stool(x, z + 1.6);
    const kinds = ['red', 'blue', 'yellow', 'green', 'pink'];
    let n = 0;
    for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++)
      add(kinds[n++ % 5], B(0.3, 0.3, 0.3), [x - 1.5 + i * 0.32 + row * 0.16, TOP + 0.15 + row * 0.3, z + 0.1], [0, (n % 3 - 1) * 0.08, 0], thin);
    for (let i = 0; i < 5; i++) add(kinds[(i + 2) % 5], B(0.3, 0.3, 0.3), [x - 0.1 + (i % 3) * 0.36, TOP + 0.15, z + 0.55 - Math.floor(i / 3) * 0.38], [0, i * 0.4, 0], thin);
    // A big crate of blocks on the floor.
    add('crate', B(1.4, 0.8, 1.2), [x - 4, 0.4, z], undefined, { wob: 0.01 });
    for (let i = 0; i < 6; i++) add(kinds[i % 5], B(0.3, 0.3, 0.3), [x - 4.4 + (i % 3) * 0.38, 0.92, z - 0.2 + Math.floor(i / 3) * 0.4], [0.2 * i, i, 0], thin);
    solid(x - 4, z, 1.7, 1.5);
    // Spinning tops on the bench and on the floor.
    const top = (px, py, pz, k, a, b) => {
      const g = new THREE.Group(); g.position.set(px, py, pz); interior.add(g);
      const spin = new THREE.Group(); g.add(spin);
      spin.add(at(inked(new THREE.ConeGeometry(0.2 * k, 0.25 * k, 10).rotateX(Math.PI), M[a], 0.015), 0, 0.13 * k, 0));
      spin.add(at(inked(C(0.2 * k, 0.2 * k, 0.1 * k, 10), M[b], 0.015), 0, 0.3 * k, 0));
      spin.add(at(inked(C(0.03 * k, 0.03 * k, 0.2 * k, 6), M.woodD, 0.01), 0, 0.42 * k, 0));
      bake(spin);
      const ph = px * 3;
      moving.push((t) => { spin.rotation.y = t * 12; g.rotation.z = Math.sin(t * 3 + ph) * 0.08; g.rotation.x = Math.cos(t * 3 + ph) * 0.08; });
    };
    top(x + 1.3, TOP, z + 0.3, 1, 'red', 'yellow');
    top(x + 1.8, TOP, z - 0.2, 0.8, 'blue', 'white');
    top(x + 3.5, 0, z + 1, 1.6, 'green', 'red');
    solid(x + 3.5, z + 1, 0.7, 0.7); // the big top on the floor
  }

  // 6. Toy-train assembly: an oval track on a big table with a little train running round it.
  yield;
  {
    const x = 8, z = -122;
    bench(x, z, 4.4, 2.2); stool(x, z + 1.8);
    const RX = 1.5, RZ = 0.6;
    const track = new THREE.Shape(); track.absellipse(0, 0, RX + 0.1, RZ + 0.1, 0, Math.PI * 2);
    track.holes.push(new THREE.Path().absellipse(0, 0, RX - 0.1, RZ - 0.1, 0, Math.PI * 2, true));
    add('steel', new THREE.ExtrudeGeometry(track, { depth: 0.04, bevelEnabled: false, curveSegments: 40 }).rotateX(-Math.PI / 2), [x, TOP, z + 0.15], undefined, { wob: 0, inkT: 0.01 });
    for (let i = 0; i < 20; i++) {
      const a = i / 20 * Math.PI * 2;
      add('woodD', B(0.05, 0.03, 0.3), [x + Math.cos(a) * RX, TOP + 0.01, z + 0.15 + Math.sin(a) * RZ], [0, -Math.atan2(RZ * Math.cos(a), -RX * Math.sin(a)), 0], { wob: 0, ink: false });
    }
    // The train: engine and two cars following round the oval.
    const cars = [];
    const car = (kind, engine) => {
      const g = new THREE.Group(); interior.add(g);
      g.add(at(inked(B(0.36, 0.16, 0.2), M[kind], 0.012), 0, 0.12, 0));
      if (engine) {
        g.add(at(inked(C(0.08, 0.08, 0.22, 10).rotateZ(Math.PI / 2), M.black, 0.012), 0.08, 0.26, 0));
        g.add(at(inked(B(0.14, 0.14, 0.18), M.red, 0.012), -0.1, 0.27, 0));
        g.add(at(inked(C(0.03, 0.04, 0.1, 8), M.black, 0.01), 0.15, 0.38, 0));
      } else g.add(at(inked(B(0.3, 0.06, 0.16), M.yellow, 0.01), 0, 0.23, 0));
      for (const wx of [-0.11, 0.11]) for (const s of [-1, 1]) g.add(at(new THREE.Mesh(C(0.05, 0.05, 0.03, 8).rotateX(Math.PI / 2), M.black), wx, 0.05, s * 0.1));
      bake(g); cars.push(g);
    };
    car('green', true); car('blue'); car('red');
    moving.push((t) => cars.forEach((g, i) => {
      const a = t * 0.9 - i * 0.28;
      g.position.set(x + Math.cos(a) * RX, TOP + 0.03, z + 0.15 + Math.sin(a) * RZ);
      g.rotation.y = -Math.atan2(RZ * Math.cos(a), -RX * Math.sin(a));
    }));
    // Boxed trains stacked ready to go.
    for (let i = 0; i < 3; i++) add(['red', 'blue', 'green'][i], B(1.2, 0.4, 0.6), [x + 3.8, 0.2 + i * 0.4, z + (i % 2) * 0.1], [0, i * 0.1, 0], { wob: 0.01 });
    solid(x + 3.8, z, 1.5, 1);
  }
  yield;
  yield* buildMoreStations({ add, solid, moving, interior, inked, M, bench, stool, TOP });
}
const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };
