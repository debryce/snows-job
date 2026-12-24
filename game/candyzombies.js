import { struck, slowOf, passed } from './slow.js';
import * as THREE from 'three';
import { sweptWorldHit, clearShot } from './projectilecollision.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { chooseDeathPose, applyDeathPose } from './deathpose.js';
import { shoulder } from './mobnav.js';
import { infect, createDrips } from './candyrot.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { playWhoosh, playMonsterDeath, playDiggingUp, playCandyThrow } from './sound.js';

// The eight candy zombies from files/1.png through files/8.png. Out of sight by day. They are solid, and can be
// beaten: they rock back when hit and fall over. At night progressively more kinds leave the line-up and claw out of
// the snow around the world; at dawn they return to the line.
const SCALE = 0.74, RISE = 1.8;
const ink = new THREE.MeshBasicMaterial({ color: 0x100d0d, side: THREE.BackSide });
// Per candy, in line-up order: health, walking speed, hit damage, reach, seconds between attacks, and its own trick.
const KINDS = [
  { hp: 100, speed: 2.0, dmg: 8, reach: 1.6, wait: 1.3, roll: true },          // peppermint: spins up and rolls at you like a saw
  { hp: 120, speed: 1.9, dmg: 10, reach: 2.7, wait: 1.6, hook: true },         // candy cane: long reach, the hook yanks you in
  { hp: 70, speed: 4.5, dmg: 11, reach: 1.5, wait: 0.5, hop: true },           // gumdrop: big bouncy hops that land on you
  { hp: 90, speed: 1.6, dmg: 6, reach: 1.5, wait: 1.4, shoot: 'shard', keep: 6 }, // jolly rancher: spits sharp hard-candy shards
  { hp: 55, speed: 1.3, dmg: 5, reach: 1.3, wait: 0.7 },                       // chocolate kiss: small, slow, nippy
  { hp: 80, speed: 1.7, dmg: 6, reach: 1.5, wait: 1.4, shoot: 'sugar', keep: 7 }, // sugar stick: lobs powdered-sugar lumps
  { hp: 300, speed: 1.25, dmg: 24, reach: 2.4, wait: 0.9, heavy: true },       // chocolate bar: slow, tough, hits hardest
  { hp: 100, speed: 2.4, dmg: 5, reach: 1.9, wait: 1.2, spin: true },          // wrapped orange: whirls round hitting everything
];
// The first nights they have a fifth less health, while the player has no real weapon yet. Full health from night 7 on.
const fullHealth = (u, night) => Math.round(u.k.hp * u.f * u.f * Math.min(1, 0.8 + Math.max(0, night - 4) * 0.07));
// Now and then one comes out smaller or bigger than usual: health and hits grow (or shrink) with it.
function rollSize(u, night = 1) {
  // Large candies become steadily more common as the nights progress, while small ones become rarer.
  const bigChance = Math.min(0.78, 0.23 + Math.max(0, night - 1) * 0.1);
  const smallChance = Math.max(0.07, 0.24 - Math.max(0, night - 1) * 0.035);
  // From night 3 on, some come out huge: far tougher and harder-hitting.
  const giantChance = Math.min(0.45, Math.max(0, night - 2) * 0.1);
  if (Math.random() < giantChance) { const f = 1.45 + Math.random() * 0.25; u.f = f; u.s = SCALE * f; u.pow = f ** 1.5; u.maxHp = fullHealth(u, night); return; }
  const r = Math.random(), f = r < smallChance ? 0.8 + Math.random() * 0.08 : r < 1 - bigChance ? 1 : 1.17 + Math.random() * 0.1;
  u.f = f; u.s = SCALE * f; u.pow = f ** 1.5; u.maxHp = fullHealth(u, night);
}
// Night mobs can emerge as far as 24 units from the player. Their awareness
// must comfortably cover that whole ring so every fresh spawn immediately
// gives chase, with enough leash to keep pursuing as the player moves.
const CHASE = 32, LEASH = 48, GRAV = 12;
const materials = new Map();
function mat(color) {
  if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
  return materials.get(color);
}
const BLACK = mat(0x171313), CREAM = mat(0xfff0d0), WHITE = mat(0xfffbf2);
const EYE_GREEN = new THREE.MeshStandardMaterial({ color: 0x42df36, roughness: 0.3, emissive: 0x0c3508, emissiveIntensity: 0.28 });
const PUPIL = new THREE.MeshStandardMaterial({ color: 0x130e0e, roughness: 0.32 });
const SHINE = new THREE.MeshBasicMaterial({ color: 0xffffff });
const CANE_GLOSS = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.48 });

// One tile of the cane's stripes: two diagonal bands that meet up exactly at every edge, so they spiral round
// the cane without a seam. Across the tile is once around the cane, up the tile is CANE_PITCH along it.
const CANE_PITCH = 0.42;
const caneCanvas = document.createElement('canvas');
caneCanvas.width = caneCanvas.height = 128;
const caneBrush = caneCanvas.getContext('2d');
caneBrush.fillStyle = '#fff4dc'; caneBrush.fillRect(0, 0, 128, 128);
caneBrush.fillStyle = '#d91f2b';
for (let y = -256; y <= 128; y += 128) {
  caneBrush.beginPath(); caneBrush.moveTo(0, y); caneBrush.lineTo(128, y + 256);
  caneBrush.lineTo(128, y + 320); caneBrush.lineTo(0, y + 64); caneBrush.fill();
}
const caneTexture = new THREE.CanvasTexture(caneCanvas);
caneTexture.colorSpace = THREE.SRGBColorSpace;
caneTexture.wrapS = caneTexture.wrapT = THREE.RepeatWrapping;
caneTexture.anisotropy = 4;
const CANE = new THREE.MeshStandardMaterial({ map: caneTexture, roughness: 0.36 });
const CHOCOLATE = new THREE.MeshStandardMaterial({ color: 0x5f3524, roughness: 0.3 });

// Slime, cracks and a ragged mouth, stuck to the candy itself rather than to its eyes or limbs.
const SOCKET = new THREE.MeshStandardMaterial({ color: 0x27301c, roughness: 0.8 });
const NOT_SKIN = new Set([ink, BLACK, EYE_GREEN, PUPIL, SHINE, SOCKET, CANE_GLOSS]);
const ghoul = (root, options) => infect(root, { ink, skip: NOT_SKIN, ...options });

function canvasTexture(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

// The sugar stick's three-colour spiral, tiling like the cane's: once around across, SUGAR_PITCH up.
const SUGAR_PITCH = 0.55;
const SUGAR_STICK = new THREE.MeshStandardMaterial({ roughness: 0.28, map: canvasTexture(128, 128, (g) => {
  g.fillStyle = '#fff6cf'; g.fillRect(0, 0, 128, 128);
  for (let y = -256; y <= 128; y += 128) for (const [at, color] of [[0, '#f2548b'], [43, '#55cde0'], [86, '#f3c83d']]) {
    g.fillStyle = color; g.beginPath(); g.moveTo(0, y + at); g.lineTo(128, y + at + 256);
    g.lineTo(128, y + at + 282); g.lineTo(0, y + at + 26); g.fill();
  }
}) });

// Milk chocolate: deep brown with faint lighter streaks, as if it had been poured into the mould.
const chocolateMap = canvasTexture(128, 128, (g) => {
  g.fillStyle = '#5d321d'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 26; i++) {
    const y = (i * 47) % 128, x = (i * 71) % 128;
    g.strokeStyle = i % 2 ? 'rgba(139,86,54,.2)' : 'rgba(45,20,10,.2)'; g.lineWidth = 2 + i % 4;
    g.beginPath(); g.moveTo(x - 50, y); g.bezierCurveTo(x - 15, y - 12, x + 15, y + 12, x + 50, y); g.stroke();
  }
});
const BAR_CHOCOLATE = new THREE.MeshStandardMaterial({ map: chocolateMap, roughness: 0.3 });
const BAR_GROOVE = new THREE.MeshStandardMaterial({ color: 0x3a1c0f, roughness: 0.45 });
const FOIL = new THREE.MeshStandardMaterial({ color: 0xdde3e8, roughness: 0.25, metalness: 0.25, side: THREE.DoubleSide, flatShading: true });
// The bar's sleeve: plain blue paper with a darker band down the front, edged in gold.
const SLEEVE = new THREE.MeshStandardMaterial({ roughness: 0.42, side: THREE.DoubleSide, map: canvasTexture(512, 512, (g) => {
  g.fillStyle = '#1256ad'; g.fillRect(0, 0, 512, 512);
  g.fillStyle = '#0c3f86'; g.fillRect(150, 0, 212, 512);
  g.fillStyle = '#f0c552'; for (const x of [140, 364]) g.fillRect(x, 0, 8, 512);
}) });

// The orange candy's printed wrapper: slanted cream and red ribbons from twist to twist, with stars between.
const ORANGE_PRINT = new THREE.MeshStandardMaterial({ roughness: 0.36, map: canvasTexture(1024, 256, (g) => {
  g.fillStyle = '#f39a18'; g.fillRect(0, 0, 1024, 256);
  for (let x = -256; x < 1152; x += 128) {
    for (const [at, w, color] of [[0, 34, '#fff2d2'], [40, 10, '#d8402a']]) {
      g.fillStyle = color; g.beginPath(); g.moveTo(x + at, 0); g.lineTo(x + at + w, 0);
      g.lineTo(x + at + w + 128, 256); g.lineTo(x + at + 128, 256); g.fill();
    }
    g.fillStyle = '#ffe07a';
    for (const y of [72, 128, 184]) {
      const cx = x + 89 + y / 2;
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI / 5, r = i % 2 ? 6 : 14;
        g.lineTo(cx + Math.sin(a) * r, y - Math.cos(a) * r);
      }
      g.fill();
    }
  }
}) });

function part(parent, geometry, material, position = [0, 0, 0], outline = 1.045) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  if (outline) {
    const edge = new THREE.Mesh(geometry, ink);
    edge.scale.setScalar(outline);
    mesh.add(edge);
  }
  parent.add(mesh);
  return mesh;
}

// A gathered, pleated wrapper tail: a short twisted neck followed by a broad,
// uneven sheet.  From the front it reads as thin crinkled foil, not a cone.
function wrapperTail(root, side, x, y, material, size = 1) {
  const neck = part(root, new THREE.CylinderGeometry(0.12 * size, 0.17 * size, 0.3 * size, 10), material,
    [x + side * 0.13 * size, y, 0], 1.035);
  neck.rotation.z = side * Math.PI / 2;

  const geo = new THREE.BufferGeometry();
  const positions = [], indices = [];
  const bands = 8;
  for (let face = 0; face < 2; face++) {
    const zSign = face ? -1 : 1;
    for (let i = 0; i <= bands; i++) {
      const v = i / bands;
      const yy = (v - 0.5) * 0.72 * size;
      const crinkle = (i % 2 ? 0.055 : -0.035) * size;
      positions.push(
        x + side * 0.23 * size, y + yy * 0.34, zSign * (0.12 * size + crinkle),
        x + side * (0.69 + (i % 2 ? 0.04 : -0.025)) * size, y + yy, zSign * (0.07 * size - crinkle * 0.4),
      );
    }
    const base = face * (bands + 1) * 2;
    for (let i = 0; i < bands; i++) {
      const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
      if (face) indices.push(a, c, b, b, c, d); else indices.push(a, b, c, b, d, c);
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices); geo.computeVertexNormals();
  part(root, geo, material, [0, 0, 0], 1.018);

  // The stamped zig-zag seam along the open end sells the wrapper edge.
  for (let i = 0; i < bands; i++) {
    const yy = ((i + 0.5) / bands - 0.5) * 0.72 * size;
    const tooth = part(root, new THREE.BoxGeometry(0.07 * size, 0.055 * size, 0.18 * size), material,
      [x + side * (0.71 + (i % 2 ? 0.04 : -0.025)) * size, y + yy, 0], 1.02);
    tooth.rotation.z = side * (i % 2 ? 0.1 : -0.1);
  }
}

// y, z and spread are where the eyes meet the candy's surface. The eyeballs are sunk into it, and on round candy
// `turn` (outward) and `tilt` (upward) set them flush with the curve.
function angryEyes(root, y, z, spread, size = 0.13, turn = 0, tilt = 0) {
  size *= 0.76;
  for (const side of [-1, 1]) {
    const socket = new THREE.Group();
    socket.position.set(side * spread, y, z);
    socket.rotation.set(-tilt, side * turn, 0, 'YXZ');
    root.add(socket);
    part(socket, new THREE.SphereGeometry(size, 14, 10), EYE_GREEN, [0, 0, -size * 0.42], 1.07);
    // Sunken, bruised skin round the eye.
    part(socket, new THREE.SphereGeometry(size, 14, 8), SOCKET, [0, -size * 0.12, 0], 0).scale.set(1.32, 1.36, 0.26);
    const pupil = part(socket, new THREE.SphereGeometry(size * 0.38, 10, 7), PUPIL, [0, -size * 0.02, size * 0.54], 0);
    pupil.scale.set(1, 1, 0.45);
    part(socket, new THREE.SphereGeometry(size * 0.13, 6, 4), SHINE, [-size * 0.2, size * 0.23, size * 0.68], 0);
    const brow = part(socket, new THREE.BoxGeometry(size * 2.25, size * 0.32, size * 0.5), BLACK, [0, size * 0.88, size * 0.1], 0);
    brow.rotation.z = side * 0.34;
  }
}

function cylinderBetween(parent, radius, length, material, y) {
  return part(parent, new THREE.CylinderGeometry(radius, radius * 1.04, length, 9), material, [0, y, 0], 1.06);
}

// Every drawing gets the same bendy black-liquorice cartoon limbs.  Shoulder
// pivots let the arms ease from relaxed at the sides into a zombie reach.
// `lift` raises the whole candy built so far, so it stands up on long legs.
function addLimbs(root, width = 0.62, shoulderY = 1.05, legY = 0.2, centerX = 0, lift = 0) {
  for (const child of root.children) child.position.y += lift;
  root.userData.lift = lift;
  shoulderY += lift; legY += lift;
  // The candy's own size, down to the ground: what can be hit and walked into.
  const box = root.userData.box = new THREE.Box3().setFromObject(root); box.min.y = 0;
  const arms = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(centerX + side * width, shoulderY, 0);
    shoulder.rotation.z = side * -0.13;
    root.add(shoulder);
    cylinderBetween(shoulder, 0.075, 0.43, BLACK, -0.205);
    const elbow = new THREE.Group(); elbow.position.y = -0.41; shoulder.add(elbow);
    elbow.rotation.z = side * 0.14;
    cylinderBetween(elbow, 0.068, 0.4, BLACK, -0.19);
    const hand = part(elbow, new THREE.SphereGeometry(0.105, 9, 6), BLACK, [0, -0.4, 0], 1.04);
    hand.scale.set(1.05, 0.9, 0.82);
    arms.push({ shoulder, elbow, side });
  }
  const legs = root.userData.legs = [];
  for (const side of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(centerX + side * width * 0.48, legY, 0); root.add(hip);
    legs.push(hip);
    hip.rotation.z = side * 0.09;
    const legLength = Math.max(0.08, legY - 0.14);
    cylinderBetween(hip, 0.06, legLength, BLACK, -legLength * 0.5);
    const foot = part(hip, new THREE.SphereGeometry(0.12, 10, 6), BLACK, [0, 0.078 - legY, 0.07], 1.04);
    foot.scale.set(0.9, 0.62, 1.45);
  }
  root.userData.arms = arms;
}

function peppermint() {
  const root = new THREE.Group();
  const disk = part(root, new THREE.CylinderGeometry(0.88, 0.88, 0.38, 20), mat(0xd92d35), [0, 1.05, 0]);
  disk.rotation.x = Math.PI / 2;
  // A raised cream spiral on its face preserves the hand-drawn swirl.
  const points = [];
  for (let a = 0; a < Math.PI * 4.4; a += 0.22) {
    const r = 0.055 + a * 0.055;
    points.push(new THREE.Vector3(Math.cos(a) * r, 1.05 + Math.sin(a) * r, 0.235));
  }
  part(root, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 54, 0.07, 6, false), CREAM, [0, 0, 0], 1.08);
  part(root, new THREE.TorusGeometry(0.74, 0.035, 6, 28), WHITE, [0, 1.05, 0.245], 0);
  angryEyes(root, 1.07, 0.29, 0.38, 0.13);
  addLimbs(root, 0.88, 1.12, 0.52, 0, 0.38);
  ghoul(root, { seed: 1, mouth: { y: 0.71, w: 0.27, h: 0.17, flat: true }, splats: [[-0.32, 1.55, 0.12], [0.2, 1.3, 0.13, Math.PI]],
    cracks: [[0.36, 1.72, 0.5, -0.9], [0.72, 0.95, 0.5, -2], [-0.74, 0.95, 0.45, -1.1], [-0.35, 1.5, 0.7, -1, Math.PI]] });
  return root;
}

// A straight shaft, a half-circle crook, then a short straight end coming down parallel to the shaft.
const CANE_X = -0.22, CANE_BASE = 0.3, CANE_SHAFT = 2.75, CANE_BEND = 0.42, CANE_DROP = 0.34, CANE_R = 0.2;
function caneTube(radius) {
  const arc = Math.PI * CANE_BEND, length = CANE_SHAFT + arc + CANE_DROP, top = CANE_BASE + CANE_SHAFT;
  const curve = new THREE.Curve();
  curve.getPoint = (t, out = new THREE.Vector3()) => {
    const s = t * length;
    if (s <= CANE_SHAFT) return out.set(CANE_X, CANE_BASE + s, 0);
    if (s >= CANE_SHAFT + arc) return out.set(CANE_X + CANE_BEND * 2, top - (s - CANE_SHAFT - arc), 0);
    const a = (s - CANE_SHAFT) / CANE_BEND;
    return out.set(CANE_X + CANE_BEND * (1 - Math.cos(a)), top + CANE_BEND * Math.sin(a), 0);
  };
  const geo = new THREE.TubeGeometry(curve, 80, radius, 18, false), uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i) * length / CANE_PITCH);
  return geo;
}

function candyCane() {
  const root = new THREE.Group(), hookX = CANE_X + CANE_BEND * 2, hookEnd = CANE_BASE + CANE_SHAFT - CANE_DROP;
  // The outline is a fatter tube of its own: a scaled-up copy would slide off the bend.
  part(root, caneTube(CANE_R), CANE, [0, 0, 0], 0);
  part(root, caneTube(CANE_R + 0.025), ink, [0, 0, 0], 0);
  for (const [x, y] of [[CANE_X, CANE_BASE], [hookX, hookEnd]]) {
    const cap = new THREE.SphereGeometry(1, 18, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    part(root, cap, mat(0xd91f2b), [x, y, 0], 0).scale.set(CANE_R, 0.1, CANE_R);
    part(root, cap, ink, [x, y, 0], 0).scale.set(CANE_R + 0.025, 0.125, CANE_R + 0.025);
  }
  // Gloss catches light like polished hard candy instead of matte painted tubing.
  part(root, new THREE.CapsuleGeometry(0.03, CANE_SHAFT - 0.55, 4, 6), CANE_GLOSS, [CANE_X - 0.075, CANE_BASE + CANE_SHAFT / 2 + 0.12, 0.165], 0);
  // Its face sits on the straight end of the hook.
  const face = new THREE.Group(); face.position.x = hookX; root.add(face);
  angryEyes(face, hookEnd + 0.25, 0.15, 0.132, 0.105, 0.68);
  // Both shoulders begin at the shaft's surface so the arms visibly join it.
  addLimbs(root, 0.20, 1.85, 0.36, CANE_X, 0.3);
  root.userData.solid = root.userData.box.clone(); root.userData.solid.max.x = CANE_X + CANE_R; // you can walk under the hook
  ghoul(root, { seed: 2, cx: CANE_X, mouth: { x: CANE_BEND * 2, y: hookEnd + 0.085, w: 0.11, h: 0.1 }, splats: [[0, 2.75, 0.095], [0, 2.1, 0.09, Math.PI]],
    cracks: [[0.05, 1.75, 0.5, -1.7], [-0.06, 0.95, 0.45, -1.4], [CANE_BEND, hookEnd + 0.8, 0.35, -0.3], [0, 2.75, 0.5, -1.5, Math.PI], [0, 1.3, 0.5, -1.6, Math.PI / 2]] });
  return root;
}

function gumdrop() {
  const root = new THREE.Group(), purple = mat(0x8926b4);
  const dome = part(root, new THREE.SphereGeometry(0.72, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.72), purple, [0, 0.62, 0]);
  dome.scale.y = 1.35;
  part(root, new THREE.CylinderGeometry(0.72, 0.72, 0.3, 16), purple, [0, 0.18, 0]);
  const sugar = mat(0xd9a6ee);
  for (const [x, y, z] of [[-.42,.62,.54],[.38,.43,.61],[-.18,1.03,.57],[.24,.88,.64],[-.5,.32,.42]])
    part(root, new THREE.IcosahedronGeometry(0.035, 0), sugar, [x, y, z], 0);
  angryEyes(root, 0.72, 0.64, 0.31, 0.14, 0.44);
  addLimbs(root, 0.68, 0.73, 0.19, 0, 0.5);
  ghoul(root, { seed: 3, mouth: { y: 0.44, w: 0.22, h: 0.14 }, splats: [[0.12, 1.3, 0.115], [-0.1, 0.95, 0.13, Math.PI]],
    cracks: [[-0.2, 1.4, 0.45, -2.1], [0.52, 0.62, 0.45, -1.8], [-0.5, 0.55, 0.4, -1.3], [0.25, 1.2, 0.6, -1.2, Math.PI]] });
  return root;
}

// The Jolly Rancher's wrapper: shiny tinted film with the candy block showing through it
// and light creases running into the twists. One copy covers the front, another the back.
const RANCHER_PRINT = new THREE.MeshStandardMaterial({ roughness: 0.16, side: THREE.DoubleSide, map: canvasTexture(512, 1024, (g) => {
  g.fillStyle = '#62b9f5'; g.fillRect(0, 0, 512, 1024);
  for (let i = 0; i < 34; i++) { // creases in the twisted ends
    const x = i * 15.5 + (i * 37) % 9;
    g.fillStyle = i % 2 ? 'rgba(235,249,255,.6)' : 'rgba(18,86,170,.38)';
    for (const [y, h] of [[0, 205 + (i * 53) % 45], [1024, -205 - (i * 29) % 45]]) { g.beginPath(); g.moveTo(x - 5, y); g.lineTo(x + 5, y); g.lineTo(x, y + h); g.fill(); }
  }
  const block = (pad, color) => { g.fillStyle = color; g.beginPath(); g.roundRect(108 - pad, 268 - pad, 296 + pad * 2, 488 + pad * 2, 46 + pad); g.fill(); };
  block(9, '#0b3f8c'); block(0, '#1268d2');
  g.fillStyle = '#2f8bee'; g.beginPath(); g.roundRect(128, 288, 256, 448, 34); g.fill(); // the hard candy's bevelled face
  // Glare on the film.
  g.fillStyle = 'rgba(255,255,255,.5)';
  for (const [x, y, w, h] of [[84, 300, 13, 300], [84, 625, 13, 60], [424, 420, 9, 250]]) { g.beginPath(); g.roundRect(x, y, w, h, 6); g.fill(); }
  g.fillStyle = 'rgba(255,255,255,.26)';
  g.beginPath(); g.moveTo(300, 290); g.lineTo(352, 290); g.lineTo(160, 482); g.lineTo(160, 430); g.fill();
}) });

// One sheet of film: a soft box round the candy that pinches into a twist at each end and fans out past it.
function rancherWrapper() {
  const HALF = 24, ROWS = 64, LOW = -1.26, HIGH = 1.38;
  // Distance from the middle: half width, half depth, how round (0 box, 1 ellipse), pleat depth, turn of the twist.
  const keys = [[0, 0.51, 0.25, 0, 0.002, 0], [0.7, 0.5, 0.245, 0, 0.005, 0], [0.8, 0.45, 0.22, 0.3, 0.022, 0.15], [0.92, 0.25, 0.16, 1, 0.026, 0.8],
    [1.0, 0.1, 0.09, 1, 0.014, 1.6], [1.07, 0.12, 0.08, 1, 0.018, 2.4], [1.18, 0.29, 0.07, 1, 0.04, 3], [1.38, 0.47, 0.08, 1, 0.06, Math.PI]];
  const at = (d) => {
    let i = 0; while (i < keys.length - 2 && d > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], t = Math.min(1, (d - a[0]) / (b[0] - a[0])), k = t * t * (3 - 2 * t);
    return a.map((v, j) => v + (b[j] - v) * k);
  };
  const cols = []; // angle of every column, the side seams doubled so front and back each get their own print
  for (let half = 0; half < 2; half++) for (let i = 0; i <= HALF; i++) cols.push(Math.PI * (1 - half - i / HALF));
  const point = (a, y) => {
    const [, w, depth, round, pleat, turn] = at(Math.abs(y)), c = Math.cos(a), s = Math.sin(a);
    const hw = y < -1.03 ? Math.min(w, 0.17) : w; // the lower fan is kept narrow, between the legs
    const r = (Math.abs(c / hw) ** 6 + Math.abs(s / depth) ** 6) ** (-1 / 6), fold = Math.cos(a * 8 + y * 2) * pleat;
    const x = c * (r + (hw - r) * round) + c * fold * 0.5, z = s * (r + (depth - r) * round) + (round ? Math.sign(s) * Math.min(1, Math.abs(s) * 3) : s) * fold;
    const t = turn * Math.sign(y), end = Math.max(0, Math.abs(y) - 1.2) * 0.35 * Math.cos(a * 8);
    return [x * Math.cos(t) + z * Math.sin(t), y + end, z * Math.cos(t) - x * Math.sin(t)];
  };
  // How far across the print each column is, measured round the middle.
  const across = []; let run = 0;
  cols.forEach((a, i) => {
    if (i % (HALF + 1) === 0) run = 0; else { const p = point(a, 0), q = point(cols[i - 1], 0); run += Math.hypot(p[0] - q[0], p[2] - q[2]); }
    across.push(run);
  });
  const pos = [], uv = [], idx = [], n = cols.length;
  for (let r = 0; r <= ROWS; r++) {
    const y = LOW + (HIGH - LOW) * r / ROWS;
    cols.forEach((a, i) => { pos.push(...point(a, y)); uv.push(across[i] / run, (y + 1.35) / 2.7); });
    if (r < ROWS) for (let i = 0; i < n - 1; i++) if (i !== HALF) { const k = r * n + i; idx.push(k, k + 1, k + n, k + 1, k + n + 1, k + n); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const normal = geo.attributes.normal, u = new THREE.Vector3(), v = new THREE.Vector3();
  for (let r = 0; r <= ROWS; r++) for (const [i, j] of [[HALF, HALF + 1], [0, n - 1]]) { // no crease down the seams
    u.fromBufferAttribute(normal, r * n + i).add(v.fromBufferAttribute(normal, r * n + j)).normalize();
    normal.setXYZ(r * n + i, u.x, u.y, u.z); normal.setXYZ(r * n + j, u.x, u.y, u.z);
  }
  // The outline is the same sheet pushed outwards, so it stays even round the thin fans.
  const edge = geo.clone(), p = edge.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + normal.getX(i) * 0.022, p.getY(i) + normal.getY(i) * 0.022 + (i < n ? -0.02 : i >= p.count - n ? 0.02 : 0), p.getZ(i) + normal.getZ(i) * 0.022);
  return { geo, edge };
}

function jollyRancher() {
  const root = new THREE.Group(), { geo, edge } = rancherWrapper();
  part(root, geo, RANCHER_PRINT, [0, 0.92, 0], 0).add(new THREE.Mesh(edge, ink));
  angryEyes(root, 1.24, 0.255, 0.22, 0.12);
  addLimbs(root, 0.52, 1.14, 0.21, 0, 0.6);
  ghoul(root, { seed: 4, mouth: { y: 0.92, w: 0.21, h: 0.16 }, splats: [[-0.27, 1.52, 0.095], [0.1, 1.2, 0.125, Math.PI]],
    cracks: [[0.36, 1.62, 0.36, -2.4], [0.4, 0.85, 0.5, -2], [-0.4, 0.8, 0.45, -1.1], [-0.25, 1.4, 0.6, -1.1, Math.PI]] });
  return root;
}

function chocolateKiss() {
  const root = new THREE.Group();
  // The teardrop outline of a real Kiss: flat base, fat rounded bottom, then a swoop in to a fine tip.
  const profile = new THREE.SplineCurve([
    [0.5, 0], [0.67, 0.04], [0.76, 0.15], [0.77, 0.28], [0.72, 0.43], [0.61, 0.58], [0.46, 0.73],
    [0.32, 0.88], [0.21, 1.03], [0.125, 1.18], [0.06, 1.33], [0.022, 1.43],
  ].map(([r, y]) => new THREE.Vector2(r, y - 0.6))).getPoints(36);
  const body = new THREE.LatheGeometry([new THREE.Vector2(0, -0.6), ...profile, new THREE.Vector2(0, 0.85)], 32);
  part(root, body, CHOCOLATE, [0, 1.02, 0], 1.04);
  angryEyes(root, 0.95, 0.61, 0.22, 0.13, 0.33, 0.45);
  addLimbs(root, 0.71, 0.9, 0.48, 0, 0.14);
  root.userData.idleArm = 0.35; // hangs its arms out around its wide bottom
  ghoul(root, { seed: 5, rim: 0xb58058, mouth: { y: 0.67, w: 0.23, h: 0.15 }, splats: [[0, 1.5, 0.085], [-0.1, 0.95, 0.13, Math.PI]],
    cracks: [[0.14, 1.42, 0.36, -1.5], [0.5, 0.9, 0.45, -1.4], [-0.48, 0.9, 0.45, -1.8], [0.2, 1.15, 0.6, -1.2, Math.PI]] });
  return root;
}

function sugarStick() {
  const root = new THREE.Group();
  // Shaft and both rounded ends are one surface, so the spiral runs unbroken over the top.
  const R = 0.27, half = 1.05, profile = [];
  for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; profile.push(new THREE.Vector2(Math.sin(a) * R, -half - Math.cos(a) * R)); }
  for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; profile.push(new THREE.Vector2(Math.cos(a) * R, half + Math.sin(a) * R)); }
  const along = [0];
  for (let i = 1; i < profile.length; i++) along.push(along[i - 1] + profile[i].distanceTo(profile[i - 1]));
  const stick = new THREE.LatheGeometry(profile, 20), uv = stick.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, along[i % profile.length] / SUGAR_PITCH);
  part(root, stick, SUGAR_STICK, [0, 1.18, 0], 1.055);
  // Coarse sugar crystals catch light around the striped hard-candy stick.
  const crystal = mat(0xfff4d2);
  for (const [a, y] of [[.3,.45],[2.2,.72],[4.5,.98],[1.4,1.28],[3.4,1.58],[5.5,1.88],[2.7,2.1]])
    part(root, new THREE.IcosahedronGeometry(0.035, 0), crystal, [Math.cos(a) * .28, y, Math.sin(a) * .28], 0);
  angryEyes(root, 1.92, 0.242, 0.12, 0.1, 0.46);
  addLimbs(root, 0.28, 1.18, 0.17, 0, 0.65);
  ghoul(root, { seed: 6, mouth: { y: 1.7, w: 0.14, h: 0.12 }, splats: [[-0.06, 2.24, 0.08], [0, 1.7, 0.095, Math.PI]],
    cracks: [[0.1, 2.36, 0.26, -1.2], [0.04, 1.4, 0.5, -1.7], [-0.08, 0.85, 0.4, -1.3], [0, 2.1, 0.5, -1.5, Math.PI], [0, 1.4, 0.5, -1.6, Math.PI / 2]] });
  return root;
}

// A paper sleeve round the bar, open at the top with a torn edge that dips in the middle.
const torn = (i, seed) => { const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v); };
function tornSleeve(grow, extraTop, seed) {
  const w = 0.515 + grow, d = 0.213 + grow, r = 0.09, rows = 6;
  const outline = new THREE.Path();
  outline.moveTo(-w, 0); outline.lineTo(-w, d - r); outline.absarc(-w + r, d - r, r, Math.PI, Math.PI / 2, true);
  outline.lineTo(w - r, d); outline.absarc(w - r, d - r, r, Math.PI / 2, 0, true);
  outline.lineTo(w, -d + r); outline.absarc(w - r, -d + r, r, 0, -Math.PI / 2, true);
  outline.lineTo(-w + r, -d); outline.absarc(-w + r, -d + r, r, -Math.PI / 2, -Math.PI, true);
  outline.lineTo(-w, 0);
  const n = 96, points = outline.getSpacedPoints(n), position = [], uvs = [], index = [];
  points.forEach((p, i) => {
    const k = i % n;
    const top = 1.14 + 0.17 * Math.abs(p.x / w) ** 1.5 + (torn(k, seed) - 0.5) * 0.08 + (k % 8 < 4 ? 0.025 : -0.025) + extraTop;
    for (let j = 0; j <= rows; j++) {
      const t = j / rows, y = 0.08 + (top - 0.08) * t;
      const flare = 1 + t ** 6 * (0.03 + torn(k, seed + 3) * 0.035); // the torn lip curls out a little
      position.push(p.x * flare, y, p.y * flare);
      uvs.push(i / n * 2, y / 1.4);
      if (i < n && j < rows) {
        const a = i * (rows + 1) + j, b = a + rows + 1;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(index); geo.computeVertexNormals();
  return geo;
}

// A half-unwrapped chocolate bar: moulded segments on top, torn foil and paper round the rest.
function chocolateBar() {
  // The bar and its face are built small and doubled; the limbs stay the size everyone else's are.
  const root = new THREE.Group(), bar = new THREE.Group(); bar.scale.setScalar(2); root.add(bar);
  part(bar, new RoundedBoxGeometry(0.96, 1.5, 0.26, 3, 0.05), BAR_GROOVE, [0, 1.35, 0], 1.022);
  // Pillowy moulded segments with sloped sides, on both faces of the bar.
  const w = 0.1, h = 0.083, shape = new THREE.Shape();
  shape.moveTo(-w, -h); shape.lineTo(w, -h); shape.lineTo(w, h); shape.lineTo(-w, h); shape.closePath();
  const segment = new THREE.ExtrudeGeometry(shape, { depth: 0.01, bevelThickness: 0.06, bevelSize: 0.044, bevelSegments: 4, curveSegments: 4 });
  const segments = [];
  for (const x of [-0.305, 0, 0.305]) for (const y of [1.935, 1.665, 1.395, 1.125]) {
    segments.push(segment.clone().translate(x, y, 0.12));
    segments.push(segment.clone().rotateY(Math.PI).translate(x, y, -0.12));
  }
  part(bar, mergeGeometries(segments), BAR_CHOCOLATE, [0, 0, 0], 0);
  part(bar, tornSleeve(-0.014, 0.06, 5), FOIL, [0, 0, 0], 0);
  part(bar, tornSleeve(0, 0, 1), SLEEVE, [0, 0, 0], 0);
  part(bar, tornSleeve(0.013, 0.007, 1), ink, [0, 0, 0], 0);
  part(bar, new RoundedBoxGeometry(1.02, 0.16, 0.416, 3, 0.06), mat(0x1256ad), [0, 0.1, 0], 1.025); // folded-under end
  angryEyes(bar, 1.69, 0.195, 0.305, 0.115);
  addLimbs(root, 1.05, 1.9, 0.3, 0, 0.45);
  ghoul(root, { seed: 7, rim: 0xb58058, mouth: { y: 2.96, w: 0.38, h: 0.24, flat: true }, splats: [[-0.6, 3.9, 0.15], [0.2, 3.2, 0.2, Math.PI]],
    cracks: [[0.25, 4.1, 0.75, -2.2], [0.88, 3.1, 0.6, -2.1], [-0.88, 3.1, 0.55, -1], [0.6, 2, 0.95, -2], [-0.7, 1.1, 0.7, -0.9], [-0.5, 3.9, 1, -1.1, Math.PI], [0.4, 1.8, 0.9, -1.9, Math.PI]] });
  return root;
}

function orangeWrappedCandy() {
  const root = new THREE.Group(), orange = mat(0xf39a18);
  const body = part(root, new THREE.SphereGeometry(0.72, 24, 16).rotateZ(Math.PI / 2), ORANGE_PRINT, [0, 1.0, 0]);
  body.scale.set(1.3, 0.78, 0.66);
  for (const side of [-1, 1]) wrapperTail(root, side, side * 0.76, 1, orange, 0.88);
  angryEyes(root, 1.08, 0.455, 0.28, 0.12, 0.17, 0.1);
  addLimbs(root, 0.78, 0.98, 0.48);
  ghoul(root, { seed: 8, mouth: { y: 0.79, w: 0.19, h: 0.13 }, splats: [[-0.12, 1.4, 0.095], [0.1, 1.15, 0.13, Math.PI]],
    cracks: [[0.3, 1.48, 0.36, -0.5], [0.68, 1.12, 0.45, -1.8], [-0.66, 1.15, 0.5, -1.3], [-0.3, 1.35, 0.6, -0.9, Math.PI]] });
  return root;
}

export function createCandyZombies(scene, heightAt, saved) {
  const group = new THREE.Group();
  group.name = 'candyZombieLineup';
  scene.add(group);
  const models = [peppermint(), candyCane(), gumdrop(), jollyRancher(), chocolateKiss(), sugarStick(), chocolateBar(), orangeWrappedCandy()];

  // Where they wait, unseen, between nights: each has its own spot in a row under the snow.
  const player = new THREE.Vector3(-32.44734401223878, 0, 26.879980025167892);
  const yaw = -2.460308835215446;
  const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const across = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const center = player.clone().addScaledVector(forward, 8.5);
  models.forEach((model, i) => {
    const at = center.clone().addScaledVector(across, (i - 3.5) * 2.05);
    model.name = `candyZombie${i + 1}`;
    model.scale.setScalar(SCALE);
    model.position.set(at.x, heightAt(at.x, at.z), at.z);
    model.rotation.order = 'YXZ';
    model.rotation.y = yaw;
    model.userData.baseYaw = yaw;
    model.userData.baseY = model.position.y;
    model.userData.phase = i * 0.83;
    const u = model.userData;
    u.k = KINDS[i]; rollSize(u); u.hp = u.maxHp; model.scale.setScalar(u.s);
    u.home = new THREE.Vector3(at.x, model.position.y, at.z); u.face = yaw;
    u.lineHome = u.home.clone(); u.lineYaw = yaw; u.spawned = false; u.rising = 0;
    u.dead = 0; u.kick = 0; u.atk = -1; u.atkWait = 1; u.walk = 0; u.vy = 0; u.air = false; u.hopWait = 0.4; u.squash = 0;
    u.rollT = 0; u.rollWait = 2; u.spinT = 0; u.spinWait = 1.5; u.tick = 0; u.shotWait = 1.5;
    model.visible = false;
    group.add(model);
  });
  const drip = createDrips(group, models, ink);
  // What the throwers throw: lumps of powdered sugar that arc over, and sharp shards of hard candy that fly straight.
  let world = {};
  const probe = new THREE.Vector3();
  const shotProbe = new THREE.Vector3(), shotOld = new THREE.Vector3();
  const lumpGeo = new THREE.IcosahedronGeometry(0.13, 1), lp = lumpGeo.attributes.position;
  for (let i = 0; i < lp.count; i++) { const n = 0.78 + Math.abs(Math.sin(lp.getX(i) * 41 + lp.getY(i) * 23 + lp.getZ(i) * 17)) * 0.38; lp.setXYZ(i, lp.getX(i) * n, lp.getY(i) * n, lp.getZ(i) * n); }
  lumpGeo.computeVertexNormals();
  const shardGeo = new THREE.OctahedronGeometry(0.11, 0); shardGeo.scale(0.7, 0.7, 2.1);
  const SUGAR = new THREE.MeshStandardMaterial({ color: 0xfbf8f1, roughness: 0.95, flatShading: true });
  const SHARD = new THREE.MeshStandardMaterial({ color: 0x3d8bff, roughness: 0.15, transparent: true, opacity: 0.85, emissive: 0x08204a, emissiveIntensity: 0.4 });
  const shots = [];
  for (let i = 0; i < 12; i++) {
    const sugar = i < 6, mesh = new THREE.Mesh(sugar ? lumpGeo : shardGeo, sugar ? SUGAR : SHARD);
    const edge = new THREE.Mesh(mesh.geometry, ink); edge.scale.setScalar(1.22); mesh.add(edge);
    mesh.visible = false; group.add(mesh);
    shots.push({ mesh, kind: sugar ? 'sugar' : 'shard', live: false, v: new THREE.Vector3(), life: 0 });
  }
  const aim = new THREE.Vector3();
  // Only thrown with nothing solid between it and the player.
  const sightFrom = new THREE.Vector3(), sightTo = new THREE.Vector3(), sightProbe = new THREE.Vector3();
  const canHit = (model, player) => clearShot(sightFrom.set(model.position.x, model.userData.baseY + 1.3, model.position.z), sightTo.set(player.x, player.y - 0.55, player.z),
    0.1, world.projectileSolids || world.solids, sightProbe, world.wallAt);
  function fire(model, kind, player) {
    const s = shots.find((o) => !o.live && o.kind === kind); if (!s) return;
    const from = s.mesh.position.set(model.position.x, model.userData.baseY + 1.3, model.position.z);
    aim.set(player.x, player.y - 0.55, player.z).sub(from);
    if (kind === 'sugar') { // a lob that comes down on the player
      const T = THREE.MathUtils.clamp(aim.length() / 20, 0.25, 0.6); // fast, fairly flat lob
      s.v.set(aim.x / T, aim.y / T + 0.5 * GRAV * T, aim.z / T);
    } else s.v.copy(aim).setLength(15);
    s.pow = model.userData.pow || 1; s.live = true; s.life = 3; s.mesh.visible = true; s.spin = Math.random() * 6;
  }
  function updateShots(dt, player, active) {
    for (const s of shots) {
      if (!s.live) continue;
      const m = s.mesh.position;
      shotOld.copy(m);
      if (s.kind === 'sugar') s.v.y -= GRAV * dt;
      m.addScaledVector(s.v, dt); s.life -= dt;
      if (s.kind === 'sugar') s.mesh.rotation.set(s.life * 7, s.life * 5, 0);
      else s.mesh.lookAt(m.x + s.v.x, m.y + s.v.y, m.z + s.v.z);
      let walled = sweptWorldHit(shotOld, m, s.kind === 'sugar' ? 0.13 : 0.1,
        world.projectileSolids || world.solids, shotProbe);
      // Keep the igloo's detailed brick test as well, including its curved upper shell.
      for (let k = 0; k < 3 && !walled; k++) walled = !!world.wallAt?.(m.x - s.v.x * dt * k / 3, m.y - s.v.y * dt * k / 3, m.z - s.v.z * dt * k / 3);
      const hx = player.x - m.x, hz = player.z - m.z;
      const hitPlayer = active && !walled && Math.hypot(hx, hz) < 0.5 && m.y > player.y - 1.75 && m.y < player.y + 0.2;
      if (hitPlayer) { const l = Math.hypot(s.v.x, s.v.z) || 1; world.onAttack?.(Math.round((s.kind === 'sugar' ? 7 : 6) * s.pow), s.v.x / l, s.v.z / l, 1.5, null); }
      if (hitPlayer || walled || s.life <= 0 || m.y < heightAt(m.x, m.z) || !active) { s.live = false; s.mesh.visible = false; }
    }
  }
  let time = 0;
  const local = new THREE.Ray(), inverse = new THREE.Matrix4(), hit = new THREE.Vector3();
  // Knocked over, then sinking into the snow. It stays down until the next night's roster is chosen.
  function fallen(model, dt, player) {
    const u = model.userData, box = u.box;
    if (u.dropping) { // beaten in mid-air: comes down first, and only then falls over
      const p = model.position;
      u.vy -= GRAV * dt; p.x += u.hvx * dt; p.z += u.hvz * dt; p.y += u.vy * dt;
      probe.set(p.x, u.baseY + 1.7, p.z); world.solids?.(probe, 0.6, u.baseY); p.x = probe.x; p.z = probe.z;
      u.baseY = heightAt(p.x, p.z);
      if (p.y > u.baseY || u.vy > 0) return;
      p.y = u.baseY; u.dropping = false; u.vy = 0;
    }
    u.dead += dt;
    model.visible = u.dead < 2.6;
    if (!model.visible) return;
    const fall = Math.min(1, u.dead / (u.fallSpeed || 0.45)), sink = THREE.MathUtils.clamp((u.dead - 1.1) / 1.5, 0, 1);
    applyDeathPose(model, u, fall);
    const thick = (Math.abs(Math.sin(u.fallX)) * box.max.z + Math.abs(Math.sin(u.fallZ)) * box.max.x) * u.s; // lies on the snow, not in it
    model.position.y = u.baseY + thick * fall * fall - sink * thick * 2.4;
  }
  let currentNight = 0, spawnWait = 0, spawnQueue = [];
  const EASY_TO_HARD = [4, 7, 0, 3, 5, 1, 2, 6];
  const resetPose = (model) => {
    const u = model.userData;
    u.dead = 0; u.dropping = false; u.kick = 0; u.atk = -1; u.atkWait = 1; u.air = false; u.vy = 0;
    u.rollT = u.spinT = 0; u.spinZ = 0; u.throwT = 0; u.mad = false; u.rising = 0;
    model.scale.setScalar(u.s); model.rotation.set(0, u.face, 0); model.visible = true;
  };
  function returnToLine(model) {
    const u = model.userData;
    u.spawned = false; u.home.copy(u.lineHome); u.baseY = u.lineHome.y; u.baseYaw = u.lineYaw; u.face = u.lineYaw;
    model.position.copy(u.lineHome); resetPose(model); u.hp = u.maxHp;
    model.visible = false; // under the snow until a night brings it up
  }
  function clearSpawn(player, cluster = null) {
    for (let tries = 0; tries < 30; tries++) {
      // A wave picks one nearby patch of snow, then the rest of its small batch
      // claws out within a few steps of that first mob.
      const a = Math.random() * Math.PI * 2;
      const r = cluster ? 2.2 + Math.random() * 4.2 : 12 + Math.random() * 12;
      const x = (cluster?.x ?? player.x) + Math.sin(a) * r;
      const z = (cluster?.z ?? player.z) + Math.cos(a) * r;
      if (Math.hypot(x - player.x, z - player.z) < 9) continue;
      if (Math.hypot(x, z) > 93) continue;
      if (world.forbidden?.(x, z, 3)) continue; // never in the Yeti's cave
      const y = heightAt(x, z);
      if (Math.max(Math.abs(heightAt(x + 1, z) - y), Math.abs(heightAt(x - 1, z) - y), Math.abs(heightAt(x, z + 1) - y), Math.abs(heightAt(x, z - 1) - y)) > 0.28) continue;
      probe.set(x, y + 1.7, z); world.solids?.(probe, 0.8, y);
      if (Math.hypot(probe.x - x, probe.z - z) < 0.05) return { x, y, z };
    }
    return null;
  }
  // Lost the player long ago, so it may come up again near them.
  const leftBehind = (model, player) => Math.hypot(model.position.x - player.x, model.position.z - player.z) > LEASH + 8;
  // Under the snow, beaten and sunk away, or left behind: free to claw out (again).
  const canRise = (model, player) => { const u = model.userData; return !u.spawned || (u.dead ? u.dead > 2.6 : leftBehind(model, player)); };
  function emerge(model, player, night, cluster = null) {
    const at = clearSpawn(player, cluster); if (!at) return null;
    const u = model.userData;
    rollSize(u, night); u.hp = u.maxHp; u.spawned = true;
    u.home.set(at.x, at.y, at.z); u.baseY = at.y; u.baseYaw = Math.atan2(player.x - at.x, player.z - at.z); u.face = u.baseYaw;
    model.position.set(at.x, at.y - u.box.max.y * u.s * 1.05, at.z); resetPose(model); u.rising = 0.001;
    playDiggingUp(at);
    return at;
  }
  function startNight(night) {
    // The first group claws out as night begins; later groups retain their
    // breathing room so the whole roster does not arrive at once.
    currentNight = night; spawnWait = 0;
    const count = Math.min(models.length, 2 + Math.max(0, night - 1) * 2);
    spawnQueue = EASY_TO_HARD.slice(0, count);
    // Keep the gentle first-night pair predictable, then vary the order of every later wave.
    if (night > 1) for (let i = spawnQueue.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [spawnQueue[i], spawnQueue[j]] = [spawnQueue[j], spawnQueue[i]]; }
    // Later nights: more come up than there are kinds, as beaten ones claw back out again.
    const extra = Math.min(14, Math.max(0, night - 3) * 2);
    for (let i = 0; i < extra; i++) spawnQueue.push(EASY_TO_HARD[Math.floor(Math.random() * models.length)]);
    // Anything still alive from the night before stays where it is.
    for (const model of models) if (!model.userData.spawned || model.userData.dead > 2.6) returnToLine(model);
  }
  function restore(state) {
    const list = Array.isArray(state) ? state : state?.candyZombies;
    currentNight = Number.isInteger(state?.candyNight) ? state.candyNight : 0;
    spawnWait = Number.isFinite(state?.candySpawnWait) ? Math.max(0, state.candySpawnWait) : 0;
    spawnQueue = Array.isArray(state?.candySpawnQueue) ? state.candySpawnQueue.filter((i) => Number.isInteger(i) && i >= 0 && i < models.length) : [];
    if (!Array.isArray(list)) { models.forEach(returnToLine); return; }
    models.forEach((model, i) => {
      const s = list[i], u = model.userData;
      if (!s) return;
      if (Number.isFinite(s.f)) { u.f = THREE.MathUtils.clamp(s.f, 0.75, 1.75); u.s = SCALE * u.f; u.pow = u.f ** 1.5; u.maxHp = fullHealth(u, currentNight); model.scale.setScalar(u.s); }
      u.spawned = s.spawned === true;
      if (u.spawned && [s.x, s.y, s.z].every(Number.isFinite)) {
        u.home.set(s.x, s.y, s.z); u.baseY = s.y; u.baseYaw = Number.isFinite(s.ry) ? s.ry : u.lineYaw; u.face = u.baseYaw;
        model.position.set(s.x, s.y, s.z); model.rotation.set(0, u.face, 0);
      }
      u.rising = Number.isFinite(s.rising) ? THREE.MathUtils.clamp(s.rising, 0, RISE) : 0;
      u.dead = s.dead > 0 ? Math.max(3, s.dead) : 0;
      u.hp = u.dead ? 0 : Number.isFinite(s.hp) && s.hp > 0 ? Math.min(u.maxHp, s.hp) : u.maxHp;
      model.visible = !u.dead;
      if (!u.dead && !u.spawned) returnToLine(model);
    });
  }
  restore(saved);
  return {
    group,
    // onAttack(damage, dx, dz, shove, attacker): the player was hit, pushed along (dx, dz). solids(p, r, feet) keeps them out of buildings.
    setWorld(w) { world = w || {}; },
    // A hit along the ray: the nearest candy in reach takes it.
    punch(ray, damage, maxT) {
      let best = null, near = maxT;
      for (const model of models) {
        if (model.userData.dead || !model.userData.spawned || passed(model)) continue;
        model.updateMatrixWorld();
        local.copy(ray).applyMatrix4(inverse.copy(model.matrixWorld).invert());
        const inside = model.userData.box.containsPoint(local.origin);
        if (!inside && !local.intersectBox(model.userData.box, hit)) continue;
        const d = inside ? 0 : hit.applyMatrix4(model.matrixWorld).distanceTo(ray.origin);
        if (d < near) { near = d; best = model; }
      }
      if (!best) return null;
      struck(best);
      const u = best.userData, killed = (u.hp -= damage) <= 0;
      u.kick = u.k.heavy ? 0.35 : 1; u.mad = true;
      if (killed) { // a different fall every time: never the same way as the last one
        u.dead = 0.001;
        let way, tries = 0;
        do { chooseDeathPose(u, best.rotation.y - Math.PI + (Math.random() - 0.5) * 1.6, 'upright'); way = Math.sign(Math.round(u.fallX)) * 3 + Math.sign(Math.round(u.fallZ)); } while (way === u.lastFall && ++tries < 12);
        u.lastFall = way; u.fallSpeed = 0.3 + Math.random() * 0.35;
        playMonsterDeath((u.k.heavy ? 0.75 : 1.1) / u.f, 0.55, best.position);
      }
      if (killed) { u.atk = -1; u.rollT = u.spinT = 0; u.spinZ = 0; u.throwT = 0; u.dropping = u.air; if (u.air) u.vy = Math.min(u.vy, 1.5); u.air = false; best.scale.setScalar(u.s); }
      return { x: best.position.x, y: u.baseY, z: best.position.z, height: Math.min(1.7, u.box.max.y * u.s * 0.7), big: !!u.k.heavy, nightSpawn: u.spawned, killed };
    },
    // Solid to the player.
    pushOut(p, radius, feetY) {
      for (const model of models) {
        const u = model.userData, b = u.solid || u.box;
        if (u.dead || !u.spawned || feetY > model.position.y + b.max.y * model.scale.y || feetY + 1.7 < model.position.y) continue;
        const dx = p.x - model.position.x, dz = p.z - model.position.z;
        if (Math.hypot(dx, dz) > 2.5) continue;
        const c = Math.cos(model.rotation.y), s = Math.sin(model.rotation.y);
        let x = dx * c - dz * s, z = dx * s + dz * c;
        const x0 = b.min.x * u.s - radius, x1 = b.max.x * u.s + radius, z0 = b.min.z * u.s - radius, z1 = b.max.z * u.s + radius;
        if (x <= x0 || x >= x1 || z <= z0 || z >= z1) continue;
        const out = Math.min(x - x0, x1 - x, z - z0, z1 - z);
        if (out === x - x0) x = x0; else if (out === x1 - x) x = x1; else if (out === z - z0) z = z0; else z = z1;
        const ox = model.position.x + x * c + z * s - p.x, oz = model.position.z - x * s + z * c - p.z, o = Math.hypot(ox, oz);
        if (o > 1e-5) shoulder(p, model.position, ox / o, oz / o, o, { give: u.k.heavy ? 0.6 : 0.8, feet: u.baseY, size: 0.6 });
      }
    },
    restore,
    save: () => ({ candyNight: currentNight, candySpawnWait: +spawnWait.toFixed(2), candySpawnQueue: spawnQueue.slice(), candyZombies: models.map((model) => { const u = model.userData; return { hp: Math.max(0, u.hp), dead: Math.ceil(u.dead * 10) / 10, spawned: u.spawned, x: +model.position.x.toFixed(2), y: +u.baseY.toFixed(2), z: +model.position.z.toFixed(2), ry: +u.face.toFixed(2), f: +u.f.toFixed(3), rising: +u.rising.toFixed(2) }; }) }),
    update(dt, player, active = true, hours = 12, nightNumber = 0) {
      time += dt;
      dt = Math.min(dt, 0.05);
      const frameDt = dt;
      const night = hours >= 20 || hours < 5;
      if (night && nightNumber > 0 && currentNight !== nightNumber) startNight(nightNumber);
      if (!night && spawnQueue.length) spawnQueue = []; // by day no new ones come up, but those already out stay and keep fighting
      if (night && active && currentNight) {
        // Never a long wait, and it doesn't end when the night's first ones are beaten: more keep clawing out until dawn.
        const n = currentNight, longest = Math.max(16, 38 - n * 3);
        spawnWait = Math.min(spawnWait, longest) - dt;
        if (spawnWait <= 0) {
          const about = models.filter((m) => m.userData.spawned && !m.userData.dead && !leftBehind(m, player)).length;
          const room = Math.min(models.length, 2 + n) - about; // at most this many after the player at once
          // Now one on its own, now a little group from one patch of snow.
          const batch = Math.min(room, 1 + (Math.random() < 0.5 ? 1 : 0) + (n > 2 && Math.random() < 0.4 ? 1 : 0));
          let cluster = null, failed = false;
          for (let i = 0; i < batch; i++) {
            const qi = spawnQueue.findIndex((j) => canRise(models[j], player));
            let k = spawnQueue[qi];
            if (qi < 0) { // the roster is used up (or still out): any of tonight's kinds
              const free = EASY_TO_HARD.slice(0, Math.min(models.length, 2 + n * 2)).filter((j) => canRise(models[j], player));
              if (!free.length) break;
              k = free[Math.floor(Math.random() * free.length)];
            }
            const at = emerge(models[k], player, Math.max(1, nightNumber), cluster);
            if (!at) { failed = !cluster; break; }
            if (qi >= 0) spawnQueue.splice(qi, 1);
            if (!cluster) cluster = at;
          }
          spawnWait = failed ? 1.5 : longest * (0.4 + Math.random() * 0.6); // no open snow just here: try again shortly
        }
      }
      drip(time, active && models.some((m) => m.userData.spawned));
      const feetY = player.y - 1.7;
      updateShots(dt, player, active);
      for (const model of models) {
        const dt = frameDt * slowOf(model);
        const u = model.userData, k = u.k;
        const hitP = (d, ...rest) => world.onAttack?.(Math.round(d * u.pow), ...rest);
        if (u.dead) { fallen(model, dt, player); continue; }
        if (!u.spawned) { model.visible = false; continue; }
        if (u.rising > 0) {
          u.rising = Math.min(RISE, u.rising + dt);
          const t = u.rising / RISE, rise = 1 - (1 - t) ** 3, shake = (1 - t) * 0.09;
          model.position.y = u.baseY - u.box.max.y * u.s * 1.05 * (1 - rise);
          model.rotation.set(Math.sin(time * 31) * shake, u.baseYaw + Math.sin(time * 23) * shake, Math.sin(time * 27) * shake);
          for (const arm of u.arms ?? []) { arm.shoulder.rotation.x = -2.8 * (1 - rise) + Math.sin(time * 18 + arm.side) * 0.25 * (1 - t); arm.shoulder.rotation.z = arm.side * -0.1; arm.elbow.rotation.x = -0.3 * (1 - rise); }
          if (u.rising >= RISE) { u.rising = 0; model.position.y = u.baseY; model.rotation.set(0, u.baseYaw, 0); }
          continue;
        }
        const p = model.position;
        const dx = player.x - p.x, dz = player.z - p.z;
        const distance = Math.hypot(dx, dz);
        const fromHome = Math.hypot(player.x - u.home.x, player.z - u.home.z);
        const level = Math.abs(feetY - u.baseY) < 2.5;
        const chase = active && u.spawned && level && fromHome < LEASH && (distance < CHASE || u.mad);
        if (!chase) u.mad = false;
        const ease = 1 - Math.exp(-dt * 8);
        const idle = Math.sin(time * 1.55 + u.phase);
        u.atkWait -= dt; u.rollWait -= dt; u.spinWait -= dt; u.shotWait -= dt; u.hopWait -= dt;
        // Where it wants to go: at the player (ranged ones keep their distance), or back to its spot in the row.
        let tx = u.home.x - p.x, tz = u.home.z - p.z, want = Math.hypot(tx, tz) > 0.15 ? 1 : 0, faceTo = u.baseYaw;
        if (chase) {
          tx = dx; tz = dz; faceTo = Math.atan2(dx, dz);
          want = k.keep ? (distance > k.keep + 1 ? 1 : distance < k.keep - 2.5 ? -0.7 : 0) : distance > k.reach * 0.75 ? 1 : 0;
        } else if (want) faceTo = Math.atan2(tx, tz);
        const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
        let speed = k.speed * want, moved = 0;
        if (u.atk >= 0) speed *= 0.2;
        // The peppermint's roll: spins up, then rushes straight on along one line.
        if (k.roll) {
          if (chase && u.rollT <= 0 && u.rollWait <= 0 && distance > 3 && distance < 10) { u.rollT = 1.4; u.rollDx = dx / distance; u.rollDz = dz / distance; u.rollHit = false; playWhoosh(); }
          if (u.rollT > 0) {
            u.rollT -= dt; u.spinZ = Math.sin(u.rollT * 9) * 0.12; // a little side-to-side wobble, not a full spin
            if (u.rollT < 1) { tx = u.rollDx; tz = u.rollDz; speed = 5.5; } else speed = 0;
            if (!u.rollHit && distance < 1.3 && Math.abs(feetY - u.baseY) < 1.2) { u.rollHit = true; hitP(13, dx / (distance || 1), dz / (distance || 1), 5, model); }
            if (u.rollT <= 0) { u.rollWait = 3.5; u.spinZ = 0; }
          }
        }
        // The wrapped orange's whirl: spins round on the spot, catching anything close.
        if (k.spin) {
          if (chase && u.spinT <= 0 && u.spinWait <= 0 && distance < 2.3) { u.spinT = 1.3; u.tick = 0.15; playWhoosh(); }
          if (u.spinT > 0) {
            u.spinT -= dt; u.tick -= dt; u.face += dt * 16; speed = 1.2 * Math.max(0, want);
            if (u.tick <= 0) { u.tick = 0.32; if (distance < k.reach + 0.2 && Math.abs(feetY - u.baseY) < 1.3) hitP(k.dmg, dx / (distance || 1), dz / (distance || 1), 2, model); }
            if (u.spinT <= 0) u.spinWait = 2.6;
          }
        }
        // The gumdrop only gets about by bouncing, high, steering itself to come down on the player.
        if (k.hop) {
          if (!u.air) {
            speed = 0;
            if (want && u.hopWait <= 0) {
              u.air = true; u.vy = chase ? 9 : 5.5;
              const T = 2 * u.vy / GRAV, far = chase ? distance : tl;
              const h = Math.min(k.speed * (chase ? 1.6 : 1), far / T);
              u.hvx = tx * h * Math.sign(want); u.hvz = tz * h * Math.sign(want); u.squash = -0.6;
            }
          } else {
            if (chase) { const T = Math.max(0.15, u.vy / GRAV + 0.4), h = Math.min(k.speed * 1.6, distance / T); u.hvx += (dx / (distance || 1) * h - u.hvx) * Math.min(1, dt * 2.5); u.hvz += (dz / (distance || 1) * h - u.hvz) * Math.min(1, dt * 2.5); }
            u.vy -= GRAV * dt; p.x += u.hvx * dt; p.z += u.hvz * dt; p.y += u.vy * dt;
            probe.set(p.x, u.baseY + 1.7, p.z); world.solids?.(probe, 0.6, u.baseY); p.x = probe.x; p.z = probe.z; // no bouncing through walls
            const g = heightAt(p.x, p.z);
            if (p.y <= g && u.vy < 0) { // lands with a squish, hurting the player if it came down on them
              p.y = g; u.air = false; u.squash = 1; u.hopWait = chase ? 0.45 : 0.8;
              if (chase && Math.hypot(player.x - p.x, player.z - p.z) < 1.6 && feetY - g < 1.4) hitP(k.dmg, dx / (distance || 1), dz / (distance || 1), 4, model);
            }
          }
          u.squash += (0 - u.squash) * Math.min(1, dt * (u.squash > 0 ? 7 : 4));
          const s = u.air ? -0.18 * Math.min(1, Math.abs(u.vy) / 6) : u.squash;
          model.scale.set(u.s * (1 + s * 0.28), u.s * (1 - s * 0.32), u.s * (1 + s * 0.28));
        }
        // Throwers: a lump or shard every so often while it can see the player.
        if (k.shoot && chase && u.shotWait <= 0 && distance < CHASE && u.atk < 0) { u.shotWait = k.shoot === 'sugar' ? 1.9 : 1.5; u.throwT = 0.35; u.throwArm = Math.random() < 0.5 ? 0 : 1; }
        if (u.throwT > 0) { u.throwT -= dt; if (u.throwT <= 0 && canHit(model, player)) { fire(model, k.shoot, player); playCandyThrow(k.shoot, p); } }
        // Walking.
        if (!u.air && speed) {
          const step = Math.min(Math.abs(speed) * dt, want > 0 && !chase ? tl : 9);
          const nx = p.x + tx * step * Math.sign(speed), nz = p.z + tz * step * Math.sign(speed);
          probe.set(nx, u.baseY + 1.7, nz); world.solids?.(probe, 0.6, u.baseY);
          moved = Math.hypot(probe.x - p.x, probe.z - p.z); p.x = probe.x; p.z = probe.z;
        }
        // Not inside each other.
        let shoved = false;
        for (const o of models) {
          if (o === model || o.userData.dead || !o.userData.spawned) continue;
          const ex = p.x - o.position.x, ez = p.z - o.position.z, e = Math.hypot(ex, ez);
          if (e < 1.4 && e > 0.001) { const push = (1.4 - e) * 0.5; p.x += ex / e * push; p.z += ez / e * push; shoved = true; }
        }
        if (shoved && u.spawned) { probe.set(p.x, u.baseY + 1.7, p.z); world.solids?.(probe, 0.6, u.baseY); p.x = probe.x; p.z = probe.z; } // nor shoved through a wall
        if (!u.air) { u.baseY = heightAt(p.x, p.z); p.y = u.baseY; }
        // Melee: a wind-up, then the hit lands if the player is still in reach.
        const atkLen = k.heavy ? 0.7 : 0.55, hitAt = k.heavy ? 0.35 : 0.28;
        if (chase && u.atk < 0 && u.atkWait <= 0 && distance < k.reach && !u.air && u.rollT <= 0 && u.spinT <= 0 && Math.abs(feetY - u.baseY) < 1.3) { u.atk = 0; u.atkHit = false; }
        if (u.atk >= 0) {
          const before = u.atk; u.atk += dt;
          if (before < hitAt && u.atk >= hitAt) {
            playWhoosh();
            if (distance < k.reach + 0.4 && Math.abs(feetY - u.baseY) < 1.4) {
              const nx = dx / (distance || 1), nz = dz / (distance || 1);
              if (k.hook) { // yanked in toward the cane
                const pull = Math.max(0, Math.min(1.1, distance - 1.3));
                hitP(k.dmg, -nx, -nz, 1.5 + pull * 3, model); // a smooth tug, never a jump
              } else hitP(k.dmg, nx, nz, k.heavy ? 9 : 2.5, model);
            }
          }
          if (u.atk > atkLen) { u.atk = -1; u.atkWait = k.wait; }
        }
        // Turning and posing.
        if (u.spinT <= 0) { const turn = Math.atan2(Math.sin(faceTo - u.face), Math.cos(faceTo - u.face)); u.face += THREE.MathUtils.clamp(turn, -dt * 7, dt * 7); }
        u.walk += moved * 5;
        const stride = moved > 0.0005 ? Math.sin(u.walk) : 0;
        for (const [n, leg] of (u.legs ?? []).entries()) leg.rotation.x += ((n ? stride : -stride) * 0.6 - leg.rotation.x) * ease;
        model.rotation.y = u.face + (moved > 0.0005 || chase ? 0 : idle * 0.018);
        u.kick = Math.max(0, u.kick - dt * 3.2);
        const bob = moved > 0.0005 ? Math.abs(Math.sin(u.walk)) * 0.05 : 0;
        if (!u.air) p.y = u.baseY + bob;
        model.rotation.x = -0.3 * Math.sin(u.kick * Math.PI) * u.kick + (u.atk >= 0 && k.heavy ? -0.25 * Math.sin(Math.min(1, u.atk / atkLen) * Math.PI) : 0);
        model.rotation.z = u.spinZ || 0;
        const sees = chase || (active && distance < 12);
        for (const [n, arm] of (u.arms ?? []).entries()) {
          let targetX = sees ? -1.46 + idle * 0.035 : idle * 0.055, elbowX = sees ? -0.13 : -idle * 0.035;
          if (u.atk >= 0) { // up over the head, then down hard
            const t = u.atk / atkLen;
            targetX = t < hitAt / atkLen ? -2.9 : -1.0; elbowX = t < hitAt / atkLen ? -0.6 : 0;
          }
          if (u.throwT > 0 && n === u.throwArm) { targetX = -2.8; elbowX = -0.9; }
          if (k.hop && u.air) targetX = -2.6;
          arm.shoulder.rotation.x += (targetX - arm.shoulder.rotation.x) * Math.min(1, ease * (u.atk >= 0 ? 2 : 1));
          const targetZ = arm.side * (u.spinT > 0 ? -1.4 : sees ? -0.06 : u.idleArm ?? -0.13);
          arm.shoulder.rotation.z += (targetZ - arm.shoulder.rotation.z) * ease;
          arm.elbow.rotation.x += (elbowX - arm.elbow.rotation.x) * ease;
        }
      }
    },
  };
}
