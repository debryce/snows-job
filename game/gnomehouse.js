import { struck, slowOf, passed } from './slow.js';
import * as THREE from 'three';
import { PointLight } from './gfx.js';
import { bake } from './bake.js';
import { playGrumble, playKnifeDraw, playKnifeStab, playDeathCry } from './sound.js';
import { chooseDeathPose, applyDeathPose } from './deathpose.js';
import { mobStalled } from './mobnav.js';
import { stagger, reelStep, applyLean } from './stagger.js';

// A gnome's house: a fat cream mushroom stem with a round-topped wooden door, round glowing windows
// and flower boxes, under a big red spotted cap with snow on top and a crooked stone chimney.
// Stepping stones, a lantern post, a woodpile and baby mushrooms around it. Merged into a few meshes.
// The original richly detailed house now occupies the first position in the
// village ring instead of sitting in the middle of it.
const VILLAGE_CENTER = { x: -68, z: 65 };
const GAMER_HP = 260; // the two big gamers
const GAMER_POISE = 1.6; // seconds between flinches: quick hits in between don't stop them
// The player marked this spot as the village's visual center. Aim every local
// +Z (the doorway side of the model) directly at it.
const DOOR_TARGET = { x: -67.4961471853827, z: 66.93121370847774 };
const faceDoorTarget = (x, z) => Math.atan2(DOOR_TARGET.x - x, DOOR_TARGET.z - z);
export const GNOME_HOUSE = { x: -62.9486, z: 77.1952, r: 1.95 };

const ink = new THREE.MeshBasicMaterial({ color: 0x17120f, side: THREE.BackSide });
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
let sd = 7;
const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);

// Little hand-made wobble so nothing is perfectly smooth.
function wobble(geo, amt, s = rnd() * 10) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    p.setXYZ(i, x + Math.sin(y * 2.3 + z * 1.7 + s) * amt, y + Math.sin(x * 1.9 + z * 2.1 + s * 1.3) * amt * 0.5, z + Math.sin(x * 2.7 + y * 1.3 + s * 0.7) * amt);
  }
  geo.computeVertexNormals();
  return geo;
}
// An ink shell: the same shape pushed out along its normals, drawn inside-out.
function shell(geo, t) {
  const g = geo.clone(), p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * t, p.getY(i) + n.getY(i) * t, p.getZ(i) + n.getZ(i) * t);
  return g;
}

export function createGnomeHouse(scene, heightAt, saved = null) {
  const { x: HX, z: HZ } = GNOME_HOUSE;
  const root = new THREE.Group();
  root.position.set(HX, heightAt(HX, HZ) - 0.05, HZ);
  root.rotation.y = faceDoorTarget(HX, HZ);
  scene.add(root);

  const stemTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      g.strokeStyle = `rgba(150,120,80,${0.08 + rnd() * 0.15})`; g.lineWidth = 1 + rnd() * 2;
      const x = rnd() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 8, h / 3, x - 8, h * 2 / 3, x + rnd() * 6, h); g.stroke();
    }
    for (let i = 0; i < 25; i++) { g.fillStyle = 'rgba(160,130,90,0.18)'; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 3 + rnd() * 6, 2 + rnd() * 3, 0, 0, 7); g.fill(); }
  });
  stemTex.repeat.set(3, 1);
  const woodTex = canvasTex(64, 128, (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(40,20,8,0.75)'; g.fillRect(i * 16, 0, 2, h); }
    for (let i = 0; i < 26; i++) { g.strokeStyle = 'rgba(80,45,20,0.3)'; g.beginPath(); const x = rnd() * w; g.moveTo(x, 0); g.lineTo(x + rnd() * 4 - 2, h); g.stroke(); }
  });
  const M = {
    stem: mat(0xf1e2c2, { map: stemTex }),
    cap: mat(0xd2302a, { roughness: 0.6 }),
    spot: mat(0xfffaf0, { roughness: 0.7 }),
    gill: mat(0xe6cfa6, { side: THREE.DoubleSide }),
    snow: mat(0xf8fbff, { roughness: 1 }),
    door: mat(0x8a5530, { map: woodTex }),
    wood: mat(0x6e4426),
    iron: mat(0x2a2a30, { roughness: 0.5, metalness: 0.4 }),
    gold: mat(0xe6b640, { roughness: 0.3, metalness: 0.6 }),
    glow: mat(0xffd77a, { emissive: 0xffa53a, emissiveIntensity: 0.8, roughness: 0.3 }),
    stone: mat(0x9a9894, { flatShading: true }),
    leaf: mat(0x3f7a3c, { flatShading: true }),
    flowerR: mat(0xe0457b), flowerY: mat(0xffd23f), flowerB: mat(0x6a8be0),
  };
  const add = (geo, m, x = 0, y = 0, z = 0, o = {}) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    if (o.rot) mesh.rotation.set(...o.rot);
    if (o.q) mesh.quaternion.copy(o.q);
    if (o.scale) mesh.scale.set(...o.scale);
    if (o.ink !== false) mesh.add(new THREE.Mesh(shell(geo, o.inkT ?? 0.035), ink));
    (o.parent || root).add(mesh);
    return mesh;
  };

  // --- Stem (the house walls) ---
  const stemPts = [[0, 0], [1.78, 0], [1.74, 0.35], [1.64, 1.2], [1.5, 2.1], [1.38, 2.7], [0, 2.7]];
  const stemR = (y) => { for (let i = 1; i < stemPts.length - 1; i++) { const [r0, y0] = stemPts[i], [r1, y1] = stemPts[i + 1]; if (y <= y1) return r0 + (r1 - r0) * (y - y0) / (y1 - y0); } return 1.38; };
  add(wobble(new THREE.LatheGeometry(stemPts.map(([r, y]) => new THREE.Vector2(r, y)), 40), 0.025), M.stem);

  // --- Cap ---
  const CR = 2.75, CY = 2.45, CH = 2.15;
  const dome = (r) => CY + CH * Math.pow(Math.max(0, 1 - (r / CR) ** 2), 0.62);
  const capPts = [new THREE.Vector2(1.3, CY - 0.05), new THREE.Vector2(2.4, CY - 0.18), new THREE.Vector2(CR + 0.05, CY - 0.05)];
  for (let i = 18; i >= 0; i--) { const r = CR * i / 18; capPts.push(new THREE.Vector2(r, dome(r))); }
  add(wobble(new THREE.LatheGeometry(capPts, 48), 0.035), M.cap, 0, 0, 0, { inkT: 0.05 });
  // Gills under the brim.
  add(new THREE.RingGeometry(1.32, 2.45, 40, 1).rotateX(Math.PI / 2), M.gill, 0, CY - 0.12, 0, { ink: false });
  for (let k = 0; k < 40; k++) {
    const a = k / 40 * Math.PI * 2;
    add(new THREE.BoxGeometry(0.02, 0.08, 1.1), M.wood, Math.sin(a) * 1.9, CY - 0.15, Math.cos(a) * 1.9, { rot: [0, a, 0], ink: false });
  }
  // White spots, lying on the cap's surface.
  const up = new THREE.Vector3(0, 1, 0), nrm = new THREE.Vector3(), q = new THREE.Quaternion();
  const onCap = (a, r, lift = 0) => {
    const y = dome(r), dr = 0.01, slope = (dome(r + dr) - dome(Math.max(0, r - dr))) / (2 * dr);
    nrm.set(-slope * Math.sin(a), 1, -slope * Math.cos(a)).normalize();
    q.setFromUnitVectors(up, nrm);
    return [Math.sin(a) * r + nrm.x * lift, y + nrm.y * lift, Math.cos(a) * r + nrm.z * lift];
  };
  for (const [a, r, s] of [[0.1, 2.1, 0.38], [0.9, 2.3, 0.3], [1.7, 1.9, 0.42], [2.6, 2.25, 0.33], [3.4, 2.0, 0.4], [4.3, 2.3, 0.3], [5.1, 1.95, 0.36], [5.8, 2.35, 0.28],
    [0.5, 1.35, 0.3], [2.1, 1.25, 0.26], [3.9, 1.3, 0.3], [5.4, 1.2, 0.24], [0.9, 2.62, 0.18], [3.0, 2.62, 0.16], [4.8, 2.6, 0.18]]) {
    const [x, y, z] = onCap(a, r, 0.02);
    add(wobble(new THREE.SphereGeometry(s, 14, 8), 0.015), M.spot, x, y, z, { q: q.clone(), scale: [1, 0.28, 1], inkT: 0.025 });
  }
  // Snow on the top of the cap.
  const snowPts = [];
  for (let i = 12; i >= 0; i--) { const r = 1.25 * i / 12; snowPts.push(new THREE.Vector2(r, dome(r) + 0.06 + (i === 12 ? -0.08 : 0))); }
  add(wobble(new THREE.LatheGeometry(snowPts, 32), 0.03), M.snow, 0, 0, 0, { inkT: 0.025 });

  // --- Crooked stone chimney poking out of the cap ---
  const ch = new THREE.Group(); ch.position.set(-1.25, dome(1.25) - 0.4, -0.55); ch.rotation.set(-0.12, 0, 0.2); root.add(ch);
  for (let i = 0; i < 6; i++) {
    const g = wobble(new THREE.CylinderGeometry(0.27 - i * 0.012, 0.29 - i * 0.012, 0.2, 7), 0.02);
    add(g, M.stone, (rnd() - 0.5) * 0.04, i * 0.19, (rnd() - 0.5) * 0.04, { rot: [0, rnd() * 3, 0], parent: ch, inkT: 0.02 });
  }
  add(new THREE.CylinderGeometry(0.32, 0.3, 0.08, 7), M.stone, 0, 1.15, 0, { parent: ch, inkT: 0.02 });
  add(wobble(new THREE.SphereGeometry(0.3, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0.02), M.snow, 0, 1.18, 0, { parent: ch, scale: [1, 0.4, 1], inkT: 0.02 });

  // --- Front door: round-topped plank door in a stone arch, iron hinges, a brass knob and knocker ---
  // A plank-thick door; the deep stone arch round it hides the gap to the curved stem behind.
  const DW = 0.95, DH = 1.75, fr = stemR(0.9) + 0.02, FZ = stemR(0) + 0.08, DD = 0.1;
  const doorShape = new THREE.Shape();
  doorShape.moveTo(-DW / 2, 0); doorShape.lineTo(DW / 2, 0); doorShape.lineTo(DW / 2, DH - DW / 2);
  doorShape.absarc(0, DH - DW / 2, DW / 2, 0, Math.PI, false); doorShape.closePath();
  const dg = new THREE.ExtrudeGeometry(doorShape, { depth: DD, bevelEnabled: false, curveSegments: 16 });
  { const uv = dg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.1 + 0.5, uv.getY(i) * 0.6); }
  // The door swings on a named hinge (left edge) so it survives baking and can open; a pitch-black
  // doorway sits just behind it, hidden while it's shut.
  const hinge = new THREE.Group(); hinge.name = 'gnomeDoor'; hinge.position.set(-DW / 2, 0, FZ); root.add(hinge);
  const hx = DW / 2, hz = -FZ;
  add(dg, M.door, hx, 0.01, FZ - DD + hz, { parent: hinge });
  for (const y of [0.35, 1.25]) {
    add(new THREE.BoxGeometry(0.62, 0.07, 0.03), M.iron, -0.12 + hx, y, FZ + 0.015 + hz, { inkT: 0.012, parent: hinge });
    for (const x of [-0.38, -0.12, 0.12]) add(new THREE.SphereGeometry(0.022, 6, 4), M.iron, x + hx, y, FZ + 0.035 + hz, { ink: false, parent: hinge });
  }
  add(new THREE.SphereGeometry(0.055, 10, 8), M.gold, 0.3 + hx, 0.85, FZ + 0.05 + hz, { inkT: 0.012, parent: hinge });
  add(new THREE.TorusGeometry(0.07, 0.015, 6, 14), M.gold, hx, 1.35, FZ + 0.03 + hz, { inkT: 0.01, parent: hinge });
  add(new THREE.ShapeGeometry(doorShape, 16), new THREE.MeshBasicMaterial({ color: 0x000000 }), 0, 0.01, stemR(0) + 0.02,
    { ink: false, scale: [1.02, 1.005, 1] });
  // Stone arch: wedge-cut stones laid edge to edge right round the door, up one side, over the
  // round top and down the other, each one turned to follow the curve.
  {
    const R0 = DW / 2 + 0.005, R1 = DW / 2 + 0.23, RM = (R0 + R1) / 2, YS = DH - DW / 2 + 0.01;
    const arcL = Math.PI * RM, total = 2 * YS + arcL;
    // A point at distance s along the arch's middle line, pushed out to "radius" r from the door.
    const P = (sv, r) => {
      if (sv <= YS) return [-r, sv];
      if (sv >= YS + arcL) return [r, total - sv];
      const aa = Math.PI * (1 - (sv - YS) / arcL);
      return [Math.cos(aa) * r, YS + Math.sin(aa) * r];
    };
    const side = Math.max(2, Math.round(YS / 0.27)), top = Math.max(5, Math.round(arcL / 0.24));
    const cuts = [];
    for (let i = 0; i <= side; i++) cuts.push(YS * i / side);
    for (let i = 1; i <= top; i++) cuts.push(YS + arcL * i / top);
    for (let i = 1; i <= side; i++) cuts.push(YS + arcL + YS * i / side);
    const SD = 0.52, gap = 0.012;
    for (let k = 0; k < cuts.length - 1; k++) {
      const s0 = cuts[k] + gap, s1 = cuts[k + 1] - gap, shp = new THREE.Shape(), n = 4;
      const inner = [], outer = [];
      for (let j = 0; j <= n; j++) { const sv = s0 + (s1 - s0) * j / n; inner.push(P(sv, R0)); outer.push(P(sv, R1 + (k % 2 ? 0.03 : 0))); }
      shp.moveTo(...inner[0]);
      for (const q of inner.slice(1)) shp.lineTo(...q);
      for (const q of outer.reverse()) shp.lineTo(...q);
      shp.closePath();
      const g = new THREE.ExtrudeGeometry(shp, { depth: SD, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 });
      add(wobble(g, 0.006), M.stone, 0, 0.01, FZ + 0.05 - SD, { inkT: 0.012 });
    }
  }
  // Doorstep, just in front of the door so the whole door shows.
  add(wobble(new THREE.CylinderGeometry(0.62, 0.66, 0.1, 10), 0.02), M.stone, 0, 0.05, FZ + 0.48, { scale: [1, 1, 0.65], inkT: 0.02 });

  // --- Round windows with cross bars, frames, and flower boxes ---
  const windowAt = (a, y, box) => {
    // Seat the pane against the stem. Because the wall curves away from the
    // flat frame at its edges, only a tiny offset is needed to prevent flicker.
    const r = stemR(y) + 0.025, g = new THREE.Group();
    g.position.set(Math.sin(a) * r, y, Math.cos(a) * r); g.rotation.y = a; root.add(g);
    add(new THREE.CircleGeometry(0.3, 20), M.glow, 0, 0, 0.01, { parent: g, ink: false });
    add(new THREE.TorusGeometry(0.31, 0.05, 8, 24), M.wood, 0, 0, 0.03, { parent: g, inkT: 0.015 });
    for (const rz of [0, Math.PI / 2]) add(new THREE.BoxGeometry(0.6, 0.035, 0.03), M.wood, 0, 0, 0.03, { parent: g, rot: [0, 0, rz], inkT: 0.01 });
    if (box) {
      add(new THREE.BoxGeometry(0.75, 0.2, 0.26), M.wood, 0, -0.45, 0.13, { parent: g, inkT: 0.015 });
      for (let i = 0; i < 5; i++) {
        const fx = -0.28 + i * 0.14;
        add(new THREE.IcosahedronGeometry(0.08, 0), M.leaf, fx, -0.3, 0.15, { parent: g, inkT: 0.012 });
        add(new THREE.SphereGeometry(0.05, 8, 6), [M.flowerR, M.flowerY, M.flowerB][i % 3], fx + 0.02, -0.24, 0.2, { parent: g, inkT: 0.01 });
      }
    }
  };
  // Keep the main pair on the front facade beside the door.  The old wide
  // angles put them around the sides, leaving the visible house fronts bare.
  windowAt(-0.58, 1.3, true); windowAt(0.58, 1.3, true);
  windowAt(-Math.PI / 2, 1.4, false); windowAt(Math.PI / 2, 1.4, false);
  windowAt(Math.PI, 1.4, false); windowAt(0, 2.15, false);

  // --- Lantern on a crooked post by the door ---
  const lp = new THREE.Group(); lp.position.set(1.25, 0, fr + 0.6); lp.rotation.z = -0.05; root.add(lp);
  add(new THREE.CylinderGeometry(0.05, 0.07, 1.4, 6), M.wood, 0, 0.7, 0, { parent: lp, inkT: 0.015 });
  add(new THREE.BoxGeometry(0.35, 0.04, 0.04), M.wood, -0.15, 1.38, 0, { parent: lp, inkT: 0.01 });
  add(new THREE.BoxGeometry(0.14, 0.18, 0.14), M.glow, -0.28, 1.2, 0, { parent: lp, inkT: 0.015 });
  add(new THREE.ConeGeometry(0.13, 0.12, 4), M.iron, -0.28, 1.35, 0, { parent: lp, rot: [0, Math.PI / 4, 0], inkT: 0.01 });

  // --- Stepping stones out from the door ---
  for (let i = 0; i < 3; i++) {
    const r = 0.24 + rnd() * 0.22;
    add(wobble(new THREE.CylinderGeometry(r, r * (0.88 + rnd() * 0.18), 0.07, 8), 0.02), M.stone,
      (rnd() - 0.5) * 0.72, 0.06, FZ + 1.2 + i * 0.9 + (rnd() - 0.5) * 0.2,
      { rot: [0, rnd() * Math.PI * 2, 0], scale: [0.8 + rnd() * 0.45, 1, 0.8 + rnd() * 0.45], inkT: 0.015 });
  }

  // --- Woodpile against the side wall ---
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) {
    const a = -1.85, r = stemR(0.3) + 0.25;
    add(new THREE.CylinderGeometry(0.09, 0.09, 0.6, 8).rotateX(Math.PI / 2), M.wood, Math.sin(a) * r + (i - (3 - row) / 2) * 0.19 * Math.cos(a), 0.1 + row * 0.16, Math.cos(a) * r - (i - (3 - row) / 2) * 0.19 * Math.sin(a), { rot: [0, a, 0], inkT: 0.012 });
  }

  // --- Baby mushrooms around the house ---
  for (const [a, d, k] of [[0.6, 2.4, 0.5], [0.75, 2.75, 0.32], [2.4, 2.3, 0.42], [3.6, 2.4, 0.55], [3.8, 2.85, 0.3], [5.2, 2.3, 0.45]]) {
    const x = Math.sin(a) * d, z = Math.cos(a) * d;
    add(new THREE.CylinderGeometry(0.1 * k, 0.14 * k, 0.5 * k, 8), M.stem, x, 0.25 * k, z, { inkT: 0.012 });
    add(wobble(new THREE.SphereGeometry(0.32 * k, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0.01), M.cap, x, 0.48 * k, z, { scale: [1, 0.75, 1], inkT: 0.015 });
    add(new THREE.SphereGeometry(0.06 * k, 6, 4), M.spot, x + 0.12 * k, 0.62 * k, z, { ink: false });
  }

  M.cap.userData.own = true; // the other houses are copies with this one swapped for their own colour
  bake(root);
  // Every home is an exact architectural copy of the original: same stem,
  // cap silhouette, door, windows, chimney and overall scale. Only the cap
  // color changes, leaving the center of the village open.
  const village = new THREE.Group();
  scene.add(village);
  const VCX = VILLAGE_CENTER.x, VCZ = VILLAGE_CENTER.z, VR = 13.2;
  const colors = [0xd2302a, 0xd88428, 0x557ec8, 0x9b58a6, 0x4e9a67, 0xe0aa31, 0x4f87a7, 0xd76d91];
  // Hand-tuned from the player's view: red is already correct; positive
  // offsets turn a doorway to its right and negative offsets to its left.
  // Keep the accumulated hand-tuned angles here so each turn is visibly
  // applied instead of replacing the preceding adjustment.
  const doorTurns = [0, 30, -37, -135, 135, 45, -45, 245].map(THREE.MathUtils.degToRad);
  const homes = colors.map((color, i) => {
    const a = i / colors.length * Math.PI * 2 + Math.PI / 8;
    const x = VCX + Math.sin(a) * VR, z = VCZ + Math.cos(a) * VR;
    return [x, z, 1, color, faceDoorTarget(x, z) + doorTurns[i], i];
  });
  const houseBodies = [];
  const capColliders = [];
  // Keep the central hall tall and imposing, but give it a slimmer storybook
  // silhouette: its diameter is two thirds of the previous oversized version.
  const HALL_XZ = 4 / 3, HALL_Y = 1.9;
  const hallCollision = {
    x: VCX, z: VCZ,
    inner: 3.38 * HALL_XZ, outer: 4.05 * HALL_XZ,
    doorHalf: 0.72 * HALL_XZ,
  };
  let hallUpperFloor = null, reach = 0;
  const hallFurniture = [];
  const hallLowerFurniture = [];
  const hallSeats = []; // hall-local stool tops and their tables
  let gamingHall = null, gameScreen = null, gameScreenTexture = null, consoleLight = null;
  const gamingGnomes = [];
  const GAMER_SCALE = 0.78 * 1.5 * 1.45; // the same size in their chairs as when they're up and chasing
  // Who says what (0 = red, 1 = blue) once the console is switched off.
  const UPSET_LINES = [
    { who: 0, at: 0.9, dur: 1.4, text: 'HEY!!' },
    { who: 1, at: 2.3, dur: 2.0, text: 'WHAT DID YOU DO?!' },
    { who: 0, at: 4.3, dur: 2.0, text: 'WE WERE ON THE LAST LEVEL!' },
  ];
  // After the rant: pads go away, the knives come out while they are still
  // seated, then they visibly spring down from the chairs. Control only comes
  // back once both feet are on the floor, with a short head start before chase.
  const POCKET = 6.3, STOW = 6.9, DRAW = 7.3, JUMP = 8.25, LAND = 9.15;
  const CUTSCENE_END = 9.35, CHASE = 10.65;
  const KNIFE_DAMAGE = 34;
  let consoleOff = !!saved?.gnomeConsoleOff;
  let upsetTime = consoleOff ? (Number.isFinite(saved?.gnomeUpset) ? Math.max(saved.gnomeUpset, CUTSCENE_END) : 99) : 0, gameTime = 0, screenDrawn = -1;
  let pendingChase = consoleOff && Array.isArray(saved?.gnomeChase) ? saved.gnomeChase : null;
  let onStab = null;
  let savedDead = consoleOff && Array.isArray(saved?.gnomeDead) ? saved.gnomeDead : [];
  // Their angry lines show as a subtitle at the bottom of the screen, like the rest of the game's talking.
  const lineSub = document.createElement('div');
  lineSub.style.cssText = `position:fixed;left:50%;bottom:16%;transform:translateX(-50%);max-width:min(760px,86vw);padding:12px 20px;border-radius:12px;
    background:rgba(10,16,26,.78);border:2px solid #91b6d8;color:#fff;font:20px Arial,sans-serif;text-align:center;pointer-events:none;display:none;z-index:6`;
  document.body.append(lineSub);
  let subLine = -1;
  const GNOME_NAMES = ['Mitch', 'Jerome'], GNOME_COLS = ['#ff8a80', '#8ab4ff'];
  const consoleMarker = new THREE.Object3D();
  const vm = (geo, material, x, y, z, parent = village) => {
    const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); parent.add(m); return m;
  };
  const houseDoors = [];
  for (let i = 0; i < homes.length; i++) {
    const [x, z, , color, ry] = homes[i];
    if (i === 0) houseDoors.push({ house: root, door: root.getObjectByName('gnomeDoor'), open: 0, want: 0 });
    if (i > 0) {
      const house = root.clone(true); // (its cap is recoloured below)
      houseDoors.push({ house, door: house.getObjectByName('gnomeDoor'), open: 0, want: 0 });
      house.position.set(x, heightAt(x, z) - 0.05, z);
      house.rotation.y = ry;
      const coloredCap = mat(color, { roughness: 0.6 });
      house.traverse((o) => { if (o.isMesh && o.material === M.cap) o.material = coloredCap; });
      village.add(house);
    }
    const base = heightAt(x, z) - 0.05;
    houseBodies.push([x, z, GNOME_HOUSE.r]);
    capColliders.push({ x, z, base, radius: CR, underside: CY - 0.18, topAt: dome });
  }

  // A giant hollow mushroom hall anchors the middle of the ring.  Its two
  // opposite doors are already swung open, leaving a broad route straight
  // through the warm interior instead of turning the centerpiece into an
  // obstacle in the town square.
  {
    const hall = new THREE.Group();
    const ground = heightAt(VCX, VCZ);
    hall.position.set(VCX, ground - 0.05, VCZ);
    hall.scale.set(HALL_XZ, HALL_Y, HALL_XZ);
    // Aim the main entrance toward the open side from which the village is approached.
    hall.rotation.y = Math.atan2(-58 - VCX, 60 - VCZ);
    village.add(hall);
    gamingHall = hall;
    hallCollision.ry = hall.rotation.y;
    hallCollision.base = ground - 0.05;

    const stemM = mat(0xf1e2c2, { map: stemTex, side: THREE.DoubleSide });
    const darkWood = mat(0x5b351f, { map: woodTex });
    const capM = mat(0xb72d2b, { roughness: 0.62 });
    // Fine, irregular floorboards with visible seams, grain and knots. One
    // tile covers four metres, keeping the boards human-sized on both floors.
    const hallFloorTex = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#8b5935'; g.fillRect(0, 0, w, h);
      const boards = 10, bw = w / boards;
      for (let b = 0; b < boards; b++) {
        g.fillStyle = b % 3 === 0 ? '#794728' : b % 3 === 1 ? '#925f39' : '#85512f';
        g.fillRect(b * bw + 1, 0, bw - 2, h);
        g.fillStyle = 'rgba(40,20,10,.72)'; g.fillRect(b * bw, 0, 2.2, h);
        for (let k = 0; k < 10; k++) {
          const x = b * bw + 5 + rnd() * (bw - 10), y = rnd() * h;
          g.strokeStyle = `rgba(48,24,12,${0.12 + rnd() * 0.18})`;
          g.lineWidth = 0.7 + rnd() * 1.2;
          g.beginPath(); g.moveTo(x, y - 42);
          g.bezierCurveTo(x + rnd() * 7 - 3.5, y - 15, x + rnd() * 7 - 3.5, y + 15, x + rnd() * 5 - 2.5, y + 42);
          g.stroke();
        }
        // Stagger the end joints so the floor reads as many fitted planks.
        const jointOffset = (b % 4) * 31;
        for (let y = jointOffset; y < h; y += 128) {
          g.fillStyle = 'rgba(38,20,12,.7)'; g.fillRect(b * bw + 2, y, bw - 4, 2);
        }
        if (b % 2 === 0) {
          const kx = b * bw + bw * (0.32 + rnd() * 0.35), ky = 55 + rnd() * 390;
          g.strokeStyle = 'rgba(48,24,12,.55)'; g.lineWidth = 2;
          g.beginPath(); g.ellipse(kx, ky, 5, 11, 0, 0, Math.PI * 2); g.stroke();
          g.beginPath(); g.ellipse(kx, ky, 2, 5, 0, 0, Math.PI * 2); g.stroke();
        }
      }
    });
    const hallFloorWood = mat(0xffffff, { map: hallFloorTex, roughness: 0.9 });
    // Strong plank seams, grain and knots make the upper dome read as an
    // intentionally timber-built room rather than simply a brown surface.
    const upperTimberTex = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#8a5733'; g.fillRect(0, 0, w, h);
      const planks = 8, pw = w / planks;
      for (let p = 0; p < planks; p++) {
        g.fillStyle = p % 3 === 0 ? '#794728' : p % 3 === 1 ? '#925f38' : '#85502e';
        g.fillRect(p * pw + 2, 0, pw - 4, h);
        g.fillStyle = 'rgba(35,18,9,.78)'; g.fillRect(p * pw, 0, 3, h);
        for (let k = 0; k < 13; k++) {
          const x = p * pw + 7 + rnd() * (pw - 14), y = rnd() * h;
          g.strokeStyle = `rgba(48,24,12,${0.13 + rnd() * 0.2})`;
          g.lineWidth = 0.8 + rnd() * 1.3;
          g.beginPath(); g.moveTo(x, y - 45);
          g.bezierCurveTo(x + rnd() * 7 - 3.5, y - 14, x + rnd() * 7 - 3.5, y + 14,
            x + rnd() * 5 - 2.5, y + 45);
          g.stroke();
        }
        const ky = 55 + rnd() * (h - 110), kx = p * pw + pw * (0.28 + rnd() * 0.44);
        g.strokeStyle = 'rgba(45,22,10,.65)'; g.lineWidth = 2.3;
        g.beginPath(); g.ellipse(kx, ky, 5, 11, 0, 0, Math.PI * 2); g.stroke();
      }
    });
    upperTimberTex.repeat.set(2, 1);
    const HR = 3.95, HH = 5.15;
    // The hall entrances are deliberately generous: roughly one third larger
    // than their previous proportions, while retaining the same rounded shape.
    const DOOR_R = 0.72, DOOR_SPRING = 1.36;
    // Build the entire stem as one continuous wall, omitting only the two
    // arched door holes.  In particular, the stem above each door is part of
    // this same geometry rather than a separate lintel-shaped patch.
    const stemPos = [], stemUv = [];
    // Cut a little way beneath the stonework rather than ending exactly at
    // its inner edge.  The overlap keeps the cream exterior from peeking
    // through the irregular blocks, while the denser grid gives the arch a
    // smooth fitted outline instead of a few conspicuous stepped corners.
    const DOOR_CUT_R = DOOR_R + 0.12;
    const radialSegments = 192, heightSegments = 64;
    const point = (a, y) => {
      const r = THREE.MathUtils.lerp(HR, 3.55, y / HH);
      return [Math.sin(a) * r, y, Math.cos(a) * r];
    };
    for (let iy = 0; iy < heightSegments; iy++) {
      const y0 = HH * iy / heightSegments, y1 = HH * (iy + 1) / heightSegments;
      for (let ia = 0; ia < radialSegments; ia++) {
        const a0 = Math.PI * 2 * ia / radialSegments;
        const a1 = Math.PI * 2 * (ia + 1) / radialSegments;
        const ac = (a0 + a1) * 0.5, yc = (y0 + y1) * 0.5;
        const nearestDoor = Math.abs(Math.cos(ac)) > 0.985;
        const lateral = Math.abs(Math.sin(ac) * THREE.MathUtils.lerp(HR, 3.55, yc / HH));
        const archTop = DOOR_SPRING + Math.sqrt(Math.max(0, DOOR_CUT_R * DOOR_CUT_R - lateral * lateral));
        if (nearestDoor && lateral < DOOR_CUT_R && yc < archTop) continue;
        const p00 = point(a0, y0), p10 = point(a1, y0);
        const p01 = point(a0, y1), p11 = point(a1, y1);
        stemPos.push(...p00, ...p10, ...p11, ...p00, ...p11, ...p01);
        const u0 = ia / radialSegments, u1 = (ia + 1) / radialSegments;
        const v0 = y0 / HH, v1 = y1 / HH;
        stemUv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
      }
    }
    const stemGeo = new THREE.BufferGeometry();
    stemGeo.setAttribute('position', new THREE.Float32BufferAttribute(stemPos, 3));
    stemGeo.setAttribute('uv', new THREE.Float32BufferAttribute(stemUv, 2));
    stemGeo.computeVertexNormals();
    add(wobble(stemGeo, 0.035), stemM, 0, 0, 0, { parent: hall, inkT: 0.055 });
    // One continuous detailed wooden floor, without a second broad strip laid
    // over its middle.
    add(new THREE.CylinderGeometry(3.97, 3.97, 0.11, 96), hallFloorWood, 0, 0.04, 0,
      { parent: hall, inkT: 0.025 });

    // Small tavern-like tables and stools scattered around the ground floor.
    // Their positions hug the sides of the room, preserving the broad straight
    // route between both doors and the approach to the wall stairs.
    const tableWood = mat(0x754526, { map: woodTex, roughness: 0.9 });
    const stoolSeat = mat(0x9a6237, { roughness: 0.92 });
    const lowerTable = (x, z, ry = 0) => {
      add(wobble(new THREE.CylinderGeometry(0.55, 0.58, 0.11, 14), 0.012), tableWood,
        x, 0.59, z, { parent: hall, rot: [0, ry, 0], inkT: 0.018 });
      add(new THREE.CylinderGeometry(0.105, 0.15, 0.54, 9), darkWood,
        x, 0.29, z, { parent: hall, inkT: 0.014 });
      add(new THREE.CylinderGeometry(0.38, 0.43, 0.07, 12), darkWood,
        x, 0.075, z, { parent: hall, inkT: 0.014 });
      hallLowerFurniture.push({ x, z, r: 0.57 });
    };
    const lowerStool = (x, z, ry = 0) => {
      add(wobble(new THREE.CylinderGeometry(0.28, 0.3, 0.1, 11), 0.01), stoolSeat,
        x, 0.36, z, { parent: hall, rot: [0, ry, 0], inkT: 0.014 });
      for (let k = 0; k < 3; k++) {
        const a = ry + k / 3 * Math.PI * 2;
        add(new THREE.CylinderGeometry(0.035, 0.045, 0.34, 6), darkWood,
          x + Math.sin(a) * 0.18, 0.17, z + Math.cos(a) * 0.18,
          { parent: hall, rot: [Math.sin(a) * 0.09, 0, -Math.cos(a) * 0.09], inkT: 0.008 });
      }
      hallLowerFurniture.push({ x, z, r: 0.3 });
    };
    lowerTable(2.1, 1.62, 0.18);
    lowerStool(1.38, 1.58, 0.3); lowerStool(2.52, 1.03, -0.55); lowerStool(2.63, 2.08, 0.8);
    lowerTable(2.12, -1.43, -0.12);
    lowerStool(1.4, -1.48, -0.2); lowerStool(2.56, -2.02, 0.5);
    lowerTable(-2.02, 0.1, 0.27);
    lowerStool(-1.42, -0.39, 0.4); lowerStool(-1.55, 0.72, -0.6);
    // Every stool, paired with the table it belongs to, for the gnomes who sit at them.
    {
      const tables = hallLowerFurniture.filter((f) => f.r > 0.5);
      for (const f of hallLowerFurniture) if (f.r < 0.5) {
        const t = tables.reduce((a, b) => (Math.hypot(a.x - f.x, a.z - f.z) < Math.hypot(b.x - f.x, b.z - f.z) ? a : b));
        hallSeats.push({ x: f.x, z: f.z, tx: t.x, tz: t.z, y: 0.41 });
      }
    }

    // Fitted stone arches and open double doors on both faces.
    for (const side of [-1, 1]) {
      const entry = new THREE.Group();
      entry.position.z = side * 3.76;
      entry.rotation.y = side < 0 ? Math.PI : 0;
      hall.add(entry);
      const jamb = (sx) => {
        for (let k = 0; k < 4; k++) add(wobble(new THREE.BoxGeometry(0.27, 0.36, 0.38), 0.012),
          M.stone, sx * 0.87, 0.19 + k * 0.39, 0.08, { parent: entry, inkT: 0.018 });
      };
      jamb(-1); jamb(1);
      for (let k = 0; k < 9; k++) {
        const a = Math.PI * k / 8;
        add(wobble(new THREE.BoxGeometry(0.33, 0.29, 0.4), 0.01), M.stone,
          Math.cos(a) * 0.87, DOOR_SPRING + Math.sin(a) * 0.87, 0.08,
          { parent: entry, rot: [0, 0, a - Math.PI / 2], inkT: 0.018 });
      }
      // Each plank leaf is folded back against the outside wall, so the opening is real.
      for (const sx of [-1, 1]) {
        add(wobble(new THREE.BoxGeometry(0.61, 1.84, 0.13, 3, 5, 1), 0.014), M.door,
          sx * 1.16, 0.93, 0.2, { parent: entry, rot: [0, sx * 1.12, 0], inkT: 0.024 });
        for (const yy of [0.37, 0.96, 1.55]) add(new THREE.BoxGeometry(0.48, 0.06, 0.04), M.iron,
          sx * 1.16, yy, 0.31, { parent: entry, rot: [0, sx * 1.12, 0], inkT: 0.01 });
      }
      add(new THREE.BoxGeometry(1.57, 0.08, 0.54), M.stone, 0, 0.04, 0.36,
        { parent: entry, inkT: 0.018 });
    }

    // Large cross-paned windows on the closed sides, seated against the curved stem.
    for (const side of [-1, 1]) {
      const wg = new THREE.Group();
      // Anchor the glass directly to the tapered stem; the frame then projects
      // outward from it instead of leaving a visible gap behind the window.
      const windowY = 2.35;
      // Keep every part of the exterior frame beyond the stem surface. The
      // torus has real depth, and when its centre sat directly on the wall its
      // inner half showed through inside the hall.
      const stemRadiusAtWindow = THREE.MathUtils.lerp(HR, 3.55, windowY / HH) + 0.14;
      wg.position.set(side * stemRadiusAtWindow, windowY, 0); wg.rotation.y = side * Math.PI / 2;
      hall.add(wg);
      add(new THREE.CircleGeometry(0.68, 24), M.glow, 0, 0, 0.02, { parent: wg, ink: false });
      add(new THREE.TorusGeometry(0.7, 0.09, 8, 28), M.wood, 0, 0, 0.05,
        { parent: wg, inkT: 0.02 });
      for (const rz of [0, Math.PI / 2]) add(new THREE.BoxGeometry(1.34, 0.07, 0.05), M.wood,
        0, 0, 0.07, { parent: wg, rot: [0, 0, rz], inkT: 0.012 });
      add(new THREE.BoxGeometry(1.55, 0.26, 0.38), M.wood, 0, -0.98, 0.18,
        { parent: wg, inkT: 0.018 });
      for (let i = 0; i < 7; i++) add(new THREE.IcosahedronGeometry(0.13, 0), M.leaf,
        -0.58 + i * 0.19, -0.75 + Math.sin(i * 2) * 0.04, 0.28,
        { parent: wg, inkT: 0.014 });
    }

    // A curved flight hugs the left-hand wall and follows the mushroom's
    // round shape. Keep it completely open, without a railing.
    const FLOOR_Y = 2.88, STAIR_R = 2.83, STAIR_A0 = -0.58, STAIR_A1 = -2.72, STEP_COUNT = 30;
    for (let i = 0; i < STEP_COUNT; i++) {
      const t = i / (STEP_COUNT - 1);
      const y = 0.13 + t * (FLOOR_Y - 0.13);
      const a = THREE.MathUtils.lerp(STAIR_A0, STAIR_A1, t);
      const sx = Math.sin(a) * STAIR_R, sz = Math.cos(a) * STAIR_R;
      add(wobble(new THREE.BoxGeometry(1.18, 0.13, 0.34, 3, 1, 2), 0.012), darkWood,
        sx, y, sz, { parent: hall, rot: [0, a - Math.PI / 2, 0], inkT: 0.018 });
    }
    // The upper mushroom is a warm wooden room: plank floor and lined walls,
    // with the inside of the mushroom cap forming a high timber dome.
    // Leave a real opening over the wall stair so the player can step into
    // the upper room instead of meeting a solid floor at the top.
    const floorShape = new THREE.Shape();
    floorShape.absarc(0, 0, 3.46, 0, Math.PI * 2, false);
    // Cut a matching curved stairwell through the floor/ceiling so the whole
    // ascent stays open and the player can step cleanly onto the upper room.
    const stairWell = new THREE.Path();
    const WELL_INNER = 2.12, WELL_OUTER = 3.45, WELL_A0 = STAIR_A0 + 0.12, WELL_A1 = STAIR_A1 - 0.12;
    const wellSegments = 24;
    stairWell.moveTo(Math.sin(WELL_A0) * WELL_OUTER, Math.cos(WELL_A0) * WELL_OUTER);
    for (let i = 1; i <= wellSegments; i++) {
      const a = THREE.MathUtils.lerp(WELL_A0, WELL_A1, i / wellSegments);
      stairWell.lineTo(Math.sin(a) * WELL_OUTER, Math.cos(a) * WELL_OUTER);
    }
    for (let i = wellSegments; i >= 0; i--) {
      const a = THREE.MathUtils.lerp(WELL_A0, WELL_A1, i / wellSegments);
      stairWell.lineTo(Math.sin(a) * WELL_INNER, Math.cos(a) * WELL_INNER);
    }
    stairWell.closePath();
    floorShape.holes.push(stairWell);
    const floorGeo = new THREE.ExtrudeGeometry(floorShape, {
      depth: 0.16, bevelEnabled: false, curveSegments: 40,
    }).rotateX(Math.PI / 2);
    // ExtrudeGeometry's generated top UVs split this broad floor into a few
    // visibly different, stretched patches. Project one continuous set of
    // world-sized UVs across the whole surface so the boards stay small and
    // read as a single wooden floor (apart from the required stair opening).
    const floorUv = new Float32Array(floorGeo.attributes.position.count * 2);
    const floorPos = floorGeo.attributes.position;
    for (let i = 0; i < floorPos.count; i++) {
      floorUv[i * 2] = floorPos.getX(i) / 0.72;
      floorUv[i * 2 + 1] = floorPos.getZ(i) / 0.72;
    }
    floorGeo.setAttribute('uv', new THREE.BufferAttribute(floorUv, 2));
    add(floorGeo, hallFloorWood, 0, FLOOR_Y + 0.08, 0, { parent: hall, inkT: 0.025 });
    hallUpperFloor = {
      y: FLOOR_Y + 0.09, radius: 3.34,
      stairInner: WELL_INNER, stairOuter: WELL_OUTER,
      stairA0: WELL_A0, stairA1: WELL_A1,
      stairRunA0: STAIR_A0, stairRunA1: STAIR_A1,
      stairBottom: 0.21, stairTop: FLOOR_Y + 0.08,
    };
    const upperWall = mat(0xffffff, { map: upperTimberTex, side: THREE.DoubleSide });
    add(new THREE.CylinderGeometry(3.47, 3.47, 1.5, 40, 1, true), upperWall,
      0, FLOOR_Y + 0.78, 0, { parent: hall, inkT: 0.025 });
    // Replace the old flat ceiling with a wood-lined dome tucked beneath the
    // red mushroom skin. Its rim lands directly on the round upper wall.
    const DOME_R = 3.47, DOME_RIM_Y = 4.38, DOME_TOP_Y = 8.62;
    const innerDome = (r) => DOME_RIM_Y + (DOME_TOP_Y - DOME_RIM_Y) *
      Math.pow(Math.max(0, 1 - (r / DOME_R) ** 2), 0.66);
    const domeProfile = [];
    for (let i = 0; i <= 28; i++) {
      const r = DOME_R * i / 28;
      domeProfile.push(new THREE.Vector2(r, innerDome(r)));
    }
    const domeWood = mat(0xe4c19b, { map: upperTimberTex, side: THREE.DoubleSide });
    add(new THREE.LatheGeometry(domeProfile, 48), domeWood,
      0, 0, 0, { parent: hall, inkT: 0.025 });
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2;
      add(new THREE.BoxGeometry(0.13, 1.46, 0.16), M.wood,
        Math.sin(a) * 3.38, FLOOR_Y + 0.77, Math.cos(a) * 3.38,
        { parent: hall, rot: [0, a, 0], inkT: 0.012 });
    }

    // A snug little gaming corner on the clear side of the upper room.  Keep
    // it away from the curved stair opening so arriving upstairs still feels
    // open and easy to navigate.
    const fabric = mat(0x496a68, { roughness: 0.96 });
    const fabricDark = mat(0x294845, { roughness: 0.96 });
    const rugMat = mat(0xb8674d, { roughness: 1 });
    const consoleWhite = mat(0xe9eceb, { roughness: 0.45 });
    // Use the visible top of the extruded floor as the room baseline.  The
    // old extra 9 cm offset lifted the rug, chairs, table, media cabinet and
    // seated gnomes together, making the entire gaming corner float.
    const roomY = FLOOR_Y + 0.09;

    // Soft oval rug beneath the seating group.
    add(new THREE.CylinderGeometry(1, 1, 0.035, 36), rugMat, 0.75, roomY, -0.5,
      { parent: hall, scale: [1.65, 1, 1.25], inkT: 0.012 });
    for (let k = 0; k < 18; k++) {
      const a = k / 18 * Math.PI * 2;
      add(new THREE.BoxGeometry(0.055, 0.018, 0.12), M.gold,
        0.75 + Math.sin(a) * 1.48, roomY + 0.03, -0.5 + Math.cos(a) * 1.08,
        { parent: hall, rot: [0, a, 0], ink: false });
    }

    const chair = (x, z, ry, seed) => {
      const g = new THREE.Group(); g.position.set(x, roomY + 0.02, z); g.rotation.y = ry; hall.add(g);
      g.scale.set(1.25, 1.1, 1.25); // roomy enough for the big gamers
      add(wobble(new THREE.BoxGeometry(0.88, 0.2, 0.8, 3, 2, 3), 0.018, seed), fabric,
        0, 0.22, 0, { parent: g, inkT: 0.022 });
      add(wobble(new THREE.BoxGeometry(0.88, 0.72, 0.2, 3, 4, 2), 0.018, seed + 1), fabricDark,
        0, 0.56, 0.33, { parent: g, rot: [0.1, 0, 0], inkT: 0.022 });
      for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.17, 0.3, 0.72), fabricDark,
        sx * 0.45, 0.34, 0, { parent: g, inkT: 0.018 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new THREE.CylinderGeometry(0.045, 0.055, 0.18, 7), darkWood,
        sx * 0.34, 0.01, sz * 0.27, { parent: g, inkT: 0.01 });
      hallFurniture.push({ x, z, r: 0.7 });
    };
    chair(-0.15, 0.72, 0, 71);
    chair(1.75, 0.66, 0, 84);

    // Low round table between the chairs, with controllers left ready to use.
    add(new THREE.CylinderGeometry(0.67, 0.7, 0.1, 24), darkWood, 0.8, roomY + 0.5, -0.35,
      { parent: hall, inkT: 0.02 });
    add(new THREE.CylinderGeometry(0.1, 0.16, 0.48, 10), darkWood, 0.8, roomY + 0.25, -0.35,
      { parent: hall, inkT: 0.015 });
    add(new THREE.CylinderGeometry(0.46, 0.5, 0.06, 16), darkWood, 0.8, roomY + 0.02, -0.35,
      { parent: hall, inkT: 0.015 });
    hallFurniture.push({ x: 0.8, z: -0.35, r: 0.7 });

    // Detailed two-tone gamepads: white shell, dark core, grips, sticks,
    // d-pad, four face buttons, touchpad, shoulder buttons and a light bar.
    const padBlack = mat(0x1d2027, { roughness: 0.5 });
    const padGrey = mat(0x4a4f5a, { roughness: 0.6 });
    const btnMats = [mat(0x47c78e, { roughness: 0.4 }), mat(0xe2585f, { roughness: 0.4 }),
      mat(0x6d8ee8, { roughness: 0.4 }), mat(0xd97ac8, { roughness: 0.4 })];
    const lightBar = mat(0x3a7bff, { emissive: 0x2f6bff, emissiveIntensity: 1.2 });
    const controller = (x, y, z, ry, shell = consoleWhite, parent = hall) => {
      const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g);
      // Body: rounded centre block plus angled grips.
      add(wobble(new THREE.BoxGeometry(0.36, 0.07, 0.17, 4, 1, 2), 0.004, 5), shell, 0, 0.035, 0,
        { parent: g, inkT: 0.01 });
      add(new THREE.BoxGeometry(0.2, 0.02, 0.15), padBlack, 0, 0.075, 0.005, { parent: g, ink: false });
      for (const sx of [-1, 1]) {
        add(new THREE.CapsuleGeometry(0.055, 0.15, 4, 10), shell,
          sx * 0.15, 0.03, 0.1, { parent: g, rot: [Math.PI / 2, 0, sx * -0.38], inkT: 0.009 });
        // Shoulder bumper and trigger.
        add(new THREE.BoxGeometry(0.1, 0.022, 0.035), padBlack, sx * 0.12, 0.068, -0.09,
          { parent: g, ink: false });
        add(new THREE.BoxGeometry(0.085, 0.04, 0.04), padGrey, sx * 0.12, 0.045, -0.115,
          { parent: g, rot: [0.3, 0, 0], ink: false });
        // Thumbstick: well, shaft and dimpled cap.
        add(new THREE.CylinderGeometry(0.036, 0.036, 0.012, 14), padBlack, sx * 0.055, 0.088, 0.045,
          { parent: g, ink: false });
        add(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 8), padBlack, sx * 0.055, 0.1, 0.045,
          { parent: g, ink: false });
        add(new THREE.CylinderGeometry(0.03, 0.027, 0.014, 14), padGrey, sx * 0.055, 0.118, 0.045,
          { parent: g, inkT: 0.004 });
        add(new THREE.TorusGeometry(0.022, 0.004, 5, 14), padBlack, sx * 0.055, 0.126, 0.045,
          { parent: g, rot: [Math.PI / 2, 0, 0], ink: false });
      }
      // Touchpad and light bar.
      add(new THREE.BoxGeometry(0.13, 0.012, 0.075), padGrey, 0, 0.09, -0.035, { parent: g, inkT: 0.004 });
      add(new THREE.BoxGeometry(0.1, 0.008, 0.008), lightBar, 0, 0.087, -0.077, { parent: g, ink: false });
      // Little centre buttons.
      for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.014, 0.01, 0.024), padGrey,
        sx * 0.082, 0.09, -0.045, { parent: g, ink: false });
      add(new THREE.CylinderGeometry(0.012, 0.012, 0.01, 10), padGrey, 0, 0.09, 0.03, { parent: g, ink: false });
      // D-pad: four separate arrow nubs.
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2;
        add(new THREE.BoxGeometry(0.018, 0.012, 0.022), padGrey,
          -0.125 + Math.sin(a) * 0.02, 0.075, -0.02 + Math.cos(a) * 0.02,
          { parent: g, rot: [0, a, 0], ink: false });
      }
      // Face buttons in a diamond.
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2;
        add(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 10), btnMats[k],
          0.125 + Math.sin(a) * 0.024, 0.076, -0.02 + Math.cos(a) * 0.024, { parent: g, ink: false });
      }
      return g;
    };

    // Television and timber media console against the back wall.
    // Everything sits well inside the round wall (radius 3.47).
    const MC_Z = -2.45, TV_X = 0.5, TV_Z = -2.6, TV_BOT = roomY + 0.72;
    add(new THREE.BoxGeometry(2.1, 0.12, 0.62), darkWood, 0.8, roomY + 0.54, MC_Z,
      { parent: hall, inkT: 0.022 });
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.18, 0.48, 0.5), darkWood,
      0.8 + sx * 0.88, roomY + 0.24, MC_Z, { parent: hall, inkT: 0.018 });
    // Stand: flat foot on the console top, neck behind the TV's back panel.
    add(new THREE.BoxGeometry(0.6, 0.03, 0.24), M.iron, TV_X, roomY + 0.615, TV_Z - 0.02,
      { parent: hall, inkT: 0.01 });
    add(new THREE.BoxGeometry(0.14, 0.42, 0.05), M.iron, TV_X, roomY + 0.84, TV_Z - 0.085,
      { parent: hall, inkT: 0.01 });
    // Screen: frame, then the glowing panel just in front of it.
    add(new THREE.BoxGeometry(1.7, 0.98, 0.1), M.iron, TV_X, TV_BOT + 0.49, TV_Z,
      { parent: hall, inkT: 0.02 });
    const gameCanvas = document.createElement('canvas');
    gameCanvas.width = 384; gameCanvas.height = 208;
    gameCanvas.getContext('2d', { willReadFrequently: true }); // kept in ordinary memory: much quicker to send
    gameScreenTexture = new THREE.CanvasTexture(gameCanvas);
    gameScreenTexture.colorSpace = THREE.SRGBColorSpace;
    const gameMat = mat(0x111418, { emissive: 0xffffff, emissiveMap: gameScreenTexture,
      emissiveIntensity: consoleOff ? 0 : 1, roughness: 0.28 });
    gameScreen = add(new THREE.BoxGeometry(1.56, 0.84, 0.02), gameMat,
      TV_X, TV_BOT + 0.49, TV_Z + 0.055, { parent: hall, ink: false });
    // A five-like console beside the TV: dark core between two flared white fins.
    const PS_X = 1.62, PS_Z = -2.47, PS_Y = roomY + 0.6 + 0.25;
    add(new THREE.BoxGeometry(0.16, 0.44, 0.32), M.iron, PS_X, PS_Y, PS_Z,
      { parent: hall, rot: [0, -0.08, 0], inkT: 0.012 });
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.05, 0.5, 0.36), consoleWhite,
      PS_X + sx * 0.105, PS_Y, PS_Z,
      { parent: hall, rot: [0, -0.08, sx * 0.06], inkT: 0.01 });
    consoleLight = add(new THREE.SphereGeometry(0.018, 7, 5), M.glow,
      PS_X - 0.02, PS_Y - 0.12, PS_Z + 0.19, { parent: hall, ink: false });
    consoleLight.visible = !consoleOff;
    consoleMarker.position.set(PS_X, PS_Y, PS_Z + 0.18);
    hall.add(consoleMarker);
    hallFurniture.push({ x: 0.8, z: MC_Z, rx: 1.15, rz: 0.4 });

    // Two of the same floppy-hatted gnomes seen elsewhere in the world sit in
    // the armchairs, though only the red gnome is playing. They are scenery, deliberately outside the
    // combat target lists, so a punch passes harmlessly by them.
    const knifeHandle = mat(0x3b2416, { roughness: 0.8 });
    const knifeSteel = mat(0xdfe5ea, { roughness: 0.18, metalness: 0.85 });
    const gnome = (x, z, hatColor, lean, hasPad = true) => {
      const g = new THREE.Group();
      g.position.set(x, roomY + 0.2, z); g.rotation.y = Math.PI; g.scale.setScalar(GAMER_SCALE); hall.add(g);
      const tunic = mat(0x3a3d42), hatM = mat(hatColor), beard = mat(0xf7f7f2), skin = mat(0xf2b49a);
      const glove = mat(hatColor), shoe = mat(hatColor);
      const body = add(wobble(new THREE.SphereGeometry(0.26, 12, 9), 0.008), tunic,
        0, 0.45, 0, { parent: g, scale: [1, 1.22, 0.88], inkT: 0.018 });
      // Seated legs, swapped for a standing pair that can walk once they get up.
      const seatedLegs = [], standLegs = [];
      for (const sx of [-1, 1]) {
        seatedLegs.push(add(new THREE.CylinderGeometry(0.045, 0.05, 0.2, 7), tunic,
          sx * 0.11, 0.18, 0.09, { parent: g, rot: [1.05, 0, 0], inkT: 0.006 }));
        seatedLegs.push(add(new THREE.ConeGeometry(0.075, 0.25, 7), shoe, sx * 0.12, 0.08, 0.23,
          { parent: g, rot: [Math.PI / 2, 0, sx * 0.2], inkT: 0.008 }));
        const leg = new THREE.Group(); leg.position.set(sx * 0.1, 0.22, 0); leg.visible = false; g.add(leg);
        add(new THREE.CylinderGeometry(0.05, 0.055, 0.2, 7), tunic, 0, -0.1, 0, { parent: leg, inkT: 0.006 });
        add(new THREE.SphereGeometry(0.08, 9, 7), shoe, 0, -0.19, 0.05, { parent: leg, scale: [0.9, 0.6, 1.5], inkT: 0.008 });
        standLegs.push(leg);
      }
      const beardShape = new THREE.Shape();
      beardShape.moveTo(-0.22, 0.64); beardShape.lineTo(-0.2, 0.35); beardShape.lineTo(-0.11, 0.19);
      beardShape.lineTo(-0.03, 0.28); beardShape.lineTo(0.03, 0.16); beardShape.lineTo(0.11, 0.27);
      beardShape.lineTo(0.21, 0.35); beardShape.lineTo(0.22, 0.64); beardShape.closePath();
      const bg = new THREE.ExtrudeGeometry(beardShape, { depth: 0.07, bevelEnabled: true,
        bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2 });
      bg.translate(0, 0, -0.035);
      add(bg, beard, 0, 0, 0.18, { parent: g, inkT: 0.008 });
      add(new THREE.SphereGeometry(0.08, 10, 7), skin, 0, 0.65, 0.25,
        { parent: g, scale: [1, 0.9, 0.9], inkT: 0.008 });
      add(new THREE.CylinderGeometry(0.245, 0.25, 0.09, 10), hatM, 0, 0.72, 0,
        { parent: g, inkT: 0.008 });
      const hg = new THREE.ConeGeometry(0.22, 0.7, 8, 8), hp = hg.attributes.position;
      for (let i = 0; i < hp.count; i++) {
        const yy = hp.getY(i) + 0.35, t = yy / 0.7;
        hp.setX(i, hp.getX(i) + t * t * t * 0.3 * lean);
        hp.setY(i, yy - t ** 4 * 0.1);
      }
      add(hg, hatM, 0, 0.76, 0, { parent: g, inkT: 0.012 });
      // Both hands grip a real gamepad in the lap. Arms and pad share one rig
      // pivoting at the shoulders, so the pad only moves when the hands do.
      const pad = new THREE.Group(); pad.position.set(0, 0.53, 0.08); g.add(pad);
      const held = new THREE.Group(); held.position.set(0, -0.11, 0.27); held.rotation.x = -0.28; pad.add(held);
      controller(0, -0.05, 0, Math.PI, hatColor === 0xd8302c ? consoleWhite : padBlack, held);
      held.visible = hasPad; // the blue one only watches
      let knife = null;
      for (const sx of [-1, 1]) {
        const arm = new THREE.Group(); arm.position.set(sx * 0.19, 0, 0); arm.rotation.z = sx * 0.42;
        arm.rotation.x = -0.8; pad.add(arm);
        add(new THREE.CylinderGeometry(0.05, 0.06, 0.32, 7), tunic, 0, -0.13, 0,
          { parent: arm, inkT: 0.007 });
        add(new THREE.SphereGeometry(0.065, 8, 6), glove, -sx * 0.02, -0.29, 0,
          { parent: arm, inkT: 0.006 });
        if (sx === 1) {
          // A kitchen knife gripped in the right fist: wrapped wooden handle, brass guard, a long pointed blade.
          knife = new THREE.Group(); knife.position.set(-0.02, -0.29, 0.02); knife.rotation.x = 0.35; knife.visible = false; arm.add(knife);
          knife.userData.home = knife.position.clone(); arm.userData.home = arm.position.clone();
          add(new THREE.CylinderGeometry(0.026, 0.03, 0.15, 8), knifeHandle, 0, 0, 0, { parent: knife, rot: [Math.PI / 2, 0, 0], inkT: 0.006 });
          for (const zz of [-0.045, 0, 0.045]) add(new THREE.TorusGeometry(0.03, 0.006, 5, 10), M.iron, 0, 0, zz, { parent: knife, ink: false });
          add(new THREE.BoxGeometry(0.11, 0.03, 0.025), M.gold, 0, 0, 0.085, { parent: knife, inkT: 0.005 });
          const bs = new THREE.Shape();
          bs.moveTo(0, -0.022); bs.lineTo(0.27, -0.012); bs.quadraticCurveTo(0.3, 0.0, 0.33, 0.03);
          bs.quadraticCurveTo(0.2, 0.034, 0, 0.034); bs.closePath();
          const bg = new THREE.ExtrudeGeometry(bs, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 });
          bg.translate(0, 0, -0.004); bg.rotateY(-Math.PI / 2);
          add(bg, knifeSteel, 0, -0.006, 0.095, { parent: knife, inkT: 0.005 });
        }
      }
      const bubbleCanvas = document.createElement('canvas'); bubbleCanvas.width = 512; bubbleCanvas.height = 180;
      // Angry slanted brows tucked under the hat brim, shown once they're upset.
      const brows = new THREE.Group(); brows.visible = false; g.add(brows);
      for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.075, 0.022, 0.02), mat(0x2a1d18),
        sx * 0.055, 0.69, 0.235, { parent: brows, rot: [0, 0, sx * -0.45], ink: false });
      const bc = bubbleCanvas.getContext('2d');
      const bt = new THREE.CanvasTexture(bubbleCanvas); bt.colorSpace = THREE.SRGBColorSpace;
      const say = (text) => {
        bc.clearRect(0, 0, 512, 180);
        bc.fillStyle = '#fff'; bc.strokeStyle = '#17120f'; bc.lineWidth = 12;
        bc.beginPath(); bc.roundRect(10, 10, 492, 125, 35); bc.fill(); bc.stroke();
        bc.beginPath(); bc.moveTo(218, 132); bc.lineTo(252, 174); bc.lineTo(278, 132); bc.fill(); bc.stroke();
        bc.fillStyle = '#fff'; bc.fillRect(222, 124, 52, 12);
        bc.fillStyle = '#201714'; bc.textAlign = 'center';
        let size = 46; bc.font = `bold ${size}px Trebuchet MS`;
        while (bc.measureText(text).width > 460 && size > 20) bc.font = `bold ${--size}px Trebuchet MS`;
        bc.fillText(text, 256, 72 + size * 0.35);
        bt.needsUpdate = true;
      };
      const bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: bt, transparent: true, depthTest: false }));
      bubble.position.set(0, 1.62, 0); bubble.scale.set(1.75, 0.62, 1); bubble.visible = false; g.add(bubble);
      // A deep leather hip pocket the knife is kept in, placed where the right hand hangs once the pad is put away.
      const pouch = new THREE.Group(); g.add(pouch);
      {
        const sign = -1, keepRot = pad.rotation.clone();
        pad.rotation.set(0.9, 0, 0.35 * sign); g.updateMatrixWorld(true);
        const hp = knife.getWorldPosition(new THREE.Vector3()); g.worldToLocal(hp);
        // Lined up with the hanging arm, so the blade slides straight in and out along it.
        const gq = g.getWorldQuaternion(new THREE.Quaternion()).invert();
        pouch.quaternion.copy(gq.multiply(knife.parent.getWorldQuaternion(new THREE.Quaternion())));
        pad.rotation.copy(keepRot); g.updateMatrixWorld(true);
        pouch.position.copy(hp).add(new THREE.Vector3(0, -0.2, 0).applyQuaternion(pouch.quaternion));
        const leather = mat(0x5a3820, { roughness: 0.85 }), stitch = mat(0xc9a46a, { roughness: 0.7 });
        add(wobble(new THREE.BoxGeometry(0.13, 0.46, 0.09, 2, 4, 2), 0.006), leather, 0, 0, 0, { parent: pouch, inkT: 0.007 });
        add(new THREE.BoxGeometry(0.14, 0.035, 0.1), stitch, 0, 0.22, 0, { parent: pouch, inkT: 0.004 });
        add(new THREE.BoxGeometry(0.004, 0.4, 0.095), stitch, 0.05, -0.01, 0, { parent: pouch, ink: false });
        add(new THREE.BoxGeometry(0.004, 0.4, 0.095), stitch, -0.05, -0.01, 0, { parent: pouch, ink: false });
        add(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 8), M.gold, 0, 0.17, 0.05, { parent: pouch, rot: [Math.PI / 2, 0, 0], ink: false });
      }
      gamingGnomes.push({ root: g, body, pad, held, knife, seatedLegs, standLegs, bubble, brows, say, x, z, baseY: g.position.y,
        startYaw: Math.PI, line: -1, chasing: false, hasPad, hp: GAMER_HP, dead: -1, hurt: 0, fallYaw: 0, wx: 0, wy: 0, wz: 0, vy: 0, stab: 0, step: 0,
        jumpX: null, jumpZ: null });
    };
    gnome(-0.15, 0.52, 0xd8302c, 1);
    gnome(1.75, 0.48, 0x2f5fc4, -1, false);

    // A tall storybook cap gives the landmark a jaunty, whimsical silhouette.
    // Its narrow footprint and unchanged vertical scale make the cap read
    // as tall and whimsical without swallowing the village green.
    const CR2 = 6.25, CY2 = 4.78, CH2 = 4.25;
    const dome2 = (r) => CY2 + CH2 * Math.pow(Math.max(0, 1 - (r / CR2) ** 2), 0.62);
    capColliders.push({
      x: VCX, z: VCZ, base: ground - 0.05,
      radius: CR2 * HALL_XZ,
      underside: (CY2 - 0.28) * HALL_Y,
      undersideAt: (r) => {
        const localR = r / HALL_XZ;
        return (localR <= DOME_R ? innerDome(localR) : CY2 - 0.28) * HALL_Y;
      },
      topAt: (r) => dome2(r / HALL_XZ) * HALL_Y,
    });
    const cp = [new THREE.Vector2(3.35, CY2 - 0.12), new THREE.Vector2(5.5, CY2 - 0.28), new THREE.Vector2(CR2, CY2 - 0.08)];
    for (let i = 24; i >= 0; i--) { const r = CR2 * i / 24; cp.push(new THREE.Vector2(r, dome2(r))); }
    add(wobble(new THREE.LatheGeometry(cp, 56), 0.055), capM, 0, 0, 0,
      { parent: hall, inkT: 0.075 });
    add(new THREE.RingGeometry(3.4, 5.55, 48).rotateX(Math.PI / 2), M.gill,
      0, CY2 - 0.19, 0, { parent: hall, ink: false });
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2 + (k % 3) * 0.12;
      const r = k % 2 ? 4.55 : 3.25, sy = 0.38 + (k % 3) * 0.06;
      add(wobble(new THREE.SphereGeometry(sy, 14, 8), 0.012), M.spot,
        Math.sin(a) * r, dome2(r) + 0.04, Math.cos(a) * r,
        { parent: hall, scale: [1, 0.24, 1], inkT: 0.024 });
    }
    const snow = [];
    for (let i = 15; i >= 0; i--) { const r = 2.35 * i / 15; snow.push(new THREE.Vector2(r, dome2(r) + 0.09)); }
    add(wobble(new THREE.LatheGeometry(snow, 40), 0.04), M.snow, 0, 0, 0,
      { parent: hall, inkT: 0.03 });

    // A crooked chimney breaks up the huge cap's symmetry. Staggered stones,
    // a flared lip and a leaning top keep it playful rather than monumental.
    const chimney = new THREE.Group();
    chimney.position.set(-2.2, dome2(2.35) - 0.45, -0.75);
    chimney.rotation.set(-0.1, 0.2, -0.22);
    hall.add(chimney);
    for (let i = 0; i < 7; i++) {
      add(wobble(new THREE.CylinderGeometry(0.39 - i * 0.015, 0.45 - i * 0.012, 0.32, 7), 0.025),
        M.stone, Math.sin(i * 1.7) * 0.07, i * 0.29, Math.cos(i * 1.3) * 0.05,
        { parent: chimney, rot: [0, i * 0.43, 0], inkT: 0.025 });
    }
    add(new THREE.CylinderGeometry(0.52, 0.42, 0.16, 7), M.stone,
      0.04, 2.08, -0.02, { parent: chimney, rot: [0, 0.3, 0], inkT: 0.025 });
    add(wobble(new THREE.SphereGeometry(0.52, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0.025),
      M.snow, 0.02, 2.19, -0.02, { parent: chimney, scale: [1, 0.32, 0.92], inkT: 0.025 });
  }

  // The superseded small, differently proportioned house set is intentionally
  // not built; it remains isolated here only to keep this change compact.
  if (false) {
  // A self-contained ring of richly detailed mushroom homes around the original house.
  const legacyVillage = new THREE.Group();
  const legacyColors = [0xd88428, 0x557ec8, 0x9b58a6, 0x4e9a67, 0xe0aa31, 0xc65345, 0x4f87a7, 0xd76d91];
  const legacyHomes = legacyColors.map((color, i) => {
    const a = i / legacyColors.length * Math.PI * 2 + Math.PI / 8;
    const x = VCX + Math.sin(a) * VR, z = VCZ + Math.cos(a) * VR;
    return [x, z, 0.8 + (i % 3) * 0.045, color, Math.atan2(VCX - x, VCZ - z), i];
  });
  for (let i = 0; i < legacyHomes.length; i++) {
    const [x, z, s, color, ry, style] = legacyHomes[i], y = heightAt(x, z);
    const h = new THREE.Group(); h.position.set(x, y - 0.04, z); h.rotation.y = ry; legacyVillage.add(h);
    // Wavy cream walls and a broad cap with visible underside match the centerpiece's silhouette.
    vm(wobble(new THREE.CylinderGeometry(1.32 * s, 1.58 * s, 2.55 * s, 24), 0.018), M.stem, 0, 1.27 * s, 0, h);
    const capMat = mat(color, { roughness: 0.7 });
    vm(new THREE.SphereGeometry(2.2 * s, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), capMat, 0, 2.35 * s, 0, h).scale.y = 0.78;
    vm(new THREE.RingGeometry(1.25 * s, 2.08 * s, 28).rotateX(Math.PI / 2), M.gill, 0, 2.34 * s, 0, h);
    vm(new THREE.SphereGeometry(1.28 * s, 22, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.snow, -0.2 * s, 3.13 * s, -0.08 * s, h).scale.set(1, 0.28, 0.88);
    // Plenty of cap spots, arranged differently on every color.
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2 + style * 0.43, d = (1.32 + (k % 2) * 0.42) * s;
      const spot = vm(new THREE.SphereGeometry((0.18 + (k % 3) * 0.035) * s, 10, 6), M.spot,
        Math.sin(a) * d, (2.58 + 0.35 * (1 - d / (2.2 * s))) * s, Math.cos(a) * d, h);
      spot.scale.y = 0.28;
    }
    // Round-topped door with a complete chunky stone surround, hinges and brass fittings.
    const ds = new THREE.Shape();
    ds.moveTo(-0.42 * s, 0); ds.lineTo(0.42 * s, 0); ds.lineTo(0.42 * s, 0.86 * s);
    ds.absarc(0, 0.86 * s, 0.42 * s, 0, Math.PI, false); ds.closePath();
    vm(new THREE.ExtrudeGeometry(ds, { depth: 0.14, bevelEnabled: false, curveSegments: 10 }), M.door, 0, 0.03, 1.43 * s, h);
    for (let k = 0; k < 11; k++) {
      const a = Math.PI * k / 10;
      vm(new THREE.BoxGeometry(0.25 * s, 0.18 * s, 0.2), M.stone,
        Math.cos(a) * 0.55 * s, (0.86 + Math.sin(a) * 0.55) * s, 1.56 * s, h).rotation.z = a - Math.PI / 2;
    }
    for (const sx of [-1, 1]) for (let k = 0; k < 4; k++)
      vm(new THREE.BoxGeometry(0.2 * s, 0.28 * s, 0.2), M.stone, sx * 0.55 * s, (0.16 + k * 0.29) * s, 1.56 * s, h);
    for (const yy of [0.35, 0.93]) vm(new THREE.BoxGeometry(0.46 * s, 0.055 * s, 0.04), M.iron, -0.12 * s, yy * s, 1.62 * s, h);
    vm(new THREE.SphereGeometry(0.06 * s, 8, 6), M.gold, 0.24 * s, 0.68 * s, 1.64 * s, h);
    vm(new THREE.TorusGeometry(0.065 * s, 0.014 * s, 6, 12), M.gold, 0, 1.04 * s, 1.64 * s, h);
    // Cross-paned glowing windows and flower boxes.
    for (const sx of [-1, 1]) {
      vm(new THREE.CircleGeometry(0.23 * s, 16), M.glow, sx * 0.72 * s, 1.3 * s, 1.28 * s, h);
      vm(new THREE.TorusGeometry(0.24 * s, 0.045 * s, 6, 18), M.wood, sx * 0.72 * s, 1.3 * s, 1.3 * s, h);
      vm(new THREE.BoxGeometry(0.42 * s, 0.035 * s, 0.03), M.wood, sx * 0.72 * s, 1.3 * s, 1.33 * s, h);
      const bar = vm(new THREE.BoxGeometry(0.42 * s, 0.035 * s, 0.03), M.wood, sx * 0.72 * s, 1.3 * s, 1.34 * s, h); bar.rotation.z = Math.PI / 2;
      vm(new THREE.BoxGeometry(0.58 * s, 0.17 * s, 0.22 * s), M.wood, sx * 0.72 * s, 0.91 * s, 1.4 * s, h);
      for (let f = 0; f < 3; f++) {
        vm(new THREE.IcosahedronGeometry(0.07 * s, 0), M.leaf, (sx * 0.72 + (f - 1) * 0.14) * s, 1.04 * s, 1.52 * s, h);
        vm(new THREE.SphereGeometry(0.04 * s, 7, 5), [M.flowerR, M.flowerY, M.flowerB][(f + style) % 3], (sx * 0.72 + (f - 1) * 0.14) * s, 1.1 * s, 1.55 * s, h);
      }
    }
    // Each house gets one distinctive detail: alternating chimneys, awnings and woodpiles.
    if (style % 2 === 0) {
      const chimney = new THREE.Group(); chimney.position.set(-0.9 * s, 2.8 * s, -0.28 * s); chimney.rotation.z = -0.14; h.add(chimney);
      for (let k = 0; k < 4; k++) vm(new THREE.CylinderGeometry(0.2 * s, 0.23 * s, 0.2 * s, 7), M.stone, 0, k * 0.18 * s, 0, chimney);
    } else {
      for (let k = 0; k < 6; k++) vm(new THREE.CylinderGeometry(0.075 * s, 0.075 * s, 0.5 * s, 7).rotateX(Math.PI / 2), M.wood,
        -1.18 * s + (k % 3) * 0.16 * s, (0.14 + Math.floor(k / 3) * 0.15) * s, 0.8 * s, h);
    }
    // A crooked lantern beside every doorway.
    vm(new THREE.CylinderGeometry(0.035 * s, 0.055 * s, 1.05 * s, 6), M.wood, 1.12 * s, 0.53 * s, 1.32 * s, h).rotation.z = -0.06;
    vm(new THREE.BoxGeometry(0.18 * s, 0.25 * s, 0.18 * s), M.glow, 1.05 * s, 1.08 * s, 1.35 * s, h);
  }
  }

  // The same small, irregular gray stepping stones form one closed lane between
  // the inward-facing doorways. The center stays open and nothing connects to the other town.
  const pathDot = (x, z, size = 0.32, turn = 0, stretch = 1) => {
    const g = wobble(new THREE.CylinderGeometry(size, size * 0.9, 0.07, 8), 0.02);
    add(g, M.stone, x, heightAt(x, z) + 0.06, z, {
      parent: village, rot: [0, turn, 0], scale: [stretch, 1, 2 - stretch], inkT: 0.015,
    });
  };
  const line = (ax, az, bx, bz, seed, step = 1.05) => {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    const n = Math.max(2, Math.round(len / step));
    const random = (i) => {
      const v = Math.sin((seed + 1) * 91.73 + i * 47.11) * 43758.5453;
      return v - Math.floor(v);
    };
    // Each arc owns its starting stone, avoiding doubled-up rocks at the joins.
    for (let i = 0; i < n; i++) {
      const t = (i + (random(i * 5) - 0.5) * 0.42) / n;
      const side = (random(i * 5 + 1) - 0.5) * 0.7;
      const x = ax + dx * t - dz / len * side, z = az + dz * t + dx / len * side;
      pathDot(x, z, 0.22 + random(i * 5 + 2) * 0.27,
        random(i * 5 + 3) * Math.PI * 2, 0.78 + random(i * 5 + 4) * 0.44);
    }
  };
  for (let i = 0; i < homes.length; i++) {
    const a = i / homes.length * Math.PI * 2 + Math.PI / 8;
    const b = (i + 1) / homes.length * Math.PI * 2 + Math.PI / 8;
    line(VCX + Math.sin(a) * 8.7, VCZ + Math.cos(a) * 8.7, VCX + Math.sin(b) * 8.7, VCZ + Math.cos(b) * 8.7, i);
  }

  // Warm storybook street lamps at each bend. Their old simple pole-and-cone
  // silhouettes looked unfinished up close, so these have proper feet,
  // collars, framed panes, broad caps and finials.
  // Static parts are baked; only a few real lights illuminate the lane.
  const lampMat = mat(0x202a30, { metalness: 0.55, roughness: 0.42 });
  const lampGlass = mat(0xffcf70, {
    emissive: 0xff8a24, emissiveIntensity: 1.45, roughness: 0.22,
  });
  const lamps = homes.map((_, i) => {
    const a = (i + 0.5) / homes.length * Math.PI * 2 + Math.PI / 8;
    return [VCX + Math.sin(a) * 8.7, VCZ + Math.cos(a) * 8.7];
  });
  for (let i = 0; i < lamps.length; i++) {
    const [x, z] = lamps[i], y = heightAt(x, z);
    // Splayed foot and small ornamental rings make the post feel planted.
    vm(new THREE.CylinderGeometry(0.24, 0.29, 0.12, 10), lampMat, x, y + 0.06, z);
    vm(new THREE.CylinderGeometry(0.15, 0.22, 0.24, 10), lampMat, x, y + 0.22, z);
    vm(new THREE.CylinderGeometry(0.085, 0.12, 2.18, 10), lampMat, x, y + 1.37, z);
    for (const [yy, rr] of [[0.38, 0.14], [2.4, 0.13], [2.5, 0.17]])
      vm(new THREE.CylinderGeometry(rr, rr, 0.075, 10), lampMat, x, y + yy, z);

    // Six glowing panes held inside a substantial dark metal frame.
    const ly = y + 2.82;
    vm(new THREE.CylinderGeometry(0.23, 0.19, 0.59, 6), lampGlass, x, ly, z);
    vm(new THREE.CylinderGeometry(0.27, 0.27, 0.09, 6), lampMat, x, ly - 0.34, z);
    vm(new THREE.CylinderGeometry(0.29, 0.29, 0.08, 6), lampMat, x, ly + 0.34, z);
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * Math.PI * 2, rail = vm(new THREE.CylinderGeometry(0.018, 0.018, 0.61, 5), lampMat,
        x + Math.sin(a) * 0.215, ly, z + Math.cos(a) * 0.215);
      rail.rotation.y = a;
    }

    // Flared rain hood and curled finial.
    vm(new THREE.CylinderGeometry(0.36, 0.3, 0.07, 10), lampMat, x, y + 3.22, z);
    vm(new THREE.ConeGeometry(0.34, 0.25, 10), lampMat, x, y + 3.37, z);
    vm(new THREE.SphereGeometry(0.075, 10, 7), lampMat, x, y + 3.53, z);
    if (i % 2 === 0) { const l = new PointLight(0xffbd66, 5, 11, 2); l.position.set(x, ly, z); scene.add(l); }
  }
  bake(village, [gameScreen, consoleLight, ...gamingGnomes.map((g) => g.root)]);
  const local = new THREE.Vector3();
  const consoleWorld = new THREE.Vector3(), toConsole = new THREE.Vector3(), localPlayer = new THREE.Vector3();
  const tmpW = new THREE.Vector3(), tmpL = new THREE.Vector3(), chaseP = new THREE.Vector3();
  // Hall-local height of the upper room's floor, where the gamers stand once they're up.
  const standY = hallUpperFloor ? hallUpperFloor.y : 2.97;
  function sitDown(g, seated) {
    for (const m of g.seatedLegs) m.visible = seated;
    for (const l of g.standLegs) { l.visible = !seated; l.rotation.x = 0; }
    g.held.visible = seated && g.hasPad; g.knife.visible = !seated;
  }
  // Out of the hall's frame and into the world, knives first.
  function startChase() {
    if (!gamingHall) return;
    gamingGnomes.forEach((g, i) => {
      sitDown(g, false); g.bubble.visible = false; g.brows.visible = true;
      g.held.visible = false; g.knife.visible = true;
      g.root.position.y = standY;
      scene.attach(g.root);
      const sp = pendingChase?.[i];
      if (Array.isArray(sp) && sp.length === 3 && sp.every(Number.isFinite)) g.root.position.set(sp[0], sp[1], sp[2]);
      g.wx = g.root.position.x; g.wy = g.root.position.y; g.wz = g.root.position.z; g.vy = 0;
      g.root.rotation.x = g.root.rotation.z = 0;
      g.pad.rotation.set(-0.7, 0, 0);
      g.knife.position.copy(g.knife.userData.home); g.knife.parent.position.copy(g.knife.parent.userData.home); g.knife.rotation.x = 0.35;
      g.chasing = true;
      if (savedDead[i] === true) { g.dead = 99; g.root.visible = false; }
    });
    pendingChase = null; savedDead = [];
  }
  // Where the hall is, in its own frame, for routing up and down the stairs and out the doors.
  const toHall = (x, y, z) => gamingHall.worldToLocal(tmpL.set(x, y, z));
  const fromHall = (x, y, z) => gamingHall.localToWorld(tmpW.set(x, y, z));
  const ST_R = 2.83, ST_A0 = -0.58, ST_A1 = -2.72;
  function chaseTarget(g, player) {
    const feetP = player.y - 1.7;
    const lg = toHall(g.wx, g.wy, g.wz).clone(), lp = toHall(player.x, feetP, player.z).clone();
    const gUp = lg.y > 2.3, pUp = lp.y > 2.3, gR = Math.hypot(lg.x, lg.z), pR = Math.hypot(lp.x, lp.z);
    const ga = Math.atan2(lg.x, lg.z);
    // Route by the flight's actual footprint, rather than waiting for the
    // gnome's height to change first. Waiting on height deadlocked them on the
    // upper landing because the floor held them above that threshold.
    const gOnStair = gR > 2.15 && gR < 3.5 && ga <= ST_A0 + 0.15 && ga >= ST_A1 - 0.15;
    if (gOnStair) {
      // Follow the curved flight continuously. At either end, step clear of
      // the stair footprint so the normal room/outdoor routing takes over.
      if (!pUp && ga >= ST_A0 - 0.12) return fromHall(Math.sin(ST_A0) * 1.75, 0, Math.cos(ST_A0) * 1.75);
      if (pUp && ga <= ST_A1 + 0.12) return fromHall(Math.sin(ST_A1) * 2.35, 0, Math.cos(ST_A1) * 2.35);
      const na = THREE.MathUtils.clamp(ga + (!pUp ? 0.32 : -0.32), ST_A1 + 0.04, ST_A0 - 0.04);
      return fromHall(Math.sin(na) * ST_R, 0, Math.cos(na) * ST_R);
    }
    if (gUp && !pUp) {
      // The upper entry must be inside the cut-out stairwell, not on the
      // surrounding floor, or gravity can never put the gnome on a tread.
      const ta = ST_A1 + 0.08, tx = Math.sin(ta) * ST_R, tz = Math.cos(ta) * ST_R;
      if (Math.hypot(lg.x - tx, lg.z - tz) > 0.3) return fromHall(tx, 0, tz);
      return fromHall(Math.sin(ST_A1 + 0.32) * ST_R, 0, Math.cos(ST_A1 + 0.32) * ST_R);
    }
    if (!gUp && pUp && gR < 3.4) {
      const ta = ST_A0 + 0.35, tx = Math.sin(ta) * ST_R, tz = Math.cos(ta) * ST_R;
      if (Math.hypot(lg.x - tx, lg.z - tz) > 0.3) return fromHall(tx, 0, tz);
      return fromHall(Math.sin(ST_A0 - 0.2) * ST_R, 0, Math.cos(ST_A0 - 0.2) * ST_R);
    }
    if (!gUp && ((gR < 3.5) !== (pR < 3.5))) {
      // One inside the hall, one out: go by the nearer doorway, lined up with it first.
      const inside = gR < 3.5, side = (inside ? lg.z : lp.z) >= 0 ? 1 : -1;
      if (Math.abs(lg.x) > 0.35 && (inside ? Math.abs(lg.z) < 3.4 : true)) return fromHall(0, 0, side * (inside ? Math.min(Math.abs(lg.z), 3) : 4.7));
      return inside ? fromHall(0, 0, side * 5.2) : fromHall(0, 0, side * 2.5);
    }
    return tmpW.set(player.x, 0, player.z);
  }
  // Out in the open they are kept out of the rest of the world too: the igloo, trees and every other building.
  let worldPush = null, finder = null;
  const outdoors = (g) => Math.hypot(g.wx - hallCollision.x, g.wz - hallCollision.z) > hallCollision.outer + 1.5;
  function keepOut(g) {
    if (!worldPush || !outdoors(g)) return;
    const p = { x: g.wx, y: heightAt(g.wx, g.wz), z: g.wz }; // a new point: some walls remember which side a point was on
    worldPush(p, 0.38, p.y); g.wx = p.x; g.wz = p.z;
  }
  // Slides a hit gnome back, stopping at the walls.
  function slide(g, reel) {
    if (Math.abs(reel.x) + Math.abs(reel.z) < 1e-4) return;
    chaseP.set(g.wx + reel.x, g.wy + 1.2, g.wz + reel.z);
    api.pushOut(chaseP, 0.3, g.wy); g.wx = chaseP.x; g.wz = chaseP.z;
    keepOut(g);
  }
  function chase(g, i, dt, player) {
    if (g.dead >= 0) {
      // Knocked flat, then swallowed by the snow.
      g.dead += dt;
      const k = Math.min(1, g.dead / 0.45);
      const sink = Math.max(0, Math.min(1, (g.dead - 1.15) / 1.35));
      applyDeathPose(g.root, g, k);
      slide(g, reelStep(g, dt));
      applyLean(g.root, g.root.rotation.y, g.reel, 1 - k);
      g.root.position.set(g.wx, g.wy + Math.sin(k * Math.PI) * 0.15 - sink * 2.8, g.wz);
      if (g.dead > 2.5) g.root.visible = false;
      return;
    }
    g.hurt = Math.max(0, g.hurt - dt);
    g.poise = Math.max(0, (g.poise || 0) - dt);
    g.stab = Math.max(0, g.stab - dt);
    const reel = reelStep(g, dt, g.hurt > 0);
    slide(g, reel);
    const near = Math.hypot(player.x - g.wx, player.z - g.wz);
    const far = near > 45; // too far away: they stand and glare
    let dest = chaseTarget(g, player);
    // Along the way round whatever they last got stuck on.
    const way = (g.way ||= []);
    if (near < 2 || !outdoors(g)) way.length = 0;
    while (way.length && Math.hypot(way[0].x - g.wx, way[0].z - g.wz) < 0.25) way.shift();
    if (way.length) dest = way[0];
    const dx = dest.x - g.wx, dz = dest.z - g.wz, d = Math.hypot(dx, dz);
    const reach = Math.abs(player.y - 1.7 - g.wy) < 1.3 && near < 1.2 && g.hurt <= 0;
    let moving = false;
    if (!far && !reach && g.hurt <= 0 && d > 0.05) {
      const sp = 3.6 * dt * reel.go;
      chaseP.set(g.wx + dx / d * Math.min(sp, d), g.wy + 1.2, g.wz + dz / d * Math.min(sp, d));
      api.pushOut(chaseP, 0.3, g.wy);
      const nav = (g.nav ||= {}), ox = g.wx, oz = g.wz;
      g.wx = chaseP.x; g.wz = chaseP.z; moving = true;
      keepOut(g);
      nav.x = g.wx; nav.z = g.wz;
      if (outdoors(g) && mobStalled(nav, ox, oz, Math.min(sp, d), dt, 0.5)) {
        const r = finder?.find(g.wx, g.wz, player.x, player.z);
        if (r) g.way = r.path; else nav.stallTime = 0.4;
      }
    }
    // Keep the two from overlapping.
    for (const o of gamingGnomes) if (o !== g && o.chasing && o.dead < 0) {
      const ox = g.wx - o.wx, oz = g.wz - o.wz, od = Math.hypot(ox, oz);
      if (od < 0.6 && od > 1e-4) { g.wx = o.wx + ox / od * 0.6; g.wz = o.wz + oz / od * 0.6; }
    }
    keepOut(g);
    chaseP.set(g.wx, g.wy, g.wz);
    const ground = Math.max(api.groundAt(chaseP, g.wy), heightAt(g.wx, g.wz));
    if (g.wy > ground + 0.02) { g.vy -= 20 * dt; g.wy = Math.max(ground, g.wy + g.vy * dt); }
    else { g.wy = ground; g.vy = 0; }
    const face = Math.atan2(player.x - g.wx, player.z - g.wz), fd = moving && near > 2.5 ? Math.atan2(dx, dz) : face;
    g.root.rotation.y += Math.atan2(Math.sin(fd - g.root.rotation.y), Math.cos(fd - g.root.rotation.y)) * Math.min(1, dt * 10);
    // Waddle while running, and stab when close.
    if (moving) g.step += dt * 13;
    const sw = moving ? Math.sin(g.step) * reel.go : 0;
    g.standLegs[0].rotation.x = sw * 0.7 + reel.back * 0.5; g.standLegs[1].rotation.x = -sw * 0.7 - reel.back * 0.25;
    g.body.rotation.z = sw * 0.08; g.body.rotation.x = 0.15;
    if (reach && g.stab <= 0) {
      g.stab = 1.0; playKnifeStab();
      if (onStab) onStab(KNIFE_DAMAGE, g.root);
    }
    const lunge = g.stab > 0.75 ? Math.sin((1 - g.stab) / 0.25 * Math.PI) : 0;
    g.pad.rotation.x = -0.7 + Math.sin(g.step * 0.5) * 0.1 - lunge * 0.9 - reel.back * 0.4;
    g.root.rotation.x = g.root.rotation.z = 0;
    applyLean(g.root, g.root.rotation.y, reel);
    g.root.position.set(g.wx, g.wy + (moving ? Math.abs(Math.cos(g.step)) * 0.05 * reel.go : 0), g.wz);
  }
  const api = {
    consoleOff() { return consoleOff; },
    houseDoors, hallSeats,
    get hall() { return gamingHall; },
    villageCenter: { x: VCX, z: VCZ, ringR: VR, hallR: hallCollision.outer },
    // Switch the PlayStation back on, with both players settled into their game again.
    resetConsole() {
      consoleOff = false; upsetTime = 0; savedDead = []; subLine = -1; lineSub.style.display = 'none';
      if (consoleLight) consoleLight.visible = true;
      if (gameScreen) gameScreen.material.emissiveIntensity = 1;
      pendingChase = null;
      for (const g of gamingGnomes) {
        if (g.chasing) { gamingHall.add(g.root); g.root.scale.setScalar(GAMER_SCALE); g.chasing = false; }
        g.root.position.set(g.x, g.baseY, g.z); g.root.visible = true; g.hp = GAMER_HP; g.dead = -1; g.hurt = 0;
        g.bubble.visible = false; g.brows.visible = false; g.line = -1;
        g.jumpX = g.jumpZ = null;
        g.root.rotation.set(0, g.startYaw, 0);
        g.body.rotation.set(0, 0, 0); g.pad.rotation.set(0, 0, 0);
        g.knife.position.copy(g.knife.userData.home); g.knife.parent.position.copy(g.knife.parent.userData.home); g.knife.rotation.x = 0.35;
        sitDown(g, true);
      }
    },
    // Swing a house's door toward open (1) or shut (0).
    setDoor(i, want) { if (houseDoors[i]) houseDoors[i].want = want; },
    lookingAtConsole(origin, direction) {
      if (consoleOff || !gamingHall) return false;
      consoleMarker.getWorldPosition(consoleWorld);
      toConsole.subVectors(consoleWorld, origin);
      const along = toConsole.dot(direction);
      if (along < 0 || along > 3.2) return false;
      return toConsole.addScaledVector(direction, -along).length() < 0.48;
    },
    turnOffConsole() {
      if (consoleOff) return false;
      consoleOff = true; upsetTime = 0.01;
      if (consoleLight) consoleLight.visible = false;
      if (gameScreen) gameScreen.material.emissiveIntensity = 0;
      return true;
    },
    // The forced look while the gamers rage and draw their knives.
    cutsceneActive() { return consoleOff && upsetTime > 0 && upsetTime < CUTSCENE_END && !!gamingHall; },
    // Before the console confrontation, reaching the gamers' upstairs room is
    // a safe story space. Keep it protected through the forced scene as well;
    // once that scene ends, existing village hostility is allowed to resume.
    upstairsStorySafe(player) {
      if (!gamingHall || !hallUpperFloor || !player || (consoleOff && !api.cutsceneActive())) return false;
      gamingHall.updateWorldMatrix(true, false);
      const l = gamingHall.worldToLocal(tmpW.copy(player));
      const feet = l.y - 1.7 / HALL_Y;
      return Math.hypot(l.x, l.z) < hallUpperFloor.radius + 0.25 && feet >= hallUpperFloor.y - 0.25;
    },
    // World point between the two gamers' faces, for the cutscene camera.
    lookTarget(out) {
      out.set(0, 0, 0);
      for (const g of gamingGnomes) { g.root.updateWorldMatrix(true, false); out.add(tmpW.set(0, 0.6, 0).applyMatrix4(g.root.matrixWorld)); }
      return out.multiplyScalar(1 / Math.max(1, gamingGnomes.length));
    },
    setOnStab(fn) { onStab = fn; },
    setWorldNavigation(push, find) { worldPush = push; finder = find; },
    // A punch along the ray at the knife gnomes. Returns null, or { killed, pad, x, y, z }.
    punch(ray, damage, maxT) {
      let best = null, bestT = maxT;
      for (const g of gamingGnomes) {
        if (!g.chasing || g.dead >= 0 || passed(g)) continue;
        tmpW.set(g.wx, g.wy + 1.05, g.wz);
        const t = tmpL.subVectors(tmpW, ray.origin).dot(ray.direction);
        if (t < 0 || t > bestT || ray.distanceSqToPoint(tmpW) > 0.72 * 0.72) continue;

        best = g; bestT = t;
      }
      if (!best) return null;
      const g = best;
      struck(g);
      g.hp -= damage;
      if (!(g.poise > 0) || g.hp <= 0) { g.poise = GAMER_POISE; g.hurt = 0.4; g.stab = Math.max(g.stab, 0.5); stagger(g, ray.direction); }
      if (g.hp > 0) { playGrumble(g.hasPad ? 1.3 : 1.05, 0.35, { x: g.wx, z: g.wz }); return { killed: false, x: g.wx, y: g.wy, z: g.wz }; }
      playDeathCry(0.7, 0.55, { x: g.wx, z: g.wz });
      g.dead = 0; chooseDeathPose(g, Math.atan2(ray.direction.x, ray.direction.z));
      return { killed: true, pad: g.hasPad, x: g.wx, y: g.wy, z: g.wz };
    },
    confine(fn) {
      for (const g of gamingGnomes) if (g.chasing) { chaseP.set(g.wx, g.wy, g.wz); fn(chaseP); g.wx = chaseP.x; g.wz = chaseP.z; }
    },
    // Are the knife gnomes chasing the player, and within r of them?
    gamersAfter(p, r) { return gamingGnomes.some((g) => g.chasing && g.dead < 0 && Math.hypot(g.wx - p.x, g.wz - p.z) < r); },
    // Where the gnome with the controller fell, once he has been beaten.
    fallenGamer() { const g = gamingGnomes.find((o) => o.hasPad); return g && g.chasing && g.dead >= 0 ? { x: g.wx, y: g.wy, z: g.wz } : null; },
    // Where something dropped at a spot comes to rest. On the curved stairs, or in the gap they climb through, that's
    // the open upstairs floor beside them, so it never ends up stuck between the two floors.
    restingSpot(x, y, z) {
      if (hallUpperFloor && Math.hypot(x - hallCollision.x, z - hallCollision.z) < 3.6 * HALL_XZ) {
        const l = toHall(x, y, z), a = Math.atan2(l.x, l.z), top = hallUpperFloor.y;
        if (l.y < top + 1 && Math.hypot(l.x, l.z) > 1.9 && a < hallUpperFloor.stairRunA0 + 0.2 && a > hallUpperFloor.stairRunA1 - 0.2) {
          const b = THREE.MathUtils.clamp(a, -2.4, -0.75), w = fromHall(Math.sin(b) * 1.65, top, Math.cos(b) * 1.65);
          return [w.x, w.y, w.z];
        }
      }
      chaseP.set(x, y, z);
      return [x, Math.max(api.groundAt(chaseP, y), heightAt(x, z)), z];
    },
    saveState() {
      return { gnomeUpset: Math.min(upsetTime, 99), gnomeChase: gamingGnomes.some((g) => g.chasing)
        ? gamingGnomes.map((g) => [g.wx, g.wy, g.wz]) : null, gnomeDead: gamingGnomes.map((g) => g.dead >= 0) };
    },
    restoreConsoleOff(state = {}) {
      if (Array.isArray(state.gnomeDead)) gamingGnomes.forEach((g, i) => { if (state.gnomeDead[i] === true) { g.dead = 99; g.root.visible = false; } });
      if (Array.isArray(state.gnomeChase)) {
        pendingChase = state.gnomeChase;
        gamingGnomes.forEach((g, i) => {
          const sp = state.gnomeChase[i];
          if (g.chasing && Array.isArray(sp) && sp.length === 3 && sp.every(Number.isFinite)) { [g.wx, g.wy, g.wz] = sp; g.vy = 0; }
        });
      }
      if (consoleOff) return;
      consoleOff = true; upsetTime = Number.isFinite(state.gnomeUpset) ? Math.max(state.gnomeUpset, CUTSCENE_END) : 99;
      if (consoleLight) consoleLight.visible = false;
      if (gameScreen) gameScreen.material.emissiveIntensity = 0;
      for (const g of gamingGnomes) g.bubble.visible = false;
    },
    update(dt, player) {
      gameTime += dt;
      for (const d of houseDoors) {
        if (d.open === d.want || !d.door) continue;
        d.open += Math.sign(d.want - d.open) * Math.min(Math.abs(d.want - d.open), dt * 2.2);
        d.door.rotation.y = -1.45 * (1 - (1 - d.open) ** 2);
      }
      // The screen and seated players are upstairs inside the hall. Always show the chase.
      const showGame = consoleOff || !player || Math.hypot(player.x - hallCollision.x, player.z - hallCollision.z) < 55;
      if (gameScreenTexture && !consoleOff && showGame && gameTime - screenDrawn > 1 / 20) { // sending a picture is slow: 20 a second is plenty
        screenDrawn = gameTime;
        const c = gameScreenTexture.image, g = c.getContext('2d'), w = c.width, h = c.height;
        const scroll = (gameTime * 90) % w;
        g.fillStyle = '#102443'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#254d78';
        for (let i = -1; i < 7; i++) {
          const x = ((i * 84 - scroll) % (w + 84)) - 30;
          g.fillRect(x, 112 + Math.sin(i * 2.1) * 14, 54, 96);
          g.fillStyle = '#3e6f91'; g.fillRect(x + 8, 128, 12, 12); g.fillRect(x + 32, 150, 12, 12);
          g.fillStyle = '#254d78';
        }
        g.fillStyle = '#63ca65'; g.fillRect(0, 178, w, 30);
        const px = 105 + Math.sin(gameTime * 1.8) * 70, py = 143 + Math.abs(Math.sin(gameTime * 4)) * -38;
        g.fillStyle = '#e53b35'; g.fillRect(px, py, 22, 27); g.fillStyle = '#f6d05f'; g.fillRect(px + 5, py - 12, 12, 12);
        g.fillStyle = '#58b9ff'; g.beginPath(); g.arc(286 + Math.sin(gameTime * 2.4) * 35, 91, 18, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fff'; g.font = 'bold 20px Trebuchet MS'; g.fillText('GNOME QUEST', 15, 28);
        g.fillStyle = '#ffdb4d'; g.fillText(`COINS  ${String(Math.floor(gameTime * 3) % 100).padStart(2, '0')}`, 254, 28);
        gameScreenTexture.needsUpdate = true;
      }
      if (!gamingHall || !player) return;
      gamingHall.updateWorldMatrix(true, false);
      localPlayer.copy(player); gamingHall.worldToLocal(localPlayer);
      if (consoleOff) upsetTime += dt;
      // The tantrum: a stunned beat staring at the dark TV, then both whip
      // round to the player, hop and shake their pads while they argue, and
      // finally slump back to sulk at the dead screen.
      const t = upsetTime;
      const stunned = consoleOff && t < 0.9;
      const ranting = consoleOff && t >= 0.9 && t < POCKET;
      const lineAt = consoleOff ? UPSET_LINES.findIndex((l) => t >= l.at && t < l.at + l.dur) : -1;
      if (consoleOff && t >= CHASE && !gamingGnomes[0].chasing) startChase();
      if (lineAt !== subLine) {
        subLine = lineAt;
        if (lineAt >= 0) {
          const l = UPSET_LINES[lineAt];
          lineSub.innerHTML = `<b style="color:${GNOME_COLS[l.who]}">${GNOME_NAMES[l.who]}:</b> ${l.text}`;
          lineSub.style.display = 'block';
        } else lineSub.style.display = 'none';
      }
      for (let i = 0; i < gamingGnomes.length; i++) {
        const gn = gamingGnomes[i];
        if (gn.chasing) { chase(gn, i, dt * slowOf(gn), player); continue; }
        if (gn.dead < 0) gn.root.visible = showGame;
        if (!showGame) continue;
        let target = gn.startYaw;
        if (consoleOff && t >= 0.9) target = Math.atan2(localPlayer.x - gn.x, localPlayer.z - gn.z);
        const delta = Math.atan2(Math.sin(target - gn.root.rotation.y), Math.cos(target - gn.root.rotation.y));
        gn.root.rotation.y += delta * Math.min(1, dt * (consoleOff ? 7 : 2.5));
        gn.brows.visible = consoleOff;
        const speaking = lineAt >= 0 && UPSET_LINES[lineAt].who === i;
        if (speaking && gn.line !== lineAt) {
          // No words, just a low angry grumble in gnome.
          gn.line = lineAt;
          playGrumble(i ? 0.85 : 1.1, UPSET_LINES[lineAt].dur * 0.85);
        }
        gn.bubble.visible = false;
        let hop = 0;
        let poseX = gn.x, poseZ = gn.z, poseY = gn.baseY;
        if (!consoleOff) {
          // Only the gnome actually holding a controller works his arms. The
          // motion is mostly an up/down wrist-and-forearm bounce, not a sideways waggle.
          gn.pad.rotation.z = gn.hasPad ? Math.sin(gameTime * 7.5 + i * 1.8) * 0.012 : 0;
          gn.pad.rotation.x = gn.hasPad ? Math.sin(gameTime * 6.3 + i * 2.4) * 0.11 : 0;
          gn.body.rotation.z = gn.hasPad ? Math.sin(gameTime * 3.2 + i) * 0.012 : 0;
          gn.body.rotation.x = 0;
        } else if (stunned) {
          // Frozen mid-game, pads still raised.
          gn.pad.rotation.x += (0 - gn.pad.rotation.x) * Math.min(1, dt * 10);
          gn.pad.rotation.z = 0; gn.body.rotation.z = 0;
        } else if (ranting) {
          // Arms jerk up and down, waving the pads; bigger when it's their line.
          const amp = speaking ? 1 : 0.45;
          gn.pad.rotation.x = -0.35 * amp + Math.sin(gameTime * 14 + i * 2) * 0.35 * amp;
          gn.pad.rotation.z = Math.sin(gameTime * 7 + i) * 0.12 * amp;
          gn.body.rotation.z = Math.sin(gameTime * 9 + i * 2) * 0.07;
          gn.body.rotation.x = 0;
          hop = Math.abs(Math.sin(gameTime * (speaking ? 9 : 5) + i * 1.3)) * (speaking ? 0.12 : 0.04);
        } else if (t < DRAW) {
          // Stuff the pad away into a pocket: arms sweep down to the hip, and the pad is gone.
          const k = Math.min(1, dt * 8);
          gn.pad.rotation.x += (0.9 - gn.pad.rotation.x) * k;
          gn.pad.rotation.z += (-0.35 - gn.pad.rotation.z) * k; // right hand down by the pocket
          gn.body.rotation.z *= 1 - k;
          if (t >= STOW) gn.held.visible = false;
          gn.knife.visible = false; gn.knife.rotation.x = Math.PI / 2 + 0.1; gn.knife.parent.position.copy(gn.knife.parent.userData.home);
        } else if (t < JUMP) {
          // Make the threat unmistakable: the blade is drawn and held up
          // while the gnome is still visibly seated in the armchair.
          // Pulled out of the hip pocket: the hand yanks the knife straight up out of it, blade
          // still pointing down, then swings it up and round to point at the player.
          if (!gn.knife.visible && i === 0) playKnifeDraw();
          sitDown(gn, true); gn.held.visible = false; gn.knife.visible = true;
          const k = Math.min(1, dt * 10);
          const pull = THREE.MathUtils.smoothstep(t, DRAW, DRAW + 0.3), swing = THREE.MathUtils.smoothstep(t, DRAW + 0.25, DRAW + 0.65);
          const arm = gn.knife.parent;
          arm.position.copy(arm.userData.home).add(tmpL.set(0, 0.3 * pull * (1 - swing), 0).applyQuaternion(arm.quaternion));
          gn.knife.rotation.x = THREE.MathUtils.lerp(Math.PI / 2 + 0.1, 0.35, swing);
          gn.pad.rotation.x = THREE.MathUtils.lerp(0.9, -0.75 + Math.sin(gameTime * 3 + i) * 0.06, swing);
          gn.pad.rotation.z = -0.35 * (1 - swing);
          gn.body.rotation.x += (0.1 - gn.body.rotation.x) * k;
          gn.body.rotation.z = Math.sin(gameTime * 2.5 + i) * 0.03;
        } else if (t < LAND) {
          // Spring forward and down off the chair, changing to the standing
          // legs in mid-air. The player remains locked on them for the whole
          // jump so it cannot be confused with the start of the chase.
          const u = THREE.MathUtils.clamp((t - JUMP) / (LAND - JUMP), 0, 1);
          const smooth = u * u * (3 - 2 * u);
          sitDown(gn, u < 0.3); gn.held.visible = false; gn.knife.visible = true;
          if (gn.jumpX == null) {
            const jx = localPlayer.x - gn.x, jz = localPlayer.z - gn.z, jd = Math.hypot(jx, jz) || 1;
            gn.jumpX = jx / jd * 0.42; gn.jumpZ = jz / jd * 0.42;
          }
          poseX += gn.jumpX * smooth; poseZ += gn.jumpZ * smooth;
          poseY = THREE.MathUtils.lerp(gn.baseY, standY, smooth) + Math.sin(u * Math.PI) * 0.42;
          gn.pad.rotation.x = -0.75 - Math.sin(u * Math.PI) * 0.25;
          gn.body.rotation.x = 0.12 + Math.sin(u * Math.PI) * 0.18;
          gn.body.rotation.z = Math.sin(u * Math.PI * 2 + i) * 0.08;
        } else {
          sitDown(gn, false); gn.held.visible = false; gn.knife.visible = true;
          if (gn.jumpX == null) {
            const jx = localPlayer.x - gn.x, jz = localPlayer.z - gn.z, jd = Math.hypot(jx, jz) || 1;
            gn.jumpX = jx / jd * 0.42; gn.jumpZ = jz / jd * 0.42;
          }
          poseX += gn.jumpX; poseZ += gn.jumpZ; poseY = standY;
          gn.pad.rotation.x += (-0.75 - gn.pad.rotation.x) * Math.min(1, dt * 10);
          gn.body.rotation.x += (0.1 - gn.body.rotation.x) * Math.min(1, dt * 10);
          gn.body.rotation.z *= Math.max(0, 1 - dt * 10);
        }
        gn.root.position.set(poseX, poseY + hop, poseZ);
      }
    },
    // The broad brims and domes are real roofs: they stop a jump from below and
    // can also be landed on from above.  A small tolerance keeps fast frames
    // from slipping through the surface.
    groundAt(p, feet) {
      let ground = -Infinity;
      for (const cap of capColliders) {
        const d = Math.hypot(p.x - cap.x, p.z - cap.z);
        if (d > cap.radius - 0.12) continue;
        const top = cap.base + cap.topAt(d);
        if (feet >= top - 0.72) ground = Math.max(ground, top);
      }
      // Walkable stair treads and the upper room floor. Convert the player
      // into the hall's local coordinates because the landmark is rotated and
      // stretched differently vertically and horizontally.
      if (hallCollision.ry != null) {
        const c = Math.cos(hallCollision.ry), s = Math.sin(hallCollision.ry);
        const dx = p.x - hallCollision.x, dz = p.z - hallCollision.z;
        const lx = (dx * c - dz * s) / HALL_XZ;
        const lz = (dx * s + dz * c) / HALL_XZ;
        // The visible staircase is made from separate treads, but its walking
        // surface is a continuous ramp. This avoids the camera bumping up and
        // down thirty times while preserving the stepped wooden appearance.
        if (hallUpperFloor) {
          const stairRadius = Math.hypot(lx, lz), stairAngle = Math.atan2(lx, lz);
          const anglePad = 0.08;
          // Treat a tread as supporting the player's whole footprint, not
          // just the exact centre point.  Without this allowance the centre
          // could cross the narrow mathematical edge while the player was
          // still visibly standing on wood, making them pass through it and
          // fall to the room below.
          const treadBodyAllowance = 0.34 / HALL_XZ;
          if (stairRadius > 2.2 - treadBodyAllowance && stairRadius < 3.46 + treadBodyAllowance &&
            stairAngle <= hallUpperFloor.stairRunA0 + anglePad &&
            stairAngle >= hallUpperFloor.stairRunA1 - anglePad) {
            const t = THREE.MathUtils.clamp(
              (stairAngle - hallUpperFloor.stairRunA0) /
              (hallUpperFloor.stairRunA1 - hallUpperFloor.stairRunA0), 0, 1);
            const localTop = THREE.MathUtils.lerp(hallUpperFloor.stairBottom, hallUpperFloor.stairTop, t);
            const top = hallCollision.base + localTop * HALL_Y;
            if (feet >= top - 0.72) ground = Math.max(ground, top);
          }
        }
        const stairRadius = Math.hypot(lx, lz), stairAngle = Math.atan2(lx, lz);
        const inStairWell = hallUpperFloor &&
          stairRadius > hallUpperFloor.stairInner && stairRadius < hallUpperFloor.stairOuter &&
          stairAngle < hallUpperFloor.stairA0 && stairAngle > hallUpperFloor.stairA1;
        if (hallUpperFloor && !inStairWell && Math.hypot(lx, lz) < hallUpperFloor.radius) {
          const top = hallCollision.base + hallUpperFloor.y * HALL_Y;
          if (feet >= top - 0.72) ground = Math.max(ground, top);
        }
      }
      return ground;
    },
    // Keep the player out of the stem.
    pushOut(p, rad, feet = p.y - 1.7) {
      // Everything solid here is in one patch of the map: nothing to do further away than that.
      if (!reach) {
        const far = (x, z, r) => { reach = Math.max(reach, Math.hypot(x - VCX, z - VCZ) + r); };
        far(HX, HZ, GNOME_HOUSE.r); far(hallCollision.x, hallCollision.z, hallCollision.outer);
        for (const c of capColliders) far(c.x, c.z, c.radius);
        for (const [x, z, r] of houseBodies) far(x, z, r);
        for (const [x, z] of lamps) far(x, z, 0.3);
      }
      if (Math.abs(p.x - VCX) > reach + rad || Math.abs(p.z - VCZ) > reach + rad) return false;
      let hitCeiling = false;
      for (const cap of capColliders) {
        const d = Math.hypot(p.x - cap.x, p.z - cap.z);
        const ceiling = cap.base + (cap.undersideAt ? cap.undersideAt(d) : cap.underside);
        if (d < cap.radius + rad && feet < ceiling && p.y + 0.1 > ceiling) {
          // At the brim's outer edge this is a horizontal impact, not a
          // ceiling impact.  Pushing down here made jumping into the side of
          // a cap look like a teleport.  Keep the player outside the rim and
          // only stop vertical motion once they are properly underneath it.
          if (d > cap.radius - rad * 1.25 && d > 1e-4) {
            const edge = cap.radius + rad;
            p.x = cap.x + (p.x - cap.x) / d * edge;
            p.z = cap.z + (p.z - cap.z) / d * edge;
          } else {
            p.y = ceiling - 0.1;
            hitCeiling = true;
          }
        }
      }
      local.set(p.x - HX, 0, p.z - HZ);
      const d = Math.hypot(local.x, local.z), min = GNOME_HOUSE.r + rad;
      if (d < min && d > 1e-4) { p.x = HX + local.x / d * min; p.z = HZ + local.z / d * min; }
      for (const [x, z, r] of houseBodies) {
        const dx = p.x - x, dz = p.z - z, hd = Math.hypot(dx, dz), hm = r + rad;
        if (hd < hm && hd > 1e-4) { p.x = x + dx / hd * hm; p.z = z + dz / hd * hm; }
      }
      // The street lamps are baked into the village mesh, so give each post
      // its own round footprint instead of letting the player pass through it.
      for (const [x, z] of lamps) {
        let dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
        const min = 0.3 + rad;
        if (d < min) {
          if (d < 1e-4) { dx = 1; dz = 0; d = 1; }
          p.x = x + dx / d * min;
          p.z = z + dz / d * min;
        }
      }
      // The giant hall is a hollow ring. Only its curved wall is solid; both
      // doorway corridors remain open all the way through.
      {
        const c = Math.cos(hallCollision.ry), s = Math.sin(hallCollision.ry);
        const dx = p.x - hallCollision.x, dz = p.z - hallCollision.z;
        const lx = dx * c - dz * s, lz = dx * s + dz * c;
        const d = Math.hypot(lx, lz);
        const localFeet = (feet - hallCollision.base) / HALL_Y;
        const inDoor = Math.abs(lx) < hallCollision.doorHalf - rad * 0.25 && localFeet < 1.95;
        const inner = hallCollision.inner - rad, outer = hallCollision.outer + rad;
        if (!inDoor && d > inner && d < outer && d > 1e-4) {
          const target = d < (inner + outer) / 2 ? inner : outer;
          p.x = hallCollision.x + (lx / d * target) * c + (lz / d * target) * s;
          p.z = hallCollision.z - (lx / d * target) * s + (lz / d * target) * c;
        }

        // The upstairs furniture is physical too. Work in the hall's local
        // space, then rotate the corrected point back into the world.
        if (hallUpperFloor && localFeet > hallUpperFloor.y - 0.18 && localFeet < hallUpperFloor.y + 1.65) {
          const fdx = p.x - hallCollision.x, fdz = p.z - hallCollision.z;
          let fx = (fdx * c - fdz * s) / HALL_XZ;
          let fz = (fdx * s + fdz * c) / HALL_XZ;
          const localRad = rad / HALL_XZ;
          for (const f of hallFurniture) {
            if (f.r != null) {
              let ox = fx - f.x, oz = fz - f.z, od = Math.hypot(ox, oz);
              const limit = f.r + localRad;
              if (od < limit) {
                if (od < 1e-4) { ox = 1; oz = 0; od = 1; }
                fx = f.x + ox / od * limit; fz = f.z + oz / od * limit;
              }
            } else {
              const ox = fx - f.x, oz = fz - f.z;
              const px = f.rx + localRad - Math.abs(ox), pz = f.rz + localRad - Math.abs(oz);
              if (px > 0 && pz > 0) {
                if (px < pz) fx = f.x + Math.sign(ox || 1) * (f.rx + localRad);
                else fz = f.z + Math.sign(oz || 1) * (f.rz + localRad);
              }
            }
          }
          const wx = fx * HALL_XZ, wz = fz * HALL_XZ;
          p.x = hallCollision.x + wx * c + wz * s;
          p.z = hallCollision.z - wx * s + wz * c;
        }
        // Ground-floor tables and every stool are solid. They are kept out of
        // the central doorway lane, so collision never pinches off that route.
        if (localFeet > -0.12 && localFeet < 1.15) {
          const fdx = p.x - hallCollision.x, fdz = p.z - hallCollision.z;
          let fx = (fdx * c - fdz * s) / HALL_XZ;
          let fz = (fdx * s + fdz * c) / HALL_XZ;
          const localRad = rad / HALL_XZ;
          for (const f of hallLowerFurniture) {
            let ox = fx - f.x, oz = fz - f.z, od = Math.hypot(ox, oz);
            const limit = f.r + localRad;
            if (od < limit) {
              if (od < 1e-4) { ox = 1; oz = 0; od = 1; }
              fx = f.x + ox / od * limit; fz = f.z + oz / od * limit;
            }
          }
          const wx = fx * HALL_XZ, wz = fz * HALL_XZ;
          p.x = hallCollision.x + wx * c + wz * s;
          p.z = hallCollision.z - wx * s + wz * c;
        }
      }
      return hitCeiling;
    },
  };
  return api;
}
