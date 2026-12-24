import { createBatch } from './gfx.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bake } from './bake.js';
import { tex, wobble, worldUV, mat } from './townkit.js';
import { clothesModel } from './clothes.js';
import { hasWeaponModel, weaponDisplay } from './weaponmodels.js';
import { GUN_AMMO, RARITY, shownName, rarityOf, rollLoot, softGlow } from './rarity.js';
import { parkChestSpot } from './park.js';
import { updateGiftShimmer, stopGiftShimmer, playGiftOpen } from './giftchestsound.js';

// A treasure-chest-sized Christmas present out on the snow. It shimmers until it is opened; then the lid pops up and
// swings back, and what's inside floats up out of it and hovers there, turning, until it is taken. The empty present then sinks into the snow and is gone.
const LID_H = 0.2, LIP = 0.05;
// The versions: paper, dots, snowflakes, ribbon, and size (width, height of the box, depth).
export const VERSIONS = [
  { paper: '#c8202a', dots: '#8f141d', ribbon: '#f2d060', W: 1.5, H: 0.74, D: 1.0 },
  { paper: '#2b7a45', dots: '#17502b', ribbon: '#d8343c', W: 1.3, H: 0.66, D: 0.95 },
  { paper: '#2a5fc0', dots: '#173a82', ribbon: '#e6ebf2', W: 1.2, H: 0.86, D: 1.05 },
  { paper: '#eceeec', dots: '#2b7a45', flakes: 'rgba(200,32,42,0.8)', ribbon: '#c8202a', W: 1.62, H: 0.7, D: 1.06 },
  { paper: '#7d2bab', dots: '#4f1670', ribbon: '#f2d060', W: 1.12, H: 0.62, D: 0.88 },
  { paper: '#dda63a', dots: '#a8701a', ribbon: '#c8202a', W: 1.42, H: 0.84, D: 0.98 },
  // Mint paper and chocolate ribbon are reserved for the gingerbread family's
  // presents, so they cannot be mistaken for the ordinary treasure chests.
  { paper: '#75dfcf', dots: '#f28aaa', flakes: 'rgba(255,250,229,0.92)', ribbon: '#6b351f', W: 1.5, H: 0.74, D: 1.0 },
  { paper: '#75dfcf', dots: '#f28aaa', flakes: 'rgba(255,250,229,0.92)', ribbon: '#6b351f', W: 1.3, H: 0.66, D: 0.95 },
  { paper: '#75dfcf', dots: '#f28aaa', flakes: 'rgba(255,250,229,0.92)', ribbon: '#6b351f', W: 1.2, H: 0.86, D: 1.05 },
];
// Prices follow the present colour: blue is the free starter, then green, red,
// white, purple and gold form the increasingly expensive tiers.
const COSTS = [40, 20, 0, 60, 80, 100]; // rarity.js has the odds for each of these
// Every present under the Christmas tree is a real chest. They remain unreachable
// behind the locked fence until the player brings the Workshop Key.
const TREE_PLACES = Array.from({ length: 16 }, (_, i) => {
  const a = i / 16 * Math.PI * 2 + 0.1;
  const r = 3.75 + (i % 3) * 0.82;
  return { x: Math.sin(a) * r, z: Math.cos(a) * r, ry: a + Math.PI * 0.5, v: (i * 5 + (i / 6 | 0)) % VERSIONS.length, gated: true };
});
// The presents scattered round the map. Only WILD_COUNT of these stand out there at a time; the rest wait below the
// snow. Free ones and the dearest ones are rare: `w` is how likely each is to be the next one up.
const WILD = [
  { v: 2, w: 0.7 }, { v: 1, w: 2 }, { v: 1, w: 2 }, { v: 1, w: 2 }, { v: 0, w: 2 }, { v: 0, w: 2 }, { v: 0, w: 2 }, { v: 0, w: 2 },
  { v: 3, w: 0.9 }, { v: 4, w: 0.9 }, { v: 5, w: 0.45 },
  { v: 1, w: 2 }, { v: 0, w: 2 }, { v: 3, w: 0.9 }, { v: 4, w: 0.9 }, // saves go by position: only add at the end
  { v: 2, w: 1.2 }, { v: 2, w: 1.2 }, // two more free presents
  { v: 1, w: 2.4 }, { v: 1, w: 2.4 }, { v: 1, w: 2.4 }, // and three more cheap ones
  { v: 2, w: 1.2 }, { v: 2, w: 1.2 }, // more of everything
  { v: 1, w: 2 }, { v: 1, w: 2 }, { v: 1, w: 2 }, { v: 1, w: 2 }, { v: 1, w: 2 }, { v: 0, w: 2 }, { v: 0, w: 2 }, { v: 0, w: 2 }, { v: 0, w: 2 },
  { v: 3, w: 0.9 }, { v: 4, w: 0.9 }, { v: 5, w: 0.45 },
];
const WILD_COUNT = 30, REFILL_AT = 25; // keep more presents in circulation, refilling before the map starts to feel empty
const MIDDLE = 30; // the free one (WILD[0]) goes this close to the middle of the map if there's no room by the igloo
const FAR = 45, APART = 14, RISE_TIME = 2.6;
const BED = { x: -99.45, z: 10.52 }; // the igloo: new ones never come up near where the player wakes after dying
const LID_OPEN = -1.95, OPEN_TIME = 2;
const SINK_WAIT = 0.5, SINK_TIME = SINK_WAIT + 2.4, SINK_DEPTH = 2.3; // deep enough to swallow the open lid

const inkM = new THREE.MeshBasicMaterial({ color: 0x17120f, side: THREE.BackSide });

function wrapPaper(col, dots, flakes = 'rgba(255,236,214,0.85)') {
  return tex(256, 256, (g, w) => {
    g.fillStyle = col; g.fillRect(0, 0, w, w);
    const flake = (x, y, r) => {
      g.strokeStyle = flakes; g.lineWidth = r * 0.17; g.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2 + x, c = Math.cos(a), s = Math.sin(a);
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + c * r, y + s * r); g.stroke();
        for (const k of [-0.6, 0.6]) {
          g.beginPath(); g.moveTo(x + c * r * 0.55, y + s * r * 0.55);
          g.lineTo(x + c * r * 0.55 + Math.cos(a + k) * r * 0.35, y + s * r * 0.55 + Math.sin(a + k) * r * 0.35); g.stroke();
        }
      }
    };
    flake(64, 64, 34); flake(192, 190, 34);
    g.fillStyle = dots;
    for (const [x, y] of [[192, 64], [64, 192]]) { g.beginPath(); g.arc(x, y, 13, 0, 7); g.fill(); }
    g.fillStyle = flakes;
    for (const [x, y] of [[128, 20], [128, 128], [20, 128], [236, 120], [120, 236]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
  });
}
const ribbonTex = (col) => tex(32, 32, (g, w) => {
  g.fillStyle = col; g.fillRect(0, 0, w, w);
  g.fillStyle = 'rgba(160,105,20,0.22)'; for (let y = 0; y < w; y += 8) g.fillRect(0, y, w, 2);
  g.fillStyle = 'rgba(255,250,215,0.4)'; for (let y = 4; y < w; y += 8) g.fillRect(0, y, w, 1);
});

// An inside-out copy grown along its normals (for round shapes).
function shell(geo, t) {
  const g = geo.clone(), p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * t, p.getY(i) + n.getY(i) * t, p.getZ(i) + n.getZ(i) * t);
  return g;
}

// One scrunched-up sheet of wrapping paper: torn edges, sharp random creases and curled corners, with a thin ink line
// round its rim. `place` is where it lies in the box, and its points are kept inside the box's walls.
function crumpledSheet(w, h, seed, place, lim) {
  let sd = seed * 7919 + 13;
  const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647) - 0.5;
  const NX = 7, NY = 6, pts = [], v = (i, j) => pts[j * (NX + 1) + i];
  const fa = rnd() * 6, fb = rnd() * 6;
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    const x = (i / NX - 0.5) * w + rnd() * w / NX * 0.75, y = (j / NY - 0.5) * h + rnd() * h / NY * 0.75;
    const edge = Math.max(Math.abs(i / NX - 0.5), Math.abs(j / NY - 0.5)) * 2;
    const z = rnd() * 0.11 + Math.abs(Math.sin(x * 9 + y * 5 + fa)) * 0.08 + Math.sin(y * 11 - x * 4 + fb) * 0.035 + edge ** 3 * rnd() * 0.14;
    const p = new THREE.Vector3(x, y, z).applyMatrix4(place);
    p.x = THREE.MathUtils.clamp(p.x, -lim.x, lim.x); p.y = THREE.MathUtils.clamp(p.y, 0.06, lim.y); p.z = THREE.MathUtils.clamp(p.z, -lim.z, lim.z);
    pts.push(p);
  }
  const build = (tris, uvs) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flatMap((p) => [p.x, p.y, p.z]), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    return g;
  };
  const tris = [], uvs = [];
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const quad = (i + j) % 2 ? [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] : [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]];
    for (const [a, b] of quad) { tris.push(v(i + a, j + b)); uvs.push((i + a) / NX * w * 2.4 + seed * 0.37, (j + b) / NY * h * 2.4); }
  }
  const rim = [];
  for (let i = 0; i < NX; i++) rim.push(v(i, 0));
  for (let j = 0; j < NY; j++) rim.push(v(NX, j));
  for (let i = NX; i > 0; i--) rim.push(v(i, NY));
  for (let j = NY; j > 0; j--) rim.push(v(0, j));
  const mid = new THREE.Vector3().setFromMatrixPosition(place), edge = [];
  const out = rim.map((p) => p.clone().addScaledVector(p.clone().sub(mid).normalize(), 0.012));
  rim.forEach((p, i) => { const n = (i + 1) % rim.length; edge.push(p, out[i], out[n], p, out[n], rim[n]); });
  return [build(tris, uvs), build(edge, edge.flatMap(() => [0, 0]))];
}

export function makeCane() {
  const root = new THREE.Group();
  const stripes = tex(64, 64, (g, w) => {
    g.fillStyle = '#fff6ea'; g.fillRect(0, 0, w, w);
    const band = (from, to, col) => {
      g.fillStyle = col;
      for (const o of [-w, 0, w]) { g.beginPath(); g.moveTo(o + from, 0); g.lineTo(o + to, 0); g.lineTo(o + to + w, w); g.lineTo(o + from + w, w); g.fill(); }
    };
    band(0, 28, '#d3222c'); band(42, 47, '#2f8f4a');
  }, [7, 1]);
  const m = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.25, emissive: 0xffffff, emissiveMap: stripes, emissiveIntensity: 0.25 });
  const endM = mat(0xfff6ea, { roughness: 0.25 });
  const pts = [[0, -0.3], [0.004, -0.1], [-0.003, 0.1], [0.012, 0.22], [0.075, 0.305], [0.165, 0.305], [0.225, 0.23], [0.232, 0.15]].map(([x, y]) => new THREE.Vector3(x - 0.08, y, 0));
  const curve = new THREE.CatmullRomCurve3(pts), R = 0.042, T = 0.011;
  root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, R, 10), m), new THREE.Mesh(new THREE.TubeGeometry(curve, 48, R + T, 10), inkM));
  for (const p of [pts[0], pts[pts.length - 1]]) for (const [r, mm] of [[R, endM], [R + T, inkM]]) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), mm); s.position.copy(p); root.add(s);
  }
  return root;
}

// The claw hammer: a wooden handle with a ridged rubber grip, a round steel face on one side, a split claw on the other.
export function makeHammerItem() {
  const root = new THREE.Group();
  const grain = tex(64, 64, (g, w) => {
    g.fillStyle = '#b9773c'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 9; i++) { g.strokeStyle = i % 2 ? 'rgba(95,52,20,0.5)' : 'rgba(235,180,115,0.5)'; g.lineWidth = 1.5 + i % 3; g.beginPath(); g.moveTo(i * 7.5, 0); g.quadraticCurveTo(i * 7.5 + 5, 32, i * 7.5, 64); g.stroke(); }
  });
  const wood = new THREE.MeshStandardMaterial({ map: grain, roughness: 0.6 }), rubber = mat(0x2d2a2a, { roughness: 0.9 });
  const steel = mat(0x93a0a8, { metalness: 0.55, roughness: 0.3 }), dark = mat(0x5f6a72, { metalness: 0.55, roughness: 0.35 });
  const add = (geo, m, x, y, z = 0, rz = 0, inkT = 0.012) => {
    for (const [g, mm] of inkT ? [[geo, m], [shell(geo, inkT), inkM]] : [[geo, m]]) { const me = new THREE.Mesh(g, mm); me.position.set(x, y, z); me.rotation.z = rz; root.add(me); }
  };
  add(wobble(new THREE.CylinderGeometry(0.032, 0.04, 0.5, 12, 5), 0.005, 3), wood, 0, 0.04);
  add(wobble(new THREE.CylinderGeometry(0.044, 0.05, 0.26, 12, 4), 0.005, 5), rubber, 0, -0.2);
  for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(0.048, 0.007, 5, 14).rotateX(Math.PI / 2), rubber, 0, -0.29 + i * 0.045, 0, 0, 0);
  add(new THREE.CylinderGeometry(0.062, 0.058, 0.15, 12), steel, 0, 0.31);
  add(new THREE.CylinderGeometry(0.045, 0.052, 0.14, 12), steel, 0.11, 0.32, 0, Math.PI / 2);
  add(new THREE.CylinderGeometry(0.068, 0.068, 0.055, 16), dark, 0.2, 0.32, 0, Math.PI / 2);
  for (const side of [-1, 1]) { // two curved prongs with a gap between them
    const curve = new THREE.CatmullRomCurve3([[-0.03, 0.335, 0.018], [-0.12, 0.335, 0.026], [-0.2, 0.3, 0.036], [-0.26, 0.23, 0.044]].map(([x, y, z]) => new THREE.Vector3(x, y, z * side)));
    add(new THREE.TubeGeometry(curve, 14, 0.024, 8), steel, 0, 0);
    const tip = new THREE.SphereGeometry(0.024, 10, 8); tip.translate(-0.26, 0.23, 0.044 * side); add(tip, steel, 0, 0);
  }
  return root;
}

function glowTexture() {
  return tex(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 1, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,240,180,0.95)'); gr.addColorStop(0.4, 'rgba(255,200,80,0.35)'); gr.addColorStop(1, 'rgba(255,170,40,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  });
}

function pricePrompt(cost, label = 'E to open present - Free') {
  const canvas = document.createElement('canvas');
  canvas.width = 1536; canvas.height = 288; // same shape as the sprite, so the letters aren't squashed
  const g = canvas.getContext('2d');
  // A thick, solid black shadow hugging the letters, with a soft dark edge round it.
  const line = (text, y) => {
    g.lineWidth = 16; g.shadowBlur = 26; for (let i = 0; i < 3; i++) g.strokeText(text, 768, y + 3);
    g.shadowBlur = 0; g.fillText(text, 768, y);
  };
  // What it costs, and under that how many of those coins the player has.
  const draw = (have) => {
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.fillStyle = '#ffffff'; g.strokeStyle = g.shadowColor = '#000000'; g.font = 'bold 62px sans-serif';
    if (cost) { line(`E to open present - ${cost} Chocolate Coins`, 96); line(`${have} / ${cost}`, 190); }
    else line(label, 190);
  };
  let shown = 0; draw(shown);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture, transparent: true, depthTest: true, depthWrite: false,
  }));
  sprite.scale.set(2.6, 0.4875, 1);
  sprite.visible = false;
  sprite.userData.noMap = true;
  const setHave = (have) => { if (cost && have !== shown) { shown = have; draw(have); texture.needsUpdate = true; } };
  return { sprite, setHave };
}

// Each version's paper and ribbon are made once and shared by every present that uses them.
const made = new Map();
function wrapOf(v) {
  if (!made.has(v.paper)) {
    const paper = new THREE.MeshStandardMaterial({ map: wrapPaper(v.paper, v.dots, v.flakes), roughness: 0.4, metalness: 0.1 });
    made.set(v.paper, {
      paper, ribbon: new THREE.MeshStandardMaterial({ map: ribbonTex(v.ribbon), roughness: 0.3, metalness: 0.3 }),
      sheet: new THREE.MeshStandardMaterial({ map: paper.map, roughness: 0.6, side: THREE.DoubleSide, flatShading: true }),
    });
  }
  return made.get(v.paper);
}
const liner = mat(0xf3dfb4, { side: THREE.DoubleSide });
const rimM = new THREE.MeshBasicMaterial({ color: 0x17120f, side: THREE.DoubleSide });

// The present itself. `inside` and `lidInside` are only seen once it is open; a `sealed` one leaves them out.
export function buildPresent(v, sealed = false) {
  const { W, H, D } = v, { paper, ribbon } = wrapOf(v);
  const root = new THREE.Group();
  // Boxes are bent by the same gentle wobble, so ribbons and ink follow the slightly crooked paper.
  const box = (g, w, h, d, x, y, z, m, inkT = 0) => {
    const make = (t, mm) => {
      const geo = new THREE.BoxGeometry(w + t * 2, h + t * 2, d + t * 2, 5, 3, 5).translate(x, y, z);
      g.add(new THREE.Mesh(wobble(worldUV(geo, 0.55), 0.014, 4), mm));
    };
    make(0, m); if (inkT) make(inkT, inkM);
  };

  // ---- The box: four papered walls round a lined, paper-stuffed hollow ----
  const base = new THREE.Group(), inside = new THREE.Group(), lidInside = new THREE.Group(); root.add(base); if (!sealed) base.add(inside);
  const wall = 0.04;
  for (const s of [-1, 1]) {
    box(base, W, H, wall, 0, H / 2, s * (D - wall) / 2, paper);
    box(base, wall, H, D - wall * 2, s * (W - wall) / 2, H / 2, 0, paper);
    if (!sealed) box(inside, W - wall * 2, H - 0.02, 0.01, 0, H / 2, s * (D / 2 - wall - 0.005), liner);
    if (!sealed) box(inside, 0.01, H - 0.02, D - wall * 2, s * (W / 2 - wall - 0.005), H / 2, 0, liner);
    box(base, 0.2, H, 0.025, 0, H / 2, s * (D / 2 + 0.008), ribbon, 0.008);
    box(base, 0.025, H, 0.2, s * (W / 2 + 0.008), H / 2, 0, ribbon, 0.008);
  }
  if (!sealed) box(inside, W - 0.06, 0.04, D - 0.06, 0, 0.03, 0, liner);
  { // ink round the whole box
    const t = 0.028;
    base.add(new THREE.Mesh(wobble(new THREE.BoxGeometry(W + t * 2, H + t, D + t * 2, 5, 3, 5).translate(0, H / 2, 0), 0.014, 4), inkM));
  }
  if (!sealed) { // messy, scrunched-up wrapping paper, jumbled over the bottom and up the sides
    const own = VERSIONS.findIndex((o) => o.paper === v.paper), other = (n) => wrapOf(VERSIONS[(own + n) % VERSIONS.length]).sheet;
    const papers = [wrapOf(v).sheet, other(1), other(5), wrapOf(v).sheet];
    const hr = (k) => { const n = Math.sin(k * 127.1 + 31.7) * 43758.5453; return n - Math.floor(n) - 0.5; };
    const lim = new THREE.Vector3(W / 2 - 0.07, H - 0.18, D / 2 - 0.07), one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < 17; i++) {
      const low = i < 8; // a bed of flatter sheets, then loose ones poking up out of it
      const x = ((i * 3 % 8) / 7 - 0.5) * W * 0.75 + hr(i) * 0.12, z = ((i * 5 % 3) / 2 - 0.5) * D * 0.56 + hr(i + 20) * 0.1;
      const tilt = low ? 0.5 : 1.5;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + hr(i + 40) * tilt, hr(i + 60) * tilt, hr(i + 80) * 6.2));
      const place = new THREE.Matrix4().compose(new THREE.Vector3(x, ((low ? 0.16 : 0.27) + hr(i + 100) * 0.08) * H / 0.74, z), q, one);
      const [geo, rim] = crumpledSheet(0.46 + hr(i + 120) * 0.14, 0.38 + hr(i + 140) * 0.12, i + 1, place, lim);
      inside.add(new THREE.Mesh(geo, papers[i % papers.length]), new THREE.Mesh(rim, rimM));
    }
  }

  // ---- The lid, hinged along the back edge, with the bow on top ----
  const lid = new THREE.Group(); root.add(lid); if (!sealed) lid.add(lidInside);
  const LW = W + LIP * 2, LD = D + LIP * 2, mid = LD / 2;
  lid.position.set(0, H, -mid);
  box(lid, LW, LID_H, LD, 0, LID_H / 2, mid, paper, 0.026);
  if (!sealed) box(lidInside, LW - 0.2, 0.012, LD - 0.2, 0, -0.002, mid, liner);
  box(lid, 0.2, LID_H + 0.012, LD + 0.03, 0, LID_H / 2 + 0.008, mid, ribbon, 0.008);
  box(lid, LW + 0.03, LID_H + 0.01, 0.2, 0, LID_H / 2 + 0.007, mid, ribbon, 0.008);
  const round = (geo, pos, rot, scl, t = 0.014) => {
    geo.scale(...scl); geo.computeVertexNormals();
    for (const [g, m] of [[geo, ribbon], [shell(geo, t), inkM]]) {
      const me = new THREE.Mesh(g, m); me.position.set(...pos); me.rotation.set(...rot); lid.add(me);
    }
  };
  for (const s of [-1, 1]) {
    round(new THREE.TorusGeometry(0.16, 0.045, 8, 22), [s * 0.2, LID_H + 0.14, mid], [0.12 * s, s * 0.25, s * 0.42], [1.25, 0.8, 1.7]);
    round(wobble(new THREE.BoxGeometry(0.13, 0.022, 0.42, 2, 1, 8), 0.03, 2 + s), [s * 0.17, LID_H + 0.045, mid + 0.22], [0.06, s * 0.6, 0], [1, 1, 1], 0.009);
  }
  round(new THREE.SphereGeometry(0.085, 14, 10), [0, LID_H + 0.08, mid], [0, 0, 0], [1.15, 0.85, 1.25]);

  return { root, base, inside, lid, lidInside };
}

function createOne(scene, heightAt, state, { x: X, z: Z, ry: RY, v, gated = false, cost: price = COSTS[v] ?? 0, label, room = null, wild = false, loot: hasLoot = false }, wallet) {
  const { W, H, D } = VERSIONS[v], { root, base, inside, lid, lidInside } = buildPresent(VERSIONS[v]);
  let floor = heightAt(X, Z);
  root.name = 'giftChest'; root.userData.noMap = true;
  root.position.set(X, floor - 0.02, Z); root.rotation.y = RY;
  inside.name = 'giftChestInside'; lidInside.name = 'giftChestLidInside'; lid.name = 'giftChestLid';
  for (const g of [inside, lidInside]) bake(g);
  bake(base, [inside]); bake(lid, [lidInside]);
  root.traverse((o) => { o.userData.noInk = true; });

  // ---- What's inside ----
  const item = new THREE.Group(); item.name = 'giftChestItem'; item.add(makeCane()); root.add(item);
  const glowT = glowTexture();
  const glowSprite = () => new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  const halo = glowSprite(), burst = glowSprite(), aura = glowSprite(); root.add(halo, burst, aura);
  aura.position.set(0, H * 0.6, 0); aura.scale.set(3, 2.3, 1); // a very slight glow round the whole present
  burst.position.set(0, H * 0.75, 0);
  // What's in a present that gives loot, glowing in the colour of how rare it is.
  // Everything in it (`loot`, then `extras` like ammo or a potion) floats up side by side, each one picked up on its own.
  let loot = null, extras = [], shown = [], aim = 0;
  const allowed = (id) => rarityOf(id) && rarityOf(id) !== RARITY.mythic; // Santa's own clothes only come from Santa
  const lootModel = (id, size) => (id === 'b:Candy Cane' ? makeCane() : hasWeaponModel(id) ? weaponDisplay(id.slice(2), 0.85 * size) : clothesModel(id.slice(2), 0.8 * size));
  const GAP = 0.75;
  function layout() {
    shown.forEach((g, i) => { g.position.set((i - (shown.length - 1) / 2) * GAP, 0, 0); g.rotation.y = i * 1.7; });
  }
  function setLoot(id, more) {
    loot = allowed(id) ? id : 'b:Candy Cane';
    extras = Array.isArray(more) ? more.filter(allowed) : GUN_AMMO[loot] ? [GUN_AMMO[loot]] : []; // older saves had only the gun
    item.clear(); shown = []; aim = 0;
    [loot, ...extras].forEach((e, i) => {
      const o = lootModel(e, i ? 0.8 : 1), at = new THREE.Group();
      o.traverse((m) => { m.userData.noInk = true; }); at.add(o); item.add(at); shown.push(at);
    });
    layout();
    for (const g of [halo, burst]) g.material.color.set(rarityOf(loot).color);
  }
  if (hasLoot) {
    for (const g of [halo, burst]) { g.material.map = softGlow(); g.material.blending = THREE.NormalBlending; g.renderOrder = -1; }
    setLoot(state?.loot, state?.extras);
  }
  let auraK = 1; // fades out with distance
  const { sprite: prompt, setHave } = pricePrompt(price, label);
  prompt.position.set(0, H + LID_H + 0.6, 0); root.add(prompt);
  scene.add(root);

  let opened = state?.opened === true, taken = opened && state.taken === true;
  let t = opened ? OPEN_TIME : 0, time = 0;
  const savedSink = (g) => (Number.isFinite(g?.sink) ? THREE.MathUtils.clamp(g.sink, 0, SINK_TIME) : 0);
  let sink = taken ? savedSink(state) : 0; // seconds since the item was taken
  // A wild present is only there once it has come `up` somewhere; `rise` is how long it has been pushing out of the snow.
  let up = !wild || state?.up === true, rise = RISE_TIME;
  const gone = () => !up || sink >= SINK_TIME;
  const sunk = () => { const k = Math.max(0, (sink - SINK_WAIT) / (SINK_TIME - SINK_WAIT)); return SINK_DEPTH * k * k * (3 - 2 * k) + 1.8 * (1 - rise / RISE_TIME) ** 2; };
  let c = Math.cos(RY), s = Math.sin(RY);
  const local = (p) => { const ox = p.x - X, oz = p.z - Z; return [ox * c - oz * s, ox * s + oz * c]; };
  const bounds = new THREE.Box3(new THREE.Vector3(-W / 2 - 0.1, 0, -D / 2 - 0.1), new THREE.Vector3(W / 2 + 0.1, H + LID_H + 0.3, D / 2 + 0.1));
  const toLocal = new THREE.Matrix4().makeRotationY(RY).setPosition(X, floor, Z).invert(), lr = new THREE.Ray();
  const hit = new THREE.Vector3(), itemAt = new THREE.Vector3();

  const moveTo = (x, z, ry) => {
    X = x; Z = z; RY = ry; floor = heightAt(X, Z); c = Math.cos(RY); s = Math.sin(RY);
    root.position.set(X, floor - 0.02, Z); root.rotation.y = RY;
    toLocal.makeRotationY(RY).setPosition(X, floor, Z).invert();
  };
  const pose = () => {
    root.visible = !gone(); inside.visible = lidInside.visible = opened;
    root.position.y = floor - 0.02 - sunk();
    // The lid first hops straight up off the box, then swings back, overshoots and settles.
    const k = THREE.MathUtils.clamp((t - 0.12) / 0.62, 0, 1), c = 1.4;
    const swing = k <= 0 ? 0 : 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2;
    lid.rotation.x = LID_OPEN * swing;
    lid.position.y = H + 0.09 * Math.sin(Math.min(1, t / 0.4) * Math.PI);
    const puff = opened && t < 0.5 ? Math.sin(t / 0.5 * Math.PI) : 0;
    base.scale.set(1 + puff * 0.025, 1 - puff * 0.05, 1 + puff * 0.025);
    const rk = THREE.MathUtils.clamp((t - 0.4) / 1.3, 0, 1), lift = 1 - (1 - rk) ** 3;
    item.visible = halo.visible = opened && !taken;
    item.position.set(0, 0.32 + lift * 1.0 + Math.sin(time * 2.2) * 0.06 * lift, 0.05);
    item.rotation.y = (1 - lift) * -7;
    for (const g of shown) g.children[0].rotation.y = time * 0.6;
    item.scale.setScalar(0.6 + lift * 0.4);
    aura.material.opacity = (0.17 + Math.sin(time * 1.8) * 0.04) * Math.max(0, 1 - sink / SINK_WAIT) * auraK;
    halo.position.copy(item.position);
    halo.scale.setScalar(1.15 + Math.sin(time * 2.8) * 0.08);
    halo.material.opacity = lift * (hasLoot ? 0.8 : 0.4);
    const flash = opened ? Math.max(0, Math.min(1, t / 0.3) * (1 - t / 1.8)) : 0;
    burst.visible = flash > 0; burst.material.opacity = flash * 0.8; burst.scale.setScalar(1.2 + t * 1.2);
  };
  pose();

  const top = () => floor + (opened ? H : H + LID_H) - sunk();
  return {
    get x() { return X; }, get z() { return Z; },
    get up() { return !gone(); },
    v, root, parts: { base, lid },
    // Shut and standing still, so it can be drawn together with the others like it (see createField).
    get plain() { return !opened && !gone() && rise >= RISE_TIME; },
    drawAlone(alone, d) {
      if (base.visible !== alone) base.visible = lid.visible = alone;
      auraK = THREE.MathUtils.clamp((36 - d) / 10, 0, 1); aura.visible = auraK > 0;
    },
    get loot() { return aim ? extras[aim - 1] : loot; }, get extras() { return extras; },
    // Comes up out of the snow somewhere new, wrapped and full again.
    appear(x, z, ry, instantly) {
      moveTo(x, z, ry); up = true; opened = taken = false; t = sink = 0; rise = instantly ? RISE_TIME : 0; pose();
    },
    gated, room, cost: price,
    // What floats up out of it.
    setItem(o) { item.clear(); shown = []; aim = 0; o.traverse((m) => { m.userData.noInk = true; }); item.add(o); },
    get opened() { return opened; },
    showPrompt(show) { if (show) setHave(wallet.count); prompt.visible = show && !opened && !gone(); },
    update(dt, p) {
      if (gone()) return;
      time += dt;
      if (rise < RISE_TIME) { rise = Math.min(RISE_TIME, rise + dt); pose(); }
      if (taken) sink = Math.min(SINK_TIME, sink + dt);
      if (opened && t < OPEN_TIME) t = Math.min(OPEN_TIME, t + dt);
      if (p && Math.abs(p.x - X) + Math.abs(p.z - Z) < 60 || t > 0 && t < OPEN_TIME || taken) pose();
    },
    look(ray) { // how far off it is, or Infinity when it isn't being looked at
      if (opened || gone() || rise < RISE_TIME) return Infinity;
      lr.copy(ray).applyMatrix4(toLocal);
      const d = lr.intersectBox(bounds, hit) ? hit.distanceTo(lr.origin) : Infinity;
      return d < 3.2 ? d : Infinity;
    },
    open() {
      if (opened) return false;
      if (price && wallet.count < price) return false;
      if (price) wallet.add(-price);
      if (hasLoot) { const [main, ...more] = rollLoot(price); setLoot(main, more); }
      opened = true; t = 0; stopGiftShimmer(); playGiftOpen(); return true;
    },
    lookItem(ray) {
      if (!opened || taken || t < 1.2) return false;
      const parts = shown.length ? shown : [item];
      let best = Infinity, which = -1;
      parts.forEach((g, i) => {
        g.getWorldPosition(itemAt);
        const along = hit.subVectors(itemAt, ray.origin).dot(ray.direction), d = ray.distanceSqToPoint(itemAt);
        if (along > 0 && along < 3.6 && d < 0.35 * 0.35 && d < best) { best = d; which = i; }
      });
      if (which >= 0 && shown.length) aim = which;
      return which >= 0;
    },
    // Takes the one being looked at; the present is empty after the last.
    takeLoot() {
      if (!opened || taken) return null;
      const all = [loot, ...extras], id = all[aim];
      all.splice(aim, 1);
      if (!all.length) { this.take(); return id; }
      const g = shown.splice(aim, 1)[0]; item.remove(g);
      loot = all[0]; extras = all.slice(1); aim = 0; layout();
      for (const h of [halo, burst]) h.material.color.set(rarityOf(loot).color);
      return id;
    },
    take() { if (!opened || taken) return false; taken = true; sink = 0; pose(); return true; },
    pushOut(p, r, feet) {
      const hx = W / 2 + LIP + r, hz = D / 2 + LIP + r, far = hx + hz;
      if (p.x - X > far || X - p.x > far || p.z - Z > far || Z - p.z > far) return; // nowhere near
      if (gone() || feet >= top() - 0.05 || feet < floor - 1) return;
      let [dx, dz] = local(p);
      if (Math.abs(dx) >= hx || Math.abs(dz) >= hz) return;
      if (hx - Math.abs(dx) < hz - Math.abs(dz)) dx = dx < 0 ? -hx : hx; else dz = dz < 0 ? -hz : hz;
      p.x = X + dx * c + dz * s; p.z = Z - dx * s + dz * c;
    },
    groundAt(p, r, feet) {
      const m = r * 0.5, far = W + D + m * 2;
      if (p.x - X > far || X - p.x > far || p.z - Z > far || Z - p.z > far) return -Infinity; // nowhere near
      const [lx, lz] = local(p);
      return !gone() && feet >= top() - 0.3 && Math.abs(lx) < W / 2 + m && Math.abs(lz) < D / 2 + m ? top() : -Infinity;
    },
    // A live swap: carry on from where the old version got to. True if the item was taken in the meantime.
    restore(g) {
      if (!g || typeof g.opened !== 'boolean') return false;
      const had = taken;
      if (hasLoot) setLoot(g.loot, g.extras);
      if (wild) {
        up = g.up === true; rise = RISE_TIME;
        if (up && [g.x, g.z, g.ry].every(Number.isFinite)) moveTo(g.x, g.z, g.ry);
      }
      if (g.opened !== opened) t = g.opened ? OPEN_TIME : 0;
      opened = g.opened; taken = opened && g.taken === true; sink = taken ? savedSink(g) : 0; pose();
      return taken && !had;
    },
    save: () => ({ opened, taken, sink, ...(hasLoot ? { loot, extras } : {}), ...(wild ? { up: !gone(), x: +X.toFixed(2), z: +Z.toFixed(2), ry: +RY.toFixed(2) } : {}) }),
  };
}

// Speed: the presents lie all over the map and each takes several draws. All the shut ones that aren't right by the player
// are drawn together instead, one draw for each material. They look exactly the same.
function createField(scene, list) {
  const group = new THREE.Group(); group.name = 'giftChestField'; group.userData.noMap = true; scene.add(group);
  const kinds = new Map(), batches = new Map(), one = new THREE.Vector3(1, 1, 1);
  for (const c of list) {
    if (kinds.has(c.v)) continue;
    const sets = new Map();
    // Copied with its lid on: this one may have been opened already, and then all the others would look looted from afar.
    const { base, lid } = c.parts, was = [lid.rotation.x, lid.position.y, base.scale.clone()];
    lid.rotation.x = 0; lid.position.y = VERSIONS[c.v].H; base.scale.set(1, 1, 1);
    c.root.updateMatrixWorld(true);
    const inv = c.root.matrixWorld.clone().invert();
    for (const part of [c.parts.base, c.parts.lid]) for (const m of part.children) {
      if (!m.isMesh) continue;
      if (!sets.has(m.material)) sets.set(m.material, []);
      sets.get(m.material).push(m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)));
    }
    lid.rotation.x = was[0]; lid.position.y = was[1]; base.scale.copy(was[2]); c.root.updateMatrixWorld(true);
    kinds.set(c.v, [...sets].map(([m, geos]) => {
      const g = geos.length > 1 ? mergeGeometries(geos) : geos[0];
      if (!batches.has(m)) batches.set(m, createBatch(group, m));
      batches.get(m).know(g);
      return [batches.get(m), g];
    }));
  }
  const m4 = new THREE.Matrix4(), turns = new Float64Array(list.length * 3).fill(NaN); // where each one was drawn (NaN: it wasn't)
  let wait = 0;
  return (p) => {
    group.visible = !!p;
    if (wait-- > 0 && p) return; // every few frames will do: they only change over some way off
    wait = 3;
    let changed = false;
    list.forEach((c, i) => {
      const d = p ? Math.hypot(c.x - p.x, c.z - p.z) : 0, together = !!p && c.plain && d > 12;
      c.drawAlone(!together, d);
      [c.x, c.z, c.root.rotation.y].forEach((v, k) => { if (!together) v = NaN; if (!Object.is(turns[i * 3 + k], v)) { turns[i * 3 + k] = v; changed = true; } });
    });
    if (!changed) return;
    list.forEach((c, i) => { if (!Number.isNaN(turns[i * 3])) for (const [b, g] of kinds.get(c.v)) b.put(g, m4.compose(c.root.position, c.root.quaternion, one)); });
    for (const b of batches.values()) b.done();
  };
}

// A few free presents indoors somewhere (the gingerbread house). `room(p)`: whether the player is in there with them.
export function createRoomPresents(scene, floorY, places, saved, room) {
  return places.map((place, i) => createOne(scene, () => floorY, saved?.[i], { ...place, cost: 0, label: 'E to open present', room }, { count: 0 }));
}

// Every openable present out on the snow, handled as one. `wildSpot()` proposes a random clear spot { x, z } on the map
// (or null), and `onMoved(x, z)` hears where one came up or went away.
export function createGiftChests(scene, heightAt, saved, wallet, gate, wildSpot, onMoved, starterSpot) {
  // Older saves had 13 other presents before the ones under the tree.
  const treeState = (s, i) => (Array.isArray(s?.treeChests) ? s.treeChests[i] : s?.giftChests?.[i + 12]);
  const tree = TREE_PLACES.map((place, i) => createOne(scene, heightAt, treeState(saved, i), { ...place, loot: true }, wallet));
  const wildState = (s, i) => {
    const g = s?.wildChests?.[i];
    return g && [g.x, g.z, g.ry].every(Number.isFinite) ? g : null;
  };
  const wilds = WILD.map(({ v }, i) => {
    const g = wildState(saved, i);
    return createOne(scene, heightAt, g, { x: g?.x ?? 0, z: g?.z ?? 0, ry: g?.ry ?? 0, v, wild: true, loot: true }, wallet);
  });
  // A free one in the park's gazebo.
  const { y: parkFloor, ...parkAt } = parkChestSpot(heightAt);
  const parkChest = createOne(scene, () => parkFloor, saved?.parkChest, { ...parkAt, v: 2, cost: 0, loot: true }, wallet);
  const list = [...tree, ...wilds, parkChest];
  let started = Array.isArray(saved?.wildChests), refilling = started && saved.wildRefill === true, wait = 1, freeWait = 0;
  // A save from when there were fewer gets the extra ones straight away.
  const fewer = (s) => Array.isArray(s?.wildChests) && s.wildChests.length < WILD.length;
  let filling = !started || fewer(saved), fillTries = 0;
  // Bring one up somewhere clear, well away from the player and from the others.
  function bringUp(p, instantly, freeOnly = false) {
    const down = wilds.map((c, i) => [c, WILD[i].w]).filter(([c]) => !c.up && (!freeOnly || !c.cost));
    if (!down.length) return false;
    for (let k = 0; k < 16; k++) {
      const at = wildSpot();
      if (!at || p && Math.hypot(at.x - p.x, at.z - p.z) < FAR || !instantly && Math.hypot(at.x - BED.x, at.z - BED.z) < FAR || wilds.some((c) => c.up && Math.hypot(at.x - c.x, at.z - c.z) < APART)) continue;
      let n = Math.random() * down.reduce((a, d) => a + d[1], 0), i = 0;
      while (i < down.length - 1 && (n -= down[i][1]) >= 0) i++;
      down[i][0].appear(at.x, at.z, Math.random() * Math.PI * 2, instantly);
      onMoved?.(at.x, at.z);
      return true;
    }
    return false;
  }
  // Every new game has a free one waiting out on the snow in front of the igloo.
  // (`true` is from when it came up right by the door: if it's still unopened there, it moves further out.)
  const starterDone = (s) => s?.starterGift === 2 || s?.starterGift === true && !(wildState(s, 0)?.up && !wildState(s, 0).opened);
  let freeGiven = starterDone(saved), freeTries = 0;
  function giveFree(p) {
    const c = wilds[0];
    if (c.up && c.opened) return; // being emptied: once that one has sunk away
    freeTries++;
    for (let k = 0; k < 12; k++) {
      const at = freeTries < 60 && starterSpot ? starterSpot() : wildSpot(MIDDLE);
      if (!at || p && Math.hypot(at.x - p.x, at.z - p.z) < 6 || wilds.some((o) => o !== c && o.up && Math.hypot(at.x - o.x, at.z - o.z) < 8)) continue;
      if (c.up) onMoved?.(c.x, c.z);
      c.appear(at.x, at.z, Math.random() * Math.PI * 2, !started);
      onMoved?.(at.x, at.z);
      freeGiven = true;
      return;
    }
  }
  function scatter(dt, p, hold) {
    if (!freeGiven) { giveFree(p); return; }
    const left = wilds.reduce((n, c) => n + (c.up && !c.opened), 0);
    if (filling) { // the very first ones are simply there, one a frame
      if (left >= WILD_COUNT || ++fillTries > 300) { started = true; filling = false; } else bringUp(p, true);
      return;
    }
    if (hold) return; // dying never brings a new one
    // There is always a free one somewhere.
    if ((freeWait -= dt) <= 0 && !wilds.some((c) => c.up && !c.opened && !c.cost)) { bringUp(p, false, true); freeWait = 0.5; }
    if (left <= REFILL_AT) refilling = true;
    if (left >= WILD_COUNT) refilling = false;
    if (refilling && (wait -= dt) <= 0) wait = bringUp(p, false) ? 8 + Math.random() * 14 : 0.5;
  }
  const field = createField(scene, list);
  const wasUp = new Set(wilds.filter((c) => c.up));
  let aimed = null;
  // Never through the bars: the ones under the tree only from inside the fence, the rest only from outside it.
  const accessible = (c, p) => c.room ? c.room(p) : c.gated === (gate?.inside(p) === true);
  return {
    // The player's whereabouts (null when they can't hear them), and which way they face, for the nearest one's shimmer.
    // `others` are presents that live elsewhere (see createRoomPresents) but shimmer and show their prompt the same way.
    // `hold`: the player is dead or in bed, so no new ones come up.
    update(dt, p, yaw, others = [], hold = false) {
      scatter(dt, p, hold);
      let near = null, nd = Infinity, heard = null, hd = Infinity, around = 0; // heard: the bars round the tree don't stop the sound
      for (const c of [...list, ...others]) {
        c.update(dt, p);
        c.showPrompt(false);
        if (!p || c.opened || c.up === false || (c.room && !c.room(p))) continue;
        const d = Math.hypot(c.x - p.x, c.z - p.z);
        if (d < hd) { hd = d; heard = c; }
        if (d < 12) around++;
        if (!accessible(c, p)) continue;
        if (d < nd) { nd = d; near = c; }
      }
      for (const c of wilds) if (c.up) wasUp.add(c); else if (wasUp.delete(c)) onMoved?.(c.x, c.z);
      field(p);
      if (near && nd < 4.6) near.showPrompt(true);
      if (heard) updateGiftShimmer(dt, hd, hd > 0.01 ? ((heard.x - p.x) * Math.cos(yaw) - (heard.z - p.z) * Math.sin(yaw)) / hd : 0, around);
    },
    look(ray) {
      let best = Infinity; aimed = null;
      for (const c of list) { if (!accessible(c, ray.origin)) continue; const d = c.look(ray); if (d < best) { best = d; aimed = c; } }
      return !!aimed;
    },
    get cost() { return aimed?.cost ?? 0; },
    open: () => !!(aimed && aimed.open()), // the one last looked at
    lookItem: (ray) => !!(aimed = list.find((c) => accessible(c, ray.origin) && c.lookItem(ray)) ?? null),
    // The loot of the one last looked at: its name with its rarity, and taking it (returns the inventory id, or null).
    // `more` is how many things are still in there.
    get lootId() { return aimed?.loot; },
    get lootLabel() { return aimed?.loot ? `${shownName(aimed.loot.slice(2))} (${rarityOf(aimed.loot).name})` : ''; },
    get more() { return 0; }, // each thing in it is picked up on its own
    take: () => aimed?.takeLoot() ?? null,
    pushOut(p, r, feet) { for (const c of list) c.pushOut(p, r, feet); },
    groundAt(p, r, feet) { let best = -Infinity; for (const c of list) best = Math.max(best, c.groundAt(p, r, feet)); return best; },
    restore(s) {
      if (!s) return;
      tree.forEach((c, i) => c.restore(treeState(s, i)));
      parkChest.restore(s.parkChest);
      if (!Array.isArray(s.wildChests)) return;
      wilds.forEach((c, i) => c.restore(wildState(s, i)));
      started = true; filling = fewer(s); fillTries = 0; refilling = s.wildRefill === true; freeGiven = starterDone(s); freeTries = 0;
    },
    save: () => ({ treeChests: tree.map((c) => c.save()), parkChest: parkChest.save(), ...(started ? { wildChests: wilds.map((c) => c.save()), wildRefill: refilling, starterGift: freeGiven ? 2 : false } : {}) }),
  };
}
