import * as THREE from 'three';
import { outlineHeld } from './hand.js';
import { bake } from './bake.js';

// Santa's reindeer on their break in the castle backyard, once the sleigh has landed: they unhitch and wander
// off to their spots. Up on their hind legs, one lights a cigarette, one reads the newspaper and one scrolls on a phone;
// one lies down on its side for a nap with its eyes shut,
// and Rudolph just mooches about. Everything lives in the sleigh's own space (it sits still while parked).

const canvasTex = (w, h, draw) => {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
};
const newsTex = canvasTex(256, 192, (g, w, h) => {
  g.fillStyle = '#efeadc'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#1a1a1a'; g.font = 'bold 22px Georgia, serif'; g.textAlign = 'center'; g.fillText('NORTH POLE TIMES', w / 2, 26);
  g.fillRect(10, 33, w - 20, 2);
  g.font = 'bold 14px Georgia, serif'; g.fillText('SLEIGH LANDS SAFELY', w / 2, 52);
  g.fillStyle = '#888'; g.fillRect(14, 62, 100, 60);
  g.fillStyle = '#555';
  for (let y = 66; y < h - 8; y += 8) { g.fillRect(124, y, 118, 2); if (y > 128) g.fillRect(14, y, 100, 2); }
});
// This side of the folded sheet is viewed through the back of the planes.
// Reverse the texture once so the print reads normally from outside.
newsTex.repeat.x = -1;
newsTex.offset.x = 1;
const feedTex = (() => {
  const t = canvasTex(64, 512, (g, w, h) => {
    const cols = ['#e86a5a', '#5aa0e8', '#f2c443', '#7ac46a', '#b27ae8', '#e89a5a'];
    g.fillStyle = '#fafafa'; g.fillRect(0, 0, w, h);
    for (let y = 0, i = 0; y < h; y += 64, i++) {
      g.fillStyle = cols[i % cols.length]; g.fillRect(6, y + 6, w - 12, 36);
      g.fillStyle = '#999'; g.fillRect(6, y + 46, w - 20, 4); g.fillRect(6, y + 54, w - 34, 4);
    }
  });
  t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 0.25); return t;
})();
const zTex = canvasTex(64, 64, (g) => { g.fillStyle = '#fff'; g.strokeStyle = '#223'; g.lineWidth = 6; g.font = 'bold 52px sans-serif'; g.textAlign = 'center'; g.strokeText('Z', 32, 50); g.fillText('Z', 32, 50); });

export function createReindeerBreak(deer, parent) {
  const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
  const mk = (geo, mat, x, y, z, par, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); par.add(m); return m;
  };
  for (const r of deer) r.d.rotation.order = 'YXZ'; // pitch and roll in the reindeer's own frame
  const homes = deer.map((r) => ({ p: r.d.position.clone(), ry: r.d.rotation.y }));
  const hitJolts = deer.map(() => 0);
  const deerCentre = new THREE.Vector3(), closest = new THREE.Vector3();

  // --- Props, each hung off a reindeer's head (head space: muzzle points to -z) ---
  const props = [];
  const prop = (r, onBody) => { const g = new THREE.Group(); g.visible = false; (onBody ? r.d : r.head).add(g); g.userData.owner = r; props.push(g); return g; };
  // Cigarette in the corner of the mouth, a lighter flame to start with, then a glowing tip and smoke.
  const cig = prop(deer[0]);
  mk(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 8), M(0xf4f1ea), 0, 0, -0.11, cig, Math.PI / 2);
  mk(new THREE.CylinderGeometry(0.019, 0.019, 0.07, 8), M(0xd98a3a), 0, 0, -0.005, cig, Math.PI / 2); // filter
  const ember = mk(new THREE.SphereGeometry(0.022, 8, 6), M(0xff5a1a, { emissive: 0xff3300, emissiveIntensity: 1 }), 0, 0, -0.225, cig);
  const lighter = new THREE.Group(); lighter.visible = false; parent.add(lighter);
  mk(new THREE.BoxGeometry(0.06, 0.1, 0.03), M(0xd8302c), 0, 0, 0, lighter);
  mk(new THREE.BoxGeometry(0.055, 0.025, 0.028), M(0xb8b8b8, { metalness: 0.6, roughness: 0.3 }), 0, 0.062, 0, lighter); // metal top
  const flame = mk(new THREE.ConeGeometry(0.025, 0.08, 8), new THREE.MeshBasicMaterial({ color: 0xffb030 }), 0, 0.11, 0, lighter);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffe080 });
  const sparks = [0, 1, 2].map(() => mk(new THREE.SphereGeometry(0.008, 4, 3), sparkMat, 0, 0.08, 0, lighter));
  cig.position.set(0.09, -0.12, -0.3); cig.rotation.y = -0.5;
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0xdddddd, transparent: true, opacity: 0.5, depthWrite: false });
  const puffs = [0, 1, 2, 3, 4].map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), smokeMat.clone()); m.visible = false; parent.add(m); return m; });
  // Newspaper held up in front of the face: two pages folded in a shallow V.
  const paper = prop(deer[1], true);
  const pmat = new THREE.MeshStandardMaterial({ map: newsTex, roughness: 0.9, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const pg = new THREE.PlaneGeometry(0.42, 0.62); pg.translate(s * 0.21, 0, 0);
    if (s < 0) { const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5); }
    else { const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 0.5 + uv.getX(i) * 0.5); }
    const page = mk(pg, pmat, 0, 0, 0, paper, 0, s * 0.25);
    page.userData.noInk = true;
  }
  // Held between the front hooves (body space), tipped back toward the reader's face; the front page faces out.
  paper.position.set(0, -0.41, -1.27); paper.rotation.set(Math.PI / 2, 0, Math.PI);
  // Phone: a black slab with a glowing, scrolling feed, held under the nose.
  const phone = prop(deer[2], true);
  mk(new THREE.BoxGeometry(0.16, 0.3, 0.025), M(0x15161a, { roughness: 0.3 }), 0, 0, 0, phone);
  const screen = mk(new THREE.PlaneGeometry(0.14, 0.27), new THREE.MeshStandardMaterial({ map: feedTex, emissive: 0xffffff, emissiveMap: feedTex, emissiveIntensity: 0.8 }), 0, 0, 0.014, phone);
  screen.userData.noInk = true;
  // Held in both front hooves (body space), screen turned up to the reindeer's face.
  phone.position.set(0, -0.56, -1.0); phone.rotation.set(-Math.PI / 2, 0, 0);
  // Zzz floating up from the napper.
  const zs = [0, 1, 2].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: zTex, transparent: true, depthWrite: false })); s.visible = false; parent.add(s); return s; });
  for (const g of [cig, paper, phone, lighter]) outlineHeld(g, 0.012);
  // The napper's eyes: the open ones get hidden and little closed-eye curves shown instead.
  const nap = deer[3];
  const openEyes = nap.head.children.filter((c) => c.isMesh && Math.abs(c.position.y - 0.07) < 0.01 && c.position.z < -0.1 && c.position.z > -0.16 && Math.abs(c.position.x) > 0.1);
  const lidMat = new THREE.MeshBasicMaterial({ color: 0x1a1410 });
  const shutEyes = [-1, 1].map((s) => {
    const m = mk(new THREE.TorusGeometry(0.04, 0.011, 4, 10, Math.PI), lidMat, s * 0.145, 0.065, -0.145, nap.head, 0, s * (Math.PI - 0.7), Math.PI);
    m.visible = false; return m;
  });
  const setEyesShut = (shut) => { for (const e of openEyes) e.visible = !shut; for (const e of shutEyes) e.visible = shut; };
  // Speed: each reindeer is about a hundred pieces. Everything between its joints is merged; the joints, the napper's eyes
  // and the things they hold still move by themselves.
  for (const r of deer) {
    const joints = [r.d, r.head, r.neck, r.tail, ...r.legs.flatMap(({ leg, knee }) => [leg, knee])].filter(Boolean);
    const keep = [...joints, ...props, ...openEyes, ...shutEyes];
    for (const j of joints) bake(j, keep.filter((k) => k !== j));
  }
  const hoof = new THREE.Vector3(), tipW = new THREE.Vector3();

  // Spots in castle-local yard space [x, z, facing x, facing z], converted when the break starts.
  const SPOTS = [[-12, -24.5, 1, 0], [-11.5, -36.5, 1, 0.3], [12, -36, -1, 0.2], [12, -24.5, -1, -0.4]];
  const st = deer.map(() => ({ to: new THREE.Vector3(), face: 0, mode: 'off', t: 0, wait: 0 }));
  let active = false, toLocal = null, t = 0;
  const ROAM = { x0: -13, x1: 13, z0: -38, z1: -23 };
  const nearSleigh = (o) => Math.abs(o.x) < SX && o.z > SZ0 && o.z < SZ1;
  const roamSpot = () => {
    for (let k = 0; k < 20; k++) {
      const x = ROAM.x0 + Math.random() * (ROAM.x1 - ROAM.x0), z = ROAM.z0 + Math.random() * (ROAM.z1 - ROAM.z0);
      if (Math.abs(z + 30.5) < 3 && x > -9 && x < 10) continue; // keep off the sleigh and its shaft
      const o = toLocal(x, z);
      if (!nearSleigh(o)) return o;
    }
    return toLocal(-6, -25);
  };
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
  const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
  // The smoker's front legs work as arms: bigger, and out at the sides of his chest instead of tucked in under it
  // (k: 0 ordinary legs .. 1 arms).
  const asArms = (r, k) => r.legs.forEach(({ leg }, j) => {
    if (j > 1) return;
    leg.position.set((j ? 1 : -1) * (0.2 + 0.2 * k), -0.2 - 0.04 * k, -0.45 - 0.1 * k); leg.scale.setScalar(1 + 0.25 * k); leg.rotation.y = 0;
  });
  const goal = new THREE.Vector3(), bent = new THREE.Vector3(), qGoal = new THREE.Quaternion(), qSwing = new THREE.Quaternion();
  // Bend his right arm so the hoof gets to a point in the world, blended in by k.
  const reachTo = (r, at, k) => {
    const { leg, knee } = r.legs[1], U = 0.38 * leg.scale.x, F = 0.42 * leg.scale.x;
    r.d.updateWorldMatrix(true, false);
    r.d.worldToLocal(goal.copy(at)).sub(leg.position);
    const D = Math.min(U + F - 0.02, Math.max(0.2, goal.length())); goal.normalize();
    const bend = Math.acos(Math.min(1, Math.max(-1, (D * D - U * U - F * F) / (2 * U * F))));
    bent.set(0, -U - F * Math.cos(bend), -F * Math.sin(bend)).normalize();
    qGoal.setFromUnitVectors(bent, goal).premultiply(qSwing.setFromAxisAngle(goal, -0.9)); // elbow out to the side
    leg.quaternion.slerp(qGoal, k); knee.rotation.x = mix(knee.rotation.x, bend, k);
  };
  const setPose = (r, y, bodyX, front, frontKnee, back, backKnee) => {
    asArms(r, 0);
    r.d.position.y = y; r.d.rotation.x = bodyX; r.d.rotation.z = 0; if (r.neck) r.neck.rotation.x = 0;
    r.legs.forEach(({ leg, knee }, j) => { leg.rotation.x = j < 2 ? front : back; knee.rotation.x = j < 2 ? frontKnee : backKnee; leg.rotation.z = 0; });
  };
  const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  const mix = (a, b, k) => a + (b - a) * k;
  // Up on the hind legs (k: 0 on all fours .. 1 upright). Body tipped 1.4 rad back, hind legs straight down,
  // front legs [left, right] as [shoulder, knee, sideways] swings so the hooves can hold things.
  const NECK = 0.85;
  const upright = (r, k, L, R) => {
    const th = 1.4 * k; // almost straight up
    // Keeps the hind hooves on the ground: hip at body (y -0.2, z 0.5), hind leg 0.825 long.
    r.d.position.y = mix(1.0, (0.2 * Math.cos(th) + 0.5 * Math.sin(th) + 0.825) * r.d.scale.x, k); r.d.rotation.x = th; r.d.rotation.z = 0;
    if (r.neck) r.neck.rotation.x = -NECK * k; // neck held up straight, not thrown back
    r.legs.forEach(({ leg, knee }, j) => {
      const f = j === 0 ? L : j === 1 ? R : null;
      leg.rotation.x = f ? f[0] * k : -th; knee.rotation.x = f ? f[1] * k : 0; leg.rotation.z = f ? (f[2] || 0) * k : 0;
    });
  };

  const walkLegs = (r) => {
    const k = t * 7 + r.phase;
    setPose(r, 1.0 + Math.abs(Math.sin(k)) * 0.03, 0, 0, 0, 0, 0);
    r.legs.forEach(({ leg, knee }, j) => {
      const p = k + (j === 0 || j === 3 ? 0 : Math.PI);
      leg.rotation.x = Math.sin(p) * 0.4; knee.rotation.x = (j < 2 ? -1 : 1) * Math.max(0, Math.cos(p)) * 0.5;
    });
    r.head.rotation.x = Math.sin(k) * 0.05;
  };
  // Walking round the sleigh, not through it. The sleigh sits in the team's space at x -1.3..1.3, z 1.5..7.2;
  // the box has room added for a reindeer's own body, and the corners they walk round are just outside it.
  const SX = 2, SZ0 = 0.5, SZ1 = 7.9;
  const CORNERS = [[-2.5, 0.1], [2.5, 0.1], [2.5, 8.3], [-2.5, 8.3]].map(([x, z]) => new THREE.Vector3(x, 0, z));
  const crosses = (a, b) => { // does the straight line a -> b pass through the sleigh box?
    let t0 = 0, t1 = 1;
    for (const [p, q, lo, hi] of [[a.x, b.x, -SX, SX], [a.z, b.z, SZ0, SZ1]]) {
      const dd = q - p;
      if (Math.abs(dd) < 1e-6) { if (p < lo || p > hi) return false; continue; }
      let u0 = (lo - p) / dd, u1 = (hi - p) / dd; if (u0 > u1) [u0, u1] = [u1, u0];
      t0 = Math.max(t0, u0); t1 = Math.min(t1, u1); if (t0 > t1) return false;
    }
    return true;
  };
  const aimV = new THREE.Vector3();
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  // The next corner on the shortest way round, or null if the way is clear.
  const detour = (p, to) => {
    if (nearSleigh(p)) return aimV.set((p.x >= 0 ? 1 : -1) * (SX + 0.3), 0, p.z); // too close already: step away sideways first
    if (!crosses(p, to)) return null;
    let best = null, least = Infinity;
    for (const a of CORNERS) {
      if (flat(p, a) < 0.1 || crosses(p, a)) continue; // standing on it already, or can't be reached directly
      let rest = Infinity;
      if (!crosses(a, to)) rest = flat(a, to);
      else for (const b of CORNERS) if (b !== a && !crosses(a, b) && !crosses(b, to)) rest = Math.min(rest, flat(a, b) + flat(b, to));
      if (flat(p, a) + rest < least) { least = flat(p, a) + rest; best = a; }
    }
    return best;
  };
  return {
    get active() { return active; },
    // Reindeer stay rooted at their animated positions. The player is pushed out
    // of a body-sized circle instead of being allowed to pass through them.
    pushOut(p, radius, feet) {
      for (const r of deer) {
        r.d.getWorldPosition(deerCentre);
        if (feet > deerCentre.y + 1.25 || feet < deerCentre.y - 1.9) continue;
        const min = radius + 0.58 * r.d.scale.x;
        const dx = p.x - deerCentre.x, dz = p.z - deerCentre.z;
        const ds = dx * dx + dz * dz;
        if (ds >= min * min) continue;
        if (ds < 1e-8) { p.x += min; continue; }
        const k = min / Math.sqrt(ds);
        p.x = deerCentre.x + dx * k;
        p.z = deerCentre.z + dz * k;
      }
    },
    // Rudolph can be talked to while he's out on his break: close by and roughly in front of the player.
    nearRudolph(p, yaw) {
      if (!active || st[4].home) return false;
      deer[4].d.getWorldPosition(deerCentre);
      const dx = deerCentre.x - p.x, dz = deerCentre.z - p.z, d = Math.hypot(dx, dz);
      if (d > 2.8 || Math.abs(deerCentre.y - p.y) > 2) return false;
      return d < 0.01 || (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / d > 0.75;
    },
    // During the chat he stands still, turned to the player with his head up.
    faceRudolph(p, dt) {
      if (!active) return;
      const r = deer[4], k = Math.min(1, dt * 5);
      t += dt;
      parent.worldToLocal(goal.copy(p)).sub(r.d.position);
      setPose(r, 1.0, 0, 0, 0, 0, 0);
      r.d.rotation.y = turn(r.d.rotation.y, yawTo(goal.x, goal.z), k);
      r.head.rotation.x = mix(r.head.rotation.x, 0.12 + Math.sin(t * 2) * 0.04, k);
      r.tail.rotation.x = Math.sin(t * 6 + r.phase) * 0.3;
    },
    // A hit only startles the deer visually; it never changes its destination
    // or stored position.
    hit(ray, maxT) {
      let best = -1, bestT = maxT;
      deer.forEach((r, i) => {
        r.d.getWorldPosition(deerCentre);
        ray.closestPointToPoint(deerCentre, closest);
        const along = closest.clone().sub(ray.origin).dot(ray.direction);
        const rad = 0.78 * r.d.scale.x;
        if (along >= 0 && along <= bestT && closest.distanceToSquared(deerCentre) <= rad * rad) {
          best = i; bestT = along;
        }
      });
      if (best < 0) return false;
      hitJolts[best] = 0.34;
      return true;
    },
    updateHitJolts(dt) {
      deer.forEach((r, i) => {
        if (hitJolts[i] <= 0) return;
        hitJolts[i] = Math.max(0, hitJolts[i] - dt);
        const fade = hitJolts[i] / 0.34;
        r.d.rotation.z += Math.sin(hitJolts[i] * 70) * 0.09 * fade;
      });
    },
    // toLocalFn(castleX, castleZ) -> position in the sleigh's space. instant: skip the walk over.
    start(toLocalFn, instant) {
      toLocal = toLocalFn; active = true;
      deer.forEach((r, i) => {
        const s = st[i];
        if (i < 4) { const [x, z, fx, fz] = SPOTS[i]; s.to.copy(toLocal(x, z)); const f = toLocal(x + fx, z + fz).sub(s.to); s.face = yawTo(f.x, f.z); }
        else s.to.copy(roamSpot());
        s.mode = 'walk'; s.t = 0; s.wait = 0;
        if (instant) { r.d.position.x = s.to.x; r.d.position.z = s.to.z; if (i < 4) r.d.rotation.y = s.face; s.mode = i < 4 ? 'act' : 'idle'; s.t = 10; }
      });
    },
    // Santa's whistle: everyone drops what they're doing and trots back to their place in the team.
    recall() {
      if (!active) return;
      deer.forEach((r, i) => { const s = st[i]; s.to.copy(homes[i].p); s.mode = 'walk'; s.home = true; s.t = 0; s.delay = 0.9 + Math.random() * 1.3; });
    },
    get allBack() { return st.every((s) => s.home && s.mode === 'back'); },
    reset() {
      active = false;
      for (const s of st) s.home = false;
      deer.forEach((r, i) => { r.d.position.copy(homes[i].p); r.d.rotation.set(0, homes[i].ry, 0); r.head.rotation.set(0, 0, r.tilt); if (r.neck) r.neck.rotation.x = 0; r.d.scale.y = r.d.scale.x; });
      for (const p of props) p.visible = false;
      lighter.visible = false; setEyesShut(false);
      for (const r of deer) for (const { leg } of r.legs) leg.rotation.z = 0;
      for (const r of deer) asArms(r, 0);
      for (const p of puffs) p.visible = false;
      for (const z of zs) z.visible = false;
    },
    update(dt) {
      if (!active) return;
      t += dt;
      deer.forEach((r, i) => {
        const s = st[i], d = r.d;
        s.t += dt;
        r.tail.rotation.x = Math.sin(t * 6 + r.phase) * 0.3;
        d.scale.y = d.scale.x;
        if (s.mode === 'walk') {
          for (const p of props) if (p.userData.owner === r) p.visible = false;
          if (i === 0) lighter.visible = false;
          if (i === 3) { setEyesShut(false); for (const z of zs) z.visible = false; }
          if (i === 0) for (const p of puffs) p.visible = false;
          if (s.delay > 0) { s.delay -= dt; return; } // a moment to react to the whistle
          const aim = detour(d.position, s.to);
          if (aim) { const ax = aim.x - d.position.x, az = aim.z - d.position.z, ad = Math.hypot(ax, az); if (ad > 0.05) { const st2 = Math.min(ad, (s.home ? 1.9 : 1.3) * dt); d.position.x += ax / ad * st2; d.position.z += az / ad * st2; d.rotation.y = turn(d.rotation.y, yawTo(ax, az), Math.min(1, dt * 5)); } walkLegs(r); return; }
          const dx = s.to.x - d.position.x, dz = s.to.z - d.position.z, dist = Math.hypot(dx, dz);
          if (dist < 0.1) { s.mode = s.home ? 'back' : i < 4 ? 'act' : 'idle'; s.t = 0; s.wait = 2 + Math.random() * 4; return; }
          const stp = Math.min(dist, (s.home ? 1.9 : 1.3) * dt);
          d.position.x += dx / dist * stp; d.position.z += dz / dist * stp;
          d.rotation.y = turn(d.rotation.y, yawTo(dx, dz), Math.min(1, dt * 5));
          walkLegs(r);
          return;
        }
        if (s.mode === 'back') { // back in harness, facing forward, ready to go
          setPose(r, 1.0, 0, 0, 0, 0, 0);
          d.rotation.y = turn(d.rotation.y, homes[i].ry, Math.min(1, dt * 4));
          r.head.rotation.x = 0;
          return;
        }
        if (i < 4) d.rotation.y = turn(d.rotation.y, s.face, Math.min(1, dt * 3));
        const up = ss(0, 0.8, s.t);
        if (i === 0) { // smoker: one arm hangs at his side while the other stays raised by the cigarette
          const reach = ss(0.8, 1.6, s.t);
          asArms(r, up);
          upright(r, up, [-1.15, 0.4, -0.25], [-1.15, 0.4, 0.25]);
          cig.visible = true;
          r.head.rotation.x = mix(0, -1.0 - 0.25 * reach + NECK, up) + Math.sin(t * 0.6) * 0.04;
          if (reach > 0) { // hoof just below the end of the cigarette
            ember.updateWorldMatrix(true, false); ember.localToWorld(tipW.set(0, 0, 0)); tipW.y -= 0.16;
            reachTo(r, tipW, reach);
          }
          const lit = s.t > 2.0, lighting = s.t > 0.8 && s.t < 4.2;
          lighter.visible = lighting;
          if (lighting) {
            r.legs[1].knee.updateWorldMatrix(true, false);
            hoof.set(0, -0.4, 0); r.legs[1].knee.localToWorld(hoof); parent.worldToLocal(hoof);
            ember.updateWorldMatrix(true, false); tipW.set(0, 0, 0); ember.localToWorld(tipW); parent.worldToLocal(tipW); tipW.y -= 0.12;
            lighter.position.lerpVectors(hoof, tipW, 0.6 * reach);
            // Flick, flick... a couple of sparks, then the flame catches and holds under the tip.
            const flicking = s.t > 1.6 && s.t < 2.0, flameOn = s.t >= 2.0 && s.t < 3.3;
            flame.visible = flameOn || (flicking && Math.random() < 0.3);
            flame.scale.set(1, 0.8 + Math.random() * 0.5, 1);
            sparks.forEach((p, k) => { p.visible = flicking && Math.random() < 0.6; p.position.set((Math.random() - 0.5) * 0.06, 0.08 + Math.random() * 0.06, (Math.random() - 0.5) * 0.04); });
          }
          ember.material.emissiveIntensity = !lit ? 0.2 : s.t < 3.3 ? 0.4 + 1.2 * ss(2.0, 3.0, s.t) : 0.8 + 0.7 * Math.max(0, Math.sin(t * 1.3));
          const tip = ember.getWorldPosition(new THREE.Vector3()); parent.worldToLocal(tip);
          const smoking = s.t > 2.8;
          puffs.forEach((p, k) => {
            const a = ((t * 0.35 + k / puffs.length) % 1);
            p.visible = smoking;
            if (a < 0.03 || !p.userData.o) p.userData.o = tip.clone();
            const o = p.userData.o;
            p.position.set(o.x + Math.sin(a * 6 + k) * 0.15 * a, o.y + a * 1.6, o.z + Math.cos(a * 5 + k) * 0.15 * a);
            p.scale.setScalar(0.5 + a * 2.5); p.material.opacity = 0.45 * (1 - a);
          });
        } else if (i === 1) { // up on the hind legs, reading the paper held in both front hooves
          // Reach forward and spread the hooves onto the lower corners of the newspaper.
          upright(r, up, [1.2, 0.35, -0.18], [1.2, 0.35, 0.18]);
          paper.visible = up > 0.6;
          r.head.rotation.x = mix(0, -1.45 + NECK, up) + Math.sin(t * 0.4) * 0.04;
          r.head.rotation.y = Math.sin(t * 0.25) * 0.15; // reading along the lines
          paper.rotation.y = Math.sin(t * 0.7) * 0.03;
        } else if (i === 2) { // up on the hind legs, phone in both hooves, one hoof flicking up the screen
          const flick = (t * 0.6) % 1, swipe = flick < 0.25 ? Math.sin(flick / 0.25 * Math.PI) : 0;
          upright(r, up, [0.3, 1.2, 0.15], [0.3 + swipe * 0.12, 1.2 + swipe * 0.35, -0.15]);
          phone.visible = up > 0.6;
          r.head.rotation.x = mix(0, -1.65 + NECK, up);
          feedTex.offset.y = (Math.floor(t * 0.6) * 0.18 + Math.min(1, flick * 4) * 0.18) % 1;
        } else if (i === 3) { // lying down on its side, eyes shut, fast asleep
          const k = up;
          d.position.y = mix(1.0, 0.36 * d.scale.x, k); d.rotation.x = 0; d.rotation.z = 1.75 * k;
          r.legs.forEach(({ leg, knee }, j) => {
            leg.rotation.x = (j < 2 ? -0.45 : 0.35) * k; knee.rotation.x = (j < 2 ? 0.9 : -0.8) * k; leg.rotation.z = -0.25 * k;
          });
          r.head.rotation.x = 0.15 * k;
          setEyesShut(k > 0.9);
          d.scale.y = d.scale.x * (1 + Math.sin(t * 1.6) * 0.03 * k); // slow breathing
          const top = r.head.getWorldPosition(new THREE.Vector3()); parent.worldToLocal(top);
          zs.forEach((z, n) => {
            const a = (t * 0.25 + n / 3) % 1;
            z.visible = k > 0.9; z.position.set(top.x + Math.sin(a * 4) * 0.2, top.y + 0.3 + a * 1.4, top.z);
            z.scale.setScalar(0.2 + a * 0.3); z.material.opacity = Math.min(1, (1 - a) * 2);
          });
        } else { // Rudolph: sniffs about, then trots somewhere else
          setPose(r, 1.0, 0, 0, 0, 0, 0);
          r.head.rotation.x = -0.4 + Math.sin(t * 3) * 0.08;
          if (s.t > s.wait) { s.to.copy(roamSpot()); s.mode = 'walk'; }
        }
      });
    },
  };
}
