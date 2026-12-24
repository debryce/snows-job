import * as THREE from 'three';
import { wobble, tex, packedSnowTex, mat } from './townkit.js';

// A little formal garden behind the town hall, every bit of it sculpted from snow: clipped hedges with a
// gap at each end, a gravel-snow path, flower beds of snow flowers, topiary balls and spirals, a birdbath
// fountain in the middle, an arch over the entrance, a bench and snow cabbages. Town-space coordinates.
export function addSnowGarden(town, solid, x0 = 32.6, x1 = 38.6, z0 = -7.5, z1 = 7.5) {
  const g = new THREE.Group();
  town.add(g);
  const snow = mat(0xf4f9fc, { map: packedSnowTex, roughness: 0.98 });
  const bright = mat(0xffffff, { roughness: 0.9 });
  const shaded = mat(0xe4edf4, { roughness: 1 });
  const ice = mat(0xe6f4fd, { roughness: 0.25 });
  // Hedge snow: little clumps pressed into it, like clipped leaves.
  const hedgeM = mat(0xffffff, { roughness: 1, map: tex(128, 128, (c, w, h) => {
    c.fillStyle = '#f3f8fb'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const x = (i * 53) % w, y = (i * 97 + i * i) % h, r = 3 + (i % 4);
      c.fillStyle = i % 3 ? '#dfe9f0' : '#ffffff';
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
  }, [3, 1]) });
  let seed = 400;
  const add = (geo, m, x, y, z, parent = g, wob = 0.01) => {
    const mesh = new THREE.Mesh(wob ? wobble(geo, wob, seed++) : geo, m);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const cx = (x0 + x1) / 2, cz = 0;

  // ---- Hedges: back, and both ends with a gap in the middle for the paths ----
  const hedge = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az), H = 0.9, D = 0.6;
    const m = add(new THREE.BoxGeometry(len, H, D, Math.max(2, Math.round(len * 2)), 2, 2), hedgeM, (ax + bx) / 2, H / 2, (az + bz) / 2, g, 0.05);
    m.rotation.y = -Math.atan2(bz - az, bx - ax);
    // Rounded snow cap along the top.
    const cap = add(new THREE.CapsuleGeometry(D / 2, len - D, 4, 10).rotateZ(Math.PI / 2), hedgeM, (ax + bx) / 2, H, (az + bz) / 2, g, 0.03);
    cap.rotation.y = m.rotation.y; cap.scale.y = 0.5;
    const along = Math.abs(bx - ax) > Math.abs(bz - az);
    solid((ax + bx) / 2, (az + bz) / 2, along ? len / 2 : D / 2, along ? D / 2 : len / 2, H + 0.15);
  };
  hedge(x1, z0, x1, z1);                       // back
  const gap = 0.8;                             // half-width of the entrance gaps
  for (const s of [-1, 1]) {
    const z = s === -1 ? z0 : z1;
    hedge(x0, z, cx - gap, z);
    hedge(cx + gap, z, x1 - 0.3, z);
  }

  // ---- Birdbath fountain in the middle ----
  {
    const f = new THREE.Group(); f.position.set(cx, 0, cz); g.add(f);
    add(new THREE.CylinderGeometry(1.05, 1.15, 0.4, 24, 1), snow, 0, 0.2, 0, f, 0.02);            // basin wall
    add(new THREE.TorusGeometry(1.05, 0.11, 6, 26).rotateX(Math.PI / 2), bright, 0, 0.4, 0, f, 0.01); // rim
    add(new THREE.CylinderGeometry(0.95, 0.95, 0.04, 24), ice, 0, 0.33, 0, f, 0);                   // frozen water
    add(new THREE.CylinderGeometry(0.12, 0.18, 0.9, 10, 3), snow, 0, 0.75, 0, f, 0.01);              // column
    const bowl = add(new THREE.SphereGeometry(0.42, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), snow, 0, 1.3, 0, f, 0.01);
    bowl.material = snow; bowl.material.side = THREE.DoubleSide;
    add(new THREE.CylinderGeometry(0.38, 0.38, 0.03, 18), ice, 0, 1.25, 0, f, 0);
    // A frozen splash on top, and a snow bird perched on the rim of the bowl.
    add(new THREE.ConeGeometry(0.09, 0.35, 8, 2), ice, 0, 1.45, 0, f, 0.01);
    const bird = new THREE.Group(); bird.position.set(0.38, 1.32, 0.05); bird.rotation.y = 0.8; f.add(bird);
    add(new THREE.SphereGeometry(0.08, 10, 8), bright, 0, 0.06, 0, bird, 0.005).scale.set(1.3, 1, 1);
    add(new THREE.SphereGeometry(0.055, 10, 8), bright, 0.09, 0.13, 0, bird, 0.004);
    add(new THREE.ConeGeometry(0.018, 0.06, 6).rotateZ(-Math.PI / 2), shaded, 0.16, 0.13, 0, bird, 0);
    add(new THREE.BoxGeometry(0.1, 0.02, 0.05), shaded, -0.12, 0.09, 0, bird, 0).rotation.z = 0.4;
    solid(cx, cz, 1.15, 1.15, 0.45);
  }

  // ---- Flower beds in the four quarters, filled with snow flowers ----
  const flower = (x, z, s) => {
    const fl = new THREE.Group(); fl.position.set(x, 0, z); fl.rotation.y = s * 7; g.add(fl);
    const h = 0.28 + (s % 5) * 0.04;
    add(new THREE.CylinderGeometry(0.014, 0.018, h, 5, 2), shaded, 0, h / 2, 0, fl, 0.004);
    add(new THREE.SphereGeometry(0.035, 8, 6), shaded, 0, h + 0.01, 0, fl, 0);
    const petals = 5 + (s % 2);
    for (let i = 0; i < petals; i++) {
      const a = i / petals * Math.PI * 2;
      const p = add(new THREE.SphereGeometry(0.045, 8, 6), bright, Math.cos(a) * 0.06, h, Math.sin(a) * 0.06, fl, 0);
      p.scale.set(1.4, 0.4, 0.8); p.rotation.y = -a;
    }
    // A snow leaf on the stem.
    const leaf = add(new THREE.SphereGeometry(0.04, 8, 6), snow, 0.04, h * 0.45, 0, fl, 0);
    leaf.scale.set(1.6, 0.3, 0.7); leaf.rotation.z = 0.5;
  };
  let fs = 1;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const bx = cx + sx * 1.75, bz = sz * 4.0, bw = 1.6, bd = 3.2;
    // Raised bed: a low snow kerb around a mound.
    add(new THREE.BoxGeometry(bw, 0.18, bd, 4, 1, 8), snow, bx, 0.09, bz, g, 0.02);
    add(new THREE.CapsuleGeometry(0.08, bd - 0.1, 3, 8).rotateX(Math.PI / 2), bright, bx - bw / 2, 0.2, bz, g, 0.008);
    add(new THREE.CapsuleGeometry(0.08, bd - 0.1, 3, 8).rotateX(Math.PI / 2), bright, bx + bw / 2, 0.2, bz, g, 0.008);
    for (let i = 0; i < 11; i++) flower(bx + ((i * 0.37) % 1 - 0.5) * (bw - 0.3), bz + ((i * 0.61) % 1 - 0.5) * (bd - 0.4), fs++ * 3 + i);
    solid(bx, bz, bw / 2, bd / 2, 0.22);
  }

  // ---- Topiaries: stacked snowballs on a stalk in the corners, and two spirals by the back hedge ----
  const topiary = (x, z, spiral) => {
    const t = new THREE.Group(); t.position.set(x, 0, z); g.add(t);
    // Square snow planter.
    add(new THREE.BoxGeometry(0.6, 0.45, 0.6, 2, 2, 2), snow, 0, 0.225, 0, t, 0.02);
    add(new THREE.BoxGeometry(0.7, 0.07, 0.7), bright, 0, 0.47, 0, t, 0.01);
    if (spiral) {
      for (let i = 0; i < 9; i++) {
        const r = 0.38 * (1 - i / 11), a = i * 1.1;
        add(new THREE.SphereGeometry(r * 0.7, 12, 8), hedgeM, Math.cos(a) * r * 0.35, 0.65 + i * 0.17, Math.sin(a) * r * 0.35, t, 0.02);
      }
    } else {
      add(new THREE.CylinderGeometry(0.04, 0.05, 1.1, 6, 2), shaded, 0, 1, 0, t, 0.005);
      for (const [y, r] of [[0.95, 0.32], [1.55, 0.26]]) add(new THREE.SphereGeometry(r, 14, 10), hedgeM, 0, y, 0, t, 0.025);
    }
    solid(x, z, 0.35, 0.35, 2);
  };
  topiary(x0 + 0.5, z0 + 0.7, false);
  topiary(x0 + 0.5, z1 - 0.7, false);
  topiary(x1 - 0.6, -1.75, true);
  topiary(x1 - 0.6, 1.75, true);

  // ---- An arch of snow over each entrance, with snow roses climbing it ----
  for (const s of [-1, 1]) {
    const z = s === -1 ? z0 : z1;
    const arch = add(new THREE.TorusGeometry(1.05, 0.12, 8, 18, Math.PI), snow, cx, 1.25, z, g, 0.02);
    arch.material = snow;
    for (const sx of [-1, 1]) add(new THREE.CylinderGeometry(0.12, 0.14, 1.25, 8, 2), snow, cx + sx * 1.05, 0.625, z, g, 0.015);
    for (let i = 0; i < 9; i++) {
      const a = 0.25 + i / 8 * (Math.PI - 0.5);
      add(new THREE.SphereGeometry(0.07, 8, 6), bright, cx + Math.cos(a) * 1.05, 1.25 + Math.sin(a) * 1.05, z + 0.1 * (i % 2 ? 1 : -1), g, 0.006);
    }
    for (const sx of [-1, 1]) solid(cx + sx * 1.05, z, 0.15, 0.15, 3);
  }

  // ---- A snow bench by the back hedge, facing the fountain ----
  {
    const bx = x1 - 0.85, b = new THREE.Group(); b.position.set(bx, 0, 0); g.add(b);
    for (const z of [-0.55, 0.55]) add(new THREE.BoxGeometry(0.45, 0.42, 0.25, 2, 2, 1), snow, 0, 0.21, z, b, 0.015);
    add(new THREE.BoxGeometry(0.55, 0.1, 1.5, 2, 1, 4), bright, 0, 0.46, 0, b, 0.01);
    add(new THREE.BoxGeometry(0.12, 0.45, 1.5, 1, 2, 4), snow, 0.22, 0.75, 0, b, 0.012);
    solid(bx, 0, 0.3, 0.8, 0.5);
  }

  // ---- Snow cabbages and round bushes tucked along the hedges ----
  const cabbage = (x, z, k) => {
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + k;
      const leaf = add(new THREE.SphereGeometry(0.13, 8, 6), i % 2 ? snow : bright, x + Math.cos(a) * 0.08, 0.1, z + Math.sin(a) * 0.08, g, 0.01);
      leaf.scale.set(1, 0.55, 0.8); leaf.rotation.y = -a;
    }
    add(new THREE.SphereGeometry(0.1, 10, 8), bright, x, 0.15, z, g, 0.008);
  };
  for (let i = 0; i < 4; i++) {
    cabbage(cx + 1.15 + i * 0.5, z0 + 0.85, i);
    cabbage(cx + 1.15 + i * 0.5, z1 - 0.85, i + 3);
  }
  for (const z of [-1.7, 1.7]) {
    const bush = add(new THREE.SphereGeometry(0.4, 14, 10), hedgeM, x0 + 0.45, 0.32, z, g, 0.04);
    bush.scale.y = 0.8;
    solid(x0 + 0.45, z, 0.35, 0.35, 0.65);
  }
  return g;
}
