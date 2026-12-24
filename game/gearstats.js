import { rarityOf } from './rarity.js'; // (they import each other: only use it inside functions)

// What each piece of clothing does for the player's stats while it's worn. The rarer it is, the more points it gives:
// common 2, uncommon 4, rare 6, epic 9, legendary 13, mythic 18, with any attack speed on top of that.
const GEAR = {
  // Coats
  'Wife Beater': { strength: 2, attackSpeed: 1 },
  'Puffer Jacket': { defense: 3, stamina: 2, attackSpeed: 1 },
  'Gray Coat': { defense: 4, jump: 2 },
  'Suit Jacket': { jump: 6, accuracy: 3, attackSpeed: 3 },
  'Purple Coat': { jump: 4, luck: 3, defense: 2 },
  'Christmas Sweater': { stamina: 6, luck: 4, jump: 3, attackSpeed: 4 },
  "Santa's Coat": { defense: 18, strength: 16, stamina: 14, attackSpeed: 12 },
  // Hats
  'Green Beanie': { stamina: 2 },
  'Sports Cap': { speed: 2, stamina: 2, attackSpeed: 2 },
  'Bowler Hat': { jump: 3, accuracy: 3, attackSpeed: 2 },
  'Trapper Hat': { accuracy: 5, defense: 4, attackSpeed: 3 },
  'Top Hat': { jump: 6, luck: 4, critical: 3, attackSpeed: 3 },
  "Santa's Hat": { luck: 16, jump: 14, speed: 14, critical: 10, attackSpeed: 12 },
  // Mitts
  'Gray Mittens': { defense: 2, attackSpeed: 1 },
  'Red Mittens': { strength: 3, stamina: 1, attackSpeed: 2 },
  'Baking Mitts': { defense: 4, attackSpeed: 2 },
  'Blue Gloves': { accuracy: 3, speed: 3, attackSpeed: 3 },
  'Leather Gloves': { strength: 5, critical: 4, attackSpeed: 4 },
  'Golden Gloves': { luck: 5, strength: 4, critical: 4, attackSpeed: 5 },
  // Scarves
  'Black Scarf': { speed: 2, attackSpeed: 1 },
  'Blue Scarf': { speed: 4, attackSpeed: 2 },
  'Purple Scarf': { jump: 3, luck: 3, attackSpeed: 2 },
  Wreath: { luck: 4, jump: 2, attackSpeed: 2 },
  Shiesty: { critical: 5, speed: 4, attackSpeed: 4 },
  'Red Cape': { strength: 6, jump: 5, speed: 2, attackSpeed: 4 },
};
// What drinking each potion does. Without `seconds` it's for good; `poison` is health lost each second meanwhile.
export const POTIONS = {
  // heal: health given back straight away when drunk.
  'Hot Cocoa Potion': { stats: { strength: 2, attackSpeed: 2, critical: 1 }, heal: 25 },
  'Eggnog Potion': { stats: { stamina: 2, luck: 2 }, heal: 20 },
  'Carrot Juice Potion': { stats: { speed: 3, jump: 3, accuracy: 3 }, heal: 40 },
  'Big Pot Shield Potion': { stats: { health: 10, defense: 2 }, heal: 30 },
  'Pure Red 40 Potion': { stats: { strength: 20 }, seconds: 10, poison: 2 },
};
export const gearBoosts = (name) => (Object.hasOwn(GEAR, name) ? GEAR[name] : null);
// Combining two of the same piece levels it up (1 to 10), and the rarer it is, the more it grows.
// Clothing grants most of its listed value so armor helps without overwhelming the player's base stats.
export const MAX_LEVEL = 10;
// Every piece keeps its own level. One above level 1 carries it in its inventory id: 'b:Puffer Jacket#4'.
export const plainId = (id) => (id ? id.split('#')[0] : id);
export const pieceLevel = (id) => Math.min(MAX_LEVEL, Math.max(1, parseInt(id?.split('#')[1], 10) || 1));
export const withLevel = (id, level) => (level > 1 ? `${plainId(id)}#${Math.min(MAX_LEVEL, level)}` : plainId(id));
// How many times its level 1 boosts a piece gives at the top level. Common gear tops out low, better gear gets really strong.
const TOP = { Common: 3, Uncommon: 3.3, Rare: 3.7, Epic: 4.2, Legendary: 4.8 };
// One of a kind, from beating Santa: no levels, and they give their full listed boosts.
const UNIQUE = new Set(["Santa's Coat", "Santa's Hat"]);
export function levelBoosts(name, level = 1) {
  const base = gearBoosts(name);
  if (!base) return null;
  const k = UNIQUE.has(name) ? 1 : 0.8 * (1 + ((TOP[rarityOf('b:' + name)?.name] ?? 3) - 1) * steps(level) / (MAX_LEVEL - 1)), out = {};
  for (const [stat, n] of Object.entries(base)) out[stat] = Math.round(n * k);
  return out;
}

// Weapons level up by combining too: each level adds 15% damage and 5% attack speed (guns also reload that much faster).
// Things that are thrown and used up, and potions, have no levels. weapons.js fills this in.
const weapons = {};
export function setWeapons(defs) { for (const [name, d] of Object.entries(defs)) if (d.damage && d.ammo !== true) weapons[name] = d; } // a gun's `ammo` is a name; `true` means it is thrown itself
const steps = (level) => Math.min(MAX_LEVEL, Math.max(1, level)) - 1;
export const weaponDamage = (name, level = 1) => (weapons[name]?.damage ?? 0) * (1 + 0.15 * steps(level));
export const weaponSpeed = (level = 1) => 1 + 0.05 * steps(level);
export const canLevel = (name) => (Object.hasOwn(GEAR, name) && !UNIQUE.has(name)) || Object.hasOwn(weapons, name);
// What the inventory says about a weapon, or null: its damage, and how many attacks it makes in a second.
export function weaponStats(name, level = 1) {
  const d = Object.hasOwn(weapons, name) ? weapons[name] : null;
  if (!d) return null;
  const every = d.mag === 1 ? d.reload : d.cool; // with a single shot it is the reload that counts
  return { damage: +weaponDamage(name, level).toFixed(1), rate: +(weaponSpeed(level) / every).toFixed(2) };
}

// The stats as they are now, clothes included (hud.js keeps them up to date). 10 is ordinary.
export const liveStats = {};
const extra = (name) => (liveStats[name] ?? 10) - 10;
const scale = (name, per) => Math.max(0.2, 1 + extra(name) * per);
export const statEffects = {
  speed: () => scale('speed', 0.03), // walking and running
  jump: () => scale('jump', 0.03), // ordinary jumps are low; Jump gear adds back more per point
  damage: () => scale('strength', 0.05), // dealt
  attackSpeed: () => scale('attackSpeed', 0.045), // swinging, throwing, shooting and reloading
  // Ordinary Accuracy (10) leaves normal weapon spread. Extra points noticeably tighten it,
  // without turning ordinary weapons into a perfectly accurate scoped sniper.
  accuracySpread: () => Math.max(0.2, Math.min(2, 2 - (liveStats.accuracy ?? 10) / 10)),
  hurt: () => 1 / scale('defense', 0.05), // taken
  critTimes: () => 2 * scale('accuracy', 0.05), // how many times harder a critical hit is
  healing: () => Math.max(0, extra('stamina')) * 0.06, // health back each second
  // Dropped by whoever is beaten: anywhere from next to nothing to about n, more with Luck. Big ones (6 and up) always drop some.
  coins: (n) => Math.max(n >= 6 ? 2 : 0, Math.floor(n * (0.1 + Math.random() * 0.85) * scale('luck', 0.08) + Math.random())),
  luck: () => Math.max(0, extra('luck')) * 0.06, // better things in presents
};
