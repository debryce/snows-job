import { whenQuiet } from './quiet.js';
import { forgetStruck, slowStruck, slowLeft, updateSlows, startPierce, endPierce, passedCount } from './slow.js';
import * as THREE from 'three';
import { playMagicShot, playMistPuff, playWhoosh, playRunOut, playSlurp, playSnowThrow, playSnowSplat, playIceSniper, playIceReload, playMallowLoad } from './sound.js';
import { pictureOf } from './clothes.js';
import { weaponDisplay } from './weaponmodels.js';
import { statEffects, POTIONS, setWeapons, canLevel, weaponDamage, weaponSpeed } from './gearstats.js';
import { createFlail } from './flail.js';
import { createAmmo } from './ammo.js';
import { MALLOWS } from './gunloader.js';
import { setGunsOwned, rarityOf } from './rarity.js';
import { createLollipopWaves } from './lollipopwave.js';
import { createIceStreak } from './icestreak.js';
import { createPotionPopup } from './potionpopup.js';

// The weapons the player drew, and how each one plays. `file` is the original drawing; what shows in the game
// (hand, ground and inventory picture) is the solid model in weaponmodels.js.
// Damage follows how rare each one is: a carrot staff (what everyone starts with) does about 18 a second, common ones 20,
// uncommon 25 to 30, rare 35, epic 35 to 45 and legendary the most, counting reloads. Those with something extra (slowing, a long
// reach, hitting several at once) do less for it.
// `cool` is the time between attacks with an ordinary attack speed; the stat shortens it, and gun reloads too.
// Guns also have `mag` (shots before a reload), `reload` (seconds), and `ammo` (its name), `box` and `events` for ammo.js.
export const WEAPONS = {
  'Candy Cane Sword': { file: 'candy-cane-sword.png', kind: 'melee', damage: 26, range: 3.15, cool: 0.9 },
  'Lollipop Staff': { file: 'lollipop-staff.png', kind: 'wave', damage: 6, cool: 2.5 }, // up to four times to each thing that stays in the mist
  'Marshmallow Launcher': { file: 'marshmellow-launcher.png', kind: 'shot', damage: 60, speed: 10.5, cool: 1.4, color: 0xfff8ec, size: 0.15, gravity: 4, loft: 0.12, marshmallow: true,
    mag: MALLOWS, reload: 2.8, ammo: 'Marshmallows', box: 8, events: Array.from({ length: MALLOWS }, (_, i) => [0.1 + 0.8 * (i + 0.6) / MALLOWS, () => playMallowLoad()]) },
  'Carrot Staff': { file: 'carrot-staff.png', kind: 'melee', damage: 18, range: 4, cool: 1 }, // a spear: jabbed straight out (hand.js), with a long reach
  'Bag of Candy': { file: 'bag-of-candy-throwable.png', kind: 'spread', damage: 8, speed: 14, cool: 1.8, colors: [0xef3340, 0x3fb950, 0xffc531, 0xff7ab8, 0x3f8cff, 0xa24be0, 0xff8a2a], size: 0.09, ammo: true, pack: 20 },
  'Wrapping Paper Tube': { file: 'wrapping-paper-tube.png', kind: 'melee', damage: 9, range: 3.4, cool: 0.65 },
  'Ice Blade': { file: 'ice-blade.png', kind: 'melee', damage: 16, range: 3.05, cool: 1.05, slow: 2.5 },
  'Slowing Snowball': { file: 'snowball-slows-enemy-no-damage.png', kind: 'shot', damage: 0, speed: 13, cool: 0.95, color: 0xffffff, size: 0.17, slow: 3, snow: true, gravity: 7, life: 3, ammo: true, pack: 3 },
  'Ice Sniper': { file: 'ice-sniper.png', kind: 'ray', damage: 125, range: 75, cool: 0.3, color: 0x9ee8ff, slow: 2, stray: 0.24, streak: true, // stray: how far off (radians) an unscoped shot can go
    mag: 1, reload: 5, ammo: 'Ice Spikes', box: 5, events: [[0.5, () => playIceReload()]] },
  'Chocolate Chip': { file: 'chocolate-chip-throwable.png', kind: 'shot', damage: 34, speed: 17, cool: 1.25, color: 0x4b291e, size: 0.18, gravity: 0.9, star: true, // flies flat and spinning, like a ninja star
    ammo: true, pack: 8 },
  'Ball and Chain': { file: 'ball-on-chain.png', kind: 'flail', damage: 52, range: 10, cool: 2.7 },
  'Hot Cocoa Potion': { file: 'hot-cocoa-potion.png', kind: 'potion', cool: 0.8, consume: true },
  'Eggnog Potion': { file: 'eggnog-potion.png', kind: 'potion', cool: 0.8, consume: true },
  'Carrot Juice Potion': { file: 'carrot-juice-potion.png', kind: 'potion', cool: 0.8, consume: true },
  'Big Pot Shield Potion': { file: 'big-pot-shield-potion.png', kind: 'potion', cool: 0.8, consume: true },
  'Pure Red 40 Potion': { file: 'pure-red-40-potion.png', kind: 'potion', cool: 0.8, consume: true },
};

setWeapons(WEAPONS);
const GUNS = Object.fromEntries(Object.entries(WEAPONS).filter(([, d]) => d.mag));

export const THROWN = new Set(['Chocolate Chip', 'Slowing Snowball', 'Bag of Candy']); // thrown with the open hand
const THROW_TIME = 0.46, RELEASE = 0.4; // seconds a throw takes, and how far through it the thing leaves the hand
const KICK_TIME = 0.75; // how long the ice sniper takes to bounce back and settle after a shot
const DRINK_TIME = 1.6; // hold either mouse button this long to finish a potion; letting go early cancels
const mat = (color, roughness = 0.55, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const candyMats = new Map(); // one shared material per candy colour
const candyMat = (color) => { if (!candyMats.has(color)) candyMats.set(color, mat(color, 0.35)); return candyMats.get(color); };
// The launcher's marshmallows: squat, soft-edged and a little lopsided, with an ink outline. Built once and shared.
let mallow = null;
function makeMarshmallow() {
  if (!mallow) {
    const shape = (grow) => {
      const pts = [[0, -0.056], [0.045, -0.057], [0.063, -0.05], [0.071, -0.034], [0.073, 0], [0.07, 0.034], [0.062, 0.05], [0.045, 0.057], [0, 0.055]]
        .map(([r, y]) => new THREE.Vector2(r && r + grow, y + Math.sign(y) * grow));
      const geo = new THREE.LatheGeometry(pts, 20), at = geo.attributes.position;
      for (let i = 0; i < at.count; i++) { const x = at.getX(i), y = at.getY(i); at.setXYZ(i, x * 1.05 + y * 0.06, y + x * 0.05, at.getZ(i) * 0.97); }
      geo.computeVertexNormals();
      return geo;
    };
    mallow = new THREE.Group();
    mallow.add(new THREE.Mesh(shape(0), new THREE.MeshStandardMaterial({ color: 0xfff8ec, roughness: 0.95, emissive: 0xffe9d6, emissiveIntensity: 0.12 })),
      new THREE.Mesh(shape(0.006), new THREE.MeshBasicMaterial({ color: 0x1a1a1a, side: THREE.BackSide })));
  }
  const g = mallow.clone();
  g.scale.setScalar(2.2); // big enough to follow through the air
  g.rotation.set(Math.random() * 6, Math.random() * 6, 0);
  return g;
}
// A thrown chocolate chip: on its side, so its tip whirls round as it spins, and tilted a little.
function makeStar() {
  const g = new THREE.Group(), chip = weaponDisplay('Chocolate Chip', 0.3), tilt = new THREE.Group();
  chip.rotation.z = Math.PI / 2; tilt.add(chip); tilt.rotation.x = 0.15; g.add(tilt);
  g.rotation.y = Math.random() * 6;
  return g;
}
export function createWeapons(scene, hud, saved, world) {
  const counts = {}, shots = [], ray = new THREE.Ray(), v = new THREE.Vector3(), v2 = new THREE.Vector3(), from = new THREE.Vector3();
  const slowBadge = document.createElement('div');
  slowBadge.style.cssText = 'position:fixed;top:56%;left:50%;transform:translateX(-50%);color:#bdf6ff;text-shadow:0 1px 3px #001c39;font:bold 16px sans-serif;pointer-events:none;z-index:5';
  slowBadge.hidden = true;
  document.body.append(slowBadge);
  // The little recharge bar just under the crosshair, filling up until the weapon can be used again.
  const meter = document.createElement('div'), meterFill = document.createElement('div');
  meter.style.cssText = 'position:absolute;left:50%;top:calc(100% + 7px);width:34px;height:4px;transform:translateX(-50%);background:rgba(20,20,20,.6);border:1.5px solid #1a1a1a;border-radius:3px;overflow:hidden;pointer-events:none;display:none';
  meterFill.style.cssText = 'width:100%;height:100%;background:#fff;transform-origin:left';
  meter.append(meterFill); document.querySelector('.hud-cross')?.append(meter);
  let coolFull = 1, lower = 0; // length of the wait now running, and how far the hand is lowered for it (0..1)
  const flail = createFlail(scene, world), lollipopWaves = createLollipopWaves(scene, world), iceStreak = createIceStreak(scene);
  let cooldown = 0, pressed = false, attackHeld = false, // attackHeld: the button is down, so attacks repeat
    potionsPlaced = saved?.potionsPlaced4 === true, throwAnim = 0, toThrow = null;
  let kickT = 0, iconsReady = false;
  let drinkHeld = false, drinking = null, drinkT = 0, nextGulp = 0, drinkK = 0;
  const speedOf = (name) => (canLevel(name) ? weaponSpeed(hud.levelOf(name)) : 1);
  // A weapon as it is at the level the player has combined it up to.
  const levelled = (name) => {
    const d = WEAPONS[name];
    return d && canLevel(name) && hud.levelOf(name) > 1 ? { ...d, damage: weaponDamage(name, hud.levelOf(name)), cool: d.cool / speedOf(name) } : d;
  };
  // The pictures as they were last time, shown straight away until new ones have been taken.
  let oldIcons = {};
  try { oldIcons = JSON.parse(localStorage.getItem('weaponIcons')) || {}; } catch { /* none yet */ }
  const keepIcons = () => { try { localStorage.setItem('weaponIcons', JSON.stringify({ ...oldIcons, ...Object.fromEntries(icons), ...Object.fromEntries(ammoIcons) })); } catch { /* no room: they're just taken again */ } };
  const ammoIcons = new Map();
  const ammo = createAmmo(GUNS, saved, (name) => speedOf(name) * statEffects.attackSpeed(), (kind, n) => {
    if (n > 0 && !ammoIcons.has(kind) && !oldIcons[kind] && iconsReady) ammoIcons.set(kind, pictureOf(weaponDisplay(kind, 1.02)));
    hud.setBagItem(kind, n > 0 ? (ammoIcons.get(kind) || oldIcons[kind] || './game-icon.svg') : '', n);
  });
  let wantReload = false; // R: reload the gun in hand now
  document.addEventListener('keydown', (e) => { if (e.code === 'KeyR' && !e.repeat && document.pointerLockElement) wantReload = true; });
  setGunsOwned(() => Object.fromEntries(Object.entries(GUNS).map(([name, d]) => [d.ammo, counts[name] > 0])));
  // A hit that slows only whoever it landed on.
  const strike = (r, def, range, shot = false) => { forgetStruck(); r.shot = shot; const hit = world.hit(r, def.damage, range); r.shot = false; if (hit && def.slow) slowStruck(def.slow); return hit; };
  // Put a direction randomly inside a view-relative cone. Accuracy tightens every cone; the scoped sniper skips it.
  function addAimSpread(direction, camera, radians) {
    const a = Math.random() * Math.PI * 2, r = Math.tan(radians * statEffects.accuracySpread()) * Math.sqrt(Math.random());
    direction.add(v2.set(Math.cos(a) * r, Math.sin(a) * r, 0).applyQuaternion(camera.quaternion)).normalize();
    return direction;
  }
  // The sniper is perfectly true through its scope and Accuracy affects its hip fire.
  function shootRay(def, camera) {
    if (def.stray ? !world.scoped() : true) addAimSpread(ray.direction, camera, def.stray || 0.025);
    if (!def.streak) { strike(ray, def, def.range, true); return; }
    // It goes through every mob in its way, and only stops at something that isn't one.
    ray.shot = true; // Santa can shrug off anything fired or thrown (santaboss.js)
    let stopped = null;
    startPierce();
    for (let i = 0; i < 40 && !stopped; i++) {
      const before = passedCount();
      forgetStruck();
      const hit = world.hitWhere(ray, def.damage, def.range);
      if (!hit) break;
      if (def.slow) slowStruck(def.slow);
      if (passedCount() === before) stopped = hit;
    }
    endPierce();
    ray.shot = false;
    // The streak ends at whatever stopped it, or where the shot goes into the snow.
    const o = ray.origin, d = ray.direction;
    let far = def.range;
    if (Number.isFinite(stopped?.x)) far = Math.max(1.5, Math.hypot(stopped.x - o.x, stopped.z - o.z) / Math.max(0.2, Math.hypot(d.x, d.z)));
    else for (let t = 1; t < far; t += 0.5) if (o.y + d.y * t <= world.groundY(o.x + d.x * t, o.z + d.z * t)) far = t;
    from.set(world.scoped() ? 0.02 : 0.24, world.scoped() ? -0.1 : -0.17, -0.9).applyQuaternion(camera.quaternion).add(camera.position);
    iceStreak.fire(from, ray.at(Math.min(far, def.range), v2));
  }
  // Pure Red 40: much stronger, and a little poisoned, for the same few seconds.
  const RED = POTIONS['Pure Red 40 Potion'], popup = createPotionPopup();
  let redT = Number.isFinite(saved?.pureRed40T) ? Math.max(0, Math.min(RED.seconds, saved.pureRed40T)) : 0;
  function updateRed(dt) {
    const before = Math.ceil(redT);
    redT = Math.max(0, redT - dt);
    if (Math.ceil(redT) < before) world.poison(RED.poison); // once a second
    hud.setBoost('strength', redT > 0 ? RED.stats.strength : 0);
    popup.timer('Pure Red 40 Potion', RED, redT);
  }
  for (const name of Object.keys(WEAPONS)) counts[name] = Math.max(0, saved?.weaponCounts?.[name] | 0);
  // Older saves received a single, unlimited chip. Turn that first one into the new eight-chip pack once.
  if (saved?.chocolateChipPacks8 !== true && counts['Chocolate Chip'] > 0) counts['Chocolate Chip'] = Math.max(8, counts['Chocolate Chip']);
  // The bag of candy was unlimited too, and now holds twenty handfuls.
  if (saved?.candyBag20 !== true && counts['Bag of Candy'] > 0) counts['Bag of Candy'] = 20;
  // Inventory pictures are taken from the real models in a staggered background pass.
  const icons = new Map();
  const iconOf = (name) => { if (!icons.has(name)) icons.set(name, pictureOf(weaponDisplay(name, 1.02))); return icons.get(name); };
  // Do not make WebGL snapshots during world construction. On large saves that work can hold the main thread long
  // enough that the host never sees the first animation frame. The background pass below fills the pictures in.
  const sync = (name) => hud.setBagItem(name, counts[name] > 0 ? (icons.get(name) || oldIcons[name] || (iconsReady ? iconOf(name) : './game-icon.svg')) : '', counts[name]);
  Object.keys(WEAPONS).forEach(sync);
  for (const gone of ['Gun', 'Bullets']) hud.setBagItem(gone, '', 0); // taken out of the game: clears them from older inventories
  const rest = Object.keys(WEAPONS);
  const ammoKinds = Object.values(GUNS).map((d) => d.ammo);
  const takeAmmoIcon = (kind) => { if (!ammoIcons.has(kind)) ammoIcons.set(kind, pictureOf(weaponDisplay(kind, 1.02))); ammo.items['b:' + kind].give(0); };
  const nextIcon = () => {
    const name = rest.shift();
    if (name) { iconOf(name); if (counts[name] > 0) sync(name); } else {
      const kind = ammoKinds.shift();
      if (!kind) { keepIcons(); return; }
      takeAmmoIcon(kind);
    }
    whenQuiet(nextIcon, 150);
  };
  // What the player is carrying comes first, as soon as the game is drawing; everything else waits for a quieter moment.
  const carriedIcon = () => {
    const name = Object.keys(WEAPONS).find((n) => counts[n] > 0 && !icons.has(n));
    const kind = name ? null : ammoKinds.find((k) => !ammoIcons.has(k) && ammo.items['b:' + k].have() > 0);
    if (name) { iconOf(name); sync(name); } else if (kind) takeAmmoIcon(kind);
    else { iconsReady = true; keepIcons(); whenQuiet(nextIcon, 3000); return; }
    setTimeout(carriedIcon, 40);
  };
  requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(carriedIcon, 100)));
  document.addEventListener('mousedown', (e) => { if (e.button === 0 && world.canFire()) pressed = attackHeld = true; });
  document.addEventListener('mousedown', (e) => { if ((e.button === 0 || e.button === 2) && world.canFire()) drinkHeld = true; });
  document.addEventListener('mouseup', (e) => { if (e.button === 0 || e.button === 2) drinkHeld = false; if (e.button === 0) attackHeld = false; });
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) attackHeld = false; });
  window.addEventListener('blur', () => { drinkHeld = attackHeld = false; });
  // Drinking a potion: steady gulps while the bottle is at the mouth, and it only works once it has been finished.
  function drink(dt, name, def, active, camera) {
    if (name !== drinking) { drinking = name; drinkT = 0; }
    if (drinkHeld && active && def?.consume && counts[name] > 0 && cooldown <= 0) {
      if (drinkT === 0) nextGulp = 0.1;
      drinkT += dt; nextGulp -= dt;
      if (drinkT >= DRINK_TIME) { drinkT = 0; playSlurp(true); use(def, name, camera); }
      else if (nextGulp <= 0) { playSlurp(); nextGulp += 0.36; }
    } else drinkT = 0;
    drinkK += ((drinkT > 0 ? 1 : 0) - drinkK) * Math.min(1, dt * 11);
  }

  const items = { ...ammo.items };
  for (const name of Object.keys(WEAPONS)) items['b:' + name] = {
    name, have: () => counts[name], take(n = 1) { counts[name] = Math.max(0, counts[name] - n); sync(name); }, give(n = 1) { counts[name] += n; sync(name); }, saved: (s) => s?.weaponCounts?.[name],
  };
  function fireProjectile(def, camera, dir, offset = 0, color = def.color, aimSpread = 0) {
    const d = dir.clone();
    if (aimSpread) addAimSpread(d, camera, aimSpread);
    if (offset) { d.x += (Math.random() - .5) * offset; d.y += (Math.random() - .5) * offset; d.z += (Math.random() - .5) * offset; d.normalize(); }
    if (def.loft) { d.y += def.loft; d.normalize(); } // lobbed a little above where they aim
    const geo = def.marshmallow || def.star ? null : def.size > .12 ? new THREE.IcosahedronGeometry(def.size, 1) : new THREE.SphereGeometry(def.size, 8, 6);
    const mesh = def.marshmallow ? makeMarshmallow() : def.star ? makeStar() : new THREE.Mesh(geo, def.colors ? candyMat(color) : mat(color, .35, color === 0x9ee8ff ? .25 : 0));
    mesh.traverse((o) => { o.userData.noMap = true; o.userData.noInk = true; });
    mesh.userData.anyZone = true; // never filed away into the hidden surface group (e.g. a marshmallow in Santa's room)
    mesh.position.copy(camera.position).addScaledVector(d, .65);
    if (def.marshmallow) { // leaves from the launcher's barrel, low on the right, so it can be watched flying off
      mesh.position.addScaledVector(d, 0.25).add(v2.set(0.16, -0.13, 0).applyQuaternion(camera.quaternion));
    }
    scene.add(mesh);
    shots.push({ mesh, tumbles: !!def.marshmallow, spins: !!def.star, landed: false, radius: def.size, age: 0, dir: d, speed: def.speed, damage: def.damage, slow: def.slow || 0, snow: !!def.snow, heal: def.heal || 0, gravity: def.gravity || 0, life: def.life || 4, zone: world.zone() });
  }
  // What was in the hand leaves it, partway through the throw, toward wherever the player is looking by then.
  function release(camera) {
    const { def, name } = toThrow; toThrow = null;
    camera.getWorldDirection(v);
    // Hand-thrown items have the most aim wobble. A candy handful keeps its intentional fan on top of that.
    if (def.kind === 'spread') {
      addAimSpread(v, camera, 0.1);
      for (let i = 0; i < 7; i++) fireProjectile(def, camera, v, .24, def.colors[i % def.colors.length]);
      playWhoosh();
    } else { fireProjectile(def, camera, v, 0, def.color, 0.1); if (def.snow) playSnowThrow(); else playWhoosh(); }
    counts[name]--; sync(name);
    if (def.kind === 'spread' && counts[name] < 1) playRunOut();
  }
  function use(def, name, camera) {
    if (cooldown > 0 || counts[name] < 1 || (def.kind === 'flail' && flail.busy)) return;
    if (!ammo.ready(name)) { ammo.dry(name); return; }
    ammo.spend(name);
    cooldown = coolFull = def.cool / (def.consume ? 1 : statEffects.attackSpeed());
    if (THROWN.has(name)) { throwAnim = THROW_TIME; toThrow = { def, name }; }
    else if (def.kind === 'potion') {
      const potion = POTIONS[name];
      popup.drank(name, potion, rarityOf('b:' + name)?.color);
      if (potion.heal) hud.setHealth(hud.health + potion.heal);
      if (potion.seconds) redT = potion.seconds;
      else for (const [stat, n] of Object.entries(potion.stats)) { if (stat === 'health') hud.addMaxHealth(n); else hud.addStat(stat, n); }
    }
    else {
      camera.getWorldDirection(v); ray.set(camera.position, v);
      if (def.kind === 'ray') { shootRay(def, camera); world.flash(def.color); if (name === 'Ice Sniper') { playIceSniper(); kickT = KICK_TIME; } else playMagicShot(null, 1.35); }
      else if (def.kind === 'shot') { fireProjectile(def, camera, v, 0, def.color, GUNS[name] ? 0.07 : 0.1); playMagicShot(); }
      else if (def.kind === 'wave') { lollipopWaves.fire(camera, def.damage); playMistPuff(); }
      else if (def.kind === 'flail') flail.throw(def, (dir, cam) => addAimSpread(dir, cam, 0.07));
    }
    if (def.consume) { counts[name]--; sync(name); }
  }
  return {
    items,
    // Forget any click or throw left over from before.
    clear() { pressed = attackHeld = drinkHeld = false; toThrow = null; throwAnim = 0; },
    selected() { const d = levelled(hud.selectedName); return counts[hud.selectedName] > 0 ? d : null; },
    meleeHit(camera) { const d = this.selected(); if (!d || d.kind !== 'melee') return false; camera.getWorldDirection(v); ray.set(camera.position, v); return strike(ray, d, d.range); },
    // `fist` paces melee swings and punches (fist.js).
    update(dt, camera, active, fist) {
      cooldown = Math.max(0, cooldown - dt); updateSlows(dt);
      const slowT = slowLeft();
      slowBadge.hidden = slowT <= 0;
      if (slowT > 0 && slowBadge.textContent !== 'Slowed') slowBadge.textContent = 'Slowed';
      throwAnim = Math.max(0, throwAnim - dt);
      kickT = hud.selectedName === 'Ice Sniper' ? Math.max(0, kickT - dt) : 0;
      if (toThrow && (hud.selectedName !== toThrow.name || counts[toThrow.name] < 1)) { toThrow = null; throwAnim = 0; } // put away mid-throw
      if (toThrow && throwAnim <= THROW_TIME * (1 - RELEASE)) release(camera);
      updateRed(dt);
      const name = hud.selectedName, def = levelled(name);
      if ((pressed || (attackHeld && ammo.ready(name))) && active && def && def.kind !== 'melee' && !def.consume) use(def, name, camera);
      drink(dt, name, def, active, camera);
      const gun = GUNS[name] && counts[name] > 0 ? name : null;
      if (wantReload && active && gun) ammo.askReload();
      wantReload = false;
      ammo.update(active ? dt : 0, gun, active && cooldown <= Math.max(0, coolFull - 0.35));
      const loading = ammo.progress();
      if (loading > 0) cooldown = 0; // the reload takes over from the wait between shots
      const swings = !def || def.kind === 'melee';
      const left = swings ? fist.left : counts[name] < 1 ? 0 : loading > 0 ? 1 - loading : cooldown / coolFull, waiting = left > 0;
      meter.style.display = waiting ? 'block' : 'none';
      if (waiting) meterFill.style.transform = `scaleX(${(1 - left).toFixed(3)})`;
      // The hand sinks once the shot or throw is done, then rises as the wait runs out.
      const sink = waiting && loading <= 0 && throwAnim <= 0 && kickT <= 0 && !flail.busy && (!swings || fist.resting) ? Math.min(1, (swings ? fist.every : coolFull) / 0.9) * Math.min(1, left * 1.15) : 0;
      lower += (sink - lower) * Math.min(1, dt * 14);
      pressed = false;
      if (flail.busy && def?.kind !== 'flail') flail.stop(); // put away mid-throw
      flail.update(dt * Math.max(1, statEffects.attackSpeed() * speedOf('Ball and Chain')), camera);
      lollipopWaves.update(dt); iceStreak.update(dt);
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i]; s.life -= dt;
        if (s.landed) { if (s.life <= 0) { s.mesh.removeFromParent(); shots.splice(i, 1); } continue; }
        from.copy(s.mesh.position); s.dir.y -= s.gravity * dt / Math.max(1, s.speed); const step = s.speed * dt;
        s.mesh.position.addScaledVector(s.dir, step); ray.set(from, v.copy(s.mesh.position).sub(from).normalize());
        const reach = step + s.radius;
        if (s.spins) s.mesh.rotation.y -= dt * 24;
        if (s.tumbles) { s.mesh.rotation.x += dt * 7; s.mesh.rotation.z += dt * 3; }
        const hit = world.zone() === s.zone && strike(ray, s, reach, true);
        if (hit) { if (s.snow) playSnowSplat(); if (s.heal) world.heal(s.heal); }
        if (s.snow && !hit && s.zone === world.zone() && s.mesh.position.y <= world.groundY(s.mesh.position.x, s.mesh.position.z)) { // bursts on the ground
          playSnowSplat(); s.mesh.removeFromParent(); shots.splice(i, 1); continue;
        }
        if ((s.tumbles || s.spins) && !hit && s.zone === world.zone()) { // drops onto the snow and lies there for a moment
          const ground = world.groundY(s.mesh.position.x, s.mesh.position.z) + 0.05;
          if (s.mesh.position.y <= ground) { s.mesh.position.y = ground; s.mesh.rotation.set(0.1, s.mesh.rotation.y, 0.08); s.landed = true; s.life = 1.5; continue; }
        }
        if (hit || s.life <= 0 || s.mesh.position.y < -25) { s.mesh.removeFromParent(); shots.splice(i, 1); }
      }
    },
    lowered: () => lower,
    // How far the gun is thrown back by its shot, 0..1: snaps back at once, then eases forward again.
    kick() {
      if (kickT <= 0) return 0;
      const t = KICK_TIME - kickT, back = 0.07;
      return t < back ? Math.sin(t / back * Math.PI / 2) : (1 - (t - back) / (KICK_TIME - back)) ** 2;
    },
    reloadPose: () => ammo.progress(), // 0..1 through the held gun's reload
    reloading: () => ammo.progress() > 0,
    packOf: (id) => ammo.boxOf(id) || WEAPONS[id.slice(2)]?.pack || 1, // how many of it come together in a present
    drinkPose: () => [drinkK, drinkT],
    armSwing() {
      if (flail.busy) return flail.swing();
      if (THROWN.has(hud.selectedName)) {
        if (throwAnim <= 0) return [0, 0];
        // Up over the shoulder, whipped down through the release, then eased back to rest.
        const p = 1 - throwAnim / THROW_TIME, ease = THREE.MathUtils.smoothstep;
        return [ease(p, 0, 0.28) * (1 - ease(p, 0.3, 0.5)), ease(p, 0.32, 0.55) * (1 - ease(p, 0.6, 1))];
      }
      return null;
    },
    restore(s) {
      if (!s) return;
      for (const name of Object.keys(WEAPONS)) { if (Number.isInteger(s.weaponCounts?.[name])) counts[name] = Math.max(0, s.weaponCounts[name]); }
      if (s.chocolateChipPacks8 !== true && counts['Chocolate Chip'] > 0) counts['Chocolate Chip'] = Math.max(8, counts['Chocolate Chip']);
      if (s.candyBag20 !== true && counts['Bag of Candy'] > 0) counts['Bag of Candy'] = 20;
      for (const name of Object.keys(WEAPONS)) sync(name);
      potionsPlaced = s.potionsPlaced4 === true;
      ammo.restore(s);
      if (Number.isFinite(s.pureRed40T)) redT = Math.max(0, Math.min(RED.seconds, s.pureRed40T));
    },
    save: () => ({ weaponCounts: { ...counts }, chocolateChipPacks8: true, candyBag20: true, potionsPlaced4: potionsPlaced, pureRed40T: +redT.toFixed(2), ...ammo.save() }),
  };
}
