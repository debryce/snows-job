import * as THREE from 'three';
import { audioCtx, playCheckmark } from './sound.js';

// Wrapping paper: every elf knocked out drops a torn scrap. Scraps are picked up by walking over them and kept
// in the seventh hotbar slot. Held in the hand, the scraps pile up into a bigger and bigger patchwork, and at 50
// they become one whole sheet of snowflake wrapping paper.
export const PAPER_SLOT = 6;
export const PAPER_GOAL = 50;

// Red festive paper with white snowflakes and little gold dots.
function paperCanvas(size = 256, border = false) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#c3242f'; g.fillRect(0, 0, size, size);
  // Soft diagonal sheen stripes.
  g.fillStyle = 'rgba(255,255,255,0.05)';
  for (let x = -size; x < size * 2; x += size / 6) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + size / 12, 0); g.lineTo(x + size / 12 - size, size); g.lineTo(x - size, size); g.fill(); }
  const flake = (x, y, r) => {
    g.save(); g.translate(x, y); g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.5, r * 0.14); g.lineCap = 'round';
    for (let k = 0; k < 6; k++) {
      g.rotate(Math.PI / 3);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r);
      g.moveTo(0, -r * 0.55); g.lineTo(-r * 0.25, -r * 0.78); g.moveTo(0, -r * 0.55); g.lineTo(r * 0.25, -r * 0.78);
      g.stroke();
    }
    g.restore();
  };
  const step = size / 4;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    flake(step * (i + 0.5 + (j % 2) * 0.5), step * (j + 0.5), step * 0.26);
    g.fillStyle = '#f4c64a'; g.beginPath(); g.arc(step * (i + (j % 2) * 0.5), step * (j + 0.5) + step * 0.5, step * 0.05, 0, 7); g.fill();
  }
  if (border) { g.strokeStyle = '#f4c64a'; g.lineWidth = size * 0.035; g.strokeRect(size * 0.04, size * 0.04, size * 0.92, size * 0.92); }
  return c;
}
let paperMat = null, sheetMat = null;
const mats = () => {
  if (!paperMat) {
    const t = new THREE.CanvasTexture(paperCanvas()); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    paperMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, side: THREE.DoubleSide });
    const t2 = new THREE.CanvasTexture(paperCanvas(512, true)); t2.colorSpace = THREE.SRGBColorSpace;
    sheetMat = new THREE.MeshStandardMaterial({ map: t2, roughness: 0.7, side: THREE.DoubleSide });
  }
  return [paperMat, sheetMat];
};

// A torn scrap: a jagged little polygon, a bit crumpled, with UVs picking a random patch of the pattern.
function scrapGeo(r, seed) {
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const shape = new THREE.Shape(), n = 9;
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI * 2, rr = r * (0.6 + rnd() * 0.55);
    const x = Math.cos(a) * rr * 1.25, y = Math.sin(a) * rr;
    if (k === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  const g = new THREE.ShapeGeometry(shape);
  const p = g.attributes.position, uv = g.attributes.uv, ou = rnd(), ov = rnd();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    p.setZ(i, Math.sin(x / r * 3 + seed) * r * 0.12 + Math.cos(y / r * 2.5 + seed) * r * 0.1);
    uv.setXY(i, ou + x * 2.2, ov + y * 2.2);
  }
  g.computeVertexNormals();
  return g;
}

// Paper is flat and two-sided, so its ink line is a slightly bigger black copy laid just behind it.
const inkM = new THREE.MeshBasicMaterial({ color: 0x17120f, side: THREE.DoubleSide });
function inkBehind(m, k, gap) {
  const o = new THREE.Mesh(m.geometry, inkM); o.scale.set(k, k, 1); o.position.z = -gap; o.userData.noInk = true; m.add(o);
  m.userData.noInk = true;
  return m;
}

// The complete sheet as it appears in the player's hand.  World props use
// this too, so placing the paper never turns it into a plain red block.
export function makeWrappingSheet() {
  const [, sm] = mats();
  const geo = new THREE.PlaneGeometry(0.17, 0.12, 12, 6), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / 0.17 + 0.5) * Math.PI) * 0.008 + (p.getY(i) < -0.04 ? (p.getY(i) + 0.04) * -0.25 : 0));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, sm);
  return inkBehind(m, 1.05, 0.0015);
}


// The held sheet, cut into a 10 x 5 jigsaw (one piece for each of the PAPER_GOAL scraps) that share their wavy edges exactly.
const PW = 0.17, PH = 0.12, PN = 10, PM = PAPER_GOAL / PN; // PN across, PM up
const seamM = new THREE.LineBasicMaterial({ color: 0x5a0f14, transparent: true, opacity: 0.55 });
let pieces = null;
function puzzlePieces() {
  if (pieces) return pieces;
  let sd = 4242;
  const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647) - 0.5;
  const cw = PW / PN, ch = PH / PM;
  const V = [], MH = [], MV = [];
  for (let j = 0; j <= PM; j++) for (let i = 0; i <= PN; i++) {
    const edge = i === 0 || i === PN || j === 0 || j === PM;
    V.push([-PW / 2 + i * cw + (edge && (i === 0 || i === PN) ? 0 : rnd() * cw * 0.35), -PH / 2 + j * ch + (edge && (j === 0 || j === PM) ? 0 : rnd() * ch * 0.35)]);
  }
  const v = (i, j) => V[j * (PN + 1) + i];
  // Each shared edge bulges one way or the other at its middle, like a tab.
  for (let j = 0; j <= PM; j++) for (let i = 0; i < PN; i++) {
    const a = v(i, j), b = v(i + 1, j), out = j === 0 || j === PM ? 0 : rnd() * ch * 0.8;
    MH.push([(a[0] + b[0]) / 2 + rnd() * cw * 0.15, (a[1] + b[1]) / 2 + out]);
  }
  for (let j = 0; j < PM; j++) for (let i = 0; i <= PN; i++) {
    const a = v(i, j), b = v(i, j + 1), out = i === 0 || i === PN ? 0 : rnd() * cw * 0.8;
    MV.push([(a[0] + b[0]) / 2 + out, (a[1] + b[1]) / 2 + rnd() * ch * 0.15]);
  }
  const mh = (i, j) => MH[j * PN + i], mv = (i, j) => MV[j * (PN + 1) + i];
  pieces = [];
  for (let j = 0; j < PM; j++) for (let i = 0; i < PN; i++) {
    const poly = [v(i, j), mh(i, j), v(i + 1, j), mv(i + 1, j), v(i + 1, j + 1), mh(i, j + 1), v(i, j + 1), mv(i, j)];
    // Filled starting at the bottom-right corner, the one pinched in the fist.
    pieces.push({ poly, d: Math.hypot((PN - 1 - i) * 1.15, j) + rnd() * 0.3 });
  }
  pieces.sort((a, b) => a.d - b.d);
  return pieces;
}
function puzzleGeo(count) {
  const pos = [], uv = [], seam = [];
  const z = (x, y) => Math.sin((x / PW + 0.5) * Math.PI) * 0.008 + (y < -0.04 ? (y + 0.04) * -0.25 : 0);
  const put = (arr, x, y, dz = 0) => arr.push(x, y, z(x, y) + dz);
  for (const { poly } of puzzlePieces().slice(0, count)) {
    const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k], b = poly[(k + 1) % poly.length];
      for (const [x, y] of [[cx, cy], a, b]) { put(pos, x, y); uv.push(x / PW + 0.5, y / PH + 0.5); }
      put(seam, a[0], a[1], 0.0004); put(seam, b[0], b[1], 0.0004);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const seams = new THREE.BufferGeometry();
  seams.setAttribute('position', new THREE.Float32BufferAttribute(seam, 3));
  return { geo, seams };
}

function paperIcon() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.beginPath(); g.moveTo(10, 16); g.lineTo(24, 9); g.lineTo(31, 14); g.lineTo(46, 8); g.lineTo(55, 22); g.lineTo(50, 34); g.lineTo(56, 48);
  g.lineTo(40, 56); g.lineTo(30, 51); g.lineTo(14, 55); g.lineTo(9, 40); g.lineTo(13, 29); g.closePath();
  g.save(); g.clip(); g.drawImage(paperCanvas(64), 0, 0); g.restore();
  g.strokeStyle = '#17120f'; g.lineWidth = 3; g.stroke();
  return c.toDataURL();
}

function rustle() {
  const a = audioCtx(); if (!a) return;
  const t = a.currentTime;
  // A short, soft fold of paper: several overlapping low-volume crinkles with
  // the abrasive hiss and artificial pickup chime filtered away.
  for (let k = 0; k < 4; k++) {
    const len = 0.045 + k * 0.012;
    const buf = a.createBuffer(1, Math.ceil(a.sampleRate * len), a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const env = Math.sin(Math.PI * i / d.length) * (1 - i / d.length);
      d[i] = (Math.random() * 2 - 1) * env;
    }
    const src = a.createBufferSource(); src.buffer = buf;
    const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 850 + k * 260; bp.Q.value = 0.7;
    const gn = a.createGain(); gn.gain.value = 0.035 - k * 0.004;
    src.connect(bp).connect(gn).connect(a.destination);
    src.start(t + k * 0.026);
  }
}

export function createWrapping(hud, holder, saved, onFirstPiece, scene) {
  let count = Number.isInteger(saved?.wrappingPaper) ? Math.max(0, Math.min(PAPER_GOAL, saved.wrappingPaper)) : 0;
  // Once the whole sheet has been made, elves stop dropping scraps, even after it's placed on the crafting table.
  let done = saved?.wrappingDone === true || count >= PAPER_GOAL || saved?.gardenPlaced?.paper === true;
  const icon = paperIcon();
  let iconShown = false;
  const render = () => {
    if (count > 0 && !iconShown) { hud.setIcon(PAPER_SLOT, icon); iconShown = true; }
    if (count === 0 && iconShown) { hud.clearIcon(PAPER_SLOT); iconShown = false; }
    hud.setCount(PAPER_SLOT, count > 0 && count < PAPER_GOAL ? count : 0);
    hud.setName(PAPER_SLOT, count >= PAPER_GOAL ? 'Wrapping Paper' : count > 0 ? `Wrapping Paper ${count}/${PAPER_GOAL}` : '');
  };

  // The held paper, rebuilt whenever the count changes. It is turned to face the camera.
  let builtFor = -1;
  function buildHeld() {
    builtFor = count;
    holder.clear();
    if (count <= 0) return;
    const [pm, sm] = mats();
    if (count >= PAPER_GOAL) {
      // One whole sheet, gently curled.
      const m = makeWrappingSheet(); m.position.set(-0.062, 0.04, 0); m.rotation.z = 0.12; // a corner crumpled in the fist
      holder.add(m);
    } else {
      // The sheet fills in like a jigsaw: each scrap is the next interlocking piece, spreading out from the fist.
      const { geo, seams } = puzzleGeo(count);
      const m = new THREE.Mesh(geo, sm); m.position.set(-0.062, 0.04, 0); m.rotation.z = 0.12;
      holder.add(inkBehind(m, 1.04, 0.0015));
      m.add(new THREE.LineSegments(seams, seamM));
    }
  }

  // Scraps lying about: { g, zone, t, y0: the floor under it, set: that floor has been looked up, fall }.
  const drops = [], MAX_LYING = 250; // far more than the whole sheet takes
  let groundAt = null, insideOf = null, seed = 3;
  let inside = []; // scraps saved inside the castle, laid out once the player is in there (it isn't built before)
  function lay(parent, zone, x, y, z, fall) {
    const [pm] = mats();
    const g = new THREE.Group();
    const m = new THREE.Mesh(scrapGeo(0.2, seed = seed % 80 + 1), pm);
    m.rotation.x = -Math.PI / 2;
    g.add(inkBehind(m, 1.1, 0.006));
    g.position.set(x, y + 0.3 + fall, z); parent.add(g);
    drops.push({ g, zone, t: Math.random() * 6, y0: y, set: false, fall });
    if (drops.length > MAX_LYING) drops.shift().g.removeFromParent();
  }
  const clearLying = () => { inside = []; for (const d of drops.splice(0)) d.g.removeFromParent(); };
  function load(s) {
    const good = (list) => (!done && Array.isArray(list) ? list.slice(0, MAX_LYING).filter((c) => Array.isArray(c) && c.length === 3 && c.every(Number.isFinite)) : []);
    for (const c of good(s?.scrapsLying)) lay(scene, 'surface', ...c, 0);
    inside = good(s?.scrapsInside);
  }
  const packed = (zone) => drops.filter((d) => d.zone === zone).map((d) => [d.g.position.x, d.y0, d.g.position.z].map((v) => +v.toFixed(2)));
  load(saved); render();
  return {
    icon,
    get count() { return count; },
    // Thrown down or picked back up by the player.
    add(n) { count = Math.max(0, Math.min(PAPER_GOAL, count + n)); if (count >= PAPER_GOAL) done = true; if (!count) holder.clear(); builtFor = -1; render(); },
    get complete() { return count >= PAPER_GOAL; },
    // An elf dropped a scrap at (x, y, z) in `parent` (the world it's in, tagged by zone name).
    drop(parent, zone, x, y, z) {
      if (done) return;
      const a = Math.random() * Math.PI * 2; // beside the elf, not under it
      lay(parent, zone, x + Math.cos(a) * 0.5, y, z + Math.sin(a) * 0.5, 1);
    },
    setGroundAt(fn, castleInside) { groundAt = fn; insideOf = castleInside; },
    clearLying,
    update(dt, zone, p, feetY, holding) {
      if (zone === 'castle' && inside.length && insideOf) for (const c of inside.splice(0)) lay(insideOf(), 'castle', ...c, 0);
      if (done && drops.length) for (const d of drops.splice(0)) d.g.removeFromParent(); // no useless leftovers
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        if (d.zone !== zone) continue;
        d.t += dt;
        if (!d.set && groundAt) { // the real floor there: a street, a slope, a wooden floor
          const y = groundAt(d.g.position.x, d.g.position.z, zone, d.y0);
          if (Number.isFinite(y)) d.y0 = y;
          d.set = true;
        }
        // Flutter down, then hover just off the ground, turning slowly so it catches the eye.
        if (d.fall > 0) d.fall = Math.max(0, d.fall - dt * 1.2);
        d.g.position.y = d.y0 + 0.3 + d.fall * d.fall * 1.0 + Math.sin(d.t * 2.2) * 0.04;
        d.g.rotation.y += dt * (0.12 + d.fall * 0.8);
        d.g.rotation.z = Math.sin(d.t * 1.7) * (0.15 + d.fall * 0.5);
        if (d.fall > 0 || count >= PAPER_GOAL) continue; // seen to land before it is picked up
        if (hud.canPickUp('s6') && Math.hypot(p.x - d.g.position.x, p.z - d.g.position.z) < 1.3 && Math.abs(feetY - d.y0) < 2) {
          d.g.removeFromParent(); drops.splice(i, 1);
          count++; rustle(); render();
          if (count === 1) { hud.select(PAPER_SLOT); onFirstPiece?.(); }
          if (count === PAPER_GOAL) { done = true; playCheckmark(); break; }
        }
      }
      if (holding && builtFor !== count) buildHeld();
      hud.setAmmo(holding ? (count >= PAPER_GOAL ? 'Wrapping Paper - complete!' : `${count} / ${PAPER_GOAL}`) : '');
    },
    reset() { clearLying(); count = 0; done = false; render(); builtFor = -1; },
    place() { if (count < PAPER_GOAL) return false; count = 0; render(); builtFor = -1; holder.clear(); return true; },
    // A live swap: carry on from where the old version got to.
    restore(s) {
      if (!Number.isInteger(s?.wrappingPaper)) return;
      count = Math.max(0, Math.min(PAPER_GOAL, s.wrappingPaper));
      done = done || s.wrappingDone === true || count >= PAPER_GOAL;
      if (Array.isArray(s.scrapsLying)) { for (let i = drops.length - 1; i >= 0; i--) drops.splice(i, 1)[0].g.removeFromParent(); load(s); }
      render();
    },
    save: () => ({ wrappingPaper: count, wrappingDone: done,
      scrapsLying: packed('surface'), scrapsInside: done ? [] : [...inside, ...packed('castle')] }),
  };
}
