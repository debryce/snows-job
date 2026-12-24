import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makePad } from './gnomepad.js';
import { gumdropGeo, gumdropMat } from './gumdrop.js';
import { makeFannyPack } from './fannypack.js';
import { tooth as makeTooth } from './helditems.js';
import { clothesSlot, clothesModel } from './clothes.js';
import { PAPER_GOAL } from './wrapping.js';
import { hasWeaponModel, weaponDisplay, weaponLift } from './weaponmodels.js';
import { groundGlow, shownName } from './rarity.js';
import { plainId, pieceLevel } from './gearstats.js';
import { playWhoosh, playStep, playCarrotPickup } from './sound.js';

// Things the player has thrown out of the inventory. They fly, land, then hover and turn until they're picked up
// by walking over them (or with E from a short distance).
// `items` maps an inventory id to { icon, name, have(), take(n), give(n) }; `world` gives { groundAt, pushOut }.
const SIZE = 0.46, THICK = 0.05, LAYERS = 8, REACH = 3.4, MERGE = 0.9;

// The inked icon cut out as a thick solid: a stack of see-through-edged layers.
const slabGeo = mergeGeometries(Array.from({ length: LAYERS }, (_, i) =>
  new THREE.PlaneGeometry(SIZE, SIZE).translate(0, 0, (i / (LAYERS - 1) - 0.5) * THICK)));
const slabMat = (map) => new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.18 });

export function createThrown(scene, items, world, saved) {
  const lying = [], mats = new Map(), tmp = new THREE.Vector3();
  const hideFromZones = (o) => { o.userData.castleInterior = true; o.userData.noMap = true; o.traverse((c) => { c.userData.noInk = true; }); return o; };
  // One hidden slab, so its shader is ready before the first throw.
  const blank = new THREE.CanvasTexture(document.createElement('canvas')); blank.image.width = blank.image.height = 4; blank.colorSpace = THREE.SRGBColorSpace;
  const warm = hideFromZones(new THREE.Mesh(slabGeo, slabMat(blank))); warm.visible = false; warm.userData.castleInterior = false; warm.userData.anyZone = true; scene.add(warm);
  for (const id of ['b:Candy Cane', 's7']) warm.add(hideFromZones(groundGlow(id)));
  for (const name of ['Eggnog Potion', 'Bag of Candy']) warm.add(hideFromZones(weaponDisplay(name)));

  function model(id, n = 1) {
    const g = new THREE.Group();
    if (id === 's7') { const pad = makePad(); pad.scale.setScalar(2.2); pad.rotation.x = 0.45; g.add(pad); } else if (id === 's3') {
      // The same curved fang as in the hand, big and tipped over so its turning shows.
      const fang = makeTooth(), black = new THREE.MeshBasicMaterial({ color: 0x17191d, side: THREE.BackSide }), parts = [];
      fang.traverse((o) => { if (o.isMesh) parts.push(o); });
      for (const o of parts) {
        if (o.material.isMeshStandardMaterial) { o.material.emissive.set(0xfff0c8); o.material.emissiveIntensity = 0.22; } // findable in his dark cave
        const ink = new THREE.Mesh(o.geometry, black); ink.scale.setScalar(1.08); o.add(ink);
      }
      fang.scale.setScalar(3.4); fang.position.set(0.16, -0.2, 0); fang.rotation.z = 0.5; g.add(fang);
    } else if (id === 'b:Golden Gumdrop') {
      const geo = gumdropGeo().translate(0, -0.44, 0), m = new THREE.Mesh(geo, gumdropMat());
      const ink = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x17120a, side: THREE.BackSide })); ink.scale.setScalar(1.07);
      m.add(ink); m.scale.setScalar(0.38); g.add(m);
    } else if (id === 'b:Fanny Pack') { const pack = makeFannyPack(); pack.scale.setScalar(1.5); g.add(pack); }
    else if (clothesSlot(id)) g.add(clothesModel(id.slice(2), 0.66));
    else if (hasWeaponModel(id)) g.add(weaponDisplay(id.slice(2)));
    else {
      if (!mats.has(id)) { const t = new THREE.TextureLoader().load(items[id].icon); t.colorSpace = THREE.SRGBColorSpace; mats.set(id, slabMat(t)); }
      g.add(new THREE.Mesh(slabGeo, mats.get(id)));
    }
    const glow = id === 's6' && n < PAPER_GOAL ? null : groundGlow(id); // scraps of wrapping paper don't shine, only the whole sheet
    if (glow) { g.add(glow); g.userData.glow = glow; glow.visible = false; }
    return hideFromZones(g);
  }
  // The glow lies on the ground itself, sloping with it, while the item bobs and turns above. It opens up on landing.
  const tilt = new THREE.Quaternion(), slope = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function layGlow(it, dt) {
    const glow = it.g.userData.glow;
    if (!glow) return;
    glow.visible = it.landed;
    if (!it.landed) return;
    if (!it.slope) {
      const at = (x, z) => world.groundAt(tmp.set(it.p.x + x, it.p.y + 0.1, it.p.z + z), it.zone), R = 0.4;
      const lean = (a, b) => { const k = (a - b) / (2 * R); return Math.abs(k) < 0.7 ? k : 0; }; // a step or ledge, not a slope
      it.slope = new THREE.Quaternion().setFromUnitVectors(up, slope.set(lean(at(-R, 0), at(R, 0)), 1, lean(at(0, -R), at(0, R))).normalize());
      it.open = 0;
    }
    it.open = Math.min(1, it.open + dt * 4);
    glow.scale.setScalar(Math.max(0.01, 1 - (1 - it.open) ** 3));
    glow.position.y = it.p.y - it.g.position.y;
    glow.quaternion.copy(tilt.copy(it.g.quaternion).invert()).multiply(it.slope);
  }
  function add(id, n, zone, x, y, z, v = null, level = 1) { // level: for clothes and weapons, which each have their own
    const g = model(id, n); scene.add(g);
    const it = { id, n, level, zone, p: new THREE.Vector3(x, y, z), v: v || new THREE.Vector3(), landed: false, g, t: Math.random() * 6 };
    g.position.copy(it.p); g.visible = false;
    lying.push(it);
    return it;
  }
  const remove = (it) => { const i = lying.indexOf(it); if (i >= 0) lying.splice(i, 1); it.g.removeFromParent(); };
  const pickUp = (it) => { if (!world.canPickUp(it.id, it.n)) return; remove(it); world.withPiece(it.id, it.level, () => items[it.id].give(it.n)); playCarrotPickup(); };
  const load = (s) => {
    if (!Array.isArray(s?.thrown)) return;
    for (const a of s.thrown) {
      if (!Array.isArray(a) || !items[a[0]] || !Number.isInteger(a[1]) || a[1] < 1 || !a.slice(3, 6).every(Number.isFinite) || a.length < 6) continue;
      const n = a[0] === 'b:Bag of Candy' && s.candyBag20 !== true ? 20 : a[1]; // older saves had one unlimited bag
      // Older saves had one level for every piece of a name: it belongs to this one if the player isn't carrying any.
      const old = s.gearLevels?.[a[0].slice(2)], mine = [...(s.invLayout || []), ...Object.values(s.worn || {})].includes(a[0]);
      add(a[0], n, a[2], a[3], a[4], a[5], null, Number.isInteger(a[6]) ? a[6] : Number.isInteger(old) && !mine ? old : 1);
    }
  };
  load(saved);

  function fly(it, dt) {
    const steps = Math.max(1, Math.ceil(dt / 0.02)), h = dt / steps;
    for (let i = 0; i < steps && !it.landed; i++) {
      it.v.y -= 14 * h;
      it.p.addScaledVector(it.v, h);
      const x = it.p.x, z = it.p.z;
      world.pushOut(it.p, 0.15, it.zone);
      if (Math.hypot(it.p.x - x, it.p.z - z) > 0.001) { it.v.x *= 0.3; it.v.z *= 0.3; } // bumped into something
      const gy = world.groundAt(it.p, it.zone);
      if (it.zone === 'surface' && it.p.y < -3) { it.zone = 'below'; return; } // down the shaft
      if (it.p.y <= gy) {
        it.p.y = gy;
        if (it.v.y < -3.5) { it.v.set(it.v.x * 0.4, -it.v.y * 0.25, it.v.z * 0.4); playStep(0.4); } else {
          it.landed = true;
          // Joins a pile of the same thing.
          const pile = lying.find((o) => o !== it && o.landed && o.id === it.id && o.level === it.level && o.zone === it.zone && o.p.distanceTo(it.p) < MERGE);
          if (pile) { pile.n += it.n; remove(it); }
          else {
            // Different pickups should remain individually visible. This matters most for a
            // death burst, where many things begin at the same point and may hit the same wall.
            for (let tries = 0; tries < 8; tries++) {
              const near = lying.find((o) => o !== it && o.landed && o.zone === it.zone && o.p.distanceTo(it.p) < 0.72);
              if (!near) break;
              let dx = it.p.x - near.p.x, dz = it.p.z - near.p.z, d = Math.hypot(dx, dz);
              if (d < 0.01) { const a = it.t + tries * 2.4; dx = Math.cos(a); dz = Math.sin(a); d = 1; }
              it.p.x += dx / d * (0.76 - Math.min(d, 0.7));
              it.p.z += dz / d * (0.76 - Math.min(d, 0.7));
              world.pushOut(it.p, 0.15, it.zone);
              it.p.y = world.groundAt(tmp.set(it.p.x, it.p.y + 0.1, it.p.z), it.zone);
            }
          }
        }
      }
    }
  }

  return {
    // Launch a pickup created by the world rather than removed from inventory.
    // hold: seconds it stays lying there before walking over it picks it up, so the player gets to see it.
    spawn(id, n, zone, position, velocity, hold = 0, level = 1) {
      if (!items[id] || !position) return false;
      add(id, Math.max(1, n | 0), zone, position.x, position.y, position.z, velocity?.clone?.() || new THREE.Vector3(), level).hold = hold;
      playWhoosh(); return true;
    },
    // Quietly set something down; it drops onto whatever is below.
    place(id, zone, x, y, z, turn = 0, count = 1) { add(id, count, zone, x, y, z).g.rotation.y = turn; },
    // Throw an exact number of an item from the player's eyes along where they look.
    toss(piece, count, eye, dir, zone) {
      const id = plainId(piece), level = pieceLevel(piece);
      const item = items[id], have = item?.have() || 0;
      if (have < 1) return false;
      const n = Math.max(1, Math.min(have, count | 0));
      world.withPiece(id, level, () => item.take(n));
      const v = dir.clone().multiplyScalar(5.5); v.y += 2;
      add(id, n, zone, eye.x, eye.y - 0.25, eye.z, v, level);
      playWhoosh();
      return true;
    },
    look(ray, zone) {
      let best = null, bt = REACH;
      for (const it of lying) {
        if (it.zone !== zone || !it.landed) continue;
        const t = tmp.subVectors(it.g.position, ray.origin).dot(ray.direction);
        if (t > 0 && t < bt && ray.distanceSqToPoint(it.g.position) < 0.45 * 0.45) { best = it; bt = t; }
      }
      return best;
    },
    label: (it) => shownName(items[it.id].name) + (it.n > 1 ? ` x${it.n}` : ''),
    pick: pickUp,
    clear() { for (const it of [...lying]) remove(it); },
    // The furniture there has changed: everything there is set down on clear floor close to where it was, each thing
    // on a spot of its own, so nothing ends up behind furniture or hidden inside something else.
    // clear(p, taken) moves a point to the nearest free spot, away from the points in taken.
    resettle(zone, clear) {
      const taken = [];
      for (const it of lying) {
        if (it.zone !== zone) continue;
        clear(it.p, taken); taken.push(it.p);
        it.p.y = world.groundAt(tmp.set(it.p.x, 0.1, it.p.z), zone);
        it.v.set(0, 0, 0); it.landed = true; it.slope = null;
      }
    },
    has: (id) => lying.some((it) => it.id === id),
    forget(id) { for (const it of lying.filter((o) => o.id === id)) remove(it); },
    update(dt, zone, player, feetY) {
      for (const it of [...lying]) {
        it.g.visible = it.zone === zone;
        if (it.zone !== zone) continue;
        if (!it.landed) fly(it, dt);
        if (!lying.includes(it)) continue; // it may just have joined a nearby pile
        it.t += dt;
        it.g.position.copy(it.p); it.g.position.y += (hasWeaponModel(it.id) ? weaponLift(it.id) : clothesSlot(it.id) ? 0.5 : 0.36) + (it.landed ? Math.sin(it.t * 2.2) * 0.06 : 0);
        it.g.rotation.y += dt * (!it.landed ? (it.id === 's3' ? 9 : 1.4) : it.id === 's3' ? 1.3 : hasWeaponModel(it.id) ? 0.6 : 0.18);
        layGlow(it, dt);
        if (it.landed && it.hold > 0) it.hold -= dt;
        else if (it.landed && player && Math.hypot(player.x - it.p.x, player.z - it.p.z) < 1.15 && Math.abs(feetY - it.p.y) < 2) pickUp(it);
      }
    },
    // A live swap: carry on from where the old version got to.
    restore(s) { if (!Array.isArray(s?.thrown)) return; for (const it of [...lying]) remove(it); load(s); },
    save: () => ({ thrown: lying.map((it) => [it.id, it.n, it.zone, ...it.p.toArray().map((v) => +v.toFixed(2)), it.level]) }),
  };
}
