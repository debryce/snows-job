import * as THREE from 'three';
import { createBatch } from './gfx.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wobble } from './townkit.js';
import { playChew } from './sound.js';
import { createPotionPopup } from './potionpopup.js';

// Pieces of candy lying about on the snow all over the globe. Walking over one eats it: some health and some stamina
// back. A piece is left alone while the player doesn't need it, and an eaten one turns up somewhere else later.
const COUNT = 30, HEAL = 12, STAMINA = 30, REACH = 1.1, APART = 8, REFILL = 25; // REFILL: seconds between new pieces

const col = (hex) => new THREE.Color(hex);
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
// One part of a candy: every corner coloured by where it is, then put in its place.
function part(geo, colorAt, at = [0, 0, 0], turn = [0, 0, 0]) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) colorAt(p.getX(i), p.getY(i), p.getZ(i)).toArray(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv');
  return g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).setPosition(...at));
}
const lathe = (pts, n) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(18), n);

function peppermint() {
  const red = col(0xe02638), white = col(0xfff8f0);
  const disc = lathe([[0.001, -0.045], [0.11, -0.05], [0.17, -0.035], [0.185, 0], [0.17, 0.035], [0.11, 0.05], [0.001, 0.045]], 96);
  return [part(wobble(disc, 0.006, 11), (x, y, z) => (Math.sin((Math.atan2(z, x) + Math.hypot(x, z) * 7) * 6) > 0 ? red : white), [0, 0.06, 0], [0.12, 0, 0.08])];
}
function gumdrop() {
  const deep = col(0x1f8f3a), light = col(0x6fe06a), sugar = col(0xf4fff0);
  const drop = lathe([[0.001, 0], [0.12, 0], [0.15, 0.02], [0.145, 0.08], [0.115, 0.16], [0.06, 0.215], [0.001, 0.23]], 40);
  return [part(wobble(drop, 0.012, 23), (x, y, z) => (hash(x, y, z) > 0.72 ? sugar : deep.clone().lerp(light, y / 0.23)), [0, -0.01, 0])];
}
function wrapped(main, stripe) {
  const a = col(main), b = col(stripe), out = [];
  out.push(part(wobble(new THREE.SphereGeometry(0.115, 40, 24), 0.01, 31), (x, y, z) => (Math.sin(x * 62 + Math.atan2(z, y) * 1) > 0.35 ? b : a), [0, 0.105, 0]));
  for (const s of [-1, 1]) { // the twisted ends of the wrapper, pleated like a little fan
    const fan = new THREE.CylinderGeometry(0.105, 0.018, 0.12, 36, 4, true), p = fan.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const an = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + Math.sin(an * 9) * 0.16 * (p.getY(i) / 0.12 + 0.5);
      p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k * 0.5);
    }
    fan.computeVertexNormals();
    out.push(part(fan, (x, y, z) => (Math.sin(Math.atan2(z, x) * 9) > 0 ? a : b), [s * 0.165, 0.1, 0], [0, 0, -s * Math.PI / 2]));
  }
  return out;
}
function cane() {
  const red = col(0xe02638), white = col(0xfff8f0), pts = [];
  for (let i = 0; i <= 6; i++) pts.push(new THREE.Vector3(0.07, 0, 0.24 - i * 0.055));
  for (let i = 1; i <= 7; i++) { const t = i / 7 * Math.PI * 1.05; pts.push(new THREE.Vector3(Math.cos(t) * 0.075 - 0.005, 0, -0.09 - Math.sin(t) * 0.085)); }
  const path = new THREE.CatmullRomCurve3(pts), geo = new THREE.TubeGeometry(path, 110, 0.032, 14), twist = [];
  const flat = geo.toNonIndexed().attributes.uv;
  for (let i = 0; i < flat.count; i++) twist.push(Math.sin((flat.getX(i) * 7 + flat.getY(i)) * Math.PI * 2) > 0 ? red : white);
  let n = 0;
  const out = [part(geo, () => twist[n++], [0, 0.035, 0])];
  for (const t of [0, 1]) out.push(part(new THREE.SphereGeometry(0.0325, 14, 10), () => (t ? red : white), path.getPointAt(t).setY(0.035).toArray()));
  return out;
}
const KINDS = [peppermint, gumdrop, () => wrapped(0x2f7df0, 0xffe066), () => wrapped(0xf0479a, 0xfff4fa), cane];

export function createGroundCandy(scene, hud, heightAt, findSpot, saved) {
  const popup = createPotionPopup();
  const group = new THREE.Group(); group.name = 'groundCandy'; group.userData.noMap = true; scene.add(group);
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, side: THREE.DoubleSide });
  const ink = new THREE.MeshBasicMaterial({ color: 0x17120f, side: THREE.BackSide });
  // All the pieces are drawn together, and so are their outlines.
  const meshes = KINDS.map((make) => {
    const geo = mergeGeometries(make()), shell = geo.clone(), p = shell.attributes.position, n = shell.attributes.normal;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * 0.012, p.getY(i) + n.getY(i) * 0.012, p.getZ(i) + n.getZ(i) * 0.012);
    return [geo, shell];
  });
  const batches = [createBatch(group, skin), createBatch(group, ink)];
  for (const pair of meshes) pair.forEach((g, i) => batches[i].know(g));
  let lying = [], filled = false, wait = REFILL;
  const dummy = new THREE.Object3D();
  const redraw = () => {
    for (const c of lying) {
      dummy.position.set(c.x, c.y, c.z); dummy.rotation.set(0, c.x * 7 + c.z * 3, 0); dummy.scale.setScalar(1.25); dummy.updateMatrix();
      meshes[c.kind].forEach((g, i) => batches[i].put(g, dummy.matrix));
    }
    for (const b of batches) b.done();
  };
  const put = (kind, x, z) => lying.push({ kind, x, z, y: heightAt(x, z) });
  const load = (s) => {
    if (!Array.isArray(s?.groundCandy)) return;
    lying = [];
    for (const c of s.groundCandy.slice(0, COUNT)) if (Array.isArray(c) && c.every(Number.isFinite) && c.length === 3 && KINDS[c[0]]) put(...c);
    filled = s.groundCandyFilled === true;
    redraw();
  };
  load(saved);

  return {
    // p: the player's position out on the surface, or null when they're elsewhere or can't eat.
    update(dt, p, feetY, onSurface) {
      group.visible = onSurface;
      if (!onSurface) return;
      wait -= dt;
      if (lying.length < COUNT && (!filled || wait <= 0)) { // one try a frame, so it never holds the game up
        const at = findSpot();
        if (at && !lying.some((c) => Math.hypot(c.x - at.x, c.z - at.z) < APART) && !(p && filled && Math.hypot(p.x - at.x, p.z - at.z) < 25)) {
          put(Math.floor(Math.random() * KINDS.length), at.x, at.z); wait = REFILL; redraw();
        }
      }
      if (lying.length >= COUNT) filled = true;
      if (!p || hud.health <= 0 || (hud.health >= hud.maxHealth && hud.stamina > hud.staminaMax * 0.7)) return;
      const i = lying.findIndex((c) => Math.hypot(p.x - c.x, p.z - c.z) < REACH && Math.abs(feetY - c.y) < 1.5);
      if (i < 0) return;
      lying.splice(i, 1); wait = Math.max(wait, REFILL); redraw();
      const healthBefore = hud.health;
      hud.setHealth(hud.health + HEAL); hud.setStamina(hud.stamina + STAMINA);
      const healed = Math.round(hud.health - healthBefore);
      if (healed > 0) popup.health('Candy', healed); // already at full health: no card
      playChew(); setTimeout(playChew, 170);
    },
    restore: load,
    save: () => ({ groundCandy: lying.map((c) => [c.kind, +c.x.toFixed(2), +c.z.toFixed(2)]), groundCandyFilled: filled }),
  };
}
