import * as THREE from 'three';
import { PointLight } from './gfx.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wobble } from './townkit.js';
import { createTreeFence } from './treefence.js';

// A gigantic decorated Christmas tree in the very middle of the globe: snowy jagged tiers, baubles
// hanging from every bough, a gold garland and strings of glowing lights spiralling up, a big gold
// star on top and a pile of presents on a red skirt. Everything is merged into a handful of meshes.

export const TREE_X = 0, TREE_Z = 0, TREE_CLEAR_R = 6.9;

export function createChristmasTree(scene, heightAt, gateOpen = false) {
  const root = new THREE.Group();
  root.position.set(TREE_X, heightAt(TREE_X, TREE_Z) - 0.1, TREE_Z);
  scene.add(root);

  let seed = 1225;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const buckets = { bark: [], needles: [], deco: [], glow: [], ink: [] };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  const colorize = (g, hex) => {
    const c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  };
  const clean = (g) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g; };
  // Place a piece, add it to a bucket, and give it an ink shell grown around its own centre.
  const put = (geo, bucket, hex, pos, rot = [0, 0, 0], scl = [1, 1, 1], inkT = 0.06) => {
    const mtx = m4.compose(p.set(...pos), q.setFromEuler(e.set(...rot)), sc.set(...scl)).clone();
    let g = clean(geo);
    if (hex != null) colorize(g, hex);
    if (inkT > 0) {
      g.computeBoundingBox();
      const size = g.boundingBox.getSize(new THREE.Vector3()), c = g.boundingBox.getCenter(new THREE.Vector3());
      const k = (v) => (v + inkT * 2) / Math.max(v, 0.001);
      const ink = new THREE.BufferGeometry();
      ink.setAttribute('position', g.attributes.position.clone());
      ink.translate(-c.x, -c.y, -c.z).scale(k(size.x), k(size.y), k(size.z)).translate(c.x, c.y, c.z);
      buckets.ink.push(ink.applyMatrix4(mtx));
    }
    buckets[bucket].push(g.applyMatrix4(mtx));
  };

  // ---- Trunk ----
  const TOP = 50, BARE = 7.5, TIERS = 11;
  // Stylised bark: soft vertical ridges that wander a little, darker in the grooves, plus a few knots.
  {
    const TH = TOP - 4;
    const g = new THREE.CylinderGeometry(1.3, 2.5, TH, 30, 16);
    const pp = g.attributes.position, col = new Float32Array(pp.count * 3);
    const dark = new THREE.Color(0x2e1a0f), mid = new THREE.Color(0x4a2e1c), light = new THREE.Color(0x6b452b), cc = new THREE.Color();
    for (let i = 0; i < pp.count; i++) {
      const x = pp.getX(i), y = pp.getY(i), z = pp.getZ(i), r = Math.hypot(x, z);
      if (r < 0.01) { mid.toArray(col, i * 3); continue; }
      const a = Math.atan2(z, x) + Math.sin(y * 0.35) * 0.12;
      const ridge = Math.pow(Math.abs(Math.sin(a * 7)), 0.6) * (0.85 + 0.15 * Math.sin(y * 1.3 + a * 3));
      const k = 1 + (ridge - 0.6) * 0.09;
      pp.setX(i, x * k); pp.setZ(i, z * k);
      cc.copy(dark).lerp(ridge > 0.6 ? light : mid, Math.min(1, ridge * 1.2));
      cc.toArray(col, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const tg = wobble(g, 0.1, 3);
    put(tg, 'bark', null, [0, TH / 2, 0], undefined, undefined, 0.1);
    // Knots: dark oval scars with a lighter rim.
    for (let n = 0; n < 6; n++) {
      const y = 1.2 + n * 1.05 + rnd() * 0.4, a = n * 2.3 + rnd(), rr = 2.5 - (2.5 - 1.3) * (y / TH) + 0.02;
      put(new THREE.TorusGeometry(0.28, 0.09, 6, 14), 'bark', 0x6b452b, [Math.sin(a) * rr, y, Math.cos(a) * rr], [0, a, 0], [1, 1.5, 1], 0);
      put(new THREE.SphereGeometry(0.24, 10, 8), 'bark', 0x24140b, [Math.sin(a) * (rr - 0.08), y, Math.cos(a) * (rr - 0.08)], [0, a, 0], [1, 1.5, 0.5], 0);
    }
  }

  // ---- Needle tiers: jagged, drooping skirts, heavy snow on the upper faces ----
  const tiers = [];
  const span = TOP - BARE;
  for (let k = 0; k < TIERS; k++) {
    const f = k / TIERS, r = 17.2 * (1 - f * 0.93), h = span / TIERS * 1.9, yb = BARE + span * f;
    tiers.push({ r, h, yb });
    let geo = new THREE.ConeGeometry(r, h, 40, 8);
    const pp = geo.attributes.position;
    for (let j = 0; j < pp.count; j++) {
      const yy = pp.getY(j);
      if (yy < -h / 2 + 0.01) {
        const a = Math.atan2(pp.getZ(j), pp.getX(j));
        const s = 1 + 0.16 * Math.sin(a * 11 + k * 2.1) + 0.06 * Math.sin(a * 23 + k);
        pp.setX(j, pp.getX(j) * s); pp.setZ(j, pp.getZ(j) * s);
        pp.setY(j, yy - 0.55 * (s - 0.8));
      }
    }
    geo = wobble(geo, 0.18, k * 5 + 1).toNonIndexed();
    geo.computeVertexNormals();
    const col = new Float32Array(geo.attributes.position.count * 3), q3 = geo.attributes.position;
    const g1 = new THREE.Color(0x1f5a32), g2 = new THREE.Color(0x2b6e3d), wc = new THREE.Color(0xf6f9ff);
    for (let j = 0; j < q3.count; j += 3) {
      const cy = (q3.getY(j) + q3.getY(j + 1) + q3.getY(j + 2)) / 3 / h + 0.5;
      const cx = (q3.getX(j) + q3.getX(j + 1) + q3.getX(j + 2)) / 3, cz = (q3.getZ(j) + q3.getZ(j + 1) + q3.getZ(j + 2)) / 3;
      const n = Math.sin(cx * 1.9 + k * 1.7) * Math.cos(cz * 1.7 - k) * 0.5 + 0.5;
      const c = cy > 0.12 && n > 0.42 + (1 - cy) * 0.12 ? wc : (j / 3) % 4 === 0 ? g2 : g1;
      for (let t = 0; t < 3; t++) col.set([c.r, c.g, c.b], (j + t) * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    put(geo, 'needles', null, [0, yb + h / 2, 0], [0, rnd() * 6.28, 0], undefined, 0.12);
  }
  // Outer surface radius of the tree at height y (the widest tier covering it).
  const surf = (y) => {
    let best = 0;
    for (const t of tiers) if (y >= t.yb && y <= t.yb + t.h) best = Math.max(best, t.r * (1 - (y - t.yb) / t.h));
    return best;
  };

  // ---- Baubles: hanging under every tier's skirt, plus more dotted over the boughs ----
  // The birds' nest (birds.js) rests on the edge of a bough near the top, between the strings of lights.
  const nest = { a: 0.87 * Math.PI * 2, y: 39.6, r: 0.75 };
  nest.x = Math.sin(nest.a) * 5.3; nest.z = Math.cos(nest.a) * 5.3;
  const BAUBLE = [0xc8202a, 0xd9a537, 0x2a5fc0, 0xd8dde4, 0x8a2bb8, 0xc8202a, 0xd9a537];
  const bauble = (x, y, z, r, hex) => {
    if (Math.hypot(x - nest.x, y - nest.y, z - nest.z) < 2.2) return; // room for the birds' nest
    put(new THREE.SphereGeometry(r, 14, 10), 'deco', hex, [x, y, z], undefined, undefined, 0.05);
    put(new THREE.CylinderGeometry(r * 0.28, r * 0.3, r * 0.35, 8), 'deco', 0xb8a060, [x, y + r * 1.02, z], undefined, undefined, 0.03);
    put(new THREE.TorusGeometry(r * 0.16, r * 0.05, 5, 10), 'deco', 0xb8a060, [x, y + r * 1.28, z], undefined, undefined, 0);
  };
  // Scattered at random, with plenty of bare branch between them.
  tiers.forEach((t, k) => {
    if (k === 0) return; // the bottom layer stays bare
    const n = Math.max(5, Math.round(t.r * 2.2));
    for (let i = 0; i < n; i++) {
      if (rnd() < 0.8) continue;
      const a = (i + rnd() * 0.8) / n * Math.PI * 2, rr = t.r * (0.82 + rnd() * 0.1), r = 0.3 + t.r * 0.045 * (0.8 + rnd() * 0.4);
      bauble(Math.sin(a) * rr, t.yb - 0.2 - r - rnd() * 0.3, Math.cos(a) * rr, r, BAUBLE[(rnd() * BAUBLE.length) | 0]);
    }
  });
  for (let i = 0; i < 22; i++) {
    const y = BARE + 3 + rnd() * (span - 8), a = rnd() * Math.PI * 2, s = surf(y);
    if (s < 1 || y < tiers[1].yb + 1) continue;
    bauble(Math.sin(a) * (s + 0.15), y, Math.cos(a) * (s + 0.15), 0.3 + s * 0.03, BAUBLE[(rnd() * BAUBLE.length) | 0]);
  }

  // ---- Gold tinsel garland: a thick tube spiralling up over the surface ----
  {
    const pts = [];
    for (let i = 0; i <= 400; i++) {
      const t = i / 400, y = BARE + 1.5 + t * (span - 5), a = t * Math.PI * 2 * 6.5;
      const s = surf(y) * 0.93 + 0.35;
      pts.push(new THREE.Vector3(Math.sin(a) * s, y, Math.cos(a) * s));
    }
    put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 900, 0.2, 6), 'deco', 0xe6b844, [0, 0, 0], undefined, undefined, 0);
    // Tinsel tufts along it.
    for (let i = 0; i < pts.length; i += 3) {
      const v = pts[i];
      put(new THREE.IcosahedronGeometry(0.26, 0), 'deco', i % 2 ? 0xf0cd5a : 0xc99a2e, [v.x, v.y, v.z], [rnd() * 3, rnd() * 3, 0], undefined, 0);
    }
  }

  // ---- Strings of old-fashioned bulb lights: a sagging dark green wire, ribbed sockets and glass bulbs ----
  {
    const LIGHTS = [0xff3b3b, 0xffc93a, 0x3f9cff, 0x4ee06a, 0xff6fd2, 0xff8a2a];
    const bulbGeo = new THREE.LatheGeometry([
      [0.0, 0.0], [0.07, 0.01], [0.1, 0.05], [0.14, 0.14], [0.15, 0.22], [0.13, 0.32], [0.08, 0.42], [0.03, 0.47], [0, 0.48],
    ].map(([x, y]) => new THREE.Vector2(x, y)), 8).translate(0, 0.2, 0);
    const socketGeo = new THREE.CylinderGeometry(0.075, 0.09, 0.2, 8).translate(0, 0.1, 0);
    const ribGeo = new THREE.TorusGeometry(0.085, 0.018, 3, 8).rotateX(Math.PI / 2);
    const clipGeo = new THREE.BoxGeometry(0.06, 0.09, 0.2).translate(0, -0.02, 0);
    const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), qq = new THREE.Quaternion(), ee = new THREE.Euler();
    for (let str = 0; str < 3; str++) {
      const COUNT = 150, wire = [];
      const at = (t) => {
        const y = BARE + 1 + t * (span - 4), a = -t * Math.PI * 2 * 7 + str * Math.PI * 2 / 3;
        const s = surf(y) * 0.95 + 0.25;
        return [a, s, y];
      };
      for (let i = 0; i < COUNT; i++) {
        // Wire droops between each pair of bulbs.
        for (let k = 0; k < 4; k++) {
          const f = k / 4, [a, s, y] = at((i + f) / COUNT);
          wire.push(new THREE.Vector3(Math.sin(a) * s, y - Math.sin(f * Math.PI) * 0.35, Math.cos(a) * s));
        }
        const [a, s, y] = at(i / COUNT), x = Math.sin(a) * s, z = Math.cos(a) * s;
        // Each bulb points outwards and a bit up or down, slightly different from its neighbours.
        dir.set(Math.sin(a), (rnd() - 0.3) * 0.9, Math.cos(a)).add(new THREE.Vector3(rnd() - 0.5, 0, rnd() - 0.5).multiplyScalar(0.5)).normalize();
        ee.setFromQuaternion(qq.setFromUnitVectors(up, dir));
        const rot = [ee.x, ee.y, ee.z], pos = [x, y, z], k = 1.5;
        put(clipGeo.clone(), 'deco', 0x1d3b22, pos, rot, [k, k, k], 0);
        put(socketGeo.clone(), 'deco', 0x24502c, pos, rot, [k, k, k], 0.02);
        for (const h of [0.06, 0.13]) put(ribGeo.clone().translate(0, h, 0), 'deco', 0x2f6638, pos, rot, [k, k, k], 0);
        put(bulbGeo.clone(), 'glow', LIGHTS[(i * 7 + str * 3) % LIGHTS.length], pos, rot, [k, k, k], 0.025);
      }
      put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire), wire.length * 2, 0.05, 5), 'deco', 0x1d3b22, [0, 0, 0], undefined, undefined, 0);
    }
  }

  // ---- The star on top: a single flat five-pointed star (turned to face the player in the update below) ----
  const starMesh = new THREE.Group();
  {
    const sh = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2, r = i % 2 ? 1.25 : 3.1;
      const x = Math.sin(a) * r, y = Math.cos(a) * r;
      i ? sh.lineTo(x, y) : sh.moveTo(x, y);
    }
    sh.closePath();
    const star = new THREE.ExtrudeGeometry(sh, { depth: 0.4, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.18, bevelSegments: 2 }).translate(0, 0, -0.2);
    const face = new THREE.Mesh(star, new THREE.MeshBasicMaterial({ color: 0xffd84a }));
    const ink = new THREE.Mesh(star, new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.BackSide }));
    ink.scale.set(1.08, 1.08, 1.6);
    starMesh.add(face, ink);
    starMesh.position.set(0, TOP + 2.6, 0);
    root.add(starMesh);
    const face2 = (r, sc, cam) => {
      const wp = root.position;
      starMesh.rotation.y = Math.atan2(cam.position.x - wp.x, cam.position.z - wp.z);
      starMesh.updateMatrixWorld(true);
    };
    face.onBeforeRender = face2; ink.onBeforeRender = face2;
    put(new THREE.CylinderGeometry(0.35, 0.5, 1.6, 8), 'deco', 0xd9a537, [0, TOP - 0.2, 0]);
  }

  // ---- Red skirt with a white fur rim ----
  // The presents on it are live, openable objects built by giftchest.js.
  put(wobble(new THREE.CylinderGeometry(6.4, 6.6, 0.12, 40, 1), 0.08, 9), 'deco', 0xa81f26, [0, 0.07, 0], undefined, undefined, 0.04);
  put(new THREE.TorusGeometry(6.5, 0.22, 8, 60), 'deco', 0xf5f5f0, [0, 0.16, 0], [Math.PI / 2, 0, 0], undefined, 0.04);
  const fence = createTreeFence(scene, TREE_X, TREE_Z, heightAt, gateOpen);

  // ---- Merge into a few meshes ----
  const mk = (list, material) => { if (list.length) { const m = new THREE.Mesh(mergeGeometries(list), material); m.userData.noInk = true; root.add(m); } };
  mk(buckets.bark, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  mk(buckets.needles, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }));
  mk(buckets.deco, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.35 }));
  mk(buckets.glow, new THREE.MeshBasicMaterial({ vertexColors: true }));
  mk(buckets.ink, new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.BackSide }));
  root.traverse((o) => { o.userData.noInk = true; });
  starMesh.name = 'treeStar';

  // At night the tree's lights glow out over the snow around it (faded in and out with the daylight).
  const glows = [[0, 14, 0], [0, 30, 0]].map(([x, y, z]) => {
    const l = new PointLight(0xffc88a, 0, 55, 1); l.position.set(x, y, z); root.add(l); return l;
  });
  return {
    nest: { ...nest, x: root.position.x + nest.x, y: root.position.y + nest.y, z: root.position.z + nest.z },
    // night: 0 in full daylight, 1 at full night.
    setNight(night) { for (const l of glows) l.intensity = 22 * night; },
    nearGate: fence.nearGate,
    gate: fence,
    // The live presents supply their own standing surfaces and collision.
    groundAt() { return null; },
    // The fence keeps everyone out; inside it the skirt is walkable and the trunk is solid.
    pushOut(pos, radius, feet = -Infinity) {
      fence.pushOut(pos, radius, feet);
      const TR = 2.6, dx = pos.x - TREE_X, dz = pos.z - TREE_Z, d = Math.hypot(dx, dz), min = TR + radius;
      if (d < min) { if (d < 0.001) pos.z = TREE_Z + min; else { pos.x = TREE_X + dx / d * min; pos.z = TREE_Z + dz / d * min; } }
    },
  };
}
