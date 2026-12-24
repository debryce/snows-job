import * as THREE from 'three';
import { makeFannyPack } from './fannypack.js';
import { CLOTHES, clothesModel } from './clothes.js';
import { coinGeo, drawCoin } from './chocolatecoins.js';
import { WEAPONS } from './weapons.js';
import { weaponInHand, isGripped, weaponDisplay } from './weaponmodels.js';

// Models shown in the first-person hand, by inventory name. Every item the player can carry needs one: the ones not
// here (carrot, stick, string, keys, weapons...) are built in hand.js. Adding a name here is all it takes.
// Hand space: the fist wraps round the x axis at y -0.031, z -0.036; -x is the thumb side.
// hand.js adds the ink outline, except to parts marked noInk.

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// A long curved fang: ivory tip, yellowed and cracked toward a raw pink root, a scrap of string still tied round it.
export function tooth() {
  const g = new THREE.Group(), L = 0.17;
  const map = canvasTex(128, 256, (c) => { // bottom of the canvas = root
    const gr = c.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#fffbe8'); gr.addColorStop(0.55, '#f3e8c4'); gr.addColorStop(0.85, '#d3b276'); gr.addColorStop(0.9, '#b9786a'); gr.addColorStop(1, '#9c4a4a');
    c.fillStyle = gr; c.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 16; i++) { // growth lines and cracks
      const x = (i * 41) % 128, y = 70 + (i * 53) % 110;
      c.strokeStyle = i % 3 ? 'rgba(150,115,60,.3)' : 'rgba(90,60,30,.5)'; c.lineWidth = i % 3 ? 2 : 1.5;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + 4, y + 18); c.lineTo(x - 2, y + 40); c.stroke();
    }
  });
  const prof = [[0.001, 0], [0.017, 0.002], [0.021, 0.012], [0.0215, 0.035], [0.0195, 0.07], [0.015, 0.105], [0.0095, 0.138], [0.004, 0.162], [0.0004, L]];
  const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 16);
  const p = geo.attributes.position, bend = (y) => (y / L) ** 2 * 0.032;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + Math.sin(Math.atan2(z, x) * 3 + y * 30) * 0.035;
    p.setXYZ(i, x * k + bend(y), y, z * k * 0.85);
  }
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.4 })));
  const cord = new THREE.MeshStandardMaterial({ color: 0xd7b477, roughness: 0.95 });
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.0195, 0.002, 6, 20).rotateX(Math.PI / 2 + (i - 1) * 0.1).scale(1, 1, 0.87), cord);
    m.position.set(bend(0.08), 0.076 + i * 0.004, 0); m.userData.noInk = true; g.add(m);
  }
  g.rotation.z = -Math.PI / 2; // tip away from the thumb
  g.position.set(-0.05, 0, 0);
  return g;
}

// Smooth shading for a lathe shape, with no pinched star at its two ends and no crease where it closes.
function latheNormals(geo, rows, segments) {
  geo.computeVertexNormals();
  const n = geo.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let j = 0; j < rows; j++) {
    const last = segments * rows + j;
    a.fromBufferAttribute(n, j).add(b.fromBufferAttribute(n, last)).normalize();
    n.setXYZ(j, a.x, a.y, a.z); n.setXYZ(last, a.x, a.y, a.z);
  }
  for (let i = 0; i <= segments; i++) { n.setXYZ(i * rows, 0, -1, 0); n.setXYZ(i * rows + rows - 1, 0, 1, 0); }
}
const MALLOW_SEGMENTS = 32;
// A fat puffy marshmallow with a dusting of sugar.
export function makeMarshmallow() {
  const r = 0.036, h = 0.056, flat = r - 0.012, half = [];
  for (let i = 0; i < 5; i++) half.push([flat * i / 5, h / 2 + 0.0016 * (1 - (i / 5) ** 2)]); // gently domed ends
  for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI / 2; half.push([flat + Math.sin(a) * 0.012, h / 2 - 0.012 + Math.cos(a) * 0.012]); }
  const pts = [...half.map(([x, y]) => new THREE.Vector2(x, -y)), ...half.reverse().map(([x, y]) => new THREE.Vector2(x, y))];
  const geo = new THREE.LatheGeometry(pts, MALLOW_SEGMENTS), p = geo.attributes.position, uv = geo.attributes.uv;
  const along = [0]; // the sugar is spread evenly from end to end
  for (let i = 1; i < pts.length; i++) along.push(along[i - 1] + pts[i].distanceTo(pts[i - 1]));
  for (let i = 0; i < uv.count; i++) uv.setY(i, along[i % pts.length] / along[pts.length - 1]);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + Math.sin(Math.atan2(z, x) * 3 + y * 40) * 0.035;
    p.setXYZ(i, x * k, y, z * k);
  }
  latheNormals(geo, pts.length, MALLOW_SEGMENTS);
  const map = canvasTex(128, 128, (c) => {
    c.fillStyle = '#f3e9dc'; c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 260; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,255,.8)' : 'rgba(205,185,165,.35)'; c.fillRect((i * 47) % 128, 14 + (i * 83) % 98, 2, 2); } // none at the very ends, where it would smear
  });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 1 })));
  return g;
}

// What the six marshmallows turn into: they circle in and squash together into one huge lumpy marshmallow.
const FORM = 1.7;
let bigMallow = null, formT = FORM;
function bigMarshmallow(track = true) {
  const g = new THREE.Group(), one = makeMarshmallow(), big = new THREE.Group(), bits = [];
  const body = one.clone(), mesh = body.children[0]; mesh.geometry = mesh.geometry.clone();
  const p = mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { // soft bulges where the six of them stuck together
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 0.96 + Math.abs(Math.cos(a * 1.5 + (y > 0 ? 0.5 : 0))) * 0.1;
    p.setXYZ(i, x * k, y * (1 + Math.cos(a * 3) * 0.03 * THREE.MathUtils.smoothstep(Math.hypot(x, z), 0.004, 0.036)), z * k); // the ends stay smooth in the middle
  }
  latheNormals(mesh.geometry, p.count / (MALLOW_SEGMENTS + 1), MALLOW_SEGMENTS);
  body.scale.setScalar(1.95); big.add(body); g.add(big);
  for (let i = 0; i < 6; i++) { const b = new THREE.Group(); b.add(one.clone()); b.visible = false; g.add(b); bits.push(b); }
  if (track) bigMallow = { big, bits };
  return g;
}
export function makeBigMarshmallow() { return bigMarshmallow(false); }
export function formBigMarshmallow() { formT = 0; }
export function updateBigMarshmallow(dt) {
  if (formT >= FORM || !bigMallow) return;
  formT = Math.min(FORM, formT + dt);
  const { big, bits } = bigMallow, k = THREE.MathUtils.smoothstep(formT, 0.45, 1.2), done = formT >= 1.2;
  bits.forEach((b, i) => {
    const a = i / 6 * Math.PI * 2 + k * k * 7, r = 0.105 * (1 - k) + 0.012;
    b.visible = !done; b.position.set(Math.cos(a) * r, Math.sin(a * 2) * 0.03 * (1 - k), Math.sin(a) * r);
    b.rotation.set(a, k * 5 + i, 0); b.scale.setScalar(0.62 + k * 0.25);
  });
  const s = THREE.MathUtils.clamp((formT - 1.05) / 0.65, 0, 1);
  big.visible = s > 0;
  const pop = 1 + Math.sin(s * Math.PI * 3) * 0.22 * (1 - s); // swells up and wobbles
  big.scale.set(pop * Math.min(1, 0.6 + s * 2), (2 - pop) * Math.min(1, 0.6 + s * 2), pop * Math.min(1, 0.6 + s * 2));
}

// Pulling string: several slightly uneven loops in a small bundle, with a free end hanging down.
const cordMat = () => new THREE.MeshStandardMaterial({ color: 0xd7b477, roughness: 0.95 });
const cordOf = (points, radius, closed, cord) => new THREE.Mesh(new THREE.TubeGeometry(
  new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed), closed ? 40 : 28, radius, 6, closed), cord);
export function stringCoil() {
  const g = new THREE.Group(), cord = cordMat();
  for (let k = 0; k < 4; k++) {
    const pts = [];
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2;
      pts.push([Math.cos(a) * (0.039 + k * 0.0015), Math.sin(a) * (0.027 + k * 0.001), (k - 1.5) * 0.004 + Math.sin(a * 3 + k) * 0.0015]);
    }
    g.add(cordOf(pts, 0.0027, true, cord));
  }
  g.add(cordOf([[0.034, -0.012, 0], [0.06, -0.045, 0.004], [0.045, -0.09, 0.008], [0.075, -0.135, 0.012]], 0.0025, false, cord));
  return g;
}
// One short, frayed scrap of it.
function stringPiece(cord = cordMat()) {
  const g = new THREE.Group();
  g.add(cordOf([[-0.045, 0.004, 0], [-0.022, 0.014, 0.006], [0.002, -0.006, -0.004], [0.02, 0.008, 0.005], [0.043, -0.004, 0]], 0.0028, false, cord));
  for (const s of [-1, 1]) for (const k of [-1, 0, 1]) g.add(cordOf([[s * 0.043, 0, 0], [s * 0.05, k * 0.003, 0.001], [s * 0.057, k * 0.007, k * 0.002]], 0.0009, false, cord));
  return g;
}
// The ten scraps whirl round and wind themselves up into the one long string.
const WIND = 1.9, SCRAPS = 10;
let winding = null, windT = WIND;
function longString() {
  const g = new THREE.Group(), coil = stringCoil(), one = stringPiece(), bits = [];
  g.add(coil);
  for (let i = 0; i < SCRAPS; i++) { const b = new THREE.Group(); b.add(one.clone()); b.visible = false; g.add(b); bits.push(b); }
  winding = { coil, bits };
  return g;
}
export function formLongString() { windT = 0; }
export function updateLongString(dt) {
  if (windT >= WIND || !winding) return;
  windT = Math.min(WIND, windT + dt);
  const { coil, bits } = winding;
  bits.forEach((b, i) => { // each goes in just after the one before
    const k = THREE.MathUtils.smoothstep(windT, 0.3 + i * 0.05, 1.0 + i * 0.05), a = i / SCRAPS * Math.PI * 2 + k * k * 9;
    b.visible = k < 1;
    b.position.set(Math.cos(a) * (0.1 - k * 0.061), Math.sin(a) * (0.085 - k * 0.058), Math.sin(a * 2 + i) * 0.03 * (1 - k));
    b.rotation.set(0, (1 - k) * i, a + Math.PI / 2); b.scale.setScalar(0.75 - k * 0.35);
  });
  const grow = THREE.MathUtils.smoothstep(windT, 0.7, 1.4), s = THREE.MathUtils.clamp((windT - 1.4) / 0.5, 0, 1);
  coil.visible = grow > 0;
  const pop = 1 + Math.sin(s * Math.PI * 3) * 0.2 * (1 - s); // pulled tight, with a wobble
  coil.rotation.z = (1 - grow) * -7;
  coil.scale.set(Math.max(0.01, grow) * pop, Math.max(0.01, grow) * (2 - pop), Math.max(0.01, grow));
}

function coin() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(coinGeo(0).scale(0.36, 0.36, 0.36), new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, (c) => drawCoin(c, 128)), roughness: 0.32, metalness: 0.35, emissive: 0x3a2600 })));
  return g;
}

function fannyPack() {
  const g = makeFannyPack(); // has its own outline
  g.traverse((o) => { o.userData.noInk = true; });
  g.scale.setScalar(0.2);
  return g;
}

// [model, position, rotation] in hand space.
const ITEMS = {
  "Yeti's Tooth": [tooth, [0.002, -0.031, -0.036], [0, -0.12, 0.08]],
  Marshmallow: [makeMarshmallow, [-0.032, -0.034, -0.098], [0.5, 0, -0.5]],
  'Big Marshmallow': [bigMarshmallow, [-0.045, -0.015, -0.125], [0.5, 0, -0.5]],
  String: [stringPiece, [-0.02, -0.036, -0.092], [0.2, 0.3, -0.35]],
  'Long String': [longString, [0.01, -0.04, -0.075], [-0.1, 0.15, -0.18]],
  'Chocolate Coins': [coin, [-0.03, -0.034, -0.095], [-0.3, -0.3, -0.5]],
  'Fanny Pack': [fannyPack, [0.0, -0.05, -0.06], [0.3, -0.3, -0.5]],
};

export function buildHeldItems(hand) {
  const models = new Map();
  for (const [name, [make, pos, rot]] of Object.entries(ITEMS)) {
    const g = new THREE.Group(); g.add(make());
    g.position.set(...pos); g.rotation.set(...rot); g.visible = false;
    hand.add(g); models.set(name, g);
  }
  // Weapons and potions are built the first time they're held and have their own outlines. `weapon` ones go in the closed fist.
  for (const name of Object.keys(WEAPONS)) {
    const g = new THREE.Group(); g.visible = false;
    g.position.set(-0.03, 0.0, -0.1); g.rotation.set(0.1, -0.35, -0.45);
    g.userData.weapon = isGripped(name);
    g.userData.fill = () => { if (!g.children.length) g.add(weaponInHand(name)); };
    hand.add(g); models.set(name, g);
  }
  // Ammo boxes, carried in the open hand.
  for (const name of ['Marshmallows', 'Ice Spikes']) {
    const g = new THREE.Group(); g.visible = false;
    g.position.set(-0.03, 0.0, -0.1); g.rotation.set(0.1, -0.35, -0.45);
    g.userData.fill = () => { if (!g.children.length) g.add(weaponDisplay(name, 0.16)); };
    hand.add(g); models.set(name, g);
  }
  // Clothes are only built the first time they're held (one is made now, so the shader is ready).
  for (const name of Object.keys(CLOTHES)) {
    const g = new THREE.Group(); g.visible = false;
    g.position.set(-0.03, 0.0, -0.1); g.rotation.set(0.1, -0.35, -0.45);
    g.userData.fill = () => { if (!g.children.length) g.add(clothesModel(name, CLOTHES[name].slot === 'coat' || name === 'Red Cape' ? 0.23 : 0.18)); };
    if (name === 'Red Mittens') g.userData.fill();
    hand.add(g); models.set(name, g);
  }
  return models;
}
