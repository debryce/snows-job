import * as THREE from 'three';

// The makeshift bed on the igloo floor: a criss-crossed pile of sticks, a lumpy pillow and a patchwork blanket.
// Igloo space: it lies along x with the pillow at the -x end.
export const BED = { x: 1.1, z: -3.2, hx: 1.1, hz: 0.58 };

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const blanketTex = () => canvasTex(512, 384, (g) => {
  const cols = ['#a8323a', '#2f5d7c', '#d9a441', '#3f6b4c', '#e6d8bd', '#7b3f61'], S = 64;
  for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) {
    const X = x * S, Y = y * S;
    g.fillStyle = cols[(x * 2 + y * 3 + (x * y) % 2) % cols.length]; g.fillRect(X, Y, S, S);
    g.fillStyle = g.strokeStyle = 'rgba(255,245,225,0.3)'; g.lineWidth = 5;
    const kind = (x + y * 2) % 3;
    if (kind === 0) for (let i = 10; i < S; i += 15) { g.beginPath(); g.moveTo(X + i, Y); g.lineTo(X + i + 2, Y + S); g.stroke(); }
    else if (kind === 1) for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(X + 12 + (i % 3) * 20, Y + 12 + Math.floor(i / 3) * 20, 4, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(25,18,15,0.65)'; g.lineWidth = 3; g.setLineDash([]); g.strokeRect(X, Y, S, S);
    g.strokeStyle = '#f5ecd8'; g.lineWidth = 2; g.setLineDash([7, 5]); g.strokeRect(X + 5, Y + 5, S - 10, S - 10);
  }
});
const pillowTex = () => canvasTex(256, 128, (g) => {
  g.fillStyle = '#f1e9d8'; g.fillRect(0, 0, 256, 128);
  for (let x = 8; x < 256; x += 24) { g.fillStyle = '#8fa9c4'; g.fillRect(x, 0, 5, 128); g.fillStyle = '#c4d0dc'; g.fillRect(x + 8, 0, 2, 128); }
});
const barkTex = () => canvasTex(64, 128, (g) => {
  g.fillStyle = '#7a5030'; g.fillRect(0, 0, 64, 128);
  for (let i = 0; i < 60; i++) {
    g.strokeStyle = i % 3 ? 'rgba(50,28,14,0.5)' : 'rgba(176,128,82,0.55)'; g.lineWidth = 1 + (i % 3);
    const x = (i * 37) % 64, y = (i * 53) % 128;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(i) * 4, y + 14 + (i % 5) * 5); g.stroke();
  }
});

export function addIglooBed(root, inkMat) {
  const bed = new THREE.Group(); bed.position.set(BED.x, 0, BED.z); root.add(bed);
  const mat = (map, flatShading = false) => new THREE.MeshStandardMaterial({ map, roughness: 1, flatShading });
  const bark = mat(barkTex(), true), quilt = mat(blanketTex()), linen = mat(pillowTex());
  const cut = new THREE.MeshStandardMaterial({ color: 0xd2a672, roughness: 1, flatShading: true });
  const wool = new THREE.MeshStandardMaterial({ color: 0xe9dfc9, roughness: 1 });
  const part = (geo, m, x, y, z, ink = 1.05) => {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); bed.add(o);
    o.add(new THREE.Mesh(geo.clone(), inkMat)); o.children[0].scale.setScalar(ink);
    return o;
  };
  let seed = 3;
  const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
  for (let i = 0; i < 9; i++) rnd(0, 1);

  // A stick from its middle, lying at angle `a` (0 = along x), with pale cut ends and the odd side twig.
  const stick = (x, y, z, len, r, a, tilt = 0) => {
    const s = new THREE.Group(); s.position.set(x, y, z); s.rotation.set(0, a, tilt); bed.add(s);
    const add = (geo, m, ink) => { const o = new THREE.Mesh(geo, m); s.add(o); if (ink) { const l = new THREE.Mesh(geo.clone(), inkMat); l.scale.set(1.01, 1.3, 1.3); o.add(l); } return o; };
    const geo = new THREE.CylinderGeometry(r * 0.8, r, len, 6, 4).rotateZ(-Math.PI / 2), p = geo.attributes.position;
    const k1 = rnd(0, 6), k2 = rnd(0.015, 0.04);
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 3; p.setY(i, p.getY(i) + Math.sin(u + k1) * k2 * 0.5); p.setZ(i, p.getZ(i) + Math.cos(u * 0.8 + k1) * k2); }
    geo.computeVertexNormals();
    add(geo, bark, true);
    for (const e of [-1, 1]) {
      const u = e * len / 2 * 3, d = add(new THREE.CylinderGeometry(r * 0.66, r * 0.66, 0.012, 6).rotateZ(Math.PI / 2), cut);
      d.position.set(e * (len / 2 + 0.004), Math.sin(u + k1) * k2 * 0.5, Math.cos(u * 0.8 + k1) * k2);
    }
    if (rnd(0, 1) > 0.4) {
      const e = rnd(0, 1) > 0.5 ? 1 : -1, tw = add(new THREE.CylinderGeometry(r * 0.25, r * 0.5, 0.24, 5).translate(0, 0.12, 0), bark, true);
      tw.position.set(e * len * 0.4, 0, 0); tw.rotation.set(rnd(-1.4, 1.4), 0, -e * 0.9);
    }
  };
  for (let i = 0; i < 8; i++) stick(-0.98 + i * 0.28, 0.065, rnd(-0.04, 0.04), rnd(1.1, 1.3), rnd(0.05, 0.065), Math.PI / 2 + rnd(-0.16, 0.16));
  for (let i = 0; i < 9; i++) stick(rnd(-0.06, 0.06), 0.165, -0.46 + i * 0.115, rnd(2.0, 2.3), rnd(0.045, 0.06), rnd(-0.05, 0.05), rnd(-0.012, 0.012));
  stick(0.3, 0.04, 0.72, 0.8, 0.035, 0.35); stick(-0.8, 0.04, -0.74, 0.6, 0.03, -0.5); // strays beside the pile

  // A slab of cloth that sags over the pile's edges, with folds in it.
  const cloth = (len, wide, thick, m, x, y, lump) => {
    const geo = new THREE.BoxGeometry(len, thick, wide, 22, 1, 18), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i), pz = p.getZ(i), X = px + x;
      const over = THREE.MathUtils.smoothstep(Math.abs(pz), 0.4, 0.68);
      const foot = THREE.MathUtils.smoothstep(X, 0.95, 1.2);
      const fold = Math.sin(X * 7 + pz * 4) * 0.014 + Math.sin(pz * 9 - X * 3) * 0.012 + Math.cos(X * 2.6 + 0.4) * Math.cos(pz * 2.4) * lump;
      p.setY(i, p.getY(i) + fold - Math.max(over, foot) * 0.17);
      p.setX(i, px + Math.sin(pz * 6 + 1) * 0.02);
      p.setZ(i, pz + Math.sin(X * 8) * 0.025 * over * Math.sign(pz));
    }
    geo.computeVertexNormals();
    return part(geo, m, x, y, 0, 1.03);
  };
  cloth(1.62, 1.3, 0.09, quilt, 0.36, 0.3, 0.05);
  cloth(0.26, 1.33, 0.07, wool, -0.38, 0.365, 0.05); // the top edge turned back

  // Pillow: a squashed cushion with pinched corners and a dent where a head goes.
  const geo = new THREE.SphereGeometry(1, 24, 16), p = geo.attributes.position;
  const sq = (v) => Math.sign(v) * Math.abs(v) ** 0.55;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const dent = y > 0 ? 0.05 * Math.exp(-(x * x + z * z) * 5) : 0;
    p.setXYZ(i, sq(x) * 0.24 + Math.sin(z * 5) * 0.01, y * 0.115 - dent + Math.sin(x * 6 + z * 4) * 0.006, sq(z) * 0.4);
  }
  geo.computeVertexNormals();
  part(geo, linen, -0.8, 0.32, 0.02).rotation.set(0.03, 0.09, -0.06);
  for (const [x, z] of [[-1.05, -0.4], [-1.02, 0.46], [-0.56, -0.42], [-0.56, 0.42]]) part(new THREE.SphereGeometry(0.035, 7, 5), wool, x, 0.31, z, 1.2); // corner bobbles
}
