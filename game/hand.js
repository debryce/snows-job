import * as THREE from 'three';
import { setUpScene } from './gfx.js';
import { makePad } from './gnomepad.js';
import { buildHeldItems, stringCoil } from './helditems.js';
import { isFlask, flaskRadius } from './weaponmodels.js';
import { gumdropGeo, gumdropMat, gumdropRadius } from './gumdrop.js';
import { firstPersonMitt } from './clothes.js';
import { mittOnHandle, mittOnRound, mittOnBag, mittOnPad, mittOnStick, mittOnKey } from './mittgrip.js';
import { THROWN } from './weapons.js';
import { createGunLoader } from './gunloader.js';
import { makeWorkshopKey } from './workshopkey.js';

const BAG = 'Bag of Candy';

// A first-person snowman hand (a stick branch with twig fingers), drawn in its own pass so it never clips into walls.
export function createHand() {
  const scene = new THREE.Scene();
  setUpScene(scene).on = false; // always in view
  const camera = new THREE.PerspectiveCamera(60, 1, 0.01, 10);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a70, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-1, 2, 1.5);
  scene.add(sun);

  const skin = new THREE.MeshStandardMaterial({ color: 0x6b4428, roughness: 1 });
  const hand = new THREE.Group();
  const bareHand = [];

  // Palm: a slightly rounded slab. Fingers point along -z, back of hand faces +y.
  const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.05, 4, 8), skin);
  palm.scale.set(1.1, 0.9, 1);
  palm.rotation.x = Math.PI / 2;
  hand.add(palm);
  bareHand.push(palm);

  // Three fingers (four with the thumb), each with two bent segments.
  const lengths = [0.056, 0.074, 0.06];
  const curl = []; // [object, open angle, fist angle]
  lengths.forEach((len, i) => {
    const base = new THREE.Group();
    base.position.set(-0.018 + i * 0.018, 0, -0.045);
    base.rotation.set(-0.25 - i * 0.05, (1 - i) * 0.4, 0);
    curl.push([base, base.rotation.x, -1.5]);
    const seg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0066, len * 0.55, 3, 6), skin);
    seg1.rotation.x = Math.PI / 2;
    seg1.position.z = -len * 0.3;
    base.add(seg1);
    const joint = new THREE.Group();
    joint.position.z = -len * 0.6;
    joint.rotation.set(-0.35, (i - 0.7) * 0.4, 0);
    curl.push([joint, joint.rotation.x, -1.7]);
    const seg2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0052, len * 0.45, 3, 6), skin);
    seg2.rotation.x = Math.PI / 2;
    seg2.position.z = -len * 0.25;
    joint.add(seg2);
    base.add(joint);
    hand.add(base);
    bareHand.push(base);
  });

  // Thumb on the left side of the right hand.
  const thumb = new THREE.Group();
  thumb.position.set(-0.016, 0, -0.01);
  thumb.rotation.set(-0.2, 0.7, 0.3);
  const t1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.022, 3, 6), skin);
  t1.rotation.x = Math.PI / 2;
  t1.position.z = -0.014;
  thumb.add(t1);
  // Second thumb joint, bending down like a normal thumb.
  const tJoint = new THREE.Group();
  tJoint.position.z = -0.03;
  tJoint.rotation.x = -0.6;
  thumb.add(tJoint);
  const t2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0048, 0.016, 3, 6), skin);
  t2.rotation.x = Math.PI / 2;
  t2.position.z = -0.011;
  tJoint.add(t2);
  hand.add(thumb);
  bareHand.push(thumb);

  // The branch arm going off the bottom of the screen, a little crooked.
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.015, 0.9, 7), skin);
  wrist.rotation.x = Math.PI / 2;
  wrist.position.z = 0.43; // overlaps into the palm so it reads as one branch
  hand.add(wrist);

  // A carrot gripped across the fist: orange root out the little-finger side, leafy top by the thumb.
  const carrot = new THREE.Group();
  const leaves = []; // hidden for Jebediah's carrot (it's his nose, so no green top)
  {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#f07a24'; g.fillRect(0, 0, 64, 128);
    g.strokeStyle = '#c4581a'; g.lineWidth = 3;
    for (let i = 0; i < 9; i++) { const y = 10 + i * 13; g.beginPath(); g.moveTo((i * 23) % 40, y); g.lineTo((i * 23) % 40 + 18, y + 2); g.stroke(); }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const root = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.12, 10, 3), new THREE.MeshStandardMaterial({ color: 0xffffff, map, roughness: 0.75 }));
    root.rotation.z = -Math.PI / 2; // tip toward +x
    root.scale.set(0.8, 1, 0.8); // slim enough for the curled fingers to close around it
    root.position.x = 0.04;
    carrot.add(root);
    const leafM = new THREE.MeshStandardMaterial({ color: 0x4f9a3c, roughness: 0.85 });
    const up = new THREE.Vector3(0, 1, 0), base = new THREE.Vector3(-0.02, 0, 0);
    const dirs = [new THREE.Vector3(-1, 0.5, 0), new THREE.Vector3(-1, -0.18, 0.55), new THREE.Vector3(-1, 0.08, -0.58)];
    for (let l = 0; l < 3; l++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.045, 4), leafM);
      const d = dirs[l].normalize();
      leaf.quaternion.setFromUnitVectors(up, d);
      leaf.position.copy(base).addScaledVector(d, 0.0225);
      carrot.add(leaf); leaves.push(leaf);
    }
  }
  // Sits low inside the curled fingers, under the palm, so the fingers wrap around it.
  // Centred in the loop the fingers make (wrap 0.6), under the palm, with the thumb across the front.
  carrot.position.set(0, -0.038, -0.054);
  carrot.rotation.set(0, 0, 0.06);
  carrot.visible = false;
  hand.add(carrot);
  // A crooked stick arm (from a melted snowman) gripped in the fist, with a couple of twigs.
  const stick = new THREE.Group();
  {
    const bark = new THREE.MeshStandardMaterial({ color: 0x5a3820, roughness: 1, flatShading: true });
    const seg = (len, r0, r1, x, y, z, rz, ry = 0) => {
      const g = new THREE.CylinderGeometry(r1, r0, len, 6, 3);
      const pa = g.attributes.position;
      for (let i = 0; i < pa.count; i++) pa.setX(i, pa.getX(i) + Math.sin(pa.getY(i) * 40 + x * 9) * 0.0012); // a little wobble
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, bark);
      m.position.set(x, y, z); m.rotation.set(0, ry, rz);
      stick.add(m);
    };
    seg(0.13, 0.0075, 0.0065, 0.055, 0.004, 0, -Math.PI / 2 - 0.08);
    seg(0.11, 0.0065, 0.0045, 0.165, 0.016, 0.002, -Math.PI / 2 + 0.15);
    seg(0.05, 0.0075, 0.006, -0.03, -0.002, 0, -Math.PI / 2 + 0.1);
    seg(0.04, 0.0028, 0.0012, 0.14, 0.03, -0.004, -0.6, 0.3);
    seg(0.03, 0.0024, 0.001, 0.2, 0.004, 0.008, -2.3, -0.4);
  }
  stick.position.set(0.0, -0.031, -0.036);
  stick.rotation.set(0.15, -0.35, 0.55);
  stick.visible = false;
  hand.add(stick);
  // A loose coil of pulling string held in the palm, with its free end hanging
  // below the fist so it is unmistakable in first person.
  const string = stringCoil();
  string.position.set(0.01, -0.04, -0.075);
  string.rotation.set(-0.1, 0.15, -0.18);
  string.visible = false;
  hand.add(string);
  // The candy-cane Workshop Key: striped shaft through the fist, red bow with a green gem by the thumb, teeth out the other side.
  const wkey = makeWorkshopKey();
  wkey.position.set(0.002, -0.031, -0.036);
  wkey.rotation.set(0, -0.12, 0.08);
  wkey.visible = false;
  hand.add(wkey);
  // A claw hammer held upright in the fist like a real one: handle down through the grip, steel head on top
  // with a round striking face forward and the curved split claw at the back.
  const hammer = new THREE.Group();
  {
    const wood = new THREE.MeshStandardMaterial({ color: 0xa8662f, roughness: 0.8 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x2d2a2a, roughness: 0.95 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x8c969d, metalness: 0.7, roughness: 0.3 });
    const inkM = new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.BackSide });
    const put = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, ink = 1.12) => {
      const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); hammer.add(me);
      if (ink) { const o = new THREE.Mesh(geo, inkM); o.scale.setScalar(ink); me.add(o); }
      return me;
    };
    put(new THREE.CylinderGeometry(0.0075, 0.009, 0.2, 10), wood, 0, 0.08, 0);
    put(new THREE.CylinderGeometry(0.0105, 0.0105, 0.085, 10), rubber, 0, -0.005, 0); // grip
    put(new THREE.BoxGeometry(0.026, 0.034, 0.024), steel, 0, 0.19, 0); // eye block round the handle top
    put(new THREE.CylinderGeometry(0.012, 0.011, 0.045, 12), steel, 0, 0.19, -0.034, Math.PI / 2, 0, 0); // neck to the face
    put(new THREE.CylinderGeometry(0.0145, 0.0145, 0.01, 14), steel, 0, 0.19, -0.059, Math.PI / 2, 0, 0); // striking face
    // Two curved claw tines sweeping back and down.
    for (const sx of [-1, 1]) {
      const tine = new THREE.TorusGeometry(0.045, 0.0055, 6, 12, 1.1);
      put(tine, steel, sx * 0.0055, 0.15, 0, 0, -Math.PI / 2, 0, 1.15);
    }
  }
  // Through the fist across the palm (hand-local x); the hand itself is turned thumb-up while holding it.
  hammer.position.set(-0.008, -0.031, -0.036);
  hammer.rotation.set(0, 0, Math.PI / 2); // handle straight up through the fist, face forward
  hammer.visible = false;
  hand.add(hammer);
  // A bright steel sword held forward from the fist.
  const sword = new THREE.Group();
  {
    // A sharp longsword: diamond-section blade with a bright ground edge and a dark fuller groove down each face,
    // a curved gold crossguard with a ruby, a leather-wrapped grip and a round gold pommel.
    const steel = new THREE.MeshStandardMaterial({ color: 0xd8e2ea, metalness: 0.9, roughness: 0.16, flatShading: true });
    const edge = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.6, roughness: 0.08, flatShading: true });
    const fullerM = new THREE.MeshStandardMaterial({ color: 0x6f7a84, metalness: 0.9, roughness: 0.3 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9a62a, metalness: 0.75, roughness: 0.25 });
    const leather = new THREE.MeshStandardMaterial({ color: 0x4a2814, roughness: 0.9 });
    const wrap = new THREE.MeshStandardMaterial({ color: 0x2a160b, roughness: 0.85 });
    const ruby = new THREE.MeshStandardMaterial({ color: 0xd0102a, metalness: 0.2, roughness: 0.1, emissive: 0x3a0008, flatShading: true });
    const put = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
      const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); me.scale.set(sx, sy, sz); sword.add(me); return me;
    };
    // Blade: 4-sided (diamond) section, so the edges come to a real line, tapering to a needle point.
    put(new THREE.CylinderGeometry(0.0115, 0.0145, 0.33, 4), steel, 0, 0.19, 0, 0, 0, 0, 1, 1, 0.3);
    // The tip: one long, clean obelisk point.
    put(new THREE.ConeGeometry(0.0115, 0.13, 4), steel, 0, 0.42, 0, 0, 0, 0, 1, 1, 0.3);
    // Polished cutting edges along both sides.
    for (const sx of [-1, 1]) {
      put(new THREE.BoxGeometry(0.0022, 0.33, 0.0016), edge, sx * 0.0128, 0.19, 0, 0, 0, sx * -0.0045);
      put(new THREE.BoxGeometry(0.0018, 0.13, 0.0012), edge, sx * 0.0058, 0.415, 0, 0, 0, sx * 0.088);
    }
    // Fuller groove down the middle of each face.
    for (const sz of [-1, 1]) put(new THREE.BoxGeometry(0.0035, 0.24, 0.001), fullerM, 0, 0.15, sz * 0.0021);
    // Ricasso block above the guard.
    put(new THREE.BoxGeometry(0.03, 0.02, 0.008), steel, 0, 0.03, 0);
    // Crossguard: a gold bar with quillons curving up toward the blade, and a ruby in the middle.
    put(new THREE.BoxGeometry(0.1, 0.014, 0.018), gold, 0, 0.015, 0);
    put(new THREE.BoxGeometry(0.03, 0.026, 0.022), gold, 0, 0.015, 0);
    for (const sx of [-1, 1]) {
      put(new THREE.ConeGeometry(0.008, 0.035, 8), gold, sx * 0.062, 0.025, 0, 0, 0, sx * -0.9);
      put(new THREE.SphereGeometry(0.0075, 10, 8), gold, sx * 0.075, 0.036, 0);
      put(new THREE.OctahedronGeometry(0.0075), ruby, 0, 0.015, sx * 0.012, 0, 0, 0, 1, 1.2, 0.5);
    }
    // Grip: leather with a spiral of cord wraps.
    put(new THREE.CylinderGeometry(0.0105, 0.012, 0.1, 10), leather, 0, -0.045, 0);
    for (let k = 0; k < 6; k++) put(new THREE.TorusGeometry(0.0115, 0.0022, 5, 12), wrap, 0, -0.088 + k * 0.016, 0, Math.PI / 2 + 0.25, 0, 0);
    // Pommel: a gold ball and collar with a ruby set in it.
    put(new THREE.CylinderGeometry(0.012, 0.009, 0.01, 10), gold, 0, -0.1, 0);
    put(new THREE.SphereGeometry(0.016, 14, 10), gold, 0, -0.118, 0);
    for (const sz of [-1, 1]) put(new THREE.OctahedronGeometry(0.0065), ruby, 0, -0.118, sz * 0.014, 0, 0, 0, 1, 1, 0.5);
  }
  // Grip through the fist across the palm, guard at the thumb, blade up once the hand turns thumb-up.
  sword.position.set(-0.045, -0.031, -0.036);
  sword.rotation.set(0, 0, Math.PI / 2); // blade straight up out of the thumb side of the fist
  sword.visible = false;
  hand.add(sword);
  // Weapons get their own closed fist: fingers wrapped right round the handle, thumb over the top, and the forearm
  // running back toward the shoulder. Grip space: handle along +y through the origin, -z forward, +x right.
  const grip = new THREE.Group();
  const bareWeaponHand = [];
  let weaponArm = null; // where the forearm starts and which way it runs, for the mitts' cuffs
  const GRIP_Q = (() => {
    const r = (x, y, z, a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x, y, z).normalize(), a);
    return r(0, 1, 0, 0.3).multiply(r(0, 0, 1, 0.2)).multiply(r(1, 0, 0, -0.3)); // top tipped a little away and inward
  })();
  // The edible cane is tall even though it is not a weapon, so keep its resting pose nearly vertical and
  // tucked against the right edge instead of letting the general sword pose lean it across the view.
  const CANE_GRIP_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.06, 0.1, -0.035));
  {
    // A curled finger (or the thumb): a partial ring round the handle, from angle `start` for `arc` radians
    // (0 = right, pi/2 = front, pi = left, 3pi/2 = back).
    const ring = (radius, tube, arc, start, y) => {
      const holder = new THREE.Group(); holder.position.y = y; holder.rotation.y = start;
      const m = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 14, arc), skin);
      m.rotation.x = -Math.PI / 2; holder.add(m); grip.add(holder);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(tube, 8, 6), skin);
      tip.position.set(Math.cos(arc) * radius, Math.sin(arc) * radius, 0); m.add(tip);
      const end = new THREE.Mesh(new THREE.SphereGeometry(tube, 8, 6), skin); end.position.set(radius, 0, 0); m.add(end);
      bareWeaponHand.push(m, tip, end);
      return holder;
    };
    // Three fingers wrapped round the handle, about the same thickness as the open hand's fingers.
    [[0.022, 0.0072], [0, 0.0078], [-0.022, 0.007]].forEach(([y, t], k) => {
      ring(0.0128 + t, t, 4.1 - k * 0.1, -0.15, y);
      const knuckle = new THREE.Mesh(new THREE.SphereGeometry(t * 1.1, 8, 6), skin); // knuckles across the front-right
      knuckle.position.set(Math.cos(0.75) * (0.0128 + t), y, -Math.sin(0.75) * (0.0128 + t)); grip.add(knuckle);
      bareWeaponHand.push(knuckle);
    });
    // Back of the hand / palm, on the right of the handle, the same size as the open hand's palm.
    const palmBlock = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), skin);
    palmBlock.scale.set(0.012, 0.034, 0.017); palmBlock.position.set(0.02, 0, 0.008); grip.add(palmBlock);
    bareWeaponHand.push(palmBlock);
    // Thumb: wraps the opposite way to the fingers, round the back of the handle from the palm, just above them.
    ring(0.0186, 0.0058, 1.4, Math.PI + 0.1, 0.031);
    // Wrist and forearm, angled back toward the shoulder. Keep this narrow like the normal twig arm;
    // its close first-person perspective otherwise makes it look much thicker than the ordinary held-item arm.
    const dir = new THREE.Vector3(0.25, -0.8, 0.55).normalize().applyQuaternion(GRIP_Q.clone().invert());
    const start = new THREE.Vector3(0.02, -0.006, 0.008);
    weaponArm = [start.toArray(), dir];
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.012, 0.8, 9), skin);
    arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    arm.position.copy(start).addScaledVector(dir, 0.41);
    grip.add(arm);
    const wristBall = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), skin);
    wristBall.position.copy(start).addScaledVector(dir, 0.015); grip.add(wristBall);
  }
  const loader = createGunLoader(skin); // the other hand, reloading whichever gun is held
  grip.add(loader.group);
  grip.visible = false;
  scene.add(grip);
  // The sword and hammer sit in that fist, handle straight up through it.
  sword.position.set(0, 0.045, 0); sword.rotation.set(0, 0, 0); grip.add(sword);
  sword.scale.setScalar(0.78);
  hammer.position.set(0, 0.005, 0); hammer.rotation.set(0, 0, 0); grip.add(hammer);
  // The candy cane is held in the same fist as the sword: straight stick up through it, hook curling over at the top.
  const cane = new THREE.Group();
  {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#fff8ee'; g.fillRect(0, 0, 64, 128);
    // One tile of a spiral: each stripe shifts a whole tile over one turn, so it meets itself all the way round.
    const stripe = (x, w, color) => {
      g.fillStyle = color;
      for (const o of [-128, -64, 0, 64]) { g.beginPath(); g.moveTo(x + o, 0); g.lineTo(x + w + o, 0); g.lineTo(x + w + o + 64, 128); g.lineTo(x + o + 64, 128); g.fill(); }
    };
    stripe(6, 28, '#cf2430'); stripe(10, 4, '#ec5a62'); stripe(46, 5, '#e0525a');
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(9, 1); map.anisotropy = 4;
    const candy = new THREE.MeshStandardMaterial({ map, roughness: 0.25 });
    const endM = new THREE.MeshStandardMaterial({ color: 0xfff8ee, roughness: 0.25 });
    const inkM = new THREE.MeshBasicMaterial({ color: 0x1a1a1a, side: THREE.BackSide });
    const R = 0.042, TOP = 0.165, T = 0.0115, pts = [];
    for (let i = 0; i <= 8; i++) pts.push(new THREE.Vector3(Math.sin(i * 1.9) * 0.0008, -0.08 + (TOP + 0.08) * i / 8, 0)); // slightly wobbly
    for (let i = 1; i <= 10; i++) { const a = i / 10 * Math.PI * 1.06; pts.push(new THREE.Vector3(-R + Math.cos(a) * R, TOP + Math.sin(a) * R, 0)); }
    const curve = new THREE.CatmullRomCurve3(pts);
    const put = (geo, m) => { const me = new THREE.Mesh(geo, m); me.userData.noInk = true; cane.add(me); };
    for (const [r, m, e] of [[T, candy, endM], [T + 0.002, inkM, inkM]]) { // the cane, then an even ink outline round the whole bend
      put(new THREE.TubeGeometry(curve, 72, r, 14), m);
      for (const p of [pts[0], pts[pts.length - 1]]) put(new THREE.SphereGeometry(r, 14, 10).translate(p.x, p.y, p.z), e);
    }
  }
  cane.visible = false;
  grip.add(cane);
  const wornMitts = new Map();
  let wornMitt = null;
  // The gamer gnome's controller, held in one hand by its right handle: thumb on the stick, index finger up at
  // the trigger, the other fingers wrapped underneath with their tips showing between the handles.
  const padGrip = new THREE.Group();
  const barePadHand = [];
  let padArm = null;
  padGrip.rotation.order = 'ZXY';
  padGrip.rotation.set(1, 0, 0.12);
  padGrip.scale.setScalar(0.92);
  {
    padGrip.add(makePad());
    const inkM = new THREE.MeshBasicMaterial({ color: 0x1a1a1a, side: THREE.BackSide });
    const part = (geo) => { // each with an outline pushed out along its normals
      const me = new THREE.Mesh(geo, skin), g = geo.clone(), p = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * 0.0016, p.getY(i) + n.getY(i) * 0.0016, p.getZ(i) + n.getZ(i) * 0.0016);
      const o = new THREE.Mesh(g, inkM);
      me.userData.noInk = o.userData.noInk = true;
      padGrip.add(me, o);
      barePadHand.push(me, o);
    };
    const finger = (t, ...pts) => {
      const v = pts.map((p) => new THREE.Vector3(...p));
      part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v), 24, t, 8));
      for (const p of [v[0], v[v.length - 1]]) part(new THREE.SphereGeometry(t, 10, 8).translate(p.x, p.y, p.z));
    };
    [[0.037, 0.0545], [0.054, 0.063]].forEach(([z, x], i) => finger(0.0066 - i * 0.0004,
      [0.1, 0.004, z], [0.09, -0.003, z], [x + 0.012, -0.002, z - 0.001], [x + 0.001, 0.008, z - 0.002], [x, 0.018, z - 0.002]));
    finger(0.0056, [0.102, 0.008, 0.032], [0.103, 0.01, 0], [0.093, 0.014, -0.032], [0.07, 0.017, -0.048]); // index
    finger(0.0064, [0.1, 0.016, 0.044], [0.095, 0.035, 0.036], [0.075, 0.046, 0.025], [0.052, 0.052, 0.015], [0.032, 0.0575, 0.008]); // thumb
    part(new THREE.SphereGeometry(1, 16, 12).scale(0.014, 0.018, 0.027).translate(0.099, 0.009, 0.046)); // palm
    const d = new THREE.Vector3(0.42, -0.62, 0.6).normalize().applyQuaternion(padGrip.quaternion.clone().invert()); // branch arm
    padArm = d;
    part(new THREE.CylinderGeometry(0.0145, 0.012, 0.8, 10).translate(0, 0.4, 0)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)).translate(0.1, 0.006, 0.055));
  }
  padGrip.visible = false;
  scene.add(padGrip);
  // The golden gumdrop gets its own grip: it stands upright in the hand, palm against its right side, fingers
  // wrapped round the far side with the tips showing on the left, and the thumb across the front.
  // Potions are held the same way, so `radiusAt` says how wide the thing in the hand is at each height.
  const gumGrip = new THREE.Group();
  const bareHugHands = [];
  const hugs = []; // { group, radiusAt, mitts: Map } for each thing held this way, so a mitt fits round each one
  const dressHugs = () => {
    for (const h of hugs) {
      if (wornMitt && !h.mitts.has(wornMitt)) { const m = h.flat ? mittOnBag(wornMitt, h.flat) : mittOnRound(wornMitt, h.radiusAt); h.mitts.set(wornMitt, m); h.group.add(m); }
      for (const [name, m] of h.mitts) m.visible = name === wornMitt;
    }
  };
  // `flat` ({ w, d }: half its width and depth) is for a bag, held by its right edge instead of all the way round.
  const hugGrip = (gumGrip, radiusAt, thing = null, flat = null) => {
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const inkM = new THREE.MeshBasicMaterial({ color: 0x1a1a1a, side: THREE.BackSide });
    // Each part carries an outline pushed out along its normals, which follows curved fingers evenly.
    const part = (geo, m) => {
      const me = new THREE.Mesh(geo, m), g = geo.clone(), p = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * 0.0016, p.getY(i) + n.getY(i) * 0.0016, p.getZ(i) + n.getZ(i) * 0.0016);
      const o = new THREE.Mesh(g, inkM);
      me.userData.noInk = o.userData.noInk = true;
      gumGrip.add(me, o);
      if (m === skin) {
        me.visible = o.visible = !wornMitt;
        bareHugHands.push(me, o);
      }
    };
    if (thing) part(...thing);
    // A finger hugging the gumdrop from angle a0 to a1 (0 = right, pi/2 = far side, pi = left, -pi/2 = near side).
    const finger = (a0, a1, y0, y1, t) => {
      const pts = [];
      for (let i = 0; i <= 10; i++) {
        const k = i / 10, a = a0 + (a1 - a0) * k, y = y0 + (y1 - y0) * k;
        const out = t * 0.8 + Math.sin(k * 9) * 0.0006, r = radiusAt(y) + out; // slightly knobbly twigs
        pts.push(V(Math.cos(a) * r, y, -Math.sin(a) * (flat ? flat.d + out : r)));
      }
      part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, t, 8), skin);
      for (const p of [pts[0], pts[10]]) part(new THREE.SphereGeometry(t, 10, 8).translate(p.x, p.y, p.z), skin);
    };
    finger(-0.1, flat ? 1.8 : 3.75, 0.013, 0.011, 0.0064);
    finger(-0.03, flat ? 1.95 : 3.9, 0.03, 0.031, 0.0068);
    finger(0.05, flat ? 1.75 : 3.65, 0.047, 0.051, 0.006);
    finger(-0.15, flat ? -1.25 : -1.6, 0.022, 0.036, 0.0066); // thumb
    part(new THREE.SphereGeometry(1, 16, 12).scale(0.013, 0.027, 0.021).translate(radiusAt(0.022) + 0.008, 0.022, 0.003), skin); // palm
    const a = V(radiusAt(0.022) + 0.01, 0.012, 0.006), d = V(0.42, -0.62, 0.6).normalize(); // wrist and branch arm
    part(new THREE.CylinderGeometry(0.0135, 0.0115, 0.8, 10).translate(0, 0.4, 0)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d)).translate(a.x, a.y, a.z), skin);
    hugs.push({ group: gumGrip, radiusAt, flat, mitts: new Map() });
    dressHugs();
  };
  const GUM = 0.088;
  hugGrip(gumGrip, (y) => gumdropRadius(y / GUM) * GUM, [gumdropGeo().scale(GUM, GUM, GUM), gumdropMat()]);
  gumGrip.position.set(0.13, -0.14, -0.36);
  gumGrip.rotation.set(0.12, 0, -0.1);
  gumGrip.visible = false;
  scene.add(gumGrip);
  // Wrapping paper gripped in the curled fingers (filled in by wrapping.js), turned to face the camera.
  const paper = new THREE.Group();
  paper.position.set(0.003, -0.03, -0.038);
  paper.visible = false;
  hand.add(paper);
  const heldItems = buildHeldItems(hand);
  const flaskGrip = new THREE.Group(); flaskGrip.visible = false; flaskGrip.scale.setScalar(1.1); scene.add(flaskGrip);
  for (const [name, g] of heldItems) if (isFlask(name)) {
    const fill = g.userData.fill;
    g.userData.fill = () => { if (!g.children.length) { fill(); hugGrip(g, flaskRadius(name)); } };
    flaskGrip.add(g); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0);
  }
  { // The bag of candy is held by its side, facing the player, with the thumb over its front.
    const g = heldItems.get(BAG), fill = g.userData.fill, size = { w: 0.052, d: 0.028 };
    g.userData.fill = () => {
      if (g.children.length) return;
      fill();
      const bag = g.children[0]; bag.position.y = 0.05; bag.children[0].rotation.set(0, 0, 0);
      hugGrip(g, () => size.w, null, size);
    };
    flaskGrip.add(g); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0);
  }
  // The snowball and the chocolate chip are held the same way as a potion, whichever mitts are on.
  for (const name of THROWN) if (name !== BAG) {
    const g = heldItems.get(name), fill = g.userData.fill;
    g.userData.fill = () => { if (!g.children.length) { fill(); hugGrip(g, standUp(g.children[0])); } };
    flaskGrip.add(g); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0);
  }
  // Drawn weapons use the same separate clenched weapon hand and swing pose as the sword.
  for (const g of heldItems.values()) if (g.userData.weapon) { grip.add(g); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); }
  const showHeld = (h) => {
    for (const [name, g] of heldItems) { g.visible = h === name; if (g.visible) g.userData.fill?.(); }
    paper.visible = h === 'paper';
    wkey.visible = h === 'wkey';
    hammer.visible = h === 'hammer';
    sword.visible = h === 'sword';
    cane.visible = h === 'cane';
    padGrip.visible = h === 'gamepad';
    carrot.visible = h === true || h === 'jeb';
    for (const l of leaves) l.visible = h !== 'jeb';
    stick.visible = h === 'stick';
    string.visible = h === 'string';
  };
  let holding = false, lastFist = 0;
  let kick = 0;
  let aimK = 0; // raising the ice sniper: 0 at the hip, 1 with its scope at the eye (and then out of sight)
  const aimQ = new THREE.Quaternion(), aimAt = new THREE.Vector3();
  let swW = 0, swS = 0; // weapon swing: wind-up and strike, 0..1 each (set by fist.js)
  const rot = (x, y, z, a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x, y, z).normalize(), a);
  const swingQ = new THREE.Quaternion();
  const SWORDS = new Set(['sword', 'Candy Cane Sword', 'Ice Blade']); // held further out to the right, clear of the view
  const SPEARS = new Set(['Carrot Staff']);
  const LEANERS = new Set(['Lollipop Staff', 'Ball and Chain']); // tall ones, leaned out to the right so they stay clear of the middle
  const SPEAR_Q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0).applyQuaternion(GRIP_Q), new THREE.Vector3(-0.2, 0.26, -0.94).normalize());
  let reloadP = 0; // 0..1 through the held gun's reload
  let lowered = 0; // 0..1, how far the hand has sunk while a weapon recharges
  let drinkK = 0, drinkT = 0; // drinking a potion: how far it is raised to the mouth, and for how many seconds
  let eatK = 0, eatP = 0; // eating: how far the hand is raised to the mouth, and how far through the bite
  // Swapping what's in hand: the hand dips off the bottom of the screen, changes, and comes back up.
  let swapT = 1, swapTo = false, lastNow = performance.now();
  const SWAP = 0.4;

  // Bottom right of the view, angled in and slightly tilted.
  hand.position.set(0.2, -0.17, -0.38);
  hand.rotation.set(0.35, 0.35, 0.5);
  scene.add(hand);
  paper.quaternion.copy(hand.quaternion).invert().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.25, 0.2, 0)));

  // The ordinary hand's mitt: open while empty, otherwise a closed fist round whatever is in it.
  const poseMitt = () => {
    wrist.position.z = 0.43;
    if (!wornMitt) return;
    const { open, stick: closed, key } = wornMitts.get(wornMitt);
    key.visible = holding === 'wkey';
    open.visible = !holding;
    closed.visible = !!holding && !key.visible;
    if (!open.visible) wrist.position.z = 0.5; // the bare arm ends inside the cuff instead of poking out of the closed glove
  };

  const thumbOpen = thumb.rotation.clone(), thumbPos = thumb.position.clone();
  const reachO = [0, 0, 0, 0, 0];
  return {
    scene,
    hand,
    paper,
    camera,
    setMitts(name) {
      name = name || null;
      if (name === wornMitt) return;
      if (wornMitt) for (const m of Object.values(wornMitts.get(wornMitt))) m.visible = false;
      if (name && !wornMitts.has(name)) {
        const open = firstPersonMitt(name);
        if (!open) name = null;
        else {
          const made = { open, stick: mittOnStick(name), key: mittOnKey(name), weapon: mittOnHandle(name, ...weaponArm), pad: mittOnPad(name, padArm) };
          hand.add(made.open, made.stick, made.key); grip.add(made.weapon); padGrip.add(made.pad);
          wornMitts.set(name, made);
        }
      }
      wornMitt = name;
      loader.setMitts(name);
      for (const part of [...bareHand, ...bareWeaponHand, ...barePadHand, ...bareHugHands]) part.visible = !wornMitt;
      if (wornMitt) for (const m of Object.values(wornMitts.get(wornMitt))) m.visible = true;
      dressHugs();
      poseMitt();
    },
    // 0 = open hand, 1 = clenched fist.
    setFist(k) {
      lastFist = k;
      poseMitt();
      if (holding) {
        // Fingers wrapped around the carrot, thumb folded across the front of them like a fist.
        const wrap = holding === 'sword' || holding === 'hammer' || holding === 'cane' || heldItems.get(holding)?.userData.weapon === true ? 0.9 : holding === true || holding === 'jeb' ? 0.6 : 0.72;
        for (const [o, open, fist] of curl) o.rotation.x = open + (fist - open) * wrap;
        thumb.position.set(-0.024, -0.037, -0.071);
        thumb.rotation.set(0.15, -Math.PI / 2 - 0.2, 0);
        tJoint.rotation.x = 0.1;
        return;
      }
      for (const [o, open, fist] of curl) o.rotation.x = open + (fist - open) * k;
      thumb.position.copy(thumbPos);
      tJoint.rotation.x = -0.6;
      thumb.rotation.set(thumbOpen.x + 0.6 * k, thumbOpen.y - 0.3 * k, thumbOpen.z + 0.9 * k);
    },
    // Is there a held model for this inventory name (helditems.js)?
    canHold: (name) => heldItems.has(name),
    // Show something gripped in the hand: false, true (a carrot), or one of the named held models.
    setHolding(on) {
      if (on === (swapT < 1 ? swapTo : holding)) return;
      swapTo = on;
      if (swapT >= 1) swapT = 0;
    },
    // Raise the carrot to the mouth (k 0..1) and bob it while chewing; it gets shorter as it's eaten (p 0..1).
    setEat(k, p) { eatK = k; eatP = p; },
    setReload(p) { reloadP = p; },
    setLowered(k) { lowered = k; },
    setKick(k) { kick = k; }, // a gun's recoil, 0..1
    setAim(k) { aimK = k; },
    get swapping() { return swapT < 1; },
    setDrink(k, t) { drinkK = k; drinkT = t; },
    setSwing(w, st) { swW = w; swS = st; },
    // Free offset of the open hand (cutscenes): position x,y,z and tilt rx,rz.
    setReach(x = 0, y = 0, z = 0, rx = 0, rz = 0) { reachO[0] = x; reachO[1] = y; reachO[2] = z; reachO[3] = rx; reachO[4] = rz; },
    resize(aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); },
    render(renderer) {
      const now = performance.now(), dt = Math.min((now - lastNow) / 1000, 0.1);
      lastNow = now;
      let dip = 0;
      if (swapT < 1) {
        const before = swapT;
        swapT = Math.min(1, swapT + dt / SWAP);
        // Halfway down, the hand changes what it holds.
        if (before < 0.5 && swapT >= 0.5 && holding !== swapTo) { holding = swapTo; showHeld(holding); this.setFist(lastFist); }
        if (swapT >= 1 && holding !== swapTo) { holding = swapTo; showHeld(holding); this.setFist(lastFist); }
        dip = Math.sin(swapT * Math.PI);
      }
      dip = Math.max(dip, lowered * 0.8);
      // Sword and hammer: the weapon fist replaces the open hand. A swing lifts the weapon back, then chops it
      // forward and down (the sword also slashes across).
      // Always a real true/false: three.js only hides an object when visible === false, so undefined
      // (holding a non-weapon) would draw the weapon fist right over the camera.
      const weapon = holding === 'sword' || holding === 'hammer' || holding === 'cane' || heldItems.get(holding)?.userData.weapon === true;
      const holdingPad = holding === 'gamepad';
      const holdingGum = holding === 'gumdrop';
      const holdingFlask = isFlask(holding) || THROWN.has(holding);
      hand.visible = !weapon && !holdingPad && !holdingGum && !holdingFlask; flaskGrip.visible = holdingFlask; grip.visible = weapon; gumGrip.visible = holdingGum;
      if (holdingGum) {
        // Follows the hand's own offset, so a punch still jabs forward.
        gumGrip.position.set(hand.position.x - 0.07, hand.position.y + 0.03 - dip * 0.22, hand.position.z + 0.02);
        gumGrip.rotation.x = 0.12 - dip * 0.5;
      }
      if (holdingFlask) { // upright, tipped a little toward the player so the drink's surface shows
        flaskGrip.position.set(hand.position.x - 0.055, hand.position.y + 0.035 - dip * 0.25, hand.position.z + 0.02);
        flaskGrip.rotation.set(0.16 - dip * 0.5, 0, -0.1);
        if (holding === BAG) { flaskGrip.position.y -= 0.055; flaskGrip.position.z -= 0.03; flaskGrip.rotation.x += 0.1; } // bigger, so held lower
        if (THROWN.has(holding)) { // an overhand throw: raised and tipped back, then brought down and forward
          flaskGrip.position.y += 0.17 * swW - 0.1 * swS; flaskGrip.position.z += 0.05 * swW - 0.16 * swS;
          flaskGrip.rotation.x += 0.75 * swW - 0.8 * swS;
        }
        if (drinkK > 0.001 && isFlask(holding)) { // up to the mouth, neck toward the player, bobbing with each gulp and tipping further as it empties
          const bob = Math.abs(Math.sin((drinkT - 0.1) * Math.PI / 0.36)), p = flaskGrip.position;
          p.x += (0.015 - p.x) * drinkK; p.y += (-0.115 + bob * 0.014 - p.y) * drinkK; p.z += (-0.31 - p.z) * drinkK;
          flaskGrip.rotation.x += (0.6 + drinkT * 0.25 + bob * 0.07) * drinkK;
          flaskGrip.rotation.z += 0.16 * drinkK;
        }
      }
      if (weapon) {
        const sword = holding !== 'hammer'; // the candy cane swings like the sword
        swingQ.copy(rot(1, 0, sword ? 0.5 : 0.1, 0.55 * swW - 1.15 * swS));
        if (sword) swingQ.premultiply(rot(0, 0, 1, 0.5 * swS));
        grip.quaternion.copy(swingQ).multiply(holding === 'cane' ? CANE_GRIP_Q : GRIP_Q);
        grip.rotateX(-dip * 0.5);
        grip.position.set(0.15 + 0.02 * swW - (sword ? 0.12 : 0.04) * swS, -0.15 + 0.07 * swW - 0.06 * swS - dip * 0.22, -0.36 + 0.03 * swW - 0.12 * swS);
        if (holding === 'cane') grip.position.x += 0.095 * (1 - swS);
        if (SWORDS.has(holding)) grip.position.x += 0.085 * (1 - swS); // a swing still cuts across the middle
        if (LEANERS.has(holding)) { const k = 1 - swS; grip.quaternion.premultiply(rot(0, 0, 1, -0.45 * k)); grip.position.x += 0.07 * k; }
        if (SPEARS.has(holding)) { // levelled at the crosshair, drawn back, then thrust straight out
          const level = Math.min(1, swW + swS);
          swingQ.identity().slerp(SPEAR_Q, level);
          grip.quaternion.copy(swingQ).multiply(GRIP_Q); grip.rotateX(-dip * 0.5);
          grip.position.set(0.15 - 0.05 * swS, -0.15 + 0.02 * level - dip * 0.22, -0.36 + 0.09 * swW - 0.26 * swS);
        }
        if (kick > 0) { // back toward the shoulder with the muzzle thrown up
          grip.quaternion.premultiply(rot(1, 0, 0, 0.42 * kick));
          grip.position.y += 0.025 * kick; grip.position.z += 0.13 * kick;
        }
        if (aimK > 0 && holding === 'Ice Sniper') { // up to the face: level, with the back of the scope right in front of the eye
          const k = THREE.MathUtils.smoothstep(aimK, 0, 1), arc = Math.sin(k * Math.PI), gun = heldItems.get(holding).children[0];
          grip.quaternion.slerp(aimQ.copy(gun.quaternion).invert(), k).premultiply(rot(0, 0, 1, 0.16 * arc)); // rolls into the shoulder on the way
          grip.position.lerp(aimAt.set(0, -0.092, -0.126), k);
          grip.position.y -= 0.018 * arc;
          if (aimK >= 1) grip.visible = false; // looking through the scope
        }
        loader.pose(holding, reloadP, grip);
        if (eatK > 0.001) { // a candy cane tipped up to the mouth
          grip.quaternion.premultiply(rot(1, 0, 0.35, 0.75 * eatK));
          grip.position.x -= 0.12 * eatK; grip.position.z += 0.03 * eatK;
          grip.position.y -= 0.03 * eatK + eatK * Math.abs(Math.sin(eatP * Math.PI * 9)) * 0.018;
        }
      }
      if (holdingPad) {
        // Follows the hand's own offset, so a punch jabs forward with it.
        padGrip.position.set(hand.position.x - 0.1, hand.position.y + 0.055 - dip * 0.25, hand.position.z - 0.02);
        padGrip.rotation.x = 1 - dip * 0.5;
      }
      const chew = eatK * Math.abs(Math.sin(eatP * Math.PI * 9)) * 0.018;
      const ex = -0.17 * eatK + reachO[0];
      const ey = 0.07 * eatK - chew + reachO[1];
      const ez = 0.06 * eatK + reachO[2];
      const erx = 0.35 * eatK + reachO[3];
      const erz = -0.6 * eatK + reachO[4];
      hand.position.x += ex; hand.position.y += ey - dip * 0.22; hand.position.z += ez;
      hand.rotation.x += erx - dip * 0.5; hand.rotation.z += erz;
      carrot.scale.setScalar(1 - 0.45 * eatP * eatK);
      renderer.clearDepth();
      renderer.render(scene, camera);
      hand.position.x -= ex; hand.position.y -= ey - dip * 0.22; hand.position.z -= ez;
      hand.rotation.x -= erx - dip * 0.5; hand.rotation.z -= erz;
    },
  };
}

// Stands a roundish model on y 0 and returns how wide it is at each height.
function standUp(model) {
  model.updateMatrixWorld(true);
  const v = new THREE.Vector3(), box = new THREE.Box3(), N = 16, bins = Array.from({ length: N }, () => []), at = [];
  const into = model.parent.matrixWorld.clone().invert(), m4 = new THREE.Matrix4();
  model.traverse((o) => { if (o.isMesh) { m4.multiplyMatrices(into, o.matrixWorld); const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m4); at.push([v.x, v.y, v.z]); box.expandByPoint(v); } } });
  const { min, max } = box, tall = max.y - min.y, cx = (min.x + max.x) / 2, cz = (min.z + max.z) / 2;
  for (const [x, y, z] of at) bins[Math.min(N - 1, Math.floor((y - min.y) / tall * N))].push(Math.hypot(x - cx, z - cz));
  const mid = bins.map((b) => b.sort((a, c) => a - c)[b.length >> 1]); // the middle one, so a few bits sticking out don't count
  for (let i = 0; i < N; i++) mid[i] ??= mid[i - 1] ?? mid.find((r) => r !== undefined);
  model.position.x -= cx; model.position.y -= min.y; model.position.z -= cz;
  return (y) => { const f = THREE.MathUtils.clamp(y / tall * N - 0.5, 0, N - 1), i = Math.min(N - 2, Math.floor(f)); return mid[i] + (mid[i + 1] - mid[i]) * (f - i); };
}

// Cartoon ink outlines (like the characters have) on every mesh held in the first-person view.
const ink = new THREE.MeshBasicMaterial({ color: 0x1a1a1a, side: THREE.BackSide });
export function outlineHeld(root, thickness = 0.0035) {
  const meshes = [];
  root.traverse((o) => { if (o.isMesh && !o.userData.outline && !o.userData.noInk) meshes.push(o); });
  for (const m of meshes) {
    const geo = m.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const size = geo.boundingBox.getSize(new THREE.Vector3());
    const c = geo.boundingBox.getCenter(new THREE.Vector3());
    const o = new THREE.Mesh(geo, ink);
    o.userData.outline = true;
    const s = (v) => (v > 1e-5 ? (v + thickness * 2) / v : 1);
    o.scale.set(s(size.x), s(size.y), s(size.z));
    o.position.set(c.x * (1 - o.scale.x), c.y * (1 - o.scale.y), c.z * (1 - o.scale.z));
    m.add(o);
  }
}
