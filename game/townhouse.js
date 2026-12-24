import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wobble, worldUV, tex, shade, packedSnowTex, mat } from './townkit.js';

// One snow cottage for the snowman town. Every house is different (tint, roof, windows, entrance,
// decorations), has a little front yard (bushes, flower pots, decks, fences...) and is furnished
// inside (bed, dresser, table and stools, rug, picture). Front faces +z, open doorway at x = 0.
// Returns solid footprints (house-local) with heights so low things can be stepped on.

const TINTS = [0xf4f9fc]; // all plain white snow
// Faint tints of snow: everything down here is made of snow, apart from the lights.
const ACCENTS = [0xf4f9fc];
const FLOWERS = [0xffffff];

const quiltTex = (a, b) => tex(128, 128, (g, w, h) => {
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    g.fillStyle = (x + y) % 2 ? shade(a, 0.9 + Math.random() * 0.2) : shade(b, 0.9 + Math.random() * 0.2);
    g.fillRect(x * 32, y * 32, 32, 32);
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.setLineDash([3, 3]); g.strokeRect(x * 32 + 3, y * 32 + 3, 26, 26);
  }
});
// Framed snow pictures: each house hangs its own scene, all in the same greys and whites.
const paintingTex = (sky, seed) => tex(192, 144, (g, w, h) => {
  const W = '#ffffff', L = '#dde9f2', M = '#b4c6d4', D = '#8ea3b4';
  const circ = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  const poly = (pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y]) => g.lineTo(x, y)); g.fill(); };
  const snowman = (x, base, k, hat = true) => {
    circ(x, base - 18 * k, 18 * k, W); circ(x, base - 44 * k, 13 * k, W); circ(x, base - 64 * k, 10 * k, W);
    g.fillStyle = D; for (const dy of [-40, -48]) { g.beginPath(); g.arc(x, base + dy * k, 1.8 * k, 0, 7); g.fill(); }
    g.fillStyle = M; g.fillRect(x + 2 * k, base - 64 * k, 9 * k, 3 * k);
    if (hat) { g.fillStyle = D; g.fillRect(x - 8 * k, base - 86 * k, 16 * k, 14 * k); g.fillRect(x - 12 * k, base - 73 * k, 24 * k, 3 * k); }
  };
  const flakes = (n) => { for (let i = 0; i < n; i++) circ((i * 53 + seed * 17) % w, (i * 31 + seed * 7) % (h * 0.7), 1.5 + (i % 3), W); };
  g.fillStyle = shade(sky, 0.7); g.fillRect(0, 0, w, h);
  switch (seed % 8) {
    case 0: // a snowman portrait
      g.fillRect(0, 0, w, h); g.fillStyle = L; g.fillRect(0, h * 0.75, w, h);
      snowman(w / 2 + (seed % 3 - 1) * 20, h * 0.88, 1.35); break;
    case 1: { // a giant snowflake
      g.strokeStyle = W; g.lineWidth = 5; g.lineCap = 'round';
      for (let k = 0; k < 6; k++) {
        const a = k * Math.PI / 3, c = Math.cos(a), sn = Math.sin(a), cx = w / 2, cy = h / 2;
        g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + c * 58, cy + sn * 58); g.stroke();
        for (const t of [26, 42]) for (const sd of [-1, 1]) {
          const b = a + sd * 0.7;
          g.beginPath(); g.moveTo(cx + c * t, cy + sn * t); g.lineTo(cx + c * t + Math.cos(b) * 14, cy + sn * t + Math.sin(b) * 14); g.stroke();
        }
      }
      circ(w / 2, h / 2, 8, L); break;
    }
    case 2: // snowy mountains
      poly([[0, h], [50, 40], [100, h]], M); poly([[60, h], [125, 25], [192, h]], D);
      poly([[38, 54], [50, 40], [62, 54], [55, 50], [48, 56]], W); poly([[105, 45], [125, 25], [145, 45], [133, 41], [120, 47]], W);
      g.fillStyle = W; g.fillRect(0, h * 0.82, w, h); flakes(18); break;
    case 3: // an igloo under falling snow
      g.fillStyle = W; g.fillRect(0, h * 0.75, w, h);
      g.beginPath(); g.arc(96, 110, 50, Math.PI, 0); g.fill();
      g.strokeStyle = L; g.lineWidth = 2;
      for (const y of [95, 78]) { g.beginPath(); g.moveTo(96 - Math.sqrt(2500 - (110 - y) ** 2), y); g.lineTo(96 + Math.sqrt(2500 - (110 - y) ** 2), y); g.stroke(); }
      g.fillStyle = D; g.beginPath(); g.arc(96, 110, 14, Math.PI, 0); g.fill(); flakes(22); break;
    case 4: // a snowman family
      g.fillStyle = L; g.fillRect(0, h * 0.8, w, h);
      snowman(50, 130, 0.95); snowman(105, 130, 0.8, false); snowman(145, 130, 0.55); break;
    case 5: // snowy pine forest
      g.fillStyle = W; g.fillRect(0, h * 0.78, w, h);
      for (const [x, s] of [[30, 1], [75, 1.3], [125, 0.9], [165, 1.15]]) {
        for (let t = 0; t < 3; t++) poly([[x - 26 * s + t * 5 * s, 118 - t * 22 * s], [x, 70 - t * 22 * s - 6 * s], [x + 26 * s - t * 5 * s, 118 - t * 22 * s]], t % 2 ? M : D);
        poly([[x - 8 * s, 52 - 6 * s], [x, 42 - 30 * s], [x + 8 * s, 52 - 6 * s]], W);
      }
      flakes(14); break;
    case 6: // a stack of snowballs, ready for a fight
      g.fillStyle = L; g.fillRect(0, h * 0.8, w, h);
      for (let row = 0; row < 4; row++) for (let i = 0; i < 4 - row; i++) {
        const x = 96 - (3 - row) * 15 + i * 30, y = 118 - row * 26;
        circ(x, y, 14, W); g.strokeStyle = M; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 14, 0, 7); g.stroke();
      }
      break;
    case 7: // a snow angel seen from above
      g.fillStyle = W; g.fillRect(0, 0, w, h);
      g.fillStyle = M;
      g.beginPath(); g.ellipse(96, 50, 46, 22, -0.35, Math.PI, 0); g.fill();
      g.beginPath(); g.ellipse(96, 50, 46, 22, 0.35, Math.PI, 0); g.fill();
      poly([[70, 128], [96, 58], [122, 128]], M);
      circ(96, 40, 14, L); circ(96, 40, 10, M);
      g.fillStyle = W; g.fillRect(90, 54, 12, 50); break;
  }
  g.strokeStyle = L; g.lineWidth = 12; g.strokeRect(0, 0, w, h);
});

// The family picture: mother (wide-brimmed lady's hat, pearls) and her son (top hat, scarf), in greys and whites.
const familyTex = tex(256, 192, (g, w, h) => {
  const W = '#ffffff', L = '#dde9f2', M = '#b4c6d4', D = '#6f8aa0';
  const circ = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  g.fillStyle = M; g.fillRect(0, 0, w, h);
  g.fillStyle = L; g.fillRect(0, h * 0.78, w, h);
  const snowman = (x, base, k) => {
    circ(x, base - 26 * k, 26 * k, W); circ(x, base - 64 * k, 19 * k, W); circ(x, base - 93 * k, 14 * k, W);
    for (const dx of [-5, 5]) circ(x + dx * k, base - 96 * k, 2.2 * k, D);
    g.fillStyle = '#c9a07a'; g.beginPath(); g.moveTo(x, base - 92 * k); g.lineTo(x + 14 * k, base - 90 * k); g.lineTo(x, base - 88 * k); g.fill();
    g.strokeStyle = D; g.lineWidth = 1.5 * k; g.beginPath(); g.arc(x, base - 88 * k, 5 * k, 0.3, Math.PI - 0.3); g.stroke();
    for (const dy of [-56, -68]) circ(x, base + dy * k, 2.2 * k, D);
    // Stick arms out of the middle ball, each with a little forked hand.
    g.strokeStyle = D; g.lineCap = 'round'; g.lineWidth = 2.5 * k;
    for (const s of [-1, 1]) {
      const x0 = x + s * 16 * k, y0 = base - 68 * k, x1 = x + s * 42 * k, y1 = base - (s < 0 ? 84 : 78) * k;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      g.lineWidth = 1.6 * k; g.beginPath();
      g.moveTo(x1, y1); g.lineTo(x1 + s * 7 * k, y1 - 6 * k);
      g.moveTo(x1, y1); g.lineTo(x1 + s * 9 * k, y1 + 1 * k);
      g.moveTo(x0 + (x1 - x0) * 0.6, y0 + (y1 - y0) * 0.6); g.lineTo(x0 + (x1 - x0) * 0.6 + s * 3 * k, y0 + (y1 - y0) * 0.6 - 7 * k);
      g.stroke(); g.lineWidth = 2.5 * k;
    }
  };
  // Mother on the left.
  const mx = 88, mb = 170;
  snowman(mx, mb, 1);
  // Her hat: a wide tilted brim, a rounded crown, a ribbon band and a flower on the side.
  g.save(); g.translate(mx, mb - 104); g.rotate(-0.12);
  g.fillStyle = D; g.beginPath(); g.ellipse(0, 0, 30, 6, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(0, -1, 14, Math.PI, 0); g.fill();
  g.fillStyle = L; g.fillRect(-14, -6, 28, 4);
  circ(11, -6, 5, W); circ(11, -6, 2, M);
  g.restore();
  for (let i = -4; i <= 4; i++) circ(mx + i * 4, mb - 79 + Math.abs(i) * -0.8 + 2, 2.2, L);
  // Her son on the right, a little shorter, with a top hat and scarf.
  const sx = 170, sb = 170, k = 0.85;
  snowman(sx, sb, k);
  const top = sb - 107 * k; // top of his head
  g.fillStyle = D; g.fillRect(sx - 10, top - 20, 20, 22); g.fillRect(sx - 16, top - 1, 32, 5);
  g.fillStyle = L; g.fillRect(sx - 10, top - 6, 20, 3);
  // Dark scarf so it stands out from the grey background, with a hanging end.
  g.fillStyle = D; g.fillRect(sx - 15, sb - 82 * k, 30, 7); g.fillRect(sx + 4, sb - 82 * k, 8, 22);
  g.strokeStyle = L; g.lineWidth = 12; g.strokeRect(0, 0, w, h);
  g.strokeStyle = D; g.lineWidth = 2; g.strokeRect(6, 6, w - 12, h - 12);
});

export function makeHouse(seed, size = {}) {
  const r = (k) => { const s = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
  const pick = (arr, k) => arr[Math.floor(r(k) * arr.length) % arr.length];
  const roofType = seed % 3;                // 0 gable, 1 steep gable, 2 snow dome
  const W = size.W ?? 4.4 + r(1) * 1.6, D = size.D ?? 4 + r(2) * 1.2, H = size.H ?? 3 + r(3) * 0.8;
  const RISE = (1.6 + r(4) * 0.8) * (roofType === 1 ? 1.5 : 1), OVER = 0.4;
  const tint = TINTS[seed % TINTS.length], accent = ACCENTS[(seed * 3) % ACCENTS.length], accent2 = pick(ACCENTS, 9);
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.rotation.z = (r(5) - 0.5) * 0.03; // a little crooked, each its own way
  g.add(body);
  const snowM = mat(tint, { map: packedSnowTex, roughness: 0.98 });
  const innerM = mat(new THREE.Color(tint).multiplyScalar(0.97), { roughness: 1 });
  const pureSnow = mat(0xf6fbff, { map: packedSnowTex, roughness: 0.98 });
  const accentM = mat(accent, { map: packedSnowTex, roughness: 0.98 });
  const trim = mat(new THREE.Color(accent).lerp(new THREE.Color(0xffffff), 0.5), { map: packedSnowTex, roughness: 0.98 });
  const wallM = snowM, roomM = mat(tint, { map: packedSnowTex, roughness: 1 }); // floor and ceiling share one look
  const wallParts = [];
  // Furniture inside can't be stepped onto or shoved into, however low it is.
  let furnishing = false;
  const solid = (x, z, hw, hd, top = 20) => wallParts.push({ x, z, hw, hd, top, furn: furnishing });
  const add = (geo, m, x, y, z, parent = body) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
  // Walls are built in house space (so the pieces round a window share one wobble and meet cleanly),
  // with an open hole where a window goes.
  const HS = 0.43; // half size of a window hole
  const wy = H * 0.58;
  const addWall = (w, h, d, x, z, s, hole) => {
    const parts = [];
    const box = (bw, bh, bd, bx, by, bz) => {
      if (bw <= 0.01 || bh <= 0.01 || bd <= 0.01) return;
      const geo = new THREE.BoxGeometry(bw, bh, bd, Math.max(1, Math.round(bw * 1.2)), Math.max(1, Math.round(bh * 1.2)), Math.max(1, Math.round(bd * 1.2)));
      geo.translate(bx, by, bz);
      parts.push(geo);
    };
    // All the pieces of one wall become one mesh with one material, so there are no seams inside.
    const finish = () => body.add(new THREE.Mesh(wobble(mergeGeometries(parts), 0.045, seed + s), wallM));
    solid(x, z, w / 2, d / 2);
    const holes = (hole === undefined ? [] : [].concat(hole)).sort((p, q) => p - q);
    if (!holes.length) { box(w, h, d, x, h / 2, z); finish(); return; }
    const alongX = w > d, len = alongX ? w : d, c0 = alongX ? x : z;
    const seg = (u0, u1, y0, y1) => {
      const L = u1 - u0, cu = c0 + (u0 + u1) / 2;
      if (alongX) box(L, y1 - y0, d, cu, (y0 + y1) / 2, z); else box(w, y1 - y0, L, x, (y0 + y1) / 2, cu);
    };
    // Full-height pieces between the holes, and below and above each hole.
    let u = -len / 2;
    for (const hp of holes) {
      const a = hp - c0 - HS, b = hp - c0 + HS;
      seg(u, a, 0, h); seg(a, b, 0, wy - HS); seg(a, b, wy + HS, h);
      u = b;
    }
    seg(u, len / 2, 0, h);
    finish();
  };
  const opening = 1.7;
  const winFR = size.rooms ? W / 4 + 1.2 : 1.5 + 0.1 * r(18), winFL = size.rooms ? -W / 4 - 1.2 : W > 5 ? -1.4 : null;
  // The big houses get more windows: two in each half of the front and two at the back.
  const frontL = size.rooms ? [-W / 4 - 1.2, -2.2] : winFL ?? undefined, frontR = size.rooms ? [2.2, W / 4 + 1.2] : winFR;
  const backWins = size.rooms ? [-5, 5] : [];
  addWall(W, H, 0.28, 0, -D / 2, 1, backWins);
  addWall(0.28, H, D, -W / 2, 0, 2, 0);
  addWall(0.28, H, D, W / 2, 0, 3, 0);
  addWall((W - opening) / 2, H, 0.28, -(W + opening) / 4, D / 2, 4, frontL);
  addWall((W - opening) / 2, H, 0.28, (W + opening) / 4, D / 2, 5, frontR);
  // Flat ceiling under the gable roof, so the inside doesn't open straight up into the roof.
  if (roofType !== 2) add(worldUV(wobble(new THREE.BoxGeometry(W - 0.1, 0.14, D - 0.1, Math.ceil(W), 1, Math.ceil(D)), 0.012, seed + 8)), roomM, 0, H - 0.07, 0);
  // One even floor across the whole inside, the same snow as the ceiling.
  add(worldUV(new THREE.PlaneGeometry(W - 0.2, D - 0.2).rotateX(-Math.PI / 2)), roomM, 0, 0.012, 0).userData.noInk = true;

  // ---- Roof ----
  let roofY; // height of the roof surface above (x, z), for the chimney
  if (roofType === 2) {
    // A flat snow cap seals the wall tops (corners included), and the dome sits on it.
    const CAP = 0.3;
    add(wobble(new THREE.BoxGeometry(W + 0.4, CAP, D + 0.4, 6, 1, 6), 0.025, seed + 7), snowM, 0, H + CAP / 2 - 0.02, 0);
    const base = H + CAP - 0.04;
    const dome = add(wobble(new THREE.SphereGeometry(1, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0.03, seed), snowM, 0, base, 0);
    const ax = W / 2 + 0.05, az = D / 2 + 0.05, ay = RISE * 1.1;
    dome.scale.set(ax, ay, az);
    const rimG = new THREE.TorusGeometry(1, 0.12, 6, 28); rimG.rotateX(Math.PI / 2);
    add(rimG, pureSnow, 0, base + 0.02, 0).scale.set(ax, 1, az);
    // Little knob on top like a finial.
    add(new THREE.SphereGeometry(0.28, 10, 8), accentM, 0, base + ay + 0.15, 0);
    roofY = (x, z) => base + ay * Math.sqrt(Math.max(0, 1 - (x / ax) ** 2 - (z / az) ** 2));
  } else {
    const tri = new THREE.Shape();
    tri.moveTo(-W / 2, 0); tri.lineTo(W / 2, 0); tri.lineTo((r(6) - 0.5) * 0.1, RISE); tri.closePath();
    for (const s of [-1, 1]) add(new THREE.ExtrudeGeometry(tri, { depth: 0.12, bevelEnabled: false }), snowM, 0, H - 0.02, s * D / 2 - (s > 0 ? 0.12 : 0));
    const roofM = mat(new THREE.Color(tint).multiplyScalar(0.95), { map: packedSnowTex, roughness: 0.98 });
    const a = Math.atan2(RISE, W / 2), slope = Math.hypot(W / 2, RISE) + OVER;
    for (const s of [-1, 1]) {
      const rg = new THREE.Group();
      rg.position.set(-s * W / 4, H + RISE / 2, 0);
      rg.rotation.z = s * a;
      body.add(rg);
      add(wobble(new THREE.BoxGeometry(slope, 0.18, D + 0.7, 8, 1, 8), 0.02, seed + s), roofM, -s * OVER / 2, 0.09, 0, rg);
      add(wobble(new THREE.BoxGeometry(slope - 0.1, 0.2, D + 0.6, 8, 1, 8), 0.015, seed * 2 + s), pureSnow, -s * OVER / 2, 0.27, 0, rg);
    }
    const ridgeGeo = new THREE.CapsuleGeometry(0.2, D + 0.4, 6, 14);
    ridgeGeo.rotateX(Math.PI / 2);
    add(ridgeGeo, pureSnow, 0, H + RISE + 0.22, 0).scale.set(1.2, 0.6, 1);
    roofY = (x) => H + RISE * (1 - Math.abs(x) / (W / 2));
    // A round attic window in the front gable on some.
    if (r(10) < 0.6) {
      const ring = add(new THREE.TorusGeometry(0.32, 0.07, 6, 16), trim, 0, H + RISE * 0.38, D / 2 + 0.02);
      add(new THREE.CircleGeometry(0.3, 14), mat(0xcfe8f8, { emissive: 0x9fd0ef, emissiveIntensity: 0.35, roughness: 0.2, transparent: true, opacity: 0.85 }), 0, 0, -0.01, ring).userData.noInk = true;
    }
  }
  // Chimney (most houses), each in its own place.
  if (r(11) < 0.8) {
    const cx = (r(7) < 0.5 ? -1 : 1) * W * (0.18 + r(12) * 0.1), cz = (r(8) - 0.5) * D * 0.4;
    const ch = 1.4 + r(13) * 0.8;
    const chim = add(wobble(new THREE.BoxGeometry(0.6, ch, 0.6, 3, 5, 3), 0.035, seed + 20), snowM, cx, roofY(cx, cz) + ch / 2 - 0.3, cz);
    add(wobble(new THREE.CylinderGeometry(0.38, 0.42, 0.18, 10), 0.02, seed), pureSnow, cx, chim.position.y + ch / 2 + 0.05, cz);
  }

  // ---- Entrance ----
  const entrance = seed % 4; // 0 open, 1 round arch, 2 flat lintel, 3 arch + colored trim
  if (entrance === 1 || entrance === 3) {
    const s = new THREE.Shape();
    s.moveTo(-0.85, 0); s.lineTo(-0.85, 1); s.lineTo(0.85, 1); s.lineTo(0.85, 0); s.absarc(0, 0, 0.85, 0, Math.PI, false);
    add(new THREE.ExtrudeGeometry(s, { depth: 0.28, bevelEnabled: false }), snowM, 0, H - 1, D / 2 - 0.14);
    add(new THREE.TorusGeometry(0.87, 0.08, 6, 18, Math.PI), entrance === 3 ? accentM : pureSnow, 0, H - 1, D / 2 + 0.16);
  } else if (entrance === 2) {
    add(wobble(new THREE.BoxGeometry(opening + 0.1, 0.6, 0.3, 3, 1, 1), 0.02, seed), snowM, 0, H - 0.3, D / 2);
  }
  // The big house (the player's home) gets a real front door on a hinge, shaped to the arch.
  let frontDoor = null;
  if (size.rooms) {
    const hw = opening / 2 - 0.03, rise = H - 1, rr = (entrance === 1 || entrance === 3) ? hw : 0;
    const s = new THREE.Shape();
    s.moveTo(0, 0); s.lineTo(2 * hw, 0); s.lineTo(2 * hw, rr ? rise : H - 0.65);
    if (rr) s.absarc(hw, rise, hw, 0, Math.PI, false); else s.lineTo(0, H - 0.65);
    s.closePath();
    const hinge = new THREE.Group(); hinge.position.set(-hw, 0, D / 2 + 0.02); body.add(hinge);
    const doorM = mat(0xffffff, { roughness: 0.95, map: tex(128, 256, (c, w, h) => {
      c.fillStyle = shade(accent, 1); c.fillRect(0, 0, w, h);
      // Planks with a little grain.
      c.strokeStyle = 'rgba(0,0,0,0.18)'; c.lineWidth = 3;
      for (let x = 0; x <= w; x += w / 4) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
      c.strokeStyle = 'rgba(0,0,0,0.07)'; c.lineWidth = 1;
      for (let i = 0; i < 40; i++) { const x = (i * 37) % w, y = (i * 71) % h; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 2, y + 18); c.stroke(); }
    }) });
    const dg = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: false, curveSegments: 16 });
    // Map the plank texture across the door's face.
    const uv = dg.attributes.uv, pos = dg.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / (2 * hw), pos.getY(i) / (rise + hw));
    add(dg, doorM, 0, 0, -0.05, hinge);
    // Snow cross braces, a round knob and a little window.
    for (const y of [0.5, 1.6]) add(wobble(new THREE.BoxGeometry(2 * hw - 0.2, 0.12, 0.05, 3, 1, 1), 0.006, seed + y), pureSnow, hw, y, 0.07, hinge);
    for (const z of [0.1, -0.1]) add(new THREE.SphereGeometry(0.06, 8, 6), accentM, 2 * hw - 0.18, 1.05, z, hinge);
    const pw = add(new THREE.TorusGeometry(0.18, 0.04, 6, 14), pureSnow, hw, 2.3, 0.06, hinge);
    add(new THREE.CircleGeometry(0.17, 14), mat(0xcfe8f8, { emissive: 0x9fd0ef, emissiveIntensity: 0.3, roughness: 0.2 }), 0, 0, -0.005, pw).userData.noInk = true;
    const part = { x: 0, z: D / 2, hw: opening / 2, hd: 0.14, top: 20, door: true };
    wallParts.push(part);
    frontDoor = { hinge, part, x: 0, z: D / 2 };
  }
  // Every house has its number on a little sign beside the door.
  {
    const signTex = tex(64, 32, (c, w, h) => {
      c.fillStyle = shade(accent, 1); c.fillRect(0, 0, w, h);
      c.fillStyle = '#6f8aa0'; c.font = 'bold 24px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(String(seed * 7 % 90 + 3), w / 2, h / 2 + 1);
    });
    add(new THREE.BoxGeometry(0.6, 0.3, 0.05), mat(0xffffff, { map: signTex, roughness: 0.98 }), opening / 2 + 0.55, H * 0.7, D / 2 + 0.17);
  }
  // ---- Windows: square with cross bars, or round portholes; some with colored shutters ----
  const s2m = snowM;
  const round = r(16) < 0.4, shutters = r(17) < 0.55, shutterM = mat(accent2, { map: packedSnowTex, roughness: 0.98 });
  const win = (x, y, z, ry) => {
    const wg = new THREE.Group();
    wg.position.set(x, y, z); wg.rotation.y = ry;
    body.add(wg);
    if (round) {
      // Fill the square hole's corners so the opening is round, all the way through the wall.
      const sq = new THREE.Shape();
      sq.moveTo(-HS, -HS); sq.lineTo(HS, -HS); sq.lineTo(HS, HS); sq.lineTo(-HS, HS); sq.closePath();
      const hp = new THREE.Path(); hp.absarc(0, 0, 0.38, 0, Math.PI * 2, true); sq.holes.push(hp);
      add(new THREE.ExtrudeGeometry(sq, { depth: 0.3, bevelEnabled: false, curveSegments: 20 }), s2m, 0, 0, -0.15, wg);
      add(new THREE.TorusGeometry(0.41, 0.07, 6, 18), trim, 0, 0, 0.16, wg);
      add(new THREE.BoxGeometry(0.05, 0.78, 0.05), trim, 0, 0, 0, wg);
    } else {
      // Frame on the outside face, and thin cross bars in the open hole.
      for (const [w2, h2, px, py] of [[1.0, 0.1, 0, 0.45], [1.0, 0.1, 0, -0.45], [0.1, 1.0, 0.45, 0], [0.1, 1.0, -0.45, 0]]) {
        add(new THREE.BoxGeometry(w2, h2, 0.08), trim, px, py, 0.16, wg);
      }
      for (const [w2, h2] of [[0.05, 0.86], [0.86, 0.05]]) add(new THREE.BoxGeometry(w2, h2, 0.05), trim, 0, 0, 0, wg);
    }
    if (shutters) for (const s of [-1, 1]) {
      const sh = add(wobble(new THREE.BoxGeometry(0.32, 0.95, 0.05, 1, 3, 1), 0.01, x + s), shutterM, s * 0.7, 0, 0.17, wg);
      sh.rotation.y = s * 0.1;
    }
    add(new THREE.BoxGeometry(1.1, 0.08, 0.22), trim, 0, -0.52, 0.1, wg);
    add(wobble(new THREE.BoxGeometry(1.0, 0.08, 0.18, 4, 1, 1), 0.01, x), pureSnow, 0, -0.45, 0.1, wg);
  };
  for (const fx of [].concat(frontL ?? [], frontR)) win(fx, wy, D / 2, 0);
  for (const bx of backWins) win(bx, wy, -D / 2, Math.PI);
  if (size.rooms) {
    // More outside detail on the big houses: snow corner posts, a trim band under the eaves,
    // planter boxes of snow flowers under the front windows, and icicles hanging from the front trim.
    for (const cx of [-1, 1]) for (const cz of [-1, 1]) {
      add(wobble(new THREE.BoxGeometry(0.42, H, 0.42, 1, 4, 1), 0.02, seed + cx * 3 + cz), pureSnow, cx * (W / 2 + 0.02), H / 2, cz * (D / 2 + 0.02));
    }
    for (const cz of [-1, 1]) add(wobble(new THREE.BoxGeometry(W + 0.1, 0.18, 0.12, Math.ceil(W), 1, 1), 0.01, seed + 120 + cz), trim, 0, H - 0.25, cz * (D / 2 + 0.17));
    for (const cx of [-1, 1]) add(wobble(new THREE.BoxGeometry(0.12, 0.18, D + 0.1, 1, 1, Math.ceil(D)), 0.01, seed + 122 + cx), trim, cx * (W / 2 + 0.17), H - 0.25, 0);
    for (const fx of [].concat(frontL, frontR)) {
      add(wobble(new THREE.BoxGeometry(1.1, 0.25, 0.3, 3, 1, 1), 0.01, seed + fx), snowM, fx, wy - 0.72, D / 2 + 0.3);
      for (let i = 0; i < 5; i++) {
        const fl = add(new THREE.SphereGeometry(0.07, 6, 5), pureSnow, fx - 0.4 + i * 0.2, wy - 0.52 + (i % 2) * 0.04, D / 2 + 0.3);
        fl.userData.noInk = true;
      }
    }
    const iceM = mat(0xe6f4ff, { roughness: 0.2, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 26; i++) {
      const ix = -W / 2 + 0.4 + i * (W - 0.8) / 25, il = 0.18 + r(130 + i) * 0.35;
      const ic = add(new THREE.ConeGeometry(0.04, il, 5).rotateX(Math.PI), iceM, ix, H - 0.34 - il / 2, D / 2 + 0.17);
      ic.userData.noInk = true;
    }
  }
  win(W / 2, wy, 0, Math.PI / 2);
  win(-W / 2, wy, 0, -Math.PI / 2);

  // ---- Front yard: each house picks its own things ----
  const yard = new THREE.Group();
  g.add(yard);
  const FZ = D / 2;
  const sides = [-1, 1];
  const used = { '-1': false, '1': false };
  const takeSide = (k) => { const s = r(k) < 0.5 ? -1 : 1; if (!used[s]) { used[s] = true; return s; } if (!used[-s]) { used[-s] = true; return -s; } return 0; };
  // Every yard thing claims a round patch of ground; anything that would overlap slides outward
  // (away from the door) until it has room, or is left out.
  const taken = [];
  const claim = (x, z, rad) => {
    const dir = Math.sign(x) || 1;
    for (let i = 0; i < 8; i++, x += dir * 0.35) {
      if (taken.every((t) => Math.hypot(t.x - x, t.z - z) >= t.rad + rad + 0.08)) { taken.push({ x, z, rad }); return [x, z]; }
    }
    return null;
  };
  let pots = 0;
  const flowerPot = (x, z, k, big = false) => {
    const pr = big ? 0.32 : 0.24, ph = big ? 0.5 : 0.4;
    if (pots >= 3) return; // never more than three pots in front of one house
    const spot = claim(x, z, pr + 0.08); if (!spot) return; [x, z] = spot;
    pots++;
    add(wobble(new THREE.CylinderGeometry(pr, pr * 0.72, ph, 12, 2), 0.015, k), snowM, x, ph / 2, z, yard);
    add(new THREE.TorusGeometry(pr, 0.05, 5, 14).rotateX(Math.PI / 2), pureSnow, x, ph, z, yard);
    // Stems and blossoms merged into two meshes per pot.
    const stems = [], heads = [];
    const n = big ? 6 : 4;
    const col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + k, d = pr * 0.45 * (i % 2 ? 1 : 0.4), sx = Math.cos(a) * d, sz = Math.sin(a) * d;
      const sh = 0.25 + r(k + i) * 0.25;
      const stem = new THREE.CylinderGeometry(0.015, 0.015, sh, 4).translate(sx, ph + sh / 2, sz);
      stems.push(stem);
      col.setHex(FLOWERS[(k + i * 2) % FLOWERS.length]);
      for (let p = 0; p < 5; p++) {
        const pa = p / 5 * Math.PI * 2;
        const petal = new THREE.SphereGeometry(0.05, 6, 4).scale(1, 0.4, 1).translate(sx + Math.cos(pa) * 0.06, ph + sh, sz + Math.sin(pa) * 0.06);
        petal.setAttribute('color', new THREE.Float32BufferAttribute(Array(petal.attributes.position.count).fill([col.r, col.g, col.b]).flat(), 3));
        heads.push(petal);
      }
      const mid = new THREE.SphereGeometry(0.035, 6, 4).translate(sx, ph + sh + 0.01, sz);
      mid.setAttribute('color', new THREE.Float32BufferAttribute(Array(mid.attributes.position.count).fill([1, 1, 1]).flat(), 3));
      heads.push(mid);
    }
    const st = add(mergeGeometries(stems), mat(0xf4f9fc), x, 0, z, yard); st.userData.noInk = true;
    const hd = add(mergeGeometries(heads), mat(0xffffff, { vertexColors: true, roughness: 0.98 }), x, 0, z, yard); hd.userData.noInk = true;
    solid(x, z, pr, pr, ph + 0.05);
  };
  const bush = (x, z, k) => {
    const s = 0.75 + r(k) * 0.4;
    const spot = claim(x, z, 0.85 * s); if (!spot) return; [x, z] = spot;
    const green = mat(0xf4f9fc, { map: packedSnowTex, roughness: 1 }), cap = pureSnow;
    for (let i = 0; i < 4; i++) {
      const a = i * 2.1 + k, d = i ? 0.35 * s : 0, bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d * 0.7, br = (i ? 0.38 : 0.5) * s;
      add(wobble(new THREE.SphereGeometry(br, 10, 8), 0.05, k + i), green, bx, br * 0.85, bz, yard);
      // Snow heaped over the top so the bush mostly reads as a snow bush.
      const sc = add(wobble(new THREE.SphereGeometry(br * 1.05, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.42), 0.04, k * 3 + i), cap, bx, br * 0.9, bz, yard);
      sc.scale.y = 0.95;
    }
    solid(x, z, 0.6 * s, 0.5 * s, 1.0 * s);
  };
  const deck = () => {
    // A low snow porch across the front with a plank top, railings at the ends and pots on it.
    // Big houses with rooms keep it small, just around the steps at the door.
    const dd = 1.5, dh = 0.25, pw = size.rooms ? opening + 1.4 : W;
    add(wobble(new THREE.BoxGeometry(pw + 0.2, dh, dd, 6, 1, 2), 0.02, seed + 70), snowM, 0, dh / 2, FZ + dd / 2 + 0.14, yard);
    add(new THREE.BoxGeometry(pw, 0.05, dd - 0.1), pureSnow, 0, dh + 0.02, FZ + dd / 2 + 0.14, yard);
    solid(0, FZ + dd / 2 + 0.14, pw / 2 + 0.1, dd / 2, dh + 0.05);
    if (size.rooms) {
      // One low step down in front.
      add(wobble(new THREE.BoxGeometry(opening + 0.4, dh / 2, 0.45, 3, 1, 1), 0.015, seed + 71), snowM, 0, dh / 4, FZ + dd + 0.36, yard);
      solid(0, FZ + dd + 0.36, opening / 2 + 0.2, 0.22, dh / 2 + 0.02);
    }
    for (const s of sides) {
      const rx = s * (pw / 2 - 0.05);
      for (const z of [FZ + 0.4, FZ + dd]) add(wobble(new THREE.CylinderGeometry(0.08, 0.09, 0.8, 6, 2), 0.01, z), snowM, rx, dh + 0.4, z, yard);
      add(wobble(new THREE.BoxGeometry(0.12, 0.1, dd - 0.3, 1, 1, 3), 0.01, s), pureSnow, rx, dh + 0.82, FZ + 0.4 + (dd - 0.4) / 2, yard);
      solid(rx, FZ + 0.4 + (dd - 0.4) / 2, 0.08, (dd - 0.4) / 2);
    }
    return dd;
  };
  const fence = (s) => {
    // Short white picket fence along one side of the yard.
    const x = s * (W / 2 + 0.2), z0 = FZ + 0.3, len = 2.4;
    for (let i = 0; i <= 6; i++) {
      const pk = add(wobble(new THREE.BoxGeometry(0.1, 0.75, 0.06, 1, 2, 1), 0.01, i + s), pureSnow, x, 0.37, z0 + i * len / 6, yard);
      pk.rotation.z = Math.sin(i * 3 + seed) * 0.05;
    }
    add(new THREE.BoxGeometry(0.06, 0.08, len), pureSnow, x, 0.55, z0 + len / 2, yard);
    solid(x, z0 + len / 2, 0.08, len / 2, 0.8);
  };
  const mailbox = (x, z) => {
    const spot = claim(x, z, 0.3); if (!spot) return; [x, z] = spot;
    add(wobble(new THREE.CylinderGeometry(0.08, 0.1, 1, 6, 2), 0.01, x), snowM, x, 0.5, z, yard);
    const box = add(new THREE.CapsuleGeometry(0.16, 0.3, 4, 8).rotateX(Math.PI / 2), accentM, x, 1.05, z, yard);
    box.scale.y = 0.9;
    add(new THREE.BoxGeometry(0.03, 0.2, 0.12), trim, x + 0.17, 1.15, z + 0.05, yard);
    add(wobble(new THREE.BoxGeometry(0.34, 0.08, 0.5, 2, 1, 2), 0.01, x), pureSnow, x, 1.22, z, yard);
    solid(x, z, 0.15, 0.25, 1.3);
  };
  const snowballs = (x, z, k) => {
    const spot = claim(x, z, 0.45); if (!spot) return; [x, z] = spot;
    for (const [dx, dy, dz, rr] of [[0, 0.18, 0, 0.2], [0.32, 0.18, 0.05, 0.2], [0.16, 0.18, 0.3, 0.2], [0.16, 0.45, 0.12, 0.19]]) {
      add(wobble(new THREE.SphereGeometry(rr, 9, 7), 0.02, k + dx), pureSnow, x + dx - 0.16, dy, z + dz - 0.12, yard);
    }
    solid(x, z, 0.35, 0.35, 0.65);
  };

  let zOff = 0;
  if (r(20) < 0.4) zOff = deck(); // things in the yard go in front of the deck
  const yz = FZ + zOff + 0.9;
  const sx = (s) => s * (1.35 + r(21 + s) * Math.max(0, W / 2 - 1.8));
  const items = [
    (s, k) => bush(sx(s), yz + 0.2, k),
    (s, k) => { flowerPot(sx(s) - s * 0.25, yz, k, true); flowerPot(sx(s) + s * 0.45, yz + 0.55, k + 3); },
    (s, k) => flowerPot(sx(s), yz - 0.1, k, true),
    (s) => fence(s),
    (s) => mailbox(s * 1.25, yz + 0.6),
    (s, k) => snowballs(sx(s), yz + 0.3, k),
    (s, k) => snowballs(sx(s), yz + 0.3, k), // (lamps removed)
    (s, k) => { bush(sx(s), yz + 0.2, k); flowerPot(s * 1.15, yz - 0.25, k + 5); },
  ];
  const nItems = 1 + Math.floor(r(22) * 2.2);
  for (let i = 0; i < nItems; i++) {
    const s = takeSide(23 + i);
    if (s) items[Math.floor(r(30 + i) * items.length)](s, seed * 5 + i * 11);
  }
  if (!zOff && r(24) < 0.55) {
    // A drift of snow banked against a front corner.
    const ds = used['-1'] ? 1 : -1;
    const drift = add(wobble(new THREE.SphereGeometry(0.8, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0.05, seed), pureSnow, ds * (W / 2 - 0.3), 0, FZ + 0.2, yard);
    drift.scale.set(1.3, 0.45, 0.8);
  }
  // Pots flanking the doorway on some houses.
  if (r(25) < 0.45) for (const s of sides) flowerPot(s * 1.15, FZ + zOff + 0.45, seed + s * 7);

  // ---- Furniture inside ----
  const inW = W / 2 - 0.14, back = -D / 2 + 0.14;
  const bs0 = r(40) < 0.5 ? -1 : 1, bs = bs0; // bed side
  // Bigger houses get rooms: a living room in the middle and a bedroom at each end, through doorways.
  if (size.rooms) {
    const PX = 3.5, DOOR = 1.4, DZ = D / 2 - 1.6, DH = 2.4, T = 0.22;
    for (const sx of [-1, 1]) {
      const x = sx * PX;
      const parts = [];
      const part = (z0, z1, y0, y1) => {
        const geo = new THREE.BoxGeometry(T, y1 - y0, z1 - z0, 1, Math.max(1, Math.round(y1 - y0)), Math.max(1, Math.round(z1 - z0)));
        geo.translate(x, (y0 + y1) / 2, (z0 + z1) / 2);
        parts.push(geo);
      };
      const zA = -D / 2 + 0.14, zB = DZ - DOOR / 2, zC = DZ + DOOR / 2, zD = D / 2 - 0.14;
      part(zA, zB, 0, H); part(zC, zD, 0, H); part(zB, zC, DH, H);
      body.add(new THREE.Mesh(wobble(mergeGeometries(parts), 0.03, seed + 60 + sx), wallM));
      solid(x, (zA + zB) / 2, T / 2, (zB - zA) / 2);
      solid(x, (zC + zD) / 2, T / 2, (zD - zC) / 2);
      // A snow arch trim over each doorway.
      add(wobble(new THREE.BoxGeometry(T + 0.12, 0.12, DOOR + 0.3, 1, 1, 3), 0.01, seed + sx), pureSnow, x, DH + 0.06, DZ);
    }
  }
  furnishing = true;
  // Snow bed(s): block frame, a tall headboard against the side wall, a quilt and a fat pillow.
  for (const bs of size.rooms ? [-1, 1] : [bs0]) {
    const BL = 2.5, BW = 1.6, bx = bs * (inW - BL / 2), bz = back + BW / 2 + 0.05;
    add(wobble(new THREE.BoxGeometry(BL, 0.5, BW, 4, 1, 2), 0.02, seed + 41), snowM, bx, 0.25, bz);
    add(wobble(new THREE.BoxGeometry(0.2, 1.2, BW + 0.1, 1, 3, 2), 0.02, seed + 42), pureSnow, bs * (inW - 0.1), 0.6, bz);
    add(new THREE.BoxGeometry(0.15, 0.5, BW + 0.05), pureSnow, bx - bs * (BL / 2 - 0.05), 0.4, bz);
    const quilt = add(wobble(new THREE.BoxGeometry(BL - 0.65, 0.14, BW + 0.04, 4, 1, 2), 0.015, seed + 43), mat(0xffffff, { map: quiltTex(accent, 0xffffff), roughness: 0.98 }), bx - bs * 0.25, 0.57, bz);
    quilt.rotation.z = bs * 0.01;
    const pil = add(wobble(new THREE.CapsuleGeometry(0.16, 0.9, 4, 8).rotateX(Math.PI / 2), 0.015, seed), pureSnow, bs * (inW - 0.48), 0.66, bz);
    pil.scale.y = 0.65;
    solid(bx, bz, BL / 2, BW / 2 + 0.05, 0.65);
  }
  // The bedrooms of the big houses get more: nightstand, wardrobe, rug, a plush snowman and a picture.
  if (size.rooms) for (const bs of [-1, 1]) {
    const BW = 1.6, bx = bs * (inW - 1.25), bz = back + BW / 2 + 0.05;
    // Nightstand by the head of the bed, with a book and a mug on it.
    const nx = bs * (inW - 0.35), nz = bz + BW / 2 + 0.4;
    add(wobble(new THREE.BoxGeometry(0.6, 0.6, 0.6, 2, 2, 2), 0.015, seed + 80 + bs), snowM, nx, 0.3, nz);
    add(new THREE.BoxGeometry(0.66, 0.05, 0.66), pureSnow, nx, 0.62, nz);
    add(new THREE.BoxGeometry(0.4, 0.15, 0.04), innerM, nx, 0.38, nz + 0.31);
    add(new THREE.BoxGeometry(0.28, 0.06, 0.2), accentM, nx - bs * 0.08, 0.68, nz - 0.08).rotation.y = 0.3;
    add(new THREE.CylinderGeometry(0.06, 0.05, 0.12, 10), pureSnow, nx + bs * 0.1, 0.71, nz + 0.12);
    solid(nx, nz, 0.3, 0.3, 0.68);
    // Tall wardrobe in the front corner.
    const wx = bs * (inW - 0.38), wz = D / 2 - 0.14 - 0.65;
    add(wobble(new THREE.BoxGeometry(0.7, 2.1, 1.2, 2, 4, 3), 0.015, seed + 82 + bs), snowM, wx, 1.05, wz);
    add(new THREE.BoxGeometry(0.03, 1.9, 1.1), innerM, wx - bs * 0.355, 1.05, wz);
    for (const dz of [-0.1, 0.1]) add(new THREE.SphereGeometry(0.045, 6, 5), accentM, wx - bs * 0.39, 1.1, wz + dz);
    add(wobble(new THREE.BoxGeometry(0.8, 0.12, 1.3, 2, 1, 3), 0.01, seed + 83), pureSnow, wx, 2.16, wz);
    solid(wx, wz, 0.35, 0.6, 2.2);
    // Soft round rug beside the bed.
    const rug = add(new THREE.CylinderGeometry(0.9, 0.9, 0.03, 24), mat(0xffffff, { map: quiltTex(accent, 0xffffff), roughness: 1 }), bs * (inW - 3.1), 0.015, bz + 1.6);
    rug.scale.z = 0.7; rug.userData.noInk = true;
    // Picture over the bed.
    add(new THREE.BoxGeometry(0.9, 0.65, 0.04), mat(0xffffff, { map: paintingTex(accent, seed + 3 + bs * 2) }), bx, H * 0.62, back + 0.04);
    if (bs === 1) {
      // Mother's room: a rocking chair by the front window with a knitting basket, and a vanity
      // table with a framed family picture and a jewellery box.
      const rc = new THREE.Group();
      rc.position.set(7.0, 0, D / 2 - 1.5); rc.rotation.y = Math.PI - 0.5;
      body.add(rc);
      for (const sx of [-0.25, 0.25]) {
        // Curved rocker: a short arc from the bottom of a big circle, running front to back.
        add(new THREE.TorusGeometry(1.2, 0.035, 5, 20, 0.75).rotateZ(-Math.PI / 2 - 0.375).rotateY(Math.PI / 2), snowM, sx, 1.235, 0, rc);
        for (const lz of [-0.22, 0.22]) add(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 6), snowM, sx, 0.25, lz, rc);
        add(new THREE.BoxGeometry(0.06, 0.05, 0.5), pureSnow, sx + Math.sign(sx) * 0.02, 0.72, 0.02, rc); // armrests
        add(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 6), snowM, sx, 0.58, 0.2, rc);
      }
      add(wobble(new THREE.BoxGeometry(0.56, 0.07, 0.52, 2, 1, 2), 0.006, seed + 140), pureSnow, 0, 0.47, 0, rc);
      add(new THREE.BoxGeometry(0.5, 0.06, 0.46), accentM, 0, 0.52, 0.02, rc); // cushion
      for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 5), snowM, -0.2 + i * 0.1, 0.82, -0.25, rc).rotation.x = -0.12;
      add(wobble(new THREE.BoxGeometry(0.58, 0.09, 0.08, 2, 1, 1), 0.006, seed + 141), pureSnow, 0, 1.15, -0.29, rc);
      solid(7.0, D / 2 - 1.5, 0.4, 0.4, 1.2);
      // Knitting basket with balls of yarn and two needles.
      const kbx = 7.9, kbz = D / 2 - 0.9;
      add(wobble(new THREE.CylinderGeometry(0.25, 0.2, 0.28, 12, 1, true), 0.01, seed + 142), snowM, kbx, 0.14, kbz).material.side = THREE.DoubleSide;
      add(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 12), snowM, kbx, 0.01, kbz);
      for (const [yx, yz] of [[-0.08, 0], [0.08, 0.05], [0, -0.1]]) add(new THREE.SphereGeometry(0.1, 10, 8), accentM, kbx + yx, 0.25, kbz + yz);
      for (const n of [-1, 1]) add(new THREE.CylinderGeometry(0.01, 0.01, 0.45, 4), pureSnow, kbx + n * 0.04, 0.4, kbz, undefined).rotation.z = n * 0.4;
      solid(kbx, kbz, 0.25, 0.25, 0.3);
      // Vanity table against the partition wall, with a picture, a jewellery box and a little stool.
      const vx = 3.5 + 0.11 + 0.3, vz = -1.6;
      add(wobble(new THREE.BoxGeometry(0.6, 0.06, 1.2, 1, 1, 3), 0.006, seed + 143), pureSnow, vx, 0.76, vz);
      for (const lz of [-0.52, 0.52]) add(new THREE.BoxGeometry(0.5, 0.73, 0.08), snowM, vx, 0.365, vz + lz);
      add(new THREE.BoxGeometry(0.04, 0.12, 0.9), innerM, vx + 0.3, 0.66, vz); // drawer front
      // Family picture on the wall above it: the mother and her son, two snowmen side by side.
      add(new THREE.BoxGeometry(0.04, 1.2, 1.6), mat(0xffffff, { map: familyTex }), 3.5 + 0.11 + 0.02, 1.95, vz);
      add(new THREE.BoxGeometry(0.2, 0.12, 0.28), accentM, vx, 0.85, vz + 0.25);
      add(new THREE.BoxGeometry(0.22, 0.03, 0.3), pureSnow, vx, 0.925, vz + 0.25);
      solid(vx, vz, 0.3, 0.6, 0.8);
      add(wobble(new THREE.CylinderGeometry(0.22, 0.24, 0.45, 12), 0.01, seed + 144), snowM, vx + 0.75, 0.225, vz);
      add(new THREE.CylinderGeometry(0.21, 0.21, 0.05, 12), accentM, vx + 0.75, 0.47, vz);
      solid(vx + 0.75, vz, 0.22, 0.22, 0.5);
      continue;
    }
    // The far bedroom also has a desk under the front window, and a chair at it.
    const kx = -W / 4 - 1.2, kz = D / 2 - 0.14 - 0.46;
    add(wobble(new THREE.BoxGeometry(2.2, 0.08, 0.92, 4, 1, 2), 0.008, seed + 90), pureSnow, kx, 0.78, kz);
    for (const lx of [-1.0, 1.0]) add(wobble(new THREE.BoxGeometry(0.14, 0.74, 0.82, 1, 2, 2), 0.01, seed + lx), snowM, kx + lx, 0.37, kz);
    // A drawer block under one end.
    add(wobble(new THREE.BoxGeometry(0.6, 0.55, 0.8, 1, 2, 2), 0.008, seed + 94), snowM, kx + 0.62, 0.46, kz);
    for (const y of [0.33, 0.6]) add(new THREE.SphereGeometry(0.035, 6, 5), accentM, kx + 0.62, y, kz - 0.42);
    add(new THREE.BoxGeometry(0.35, 0.05, 0.25), accentM, kx - 0.5, 0.845, kz - 0.05).rotation.y = -0.2;
    add(new THREE.CylinderGeometry(0.04, 0.04, 0.12, 8), pureSnow, kx + 0.7, 0.88, kz + 0.1);
    solid(kx, kz, 1.1, 0.46, 0.84);
    const cz = kz - 0.85;
    add(wobble(new THREE.BoxGeometry(0.5, 0.08, 0.5, 2, 1, 2), 0.008, seed + 91), pureSnow, kx, 0.48, cz);
    for (const [lx, lz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) add(new THREE.BoxGeometry(0.07, 0.46, 0.07), snowM, kx + lx, 0.23, cz + lz);
    add(wobble(new THREE.BoxGeometry(0.5, 0.6, 0.07, 2, 2, 1), 0.008, seed + 92), snowM, kx, 0.82, cz - 0.22);
    solid(kx, cz, 0.25, 0.27, 0.52);
  }
  // Dresser (or a bookshelf) against the back wall on the other side.
  for (const ds of size.rooms ? [-1, 1] : [-bs]) { // one per bedroom when there are rooms
    const big = size.rooms && ds === -1; // the desk bedroom gets a bigger dresser
    const DW = big ? 1.7 : 1.0, dx = size.rooms ? ds * (inW - (big ? 3.6 : 3.2)) : ds * (inW - DW / 2 - 0.05), dz = back + 0.28;
    const shelf = r(41) < 0.4;
    const DH = shelf ? 1.6 : big ? 1.3 : 1.0;
    add(wobble(new THREE.BoxGeometry(DW, DH, 0.5, 2, 3, 1), 0.015, seed + 44 + ds), snowM, dx, DH / 2, dz);
    if (shelf) {
      for (let i = 0; i < 3; i++) {
        const y = 0.25 + i * 0.5;
        add(new THREE.BoxGeometry(DW - 0.1, 0.04, 0.4), pureSnow, dx, y - 0.12, dz + 0.06);
        for (let b = 0; b < 5; b++) {
          const bh = 0.25 + r(50 + i * 5 + b) * 0.1;
          const bk = add(new THREE.BoxGeometry(0.1, bh, 0.3), pureSnow, dx - DW / 2 + 0.15 + b * 0.16, y - 0.1 + bh / 2, dz + 0.08);
          bk.rotation.z = b === 4 ? 0.25 : 0;
        }
      }
    } else {
      for (const y of big ? [0.25, 0.65, 1.05] : [0.3, 0.7]) {
        add(new THREE.BoxGeometry(DW - 0.12, 0.3, 0.04), innerM, dx, y, dz + 0.26);
        add(new THREE.SphereGeometry(0.04, 6, 5), accentM, dx, y, dz + 0.3);
      }
    }
    solid(dx, dz, DW / 2, 0.25, DH + 0.05);
  }
  // Kitchen along the back wall of the big houses' living room: counter with a sink and stove, and a
  // fridge (its door opens with E, see town.js) full of carrots.
  let fridge = null;
  if (size.rooms) {
    const CX0 = -1.22, CX1 = 2.15, cw = CX1 - CX0, ccx = (CX0 + CX1) / 2, cd = 0.65, cz = back + cd / 2, ch = 0.88;
    add(wobble(new THREE.BoxGeometry(cw, ch, cd, 6, 2, 2), 0.01, seed + 100), snowM, ccx, ch / 2, cz);
    add(wobble(new THREE.BoxGeometry(cw + 0.06, 0.07, cd + 0.08, 6, 1, 2), 0.006, seed + 101), pureSnow, ccx, ch + 0.035, cz + 0.02);
    for (let i = 0; i < 4; i++) {
      const dx = CX0 + (i + 0.5) * cw / 4;
      add(new THREE.BoxGeometry(cw / 4 - 0.1, ch - 0.2, 0.03), innerM, dx, ch / 2, cz + cd / 2 + 0.005);
      add(new THREE.SphereGeometry(0.035, 6, 5), accentM, dx + (i % 2 ? -1 : 1) * (cw / 8 - 0.15), ch - 0.25, cz + cd / 2 + 0.04);
    }
    // Sink basin with a curved tap.
    const sx = -0.55;
    add(new THREE.BoxGeometry(0.62, 0.02, 0.42), innerM, sx, ch + 0.075, cz + 0.03).userData.noInk = true;
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8), pureSnow, sx, ch + 0.22, cz - 0.24);
    add(new THREE.TorusGeometry(0.1, 0.03, 6, 10, Math.PI).rotateY(Math.PI / 2), pureSnow, sx, ch + 0.37, cz - 0.14);
    // Stove top with four burner rings and knobs.
    const vx = 1.2;
    add(new THREE.BoxGeometry(0.75, 0.02, 0.5), innerM, vx, ch + 0.075, cz);
    for (const [bx, bz] of [[-0.18, -0.12], [0.18, -0.12], [-0.18, 0.12], [0.18, 0.12]])
      add(new THREE.TorusGeometry(0.09, 0.018, 5, 14).rotateX(Math.PI / 2), accentM, vx + bx, ch + 0.09, cz + bz);
    for (const kx of [-0.24, -0.08, 0.08, 0.24]) add(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 8).rotateX(Math.PI / 2), accentM, vx + kx, ch - 0.1, cz + cd / 2 + 0.03);
    solid(ccx, cz, cw / 2, cd / 2, ch + 0.08);

    // Fridge: an open snow box with shelves, and a door on a hinge.
    const FX = 2.72, FW = 0.9, FD = 0.75, FH = 1.95, fz = back + FD / 2;
    const fg = new THREE.Group(); fg.position.set(FX, 0, fz); body.add(fg);
    const inM = mat(0xeaf4fb, { roughness: 0.9 });
    for (const [w, h, d, x, y, z, m] of [
      [FW, FH, 0.06, 0, FH / 2, -FD / 2 + 0.03, snowM], [0.06, FH, FD, -FW / 2 + 0.03, FH / 2, 0, snowM], [0.06, FH, FD, FW / 2 - 0.03, FH / 2, 0, snowM],
      [FW, 0.06, FD, 0, FH - 0.03, 0, snowM], [FW, 0.12, FD, 0, 0.06, 0, snowM],
      [FW - 0.12, 0.03, FD - 0.1, 0, 0.75, -0.03, inM], [FW - 0.12, 0.05, FD - 0.06, 0, 1.38, -0.03, inM],
    ]) add(wobble(new THREE.BoxGeometry(w, h, d, 2, 2, 2), 0.004, seed + x + y), m, x, y, z, fg);
    // Carrots piled on every shelf.
    const carrotM = mat(0xf07a24, { roughness: 0.7 }), leafM = mat(0x4f9a3c, { roughness: 0.8 });
    let ci = 0;
    const carrots = [];
    for (const [y, n] of [[0.12, 7], [0.765, 6], [1.405, 5]]) for (let i = 0; i < n; i++, ci++) {
      const cg = new THREE.Group();
      cg.position.set(-0.3 + (i % 4) * 0.19 + (i >= 4 ? 0.09 : 0), y + 0.05 + (i >= 4 ? 0.07 : 0), -0.2 + (i >= 4 ? 0.12 : 0) + Math.sin(ci * 5.1) * 0.05);
      cg.rotation.set(Math.PI / 2, 0, Math.sin(ci * 2.3) * 0.5);
      add(new THREE.ConeGeometry(0.045, 0.32, 8).rotateX(Math.PI), carrotM, 0, 0, 0, cg);
      // Leafy top fanning out from the wide end, like the carrot held in hand.
      for (const d0 of [[0.5, 1, 0], [-0.18, 1, 0.55], [0.08, 1, -0.58]]) {
        const d = new THREE.Vector3(...d0).normalize();
        const leaf = add(new THREE.ConeGeometry(0.012, 0.12, 4), leafM, d.x * 0.06, 0.15 + d.y * 0.06, d.z * 0.06, cg);
        leaf.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
      }
      fg.add(cg);
      carrots.push(cg);
    }
    const hinge = new THREE.Group(); hinge.position.set(FX - FW / 2, 0, fz + FD / 2); body.add(hinge);
    add(wobble(new THREE.BoxGeometry(FW, FH - 0.02, 0.07, 2, 4, 1), 0.004, seed + 110), pureSnow, FW / 2, FH / 2, 0.035, hinge);
    add(new THREE.BoxGeometry(FW - 0.08, 0.015, 0.01), innerM, FW / 2, 1.38, 0.075, hinge);
    add(new THREE.BoxGeometry(0.05, 0.4, 0.05), accentM, FW - 0.1, 1.05, 0.11, hinge);
    add(new THREE.BoxGeometry(0.05, 0.2, 0.05), accentM, FW - 0.1, 1.6, 0.11, hinge);
    solid(FX, fz, FW / 2, FD / 2);
    fridge = { hinge, x: FX, z: fz + FD / 2 + 0.6, carrots };
  }
  // Round snow table with a mug and two stools, near the front on the dresser side.
  {
    // In the big houses it sits in the back left corner of the living room, clear of the bedroom doors.
    const tx = size.rooms ? -2.3 : -bs * (inW - 0.75), tz = size.rooms ? back + 1.1 : D / 2 - 1.35;
    const TR = size.rooms ? 0.85 : 0.5; // the big houses' living room gets a bigger table
    add(wobble(new THREE.CylinderGeometry(TR * 0.36, TR * 0.56, 0.72, 10, 2), 0.015, seed + 45), snowM, tx, 0.36, tz);
    add(wobble(new THREE.CylinderGeometry(TR, TR, 0.08, 20), 0.01, seed + 46), pureSnow, tx, 0.76, tz);
    add(new THREE.CylinderGeometry(0.07, 0.06, 0.13, 10), accentM, tx + 0.15, 0.86, tz - 0.1);
    solid(tx, tz, TR - 0.05, TR - 0.05, 0.82);
    const stools = size.rooms ? [[0, TR + 0.3], [TR + 0.3, 0]] : [[0, -TR - 0.3], [0, TR + 0.3]];
    for (const [dx, dz] of stools) {
      add(wobble(new THREE.CylinderGeometry(0.22, 0.25, 0.42, 10, 1), 0.015, seed + dz + dx), snowM, tx + dx, 0.21, tz + dz);
      add(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 10), accentM, tx + dx, 0.44, tz + dz);
      solid(tx + dx, tz + dz, 0.22, 0.22, 0.47);
    }
  }
  // Round rug in the middle and a little snowman painting on the back wall.
  add(new THREE.BoxGeometry(0.8, 0.6, 0.04), mat(0xffffff, { map: paintingTex(accent, seed) }), -bs * 0.2, H * 0.6, back + 0.04);

  return { g, W, D, wallParts, fridge, frontDoor };
}
