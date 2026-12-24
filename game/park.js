import * as THREE from 'three';

// The Christmas park east of the village: its own little garden behind a picket fence, with a gate at the north and the
// south end and no road to it. Gravel paths circle a decorated fir and lead to a frozen fountain and a gazebo.
// Everything goes through the village's `put`, so it is merged into the village's meshes (surfacevillage.js).
export const PARK = { x: 32.4, z: 58, rx: 9.4, rz: 10.6, ring: 4.5, gate: 1.55 };
const FOUNTAIN = -7.1, GAZEBO = 6.9, GAZEBO_R = 1.78; // where they are along x, from the middle
const gazeboFloor = (heightAt) => Math.max(...[-1, 0, 1].map((k) => heightAt(PARK.x + GAZEBO + k * GAZEBO_R, PARK.z))) + 0.07;
// Where the free present stands: at the back of the gazebo, facing the way in.
export const parkChestSpot = (heightAt) => ({ x: PARK.x + GAZEBO + 0.55, z: PARK.z, ry: -Math.PI / 2, y: gazeboFloor(heightAt) });

// Makes the gravel thin out into the snow: towards the edges of the paths snow fills the gaps between the pebbles
// first, then only scattered pebbles are left. The gravel's meshes reach FADE further out than the paths themselves.
const FADE = 0.65, END = PARK.rz + 0.9;
export function blendGravel(m) {
  const f = (n) => n.toFixed(3);
  m.transparent = true; m.depthWrite = false;
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPark;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvPark = position.xz - vec2(${f(PARK.x)}, ${f(PARK.z)});`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPark;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec2 p = vPark, a = abs(p);
        float d = abs(length(p) - ${f(PARK.ring)}) - 0.95; // how far outside the paths
        d = min(d, max(max(a.x - 1.0, ${f(PARK.ring)} - a.y), (a.y - ${f(END)}) * 0.5)); // a longer fade out through the gates
        d = min(d, min(length(p - vec2(${f(FOUNTAIN)}, 0.0)) - 1.95, length(p - vec2(${f(GAZEBO)}, 0.0)) - 2.3));
        d += 0.11 * sin(p.x * 2.7 + 1.3 * sin(p.y * 1.9)) + 0.08 * sin(p.y * 5.3 + 1.7 * sin(p.x * 4.1));
        float k = 1.0 - smoothstep(-0.25, 0.4, d);
        float drift = sin(p.x * 1.3 + sin(p.y * 0.9) * 2.0) * sin(p.y * 1.1 + sin(p.x * 1.7)); // snow blown across here and there
        k *= 1.0 - 0.45 * smoothstep(0.45, 0.95, drift);
        float pebble = sqrt(dot(diffuseColor.rgb, vec3(0.333)));
        diffuseColor.a *= smoothstep(0.36, 0.6, k + (pebble - 0.42) * 3.6 * k * (1.0 - k));
      }`);
  };
}

export function buildPark({ put, lamp, bush, lightString, posts, colliders, circles, heightAt }) {
  const { x: CX, z: CZ, rx: RX, rz: RZ, ring: RING, gate: GATE } = PARK, TAU = Math.PI * 2;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const box = (w, h, d, a = 1, b = 1, c = 1) => new THREE.BoxGeometry(w, h, d, a, b, c);
  const cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
  const ball = (r, a = 8, b = 6) => new THREE.SphereGeometry(r, a, b);
  const cap = (r) => new THREE.SphereGeometry(r, 9, 4, 0, TAU, 0, Math.PI / 2);
  let rs = 11;
  const rnd = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
  // Builds in a frame of its own standing on the ground at x, z, turned by ry.
  const spot = (x, z, ry = 0) => {
    const pre = new THREE.Matrix4().makeRotationY(ry).setPosition(x, heightAt(x, z), z);
    return (kind, geo, px = 0, py = 0, pz = 0, o = {}) => put(kind, geo, px, py, pz, { ...o, pre });
  };
  const WHITE = 0xe9e2d2, CREAM = 0xf0eadc, PLANK = 0x9a6238;

  // ---- Gravel ----
  const surface = (pos, idx) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    put('gravel', g, 0, 0, 0, { wob: 0, tile: 2.2 });
  };
  const edging = (x, z) => {
    const s = 0.11 + rnd() * 0.07;
    put('leaf', new THREE.IcosahedronGeometry(s, 0), x + (rnd() - 0.5) * 0.07, heightAt(x, z) + s * 0.35, z + (rnd() - 0.5) * 0.07,
      { color: [0x8d9197, 0xa5a39c, 0x777c85][Math.floor(rnd() * 3)], ry: rnd() * 6, scale: V(1.2, 0.8, 1), wob: 0.012, inkW: 0.018 });
  };
  // A strip along `pts` ([x, z]); its edges fade out (blendGravel).
  function strip(pts, width, lift) {
    const pos = [], idx = [], ACROSS = [-1, -0.5, 0, 0.5, 1];
    pts.forEach(([x, z], i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const nx = -(b[1] - a[1]) / d, nz = (b[0] - a[0]) / d;
      for (const k of ACROSS) {
        const w = k * (width / 2 + FADE), px = x + nx * w, pz = z + nz * w;
        pos.push(px, heightAt(px, pz) + lift, pz);
      }
      if (i) for (let j = 0; j < 4; j++) { const p = (i - 1) * 5 + j, q = p + 5; idx.push(p, p + 1, q, q, p + 1, q + 1); }
    });
    surface(pos, idx);
  }
  function patch(x, z, r, lift) {
    const pos = [x, heightAt(x, z) + lift, z], idx = [], N = 28;
    for (const f of [0.5, 1]) for (let i = 0; i < N; i++) {
      const a = i / N * TAU, rr = (r + FADE) * f, px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr;
      pos.push(px, heightAt(px, pz) + lift, pz);
    }
    for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = 1 + i, b = 1 + j; idx.push(0, b, a, a, b, a + N, a + N, b, b + N); }
    surface(pos, idx);
  }
  const FX = CX + FOUNTAIN, GX = CX + GAZEBO; // the fountain and the gazebo
  const line = (x0, z0, x1, z1) => {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.6);
    return Array.from({ length: n + 1 }, (_, i) => [x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n]);
  };
  strip(Array.from({ length: 61 }, (_, i) => [CX + Math.sin(i / 60 * TAU) * RING, CZ - Math.cos(i / 60 * TAU) * RING]), 1.9, 0.06);
  for (const s of [-1, 1]) strip(line(CX, CZ + s * RING, CX, CZ + s * (END + 1.3)), 2, 0.05);
  patch(FX, CZ, 1.95, 0.045); patch(GX, CZ, 2.3, 0.045);
  // Stones along the edges, left out where one path runs into another.
  const onGravel = (x, z, but) => (but !== 'ring' && Math.abs(Math.hypot(x - CX, z - CZ) - RING) < 0.95)
    || (but !== 'spoke' && Math.abs(x - CX) < 1 && Math.abs(z - CZ) > RING && Math.abs(z - CZ) < RZ + 0.9)
    || (but !== 'fountain' && Math.hypot(x - FX, z - CZ) < 1.95) || (but !== 'gazebo' && Math.hypot(x - GX, z - CZ) < 2.3);
  const round = (x, z, r, but) => {
    const n = Math.round(r * TAU / 0.42);
    for (let i = 0; i < n; i++) { const a = i / n * TAU, ex = x + Math.cos(a) * r, ez = z + Math.sin(a) * r; if (!onGravel(ex, ez, but)) edging(ex, ez); }
  };
  round(CX, CZ, RING + 1, 'ring'); round(CX, CZ, RING - 1, 'ring'); round(FX, CZ, 2, 'fountain'); round(GX, CZ, 2.35, 'gazebo');
  for (const s of [-1, 1]) for (const side of [-1.05, 1.05]) for (let d = RING + 0.9; d < RZ - 1.3; d += 0.42) if (!onGravel(CX + side, CZ + s * d, 'spoke')) edging(CX + side, CZ + s * d);

  // ---- Picket fence and the two gates ----
  const t0 = Math.asin(GATE / RX), SEGS = 13;
  for (const s of [-1, 1]) {
    const at = (i) => { const t = t0 + (Math.PI - t0 * 2) * i / SEGS; return [CX + s * RX * Math.sin(t), CZ - RZ * Math.cos(t)]; };
    for (let i = 0; i <= SEGS; i++) {
      const [x, z] = at(i);
      if (i > 0 && i < SEGS) {
        const P = spot(x, z, i * 0.7);
        P('wood', box(0.2, 1.3, 0.2, 1, 2, 1), 0, 0.6, 0, { wob: 0.015, seed: i });
        P('snow', cap(0.17), 0, 1.24, 0, { scale: V(1, 0.7, 1), wob: 0.02, seed: i });
      }
      if (i === SEGS) break;
      const [bx, bz] = at(i + 1), len = Math.hypot(bx - x, bz - z), ry = Math.atan2(-(bz - z), bx - x), mx = (x + bx) / 2, mz = (z + bz) / 2;
      const y0 = heightAt(x, z), y1 = heightAt(bx, bz), tilt = Math.atan2(y1 - y0, len);
      const pre = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, ry, tilt, 'YXZ')).setPosition(mx, (y0 + y1) / 2, mz);
      for (const y of [0.35, 0.78]) put('wood', box(len, 0.09, 0.06, 3), 0, y, 0, { pre, wob: 0.015, seed: i });
      put('snow', box(len - 0.2, 0.06, 0.1, 5), 0, 0.84, -0.01, { pre, wob: 0.02, seed: i, inkW: 0.02 });
      const n = 5;
      for (let k = 0; k < n; k++) { // pointed boards, each a bit different
        const px = (-0.5 + (k + 0.5) / n) * len, h = 0.98 + rnd() * 0.12, lean = (rnd() - 0.5) * 0.09;
        put('leaf', box(0.17, h, 0.05), px, h / 2, 0.065, { pre, color: WHITE, rz: lean, wob: 0.008, inkW: 0.022 });
        put('leaf', new THREE.ConeGeometry(0.12, 0.15, 4).rotateY(Math.PI / 4).scale(1, 1, 0.3), px - lean * h * 0.5, h + 0.07, 0.065, { pre, color: WHITE, rz: lean, wob: 0, inkW: 0.022 });
      }
      colliders.push({ x: mx, z: mz, w: len + 0.1, d: 0.24, ry });
    }
  }
  for (const s of [-1, 1]) {
    const z = CZ + s * RZ * Math.cos(t0), turn = s < 0 ? Math.PI : 0, P = spot(CX, z, turn); // +z faces out
    for (const side of [-1, 1]) {
      const x = side * GATE;
      P('stone', box(0.58, 1.55, 0.58, 2, 3, 2), x, 0.72, 0, { wob: 0.025, tile: 0.9 });
      P('stone', box(0.74, 0.16, 0.74), x, 1.56, 0, { wob: 0.02, tile: 0.9 });
      P('snow', cap(0.4), x, 1.62, 0, { scale: V(1, 0.4, 1), wob: 0.03 });
      P('wood', cyl(0.08, 0.1, 1.2, 7), x, 2.2, 0, { wob: 0.01 });
      // A wreath on the front of each pillar, with a red bow.
      P('pine', new THREE.TorusGeometry(0.2, 0.065, 6, 12), x, 0.98, 0.33, { wob: 0.02, inkW: 0.025 });
      for (const k of [-1, 1]) P('berry', ball(0.07), x + k * 0.07, 0.8, 0.41, { scale: V(1.3, 0.8, 0.5), rz: k * 0.5, wob: 0, inkW: 0.015 });
      for (let k = 0; k < 5; k++) P(['bulbGold', 'bulbRed'][k % 2], ball(0.03, 6, 4), x + Math.cos(k * 1.26 + 0.6) * 0.2, 0.98 + Math.sin(k * 1.26 + 0.6) * 0.2, 0.4, { wob: 0 });
      // The gate leaf, standing open into the park.
      const leaf = new THREE.Matrix4().makeRotationY(turn).setPosition(CX, heightAt(CX, z), z)
        .multiply(new THREE.Matrix4().makeRotationY(side * 1.4).setPosition(x - side * 0.2, 0, -0.32));
      for (const y of [0.3, 0.85]) put('wood', box(1, 0.09, 0.06), -side * 0.5, y, 0, { pre: leaf, wob: 0.01, inkW: 0.025 });
      for (let k = 0; k < 5; k++) put('leaf', box(0.13, 0.9 + (2 - Math.abs(k - 2)) * 0.07, 0.05), -side * (0.1 + k * 0.2), 0.52, 0.05, { pre: leaf, color: WHITE, wob: 0.008, inkW: 0.02 });
      const out = side * (s < 0 ? -1 : 1);
      colliders.push({ x: CX + out * GATE, z, w: 0.62, d: 0.62, ry: 0 }, { x: CX + out * (GATE - 0.28), z: z - s * 0.82, w: 0.14, d: 1, ry: 0 });
    }
    // Arch of fir branches, berries and lights, with a carved sign hanging in the middle.
    P('pine', new THREE.TorusGeometry(GATE, 0.17, 7, 26, Math.PI), 0, 2.7, 0, { wob: 0.05 });
    P('snow', new THREE.TorusGeometry(GATE + 0.1, 0.1, 6, 20, Math.PI * 0.8), 0, 2.76, 0, { rz: Math.PI * 0.1, wob: 0.03, inkW: 0.02 });
    for (let k = 0; k <= 14; k++) {
      const a = Math.PI * k / 14, kind = ['bulbRed', 'bulbGold', 'bulbGreen'][k % 3];
      for (const f of [-1, 1]) P(kind, ball(0.07, 7, 5), Math.cos(a) * (GATE - 0.04), 2.7 + Math.sin(a) * (GATE - 0.04), f * 0.19, { wob: 0 });
    }
    for (const k of [-0.42, 0.42]) P('metal', cyl(0.015, 0.015, 0.62, 5), k, 3.83, 0, { wob: 0 });
    P('wood', box(1.25, 0.6, 0.1, 3, 2, 1), 0, 3.28, 0, { wob: 0.02 });
    P('snow', box(1.2, 0.08, 0.16, 4), 0, 3.61, 0, { wob: 0.025, inkW: 0.02 });
    for (const f of [-1, 1]) { // a painted fir between two red dots
      for (let k = 0; k < 3; k++) P('leaf', new THREE.ConeGeometry(0.17 - k * 0.04, 0.17, 5).scale(1, 1, 0.2), 0, 3.17 + k * 0.1, f * 0.07, { color: 0x3f8a49, wob: 0, inkW: 0.012 });
      for (const k of [-0.4, 0.4]) P('berry', ball(0.07).scale(1, 1, 0.4), k, 3.26, f * 0.07, { wob: 0, inkW: 0.012 });
    }
  }

  // ---- The fir in its stone planter ----
  {
    const P = spot(CX, CZ);
    P('stone', cyl(2.15, 2.25, 0.62, 22), 0, 0.25, 0, { wob: 0.04 });
    P('stone', new THREE.TorusGeometry(2.1, 0.16, 6, 26).rotateX(Math.PI / 2), 0, 0.58, 0, { wob: 0.03 });
    P('snow', new THREE.SphereGeometry(2.02, 20, 5, 0, TAU, 0, Math.PI / 2), 0, 0.5, 0, { scale: V(1, 0.16, 1), wob: 0.04 });
    circles.push([CX, CZ, 2.25]);
    P('wood', cyl(0.26, 0.42, 1.7, 9), 0, 1.35, 0, { wob: 0.03 });
    const green = [0x2f7a3b, 0x276a33, 0x37884a], TIERS = 6;
    for (let k = 0; k < TIERS; k++) {
      const f = k / TIERS, rad = 2.45 * (1 - f * 0.8), h = 2.15 - k * 0.16, bottom = 1.45 + k * 0.98;
      // Jagged skirts of needles, their upper sides deep in snow.
      const cone = new THREE.ConeGeometry(rad, h, 28, 5), p = cone.attributes.position;
      for (let i = 0; i < p.count; i++) if (p.getY(i) < -h / 2 + 0.01) {
        const s = 1 + 0.16 * Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 7 + k * 2.1);
        p.setXYZ(i, p.getX(i) * s, p.getY(i) - 0.35 * (s - 0.84), p.getZ(i) * s);
      }
      P('leaf', cone, 0, bottom + h / 2, 0, { wob: 0.045, seed: k * 3, shade: (x, y, z) => {
        const up = y / h + 0.5, a = Math.atan2(z, x);
        return up > 0.2 + 0.2 * Math.sin(a * 5 + k * 1.7) + 0.12 * Math.sin(a * 11 + k) ? 0xf4f8ff : green[k % 3];
      } });
      // A swag of gold beads round each skirt, and baubles at its tips.
      const beads = Math.round(rad * 15), rr = rad * 0.8, by = bottom + h * 0.2;
      for (let i = 0; i < beads; i++) { const a = i / beads * TAU; P('bulbGold', ball(0.045, 5, 4), Math.cos(a) * (rr + 0.07), by + Math.sin(a * 4 + k) * 0.09, Math.sin(a) * (rr + 0.07), { wob: 0 }); }
      const n = 9 - k;
      for (let i = 0; i < n; i++) {
        const a = (i + (k % 2) * 0.5) / n * TAU, x = Math.cos(a) * rad * 0.98, z = Math.sin(a) * rad * 0.98;
        const [kind, color] = [['leaf', 0xd3262f], ['bulbGold'], ['leaf', 0x2f7fd0], ['bulbRed'], ['leaf', 0xf2f2f2]][(i + k) % 5];
        P(kind, ball(0.14 - k * 0.008, 10, 7), x, bottom - 0.1, z, { color, wob: 0, inkW: 0.02 });
        P('metal', cyl(0.035, 0.035, 0.06, 6), x, bottom + 0.05, z, { wob: 0, ink: false });
      }
    }
    // A five-pointed star on top.
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.2 : 0.48; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    P('bulbGold', new THREE.ExtrudeGeometry(star, { depth: 0.12, bevelSize: 0.03, bevelThickness: 0.04, bevelSegments: 1 }).translate(0, 0, -0.06), 0, 7.95, 0, { ry: 0.5, wob: 0 });
  }

  // ---- Frozen fountain ----
  {
    const P = spot(FX, CZ), lathe = (pts, n = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
    P('stone', lathe([[0, 0], [1.24, 0], [1.2, 0.12], [1.08, 0.2], [1.12, 0.48], [1.24, 0.54], [1.22, 0.64], [1, 0.64], [0.96, 0.36], [0, 0.34]]), 0, 0, 0, { wob: 0.02 });
    P('ice', cyl(0.99, 0.97, 0.06, 20), 0, 0.5, 0, { wob: 0 });
    P('stone', lathe([[0.32, 0.36], [0.3, 0.55], [0.15, 0.68], [0.13, 1.05], [0.24, 1.2], [0.6, 1.34], [0.64, 1.44], [0.54, 1.45], [0.2, 1.36], [0, 1.36]], 16), 0, 0, 0, { wob: 0.015 });
    P('stone', lathe([[0.1, 1.34], [0.08, 1.62], [0.15, 1.72], [0.3, 1.8], [0.31, 1.87], [0, 1.85]], 12), 0, 0, 0, { wob: 0.01 });
    P('snow', new THREE.TorusGeometry(1.12, 0.1, 6, 24).rotateX(Math.PI / 2), 0, 0.66, 0, { scale: V(1, 0.7, 1), wob: 0.035, inkW: 0.02 });
    P('snow', cap(0.2), 0, 1.86, 0, { scale: V(1, 0.5, 1), wob: 0.02 });
    // Water caught mid-splash: icy arcs from the top, and icicles under the upper bowl.
    const arc = (a, r0, y0, r1, y1, up, r) => new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(Math.cos(a) * r0, y0, Math.sin(a) * r0),
      V(Math.cos(a) * (r0 + r1) * 0.55, y0 + up, Math.sin(a) * (r0 + r1) * 0.55), V(Math.cos(a) * r1, y1, Math.sin(a) * r1)), 8, r, 5);
    for (let i = 0; i < 7; i++) P('ice', arc(i / 7 * TAU, 0.26, 1.87, 0.52, 1.44, 0.12, 0.035), 0, 0, 0, { wob: 0.01 });
    for (let i = 0; i < 9; i++) P('ice', arc(i / 9 * TAU + 0.3, 0.6, 1.44, 0.84, 0.52, 0.1, 0.045), 0, 0, 0, { wob: 0.012 });
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, h = 0.16 + rnd() * 0.22; P('ice', new THREE.ConeGeometry(0.035, h, 5).rotateX(Math.PI), Math.cos(a) * 0.6, 1.36 - h / 2, Math.sin(a) * 0.6, { wob: 0 }); }
    circles.push([FX, CZ, 1.24]);
  }

  // ---- Gazebo, open toward the fir ----
  {
    const P = spot(GX, CZ), R = GAZEBO_R, floor = gazeboFloor(heightAt) - heightAt(GX, CZ);
    P('wood', cyl(R + 0.16, R + 0.2, 0.5, 6), 0, floor - 0.25, 0, { wob: 0.01 });
    for (let i = -3; i <= 3; i++) P('frame', box(0.025, 0.05, Math.sqrt(R * R - (i * 0.45) ** 2) * 1.75), i * 0.45, floor, 0, { wob: 0, ink: false }); // gaps between the boards
    const corner = (i) => { const a = i / 6 * TAU + Math.PI / 6; return [Math.cos(a) * R, Math.sin(a) * R]; };
    for (let i = 0; i < 6; i++) {
      const [x, z] = corner(i), [bx, bz] = corner(i + 1), mx = (x + bx) / 2, mz = (z + bz) / 2, len = Math.hypot(bx - x, bz - z), ry = Math.atan2(-(bz - z), bx - x);
      P('leaf', cyl(0.085, 0.1, 2.45, 8), x, floor + 1.22, z, { color: CREAM, wob: 0.012 });
      for (const y of [0.1, 2.3]) P('leaf', cyl(0.14, 0.14, 0.12, 8), x, floor + y, z, { color: 0xb3352f, wob: 0, inkW: 0.025 });
      posts.push([GX + x, CZ + z]);
      P('leaf', box(len, 0.16, 0.1, 3), mx, floor + 2.38, mz, { ry, color: CREAM, wob: 0.012 });
      for (let k = 1; k < 9; k++) { // lights hung in a swag along the eaves
        const t = k / 9;
        P(['bulbRed', 'bulbGold', 'bulbGreen'][k % 3], ball(0.045, 6, 4), (x + (bx - x) * t) * 1.06, floor + 2.27 - Math.sin(t * Math.PI) * 0.14, (z + (bz - z) * t) * 1.06, { wob: 0 });
      }
      if (i === 2) continue; // the way in, on the west side
      for (const y of [0.32, 0.85]) P('leaf', box(len, 0.08, 0.08), mx, floor + y, mz, { ry, color: CREAM, wob: 0.01, inkW: 0.025 });
      for (let k = 1; k < 6; k++) P('leaf', box(0.06, 0.5, 0.05), x + (bx - x) * k / 6, floor + 0.58, z + (bz - z) * k / 6, { ry, color: CREAM, wob: 0, inkW: 0.02 });
      P('snow', box(len - 0.25, 0.07, 0.14, 4), mx, floor + 0.92, mz, { ry, wob: 0.02, inkW: 0.02 });
      colliders.push({ x: GX + mx, z: CZ + mz, w: len, d: 0.16, ry });
    }
    P('roof', new THREE.ConeGeometry(R + 0.5, 1.35, 6, 3), 0, floor + 3.1, 0, { color: 0xa33a30, tile: 1.1, wob: 0.025 });
    P('snow', new THREE.ConeGeometry(R + 0.2, 1.12, 6, 3), 0, floor + 3.34, 0, { wob: 0.05 });
    P('metal', cyl(0.03, 0.05, 0.4, 6), 0, floor + 3.98, 0, { wob: 0 });
    P('bulbGold', ball(0.11), 0, floor + 4.22, 0, { wob: 0 });
    for (let i = 0; i < 18; i++) { // icicles along the eaves
      const [x, z] = corner(Math.floor(i / 3)), [bx, bz] = corner(Math.floor(i / 3) + 1), t = (i % 3 + 0.5) / 3, h = 0.18 + rnd() * 0.2;
      P('ice', new THREE.ConeGeometry(0.035, h, 5).rotateX(Math.PI), (x + (bx - x) * t) * 1.25, floor + 2.44 - h / 2, (z + (bz - z) * t) * 1.25, { wob: 0 });
    }
    // A lantern from the middle of the roof. The free present in here is giftchest.js's.
    P('metal', cyl(0.015, 0.015, 0.6, 5), 0, floor + 2.45, 0, { wob: 0, inkW: 0.012 });
    P('glass', cyl(0.13, 0.16, 0.3, 6), 0, floor + 2, 0, { wob: 0 });
    for (const [y, r] of [[1.83, 0.17], [2.17, 0.16]]) P('metal', cyl(r * 0.8, r, 0.05, 6), 0, floor + y, 0, { wob: 0, inkW: 0.02 });
  }

  // ---- Slatted benches round the ring, facing the fir ----
  const bench = (x, z, ry) => { // +z is the way it faces
    const P = spot(x, z, ry);
    for (let i = 0; i < 3; i++) P('leaf', box(2, 0.06, 0.15, 4), 0, 0.5, 0.18 - i * 0.18, { color: PLANK, wob: 0.012, seed: i, inkW: 0.022 });
    for (let i = 0; i < 3; i++) P('leaf', box(2, 0.13, 0.05, 4), 0, 0.68 + i * 0.18, -0.29 - i * 0.04, { rx: -0.2, color: PLANK, wob: 0.012, seed: i + 5, inkW: 0.022 });
    for (const s of [-0.86, 0.86]) {
      P('metal', box(0.07, 0.5, 0.07), s, 0.25, 0.2, { wob: 0, inkW: 0.02 });
      P('metal', box(0.07, 1.1, 0.07), s, 0.55, -0.35, { rx: -0.18, wob: 0, inkW: 0.02 });
      P('metal', box(0.07, 0.06, 0.58), s, 0.45, -0.02, { wob: 0, inkW: 0.02 });
      P('metal', new THREE.TorusGeometry(0.2, 0.03, 5, 10, Math.PI).rotateY(Math.PI / 2), s, 0.54, 0.02, { wob: 0, inkW: 0.016 }); // curled armrest
    }
    P('snow', cap(0.32), 0.62, 0.52, 0, { scale: V(1.1, 0.3, 0.7), wob: 0.03, inkW: 0.02 });
    P('snow', box(1.9, 0.07, 0.11, 6), 0, 1.14, -0.4, { wob: 0.025, inkW: 0.02 });
    colliders.push({ x, z, w: 2.05, d: 0.8, ry });
  };
  for (const a of [0.55, Math.PI - 0.55, Math.PI + 0.55, TAU - 0.55]) bench(CX + Math.sin(a) * 6.15, CZ - Math.cos(a) * 6.15, -a);
  for (const a of [1.1, Math.PI - 1.1, Math.PI + 1.1, TAU - 1.1]) lamp(CX + Math.sin(a) * 6.1, CZ - Math.cos(a) * 6.1);

  // ---- Corners: swings, a picnic table and two flower beds ----
  {
    const x = CX - 5, z = CZ - 6.9, ry = 0.63, P = spot(x, z, ry), c = Math.cos(ry), s = Math.sin(ry);
    for (const e of [-1.35, 1.35]) {
      for (const k of [-1, 1]) P('wood', cyl(0.065, 0.085, 2.5, 7), e, 1.18, k * 0.42, { rx: -k * 0.33, wob: 0.012 }); // leaning together at the top
      P('wood', cyl(0.045, 0.045, 0.9, 6).rotateX(Math.PI / 2), e, 0.95, 0, { wob: 0 });
      for (const k of [-0.75, 0.75]) posts.push([x + e * c + k * s, z - e * s + k * c]);
    }
    P('wood', cyl(0.085, 0.085, 3, 8).rotateZ(Math.PI / 2), 0, 2.36, 0, { wob: 0.02 });
    P('snow', box(2.7, 0.09, 0.15, 6), 0, 2.47, 0, { wob: 0.03, inkW: 0.02 });
    [[-0.6, 0xc83b35, 0.1], [0.6, 0x3b7f4d, -0.16]].forEach(([sx, color, sway]) => {
      const dz = Math.sin(sway) * 1.8, y = 2.32 - Math.cos(sway) * 1.8;
      for (const k of [-0.24, 0.24]) P('leaf', cyl(0.018, 0.018, 1.8, 5), sx + k, (2.32 + y) / 2, dz / 2, { rx: -sway, color: 0xd8b877, wob: 0, inkW: 0.012 });
      P('leaf', box(0.6, 0.06, 0.26, 2), sx, y, dz, { rx: -sway, color, wob: 0.01, inkW: 0.022 });
      P('snow', cap(0.15), sx + 0.08, y + 0.03, dz, { scale: V(1.2, 0.35, 0.7), wob: 0.01, inkW: 0.012 });
    });
  }
  {
    const x = CX + 5, z = CZ + 6.9, ry = 0.63, P = spot(x, z, ry);
    for (let i = -2; i <= 2; i++) P('leaf', box(1.9, 0.06, 0.16, 3), 0, 0.76, i * 0.18, { color: PLANK, wob: 0.008, seed: i, inkW: 0.022 });
    for (const k of [-0.75, 0.75]) for (const o of [-0.09, 0.09]) P('leaf', box(1.9, 0.06, 0.16, 3), 0, 0.45, k + o, { color: 0x8a5530, wob: 0.012, inkW: 0.022 });
    for (const e of [-0.68, 0.68]) {
      for (const k of [-1, 1]) P('wood', box(0.09, 0.88, 0.09), e, 0.36, k * 0.36, { rx: -k * 0.42, wob: 0.01, inkW: 0.025 });
      P('wood', box(0.08, 0.09, 1.65), e, 0.39, 0, { wob: 0.01, inkW: 0.025 });
    }
    P('snow', cap(0.4), -0.6, 0.78, -0.12, { scale: V(0.8, 0.22, 0.75), wob: 0.02, inkW: 0.02 });
    P('snow', cap(0.35), 0.4, 0.47, 0.75, { scale: V(1.4, 0.22, 0.45), wob: 0.02, inkW: 0.02 });
    // A checked cloth, and a plate of gingerbread.
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) P('leaf', box(0.11, 0.02, 0.11), 0.08 + i * 0.11, 0.805, -0.275 + j * 0.11, { color: (i + j) % 2 ? 0xc83b35 : 0xf6f0e6, wob: 0, ink: false });
    P('leaf', cyl(0.2, 0.15, 0.03, 14), 0.35, 0.83, 0, { color: 0xf4f4f0, wob: 0, inkW: 0.014 });
    for (let i = 0; i < 5; i++) P('leaf', cyl(0.06, 0.06, 0.025, 9), 0.35 + Math.cos(i * 1.4) * 0.09, 0.855 + i * 0.008, Math.sin(i * 1.4) * 0.09, { color: 0xb8702f, wob: 0.004, inkW: 0.01 });
    colliders.push({ x, z, w: 2, d: 1.95, ry });
  }
  for (const [x, z, k] of [[CX + 5, CZ - 6.9, 0], [CX - 5, CZ + 6.9, 1]]) {
    const P = spot(x, z), R = 1.15;
    for (let i = 0; i < 15; i++) {
      const a = i / 15 * TAU;
      P('stone', new THREE.DodecahedronGeometry(0.2, 0), Math.cos(a) * R, 0.12, Math.sin(a) * R, { scale: V(1.15, 0.95, 0.9), ry: -a + 1.5, wob: 0.03, seed: i, inkW: 0.025 });
    }
    P('leaf', cyl(R - 0.05, R, 0.2, 16), 0, 0.09, 0, { color: 0x4e3524, wob: 0.02, ink: false });
    P('snow', cap(0.55), -0.4, 0.17, 0.3, { scale: V(1, 0.15, 0.8), wob: 0.03, ink: false });
    // A clipped fir spiralling up out of the middle, ringed by poinsettias.
    P('wood', cyl(0.06, 0.08, 0.5, 7), 0, 0.4, 0, { wob: 0.01, inkW: 0.025 });
    P('leaf', new THREE.ConeGeometry(0.34, 1.75, 9, 5), 0, 1.4, 0, { color: 0x2f7038, wob: 0.03 });
    const helix = new THREE.CatmullRomCurve3(Array.from({ length: 34 }, (_, i) => { const t = i / 33, a = t * TAU * 3.2, r = 0.42 * (1 - t) + 0.05; return V(Math.cos(a) * r, 0.62 + t * 1.68, Math.sin(a) * r); }));
    P('leaf', new THREE.TubeGeometry(helix, 70, 0.12, 6), 0, 0, 0, { color: 0x3f8a49, wob: 0.02, inkW: 0.02 });
    P('snow', new THREE.TubeGeometry(helix, 70, 0.07, 5), 0, 0.09, 0, { wob: 0.02, ink: false });
    P(k ? 'bulbRed' : 'bulbGold', ball(0.1), 0, 2.4, 0, { wob: 0 });
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * TAU + 0.2, fx = Math.cos(a) * 0.78, fz = Math.sin(a) * 0.78, y = 0.4 + (i % 2) * 0.05, petal = [0xd6202c, 0xf3ead8][(i + k) % 2];
      for (let j = 0; j < 5; j++) { const b = j / 5 * TAU + i; P('leaf', new THREE.OctahedronGeometry(0.12, 0), fx + Math.cos(b) * 0.13, y - 0.07, fz + Math.sin(b) * 0.13, { ry: -b, scale: V(1.25, 0.25, 0.6), color: 0x2c7a3a, wob: 0, inkW: 0.012 }); }
      for (let j = 0; j < 6; j++) { const b = j / 6 * TAU + i * 2; P('leaf', new THREE.OctahedronGeometry(0.1, 0), fx + Math.cos(b) * 0.09, y, fz + Math.sin(b) * 0.09, { ry: -b, rz: 0.35, scale: V(1.15, 0.25, 0.55), color: petal, wob: 0, inkW: 0.012 }); }
      P('bulbGold', ball(0.032, 6, 4), fx, y + 0.03, fz, { wob: 0 });
      P('leaf', cyl(0.015, 0.02, 0.25, 5), fx, y - 0.12, fz, { color: 0x2c6a34, wob: 0, ink: false });
    }
    circles.push([x, z, 1.3]);
  }

  // ---- Strings of lights from four poles up to the top of the fir ----
  const crown = V(CX, heightAt(CX, CZ) + 7.3, CZ);
  const poles = [0.93, Math.PI - 0.93, Math.PI + 0.93, TAU - 0.93].map((a) => {
    const x = CX + Math.sin(a) * 7.3, z = CZ - Math.cos(a) * 7.3, P = spot(x, z, a);
    P('wood', cyl(0.1, 0.15, 4.2, 8), 0, 2.1, 0, { wob: 0.02 });
    P('snow', cap(0.18), 0, 4.2, 0, { scale: V(1, 0.6, 1), wob: 0.015 });
    for (let k = 0; k < 7; k++) P('berry', new THREE.TorusGeometry(0.15 - k * 0.006, 0.03, 5, 12).rotateX(Math.PI / 2), 0, 0.5 + k * 0.5, 0, { rz: 0.35, wob: 0, ink: false }); // a ribbon wound round it
    posts.push([x, z]);
    return V(x, heightAt(x, z) + 4.1, z);
  });
  poles.forEach((p, i) => { lightString(p, poles[(i + 1) % 4]); lightString(p, crown); });

  // ---- Shrubs and drifts along the inside of the fence ----
  for (const [t, s] of [[0.36, 0.75], [1.12, 0.6], [2.02, 0.6], [2.78, 0.75]]) for (const side of [-1, 1]) bush(CX + side * (RX - 0.95) * Math.sin(t), CZ - (RZ - 0.95) * Math.cos(t), s);
  for (let i = 0; i < 16; i++) {
    const t = 0.3 + (i % 8) / 7 * (Math.PI - 0.6), side = i < 8 ? -1 : 1, k = 0.4 + rnd() * 0.35;
    const x = CX + side * (RX - 0.3) * Math.sin(t), z = CZ - (RZ - 0.3) * Math.cos(t);
    put('snow', cap(k), x, heightAt(x, z) - 0.03, z, { ry: rnd() * 6, scale: V(1.5, 0.4, 0.9), wob: 0.05, ink: false });
  }
}
