import * as THREE from 'three';

// Santa himself, shared by the one in the sleigh (santa.js) and the one who sits down to dinner (santadinner.js).

export function wobbly(geo, amount, seed) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 5 + seed) * Math.sin(v.y * 4 + seed * 2) + 0.5 * Math.sin(v.z * 6 + seed * 3);
    p.setXYZ(i, v.x * (1 + n * amount), v.y * (1 + n * amount), v.z * (1 + n * amount));
  }
  geo.computeVertexNormals();
  return geo;
}

// Canvas texture: base colour with lots of little strokes (fur, fabric, wood grain).
export function strokeTex(base, colors, count, len, w = 2, h = 256, horizontal = false) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = h;
  const g = cv.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 256, h);
  g.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    g.strokeStyle = colors[i % colors.length]; g.lineWidth = w * (0.6 + Math.random() * 0.8);
    const x = Math.random() * 256, y = Math.random() * h, a = horizontal ? (Math.random() - 0.5) * 0.2 : Math.PI / 2 + (Math.random() - 0.5) * 0.8;
    const l = len * (0.5 + Math.random());
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// His coat, belt and head, facing -z, put into `santa` (arms and legs are up to the caller). Returns the head group.
export function dressSanta({ mat, red, white, gold, black, skin, cheek, noseMat, eyeWhite, add, limb, noInk, K, V }, santa) {
  // Coat: a flared body shape, fur hem, black belt with a gold buckle, fur strip and buttons down the front.
  const coatPts = [[0.01, -0.02], [0.56, -0.02], [0.63, 0.25], [0.6, 0.55], [0.5, 0.85], [0.33, 1.02], [0.12, 1.08], [0.01, 1.08]].map(([r, y]) => new THREE.Vector2(r, y));
  K(add(wobbly(new THREE.LatheGeometry(coatPts, 20), 0.02, 3), red, 0, 0, 0, santa));
  add(new THREE.TorusGeometry(0.58, 0.08, 8, 24), white, 0, 0.02, 0, santa, Math.PI / 2);
  add(new THREE.CylinderGeometry(0.64, 0.645, 0.16, 24), black, 0, 0.36, 0, santa);
  const buckle = new THREE.Group(); buckle.position.set(0, 0.36, -0.645); santa.add(buckle);
  for (const [x, y, w, h] of [[0, 0.085, 0.26, 0.04], [0, -0.085, 0.26, 0.04], [-0.11, 0, 0.04, 0.21], [0.11, 0, 0.04, 0.21]]) add(new THREE.BoxGeometry(w, h, 0.04), gold, x, y, 0, buckle);
  noInk(add(new THREE.BoxGeometry(0.03, 0.12, 0.03), gold, 0, 0, -0.02, buckle));
  for (let i = 0; i < 4; i++) {
    const y = 0.5 + i * 0.13, r = 0.6 - i * 0.045;
    add(new THREE.SphereGeometry(0.075, 8, 6), white, 0, y, -r + 0.02, santa).scale.set(1, 1.1, 0.6);
  }
  add(new THREE.TorusGeometry(0.2, 0.07, 8, 16), white, 0, 1.06, -0.02, santa, Math.PI / 2); // fur collar
  // Head.
  const head = new THREE.Group();
  head.position.y = 1.38;
  santa.add(head);
  K(add(new THREE.SphereGeometry(0.33, 18, 14), skin, 0, 0, 0, head));
  for (const s of [-1, 1]) {
    add(new THREE.SphereGeometry(0.08, 10, 8), skin, s * 0.32, 0, 0.02, head).scale.set(0.6, 1, 1); // ears
    noInk(add(new THREE.SphereGeometry(0.075, 10, 8), cheek, s * 0.17, -0.06, -0.25, head)).scale.set(1, 0.8, 0.5);
    noInk(add(new THREE.SphereGeometry(0.06, 10, 8), eyeWhite, s * 0.11, 0.07, -0.28, head)).scale.set(1, 1.2, 0.5);
    noInk(add(new THREE.SphereGeometry(0.032, 8, 6), black, s * 0.11, 0.065, -0.31, head));
    noInk(add(new THREE.SphereGeometry(0.01, 6, 4), eyeWhite, s * 0.11 + 0.012, 0.08, -0.338, head));
    // Bushy white eyebrows.
    add(new THREE.CapsuleGeometry(0.035, 0.1, 4, 6), white, s * 0.12, 0.17, -0.27, head, 0, 0, Math.PI / 2 + s * 0.25);
    // Curly mustache lobes.
    add(wobbly(new THREE.CapsuleGeometry(0.06, 0.16, 4, 8), 0.05, s), white, s * 0.11, -0.12, -0.29, head, 0.2, 0, Math.PI / 2 - s * 0.4);
  }
  noInk(add(new THREE.SphereGeometry(0.075, 12, 10), noseMat, 0, -0.03, -0.33, head));
  // Big fluffy beard made of overlapping puffs around the jaw.
  for (const [x, y, z, r] of [[0, -0.32, -0.16, 0.2], [-0.17, -0.22, -0.13, 0.15], [0.17, -0.22, -0.13, 0.15], [-0.25, -0.08, -0.06, 0.11], [0.25, -0.08, -0.06, 0.11], [0, -0.48, -0.1, 0.13], [-0.1, -0.42, -0.14, 0.13], [0.1, -0.42, -0.14, 0.13]]) {
    add(wobbly(new THREE.SphereGeometry(r, 12, 9), 0.06, x * 10 + y), white, x, y, z, head);
  }
  noInk(add(new THREE.SphereGeometry(0.035, 8, 6), mat(0x6b1f1f), 0, -0.2, -0.3, head)).scale.set(1.4, 0.7, 0.6); // mouth
  // Floppy hat that bends back, with a fur brim and pompom.
  add(new THREE.TorusGeometry(0.31, 0.085, 8, 20), white, 0, 0.2, 0.02, head, Math.PI / 2 + 0.15);
  const hatPts = [V(0, 0.22, 0.03), V(0.02, 0.5, 0.08), V(0.1, 0.68, 0.22), V(0.25, 0.68, 0.38)];
  const radii = [0.3, 0.2, 0.11, 0.05];
  for (let i = 0; i < 3; i++) K(limb(hatPts[i], hatPts[i + 1], radii[i], radii[i + 1], red, head));
  const hatBase = hatPts[3];
  K(add(wobbly(new THREE.SphereGeometry(0.11, 10, 8), 0.08, 5), white, hatBase.x + 0.03, hatBase.y - 0.05, hatBase.z + 0.03, head));
  return head;
}
