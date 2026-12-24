import * as THREE from 'three';

// Rows and rows of extra toy-making stations filling the back half of the workshop: dolls, ball painting,
// kites, drums, puzzles, rubber ducks, robots, toy cars, gift wrapping, candy canes, xylophones, yo-yos,
// book binding, jack-in-the-boxes, snow globes, the Nice List desk and glass ornaments.
// Everything is merged by the factory's `add` except the jack-in-the-box clown, which bobs.

export const MORE_MATS = {
  purple: new THREE.MeshStandardMaterial({ color: 0x7b3fb0, roughness: 0.6 }),
  orange: new THREE.MeshStandardMaterial({ color: 0xf07a1a, roughness: 0.6 }),
  water: new THREE.MeshStandardMaterial({ color: 0x5fb7e6, roughness: 0.2, metalness: 0.1 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xd8f0ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.35, depthWrite: false }),
};

export function* buildMoreStations({ add, solid, moving, interior, inked, M, bench, stool, TOP }) {
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const C = (r0, r1, h, s = 12) => new THREE.CylinderGeometry(r0, r1, h, s);
  const S = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
  const T = (r, t, s = 12, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 6, s, arc);
  const thin = { wob: 0, inkT: 0.02 };
  const RAINBOW = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink'];

  // Each station: a workbench with a stool, then its own toys and tools.
  const stations = {
    dolls(x, z) {
      const put = (dx, dress, hair) => {
        add(dress, C(0.06, 0.2, 0.42, 10), [x + dx, TOP + 0.21, z + 0.1], undefined, thin);
        add('skin', S(0.11), [x + dx, TOP + 0.53, z + 0.1], undefined, thin);
        add(hair, S(0.12, 10, 6, ), [x + dx, TOP + 0.57, z + 0.07], undefined, thin);
        for (const s of [-1, 1]) add('skin', C(0.025, 0.025, 0.25, 6), [x + dx + s * 0.13, TOP + 0.3, z + 0.1], [0, 0, s * 0.4], thin);
      };
      put(-1.3, 'pink', 'woodD'); put(-0.5, 'purple', 'yellow'); put(0.3, 'blue', 'black');
      // Yarn balls for hair and a heap of little shoes.
      for (const [dx, k] of [[1.1, 'red'], [1.45, 'yellow'], [1.25, 'woodD']]) add(k, S(0.13), [x + dx, TOP + 0.13, z + (dx > 1.3 ? -0.2 : 0.3)], undefined, thin);
      for (let i = 0; i < 4; i++) add('red', B(0.12, 0.06, 0.2), [x + 0.9 + i * 0.12, TOP + 0.03, z - 0.45], [0, i * 0.5, 0], thin);
    },
    balls(x, z) {
      // A drying rack of freshly painted balls with white stripes.
      add('woodD', B(3.4, 0.08, 0.5), [x, TOP + 0.04, z + 0.1], undefined, thin);
      for (let i = 0; i < 6; i++) {
        const bx = x - 1.5 + i * 0.6, k = RAINBOW[i];
        add('steel', C(0.02, 0.02, 0.25, 5), [bx, TOP + 0.2, z + 0.1], undefined, thin);
        add(k, S(0.22, 12, 8), [bx, TOP + 0.5, z + 0.1], undefined, thin);
        add('white', T(0.222, 0.025, 14).rotateX(Math.PI / 2), [bx, TOP + 0.5, z + 0.1], [0, 0, 0.3], thin);
      }
      // Paint pots and a brush.
      for (const [dx, k] of [[-1.5, 'red'], [-1.1, 'blue'], [-0.7, 'yellow']]) {
        add('steel', C(0.12, 0.12, 0.2, 10), [x + dx, TOP + 0.1, z - 0.5], undefined, thin);
        add(k, C(0.11, 0.11, 0.02, 10), [x + dx, TOP + 0.2, z - 0.5], undefined, { wob: 0, ink: false });
      }
      add('woodL', C(0.02, 0.02, 0.4, 5), [x + 1.4, TOP + 0.03, z - 0.5], [0, 0, Math.PI / 2], thin);
    },
    kites(x, z) {
      const kite = (dx, dz, k, ry) => {
        add(k, new THREE.OctahedronGeometry(0.5, 0).scale(0.65, 0.04, 1), [x + dx, TOP + 0.04, z + dz], [0, ry, 0], thin);
        add('woodD', B(0.03, 0.03, 0.98), [x + dx, TOP + 0.07, z + dz], [0, ry, 0], thin);
        add('woodD', B(0.62, 0.03, 0.03), [x + dx, TOP + 0.07, z + dz], [0, ry, 0], thin);
      };
      kite(-1.2, 0.1, 'red', 0.3); kite(0, 0.2, 'blue', -0.2); kite(1.2, 0.0, 'yellow', 0.5);
      // A finished kite hanging on the pegboard with a bow tail.
      add('green', new THREE.OctahedronGeometry(0.5, 0).scale(0.65, 1, 0.04), [x + 1.2, 2.3, z - 0.7], undefined, thin);
      for (let i = 0; i < 4; i++) add(RAINBOW[i], B(0.16, 0.08, 0.04), [x + 1.25 + Math.sin(i) * 0.08, 1.7 - i * 0.18, z - 0.7], [0, 0, 0.3], thin);
    },
    drums(x, z) {
      const drum = (dx, dz, y, r, h, k) => {
        add(k, C(r, r, h, 16), [x + dx, y + h / 2, z + dz], undefined, thin);
        add('white', C(r, r, 0.02, 16), [x + dx, y + h + 0.01, z + dz], undefined, { wob: 0, inkT: 0.01 });
        for (const yy of [y + 0.03, y + h - 0.03]) add('gold', T(r + 0.01, 0.025, 16).rotateX(Math.PI / 2), [x + dx, yy, z + dz], undefined, thin);
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add('white', B(0.015, h * 0.8, 0.015), [x + dx + Math.cos(a) * r, y + h / 2, z + dz + Math.sin(a) * r], [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4], { wob: 0, ink: false }); }
      };
      drum(-1.2, 0.1, TOP, 0.35, 0.4, 'red'); drum(-0.2, 0.2, TOP, 0.28, 0.32, 'blue'); drum(0.7, 0.1, TOP, 0.22, 0.26, 'green');
      for (const s of [-1, 1]) add('woodL', C(0.02, 0.025, 0.45, 6), [x + 1.5, TOP + 0.03, z + 0.1 + s * 0.08], [0, 0, Math.PI / 2], thin);
      drum(3.1, 0.3, 0, 0.6, 0.8, 'purple'); // a big bass drum on the floor
      solid(x + 3.1, z + 0.3, 1.3, 1.3);
    },
    puzzles(x, z) {
      add('woodL', B(1.5, 0.05, 1.0), [x - 0.6, TOP + 0.025, z + 0.1], undefined, thin);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
        if ((i * 3 + j) % 7 === 4) continue; // a couple of pieces missing
        add(RAINBOW[(i + j * 2) % 7], B(0.27, 0.04, 0.27), [x - 1.2 + i * 0.29, TOP + 0.07, z - 0.2 + j * 0.29], undefined, thin);
      }
      for (let i = 0; i < 5; i++) add(RAINBOW[i + 1], B(0.27, 0.04, 0.27), [x + 0.6 + (i % 3) * 0.35, TOP + 0.02, z + 0.4 - Math.floor(i / 3) * 0.4], [0, i * 0.7, 0], thin);
      // A scroll saw.
      add('steel', B(0.5, 0.3, 0.6), [x + 1.5, TOP + 0.15, z - 0.35], undefined, thin);
      add('red', B(0.1, 0.7, 0.1), [x + 1.5, TOP + 0.6, z - 0.6], undefined, thin);
      add('red', B(0.1, 0.1, 0.6), [x + 1.5, TOP + 0.9, z - 0.35], undefined, thin);
      add('steel', B(0.01, 0.6, 0.01), [x + 1.5, TOP + 0.6, z - 0.1], undefined, { wob: 0, ink: false });
    },
    ducks(x, z) {
      add('steel', C(0.7, 0.6, 0.4, 18), [x - 0.6, TOP + 0.2, z + 0.1], undefined, thin);
      add('water', C(0.66, 0.66, 0.02, 18), [x - 0.6, TOP + 0.34, z + 0.1], undefined, { wob: 0, ink: false });
      const duck = (dx, dz, y, ry) => {
        add('yellow', S(0.15).scale(1.2, 0.8, 1), [x + dx, y + 0.1, z + dz], [0, ry, 0], thin);
        add('yellow', S(0.09), [x + dx + Math.cos(ry) * 0.12, y + 0.27, z + dz - Math.sin(ry) * 0.12], undefined, thin);
        add('orange', new THREE.ConeGeometry(0.04, 0.1, 6).rotateZ(-Math.PI / 2), [x + dx + Math.cos(ry) * 0.24, y + 0.26, z + dz - Math.sin(ry) * 0.24], [0, ry, 0], thin);
      };
      duck(-0.9, 0.2, TOP + 0.3, 0.5); duck(-0.3, -0.1, TOP + 0.3, 2.5); duck(-0.6, 0.4, TOP + 0.3, -1.2);
      duck(0.8, 0.2, TOP, 0); duck(1.2, -0.2, TOP, 0.4); duck(1.6, 0.25, TOP, -0.3);
    },
    robots(x, z) {
      const bot = (dx, k) => {
        add(k, B(0.38, 0.45, 0.26), [x + dx, TOP + 0.38, z + 0.1], undefined, thin);
        add('steel', B(0.3, 0.26, 0.24), [x + dx, TOP + 0.75, z + 0.1], undefined, thin);
        for (const s of [-1, 1]) {
          add('water', S(0.04, 6, 4), [x + dx + s * 0.07, TOP + 0.77, z + 0.22], undefined, { wob: 0, ink: false });
          add('steel', C(0.05, 0.05, 0.3, 6), [x + dx + s * 0.25, TOP + 0.38, z + 0.1], [0, 0, s * 0.2], thin);
          add('steel', B(0.1, 0.15, 0.12), [x + dx + s * 0.1, TOP + 0.08, z + 0.1], undefined, thin);
        }
        add('steel', C(0.01, 0.01, 0.2, 4), [x + dx, TOP + 0.98, z + 0.1], undefined, thin);
        add('red', S(0.04, 6, 4), [x + dx, TOP + 1.09, z + 0.1], undefined, thin);
      };
      bot(-1.1, 'blue'); bot(0.1, 'red');
      // Loose parts: a spare head, gears and a screwdriver.
      add('steel', B(0.3, 0.26, 0.24), [x + 1.2, TOP + 0.13, z + 0.3], [0, 0.5, 0], thin);
      for (const [dx, dz] of [[1.0, -0.4], [1.5, -0.2]]) add('yellow', C(0.12, 0.12, 0.04, 8), [x + dx, TOP + 0.02, z + dz], undefined, thin);
      add('red', C(0.03, 0.03, 0.18, 6), [x + 0.8, TOP + 0.03, z + 0.5], [0, 0, Math.PI / 2], thin);
    },
    cars(x, z) {
      const car = (dx, dz, k, ry) => {
        add(k, B(0.6, 0.18, 0.3), [x + dx, TOP + 0.17, z + dz], [0, ry, 0], thin);
        add(k, B(0.3, 0.15, 0.26), [x + dx - Math.cos(ry) * 0.05, TOP + 0.33, z + dz + Math.sin(ry) * 0.05], [0, ry, 0], thin);
        for (const a of [-1, 1]) for (const b of [-1, 1]) {
          const lx = a * 0.2, lz = b * 0.16;
          add('black', C(0.08, 0.08, 0.05, 10).rotateX(Math.PI / 2), [x + dx + lx * Math.cos(ry) + lz * Math.sin(ry), TOP + 0.08, z + dz - lx * Math.sin(ry) + lz * Math.cos(ry)], [0, ry, 0], thin);
        }
      };
      car(-1.3, 0.1, 'red', 0.2); car(-0.4, 0.2, 'blue', -0.3); car(0.5, 0.0, 'green', 0.1); car(1.4, 0.3, 'yellow', 0.6);
      // Spray-paint cans.
      for (const [dx, k] of [[-1.6, 'red'], [-1.35, 'blue']]) {
        add(k, C(0.07, 0.07, 0.28, 8), [x + dx, TOP + 0.14, z - 0.5], undefined, thin);
        add('white', C(0.03, 0.03, 0.05, 6), [x + dx, TOP + 0.31, z - 0.5], undefined, thin);
      }
    },
    wrapping(x, z) {
      // Big rolls of paper on a rack behind the bench top.
      for (const [i, k] of [[0, 'red'], [1, 'green'], [2, 'gold']]) add(k, C(0.12, 0.12, 2.6, 12).rotateZ(Math.PI / 2), [x, TOP + 0.2 + i * 0.26, z - 0.6], undefined, thin);
      for (const s of [-1, 1]) add('woodD', B(0.06, 0.8, 0.3), [x + s * 1.35, TOP + 0.4, z - 0.6], undefined, thin);
      // A present half wrapped, paper unrolled across the bench, ribbon spools and scissors.
      add('red', B(2.0, 0.01, 0.7), [x - 0.3, TOP + 0.005, z + 0.25], undefined, { wob: 0, ink: false });
      add('blue', B(0.5, 0.4, 0.5), [x - 0.3, TOP + 0.21, z + 0.25], [0, 0.3, 0], thin);
      add('gold', B(0.52, 0.42, 0.08), [x - 0.3, TOP + 0.21, z + 0.25], [0, 0.3, 0], { wob: 0, inkT: 0.01 });
      add('gold', B(0.08, 0.42, 0.52), [x - 0.3, TOP + 0.21, z + 0.25], [0, 0.3, 0], { wob: 0, inkT: 0.01 });
      for (const [dx, k] of [[1.1, 'red'], [1.45, 'green'], [1.8, 'gold']]) add(k, C(0.13, 0.13, 0.1, 12), [x + dx, TOP + 0.05, z + 0.3], undefined, thin);
      for (const s of [-1, 1]) add('steel', B(0.3, 0.02, 0.04), [x + 0.9, TOP + 0.02, z - 0.1], [0, s * 0.25, 0], thin);
    },
    canes(x, z) {
      // A holder of standing candy canes with red stripes and hooked tops.
      add('woodD', B(2.6, 0.12, 0.4), [x - 0.4, TOP + 0.06, z], undefined, thin);
      for (let i = 0; i < 7; i++) {
        const cx = x - 1.5 + i * 0.36;
        add('white', C(0.045, 0.045, 0.8, 8), [cx, TOP + 0.5, z], undefined, thin);
        for (let k = 0; k < 5; k++) add('red', T(0.047, 0.014, 8).rotateX(Math.PI / 2), [cx, TOP + 0.2 + k * 0.15, z], [0.3, 0, 0], { wob: 0, ink: false });
        add(i % 2 ? 'red' : 'white', T(0.1, 0.045, 10, Math.PI), [cx + 0.1, TOP + 0.9, z], undefined, thin);
      }
      // A bowl of peppermints.
      add('steel', new THREE.SphereGeometry(0.3, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), [x + 1.4, TOP + 0.3, z + 0.3], undefined, thin);
      for (let i = 0; i < 5; i++) add(i % 2 ? 'red' : 'white', C(0.08, 0.08, 0.04, 10), [x + 1.3 + (i % 3) * 0.1, TOP + 0.3 + (i > 2 ? 0.04 : 0), z + 0.22 + (i % 2) * 0.12], [0.4, 0, 0.3], thin);
    },
    xylophone(x, z) {
      for (const s of [-1, 1]) add('woodD', B(1.9, 0.08, 0.06), [x - 0.5, TOP + 0.12, z + 0.1 + s * 0.22 * 1], [0, s * 0.08, 0], thin);
      for (let i = 0; i < 8; i++) {
        const len = 0.7 - i * 0.05;
        add(RAINBOW[i % 7], B(0.16, 0.05, len), [x - 1.3 + i * 0.22, TOP + 0.19, z + 0.1], undefined, thin);
      }
      for (const s of [-1, 1]) {
        add('woodL', C(0.015, 0.015, 0.45, 6), [x + 0.8, TOP + 0.03, z + 0.2 + s * 0.12], [0, 0, Math.PI / 2], thin);
        add('red', S(0.05, 8, 6), [x + 1.03, TOP + 0.05, z + 0.2 + s * 0.12], undefined, thin);
      }
      // Little gold trumpets.
      for (const dz of [-0.4, 0.4]) {
        add('gold', new THREE.ConeGeometry(0.1, 0.3, 12, 1, true).rotateZ(Math.PI / 2), [x + 1.75, TOP + 0.1, z + dz], undefined, thin);
        add('gold', C(0.02, 0.02, 0.35, 6).rotateZ(Math.PI / 2), [x + 1.43, TOP + 0.1, z + dz], undefined, thin);
      }
    },
    yoyos(x, z) {
      for (let i = 0; i < 10; i++) {
        const yx = x - 1.6 + (i % 5) * 0.5, yz = z - 0.1 + Math.floor(i / 5) * 0.45, k = RAINBOW[i % 7];
        for (const s of [-1, 1]) add(k, C(0.15, 0.15, 0.05, 14).rotateX(Math.PI / 2), [yx, TOP + 0.16, yz + s * 0.04], undefined, thin);
        add('white', C(0.02, 0.02, 0.1, 6).rotateX(Math.PI / 2), [yx, TOP + 0.16, yz], undefined, { wob: 0, ink: false });
      }
      add('white', C(0.12, 0.12, 0.25, 12), [x + 1.4, TOP + 0.125, z + 0.2], undefined, thin); // spool of string
      add('woodD', C(0.03, 0.03, 0.3, 6), [x + 1.4, TOP + 0.15, z + 0.2], undefined, thin);
    },
    books(x, z) {
      let i = 0;
      for (const [dx, dz, n] of [[-1.5, 0, 5], [-0.9, 0.2, 3], [0.9, -0.1, 4]])
        for (let k = 0; k < n; k++, i++) add(RAINBOW[i % 7], B(0.5, 0.1, 0.36), [x + dx, TOP + 0.05 + k * 0.1, z + dz], [0, Math.sin(i * 2) * 0.15, 0], thin);
      // An open picture book.
      for (const s of [-1, 1]) add('white', B(0.38, 0.03, 0.5), [x - 0.1 + s * 0.2, TOP + 0.03, z + 0.2], [0, 0, -s * 0.06], thin);
      add('red', B(0.82, 0.02, 0.54), [x - 0.1, TOP + 0.01, z + 0.2], undefined, thin);
      // A book press.
      add('steel', B(0.6, 0.12, 0.5), [x + 1.6, TOP + 0.06, z + 0.2], undefined, thin);
      add('steel', B(0.6, 0.08, 0.5), [x + 1.6, TOP + 0.45, z + 0.2], undefined, thin);
      add('steel', C(0.03, 0.03, 0.6, 6), [x + 1.6, TOP + 0.6, z + 0.2], undefined, thin);
      add('red', C(0.2, 0.2, 0.03, 10), [x + 1.6, TOP + 0.9, z + 0.2], undefined, thin);
    },
    jacks(x, z) {
      const box = (dx, k, open) => {
        add(k, B(0.4, 0.4, 0.4), [x + dx, TOP + 0.2, z + 0.1], undefined, thin);
        add('steel', C(0.02, 0.02, 0.15, 5).rotateZ(Math.PI / 2), [x + dx + 0.27, TOP + 0.22, z + 0.1], undefined, thin);
        add('red', S(0.04, 6, 4), [x + dx + 0.34, TOP + 0.28, z + 0.1], undefined, thin);
        if (open) add(k, B(0.4, 0.03, 0.4), [x + dx, TOP + 0.6, z - 0.1], [-1.2, 0, 0], thin);
        else add('gold', B(0.42, 0.03, 0.42), [x + dx, TOP + 0.41, z + 0.1], undefined, thin);
      };
      box(-1.4, 'red', false); box(-0.6, 'blue', false); box(0.6, 'green', true);
      // The clown pops in and out of the open box on its spring.
      const pop = new THREE.Group(); pop.position.set(x + 0.6, TOP + 0.4, z + 0.1); interior.add(pop);
      const spring = inked(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 8), M.steel, 0.015); spring.position.y = 0.05; pop.add(spring);
      const head = inked(new THREE.SphereGeometry(0.14, 10, 8), M.skin, 0.02); head.position.y = 0.3; pop.add(head);
      const hat = inked(new THREE.ConeGeometry(0.1, 0.22, 8), M.purple, 0.02); hat.position.y = 0.52; pop.add(hat);
      const nose = inked(new THREE.SphereGeometry(0.04, 6, 4), M.red, 0.01); nose.position.set(0, 0.3, 0.14); pop.add(nose);
      moving.push((t) => {
        const k = Math.max(0, Math.sin(t * 1.3));
        pop.position.y = TOP + 0.4 - 0.32 + k * 0.32 + Math.sin(t * 9) * 0.02 * k;
        spring.scale.y = 0.2 + k * 0.8;
      });
      add('yellow', B(0.4, 0.4, 0.4), [x + 1.5, TOP + 0.2, z + 0.3], [0, 0.4, 0], thin);
    },
    globes(x, z) {
      for (let i = 0; i < 4; i++) {
        const gx = x - 1.5 + i * 0.75;
        add('woodD', C(0.22, 0.26, 0.16, 12), [gx, TOP + 0.08, z + 0.1], undefined, thin);
        add('white', C(0.18, 0.18, 0.04, 12), [gx, TOP + 0.18, z + 0.1], undefined, { wob: 0, ink: false });
        add('green', new THREE.ConeGeometry(0.07, 0.2, 7), [gx, TOP + 0.3, z + 0.1], undefined, { wob: 0, ink: false });
        add('glass', S(0.22, 14, 10), [gx, TOP + 0.33, z + 0.1], undefined, { wob: 0, ink: false });
      }
      // A jar of glitter snow.
      add('glass', C(0.15, 0.15, 0.35, 12), [x + 1.6, TOP + 0.18, z - 0.4], undefined, { wob: 0, ink: false });
      add('white', C(0.13, 0.13, 0.2, 12), [x + 1.6, TOP + 0.1, z - 0.4], undefined, { wob: 0, ink: false });
    },
    niceList(x, z) {
      // Loose documents spread over the desk, a few askew, each with lines of writing and some green ticks, and a neat stack.
      for (const [dx, dz, ry] of [[-0.75, 0.05, 0.12], [-0.05, 0.15, -0.08], [0.65, -0.05, 0.2], [0.2, -0.4, -0.3]]) {
        const c = Math.cos(ry), sn = Math.sin(ry), on = (lx, lz) => [x + dx + lx * c + lz * sn, z + dz - lx * sn + lz * c];
        add('white', B(0.42, 0.008, 0.56), [x + dx, TOP + 0.005, z + dz], [0, ry, 0], thin);
        for (let i = 0; i < 5; i++) { const [px, pz] = on(-0.04 + (i % 2) * 0.03, -0.19 + i * 0.09); add('black', B(0.22 + (i % 3) * 0.04, 0.004, 0.02), [px, TOP + 0.011, pz], [0, ry, 0], { wob: 0, ink: false }); }
        for (let i = 0; i < 3; i++) { const [px, pz] = on(0.15, -0.19 + i * 0.09); add('green', B(0.05, 0.004, 0.02), [px, TOP + 0.011, pz], [0, ry + 0.6, 0], { wob: 0, ink: false }); }
      }
      for (let i = 0; i < 5; i++) add('white', B(0.42, 0.012, 0.56), [x - 1.0 + Math.sin(i * 2.3) * 0.02, TOP + 0.04 + i * 0.016, z - 0.45], [0, Math.sin(i * 1.7) * 0.08, 0], thin);
      // Inkpot and quill, a stamp and a lamp.
      add('black', C(0.1, 0.12, 0.15, 10), [x - 1.4, TOP + 0.08, z + 0.3], undefined, thin);
      add('white', new THREE.ConeGeometry(0.06, 0.6, 6), [x - 1.35, TOP + 0.4, z + 0.3], [0, 0, -0.3], thin);
      add('red', C(0.1, 0.1, 0.1, 10), [x + 1.4, TOP + 0.05, z + 0.3], undefined, thin);
      add('woodD', C(0.04, 0.04, 0.2, 6), [x + 1.4, TOP + 0.2, z + 0.3], undefined, thin);
      add('steel', C(0.03, 0.03, 0.6, 6), [x + 1.7, TOP + 0.3, z - 0.5], undefined, thin);
      add('green', new THREE.ConeGeometry(0.22, 0.2, 12, 1, true), [x + 1.55, TOP + 0.62, z - 0.4], undefined, thin);
      add('glow', S(0.07, 6, 4), [x + 1.55, TOP + 0.55, z - 0.4], undefined, { wob: 0, ink: false });
    },
    ornaments(x, z) {
      // A little kiln glowing orange, and a rack of glass baubles hanging to cool.
      add('copper', B(0.9, 0.8, 0.8), [x - 1.5, TOP + 0.4, z], undefined, thin);
      add('glow', B(0.4, 0.3, 0.02), [x - 1.5, TOP + 0.35, z + 0.41], undefined, { wob: 0, ink: false });
      add('steel', C(0.08, 0.08, 0.6, 8), [x - 1.5, TOP + 1.1, z - 0.1], undefined, thin);
      for (const s of [-1, 1]) add('woodD', B(0.06, 1.0, 0.06), [x - 0.4 + s * 1.2, TOP + 0.5, z + 0.1], undefined, thin);
      add('woodD', B(2.5, 0.06, 0.06), [x - 0.4, TOP + 1.0, z + 0.1], undefined, thin);
      for (let i = 0; i < 6; i++) {
        const ox = x - 1.3 + i * 0.36, len = 0.15 + (i % 3) * 0.1;
        add('white', C(0.005, 0.005, len, 4), [ox, TOP + 1.0 - len / 2, z + 0.1], undefined, { wob: 0, ink: false });
        add('gold', C(0.04, 0.04, 0.06, 8), [ox, TOP + 0.97 - len, z + 0.1], undefined, { wob: 0, ink: false });
        add(RAINBOW[(i + 2) % 7], S(0.13, 12, 8), [ox, TOP + 0.82 - len, z + 0.1], undefined, thin);
      }
      for (const [dx, k] of [[1.3, 'red'], [1.6, 'blue'], [1.45, 'gold']]) add(k, S(0.12, 10, 8), [x + dx, TOP + 0.12, z + (k === 'gold' ? -0.3 : 0.3)], undefined, thin);
    },
  };

  // Rows down both sides of the hall and a row down the middle, between the column bays.
  const L = ['dolls', 'balls', 'kites', 'drums', 'puzzles', 'ducks', 'robots'];
  const R = ['cars', 'wrapping', 'canes', 'xylophone', 'yoyos', 'books', 'jacks'];
  const place = [];
  [-81, -91, -101, -111, -121, -131, -141].forEach((z, i) => { place.push([-22, z, L[i]], [22, z, R[i]]); });
  place.push([-8, -92, 'globes'], [-8, -112, 'niceList'], [-8, -132, 'ornaments'], [8, -92, 'cars'], [8, -112, 'dolls'], [8, -132, 'robots']);
  yield;
  for (const [x, z, kind] of place) {
    bench(x, z); if (kind !== 'niceList') stool(x, z + 1.6);
    stations[kind](x, z);
  }
}
