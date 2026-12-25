import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Solid models of the drawn weapons and potions: the drawings are the idea, these are the finished things. One model
// each, shared by the hand, the ground and the inventory picture. Built the first time it's needed.
// Every model is one vertex-coloured mesh, one ink outline, and sometimes a textured part or a glass flask.
// Space: metres in the hand. Gripped ones have their handle along y through the origin; guns point along -z.
const INK = 0.0026;
const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, emissive: 0xffffff, emissiveIntensity: 0.03 });
const inkMat = new THREE.MeshBasicMaterial({ color: 0x17191d, side: THREE.BackSide });
// What's in a potion: mostly lit from within, so its colour stays vivid in the dark and isn't greyed by the light.
const liquid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, toneMapped: false });
liquid.onBeforeCompile = (s) => {
  s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  totalEmissiveRadiance += vColor.rgb * 0.75; diffuseColor.rgb *= 0.3;');
};
// Chocolate: glows faintly in its own brown. The white glow and shine of `solid` turn something this dark grey at night.
const chocolate = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 });
chocolate.onBeforeCompile = (s) => {
  s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  totalEmissiveRadiance += vColor.rgb * 0.4;');
};
// Clear glass with its own inked rim (an ordinary outline would show through it as a black inside).
const glass = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  vertexShader: `varying vec3 vN; varying vec3 vP;
    void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vP = p.xyz; gl_Position = projectionMatrix * p; }`,
  fragmentShader: `varying vec3 vN; varying vec3 vP;
    void main() {
      vec3 n = normalize(vN); float f = clamp(dot(n, normalize(-vP)), 0.0, 1.0);
      float rim = 1.0 - smoothstep(0.26, 0.36, f);
      float shine = smoothstep(0.945, 0.96, dot(n, normalize(vec3(-0.55, 0.45, 0.7)))) * 0.85 + smoothstep(0.985, 0.99, dot(n, normalize(vec3(0.6, -0.2, 0.75)))) * 0.5;
      vec3 c = mix(vec3(0.72, 0.88, 0.96), vec3(1.0), shine);
      float a = max(0.05 + 0.3 * pow(1.0 - f, 1.5), shine);
      gl_FragColor = vec4(mix(c, vec3(0.009, 0.01, 0.012), rim), mix(a, 1.0, rim));
      #include <colorspace_fragment>
    }`,
});

// ---- Building bits ----
const V = (x, y, z) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
const box = (w, h, d, r = 0.004) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
const cyl = (a, b, h, n = 18) => new THREE.CylinderGeometry(a, b, h, n);
const ball = (r, d = 14) => new THREE.SphereGeometry(r, d, Math.round(d * 0.7));
const cone = (r, h) => new THREE.ConeGeometry(r, h, 7);
const ring = (R, r, n = 22, arc = TAU) => new THREE.TorusGeometry(R, r, 8, n, arc);
const tube = (pts, r, n = pts.length * 5) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 8);
const lathe = (pts, n = 26) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)), n);
const curve = (pts, n = 30) => new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(n).map((p) => [p.x, p.y]);
const noise = (x, y, z) => Math.sin(x * 97 + y * 41) * Math.sin(y * 83 + z * 59) + 0.5 * Math.sin(z * 131 + x * 67);
const mix = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, k)));

// A blade with bevelled faces, from [y, half width, sideways shift] stations.
function blade(stations, thick) {
  const pos = [], uv = [], wide = Math.max(...stations.map((s) => s[1]));
  const at = ([y, w, o = 0]) => { const t = thick * Math.min(1, w / wide * 1.2); return [[o - w, y, 0], [o, y, t], [o + w, y, 0], [o, y, -t]]; };
  for (let i = 0; i + 1 < stations.length; i++) {
    const lo = at(stations[i]), hi = at(stations[i + 1]);
    for (let j = 0; j < 4; j++) {
      const a = lo[j], b = lo[(j + 1) % 4], c = hi[j], d = hi[(j + 1) % 4];
      for (const p of [a, b, d, a, d, c]) { pos.push(...p); uv.push(p[0], p[1]); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

const textured = new Map();
function tex(key, size, draw) {
  if (!textured.has(key)) {
    const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    textured.set(key, new THREE.MeshStandardMaterial({ map: t, roughness: 0.42, side: THREE.DoubleSide }));
  }
  return textured.get(key);
}
const candyStripes = () => tex('stripes', 128, (c) => {
  c.fillStyle = '#fffaf2'; c.fillRect(0, 0, 128, 128);
  for (const [at, w, col] of [[0, 46, '#df2433'], [76, 12, '#ee6a72']]) for (const o of [-128, 0, 128]) {
    c.fillStyle = col; c.beginPath(); c.moveTo(0, at + o); c.lineTo(128, at + o - 128); c.lineTo(128, at + o - 128 + w); c.lineTo(0, at + o + w); c.fill();
  }
});
// One purple band winding out from the middle, as wide as the green between its turns.
const lollySwirl = () => tex('lolly', 512, (c) => {
  const g = c.createRadialGradient(256, 256, 20, 256, 256, 256);
  g.addColorStop(0, '#86e27a'); g.addColorStop(0.75, '#4fbf55'); g.addColorStop(1, '#2f9440');
  c.fillStyle = g; c.fillRect(0, 0, 512, 512);
  const PITCH = 98, END = TAU * 3.2, band = (from, to, col) => { // from, to: where across the band, 0 to 1
    const at = (a, k) => { const r = PITCH * (a / TAU + 0.5 * k * Math.min(1, a / 1.5)) + Math.sin(a * 2.3) * 2; return [256 + Math.cos(a) * r, 256 + Math.sin(a) * r]; };
    c.fillStyle = col; c.beginPath();
    for (let a = 0; a <= END; a += 0.05) c.lineTo(...at(a, from));
    for (let a = END; a >= 0; a -= 0.05) c.lineTo(...at(a, to));
    c.fill();
  };
  band(-0.06, 1.06, '#5b1680'); band(0.04, 0.96, '#9a2fc4'); band(0.5, 0.78, '#bd5fe0'); band(0.62, 0.7, '#e3b4f5');
});
const giftPaper = () => tex('paper', 128, (c) => {
  c.fillStyle = '#2f9e48'; c.fillRect(0, 0, 128, 128);
  c.fillStyle = '#278a3d'; for (let i = 0; i < 128; i += 32) c.fillRect(i, 0, 14, 128);
  c.lineCap = 'round';
  for (const [x, y] of [[32, 32], [96, 96]]) for (const [col, w] of [['#8f1420', 15], ['#ea3440', 9]]) {
    c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x - 15, y - 15); c.lineTo(x + 15, y + 15); c.moveTo(x + 15, y - 15); c.lineTo(x - 15, y + 15); c.stroke();
  }
  c.fillStyle = '#ffe48a'; for (const [x, y] of [[96, 32], [32, 96]]) { c.beginPath(); c.arc(x, y, 7, 0, TAU); c.fill(); }
});
const candyBag = () => tex('bag', 256, (c) => {
  c.fillStyle = '#2c46c4'; c.fillRect(0, 0, 256, 256);
  c.fillStyle = '#1f3399'; for (let x = 0; x < 256; x += 12) { c.fillRect(x, 0, 5, 18); c.fillRect(x, 238, 5, 18); }
});

// ---- Models ----
// add(geometry, colour | (x, y, z) => colour | material, position, rotation, { ink, uv })
const NO_INK = { ink: false }, LIQUID = { ink: false, mat: liquid }, alongZ = [Math.PI / 2, 0, 0], flat = alongZ;
const FLASKS = {
  round: [[0, 0], [0.022, 0.001], [0.039, 0.014], [0.044, 0.034], [0.037, 0.056], [0.021, 0.073], [0.0145, 0.088], [0.0135, 0.108]],
  squat: [[0, 0], [0.03, 0.001], [0.047, 0.012], [0.05, 0.028], [0.043, 0.045], [0.024, 0.06], [0.0175, 0.076], [0.0175, 0.098]],
  pear: [[0, 0], [0.024, 0.001], [0.038, 0.012], [0.041, 0.03], [0.034, 0.054], [0.023, 0.078], [0.0155, 0.1], [0.014, 0.122]],
  orb: [[0, 0], [0.024, 0.002], [0.041, 0.015], [0.05, 0.036], [0.05, 0.054], [0.041, 0.075], [0.026, 0.089], [0.0205, 0.096], [0.0205, 0.112]],
  cone: [[0, 0], [0.042, 0.0005], [0.05, 0.005], [0.0475, 0.014], [0.036, 0.04], [0.024, 0.066], [0.0165, 0.082], [0.0155, 0.106]],
};
// A corked glass flask filled up to `level`. Returns how wide the drink's surface is.
function flask(add, shape, level, deep, bright, top) {
  const pts = curve(FLASKS[shape]), [neck, height] = pts[pts.length - 1];
  add(lathe(pts, 32), glass);
  const R = pts.find(([, y]) => y >= level)[0] * 0.92;
  const below = pts.filter(([, y]) => y < level).map(([r, y]) => [r * 0.92, Math.max(0.0025, y)]);
  add(lathe([...below, [R, level]], 32), (x, y) => mix(deep, bright, y / level), null, null, LIQUID);
  add(cyl(R, R, 0.003, 32), top, [0, level, 0], null, LIQUID);
  add(ring(neck + 0.0015, 0.0032), 0xcfe8f2, [0, height, 0], flat);
  add(cyl(neck * 1.02, neck * 0.82, 0.02), (x, y, z) => mix(0xb98350, 0xe0b27c, 0.5 + noise(x * 4, y * 4, z * 4) * 0.5), [0, height + 0.007, 0], [0.05, 0, 0.06]); // cork
  for (let i = 0; i < 2; i++) add(ring(neck + 0.002, 0.0016), 0xc9a063, [0, height - 0.016 - i * 0.003, 0], [Math.PI / 2 + 0.08, 0, 0], NO_INK); // twine
  return R;
}
function hilt(add, { guard, tips, handle, wrap, pommel }) {
  add(box(0.092, 0.013, 0.02, 0.005), guard, [0, 0.043, 0]);
  for (const s of [-1, 1]) add(ball(0.0095), tips, [s * 0.047, 0.045, 0]);
  add(cyl(0.0105, 0.0115, 0.09, 14), handle, [0, -0.004, 0]);
  for (let i = 0; i < 6; i++) add(ring(0.0112, 0.0018, 14), wrap, [0, -0.038 + i * 0.0145, 0], [Math.PI / 2 + 0.25, 0, 0], NO_INK);
  add(ball(0.0155), pommel, [0, -0.054, 0]);
}

const MODELS = {
  'Candy Cane Sword'(add) {
    add(blade([[0.045, 0.0165], [0.17, 0.0175], [0.255, 0.014], [0.3, 0.007], [0.325, 0.0004]], 0.0085), candyStripes(), null, null, { uv: [17, 17] });
    hilt(add, { guard: 0xaeb8c0, tips: 0xd8dfe4, handle: 0x3c4046, wrap: 0x7d868e, pommel: 0xdf2433 });
  },
  'Lollipop Staff'(add) {
    add(cyl(0.0088, 0.0092, 0.28, 14), 0xf7f2e4, [0, 0.04, 0]);
    const candy = ball(0.07, 36).scale(1, 1, 0.26), at = candy.attributes.position, uv = candy.attributes.uv;
    for (let i = 0; i < at.count; i++) uv.setXY(i, 0.5 + at.getX(i) / 0.146, 0.5 + at.getY(i) / 0.146); // the swirl straight onto both faces
    add(candy, lollySwirl(), [0, 0.24, 0]);
    for (const s of [-1, 1]) add(ball(0.013, 10).scale(1.3, 0.8, 0.5), 0xe33a4c, [s * 0.016, 0.169, 0.006], [0, 0, s * 0.45]); // ribbon
    add(ball(0.0065, 8), 0xb81f31, [0, 0.168, 0.009]);
  },
  'Marshmallow Launcher'(add) {
    const y = 0.078;
    add(cyl(0.036, 0.034, 0.2, 24), (x, yy, z) => mix(0x5a3021, 0x7d4930, 0.5 + noise(x * 2, yy * 2, z * 2) * 0.4), [0, y, -0.05], alongZ);
    add(ball(0.034, 20).scale(1, 1, 0.55), 0x4a271b, [0, y, 0.05]);
    for (const z of [0.02, -0.05, -0.11]) add(ring(0.0355, 0.004), 0x2c2f35, [0, y, z]);
    add(ring(0.032, 0.0105, 26), 0xfff8ec, [0, y, -0.152]); // melted marshmallow round the muzzle, dripping
    for (const [a, l] of [[-1.9, 0.026], [-1.35, 0.04], [-0.9, 0.022], [2.6, 0.018]]) add(new THREE.CapsuleGeometry(0.0062, l, 4, 8), 0xfff8ec, [Math.cos(a) * 0.036, y + Math.sin(a) * 0.036 - l * 0.35, -0.147]);
    add(cyl(0.024, 0.024, 0.004, 20), 0x1c0f0a, [0, y, -0.151], alongZ, NO_INK);
    add(cyl(0.021, 0.021, 0.02, 20), 0xffe9ee, [0, y, -0.153], alongZ); // one loaded and ready
    add(cyl(0.009, 0.009, 0.05, 14), 0x2c2f35, [0, y + 0.047, -0.025], alongZ); add(ring(0.009, 0.0022, 14), 0xff9d3a, [0, y + 0.047, -0.051]); // sight
    add(box(0.008, 0.014, 0.012), 0x2c2f35, [0, y + 0.037, -0.025]);
    add(cyl(0.02, 0.02, 0.004, 20), 0x1c0f0a, [-0.0345, y, -0.015], [0, 0, Math.PI / 2], NO_INK); add(ring(0.0195, 0.003, 20), 0x2c2f35, [-0.036, y, -0.015], [0, Math.PI / 2, 0]); // the hatch it is loaded through
    add(box(0.021, 0.085, 0.025, 0.008), 0x2c2f35);
    add(box(0.019, 0.045, 0.021, 0.007), 0x2c2f35, [0, y - 0.05, -0.1], [0.2, 0, 0]);
  },
  'Carrot Staff'(add) {
    add(tube([V(0.006, -0.1, 0), V(0, -0.03, 0), V(0, 0.04, 0), V(0.007, 0.09, 0.003), V(-0.004, 0.14, 0), V(0, 0.19, 0)], 0.0095, 40), (x, y, z) => mix(0x5a3420, 0x90603a, 0.5 + noise(x * 5, y * 1.5, z * 5) * 0.5));
    add(tube([V(0.004, 0.1, 0.002), V(0.022, 0.122, 0.004), V(0.026, 0.142, 0)], 0.004, 10), 0x6d432a); // a side twig
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; add(blade([[0, 0.003], [0.02, 0.0085], [0.042, 0.005], [0.054, 0.0004]], 0.003), i % 2 ? 0x2f9440 : 0x55b94d, [Math.cos(a) * 0.01, 0.186, Math.sin(a) * 0.01], [Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15]); }
    add(cyl(0.0165, 0.0145, 0.014), 0xffd84a, [0, 0.19, 0]);
    add(lathe(curve([[0, 0], [0.018, 0.003], [0.021, 0.014], [0.017, 0.045], [0.01, 0.078], [0.004, 0.1], [0, 0.108]], 26), 18), (x, y) => mix(0xf27412, 0xffa23c, y / 0.1), [0, 0.196, 0]);
    for (const [y, r, a] of [[0.018, 0.0198, 0.2], [0.032, 0.0186, 2.4], [0.045, 0.0165, 4.3], [0.06, 0.0136, 1.1], [0.074, 0.0106, 3.2]]) add(ring(r, 0.0013, 10, 1.9), 0xc7560a, [0, 0.196 + y, 0], [Math.PI / 2, 0, a], NO_INK);
  },
  Gun(add) {
    add(box(0.023, 0.027, 0.15), (x, y) => mix(0x2b2e34, 0x5c636d, (y + 0.013) / 0.027), [0, 0.063, -0.045]);
    add(box(0.02, 0.015, 0.125, 0.003), 0x24262b, [0, 0.044, -0.042]);
    add(cyl(0.0078, 0.0078, 0.014, 16), 0x9aa3ad, [0, 0.064, -0.123], alongZ); add(cyl(0.005, 0.005, 0.003, 12), 0x08090a, [0, 0.064, -0.1305], alongZ, NO_INK);
    for (let i = 0; i < 5; i++) add(box(0.0245, 0.018, 0.0022, 0.001), 0x1a1c20, [0, 0.064, 0.02 - i * 0.0055], null, NO_INK);
    add(box(0.004, 0.007, 0.006, 0.001), 0xff9d3a, [0, 0.079, -0.11]); for (const s of [-1, 1]) add(box(0.005, 0.007, 0.006, 0.001), 0x24262b, [s * 0.006, 0.079, 0.02]);
    add(box(0.021, 0.085, 0.029, 0.006), 0x33363d, [0, 0, 0.004], [-0.12, 0, 0]);
    for (const s of [-1, 1]) add(box(0.004, 0.066, 0.022, 0.0015), 0x7d4a2c, [s * 0.0105, -0.002, 0.004], [-0.12, 0, 0]);
    add(ring(0.0135, 0.0026, 18), 0x24262b, [0, 0.027, -0.027], [0, Math.PI / 2, 0]); add(tube([V(0, 0.038, -0.024), V(0, 0.029, -0.029), V(0, 0.02, -0.026)], 0.0022, 8), 0x9aa3ad);
  },
  'Bag of Candy'(add) {
    const W = 0.12, H = 0.135, N = 20, row = N + 1, pos = [], uvs = [], ix = [];
    for (const s of [1, -1]) for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const u = i / N, v = j / N, edge = i === 0 || i === N, up = Math.sin(v * Math.PI);
      const fat = Math.sqrt(Math.max(0, Math.sin(u * Math.PI))) * (v < 0.5 ? Math.sqrt(Math.max(0, up)) : 0.62 + 0.38 * up);
      pos.push((u - 0.5) * W * (1 - 0.07 * up) + (edge && j % 2 ? (u - 0.5) * 0.008 : 0),
        (v - 0.5) * H + (j === N ? (i % 2 ? 0.006 : 0) - (s > 0 ? 0.016 * Math.sin(u * Math.PI) : 0) : 0), // torn open, lower in front
        edge || j === 0 ? 0 : s * 0.03 * fat);
      uvs.push(u, v);
    }
    for (const o of [0, row * row]) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = o + j * row + i, b = a + 1, c = a + row, d = c + 1;
      ix.push(...(o ? [a, d, b, a, c, d] : [a, b, d, a, d, c]));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(ix); g.computeVertexNormals();
    add(g, candyBag());
    const colors = [0xef3340, 0x3fb950, 0xffc531, 0xff7ab8, 0xfff6ea];
    [[-0.036, 0.061, 0, 1], [-0.017, 0.066, 0.005], [0.002, 0.064, -0.002, 1], [0.02, 0.06, 0.005], [0.037, 0.057, 0, 1], [-0.007, 0.079, 0, 1], [0.013, 0.076, 0.001], [-0.026, 0.075, -0.003]].forEach(([x, y, z, wrapped], i) => {
      const col = colors[i % colors.length], a = i * 1.3;
      add(ball(0.0105, 10), col, [x, y, z]);
      if (wrapped) for (const s of [-1, 1]) add(cone(0.0085, 0.013), col, [x + Math.cos(a) * 0.0145 * s, y + Math.sin(a) * 0.0145 * s, z], [0, 0, a + s * Math.PI / 2]);
    });
  },
  'Wrapping Paper Tube'(add) {
    add(cyl(0.0148, 0.0148, 0.335, 24), giftPaper(), [0, 0.105, 0], null, { uv: [2, 7] });
    for (const y of [-0.066, 0.276]) { add(cyl(0.0112, 0.0112, 0.014, 20), 0xa9784d, [0, y, 0]); add(cyl(0.0082, 0.0082, 0.0146, 16), 0x3d2617, [0, y, 0], null, NO_INK); }
    add(new THREE.CylinderGeometry(0.0215, 0.0215, 0.2, 14, 1, true, 0.2, 1.5), giftPaper(), [-0.003, 0.155, -0.004], null, { uv: [1, 4], ink: false }); // the loose end curling away
    add(ring(0.0156, 0.0028, 20), 0xffc93c, [0, 0.055, 0], flat); // a gold bow
    for (const s of [-1, 1]) add(ring(0.008, 0.0028, 14), 0xffc93c, [s * 0.0085, 0.061, 0.018]);
    add(ball(0.0046, 8), 0xe09a12, [0, 0.057, 0.019]);
  },
  'Ice Blade'(add) {
    add(blade([[0.045, 0.0125, 0], [0.115, 0.0165, -0.003], [0.192, 0.0185, -0.009], [0.256, 0.015, -0.005], [0.327, 0.011, 0.003], [0.378, 0.006, 0.006], [0.41, 0.0004, 0.009]], 0.0085),
      (x, y) => mix(0x4fb4e4, 0xe8fbff, (y - 0.03) / 0.35 + (x > 0 ? 0.22 : -0.05)));
    for (const [x, y, r, l] of [[0.008, 0.096, -0.75, 0.032], [-0.014, 0.167, 0.7, 0.03], [0.005, 0.243, -0.65, 0.026]]) add(blade([[0, 0.006], [l * 0.6, 0.0042], [l, 0.0003]], 0.004), 0xc9f3ff, [x, y, 0], [0, 0, r]); // frost spurs
    hilt(add, { guard: 0x6cc6ee, tips: 0xd6f6ff, handle: 0xb9c1c8, wrap: 0x7f8b95, pommel: 0x8fdcf8 });
    for (const [x, l] of [[-0.034, 0.022], [-0.018, 0.013], [0.022, 0.017], [0.037, 0.024]]) add(cone(0.0042, l), 0xd6f6ff, [x, 0.038 - l / 2, 0.003], [Math.PI, 0, 0]);
  },
  'Slowing Snowball'(add) {
    const geo = mergeVertices(new THREE.IcosahedronGeometry(0.05, 4).deleteAttribute('uv').deleteAttribute('normal')), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 1 + noise(p.getX(i), p.getY(i), p.getZ(i)) * 0.035; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
    geo.computeVertexNormals();
    add(geo, (x, y, z) => mix(0xb5d6ee, 0xffffff, 0.72 + y * 9 + noise(x * 1.3, y * 1.3, z * 1.3) * 0.18));
    for (let i = 0; i < 9; i++) { // chips of ice packed into it
      const a = i * 2.4, h = -0.75 + i * 0.18, r = Math.sqrt(1 - h * h);
      add(new THREE.OctahedronGeometry(0.0085 + (i % 3) * 0.002), i % 2 ? 0x8fdcf8 : 0xd6f6ff, [Math.cos(a) * r * 0.05, h * 0.05, Math.sin(a) * r * 0.05], [a, i, a * 2]);
    }
  },
  'Ice Sniper'(add) {
    const y = 0.058, trim = 0x3f86ad, frost = (x, yy) => mix(0x4aa9d8, 0xbdeeff, 0.5 + yy * 22);
    add(cyl(0.0068, 0.009, 0.21, 14), 0xb4ebfd, [0, y, -0.185], [-Math.PI / 2, 0, 0]);
    add(cyl(0.0115, 0.0115, 0.028, 14), trim, [0, y, -0.292], alongZ); add(cyl(0.005, 0.005, 0.03, 10), 0x0b1a24, [0, y, -0.293], alongZ, NO_INK);
    add(box(0.021, 0.034, 0.13, 0.006), frost, [0, y - 0.004, -0.035]);
    add(box(0.002, 0.018, 0.03), 0x0b1a24, [-0.0104, y - 0.002, -0.035], null, NO_INK); // the port its ice spikes go in
    add(box(0.02, 0.021, 0.075, 0.006), trim, [0, y - 0.004, -0.125]);
    add(box(0.018, 0.026, 0.07, 0.006), frost, [0, y - 0.009, 0.058], [0.18, 0, 0]); add(box(0.02, 0.05, 0.022, 0.006), trim, [0, y - 0.021, 0.094], [0.1, 0, 0]);
    add(box(0.02, 0.082, 0.025, 0.007), trim, [0, 0, 0.003], [-0.15, 0, 0]);
    add(box(0.013, 0.045, 0.024), 0x7fd0f2, [0, y - 0.037, -0.062], [0.18, 0, 0]);
    add(ring(0.0115, 0.0024, 16), trim, [0, 0.028, -0.025], [0, Math.PI / 2, 0]);
    add(cyl(0.0095, 0.0095, 0.085, 16), 0x2f6585, [0, y + 0.034, -0.03], alongZ); // scope
    for (const z of [-0.076, 0.016]) add(cyl(0.0135, 0.0125, 0.018, 16), 0x2f6585, [0, y + 0.034, z], alongZ);
    for (const z of [-0.0858, 0.0258]) add(cyl(0.0105, 0.0105, 0.0015, 16), 0xeafcff, [0, y + 0.034, z], alongZ, NO_INK);
    for (const z of [-0.055, -0.008]) add(box(0.009, 0.014, 0.01, 0.002), trim, [0, y + 0.02, z]);
    for (const [z, l] of [[-0.11, 0.02], [-0.135, 0.032], [-0.155, 0.016], [-0.2, 0.024], [-0.235, 0.014]]) add(cone(0.0046, l), 0xe2faff, [0, y - (z > -0.16 ? 0.013 : 0.006) - l / 2, z], [Math.PI, 0, 0]); // icicles
  },
  // Boxes of ammo, found in presents.
  Bullets(add) {
    add(box(0.12, 0.06, 0.075, 0.005), (x, y, z) => mix(0x3f5a35, 0x5d7f4b, 0.5 + y * 9 + noise(x, y, z) * 0.15));
    add(box(0.124, 0.014, 0.079, 0.003), 0xf0c040, [0, -0.006, 0]); add(box(0.106, 0.003, 0.061, 0.001), 0x1a1c18, [0, 0.0305, 0], null, NO_INK);
    for (let i = 0; i < 15; i++) {
      const x = -0.04 + (i % 5) * 0.02 + Math.sin(i * 7) * 0.0012, z = -0.019 + Math.floor(i / 5) * 0.019, h = 0.037 + Math.sin(i * 5) * 0.002;
      add(cyl(0.0072, 0.0072, 0.022, 12), 0xd9a035, [x, h, z]); add(ball(0.0064, 10).scale(1, 1.7, 1), 0xb5603a, [x, h + 0.011, z], null, NO_INK);
    }
  },
  Marshmallows(add) {
    add(lathe([[0, -0.045], [0.042, -0.045], [0.046, -0.04], [0.053, 0.03], [0.049, 0.031], [0.045, 0.02], [0, 0.02]]), (x, y, z) => mix(0xfff6ee, 0xf07a9c, Math.floor((Math.atan2(z, x) / TAU + 1) * 10 + 0.01) % 2)); // a striped paper tub
    add(ring(0.052, 0.0032, 26), 0xd9486f, [0, 0.03, 0], [Math.PI / 2, 0, 0]);
    for (const [x, y, z, a, b] of [[0, 0.036, 0, 0.3, 0], [0.027, 0.034, 0.009, 1.2, 0.4], [-0.025, 0.035, 0.012, 0.2, 1.1], [0.007, 0.034, -0.028, 0.9, 0.7], [-0.004, 0.036, 0.03, 1.4, 0.2], [0.005, 0.055, 0.007, 0.5, 0.9]]) {
      add(lathe(curve([[0, -0.012], [0.011, -0.0125], [0.0145, -0.008], [0.0148, 0.006], [0.0115, 0.012], [0, 0.0122]], 14), 16), 0xfff8ec, [x, y, z], [a, 0, b]);
    }
  },
  'Ice Spikes'(add) {
    for (const [x, z, l, a, b] of [[0, 0, 0.17, 0, 0], [0.017, 0.005, 0.145, 0.03, -0.09], [-0.017, 0.004, 0.15, 0.02, 0.1], [0.006, -0.016, 0.135, -0.1, -0.03], [-0.004, 0.018, 0.14, 0.11, 0.02]]) {
      add(new THREE.ConeGeometry(0.0115, l, 6, 4), (px, y) => mix(0x55b6e6, 0xe0f8ff, 0.4 + y * 4.5), [x, l / 2 - 0.07, z], [a, 0, b]);
    }
    add(ring(0.0275, 0.004, 20), 0xc8202a, [0, -0.03, 0.001], [Math.PI / 2, 0, 0]); add(ring(0.027, 0.0035, 20), 0xc8202a, [0, -0.023, 0.001], [Math.PI / 2 + 0.08, 0, 0]);
    for (const s of [-1, 1]) add(ball(0.009, 10).scale(1.4, 0.8, 0.5), 0xe33a4c, [s * 0.012, -0.026, 0.031], [0, 0, s * 0.5]);
  },
  'Chocolate Chip'(add) { // a baking chip: round flat-bottomed drop, pulled up into a little tip that leans over
    const chip = lathe(curve([[0, -0.03], [0.034, -0.03], [0.045, -0.022], [0.046, -0.01], [0.036, 0.008], [0.02, 0.024], [0.009, 0.038], [0.004, 0.047], [0, 0.05]], 34), 30), at = chip.attributes.position;
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i), y = at.getY(i), z = at.getZ(i), up = Math.max(0, (y + 0.005) / 0.055);
      const k = 1 + 0.035 * Math.sin(Math.atan2(z, x) * 3 + y * 60); // a soft swirl from being squeezed out
      at.setXYZ(i, x * k + up * up * 0.011, y, z * k);
    }
    chip.computeVertexNormals();
    add(chip, (x, y, z) => mix(0x55260f, 0x8a4a22, 0.35 + y * 9 + noise(x, y, z) * 0.06), undefined, undefined, { mat: chocolate });
    add(ball(0.007, 10).scale(0.7, 1.5, 0.5), 0xc08050, [-0.017, 0.013, 0.025], [-0.65, -0.55, 0.3], { ink: false, mat: chocolate }); // shine
  },
  'Flail Handle'(add) {
    add(cyl(0.0112, 0.0122, 0.115, 14), 0x565b63, [0, -0.01, 0]);
    for (let i = 0; i < 5; i++) add(ring(0.0118, 0.0018, 14), 0x34373d, [0, -0.04 + i * 0.014, 0], [Math.PI / 2 + 0.2, 0, 0], NO_INK);
    for (const y of [-0.066, 0.046]) add(cyl(0.0155, 0.0155, 0.011), 0xa5adb6, [0, y, 0]);
  },
  'Ball and Chain'(add) {
    this['Flail Handle'](add);
    const path = new THREE.CatmullRomCurve3([V(0, 0.058, 0), V(-0.004, 0.115, 0), V(-0.035, 0.17, -0.01), V(-0.085, 0.18, -0.02), V(-0.118, 0.15, -0.025)]), n = 14;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), path.getTangentAt(t));
      const e = new THREE.Euler().setFromQuaternion(q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), i % 2 ? Math.PI / 2 : 0)));
      add(ring(0.0082, 0.0028, 14).scale(0.8, 1.35, 1), i % 2 ? 0x8d959e : 0xb4bcc4, path.getPointAt(t).toArray(), [e.x, e.y, e.z]);
    }
    this['Flail Ball'](add, [-0.125, 0.105, -0.026]);
    add(cyl(0.008, 0.011, 0.01), 0x8d959e, [-0.122, 0.146, -0.0255], [0, 0, 0.1]);
  },
  'Flail Ball'(add, C = [0, 0, 0]) {
    const R = 0.039;
    add(ball(R, 24), (x, y) => mix(0xa3121f, 0xf04650, 0.5 + y * 13), C);
    for (const s of [1, -1]) add(tube(Array.from({ length: 26 }, (_, i) => { const a = i * 0.5, f = 0.06 + i * 0.05; return V(Math.sin(f) * Math.cos(a) * R * s, Math.sin(f) * Math.sin(a) * R, Math.cos(f) * R * s); }), 0.003, 100), 0xfff3ea, C, null, NO_INK); // peppermint swirl
  },
  'Hot Cocoa Potion'(add) {
    const R = flask(add, 'round', 0.05, 0x2a1105, 0x5a2a12, 0x7a4426);
    for (const [a, r, t] of [[0.4, 0.4, 0.4], [2.3, 0.55, -0.5], [4.2, 0.5, 0.2], [5.4, 0.65, 0.7], [3.2, 0.05, 0.1]]) add(cyl(0.0072, 0.0072, 0.0095, 12), 0xfff6ec, [Math.cos(a) * R * r, 0.053, Math.sin(a) * R * r], [t, a, t * 0.6], NO_INK); // little marshmallows
  },
  'Eggnog Potion'(add) {
    const R = flask(add, 'squat', 0.042, 0xffa800, 0xffdc28, 0xfff07a);
    // A whole layer of foam on top: a soft lumpy dome right across the glass, dusted with nutmeg.
    const F = R * 0.96, FY = 0.0425, FS = 0.16, top = (r) => FY + FS * Math.sqrt(Math.max(0, F * F - r * r));
    add(ball(F, 20).scale(1, FS, 1), 0xfffbe8, [0, FY, 0], null, NO_INK);
    for (let i = 0; i < 9; i++) { // gentle lumps so it reads as froth, not a lid
      const a = i * 2.4, r = F * 0.75 * Math.sqrt((i + 0.5) / 9);
      add(ball(F * 0.32, 10).scale(1, 0.28, 1), 0xfff6dc, [Math.cos(a) * r, top(r) - F * 0.04, Math.sin(a) * r], null, NO_INK);
    }
    for (let i = 0; i < 11; i++) { const a = i * 2.4 + 1, r = F * 0.8 * Math.sqrt(i / 11); add(ball(0.0014, 6), 0x7a4a1f, [Math.cos(a) * r, top(r) + 0.0012, Math.sin(a) * r], null, NO_INK); } // nutmeg
  },
  'Carrot Juice Potion'(add) {
    const R = flask(add, 'pear', 0.062, 0xff4d00, 0xff8f00, 0xffb52e);
    for (const [a, y, r] of [[1.2, 0.02, 0.0375], [2.1, 0.043, 0.0345], [0.5, 0.048, 0.033], [4.3, 0.03, 0.0378], [5.6, 0.018, 0.037], [3.4, 0.05, 0.032]]) add(blade([[-0.007, 0.0004], [0, 0.0045], [0.007, 0.0004]], 0.0015), 0x2c8a3c, [Math.cos(a) * r, y, Math.sin(a) * r], [0, -a + Math.PI / 2, a * 2], NO_INK); // bits of carrot top
    add(cyl(0.009, 0.009, 0.004, 14), 0xff7d14, [R * 0.3, 0.065, 0], [0.35, 0, 0.3], NO_INK);
  },
  'Big Pot Shield Potion'(add) {
    const R = flask(add, 'orb', 0.07, 0x0030ff, 0x0c9cff, 0x58d8ff);
    for (let i = 0; i < 12; i++) { const a = i * 2.4, y = 0.02 + (i * 7 % 12) / 12 * 0.045, r = 0.92 * Math.sqrt(0.05 ** 2 - (y - 0.045) ** 2); add(ball(0.0018 + (i % 3) * 0.0011, 8), 0xb8ecff, [Math.cos(a) * r, y, Math.sin(a) * r], null, NO_INK); } // bubbles
    for (const [a, r, s] of [[0.5, 0.5, 0.0065], [2.7, 0.4, 0.005], [4.4, 0.6, 0.0055]]) add(ball(s, 10), 0xd6f5ff, [Math.cos(a) * R * r, 0.072, Math.sin(a) * R * r], null, NO_INK);
  },
  'Pure Red 40 Potion'(add) {
    flask(add, 'cone', 0.052, 0xd0000c, 0xff0f1c, 0xff4a4a);
    for (let i = 0; i < 12; i++) { const a = i * 2.4, y = 0.008 + (i * 7 % 12) / 12 * 0.038, r = 0.0445 - y * 0.42; add(ball(0.0022 + (i % 3) * 0.0011, 8), 0xff9a94, [Math.cos(a) * r, y, Math.sin(a) * r], null, NO_INK); } // fizz
    for (const [x, z, s] of [[0.007, 0.005, 0.0065], [-0.011, 0.002, 0.005], [0.001, -0.011, 0.0055]]) add(ball(s, 10), 0xff8a86, [x, 0.054, z], null, NO_INK);
  },
};

// carried: held in the open hand, this big (the rest are gripped in the weapon fist). turn: points a gun where the
// player looks. show: how it leans on the ground and in its picture. size: its longest side on the ground.
const GUN = [0.3, -0.2, 0], SIDE = [0.12, Math.PI / 2 - 0.35, 0];
const KIND = {
  Bullets: { show: [0.35, -0.5, 0], size: 0.55 },
  Marshmallows: { show: [0.2, 0, 0.06], size: 0.5 },
  'Ice Spikes': { show: [0.1, 0, -0.3], size: 0.7 },
  Gun: { turn: GUN, show: SIDE, size: 0.62 },
  'Marshmallow Launcher': { turn: GUN, show: SIDE, size: 0.7 },
  'Ice Sniper': { turn: GUN, show: SIDE, size: 1 },
  'Bag of Candy': { carried: 0.15, show: [0, 0.2, 0.08], size: 0.58 },
  'Slowing Snowball': { carried: 0.1, show: [0, 0, 0], size: 0.4 },
  'Chocolate Chip': { carried: 0.115, show: [0.2, 0, 0.1], size: 0.5 },
  'Ball and Chain': { show: [0, 0.25, 0], size: 0.7 },
};
const POTION = { carried: 0.145, show: [0.14, 0, 0.1], size: 0.45 }, LONG = { show: [0, 0.25, -0.62], size: 0.8 };
const kindOf = (name) => KIND[name] ?? (name.endsWith('Potion') ? POTION : LONG);

const built = new Map();
function buildModel(name) {
  if (built.has(name)) return built.get(name);
  const plain = [], edges = [], byMat = new Map(), g = new THREE.Group(), c = new THREE.Color();
  MODELS[name]((raw, look, p, r, { ink = true, uv, mat } = {}) => {
    const geo = raw.index ? raw.toNonIndexed() : raw, pos = geo.attributes.position;
    if (look.isMaterial) {
      const a = geo.attributes.uv;
      if (uv) for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * uv[0], a.getY(i) * uv[1]);
    } else {
      const colors = new Float32Array(pos.count * 3), varies = typeof look === 'function';
      if (!varies) c.set(look);
      for (let i = 0; i < pos.count; i++) (varies ? look(pos.getX(i), pos.getY(i), pos.getZ(i)) : c).toArray(colors, i * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3)); geo.deleteAttribute('uv');
    }
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(r || [0, 0, 0])));
    geo.applyMatrix4(new THREE.Matrix4().compose(V(...(p || [0, 0, 0])), turn, V(1, 1, 1)));
    if (ink && look !== glass) { // a slightly uneven shell pushed out along smoothed normals, so corners stay closed
      let shell = new THREE.BufferGeometry(); shell.setAttribute('position', geo.attributes.position.clone());
      shell = mergeVertices(shell, 1e-5); shell.computeVertexNormals();
      const s = shell.attributes.position, n = shell.attributes.normal;
      for (let i = 0; i < s.count; i++) {
        const k = INK * (1 + 0.25 * noise(s.getX(i), s.getY(i), s.getZ(i)));
        s.setXYZ(i, s.getX(i) + n.getX(i) * k, s.getY(i) + n.getY(i) * k, s.getZ(i) + n.getZ(i) * k);
      }
      edges.push(shell);
    }
    const own = look.isMaterial ? look : mat;
    if (own) byMat.set(own, [...(byMat.get(own) || []), geo]); else plain.push(geo);
  });
  for (const [material, list] of [[solid, plain], [inkMat, edges], ...byMat]) {
    if (!list.length) continue;
    const mesh = new THREE.Mesh(mergeGeometries(list), material);
    mesh.userData.noInk = mesh.userData.outline = true; g.add(mesh);
  }
  built.set(name, g);
  return g;
}

export const hasWeaponModel = (id) => id.startsWith('b:') && Object.hasOwn(MODELS, id.slice(2));
// How high its middle floats above the ground.
export const weaponLift = (id) => Math.max(0.5, kindOf(id.slice(2)).size / 2 + 0.12);
// Standing by itself, centred, with `size` its longest side.
export function weaponDisplay(name, size = kindOf(name).size) {
  const g = new THREE.Group(), m = buildModel(name).clone();
  m.rotation.set(...kindOf(name).show); m.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(m, true), d = bounds.getSize(V(0, 0, 0));
  m.position.sub(bounds.getCenter(V(0, 0, 0)));
  g.add(m); g.scale.setScalar(size / Math.max(d.x, d.y, d.z));
  return g;
}
// Potions stand upright in a hand of their own (hand.js), fingers round the glass.
const SHAPE = { 'Hot Cocoa Potion': 'round', 'Eggnog Potion': 'squat', 'Carrot Juice Potion': 'pear', 'Big Pot Shield Potion': 'orb', 'Pure Red 40 Potion': 'cone' };
export const isFlask = (name) => Object.hasOwn(SHAPE, name);
export function flaskRadius(name) { // how wide its glass is at a height
  const pts = curve(FLASKS[SHAPE[name]], 60);
  return (y) => { const i = pts.findIndex((p) => p[1] >= y); if (i < 1) return pts[i < 0 ? pts.length - 1 : 0][0]; const [r0, y0] = pts[i - 1], [r1, y1] = pts[i]; return r0 + (r1 - r0) * (y - y0) / (y1 - y0 || 1); };
}
let flail = null;
export function setFlailOut(out) { if (flail) { flail.whole.visible = !out; flail.handle.visible = out; } }
export const flailTip = (v) => (flail ? flail.handle.localToWorld(v.set(0, 0.058, 0)) : v.set(0.15, -0.1, -0.4)); // as the hand's camera sees it
export function flailBall(radius) { const g = new THREE.Group(), m = buildModel('Flail Ball').clone(); m.scale.setScalar(radius / 0.039); g.add(m); return g; }
export const isGripped = (name) => !kindOf(name).carried;
export function weaponInHand(name) {
  const k = kindOf(name);
  if (isFlask(name)) return buildModel(name).clone();
  if (k.carried) return weaponDisplay(name, k.carried);
  if (name === 'Ball and Chain') { // while the ball is thrown (flail.js), only its handle is in the hand
    const g = new THREE.Group(); flail = { whole: buildModel(name).clone(), handle: buildModel('Flail Handle').clone() };
    g.add(flail.whole, flail.handle); setFlailOut(false); return g;
  }
  const m = buildModel(name).clone(); if (k.turn) m.rotation.set(...k.turn);
  return m;
}
