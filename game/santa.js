import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import { PointLight } from './gfx.js';
import { outlineHeld } from './hand.js';
import { dressSanta, strokeTex, wobbly } from './santafigure.js';
import { audioCtx } from './sound.js';
import { bake } from './bake.js';
import { yardDoor } from './yarddoor.js';
import { CASTLE_POS } from './castle.js';
import { createReindeerBreak } from './reindeerbreak.js';

// Santa in his sleigh pulled by four reindeer with Rudolph in the lead,
// flying laps around the inside of the globe.
const PATH_R = 32, PATH_Y = 24, SPEED = 0.12; // radians per second

// Painted sleigh side: deep red with gold scrollwork and a gold border.
function sleighTex() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
  const g = cv.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#e03a34'); grad.addColorStop(1, '#a5201c');
  g.fillStyle = grad; g.fillRect(0, 0, 512, 256);
  g.strokeStyle = '#f6c945'; g.lineWidth = 5; g.lineCap = 'round';
  const swirl = (cx, cy, r, dir) => {
    g.beginPath();
    for (let a = 0; a < Math.PI * 3.2; a += 0.1) {
      const rr = r * (1 - a / (Math.PI * 3.6));
      const x = cx + Math.cos(a * dir) * rr, y = cy + Math.sin(a * dir) * rr;
      a === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.stroke();
  };
  // Long scroll vine with curls along it.
  g.beginPath(); g.moveTo(90, 190);
  g.bezierCurveTo(170, 120, 250, 230, 330, 160); g.bezierCurveTo(380, 120, 400, 150, 420, 130); g.stroke();
  swirl(90, 160, 30, 1); swirl(250, 175, 26, -1); swirl(420, 105, 24, 1); swirl(175, 150, 16, -1); swirl(345, 190, 16, 1);
  // Little leaves and dots.
  g.fillStyle = '#f6c945';
  for (const [x, y] of [[140, 175], [205, 188], [300, 168], [370, 140], [120, 205], [395, 160]]) {
    g.beginPath(); g.ellipse(x, y, 9, 4, 0.6, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(60 + i * 30, 232, 3.5, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createSanta(scene, saved, heightAt) {
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra });
  const coatTex = strokeTex('#c92a2a', ['#b02222', '#d83a3a'], 900, 6, 2);
  const furTex = strokeTex('#f4f4f4', ['#ffffff', '#dcdcdc', '#e9e9e9'], 1400, 7, 3);
  const deerTex = strokeTex('#7a5234', ['#6a4529', '#8a6040', '#5e3c24'], 1600, 8, 2);
  const woodTex = strokeTex('#7b5131', ['#6a4428', '#8d6040'], 300, 60, 2, 256, true);
  const red = mat(0xffffff, { map: coatTex }), white = mat(0xffffff, { map: furTex, roughness: 1 });
  const gold = mat(0xf2c230, { metalness: 0.5, roughness: 0.35 });
  const black = mat(0x1d1d1d, { roughness: 0.5 }), leather = mat(0x2a1a12, { roughness: 0.6 });
  const skin = mat(0xf3c5a5), cheek = mat(0xf08f8f), noseMat = mat(0xe8807a);
  const brown = mat(0xffffff, { map: deerTex, roughness: 0.95 }), tan = mat(0xc9a27a, { roughness: 0.95 });
  const antlerMat = mat(0xb99a72), hoof = mat(0x2b2018), wood = mat(0xffffff, { map: woodTex });
  const velvet = mat(0x7a1020, { roughness: 1 }), eyeWhite = mat(0xffffff, { roughness: 0.3 });

  const root = new THREE.Group(); // faces -z (direction of travel)
  root.userData.surface = true; // always part of the surface world, even when flown down into the living room
  scene.add(root);
  root.userData.noMap = true; // the map photo leaves the sleigh and reindeer out
  const add = (geo, m, x, y, z, parent = root, rx = 0, ry = 0, rz = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
    parent.add(o);
    return o;
  };
  const noInk = (o) => { o.userData.outline = true; return o; }; // tiny details look messy with outlines
  const up = new THREE.Vector3(0, 1, 0);
  // A tapered tube between two points (arms, legs, necks), with a ball at the far end for a smooth joint.
  const limb = (a, b, r1, r2, m, parent, joint = true) => {
    const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
    const o = add(new THREE.CylinderGeometry(r2, r1, len, 12), m, 0, 0, 0, parent);
    o.position.copy(a).addScaledVector(dir, 0.5);
    o.quaternion.setFromUnitVectors(up, dir.normalize());
    if (joint) noInk(add(new THREE.SphereGeometry(r2, 12, 8), m, b.x, b.y, b.z, parent));
    return o;
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // ================= Sleigh =================
  const sleigh = new THREE.Group();
  sleigh.position.z = 4;
  root.add(sleigh);
  // Side profile (z, y) of the sleigh with its tall back and curled front, extruded across its width.
  const prof = new THREE.Shape();
  prof.moveTo(2.55, 0.35);
  prof.lineTo(-1.2, 0.35);
  prof.quadraticCurveTo(-1.75, 0.45, -1.7, 0.95);
  prof.quadraticCurveTo(-1.65, 1.4, -1.35, 1.35);
  prof.quadraticCurveTo(-1.1, 1.25, -1.1, 0.95);
  prof.lineTo(0.3, 0.85);
  prof.quadraticCurveTo(0.9, 0.85, 1.0, 1.4);
  prof.lineTo(1.1, 1.85);
  prof.quadraticCurveTo(1.22, 2.02, 1.36, 1.86);
  prof.lineTo(1.42, 1.1);
  prof.lineTo(2.25, 1.08);
  prof.quadraticCurveTo(2.42, 1.1, 2.48, 1.7);
  prof.quadraticCurveTo(2.58, 2.0, 2.75, 1.8);
  prof.quadraticCurveTo(2.82, 1.0, 2.55, 0.35);
  const W = 1.6;
  const bodyGeo = new THREE.ExtrudeGeometry(prof, { depth: W, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 10 });
  bodyGeo.rotateY(-Math.PI / 2);
  bodyGeo.translate(W / 2, 0, 0);
  wobbly(bodyGeo, 0.02, 21); // a little lopsided, hand-made
  const side = sleighTex();
  side.repeat.set(-1 / 4.6, 1 / 1.8); side.offset.set(1 - 1.8 / 4.6, -0.3 / 1.8); side.wrapS = THREE.RepeatWrapping;
  const sideMat = mat(0xffffff, { map: side, roughness: 0.5 });
  add(bodyGeo, [sideMat, mat(0xb5241f, { roughness: 0.5 })], 0, 0, 0, sleigh);
  // Gold trim along the top edge on both sides.
  const trimPts = [[-1.7, 0.95], [-1.6, 1.3], [-1.35, 1.36], [-1.12, 1.15], [-1.0, 0.92], [0.3, 0.86], [0.9, 1.0], [1.05, 1.6], [1.2, 1.98], [1.36, 1.88], [1.42, 1.15], [2.25, 1.1], [2.45, 1.6], [2.6, 1.95], [2.78, 1.8]];
  for (const x of [-W / 2 - 0.07, W / 2 + 0.07]) {
    const curve = new THREE.CatmullRomCurve3(trimPts.map(([z, y]) => V(x + (Math.random() - 0.5) * 0.03, y + (Math.random() - 0.5) * 0.03, z)));
    add(new THREE.TubeGeometry(curve, 60, 0.045, 6), gold, 0, 0, 0, sleigh);
  }
  // Velvet seat and back cushion, with buttons.
  add(wobbly(new THREE.CapsuleGeometry(0.22, 1.1, 4, 10), 0.04, 8), velvet, 0, 0.95, 0.55, sleigh, 0, 0.04, Math.PI / 2 + 0.03);
  add(wobbly(new THREE.BoxGeometry(1.35, 0.8, 0.22, 3, 3, 1), 0.03, 7), velvet, 0, 1.45, 1.02, sleigh, -0.25);
  for (const x of [-0.4, 0, 0.4]) noInk(add(new THREE.SphereGeometry(0.04, 6, 5), gold, x, 1.5, 0.89, sleigh));
  // Gold runners that curl up at the front, on struts.
  for (const x of [-0.7, 0.7]) {
    const curve = new THREE.CatmullRomCurve3([V(x, 0.1, 2.9), V(x, -0.02, 2.2), V(x, -0.05, 0.6), V(x, -0.05, -1.2), V(x, 0.05, -1.85), V(x, 0.4, -2.15), V(x, 0.75, -2.0), V(x, 0.7, -1.75), V(x, 0.52, -1.8)]);
    add(new THREE.TubeGeometry(curve, 60, 0.065, 8), gold, 0, 0, 0, sleigh);
    for (const z of [-0.9, 0.1, 1.05, 2.1]) limb(V(x, -0.03, z), V(x * 0.95, 0.4, z + 0.05 + (Math.random() - 0.5) * 0.08), 0.045, 0.045, gold, sleigh, false);
  }
  // Lantern hanging off the front curl.
  const lantern = new THREE.Group();
  lantern.position.set(0.75, 1.15, -1.45);
  sleigh.add(lantern);
  add(new THREE.CylinderGeometry(0.004, 0.004, 0.25, 4), black, 0, 0.12, 0, lantern);
  add(new THREE.CylinderGeometry(0.1, 0.12, 0.05, 8), black, 0, 0, 0, lantern);
  noInk(add(new THREE.CylinderGeometry(0.08, 0.08, 0.18, 8), mat(0xffe08a, { emissive: 0xffb330, emissiveIntensity: 1.2 }), 0, -0.12, 0, lantern));
  add(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 8), black, 0, -0.23, 0, lantern);
  // ---- Cockpit: everything inside is built into `deco`, then merged into one mesh per material. ----
  const deco = new THREE.Group();
  const dk = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => add(geo, m, x, y, z, deco, rx, ry, rz);
  const redPaint = mat(0xb5241f, { roughness: 0.45 }), plankTex = strokeTex('#8a5a34', ['#6f4526', '#9c6a40', '#5c381e'], 260, 70, 2, 256, true);
  const planks = mat(0xffffff, { map: plankTex, roughness: 0.9 }), darkWood = mat(0x4a2c18, { roughness: 0.8 });
  const plaidTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#1f5a2e'; g.fillRect(0, 0, 64, 64);
    for (const [col, w, o] of [['rgba(200,40,40,.75)', 10, 6], ['rgba(250,220,120,.6)', 2, 22], ['rgba(10,30,15,.6)', 6, 40]]) { g.fillStyle = col; g.fillRect(o, 0, w, 64); g.fillRect(0, o, 64, w); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const plaid = mat(0xffffff, { map: plaidTex, roughness: 1, side: THREE.DoubleSide });
  // Floorboards in the footwell, with dark gaps and nail heads.
  for (let i = 0; i < 6; i++) {
    const x = -0.6 + i * 0.24;
    dk(new THREE.BoxGeometry(0.22, 0.03, 1.35), planks, x, 0.87, -0.38 + (i % 2) * 0.02);
    for (const z of [-0.95, 0.2]) noInk(dk(new THREE.SphereGeometry(0.014, 5, 4), black, x, 0.89, z));
  }
  // Raised side walls round the cockpit: red outside, velvet lining inside, gold cap rail with scrolls at the ends.
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 - 0.03);
    dk(wobbly(new THREE.BoxGeometry(0.07, 0.42, 1.95, 1, 2, 6), 0.012, 30 + sx), redPaint, x, 1.06, -0.12);
    dk(new THREE.BoxGeometry(0.03, 0.34, 1.85), velvet, x - sx * 0.05, 1.05, -0.12);
    const rail = new THREE.CatmullRomCurve3([V(x, 1.0, -1.08), V(x, 1.28, -1.0), V(x, 1.29, 0.2), V(x, 1.34, 0.85), V(x, 1.6, 1.05)]);
    dk(new THREE.TubeGeometry(rail, 30, 0.04, 6), gold, 0, 0, 0);
    dk(new THREE.TorusGeometry(0.09, 0.025, 6, 14, Math.PI * 1.6), gold, x + sx * 0.02, 1.2, -1.08, 0, Math.PI / 2, 0); // curl
    // Quilted diamonds on the lining and gold studs along the rail.
    for (let k = 0; k < 6; k++) noInk(dk(new THREE.SphereGeometry(0.022, 6, 4), gold, x - sx * 0.07, 1.06, -0.95 + k * 0.32));
    // Padded armrest.
    dk(wobbly(new THREE.CapsuleGeometry(0.06, 0.55, 3, 8), 0.02, 40 + sx), velvet, x - sx * 0.08, 1.24, 0.45, Math.PI / 2);
  }
  // Seat front panel under the cushion, carved, with gold piping.
  dk(new THREE.BoxGeometry(1.4, 0.3, 0.06), darkWood, 0, 0.98, 0.3);
  dk(new THREE.BoxGeometry(1.42, 0.03, 0.08), gold, 0, 1.13, 0.3);
  // Tufted back cushion: more buttons in a diamond pattern, and gold piping round it.
  for (const [x, y] of [[-0.45, 1.25], [0.45, 1.25], [-0.2, 1.38], [0.2, 1.38], [-0.45, 1.62], [0, 1.62], [0.45, 1.62]]) noInk(dk(new THREE.SphereGeometry(0.035, 6, 5), gold, x, y, 0.93 - (y - 1.45) * 0.25));
  dk(new THREE.TorusGeometry(0.62, 0.025, 5, 24, Math.PI), gold, 0, 1.47, 1.03, -0.25);
  // Plaid lap blanket folded over the seat, hanging down the front.
  const blanket = new THREE.PlaneGeometry(1.25, 0.75, 10, 6);
  { const P = blanket.attributes.position; for (let i = 0; i < P.count; i++) { const yy = P.getY(i), xx = P.getX(i), u = (yy + 0.375) / 0.75; // fold over the seat edge
    P.setXYZ(i, xx, u > 0.55 ? 0 : -(0.55 - u) * 0.75 + Math.sin(xx * 9) * 0.02, u > 0.55 ? -(u - 0.55) * 0.75 : Math.sin(xx * 7 + u * 4) * 0.025); }
    blanket.computeVertexNormals(); }
  dk(blanket, plaid, 0.15, 1.22, 0.32, 0, 0, 0.04);
  // Dashboard: a curved board with a gold star badge, a brass rail for the reins, and a cluster of sleigh bells.
  dk(wobbly(new THREE.BoxGeometry(1.42, 0.5, 0.08, 4, 2, 1), 0.015, 51), redPaint, 0, 1.1, -1.02, -0.2);
  dk(new THREE.BoxGeometry(1.46, 0.04, 0.12), gold, 0, 1.36, -1.06, -0.2);
  const star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? 0.07 : 0.16; i ? star.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : star.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  dk(new THREE.ExtrudeGeometry(star, { depth: 0.03, bevelEnabled: false }), gold, 0, 1.12, -0.97, -0.2);
  for (const sx of [-1, 1]) {
    dk(new THREE.CylinderGeometry(0.025, 0.025, 0.3, 6), gold, sx * 0.5, 1.3, -0.92, 1.2); // rein hook
    for (let k = 0; k < 3; k++) dk(new THREE.SphereGeometry(0.06, 10, 8), gold, sx * (0.32 + k * 0.08), 1.02 - k * 0.05, -0.95);
    // Reins: from the dash out over the front to the team.
  }
  // Holly sprig on the dash.
  const holly = mat(0x1f6b2c, { roughness: 0.6 }), berry = mat(0xd01818, { roughness: 0.3 });
  for (let k = 0; k < 3; k++) dk(new THREE.SphereGeometry(0.08, 6, 4).scale(1.6, 0.25, 0.8), holly, -0.55 + k * 0.08, 1.4, -1.07, 0, k - 1, 0.2 * (k - 1));
  for (let k = 0; k < 3; k++) noInk(dk(new THREE.SphereGeometry(0.03, 6, 5), berry, -0.5 + k * 0.035, 1.43, -1.04));
  // Back deck: planks and a low gold rail so the sack can't slide off.
  for (let i = 0; i < 5; i++) dk(new THREE.BoxGeometry(0.3, 0.025, 0.8), planks, -0.6 + i * 0.3, 1.1, 1.85);
  for (const sx of [-1, 1]) { dk(new THREE.CylinderGeometry(0.025, 0.025, 0.8, 6), gold, sx * 0.76, 1.3, 1.85, Math.PI / 2); for (const z of [1.5, 2.2]) dk(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 6), gold, sx * 0.76, 1.2, z); }
  // Merge the cockpit into one mesh per material.
  {
    deco.updateMatrixWorld(true);
    const byMat = new Map();
    deco.traverse((o) => { if (!o.isMesh) return; const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      const key = o.material.uuid + (o.userData.outline ? 'n' : '');
      if (!byMat.has(key)) byMat.set(key, { m: o.material, n: !!o.userData.outline, list: [] }); byMat.get(key).list.push(g); });
    for (const { m, n, list } of byMat.values()) { const o = add(mergeGeometries(list), m, 0, 0, 0, sleigh); if (n) noInk(o); }
  }
  // Second carriage lantern on the other side, matching the first.
  { const l2 = lantern.clone(); l2.position.x = -0.75; sleigh.add(l2); }

  // ---- Open sack of presents on the back deck: the presents sit down inside it, poking out of the open mouth. ----
  const sackMat = mat(0xffffff, { map: strokeTex('#9c7a4d', ['#8a6a40', '#ad8b5c', '#7e5f38'], 700, 10, 2), roughness: 1, side: THREE.DoubleSide });
  const sackG = new THREE.Group(); sackG.position.set(0, 1.78, 1.85); sackG.rotation.set(0.04, 0.25, 0.03); sleigh.add(sackG);
  const OPEN = 0.8, SR = 0.72, SZ = 0.66, mouthY = Math.cos(OPEN) * SR * 0.95, mouthR = Math.sin(OPEN) * SR;
  const sack = add(wobbly(new THREE.SphereGeometry(SR, 18, 12, 0, Math.PI * 2, OPEN, Math.PI - OPEN), 0.06, 11), sackMat, 0, 0, 0, sackG);
  sack.scale.set(1, 0.95, SZ);
  const lip = add(wobbly(new THREE.CylinderGeometry(mouthR + 0.1, mouthR, 0.16, 18, 1, true), 0.04, 13), sackMat, 0, mouthY + 0.06, 0, sackG); // the top folded back
  lip.scale.set(1, 1, SZ);
  const rim = add(new THREE.TorusGeometry(mouthR + 0.1, 0.035, 6, 20).rotateX(Math.PI / 2), mat(0x7a5a34, { roughness: 1 }), 0, mouthY + 0.14, 0, sackG);
  rim.scale.set(1, 1, SZ);
  const inside = noInk(add(new THREE.CircleGeometry(mouthR * 0.98, 18).rotateX(-Math.PI / 2), mat(0x2e2014, { roughness: 1 }), 0, mouthY - 0.12, 0, sackG));
  inside.scale.set(1, 1, SZ);
  // The untied drawstring and its red tie hang over the front of the sack.
  const tie = new THREE.CatmullRomCurve3([V(0.25, mouthY + 0.12, -0.28), V(0.33, mouthY - 0.05, -0.38), V(0.3, mouthY - 0.3, -0.42), V(0.36, mouthY - 0.45, -0.38)]);
  add(new THREE.TubeGeometry(tie, 12, 0.02, 5), mat(0xc62828), 0, 0, 0, sackG);
  const gift = (x, y, z, c, r, ry, w = 0.32, h = 0.3, d = 0.3) => {
    const gp = new THREE.Group(); gp.position.set(x, y, z); gp.rotation.set(0, ry, r); sackG.add(gp);
    add(new THREE.BoxGeometry(w, h, d), mat(c), 0, 0, 0, gp);
    noInk(add(new THREE.BoxGeometry(w + 0.02, h + 0.01, 0.06), gold, 0, 0, 0, gp));
    noInk(add(new THREE.BoxGeometry(0.06, h + 0.01, d + 0.02), gold, 0, 0, 0, gp));
    for (const s of [-1, 1]) noInk(add(new THREE.TorusGeometry(0.06, 0.02, 6, 10), gold, s * 0.06, h / 2 + 0.04, 0, gp, 0, 0, s * 0.6));
  };
  // Bottoms well down inside the sack, tops just above the mouth.
  gift(-0.2, mouthY - 0.02, 0.02, 0x2e7d32, 0.18, 0.4);
  gift(0.22, mouthY + 0.0, -0.02, 0x1e63c4, -0.15, -0.3, 0.3, 0.34, 0.28);
  gift(0.0, mouthY + 0.08, 0.06, 0x8e24aa, 0.05, 0.9, 0.22, 0.46, 0.22);

  // ================= Santa =================
  const keep = new Set(); const K = (o) => { keep.add(o); return o; }; // only Santa's outer silhouette gets ink
  const santa = new THREE.Group();
  santa.position.set(0, 0.85, 0.45);
  sleigh.add(santa);
  const head = dressSanta({ mat, red, white, gold, black, skin, cheek, noseMat, eyeWhite, add, limb, noInk, K, V }, santa);
  // Legs sitting forward, with black boots resting on the dashboard.
  const seatedFrom = santa.children.length;
  for (const s of [-1, 1]) {
    const hip = V(s * 0.24, 0.18, -0.15), knee = V(s * 0.26, 0.32, -0.62), ankle = V(s * 0.27, 0.2, -1.05);
    K(limb(hip, knee, 0.2, 0.17, red, santa));
    K(limb(knee, ankle, 0.16, 0.13, red, santa, false));
    add(new THREE.TorusGeometry(0.15, 0.06, 6, 14), white, ankle.x, ankle.y + 0.02, ankle.z + 0.02, santa, 0.2);
    const boot = K(add(wobbly(new THREE.CapsuleGeometry(0.14, 0.2, 4, 10), 0.03, s), black, ankle.x, ankle.y - 0.02, ankle.z - 0.12, santa, Math.PI / 2 - 0.2));
    boot.scale.set(1, 1.1, 0.9);
    add(new THREE.BoxGeometry(0.28, 0.05, 0.45), leather, ankle.x, ankle.y - 0.17, ankle.z - 0.14, santa, -0.2); // sole
  }
  const seatedLegs = santa.children.slice(seatedFrom);
  // Arms reaching forward to hold the reins, with fur cuffs and black mittens.
  const hands = [];
  for (const s of [-1, 1]) {
    const shoulder = V(s * 0.46, 0.85, 0.02), elbow = V(s * 0.6, 0.5, -0.32), wrist = V(s * 0.3, 0.55, -0.72);
    add(new THREE.SphereGeometry(0.17, 12, 8), red, shoulder.x, shoulder.y, shoulder.z, santa);
    K(limb(shoulder, elbow, 0.16, 0.14, red, santa));
    K(limb(elbow, wrist, 0.14, 0.12, red, santa, false));
    const cuff = add(new THREE.TorusGeometry(0.12, 0.055, 6, 14), white, wrist.x, wrist.y, wrist.z, santa);
    cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3().subVectors(wrist, elbow).normalize());
    const hand = new THREE.Group();
    hand.position.copy(wrist).add(new THREE.Vector3().subVectors(wrist, elbow).normalize().multiplyScalar(0.12));
    santa.add(hand);
    K(add(new THREE.SphereGeometry(0.12, 12, 8), black, 0, 0, 0, hand)).scale.set(1, 0.85, 1.15);
    add(new THREE.CapsuleGeometry(0.045, 0.08, 4, 6), black, -s * 0.09, 0.06, -0.02, hand, 0, 0, s * 0.6); // thumb
    hands.push(hand);
  }
  santa.traverse((o) => { if (o.isMesh && !keep.has(o)) noInk(o); });
  // Standing legs for walking from the sleigh to the house (hidden while he sits).
  const standLegs = new THREE.Group(); standLegs.visible = false; santa.add(standLegs);
  const walkLegs = [-1, 1].map((s) => {
    const hip = new THREE.Group(); hip.position.set(s * 0.25, 0.12, 0); standLegs.add(hip);
    add(wobbly(new THREE.CylinderGeometry(0.17, 0.15, 0.62, 12), 0.02, s), red, 0, -0.31, 0, hip);
    add(new THREE.TorusGeometry(0.15, 0.06, 6, 14), white, 0, -0.6, 0, hip, Math.PI / 2);
    add(wobbly(new THREE.CapsuleGeometry(0.15, 0.22, 4, 10), 0.03, s + 2), black, 0, -0.74, -0.08, hip, Math.PI / 2).scale.set(1, 1.1, 0.85);
    add(new THREE.BoxGeometry(0.3, 0.05, 0.5), leather, 0, -0.86, -0.08, hip);
    return hip;
  });

  // ================= Reindeer =================
  // Two pairs, then Rudolph alone at the very front.
  const spots = [[-0.75, -3.6], [0.75, -3.6], [-0.75, -6.4], [0.75, -6.4], [0, -9.2]];
  const deer = [];
  spots.forEach(([x, z], i) => {
    const rudolph = i === 4;
    // Each reindeer is a little different: coat shade, size, blanket and collar colour, antlers, ears, markings.
    const T = [
      { tint: 0xffffff, size: 1.0, blanket: 0xb3202a, collar: 0x8a1c1c, ant: 1.0, droop: 0, tail: 1.0, blaze: false, spots: false, muzzle: 0xc9a27a },
      { tint: 0xc8a88a, size: 0.94, blanket: 0x1f6f3a, collar: 0x1b4f2a, ant: 0.8, droop: 0.6, tail: 1.3, blaze: true, spots: false, muzzle: 0xe0c29c },
      { tint: 0x9c7a62, size: 1.07, blanket: 0x1d4f9c, collar: 0x15346a, ant: 1.25, droop: 0, tail: 0.8, blaze: false, spots: true, muzzle: 0xb38b63 },
      { tint: 0xe6d2bc, size: 0.98, blanket: 0x7b2d8e, collar: 0x8a1c1c, ant: 0.95, droop: -0.4, tail: 1.1, blaze: true, spots: true, muzzle: 0xd6b48c },
      { tint: 0xd9b08c, size: 0.9, blanket: 0xb3202a, collar: 0xc6a020, ant: 0.7, droop: 0.3, tail: 1.2, blaze: false, spots: false, muzzle: 0xe8caa4 },
    ][i];
    const coat = mat(T.tint, { map: deerTex, roughness: 0.95 }), muzzle = mat(T.muzzle, { roughness: 0.95 });
    const r = () => Math.random() - 0.5;
    const d = new THREE.Group();
    d.position.set(x, 1.0, z);
    d.scale.setScalar(T.size);
    d.rotation.y = r() * 0.08;
    root.add(d);
    // Body with a pale belly and a red saddle blanket under the harness.
    add(wobbly(new THREE.CapsuleGeometry(0.38, 1.05, 6, 14), 0.04, i), coat, 0, 0, 0, d, Math.PI / 2);
    add(new THREE.CapsuleGeometry(0.31, 0.85, 6, 12), muzzle, 0, -0.1, 0, d, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.4, 0.4, 0.4, 16, 1, true, -Math.PI / 2 - 1.1, 2.2), mat(T.blanket, { side: THREE.DoubleSide }), 0, 0.02, -0.05, d, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.405, 0.405, 0.09, 16), leather, 0, 0, -0.32, d, Math.PI / 2); // belly band
    noInk(add(new THREE.BoxGeometry(0.1, 0.1, 0.04), gold, 0.4, 0, -0.32, d, 0, Math.PI / 2));
    // Neck: a smooth tapered tube from the chest up to the head.
    const neckG = new THREE.Group(); d.add(neckG);
    limb(V(0, 0.1, -0.6), V(0, 0.7, -1.0), 0.26, 0.16, coat, neckG, false);
    add(new THREE.SphereGeometry(0.17, 10, 8), muzzle, 0, 0.3, -0.85, neckG).scale.set(0.9, 1.4, 0.8); // pale throat
    // Collar with jingle bells.
    add(new THREE.TorusGeometry(0.24, 0.05, 8, 16), mat(T.collar), 0, 0.25, -0.73, d, Math.PI / 2 - 0.6);
    for (const a of [-0.8, -0.3, 0.3, 0.8, 0]) {
      noInk(add(new THREE.SphereGeometry(0.055, 8, 6), gold, Math.sin(a) * 0.27, 0.12 - Math.cos(a) * 0.05, -0.85 - Math.cos(a) * 0.08, d));
    }
    // Head.
    const headD = new THREE.Group();
    headD.position.set(0, 0.78, -1.08);
    headD.rotation.z = r() * 0.15; // head tilted a bit
    d.add(headD);
    add(wobbly(new THREE.SphereGeometry(0.21, 14, 10), 0.03, i + 4), coat, 0, 0, 0, headD).scale.set(0.95, 1, 1.1);
    add(new THREE.CapsuleGeometry(0.13, 0.2, 6, 10), muzzle, 0, -0.07, -0.22, headD, Math.PI / 2 + 0.25);
    add(new THREE.TorusGeometry(0.135, 0.025, 6, 14), leather, 0, -0.07, -0.2, headD, 0.25); // bridle noseband
    const nose = rudolph
      ? add(new THREE.SphereGeometry(0.1, 12, 10), mat(0xff2020, { emissive: 0xff0000, emissiveIntensity: 1.3 }), 0, -0.02, -0.4, headD)
      : add(new THREE.SphereGeometry(0.065, 10, 8), black, 0, -0.03, -0.37, headD);
    if (rudolph) { const glow = new PointLight(0xff3030, 3, 6); nose.add(glow); }
    for (const s of [-1, 1]) {
      noInk(add(new THREE.SphereGeometry(0.055, 10, 8), eyeWhite, s * 0.13, 0.07, -0.12, headD));
      noInk(add(new THREE.SphereGeometry(0.032, 8, 6), black, s * 0.15, 0.07, -0.15, headD));
      const ear = add(new THREE.SphereGeometry(0.09, 10, 8), coat, s * 0.2, 0.12, 0.05, headD, 0, 0, -s * (0.9 + (s > 0 ? T.droop : 0) + r() * 0.2));
      ear.scale.set(0.45, 1.2, 0.3);
      // Branching antlers.
      const ant = new THREE.Group();
      ant.position.set(s * 0.1, 0.17, 0.04);
      ant.rotation.set(-0.2, 0, -s * 0.35);
      ant.scale.setScalar(T.ant * (1 + r() * 0.15)); // slightly uneven antlers
      ant.rotation.z += r() * 0.15;
      headD.add(ant);
      limb(V(0, 0, 0), V(0, 0.3, 0.05), 0.04, 0.035, antlerMat, ant);
      limb(V(0, 0.3, 0.05), V(s * 0.12, 0.55, 0.12), 0.035, 0.025, antlerMat, ant);
      limb(V(0, 0.15, 0.02), V(s * 0.12, 0.28, -0.1), 0.03, 0.02, antlerMat, ant);
      limb(V(0, 0.3, 0.05), V(-s * 0.06, 0.5, -0.05), 0.03, 0.02, antlerMat, ant);
      limb(V(s * 0.06, 0.42, 0.08), V(s * 0.22, 0.5, 0.02), 0.025, 0.018, antlerMat, ant);
    }
    if (T.spots) for (let k = 0; k < 6; k++) {
      const a = (k % 2 ? 1 : -1) * (0.35 + Math.random() * 0.5), zz = -0.4 + k * 0.17;
      noInk(add(new THREE.SphereGeometry(0.05 + Math.random() * 0.02, 8, 6), mat(0xf0e2cc), Math.sin(a) * 0.37, Math.cos(a) * 0.37, zz, d)).scale.set(1, 0.4, 1);
    }
    // Legs with a knee joint and dark hooves.
    const legs = [];
    for (const [lx, lz] of [[-0.2, -0.45], [0.2, -0.45], [-0.2, 0.5], [0.2, 0.5]]) {
      const leg = new THREE.Group();
      leg.position.set(lx, -0.2, lz);
      d.add(leg);
      limb(V(0, 0.05, 0), V(0, -0.38, 0), 0.11, 0.065, coat, leg);
      const knee = new THREE.Group(); knee.position.y = -0.38; leg.add(knee);
      limb(V(0, 0, 0), V(0, -0.36, 0), 0.06, 0.05, coat, knee, false);
      add(new THREE.CylinderGeometry(0.06, 0.075, 0.09, 8), hoof, 0, -0.4, -0.01, knee);
      legs.push({ leg, knee });
    }
    // Short perky tail: brown on top, white underneath.
    const tail = new THREE.Group();
    tail.position.set(0, 0.2, 0.85);
    tail.scale.setScalar(T.tail);
    d.add(tail);
    add(new THREE.ConeGeometry(0.1, 0.28, 8), coat, 0, 0.12, 0.04, tail, -0.6);
    add(new THREE.SphereGeometry(0.08, 8, 6), white, 0, 0.05, 0.08, tail).scale.set(1, 1.3, 0.7);
    // Pivot the neck (and the head on it) at the chest, so it can be held upright when they stand on their hind legs.
    d.updateMatrixWorld(true);
    const neckBase = V(0, 0.1, -0.6);
    for (const c of neckG.children) c.position.sub(neckBase);
    neckG.position.copy(neckBase); neckG.updateMatrixWorld(true);
    neckG.attach(headD);
    deer.push({ d, legs, tail, neck: neckG, head: headD, tilt: headD.rotation.z, phase: i * 1.3 + Math.random() * 0.5 });
  });

  // Wooden shaft from the front of the sleigh up the middle of the team, with crossbars at each pair.
  const shaftStart = V(0, 0.45, 4 - 1.75), shaftEnd = V(0, 0.72, -9.2 + 0.95);
  limb(shaftStart, shaftEnd, 0.06, 0.05, wood, root, false);
  const bars = [-3.6 + 0.95, -6.4 + 0.95, -9.2 + 0.95];
  for (const bz of bars) {
    const y = shaftStart.y + (shaftEnd.y - shaftStart.y) * ((bz - shaftStart.z) / (shaftEnd.z - shaftStart.z));
    add(new THREE.CylinderGeometry(0.045, 0.045, 1.9, 8), wood, 0, y, bz, root, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.06, 8, 6), gold, s * 0.95, y, bz, root);
  }

  outlineHeld(root, 0.03);
  const seat = new THREE.Group(); santa.add(seat); // his legs as he sits, hidden and shown together
  for (const o of seatedLegs) seat.attach(o);
  seatedLegs.splice(0, Infinity, seat);
  for (const part of [seat, head, ...hands, ...walkLegs]) bake(part);
  bake(santa, [head, seat, standLegs, ...hands]);
  bake(sleigh, [santa]);

  // Leather straps that follow the moving reindeer: traces to the crossbars, reins back to Santa's hands.
  const strapGeo = new THREE.CylinderGeometry(0.025, 0.025, 1, 6);
  const strapMat = mat(0x3a2416, { roughness: 0.6 });
  const straps = [];
  const strap = (getA, getB) => { const m = new THREE.Mesh(strapGeo, strapMat); root.add(m); straps.push({ m, getA, getB }); };
  const tmp = new THREE.Vector3();
  const inRoot = (obj, x, y, z) => () => root.worldToLocal(obj.localToWorld(tmp.set(x, y, z)).clone());
  const barY = (bz) => shaftStart.y + (shaftEnd.y - shaftStart.y) * ((bz - shaftStart.z) / (shaftEnd.z - shaftStart.z));
  deer.forEach((r, i) => {
    const [x, z] = spots[i];
    const bz = z + 0.95;
    for (const s of [-1, 1]) {
      const end = V(x + s * 0.4, barY(bz), bz);
      strap(inRoot(r.d, s * 0.4, 0, -0.32), () => end); // traces from the belly band to the crossbar
    }
  });
  // Reins: hands -> first pair -> second pair -> Rudolph.
  const reinsFrom = straps.length;
  const bridle = (i, s) => inRoot(deer[i].head, s * 0.14, -0.07, -0.2);
  hands.forEach((h, k) => {
    const s = k === 0 ? -1 : 1, near = k === 0 ? 0 : 1, mid = k === 0 ? 2 : 3;
    strap(inRoot(h, 0, 0, 0), bridle(near, s));
    strap(bridle(near, s), bridle(mid, s));
    strap(bridle(mid, s), bridle(4, s));
  });
  // With nobody holding them, the reins run from the dash hooks out to the first pair (then on as before).
  const dashFrom = straps.length;
  for (const s of [-1, 1]) {
    strap(inRoot(sleigh, s * 0.5, 1.3, -0.92), bridle(s < 0 ? 0 : 1, s));
    strap(bridle(s < 0 ? 0 : 1, s), bridle(s < 0 ? 2 : 3, s));
    strap(bridle(s < 0 ? 2 : 3, s), bridle(4, s));
  }
  const yAxis = new THREE.Vector3(0, 1, 0), dirV = new THREE.Vector3();
  function updateStraps() {
    if (brk?.active) { for (const { m } of straps) m.visible = false; return; } // unhitched: the reindeer are off on their break
    root.updateMatrixWorld(true);
    const out = santa.parent !== sleigh || !santa.visible;
    for (const [i, { m, getA, getB }] of straps.entries()) {
      m.visible = true;
      if (i >= dashFrom) { m.visible = out; if (!out) continue; }
      else if (i >= reinsFrom) { m.visible = !out; if (out) continue; }
      const a = getA(), b = getB();
      dirV.subVectors(b, a);
      const len = dirV.length();
      m.position.copy(a).addScaledVector(dirV, 0.5);
      m.quaternion.setFromUnitVectors(yAxis, dirV.divideScalar(len || 1));
      m.scale.set(1, len, 1);
    }
  }

  // --- Dawn landing: wherever he is, he flies over to the castle backyard's landing pad, comes slowly down
  // (beeping like a truck backing up), climbs out and walks in through the backyard door. At dusk he takes off again. ---
  const DAWN = 5.5, DUSK = 18.5; // sets off a little before dawn, flying at his usual speed
  const cRy = Math.atan2(-CASTLE_POS.x, -CASTLE_POS.z), cc = Math.cos(cRy), cs = Math.sin(cRy);
  const baseY = (heightAt ? heightAt(CASTLE_POS.x, CASTLE_POS.z) : 0) - 0.2;
  const L = (lx, ly, lz) => V(CASTLE_POS.x + lx * cc + lz * cs, baseY + ly, CASTLE_POS.z - lx * cs + lz * cc);
  const pad = L(0, 0.42, -31), D = L(-1, 0, 0).sub(L(0, 0, 0)).normalize(); // sleigh parks facing the castle's local -x
  const landYaw = Math.atan2(-D.x, -D.z);
  const landPos = pad.clone().addScaledVector(D, -2.1); // centres the whole team over the pad
  const CRUISE = 16; // above the fences and houses, well below the castle towers (he goes round the castle, not over it)
  const hover = landPos.clone(); hover.y = baseY + CRUISE; // straight above the pad, then down
  const FLY_V = SPEED * PATH_R;
  let arc = [], arcLen = 1, travelled = 0;
  var brk = null;
  brk = createReindeerBreak(deer, root);
  // A still copy of the whole team for the title screen's live background (no reins: they're laid out every frame).
  // Copied by hand (sharing geometry and materials): a deep clone would also copy each part's userData, which can't always be copied.
  const copyOf = (o) => {
    if (o.geometry === strapGeo) return null;
    const c = o.isMesh ? new THREE.Mesh(o.geometry, o.material) : new THREE.Group();
    c.position.copy(o.position); c.quaternion.copy(o.quaternion); c.scale.copy(o.scale);
    c.visible = o === standLegs ? false : o.visible; c.renderOrder = o.renderOrder; c.frustumCulled = o.frustumCulled;
    for (const k of o.children) { const kc = copyOf(k); if (kc) c.add(kc); }
    return c;
  };
  const menuCopy = copyOf(root);
  menuCopy.position.set(0, 0, 0); menuCopy.rotation.set(0, 0, 0);
  menuCopy.userData = { anyZone: true, noMap: true };
  const yardLocal = (x, z) => { root.updateMatrixWorld(true); return root.worldToLocal(L(x, 0, z)); };
  const seatW = landPos.clone().addScaledVector(D, -4.45);
  const toCastle = L(0, 0, 1).sub(L(0, 0, 0)).normalize();
  const walkA = seatW.clone().addScaledVector(toCastle, 1.4), walkB = L(0, 0, -21.9);
  walkA.y = walkB.y = 0;
  const groundAt = (x, z) => Math.max(pad.y - 0.4, heightAt ? heightAt(x, z) : 0);

  let angle = Number.isFinite(saved?.angle) ? saved.angle : 0;
  let t = 0, mode = saved?.mode === 'parked' ? 'parked' : 'fly', mt = 0, prevH = null, beepT = 0, doorT = 0, doorWasOpen = false;
  let yaw = 0, descYaw = 0, from = new THREE.Vector3();
  // Centre of his flying circle: after a takeoff it starts right above the pad and slowly drifts back to the middle.
  const centre = new THREE.Vector3(Number.isFinite(saved?.cx) ? saved.cx : 0, 0, Number.isFinite(saved?.cz) ? saved.cz : 0);
  let flyRamp = 1;
  // Santa's two-note "wheet-wheeoo" whistle to call the reindeer back.
  const whistle = (vol) => {
    const a = audioCtx(); if (!a || vol <= 0.01) return;
    const t0 = a.currentTime, out = output(a);
    for (const [s, f0, f1, f2, d] of [[0, 1500, 2600, 2500, 0.28], [0.38, 1700, 2700, 1600, 0.6]]) {
      const o = a.createOscillator(), g = a.createGain(), vib = a.createOscillator(), vg = a.createGain();
      o.type = 'sine'; vib.frequency.value = 7; vg.gain.value = 25; vib.connect(vg).connect(o.frequency);
      o.frequency.setValueAtTime(f0, t0 + s); o.frequency.exponentialRampToValueAtTime(f1, t0 + s + d * 0.35); o.frequency.exponentialRampToValueAtTime(f2, t0 + s + d);
      g.gain.setValueAtTime(0, t0 + s); g.gain.linearRampToValueAtTime(0.12 * vol, t0 + s + 0.03);
      g.gain.setValueAtTime(0.12 * vol, t0 + s + d - 0.06); g.gain.linearRampToValueAtTime(0, t0 + s + d);
      o.connect(g).connect(out); o.start(t0 + s); vib.start(t0 + s); o.stop(t0 + s + d + 0.02); vib.stop(t0 + s + d + 0.02);
    }
  };
  const seatPos = new THREE.Vector3();
  const pos = new THREE.Vector3(), prevPos = new THREE.Vector3();
  const collisionLocal = new THREE.Vector3();
  const ease = (k) => k * k * (3 - 2 * k);
  const ss = (a, b, x) => ease(Math.min(1, Math.max(0, (x - a) / (b - a))));
  const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  const sit = () => {
    sleigh.add(santa); santa.position.set(0, 0.85, 0.45); santa.rotation.set(0, 0, 0); santa.visible = true;
    for (const o of seatedLegs) o.visible = true; standLegs.visible = false;
  };
  const crossed = (h, at) => { if (prevH === null) return false; const d = (h - prevH + 24) % 24, to = (at - prevH + 24) % 24; return to > 0 && to <= d; };
  // One reversing-alarm beep: a steady, piercing ~1.1 kHz tone, half a second long.
  // Left/right pan for a sound coming from the sleigh, from where the player is looking.
  let earPos = null, earYaw = null;
  const output = (a) => {
    if (!a.createStereoPanner || !earPos || !Number.isFinite(earYaw)) return a.destination;
    const dx = root.position.x - earPos.x, dz = root.position.z - earPos.z, d = Math.hypot(dx, dz) || 1;
    const p = a.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, (dx * Math.cos(earYaw) - dz * Math.sin(earYaw)) / d)) * 0.85;
    p.connect(a.destination); return p;
  };
  const beep = (vol) => {
    const a = audioCtx(); if (!a || vol <= 0.01) return;
    const t0 = a.currentTime, g = a.createGain(), f = a.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 3000;
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.04 * vol, t0 + 0.01);
    g.gain.setValueAtTime(0.04 * vol, t0 + 0.47); g.gain.linearRampToValueAtTime(0, t0 + 0.5);
    const o = a.createOscillator(); o.type = 'triangle'; o.frequency.value = 1100;
    const o2 = a.createOscillator(); o2.type = 'square'; o2.frequency.value = 1100; const g2 = a.createGain(); g2.gain.value = 0.25;
    o.connect(f); o2.connect(g2).connect(f); f.connect(g).connect(output(a));
    o.start(t0); o2.start(t0); o.stop(t0 + 0.52); o2.stop(t0 + 0.52);
  };
  const park = () => {
    sit(); santa.visible = false;
    root.position.copy(landPos); root.rotation.set(0, landYaw, 0); yaw = landYaw;
  };
  if (mode === 'parked') { park(); brk.start(yardLocal, true); }
  // The player's own sled ride (after Santa is beaten): 'player' while riding, 'left' once they climb out.
  let rideV = 0, rideVy = 0, rideTurn = 0, rideS = 0, still = false;
  if (saved?.mode === 'left' && Array.isArray(saved.ride) && saved.ride.length === 4 && saved.ride.every(Number.isFinite)) {
    park(); mode = 'left';
    root.position.set(saved.ride[0], saved.ride[1], saved.ride[2]); yaw = saved.ride[3]; root.rotation.set(0, yaw, 0);
  }
  const probe = new THREE.Vector3();
  let floorAt = null, rideScale = 1; // set by the game: the floor out in the living room, and how fast the sled goes out there
  const rideFloor = (x, z) => { const f = floorAt?.(x, z); return Number.isFinite(f) ? f + 0.15 : (heightAt ? heightAt(x, z) : 0) + 0.15; };
  // His two fixed routes between the circle and the pad, round the sides of the castle (castle local x is about -9..9).
  // He parks facing local -x, so he leaves off that side and comes in round the other (+x) side.
  const circlePoint = (a, out = new THREE.Vector3()) => out.set(Math.cos(a) * PATH_R, PATH_Y + Math.sin(a * 3) * 3, Math.sin(a) * PATH_R);
  const tangent = (a) => V(-Math.sin(a), 0, Math.cos(a));
  const H = CRUISE;
  // The circle angle whose heading best lines up with going to (or coming from) point p.
  const bestAngle = (p, leaving) => {
    let best = 0, bestDot = -2;
    for (let i = 0; i < 360; i++) {
      const a = i / 360 * Math.PI * 2, c = circlePoint(a), d = leaving ? p.clone().sub(c) : c.clone().sub(p);
      d.y = 0; const dot = tangent(a).dot(d.normalize()) - c.distanceTo(p) * 0.004;
      if (dot > bestDot) { bestDot = dot; best = a; }
    }
    return best;
  };
  const sideOut = L(-26, H, -2), sideIn = L(26, H, -2);
  const DEPART_A = bestAngle(sideOut, false), JOIN_A = bestAngle(sideIn, true);
  const lift = landPos.clone(); lift.y = baseY + H;
  const departCurve = new THREE.CatmullRomCurve3([
    lift, L(-10, H, -31), L(-21, H, -29), L(-27, H, -20), L(-28, H, -9), sideOut,
    circlePoint(DEPART_A).addScaledVector(tangent(DEPART_A), -12), circlePoint(DEPART_A),
  ], false, 'centripetal');
  const approachCurve = new THREE.CatmullRomCurve3([
    circlePoint(JOIN_A), circlePoint(JOIN_A).addScaledVector(tangent(JOIN_A), 12),
    sideIn, L(28, H, -9), L(27, H, -20), L(21, H, -29), L(12, H, -31), hover,
  ], false, 'centripetal');
  let route = departCurve, retired = false;
  function startApproach() { mode = 'circleIn'; } // keeps circling until he reaches the join point
  function beginApproach() {
    // Off the circle at the join point, round the far side of the castle and up to above the pad.
    mode = 'approach'; mt = 0; angle = JOIN_A; yaw = Math.PI - JOIN_A;
    route = approachCurve; arcLen = route.getLength(); travelled = 0;
  }
  function startLeave() {
    if (retired) return;
    if (mode === 'parked') {
      // Out of the house: the backyard door opens and he walks back to the sleigh.
      scene.add(santa); santa.visible = true; santa.rotation.set(0, 0, 0);
      for (const o of seatedLegs) o.visible = false; standLegs.visible = true;
      doorWasOpen = yardDoor.open; if (!yardDoor.open) yardDoor.open = true; doorT = 0;
      mode = 'leave'; mt = 0;
    } else { sit(); santa.visible = true; mode = 'hop'; mt = 0.6; } // still beside the sleigh: straight back in
  }
  const parkNow = () => { park(); if (!brk.active) brk.start(yardLocal, true); mode = 'parked'; mt = 0; doorT = 0; yardDoor.open = false; };

  return {
    menuCopy,
    get mode() { return mode; },
    // The Santa seen inside the castle is this Santa after he has left the
    // sleigh. Keep his ride parked and the reindeer on their break while he is
    // home, regardless of what the outdoor clock was doing when the player
    // entered.
    // Santa has been beaten: he never comes back out. His sleigh stays parked for the player.
    retire(on) {
      if (retired === !!on) return;
      retired = !!on;
      if (retired && mode !== 'left' && mode !== 'player') { if (mode !== 'parked') parkNow(); santa.visible = false; }
    },
    get retired() { return retired; },
    stayHome() {
      if (mode === 'left' || mode === 'player') return; // the player's sled stays where they left it
      if (mode !== 'parked' || !brk.active) parkNow();
    },
    // The parked sleigh is solid.  Resolve in its moving local space so the same
    // collider follows it through landing, parking and takeoff without becoming
    // an invisible obstacle while it is overhead.
    pushOut(p, r, feet = 0) {
      if (root.position.y - feet > 2.2) return;
      brk.pushOut(p, r, feet);
      collisionLocal.copy(p);
      root.worldToLocal(collisionLocal);
      const x0 = -1.0 - r, x1 = 1.0 + r;
      const z0 = sleigh.position.z - 2.25 - r, z1 = sleigh.position.z + 3.0 + r;
      const ex = Math.min(collisionLocal.x - x0, x1 - collisionLocal.x);
      const ez = Math.min(collisionLocal.z - z0, z1 - collisionLocal.z);
      if (ex <= 0 || ez <= 0) return;
      if (ex < ez) collisionLocal.x = collisionLocal.x - x0 < x1 - collisionLocal.x ? x0 : x1;
      else collisionLocal.z = collisionLocal.z - z0 < z1 - collisionLocal.z ? z0 : z1;
      root.localToWorld(collisionLocal);
      p.x = collisionLocal.x;
      p.z = collisionLocal.z;
    },
    nearRudolph: (p, yaw) => brk.nearRudolph(p, yaw),
    // Can the player climb into the sleigh? Only once the team is back in harness (after the whistle).
    canBoard(p, whistled) {
      if (mode === 'left') { root.updateMatrixWorld(true); seatPos.set(0, 0.85, 0.45); sleigh.localToWorld(seatPos); return Math.hypot(p.x - seatPos.x, p.z - seatPos.z) < 3.6; }
      if (mode !== 'parked' || !whistled || (brk.active && !brk.allBack)) return false;
      root.updateMatrixWorld(true); seatPos.set(0, 0.85, 0.45); sleigh.localToWorld(seatPos);
      return Math.hypot(p.x - seatPos.x, p.z - seatPos.z) < 3.6;
    },
    board() {
      if (mode !== 'left') { brk.reset(); park(); }
      santa.visible = false; mode = 'player'; still = false; rideV = rideVy = rideTurn = rideS = 0; yaw = root.rotation.y;
    },
    resetRide() { if (mode === 'left' || mode === 'player') parkNow(); },
    // Santa is beaten and nobody is in the sleigh: it waits on its pad in the backyard
    // (with the team already in harness if the player has whistled).
    homeSled(whistled) {
      if (mode !== 'left') return;
      if (whistled) { park(); brk.reset(); mode = 'parked'; mt = 0; doorT = 0; yardDoor.open = false; }
      else parkNow();
    },
    get riding() { return mode === 'player'; },
    // The player's snowman sits on the sleigh bench (a little higher than Santa, so he shows over the sides).
    seatRider(obj) { sleigh.add(obj); obj.position.set(0, 0.95, 0.5); obj.rotation.set(0, Math.PI, 0); },
    seatWorld(out) { root.updateMatrixWorld(true); out.set(0, 0.95, 0.5); return sleigh.localToWorld(out); },
    get altitude() { return root.position.y - rideFloor(root.position.x, root.position.z); },
    // Put the sleigh (and its rider) this high above the floor under it, level.
    liftTo(h) { root.position.y = rideFloor(root.position.x, root.position.z) + h; root.rotation.set(0, yaw, 0); root.updateMatrixWorld(true); },
    get yaw() { return yaw; },
    setRideWorld(floor, scale) { floorAt = floor; rideScale = scale; },
    // Knocked back off something it rammed.
    bump(back = 10) { rideV = -back; },
    // Stop dead: no drift, no galloping, the team stands still (the planting scene).
    halt() {
      still = true; rideV = rideVy = rideS = rideTurn = 0;
      root.position.y = rideFloor(root.position.x, root.position.z); root.rotation.set(0, yaw, 0); sleigh.rotation.z = 0; root.updateMatrixWorld(true);
    },
    // The empty sleigh takes off on its own and flies away (the ending).
    flyAway(dt, k) {
      still = false;
      rideV = Math.min(140, rideV + dt * 50); rideVy = Math.min(40, 6 + k * 30);
      root.position.x += -Math.sin(yaw) * rideV * dt; root.position.z += -Math.cos(yaw) * rideV * dt;
      root.position.y += rideVy * dt;
      root.rotation.set(-0.15, yaw, 0); root.updateMatrixWorld(true);
    },
    hideSled(on) { root.visible = !on; },
    // Close enough to the ground to climb out.
    get landed() { return root.position.y - rideFloor(root.position.x, root.position.z) < 0.6; },
    // Climb out: returns a spot on the ground beside the sleigh.
    // Fly it: f forward/back, r turn right/left, u up/down. bound(pos) keeps it inside the globe.
    // Returns the seat (eye) position in out.
    drive(dt, f, r, u, bound, out, solid, dash = 0) {
      still = false;
      const k = Math.min(1, dt * (1.6 + dash * 4));
      const air = root.position.y - rideFloor(root.position.x, root.position.z) > 0.3;
      rideV += ((f * (f > 0 ? 18 : 6) * (1 - dash) + 48 * dash) * rideScale - rideV) * k; // a dash shoots it forward
      rideS += (r * 10 * rideScale - rideS) * Math.min(1, dt * 3); // A/D also slide it sideways, so keys combine freely
      rideVy += (u * (u < 0 ? 26 : 7) * Math.sqrt(rideScale) - rideVy) * Math.min(1, dt * 3); // diving down is much quicker than climbing
      rideTurn += ((air || Math.abs(rideV) > 0.5 ? -r * 1.1 : 0) - rideTurn) * Math.min(1, dt * 4);
      yaw += rideTurn * dt;
      root.position.x += -Math.sin(yaw) * rideV * dt;
      root.position.z += -Math.cos(yaw) * rideV * dt;
      root.position.x += Math.cos(yaw) * rideS * dt;
      root.position.z += -Math.sin(yaw) * rideS * dt;
      root.position.y += rideVy * dt;
      bound(root.position);
      if (solid) {
        // Points along the sleigh and the team: each is pushed out of anything solid, and the whole sled moves with it.
        for (const lz of [6.5, 3, -1, -4.5, -8, -10]) {
          root.rotation.set(0, yaw, 0); root.updateMatrixWorld(true);
          probe.set(0, 0, lz); root.localToWorld(probe); probe.y = root.position.y;
          const bx = probe.x, bz = probe.z;
          solid(probe, 1.3, root.position.y);
          if (probe.x !== bx || probe.z !== bz) { root.position.x += probe.x - bx; root.position.z += probe.z - bz; rideV *= 0.9; }
        }
      }
      const floor = rideFloor(root.position.x, root.position.z);
      if (root.position.y < floor) { root.position.y = floor; rideVy = Math.max(0, rideVy); }
      root.rotation.set(0, yaw, rideTurn * 0.25); // banks into the turn
      root.rotateX(THREE.MathUtils.clamp(rideVy * 0.03 / Math.sqrt(rideScale), -0.2, 0.2));
      root.updateMatrixWorld(true);
      out.set(0, 0.85 + 0.75, 0.45); sleigh.localToWorld(out);
      return out;
    },
    faceRudolph: (p, dt) => brk.faceRudolph(p, dt),
    whistleReindeer() {
      // The player takes Santa's place after Jimbo leaves: one whistle calls
      // every reindeer off break and back into its flying formation.
      whistle(1);
      brk.recall();
    },
    hitReindeer(ray, maxT) {
      if (root.position.y - ray.origin.y > 2.2) return false;
      return brk.hit(ray, maxT);
    },
    // Make him do his dawn landing / dusk takeoff right away, whatever he was doing.
    dawn(h) {
      prevH = h;
      if (mode === 'fly' || mode === 'circleIn' || mode === 'takeoff' || mode === 'depart') {
        if (mode !== 'fly' && mode !== 'circleIn' || angDiff(angle, JOIN_A) < 0 || angDiff(angle, JOIN_A) > 1.2) { angle = JOIN_A - 1.2; centre.set(0, 0, 0); flyRamp = 1; }
        mode = 'circleIn';
      }
      else if (mode === 'leave' || mode === 'hop' || mode === 'settle' || mode === 'gather') { brk.reset(); parkNow(); }
    },
    dusk(h) {
      prevH = h;
      if (mode === 'approach' || mode === 'descend') parkNow();
      else if (mode === 'circleIn') mode = 'fly';
      if (mode === 'parked' || mode === 'walk' || mode === 'unload' || mode === 'jumpOut') startLeave();
    },
    update(dt, hours, listener, hear = 1, listenerYaw = null) {
      earPos = listener; earYaw = listenerYaw;
      t += dt; mt += dt;
      if (retired && mode !== 'left' && mode !== 'player') { if (mode !== 'parked') parkNow(); santa.visible = false; }
      const h = Number.isFinite(hours) ? hours : null;
      if (h !== null) {
        if (mode === 'fly' && crossed(h, DAWN) && !retired) startApproach();
        else if ((mode === 'parked' || mode === 'walk' || mode === 'unload' || mode === 'jumpOut') && crossed(h, DUSK)) startLeave();
        prevH = h;
      }
      const vol = hear * Math.max(0, 1 - (listener ? listener.distanceTo(root.position) : 0) / 140);
      let gallop = !still && mode !== 'left' && (mode !== 'player' || root.position.y - rideFloor(root.position.x, root.position.z) > 0.3 || Math.abs(rideV) > 0.5);
      prevPos.copy(root.position);
      if (mode === 'fly' || mode === 'circleIn') {
        const before = angle;
        // Gently up to speed after a takeoff, and the circle's centre eases back to the middle of the world.
        flyRamp = Math.min(1, flyRamp + dt / 4);
        angle = (angle + SPEED * dt) % (Math.PI * 2);
        centre.multiplyScalar(Math.max(0, 1 - dt * 0.02));
        // Fly counter-clockwise in a wavy circle, bobbing up and down.
        const y = PATH_Y + Math.sin(angle * 3) * 3 + Math.sin(t * 2) * 0.4 * flyRamp;
        root.position.set(centre.x + Math.cos(angle) * PATH_R, y, centre.z + Math.sin(angle) * PATH_R);
        // Face along the circle (tangent), leaning into the turn.
        root.rotation.set(0, Math.PI - angle, 0.2 * flyRamp);
        root.rotateX(Math.cos(angle * 3) * 0.2 * flyRamp);
        if (mode === 'circleIn' && angDiff(before, JOIN_A) >= 0 && angDiff(angle, JOIN_A) < 0) beginApproach();
      } else if (mode === 'approach') {
        // Usual flying speed all the way, only easing off for the last few metres.
        travelled = Math.min(arcLen, travelled + FLY_V * Math.max(0.3, Math.min(1, (arcLen - travelled) / 10)) * dt);
        route.getPointAt(travelled / arcLen, pos); root.position.copy(pos);
        const v = pos.clone().sub(prevPos);
        if (v.lengthSq() > 1e-6) yaw += angDiff(yaw, Math.atan2(-v.x, -v.z)) * Math.min(1, dt * 2.5);
        root.rotation.set(0, yaw, 0);
        if (travelled >= arcLen) { mode = 'descend'; mt = 0; beepT = 0; descYaw = yaw; }
      } else if (mode === 'descend') {
        const T = 12, k = Math.min(1, mt / T); // straight down, slowly
        root.position.copy(hover); root.position.y = hover.y + (landPos.y - hover.y) * ease(k);
        yaw = descYaw + angDiff(descYaw, landYaw) * ease(Math.min(1, k / 0.8)); // a slow, steady turn into place on the way down
        root.rotation.set(0, yaw, 0);
        beepT -= dt;
        if (beepT <= 0 && k < 1) { beep(0.8 * vol ** 2.5); beepT = 1.0; } // dies away quickly with distance
        if (k >= 1) { root.position.copy(landPos); root.rotation.set(0, landYaw, 0); mode = 'unload'; mt = 0; }
      } else if (mode === 'unload' || mode === 'jumpOut' || mode === 'walk' || mode === 'parked') {
        gallop = false;
        if (mode === 'unload' && !brk.active && mt > 1.2) brk.start(yardLocal, false); // unhitch: off on their break
        if (mode === 'unload' && mt > 1.6) {
          // Stand up on the seat, ready to jump down beside the sleigh.
          root.updateMatrixWorld(true); seatPos.set(0, 0.85, 0.45); sleigh.localToWorld(seatPos);
          scene.add(santa); santa.position.copy(seatPos);
          for (const o of seatedLegs) o.visible = false; standLegs.visible = true;
          from.copy(seatPos); mode = 'jumpOut'; mt = 0;
        }
        if (mode === 'jumpOut') {
          // Crouch, hop up and over the side in an arc, land with a little squash, then straighten up.
          const face = Math.atan2(-(walkA.x - from.x), -(walkA.z - from.z));
          const landY = groundAt(walkA.x, walkA.z) + 0.78;
          const crouch = ss(0, 0.3, mt) - ss(0.3, 0.4, mt), air = ss(0.35, 1.05, mt), squash = ss(1.05, 1.15, mt) - ss(1.2, 1.5, mt);
          santa.position.lerpVectors(from, walkA, air);
          santa.position.y = from.y + (landY - from.y) * air + Math.sin(air * Math.PI) * 1.1 - (crouch + squash) * 0.18;
          santa.rotation.set(-0.15 * (crouch + squash) + (air > 0 && air < 1 ? 0.12 : 0), face, 0);
          walkLegs.forEach((l, i) => { l.rotation.x = air > 0 && air < 1 ? -0.7 * Math.sin(air * Math.PI) + (i ? 0.2 : -0.2) : -0.5 * (crouch + squash); });
          if (mt > 1.6) { santa.rotation.set(0, 0, 0); walkLegs.forEach((l) => { l.rotation.x = 0; }); mode = 'walk'; mt = 0; }
        }
        if (mode === 'walk') {
          const len = walkA.distanceTo(walkB), k = Math.min(1, mt * 1.3 / len);
          pos.lerpVectors(walkA, walkB, k);
          pos.y = groundAt(pos.x, pos.z) + 0.78 + Math.abs(Math.sin(mt * 5)) * 0.05;
          santa.position.copy(pos);
          const dir = walkB.clone().sub(walkA);
          santa.rotation.set(0, Math.atan2(-dir.x, -dir.z), Math.sin(mt * 5) * 0.05);
          walkLegs.forEach((l, i) => { l.rotation.x = Math.sin(mt * 5 + i * Math.PI) * 0.5; });
          if (len * (1 - k) < 2.5 && !doorT) { doorWasOpen = yardDoor.open; if (!yardDoor.open) yardDoor.open = true; doorT = 1; }
          if (k >= 1) { santa.visible = false; mode = 'parked'; mt = 0; if (doorT && !doorWasOpen) doorT = 2.2; else doorT = 0; }
        }
      } else if (mode === 'leave') {
        // Walk from the house door back to the sleigh.
        gallop = false;
        const len = walkA.distanceTo(walkB), k = Math.min(1, Math.max(0, mt - 0.6) * 1.3 / len);
        pos.lerpVectors(walkB, walkA, k);
        pos.y = groundAt(pos.x, pos.z) + 0.78 + (k > 0 && k < 1 ? Math.abs(Math.sin(mt * 5)) * 0.05 : 0);
        santa.position.copy(pos);
        const dir = walkA.clone().sub(walkB);
        santa.rotation.set(0, Math.atan2(-dir.x, -dir.z), k < 1 ? Math.sin(mt * 5) * 0.05 : 0);
        walkLegs.forEach((l, i) => { l.rotation.x = k < 1 ? Math.sin(mt * 5 + i * Math.PI) * 0.5 : 0; });
        if (k > 0.4 && !doorWasOpen && yardDoor.open) yardDoor.open = false; // shut behind him
        if (k >= 1) { mode = 'hop'; mt = 0; from.copy(pos); }
      } else if (mode === 'hop') {
        // A little jump up into the seat, then the whistle.
        gallop = false;
        const k = Math.min(1, mt / 0.6);
        if (k < 1) {
          root.updateMatrixWorld(true); seatPos.set(0, 0.85, 0.45); sleigh.localToWorld(seatPos);
          santa.position.lerpVectors(from, seatPos, k); santa.position.y += Math.sin(k * Math.PI) * 1.0;
          walkLegs.forEach((l) => { l.rotation.x = -0.6 * Math.sin(k * Math.PI); });
        } else {
          sit(); mode = 'settle'; mt = 0;
        }
      } else if (mode === 'settle') {
        // Settles into the seat for a moment, then whistles for the team.
        gallop = false;
        if (mt > 1.4) { whistle(vol); brk.recall(); mode = 'gather'; mt = 0; }
      } else if (mode === 'gather') {
        // The reindeer trot back into harness; once they're all in place (or after a while) the team sets off.
        gallop = false;
        if (!brk.active || brk.allBack || mt > 25) {
          brk.reset(); park(); santa.visible = true;
          mode = 'takeoff'; mt = 0; from.copy(root.position); yaw = landYaw;

        }
      } else if (mode === 'takeoff') {
        // Slowly straight up off the pad, still facing the way he parked, to cruising height.
        const T = 9, k = Math.min(1, mt / T);
        root.position.set(from.x, from.y + (lift.y - from.y) * ease(k), from.z);
        root.rotation.set(0, landYaw, 0); yaw = landYaw;
        if (k >= 1) { route = departCurve; arcLen = route.getLength(); travelled = 0; mode = 'depart'; mt = 0; }
      } else if (mode === 'depart') {
        // Forward the way the team faces, round the side of the castle, and onto his circle.
        travelled = Math.min(arcLen, travelled + FLY_V * Math.min(1, 0.25 + mt / 4) * dt);
        route.getPointAt(travelled / arcLen, pos); root.position.copy(pos);
        const v = pos.clone().sub(prevPos);
        if (v.lengthSq() > 1e-6) yaw += angDiff(yaw, Math.atan2(-v.x, -v.z)) * Math.min(1, dt * 3);
        root.rotation.set(0, yaw, 0);
        if (travelled >= arcLen) { centre.set(0, 0, 0); angle = DEPART_A; mode = 'fly'; flyRamp = 0; }
      }
      // Close the backyard door again a moment after he's gone in.
      if (doorT > 1 && mode === 'parked') { doorT -= dt; if (doorT <= 1) { yardDoor.open = false; doorT = 0; } }
      // Reindeer: galloping in the air, standing about once parked, or off on their break in the yard.
      if (brk.active) brk.update(dt);
      else for (const r of deer) {
        const k = t * 8 + r.phase;
        r.d.rotation.z = 0;
        if (gallop) {
          r.d.position.y = 1.0 + Math.sin(k) * 0.12;
          r.legs.forEach(({ leg, knee }, j) => {
            const p = k + (j < 2 ? 0 : Math.PI);
            leg.rotation.x = Math.sin(p) * 0.6;
            knee.rotation.x = j < 2 ? -Math.max(0, Math.cos(p)) * 0.9 : Math.max(0, Math.cos(p)) * 0.9;
          });
          r.head.rotation.x = Math.sin(k + 0.5) * 0.08;
        } else if (still) { // standing stock-still (the planting scene)
          r.d.position.y = 0.98;
          r.legs.forEach(({ leg, knee }) => { leg.rotation.x = knee.rotation.x = 0; });
          r.head.rotation.x = 0.1;
        } else {
          r.d.position.y = 0.98;
          r.legs.forEach(({ leg, knee }) => { leg.rotation.x *= 0.9; knee.rotation.x *= 0.9; });
          r.head.rotation.x = 0.25 + Math.sin(t * 0.8 + r.phase) * 0.15; // nibbling at the snow
        }
        r.tail.rotation.x = still ? 0 : Math.sin(t * 12 + r.phase) * 0.3;
      }
      brk.updateHitJolts(dt);
      sleigh.rotation.z = gallop ? Math.sin(t * 1.7) * 0.05 : 0;
      head.rotation.y = still ? 0 : Math.sin(t * 0.7) * 0.25;
      updateStraps();
    },
    save: () => (mode === 'player' || mode === 'left' ? { angle, cx: centre.x, cz: centre.z, mode: 'left', ride: [root.position.x, root.position.y, root.position.z, yaw] } : { angle, cx: centre.x, cz: centre.z, mode: ['fly', 'circleIn', 'takeoff', 'depart', 'leave', 'hop', 'settle', 'gather'].includes(mode) ? 'fly' : 'parked' }),
  };
}
