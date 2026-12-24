import * as THREE from 'three';

// Shared building bits for the snowman town: wobbly geometry, canvas textures, materials.

export function wobble(geo, amount, seed) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 2.1 + seed) * Math.sin(v.y * 1.7 + seed * 2) + 0.5 * Math.sin(v.z * 2.3 + seed * 3);
    p.setXYZ(i, v.x + n * amount, v.y + n * amount * 0.5, v.z + n * amount);
  }
  geo.computeVertexNormals();
  return geo;
}

export function tex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(...repeat);
  return t;
}

export const shade = (hex, k) => {
  const c = new THREE.Color(hex).multiplyScalar(k);
  return `rgb(${Math.min(255, c.r * 255) | 0},${Math.min(255, c.g * 255) | 0},${Math.min(255, c.b * 255) | 0})`;
};

export const packedSnowTex = tex(256, 256, (g, w, h) => {
  g.fillStyle = '#edf5fa'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 20; i++) {
    const y = Math.random() * h;
    g.strokeStyle = 'rgba(120,165,200,0.08)'; g.lineWidth = 2 + Math.random() * 4;
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= w; x += 24) g.lineTo(x, y + Math.sin(x * 0.04 + i) * 5);
    g.stroke();
  }
}, [4, 4]);

// Texture coordinates from position (projected along each face's main axis), so a texture keeps the
// same size and direction on every wall, floor and ceiling no matter how long the piece is.
export function worldUV(geo, size = 2.5) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = [];
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ay >= ax && ay >= az) uv.push(x / size, z / size);
    else if (ax >= az) uv.push(z / size, y / size);
    else uv.push(x / size, y / size);
  }
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

export const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });


// A crooked twig stuck in the snow with a little Christmas bulb on top (instead of a light string).
const stickM = new THREE.MeshStandardMaterial({ color: 0x5b3a22, roughness: 1 });
export function bulbStick(len, seed, color) {
  const g = new THREE.Group();
  const rnd = (k) => { const s = Math.sin(seed * 91.7 + k * 37.1) * 43758.5; return s - Math.floor(s) - 0.5; };
  const pts = [];
  for (let i = 0; i <= 4; i++) pts.push(new THREE.Vector3(rnd(i) * 0.1 * (i ? 1 : 0), i / 4 * len, rnd(i + 9) * 0.1 * (i ? 1 : 0)));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.035, 5), stickM));
  // One little side twig.
  const b = pts[2], tw = [b.clone(), b.clone().add(new THREE.Vector3(0.18 * Math.sign(rnd(3) || 1), 0.16, rnd(4) * 0.2))];
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tw), 3, 0.018, 4), stickM));
  // Green socket and the glowing bulb pointing up.
  const top = pts[4];
  const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.1, 8), new THREE.MeshStandardMaterial({ color: 0x1f6b34 }));
  sock.position.copy(top).y += 0.03;
  g.add(sock);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.4 }));
  bulb.scale.y = 1.6;
  bulb.position.copy(top).y += 0.17;
  bulb.userData.noInk = true;
  g.add(bulb);
  return g;
}

// A slightly crooked stick rail from a to b (Vector3s), for twig fences.
export function stickRail(a, b, seed, r = 0.03) {
  const rnd = (k) => { const s = Math.sin(seed * 57.3 + k * 19.7) * 43758.5; return s - Math.floor(s) - 0.5; };
  const pts = [];
  for (let i = 0; i <= 4; i++) {
    const p = a.clone().lerp(b, i / 4);
    if (i && i < 4) p.add(new THREE.Vector3(rnd(i) * 0.06, rnd(i + 5) * 0.06 - Math.sin(i / 4 * Math.PI) * 0.03, rnd(i + 9) * 0.06));
    pts.push(p);
  }
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, r, 5), stickM);
}
