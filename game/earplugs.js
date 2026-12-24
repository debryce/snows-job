// A pair of squishy snowplugs left at the far end of Jebediah's bench. Put them in to drown out the band.
import * as THREE from 'three';
import { wobble, tex } from './townkit.js';

const ink = new THREE.MeshBasicMaterial({ color: 0x1a1a1a, side: THREE.BackSide });
const foamTex = tex(64, 64, (g, w, h) => {
  g.fillStyle = '#eef6ff'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 140; i++) { // little packed-snow pores
    g.fillStyle = Math.random() < 0.5 ? 'rgba(150,185,220,0.35)' : 'rgba(255,255,255,0.8)';
    g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 0.6 + Math.random() * 1.6, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = 'rgba(110,170,230,0.35)'; g.fillRect(0, h * 0.45, w, h * 0.1); // a faint blue band
});

function plug(seed) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: 0xdfeeff, map: foamTex, roughness: 0.95 });
  const body = new THREE.Mesh(wobble(new THREE.CapsuleGeometry(0.035, 0.07, 4, 10), 0.006, seed), m);
  const cap = new THREE.Mesh(wobble(new THREE.SphereGeometry(0.045, 10, 8), 0.006, seed + 3), m);
  cap.position.y = 0.06; cap.scale.y = 0.6;
  for (const p of [body, cap]) { const o = new THREE.Mesh(p.geometry, ink); o.scale.setScalar(1.15); p.add(o); g.add(p); }
  return g;
}

export function createEarplugs(scene, townToWorld, townYaw, saved) {
  let inEars = !!saved?.snowplugsIn;
  const root = new THREE.Group();
  root.name = 'snowplugs';
  // Row 1 bench (Jebediah's), right-side half, at the end toward the middle aisle.
  root.position.copy(townToWorld(-13.3, 0.64, 2.45));
  root.rotation.y = townYaw + 0.4;
  const a = plug(1); a.rotation.z = Math.PI / 2; a.position.set(0, 0.035, 0); a.rotation.y = 0.3;
  const b = plug(5); b.rotation.z = Math.PI / 2 - 0.2; b.position.set(0.06, 0.035, 0.09); b.rotation.y = -0.7;
  root.add(a, b);
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial());
  hit.visible = false; hit.position.set(0.03, 0.05, 0.05); root.add(hit);
  root.visible = !inEars;
  scene.add(root);
  const ray = new THREE.Raycaster();
  return {
    get in() { return inEars; },
    look(origin, dir) {
      if (inEars) return false;
      ray.set(origin, dir); ray.far = 2.6;
      return ray.intersectObject(hit, false).length > 0;
    },
    putIn() { inEars = true; root.visible = false; },
    takeOut() { inEars = false; root.visible = true; }, // back on the bench
    save: () => ({ snowplugsIn: inEars }),
  };
}
