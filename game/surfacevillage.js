import * as THREE from 'three';
import { nearby } from './nearby.js';
import { PointLight } from './gfx.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bake } from './bake.js';
import { PARK, buildPark, blendGravel } from './park.js';

// The village on the south side of the snow globe: a main street running south from the open middle
// with a row of homes down each side (the original cabin is one of them), then the street turns west
// near the glass with a few more homes. Every house is different, built in the cabin's style: wobbly
// plank walls, shingled roofs heavy with snow, framed cross-paned windows, doors, chimneys and icicles.
// All of it is merged into one mesh per material (plus one ink shell) so it stays cheap to draw.

const canvasTex = (draw, S = 256) => {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  draw(c.getContext('2d'), S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};
let ts = 3;
const r = () => ((ts = (ts * 16807) % 2147483647) / 2147483647);
// Near-white textures: each house tints them with its own colours (vertex colours).
const plankTex = () => canvasTex((g, S) => {
  const n = 4, ph = S / n;
  for (let i = 0; i < n; i++) {
    const k = 200 + r() * 45 | 0;
    g.fillStyle = `rgb(${k},${k},${k})`; g.fillRect(0, i * ph, S, ph);
    for (let j = 0; j < 12; j++) {
      g.strokeStyle = `rgba(40,25,15,${0.06 + r() * 0.12})`; g.lineWidth = 1 + r() * 1.5;
      const y = i * ph + r() * ph; g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= S; x += 16) g.lineTo(x, y + Math.sin(x * 0.03 + j) * 2.5);
      g.stroke();
    }
    if (r() < 0.6) { g.fillStyle = 'rgba(50,30,15,0.4)'; g.beginPath(); g.ellipse(r() * S, i * ph + ph / 2, 7, 4, 0, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(25,15,8,0.8)'; g.fillRect(0, i * ph, S, 3);
  }
});
const shingleTex = () => canvasTex((g, S) => {
  g.fillStyle = '#ddd'; g.fillRect(0, 0, S, S);
  const rows = 6, rh = S / rows, cw = S / 5;
  for (let i = 0; i < rows; i++) for (let j = -1; j < 6; j++) {
    const x = j * cw + (i % 2) * cw / 2, k = 175 + r() * 70 | 0;
    g.fillStyle = `rgb(${k},${k},${k})`;
    g.beginPath(); g.moveTo(x + 2, i * rh); g.lineTo(x + 2, i * rh + rh * 0.6);
    g.quadraticCurveTo(x + cw / 2, i * rh + rh * 1.25, x + cw - 2, i * rh + rh * 0.6); g.lineTo(x + cw - 2, i * rh); g.fill();
    g.strokeStyle = 'rgba(30,20,15,0.7)'; g.lineWidth = 2; g.stroke();
  }
});
const stoneTex = () => canvasTex((g, S) => {
  g.fillStyle = '#5c5650'; g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 32) for (let x = -(y / 32 % 2) * 24; x < S; x += 48) {
    const k = 130 + r() * 60 | 0;
    g.fillStyle = `rgb(${k},${k - 4},${k - 10})`;
    g.beginPath(); g.roundRect(x + 3, y + 3, 42 + r() * 4, 26, 8); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x + 8, y + 6, 20, 4);
  }
});

// Loose gravel: pebbles in many greys and browns, each with a dark underside, and a little snow caught between them.
const gravelTex = () => canvasTex((g, S) => {
  g.fillStyle = '#6f6860'; g.fillRect(0, 0, S, S);
  const tones = ['#a49a8c', '#8d8478', '#b9b0a2', '#7c766f', '#9a8a74', '#c9c3b8'];
  for (let i = 0; i < 620; i++) {
    const x = r() * S, y = r() * S, w = 4 + r() * 6, h = w * (0.6 + r() * 0.3), a = r() * 3, tone = i % 17 ? tones[i % 6] : '#eef4fb';
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      if (x + ox < -14 || x + ox > S + 14 || y + oy < -14 || y + oy > S + 14) continue;
      g.fillStyle = 'rgba(35,28,24,0.75)'; g.beginPath(); g.ellipse(x + ox + 1, y + oy + 1.6, w + 1, h + 1, a, 0, 7); g.fill();
      g.fillStyle = tone; g.beginPath(); g.ellipse(x + ox, y + oy, w, h, a, 0, 7); g.fill();
    }
  }
});

const WALL = { brown: 0xb3825a, pale: 0xd9b98f, red: 0xb04a3c, blue: 0x7896b0, green: 0x77976c, yellow: 0xe0bb5e, cream: 0xeadfc8, grey: 0xa29b92 };
const ROOF = { brown: 0x7a4d34, slate: 0x5b6673, red: 0x93402f, green: 0x46684b, dark: 0x4d3c34 };
const DOOR = { brown: 0x8d5d3c, red: 0xa3322b, green: 0x356440, blue: 0x34507a, cream: 0xeadfc8 };

export function createSurfaceVillage(scene, heightAt) {
  const root = new THREE.Group();
  scene.add(root);
  const mats = {
    wall: new THREE.MeshStandardMaterial({ map: plankTex(), vertexColors: true, roughness: 0.9 }),
    roof: new THREE.MeshStandardMaterial({ map: shingleTex(), vertexColors: true, roughness: 0.9 }),
    stone: new THREE.MeshStandardMaterial({ map: stoneTex(), roughness: 0.95 }),
    frame: new THREE.MeshStandardMaterial({ color: 0x3a2416, roughness: 0.8 }),
    snow: new THREE.MeshStandardMaterial({ color: 0xf8fbff, roughness: 1 }),
    ice: new THREE.MeshStandardMaterial({ color: 0xd8f0ff, roughness: 0.15, transparent: true, opacity: 0.8 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xffd47b, emissive: 0xffa52f, emissiveIntensity: 0.6, roughness: 0.25 }),
    pine: new THREE.MeshStandardMaterial({ color: 0x2f5a35, roughness: 0.9, flatShading: true }),
    leaf: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }),
    berry: new THREE.MeshStandardMaterial({ color: 0xc0262b, roughness: 0.5 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x263039, roughness: 0.6, metalness: 0.3 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x684126, roughness: 0.92 }),
    wire: new THREE.MeshStandardMaterial({ color: 0x183126, roughness: 0.8 }),
    bulbGold: new THREE.MeshStandardMaterial({ color: 0xffc45a, emissive: 0xff9a28, emissiveIntensity: 2.2, roughness: 0.25 }),
    bulbRed: new THREE.MeshStandardMaterial({ color: 0xf05a4f, emissive: 0xc92d24, emissiveIntensity: 1.8, roughness: 0.25 }),
    bulbGreen: new THREE.MeshStandardMaterial({ color: 0x70c87b, emissive: 0x268b43, emissiveIntensity: 1.7, roughness: 0.25 }),
    path: new THREE.MeshStandardMaterial({ color: 0xd9e4ed, roughness: 1, flatShading: true }),
    gravel: new THREE.MeshStandardMaterial({ roughness: 1 }), // gets its texture just before the park is built
    black: new THREE.MeshBasicMaterial({ color: 0x000000 }),
  };
  const doorInk = new THREE.MeshBasicMaterial({ color: 0x17120f, side: THREE.BackSide });
  const NO_INK = new Set(['black', 'glass', 'ice', 'path', 'gravel', 'wire', 'bulbGold', 'bulbRed', 'bulbGreen']);
  const parts = Object.fromEntries(Object.keys(mats).map((k) => [k, []]));
  const inkParts = [];
  const colliders = [];
  const posts = [];
  const col = new THREE.Color();
  const M = new THREE.Matrix4(), L = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1);
  const bb = new THREE.Box3(), size = new THREE.Vector3(), mid = new THREE.Vector3();

  // One piece: given in its own frame, wobbled a little, UV'd in metres, tinted, then moved by `local`
  // (inside a house) and the house's own matrix.
  let house = new THREE.Matrix4(), seed = 1;
  const put = (kind, geo, x = 0, y = 0, z = 0, o = {}) => {
    if (geo.index) geo = geo.toNonIndexed();
    const p = geo.attributes.position, n = geo.attributes.normal, cnt = p.count;
    const uv = new Float32Array(cnt * 2), cl = new Float32Array(cnt * 3), tile = o.tile ?? 1;
    col.set(o.color ?? 0xffffff);
    for (let i = 0; i < cnt; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
      let u, v;
      if (ax >= ay && ax >= az) { u = pz; v = py; } else if (ay >= az) { u = o.slope ? pz : px; v = o.slope ? px : pz; } else { u = px; v = py; }
      uv[i * 2] = u / tile; uv[i * 2 + 1] = v / tile;
      if (o.shade && i % 3 === 0) col.set(o.shade((px + p.getX(i + 1) + p.getX(i + 2)) / 3, (py + p.getY(i + 1) + p.getY(i + 2)) / 3, (pz + p.getZ(i + 1) + p.getZ(i + 2)) / 3)); // a colour for each face
      cl[i * 3] = col.r; cl[i * 3 + 1] = col.g; cl[i * 3 + 2] = col.b;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    const w = o.wob ?? 0.02;
    if (w) {
      const s = seed + (o.seed ?? 0);
      for (let i = 0; i < cnt; i++) {
        const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
        const n1 = Math.sin(px * 1.7 + s) * Math.sin(py * 2.3 + s * 1.3) + 0.5 * Math.sin(pz * 2.9 + px * 1.1 + s * 2.1);
        const n2 = Math.sin(pz * 1.9 + s * 0.7) * Math.cos(py * 1.6 + s) + 0.5 * Math.cos(px * 3.1 - s);
        p.setXYZ(i, px + n1 * w, py + n2 * w * 0.6, pz + (n1 - n2) * w * 0.5);
      }
    }
    geo.computeVertexNormals();
    L.compose(V.set(x, y, z), q.setFromEuler(e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)), o.scale ?? S1);
    if (o.pre) L.premultiply(o.pre);
    M.multiplyMatrices(house, L);
    if (o.ink !== false && !NO_INK.has(kind) && !doorSink) {
      // Ink shell: the same piece, a fixed few centimetres bigger in every direction, drawn inside-out.
      const k = new THREE.BufferGeometry().setAttribute('position', p.clone());
      bb.setFromBufferAttribute(p); bb.getSize(size); bb.getCenter(mid);
      const t = o.inkW ?? 0.04;
      k.translate(-mid.x, -mid.y, -mid.z).scale((size.x + t * 2) / Math.max(size.x, 0.01), (size.y + t * 2) / Math.max(size.y, 0.01), (size.z + t * 2) / Math.max(size.z, 0.01)).translate(mid.x, mid.y, mid.z);
      inkParts.push(k.applyMatrix4(M));
    }
    (doorSink || parts[kind]).push(geo.applyMatrix4(M));
  };
  // While a door is being built its pieces go here instead (in the door's own hinge frame).
  let doorSink = null;
  const doors = [];
  const box = (w, h, d, sx = 1, sy = 1, sz = 1) => new THREE.BoxGeometry(w, h, d, sx, sy, sz);
  const faceM = (face, half) => new THREE.Matrix4().makeRotationY({ front: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 }[face])
    .multiply(new THREE.Matrix4().makeTranslation(0, 0, half));

  // A framed, cross-paned, warmly lit window on a wall face (u across, y up, the wall surface at z = 0).
  function windowOn(pre, u, y, w, h, s) {
    put('frame', box(w + 0.22, h + 0.22, 0.12), u, y, 0.05, { pre, wob: 0.01 });
    put('glass', box(w, h, 0.06), u, y, 0.09, { pre, wob: 0 });
    put('frame', box(0.07, h, 0.05), u, y, 0.13, { pre, wob: 0 });
    put('frame', box(w, 0.07, 0.05), u, y, 0.13, { pre, wob: 0 });
    put('frame', box(w + 0.45, 0.09, 0.28), u, y - h / 2 - 0.14, 0.13, { pre, wob: 0.01 });
    put('snow', new THREE.CapsuleGeometry(0.07, w + 0.2, 3, 6).rotateZ(Math.PI / 2), u, y - h / 2 - 0.05, 0.16, { pre, wob: 0.02, scale: new THREE.Vector3(1, 0.8, 1.4) });
    if (s.shutters) for (const sd of [-1, 1]) {
      put('wall', box(w * 0.46, h + 0.1, 0.06, 1, 2, 1), u + sd * (w / 2 + 0.13 + w * 0.23), y, 0.06, { pre, color: DOOR[s.shutters] ?? WALL[s.shutters], tile: 0.5, ry: 0 });
      put('frame', box(w * 0.3, 0.05, 0.04), u + sd * (w / 2 + 0.13 + w * 0.23), y + h * 0.18, 0.1, { pre, wob: 0 });
      put('frame', box(w * 0.3, 0.05, 0.04), u + sd * (w / 2 + 0.13 + w * 0.23), y - h * 0.18, 0.1, { pre, wob: 0 });
    }
    if (s.boxes) {
      put('frame', box(w + 0.3, 0.26, 0.32), u, y - h / 2 - 0.35, 0.2, { pre, wob: 0.01 });
      for (let i = 0; i < 4; i++) put('pine', new THREE.ConeGeometry(0.13, 0.38, 5), u - w / 2 + 0.05 + i * (w - 0.1) / 3, y - h / 2 - 0.08, 0.2, { pre, rz: (i - 1.5) * 0.25, wob: 0 });
      put('berry', new THREE.SphereGeometry(0.05, 6, 4), u - w * 0.15, y - h / 2 - 0.12, 0.33, { pre, wob: 0, ink: false });
      put('berry', new THREE.SphereGeometry(0.05, 6, 4), u + w * 0.2, y - h / 2 - 0.1, 0.32, { pre, wob: 0, ink: false });
    }
  }

  // A gable roof over a W x D box of height H (ridge along local z; `side` turns it so the ridge runs along x).
  function gable(W, D, H, rise, over, s, sideways, pre0) {
    const pre = sideways ? new THREE.Matrix4().makeRotationY(Math.PI / 2).premultiply(pre0 ?? new THREE.Matrix4()) : pre0;
    const span = sideways ? D : W, len = sideways ? W : D, half = span / 2;
    const a = Math.atan2(rise, half), L0 = Math.hypot(half, rise) + over, rc = ROOF[s.roof];
    for (const sd of [-1, 1]) {
      const dx = sd * Math.cos(a), dy = -Math.sin(a), nx = sd * Math.sin(a), ny = Math.cos(a);
      const cx = dx * L0 / 2, cy = H + rise + dy * L0 / 2;
      put('roof', box(L0, 0.22, len + over * 2, 3, 1, 6), cx + nx * 0.11, cy + ny * 0.11, 0, { pre, rz: -sd * a, color: rc, slope: true, tile: 1.2 });
      put('snow', box(L0 - 0.15, 0.24, len + over * 2 - 0.12, 6, 1, 10), cx + nx * 0.3, cy + ny * 0.3, 0, { pre, rz: -sd * a, wob: 0.05 });
      // Icicles along the eave.
      const ex = dx * L0, ey = H + rise + dy * L0;
      for (let z = -len / 2 - over + 0.3; z < len / 2 + over - 0.2; z += 0.38 + Math.abs(Math.sin(z * 5 + seed)) * 0.3) {
        const h = 0.18 + Math.abs(Math.sin(z * 3.7 + seed + sd)) * 0.4;
        put('ice', new THREE.ConeGeometry(0.05, h, 5).rotateX(Math.PI), ex, ey - h / 2, z, { pre, wob: 0 });
      }
    }
    put('snow', new THREE.CapsuleGeometry(0.24, len + over * 2 - 0.4, 4, 8).rotateX(Math.PI / 2), 0, H + rise + 0.32, 0, { pre, wob: 0.04 });
    for (const end of [-1, 1]) {
      const sh = new THREE.Shape(); sh.moveTo(-half, 0); sh.lineTo(half, 0); sh.lineTo(0, rise); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: false }).translate(0, 0, -0.1);
      put('wall', g, 0, H, end * (len / 2 - 0.1), { pre, color: WALL[s.wall], wob: 0.02 });
      // Bargeboards along the gable edges.
      for (const sd of [-1, 1]) put('frame', box(L0 - 0.1, 0.18, 0.12), sd * (L0 - 0.1) / 2 * Math.cos(a), H + rise - (L0 - 0.1) / 2 * Math.sin(a) + 0.05, end * (len / 2 + over - 0.02), { pre, rz: -sd * a, wob: 0.01 });
    }
    return { pre, len, half };
  }

  function hip(W, D, H, rise, over, s) {
    const k = Math.SQRT2;
    put('roof', new THREE.ConeGeometry(1, rise, 4, 3).rotateY(Math.PI / 4), 0, H + rise / 2, 0, { scale: new THREE.Vector3((W / 2 + over) * k, 1, (D / 2 + over) * k), color: ROOF[s.roof], tile: 1.2, wob: 0.03 });
    put('snow', new THREE.ConeGeometry(1, rise * 0.9, 4, 3).rotateY(Math.PI / 4), 0, H + rise * 0.55 + 0.12, 0, { scale: new THREE.Vector3((W / 2 + over - 0.1) * k, 1, (D / 2 + over - 0.1) * k), wob: 0.05 });
    for (const [fx, fz, len] of [[1, 0, D], [-1, 0, D], [0, 1, W], [0, -1, W]])
      for (let t = -len / 2 - over + 0.3; t < len / 2 + over - 0.3; t += 0.45 + Math.abs(Math.sin(t * 4 + seed)) * 0.3) {
        const h = 0.18 + Math.abs(Math.sin(t * 3.3 + seed + fx * 2 + fz)) * 0.4;
        put('ice', new THREE.ConeGeometry(0.05, h, 5).rotateX(Math.PI), fx ? fx * (W / 2 + over) : t, H - h / 2 - 0.02, fz ? fz * (D / 2 + over) : t, { wob: 0 });
      }
  }

  // A whole house from a description, placed at x, z facing ry (front = local +z).
  function makeHouse(s, x, z, ry, to) {
    seed = x * 0.37 + z * 0.71;
    const y = heightAt(x, z);
    house = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), S1);
    const { W, D, H } = s, wc = WALL[s.wall], over = s.over ?? 0.5, rise = s.rise ?? Math.min(W, D) * 0.42;
    const box2 = (lx, lz, w, d) => {
      const c = Math.cos(ry), si = Math.sin(ry);
      colliders.push({ x: x + lx * c + lz * si, z: z - lx * si + lz * c, w, d, ry });
    };
    // Stone footing, plank walls, corner boards and a trim band between floors.
    // The footing reaches down to the lowest ground under the house, so a slope never shows a gap.
    let low = y;
    for (let a = -1; a <= 1; a += 0.25) for (const b of [-1, 1]) for (const [lx, lz] of [[a, b], [b, a]]) {
      const px = lx * (W / 2 + 1.2), pz = lz * (D / 2 + 1.2), c = Math.cos(ry), si = Math.sin(ry);
      low = Math.min(low, heightAt(x + px * c + pz * si, z - px * si + pz * c));
    }
    const deep = y - low + 0.3;
    put('stone', box(W + 0.3, 0.45 + deep, D + 0.3, 3, 2, 3), 0, 0.345 - (0.45 + deep) / 2, 0, { wob: 0.03 });
    put('wall', box(W, H, D, 5, 4, 5), 0, H / 2 + 0.3, 0, { color: wc, wob: 0.035 });
    for (const cx of [-1, 1]) for (const cz of [-1, 1]) put('frame', box(0.2, H, 0.2, 1, 3, 1), cx * W / 2, H / 2 + 0.3, cz * D / 2, { wob: 0.02 });
    if (s.two) for (const [f, h] of [['front', D / 2], ['back', D / 2], ['left', W / 2], ['right', W / 2]])
      put('frame', box(f === 'front' || f === 'back' ? W + 0.1 : D + 0.1, 0.16, 0.12), 0, 0.3 + H * 0.5, 0.03, { pre: faceM(f, h), wob: 0.01 });
    box2(0, 0, W + 0.3, D + 0.3);
    const top = H + 0.3;

    // Roof.
    let roofInfo = null;
    if (s.type === 'hip') hip(W, D, top, rise, over, s);
    else roofInfo = gable(W, D, top, rise, over, s, s.type === 'side');

    // Chimney through the roof.
    if (s.chim) {
      const cx = s.type === 'side' ? s.chim * W * 0.28 : s.chim * W * 0.22, cz = s.type === 'side' ? -D * 0.15 : -D * 0.2;
      const ch = rise + 1.5;
      put('stone', box(0.75, ch, 0.75, 1, 3, 1), cx, top + ch / 2 - 0.2, cz, { wob: 0.03, tile: 1.4 });
      put('stone', box(0.95, 0.18, 0.95), cx, top + ch - 0.2, cz, { wob: 0.02 });
      put('snow', new THREE.SphereGeometry(0.55, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), cx, top + ch - 0.1, cz, { scale: new THREE.Vector3(1, 0.45, 1), wob: 0.04 });
      put('frame', box(0.45, 0.05, 0.45), cx, top + ch - 0.08, cz, { wob: 0, ink: false });
    }

    // Front door: frame, plank door, knob, wreath, a stone step and a lantern.
    const front = faceM('front', D / 2), dX = s.doorX ?? 0, DH = 1.95;
    put('frame', box(1.25, DH + 0.18, 0.14), dX, 0.3 + DH / 2 + 0.04, 0.05, { pre: front, wob: 0.01 });
    // Pitch black behind the door, seen only when it swings open.
    put('black', new THREE.PlaneGeometry(0.93, DH - 0.02), dX, 0.3 + DH / 2, 0.126, { pre: front, wob: 0, ink: false });
    {
      // The door itself hangs on a hinge at its left edge (seen from outside) so it can swing outward.
      const hingeL = new THREE.Matrix4().multiplyMatrices(house, front).multiply(new THREE.Matrix4().makeTranslation(dX - 0.475, 0, 0.15));
      const houseM = house;
      house = hingeL.clone().invert().multiply(houseM);
      doorSink = [];
      put('wall', box(0.95, DH, 0.1, 2, 3, 1), dX, 0.3 + DH / 2, 0.1, { pre: front, color: DOOR[s.door], tile: 0.6, ry: 0 });
      for (const py of [0.55, 1.5]) put('wall', box(0.85, 0.08, 0.04), dX, 0.3 + py, 0.17, { pre: front, wob: 0, color: 0x3a2416 });
      put('wall', new THREE.SphereGeometry(0.06, 8, 6), dX + 0.32, 1.25, 0.2, { pre: front, wob: 0, color: 0x263039 });
      put('wall', new THREE.TorusGeometry(0.22, 0.07, 6, 14), dX, 0.3 + DH * 0.74, 0.2, { pre: front, wob: 0.015, color: 0x2f5a35 });
      put('wall', box(0.16, 0.1, 0.05), dX, 0.3 + DH * 0.74 - 0.22, 0.28, { pre: front, wob: 0, color: 0xc0262b });
      const geo = mergeGeometries(doorSink);
      doorSink = null; house = houseM;
      const hinge = new THREE.Group(); hinge.name = 'villageDoor';
      hingeL.decompose(hinge.position, hinge.quaternion, hinge.scale);
      const door = new THREE.Mesh(geo, mats.wall);
      const inkG = new THREE.BufferGeometry().setAttribute('position', geo.attributes.position.clone()).setAttribute('normal', geo.attributes.normal.clone());
      const ip = inkG.attributes.position, inn = inkG.attributes.normal;
      for (let i = 0; i < ip.count; i++) ip.setXYZ(i, ip.getX(i) + inn.getX(i) * 0.025, ip.getY(i) + inn.getY(i) * 0.025, ip.getZ(i) + inn.getZ(i) * 0.025);
      door.add(new THREE.Mesh(inkG, doorInk));
      const swing = new THREE.Group(); swing.add(door); hinge.add(swing); root.add(hinge);
      // Points in front of the door: just inside, the threshold, the step, and out on the path.
      const at = (lz) => new THREE.Vector3(dX, 0, lz).applyMatrix4(new THREE.Matrix4().multiplyMatrices(house, front));
      const outZ = s.porch ? 2.4 : 0.9;
      const lx = dX, lz = D / 2 + outZ, c = Math.cos(ry), si = Math.sin(ry);
      const px = x + lx * c + lz * si, pz = z - lx * si + lz * c;
      const [axis, at2] = to;
      doors.push({ hinge: swing, open: 0, want: 0, inside: at(-0.6), door: at(0.2), step: at(outZ * 0.6 + 0.4), path: { x: px, z: pz },
        street: { x: axis === 'x' ? at2 : px, z: axis === 'z' ? at2 : pz } });
    }
    if (s.porch) {
      // Three broad risers connect the raised porch to its path.  The old single block here
      // looked like a stray chunk of foundation rather than a usable front entrance.
      for (let k = 0; k < 3; k++) {
        const top = 0.1 * (k + 1);
        put('stone', box(1.65, top + deep, 0.58, 3, 1, 2), dX, top - (top + deep) / 2,
          2.82 - k * 0.54, { pre: front, wob: 0.018, seed: k * 0.7 });
        put('snow', box(1.58, 0.055, 0.52, 3, 1, 2), dX, top + 0.025,
          2.82 - k * 0.54, { pre: front, wob: 0.018, seed: k * 0.7 });
      }
    } else {
      put('stone', box(1.5, 0.22 + deep, 0.7), dX, 0.22 - (0.22 + deep) / 2, 0.42, { pre: front, wob: 0.02 });
    }
    const ly = 0.3 + DH + 0.42;
    put('metal', box(0.06, 0.06, 0.3), dX, ly + 0.2, 0.15, { pre: front, wob: 0 });
    put('metal', box(0.22, 0.32, 0.22), dX, ly, 0.28, { pre: front, wob: 0 });
    put('glass', box(0.15, 0.22, 0.24), dX, ly, 0.28, { pre: front, wob: 0 });
    put('metal', new THREE.ConeGeometry(0.18, 0.15, 4).rotateY(Math.PI / 4), dX, ly + 0.23, 0.28, { pre: front, wob: 0 });

    // Windows: ground floor on the front and sides, upper floor if there is one, and one in the gable.
    const gy = 0.3 + 1.45, uy = 0.3 + H * 0.75;
    const clearOfTower = (u) => !(s.tower && u * s.tower > 0);
    // Side windows: none where the wing joins; away from the tower's corner (u runs back-to-front on the left, front-to-back on the right).
    const sideUs = (f, list) => {
      const sd = f === 'left' ? -1 : 1;
      if (s.annex === sd) return [];
      return s.tower === sd ? list.filter((u) => (sd < 0 ? u < 0.5 : u > -0.5)) : list;
    };
    if (H >= 2.6) {
      for (const u of [-W * 0.3, W * 0.3]) if (Math.abs(u - dX) > 1.2 && !(s.bay && u > 0) && clearOfTower(u)) windowOn(front, u, gy, 0.95, 0.95, s);
      for (const f of ['left', 'right']) for (const u of sideUs(f, D > 5.3 ? [-D * 0.22, D * 0.22] : [0])) windowOn(faceM(f, W / 2), u, gy, 0.9, 0.9, { ...s, boxes: false });
      windowOn(faceM('back', D / 2), W * 0.25, gy, 0.9, 0.9, { ...s, boxes: false, shutters: null });
    }
    if (s.two) {
      for (const u of s.shutters ? [-W * 0.27, W * 0.27] : [-W * 0.3, 0, W * 0.3]) if (clearOfTower(u)) windowOn(front, u, uy, 0.85, 1, { ...s, boxes: false });
      for (const f of ['left', 'right']) if (s.annex !== (f === 'left' ? -1 : 1)) windowOn(faceM(f, W / 2), 0, uy, 0.85, 1, { ...s, boxes: false, shutters: null });
    }
    if (roofInfo && s.type !== 'side') {
      const gp = faceM('front', D / 2 - 0.1);
      if (s.round) {
        const rr = Math.min(0.45, rise * 0.2), gy2 = top + rise * 0.38;
        put('frame', new THREE.TorusGeometry(rr + 0.05, 0.08, 6, 18), 0, gy2, 0.15, { pre: gp, wob: 0 });
        put('glass', new THREE.CylinderGeometry(rr, rr, 0.06, 18).rotateX(Math.PI / 2), 0, gy2, 0.12, { pre: gp, wob: 0 });
        put('frame', box(0.06, rr * 2, 0.05), 0, gy2, 0.18, { pre: gp, wob: 0 });
        put('frame', box(rr * 2, 0.06, 0.05), 0, gy2, 0.18, { pre: gp, wob: 0 });
      } else if (rise > 2.6) windowOn(gp, 0, top + rise * 0.33, 0.8, 0.8, { ...s, boxes: false });
    }

    // Covered porch across the front.
    if (s.porch) {
      const pw = Math.min(W - 0.6, 4.2), pz = D / 2 + 0.8, ph = Math.min(2.6, H - 0.1);
      put('frame', box(pw, 0.16, 1.6, 4, 1, 2), dX, 0.22, pz, { wob: 0.01 });
      put('stone', box(pw - 0.1, deep + 0.15, 1.5, 3, 1, 2), dX, 0.14 - (deep + 0.15) / 2, pz, { wob: 0.02 });
      for (const sd of [-1, 1]) {
        put('frame', box(0.16, ph, 0.16, 1, 3, 1), dX + sd * (pw / 2 - 0.15), 0.3 + ph / 2, pz + 0.65, { wob: 0.015 });
        put('pine', new THREE.TorusGeometry(0.14, 0.05, 5, 10), dX + sd * (pw / 2 - 0.15), 0.3 + ph - 0.4, pz + 0.75, { wob: 0 });
        const [wx, wz] = [dX + sd * (pw / 2 - 0.15), pz + 0.65];
        posts.push([x + wx * Math.cos(ry) + wz * Math.sin(ry), z - wx * Math.sin(ry) + wz * Math.cos(ry)]);
      }
      put('roof', box(pw + 0.5, 0.14, 2, 3, 1, 2), dX, 0.3 + ph + 0.2, pz + 0.05, { rx: 0.22, color: ROOF[s.roof], slope: true, tile: 1.2 });
      put('snow', box(pw + 0.4, 0.16, 1.9, 4, 1, 2), dX, 0.3 + ph + 0.35, pz + 0.03, { rx: 0.22, wob: 0.04 });
      for (let t = -pw / 2; t < pw / 2; t += 0.42) put('ice', new THREE.ConeGeometry(0.045, 0.3, 5).rotateX(Math.PI), dX + t, 0.3 + ph - 0.13, pz + 1.02, { wob: 0 });
    }

    // Bay window bulging out of the front.
    if (s.bay) {
      const bx = W * 0.27, bw = 2, bd = 0.7, bh = 1.4;
      put('stone', box(bw + 0.1, 0.8, bd + 0.05), bx, 0.45, D / 2 + bd / 2, { wob: 0.02 });
      put('wall', box(bw, bh, bd, 2, 2, 1), bx, 0.85 + bh / 2, D / 2 + bd / 2, { color: wc });
      windowOn(faceM('front', D / 2 + bd), bx, 0.85 + bh / 2, 1.6, 1.05, { ...s, shutters: null, boxes: false });
      put('roof', box(bw + 0.4, 0.14, bd + 0.4), bx, 0.85 + bh + 0.12, D / 2 + bd / 2 + 0.05, { rx: 0.15, color: ROOF[s.roof], slope: true });
      put('snow', box(bw + 0.3, 0.14, bd + 0.3, 3, 1, 2), bx, 0.85 + bh + 0.25, D / 2 + bd / 2 + 0.05, { rx: 0.15, wob: 0.04 });
      box2(bx, D / 2 + bd / 2, bw + 0.2, bd + 0.2);
    }

    // Round tower at a front corner, with its own pointed snowy hat.
    if (s.tower) {
      const tx = s.tower * (W / 2), tz = D / 2 - 0.3, tr = 1.25, th = H + 1.6;
      put('stone', new THREE.CylinderGeometry(tr + 0.12, tr + 0.15, 0.45 + deep, 12, 2), tx, 0.345 - (0.45 + deep) / 2, tz, { wob: 0.03 }); // down into the slope
      put('wall', new THREE.CylinderGeometry(tr, tr, th, 12, 4), tx, 0.3 + th / 2, tz, { color: wc, wob: 0.03 });
      put('roof', new THREE.ConeGeometry(tr + 0.4, 2.6, 12, 3), tx, 0.3 + th + 1.3, tz, { color: ROOF[s.roof], tile: 1.2, wob: 0.03 });
      put('snow', new THREE.ConeGeometry(tr + 0.3, 1.9, 12, 2), tx, 0.3 + th + 1.75, tz, { wob: 0.04 });
      put('frame', new THREE.SphereGeometry(0.12, 8, 6), tx, 0.3 + th + 2.65, tz, { wob: 0 });
      for (const [ang, yy] of [[0.5, 1.75], [-0.4, th * 0.72]]) {
        const pre = new THREE.Matrix4().makeTranslation(tx, 0, tz).multiply(new THREE.Matrix4().makeRotationY(ang * s.tower)).multiply(new THREE.Matrix4().makeTranslation(0, 0, tr - 0.05));
        windowOn(pre, 0, yy, 0.6, 0.85, { ...s, boxes: false, shutters: null });
      }
      box2(tx, tz, tr * 2, tr * 2);
    }

    // A smaller wing on one side, its ridge running crossways.
    if (s.annex) {
      const aw = 4, ad = D - 1.4, ah = H - 0.6, ax = s.annex * (W / 2 + aw / 2), az = -0.7;
      const pre = new THREE.Matrix4().makeTranslation(ax, 0, az);
      put('stone', box(aw + 0.3, 0.45 + deep, ad + 0.3, 2, 2, 2), ax, 0.345 - (0.45 + deep) / 2, az, { wob: 0.03 });
      put('wall', box(aw, ah, ad, 4, 3, 4), ax, ah / 2 + 0.3, az, { color: wc, wob: 0.035 });
      gable(aw, ad, ah + 0.3, 1.5, 0.4, s, false, pre);
      windowOn(faceM('front', ad / 2).premultiply(pre), 0, gy - 0.1, 1.2, 0.85, s);
      box2(ax, az, aw + 0.3, ad + 0.3);
    }

    // Little path from the doorstep out to the street.
    const lx = dX, lz = D / 2 + (s.porch ? 2.4 : 0.9);
    let px = x + lx * Math.cos(ry) + lz * Math.sin(ry), pz = z - lx * Math.sin(ry) + lz * Math.cos(ry);
    const [axis, at] = to, tx = axis === 'x' ? at : px, tz = axis === 'z' ? at : pz;
    const n = Math.max(1, Math.ceil(Math.hypot(tx - px, tz - pz) / 1.5));
    for (let i = 0; i <= n; i++) pathDot(px + (tx - px) * i / n, pz + (tz - pz) * i / n, 1.0, 1.0);
  }

  const pathGeos = [];
  const pathDot = (x, z, rx = 2.15, rz = 1.8) => {
    const g = new THREE.CylinderGeometry(1, 1.08, 0.09, 10).toNonIndexed();
    g.deleteAttribute('uv');
    g.scale(rx, 1, rz).translate(x, heightAt(x, z) + 0.035, z);
    pathGeos.push(g);
  };
  // Main street south from the middle, then west along the glass.
  const SX = 2, BZ = 86;
  for (let z = 32; z <= BZ + 1; z += 2.4) pathDot(SX + Math.sin(z * 0.18) * 0.5, z, 2.4, 1.8);
  for (let x = SX - 2; x >= -38; x -= 2.4) pathDot(x, BZ + Math.sin(x * 0.2) * 0.5, 1.8, 2.4);
  // Path from the original cabin's door (it faces east at about x -5.5, z 57.85) out to the main street.
  for (let x = -4.7; x <= SX - 1.5; x += 1.4) pathDot(x, 57.85 + Math.sin(x * 0.9) * 0.12, 1.0, 1.0);

  const E = -Math.PI / 2, Wf = Math.PI / 2; // facing west (east row) / east (west row)
  // East row, fronts facing the street.
  makeHouse({ W: 6.5, D: 5, H: 2.9, wall: 'red', roof: 'slate', type: 'side', porch: true, shutters: 'cream', door: 'green', chim: 1 }, 14, 42, E, ['x', SX]);
  makeHouse({ W: 5.6, D: 5.4, H: 5, wall: 'cream', roof: 'red', type: 'hip', two: true, shutters: 'blue', door: 'red', chim: -1, boxes: true, rise: 2.4 }, 14, 52.5, E, ['x', SX]);
  makeHouse({ W: 7.2, D: 5, H: 3, wall: 'brown', roof: 'green', type: 'front', rise: 2.6, bay: true, doorX: -1.4, door: 'red', chim: 1, round: true }, 14, 63, E, ['x', SX]);
  makeHouse({ W: 5.4, D: 5.6, H: 1.2, wall: 'blue', roof: 'dark', type: 'front', rise: 4.4, over: 0.6, door: 'brown' }, 14, 73, E, ['x', SX]);
  makeHouse({ W: 6, D: 5.6, H: 4.8, wall: 'green', roof: 'brown', type: 'front', rise: 2.2, two: true, shutters: 'cream', door: 'red', chim: -1, round: true }, 14, 83, E, ['x', SX]);
  // West row (the original cabin sits between these two).
  makeHouse({ W: 6, D: 5, H: 3, wall: 'yellow', roof: 'slate', type: 'front', rise: 2.3, porch: true, shutters: 'green', door: 'blue', chim: -1 }, -8, 44, Wf, ['x', SX]);
  // The original cabin, now a solid village house like the rest.
  makeHouse({ W: 6, D: 5, H: 3, wall: 'brown', roof: 'brown', type: 'front', rise: 2.4, door: 'brown', chim: 1, shutters: 'red', boxes: true }, -8, 58, Wf, ['x', SX]);
  makeHouse({ W: 6.6, D: 5, H: 2.9, wall: 'grey', roof: 'red', type: 'side', tower: 1, doorX: 0.3, door: 'red', chim: -1, boxes: true }, -8, 71, Wf, ['x', SX]);
  // Round the corner: north side of the westward street...
  makeHouse({ W: 6, D: 5, H: 3.1, wall: 'pale', roof: 'green', type: 'side', annex: 1, door: 'red', shutters: 'red', chim: -1 }, -22, 77.5, 0, ['z', BZ]);
  makeHouse({ W: 7, D: 5.4, H: 3, wall: 'brown', roof: 'dark', type: 'hip', porch: true, door: 'green', chim: 1, boxes: true, rise: 2.2 }, -34, 77, 0, ['z', BZ]);
  // ...the south side, backed up near the glass...
  makeHouse({ W: 6.4, D: 5, H: 4.6, wall: 'blue', roof: 'slate', type: 'side', two: true, shutters: 'cream', door: 'red', chim: 1 }, -5, 95, Math.PI, ['z', BZ]);
  makeHouse({ W: 5.4, D: 5, H: 2.9, wall: 'red', roof: 'brown', type: 'front', rise: 2.8, round: true, boxes: true, door: 'cream', chim: 1 }, -16.5, 95, Math.PI, ['z', BZ]);
  makeHouse({ W: 6.6, D: 5.2, H: 2.9, wall: 'cream', roof: 'green', type: 'side', bay: true, doorX: -1.3, door: 'blue', chim: -1, shutters: 'green' }, -28.5, 95.5, Math.PI, ['z', BZ]);
  // ...and the tall one closing off the end of the street.
  makeHouse({ W: 7, D: 5.5, H: 5, wall: 'brown', roof: 'red', type: 'front', rise: 2.6, two: true, porch: true, door: 'red', chim: 1, tower: -1 }, -44, 86, Wf, ['x', -38]);
  if (pathGeos.length) parts.path.push(mergeGeometries(pathGeos));

  // Old-fashioned lampposts along both streets.
  house = new THREE.Matrix4(); seed = 5;
  const lamp = (x, z) => {
    const y = heightAt(x, z);
    put('metal', new THREE.CylinderGeometry(0.11, 0.16, 3.5, 8), x, y + 1.75, z, { wob: 0 });
    put('metal', new THREE.CylinderGeometry(0.27, 0.34, 0.16, 8), x, y + 0.08, z, { wob: 0 });
    put('metal', new THREE.ConeGeometry(0.5, 0.45, 6), x, y + 4.15, z, { wob: 0 });
    put('snow', new THREE.SphereGeometry(0.4, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), x, y + 4.3, z, { scale: new THREE.Vector3(1, 0.4, 1), wob: 0.02 });
    put('glass', new THREE.CylinderGeometry(0.31, 0.42, 0.85, 6), x, y + 3.5, z, { wob: 0 });
    put('metal', new THREE.CylinderGeometry(0.44, 0.44, 0.06, 6), x, y + 3.05, z, { wob: 0 });
    put('metal', new THREE.CylinderGeometry(0.34, 0.34, 0.07, 6), x, y + 3.94, z, { wob: 0 });
    // Dark ribs make the glowing lantern read as glass held inside a proper iron cage.
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2, rr = 0.355;
      put('metal', new THREE.CylinderGeometry(0.035, 0.035, 0.88, 5),
        x + Math.cos(a) * rr, y + 3.5, z + Math.sin(a) * rr, { wob: 0 });
    }
    put('pine', new THREE.TorusGeometry(0.22, 0.06, 5, 10).rotateX(Math.PI / 2), x, y + 2.6, z, { wob: 0 });
    posts.push([x, z]);
  };
  // Spaced so none of them stands on a doorstep path.
  for (const z of [38, 50, 64, 77]) lamp(SX - 3.8, z);
  // Keep the village entrance open around the wishing well.
  for (const z of [47.5, 57.5, 67.5, 78]) lamp(SX + 3.8, z);
  for (const x of [-10.8, -24.5, -38.5]) for (const z of [BZ - 3.6, BZ + 3.6]) lamp(x, z);
  for (const [x, z] of [[SX - 3.8, 50], [SX + 3.8, 67.5], [-24.5, BZ + 3.6]]) {
    const light = new PointLight(0xffbf67, 7, 14, 2);
    light.position.set(x, heightAt(x, z) + 3.5, z); root.add(light);
  }

  // Rustic timber posts and low-sagging strings of Christmas lights make the two village streets
  // feel like one festive lane. All of the little pieces merge with the rest of the scenery.
  const festivePosts = [
    [-3.1, 35], [-3.1, 51], [-3.1, 67], [-3.1, 82],
    [7.1, 35], [7.1, 51], [7.1, 67], [7.1, 82],
    [-14, 82], [-27, 82], [-40, 82],
  ];
  const festiveTop = new Map();
  for (const [x, z] of festivePosts) {
    const y = heightAt(x, z), top = new THREE.Vector3(x, y + 4.25, z);
    festiveTop.set(`${x},${z}`, top); posts.push([x, z]);
    put('wood', new THREE.CylinderGeometry(0.16, 0.22, 4.25, 7), x, y + 2.12, z, { wob: 0.025, ry: (x + z) * 0.07 });
    put('wood', new THREE.CylinderGeometry(0.25, 0.2, 0.18, 7), x, y + 4.26, z, { wob: 0.015 });
    put('snow', new THREE.SphereGeometry(0.23, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), x, y + 4.36, z,
      { scale: new THREE.Vector3(1, 0.4, 1), wob: 0.015 });
  }
  const segment = (kind, a, b, radius) => {
    const d = new THREE.Vector3().subVectors(b, a), center = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const rot = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    const pre = new THREE.Matrix4().compose(center, rot, new THREE.Vector3(1, d.length(), 1));
    put(kind, new THREE.CylinderGeometry(radius, radius, 1, 5), 0, 0, 0, { pre, wob: 0, ink: false });
  };
  let bulbIndex = 0;
  const lightString = (a, b) => {
    const points = [], spans = Math.max(5, Math.ceil(a.distanceTo(b) / 1.35));
    for (let i = 0; i <= spans; i++) {
      const t = i / spans, p = new THREE.Vector3().lerpVectors(a, b, t);
      p.y -= Math.sin(t * Math.PI) * Math.min(0.7, a.distanceTo(b) * 0.045);
      points.push(p);
      if (i > 0) segment('wire', points[i - 1], p, 0.018);
      if (i > 0 && i < spans) {
        const kind = ['bulbGold', 'bulbRed', 'bulbGreen'][bulbIndex++ % 3];
        segment('wire', p, p.clone().add(new THREE.Vector3(0, -0.16, 0)), 0.025);
        put(kind, new THREE.SphereGeometry(0.09, 7, 5), p.x, p.y - 0.22, p.z,
          { scale: new THREE.Vector3(0.82, 1.25, 0.82), wob: 0, ink: false });
      }
    }
  };
  const top = (x, z) => festiveTop.get(`${x},${z}`);
  for (const x of [-3.1, 7.1]) for (const [za, zb] of [[35, 51], [51, 67], [67, 82]]) lightString(top(x, za), top(x, zb));
  for (const z of [35, 67, 82]) lightString(top(-3.1, z), top(7.1, z));
  lightString(top(-3.1, 82), top(-14, 82));
  lightString(top(-14, 82), top(-27, 82));
  lightString(top(-27, 82), top(-40, 82));
  for (const [x, z] of [[2, 51], [2, 75], [-20.5, 82]]) {
    const light = new PointLight(0xffa947, 4, 11, 2);
    light.position.set(x, heightAt(x, z) + 3.7, z); root.add(light);
  }

  const parkGlow = new PointLight(0xffb45a, 5, 16, 2); // lights up the Christmas park (park.js)
  parkGlow.position.set(PARK.x, heightAt(PARK.x, PARK.z) + 4.2, PARK.z + 3.2); root.add(parkGlow);

  // Snowy bushes and little shrubs: clumps of faceted leafy balls with snow on top, some with red berries.
  const bushes = [];
  let rs = 7;
  const rnd = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };
  const bush = (x, z, size = 1) => {
    const y = heightAt(x, z);
    seed = 50 + bushes.length * 3;
    const n = size > 0.8 ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + rnd(), d = i === 0 ? 0 : 0.35 * size, r = (i === 0 ? 0.55 : 0.4 + rnd() * 0.12) * size;
      const bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d, by = y + r * 0.75;
      const shade = [0x3f7240, 0x356638, 0x4a7d45][i % 3];
      put('leaf', new THREE.IcosahedronGeometry(r, 1), bx, by, bz, { color: shade, scale: new THREE.Vector3(1, 0.85, 1), wob: 0.05 * size });
      put('snow', new THREE.SphereGeometry(r * 0.9, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2.6), bx, by + r * 0.18, bz, { scale: new THREE.Vector3(1, 0.7, 1), wob: 0.03 * size });
    }
    if (rnd() < 0.45) for (let k = 0; k < 5; k++) {
      const a = rnd() * Math.PI * 2, h = 0.3 + rnd() * 0.3;
      put('berry', new THREE.IcosahedronGeometry(0.06 * size + 0.02, 0), x + Math.cos(a) * 0.55 * size, y + h * size, z + Math.sin(a) * 0.55 * size, { wob: 0, inkW: 0.015 });
    }
    bushes.push([x, z, 0.6 * size]);
  };
  // Beside each house's front corners (local frame: +z out the front), away from towers and side wings.
  const nearHouse = (x, z, ry, W, D, o = {}) => {
    const c = Math.cos(ry), si = Math.sin(ry);
    for (const s of [-1, 1]) {
      if (o.annex === s) continue;
      const lx = s * (W / 2 + (o.tower === s ? 2.1 : 0.9)), lz = D / 2 - 0.6;
      bush(x + lx * c + lz * si, z - lx * si + lz * c, 1);
      const lx2 = s * (W / 2 + (o.tower === s ? 2.2 : 0.8)), lz2 = -0.8;
      bush(x + lx2 * c + lz2 * si, z - lx2 * si + lz2 * c, 0.65);
    }
  };
  nearHouse(14, 42, E, 6.5, 5); nearHouse(14, 52.5, E, 5.6, 5.4); nearHouse(14, 63, E, 7.2, 5);
  nearHouse(14, 73, E, 5.4, 5.6); nearHouse(14, 83, E, 6, 5.6);
  nearHouse(-8, 44, Wf, 6, 5); nearHouse(-8, 58, Wf, 6, 5); nearHouse(-8, 71, Wf, 6.6, 5, { tower: 1 });
  nearHouse(-22, 77.5, 0, 6, 5, { annex: 1 }); nearHouse(-34, 77, 0, 7, 5.4);
  nearHouse(-5, 95, Math.PI, 6.4, 5); nearHouse(-16.5, 95, Math.PI, 5.4, 5); nearHouse(-28.5, 95.5, Math.PI, 6.6, 5.2);
  nearHouse(-44, 86, Wf, 7, 5.5, { tower: -1 });
  // Little shrubs dotted along the street edges, between the lampposts.
  for (const z of [44, 57, 70, 82]) bush(SX - 4.6, z, 0.55);
  for (const z of [42.5, 52.5, 62.5, 72.5]) bush(SX + 4.6, z, 0.55);
  for (const x of [-6, -17.5, -31]) { bush(x, BZ - 4.3, 0.55); bush(x - 2, BZ + 4.3, 0.55); }

  mats.gravel.map = gravelTex(); blendGravel(mats.gravel);
  seed = 9;
  buildPark({ put, lamp, bush, lightString, posts, colliders, circles: bushes, heightAt });

  for (const [kind, geos] of Object.entries(parts)) if (geos.length) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), mats[kind]);
    mesh.userData.noInk = mesh.userData.outline = true;
    root.add(mesh);
  }
  if (inkParts.length) {
    const ink = new THREE.Mesh(mergeGeometries(inkParts), new THREE.MeshBasicMaterial({ color: 0x17120f, side: THREE.BackSide }));
    ink.userData.noInk = ink.userData.outline = true;
    root.add(ink);
  }
  bake(root);

  const local = new THREE.Vector3();
  let nearWalls = null, nearPosts = null, nearBushes = null;
  return {
    doors,
    park: PARK,
    // Swing a door toward open (1) or shut (0); call update every frame to move them.
    setDoor(i, want) { if (doors[i]) doors[i].want = want; },
    updateDoors(dt) {
      for (const d of doors) {
        if (d.open === d.want) continue;
        d.open += Math.sign(d.want - d.open) * Math.min(Math.abs(d.want - d.open), dt * 2.2);
        d.hinge.rotation.y = -1.5 * (1 - (1 - d.open) ** 2);
      }
    },
    pushOut(p, rad) {
      if (!nearWalls || nearWalls.size !== colliders.length || nearPosts.size !== posts.length || nearBushes.size !== bushes.length) {
        nearWalls = nearby(colliders, (c) => [c.x, c.z, Math.hypot(c.w, c.d) / 2]);
        nearPosts = nearby(posts, ([x, z]) => [x, z, 0.2]); nearBushes = nearby(bushes, ([x, z, r]) => [x, z, r]);
      }
      for (const c of nearWalls(p.x, p.z)) {
        const dx = p.x - c.x, dz = p.z - c.z, far = c.w + c.d + rad * 2; // further than its corners: no need to look closer
        if (dx > far || dx < -far || dz > far || dz < -far) continue;
        const co = Math.cos(-c.ry), si = Math.sin(-c.ry);
        local.set(dx * co + dz * si, 0, -dx * si + dz * co);
        const x0 = -c.w / 2 - rad, x1 = c.w / 2 + rad, z0 = -c.d / 2 - rad, z1 = c.d / 2 + rad;
        if (local.x <= x0 || local.x >= x1 || local.z <= z0 || local.z >= z1) continue;
        const px = Math.min(local.x - x0, x1 - local.x), pz = Math.min(local.z - z0, z1 - local.z);
        if (px < pz) local.x = local.x - x0 < x1 - local.x ? x0 : x1;
        else local.z = local.z - z0 < z1 - local.z ? z0 : z1;
        p.x = c.x + local.x * Math.cos(c.ry) + local.z * Math.sin(c.ry);
        p.z = c.z - local.x * Math.sin(c.ry) + local.z * Math.cos(c.ry);
      }
      for (const [x, z] of nearPosts(p.x, p.z)) {
        const dx = p.x - x, dz = p.z - z, min = rad + 0.2;
        if (dx > min || dx < -min || dz > min || dz < -min) continue;
        const d = Math.hypot(dx, dz);
        if (d < min) { const k = min / Math.max(d, 0.001); p.x = x + dx * k; p.z = z + dz * k; }
      }
      for (const [x, z, r] of nearBushes(p.x, p.z)) {
        const dx = p.x - x, dz = p.z - z, min = rad + r;
        if (dx > min || dx < -min || dz > min || dz < -min) continue;
        const d = Math.hypot(dx, dz);
        if (d < min) { const k = min / Math.max(d, 0.001); p.x = x + dx * k; p.z = z + dz * k; }
      }
    },
  };
}
