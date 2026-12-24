import * as THREE from 'three';
import { tex } from './townkit.js';

// Santa's bedroom writing desk: scattered papers (one of them divorce papers), an inkwell and a quill pen.

// Each sheet: just a title, then ruled lines of handwriting all the way down.
const paper = (title) => tex(192, 256, (g, w, h) => {
  g.fillStyle = '#f8f3e4'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#222'; g.textAlign = 'center'; g.font = 'bold 17px Georgia, serif'; g.fillText(title, w / 2, 30);
  g.fillRect(20, 38, w - 40, 1.5);
  g.fillStyle = '#8a8a8a'; for (let y = 56; y < h - 16; y += 12) g.fillRect(16, y, 90 + ((y * 37) % 70), 2);
});

const sheets = [paper('DIVORCE PAPERS'), paper('Reindeer Feed'), paper('Note to Self'), paper('Elf Payroll')];

export const DESK_MATS = Object.fromEntries(sheets.map((t, i) => [`sheet${i}`, new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide })]));

// The desk stands with its back to a wall, facing -x; the sitter is on the -x side.
export function buildBedroomDesk(add, solids, x, z) {
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const C = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
  const thin = { wob: 0, inkT: 0.02 }, tiny = { wob: 0, ink: false };
  // A big desk: D deep (x), L long (z).
  const top = 1.25, D = 2.3, L = 5.2;
  add('swoodL', B(D, 0.12, L), [x, top - 0.06, z], undefined, { wob: 0.01 });
  add('swoodD', B(D + 0.05, 0.05, L + 0.05), [x, top - 0.14, z], undefined, tiny);
  for (const s of [-1, 1]) {
    add('swoodD', B(D - 0.2, top - 0.15, 1.2), [x, (top - 0.15) / 2, z + s * (L / 2 - 0.7)], undefined, { wob: 0.01 });
    for (let i = 0; i < 3; i++) {
      add('swoodL', B(0.05, 0.27, 1.0), [x - D / 2 + 0.08, 0.22 + i * 0.32, z + s * (L / 2 - 0.7)], undefined, thin);
      add('gold', new THREE.SphereGeometry(0.045, 6, 4), [x - D / 2 + 0.04, 0.22 + i * 0.32, z + s * (L / 2 - 0.7)], undefined, tiny);
    }
  }
  add('swoodD', B(0.08, 0.6, L - 2.6), [x + D / 2 - 0.15, top - 0.45, z], undefined, tiny); // modesty panel
  // Scattered papers, each turned a little so it reads from the chair.
  [[-0.3, -1.0, 0.12], [0.2, 0.2, -0.2], [-0.35, 1.3, 0.35], [0.35, -1.9, -0.4]].forEach(([dx, dz, a], i) => {
    const g = new THREE.PlaneGeometry(0.6, 0.8).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2 + a);
    add(`sheet${i}`, g, [x + dx, top + 0.005 + i * 0.002, z + dz], undefined, { wob: 0, ink: false, uv: false });
  });
  // Inkwell and a quill pen resting in it.
  add('black', C(0.13, 0.15, 0.18), [x + 0.65, top + 0.09, z + 0.8], undefined, thin);
  add('black', C(0.06, 0.06, 0.06, 8), [x + 0.65, top + 0.21, z + 0.8], undefined, tiny);
  add('white', new THREE.ConeGeometry(0.07, 0.75, 6).translate(0, 0.375, 0), [x + 0.65, top + 0.2, z + 0.8], [0.35, 0, -0.3], { wob: 0.02, inkT: 0.01 });
  add('gold', C(0.012, 0.005, 0.12, 5), [x + 0.65, top + 0.17, z + 0.8], [0.35, 0, -0.3], tiny);
  // A drop of spilled ink.
  add('black', C(0.12, 0.12, 0.005, 10).scale(1.4, 1, 1), [x + 0.3, top + 0.003, z + 1.05], undefined, tiny);
  // Chair.
  const cx = x - D / 2 - 0.65;
  add('velvet', B(1, 0.12, 1), [cx, 0.68, z], undefined, { wob: 0.02 });
  for (const lx of [-0.4, 0.4]) for (const lz of [-0.4, 0.4]) add('swoodD', B(0.1, 0.62, 0.1), [cx + lx, 0.31, z + lz], undefined, tiny);
  add('swoodD', B(0.12, 1.3, 1), [cx - 0.45, 1.35, z], undefined, thin);
  add('velvet', B(0.06, 1.0, 0.8), [cx - 0.38, 1.4, z], undefined, tiny);
  solids.push([x - D / 2, x + D / 2, z - L / 2, z + L / 2, top], [cx - 0.6, cx + 0.55, z - 0.55, z + 0.55]); // desk, chair
}
