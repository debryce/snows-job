import * as THREE from 'three';
import { tex, wobble } from './townkit.js';
import { audioCtx } from './sound.js';
import { statEffects } from './gearstats.js';

// Chocolate coins in gold foil: every mob that is beaten spills a few. They hop out, hover and turn just off the
// ground, and are picked up by walking over them. The total is kept in the inventory bag.
const NAME = 'Chocolate Coins', R = 0.13, MAX_LYING = 300;

// The coin's face: crinkled gold foil, a beaded rim, a pressed star, and a torn corner showing the chocolate.
export function drawCoin(g, w) {
  const c = w / 2, disc = (r, col) => { g.fillStyle = col; g.beginPath(); g.arc(c, c, r * c, 0, 7); g.fill(); };
  g.fillStyle = '#c98a1c'; g.fillRect(0, 0, w, w);
  disc(0.98, '#e3a92f'); disc(0.8, '#a86c12'); disc(0.77, '#f3c64c');
  for (let i = 0; i < 46; i++) { // foil crinkles
    const a = i * 2.4, r0 = (0.1 + (i * 37 % 50) / 100) * c, r1 = r0 + c * 0.2;
    g.strokeStyle = i % 2 ? 'rgba(255,244,180,0.5)' : 'rgba(150,90,10,0.28)'; g.lineWidth = w * 0.012;
    g.beginPath(); g.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0); g.lineTo(c + Math.cos(a + 0.16) * r1, c + Math.sin(a + 0.16) * r1); g.stroke();
  }
  for (let i = 0; i < 28; i++) {
    const a = i / 28 * Math.PI * 2;
    g.fillStyle = '#fbe08a'; g.beginPath(); g.arc(c + Math.cos(a) * c * 0.885, c + Math.sin(a) * c * 0.885, w * 0.02, 0, 7); g.fill();
  }
  const star = (dx, dy, col) => {
    g.fillStyle = col; g.beginPath();
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = c * (i % 2 ? 0.23 : 0.52); g.lineTo(c + dx + Math.cos(a) * r, c + dy + Math.sin(a) * r); }
    g.closePath(); g.fill();
  };
  star(w * 0.015, w * 0.02, '#a0640f'); star(-w * 0.008, -w * 0.01, '#fff0a8'); star(0, 0, '#e8b136');
  // Torn foil.
  g.beginPath(); g.moveTo(w, w * 0.5); g.lineTo(w * 0.86, w * 0.54); g.lineTo(w * 0.84, w * 0.63); g.lineTo(w * 0.74, w * 0.68);
  g.lineTo(w * 0.73, w * 0.78); g.lineTo(w * 0.62, w * 0.84); g.lineTo(w * 0.6, w); g.lineTo(w, w); g.closePath();
  g.fillStyle = '#4a2612'; g.fill(); g.strokeStyle = '#ffeaa0'; g.lineWidth = w * 0.025; g.stroke();
}

function coinIcon() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  // Keep the pickup symbol literal: one thrown coin should look like one coin.
  g.fillStyle = '#17120f'; g.beginPath(); g.arc(32, 32, 29, 0, 7); g.fill();
  g.save(); g.beginPath(); g.arc(32, 32, 25.5, 0, 7); g.clip(); g.translate(6, 6); drawCoin(g, 52); g.restore();
  return c.toDataURL();
}

// A slightly crooked disc with a raised rim and a crimped edge, standing upright.
export function coinGeo(grow) {
  const t = 0.021, pts = [[0, -t], [0.78, -t], [0.84, -t * 1.5], [0.95, -t * 1.4], [1, 0], [0.95, t * 1.4], [0.84, t * 1.5], [0.78, t], [0, t]];
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r * R + (r ? grow : 0), y + Math.sign(y) * grow)), 40);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
    uv.setXY(i, x / R * 0.49 + 0.5, z / R * 0.49 + 0.5);
    if (r > R * 0.9) { const k = 1 + Math.sin(Math.atan2(z, x) * 20) * 0.014; p.setX(i, x * k); p.setZ(i, z * k); }
  }
  wobble(g, 0.006, 3); g.rotateX(Math.PI / 2);
  return g;
}

function clink() {
  const a = audioCtx(), t = a.currentTime;
  [[2350, 0], [3150, 0.055]].forEach(([f, d]) => {
    const o = a.createOscillator(), g = a.createGain(), s = t + d;
    o.type = 'triangle'; o.frequency.value = f * (0.97 + Math.random() * 0.06);
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.028, s + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.16);
    o.connect(g).connect(a.destination); o.start(s); o.stop(s + 0.18);
  });
}

export function createChocolateCoins(scene, hud, saved) {
  let count = Number.isInteger(saved?.chocolateCoins) ? Math.max(0, saved.chocolateCoins) : 0;
  const icon = coinIcon();
  const render = () => hud.setBagItem(NAME, icon, count);
  const geo = coinGeo(0), inkGeo = coinGeo(0.011);
  const foil = new THREE.MeshStandardMaterial({ map: tex(128, 128, drawCoin), roughness: 0.32, metalness: 0.35, emissive: 0x3a2600 });
  const ink = new THREE.MeshBasicMaterial({ color: 0x17120f, side: THREE.BackSide });
  const lying = [];
  let groundAt = null, insideOf = null;
  let inside = []; // coins saved inside the castle, laid out once the player is in there (it isn't built before)

  const add = (parent, zone, x, y, z, tx = x, tz = z, n = 1) => {
    const g = new THREE.Group(); g.add(new THREE.Mesh(geo, foil), new THREE.Mesh(inkGeo, ink));
    g.traverse((o) => { o.userData.noInk = true; }); g.userData.noMap = true;
    g.position.set(x, y + 0.3, z); g.rotation.y = Math.random() * 6; parent.add(g);
    lying.push({ g, n, zone, x, y, z, tx, tz, t: 0, phase: Math.random() * 6 });
    // Coins never go away. When very many lie about, the oldest joins the one nearest to it, which is then worth both.
    if (lying.length > MAX_LYING) {
      const old = lying[0]; let to = null, best = Infinity;
      for (const c of lying) { const d = Math.hypot(c.tx - old.tx, c.tz - old.tz); if (c !== old && c.zone === old.zone && d < best) { best = d; to = c; } }
      if (to) { to.n += old.n; lying.shift().g.removeFromParent(); }
    }
  };
  const good = (list) => (Array.isArray(list) ? list.filter((c) => Array.isArray(c) && c.length >= 3 && c.every(Number.isFinite)) : []);
  const lay = (parent, zone, [x, y, z, n = 1]) => { add(parent, zone, x, y, z, x, z, Math.max(1, Math.floor(n))); lying[lying.length - 1].t = 1; };
  const load = (s) => { for (const c of good(s?.coinsLying)) lay(scene, 'surface', c); inside = good(s?.coinsInside); };
  const packed = (zone) => lying.filter((c) => c.zone === zone).map((c) => [c.tx, c.y, c.tz, c.n].map((v) => +v.toFixed(2)));
  load(saved); render();

  return {
    icon,
    get count() { return count; },
    setGroundAt(fn, castleInside) { groundAt = fn; insideOf = castleInside; },
    add(n) { count = Math.max(0, count + n); render(); },
    // A mob fell at (x, y, z) in `parent` (the world it's in, tagged by zone name).
    drop(parent, zone, { x, y, z }, n = 2.5) { // n: about the most it drops with ordinary luck
      n = statEffects.coins(n);
      const a0 = Math.random() * 6;
      for (let i = 0; i < n; i++) {
        const a = a0 + i / n * Math.PI * 2, r = 0.35 + Math.random() * 0.3 + n * 0.03;
        add(parent, zone, x, y, z, x + Math.cos(a) * r, z + Math.sin(a) * r);
      }
    },
    update(dt, zone, p, feetY) {
      let got = 0;
      if (zone === 'castle' && inside.length && insideOf) for (const c of inside.splice(0)) lay(insideOf(), 'castle', c);
      for (let i = lying.length - 1; i >= 0; i--) {
        const c = lying[i];
        if (c.zone !== zone) continue;
        c.t += dt;
        const k = Math.min(1, c.t / 0.55);
        const x = c.x + (c.tx - c.x) * k, z = c.z + (c.tz - c.z) * k;
        const settled = k === 1 && c.floor !== undefined && (c.look = (c.look + 1) % 16) !== 0; // lying still: it looks for the floor now and then
        const floor = settled ? c.floor : groundAt ? groundAt(x, z, c.zone, c.y) : c.y;
        if (k === 1 && !settled) { c.floor = floor; c.look ??= i % 16; }
        if (Number.isFinite(floor) && k === 1) c.y = floor;
        const base = Number.isFinite(floor) ? floor : c.y;
        c.g.position.set(x, base + 0.3 + Math.sin(k * Math.PI) * 0.8 + Math.sin(c.t * 2.2 + c.phase) * 0.05 * k, z);
        c.g.rotation.y += dt * (0.18 + (1 - k) * 1.5);
        if (k < 1 || Math.hypot(p.x - c.tx, p.z - c.tz) > 1.3 || Math.abs(feetY - base) > 2 || !hud.canPickUp('b:' + NAME)) continue;
        c.g.removeFromParent(); lying.splice(i, 1); got += c.n;
      }
      if (got) { count += got; render(); clink(); }
    },
    clearLying() { inside = []; for (const c of lying.splice(0)) c.g.removeFromParent(); },
    // A live swap: carry on from where the old version got to.
    restore(s) {
      if (!Number.isInteger(s?.chocolateCoins)) return;
      count = Math.max(0, s.chocolateCoins);
      for (const c of lying.splice(0)) c.g.removeFromParent();
      load(s); render();
    },
    save: () => ({ chocolateCoins: count, coinsLying: packed('surface'), coinsInside: [...inside, ...packed('castle')] }),
  };
}
