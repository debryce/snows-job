import { struck, slowOf, passed, shrugOff, takeSlowHit } from './slow.js';
import * as THREE from 'three';
import { santaSays } from './santavoice.js';
import { playBigThud, playMagicCharge, playMagicShot, playSantaStep, playWhoosh } from './sound.js';
import { santaBar } from './santabar.js';
import { createSantaMagic, MAGIC } from './santamagic.js';
import { createSantaLasso } from './santalasso.js';
import { createSantaShield } from './santashield.js';

// The fight with Santa in his living room, like a roguelike boss: slow, heavy moves that are always announced first, a
// handful of attack patterns picked at random, openings while he catches his breath, and two changes as he's worn down:
//   1. stomping about: fans of blasts, rings off a ground slam, belly flops, presents raining on marked spots
//   2. (60%) floats on his magic: also spins out spirals, vanishes and pops up elsewhere
//   3. (25%) furious: everything at once and quicker, now and then inside a whirl of snow (STORM) that anything thrown or shot bounces off
// Good gear alone doesn't beat him: his thick coat soaks up most of a hit (ARMOR) until he's dizzy
// (stars round his head), when hits count for more (OPEN). Only things the player can see cause it: enough hits landing
// (DAZE), spinning like a top, a belly flop that misses, or crashing down after the presents. Hacking at him up close while he isn't gets the player
// backhanded across the room after two to four blows (swat, patience): not much damage, but it ends the hacking. Each
// time he changes, ornaments shield him completely until they're smashed (santashield.js), and no hit can skip a change.
// The defeat: he stands swaying for a moment, a clean topple (no spinning), then sinking from SINK until SINK_END.
export const FALL_START = 1.4, FALL_END = 2.9, SINK = 5.6, SINK_END = 8.2;
const STORM = 8, CALM = 20; // seconds the whirl of his last change lasts, and until the next one
const RISE = 2.8; // timing unit for the long, deliberate transformation off the couch
const LAST = 0.01; // the share of his health nothing thrown or shot can take: the final blow has to be struck by hand
const HP = 5000, STAND_Y = 0.78, SIT_Y = 0.62, BOSS_SCALE = 2.65, PI = Math.PI;
const DAZE = 230, DAZE_GAP = 7; // health knocked off him that makes him see stars, and seconds of clear head after each time
const ARMOR = 0.35, OPEN = 1.4, GIFT_DAMAGE = 60; // a present on the head: about a third of a well-dressed player's health
const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const mix = (a, b, k) => a + (b - a) * k;
const rnd = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const phaseOf = (hp) => (hp > HP * 0.6 ? 1 : hp > HP * 0.25 ? 2 : 3);
// Arm poses: [upper arm forward, elbow bend, out to the side, forearm inward].
const ARM = {
  low: [0.45, 1.0, 0.4, 0.1], up: [2.75, 0.35, 0.35, 0], back: [2.6, 1.2, 0.55, 0], aim: [1.5, 0.05, 0.1, 0.05],
  wide: [0.35, 0.25, 1.4, 0], slam: [0.75, 0.1, 0.3, 0], knees: [0.6, 0.6, 0.25, 0.3], hang: [0.1, 0.15, 0.2, 0],
};

// fig: what buildFigure in santadinner.js made; block: the solid that moves with him; area: how far he may go.
export function createSantaBoss(room, solids, fig, block, { seatX, seatZ, area }) {
  const { santa, head, legs, arms, glow } = fig;
  const magic = createSantaMagic(room, solids, block);
  const lasso = createSantaLasso(room);
  const shield = createSantaShield(room, magic);
  let sinceGifts = 2, pestered = 0; // moves since the presents, and hits he has shrugged off
  let swat = 0; // seconds left of the backhand he answers close blows with
  // How many close blows he takes before that backhand, and how long he lets the player stand right by him: different each time.
  const newPatience = () => 2 + Math.floor(Math.random() * 3), newCrowdMax = () => 1.5 + Math.random() * 1.2;
  let patience = newPatience(), crowdMax = newCrowdMax();
  let nextOw = 0; // no grunt for every single blow
  let dazed = 0, clearHead = 0, knocked = false, flopHit = false; // hurt since he last saw stars, seconds until he can again, whether a blow did it, whether his flop landed on the player
  // He throws the real dinner cutlery down as he rises. These copies take over once they leave his hands.
  const droppedTools = arms.map(({ tool }, i) => {
    const o = tool.clone(true); o.visible = false; o.userData.noMap = true; room.add(o);
    return { o, i, vy: 0, vx: 0, vz: 0, landed: false };
  });
  let utensilsDropped = false;
  let cur = null; // { hp, dead, x, z, yaw }: what is saved; null while there's no fight
  let mode = 'stalk', st = 0, was = 0, phase = 1, wait = 2, lastMove = '', crowd = 0, safe = 0, flash = 0;
  let x = 0, z = 0, yaw = 0, clock = 0, stepP = 0, amp = 0, hover = 0, jump = 0, scale = 1, sit = 0, side = 1, spin = 0;
  let tx = 0, tz = 0, fx = 0, fz = 0, charge = 0, charging = 0, steam = 0, whirl = 0, circle = null;
  let ropeX = 0, ropeZ = 0, ropeVX = 0, ropeVZ = 0; // how the player is moving, for aiming the lasso
  let grab = null; const grabAt = { x: 0, z: 0 }; // where the lasso is dragging a caught player, this frame
  let feet = 0, hit = () => {}, evapPuff = 0, lassoCaught = false, slowShot = false, attackSpike = false; // the player's, this frame
  // The pose he's in, and the one he's easing toward.
  const P = { lean: 0, crouch: 0, look: 0, L: [...ARM.low], R: [...ARM.low] }, want = { lean: 0, crouch: 0, L: ARM.low, R: ARM.low, rate: 8 };
  const q = new THREE.Quaternion(), qt = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), v2 = new THREE.Vector3();
  const body = new THREE.Vector3();
  const pose = (L, R = L, lean = 0, crouch = 0, rate = 8) => { want.L = L; want.R = R; want.lean = lean; want.crouch = crouch; want.rate = rate; };
  const go = (m) => {
    if (m !== 'lasso') lasso.hide();
    // Choose once for the whole move, so an attack is visibly all ice or all coal.
    if (['volley', 'ring', 'leap', 'gifts', 'spiral', 'blink', 'seekers'].includes(m)) attackSpike = Math.random() < 0.42;
    mode = m; st = was = 0;
  };
  const at = (t) => was < t && st >= t;
  const here = () => ({ x, y: 1, z });
  function dropUtensils(animate = true) {
    utensilsDropped = true;
    droppedTools.forEach((d) => {
      if (animate) {
        arms[d.i].tool.updateWorldMatrix(true, false);
        arms[d.i].tool.getWorldPosition(d.o.position);
        arms[d.i].tool.getWorldQuaternion(d.o.quaternion);
      } else {
        d.o.position.set(seatX + (d.i ? 0.7 : -0.7), 0.08, seatZ - 1.2 - d.i * 0.25);
        d.o.rotation.set(0, d.i ? 0.45 : -0.5, Math.PI / 2);
      }
      d.vx = d.i ? 1.25 : -1.25; d.vz = -1.5 - d.i * 0.35; d.vy = animate ? 2.2 : 0;
      d.landed = !animate; d.o.visible = true;
    });
  }
  function updateUtensils(dt) {
    if (!utensilsDropped) return;
    for (const d of droppedTools) {
      if (d.landed) continue;
      d.vy -= 9 * dt; d.o.position.x += d.vx * dt; d.o.position.y += d.vy * dt; d.o.position.z += d.vz * dt;
      d.o.rotation.x += dt * (d.i ? 9 : -8); d.o.rotation.z += dt * 6;
      if (d.o.position.y <= 0.08) { d.o.position.y = 0.08; d.o.rotation.x = 0; d.o.rotation.z = Math.PI / 2; d.landed = true; }
    }
  }

  // Keep a spot out of the furniture and inside the living room.
  function settle(o, r = 0.5 * BOSS_SCALE) {
    for (let n = 0; n < 2; n++) {
      for (const b of solids) {
        if (b === block) continue;
        const ex = Math.min(o.x - b[0] + r, b[1] + r - o.x), ez = Math.min(o.z - b[2] + r, b[3] + r - o.z);
        if (ex <= 0 || ez <= 0) continue;
        if (ex < ez) o.x = o.x - b[0] < b[1] - o.x ? b[0] - r : b[1] + r;
        else o.z = o.z - b[2] < b[3] - o.z ? b[2] - r : b[3] + r;
      }
      o.x = Math.min(area.x1, Math.max(area.x0, o.x)); o.z = Math.min(area.z1, Math.max(area.z0, o.z));
    }
    return o;
  }
  const settleSelf = () => { const o = settle({ x, z }); x = o.x; z = o.z; };
  const free = (a, b, r = 0.55 * BOSS_SCALE) => a > area.x0 && a < area.x1 && b > area.z0 && b < area.z1
    && !solids.some((s) => s !== block && a > s[0] - r && a < s[1] + r && b > s[2] - r && b < s[3] + r);
  function spotNear(p, lo, hi) {
    for (let i = 0; i < 40; i++) { const a = rnd(0, PI * 2), d = rnd(lo, hi), o = { x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d }; if (free(o.x, o.z)) return o; }
    return settle({ x, z });
  }
  const handAt = (i) => { arms[i].hand.updateWorldMatrix(true, false); return arms[i].hand.getWorldPosition(v); };
  const shotColor = () => (phase === 3 ? MAGIC.red : phase === 2 ? MAGIC.green : MAGIC.frost);
  // A fan of n blasts from a hand toward the player.
  function fan(i, p, n, speed, spread) {
    const h = handAt(i); v2.set(p.x - h.x, p.y - 0.55 - h.y, p.z - h.z);
    const flat = Math.max(1, Math.hypot(v2.x, v2.z)), a = Math.atan2(v2.z, v2.x);
    { n = n * 2 + 1; spread *= 0.75; } // lots of coal or ice either way
    for (let k = 0; k < n; k++) { const b = a + (k - (n - 1) / 2) * spread; magic.shoot(h.x, h.y, h.z, Math.cos(b) * speed, v2.y / flat * speed, Math.sin(b) * speed, { color: shotColor(), spike: attackSpike }); }
    magic.puff(h.x, h.y, h.z, 4, shotColor(), 1.5, 0.08); playMagicShot(here());
  }
  function ring(n, speed, off = 0) {
    n *= 2;
    for (let k = 0; k < n; k++) {
      const a = (k + off) / n * PI * 2, c = Math.cos(a), s = Math.sin(a);
      magic.shoot(x + c * 0.8, 0.75, z + s * 0.8, c * speed, 0, s * speed, { color: k % 2 ? MAGIC.red : MAGIC.green, r: 0.28, spike: attackSpike });
    }
    playMagicShot(here(), 0.7);
  }
  function thud(vol) { playBigThud(vol); magic.puff(x, 0.15, z, 16, MAGIC.snow, 5, 0.2); }
  function strikeNear(p, r, damage, shove) {
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
    if (d >= r || feet >= 1.2) return false;
    hit(damage, d ? dx / d : 1, d ? dz / d : 0, shove); return true;
  }

  let giftLevel = 1; // how hard this shower of presents is
  const SWAT = 0.7, SWAT_HIT = 0.4, SWAT_REACH = 5.5; // how long it takes, how much is left of it when it lands, how far it gets
  function startSwat() {
    if (swat > 0 || jump > 1 || scale < 0.6 || (mode === 'lasso' && lassoCaught) || ['tired', 'dead', 'rise', 'enrage'].includes(mode)) return;
    swat = SWAT; patience = newPatience(); playWhoosh(); santaSays('hah', here());
  }
  // Runs on top of whatever else he is doing, so hitting him never puts him off a move.
  function updateSwat(dt, p) {
    if (swat <= 0) return;
    if (['tired', 'dead', 'enrage'].includes(mode)) { swat = 0; return; }
    const before = swat; swat = Math.max(0, swat - dt);
    if (before > SWAT_HIT) pose(ARM.low, [1.45, 1.1, -0.75, 0.3], 0.1, 0.2, 30); else pose(ARM.low, [1.35, 0.08, 1.55, 0], -0.35, 0.2, 30);
    if (before <= SWAT_HIT || swat > SWAT_HIT) return;
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz) || 1;
    if (d > SWAT_REACH) return;
    safe = 0; hit(10, dx / d, dz / d, 34, 'fling'); playBigThud(0.55); if (Math.random() < 0.4) santaSays('laugh', here(), 0.8, 'after');
    magic.puff(p.x, p.y - 0.5, p.z, 10, MAGIC.snow, 4, 0.12);
  }

  function choose(p) {
    const inside = p.x > area.x0 - 1 && p.z < area.z1 + 1.5; // is the player in this room at all?
    const list = !inside ? ['gifts'] : ['volley', 'ring', 'leap', 'lasso', 'freeze', 'gifts', ...(phase > 1 ? ['blink', 'lasso'] : []), ...(phase > 1 && !shield.up ? ['spiral'] : []), ...(phase > 2 && !shield.up ? ['seekers'] : [])];
    const pick = list.filter((m) => m !== lastMove || list.length === 1);
    lastMove = inside && sinceGifts >= 3 ? 'gifts' : pick[Math.floor(Math.random() * pick.length)]; // never long without the presents
    sinceGifts = lastMove === 'gifts' ? 0 : sinceGifts + 1; go(lastMove); playMagicCharge(here());
  }
  // Dizzy, with stars round his head. byHit: a blow did it, so he rocks back first.
  const tired = (t, byHit = false) => { pestered = dazed = 0; knocked = byHit; go('tired'); wait = (t + 0.7) * (phase === 3 ? 0.8 : 1); clearHead = wait + DAZE_GAP; };
  // Slowed by a shot (ice sniper, slow ball) while he has the player caught: he lets go and the backhand never comes.
  const breakLasso = () => {
    const h = handAt(1); magic.puff(h.x, h.y, h.z, 16, MAGIC.frost, 4, 0.14);
    lassoCaught = false; playBigThud(0.35); santaSays('argh', here(), 0.9, true);
    stalk(); wait = Math.max(wait, 1.6); crowd = -1.3; // a moment to get away before he swings at them for being close
  };
  const stalk = () => { go('stalk'); wait = shield.up ? rnd(2, 3) : phase === 3 ? rnd(0.7, 1.3) : rnd(1.5, 2.5); side = Math.random() < 0.5 ? -1 : 1; };

  const moves = {
    // Off the couch: glares, throws down the cutlery, stands, and grows where the
    // player saw him.  Moving him across the room during this transformation read
    // as a teleport, especially while the furniture around him was fading.
    rise(p) {
      const T = st / RISE, atR = (k) => at(k * RISE); // the whole rise, slowed down RISE times
      if (atR(0.005)) {
        santaSays('growl', here()); fx = x; fz = z;
      }
      // Finish getting both boots under him before any scaling begins.  Growing
      // while his root was still in the seated pose made him appear to slip
      // through the couch and into the room behind it.
      sit = 1 - ss(0.32, 0.88, T);
      x = fx; z = fz; jump = 0;
      pose(T < 0.9 ? ARM.knees : T < 2.2 ? ARM.up : ARM.wide, undefined,
        T < 0.9 ? -0.35 : T < 2.2 ? -0.08 : 0.2, 0, 9);
      if (atR(0.58)) dropUtensils(true);
      if (atR(0.95)) { playBigThud(0.35); magic.puff(x, 0.15, z, 8, MAGIC.snow, 2.5, 0.13); }
      if (atR(2.2)) santaSays('roar', here(), 1);
      if (T > 2.2) charging = 1;
      if (T > 3.4) stalk();
    },
    // Slow and heavy: keeps a few metres off and circles the player, always facing them.
    stalk(p, dt, d) {
      pose(ARM.low, undefined, -0.08);
      const sp = [0, 1.9, 2.4, 3.1][phase], dx = (p.x - x) / (d || 1), dz = (p.z - z) / (d || 1), near = d > 6.5 ? 1 : d < 3.6 ? -0.8 : 0;
      const mx = dx * near - dz * side * 0.75, mz = dz * near + dx * side * 0.75, m = Math.hypot(mx, mz) || 1;
      const o = settle({ x: x + mx / m * sp * dt, z: z + mz / m * sp * dt }), moved = Math.hypot(o.x - x, o.z - z);
      if (moved < sp * dt * 0.4) side = -side; // bumped into something
      const before = Math.floor(stepP / PI); stepP += moved * 2.4; x = o.x; z = o.z;
      if (Math.floor(stepP / PI) > before) { if (phase === 1) playBigThud(0.12); playSantaStep(1.3, here()); }
      crowd = d < 4.1 || crowd < 0 ? crowd + dt : 0;
      if (pestered >= 5) { pestered = 0; go('frost'); return; } // enough of being hacked at
      if (crowd > crowdMax) { crowd = 0; crowdMax = newCrowdMax(); go('melee'); return; }
      if (st > wait) choose(p);
    },
    // Slings fans of blasts with the fork and the knife in turn.
    volley(p) {
      const n = [0, 3, 4, 6][phase], gap = phase === 3 ? 0.42 : 0.62, W = 0.9;
      if (st < W) { pose(ARM.low, ARM.back, 0.12, 0.2); charging = st / W; return; }
      const k = Math.floor((st - W) / gap), arm = (k + 1) % 2, into = st - W - k * gap;
      charging = 0.5;
      if (k < n) {
        const a = into < gap * 0.45 ? ARM.aim : ARM.low, b = into > gap * 0.35 ? ARM.back : ARM.low;
        pose(arm ? b : a, arm ? a : b, -0.2, 0.1, 15);
        if (k % 2 === 0 && at(W + k * gap)) santaSays(k ? 'hah' : ['rah', 'hah'], here());
        if (at(W + k * gap + 0.1)) fan(arm, p, phase === 1 ? (k % 2 ? 3 : 4) : phase === 2 ? 4 : 6, [0, 8.2, 8.8, 9.6][phase], 0.21);
      } else if (st > W + n * gap + 0.4) stalk();
    },
    // Both fists up, then slams the floor: rings of blasts with gaps to slip through.
    ring() {
      const T = 1.05, n = phase, gap = 0.75, c = st - T, k = Math.floor(c / gap), into = c - k * gap;
      if (at(T - 0.15)) santaSays('rah', here(), 0.9);
      for (let i = 0; i < n; i++) if (at(T + i * gap)) { thud(0.5); ring([0, 12, 14, 16][phase], 4.6, i * 0.5); }
      const down = c >= 0 && (k >= n - 1 || into < 0.3);
      charging = c < 0 ? st / T : 0.3;
      jump = down ? 0 : c < 0 ? ss(0.4, T - 0.12, st) * 0.5 * (1 - ss(T - 0.12, T, st)) : Math.sin((into - 0.3) / (gap - 0.3) * PI) * 0.5;
      pose(down ? ARM.slam : ARM.up, undefined, down ? -0.5 : 0.15, down ? 0.9 : 0.1, down ? 22 : 10);
      if (c > (n - 1) * gap + 0.6) stalk();
    },
    // Belly flop: the circle follows the player, stops, and then down he comes. The shockwave has to be jumped.
    leap(p, dt) {
      const W = phase === 3 ? 0.75 : 1.0, A = 1.0;
      if (at(0.005)) { const o = settle({ x: p.x, z: p.z }, 0.5); tx = o.x; tz = o.z; fx = x; fz = z; circle = magic.mark(tx, tz, 2, W + A); }
      if (st < W) {
        const o = settle({ x: p.x, z: p.z }, 0.5), k = Math.min(1, dt * 5); tx += (o.x - tx) * k; tz += (o.z - tz) * k;
        circle?.o.position.set(tx, 0.045, tz); pose(ARM.hang, undefined, -0.35, 0.95, 9); return;
      }
      if (at(W)) { playWhoosh(); santaSays('hup', here()); }
      if (at(W + A * 0.55)) santaSays('rah', here(), 0.9);
      if (st < W + A) {
        const a = (st - W) / A; x = mix(fx, tx, a); z = mix(fz, tz, a); jump = Math.sin(a * PI) * 3.6;
        pose(ARM.wide, undefined, a < 0.5 ? 0.25 : -0.7, 0, 9); return;
      }
      jump = 0; pose(ARM.slam, undefined, -0.45, 1, 25);
      if (at(W + A)) { x = tx; z = tz; settleSelf(); thud(0.95); flopHit = strikeNear(p, 3, 60, 105); if (phase === 3) ring(10, 4.8); }
      // The impact rolls outward in three distinct frost circles instead of
      // spending the whole attack on a single, easy-to-clear shockwave.
      for (let i = 0; i < 3; i++) if (at(W + A + i * 1.05)) magic.wave(x, z, 7.5, 32, 18); // nearly 8 m apart: time to land and jump again between them
      if (st > W + A + 2.2) { if (flopHit) stalk(); else tired(1); } // nothing soft to land on: he knocks himself silly
    },
    // Casts a loop of Christmas lights at the player's feet.  A clean hit yanks
    // them into punching range; his follow-through is slow enough to read and dodge.
    lasso(p, dt) {
      const WIND = 0.8, FLY = 0.72, LOCK = 0.4, LEAD = 0.6 * FLY * (1 - LOCK), PULL = 0.75, PUNCH = WIND + FLY + PULL;
      if (at(0.005)) { tx = ropeX = p.x; tz = ropeZ = p.z; ropeVX = ropeVZ = 0; lassoCaught = false; playMagicCharge(here()); }
      // He aims while he winds up and for the first part of its flight (LOCK), throwing it some way ahead of a running
      // player (LEAD), so just running on or strolling aside isn't enough. After that it no longer turns: a sprint aside
      // or a sudden change of direction at that point gets them out of it.
      if (dt > 0) {
        const k = 1 - Math.exp(-dt * 14);
        ropeVX += ((p.x - ropeX) / dt - ropeVX) * k; ropeVZ += ((p.z - ropeZ) / dt - ropeVZ) * k;
        ropeX = p.x; ropeZ = p.z;
      }
      if (st < WIND) { tx = p.x; tz = p.z; }
      else if (st < WIND + FLY * LOCK) {
        const k = 1 - Math.exp(-dt * 20);
        tx += (p.x + ropeVX * LEAD - tx) * k;
        tz += (p.z + ropeVZ * LEAD - tz) * k;
      }
      if (at(WIND)) santaSays('hah', here());
      const h = handAt(1), target = v2.set(lassoCaught ? p.x : tx, lassoCaught ? Math.max(0.75, p.y - 0.7) : 0.85, lassoCaught ? p.z : tz);
      if (st < WIND) {
        pose(ARM.low, ARM.back, -0.15, 0.25, 7); charging = st / WIND;
        lasso.draw(h, h, 0.01, clock); return;
      }
      if (st < WIND + FLY) {
        const k = ss(WIND, WIND + FLY, st);
        pose(ARM.low, ARM.aim, -0.12, 0.05, 16); charging = 0.5;
        lasso.draw(h, target, k, clock, k > 0.65); return;
      }
      if (at(WIND + FLY)) {
        lassoCaught = Math.hypot(p.x - tx, p.z - tz) < 1.6 && feet < 1.5;
        if (lassoCaught) {
          const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz) || 1;
          // Caught: only a slowing shot gets the player out (breakLasso). The game reels the player in to arm's reach (grab), then he punches.
          hit(7, dx / d, dz / d, 0); playWhoosh();
        }
      }
      // Held at arm's reach through the reel-in and his backhand wind-up.
      if (lassoCaught && st < PUNCH + 0.55) {
        const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz) || 1, reach = 0.55 * BOSS_SCALE + 0.75;
        grabAt.x = x + dx / d * reach; grabAt.z = z + dz / d * reach; grab = grabAt;
      }
      if (st < PUNCH) {
        pose(ARM.back, lassoCaught ? ARM.aim : ARM.low, lassoCaught ? -0.28 : 0, 0.25, 11);
        lasso.draw(h, target, lassoCaught ? 1 : 1 - (st - WIND - FLY) / PULL, clock, lassoCaught); return;
      }
      lasso.hide();
      if (lassoCaught) {
        // A backhand: the arm cocks across his chest, then sweeps out wide and sends them flying.
        const SW = PUNCH + 0.55;
        if (st < SW) { pose(ARM.low, [1.45, 1.1, -0.75, 0.3], 0.1, 0.3, 10); spin = 0; }
        else if (st < SW + 0.45) pose(ARM.low, [1.35, 0.08, 1.55, 0], -0.35, 0.2, 30);
        else pose(ARM.low, undefined, -0.08);
        if (at(SW - 0.1)) santaSays('rah', here(), 0.9);
        if (at(SW)) playWhoosh();
        if (at(SW + 0.07)) {
          const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz) || 1;
          safe = 0; hit(30, dx / d, dz / d, 34, 'fling'); playBigThud(0.7);
          magic.puff(p.x, p.y - 0.5, p.z, 10, MAGIC.snow, 4, 0.12);
        }
        if (at(SW + 0.75)) santaSays('laugh', here());
        if (st > SW + 0.9) { lassoCaught = false; stalk(); }
        return;
      }
      pose(ARM.low, undefined, -0.08);
      if (st > PUNCH + 0.65) stalk();
    },
    // Winds back and hurls one big, fast ball of ice. If it hits, the player is frozen solid for a second.
    freeze(p) {
      const W = phase === 3 ? 0.6 : 0.85;
      if (at(W - 0.08)) santaSays(['hah', 'rah'], here());
      if (st < W) { pose(ARM.low, ARM.back, -0.1, 0.2, 9); charging = st / W; if (Math.random() < 0.4) magic.puff(handAt(1).x, handAt(1).y, handAt(1).z, 1, MAGIC.frost, 1, 0.1); return; }
      if (at(W)) {
        const h = handAt(1); v2.set(p.x - h.x, p.y - 0.6 - h.y, p.z - h.z);
        const n = phase === 3 ? 3 : 1;
        for (let k = 0; k < n; k++) {
          const a = Math.atan2(v2.z, v2.x) + (k - (n - 1) / 2) * 0.22, flat = Math.max(1, Math.hypot(v2.x, v2.z)), sp = 11;
          magic.shoot(h.x, h.y, h.z, Math.cos(a) * sp, v2.y / flat * sp, Math.sin(a) * sp, { r: 0.42, damage: 15, shove: 6, freeze: true });
        }
        magic.puff(h.x, h.y, h.z, 8, MAGIC.frost, 2.5, 0.12); playMagicShot(here(), 0.8);
      }
      pose(ARM.aim, ARM.low, -0.25, 0.1, 16);
      if (st > W + 0.7) stalk();
    },
    // Rises to the ceiling and conducts while presents pour down on the marked spots. They hurt a lot, but each wave
    // leaves gaps to stand in: one lands where the player is, the rest keep apart from each other. Then he drops, worn out.
    gifts(p) {
      // Easier while the ornaments shield him: the player has those to deal with as well.
      if (at(0.005)) giftLevel = shield.up ? 1 : phase;
      const n = [0, 3, 4, 5][giftLevel], gap = [0, 1.25, 1.05, 0.95][giftLevel], fall = [0, 1.5, 1.3, 1.2][giftLevel], W = 0.9, R = 1.7;
      const end = W + (n - 1) * gap + fall + 0.35, w = Math.sin(st * 6) > 0;
      charging = 0.7 + 0.3 * Math.sin(st * 9); pose(w ? ARM.up : ARM.wide, w ? ARM.wide : ARM.up, 0.1, 0, 7);
      jump = st < end ? 2.2 * ss(0.1, W, st) : 2.2 * (1 - ss(end, end + 0.3, st));
      if (at(0.25)) santaSays('laugh', here(), 0.9);
      for (let k = 0; k < n; k++) if (at(W + k * gap)) {
        const spots = [{ x: p.x, z: p.z }], m = shield.up ? 8 : 10 + giftLevel * 2;
        for (let t = 0; t < 90 && spots.length < m; t++) {
          const o = { x: rnd(area.x0 - 0.5, area.x1 + 0.5), z: rnd(area.z0 - 0.5, area.z1 + 0.5) };
          if (free(o.x, o.z, 0.3) && spots.every((q) => Math.hypot(q.x - o.x, q.z - o.z) > R * 2 + 0.7)) spots.push(o);
        }
        // Only presents: no ice or coal bursts out of them. Their damage stays the same however furious he is (see hit).
        spots.forEach((o, i) => magic.gift(o.x, o.z, fall + (i ? rnd(0, 0.2) : 0), 0, false, { damage: GIFT_DAMAGE / (1 + (1 - cur.hp / HP) * 0.9), r: R, from: p }));
        playMagicShot(here(), 1.4);
      }
      if (at(end + 0.3)) { jump = 0; settleSelf(); thud(0.8); magic.wave(x, z, 7.5, 32, 17); }
      if (st > end + 0.6) tired(2);
    },
    // Arms out, spinning like a top, blasts pouring off both hands.
    spiral() {
      const W = 1.0, T = 3.8, gap = phase === 3 ? 0.13 : 0.17, i = Math.floor(st / gap);
      pose(ARM.wide); charging = Math.min(1, st / W);
      spin = 5.2 * ss(0.4, W, st) * (1 - ss(W + T - 0.3, W + T + 0.4, st));
      if (at(W - 0.2)) santaSays('roar', here(), 0.8);
      if (st > W && st < W + T && i > Math.floor(was / gap)) {
        const n = (phase === 3 ? 3 : 2) * 2;
        for (let k = 0; k < n; k++) {
          const a = st * 1.9 * side + k / n * PI * 2, c = Math.cos(a), s = Math.sin(a);
          magic.shoot(x + c * 0.9, 1.15, z + s * 0.9, c * 5, 0, s * 5, { color: [MAGIC.red, MAGIC.green, MAGIC.gold][k % 3], r: 0.24, life: 5, spike: attackSpike });
        }
        if (i % 3 === 0) playMagicShot(here(), 1.2);
      }
      if (st > W + T + 0.5) tired(2.2); // dizzy
    },
    // Up an invisible chimney: shrinks into a swirl of soot and pops out somewhere else, blasts first.
    blink(p) {
      if (at(0.005)) { const o = spotNear(p, 4, 7); tx = o.x; tz = o.z; }
      if (st < 0.5) { scale = 1 - ss(0.1, 0.45, st); spin = 14; pose(ARM.up, undefined, 0, 0.6, 14); if (Math.random() < 0.5) magic.puff(x, 1, z, 2, MAGIC.soot, 2, 0.16); return; }
      if (at(0.5)) { magic.puff(x, 1, z, 14, MAGIC.soot, 3, 0.2); playWhoosh(); x = tx; z = tz; magic.mark(x, z, 1.2, 0.75); }
      scale = ss(1.2, 1.42, st); spin = st < 1.45 ? 14 : 0; jump = st > 1.2 ? Math.max(0, 1 - (st - 1.2) * 3) * 1.2 : 0;
      if (at(1.2)) santaSays('hah', here());
      if (at(1.25)) { magic.puff(x, 0.6, z, 16, MAGIC.snow, 4, 0.2); ring(phase === 3 ? 12 : 8, 5); }
      pose(ARM.wide, undefined, 0.15, 0, 14);
      if (st > 1.9) { jump = 0; scale = 1; if (Math.random() < 0.5) { lastMove = 'volley'; go('volley'); } else stalk(); }
    },
    // Fat golden blasts that chase the player round the room.
    seekers() {
      pose(ARM.up, undefined, 0.15); charging = 1;
      const count = 14, gap = 0.14;
      if (at(0.5)) santaSays('rah', here(), 0.9);
      for (let k = 0; k < count; k++) if (at(0.65 + k * gap)) {
        const h = handAt(k % 2), a = yaw + (k - (count - 1) / 2) * 0.48 * 8 / count;
        magic.shoot(h.x, h.y, h.z, -Math.sin(a) * 5.2, 0.4, -Math.cos(a) * 5.2, { color: MAGIC.gold, r: 0.36, home: 2.55, life: 5.5, damage: 18, spike: attackSpike }); playMagicShot(here(), 0.8);
      }
      if (st > 0.65 + count * gap + 0.35) stalk();
    },
    // The player has been standing right by him: he cocks an arm, then backhands them away.
    melee() {
      pose(ARM.low, [1.45, 1.1, -0.75, 0.3], 0.1, 0.3, 12);
      if (at(0.5)) startSwat();
      if (st > 1.2) stalk();
    },
    // Somebody is hugging his belly: a blast of cold all round him.
    frost(p) {
      const W = 0.85, on = st < W;
      charging = Math.min(1, st / W); pose(on ? ARM.knees : ARM.wide, undefined, on ? -0.4 : 0.25, on ? 0.7 : 0, on ? 7 : 20);
      if (at(W - 0.12)) santaSays('rah', here(), 0.9);
      if (at(W)) {
        thud(0.6); playMagicShot(here(), 0.6); strikeNear(p, 3.2, 14, 70);
        for (let k = 0; k < 24; k++) { const a = k / 24 * PI * 2; magic.puff(x + Math.cos(a) * 1.5, 0.6, z + Math.sin(a) * 1.5, 1, MAGIC.frost, 4, 0.2); }
      }
      if (st > 1.5) stalk();
    },
    // Seeing stars, swaying with his hands on his knees: the time to hit him.
    tired() {
      if (knocked && st < 0.35) pose(ARM.wide, undefined, 0.4, 0.1, 18); // rocked back by the blow
      else pose(ARM.knees, undefined, -0.45 + Math.sin(st * 8) * 0.06, 0.45);
      if (at(0.35)) santaSays('groan', here(), 0.8);
      if (st > wait) stalk();
    },
    // Worn down a step: everything in the air has fizzled; he shakes with rage and blows the player back.
    enrage(p) {
      const on = st < 0.9;
      charging = 1; pose(on ? ARM.knees : ARM.wide, undefined, on ? -0.4 : 0.35, on ? 0.6 : 0, on ? 8 : 16);
      if (at(0.45)) santaSays('roar', here(), 1);
      if (at(0.95)) { playBigThud(0.9); magic.puff(x, 1, z, 24, shotColor(), 6, 0.2); playMagicCharge(here()); }
      for (let i = 0; i < 3; i++) if (at(0.95 + i * 0.3)) magic.wave(x, z, 8, 14, 11);
      if (st > 2.25) choose(p);
    },
    // Beaten: topples straight over, then sinks down into the floor, leaving only his
    // coat and hat behind (main.js drops those once he's gone).
    dead(p, dt) {
      // Reels back clutching his chest, his knees buckle as he reaches up, then he crashes down flat with his arms flung out.
      if (st < 0.55) pose(ARM.up, [1.2, 1.9, -0.5, 0.4], -0.3, 0, 7);
      else if (st < FALL_START) pose([2.9, 0.2, 0.5, 0], [1.2, 1.9, -0.5, 0.4], 0.28, 0.75, 5);
      else if (st < FALL_END + 0.5) pose(ARM.wide, undefined, 0, 0.2, 9);
      else pose(ARM.wide, undefined, 0, 0, 2);
      if (st < FALL_START + 0.3) { const back = (st < 0.55 ? 1.6 : 0.5) * dt; x += Math.sin(yaw) * back; z += Math.cos(yaw) * back; settleSelf(); } // staggering backward
      if (at(0.05)) playBigThud(0.35);
      if (at(0.75)) { playBigThud(0.5); magic.puff(x, 0.15, z, 8, MAGIC.snow, 2.5, 0.16); } // drops to his knees
      scale = 1 - ss(SINK_END - 0.2, SINK_END, st);
      if (at(FALL_END)) {
        playBigThud(1); playBigThud(0.8); santaSays('ugh', here(), 0.8);
        for (let i = 0; i < 3; i++) magic.puff(x + Math.sin(yaw) * (0.8 + i * 1.2), 0.2, z + Math.cos(yaw) * (0.8 + i * 1.2), 18, i === 1 ? MAGIC.soot : MAGIC.snow, 6, 0.26);
      }
      if (at(FALL_END + 0.45)) { playBigThud(0.4); magic.puff(x + Math.sin(yaw) * 2, 0.2, z + Math.cos(yaw) * 2, 10, MAGIC.snow, 3, 0.2); } // the bounce lands
      if (at(SINK)) playWhoosh();
      if (st > SINK && st < SINK_END && st >= evapPuff) { // the floor churns as he goes down
        evapPuff = st + 0.08;
        magic.puff(x + Math.sin(yaw) * 1.4 + rnd(-1.4, 1.4), 0.1, z + Math.cos(yaw) * 1.4 + rnd(-1.4, 1.4), 3, Math.random() < 0.4 ? MAGIC.soot : MAGIC.snow, 2.2, 0.18);
      }
    },
  };

  // Puts the figure where the numbers say.
  function draw(dt, p) {
    const k = 1 - Math.exp(-dt * want.rate), dead = mode === 'dead', fall = dead ? ss(FALL_START, FALL_END, st) : 0;
    const sink = dead ? ss(SINK, SINK_END, st) * 2.8 : 0;
    P.lean += (want.lean - P.lean) * k; P.crouch += (want.crouch - P.crouch) * k;
    for (let i = 0; i < 4; i++) { P.L[i] += (want.L[i] - P.L[i]) * k; P.R[i] += (want.R[i] - P.R[i]) * k; }
    amp += ((mode === 'stalk' ? 1 : 0) - amp) * Math.min(1, dt * 6);
    charge += (charging - charge) * Math.min(1, dt * 8);
    const floats = phase > 1 && !['tired', 'dead', 'leap', 'ring', 'rise', 'enrage', 'melee'].includes(mode);
    hover += ((floats ? (phase === 3 ? 0.5 : 0.35) : 0) - hover) * Math.min(1, dt * 3.5);
    const air = Math.min(1, hover * 3), walk = amp * (1 - air), bend = P.crouch * (1 - sit);
    const y = mix(STAND_Y, SIT_Y, sit) - 0.62 * (1 - Math.cos(bend)) + hover * (1 + Math.sin(clock * 2.1) * 0.25) + jump + walk * Math.abs(Math.sin(stepP)) * 0.07;
    const shake = ((mode === 'enrage' && st < 1) || false) ? Math.sin(clock * 60) * 0.03 : 0;
    // He swells in several weighty breaths instead of snapping to boss size.
    const growK = mode === 'rise' ? ss(1.02 * RISE, 2.65 * RISE, st) : 1;
    const growPulse = mode === 'rise' ? Math.sin(growK * PI * 5) * 0.045 * Math.sin(growK * PI) : 0;
    const grown = mix(1, BOSS_SCALE, growK) * (1 + growPulse);
    santa.visible = scale > 0.02; santa.scale.setScalar(Math.max(0.02, scale) * grown);
    const drop = dead && st >= FALL_START ? Math.pow(Math.min(1, (st - FALL_START) / (FALL_END - FALL_START)), 3) : fall;
    santa.position.set(x, mix(y, 0.62, drop) + (grown - 1) * STAND_Y - sink + (dead && st > FALL_END ? Math.sin(Math.min(1, (st - FALL_END) / 0.45) * PI) * 0.25 : 0), z);
    // Falling: slow to tip, then gravity takes him and he slams down with a bounce.
    let fallA = mix(P.lean, PI / 2, fall), roll = 0;
    if (dead && st >= FALL_START) {
      const u = Math.min(1, (st - FALL_START) / (FALL_END - FALL_START)), g = u * u * u;
      const b = st > FALL_END ? Math.sin(Math.min(1, (st - FALL_END) / 0.45) * PI) * 0.16 : 0;
      fallA = mix(P.lean, PI / 2, g) - b; roll = 0.22 * g;
    }
    santa.rotation.set(fallA, yaw, roll + walk * Math.sin(stepP) * 0.09 + air * Math.sin(clock * 1.4) * 0.07 + shake + (mode === 'tired' ? Math.sin(st * 3.2) * 0.11 * Math.min(1, st * 3) : 0) + (dead && st < FALL_START ? Math.sin(st * 6) * 0.07 * Math.min(1, st * 3) : 0)); // dazed sway before he drops
    for (const { s, hip, knee, foot, thigh, shin } of legs) {
      const tl = mix(0.3, 0.45, sit), sl = mix(0.32, 0.495, sit), swing = walk * Math.sin(stepP) * s * 0.55 + air * Math.sin(clock * 1.7 + s) * 0.22;
      hip.position.set(s * 0.25, 0.12 + 0.02 * sit, -0.35 * sit);
      hip.rotation.x = swing + bend + sit * (PI / 2 - santa.rotation.x);
      knee.rotation.x = -bend * 2 - sit * PI / 2 - Math.max(0, -swing) * 0.6 - air * 0.35;
      knee.position.y = -tl; thigh.scale.y = tl; foot.position.y = -sl; shin.scale.y = sl; foot.rotation.x = bend;
    }
    arms.forEach(({ s, shoulder, elbow, hand, tool }, i) => {
      const a = i ? P.R : P.L;
      shoulder.rotation.set(a[0] - walk * Math.sin(stepP) * s * 0.3, 0, s * a[2]); elbow.rotation.set(a[1], s * a[3], 0);
      // The fork and knife point up, and forward when he's casting.
      q.copy(shoulder.quaternion).multiply(elbow.quaternion).invert();
      hand.quaternion.copy(q).multiply(qt.setFromEuler(e.set(-0.2 - 0.6 * charge, 0, -s * 0.12)));
      tool.visible = !utensilsDropped; tool.scale.setScalar(1);
      glow[i].visible = charge > 0.03; glow[i].scale.setScalar(0.03 + charge * (0.2 + Math.sin(clock * 25 + i) * 0.03)); glow[i].material.color.setHex(shotColor());
    });
    // Eyes on the player; head down when he's out of breath.
    const down = mode === 'tired' || dead || spin > 1, d = Math.max(0.6, Math.hypot(p.x - x, p.z - z));
    const ly = Math.min(1, Math.max(-1, wrap(Math.atan2(-(p.x - x), -(p.z - z)) - yaw)));
    P.look += ((down ? 0 : ly) - P.look) * Math.min(1, dt * 8);
    head.rotation.set(down ? -0.25 * (1 - fall) : Math.min(0.5, Math.max(-0.5, Math.atan2(p.y - santa.position.y - 1.4, d))) - P.lean * 0.7, P.look, dead ? 0.25 * fall : Math.sin(clock * 27) * 0.012 * phase);
    flash = Math.max(0, flash - dt);
    fig.setAnger(dead ? 1 - fall : 1); fig.setFlash(flash > 0 ? 0.55 : phase === 3 && !dead ? 0.1 + 0.08 * Math.sin(clock * 9) : 0);
    // The box the player bumps into: none while he's overhead or gone.
    if (jump > 1 || scale < 0.5) block.fill(1e6);
    else { const bx = x + Math.sin(yaw) * 0.7 * fall, bz = z + Math.cos(yaw) * 0.7 * fall, r = 0.55 * grown + 0.2 * fall; block[0] = bx - r; block[1] = bx + r; block[2] = bz - r; block[3] = bz + r; }
  }
  // Whether the whirl is up. Its clock (kept in the saved fight) only runs once the ornaments are gone.
  const stormy = () => phase === 3 && !cur.dead && !shield.up && (cur.stormT || 0) % (STORM + CALM) < STORM;
  function clear() {
    magic.clear(); shield.clear(); pestered = dazed = clearHead = 0; sinceGifts = 2; lasso.hide(); santaBar.hide(); santa.scale.setScalar(1); fig.setFlash(0);
    for (const l of legs) l.foot.rotation.x = 0;
    for (const o of glow) o.visible = false;
    hover = jump = spin = charge = charging = crowd = safe = swat = flash = amp = sit = evapPuff = 0; scale = phase = 1; lastMove = ''; lassoCaught = false;
    utensilsDropped = false; for (const a of arms) a.tool.visible = true; for (const d of droppedTools) d.o.visible = false;
  }
  return {
    get on() { return !!cur; },
    get state() { return cur; },
    get grab() { return cur && !cur.dead ? grab : null; },
    // The fight as the game has it saved. Returns true if that isn't the one going on here (a load, or it's been reset).
    sync(f) {
      const ok = f && typeof f === 'object' && Number.isFinite(f.hp) ? f : null;
      if (ok === cur) return false;
      clear(); cur = ok;
      if (!cur) return true;
      if (cur.max !== HP) { cur.hp *= HP / (cur.max || 3000); cur.max = HP; } // his health was raised mid-fight: the bar stays where it was
      cur.hp = Math.min(HP, Math.max(0, cur.hp)); cur.dead = cur.dead === true || cur.hp <= 0;
      x = Number.isFinite(cur.x) ? cur.x : seatX; z = Number.isFinite(cur.z) ? cur.z : seatZ; yaw = Number.isFinite(cur.yaw) ? cur.yaw : 0;
      const misplaced = x < area.x0 || x > area.x1 || z < area.z0 || z > area.z1;
      if (misplaced && !cur.dead) { x = fx = seatX; z = fz = seatZ; yaw = 0; sit = 1; go('rise'); }
      else { settleSelf(); stalk(); wait = 2; }
      phase = phaseOf(cur.hp);
      if (!cur.dead && Array.isArray(cur.ornaments)) shield.raise(cur.ornaments.filter((o) => Number.isFinite(o?.x) && Number.isFinite(o?.z)));
      if (cur.dead) { go('dead'); st = was = Number.isFinite(cur.defeatT) ? Math.max(0, cur.defeatT) : 10; }
      dropUtensils(false);
      return true;
    },
    // left: how an earlier try left him ({ hp, max, ornaments }), or null: he carries on from there.
    start(left = null) {
      const hp = left?.hp > 0 ? Math.min(HP, left.hp * HP / (left.max || HP)) : HP;
      clear(); x = fx = seatX; z = fz = seatZ; yaw = 0; sit = 1; cur = { hp, max: HP, dead: false, x, z, yaw };
      phase = phaseOf(hp);
      if (Array.isArray(left?.ornaments)) shield.raise(left.ornaments.filter((o) => Number.isFinite(o?.x) && Number.isFinite(o?.z)), 2.7 * RISE); // once he has grown
      P.lean = -0.1; P.crouch = 0; P.L = [0.75, 1.2, 0.35, 0.2]; P.R = [1.3, 1.2, 0.35, 0.2]; go('rise');
    },
    // playerFeet: the player's height off the floor. onHit(damage, dx, dz, shove): he got them.
    update(dt, p, playerFeet, onHit) {
      if (dt <= 0) return;
      if (shield.up) shrugOff(cur); // no slowing him through his shield
      dt *= slowOf(cur) < 1 ? 0.65 : 1; // slowing hits him far less than ordinary mobs
      if (!cur.dead && !santaBar.shown) { magic.clear(); santaBar.show(cur.hp / HP, mode !== 'rise'); } // also when the player comes back in
      clock += dt; was = st; st += dt; safe = Math.max(0, safe - dt); clearHead = Math.max(0, clearHead - dt); charging = 0; spin = 0;
      feet = playerFeet; grab = null;
      hit = (damage, dx, dz, shove, chill) => {
        if (safe > 0 || cur.dead) return;
        safe = 0.7;
        // Santa becomes steadily more dangerous as the fight wears on, not just
        // at the two phase boundaries. Near defeat he deals almost double damage
        // and throws the player much farther with every kind of attack.
        const fury = 1 - cur.hp / HP;
        onHit(damage * (1 + fury * 0.9), dx, dz, shove * (1 + fury * 1.25), chill);
      };
      if (takeSlowHit(cur) && slowShot && mode === 'lasso' && lassoCaught && st < 2.85) breakLasso(); // 2.85: just before the backhand lands
      moves[mode](p, dt, Math.hypot(p.x - x, p.z - z));
      updateSwat(dt, p);
      if (spin > 0.5) yaw += spin * dt * side;
      else if (mode !== 'dead') yaw += wrap(Math.atan2(-(p.x - x), -(p.z - z)) - yaw) * Math.min(1, dt * (mode === 'tired' ? 0.6 : 2.2)); // slow to turn
      yaw = wrap(yaw);
      if (phase === 3 && mode !== 'dead' && (steam -= dt) <= 0 && scale > 0.9) { steam = 0.22; magic.puff(x, santa.position.y + 1.45, z, 1, MAGIC.snow, 1, 0.12); } // steaming
      if (phase === 3 && !cur.dead && !shield.up && mode !== 'rise') cur.stormT = (Number.isFinite(cur.stormT) ? cur.stormT : 0) + dt;
      if (stormy() && scale > 0.9 && (whirl -= dt) <= 0) {
        whirl = 0.045;
        for (let i = 0; i < 2; i++) { const a = clock * 7 + i * PI; magic.puff(x + Math.cos(a) * 1.9, santa.position.y - 0.4 + (clock * 1.7 + i * 1.5) % 3.2, z + Math.sin(a) * 1.9, 1, i ? MAGIC.frost : MAGIC.snow, 0.5, 0.13); }
      }
      magic.update(dt, p, feet, hit);
      updateUtensils(dt);
      draw(dt, p);
      body.set(x, santa.position.y + 0.55 * BOSS_SCALE, z);
      shield.update(dt, body, 1.45 * BOSS_SCALE, mode === 'tired' && !shield.up, santa.position.y + 2.05 * BOSS_SCALE, scale > 0.6, stormy());
      santaBar.update(dt, cur.hp / HP, phase, cur.dead, shield.out ? `Smash the ornaments! ${shield.left} left` : phase === 3 && !cur.dead && cur.hp <= HP * LAST ? 'Finish him up close!' : stormy() ? 'Projectiles bounce off him! Get in close!' : '', shield.out);
      cur.ornaments = shield.save();
      cur.x = x; cur.z = z; cur.yaw = yaw;
      if (cur.dead) cur.defeatT = st;
    },
    // A blow along the ray. Returns where it landed, or null.
    // `dealt` is how much it really took off him.
    punch(ray, damage, maxT) {
      if (!cur || cur.dead || mode === 'rise' || passed(cur)) return null;
      const orn = shield.aim(ray, maxT);
      if (scale < 0.6) return orn ? shield.strike(orn, damage) : null;
      const y = santa.position.y, size = BOSS_SCALE; let best = Infinity;
      for (const [h, r] of [[0, 0.55], [0.5, 0.75], [1.35, 0.48]]) {
        v.set(x, y + h * size, z);
        if (ray.distanceSqToPoint(v) < (r * size) ** 2) best = Math.min(best, Math.max(0, v2.copy(v).sub(ray.origin).dot(ray.direction) - r * size));
      }
      for (const [h, r] of [[0, 0.44], [0.45, 0.32]]) { // his head and hat, which move about as he leans and swings
        fig.head.localToWorld(v.set(0, h, 0));
        if (ray.distanceSqToPoint(v) < (r * size) ** 2) best = Math.min(best, Math.max(0, v2.copy(v).sub(ray.origin).dot(ray.direction) - r * size));
      }
      if (orn && orn.t <= best) return shield.strike(orn, damage);
      if (best > maxT) return null;
      slowShot = !!ray.shot; struck(cur); if (shield.up) shrugOff(cur);
      const last = phase === 3 && !shield.up && cur.hp <= HP * LAST;
      if ((stormy() && ray.shot) || (last && (ray.shot || ray.wave))) { // only something held in the hand gets through the whirl, or finishes him
        if (damage > 0) { shield.block(ray.origin, body, true); santaBar.block(); }
        return { x, y: y - STAND_Y, z, killed: false, dealt: 0, meleeOnly: true };
      }
      const open = mode === 'tired', dealt = shield.up ? 0 : damage * (open ? OPEN : ARMOR);
      if (!open && damage > 0 && !ray.shot && mode === 'stalk') pestered++; // thrown and shot things don't change what he does next
      if (!open && damage > 0 && !ray.shot && Math.hypot(ray.origin.x - x, ray.origin.z - z) < SWAT_REACH && swat <= 0 && --patience <= 0) startSwat();
      if (shield.up) { if (damage > 0) { shield.block(ray.origin, body, !!ray.shot); santaBar.block(); } return { x, y: y - STAND_Y, z, killed: false, dealt }; }
      cur.hp = last && damage > 0 ? 0 : Math.max(phase === 1 ? HP * 0.6 : phase === 2 ? HP * 0.25 : ray.shot || ray.wave ? HP * LAST : 0, cur.hp - dealt); flash = 0.12; santaBar.hit();
      if (dealt > 0 && clock > nextOw) { nextOw = clock + rnd(0.7, 1.5); santaSays(['oof', 'argh', 'ugh'], here(), 0.7, true); }
      magic.puff(x + (ray.origin.x - x) * 0.3, y + 0.7, z + (ray.origin.z - z) * 0.3, 5, open ? MAGIC.gold : MAGIC.snow, 2.5, 0.09);
      const next = phaseOf(cur.hp);
      if (cur.hp <= 0 || next > phase) {
        jump = 0; scale = 1; settleSelf(); magic.fizzle();
        if (cur.hp <= 0) { cur.dead = true; cur.defeatT = 0; evapPuff = 0; go('dead'); santaSays('death', here(), 1); } else {
          phase = next; dazed = 0; go('enrage');
          const spots = [];
          for (let t = 0; t < 400 && spots.length < 5; t++) {
            const o = { x: rnd(area.x0, area.x1), z: rnd(area.z0, area.z1) };
            if (free(o.x, o.z, 0.9) && Math.hypot(o.x - x, o.z - z) > 3 && spots.every((q) => Math.hypot(q.x - o.x, q.z - o.z) > (t < 200 ? 4 : 2))) spots.push(o);
          }
          shield.raise(spots, 0.8);
        }
      } else if (!open) { // enough of a beating and the blow that does it leaves him seeing stars, but only between attacks: no hit ever stops one
        dazed += dealt;
        if (dazed >= DAZE && clearHead <= 0 && mode === 'stalk') { tired(1.9, true); playBigThud(0.5); }
      }
      return { x, y: y - STAND_Y, z, killed: cur.dead, dealt };
    },
  };
}
