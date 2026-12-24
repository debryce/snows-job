import * as THREE from 'three';
import { bake } from './bake.js';
import { BED, addIglooBed } from './igloobed.js';

// A big walk-in igloo: low-poly faceted snow dome (same triangle look as the fire pit rocks),
// covered in small snow bricks, with an arched brick tunnel entrance.
export const IGLOO_POS = new THREE.Vector3(-104, 0, 11).setLength(100); // out at the far west edge, its back almost against the glass
const R = 6;          // inner radius of the dome
const T = 0.6;        // wall thickness
const TUN_W = 1.2;    // half width of the tunnel opening
const TUN_H = 2.4;    // tunnel height
const SH = TUN_H - TUN_W; // height of the straight tunnel sides before the arch
const TUN_OUT = TUN_W + 0.8; // outer half width of the tunnel
const TUN_LEN = 3;    // how far the tunnel sticks out
const TUN_INNER = R - 0.45; // reach far enough in that the arch's top meets the curving dome with no gap
const FACE = Math.atan2(-IGLOO_POS.z, -IGLOO_POS.x); // entrance faces the middle of the globe
export const IGLOO_ROT = -FACE; // local +x points out of the entrance

function brickCanvas(w, h, rows, countFor) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.fillStyle = '#b9cadb'; g.fillRect(0, 0, w, h); // mortar gaps
  const rh = h / rows;
  for (let i = 0; i < rows; i++) {
    const n = countFor(i), bw = w / n, off = (i % 2) * bw / 2;
    for (let k = -1; k < n; k++) {
      const l = 92 + Math.random() * 6;
      g.fillStyle = `hsl(210, 35%, ${l}%)`;
      g.fillRect(k * bw + off + 2, h - (i + 1) * rh + 2, bw - 4, rh - 4);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Old snowman remains tucked around the wall: slumped snow, abandoned hats,
// scarves and branch arms. They are scenery rather than pickups.
function addSnowmanGraves(root, inkMat) {
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xcbd9e7, roughness: 1, flatShading: true });
  const stickMat = new THREE.MeshStandardMaterial({ color: 0x684126, roughness: 1, flatShading: true });
  const redMat = new THREE.MeshStandardMaterial({ color: 0x9f2833, roughness: 0.95, flatShading: true });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x315e4b, roughness: 0.95, flatShading: true });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x252a31, roughness: 0.9, flatShading: true });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xc39838, roughness: 0.9, flatShading: true });
  const graves = new THREE.Group();
  root.add(graves);

  const part = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    graves.add(m);
    const line = new THREE.Mesh(geo.clone(), inkMat);
    line.scale.setScalar(1.055);
    m.add(line);
    return m;
  };
  const branch = (x, y, z, len, ry, rz) => {
    const arm = part(new THREE.CylinderGeometry(0.055, 0.075, len, 5), stickMat, x, y, z, 0, ry, rz);
    arm.rotation.z = rz;
    return arm;
  };
  // A slumped heap of mush: a few lumpy, noise-squashed blobs run together.
  const blob = (x, z, r, h, seed) => {
    const geo = new THREE.IcosahedronGeometry(r, 2);
    const p = geo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      const k = 1 + 0.28 * Math.sin(v.x * 3.1 + seed) * Math.cos(v.z * 2.7 - seed * 1.7) + 0.16 * Math.sin(v.y * 5.3 + v.x * 4.1 + seed * 3);
      p.setXYZ(i, v.x * r * k * (1 + 0.3 * Math.sin(seed)), Math.max(-0.15, v.y * h * k), v.z * r * k);
    }
    geo.computeVertexNormals();
    return part(geo, snowMat, x, 0, z, 0, seed, 0);
  };
  const mush = (x, z, seed) => {
    blob(x, z, 0.62, 0.32, seed);
    blob(x + Math.cos(seed) * 0.5, z + Math.sin(seed) * 0.45, 0.4, 0.2, seed + 2.1);
    blob(x - Math.sin(seed * 2) * 0.45, z + Math.cos(seed * 3) * 0.4, 0.3, 0.14, seed + 4.3);
  };
  mush(-3.6, 2.4, 1.3);
  mush(-3.6, -2.4, 3.7);
  mush(0.1, 4.1, 5.2);

  // A fallen stick arm lying flat: a crooked branch with a side twig and twiggy fingers at the end.
  const arm = (x, z, ry, len) => {
    const g = new THREE.Group(); g.position.set(x, 0.07, z); g.rotation.y = ry; graves.add(g);
    const stick = (l, r, sx, sz, a) => {
      const geo = new THREE.CylinderGeometry(r * 0.75, r, l, 5).rotateZ(-Math.PI / 2).translate(l / 2, 0, 0);
      const m = new THREE.Mesh(geo, stickMat); m.position.set(sx, 0, sz); m.rotation.y = a; g.add(m);
      const i = new THREE.Mesh(geo.clone(), inkMat); i.scale.setScalar(1.06); m.add(i);
    };
    const bend = 0.18, mx = len * 0.55;
    stick(mx, 0.07, 0, 0, 0);
    stick(len - mx, 0.06, mx, 0, bend);
    const ex = mx + Math.cos(bend) * (len - mx), ez = -Math.sin(bend) * (len - mx);
    stick(0.35, 0.035, mx * 0.6, 0, 0.7);             // side twig
    for (const f of [-0.6, 0, 0.55]) stick(0.24, 0.025, ex, ez, bend + f); // fingers
  };
  arm(3.4, 3.6, -0.8, 1.2);
  arm(-3.2, 3.9, 2.6, 1.1);
  arm(-4.4, -1.0, 1.8, 1.25);
  arm(1.4, -4.8, -2.6, 1.15);

  // A top hat on its side by the wall, a bit smaller than before.
  const hat = new THREE.Group(); hat.position.set(1.4, 0.4, 4.5); hat.rotation.order = 'YXZ'; hat.rotation.set(0, 0.9, Math.PI / 2);
  hat.scale.setScalar(0.8); graves.add(hat);
  for (const [geo, y] of [[new THREE.CylinderGeometry(0.55, 0.55, 0.09, 8), -0.3], [new THREE.CylinderGeometry(0.34, 0.39, 0.62, 8), 0.04]]) {
    const m = new THREE.Mesh(geo, hatMat); m.position.y = y; hat.add(m);
    const i = new THREE.Mesh(geo.clone(), inkMat); i.scale.setScalar(1.055); m.add(i);
  }
  // A knit cap tipped over, its bobble stuck on the tip.
  const cap = new THREE.Group(); cap.position.set(-1.0, 0.33, -4.6); cap.rotation.order = 'YXZ'; cap.rotation.set(0, 0.5, Math.PI / 2 - 0.15); graves.add(cap);
  for (const [geo, mat, y] of [[new THREE.ConeGeometry(0.36, 0.62, 7), greenMat, 0], [new THREE.SphereGeometry(0.12, 6, 4), goldMat, 0.36]]) {
    const m = new THREE.Mesh(geo, mat); m.position.y = y; cap.add(m);
    const i = new THREE.Mesh(geo.clone(), inkMat); i.scale.setScalar(1.055); m.add(i);
  }
  // Scarves dropped in loose loops along the wall, out of the way.
  part(new THREE.TorusGeometry(0.5, 0.09, 5, 12), redMat, 3.1, 0.09, -3.4, Math.PI / 2, 0, 0);
  part(new THREE.BoxGeometry(0.18, 0.06, 0.9), redMat, 3.7, 0.04, -2.85, 0, -0.7, 0);
  part(new THREE.BoxGeometry(0.18, 0.06, 0.72), goldMat, 2.5, 0.04, -3.95, 0, 0.62, 0);
  part(new THREE.TorusGeometry(0.45, 0.085, 5, 12), greenMat, -4.8, 0.09, 1.3, Math.PI / 2, 0, 0);
  part(new THREE.BoxGeometry(0.17, 0.06, 0.8), greenMat, -4.4, 0.04, 2.0, 0, 0.3, 0);
}

// Gary: a melted snowman still hanging on as a lumpy mound by the back wall, with a face. You can talk to him.
const SLUSH = { x: 3.2, z: 2.3, r: 0.85 }; // just inside the door, beside the tunnel
function addSlush(root, inkMat) {
  const g = new THREE.Group(); g.name = 'Gary'; g.position.set(SLUSH.x, 0, SLUSH.z); root.add(g);
  g.rotation.y = Math.atan2(SLUSH.z - 0, -2 - SLUSH.x); // face (+x) turned toward the ladder hole at (-2, 0)
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xdfe9f3, roughness: 1, flatShading: true });
  const coal = new THREE.MeshStandardMaterial({ color: 0x1d1f23, roughness: 0.8, flatShading: true });
  const carrot = new THREE.MeshStandardMaterial({ color: 0xec7a22, roughness: 0.7, flatShading: true });
  const stickMat = new THREE.MeshStandardMaterial({ color: 0x684126, roughness: 1, flatShading: true });
  const scarf = new THREE.MeshStandardMaterial({ color: 0x3b6fa8, roughness: 0.95, flatShading: true });
  const part = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, ink = 1.06) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m);
    if (ink) { const l = new THREE.Mesh(geo.clone(), inkMat); l.scale.setScalar(ink); m.add(l); }
    return m;
  };
  // Lumpy slumped body: a wide puddle-ish base with a rounder head-lump on top, run together.
  const lump = (r, h, y, seed, sx = 1) => {
    const geo = new THREE.IcosahedronGeometry(r, 3), p = geo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      const k = 1 + 0.12 * Math.sin(v.x * 3.1 + seed) * Math.cos(v.z * 2.7 - seed) + 0.07 * Math.sin(v.y * 5.3 + v.z * 4.1 + seed * 3);
      const sag = v.y < 0 ? 1 + 0.25 * -v.y : 1; // melted base spreads out
      p.setXYZ(i, v.x * r * k * sx * sag, Math.max(-0.05 - y, v.y * h * k), v.z * r * k * sag);
    }
    geo.computeVertexNormals();
    return part(geo, snowMat, 0, y, 0, 0, seed, 0);
  };
  lump(0.88, 0.3, 0.04, 0.7, 1.08);
  lump(0.52, 0.32, 0.34, 2.3);
  for (const [a, r] of [[1.2, 0.28], [3.4, 0.22], [4.6, 0.3]]) {
    const geo = new THREE.IcosahedronGeometry(r, 1); geo.scale(1, 0.4, 1);
    part(geo, snowMat, Math.cos(a) * 0.95, 0.03, Math.sin(a) * 0.95, 0, a, 0); // melt splats around him
  }
  // Face toward the ladder (+x): plain coal eyes, a carrot nose, a coal smile and droopy coal brows.
  for (const s of [-1, 1]) {
    part(new THREE.SphereGeometry(0.06, 8, 6), coal, 0.42, 0.56, s * 0.15, 0, 0, 0, 1.12);
    part(new THREE.BoxGeometry(0.03, 0.025, 0.12), coal, 0.42, 0.65, s * 0.16, s * 0.35, 0, 0, 0);
  }
  part(new THREE.ConeGeometry(0.055, 0.32, 8), carrot, 0.6, 0.45, 0, 0, 0, -Math.PI / 2 - 0.25, 1.1);
  for (let i = 0; i < 5; i++) {
    const t = (i - 2) / 2, z = t * 0.17, y = 0.34 - (1 - t * t) * 0.05;
    part(new THREE.SphereGeometry(0.03, 6, 4), coal, 0.5 - Math.abs(t) * 0.04, y, z, 0, 0, 0, 0);
  }
  // A blue scarf sunk into the slush, its tail draped on the floor.
  part(new THREE.TorusGeometry(0.5, 0.07, 6, 16), scarf, 0, 0.26, 0, Math.PI / 2 + 0.1, 0, 0.05);
  part(new THREE.BoxGeometry(0.4, 0.05, 0.16), scarf, 0.55, 0.04, -0.42, 0, -0.5, -0.1);
  // Stick arms: rooted inside the slush at his sides, slumping out until the hands rest on the floor.
  const up = new THREE.Vector3(0, 1, 0);
  const stick = (a, b, r0, r1) => {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length();
    const m = part(new THREE.CylinderGeometry(r1, r0, len, 5), stickMat, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    m.quaternion.setFromUnitVectors(up, d.normalize());
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const s of [-1, 1]) {
    const root = V(0.05, 0.2, s * 0.7), elbow = V(0.15, 0.06, s * 1.15), hand = V(0.4, 0.03, s * 1.45);
    stick(root, elbow, 0.045, 0.04);
    stick(elbow, hand, 0.04, 0.03);
    for (const f of [-0.5, 0, 0.5]) stick(hand, V(hand.x + 0.18 * Math.cos(f + s * 0.6), 0.025, hand.z + s * 0.18 * Math.abs(Math.sin(f + s * 0.6) + 0.5)), 0.02, 0.012);
  }
  return g;
}

export function createIgloo(scene) {
  const root = new THREE.Group();
  root.position.copy(IGLOO_POS);
  root.rotation.y = -FACE; // local +x points out of the entrance
  scene.add(root);

  const ROWS = 16;
  const domeTex = brickCanvas(1024, 512, ROWS, (i) => Math.max(3, Math.round(40 * Math.cos(((i + 0.5) / ROWS) * Math.PI / 2))));
  const snow = new THREE.MeshStandardMaterial({ map: domeTex, roughness: 0.9, flatShading: true });
  const inside = new THREE.MeshStandardMaterial({ map: domeTex, color: 0xdde6ef, roughness: 0.95, flatShading: true, side: THREE.BackSide });
  const inkMat = new THREE.MeshBasicMaterial({ color: 0x1a1a1a, side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });

  // Small lumps that depend only on direction, so every shell lines up.
  const wob = (x, y, z) => 1 + 0.02 * Math.sin(x * 9.1 + z * 4.3) * Math.cos(z * 7.7 - y * 5.2) + 0.012 * Math.sin(y * 11 + x * 3);
  // Inside the doorway arch (local z/y)?
  const inArch = (z, y, w) => Math.abs(z) < w && (y < SH || z * z + (y - SH) ** 2 < w * w);

  const dome = (rad, mat) => {
    const geo = new THREE.IcosahedronGeometry(1, 5);
    const p = geo.attributes.position;
    const P = [], U = [];
    const v = new THREE.Vector3();
    for (let t = 0; t < p.count; t += 3) {
      const tri = [], uv = [];
      let cy = 0, cz = 0, cx = 0;
      for (let j = 0; j < 3; j++) { v.fromBufferAttribute(p, t + j); cx += v.x; cy += v.y; cz += v.z; }
      if (cy / 3 < -0.02) continue; // keep the top half only
      if (cx > 0 && inArch((cz / 3) * rad, (cy / 3) * rad, TUN_W + 0.1)) continue; // doorway hole
      for (let j = 0; j < 3; j++) {
        v.fromBufferAttribute(p, t + j);
        const u = Math.atan2(v.z, v.x) / (Math.PI * 2) + 0.5;
        const vv = Math.asin(Math.max(0, Math.min(1, v.y))) / (Math.PI / 2);
        const w = rad * wob(v.x, v.y, v.z);
        let x = v.x * w, y = Math.max(0, v.y * w), z = v.z * w;
        // Pull edge vertices out to the doorway outline so nothing pokes into the opening.
        if (x > 0 && inArch(z, y, TUN_W + 0.1)) {
          const W = TUN_W + 0.1;
          if (y < SH) z = Math.sign(z || 1) * W;
          else { const a = Math.atan2(y - SH, z); z = Math.cos(a) * W; y = SH + Math.sin(a) * W; }
        }
        tri.push(x, y, z); uv.push(u, vv);
      }
      // Fix the texture seam where u wraps around.
      const us = [uv[0], uv[2], uv[4]];
      if (Math.max(...us) - Math.min(...us) > 0.5) for (let j = 0; j < 3; j++) if (uv[j * 2] < 0.5) uv[j * 2] += 1;
      P.push(...tri); U.push(...uv);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    out.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    out.computeVertexNormals();
    return new THREE.Mesh(out, mat);
  };
  root.add(dome(R + T, snow), dome(R, inside), dome(R + T + 0.12, inkMat));

  // Arched tunnel entrance, extruded from a doorway-shaped outline.
  const O = TUN_OUT, W = TUN_W;
  const shape = new THREE.Shape();
  shape.moveTo(O, 0); shape.lineTo(O, SH);
  shape.absarc(0, SH, O, 0, Math.PI, false);
  shape.lineTo(-O, 0); shape.lineTo(-W, 0); shape.lineTo(-W, SH);
  shape.absarc(0, SH, W, Math.PI, 0, true);
  shape.lineTo(W, 0); shape.closePath();
  const depth = R - 0.8 + TUN_LEN + 0.8 - TUN_INNER; // retain the same exterior end
  const tGeo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 });
  tGeo.rotateY(Math.PI / 2);
  tGeo.translate(TUN_INNER, 0, 0);
  const tunTex = brickCanvas(256, 256, 2, () => 3);
  tunTex.repeat.set(1 / 2, 1 / 1.3);
  const tunMat = new THREE.MeshStandardMaterial({ map: tunTex, roughness: 0.9, flatShading: true });
  const tunnel = new THREE.Mesh(tGeo, tunMat);
  // Outline shell only outside the dome, hugging the tunnel with no gaps.
  const E = 0.07, iO = O + E;
  const inkShape = new THREE.Shape();
  inkShape.moveTo(iO, 0); inkShape.lineTo(iO, SH);
  inkShape.absarc(0, SH, iO, 0, Math.PI, false);
  inkShape.lineTo(-iO, 0); inkShape.lineTo(-W, 0); inkShape.lineTo(-W, SH);
  inkShape.absarc(0, SH, W, Math.PI, 0, true);
  inkShape.lineTo(W, 0); inkShape.closePath();
  const inkStart = R + 0.2;
  const inkGeo = new THREE.ExtrudeGeometry(inkShape, { depth: TUN_INNER + depth - inkStart + 0.05, bevelEnabled: false, curveSegments: 6 });
  inkGeo.rotateY(Math.PI / 2);
  inkGeo.translate(inkStart, 0, 0);
  const tunInk = new THREE.Mesh(inkGeo, inkMat);
  root.add(tunnel, tunInk);

  addSnowmanGraves(root, inkMat);
  addIglooBed(root, inkMat);
  const slush = addSlush(root, inkMat);
  bake(slush); // The whole figure turns as one.
  const slushRestYaw = slush.rotation.y;
  let slushTargetYaw = slushRestYaw;
  bake(root);

  const inv = new THREE.Matrix4();
  root.updateMatrixWorld();
  inv.copy(root.matrixWorld).invert();
  const local = new THREE.Vector3();
  const sides = new WeakMap(); // body position -> was it inside the dome last time
  const lastLocal = new WeakMap(); // body position -> where it was last frame (igloo space)

  // Is this point in the bricks? The doorway and its tunnel are open.
  const spot = new THREE.Vector3();
  const arch = (y, z, w) => Math.abs(z) < w && (y < SH || z * z + (y - SH) ** 2 < w * w);
  const inWall = (wx, wy, wz) => {
    const { x, y, z } = spot.set(wx, wy, wz).applyMatrix4(inv);
    if (y < 0 || (x > 0 && arch(y, z, TUN_W))) return false;
    const d = spot.length();
    return (d > R && d < R + T) || (x > TUN_INNER && x < R + TUN_LEN && arch(y, z, TUN_OUT));
  };

  const slushWorld = new THREE.Vector3(SLUSH.x, 0, SLUSH.z).applyMatrix4(root.matrixWorld);
  return {
    // The player has walked all the way through the entrance tunnel and out onto the snow.
    hasExited(p) {
      local.copy(p).applyMatrix4(inv);
      return local.x > R + TUN_LEN + 0.35;
    },
    // Standing right beside the stick bed.
    nearBed(p) {
      if (p.y > 2.6) return false;
      local.copy(p).applyMatrix4(inv);
      return Math.abs(local.x - BED.x) < BED.hx + 0.9 && Math.abs(local.z - BED.z) < BED.hz + 0.9;
    },
    // A point / view direction given relative to the bed (pillow at -x), for the wake-up scene.
    bedToWorld: (x, y, z) => new THREE.Vector3(BED.x + x, y, BED.z + z).applyMatrix4(root.matrixWorld),
    bedYaw(x, z) { const d = new THREE.Vector3(x, 0, z).transformDirection(root.matrixWorld); return Math.atan2(-d.x, -d.z); },
    // Close enough to Slush to talk to him.
    slushSpot: slushWorld,
    nearSlush(p) { return Math.hypot(p.x - slushWorld.x, p.z - slushWorld.z) < SLUSH.r + 1.6; },
    faceSlush(p) {
      local.copy(p).applyMatrix4(inv);
      const dx = local.x - slush.position.x, dz = local.z - slush.position.z;
      if (Math.hypot(dx, dz) > 1e-4) slushTargetYaw = Math.atan2(-dz, dx);
    },
    faceSlushBack() { slushTargetYaw = slushRestYaw; },
    turnSlushStep(dt) {
      const delta = Math.atan2(Math.sin(slushTargetYaw - slush.rotation.y), Math.cos(slushTargetYaw - slush.rotation.y));
      const step = Math.min(Math.abs(delta), dt * 2.4);
      slush.rotation.y += Math.sign(delta) * step;
    },
    inWall,
    // Are there bricks between these two spots on the ground (at chest height)?
    wallBetween(a, b) {
      const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
      for (let i = 0; i <= n; i++) { const k = n ? i / n : 0; if (inWall(a.x + (b.x - a.x) * k, 1, a.z + (b.z - a.z) * k)) return true; }
      return false;
    },
    // Large roaming creatures cannot use the player-sized doorway. Treat the
    // whole dome and its tunnel as solid so they route around it instead of clipping through
    // the shell while pursuing the player.
    pushCreatureOut(pt, r) {
      local.copy(pt).applyMatrix4(inv);
      const d = Math.hypot(local.x, local.z), minD = R + T + r;
      const front = R + TUN_LEN + r, side = TUN_OUT + r;
      const inTunnel = () => local.x > 0 && local.x < front && Math.abs(local.z) < side;
      if (d >= minD && !inTunnel()) return false;
      if (d < minD) {
        if (d > 1e-4) { local.x *= minD / d; local.z *= minD / d; }
        else local.z = minD;
      }
      // The entrance tunnel is too low for them as well: back out of its mouth, or off its outer side.
      if (inTunnel()) {
        if (Math.abs(local.z) < TUN_W || front - local.x < side - Math.abs(local.z)) local.x = front;
        else local.z = Math.sign(local.z) * side;
      }
      const y = pt.y;
      local.applyMatrix4(root.matrixWorld);
      if (typeof pt.set === 'function') pt.set(local.x, y, local.z);
      else { pt.x = local.x; pt.y = y; pt.z = local.z; }
      return true;
    },
    // Keep a body of radius r (feet at feetY) out of the brick walls; the tunnel lets you walk inside.
    pushOut(pt, r, feetY = 0) {
      if (feetY > R + T || feetY < -0.3) return;
      local.copy(pt).applyMatrix4(inv);
      const prev = lastLocal.get(pt);
      // Tunnel side walls are two solid slabs. Push out the way the body came
      // from, so touching the end of a wall never snaps you through it.
      if (feetY < SH + TUN_OUT) {
        const x0 = TUN_INNER, x1 = R + TUN_LEN;
        const az = Math.abs(local.z), sg = Math.sign(local.z) || 1;
        if (local.x > x0 && local.x < x1 + r && az > TUN_W - r && az < TUN_OUT + r) {
          const pAz = prev ? Math.abs(prev.z) : az, pX = prev ? prev.x : local.x;
          const penEnd = x1 + r - local.x, penIn = az - (TUN_W - r), penOut = TUN_OUT + r - az;
          let side;
          if (pX >= x1 + r - 0.02) side = 'end';
          else if (pAz <= TUN_W - r + 0.02) side = 'in';
          else if (pAz >= TUN_OUT + r - 0.02) side = 'out';
          else side = penEnd <= penIn && penEnd <= penOut ? 'end' : penIn <= penOut ? 'in' : 'out';
          if (side === 'end') local.x = x1 + r;
          else if (side === 'in') local.z = sg * (TUN_W - r);
          else local.z = sg * (TUN_OUT + r);
        }
      }
      // The arched tunnel roof stops the head when jumping inside it.
      let bumped = false;
      if (local.x > TUN_INNER - r && local.x < R + TUN_LEN + r && Math.abs(local.z) < TUN_W && feetY < TUN_H) {
        const az = Math.min(TUN_W, Math.abs(local.z) + r * 0.5);
        const maxEye = SH + Math.sqrt(Math.max(0, TUN_W * TUN_W - az * az)) - 0.2;
        if (pt.y > maxEye && maxEye > feetY + 0.9) { pt.y = maxEye; bumped = true; }
      }
      const inTunnel = local.x > 0 && Math.abs(local.z) < TUN_W && feetY < TUN_H - 1;
      if (inTunnel) sides.delete(pt); // walking through the doorway: either side is fine
      else {
        // Dome wall ring, at the height of the body.
        const h = Math.min(feetY, R - 0.5), hh = Math.min(Math.max(feetY, pt.y + 0.15), R - 0.5); // the curving wall meets the head first inside
        const inner = Math.sqrt(Math.max(0, R * R - hh * hh)), outer = Math.sqrt(Math.max(0, (R + T) ** 2 - h * h));
        const d = Math.hypot(local.x, local.z);
        // Remember which side of the wall each body was on, so a big step (or a laggy frame) can never
        // carry it through: it always gets pushed back to the side it came from.
        let wasIn = sides.get(pt);
        if (d > inner - r && d < outer + r && d > 1e-4) {
          if (wasIn === undefined) wasIn = d < (inner + outer) / 2;
          const to = wasIn ? inner - r : outer + r;
          local.x *= to / d; local.z *= to / d;
        } else wasIn = d <= inner - r;
        sides.set(pt, wasIn);
      }
      // Slush himself is solid.
      const sd = Math.hypot(local.x - SLUSH.x, local.z - SLUSH.z), sm = SLUSH.r + r;
      if (sd < sm && sd > 1e-4 && feetY < 1) { local.x = SLUSH.x + (local.x - SLUSH.x) * sm / sd; local.z = SLUSH.z + (local.z - SLUSH.z) * sm / sd; }
      // So is the bed: out by the nearest side.
      const bx = local.x - BED.x, bz = local.z - BED.z, ox = BED.hx + r - Math.abs(bx), oz = BED.hz + r - Math.abs(bz);
      if (feetY < 0.3 && ox > 0 && oz > 0) {
        if (ox < oz) local.x += (Math.sign(bx) || 1) * ox; else local.z += (Math.sign(bz) || 1) * oz;
      }
      lastLocal.set(pt, { x: local.x, z: local.z });
      const y = pt.y;
      local.applyMatrix4(root.matrixWorld);
      if (typeof pt.set === 'function') pt.set(local.x, y, local.z);
      else { pt.x = local.x; pt.y = y; pt.z = local.z; }
      return bumped;
    },
  };
}
