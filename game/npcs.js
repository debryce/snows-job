import { ahead } from './ahead.js';
import * as THREE from 'three';
import { outlineHeld } from './hand.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The snowman townsfolk. The first eleven are built from drawings
// (shopkeeper, post-office-guy, mayor, user-me, earl, mary, albert, pat-kid, sam, sad-mf, jebediah);
// the rest are made-up neighbours so the town feels lived in.

const M = (color, rough = 0.9) => new THREE.MeshStandardMaterial({ color, roughness: rough });
const snow = M(0xf4f8ff, 0.95), coal = M(0x1a1a1a, 0.6), carrot = M(0xf07a12, 0.6), wood = M(0x6b4a32);
const mats = new Map();
const C = (hex) => { if (!mats.has(hex)) mats.set(hex, M(hex, 0.85)); return mats.get(hex); };

const lumpy = (geo, amount, seed) => {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 7 + seed) * Math.sin(v.y * 6 + seed * 2) + 0.6 * Math.sin(v.z * 9 + v.x * 3 + seed * 3);
    v.multiplyScalar(1 + n * amount);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
};
const onSphere = (r, yaw, pitch) =>
  new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(r);
const mesh = (geo, mat, parent, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
};
const stickGeo = (len, r) => {
  const g = new THREE.CylinderGeometry(r * 0.7, r, len, 6);
  g.rotateZ(-Math.PI / 2);
  g.translate(len / 2, 0, 0);
  return g;
};

function buildSnowman(d, seed) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  let y = 0;
  const balls = d.balls.map(([r, sx, sy], i) => {
    const cy = y + r * sy * (i ? 0.78 : 1);
    const b = mesh(lumpy(new THREE.SphereGeometry(r, 28, 18), 0.05, seed + i * 1.7), snow, body, Math.sin(seed + i) * 0.03, cy, 0);
    b.scale.set(sx, sy, sx * 0.95);
    b.rotation.z = Math.sin(seed * 3 + i) * 0.06;
    y = cy + r * sy * 0.82;
    return { b, r, sx, sy, cy };
  });
  const H = balls[balls.length - 1];
  const torso = balls.length > 2 ? balls[balls.length - 2] : balls.length === 2 ? balls[0] : H;
  const head = new THREE.Group();
  head.position.copy(H.b.position);
  head.rotation.z = Math.sin(seed * 5) * 0.06;
  body.add(head);
  const hr = H.r * H.sx, top = H.r * H.sy;
  const fy = d.faceLow ? -0.15 : 0.1; // face pitch offset

  // Face.
  for (const s of [-1, 1]) {
    const e = mesh(new THREE.SphereGeometry(hr * (d.bigEyes ? 0.14 : 0.1) * (s > 0 ? 1 : 0.9), 10, 8), coal, head);
    e.position.copy(onSphere(hr, s * 0.34, fy + 0.22));
    e.scale.set(1, 1.2, 0.6);
  }
  if (d.nose !== 'none') {
    const len = { long: 0.55, stub: 0.13, carrot: 0.3 }[d.nose || 'carrot'] * hr * 1.6;
    const ng = lumpy(new THREE.ConeGeometry(hr * 0.13, len, 10, 3), 0.08, seed);
    ng.translate(0, len / 2, 0);
    const n = mesh(ng, carrot, head);
    n.position.copy(onSphere(hr * 0.92, 0.04, fy));
    n.rotation.set(Math.PI / 2, 0, d.noseTurn ?? -0.35);
  }
  // Sad brows: little coal dashes over the eyes, raised at the inner ends.
  if (d.brows === 'sad') for (const s of [-1, 1]) {
    const b = mesh(new THREE.CapsuleGeometry(hr * 0.035, hr * 0.2, 3, 6).rotateZ(Math.PI / 2), coal, head);
    b.position.copy(onSphere(hr * 1.01, s * 0.33, fy + 0.45));
    b.rotation.order = 'YXZ';
    b.rotation.set(-(fy + 0.45), s * 0.33, -s * 0.45); // follow the head's curve, outer ends drooping
  }
  const mouth = d.mouth || 'smile';
  for (let k = -2; k <= 2; k++) {
    const curve = mouth === 'smile' ? -Math.abs(k) * -0.05 : mouth === 'frown' ? Math.abs(k) * -0.05 : 0;
    const dot = mesh(new THREE.SphereGeometry(hr * 0.06, 8, 6), coal, head);
    dot.position.copy(onSphere(hr, k * 0.17, fy - 0.3 + curve - (mouth === 'smile' ? 0.1 : 0)));
  }

  // Hair and beard.
  if (d.hair) {
    const hm = C(d.hair.color);
    // A solid layer of hair over the whole top and back of the head, stopping just above the eyes.
    const base = mesh(lumpy(new THREE.SphereGeometry(hr * 1.05, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), 0.03, seed), hm, head);
    base.rotation.x = -0.4;
    if (d.hair.style === 'flattop') {
      const ft = mesh(lumpy(new THREE.CylinderGeometry(hr * 0.92, hr * 0.98, top * 0.5, 16), 0.05, seed), hm, head, 0, top * 0.78, -0.02);
      ft.rotation.z = 0.05;
      mesh(new THREE.BoxGeometry(hr * 0.18, hr * 0.7, hr * 0.3), hm, head, -hr * 0.9, top * 0.2, 0);
    } else if (d.hair.style !== 'slick') {
      // Curly (lots of tight blobs on top) or shaggy (bigger blobs hanging down the sides).
      const shaggy = d.hair.style === 'shaggy', n = (shaggy ? 18 : 14) * (d.hair.size < 1 ? 2 : 1);
      for (let i = 0; i < n; i++) {
        const a = i * 2.39996 + seed, up = shaggy ? 0.15 + (i % 5) * 0.2 : 0.55 + (i % 4) * 0.25;
        if (shaggy && Math.cos(a) > 0.55 && up < 0.7) continue; // keep the face clear
        const blob = mesh(lumpy(new THREE.SphereGeometry(hr * (shaggy ? 0.32 : 0.27) * (d.hair.size ?? 1), 8, 6), 0.1, i), hm, head);
        blob.position.copy(onSphere(hr * 0.98, a, up));
      }
      for (let i = 0; i < 6; i++) { // clumps over the crown too
        const blob = mesh(lumpy(new THREE.SphereGeometry(hr * (shaggy ? 0.32 : 0.27) * (d.hair.size ?? 1), 8, 6), 0.1, i + 40), hm, head);
        blob.position.copy(onSphere(hr * 1.0, i * 1.047 + seed, 1.25));
      }
    }
  }
  if (d.beard) {
    // A short, full beard along the jaw and chin, up into sideburns, leaving the mouth clear.
    const bm = C(d.beard);
    const beard = mesh(lumpy(new THREE.SphereGeometry(hr * 1.04, 22, 10, Math.PI * 0.02, Math.PI * 0.96, Math.PI * 0.6, Math.PI * 0.32), 0.04, seed), bm, head);
    beard.rotation.y = 0;
    for (const s of [-1, 1]) {
      const sb = mesh(lumpy(new THREE.SphereGeometry(hr * 1.04, 8, 8, Math.PI * (s < 0 ? 0.02 : 0.83), Math.PI * 0.15, Math.PI * 0.3, Math.PI * 0.35), 0.03, seed + s), bm, head);
      sb.rotation.y = 0;
    }
    // Moustache.
    const mo = mesh(lumpy(new THREE.CapsuleGeometry(hr * 0.07, hr * 0.42, 4, 8), 0.05, seed), bm, head);
    mo.position.copy(onSphere(hr * 1.0, 0, fy - 0.16));
    mo.rotation.z = Math.PI / 2;
    if (d.name === 'Mayor') mo.userData.noInk = true; // its ink showed as a ring around his mouth
  }
  // Hats.
  if (d.hat) {
    const { type, color = 0x151515, trim = 0xffffff } = d.hat;
    const hm = C(color), hat = new THREE.Group();
    hat.position.y = top * 0.72;
    hat.rotation.z = Math.sin(seed * 7) * 0.12;
    head.add(hat);
    if (type === 'top') {
      mesh(lumpy(new THREE.CylinderGeometry(hr * 1.3, hr * 1.25, 0.03, 24), 0.04, seed), hm, hat);
      mesh(lumpy(new THREE.CylinderGeometry(hr * 0.85, hr * 0.78, hr * 1.1, 24), 0.04, seed + 1), hm, hat, 0, hr * 0.55, 0);
      mesh(new THREE.CylinderGeometry(hr * 0.8, hr * 0.8, hr * 0.18, 24), C(trim), hat, 0, hr * 0.12, 0);
    } else if (type === 'cap') {
      mesh(new THREE.SphereGeometry(hr * 0.98, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), hm, hat, 0, -top * 0.1, 0);
      const pivot = new THREE.Group();
      pivot.position.y = -top * 0.08;
      pivot.rotation.y = d.hat.billTurn ?? 0;
      hat.add(pivot);
      const len = d.hat.billLen ?? 1;
      const bill = mesh(new THREE.CylinderGeometry(hr * 0.75, hr * 0.75, 0.03, 20, 1, false, -Math.PI / 2, Math.PI), hm, pivot, 0, 0, hr * 0.5);
      bill.scale.z = len;
      bill.rotation.x = 0.1;
    } else if (type === 'beanie') {
      mesh(lumpy(new THREE.SphereGeometry(hr * 1.02, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0.05, seed), hm, hat, 0, -top * 0.2, 0);
      const cuff = mesh(new THREE.TorusGeometry(hr * 0.97, hr * 0.12, 8, 24), hm, hat, 0, -top * 0.2, 0);
      cuff.rotation.x = Math.PI / 2;
      if (d.hat.pom) mesh(lumpy(new THREE.SphereGeometry(hr * 0.24, 10, 8), 0.15, seed), C(d.hat.pom), hat, 0, hr * 0.85, 0);
    } else if (type === 'bowler') {
      mesh(new THREE.CylinderGeometry(hr * 0.9, hr * 0.9, 0.025, 20), hm, hat);
      mesh(new THREE.SphereGeometry(hr * 0.6, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), hm, hat);
    } else if (type === 'tall') {
      // Mary's tall beehive of blue curls: solid blue all the way up, covered in round clumps.
      hat.rotation.z *= 0.3;
      const base = mesh(lumpy(new THREE.SphereGeometry(hr * 1.05, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), 0.04, seed), hm, head);
      base.rotation.x = -0.6;
      mesh(lumpy(new THREE.CylinderGeometry(hr * 0.62, hr * 0.75, hr * 2.2, 16, 6), 0.05, seed), hm, hat, 0, hr * 1.0, 0);
      mesh(lumpy(new THREE.SphereGeometry(hr * 0.64, 14, 10), 0.06, seed + 1), hm, hat, 0, hr * 2.1, 0);
      for (let i = 0; i < 34; i++) {
        const yy = (i / 33) * hr * 2.3, a = i * 2.39996 + seed, rr = hr * (0.74 - yy / hr * 0.05);
        mesh(lumpy(new THREE.SphereGeometry(hr * 0.24, 8, 6), 0.1, i), hm, hat, Math.cos(a) * rr, yy, Math.sin(a) * rr);
      }
    } else if (type === 'sunhat') {
      mesh(lumpy(new THREE.CylinderGeometry(hr * 1.7, hr * 1.75, 0.025, 28), 0.05, seed), hm, hat);
      mesh(new THREE.SphereGeometry(hr * 0.75, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), hm, hat);
      const band = mesh(new THREE.TorusGeometry(hr * 0.74, hr * 0.07, 6, 24), C(trim), hat, 0, hr * 0.06, 0);
      band.rotation.x = Math.PI / 2;
      if (d.hat.flower) {
        const fl = new THREE.Group();
        fl.position.set(hr * 0.68, hr * 0.12, hr * 0.3);
        hat.add(fl);
        for (let k = 0; k < 5; k++) mesh(new THREE.SphereGeometry(hr * 0.1, 8, 6), C(d.hat.flower), fl, Math.cos(k * 1.257) * hr * 0.11, Math.sin(k * 1.257) * hr * 0.11, 0);
        mesh(new THREE.SphereGeometry(hr * 0.07, 8, 6), C(trim), fl, 0, 0, hr * 0.03);
        fl.rotation.y = 1.1;
      }
    }
  }

  // Scarf.
  if (d.scarf) {
    const sm = C(d.scarf), ny = (H.cy - H.r * H.sy * 0.7);
    const ring = mesh(lumpy(new THREE.TorusGeometry(hr * 0.85, hr * 0.17, 8, 24), 0.05, seed), sm, body, H.b.position.x, ny, 0);
    ring.rotation.x = Math.PI / 2;
    const tail = mesh(new THREE.BoxGeometry(hr * 0.32, hr * 1.2, hr * 0.08), sm, body, hr * 0.4, ny - hr * 0.6, hr * 0.85);
    tail.rotation.z = 0.12;
    tail.rotation.x = -0.25;
  }

  if (d.necklace) {
    const ny = H.cy - H.r * H.sy * 0.82;
    const bead = new THREE.SphereGeometry(0.03, 8, 6), bm = C(d.necklace), n = 32;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      mesh(bead, bm, body, Math.sin(a) * hr * 0.95, ny - 0.02 - Math.cos(a) * 0.012, Math.cos(a) * hr * 0.95);
    }
  }
  // Buttons and the mayor's suit.
  const tr = torso.r * torso.sx;
  if (torso !== H) {
    for (let k = 0; k < (balls.length === 2 ? 1 : 2); k++) {
      const b = mesh(new THREE.SphereGeometry(tr * 0.08, 8, 6), coal, body);
      b.position.copy(onSphere(tr, Math.sin(seed + k) * 0.06, 0.25 - k * 0.38)).add(torso.b.position);
    }
  }
  if (d.jacket) {
    const jm = C(d.jacket);
    const coat = mesh(new THREE.SphereGeometry(tr * 1.12, 24, 14, Math.PI * 0.6, Math.PI * 1.8, Math.PI * 0.18, Math.PI * 0.66), jm, body);
    coat.position.copy(torso.b.position);
    coat.scale.set(torso.sx, torso.sy, torso.sx);
    coat.material = jm.clone(); coat.material.side = THREE.DoubleSide;
    // White shirt front.
    const shirt = mesh(new THREE.SphereGeometry(tr * 1.01, 16, 10, Math.PI * 0.38, Math.PI * 0.24, Math.PI * 0.15, Math.PI * 0.5), C(0xf6f6f2), body);
    shirt.position.copy(torso.b.position);
    shirt.scale.set(torso.sx, torso.sy, torso.sx);
    // Tie hugging the shirt from the neck down: a knot, then an even blade.
    const tieM = C(d.tie ?? 0x8a1f2b);
    const band = (r, p0, pl, t0, tl) => {
      const m = mesh(new THREE.SphereGeometry(r, 8, 10, Math.PI * (0.5 - p0), Math.PI * pl, Math.PI * t0, Math.PI * tl), tieM, body);
      m.position.copy(torso.b.position);
      m.scale.set(torso.sx, torso.sy, torso.sx);
      return m;
    };
    band(tr * 1.06, 0.05, 0.1, 0.14, 0.07); // knot
    {
      // Blade: narrow under the knot, widening down to a pointed tip, laid on the shirt's curve.
      const r = tr * 1.035, N = 14, pos = [], idx = [];
      const onS = (th, ph) => [-r * Math.cos(ph) * Math.sin(th), r * Math.cos(th), r * Math.sin(ph) * Math.sin(th)];
      const t0 = Math.PI * 0.2, t1 = Math.PI * 0.6, tipStart = 0.84;
      for (let i = 0; i <= N; i++) {
        const u = i / N, th = t0 + (t1 - t0) * u;
        const w = Math.PI * (u < tipStart ? 0.03 + 0.024 * (u / tipStart) : 0.054 * (1 - (u - tipStart) / (1 - tipStart)));
        pos.push(...onS(th, Math.PI / 2 - w), ...onS(th, Math.PI / 2), ...onS(th, Math.PI / 2 + w));
        if (i) for (let c = 0; c < 2; c++) {
          const a = (i - 1) * 3 + c, b = i * 3 + c;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx); g.computeVertexNormals();
      const blade = mesh(g, tieM, body);
      blade.position.copy(torso.b.position);
      blade.scale.set(torso.sx, torso.sy, torso.sx);
    }
  }

  // Arms.
  const arms = d.arms ?? 'sticks';
  const shoulders = [];
  if (arms !== 'none') {
    for (const s of arms === 'one' ? [-1] : [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(s * tr * 0.85 + torso.b.position.x, torso.cy + tr * 0.15, 0);
      if (s < 0) sh.rotation.y = Math.PI;
      body.add(sh);
      if (arms === 'muscle') {
        // Big flexing arms, like Sam's.
        const up = mesh(lumpy(new THREE.CapsuleGeometry(tr * 0.18, tr * 0.6, 4, 8), 0.06, seed), wood, sh, tr * 0.4, 0, 0);
        up.rotation.z = Math.PI / 2;
        mesh(lumpy(new THREE.SphereGeometry(tr * 0.26, 10, 8), 0.06, seed + 2), wood, sh, tr * 0.45, tr * 0.12, 0);
        const fore = mesh(lumpy(new THREE.CapsuleGeometry(tr * 0.15, tr * 0.55, 4, 8), 0.06, seed + 3), wood, sh, tr * 0.85, tr * 0.38, 0);
        fore.rotation.z = 0.15;
        mesh(new THREE.SphereGeometry(tr * 0.17, 8, 6), wood, sh, tr * 0.82, tr * 0.8, 0);
      } else {
        const len = tr * (d.longArms ? 2.4 : 1.8);
        sh.add(new THREE.Mesh(stickGeo(len * 0.6, 0.024), wood));
        const el = new THREE.Group();
        el.position.x = len * 0.6;
        el.rotation.z = (Math.sin(seed * 9 + s) * 0.4);
        el.add(new THREE.Mesh(stickGeo(len * 0.4, 0.018), wood));
        const fingerAngles = d.handFingers === 4 ? [0.95, 0.3, -0.35, -0.95] : [0.7, -0.5];
        for (const a of fingerAngles) {
          const tw = new THREE.Mesh(stickGeo(0.13, 0.011), wood);
          tw.position.x = len * 0.36;
          tw.rotation.z = a;
          el.add(tw);
        }
        sh.add(el);
        if (d.jacket) {
          const sleeve = mesh(new THREE.CylinderGeometry(0.07, 0.08, len * 0.55, 10), C(d.jacket), sh, len * 0.3, 0, 0);
          sleeve.rotation.z = Math.PI / 2;
        }
        sh.rotation.z = d.armLift ?? (0.15 + Math.sin(seed * 4 + s) * 0.25);
      }
      shoulders.push(sh);
    }
  }

  root.scale.setScalar(d.scale || 1);
  // No ink rings on the coal eyes, mouth and buttons; they looked messy.
  root.traverse((o) => { if (o.material === coal) o.userData.noInk = true; });
  outlineHeld(root, 0.022);
  const armParts = d.loose ? [] : bake(body, shoulders); // loose: head and arms stay separate, so they can move
  return { root, body, head, shoulders, arms: armParts, height: y * (d.scale || 1), radius: Math.max(...balls.map((b) => b.r * b.sx)) * (d.scale || 1) };
}

// Merge all of a snowman's pieces into one mesh per material, so a crowd of them is a few draws, not thousands.
// Also keeps (unused until needed) a copy of the body without its arms and each arm on its own, so the arms
// can come off when a snowman melts.
function collect(root, base, skip) {
  const inv = base.matrixWorld.clone().invert(), groups = new Map(), rel = new THREE.Matrix4();
  root.traverse((o) => {
    if (!o.isMesh || (skip && skip(o))) return;
    const g = o.geometry.clone();
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); // extruded shapes come without one
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(rel.multiplyMatrices(inv, o.matrixWorld));
    if (!groups.has(o.material)) groups.set(o.material, []);
    groups.get(o.material).push(g);
  });
  const out = new Map();
  for (const [m, list] of groups) { const merged = mergeGeometries(list); if (merged) out.set(m, merged); }
  return out;
}
function bake(body, shoulders = []) {
  body.updateMatrixWorld(true);
  const set = new Set(shoulders);
  const under = (o) => { for (let p = o; p && p !== body; p = p.parent) if (set.has(p)) return true; return false; };
  const full = collect(body, body);
  const noArms = shoulders.length ? collect(body, body, under) : full;
  const bodyInv = body.matrixWorld.clone().invert();
  const arms = shoulders.map((sh) => {
    const g = new THREE.Group();
    for (const [m, geo] of collect(sh, sh)) { const mm = new THREE.Mesh(geo, m); mm.userData.noInk = true; g.add(mm); }
    return { group: g, rel: new THREE.Matrix4().multiplyMatrices(bodyInv, sh.matrixWorld) };
  });
  body.clear();
  for (const [m, merged] of full) {
    const mesh = new THREE.Mesh(merged, m);
    mesh.userData.noInk = true;
    mesh.userData.full = merged;
    mesh.userData.noArms = noArms.get(m) || null;
    body.add(mesh);
  }
  return arms;
}

// The player's own snowman, from drawings: plain snow, no hat or scarf (yet).
export const buildPlayer = () => {
  const me = DRAWN.find((d) => d.name === 'You');
  return buildSnowman({ ...me, balls: [[0.54, 1, 0.98], ...me.balls.slice(1)], hat: null, scarf: null, handFingers: 4, loose: true }, 3 * 3.7 + 1.3);
};

const STD = [[0.5, 1.1, 0.85], [0.36, 1.0, 0.95], [0.27, 1.05, 0.95]];
const DRAWN = [
  { name: 'Shopkeeper Guy', balls: [[0.58, 1.25, 0.7], [0.4, 1.15, 0.8], [0.27, 1.05, 0.95]], hat: { type: 'cap', color: 0x2f8be0, billTurn: 0, billLen: 1.7 }, nose: 'stub' },
  { name: 'Post Office Guy', balls: [[0.48, 1.15, 0.8], [0.34, 1, 1], [0.27, 0.95, 1.05]], hair: { style: 'flattop', color: 0x4a2a1c }, nose: 'long', noseTurn: -0.8, armLift: -0.9, longArms: true },
  { name: 'Mayor', balls: [[0.52, 1.05, 0.9], [0.4, 1.05, 0.85], [0.28, 1, 1]], hair: { style: 'curly', color: 0x151515, size: 0.62 }, beard: 0x151515, jacket: 0x2c47b0, tie: 0x14182a, nose: 'long', noseTurn: -0.7, armLift: 0.1 },
  { name: 'You', balls: [[0.55, 0.9, 1.15], [0.38, 1.05, 0.85], [0.29, 1, 0.95]], hat: { type: 'top', color: 0x151515, trim: 0x151515 }, nose: 'long', noseTurn: -0.6, armLift: 0.1 },
  { name: 'Earl', balls: [[0.6, 1.3, 0.7], [0.4, 1.2, 0.75], [0.28, 1.1, 0.85]], hat: { type: 'beanie', color: 0x3f9b3a }, arms: 'one', armLift: 0.6 },
  { name: 'Mary', balls: [[0.5, 1.05, 0.95], [0.3, 1.15, 0.85], [0.2, 1.15, 0.85]], hat: { type: 'tall', color: 0x3b4fb8 }, nose: 'stub', armLift: 0.05 },
  { name: 'Albert', balls: [[0.4, 0.95, 1.25], [0.32, 1.1, 0.8], [0.25, 1, 1]], hair: { style: 'curly', color: 0xf2cc2a }, nose: 'long', noseTurn: -0.4, longArms: true, armLift: 0.3 },
  { name: 'Pat', scale: 0.72, balls: [[0.5, 1.05, 0.95], [0.33, 1.05, 0.95]], hat: { type: 'bowler', color: 0x151515 }, scarf: 0x3b4fb8, nose: 'stub', armLift: 0.5 },
  { name: 'Sam', balls: [[0.48, 1.05, 0.9], [0.3, 0.95, 1.3], [0.27, 1, 0.95]], hair: { style: 'shaggy', color: 0x5a3626 }, arms: 'muscle', bigEyes: true, noseTurn: -0.9 },
  { name: 'Walter', balls: [[0.62, 1.15, 0.75]], arms: 'none', faceLow: true, mouth: 'frown', nose: 'stub' },
  // The mother, from the family picture in the big house: wide-brimmed hat with a flower, and a necklace.
  { name: 'Mother', scale: 1.05, balls: STD, hat: { type: 'sunhat', color: 0x6f8aa0, trim: 0xdde9f2, flower: 0xffffff }, necklace: 0xdde9f2, noseTurn: -0.2, armLift: 0.35 },
  { name: 'Jebediah', balls: [[0.45, 1.05, 0.95], [0.3, 0.95, 1.15], [0.24, 1, 1]], hat: { type: 'beanie', color: 0x2a55c8, pom: 0xa8dcff }, nose: 'none', bigEyes: true, mouth: 'frown', brows: 'sad', longArms: true, armLift: 0.1 },
];

// Made-up neighbours from a fixed seed, so they look the same every load.
function extraFolk(n) {
  let s = 1234567;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const colors = [0xc0392b, 0x2f8be0, 0x3f9b3a, 0x8e44ad, 0xe67e22, 0x16a085, 0xd35480, 0x34495e, 0xf1c40f];
  const out = [];
  for (let i = 0; i < n; i++) {
    const d = { balls: STD.map(([r, sx, sy]) => [r * (0.85 + rnd() * 0.3), sx * (0.9 + rnd() * 0.25), sy * (0.85 + rnd() * 0.3)]) };
    if (rnd() < 0.15) d.balls.shift();
    d.scale = rnd() < 0.2 ? 0.7 + rnd() * 0.1 : 0.9 + rnd() * 0.25;
    const look = rnd();
    if (look < 0.18) d.hat = { type: 'top', color: 0x151515, trim: pick(colors) };
    else if (look < 0.42) d.hat = { type: 'beanie', color: pick(colors), pom: rnd() < 0.6 ? 0xffffff : undefined };
    else if (look < 0.55) d.hat = { type: 'sunhat', color: pick([0xe8d7b0, 0xf2c6d8, 0xbfd8ef]), trim: pick(colors) };
    else if (look < 0.66) d.hat = { type: 'cap', color: pick(colors), billTurn: rnd() * 1.4 - 0.7 };
    else if (look < 0.74) d.hat = { type: 'bowler', color: pick([0x151515, 0x5a3626]) };
    else d.hair = { style: pick(['curly', 'shaggy', 'flattop', 'slick']), color: pick([0x151515, 0x5a3626, 0xf2cc2a, 0xb5532a, 0x9a9a9a]) };
    if (rnd() < 0.45) d.scarf = pick(colors);
    if (rnd() < 0.1) d.beard = pick([0x9a9a9a, 0x5a3626]);
    d.nose = pick(['carrot', 'carrot', 'long', 'stub']);
    d.noseTurn = rnd() * 1.2 - 0.9;
    d.mouth = rnd() < 0.8 ? 'smile' : 'flat';
    d.bigEyes = rnd() < 0.3;
    d.longArms = rnd() < 0.3;
    d.armLift = rnd() * 1.2 - 0.4;
    out.push(d);
  }
  return out;
}

// Where everyone lives, in the town's layout coordinates (town.js): [x, z, facing, floor height, check walls].
const HOUSE_SPOTS = [];
for (const x of [-23, -12, -1, 10]) for (const z of [17, 31]) HOUSE_SPOTS.push([x, z], [x + 1.5, -z]);
const inside = (hx, hz, ry, lx, lz, y = 0) => {
  const c = Math.cos(ry), sn = Math.sin(ry);
  return [hx + lx * c + lz * sn, hz - lx * sn + lz * c, ry, y, false];
};
const inHouse = (i, lx = 0, lz = 0.3) => {
  const [x, z] = HOUSE_SPOTS[i];
  return inside(x, z, (z > 0 ? Math.PI : 0) + Math.sin(i * 2.7) * 0.06, lx, lz);
};
const HOMES = {
  'Shopkeeper Guy': inside(-31.8, 10.4, Math.PI + 0.03, -0.8, -1.25),  // behind the shop counter
  'Post Office Guy': inside(-31.8, -10.2, -0.03, 0.6, -1.4),     // behind the post office counter
  Mayor: [29.4, 0, -Math.PI / 2, 1.58, false],                    // sitting in the big middle chair in the town hall
  You: [-26, 2.6, Math.PI / 2, 0, true],
  Earl: inHouse(0),
  Mary: inHouse(3, -0.5),
  Albert: inHouse(5),
  Pat: inHouse(3, 0.6, 0.6),
  Sam: inHouse(6),
  Walter: inHouse(9),
  Mother: inside(24.5, -25.5, -Math.PI / 2 - 0.02, 1.7, -1.65),    // the big house's living room
  Jebediah: inHouse(2),   // back row, the corner by the tunnel on the shop side
};
const EXTRA_HOMES = [
  inHouse(1), inHouse(12), inHouse(4), inHouse(7), inHouse(10), inHouse(13), inHouse(14),
  // Out and about around the town.
  [-8, -10.8, 0.3, 0, true], [2, 10.8, Math.PI, 0, true], [14, -10, -0.4, 0, true],
  [17.5, 8, -2.2, 0, true], [-3, -2.8, Math.PI / 2, 0, true], [-18, 2.7, -Math.PI / 2, 0, true],
];

// Names of the made-up neighbours, in spawn order (they match the dialogue list).
const EXTRA_NAMES = ['Frosty Fred', 'Holly', 'Gus', 'Nora', 'Pip', 'Wendell', 'Ivy', 'Otto', 'Clara', 'Bruno', 'Daisy', 'Hank', 'Lulu'];

// ---- The band scene: everyone walks to the square. Town layout coordinates throughout. ----
// Where each band member ends up on the stage (x, z, height), and the waypoints from the foot of the steps.
const BAND = {
  Holly: { at: [14.2, 0, 1.92], via: [[10.5, 2.0, 1.1], [13.4, 2.0, 1.1], [14.3, 1.6, 1.4], [14.2, 0.6, 1.4], [14.2, 0.25, 2.35]] }, // drums: hops up onto the stool
  Bruno: { at: [11.4, 3.3, 1.1], via: [[10, 2.2, 1.1]] },                                        // guitar
  Ivy: { at: [12.8, -4.5, 1.1], via: [[10, -3, 1.1], [12.9, -3.2, 1.1]] },                       // keyboard
  Pip: { at: [10.8, 0, 1.1], via: [[9.6, 0.9, 1.1], [10.8, 0.9, 1.1]] },                         // singer, behind the mic
};
// Buildings people walk out of: centre, facing, half depth.
const BUILDINGS = [
  ...HOUSE_SPOTS.map(([x, z]) => [x, z, z > 0 ? Math.PI : 0, 2.5]),
  [24, 29.5, -Math.PI / 2, 2.6], [24.5, -25.5, -Math.PI / 2, 3.25], [-31.8, 10.4, Math.PI, 2.8], [-31.8, -10.2, 0, 2.7],
];
// Counters inside the shop and post office: building centre, the local x of the walk-round gap, and local z behind / in front.
const COUNTER_GAP = [[-31.8, 10.4, 2.65, -1.25, 0.6], [-31.8, -10.2, -2.35, -1.4, 0.5]];
const ROW_X = (row, side) => -16 + row * 2.6 + Math.sin(row * 3 + side) * 0.05;
const RING = 11; // the open strip between the benches and the front row of houses

// A path of [x, z, y] points from someone's home to their spot for the show.
function bandPath(name, home, seat) {
  const [hx, hz, , hy] = home;
  const pts = [[hx, hz, hy || 0]];
  const last = () => pts[pts.length - 1];
  let centre = false;
  if (name === 'Mayor') pts.push([27, 0, 0.75], [21.5, 0, 0.75], [18, 0, 0], [17, 0, 0]); // down from his chair, out of the hall
  else {
    // Out through the front door of whatever building they're in.
    const b = BUILDINGS.find(([x, z, , d]) => Math.hypot(hx - x, hz - z) < d + 2.2);
    if (b) {
      const [x, z, ry, d] = b, fx = Math.sin(ry), fz = Math.cos(ry);
      // Shop and post office: round the end of the counter (through its gap), not through it.
      const gap = COUNTER_GAP.find(([cx, cz]) => cx === x && cz === z);
      if (gap) {
        const loc = (lx, lz) => { const [wx, wz] = inside(x, z, ry, lx, lz); return [wx, wz, 0]; };
        const [, , gx, back, front] = gap;
        pts.push(loc(gx, back), loc(gx, front), loc(0, front));
        centre = true;
      }
      pts.push([x + fx * (d - 0.8), z + fz * (d - 0.8), 0], [x + fx * (d + 1.3), z + fz * (d + 1.3), 0]);
      if (Math.abs(z) > 22 && Math.abs(fz) > 0.5) pts.push([x + 5.5, last()[1], 0]); // back row: through the gap between houses
    } else if (hx > -17.2 && hx < 3.8 && Math.abs(hz) < 9.5) {
      // Standing among the benches: step into the nearest gap between rows first.
      let lane = ROW_X(0, 1) + 1.3, bd = Infinity;
      for (let r = -1; r < 8; r++) { const lx = ROW_X(Math.max(0, r), 1) + (r < 0 ? -1.3 : 1.3); if (Math.abs(lx - hx) < bd) { bd = Math.abs(lx - hx); lane = lx; } }
      pts.push([lane, hz, 0]);
    }
  }
  if (centre) {
    // Out to the middle of the main path, turn right, and up the open centre aisle between the bench halves.
    pts.push([last()[0], 0, 0]);
    if (seat.band) pts.push([5.5, 0, 0], [7.2, 0, 0], [8.9, 0, 1.1], ...seat.band.via, seat.band.at);
    else pts.push([seat.lane, 0, 0], [seat.lane, seat.z, 0], [seat.x, seat.z, 0.64]);
    return pts;
  }
  const side = seat.side ?? (Math.sign(last()[1]) || 1);
  const [lx, lz] = last();
  if (lx > 15.5 && Math.abs(lz) < RING) pts.push([17, lz, 0]); // round the stage, not through it
  pts.push([last()[0], side * RING, 0]);
  if (seat.band) {
    pts.push([5.5, side * RING, 0], [5.5, 0, 0], [7.2, 0, 0], [8.9, 0, 1.1], ...seat.band.via, seat.band.at);
  } else {
    pts.push([seat.lane, side * RING, 0], [seat.lane, seat.z, 0], [seat.x, seat.z, 0.64]);
  }
  return pts;
}

export function createTownFolk(scene, townToWorld, townYaw, makeSafe, saved, gatheredAtStart = false) {
  const savedSpots = Array.isArray(saved) ? saved : [];
  const drawn = DRAWN.filter((d) => d.name !== 'You'); // that one is the player
  const all = [...drawn, ...extraFolk(13)];
  const homes = [...drawn.map((d) => HOMES[d.name]), ...EXTRA_HOMES];
  const folk = [];
  // One snowman per frame once the game is already drawing, so they never hold up loading.
  const spawn = (i) => {
    const [x, z, ry, y, safe] = homes[i];
    const p = townToWorld(x, y, z);
    if (safe) { const fy = p.y; makeSafe(p, 0.7, true); p.y = fy; } // strict: clear of steps and benches too, not just walls
    const s = buildSnowman(all[i], i * 3.7 + 1.3);
    s.root.position.copy(p);
    const sp = savedSpots[i];
    // A saved spot only counts if it's near their home (a punch nudge); if their home moved, they go to the new one.
    // Seated folk (like the Mayor in his chair) always go back to their seat.
    if (!(y > 0.5) && Array.isArray(sp) && Number.isFinite(sp[0]) && Number.isFinite(sp[1]) && Math.hypot(sp[0] - p.x, sp[1] - p.z) < 3) {
      s.root.position.x = sp[0]; s.root.position.z = sp[1];
      const y = s.root.position.y; makeSafe(s.root.position, s.radius, true); s.root.position.y = y;
    }
    s.homePos = s.root.position.clone(); s.homeRy = ry + townYaw; s.homeFixed = y > 0.5;
    s.kx = 0; s.kz = 0; s.fixed = y > 0.5; s.tilt = 0; s.tiltV = 0;
    s.root.rotation.y = ry + townYaw;
    s.phase = i * 1.7;
    s.name = all[i].name || EXTRA_NAMES[i - drawn.length] || '';
    scene.add(s.root);
    folk.push(s);
    if (plans) startPlan(s, folk.length - 1, plansInstant);
  };
  let frames = 0;
  ahead(function* () { while (folk.length < all.length) { spawn(folk.length); yield; } });

  // Band scene plans: for every person, a walk (world points) and how they face at the end.
  let plans = null, plansInstant = false;
  function makePlans() {
    let r = 9137;
    const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    // Bench spots in the four front rows (front is 7), five to a bench half; the 3rd and 4th rows get a few.
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const slots = [];
    let pool = null;
    for (let row = 4; row < 8; row++) for (const side of [-1, 1]) for (const lz of [-2.6, -1.3, 0, 1.3, 2.6]) {
      const x = ROW_X(row, side);
      if (row === 7 && side === -1 && lz === 2.6) continue; // the Mayor's seat
      slots.push({ x: x + 0.2, z: side * 5.4 + lz, lane: x + 1.3, side, row, score: 0 });
    }
    return all.map((d, i) => {
      const name = folk[i]?.name || d.name || EXTRA_NAMES[i - drawn.length] || '';
      const home = homes[i];
      let seat;
      if (BAND[name]) seat = { band: BAND[name] };
      else if (name === 'Mayor') { const x = ROW_X(7, -1); seat = { x: x + 0.2, z: -5.4 + 2.6, lane: x + 1.3, side: -1 }; } // front row, by the aisle
      else if (name === 'Jebediah') { const x = ROW_X(1, 1); seat = { x: x + 0.2, z: 5.4 + 1.3, lane: x + 1.3, side: 1 }; } // second-to-last row, right side
      else {
        // Most fill the front two rows; four each go to the 3rd and 4th rows, mixed in at random.
        if (!pool) {
          const byRow = (row) => shuffle(slots.filter((s) => s.row === row));
          const front = shuffle([...byRow(7), ...byRow(6)]);
          const audience = all.length - Object.keys(BAND).length - 2;
          pool = shuffle([...byRow(5).slice(0, 4), ...byRow(4).slice(0, 4), ...front.splice(0, Math.max(0, audience - 8))]);
          pool.push(...front); // spares, just in case
        }
        seat = pool.shift();
      }
      const pts = bandPath(name, home, seat).map(([x, z, y]) => townToWorld(x, y, z));
      let delay = rnd() * 2.5;
      // The shopkeeper and the post office guy meet in the street between their doors: one heads off first.
      if (name === 'Shopkeeper Guy') delay = 0; else if (name === 'Post Office Guy') delay = 2.6;
      return { pts, ry: (seat.band ? -Math.PI / 2 : Math.PI / 2) + townYaw, delay };
    });
  }
  function startPlan(f, i, instant) {
    const p = plans[i];
    f.kx = f.kz = 0; f.fixed = true; f.turnTo = null;
    if (instant) { f.walk = null; f.root.position.copy(p.pts[p.pts.length - 1]); f.root.rotation.y = p.ry; return; }
    f.root.position.copy(p.pts[0]);
    f.walk = { pts: p.pts, i: 1, wait: p.delay, dist: 0, ry: p.ry, straight: false };
  }
  // Is the straight line between two floor points free of houses, benches and furniture?
  const probe = new THREE.Vector3();
  function clear(a, b) {
    const n = Math.max(2, Math.ceil(a.distanceTo(b) / 0.25));
    for (let k = 1; k < n; k++) {
      probe.lerpVectors(a, b, k / n);
      const x = probe.x, z = probe.z;
      makeSafe(probe, 0.5, true);
      if (Math.hypot(probe.x - x, probe.z - z) > 0.02) return false;
    }
    return true;
  }
  // Cut corners: skip any waypoint whose neighbours can see each other in a straight, unblocked line.
  function direct(pts) {
    const out = [pts[0]];
    let i = 0;
    while (i < pts.length - 1) {
      let j = i + 1;
      for (let k = pts.length - 1; k > i + 1; k--) {
        let flat = true;
        for (let m = i + 1; m <= k; m++) if (Math.abs(pts[m].y - pts[i].y) > 0.05) { flat = false; break; }
        if (flat && clear(pts[i], pts[k])) { j = k; break; }
      }
      out.push(pts[j]); i = j;
    }
    return out;
  }
  function walkStep(f, dt) {
    const w = f.walk;
    if (w.wait > 0) { w.wait -= dt; return; }
    if (!w.straight) { w.straight = true; w.pts = direct(w.pts); } // worked out as each one sets off, so it's spread over frames
    const o = f.root.position, target = w.pts[w.i];
    let step = 1.9 * dt;
    if (Math.abs(target.y - (w.y ?? o.y)) > 0.3) step *= 2.5; // hopping up onto something is quick
    // Track the path height separately from the little hop.
    w.y ??= o.y;
    o.y = w.y;
    const dx = target.x - o.x, dz = target.z - o.z, dy = target.y - o.y, d = Math.hypot(dx, dz, dy);
    if (d <= step) {
      o.copy(target); w.i++;
      if (w.i >= w.pts.length) { f.walk = null; f.turnTo = w.ry; return; }
    } else {
      o.x += dx / d * step; o.z += dz / d * step; o.y += dy / d * step;
      if (Math.hypot(dx, dz) > 0.05) {
        let a = Math.atan2(dx, dz) - f.root.rotation.y;
        a = Math.atan2(Math.sin(a), Math.cos(a));
        f.root.rotation.y += a * Math.min(1, dt * 8);
      }
    }
    w.y = o.y;
    w.dist += step;
    o.y += Math.abs(Math.sin(w.dist * 4.5)) * 0.07; // waddle-hop
    f.body.rotation.z = Math.sin(w.dist * 4.5) * 0.07;
  }
  let gatherT = 0;
  function gather(instant) {
    plans = makePlans(); plansInstant = instant; gatherT = instant ? 99 : 0;
    folk.forEach((f, i) => startPlan(f, i, instant));
  }
  if (gatheredAtStart) { plans = makePlans(); plansInstant = true; } // reloaded mid-show: everyone is already in place

  let t = 0;
  return {
    // hurry: the player is down there, or on the way. Otherwise they are made now and then, so it is never noticed.
    update(dt, hurry = true) {
      t += dt; gatherT += dt;
      if (++frames > 30 && folk.length < all.length && (hurry || frames % 6 === 0)) spawn(folk.length);
      for (const f of folk) {
        if (f.cut) continue; // the bulb cutscene is moving (or has melted) this one
        const b = Math.sin(t * 1.6 + f.phase);
        f.body.scale.set(1 + b * 0.006, 1 - b * 0.0075, 1 + b * 0.006);
        f.body.rotation.z = Math.sin(t * 0.7 + f.phase) * 0.015;
        // Knocked back by a punch: slide, slow down, and rock back and forth.
        if (f.walk) { walkStep(f, dt); continue; }
        if (f.kx || f.kz) {
          const o = f.root.position, y = o.y;
          o.x += f.kx * dt; o.z += f.kz * dt;
          makeSafe(o, f.radius); o.y = y;
          const k = Math.exp(-dt * 7);
          f.kx *= k; f.kz *= k;
          if (Math.hypot(f.kx, f.kz) < 0.02) f.kx = f.kz = 0;
        }
        // Turning to face whoever is talking to them.
        if (f.turnTo != null) {
          let d = f.turnTo - f.root.rotation.y;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          f.root.rotation.y += Math.sign(d) * Math.min(Math.abs(d), dt * Math.min(3.2, 0.4 + Math.abs(d) * 4));
          if (Math.abs(d) < 0.002) f.turnTo = null;
        }
        if (f.tilt || f.tiltV) {
          f.tiltV += (-f.tilt * 160 - f.tiltV * 9) * dt;
          f.tilt += f.tiltV * dt;
          if (Math.abs(f.tilt) < 1e-4 && Math.abs(f.tiltV) < 1e-3) f.tilt = f.tiltV = 0;
          f.body.rotation.x = f.tilt;
        }
      }
    },
    // Distance along a ray to the first snowman it hits, or null.
    hitT(ray, maxT = Infinity) {
      let best = null, bt = maxT;
      const o = ray.origin, d = ray.direction, hd = Math.hypot(d.x, d.z);
      for (const f of folk) {
        const c = f.root.position;
        const t = hd > 1e-6 ? Math.max(0, ((c.x - o.x) * d.x + (c.z - o.z) * d.z) / (hd * hd)) : 0;
        if (t > bt) continue;
        const px = o.x + d.x * t, pz = o.z + d.z * t, py = o.y + d.y * t;
        if (Math.hypot(px - c.x, pz - c.z) < f.radius && py > c.y && py < c.y + f.height) { bt = t; best = f; }
      }
      return best && { t: bt, folk: best };
    },
    // A punch shoves a snowman back a little and makes it wobble.
    punch(f, dir) {
      const h = Math.hypot(dir.x, dir.z) || 1;
      if (!f.fixed) { f.kx += dir.x / h * 3.2; f.kz += dir.z / h * 3.2; } // seated folk only wobble
      // Tilt away from the hit, in the snowman's own frame.
      const ry = f.root.rotation.y, lz = (dir.x / h) * Math.sin(ry) + (dir.z / h) * Math.cos(ry);
      f.tiltV += 2.2 * Math.sign(lz || 1);
    },
    get gathered() { return !!plans; },
    // Still heading to the show: someone in the crowd is walking to their seat (or hasn't appeared yet).
    get settling() { return !!plans && gatherT < 40 && (folk.length < all.length || folk.some((f) => f.walk && !f.cut)); }, // never longer than 40 s, so nobody gets stuck unable to talk
    // The band is on stage and the whole crowd is in their seats, so the show can start.
    get bandReady() { return !!plans && folk.length === all.length && !folk.some((f) => f.walk && !f.cut); },
    list: () => folk,
    member: (n) => folk.find((f) => f.name === n) || null,
    onStage: (f) => !!plans && !!BAND[f.name],
    // The band scene: everyone heads for the square (or is already there, if instant).
    gather,
    // Back to where everyone normally is.
    ungather() {
      plans = null;
      for (const f of folk) { f.walk = null; f.root.position.copy(f.homePos); f.root.rotation.y = f.homeRy; f.fixed = f.homeFixed; f.kx = f.kz = 0; }
    },
    save: () => all.map((_, i) => (folk[i] ? [+folk[i].root.position.x.toFixed(3), +folk[i].root.position.z.toFixed(3)] : savedSpots[i] ?? null)),
    // The snowman the player is close to and looking at, if any.
    facing(p, yaw, reach = 1.8, allowCut = null) {
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      let best = null, bs = 0.55;
      for (const f of folk) {
        const o = f.root.position;
        if ((f.cut && !(allowCut && allowCut(f))) || Math.abs(p.y - (o.y + f.height * 0.6)) > 2.2) continue;
        const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz);
        if (d > reach + f.radius || d < 1e-4) continue;
        const dot = (dx * fx + dz * fz) / d;
        if (dot > bs) { bs = dot; best = f; }
      }
      return best;
    },
    // Only the turning, for while the world is paused in a conversation.
    turnStep(dt) {
      for (const f of folk) if (f.turnTo != null) {
        let d = f.turnTo - f.root.rotation.y;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        f.root.rotation.y += Math.sign(d) * Math.min(Math.abs(d), dt * Math.min(3.2, 0.4 + Math.abs(d) * 4));
        if (Math.abs(d) < 0.002) f.turnTo = null;
      }
    },
    // Turn a snowman to look at a spot.
    // Everyone who turned to talk turns back to how they were facing.
    faceBack() {
      for (const f of folk) if (f.restRy != null) { if (!f.walk) f.turnTo = f.restRy; f.restRy = null; }
    },
    faceToward(f, p) {
      if (f.restRy == null && !f.walk) f.restRy = f.turnTo ?? f.root.rotation.y;
      const dx = p.x - f.root.position.x, dz = p.z - f.root.position.z;
      if (Math.hypot(dx, dz) > 1e-4) {
        // Shift round smoothly toward the player.
        f.turnTo = Math.atan2(dx, dz);
      }
    },
    // Is a snowman already in this spot (e.g. a bench seat)?
    occupied(p, r = 0.6) {
      return folk.some((f) => Math.hypot(p.x - f.root.position.x, p.z - f.root.position.z) < f.radius + r && Math.abs(p.y - f.root.position.y) < 1.5);
    },
    pushOut(p, r, feet) {
      for (const f of folk) {
        const o = f.root.position;
        if (f.cut || feet > o.y + f.height) continue;
        const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), min = f.radius * 0.95 + r;
        if (d < min && d > 1e-4) { p.x = o.x + dx / d * min; p.z = o.z + dz / d * min; }
      }
    },
  };
}
