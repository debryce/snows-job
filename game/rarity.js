import * as THREE from 'three';
import { statEffects } from './gearstats.js';

// How rare things are, with Fortnite's colours. Each rarity has its own glow in the presents and on the ground.
export const RARITY = {
  common: { name: 'Common', color: '#a9b0b6' },
  uncommon: { name: 'Uncommon', color: '#4fc22b' },
  rare: { name: 'Rare', color: '#2c9df5' },
  epic: { name: 'Epic', color: '#b048ee' },
  legendary: { name: 'Legendary', color: '#f08022' },
  mythic: { name: 'Mythic', color: '#ffd02e' }, // only Santa drops these
};
const OF = {
  common: ['Candy Cane', 'Wife Beater', 'Green Beanie', 'Gray Mittens', 'Black Scarf'],
  uncommon: ['Puffer Jacket', 'Sports Cap', 'Red Mittens', 'Baking Mitts', 'Blue Scarf'],
  rare: ['Gray Coat', 'Bowler Hat', 'Blue Gloves', 'Purple Scarf', 'Wreath', 'Ball and Chain'],
  epic: ['Suit Jacket', 'Purple Coat', 'Trapper Hat', 'Leather Gloves', 'Shiesty', 'Marshmallow Launcher', 'Ice Sniper'],
  legendary: ['Christmas Sweater', 'Top Hat', 'Golden Gloves', 'Red Cape', 'Lollipop Staff'],
  mythic: ["Santa's Coat", "Santa's Hat"],
};
const byId = new Map(Object.entries(OF).flatMap(([r, names]) => names.map((n) => ['b:' + n, r])));
// Boxes of ammo aren't part of those rolls: a few presents have one as the main thing.
const AMMO = { Marshmallows: 'common', 'Ice Spikes': 'uncommon' }, AMMO_CHANCE = 0.06;
for (const [n, r] of Object.entries(AMMO)) byId.set('b:' + n, r);
// What the player calls a thing, where it differs from the name it is saved under.
const SHOWN = { 'Slowing Snowball': 'Slow Ball' };
export const shownName = (name) => SHOWN[name] || name;

// Weapons outside those rolls: they turn up in presents by way of WEAPONS_BY_TIER.
const OTHER_WEAPONS = { 'Carrot Staff': 'common', 'Wrapping Paper Tube': 'common', 'Bag of Candy': 'common', 'Slowing Snowball': 'common',
  'Candy Cane Sword': 'uncommon', 'Ice Blade': 'uncommon', 'Chocolate Chip': 'uncommon' };
for (const [n, r] of Object.entries(OTHER_WEAPONS)) byId.set('b:' + n, r);
const otherWeapons = (r) => Object.keys(OTHER_WEAPONS).filter((n) => OTHER_WEAPONS[n] === r);
// How often a find of each rarity (common .. legendary) is a weapon instead of clothing.
const WEAPON_CHANCE = [0.68, 0.62, 0.5, 0.6, 0.55];
const WEAPONS_BY_TIER = [otherWeapons('common'), otherWeapons('uncommon'), ['Ball and Chain'], ['Marshmallow Launcher', 'Ice Sniper'], ['Lollipop Staff']];
// What each gun shoots: a gun out of a present always has a box of it alongside.
export const GUN_AMMO = { 'b:Marshmallow Launcher': 'b:Marshmallows', 'b:Ice Sniper': 'b:Ice Spikes' };
// Shown on an ammo item's description: which weapon it is ammo for.
export const AMMO_FOR = Object.fromEntries(Object.entries(GUN_AMMO).map(([gun, a]) => [a.slice(2), gun.slice(2)]));
// Potions are rolled apart from the rest (rollPotion).
const POTION_RARITY = { 'Eggnog Potion': 'common', 'Carrot Juice Potion': 'legendary', 'Hot Cocoa Potion': 'rare', 'Big Pot Shield Potion': 'epic', 'Pure Red 40 Potion': 'uncommon' };
for (const [n, r] of Object.entries(POTION_RARITY)) byId.set('b:' + n, r);
// Tells which guns the player has: { box name: true/false }. Set by weapons.js.
let gunsOwned = () => ({});
export const setGunsOwned = (fn) => { gunsOwned = fn; };
function rollAmmo() { // for a gun they have, if any
  const have = gunsOwned(), all = Object.keys(AMMO), use = all.filter((n) => have[n]), from = use.length ? use : all;
  return 'b:' + from[Math.floor(Math.random() * from.length)];
}
// The rarity of an inventory item, or null if it has none.
export const rarityOf = (id) => RARITY[byId.get(id)] ?? null;

// Chances of common, uncommon, rare, epic and legendary, by what the present costs.
const ODDS = { 0: [66, 26, 6.5, 1.3, 0.2], 20: [52, 33, 11, 3.5, 0.5], 40: [30, 38, 22, 8.5, 1.5], 60: [12, 28, 36, 18, 6], 80: [6, 21, 37, 25, 11], 100: [0, 12, 38, 34, 16] };
const TIERS = Object.keys(ODDS).map(Number);
const POTION_CHANCE = 0.08; // that a present holds a potion instead of anything else
const CANDY_CANE_BONUS = 0.24; // candy canes can be an extra treat beside any other kind of loot
const SECOND_CHANCE = 0.35; // that there is a second piece of gear too: clothing beside a weapon, a weapon beside anything else
const MOST = 4; // things in one present, before it gets crowded
const POTION_BONUS = { 0: 0.08, 20: 0.12, 40: 0.22, 60: 0.38, 80: 0.48, 100: 0.6 }; // that one comes along with a gun and its ammo
const PAIR_CHANCE = 0.8; // that anything else comes with a box of ammo or a potion beside it, like a Fortnite chest
const PAIR_POTION = { 0: 0.35, 20: 0.4, 40: 0.5, 60: 0.6, 80: 0.65, 100: 0.75 }; // how often that is the potion
const tierOf = (cost) => TIERS.findLast((c) => c <= cost) ?? 0;
function rollTier(cost) { // 0 common .. 4 legendary
  const luck = statEffects.luck(), odds = ODDS[tierOf(cost)].map((o, i) => o * (1 + luck * i)); // luck favours the rarer ones
  let n = Math.random() * odds.reduce((a, b) => a + b, 0), i = 0;
  while (i < odds.length - 1 && (n -= odds[i]) >= 0) i++;
  return i;
}
const POTIONS_BY_TIER = Object.keys(OF).slice(0, 5).map((r) => Object.keys(POTION_RARITY).find((n) => POTION_RARITY[n] === r)); // there is one of each
const rollPotion = (cost) => 'b:' + POTIONS_BY_TIER[rollTier(cost)];
// Everything in a present, the main thing first.
export function rollLoot(cost) {
  const tier = tierOf(cost), roll = Math.random();
  const ammoOnly = roll < AMMO_CHANCE, potionOnly = !ammoOnly && roll < AMMO_CHANCE + POTION_CHANCE;
  const main = ammoOnly ? rollAmmo() : potionOnly ? rollPotion(cost) : rollItem(rollTier(cost));
  const out = [main];
  if (GUN_AMMO[main]) {
    out.push(GUN_AMMO[main]);
    if (Math.random() < POTION_BONUS[tier]) out.push(rollPotion(cost));
  } else if (Math.random() < PAIR_CHANCE) {
    const potion = ammoOnly || (!potionOnly && Math.random() < PAIR_POTION[tier]); // never two of a kind
    out.push(potion ? rollPotion(cost) : rollAmmo());
  }
  if (Math.random() < SECOND_CHANCE) {
    const i = rollTier(cost), second = isWeapon(main) ? rollClothing(i) : rollWeapon(i);
    out.splice(1, 0, second);
    if (GUN_AMMO[second] && !out.includes(GUN_AMMO[second])) out.splice(2, 0, GUN_AMMO[second]);
  }
  if (out.length < MOST && main !== 'b:Candy Cane' && Math.random() < CANDY_CANE_BONUS) out.push('b:Candy Cane');
  return out;
}
const isWeapon = (id) => WEAPONS_BY_TIER.flat().includes(id.slice(2));
function rollWeapon(i) { const w = WEAPONS_BY_TIER[i]; return 'b:' + w[Math.floor(Math.random() * w.length)]; }
function rollItem(i) {
  if (Math.random() < WEAPON_CHANCE[i]) return rollWeapon(i);
  if (i === 0 && Math.random() < 0.2) return 'b:Candy Cane';
  return rollClothing(i);
}
function rollClothing(i) {
  // Not one of the last few of this rarity again, so presents keep turning up different things.
  const names = Object.values(OF)[i].filter((n) => n !== 'Candy Cane' && !isWeapon('b:' + n) && !lootSeen.includes(n));
  const name = names[Math.floor(Math.random() * names.length)];
  const same = lootSeen.filter((n) => OF[TIER_NAMES[i]].includes(n));
  if (same.length >= NO_REPEAT) lootSeen.splice(lootSeen.indexOf(same[0]), 1);
  lootSeen.push(name);
  return 'b:' + name;
}
const NO_REPEAT = 3, TIER_NAMES = Object.keys(OF); // every rarity in the rolls has at least 4 pieces of clothing
let lootSeen = ['Puffer Jacket']; // oldest first
export const saveLootSeen = () => ({ lootSeen: lootSeen.slice() });
export function restoreLootSeen(s) {
  if (!Array.isArray(s?.lootSeen)) return;
  const counts = {};
  lootSeen = [...new Set(s.lootSeen)].reverse().filter((n) => { // the newest few of each rarity
    const r = TIER_NAMES.find((t) => OF[t].includes(n));
    return r && n !== 'Candy Cane' && (counts[r] = (counts[r] || 0) + 1) <= NO_REPEAT;
  }).reverse();
}

let soft = null;
export function softGlow() {
  if (soft) return soft;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 1, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  soft = new THREE.CanvasTexture(c); soft.colorSpace = THREE.SRGBColorSpace;
  return soft;
}

// The glow of something lying on the ground, like Fortnite's loot: a soft column of light in the rarity's colour rising behind the item with sparks drifting up through it.
// Its origin is the ground under the item. One material per rarity, all sharing a clock.
const clock = { value: 0 }, glows = new Map();
const tick = () => { clock.value = (performance.now() / 1000) % 1000; };
const BEAM_W = 1.5, BEAM_H = 1.65;
const beamGeo = new THREE.PlaneGeometry(BEAM_W, BEAM_H).translate(0, BEAM_H / 2, 0);
beamGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, BEAM_H / 2, 0), 1.7); // it turns to the player, so all round
const glowMat = (color, vertexShader, body, extra) => new THREE.ShaderMaterial({
  uniforms: { tint: { value: new THREE.Color(color) }, time: clock }, vertexShader, transparent: true, depthWrite: false, ...extra,
  fragmentShader: `uniform vec3 tint; uniform float time; varying vec2 vUv;
    float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
    void main() { vec3 color = tint; float alpha = 0.0; ${body}
      gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
// Stands upright, turns to the camera and sits a little behind the item, so it never cuts through it.
const BEAM_VERTEX = `varying vec2 vUv;
  void main() { vUv = uv;
    vec3 foot = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float size = length(modelMatrix[0].xyz);
    vec3 away = foot - cameraPosition; away.y = 0.0; away = normalize(away + vec3(0.0, 0.0, 0.0001));
    vec3 side = vec3(-away.z, 0.0, away.x);
    vec3 at = foot + (side * position.x + vec3(0.0, position.y, 0.0) + away * 0.5) * size;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0); }`;
const BEAM = `
  float x = vUv.x * 2.0 - 1.0, y = vUv.y;
  float column = 1.0 - smoothstep(0.12, 0.62 + y * 0.2, abs(x));
  float rays = 0.72 + 0.28 * sin(x * 11.0 + time * 0.8) * sin(x * 19.0 - time * 1.15);
  alpha = column * rays * pow(1.0 - y, 1.5) * 0.36;
  vec2 d = vec2(x * 0.75, (y - 0.42) * 1.65);
  alpha += exp(-dot(d, d) * 9.0) * 0.26;
  alpha *= smoothstep(0.0, 0.1, y) * (1.0 - smoothstep(0.75, 1.0, abs(x)));
  for (int i = 0; i < 8; i++) {
    float n = float(i) + 1.0, up = fract(time * (0.16 + 0.14 * hash(n)) + hash(n + 20.0));
    float sx = (hash(n + 40.0) - 0.5) * 1.25 + sin(time * 1.3 + n * 2.0) * 0.05;
    float far = length(vec2((x - sx) * 0.75, (y - up) * 1.65)), r = 0.014 + 0.014 * hash(n + 60.0);
    float spark = (1.0 - smoothstep(r * 0.5, r, far)) * smoothstep(0.0, 0.12, up) * (1.0 - smoothstep(0.65, 0.95, up));
    alpha = max(alpha, spark * 0.7); color = mix(color, tint * 1.15, spark);
  }`;
// The parts of the Workshop Key (and the key itself) are no loot: they shine pure white, with slowly turning rays, a
// bright heart and twinkling stars. A pale blue fringe keeps the white visible against the snow.
const PARTS = new Set(['s3', 's4', 's6', 's7', 'b:Golden Gumdrop', 'b:Marshmallow', 'b:Big Marshmallow']);
const PART = { color: '#ffffff' };
const PART_BEAM = `
  float x = vUv.x * 2.0 - 1.0, y = vUv.y;
  vec2 d = vec2(x * 0.75, (y - 0.2) * 1.65); // its heart right on the item
  float r = length(d), a = atan(d.y, d.x), pulse = 0.88 + 0.12 * sin(time * 2.4);
  float star = pow(0.5 + 0.5 * sin(a * 7.0 + time * 0.55), 3.0) + 0.6 * pow(0.5 + 0.5 * sin(a * 5.0 - time * 0.4 + 1.0), 4.0);
  alpha = exp(-r * r * 11.0) * 0.8 * pulse;
  alpha += star * (1.0 - smoothstep(0.1, 0.58, r)) * 0.38 * pulse;
  alpha += (1.0 - smoothstep(0.02, 0.3, abs(x))) * pow(1.0 - y, 1.2) * 0.4;
  color = mix(vec3(0.5, 0.78, 1.0), tint, smoothstep(0.08, 0.5, alpha));
  alpha *= smoothstep(0.0, 0.08, y) * (1.0 - smoothstep(0.7, 1.0, abs(x))) * (1.0 - smoothstep(0.85, 1.0, y));
  for (int i = 0; i < 7; i++) {
    float n = float(i) + 1.0, up = fract(time * (0.1 + 0.1 * hash(n)) + hash(n + 20.0));
    vec2 s = abs(vec2((x - (hash(n + 40.0) - 0.5) * 1.2) * 0.75, (y - up) * 1.65));
    float size = 0.05 * (0.55 + 0.45 * sin(time * 5.0 + n * 2.3)) * smoothstep(0.0, 0.15, up) * (1.0 - smoothstep(0.7, 0.95, up));
    float twinkle = 1.0 - smoothstep(0.6, 1.0, (sqrt(s.x) + sqrt(s.y)) / sqrt(size + 0.0001));
    alpha = max(alpha, twinkle * 0.95); color = mix(color, tint, twinkle);
  }`;
export function groundGlow(id) {
  const r = PARTS.has(id) ? PART : rarityOf(id);
  if (!r) return null;
  if (!glows.has(r)) glows.set(r, glowMat(r.color, BEAM_VERTEX, r === PART ? PART_BEAM : BEAM, { side: THREE.DoubleSide }));
  const g = new THREE.Group(), b = new THREE.Mesh(beamGeo, glows.get(r));
  b.renderOrder = -1; b.onBeforeRender = tick;
  b.scale.setScalar(r === PART ? 0.85 : 0.62);
  g.add(b);
  return g;
}
