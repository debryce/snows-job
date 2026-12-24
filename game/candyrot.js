import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// What makes the candies ghouls: a little green slime dripping down them, dark cracks in their shells, a ragged mouth full of
// crooked teeth, and drops that swell, fall and splat on the snow. Everything on one candy is a single mesh + outline.
const ROT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, side: THREE.DoubleSide });
const SLIME = new THREE.Color(0x82d41c), BUBBLE = new THREE.Color(0xc0f25a), CRACK = new THREE.Color(0x17130f);
const GULLET = new THREE.Color(0x1b120f), TOOTH = new THREE.Color(0xd8cd93);
const UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3(1, 0, 0);
const ball = new THREE.SphereGeometry(1, 10, 6);

function paint(geo, color) {
  const n = geo.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) color.toArray(c, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}

function goo(parent, pieces, edges, ink) {
  for (const [list, material] of [[pieces, ROT], [edges, ink]]) {
    const mesh = new THREE.Mesh(mergeGeometries(list), material);
    mesh.userData.noInk = mesh.userData.outline = true;
    parent.add(mesh);
  }
}

// Places are given as the candy was modelled, before its legs raised it: x sideways from the middle `cx`, y up, and
// `a`, which way round it they face (0 front, PI back).
//   splats: [x, y, size, a]    mouth: { x, y, w (half width), h, flat (bridges a bumpy face) }
//   cracks: [x, y, length, angle it runs at, a]    rim: colour of the chipped edge, for candies too dark to show a crack
export function infect(root, { ink, skip, cx = 0, mouth, splats, cracks = [], rim, seed = 1 }) {
  const lift = root.userData.lift || 0, pieces = [], edges = [], drips = [];
  let n = seed * 17;
  const rnd = () => { const v = Math.sin(++n * 127.1) * 43758.5453; return v - Math.floor(v); };
  root.updateMatrixWorld(true);
  const skin = [];
  root.traverse((o) => { if (o.isMesh && !skip.has(o.material)) skin.push(o); });

  // The candy's surface at a place, and which way it faces there.
  const caster = new THREE.Raycaster(), from = new THREE.Vector3(), dir = new THREE.Vector3();
  function surface(x, y, a = 0) {
    const s = Math.sin(a), c = Math.cos(a);
    caster.set(from.set(cx + s * 5 + c * x, y + lift, c * 5 - s * x), dir.set(-s, 0, -c));
    const hit = caster.intersectObjects(skin, false)[0];
    if (!hit) return null;
    const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    if (normal.dot(dir) > 0) normal.negate();
    return { p: hit.point.clone(), n: normal };
  }
  const m = new THREE.Matrix4(), ax = new THREE.Vector3(), ay = new THREE.Vector3(), size = new THREE.Vector3();
  function blob(at, w, h, thick, color = SLIME, outlined = true) {
    ax.crossVectors(UP, at.n); if (ax.lengthSq() < 0.01) ax.copy(SIDE); ax.normalize();
    ay.crossVectors(at.n, ax);
    const add = (grow) => ball.clone().applyMatrix4(m.makeBasis(ax, ay, at.n).scale(size.set(w + grow, h + grow, thick + grow)).setPosition(at.p));
    pieces.push(paint(add(0), color));
    if (outlined) edges.push(add(0.017));
  }
  // A runny strand down the surface with a fat bead at its end; it hangs free where the candy stops.
  function strand(x, y, a, length, w) {
    let last = surface(x, y, a);
    if (!last) return;
    const step = 0.1, count = Math.max(1, Math.round(length / step));
    for (let i = 0; i <= count; i++) {
      const at = surface(x + Math.sin(i * 1.3 + x * 9) * w * 0.35, y - i * step, a);
      if (!at) {
        blob({ p: last.p.clone().add(new THREE.Vector3(0, -0.1, 0)), n: last.n.clone().setY(0).normalize() }, w * 0.75, 0.13, w * 0.7);
        last = { p: last.p.clone().add(new THREE.Vector3(0, -0.2, 0)), n: last.n };
        break;
      }
      last = at;
      const k = 1 - 0.35 * i / count;
      blob(at, w * k, step * 0.85, w * 0.65 * k);
    }
    blob(last, w * 1.25, w * 1.6, w * 1.05);
    drips.push(last.p.clone().addScaledVector(last.n, w * 0.6));
  }

  // A jagged split in the shell, widest where it starts, with a couple of thinner ones forking off it.
  function ribbon(line, wide, off, color) {
    const pos = [], nor = [], idx = [], along = new THREE.Vector3(), side = new THREE.Vector3(), v = new THREE.Vector3();
    line.forEach((at, i) => {
      along.subVectors(line[Math.min(i + 1, line.length - 1)].p, line[Math.max(i - 1, 0)].p);
      side.crossVectors(at.n, along).normalize();
      for (const k of [1, -1]) {
        v.copy(at.p).addScaledVector(at.n, off).addScaledVector(side, k * wide(i / (line.length - 1)));
        pos.push(v.x, v.y, v.z); nor.push(at.n.x, at.n.y, at.n.z);
      }
      if (i) { const b = i * 2, c = b - 2; idx.push(c + 1, b + 1, c, b + 1, b, c); }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
    geo.setIndex(idx);
    pieces.push(paint(geo, color));
  }
  function crack(x, y, length, angle, a = 0, half = Math.min(0.036, 0.008 + length * 0.032), forks = 2) {
    const line = [], bends = forks ? 5 : 3, fine = Math.max(2, Math.ceil(length / bends / 0.05));
    let zig = rnd() < 0.5 ? 1 : -1;
    walk: for (let i = 0; i < bends; i++) {
      const b = angle + zig * (0.35 + rnd() * 0.4), step = length / bends * (0.8 + rnd() * 0.4);
      zig = -zig;
      for (let j = i ? 1 : 0; j <= fine; j++) {
        const at = surface(x + Math.cos(b) * step * j / fine, y + Math.sin(b) * step * j / fine, a);
        if (!at) break walk;
        line.push(at);
      }
      x += Math.cos(b) * step; y += Math.sin(b) * step;
      if (forks && (i === 1 || i === 2)) crack(x, y, length * 0.36, angle - zig * 1.1, a, half * 0.6, 0);
    }
    if (line.length < 3) return;
    const wide = (t) => half * (1 - t * 0.9) * Math.min(1, 0.35 + t * 5);
    if (rim) ribbon(line, (t) => wide(t) + 0.013, 0.008, rim);
    ribbon(line, wide, 0.014, CRACK);
  }
  if (rim) rim = new THREE.Color(rim);
  for (const c of cracks) crack(...c);

  for (const [x, y, s, a = 0] of splats) {
    const middle = surface(x, y, a);
    if (!middle) continue;
    blob(middle, s, s * 0.85, s * 0.3);
    const turn = rnd() * 6;
    for (let i = 0; i < 5; i++) { // lobes round the edge, then one loose fleck flung further out
      const fleck = i > 3, b = turn + i * (fleck ? 2.4 : Math.PI / 2) + rnd() * 0.5, r = s * (fleck ? 1.6 + rnd() * 0.5 : 0.75 + rnd() * 0.3);
      const at = surface(x + Math.cos(b) * r, y + Math.sin(b) * r, a), k = s * (fleck ? 0.13 + rnd() * 0.08 : 0.3 + rnd() * 0.2);
      if (at) blob(at, k, k, k * 0.55);
    }
    const blister = surface(x - s * 0.2, y + s * 0.2, a);
    if (blister) { blister.p.addScaledVector(blister.n, s * 0.22); blob(blister, s * 0.18, s * 0.18, s * 0.18, BUBBLE, false); }
    strand(x + s * 0.4, y - s * 0.45, a, s * (2 + rnd() * 1.6), s * 0.24);
  }

  // The mouth: a drooping ragged gash that follows the face.
  const { x: mx = 0, y: my, w, h, flat } = mouth, COLS = 10, rows = [];
  for (let i = 0; i <= COLS; i++) {
    const t = i / COLS * 2 - 1, mid = my - t * t * h * 0.4, open = h * 0.5 * Math.sqrt(1 - t ** 4) * (0.82 + rnd() * 0.3);
    const top = mid + open, low = mid - open;
    rows.push({ x: mx + t * w, top, low, zt: surface(mx + t * w, top)?.p.z, zl: surface(mx + t * w, low)?.p.z });
  }
  const depths = rows.flatMap((r) => [r.zt, r.zl]).filter(Number.isFinite);
  if (depths.length) {
    const front = Math.max(...depths), back = Math.min(...depths);
    for (const r of rows) { r.zt = flat ? front : r.zt ?? back; r.zl = flat ? front : r.zl ?? back; }
    const pos = [], idx = [], deep = flat ? 0.16 : 0.07;
    for (const r of rows) pos.push(cx + r.x, r.top + lift, r.zt - deep, cx + r.x, r.top + lift, r.zt + 0.016, cx + r.x, r.low + lift, r.zl + 0.016, cx + r.x, r.low + lift, r.zl - deep);
    for (let i = 0; i < COLS; i++) for (let j = 0; j < 3; j++) { const k = i * 4 + j; idx.push(k + 1, k + 5, k, k + 5, k + 4, k); }
    const gash = new THREE.BufferGeometry();
    gash.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    gash.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
    gash.setIndex(idx); gash.computeVertexNormals();
    pieces.push(paint(gash, GULLET));
    for (const [col, upper] of [[2, 1], [4, 1], [6, 1], [8, 1], [3, 0], [5, 0], [7, 0]]) {
      const r = rows[col], long = h * (0.42 + rnd() * 0.25), fang = new THREE.ConeGeometry(w * 0.11, long, 5);
      fang.scale(1, 1, 0.45);
      if (upper) fang.rotateX(Math.PI);
      fang.rotateZ((rnd() - 0.5) * 0.5);
      fang.translate(cx + r.x, (upper ? r.top - long * 0.45 : r.low + long * 0.45) + lift, (upper ? r.zt : r.zl) + 0.024);
      pieces.push(paint(fang, TOOTH));
    }
    strand(rows[7].x, rows[7].low, 0, h * 1.9, w * 0.13); // drool
  }
  goo(root, pieces, edges, ink);

  root.userData.drips = drips;
  return root;
}

// Drops falling off every candy, all drawn at once.
const PER_CANDY = 2, GRAVITY = 7;
export function createDrips(parent, models, ink) {
  const drop = new THREE.SphereGeometry(0.036, 8, 6), p = drop.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = y > 0 ? 1 - y / 0.036 * 0.8 : 1;
    p.setXYZ(i, p.getX(i) * k, y > 0 ? y * 2 : y, p.getZ(i) * k);
  }
  drop.computeVertexNormals();
  const drops = [];
  models.forEach((model, i) => {
    const list = model.userData.drips;
    for (let k = 0; k < Math.min(PER_CANDY, list.length); k++)
      drops.push({ model, at: list[Math.floor(k * list.length / Math.min(PER_CANDY, list.length))], every: 2.6 + (k * 1.7 + i * 0.9) % 2.4, off: (i * 1.31 + k * 2.17) % 5 });
  });
  const body = new THREE.InstancedMesh(drop, new THREE.MeshStandardMaterial({ color: SLIME, roughness: 0.2 }), drops.length);
  const edge = new THREE.InstancedMesh(drop.clone().scale(1.35, 1.25, 1.35), ink, drops.length);
  edge.instanceMatrix = body.instanceMatrix;
  for (const mesh of [body, edge]) { mesh.frustumCulled = false; mesh.userData.noInk = mesh.userData.outline = true; parent.add(mesh); }
  const m = new THREE.Matrix4(), v = new THREE.Vector3();
  return (time, near) => {
    body.visible = edge.visible = near;
    if (!near) return;
    drops.forEach((d, i) => {
      const u = d.model.userData;
      let t = (time + d.off) % d.every, wide = 0, tall = 0;
      v.copy(d.at).applyMatrix4(d.model.matrixWorld);
      if (!u.dead && u.spawned) {
        const floor = u.baseY + 0.015, swell = 0.9, fall = Math.sqrt(2 * Math.max(0.01, v.y - floor) / GRAVITY);
        if (t < swell) wide = tall = t / swell;
        else if ((t -= swell) < fall) { v.y -= GRAVITY * t * t / 2; wide = 0.9; tall = 1.25; }
        else { // splat, then soak away
          t -= fall; v.y = floor;
          const gone = Math.max(0, 1 - t / 0.9);
          wide = Math.min(1, 0.4 + t * 9) * 2.2 * gone; tall = 0.22 * gone;
        }
      }
      body.setMatrixAt(i, m.makeScale(wide || 1e-5, tall || 1e-5, wide || 1e-5).setPosition(v));
    });
    body.instanceMatrix.needsUpdate = true;
  };
}
