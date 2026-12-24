import * as THREE from 'three';
import { PointLight, SpotLight } from './gfx.js';

// The snowman town in the big cavern: little gabled cottages in a ring
// around a plaza, a cobbled path from the tunnel, and a giant stuck Christmas light bulb peeking
// down from the cavern roof. Built around (0, floorY, 0); the tunnel comes in from -x.
import { wobble, tex, packedSnowTex, mat, bulbStick, stickRail } from './townkit.js';
import { makeHouse } from './townhouse.js';
import { makeShop, makePostOffice } from './townshops.js';
import { addBandGear } from './bandgear.js';
import { addSnowGarden } from './snowgarden.js';

export function createTown(parent, floorY, ceilY, CA = 42, CC = 49) {
  const town = new THREE.Group();
  let bandGuitar = null;
  town.position.y = floorY;
  parent.add(town);
  const colliders = [];
  // Every solid has a top height: low ones (steps, benches, the stage) can be stepped or jumped onto.
  const solid = (x, z, hw, hd, top = 20) => colliders.push({ x, z, hw, hd, ry: 0, top });

  // Layout from files/underground-3.png: a main path from the tunnel (-x) up the middle, rows of
  // houses down both sides, benches facing a stage under the bulb, and the town hall at the far end.
  const pathTex = packedSnowTex.clone(); pathTex.repeat.set(1.2, 20); pathTex.needsUpdate = true;
  const pathLen = CA + 21;
  const path = new THREE.Mesh(new THREE.PlaneGeometry(3, pathLen), mat(0xffffff, { map: pathTex, roughness: 0.95 }));
  path.rotation.x = -Math.PI / 2; path.rotation.z = Math.PI / 2;
  path.position.set(-CA + pathLen / 2, 0.025, 0);
  town.add(path);
  // A second, fainter-edged path of the same packed snow looping around the outside of the town.
  {
    const RXp = 40, RZp = 44, half = 1.1, N = 160;
    const pos = [], uv = [], idx = [];
    let along = 0, prev = null;
    for (let i = 0; i <= N; i++) {
      const a = i / N * Math.PI * 2;
      const x = Math.cos(a) * RXp, z = Math.sin(a) * RZp;
      // Outward normal of the ellipse, plus a gentle wander so it looks trodden rather than drawn.
      let nx = Math.cos(a) / RXp, nz = Math.sin(a) / RZp;
      const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
      const w = Math.sin(a * 7) * 0.35 + Math.sin(a * 3 + 1) * 0.25;
      const cx = x + nx * w, cz = z + nz * w;
      if (prev) along += Math.hypot(cx - prev[0], cz - prev[1]);
      prev = [cx, cz];
      const hw = half * (1 + Math.sin(a * 5 + 2) * 0.1);
      pos.push(cx - nx * hw, 0.022, cz - nz * hw, cx + nx * hw, 0.022, cz + nz * hw);
      uv.push(0, along / 2.5, 1, along / 2.5);
      if (i < N) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    rg.setIndex(idx);
    rg.computeVertexNormals();
    const ringTex = packedSnowTex.clone(); ringTex.repeat.set(1, 1); ringTex.needsUpdate = true;
    const ring = new THREE.Mesh(rg, mat(0xffffff, { map: ringTex, roughness: 0.95, side: THREE.DoubleSide }));
    ring.userData.noInk = true;
    town.add(ring);
  }

  // Houses in rows on either side, fronts facing the middle.
  const spots = [];
  for (const x of [-23, -12, -1, 10]) for (const z of [17, 31]) spots.push([x, z], [x + 1.5, -z]);
  const fridges = []; // openable fridge doors: hinge, spot in front of it (town space), open or not
  const doors = []; // hinged front doors: hinge, its collider, spot (town space), open or not
  const still = []; // finished parts that never move: merged for speed once their outlines are on (bake.js)
  const place = ({ g, wallParts, fridge, frontDoor }, x, z, ry) => {
    still.push({ root: g, keep: [fridge?.hinge, ...(fridge?.carrots || []), frontDoor?.hinge] });
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    town.add(g);
    const co = Math.cos(ry), si = Math.sin(ry);
    if (fridge) fridges.push({ hinge: fridge.hinge, carrots: fridge.carrots || [], x: x + fridge.x * co + fridge.z * si, z: z - fridge.x * si + fridge.z * co, open: false, a: 0 });
    for (const w of wallParts) {
      const c = { x: x + w.x * co + w.z * si, z: z - w.x * si + w.z * co, hw: w.hw, hd: w.hd, ry, top: w.top ?? 20, furn: !!w.furn };
      colliders.push(c);
      if (frontDoor && w === frontDoor.part) {
        // Inside is toward -z in the house's own frame.
        const ix = x - 0.8 * si, iz = z - 0.8 * co;
        doors.push({ hinge: frontDoor.hinge, collider: c, x: c.x, z: c.z, inX: ix + (c.x - x), inZ: iz + (c.z - z), open: false, a: 0 });
      }
    }
  };
  spots.forEach(([x, z], i) => place(makeHouse(i + 3), x, z, (z > 0 ? Math.PI : 0) + Math.sin(i * 2.7) * 0.06));
  // Two long houses closing off the far end of the back rows, facing the same way as the town hall.
  place(makeHouse(27, { W: 11, D: 5.2, H: 3.6 }), 24, 29.5, -Math.PI / 2 + 0.03);
  // The left one (seen from the tunnel) is twice as big, with a living room and two bedrooms.
  place(makeHouse(33, { W: 20, D: 6.5, H: 3.8, rooms: true }), 24.5, -25.5, -Math.PI / 2 - 0.02);
  // By the tunnel exit: the shop on the left (looking out toward the tunnel), a post office on the right.
  place(makeShop(), -31.8, 10.4, Math.PI + 0.03);
  place(makePostOffice(), -31.8, -10.2, -0.03);

  const snowM = mat(0xf4f9fc, { map: packedSnowTex, roughness: 0.98 });
  const innerM = mat(0xf0f6fa, { roughness: 1 });
  // Everything down here is snow: seats, floors, frames, even the clock.
  const wood = mat(0xf4f9fc, { map: packedSnowTex, roughness: 0.98 });
  const darkWood = mat(0xf4f9fc, { map: packedSnowTex, roughness: 1 });

  const seats = []; // bench seats you can sit on (E): centre line along z, facing +x
  // Rows of snow benches with plank seats, wide and low enough for snowmen, facing the stage (+x).
  for (let row = 0; row < 8; row++) {
    const x = -16 + row * 2.6;
    for (const side of [-1, 1]) {
      const zc = side * 5.4, len = 7 - (row % 2) * 0.3;
      const b = new THREE.Group();
      b.position.set(x + Math.sin(row * 3 + side) * 0.05, 0, zc);
      b.rotation.y = Math.sin(row * 1.7 + side) * 0.025;
      town.add(b);
      for (const lz of [-len / 2 + 0.5, 0, len / 2 - 0.5]) {
        const leg = new THREE.Mesh(wobble(new THREE.BoxGeometry(0.7, 0.5, 0.6, 2, 2, 2), 0.03, row + lz), snowM);
        leg.position.set(0, 0.25, lz);
        b.add(leg);
      }
      const seat = new THREE.Mesh(wobble(new THREE.BoxGeometry(0.95, 0.14, len, 2, 1, 10), 0.015, row * 2 + side), wood);
      seat.position.y = 0.57;
      b.add(seat);
      // Low backrest of packed snow so a snowman has something to lean on.
      const back = new THREE.Mesh(wobble(new THREE.BoxGeometry(0.3, 0.6, len, 2, 2, 8), 0.03, row * 5 + side), snowM);
      back.position.set(-0.42, 0.95, 0);
      b.add(back);
      const cap = new THREE.Mesh(wobble(new THREE.CapsuleGeometry(0.17, len - 0.3, 4, 8).rotateX(Math.PI / 2), 0.02, row + side), snowM);
      cap.position.set(-0.42, 1.27, 0); cap.scale.x = 1.1;
      b.add(cap);
      solid(x + 0.05, zc, 0.48, len / 2, 0.64); // seat
      seats.push({ x: x + 0.05, z: zc, half: len / 2 - 0.45, top: 0.64 });
      solid(x - 0.42, zc, 0.17, len / 2, 1.44); // backrest
    }
  }

  // The stage: a snow-block platform with a plank floor, a snowy lip and steps up the front.
  {
    const SX = 12, SW = 8.5, SD = 3.2, SH = 1;
    const st = new THREE.Group();
    st.position.set(SX, 0, 0);
    town.add(st);
    const base = new THREE.Mesh(wobble(new THREE.BoxGeometry(SD * 2, SH, SW * 2, 6, 2, 14), 0.05, 31), snowM);
    base.position.y = SH / 2;
    st.add(base);
    const deck = new THREE.Mesh(wobble(new THREE.BoxGeometry(SD * 2 - 0.3, 0.12, SW * 2 - 0.3, 6, 1, 12), 0.01, 32), wood);
    deck.position.y = SH + 0.04;
    st.add(deck);
    const lip = new THREE.Mesh(wobble(new THREE.CapsuleGeometry(0.2, SW * 2 - 0.2, 4, 10).rotateX(Math.PI / 2), 0.03, 33), snowM);
    lip.position.set(-SD, SH + 0.05, 0); lip.scale.x = 1.3;
    st.add(lip);
    for (let k = 0; k < 2; k++) {
      const step = new THREE.Mesh(wobble(new THREE.BoxGeometry(0.7, SH * (k + 1) / 3, 3.2, 2, 2, 4), 0.03, 34 + k), innerM);
      step.position.set(-SD - 0.35 - (1 - k) * 0.7, SH * (k + 1) / 6, 0);
      st.add(step);
      solid(SX - SD - 0.35 - (1 - k) * 0.7, 0, 0.35, 1.6, SH * (k + 1) / 3);
    }
    // A twig fence of crooked bulb sticks around the back and both sides of the stage (open at the front),
    // joined by two rails of more sticks.
    const cols = [0xff4a3a, 0x3ad06a, 0x3aa8ff, 0xffd23a];
    const FX0 = -SD + 0.35, FX1 = SD - 0.4, FZ = SW - 0.4;
    const posts = [];
    const sideN = 5, backN = 12;
    for (let i = 0; i < sideN; i++) posts.push([FX0 + i * (FX1 - FX0) / sideN, -FZ]);
    for (let i = 0; i < backN; i++) posts.push([FX1, -FZ + i * (FZ * 2) / (backN - 1)]);
    for (let i = sideN - 1; i >= 0; i--) posts.push([FX0 + i * (FX1 - FX0) / sideN, FZ]);
    posts.forEach(([x, z], i) => {
      const s = bulbStick(1.3 + Math.sin(i * 2.3) * 0.3, i + 1, cols[i % 4]);
      s.position.set(x, SH + 0.05, z);
      st.add(s);
    });
    for (let i = 0; i < posts.length - 1; i++) {
      const [x0, z0] = posts[i], [x1, z1] = posts[i + 1];
      for (const [k, y] of [[0, 0.42], [1, 0.88]]) {
        st.add(stickRail(new THREE.Vector3(x0, SH + y + Math.sin(i * 1.7 + k) * 0.03, z0), new THREE.Vector3(x1, SH + y + Math.sin(i * 1.7 + k + 1.3) * 0.03, z1), i * 2 + k + 3));
      }
    }
    // The fence is solid so you can't walk off the stage through it.
    solid(SX + FX1, 0, 0.1, FZ, SH + 1.3);
    for (const sz of [-1, 1]) solid(SX + (FX0 + FX1) / 2, sz * FZ, (FX1 - FX0) / 2, 0.1, SH + 1.3);
    solid(SX, 0, SD, SW, SH + 0.1); // the deck you can walk on
    bandGuitar = addBandGear(st, SH + 0.1, (x, z, hw, hd, t) => solid(SX + x, z, hw, hd, t)).guitar;
  }

  // A garden of snow behind the town hall.
  still.push({ root: addSnowGarden(town, solid), keep: [] });

  // The town hall at the far end: a big two-storey snow hall with pillars, a pediment and a clock.
  {
    const HX = 26, HW = 8, HD = 5, HH = 6.5, RISE = 3;
    const h = new THREE.Group();
    h.position.set(HX, 0, 0);
    town.add(h);
    const wall = (w, hh, d, x, z, s) => {
      const piece = new THREE.Mesh(wobble(new THREE.BoxGeometry(w, hh, d, 4, 6, Math.max(2, Math.round(d))), 0.05, 40 + s), s % 2 ? snowM : innerM);
      piece.position.set(x, hh / 2, z);
      h.add(piece);
      colliders.push({ x: HX + x, z, hw: w / 2, hd: d / 2, ry: 0, top: 20 });
    };
    const door = 4;
    wall(0.4, HH, HW * 2, HD, 0, 1);                  // back
    wall(HD * 2, HH, 0.4, 0, HW, 3);                  // sides
    wall(HD * 2, HH, 0.4, 0, -HW, 5);
    wall(0.4, HH, HW - door / 2, -HD, (HW + door / 2) / 2, 7); // front, open in the middle
    wall(0.4, HH, HW - door / 2, -HD, -(HW + door / 2) / 2, 9);
    // Lintel over the doorway.
    const lintel = new THREE.Mesh(wobble(new THREE.BoxGeometry(0.5, HH - 3.6, door + 0.2, 2, 3, 4), 0.04, 50), snowM);
    lintel.position.set(-HD, 3.6 + (HH - 3.6) / 2, 0);
    h.add(lintel);
    // Floor between storeys, seen through the door, and an interior floor.
    // Raised plank floor at porch height, so the front steps lead straight inside.
    const FL = 0.75;
    const inFloor = new THREE.Mesh(new THREE.PlaneGeometry(HD * 2, HW * 2), mat(0xf4f9fc, { map: packedSnowTex, roughness: 1 }));
    inFloor.rotation.x = -Math.PI / 2; inFloor.position.y = FL + 0.01;
    h.add(inFloor);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(HD * 2, FL, HW * 2), innerM);
    slab.position.y = FL / 2;
    h.add(slab);
    solid(HX, 0, HD, HW, FL);
    // Gabled roof running across the hall, with snow on top.
    const roofM = mat(0xf4f9fc, { map: packedSnowTex, roughness: 0.98 });
    const a = Math.atan2(RISE, HD), slope = Math.hypot(HD, RISE) + 0.6;
    for (const s of [-1, 1]) {
      const rg = new THREE.Group();
      rg.position.set(s * HD / 2, HH + RISE / 2, 0);
      rg.rotation.z = -s * a;
      h.add(rg);
      const slab = new THREE.Mesh(wobble(new THREE.BoxGeometry(slope, 0.25, HW * 2 + 1, 8, 1, 12), 0.03, 52 + s), roofM);
      slab.position.set(s * 0.3, 0.12, 0);
      rg.add(slab);
      const snow = new THREE.Mesh(wobble(new THREE.BoxGeometry(slope - 0.1, 0.25, HW * 2 + 0.8, 8, 1, 12), 0.03, 54 + s), snowM);
      snow.position.set(s * 0.3, 0.36, 0);
      rg.add(snow);
    }
    // Gable ends (front one becomes the pediment with the clock).
    const tri = new THREE.Shape();
    tri.moveTo(-HD, 0); tri.lineTo(HD, 0); tri.lineTo(0.05, RISE); tri.closePath();
    for (const z of [-HW, HW - 0.2]) {
      const gab = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 0.2, bevelEnabled: false }), snowM);
      gab.position.set(0, HH - 0.02, z);
      h.add(gab);
    }
    // Front porch: steps, a row of fat snow pillars and a pediment beam across them.
    for (let k = 0; k < 3; k++) {
      // k = 2 is the porch the pillars stand on; 0 and 1 are the steps up to it.
      const top = 0.25 * (k + 1), x0 = k === 2 ? -HD - 2.9 : -HD - 2.9 - (2 - k) * 0.55, x1 = k === 2 ? -HD : x0 + 0.55;
      const step = new THREE.Mesh(wobble(new THREE.BoxGeometry(x1 - x0, top, HW * 2 - (2 - k) * 0.2, 3, 1, 10), 0.015, 60 + k), innerM);
      step.position.set((x0 + x1) / 2, top / 2, 0);
      h.add(step);
      solid(HX + (x0 + x1) / 2, 0, (x1 - x0) / 2, HW - (2 - k) * 0.1, top);
    }
    const PX = -HD - 2.2;
    for (const z of [-6.5, -3, 3, 6.5]) {
      const pil = new THREE.Mesh(wobble(new THREE.CylinderGeometry(0.45, 0.55, HH, 12, 8), 0.04, z), snowM);
      pil.position.set(PX, HH / 2, z);
      h.add(pil);
      const capT = new THREE.Mesh(wobble(new THREE.BoxGeometry(1.3, 0.3, 1.3, 2, 1, 2), 0.02, z + 1), innerM);
      capT.position.set(PX, HH - 0.15, z);
      h.add(capT);
      colliders.push({ x: HX + PX, z, hw: 0.55, hd: 0.55, ry: 0, top: 20 });
    }
    const beam = new THREE.Mesh(wobble(new THREE.BoxGeometry(2.8, 0.6, HW * 2 - 1, 3, 1, 10), 0.03, 65), snowM);
    beam.position.set(-HD - 1.1, HH + 0.3, 0);
    h.add(beam);
    const ped = new THREE.Shape();
    ped.moveTo(-HW + 0.5, 0); ped.lineTo(HW - 0.5, 0); ped.lineTo(0, 2.4); ped.closePath();
    const pedM = new THREE.Mesh(new THREE.ExtrudeGeometry(ped, { depth: 2.4, bevelEnabled: false }), snowM);
    pedM.rotation.y = -Math.PI / 2;
    pedM.position.set(-HD + 0.1, HH + 0.6, 0);
    h.add(pedM);
    // Clock in the pediment.
    const clockTex = tex(128, 128, (g, w) => {
      g.fillStyle = '#f4f9fc'; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 4, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#9fb6c8'; g.lineWidth = 6; g.stroke();
      g.fillStyle = '#9fb6c8';
      for (let i = 0; i < 12; i++) { const a2 = i / 12 * Math.PI * 2; g.fillRect(w / 2 + Math.cos(a2) * 48 - 3, w / 2 + Math.sin(a2) * 48 - 3, 6, 6); }
      g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2, w / 2); g.lineTo(w / 2, 26); g.stroke();
      g.lineWidth = 7; g.beginPath(); g.moveTo(w / 2, w / 2); g.lineTo(w / 2 + 28, w / 2 + 6); g.stroke();
    });
    const clock = new THREE.Mesh(new THREE.CircleGeometry(0.75, 24), mat(0xffffff, { map: clockTex }));
    clock.rotation.y = -Math.PI / 2;
    clock.position.set(-HD - 2.32, HH + 1.35, 0);
    h.add(clock);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.08, 6, 24), darkWood);
    rim.rotation.y = -Math.PI / 2;
    rim.position.copy(clock.position);
    h.add(rim);
    // Big glowing windows on both floors.
    const glass = mat(0xcfe8f8, { emissive: 0x9fd0ef, emissiveIntensity: 0.35, roughness: 0.2, transparent: true, opacity: 0.85 }); // ice panes
    for (const z of [-5.8, 5.8]) for (const y of [2, 4.8]) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.6), glass);
      pane.rotation.y = -Math.PI / 2;
      pane.position.set(-HD - 0.22, y, z);
      h.add(pane);
      const fr = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.8, 1.6), darkWood);
      fr.position.set(-HD - 0.18, y, z);
      h.add(fr);
    }
    // ---- Inside: benches for the townsfolk, a raised dais with the council table and chairs,
    // a lectern, a notice board and a big snowflake crest on the back wall. All snow. ----
    const piece = (geo, m, x, y, z, amt = 0.02, sd = 0) => {
      const o = new THREE.Mesh(amt ? wobble(geo, amt, 70 + sd) : geo, m);
      o.position.set(x, FL + y, z);
      h.add(o);
      return o;
    };
    const B = (w, hh, d) => new THREE.BoxGeometry(w, hh, d, Math.max(1, Math.round(w * 2)), Math.max(1, Math.round(hh * 2)), Math.max(1, Math.round(d * 2)));
    const block = (x, z, hw, hd, top) => solid(HX + x, z, hw, hd, FL + top);
    // Benches facing the dais, either side of the aisle from the door.
    for (const [ri, bx] of [-3.7, -1.6].entries()) for (const side of [-1, 1]) {
      const zc = side * 4.5, len = 4.4;
      for (const lz of [-len / 2 + 0.4, len / 2 - 0.4]) piece(B(0.6, 0.45, 0.5), snowM, bx, 0.225, zc + lz, 0.02, ri + lz);
      piece(B(0.9, 0.13, len), wood, bx, 0.52, zc, 0.012, ri * 3 + side);
      piece(B(0.25, 0.55, len), snowM, bx - 0.4, 0.86, zc, 0.02, ri * 5 + side);
      block(bx, zc, 0.46, len / 2, 1.14); // too tall to step up onto: bump into it, sit with E
      block(bx - 0.4, zc, 0.13, len / 2, 1.14);
      seats.push({ x: bx, z: zc, half: len / 2 - 0.4, top: FL + 0.59, standTop: FL });
    }
    // The dais.
    const DX0 = 1.4, DX1 = HD - 0.2, DH = 0.35, DZ = 6.2;
    piece(B(DX1 - DX0, DH, DZ * 2), innerM, (DX0 + DX1) / 2, DH / 2, 0, 0.015, 1);
    piece(new THREE.CapsuleGeometry(0.1, DZ * 2 - 0.2, 4, 8).rotateX(Math.PI / 2), snowM, DX0, DH, 0, 0.01, 2);
    block((DX0 + DX1) / 2, 0, (DX1 - DX0) / 2, DZ, DH);
    // Long council table with a front panel.
    const TX = 2.4, TL = 7;
    piece(B(1.1, 0.1, TL), wood, TX, DH + 0.8, 0, 0.01, 3);
    piece(B(0.12, 0.75, TL - 0.2), snowM, TX - 0.45, DH + 0.4, 0, 0.015, 4);
    for (const z of [-TL / 2 + 0.3, TL / 2 - 0.3]) piece(B(0.9, 0.75, 0.2), snowM, TX, DH + 0.4, z, 0.015, 5 + z);
    block(TX, 0, 0.55, TL / 2, DH + 0.85);
    // Snow scrolls and a little bell on the table.
    for (const [z, l] of [[-2.2, 0.5], [-1.6, 0.4], [1.8, 0.55]]) {
      const sc = piece(new THREE.CylinderGeometry(0.06, 0.06, l, 8).rotateX(Math.PI / 2), snowM, TX - 0.1, DH + 0.91, z, 0);
      sc.rotation.y = Math.sin(z * 4) * 0.5;
    }
    piece(new THREE.SphereGeometry(0.12, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), snowM, TX, DH + 0.85, 0.5, 0);
    // Council chairs behind the table, the mayor's in the middle taller and wider.
    for (const z of [-3, -1.5, 0, 1.5, 3]) {
      const big = z === 0, cw = big ? 0.85 : 0.65, back = big ? 1.9 : 1.3;
      piece(B(0.6, 0.48, cw), snowM, 3.5, DH + 0.24, z, 0.015, z + 10);
      piece(B(0.6, 0.08, cw + 0.05), wood, 3.5, DH + 0.5, z, 0.008, z + 11);
      piece(B(0.16, back, cw), snowM, 3.85, DH + 0.48 + back / 2, z, 0.02, z + 12);
      if (big) piece(new THREE.SphereGeometry(0.22, 10, 8), snowM, 3.85, DH + 0.48 + back + 0.15, z, 0.02, 13);
      block(3.62, z, 0.36, cw / 2, DH + 0.48 + back); // solid chair, backrest included
    }
    // Lectern on the floor in front of the dais, angled toward the benches.
    {
      const lg = new THREE.Group();
      lg.position.set(0.6, FL, -5);
      lg.rotation.y = 0.35;
      h.add(lg);
      const lp = (geo, x, y, z) => { const o = new THREE.Mesh(wobble(geo, 0.015, x + y), snowM); o.position.set(x, y, z); lg.add(o); return o; };
      lp(B(0.7, 0.12, 0.7), 0, 0.06, 0);
      lp(new THREE.CylinderGeometry(0.16, 0.22, 1.0, 10, 3), 0, 0.6, 0);
      lp(B(0.55, 0.08, 0.75), 0, 1.15, 0).rotation.z = 0.35;
      block(0.6, -5, 0.38, 0.38, 1.25);
    }
    // Big snowflake crest on the back wall above the chairs, with two long snow banners.
    {
      const cg = new THREE.Group();
      cg.position.set(HD - 0.25, FL + 3.9, 0);
      cg.rotation.y = -Math.PI / 2;
      h.add(cg);
      const disc = new THREE.Mesh(wobble(new THREE.CylinderGeometry(1.15, 1.15, 0.12, 28).rotateX(Math.PI / 2), 0.02, 80), innerM);
      cg.add(disc);
      const flake = mat(0xf4f9fc, { map: packedSnowTex, roughness: 0.98 });
      for (let k = 0; k < 6; k++) {
        const arm = new THREE.Group();
        arm.rotation.z = k * Math.PI / 3;
        cg.add(arm);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.95, 0.1), flake);
        bar.position.set(0, 0.5, 0.1); arm.add(bar);
        for (const [y, l] of [[0.55, 0.3], [0.8, 0.2]]) for (const sd of [-1, 1]) {
          const tw = new THREE.Mesh(new THREE.BoxGeometry(0.07, l, 0.08), flake);
          tw.position.set(sd * l * 0.35, y + l * 0.3, 0.1); tw.rotation.z = -sd * 0.8; arm.add(tw);
        }
      }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.08, 6, 30), snowM);
      ring.position.z = 0.04; cg.add(ring);
      for (const z of [-5.6, 5.6]) {
        piece(new THREE.CylinderGeometry(0.06, 0.06, 1.7, 8).rotateX(Math.PI / 2), snowM, HD - 0.35, 4.9, z, 0);
        const ban = piece(new THREE.PlaneGeometry(1.4, 3.2, 4, 8), mat(0xf4f9fc, { map: packedSnowTex, roughness: 1, side: THREE.DoubleSide }), HD - 0.32, 3.25, z, 0.03, z);
        ban.rotation.y = -Math.PI / 2;
        // Notched bottom edge.
        const tip = piece(new THREE.ConeGeometry(0.7, 0.5, 3), innerM, HD - 0.3, 1.45, z, 0);
        tip.rotation.set(Math.PI, Math.PI / 2, 0); tip.scale.z = 0.1;
      }
    }
    // Notice board on the side wall, with readable notes pinned up.
    {
      const nz = -HW + 0.3, NX = -2.3, NY = 2.55, NW = 4.2, NH = 2.4;
      piece(B(NW, NH, 0.12), innerM, NX, NY, nz, 0.015, 90);
      piece(B(NW + 0.2, 0.14, 0.22), snowM, NX, NY + NH / 2 + 0.02, nz + 0.04, 0.01, 91);
      piece(B(NW + 0.2, 0.1, 0.2), snowM, NX, NY - NH / 2 - 0.02, nz + 0.04, 0.01, 92);
      const note = (lines, opts = {}) => tex(256, 320, (c, w, h) => {
        c.fillStyle = '#fbfdff'; c.fillRect(0, 0, w, h);
        c.strokeStyle = '#d6e2ec'; c.lineWidth = 4; c.strokeRect(2, 2, w - 4, h - 4);
        c.fillStyle = '#5f7b92'; c.textAlign = 'center'; c.textBaseline = 'top';
        let y = 16;
        for (const [text, size, bold] of lines) {
          if (text === '~lines') { // fake newspaper text: rows of grey lines in two columns
            c.fillStyle = '#b4c4d2';
            for (let i = 0; i < size; i++) for (const col of [0, 1]) {
              const x0 = 16 + col * (w / 2 - 6), lw = w / 2 - 26 - ((i * 7 + col * 3) % 5 === 0 ? 30 : 0);
              c.fillRect(x0, y + i * 13, lw, 5);
            }
            y += size * 13 + 6; c.fillStyle = '#5f7b92'; continue;
          }
          if (text === '~sketch') { // a pencil police-sketch of the lost carrot nose
            const cx = w / 2, cy = y + size / 2;
            c.save();
            c.strokeStyle = '#5a6670'; c.lineCap = 'round';
            c.strokeRect(cx - 70, y, 140, size);
            // hatching shadow under the carrot
            c.lineWidth = 1;
            for (let i = 0; i < 14; i++) { c.beginPath(); c.moveTo(cx - 46 + i * 7, cy + 26); c.lineTo(cx - 40 + i * 7, cy + 18); c.stroke(); }
            // carrot outline drawn with a few loose overlapping strokes
            c.lineWidth = 2;
            for (let pass = 0; pass < 2; pass++) {
              const j = pass * 1.5;
              c.beginPath();
              c.moveTo(cx - 40, cy - 14 + j); c.quadraticCurveTo(cx + 10, cy - 12 - j, cx + 52, cy + 2 + j);
              c.quadraticCurveTo(cx + 8, cy + 14 + j, cx - 40, cy + 12 - j);
              c.quadraticCurveTo(cx - 48, cy - j, cx - 40, cy - 14 + j);
              c.stroke();
            }
            // ridges across the carrot
            c.lineWidth = 1.5;
            for (const [rx, rh] of [[-24, 11], [-8, 9], [8, 7], [24, 5], [38, 3]]) {
              c.beginPath(); c.moveTo(cx + rx - 2, cy - rh); c.quadraticCurveTo(cx + rx + 3, cy, cx + rx - 1, cy + rh); c.stroke();
            }
            // stubby leaf tops
            c.lineWidth = 2;
            for (const [a, l] of [[-2.6, 18], [-3.1, 22], [2.7, 17]]) {
              c.beginPath(); c.moveTo(cx - 44, cy); c.quadraticCurveTo(cx - 44 + Math.cos(a) * l * 0.5 - 4, cy + Math.sin(a) * l * 0.6, cx - 44 + Math.cos(a) * l, cy + Math.sin(a) * l); c.stroke();
            }
            c.restore();
            y += size + 10; continue;
          }
          c.font = `${bold ? 'bold ' : ''}${size}px Georgia, serif`;
          // Word-wrap each line to the paper width.
          const words = text.split(' ');
          let cur = '';
          const flush = () => { if (cur) { c.fillText(cur, w / 2, y); y += size * 1.18; cur = ''; } };
          for (const wd of words) {
            const t = cur ? cur + ' ' + wd : wd;
            if (c.measureText(t).width > w - 26) { flush(); cur = wd; } else cur = t;
          }
          flush();
          y += size * 0.35;
        }
        if (opts.flake) { // a little snowflake doodle at the bottom
          c.strokeStyle = '#8aa4b8'; c.lineWidth = 3;
          for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; c.beginPath(); c.moveTo(w / 2 - Math.cos(a) * 16, h - 34 - Math.sin(a) * 16); c.lineTo(w / 2 + Math.cos(a) * 16, h - 34 + Math.sin(a) * 16); c.stroke(); }
        }
      });
      const notes = [
        note([['IS THE WORLD ABOVE EVEN REAL?', 24, true], ['What is really waiting at the top of the tunnel?', 16], ['~lines', 9]]),
        note([['CHRISTMAS EVE', 22, true], ['LIVE ON THE TOWN STAGE', 16], ['THE BIG BULB BAND', 28, true], ['playing all your frosty Christmas favourites under the Big Bulb', 17], ['Benches are free. Bring your own snow.', 16]], { flake: true }),
        note([['TOWN MEETING', 24, true], ['Thursday, in the hall', 17], ['1. The Bulb is flickering again', 16], ['2. Draft coming down the tunnel', 16], ['3. WHO keeps taking snow cones from the shop?', 16], ['~lines', 9]]),
        note([['LOST', 30, true], ['One carrot nose.', 18], ['~sketch', 80], ['Last seen near the post office. Please return to Jebediah.', 15], ['Reward: 3 balls of snow', 18, true]]),
      ];
      notes.forEach((t, k) => {
        const pp = piece(new THREE.PlaneGeometry(0.86, 1.075), mat(0xffffff, { map: t, roughness: 1 }), NX - 1.5 + k * 1.0, NY + Math.sin(k * 2.1) * 0.12, nz + 0.075, 0);
        pp.rotation.z = Math.sin(k * 2.3 + 1) * 0.05;
        pp.userData.noInk = true;
        // A snowball pin at the top of each note.
        piece(new THREE.SphereGeometry(0.045, 8, 6), snowM, pp.position.x, pp.position.y - FL + 0.47, nz + 0.1, 0);
      });
    }
    // A map of the town on the other side wall, opposite the notice board.
    {
      const MW = 3.3, MH = 3.3, MY = 2.6, mz = HW - 0.9;
      piece(B(MW + 0.25, MH + 0.25, 0.12), snowM, 0, MY, mz, 0.015, 95);
      const S = 512 / 104; // pixels per metre; the viewer faces +z, so +x is on the left
      const P = (x, z) => [256 - x * S, 256 - z * S];
      const mapTex = tex(512, 512, (c, w, h) => {
        c.fillStyle = '#f7fbfe'; c.fillRect(0, 0, w, h);
        c.strokeStyle = '#7d97ac'; c.fillStyle = '#7d97ac'; c.lineWidth = 3;
        c.beginPath(); c.ellipse(256, 256, CA * S, CC * S, 0, 0, Math.PI * 2); c.stroke();
        // Paths: the loop and the main road to the tunnel.
        c.strokeStyle = '#c7d6e2'; c.lineWidth = 6; c.setLineDash([10, 6]);
        c.beginPath(); c.ellipse(256, 256, 40 * S, 44 * S, 0, 0, Math.PI * 2); c.stroke();
        c.setLineDash([]); c.lineWidth = 12;
        c.beginPath(); c.moveTo(...P(-CA, 0)); c.lineTo(...P(21, 0)); c.stroke();
        c.lineWidth = 2.5; c.strokeStyle = '#5f7b92'; c.fillStyle = '#5f7b92';
        const box = (x, z, wx, wz) => {
          const [px, py] = P(x, z);
          c.strokeRect(px - wx * S / 2, py - wz * S / 2, wx * S, wz * S);
        };
        spots.forEach(([x, z]) => box(x, z, 5, 4.6));
        box(24, 29.5, 5.2, 11); box(22.5, -25.5, 8, 20);
        box(-31.8, 10.4, 6, 5); box(-31.8, -10.2, 6, 5);
        box(HX, 0, HD * 2, HW * 2);
        box(12, 0, 6.4, 17);
        for (let row = 0; row < 8; row++) for (const side of [-1, 1]) {
          const [px, py] = P(-16 + row * 2.6, side * 5.4);
          c.fillRect(px - 2, py - 3.5 * S, 4, 7 * S);
        }
        // A you-are-here star.
        const [yx, yy] = P(HX, HW - 2);
        c.fillStyle = '#c04a3a';
        c.beginPath();
        for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? 4 : 9; c.lineTo(yx + Math.cos(a) * rr, yy + Math.sin(a) * rr); }
        c.fill();
      });
      const mp = piece(new THREE.PlaneGeometry(MW, MH), mat(0xffffff, { map: mapTex, roughness: 1 }), 0, MY, mz - 0.16, 0);
      mp.rotation.y = Math.PI;
      mp.userData.noInk = true;
    }
    // Snow planters with round snow shrubs in the front corners.
    for (const z of [-HW + 0.8, HW - 0.8]) {
      piece(new THREE.CylinderGeometry(0.4, 0.3, 0.6, 12, 2), snowM, -HD + 0.8, 0.3, z, 0.015, z);
      piece(new THREE.SphereGeometry(0.5, 12, 9), snowM, -HD + 0.8, 0.95, z, 0.05, z + 1);
      block(-HD + 0.8, z, 0.42, 0.42, 1.4);
    }
  }

  // One oversized-but-recognisably-individual C9 Christmas bulb snagged crookedly in the roof.
  // It is the only light the town has.
  const roof = ceilY - floorY;
  // Off-centre, big, and dangling a few metres down on its own cord from where it snagged.
  const BX = 1.2, BZ = -0.8, BS = 2.35, CORD = 3.6;
  const roofHere = roof * Math.sqrt(Math.max(0.2, 1 - (BX / CA) ** 2 - (BZ / CC) ** 2)) - 0.4;
  const bulbLen = 2.8, bulbTop = roofHere - CORD;
  const pivot = new THREE.Group(); // swings from the snag point in the roof
  pivot.position.set(BX, roofHere, BZ);
  pivot.rotation.set(-0.06, 0.2, 0.09);
  town.add(pivot);
  const bulb = new THREE.Group();
  bulb.position.y = -CORD;
  bulb.scale.set(BS * 1.04, BS, BS * 0.97); // slightly squashed, hand-made
  bulb.rotation.set(0.05, 0, -0.07);
  pivot.add(bulb);
  // C9-style teardrop glass: wide near the socket, tapering to a soft point at the bottom.
  const prof = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 28; // 0 tip .. 1 neck
    let rr;
    if (t < 0.68) rr = 0.72 * Math.pow(Math.sin((t / 0.68) * Math.PI / 2), 0.8);
    else rr = 0.72 - (0.72 - 0.38) * Math.pow((t - 0.68) / 0.32, 1.5);
    prof.push(new THREE.Vector2(Math.max(0.02, rr), -bulbLen + t * bulbLen));
  }
  const glassTex = tex(64, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#d8f4ff'); gr.addColorStop(0.5, '#6cc8ff'); gr.addColorStop(1, '#2e86d8');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // Faceted ridges like a real painted bulb.
    for (let x = 0; x < w; x += 8) { g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x, 0, 2, h); }
    for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(20,60,120,0.15)'; g.fillRect(Math.random() * w, Math.random() * h, 3, 1); }
  });
  const glassM = new THREE.MeshStandardMaterial({ map: glassTex, color: 0xffffff, transparent: true, opacity: 0.82,
    roughness: 0.25, emissive: 0x3aa8ff, emissiveIntensity: 1.6, emissiveMap: glassTex, side: THREE.DoubleSide, depthWrite: false });
  const glassMesh = new THREE.Mesh(wobble(new THREE.LatheGeometry(prof, 20), 0.09, 7), glassM);
  bulb.add(glassMesh);
  // Glowing filament inside: a squiggle on two wire posts.
  const fil = mat(0xffffff, { emissive: 0xe6fbff, emissiveIntensity: 3 });
  const filPts = [];
  for (let i = 0; i <= 30; i++) {
    const u = i / 30;
    filPts.push(new THREE.Vector3(-0.2 + u * 0.4, -1.25 + Math.sin(u * Math.PI) * -0.12, Math.sin(u * Math.PI * 6) * 0.06));
  }
  const filament = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(filPts), 40, 0.025, 5), fil);
  filament.userData.noInk = true;
  bulb.add(filament);
  const postM = mat(0x9aa3ad, { metalness: 0.7, roughness: 0.3 });
  for (const x of [-0.2, 0.2]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.05, 6), postM);
    post.position.set(x, -0.72, 0);
    post.userData.noInk = true;
    bulb.add(post);
  }
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 8), new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.28, depthWrite: false }));
  halo.position.y = -1.3; halo.scale.set(1.2, 1, 0.9);
  halo.userData.noInk = true;
  bulb.add(halo);
  // Green plastic socket with ribbed grip, plunged into the roof.
  const sockTex = tex(128, 64, (g, w, h) => {
    g.fillStyle = '#1f6b34'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) { g.fillStyle = '#16502a'; g.fillRect(x, 0, 3, h); }
    for (let i = 0; i < 80; i++) { g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  });
  const sockM = mat(0xffffff, { map: sockTex, roughness: 0.6 });
  const socket = new THREE.Mesh(wobble(new THREE.CylinderGeometry(0.55, 0.42, 0.9, 14, 3), 0.035, 3), sockM);
  socket.position.y = 0.42;
  bulb.add(socket);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.07, 7, 18), sockM);
  lip.rotation.x = Math.PI / 2; lip.position.y = -0.02;
  lip.userData.noInk = true;
  bulb.add(lip);
  // Twisted green wire disappearing up into the rock.
  const wireM = mat(0x1d5e2f, { roughness: 0.5 });
  for (const ph of [0, Math.PI]) {
    const pts = [];
    // The cord runs up from the socket into the rock, kinked and drooping a bit.
    // Ends just past the snag point inside the roof rock, so it never pokes up through the surface above.
    const cordLen = (CORD + 0.5) / BS - 0.85;
    for (let i = 0; i <= 40; i++) {
      const u = i / 40, y = 0.85 + u * cordLen, bend = Math.sin(u * Math.PI) * 0.22;
      pts.push(new THREE.Vector3(Math.cos(u * 30 + ph) * 0.075 + bend, y, Math.sin(u * 30 + ph) * 0.075 + bend * 0.5));
    }
    const wire = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.055, 6), wireM);
    wire.userData.noInk = true;
    bulb.add(wire);
  }
  // Light pours down from the bulb.
  const tipY = bulbTop - bulbLen * BS * 0.58;
  const light = new PointLight(0x9fdcff, 130, 120, 1.35);
  light.position.set(BX, tipY, BZ);
  town.add(light);
  const spot = new SpotLight(0xcfeeff, 60, 80, 1.1, 0.72, 1.7);
  spot.position.set(BX, tipY, BZ);
  spot.target.position.set(BX - 3, 0, BZ + 2);
  town.add(spot, spot.target);

  let t = 0, nextFlicker = 3 + Math.random() * 4, flickerLeft = 0;
  const wires = bulb.children.filter((c) => c.material === wireM);
  // Everything the bulb cutscene needs; while ctl.off is set the normal flicker leaves the bulb alone.
  const bulbParts = { town, pivot, bulb, glass: glassMesh, glassM, fil, filament, halo, light, spot, wires, ctl: { off: false },
    pivotRot: pivot.rotation.clone(), bulbPos: bulb.position.clone(), bulbRot: bulb.rotation.clone(), bulbScale: bulb.scale.clone(),
    lightPos: light.position.clone(), lightColor: light.color.clone(), center: new THREE.Vector3(BX, 0, BZ) };
  return {
    bulb: bulbParts,
    still,
    guitar: bandGuitar,
    colliders,
    seats,
    fridges,
    doors,
    update(dt) {
      t += dt;
      for (const d of doors) {
        d.a += ((d.open ? 1 : 0) - d.a) * Math.min(1, dt * 5);
        d.hinge.rotation.y = 1.7 * d.a;
      }
      for (const f of fridges) {
        f.a += ((f.open ? 1 : 0) - f.a) * Math.min(1, dt * 6);
        f.hinge.rotation.y = -1.9 * f.a;
      }
      if (bulbParts.ctl.off) return;
      if (t >= nextFlicker) {
        flickerLeft = 0.32 + Math.random() * 0.28;
        nextFlicker = t + 5 + Math.random() * 8;
      }
      if (flickerLeft > 0) flickerLeft -= dt;
      const hum = Math.sin(t * 2.1) * 0.055 + Math.sin(t * 17) * 0.025 + Math.max(0, Math.sin(t * 0.73)) * 0.025;
      const flicker = flickerLeft > 0
        ? (Math.sin(flickerLeft * 93) > 0.15 ? 0.12 : 0.58 + Math.random() * 0.2)
        : 1;
      light.intensity = 130 * (1 + hum) * flicker;
      spot.intensity = 60 * flicker;
      glassM.emissiveIntensity = 1.6 * (1 + hum) * flicker;
      fil.emissiveIntensity = 3 * flicker;
      halo.material.opacity = 0.28 * flicker;
      pivot.rotation.x = -0.06 + Math.sin(t * 0.4) * 0.03; // faint, uneven sway on its cord
      pivot.rotation.z = 0.09 + Math.sin(t * 0.27 + 1) * 0.02;
    },
  };
}
