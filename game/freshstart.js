// The player starts over with only a few carrots and Jebediah's nose. Everything they carried, wore,
// levelled up or did up in the globe is dropped from the save, so each part of the game begins as it would in a new one.
// The town below, the music and the drawings stay.
export const START = 2; // raise it to do the same again

const GONE = [
  // Carried and worn
  'inventoryOpen', 'gearLevels', 'health', 'maxHealth', 'stats', 'slot', 'invLayout', 'invStacks', 'wornPack', 'worn', 'weaponCounts', 'clothes',
  'eggnogT', 'carrotJuiceT', 'pureRed40T', 'gunAmmo', 'gunReloading', 'gunReloadT', 'sticks', 'candyCanes', 'lootSeen', 'chocolateCoins',
  'coinsLying', 'coinsInside', 'scrapsLying', 'scrapsInside', 'thrown', 'wrappingPaper', 'wrappingDone', 'yetiString', 'yetiStringLong', 'yetiTooth', 'yetiTied', 'fannyPack', 'gingerHammerHas',
  'goldenGumdropHeld', 'gnomePad',
  // Done up in the globe
  'gardenPlaced', 'gardenTabletRead', 'keyForge', 'treeGateOpen', 'treeChests', 'parkChest', 'giftChests', 'wildChests', 'wildRefill', 'wildFree', 'starterGift', 'bakeryMallows',
  'goldenGumdropTaken', 'gingerCaseBroken', 'gingerChests', 'gingerHammerIn', 'gingerFolkAngry', 'gingerFolkDead', 'gingerFolkGuards', 'gnomeConsoleOff',
  'gnomeUpset', 'gnomeChase', 'gnomeDead', 'yetiAngry', 'yetiChasesOutside', 'yetiFury', 'jimboQuest', 'elfStareSeen', 'elvesCalm',
  'dinnerT', 'santaAngry', 'santaFight', 'santaLeft', 'santaDefeatMorning', 'jimboFreed', 'dead',
];

export const needsFreshStart = (s) => !!s && s.ladderRestart !== START;

export function freshStart(s) {
  if (!needsFreshStart(s)) return s;
  const out = { ...s };
  for (const k of GONE) delete out[k];
  if (Array.isArray(s.dialogue?.met)) out.dialogue = { ...s.dialogue, met: s.dialogue.met.filter((n) => n !== 'Cookie Joe') };
  return Object.assign(out, {
    carrots: 3, jebCarrot: true, noseTaken: true, jebAsked: true,
    workshopKey: { has: false, unlocked: false }, hadKey: false, hasSword: false, hadSword: false,
  });
}
