import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The carrot tree that grows where Jebediah's carrot was planted: a braided carrot trunk, arching carrot branches,
// feathery carrot-top leaves and little carrots hanging from the branches. It glows very slightly.
// It grows the way real trees do in a time-lapse: everything lengthens from its tips. A small carrot carries its
// leaves up on its growing point, slowly at first, then in a spurt; each branch buds once the tip has passed that height
// and reaches outward with its own leaves at its end; the older wood behind thickens; last, the carrots swell.
// Every part carries its own growth timing, so the whole tree is just 5 draw calls (4 colours + ink outlines).
// Built the first time it's needed (not on startup).
export function createCarrotTree(scene) {
  const root = new THREE.Group(); root.name = 'Carrot tree'; root.userData.anyZone = true; root.userData.noMap = true; root.visible = false;
  scene.add(root);
  const uniforms = { uGrow: { value: 0 }, uInk: { value: 0.035 } };
  let built = false;
  // The growing points: 0 = the trunk's top, then one per branch. Each has its curve and when it grows (from, to).
  const TIPS = 8, tips = [];
  uniforms.uTip = { value: Array.from({ length: TIPS }, () => new THREE.Vector3()) }; // how far each still is from its final spot
  const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const unsmooth = (y) => 0.5 - Math.sin(Math.asin(1 - 2 * Math.min(1, Math.max(0, y))) / 3);
  const reachedAt = (tip, u) => tip.from + (tip.to - tip.from) * unsmooth(u); // when a tip gets to u along its curve

  function build() {
    built = true;
    const carrotTex = (() => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 256;
      const g = c.getContext('2d'); g.fillStyle = '#ee7a22'; g.fillRect(0, 0, 64, 256);
      let sd = 3; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      for (let y = 8; y < 256; y += 14 + rnd() * 10) { g.strokeStyle = 'rgba(160,70,15,.7)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(rnd() * 20, y); g.quadraticCurveTo(32, y + 4, 44 + rnd() * 20, y + rnd() * 3); g.stroke(); }
      for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,${150 + rnd() * 60},80,.25)`; g.fillRect(rnd() * 64, rnd() * 256, 2, 3); }
      const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = THREE.RepeatWrapping; return tx;
    })();
    const grow = (m) => {
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uGrow = uniforms.uGrow; sh.uniforms.uInk = uniforms.uInk; sh.uniforms.uTip = uniforms.uTip;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nattribute vec3 aPivot;\nattribute vec3 aGrow;\nattribute float aTip;\nuniform vec3 uTip[8];\nuniform float uGrow;\nuniform float uInk;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            float gx = clamp((uGrow - aGrow.x) / (aGrow.y - aGrow.x), 0.0, 1.0);
            float gy = aGrow.z > 0.5 ? sqrt(gx) : gx * gx * (3.0 - 2.0 * gx); // leaves and carrots ease open, branches fill out soon after their tip
            float late = smoothstep(0.6, 0.9, uGrow); // from here on everything settles into the finished tree's shape
            vec3 pivot = aPivot;
            if (aGrow.z > 1.5) {
              // The trunk grows as a carrot: thick, with a round shoulder at the top, narrower down at the soil.
              float topY = 7.0 + uTip[0].y, below = max(0.0, topY - aPivot.y);
              float c = 1.0 - min(1.0, below / max(0.001, min(0.5, topY)));
              gy = mix(0.25, 1.0, min(1.0, uGrow / 0.95));
              gy *= mix(mix(0.5, 1.0, min(1.0, aPivot.y / max(0.001, topY))), 1.0, late); // the taper
              gy *= mix(sqrt(max(0.0, 1.0 - c * c)), 1.0, late); // the shoulder
              transformed.y = min(transformed.y, topY); pivot.y = min(pivot.y, topY); // what hasn't grown yet waits inside the top
            }
            transformed = pivot + (transformed - pivot) * gy; // wood ahead of the tip has no thickness, so it stays unseen
            if (aTip > -0.5) transformed += uTip[int(aTip + 0.5)]; // leaves carried along on a growing tip
            if (abs(aTip) < 0.5) transformed.y -= 0.45 * gy * (1.0 - late); // the top leaves sit right on the carrot's shoulder
            // The gentle circling sway growing plants have in a time-lapse, dying down as the tree firms up.
            float sway = 0.035 * max(0.0, transformed.y) * (1.0 - uGrow) * smoothstep(0.0, 0.1, uGrow);
            transformed.x += sin(uGrow * 45.0) * sway; transformed.z += cos(uGrow * 37.0) * sway;
            ${m.side === THREE.BackSide ? 'transformed += normalize(normal) * uInk * min(1.0, gy * 3.0);' : ''}`);
      };
      return m;
    };
    const mats = {
      orange: grow(new THREE.MeshStandardMaterial({ map: carrotTex, roughness: 0.65, emissive: 0xff6a10, emissiveMap: carrotTex, emissiveIntensity: 0.22 })),
      leaf: grow(new THREE.MeshStandardMaterial({ color: 0x4e9b36, emissive: 0x4e9b36, emissiveIntensity: 0.15, roughness: 0.8, flatShading: true })),
      dark: grow(new THREE.MeshStandardMaterial({ color: 0x356f26, emissive: 0x356f26, emissiveIntensity: 0.15, roughness: 0.8, flatShading: true })),
      light: grow(new THREE.MeshStandardMaterial({ color: 0x6cbf45, emissive: 0x6cbf45, emissiveIntensity: 0.15, roughness: 0.8, flatShading: true })),
    };
    const ink = grow(new THREE.MeshBasicMaterial({ color: 0x141414, side: THREE.BackSide }));
    const parts = { orange: [], leaf: [], dark: [], light: [] };
    const m4 = new THREE.Matrix4();
    // One part: geometry placed by matrix, growing about `pivot` (a point, or one per vertex as an array).
    // g = [from, to] (or one pair per vertex as an array), wood = 1 for branches and roots, 2 for the trunk, tip = the growing tip it rides on.
    const add = (geo, key, matrix, pivot, g, { wood = 0, tip = -1 } = {}) => {
      const n0 = geo.attributes.position.count, pv = new Float32Array(n0 * 3), gr = new Float32Array(n0 * 3);
      for (let i = 0; i < n0; i++) {
        const p = Array.isArray(pivot) ? pivot[i] : pivot, w = Array.isArray(g[0]) ? g[i] : g;
        pv.set([p.x, p.y, p.z], i * 3); gr.set([w[0], w[1], wood], i * 3);
      }
      geo = geo.clone();
      geo.setAttribute('aPivot', new THREE.BufferAttribute(pv, 3));
      geo.setAttribute('aGrow', new THREE.BufferAttribute(gr, 3));
      geo.setAttribute('aTip', new THREE.BufferAttribute(new Float32Array(n0).fill(tip), 1));
      if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n0 * 2), 2));
      if (geo.index) geo = geo.toNonIndexed();
      geo.applyMatrix4(matrix);
      for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'aPivot', 'aGrow', 'aTip'].includes(k)) geo.deleteAttribute(k);
      parts[key].push(geo);
    };
    // A tube that lengthens from its tip: each ring appears as the tip gets there, then thickens for `dur`.
    // axis: what it thickens around (its own middle unless given).
    const addWood = (curve, r0, r1, segs, radial, tip, dur, axis = null) => {
      const pv = [], g = [];
      for (let i = 0; i <= segs; i++) {
        const u = i / segs, at = curve.getPointAt(u), p = axis ? axis(at) : at, b = Math.min(0.96, reachedAt(tip, axis ? at.y / 7 : u));
        for (let j = 0; j <= radial; j++) { pv.push(p); g.push([b, Math.min(1, b + dur)]); }
      }
      add(taperTube(curve, r0, r1, segs, radial), 'orange', new THREE.Matrix4(), pv, g, { wood: axis ? 2 : 1 });
    };
    const wob = (geo, amt, seed) => {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const n = Math.sin(x * 7 + seed) * Math.sin(z * 6 + seed * 2) + Math.sin(y * 9 + seed * 3) * 0.5; p.setXYZ(i, x + n * amt, y + n * amt * 0.6, z + n * amt); }
      geo.computeVertexNormals(); return geo;
    };
    const taperTube = (curve, r0, r1, segs = 32, radial = 10) => {
      const geo = new THREE.TubeGeometry(curve, segs, 1, radial, false), p = geo.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
      for (let i = 0; i <= segs; i++) {
        const u = i / segs, r = r0 + (r1 - r0) * u; curve.getPointAt(u, c);
        for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j; v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c); p.setXYZ(k, v.x, v.y, v.z); }
      }
      geo.computeVertexNormals(); return geo;
    };
    // A frond: a stem with feathery leaflets either side, given a little thickness so it can be inked.
    const frondShape = new THREE.Shape(); frondShape.moveTo(0, 0);
    for (let k = 0; k <= 7; k++) { const y = k / 7 * 2.2, w = 0.3 * Math.sin(k / 7 * Math.PI) + 0.05; frondShape.lineTo(w, y); frondShape.lineTo(w * 0.35, y + 0.12); }
    for (let k = 7; k >= 0; k--) { const y = k / 7 * 2.2, w = 0.3 * Math.sin(k / 7 * Math.PI) + 0.05; frondShape.lineTo(-w * 0.35, y + 0.12); frondShape.lineTo(-w, y); }
    const frond = new THREE.ExtrudeGeometry(frondShape, { depth: 0.05, bevelEnabled: false }).translate(0, 0, -0.025);
    const q = new THREE.Quaternion(), e = new THREE.Euler(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3();
    const crown = (pos, size, n, spin, pivot, g, tip = -1) => {
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + (i % 2) * 0.2 + spin, fs = size * (0.8 + (i % 3) * 0.15);
        e.set(-0.25 - (i % 5) * 0.2, a, 0, 'YXZ'); q.setFromEuler(e);
        add(frond, i % 4 === 0 ? 'dark' : i % 3 === 0 ? 'light' : 'leaf', m4.compose(pos, q, s3.setScalar(fs)), pivot, g, { tip });
      }
    };
    // Trunk: three carrot strands braided round each other, one thin stem at first.
    const trunk = { curve: new THREE.LineCurve3(new THREE.Vector3(), new THREE.Vector3(0, 7, 0)), from: 0, to: 0.62 };
    tips.push(trunk);
    for (let s = 0; s < 3; s++) {
      const a0 = s / 3 * Math.PI * 2, pts = [];
      for (let i = 0; i <= 12; i++) { const v = i / 12, a = a0 + v * Math.PI * 1.4, r = 0.32 * (1 - v * 0.4); pts.push(new THREE.Vector3(Math.cos(a) * r, v * 7, Math.sin(a) * r)); }
      addWood(new THREE.CatmullRomCurve3(pts), 0.42, 0.26, 48, 10, trunk, 0.85, (p) => new THREE.Vector3(0, p.y, 0));
      // Root: creeping out from the trunk's foot and down into the soil once there is a sapling to hold up.
      const ra = a0 + 0.5, dir = (d, y) => new THREE.Vector3(Math.cos(ra) * d, y, Math.sin(ra) * d);
      addWood(new THREE.CatmullRomCurve3([dir(0.1, 0.9), dir(0.9, 0.3), dir(1.7, 0.05), dir(2.2, -0.3)]), 0.3, 0.05, 16, 8, { from: 0.4, to: 0.8 }, 0.4);
    }
    // The seedling's leaves, carried up on top of the stem and opening wider all the way.
    const top7 = new THREE.Vector3(0, 7, 0);
    crown(new THREE.Vector3(0, 7.6, 0), 2.6, 22, 0, top7, [-0.05, 0.9], 0);
    crown(new THREE.Vector3(0, 7.2, 0), 1.8, 14, 0.3, top7, [-0.05, 0.8], 0);
    // Branches arching out of the top of the braid, each with its own leaves and carrots hanging along it.
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2 + 0.4, reach = 3 + (i % 2) * 0.8, y0 = 5.6 + (i % 3) * 0.5;
      const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const at = (d, h) => new THREE.Vector3(dir.x * d, y0 + h, dir.z * d);
      const curve = new THREE.CatmullRomCurve3([at(0, 0), at(reach * 0.4, 1.1), at(reach * 0.8, 1.5), at(reach, 1.3)]);
      const from = reachedAt(trunk, y0 / 7) + 0.01 + (i % 4) * 0.012, tip = { curve, from, to: from + 0.3 }, n = tips.push(tip) - 1;
      addWood(curve, 0.2, 0.08, 24, 8, tip, 0.3);
      // Leaves at its end: a small bud that opens as the branch carries it outward.
      const end = curve.getPointAt(1);
      crown(at(reach, 1.4), 1.5, 18, -a, end, [from, from + 0.42], n);
      crown(at(reach - 0.5, 1.1), 0.9, 10, -a + 0.4, end, [from + 0.05, from + 0.42], n);
      // Carrots hanging from the branch on short stems, each with a tiny leafy top where it joins.
      for (let k = 0; k < 5; k++) {
        const u = Math.min(0.98, 0.42 + k * 0.13), P = curve.getPointAt(u), sc = 0.7 + (k % 3) * 0.15;
        const b = Math.min(0.84, Math.max(0.7, reachedAt(tip, u) + 0.06) + ((i * 3 + k) % 5) * 0.015), cg = [b, Math.min(1, b + 0.18)];
        P.y -= 0.05;
        add(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 5), 'dark', m4.makeTranslation(P.x, P.y - 0.18, P.z), P, cg);
        const top = new THREE.Vector3(P.x, P.y - 0.4, P.z);
        add(wob(new THREE.ConeGeometry(0.16, 0.8, 8), 0.02, i * 5 + k), 'orange', m4.compose(p3.set(top.x, top.y - 0.4 * sc, top.z), q.setFromEuler(e.set(Math.PI, i + k, 0)), s3.setScalar(sc)), P, cg);
        crown(top, 0.14, 4, i + k, P, cg);
      }
    }
    for (const [key, list] of Object.entries(parts)) {
      const mesh = new THREE.Mesh(mergeGeometries(list), mats[key]); mesh.userData.noInk = true; mesh.frustumCulled = false; root.add(mesh);
    }
    const all = Object.values(parts).flat();
    const inkMesh = new THREE.Mesh(mergeGeometries(all), ink); inkMesh.userData.noInk = true; inkMesh.frustumCulled = false; root.add(inkMesh);
    for (const g of all) g.dispose();
  }

  return {
    root,
    // k: 0 = nothing, 1 = full grown.
    grow(k, at) {
      if (k > 0 && !built) build();
      root.visible = k > 0.001;
      if (at) root.position.copy(at);
      uniforms.uGrow.value = k;
      tips.forEach((tip, i) => { // where each growing tip is now, compared with where it ends up
        const v = uniforms.uTip.value[i];
        tip.curve.getPointAt(smooth(tip.from, tip.to, k), v).sub(tip.end ??= tip.curve.getPointAt(1));
      });
    },
  };
}
