import * as THREE from 'three';
import { PointLight, setUpScene, compileScene } from './gfx.js';
import { outlineHeld } from './hand.js';
import { bake } from './bake.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { flameTexture } from './firepit.js';

// The living room outside the snow globe: a fireplace with the globe on its mantel,
// a decorated Christmas tree with gifts, a window and a wooden floor. Built at real size in metres and drawn
// in its own pass behind the globe, seen from a camera that shrinks the player down to snow-globe size.
const tmpV = new THREE.Vector3();
const SCALE = 1000; // globe units per metre (globe radius 120 units = 12 cm)
const MANTEL_TOP = 1.24;
const GLOBE = new THREE.Vector3(0, MANTEL_TOP + 0.03, -2.62); // right at the front edge of the mantel // where the globe's snow floor sits

function wobble(geo, amount, seed) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 9 + seed) * Math.sin(v.y * 7 + seed * 2) + 0.5 * Math.sin(v.z * 11 + seed * 3);
    p.setXYZ(i, v.x + n * amount, v.y + n * amount * 0.5, v.z + n * amount);
  }
  geo.computeVertexNormals();
  return geo;
}

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

export function createOutside() {
  const scene = new THREE.Scene();
  setUpScene(scene).occlusion = false;
  scene.background = new THREE.Color(0xf3ecd2);
  const camera = new THREE.PerspectiveCamera(75, 1, 0.001, 40); // near enough that the globe base isn't clipped open when standing at the glass
  camera.rotation.order = 'YXZ';

  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x6b5038, 1.3));
  const lamp = new THREE.DirectionalLight(0xfff0d8, 1.2);
  lamp.position.set(2, 4, 3);
  scene.add(lamp);

  const props = new THREE.Group(); // things that get ink outlines
  scene.add(props);
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });
  const box = (w, h, d, m, x, y, z, parent = props) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    parent.add(b);
    return b;
  };

  // --- Room shell: wood floor, cream walls, ceiling ---
  const W = 4.4, D = 4.4, H = 2.9, CZ = -0.8; // room spans x -2.2..2.2, z -3..1.4
  const planks = canvasTex(512, 512, (g, w, h) => {
    for (let i = 0; i < 8; i++) {
      const y = i * 64;
      g.fillStyle = `hsl(28, 45%, ${36 + ((i * 37) % 9) - 4}%)`;
      g.fillRect(0, y, w, 64);
      g.strokeStyle = 'rgba(40,20,8,0.25)';
      for (let k = 0; k < 6; k++) {
        g.beginPath(); g.moveTo(0, y + 8 + k * 9);
        for (let x = 0; x <= w; x += 32) g.lineTo(x, y + 8 + k * 9 + Math.sin(x * 0.03 + i + k) * 2);
        g.stroke();
      }
      g.fillStyle = 'rgba(30,15,5,0.7)';
      g.fillRect(0, y, w, 3);
      const off = (i * 173) % w;
      g.fillRect(off, y, 3, 64);
    }
  }, [6, 6]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat(0xffffff, { map: planks }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = CZ;
  scene.add(floor);
  const wallTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#efe3c2'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) { g.fillStyle = 'rgba(180,150,100,0.12)'; g.fillRect(x, 0, 14, h); }
  }, [8, 3]);
  const wallMat = mat(0xffffff, { map: wallTex, side: THREE.DoubleSide });
  const wall = (w, x, z, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), wallMat);
    m.position.set(x, H / 2, z); m.rotation.y = ry; scene.add(m);
  };
  wall(W, 0, -3, 0); wall(W, 0, CZ + D / 2, Math.PI); wall(D, -W / 2, CZ, Math.PI / 2); wall(D, W / 2, CZ, -Math.PI / 2);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), mat(0xf6f0de, { side: THREE.DoubleSide }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, CZ); scene.add(ceil);
  // Skirting boards
  const skirt = mat(0x5a3a22);
  box(W, 0.1, 0.03, skirt, 0, 0.05, -2.98); box(0.03, 0.1, D, skirt, -W / 2 + 0.02, 0.05, CZ); box(0.03, 0.1, D, skirt, W / 2 - 0.02, 0.05, CZ);
  box(W, 0.1, 0.03, skirt, 0, 0.05, CZ + D / 2 - 0.02);

  // --- A warm ceiling light over the middle of the room ---
  const ceilingLight = new THREE.Group();
  ceilingLight.position.set(0, H - 0.03, -0.55);
  props.add(ceilingLight);
  const agedBrass = mat(0x9a7436, { roughness: 0.35, metalness: 0.65 });
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.07, 16), agedBrass);
  canopy.position.y = -0.035; ceilingLight.add(canopy);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 8), mat(0x33271d));
  cord.position.y = -0.2; ceilingLight.add(cord);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.24, 20, 1, true),
    mat(0xe4c26d, { side: THREE.DoubleSide, roughness: 0.55 }));
  shade.position.y = -0.39; ceilingLight.add(shade);
  // An open shade's ink shell sits right on its inner face and flickers, so it gets a drawn rim instead.
  shade.userData.noInk = true;
  const shadeRim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.008, 6, 32), new THREE.MeshBasicMaterial({ color: 0x141414 }));
  shadeRim.rotation.x = Math.PI / 2; shadeRim.position.y = -0.51; shadeRim.userData.noInk = true; ceilingLight.add(shadeRim);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10),
    mat(0xffe6a3, { emissive: 0xffc85a, emissiveIntensity: 2 }));
  bulb.position.y = -0.43; ceilingLight.add(bulb);
  const ceilingGlow = new PointLight(0xffd99a, 2.2, 5.5, 1.5);
  ceilingGlow.position.set(0, -0.5, 0); ceilingLight.add(ceilingGlow);

  // A soft oval rug leaves the route from the globe to the door visually open.
  const rug = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.018, 48), mat(0x8e3030, { roughness: 1 }));
  rug.position.set(-0.15, 0.012, -0.35); rug.scale.z = 0.66; props.add(rug);
  const rugInset = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.035, 6, 48), mat(0xe4bd6d, { roughness: 1 }));
  rugInset.rotation.x = Math.PI / 2; rugInset.scale.y = 0.66; rugInset.position.set(-0.15, 0.027, -0.35); props.add(rugInset);

  // --- Reading corner: an upholstered chair, little table, books and a mug ---
  const chair = new THREE.Group();
  // In the corner between the fireplace wall and the window wall, angled toward the room.
  chair.position.set(1.62, 0, -2.38);
  chair.rotation.y = 2.42;
  props.add(chair);
  const upholstery = mat(0x315e58, { roughness: 0.95 });
  const cushion = mat(0x3f766d, { roughness: 0.95 });
  box(0.78, 0.16, 0.7, upholstery, 0, 0.45, 0, chair);
  box(0.68, 0.16, 0.58, cushion, 0, 0.57, -0.03, chair).rotation.x = -0.04;
  const chairBack = box(0.78, 0.82, 0.17, upholstery, 0, 0.85, 0.28, chair);
  chairBack.rotation.x = 0.08;
  box(0.16, 0.43, 0.72, upholstery, -0.4, 0.62, 0, chair);
  box(0.16, 0.43, 0.72, upholstery, 0.4, 0.62, 0, chair);
  const legMat = mat(0x4c301e);
  // Turned, tapered legs that run right up into the bottom of the seat base (which starts at y 0.37).
  for (const [x, z] of [[-0.31, -0.25], [0.31, -0.25], [-0.31, 0.25], [0.31, 0.25]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.024, 0.41, 10), legMat);
    leg.position.set(x, 0.195, z); chair.add(leg);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 10), legMat);
    collar.position.set(x, 0.3, z); chair.add(collar);
  }
  // A plump square throw pillow: puffed in the middle, thin pinched edges, corners pulled out a little,
  // in a red and cream plaid with a gold piping seam and little tassels at the corners.
  const plaid = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#efe2c4'; g.fillRect(0, 0, w, h);
    for (const [c, a, size] of [['#a8262b', 0.55, 22], ['#7a1c20', 0.45, 8], ['#2f5a3a', 0.35, 4]]) {
      g.fillStyle = c; g.globalAlpha = a;
      for (let i = 0; i < w; i += 32) { g.fillRect(i + 5, 0, size, h); g.fillRect(0, i + 5, w, size); }
    }
    g.globalAlpha = 1; g.strokeStyle = 'rgba(255,255,255,0.35)'; g.setLineDash([2, 3]);
    for (let i = 0; i < w; i += 32) { g.beginPath(); g.moveTo(i + 16, 0); g.lineTo(i + 16, h); g.moveTo(0, i + 16); g.lineTo(w, i + 16); g.stroke(); }
  }, [2, 2]);
  const pillowGeo = new THREE.BoxGeometry(1, 1, 1, 18, 18, 6);
  {
    const p = pillowGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i) * 2, y = p.getY(i) * 2, z = p.getZ(i);
      const puff = (1 - x ** 4) * (1 - y ** 4);
      z = z * (0.12 + 0.88 * Math.sqrt(Math.max(0, puff)));
      const ox = x; // edges sag in toward the middle, so the corners poke out
      x *= 1 - 0.09 * (1 - y * y); y *= 1 - 0.09 * (1 - ox * ox);
      p.setXYZ(i, x * 0.5, y * 0.5, z);
    }
    pillowGeo.computeVertexNormals();
  }
  const pillow = new THREE.Group();
  pillow.position.set(0, 0.87, 0.1); pillow.rotation.set(0.14, 0, 0.07);
  chair.add(pillow);
  const pillowBody = new THREE.Mesh(pillowGeo, mat(0xffffff, { map: plaid, roughness: 1 }));
  pillowBody.scale.set(0.46, 0.42, 0.17);
  pillow.add(pillowBody);
  const piping = mat(0xd9a93a, { roughness: 0.6 });
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.06, 8), piping);
    tassel.position.set(sx * 0.235, sy * 0.215, 0); tassel.rotation.z = Math.atan2(sy, sx) - Math.PI / 2;
    pillow.add(tassel);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), piping);
    knot.position.set(sx * 0.222, sy * 0.202, 0); pillow.add(knot);
  }

  const sideTable = new THREE.Group();
  sideTable.position.set(1.84, 0, -1.55); // beside the chair, under the side window
  sideTable.rotation.y = 2.2;
  props.add(sideTable);
  const tableWood = mat(0x6a4328);
  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.08, 16), tableWood);
  tableTop.position.y = 0.55; sideTable.add(tableTop);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.48, 10), tableWood);
  pedestal.position.y = 0.29; sideTable.add(pedestal);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.06, 12), tableWood);
  foot.position.y = 0.03; sideTable.add(foot);
  const bookColors = [0x9d3028, 0x315b8a, 0x6b7b3b];
  for (let i = 0; i < 3; i++) {
    const book = box(0.28 - i * 0.025, 0.035, 0.19, mat(bookColors[i]), 0.02, 0.61 + i * 0.038, -0.02, sideTable);
    book.rotation.y = (i - 1) * 0.12;
  }
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.1, 12), mat(0xf1dfbd));
  mug.position.set(-0.13, 0.67, 0.1); sideTable.add(mug);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 12, Math.PI * 1.5), mat(0xf1dfbd));
  handle.position.set(-0.185, 0.67, 0.1); handle.rotation.y = Math.PI / 2; sideTable.add(handle);

  // --- A framed winter landscape on the wall opposite the tree's window wall ---
  {
    const art = canvasTex(256, 192, (g, w, h) => {
      const sky = g.createLinearGradient(0, 0, 0, h * 0.7);
      sky.addColorStop(0, '#22305e'); sky.addColorStop(1, '#c98a72');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(196, 44, 16, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 40; i++) g.fillRect((i * 97) % w, (i * 53) % (h * 0.5), 1.5, 1.5);
      const hill = (col, y0, amp, ph) => {
        g.fillStyle = col; g.beginPath(); g.moveTo(0, h);
        for (let x = 0; x <= w; x += 8) g.lineTo(x, y0 + Math.sin(x * 0.02 + ph) * amp);
        g.lineTo(w, h); g.fill();
      };
      hill('#8fa3c4', 118, 14, 1); hill('#d9e4f2', 140, 10, 3);
      for (const [x, y, s] of [[30, 140, 1], [52, 146, 0.8], [210, 138, 1.1], [232, 144, 0.75], [70, 150, 0.6]]) {
        g.fillStyle = '#24452f';
        for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(x, y - (46 - k * 12) * s); g.lineTo(x - (13 - k * 2) * s, y - (20 - k * 12) * s); g.lineTo(x + (13 - k * 2) * s, y - (20 - k * 12) * s); g.fill(); }
      }
      // Little cabin with a lit window and smoke.
      g.fillStyle = '#7a4a2c'; g.fillRect(118, 132, 40, 26);
      g.fillStyle = '#f4f8ff'; g.beginPath(); g.moveTo(112, 134); g.lineTo(138, 112); g.lineTo(164, 134); g.fill();
      g.fillStyle = '#ffcf5a'; g.fillRect(126, 140, 9, 8); g.fillStyle = '#3a2214'; g.fillRect(142, 142, 8, 16);
      g.strokeStyle = 'rgba(230,230,240,0.6)'; g.lineWidth = 3; g.beginPath(); g.moveTo(152, 118);
      g.bezierCurveTo(146, 100, 162, 92, 154, 74); g.stroke();
      g.fillStyle = '#f2f6fb'; g.fillRect(0, 168, w, h - 168);
      // Painterly dabs.
      for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`; g.fillRect(Math.random() * w, Math.random() * h, 4, 3); }
    });
    const painting = new THREE.Group();
    painting.position.set(-W / 2 + 0.03, 1.6, -0.8); painting.rotation.y = Math.PI / 2; painting.rotation.z = 0.012;
    props.add(painting);
    const canvasM = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.72), mat(0xffffff, { map: art, roughness: 0.9 }));
    canvasM.position.z = 0.03; painting.add(canvasM);
    const gilt = mat(0xc49a3a, { roughness: 0.35, metalness: 0.6 });
    const darkGilt = mat(0x7d5a1e, { roughness: 0.5, metalness: 0.4 });
    box(1.14, 0.09, 0.06, gilt, 0, 0.405, 0.03, painting); box(1.14, 0.09, 0.06, gilt, 0, -0.405, 0.03, painting);
    box(0.09, 0.9, 0.06, gilt, -0.525, 0, 0.03, painting); box(0.09, 0.9, 0.06, gilt, 0.525, 0, 0.03, painting);
    box(1.0, 0.025, 0.04, darkGilt, 0, 0.365, 0.045, painting); box(1.0, 0.025, 0.04, darkGilt, 0, -0.365, 0.045, painting);
    box(0.025, 0.75, 0.04, darkGilt, -0.485, 0, 0.045, painting); box(0.025, 0.75, 0.04, darkGilt, 0.485, 0, 0.045, painting);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const rosette = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), gilt);
      rosette.position.set(sx * 0.525, sy * 0.405, 0.06); painting.add(rosette);
    }
  }

  // --- A second picture above the mantel, between the two back-wall windows: a sleigh crossing the moon ---
  {
    const art = canvasTex(320, 200, (g, w, h) => {
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#0f1a3d'); sky.addColorStop(0.7, '#2c4a7c'); sky.addColorStop(1, '#6f8fb8');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 70; i++) g.fillRect((i * 131) % w, (i * 71) % (h * 0.6), 1.5, 1.5);
      const moon = g.createRadialGradient(205, 70, 10, 205, 70, 62);
      moon.addColorStop(0, 'rgba(255,248,215,1)'); moon.addColorStop(0.6, 'rgba(255,240,190,1)'); moon.addColorStop(0.62, 'rgba(255,240,190,0.25)'); moon.addColorStop(1, 'rgba(255,240,190,0)');
      g.fillStyle = moon; g.beginPath(); g.arc(205, 70, 62, 0, 7); g.fill();
      g.fillStyle = 'rgba(220,205,160,0.5)'; for (const [x, y, r] of [[190, 58, 7], [222, 84, 5], [212, 52, 4]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
      // Silhouette of a sleigh and a team of four crossing the moon.
      g.fillStyle = '#141a2e'; g.strokeStyle = '#141a2e'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(232, 86); g.lineTo(258, 86); g.quadraticCurveTo(262, 72, 254, 70); g.lineTo(240, 74); g.lineTo(236, 80); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(228, 92); g.quadraticCurveTo(246, 96, 262, 90); g.stroke();
      g.beginPath(); g.arc(250, 66, 5, 0, 7); g.fill();
      for (let i = 0; i < 4; i++) {
        const x = 214 - i * 20, y = 76 - i * 6;
        g.beginPath(); g.ellipse(x, y, 8, 3.5, -0.25, 0, 7); g.fill();
        g.beginPath(); g.moveTo(x - 7, y); g.lineTo(x - 11, y - 6); g.lineTo(x - 13, y - 9); g.stroke();
        g.beginPath(); g.moveTo(x - 12, y - 8); g.lineTo(x - 15, y - 12); g.moveTo(x - 12, y - 8); g.lineTo(x - 10, y - 13); g.stroke();
        for (const lx of [-5, 4]) { g.beginPath(); g.moveTo(x + lx, y + 2); g.lineTo(x + lx + (i % 2 ? 4 : -4), y + 8); g.stroke(); }
        g.beginPath(); g.moveTo(x + 8, y + 1); g.lineTo(x + 14, y + 2 + 4); g.stroke();
      }
      // Snowy hills, pines and a village with lit windows.
      const hill = (col, y0, amp, ph) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, y0 + Math.sin(x * 0.018 + ph) * amp); g.lineTo(w, h); g.fill(); };
      hill('#9fb3d3', 150, 10, 2); hill('#e8eef8', 168, 8, 0.5);
      for (const [x, y, s] of [[20, 168, 1], [44, 172, 0.8], [282, 166, 1.1], [304, 170, 0.8], [150, 172, 0.6]]) {
        g.fillStyle = '#1f3a2a';
        for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(x, y - (44 - k * 12) * s); g.lineTo(x - (12 - k * 2) * s, y - (18 - k * 12) * s); g.lineTo(x + (12 - k * 2) * s, y - (18 - k * 12) * s); g.fill(); }
      }
      for (const [x, y] of [[80, 160], [108, 164], [196, 162], [230, 166]]) {
        g.fillStyle = '#5a3a28'; g.fillRect(x, y, 22, 14);
        g.fillStyle = '#f4f8ff'; g.beginPath(); g.moveTo(x - 4, y + 2); g.lineTo(x + 11, y - 10); g.lineTo(x + 26, y + 2); g.fill();
        g.fillStyle = '#ffcf5a'; g.fillRect(x + 4, y + 5, 5, 5); g.fillRect(x + 13, y + 5, 5, 5);
      }
      for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`; g.fillRect(Math.random() * w, Math.random() * h, 4, 3); }
    });
    const pic = new THREE.Group();
    pic.position.set(0, 2.08, -2.97); pic.rotation.z = -0.01;
    props.add(pic);
    const canvasM = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.55), mat(0xffffff, { map: art, roughness: 0.9 }));
    canvasM.position.z = 0.03; pic.add(canvasM);
    const wood = mat(0x4a2a16, { roughness: 0.6 }), gold = mat(0xc49a3a, { roughness: 0.35, metalness: 0.6 });
    box(1.06, 0.09, 0.06, wood, 0, 0.32, 0.03, pic); box(1.06, 0.09, 0.06, wood, 0, -0.32, 0.03, pic);
    box(0.09, 0.73, 0.06, wood, -0.485, 0, 0.03, pic); box(0.09, 0.73, 0.06, wood, 0.485, 0, 0.03, pic);
    box(0.92, 0.02, 0.04, gold, 0, 0.285, 0.05, pic); box(0.92, 0.02, 0.04, gold, 0, -0.285, 0.05, pic);
    box(0.02, 0.59, 0.04, gold, -0.45, 0, 0.05, pic); box(0.02, 0.59, 0.04, gold, 0.45, 0, 0.05, pic);
    const plaque = box(0.16, 0.035, 0.012, gold, 0, -0.32, 0.065, pic); plaque.userData.noInk = true;
  }

  // --- Fireplace: red brick uprights and arch, a stone hearth and mantel, a sooty firebox with logs,
  // glowing coals and soft layered flames (the same look as the fireplaces inside the globe) ---
  const brickTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#5e2f22'; g.fillRect(0, 0, w, h); // mortar
    for (let r = 0; r < 8; r++) for (let x = -((r & 1) * 32); x < w; x += 64) {
      const sh = 0.8 + 0.2 * Math.sin(r * 7.3 + x * 0.13) + ((r * 5 + x) % 3) * 0.03;
      g.fillStyle = `rgb(${Math.round(150 * sh)},${Math.round(70 * sh)},${Math.round(48 * sh)})`;
      g.fillRect(x + 3, r * 32 + 3, 58, 26);
      g.fillStyle = 'rgba(255,200,160,.10)'; g.fillRect(x + 5, r * 32 + 5, 54, 4); // worn top edge
      g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x + 3, r * 32 + 24, 58, 5);
      for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(40,15,8,${0.15 + (k % 3) * 0.05})`; g.fillRect(x + 6 + ((k * 23 + r * 11) % 50), r * 32 + 8 + ((k * 7) % 16), 2, 2); }
    }
  });
  const brickMap = (rx, ry) => { const t = brickTex.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.needsUpdate = true; return t; };
  const brickPillar = mat(0xffffff, { map: brickMap(1, 3.5), roughness: 0.95 });
  const brickLintel = mat(0xffffff, { map: brickMap(2.5, 1), roughness: 0.95 });
  const stoneTex = canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#b9aa98'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { const v = 150 + Math.random() * 60; g.fillStyle = `rgba(${v},${v - 12},${v - 26},.5)`; g.fillRect(Math.random() * w, Math.random() * h, 3, 2); }
    g.strokeStyle = 'rgba(80,65,50,.55)'; g.lineWidth = 2;
    for (const x of [64, 150, 210]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 4, h); g.stroke(); }
  });
  const stone = mat(0xffffff, { map: stoneTex, roughness: 0.9 });
  const darkStone = mat(0x8c7767, { roughness: 1 });
  const soot = mat(0x140e0b, { roughness: 1 });
  const fireBrick = mat(0x3a1f17, { roughness: 1 });
  const surround = new THREE.Group();
  props.add(surround);
  const lumpBox = (w, h, d, m, x, y, z, seed, parent = surround) => {
    const b = new THREE.Mesh(wobble(new THREE.BoxGeometry(w, h, d, 3, 4, 2), 0.004, seed), m);
    b.position.set(x, y, z); parent.add(b); return b;
  };
  lumpBox(0.42, 1.06, 0.42, brickPillar, -0.76, 0.59, -2.8, 1);      // left upright
  lumpBox(0.42, 1.06, 0.42, brickPillar, 0.76, 0.59, -2.8, 2);       // right upright
  lumpBox(1.1, 0.3, 0.42, brickLintel, 0, 0.97, -2.8, 3);            // brick lintel
  for (const s of [-1, 1]) {                                          // stone caps and plinths on the uprights
    box(0.48, 0.07, 0.47, stone, s * 0.76, 1.1, -2.79, surround);
    box(0.48, 0.1, 0.47, darkStone, s * 0.76, 0.17, -2.79, surround);
  }
  // Mantel: a thick stone slab on a moulded edge and two corbels.
  box(2.3, 0.09, 0.52, stone, 0, MANTEL_TOP - 0.045, -2.75);
  box(2.2, 0.05, 0.46, darkStone, 0, MANTEL_TOP - 0.115, -2.77);
  for (const s of [-1, 1]) {
    const c = box(0.12, 0.14, 0.12, stone, s * 0.98, MANTEL_TOP - 0.2, -2.6);
    c.rotation.x = 0.18;
  }
  // Hearth: a raised stone step, slabs set in front, a darker inner floor.
  box(2.4, 0.12, 0.75, stone, 0, 0.06, -2.6);
  box(2.44, 0.02, 0.79, darkStone, 0, 0.005, -2.6);
  box(1.08, 0.015, 0.4, fireBrick, 0, 0.125, -2.8);
  // Firebox: sooty back and angled side walls, soot streaks above the opening.
  box(1.1, 0.85, 0.04, soot, 0, 0.55, -2.98);
  for (const s of [-1, 1]) { const w = box(0.04, 0.85, 0.36, fireBrick, s * 0.5, 0.55, -2.83); w.rotation.y = s * 0.35; }
  box(1.1, 0.05, 0.4, soot, 0, 0.82, -2.8).userData.noInk = true;
  // Iron grate holding the logs.
  const iron = mat(0x1c1c1e, { roughness: 0.45, metalness: 0.6 });
  box(0.7, 0.025, 0.025, iron, 0, 0.19, -2.7); box(0.7, 0.025, 0.025, iron, 0, 0.19, -2.86);
  for (let i = 0; i < 5; i++) box(0.022, 0.025, 0.2, iron, -0.3 + i * 0.15, 0.2, -2.78);
  for (const s of [-1, 1]) {
    box(0.025, 0.12, 0.025, iron, s * 0.33, 0.18, -2.69);
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), iron); fin.position.set(s * 0.33, 0.25, -2.69); props.add(fin);
  }
  // Logs: crossed split logs with pale cut ends and bark rings.
  const logM = mat(0x4a2716, { roughness: 1 });
  const endTex = canvasTex(64, 64, (g) => {
    g.fillStyle = '#c99a62'; g.fillRect(0, 0, 64, 64);
    g.strokeStyle = 'rgba(110,65,30,.7)'; g.lineWidth = 2;
    for (let r = 6; r < 32; r += 6) { g.beginPath(); g.arc(32, 32, r, 0, 7); g.stroke(); }
    g.strokeStyle = '#3a1f10'; g.lineWidth = 6; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.stroke();
  });
  const endM = mat(0xffffff, { map: endTex });
  for (const [x, y, z, ry, rz, len] of [[-0.12, 0.27, -2.78, 0.5, 0.12, 0.62], [0.12, 0.27, -2.76, -0.55, -0.1, 0.62], [0, 0.36, -2.84, 0.05, 0, 0.58]]) {
    const log = new THREE.Mesh(wobble(new THREE.CylinderGeometry(0.06, 0.07, len, 10, 3), 0.006, x * 10 + z), [logM, endM, endM]);
    log.rotation.set(0, ry, Math.PI / 2 + rz);
    log.position.set(x, y, z);
    props.add(log);
  }
  // Glowing coals in a bed under the logs.
  const coalM = mat(0x5b1708, { emissive: 0xe33b08, emissiveIntensity: 1.8 });
  const ashM = mat(0x2a2422, { roughness: 1 });
  for (let i = 0; i < 16; i++) {
    const c = new THREE.Mesh(new THREE.DodecahedronGeometry(0.025 + (i % 3) * 0.008, 0), i % 4 === 3 ? ashM : coalM);
    c.position.set(-0.3 + (i * 0.04) % 0.6 + Math.sin(i * 3.1) * 0.02, 0.22 + (i & 1) * 0.01, -2.74 - ((i * 7) % 5) * 0.03);
    c.rotation.set(i, i * 2, 0); c.userData.noInk = true;
    scene.add(c);
  }
  // Soft, layered flame sprites (red, orange, yellow), flickering in update().
  const fireTex = flameTexture();
  const flames = [];
  for (const [color, w, h, n] of [[0xe53935, 0.24, 0.46, 5], [0xfb8c00, 0.18, 0.36, 5], [0xfdd835, 0.11, 0.25, 4]]) {
    for (let i = 0; i < n; i++) {
      const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: fireTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      f.center.set(0.5, 0.02);
      const x = (i / Math.max(1, n - 1) - 0.5) * 0.36 + (Math.random() - 0.5) * 0.04, z = -2.78 + (Math.random() - 0.5) * 0.06;
      f.position.set(x, 0.24, z);
      scene.add(f);
      flames.push({ f, x, z, w: w * (0.75 + Math.random() * 0.4), h: h * (0.75 + Math.random() * 0.4), ph: Math.random() * 10, sp: 6 + Math.random() * 6 });
    }
  }
  const fireLight = new PointLight(0xff8a30, 2.5, 5, 1.5);
  fireLight.position.set(0, 0.45, -2.5);
  scene.add(fireLight);

  // --- Globe base on the mantel (the globe itself is drawn from inside) ---
  // A turned, lacquered wooden plinth: a stepped foot, a painted band of gold snowflakes and holly between
  // two gold beads, and a moulded lip the glass sits in. Ink is painted on as thin dark rings (no outline shell:
  // it would wrap around the tiny player's eyes). Merged into a few meshes; the top is flush with the globe's floor.
  {
    const g = new THREE.Group();
    g.position.set(GLOBE.x, GLOBE.y - 0.03, GLOBE.z);
    scene.add(g);
    const grain = canvasTex(512, 128, (c, w, h) => {
      c.fillStyle = '#4a2a16'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) {
        c.strokeStyle = `rgba(${Math.random() < 0.5 ? '28,14,6' : '120,70,38'},${0.25 + Math.random() * 0.3})`;
        c.lineWidth = 1 + Math.random() * 2;
        const x = Math.random() * w;
        c.beginPath(); c.moveTo(x, 0);
        for (let y = 0; y <= h; y += 16) c.lineTo(x + Math.sin(y * 0.05 + i) * 4, y);
        c.stroke();
      }
    }, [4, 1]);
    // Profile from the mantel (y 0) up to the floor of the globe (y 0.03), as [radius, height].
    const prof = [[0, 0], [0.1455, 0], [0.147, 0.0015], [0.1462, 0.0045], [0.1415, 0.0065], [0.138, 0.0075], [0.1352, 0.0095],
      [0.1338, 0.0105], [0.1215, 0.0235], [0.1192, 0.0248], [0.1212, 0.0262], [0.1178, 0.0275], [0.1125, 0.0289], [0.1102, 0.0293], [0, 0.0293]]; // the top stays just under the snow floor
    const lathe = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 96);
    g.add(new THREE.Mesh(lathe, mat(0xffffff, { map: grain, roughness: 0.35 })));
    // The painted band, just proud of the wood between the two beads.
    const band = canvasTex(1024, 128, (c, w, h) => {
      const grd = c.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, '#5a0f17'); grd.addColorStop(0.5, '#8e1c24'); grd.addColorStop(1, '#4a0b12');
      c.fillStyle = grd; c.fillRect(0, 0, w, h);
      c.lineCap = 'round';
      const flake = (x, y, r) => {
        c.strokeStyle = '#f2cf63'; c.lineWidth = 4;
        for (let k = 0; k < 6; k++) {
          const a = k * Math.PI / 3, ex = x + Math.cos(a) * r, ey = y + Math.sin(a) * r;
          c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey); c.stroke();
          for (const s of [-1, 1]) {
            const mx = x + Math.cos(a) * r * 0.55, my = y + Math.sin(a) * r * 0.55, b = a + s * 0.7;
            c.beginPath(); c.moveTo(mx, my); c.lineTo(mx + Math.cos(b) * r * 0.35, my + Math.sin(b) * r * 0.35); c.stroke();
          }
        }
        c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(x, y, 3.5, 0, Math.PI * 2); c.fill();
      };
      const holly = (x, y) => {
        for (const s of [-1, 1]) {
          c.save(); c.translate(x + s * 16, y); c.rotate(s * 0.35);
          c.fillStyle = '#2f7a3a'; c.strokeStyle = '#13240f'; c.lineWidth = 3;
          c.beginPath(); c.moveTo(-18, 0);
          for (let k = 0; k <= 6; k++) { const xx = -18 + k * 6; c.lineTo(xx, (k % 2 ? -9 : -4) + (k === 3 ? -2 : 0)); }
          for (let k = 6; k >= 0; k--) { const xx = -18 + k * 6; c.lineTo(xx, k % 2 ? 9 : 4); }
          c.closePath(); c.fill(); c.stroke(); c.restore();
        }
        c.fillStyle = '#e8262c'; c.strokeStyle = '#2a0608'; c.lineWidth = 2.5;
        for (const [bx, by] of [[-5, -4], [5, -4], [0, 5]]) { c.beginPath(); c.arc(x + bx, y + by, 6, 0, Math.PI * 2); c.fill(); c.stroke(); }
      };
      for (let i = 0; i < 4; i++) { flake(i * 256 + 64, h / 2, 34); holly(i * 256 + 192, h / 2); }
      // Gold pin-stripes and dark ink edges top and bottom.
      c.fillStyle = '#16090a'; c.fillRect(0, 0, w, 6); c.fillRect(0, h - 6, w, 6);
      c.fillStyle = '#e8c25a'; c.fillRect(0, 10, w, 3); c.fillRect(0, h - 13, w, 3);
    }, [3, 1]);
    const bandGeo = new THREE.CylinderGeometry(0.1219, 0.1345, 0.0128, 96, 1, true);
    bandGeo.translate(0, 0.017, 0);
    g.add(new THREE.Mesh(bandGeo, mat(0xffffff, { map: band, roughness: 0.25, metalness: 0.1 })));
    // Gold beads and dark ink rings, merged into one mesh each.
    const ring = (r, y, tube) => { const t = new THREE.TorusGeometry(r, tube, 8, 96); t.rotateX(Math.PI / 2); t.translate(0, y, 0); return t; };
    g.add(new THREE.Mesh(mergeGeometries([ring(0.1352, 0.0098, 0.0013), ring(0.1205, 0.0244, 0.0011), ring(0.1468, 0.0032, 0.0007)]),
      mat(0xe9bb45, { metalness: 0.7, roughness: 0.3 })));
    g.add(new THREE.Mesh(mergeGeometries([ring(0.1456, 0.0004, 0.0006), ring(0.1102, 0.0299, 0.0005), ring(0.1384, 0.0074, 0.0004), ring(0.1182, 0.0274, 0.0004)]),
      new THREE.MeshBasicMaterial({ color: 0x140a06 })));
  }

  // --- Holly garland draped along the front of the mantel: pine swags, holly leaves and red berries ---
  // Pieces are merged per material, each with its own small ink shell (merged too), so it stays cheap.
  {
    const inkM = new THREE.MeshBasicMaterial({ color: 0x141414, side: THREE.BackSide });
    const parts = { pine: [], pine2: [], leaf: [], berry: [], ink: [] };
    const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const put = (kind, geo, pos, rot, t = 0.004) => {
      if (geo.index) geo = geo.toNonIndexed();
      for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
      mm.compose(pos, q.setFromEuler(e.set(...rot)), new THREE.Vector3(1, 1, 1));
      geo.computeBoundingBox();
      const sz = geo.boundingBox.getSize(new THREE.Vector3()), c = geo.boundingBox.getCenter(new THREE.Vector3());
      const shell = geo.clone().translate(-c.x, -c.y, -c.z)
        .scale((sz.x + t * 2) / Math.max(sz.x, 1e-3), (sz.y + t * 2) / Math.max(sz.y, 1e-3), (sz.z + t * 2) / Math.max(sz.z, 1e-3))
        .translate(c.x, c.y, c.z);
      parts.ink.push(shell.applyMatrix4(mm));
      parts[kind].push(geo.applyMatrix4(mm));
    };
    // Three sagging swags across the front edge, hung from four holly clusters.
    const FZ = -2.485, TOP = MANTEL_TOP - 0.02, hangs = [-1.08, -0.36, 0.36, 1.08];
    const swagY = (x) => {
      for (let i = 0; i < 3; i++) if (x >= hangs[i] && x <= hangs[i + 1]) {
        const t = (x - hangs[i]) / (hangs[i + 1] - hangs[i]);
        return TOP - Math.sin(t * Math.PI) * 0.13;
      }
      return TOP;
    };
    let seed = 1;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let x = -1.08; x <= 1.08; x += 0.022) {
      // Bushy pine: little needle tufts poking out every which way.
      for (let k = 0; k < 2; k++) {
        const tuft = new THREE.ConeGeometry(0.014, 0.075, 5);
        put(rnd() < 0.5 ? 'pine' : 'pine2', tuft,
          new THREE.Vector3(x + (rnd() - 0.5) * 0.02, swagY(x) + (rnd() - 0.5) * 0.04, FZ + rnd() * 0.02),
          [(rnd() - 0.5) * 2.6, rnd() * 6, (rnd() - 0.5) * 3.2], 0.003);
      }
    }
    // Spiky holly leaf, flat with a little thickness.
    const leafShape = new THREE.Shape();
    leafShape.moveTo(0, 0);
    const pts = [[0.012, 0.012], [0.024, 0.016], [0.02, 0.03], [0.03, 0.04], [0.022, 0.052], [0.026, 0.066], [0.012, 0.07], [0, 0.09]];
    for (const [px, py] of pts) leafShape.lineTo(px, py);
    for (const [px, py] of pts.slice(0, -1).reverse()) leafShape.lineTo(-px, py);
    leafShape.closePath();
    const leafGeo = () => new THREE.ExtrudeGeometry(leafShape, { depth: 0.004, bevelEnabled: false }).scale(1.5, 1.5, 1);
    const cluster = (x, y, big) => {
      const n = big ? 5 : 3;
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i / (n - 1) - 0.5) * (big ? 3.4 : 2.4);
        put('leaf', leafGeo(), new THREE.Vector3(x, y, FZ + 0.03 + i * 0.002), [(rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5, a - Math.PI / 2], 0.004);
      }
      for (let i = 0; i < (big ? 4 : 3); i++) {
        const a = i / 3 * Math.PI * 2;
        put('berry', new THREE.SphereGeometry(0.019, 8, 6), new THREE.Vector3(x + Math.cos(a) * 0.022, y + Math.sin(a) * 0.02, FZ + 0.045), [0, 0, 0], 0.004);
      }
    };
    hangs.forEach((x, i) => cluster(x, TOP + 0.005, i === 1 || i === 2));
    for (let i = 0; i < 3; i++) cluster((hangs[i] + hangs[i + 1]) / 2, TOP - 0.13, false);
    const M = {
      pine: mat(0x2f6b3a), pine2: mat(0x24552d), leaf: mat(0x1f7a35, { roughness: 0.4 }),
      berry: mat(0xd01f26, { roughness: 0.3 }), ink: inkM,
    };
    for (const [k, list] of Object.entries(parts)) {
      const m = new THREE.Mesh(mergeGeometries(list), M[k]);
      m.userData.noInk = true;
      scene.add(m);
    }
  }

  // --- Nutcracker soldier standing on the right of the mantel ---
  {
    const nut = new THREE.Group();
    nut.position.set(0.56, MANTEL_TOP, -2.66);
    nut.rotation.y = -0.25;
    props.add(nut);
    const red = mat(0xc0262d, { roughness: 0.5 }), blue = mat(0x1d3f8a, { roughness: 0.5 }), black = mat(0x1a1a1a, { roughness: 0.35 });
    const gold = mat(0xe2b33c, { roughness: 0.3, metalness: 0.6 }), skin = mat(0xf2cfae), white = mat(0xf7f3ea);
    const part = (geo, m, x, y, z, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.z = rz; nut.add(o); return o; };
    part(new THREE.CylinderGeometry(0.1, 0.11, 0.03, 16), gold, 0, 0.015, 0);                 // base
    for (const s of [-1, 1]) {
      part(new THREE.BoxGeometry(0.05, 0.045, 0.08), black, s * 0.035, 0.05, 0.012);         // boots
      part(new THREE.CylinderGeometry(0.024, 0.026, 0.13, 10), white, s * 0.035, 0.135, 0);  // legs
    }
    part(new THREE.CylinderGeometry(0.06, 0.062, 0.16, 14), red, 0, 0.27, 0);                 // coat
    part(new THREE.CylinderGeometry(0.064, 0.064, 0.025, 14), black, 0, 0.21, 0);             // belt
    part(new THREE.BoxGeometry(0.02, 0.022, 0.012), gold, 0, 0.21, 0.064);                     // buckle
    for (let i = 0; i < 3; i++) part(new THREE.SphereGeometry(0.008, 6, 5), gold, 0, 0.25 + i * 0.03, 0.06);
    part(new THREE.CylinderGeometry(0.07, 0.06, 0.03, 14), gold, 0, 0.355, 0);                // epaulette collar
    for (const s of [-1, 1]) {
      part(new THREE.CylinderGeometry(0.02, 0.022, 0.14, 10), red, s * 0.078, 0.29, 0, s * 0.12); // arms
      part(new THREE.SphereGeometry(0.02, 8, 6), white, s * 0.086, 0.21, 0);                       // gloves
      part(new THREE.SphereGeometry(0.026, 8, 6), gold, s * 0.068, 0.355, 0);                       // shoulder pads
    }
    part(new THREE.CylinderGeometry(0.05, 0.05, 0.09, 14), skin, 0, 0.415, 0);                // face
    part(new THREE.BoxGeometry(0.07, 0.04, 0.05), white, 0, 0.385, 0.03);                      // beard
    part(new THREE.BoxGeometry(0.04, 0.012, 0.012), black, 0, 0.405, 0.056);                   // big jaw line
    part(new THREE.BoxGeometry(0.05, 0.012, 0.012), white, 0, 0.428, 0.052);                   // moustache
    part(new THREE.SphereGeometry(0.009, 6, 5), mat(0xe39a8a), 0, 0.44, 0.052);                // nose
    for (const s of [-1, 1]) {
      part(new THREE.SphereGeometry(0.007, 6, 5), black, s * 0.02, 0.452, 0.047);              // eyes
      part(new THREE.SphereGeometry(0.009, 6, 5), mat(0xf08a8a), s * 0.034, 0.43, 0.043);      // rosy cheeks
    }
    part(new THREE.CylinderGeometry(0.052, 0.05, 0.12, 14), black, 0, 0.52, 0);               // tall hat
    part(new THREE.CylinderGeometry(0.054, 0.054, 0.012, 14), gold, 0, 0.47, 0);              // hat band
    part(new THREE.BoxGeometry(0.03, 0.04, 0.008), gold, 0, 0.52, 0.052);                      // hat badge
    part(new THREE.ConeGeometry(0.014, 0.05, 8), red, 0, 0.6, 0);                              // plume
  }

  // --- Windows: upper right of the fireplace wall, and one in the middle of the wall past the tree ---
  const frame = mat(0x2b2018);
  const windows = []; // per-window snow animators
  const makeWindow = (x, y, z, ry) => {
    const win = new THREE.Group();
    win.position.set(x, y, z); win.rotation.y = ry;
    props.add(win);
    // Night sky with live falling snow. Sending a picture to the graphics card is slow, so it is only redrawn a dozen
    // times a second, and only while the window is on screen (`seen`, set when it is drawn).
    const c = document.createElement('canvas'); c.width = 128; c.height = 160;
    const g = c.getContext('2d', { willReadFrequently: true }); // kept in ordinary memory: much quicker to send
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
    let seen = true, owed = 1;
    const flakes = Array.from({ length: 70 }, () => ({
      x: Math.random() * c.width, y: Math.random() * c.height, r: 0.8 + Math.random() * 1.8,
      v: 12 + Math.random() * 22, ph: Math.random() * 9,
    }));
    const stars = Array.from({ length: 25 }, () => [Math.random() * c.width, Math.random() * c.height * 0.6]);
    windows.push((frameDt, t) => {
      owed = Math.min(1, owed + frameDt);
      if (!seen || owed < 1 / 12) return;
      const dt = owed; owed = 0; seen = false;
      const w = c.width, h = c.height;
      const gr = g.createLinearGradient(0, 0, 0, h);
      // Sky follows the clock: bright blue by day, a warm glow at dusk/dawn, near-black navy at night.
      const k = daylight(), dusk = Math.max(0, 1 - Math.abs(k - 0.5) * 2.2);
      const mix = (a, b) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')})`;
      gr.addColorStop(0, mix([6, 9, 24], [92, 154, 226]));
      gr.addColorStop(0.75, mix([14, 22, 46], [170, 210, 245]));
      const base = [22, 32, 62].map((v, i) => v + ([214, 234, 250][i] - v) * k), glow = [255, 150, 90];
      gr.addColorStop(1, `rgb(${base.map((v, i) => Math.round(v + (glow[i] - v) * dusk)).join(',')})`);
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = `rgba(255,255,255,${0.8 * (1 - k)})`;
      for (const [x, y] of stars) g.fillRect(x, y, 1, 1);
      g.fillStyle = '#eef3fb'; g.fillRect(0, h * 0.88, w, h * 0.12);
      g.fillStyle = 'white';
      for (const f of flakes) {
        f.y += f.v * dt;
        if (f.y > h * 0.9) { f.y = -3; f.x = Math.random() * w; }
        g.beginPath(); g.arc(f.x + Math.sin(t * 1.3 + f.ph) * 3, f.y, f.r, 0, Math.PI * 2); g.fill();
      }
      tex.needsUpdate = true;
    });
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.0), new THREE.MeshBasicMaterial({ map: tex }));
    sky.onBeforeRender = () => { seen = true; };
    win.add(sky);
    box(0.9, 0.06, 0.06, frame, 0, 0.53, 0.02, win); box(0.9, 0.06, 0.06, frame, 0, -0.53, 0.02, win);
    box(0.06, 1.1, 0.06, frame, -0.43, 0, 0.02, win); box(0.06, 1.1, 0.06, frame, 0.43, 0, 0.02, win);
    box(0.035, 1.0, 0.04, frame, 0, 0, 0.02, win); box(0.8, 0.035, 0.04, frame, 0, 0, 0.02, win);
    box(1.0, 0.05, 0.14, mat(0xe8dcc0), 0, -0.57, 0.06, win); // sill
  };
  makeWindow(1.5, 2.0, -2.98, 0);
  makeWindow(W / 2 - 0.02, 1.6, CZ, -Math.PI / 2);
  makeWindow(-1.5, 2.0, -2.98, 0); // the other side of the fireplace, matching the first

  // --- Door on the far wall: panelled wood with a frame, brass knob and hinges ---
  const doorTex = canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#8a5a34'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      g.strokeStyle = `rgba(50,25,10,${0.08 + Math.random() * 0.12})`;
      const x = Math.random() * w;
      g.beginPath(); g.moveTo(x, 0);
      for (let y = 0; y <= h; y += 16) g.lineTo(x + Math.sin(y * 0.05 + i) * 3, y);
      g.stroke();
    }
  });
  const door = new THREE.Group();
  door.position.set(-0.6, 0, CZ + D / 2 - 0.02); door.rotation.y = Math.PI;
  props.add(door);
  const leaf = new THREE.Mesh(wobble(new THREE.BoxGeometry(0.86, 2.0, 0.04, 4, 8, 1), 0.004, 3.1), mat(0xffffff, { map: doorTex }));
  leaf.position.set(0, 1.0, 0.02); door.add(leaf);
  const panelM = mat(0x7a4c2a);
  for (const [px, py, pw, ph] of [[-0.19, 1.45, 0.28, 0.7], [0.19, 1.45, 0.28, 0.7], [-0.19, 0.5, 0.28, 0.6], [0.19, 0.5, 0.28, 0.6]])
    box(pw, ph, 0.02, panelM, px, py, 0.045, door);
  const trim = mat(0xe8dcc0);
  box(0.08, 2.08, 0.05, trim, -0.47, 1.04, 0.03, door); box(0.08, 2.08, 0.05, trim, 0.47, 1.04, 0.03, door);
  box(1.02, 0.08, 0.05, trim, 0, 2.06, 0.03, door);
  const brass = mat(0xc9a13b, { roughness: 0.3, metalness: 0.7 });
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), brass);
  knob.position.set(0.33, 0.98, 0.08); door.add(knob);
  box(0.05, 0.14, 0.012, brass, 0.33, 0.98, 0.05, door); // backplate
  box(0.025, 0.1, 0.015, brass, -0.42, 1.65, 0.05, door); box(0.025, 0.1, 0.015, brass, -0.42, 0.35, 0.05, door); // hinges

  // --- Christmas tree with ornaments, star and gifts ---
  // In the far left corner (as seen from the globe), standing in a big terracotta pot of soil, turned to face the mantel.
  const TREE_X = 1.5, TREE_Z = 0.7, POT_H = 0.32, LIFT = 0.4;
  const tree = new THREE.Group();
  tree.position.set(TREE_X, LIFT, TREE_Z);
  tree.rotation.y = Math.atan2(GLOBE.x - TREE_X, GLOBE.z - TREE_Z);
  tree.scale.setScalar(0.85);
  props.add(tree);
  const pot = new THREE.Group();
  pot.position.set(TREE_X, 0, TREE_Z);
  props.add(pot);
  const terracotta = mat(0xb5562e);
  const potBody = new THREE.Mesh(wobble(new THREE.CylinderGeometry(0.25, 0.19, POT_H, 20, 3), 0.004, 5), terracotta);
  potBody.position.y = POT_H / 2; pot.add(potBody);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.03, 8, 24), mat(0xa04a26));
  rim.rotation.x = Math.PI / 2; rim.position.y = POT_H; pot.add(rim);
  // Potting soil, painted in detail (the tiny snowman lands and digs on it): crumbly earth with grains,
  // bark chips, pebbles, roots, a few pine needles and damp patches. The top is perfectly flat for walking on.
  const soilCanvas = document.createElement('canvas'); soilCanvas.width = soilCanvas.height = 1024;
  {
    const g = soilCanvas.getContext('2d'), S = 1024;
    let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    g.fillStyle = '#3d2814'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 40; i++) { // damp darker and dry lighter patches
      const x = rnd() * S, y = rnd() * S, r = 40 + rnd() * 120, gr = g.createRadialGradient(x, y, 0, x, y, r);
      const dark = rnd() < 0.55; gr.addColorStop(0, dark ? 'rgba(20,12,5,.45)' : 'rgba(110,80,50,.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 26000; i++) { // grains
      const v = 30 + rnd() * 70, sz = 1 + rnd() * 3;
      g.fillStyle = `rgba(${v + 30},${v + 12},${v - 8},${0.35 + rnd() * 0.5})`; g.fillRect(rnd() * S, rnd() * S, sz, sz);
    }
    for (let i = 0; i < 1400; i++) { // crumbs with a lit top and a shadow
      const x = rnd() * S, y = rnd() * S, r = 2 + rnd() * 5;
      g.fillStyle = 'rgba(15,8,3,.55)'; g.beginPath(); g.ellipse(x + 1.5, y + 2, r, r * 0.8, 0, 0, 7); g.fill();
      const v = 55 + rnd() * 40; g.fillStyle = `rgb(${v + 25},${v + 8},${v - 12})`; g.beginPath(); g.ellipse(x, y, r, r * 0.8, rnd() * 3, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,220,180,.12)'; g.beginPath(); g.ellipse(x - r * 0.3, y - r * 0.3, r * 0.45, r * 0.3, 0, 0, 7); g.fill();
    }
    for (let i = 0; i < 160; i++) { // bark chips
      const x = rnd() * S, y = rnd() * S, w = 10 + rnd() * 22, h = 5 + rnd() * 8;
      g.save(); g.translate(x, y); g.rotate(rnd() * 6.3);
      g.fillStyle = 'rgba(10,5,2,.5)'; g.fillRect(-w / 2 + 2, -h / 2 + 2, w, h);
      g.fillStyle = `hsl(${18 + rnd() * 10}, ${40 + rnd() * 20}%, ${22 + rnd() * 14}%)`; g.fillRect(-w / 2, -h / 2, w, h);
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1; for (let k = 1; k < 3; k++) { g.beginPath(); g.moveTo(-w / 2, -h / 2 + k * h / 3); g.lineTo(w / 2, -h / 2 + k * h / 3); g.stroke(); }
      g.restore();
    }
    for (let i = 0; i < 70; i++) { // pebbles
      const x = rnd() * S, y = rnd() * S, r = 4 + rnd() * 9, v = 120 + rnd() * 60;
      g.fillStyle = 'rgba(10,5,2,.55)'; g.beginPath(); g.ellipse(x + 2, y + 3, r, r * 0.75, 0, 0, 7); g.fill();
      g.fillStyle = `rgb(${v},${v - 8},${v - 20})`; g.beginPath(); g.ellipse(x, y, r, r * 0.75, rnd() * 3, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(x - r * 0.35, y - r * 0.3, r * 0.35, r * 0.2, -0.5, 0, 7); g.fill();
    }
    g.lineCap = 'round';
    for (let i = 0; i < 26; i++) { // little roots
      let x = rnd() * S, y = rnd() * S, a = rnd() * 6.3;
      g.strokeStyle = `rgba(${150 + rnd() * 40},${110 + rnd() * 30},${70},.7)`; g.lineWidth = 1.5 + rnd() * 2; g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 8; k++) { a += (rnd() - 0.5) * 0.9; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); }
      g.stroke();
    }
    for (let i = 0; i < 90; i++) { // fallen pine needles from the tree
      const x = rnd() * S, y = rnd() * S, a = rnd() * 6.3, l = 14 + rnd() * 14;
      g.strokeStyle = rnd() < 0.6 ? 'rgba(45,95,45,.9)' : 'rgba(120,95,40,.85)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  }
  const soilMap = new THREE.CanvasTexture(soilCanvas); soilMap.colorSpace = THREE.SRGBColorSpace; soilMap.anisotropy = 8;
  const soilBump = new THREE.CanvasTexture(soilCanvas);
  const soilM = mat(0xffffff, { map: soilMap, bumpMap: soilBump, bumpScale: 0.004, roughness: 1 });
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 48, 1), [mat(0x3b2716, { roughness: 1 }), soilM, soilM]);
  soil.position.y = POT_H - 0.01; pot.add(soil); // top at exactly POT_H + 0.01, where the snowman stands
  const clumpM = [mat(0x2e1d10, { roughness: 1 }), mat(0x45301b, { roughness: 1 }), mat(0x7f776c, { roughness: 0.7 })];
  for (let i = 0; i < 22; i++) { // clumps of earth and a few stones, out by the rim
    const a = i * 2.4 + 0.3, r = 0.17 + (i % 4) * 0.016, stoneBit = i % 5 === 0;
    const clump = new THREE.Mesh(wobble(stoneBit ? new THREE.DodecahedronGeometry(0.012 + (i % 3) * 0.004, 1) : new THREE.SphereGeometry(0.014 + (i % 3) * 0.008, 7, 5), 0.002, i), clumpM[stoneBit ? 2 : i % 2]);
    clump.position.set(Math.cos(a) * r, POT_H + 0.012, Math.sin(a) * r); clump.scale.y = stoneBit ? 0.6 : 0.45;
    clump.userData.noInk = true;
    pot.add(clump);
  }
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.45, 8), mat(0x5c3a22));
  trunk.position.y = 0.125; tree.add(trunk); // runs down into the soil
  // Needle tiers: jagged drooping skirts of branch tips, two shades of green per facet, flat shaded.
  const green = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
  const tiers = [[0.75, 0.75, 0.6], [0.6, 0.7, 1.05], [0.45, 0.6, 1.45], [0.3, 0.5, 1.8]];
  const gA = new THREE.Color(0x2e7d32), gB = new THREE.Color(0x245f28), gC = new THREE.Color(0x3c9440);
  tiers.forEach(([r, h, y], i) => {
    let geo = new THREE.ConeGeometry(r, h, 28, 4);
    const pp = geo.attributes.position;
    for (let j = 0; j < pp.count; j++) {
      const yy = pp.getY(j), t = (h / 2 - yy) / h; // 0 at the tip, 1 at the skirt
      if (t < 0.02) continue;
      const a = Math.atan2(pp.getZ(j), pp.getX(j));
      // Branch tips poke out and droop at the skirt; softer ridges higher up.
      const tip = Math.max(0, Math.sin(a * 14 + i * 1.7));
      const k = 1 + (0.12 * tip - 0.03) * t * t;
      pp.setX(j, pp.getX(j) * k); pp.setZ(j, pp.getZ(j) * k);
      pp.setY(j, yy - 0.05 * tip * t * t);
    }
    geo = wobble(geo, 0.012, i * 2.3).toNonIndexed();
    geo.computeVertexNormals();
    const col = new Float32Array(geo.attributes.position.count * 3);
    for (let j = 0; j < col.length / 9; j++) {
      const c = j % 5 === 0 ? gC : j % 3 === 0 ? gB : gA;
      for (let t = 0; t < 3; t++) c.toArray(col, (j * 3 + t) * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const c = new THREE.Mesh(geo, green);
    c.position.y = y; c.rotation.y = i; tree.add(c);
    // A few darker inner boughs peeking out under each skirt.
    if (i > 0 && i < 3) { // none under the bottom tier, so more of the pot shows
      const under = new THREE.Mesh(new THREE.ConeGeometry(r * 0.8, h * 0.35, 16, 1, true), mat(0x1b4a1f, { side: THREE.DoubleSide }));
      under.position.y = y - h / 2 + 0.02; under.userData.noInk = true; tree.add(under);
    }
  });
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.05 : 0.12;
    i ? starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r) : starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const star = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape, { depth: 0.03, bevelEnabled: false }),
    mat(0xffd54f, { emissive: 0xffc400, emissiveIntensity: 1.2 }));
  star.position.set(0, 2.15, -0.015); tree.add(star);
  // Soft glow around the star plus a little light of its own.
  const glowTex = canvasTex(64, 64, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,230,140,0.9)'); gr.addColorStop(0.4, 'rgba(255,210,90,0.35)'); gr.addColorStop(1, 'rgba(255,200,80,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const starGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  starGlow.scale.set(0.55, 0.55, 1); starGlow.position.set(0, 2.15, 0);
  tree.add(starGlow);
  const starLight = new PointLight(0xffd27a, 0.6, 1.5, 2);
  starLight.position.set(0, 2.1, 0.1); tree.add(starLight);
  // Ornaments: each one either rests on the needles (just touching the cone) or hangs from a
  // branch tip at the edge of a tier on a little gold hook, with a metal cap on top.
  const ballColors = [0xe53935, 0x1e88e5, 0xfdd835, 0x8e24aa, 0xffffff, 0xfb8c00];
  const capMat = mat(0xc9a13b, { roughness: 0.3, metalness: 0.7 });
  const hookMat = mat(0xd4b04a, { roughness: 0.4, metalness: 0.6 });
  let bi = 0;
  tiers.forEach(([r, h, y], ti) => {
    const n = [9, 7, 5, 3][ti];
    for (let k = 0; k < n; k++) {
      const a = (k + 0.3 + Math.random() * 0.4) / n * Math.PI * 2 + ti * 0.7, br = 0.035 + Math.random() * 0.012;
      const hang = k % 2 === 0;
      const yy = hang ? y - h / 2 - 0.02 - br : y - h / 2 + h * (0.25 + Math.random() * 0.25);
      const rr = hang ? r * 0.93 : r * (y + h / 2 - yy) / h + br * 0.8;
      const g = new THREE.Group(); g.position.set(Math.cos(a) * rr, yy, Math.sin(a) * rr); tree.add(g);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(br, 12, 10), mat(ballColors[bi++ % ballColors.length], { roughness: 0.2, metalness: 0.35 }));
      g.add(ball);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(br * 0.3, br * 0.35, br * 0.35, 8), capMat);
      cap.position.y = br * 1.0; cap.userData.noInk = true; g.add(cap);
      if (hang) { // hook up to the branch tip above
        const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.05, 4), hookMat);
        hook.position.y = br * 1.15 + 0.025; hook.userData.noInk = true; g.add(hook);
      }
    }
  });
  // Strings of C9-style Christmas bulbs draped around each tier of branches, sagging between anchor
  // points like a real strand, each bulb on a little green socket sticking out of the needles.
  const lights = [];
  const COLORS = [0xff3030, 0x30e060, 0x3a9cff, 0xffc530, 0xff70d8];
  const bulbMats = [];
  for (const col of COLORS) for (let k = 0; k < 3; k++) {
    const m = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.4, roughness: 0.25, transparent: true, opacity: 0.95 });
    bulbMats.push(m);
    lights.push({ m, ph: Math.random() * 6.28, sp: 1.2 + Math.random() * 1.8 });
  }
  const bulbPts = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10; // strawberry shape: round at the socket, tapering to a point
    bulbPts.push(new THREE.Vector2(Math.sin(Math.PI * Math.pow(t, 0.75)) * 0.014 * (1 - 0.3 * t) + 0.004 * (1 - t), 0.016 + t * 0.042));
  }
  const bulbGeo = new THREE.LatheGeometry(bulbPts, 10);
  const socketGeo = new THREE.CylinderGeometry(0.007, 0.0085, 0.02, 8);
  socketGeo.translate(0, 0.01, 0);
  const socketMat = mat(0x1d4a22, { roughness: 0.6 });
  const wireMat = mat(0x1a3a1c);
  const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  let n = 0;
  tiers.forEach(([r, h, y], ti) => {
    const surf = (yy) => r * (y + h / 2 - yy) / h + 0.03; // radius of this tier's cone at height yy, just outside the needles
    for (const f of ti < 3 ? [0.2, 0.55] : [0.3]) {
      const baseY = y - h / 2 + h * f;
      const anchors = Math.max(4, Math.round((2 * Math.PI * surf(baseY)) / 0.32));
      const steps = anchors * 12, pts = [];
      const off = ti * 0.9 + f * 3;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps, a = u * Math.PI * 2 + off;
        const seg = (u * anchors) % 1;
        const yy = baseY + 0.012 * Math.sin(a * 2 + ti) - 0.045 * Math.sin(Math.PI * seg); // sag between anchors
        const rr = surf(yy) - 0.01 * Math.sin(Math.PI * seg);
        pts.push(new THREE.Vector3(Math.cos(a) * rr, yy, Math.sin(a) * rr));
        // A bulb at the middle of each swag and at every anchor.
        if (i < steps && i % 6 === 3) {
          const p = pts[i];
          const g = new THREE.Group();
          g.position.copy(p);
          // Point outward and a little down, slightly random like real bulbs on a strand.
          dir.set(p.x, 0, p.z).normalize().multiplyScalar(0.8).add(new THREE.Vector3((Math.random() - 0.5) * 0.4, -0.35 + Math.random() * 0.5, (Math.random() - 0.5) * 0.4)).normalize();
          g.quaternion.setFromUnitVectors(up, dir);
          const socket = new THREE.Mesh(socketGeo, socketMat);
          const bulb = new THREE.Mesh(bulbGeo, bulbMats[(n % COLORS.length) * 3 + (n * 7) % 3]);
          socket.userData.noInk = bulb.userData.noInk = true;
          g.add(socket, bulb);
          tree.add(g);
          n++;
        }
      }
      const wire = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), steps * 2, 0.0035, 4, true), wireMat);
      wire.userData.noInk = true;
      tree.add(wire);
    }
  });
  const treeGlow = new PointLight(0xffe0b0, 0.8, 2.5, 2);
  treeGlow.position.set(0, 1.0, 0.6); tree.add(treeGlow);

  const gift = (w, h, d, color, ribbon, x, z, ry) => {
    const g = new THREE.Group();
    g.position.set(x, h / 2 - LIFT / 0.85, z); g.rotation.y = ry; // on the floor, under the lifted tree
    box(w, h, d, mat(color), 0, 0, 0, g);
    const rm = mat(ribbon);
    box(w + 0.01, h + 0.01, 0.04, rm, 0, 0, 0, g);
    box(0.04, h + 0.01, d + 0.01, rm, 0, 0, 0, g);
    // Two plump ribbon loops, a centre knot and splayed tails make a readable bow from every side.
    const bowSize = Math.min(0.055, Math.max(0.038, Math.min(w, d) * 0.18));
    for (const side of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(bowSize, bowSize * 0.24, 7, 16), rm);
      loop.scale.set(1.25, 0.72, 1);
      loop.position.set(side * bowSize * 0.92, h / 2 + bowSize * 0.72, 0);
      loop.rotation.y = side * 0.18;
      g.add(loop);
      const tail = box(bowSize * 0.72, 0.014, bowSize * 1.7, rm,
        side * bowSize * 0.48, h / 2 + 0.012, bowSize * 0.45, g);
      tail.rotation.y = side * 0.48;
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(bowSize * 0.48, 9, 7), rm);
    knot.scale.z = 0.72;
    knot.position.y = h / 2 + bowSize * 0.35;
    g.add(knot);
    tree.add(g);
  };
  gift(0.3, 0.25, 0.3, 0xc62828, 0xfdd835, -0.55, 0.45, 0.3);
  gift(0.22, 0.32, 0.22, 0x1565c0, 0xffffff, -0.15, 0.62, -0.2);
  gift(0.35, 0.2, 0.25, 0x2e7d32, 0xe53935, 0.35, 0.55, 0.6);
  gift(0.18, 0.18, 0.18, 0xf9a825, 0x6a1b9a, -0.75, 0.05, 0.9);
  gift(0.26, 0.22, 0.2, 0x7b1fa2, 0xffd54f, 0.66, 0.16, -0.45);
  gift(0.2, 0.28, 0.26, 0x00838f, 0xf8bbd0, 0.7, 0.72, 0.28);
  gift(0.3, 0.16, 0.22, 0xef6c00, 0xffffff, -0.38, 0.9, -0.62);
  gift(0.17, 0.24, 0.17, 0xad1457, 0x81d4fa, 0.08, 0.88, 0.16);

  // --- A big wall clock on the door wall, off to the right of the door (seen from the globe) ---
  // Its hands show the time of day, which also drives the light: sunset dims the room, night is dark.
  const clock = new THREE.Group();
  clock.position.set(-1.65, 1.9, CZ + D / 2 - 0.02); clock.rotation.y = Math.PI;
  props.add(clock);
  const faceTex = canvasTex(512, 512, (g, w) => {
    const c = w / 2;
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(c, c, c, 0, 7); g.fill();
    g.strokeStyle = '#2b2018';
    for (let i = 0; i < 60; i++) {
      const a = i / 60 * Math.PI * 2, big = i % 5 === 0, r0 = c * (big ? 0.82 : 0.88);
      g.lineWidth = big ? 9 : 3;
      g.beginPath(); g.moveTo(c + Math.sin(a) * r0, c - Math.cos(a) * r0); g.lineTo(c + Math.sin(a) * c * 0.94, c - Math.cos(a) * c * 0.94); g.stroke();
    }
    g.fillStyle = '#2b2018'; g.font = 'bold 58px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let n = 1; n <= 12; n++) { const a = n / 12 * Math.PI * 2; g.fillText(String(n), c + Math.sin(a) * c * 0.66, c - Math.cos(a) * c * 0.66 + 3); }
  });
  const R = 0.3;
  const clockFace = new THREE.Mesh(new THREE.CircleGeometry(R, 48), mat(0xffffff, { map: faceTex, roughness: 0.6, emissive: 0xffffff, emissiveMap: faceTex, emissiveIntensity: 0.25 }));
  clockFace.position.z = 0.042; clockFace.userData.noInk = true; clock.add(clockFace);
  const backing = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.01, R + 0.02, 0.05, 40), mat(0x5a3a24));
  backing.rotation.x = Math.PI / 2; backing.position.z = 0.012; clock.add(backing);
  const clockRim = new THREE.Mesh(wobble(new THREE.TorusGeometry(R + 0.015, 0.03, 10, 48), 0.002, 4), mat(0x6b4226, { roughness: 0.5 }));
  clockRim.position.z = 0.045; clock.add(clockRim);
  const handM = mat(0x1d1712, { roughness: 0.5 });
  const hand = (len, w, z) => {
    const pivot = new THREE.Group(); pivot.position.z = z; clock.add(pivot);
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, -len * 0.15); shape.lineTo(w / 2, -len * 0.15); shape.lineTo(w * 0.35, len * 0.85); shape.lineTo(0, len); shape.lineTo(-w * 0.35, len * 0.85); shape.closePath();
    pivot.add(new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: false }), handM));
    return pivot;
  };
  const hourHand = hand(0.16, 0.028, 0.045), minuteHand = hand(0.25, 0.018, 0.052);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 16), mat(0xc9a24a, { metalness: 0.6, roughness: 0.35 }));
  cap.rotation.x = Math.PI / 2; cap.position.z = 0.062; clock.add(cap);

  outlineHeld(props, 0.006);
  // Solid furniture for the sleigh, in globe units: a box round every real part of the room (before merging).
  // The rug lies flat, the pot and the tree's trunk are handled on their own, and tiny trinkets are skipped.
  scene.updateMatrixWorld(true);
  const solids = [], bb = new THREE.Box3(), skip = new Set([rug, rugInset, pot]);
  const toGlobe = (v, a) => (v - a) * SCALE;
  props.traverse((o) => {
    if (!o.isMesh || o.userData.outline) return;
    for (let q = o; q; q = q.parent) if (skip.has(q)) return;
    bb.setFromObject(o);
    const sz = bb.getSize(tmpV);
    if (Math.max(sz.x, sz.y, sz.z) < 0.03) return;
    for (let q = o; q; q = q.parent) if (q === tree) return; // round, so a box would block the air beside it: see treeCones
    solids.push({ x0: toGlobe(bb.min.x, GLOBE.x), x1: toGlobe(bb.max.x, GLOBE.x), y0: toGlobe(bb.min.y, GLOBE.y), y1: toGlobe(bb.max.y, GLOBE.y), z0: toGlobe(bb.min.z, GLOBE.z), z1: toGlobe(bb.max.z, GLOBE.z) });
  });
  // The Christmas tree's skirts of branches as real cones: skirt height, tip height and skirt radius.
  const TS = tree.scale.x, treeCones = tiers.map(([r, h, y]) => ({
    x: toGlobe(TREE_X, GLOBE.x), z: toGlobe(TREE_Z, GLOBE.z), r: r * 1.04 * TS * SCALE,
    y0: toGlobe(LIFT + (y - h / 2 - 0.05) * TS, GLOBE.y), y1: toGlobe(LIFT + (y + h / 2) * TS, GLOBE.y),
  }));
  // The flames in the firebox: touching them is deadly.
  const fireZone = { x0: toGlobe(-0.32, GLOBE.x), x1: toGlobe(0.32, GLOBE.x), y0: toGlobe(0.18, GLOBE.y), y1: toGlobe(0.75, GLOBE.y), z0: toGlobe(-2.92, GLOBE.z), z1: toGlobe(-2.64, GLOBE.z) };
  // Speed: the room's still parts become a few merged meshes (it is drawn every frame); the flames and clock hands move.
  bake(scene, [hourHand, minuteHand, ...flames.map((o) => o.f), pot], 'outside'); // the pot stays apart: its ink is hidden while the snowman is down in it

  const tmp = new THREE.Vector3();
  let t = 0;
  // Time of day in hours (0-24). One game hour passes every HOUR_SECONDS real seconds.
  const HOUR_SECONDS = 25;
  let hours = 12;
  const bg = new THREE.Color(0xf3ecd2);
  const hemiLight = scene.children.find((o) => o.isHemisphereLight);
  // Daylight from 1 (day) to 0 (night): sunset fades out over 17:00-20:00, sunrise fades back in over 5:00-8:00.
  let nightLift = 0;
  const daylight = () => {
    const h = hours;
    const k = h < 5 ? 0 : h < 8 ? (h - 5) / 3 : h < 17 ? 1 : h < 20 ? 1 - (h - 17) / 3 : 0;
    return k * k * (3 - 2 * k);
  };
  // Down on the pot's soil, the tiny camera sits inside the pot's ink shells (they'd black out the whole room).
  const potInk = []; pot.traverse((o) => { if (o.userData.outline) potInk.push(o); });
  let inPot = false;
  return {
    set inPot(v) { v = !!v; if (v === inPot) return; inPot = v; for (const o of potInk) o.visible = !v; },
    get hours() { return hours; },
    set nightLift(v) { nightLift = v; }, // nights no darker than this (the time-lapse)
    set hours(v) { if (Number.isFinite(v)) hours = ((v % 24) + 24) % 24; },
    daylight,
    // Follow the player's view, shrunk down to globe size.
    update(dt, inner, shared = false) {
      t += dt;
      camera.quaternion.copy(inner.quaternion);
      camera.fov = inner.fov; camera.aspect = inner.aspect;
      // Shared depth: the same near/far as the globe camera, scaled, so both passes' depths line up exactly.
      if (shared) { camera.near = inner.near / SCALE; camera.far = inner.far / SCALE; } else { camera.near = 0.001; camera.far = 40; }
      camera.updateProjectionMatrix();
      if (inner.userData.lensShift) { camera.projectionMatrix.elements[8] = inner.userData.lensShift; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); }
      camera.position.copy(tmp.copy(inner.position).divideScalar(SCALE).add(GLOBE));
      for (const { f, x, z, w, h, ph, sp } of flames) {
        const k = 0.85 + 0.15 * Math.sin(t * sp + ph) + 0.08 * Math.sin(t * 17 + ph * 2);
        f.scale.set(w * (0.9 + 0.1 * Math.sin(t * 9 + ph)), h * k, 1);
        f.position.set(x + Math.sin(t * 3 + ph) * 0.01, 0.24, z);
        f.material.opacity = 0.75 + 0.25 * Math.sin(t * 11 + ph);
      }
      for (const w of windows) w(dt, t);
      for (const l of lights) l.m.emissiveIntensity = 0.6 + 1.1 * (0.5 + 0.5 * Math.sin(t * l.sp + l.ph));
      starGlow.material.opacity = 0.8 + 0.2 * Math.sin(t * 2);
      const kd = daylight();
      fireLight.intensity = (2.3 + Math.sin(t * 13) * 0.3) * (0.08 + 0.92 * kd); // just embers at night
      treeGlow.intensity = 0.8 + 0.6 * (1 - kd); // the tree is the one light left on at night
      // The clock and the light it brings.
      hours = (hours + dt / HOUR_SECONDS) % 24;
      minuteHand.rotation.z = -(hours % 1) * Math.PI * 2;
      hourHand.rotation.z = -(hours % 12) / 12 * Math.PI * 2;
      const k = daylight(), dim = Math.max(nightLift, 0.035 + 0.965 * k);
      if (hemiLight) hemiLight.intensity = 1.3 * dim;
      lamp.intensity = 1.2 * dim;
      ceilingGlow.intensity = 2.2 * k * k; // the ceiling lamp goes off at night
      bulb.material.emissiveIntensity = 0.05 + 1.95 * k;
      scene.background.copy(bg).multiplyScalar(dim); // same colour, just less light
    },
    solids, treeCones, fireZone,
    render(renderer) { renderer.render(scene, camera); },
    compile: (renderer) => compileScene(renderer, scene, camera),
  };
}
