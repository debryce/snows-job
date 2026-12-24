import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tex } from './townkit.js';
import { inked } from './factory.js';

// The backyard door between Santa's living room and his yard. It exists twice (one leaf in each world),
// but both share one open/shut state, toggled with E. Each leaf is detailed on both faces:
// wooden planks, iron straps with rivets, a gold ring knocker and keyhole plate.

const grain = tex(64, 256, (g, w, h) => {
  g.fillStyle = '#7a4a2a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) {
    g.strokeStyle = i % 2 ? 'rgba(60,30,12,0.35)' : 'rgba(150,95,55,0.3)'; g.lineWidth = 1 + (i % 3);
    const x = Math.random() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 6, h / 3, x - 6, h * 2 / 3, x + 2, h); g.stroke();
  }
  g.fillStyle = 'rgba(40,20,8,0.6)'; g.beginPath(); g.ellipse(w * 0.6, h * 0.4, 4, 9, 0, 0, Math.PI * 2); g.fill();
});
const MATS = {
  wood: new THREE.MeshStandardMaterial({ map: grain, roughness: 0.85 }),
  iron: new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: 0.5, metalness: 0.6 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xf2c443, metalness: 0.6, roughness: 0.3 }),
};

export const yardDoor = {
  open: false, a: 0, hinges: [],
  set(a) {
    this.a = a; const e = a * a * (3 - 2 * a) * Math.PI * 0.5;
    for (const { g, base, dir } of this.hinges) g.rotation.y = base + e * dir;
  },
  step(dt) {
    const to = this.open ? 1 : 0;
    if (this.a === to) return;
    this.set(to > this.a ? Math.min(to, this.a + dt / 0.6) : Math.max(to, this.a - dt / 0.7));
  },
  toggle() { this.open = !this.open; },
  snap(open) { this.open = !!open; this.set(this.open ? 1 : 0); },
};

// The door between the office and the spare bedroom (santabedroom.js): the same kind, with its own open/shut state.
export const bedroomDoor = { ...yardDoor, hinges: [] };

// A leaf `w` wide and `top` tall, hinged at x = 0 and reaching toward +x, `d` thick, centred on z = 0.
// With `arch`, the top is a half circle. Added to `parent` at `pos`; dir picks the swing direction.
export function addYardLeaf(parent, { w, top, arch = false, d = 0.16 }, pos, base, dir, door = yardDoor) {
  const wood = [], iron = [], gold = [];
  const put = (list, geo, x, y, z, rx = 0, rz = 0) => {
    geo = geo.index ? geo.toNonIndexed() : geo;
    if (rx) geo.rotateX(rx); if (rz) geo.rotateZ(rz);
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    list.push(geo.translate(x, y, z));
  };
  const r = w / 2, spring = arch ? top - r : top;
  const heightAt = (x) => arch ? spring + Math.sqrt(Math.max(0, r * r - (x - r) * (x - r))) : top;
  // Planks, each cut to the arch.
  const N = 6, PW = w / N;
  for (let i = 0; i < N; i++) {
    // Each plank's top follows the arch curve exactly, so there are no steps or gaps at the top.
    const x0 = i * PW, x1 = x0 + PW, a = x0 + 0.0175, b = x1 - 0.0175, sh = new THREE.Shape();
    sh.moveTo(a, 0); sh.lineTo(b, 0);
    const S = 8;
    for (let k = 0; k <= S; k++) { const x = b + (a - b) * k / S; sh.lineTo(x, heightAt(x)); }
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -d / 2);
    // Grain runs up each plank: u across it, v up the door.
    const P = geo.attributes.position, U = geo.attributes.uv;
    for (let k = 0; k < P.count; k++) U.setXY(k, (P.getX(k) - a) / (b - a), P.getY(k) / top);
    put(wood, geo, 0, 0, 0);
  }
  // A dark board inside the planks, so nothing shows through the seams between them.
  {
    const i = 0.02, sh = new THREE.Shape(), S = 24;
    sh.moveTo(i, i); sh.lineTo(w - i, i);
    for (let k = 0; k <= S; k++) { const x = w - i - (w - 2 * i) * k / S; sh.lineTo(x, heightAt(x) - i); }
    sh.closePath();
    put(iron, new THREE.ExtrudeGeometry(sh, { depth: d - 0.06, bevelEnabled: false }), 0, 0, -d / 2 + 0.03);
  }
  for (const f of [-1, 1]) {
    const z = f * (d / 2 + 0.02);
    // Iron straps with rivets, plus a curved strap following the arch.
    for (const y of [0.5, top * 0.48, spring - 0.25]) {
      put(iron, new THREE.BoxGeometry(w - 0.1, 0.13, 0.04), w / 2, y, z);
      for (let k = 0; k < 7; k++) put(iron, new THREE.SphereGeometry(0.04, 6, 4), 0.15 + k * (w - 0.3) / 6, y, z + f * 0.025);
    }
    if (arch) put(iron, new THREE.TorusGeometry(r - 0.16, 0.045, 5, 20, Math.PI), r, spring, z);
    // Hinge straps reaching across from the hinge side, with a pointed end.
    for (const y of [0.9, spring - 0.6]) {
      put(iron, new THREE.BoxGeometry(0.9, 0.1, 0.04), 0.45, y, z + f * 0.01);
      put(iron, new THREE.ConeGeometry(0.08, 0.18, 4), 0.98, y, z + f * 0.01, 0, -Math.PI / 2);
    }
    // Gold ring knocker on a round boss, and a keyhole plate below it.
    put(gold, new THREE.CylinderGeometry(0.12, 0.12, 0.05, 12), w - 0.38, 1.75, z + f * 0.02, Math.PI / 2);
    put(gold, new THREE.TorusGeometry(0.14, 0.025, 6, 14), w - 0.38, 1.6, z + f * 0.06);
    put(gold, new THREE.BoxGeometry(0.12, 0.24, 0.03), w - 0.38, 1.22, z + f * 0.01);
    put(iron, new THREE.BoxGeometry(0.03, 0.08, 0.02), w - 0.38, 1.2, z + f * 0.03);
  }
  const g = new THREE.Group();
  g.position.copy(pos);
  g.add(inked(mergeGeometries(wood), MATS.wood, 0.025), inked(mergeGeometries(iron), MATS.iron, 0.012), inked(mergeGeometries(gold), MATS.gold, 0.012));
  parent.add(g);
  door.hinges.push({ g, base, dir });
  door.set(door.a);
  return g;
}
