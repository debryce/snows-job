import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bake } from './bake.js';
import { PointLight } from './gfx.js';
import { audioCtx } from './sound.js';

// Red rotating alarm beacons hung from the factory ceiling. Silent and dark until the elves spot the player,
// then they spin, flash and wail. Sound is scheduled one cycle at a time from update(), so it stops by itself
// when the factory isn't being updated (the player left).
export function createAlarms(parent, inked, { X, ZF, ZB, H }) {
  const base = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.5, metalness: 0.5 });
  const dome = new THREE.MeshStandardMaterial({ color: 0x8a1410, emissive: 0xff1a0a, emissiveIntensity: 0.1, roughness: 0.3, transparent: true, opacity: 0.85 });
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xff2a14, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beam = new THREE.ConeGeometry(2.2, 9, 16, 1, true).translate(0, -4.5, 0).rotateZ(Math.PI / 2 - 0.35); // points along +x, a little down
  const beamGeo = mergeGeometries([beam, beam.clone().rotateY(Math.PI)]);
  const spinners = [], domes = [], housings = new THREE.Group(); parent.add(housings);
  for (const x of [-X * 0.5, X * 0.5]) for (let z = ZF - 12; z > ZB + 6; z -= 22) {
    const g = new THREE.Group(); g.position.set(x, H, z); parent.add(g);
    const rod = inked(new THREE.CylinderGeometry(0.08, 0.08, 1.2, 6), base, 0.02); rod.position.set(x, H - 0.6, z); housings.add(rod);
    const cap = inked(new THREE.CylinderGeometry(0.42, 0.5, 0.3, 14), base, 0.03); cap.position.set(x, H - 1.3, z); housings.add(cap);
    domes.push(new THREE.SphereGeometry(0.4, 14, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).translate(x, H - 1.42, z));
    const spin = new THREE.Group(); spin.position.y = -1.62; g.add(spin);
    spin.add(new THREE.Mesh(beamGeo, beamMat));
    spin.visible = false;
    spinners.push(spin);
  }
  bake(housings);
  parent.add(new THREE.Mesh(mergeGeometries(domes), dome));
  // A few red lights wash the hall while it goes off.
  const lights = [ZF - 20, (ZF + ZB) / 2, ZB + 25].map((z) => {
    const l = new PointLight(0xff2010, 0, 70, 1.4); l.position.set(0, H - 3, z); parent.add(l); return l;
  });

  let t = 0, next = 0;
  // A classic intruder-alert klaxon: a buzzy "whoop" that sweeps up, then a short gap. Kept quiet.
  const wail = (a, at) => {
    const g = a.createGain(), f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
    for (const [type, mul] of [['square', 1], ['sawtooth', 1.5]]) {
      const o = a.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(380 * mul, at); o.frequency.exponentialRampToValueAtTime(820 * mul, at + 0.75);
      o.connect(f); o.start(at); o.stop(at + 0.82);
    }
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.018, at + 0.04);
    g.gain.setValueAtTime(0.018, at + 0.7); g.gain.linearRampToValueAtTime(0, at + 0.8);
    f.connect(g).connect(a.destination);
  };
  return {
    update(dt, on) {
      for (const s of spinners) s.visible = on;
      if (!on) { dome.emissiveIntensity = 0.1; beamMat.opacity = 0; for (const l of lights) l.intensity = 0; next = 0; return; }
      t += dt;
      const pulse = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 / 1.1);
      dome.emissiveIntensity = 0.6 + 1.6 * pulse;
      beamMat.opacity = 0.16 + 0.1 * pulse;
      for (const s of spinners) s.rotation.y = t * 5;
      for (const l of lights) l.intensity = 25 + 45 * pulse;
      const a = audioCtx();
      if (!a) return;
      if (next < a.currentTime) next = a.currentTime + 0.05;
      if (next - a.currentTime < 0.3) { wail(a, next); next += 1.15; }
    },
  };
}
