import * as THREE from 'three';
import { wobble, tex, packedSnowTex, mat } from './townkit.js';

// Two special snow buildings by the tunnel exit: a little shop and a post office.
// Both are all snow, front faces +z with an open doorway at x = 0, and return house-local
// solid footprints (with heights) the same way townhouse.js does.

const snowM = mat(0xf4f9fc, { map: packedSnowTex, roughness: 0.98 });
const innerM = mat(0xeef5fa, { roughness: 1 });
const glass = mat(0xcfe8f8, { emissive: 0x9fd0ef, emissiveIntensity: 0.35, roughness: 0.2, transparent: true, opacity: 0.85 });

const signM = (text) => mat(0xffffff, {
  roughness: 0.98,
  map: tex(256, 64, (g, w, h) => {
    g.fillStyle = '#f4f9fc'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c4d4e0'; g.lineWidth = 5; g.strokeRect(4, 4, w - 8, h - 8);
    g.font = 'bold 40px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#c9d8e4'; g.fillText(text, w / 2 + 2, h / 2 + 4); // carved shadow
    g.fillStyle = '#4f6a82'; g.fillText(text, w / 2, h / 2 + 2);
  }),
});

function kit(seed) {
  const g = new THREE.Group();
  const wallParts = [];
  const solid = (x, z, hw, hd, top = 20) => wallParts.push({ x, z, hw, hd, top });
  const add = (geo, m, x, y, z, parent = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
  const box = (w, h, d, x, y, z, s, m = snowM, amt = 0.03) =>
    add(wobble(new THREE.BoxGeometry(w, h, d, Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), Math.max(1, Math.round(d))), amt, seed + s), m, x, y, z);
  // Four walls with an open doorway in the front.
  const walls = (W, D, H, door) => {
    const wall = (w, d, x, z, s) => { box(w, H, d, x, H / 2, z, s, s % 2 ? snowM : innerM, 0.045); solid(x, z, w / 2, d / 2); };
    wall(W, 0.3, 0, -D / 2, 1);
    wall(0.3, D, -W / 2, 0, 2);
    wall(0.3, D, W / 2, 0, 3);
    wall((W - door) / 2, 0.3, -(W + door) / 4, D / 2, 4);
    wall((W - door) / 2, 0.3, (W + door) / 4, D / 2, 5);
    box(door + 0.2, 0.7, 0.32, 0, H - 0.35, D / 2, 6); // lintel
  };
  const sign = (text, w, x, y, z) => {
    box(w + 0.25, 0.85, 0.16, x, y, z - 0.02, 70);
    add(new THREE.PlaneGeometry(w, 0.65), signM(text), x, y, z + 0.07).userData.noInk = true;
  };
  const pane = (w, h, x, y, z) => {
    add(new THREE.PlaneGeometry(w, h), glass, x, y, z + 0.17).userData.noInk = true;
    for (const [ww, hh, px, py] of [[w + 0.2, 0.12, 0, h / 2], [w + 0.2, 0.12, 0, -h / 2], [0.12, h, w / 2, 0], [0.12, h, -w / 2, 0]]) {
      add(new THREE.BoxGeometry(ww, hh, 0.12), snowM, x + px, y + py, z + 0.2);
    }
  };
  return { g, wallParts, solid, add, box, walls, sign, pane };
}

// The shop: flat snow roof with a lumpy parapet, a scalloped awning, big display windows,
// a counter with a till inside and shelves of snow goods behind it.
export function makeShop() {
  const { g, wallParts, solid, add, box, walls, sign, pane } = kit(301);
  const W = 7.2, D = 5.6, H = 3.8, door = 2.0;
  walls(W, D, H, door);
  // Roof slab and a wavy parapet of snow lumps around the edge.
  box(W + 0.5, 0.3, D + 0.5, 0, H + 0.15, 0, 10, snowM, 0.03);
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2, x = Math.cos(a) * (W / 2 + 0.1), z = Math.sin(a) * (D / 2 + 0.1);
    if (z > 0 && Math.abs(x * 1.2) < 2.2) continue; // leave the front middle clear for the sign
    const lump = add(wobble(new THREE.SphereGeometry(0.42, 10, 7), 0.06, i), snowM, Math.max(-W / 2, Math.min(W / 2, x * 1.2)), H + 0.35, Math.max(-D / 2, Math.min(D / 2, z * 1.2)));
    lump.scale.y = 0.7;
  }
  sign('SHOP', 2.6, 0, H + 0.73, D / 2 + 0.3); // sits on the roof's front edge, nothing in front of it
  // Awning: a tilted snow sheet with a scalloped edge hanging over the front.
  const aw = new THREE.Group();
  aw.position.set(0, H - 0.2, D / 2 + 0.15);
  aw.rotation.x = 0.45;
  g.add(aw);
  add(wobble(new THREE.BoxGeometry(W - 0.4, 0.12, 1.4, 8, 1, 3), 0.02, 9), snowM, 0, 0, 0.7, aw);
  for (let i = 0; i < 11; i++) {
    const sc = add(new THREE.SphereGeometry(0.3, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), snowM, -W / 2 + 0.5 + i * (W - 1) / 10, 0, 1.4, aw);
    sc.scale.set(1, 0.6, 0.35);
  }
  // Display windows either side of the door, with little snow goods sitting in them.
  for (const s of [-1, 1]) {
    const x = s * (door / 2 + 0.85);
    pane(1.3, 1.3, x, 1.6, D / 2);
    box(1.4, 0.12, 0.6, x, 0.9, D / 2 - 0.3, 20 + s, innerM, 0.01);
    for (let k = 0; k < 3; k++) {
      const b = add(wobble(new THREE.SphereGeometry(0.13 + k * 0.03, 8, 6), 0.01, k + s), snowM, x - 0.4 + k * 0.4, 1.1 + k * 0.03, D / 2 - 0.3);
      b.scale.y = 0.95;
    }
  }
  // Counter across the room, with a gap on one side to walk behind it.
  const cz = -0.4;
  box(W - 2.2, 1.0, 0.7, -0.8, 0.5, cz, 30, snowM, 0.03);
  box(W - 2.0, 0.1, 0.85, -0.8, 1.04, cz, 31, innerM, 0.01);
  solid(-0.8, cz, (W - 2.2) / 2, 0.35, 1.1);
  // Snow till with a little crank and a bell on the counter.
  box(0.6, 0.4, 0.45, -2.3, 1.3, cz, 32, snowM, 0.01);
  box(0.5, 0.15, 0.3, -2.3, 1.55, cz - 0.05, 33, innerM, 0.01).rotation.x = -0.3;
  add(new THREE.SphereGeometry(0.12, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), snowM, 0.6, 1.1, cz);
  add(new THREE.SphereGeometry(0.035, 6, 5), snowM, 0.6, 1.24, cz);
  // Shelves on the back wall stocked with snowballs, snow jars and stacked snow bricks.
  for (let i = 0; i < 3; i++) {
    const y = 0.7 + i * 0.75;
    box(W - 0.8, 0.08, 0.5, 0, y, -D / 2 + 0.42, 40 + i, innerM, 0.01);
    for (let k = 0; k < 9; k++) {
      const x = -W / 2 + 0.75 + k * (W - 1.5) / 8, kind = (k + i) % 3;
      if (kind === 0) add(wobble(new THREE.SphereGeometry(0.15, 8, 6), 0.01, k), snowM, x, y + 0.19, -D / 2 + 0.42);
      else if (kind === 1) {
        add(wobble(new THREE.CylinderGeometry(0.13, 0.13, 0.32, 10), 0.01, k), snowM, x, y + 0.2, -D / 2 + 0.42);
        add(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 10), innerM, x, y + 0.39, -D / 2 + 0.42);
      } else {
        box(0.3, 0.14, 0.22, x, y + 0.11, -D / 2 + 0.42, k, innerM, 0.005);
        box(0.26, 0.12, 0.2, x + 0.02, y + 0.24, -D / 2 + 0.42, k + 1, snowM, 0.005).rotation.y = 0.2;
      }
    }
  }
  solid(0, -D / 2 + 0.42, W / 2 - 0.4, 0.25);
  // Menu board on the left wall (as you walk in): item and cost columns, priced in balls of snow.
  {
    const menuTex = tex(512, 256, (c, w, h) => {
      c.fillStyle = '#f4f9fc'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#c4d4e0'; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12);
      const ink = '#8aa4b8';
      c.fillStyle = ink; c.textBaseline = 'middle';
      c.font = 'bold 34px Georgia, serif'; c.textAlign = 'center'; c.fillText('MENU', w / 2, 36);
      // Column labels.
      c.font = 'bold 24px Georgia, serif';
      c.textAlign = 'left'; c.fillText('ITEM', 34, 88);
      c.textAlign = 'right'; c.fillText('COST', w - 30, 88);
      c.fillRect(30, 106, w - 60, 3);
      c.font = 'bold 28px Georgia, serif';
      const row = (y, name, price, draw) => {
        draw(48, y);
        c.fillStyle = ink; c.textAlign = 'left'; c.fillText(name, 80, y);
        c.textAlign = 'right'; c.fillText(price, w - 30, y);
        c.setLineDash([3, 7]); c.strokeStyle = '#b4c6d4'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(80 + c.measureText(name).width + 12, y + 8); c.lineTo(w - 40 - c.measureText(price).width, y + 8); c.stroke();
        c.setLineDash([]);
      };
      row(152, 'Snowball', '2 balls of snow', (x, y) => {
        c.fillStyle = '#ffffff'; c.strokeStyle = ink; c.lineWidth = 3;
        c.beginPath(); c.arc(x, y, 15, 0, Math.PI * 2); c.fill(); c.stroke();
      });
      row(210, 'Snow Cone', '3 balls of snow', (x, y) => {
        c.fillStyle = '#ffffff'; c.strokeStyle = ink; c.lineWidth = 3;
        c.beginPath(); c.moveTo(x - 12, y - 4); c.lineTo(x, y + 20); c.lineTo(x + 12, y - 4); c.closePath(); c.fill(); c.stroke();
        c.beginPath(); c.arc(x, y - 8, 13, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
      });
    });
    const mz = 0.9, my = 2.75;
    box(0.12, 1.45, 2.9, -W / 2 + 0.2, my, mz, 80, snowM, 0.015);
    const face = add(new THREE.PlaneGeometry(2.7, 1.35), mat(0xffffff, { map: menuTex, roughness: 0.98 }), -W / 2 + 0.27, my, mz);
    face.rotation.y = Math.PI / 2;
    face.userData.noInk = true;
  }
  // Outside: a stack of snow crates and a snow sandwich board.
  for (const [x, y, z, ry] of [[-W / 2 - 0.1, 0.35, D / 2 + 0.9, 0.1], [-W / 2 + 0.75, 0.35, D / 2 + 0.95, -0.15], [-W / 2 + 0.3, 1.05, D / 2 + 0.9, 0.3]]) {
    const c = box(0.7, 0.7, 0.7, x, y, z, x * 3 + y, snowM, 0.03);
    c.rotation.y = ry;
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.72, 0.08, 0.06), innerM, 0, s * 0.2, 0.36, c);
  }
  solid(-W / 2 + 0.33, D / 2 + 0.92, 0.8, 0.4, 1.45);
  const board = new THREE.Group();
  board.position.set(W / 2 - 0.6, 0, D / 2 + 1.1);
  board.rotation.y = -0.3;
  g.add(board);
  for (const s of [-1, 1]) {
    const p = add(wobble(new THREE.BoxGeometry(0.8, 1.1, 0.06, 2, 3, 1), 0.01, s), snowM, 0, 0.55, s * 0.2, board);
    p.rotation.x = -s * 0.2;
  }
  solid(W / 2 - 0.6, D / 2 + 1.1, 0.45, 0.35, 1.15);
  return { g, wallParts };
}

// The post office: gabled snow building with a POST sign, a big round mailbox out front,
// a service counter and a wall of letter cubbies inside, and a flagpole with a snow flag.
export function makePostOffice() {
  const { g, wallParts, solid, add, box, walls, sign, pane } = kit(402);
  const W = 6.4, D = 5.4, H = 3.6, RISE = 1.8, door = 1.9;
  walls(W, D, H, door);
  // Gabled roof running front to back, with gable ends.
  const tri = new THREE.Shape();
  tri.moveTo(-W / 2, 0); tri.lineTo(W / 2, 0); tri.lineTo(0.04, RISE); tri.closePath();
  for (const z of [-D / 2, D / 2 - 0.12]) add(new THREE.ExtrudeGeometry(tri, { depth: 0.12, bevelEnabled: false }), snowM, 0, H - 0.02, z);
  const a = Math.atan2(RISE, W / 2), slope = Math.hypot(W / 2, RISE) + 0.4;
  for (const s of [-1, 1]) {
    const rg = new THREE.Group();
    rg.position.set(-s * W / 4, H + RISE / 2, 0);
    rg.rotation.z = s * a;
    g.add(rg);
    add(wobble(new THREE.BoxGeometry(slope, 0.2, D + 0.7, 8, 1, 8), 0.02, 400 + s), snowM, -s * 0.2, 0.1, 0, rg);
    add(wobble(new THREE.BoxGeometry(slope - 0.1, 0.22, D + 0.6, 8, 1, 8), 0.03, 410 + s), innerM, -s * 0.2, 0.3, 0, rg);
  }
  const ridge = add(new THREE.CapsuleGeometry(0.22, D + 0.4, 6, 14).rotateX(Math.PI / 2), snowM, 0, H + RISE + 0.24, 0);
  ridge.scale.set(1.2, 0.6, 1);
  sign('POST', 2.2, 0, H + 0.6, D / 2 + 0.05);
  for (const s of [-1, 1]) pane(1.0, 1.0, s * (door / 2 + 1.0), 1.8, D / 2);
  // A round letter window high in the gable.
  const ring = add(new THREE.TorusGeometry(0.3, 0.07, 6, 16), snowM, 0, H + RISE * 0.55, D / 2 + 0.02);
  add(new THREE.CircleGeometry(0.28, 14), glass, 0, 0, -0.01, ring).userData.noInk = true;
  // Big round snow mailbox by the door, with a slot.
  {
    const mx = door / 2 + 1.4, mz = D / 2 + 1.0;
    add(wobble(new THREE.CylinderGeometry(0.38, 0.42, 1.3, 14, 3), 0.02, 3), snowM, mx, 0.65, mz);
    add(wobble(new THREE.SphereGeometry(0.39, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), 0.02, 4), snowM, mx, 1.3, mz);
    add(new THREE.BoxGeometry(0.4, 0.07, 0.06), innerM, mx, 1.12, mz + 0.4);
    add(new THREE.TorusGeometry(0.43, 0.05, 5, 16).rotateX(Math.PI / 2), innerM, mx, 0.1, mz);
    solid(mx, mz, 0.42, 0.42, 1.7);
  }
  // Flagpole on the other side with a stiff snow flag.
  {
    const fx = -door / 2 - 1.6, fz = D / 2 + 1.0;
    add(wobble(new THREE.CylinderGeometry(0.07, 0.1, 4.2, 6, 6), 0.02, 5), snowM, fx, 2.1, fz);
    add(new THREE.SphereGeometry(0.13, 8, 6), snowM, fx, 4.28, fz);
    add(wobble(new THREE.SphereGeometry(0.4, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0.04, 6), snowM, fx, 0, fz).scale.y = 0.5;
    const flag = add(wobble(new THREE.BoxGeometry(1.1, 0.7, 0.05, 6, 3, 1), 0.06, 7), snowM, fx + 0.6, 3.7, fz);
    flag.rotation.y = 0.15;
    solid(fx, fz, 0.15, 0.15);
  }
  // Counter with a parcel and a stamp on it.
  const cz = -0.6;
  // Built in blocks so there is a little hole on the clerk's side (back, -z) under the top.
  {
    const x0 = -1.5, x1 = 2.7, z0 = cz - 0.325, nx0 = -0.95, nx1 = -0.25, ny0 = 0.15, ny1 = 0.65, nd = 0.45;
    box(nx0 - x0, 1.0, 0.65, (x0 + nx0) / 2, 0.5, cz, 20, snowM, 0.02);
    // The rest of the counter is a second cubby, open on the clerk's side and crammed with the missing snow cones.
    {
      const sx0 = nx1 + 0.15, sx1 = x1 - 0.15, sy0 = 0.12, sy1 = 0.86, sd = 0.5, sw = sx1 - sx0, scx = (sx0 + sx1) / 2;
      box(sx0 - nx1, 1.0, 0.65, (nx1 + sx0) / 2, 0.5, cz, 27, snowM, 0.01);
      box(x1 - sx1, 1.0, 0.65, (sx1 + x1) / 2, 0.5, cz, 28, snowM, 0.01);
      box(sw, sy0, 0.65, scx, sy0 / 2, cz, 29, snowM, 0.004);
      box(sw, 1.0 - sy1, 0.65, scx, (1 + sy1) / 2, cz, 32, snowM, 0.004);
      box(sw, sy1 - sy0, 0.65 - sd, scx, (sy0 + sy1) / 2, (z0 + sd + cz + 0.325) / 2, 33, snowM, 0.004);
      const midY = 0.48;
      box(sw, 0.04, sd, scx, midY, z0 + sd / 2, 34, innerM, 0.004); // middle shelf
      add(new THREE.PlaneGeometry(sw, sy1 - sy0), mat(0x8ea3b4, { roughness: 1, side: THREE.DoubleSide }), scx, (sy0 + sy1) / 2, z0 + sd - 0.005).userData.noInk = true;
      // Snow cones: all packed snow, cone and scoop alike, lying on their sides every which way.
      const coneSnowM = mat(0xffffff, {
        roughness: 0.95,
        map: tex(64, 32, (c, w, h) => {
          c.fillStyle = '#f6f9fc'; c.fillRect(0, 0, w, h);
          for (let i = 0; i < 90; i++) { c.fillStyle = i % 3 ? 'rgba(200,214,228,.45)' : 'rgba(255,255,255,.9)'; c.fillRect((i * 37) % w, (i * 53) % h, 2, 2); }
          c.strokeStyle = 'rgba(190,206,222,.5)'; c.lineWidth = 1;
          for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(i * 14, h); c.lineTo(i * 14 + 9, 0); c.stroke(); } // packing marks
        }),
      });
      const scoopM = mat(0xffffff, { roughness: 0.9, map: coneSnowM.map });
      const paperG = wobble(new THREE.ConeGeometry(0.055, 0.16, 10, 2).rotateX(Math.PI), 0.004, 36);
      const scoopG = wobble(new THREE.SphereGeometry(0.065, 10, 7), 0.008, 35);
      const n = Math.floor((sw - 0.06) / 0.135);
      let k = 0;
      for (const ty of [sy0, midY + 0.02]) for (const dz of [0.13, 0.37]) for (let i = 0; i < n; i++, k++) {
        const r = Math.sin(k * 12.9898) * 43758.5453, f = r - Math.floor(r);
        const x = sx0 + 0.07 + i * (sw - 0.14) / (n - 1) + (dz > 0.2 ? 0.06 : 0) * (i < n - 1), z = z0 + dz + (f - 0.5) * 0.03;
        const c = new THREE.Group();
        c.position.set(x, ty + 0.062, z);
        c.rotation.order = 'YXZ';
        // On its side: scoop toward the front or back, turned a little, the point dipping toward the shelf.
        c.rotation.set(Math.PI / 2 - 0.12, ((k + i) % 2 ? Math.PI : 0) + (f - 0.5) * 0.7, f * 6);
        g.add(c);
        add(paperG, coneSnowM, 0, 0.08 - 0.125, 0, c);
        add(scoopG, scoopM, 0, 0.185 - 0.125, 0, c).scale.set(1, 0.85 + f * 0.2, 1);
      }
    }
    const nw = nx1 - nx0, ncx = (nx0 + nx1) / 2;
    box(nw, ny0, 0.65, ncx, ny0 / 2, cz, 24, snowM, 0.005);
    box(nw, 1.0 - ny1, 0.65, ncx, (1 + ny1) / 2, cz, 25, snowM, 0.005);
    box(nw, ny1 - ny0, 0.65 - nd, ncx, (ny0 + ny1) / 2, (z0 + nd + cz + 0.325) / 2, 26, snowM, 0.005);
    // Shadowy inside of the hole.
    const dark = mat(0x8ea3b4, { roughness: 1, side: THREE.DoubleSide });
    add(new THREE.PlaneGeometry(nw, ny1 - ny0), dark, ncx, (ny0 + ny1) / 2, z0 + nd - 0.005).userData.noInk = true;
    // Jebediah's lost carrot nose, tucked inside.
    const carrotM = mat(0xf07a1c, {
      roughness: 0.8,
      map: tex(64, 64, (c, w, h) => {
        c.fillStyle = '#f07a1c'; c.fillRect(0, 0, w, h);
        c.strokeStyle = '#c95a0c'; c.lineWidth = 2;
        for (let i = 0; i < 7; i++) { const y = 6 + i * 8 + (i % 2) * 2; c.beginPath(); c.moveTo(0, y); c.lineTo(w * (0.4 + (i % 3) * 0.2), y + 1); c.stroke(); }
      }),
    });
    const nose = add(wobble(new THREE.ConeGeometry(0.075, 0.42, 10, 4), 0.006, 31), carrotM, ncx + 0.02, ny0 + 0.08, z0 + 0.24);
    nose.rotation.set(0, 0.5, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.06, 0.075, 0.04, 10), mat(0xd9661a, { roughness: 0.9 }), -0.21, 0, 0, nose).rotation.z = 0;
    nose.children[0].position.set(0, -0.22, 0);
    nose.name = 'jebediahNose';
  }
  box(W - 2.0, 0.1, 0.8, 0.6, 1.04, cz, 21, innerM, 0.01);
  solid(0.6, cz, (W - 2.2) / 2, 0.33, 1.1);
  const parcel = box(0.5, 0.35, 0.4, 1.6, 1.27, cz, 22, snowM, 0.01);
  parcel.rotation.y = 0.3;
  add(new THREE.BoxGeometry(0.52, 0.06, 0.08), innerM, 0, 0.1, 0, parcel);
  add(new THREE.CylinderGeometry(0.06, 0.08, 0.2, 8), snowM, -0.4, 1.2, cz);
  add(new THREE.SphereGeometry(0.07, 8, 6), snowM, -0.4, 1.35, cz);
  // Wall of letter cubbies, a few with rolled snow letters poking out.
  {
    const cw = W - 1.2, chh = 2.2, z = -D / 2 + 0.38;
    box(cw, chh, 0.45, 0, chh / 2 + 0.3, z, 30, innerM, 0.01);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 9; c++) {
      const x = -cw / 2 + 0.33 + c * (cw - 0.66) / 8, y = 0.55 + r * 0.42;
      add(new THREE.BoxGeometry(0.42, 0.32, 0.05), mat(0xd3e1ec, { roughness: 1 }), x, y, z + 0.21).userData.noInk = true;
      if ((r * 9 + c) % 4 === 1) {
        const l = add(new THREE.BoxGeometry(0.3, 0.04, 0.22), snowM, x, y - 0.08, z + 0.3);
        l.rotation.z = Math.sin(r + c) * 0.15;
      }
    }
    solid(0, z, cw / 2, 0.23);
  }
  return { g, wallParts };
}
