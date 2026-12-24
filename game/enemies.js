import { struck, slowOf, passed } from './slow.js';
import * as THREE from 'three';
import { bake } from './bake.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt } from './terrain.js';
import { playBigThud, playWhoosh, playGrumble } from './sound.js';
import { chooseDeathPose, applyDeathPose } from './deathpose.js';

// The enemies from drawings,
// built as cartoon 3D figures with ink outlines. For now they just stand in a row and glare at the player.

const ink = new THREE.MeshBasicMaterial({ color: 0x141414, side: THREE.BackSide });
// Faceted low-poly look, like the pine trees: flat shading and a little random chunkiness.
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...extra });
const BLACK = mat(0x111111, { roughness: 0.4 });
const WHITE = mat(0xffffff, { roughness: 0.4 });

// Shift every vertex by a hash of where it sits, so shared corners move together and faces stay closed.
function chunk(geo, amount, seed) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  const h = (x) => { const s = Math.sin(x * 127.1 + seed * 311.7) * 43758.5453; return (s - Math.floor(s)) - 0.5; };
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = v.x * 3.1 + v.y * 5.3 + v.z * 7.7;
    p.setXYZ(i, v.x + h(k) * amount, v.y + h(k + 1.3) * amount, v.z + h(k + 2.7) * amount);
  }
  geo.computeVertexNormals();
  return geo;
}

function part(parent, geo, material, [x, y, z] = [0, 0, 0], k = 1.06, seed = 1, rough = 0.03) {
  const m = new THREE.Mesh(chunk(geo, rough, seed), material);
  m.position.set(x, y, z);
  const o = new THREE.Mesh(m.geometry, ink);
  o.scale.setScalar(k);
  m.add(o);
  parent.add(m);
  return m;
}
const gem = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);

// The current mob builder registers its few moving pivots directly. Avoid walking
// every outlined mesh after construction: startup already has plenty of geometry
// to build, while each mob only has a couple of parts that can idle.
let idlePartsBeingBuilt = null;
function idlePart(object, side = 0, kind = 'arm') {
  object.userData.idlePart = kind;
  object.userData.idleSide = side;
  idlePartsBeingBuilt?.push(object);
  return object;
}

// Big angry eyes: white faceted eyeball, black pupil, slanted brow above.
function eyes(parent, y, z, spread, r, tilt = 0.45, sclera = true) {
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(s * spread, y, z);
    parent.add(g);
    if (sclera) { const w = part(g, gem(r, 1), WHITE, [0, 0, 0], 1.12, 20 + s, 0.004); w.scale.z = 0.6; }
    const p = new THREE.Mesh(gem(r * (sclera ? 0.5 : 1), 0), BLACK);
    p.position.set(s * -r * 0.15, -r * 0.1, sclera ? r * 0.5 : 0);
    g.add(p);
    const b = part(g, new THREE.BoxGeometry(r * 2.6, r * 0.55, r * 0.5), BLACK, [0, r * 1.25, r * 0.4], 1.0, 30 + s, 0);
    b.rotation.z = s * tilt;
  }
}

export function buildPenguin({ asleep = false } = {}) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const black = mat(0x232a3a), belly = mat(0xf4f6f2), orange = mat(0xff8a1c);
  const trunk = part(body, gem(0.45, 1), black, [0, 0.6, 0], 1.04, 2, 0.06);
  trunk.scale.set(1, 1.3, 0.9);
  // Carry the white bib all the way down between the feet.  The old, shorter
  // patch exposed the navy body's lowest facet as a blue-looking spike.
  const tummy = part(body, gem(0.38, 1), belly, [0, 0.52, 0.16], 1.03, 3, 0.035);
  tummy.scale.set(0.9, 1.3, 0.84);
  for (const s of [-1, 1]) {
    // Flipper: a flat paddle tucked into the side, tapering toward the bottom.
    const wingGeo = gem(1, 1); wingGeo.scale(0.07, 0.34, 0.17);
    const wp = wingGeo.attributes.position;
    for (let i = 0; i < wp.count; i++) { const y = wp.getY(i); if (y < 0) wp.setZ(i, wp.getZ(i) * (1 + y * 1.6)); }
    const wing = part(body, wingGeo, black, [s * 0.41, 0.6, -0.02], 1.08, 4 + s, 0.01);
    wing.rotation.z = s * 0.22;
    idlePart(wing, s);
    // Webbed foot: three toes, flat on the snow.
    const fs = new THREE.Shape();
    fs.moveTo(-0.06, 0); fs.lineTo(0.06, 0); fs.lineTo(0.11, 0.17); fs.lineTo(0.06, 0.13); fs.lineTo(0.035, 0.2);
    fs.lineTo(0, 0.15); fs.lineTo(-0.035, 0.2); fs.lineTo(-0.06, 0.13); fs.lineTo(-0.11, 0.17); fs.closePath();
    const footGeo = new THREE.ExtrudeGeometry(fs, { depth: 0.04, bevelEnabled: false });
    footGeo.rotateX(Math.PI / 2); footGeo.translate(0, 0.04, 0);
    const foot = part(root, footGeo, orange, [s * 0.15, 0.005, 0.02], 1.08, 6 + s, 0.003);
    foot.rotation.y = s * 0.2;
    foot.userData.foot = true;
  }
  // Give the facial features one clear, faceted head surface to sit on.  Keeping
  // the face group close to that surface prevents the eyes, brows and beak from
  // looking like loose pieces when the penguin is viewed from the side.
  const head = part(body, gem(0.3, 1), black, [0, 0.98, 0.08], 1.04, 74, 0.035);
  head.scale.set(1.05, 0.92, 0.9);
  const face = new THREE.Group();
  face.position.set(0, 0.98, 0.34);
  body.add(face);
  if (asleep) { // closed lids: a curved line for each eye
    const lid = mat(0xc9d2e6);
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 10, Math.PI), lid);
      m.position.set(s * 0.14, 0.05, 0); m.rotation.z = Math.PI; face.add(m);
    }
  } else eyes(face, 0.035, 0, 0.14, 0.045, 0.5, false);
  const beak = part(face, new THREE.ConeGeometry(0.08, 0.18, 4), orange, [0, -0.075, 0.06], 1.1, 7, 0.01);
  beak.rotation.x = Math.PI / 2;
  return { root, body };
}

// Big polar bear on all fours.
export function buildBear() {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  root.scale.setScalar(1.35);
  const fur = mat(0xf2f5f8), shadow = mat(0xd5dde6);
  const trunk = part(body, gem(0.55, 1), fur, [0, 0.85, -0.1], 1.03, 2, 0.08);
  trunk.scale.set(0.95, 0.85, 1.6);
  const hump = part(body, gem(0.38, 1), fur, [0, 1.12, 0.3], 1.04, 3, 0.06);
  hump.scale.set(1, 0.8, 1.2);
  const legs = [];
  for (const [s, fz, i] of [[-1, 0.42, 0], [1, 0.42, 1], [-1, -0.58, 2], [1, -0.58, 3]]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.2, 0.72, fz); body.add(hip); legs.push({ hip }); // swings for walking
    // Shoulder / hip balls at the top of each leg: kept slim so the shoulders don't bulge out past the body.
    const front = fz > 0;
    const top = part(hip, gem(front ? 0.2 : 0.23, 1), fur, [front ? s * -0.01 : 0, 0, 0], 1.04, 5 + i, 0.02);
    top.scale.set(0.85, 1.1, 1);
    part(hip, new THREE.CylinderGeometry(0.17, 0.14, 0.62, 7), fur, [s * 0.01, -0.37, 0], 1.05, 20 + i, 0.015);
    const paw = part(hip, gem(0.16, 1), shadow, [s * 0.01, -0.66, 0.05], 1.06, 9 + i, 0.01);
    paw.scale.set(1, 0.42, 1.25);
  }
  const neck = new THREE.Group();
  idlePart(neck, 0, 'head');
  neck.position.set(0, 1.0, 0.75);
  body.add(neck);
  const head = part(neck, gem(0.3, 1), fur, [0, 0.02, 0.12], 1.04, 13, 0.04);
  head.scale.set(1, 0.9, 1.05);
  const muzzle = part(neck, new THREE.CylinderGeometry(0.11, 0.17, 0.28, 6), fur, [0, -0.05, 0.42], 1.06, 14, 0.02);
  muzzle.rotation.x = Math.PI / 2;
  const nose = part(neck, gem(0.065, 0), BLACK, [0, -0.01, 0.57], 1.1, 15, 0.005);
  nose.scale.set(1.3, 0.8, 0.8);
  for (const s of [-1, 1]) part(neck, new THREE.ConeGeometry(0.09, 0.12, 4), fur, [s * 0.2, 0.28, 0.05], 1.1, 16 + s, 0.01);
  eyes(neck, 0.1, 0.33, 0.17, 0.035, 0.35, false);
  const tail = part(body, gem(0.08, 0), fur, [0, 0.95, -0.98], 1.1, 18, 0.02);
  return { root, body, legs };
}

// Elves: tall bent felt hat, faceted face with angry eyes (no mouth), red tunic with a belt, pointy shoes.
export function buildElf(o) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const red = mat(0xd8302c), dark = mat(0x8e1d1a), skin = mat(o.skin);
  const gold = mat(0xf2c443, { metalness: 0.5, roughness: 0.35 }), green = mat(0x2f8a4a), fluff = mat(0xffffff);
  // Coat: a rounded faceted barrel, a little wider at the bottom, with a fluffy white hem.
  const coatGeo = gem(1, 1); coatGeo.scale(0.17, 0.27, 0.15);
  const cp = coatGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) { const k = 1 + Math.max(0, -cp.getY(i)) * 1.3; cp.setX(i, cp.getX(i) * k); cp.setZ(i, cp.getZ(i) * k); }
  part(body, coatGeo, red, [0, 0.58, 0], 1.04, 2, 0.01);
  const hem = part(body, new THREE.TorusGeometry(0.2, 0.045, 5, 10), fluff, [0, 0.36, 0], 1.06, 41, 0.01);
  hem.rotation.x = Math.PI / 2; hem.scale.set(1, 0.85, 1);
  part(body, new THREE.CylinderGeometry(0.175, 0.19, 0.06, 8), BLACK, [0, 0.55, 0], 1.04, 3, 0.004);
  part(body, new THREE.BoxGeometry(0.07, 0.07, 0.03), gold, [0, 0.55, 0.18], 1.1, 4, 0);
  for (const s of [-1, 1]) {
    part(root, new THREE.CylinderGeometry(0.045, 0.06, 0.3, 5), green, [s * 0.09, 0.18, 0], 1.1, 5 + s, 0.01);
    const shoe = part(root, new THREE.BoxGeometry(0.11, 0.07, 0.2), dark, [s * 0.09, 0.035, 0.04], 1.08, 7 + s, 0.008);
    const toe = part(root, new THREE.ConeGeometry(0.045, 0.12, 4), dark, [s * 0.09, 0.07, 0.17], 1.1, 9 + s, 0.004);
    toe.rotation.x = 0.9; // curls up at the front
    const arm = new THREE.Group();
    arm.position.set(s * 0.14, 0.74, 0);
    arm.rotation.z = s * 0.55;
    body.add(arm);
    idlePart(arm, s);
    part(arm, gem(0.065, 1), red, [0, 0, 0], 1.08, 31 + s, 0.005); // shoulder, sunk into the coat
    part(arm, new THREE.CylinderGeometry(0.05, 0.045, 0.26, 6), red, [0, -0.13, 0], 1.08, 11 + s, 0.006);
    part(arm, new THREE.CylinderGeometry(0.06, 0.06, 0.04, 8), fluff, [0, -0.26, 0], 1.08, 33 + s, 0.004);
    part(arm, gem(0.05, 1), skin, [0, -0.31, 0], 1.1, 13 + s, 0.005);
  }
  part(body, new THREE.CylinderGeometry(0.09, 0.14, 0.06, 6), fluff, [0, 0.84, 0], 1.08, 15, 0.01);
  const head = part(body, gem(0.2, 1), skin, [0, 1.0, 0], 1.05, 16, 0.025);
  head.scale.set(1.05, 0.95, 0.95);
  for (const s of [-1, 1]) { // short pointy elf ears
    const ear = part(body, new THREE.ConeGeometry(0.05, 0.17, 3), skin, [s * 0.24, 1.02, -0.02], 1.1, 17 + s, 0.008);
    ear.rotation.z = s * -1.15;
  }
  if (o.hair) {
    const hairMat = mat(o.hair, { roughness: 0.9 });
    // A faceted rear half-shell keeps the hair visible when the elf is viewed
    // from behind; the old fringe only covered the face side of the head.
    // It wraps a bit past the sides and from the crown down to the nape, and sits clearly outside the
    // (bumpy) head, so no bare scalp shows through from behind.
    const backHair = part(body,
      new THREE.SphereGeometry(0.245, 10, 6, Math.PI - 0.55, Math.PI + 1.1, 0, 2.7),
      hairMat, [0, 1.0, -0.01], 1.045, 48, 0.004);
    backHair.scale.set(1.05, 0.95, 0.97);
    for (let i = 0; i < 7; i++) { // spiky fringe of triangles under the hat brim
      const a = (i / 6 - 0.5) * 2.6;
      const sp = part(body, new THREE.ConeGeometry(0.05, 0.14, 3), hairMat, [Math.sin(a) * 0.19, 1.08, Math.cos(a) * 0.19 - 0.02], 1.1, 50 + i, 0.01);
      sp.rotation.set(Math.PI + Math.cos(a) * 0.6, 0, -Math.sin(a) * 0.6);
    }
    if (o.longHair) for (const s of [-1, 1]) {
      const lock = part(body, new THREE.ConeGeometry(0.08, 0.5, 4), hairMat, [s * 0.2, 0.86, -0.06], 1.06, 60 + s, 0.015);
      lock.rotation.z = Math.PI + s * 0.12;
    }
  }
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(gem(0.024, 0), BLACK);
    e.position.set(s * 0.085, 0.01, 0.18); e.scale.set(0.8, 1.2, 0.5);
    head.add(e);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.018, 0.02), BLACK);
    b.position.set(s * 0.085, 0.07, 0.17); b.rotation.z = s * (o.browTilt ?? 0.45);
    head.add(b);
  }
  // Hat: stacked cone segments so the tip flops over, white fluffy brim, gold bell on the end.
  const brim = part(body, new THREE.TorusGeometry(0.19, 0.05, 4, 8), fluff, [0, 1.13, -0.01], 1.06, 70, 0.015);
  brim.rotation.x = Math.PI / 2;
  const hat = new THREE.Group();
  hat.position.set(0, 1.15, -0.01);
  body.add(hat);
  const flop = o.flop ?? 1, H = 0.62;
  const hatGeo = new THREE.ConeGeometry(0.19, H, 6, 6);
  const hp = hatGeo.attributes.position;
  let tipX = 0, tipY = 0;
  for (let i = 0; i < hp.count; i++) {
    const y = hp.getY(i) + H / 2, t = y / H, bendK = t * t * 0.32 * flop;
    hp.setX(i, hp.getX(i) + bendK); hp.setY(i, y - t * t * t * 0.08);
    if (t > 0.999) { tipX = hp.getX(i); tipY = hp.getY(i); }
  }
  part(hat, hatGeo, red, [0, 0, 0], 1.05, 71, 0.01);
  part(hat, gem(0.045, 0), gold, [tipX, tipY, 0], 1.15, 73, 0.004);
  return { root, body };
}


// Gnomes: a huge floppy hat down over the eyes, a big round nose, a jagged white beard
// hiding the little body, arms stuck out sideways with mittens, and pointy shoes. Penguin height, hat included.
function buildGnome(o) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.scale.setScalar(1.5);
  root.add(body);
  const hatM = mat(o.hat), shoeM = mat(o.shoes), gloveM = mat(o.gloves), tunic = mat(o.tunic ?? 0x6b7c8f);
  const skin = mat(0xf2b49a), beardM = mat(0xf7f7f2, { roughness: 0.95 }), legM = mat(0x5a4636);
  const trunk = part(body, gem(0.2, 1), tunic, [0, 0.36, -0.02], 1.05, 2, 0.02);
  trunk.scale.set(1, 1.25, 0.9);
  for (const s of [-1, 1]) {
    part(root, new THREE.CylinderGeometry(0.045, 0.05, 0.16, 6), legM, [s * 0.08, 0.12, 0], 1.1, 3 + s, 0.006);
    // Pointy shoe, toes splayed outward like the drawing, the tip curling up.
    const shoe = new THREE.Group();
    shoe.position.set(s * 0.09, 0.04, 0.02); shoe.rotation.y = s * 0.9;
    root.add(shoe);
    const heel = part(shoe, gem(0.065, 1), shoeM, [0, 0, 0], 1.1, 5 + s, 0.006); heel.scale.set(1, 0.65, 1.1);
    const toe = part(shoe, new THREE.ConeGeometry(0.055, 0.2, 6), shoeM, [0, 0.015, 0.11], 1.1, 7 + s, 0.006);
    toe.rotation.x = Math.PI / 2 - 0.35; toe.scale.set(1, 1, 0.65);
    // Arm sticking straight out, with a mitten and thumb on the end.
    const arm = new THREE.Group();
    arm.position.set(s * 0.17, 0.48, 0); arm.rotation.z = s * 0.12;
    body.add(arm);
    idlePart(arm, s);
    const sleeve = part(arm, new THREE.CylinderGeometry(0.045, 0.055, 0.24, 6), tunic, [s * 0.12, 0, 0], 1.1, 9 + s, 0.006);
    sleeve.rotation.z = Math.PI / 2;
    part(arm, new THREE.CylinderGeometry(0.06, 0.06, 0.04, 8), gloveM, [s * 0.245, 0, 0], 1.1, 11 + s, 0.004).rotation.z = Math.PI / 2;
    const mitt = part(arm, gem(0.06, 1), gloveM, [s * 0.3, 0.005, 0], 1.1, 13 + s, 0.006); mitt.scale.set(1.25, 0.85, 0.9);
    const thumb = part(arm, gem(0.028, 0), gloveM, [s * 0.275, 0.06, 0.01], 1.15, 15 + s, 0.003); thumb.scale.set(0.8, 1.4, 0.8);
  }
  // Beard: the jagged outline from the drawing, puffed out with a bevel, over a round fluffy core.
  const bs = new THREE.Shape();
  const pts = [[-0.2, 0.6], [-0.23, 0.44], [-0.17, 0.36], [-0.21, 0.27], [-0.13, 0.22], [-0.12, 0.12], [-0.05, 0.17], [-0.01, 0.04],
    [0.04, 0.15], [0.1, 0.1], [0.11, 0.21], [0.19, 0.25], [0.16, 0.34], [0.22, 0.43], [0.2, 0.6]];
  bs.moveTo(...pts[0]); for (const q of pts.slice(1)) bs.lineTo(...q); bs.closePath();
  const beardGeo = new THREE.ExtrudeGeometry(bs, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2 });
  beardGeo.translate(0, 0, -0.04);
  part(body, beardGeo, beardM, [0, 0, 0.14], 1.04, 17, 0.008);
  const puff = part(body, gem(0.19, 1), beardM, [0, 0.5, 0.06], 1.04, 18, 0.02); puff.scale.set(1.1, 0.75, 0.9);
  const nose = part(body, gem(0.075, 1), skin, [0, 0.6, 0.23], 1.08, 19, 0.008); nose.scale.set(1, 0.9, 0.9);
  // Hat: thick band, then a tall cone that leans over and droops at the tip, ending in a little curl.
  part(body, new THREE.CylinderGeometry(0.235, 0.24, 0.08, 10), hatM, [0, 0.66, 0], 1.05, 20, 0.008);
  const hat = new THREE.Group();
  hat.position.set(0, 0.7, 0);
  body.add(hat);
  const H = 0.62, hatGeo = new THREE.ConeGeometry(0.215, H, 8, 8);
  const hp = hatGeo.attributes.position;
  let tipX = 0, tipY = 0;
  for (let i = 0; i < hp.count; i++) {
    const y = hp.getY(i) + H / 2, t = y / H;
    hp.setX(i, hp.getX(i) + t * t * t * 0.3 * o.lean); hp.setY(i, y - t ** 4 * 0.1);
    if (t > 0.999) { tipX = hp.getX(i); tipY = hp.getY(i); }
  }
  part(hat, hatGeo, hatM, [0, 0, 0], 1.05, 21, 0.01);
  const curl = part(hat, new THREE.TorusGeometry(0.03, 0.017, 5, 8, Math.PI * 1.3), hatM, [tipX + 0.02 * o.lean, tipY - 0.03, 0], 1.12, 22, 0.002);
  curl.rotation.z = o.lean > 0 ? -0.6 : Math.PI + 0.6;
  return { root, body };
}

// Huskies: a sled dog on all fours with a dark saddle coat over a white
// belly, chest ruff and legs, the classic white face mask, pointy ears, a tail curled up over the back,
// amber eyes glaring under heavy brows, raised hackles and an open, snarling mouth full of teeth.
export function buildHusky(o) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const coat = mat(o.coat), white = mat(0xf4f6f8), pink = mat(0xe8a0a8), eyeM = WHITE;
  const trunk = part(body, gem(0.34, 1), coat, [0, 0.64, -0.05], 1.04, 2, 0.04);
  trunk.scale.set(0.82, 0.72, 1.55);
  const belly = part(body, gem(0.3, 1), white, [0, 0.55, -0.02], 1.03, 3, 0.03);
  belly.scale.set(0.82, 0.62, 1.5);
  const ruff = part(body, gem(0.24, 1), white, [0, 0.66, 0.4], 1.04, 4, 0.04);
  ruff.scale.set(1, 1.1, 0.85);
  // Legs hang from a hip pivot tucked inside the body, with a knee joint halfway down (like the
  // reindeer), so they can swing for running without poking out of the body.
  const legs = [];
  const seg = (r1, r2, h) => { const g = new THREE.CylinderGeometry(r1, r2, h, 7); g.translate(0, -h / 2, 0); return g; };
  for (const [sx, lz, i] of [[-1, 0.34, 0], [1, 0.34, 1], [-1, -0.42, 2], [1, -0.42, 3]]) {
    const back = lz < 0;
    const hip = new THREE.Group();
    hip.position.set(sx * 0.14, 0.6, lz);
    body.add(hip);
    part(hip, seg(back ? 0.085 : 0.075, 0.062, 0.3), back ? coat : white, [0, 0.02, 0], 1.08, 10 + i, 0.006);
    const knee = new THREE.Group();
    knee.position.y = -0.28;
    hip.add(knee);
    knee.add(new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 6), back ? coat : white));
    part(knee, seg(0.058, 0.05, 0.27), white, [0, 0, 0], 1.08, 40 + i, 0.004);
    const paw = part(knee, gem(0.072, 1), white, [0, -0.27, 0.03], 1.08, 15 + i, 0.005);
    paw.scale.set(1, 0.55, 1.3);
    legs.push({ hip, knee });
  }
  // Head: dark cap, white mask over the face and cheeks, a long white muzzle with a black nose.
  const head = new THREE.Group();
  idlePart(head, 0, 'head');
  head.position.set(0, 0.87, 0.57); // carried low, stalking
  body.add(head);
  const skull = part(head, gem(0.22, 1), coat, [0, 0.03, -0.02], 1.04, 20, 0.025);
  skull.scale.set(1, 0.92, 1);
  const mask = part(head, gem(0.2, 1), white, [0, -0.04, 0.06], 1.03, 21, 0.02);
  mask.scale.set(1.08, 0.82, 0.95);
  const muzzle = part(head, new THREE.CylinderGeometry(0.075, 0.11, 0.24, 7), white, [0, -0.07, 0.25], 1.06, 22, 0.01);
  muzzle.rotation.x = Math.PI / 2;
  const nose = part(head, gem(0.045, 0), BLACK, [0, -0.04, 0.37], 1.1, 23, 0.004);
  nose.scale.set(1.3, 0.85, 0.9);
  const maw = mat(0x5a1016);
  for (const sx of [-1, 1]) {
    // Ears pinned back.
    const ears = new THREE.Group(); ears.position.set(sx * 0.125, 0.15, -0.05); ears.rotation.set(-0.6, 0, sx * -0.35); head.add(ears);
    part(ears, new THREE.ConeGeometry(0.075, 0.22, 4), coat, [0, 0.09, 0], 1.08, 24 + sx, 0.006);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.13, 3), pink);
    inner.position.set(0, 0.07, 0.04); ears.add(inner);
    // Keep the eyes as simple dark dots.
    part(head, gem(0.022, 0), BLACK, [sx * 0.11, 0.045, 0.197], 1.1, 26 + sx, 0);
    // Bared teeth: long upper fangs, shorter lower ones and a jagged row down each side.
    const tooth = (r, h, x, y, z, up, seed) => { const f = part(head, new THREE.ConeGeometry(r, h, 4), white, [sx * x, y, z], 1.15, seed + sx, 0); if (!up) f.rotation.x = Math.PI; };
    tooth(0.02, 0.095, 0.047, -0.17, 0.34, false, 30);
    tooth(0.015, 0.06, 0.03, -0.165, 0.305, true, 33);
    tooth(0.014, 0.045, 0.07, -0.155, 0.27, false, 36);
    tooth(0.014, 0.04, 0.078, -0.155, 0.215, false, 39);
  }
  // Snarling mouth: dark red inside and the lower jaw dropped open.
  const gullet = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.17), maw); gullet.position.set(0, -0.155, 0.23); head.add(gullet);
  const jaw = part(head, new THREE.CylinderGeometry(0.045, 0.07, 0.2, 7), white, [0, -0.205, 0.22], 1.07, 32, 0.006);
  jaw.rotation.x = Math.PI / 2 + 0.25; jaw.scale.z = 0.7;
  // Hackles raised all along the spine.
  for (let i = 0; i < 7; i++) {
    const z = 0.36 - i * 0.12;
    const spike = part(body, new THREE.ConeGeometry(0.06, 0.2 - i * 0.012, 4), coat, [0, 0.93 - Math.abs(z + 0.05) * 0.14, z], 1.08, 60 + i, 0.012);
    spike.rotation.x = -0.75;
  }
  // Bushy dog tail: a thick furry brush sticking out back and up from the rump, tapering to a white tip.
  const tail = new THREE.Group();
  idlePart(tail, 0, 'tail');
  tail.position.set(0, 0.74, -0.56);
  tail.rotation.x = -0.75; // angled up and back
  body.add(tail);
  const brush = new THREE.CylinderGeometry(0.055, 0.075, 0.3, 7); brush.rotateX(Math.PI / 2); brush.translate(0, 0, -0.15);
  part(tail, brush, coat, [0, 0, 0], 1.08, 50, 0.018);
  const mid = part(tail, gem(0.075, 1), coat, [0, 0, -0.3], 1.08, 51, 0.012); mid.scale.set(0.85, 0.85, 1.3);
  const tip = new THREE.ConeGeometry(0.06, 0.2, 7); tip.rotateX(-Math.PI / 2); tip.translate(0, 0, -0.42);
  part(tail, tip, white, [0, 0, 0], 1.08, 52, 0.012);
  return { root, body, legs, tail };
}

// The Yeti: a huge ape-like white snow beast, about three times the player's height, with a
// pale-blue face, angry brows, long arms hanging at his sides, and a fur-covered head that grows directly
// out of his shoulders.
function buildYeti() {
  const root = new THREE.Group(), body = new THREE.Group();
  const walkLegs = [], sleepLids = [], openEyes = [];
  root.add(body);
  root.scale.setScalar(1.6);
  const fur = mat(0xf3f6f9, { roughness: 0.95 }), shade = mat(0xd9e3ec, { roughness: 0.95 });
  const face = mat(0xaed8f2), claw = mat(0x2a2a30, { roughness: 0.5 });
  const dir = new THREE.Vector3();
  let tooth = null;
  // A lock of fur: a flat, slightly thick triangular blade, wide at the root and pointing down to a tip.
  // Its flat side faces outward along (ox, oz).
  const lockGeo = (r, len, seed, ox, oz) => chunk(new THREE.ConeGeometry(r, len, 4).rotateX(Math.PI).scale(1, 1, 0.38)
    .rotateY(Math.atan2(ox, oz)).translate(0, -len / 2, 0).toNonIndexed(), r * 0.18, seed);
  // One big tall, boxy body: shoulders, chest and belly all part of it, with a lighter belly patch.
  const TC = [0, 2.05, 0], TR = [0.95, 1.05, 0.75];
  // Between a box and a ball: a sphere pushed out toward its corners (p < 1 makes it squarer).
  const blob = (rx, ry, rz, p) => {
    const g = new THREE.SphereGeometry(1, 22, 16), q = g.attributes.position;
    const f = (v) => Math.sign(v) * Math.abs(v) ** p;
    for (let i = 0; i < q.count; i++) q.setXYZ(i, f(q.getX(i)) * rx, f(q.getY(i)) * ry, f(q.getZ(i)) * rz);
    return g;
  };
  // How far out the squarish body reaches along a unit direction (so locks root right at its surface).
  const blobR = (x, y, z) => { const p = 0.62, n = Math.abs(x) ** (2 / p) + Math.abs(y) ** (2 / p) + Math.abs(z) ** (2 / p); return 0.92 / n ** (p / 2); };
  part(body, blob(0.95, 1.07, 0.74, 0.62), fur, TC, 1.03, 1, 0.05);
  part(body, blob(0.6, 0.65, 0.2, 0.75), shade, [0, 1.85, 0.6], 1.03, 2, 0.03);
  // Shaggy hair: many long hanging locks merged into one mesh (plus one ink shell, each lock outlined
  // around its own middle) so a fully furred Yeti stays cheap to draw.
  // Each lock: [x, y, z, out-x, out-z, len, r]; it hangs down and a little outward.
  const shag = (parent, locks, material, seed0) => {
    const geos = [], inks = [], q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
    locks.forEach(([x, y, z, ox, oz, len, r], i) => {
      const g = lockGeo(r, len, seed0 + i, ox || 0.001, oz);
      // Tip points down, tilted outward along (ox, oz), with a little twist.
      dir.set(ox * 0.3, -1, oz * 0.3).normalize();
      q.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
      m4.compose(new THREE.Vector3(x, y, z), q, one);
      geos.push(g.clone().applyMatrix4(m4));
      const o = g.clone().translate(0, len / 2, 0).scale(1.18, 1.06, 1.18).translate(0, -len / 2, 0);
      inks.push(o.applyMatrix4(m4));
    });
    const mesh = new THREE.Mesh(mergeGeometries(geos), material);
    mesh.add(new THREE.Mesh(mergeGeometries(inks), ink));
    parent.add(mesh);
    return mesh;
  };
  // A ring of locks around a vertical limb segment (radius rad, from y0 down to y1).
  const limbLocks = (rad, y0, y1, rows, per, len, r, off = 0) => {
    const out = [];
    for (let j = 0; j < rows; j++) {
      const y = y0 + (y1 - y0) * (j / Math.max(1, rows - 1));
      for (let k = 0; k < per; k++) {
        const a = (k + (j % 2) * 0.5) / per * Math.PI * 2 + off;
        out.push([Math.sin(a) * rad, y, Math.cos(a) * rad, Math.sin(a), Math.cos(a), len * (0.85 + 0.3 * ((k * 7 + j * 3) % 5) / 4), r]);
      }
    }
    return out;
  };
  // Long fur all over the body: rows of locks from the shoulders down to a ragged fringe at the hips.
  {
    const locks = [];
    for (const [th, cnt, len] of [[0.5, 6, 0.36], [0.85, 7, 0.4], [1.1, 8, 0.42], [1.35, 9, 0.44], [1.7, 9, 0.48], [2.05, 8, 0.52], [2.4, 7, 0.44]])
      for (let k = 0; k < cnt; k++) {
        const ph = (k + (cnt % 2) * 0.5) / cnt * Math.PI * 2 + th;
        const sx = Math.sin(th) * Math.cos(ph), sy = Math.cos(th), sz = Math.sin(th) * Math.sin(ph);
        if (sz > 0.55 && th > 0.7 && th < 2.2 && Math.abs(sx) < 0.5) continue; // keep the lighter chest patch showing
        const f = blobR(sx, sy, sz);
        locks.push([TC[0] + sx * TR[0] * f, TC[1] + sy * TR[1] * f, TC[2] + sz * TR[2] * f, sx, sz, len * (0.8 + 0.4 * ((k * 5) % 7) / 6), 0.14]);
      }
    shag(body, locks, fur, 400);
  }
  // Short legs with a knee and clawed feet, hips tucked inside the body.
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.42, 1.15, 0); body.add(hip);
    walkLegs.push(hip);
    part(hip, new THREE.CylinderGeometry(0.29, 0.23, 0.8, 8), fur, [0, -0.34, 0], 1.04, 3 + s, 0.03);
    shag(hip, limbLocks(0.26, -0.05, -0.6, 2, 5, 0.36, 0.095, s), fur, 500 + s * 40);
    const knee = new THREE.Group(); knee.position.y = -0.72; hip.add(knee);
    knee.add(new THREE.Mesh(new THREE.SphereGeometry(0.21, 8, 6), fur));
    part(knee, new THREE.CylinderGeometry(0.21, 0.2, 0.3, 8), fur, [0, -0.13, 0], 1.04, 5 + s, 0.02);
    shag(knee, limbLocks(0.2, 0.0, -0.1, 1, 5, 0.26, 0.075, s + 1), shade, 600 + s * 40);
    const foot = part(knee, gem(0.24, 1), shade, [s * 0.03, -0.33, 0.1], 1.04, 7 + s, 0.02);
    foot.scale.set(1.05, 0.45, 1.4);
    for (const cx of [-0.1, 0, 0.1]) {
      const c = part(knee, new THREE.ConeGeometry(0.035, 0.12, 4), claw, [s * 0.03 + cx, -0.35, 0.42], 1.1, 9, 0.003);
      c.rotation.x = Math.PI / 2;
    }
  }
  // Long ape arms hanging at his sides, shoulders sunk into the body, claws growing out of the hands.
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * 0.98, 2.75, 0); body.add(sh);
    idlePart(sh, s);
    sh.rotation.z = s * 0.12;
    const up = new THREE.CylinderGeometry(0.21, 0.17, 0.9, 8); up.translate(0, -0.42, 0);
    part(sh, up, fur, [0, 0, 0], 1.05, 13 + s, 0.02);
    shag(sh, limbLocks(0.19, -0.05, -0.7, 3, 5, 0.34, 0.075, s), fur, 700 + s * 40);
    const el = new THREE.Group(); el.position.y = -0.86; sh.add(el);
    el.rotation.z = -s * 0.1;
    el.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), fur));
    const lo = new THREE.CylinderGeometry(0.17, 0.14, 0.8, 8); lo.translate(0, -0.38, 0);
    part(el, lo, fur, [0, 0, 0], 1.05, 14 + s, 0.02);
    shag(el, limbLocks(0.16, -0.05, -0.62, 3, 5, 0.32, 0.07, s + 0.3), fur, 800 + s * 40);
    const hand = part(el, gem(0.17, 1), shade, [0, -0.8, 0.02], 1.05, 16 + s, 0.02);
    hand.scale.set(0.9, 1, 0.75);
    for (const k of [-1, 0, 1]) {
      const c = part(el, new THREE.ConeGeometry(0.03, 0.15, 4), claw, [k * 0.07, -0.96, 0.05], 1.1, 18 + k, 0.003);
      c.rotation.x = Math.PI;
    }
  }
  // A red fanny pack with a continuous strap wrapped around his middle.
  const leather = mat(0xb9232f, { roughness: 0.85 }), darkLeather = mat(0x74141d, { roughness: 0.8 });
  // Keep the belt outside the Yeti's broad belly and shaggy coat so it reads as one
  // unbroken strap from the pouch, around both flanks, and across his back.
  const packFrom = body.children.length;
  const strap = part(body, new THREE.TorusGeometry(0.84, 0.075, 8, 36).rotateX(Math.PI / 2), darkLeather, [0, 1.54, 0], 1.035, 58, 0.006);
  strap.scale.set(1.22, 1, 0.98);
  const pouch = part(body, new THREE.SphereGeometry(0.36, 12, 8), leather, [0, 1.45, 0.79], 1.04, 59, 0.02);
  pouch.scale.set(1.45, 0.72, 0.48);
  // The zipper sits right on the pouch's skin: a dark fabric tape following the
  // dome round both sides, interlocking gold teeth along it, and a slider with a pull.
  const zipGold = mat(0xd0a44c, { metalness: 0.6, roughness: 0.35 });
  const tapeMat = mat(0x3a0c12, { roughness: 0.9 });
  const PC = new THREE.Vector3(0, 1.45, 0.79), PR = new THREE.Vector3(0.36 * 1.45, 0.36 * 0.72, 0.36 * 0.48);
  const ZE = 0.62; // elevation of the zip line on the pouch dome
  const onPouch = (phi, lift = 1) => new THREE.Vector3(
    PC.x + PR.x * Math.sin(phi) * Math.cos(ZE) * lift, PC.y + PR.y * Math.sin(ZE) * lift,
    PC.z + PR.z * Math.cos(phi) * Math.cos(ZE) * lift);
  const zipPts = [];
  for (let i = 0; i <= 16; i++) zipPts.push(onPouch(-1.45 + 2.9 * i / 16, 1.0));
  const zipPath = new THREE.CatmullRomCurve3(zipPts);
  const tape = new THREE.Mesh(new THREE.TubeGeometry(zipPath, 40, 0.02, 6, false), tapeMat);
  body.add(tape);
  // Teeth: little alternating blocks either side of the seam, merged into one mesh.
  {
    const teeth = [], up = new THREE.Vector3(), tan = new THREE.Vector3(), side = new THREE.Vector3();
    const m4 = new THREE.Matrix4(), N = 46;
    for (let i = 1; i < N; i++) {
      const t = i / N, pt = zipPath.getPointAt(t);
      zipPath.getTangentAt(t, tan);
      // Outward normal of the ellipsoid at this point.
      up.set((pt.x - PC.x) / (PR.x * PR.x), (pt.y - PC.y) / (PR.y * PR.y), (pt.z - PC.z) / (PR.z * PR.z)).normalize();
      side.crossVectors(up, tan).normalize();
      const g = new THREE.BoxGeometry(0.022, 0.012, 0.014);
      m4.makeBasis(side, up, tan).setPosition(pt.clone().addScaledVector(side, (i % 2 ? 1 : -1) * 0.007).addScaledVector(up, 0.012));
      teeth.push(g.applyMatrix4(m4));
    }
    body.add(new THREE.Mesh(mergeGeometries(teeth), zipGold));
  }
  // Slider and dangling pull tab with a hole, sitting on the teeth.
  const sp = zipPath.getPointAt(0.78), sn = new THREE.Vector3((sp.x - PC.x) / (PR.x * PR.x), (sp.y - PC.y) / (PR.y * PR.y), (sp.z - PC.z) / (PR.z * PR.z)).normalize();
  const pull = new THREE.Group(); pull.position.copy(sp).addScaledVector(sn, 0.025); body.add(pull);
  pull.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), sn);
  part(pull, new THREE.BoxGeometry(0.05, 0.035, 0.022), zipGold, [0, 0, 0], 1.12, 61, 0.001);
  part(pull, new THREE.TorusGeometry(0.012, 0.005, 5, 8), zipGold, [0, -0.025, 0.006], 1.1, 62, 0);
  const tab = part(pull, new THREE.BoxGeometry(0.032, 0.075, 0.008), zipGold, [0, -0.07, 0.012], 1.12, 63, 0.001);
  tab.rotation.x = 0.25;
  part(pull, new THREE.CylinderGeometry(0.008, 0.008, 0.012, 8), tapeMat, [0, -0.085, 0.02], 1, 64, 0).rotation.x = Math.PI / 2;
  const fanny = body.children.slice(packFrom); // everything that goes when he drops it
  // Head sunk low between the shoulders, with the torso continuing upward around the pale-blue face.
  const head = new THREE.Group(); head.position.set(0, 3.2, 0.34); body.add(head);
  // One broad, faceted fur shape replaces the old pointed locks and blends into the upper body.
  const hood = part(body, blob(0.52, 0.72, 0.46, 0.72), fur, [0, 3.12, 0.27], 1.03, 22, 0.045);
  hood.scale.z = 0.96;
  // The face sits proud of the furry skull so no white shows through the blue; a little wider at the jaw.
  // Smooth pale-blue face mask with a heavy brow ridge, a muzzle and a wide snarling mouth.
  const fg = new THREE.Group(), FS = 1.4; // face features, scaled up about the face's middle
  fg.scale.setScalar(FS); fg.position.set(0, -0.1 * (1 - FS), 0.3 * (1 - FS) + 0.03); head.add(fg);
  const faceS = mat(0xaed8f2, { flatShading: false, roughness: 0.7 }), dark = mat(0x5f86a6, { flatShading: false });
  const faceM = part(fg, new THREE.SphereGeometry(0.3, 20, 14), faceS, [0, -0.06, 0.28], 1.04, 23, 0.004);
  faceM.scale.set(1.05, 1.1, 0.55);
  const brow = part(fg, new THREE.CapsuleGeometry(0.07, 0.34, 4, 10).rotateZ(Math.PI / 2), dark, [0, 0.07, 0.42], 1.06, 24, 0.004);
  brow.scale.z = 0.8;
  const muzzle = part(fg, new THREE.SphereGeometry(0.19, 18, 12), faceS, [0, -0.2, 0.4], 1.05, 25, 0.004);
  muzzle.scale.set(1.2, 0.75, 0.6);
  // Deep-set angry eyes: dark sockets, white eyeballs, small black pupils, tilted brows.
  for (const s of [-1, 1]) {
    const sock = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 8), dark); sock.scale.set(1.2, 0.8, 0.5); sock.position.set(s * 0.12, -0.02, 0.43); fg.add(sock);
    const w = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 8), WHITE); w.scale.set(1.1, 0.75, 0.5); w.position.set(s * 0.12, -0.02, 0.455); fg.add(w);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 6), BLACK); p.position.set(s * 0.11, -0.025, 0.475); fg.add(p);
    const b = part(fg, new THREE.BoxGeometry(0.16, 0.035, 0.05), BLACK, [s * 0.12, 0.045, 0.47], 1.0, 30 + s, 0);
    b.rotation.z = s * 0.35;
    openEyes.push(w, p);
    // Shut eye: a furry lid over the socket with a dark, downward-curved lash line across it.
    const lid = new THREE.Group(); lid.position.set(s * 0.12, -0.02, 0.45); lid.visible = false; fg.add(lid); sleepLids.push(lid);
    const cover = new THREE.Mesh(new THREE.SphereGeometry(0.066, 12, 8), faceS); cover.scale.set(1.2, 0.82, 0.55); lid.add(cover);
    const lash = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.009, 6, 14, Math.PI), BLACK);
    lash.rotation.z = Math.PI; lash.scale.set(1.1, 0.55, 1); lash.position.set(0, 0.012, 0.036); lid.add(lash);
  }
  // Flat ape nose with two nostrils.
  const nose = part(fg, new THREE.SphereGeometry(0.06, 14, 8), mat(0x3a4a5e, { flatShading: false, roughness: 0.5 }), [0, -0.12, 0.5], 1.08, 26, 0.002);
  nose.scale.set(1.4, 0.7, 0.6);
  for (const s of [-1, 1]) { const n = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), BLACK); n.position.set(s * 0.03, -0.14, 0.535); fg.add(n); }
  // Open snarling mouth with two fangs pointing up from the lower jaw.
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 8), mat(0x3a1418, { flatShading: false }));
  mouth.scale.set(1.3, 0.45, 0.3); mouth.position.set(0, -0.26, 0.5); fg.add(mouth);
  for (const s of [-1, 1]) {
    const f = part(fg, new THREE.ConeGeometry(s === 1 ? 0.035 : 0.022, s === 1 ? 0.11 : 0.07, 6), WHITE, [s * 0.075, -0.27, 0.52], 1.1, 40 + s, 0.001);
    f.rotation.x = -0.15;
    if (s === 1) tooth = f;
  }
  // Long shaggy hair framing the face (brow fringe, cheeks, chin beard) so the face sits inside the fur.
  {
    const locks = [];
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2, x = Math.sin(a) * 0.5, y = -0.1 + Math.cos(a) * 0.52;
      locks.push([x, y + 0.12, 0.3 - Math.abs(Math.sin(a)) * 0.08, Math.sin(a) * 0.6, 0.5, 0.32 + (Math.cos(a) < -0.3 ? 0.18 : 0), 0.11]);
    }
    for (let k = 0; k < 8; k++) { // crown and back of the head
      const a = k / 8 * Math.PI * 2;
      locks.push([Math.sin(a) * 0.42, 0.42, Math.cos(a) * 0.38 - 0.06, Math.sin(a), Math.cos(a), 0.45, 0.13]);
    }
    shag(head, locks, fur, 900);
  }
  return { root, body, big: true, tooth, fanny, walkLegs, sleepLids, openEyes };
}

// Bunny: a white rabbit sitting up, long upright ears with pink insides, black dot eyes,
// a pink mouth with a buck tooth, little front paws, big flat hind feet and a round puffy tail.
export function buildBunny() {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const fur = mat(0xf7f7f5, { roughness: 0.95 }), shade = mat(0xe4e6ea, { roughness: 0.95 }), pink = mat(0xf27a9a);
  const trunk = part(body, gem(0.28, 1), fur, [0, 0.33, -0.05], 1.04, 2, 0.03);
  trunk.scale.set(0.9, 1.05, 1.1);
  const haunch = part(body, gem(0.2, 1), fur, [0, 0.2, -0.12], 1.04, 3, 0.02);
  haunch.scale.set(1.35, 0.9, 1.1);
  for (const s of [-1, 1]) {
    // Big flat hind foot, and a little curl of thigh above it.
    const foot = part(root, gem(0.09, 1), shade, [s * 0.15, 0.035, 0.04], 1.08, 4 + s, 0.006);
    foot.scale.set(0.85, 0.42, 2.0);
    const thigh = part(body, gem(0.13, 1), fur, [s * 0.17, 0.17, -0.06], 1.05, 6 + s, 0.012);
    thigh.scale.set(0.7, 1, 1.25);
    // Little round front paw tucked against the chest.
    part(body, gem(0.05, 1), shade, [s * 0.1, 0.3, 0.23], 1.1, 10 + s, 0.004).scale.set(1, 0.85, 1);
  }
  const tail = part(body, gem(0.08, 1), fur, [0, 0.2, -0.36], 1.1, 12, 0.025);
  tail.scale.set(1, 1, 0.85);
  // Head: round with puffy cheeks, set forward on top of the body.
  const head = new THREE.Group(); head.position.set(0, 0.68, 0.08); body.add(head);
  const skull = part(head, gem(0.2, 1), fur, [0, 0, 0], 1.04, 13, 0.02);
  skull.scale.set(1.05, 0.92, 1);
  const snout = part(head, gem(0.1, 1), fur, [0, -0.07, 0.15], 1.05, 14, 0.008);
  snout.scale.set(1.3, 0.8, 0.8);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(gem(0.024, 0), BLACK);
    eye.position.set(s * 0.1, 0.03, 0.17); eye.scale.set(0.8, 1.1, 0.6); head.add(eye);
    // Long upright ear, pink inside.
    const ear = new THREE.Group(); ear.position.set(s * 0.08, 0.14, -0.02); ear.rotation.set(-0.12, 0, -s * 0.18); head.add(ear);
    idlePart(ear, s, 'ear');
    const eg = gem(1, 1); eg.scale(0.06, 0.2, 0.03); eg.translate(0, 0.19, 0);
    part(ear, eg, fur, [0, 0, 0], 1.08, 15 + s, 0.004);
    const ig = gem(1, 1); ig.scale(0.033, 0.15, 0.012); ig.translate(0, 0.2, 0.022);
    ear.add(new THREE.Mesh(ig, pink));
  }
  const nose = part(head, gem(0.022, 0), pink, [0, -0.03, 0.235], 1.1, 18, 0.002);
  nose.scale.set(1.3, 0.8, 0.8);
  const mouth = part(head, new THREE.BoxGeometry(0.08, 0.025, 0.02), pink, [0, -0.1, 0.22], 1.1, 19, 0.002);
  mouth.rotation.x = 0.3;
  part(head, new THREE.BoxGeometry(0.035, 0.04, 0.012), WHITE, [0, -0.13, 0.215], 1.12, 20, 0); // buck tooth
  return { root, body };
}

// Bird, used by birds.js: a small charcoal-grey bird in flight, with a single bright yellow
// beak and pointed wings stretched straight out to either side.
export function buildBird() {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  body.position.y = 0.82;
  body.scale.setScalar(0.82);
  const feather = mat(0x777777, { roughness: 0.95 });
  const darkFeather = mat(0x595959, { roughness: 0.95 });
  const yellow = mat(0xffd21f, { roughness: 0.65 });

  const trunk = part(body, gem(0.34, 2), feather, [0, 0, 0], 1.045, 201, 0.018);
  trunk.scale.set(0.9, 0.72, 1.75);
  const head = part(body, gem(0.2, 1), feather, [0, 0.05, 0.48], 1.05, 202, 0.012);
  head.scale.set(0.9, 0.9, 1.08);

  // One clean pointed beak.
  const beak = part(body, new THREE.ConeGeometry(0.1, 0.38, 4), yellow,
    [0, 0.02, 0.78], 1.06, 203, 0.003);
  beak.rotation.x = Math.PI / 2;
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(gem(0.025, 1), BLACK);
    eye.position.set(sx * 0.12, 0.13, 0.61);
    body.add(eye);
  }

  // Simple pointed wings extend horizontally from both shoulders.
  for (const sx of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(sx * 0.2, 0.02, -0.03);
    body.add(wing);
    idlePart(wing, sx, 'wing');
    const pointedWing = part(wing, new THREE.ConeGeometry(0.22, 1.15, 4), darkFeather,
      [sx * 0.56, 0, 0], 1.045, 210 + sx, 0.012);
    pointedWing.rotation.z = sx * -Math.PI / 2;
    pointedWing.scale.z = 0.55;
  }
  const tail = part(body, new THREE.ConeGeometry(0.18, 0.44, 4), darkFeather,
    [0, 0, -0.65], 1.05, 220, 0.006);
  tail.rotation.x = -Math.PI / 2;
  return { root, body };
}

// Cookie Joe: a big round chocolate-chip cookie standing on thin black stick legs,
// stick arms hanging at his sides with little three-fingered hands, black dot eyes and a flat, unimpressed mouth.
export function buildCookieJoe() {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const chip = mat(0x7a4a2e, { roughness: 0.5 }), stick = mat(0x161616);
  // A real baked cookie: wobbly round outline, domed and bumpy faces with cracks, golden in the middle and
  // browned toward the edge.
  const cookieGeo = (() => {
    const g = new THREE.SphereGeometry(1, 32, 18), q = g.attributes.position, col = [];
    const gold = new THREE.Color(0xe2aa62), brown = new THREE.Color(0xa8622a), crack = new THREE.Color(0xc98a44);
    for (let i = 0; i < q.count; i++) {
      const x = q.getX(i), y = q.getY(i), z = q.getZ(i);
      const a = Math.atan2(y, x), rr = Math.hypot(x, y);
      const edge = 0.5 * (1 + 0.035 * Math.sin(a * 5 + 1) + 0.025 * Math.sin(a * 9 - 2)); // wobbly outline
      const bump = 1 + 0.18 * Math.sin(x * 11 + y * 3) * Math.cos(y * 9 - x * 4); // lumpy, cracked faces
      q.setXYZ(i, x * edge, y * edge, Math.sign(z) * Math.abs(z) ** 0.6 * 0.09 * bump);
      const c = gold.clone().lerp(brown, Math.min(1, Math.max(0, (rr - 0.6) / 0.4)) ** 1.5);
      if (Math.abs(Math.sin(x * 13 + y * 5) * Math.cos(y * 12 - x * 3)) < 0.08 && rr < 0.85) c.lerp(crack, 0.8).multiplyScalar(0.85);
      col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  })();
  part(body, cookieGeo, mat(0xffffff, { vertexColors: true }), [0, 0.98, 0], 1.04, 2, 0.015);
  // Chocolate chips on both faces, roughly where the drawing has them.
  // Front chips round the face like the drawing; the back has them scattered all over, middle included.
  const front = [[-0.2, 0.3], [0.2, 0.3], [-0.36, 0.05], [-0.25, -0.27], [0.12, -0.33], [0.4, 0.12], [-0.02, 0.38]];
  const back = [[0.05, 0.02], [-0.12, 0.18], [0.22, -0.12], [-0.3, -0.1], [0.3, 0.25], [-0.05, -0.3], [0.15, 0.35], [-0.32, 0.28], [0.38, -0.18], [-0.15, -0.12]];
  for (const [list, face] of [[front, 1], [back, -1]]) list.forEach(([x, y], i) => {
    const c = part(body, gem(0.05, 0), chip, [x, 0.98 + y, face * 0.1], 1.12, 10 + i + (face > 0 ? 0 : 20), 0.008);
    c.scale.set(1, 0.85, 0.6); c.rotation.z = i;
  });
  // Face: two black dots and a flat little mouth, a bit to the right like the drawing.
  for (const sx of [-0.06, 0.24]) { const e = new THREE.Mesh(gem(0.045, 1), BLACK); e.position.set(sx, 0.98, 0.115); e.scale.set(1, 1.15, 0.5); body.add(e); }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.02), BLACK); mouth.position.set(0.1, 0.83, 0.11); body.add(mouth);
  // Stick arms hanging down at the sides, with three little fingers each.
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * 0.52, 0.98, 0); arm.rotation.z = s * 0.12; body.add(arm);
    idlePart(arm, s);
    const a = new THREE.CylinderGeometry(0.022, 0.022, 0.42, 5); a.translate(0, -0.21, 0);
    part(arm, a, stick, [0, 0, 0], 1.0, 30 + s, 0.004);
    for (const k of [-1, 0, 1]) {
      const f = part(arm, new THREE.CylinderGeometry(0.014, 0.014, 0.08, 4), stick, [k * 0.02, -0.44, 0], 1.0, 33 + k, 0);
      f.rotation.z = k * 0.6;
    }
  }
  // Stick legs, feet turned out. Each hangs from a hip pivot so it can swing when he walks.
  const legs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.16, 0.51, 0); root.add(hip); legs.push(hip);
    part(hip, new THREE.CylinderGeometry(0.024, 0.024, 0.5, 5), stick, [0, -0.25, 0], 1.0, 40 + s, 0.004);
    const foot = part(hip, new THREE.BoxGeometry(0.12, 0.035, 0.05), stick, [s * 0.04, -0.492, 0.01], 1.0, 42 + s, 0);
    foot.rotation.y = s * 0.2;
  }
  return { root, body, legs };
}

// Cookie Jimbo is Cookie Joe's kid: the same cookie family look, at a clearly child-sized scale.
export function buildCookieJimbo() {
  const jimbo = buildCookieJoe();
  jimbo.root.name = 'Cookie Jimbo';
  jimbo.root.scale.setScalar(0.64);
  return jimbo;
}

// Jimbo as Santa's prisoner: flat on his back, wrists roped together on his tummy and duct tape over his mouth.
// His origin is the surface he lies on, under his middle; face up (+y), head toward -z. Returns { root, body }.
export function buildTiedJimbo() {
  const jimbo = buildCookieJimbo(), { body } = jimbo;
  const root = new THREE.Group(); root.name = 'Cookie Jimbo'; jimbo.root.name = ''; // (bake.js skips named parts inside)
  jimbo.root.rotation.x = -Math.PI / 2; jimbo.root.position.set(0, 0.09, 0.47);
  root.add(jimbo.root);
  for (const arm of body.children.filter((c) => c.isGroup)) body.remove(arm); // the hanging arms
  const stick = mat(0x161616), rope = mat(0xc9a468, { roughness: 1 });
  // These two named pivots stay out of the static bake so Jimbo can actually be
  // untied and have the tape peeled away after the fight.
  const cords = new THREE.Group(); cords.name = 'jimboRope'; body.add(cords);
  const rod = (a, b, r, m, seed, parent = body) => {
    const d = new THREE.Vector3().subVectors(b, a);
    const o = part(parent, new THREE.CylinderGeometry(r, r, d.length(), 5), m, a.clone().add(b).multiplyScalar(0.5).toArray(), 1.0, seed, 0.004);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const s of [-1, 1]) {
    const elbow = V(s * 0.44, 0.72, 0.18), wrist = V(s * 0.06, 0.65, 0.2), hand = V(s * 0.045, 0.53, 0.2);
    rod(V(s * 0.5, 0.96, 0), elbow, 0.022, stick, 50 + s);
    rod(elbow, wrist, 0.022, stick, 53 + s);
    rod(wrist, hand, 0.022, stick, 55 + s);
    for (const k of [-1, 0, 1]) rod(hand, V(s * 0.05 + k * 0.03, 0.45, 0.2 + k * 0.01), 0.014, stick, 56 + k);
  }
  // Three uneven coils of rope round both wrists, a knot on top and two loose ends.
  for (let i = 0; i < 3; i++) {
    const coil = part(cords, new THREE.TorusGeometry(0.085, 0.024, 6, 12).rotateX(Math.PI / 2), rope, [0, 0.555 + i * 0.04, 0.2], 1.08, 60 + i, 0.008);
    coil.scale.x = 1.25; coil.rotation.y = i * 0.5; coil.rotation.z = (i - 1) * 0.12;
  }
  part(cords, gem(0.045, 1), rope, [0.02, 0.6, 0.3], 1.15, 64, 0.01);
  rod(V(0.02, 0.6, 0.3), V(0.15, 0.55, 0.27), 0.016, rope, 65, cords);
  rod(V(0.02, 0.6, 0.3), V(-0.1, 0.53, 0.28), 0.016, rope, 66, cords);
  // Duct tape slapped over his mouth, a bit crooked: torn zigzag ends and a few creases.
  const strip = new THREE.Shape(), hw = 0.19, hh = 0.062;
  strip.moveTo(-hw, -hh); strip.lineTo(hw, -hh);
  for (const [x, y] of [[0.018, -0.6], [-0.012, -0.25], [0.02, 0.1], [-0.01, 0.5], [0.012, 1]]) strip.lineTo(hw + x, y * hh);
  strip.lineTo(-hw, hh);
  for (const [x, y] of [[-0.016, 0.6], [0.012, 0.2], [-0.02, -0.2], [0.01, -0.6]]) strip.lineTo(-hw + x, y * hh);
  const tape = part(body, new THREE.ExtrudeGeometry(strip, { depth: 0.014, bevelEnabled: false }), mat(0xa9b0b8, { roughness: 0.35, metalness: 0.3 }), [0.1, 0.83, 0.118], 1.07, 70, 0.002);
  tape.name = 'jimboTape';
  tape.rotation.z = 0.08;
  const crease = mat(0x7f868e);
  for (const [x, y, w, r] of [[-0.07, 0.02, 0.12, 0.15], [0.06, -0.015, 0.14, -0.1], [0.12, 0.03, 0.07, 0.3]]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(w, 0.006, 0.004), crease);
    l.position.set(x, y, 0.016); l.rotation.z = r; tape.add(l);
  }
  return { root, body, cords, tape };
}

// Gingerbread men, about as tall as Cookie Joe: a thick baked silhouette with piped white icing,
// gumdrop buttons and furious little faces. Four kinds: classic (one arm raised), bitten (a chunk
// missing from his head, crumbs and gritted teeth), burnt (charred and screaming) and the
// boss (bigger, with a bow tie).
export function buildGinger(o = {}) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const dough = mat(o.dough ?? 0xb8692e, { roughness: 0.9 });
  const icing = mat(o.icing ?? 0xfbf7ee, { roughness: 0.5, flatShading: false });
  const T = 0.14, BEV = 0.04, FZ = T / 2 + BEV; // front face z
  const extrude = (shape) => new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: true, bevelThickness: BEV, bevelSize: 0.035, bevelSegments: 2, curveSegments: 10 });
  // Torso and legs: one baked piece.
  const s = new THREE.Shape();
  s.moveTo(-0.2, 1.02);
  const legs = [];
  if (o.legs) {
    // Separate legs that swing at the hips (for walking and sitting), under a short torso.
    s.quadraticCurveTo(-0.27, 0.8, -0.25, 0.55); s.lineTo(-0.27, 0.4);
    s.quadraticCurveTo(0, 0.3, 0.27, 0.4); s.lineTo(0.25, 0.55);
    s.quadraticCurveTo(0.27, 0.8, 0.2, 1.02); s.quadraticCurveTo(0, 1.1, -0.2, 1.02);
    for (const sx of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(sx * 0.155, 0.43 + BEV, 0); body.add(leg);
      const ls = new THREE.Shape();
      ls.moveTo(-0.09, 0.06); ls.lineTo(-0.11, -0.32); ls.quadraticCurveTo(-0.13, -0.43, -0.02, -0.43); ls.lineTo(0.03, -0.43);
      ls.quadraticCurveTo(0.12, -0.43, 0.1, -0.32); ls.lineTo(0.08, 0.06); ls.closePath();
      part(leg, extrude(ls).translate(0, 0, -T / 2), dough, [0, 0, 0], 1.04, 30 + sx, 0.005);
      legs.push(leg);
    }
  } else {
  s.quadraticCurveTo(-0.27, 0.8, -0.25, 0.55); s.lineTo(-0.31, 0.13);
  s.quadraticCurveTo(-0.33, 0.0, -0.19, 0.0); s.lineTo(-0.11, 0.0);
  s.quadraticCurveTo(-0.03, 0.0, -0.045, 0.13); s.lineTo(-0.03, 0.38);
  s.quadraticCurveTo(0, 0.44, 0.03, 0.38); s.lineTo(0.045, 0.13);
  s.quadraticCurveTo(0.03, 0.0, 0.11, 0.0); s.lineTo(0.19, 0.0);
  s.quadraticCurveTo(0.33, 0.0, 0.31, 0.13); s.lineTo(0.25, 0.55);
  s.quadraticCurveTo(0.27, 0.8, 0.2, 1.02); s.quadraticCurveTo(0, 1.1, -0.2, 1.02);
  }
  part(body, extrude(s).translate(0, -0.55, -T / 2), dough, [0, 0.55 + BEV, 0], 1.04, 1, 0.006);
  // Head: a round disc, with tooth-marked bites taken out if bitten.
  const hs = new THREE.Shape(), R = 0.27;
  for (let i = 0; i <= 64; i++) {
    const a = i / 64 * Math.PI * 2;
    let r = R;
    if (o.bitten && a > 0.25 && a < 1.25) { const t = (a - 0.25) / 1.0; r -= 0.11 * Math.sin(t * Math.PI) * (0.75 + 0.25 * Math.abs(Math.sin(t * Math.PI * 4))); }
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    i ? hs.lineTo(x, y) : hs.moveTo(x, y);
  }
  const head = new THREE.Group(); head.position.set(0, 1.3 + BEV, 0); body.add(head);
  idlePart(head, 0, 'head');
  part(head, extrude(hs).translate(0, 0, -T / 2), dough, [0, 0, 0], 1.04, 2, 0.004);
  const line = (parent, pts, r = 0.016, mtl = icing) => {
    const v = pts.map(([x, y, z = FZ + 0.005]) => new THREE.Vector3(x, y, z));
    parent.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v), pts.length * 6, r, 6), mtl));
    for (const end of [v[0], v[v.length - 1]]) { const c = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), mtl); c.position.copy(end); parent.add(c); } // rounded ends
  };
  const zig = (parent, x0, x1, y, n = 5, amp = 0.025, zAt) => line(parent, Array.from({ length: n * 2 + 1 }, (_, i) => {
    const x = x0 + (x1 - x0) * i / (n * 2);
    return [x, y + (i % 2 ? amp : -amp), zAt ? zAt(x) : FZ + 0.005];
  }));
  // Furious face: black dot eyes under steep brows, no cheeks, no mouth.
  eyes(head, -0.01, FZ + 0.005, 0.14, 0.04, o.browTilt ?? 0.65, false); // plain black dot eyes, set wide
  // Icing piped along the rim of the head, and zigzags at the ankles.
  if (!o.bitten) line(head, Array.from({ length: 25 }, (_, i) => { const a = Math.PI * (0.15 + i / 24 * 0.7); return [Math.cos(a) * 0.235, Math.sin(a) * 0.235]; }), 0.014);
  if (o.legs) legs.forEach((leg) => zig(leg, -0.1, 0.09, -0.27, 3, 0.022));
  else for (const sx of [-1, 1]) zig(body, sx * 0.29, sx * 0.07, 0.18 + BEV, 3, 0.022);
  // Buttons down the front.
  const btn = o.buttons ?? [0xd8302c, 0x3c9a4e, 0xd8302c];
  btn.forEach((c, i) => {
    const b = part(body, gem(0.045, 1), mat(c, { roughness: 0.35 }), [0, 0.88 - i * 0.15 + BEV, FZ], 1.1, 5 + i, 0.006);
    b.scale.set(1, 0.9, 0.7);
  });
  // Arms: thick dough sticks pivoting at the shoulders, with icing cuffs.
  const poses = o.arms ?? [1.15, 1.15];
  const hands = [];
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(sx * 0.17, 0.9 + BEV, 0);
    arm.rotation.z = sx * poses[sx < 0 ? 0 : 1]; body.add(arm);
    idlePart(arm, sx);
    const AR = 0.12, g = new THREE.CapsuleGeometry(AR, 0.36, 4, 12); g.translate(0, -0.22, 0);
    part(arm, g, dough, [0, 0, 0], 1.05, 8 + sx, 0.004);
    zig(arm, -0.085, 0.085, -0.4, 2, 0.02, (x) => Math.sqrt(AR * AR - x * x) + 0.006);
    hands.push(arm);
  }
  if (o.bitten) { // crumbs falling from the bite
    for (let i = 0; i < 6; i++) part(head, gem(0.02 + (i % 3) * 0.008, 0), dough, [0.17 + (i % 3) * 0.05, 0.05 - i * 0.07, (i % 2 ? 1 : -1) * 0.06], 1.1, 20 + i, 0.004);
  }
  if (o.burnt) { // charred smudges
    for (const [x, y] of [[-0.12, 0.7], [0.14, 0.5], [0.15, 0.13], [-0.18, 0.25]]) { const m = new THREE.Mesh(gem(0.06, 1), mat(0x24140c)); m.position.set(x, y + BEV, FZ - 0.008); m.scale.set(1.4, 1, 0.25); body.add(m); }
  }
  if (o.boss) {
    // Red bow tie under the chin.
    const red = mat(0xc8202a, { roughness: 0.5 });
    for (const sx of [-1, 1]) { const w = part(body, new THREE.ConeGeometry(0.07, 0.13, 4), red, [sx * 0.065, 1.0 + BEV, FZ], 1.08, 40 + sx, 0.003); w.rotation.z = sx * Math.PI / 2; }
    part(body, gem(0.035, 1), red, [0, 1.0 + BEV, FZ + 0.01], 1.1, 42, 0.002);
  }
  root.scale.setScalar(o.scale ?? 1);
  return { root, body, head, arms: hands, legs };
}

const MAKERS = [
  () => buildElf({ skin: 0xffeaa8, flop: 1 }),
  () => buildElf({ skin: 0xffe48a, hair: 0xf2c84b, longHair: true, browTilt: 0.3, flop: -1 }),
  () => buildPenguin(),
  buildBear,
  () => buildElf({ skin: 0xb07a4e, hair: 0x1a1410, flop: 0.6 }),
  () => buildElf({ skin: 0xf3c89a, hair: 0x15110e, longHair: true, flop: -0.8 }),
  () => buildGnome({ hat: 0xd8302c, shoes: 0xd8302c, gloves: 0xd8302c, tunic: 0x3a3d42, lean: 1 }),   // red gnome
  () => buildGnome({ hat: 0x2f5fc4, shoes: 0x2f5fc4, gloves: 0x2f5fc4, tunic: 0x3a3d42, lean: -1 }),  // blue gnome
  () => buildGnome({ hat: 0x3c9a4e, shoes: 0x3c9a4e, gloves: 0x3c9a4e, tunic: 0x3a3d42, lean: 0.8 }), // green gnome
  () => buildHusky({ coat: 0x4c5560 }),               // classic grey-and-white
  () => buildHusky({ coat: 0x1e2126 }), // black-and-white
  () => buildHusky({ coat: 0xa8653a }), // copper-and-white
  buildYeti,
  buildBunny,
  buildCookieJoe,
  buildCookieJimbo,
  () => buildGinger({ arms: [1.1, 2.6] }),                                                               // classic, arm raised in anger
  () => buildGinger({ bitten: true, mouth: 'teeth', dough: 0xc27434, arms: [0.5, 0.5], buttons: [0x2f5fc4, 0xf2c84b] }), // bitten
  () => buildGinger({ burnt: true, mouth: 'scream', dough: 0x5e321a, icing: 0xd6ccb8, arms: [2.0, 2.0], buttons: [0x3a3d42, 0x3a3d42, 0x3a3d42] }), // burnt
  () => buildGinger({ boss: true, scale: 1.15, browTilt: 0.8, dough: 0xa85d28, arms: [1.0, 2.3], buttons: [0x3b2216, 0x3b2216, 0x3b2216] }), // the boss
];

// Elves, penguins, gnomes and gingerbread folk now live and wander in their own settlements, rabbits hop about the
// woods, the huskies and polar bear only come out at night (nightanimals.js), Cookie Joe hides in the bakery and
// his kid Jimbo is tied up on the table by Santa's couch (santaroom.js). Keep
// their old drawn versions out of the display row so each character only appears
// once in the world.  Indices stay stable for old saves.
// The polar bear and the three huskies are back on show, standing in the candy zombies' row.
// The polar bear and huskies are wild now (nightanimals.js), so they left the row too.
const RETIRED_FROM_LINEUP = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17, 18, 19]);

const yetiHead = new THREE.Vector3();
export function createEnemies(scene, saved, yetiHome = null, yetiBed = null, yetiPath = []) {
  const list = MAKERS.map((make, makerIndex) => {
    idlePartsBeingBuilt = [];
    // Retired ones are only empty placeholders, so they cost nothing to build.
    const e = RETIRED_FROM_LINEUP.has(makerIndex) ? { root: new THREE.Group(), body: new THREE.Group() } : make();
    e.idleParts = idlePartsBeingBuilt;
    idlePartsBeingBuilt = null;
    e.phase = Math.random() * 6;
    e.makerIndex = makerIndex;
    e.bodyBaseY = e.body.position.y;
    e.bodyBaseX = e.body.rotation.x;
    e.bodyBaseZ = e.body.rotation.z;
    for (const part of e.idleParts) {
      part.userData.idleBaseX = part.rotation.x;
      part.userData.idleBaseZ = part.rotation.z;
    }
    e.root.userData.noMap = true;
    if (!e.big) {
      // Speed: each mob's still parts become a few merged meshes. Its body still bobs and everything the code
      // animates or holds on to (idle parts, legs, tail, head, arms) is left as it was. The Yeti is left whole.
      const keep = [...e.idleParts];
      for (const v of Object.values(e)) for (const o of [].concat(v)) if (o?.isObject3D && o !== e.root && o !== e.body) keep.push(o);
      bake(e.body, keep);
      bake(e.root, [e.body, ...keep]);
    }
    e.dead = false;
    e.sink = 0;
    e.respawnT = 0;
    scene.add(e.root);
    return e;
  });
  const prev = Array.isArray(saved?.drawnEnemies) ? saved.drawnEnemies : null;
  const placed = !!prev;
  if (prev) list.forEach((e, i) => {
    const s = prev[i];
    if (!s && prev.length >= 2) { // added after the line-up: keep extending the same row (the Yeti lives elsewhere)
      const yi = MAKERS.indexOf(buildYeti), row = prev.slice(0, Math.min(prev.length, yi));
      const a = row[0], b = row[row.length - 1], n = row.length - 1, k = (i > yi ? i - 1 : i) - n;
      if (n > 0 && a && b && [a.x, a.z, b.x, b.z].every(Number.isFinite)) {
        e.root.position.set(b.x + (b.x - a.x) / n * k, b.y || 0, b.z + (b.z - a.z) / n * k);
        e.root.rotation.y = b.ry || 0;
        return;
      }
    }
    if (s && [s.x, s.y, s.z].every(Number.isFinite)) e.root.position.set(s.x, s.y, s.z);
    e.root.rotation.y = Number.isFinite(s?.ry) ? s.ry : 0;
    e.dead = s?.dead === true;
    e.sink = Number.isFinite(s?.sink) ? Math.max(0, s.sink) : (e.dead ? 3 : 0);
    for (const k of ['deadT', 'fallX', 'fallZ', 'fallYaw', 'fallTwist', 'standYaw', 'hp']) if (Number.isFinite(s?.[k])) e[k] = s[k];
    e.respawnT = 0;
    if (e.sink) e.root.position.y -= e.sink;
    e.needsFacing = !Number.isFinite(s?.ry);
  });

  const display = list.filter((e, i) => !e.big && !RETIRED_FROM_LINEUP.has(i));
  for (const [i, e] of list.entries()) if (RETIRED_FROM_LINEUP.has(i)) e.root.visible = false;

  // Close the holes left in an existing saved row, retaining its location and
  // direction.  This also immediately tidies old saves made before this change.
  const compactDisplay = () => {
    if (display.length < 2) return;
    const a = display[0].root.position, b = display[display.length - 1].root.position;
    let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d < 0.01) { dx = 1; dz = 0; d = 1; }
    dx /= d; dz /= d;
    const cx = display.reduce((n, e) => n + e.root.position.x, 0) / display.length;
    const cz = display.reduce((n, e) => n + e.root.position.z, 0) / display.length;
    display.forEach((e, i) => {
      const o = (i - (display.length - 1) / 2) * 1.7;
      e.root.position.x = cx + dx * o; e.root.position.z = cz + dz * o;
    });
  };
  if (prev) compactDisplay();

  // The Yeti lives in his cave.
  const placeYeti = (force = false) => {
    if (!yetiHome) return;
    for (const e of list) if (e.big && (force || saved?.yetiRoutine !== 1)) { e.root.position.set(yetiHome.x, yetiHome.y, yetiHome.z); e.root.rotation.y = yetiHome.ry; e.needsFacing = false; }
  };
  placeYeti();
  let yetiPathIndex = 0, yetiGait = 0, yetiGoingHome = false, yetiClockReady = false;
  let yetiAngry = saved?.dead ? false : saved?.yetiAngry === true, yetiSleepingNow = false, yetiHitCooldown = 0;
  // With his tooth in, he is only angry, and only can be hurt, while the player is in his cave. Pulling the tooth makes
  // him furious: he comes after them anywhere, until he is killed.
  const wasFurious = (s) => (typeof s?.yetiFury === 'boolean' ? s.yetiFury : s?.yetiTooth?.extracted === true && s.yetiChasesOutside === true); // (older saves)
  let yetiFury = wasFurious(saved), playerInCave = false;
  let yetiRest = 0; // seconds he leaves the player alone after killing them, even when furious
  const FURY_SEES = 30; // metres: a furious Yeti who has gone home goes for the player again this near
  const YETI_HP = 1000; // a long, hard fight: 50 punches

  // the Yeti alive again, calm and tucked up in his bed with his tooth restored.
  const resetYeti = () => {
    const e = list.find((o) => o.big);
    if (!e) return;
    e.dead = false; e.sink = 0; e.deadT = undefined; e.thudded = false; e.hp = YETI_HP; e.swatT = -1;
    e.root.rotation.x = 0; e.root.rotation.z = 0; e.root.visible = true;
    const b = yetiBed || yetiHome;
    if (b) { e.root.position.set(b.x, Number.isFinite(b.y) ? b.y : heightAt(b.x, b.z), b.z); if (Number.isFinite(b.ry)) e.root.rotation.y = b.ry; }
    // It must show the finished scene on its very first frame.
    // Do not leave his old walking/death pose around while the night routine
    // gradually notices that he is at the bed and blends him back to sleep.
    e.body.position.y = 1.85;
    e.body.rotation.x = e.bodyBaseX;
    e.body.rotation.z = Math.PI / 2;
    for (const lid of e.sleepLids || []) lid.visible = true;
    for (const eye of e.openEyes || []) eye.visible = false;
    for (const leg of e.walkLegs || []) leg.rotation.x = 0;
    if (e.tooth) e.tooth.visible = true;
    for (const o of e.fanny || []) o.visible = true;
    yetiAngry = false; yetiSleepingNow = true; yetiHitCooldown = 0; yetiFury = false; yetiRest = 0;
    yetiGoingHome = false; yetiClockReady = true; yetiPathIndex = Math.max(0, yetiPath.length - 1);
  };
  // Some while after he was killed, with the player out of his lair, he is back home. What was taken off him stays gone.
  const YETI_BACK_AFTER = 60;
  const bringYetiBack = (e) => {
    const gone = [e.tooth, ...(e.fanny || [])].filter((o) => o && !o.visible);
    resetYeti();
    for (const o of gone) o.visible = false;
  };

  // Swing an arm at the player, who is at (dx, dz) from him. The push comes when it connects.
  const startSwat = (e, dx, dz, angry = false) => {
    e.swatT = 0; e.swatDone = false; e.swatAngry = angry;
    const ry = e.root.rotation.y;
    // Lying in bed only the upper arm is free; standing, he uses the one nearest the player and turns to them.
    e.swatSide = yetiSleepingNow ? 1 : Math.cos(ry) * dx - Math.sin(ry) * dz < 0 ? -1 : 1;
    e.swatTurn = yetiSleepingNow ? null : Math.atan2(dx, dz);
    yetiHitCooldown = Math.max(yetiHitCooldown, 1.3);
    playWhoosh();
  };
  // Done with the player: pick up his usual round (or the way back to bed) from the nearest point of his path.
  const backToBusiness = (e) => {
    if (!yetiAngry) return;
    yetiAngry = false; yetiClockReady = false;
    e.hp = YETI_HP;
    let best = Infinity;
    yetiPath.forEach((p, k) => {
      const d = Math.hypot(e.root.position.x - p.x, e.root.position.z - p.z);
      if (d < best) { best = d; yetiPathIndex = k; }
    });
  };

  return {
    placed,
    get yeti() { return list.find((e) => e.big); },
    get yetiSleeping() { return yetiSleepingNow; },
    get yetiAngry() { return yetiAngry; },
    get yetiHealth() { return Math.max(0, (this.yeti?.hp ?? YETI_HP) / YETI_HP); }, // 0..1
    get yetiFury() { return yetiFury; },
    // toothOut: his tooth has just been pulled, and now he won't stop.
    wakeYeti(toothOut = false) {
      yetiAngry = true; yetiSleepingNow = false; yetiGoingHome = false; yetiHitCooldown = 1.2; yetiRest = 0;
      if (toothOut) yetiFury = true;
      const e = list.find((o) => o.big);
      for (const lid of e?.sleepLids || []) lid.visible = false;
      for (const eye of e?.openEyes || []) eye.visible = true;
    },
    // While the player watches him wake: he gets up off the bed and turns to face them.
    riseYeti(dt, player) {
      const e = list.find((o) => o.big); if (!e || e.dead) return;
      const k = 1 - Math.exp(-dt * 4), want = Math.atan2(player.x - e.root.position.x, player.z - e.root.position.z);
      e.body.rotation.z += (e.bodyBaseZ - e.body.rotation.z) * k;
      e.body.position.y += (e.bodyBaseY - e.body.position.y) * k;
      e.root.rotation.y += Math.atan2(Math.sin(want - e.root.rotation.y), Math.cos(want - e.root.rotation.y)) * k;
    },
    calmYeti() { const e = list.find((o) => o.big); if (e) { backToBusiness(e); e.hp = YETI_HP; } yetiAngry = false; yetiHitCooldown = 0; yetiRest = 20; },
    resetYeti,
    restore(state) {
      yetiAngry = state?.dead ? false : state?.yetiAngry === true;
      yetiFury = wasFurious(state);
      const current = Array.isArray(state?.drawnEnemies) ? state.drawnEnemies : [];
      list.forEach((e, i) => {
        if (RETIRED_FROM_LINEUP.has(i)) { e.root.visible = false; return; }
        const s = current[i];
        if (!s || ![s.x, s.y, s.z].every(Number.isFinite)) return;
        e.sink = Number.isFinite(s.sink) ? Math.max(0, s.sink) : (s.dead ? 3 : 0);
        e.dead = s.dead === true;
        for (const k of ['deadT', 'fallX', 'fallZ', 'fallYaw', 'fallTwist', 'standYaw', 'hp']) if (Number.isFinite(s[k])) e[k] = s[k];
        e.respawnT = 0;
        e.root.position.set(s.x, s.y - e.sink, s.z);
        if (!e.dead) e.root.rotation.set(0, e.root.rotation.y, 0); // back on its feet, if this version had it lying dead
        if (Number.isFinite(s.ry)) e.root.rotation.y = s.ry;
        e.root.visible = !e.dead || e.sink < (e.big ? 5 : 3);
      });
      compactDisplay();
    },
    // Hit the nearest drawn enemy along the weapon ray. The temporary sword kills instantly.
    // The Yeti only takes damage while the player is in his cave or he is furious. Otherwise a hit just makes him swat them away, once.
    hit(ray, maxT = 4, damage = 20) {
      let best = null, bestT = maxT;
      for (const [i, e] of list.entries()) {
        if (RETIRED_FROM_LINEUP.has(i)) continue;
        if (e.dead || !e.root.visible || passed(e)) continue;
        if (e.big) { // his head rises well above the body's hit area, and lies on the pillow when he sleeps
          e.body.localToWorld(yetiHead.set(0, 3.2, 0.35));
          const t = yetiHead.sub(ray.origin).dot(ray.direction);
          if (t >= 0 && t <= bestT && yetiHead.addScaledVector(ray.direction, -t).lengthSq() <= 1.15 * 1.15) { best = e; bestT = t; continue; }
        }
        const cx = e.root.position.x, cy = e.root.position.y + (e.big ? 2.5 : 0.75), cz = e.root.position.z;
        const dx = cx - ray.origin.x, dy = cy - ray.origin.y, dz = cz - ray.origin.z;
        const t = dx * ray.direction.x + dy * ray.direction.y + dz * ray.direction.z;
        if (t < 0 || t > bestT) continue;
        const missX = ray.origin.x + ray.direction.x * t - cx;
        const missY = ray.origin.y + ray.direction.y * t - cy;
        const missZ = ray.origin.z + ray.direction.z * t - cz;
        const radius = e.big ? 2.2 : 0.72;
        if (missX * missX + missY * missY + missZ * missZ <= radius * radius) { best = e; bestT = t; }
      }
      if (!best) return false;
      struck(best);
      if (damage === 0) return { ...best.root.position, big: best.big, killed: false };
      if (best.big && !playerInCave && !yetiFury) {
        const p = best.root.position, dx = ray.origin.x - p.x, dz = ray.origin.z - p.z;
        if (!(best.swatT >= 0)) startSwat(best, dx, dz);
        return { killed: false, blocked: true, big: true, x: p.x, y: p.y, z: p.z };
      }
      if (best.big) {
        best.hp = (best.hp ?? YETI_HP) - damage;
        yetiAngry = true;
        if (best.hp > 0) {
          const p = best.root.position;
          playGrumble(0.55, 0.4, p);
          return { killed: false, big: true, x: p.x, y: p.y, z: p.z };
        }
      }
      best.dead = true;
      best.respawnT = 0;
      best.standYaw = best.root.rotation.y;
      chooseDeathPose(best, Math.atan2(ray.direction.x, ray.direction.z), 'upright');
      if (best.big) { best.deadT = 0; best.thudded = false; }
      if (best.big) { yetiAngry = false; yetiHitCooldown = 0; yetiFury = false; }
      const at = best.root.position;
      return { killed: true, big: best.big, penguin: best === list[0], x: at.x, y: at.y, z: at.z };
    },
    // Keep the camera outside the Yeti's solid torso so close inspection never
    // clips through the one-sided fur meshes and reveals their hollow backs.
    pushOut(player, radius, feetY) {
      let pushed = false;
      for (const [i, e] of list.entries()) {
        if (RETIRED_FROM_LINEUP.has(i)) continue;
        if (e.dead || !e.root.visible) continue;
        // These characters have broad coats, hats and cookie bodies.  A torso-sized
        // collider keeps the camera out of their visible geometry without letting
        // outstretched arms create an invisible wall.
        const top = e.solid?.top ?? (e.big ? 5.2 : 1.8), body = e.solid?.r ?? (e.big ? 1.55 : 0.68);
        if (feetY > e.root.position.y + top || feetY + 1.7 < e.root.position.y) continue;
        // Long animals are solid along their whole length: push away from the nearest point on their spine.
        let cx = e.root.position.x, cz = e.root.position.z;
        if (e.solid) {
          const sx = Math.sin(e.root.rotation.y), sz = Math.cos(e.root.rotation.y);
          const t = Math.max(e.solid.back, Math.min(e.solid.front, (player.x - cx) * sx + (player.z - cz) * sz));
          cx += sx * t; cz += sz * t;
        }
        const dx = player.x - cx, dz = player.z - cz;
        const minD = body + radius, d2 = dx * dx + dz * dz;
        if (d2 >= minD * minD) continue;
        const d = Math.sqrt(d2);
        if (d > 0.0001) {
          player.x = cx + dx / d * minD;
          player.z = cz + dz / d * minD;
        } else {
          player.z = cz + minD;
        }
        pushed = true;
      }
      return pushed;
    },
    // Stand them side by side in a row in front of the player.
    lineUp(player, yaw, groundY, ahead = 5, gap = 1.7) {
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      display.forEach((e, i) => {
        const o = (i - (display.length - 1) / 2) * gap;
        e.root.position.set(player.x + fx * ahead + rx * o, groundY, player.z + fz * ahead + rz * o);
        e.root.rotation.y = Math.atan2(-fx, -fz); // face back toward where the player stood
        e.needsFacing = false;
      });
      placeYeti(true);
    },
    update(dt, player, hours = 12, onYetiStep = null, stealth = null) {
      yetiSleepingNow = false;
      yetiHitCooldown = Math.max(0, yetiHitCooldown - dt * slowOf(this.yeti));
      yetiRest = Math.max(0, yetiRest - dt);
      const frameDt = dt;
      for (const [i, e] of list.entries()) {
        if (RETIRED_FROM_LINEUP.has(i)) { e.root.visible = false; continue; }
        const dt = frameDt * slowOf(e);
        e.phase += dt;
        if (e.dead) {
          if (e.big) {
            // The Yeti: staggers, topples backwards with a crash and a thud, lies still a moment, then sinks
            // all the way under the snow.
            e.root.rotation.order = 'YXZ';
            const t = e.deadT = (e.deadT ?? 99) + dt;
            const ss = THREE.MathUtils.smoothstep;
            const wob = t < 0.7 ? Math.sin(t * 14) * 0.07 * (1 - t / 0.7) : 0;
            const f = Math.min(1, Math.max(0, (t - 0.55) / 0.75));
            const bounce = t > 1.3 && t < 1.65 ? Math.sin((t - 1.3) / 0.35 * Math.PI) * 0.06 : 0;
            e.root.rotation.x = (e.fallX ?? -Math.PI / 2) * f * f + bounce - 0.08 * ss(t, 0, 0.5) * (1 - f);
            e.root.rotation.z = (e.fallZ ?? 0) * f * f + wob;
            if (t >= 1.3 && !e.thudded) { e.thudded = true; if (t < 3) playBigThud(0.7); }
            if (t > 2.2) {
              const drop = Math.min(dt * 1.1, 5 - e.sink);
              if (drop > 0) { e.root.position.y -= drop; e.sink += drop; }
            }
            if (e.sink >= 5) e.root.visible = false;
            const home = yetiBed || yetiHome;
            if (e.sink >= 5 && t > YETI_BACK_AFTER && home && Math.hypot(player.x - home.x, player.z - home.z) > 14) bringYetiBack(e);
            continue;
          }
          e.deadT = (e.deadT ?? 0) + dt;
          const fall = Math.min(1, e.deadT / 0.48);
          applyDeathPose(e.root, e, fall);
          const lift = Math.sin(fall * Math.PI) * 0.13;
          const drop = e.deadT > 1.05 ? Math.min(dt * 1.4, 3 - e.sink) : 0;
          if (drop > 0) { e.root.position.y -= drop; e.sink += drop; }
          e.root.position.y += lift - (e.lastDeathLift || 0); e.lastDeathLift = lift;
          if (e.sink >= 3) {
            e.root.visible = false;
            e.respawnT = (e.respawnT || 0) + dt;
            // The drawn mob line-up is an endless encounter: every defeated
            // character is replaced in the same spot after its death has cleared.
            if (e.respawnT >= 2.5) {
              e.root.position.y += e.sink;
              e.root.rotation.set(0, Number.isFinite(e.standYaw) ? e.standYaw : e.root.rotation.y, 0);
              e.dead = false; e.sink = 0; e.respawnT = 0; e.deadT = 0; e.lastDeathLift = 0;
              e.root.visible = true;
            }
          }
          continue;
        }
        let yetiMoving = false, yetiSleeping = false, yetiTunnelHunch = 0;
        // The surface and the underground town are separate worlds.  Do not let
        // an angry Yeti keep tracking or striking the player while that world is
        // unloaded (notably while the player is back in their bed below).
        if (e.big) {
          const active = stealth?.yetiActive !== false;
          e.root.visible = active;
          if (!active) { e.swatT = -1; continue; }
          if (e.swatT >= 0) {
            e.swatT += dt;
            if (e.swatTurn !== null) e.root.rotation.y += Math.atan2(Math.sin(e.swatTurn - e.root.rotation.y), Math.cos(e.swatTurn - e.root.rotation.y)) * Math.min(1, dt * 14);
            if (e.swatT >= 0.25 && !e.swatDone) { // the arm connects
              e.swatDone = true;
              const ax = player.x - e.root.position.x, az = player.z - e.root.position.z, al = Math.hypot(ax, az) || 1;
              if (!e.swatAngry) stealth?.onSwat?.(ax / al, az / al);
              else if (al < 3.3) stealth?.onHit?.(ax / al, az / al); // backed off in time and the swing misses
            }
            if (e.swatT > 0.8) e.swatT = -1;
          }
          e.root.rotation.x = e.root.rotation.z = 0; // alive, so never left tipped over in his death pose
        }
        if (e.big && yetiHome && yetiBed && yetiPath.length) {
          const night = hours >= 20 || hours < 6;
          const playerInLair = stealth?.yetiInCave
            ? stealth.yetiInCave(player)
            : Math.hypot(player.x - yetiBed.x, player.z - yetiBed.z) < 16.5;
          const yetiInLair = stealth?.yetiInCave
            ? stealth.yetiInCave(e.root.position)
            : Math.hypot(e.root.position.x - yetiBed.x, e.root.position.z - yetiBed.z) < 16.5;
          const settledInBed = Math.hypot(e.root.position.x - yetiBed.x, e.root.position.z - yetiBed.z) < 0.55 && !yetiGoingHome;
          // Entering his home angers him, even while he is out in the woods: then he comes running back.
          // Crouching he never notices, and asleep he doesn't hear someone standing still either. His territory ends at the
          // cave mouth: past it he gives up and is as good as new, unless he is furious about his tooth.
          playerInCave = playerInLair;
          const sneaking = stealth?.crouching || (settledInBed && night && stealth?.moving === false);
          const provoked = yetiFury && yetiRest <= 0 && Math.hypot(player.x - e.root.position.x, player.z - e.root.position.z) < FURY_SEES;
          if (!yetiAngry && (provoked || (playerInLair && !sneaking))) {
            yetiAngry = true; yetiGoingHome = false;
            if (e.way) e.way.length = 0;
            e.navT = e.findT = 0;
          }
          if (yetiAngry && !yetiFury && !playerInLair) backToBusiness(e);
          if (yetiAngry) {
            const dx = player.x - e.root.position.x, dz = player.z - e.root.position.z, dist = Math.hypot(dx, dz);
            const p = e.root.position, way = (e.way ||= []);
            // Off the bed first; then straight at the player if nothing is in between, or else round whatever is.
            const out = stealth?.yetiWayOut?.(p);
            if (out) way.length = 0;
            else if ((e.navT = (e.navT || 0) - dt) <= 0) {
              e.navT = 0.4; e.findT = (e.findT || 0) - 0.4;
              if (!stealth?.yetiSees || stealth.yetiSees(p, player)) { way.length = 0; e.findT = 0; }
              else if (e.findT <= 0) {
                const found = stealth.yetiFind(p, player);
                if (found) { way.splice(0, way.length, ...found.path); e.findT = 1.2; }
              }
            }
            while (way.length && Math.hypot(way[0].x - p.x, way[0].z - p.z) < 0.7) way.shift();
            const to = out || way[0], tx = to ? to.x - p.x : dx, tz = to ? to.z - p.z : dz, td = Math.hypot(tx, tz);
            const swinging = e.swatT >= 0 && e.swatT < 0.5; // plants his feet to swing
            const step = Math.min(to ? td : Math.max(0, dist - 1.7), (playerInLair && !yetiInLair ? 7 : 4.4) * dt);
            if (!swinging && td > 0.01) {
              p.x += tx / td * step; p.z += tz / td * step;
              if (!out) stealth?.pushYetiOut?.(p, true);
              p.y = heightAt(p.x, p.z);
              const want = Math.atan2(tx, tz), turn = Math.atan2(Math.sin(want - e.root.rotation.y), Math.cos(want - e.root.rotation.y));
              e.root.rotation.y += THREE.MathUtils.clamp(turn, -dt * 4.5, dt * 4.5);
              if (step > 0.001) {
                yetiMoving = true;
                const oldFootfall = Math.floor((yetiGait + Math.PI / 2) / Math.PI);
                yetiGait += step * Math.PI / 1.25;
                if (Math.floor((yetiGait + Math.PI / 2) / Math.PI) > oldFootfall) onYetiStep?.(p);
              }
            }
            // A big swing of the arm; the player goes flying when it connects. He keeps coming until one of them is dead.
            if (dist < 2.5 && yetiHitCooldown <= 0 && !(e.swatT >= 0)) { startSwat(e, dx, dz, true); yetiHitCooldown = 1.8; }
          } else if (!yetiClockReady) {
            yetiClockReady = true;
            if (night && Math.hypot(e.root.position.x - yetiBed.x, e.root.position.z - yetiBed.z) > 0.5) {
              let best = Infinity;
              for (let k = 0; k < yetiPath.length; k++) {
                const d = Math.hypot(e.root.position.x - yetiPath[k].x, e.root.position.z - yetiPath[k].z);
                if (d < best) { best = d; yetiPathIndex = k; }
              }
              yetiGoingHome = true;
            }
          }
          const target = night && !yetiGoingHome ? yetiBed : yetiPath[yetiPathIndex % yetiPath.length];
          const dx = target.x - e.root.position.x, dz = target.z - e.root.position.z, dist = Math.hypot(dx, dz);
          const atBed = night && dist < 0.3;
          if (!yetiAngry && !atBed && dist > 0.16) {
            const speed = 1.05, step = Math.min(dist, speed * dt);
            e.root.position.x += dx / dist * step; e.root.position.z += dz / dist * step;
            stealth?.pushYetiOut?.(e.root.position);
            // His feet follow the actual snow at every point along the route.  Interpolating
            // only between waypoint heights made him hover over dips and then jump at corners.
            e.root.position.y = heightAt(e.root.position.x, e.root.position.z);
            const want = Math.atan2(dx, dz), turn = Math.atan2(Math.sin(want - e.root.rotation.y), Math.cos(want - e.root.rotation.y));
            e.root.rotation.y += THREE.MathUtils.clamp(turn, -dt * 1.7, dt * 1.7);
            yetiMoving = true;
            const oldFootfall = Math.floor((yetiGait + Math.PI / 2) / Math.PI);
            yetiGait += step * Math.PI / 1.25;
            // A thud happens exactly as either leg reaches its planted extreme, so the
            // sound cannot drift away from the visible stride when frame rate changes.
            if (Math.floor((yetiGait + Math.PI / 2) / Math.PI) > oldFootfall) onYetiStep?.(e.root.position);
          } else if (!yetiAngry && night && !yetiGoingHome) {
            e.root.position.set(yetiBed.x, yetiBed.y, yetiBed.z);
            const turn = Math.atan2(Math.sin(yetiBed.ry - e.root.rotation.y), Math.cos(yetiBed.ry - e.root.rotation.y));
            e.root.rotation.y += THREE.MathUtils.clamp(turn, -dt * 1.7, dt * 1.7);
            // He is already in bed while he finishes the small turn into place;
            // close his eyes and settle onto the mattress immediately.
            yetiSleeping = true;
          } else if (!yetiAngry) {
            if (night && yetiGoingHome && yetiPathIndex >= yetiPath.length - 1) yetiGoingHome = false;
            else yetiPathIndex = night ? yetiPathIndex + 1 : (yetiPathIndex + 1) % yetiPath.length;
          }
          yetiSleepingNow = yetiSleeping;
          const pose = 1 - Math.exp(-dt * 3.5);
          // The last approach waypoint is just inside the cave and the first is
          // outside its mouth.  Their segment is the tunnel, in either travel
          // direction, so smoothly bow his shoulders while he is under the arch.
          if (!yetiSleeping && yetiPath.length >= 3) {
            const mouth = yetiPath[0], inner = yetiPath[yetiPath.length - 2];
            const vx = inner.x - mouth.x, vz = inner.z - mouth.z, ll = vx * vx + vz * vz;
            if (ll > 0.01) {
              const px = e.root.position.x - mouth.x, pz = e.root.position.z - mouth.z;
              const t = THREE.MathUtils.clamp((px * vx + pz * vz) / ll, 0, 1);
              const sx = mouth.x + vx * t, sz = mouth.z + vz * t;
              const near = 1 - THREE.MathUtils.smoothstep(Math.hypot(e.root.position.x - sx, e.root.position.z - sz), 2.2, 4.2);
              const ends = THREE.MathUtils.smoothstep(t, 0.02, 0.16) * (1 - THREE.MathUtils.smoothstep(t, 0.84, 0.98));
              yetiTunnelHunch = near * ends;
            }
          }
          // Lay him lengthwise with his head at the pillow/headboard.  Positive
          // Z rotation sends the model's upright head toward the bed's -X end.
          e.body.rotation.z += ((yetiSleeping ? Math.PI / 2 : e.bodyBaseZ) - e.body.rotation.z) * pose;
          e.body.position.y += ((yetiSleeping ? 1.85 : e.bodyBaseY) - e.body.position.y) * pose;
          for (const lid of e.sleepLids || []) lid.visible = yetiSleeping;
          for (const o of e.openEyes || []) o.visible = !yetiSleeping;
          for (let k = 0; k < (e.walkLegs || []).length; k++) e.walkLegs[k].rotation.x = yetiMoving ? Math.sin(yetiGait + k * Math.PI) * (yetiAngry ? 0.6 : 0.3) : 0;
        }
        // A quiet breath/weight shift keeps everyone alive without making the line-up fidgety.
        const breath = Math.sin(e.phase * 1.45);
        if (!e.big || (!yetiSleeping && !yetiMoving)) e.body.position.y = e.bodyBaseY + breath * (e.big ? 0.012 : 0.009);
        else if (yetiMoving) e.body.position.y = e.bodyBaseY + (1 - Math.cos(yetiGait * 2)) * 0.004 - yetiTunnelHunch * 0.18;
        e.body.rotation.x = e.bodyBaseX + Math.sin(e.phase * 0.7) * 0.008 + yetiTunnelHunch * 0.28;
        if (!e.big || (!yetiSleeping && !yetiMoving)) e.body.rotation.z = e.bodyBaseZ + Math.sin(e.phase * 0.55 + 1.1) * 0.01;
        for (const part of e.idleParts) {
          const side = part.userData.idleSide || 0;
          const wave = Math.sin(e.phase * 1.1 + side * 0.75);
          const kind = part.userData.idlePart;
          if (kind === 'arm') {
            const armWave = e.big && yetiMoving ? Math.sin(yetiGait) * side : wave * 0.045;
            part.rotation.x = part.userData.idleBaseX + (e.big && yetiMoving ? armWave * (yetiAngry ? 0.75 : 0.45) : armWave);
            part.rotation.z = part.userData.idleBaseZ + side * (e.big && yetiMoving ? armWave * 0.006 : wave * 0.015);
            if (e.big && e.swatT >= 0 && side === e.swatSide) {
              // Arm up in front and out wide, then a hard sweep across, and back down.
              const ss = THREE.MathUtils.smoothstep, t = e.swatT, back = 1 - ss(t, 0.48, 0.8);
              part.rotation.x -= 1.45 * ss(t, 0, 0.14) * back;
              part.rotation.z += side * (1.3 * ss(t, 0, 0.14) - 2.1 * ss(t, 0.15, 0.36)) * back;
            }
          } else if (kind === 'ear') {
            part.rotation.x = part.userData.idleBaseX + wave * 0.018;
            part.rotation.z = part.userData.idleBaseZ + side * wave * 0.012;
          } else if (kind === 'wing') {
            part.rotation.z = part.userData.idleBaseZ + side * wave * 0.055;
          } else if (kind === 'tail') {
            part.rotation.x = part.userData.idleBaseX + wave * 0.025;
          } else if (kind === 'head') {
            part.rotation.x = part.userData.idleBaseX + wave * 0.012;
            part.rotation.z = part.userData.idleBaseZ + wave * 0.008;
          }
        }
        if (e.needsFacing) { // older save: turn to the player once, then stay put
          e.root.rotation.y = Math.atan2(player.x - e.root.position.x, player.z - e.root.position.z);
          e.needsFacing = false;
        }
      }
    },
    // Shift the surface line-up sideways (all together) until none of them stand within r of (cx, cz).
    clearArea(cx, cz, r, heightAt) {
      const row = display.filter((e) => e.root.position.y > -1);
      const near = () => row.filter((e) => Math.hypot(e.root.position.x - cx, e.root.position.z - cz) < r);
      let hit = near();
      if (!hit.length) return;
      let c = hit[0];
      for (const e of hit) if (Math.hypot(e.root.position.x - cx, e.root.position.z - cz) < Math.hypot(c.root.position.x - cx, c.root.position.z - cz)) c = e;
      let dx = c.root.position.x - cx, dz = c.root.position.z - cz, d = Math.hypot(dx, dz);
      if (d < 0.01) { dx = 0; dz = 1; d = 1; }
      dx /= d; dz /= d;
      for (let i = 0; i < 80 && hit.length; i++) {
        for (const e of row) { e.root.position.x += dx * 0.5; e.root.position.z += dz * 0.5; }
        hit = near();
      }
      if (heightAt) for (const e of row) e.root.position.y = heightAt(e.root.position.x, e.root.position.z);
    },
    save: () => list.map((e) => ({ x: e.root.position.x, y: e.root.position.y + e.sink - (e.lastDeathLift || 0), z: e.root.position.z, ry: e.root.rotation.y, dead: e.dead, sink: e.sink, hp: e.hp,
      deadT: e.deadT, fallX: e.fallX, fallZ: e.fallZ, fallYaw: e.fallYaw, fallTwist: e.fallTwist, standYaw: e.standYaw })),
  };
}
