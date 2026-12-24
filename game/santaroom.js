import * as THREE from 'three';
import { PointLight } from './gfx.js';
import { tex } from './townkit.js';
import { bake } from './bake.js';
import { outlineHeld } from './hand.js';
import { buildTiedJimbo } from './enemies.js';
import { createSantaDinner } from './santadinner.js';
import { flameTexture } from './firepit.js';
import { PHOTO_MATS, hangPhotos } from './santaphotos.js';
import { STATUE_MATS, buildSantaStatue } from './santastatue.js';
import { DESK_MATS, buildBedroomDesk } from './santadesk.js';
import { DECOR_MATS, buildDecor } from './santadecor.js';
import { MUSEUM_MATS, buildMuseum } from './santamuseum.js';
import { BEDROOM_MATS } from './santabedroom.js';
import { KITCHEN_MATS, buildKitchenExtras } from './santakitchen.js';

// Santa's living quarters, behind the workshop's back door: a fireplace with stockings and two armchairs,
// a decorated tree with presents, Santa's bed and wardrobe, a dining table and kitchen corner,
// bookshelves with his writing desk and the Nice List, a coat rack, snowy night windows and a chandelier.
// Static pieces are merged through addRoom; only the fire and its light move.

const rugTex = tex(256, 192, (g, w, h) => {
  g.fillStyle = '#8e1b22'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#f2c443'; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20);
  g.strokeStyle = '#2f6b45'; g.lineWidth = 5; g.strokeRect(24, 24, w - 48, h - 48);
  g.fillStyle = '#f2c443';
  for (let i = 0; i < 4; i++) { g.save(); g.translate(w / 2, h / 2); g.rotate(i * Math.PI / 2); g.fillRect(-6, 18, 12, 48); g.restore(); }
  g.beginPath(); g.arc(w / 2, h / 2, 16, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#efe4cc';
  for (let x = 40; x < w - 30; x += 22) for (const y of [36, h - 36]) { g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); }
});
const quiltTex = tex(64, 64, (g, w, h) => {
  const cols = ['#b2312a', '#2f6b45', '#efe4cc', '#c8463c'];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = cols[(i + j * 3) % 4]; g.fillRect(i * 16, j * 16, 16, 16); }
  g.strokeStyle = '#f2c443'; g.lineWidth = 1; g.setLineDash([2, 2]);
  for (let k = 0; k <= 64; k += 16) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, h); g.moveTo(0, k); g.lineTo(w, k); g.stroke(); }
});
const nightTex = tex(128, 160, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0b1636'); gr.addColorStop(1, '#2b4a7c');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = '#eef4ff';
  g.beginPath(); g.ellipse(w / 2, h, w * 0.8, 34, 0, 0, Math.PI * 2); g.fill(); // snowdrift
  for (let i = 0; i < 40; i++) { g.beginPath(); g.arc((i * 53) % w, (i * 37) % (h - 30), 1 + (i % 3), 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#fff6c8'; g.beginPath(); g.arc(w * 0.72, 30, 12, 0, Math.PI * 2); g.fill();
});
const bookTex = tex(128, 64, (g, w, h) => {
  const cols = ['#8e1b22', '#2f6b45', '#2f5fc4', '#7e5232', '#d6a43a', '#5b2a6e'];
  let x = 0, i = 0;
  while (x < w) { const bw = 8 + (i * 7) % 9; g.fillStyle = cols[i % cols.length]; g.fillRect(x, (i * 5) % 10, bw - 1, h); g.fillStyle = '#f2c443'; g.fillRect(x + 2, 20 + (i % 3) * 4, bw - 5, 3); x += bw; i++; }
});
const listTex = tex(128, 512, (g, w, h) => {
  g.fillStyle = '#f6ecd2'; g.fillRect(0, 0, w, h);
  // Two tight columns of small handwritten-looking name lines.
  g.fillStyle = '#4a4a4a';
  for (let y = 3, i = 0; y < h - 2; y += 5, i++) for (const c of [8, 68]) g.fillRect(c, y, 18 + ((i * 13 + c) * 7) % 30, 2);
});

// Seeded noise so the textures come out the same every load.
let seedN = 7;
const rnd = () => ((seedN = (seedN * 16807) % 2147483647) / 2147483647);
// Crushed velvet: a fine weave, soft sheen patches and diamond tufting with little buttons.
const velvetTex = tex(128, 128, (g, w, h) => {
  g.fillStyle = '#9c1f26'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(255,120,120,0.06)' : 'rgba(40,0,0,0.08)';
    g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 6 + rnd() * 14, 4 + rnd() * 10, rnd() * 3, 0, Math.PI * 2); g.fill();
  }
  for (let y = 0; y < h; y += 2) { g.fillStyle = 'rgba(0,0,0,0.05)'; g.fillRect(0, y, w, 1); }
  for (let x = 0; x < w; x += 3) { g.fillStyle = 'rgba(255,255,255,0.03)'; g.fillRect(x, 0, 1, h); }
  g.strokeStyle = 'rgba(60,0,8,0.35)'; g.lineWidth = 2;
  for (let k = -w; k <= w; k += 64) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h, h); g.moveTo(k + h, 0); g.lineTo(k, h); g.stroke(); }
  for (const [x, y] of [[0, 0], [64, 64], [128, 0], [0, 128], [128, 128], [64, 0], [0, 64], [128, 64], [64, 128]]) {
    if ((x + y) % 128) continue;
    g.fillStyle = '#5e0f15'; g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#c9a23a'; g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill();
  }
});
// Wood grain with knots, dark (walnut) and light (pine boards).
const grain = (base, dark, light) => tex(128, 128, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 1 + rnd() * 3) {
    g.strokeStyle = rnd() < 0.5 ? dark : light; g.globalAlpha = 0.25 + rnd() * 0.35; g.lineWidth = 0.6 + rnd();
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + y) * 1.5);
    g.stroke();
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 2; i++) {
    const x = 20 + rnd() * 88, y = 20 + rnd() * 88;
    g.strokeStyle = dark; g.lineWidth = 1.2;
    for (let r = 2; r < 9; r += 2.5) { g.beginPath(); g.ellipse(x, y, r * 1.8, r * 0.7, 0, 0, Math.PI * 2); g.stroke(); }
    g.fillStyle = dark; g.beginPath(); g.ellipse(x, y, 2.5, 1.2, 0, 0, Math.PI * 2); g.fill();
  }
});
const woodDTex = grain('#7e5232', '#4f3019', '#9a6a44');
const woodLTex = grain('#d2a56c', '#a37442', '#e6c08e');

// Kitchen backsplash: little cream tiles with a red-and-green checker band.
const tileTex = tex(128, 128, (g, w, h) => {
  g.fillStyle = '#b9ab92'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    g.fillStyle = y === 3 ? ((x + y) % 2 ? '#a3262d' : '#2f6b45') : '#f4ecd8';
    g.fillRect(x * 16 + 1, y * 16 + 1, 14, 14);
  }
}, [1, 1]);

export const SANTA_MATS = {
  ...PHOTO_MATS,
  ...STATUE_MATS,
  ...DESK_MATS,
  ...DECOR_MATS,
  ...MUSEUM_MATS,
  ...KITCHEN_MATS,
  ...BEDROOM_MATS,
  tile: new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.4 }),
  swoodD: new THREE.MeshStandardMaterial({ map: woodDTex, roughness: 0.85 }),
  swoodL: new THREE.MeshStandardMaterial({ map: woodLTex, roughness: 0.8 }),
  rug: new THREE.MeshStandardMaterial({ map: rugTex, roughness: 1 }),
  quilt: new THREE.MeshStandardMaterial({ map: quiltTex, roughness: 1 }),
  night: new THREE.MeshStandardMaterial({ map: nightTex, emissive: 0xffffff, emissiveMap: nightTex, emissiveIntensity: 0.55, roughness: 1 }),
  books: new THREE.MeshStandardMaterial({ map: bookTex, roughness: 0.9 }),
  list: new THREE.MeshStandardMaterial({ map: listTex, roughness: 1, side: THREE.DoubleSide }),
  velvet: new THREE.MeshStandardMaterial({ map: velvetTex, roughness: 0.95 }),
  pine: new THREE.MeshStandardMaterial({ color: 0x2b6a3c, roughness: 0.95 }),
  pineD: new THREE.MeshStandardMaterial({ color: 0x1f5230, roughness: 0.95 }),
  // Tree light bulbs: glowing, each colour twinkles on its own (santaroom update).
  ...Object.fromEntries([0xff3b3b, 0x46e06a, 0x4aa8ff, 0xffd23a, 0xff7ae0].map((c, i) => ['bulb' + i, new THREE.MeshBasicMaterial({ color: c })])),
};
const BULB_COLS = [0xff3b3b, 0x46e06a, 0x4aa8ff, 0xffd23a, 0xff7ae0];

// A plump bed pillow: squarish outline, puffed in the middle, thin pinched edges.
const pillowGeo = (() => {
  const g = new THREE.SphereGeometry(1, 24, 16), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const sx = Math.sign(x) * Math.pow(Math.abs(x), 0.45), sz = Math.sign(z) * Math.pow(Math.abs(z), 0.45);
    const puff = (1 - sx * sx * 0.5) * (1 - sz * sz * 0.5);
    p.setXYZ(i, sx * 0.85, y * 0.24 * puff + 0.02 * Math.sin(x * 6) * Math.cos(z * 5), sz * 0.5);
  }
  g.computeVertexNormals();
  return g;
})();

// room: where the furniture goes (it fades away for the fight); stage: the room itself, for lights and Santa.
export function* buildSantaRoom({ add, room, stage = room, solids, RW, z0, z1, RH }) {
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const C = (r0, r1, h, s = 14) => new THREE.CylinderGeometry(r0, r1, h, s);
  const S = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
  const thin = { wob: 0, inkT: 0.02 }, tiny = { wob: 0, ink: false };
  // A fifth value makes a solid's top standable.  Walls and tall scenery omit it.
  const solid = (x, z, w, d, top) => solids.push([x - w / 2, x + w / 2, z - d / 2, z + d / 2, top]);
  // Place a piece at a local offset from (cx, cz), turned by ry.
  const P = (kind, geo, cx, cz, ry, lx, ly, lz, o, rx = 0, rz = 0) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    add(kind, geo, [cx + lx * c + lz * s, ly, cz - lx * s + lz * c], [rx, ry, rz], o);
  };
  const cz = (z0 + z1) / 2;
  // A rounded Santa boot: tapered leg, bulbous toe, dark sole, gold buckle and a fluffy fur cuff. Toe points along local +z.
  const boot = (x, z, ry, k) => {
    const pc = (kind, geo, lx, ly, lz, o) => P(kind, geo.scale(k, k, k), x, z, ry, lx * k, ly * k, lz * k, o);
    pc('black', C(0.18, 0.21, 0.72, 12), 0, 0.5, 0, { wob: 0.02, inkT: 0.02 });
    pc('black', S(0.22, 12, 8).scale(1, 0.75, 1.7), 0, 0.17, 0.17, { wob: 0.02, inkT: 0.02 });
    pc('dark', C(0.235, 0.235, 0.07, 12).scale(1, 1, 1.72), 0, 0.035, 0.16, { wob: 0.01, inkT: 0.015 });
    pc('dark', C(0.2, 0.2, 0.12, 10), 0, 0.06, -0.08, tiny); // heel
    pc('gold', new THREE.TorusGeometry(0.06, 0.018, 4, 4).rotateZ(Math.PI / 4), 0, 0.42, 0.2, tiny); // buckle
    pc('white', new THREE.TorusGeometry(0.2, 0.09, 7, 14).rotateX(Math.PI / 2), 0, 0.86, 0, { wob: 0.04, inkT: 0.02 });
  };

  // --- Four proper rooms, with ordinary framed doorways between them ---
  // The rear is split into bedroom and living room; the front becomes dining room and office.
  const crossZ = z1 + 22;
  const wall = (x, z, w, d, h = RH, y = h / 2) => {
    add('cream', B(w, h, d), [x, y, z], undefined, { wob: 0, inkT: 0.02 });
    // Skirting and crown trim match the outer walls (0.5 / 0.3 tall, 0.1 proud of each face). They stand out
    // on both faces and just past the ends, so no face is shared with the wall (that made them flicker).
    const along = w > d, tw = along ? w + 0.02 : w + 0.22, td = along ? d + 0.22 : d + 0.02;
    add('swoodD', B(tw, 0.5, td), [x, 0.25, z], undefined, thin);
    add('gold', B(tw, 0.3, td), [x, RH - 0.15, z], undefined, thin);
    solid(x, z, w, d);
  };
  const doorH = 4, doorW = 4;
  const lintelZ = (x, z) => {
    add('cream', B(doorW, RH - doorH, 0.35), [x, doorH + (RH - doorH) / 2, z], undefined, { wob: 0, inkT: 0.02 });
    add('swoodD', B(0.28, doorH, 0.55), [x - doorW / 2, doorH / 2, z], undefined, thin);
    add('swoodD', B(0.28, doorH, 0.55), [x + doorW / 2, doorH / 2, z], undefined, thin);
    add('swoodD', B(doorW + 0.28, 0.28, 0.55), [x, doorH, z], undefined, thin);
  };
  const lintelX = (x, z) => {
    add('cream', B(0.35, RH - doorH, doorW), [x, doorH + (RH - doorH) / 2, z], undefined, { wob: 0, inkT: 0.02 });
    add('swoodD', B(0.55, doorH, 0.28), [x, doorH / 2, z - doorW / 2], undefined, thin);
    add('swoodD', B(0.55, doorH, 0.28), [x, doorH / 2, z + doorW / 2], undefined, thin);
    add('swoodD', B(0.55, 0.28, doorW + 0.28), [x, doorH, z], undefined, thin);
  };
  // Layout: you walk in to an open entrance hall down the middle that runs straight into the living
  // room (the main room, with the fireplace at the far end). Side doorways lead off it to the dining
  // room (left) and the office (right); the bedroom opens off the living room and the dining room.
  const hallHW = 6;
  // Left side: the bedroom/dining doorway sits a little further west (x -19.5..-15.5), clear of the closet.
  wall(-22.25, crossZ, 5.5, 0.35);
  wall(-(15.5 + hallHW) / 2, crossZ, 15.5 - hallHW, 0.35);
  wall((12.5 + hallHW) / 2, crossZ, 12.5 - hallHW, 0.35);
  wall(20.75, crossZ, 8.5, 0.35);
  lintelZ(-17.5, crossZ); lintelZ(14.5, crossZ);
  // The hall's far end is closed off by a straight wall behind the statue.
  wall(0, crossZ, hallHW * 2, 0.35);
  // Hall walls, each with one doorway into its side room.
  const doorZ = z0 - 5.5, backL = doorZ - doorW / 2 - crossZ, frontL = z0 - doorZ - doorW / 2;
  for (const s of [-1, 1]) {
    wall(s * hallHW, crossZ + backL / 2, 0.35, backL);
    wall(s * hallHW, z0 - frontL / 2, 0.35, frontL);
    lintelX(s * hallHW, doorZ);
  }
  // Each lengthwise divider has one clean four-unit opening and no wall hidden inside it.
  wall(-9, z1 + 7.75, 0.35, 15.5);
  wall(-9, z1 + 20.75, 0.35, 2.5);
  lintelX(-9, z1 + 17.5);

  // --- Ceiling beams and a chandelier ---
  for (let z = z1 + 4; z < z0 - 2; z += 6) add('swoodD', B(RW * 2, 0.5, 0.6), [0, RH - 0.25, z], undefined, { wob: 0.01 });
  const chand = (x, z) => {
    add('gold', C(0.04, 0.04, 2, 6), [x, RH - 1, z], undefined, thin);
    add('gold', new THREE.TorusGeometry(1.2, 0.07, 6, 24).rotateX(Math.PI / 2), [x, RH - 2, z], undefined, thin);
    add('gold', S(0.25), [x, RH - 2, z], undefined, thin);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2, cx = x + Math.cos(a) * 1.2, cz2 = z + Math.sin(a) * 1.2;
      add('white', C(0.06, 0.06, 0.35, 6), [cx, RH - 1.75, cz2], undefined, tiny);
      add('glow', S(0.08, 6, 4).scale(1, 1.6, 1), [cx, RH - 1.5, cz2], undefined, tiny);
    }
  };
  yield;
  chand(8, z1 + 11); chand(-14, z0 - 12);

  // --- Fireplace on the back wall ---
  const fz = z1 + 0.8;
  for (const s of [-1, 1]) add('brick', B(1.9, 2.8, 1.6), [s * 2.55, 1.4, fz], undefined, { wob: 0 });
  add('brick', B(7, 2.3, 1.6), [0, 3.95, fz], undefined, { wob: 0 });
  yield;
  add('brick', B(3.3, 2.9, 0.4), [0, 1.45, z1 + 0.2], undefined, { wob: 0, ink: false }); // brick back of the firebox
  add('dark', B(3.2, 0.1, 1.5), [0, 0.3, fz], undefined, tiny);
  add('brick', B(8.4, 0.3, 2.6), [0, 0.15, z1 + 1.3], undefined, { wob: 0 }); // hearth
  add('brick', B(5, RH - 5.4, 1.2), [0, (RH + 5.4) / 2, z1 + 0.6], undefined, { wob: 0 }); // chimney breast
  add('swoodD', B(8, 0.35, 2), [0, 5.27, z1 + 1], undefined, { wob: 0.01 }); // mantel
  for (const [dx, dz, ry] of [[-0.6, 0.6, 0.2], [0.5, 0.7, -0.3], [0, 0.4, 1.4]]) add('swoodD', C(0.18, 0.2, 2.2, 8), [dx * 0.8, 0.55, fz + dz * 0.4 - 0.2], [0, ry, Math.PI / 2], thin);
  // Stone surround: pilasters with capitals, a brick arch with a keystone, stepped mantel moulding and corbels.
  for (const s of [-1, 1]) {
    add('white', B(0.5, 3.1, 0.25), [s * 1.95, 1.55, fz + 0.85], undefined, { wob: 0.01, inkT: 0.02 });
    add('white', B(0.7, 0.22, 0.35), [s * 1.95, 3.15, fz + 0.88], undefined, thin);
    add('white', B(0.7, 0.22, 0.35), [s * 1.95, 0.41, fz + 0.88], undefined, thin);
    add('swoodD', B(0.35, 0.7, 0.5), [s * 3.6, 4.8, z1 + 1.75], undefined, thin); // corbel
    add('swoodD', C(0.17, 0.17, 0.5, 8).rotateX(Math.PI / 2), [s * 3.6, 4.45, z1 + 1.75], undefined, thin);
  }
  yield;
  add('swoodD', B(8.4, 0.15, 2.2), [0, 5.5, z1 + 1.05], undefined, thin); // mantel top lip
  add('swoodL', B(7.8, 0.12, 0.08), [0, 5.12, z1 + 2.02], undefined, tiny); // moulding strip
  add('gold', B(7.6, 0.05, 0.05), [0, 5.0, z1 + 2.04], undefined, tiny);
  // Iron grate and andirons holding the logs, with glowing embers and the cut log ends showing.
  add('black', B(2.4, 0.08, 0.08), [0, 0.42, fz + 0.45], undefined, tiny);
  add('black', B(2.4, 0.08, 0.08), [0, 0.42, fz - 0.35], undefined, tiny);
  yield;
  for (let i = 0; i < 6; i++) add('black', B(0.06, 0.06, 0.85), [-1.1 + i * 0.44, 0.42, fz + 0.05], undefined, tiny);
  for (const s of [-1, 1]) {
    add('black', C(0.05, 0.06, 0.6, 6), [s * 1.2, 0.6, fz + 0.5], undefined, tiny);
    add('gold', S(0.1, 8, 6), [s * 1.2, 0.95, fz + 0.5], undefined, tiny);
    add('black', B(0.08, 0.08, 0.5), [s * 1.2, 0.3, fz + 0.4], undefined, tiny);
  }
  for (let i = 0; i < 12; i++) add(i % 3 ? 'red' : 'glow', S(0.06 + (i % 4) * 0.015, 5, 4), [-0.9 + (i * 0.37) % 1.8, 0.38, fz - 0.3 + (i * 0.23) % 0.7], undefined, tiny);
  // Fireplace tools on a stand, and a basket of firewood on the hearth.
  yield;
  {
    const tx2 = -3.7, tz2 = z1 + 2.2;
    add('black', C(0.25, 0.3, 0.06, 10), [tx2, 0.33, tz2], undefined, thin);
    add('black', C(0.035, 0.035, 2, 6), [tx2, 1.35, tz2], undefined, tiny);
    add('gold', S(0.08, 6, 5), [tx2, 2.38, tz2], undefined, tiny);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1, x = tx2 + Math.cos(a) * 0.18, z = tz2 + Math.sin(a) * 0.18;
      add('black', C(0.025, 0.025, 1.5, 5), [x, 1.2, z], [0, 0, Math.cos(a) * 0.06], tiny);
      add('gold', S(0.05, 6, 4), [x, 1.98, z], undefined, tiny);
      if (i === 0) add('black', B(0.2, 0.25, 0.03), [x, 0.5, z], undefined, tiny); // shovel
      if (i === 1) for (let b = 0; b < 4; b++) add('dark', C(0.012, 0.012, 0.3, 4), [x - 0.06 + b * 0.04, 0.55, z], undefined, tiny); // brush
    }
    const bx2 = 3.7, bz2 = z1 + 2.1;
    add('swoodL', C(0.55, 0.45, 0.55, 14, 1, true), [bx2, 0.58, bz2], undefined, thin);
    add('swoodD', new THREE.TorusGeometry(0.55, 0.04, 5, 16).rotateX(Math.PI / 2), [bx2, 0.85, bz2], undefined, tiny);
    for (const [ox, oy, oz, r2] of [[-0.2, 0.75, 0, 0.3], [0.18, 0.75, 0.05, -0.2], [0, 0.95, -0.05, 0.1], [0.05, 0.95, 0.15, -0.4]]) {
      add('swoodD', C(0.12, 0.13, 0.95, 8).rotateZ(Math.PI / 2), [bx2 + ox, oy, bz2 + oz], [0, r2, 0], { wob: 0.01, inkT: 0.015 });
    }
  }
  // Garland with berries along the mantel, candles and a clock on top.
  for (let i = 0; i <= 16; i++) {
    const x = -3.8 + i * 0.475, y = 5.0 - Math.sin(i / 16 * Math.PI * 4) ** 2 * 0.35;
    add('pine', S(0.22, 7, 5), [x, y, z1 + 2.0], undefined, { wob: 0.04, inkT: 0.015 });
    if (i % 2) add('red', S(0.07, 6, 4), [x + 0.1, y - 0.1, z1 + 2.2], undefined, tiny);
  }
  for (const x of [-3.2, 3.2]) {
    add('gold', C(0.16, 0.2, 0.12, 10), [x, 5.5, z1 + 1], undefined, thin);
    add('white', C(0.08, 0.08, 0.6, 8), [x, 5.86, z1 + 1], undefined, thin);
    add('glow', S(0.07, 6, 4).scale(1, 1.8, 1), [x, 6.25, z1 + 1], undefined, tiny);
  }
  yield;
  add('swoodD', B(1, 1.1, 0.5), [0, 6, z1 + 0.9], undefined, thin);
  add('white', C(0.35, 0.35, 0.05, 16).rotateX(Math.PI / 2), [0, 6.1, z1 + 1.16], undefined, thin);
  add('black', B(0.04, 0.28, 0.02), [0, 6.18, z1 + 1.2], undefined, tiny);
  yield;
  add('black', B(0.2, 0.04, 0.02), [0.08, 6.1, z1 + 1.2], undefined, tiny);
  // A framed picture of a reindeer sleigh over the mantel (gold frame, night sky).
  add('gold', B(2.6, 1.8, 0.1), [0, 8, z1 + 1.25], undefined, thin);
  add('night', B(2.3, 1.5, 0.05), [0, 8, z1 + 1.32], undefined, { wob: 0, ink: false, uv: false });
  // Stockings hanging from the mantel: shaped socks with a fluffy cuff, heel and toe patches, a stripe,
  // a gold hook and a little treat peeking out the top.
  const sock = new THREE.Shape();
  // Faceted, chamfered outline: no round curves, but no square 90-degree corners either.
  [[-0.22, 0.42], [-0.22, -0.2], [-0.14, -0.4], [0.0, -0.47], [0.38, -0.47], [0.53, -0.39], [0.56, -0.25], [0.45, -0.12], [0.22, -0.07], [0.22, 0.42]]
    .forEach(([px, py], i) => (i ? sock.lineTo(px, py) : sock.moveTo(px, py)));
  sock.closePath();
  const sockGeo = () => new THREE.ExtrudeGeometry(sock, { depth: 0.12, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.05, bevelSegments: 1 }).translate(0, 0, -0.06);
  [['red', 'white', -2.7, 'cane'], ['pine', 'red', -0.9, 'gift'], ['red', 'pine', 0.9, 'gift'], ['pine', 'white', 2.7, 'cane']].forEach(([k, k2, x, treat], i) => {
    const y = 4.25, z = z1 + 2.12;
    add(k, sockGeo(), [x, y, z], undefined, { wob: 0.015, inkT: 0.02 });
    add(k2, S(0.15, 6, 3).scale(1.1, 1, 0.5), [x - 0.08, y - 0.34, z + 0.06], undefined, { wob: 0, inkT: 0.015 }); // heel
    add(k2, S(0.15, 6, 3).scale(0.9, 1.05, 0.5), [x + 0.42, y - 0.3, z + 0.06], undefined, { wob: 0, inkT: 0.015 }); // toe
    add(k2, B(0.52, 0.09, 0.24), [x, y + 0.08, z], undefined, tiny); // stripe
    add(k2, B(0.52, 0.05, 0.24), [x, y - 0.06, z], undefined, tiny);
    // Fluffy cuff: a band with a row of puffs.
    add('white', B(0.6, 0.28, 0.3), [x, y + 0.55, z], undefined, { wob: 0.03, inkT: 0.02 });
    for (let j = 0; j < 4; j++) add('white', S(0.09, 6, 5), [x - 0.24 + j * 0.16, y + 0.42, z + 0.13], undefined, tiny);
    add('gold', B(0.22, 0.14, 0.03), [x + 0.05, y + 0.55, z + 0.17], [0, 0, 0.12], tiny); // name tag
    add('gold', new THREE.TorusGeometry(0.07, 0.02, 5, 10), [x - 0.2, y + 0.78, z], undefined, tiny); // loop
    add('gold', B(0.1, 0.16, 0.14), [x - 0.2, y + 0.92, z - 0.05], undefined, tiny); // hook
    if (treat === 'cane') {
      add('white', C(0.04, 0.04, 0.5, 6), [x + 0.08, y + 0.85, z - 0.03], undefined, tiny);
      add('red', new THREE.TorusGeometry(0.09, 0.04, 5, 8, Math.PI), [x + 0.17, y + 1.1, z - 0.03], undefined, tiny);
    } else {
      add(i === 1 ? 'gold' : 'blue', B(0.25, 0.25, 0.2), [x + 0.06, y + 0.78, z - 0.02], [0, 0, 0.2], { wob: 0, inkT: 0.015 });
      add('red', B(0.27, 0.05, 0.22), [x + 0.06, y + 0.8, z - 0.02], [0, 0, 0.2], tiny);
    }
  });
  solids.push([-4.2, 4.2, z1, z1 + 2.5]);

  // The fire: the same layered, flickering flame sprites as the campfire outside (red outside, yellow inside), plus rising embers.
  const flameTex = flameTexture();
  const flames = [];
  yield;
  for (const [color, w, h, count] of [[0xe53935, 1.05, 2.0, 6], [0xfb8c00, 0.8, 1.55, 6], [0xfdd835, 0.5, 1.1, 5]]) {
    for (let i = 0; i < count; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      sp.center.set(0.5, 0.02);
      const f = { sp, x: (Math.random() - 0.5) * 0.9, z: fz + (Math.random() - 0.5) * 0.3, w: w * (0.7 + Math.random() * 0.4), h: 0.85 * h * (0.75 + Math.random() * 0.4), ph: Math.random() * 10, sp2: 6 + Math.random() * 6 };
      room.add(sp); flames.push(f);
    }
  }
  const emberMat = new THREE.SpriteMaterial({ color: 0xffa040, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  const embers = [];
  for (let i = 0; i < 12; i++) {
    const e = new THREE.Sprite(emberMat); e.scale.setScalar(0.05); room.add(e);
    embers.push({ e, t: Math.random() * 2, life: 1.0 + Math.random() * 0.6, x: (Math.random() - 0.5) * 0.8, vx: (Math.random() - 0.5) * 0.3, vz: (Math.random() - 0.5) * 0.2 });
  }
  const fireLight = new PointLight(0xff9a40, 30, 22, 1.6);
  fireLight.position.set(0, 1.6, z1 + 3); stage.add(fireLight);
  const lamp = new PointLight(0xffe6b8, 60, 60, 1.2);
  lamp.position.set(0, RH - 2.5, cz + 4); stage.add(lamp);

  // --- Rug, two armchairs and a little table with cookies and milk ---
  add('rug', B(14, 0.03, 10), [0, 0.016, z1 + 9], undefined, { wob: 0, ink: false, uv: false });
  const armchair = (cx, cz2, ry) => {
    P('velvet', B(1.7, 0.5, 1.5), cx, cz2, ry, 0, 0.6, 0, { wob: 0.03 });
    P('velvet', B(1.7, 2.2, 0.4), cx, cz2, ry, 0, 1.3, 0.65, { wob: 0.03 }, 0.1);
    for (const s of [-1, 1]) {
      P('velvet', B(0.35, 0.55, 1.6), cx, cz2, ry, s * 0.95, 0.95, 0, { wob: 0.03 });
      P('velvet', C(0.2, 0.2, 1.6, 10).rotateX(Math.PI / 2), cx, cz2, ry, s * 0.95, 1.25, 0, { wob: 0.02 });
      for (const t of [-1, 1]) P('gold', C(0.06, 0.08, 0.35, 6), cx, cz2, ry, s * 0.7, 0.17, t * 0.6, thin);
    }
    P('white', C(0.08, 0.1, 1.8, 8).rotateZ(Math.PI / 2), cx, cz2, ry, 0, 2.45, 0.78, { wob: 0.03, inkT: 0.02 }); // fur trim
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) P('gold', S(0.05, 5, 4), cx, cz2, ry, -0.45 + i * 0.45, 1.1 + j * 0.6, 0.43 + (j * 0.6 - 0.2) * 0.1, tiny);
    // The open middle is a real seat the player can jump onto. Keep the tall
    // back and arms as narrow blockers instead of one chair-sized top that
    // makes the player float above the whole chair.
    solid(cx, cz2 - 0.12, 1.55, 1.35, 0.86);
    solid(cx, cz2 + 0.72, 1.9, 0.42, 2.5);
    for (const s of [-1, 1]) solid(cx + s * 0.95, cz2, 0.35, 1.65, 1.28);
  };
  yield;
  armchair(-3.6, z1 + 9, -0.35); armchair(3.6, z1 + 9, 0.35);
  add('swoodD', C(0.75, 0.75, 0.12, 18), [0, 0.95, z1 + 10], undefined, { wob: 0.01 });
  add('swoodD', C(0.12, 0.16, 0.85, 8), [0, 0.45, z1 + 10], undefined, thin);
  yield;
  add('swoodD', C(0.45, 0.5, 0.08, 12), [0, 0.04, z1 + 10], undefined, thin);
  add('white', C(0.35, 0.3, 0.04, 14), [-0.2, 1.03, z1 + 10], undefined, thin);
  for (const [dx, dz] of [[-0.3, 0], [-0.1, 0.1], [-0.2, -0.15]]) add('bear', C(0.1, 0.1, 0.03, 10), [dx, 1.07, z1 + 10 + dz], [0.1, 0, 0.1], tiny);
  yield;
  add('white', C(0.09, 0.08, 0.3, 10), [0.35, 1.16, z1 + 9.9], undefined, thin);
  solid(0, z1 + 10, 1.5, 1.5, 1.02);

  // --- Christmas tree with ornaments, a star and presents (back right) ---
  const tx = 21, tz = z1 + 4.3; // tucked into the back-right corner
  add('swoodD', C(0.3, 0.35, 1.2, 8), [tx, 0.6, tz], undefined, thin);
  add('red', C(1.1, 1.3, 0.6, 14), [tx, 0.3, tz], undefined, thin);
  const tiers = [[1.2, 3.3, 2.4], [2.2, 3.0, 2.3], [3.2, 2.6, 2.2], [4.2, 2.2, 2.0], [5.1, 1.8, 1.9], [6.0, 1.35, 1.7], [6.8, 0.95, 1.6]];
  // The tree's outer radius at height y (the widest tier there), so decorations sit on the branches.
  const treeR = (y) => Math.max(0, ...tiers.map(([y0, r, h]) => (y >= y0 && y <= y0 + h ? r * (1 - (y - y0) / h) : 0)));
  // Each tier is a cone whose bottom rim is cut into drooping branch tips, alternating two greens.
  const branchTier = (r, h, n) => {
    const g = new THREE.ConeGeometry(r, h, n * 2, 3).translate(0, h / 2, 0), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), rr = Math.hypot(x, z);
      if (rr < 1e-4) continue;
      const k = Math.round(((Math.atan2(z, x) / (Math.PI * 2)) + 1) * n * 2) % 2; // tip or notch
      const t = 1 - y / h;                       // 1 at the rim, 0 at the top
      const out = k ? 1.12 : 0.9, droop = k ? 0.22 : -0.05;
      const f = 1 + (out - 1) * t * t;
      p.setXYZ(i, x * f, y - droop * t * t * t, z * f);
    }
    return g;
  };
  tiers.forEach(([y, r, h], i) => add(i % 2 ? 'pineD' : 'pine', branchTier(r, h, 9 + (i % 3)), [tx, y, tz], [0, i * 0.37, 0], { wob: 0.03 }));
  // A full skirt of triangular branch tips all the way round the bottom tier, so its rim never tucks in.
  {
    const [by, br] = tiers[0], N = 26;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, rr = br * 0.97;
      const tip = new THREE.ConeGeometry(0.42, 1.0, 4).rotateZ(-Math.PI / 2).translate(0.5, 0, 0).scale(1, 0.35, 1);
      add(i % 2 ? 'pineD' : 'pine', tip, [tx + Math.cos(a) * (rr - 0.55), by + 0.12, tz - Math.sin(a) * (rr - 0.55)], [0, a, -0.25], { wob: 0.02, inkT: 0.015 });
    }
  }
  // Tinsel garland swags looping round the tree.
  yield;
  for (let i = 0; i < 60; i++) {
    const a = i * 0.32, y = 1.7 + i * 0.09 - Math.sin(a * 2) * 0.08, r = treeR(y) * 0.99 + 0.04;
    if (r < 0.3) continue;
    add('gold', S(0.06, 5, 4), [tx + Math.cos(a) * r, y, tz + Math.sin(a) * r], undefined, tiny);
  }
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.25 : 0.6; i ? star.lineTo(Math.cos(a) * r, Math.sin(a) * r) : star.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  add('gold', new THREE.ExtrudeGeometry(star, { depth: 0.15, bevelEnabled: false }).translate(0, 0, -0.075), [tx, 8.7, tz], [0, -0.6, 0], thin);
  const orn = ['red', 'gold', 'blue', 'white', 'purple'];
  yield;
  for (let i = 0; i < 44; i++) {
    const y = 1.5 + (i / 44) * 6.3, r = treeR(y + 0.15) * 0.97, a = i * 2.4;
    if (r < 0.3) continue;
    const ox = tx + Math.cos(a) * r, oz = tz + Math.sin(a) * r;
    add(orn[i % 5], S(0.16, 8, 6), [ox, y, oz], undefined, { wob: 0, inkT: 0.012 });
    add('gold', C(0.05, 0.05, 0.08, 6), [ox, y + 0.18, oz], undefined, tiny); // cap
  }
  // A spiral of glowing, twinkling coloured bulbs, each with a soft halo (one Points draw), and a warm light.
  const haloPos = [], haloCol = [];
  for (let i = 0; i < 52; i++) {
    const y = 1.5 + i * 0.13, r = treeR(y) * 0.98 + 0.05, a = i * 0.75;
    if (r < 0.2) continue;
    const bx = tx + Math.cos(a) * r, bz = tz + Math.sin(a) * r;
    add('bulb' + (i % 5), S(0.08, 6, 5).scale(1, 1.3, 1), [bx, y, bz], undefined, tiny);
    haloPos.push(bx, y, bz);
    const c = new THREE.Color(BULB_COLS[i % 5]); haloCol.push(c.r, c.g, c.b);
  }
  const haloTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.Float32BufferAttribute(haloPos, 3));
  haloGeo.setAttribute('color', new THREE.Float32BufferAttribute(haloCol, 3));
  const haloMat = new THREE.PointsMaterial({ map: haloTex, size: 0.7, vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const halos = new THREE.Points(haloGeo, haloMat);
  halos.name = 'treeLightHalos';
  room.add(halos);
  const treeLight = new PointLight(0xffc880, 12, 9, 1.6);
  treeLight.position.set(tx - 1.5, 4, tz + 1.5); stage.add(treeLight);
  const bulbMats = BULB_COLS.map((c, i) => SANTA_MATS['bulb' + i]);
  for (const m of bulbMats) m.userData.own = true; // they twinkle
  // A big pile of presents fanned out in front of the tree, some stacked, plus one bicycle-shaped one.
  const wraps = [['red', 'gold'], ['blue', 'white'], ['pine', 'red'], ['gold', 'red'], ['purple', 'gold'], ['white', 'red'], ['red', 'white'], ['pine', 'gold']];
  const present = (x, z, y0, w, h, d, ry, [k, rib]) => {
    P(k, B(w, h, d), x, z, ry, 0, y0 + h / 2, 0, { wob: 0.01, inkT: 0.02 });
    P(rib, B(w + 0.02, h + 0.02, 0.12), x, z, ry, 0, y0 + h / 2, 0, tiny);
    P(rib, B(0.12, h + 0.02, d + 0.02), x, z, ry, 0, y0 + h / 2, 0, tiny);
    for (const s of [-1, 1]) P(rib, new THREE.TorusGeometry(0.12, 0.04, 5, 10), x, z, ry, s * 0.12, y0 + h + 0.08, 0, tiny, 0, s * 0.6);
  };
  for (let i = 0; i < 22; i++) {
    const a = Math.PI * (0.38 + (i / 21) * 1.25) + (rnd() - 0.5) * 0.15, r = (i % 3 === 0 ? 4.1 : i % 3 === 1 ? 3.2 : 2.3) + rnd() * 0.3;
    if (i === 3) continue; // room for the bicycle
    const x = tx + Math.cos(a) * r, z = tz + Math.sin(a) * r;
    if (x > RW - 0.6 || z < z1 + 0.6) continue;
    const w = 0.5 + rnd() * 0.7, h = 0.35 + rnd() * 0.7, d = 0.5 + rnd() * 0.6, ry = rnd() * 3;
    present(x, z, 0, w, h, d, ry, wraps[i % wraps.length]);
    if (i % 4 === 1) present(x, z, h, w * 0.65, 0.3 + rnd() * 0.3, d * 0.65, ry + 0.5, wraps[(i + 3) % wraps.length]);
  }
  // The bicycle present: wrapped wheels, frame and handlebars, all in paper, with a big bow on the seat.
  yield;
  {
    const bxp = tx - 1.2, bzp = tz + 4.3, bry = 0.15;
    for (const s of [-1, 1]) {
      P('red', new THREE.TorusGeometry(0.5, 0.13, 8, 20), bxp, bzp, bry, s * 0.85, 0.63, 0, { wob: 0.03, inkT: 0.02 });
      P('red', C(0.13, 0.13, 0.2, 10).rotateX(Math.PI / 2), bxp, bzp, bry, s * 0.85, 0.63, 0, thin);
      P('gold', new THREE.TorusGeometry(0.5, 0.025, 4, 20), bxp, bzp, bry, s * 0.85, 0.63, 0.13, tiny);
    }
    const tube = (x0, y0, x1, y1, r = 0.08) => {
      const len = Math.hypot(x1 - x0, y1 - y0);
      P('red', C(r, r, len, 8), bxp, bzp, bry, (x0 + x1) / 2, (y0 + y1) / 2, 0, thin, 0, -Math.atan2(x1 - x0, y1 - y0));
    };
    tube(-0.85, 0.63, -0.1, 1.35); tube(-0.85, 0.63, 0, 0.7); tube(0, 0.7, -0.1, 1.35);
    tube(-0.1, 1.35, 0.7, 1.4); tube(0, 0.7, 0.7, 1.4); tube(0.85, 0.63, 0.7, 1.75);
    P('red', C(0.06, 0.06, 0.8, 8).rotateX(Math.PI / 2), bxp, bzp, bry, 0.7, 1.78, 0, thin); // handlebars
    P('red', S(0.2, 10, 6).scale(1.5, 0.5, 1), bxp, bzp, bry, -0.15, 1.5, 0, thin); // saddle
    P('gold', B(2.6, 0.05, 0.14), bxp, bzp, bry, 0, 0.2, 0, tiny, 0, 0);
    for (const s of [-1, 1]) P('gold', new THREE.TorusGeometry(0.18, 0.06, 5, 10), bxp, bzp, bry, -0.15 + s * 0.17, 1.72, 0, thin, 0, s * 0.6);
    P('gold', S(0.08, 6, 4), bxp, bzp, bry, -0.15, 1.68, 0, tiny);
  }
  solid(tx - 0.3, tz + 0.3, 8.5, 8.5);

  // A deep couch and television complete the living room. They face one another across the tree.
  const sofaX = 9, sofaZ = z1 + 16;
  add('velvet', B(6.5, 0.22, 2.3), [sofaX, 0.2, sofaZ], undefined, { wob: 0.03 });
  add('velvet', B(6.5, 1.75, 0.55), [sofaX, 1.0, sofaZ + 0.95], [0.1, 0, 0], { wob: 0.03 });
  yield;
  for (const s of [-1, 1]) add('velvet', B(0.55, 0.72, 2.5), [sofaX + s * 3.15, 0.47, sofaZ], undefined, { wob: 0.03 });
  // Three seat cushions with gold piping, short turned feet, a fur trim along the back.
  for (const x of [-1.95, 0, 1.95]) {
    add('velvet', B(1.88, 0.26, 1.75), [sofaX + x, 0.38, sofaZ - 0.15], undefined, { wob: 0.03, inkT: 0.015 });
    add('gold', B(1.9, 0.04, 0.04), [sofaX + x, 0.5, sofaZ - 1.03], undefined, tiny);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add('swoodD', C(0.12, 0.08, 0.14, 8), [sofaX + sx * 3.1, 0.07, sofaZ + sz * 0.95], undefined, thin);
  yield;
  add('white', C(0.12, 0.12, 6.6, 8).rotateZ(Math.PI / 2), [sofaX, 1.92, sofaZ + 1.1], undefined, { wob: 0.03, inkT: 0.02 });
  solid(sofaX, sofaZ, 7, 2.8, 0.84);
  solid(sofaX, sofaZ + 1.0, 7, 0.8); // the tall back is a wall: no stepping up onto the seat and walking through it
  // A table in front of the couch, at Santa's height, with Cookie Jimbo laid out on it, tied and gagged, next to a glass
  // of milk. It is one group with its middle on the floor, because Santa pulls it up to himself (santadinner.js).
  const tabY = 0.85, table = new THREE.Group(), tableSolids = [];
  table.position.set(sofaX, 0, sofaZ - 3.35);
  const silver = new THREE.MeshStandardMaterial({ color: 0xdfe4ea, roughness: 0.15, metalness: 0.9 });
  const gilt = new THREE.MeshStandardMaterial({ color: 0xf2c443, metalness: 0.6, roughness: 0.3 });
  const milk = new THREE.MeshStandardMaterial({ color: 0xf8f5ec, roughness: 0.6 });
  const put = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); table.add(o); return o; };
  put(B(2.8, 0.14, 1.3), SANTA_MATS.swoodD, 0, tabY - 0.07, 0);
  put(B(2.84, 0.035, 1.34), gilt, 0, tabY - 0.12, 0);
  put(B(2.3, 0.07, 0.8), SANTA_MATS.swoodL, 0, 0.22, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    put(C(0.1, 0.065, tabY - 0.14, 8), SANTA_MATS.swoodD, sx * 1.2, (tabY - 0.14) / 2, sz * 0.5).rotation.z = sx * 0.012;
    put(S(0.085, 8, 6), gilt, sx * 1.2, 0.07, sz * 0.5);
  }
  const mx = -0.62, mz = 0.12;
  put(C(0.115, 0.095, 0.3, 16), milk, mx, tabY + 0.18, mz);
  put(new THREE.TorusGeometry(0.134, 0.008, 5, 20).rotateX(Math.PI / 2), silver, mx, tabY + 0.42, mz); // rim
  outlineHeld(table, 0.02);
  bake(table);
  const glass = new THREE.Mesh(C(0.134, 0.108, 0.41, 18).translate(0, 0.215, 0), new THREE.MeshStandardMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.3, roughness: 0.05, depthWrite: false }));
  glass.position.set(mx, tabY, mz); table.add(glass);
  const tiedJimbo = buildTiedJimbo(), jimbo = tiedJimbo.root;
  jimbo.position.set(0.3, tabY, 0.22); jimbo.rotation.y = Math.PI / 2 - 0.12; // lying along the table, on Santa's side
  bake(jimbo, [tiedJimbo.cords, tiedJimbo.tape]);
  table.add(jimbo);
  table.traverse((o) => { o.userData.noInk = true; });
  room.add(table);
  solid(sofaX, table.position.z, 2.8, 1.3, tabY); tableSolids.push(solids[solids.length - 1]);
  solid(sofaX + 0.3, table.position.z + 0.22, 1.0, 0.7, tabY + 0.2); tableSolids.push(solids[solids.length - 1]);
  const dinner = createSantaDinner(stage, solids, { couch: { x: sofaX, z: sofaZ }, table, tableSolids, tabY, doorX: 14, wallZ: z1,
    area: { x0: -8, x1: RW - 2.2, z0: z1 + 1.2, z1: crossZ - 1 } });
  // The television hangs on the right wall where the window was, over a low wooden cabinet.
  const tvX = RW - 0.05, tvZ = z1 + 13;
  add('swoodD', B(1.3, 1.25, 6.2), [tvX - 0.65, 0.63, tvZ], undefined, { wob: 0.01 });
  yield;
  add('swoodL', B(1.45, 0.1, 6.4), [tvX - 0.7, 1.3, tvZ], undefined, thin); // top
  add('dark', B(1.2, 0.12, 6), [tvX - 0.65, 0.06, tvZ], undefined, tiny); // plinth
  for (let i = 0; i < 3; i++) {
    const dz2 = tvZ - 2 + i * 2;
    add('swoodL', B(0.06, 0.95, 1.85), [tvX - 1.32, 0.68, dz2], undefined, thin); // door
    add('swoodD', B(0.04, 0.65, 1.5), [tvX - 1.36, 0.68, dz2], undefined, tiny); // inset panel
    add('gold', S(0.06, 6, 4), [tvX - 1.4, 0.75, dz2 + 0.7], undefined, tiny);
  }
  add('black', B(0.22, 3.7, 5.8), [tvX - 0.16, 3.6, tvZ], undefined, { wob: 0, inkT: 0.03 });
  add('dark', B(0.08, 3.25, 5.25), [tvX - 0.29, 3.6, tvZ], undefined, { wob: 0, ink: false });
  yield;
  add('black', B(0.03, 2.5, 4.4), [tvX - 0.35, 3.6, tvZ], undefined, { wob: 0, ink: false });
  solid(tvX - 0.7, tvZ, 1.5, 6.4, 1.35);

  // --- Santa's bed and nightstand (back left) ---
  const bx = -RW + 3.15, bz = z1 + 4.5; // side against the left wall
  add('swoodD', B(5, 0.6, 7), [bx, 0.5, bz], undefined, { wob: 0.01 });
  add('white', B(4.8, 0.5, 6.8), [bx, 1.05, bz], undefined, { wob: 0.02 });
  add('quilt', B(4.95, 0.3, 4.8), [bx, 1.4, bz + 1.05], undefined, { wob: 0.03 });
  yield;
  for (const s of [-1, 1]) add('quilt', B(0.1, 0.95, 4.8), [bx + s * 2.5, 1.075, bz + 1.05], undefined, { wob: 0.03, inkT: 0.02 });
  add('white', B(4.98, 0.32, 0.6), [bx, 1.43, bz - 1.5], undefined, { wob: 0.03, inkT: 0.02 }); // turned-down sheet
  for (const s of [-1, 1]) add('white', pillowGeo.clone(), [bx + s * 1.15, 1.62, z1 + 1.75], [-0.45, s * 0.05, s * 0.04], { wob: 0.02, inkT: 0.02 });
  add('swoodD', B(5.4, 3.4, 0.3), [bx, 1.7, z1 + 0.95], undefined, { wob: 0.01 });
  yield;
  add('velvet', B(4.4, 2, 0.1), [bx, 2.2, z1 + 1.12], undefined, { wob: 0, inkT: 0.02 });
  add('swoodD', B(5.4, 1.4, 0.3), [bx, 0.7, bz + 3.4], undefined, { wob: 0.01 });
  for (const s of [-1, 1]) {
    add('swoodD', C(0.18, 0.2, 3.8, 8), [bx + s * 2.7, 1.9, z1 + 0.95], undefined, thin);
    add('gold', S(0.25), [bx + s * 2.7, 3.9, z1 + 0.95], undefined, thin);
    add('swoodD', C(0.16, 0.18, 1.8, 8), [bx + s * 2.7, 0.9, bz + 3.4], undefined, thin);
    add('gold', S(0.2), [bx + s * 2.7, 1.9, bz + 3.4], undefined, thin);
  }
  // Santa's nightcap hung on the bedpost.
  // Sits snugly over the gold knob: brim around the knob, cone and pompom leaning a little to one side.
  yield;
  add('red', new THREE.ConeGeometry(0.3, 0.9, 10).translate(0, 0.45, 0), [bx + 2.7, 4.0, z1 + 0.95], [0, 0, -0.25], { wob: 0.03 });
  add('white', new THREE.TorusGeometry(0.29, 0.08, 6, 12).rotateX(Math.PI / 2), [bx + 2.7, 4.0, z1 + 0.95], [0, 0, -0.25], thin);
  add('white', S(0.12), [bx + 2.7 + 0.9 * Math.sin(0.25), 4.0 + 0.9 * Math.cos(0.25), z1 + 0.95], undefined, thin);
  // Nightstand with a lamp and a pair of spectacles.
  const nx = bx + 4, nz = z1 + 1.2;
  yield;
  add('swoodD', B(1.3, 1.2, 1.1), [nx, 0.6, nz], undefined, { wob: 0.01 });
  add('swoodL', B(1.1, 0.35, 0.05), [nx, 0.85, nz + 0.56], undefined, thin);
  add('gold', S(0.06, 6, 4), [nx, 0.85, nz + 0.6], undefined, tiny);
  yield;
  add('gold', C(0.2, 0.25, 0.1, 10), [nx - 0.2, 1.25, nz], undefined, thin);
  add('gold', C(0.04, 0.04, 0.7, 6), [nx - 0.2, 1.6, nz], undefined, thin);
  add('glow', C(0.18, 0.38, 0.45, 12, 1, true), [nx - 0.2, 2.05, nz], undefined, thin);
  yield;
  for (const s of [-1, 1]) add('gold', new THREE.TorusGeometry(0.08, 0.015, 5, 10).rotateX(Math.PI / 2), [nx + 0.3 + s * 0.1, 1.22, nz + 0.2], undefined, tiny);
  solids.push([bx - 2.9, bx + 2.9, z1, bz + 3.6, 1.58], [nx - 0.7, nx + 0.7, z1, nz + 0.6, 1.22]);

  // --- Open walk-in closet, with ten complete spare Santa outfits ---
  const wz = z1 + 15, wx = -RW + 1.15;
  add('swoodD', B(2.2, 5.8, 10), [wx, 2.9, wz], undefined, { wob: 0.01 });
  add('swoodL', B(0.18, 5.1, 9.3), [wx + 1.18, 2.7, wz], undefined, thin);
  yield;
  add('gold', C(0.07, 0.07, 9, 8).rotateX(Math.PI / 2), [wx + 1.65, 4.65, wz], undefined, thin);
  // Six big, rounded suits hang face-out on their hangers: a flared coat with fur collar, placket, belt and
  // hem, rounded shoulders and sleeves with cuffs, trousers below, boots on the floor and a hat on the shelf.
  add('swoodD', B(0.95, 0.07, 9.3), [wx + 1.55, 4.95, wz], undefined, thin); // hat shelf
  const ring = (r, t) => new THREE.TorusGeometry(r, t, 6, 18).rotateX(Math.PI / 2);
  const soft = { wob: 0.02, inkT: 0.015 };
  for (let i = 0; i < 6; i++) {
    const oz = wz - 3.75 + i * 1.5, hx = wx + 1.75;
    add('gold', new THREE.TorusGeometry(0.08, 0.018, 5, 10, Math.PI * 1.4), [hx, 4.72, oz], [0, Math.PI / 2, 0], tiny);
    add('swoodL', C(0.035, 0.035, 0.9, 6).rotateX(Math.PI / 2), [hx, 4.52, oz], undefined, tiny);
    add('red', C(0.42, 0.56, 2.0, 18).scale(0.5, 1, 1), [hx, 3.45, oz], undefined, soft); // coat
    add('white', ring(0.4, 0.1).scale(0.55, 1, 1), [hx, 4.43, oz], undefined, soft); // fur collar
    add('white', B(0.05, 1.85, 0.16), [hx + 0.245, 3.45, oz], [0, 0, 0.03], tiny); // placket
    add('black', C(0.49, 0.5, 0.18, 18).scale(0.55, 1, 1), [hx, 3.2, oz], undefined, tiny); // belt
    add('gold', new THREE.TorusGeometry(0.1, 0.03, 4, 4).rotateY(Math.PI / 2).rotateX(Math.PI / 4), [hx + 0.29, 3.2, oz], undefined, tiny);
    add('white', ring(0.56, 0.09).scale(0.52, 1, 1), [hx, 2.47, oz], undefined, soft); // hem
    for (const s of [-1, 1]) {
      add('red', S(0.2, 10, 8).scale(0.9, 0.8, 1), [hx, 4.25, oz + s * 0.45], undefined, soft); // shoulder
      add('red', C(0.13, 0.16, 1.5, 10), [hx, 3.5, oz + s * 0.6], [s * 0.1, 0, 0], soft); // sleeve
      add('white', ring(0.16, 0.06), [hx, 2.78, oz + s * 0.67], [s * 0.1, 0, 0], tiny);
      add('red', C(0.17, 0.2, 1.4, 12), [hx, 1.77, oz + s * 0.22], undefined, soft); // trouser leg
      add('white', ring(0.2, 0.06), [hx, 1.1, oz + s * 0.22], undefined, tiny);
      boot(hx - 0.1, oz + s * 0.24, Math.PI / 2, 0.85);
    }
    add('red', new THREE.ConeGeometry(0.3, 0.8, 14).translate(0, 0.4, 0), [wx + 1.55, 5.03, oz], [0, 0, -0.3], soft);
    add('white', ring(0.29, 0.08), [wx + 1.55, 5.05, oz], undefined, tiny);
    add('white', S(0.1), [wx + 1.55 + 0.8 * Math.sin(0.3), 5.03 + 0.8 * Math.cos(0.3), oz], undefined, tiny);
  }
  solid(wx + 0.5, wz, 3.4, 10.2);

  // --- Round dining table tucked into the back corner by the hall wall, chairs all the way around ---
  const dx = -10.6, dz = z0 - 17.3, tR = 3;
  yield;
  add('swoodL', C(tR, tR, 0.28, 36), [dx, 1.05, dz], undefined, { wob: 0.01 });
  add('swoodD', new THREE.TorusGeometry(tR, 0.07, 5, 40).rotateX(Math.PI / 2), [dx, 0.95, dz], undefined, tiny); // edge moulding
  add('swoodD', C(0.35, 0.5, 0.9, 12), [dx, 0.5, dz], undefined, thin); // pedestal
  add('swoodD', C(1.3, 1.4, 0.12, 14), [dx, 0.06, dz], undefined, thin);
  for (let i = 0; i < 4; i++) add('swoodD', B(0.3, 0.2, 2.8), [dx, 0.15, dz], [0, i * Math.PI / 4, 0], thin); // carved feet
  add('velvet', C(1.4, 1.4, 0.02, 28), [dx, 1.2, dz], undefined, tiny); // round runner
  add('gold', new THREE.TorusGeometry(1.4, 0.03, 4, 28).rotateX(Math.PI / 2), [dx, 1.21, dz], undefined, tiny);
  const nChairs = 8, plates = []; // where each plate's top is, and which way its seat lies
  for (let i = 0; i < nChairs; i++) {
    const a = i / nChairs * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    // Place setting: plate, cup and a folded napkin, all facing the seat.
    add('white', C(0.32, 0.26, 0.03, 14), [dx + ca * 2.3, 1.21, dz + sa * 2.3], undefined, thin); plates.push({ x: dx + ca * 2.3, y: 1.225, z: dz + sa * 2.3, a });
    add('red', C(0.09, 0.08, 0.22, 10), [dx + Math.cos(a + 0.22) * 2.15, 1.3, dz + Math.sin(a + 0.22) * 2.15], undefined, thin);
    add('pine', B(0.3, 0.03, 0.18), [dx + Math.cos(a - 0.22) * 2.2, 1.21, dz + Math.sin(a - 0.22) * 2.2], [0, -a, 0], tiny);
    // Chair: seat, legs, padded cushion and a tall back on the outside, turned to face the table.
    const r = 3.85, ry = Math.PI / 2 - a, chx = dx + ca * r, chz = dz + sa * r;
    P('swoodD', B(1, 0.12, 1), chx, chz, ry, 0, 0.62, 0, thin);
    for (const lx of [-0.4, 0.4]) for (const lz of [-0.4, 0.4]) P('swoodD', B(0.1, 0.6, 0.1), chx, chz, ry, lx, 0.3, lz, tiny);
    P('swoodD', B(1, 1.3, 0.12), chx, chz, ry, 0, 1.3, 0.45, thin);
    P('velvet', B(0.85, 0.08, 0.85), chx, chz, ry, 0, 0.72, 0, { wob: 0.02, inkT: 0.015 });
    // Solid: a seat low enough to jump onto, and the tall back as small blocks in a row, as some chairs stand at an angle.
    solid(chx, chz, 1, 1, 0.76);
    for (const o of [-0.38, 0, 0.38]) solid(chx + ca * 0.45 - sa * o, chz + sa * 0.45 + ca * o, 0.12 + 0.26 * Math.abs(sa), 0.12 + 0.26 * Math.abs(ca), 1.95);
  }
  yield;
  add('gold', C(0.3, 0.35, 0.1, 12), [dx, 1.26, dz], undefined, thin);
  for (const s of [-0.18, 0, 0.18]) {
    add('white', C(0.05, 0.05, 0.5 + Math.abs(s), 8), [dx + s, 1.55 + Math.abs(s) / 2, dz], undefined, tiny);
    add('glow', S(0.05, 6, 4).scale(1, 1.8, 1), [dx + s, 1.85 + Math.abs(s), dz], undefined, tiny);
  }
  for (let i = 0; i < 9; i++) add('pine', S(0.14, 6, 4), [dx + Math.cos(i * 0.7) * 0.5, 1.28, dz + Math.sin(i * 0.7) * 0.5], undefined, tiny);
  yield;
  for (let i = 0; i < 5; i++) add(['red', 'gold'][i % 2], S(0.06, 6, 4), [dx + Math.cos(i * 1.26 + 0.3) * 0.6, 1.34, dz + Math.sin(i * 1.26 + 0.3) * 0.6], undefined, tiny);
  for (let i = 0; i < 4; i++) solid(dx, dz, tR * 2 * [0.98, 0.9, 0.72, 0.45][i] , tR * 2 * [0.45, 0.72, 0.9, 0.98][i], 1.19);

  // --- Kitchen corner on the left wall: counter, stove with a kettle, cookie tray, jars ---
  const kx = -RW + 0.85;
  add('swoodL', B(1.7, 1.0, 8), [kx, 0.5, z0 - 5.5], undefined, { wob: 0.01 });
  yield;
  add('white', B(1.8, 0.1, 8.1), [kx, 1.05, z0 - 5.5], undefined, thin);
  for (let i = 0; i < 4; i++) {
    add('swoodD', B(0.05, 0.75, 1.8), [kx + 0.86, 0.5, z0 - 2.4 - i * 2], undefined, thin);
    add('gold', S(0.06, 6, 4), [kx + 0.9, 0.8, z0 - 1.8 - i * 2], undefined, tiny);
  }
  add('black', B(1.7, 1.0, 2), [kx, 0.5, z0 - 11], undefined, { wob: 0.01 });
  yield;
  add('steel', B(1.75, 0.08, 2.05), [kx, 1.04, z0 - 11], undefined, thin);
  add('black', B(0.06, 0.6, 1.2), [kx + 0.86, 0.5, z0 - 11], undefined, thin);
  add('gold', B(0.05, 0.06, 1), [kx + 0.9, 0.85, z0 - 11], undefined, tiny);
  yield;
  for (const [ox, oz] of [[-0.35, -0.5], [0.35, -0.5], [-0.35, 0.5], [0.35, 0.5]]) add('dark', C(0.25, 0.25, 0.04, 12), [kx + ox, 1.1, z0 - 11 + oz], undefined, tiny);
  add('red', S(0.3, 12, 8).scale(1, 0.85, 1), [kx + 0.35, 1.36, z0 - 10.5], undefined, thin);
  add('black', new THREE.TorusGeometry(0.2, 0.03, 5, 10, Math.PI), [kx + 0.35, 1.55, z0 - 10.5], undefined, tiny);
  yield;
  add('red', C(0.04, 0.07, 0.3, 6).rotateZ(Math.PI / 2.6), [kx + 0.7, 1.4, z0 - 10.5], undefined, tiny);
  add('steel', B(1.0, 0.04, 1.4), [kx + 0.1, 1.12, z0 - 6], undefined, thin);
  for (let i = 0; i < 9; i++) add(i % 3 ? 'bear' : 'gold', C(0.13, 0.13, 0.04, 10), [kx - 0.25 + (i % 3) * 0.33, 1.16, z0 - 6.45 + Math.floor(i / 3) * 0.45], undefined, tiny);
  yield;
  add('swoodD', B(0.5, 0.06, 6), [-RW + 0.25, 2.6, z0 - 5.5], undefined, thin); // shelf
  [['red', 0], ['white', 1], ['pine', 2], ['gold', 3], ['blue', 4]].forEach(([k, i]) => {
    add('glass', C(0.16, 0.16, 0.45, 10), [-RW + 0.3, 2.86, z0 - 3.2 - i * 1.1], undefined, thin);
    add(k, C(0.17, 0.17, 0.08, 10), [-RW + 0.3, 3.13, z0 - 3.2 - i * 1.1], undefined, tiny);
  });
  solids.push([-RW, kx + 0.95, z0 - 12.1, z0 - 1.4]);
  // Kitchen details: tiled backsplash, upper cabinets, a sink, hanging pans and utensils, baking things.
  const kz = z0 - 6.75;
  add('tile', B(0.06, 1.4, 10.6), [-RW + 0.05, 1.8, kz], undefined, { wob: 0, ink: false });
  add('swoodD', B(0.9, 1.6, 4.4), [-RW + 0.47, 4.4, z0 - 8.5], undefined, { wob: 0.01 });
  yield;
  for (let i = 0; i < 2; i++) {
    add('swoodL', B(0.05, 1.35, 2), [-RW + 0.94, 4.4, z0 - 9.6 + i * 2.2], undefined, thin);
    add('gold', S(0.06, 6, 4), [-RW + 0.98, 4.0, z0 - 8.75 + i * 0.5], undefined, tiny);
  }
  add('swoodD', B(0.9, 0.1, 4.6), [-RW + 0.47, 5.25, z0 - 8.5], undefined, thin);
  // Sink with a curved tap, set into the counter.
  add('steel', B(1.1, 0.06, 1.3), [kx, 1.11, z0 - 3.4], undefined, thin);
  yield;
  add('dark', B(0.9, 0.04, 1.1), [kx, 1.13, z0 - 3.4], undefined, tiny);
  add('steel', C(0.05, 0.05, 0.5, 8), [kx - 0.6, 1.35, z0 - 3.4], undefined, tiny);
  add('steel', new THREE.TorusGeometry(0.2, 0.045, 5, 10, Math.PI).rotateY(Math.PI / 2).rotateX(0), [kx - 0.4, 1.6, z0 - 3.4], [0, Math.PI / 2, 0], tiny);
  yield;
  for (const s of [-1, 1]) add('red', C(0.05, 0.05, 0.08, 8), [kx - 0.6, 1.2, z0 - 3.4 + s * 0.2], undefined, tiny);
  // Pot rail with hanging pans and utensils over the stove.
  add('gold', C(0.03, 0.03, 3, 8).rotateX(Math.PI / 2), [-RW + 0.35, 3.6, z0 - 11], undefined, thin);
  for (let i = 0; i < 3; i++) {
    const pz = z0 - 12.1 + i * 1.1, pr = 0.22 + i * 0.05;
    add('dark', C(0.012, 0.012, 0.4, 4), [-RW + 0.35, 3.4, pz], undefined, tiny);
    add('copper', C(pr, pr * 0.85, 0.07, 14).rotateZ(Math.PI / 2), [-RW + 0.2, 3.2 - pr, pz], undefined, thin);
    add('swoodD', C(0.035, 0.035, 0.4, 6), [-RW + 0.3, 3.3, pz], undefined, tiny);
  }
  yield;
  for (const [i, k] of [[0, 'swoodL'], [1, 'steel'], [2, 'swoodL']]) add(k, C(0.03, 0.03, 0.6, 6), [-RW + 0.35, 3.25, z0 - 9.8 + i * 0.25], undefined, tiny);
  // Mixing bowl with a wooden spoon, a rolling pin, a crock of utensils and a little gingerbread house.
  add('white', new THREE.SphereGeometry(0.35, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI), [kx + 0.1, 1.45, z0 - 8.3], undefined, thin);
  add('bear', C(0.3, 0.3, 0.03, 14), [kx + 0.1, 1.38, z0 - 8.3], undefined, tiny);
  yield;
  add('swoodL', C(0.03, 0.03, 0.7, 6), [kx + 0.05, 1.55, z0 - 8.2], [0.5, 0, 0.3], tiny);
  add('swoodL', C(0.08, 0.08, 0.8, 10).rotateX(Math.PI / 2), [kx + 0.35, 1.18, z0 - 7.4], undefined, thin);
  for (const s of [-1, 1]) add('swoodD', C(0.03, 0.03, 0.2, 6).rotateX(Math.PI / 2), [kx + 0.35, 1.18, z0 - 7.4 + s * 0.5], undefined, tiny);
  yield;
  add('red', C(0.16, 0.14, 0.4, 10), [kx - 0.35, 1.3, z0 - 9.4], undefined, thin);
  for (let i = 0; i < 4; i++) add(i % 2 ? 'steel' : 'swoodL', C(0.025, 0.025, 0.55, 5), [kx - 0.35 + (i - 1.5) * 0.05, 1.6, z0 - 9.4], [0, 0, (i - 1.5) * 0.12], tiny);
  add('bear', B(0.5, 0.3, 0.45), [kx - 0.2, 1.25, z0 - 4.9], undefined, thin);
  yield;
  add('white', B(0.62, 0.05, 0.38).rotateX(0.75), [kx - 0.2, 1.5, z0 - 4.9 - 0.12], undefined, tiny);
  add('white', B(0.62, 0.05, 0.38).rotateX(-0.75), [kx - 0.2, 1.5, z0 - 4.9 + 0.12], undefined, tiny);
  for (const s of [-1, 1]) add(s < 0 ? 'red' : 'pine', S(0.04, 6, 4), [kx + 0.06, 1.22, z0 - 4.9 + s * 0.12], undefined, tiny);
  // Milk bottles on the counter and oven mitts on the stove.
  yield;
  for (let i = 0; i < 2; i++) {
    add('white', C(0.1, 0.12, 0.38, 10), [kx - 0.5, 1.3, z0 - 9.05 + i * 0.3], undefined, thin);
    add('red', C(0.07, 0.07, 0.05, 8), [kx - 0.5, 1.51, z0 - 9.05 + i * 0.3], undefined, tiny);
  }
  for (const s of [-1, 1]) add('red', B(0.08, 0.45, 0.25), [kx + 0.9, 0.7, z0 - 11 + s * 0.35], undefined, { wob: 0.03, inkT: 0.015 });

  // Fridge, china hutch, clock and pantry on the front wall, and a kitchen island.
  const kitchenCarrots = buildKitchenExtras(add, room, solids, RW, z0, plates);

  // --- Bookshelves, Santa's desk with the Nice List, and a coat rack (front right) ---
  for (const sz of [z0 - 4.5, z0 - 9]) {
    const sx = RW - 0.55;
    add('swoodD', B(1, 6, 4.2), [sx, 3, sz], undefined, { wob: 0.01 });
    for (let r = 0; r < 5; r++) {
      add('dark', B(0.05, 0.95, 3.8), [sx - 0.45, 0.85 + r * 1.15, sz], undefined, tiny);
      add('books', B(0.7, 0.85, 3.7), [sx - 0.2, 0.8 + r * 1.15, sz], undefined, { wob: 0, ink: false, uv: false });
      add('swoodD', B(0.95, 0.08, 4), [sx - 0.05, 0.33 + r * 1.15, sz], undefined, tiny);
    }
    solid(sx, sz, 1.1, 4.3);
  }
  const ex = 14.5, ez = z0 - 8; // lined up with the office's back doorway, which the list's roll blocks
  add('swoodD', B(3.4, 0.15, 1.8), [ex, 1.05, ez], undefined, { wob: 0.01 });
  yield;
  for (const s of [-1, 1]) add('swoodD', B(0.8, 1, 1.6), [ex + s * 1.25, 0.5, ez], undefined, { wob: 0.01 });
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) add('gold', S(0.05, 6, 4), [ex + s * 1.25, 0.3 + i * 0.4, ez + 0.82], undefined, tiny);
  // The Nice List: one continuous scroll. It starts at a wooden roller on the desk, runs off the back
  // edge, stretches straight across the office floor and ends in a giant roll of unread names that plugs the doorway.
  const LW = 3.4;
  add('swoodL', C(0.06, 0.06, LW + 0.1, 8).rotateZ(Math.PI / 2), [ex, 1.19, ez + 0.6], undefined, thin);
  yield;
  {
    const pts = [], seg = (z0p, y0p, z1p, y1p, n) => { for (let i = pts.length ? 1 : 0; i <= n; i++) pts.push([z0p + (z1p - z0p) * i / n, y0p + (y1p - y0p) * i / n]); };
    seg(ez + 0.6, 1.14, ez - 0.88, 1.14, 6);
    for (let i = 1; i <= 6; i++) { const t = i / 6 * Math.PI / 2; pts.push([ez - 0.88 - Math.sin(t) * 0.1, 1.04 + Math.cos(t) * 0.1]); }
    const last = pts[pts.length - 1];
    seg(last[0], last[1], ez - 1.25, 0.15, 8);
    for (let i = 1; i <= 4; i++) { const t = i / 4; pts.push([ez - 1.25 - t * 0.3, 0.15 - 0.13 * Math.sin(t * Math.PI / 2)]); }
    const zE = crossZ, R = 1.05, r1 = 0.2, turns = 10;
    seg(pts[pts.length - 1][0], 0.02, zE, 0.02, 30);
    for (let i = 1; i <= turns * 28; i++) {
      const f = i / (turns * 28), phi = f * turns * Math.PI * 2, r = R - (R - r1) * f;
      pts.push([zE - Math.sin(phi) * r, R + 0.02 - Math.cos(phi) * r]);
    }
    const pos = [], uv = [], idx = [];
    let len = 0;
    pts.forEach(([z, y], i) => {
      if (i) len += Math.hypot(z - pts[i - 1][0], y - pts[i - 1][1]);
      pos.push(-LW / 2, y, z, LW / 2, y, z); uv.push(0, len / (LW * 2), 1, len / (LW * 2));
      if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    add('list', g, [ex, 0, 0], undefined, { wob: 0, ink: false, uv: false });
    solid(ex, zE, doorW + 0.4, R * 2 + 0.4); // the roll fills the doorway: no way through
  }
  add('black', C(0.12, 0.1, 0.18, 10), [ex + 1, 1.2, ez - 0.3], undefined, thin); // inkwell
  add('white', new THREE.ConeGeometry(0.06, 0.8, 6), [ex + 1.05, 1.55, ez - 0.25], [0, 0, -0.3], { wob: 0.02, inkT: 0.01 }); // quill
  add('gold', C(0.18, 0.18, 0.05, 10), [ex + 0.9, 1.15, ez + 0.4], undefined, tiny);
  add('white', C(0.06, 0.06, 0.4, 8), [ex + 0.9, 1.37, ez + 0.4], undefined, tiny);
  yield;
  add('glow', S(0.05, 6, 4).scale(1, 1.8, 1), [ex + 0.9, 1.63, ez + 0.4], undefined, tiny);
  // Desk chair.
  add('velvet', B(1.1, 0.25, 1.1), [ex, 0.6, ez + 1.6], undefined, { wob: 0.02 });
  add('velvet', B(1.1, 1.4, 0.25), [ex, 1.3, ez + 2.1], undefined, { wob: 0.02 });
  yield;
  for (const lx of [-0.45, 0.45]) for (const lz of [-0.45, 0.45]) add('swoodD', B(0.1, 0.5, 0.1), [ex + lx, 0.25, ez + 1.6 + lz], undefined, tiny);
  solid(ex, ez + 0.4, 3.6, 3.6, 1.14);
  // Coat rack by the door with Santa's coat, belt and boots.
  const cx = 8, cz3 = z0 - 2.2;
  add('swoodD', C(0.08, 0.1, 4.2, 8), [cx, 2.1, cz3], undefined, thin);
  add('swoodD', C(0.6, 0.65, 0.1, 10), [cx, 0.05, cz3], undefined, thin);
  yield;
  for (let i = 0; i < 4; i++) add('gold', C(0.03, 0.03, 0.4, 5).rotateZ(Math.PI / 2.7), [cx + Math.cos(i * 1.57) * 0.15, 3.9, cz3 + Math.sin(i * 1.57) * 0.15], [0, i * 1.57, 0], tiny);
  add('red', C(0.35, 0.65, 1.9, 12), [cx, 2.75, cz3 + 0.25], undefined, { wob: 0.03 });
  add('white', new THREE.TorusGeometry(0.62, 0.1, 6, 14).rotateX(Math.PI / 2), [cx, 1.85, cz3 + 0.25], undefined, thin);
  yield;
  add('white', B(0.2, 1.8, 0.15), [cx, 2.75, cz3 + 0.88], [-0.17, 0, 0], thin);
  add('black', new THREE.TorusGeometry(0.55, 0.08, 5, 14).rotateX(Math.PI / 2), [cx, 2.3, cz3 + 0.25], undefined, tiny);
  add('gold', B(0.3, 0.25, 0.08), [cx, 2.3, cz3 + 0.82], [-0.15, 0, 0], thin);
  yield;
  add('red', new THREE.ConeGeometry(0.3, 0.8, 10), [cx + 0.35, 4.2, cz3], [0, 0, -0.4], { wob: 0.03 });
  add('white', S(0.12), [cx + 0.7, 4.5, cz3], undefined, thin);
  for (const s of [-1, 1]) {
    boot(cx + 0.9 + s * 0.3, cz3 + 0.6, s * 0.12, 1);
  }
  solid(cx + 0.4, cz3 + 0.4, 2, 1.8);

  // --- Snowy night windows on both side walls ---
  yield;
  for (const s of [-1, 1]) for (const z of [z1 + 12, z1 + 30]) {
    if (s < 0 && z === z1 + 30) continue; // the dining corner's wall keeps its chandelier light
    if (s > 0) continue; // the TV hangs there, and the bedroom's door is in the office's wall
    const wx2 = s * (RW - 0.05);
    add('night', B(0.05, 3.2, 2.6), [wx2, 3.6, z], undefined, { wob: 0, ink: false, uv: false });
    add('swoodD', B(0.25, 0.15, 2.9), [wx2, 3.6, z], undefined, tiny);
    add('swoodD', B(0.25, 3.4, 0.15), [wx2, 3.6, z], undefined, tiny);
    for (const y of [1.93, 5.27]) add('swoodD', B(0.35, 0.2, 3), [wx2, y, z], undefined, thin);
    for (const dz2 of [-1.4, 1.4]) add('swoodD', B(0.3, 3.5, 0.2), [wx2, 3.6, z + dz2], undefined, thin);
    for (const dz2 of [-1.3, 1.3]) add('velvet', B(0.15, 3.8, 0.7), [wx2 - s * 0.2, 3.5, z + dz2], undefined, { wob: 0.03 });
  }

  // --- Writing desk in the bedroom, against the divider wall ---
  buildBedroomDesk(add, solids, -10.4, z1 + 6.5);

  // --- White marble statue of Santa in the entrance hall ---
  buildSantaStatue(add, room, solids, 0, z1 + 29.6);
  yield;
  buildMuseum(add, solids, 0, z1 + 29.6, crossZ + 0.175);

  // --- Framed photos of Santa's travels, one in every room ---
  const hp = Math.PI / 2;
  hangPhotos(add, [
    [RW - 0.12, 4.2, z1 + 19, -hp], [RW - 0.12, 4.2, z1 + 25.5, -hp], [-RW + 0.12, 4.2, z1 + 5, hp], [-RW + 0.12, 4.2, z1 + 26.5, hp],
    [-9.3, 4.2, z1 + 6.5, -hp], [9.25, 4.2, crossZ - 0.2, Math.PI], [20.75, 4.2, crossZ + 0.2, 0], [-6.8, 4.2, z1 + 0.12, 0],
    [-11, 4.2, crossZ + 0.2, 0], [6.2, 4.2, z0 - 15, hp], [-8.8, 4.2, z1 + 6, hp], [-12, 4.2, crossZ - 0.2, Math.PI],
  ]);

  // --- Christmas decorations in every room ---
  yield* buildDecor(add, { RW, RH, z0, z1, crossZ });

  const cordHome = tiedJimbo.cords.position.clone(), tapeHome = tiedJimbo.tape.position.clone();
  const jimboWorld = new THREE.Vector3();
  let t = 0, jimboFree = false;
  return { dinner, kitchenCarrots,
    jimboNear(p, ray) {
      jimbo.getWorldPosition(jimboWorld); jimboWorld.y += 0.45;
      if (p.distanceTo(jimboWorld) > 3.1) return false;
      return !ray || ray.direction.dot(jimboWorld.clone().sub(ray.origin).normalize()) > 0.55;
    },
    jimboTarget(out) { jimbo.getWorldPosition(out); out.y += 0.45; return out; },
    setJimboFreed(on) {
      jimboFree = !!on;
      jimbo.visible = !jimboFree;
      tiedJimbo.cords.visible = tiedJimbo.tape.visible = !jimboFree;
      if (!jimboFree) {
        tiedJimbo.cords.position.copy(cordHome); tiedJimbo.cords.rotation.set(0, 0, 0); tiedJimbo.cords.scale.setScalar(1);
        tiedJimbo.tape.position.copy(tapeHome); tiedJimbo.tape.rotation.z = 0.08; tiedJimbo.tape.scale.setScalar(1);
      }
    },
    animateJimbo(k) {
      k = Math.max(0, Math.min(1, k)); jimboFree = false;
      // First loosen and lift the knot, then peel the tape sideways from his mouth.
      // The player's hand works the knot (0.13-0.36), pulls the rope away (0.36-0.5), then peels the tape (0.63-0.9).
      const sm = (a, b) => { const u = Math.max(0, Math.min(1, (k - a) / (b - a))); return u * u * (3 - 2 * u); };
      const wiggle = k > 0.13 && k < 0.36 ? Math.sin(k * 140) * 0.06 : 0;
      const untie = 0.18 * sm(0.13, 0.36) + 0.82 * sm(0.36, 0.5), peel = sm(0.63, 0.9);
      tiedJimbo.cords.visible = untie < 0.98;
      tiedJimbo.cords.position.copy(cordHome).add(new THREE.Vector3(0, untie * 0.2, untie * 0.18));
      tiedJimbo.cords.rotation.z = untie * 1.1 + wiggle; tiedJimbo.cords.scale.setScalar(1 + untie * 0.35);
      tiedJimbo.tape.visible = peel < 0.98;
      tiedJimbo.tape.position.copy(tapeHome).add(new THREE.Vector3(peel * 0.42, peel * 0.13, peel * 0.12));
      tiedJimbo.tape.rotation.z = 0.08 + peel * 1.5; tiedJimbo.tape.scale.set(1 - peel * 0.65, 1, 1);
    },
    // shown: 0..1, how much of the furniture is still there (the fireplace and tree lights dim with it).
    update(dt, shown = 1) {
      t += dt;
      if (shown <= 0) { treeLight.intensity = fireLight.intensity = 0; return; }
      for (const f of flames) {
        const k = 0.85 + 0.15 * Math.sin(t * f.sp2 + f.ph) + 0.08 * Math.sin(t * 17 + f.ph * 2);
        f.sp.scale.set(f.w * (0.9 + 0.1 * Math.sin(t * 9 + f.ph)), f.h * k, 1);
        f.sp.position.set(f.x + Math.sin(t * 3 + f.ph) * 0.04, 0.6, f.z);
        f.sp.material.opacity = 0.75 + 0.25 * Math.sin(t * 11 + f.ph);
      }
      for (const m of embers) {
        m.t += dt;
        if (m.t > m.life) { m.t = 0; m.x = (Math.random() - 0.5) * 0.8; }
        m.e.position.set(m.x + m.vx * m.t * 2 + Math.sin(m.t * 5) * 0.05, 0.8 + m.t * 1.4, fz + m.vz * m.t);
        m.e.material.opacity = 1 - m.t / m.life;
      }
      bulbMats.forEach((m, i) => { const k = 0.55 + 0.45 * Math.max(0, Math.sin(t * 2.2 + i * 1.3)); m.color.setHex(BULB_COLS[i]).multiplyScalar(0.45 + 0.55 * k); });
      haloMat.opacity = 0.65 + 0.2 * Math.sin(t * 3.1);
      treeLight.intensity = (10 + Math.sin(t * 2.2) * 2) * shown;
      fireLight.intensity = (30 + Math.sin(t * 11) * 4 + Math.sin(t * 27) * 3) * shown;
      if (jimboFree) tiedJimbo.cords.visible = tiedJimbo.tape.visible = false;
    },
  };
}
