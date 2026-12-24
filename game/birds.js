import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildBird } from './enemies.js';

// Five of the player's drawn birds. By day they fly around high over the globe; when it gets dark they
// go back to their nest on the giant Christmas tree and sleep in it, wings folded, until morning.
// All five share a few instanced meshes: one body and two wings, each with its ink outline.

const COUNT = 5, SPEED = 7.5, LAND_TIME = 2.6;
const NEST_SIZE = 0.36, FLY_SIZE = 0.62; // a bit smaller when snuggled up, so all five fit in the nest
const rnd = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = THREE.MathUtils.smoothstep;

// Positions, normals and one flat colour, ready to merge.
function plain(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  if (color) {
    const a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) color.toArray(a, i);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  }
  return g;
}

// A messy ring of bent twigs, a straw lining, and a couple of twigs holding it on the bough.
function buildNest(nest) {
  const group = new THREE.Group();
  const solid = [], ink = [];
  let seed = 77;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const twig = (pts, t, hex, inkT = 0.014) => {
    const curve = new THREE.CatmullRomCurve3(pts), n = pts.length * 2;
    solid.push(plain(new THREE.TubeGeometry(curve, n, t, 5), new THREE.Color(hex)));
    if (inkT) ink.push(plain(new THREE.TubeGeometry(curve, n, t + inkT, 5)));
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const BARK = [0x5a3820, 0x6f4a2b, 0x7d5734, 0x4a2c18], STRAW = [0xd9b565, 0xc79c4a, 0xe6cb85];
  const bowl = new THREE.SphereGeometry(nest.r * 0.9, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.55, 1);
  ink.push(plain(bowl.clone().scale(1.04, 1.04, 1.04)));
  solid.push(plain(bowl, new THREE.Color(0x4a2c18)));
  solid.push(plain(new THREE.CylinderGeometry(nest.r * 0.86, nest.r * 0.7, 0.14, 18).translate(0, -0.09, 0), new THREE.Color(0xb98f45)));
  for (let i = 0; i < 44; i++) { // woven round the rim, each a little off the circle, some ends poking out
    const a = i * 2.399, arc = 0.8 + r() * 0.9, y = -0.3 + (i / 44) * 0.46, rad = nest.r * (0.8 + 0.18 * ease(y, -0.3, 0.05)) + (r() - 0.5) * 0.06;
    const tilt = (r() - 0.5) * 0.16, poke = r() < 0.35 ? 0.14 : 0.02, pts = [];
    for (let k = 0; k <= 5; k++) { const f = k / 5, b = a + arc * f, q = rad + (k === 5 ? poke : 0) + (r() - 0.5) * 0.02; pts.push(V(Math.sin(b) * q, y + tilt * (f - 0.5), Math.cos(b) * q)); }
    twig(pts, 0.022 + r() * 0.014, BARK[i % 4]);
  }
  for (let i = 0; i < 30; i++) { // straw lining
    const a = r() * 6.28, q = r() * nest.r * 0.6, b = r() * 6.28, l = 0.15 + r() * 0.15, x = Math.sin(a) * q, z = Math.cos(a) * q;
    twig([V(x - Math.sin(b) * l, 0.0, z - Math.cos(b) * l), V(x, 0.03 + r() * 0.02, z), V(x + Math.sin(b) * l, 0.0, z + Math.cos(b) * l)], 0.011, STRAW[i % 3], 0);
  }
  // Branches from the tree (local -z points back at the trunk) forking under the bowl.
  twig([V(0, -0.5, -2.2), V(0.05, -0.55, -0.9), V(-0.03, -0.46, 0.1), V(0.1, -0.3, 0.95)], 0.07, 0x4a2e1c, 0.025);
  for (const s of [-1, 1]) twig([V(0, -0.55, -0.9), V(s * 0.4, -0.45, -0.2), V(s * 0.72, -0.2, 0.35)], 0.045, 0x4a2e1c, 0.02);
  const add = (list, m) => group.add(new THREE.Mesh(mergeGeometries(list), m));
  add(solid, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
  add(ink, new THREE.MeshBasicMaterial({ color: 0x141414, side: THREE.BackSide }));
  group.position.set(nest.x, nest.y, nest.z);
  group.rotation.y = nest.a;
  return group;
}

// `nest` is { x, y, z, a, r }: its middle, the direction it faces out of the tree, and its radius.
// `keepOut` lists tall things to steer round: [x, z, radius].
export function createBirds(scene, nest, keepOut, saved, startHours) {
  const group = new THREE.Group();
  group.userData.noMap = true;
  scene.add(group);
  group.add(buildNest(nest));

  // ---- The bird, split into body, wing and wing ----
  const model = buildBird();
  model.body.position.set(0, 0, 0); model.body.scale.setScalar(1);
  model.root.updateMatrixWorld(true);
  const wingPivots = model.body.children.filter((o) => o.userData.idlePart === 'wing');
  const pivotPos = wingPivots.map((w) => w.position.clone());
  const featherM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
  const inkM = new THREE.MeshBasicMaterial({ color: 0x141414, side: THREE.BackSide });
  const instanced = (pivot, skip) => {
    const solid = [], ink = [], inv = new THREE.Matrix4().copy(pivot.matrixWorld).invert(), m = new THREE.Matrix4();
    const walk = (o) => {
      if (skip.includes(o)) return;
      if (o.isMesh) {
        const outline = o.material.side === THREE.BackSide;
        (outline ? ink : solid).push(plain(o.geometry, outline ? null : o.material.color).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld)));
      }
      o.children.forEach(walk);
    };
    walk(pivot);
    return [[solid, featherM], [ink, inkM]].map(([list, mtl]) => {
      const im = new THREE.InstancedMesh(mergeGeometries(list), mtl, COUNT);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      group.add(im);
      return im;
    });
  };
  const bodyMeshes = instanced(model.body, wingPivots), wingMeshes = wingPivots.map((w) => instanced(w, []));

  // ---- Where each one sleeps: four round the edge, nose to tail, and one on top in the middle ----
  const perch = (i) => {
    const a = nest.a + i * Math.PI / 2;
    return i === 4 ? { p: new THREE.Vector3(nest.x, nest.y + 0.2, nest.z), yaw: nest.a }
      : { p: new THREE.Vector3(nest.x + Math.sin(a) * 0.36, nest.y + 0.1, nest.z + Math.cos(a) * 0.36), yaw: a + Math.PI / 2 };
  };
  const out = new THREE.Vector3(Math.sin(nest.a), 0, Math.cos(nest.a));
  const gate = new THREE.Vector3(nest.x, nest.y + 2.5, nest.z).addScaledVector(out, 10); // open air in front of the nest

  const pickSpot = (b) => {
    for (let k = 0; k < 20; k++) {
      const a = rnd(0, Math.PI * 2), d = rnd(18, 72);
      b.goal.set(Math.sin(a) * d, rnd(25, 44), Math.cos(a) * d);
      if (keepOut.every(([x, z, r]) => Math.hypot(b.goal.x - x, b.goal.z - z) > r + 6)) break;
    }
    b.goalT = rnd(8, 16);
  };
  const isNight = (h) => h >= 18.5 || h < 6.5;

  // mode: 'fly', 'land' and 'leave' (following a curve in or out of the nest), 'sleep'.
  const birds = Array.from({ length: COUNT }, (_, i) => {
    const b = {
      i, mode: 'fly', pos: new THREE.Vector3(), goal: new THREE.Vector3(), goalT: 0, yaw: rnd(-3, 3), pitch: 0, bank: 0,
      flap: rnd(0, 6), beat: 1, glideT: rnd(0, 5), fold: 0, t: 0, wait: i * 1.6 + rnd(0, 1), perch: perch(i),
      from: new THREE.Vector3(), c1: new THREE.Vector3(), c2: new THREE.Vector3(), to: new THREE.Vector3(),
    };
    pickSpot(b); b.pos.copy(b.goal); pickSpot(b);
    return b;
  });
  const sleepNow = (b) => { b.mode = 'sleep'; b.pos.copy(b.perch.p); b.yaw = b.perch.yaw; b.pitch = b.bank = 0; b.fold = 1; };
  const restore = (s) => {
    if (!Array.isArray(s?.birds)) return false;
    birds.forEach((b, i) => {
      const o = s.birds[i];
      if (!o) return;
      if (o.asleep) sleepNow(b);
      else if ([o.x, o.y, o.z, o.yaw].every(Number.isFinite)) { b.mode = 'fly'; b.pos.set(o.x, o.y, o.z); b.yaw = o.yaw; b.fold = 0; }
    });
    return true;
  };
  if (!restore(saved) && isNight(startHours)) birds.forEach(sleepNow);

  const want = new THREE.Vector3(), before = new THREE.Vector3();
  const bezier = (b, k) => {
    const u = 1 - k;
    b.pos.set(0, 0, 0).addScaledVector(b.from, u * u * u).addScaledVector(b.c1, 3 * u * u * k).addScaledVector(b.c2, 3 * u * k * k).addScaledVector(b.to, k * k * k);
  };

  function fly(b, dt, night) {
    b.wait -= dt;
    const home = night && b.wait <= 0;
    if (home) b.goal.copy(gate);
    else if ((b.goalT -= dt) <= 0 || b.pos.distanceTo(b.goal) < 6) pickSpot(b);
    if (home && b.pos.distanceTo(gate) < 5) { // swoop in from here
      b.mode = 'land'; b.t = 0;
      b.from.copy(b.pos); b.to.copy(b.perch.p);
      b.c1.set(Math.sin(b.yaw), 0, Math.cos(b.yaw)).multiplyScalar(4).add(b.pos);
      b.c2.copy(b.to).addScaledVector(out, 3); b.c2.y += 1.6;
      return;
    }
    want.subVectors(b.goal, b.pos);
    const climb = THREE.MathUtils.clamp(want.y / Math.max(6, Math.hypot(want.x, want.z)), -0.45, 0.45);
    want.y = 0; want.normalize();
    // Curve round the tree and the castle instead of through them.
    for (const [x, z, r] of keepOut) {
      const dx = b.pos.x - x, dz = b.pos.z - z, d = Math.hypot(dx, dz) || 1, ox = dx / d, oz = dz / d;
      const inward = -(want.x * ox + want.z * oz);
      if (d > r + 9 || inward <= 0) continue;
      const near = inward * d; // how far along the straight line it passes closest
      if (near >= Math.hypot(b.goal.x - b.pos.x, b.goal.z - b.pos.z) || d * d - near * near > (r + 2) ** 2) continue; // clear already
      const side = want.x * -oz + want.z * ox >= 0 ? 1 : -1, push = THREE.MathUtils.clamp((r + 3 - d) / 4, 0, 1.5);
      want.set(-oz * side + ox * push, 0, ox * side + oz * push).normalize();
    }
    const turn = wrap(Math.atan2(want.x, want.z) - b.yaw), rate = THREE.MathUtils.clamp(turn * 1.6, -2, 2);
    b.yaw = wrap(b.yaw + rate * dt);
    b.pitch += (climb - b.pitch) * Math.min(1, dt * 1.5);
    b.bank += (-rate * 0.4 - b.bank) * Math.min(1, dt * 3);
    b.pos.x += Math.sin(b.yaw) * Math.cos(b.pitch) * SPEED * dt;
    b.pos.z += Math.cos(b.yaw) * Math.cos(b.pitch) * SPEED * dt;
    b.pos.y += Math.sin(b.pitch) * SPEED * dt;
    // A spell of flapping, then a glide; always flapping to climb.
    b.glideT += dt;
    const flapping = b.pitch > 0.12 || b.glideT % 5 < 3.2;
    b.beat += ((flapping ? 1 : 0.1) - b.beat) * Math.min(1, dt * 4);
    b.fold += (0 - b.fold) * Math.min(1, dt * 5);
  }

  function follow(b, dt) {
    const landing = b.mode === 'land';
    b.t = Math.min(1, b.t + dt / LAND_TIME);
    before.copy(b.pos);
    bezier(b, landing ? 1 - (1 - b.t) ** 1.6 : b.t ** 1.5); // slows down to land, speeds up to leave
    want.subVectors(b.pos, before);
    if (want.lengthSq() > 1e-8) {
      const settle = landing ? ease(b.t, 0.7, 1) : 0;
      const yaw = Math.atan2(want.x, want.z);
      b.yaw = wrap(b.yaw + wrap(yaw + wrap(b.perch.yaw - yaw) * settle - b.yaw) * Math.min(1, dt * 7));
      const pitch = landing ? 0.35 * Math.sin(b.t * Math.PI) : Math.atan2(want.y, Math.hypot(want.x, want.z)); // flares back to brake
      b.pitch += (pitch - b.pitch) * Math.min(1, dt * 5);
    }
    b.bank += -b.bank * Math.min(1, dt * 4);
    b.beat = 1.25;
    b.fold = landing ? ease(b.t, 0.85, 1) : 1 - ease(b.t, 0, 0.12);
    if (b.t < 1) return;
    if (landing) b.mode = 'sleep';
    else { b.mode = 'fly'; b.wait = b.i * 1.6; pickSpot(b); }
  }

  function sleep(b, dt, night) {
    const k = Math.min(1, dt * 4);
    b.pos.lerp(b.perch.p, k);
    b.yaw = wrap(b.yaw + wrap(b.perch.yaw - b.yaw) * k);
    b.pitch += (-0.12 - b.pitch) * k; b.bank -= b.bank * k; // nose down, dozing
    b.fold += (1 - b.fold) * k; b.beat = 0;
    if (night) { b.wait = 1 + b.i * 1.6; return; }
    if ((b.wait -= dt) > 0) return;
    b.mode = 'leave'; b.t = 0;
    b.from.copy(b.pos); b.to.copy(gate);
    b.c1.copy(b.pos); b.c1.y += 1.8; b.c1.addScaledVector(out, 0.8);
    b.c2.copy(gate).addScaledVector(out, -4);
  }

  // Posed on a small stand-in skeleton, then copied into the instances.
  const root = new THREE.Object3D(), wings = pivotPos.map(() => new THREE.Object3D());
  root.rotation.order = 'YXZ';
  root.add(...wings);
  let time = 0;
  const pose = (b) => {
    const asleep = b.mode === 'sleep';
    const size = THREE.MathUtils.lerp(NEST_SIZE, FLY_SIZE, ease(b.pos.distanceTo(b.perch.p), 0.5, 7));
    root.position.copy(b.pos);
    root.rotation.set(-b.pitch, b.yaw, b.bank);
    const breath = asleep ? Math.sin(time * 1.6 + b.i * 1.3) * 0.035 : 0;
    root.scale.set(size * (1 + breath * 0.5), size * (1 + breath), size);
    const flap = (Math.sin(b.flap) * 0.65 * b.beat + 0.12) * (1 - b.fold);
    wings.forEach((w, k) => {
      const s = Math.sign(pivotPos[k].x);
      w.position.copy(pivotPos[k]); w.position.x += s * 0.1 * b.fold; w.position.z += 0.2 * b.fold;
      w.rotation.set(0, s * 1.5 * b.fold, s * flap); // folded: swept back along the sides
      w.scale.x = 1 - 0.3 * b.fold;
    });
    root.updateMatrixWorld(true);
    for (const m of bodyMeshes) m.setMatrixAt(b.i, root.matrixWorld);
    wings.forEach((w, k) => { for (const m of wingMeshes[k]) m.setMatrixAt(b.i, w.matrixWorld); });
  };

  return {
    update(dt, hours, visible) {
      group.visible = visible;
      time += dt;
      const night = isNight(hours);
      for (const b of birds) {
        b.flap += dt * (b.mode === 'fly' ? 11 : 17);
        if (b.mode === 'fly') {
          if (!night) b.wait = b.i * 1.6; // they head home one after another
          fly(b, dt, night);
        } else if (b.mode === 'sleep') sleep(b, dt, night);
        else follow(b, dt);
        if (visible) pose(b);
      }
      if (visible) for (const m of [...bodyMeshes, ...wingMeshes.flat()]) m.instanceMatrix.needsUpdate = true;
    },
    restore,
    save: () => ({ birds: birds.map((b) => ({ x: b.pos.x, y: b.pos.y, z: b.pos.z, yaw: b.yaw, asleep: b.mode === 'sleep' || b.mode === 'land' })) }),
  };
}
