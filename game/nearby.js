// Speed: solid things sorted into squares of the map, so a collision check only looks at the few that are close by
// instead of every one in the world. `list` must never change afterwards. `where(item)` gives [x, z, reach].
// Returns near(x, z): the ones that something at x, z could be touching, in the same order as in the list.
// PAD covers the size of whatever is asking plus how far it can get pushed along the way.
const CELL = 4, PAD = 2.5, NONE = [];
export function nearby(list, where) {
  const cells = new Map(), key = (i, j) => (i + 500) * 1000 + j + 500;
  for (const item of list) {
    const [x, z, reach] = where(item), r = reach + PAD;
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) {
      for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
        const k = key(i, j), c = cells.get(k);
        if (c) c.push(item); else cells.set(k, [item]);
      }
    }
  }
  const near = (x, z) => cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || NONE;
  near.size = list.length; // add something to the list later and it has to be sorted again
  return near;
}
