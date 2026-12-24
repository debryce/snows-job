import * as THREE from 'three';
import { playWhoosh } from './sound.js';
import { warmDirt, playDig, playPushDirt, playPatDirt } from './dirtsound.js';
import { outlineHeld } from './hand.js';
import { createCarrotTree } from './carrottree.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The ending: the sleigh lands on the soil of the living-room tree's pot, the snowman climbs out and digs
// a hole with its twig hands (a timing mini-game), plants Jebediah's carrot, covers it up, then melts on top
// of it and its water soaks into the dirt.
// Everything is in globe units (the living room is 1000x bigger), so the snowman is tiny on the soil.
export const POT = { x: 1500, z: 3320, y: -940, r: 225, rimTop: -910, rimR: 285, trunkR: 80 };
export const onSoil = (x, z, margin = 0) => Math.hypot(x - POT.x, z - POT.z) < POT.r - margin;

const DIGS = 22; // Q/E scoops to dig the hole
const CAVE_IN = 3.2; // scoops' worth of earth sliding back in every second: dig faster than this
const LAPSE_WAIT = 1.5; // seconds of quiet on the bare mound before the time-lapse starts
const LAPSE = 14.5;  // seconds of time-lapse while the carrot tree grows
const DAYS = 12;   // days and nights that race by in it

export function createPotPlant(scene, santa, sledRider, setHours = () => {}) {
  let phase = 'off', t = 0, digs = 0, swing = 0, swingHand = 0, nextKey = 'KeyQ', meltFrom = 0, missT = 0;
  const feet = new THREE.Vector3(), face = new THREE.Vector3(), hole = new THREE.Vector3(), from = new THREE.Vector3();
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmp = new THREE.Vector3();
  let me = null, yaw = 0, carrot = null;

  // --- Things in the soil: the hole, the pile of dug earth, flying clods, the puddle and the wet patch ---
  const group = new THREE.Group(); group.name = 'Pot planting'; group.userData.anyZone = true; group.userData.noMap = true;
  group.visible = false; scene.add(group);
  const ink = new THREE.MeshBasicMaterial({ color: 0x141414, side: THREE.BackSide });
  const dirtTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'); g.fillStyle = '#4a321d'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 500; i++) { const v = 40 + Math.random() * 50; g.fillStyle = `rgb(${v + 25},${v + 8},${v - 10})`; g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); }
    for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(20,12,6,.6)'; g.beginPath(); g.arc(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 3, 0, 7); g.fill(); }
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx;
  })();
  const dirtM = new THREE.MeshStandardMaterial({ color: 0xffffff, map: dirtTex, roughness: 1 });
  const lump = (geo, amt, seed) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const n = Math.sin(x * 7 + seed) * Math.sin(z * 6 + seed * 2) + Math.sin(y * 9 + seed * 3) * 0.5; p.setXYZ(i, x + n * amt, y + n * amt * 0.6, z + n * amt); }
    geo.computeVertexNormals(); return geo;
  };
  // The hole: a real dip in the ground. A bowl of earth (seen from inside) is drawn first, then an invisible
  // lid at ground level that only writes depth, so the soil layer drawn after it leaves the opening clear.
  const pitM = new THREE.MeshStandardMaterial({ color: 0x8a6a50, map: dirtTex, roughness: 1, side: THREE.BackSide });
  const pit = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), pitM);
  pit.renderOrder = -3; pit.userData.noInk = true; group.add(pit);
  const lid = new THREE.Mesh(new THREE.CircleGeometry(0.97, 24), new THREE.MeshBasicMaterial({ colorWrite: false }));
  lid.rotation.x = -Math.PI / 2; lid.renderOrder = -1; lid.userData.noInk = true; group.add(lid);
  const ring = new THREE.Mesh(lump(new THREE.TorusGeometry(1, 0.22, 6, 20), 0.05, 2), dirtM); ring.rotation.x = Math.PI / 2; group.add(ring);
  const ringInk = new THREE.Mesh(ring.geometry, ink); ringInk.scale.setScalar(1.04); ring.add(ringInk);
  // The pile beside it, and the mound left once the carrot is covered.
  const pile = new THREE.Mesh(lump(new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0.08, 5), dirtM); group.add(pile);
  const pileInk = new THREE.Mesh(pile.geometry, ink); pileInk.scale.setScalar(1.05); pile.add(pileInk);
  const mound = new THREE.Mesh(pile.geometry, dirtM); group.add(mound);
  const moundInk = new THREE.Mesh(pile.geometry, ink); moundInk.scale.setScalar(1.05); mound.add(moundInk);
  // Clods thrown out with each scoop.
  const clods = Array.from({ length: 10 }, (_, i) => {
    const m = new THREE.Mesh(lump(new THREE.DodecahedronGeometry(0.07 + (i % 3) * 0.025, 0), 0.01, i), dirtM);
    m.visible = false; group.add(m); return { m, v: new THREE.Vector3(), life: 0 };
  });
  // Melt water: a glossy puddle, then a dark wet patch where it soaks in.
  const puddle = new THREE.Mesh(new THREE.CircleGeometry(1, 28), new THREE.MeshStandardMaterial({ color: 0xa9dcff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.75, depthWrite: false }));
  puddle.rotation.x = -Math.PI / 2; group.add(puddle);
  const wet = new THREE.Mesh(new THREE.CircleGeometry(1, 28), new THREE.MeshBasicMaterial({ color: 0x1c1108, transparent: true, opacity: 0, depthWrite: false }));
  wet.rotation.x = -Math.PI / 2; group.add(wet);

  // --- Close-up soil: at the snowman's size the pot's painted soil is a blur, so a finely tiled layer of
  // grains, crumbs and bark lies over it, with real 3D crumbs, pebbles, bark chips and needles scattered around. ---
  const fineTex = (() => {
    const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'); let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    // Cartoon earth: flat brown with big soft-edged patches, chunky inked crumbs and a few pebbles. No fine noise.
    g.fillStyle = '#6a4426'; g.fillRect(0, 0, S, S);
    const wrap = (fn) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { g.save(); g.translate(dx, dy); fn(); g.restore(); } };
    for (let i = 0; i < 14; i++) { const x = rnd() * S, y = rnd() * S, rx = 40 + rnd() * 70, ry = rx * (0.5 + rnd() * 0.4), a = rnd() * 3, col = rnd() < 0.5 ? '#5a3820' : '#77502e';
      wrap(() => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill(); }); }
    g.lineWidth = 2.5; g.strokeStyle = '#24150a';
    for (let i = 0; i < 110; i++) { const x = rnd() * S, y = rnd() * S, r = 4 + rnd() * 7, a = rnd() * 3, col = rnd() < 0.5 ? '#8a5e36' : '#4d2f19';
      wrap(() => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, r, r * 0.75, a, 0, 7); g.fill(); g.stroke();
        g.fillStyle = 'rgba(255,230,190,.35)'; g.beginPath(); g.ellipse(x - r * 0.3, y - r * 0.3, r * 0.35, r * 0.22, 0, 0, 7); g.fill(); }); }
    for (let i = 0; i < 14; i++) { const x = rnd() * S, y = rnd() * S, r = 6 + rnd() * 6;
      wrap(() => { g.fillStyle = '#b8aa98'; g.beginPath(); g.ellipse(x, y, r, r * 0.75, 0, 0, 7); g.fill(); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(x - r * 0.35, y - r * 0.3, r * 0.35, r * 0.2, -0.5, 0, 7); g.fill(); }); }
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
    tx.repeat.set(POT.r * 2 / 10, POT.r * 2 / 10); tx.anisotropy = 8; return tx;
  })();
  const fineSoil = new THREE.Mesh(new THREE.CircleGeometry(POT.r, 64), new THREE.MeshStandardMaterial({ map: fineTex, roughness: 1, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -4 }));
  fineSoil.rotation.x = -Math.PI / 2; fineSoil.position.set(POT.x, POT.y + 0.05, POT.z);
  fineSoil.name = 'Fine soil'; fineSoil.userData.anyZone = true; fineSoil.userData.noMap = fineSoil.userData.noInk = true;
  // The room is drawn first and the globe's scene over it, so from up in the room this layer would show
  // through the tree. It only shows while the snowman is down on the soil.
  fineSoil.visible = false;
  scene.add(fineSoil);
  // --- What you see from down on the soil: the pot's terracotta rim all round, the Christmas tree's trunk, and the
  // underside of its lowest boughs overhead, at the same size as the room's
  // tree and pot. Drawn in the globe pass, so it replaces the room's tiny low-detail versions. Built on first use. ---
  const backdrop = new THREE.Group(); backdrop.name = 'Pot backdrop'; backdrop.userData.anyZone = true; backdrop.userData.noMap = true;
  backdrop.visible = false; scene.add(backdrop);
  let backdropBuilt = false;
  function buildBackdrop() {
    backdropBuilt = true;
    const clean = (g) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g; };
    const tint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    const wob = (g, amt, seed) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(x * 0.07 + seed) * Math.sin(z * 0.06 + seed * 2) + Math.sin(y * 0.09 + seed * 3) * 0.5; p.setXYZ(i, x + n * amt, y + n * amt * 0.5, z + n * amt); } g.computeVertexNormals(); return g; };
    const inkM = new THREE.MeshBasicMaterial({ color: 0x141414, side: THREE.BackSide });
    const inked = (geo, mat, grow) => {
      const m = new THREE.Mesh(geo, mat); m.userData.noInk = true; m.frustumCulled = false; backdrop.add(m);
      const ig = geo.clone(), p = ig.attributes.position, nr = ig.attributes.normal;
      for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + nr.getX(i) * grow, p.getY(i) + nr.getY(i) * grow, p.getZ(i) + nr.getZ(i) * grow);
      const im = new THREE.Mesh(ig, inkM); im.userData.noInk = true; im.frustumCulled = false; backdrop.add(im);
    };
    const C = (h) => new THREE.Color(h);
    // Terracotta rim: a rounded lip whose inner edge meets the soil's edge, with a darker band down the inside.
    const pots = [];
    pots.push(tint(clean(wob(new THREE.TorusGeometry(255, 30, 12, 96), 2.5, 1).rotateX(Math.PI / 2).translate(0, -10, 0)), C(0xa04a26)));
    const potM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    inked(mergeGeometries(pots), potM, 1.6);
    // Bark: just the trunk (no branches: overhead is plain green).
    const bark = [];
    bark.push(tint(clean(wob(new THREE.CylinderGeometry(60, 77, 400, 14, 8), 3, 3).translate(0, 185, 0)), C(0x5c3a22)));
    const barkM = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }); // no sheen: its bands slid over the trunk as days raced by, as if the tree turned
    inked(mergeGeometries(bark), barkM, 1.8);
    // The dark inside of the bough skirt, closing off the view up into the tree.
    const shade = tint(clean(wob(new THREE.ConeGeometry(720, 130, 48, 3, true), 6, 4).translate(0, 318, 0)), C(0x2a6e30));
    const shadeM = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, emissive: 0x1d5426, emissiveIntensity: 0.6 }); // a little glow, so it reads as green from below
    const sm = new THREE.Mesh(shade, shadeM); sm.userData.noInk = true; sm.frustumCulled = false; backdrop.add(sm);
    for (const g of [...pots, ...bark]) g.dispose();
    backdrop.position.set(POT.x, POT.y, POT.z);
  }
  // Scattered bits round the landing spot (moved there when the snowman climbs out).
  const bits = new THREE.Group(); bits.name = 'Soil bits'; bits.userData.anyZone = true; bits.userData.noMap = true; bits.visible = false; scene.add(bits);
  {
    let sd = 5; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), p4 = new THREE.Vector3(), s4 = new THREE.Vector3(), col = new THREE.Color();
    const inkM = new THREE.MeshBasicMaterial({ color: 0x141414, side: THREE.BackSide });
    const scatter = (geo, mat, n, size, colorOf, flat = false) => {
      const im = new THREE.InstancedMesh(geo, mat, n); im.userData.noInk = true;
      const inkIm = new THREE.InstancedMesh(geo.clone().scale(1.3, 1.3, 1.3), inkM, n); inkIm.instanceMatrix = im.instanceMatrix; inkIm.userData.noInk = true; bits.add(inkIm);
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2, r = 0.6 + Math.sqrt(rnd()) * 26, k = size * (0.5 + rnd());
        p4.set(Math.cos(a) * r, k * 0.25, Math.sin(a) * r);
        e4.set(flat ? 0 : rnd() * 6, rnd() * 6, flat ? 0 : rnd() * 6); q4.setFromEuler(e4);
        s4.set(k, k * (flat ? 1 : 0.55 + rnd() * 0.4), k);
        im.setMatrixAt(i, m4.compose(p4, q4, s4)); im.setColorAt(i, colorOf(col));
      }
      bits.add(im); return im;
    };
    const rough = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true });
    scatter(lump(new THREE.DodecahedronGeometry(1, 1), 0.1, 3), rough, 140, 0.11, (c) => c.setHSL(0.07 + rnd() * 0.02, 0.5, 0.2 + rnd() * 0.12)); // crumbs of earth
    scatter(new THREE.DodecahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.6, flatShading: true }), 30, 0.15, (c) => c.setHSL(0.08, 0.1, 0.6 + rnd() * 0.15)); // pebbles
    scatter(new THREE.BoxGeometry(2.2, 0.35, 1), rough, 25, 0.16, (c) => c.setHSL(0.05 + rnd() * 0.03, 0.55, 0.28 + rnd() * 0.08)); // bark chips
    scatter(new THREE.BoxGeometry(5, 0.2, 0.2), rough, 30, 0.18, (c) => c.setHSL(0.33, 0.5, 0.3 + rnd() * 0.08), true); // pine needles
  }

  // Bits that would land past the soil's edge are flipped to the other side of the hole (toward the middle).
  function keepBitsOnSoil() {
    const m = new THREE.Matrix4(), p = new THREE.Vector3();
    for (const im of bits.children) {
      if (im.material.side === THREE.BackSide) continue; // its ink shares these matrices
      if (!im.userData.base) im.userData.base = im.instanceMatrix.array.slice();
      im.instanceMatrix.array.set(im.userData.base);
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, m); p.setFromMatrixPosition(m);
        if (Math.hypot(hole.x + p.x - POT.x, hole.z + p.z - POT.z) > POT.r - 1.5) { m.elements[12] = -p.x; m.elements[14] = -p.z; im.setMatrixAt(i, m); }
      }
      im.instanceMatrix.needsUpdate = true;
    }
  }
  // --- First-person twig hands (digging and planting) ---
  const fp = new THREE.Group(); fp.name = 'Snowman hands'; fp.userData.anyZone = true; fp.userData.noMap = true; fp.visible = false; scene.add(fp);
  const twigM = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.9 });
  const fpHands = [-1, 1].map((sx) => {
    const pivot = new THREE.Group(); pivot.position.set(sx * 0.32, -0.32, -0.25); fp.add(pivot);
    const arm = new THREE.Group(); pivot.add(arm);
    const add = (geo, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, twigM); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); arm.add(m); return m; };
    add(lump(new THREE.CylinderGeometry(0.018, 0.028, 0.6, 6, 4), 0.006, sx * 3), 0, 0, -0.3, Math.PI / 2, 0, 0); // the stick arm
    add(lump(new THREE.CylinderGeometry(0.028, 0.034, 1.4, 6, 6), 0.007, sx * 5), 0, 0, 0.69, Math.PI / 2, 0, 0); // the rest of it, back to the body, so a long reach never shows a cut-off end
    add(new THREE.CylinderGeometry(0.008, 0.012, 0.16, 5), sx * 0.04, 0.02, -0.25, Math.PI / 2, 0, -sx * 0.6); // a side twig
    for (let k = 0; k < 3; k++) add(new THREE.CylinderGeometry(0.006, 0.011, 0.14, 5), (k - 1) * 0.03, 0, -0.64, Math.PI / 2 - 0.25, (k - 1) * 0.45, 0); // twig fingers
    const scoop = new THREE.Mesh(lump(new THREE.DodecahedronGeometry(0.06, 1), 0.012, sx), dirtM); scoop.position.set(0, 0.03, -0.66); scoop.visible = false; arm.add(scoop);
    outlineHeld(arm, 0.006);
    return { pivot, arm, scoop, sx, t: 0 };
  });
  const eyeAt = new THREE.Vector3();
  function fpCamera(dt, bob = 0) {
    eyeAt.copy(feet); eyeAt.y += 1.45 - bob * 0.08;
    camera_.position.lerp(eyeAt, dt ? 1 - Math.exp(-dt * 8) : 1);
    tmp.copy(hole); tmp.y += 0.05; lookNow.lerp(tmp, dt ? 1 - Math.exp(-dt * 8) : 1); camera_.lookAt(lookNow);
    camera_.updateMatrixWorld(true);
    fp.position.copy(camera_.position); fp.quaternion.copy(camera_.quaternion);
  }
  // One hand plunges into the hole and pulls back with a clod (k: 0..1 through the scoop).
  function poseHands(dt) {
    for (const h of fpHands) {
      h.t = Math.max(0, h.t - dt);
      const k = h.t > 0 ? 1 - h.t / 0.4 : 0, reach = Math.sin(k * Math.PI);
      h.arm.position.set(-h.sx * 0.08 * reach, -0.12 * reach, -0.22 * reach);
      h.arm.rotation.set(-0.55 * reach + Math.sin(t * 2 + h.sx) * 0.02, h.sx * 0.15 * reach, 0);
      h.scoop.visible = h.t > 0 && k > 0.5;
    }
  }

  // Point a twig arm so its fingertips land on a spot (in the hands' own space, or in the world).
  const FT = 0.68, dv = new THREE.Vector3(), tmp2 = new THREE.Vector3(), NZ = new THREE.Vector3(0, 0, -1);
  function reachLocal(h, target, k = 1) {
    dv.subVectors(target, h.pivot.position); const L = dv.length(); dv.divideScalar(L || 1);
    h.arm.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(NZ, dv), k);
    h.arm.position.lerp(dv.multiplyScalar(Math.max(-0.1, L - FT)), k);
  }
  function reachWorld(h, worldTarget, k = 1) { fp.updateMatrixWorld(true); reachLocal(h, fp.worldToLocal(dv.copy(worldTarget)).clone(), k); }
  // Kneeling down close beside the hole (c: 0 standing, 1 crouched), looking into it.
  const eyeStand = new THREE.Vector3(), eyeLow = new THREE.Vector3();
  function plantCamera(c, dt) {
    eyeStand.copy(feet); eyeStand.y += 1.45;
    eyeLow.copy(feet).addScaledVector(face, 0.55); eyeLow.y = POT.y + 0.85;
    camera_.position.lerpVectors(eyeStand, eyeLow, c);
    tmp2.copy(hole); tmp2.y -= 0.05 * c; lookNow.lerp(tmp2, 1 - Math.exp(-dt * 8)); camera_.lookAt(lookNow);
    camera_.updateMatrixWorld(true);
    fp.position.copy(camera_.position); fp.quaternion.copy(camera_.quaternion);
  }
  // Earth pushed along in front of each hand while covering the hole.
  const pushed = [0, 1].map((i) => {
    const m = new THREE.Mesh(lump(new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0.08, 9 + i), dirtM);
    const mi = new THREE.Mesh(m.geometry, ink); mi.scale.setScalar(1.08); m.add(mi);
    m.visible = false; group.add(m); return m;
  });

  // --- The carrot tree that grows where the carrot was planted (carrottree.js) ---
  const carrotTree = createCarrotTree(scene);
  function growTree(k) { carrotTree.grow(k, hole); } // 0 = nothing, 1 = full tree

  const prompt = document.createElement('div');
  prompt.style.cssText = 'position:fixed;left:50%;bottom:120px;transform:translateX(-50%);padding:10px 22px;border-radius:12px;background:rgba(40,8,8,.82);border:2px solid #e8bd69;color:#fff;font:bold 22px Georgia,serif;text-shadow:0 2px 2px #000;display:none;pointer-events:none;z-index:8;text-align:center';
  const bar = document.createElement('div'); bar.style.cssText = 'margin-top:8px;height:12px;width:100%;border-radius:6px;background:rgba(0,0,0,.5);overflow:hidden;display:none';
  const fill = document.createElement('div'); fill.style.cssText = 'height:100%;width:0;background:linear-gradient(#a8743e,#6b4321)'; bar.append(fill);
  const promptText = document.createElement('div'); prompt.append(promptText, bar);
  document.body.append(prompt);
  const showPrompt = (s, withBar = false) => { promptText.textContent = s; prompt.style.display = s ? 'block' : 'none'; bar.style.display = withBar ? 'block' : 'none'; };
  const refreshCount = () => { fill.style.width = `${digs / DIGS * 100}%`; showPrompt(`Press ${nextKey === 'KeyQ' ? '[Q]' : '[E]'}  -  Q and E, fast! The dirt keeps sliding back in!`, true); };


  // Q and E in turn: each scoop takes earth out of the hole.
  document.addEventListener('keydown', (e) => {
    if (phase !== 'dig' || e.repeat || (e.code !== 'KeyQ' && e.code !== 'KeyE')) return;
    if (e.code !== nextKey) { missT = 0.3; return; }
    const h = fpHands[e.code === 'KeyQ' ? 0 : 1]; h.t = 0.4;
    nextKey = e.code === 'KeyQ' ? 'KeyE' : 'KeyQ';
    digs++; swing = 0.25; playDig();
    for (const c of clods) if (c.life <= 0) {
      c.life = 1.2; c.m.visible = true; c.m.position.copy(hole).y += 0.1;
      tmp.set(Math.cos(yaw) * h.sx, 0, -Math.sin(yaw) * h.sx);
      c.v.set(tmp.x * (1 + Math.random()), 2.5 + Math.random() * 1.5, tmp.z * (1 + Math.random()));
      if (Math.random() < 0.5) break;
    }
    if (digs >= DIGS) { phase = 'ready'; t = 0; showPrompt("Deep enough! Press E to plant Jebediah's carrot"); }
    else refreshCount();
  });

  const ease = (k) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
  function setHole(k) { // 0 = no hole, 1 = fully dug
    pit.visible = lid.visible = ring.visible = k > 0.01;
    const r = 0.18 + 0.3 * k;
    pit.scale.set(r, 0.06 + 0.5 * k, r); pit.position.copy(hole).y += 0.1;
    lid.scale.setScalar(r); lid.position.copy(hole).y += 0.1;
    pitM.color.setRGB(0.55 - 0.3 * k, 0.42 - 0.24 * k, 0.32 - 0.19 * k); // darker the deeper it goes
    ring.scale.set(r * 1.15, r * 1.15, 0.25 + 0.25 * k); ring.position.copy(hole).y += 0.06; // a low lip of loosened earth round the edge
    pile.visible = false; // no heap beside it: the earth is thrown away pile.scale.set(0.25 + 0.35 * k, 0.12 + 0.3 * k, 0.25 + 0.35 * k);
    pile.position.copy(hole).addScaledVector(tmp.set(Math.cos(yaw), 0, -Math.sin(yaw)), 0.95);
  }
  function placeCamera(dt, snap) {
    const k = snap ? 1 : 1 - Math.exp(-dt * 2.5);
    tmp.copy(camPos); camera_.position.lerp(tmp, k);
    lookNow.lerp(camLook, k); camera_.lookAt(lookNow);
  }
  let camera_ = null; const lookNow = new THREE.Vector3();
  // Camera spot: behind/beside the snowman at distance d, height h, looking at the target.
  const orbit = (target, back, side, up) => {
    camPos.copy(target).addScaledVector(face, -back).addScaledVector(tmp.set(face.z, 0, -face.x), side); camPos.y += up;
    camLook.copy(target);
  };
  const baseScale = new THREE.Vector3(1, 1, 1);
  // Close view of the carrot tree from a fixed spot, out on the soil toward the middle of the pot (never past its edge).
  const treeView = () => {
    // Off to the side along the soil (at the same distance from the pot's middle, so it never leaves the soil or
    // hits the big tree's trunk), far enough back to see the snowman melt and the whole carrot tree grow.
    tmp.set(-(hole.z - POT.z), 0, hole.x - POT.x).normalize();
    if (tmp.dot(face) < 0) tmp.negate(); // on the side the snowman is facing
    camPos.copy(hole).addScaledVector(tmp, 13); camPos.y = hole.y + 3;
    camLook.copy(hole); camLook.y += 5.5;
  };

  return {
    get active() { return phase !== 'off'; },
    get canPlant() { return phase === 'ready' && t > 0.3; }, // not on the same E press that finished the hole
    get done() { return phase === 'end'; },
    get melting() { return phase === 'hop' || phase === 'dig' || phase === 'ready'; }, // still losing health until the carrot goes in
    get finale() { return phase === 'melt' || this.sledGone; }, // from melting away to the end: the music swells
    giveUp() { phase = 'dead'; showPrompt(''); }, // melted away before planting it
    // Where the carrot went in (saved, so the tree is always back in that spot after a reload).
    get spot() { return { x: hole.x, z: hole.z, fx: face.x, fz: face.z, feetX: feet.x, feetZ: feet.z }; },
    get sledGone() { return phase === 'fly' || phase === 'lapse' || phase === 'end'; },
    // Out of the sleigh onto the soil. ending: straight to the finished scene (after a reload).
    start(camera, ending = false, spot = null) {
      camera_ = camera; me = sledRider.model; carrot = sledRider.carrot;
      if (!me) return false;
      warmDirt(); t = 0; digs = 0; swing = 0; nextKey = 'KeyQ'; meltFrom = sledRider.meltLevel || 0;
      scene.attach(me.root); me.root.rotation.order = 'YXZ';
      from.copy(me.root.position);
      baseScale.copy(me.root.scale);
      santa.seatWorld(tmp);
      // Step out to the sleigh's right side, facing away from it.
      const sy = santa.yaw; face.set(Math.cos(sy), 0, -Math.sin(sy));
      feet.copy(tmp).addScaledVector(face, 2.2); feet.y = POT.y;
      // Keep the hole on the soil and clear of the trunk.
      hole.copy(feet).addScaledVector(face, 1.3); hole.y = POT.y;
      tmp.set(hole.x - POT.x, 0, hole.z - POT.z);
      const d = tmp.length();
      if (d > POT.r - 3) { hole.x = POT.x + tmp.x / d * (POT.r - 3); hole.z = POT.z + tmp.z / d * (POT.r - 3); }
      if (d < POT.trunkR + 3) { hole.x = POT.x + tmp.x / Math.max(d, 1e-3) * (POT.trunkR + 3); hole.z = POT.z + tmp.z / Math.max(d, 1e-3) * (POT.trunkR + 3); }
      if (spot && [spot.x, spot.z, spot.fx, spot.fz].every(Number.isFinite) && onSoil(spot.x, spot.z)) {
        hole.set(spot.x, POT.y, spot.z); face.set(spot.fx, 0, spot.fz).normalize();
        feet.copy(hole).addScaledVector(face, -1.3);
      }
      yaw = Math.atan2(face.x, face.z);
      bits.position.set(hole.x, POT.y, hole.z); bits.visible = true; fineSoil.visible = true;
      if (!backdropBuilt) buildBackdrop();
      backdrop.visible = true;
      keepBitsOnSoil();
      group.visible = true; setHole(0); mound.visible = false; puddle.visible = false; wet.material.opacity = 0;
      growTree(0); santa.hideSled(false);
      if (ending) {
        me.root.visible = false; if (carrot) carrot.visible = false;
        mound.visible = true; mound.position.copy(hole); mound.scale.set(0.5, 0.16, 0.5);
        wet.material.opacity = 0.55; wet.scale.setScalar(1.3); wet.position.copy(hole).y += 0.02;
        growTree(1); santa.hideSled(true);
        phase = 'end'; t = 0; treeView(); placeCamera(0, true);
        return true;
      }
      phase = 'hop'; orbit(feet, 5, 2.5, 2.6); camPos.y += 1; placeCamera(0, true);
      playWhoosh(0.4);
      return true;
    },
    stop() {
      phase = 'off'; group.visible = false; bits.visible = false; fineSoil.visible = false; backdrop.visible = false; fp.visible = false; growTree(0); showPrompt('');
      santa.hideSled(false);
      if (carrot) { carrot.scale.set(1, 1, 1); carrot.rotation.set(0, 0, 0); carrot.visible = true; }
      if (me) me.root.visible = true;
    },
    plant() {
      if (phase !== 'ready') return;
      phase = 'plant'; t = 0; showPrompt('');
      if (carrot) { scene.attach(carrot); carrot.userData.anyZone = true; carrot.visible = true; carrot.traverse((o) => { o.renderOrder = -2; }); } // drawn before the hole's lid, so it shows down inside
    },
    update(dt) {
      if (phase === 'off' || !me) return;
      t += dt;
      if (!this.sledGone) santa.halt(); // the sleigh and team stand still until it leaves
      // Thrown clods fall back onto the soil.
      for (const c of clods) if (c.life > 0) {
        c.life -= dt; c.v.y -= 12 * dt; c.m.position.addScaledVector(c.v, dt);
        if (c.m.position.y < POT.y + 0.05) { c.m.position.y = POT.y + 0.05; c.v.set(0, 0, 0); }
        c.m.rotation.x += dt * 6; if (c.life <= 0) c.m.visible = false;
      }
      const arms = me.shoulders;
      if (phase === 'hop') {
        // A little hop over the side, down onto the soil, then into first person.
        // 0-0.6s a crouch on the seat, then a slow, high arc over the side, and a squash on landing.
        const k = Math.min(1, Math.max(0, (t - 0.6) / 1.8)), e = ease(k);
        me.root.position.lerpVectors(from, feet, e); me.root.position.y += Math.sin(k * Math.PI) * 2.2;
        me.root.rotation.set(-Math.sin(k * Math.PI) * 0.25, yaw, 0);
        const squash = t < 0.6 ? Math.sin(t / 0.6 * Math.PI) * 0.15 : t > 2.4 ? Math.sin(Math.min(1, (t - 2.4) / 0.5) * Math.PI) * 0.18 : 0;
        me.root.scale.set(baseScale.x * (1 + squash * 0.5), baseScale.y * (1 - squash), baseScale.z * (1 + squash * 0.5));
        orbit(feet, 5, 2.5, 2.6); placeCamera(dt);
        if (t >= 2.9) {
          me.root.scale.copy(baseScale);
          phase = 'dig'; t = 0; me.root.visible = false; fp.visible = true;
          lookNow.copy(hole); fpCamera(0); refreshCount();
        }
        return;
      }
      if (phase === 'dig' || phase === 'ready') {
        swing = Math.max(0, swing - dt);
        if (missT > 0) { missT -= dt; prompt.style.transform = `translateX(calc(-50% + ${Math.sin(missT * 60) * 8 * missT}px))`; if (missT <= 0) prompt.style.transform = 'translateX(-50%)'; }
        if (phase === 'dig') { digs = Math.max(0, digs - CAVE_IN * dt); fill.style.width = `${digs / DIGS * 100}%`; }
        else digs = DIGS;
        setHole(digs / DIGS);
        fpCamera(dt, Math.sin(swing / 0.25 * Math.PI));
        poseHands(dt);
        return;
      }
      if (phase === 'plant') {
        // First person, crouched by the hole. 0-0.9 kneel down with the carrot held up in the right hand,
        // 0.9-2.4 lower it into the hole tip first, 2.4-2.9 let go, 2.9-6.5 both hands spread flat sweep the
        // earth back in over it (three sweeps), 6.5-7.3 pat it down.
        plantCamera(ease(t / 0.9), dt);
        const held = t < 2.4;
        // Right hand: carrying, then placing, then back out of the way.
        const R = fpHands[1], L = fpHands[0];
        if (t < 0.9) reachLocal(R, tmp.set(0.16, -0.22 + (1 - ease(t / 0.9)) * -0.15, -0.62));
        else if (t < 1.7) reachWorld(R, tmp.copy(hole).setY(hole.y + 0.45 - 0.35 * ease((t - 0.9) / 0.8)), ease((t - 0.9) / 0.5));
        else if (t < 2.4) reachWorld(R, tmp.copy(hole).setY(hole.y + 0.1 - 0.12 * ease((t - 1.7) / 0.7)));
        else if (t < 2.9) reachWorld(R, tmp.copy(hole).setY(hole.y + 0.02 + 0.5 * ease((t - 2.4) / 0.5)));
        if (t < 2.9) reachLocal(L, tmp.set(-0.3, -0.42, -0.5));
        if (carrot) {
          const tilt = ease((t - 0.9) / 0.9);
          if (held) {
            R.arm.updateMatrixWorld(true); carrot.position.set(0, 0.02, -0.68); R.arm.localToWorld(carrot.position);
            carrot.position.y -= 0.11 * tilt; // held near its top once it hangs tip down
          } else {
            carrot.position.set(hole.x, hole.y - 0.13, hole.z); // left standing in the hole, its top just showing
          }
          carrot.rotation.set(0, yaw - Math.PI / 2, -Math.PI / 2 * tilt);
          carrot.scale.set(1, 1, 1);
        }
        let cover = 0;
        if (t >= 2.9) {
          // Three sweeps: hands go out wide to the sides, press down flat, and push the dirt in toward the hole.
          const st = Math.min(3, (t - 2.9) / 1.2), n = Math.floor(st), u = st - n;
          const inK = n >= 3 ? 1 : u < 0.35 ? 0 : ease((u - 0.35) / 0.65);
          const outK = n >= 3 ? 1 : u < 0.35 ? 1 - ease(u / 0.35) : inK;
          cover = Math.min(1, (Math.min(3, n) + (n >= 3 ? 0 : inK)) / 3);
          for (const h of fpHands) {
            const side = tmp2.set(face.z, 0, -face.x).multiplyScalar(-h.sx); // the hand's own side of the hole
            const wide = 0.95 - 0.7 * outK, fwd = 0.1 + Math.sin(n * 2.1 + h.sx) * 0.12;
            const lift = n < 3 && u < 0.35 ? Math.sin(u / 0.35 * Math.PI) * 0.18 : 0;
            tmp.copy(hole).addScaledVector(side, wide).addScaledVector(face, fwd); tmp.y = hole.y + 0.04 + lift;
            if (t > 6.5) { const pk = Math.abs(Math.sin((t - 6.5) * 8)); tmp.copy(hole).addScaledVector(side, 0.2); tmp.y = hole.y + 0.05 + pk * 0.15; }
            reachWorld(h, tmp);
            // The heap of earth riding in front of each flat hand.
            const c = pushed[h.sx > 0 ? 1 : 0];
            const show = t < 6.5 && n < 3 && u >= 0.35 && inK < 0.97;
            c.visible = show;
            if (show) {
              c.position.copy(hole).addScaledVector(side, Math.max(0.05, wide - 0.17)).addScaledVector(face, fwd); c.position.y = hole.y + 0.02;
              const g = 0.06 + 0.12 * Math.min(1, inK * 1.6) * (inK > 0.8 ? (1 - inK) / 0.2 : 1);
              c.scale.set(g * 1.2, g * 0.6, g * 1.6); c.rotation.y = yaw;
            }
          }
          if (n < 3 && u >= 0.35 && u - dt / 1.2 < 0.35) playPushDirt(); // once as each sweep sets off
          const pats = (x) => Math.floor((x - 6.5) * 8 / Math.PI); // the hands come down each time this goes up
          if (t > 6.5 && pats(t) > Math.max(0, pats(t - dt))) playPatDirt();
        } else for (const c of pushed) c.visible = false;
        for (const h of fpHands) h.scoop.visible = false;
        setHole(1 - cover);
        if (carrot) carrot.visible = cover < 0.97;
        mound.visible = cover > 0.05; mound.position.copy(hole); mound.scale.set(0.5 * cover, (0.16 - (t > 6.5 ? Math.min(0.05, (t - 6.5) * 0.08) : 0)) * cover, 0.5 * cover);
        if (t > 7.4) {
          // Back to third person, standing still right where it dug, and straight into the melt.
          phase = 'melt'; t = 0; fp.visible = false; me.root.visible = true; for (const c of pushed) c.visible = false;
          me.root.position.copy(feet); me.root.rotation.set(0, yaw, 0);
          puddle.visible = true; puddle.position.copy(feet).y += 0.03;
          treeView(); placeCamera(0, true);
        }
        return;
      }
      if (phase === 'stand') {
        // Up onto the mound, facing the camera.
        const k = ease(t / 1.2);
        tmp.copy(hole); tmp.y += 0.1;
        me.root.position.lerpVectors(feet, tmp, k); me.root.position.y += Math.sin(k * Math.PI) * 0.6;
        me.root.rotation.set(0, yaw + k * Math.PI, 0);
        for (const a of arms) a.rotation.z = -0.6 + k * 0.9;
        orbit(hole, -5.5, 2.5, 2.8); placeCamera(dt);
        if (t > 1.8) { phase = 'melt'; t = 0; puddle.visible = true; puddle.position.copy(hole).y += 0.03; }
        return;
      }
      if (phase === 'melt') {
        const mt = t * 1.6; // the pace of the whole melt
        // Melts the rest of the way (from however melted it already was), then sinks into the dirt.
        const k = meltFrom + (1 - meltFrom) * Math.min(1, mt / 6);
        sledRider.melt(k, dt);
        if (mt > 6) { const s = Math.max(0.001, 1 - (mt - 6) / 2); me.root.scale.set(1.35 * (1 + (1 - s)), 0.4 * s, 1.35 * (1 + (1 - s))); }
        for (const a of arms) a.rotation.z = 0.3 - k * 1.2;
        const pr = Math.min(1.4, 0.3 + mt * 0.15) * (mt > 8 ? Math.max(0, 1 - (mt - 8) / 3) : 1);
        puddle.scale.setScalar(Math.max(0.001, pr)); puddle.material.opacity = 0.75 * (mt > 8 ? Math.max(0, 1 - (mt - 8) / 3) : 1);
        wet.position.copy(hole).y += 0.02; wet.scale.setScalar(Math.min(1.3, 0.2 + mt * 0.12)); wet.material.opacity = Math.min(0.55, Math.max(0, (mt - 5) * 0.12));
        treeView(); placeCamera(dt);
        if (mt > 8) me.root.visible = false;
        if (mt > 11) { phase = 'fly'; t = 0; puddle.visible = false; playWhoosh(0.8); }
        return;
      }
      if (phase === 'fly') {
        // The empty sleigh and its team take off and fly away; the camera stays put, on the mound.
        santa.flyAway(dt, Math.min(1, t / 2));
        placeCamera(dt);
        if (t > 2.6) { phase = 'lapse'; t = 0; santa.hideSled(true); }
        return;
      }
      if (phase === 'lapse') {
        // Time-lapse: days and nights race by while the carrot sprouts and grows into a carrot tree.
        const k = Math.min(1, Math.max(0, t - LAPSE_WAIT) / LAPSE);
        setHours((10 + k * 24 * DAYS) % 24);
        growTree(Math.min(1, k * 1.04)); // carrottree.js paces it: a slow sprout, a growth spurt, then filling out
        wet.material.opacity = 0.55 * (1 - k);
        // Watched from a fixed spot well back, so the whole tree fits as it grows.
        treeView(); placeCamera(dt);
        if (t > LAPSE_WAIT + LAPSE) { phase = 'end'; t = 0; setHours(10); }
        return;
      }
      if (phase === 'end') {
        // Holding still on the grown carrot tree.
        treeView(); placeCamera(dt);
      }
    },
  };
}
