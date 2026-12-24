import * as THREE from 'three';
import { ROOM } from './room.js';
import { playGlassBreak, playBigThud, playHugeCrack } from './sound.js';

// A small crack in the globe's glass, on the side facing the living room's Christmas tree.
// Dashing the sleigh into it makes it spread; the third hit breaks a hole to fly out through.
export const HOLE_R = 17;
const HITS = 3;
// Living-room tree (1.5, 0.7) seen from the globe (0, -2.62): the same direction inside.
const DIR = new THREE.Vector2(1.5, 0.7 + 2.62).normalize();
const Y = 44;
// The broken hole's jagged edge: its radius is HOLE_R * (1 + holeJag(angle)). The glass shader in room.js uses the same shape.
const tri = (x) => Math.abs(x - Math.floor(x) - 0.5) * 2;
export function holeJag(a) { const t = a / (Math.PI * 2); return 0.13 * tri(t * 7 + 0.3) + 0.09 * tri(t * 13) + 0.06 * tri(t * 23 + 0.7) + 0.06 * (1 + Math.sin(3 * a + 1)); }

export function createGlobeCrack(scene, glass, saved) {
  const rr = ROOM.radiusAt(Y);
  const C = new THREE.Vector3(DIR.x * rr, Y, DIR.y * rr);           // the crack's centre, on the glass
  const N = new THREE.Vector3(C.x, C.y - ROOM.centerY, C.z).normalize(); // straight out through the glass
  let hits = Math.min(HITS, Math.max(0, Math.floor(saved?.globeCrack ?? 0)));
  let cool = 0, flash = 0;

  // Crack lines drawn once; the outer rings only show as the plane grows. Broken: the middle is cleared away.
  function crackTex(holed) {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d'); let seed = 77;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineCap = 'round'; g.lineJoin = 'round';
    for (let i = 0; i < 16; i++) { // jagged spokes, forking now and then
      let a = i / 16 * Math.PI * 2 + rnd() * 0.3, x = 256, y = 256, len = 0;
      g.lineWidth = 6; g.beginPath(); g.moveTo(x, y);
      while (len < 240) {
        const st = 10 + rnd() * 18; a += (rnd() - 0.5) * 0.7; x += Math.cos(a) * st; y += Math.sin(a) * st; len += st;
        g.lineTo(x, y);
        if (rnd() < 0.14) { g.stroke(); g.lineWidth = Math.max(1, g.lineWidth * 0.8); g.beginPath(); g.moveTo(x, y); const b = a + (rnd() - 0.5) * 1.8; g.lineTo(x + Math.cos(b) * 30, y + Math.sin(b) * 30); g.stroke(); g.beginPath(); g.moveTo(x, y); }
      }
      g.stroke();
    }
    g.lineWidth = 4; // rings joining the spokes
    for (const r of [34, 70, 120, 175]) { g.beginPath(); for (let k = 0; k <= 40; k++) { const a = k / 40 * Math.PI * 2, rr2 = r * (0.85 + rnd() * 0.3); k ? g.lineTo(256 + Math.cos(a) * rr2, 256 + Math.sin(a) * rr2) : g.moveTo(256 + Math.cos(a) * rr2, 256 + Math.sin(a) * rr2); } g.stroke(); }
    const frost = g.createRadialGradient(256, 256, 0, 256, 256, 60); frost.addColorStop(0, 'rgba(230,245,255,.75)'); frost.addColorStop(1, 'rgba(230,245,255,0)');
    g.fillStyle = frost; g.fillRect(0, 0, 512, 512);
    if (holed) { g.globalCompositeOperation = 'destination-out'; g.beginPath(); for (let k = 0; k <= 30; k++) { const a = k / 30 * Math.PI * 2, r = 150 * (0.97 + rnd() * 0.06); k ? g.lineTo(256 + Math.cos(a) * r, 256 + Math.sin(a) * r) : g.moveTo(256 + Math.cos(a) * r, 256 + Math.sin(a) * r); } g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const mat = new THREE.MeshBasicMaterial({ map: crackTex(false), transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.95 });
  const holedMap = crackTex(true);
  const crackMap = mat.map;
  const group = new THREE.Group(); group.name = 'Globe crack'; group.userData.noMap = true;
  group.position.copy(C).addScaledVector(N, -1.2); // in a little, so the big flat crack doesn't poke out past the curved glass
  group.lookAt(group.position.clone().add(N));
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); plane.userData.noInk = true; group.add(plane);
  // Jagged glass teeth round the broken hole.
  const teeth = new THREE.Group(); teeth.visible = false; group.add(teeth);
  const toothM = new THREE.MeshBasicMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2, j = holeJag(a), w = 1.6 + Math.sin(i * 7.3) * 0.5, l = Math.min(1.2 + Math.abs(Math.sin(i * 3.1)) * 1.6, HOLE_R * j + 0.5);
    const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(Math.sin(i * 5.7) * 0.3, -l); sh.closePath();
    const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), toothM);
    m.position.set(Math.cos(a) * HOLE_R * (1 + j), Math.sin(a) * HOLE_R * (1 + j), 0); m.rotation.z = a - Math.PI / 2;
    teeth.add(m);
  }
  scene.add(group);

  // Bits of glass that burst out when it breaks.
  const SH = 60, shardGeo = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0.1), new THREE.Vector2(0.05, 1)]));
  const shards = new THREE.InstancedMesh(shardGeo, toothM, SH); shards.frustumCulled = false; shards.visible = false; shards.userData.noMap = shards.userData.noInk = true;
  scene.add(shards);
  const sp = Array.from({ length: SH }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), s: 1 }));
  let shardT = 0; const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();

  function show() {
    const broken = hits >= HITS;
    const size = broken ? HOLE_R * 3.4 : [12, 26, 40][hits];
    plane.scale.set(size, size, 1);
    mat.map = broken ? holedMap : crackMap; mat.needsUpdate = true;
    teeth.visible = broken;
    plane.visible = !broken; // broken through: no crack lines left, just the open hole
    glass.uniforms.hole.value.set(C.x, C.y, C.z, broken ? HOLE_R : 0); glass.uniforms.holeN.value.copy(N);
  }
  show();

  function shatter(n = SH, spread = HOLE_R) {
    shards.visible = true; shardT = 4;
    sp.forEach((s, i) => { if (i >= n) s.s = 0; });
    for (const s of sp.slice(0, n)) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * spread;
      s.p.copy(C); s.p.x += -N.z * Math.cos(a) * r; s.p.z += N.x * Math.cos(a) * r; s.p.y += Math.sin(a) * r;
      s.v.copy(N).multiplyScalar((n < SH ? -1 : Math.random() < 0.6 ? 1 : -1) * (4 + Math.random() * 10)); s.v.y += Math.random() * 6;
      s.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); s.s = 0.4 + Math.random() * 1.1;
    }
    flash = 0.6;
  }

  const v = new THREE.Vector3();
  return {
    get broken() { return hits >= HITS; },
    centre: C, normal: N,
    save() { return hits; },
    // The title screen shows the globe unbroken: no hole, teeth or crack (pass false to put them back).
    whole(on) {
      if (on) { group.visible = false; glass.uniforms.hole.value.w = 0; }
      else { group.visible = true; glass.uniforms.hole.value.w = hits >= HITS ? HOLE_R : 0; }
    },
    restore(n) { hits = Math.min(HITS, Math.max(0, Math.floor(n ?? 0))); show(); },
    // Is this spot lined up with the hole (radius r of room to spare)?
    inHole(p, r = 0) {
      if (hits < HITS) return false;
      v.subVectors(p, C); const along = v.dot(N); v.addScaledVector(N, -along);
      return v.length() < HOLE_R - r && Math.abs(along) < 40;
    },
    // The sleigh's nose at p, dashing or not. Returns true when it rammed the crack.
    ram(p, dashing) {
      if (hits >= HITS || cool > 0 || !dashing) return false;
      // Anywhere on the crack counts, as long as the sled (team out front) is pressed up against the glass there.
      v.subVectors(p, C); const along = v.dot(N); v.addScaledVector(N, -along);
      if (along < -14 || v.length() > Math.max(9, plane.scale.x * 0.6)) return false;
      hits++; cool = 1;
      if (hits >= HITS) { playHugeCrack(); playGlassBreak(); shatter(); } else { playBigThud(0.55); playGlassBreak(); shatter(18, hits * 6); } // every hit: chips fly and the crack spreads
      show();
      return true;
    },
    update(dt) {
      cool = Math.max(0, cool - dt);
      if (flash > 0) { flash = Math.max(0, flash - dt); const k = 1 + flash * 0.4; plane.scale.x = plane.scale.y = (hits >= HITS ? HOLE_R * 3.4 : [12, 26, 40][hits]) * k; mat.opacity = 0.95; }
      if (shardT <= 0) return;
      shardT -= dt;
      sp.forEach((s, i) => {
        s.v.y -= 14 * dt; s.p.addScaledVector(s.v, dt); s.r.x += dt * 5; s.r.y += dt * 4;
        if (s.p.y < 0.1 && Math.hypot(s.p.x, s.p.z) < ROOM.floorRadius) { s.p.y = 0.1; s.v.set(0, 0, 0); }
        shards.setMatrixAt(i, mx.compose(s.p, q.setFromEuler(s.r), sc.setScalar(s.s * Math.min(1, shardT))));
      });
      shards.instanceMatrix.needsUpdate = true;
      if (shardT <= 0) shards.visible = false;
    },
  };
}
