// The bulb cutscene: once the player walks out of the post office with Jebediah's nose, the Big Bulb flickers
// like mad, the band drags to a halt, the bulb snaps off its cord and smashes on the square. Fire spreads,
// everyone screams and runs about, and they all melt into puddles. Only their stick arms are left.
import * as THREE from 'three';
import { audioCtx, playMurmur } from './sound.js';
import { tex } from './townkit.js';
import { createFireSmoke } from './firesmoke.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const angLerp = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const FALL_AT = 4.6;
const MAX_FOLK = 48;
const JEB_CAP = 0.42; // Jebediah only half melts: he barely gets out
const isJeb = (f) => f.name === 'Jebediah';
// What's said when the player reaches him with his nose.
const LINES = [
  ['You', "Jebediah! I found your nose! Here, take it!", 3.4],
  ['Jebediah', "Oh... you've got my nose.", 2.8],
  ['Jebediah', "Well... I guess that doesn't matter now.", 3.4],
  ['You', "You don't want it?", 2.4],
  ['Jebediah', "Maybe you should plant it somewhere beautiful... up in the world above. I had always wanted to go see what's up there.", 6],
  ['Jebediah', "And maybe one day... it will grow.", 4],
];
const ARM_Y = 0.04; // a fallen arm's height above the floor

export function createCutscene(camera, underground, townFolk, makeSafe, saved) {
  const B = underground.bulb;
  const town = B.town;
  let done = !!saved?.bulbFallen, active = false, T = 0, impactT = -1, falling = null;
  let jebMelted = !!saved?.jebMelted, meltDoneT = -1; // Jebediah finally melts after his last words
  let jebT = -1, jeb = null, savedJeb = Array.isArray(saved?.jebSpot) && saved.jebSpot.every(Number.isFinite) ? saved.jebSpot : null, outT = 0, holdT = 0, baseYaw = 0, basePitch = 0, shake = 0, flickOn = true, flickNext = 0;
  const center = new THREE.Vector3(); // where the bulb hit, town space
  const wireHome = B.wires.map((w) => ({ w, p: w.position.clone(), q: w.quaternion.clone(), s: w.scale.clone() }));
  const spotI = B.spot.intensity;

  const taken = new Set(Array.isArray(saved?.sticksTaken) ? saved.sticksTaken.filter((k) => typeof k === 'string') : []);
  const sub = document.createElement('div');
  // Styled like the regular conversation box (dialogue.js): white box, dark border, name tag on top.
  sub.style.cssText = `position:fixed;left:50%;bottom:110px;transform:translateX(-50%);width:min(720px,86vw);display:none;
    background:rgba(250,252,255,.96);color:#1c2633;border:3px solid #1c2633;border-radius:18px;padding:16px 22px 14px;box-sizing:border-box;
    font-family:Arial,sans-serif;z-index:25;box-shadow:0 8px 24px rgba(0,0,0,.35);user-select:none;pointer-events:none`;
  sub.innerHTML = `<div class="nm" style="position:absolute;top:-18px;left:18px;background:#1c2633;color:white;font-weight:bold;
    padding:4px 14px;border-radius:10px;font-size:16px"></div><div class="tx" style="font-size:20px;line-height:1.4;min-height:56px;margin-top:4px"></div>
    <div style="text-align:right;font-size:13px;color:#6a7a8c;margin-top:6px">E / Space ▸</div>`;
  const subName = sub.querySelector('.nm'), subText = sub.querySelector('.tx');
  document.body.append(sub);
  const fx = new THREE.Group();
  town.add(fx);

  // Fire: lots of flickering flame tongues, one draw call.
  const flameGeo = (() => {
    const pts = [];
    for (let i = 0; i <= 12; i++) { const u = i / 12; pts.push(new THREE.Vector2(Math.max(0.001, Math.sin(Math.PI * Math.pow(u, 0.7)) * 0.32 * (1 - u * 0.4)), u)); }
    return new THREE.LatheGeometry(pts, 7);
  })();
  const FLAMES = 240;
  const flames = new THREE.InstancedMesh(flameGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), FLAMES);
  flames.frustumCulled = false; flames.count = 0;
  const flameInfo = [];
  const fireCols = [0xff3c0a, 0xff7a18, 0xffa22a, 0xffd04a].map((c) => new THREE.Color(c));
  for (let i = 0; i < FLAMES; i++) {
    flameInfo.push({ a: Math.random() * Math.PI * 2, r: Math.sqrt(Math.random()), h: 0, w: rnd(0.7, 1.5), ph: Math.random() * 20, sp: rnd(9, 16) });
    flames.setColorAt(i, fireCols[(Math.random() * 4) | 0]);
  }
  fx.add(flames);
  // Smoke puffs rising from the fire.
  const fireSmoke = createFireSmoke(80), smoke = fireSmoke.mesh;
  fx.add(smoke);
  // Broken glass.
  const SHARDS = 60;
  const shards = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.16), new THREE.MeshStandardMaterial({ color: 0xa8e2ff, emissive: 0x3aa8ff, emissiveIntensity: 0.5, transparent: true, opacity: 0.85, roughness: 0.15, flatShading: true }), SHARDS);
  shards.frustumCulled = false; shards.count = 0;
  const shardInfo = Array.from({ length: SHARDS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), s: rnd(0.4, 1.6) }));
  fx.add(shards);
  // Meltwater puddles, one per snowman.
  const puddleTex = tex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    gr.addColorStop(0, '#dff3ff'); gr.addColorStop(0.7, '#b6dcf2'); gr.addColorStop(1, 'rgba(160,205,235,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2;
    for (const r of [14, 26, 38]) { g.beginPath(); g.ellipse(w / 2 + 3, h / 2 - 2, r, r * 0.9, 0.3, 0, Math.PI * 2); g.stroke(); }
  });
  const puddleGeo = new THREE.CircleGeometry(1, 24); puddleGeo.rotateX(-Math.PI / 2);
  const puddles = new THREE.InstancedMesh(puddleGeo, new THREE.MeshStandardMaterial({ map: puddleTex, transparent: true, roughness: 0.05, metalness: 0.1, depthWrite: false }), MAX_FOLK);
  puddles.frustumCulled = false; puddles.count = 0;
  fx.add(puddles);

  // ---- Sound ----
  let master = null, buzz = null, roar = null, noise = null, nextScream = 0, nextCrackle = 0;
  function snd() {
    const a = audioCtx();
    if (!master) {
      master = a.createGain(); master.gain.value = 0.9; master.connect(a.destination);
      noise = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return a;
  }
  function burst(t, type, f, q, vol, len) {
    const a = snd(), s = a.createBufferSource(), bp = a.createBiquadFilter(), g = a.createGain();
    s.buffer = noise; bp.type = type; bp.frequency.value = f; bp.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(bp).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + len + 0.05);
  }
  function tone(t, type, f0, f1, vol, len) {
    const a = snd(), o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(master); o.start(t); o.stop(t + len + 0.05);
  }
  function startBuzz() {
    const a = snd(), t = a.currentTime;
    const o = a.createOscillator(), o2 = a.createOscillator(), bp = a.createBiquadFilter();
    buzz = a.createGain(); buzz.gain.value = 0;
    o.type = 'sawtooth'; o.frequency.value = 100; o2.type = 'square'; o2.frequency.value = 50;
    bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.8;
    o.connect(bp); o2.connect(bp); bp.connect(buzz).connect(master);
    o.start(t); o2.start(t);
    buzz.stopAll = () => { try { o.stop(); o2.stop(); } catch {} };
  }
  function startRoar() {
    const a = snd(), s = a.createBufferSource(), lp = a.createBiquadFilter();
    s.buffer = noise; s.loop = true; lp.type = 'lowpass'; lp.frequency.value = 420;
    roar = a.createGain(); roar.gain.value = 0;
    s.connect(lp).connect(roar).connect(master); s.start();
    roar.stopAll = () => { try { s.stop(); } catch {} };
  }
  // A wailing, wobbly snowman scream.
  function scream(t) {
    const a = snd(), len = rnd(0.6, 1.6), f0 = rnd(480, 950);
    const g = a.createGain(), bp = a.createBiquadFilter(), lfo = a.createOscillator(), lg = a.createGain();
    bp.type = 'bandpass'; bp.frequency.value = rnd(1100, 2200); bp.Q.value = 1.6;
    lfo.frequency.value = rnd(6, 10); lg.gain.value = f0 * 0.06; lfo.connect(lg);
    for (const [type, det] of [['sawtooth', 1], ['triangle', 1.01]]) {
      const o = a.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(f0 * 0.75 * det, t);
      o.frequency.linearRampToValueAtTime(f0 * 1.3 * det, t + len * 0.2);
      o.frequency.exponentialRampToValueAtTime(f0 * 0.6 * det, t + len);
      lg.connect(o.frequency); o.connect(bp); o.start(t); o.stop(t + len + 0.05);
    }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.05);
    g.gain.setValueAtTime(0.06, t + len * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    bp.connect(g).connect(master); lfo.start(t); lfo.stop(t + len + 0.05);
  }
  function stopSound() {
    if (buzz) { buzz.stopAll(); buzz.disconnect(); buzz = null; }
    if (roar) { roar.stopAll(); roar.disconnect(); roar = null; }
  }

  // ---- Bulb ----
  const tmp = new THREE.Vector3(), box = new THREE.Box3();
  const floorWorld = () => town.localToWorld(tmp.set(0, 0, 0)).y;
  const glassCenterWorld = (out) => B.bulb.localToWorld(out.set(0, -1.4, 0));
  function setFlicker(k) {
    B.light.intensity = 130 * k; B.spot.intensity = spotI * k;
    B.glassM.emissiveIntensity = 1.6 * k; B.fil.emissiveIntensity = 3 * k; B.halo.material.opacity = 0.28 * k;
  }
  function startFall() {
    for (const w of B.wires) B.pivot.attach(w); // the cord stays hanging; the bulb comes off it
    town.attach(B.bulb);
    falling = { vy: 0, spin: rnd(1.3, 1.8) * (Math.random() < 0.5 ? -1 : 1) };
    tone(snd().currentTime, 'square', 1400, 120, 0.12, 0.14);
    burst(snd().currentTime, 'highpass', 2500, 0.7, 0.25, 0.25);
    burst(snd().currentTime + 0.05, 'bandpass', 700, 0.6, 0.18, 0.8); // whoosh down
  }
  let landed = false;
  const segA = new THREE.Vector3(), segB = new THREE.Vector3();
  let segRA = 1, segRB = 1.3;
  function land(instant = false) {
    falling = null; landed = true;
    B.glass.visible = false; B.halo.visible = false;
    B.bulb.updateMatrixWorld(true);
    // Rest on the floor by what's actually visible (the hidden glass and glow halo hang lower).
    box.makeEmpty();
    B.bulb.traverseVisible((o) => { if (o.isMesh && !o.userData.outline) box.expandByObject(o, true); });
    if (box.isEmpty()) box.setFromObject(B.bulb, true);
    B.bulb.position.y += floorWorld() - box.min.y - 0.05;
    B.bulb.updateMatrixWorld(true);
    town.worldToLocal(glassCenterWorld(center)); center.y = 0;
    town.worldToLocal(B.bulb.localToWorld(segA.set(0, -0.05, 0))); // only the green socket is left solid: the glass is gone
    town.worldToLocal(B.bulb.localToWorld(segB.set(0, 0.8, 0)));
    // Match the socket's tapered cylinder instead of surrounding it with one
    // broad capsule.  In particular, its wide exposed end is solid without
    // making the narrower end feel like it has an invisible wall around it.
    const radial = (y, radius) => {
      const c = B.bulb.localToWorld(new THREE.Vector3(0, y, 0));
      const x = B.bulb.localToWorld(new THREE.Vector3(radius, y, 0));
      const z = B.bulb.localToWorld(new THREE.Vector3(0, y, radius));
      town.worldToLocal(c); town.worldToLocal(x); town.worldToLocal(z);
      return Math.max(Math.hypot(x.x - c.x, x.z - c.z), Math.hypot(z.x - c.x, z.z - c.z));
    };
    segRA = radial(-0.05, 0.42);
    segRB = radial(0.8, 0.55);
    B.glass.visible = false; B.halo.visible = false;
    B.spot.intensity = 0;
    B.light.color.set(0xff8a3a);
    B.light.position.set(center.x, 2.4, center.z);
    impactT = instant ? -100 : T;
    if (instant) outT = 100; // reloaded afterwards: the fire is long out
    // Glass flies everywhere.
    shards.count = SHARDS;
    for (const s of shardInfo) {
      s.p.set(center.x + rnd(-0.6, 0.6), instant ? 0.03 : rnd(0.3, 1.2), center.z + rnd(-0.6, 0.6));
      const a = Math.random() * Math.PI * 2, sp = rnd(2, 9);
      s.v.set(Math.cos(a) * sp, rnd(2, 6), Math.sin(a) * sp);
      s.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      if (instant) { s.p.x += Math.cos(a) * sp * 0.6; s.p.z += Math.sin(a) * sp * 0.6; s.v.set(0, 0, 0); }
    }
    if (!instant) {
      const t = snd().currentTime;
      tone(t, 'sine', 95, 32, 0.9, 0.7);
      burst(t, 'lowpass', 400, 0.7, 0.6, 0.5);
      burst(t, 'highpass', 2600, 0.6, 0.55, 0.9);
      for (let i = 0; i < 18; i++) tone(t + rnd(0, 0.6), 'sine', rnd(2600, 7200), rnd(2400, 7000), rnd(0.02, 0.06), rnd(0.1, 0.4));
      shake = 1;
    }
  }

  // ---- Snowmen ----
  const mtx = new THREE.Matrix4(), inv = new THREE.Matrix4();
  // Open floor beside the benches and in front of the stage, where everyone runs to and melts,
  // so their arms end up somewhere easy to reach.
  const SPOTS = [];
  for (const x of [-14.5, -11.5, -8.5, -5.5, -2.5, 0.5, 3.5, 6.5]) for (const z of [-12.8, -10.6, 10.6, 12.8]) SPOTS.push(new THREE.Vector2(x + Math.sin(x * 3 + z) * 0.4, z + Math.cos(x + z) * 0.3));
  for (const z of [-6, -3, 3, 6]) SPOTS.push(new THREE.Vector2(5.6, z));
  const used = new Set();
  function pickSpot(lx, lz) {
    let best = null, bd = Infinity;
    for (const sp of SPOTS) {
      if (used.has(sp) || Math.hypot(sp.x - center.x, sp.y - center.z) < 5.5) continue;
      const d = Math.hypot(sp.x - lx, sp.y - lz);
      if (d < bd) { bd = d; best = sp; }
    }
    if (!best) best = SPOTS.find((sp) => !used.has(sp)) || SPOTS[0];
    used.add(best);
    return best;
  }
  // Out of the bench row (or off the stage) first, then along to the spot.
  function routeTo(lp, sp) {
    const pts = [];
    if (lp.x > 8.3 && Math.abs(lp.z) < 9) pts.push(new THREE.Vector2(7.6, lp.z));          // off the front of the stage
    else if (lp.x < 3 && Math.abs(lp.z) < 9.2) pts.push(new THREE.Vector2(lp.x + 1, lp.z)); // step forward out of the bench
    const last = pts[pts.length - 1] || new THREE.Vector2(lp.x, lp.z);
    pts.push(new THREE.Vector2(last.x, sp.y), sp.clone());
    return pts;
  }
  function panic(f, instant) {
    const lp = town.worldToLocal(f.root.position.clone());
    const spot = pickSpot(lp.x, lp.z), route = routeTo(lp, spot);
    let len = 0, prev = new THREE.Vector2(lp.x, lp.z);
    for (const q of route) { len += q.distanceTo(prev); prev = q; }
    f.walk = null; f.turnTo = null;
    f.cut = { h: Math.random() * Math.PI * 2, d: 0, m: 0, meltAt: impactT + 1.5 + len / 3.4 + rnd(0, 1), dur: rnd(3.5, 5.5), arms: [], height: f.height, fy: floorWorld(), route, spot, cap: isJeb(f) && !jebMelted ? JEB_CAP : 1 };
    for (const m of f.body.children) if (m.userData.full) { if (m.userData.noArms) m.geometry = m.userData.noArms; else m.visible = false; }
    // The arms come off the body mesh and wave about on their own, so they don't melt with it.
    f.root.updateMatrixWorld(true);
    const fi = townFolk.list().indexOf(f);
    for (const [ai, a] of (f.arms || []).entries()) {
      const g = a.group;
      g.userData.key = fi + ':' + ai;
      g.visible = !taken.has(g.userData.key);
      mtx.copy(a.rel); g.matrixAutoUpdate = true;
      mtx.decompose(g.position, g.quaternion, g.scale);
      g.userData.base = { p: g.position.clone(), q: g.quaternion.clone(), ph: Math.random() * 6 };
      g.userData.v = 0;
      f.root.add(g);
      f.cut.arms.push(g);
    }
    if (instant) {
      f.root.position.copy(town.localToWorld(new THREE.Vector3(spot.x, 0, spot.y)));
      f.root.updateMatrixWorld(true);
      f.cut.m = f.cut.cap; f.cut.meltAt = -1e9; meltPose(f, f.cut.m);
      if (isJeb(f) && savedJeb) { f.root.position.copy(town.localToWorld(new THREE.Vector3(savedJeb[0], 0, savedJeb[1]))); f.root.rotation.y = savedJeb[2] || 0; f.root.updateMatrixWorld(true); }
      if (isJeb(f) && !jebMelted) f.cut.manual = true; // he got out, and stays where the player found him
      else dropArms(f, true);
      f.root.position.y = f.cut.fy;
    }
  }
  function meltPose(f, m) {
    const e = m * m * (3 - 2 * m);
    f.body.scale.set(1 + e * 0.9, Math.max(0.04, 1 - e * 0.96), 1 + e * 0.9);
    f.height = f.cut.height * Math.max(0.05, 1 - e);
  }
  function dropArms(f, instant) {
    const c = town.worldToLocal(f.root.position.clone());
    f.cut.arms.forEach((g, ai) => {
      if (g.parent === fx) return;
      g.updateMatrixWorld(true);
      inv.copy(fx.matrixWorld).invert();
      mtx.multiplyMatrices(inv, g.matrixWorld);
      mtx.decompose(g.position, g.quaternion, g.scale);
      fx.add(g);
      // Lying flat on the floor, pointing outward, just clear of the puddle.
      const a = ai * Math.PI + rnd(-0.7, 0.7) + f.phase, dx = Math.cos(a), dz = Math.sin(a), r0 = f.radius * 1.9 + 0.15;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(-dz, dx), 0)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
      g.userData.fall = { vy: 0, q, x: c.x + dx * r0, z: c.z + dz * r0 };
      if (instant) {
        g.position.set(g.userData.fall.x, ARM_Y, g.userData.fall.z); g.quaternion.copy(q); g.userData.fall = null;
      }
    });
  }
  function updateFolk(f, dt) {
    const c = f.cut, o = f.root.position;
    c.m = Math.min(c.cap, Math.max(0, (T - c.meltAt) / c.dur));
    meltPose(f, c.m);
    // Hop down off benches and the stage, then run about.
    const y = o.y;
    const sp = 3.4 * (1 - smooth(0.3, 0.9, c.m));
    if (sp > 0.02 && !c.manual) {
      const lp = town.worldToLocal(tmp.copy(o));
      let tx, tz;
      while (c.route.length > 1 && Math.hypot(c.route[0].x - lp.x, c.route[0].y - lp.z) < 0.3) c.route.shift();
      if (c.route.length > 1 || Math.hypot(c.route[0].x - lp.x, c.route[0].y - lp.z) > 0.3) { tx = c.route[0].x; tz = c.route[0].y; }
      else { c.h += (Math.random() - 0.5) * dt * 10; tx = c.spot.x + Math.sin(c.h) * 1.2; tz = c.spot.y + Math.cos(c.h) * 1.2; } // there: flail about on the spot
      const ddx = tx - lp.x, ddz = tz - lp.z, dl = Math.hypot(ddx, ddz) || 1, step = Math.min(dl, sp * dt);
      const nl = new THREE.Vector3(lp.x + ddx / dl * step, 0, lp.z + ddz / dl * step);
      const from = town.localToWorld(new THREE.Vector3(lp.x, 0, lp.z)), to = town.localToWorld(nl);
      o.x = to.x; o.z = to.z;
      if (step > 1e-4) f.root.rotation.y = angLerp(f.root.rotation.y, Math.atan2(to.x - from.x, to.z - from.z), Math.min(1, dt * 8));
      c.d += step;
    }
    // Settle toward the floor, plus a running hop on top (kept apart so it can't build up and jitter).
    c.baseY ??= y;
    c.baseY += (c.fy - c.baseY) * Math.min(1, dt * 7);
    o.y = c.baseY + (c.manual ? 0 : Math.abs(Math.sin(c.d * 5)) * 0.08 * (1 - c.m));
    f.body.rotation.z = Math.sin(c.d * 5) * 0.12 * (1 - c.m);
    if (c.manual) { // worn out: slow, heavy breaths and a tired sway
      f.body.scale.y *= 1 + Math.sin(T * 1.8) * 0.035;
      f.body.rotation.z = Math.sin(T * 1.1) * 0.06 + (c.sway || 0);
    }
    // Arms flail, then fall off and drop to the floor.
    if (c.m > 0.6) dropArms(f, false);
    for (const g of c.arms) {
      const b = g.userData.base;
      if (g.parent !== fx) {
        const e = c.m * c.m * (3 - 2 * c.m);
        g.position.set(b.p.x * (1 + e * 0.9), b.p.y * Math.max(0.04, 1 - e * 0.96), b.p.z * (1 + e * 0.9));
        const fl = c.manual ? 0.08 : 1; // flailing, or hanging limp once he's out
        g.quaternion.copy(b.q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.sin(T * 9 + b.ph) * 0.4 * fl, (c.manual ? -0.5 : 0.3) + Math.sin(T * 13 + b.ph) * 0.7 * fl)));
      } else if (g.userData.fall) {
        const fl = g.userData.fall;
        fl.vy -= 18 * dt; g.position.y += fl.vy * dt;
        g.position.x += (fl.x - g.position.x) * Math.min(1, dt * 6); g.position.z += (fl.z - g.position.z) * Math.min(1, dt * 6);
        g.quaternion.slerp(fl.q, Math.min(1, dt * 6));
        if (g.position.y <= ARM_Y) { g.position.set(fl.x, ARM_Y, fl.z); g.quaternion.copy(fl.q); g.userData.fall = null; }
      }
    }
  }

  // ---- Fire, smoke, glass, puddles ----
  const dummy = new THREE.Object3D();
  // The fire stops just short of where Jebediah ends up and stays off the player's way to him,
  // so nobody walks through flames to reach him.
  const fireFrom = new THREE.Vector3(), fireMe = new THREE.Vector3(); // where the player stands until then, and is now, town space
  function updateFx(dt, instant) {
    const since = T - impactT;
    town.worldToLocal(fireMe.copy(camera.position));
    if (jebT < 0) fireFrom.copy(fireMe);
    const spot = townFolk.list().find(isJeb)?.cut?.spot;
    const reach = spot ? Math.min(19, Math.max(5, Math.hypot(spot.x - center.x, (spot.y - center.z) / 0.85) - 3)) : 19;
    // Toward the player it goes no further than Jebediah either.
    const toL = Math.hypot(fireFrom.x - center.x, fireFrom.z - center.z) || 1, toX = (fireFrom.x - center.x) / toL, toZ = (fireFrom.z - center.z) / toL;
    const front = spot ? Math.max(5, (spot.x - center.x) * toX + (spot.y - center.z) * toZ - 3) : 19;
    const wayX = spot ? spot.x - fireFrom.x : 0, wayZ = spot ? spot.y - fireFrom.z : 0, wayL = wayX * wayX + wayZ * wayZ || 1;
    const fireR = Math.min(reach + 3, Math.max(0, since - 0.3) * 3.6);
    // Once the cutscene is over the fire dies down fast.
    const fade = done || jebMelted ? 1 - smooth(0, 3, outT) : 1;
    flames.count = fade > 0 ? FLAMES : 0;
    for (let i = 0; i < flames.count; i++) {
      const f = flameInfo[i], R = f.r * 19;
      const x = center.x + Math.cos(f.a) * R, z = center.z + Math.sin(f.a) * R * 0.85;
      const w = Math.min(1, Math.max(0, ((x - fireFrom.x) * wayX + (z - fireFrom.z) * wayZ) / wayL)); // nearest point on the player's way
      const clear = smooth(2, 3, Math.hypot(x - fireFrom.x - wayX * w, z - fireFrom.z - wayZ * w)) * smooth(1.5, 2.5, Math.hypot(x - fireMe.x, z - fireMe.z));
      const grow = R > reach || (x - center.x) * toX + (z - center.z) * toZ > front ? 0 : smooth(0, 1.3, (fireR - R) / 2.2) * fade * clear;
      const big = 0.6 + 1.9 * (1 - f.r * 0.6);
      const fl = 0.75 + 0.25 * Math.sin(T * f.sp + f.ph) + 0.1 * Math.sin(T * 23 + f.ph * 3);
      dummy.position.set(x, 0, z);
      dummy.rotation.set(Math.sin(T * 3 + f.ph) * 0.15, f.ph, Math.sin(T * 2.3 + f.ph) * 0.15);
      dummy.scale.set(f.w * grow * (0.9 + 0.1 * fl), Math.max(0.001, big * grow * fl), f.w * grow);
      dummy.updateMatrix();
      flames.setMatrixAt(i, dummy.matrix);
    }
    flames.instanceMatrix.needsUpdate = true;
    fireSmoke.update(T, center, Math.min(fireR, reach), fade);
    for (let i = 0; i < shards.count; i++) {
      const s = shardInfo[i];
      if (s.v.lengthSq() > 0) {
        s.v.y -= 20 * dt; s.p.addScaledVector(s.v, dt);
        s.r.x += s.v.x * dt; s.r.z += s.v.z * dt;
        if (s.p.y < 0.03) { s.p.y = 0.03; s.v.set(0, 0, 0); }
      }
      dummy.position.copy(s.p); dummy.rotation.copy(s.r); dummy.scale.set(s.s, s.s * 0.3, s.s);
      dummy.updateMatrix();
      shards.setMatrixAt(i, dummy.matrix);
    }
    shards.instanceMatrix.needsUpdate = true;
    // Firelight.
    const lit = smooth(0, 1.5, since);
    B.light.intensity = lit * (fade * (95 + 25 * Math.sin(T * 17) + 15 * Math.sin(T * 31.7)) + (1 - fade) * (14 + 2 * Math.sin(T * 3))); // embers glow after
    B.fil.emissiveIntensity = 3 * Math.max(0, 1 - since * 0.5);
    // Puddles under each melted snowman.
    let n = 0;
    for (const f of townFolk.list()) {
      if (!f.cut || n >= MAX_FOLK) continue;
      const lp = town.worldToLocal(tmp.copy(f.root.position));
      const r = f.radius * (0.2 + 1.7 * f.cut.m);
      dummy.position.set(lp.x, 0.02 + (n % 5) * 0.002, lp.z); dummy.rotation.set(0, n * 1.7, 0); dummy.scale.set(r, 1, r * 0.85);
      dummy.updateMatrix();
      puddles.setMatrixAt(n++, dummy.matrix);
    }
    puddles.count = n;
    puddles.instanceMatrix.needsUpdate = true;
  }

  // ---- Aftermath (after the cutscene, or reloaded after it) ----
  function aftermath() {
    B.ctl.off = true;
    if (B.bulb.parent !== town) {
      for (const w of B.wires) B.pivot.attach(w);
      town.attach(B.bulb);
      B.bulb.rotation.z += 1.5;
      land(true);
    }
    for (const f of townFolk.list()) if (!f.cut) panic(f, true);
  }

  // ---- Jebediah barely gets out; the player runs over and offers him his nose ----
  let jebFrom = null, jebTo = null, lineAt = -1, line = -1, nextMur = 0, lineIdx = 0, lineT = 0;
  function startJeb() {
    jebT = 0; outT = 0; lineAt = -1; line = -1; lineIdx = 0; nextMur = 0;
    jeb = townFolk.list().find(isJeb) || null;
    if (!jeb || !jeb.cut) { finish(); return; }
    jeb.cut.manual = true;
    jebFrom = jeb.root.position.clone();
    const d = camera.position.clone().sub(jebFrom).setY(0), dist = d.length();
    d.normalize();
    jebTo = jebFrom.clone(); // he stays put off to the side; the player walks over to him
    jeb.cut.dir = d;
  }
  function finish() {
    active = false; done = true; sub.style.display = 'none';
  }
  function updateJeb(dt) {
    jebT += dt;
    // He stumbles out of the smoke toward the player.
    const k = smooth(0, 4, jebT);
    jeb.root.position.x = jebFrom.x + (jebTo.x - jebFrom.x) * k;
    jeb.root.position.z = jebFrom.z + (jebTo.z - jebFrom.z) * k;
    jeb.cut.sway = 0;
    const face = camera.position.clone().sub(jeb.root.position);
    jeb.root.rotation.y = angLerp(jeb.root.rotation.y, Math.atan2(face.x, face.z), Math.min(1, dt * 5));
    // The player runs over to him.
    if (jebT > 1.2 && lineAt < 0) {
      const p = camera.position, to = jeb.root.position.clone().sub(p).setY(0), dist = to.length();
      if (dist > 2.0) {
        const y = p.y;
        p.addScaledVector(to.normalize(), Math.min(dist - 2.0, 5.5 * dt));
        makeSafe(p, 0.3);
        p.y = y;
        bob += dt * 11;
      }
      if (dist <= 2.05 || jebT > 10) { lineAt = jebT; lineIdx = 0; lineT = jebT + 0.4; }
    }
    camera.position.y += (Math.sin(bob) * 0.04 - lastBob); lastBob = Math.sin(bob) * 0.04;
    // The talk.
    if (lineAt >= 0) {
      // Each line stays up until the player presses E or Space.
      const i = jebT < lineT ? -1 : lineIdx, t = jebT - lineT;
      if (i < 0) return;
      if (i >= LINES.length) {
        sub.style.display = 'none';
        // His last words said, he shrinks and melts like the rest.
        if (!jebMelted && t > 0.8) { jebMelted = true; const c = jeb.cut; c.cap = 1; c.sway = 0; c.dur = 3.2; c.meltAt = T - c.m * c.dur; }
        if (jebMelted && jeb.cut.m >= 1 && jeb.cut.arms.every((g) => !g.userData.fall)) {
          if (meltDoneT < 0) meltDoneT = jebT;
          if (jebT - meltDoneT > 1.5) finish();
        }
        return;
      }
      if (i !== line) {
        line = i;
        subName.textContent = LINES[i][0]; subText.textContent = ''; nextMur = 0;
        sub.style.display = 'block';
      }
      const shown = Math.min(LINES[i][1].length, Math.floor(t * 45)); // types out like the other conversations
      if (subText.textContent.length !== shown) subText.textContent = LINES[i][1].slice(0, shown);
      // Mumbling while the words come out (slower, weaker for poor Jebediah).
      const jebTalking = LINES[i][0] === 'Jebediah';
      if (shown < LINES[i][1].length && jebT >= nextMur) { playMurmur(jebTalking ? 200 : 260, jebTalking ? 3.6 : 2.6); nextMur = jebT + (jebTalking ? rnd(0.08, 0.13) : rnd(0.07, 0.1)); } // for as long as the words are typing out
    }
  }
  let bob = 0, lastBob = 0;

  function reset() {
    landed = false; used.clear(); jebMelted = false; meltDoneT = -1; jebT = -1; jeb = null; savedJeb = null; sub.style.display = 'none';
    active = false; falling = null; impactT = -1; T = 0; done = false; outT = 0; taken.clear(); holdT = 0; flickNext = 0; shake = 0;
    stopSound();
    B.ctl.off = false;
    B.pivot.add(B.bulb);
    B.pivot.rotation.copy(B.pivotRot);
    B.bulb.position.copy(B.bulbPos); B.bulb.rotation.copy(B.bulbRot); B.bulb.scale.copy(B.bulbScale);
    for (const h of wireHome) { B.bulb.add(h.w); h.w.position.copy(h.p); h.w.quaternion.copy(h.q); h.w.scale.copy(h.s); }
    B.glass.visible = true; B.halo.visible = true;
    B.light.color.copy(B.lightColor); B.light.position.copy(B.lightPos);
    B.spot.intensity = spotI; B.light.intensity = 130;
    flames.count = smoke.count = shards.count = puddles.count = 0;
    for (const f of townFolk.list()) {
      if (!f.cut) continue;
      for (const g of f.cut.arms) g.removeFromParent();
      for (const m of f.body.children) if (m.userData.full) { m.geometry = m.userData.full; m.visible = true; }
      f.body.scale.set(1, 1, 1); f.body.rotation.set(0, 0, 0);
      f.height = f.cut.height;
      f.cut = null;
    }
  }

  return {
    get active() { return active; },
    get done() { return done; },
    // Darkness begins at the impact, not at the end of the aftermath/dialogue.
    get bulbBroken() { return landed || done; },
    get jebAlive() { return done && !jebMelted; },
    // The band's volume and tempo: dragging to a stop during the flicker, silent after.
    // The player holds out Jebediah's nose while talking to him.
    get offering() { return active && lineAt >= 0 && line <= 3; },
    get bandLevel() { return done ? 0 : active ? 1 - smooth(0.6, 4.4, T) : 1; },
    // Just outside the post office, heading back toward the square and Jebediah.
    // Out in the square, or just out of the post office / shop doors into the street between them.
    inTrigger(p) { const l = town.worldToLocal(tmp.copy(p)); return (l.x > -20 && l.x < 18) || (l.x > -34 && l.x <= -20 && Math.abs(l.z) < 3); }, // well clear of the post office door
    start() {
      reset();
      active = true; T = 0;
      baseYaw = camera.rotation.y; basePitch = camera.rotation.x;
      B.ctl.off = true;
      snd(); startBuzz();
    },
    reset,
    // E / Space during Jebediah's talk: on to the next line.
    advance() {
      if (!active || lineAt < 0 || jebT < lineT || lineIdx >= LINES.length) return;
      lineIdx++; lineT = jebT;
    },
    update(dt) {
      town.updateWorldMatrix(true, false);
      if (!active) {
        if (done) { T += dt; outT += dt; aftermath(); for (const f of townFolk.list()) if (f.cut && f.cut.m < 1) updateFolk(f, dt); updateFx(dt); }
        return;
      }
      T += dt;
      const a = snd(), now = a.currentTime;
      // 1. The bulb flickers like crazy and swings on its cord.
      if (T < FALL_AT) {
        if (T >= flickNext) {
          flickOn = !flickOn;
          flickNext = T + (flickOn ? rnd(0.03, 0.25) : rnd(0.03, 0.18)) * (1 - T / FALL_AT * 0.6);
          if (Math.random() < 0.5) burst(now, 'highpass', 3000, 0.8, 0.12, 0.05);
        }
        const k = flickOn ? (Math.random() < 0.1 ? 1.7 : rnd(0.7, 1.1)) : rnd(0, 0.08);
        setFlicker(k);
        if (buzz) buzz.gain.setTargetAtTime(flickOn ? 0.05 : 0.005, now, 0.01);
        B.pivot.rotation.x = B.pivotRot.x + Math.sin(T * 7) * 0.05 * T / FALL_AT + rnd(-0.01, 0.01);
        B.pivot.rotation.z = B.pivotRot.z + Math.sin(T * 5.3) * 0.06 * T / FALL_AT;
      } else if (!falling && impactT < 0) {
        if (buzz) { buzz.stopAll(); buzz = null; }
        setFlicker(0.9);
        startFall();
      }
      // 2. It drops and smashes.
      if (falling) {
        falling.vy -= 22 * dt;
        B.bulb.position.y += falling.vy * dt;
        B.bulb.rotation.z += falling.spin * dt;
        B.bulb.rotation.x += 0.3 * dt;
        setFlicker(Math.random() < 0.3 ? 0.2 : 1);
        B.bulb.updateMatrixWorld(true);
        box.setFromObject(B.bulb, true);
        if (box.min.y <= floorWorld()) { land(false); startRoar(); }
      }
      // 3. Fire spreads, everyone screams, runs about and melts.
      if (impactT >= 0) {
        const since = T - impactT;
        if (roar) roar.gain.setTargetAtTime(jebT >= 0 && lineAt >= 0 ? 0.13 : Math.min(0.35, since * 0.06), now, 0.3); // the fire drops back while they talk
        let running = 0, all = 0;
        for (const f of townFolk.list()) {
          if (!f.cut && since > 0.5 + ((f.phase * 7.3) % 1.2)) panic(f, false);
          if (f.cut) { updateFolk(f, dt); all++; if (!isJeb(f) && f.cut.m < 0.9) running++; }
        }
        if (since > 0.4 && T >= nextScream && running > 0) { scream(now + rnd(0, 0.1)); nextScream = T + rnd(0.1, 0.5) * 6 / Math.min(6, running + 1); }
        if (T >= nextCrackle) { burst(now, 'bandpass', rnd(1500, 5000), 1.5, rnd(0.05, 0.18) * (jebT >= 0 && lineAt >= 0 ? 0.4 : 1), rnd(0.02, 0.06)); nextCrackle = T + rnd(0.03, 0.2); }
        updateFx(dt);
        // Done once everyone has melted (and a moment to take it in).
        if (jebT < 0 && ((since > 5 && running === 0 && townFolk.list().every((f) => f.cut && f.cut.m >= f.cut.cap)) || since > 45)) {
          if (!holdT) holdT = T;
          if (T - holdT > 1 || since > 45) { holdT = 0; startJeb(); }
        }
        if (jebT >= 0) { if (jebMelted) { outT += dt; if (roar) roar.gain.setTargetAtTime(0, now, 1.5); } updateJeb(dt); } // the fire burns on until he has melted
        if (done && roar) roar.gain.setTargetAtTime(0, now, 1.5);
      }
      // Camera: watch the bulb, follow it down, then look over the burning square (then at Jebediah).
      const eyeTarget = new THREE.Vector3();
      if (jebT >= 0 && jeb) eyeTarget.copy(jeb.root.position).setY(jeb.root.position.y + jeb.height * 0.85);
      else if (impactT < 0) glassCenterWorld(eyeTarget);
      else {
        const since = T - impactT;
        eyeTarget.copy(center); eyeTarget.x += Math.sin(since * 0.18) * 3; eyeTarget.z += Math.sin(since * 0.23) * 5; eyeTarget.y = 1.2;
        town.localToWorld(eyeTarget);
      }
      const d = eyeTarget.sub(camera.position);
      const wantYaw = Math.atan2(-d.x, -d.z), wantPitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
      const k = Math.min(1, dt * (falling ? 7 : jebT >= 0 ? 3 : impactT < 0 ? 2.5 : 1.5));
      baseYaw = angLerp(baseYaw, wantYaw, k);
      basePitch += (wantPitch - basePitch) * k;
      shake = Math.max(0, shake - dt * 1.4);
      const sh = shake * shake * 0.05 + (T < FALL_AT ? 0.002 * T : 0);
      camera.rotation.set(basePitch + rnd(-sh, sh), baseYaw + rnd(-sh, sh), 0);
      if (Math.abs(camera.fov - 58) > 0.01) { camera.fov += (58 - camera.fov) * Math.min(1, dt * 1.5); camera.updateProjectionMatrix(); }
    },
    // The fallen bulb is solid: push a point (world, feet height given) out of it.
    pushOut(p, r, feet) {
      if (!landed) return;
      const l = town.worldToLocal(tmp.copy(p).setY(feet));
      if (l.y > 3.6) return;
      const ax = segB.x - segA.x, az = segB.z - segA.z;
      const t = Math.max(0, Math.min(1, ((l.x - segA.x) * ax + (l.z - segA.z) * az) / (ax * ax + az * az || 1)));
      const cx = segA.x + ax * t, cz = segA.z + az * t, dx = l.x - cx, dz = l.z - cz, d = Math.hypot(dx, dz);
      const R = THREE.MathUtils.lerp(segRA, segRB, t) + r;
      if (d >= R) return;
      const k = d > 1e-4 ? R / d : 0;
      const out = town.localToWorld(new THREE.Vector3(cx + (d > 1e-4 ? dx * k : R), l.y, cz + (d > 1e-4 ? dz * k : 0)));
      p.x = out.x; p.z = out.z;
    },
    // A fallen stick arm the player is looking at, close enough to pick up.
    stickAt(origin, dir) {
      if (active || !done) return null;
      const list = fx.children.filter((g) => g.userData.key && g.visible && !g.userData.fall);
      if (!list.length) return null;
      // Forgiving: pick the stick nearest the look ray within reach, not only an exact hit.
      let best = null, bestScore = Infinity;
      for (const g of list) {
        box.setFromObject(g, true);
        box.getCenter(tmp);
        const v = tmp.clone().sub(origin), along = v.dot(dir);
        if (along < 0 || along > 3.2) continue;
        const off = v.addScaledVector(dir, -along).length();
        const allow = 0.45 + along * 0.12;
        if (off > allow) continue;
        const score = off / allow + along * 0.05;
        if (score < bestScore) { bestScore = score; best = g; }
      }
      const g = best;
      if (!g) return null;
      return g;
    },
    takeStick(g) { g.visible = false; taken.add(g.userData.key); },
    save: () => {
      const j = done && townFolk.list().find(isJeb);
      const l = j && j.cut ? town.worldToLocal(j.root.position.clone()) : null;
      return { bulbFallen: done, jebMelted, sticksTaken: [...taken], jebSpot: l ? [+l.x.toFixed(3), +l.z.toFixed(3), +j.root.rotation.y.toFixed(3)] : savedJeb };
    },
  };
}
