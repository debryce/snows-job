import * as THREE from 'three';
import { tex } from './townkit.js';

// The entrance hall dressed like a museum gallery around the marble Santa: a gold-bordered red carpet,
// brass stanchions with sagging red velvet ropes, glass display cases with relics behind the statue,
// a hanging banner on the back wall and potted poinsettias in the corners.

const carpetTex = tex(256, 256, (g, w, h) => {
  g.fillStyle = '#7e1720'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2200; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,90,90,0.06)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  g.strokeStyle = '#d9a93a'; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16);
  g.strokeStyle = '#5a0f16'; g.lineWidth = 4; g.strokeRect(26, 26, w - 52, h - 52);
});
const bannerTex = tex(128, 256, (g, w, h) => {
  g.fillStyle = '#8e1b22'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#e3b23c'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 40);
  // Gold star emblem with a little holly sprig under it.
  g.fillStyle = '#e3b23c'; g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 14 : 34; g.lineTo(w / 2 + Math.cos(a) * r, 90 + Math.sin(a) * r); }
  g.fill();
  g.fillStyle = '#2f6b45'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(w / 2 + s * 14, 150, 16, 7, s * 0.4, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#d6262e'; for (const dx of [-4, 4, 0]) { g.beginPath(); g.arc(w / 2 + dx, 146 + (dx ? 0 : 6), 5, 0, Math.PI * 2); g.fill(); }
  // Pointed hem.
  g.fillStyle = '#000'; g.globalCompositeOperation = 'destination-out';
  g.beginPath(); g.moveTo(0, h - 30); g.lineTo(w / 2, h); g.lineTo(w, h - 30); g.lineTo(w, h); g.lineTo(0, h); g.fill();
});

export const MUSEUM_MATS = {
  carpet: new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 1 }),
  banner: new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.9, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }),
  rope: new THREE.MeshStandardMaterial({ color: 0xa0141e, roughness: 0.85 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xd8a83a, roughness: 0.25, metalness: 0.8 }),
  caseGlass: new THREE.MeshStandardMaterial({ color: 0xdff2ff, roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false }),
  leafRed: new THREE.MeshStandardMaterial({ color: 0xc81e2a, roughness: 0.7 }),
  tropLeaf: new THREE.MeshStandardMaterial({ color: 0x1f6b3a, roughness: 0.55, side: THREE.DoubleSide }),
  paradiseOr: new THREE.MeshStandardMaterial({ color: 0xff8a1c, roughness: 0.5, emissive: 0x401800 }),
  paradiseBl: new THREE.MeshStandardMaterial({ color: 0x3b2fc9, roughness: 0.45 }),
  orchidPk: new THREE.MeshStandardMaterial({ color: 0xf06bc4, roughness: 0.5, side: THREE.DoubleSide }),
  orchidWh: new THREE.MeshStandardMaterial({ color: 0xfff2fb, roughness: 0.5, side: THREE.DoubleSide }),
  orchidLip: new THREE.MeshStandardMaterial({ color: 0x9a1a6e, roughness: 0.5 }),
  stemG: new THREE.MeshStandardMaterial({ color: 0x4f7a2a, roughness: 0.7 }),
};

// x, z: the statue's centre. backZ: the face of the wall behind it.
export function buildMuseum(add, solids, x, z, backZ) {
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const C = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n);
  const S = (r, w = 12, h = 8) => new THREE.SphereGeometry(r, w, h);
  const thin = { wob: 0, inkT: 0.02 }, tiny = { wob: 0, ink: false };

  // Carpet under the whole roped-off area.
  const H = 3.2;
  add('carpet', B(H * 2 + 0.8, 0.03, H * 2 + 0.8), [x, 0.017, z], undefined, { wob: 0, ink: false, uv: false });

  // Brass stanchions round the square, velvet ropes sagging between them.
  const ring = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]].map(([a, b]) => [x + a * H, z + b * H]);
  for (const [px, pz] of ring) {
    add('brass', C(0.32, 0.36, 0.08, 20), [px, 0.07, pz], undefined, thin);
    add('brass', C(0.2, 0.3, 0.12, 20), [px, 0.16, pz], undefined, tiny);
    add('brass', C(0.05, 0.05, 1.6, 10), [px, 1.0, pz], undefined, thin);
    add('brass', C(0.09, 0.06, 0.12, 12), [px, 1.82, pz], undefined, tiny);
    add('brass', S(0.11), [px, 1.95, pz], undefined, thin);
  }
  for (let i = 0; i < ring.length; i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length];
    const pts = [];
    for (let k = 0; k <= 12; k++) { const t = k / 12; pts.push(new THREE.Vector3(ax + (bx - ax) * t, 1.72 - Math.sin(Math.PI * t) * 0.38, az + (bz - az) * t)); }
    add('rope', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.045, 6), [0, 0, 0], undefined, { wob: 0, inkT: 0.015, uv: false });
    for (const [cx, cz] of [[ax + (bx - ax) * 0.03, az + (bz - az) * 0.03], [bx - (bx - ax) * 0.03, bz - (bz - az) * 0.03]]) add('brass', C(0.05, 0.05, 0.12, 8), [cx, 1.7, cz], undefined, tiny);
  }
  solids.push([x - H - 0.35, x + H + 0.35, z - H - 0.35, z + H + 0.35]);

  // Two glass display cases behind the statue, each on a marble plinth.
  const caseZ = backZ + 0.85;
  const showcase = (cx, relic) => {
    add('marbleD', B(1.5, 0.15, 1.5), [cx, 0.08, caseZ], undefined, thin);
    add('marbleD', B(1.2, 1.5, 1.2), [cx, 0.9, caseZ], undefined, { wob: 0, inkT: 0.02 });
    add('marbleD', B(1.4, 0.12, 1.4), [cx, 1.71, caseZ], undefined, thin);
    add('velvet', B(1.1, 0.06, 1.1), [cx, 1.8, caseZ], undefined, tiny);
    relic(cx, 1.83, caseZ);
    add('caseGlass', B(1.2, 1.2, 1.2), [cx, 2.37, caseZ], undefined, { wob: 0, ink: false });
    for (const [ex, ez] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add('brass', B(0.05, 1.2, 0.05), [cx + ex * 0.6, 2.37, caseZ + ez * 0.6], undefined, tiny);
    add('brass', B(1.25, 0.05, 1.25), [cx, 2.99, caseZ], undefined, thin);
    solids.push([cx - 0.75, cx + 0.75, caseZ - 0.75, caseZ + 0.75]);
  };
  // An old golden sleigh bell on a leather strap.
  showcase(x - 3.6, (cx, y, cz) => {
    add('brass', S(0.3, 16, 12), [cx, y + 0.35, cz], undefined, thin);
    add('dark', B(0.4, 0.03, 0.06), [cx, y + 0.3, cz + 0.3], undefined, tiny);
    add('brass', new THREE.TorusGeometry(0.08, 0.025, 6, 12), [cx, y + 0.68, cz], undefined, tiny);
    add('swoodD', B(0.9, 0.04, 0.12), [cx, y + 0.02, cz + 0.1], [0, 0.4, 0], tiny);
  });
  // The very first toy: a little wooden soldier.
  showcase(x + 3.6, (cx, y, cz) => {
    add('swoodD', B(0.3, 0.06, 0.2), [cx, y + 0.03, cz], undefined, tiny);
    for (const s of [-1, 1]) add('dark', C(0.05, 0.05, 0.25, 8), [cx + s * 0.06, y + 0.18, cz], undefined, tiny);
    add('red', C(0.11, 0.1, 0.28, 10), [cx, y + 0.44, cz], undefined, thin);
    add('gold', B(0.24, 0.03, 0.03), [cx, y + 0.5, cz + 0.1], undefined, tiny);
    add('white', S(0.09), [cx, y + 0.66, cz], undefined, thin);
    add('dark', C(0.08, 0.08, 0.2, 10), [cx, y + 0.83, cz], undefined, thin);
  });

  // A long velvet banner with a gold star hanging on the wall behind, from a brass rod.
  add('banner', new THREE.PlaneGeometry(2.4, 4.8), [x, 6.6, backZ + 0.08], undefined, { wob: 0, ink: false, uv: false });
  add('brass', C(0.05, 0.05, 2.9, 8).rotateZ(Math.PI / 2), [x, 9.05, backZ + 0.15], undefined, thin);
  for (const s of [-1, 1]) add('brass', S(0.09), [x + s * 1.5, 9.05, backZ + 0.15], undefined, tiny);

  // Exotic flower arrangements in tall fluted brass urns in front of the cases:
  // birds of paradise, arching orchid sprays and big glossy tropical leaves.
  const petal = (len, wid) => { const g = new THREE.SphereGeometry(1, 10, 6); g.scale(wid, 0.18 * wid, len).translate(0, 0, len); return g; };
  for (const s of [-1, 1]) {
    const px = x + s * 4.85, pz = backZ + 2.75; // in front of the cases, clear of the side walls
    // Urn: foot, slender neck, wide fluted bowl, rolled lip.
    add('brass', C(0.36, 0.42, 0.1, 20), [px, 0.05, pz], undefined, thin);
    add('brass', C(0.14, 0.3, 0.35, 16), [px, 0.27, pz], undefined, tiny);
    add('brass', C(0.42, 0.14, 0.7, 20), [px, 0.8, pz], undefined, thin);
    for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; add('gold', B(0.04, 0.6, 0.04), [px + Math.cos(a) * 0.3, 0.8, pz + Math.sin(a) * 0.3], [Math.sin(a) * -0.36, 0, Math.cos(a) * 0.36], tiny); }
    add('brass', new THREE.TorusGeometry(0.43, 0.05, 8, 24).rotateX(Math.PI / 2), [px, 1.15, pz], undefined, thin);
    add('dark', C(0.4, 0.4, 0.04, 16), [px, 1.13, pz], undefined, tiny);
    // Big tropical leaves fanning out low.
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + s, tilt = 1.1 + (i % 3) * 0.12; // mostly upright so nothing pokes into the walls
      add('tropLeaf', petal(0.55, 0.22), [px, 1.15, pz], [-tilt, a, 0], { wob: 0.01, inkT: 0.01 });
    }
    // Birds of paradise on tall stems: an orange crest of spikes, a blue tongue, a green beak.
    for (let i = 0; i < 3; i++) {
      const a = i * 2.1 + s * 0.5, lean = 0.06 + i * 0.03, h = 1.4 + i * 0.25;
      const tx = px + Math.cos(a) * lean * h, tz = pz + Math.sin(a) * lean * h, ty = 1.1 + h;
      const mid = new THREE.Vector3((px + tx) / 2, 1.1 + h / 2, (pz + tz) / 2);
      add('stemG', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(px, 1.1, pz), mid, new THREE.Vector3(tx, ty, tz)]), 8, 0.025, 5), [0, 0, 0], undefined, { wob: 0, inkT: 0.01, uv: false });
      const yaw = a + Math.PI / 2;
      add('stemG', new THREE.ConeGeometry(0.06, 0.45, 6).rotateZ(-Math.PI / 2).translate(0.2, 0, 0), [tx, ty, tz], [0, yaw, 0.15], thin);
      for (let k = 0; k < 4; k++) add('paradiseOr', new THREE.ConeGeometry(0.035, 0.42, 4).translate(0, 0.21, 0), [tx + Math.cos(-yaw) * 0.08, ty + 0.03, tz + Math.sin(-yaw) * 0.08], [0, yaw, -0.25 - k * 0.22], tiny);
      add('paradiseBl', new THREE.ConeGeometry(0.03, 0.3, 4).rotateZ(-Math.PI / 2).translate(0.15, 0, 0), [tx, ty + 0.05, tz], [0, yaw, -0.35], tiny);
    }
    // Arching orchid sprays: five-petal blooms with a dark lip, buds at the tips.
    for (let i = 0; i < 2; i++) {
      const a = (i ? 0.6 : 3.6) + s * 0.4, mat = i ? 'orchidPk' : 'orchidWh';
      const pts = [];
      for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push(new THREE.Vector3(px + Math.cos(a) * t * 0.4, 1.1 + Math.sin(t * 2.2) * 1.3, pz + Math.sin(a) * t * 0.4)); }
      add('stemG', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.018, 5), [0, 0, 0], undefined, { wob: 0, inkT: 0.008, uv: false });
      for (let k = 3; k <= 6; k++) {
        const p = pts[k], sz = k === 6 ? 0.5 : 1;
        for (let q = 0; q < 5; q++) add(mat, petal(0.11 * sz, 0.07 * sz), [p.x, p.y - 0.04, p.z], [0, a + Math.PI / 2, q * 1.2566], { wob: 0, ink: false });
        add('orchidLip', S(0.035 * sz, 8, 6), [p.x + Math.cos(a + Math.PI / 2) * 0.03, p.y - 0.05, p.z + Math.sin(a + Math.PI / 2) * 0.03], undefined, tiny);
      }
    }
    solids.push([px - 0.5, px + 0.5, pz - 0.5, pz + 0.5]);
  }
}
