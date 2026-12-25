import * as THREE from 'three';
import { GARDEN } from './castlegarden.js';
import { groundGlow } from './rarity.js';

// The red gamer gnome's white controller: dropped where he falls, carried in the eighth hotbar slot,
// and set into a slot of the castle garden's crafting table, one of the parts for the key.
export const PAD_SLOT = 7;
const TABLE_TOP = 1.0;

function padIcon() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const body = (w, col) => {
    g.fillStyle = col; g.strokeStyle = '#17120f'; g.lineWidth = w; g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(14, 22); g.quadraticCurveTo(32, 17, 50, 22); g.quadraticCurveTo(60, 26, 60, 44);
    g.quadraticCurveTo(60, 54, 52, 52); g.quadraticCurveTo(46, 42, 32, 41); g.quadraticCurveTo(18, 42, 12, 52);
    g.quadraticCurveTo(4, 54, 4, 44); g.quadraticCurveTo(4, 26, 14, 22); g.closePath();
    g.fill(); g.stroke();
  };
  body(5, '#eef0ef');
  g.fillStyle = '#2b2f36';
  g.fillRect(12, 28, 10, 3); g.fillRect(15.5, 24.5, 3, 10);
  g.beginPath(); g.arc(24, 38, 4, 0, Math.PI * 2); g.arc(40, 38, 4, 0, Math.PI * 2); g.fill();
  for (const [x, y, col] of [[47, 25, '#3cb06c'], [52, 30, '#e24a4a'], [42, 30, '#d86bd0'], [47, 35, '#4a8ee2']]) {
    g.fillStyle = col; g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = '#7bb7ff'; g.fillRect(26, 22, 12, 3);
  return c.toDataURL();
}

const ink = new THREE.MeshBasicMaterial({ color: 0x17120f, side: THREE.BackSide });
function shell(geo, t) {
  const g = geo.clone(); g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * t, p.getY(i) + n.getY(i) * t, p.getZ(i) + n.getZ(i) * t);
  return g;
}
// The shell is swept from the left handle's tip, across the body, to the right handle's tip. Each row: the outer edge
// (x, forward), the inner edge (x, forward), the middle's height and half the thickness. Right half; the left mirrors it.
const PAD_ROWS = [
  [0, 0.034, 0, -0.02, 0.024, 0.014],
  [0.028, 0.034, 0.022, -0.02, 0.024, 0.014],
  [0.054, 0.037, 0.038, -0.0205, 0.024, 0.014],
  [0.076, 0.03, 0.05, -0.025, 0.0235, 0.0145],
  [0.088, 0.01, 0.058, -0.034, 0.022, 0.0145],
  [0.0935, -0.015, 0.064, -0.045, 0.0195, 0.014], // the handles splay outwards and droop a little
  [0.096, -0.04, 0.07, -0.057, 0.016, 0.013],
  [0.0945, -0.058, 0.076, -0.066, 0.0135, 0.011],
  [0.0925, -0.067, 0.0805, -0.0705, 0.0125, 0.0075],
  [0.0872, -0.072, 0.0868, -0.072, 0.0125, 0.0005],
];
function padShellGeo() {
  const rows = [...PAD_ROWS.slice(1).reverse().map(([a, b, c, d, y, h]) => [-a, b, -c, d, y, h]), ...PAD_ROWS];
  const V = THREE.Vector3, curve = (f) => new THREE.CatmullRomCurve3(rows.map(f), false, 'catmullrom', 0.5);
  const outer = curve((r) => new V(r[0], 0, -r[1])), inner = curve((r) => new V(r[2], 0, -r[3])), size = curve((r) => new V(r[4], r[5], 0));
  const N = 90, M = 24, pos = [], idx = [], o = new V(), n = new V(), k = new V();
  const round = (v) => Math.sign(v) * Math.sqrt(Math.abs(v)); // a rounded box rather than an oval
  for (let i = 0; i <= N; i++) {
    outer.getPoint(i / N, o); inner.getPoint(i / N, n); size.getPoint(i / N, k);
    for (let j = 0; j < M; j++) {
      const a = j / M * Math.PI * 2, u = 0.5 + 0.5 * round(Math.cos(a));
      pos.push(n.x + (o.x - n.x) * u, k.x + Math.max(0.0003, k.y) * round(Math.sin(a)), n.z + (o.z - n.z) * u);
      if (i < N) {
        const p = i * M + j, q = i * M + (j + 1) % M;
        idx.push(p, q, p + M, q, q + M, p + M);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
// A PlayStation-style gamepad lying flat, about 19 cm wide: splayed handles, two sticks, d-pad, face buttons, touchpad.
export function makePad() {
  const root = new THREE.Group();
  const add = (geo, m, x, y, z, inkT = 0.0012) => {
    const mesh = new THREE.Mesh(geo, m); mesh.position.set(x, y, z);
    mesh.userData.noInk = true; // it brings its own outlines
    if (inkT) {
      const outline = new THREE.Mesh(shell(geo, inkT), ink);
      outline.userData.outline = true;
      mesh.add(outline);
    }
    root.add(mesh); return mesh;
  };
  const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), disc = (a, b, h) => new THREE.CylinderGeometry(a, b, h, 18);
  const white = new THREE.MeshStandardMaterial({ color: 0xe9eceb, roughness: 0.45 });
  const grey = new THREE.MeshStandardMaterial({ color: 0xcfd5da, roughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x23262c, roughness: 0.6 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x3b4049, roughness: 0.9 });
  const light = new THREE.MeshStandardMaterial({ color: 0x3a7bff, emissive: 0x2f6bff, emissiveIntensity: 1.2, roughness: 0.3 });
  add(padShellGeo(), white, 0, 0, 0, 0.003); // must stay first: createGnomePad makes it glow
  add(box(0.05, 0.005, 0.025), grey, 0, 0.0375, -0.0185); // touchpad, with a light strip down each side
  for (const sx of [-1, 1]) {
    add(box(0.0022, 0.005, 0.023), light, sx * 0.0285, 0.0372, -0.0185, 0);
    add(box(0.0035, 0.004, 0.008), dark, sx * 0.0355, 0.038, -0.024, 0); // share and options
    add(disc(0.0135, 0.0135, 0.003), dark, sx * 0.026, 0.0382, 0.006, 0); // stick: well, stalk, cap and its dimple
    add(disc(0.005, 0.006, 0.01), dark, sx * 0.026, 0.0425, 0.006, 0);
    add(disc(0.0105, 0.0095, 0.004), dark, sx * 0.026, 0.0485, 0.006);
    add(disc(0.0075, 0.0075, 0.001), rubber, sx * 0.026, 0.0508, 0.006, 0);
    add(box(0.03, 0.008, 0.01), dark, sx * 0.06, 0.029, -0.034); // bumper and trigger
    add(box(0.026, 0.011, 0.012), dark, sx * 0.061, 0.0165, -0.036);
  }
  add(disc(0.004, 0.004, 0.003), dark, 0, 0.0385, 0.006, 0); // home button
  add(box(0.023, 0.005, 0.0075), dark, -0.06, 0.0385, -0.008); // d-pad
  add(box(0.0075, 0.0052, 0.023), dark, -0.06, 0.0385, -0.008);
  for (const [dx, dz, col] of [[0, -0.01, 0x3cb06c], [0.01, 0, 0xe24a4a], [-0.01, 0, 0xd86bd0], [0, 0.01, 0x4a8ee2]]) {
    add(disc(0.0045, 0.0045, 0.006), new THREE.MeshStandardMaterial({ color: col, roughness: 0.3 }), 0.06 + dx, 0.038, -0.008 + dz, 0.001);
  }
  return root;
}

export function createGnomePad(scene, hud, heightAt, saved, restingSpot) {
  const s = saved?.gnomePad || {};
  // ('thrown': the player threw it down; thrown.js looks after it)
  // state: 'none' (still with the gnome), 'dropped' (lying where he fell), 'held', or 'placed' (on the crafting table)
  let state = ['dropped', 'held', 'placed', 'thrown'].includes(s.state) ? s.state : 'none';
  let at = Array.isArray(s.at) && s.at.length === 3 && s.at.every(Number.isFinite) ? s.at : null;
  if (state === 'dropped' && !at) state = 'held';
  const icon = padIcon();
  const pad = makePad(); pad.scale.setScalar(1.6); pad.visible = false; scene.add(pad);
  // While it lies about it hovers, turns and glows softly, so it can't be missed.
  pad.rotation.order = 'YXZ';
  const glow = groundGlow('s7'); // the white shine every part of the key has
  glow.visible = false; glow.userData.noMap = true; glow.traverse((o) => { o.userData.noInk = o.userData.noMap = true; }); scene.add(glow);
  const shellMat = pad.children[0].material; shellMat.emissive.set(0xffffff);
  let time = 0, fall = 0, settled = false;
  const hover = () => {
    pad.position.set(at[0], at[1] + 0.42 + Math.sin(time * 2.2) * 0.07 + fall * fall * 0.8, at[2]);
    pad.rotation.set(0.45, spin, 0);
    glow.position.set(at[0], at[1], at[2]);
  };
  // Where it rests on the crafting table: the first of the five slots, in world space.
  const slot = (() => {
    const lx = 0, lz = 0.98, c = Math.cos(GARDEN.ry), sn = Math.sin(GARDEN.ry);
    const x = GARDEN.x + lx * c + lz * sn, z = GARDEN.z - lx * sn + lz * c;
    return new THREE.Vector3(x, heightAt(GARDEN.x, GARDEN.z) + TABLE_TOP + 0.009, z);
  })();
  let spin = 0;
  const render = () => {
    hud.clearIcon(PAD_SLOT);
    if (state === 'held') hud.setIcon(PAD_SLOT, icon);
    hud.setName(PAD_SLOT, state === 'held' ? 'Game Controller' : '');
    pad.visible = state === 'dropped' || state === 'placed';
    glow.visible = state === 'dropped';
    pad.scale.setScalar(state === 'dropped' ? 2.2 : 1.6);
    shellMat.emissiveIntensity = state === 'dropped' ? 0.25 : 0;
    if (state === 'dropped') hover();
    if (state === 'placed') { pad.position.copy(slot); pad.rotation.set(0, GARDEN.ry, 0); }
  };
  render();
  const tmp = new THREE.Vector3();
  const looking = (ray, p, range, r) => {
    tmp.subVectors(p, ray.origin);
    const t = tmp.dot(ray.direction);
    return t > 0 && t < range && ray.distanceSqToPoint(p) < r * r;
  };
  return {
    icon, mesh: pad,
    get has() { return state === 'held'; },
    get thrown() { return state === 'thrown'; },
    setHas(v) { state = v ? 'held' : 'thrown'; render(); },
    get placed() { return state === 'placed'; },
    drop(x, y, z) { if (state !== 'none') return; state = 'dropped'; at = [x, y, z]; settled = false; spin = Math.random() * 6; fall = 1; render(); },
    update(dt) {
      if (state !== 'dropped') return;
      let upstairs = false; // it fell on the stairs and landed on the floor above: worth telling the player
      if (!settled) { const y = at[1]; settled = true; at = restingSpot(...at); upstairs = at[1] - y > 1; } // up on a floor, never in the stairwell or the ground
      time += dt; spin += dt * 0.18; fall = Math.max(0, fall - dt * 2);
      hover();
      return upstairs;
    },
    // A live swap: carry on from where the old version got to.
    restore(o) {
      const p = o?.gnomePad;
      if (!p || !['none', 'dropped', 'held', 'placed', 'thrown'].includes(p.state) || p.state === state) return;
      const ok = Array.isArray(p.at) && p.at.length === 3 && p.at.every(Number.isFinite);
      if (p.state === 'dropped' && !ok) return;
      state = p.state; at = ok ? p.at : null; settled = false; render();
    },
    lookPickup(ray) { return state === 'dropped' && looking(ray, pad.position, 3.5, 0.5); },
    take(select = true) { if (state !== 'dropped') return false; state = 'held'; render(); if (select) hud.select(PAD_SLOT); return true; },
    // Walked over once it has landed? Then it is picked up, leaving whatever is in the hand there.
    walkOver(p, feetY) {
      if (state !== 'dropped' || fall > 0 || !settled || Math.hypot(p.x - at[0], p.z - at[2]) > 1.3 || Math.abs(feetY - at[1]) > 2 || !hud.canPickUp('s7')) return false;
      return this.take(false);
    },
    // Aim at the controller's own carved slot, so the other four symbols can
    // still show their requirement labels while the controller is held.
    lookTable(ray) {
      if (state !== 'held') return false;
      tmp.subVectors(slot, ray.origin);
      const t = tmp.dot(ray.direction);
      return t > 0 && t < 3.5 && ray.distanceSqToPoint(slot) < 0.3 * 0.3;
    },
    place() { if (state !== 'held') return false; state = 'placed'; render(); return true; },
    reset() { state = 'none'; at = null; render(); },
    save: () => ({ gnomePad: { state, at } }),
  };
}
