import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Sewing kit for clothes.js: curved sheets, tapered tubes and fabrics, sewn together into one mesh per fabric
// (colours are per vertex) plus one ink outline.

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const TAU = Math.PI * 2;

// A value following evenly spaced keys as t goes 0..1.
export const keys = (a) => (t) => { const f = Math.max(0, Math.min(1, t)) * (a.length - 1), i = Math.min(a.length - 2, Math.floor(f)); return a[i] + (a[i + 1] - a[i]) * (f - i); };
// A smooth [radius, height] profile from a few points.
export const profile = (pts) => {
  const c = new THREE.CatmullRomCurve3(pts.map(([r, y]) => V(r, y, 0))).getPoints(96), r = keys(c.map((p) => p.x)), y = keys(c.map((p) => p.y));
  return (t) => [r(t), y(t)];
};

function finishGeo(pos, uv, index, uvOf) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index); g.computeVertexNormals();
  g.userData.uvOf = uvOf;
  return g;
}
// A surface from fn(u, v) -> [x, y, z]. Its outside faces (direction of u) x (direction of v).
export function sheet(nU, nV, fn, [ru, rv] = [1, 1]) {
  const pos = [], uv = [], index = [], w = nU + 1;
  for (let i = 0; i <= nV; i++) for (let j = 0; j <= nU; j++) { const u = j / nU, v = i / nV; pos.push(...fn(u, v)); uv.push(u * ru, v * rv); }
  for (let i = 0; i < nV; i++) for (let j = 0; j < nU; j++) { const a = i * w + j; index.push(a, a + 1, a + w + 1, a, a + w + 1, a + w); }
  return finishGeo(pos, uv, index, (k) => [(k % w) / nU, Math.floor(k / w) / nV]);
}
// Spun round the y axis, starting at the front (+z). prof(v) -> [r, y], going up.
export const spun = (nU, nV, prof, uv) => sheet(nU, nV, (u, v) => { const [r, y] = prof(v), a = u * TAU; return [r * Math.sin(a), y, r * Math.cos(a)]; }, uv);

// A closed, tapered tube along a path; `side` is the direction of its width (rw), rn its thickness.
export function tube(path, rw, rn = rw, { side = V(1, 0, 0), n = 14, m = 10, uv = [2, 4] } = {}) {
  const curve = new THREE.CatmullRomCurve3(path), pos = [], uvs = [], index = [], w = m + 1;
  const fw = typeof rw === 'function' ? rw : () => rw, fn = typeof rn === 'function' ? rn : () => rn;
  const T = V(0, 0, 0), W = V(0, 0, 0), N = V(0, 0, 0);
  for (let i = 0; i <= n; i++) {
    const t = i / n, c = curve.getPoint(t); curve.getTangent(t, T);
    W.copy(side).addScaledVector(T, -side.dot(T));
    if (W.lengthSq() < 1e-4) W.set(0, 1, 0).addScaledVector(T, -T.y);
    W.normalize(); N.crossVectors(T, W);
    for (let j = 0; j <= m; j++) {
      const a = (j / m) * TAU, x = Math.cos(a) * fw(t), z = Math.sin(a) * fn(t);
      pos.push(c.x + W.x * x + N.x * z, c.y + W.y * x + N.y * z, c.z + W.z * x + N.z * z); uvs.push(j / m * uv[0], t * uv[1]);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * w + j; index.push(a, a + 1, a + w + 1, a, a + w + 1, a + w); }
  const count = w * (n + 1), p0 = curve.getPoint(0), p1 = curve.getPoint(1);
  pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z); uvs.push(0, 0, 0, uv[1]);
  for (let j = 0; j < m; j++) { index.push(count, j + 1, j); index.push(count + 1, n * w + j, n * w + j + 1); }
  return finishGeo(pos, uvs, index, (k) => (k >= count ? [0, k - count] : [(k % w) / m, Math.floor(k / w) / n]));
}
export const ball = (x, y, z, rx, ry = rx, rz = rx, d = 10) => new THREE.SphereGeometry(1, d, Math.max(4, Math.round(d * 0.7))).scale(rx, ry, rz).translate(x, y, z);
export const ring = (R, r, y, tall = 1, seg = 32) => new THREE.TorusGeometry(R, r, 8, seg).rotateX(Math.PI / 2).scale(1, tall, 1).translate(0, y, 0);
// A thin cord through points. Its frame follows the path, so it can loop any way round.
export const rope = (pts, r, n = pts.length * 2, m = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, m);

// One piece of cloth. color: a hex, or fn(u, v) -> hex (sheets and tubes only).
export const piece = (geo, color, fabric = 'plain', ink = true) => ({ geo, color, fabric, ink });
export const moved = (parts, m) => { for (const p of parts) p.geo.applyMatrix4(m); return parts; };
// A fluffy pompom: a ball of little tufts.
export function pom(x, y, z, r, color) {
  const out = [piece(ball(x, y, z, r * 0.85), color, 'knit', false)];
  for (let i = 0; i < 26; i++) {
    const h = 1 - 2 * (i + 0.5) / 26, a = i * 2.39996, q = Math.sqrt(1 - h * h), k = r * (0.72 + (i % 3) * 0.06);
    out.push(piece(ball(x + Math.cos(a) * q * k, y + h * k, z + Math.sin(a) * q * k, r * 0.36, r * 0.36, r * 0.36, 6), color, 'knit'));
  }
  return out;
}

// ---- Fabrics: pale patterns, tinted by each piece's own colour ----
function tex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
const stitches = (g, w, h, cw, ch, style) => {
  g.strokeStyle = style; g.lineWidth = cw * 0.16; g.lineCap = 'round';
  for (let x = 0; x < w; x += cw) for (let y = 0; y < h; y += ch) { g.beginPath(); g.moveTo(x + cw * 0.1, y); g.lineTo(x + cw / 2, y + ch * 0.75); g.lineTo(x + cw * 0.9, y); g.stroke(); }
};
const base = (g, c) => { g.fillStyle = c; g.fillRect(0, 0, 64, 64); };
const FABRICS = {
  plain: [(g) => { base(g, '#f4f4f4'); for (let i = 0; i < 260; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.6)'; g.fillRect((i * 37) % 64, (i * 23 + (i >> 3)) % 64, 3, 1); } }, 64, 64, { roughness: 0.9 }],
  knit: [(g) => { base(g, '#f2f2f2'); stitches(g, 64, 64, 16, 16, 'rgba(0,0,0,.28)'); }, 64, 64, { roughness: 1 }],
  puffy: [(g) => base(g, '#f6f6f6'), 64, 64, { roughness: 0.42 }],
  leather: [(g) => { base(g, '#eeeeee'); g.strokeStyle = 'rgba(0,0,0,.22)'; for (let i = 0; i < 120; i++) { g.beginPath(); g.arc((i * 41) % 64, (i * 29) % 64, 2 + (i % 3), i, i + 2); g.stroke(); } }, 64, 64, { roughness: 0.34 }],
  gold: [(g) => { base(g, '#ffffff'); g.fillStyle = 'rgba(225,200,140,.6)'; for (let i = 0; i < 30; i++) g.fillRect((i * 41) % 64, (i * 23) % 64, 2, 2); }, 64, 64, { roughness: 0.26, metalness: 0.35, emissive: 0x4a3000 }],
  quilt: [(g) => {
    base(g, '#fafafa');
    const cross = () => { g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64); g.stroke(); };
    g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 4; cross();
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.5; g.setLineDash([4, 4]); cross();
  }, 64, 64, { roughness: 0.95 }],
  // The Christmas sweater's whole pattern, once round the body.
  sweater: [(g, w, h) => {
    g.fillStyle = '#c8262c'; g.fillRect(0, 0, w, h);
    const zig = (y, color) => { g.strokeStyle = color; g.lineWidth = 7; g.beginPath(); for (let x = 0; x <= w; x += 16) g.lineTo(x, y + ((x / 16) % 2 ? 8 : -8)); g.stroke(); };
    zig(60, '#fff4e4'); zig(206, '#fff4e4'); zig(224, '#2f8a3c');
    for (let i = 0; i < w / 64; i++) { // a band of trees and snowflakes
      const x = 32 + i * 64, y = 168;
      if (i % 2) {
        g.strokeStyle = '#fff4e4'; g.lineWidth = 5;
        for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; g.beginPath(); g.moveTo(x - Math.cos(a) * 19, y - Math.sin(a) * 19); g.lineTo(x + Math.cos(a) * 19, y + Math.sin(a) * 19); g.stroke(); }
      } else {
        g.fillStyle = '#2f8a3c'; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(x, y - 26 + k * 11); g.lineTo(x - 11 - k * 4, y - 6 + k * 11); g.lineTo(x + 11 + k * 4, y - 6 + k * 11); g.fill(); }
        g.fillStyle = '#ffd23e'; g.fillRect(x - 4, y - 31, 8, 8);
      }
    }
    g.strokeStyle = '#2f8a3c'; g.lineWidth = 9; // swags of garland with lights
    for (let x = 0; x < w; x += 128) { g.beginPath(); g.moveTo(x, 84); g.quadraticCurveTo(x + 64, 142, x + 128, 84); g.stroke(); }
    for (let i = 0; i < w / 32; i++) { const f = (i % 4) / 4 + 0.125; g.fillStyle = ['#ffd23e', '#57b7ff', '#fff4e4'][i % 3]; g.beginPath(); g.arc(i * 32 + 16, 86 + 4 * f * (1 - f) * 29, 6, 0, TAU); g.fill(); }
    stitches(g, w, h, 8, 8, 'rgba(50,0,0,.2)');
  }, 768, 256, { roughness: 1 }],
};
const mats = new Map();
const fabric = (k) => {
  if (!mats.has(k)) { const [draw, w, h, opts] = FABRICS[k]; mats.set(k, new THREE.MeshStandardMaterial({ map: tex(w, h, draw), vertexColors: true, side: THREE.DoubleSide, ...opts })); }
  return mats.get(k);
};
const INK = new THREE.MeshBasicMaterial({ color: 0x15161a, side: THREE.BackSide });

// Sews the pieces together: a slight hand-made wobble, smooth normals, and an outline `ink` thick.
export function sew(parts, ink, wobble = 0.006) {
  const cloth = new Map(), lines = [], col = new THREE.Color();
  for (const p of parts) {
    const g = p.geo, pos = g.attributes.position, nor = g.attributes.normal, n = pos.count;
    const sums = new Map(), sumOf = new Array(n);
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), k = (Math.round(x * 5e3) + 5e4) * 1e10 + (Math.round(y * 5e3) + 5e4) * 1e5 + Math.round(z * 5e3) + 5e4;
      let s = sums.get(k); if (!s) sums.set(k, s = [0, 0, 0]);
      s[0] += nor.getX(i); s[1] += nor.getY(i); s[2] += nor.getZ(i); sumOf[i] = s;
      pos.setXYZ(i, x + wobble * Math.sin(y * 9 + z * 4 + 1), y + wobble * 0.7 * Math.sin(x * 8 + 3), z + wobble * Math.sin(x * 7 + y * 5 + 2));
    }
    const colors = new Float32Array(n * 3), uvOf = g.userData.uvOf, mixed = typeof p.color === 'function';
    if (!mixed) col.set(p.color);
    for (let i = 0; i < n; i++) {
      const s = sumOf[i], l = Math.sqrt(s[0] * s[0] + s[1] * s[1] + s[2] * s[2]) || 1; nor.setXYZ(i, s[0] / l, s[1] / l, s[2] / l);
      if (mixed) col.set(p.color(...uvOf(i)));
      col.toArray(colors, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3)); g.userData = {};
    if (p.ink) {
      const o = new THREE.BufferGeometry(), q = new Float32Array(pos.array);
      for (let i = 0; i < q.length; i++) q[i] += nor.array[i] * ink;
      o.setAttribute('position', new THREE.BufferAttribute(q, 3)); o.setIndex(g.index.clone()); lines.push(o);
    }
    if (!cloth.has(p.fabric)) cloth.set(p.fabric, []);
    cloth.get(p.fabric).push(g);
  }
  const out = new THREE.Group();
  for (const [k, list] of cloth) out.add(new THREE.Mesh(mergeGeometries(list), fabric(k)));
  if (lines.length) out.add(new THREE.Mesh(mergeGeometries(lines), INK));
  out.traverse((o) => { o.userData.noInk = true; });
  return out;
}
