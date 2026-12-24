import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wobble, tex } from './townkit.js';
import { bake } from './bake.js';
import { audioCtx } from './sound.js';
import { addYardLeaf, yardDoor } from './yarddoor.js';
import { createFactory, FACTORY, inked } from './factory.js';

// The castle from drawings, far out in the north-east of the globe:
// a tall round tower on the left, a shorter one on the right, the main hall between them with a
// pointed roof, blue roofs, little round windows and an arched wooden door. Merged into a few meshes.

export const CASTLE_POS = { x: 47, z: -47 }; // front; the deep rear towers sit almost against the north-east glass

const stoneTex = tex(256, 256, (g, w, h) => {
  g.fillStyle = '#7c818b'; g.fillRect(0, 0, w, h);
  const rows = 8, bh = h / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 24;
    for (let x = -off; x < w; x += 48) {
      const v = 118 + Math.random() * 34 | 0;
      g.fillStyle = `rgb(${v},${v + 4},${v + 12})`;
      g.fillRect(x + 2, r * bh + 2, 44, bh - 4);
    }
  }
  g.strokeStyle = '#4b505a'; g.lineWidth = 2;
  for (let r = 0; r <= rows; r++) { g.beginPath(); g.moveTo(0, r * bh); g.lineTo(w, r * bh); g.stroke(); }
}, [3, 3]);
const roofTex = tex(128, 128, (g, w, h) => {
  g.fillStyle = '#7a1519'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#3a080b'; g.lineWidth = 3;
  for (let y = 0; y < h; y += 16) for (let x = (y / 16 % 2) * 8; x < w; x += 16) {
    g.beginPath(); g.arc(x + 8, y, 8, 0, Math.PI); g.stroke(); // scalloped shingles
  }
}, [4, 2]);
// Red and white candy-cane stripes (diagonal, so they spiral round a pole).
const candyTex = tex(64, 64, (g, w, h) => {
  g.fillStyle = '#fbf7f0'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#c8202a';
  for (let k = -2; k < 4; k++) { g.beginPath(); g.moveTo(k * 32, 0); g.lineTo(k * 32 + 14, 0); g.lineTo(k * 32 + 14 + 64, h); g.lineTo(k * 32 + 64, h); g.fill(); }
}, [1, 1]);
// Candy-cane UVs: u runs round the stick, v along its length (one stripe turn per PITCH metres),
// so the straight posts and the curved hooks all spiral at exactly the same spacing.
const PITCH = 0.9;
function candyPole(r, h) {
  const g = new THREE.CylinderGeometry(r, r, h, 12, 8), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, (p.getY(i) + h / 2) / PITCH);
  return g;
}
// A whole candy cane as one bent tube (straight stick, then the hook curling toward `dir`), so the
// stripes spiral on unbroken from the bottom right round the crook.
function candyCane(r, h, R, dir) {
  const L = h + Math.PI * R;
  const curve = new THREE.Curve();
  curve.getPoint = (t, out = new THREE.Vector3()) => {
    const s = t * L;
    if (s <= h) return out.set(0, s, 0);
    const a = (s - h) / R;
    return out.set(dir * (R - R * Math.cos(a)), h + R * Math.sin(a), 0);
  };
  const g = new THREE.TubeGeometry(curve, 40, r, 12, false), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, v, u * L / PITCH); }
  // A rounded tip closing the hook's open end.
  const tip = new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  tip.rotateX(Math.PI).translate(dir * 2 * R, h, 0); // the hook ends pointing down
  const merged = mergeGeometries([g.toNonIndexed(), tip.toNonIndexed()]);
  return merged || g;
}
const signTex = tex(256, 160, (g, w, h) => {
  g.fillStyle = '#f4ead2'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#7a1418'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = '#b8262c'; g.font = 'bold 50px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText("SANTA'S", w / 2, h * 0.32 + 3, w - 30);
  g.fillText('WORKSHOP', w / 2, h * 0.68 + 1, w - 30);
});
// The arched doorway: half width (= arch radius) and the height where the arch starts.
const DHW = 1.2, DSPRING = 2.6;
const archShape = (hw = DHW, spring = DSPRING) => {
  const sh = new THREE.Shape();
  sh.moveTo(-hw, 0); sh.lineTo(-hw, spring); sh.absarc(0, spring, hw, Math.PI, 0, true); sh.lineTo(hw, 0); sh.closePath();
  return sh;
};
// A wall slab (x from -hw to hw, height h) with the arched doorway cut through it, extruded `depth` along +z.
export function wallWithDoor(hw, h, depth, uScale = 1, vScale = 1, grow = 0) {
  // grow > 0 makes an ink shell: outer edges pushed out, the doorway pulled in by the same amount.
  const sh = new THREE.Shape(), dw = DHW - grow;
  hw += grow; h += grow;
  sh.moveTo(-hw, 0); sh.lineTo(-dw, 0); sh.lineTo(-dw, DSPRING); sh.absarc(0, DSPRING, dw, Math.PI, 0, true);
  sh.lineTo(dw, 0); sh.lineTo(hw, 0); sh.lineTo(hw, h); sh.lineTo(-hw, h); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 12 });
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uScale, uv.getY(i) * vScale);
  return g;
}
const woodTex = tex(64, 128, (g, w, h) => {
  g.fillStyle = '#7a5236'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#4e321f'; g.lineWidth = 3;
  for (let x = 0; x <= w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
});

export function createCastle(scene, heightAt) {
  const root = new THREE.Group();
  root.userData.castleExterior = true;
  const ry = Math.atan2(-CASTLE_POS.x, -CASTLE_POS.z); // front faces the middle of the globe
  root.position.set(CASTLE_POS.x, heightAt(CASTLE_POS.x, CASTLE_POS.z) - 0.2, CASTLE_POS.z);
  root.rotation.y = ry;
  scene.add(root);

  const mats = {
    stone: new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.95 }),
    roof: new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.7 }),
    wood: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.9 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1c2233, roughness: 0.5 }),
    void: new THREE.MeshBasicMaterial({ color: 0x000000 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xf2c443, metalness: 0.5, roughness: 0.35 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x9aa1ab, roughness: 0.9 }),
    snow: new THREE.MeshStandardMaterial({ color: 0xf6f9ff, roughness: 0.9 }),
    brick: new THREE.MeshStandardMaterial({ color: 0x9c3b2c, roughness: 0.9 }),
    candy: new THREE.MeshStandardMaterial({ map: candyTex, roughness: 0.35 }),
    pine: new THREE.MeshStandardMaterial({ color: 0x2c6a3c, roughness: 0.85 }),
    red: new THREE.MeshStandardMaterial({ color: 0xc8202a, roughness: 0.45 }),
    sign: new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.8 }),
    bulbR: new THREE.MeshStandardMaterial({ color: 0xff4a4a, emissive: 0xff2020, emissiveIntensity: 1.2 }),
    bulbG: new THREE.MeshStandardMaterial({ color: 0x5cff7a, emissive: 0x20d040, emissiveIntensity: 1.2 }),
    bulbY: new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffc020, emissiveIntensity: 1.2 }),
    bulbB: new THREE.MeshStandardMaterial({ color: 0x66a8ff, emissive: 0x2070ff, emissiveIntensity: 1.2 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xffd98a, emissive: 0xffb84a, emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.1 }),
  };
  const groups = Object.fromEntries([...Object.keys(mats), 'ink'].map((k) => [k, []]));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  function add(kind, geo, [x, y, z], rot = [0, 0, 0], ink = 1.03, wob = 0.05, seed = 1) {
    geo = wobble(geo, wob, seed);
    if (geo.index) geo = geo.toNonIndexed();
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(...rot)), one);
    groups[kind].push(geo.clone().applyMatrix4(m4));
    if (ink) {
      const o = geo.clone(); o.scale(ink, ink, ink);
      o.applyMatrix4(m4);
      groups.ink.push(o);
    }
  }

  // Front: tall round tower on the left, shorter one on the right, the hall between (like the drawing).
  // Behind it the castle goes back a long way: curtain walls with battlements round a courtyard,
  // two back towers and a back wall, so it has real depth from every side.
  const HW = 9, HD = 8, HH = 7, HZ = 0;          // hall, front face at z = HZ + HD/2
  const BACK = -20;                              // back wall line
  const boxes = [];                              // collision boxes [x0, x1, z0, z1]
  const solidBox = (w, h, d, x, y, z, seed, kind = 'stone') => {
    add(kind, new THREE.BoxGeometry(w, h, d, Math.ceil(w), Math.ceil(h), Math.ceil(d)), [x, y, z], undefined, 1 + 0.12 / Math.max(w, d), 0.06, seed);
    boxes.push([x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + h / 2 + 1]);
  };
  // Battlements: a row of merlons along a wall top from (x0,z0) to (x1,z1).
  const battlements = (x0, z0, x1, z1, y, th, seed) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(len / 1.2), ry = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2;
    const ux = (x1 - x0) / len, uz = (z1 - z0) / len, nx = uz, nz = -ux; // along the wall, and across it
    // A parapet that juts out past both faces of the wall, carried on a row of stepped stone corbels.
    const OUT = 0.4, PW = th + OUT * 2, segN = Math.max(1, Math.round(len / 1.5)), segL = len / segN;
    for (let k = 0; k < segN; k++) {
      const d = (k + 0.5) * segL;
      add('stone', new THREE.BoxGeometry(segL + 0.02, 0.55, PW), [x0 + ux * d, y - 0.12, z0 + uz * d], [0, ry, 0], 1.04, 0.025, seed + 50 + k);
    }
    for (let d = 0.6; d < len - 0.3; d += 1.2) for (const sd of [-1, 1]) {
      const cx = x0 + ux * d, cz = z0 + uz * d;
      add('stone', new THREE.BoxGeometry(0.42, 0.32, OUT * 0.75), [cx + nx * sd * (th / 2 + OUT * 0.37), y - 0.55, cz + nz * sd * (th / 2 + OUT * 0.37)], [0, ry, 0], 1.08, 0.015, seed + 90 + d * 3);
      add('stone', new THREE.BoxGeometry(0.34, 0.3, OUT * 0.4), [cx + nx * sd * (th / 2 + OUT * 0.2), y - 0.86, cz + nz * sd * (th / 2 + OUT * 0.2)], [0, ry, 0], 1.08, 0.015, seed + 91 + d * 3);
    }
    // Merlons stand along both outer edges of the parapet, overhanging the wall like a real castle's.
    for (let i = 0; i <= n; i += 2) {
      const t = (i + 0.5) / (n + 1), mx = x0 + (x1 - x0) * t, mz = z0 + (z1 - z0) * t;
      for (const sd of [-1, 1])
        add('stone', new THREE.BoxGeometry(0.7, 0.8, 0.45), [mx + nx * sd * (PW / 2 - 0.22), y + 0.55, mz + nz * sd * (PW / 2 - 0.22)], [0, ry, 0], 1.06, 0.03, seed + i + (sd > 0 ? 0 : 300));
    }
  };

  // Window: arched recess with a stone frame, a sill, glowing panes split by a cross of dark bars.
  const frameMat = 'trim';
  const windowAt = (w, h, x, y, z, rot, seed) => {
    const c = Math.cos(rot), sn = Math.sin(rot);
    const at = (dx, dy, dz) => [x + dx * c + dz * sn, y + dy, z - dx * sn + dz * c];
    const arch = (hw, hh) => {
      const sh = new THREE.Shape();
      sh.moveTo(-hw, 0); sh.lineTo(-hw, hh - hw); sh.absarc(0, hh - hw, hw, Math.PI, 0, true); sh.lineTo(hw, 0); sh.closePath();
      return sh;
    };
    // dark recess behind the glass
    add('dark', new THREE.ShapeGeometry(arch(w / 2, h), 8), at(0, 0, 0.02), [0, rot, 0], 0, 0, seed);
    add('glass', new THREE.ShapeGeometry(arch(w / 2 - 0.04, h - 0.04), 8), at(0, 0.02, 0.06), [0, rot, 0], 0, 0, seed);
    const frame = arch(w / 2 + 0.2, h + 0.2);
    frame.holes.push(new THREE.Path(arch(w / 2, h).getPoints(10).reverse()));
    const fg = new THREE.ExtrudeGeometry(frame, { depth: 0.3, bevelEnabled: false, curveSegments: 8 });
    add(frameMat, fg, at(0, -0.1, -0.05), [0, rot, 0], 1.05, 0.01, seed + 1);
    add(frameMat, new THREE.BoxGeometry(w + 0.6, 0.16, 0.45), at(0, -0.15, 0.2), [0, rot, 0], 1.06, 0, seed + 2);
    add('wood', new THREE.BoxGeometry(0.07, h - 0.1, 0.06), at(0, (h - 0.1) / 2, 0.1), [0, rot, 0], 0, 0, seed + 3);
    add('wood', new THREE.BoxGeometry(w - 0.05, 0.07, 0.06), at(0, (h - w / 2) * 0.62, 0.1), [0, rot, 0], 0, 0, seed + 4);
  };

  // Main hall with its pointed roof.  Its visible shell is continuous, but collision is
  // four proper walls with a single gap at the front door instead of one solid block.
  // The front wall is a thick slab with a real arched passage through it, so the doors have somewhere to open into.
  const REC = 1.6;
  add('stone', new THREE.BoxGeometry(HW, HH, HD - REC, 9, 7, 8), [0, HH / 2, HZ - REC / 2], undefined, 1.02, 0.06, 1);
  add('stone', wallWithDoor(HW / 2, HH, REC, 1 / HW, 1 / HH), [0, 0, HZ + HD / 2 - REC], undefined, 0, 0.015, 7);
  add('ink', wallWithDoor(HW / 2, HH, REC + 0.16, 1, 1, 0.08), [0, 0, HZ + HD / 2 - REC - 0.08], undefined, 0, 0.015, 7);
  add('dark', new THREE.ShapeGeometry(archShape(), 10), [0, 0, HZ + HD / 2 - REC + 0.03], undefined, 0, 0, 8);
  const doorHalf = 1.18;
  boxes.push([-HW / 2, HW / 2, HZ - HD / 2 - 0.35, HZ - HD / 2 + 0.35]);
  boxes.push([-HW / 2 - 0.35, -HW / 2 + 0.35, HZ - HD / 2, HZ + HD / 2]);
  boxes.push([HW / 2 - 0.35, HW / 2 + 0.35, HZ - HD / 2, HZ + HD / 2]);
  boxes.push([-HW / 2, -doorHalf, HZ + HD / 2 - REC, HZ + HD / 2 + 0.35]);
  boxes.push([doorHalf, HW / 2, HZ + HD / 2 - REC, HZ + HD / 2 + 0.35]);
  boxes.push([-doorHalf, doorHalf, HZ + HD / 2 - REC - 0.3, HZ + HD / 2 - REC + 0.1]);
  const gable = new THREE.CylinderGeometry(1, 1, HD + 0.6, 3, 1);
  gable.scale(HW / 1.732 * 1.06, 1, 3.2 / 1.5);
  add('roof', gable, [0, HH + 1.06, HZ], [-Math.PI / 2, 0, 0], 1.02, 0.04, 2);
  // Arched double doors (separate, hinged meshes) set into a stone arch.
  const FZ = HZ + HD / 2;
  const doorArch = new THREE.Shape();
  doorArch.moveTo(-1.6, 0); doorArch.lineTo(-1.6, 2.6); doorArch.absarc(0, 2.6, 1.6, Math.PI, 0, true); doorArch.lineTo(1.6, 0); doorArch.lineTo(1.2, 0);
  doorArch.lineTo(1.2, 2.6); doorArch.absarc(0, 2.6, 1.2, 0, Math.PI, false); doorArch.lineTo(-1.2, 0); doorArch.closePath();
  add('trim', new THREE.ExtrudeGeometry(doorArch, { depth: 0.35, bevelEnabled: false, curveSegments: 10 }), [0, 0, FZ - 0.1], undefined, 1.03, 0.01, 6);
  // Hall windows: two beside the door, one big one up high (the round one in the drawing).
  windowAt(1.0, 1.7, -2.9, 2.2, FZ, 0, 20);
  windowAt(1.0, 1.7, 2.9, 2.2, FZ, 0, 22);
  windowAt(1.3, 1.9, 0, 4.4, FZ, 0, 24);
  for (const s of [-1, 1]) windowAt(1.0, 1.7, s * (HW / 2), 3.6, HZ - 1.5, s * Math.PI / 2, 26 + s);

  // Towers: front two from the drawing, two more at the back corners.
  const towers = [
    { x: -HW / 2 - 1.6, z: HZ + 1, r: 2.6, h: 27, roof: 10 },
    { x: HW / 2 + 1.3, z: HZ + 1, r: 2.1, h: 20, roof: 8.5 },
    { x: -HW / 2 - 1.6, z: BACK, r: 2.2, h: 22, roof: 9 },
    { x: HW / 2 + 1.3, z: BACK, r: 2.2, h: 22, roof: 9 },
  ];
  towers.forEach((t, i) => {
    add('stone', new THREE.CylinderGeometry(t.r * 0.93, t.r, t.h, 16, Math.ceil(t.h)), [t.x, t.h / 2, t.z], undefined, 1.02, 0.12, 10 + i);
    add('stone', new THREE.CylinderGeometry(t.r + 0.35, t.r + 0.35, 0.7, 16, 1), [t.x, t.h - 0.35, t.z], undefined, 1.03, 0.04, 40 + i);
    add('roof', new THREE.ConeGeometry(t.r + 0.7, t.roof, 16, 3), [t.x, t.h + t.roof / 2, t.z], undefined, 1.03, 0.08, 50 + i);
    // A black iron spike on the tip, and a ring of iron spikes jutting up round the rim.
    add('dark', new THREE.ConeGeometry(0.16, 2.2, 6), [t.x, t.h + t.roof + 0.9, t.z], undefined, 1.1, 0, 60 + i);
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * Math.PI * 2, rr = t.r + 0.3;
      add('dark', new THREE.ConeGeometry(0.11, 0.9, 5), [t.x + Math.sin(a) * rr, t.h + 0.4, t.z + Math.cos(a) * rr], [Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.25], 1.1, 0, 600 + i * 10 + k);
    }
    // Snow piled on the roof tip and along the rim.
    const f = 0.38, R = t.r + 0.7;
    add('snow', new THREE.ConeGeometry(R * f * 1.2, t.roof * f * 1.08, 16, 1), [t.x, t.h + t.roof * (1 - f / 2) + 0.06, t.z], undefined, 1.03, 0, 65 + i);
    add('snow', new THREE.CylinderGeometry(t.r + 0.95, t.r + 0.95, 0.16, 16, 1), [t.x, t.h - 0.02, t.z], undefined, 1.03, 0, 68 + i);
    // Windows stacked up the tower, turned to face out in different directions.
    const faces = i < 2 ? [0, i ? 1.1 : -1.1] : [Math.PI, i === 2 ? -1.8 : 1.8];
    let y = 3;
    for (const [k, a] of [faces[0], faces[1], faces[0], faces[1], faces[0], faces[1]].entries()) {
      if (y > t.h - 2.5) break;
      const rr = t.r * (1 - 0.07 * (y / t.h)) + 0.02;
      windowAt(0.8, 1.4, t.x + Math.sin(a) * rr, y, t.z + Math.cos(a) * rr, a, 70 + i * 10 + k * 3);
      y += 3.6;
    }
  });

  // Curtain walls with a walkway top and battlements, running back to the rear towers.
  const WT = 1.4, WH = 9;
  const sideX = [-HW / 2 - 1.6, HW / 2 + 1.3];
  // Short shoulders join the hall to both curtain walls behind the front towers.
  // Without these pieces the models only appeared to touch from the front and left
  // narrow diagonal cracks into the courtyard.
  solidBox(1.7, WH, 4.2, -HW / 2 - 0.8, WH / 2, HZ - HD / 2 + 2.1, 96);
  solidBox(1.4, WH, 4.2, HW / 2 + 0.65, WH / 2, HZ - HD / 2 + 2.1, 97);
  for (const [j, x] of sideX.entries()) {
    const z0 = HZ - HD / 2, len = z0 - BACK;
    solidBox(WT, WH, len, x, WH / 2, BACK + len / 2, 100 + j);
    battlements(x, BACK + 2, x, z0, WH, WT * 0.9, 110 + j * 20);
    for (let k = 0; k < 3; k++) windowAt(0.7, 1.2, x + (j ? 1 : -1) * WT / 2, 2.6, BACK + 4 + k * 4.5, (j ? 1 : -1) * Math.PI / 2, 150 + j * 10 + k * 3);
  }
  const bw = sideX[1] - sideX[0];
  solidBox(bw, WH, WT, (sideX[0] + sideX[1]) / 2, WH / 2, BACK, 120);
  battlements(sideX[0] + 2, BACK, sideX[1] - 2, BACK, WH, WT * 0.9, 130);
  for (let k = 0; k < 2; k++) windowAt(0.8, 1.4, -2.5 + k * 5, 3, BACK - WT / 2, Math.PI, 180 + k * 3);

  // Santa's private backyard sits behind the rear wall. From the normal world it can be seen,
  // but the tall fence and castle wall make it reachable only through the living-quarters door.
  // The backyard door: an arched plank door with iron straps and studs, a carved stone arch with a keystone,
  // a ring knocker, a stone step and a lantern either side, matching the castle's front door.
  {
    const WZ = BACK - WT / 2, bk = [0, Math.PI, 0];
    const at = (x, y, d) => [-x, y, WZ - d];          // x across the door (mirrored by the turn), d out from the wall
    const archP = (hw, top) => { const sh = new THREE.Shape(); sh.moveTo(-hw, 0); sh.lineTo(-hw, top - hw); sh.absarc(0, top - hw, hw, Math.PI, 0, true); sh.lineTo(hw, 0); sh.closePath(); return sh; };
    add('void', new THREE.ShapeGeometry(archP(1.3, 3.9), 12), at(0, 0, 0.12), bk, 0, 0, 181); // pure black, clear of the wobbly wall face
    // The door leaf itself swings on its hinge (E opens and shuts it); see yarddoor.js.
    addYardLeaf(root, { w: 2.44, top: 3.82, arch: true }, new THREE.Vector3(1.22, 0, WZ - 0.1), Math.PI, -1);
    // Stone arch surround with a keystone, and a step.
    const frame = archP(1.6, 4.25); frame.holes.push(new THREE.Path(archP(1.25, 3.88).getPoints(12).reverse()));
    add('trim', new THREE.ExtrudeGeometry(frame, { depth: 0.32, bevelEnabled: false, curveSegments: 12 }), at(0, 0, 0), bk, 1.03, 0.01, 199);
    add('trim', new THREE.BoxGeometry(0.5, 0.6, 0.42), at(0, 4.05, 0.2), [0, Math.PI, 0], 1.05, 0.01, 200);
    add('trim', new THREE.BoxGeometry(3.6, 0.2, 0.9), at(0, 0.1, 0.45), bk, 1.03, 0.01, 201);
    // Wrought-iron wall lanterns either side.
    for (const s of [-1, 1]) {
      const lx = s * 1.9;
      add('dark', new THREE.BoxGeometry(0.08, 0.08, 0.45), at(lx, 2.2, 0.22), bk, 1.06, 0, 202);
      add('dark', new THREE.ConeGeometry(0.24, 0.25, 4).rotateY(Math.PI / 4), at(lx, 2.15, 0.45), undefined, 1.06, 0, 203);
      add('glass', new THREE.BoxGeometry(0.26, 0.38, 0.26), at(lx, 1.83, 0.45), undefined, 1.05, 0, 204);
      add('dark', new THREE.BoxGeometry(0.32, 0.05, 0.32), at(lx, 1.62, 0.45), undefined, 1.06, 0, 205);
    }
    // A small wreath over the door.
    add('pine', new THREE.TorusGeometry(0.32, 0.11, 6, 14), at(0, 4.65, 0.12), bk, 1.06, 0.03, 206);
    add('red', new THREE.BoxGeometry(0.2, 0.14, 0.06), at(0, 4.36, 0.25), bk, 1.08, 0, 207);
  }
  const yardCZ = BACK - 10.5;
  add('snow', new THREE.BoxGeometry(31, 0.16, 19), [0, 0.02, yardCZ], undefined, 0, 0.03, 184);
  add('trim', new THREE.CylinderGeometry(8.2, 8.5, 0.3, 48), [0, 0.18, BACK - 11], undefined, 1.01, 0, 185);
  add('snow', new THREE.CylinderGeometry(7.8, 7.8, 0.08, 48), [0, 0.38, BACK - 11], undefined, 0, 0, 186);
  // Tall black iron fencing: narrow bars leave the whole outside world visible.
  const yardFence = (x0, z0, x1, z1, seed) => {
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), n = Math.ceil(len / 1.05);
    const ryFence = Math.atan2(dx, dz);
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x0 + dx * t, z = z0 + dz * t;
      add('dark', new THREE.CylinderGeometry(0.075, 0.09, 5.8, 8), [x, 2.9, z], undefined, 1.025, 0, seed + i);
      add('dark', new THREE.ConeGeometry(0.17, 0.38, 4), [x, 5.99, z], [0, Math.PI / 4, 0], 1.02, 0, seed + 50 + i);
    }
    for (const y of [0.7, 3.1, 5.35])
      add('dark', new THREE.BoxGeometry(0.11, 0.16, len), [(x0 + x1) / 2, y, (z0 + z1) / 2], [0, ryFence, 0], 1.03, 0, seed + 100 + y);
    // Keep the collision band wide enough that a sprinting player cannot cross the
    // narrow ironwork in one slow frame.  The visible rails remain delicate.
    boxes.push([Math.min(x0, x1) - 0.55, Math.max(x0, x1) + 0.55, Math.min(z0, z1) - 0.55, Math.max(z0, z1) + 0.55, 6.6]);
  };
  // Wide enough for Santa's whole team to land and roam (the hedge maze sits just past the left side).
  const YX = 15.5;
  yardFence(-YX, BACK, -YX, BACK - 20, 194);
  yardFence(YX, BACK, YX, BACK - 20, 196);
  yardFence(-YX, BACK - 20, YX, BACK - 20, 198);
  // Short runs joining the fence to the rear towers, so there's no gap to slip through.
  yardFence(-YX, BACK, sideX[0] - 1.7, BACK, 210);
  yardFence(sideX[1] + 1.7, BACK, YX, BACK, 214);
  // A worn flagstone path leading out from the front door toward the middle of the globe.
  {
    let ps = 4242;
    const pr = () => (ps = (ps * 16807) % 2147483647) / 2147483647;
    const c = Math.cos(ry), sn = Math.sin(ry);
    const groundY = (lx, lz) => heightAt(root.position.x + lx * c + lz * sn, root.position.z - lx * sn + lz * c) - root.position.y;
    for (let z = HZ + HD / 2 + 0.9, row = 0; z < 31.5; z += 0.95, row++) {
      const n = row % 2 ? 2 : 3, wdt = 2.9;
      for (let i = 0; i < n; i++) {
        // Let the last several rows break apart one stone at a time instead of
        // finishing on a conspicuous straight edge.
        const fade = THREE.MathUtils.clamp((z - 25.2) / 6.3, 0, 1);
        if (fade > 0 && pr() < fade * 0.72) continue;
        const x = -wdt / 2 + (i + 0.5) * wdt / n + (pr() - 0.5) * (0.2 + fade * 0.75);
        const r = wdt / n / 2 * (0.82 + pr() * 0.12) * (1 - fade * 0.28);
        const zz = z + (pr() - 0.5) * (0.15 + fade * 0.85);
        add(pr() < 0.6 ? 'trim' : 'stone', new THREE.CylinderGeometry(r, r * 1.04, 0.12, 6 + (pr() * 3 | 0), 1),
          [x, groundY(x, zz) + 0.07, zz], [0, pr() * 3, 0], 1.05, 0.04, 700 + row * 5 + i);
      }
    }
  }

  // A keep rising out of the courtyard behind the hall, with its own roof, so the castle reads deep.
  solidBox(6, 19, 6, -0.3, 9.5, -11, 190);
  add('roof', new THREE.ConeGeometry(4.6, 9, 4, 3), [-0.3, 23.5, -11], [0, Math.PI / 4, 0], 1.03, 0.06, 191);
  add('dark', new THREE.ConeGeometry(0.16, 2.2, 6), [-0.3, 29, -11], undefined, 1.1, 0, 192);
  for (const [a, sx, sz] of [[0, 0, 3], [Math.PI / 2, 3, 0], [-Math.PI / 2, -3, 0], [Math.PI, 0, -3]])
    for (const wy of [7, 12, 16]) windowAt(0.9, 1.6, -0.3 + sx, wy, -11 + sz, a, 200 + sx + sz + wy);

  // --- Santa's touches: snow on the hall roof, a brick chimney, string lights, a garland over the door,
  // candy-cane posts and a North Pole sign out front. ---
  {
    const k = 0.37, sx = HW / 1.732 * 1.06, sz = 3.2 / 1.5;
    const ridge = new THREE.CylinderGeometry(1, 1, HD + 0.75, 3, 1);
    ridge.scale(sx * k * 1.2, 1, sz * k * 1.12);
    add('snow', ridge, [0, HH + 1.06 + sz * (1 - k * 1.12) + 0.12, HZ], [-Math.PI / 2, 0, 0], 1.03, 0, 300);
    add('brick', new THREE.BoxGeometry(1, 3, 1, 1, 3, 1), [2.4, HH + 2.1, HZ - 1.5], undefined, 1.06, 0.02, 301);
    add('snow', new THREE.BoxGeometry(1.25, 0.25, 1.25), [2.4, HH + 3.7, HZ - 1.5], undefined, 1.06, 0.04, 302);
    // Bulbs draped in loops along the front eave and up both edges of the front gable.
    const bulbs = ['bulbR', 'bulbG', 'bulbY', 'bulbB'];
    let n = 0;
    const string = (ax, ay, bx, by, count, sag) => {
      for (let i = 0; i <= count; i++) {
        const t = i / count, dip = Math.sin((t * count / 3 % 1) * Math.PI) * sag;
        add(bulbs[n++ % 4], new THREE.SphereGeometry(0.1, 6, 5), [ax + (bx - ax) * t, ay + (by - ay) * t - dip - 0.12, FZ + 0.18], undefined, 0, 0, 310 + n);
      }
    };
    string(-HW / 2, HH - 0.05, HW / 2, HH - 0.05, 27, 0.25);
    const apexY = HH + 1.06 + sz, eaveX = sx * 0.866;
    string(-eaveX, HH + 1.06 - sz / 2, 0, apexY, 15, 0.12);
    string(0, apexY, eaveX, HH + 1.06 - sz / 2, 15, 0.12);
    // Pine garland hugging the door arch, with a red bow at the top and baubles.
    const pts = [new THREE.Vector3(-1.75, 0.3, 0), new THREE.Vector3(-1.75, 1.5, 0)];
    for (let i = 0; i <= 16; i++) { const a = Math.PI - i / 16 * Math.PI; pts.push(new THREE.Vector3(Math.cos(a) * 1.75, 2.6 + Math.sin(a) * 1.75, 0)); }
    pts.push(new THREE.Vector3(1.75, 1.5, 0), new THREE.Vector3(1.75, 0.3, 0));
    const path = new THREE.CatmullRomCurve3(pts);
    add('pine', new THREE.TubeGeometry(path, 48, 0.2, 7, false), [0, 0, FZ + 0.32], undefined, 1.06, 0.05, 330);
    for (const sxn of [-1, 1]) {
      const loop = new THREE.TorusGeometry(0.28, 0.09, 6, 12); loop.scale(1, 0.6, 1);
      add('red', loop, [sxn * 0.3, 4.38, FZ + 0.5], [0, 0, sxn * 0.4], 1.08, 0, 331);
      add('red', new THREE.BoxGeometry(0.14, 0.6, 0.05), [sxn * 0.18, 4.0, FZ + 0.5], [0, 0, sxn * 0.35], 1.1, 0, 332);
    }
    add('red', new THREE.SphereGeometry(0.13, 8, 6), [0, 4.36, FZ + 0.52], undefined, 1.1, 0, 333);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI - (i + 0.5) / 9 * Math.PI, b = i === 4 ? null : bulbs[i % 4];
      if (b) add(b, new THREE.SphereGeometry(0.09, 6, 5), [Math.cos(a) * 1.75, 2.6 + Math.sin(a) * 1.75 - 0.12, FZ + 0.52], undefined, 1.1, 0, 340 + i);
    }
    // Candy-cane posts either side of the door.
    for (const sxn of [-1, 1]) {
      const px = sxn * 2.3, pz = FZ + 0.9;
      add('candy', candyCane(0.16, 2.6, 0.32, -sxn), [px, 0, pz], undefined, 0, 0, 350);
      add('ink', candyCane(0.16 + 0.03, 2.6, 0.32, -sxn), [px, 0, pz], undefined, 0, 0, 350); // an even outline all along the bend
      towers.push({ x: px, z: pz, r: 0.25 });
    }
    // A candy-striped North Pole sign a few steps out front.
    const nx = 4.6, nz = FZ + 4.5;
    add('candy', candyPole(0.14, 3.4), [nx, 1.5, nz], undefined, 1.08, 0, 360);
    add('snow', new THREE.SphereGeometry(0.22, 8, 6), [nx, 3.25, nz], undefined, 1.08, 0, 361);
    // Lettering on the front face only; the board itself (and its back) is plain white.
    add('snow', new THREE.BoxGeometry(2.6, 1.6, 0.1), [nx, 2.2, nz + 0.16], undefined, 1.04, 0, 362);
    add('sign', new THREE.PlaneGeometry(2.6, 1.6), [nx, 2.2, nz + 0.212], undefined, 0, 0, 363);
    towers.push({ x: nx, z: nz, r: 0.3 });
  }

  for (const [kind, list] of Object.entries(groups)) {
    if (!list.length) continue;
    const material = kind === 'ink' ? new THREE.MeshBasicMaterial({ color: 0x141414, side: THREE.BackSide }) : mats[kind];
    const mesh = new THREE.Mesh(mergeGeometries(list), material);
    mesh.userData.noInk = mesh.userData.outline = true;
    root.add(mesh);
  }
  bake(root);
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const local = new THREE.Vector3();

  // A separate indoor world: a giant factory (factory.js). It is built at the origin and never shown
  // with the snowy globe, so the doorway really changes worlds.
  // Speed: it is built the first time the player goes in (buildInside, behind the door's blackout), not on
  // startup, so the game and live swaps start seconds sooner. Until then everything inside is null.
  const { X: FX, ZF } = FACTORY;
  let interior = null, factory = null, room = null, back = null, bars = null, barsDown = false, barsV = 0;
  // A heavy, dull thump as the bars hit the floor (a low boom, a thud of dust, and the faintest iron rattle).
  function clang() {
    const a = audioCtx(); if (!a) return;
    const t = a.currentTime, out = a.createGain(); out.gain.value = 0.5; out.connect(a.destination);
    const o = a.createOscillator(), g = a.createGain(); o.type = 'sine';
    o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.35);
    g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.52);
    const n = a.createBufferSource(), b = a.createBuffer(1, a.sampleRate * 0.3, a.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
    const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 350;
    const ng = a.createGain(); ng.gain.value = 0.8;
    n.buffer = b; n.connect(lp).connect(ng).connect(out); n.start(t);
    const r = a.createOscillator(), rg = a.createGain(); r.frequency.value = 310;
    rg.gain.setValueAtTime(0.03, t); rg.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    r.connect(rg).connect(out); r.start(t); r.stop(t + 0.26);
  }

  // Arched double doors: two half-arch leaves on hinges at the sides of the opening.
  // open(a) swings both leaves by a (0 shut .. 1 wide open); `dir` is +1 to open toward +z.
  const doorMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.9 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.6, metalness: 0.5 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xf2c443, metalness: 0.5, roughness: 0.35 });
  function makeDoors(parent, x, y, z, ry, dir) {
    const frame = new THREE.Group(); frame.position.set(x, y, z); frame.rotation.y = ry; parent.add(frame);
    const hinges = [];
    for (const s of [-1, 1]) {
      // Leaf from its hinge (x = 0) to the middle of the doorway, its top following the arch.
      // Built directly mirrored for the right-hand leaf (sx), so its faces still point outward.
      const sx = s > 0 ? -1 : 1, sh = new THREE.Shape(), w = DHW - 0.015;
      sh.moveTo(0, 0); sh.lineTo(0, DSPRING);
      for (let k = 0; k <= 12; k++) { const a = Math.PI - k / 12 * Math.PI / 2; sh.lineTo(sx * Math.min(w, DHW + Math.cos(a) * DHW), DSPRING + Math.sin(a) * DHW - 0.01); }
      sh.lineTo(sx * w, 0); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: false }).translate(0, 0, -0.08);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2.4, uv.getY(i) / 3.8);
      const hinge = new THREE.Group(); hinge.position.x = s * DHW; frame.add(hinge);
      const leaf = inked(g, doorMat, 0.03); hinge.add(leaf);
      for (const by of [0.6, 2.2]) for (const f of [-1, 1]) {
        const band = inked(new THREE.BoxGeometry(DHW * 0.85, 0.12, 0.03), ironMat, 0.015);
        band.position.set(sx * DHW * 0.45, by, f * 0.095); hinge.add(band);
      }
      for (const f of [-1, 1]) {
        const ring = inked(new THREE.TorusGeometry(0.1, 0.025, 6, 12), brassMat, 0.015);
        ring.position.set(sx * (DHW - 0.22), 1.35, f * 0.12); hinge.add(ring);
      }
      hinges.push({ hinge, s });
    }
    return {
      frame,
      open(a) { const e = a * a * (3 - 2 * a) * 1.3 * dir; for (const { hinge, s } of hinges) hinge.rotation.y = s < 0 ? -e : e; },
    };
  }
  const outDoors = makeDoors(root, 0, 0, FZ - 0.35, 0, -1);   // outside: opening inward (-z)
  // The big front door's lock: a brass plate with a keyhole on the right leaf, facing out.
  {
    const leaf = outDoors.frame.children[1];
    const plate = inked(new THREE.BoxGeometry(0.22, 0.42, 0.03), brassMat, 0.015);
    plate.position.set(-(DHW - 0.22), 1.0, 0.1); leaf.add(plate);
    const holeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.035, 10), holeMat); hole.position.set(-(DHW - 0.22), 1.05, 0.117); leaf.add(hole);
    const slot = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.09), holeMat); slot.position.set(-(DHW - 0.22), 0.99, 0.117); leaf.add(slot);
    // Rows of iron studs on both leaves.
    for (const { children: [leafMesh] } of [outDoors.frame.children[0], outDoors.frame.children[1]].map((h) => ({ children: [h] }))) {
      const sx = leafMesh === outDoors.frame.children[0] ? 1 : -1;
      for (const y of [0.3, 1.4, 1.9, 2.9]) for (let k = 0; k < 3; k++) {
        const st = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), ironMat);
        st.position.set(sx * (0.25 + k * 0.35), y, 0.09); leafMesh.add(st);
      }
    }
    for (const hinge of outDoors.frame.children) bake(hinge);
  }
  // inside: opening outward (+z), toward the daylight (made in buildInside)
  const doors = { out: { d: outDoors, a: 0, to: 0 }, in: { d: null, a: 0, to: 0 } };
  let built = false, building = null;
  function buildInside() {
    if (built) return;
    building ??= insideSteps();
    try { while (!building.next().done); } catch (e) { building = null; throw e; }
  }
  // The same, a little at a time (for ahead.js); whatever is left when the player opens the door is done then.
  function* buildAhead() {
    building ??= insideSteps();
    while (!built) {
      try { building.next(); } catch (e) { building = null; throw e; }
      yield;
    }
  }
  function* insideSteps() {
    interior = new THREE.Group();
    interior.userData.castleInterior = true;
    factory = yield* createFactory(interior, wallWithDoor(FX + 1, FACTORY.H, FACTORY.WT, 1, 1));
    scene.add(interior);
    interior.visible = false;
    // The room behind the workshop's back door: a third world, drawn on its own.
    room = factory.room; back = factory.backRoom;
    room.userData.castleInterior = true;
    scene.add(room);
    room.visible = false;
    doors.in.d = makeDoors(interior, 0, 0, ZF + 0.12, 0, 1);
    for (const hinge of doors.in.d.frame.children) bake(hinge);
    doors.in.d.open(doors.in.a);
    // Iron bars (a portcullis) that slam down over the front door inside, when the elves turn on the player.
    {
      const parts = [], W = DHW * 2 + 0.5, H = DSPRING + DHW + 0.4;
      for (let i = 0; i < 8; i++) {
        const x = -W / 2 + 0.12 + i * (W - 0.24) / 7;
        parts.push(new THREE.CylinderGeometry(0.055, 0.055, H, 8).translate(x, H / 2 + 0.15, 0));
        parts.push(new THREE.ConeGeometry(0.075, 0.25, 8).rotateX(Math.PI).translate(x, 0.1, 0));
      }
      for (const y of [0.7, 1.9, 3.1, H]) parts.push(new THREE.BoxGeometry(W, 0.12, 0.09).translate(0, y, 0));
      for (const g of parts) for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
      bars = inked(mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g))), ironMat, 0.025);
      bars.position.set(0, H + 0.4, ZF - 0.18); bars.visible = false;
      bars.userData.up = H + 0.4;
      interior.add(bars);
    }
    yardDoor.set(yardDoor.a); // the room's leaf of the backyard door, at the shared open/shut state
    built = true;
  }

  const exteriorSpawn = new THREE.Vector3(0, 0.2, FZ + 2.1).applyMatrix4(root.matrixWorld);
  const exteriorYaw = ry + Math.PI;
  const exteriorWalkTo = new THREE.Vector3(0, 0, FZ - 0.9).applyMatrix4(root.matrixWorld);
  const backyardSpawn = new THREE.Vector3(0, 0.2, BACK - 2.2).applyMatrix4(root.matrixWorld);
  const backyardWalkTo = new THREE.Vector3(0, 0, BACK + 0.3).applyMatrix4(root.matrixWorld);

  return {
    root,
    // Reading any of these builds the inside first (a pause of a few seconds, so do it behind a blackout).
    get interior() { buildInside(); return interior; },
    get room() { buildInside(); return room; },
    get back() { buildInside(); return back; },
    get elves() { buildInside(); return factory.elves; },
    get insideBuilt() { return built; },
    buildInside, buildAhead,
    // Shows the factory and/or the back room; nothing to hide while they don't exist yet.
    showInside(inFactory, inRoom) {
      if (!built && !inFactory && !inRoom) return;
      buildInside();
      interior.visible = interior.matrixWorldAutoUpdate = inFactory;
      room.visible = room.matrixWorldAutoUpdate = inRoom;
    },
    exteriorSpawn,
    exteriorYaw,
    interiorSpawn: new THREE.Vector3(0, 1.7, ZF - 1.6),
    interiorYaw: 0,
    exteriorWalkTo,
    backyardSpawn,
    backyardYaw: ry,
    backyardWalkTo,
    // Convert a point in the private yard's local coordinates to the snowy
    // surface world. Used by Jimbo's walk through the rear fence.
    yardWorldPoint(out, x, z, y = 0) { return out.set(x, y, z).applyMatrix4(root.matrixWorld); },
    interiorWalkTo: new THREE.Vector3(0, 0, ZF + 0.8),
    // Doors swing smoothly toward their target; snap sets them at once (for the side you arrive on).
    openDoor(side, open) { doors[side].to = open ? 1 : 0; },
    snapDoor(side, a) { doors[side].a = doors[side].to = a; doors[side].d?.open(a); },
    // The portcullis over the inside of the front door: drop() slams it down, raise() puts it away (hidden).
    get barsDown() { return barsDown; },
    dropBars() { if (!bars || barsDown) return; barsDown = true; barsV = 0; bars.visible = true; bars.position.y = bars.userData.up; },
    raiseBars() { barsDown = false; if (bars) { bars.visible = false; bars.position.y = bars.userData.up; } },
    update(dt, p) {
      for (const k of ['out', 'in']) {
        const o = doors[k];
        if (o.a !== o.to) { o.a = o.to > o.a ? Math.min(o.to, o.a + dt / 0.6) : Math.max(o.to, o.a - dt / 0.7); o.d?.open(o.a); }
      }
      yardDoor.step(dt);
      if (!built) return;
      if (barsDown && bars.position.y > 0) {
        barsV += 30 * dt; bars.position.y -= barsV * dt;
        if (bars.position.y <= 0) { bars.position.y = 0; clang(); }
      }
      if (interior.visible) factory.update(dt, p);
      back.roomDoor.step(dt);
      if (room.visible) back.updateRoom(dt);
    },
    atExteriorDoor(p) {
      local.copy(p).applyMatrix4(inv);
      return Math.abs(local.x) < 1.05 && local.z > FZ + 0.25 && local.z < FZ + 1.35;
    },
    nearExteriorDoor(p) {
      local.copy(p).applyMatrix4(inv);
      return Math.abs(local.x) < 2 && local.z > FZ + 0.25 && local.z < FZ + 3.5;
    },
    nearBackyardDoor(p) {
      local.copy(p).applyMatrix4(inv);
      return Math.abs(local.x) < 2 && local.z > BACK - 3.5 && local.z < BACK;
    },
    atInteriorDoor(p) { return !barsDown && Math.abs(p.x) < 1.05 && p.z > ZF - 0.7; },
    // Solid walls: the hall box and both round towers.
    pushOut(p, r) {
      local.copy(p).applyMatrix4(inv);
      if (Math.hypot(local.x, local.z + 15) > 34) return; // big enough to reach the backyard fence corners
      let moved = false;
      for (const t of towers) {
        const dx = local.x - t.x, dz = local.z - t.z, d = Math.hypot(dx, dz), min = t.r + r;
        if (d < min) { moved = true; if (d < 1e-4) local.x = t.x + min; else { local.x = t.x + dx / d * min; local.z = t.z + dz / d * min; } }
      }
      for (const [x0, x1, z0, z1] of boxes) {
        const ex = Math.min(local.x - (x0 - r), (x1 + r) - local.x), ez = Math.min(local.z - (z0 - r), (z1 + r) - local.z);
        if (ex <= 0 || ez <= 0) continue;
        moved = true;
        if (ex < ez) local.x = local.x - (x0 - r) < (x1 + r) - local.x ? x0 - r : x1 + r;
        else local.z = local.z - (z0 - r) < (z1 + r) - local.z ? z0 - r : z1 + r;
      }
      if (!moved) return;
      local.applyMatrix4(root.matrixWorld);
      p.x = local.x; p.z = local.z;
    },
    // For something flying (the player's sled): the castle is solid up to its real heights. feet is world height.
    pushOutTall(p, r, feet) {
      local.set(p.x, feet, p.z).applyMatrix4(inv);
      if (Math.hypot(local.x, local.z + 15) > 40) return;
      const y = local.y;
      let moved = false;
      for (const t of towers) {
        if (y > t.h + t.roof * 0.6) continue;
        const dx = local.x - t.x, dz = local.z - t.z, d = Math.hypot(dx, dz), min = t.r + 0.7 + r;
        if (d < min) { moved = true; if (d < 1e-4) local.x = t.x + min; else { local.x = t.x + dx / d * min; local.z = t.z + dz / d * min; } }
      }
      // The hall counts as one solid block (with its roof), and the walls and fences up to their tops.
      const hall = [-HW / 2 - 0.4, HW / 2 + 0.4, HZ - HD / 2 - 0.4, HZ + HD / 2 + 0.4, HH + 3.4];
      for (const [x0, x1, z0, z1, top = WH + 1] of [hall, ...boxes]) {
        if (y > top) continue;
        const ex = Math.min(local.x - (x0 - r), (x1 + r) - local.x), ez = Math.min(local.z - (z0 - r), (z1 + r) - local.z);
        if (ex <= 0 || ez <= 0) continue;
        moved = true;
        if (ex < ez) local.x = local.x - (x0 - r) < (x1 + r) - local.x ? x0 - r : x1 + r;
        else local.z = local.z - (z0 - r) < (z1 + r) - local.z ? z0 - r : z1 + r;
      }
      if (!moved) return;
      local.applyMatrix4(root.matrixWorld);
      p.x = local.x; p.z = local.z;
    },
    // For wandering creatures: nothing gets into (or stays in) the fenced backyard.
    keepOutOfYard(p, r) {
      local.copy(p).applyMatrix4(inv);
      const hw = 15.5 + 0.55 + r, rear = BACK - 20 - 0.55 - r;
      if (Math.abs(local.x) >= hw || local.z >= BACK - 0.5 || local.z <= rear) return;
      if (hw - Math.abs(local.x) < local.z - rear) local.x = local.x < 0 ? -hw : hw; else local.z = rear;
      local.applyMatrix4(root.matrixWorld);
      p.x = local.x; p.z = local.z;
    },
    groundInterior(p, feet) { buildInside(); return factory.groundAt(p, feet); },
    beltCarry(p, feet) { buildInside(); return factory.carry(p, feet); },
    pushOutInterior(p, r, feet = 0) {
      buildInside();
      factory.elves.guards.pushOut(p, r); // before the walls, so a guard can never shove the player into one
      for (const [x0, x1, z0, z1, top] of factory.solids) {
        if (top !== undefined && feet >= top - factory.STEP) continue;
        const ex = Math.min(p.x - (x0 - r), (x1 + r) - p.x), ez = Math.min(p.z - (z0 - r), (z1 + r) - p.z);
        if (ex <= 0 || ez <= 0) continue;
        if (ex < ez) p.x = p.x - (x0 - r) < (x1 + r) - p.x ? x0 - r : x1 + r;
        else p.z = p.z - (z0 - r) < (z1 + r) - p.z ? z0 - r : z1 + r;
      }
      factory.pushRiders(p, r, feet);
      if (barsDown && Math.abs(p.x) < DHW + 0.4 && p.z > ZF - 0.3 - r) p.z = ZF - 0.3 - r; // the bars block the way out
      for (const [x, z, cr] of factory.circles) {
        const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), min = cr + r;
        if (d < min) { const k = min / Math.max(d, 0.001); p.x = x + dx * k; p.z = z + dz * k; }
      }
      // Anything still outside the hall (an old save from the small hall) goes back to the door.
      if (Math.abs(p.x) > FX || p.z > ZF + 1.2 || p.z < FACTORY.ZB - 1) { p.x = 0; p.z = ZF - 1.6; }
    },
  };
}
