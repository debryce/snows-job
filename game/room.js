import * as THREE from 'three';

// A snow-globe room (clear glass; the living room outside is in outside.js): the upper 70% of a sphere sitting on a flat round floor.
const R = 120;
const CY = 0.7 * 2 * R - R; // sphere centre height above the floor
const FLOOR_R = Math.sqrt(R * R - CY * CY);

export const ROOM = {
  radius: R,
  centerY: CY,
  floorRadius: FLOOR_R,
  height: CY + R,
  // Kept for code that still thinks in boxes: the square that fits on the floor.
  width: FLOOR_R * Math.SQRT2,
  depth: FLOOR_R * Math.SQRT2,
  // Horizontal radius of the dome wall at height y.
  radiusAt(y) { const d = y - CY; return Math.sqrt(Math.max(0, R * R - d * d)); },
  // Push a ground position (x, z) back inside the floor circle, keeping `margin` from the wall.
  clampFloor(v, margin = 0) {
    const max = FLOOR_R - margin, d = Math.hypot(v.x, v.z);
    if (d > max) { v.x *= max / d; v.z *= max / d; }
    return v;
  },
  randomFloor(margin = 0) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * (FLOOR_R - margin);
    return [Math.cos(a) * r, Math.sin(a) * r];
  },
  // Is a 3D point inside the dome (with margin)?
  contains(p, margin = 0) {
    return p.y >= margin && Math.hypot(p.x, p.y - CY, p.z) <= R - margin;
  },
  // Pull a 3D point back inside the dome.
  clampPoint(p, margin = 0) {
    p.y = Math.max(p.y, margin);
    const dx = p.x, dy = p.y - CY, dz = p.z, d = Math.hypot(dx, dy, dz), max = R - margin;
    if (d > max) { p.set(dx * max / d, CY + dy * max / d, dz * max / d); }
    return p;
  },
};

export function createRoom(scene) {
  const thetaMax = Math.acos(-CY / R);
  // Clear glass with a light blue tint, stronger at grazing angles so you can tell where the wall is.
  const glass = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, // both sides, so from outside the near glass (and a hole in it) shows too
    uniforms: { hole: { value: new THREE.Vector4(0, 0, 0, 0) }, holeN: { value: new THREE.Vector3(1, 0, 0) } }, // xyz: centre of a hole broken in the glass, w: its radius; holeN: out through it
    vertexShader: `
      varying vec3 p; varying vec3 n;
      void main() { p = (modelMatrix * vec4(position, 1.0)).xyz; n = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `
      varying vec3 p; varying vec3 n; uniform vec4 hole; uniform vec3 holeN;
      float tri(float x) { return abs(fract(x) - 0.5) * 2.0; }
      void main() {
        float rim = 0.0;
        if (hole.w > 0.0) {
          // A jagged, broken edge (the same shape as holeJag in globecrack.js), never smaller than hole.w.
          vec3 d = p - hole.xyz; vec3 U = normalize(cross(vec3(0.0, 1.0, 0.0), holeN)); vec3 V = cross(holeN, U);
          float a = atan(dot(d, V), dot(d, U)), t = a / 6.2831853;
          float jag = 0.13 * tri(t * 7.0 + 0.3) + 0.09 * tri(t * 13.0) + 0.06 * tri(t * 23.0 + 0.7) + 0.06 * (1.0 + sin(3.0 * a + 1.0));
          float r = hole.w * (1.0 + jag), dist = length(d);
          if (dist < r) discard;
          rim = 1.0 - smoothstep(0.0, 0.7, dist - r);
        }
        vec3 v = normalize(cameraPosition - p);
        float f = pow(1.0 - abs(dot(v, normalize(n))), 3.0);
        // A soft white highlight band, like light on curved glass.
        vec3 nn = normalize(n);
        float shine = smoothstep(0.9, 1.0, dot(nn, normalize(vec3(-0.5, -0.6, 0.4)))) * 0.5
                    + smoothstep(0.95, 1.0, dot(nn, normalize(vec3(0.6, -0.5, -0.3)))) * 0.35;
        // Faint vertical streaks of reflected light so the glass reads even far away.
        float a = atan(p.z, p.x);
        float streak = pow(0.5 + 0.5 * sin(a * 14.0 + p.y * 0.05), 12.0) * 0.12;
        float alpha = 0.28 + 0.5 * f + shine + streak;
        if (gl_FrontFacing) alpha *= 0.55; // the outer face, seen from outside: lighter, so it isn't doubled up
        gl_FragColor = vec4(mix(vec3(0.68, 0.83, 0.97), vec3(1.0), clamp(shine * 1.5 + streak * 2.0 + rim, 0.0, 1.0)), clamp(max(alpha, rim * 0.85), 0.0, 0.9));
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64, 0, Math.PI * 2, 0, thetaMax), glass);
  dome.position.y = CY; dome.userData.noMap = true; // the map shows the mantel round the globe, not its glass
  scene.add(dome);
  // A snow skirt right out to the glass, just under the ground, so the wooden stand never shows where the ground dips at the edge.
  const skirt = new THREE.Mesh(new THREE.RingGeometry(FLOOR_R - 14, FLOOR_R + 0.3, 128, 1),
    new THREE.MeshStandardMaterial({ color: 0xeef2f8, roughness: 1 }));
  skirt.rotation.x = -Math.PI / 2; skirt.position.y = -0.15;
  skirt.userData.noMap = true;
  scene.add(skirt);
  // Leaves the shaft under the igloo open: hole is { x, z, r } on the ground.
  function openSkirt(hole) {
    const s = new THREE.Shape().absarc(0, 0, FLOOR_R + 0.3, 0, Math.PI * 2);
    s.holes.push(new THREE.Path().absarc(0, 0, FLOOR_R - 14, 0, Math.PI * 2, true), new THREE.Path().absarc(hole.x, -hole.z, hole.r + 0.04, 0, Math.PI * 2, true)); // (laid flat, its y is -z)
    skirt.geometry.dispose(); skirt.geometry = new THREE.ShapeGeometry(s, 64);
  }
  return { glass, openSkirt };
}
