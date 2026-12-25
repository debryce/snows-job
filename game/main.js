import './canvas.js';
import * as THREE from 'three';
import { setUpScene, compileScene, compileAhead, byShader } from './gfx.js';
import { createHud } from './hud.js';
import { createCarrots, JEB_SLOT } from './carrots.js';
import { createHand, outlineHeld } from './hand.js';
import { createMonsters } from './monsters.js';
import { setOnArcherHit } from './archers.js';
import { setOnGuardHit } from './guards.js';
import { setOnElfHit } from './elves.js';
import { createEnemies } from './enemies.js';
import { createYetiCave, YETI_HOME, YETI_BED, YETI_ROOM, YETI_WOODS_PATH } from './yeticave.js';
import { createCampsite } from './campsite.js';
import { createDamageNumbers } from './damagenumbers.js';
import { createDays } from './days.js';
import { statEffects, canLevel } from './gearstats.js';
import { createFist, PUNCH_RANGE, PUNCH_DAMAGE } from './fist.js';
import { setEars, playHurt, playDeath, playStep, playYetiStep, playStickPickup, playCarrotPickup, playDoor, playBell, playGlassBreak, holdAudio } from './sound.js';
import { createDialogue } from './dialogue.js';
let stepDist = 0;
// Movement feel: horizontal momentum, a short jump grace window, head bob and a dip on landing.
let hvx = 0, hvz = 0, jumpBuffer = 0, coyote = 0, landDip = 0, landVel = 0;
const SPRINT_JUMP = 7.6; // speed in the air while sprinting, a little over the 6.5 on the ground
const JUMP_V = 5.5, RISE_G = 14, FALL_G = 21;
import { createDeathScreen } from './deathscreen.js';
import { createDeathCinematic } from './deathcinematic.js';
import { createFirepit, FIREPIT_TOP } from './firepit.js';
import { ROOM, createRoom } from './room.js';
import { createOutside } from './outside.js';
import { createTitleView } from './titleview.js';
import { createEndScreen } from './endscreen.js';
import { createIgloo } from './igloo.js';
import { createCastle } from './castle.js';
import { FACTORY_SKY } from './factory.js';
import { bedroomDoor, yardDoor } from './yarddoor.js';
import { nearBedroomDoor, santaBed } from './santabedroom.js';
import { createUnderground, CAVE_FLOOR, TOWN_FLOOR } from './underground.js';
import { createTownFolk } from './npcs.js';
import { createSledRider } from './sledride.js';
import { createTerrain } from './terrain.js';
import { createSurfaceVillage } from './surfacevillage.js';
import { createSanta } from './santa.js';
import { createPauseMenu } from './pausemenu.js';
import { createMinimap } from './minimap.js';
import { createPotPlant, POT, onSoil } from './potplant.js';
import { createEating } from './eat.js';
import { createMusic } from './music.js';
import { createSoundtrack } from './soundtrack.js';
import { createStudio } from './studio.js';
import { createWakeUp } from './wakeup.js';
import { createBandShow } from './bandshow.js';
import { createEarplugs } from './earplugs.js';
import { createLadderClimb } from './ladderclimb.js';
import { createCutscene } from './cutscene.js';
import { createSticks, STICK_SLOT } from './sticks.js';
import { createWrapping, PAPER_SLOT, PAPER_GOAL } from './wrapping.js';
import { createChocolateCoins } from './chocolatecoins.js';
import { createGroundCandy } from './groundcandy.js';
import { createElfTown } from './elftown.js';
import { createYetiTooth, createYetiString, TOOTH_SLOT, STRING_GOAL, LONG_STRING } from './yetikey.js';
import { createFannyPack } from './fannypack.js';
import { createYetiWrap } from './yetiwrap.js';
import { createYetiPull } from './yetipull.js';
import { createYetiVoice } from './yetisound.js';
import { createWorkshopKey, WORKSHOP_KEY_SLOT } from './workshopkey.js';
import { createTasks } from './tasks.js';
import { formBigMarshmallow, updateBigMarshmallow, formLongString, updateLongString } from './helditems.js';
import { playCombine } from './sound.js';
import { showObjective, showObjectiveDone, currentObjective, activeObjectives, restoreObjective, dropObjective } from './objective.js';
import { createMapScreen } from './mapscreen.js';
import { setQuiet } from './quiet.js';
import { createSharpness } from './sharpness.js';
import { ahead, workAhead, aheadLeft } from './ahead.js';
import { createBakery, BAKERY } from './bakery.js';
import { createBakeryWorkers } from './bakeryworkers.js';
import { createGingerHouse } from './gingerhouse.js';
import { createPenguins } from './penguins.js';
import { createRabbits } from './rabbits.js';
import { createNightAnimals } from './nightanimals.js';
import { playWenk } from './penguinsound.js';
import { createPathfinder, shove } from './mobnav.js';
import { createBirds } from './birds.js';
import { createGoldenGumdrop } from './gumdrop.js';
import { createHammer, HAMMER_SLOT } from './hammer.js';
import { createGiftLoot } from './giftloot.js';
import { saveLootSeen, restoreLootSeen } from './rarity.js';
import { giveOneHitWeapon, swordIcon, ONE_HIT_SLOT, ONE_HIT_RANGE, ONE_HIT_DAMAGE } from './onehitweapon.js';
import { createGnomePad, PAD_SLOT } from './gnomepad.js';
import { createKeyForge } from './keyforge.js';
import { createThrown } from './thrown.js';
import { createCrossfade } from './crossfade.js';
import { createClothes } from './clothes.js';
import { createGiftChests } from './giftchest.js';
import { createGnomeHouse } from './gnomehouse.js';
import { createJimboJourney } from './jimbojourney.js';
import { createGnomeCrowd } from './gnomecrowd.js';
import { createSnowGlobeScenery } from './scenery.js';
import { createChristmasTree, TREE_X, TREE_Z, TREE_CLEAR_R } from './christmastree.js';
import { createCastleGarden } from './castlegarden.js';
import { DINNER_END } from './santadinner.js';
import { SINK_END } from './santaboss.js';
import { santaBar } from './santabar.js';
import { yetiBar } from './yetibar.js';
import { createCandyZombies } from './candyzombies.js';
import { createWeapons, WEAPONS } from './weapons.js';
import { START, freshStart, needsFreshStart } from './freshstart.js';
import { createChillFrost } from './chillfrost.js';
import { createSnowfall } from './snowfall.js';
import { createGlobeCrack } from './globecrack.js';

const savedGame = freshStart(host.saved);
const hud = createHud(savedGame);
let staminaExhausted = savedGame?.staminaExhausted === true || hud.stamina <= 0;
const keys = new Set();
const carrots = createCarrots(hud, savedGame);
const sticks = createSticks(hud, savedGame);
const yetiTooth = createYetiTooth(hud, savedGame);
const yetiString = createYetiString(hud, savedGame, () => { formLongString(); setTimeout(playCombine, 1300); });
const fannyPack = createFannyPack(hud, savedGame);
const clothes = createClothes(hud, savedGame);
const workshopKey = createWorkshopKey(hud, savedGame);
const goldenGumdrop = createGoldenGumdrop(hud, savedGame);
const hammer = createHammer(hud, savedGame);
const giftLoot = createGiftLoot(hud, savedGame);
restoreLootSeen(savedGame);
if (savedGame?.inventoryOpen === true) hud.setInventory(true);
let hasSword = !!savedGame && savedGame.hasSword !== false; // a new game starts without it
let hadSword = !!savedGame && savedGame.hadSword !== false, hadKey = !!savedGame && savedGame.hadKey !== false; // ever owned them: only then can they be lost
giveOneHitWeapon(hud, hasSword);


const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.debug.checkShaderErrors = !host.player; // checking makes the game wait for the graphics card: only while it is being made
const sharpness = createSharpness(renderer, () => { if (typeof resize === 'function') resize(); });
document.body.append(renderer.domElement);

renderer.autoClear = false;
const hand = createHand();
const eating = createEating(hand, hud); // hold right click with a carrot or candy cane to eat it

const scene = new THREE.Scene();
const wrapping = createWrapping(hud, hand.paper, savedGame, () => showObjective('Complete the wrapping paper'), scene);
const culler = setUpScene(scene);
renderer.setOpaqueSort(byShader);
const coins = createChocolateCoins(scene, hud, savedGame); // spilled by every mob
const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 500);
camera.rotation.order = 'YXZ';
camera.position.set(0, 1.7, 0);
const snowfall = createSnowfall(scene);

const underground = createUnderground(scene);
const globe = createRoom(scene), globeCrack = createGlobeCrack(scene, globe.glass, savedGame);
const outside = createOutside();
if (Number.isFinite(savedGame?.clockHours)) outside.hours = savedGame.clockHours;
// Jump the clock to midday once, then let time run on as usual.
const DAY_SET = 'day-1';
if (savedGame?.daySet !== DAY_SET) outside.hours = 12;
// What the minimap photographs: the whole globe floor, the snowman town cavern, or the factory.
const minimap = createMinimap(ROOM, renderer, scene, () => {
  if (zone === 'castle') return { key: 'castle', cx: 0, cz: -70, half: 84, top: 17, bottom: -2 };
  if (zone === 'workroom') return { key: 'workroom', cx: 7, cz: -173.5, half: 34, top: 10.3, bottom: -1 };
  if (zone === 'below') {
    const c = underground.townToWorld(0, 0, 0), top = underground.townToWorld(0, 13, 0).y; // town space is centred on the cavern
    return { key: 'below', cx: c.x, cz: c.z, half: 52, top, bottom: top - 16 };
  }
  return { key: 'surface', cx: 0, cz: 0, half: ROOM.floorRadius, top: 45, bottom: -3, around: 0xb9aa98 }; // the stone of the mantel the globe stands on
});
const hemi = new THREE.HemisphereLight(0xffffff, 0xbbbbbb, 1.8);
scene.add(hemi);
const skyColor = hemi.color.clone(), floorColor = hemi.groundColor.clone();
const sun = new THREE.DirectionalLight(0xffffff, 1.4);
sun.position.set(3, 10, 4);
scene.add(sun);


// Brief red vignette on every hit, separate from the persistent low-health warning.
const hurtFlash = document.createElement('div');
hurtFlash.style.cssText = 'position:fixed;inset:0;pointer-events:none;background:radial-gradient(ellipse at center, rgba(150,0,0,0.04) 20%, rgba(190,0,0,0.08) 58%, rgba(225,0,0,0.48) 100%);opacity:0;transition:opacity 0.42s ease-out;z-index:5';
document.body.append(hurtFlash);
const lowHealthVignette = document.createElement('div');
lowHealthVignette.style.cssText = 'position:fixed;inset:0;pointer-events:none;background:radial-gradient(ellipse at center, transparent 58%, rgba(150,0,0,0.62) 100%);opacity:0;transition:opacity 0.45s;z-index:4';
document.body.append(lowHealthVignette);
function updateLowHealthVignette() {
  // Ease it in below 40 health, staying subtle until the player is in real danger.
  const danger = THREE.MathUtils.clamp((40 - hud.health) / 40, 0, 1);
  lowHealthVignette.style.opacity = String(danger * danger * 0.68);
}

const monsters = createMonsters(scene, ROOM, savedGame, (damage, attacker) => hurt(damage, true, false, 'monster', attacker));
const INVINCIBLE = true; // for now the player takes no damage, just the small red flash
// A menu that stops the game is open: nothing may move or hurt the player behind it.
const menuUp = () => pauseMenu.open || music.open || talk.open;
let deathCinematic;
function hurt(damage, force = false, soft = false, killer = '', attacker = null) {
  if (deathCinematic?.active || deathScreen?.shown || menuUp() || playerInCutscene()) return;
  if (!INVINCIBLE || force) hud.setHealth(hud.health - damage * statEffects.hurt());
  updateLowHealthVignette();
  playHurt(soft);
  hurtFlash.style.transition = 'none';
  hurtFlash.style.opacity = '1';
  requestAnimationFrame(() => { hurtFlash.style.transition = 'opacity 0.42s ease-out'; hurtFlash.style.opacity = '0'; });
  if (hud.health <= 0) {
    if (!meltedAtTheEnd()) scatterInventoryOnDeath(); // nobody could fetch it from out there
    playDeath();
    deathCinematic.start(killer, camera.position, attacker, riding && potPlant.active ? POT.y : ground());
  }
}
// Dying on the way to plant the carrot, once Santa is beaten, takes the player back to how their last life began:
// Santa is alive again, as worn down as he was then, with Jimbo on his table. They wake in their own bed, with their things.
const meltedAtTheEnd = () => riding && !!santaFight?.dead;
function backToLastLife() {
  const bed = wake.bed;
  santaFight = null; santaAngry = false; santaLeft = lifeSanta ? structuredClone(lifeSanta) : null; dinnerT = DINNER_END;
  santaDefeatMorning = false; jimboFreed = false; jimboRescueT = 0; jimboJourney.reset();
  if (castle.insideBuilt) castle.back.setJimboFreed(false);
  dropObjective(noseGoal());
  for (const id of ["b:Santa's Hat", "b:Santa's Coat"]) { // he is wearing them again
    const n = thrownItems[id].have(); if (n > 0) thrownItems[id].take(n);
    thrown.forget(id);
  }
  endRide();
  globeCrack.restore(0); // the glass is whole again, with just the first small crack
  wake.setBed(bed);
}
// Off the sleigh (or out of the ending) for good: the sleigh goes back to its pad, and the next bed is the igloo's.
function endRide() {
  if (riding) { riding = false; sledHint.style.display = 'none'; sledRider.stop(); potPlant.stop(); santa.resetRide(); wake.setBed('igloo'); if (santaFight?.dead) santa.homeSled(jimboJourney.whistled); }
  sledOut = false; if (camera.far !== 500) { camera.far = 500; camera.updateProjectionMatrix(); }
}
const deathScreen = createDeathScreen(() => {
  // Died on the sleigh: back in the igloo bed, the sleigh back on its pad in Santa's backyard to try again.
  if (meltedAtTheEnd()) backToLastLife(); else { endRide(); lifeSanta = santaLeft ? structuredClone(santaLeft) : null; }
  // Back in the bed you last slept in (your own in the snowman town, or the igloo's), with full health: E to wake up again.
  hud.setHealth(hud.maxHealth); // first, so nothing below can leave the player at 0 health
  frozenT = 0; santaGrabbed = false; iceChill = 0;
  if (cutscene.active) cutscene.reset();
  castleSwap = null; castleFade.style.opacity = 0;
  hvx = hvz = 0;
  enemies.calmYeti();
  nightAnimals.calm();
  penguins.calm(); bakeryWorkers.calm();
  vy = 0;
  climbing = false;
  sitting = null;
  sitAnim = null;
  earplugs.takeOut();
  if (castle.insideBuilt) castle.back.resetArena(); // Santa's furniture is back in place by the time they return
  if (wake.bed === 'santa' && castleSealed()) wake.setBed('igloo'); // the castle is shut for good: they could never get out
  zone = wake.bed === 'santa' ? 'workroom' : wake.bed === 'igloo' ? 'surface' : 'below'; undergroundZone = zone === 'below';
  if (zone === 'workroom') { // Santa is back on his couch, and the bedroom is there again as they open their eyes
    if (!santaFight?.dead) { santaFight = null; santaAngry = false; }
    castle.back.arena(0, false);
    tidyDrops = true;
  }
  camera.position.copy(zone === 'workroom' ? santaBed.stand() : zone === 'below' ? underground.start : igloo.bedToWorld(-0.2, 1.7, 1.05));
  applyZones();
  hud.setHealth(hud.maxHealth);
  hud.setStamina(hud.staminaMax);
  staminaExhausted = false;
  deathCinematic.wake();
  monsters.scatter(camera.position);
  wake.sleep();
  canvas.requestPointerLock();
});
deathCinematic = createDeathCinematic(scene, camera, 1.7, () => deathScreen.show(), () => hud.save());
// Closed the app while dead: Continue puts them back on their feet where they fell (see standUpAgain), not back in bed.
// Only dying on the sleigh still needs the death screen, as there is nowhere to stand.
if (savedGame?.dead && savedGame.riding === true) deathScreen.show();
let rudolphChat = savedGame?.dialogue?.chat?.who === 'Rudolph'; // he turns to the player while they talk
const talk = createDialogue(savedGame, (name) => {
  if (plantHeard) tellPlant();
  // Cookie Joe has told you about his son: that's the goal above ground from now on.
  if (name === 'Cookie Joe' && !jimboQuest) { jimboQuest = true; showObjective(JIMBO_GOAL); }
  rudolphChat = false;
  townFolk.faceBack(); bakery.faceCookieJoeBack(); igloo.faceSlushBack(); canvas.requestPointerLock()?.catch?.(() => {});
  // The noon bell has rung: everyone heads out to the square for the band.
  if (bellRung && !townFolk.gathered) { underground.setDoorsOpen(underground.doorsOpen().map(() => true)); townFolk.gather(false); }
  bellRung = false;
});
let bellRung = false;
let plantHeard = savedGame?.dialogue?.chat?.who === 'Cookie Joe' && savedGame.dialogue.chat.node === 'plant'; // on that line right now
function tellPlant() {
  plantHeard = false;
  if (plantTold) return;
  plantTold = true;
  const had = activeObjectives().includes(NOSE_GOAL_OLD);
  dropObjective(NOSE_GOAL_OLD);
  if (had) showObjective(NOSE_GOAL_TREE); else restoreObjective(NOSE_GOAL_TREE);
}
const JIMBO_GOAL = "Save Jimbo from Santa's castle";
function noseGoal() { return plantTold ? NOSE_GOAL_TREE : NOSE_GOAL_OLD; }
let jimboQuest = savedGame?.jimboQuest === true;
const tasks = createTasks(savedGame);
talk.onNode((name, node) => {
  if (name === 'Mother' && node === 'news') tasks.add('jeb', 'Talk to Jebediah');
  // The tree pot goal waits until the player has answered the line about it (or walked off from it).
  if (name === 'Cookie Joe' && node === 'plant') plantHeard = true;
  else if (plantHeard) tellPlant();
  if (name === 'Cookie Joe' && node === 'mallow' && bakeryWorkers.unlock()) showObjective('Collect the 6 marshmallows');
  if (name === 'Jebediah') tasks.complete('jeb');
  if (name === 'Jebediah' && node === 'help' && !townFolk.gathered) tasks.add('cone', 'Get a snow cone from the shop');
  if (name === 'Shopkeeper Guy' && node === 'ring') { bellRung = true; setTimeout(playBell, 1600); tasks.remove('cone'); }
});
// Loads the game again with nothing saved, as on the very first run. The app's part of the page (host.js) reads its
// settings from the address, where the saved state is normally handed over too.
function startOver() {
  location.hash = encodeURIComponent(JSON.stringify({ saved: null, talkKey: 'AltLeft', locked: false }));
  location.reload();
}
const bandMusic = createMusic(savedGame, () => { canvas.requestPointerLock()?.catch?.(() => {}); });
const studio = createStudio(savedGame, () => { canvas.requestPointerLock()?.catch?.(() => {}); });
const soundtrack = createSoundtrack(savedGame, studio.tune); // the player's songs, playing in the background
// Dying stops the music. It stays away while they lie in bed and for a while after they are up, then fades back in.
const RESPAWN_QUIET = 25; // seconds
const MUSIC_WAIT = 12; // seconds of quiet after a cutscene, the band's show and so on, before the song begins again
let diedLast = false, quietUntil = 0;
function quietFrom(s) {
  diedLast = s?.diedLast === true;
  quietUntil = performance.now() + (Number.isFinite(s?.musicQuiet) ? Math.max(0, Math.min(RESPAWN_QUIET, s.musicQuiet)) : 0) * 1000;
}
quietFrom(savedGame);
function respawnQuiet() {
  if (deathCinematic.active || deathScreen.shown) diedLast = true;
  else if (!wake.active) diedLast = false;
  if (diedLast) quietUntil = performance.now() + RESPAWN_QUIET * 1000;
  return performance.now() < quietUntil;
}
// Song 4 on the title screen, and from Jimbo's rescue after beating Santa through to the credits. Song 2 in his
// workshop, Song 3 for the fight with him, Song 1 everywhere else.
// Song 2 also begins when Cookie Joe calls out: it is heard right through once wherever the player goes, and carries on
// for as long as they stay in his storage room looking for the marshmallows.
let joeSong = savedGame?.joeSong === true; // still owed its one full play
const joeSongOn = () => joeSong || (zone === 'surface' && bakeryWorkers.hunting && bakery.inStoreRoom(camera.position));
const songHere = () => {
  if (pauseMenu.title) return 3;
  const inside = zone === 'castle' || zone === 'workroom';
  if (santaFight?.dead) return 3; // the title screen's song, from Jimbo's rescue on
  if (!inside) return joeSongOn() ? 1 : 0;
  return santaFight ? 2 : 1;
};
const music = { // either of the two music screens
  get open() { return bandMusic.open || studio.open; }, get song() { return bandMusic.song; },
  show: bandMusic.show, save: () => ({ ...bandMusic.save(), ...studio.save() }),
};
let everPlayed = !!host.saved; // is there a game to continue from the title screen?
let beaten = savedGame?.beaten === true; // the credits have rolled: that game is over, only New Game is left
const pauseMenu = createPauseMenu(() => !(typeof endScreen !== "undefined" && endScreen.active) && !talk.open && !deathScreen.shown && !hud.inventoryOpen && !music.open && !yetiWrap.open, () => { everPlayed = true; canvas.requestPointerLock()?.catch?.(() => {}); }, () => { try { sessionStorage.setItem('skipTitle', '1'); } catch { /* no storage */ } startOver(); }, () => everPlayed && !beaten, soundtrack);
const NOSE_GOAL_OLD = "Plant Jebediah's nose where it will grow";
const NOSE_GOAL_TREE = "Plant Jebediah's nose in the Christmas tree's pot";
// Once Cookie Joe says where (the Christmas tree's pot outside the globe), the goal names the place.
let plantTold = savedGame?.plantTold === true || savedGame?.jimboQuest === true || savedGame?.jimboFreed === true; // (older saves: anyone sent after Jimbo has heard it)
// Old saves only remembered the latest objective. Reconstruct Jebediah's still-active
// carrot objective before restoring the latest one so it also appears on the map.
if (savedGame?.noseTaken || savedGame?.jebMelted) restoreObjective(noseGoal());
restoreObjective(savedGame?.objective);
if (plantTold) dropObjective(NOSE_GOAL_OLD); else dropObjective(NOSE_GOAL_TREE);
// Finished (or replaced) objectives come off the list, also ones carried over from an older version.
function pruneObjectives() {
  const list = activeObjectives();
  if (!list.length) return;
  const gone = (t) => { if (list.includes(t)) dropObjective(t); };
  gone(plantTold ? NOSE_GOAL_OLD : NOSE_GOAL_TREE);
  if (typeof potPlant !== 'undefined' && (potPlant.active || potPlant.done)) { gone(NOSE_GOAL_OLD); gone(NOSE_GOAL_TREE); }
  if (typeof wrapping !== 'undefined' && (wrapping.complete || castleGarden?.isPlaced?.('paper'))) gone('Complete the wrapping paper');
  if (typeof bakeryWorkers !== 'undefined' && bakeryWorkers.count >= 6) gone('Collect the 6 marshmallows');
  if (hadKey) gone('Collect items to craft the Workshop Key');
  if (jimboFreed) gone(JIMBO_GOAL);
}
const mapScreen = createMapScreen(minimap, tasks, () => deathScreen.shown || talk.open || pauseMenu.open);
if (savedGame?.mapOpen === true) mapScreen.set(true);
if (savedGame?.menuOpen && !deathScreen.shown) pauseMenu.show();
// Booting up opens on the title screen (Continue / New Game), except straight after choosing New Game.
{
  let skip = false;
  try { skip = sessionStorage.getItem('skipTitle') === '1'; sessionStorage.removeItem('skipTitle'); } catch { /* no storage */ }
  if (skip) everPlayed = true; // straight in from New Game: from here on there is a game to continue
  if (!skip || savedGame?.titleOpen === true) pauseMenu.showTitle();
}
if (savedGame?.studio?.open === true && !pauseMenu.open && !deathScreen.shown) studio.show();
const townFolk = createTownFolk(scene, underground.townToWorld, underground.townYaw, (p, r, strict) => underground.constrain(p, r, strict ? TOWN_FLOOR - 0.8 : TOWN_FLOOR), savedGame?.townFolk, !!savedGame?.bandGathered);
const bandShow = createBandShow(underground.townToWorld(12, 1.5, 0)); // the stage
// The bulb falling cutscene, once the player heads back to the square with Jebediah's nose.
const cutscene = createCutscene(camera, underground, townFolk, (p, r) => underground.constrain(p, r, TOWN_FLOOR), savedGame);
const earplugs = createEarplugs(scene, underground.townToWorld, underground.townYaw, savedGame);
// The band's arms move like they're really playing while the show is on.
// Each arm: how far it swings forward (y) and how high it sits (z), from the snowman's own frame.
const armPose = (sh, fwd, lift) => { sh.userData.restZ ??= sh.rotation.z; sh.userData.restY ??= sh.rotation.y; sh.rotation.y = sh.userData.restY ? Math.PI + fwd : -fwd; sh.rotation.z = lift; };
const armRest = (sh) => { if (sh.userData.restZ == null) return; sh.rotation.z = sh.userData.restZ; sh.rotation.y = sh.userData.restY; };
let bandAnimating = false;
function animateBand(t) {
  const live = townFolk.bandReady && !cutscene.done && !(cutscene.active && cutscene.bandLevel < 0.05);
  if (!live && !bandAnimating) return;
  bandAnimating = live;
  for (const name of ['Holly', 'Ivy', 'Pip', 'Bruno']) {
    const f = townFolk.member(name);
    if (!f || !f.shoulders.length) continue;
    f.shoulders.forEach((sh, i) => {
      if (!live) { if (name !== 'Bruno') armRest(sh); return; }
      const ph = i * Math.PI;
      if (name === 'Holly') armPose(sh, 0.9 + Math.sin(t * 1.7 + ph) * 0.25, -0.15 - 0.45 * Math.max(0, Math.sin(t * 13 + ph + Math.sin(t * 2.3) * 2))); // whacking drums
      else if (name === 'Ivy') armPose(sh, 1.05 + Math.sin(t * 2.1 + ph) * 0.12, -0.55 + 0.1 * Math.abs(Math.sin(t * 11 + ph * 0.7))); // fingers on the keys
      else if (name === 'Pip') armPose(sh, i ? 1.25 : 0.4, i ? 0.95 : 0.3 + 0.5 * Math.sin(t * 3)); // mic to the mouth, other arm waving
      else if (guitarHeldBy === f) { if (i === 0) sh.rotation.z = -0.55 + 0.28 * Math.sin(t * 15); else sh.rotation.z = -0.55 + Math.sin(t * 1.3) * 0.08; } // strumming
    });
  }
}
// Bruno takes the guitar off its stand once he's on stage, and puts it back when the show's over.
const guitar = underground.bandGuitar;
const guitarHome = guitar && { parent: guitar.parent, pos: guitar.position.clone(), quat: guitar.quaternion.clone(), scale: guitar.scale.clone() };
let guitarHeldBy = null;
function updateGuitar() {
  if (!guitar) return;
  const b = townFolk.member('Bruno');
  const hold = townFolk.gathered && b && !b.walk && !b.cut && b.shoulders.length ? b : null;
  if (hold === guitarHeldBy) return;
  if (guitarHeldBy) for (const sh of guitarHeldBy.shoulders) { sh.rotation.z = sh.userData.restZ; sh.rotation.y = sh.userData.restY; }
  guitarHeldBy = hold;
  if (!hold) {
    guitarHome.parent.add(guitar);
    guitar.position.copy(guitarHome.pos); guitar.quaternion.copy(guitarHome.quat); guitar.scale.copy(guitarHome.scale);
    return;
  }
  // Slung across the middle snowball: face forward, neck up and off to one side.
  const sh = hold.shoulders[0], tr = Math.abs(sh.position.x) / 0.85, cy = sh.position.y - tr * 0.15;
  const k = 0.75, neck = new THREE.Vector3(Math.sin(1.1), Math.cos(1.1), 0);
  guitar.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -1.1).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2));
  guitar.scale.setScalar(k);
  guitar.position.set(0, cy - 0.05, tr * 0.95 + 0.04).addScaledVector(neck, -0.3 * k);
  hold.body.add(guitar);
  // Arms down and forward, onto the guitar.
  for (const s of hold.shoulders) { s.userData.restZ ??= s.rotation.z; s.userData.restY ??= s.rotation.y; s.rotation.z = -0.55; s.rotation.y = s.userData.restY ? Math.PI + 0.6 : -0.6; }
}

underground.setFridgesOpen(savedGame?.fridgesOpen);
underground.setDoorsOpen(savedGame?.doorsOpen);
underground.setCarrotsTaken(savedGame?.carrotsTaken);
// The carrot in an open fridge the player is looking at.
const lookRay = new THREE.Ray();
// Jebediah's nose, hidden in the post office counter. It can only be taken once he has asked for help at the show.
const jebNose = scene.getObjectByName('jebediahNose');
let jebAsked = !!savedGame?.jebAsked, noseTaken = !!savedGame?.noseTaken;
if (jebNose && noseTaken) jebNose.visible = false;
const noseRay = new THREE.Raycaster();
function noseLook() {
  if (!jebNose || noseTaken || !(jebAsked || townFolk.gathered)) return false; // once the show has gathered it can be taken
  noseRay.set(lookRay.origin, lookRay.direction); noseRay.far = 2.6;
  return noseRay.intersectObject(jebNose, true).length > 0;
}
function carrotLook() {
  lookRay.origin.copy(camera.position);
  camera.getWorldDirection(lookRay.direction);
  if (zone !== 'below') return null; // the caves can't be reached from the surface
  if (noseLook()) return { nose: true };
  return underground.carrotAt(lookRay);
}
let kitchenCarrotsState = savedGame?.kitchenCarrotsTaken, kitchenCarrotsReady = false;
function ensureKitchenCarrots() {
  if (!castle.insideBuilt || kitchenCarrotsReady) return;
  castle.back.kitchenCarrots.setTaken(kitchenCarrotsState);
  kitchenCarrotsReady = true;
}
function kitchenCarrotLook() {
  if (zone !== 'workroom' || !castle.insideBuilt) return -1;
  ensureKitchenCarrots();
  lookRay.origin.copy(camera.position); camera.getWorldDirection(lookRay.direction);
  return castle.back.kitchenCarrots.at(lookRay);
}
function saveKitchenCarrots() {
  if (!castle.insideBuilt) return kitchenCarrotsState;
  ensureKitchenCarrots();
  return castle.back.kitchenCarrots.taken();
}
const igloo = createIgloo(scene);
const terrain = createTerrain(scene, ROOM, underground.hole);
globe.openSkirt(underground.hole);
const candyZombies = createCandyZombies(scene, terrain.heightAt, savedGame);
const surfaceVillage = createSurfaceVillage(scene, terrain.heightAt);
const elfTown = createElfTown(scene, terrain.heightAt, surfaceVillage, savedGame);
const castle = createCastle(scene, terrain.heightAt);
const santa = createSanta(scene, savedGame?.santa, terrain.heightAt);
const titleView = createTitleView(scene, santa.menuCopy, ROOM);
// The end: a couple of seconds after the carrot tree has finished growing, fade out to "Fin" and the credits.
const endScreen = createEndScreen(() => {
  // The story is over: the title screen only offers a new game (see beaten). The ending is cleared away behind it.
  endRide();
  zone = 'surface'; undergroundZone = false;
  camera.position.copy(igloo.bedToWorld(-0.2, 1.7, 1.05)); vy = 0; hvx = hvz = 0;
  applyZones();
  hud.setHealth(hud.maxHealth);
  wake.sleep('igloo');
  pauseMenu.showTitle();
});
let endWait = 0;
const bakery = createBakery(scene);
const jimboJourney = createJimboJourney(scene, savedGame);
let joeCallCutscene = 0, joeCallElapsed = 0, joeCallDoorClosed = false;
// Santa coming in to eat Cookie Jimbo (santadinner.js), the first time the player gets to his bedroom or living room.
// dinnerT: how far along it is (DINNER_END once seen); dinnerHome: where the player stands while the camera is away.
let dinnerT = Number.isFinite(savedGame?.dinnerT) ? Math.max(0, savedGame.dinnerT) : 0, dinnerHome = null;
let santaAngry = savedGame?.santaAngry === true; // he has spotted the player by his dinner
let santaFight = savedGame?.santaFight ?? null; // the fight with him once he's up (santaboss.js), null if there isn't one
let santaDefeatMorning = savedGame?.santaDefeatMorning === true; // the post-fight dawn has been applied outside
let jimboFreed = savedGame?.jimboFreed === true, jimboRescueT = 0;
let iceChill = 0; // seconds left of being slowed by one of Santa's ice spikes
let frozenT = 0, santaGrabbed = false; // frozen solid by Santa's ice ball; reeled in by his lasso
const frostOverlay = document.createElement('div');
frostOverlay.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:3;opacity:0;background:radial-gradient(ellipse at center, rgba(180,230,255,0) 35%, rgba(170,225,255,.55) 75%, rgba(225,248,255,.9) 100%)';
document.body.append(frostOverlay);
const chillFrost = createChillFrost(); // ice round the edges of the screen while slowed
// How an unfinished fight left him ({ hp, max, ornaments }), so the next try carries on from there. Null: never fought, or beaten.
const fightLeft = (f) => (f && !f.dead && f.hp > 0 ? { hp: f.hp, max: f.max, ornaments: f.ornaments } : null);
let santaLeft = savedGame?.santaLeft ?? fightLeft(savedGame?.santaFight);
// The same, as it was when the player's last life began (see backToLastLife). A save from before this was kept, with him beaten: a quarter left.
let lifeSanta = savedGame && 'lifeSanta' in savedGame ? savedGame.lifeSanta : savedGame?.santaFight?.dead ? { hp: 1250, max: 5000, ornaments: [] } : santaLeft;
// Back to before the fight. Once he has been met he is already at his table, without the scene of him coming in.
function santaToTable() {
  const met = !santaFight?.dead && (dinnerT > 0 || !!santaLeft);
  dinnerT = met ? DINNER_END : 0; if (!met) santaLeft = null;
  santaAngry = false; santaFight = null; jimboFreed = false; jimboRescueT = 0;
  if (castle.insideBuilt) castle.back.resetArena();
}
function santaHits(damage, dx, dz, shove, chill) {
  if (deathScreen.shown) return;
  if (chill === 'fling') { vy = Math.max(vy, 10); chill = null; } // backhanded into the air
  if (chill) iceChill = 3;
  if (chill === 'freeze') { frozenT = 1.1; hvx = hvz = 0; vy = Math.min(vy, 0); }
  hurt(damage, true, false, 'santa', castle.insideBuilt ? castle.back.dinner.attacker : null); // he really can kill the player
  hvx += dx * shove; hvz += dz * shove;
}
function leaveDinner() {
  if (!dinnerHome) return;
  camera.position.copy(dinnerHome.p); camera.rotation.set(dinnerHome.pitch, dinnerHome.yaw, 0);
  dinnerHome = null; castleFade.style.opacity = 0;
}
const bakeryWorkers = createBakeryWorkers(scene, bakery, savedGame, (d, attacker) => throughIgloo(attacker && { position: attacker.getWorldPosition(new THREE.Vector3()) }) || hurt(d, true, false, 'elf', attacker), hud, (duration) => {
  joeCallCutscene = Math.max(joeCallCutscene, duration);
  joeSong = true;
  joeCallElapsed = 0;
  joeCallDoorClosed = false;
}, formBigMarshmallow);
const joeLook = new THREE.Vector3();
const gingerHouse = createGingerHouse(scene, terrain.heightAt, savedGame);
gingerHouse.setOnAttack((damage, attacker) => hurt(damage, true, false, 'ginger', attacker));
const gnomeHouse = createGnomeHouse(scene, terrain.heightAt, savedGame);
gnomeHouse.setOnStab((damage, attacker) => throughIgloo(attacker) || hurt(damage, true, false, 'gnomeKnife', attacker)); // the knife gnomes
const gnomeLook = new THREE.Vector3();
const gnomePad = createGnomePad(scene, hud, terrain.heightAt, savedGame, (x, y, z) => gnomeHouse.restingSpot(x, y, z)); // the red gamer's controller, for the crafting table
const gnomeCrowd = createGnomeCrowd(scene, terrain.heightAt, gnomeHouse, savedGame);
gnomeCrowd.setOnAttack((damage, attacker) => throughIgloo(attacker) || hurt(damage, true, false, 'gnome', attacker));
elfTown.setOnAttack((damage, attacker) => throughIgloo(attacker) || hurt(damage, true, false, 'elf', attacker));
setOnGuardHit((damage, attacker) => hurt(damage, true, false, 'guard', attacker)); // the spear guards at Santa's door
setOnArcherHit((damage, attacker) => hurt(damage, true, false, 'archer', attacker)); // the candy archers on the workshop catwalk
setOnElfHit((damage, attacker) => hurt(damage, true, false, 'guard', attacker)); // the factory elves' fists and tools
const snowGlobeScenery = createSnowGlobeScenery(scene, terrain.heightAt);
const castleGarden = createCastleGarden(scene, terrain.heightAt, savedGame);
const keyForge = createKeyForge(castleGarden, gnomePad, savedGame); // all five parts on the table become the Workshop Key
const christmasTree = createChristmasTree(scene, terrain.heightAt, savedGame?.treeGateOpen === true);
const giftChest = createGiftChests(scene, terrain.heightAt, savedGame, coins, christmasTree.gate, wildChestSpot,
  (x, z) => { pathfinder.forget(x, z); yetiFinder.forget(x, z); }, starterChestSpot); // the openable presents, under the tree and all over the map
const firepit = createFirepit(scene, new THREE.Vector3(-25, 0, 59)); // back in the corner west of the cabin, ringed by rock seats
// The ice fortress's penguins roam the whole surface, so they need to know about everything solid on it.
function pushOutSurface(p, r, feet) {
    igloo.pushOut(p, r, feet); yetiCave.pushOut(p, r, feet); campsite.pushOut(p, r, feet); terrain.pushOut(p, r);
    surfaceVillage.pushOut(p, r); castle.pushOut(p, r); bakery.pushOut(p, r, feet);
    if (Math.hypot(p.x - 57, p.z + 57) < 45) santa.pushOut(p, r, feet); // the sleigh, parked behind the castle
    gingerHouse.pushOut(p, r, feet); gnomeHouse.pushOut(p, r, feet); snowGlobeScenery.pushOut(p, r, feet);
    castleGarden.pushOut(p, r, feet); christmasTree.pushOut(p, r, feet); giftChest.pushOut(p, r, feet); firepit.pushOut(p, r);
}
// The same for wandering creatures, which also never get into the castle's fenced backyard or the Christmas tree's fence.
function pushMobOut(p, r, feet) {
    pushOutSurface(p, r, feet);
    // Fast wolves must never enter or tunnel through the igloo. Its doorway is
    // player-sized, so creatures treat the entire dome as one swept obstacle.
    igloo.pushCreatureOut(p, r);
    castle.keepOutOfYard(p, r); christmasTree.gate.keepOut(p, r);
    keepInGlass(p, r); // last, so nothing above can shove one through it
}
// No creature gets through the globe's glass; there is room left for swinging arms too.
function keepInGlass(p, r) { ROOM.clampFloor(p, r + 0.5); }
gingerHouse.setWorldCollision(pushMobOut);
shove.push = pushMobOut;
// A random clear, level spot out on the snow for a present to come up, or null. Never in or right by these places.
const NO_CHESTS = [[-99.45, 10.52, 14], [79, 40, 20], [91, 23, 12], [86, -4, 19], [-68, 65, 13], [57, -57, 26], [28, -79, 21],
  [-89, -25, 17], [-86.5, 24, 10], [25, -7, 9], [53, -28, 8], [-8, 58, 9], [-3, -94, 9], [-25, 59, 6], [-48.8, -67.6, 26], [0, 0, 11]];
const chestProbe = new THREE.Vector3();
function wildChestSpot(within = 92) {
  const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * within, x = Math.sin(a) * r, z = Math.cos(a) * r;
  if (NO_CHESTS.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr)) return null;
  return clearChestSpot(x, z);
}
// The free starter present: out in the open area in front of the igloo's door, a short walk away.
function starterChestSpot() {
  const [ix, iz] = NO_CHESTS[0]; // the igloo, whose door faces the middle of the globe
  const a = Math.atan2(-ix, -iz) + (Math.random() * 2 - 1) * 0.6, r = 20 + Math.random() * 12;
  const x = ix + Math.sin(a) * r, z = iz + Math.cos(a) * r;
  return NO_CHESTS.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr) ? null : clearChestSpot(x, z);
}
function clearChestSpot(x, z) {
  const h = terrain.heightAt(x, z);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (Math.abs(terrain.heightAt(x + dx, z + dz) - h) > 0.22) return null;
  for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { // room to stand all round it, and nothing but snow underfoot
    chestProbe.set(x + dx, h + EYE, z + dz);
    pushMobOut(chestProbe, 1, h);
    if (Math.hypot(chestProbe.x - x - dx, chestProbe.z - z - dz) > 0.01) return null;
    chestProbe.set(x + dx, h + EYE, z + dz);
    if (Math.abs(groundOutside(chestProbe, 0.3, h + 0.2) - terrain.heightAt(x + dx, z + dz)) > 0.06) return null;
  }
  return { x, z };
}
const keepOutOfTree = (mob) => christmasTree.gate.keepOut(mob, 0.4);
const pathfinder = createPathfinder(pushMobOut, terrain.heightAt); // shared, so mobs can find a way out when stuck
elfTown.setWorldNavigation(pushMobOut, pathfinder);
gnomeHouse.setWorldNavigation(pushMobOut, pathfinder);
gnomeCrowd.setWorldNavigation(pushMobOut, pathfinder, pushOutSurface);
bakeryWorkers.setWorld(pushMobOut, pathfinder, terrain.heightAt); // angry bakers chase the player out over the snow
function makePenguins() {
  const at = new THREE.Vector3();
  return createPenguins(scene, pushMobOut, (x, z, feet) => snowGlobeScenery.groundAt(at.set(x, feet + 1.7, z), 0.36, feet) ?? terrain.heightAt(x, z), savedGame, (x, z) => yetiCave.containsLair(x, z, 3));
}
// The Yeti's fanny pack pops off as he dies and lands beside him, where it hovers until the player takes it.
function dropFannyPack(at) {
  if (!fannyPack.drop()) return;
  showFannyPack();
  const v = new THREE.Vector3(camera.position.x - at.x, 0, camera.position.z - at.z).normalize();
  thrown.spawn('b:Fanny Pack', 1, 'surface', new THREE.Vector3(at.x + v.x * 0.8 - v.z * 1.4, at.y + 1.6, at.z + v.z * 0.8 + v.x * 1.4), new THREE.Vector3(-v.z * 0.8, 3.5, v.x * 0.8), 1.5);
}
const damageNumbers = createDamageNumbers(camera);
const groundCandy = createGroundCandy(scene, hud, terrain.heightAt, wildChestSpot, savedGame); // food lying about on the snow
let healing = 0; // part of a health point that Stamina has brought back so far
setQuiet(() => framesDrawn > 60 && (pauseMenu.open || pauseMenu.title)); // (not while loading) when inventory pictures and the like may be made
const days = createDays(savedGame, outside.hours, (n) => hud.setDay(n));
// Beaten in a fight with his tooth still in: it falls out and lands beside him.
function dropYetiTooth(at) {
  if (yetiTooth.extracted) return;
  if (yetiPull.tied) { yetiPull.cancel(); yetiString.setLong(true); }
  yetiTooth.extract();
  if (enemies.yeti?.tooth) enemies.yeti.tooth.visible = false;
  const v = new THREE.Vector3(camera.position.x - at.x, 0, camera.position.z - at.z).normalize();
  thrown.spawn('s3', 1, 'surface', new THREE.Vector3(at.x + v.x * 0.8 + v.z * 1.4, at.y + 1.6, at.z + v.z * 0.8 - v.x * 1.4), new THREE.Vector3(v.z * 0.8, 3.5, -v.x * 0.8), 1.5);
}
// Night mobs often leave a piece of string behind, until there is enough for the Yeti's tooth.
const STRING_CHANCE = 0.3;
function maybeDropString(at) {
  if (yetiString.complete || Math.random() >= STRING_CHANCE) return;
  const a = Math.random() * Math.PI * 2;
  thrown.spawn('b:String', 1, 'surface', new THREE.Vector3(at.x, at.y + 0.85, at.z), new THREE.Vector3(Math.sin(a) * 1.2, 3.2, Math.cos(a) * 1.2), 0.7);
}
// Punch along the ray: whichever monster is closest gets hit.
function hitAlong(ray, damage, maxT = Infinity, critMultiplier = null) {
  // The Critical stat is the chance (in %) of a critical hit: at least double damage (more with Accuracy) and a gold number.
  damageNumbers.critical = Math.random() * 100 < hud.getStat('critical');
  damage *= statEffects.damage() * (damageNumbers.critical ? (critMultiplier ?? statEffects.critTimes()) : 1);
  damage = Math.round(damage);
  if (zone === 'workroom' && jimboJourney.hit(ray, maxT)) return true; // you can, but you shouldn't
  if (zone === 'surface') {
    if (damage && santa.hitReindeer(ray, maxT)) return true;
    const kg = gnomeHouse.punch(ray, damage, maxT);
    if (kg) { damageNumbers.show(kg, damage); if (kg.killed) coins.drop(scene, 'surface', kg); if (kg.killed && kg.pad) gnomePad.drop(kg.x, kg.y, kg.z); return true; }
    const bw = bakeryWorkers.punch(ray, damage, maxT);
    if (bw) { damageNumbers.show(bw, damage); if (bw.killed) coins.drop(scene, 'surface', bw); if (bw.killed && bw.elf) wrapping.drop(scene, 'surface', bw.x, bw.y, bw.z); return true; }
    const gc = gnomeCrowd.punch(ray, damage, maxT);
    if (gc) { damageNumbers.show(gc, damage); if (gc.killed) coins.drop(scene, 'surface', gc); return true; }
    const elf = elfTown.punch(ray, damage, maxT);
    if (elf) { damageNumbers.show(elf, damage); if (elf.killed) { coins.drop(scene, 'surface', elf); wrapping.drop(scene, 'surface', elf.x, elf.y, elf.z); } return true; }
    const cz = candyZombies.punch(ray, damage, maxT);
    if (cz) {
      damageNumbers.show(cz, damage, cz.height);
      if (cz.killed) {
        coins.drop(scene, 'surface', cz, cz.big ? 15 : 6);
        if (cz.nightSpawn) maybeDropString(cz);
      }
      return true;
    }
    const pg = penguins.punch(ray, damage, maxT);
    if (pg) { damageNumbers.show(pg, damage, 1.1); if (pg.killed) coins.drop(scene, 'surface', pg); return true; }
    const rb = rabbits.punch(ray, damage, maxT);
    if (rb) { damageNumbers.show(rb, damage, 0.6); if (rb.killed) coins.drop(scene, 'surface', rb, 1); return true; }
    const na = nightAnimals.punch(ray, damage, maxT);
    if (na) { damageNumbers.show(na, damage, na.bear ? 1.6 : 1.1); if (na.killed) { coins.drop(scene, 'surface', na, na.bear ? 13 : 6); maybeDropString(na); } return true; }
    const hasHammer = hammer.has && hud.slot === HAMMER_SLOT;
    // The player's drawn enemies can be fought with fists and every weapon, not
    // only the temporary sword.
    const drawn = enemies.hit(ray, maxT, damage);
    if (drawn) { if (!drawn.blocked) damageNumbers.show(drawn, damage, drawn.big ? 2.6 : 1.35); if (!drawn.killed) return true; coins.drop(scene, 'surface', drawn, drawn.big ? 10 : undefined); if (drawn.big) { dropFannyPack(drawn); dropYetiTooth(drawn); } if (drawn.penguin) { penguins.alarm(drawn.x, drawn.z); playWenk('die', 2, 1, drawn); } return true; }
    const cookie = gingerHouse.punchFolk(ray, damage, maxT);
    if (cookie) { damageNumbers.show(cookie, damage, 1.1); if (cookie.killed) coins.drop(scene, 'surface', cookie); return true; }
    if (damage && gingerHouse.punch(ray, Math.min(maxT, hasHammer ? 3.1 : PUNCH_RANGE), hasHammer)) { playGlassBreak(); return true; }
    const shot = monsters.shoot(ray, damage, maxT);
    if (shot) damageNumbers.show(shot, damage, 1);
    if (shot?.killed) coins.drop(scene, 'surface', shot);
    return !!shot;
  }
  if (zone === 'castle' && castle.insideBuilt) {
    const elf = castle.elves.punch(ray, damage, maxT);
    if (elf) { damageNumbers.show(elf, damage); if (elf.killed) { coins.drop(castle.interior, 'castle', elf); wrapping.drop(castle.interior, 'castle', elf.x, elf.y, elf.z); } return true; }
  }
  if (zone === 'workroom' && castle.insideBuilt) {
    const boss = castle.back.dinner.punch(ray, damage, maxT);
    if (boss) { if (!boss.woke) damageNumbers.show(boss, boss.dealt ?? damage, 1.7, damage > 0 && boss.dealt === 0 && (boss.meleeOnly ? 'small' : true)); return true; }
  }
  const snow = townFolk.hitT(ray, maxT);
  if (snow && damage) { townFolk.punch(snow.folk, ray.direction); return true; }
  return false;
}
const fist = createFist(hand);
outlineHeld(hand.scene);
const ray = new THREE.Ray();


// Come back exactly where the player was; a new game starts in the snowman town underground.
const placed = savedGame?.position?.length === 3 && savedGame.position.every(Number.isFinite); // (a damaged save may not say where)
if (!placed) {
  camera.position.copy(underground.start);
  camera.rotation.set(0, underground.startYaw, 0);
}
if (placed) {
  camera.position.fromArray(savedGame.position);
  camera.rotation.set(savedGame.pitch || 0, savedGame.yaw || 0, 0);
}
const yetiCave = createYetiCave(scene);
const campsite = createCampsite(scene);
const penguins = makePenguins();
const rabbits = createRabbits(scene, terrain.heightAt, pushMobOut, savedGame, (x, z) => yetiCave.containsLair(x, z, 1));
// Nothing can hit the player through the igloo's bricks.
const throughIgloo = (attacker) => !!attacker?.position && igloo.wallBetween(attacker.position, camera.position);
const nightAnimals = createNightAnimals(scene, { heightAt: terrain.heightAt, trunks: terrain.trunks, solids: pushMobOut, finder: pathfinder, lair: YETI_BED,
  forbidden: (x, z, margin) => yetiCave.containsLair(x, z, margin), rabbits, saved: savedGame,
  onAttack(damage, dx, dz, shove, attacker, kind) {
    if (deathScreen.shown || throughIgloo(attacker)) return;
    hurt(damage, true, false, kind === 'dog' ? 'dog' : 'bear', attacker);
    // Make the impact readable immediately, then leave a little momentum behind.
    camera.position.x += dx * 0.22; camera.position.z += dz * 0.22;
    hvx += dx * shove; hvz += dz * shove;
    keepInside();
  } });
candyZombies.setWorld({ solids: pushMobOut, forbidden: (x, z, margin) => yetiCave.containsLair(x, z, margin), projectileSolids: pushOutSurface, wallAt: igloo.inWall, onAttack(damage, dx, dz, shove, attacker) {
  if (deathScreen.shown || throughIgloo(attacker)) return;
  hurt(damage, true, false, 'candy', attacker);
  camera.position.x += dx * 0.18; camera.position.z += dz * 0.18;
  hvx += dx * shove; hvz += dz * shove;
  keepInside();
} });
penguins.setOnAttack((damage, attacker) => {
  if (deathScreen.shown || throughIgloo(attacker)) return;
  hurt(damage, true, false, 'penguin', attacker);
});
bakeryWorkers.hudBlocked = () => deathCinematic?.active || deathScreen.shown;
const birds = createBirds(scene, christmasTree.nest, [[TREE_X, TREE_Z, 11], [57, -57, 26]], savedGame, outside.hours); // steering round the tree and the castle
// Keeps the Yeti out of solid things. While he's after the player that includes his own cave's walls and furniture.
function pushYetiOut(p, chasing = false) {
  const r = chasing ? 1.1 : 1.5, feet = p.y;
  igloo.pushCreatureOut(p, r);
  terrain.pushOut(p, r);
  surfaceVillage.pushOut(p, r);
  castle.pushOut(p, r); castle.keepOutOfYard(p, r); christmasTree.gate.keepOut(p, r);
  bakery.pushOut(p, r, feet);
  gingerHouse.pushOut(p, r, feet);
  gnomeHouse.pushOut(p, r, feet);
  snowGlobeScenery.pushOut(p, r, feet);
  castleGarden.pushOut(p, r, feet); campsite.pushOut(p, r, feet); giftChest.pushOut(p, r, feet); firepit.pushOut(p, r);
  keepInGlass(p, r);
  if (!chasing) return;
  const q = { x: p.x, y: feet, z: p.z }; // a fresh point: the cave remembers which side of its wall a point was on
  yetiCave.pushOut(q, r, feet); p.x = q.x; p.z = q.z;
  keepInGlass(p, r);
}
const yetiFinder = createPathfinder((p) => pushYetiOut(p, true), terrain.heightAt, { cell: 1.2, near: 2.4 });
// Is the ground between him and the player clear enough to run straight at them?
const yetiProbe = { x: 0, y: 0, z: 0 };
function yetiSees(from, to) {
  const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz);
  if (d > 40) return false;
  for (let s = 0.9; s < d - 2; s += 0.9) {
    const x = from.x + dx / d * s, z = from.z + dz / d * s;
    yetiProbe.x = x; yetiProbe.z = z; yetiProbe.y = terrain.heightAt(x, z);
    pushYetiOut(yetiProbe, true);
    if (Math.hypot(yetiProbe.x - x, yetiProbe.z - z) > 0.25) return false;
  }
  return true;
}
const enemies = createEnemies(scene, savedGame, YETI_HOME, YETI_BED, YETI_WOODS_PATH);
if (!enemies.placed) enemies.lineUp(camera.position, camera.rotation.y, camera.position.y - 1.7);
enemies.clearArea(TREE_X, TREE_Z, TREE_CLEAR_R + 2, terrain.heightAt); // keep the mobs out of the giant tree
if (yetiTooth.extracted && enemies.yeti?.tooth) enemies.yeti.tooth.visible = false;
const yetiToothNear = () => {
  if (zone !== 'surface' || yetiTooth.extracted || yetiPull.tied || !enemies.yeti?.tooth || !enemies.yetiSleeping || enemies.yetiAngry) return false;
  const kp = new THREE.Vector3(); enemies.yeti.tooth.getWorldPosition(kp);
  const to = kp.sub(camera.position), d = to.length();
  if (d > 3.6 || Math.abs(to.y) > 3.2) return false;
  camera.getWorldDirection(lookRay.direction);
  return lookRay.direction.dot(to.normalize()) > 0.62;
};
let yetiToothCutscene = 0;
const yetiVoice = createYetiVoice();
const hearYeti = (dt) => yetiVoice.update(dt, enemies.yeti, { angry: enemies.yetiAngry, sleeping: enemies.yetiSleeping, here: zone === 'surface' }, camera);
const yetiWakes = () => { enemies.wakeYeti(yetiTooth.extracted); yetiToothCutscene = 1.7; }; // the player watches him get up, then he's after them
// Fly the string through his teeth and round the loose one, sneak away with it, then pull.
const yetiWrap = createYetiWrap(
  () => { if (yetiString.use()) yetiPull.tie(); },
  yetiWakes,
  () => { try { renderer.domElement.requestPointerLock()?.catch?.(() => {}); } catch {} },
);
const yetiPull = createYetiPull(scene, {
  onPulled(from) {
    enemies.yeti.tooth.visible = false; yetiTooth.extract();
    // Clear the bed first, then make a deliberate high arc that lands in the middle of the cave.
    // Starting the pickup inside the bed made collision handling kill its sideways speed immediately.
    const target = new THREE.Vector3(YETI_ROOM.x, YETI_ROOM.y, YETI_ROOM.z);
    const towardRoom = target.clone().sub(from); towardRoom.y = 0; towardRoom.normalize();
    const launch = from.clone().addScaledVector(towardRoom, 1.6); launch.y += 0.65;
    const T = 1.2, velocity = target.clone().sub(launch).divideScalar(T);
    velocity.y += 7 * T; // compensate for thrown.js gravity (14 m/s^2)
    thrown.spawn('s3', 1, 'surface', launch, velocity, 0.8);
    playStickPickup(); yetiWakes();
  },
  onLost() { yetiString.setLong(true); },
});
if (savedGame?.yetiTied === true && !yetiTooth.extracted) yetiPull.tie();
const showFannyPack = () => { for (const o of enemies.yeti?.fanny || []) o.visible = !fannyPack.dropped; };
showFannyPack();
// The story begins asleep in bed.
const wake = createWakeUp(camera, underground, igloo, savedGame);
const RADIUS = 0.3;
const EYE = 1.7;
const CROUCH_EYE = 1.0;
// These are read by collision and input handlers installed below. Initialize them
// before either handler can run (the host's automated check may dispatch input
// while the rest of this module is still starting up).
let zone = ['surface', 'below', 'castle', 'workroom'].includes(savedGame?.zone) ? savedGame.zone : (camera.position.y - EYE < -0.5 ? 'below' : 'surface');
const muzzle = document.createElement('div');
muzzle.style.cssText = 'position:fixed;inset:0;opacity:0;pointer-events:none;background:radial-gradient(circle at 65% 72%,#fff6ad99,transparent 16%);z-index:3';
document.body.append(muzzle);
const weapons = createWeapons(scene, hud, savedGame, {
  canFire: () => inPlay() && !wake.active && !cutscene.active && !yetiPull.tied,
  hit: (r, damage, range) => hitAlong(r, damage, range),
  // The same, but tells where the thing that was hit stands (an empty object if that isn't known), or null for a miss.
  hitWhere(r, damage, range) { damageNumbers.lastHit = null; return hitAlong(r, damage, range) ? damageNumbers.lastHit || {} : null; },
  scoped: () => !scope.hidden,
  heal: (amount) => hud.setHealth(hud.health + amount),
  // A potion's poison ignores clothes, and never takes the last point of health.
  poison(amount) { const n = Math.min(amount, hud.health - 1); if (n > 0) hurt(n / statEffects.hurt(), true, true, 'poison'); },
  flash: () => {
    muzzle.animate([{ opacity: 1 }, { opacity: 0 }], 140);
  },
  zone: () => zone,
  groundY: (x, z) => zone === 'surface' ? terrain.heightAt(x, z) : -Infinity,
});
// Older saves had the back room inside the workshop; it is its own world now.
if (zone === 'castle' && castle.back.inRoom(camera.position) && camera.position.z < -151) zone = 'workroom';
// The first time the player comes up from the caves it is always dawn. Older saves: anyone not in the caves has been up.
let beenUp = typeof savedGame?.beenUp === 'boolean' ? savedGame.beenUp : !!savedGame && zone !== 'below';
let inventoryHintDone = savedGame?.inventoryHintDone === true;
const inventoryHint = document.createElement('div');
inventoryHint.textContent = 'Press F to open inventory';
inventoryHint.style.cssText = 'position:fixed;left:50%;top:8%;transform:translateX(-50%);padding:8px 18px;border-radius:8px;background:rgba(16,23,31,.78);border:1px solid rgba(255,255,255,.45);color:#fff;font:bold 18px sans-serif;text-shadow:0 1px 3px #000;box-shadow:0 4px 12px rgba(0,0,0,.3);pointer-events:none;z-index:9;display:none';
document.body.append(inventoryHint);
function updateInventoryHint() {
  if (inventoryHintDone || inventoryHint.style.display !== 'none') return;
  if (beenUp && zone === 'surface' && inPlay() && !wake.active && igloo.hasExited(camera.position)) {
    inventoryHint.style.display = 'block';
    inventoryHint.animate([
      { opacity: 0, transform: 'translate(-50%, -12px)' },
      { opacity: 1, transform: 'translate(-50%, 0)' },
    ], { duration: 350, easing: 'ease-out' });
  }
}
function dismissInventoryHint() {
  if (inventoryHint.style.display === 'none') return;
  inventoryHintDone = true;
  inventoryHint.style.display = 'none';
}
// The first time the player has two of something that can be combined, a pop-up says so. Once only.
let combineHintDone = savedGame?.combineHintDone === true, combineHintTimer = 0;
const combineHint = document.createElement('div');
combineHint.innerHTML = '<div style="color:#ffd76a;font-size:22px;margin-bottom:4px">You have two of the same item!</div>Level up items by combining them in your inventory (F)';
combineHint.style.cssText = 'position:fixed;left:50%;top:16%;transform:translateX(-50%);padding:14px 24px;border-radius:12px;background:rgba(20,14,10,.86);border:2px solid #ffd76a;color:#fff;font:bold 18px sans-serif;text-align:center;text-shadow:0 1px 3px #000;box-shadow:0 4px 12px rgba(0,0,0,.3);pointer-events:none;z-index:9;display:none';
document.body.append(combineHint);
function hideCombineHint() { clearTimeout(combineHintTimer); combineHint.style.display = 'none'; }
function updateCombineHint() {
  if (combineHintDone || !hud.canCombine || !inPlay() || playerInCutscene()) return;
  combineHintDone = true;
  combineHint.style.display = 'block';
  combineHint.animate([
    { opacity: 0, transform: 'translate(-50%, -12px)' },
    { opacity: 1, transform: 'translate(-50%, 0)' },
  ], { duration: 350, easing: 'ease-out' });
  combineHintTimer = setTimeout(hideCombineHint, 8000);
}
// Gary's welcome on that first climb: 'new' until it, 'due' while the player still has to be walked over to him, then 'met'.
let gary = ['due', 'met'].includes(savedGame?.gary) ? savedGame.gary : 'new', garyWalk = null;
// An older or interrupted save can know the surface was already reached without having Gary's newer marker.
// Do not let that replay the first-ascent clock reset or forced introduction on a later life.
if (beenUp && gary === 'new') gary = 'met';
function firstTimeUp() {
  if (beenUp) return;
  beenUp = true; gary = 'due';
  outside.hours = 6.3; santa.dawn(outside.hours);
  days.reset(outside.hours); // however long was spent in the caves, this is the morning of day one
}
// Until he has been met in this playthrough Gary opens with his first lines, even if an older one had talked to him.
function greetGary() {
  if (gary !== 'met') { gary = 'met'; talk.forget('Gary'); }
  talk.chat('Gary');
}
// Current eye height, lower while crouching. Saved, because the position is the eyes': guessing it wrong after a live
// swap puts the feet of a crouching player under the snow.
const savedEye = (s) => (Number.isFinite(s?.eye) ? THREE.MathUtils.clamp(s.eye, CROUCH_EYE, EYE) : EYE);
let eye = savedEye(savedGame);
let vy = Number.isFinite(savedGame?.vy) ? savedGame.vy : 0;
if (Number.isFinite(savedGame?.hvx)) hvx = savedGame.hvx;
if (Number.isFinite(savedGame?.hvz)) hvz = savedGame.hvz;
// Remember which side of the surface floor the player is on. The cavern spans a
// large part of the map underground, but the igloo shaft is its only entrance.
// This also rejects any one-frame physics glitch caused by colliding with props.
let undergroundZone = zone === 'below';
function keepInside() {
  const p = camera.position;
  if (!Number.isFinite(p.x + p.y + p.z)) p.set(0, 1.7, 0);
  shove.vx = hvx; shove.vz = hvz;
  if (zone === 'workroom') {
    p.y = THREE.MathUtils.clamp(p.y, eye, 7.7);
    castle.back.pushOut(p, RADIUS, p.y - eye);
    return;
  }
  if (zone === 'castle') {
    p.y = THREE.MathUtils.clamp(p.y, eye, 7.7);
    castle.pushOutInterior(p, RADIUS, p.y - eye);
    return;
  }
  const feet = p.y - eye;
  if (!undergroundZone && feet < -0.3) {
    if (underground.inHole(p, RADIUS * 0.5)) undergroundZone = true;
    else {
      p.y = terrain.heightAt(p.x, p.z) + eye;
      vy = 0;
    }
  } else if (undergroundZone && feet >= -0.05 && !underground.inHole(p, RADIUS * 0.5)) {
    undergroundZone = false;
  }
  // Once underground, resolve the cave walls before deciding whether the point is
  // outside.  A single running step can overlap a tunnel side; treating that
  // overlap as open world used to lift the player all the way to the surface.
  p.y = THREE.MathUtils.clamp(p.y, (undergroundZone || underground.inHole(p)) ? underground.bottom + eye : eye, ROOM.height - 0.2);
  underground.pushLadder(p, RADIUS, p.y - eye);
  if (p.y - eye < -0.3) { townFolk.pushOut(p, RADIUS, p.y - eye); cutscene.pushOut(p, RADIUS, p.y - eye); underground.constrain(p, RADIUS, p.y - eye); underground.pushLadder(p, RADIUS, p.y - eye); return; }
  // Stay inside the dome, at both feet and head height.
  const maxR = Math.min(ROOM.radiusAt(Math.max(0, p.y - eye)), ROOM.radiusAt(p.y + 0.1)) - RADIUS;
  const hd = Math.hypot(p.x, p.z);
  if (hd > maxR) { p.x *= maxR / hd; p.z *= maxR / hd; }
  // Don't walk through the monsters.
  if (igloo.pushOut(p, RADIUS, p.y - eye)) vy = Math.min(vy, 0);
  yetiCave.pushOut(p, RADIUS, p.y - eye);
  enemies.pushOut(p, RADIUS, p.y - eye);
  if (zone === 'surface') { nightAnimals.pushOut(p, RADIUS, p.y - eye); penguins.pushOut(p, RADIUS, p.y - eye); candyZombies.pushOut(p, RADIUS, p.y - eye); gnomeCrowd.pushOut(p, RADIUS, p.y - eye); elfTown.pushOut(p, RADIUS, p.y - eye); gingerHouse.pushFolk(p, RADIUS); bakeryWorkers.pushOut(p, RADIUS, p.y - eye); }
  campsite.pushOut(p, RADIUS, p.y - eye);
  terrain.pushOut(p, RADIUS);
  surfaceVillage.pushOut(p, RADIUS);
  castle.pushOut(p, RADIUS);
  santa.pushOut(p, RADIUS, p.y - eye);
  bakery.pushOut(p, RADIUS, p.y - eye);
  gingerHouse.pushOut(p, RADIUS, p.y - eye);
  if (gnomeHouse.pushOut(p, RADIUS, p.y - eye)) vy = Math.min(vy, 0);
  snowGlobeScenery.pushOut(p, RADIUS, p.y - eye);
  castleGarden.pushOut(p, RADIUS, p.y - eye);
  christmasTree.pushOut(p, RADIUS, p.y - eye);
  giftChest.pushOut(p, RADIUS, p.y - eye);
  if (p.y - eye < FIREPIT_TOP - 0.05 && p.y - eye > -1) firepit.pushOut(p, RADIUS); // only at the surface, not in the caves below
  monsters.pushOut(p, RADIUS, p.y - eye);
}
// Height of whatever the player is standing over (the top of the fire pit, or the floor).
const ground = () => {
  if (sitting) return sitting.seat.y;
  if (climbing) return camera.position.y - eye;
  if (zone === 'castle') return castle.groundInterior(camera.position, camera.position.y - eye);
  if (zone === 'workroom') return castle.back.groundAt(camera.position, camera.position.y - eye);
  // Up on the surface the cave below doesn't exist, except through the igloo's hole.
  const feet = camera.position.y - eye;
  return groundOutside(camera.position, RADIUS, undergroundZone || underground.inHole(camera.position) ? feet : Math.max(feet, 0));
};
function groundOutside(p, r, feet) {
  return underground.groundAt(p, feet) ?? Math.max(firepit.groundAt(p, r), bakery.groundAt(p, feet), snowGlobeScenery.groundAt(p, r, feet) ?? -Infinity, christmasTree.groundAt(p, r, feet) ?? -Infinity, giftChest.groundAt(p, r, feet), gnomeHouse.groundAt(p, feet), gingerHouse.groundAt(p, r, feet), castleGarden.groundAt(p, feet), terrain.heightAt(p.x, p.z));
}
const coinGroundPoint = new THREE.Vector3();
const dropGround = (x, z, coinZone, feet) => {
  coinGroundPoint.set(x, feet + eye, z);
  if (coinZone === 'castle') return castle.groundInterior(coinGroundPoint, feet);
  if (coinZone === 'workroom') return castle.back.groundAt(coinGroundPoint, feet);
  return groundOutside(coinGroundPoint, 0.15, feet);
};
coins.setGroundAt(dropGround, () => castle.interior); wrapping.setGroundAt(dropGround, () => castle.interior);
// ---- Throwing things out of the inventory (Q), and picking them back up (E) ----
const oneOf = (o) => ({ icon: o.icon, have: () => (o.has ? 1 : 0), take: () => o.setHas(false), give: () => o.setHas(true) });
const thrownItems = {
  s0: { name: 'Carrot', icon: carrots.icon, have: () => carrots.count, take: (n) => carrots.add(-n), give: (n) => carrots.add(n), saved: (s) => s.carrots },
  s1: { name: "Jebediah's Carrot", icon: carrots.jebIcon, have: () => (carrots.jeb ? 1 : 0), take: () => carrots.removeJeb(), give: () => carrots.addJeb(), saved: (s) => s.jebCarrot },
  s2: { name: 'Stick', icon: sticks.icon, have: () => sticks.count, take: (n) => sticks.add(-n), give: (n) => sticks.add(n), saved: (s) => s.sticks },
  s3: { name: "Yeti's Tooth", ...oneOf(yetiTooth), saved: (s) => s.yetiTooth?.has },
  s4: { name: 'Workshop Key', ...oneOf(workshopKey), saved: (s) => s.workshopKey?.has },
  s5: { name: 'One-Hit Sword', icon: swordIcon(), have: () => (hasSword ? 1 : 0), take() { hasSword = false; giveOneHitWeapon(hud, false); }, give() { hasSword = true; giveOneHitWeapon(hud); }, saved: (s) => s.hasSword },
  s6: { name: 'Wrapping Paper', icon: wrapping.icon, have: () => wrapping.count, take: (n) => wrapping.add(-n), give: (n) => wrapping.add(n) },
  s7: { name: 'Game Controller', ...oneOf(gnomePad) },
  s8: { name: 'Hammer', ...oneOf(hammer), saved: (s) => s.gingerHammerHas },
  'b:Marshmallow': { name: 'Marshmallow', icon: bakeryWorkers.icon, have: () => bakeryWorkers.held, take: (n) => bakeryWorkers.add(-n), give: (n) => bakeryWorkers.add(n) },
  'b:Big Marshmallow': { name: 'Big Marshmallow', icon: bakeryWorkers.bigIcon, have: () => (bakeryWorkers.hasBig ? 1 : 0), take: () => bakeryWorkers.setBig(false), give: () => bakeryWorkers.setBig(true) },
  'b:Chocolate Coins': { name: 'Chocolate Coins', icon: coins.icon, have: () => coins.count, take: (n) => coins.add(-n), give: (n) => coins.add(n) },
  'b:Candy Cane': { name: 'Candy Cane', icon: giftLoot.icon, have: () => giftLoot.candyCanes, take: (n) => giftLoot.add(-n), give: (n) => giftLoot.add(n), saved: (s) => s.candyCanes },
  'b:Golden Gumdrop': { name: 'Golden Gumdrop', ...oneOf(goldenGumdrop), saved: (s) => s.goldenGumdropHeld },
  'b:Fanny Pack': { name: 'Fanny Pack', ...oneOf(fannyPack), saved: (s) => s.fannyPack?.has },
  'b:String': { name: 'String', icon: yetiString.icon, have: () => yetiString.count, take: (n) => yetiString.add(-n), give: (n) => yetiString.add(n), saved: (s) => s.yetiString },
  'b:Long String': { name: LONG_STRING, icon: yetiString.longIcon, have: () => (yetiString.has ? 1 : 0), take: () => yetiString.setLong(false), give: () => yetiString.setLong(true), saved: (s) => s.yetiStringLong },
  ...weapons.items,
  ...clothes.items,
};
const atEye = new THREE.Vector3(); // collision code expects eye height, thrown things only have feet
const thrown = createThrown(scene, thrownItems, {
  canPickUp: (id, n) => hud.canPickUp(id, n),
  withPiece: (id, level, fn) => hud.withPiece(id, level, fn),
  groundAt(p, z) {
    atEye.copy(p).y += EYE;
    if (z === 'castle') return castle.groundInterior(atEye, p.y);
    if (z === 'workroom') return castle.back.groundAt(atEye, p.y);
    return groundOutside(atEye, 0.15, p.y);
  },
  pushOut(p, r, z) {
    atEye.copy(p).y += EYE;
    if (z === 'castle') castle.pushOutInterior(atEye, r, p.y);
    else if (z === 'workroom') { castle.back.keepIn(atEye, r); castle.back.pushOut(atEye, r, p.y); castle.back.keepIn(atEye, r); }
    else if (p.y < -0.3) underground.constrain(atEye, r, p.y);
    else {
      const max = ROOM.radiusAt(Math.max(0, p.y)) - r, d = Math.hypot(atEye.x, atEye.z);
      if (d > max) { atEye.x *= max / d; atEye.z *= max / d; }
      const q = atEye.clone(); // a fresh point: the Yeti's cave remembers which side of its wall a point was on
      pushOutSurface(q, r, p.y); atEye.copy(q);
    }
    p.x = atEye.x; p.z = atEye.z;
  },
}, savedGame);

// Lose carried gear where the player fell. Each item type becomes its own Minecraft-like
// ground stack, including anything currently worn, and fans out in a broad spiral so the
// pickups stay distinct instead of forming one heap under the body.
function scatterInventoryOnDeath() {
  const drops = Object.entries(thrownItems)
    .map(([id, item]) => ({ id, item, n: Math.max(0, item.have() | 0) }))
    .filter((drop) => drop.n > 0 && drop.id !== 's1' && !(supplied && SUPPLIES[drop.id])) // Jebediah's carrot is never dropped
    .flatMap((drop) => { // clothes and weapons fall one by one, each with its own level
      if (!canLevel(drop.id.slice(2))) return [drop];
      const levels = hud.piecesOf(drop.id);
      return Array.from({ length: drop.n }, (_, i) => ({ ...drop, n: 1, level: levels[i] || 1 }));
    });
  const feet = ground(), origin = new THREE.Vector3(camera.position.x, feet + 0.7, camera.position.z);
  const golden = Math.PI * (3 - Math.sqrt(5));
  drops.forEach((drop, i) => {
    const angle = i * golden + camera.rotation.y;
    const speed = 2.8 + (i % 4) * 0.55;
    const velocity = new THREE.Vector3(Math.cos(angle) * speed, 3.4 + (i % 3) * 0.35, Math.sin(angle) * speed);
    thrown.spawn(drop.id, drop.n, zone, origin, velocity, 1.4, drop.level);
  });
  // Remove only after every model has been made, so a bad/unknown entry can never silently
  // erase an item. Taking clothing also clears its worn slot in the HUD.
  for (const { item, n } of drops) item.take(n);
}
let tidyDrops = true; // what lies about in Santa's rooms is to be moved clear of the furniture and walls, close to where it is
// One-of-a-kind things can never go missing: not held and not on the ground means it comes back to the player.
function recoverLost() {
  if (hadKey && !workshopKey.has && !thrown.has('s4')) workshopKey.setHas(true);
  if (yetiTooth.extracted && !yetiTooth.has && !castleGarden.isPlaced('tooth') && !thrown.has('s3')) yetiTooth.setHas(true);
  if (gnomePad.thrown && !thrown.has('s7')) gnomePad.setHas(true);
  if (hadSword && !hasSword && !thrown.has('s5')) thrownItems.s5.give();
  if (fannyPack.dropped && !fannyPack.has && !thrown.has('b:Fanny Pack')) fannyPack.setHas(true);
}
recoverLost();
// A new game starts empty-handed (no starting weapon).
// As many of each potion as POTIONS_ASKED goes up by. A save from before that gets them, also when it arrives by live swap.
const POTIONS_ASKED = 7;
function givePotions(s) {
  const bigPot = thrownItems['b:Big Pot Shield Potion'];
  const missing = s ? POTIONS_ASKED - Number(s.potionsGiven || 0) : 0; // the first time was saved as true
  if (s && s.bigPotGiven !== true && !(missing > 0) && !bigPot.have()) bigPot.give(1); // one to try, for saves from before it existed
  if (!(missing > 0)) return;
  for (const [id, it] of Object.entries(thrownItems)) if (id.endsWith(' Potion')) it.give(missing);
}
givePotions(savedGame);
// One of each weapon (a pack of the throwable ones), again each time WEAPONS_ASKED goes up by one.
const WEAPONS_ASKED = 1;
function giveWeapons(s) {
  const times = s ? WEAPONS_ASKED - Number(s.weaponsGiven || 0) : 0;
  if (!(times > 0)) return;
  for (const [name, def] of Object.entries(WEAPONS)) if (def.kind !== 'potion') thrownItems['b:' + name].give(times * (def.pack || 1));
}
giveWeapons(savedGame);
// A thousand chocolate coins, again each time COINS_ASKED goes up by one.
const COINS_ASKED = 2;
function giveCoins(s) {
  const times = s ? COINS_ASKED - Number(s.coinsGiven || 0) : 0;
  if (times > 0) coins.add(1000 * times);
}
giveCoins(savedGame);
// What someone who has got as far as Santa's rooms would be carrying, again each time GEAR_ASKED goes up by one.
const GEAR_ASKED = 1;
const LATE_GEAR = { // item: [how many, level]
  'Candy Cane Sword': [1, 5], 'Marshmallow Launcher': [1, 3], Marshmallows: [24], 'Chocolate Chip': [16], 'Slowing Snowball': [6],
  'Leather Gloves': [1, 3], 'Purple Scarf': [1, 4],
  'Hot Cocoa Potion': [2], 'Eggnog Potion': [2], 'Big Pot Shield Potion': [1], 'Chocolate Coins': [150],
};
function giveGear(s) {
  if (!s || !(GEAR_ASKED > Number(s.gearGiven || 0))) return;
  for (const [name, [n, level]] of Object.entries(LATE_GEAR)) {
    if (n > 1 || !thrownItems['b:' + name].have()) hud.withPiece('b:' + name, level || 1, () => thrownItems['b:' + name].give(n));
  }
}
giveGear(savedGame);
// Everything the player needs, always in the inventory. Whatever runs low or goes missing is topped up again,
// and none of it drops on death. Only a brand new game starts without it.
const SUPPLIES = { // item: how many. Wearables come first: the fanny pack makes room for the rest.
  'b:Fanny Pack': 1, "b:Santa's Hat": 1, 'b:Purple Scarf': 1, 'b:Leather Gloves': 1, 'b:Puffer Jacket': 1,
  s0: 10, s2: 10, s3: 1, s4: 1, s5: 1, s6: PAPER_GOAL, s7: 1, s8: 1, 'b:Long String': 1, 'b:Big Marshmallow': 1, 'b:Golden Gumdrop': 1,
  ...Object.fromEntries(Object.entries(WEAPONS).map(([name, d]) => ['b:' + name, d.kind === 'potion' ? 5 : d.pack ? d.pack * 3 : 1])),
  'b:Marshmallows': 24, 'b:Ice Spikes': 15, 'b:Chocolate Coins': 1000,
};
const KEY_PART = { s3: 'tooth', s6: 'paper', s7: 'controller', 'b:Big Marshmallow': 'mallow', 'b:Golden Gumdrop': 'gumdrop' };
const supplied = savedGame ? savedGame.supplied !== false : false;
let supplyAt = 0; // when to look again (ms)
function topUpSupplies() {
  const t = performance.now();
  if (!supplied || t < supplyAt || !inPlay() || hud.health <= 0) return;
  supplyAt = t + 1000;
  for (const [id, n] of Object.entries(SUPPLIES)) {
    const item = thrownItems[id], have = item ? item.have() | 0 : n;
    if (id === 's6' ? have >= n : have * 2 >= n) continue;
    if (id === 's7' ? gnomePad.placed : KEY_PART[id] && castleGarden.isPlaced(KEY_PART[id])) continue; // already in its place on the key table
    if (id === 'b:Long String' && yetiPull.tied) continue; // it's round the tooth
    if (!have && !hud.canPickUp(id)) continue;
    item.give(n - have);
    if (id === 'b:Fanny Pack' || clothes.items[id]) hud.wear(item.name);
  }
}
const itemNotice = document.createElement('div');
itemNotice.style.cssText = 'position:fixed;top:20%;left:50%;transform:translateX(-50%);pointer-events:none;z-index:99999;color:white;background:#111d;padding:10px 18px;border-radius:10px;font-size:20px';
itemNotice.hidden = true;
document.body.append(itemNotice);
let noticeTimer;
function notifyItem(text) {
  itemNotice.textContent = text;
  itemNotice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { itemNotice.hidden = true; }, 2200);
}
function roomFor(id, n) {
  if (hud.canPickUp(id, n)) return true;
  notifyItem('Inventory full');
  return false;
}
function throwItem(id, count) {
  if (id === 's1') { notifyItem("That's probably not a good idea."); return false; }
  if (!id || deathScreen.shown || wake.active || cutscene.active || castleSwap || ladderClimb.active) return;
  if (id === 'b:Bag of Candy') count = thrownItems[id].have(); // the whole bag, not one handful
  thrown.toss(id, count, camera.position, camera.getWorldDirection(new THREE.Vector3()), zone);
}
hud.onThrow = throwItem;
hud.onUse = (id, n) => thrownItems[id]?.take(n); // used up combining clothes
function thrownLook() {
  lookRay.origin.copy(camera.position);
  camera.getWorldDirection(lookRay.direction);
  return thrown.look(lookRay, zone);
}
let burnTimer = 0;
let seatedHeatTimer = 1.5;
// Ladder contact works like a block ladder: it only changes vertical motion while the player's
// body is touching it. Walking remains completely free, so stepping away naturally lets go.
let climbing = false;
const ladderPrompt = document.createElement('div');
ladderPrompt.style.cssText = 'position:fixed;left:50%;top:calc(50% + 34px);transform:translateX(-50%);color:white;font:bold 16px sans-serif;text-shadow:0 1px 3px black;pointer-events:none;display:none';
document.body.append(ladderPrompt);
const tabletMessage = document.createElement('div');
tabletMessage.style.cssText = `position:fixed;left:50%;bottom:110px;transform:translateX(-50%);width:min(720px,86vw);display:none;
  background:rgba(235,238,232,.97);color:#24282d;border:4px solid #555b61;border-radius:8px;padding:20px 25px 16px;
  font-family:Georgia,serif;z-index:25;box-shadow:0 8px 24px rgba(0,0,0,.4);pointer-events:none`;
tabletMessage.innerHTML = `<div style="font:bold 15px Arial,sans-serif;letter-spacing:3px;color:#626970;margin-bottom:9px">CARVED STONE TABLET</div>
  <div style="font-size:22px;line-height:1.4">This is where they craft the keys for Santa's workshop using items from throughout the globe.</div>
  <div style="text-align:right;font:13px Arial,sans-serif;color:#6a7076;margin-top:12px">E to close</div>`;
document.body.append(tabletMessage);
let tabletOpen = false;
function showTablet() {
  tabletOpen = true; tabletMessage.style.display = 'block'; ladderPrompt.style.display = 'none'; keys.clear();
  if (castleGarden.readTablet()) showObjective('Collect items to craft the Workshop Key');
  talk.unlockKeyParts();
}
function closeTablet() { tabletOpen = false; tabletMessage.style.display = 'none'; }
// Sitting on the town benches (E to sit, E or Space to stand back up).
const SIT_EYE = 0.85;
const vec3 = (a) => (Array.isArray(a) && a.length === 3 && a.every(Number.isFinite) ? new THREE.Vector3().fromArray(a) : null);
let sitting = null; // { seat, stand } world positions (feet)
if (savedGame?.sitting) {
  const seat = vec3(savedGame.sitting.seat), stand = vec3(savedGame.sitting.stand);
  if (seat && stand) sitting = { seat, stand };
}
// Smooth move between standing and sitting: step over, turn to face the stage and lower down
// (or lean forward and rise back up).
let sitAnim = null; // { from, to, yaw0, yaw1, t, dur, standing }
function startSitAnim(to, yaw1, standing) {
  let y1 = yaw1 ?? camera.rotation.y;
  // Turn the short way round.
  y1 = camera.rotation.y + Math.atan2(Math.sin(y1 - camera.rotation.y), Math.cos(y1 - camera.rotation.y));
  sitAnim = { from: camera.position.clone(), to, yaw0: camera.rotation.y, yaw1: y1, pitch0: camera.rotation.x, t: 0, dur: standing ? 0.55 : 0.7, standing };
}
function finishStand() {
  eye = EYE;
  camera.position.copy(sitting.stand).y += EYE;
  sitting = null;
  sitAnim = null;
  vy = 0;
  keepInside();
}
function standUp(instant = false) {
  if (!sitting) return;
  if (instant) { finishStand(); return; }
  if (sitAnim) return;
  startSitAnim(sitting.stand.clone().setY(sitting.stand.y + EYE), null, true);
}
function updateSitAnim(dt) {
  const a = sitAnim;
  a.t = Math.min(1, a.t + dt / a.dur);
  const k = a.t * a.t * (3 - 2 * a.t);
  const h = 1 - (1 - a.t) ** 3; // horizontal leads, vertical follows
  const p = camera.position;
  p.x = a.from.x + (a.to.x - a.from.x) * (a.standing ? k : h);
  p.z = a.from.z + (a.to.z - a.from.z) * (a.standing ? k : h);
  // Sitting: settle down late with a tiny bounce. Standing: lean forward, then push up.
  const vk = a.standing ? Math.pow(k, 1.4) : k * k;
  p.y = a.from.y + (a.to.y - a.from.y) * vk - Math.sin(a.t * Math.PI) * (a.standing ? 0.12 : 0.05);
  camera.rotation.y = a.yaw0 + (a.yaw1 - a.yaw0) * h;
  if (a.standing) camera.rotation.x = a.pitch0 - Math.sin(a.t * Math.PI) * 0.18;
  else camera.rotation.x = a.pitch0 * (1 - k);
  if (a.t >= 1) {
    if (a.standing) finishStand();
    else sitAnim = null;
  }
}
let castleSwap = null;
// The workshop's back double door (and its twin in the room behind): E to go through.
const santaDressed = () => hud.wearing("Santa's Hat") && hud.wearing("Santa's Coat");
const santaExitReady = () => santaFight?.dead && jimboFreed && santaDressed();
// Once Santa is beaten and Jimbo is out, the castle is shut for good: neither door lets the player back in.
const castleSealed = () => !!santaFight?.dead && jimboFreed;
const santaArenaLocked = () => zone === 'workroom' && santaAngry && !santaExitReady();
const atRoomExit = () => !castleSwap && zone === 'workroom' && (castle.back.atRoomDoor(camera.position) || castle.back.nearYardDoor(camera.position));
const atLockedFactoryExit = () => !castleSwap && zone === 'workroom' && santaFight?.dead && castle.back.atRoomDoor(camera.position);
const backDoorNear = () => !castleSwap && !santaArenaLocked() && (zone === 'castle' ? castle.back.atFactoryDoor(camera.position) : zone === 'workroom' && !santaFight?.dead && castle.back.atRoomDoor(camera.position));
const yardDoorNear = () => !castleSwap && !santaArenaLocked() && (zone === 'workroom'
  ? (!santaFight?.dead || santaExitReady()) && castle.back.nearYardDoor(camera.position)
  : zone === 'surface' && !castleSealed() && castle.nearBackyardDoor(camera.position));
// The player's hand during the rescue: reach out to the knot, work it loose with the fingers, pull the rope off
// and toss it aside, then up to his mouth, pinch the tape's corner and peel it off sideways.
// The timing matches castle.back.animateJimbo (santaroom.js).
const ss = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
function rescueHand(k, time) {
  const KNOT = [-0.16, 0.02, -0.2, 0.55, 0.15], MOUTH = [-0.12, 0.13, -0.22, 0.35, 0.25];
  const p = [0, 0, 0, 0, 0];
  const to = (target, w) => { for (let i = 0; i < 5; i++) p[i] += (target[i] - p[i]) * w; };
  to(KNOT, ss(0, 0.13, k)); // reach out
  let fist = 0.25 + 0.35 * ss(0.08, 0.14, k);
  if (k > 0.13 && k < 0.36) { // picking at the knot
    const w = Math.sin(time * 15);
    p[0] += Math.sin(time * 9) * 0.012; p[1] += w * 0.01; p[4] += w * 0.12;
    fist = 0.6 + 0.25 * Math.max(0, w);
  }
  if (k >= 0.36) fist = 0.85; // grip the loose rope
  p[1] += 0.07 * ss(0.36, 0.46, k); p[2] += 0.05 * ss(0.36, 0.46, k); // pull it up and off
  p[0] += 0.14 * ss(0.44, 0.5, k) * (1 - ss(0.5, 0.58, k)); // toss it aside
  if (k > 0.48) fist = 0.15 + 0.15 * ss(0.48, 0.6, k);
  to(MOUTH, ss(0.5, 0.6, k)); // up to the tape
  if (k > 0.58) fist = 0.45 + 0.4 * ss(0.58, 0.63, k); // pinch the corner
  const peel = ss(0.63, 0.9, k);
  p[0] += 0.2 * peel; p[1] += 0.05 * peel; p[2] += 0.04 * peel; p[4] -= 0.5 * peel; // peel it off sideways
  if (k > 0.9) fist = 0.85 * (1 - ss(0.9, 0.95, k)); // flick it away
  for (let i = 0; i < 5; i++) p[i] *= 1 - ss(0.92, 1, k); // and back to rest
  hand.setReach(...p); hand.setFist(fist);
}
const jimboNear = () => zone === 'workroom' && santaFight?.dead && !jimboFreed && (santaFight.defeatT ?? 0) >= SINK_END && castle.back.jimboNear(camera.position, lookRay);
const caveDoorNear = () => zone === 'below' ? underground.doorNear(camera.position) : null;
// An open fridge only closes when its door is looked at, so reaching for the carrots inside doesn't shut it.
const fridgeDoorRay = new THREE.Raycaster();
const caveFridgeNear = () => {
  const f = zone === 'below' ? underground.fridgeNear(camera.position) : null;
  if (!f || !f.open) return f;
  fridgeDoorRay.set(camera.position, camera.getWorldDirection(fridgeDoorRay.ray.direction)); fridgeDoorRay.far = 2.6;
  return fridgeDoorRay.intersectObject(f.hinge, true).length ? f : null;
};
function freeSeatNear() {
  if (zone === 'surface') return firepit.seatNear(camera.position); // the rocks round the campfire
  if (cutscene.done || cutscene.active) return null; // nowhere to sit once the bulb has fallen
  const s = zone === 'below' && underground.seatNear(camera.position);
  return s && !townFolk.occupied(s.seat) ? s : null;
}
// There is no ladder in the shaft at first: after the fire it has to be built from the snowmen's stick arms.
const LADDER_NEED = underground.ladderStages;
yardDoor.snap(false); // always shut; E walks you through it
bedroomDoor.snap(savedGame?.bedroomDoorOpen === true);
bakery.snapDoor(false); // the storage room door is always shut when the game starts
gingerHouse.snapDoor(savedGame?.gingerDoorOpen === true);
const gingerDoorNear = () => zone === 'surface' && gingerHouse.nearDoor(camera.position);
const holdingWorkshopKey = () => workshopKey.has && hud.slot === WORKSHOP_KEY_SLOT;
const treeGateNear = () => zone === 'surface' && !christmasTree.gate.open && christmasTree.nearGate(camera.position);
const workshopDoorNear = () => !castleSwap && zone === 'surface' && !workshopKey.unlocked && castle.nearExteriorDoor(camera.position);
const bakeryDoorNear = () => zone === 'surface' && bakery.nearDoor(camera.position);
const mallowLook = () => (zone === 'surface' ? bakeryWorkers.mallowAt(lookRay) : -1);
const rudolphNear = () => false; // the reindeer can't be talked to
// Flying Santa's sled: E beside it once the team is back (after the whistle), E again on the ground to climb out.
let riding = false;
const sledSeat = new THREE.Vector3();
const sledHint = document.createElement('div');
sledHint.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);padding:10px 18px;border-radius:12px;background:rgba(40,8,8,.82);border:2px solid #e8bd69;color:white;font:bold 18px Georgia,serif;text-align:center;line-height:1.5;text-shadow:0 2px 2px #000;z-index:7;display:none;pointer-events:none';
sledHint.innerHTML = 'W / S &nbsp;forward / back &nbsp;·&nbsp; A / D &nbsp;turn<br>Space &nbsp;up &nbsp;·&nbsp; Shift &nbsp;down &nbsp;·&nbsp; E &nbsp;boost';
document.body.append(sledHint);
const sledNear = () => !riding && (santaFight?.dead || santa.mode === 'left') && zone === 'surface' && !sitting && santa.canBoard(camera.position, jimboJourney.whistled);
// Out through the broken glass, the sled flies round the living room (globe units: 1000 to a metre, the globe's floor at 0).
const LIVING = { x0: -2195, x1: 2195, z0: -375, z1: 4015, y0: -1270, y1: 1620 };
const MANTEL = { x0: -1150, x1: 1150, z0: -400, z1: 120, top: -30 };
let sledOut = false; const sledNose = new THREE.Vector3(); // the sled is outside the globe
// In the sleigh the screen is kept simple: no hotbar, health bar or map. Out of the globe the player melts.
const sledStyle = document.createElement('style');
sledStyle.textContent = 'body.sled-simple .hud, body.sled-simple .hud-inventory, body.sled-simple .ammo-count, body.sled-simple canvas.minimap-canvas { display: none !important; } body.sled-simple.sled-melt .hud.hud-health { display: block !important; bottom: 40px; }'
  + ' @keyframes meltPulse { 0%,100% { transform: translateX(-50%) scale(1); } 50% { transform: translateX(-50%) scale(1.07); } }';
document.head.append(sledStyle);
const meltBanner = document.createElement('div');
meltBanner.textContent = 'Quick, plant his carrot before you melt!';
meltBanner.style.cssText = 'position:fixed;left:50%;top:104px;transform:translateX(-50%);padding:10px 26px;border-radius:14px;background:rgba(20,60,110,.82);border:2px solid #bfe6ff;color:#eaf7ff;font:bold 30px Georgia,serif;text-shadow:0 2px 3px #000;z-index:7;display:none;pointer-events:none;animation:meltPulse 1.2s ease-in-out infinite';
document.body.append(meltBanner);
const MELT_TIME = 50; // seconds from full health to a puddle, out in the living room
const globeDist = (p, up = 0) => Math.hypot(p.x, p.y + up - ROOM.centerY, p.z);
// The glass shell: solid both ways except where it's broken open.
function sledGlass(p, r, up) {
  if (p.y + up < 0 && !sledOut) { p.y = Math.max(p.y, -up); }
  const d = globeDist(p, up);
  if (Math.abs(d - ROOM.radius) > r || globeCrack.inHole(p, r * 0.6)) return;
  const want = sledOut ? ROOM.radius + r : ROOM.radius - r, k = want / Math.max(d, 0.001);
  p.x *= k; p.z *= k; p.y = ROOM.centerY + (p.y + up - ROOM.centerY) * k - up;
}
function sledMantel(p, r) {
  if (p.y > MANTEL.top || p.x < MANTEL.x0 - r || p.x > MANTEL.x1 + r || p.z > MANTEL.z1 + r) return;
  const ex = Math.min(p.x - (MANTEL.x0 - r), MANTEL.x1 + r - p.x), ez = MANTEL.z1 + r - p.z, ey = MANTEL.top - p.y;
  if (ey <= ex && ey <= ez) p.y = MANTEL.top;
  else if (ex < ez) p.x = p.x - MANTEL.x0 < MANTEL.x1 - p.x ? MANTEL.x0 - r : MANTEL.x1 + r;
  else p.z = MANTEL.z1 + r;
}
// The living room's furniture is solid: the sled lands on top of things and is pushed out of their sides.
let sledY = 0, sledBurned = false;
const SLED_H = 3;
function sledFurniture(p, r, feet) {
  for (const b of outside.solids) {
    if (feet > b.y1 - 0.5 || feet + SLED_H < b.y0) continue;
    if (p.x < b.x0 - r || p.x > b.x1 + r || p.z < b.z0 - r || p.z > b.z1 + r) continue;
    const l = p.x - (b.x0 - r), rr = b.x1 + r - p.x, n = p.z - (b.z0 - r), f = b.z1 + r - p.z, m = Math.min(l, rr, n, f);
    if (m === l) p.x = b.x0 - r; else if (m === rr) p.x = b.x1 + r; else if (m === n) p.z = b.z0 - r; else p.z = b.z1 + r;
  }
  const z = outside.fireZone;
  if (p.x > z.x0 - r && p.x < z.x1 + r && p.z > z.z0 - r && p.z < z.z1 + r && feet < z.y1 && feet + SLED_H > z.y0) sledBurned = true;
}
// The Christmas tree's branches: solid cones, but brushing a skirt's lower edge just dips the sled underneath it.
const SKIRT = 60;
function sledBranches(p, r, feet) {
  for (const c of outside.treeCones) {
    if (feet < c.y0 + SKIRT || feet > c.y1) continue;
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) || 1e-3, want = c.r * (c.y1 - feet) / (c.y1 - c.y0) + r;
    if (d < want) { p.x = c.x + dx / d * want; p.z = c.z + dz / d * want; }
  }
}
function sledUnderBranches(p) {
  for (const c of outside.treeCones) {
    const over = p.y + SLED_H - c.y0;
    if (over > 0 && p.y < c.y0 + SKIRT && Math.hypot(p.x - c.x, p.z - c.z) < c.r) p.y -= Math.min(over, 4);
  }
}
const sledBound = (p) => {
  sledY = p.y;
  sledOut = globeDist(p, 1) > ROOM.radius + 0.5 || (sledOut && p.y < -1);
  if (sledOut) {
    p.x = Math.min(LIVING.x1, Math.max(LIVING.x0, p.x)); p.z = Math.min(LIVING.z1, Math.max(LIVING.z0, p.z));
    p.y = Math.min(LIVING.y1, p.y);
    if (p.y < 0 && Math.hypot(p.x, p.z) < 150) { const d = Math.hypot(p.x, p.z) || 1; p.x *= 150 / d; p.z *= 150 / d; } // the globe's wooden base
    sledMantel(p, 2); sledUnderBranches(p);
  }
  sledGlass(p, 2, 1);
};
// Under the sled out in the living room: the mantel shelf, the globe's base or the floor.
const sledFloor = (x, z) => {
  if (!sledOut) return null;
  if (Math.hypot(x, z) < 150) return 0;
  let top = -Infinity; // the top of any furniture right under the sled
  for (const b of outside.solids) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 <= sledY + 1 && b.y1 > top) top = b.y1;
  if (x > MANTEL.x0 && x < MANTEL.x1 && z < MANTEL.z1) return Math.max(top, MANTEL.top);
  const pd = Math.hypot(x - POT.x, z - POT.z); // the Christmas tree's pot: soil inside, its rim round the edge
  if (pd < POT.r) return POT.y;
  if (pd < POT.rimR) return POT.rimTop;
  return Math.max(top, LIVING.y0);
};
// The pot's sides (below the rim) and the tree trunk standing in the soil.
function sledPot(p, r, feet) {
  const dx = p.x - POT.x, dz = p.z - POT.z, d = Math.hypot(dx, dz) || 1e-3;
  if (d < POT.trunkR + r && feet < POT.y + 400) { p.x = POT.x + dx / d * (POT.trunkR + r); p.z = POT.z + dz / d * (POT.trunkR + r); return; }
  if (feet >= POT.rimTop - 1) return;
  if (d < (POT.r + POT.rimR) / 2 && feet >= POT.y - 1) { if (d > POT.r - r) { p.x = POT.x + dx / d * (POT.r - r); p.z = POT.z + dz / d * (POT.r - r); } }
  else if (d < POT.rimR + r) { p.x = POT.x + dx / d * (POT.rimR + r); p.z = POT.z + dz / d * (POT.rimR + r); }
}
// What the flying sled bumps into: buildings and the castle up to their tops (flying over them is fine).
function sledSolid(p, r, feet) {
  if (sledOut) { p.y = feet; sledGlass(p, r, 1); sledMantel(p, r); sledPot(p, r, feet); sledBranches(p, r, feet); sledFurniture(p, r, feet); return; }
  castle.pushOutTall(p, r, feet);
  igloo.pushOut(p, r, feet); yetiCave.pushOut(p, r, feet); campsite.pushOut(p, r, feet);
  bakery.pushOut(p, r, feet); gingerHouse.pushOut(p, r, feet); gnomeHouse.pushOut(p, r, feet);
  snowGlobeScenery.pushOut(p, r, feet); christmasTree.pushOut(p, r, feet);
  if (feet < 6) { castleGarden.pushOut(p, r, feet); giftChest.pushOut(p, r, feet); } // low hedges and posts: fly right over them
  if (feet < 9) terrain.pushOut(p, r); // tree trunks
  if (feet < 7) surfaceVillage.pushOut(p, r);
  if (feet < FIREPIT_TOP) firepit.pushOut(p, r);
  // Every part of the sled and team stays inside the glass, right up to it (except through a hole broken in it).
  p.y = feet; sledGlass(p, r, 1);
}
// Once in, the player stays in: a short cutscene (hop in, lift off), then the controls.
const sledRider = createSledRider(scene, santa, (slot) => hud.wornName(slot));
// The ending: land on the tree pot's soil, climb out, dig, plant Jebediah's carrot and melt into the dirt.
const potPlant = createPotPlant(scene, santa, sledRider, (h) => { outside.hours = h; days.quiet(h); });
const climbOutHint = document.createElement('div');
climbOutHint.style.cssText = 'position:fixed;left:50%;bottom:120px;transform:translateX(-50%);padding:10px 22px;border-radius:12px;background:rgba(40,8,8,.82);border:2px solid #e8bd69;color:#fff;font:bold 22px Georgia,serif;text-shadow:0 2px 2px #000;display:none;pointer-events:none;z-index:8';
climbOutHint.textContent = 'Press E to climb out onto the soil';
document.body.append(climbOutHint);
const canClimbOut = () => riding && sledOut && !potPlant.active && sledRider.flying && santa.landed && onSoil(sledSeat.x, sledSeat.z, 6);
function boardSled(instant = false) {
  const feet = camera.position.clone(); feet.y -= eye;
  riding = true; santa.board(); keys.clear(); vy = 0; hvx = hvz = 0;
  sledRider.start(feet, instant);
  sledHint.style.display = instant ? 'block' : 'none';
}
if (savedGame?.riding === true && savedGame?.zone === 'surface' && santa.mode === 'left') { boardSled(true); if (savedGame?.carrotPlanted === true) potPlant.start(camera, true, savedGame?.carrotSpot); }
const cookieJoeNear = () => zone === 'surface' && bakery.nearCookieJoe(camera.position, camera.rotation.y);
const gnomeConsoleLook = () => {
  if (zone !== 'surface') return false;
  lookRay.origin.copy(camera.position);
  camera.getWorldDirection(lookRay.direction);
  return gnomeHouse.lookingAtConsole(lookRay.origin, lookRay.direction);
};
let ladderBuilt = Number.isInteger(savedGame?.ladderBuilt) ? Math.max(0, Math.min(LADDER_NEED, savedGame.ladderBuilt)) : 0;
// (Up there without the fire ever happening, through the story menu or an old save: it's whole, so they can get back.)
const ladderReady = () => ladderBuilt >= LADDER_NEED || (beenUp && !cutscene.done);
let shownBuilt = -1;
function syncLadder() {
  const n = ladderReady() ? LADDER_NEED : ladderBuilt;
  if (n !== shownBuilt) { shownBuilt = n; underground.setLadderBuilt(n); }
}
const atLadderBuild = () => zone === 'below' && cutscene.done && !ladderReady() && underground.onLadder(camera.position, camera.position.y - eye, RADIUS + 3); // shows from a few steps away
let promptAt = 0;
function updateLadderPrompt() {
  const now = performance.now();
  if (now - promptAt < 45) return; // what the player looks at is worked out about twenty times a second
  promptAt = now;
  let text = '';
  if (!sitting && atLadderBuild()) text = `Build ladder ${ladderBuilt}/${LADDER_NEED}` + (sticks.count > 0 ? ' - E to add a stick' : ' - find more sticks');
  else
  if (sitting) text = 'E / Space to stand up';
  else if (thrownLook()) text = 'E to pick up ' + thrown.label(thrownLook());
  else if ((carrotLook() || kitchenCarrotLook() >= 0)) text = 'E to take carrot';
  else if (zone === 'below' && cutscene.stickAt(lookRay.origin, lookRay.direction)) text = 'E to pick up stick';
  else if ((zone === 'below' && townFolk.bandReady && cutscene.bandLevel > 0.02 && earplugs.look(lookRay.origin, lookRay.direction))) text = 'E to put in snowplugs';
  else if (talkTarget()) text = 'E to talk to ' + talkTarget().name;
  else if (slushNear()) text = 'E to talk to Gary';
  else if (iglooBedNear() || santaBedNear()) text = 'Press E to sleep and set spawn';
  else if (bedroomDoorNear()) text = bedroomDoor.open ? 'E to close door' : 'E to open door';
  else if (caveDoorNear()) {
    const dn = caveDoorNear();
    text = dn.door.open ? 'E to close door' : dn.inside && !talk.hasMet('Mother') ? 'You should talk to Mother first' : 'E to open door';
  }
  else if (zone === 'surface' && gingerHouse.giftItemLook(lookRay)) text = gingerHouse.giftItemLook(lookRay) === 'hammer' ? 'E to pick up hammer' : 'E to pick up candy cane';
  else if (caveFridgeNear()) text = caveFridgeNear().open ? 'E to close fridge' : 'E to open fridge';
  else if (gnomeConsoleLook()) text = 'E to turn off PlayStation';
  else if (zone === 'surface' && giftChest.look(lookRay)) text = '';
  else if (zone === 'surface' && giftChest.lookItem(lookRay)) text = 'E to pick up ' + giftChest.lootLabel;
  else if (zone === 'surface' && hud.slot === PAD_SLOT && !keyForge.done && gnomePad.lookTable(lookRay)) text = 'E to place controller';
  else if (zone === 'surface' && wrapping.complete && hud.slot === PAPER_SLOT && castleGarden.lookSlot(lookRay, 'paper')) text = 'E to place wrapping paper';
  else if (zone === 'surface' && goldenGumdrop.has && hud.selectedName === 'Golden Gumdrop' && castleGarden.lookSlot(lookRay, 'gumdrop')) text = 'E to place golden gumdrop';
  else if (zone === 'surface' && bakeryWorkers.hasBig && hud.selectedName === 'Big Marshmallow' && castleGarden.lookSlot(lookRay, 'mallow')) text = 'E to place big marshmallow';
  else if (zone === 'surface' && yetiTooth.has && hud.slot === TOOTH_SLOT && castleGarden.lookSlot(lookRay, 'tooth')) text = "E to place the Yeti's tooth";
  else if (zone === 'surface' && keyForge.lookKey(lookRay)) text = 'E to pick up key';
  else if (zone === 'surface' && castleGarden.lookTablet(lookRay)) text = 'E to read';
  else if (zone === 'surface' && castleGarden.requirementAt(lookRay)) text = 'Needed: ' + castleGarden.requirementAt(lookRay);
  else if (zone === 'surface' && gingerHouse.presentLook(lookRay)) text = ''; // the present shows its own prompt
  else if (zone === 'surface' && hammer.has && hud.slot === HAMMER_SLOT && gingerHouse.caseLook(lookRay)) text = 'Left click to smash the glass';
  else if (zone === 'surface' && gingerHouse.gumdropLook(lookRay)) text = 'E to pick up golden gumdrop';
  else if (mallowLook() >= 0) text = 'E to pick up marshmallow';
  else if (cookieJoeNear()) text = 'E to talk to Cookie Joe';
  else if (rudolphNear()) text = 'E to talk to Rudolph';
  else if (riding) text = '';
  else if (sledNear()) text = 'E to get in the sled';
  else if (jimboNear()) text = 'E to untie Cookie Jimbo and remove the tape';
  else if (jimboJourney.needsWhistle && zone === 'surface') text = 'Press E to whistle';
  else if (freeSeatNear()) text = 'E to sit';
  else if (atLockedFactoryExit()) text = 'This door is locked - use the back door';
  else if (atRoomExit() && santaFight?.dead && !jimboFreed) text = 'Free Cookie Jimbo first';
  else if (atRoomExit() && santaFight?.dead && !santaDressed()) text = "Wear Santa's Hat and Coat to leave";
  else if (backDoorNear()) text = 'E to open door';
  else if (treeGateNear()) text = holdingWorkshopKey() ? 'E to unlock' : 'Needs Workshop Key';
  else if (workshopDoorNear()) text = holdingWorkshopKey() ? 'E to unlock' : 'Needs Workshop Key';
  else if (yardDoorNear()) text = zone === 'workroom' ? 'E to leave with Cookie Jimbo' : 'E to enter';
  else if (bakeryDoorNear()) text = bakery.doorOpen ? 'E to close door' : 'E to open door';
  else if (gingerDoorNear()) text = gingerHouse.doorOpen ? 'E to close door' : 'E to open door';
  else if (yetiToothNear()) text = !yetiString.has ? `Needs String (${yetiString.count}/${STRING_GOAL})` : hud.selectedName === LONG_STRING ? "E to loop string around the Yeti's tooth" : 'Hold the Long String to pull the tooth';
  if (yetiPull.tied) text = yetiPull.ready ? 'Click to pull' : 'Crouch and sneak away from the bed';
  ladderPrompt.style.display = text ? 'block' : 'none';
  if (text) ladderPrompt.textContent = text;
  // The ladder-building prompt gets a bigger, rounder, friendlier look.
  const build = text.startsWith('Build ladder');
  ladderPrompt.style.font = build ? 'bold 26px "Trebuchet MS", sans-serif' : 'bold 16px sans-serif';
  ladderPrompt.style.letterSpacing = build ? '0.5px' : '';
}
const santaBedNear = () => !castleSwap && zone === 'workroom' && santaBed.near(camera.position);
const bedroomDoorNear = () => !castleSwap && zone === 'workroom' && nearBedroomDoor(camera.position);
const iglooBedNear = () => zone === 'surface' && igloo.nearBed(camera.position);
const slushNear = () => zone === 'surface' && igloo.nearSlush(camera.position);
function talkTarget() {
  if (zone !== 'below' || townFolk.settling) return null; // nobody chats until the whole crowd is in their seats
  const jebOk = (f) => f.name === 'Jebediah' && cutscene.jebAlive; // he survived the fire
  const f = townFolk.facing(camera.position, camera.rotation.y, 1.8, jebOk);
  return f && f.name && (!f.cut || jebOk(f)) && !townFolk.onStage(f) ? f : null; // the band can't be chatted to mid-show
}
// Q throws one of whatever is selected (hold it to keep throwing).
document.addEventListener('keydown', (e) => {
  if (e.code === 'KeyQ' && inPlay() && !e.ctrlKey) throwItem(hud.selectedId, false);
});
document.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (tabletOpen) { if (e.code === 'KeyE' || e.code === 'Escape') closeTablet(); return; }
  if (e.code === 'KeyF' && (hud.inventoryOpen || !(riding && potPlant.active)) && !yetiPull.pulling && !yetiWrap.open && yetiToothCutscene <= 0 && !deathScreen.shown && !talk.open && !pauseMenu.open && !wake.active && !cutscene.active) {
    dismissInventoryHint(); hideCombineHint();
    const open = hud.toggleInventory(); keys.clear();
    if (!open) { try { renderer.domElement.requestPointerLock()?.catch?.(() => {}); } catch {} }
    return;
  }
  // Asleep in bed: E always wakes you, even if the pause menu popped up behind the closed eyes.
  if (wake.asleep && e.code === 'KeyE' && pauseMenu.open && !pauseMenu.title && !deathScreen.shown) { pauseMenu.resume(); wake.wake(); return; }
  if (yetiPull.pulling || yetiWrap.open || yetiToothCutscene > 0 || keyForge.active) return;
  if (garyWalk || hud.inventoryOpen || deathScreen.shown || talk.open || pauseMenu.open) return;
  if (wake.active) { if (e.code === 'KeyE') wake.wake(); return; }
  if (dinnerHome) return;
  if (cutscene.active) { if (e.code === 'KeyE' || e.code === 'Space') cutscene.advance(); return; }
  if (riding && e.code === 'KeyE' && potPlant.canPlant) { potPlant.plant(); return; }
  if (riding && e.code === 'KeyE' && canClimbOut()) { climbOutHint.style.display = 'none'; sledHint.style.display = 'none'; potPlant.start(camera); return; }
  if (riding) return; // no getting out once you're in (except onto the pot's soil, above)
  if (sitting && (e.code === 'KeyE' || e.code === 'Space')) { standUp(); return; }
  if (e.code !== 'KeyE' || climbing) return;
  if (jimboJourney.needsWhistle && zone === 'surface') { if (jimboJourney.whistle()) santa.whistleReindeer(); return; }
  if (sledNear()) { boardSled(); return; }
  if (jimboNear()) { jimboRescueT = 0.001; keys.clear(); hvx = hvz = vy = 0; return; }
  if (zone === 'surface' && castleGarden.lookTablet(lookRay)) { showTablet(); return; }
  { const it = thrownLook(); if (it) { if (!roomFor(it.id, it.n)) return; thrown.pick(it); return; } }
  { const ci = kitchenCarrotLook(); if (ci >= 0) { if (!roomFor('s0')) return; if (castle.back.kitchenCarrots.take(ci)) { kitchenCarrotsState = castle.back.kitchenCarrots.taken(); carrots.add(); playCarrotPickup(); } return; } }
  if (gnomeConsoleLook()) { gnomeHouse.turnOffConsole(); return; }
  if (zone === 'surface' && keyForge.lookKey(lookRay)) { if (!roomFor('s4')) return; if (keyForge.take()) { thrown.forget('s4'); workshopKey.setHas(true); playCarrotPickup(); } return; }
  if (zone === 'surface' && gnomePad.lookPickup(lookRay)) { if (!roomFor('s7')) return; if (gnomePad.take()) playCarrotPickup(); return; }
  if (zone === 'surface' && giftChest.look(lookRay)) { giftChest.open(); return; }
  if (zone === 'surface' && giftChest.lookItem(lookRay)) {
    for (let left = giftChest.more + 1; left > 0; left--) { // everything in it at once, as far as there is room
      if (!roomFor(giftChest.lootId)) return;
      const id = giftChest.take();
      if (!id) return;
      thrownItems[id].give(weapons.packOf(id));
      playCarrotPickup();
    }
    return;
  }
  if (zone === 'surface' && hud.slot === PAD_SLOT && !keyForge.done && gnomePad.lookTable(lookRay)) { if (gnomePad.place()) playStickPickup(); return; }
  if (zone === 'surface' && wrapping.complete && hud.slot === PAPER_SLOT && castleGarden.lookSlot(lookRay, 'paper')) { if (castleGarden.place('paper') && wrapping.place()) playStickPickup(); return; }
  if (zone === 'surface' && goldenGumdrop.has && hud.selectedName === 'Golden Gumdrop' && castleGarden.lookSlot(lookRay, 'gumdrop')) { if (castleGarden.place('gumdrop') && goldenGumdrop.place()) playStickPickup(); return; }
  if (zone === 'surface' && bakeryWorkers.hasBig && hud.selectedName === 'Big Marshmallow' && castleGarden.lookSlot(lookRay, 'mallow')) { if (castleGarden.place('mallow')) { bakeryWorkers.setBig(false); playStickPickup(); } return; }
  if (zone === 'surface' && yetiTooth.has && hud.slot === TOOTH_SLOT && castleGarden.lookSlot(lookRay, 'tooth')) { if (castleGarden.place('tooth')) { yetiTooth.setHas(false); playStickPickup(); } return; }
  if (zone === 'surface' && gingerHouse.presentLook(lookRay)) { gingerHouse.openPresent(lookRay); return; }
  if (zone === 'surface' && gingerHouse.giftItemLook(lookRay)) {
    if (!roomFor(gingerHouse.giftItemLook(lookRay) === 'hammer' ? 's8' : 'b:Candy Cane')) return; const item = gingerHouse.takeGiftItem(lookRay);
    if (item === 'hammer') { hammer.take(); playStickPickup(); } else if (item === 'candyCane') { giftLoot.addCandyCane(); playCarrotPickup(); }
    return;
  }
  if (zone === 'surface' && gingerHouse.gumdropLook(lookRay)) { if (!roomFor('b:Golden Gumdrop')) return; if (gingerHouse.takeGumdrop()) { goldenGumdrop.take(); playCarrotPickup(); } return; }
  { const mi = mallowLook(); if (mi >= 0) { if (!roomFor('b:Marshmallow')) return; if (bakeryWorkers.take(mi)) { playCarrotPickup(); if (bakeryWorkers.unlock()) showObjective('Collect the 6 marshmallows'); if (bakeryWorkers.count === 6) showObjectiveDone('Collect the 6 marshmallows'); } return; } }
  if (cookieJoeNear()) { bakeryWorkers.foundJoe(); bakery.faceCookieJoe(camera.position); talk.chat('Cookie Joe'); return; }
  if (rudolphNear()) { rudolphChat = true; talk.chat('Rudolph'); return; }
  if (treeGateNear()) { if (holdingWorkshopKey() && christmasTree.gate.unlock()) playDoor(true, false, 0.2); return; }
  if (workshopDoorNear()) { if (hud.slot === WORKSHOP_KEY_SLOT && workshopKey.unlock()) { playDoor(true, false, 0.2); beginCastleSwap('castle'); } return; }
  if (yardDoorNear()) { beginCastleSwap(zone === 'workroom' ? 'surface' : 'workroom'); return; }
  if (bakeryDoorNear()) { bakery.toggleDoor(); playDoor(bakery.doorOpen); return; }
  if (gingerDoorNear()) { gingerHouse.toggleDoor(); playDoor(gingerHouse.doorOpen); return; }
  if (yetiToothNear()) { if (yetiString.has && hud.selectedName === LONG_STRING) yetiWrap.start(); return; }
  if (backDoorNear()) { beginCastleSwap(zone === 'castle' ? 'workroom' : 'castle'); return; }
  const dn = caveDoorNear();
  if (dn && !carrotLook() && !talkTarget()) {
    if (dn.door.open || !dn.inside || talk.hasMet('Mother')) { underground.setDoor(dn.door, !dn.door.open, true); playDoor(dn.door.open, false, 0.22); keepInside(); }
    return;
  }
  const ct = carrotLook();
  if (ct?.nose) { if (!roomFor('s1')) return; noseTaken = true; jebNose.visible = false; carrots.addJeb(); return; }
  if (ct) { if (!roomFor('s0')) return; underground.takeCarrot(ct); carrots.add(); playCarrotPickup(); return; }
  if (atLadderBuild()) {
    if (sticks.take()) { ladderBuilt++; syncLadder(); playStickPickup(); }
    return;
  }
  const stick = zone === 'below' && cutscene.stickAt(lookRay.origin, lookRay.direction);
  if (stick) { if (!roomFor('s2')) return; cutscene.takeStick(stick); sticks.add(); playStickPickup(); return; }
  if ((zone === 'below' && townFolk.bandReady && cutscene.bandLevel > 0.02 && earplugs.look(lookRay.origin, lookRay.direction))) { earplugs.putIn(); return; }
  const fr = caveFridgeNear();
  if (fr) { fr.open = !fr.open; playDoor(fr.open, false, 0.15); return; }
  if (slushNear()) { igloo.faceSlush(camera.position); greetGary(); return; }
  if (santaBedNear()) { vy = 0; hvx = hvz = 0; ladderPrompt.style.display = 'none'; wake.lieDown('santa'); return; }
  if (bedroomDoorNear()) { bedroomDoor.toggle(); playDoor(bedroomDoor.open); keepInside(); return; }
  if (iglooBedNear()) { vy = 0; hvx = hvz = 0; ladderPrompt.style.display = 'none'; wake.lieDown(); return; } // from now on dying wakes you here
  const npc = talkTarget();
  if (npc && npc.name === 'Jebediah' && townFolk.gathered) jebAsked = true;
  if (npc) { if (!npc.cut) townFolk.faceToward(npc, camera.position); talk.chat(npc.name, npc.cut ? 'after' : npc.name === 'Shopkeeper Guy' && !townFolk.gathered && tasks.has('cone') ? 'cone' : townFolk.gathered); return; }
  const s = freeSeatNear();
  if (!s) return;
  sitting = { seat: s.seat, stand: s.stand };
  vy = 0;
  startSitAnim(s.seat.clone().setY(s.seat.y + SIT_EYE), s.yaw, false);
});
keepInside();

// Developer mode (P): everything else pauses and the player flies freely, like creative mode.
document.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && talk.open) talk.close();
});
host.onSave = () => ({
  potionsGiven: POTIONS_ASKED,
  weaponsGiven: WEAPONS_ASKED,
  coinsGiven: COINS_ASKED,
  gearGiven: GEAR_ASKED,
  supplied,
  bigPotGiven: true,
  climbing,
  riding,
  sitting: sitting && { seat: sitting.seat.toArray(), stand: sitting.stand.toArray() },
  menuOpen: pauseMenu.open,
  titleOpen: pauseMenu.title,
  beaten,
  inventoryOpen: hud.inventoryOpen,
  inventoryHintDone, combineHintDone,
  position: (dinnerHome?.p ?? deathCinematic.stood?.p ?? camera.position).toArray(),
  eye: dinnerHome ? EYE : eye,
  pitch: dinnerHome?.pitch ?? deathCinematic.stood?.pitch ?? camera.rotation.x,
  yaw: dinnerHome?.yaw ?? deathCinematic.stood?.yaw ?? camera.rotation.y,
  dinnerT, santaAngry, santaFight, santaLeft, lifeSanta, santaDefeatMorning, jimboFreed,
  ...jimboJourney.save(),
  plantTold,
  elvesCalm: (zone === 'castle' || zone === 'workroom') && castle.insideBuilt && castle.elves.passive,
  zone,
  vy,
  hvx,
  hvz,
  staminaExhausted,
  ...hud.save(),
  ...weapons.save(),
  monsters: monsters.save(),
  drawnEnemies: enemies.save(),
  yetiRoutine: 1,
  yetiAngry: enemies.yetiAngry,
  yetiFury: enemies.yetiFury,
  dead: deathScreen.shown || deathCinematic.active,
  ...music.save(),
  ...soundtrack.save(), joeSong, diedLast, musicQuiet: Math.max(0, Math.round((quietUntil - performance.now()) / 100) / 10),
  ...wake.save(),
  dialogue: talk.save(),
  fridgesOpen: underground.fridgesOpen(),
  doorsOpen: underground.doorsOpen(),
  carrotsTaken: underground.carrotsTaken(),
  kitchenCarrotsTaken: saveKitchenCarrots(),
  jebAsked,
  noseTaken,
  ...earplugs.save(),
  ...cutscene.save(),
  ...carrots.save(),
  carrotPlanted: potPlant.done,
  carrotSpot: potPlant.active ? potPlant.spot : undefined,
  ...sticks.save(),
  ...wrapping.save(),
  ...coins.save(),
  ...groundCandy.save(),
  ...castleGarden.save(),
  ...goldenGumdrop.save(),
  ...gnomePad.save(),
  ...keyForge.save(),
  ...giftChest.save(),
  ...hammer.save(),
  ...giftLoot.save(),
  ...saveLootSeen(),
  ...bakeryWorkers.save(),
  ...penguins.save(),
  ...candyZombies.save(),
  ...rabbits.save(),
  ...nightAnimals.save(),
  ...elfTown.save(),
  ...gnomeCrowd.save(),
  ...birds.save(),
  ...yetiTooth.save(),
  ...yetiString.save(),
  ...fannyPack.save(),
  yetiTied: yetiPull.tied,
  ...workshopKey.save(),
  ...thrown.save(),
  ...clothes.save(),
  clothesPlaced: true, ladderRestart: START,
  hasSword, hadSword: hadSword ||= hasSword, hadKey: hadKey ||= workshopKey.has,
  treeGateOpen: christmasTree.gate.open,
  elfStareSeen,
  ...tasks.save(),
  ladderBuilt,
  yardDoorOpen: yardDoor.open, bedroomDoorOpen: bedroomDoor.open,
  bakeryDoorOpen: bakery.doorOpen, storeDoorShut: 1,
  gingerDoorOpen: gingerHouse.doorOpen,
  gnomeConsoleOff: gnomeHouse.consoleOff(),
  ...gnomeHouse.saveState(),
  ...gingerHouse.save(),
  objective: activeObjectives(),
  jimboQuest,
  mapOpen: mapScreen.open,
  townFolk: townFolk.save(),
  bandGathered: townFolk.gathered,
  santa: santa.save(),
  globeCrack: globeCrack.save(),
  clockHours: outside.hours, beenUp, gary,
  daySet: DAY_SET,
  ...days.save(),
});

// Look around with the mouse.
const canvas = renderer.domElement;
// In normal play (no menu or screen open) the game wants the mouse captured.
const inPlay = () => !tabletOpen && !deathCinematic?.active && !deathScreen.shown && !music.open && !talk.open && !pauseMenu.open && !yetiWrap.open && yetiToothCutscene <= 0 && !hud.inventoryOpen;
// Cutscenes take control away from the player, so no attack already in flight (or
// actor still updating inside a scene) may hurt them until control is returned.
function playerInCutscene() {
  return wake.active || cutscene.active || keyForge.active || joeCallCutscene > 0 ||
    !!dinnerHome || jimboRescueT > 0 || jimboJourney.cutsceneActive || elfStaring() || gnomeHouse.cutsceneActive() || !!garyWalk ||
    !!castleSwap || ladderClimb.active || yetiWrap.open || yetiPull.pulling ||
    yetiToothCutscene > 0;
}
// The scenes the song keeps quiet for: not the short moves between places (doors, ladders), nor wrapping up the yeti.
const inScene = () => wake.active || cutscene.active || keyForge.active || joeCallCutscene > 0 || !!dinnerHome || jimboRescueT > 0 ||
  jimboJourney.cutsceneActive || elfStaring() || gnomeHouse.cutsceneActive() || !!garyWalk || yetiToothCutscene > 0 ||
  deathCinematic.active; // the ending and its credits keep their song
const grabMouse = () => { try { canvas.requestPointerLock()?.catch?.(() => {}); } catch {} };
if (inPlay()) grabMouse();
// Right after Escape the browser refuses the mouse for a moment, so keep quietly retrying while playing.
document.addEventListener('pointerlockerror', () => {});
setInterval(() => {
  if (!document.pointerLockElement && inPlay() && document.hasFocus()) grabMouse();
}, 250);
canvas.addEventListener('click', () => { if (!document.pointerLockElement && inPlay()) grabMouse(); });
// Escape can't grab the mouse back (browser rule), so after Escape-Escape the next key or click does it.
document.addEventListener('keydown', (e) => { if (e.code !== 'Escape' && !document.pointerLockElement && inPlay()) grabMouse(); });
document.addEventListener('mousedown', () => { if (!document.pointerLockElement && inPlay()) grabMouse(); });
document.addEventListener('pointerlockchange', () => { canvas.style.cursor = ''; });
document.addEventListener('mousemove', (e) => {
  // Menus and conversations own the cursor even if an earlier pointer-lock
  // request finishes after they have opened.
  if (!inPlay()) return;
  // Until the mouse is captured again, looking around still works with the cursor hidden.
  if (!document.pointerLockElement) canvas.style.cursor = 'none';
  if (riding && potPlant.active) return; // the ending has its own camera: even a nudge shows, as the room outside is drawn from it first
  if (wake.active || cutscene.active || keyForge.active || joeCallCutscene > 0 || dinnerHome || yetiToothCutscene > 0 || yetiWrap.open) return;
  camera.rotation.y -= e.movementX * (scope.hidden ? 0.002 : 0.00045);
  camera.rotation.x = THREE.MathUtils.clamp(camera.rotation.x - e.movementY * (scope.hidden ? 0.002 : 0.00045), -1.55, 1.55);
});

const scope = document.createElement('div');
scope.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4;background:radial-gradient(circle,transparent 40vmin,#05090f 40.5vmin),linear-gradient(#111,#111) center/1px 100% no-repeat,linear-gradient(#111,#111) center/100% 1px no-repeat';
scope.hidden = true;
document.body.append(scope);
let aimHeld = false, crossHidden = false, aimRaise = 0, aimLast = performance.now();
const AIM_TIME = 0.28; // seconds to bring the sniper up to the eye
function aim(on) {
  scope.hidden = !on;
  camera.fov = on ? 18 : 75;
  camera.updateProjectionMatrix();
}
document.addEventListener('mousedown', e => {
  if (e.button === 2 && inPlay()) aimHeld = true;
  if (e.button === 2 && document.pointerLockElement && inPlay() && !wake.active && !cutscene.active && !yetiPull.tied) hud.wearSelected();
});
document.addEventListener('mouseup', e => { if (e.button === 2) aimHeld = false; });
window.addEventListener('blur', () => { aimHeld = false; });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) aimHeld = false; });
// Scoped in while right click is held, except while the sniper is being reloaded. It never shows the normal crosshair.
function updateAim() {
  const sniper = hud.selectedName === 'Ice Sniper', raising = aimHeld && sniper && inPlay() && !(riding && potPlant.active) && !weapons.reloading() && !hand.swapping;
  // The rifle comes up to the face first; the scope view only opens once it is there.
  const now = performance.now(), step = Math.min((now - aimLast) / 1000, 0.1) / AIM_TIME;
  aimLast = now;
  aimRaise = sniper ? THREE.MathUtils.clamp(aimRaise + (raising ? step : -step), 0, 1) : 0;
  hand.setAim(aimRaise);
  const on = raising && aimRaise >= 1;
  if (on === scope.hidden) aim(on);
  if (sniper !== crossHidden) {
    crossHidden = sniper;
    for (const line of document.querySelectorAll('.hud-cross i')) line.style.visibility = sniper ? 'hidden' : '';
  }
}
function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  hand.resize(camera.aspect);
}
window.addEventListener('resize', resize);
resize();

// Walk with WASD or the arrow keys, Shift to go faster.
document.addEventListener('keydown', (e) => {
  if (hud.inventoryOpen) return;
  keys.add(e.code);
  // Jump with Space, only from the floor.
  if (e.code === 'Space' && !sitting) jumpBuffer = 0.15;
  // Stop Ctrl + movement keys from triggering browser shortcuts while crouching.
  if (e.ctrlKey && /^(Key[WASDR]|Digit\d|Space)$/.test(e.code)) e.preventDefault();
});
document.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

// The living room outside the globe first, then the inside of the globe on top.
let lastDraw = performance.now();
// Start requesting frames as soon as module setup yields to the browser. Shader compilation continues in parallel;
// waiting for it here can leave the host with no animation frames on slower machines.
let looping = false;
function startLoop() { if (looping) return; looping = true; requestAnimationFrame(frame); }
startLoop();
let shadersReady = false;
setTimeout(() => { shadersReady = true; startLoop(); }, 8000); // never wait forever
// Two separate worlds: the surface (igloo, globe, living room) and below (tunnel and snowman town).
// Only the one the player is in is drawn; the ladder climb switches between them behind a fade.
// Three still walks all descendants when matrixWorldAutoUpdate is false.
class ZoneGroup extends THREE.Group {
  updateMatrixWorld(force) {
    if (this.visible) super.updateMatrixWorld(force);
  }
}
const surfaceGroup = new ZoneGroup(), belowGroup = new ZoneGroup();
surfaceGroup.userData.place = belowGroup.userData.place = true; // left out of shader building while hidden
let zonesSorted = false, surfaceShown = true;
function sortIntoZones() {
  const tmp = new THREE.Vector3();
  for (const c of [...scene.children]) {
    if (c === surfaceGroup || c === belowGroup || c.isLight || c.userData.underground || c.userData.castleInterior || c.userData.anyZone) continue; // anyZone: shots, shown wherever they fly
    if (c.userData.life !== undefined || (zonesSorted && c.isMesh)) continue; // short-lived sparks stay where their owner removes them
    (!c.userData.surface && c.getWorldPosition(tmp).y < -3 ? belowGroup : surfaceGroup).add(c);
  }
  if (!zonesSorted) { scene.add(surfaceGroup, belowGroup); zonesSorted = true; }
}
function applyZones() {
  sortIntoZones();
  const up = zone === 'surface', down = zone === 'below', insideCastle = zone === 'castle';
  const inRoom = zone === 'workroom';
  surfaceShown = up;
  surfaceGroup.visible = up;
  belowGroup.visible = down;
  castle.showInside(insideCastle, inRoom); // builds the castle's inside the first time it's needed
  underground.showDeep(down, up, camera.position);
  yetiCave.showInterior(camera.position);
}
if ((zone === 'castle' || zone === 'workroom') && savedGame?.elvesCalm === true) castle.elves.calm();
// The ground cleared of everything lying about, and the player back at the foot of the finished ladder,
// about to climb it for the first time (so it is dawn on day one up there). freshstart.js decides what they carry.
function startAtLadder() {
  thrown.clear(); coins.clearLying(); wrapping.clearLying(); recoverLost();
  if (wake.active) wake.skip();
  wake.setBed('town');
  sitting = null; climbing = false;
  vy = 0; hvx = hvz = 0; eye = EYE;
  ladderBuilt = LADDER_NEED; syncLadder();
  days.reset(outside.hours);
  zone = 'below'; undergroundZone = true; beenUp = false; gary = 'new';
  const d = underground.ladderDir;
  camera.position.copy(underground.bottomExit); camera.position.y += EYE;
  camera.rotation.set(0, Math.atan2(-d.x, -d.z), 0);
}
if (needsFreshStart(savedGame)) startAtLadder();
// The last save was made dead: full health, on the spot where they died, with everything they dropped lying around them.
function standUpAgain() {
  hud.setHealth(hud.maxHealth); hud.setStamina(hud.staminaMax); staminaExhausted = false;
  vy = 0; hvx = hvz = 0;
  enemies.calmYeti(); nightAnimals.calm(); penguins.calm(); monsters.scatter(camera.position);
  if (santaFight && !santaFight.dead) { santaFight = null; santaAngry = false; } // he won: back to his cookie
}
if (savedGame?.dead && savedGame.riding !== true) standUpAgain();
applyZones(); // before the first shader compile, so only the world the player is in gets compiled
if (pauseMenu.title) { surfaceGroup.visible = true; belowGroup.visible = false; } // (the title screen looks at the one on the surface)
Promise.all([outside.compile(renderer), compileScene(renderer, scene, camera)])
  .catch(() => {}).finally(() => { shadersReady = true; startLoop(); });
// The places the player isn't in: built and made ready to be seen while the game loads and on the title screen.
ahead(function* () {
  yield* castle.buildAhead();
  for (const place of [castle.interior, castle.room]) if (!place.visible) yield* compileAhead(renderer, scene, camera, place);
}, true);
ahead(function* () { for (const place of [surfaceGroup, belowGroup]) if (!place.visible) yield* compileAhead(renderer, scene, camera, place); }, true);
const ladderClimb = createLadderClimb(camera, underground, (z) => { zone = z; if (z === 'surface') firstTimeUp(); applyZones(); });
// Walking into either side of the castle's front door swaps to the other world
// behind the same kind of brief blackout used by the shaft.
const castleFade = document.createElement('div');
castleFade.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:4';
document.body.append(castleFade);
// The door in front of the player swings open and they step into the doorway, then the world fades,
// switches, and on the other side the same doors close behind them.
const CASTLE_OPEN = 0.75, CASTLE_FADE = 0.32;
// Where each doorway walks the player, and how they arrive on the other side.
function swapSpec(from, to) {
  const b = new Proxy({}, { get: (_t, k) => castle.back[k] }); // castle.back is only built once it's needed
  if (from === 'workroom' && to === 'surface') return {
    walkTo: b.yardWalkTo, open() { yardDoor.open = true; },
    arrive() {
      yardDoor.snap(true); yardDoor.open = false; // it swings shut behind you
      camera.position.copy(castle.backyardSpawn);
      camera.position.y = terrain.heightAt(camera.position.x, camera.position.z) + EYE;
      camera.rotation.set(0, castle.backyardYaw, 0);
    },
  };
  if (from === 'surface' && to === 'workroom') return {
    walkTo: castle.backyardWalkTo, open() { yardDoor.open = true; },
    arrive() { yardDoor.snap(true); yardDoor.open = false; camera.position.copy(b.yardSpawn); camera.rotation.set(0, b.yardYaw, 0); },
  };
  if (to === 'workroom') return { walkTo: b.toRoomWalk, open() { b.factoryDoor.to = 1; },
    arrive() { b.roomDoor.set(1); b.roomDoor.to = 0; camera.position.copy(b.roomSpawn); camera.rotation.set(0, b.roomYaw, 0); } };
  if (from === 'workroom') return { walkTo: b.toFactoryWalk, open() { b.roomDoor.to = 1; },
    arrive() { b.roomDoor.set(0); b.roomDoor.to = 0; b.factoryDoor.set(1); b.factoryDoor.to = 0; camera.position.copy(b.backSpawn); camera.rotation.set(0, b.backYaw, 0); } };
  const side = to === 'castle' ? 'out' : 'in', other = side === 'out' ? 'in' : 'out';
  return {
    walkTo: to === 'castle' ? castle.exteriorWalkTo : castle.interiorWalkTo,
    open() { castle.openDoor(side, true); },
    arrive() {
      castle.snapDoor(side, 0); castle.snapDoor(other, 1); castle.openDoor(other, false);
      if (to === 'castle') {
        camera.position.copy(castle.interiorSpawn); camera.rotation.set(0, castle.interiorYaw, 0);
        elfStareSeen = true; castle.raiseBars(); stareYaw = castle.interiorYaw; castle.elves.stare(); // every time in: the elves stare, then charge
      }
      else { camera.position.copy(castle.exteriorSpawn); camera.position.y = terrain.heightAt(camera.position.x, camera.position.z) + EYE; camera.rotation.set(0, castle.exteriorYaw, 0); }
    },
  };
}
// The first walk into the workshop: the elves stop what they're doing and stare.
let elfStareSeen = savedGame?.elfStareSeen === true, stareYaw = 0;
const elfStaring = () => zone === 'castle' && castle.insideBuilt && castle.elves.staring;
function beginCastleSwap(to) {
  if (castleSwap) return;
  const spec = swapSpec(zone, to);
  castleSwap = { to, fromZone: zone, spec, t: 0, phase: 'open', from: camera.position.clone() };
  spec.open();
  playDoor(true);
  vy = hvx = hvz = 0;
}
const zonesReady = new Set([zone]);
function updateCastleSwap(dt) {
  if (!castleSwap) return false;
  const a = castleSwap; a.t += dt;
  if (a.phase === 'open') {
    // Wait a beat for the doors to part, then walk into the doorway.
    const k = THREE.MathUtils.smoothstep(a.t, CASTLE_OPEN * 0.3, CASTLE_OPEN + CASTLE_FADE);
    const to = a.spec.walkTo;
    camera.position.x = a.from.x + (to.x - a.from.x) * k;
    camera.position.z = a.from.z + (to.z - a.from.z) * k;
    if (a.t >= CASTLE_OPEN) { a.phase = 'fade'; }
  }
  if (a.phase === 'fade') {
    const k = THREE.MathUtils.smoothstep(a.t, CASTLE_OPEN * 0.3, CASTLE_OPEN + CASTLE_FADE);
    const to = a.spec.walkTo;
    camera.position.x = a.from.x + (to.x - a.from.x) * k;
    camera.position.z = a.from.z + (to.z - a.from.z) * k;
    castleFade.style.opacity = Math.min(1, (a.t - CASTLE_OPEN) / CASTLE_FADE);
    if (a.t >= CASTLE_OPEN + CASTLE_FADE) {
      // The first time in, the castle's inside is built now: one fully black frame first, so the pause is hidden.
      if ((a.to === 'castle' || a.to === 'workroom') && !castle.insideBuilt) {
        castleFade.style.opacity = 1;
        if (!a.blackShown) { a.blackShown = true; return true; }
        castle.buildInside();
      }
      a.phase = 'in'; a.t = 0; zone = a.to; undergroundZone = false;
      a.spec.arrive();
      applyZones();
      if (zone === 'workroom') tidyDrops = true; // what they dropped in the fight, clear of the furniture
      // The first time in, the shaders for this place are made ready while the screen is still black.
      if (!zonesReady.has(zone)) {
        zonesReady.add(zone);
        a.waiting = true;
        const done = () => { a.waiting = false; };
        setTimeout(done, 4000);
        compileScene(renderer, scene, camera).catch(() => {}).finally(done);
      }
    }
  } else if (a.phase === 'in') {
    if (a.waiting) { a.t = 0; castleFade.style.opacity = 1; return true; }
    castleFade.style.opacity = 1 - Math.min(1, a.t / CASTLE_FADE);
    if (a.t >= CASTLE_FADE) {
      castleFade.style.opacity = 0;
      if (a.fromZone === 'workroom' && a.to === 'surface' && jimboJourney.following) jimboJourney.arriveYard((out, x, z, y) => castle.yardWorldPoint(out, x, z, y));
      castleSwap = null; playDoor(false);
    }
  }
  return true;
}
// Going down the hole or up the ladder starts the climb; a teleport (menu, respawn) just switches.
// Off the ladder for the first time: the player walks up to Gary, looking at him, and he starts talking.
const GARY_WALK = 1.9;
function updateGaryWalk(dt) {
  const p = camera.position, spot = igloo.slushSpot;
  if (gary !== 'due' || zone !== 'surface' || sitting || Math.hypot(p.x - spot.x, p.z - spot.z) > 6) { garyWalk = null; return false; }
  if (!garyWalk) {
    const dx = p.x - spot.x, dz = p.z - spot.z, d = Math.hypot(dx, dz) || 1, stop = Math.min(d, 2.05);
    garyWalk = { t: 0, step: 0.3, x0: p.x, z0: p.z, x1: spot.x + dx / d * stop, z1: spot.z + dz / d * stop, yaw0: camera.rotation.y, pitch0: camera.rotation.x };
    igloo.faceSlush(p);
  }
  const a = garyWalk; a.t += dt;
  const u = Math.min(1, a.t / GARY_WALK), k = THREE.MathUtils.smoothstep(u, 0, 1), turn = THREE.MathUtils.smoothstep(u, 0, 0.6);
  p.x = a.x0 + (a.x1 - a.x0) * k; p.z = a.z0 + (a.z1 - a.z0) * k;
  p.y = terrain.heightAt(p.x, p.z) + EYE;
  const yaw = Math.atan2(p.x - spot.x, p.z - spot.z), pitch = Math.atan2(0.45 - p.y, Math.hypot(p.x - spot.x, p.z - spot.z));
  camera.rotation.y = a.yaw0 + Math.atan2(Math.sin(yaw - a.yaw0), Math.cos(yaw - a.yaw0)) * turn;
  camera.rotation.x = a.pitch0 + (pitch - a.pitch0) * turn;
  if (a.t >= a.step && u < 0.9) { a.step += 0.5; playStep(0.7); }
  if (u >= 1) { garyWalk = null; greetGary(); }
  return true;
}
function checkZone() {
  if (sitting || riding || ladderClimb.active || castleSwap) return;
  if (zone !== 'below' && !undergroundZone) beenUp = true; // brought up some other way (the story menu)
  if (beenUp && !carrots.kept) carrots.keep(); // up the ladder: Jebediah's carrot stays in the inventory for good
  if (!workshopKey.unlocked && (zone === 'castle' || zone === 'workroom' || dinnerT > 0)) workshopKey.openForGood();
  if (zone === 'surface' && workshopKey.unlocked && !castleSealed() && castle.atExteriorDoor(camera.position)) { beginCastleSwap('castle'); return; }
  if (zone === 'castle') {
    if (castle.atInteriorDoor(camera.position)) beginCastleSwap('surface');
    return;
  }
  if (zone === 'workroom') return;
  const p = camera.position, feet = p.y - eye, h = underground.hole;
  const nearHole = Math.hypot(p.x - h.x, p.z - h.z) < h.r + 0.6;
  if (zone === 'surface' && feet < -0.8) {
    if (nearHole && feet > CAVE_FLOOR + 3) { vy = 0; hvx = hvz = 0; ladderClimb.start('down'); }
    else if (undergroundZone) { zone = 'below'; applyZones(); }
    else keepInside(); // slipped under the snow: back on top of it, never into the cave
  } else if (zone === 'below') {
    if (feet > -0.3) { zone = 'surface'; firstTimeUp(); applyZones(); }
    else if (nearHole && feet > CAVE_FLOOR + 2.5 && feet < -1) { vy = 0; hvx = hvz = 0; ladderClimb.start('up'); }
  }
}
// A new version loads while the player keeps playing this one; when it takes over, the app hands it where they got to
// meanwhile. Only plain walking around is carried over; anything mid-transition keeps the version's own start.
host.onRestore = (s) => {
  quietFrom(s);
  soundtrack.restore(s); joeSong = s?.joeSong === true;
  studio.restore(s?.studio);
  pauseMenu.showVolume();
  // From before the fresh start: this version already began over, so nothing of it is carried across.
  if (needsFreshStart(s)) { if (pauseMenu.open && !s.menuOpen) pauseMenu.resume(); startAtLadder(); applyZones(); return true; }
  if (s?.riding === true && !riding && s?.zone === 'surface' && santa.mode === 'left') boardSled(true);
  if (riding && s?.carrotPlanted === true && !potPlant.active) potPlant.start(camera, true, s?.carrotSpot);
  if (Array.isArray(s?.kitchenCarrotsTaken)) {
    kitchenCarrotsState = s.kitchenCarrotsTaken;
    if (castle.insideBuilt) { castle.back.kitchenCarrots.setTaken(kitchenCarrotsState); kitchenCarrotsReady = true; }
  }
  if (s?.spawnBed) wake.setBed(s.spawnBed);
  if (typeof s?.bedroomDoorOpen === 'boolean') bedroomDoor.snap(s.bedroomDoorOpen);
  if (typeof s?.jimboQuest === "boolean") jimboQuest = s.jimboQuest;
  // Story progress in the town made while this version was loading: Jebediah asking, his nose taken, the band gathering.
  if (s?.jebAsked === true) jebAsked = true;
  if (s?.noseTaken === true && !noseTaken) { noseTaken = true; if (jebNose) jebNose.visible = false; }
  if (s?.bandGathered === true && !townFolk.gathered) townFolk.gather(true);
  restoreObjective(s?.objective);
  if (Number.isFinite(s?.clockHours) && s?.daySet === DAY_SET) outside.hours = s.clockHours;
  if (Number.isFinite(s?.globeCrack)) globeCrack.restore(Math.max(globeCrack.save(), s.globeCrack));
  if (typeof s?.beenUp === 'boolean') beenUp = s.beenUp;
  if (s) { combineHintDone = s.combineHintDone === true; if (!combineHintDone) hideCombineHint(); }
  if (s?.inventoryHintDone === true) { inventoryHintDone = true; inventoryHint.style.display = 'none'; }
  if (['new', 'due', 'met'].includes(s?.gary)) gary = s.gary;
  if (beenUp && gary === 'new') gary = 'met';
  days.restore(s, outside.hours);
  if (s?.gnomeConsoleOff) gnomeHouse.restoreConsoleOff(s);
  gnomePad.restore(s);
  wrapping.restore(s);
  castleGarden.restore(s);
  if (typeof s?.gardenTabletRead === 'boolean') talk.unlockKeyParts(s.gardenTabletRead);
  keyForge.restore(s);
  coins.restore(s);
  groundCandy.restore(s);
  restoreLootSeen(s);
  giftChest.restore(s); // anything taken out of them meanwhile comes with the inventory below
  bakeryWorkers.restore(s);
  weapons.restore(s);
  thrown.restore(s); tidyDrops = true;
  yetiTooth.restore(s);
  yetiString.restore(s);
  hud.restoreWorn(s); hud.restoreVitals(s); fannyPack.restore(s); showFannyPack();
  if (s && 'yetiTied' in s) { if (s.yetiTied === true && !yetiTooth.extracted) yetiPull.tie(); else yetiPull.cancel(); }
  if (enemies.yeti?.tooth) enemies.yeti.tooth.visible = !yetiTooth.extracted;
  for (const it of Object.values(thrownItems)) { // what was thrown or picked up meanwhile
    const v = s && it.saved?.(s), want = typeof v === 'boolean' ? +v : v;
    if (!Number.isInteger(want) || want < 0) continue;
    const more = want - it.have();
    if (more > 0) it.give(more); else if (more < 0) it.take(-more);
  }
  recoverLost();
  if (typeof s?.treeGateOpen === 'boolean') christmasTree.gate.restore(s.treeGateOpen);
  enemies.restore(s);
  penguins.restore(s);
  candyZombies.restore(s);
  rabbits.restore(s);
  nightAnimals.restore(s);
  elfTown.restore(s);
  gnomeCrowd.restore(s);
  gingerHouse.restoreFolk(s);
  leaveDinner(); if (Number.isFinite(s?.dinnerT)) dinnerT = Math.max(0, s.dinnerT);
  if (typeof s?.santaAngry === 'boolean') santaAngry = s.santaAngry;
  if (s && 'santaFight' in s) santaFight = s.santaFight;
  if (s) santaLeft = s.santaLeft ?? fightLeft(s.santaFight);
  if (s && 'lifeSanta' in s) lifeSanta = s.lifeSanta;
  if (typeof s?.santaDefeatMorning === 'boolean') santaDefeatMorning = s.santaDefeatMorning;
  if (typeof s?.jimboFreed === 'boolean') jimboFreed = s.jimboFreed;
  jimboJourney.restore(s);
  birds.restore(s);
  hud.restoreLayout(s);
  givePotions(s);
  giveWeapons(s);
  giveCoins(s);
  giveGear(s);
  if (typeof s?.inventoryOpen === 'boolean') hud.setInventory(s.inventoryOpen);
  // The background version may have loaded while the player opened or closed
  // pause. Use the state from the exact swap moment instead of its stale copy.
  if (typeof s?.beaten === 'boolean') beaten = s.beaten;
  if (s?.titleOpen === true) { if (beaten || !pauseMenu.title) pauseMenu.showTitle(); } // (again if beaten: Continue goes away)
  else if (typeof s?.menuOpen === 'boolean' && (s.menuOpen !== pauseMenu.open || pauseMenu.title)) {
    if (s.menuOpen) pauseMenu.show();
    else pauseMenu.resume();
  }
  if (s?.dead === true && !deathScreen.shown) deathScreen.show(); // still dead in the version being replaced
  if (!s || castleSwap || ladderClimb.active || sitting || climbing || cutscene.active || s.sitting || s.climbing) return false;
  if (!Array.isArray(s.position) || s.position.length !== 3 || !s.position.every(Number.isFinite)) return false;
  camera.position.fromArray(s.position);
  if (Number.isFinite(s.pitch)) camera.rotation.x = s.pitch;
  if (Number.isFinite(s.yaw)) camera.rotation.y = s.yaw;
  vy = Number.isFinite(s.vy) ? s.vy : 0;
  hvx = Number.isFinite(s.hvx) ? s.hvx : 0;
  hvz = Number.isFinite(s.hvz) ? s.hvz : 0;
  staminaExhausted = s?.staminaExhausted === true || hud.stamina <= 0;
  if (s.asleep === true) wake.sleep(); // went to bed, or got up, while this version was loading
  else if (s.waking === true) wake.finish();
  else if (s.asleep === false && wake.active) wake.skip();
  if (['surface', 'below', 'castle', 'workroom'].includes(s.zone) && s.zone !== zone) { zone = s.zone; applyZones(); }
  eye = savedEye(s);
  undergroundZone = zone === 'below';
  if ((zone === 'castle' || zone === 'workroom') && s.elvesCalm === true && !castle.elves.passive) castle.elves.calm();
  return true;
};
let pausedSince = 0;
let storeGloom = 0, caveDark = 0, litZone = null, mapLight = 1;
const roomFade = createCrossfade(renderer);
let santaRoomWarm = false;
// Santa's room turning into the arena and back: both are drawn whole and the pictures blended.
function drawScene() {
  const back = zone === 'workroom' && castle.insideBuilt ? castle.back : null;
  if (!back) { renderer.render(scene, camera); return; }
  if (!santaRoomWarm) { // the first frame in here, normally still behind the door's blackout
    santaRoomWarm = true;
    back.warm(() => renderer.render(scene, camera));
    roomFade.grab(); roomFade.paint(0);
    renderer.clear();
  }
  const k = back.shown;
  if (k <= 0 || k >= 1) { renderer.render(scene, camera); return; }
  back.showLayer(false); renderer.render(scene, camera); roomFade.grab();
  renderer.clear();
  back.showLayer(true); renderer.render(scene, camera);
  roomFade.paint(1 - THREE.MathUtils.smoothstep(k, 0, 1));
}
function drawWorld() {
  const now = performance.now();
  if (!shadersReady) { renderer.clear(); workAhead(30); lastDraw = now; return; }
  if (castleSwap?.waiting || ladderClimb.waiting) { lastDraw = now; return; } // the screen is black: drawing now would freeze until every shader is done
  // Keep startup and live swaps drawing until the host has seen a steady stream.
  const titleShot = pauseMenu.title;
  if (pauseMenu.open && !titleShot) {
    pausedSince ||= now;
    workAhead(4);
    if (now - pausedSince > 2500 && now - lastDraw < 200) return;
  } else pausedSince = 0;
  applyZones();
  // Santa beaten: the very first moment outside is already morning, with no "Day" pop-up.
  if (zone === 'surface' && santaFight?.dead && !santaDefeatMorning) {
    outside.hours = 8; days.quiet(outside.hours);
    santa.stayHome();
    santaDefeatMorning = true;
  }
  const clockDt = inPlay() ? Math.min((now - lastDraw) / 1000, 0.1) : 0;
  // Flying around out in the living room: the room and the globe share one depth buffer, so furniture in front
  // of the globe hides it. The globe camera's near/far are matched to the room camera's (times the scale).
  // Title screen: the camera steps out into the living room to look at the whole globe (the surface world only).
  if (titleShot) {
    workAhead(4);
    titleView.begin((now - lastDraw) / 1000, camera);
    surfaceShown = true; surfaceGroup.visible = true; belowGroup.visible = false;
    globeCrack.whole(true);
  } else if (titleView.active) titleView.stop();
  const shareDepth = titleShot || (riding && sledOut && !potPlant.active && surfaceShown);
  const near = shareDepth ? 1 : 0.05;
  if (camera.near !== near && !titleShot) { camera.near = near; camera.updateProjectionMatrix(); }
  outside.inPot = potPlant.active;
  if (titleShot) { // the room stays live on the title screen (snow past the window, flames), but its clock doesn't move
    // Always shown at night: a dim, dusky room, with the globe glowing a little brighter than it.
    const h = outside.hours; outside.hours = 23; outside.nightLift = 0.3;
    outside.update(Math.min((now - lastDraw) / 1000, 0.1), camera, shareDepth);
    outside.hours = h; outside.nightLift = 0;
  } else outside.update(clockDt, camera, shareDepth);
  snowfall.update(titleShot ? Math.min((now - lastDraw) / 1000, 0.1) : clockDt, camera.position, zone === 'surface' || titleShot);
  globeCrack.update(clockDt);
  if (clockDt > 0 && beenUp) days.update(clockDt, outside.hours, inPlay() && !wake.active && !cutscene.active && !ladderClimb.active); // days only count once up in the overworld
  { // Day and night inside the globe follow the living-room clock (only out on the surface).
    // The bakery's back storage room is always gloomy, lit mostly by its one lantern.
    storeGloom += ((zone === 'surface' && bakery.inStoreRoom(camera.position) ? 1 : 0) - storeGloom) * Math.min(1, (now - lastDraw) / 1000 * 4);
    const dim = titleShot ? 0.5 : (zone === 'surface' ? 0.12 + 0.88 * outside.daylight() : 1) * (1 - 0.6 * storeGloom);
    // The cave goes dark the moment the big bulb smashes, and stays that way: only embers and little lights are left.
    const dark = !titleShot && zone === 'below' && cutscene.bulbBroken ? 1 : 0;
    mapLight = dim;
    caveDark = zone === litZone ? caveDark + (dark - caveDark) * (1 - Math.exp(-(now - lastDraw) / 1000 * 2.5)) : dark;
    litZone = zone;
    hemi.intensity = 1.8 * dim * (1 - 0.94 * caveDark); sun.intensity = 1.4 * dim * (1 - 0.98 * caveDark);
    // The workshop's hall is lit by a second soft light from above. Two of those are the same as one with both added up.
    hemi.color.copy(skyColor); hemi.groundColor.copy(floorColor);
    if (castle.insideBuilt && castle.interior.visible) {
      const k = FACTORY_SKY.intensity / hemi.intensity;
      hemi.color.r += FACTORY_SKY.color.r * k; hemi.color.g += FACTORY_SKY.color.g * k; hemi.color.b += FACTORY_SKY.color.b * k;
      hemi.groundColor.r += FACTORY_SKY.groundColor.r * k; hemi.groundColor.g += FACTORY_SKY.groundColor.g * k; hemi.groundColor.b += FACTORY_SKY.groundColor.b * k;
    }
    christmasTree.setNight(titleShot ? 1 : zone === 'surface' ? 1 - outside.daylight() : 0);
    terrain.setLight(dim);
  }
  lastDraw = now;
  renderer.clear();
  if (surfaceShown && (shareDepth || !culler.outsideHidden)) outside.render(renderer); // not when no window or sky shows it
  if (!shareDepth) renderer.clearDepth();
  // Landing dip affects the view only, never collision detection.
  const eyeY = camera.position.y;
  if (!sitting && !titleShot) camera.position.y -= landDip;
  drawScene();
  camera.position.y = eyeY;
  if (titleShot) { pauseMenu.paintBackdrop(renderer.domElement); titleView.end(camera); globeCrack.whole(false); }
  if (caveDark > 0) { hemi.intensity = 1.8; sun.intensity = 1.4; } // the map stays readable in the dark
  minimap.capture(!pauseMenu.open, wake.asleep, mapLight);
}

let last = performance.now();
const caneHeld = () => hud.selectedName === 'Candy Cane' && giftLoot.candyCanes > 0;
// The launcher's marshmallows can be eaten too, for less than a candy cane (35).
const mallowFood = { heal: 12, add: (n) => thrownItems['b:Marshmallows'].take(-n) };
const mallowsHeld = () => hud.selectedName === 'Marshmallows' && thrownItems['b:Marshmallows'].have() > 0;
// Swing the selected weapon, or punch with the bare hand.
let heldAt = performance.now();
function updateHeld(dt) {
  // Back in control after dying, sleeping or a cutscene: clicks made meanwhile must not swing now.
  const now = performance.now();
  if (now - heldAt > 500) { fist.clear(); weapons.clear(); }
  heldAt = now;
  const oneHit = hasSword && hud.slot === ONE_HIT_SLOT;
  const hammerHeld = hammer.has && hud.slot === HAMMER_SLOT;
  const custom = weapons.selected(), customMelee = custom?.kind === 'melee';
  weapons.update(dt, camera, !hud.inventoryOpen && !yetiPull.tied, fist);
  const pace = (customMelee ? custom.cool : oneHit ? 1 : hammerHeld ? 1 : caneHeld() ? 0.8 : 0.6) / statEffects.attackSpeed(); // seconds between swings
  if (fist.update(dt, !hud.inventoryOpen && !yetiPull.tied && (!custom || customMelee), oneHit || hammerHeld || caneHeld() || customMelee, true, hammerHeld ? 'hammer' : oneHit || caneHeld() || customMelee ? 'sword' : 'punch', pace, statEffects.attackSpeed())) {
    ray.origin.copy(camera.position);
    camera.getWorldDirection(ray.direction);
    let hit = false;
    hit = customMelee
        ? weapons.meleeHit(camera)
        : oneHit
        ? hitAlong(ray, ONE_HIT_DAMAGE, ONE_HIT_RANGE)
        : hammerHeld
          ? hitAlong(ray, 20, 3.1)
        : caneHeld()
          ? hitAlong(ray, PUNCH_DAMAGE, PUNCH_RANGE)
          : hitAlong(ray, PUNCH_DAMAGE, PUNCH_RANGE, 1.5);
    if (hit) fist.hitSound();
  }
  hand.setDrink(...weapons.drinkPose());
  // The hammer's swing already recovers slowly to its resting pose.  The generic
  // cooldown dip would otherwise make it drop a second time after that recovery.
  hand.setLowered(hammerHeld ? 0 : weapons.lowered());
  hand.setReload(weapons.reloadPose());
  hand.setKick(weapons.kick());
  const arm = weapons.armSwing();
  if (arm) hand.setSwing(...arm); else if (custom?.kind === 'flail') hand.setSwing(0, 0);
}

let framesDrawn = 0;
function frame() {
  requestAnimationFrame(frame);
  const began = performance.now();
  playFrame();
  sharpness.frame(began, performance.now() - began, inPlay());
}
function playFrame() {
  if (++framesDrawn === 3) window.__gameLoaded?.();
  // The song fades out just before the noon bell and stays away until the band's show is over (the title screen still has
  // it), and for every cutscene. It also stops while the player makes music of their own.
  if (joeSong && (deathCinematic.active || deathScreen.shown || (soundtrack.playedOnce(1) && !pauseMenu.title && !inScene() && songHere() === 1))) joeSong = false;
  soundtrack.setSong(songHere());
  soundtrack.setSwell(riding && potPlant.finale && !pauseMenu.title);
  soundtrack.setLevel(music.open || (!pauseMenu.title && ((santaFight?.dead && !jimboFreed) /* quiet from Santa's end until Jimbo is freed */ || respawnQuiet() || bellRung || inScene() || (townFolk.gathered && !cutscene.done && zone === 'below'))) ? 0 : 1, pauseMenu.title || joeSongOn() || santaFight?.dead ? 0.9 : MUSIC_WAIT);
  holdAudio(pauseMenu.open); // no game sound while the menu is up // the world is on screen: fill the loading bar and fade it out
  updateAim();
  updateInventoryHint();
  hud.updateInventory();
  updateCombineHint();
  topUpSupplies();
  updateLowHealthVignette();
  chillFrost.update(deathScreen.shown || pauseMenu.title ? 0 : iceChill);
  const now = performance.now();
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  // The credits keep rolling whatever menu is open, and go away if the player leaves the ending.
  if (!(riding && potPlant.active)) { endWait = 0; if (endScreen.active && !endScreen.revealing) { endScreen.stop(); beaten = false; } }
  endScreen.update(dt);
  if (!menuUp()) castle.update(dt, camera.position); // the workshop's elves, guards and archers stand still too
  igloo.turnSlushStep(dt);
  if (deathCinematic.active) {
    // The player has lost control, but the world does not freeze while they fall.
    // Keep every creature population advancing; attacks harmlessly no-op because
    // hurt() ignores further hits during the death cinematic.
    yetiBar.hide(); keys.clear(); hvx = hvz = vy = 0;
    underground.update(dt, camera.position);
    townFolk.update(dt);
    bakeryWorkers.update(dt, camera.position, zone, camera.position.y - eye);
    gingerHouse.update(dt, zone === 'surface' ? camera.position : null);
    gnomeHouse.update(dt, camera.position);
    gnomeCrowd.update(dt, camera.position, zone);
    penguins.update(dt, camera.position, zone === 'surface');
    rabbits.update(dt, camera.position, zone === 'surface', nightAnimals.dogs);
    birds.update(dt, outside.hours, zone === 'surface');
    candyZombies.update(dt, camera.position, zone === 'surface', outside.hours, days.nightNumber(outside.hours));
    nightAnimals.update(dt, camera.position, camera.rotation.y, camera.position.y - eye, outside.hours, zone === 'surface', days.nightNumber(outside.hours));
    monsters.update(dt, camera.position, camera.position.y < eye + 0.6);
    enemies.update(dt, camera.position, outside.hours, (p) => playYetiStep(p, camera.position, camera.rotation.y), {
      yetiActive: zone === 'surface',
      yetiInCave: (p) => yetiCave.containsLair(p.x, p.z),
      crouching: false, moving: false, pushYetiOut,
      yetiWayOut: (p) => (yetiCave.inFurniture(p, 0.9) ? YETI_ROOM : null),
      yetiSees, yetiFind: (p, to) => yetiFinder.find(p.x, p.z, to.x, to.z),
      onSwat: () => {}, onHit: () => {},
    });
    elfTown.update(dt, camera.position, zone);
    deathCinematic.update(dt);
    setEars(camera.position, camera.rotation.y);
    drawWorld();
    return;
  }
  if (updateCastleSwap(dt)) {
    keys.clear(); minimap.update(camera.position, camera.rotation.y); drawWorld(); hand.render(renderer); return;
  }
  bandShow.update(townFolk.bandReady && !music.open && zone === 'below' && cutscene.bandLevel > 0.02, music.song, camera.position, earplugs.in, cutscene.bandLevel);
  updateGuitar();
  animateBand(now / 1000);
  if (deathScreen.shown || music.open || talk.open || pauseMenu.open) {
    keys.clear();
    if (talk.open) townFolk.turnStep(dt);
    if (talk.open && rudolphChat) santa.faceRudolph(camera.position, dt);
    if (!studio.open || framesDrawn < 600) drawWorld(); // the music maker covers the whole screen
    return;
  }
  if (yetiWrap.open) {
    for (const c of [...keys]) if (!c.startsWith('Control')) keys.delete(c); // still crouched when it's done
    vy = 0; hvx = hvz = 0;
    yetiWrap.update(dt); hearYeti(dt);
    ladderPrompt.style.display = 'none';
    drawWorld(); hand.render(renderer);
    return;
  }
  if (yetiToothCutscene > 0) {
    keys.clear(); vy = 0; hvx = hvz = 0; ladderPrompt.style.display = 'none';
    const target = enemies.yeti.root.position.clone(); target.y += 4.2;
    const to = target.sub(camera.position), wantYaw = Math.atan2(-to.x, -to.z), wantPitch = Math.atan2(to.y, Math.hypot(to.x, to.z));
    const k = 1 - Math.exp(-dt * 7);
    camera.rotation.y += Math.atan2(Math.sin(wantYaw - camera.rotation.y), Math.cos(wantYaw - camera.rotation.y)) * k;
    camera.rotation.x += (wantPitch - camera.rotation.x) * k;
    yetiToothCutscene -= dt;
    enemies.riseYeti(dt, camera.position); hearYeti(dt);
    thrown.update(dt, zone, camera.position, camera.position.y - eye);
    if (yetiToothCutscene <= 0) { yetiToothCutscene = 0; grabMouse(); }
    minimap.update(camera.position, camera.rotation.y); drawWorld(); hand.render(renderer); return;
  }
  if (yetiPull.pulling) { // feet planted, pulling for all they're worth
    for (const c of [...keys]) if (!c.startsWith('Control')) keys.delete(c);
    vy = 0; hvx = hvz = 0; ladderPrompt.style.display = 'none';
    hearYeti(dt);
    hand.setHolding('string');
    yetiPull.update(dt, camera, enemies.yeti?.tooth, zone === 'surface');
    minimap.update(camera.position, camera.rotation.y); drawWorld(); hand.render(renderer); return;
  }
  if (zone !== 'workroom') santaBar.hide();
  if (zone !== 'surface') yetiBar.hide();
  if (wake.active) {
    keys.clear();
    vy = 0; hvx = hvz = 0; landDip = 0; landVel = 0;
    underground.update(dt, camera.position);
    townFolk.update(dt);
    if (wake.update(dt)) { eye = EYE; undergroundZone = wake.bed === 'town'; keepInside(); }
    drawWorld();
    minimap.update(camera.position, camera.rotation.y); // the map is already the right one as the eyes open
    return;
  }
  if (zone === 'workroom' && castle.insideBuilt) {
    if (!dinnerHome && !sitting && dinnerT < DINNER_END && camera.position.z < -175) dinnerHome = { p: camera.position.clone(), pitch: camera.rotation.x, yaw: camera.rotation.y, t: 0 };
    if (dinnerHome) {
      keys.clear();
      vy = 0; hvx = hvz = 0; landDip = 0; landVel = 0;
      ladderPrompt.style.display = 'none';
      dinnerT += dt; dinnerHome.t += dt;
      castle.back.dinner.play(dinnerT, dt, camera);
      castleFade.style.opacity = Math.max(0, 1 - dinnerHome.t / 0.6); // out of black, over the jump to the living room
      minimap.update(dinnerHome.p, dinnerHome.yaw);
      drawWorld();
      if (dinnerT >= DINNER_END) { dinnerT = DINNER_END; leaveDinner(); }
      return;
    }
    const dinner = castle.back.dinner;
    castle.back.setJimboFreed(jimboFreed);
    santaAngry = dinner.rest(dinnerT >= DINNER_END, dt, camera.position, santaAngry, santaFight, camera.position.y - eye, santaHits, santaLeft, hud.health > 0);
    const wasFighting = !!santaFight && !santaFight.dead;
    santaFight = dinner.fight;
    const fighting = !!santaFight && !santaFight.dead;
    if (fighting && !wasFighting) tidyDrops = true; // the arena's walls close: nothing of the player's may be left behind them
    if (santaFight) santaLeft = fightLeft(santaFight);
    if (tidyDrops) { tidyDrops = false; thrown.resettle('workroom', (p, taken) => castle.back.clearDropSpot(p, 0.75, taken, fighting, fighting || !!santaLeft)); } // also when he attacks at once. After losing to him, all of it stays in the room he is in
    if (santaFight && !santaFight.dead) santaDefeatMorning = false;
    // Caught in his lights: reeled straight in to him, unless a slowing shot makes him let go.
    const grab = dinner.grab;
    santaGrabbed = !!grab;
    if (grab) {
      const k = Math.min(1, dt * 9);
      camera.position.x += (grab.x - camera.position.x) * k; camera.position.z += (grab.z - camera.position.z) * k;
      hvx = hvz = 0; keepInside();
    }
    if (santaFight?.dead && !santaFight.lootDropped && (santaFight.defeatT ?? SINK_END) >= SINK_END) { // only once he is completely gone
      santaFight.lootDropped = true;
      const at = castle.back.clearDropSpot(new THREE.Vector3(santaFight.x + Math.sin(santaFight.yaw || 0) * 1.4, 0.6, santaFight.z + Math.cos(santaFight.yaw || 0) * 1.4));
      thrown.spawn("b:Santa's Coat", 1, 'workroom', at.clone().add(new THREE.Vector3(-0.4, 0, 0)), new THREE.Vector3(0, 2.8, 0), 1.2);
      thrown.spawn("b:Santa's Hat", 1, 'workroom', at.clone().add(new THREE.Vector3(0.4, 0, 0)), new THREE.Vector3(0, 2.8, 0), 1.2);
    }
    if (santaArenaLocked()) castle.back.lockExits();
    const santaStillDisappearing = !!santaFight?.dead && (santaFight.defeatT ?? SINK_END) < SINK_END;
    castle.back.arena(dt, !!santaFight && (!santaFight.dead || santaStillDisappearing)); // restore only after Santa is completely gone
    if (hud.health <= 0) { santaFight = null; santaAngry = false; santaBar.hide(); } // he won: back to his cookie
    if (jimboRescueT > 0) {
      keys.clear(); vy = 0; hvx = hvz = 0; ladderPrompt.style.display = 'none';
      jimboRescueT += dt;
      const k = Math.min(1, jimboRescueT / 5.6), target = castle.back.jimboTarget(new THREE.Vector3());
      const to = target.sub(camera.position), wantYaw = Math.atan2(-to.x, -to.z), wantPitch = Math.atan2(to.y, Math.hypot(to.x, to.z));
      const turn = 1 - Math.exp(-dt * 5);
      camera.rotation.y += Math.atan2(Math.sin(wantYaw - camera.rotation.y), Math.cos(wantYaw - camera.rotation.y)) * turn;
      camera.rotation.x += (wantPitch - camera.rotation.x) * turn;
      hand.setHolding(false); hand.setSwing(0, 0);
      rescueHand(k, jimboRescueT);
      castle.back.animateJimbo(k);
      if (k >= 1) {
        jimboFreed = true; jimboRescueT = 0; castle.back.setJimboFreed(true);
        jimboJourney.freed(castle.back.jimboTarget(new THREE.Vector3()));
        hand.setReach(); hand.setFist(0);
      }
      minimap.update(camera.position, camera.rotation.y); drawWorld(); hand.render(renderer); return;
    }
  }
  jimboJourney.update(dt, {
    zone, player: camera.position, camera,
    yardPoint: (out, x, z, y) => castle.yardWorldPoint(out, x, z, y),
    joePoint: (out) => bakery.jimboHome(out),
    jimboSpot: (out) => (castle.insideBuilt ? castle.back.jimboTarget(out) : null),
    talking: () => talk.open,
    say: (id) => talk.chatAt('Cookie Jimbo', id),
  });
  if (jimboJourney.escaped && jimboQuest) { jimboQuest = false; showObjectiveDone(JIMBO_GOAL); }
  if (jimboJourney.cutsceneActive) {
    keys.clear(); vy = 0; hvx = hvz = 0; landDip = 0; landVel = 0;
    ladderPrompt.style.display = 'none';
    minimap.update(camera.position, camera.rotation.y); drawWorld(); hand.render(renderer); return;
  }
  if (joeCallCutscene > 0) {
    // The player looks back and closes the storage door before Cookie Joe calls from the shelf maze.
    keys.clear();
    vy = 0; hvx = hvz = 0; landDip = 0; landVel = 0;
    ladderPrompt.style.display = 'none';
    joeCallElapsed += dt;
    if (!joeCallDoorClosed && joeCallElapsed >= 0.1) { // the door swings shut behind them on its own
      joeCallDoorClosed = true;
      if (bakery.doorOpen) { bakery.toggleDoor(); playDoor(false); }
    }
    // The view stays where the player was looking until Joe calls, then turns to him.
    const to = bakery.cookieJoeLookTarget(joeLook).sub(camera.position);
    const wantYaw = Math.atan2(-to.x, -to.z), wantPitch = Math.atan2(to.y, Math.hypot(to.x, to.z));
    const k = joeCallElapsed < 1.05 ? 0 : 1 - Math.exp(-dt * 5.5);
    camera.rotation.y += Math.atan2(Math.sin(wantYaw - camera.rotation.y), Math.cos(wantYaw - camera.rotation.y)) * k;
    camera.rotation.x += (wantPitch - camera.rotation.x) * k;
    camera.rotation.z = 0;
    joeCallCutscene = Math.max(0, joeCallCutscene - dt);
    bakery.update(dt, camera.position);
    bakeryWorkers.update(dt, camera.position, zone, camera.position.y - eye);
    minimap.update(camera.position, camera.rotation.y);
    drawWorld(); hand.render(renderer);
    return;
  }
  if (elfStaring()) {
    // The elves' stare: the player stands frozen in the doorway, glances back as bars slam down over the door,
    // then turns to face the elves again.
    keys.clear();
    {
      const st = castle.elves.stareTime, ss = THREE.MathUtils.smoothstep;
      const turn = ss(st, 1.9, 2.5) - ss(st, 4.3, 4.9);
      camera.rotation.set(-0.05 * (1 - turn), stareYaw + Math.PI * turn, 0);
      if (st >= 2.6) castle.dropBars();
    }
    vy = 0; hvx = hvz = 0; landDip = 0; landVel = 0; eye = EYE;
    ladderPrompt.style.display = 'none';
    minimap.update(camera.position, camera.rotation.y);
    drawWorld();
    hand.render(renderer);
    return;
  }
  if (gnomeHouse.cutsceneActive()) {
    // The gamers' rage: the player is turned to face them and held there until the knives are out.
    keys.clear();
    vy = 0; hvx = hvz = 0; landDip = 0; landVel = 0;
    ladderPrompt.style.display = 'none';
    {
      const to = gnomeHouse.lookTarget(gnomeLook).sub(camera.position);
      const wantYaw = Math.atan2(-to.x, -to.z), wantPitch = Math.atan2(to.y, Math.hypot(to.x, to.z));
      const k = 1 - Math.exp(-dt * 6);
      camera.rotation.y += Math.atan2(Math.sin(wantYaw - camera.rotation.y), Math.cos(wantYaw - camera.rotation.y)) * k;
      camera.rotation.x += (wantPitch - camera.rotation.x) * k;
      camera.rotation.z = 0;
    }
    gnomeHouse.update(dt, camera.position);
    gnomeCrowd.update(dt, camera.position, zone, true);
  penguins.update(dt, camera.position, zone === 'surface');
  rabbits.update(dt, camera.position, zone === 'surface');
  birds.update(dt, outside.hours, zone === 'surface');
    minimap.update(camera.position, camera.rotation.y);
    drawWorld();
    hand.render(renderer);
    return;
  }
  if (zone === 'surface' && !sitting && inPlay() && keyForge.ready(camera.position)) keyForge.start();
  if (keyForge.active && (zone !== 'surface')) keyForge.update(dt); // jumped away in the middle: it finishes on its own
  else if (keyForge.active) {
    // The five parts turn into the key: the player stands at the table and watches.
    keys.clear();
    vy = 0; hvx = hvz = 0; landDip = 0; landVel = 0;
    ladderPrompt.style.display = 'none';
    keyForge.update(dt);
    const k = 1 - Math.exp(-dt * 5), away = new THREE.Vector3().subVectors(camera.position, keyForge.center).setY(0);
    if (away.length() < 2.3) { // back off from the table a little, so everything fits in view
      if (away.length() < 0.01) away.set(Math.sin(camera.rotation.y), 0, Math.cos(camera.rotation.y));
      camera.position.addScaledVector(away.clone().normalize(), (2.35 - away.length()) * k);
    }
    eye += (EYE - eye) * k;
    camera.position.y += (ground() + eye - camera.position.y) * k;
    const to = keyForge.lookTarget(new THREE.Vector3()).sub(camera.position);
    const wantYaw = Math.atan2(-to.x, -to.z), wantPitch = Math.atan2(to.y, Math.hypot(to.x, to.z));
    camera.rotation.y += Math.atan2(Math.sin(wantYaw - camera.rotation.y), Math.cos(wantYaw - camera.rotation.y)) * k;
    camera.rotation.x += (wantPitch - camera.rotation.x) * k;
    // Shake only the drawn picture, so the view is exactly where it was once it stops.
    const yaw = camera.rotation.y, pitch = camera.rotation.x, sh = keyForge.shake * 0.014, n = now / 1000;
    camera.rotation.set(pitch + Math.sin(n * 61) * sh, yaw + Math.sin(n * 53 + 1) * sh, Math.sin(n * 47 + 2) * sh);
    hand.setHolding(false);
    minimap.update(camera.position, yaw);
    drawWorld();
    hand.render(renderer);
    camera.rotation.set(pitch, yaw, 0);
    return;
  }
  keyForge.update(0); // keeps the used-up parts off the table
  if (cutscene.active) {
    // The bulb cutscene: the player can only stand and watch.
    keys.clear();
    vy = 0; hvx = hvz = 0; landDip = 0; landVel = 0; eye = EYE;
    ladderPrompt.style.display = 'none';
    underground.update(dt, camera.position);
    townFolk.update(dt);
    cutscene.update(dt);
    if (!cutscene.active) { jimboQuest = false; showObjective(noseGoal()); } // the fire's out: the goal of the whole game
    if (cutscene.offering) hand.setHolding('jeb');
    minimap.update(camera.position, camera.rotation.y);
    drawWorld();
    hand.render(renderer);
    return;
  }
  if (!ladderClimb.active && updateGaryWalk(dt)) {
    keys.clear();
    vy = 0; hvx = hvz = 0; landDip = 0; landVel = 0; eye = EYE; undergroundZone = false;
    ladderPrompt.style.display = 'none';
    minimap.update(camera.position, camera.rotation.y);
    drawWorld();
    hand.render(renderer);
    return;
  }
  if (ladderClimb.active) {
    keys.clear();
    vy = 0; hvx = hvz = 0; landDip = 0; landVel = 0; eye = EYE; climbing = true;
    ladderPrompt.style.display = 'none';
    ladderClimb.update(dt, renderer, scene);
    if (!ladderClimb.active) { climbing = false; undergroundZone = zone === 'below'; keepInside(); }
    underground.update(dt, camera.position);
    if (zone === 'below') townFolk.update(dt);
    minimap.update(camera.position, camera.rotation.y);
    drawWorld();
    hand.render(renderer);
    return;
  }
  if (document.body.classList.contains('sled-simple') !== riding) document.body.classList.toggle('sled-simple', riding);
  const melting = riding && sledOut && (!potPlant.active || potPlant.melting);
  if (document.body.classList.contains('sled-melt') !== melting) document.body.classList.toggle('sled-melt', melting); // the health bar shows while melting
  const showClimb = canClimbOut();
  if ((climbOutHint.style.display === 'block') !== showClimb) climbOutHint.style.display = showClimb ? 'block' : 'none';
  if ((meltBanner.style.display === 'block') !== melting) meltBanner.style.display = melting ? 'block' : 'none';
  outside.nightLift = riding && potPlant.active ? 0.3 : 0; // the time-lapse's nights stay a readable dusky blue
  if (riding && potPlant.active) {
    eye = EYE; vy = 0; hvx = hvz = 0; keys.clear();
    sledHint.style.display = 'none'; // no sleigh controls during the planting and the tree growing
    potPlant.update(dt);
    if (potPlant.melting) { // still melting while digging: too slow and it's over
      hud.setHealth(Math.max(0, hud.health - hud.maxHealth / MELT_TIME * dt));
      if (hud.health <= 0) { potPlant.giveUp(); hurt(1, true, true, 'melted'); }
    }
    endWait = potPlant.done ? endWait + dt : 0;
    if (endWait > 2.5) { endScreen.start(); beaten = true; }
    if (camera.far !== 9000) { camera.far = 9000; camera.updateProjectionMatrix(); }
  } else if (riding) {
    eye = EYE; vy = 0; hvx = hvz = 0;
    const auto = sledRider.step(dt, camera, keys);
    if (auto?.gave) sledHint.style.display = 'block'; // up in the air: the controls show as it sets off
    let f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const r = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const u = (keys.has('Space') ? 1 : 0) - (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : 0);
    if (sledRider.kick) f = Math.max(f, 1);
    santa.setRideWorld(sledFloor, sledOut ? 12 : 1); // the living room is huge at this size: it flies faster out there
    const before = santa.yaw; sledBurned = false;
    if (auto) santa.drive(dt, auto.f, auto.r, auto.u, sledBound, sledSeat, sledSolid);
    else santa.drive(dt, f, r, u, sledBound, sledSeat, sledSolid, sledRider.dashAmount);
    if (!auto) camera.rotation.y += santa.yaw - before; // the view turns with the sled
    camera.position.copy(sledSeat);
    // Ramming the crack in the glass with a dash: it spreads, and the third time it breaks open.
    if (!auto && globeCrack.ram(sledNose.set(-Math.sin(santa.yaw), 0, -Math.cos(santa.yaw)).multiplyScalar(10).add(sledSeat), sledRider.dashing)) santa.bump(14);
    const far = sledOut ? 9000 : 500;
    if (camera.far !== far) { camera.far = far; camera.updateProjectionMatrix(); }
    hud.setStamina(hud.stamina + (12 + hud.getStat('stamina') * 0.25) * dt);
    // Outside the globe the snowman slowly melts away.
    if (sledOut && !auto) {
      hud.setHealth(Math.max(0, hud.health - hud.maxHealth / MELT_TIME * dt));
      if (hud.health <= 0) hurt(1, true, true, 'melted');
      else if (sledBurned) { hud.setHealth(0); hurt(1, true, false, 'burned'); } // flew into the fire
    }
    sledRider.melt(sledOut ? 1 - hud.health / hud.maxHealth : 0, dt);
  } else if (sitting) {
    eye = SIT_EYE;
    vy = 0; hvx = hvz = 0;
    hud.setStamina(hud.stamina + (12 + hud.getStat('stamina') * 0.25) * dt);
    if (staminaExhausted && hud.stamina >= hud.staminaMax * 0.2) staminaExhausted = false;
    if (sitAnim) updateSitAnim(dt);
    else camera.position.copy(sitting.seat).y += SIT_EYE;
  } else {
  // Hold Ctrl to crouch.
  const crouching = keys.has('ControlLeft') || keys.has('ControlRight');
  const wasOnGround = camera.position.y <= ground() + eye + 0.001;
  eye += ((crouching ? CROUCH_EYE : EYE) - eye) * Math.min(1, dt * 12);
  if (wasOnGround && vy === 0) camera.position.y = ground() + eye;
  frozenT = Math.max(0, frozenT - dt);
  frostOverlay.style.opacity = Math.min(1, frozenT * 2.5).toFixed(2);
  const held = frozenT > 0 || (santaGrabbed && zone === 'workroom'); // frozen in ice, or caught in Santa's lasso
  const f = held ? 0 : (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  const r = held ? 0 : (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  if (staminaExhausted && hud.stamina >= hud.staminaMax * 0.2) staminaExhausted = false;
  const drinking = weapons.drinkPose()[1] > 0 || eating.eating; // a potion or food at the mouth: no sprinting, and slower steps
  let sprinting = !crouching && !drinking && !staminaExhausted && hud.stamina > 0 && (keys.has('ShiftLeft') || keys.has('ShiftRight')) && f > 0;
  if (sprinting) {
    hud.setStamina(hud.stamina - 15 * dt);
    if (hud.stamina <= 0) { staminaExhausted = true; sprinting = false; }
  } else {
    hud.setStamina(hud.stamina + (12 + hud.getStat('stamina') * 0.25) * dt);
  }
  {
    // Ease toward the wanted speed: quick on the ground, floaty in the air.
    const want = (f || r) ? (crouching ? 1.8 : sprinting ? (vy !== 0 ? SPRINT_JUMP : 6.5) : 3.7) * (drinking ? 0.6 : 1) * (iceChill > 0 ? 0.45 : 1) * statEffects.speed() / Math.hypot(f, r) : 0;
    iceChill = Math.max(0, iceChill - dt);
    const yaw = camera.rotation.y;
    const tx = (-Math.sin(yaw) * f + Math.cos(yaw) * r) * want, tz = (-Math.cos(yaw) * f - Math.sin(yaw) * r) * want;
    const grounded = wasOnGround && vy === 0;
    const skating = grounded && zone === 'surface' && snowGlobeScenery.isOnIce(camera.position.x, camera.position.z);
    // Ice keeps some momentum, but slows and answers steering soon enough to stay controllable.
    const response = skating ? ((f || r) ? 2 : .65) : grounded ? ((f || r) ? 11 : 14) : 2.5;
    const k = Math.min(1, dt * response);
    hvx += (tx - hvx) * k; hvz += (tz - hvz) * k;
    if (Math.hypot(hvx, hvz) < 0.02 && !(f || r)) hvx = hvz = 0;
  }
  const hs = Math.hypot(hvx, hvz);
  // Sprinting widens the view a little.
  const wantFov = !scope.hidden ? 18 : 75 + (sprinting && hs > 5 ? 7 : 0);
  if (Math.abs(camera.fov - wantFov) > 0.01) { camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 6); camera.updateProjectionMatrix(); }
  if (hs > 0) {
    const speed = hs * dt;
    camera.position.x += hvx * dt;
    camera.position.z += hvz * dt;
    keepInside();
    if (wasOnGround && vy === 0) {
      stepDist += speed;
      if (stepDist > (crouching ? 0.55 : 0.75)) { stepDist = Math.random() * 0.12; playStep(crouching ? 0.5 : 1); }
    }
    // Walking down a slope: stay on the ground instead of stepping off into a fall. Steep
    // hillsides (and being nudged back off a rock wall on one) need a generous allowance.
    if (wasOnGround && vy === 0) {
      const gy = ground() + eye, drop = camera.position.y - gy;
      if (drop > 0 && drop < 0.2 + speed * 2.6) camera.position.y = gy;
    }
  }
  // Standing on a conveyor belt (or a present riding it) carries the player along.
  if (zone === 'castle' && vy === 0) {
    const v = castle.beltCarry(camera.position, camera.position.y - eye);
    if (v) { camera.position.z += v * dt; keepInside(); }
  }
  syncLadder();
  climbing = ladderReady() && underground.onLadder(camera.position, camera.position.y - eye, RADIUS);
  if (climbing) {
    // Contact cancels falling. Forward/jump climbs, back descends, and crouch holds position.
    const up = keys.has('KeyW') || keys.has('ArrowUp') || keys.has('Space');
    const down = keys.has('KeyS') || keys.has('ArrowDown');
    const climb = (up ? 1 : 0) - (down ? 1 : 0);
    const p = camera.position;
    vy = 0;
    if (climb) p.y += climb * 3 * dt;
    else if (!crouching) p.y -= 0.45 * dt;
    p.y = THREE.MathUtils.clamp(p.y, CAVE_FLOOR + eye, eye + 0.55);
    keepInside();
  } else {
  // Jump: allowed a moment after walking off an edge, and a press just before landing still counts.
  coyote = wasOnGround && vy === 0 ? 0.1 : coyote - dt;
  // Holding jump should keep hopping even when another movement key is pressed.
  // Keyboard repeat is interrupted by A/D keydowns on many systems, so derive
  // repeated jumps from the held-key state instead of relying on repeat events.
  if (keys.has('Space') && wasOnGround && vy === 0) jumpBuffer = 0.15;
  jumpBuffer -= dt;
  if (jumpBuffer > 0 && coyote > 0 && hud.stamina >= 10 && frozenT <= 0 && !santaGrabbed) {
    hud.setStamina(hud.stamina - 10);
    if (hud.stamina <= 0) staminaExhausted = true;
    vy = JUMP_V * statEffects.jump(); jumpBuffer = 0; coyote = 0;
    // A sprinting jump pushes off forward, like Minecraft (not when already going faster, or slowed down).
    const going = Math.hypot(hvx, hvz), top = SPRINT_JUMP * statEffects.speed() * (iceChill > 0 ? 0.45 : 1);
    if (sprinting && going > top * 0.6 && going < top) { hvx *= top / going; hvz *= top / going; }
  }
  if (vy !== 0 || camera.position.y > ground() + eye + 0.001) {
    vy -= (vy > 0 && keys.has('Space') ? RISE_G : FALL_G) * dt;
    camera.position.y += vy * dt;
    if (camera.position.y <= ground() + eye) {
      camera.position.y = ground() + eye;
      if (vy < -3) { landVel = Math.max(landVel, Math.min(1.6, -vy * 0.2)); playStep(Math.min(1.3, -vy / 6)); }
      vy = 0;
    }
    if (camera.position.y >= ROOM.height - 0.2) vy = Math.min(vy, 0);
    const roof = underground.ceilingAt(camera.position) ?? (zone === 'surface' ? bakery.roofAt(camera.position) : null);
    if (roof !== null && camera.position.y > roof - 0.3) {
      camera.position.y = Math.max(ground() + eye, roof - 0.3);
      vy = Math.min(vy, 0);
    }
    keepInside();
  }
  }
  }
  // Landing dip springs back up.
  landVel -= landDip * 90 * dt + landVel * 12 * dt;
  landDip = Math.max(0, landDip + landVel * dt);
  if (landDip === 0 && landVel < 0) landVel = 0;
  // Standing in the fire burns.
  burnTimer -= dt;
  if (firepit.burning(camera.position, RADIUS, camera.position.y - eye) && burnTimer <= 0) { burnTimer = 0.5; hurt(8, true, false, 'heat'); }
  if (sitting && zone === 'surface' && firepit.seatedByFire(camera.position)) {
    seatedHeatTimer -= dt;
    if (seatedHeatTimer <= 0) { seatedHeatTimer = 1.5; hurt(1, true, true, 'heat'); }
  } else seatedHeatTimer = 1.5;
  if (!potPlant.active) updateHeld(dt);
  updateLadderPrompt();
  underground.update(dt, camera.position);
  townFolk.update(dt, zone === 'below' || ladderClimb.active);
  if (zone === 'below') {
    if (!cutscene.done && noseTaken && townFolk.gathered && !sitting && cutscene.inTrigger(camera.position)) cutscene.start();
    cutscene.update(dt);
  }
  firepit.update(dt, zone === 'surface' ? camera.position : null); // can't hear it from the caves
  // Santa cannot be both at home and circling outside. While the player is in
  // either part of his castle, his sleigh is parked and the reindeer perform
  // their yard-break animations. After defeating him, the first return outside
  // begins in the morning and keeps that same parked state.
  // Out of his room in the middle of the fight: he sits back down at his table, as worn down as he was.
  if (zone !== 'workroom' && !santaFight?.dead && (santaFight || santaAngry)) {
    santaFight = null; santaAngry = false;
    if (castle.insideBuilt) castle.back.resetArena();
  }
  santa.retire(!!santaFight?.dead || dinnerT > 0 || !!santaLeft); // met at his table, or beaten: he is never outside again
  if (santaFight?.dead && !riding) santa.homeSled(jimboJourney.whistled); // never left out in the world or in the air
  santa.update(dt, outside.hours, camera.position, zone === 'surface' ? 1 : 0, camera.rotation.y);
  // Apply this after the clock update too, so dusk cannot start a one-frame
  // departure while Santa is visibly still inside the castle.
  if (zone === 'castle' || zone === 'workroom') santa.stayHome();
  // The storage room door is always shut when the player arrives at the bakery.
  if (bakery.doorOpen && !bakeryWorkers.rushing && (zone !== 'surface' || Math.hypot(camera.position.x - BAKERY.x - 12, camera.position.z - BAKERY.z) > 32)) bakery.snapDoor(false);
  bakery.update(dt, camera.position);
  bakeryWorkers.update(dt, camera.position, zone, camera.position.y - eye);
  gingerHouse.update(dt, zone === 'surface' ? camera.position : null);
  gnomeHouse.update(dt, camera.position);
  gnomeCrowd.update(dt, camera.position, zone, gnomeHouse.upstairsStorySafe(camera.position));
  penguins.update(dt, camera.position, zone === 'surface');
  rabbits.update(dt, camera.position, zone === 'surface', nightAnimals.dogs);
  birds.update(dt, outside.hours, zone === 'surface');
  candyZombies.update(dt, camera.position, zone === 'surface' && !deathScreen.shown, outside.hours, days.nightNumber(outside.hours));
  nightAnimals.update(dt, camera.position, camera.rotation.y, camera.position.y - eye, outside.hours, zone === 'surface' && !deathScreen.shown, days.nightNumber(outside.hours));
  monsters.update(dt, camera.position, camera.position.y < eye + 0.6);
  enemies.update(dt, camera.position, outside.hours, (p) => playYetiStep(p, camera.position, camera.rotation.y), {
    yetiActive: zone === 'surface',
    yetiInCave: (p) => yetiCave.containsLair(p.x, p.z),
    crouching: keys.has('ControlLeft') || keys.has('ControlRight'),
    moving: zone === 'surface' && Math.hypot(hvx, hvz) > 0.18 && Math.abs(vy) < 0.05,
    pushYetiOut,
    yetiWayOut: (p) => (yetiCave.inFurniture(p, 0.9) ? YETI_ROOM : null),
    yetiSees, yetiFind: (p, to) => yetiFinder.find(p.x, p.z, to.x, to.z),
    // Hit outside his cave while he still has his tooth: his arm sends the player flying, far but low.
    onSwat: (dx, dz) => {
      if (deathScreen.shown) return;
      hurt(34, true, false, 'yeti', enemies.yeti?.root); // as hard as his angry hits
      if (hud.health <= 0) enemies.calmYeti();
      hvx = dx * 26; hvz = dz * 26; vy = 6;
    },
    onHit: (dx, dz) => {
      if (deathScreen.shown) return;
      hurt(34, true, false, 'yeti', enemies.yeti?.root); // he really can kill the player
      // Killing the player ends the chase, so the Yeti stays calm after they
      // wake up in their underground bed (and across a live swap while dead).
      if (hud.health <= 0) enemies.calmYeti();
      camera.position.x += dx * 0.75; camera.position.z += dz * 0.75;
      hvx = dx * 24; hvz = dz * 24; vy = 8.5;
    },
  });
  yetiPull.update(dt, camera, enemies.yeti?.tooth, zone === 'surface' && enemies.yetiSleeping && !enemies.yetiAngry && !enemies.yeti?.dead);
  hearYeti(dt);
  const yeti = enemies.yeti;
  if (yeti && zone === 'surface') yetiBar.update(dt, enemies.yetiHealth, enemies.yetiAngry && yetiTooth.extracted, yeti.dead, yeti.root.position.distanceTo(camera.position));
  if (!sitting && !riding) keepInside(); // they may have walked into the player
  checkZone();
  if (zone === 'surface' && !cutscene.active && !(potPlant.active || potPlant.done) && currentObjective() !== (jimboQuest && !jimboFreed ? JIMBO_GOAL : noseGoal())) restoreObjective(jimboQuest && !jimboFreed ? JIMBO_GOAL : noseGoal());
  pruneObjectives();
  mapScreen.update();
  minimap.update(camera.position, camera.rotation.y);
  // Stamina from clothes slowly brings health back, a point at a time.
  if (hud.health > 0 && hud.health < hud.maxHealth && !deathCinematic?.active && !deathScreen.shown && !(riding && sledOut)) {
    healing += statEffects.healing() * dt;
    if (healing >= 1) { healing -= 1; hud.setHealth(hud.health + 1); }
  }
  const jebCarrotHeld = !sitAnim && hud.slot === JEB_SLOT && carrots.jeb;
  eating.update(dt, sitAnim ? null : caneHeld() ? giftLoot : mallowsHeld() ? mallowFood : hud.slot === 0 && carrots.count > 0 ? carrots : null,
    jebCarrotHeld ? "Don't eat that, silly." : '');
  const holdingPaper = hud.slot === PAPER_SLOT && wrapping.count > 0;
  updateBigMarshmallow(dt);
  updateLongString(dt);
  hand.setMitts(hud.wornMitts);
  hand.setHolding(yetiPull.tied ? 'string' : hasSword && hud.slot === ONE_HIT_SLOT ? 'sword' : caneHeld() ? 'cane' : hud.slot === PAD_SLOT && gnomePad.has ? 'gamepad' : hud.selectedName === 'Golden Gumdrop' && goldenGumdrop.has ? 'gumdrop' : hud.slot === 0 && carrots.count > 0 ? true : hud.slot === JEB_SLOT && carrots.jeb ? 'jeb' : hud.slot === STICK_SLOT && sticks.count > 0 ? 'stick' : hud.slot === WORKSHOP_KEY_SLOT && workshopKey.has ? 'wkey' : hud.slot === HAMMER_SLOT && hammer.has ? 'hammer' : holdingPaper ? 'paper' : hand.canHold(hud.selectedName) ? hud.selectedName : false);
  { const f = gnomeHouse.fallenGamer(); if (f) gnomePad.drop(f.x, f.y, f.z); } // does nothing if it's already been dropped or taken
  if (gnomePad.update(dt)) notifyItem('The controller landed upstairs');
  if (zone === 'surface' && !deathScreen.shown && gnomePad.walkOver(camera.position, camera.position.y - eye)) { playCarrotPickup(); notifyItem('Picked up the controller'); }
  thrown.update(dt, zone, camera.position, camera.position.y - eye);
  christmasTree.gate.update(dt);
  if (zone === 'surface') for (const mobs of [penguins, rabbits, gnomeCrowd, gnomeHouse, elfTown, nightAnimals]) mobs.confine(keepOutOfTree); // even standing still, or mid-chase
  giftChest.update(dt, zone === 'surface' ? camera.position : null, camera.rotation.y, gingerHouse.presents,
    !!deathCinematic?.active || deathScreen.shown || wake.active);
  coins.update(dt, zone, camera.position, camera.position.y - eye);
  groundCandy.update(dt, playerInCutscene() ? null : camera.position, camera.position.y - eye, zone === 'surface');
  wrapping.update(dt, zone, camera.position, camera.position.y - eye, holdingPaper);
  yetiString.update(hud.selectedName === 'String');
  elfTown.update(dt, camera.position, zone);
  setEars(camera.position, camera.rotation.y);
  if (riding && potPlant.active) drawWorld(); // its own cutscene camera
  else if (riding) sledRider.view(camera, drawWorld); // third person, no first-person hand
  else { drawWorld(); hand.render(renderer); }
}
