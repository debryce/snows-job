// Health bar (bottom left) and hotbar (bottom middle).
import { createPlayerView } from './playerview.js';
import { clothesSlot } from './clothes.js';
import { canLevel, weaponStats, levelBoosts, liveStats, MAX_LEVEL, POTIONS, plainId, pieceLevel, withLevel } from './gearstats.js';
import { playWear, playCombine, playItemPickup } from './sound.js';
import { shownName, rarityOf, AMMO_FOR } from './rarity.js';

const SLOTS = 9;

export function createHud(saved) {
  let maxHealth = Number.isFinite(saved?.maxHealth) ? Math.max(100, saved.maxHealth) : 100; // carrot juice raises it for good
  let health = Number.isFinite(saved?.health) ? Math.max(0, Math.min(maxHealth, saved.health)) : maxHealth;
  const boosts = {}; // stat -> extra points for a little while (a potion)
  let stamina = Number.isFinite(saved?.staminaEnergy) ? Math.max(0, saved.staminaEnergy) : 125;
  let selected = Number.isInteger(saved?.slot) && saved.slot >= 0 && saved.slot < SLOTS ? saved.slot : 0;
  const STAT_DEFAULTS = { speed: 10, strength: 10, defense: 10, stamina: 10, luck: 10, jump: 10, accuracy: 10, attackSpeed: 10, critical: 5 };
  const statLabel = (name) => name[0].toUpperCase() + name.slice(1).replace(/[A-Z]/g, ' $&');
  const stats = Object.fromEntries(Object.entries(STAT_DEFAULTS).map(([name, fallback]) => [name,
    Number.isFinite(saved?.stats?.[name]) ? saved.stats[name] : fallback]));

  const style = document.createElement('style');
  style.textContent = `
    .hud { position: fixed; pointer-events: none; user-select: none; font: bold 13px sans-serif; }
    .hud-health { left: 50%; bottom: 86px; transform: translateX(-50%); width: 472px; height: 13px;
      background: rgba(0,0,0,0.45); border-radius: 4px; overflow: hidden; }
    .hud-health-fill { height: 100%; background: linear-gradient(#5ee35e, #1f9c2a); transition: width 0.2s; }
    .hud-health-text { display: none; }
    .hud-stamina { left:50%; bottom:103px; transform:translateX(-50%); width:472px; height:9px;
      background:rgba(0,0,0,.45); border-radius:3px; overflow:hidden; }
    .hud-stamina-fill { height:100%; background:linear-gradient(#67c8ff,#1977cf); transition:width .12s; }
    .hud-hotbar { left: 50%; bottom: 20px; transform: translateX(-50%); display: flex; gap: 4px; padding: 4px;
      background: rgba(0,0,0,0.4); border-radius: 6px; }
    .hud-slot { width: 48px; height: 48px; border: 2px solid rgba(255,255,255,0.35); border-radius: 4px;
      background: rgba(60,60,60,0.5); position: relative; box-sizing: border-box; }
    .hud-slot img { position:absolute; inset:4px; width:calc(100% - 8px); height:calc(100% - 8px); object-fit:contain; }
    .hud-slot b { position:absolute; right:3px; bottom:1px; color:white; font-size:14px; text-shadow:0 1px 2px black; z-index:1; }
    .hud-slot.sel { border: 3px solid white; background: rgba(110,110,110,0.6); }
    .hud-cross { left: 50%; top: 50%; width: 20px; height: 20px; transform: translate(-50%, -50%); }
    .hud-cross i { position: absolute; background: white; box-shadow: 0 0 0 1px rgba(0,0,0,0.6); }
    .hud-cross i:nth-child(1) { left: 9px; top: 0; width: 2px; height: 6px; }
    .hud-cross i:nth-child(2) { left: 9px; bottom: 0; width: 2px; height: 6px; }
    .hud-cross i:nth-child(3) { top: 9px; left: 0; width: 6px; height: 2px; }
    .hud-cross i:nth-child(4) { top: 9px; right: 0; width: 6px; height: 2px; }
    .hud-ammo { right: 30px; bottom: 80px; color: white; font-size: 28px; text-shadow: 0 2px 4px black; }
    .hud-slot span { position: absolute; left: 4px; top: 2px; color: rgba(255,255,255,0.8); font-size: 11px; text-shadow:0 1px 2px black; z-index:1; }
    .inventory-shade { position:fixed; inset:0; z-index:40; display:none; align-items:center; justify-content:center;
      background:rgba(8,10,14,.72); font-family:"Trebuchet MS",sans-serif; color:white; user-select:none; }
    .inventory-panel { padding:20px 24px; border:3px solid #d8b36a; border-radius:12px;
      background:linear-gradient(#4b2f20,#251711); box-shadow:0 16px 60px #000; }
    .inventory-title { font-size:25px; font-weight:bold; margin-bottom:12px; }
    .inventory-grid { display:grid; grid-template-columns:repeat(9,56px); gap:4px; justify-content:center; }
    .inv-me { width:min(305px,38vh); height:min(305px,38vh); margin:0 auto; box-sizing:border-box; border:2px solid #1d120c;
      border-right-color:#a07850; border-bottom-color:#a07850; background:radial-gradient(circle at 50% 45%,#3d5068,#10151d); }
    .inv-me canvas { display:block; width:100%; height:100%; }
    .inv-paperdoll { position:relative; width:760px; min-height:328px; margin:0 auto 28px; display:flex; align-items:center; justify-content:center; }
    .inv-stats { position:absolute; left:0; top:50%; transform:translateY(-50%); width:162px; padding:12px 14px;
      box-sizing:border-box; border:2px solid #1d120c; border-right-color:#a07850; border-bottom-color:#a07850;
      background:rgba(49,29,20,.78); color:#ead9bd; }
    .inv-stats-title { margin-bottom:8px; padding-bottom:6px; border-bottom:1px solid #8e6949; color:white; font-size:16px; font-weight:bold; }
    .inv-stat { display:flex; justify-content:space-between; gap:12px; padding:2.5px 0; font-size:13px; }
    .inv-stat b { color:white; }
    .inv-stat b i { margin-right:6px; color:#7be36a; font-style:normal; font-size:11px; }
    .inv-tip div { color:#7be36a; font-size:12px; line-height:1.35; }
    .inv-armor { position:absolute; right:112px; top:50%; transform:translateY(-50%); display:grid; gap:10px; }
    .inv-armor-item { display:grid; justify-items:center; gap:3px; color:#dbc8ad; font:bold 10px "Trebuchet MS",sans-serif;
      text-shadow:0 1px 2px #1d120c; }
    .inv-armor-slot { width:46px; height:46px; box-sizing:border-box; border:2px solid #1d120c; border-right-color:#a07850;
      border-bottom-color:#a07850; background:#5b3d2b; color:#dbc8ad; display:flex; align-items:center; justify-content:center;
      text-shadow:0 1px 2px #1d120c; }
    .inv-armor-slot svg { width:34px; height:34px; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; }
    .inv-wear { position:absolute; right:12px; top:50%; transform:translateY(-50%); width:64px; text-align:center; }
    .inv-armor-slot { position:relative; cursor:pointer; }
    .inv-armor-slot:hover { background:#8a6446; }
    .inv-armor-slot img { position:absolute; inset:3px; width:calc(100% - 6px); height:calc(100% - 6px); object-fit:contain; pointer-events:none; }
    .inventory-gap { height:14px; }
    .inv-cell { width:56px; height:56px; position:relative; box-sizing:border-box; border:2px solid #1d120c;
      border-right-color:#a07850; border-bottom-color:#a07850; background:#6b4a33; cursor:pointer; }
    .inv-cell:hover { background:#8a6446; }
    .inv-cell img, .inv-cursor img { position:absolute; inset:5px; width:calc(100% - 10px); height:calc(100% - 10px); object-fit:contain; pointer-events:none; }
    .inv-lvl { position:absolute; text-decoration:none; left:3px; bottom:1px; color:#ffd76a; font:bold 10px "Trebuchet MS",sans-serif; text-shadow:0 1px 2px black; pointer-events:none; }
    .inv-center { display:flex; flex-direction:column; align-items:center; gap:8px; margin-top:-14px; }
    .inv-center .inv-me { width:min(270px,32vh); height:min(270px,32vh); }
    .inv-combine { display:grid; margin-top:14px; justify-items:center; gap:3px; color:#dbc8ad; font:bold 11px "Trebuchet MS",sans-serif; text-shadow:0 1px 2px #1d120c; letter-spacing:1px; }
    .inv-combine-row { display:flex; align-items:center; gap:8px; font-size:22px; color:#d8b36a; }
    .inv-combine-row .inv-armor-slot.done { border-color:#d8b36a; }
    .inv-cell b, .inv-cursor b { position:absolute; right:3px; bottom:1px; color:white; font-size:14px; text-shadow:0 1px 2px black; pointer-events:none; }
    .inv-cursor { position:fixed; width:56px; height:56px; z-index:42; pointer-events:none; transform:translate(-50%,-50%); }
    .inv-tip { position:fixed; z-index:43; pointer-events:none; padding:4px 8px; background:rgba(20,8,30,.94);
      border:2px solid #4a1f8a; border-radius:4px; color:white; font-size:14px; white-space:nowrap; display:none; }
  `;
  document.head.append(style);

  const bar = document.createElement('div');
  bar.className = 'hud hud-health';
  const fill = document.createElement('div');
  fill.className = 'hud-health-fill';
  const text = document.createElement('div');
  text.className = 'hud-health-text';
  bar.append(fill, text);

  const staminaBar = document.createElement('div');
  staminaBar.className = 'hud hud-stamina';
  const staminaFill = document.createElement('div');
  staminaFill.className = 'hud-stamina-fill';
  staminaBar.append(staminaFill);

  const hotbar = document.createElement('div');
  hotbar.className = 'hud hud-hotbar';
  const slots = [];
  for (let i = 0; i < SLOTS; i++) {
    const s = document.createElement('div');
    s.className = 'hud-slot';
    hotbar.append(s);
    slots.push(s);
  }
  const cross = document.createElement('div');
  cross.className = 'hud hud-cross';
  cross.innerHTML = '<i></i><i></i><i></i><i></i>';
  const ammo = document.createElement('div');
  ammo.className = 'hud hud-ammo';
  // Name of the selected item, shown above the hotbar for a moment when it changes.
  const names = new Array(SLOTS).fill('');
  const label = document.createElement('div');
  label.className = 'hud';
  label.style.cssText = 'left:50%;bottom:116px;transform:translateX(-50%);color:white;font-size:18px;text-shadow:0 2px 4px black;opacity:0;transition:opacity 0.4s;white-space:nowrap';
  let labelTimer = 0;
  const flashName = () => {
    label.textContent = fullName(infoOf(idAt(selected), amounts[selected]));
    const rarity = rarityOf('b:' + nameAt(selected));
    if (rarity) { const r = document.createElement('span'); r.style.color = rarity.color; r.textContent = ` (${rarity.name})`; label.append(r); }
    label.style.opacity = nameAt(selected) ? '1' : '0';
    clearTimeout(labelTimer);
    labelTimer = setTimeout(() => { label.style.opacity = '0'; }, 2200);
  };
  document.body.append(bar, staminaBar, hotbar, cross, ammo, label);

  // The inventory: a Minecraft-style grid. Every item lives in a position: 0-8 are the hotbar, 9-35 the
  // bag grid above it. Item ids are 's<n>' for the game's fixed item slots and 'b:<name>' for bag-only loot.
  // Click an item to pick it up, click another square to put it down (swapping with what's there).
  // Wearing the fanny pack adds one more row (36-44), just above the hotbar.
  const BASE = 36, FULL = BASE + SLOTS;
  let POS = BASE; // how many squares there are now
  const itemIcon = new Array(SLOTS).fill(''), itemCount = new Array(SLOTS).fill('');
  const bag = new Map();
  let layout = new Array(POS).fill(null);
  for (let i = 0; i < SLOTS; i++) layout[i] = 's' + i;
  let amounts = new Array(POS).fill(0);
  const readLayout = (s) => {
    if (Array.isArray(s?.invLayout) && (s.invLayout.length === BASE || s.invLayout.length === FULL)) layout = s.invLayout.map((v) => (typeof v === 'string' && /^(s[0-8]|b:.+)$/.test(v) ? v : null));
    if (Array.isArray(s?.invStacks) && (s.invStacks.length === BASE || s.invStacks.length === FULL)) amounts = s.invStacks.map((n) => Number.isInteger(n) && n > 0 ? n : 0);
    POS = layout.length;
    amounts = layout.map((_, p) => amounts[p] || 0);
  };
  readLayout(saved);
  // Each piece of clothing and each weapon has its own level (1 to 10), kept in its id (see gearstats.js).
  // Saves from when a level counted for every piece of that name: only one of them keeps it, the worn one first.
  const readLevels = (s) => {
    for (const [name, v] of Object.entries(s?.gearLevels || {})) {
      if (!Number.isInteger(v) || v < 2) continue;
      const id = 'b:' + name, w = WEAR.find((k) => worn[k] === id), p = layout.indexOf(id);
      if (w) worn[w] = withLevel(id, v); else if (p >= 0) layout[p] = withLevel(id, v);
    }
  };
  // The level of the piece in the hand, or else of the best one the player has.
  const levelOf = (name) => {
    const id = 'b:' + name;
    return same(layout[selected], id) ? pieceLevel(layout[selected]) : Math.max(1, ...piecesOf(id));
  };
  const same = (a, b) => !!a && plainId(a) === plainId(b);
  const piecesOf = (id) => [...WEAR.map((w) => worn[w]), ...layout, carry, ...boxes.map((b) => b?.id)].filter((v) => same(v, id)).map(pieceLevel);
  // The level of whatever is being picked up or thrown away right now. Anything else that turns up is level 1.
  let moving = null;
  const fresh = (id) => (moving && same(moving, id) ? moving : id);
  // While the game is still starting, items report in one by one. Until they all have, every saved square is kept
  // exactly as it was, or an item that hasn't loaded yet would lose its place.
  let settled = false;
  const posOf = (id) => layout.findIndex((v) => same(v, id));
  const idAt = (p) => layout[p];
  // Clothes and weapons with levels never stack: every piece has its own square.
  const single = (id) => !!id?.startsWith('b:') && (canLevel(plainId(id).slice(2)) || !!clothesSlot(plainId(id)) || id === 'b:Fanny Pack');
  const stackAt = (l, id) => (single(id) ? -1 : l.indexOf(id));
  const has = (id) => (id?.startsWith('s') ? !!itemIcon[+id.slice(1)] : (bag.get(plainId(id)?.slice(2))?.count || 0) > 0);
  const totalOf = (id) => {
    if (!id) return 0;
    if (id[0] === 's') { const i = +id.slice(1); return itemIcon[i] ? Math.max(1, parseInt(itemCount[i], 10) || 1) : 0; }
    return Math.max(0, bag.get(plainId(id).slice(2))?.count | 0);
  };
  const goals = new Map(); // things collected toward a total: shown as 'have/goal' on the picture and the name
  const fullName = (info) => (goals.has(info?.name) && info.count ? `${shownName(info.name)} ${info.count}` : shownName(info?.name) || '');
  const infoOf = (id, amount = null) => {
    if (!id) return null;
    if (id[0] === 's') { const i = +id.slice(1); const n = amount ?? totalOf(id); return itemIcon[i] ? { icon: itemIcon[i], count: n > 1 ? String(n) : '', name: names[i] } : null; }
    const level = pieceLevel(id); id = plainId(id);
    const it = bag.get(id.slice(2));
    const n = amount ?? it?.count ?? 0;
    return it && it.count > 0 && n > 0 ? { icon: it.icon, count: goals.has(id.slice(2)) ? `${n}/${goals.get(id.slice(2))}` : n > 1 ? String(n) : '', name: id.slice(2), level } : null;
  };
  const fillCell = (cell, info) => {
    cell.replaceChildren();
    if (!info) return;
    const img = document.createElement('img'); img.src = info.icon; cell.append(img);
    if (info.count) { const b = document.createElement('b'); b.textContent = info.count; cell.append(b); }
    if (canLevel(info.name)) { const l = document.createElement('u'); l.className = 'inv-lvl'; l.textContent = `${info.level ?? levelOf(info.name)}/${MAX_LEVEL}`; cell.append(l); }
  };

  const inventory = document.createElement('div');
  inventory.className = 'inventory-shade';
  inventory.innerHTML = '<div class="inventory-panel"><div class="inventory-title">Inventory<span data-day style="float:right;color:#d8b36a"></span></div><div class="inv-paperdoll"><div class="inv-stats"><div class="inv-stats-title">STATS</div>'
    + '<div class="inv-stat"><span>Health</span><b data-stat="health"></b></div>'
    + Object.keys(STAT_DEFAULTS).map((name) => '<div class="inv-stat"><span>' + statLabel(name) + '</span><b data-stat="' + name + '"></b></div>').join('')
    + '</div><div class="inv-armor">'
    + '<div class="inv-armor-item"><span>HAT</span><div class="inv-armor-slot" data-wear="hat"><svg viewBox="0 0 40 40"><circle cx="20" cy="7" r="3.5"/><path d="M9 25c0-9 4-14.5 11-14.5S31 16 31 25M16 25c0-5 1-9 4-14.5 3 5.5 4 9.5 4 14.5M13 29v2M20 29v2M27 29v2"/><rect x="6" y="25" width="28" height="9" rx="3"/></svg></div></div>'
    + '<div class="inv-armor-item"><span>SCARF</span><div class="inv-armor-slot" data-wear="scarf"><svg viewBox="0 0 40 40"><path d="M10 10c6 4 14 4 20 0v8c-6 4-14 4-20 0zM25 20v14l-4-3-4 3V21"/></svg></div></div>'
    + '<div class="inv-armor-item"><span>MITTS</span><div class="inv-armor-slot" data-wear="mitts"><svg viewBox="0 0 40 40"><path d="M15 28C13 25 9 23 7 19c-1.5-3.5 2.5-5.5 4.5-2.5L15 20v-8c0-9 15-9 15 0v16"/><rect x="12.5" y="28" width="20" height="7.5" rx="2.5"/><path d="M18 31v1.5M22.5 31v1.5M27 31v1.5"/></svg></div></div>'
    + '<div class="inv-armor-item"><span>COAT</span><div class="inv-armor-slot" data-wear="coat"><svg viewBox="0 0 40 40"><path d="M15 5L9 8c-2 1-2.6 3-3 5L3.5 28H9l3-11v18.500h16V17l3 11h5.500L34 13c-.4-2-1-4-3-5l-6-3zM15 5l-2 6 7 5 7-5-2-6M20 16v19.500M23.500 20h.01M23.500 25h.01M14.500 29h3M22.500 29h3"/></svg></div></div></div><div class="inv-armor-item inv-wear"><span>FANNY PACK</span><div class="inv-armor-slot" data-wear="pack"></div></div><div class="inv-center"><div class="inv-me"></div><div class="inv-combine"><span>COMBINE</span><div class="inv-combine-row">'
    + '<div class="inv-armor-slot" data-combine="0"></div><span>+</span><div class="inv-armor-slot" data-combine="1"></div><span>&#10132;</span><div class="inv-armor-slot done" data-combine="2"></div>'
    + '</div></div></div></div><div class="inventory-grid inv-main"></div>'
    + '<div class="inventory-gap"></div><div class="inventory-grid inv-bar"></div></div>';
  document.body.append(inventory);
  const renderStats = () => {
    inventory.querySelector('[data-stat="health"]').textContent = `${Math.round(health)} / ${maxHealth}`;
    // Everything being worn adds its boosts on top of the player's own stats.
    const plus = { ...boosts };
    for (const w of WEAR) for (const [name, n] of Object.entries(levelBoosts(infoOf(worn[w])?.name, pieceLevel(worn[w])) || {})) plus[name] = (plus[name] || 0) + n;
    for (const [name, value] of Object.entries(stats)) {
      const total = value + (plus[name] || 0), unit = name === 'critical' ? '%' : '';
      liveStats[name] = total;
      const el = inventory.querySelector(`[data-stat="${name}"]`);
      el.textContent = total + unit;
      if (plus[name]) { const up = document.createElement('i'); up.textContent = `+${plus[name]}`; el.prepend(up); }
    }
  };
  // The slots for wearing things: each only takes its own kind, and what's in them shows on the player.
  const PACK = 'b:Fanny Pack', WEAR = ['pack', 'hat', 'scarf', 'mitts', 'coat'];
  const slotFor = (id) => (id === PACK ? 'pack' : clothesSlot(plainId(id)));
  const worn = {}; // slot -> item id
  const isWorn = (id) => !!id && WEAR.some((w) => same(worn[w], id));
  const readWorn = (s) => {
    for (const w of WEAR) { const id = w === 'pack' ? (s?.wornPack === true ? PACK : null) : s?.worn?.[w]; worn[w] = typeof id === 'string' && slotFor(id) === w ? id : null; }
    layout = layout.map((v, p) => (isWorn(v) && !amounts[p] ? null : v)); // another one of the same keeps its square
  };
  readWorn(saved);
  readLevels(saved);
  const wearSlots = {}, wearOutlines = {};
  for (const w of WEAR) wearSlots[w] = inventory.querySelector(`[data-wear="${w}"]`);
  wearOutlines.pack = '<svg viewBox="0 0 40 40"><path d="M7 21C4 7 36 7 33 21M6 25c0-5 6-7 14-7s14 2 14 7-6 8-14 8S6 30 6 25zM11 24c4-3 14-3 18 0M27 23v5"/></svg>';
  const renderWorn = () => {
    for (const w of WEAR) {
      const info = infoOf(worn[w]);
      if (info) fillCell(wearSlots[w], info); else wearSlots[w].innerHTML = wearOutlines[w];
      if (w === 'pack') playerView.setFannyPack(!!info); else playerView.setClothes(w, info ? info.name : null);
    }
  };
  for (const w of WEAR) wearOutlines[w] ??= wearSlots[w].innerHTML;
  const playerView = createPlayerView(inventory.querySelector('.inv-me'));
  const tip = document.createElement('div'); tip.className = 'inv-tip';
  const cursor = document.createElement('div'); cursor.className = 'inv-cursor';
  document.body.append(tip, cursor);
  const cells = [];
  const mainGrid = inventory.querySelector('.inv-main'), barGrid = inventory.querySelector('.inv-bar');
  for (let p = 0; p < FULL; p++) {
    const c = document.createElement('div'); c.className = 'inv-cell'; c.dataset.p = p;
    (p < SLOTS ? barGrid : mainGrid).append(c);
    cells[p] = c;
  }
  // Moves what's in the fanny pack's row into the ordinary squares. False (and nothing moves) if it needs more room than
  // there is, keeping `spare` squares free as well.
  const emptyPackRow = (spare = 0) => {
    const from = [], free = [];
    for (let p = 0; p < BASE; p++) if (!has(layout[p])) free.push(p);
    for (let p = BASE; p < POS; p++) if (has(layout[p]) && amounts[p] > 0) from.push(p);
    const joins = (p) => (single(layout[p]) ? -1 : layout.findIndex((v, i) => i < BASE && v === layout[p]));
    const moving = new Set(from.filter((p) => joins(p) < 0).map((p) => (single(layout[p]) ? p : layout[p])));
    if (moving.size + spare > free.length) return false;
    for (const p of from) {
      let q = joins(p);
      if (q >= 0) amounts[q] += amounts[p]; else { q = free.shift(); layout[q] = layout[p]; amounts[q] = amounts[p]; }
      layout[p] = null; amounts[p] = 0;
    }
    return true;
  };
  const fitPack = () => {
    const wearing = settled ? has(worn.pack) : !!worn.pack;
    if (wearing && POS < FULL) { while (layout.length < FULL) { layout.push(null); amounts.push(0); } POS = FULL; }
    // If the pack is lost while everything is full, its row stays until there's room, so nothing disappears.
    else if (!wearing && settled && POS > BASE && emptyPackRow()) { layout.length = amounts.length = POS = BASE; }
    for (let p = BASE; p < FULL; p++) cells[p].style.display = p < POS ? '' : 'none';
  };
  // It only comes off when its row's things, and the pack itself, fit in the rest of the inventory.
  const packStuck = (w) => {
    if (w !== 'pack' || !has(worn.pack) || emptyPackRow(1)) return false;
    tip.textContent = 'Make some room first'; tip.style.borderColor = ''; tip.style.display = 'block';
    return true;
  };
  // The combine boxes: two of the same piece of clothing or weapon in, one a level higher out.
  const boxes = [null, null], combineSlots = [0, 1, 2].map((i) => inventory.querySelector(`[data-combine="${i}"]`));
  const inBox = (id) => boxes.some((b) => same(b?.id, id));
  const combineResult = () => {
    const [a, b] = boxes;
    if (!a || !b || !same(a.id, b.id) || !canLevel(plainId(a.id).slice(2))) return null;
    // Levels add up: a 2 and a 2 make a 4, a 2 and a 1 make a 3.
    const la = pieceLevel(a.id), lb = pieceLevel(b.id), level = Math.min(MAX_LEVEL, la + lb);
    return la < MAX_LEVEL && lb < MAX_LEVEL ? { id: withLevel(a.id, level), level } : null;
  };
  const combineInfo = (i) => {
    if (i < 2) return boxes[i] ? infoOf(boxes[i].id, boxes[i].n) : null;
    const r = combineResult();
    return r ? infoOf(r.id, 1) : null;
  };
  let onUse = null; // (item id, count) used up by combining
  let hoverC = -1;
  const unbox = () => { // the boxes' contents go back into the inventory
    boxes.forEach((b, i) => {
      if (!b) return;
      boxes[i] = null;
      let p = stackAt(layout, b.id); if (p < 0) p = layout.indexOf(null);
      if (p >= 0) { if (layout[p] === b.id) amounts[p] += b.n; else { layout[p] = b.id; amounts[p] = b.n; } }
    });
  };
  let onThrow = null; // (item id, exact count) when something is thrown out from the open inventory
  let inventoryOpen = false, carry = null, carryCount = 0, carryFrom = -1, hoverP = -1, hoverW = null;
  const showTip = () => {
    const info = carry ? null : hoverC >= 0 ? combineInfo(hoverC) : hoverW ? infoOf(worn[hoverW]) : hoverP >= 0 ? infoOf(idAt(hoverP), amounts[hoverP]) : null;
    tip.style.display = info?.name ? 'block' : 'none';
    if (!info?.name) return;
    tip.textContent = fullName(info);
    const boosts = levelBoosts(info.name, info.level ?? levelOf(info.name));
    const rarity = rarityOf('b:' + info.name);
    tip.style.borderColor = rarity?.color || '';
    if (rarity) { const line = document.createElement('div'); line.style.color = rarity.color; line.textContent = rarity.name; tip.append(line); }
    if (AMMO_FOR[info.name]) { const line = document.createElement('div'); line.style.color = '#9fd8ff'; line.textContent = `Ammo for the ${AMMO_FOR[info.name]}`; tip.append(line); }
    if (canLevel(info.name)) { const line = document.createElement('div'); line.style.color = '#ffd76a'; line.textContent = `Level ${info.level ?? levelOf(info.name)}/${MAX_LEVEL}`; tip.append(line); }
    for (const [name, n] of Object.entries(boosts || {})) {
      const line = document.createElement('div'); line.textContent = `+${n}${name === 'critical' ? '%' : ''} ${statLabel(name)}`; tip.append(line);
    }
    const weapon = weaponStats(info.name, info.level ?? levelOf(info.name));
    if (weapon) for (const text of [`Damage: ${weapon.damage}`, `Attack Speed: ${weapon.rate} per second`]) { const line = document.createElement('div'); line.textContent = text; tip.append(line); }
    const potion = POTIONS[info.name];
    if (potion) {
      const add = (text, color = '') => { const line = document.createElement('div'); line.textContent = text; line.style.color = color; tip.append(line); };
      if (potion.heal) add(`Heals ${potion.heal} Health`, '#7dff8a');
      add(potion.seconds ? `Lasts ${potion.seconds} seconds` : 'Permanent when you drink it', '#ffd76a');
      for (const [name, n] of Object.entries(potion.stats)) add(`+${n}${name === 'critical' ? '%' : ''} ${name === 'health' ? 'Max Health' : statLabel(name)}`);
      if (potion.poison) add(`Poison: -${potion.poison} Health every second`, '#ff6b6b');
    }
  };
  // Any item total going up once the game is running means something was picked up: swoosh.
  let lastTotals = null;
  const checkPickup = () => {
    if (!settled) return;
    const now = new Map();
    for (let i = 0; i < itemIcon.length; i++) now.set('s' + i, totalOf('s' + i));
    for (const n of bag.keys()) now.set('b:' + n, totalOf('b:' + n));
    if (lastTotals) for (const [id, n] of now) if (id !== 'b:Chocolate Coins' && n > (lastTotals.get(id) || 0)) { playItemPickup(); break; }
    lastTotals = now;
  };
  const refreshInventory = () => {
    checkPickup();
    fitPack();
    // Anything new goes into the first free square, hotbar first; used-up loot leaves the grid.
    if (settled) for (let p = 0; p < POS; p++) { const id = layout[p]; if (id?.startsWith('b:') && bag.has(plainId(id).slice(2)) && !has(id)) { layout[p] = null; amounts[p] = 0; } }
    for (const id of [...itemIcon.map((_, i) => 's' + i), ...[...bag.keys()].map((n) => 'b:' + n)]) {
      if (!has(id) || posOf(id) >= 0 || same(carry, id) || isWorn(id) || inBox(id)) continue;
      let f = layout.indexOf(null);
      if (f < 0 && settled) f = layout.findLastIndex((v) => !has(v)); // a square only kept for an item the player doesn't have
      if (f >= 0) layout[f] = fresh(id);
    }
    // Keep the visible split stacks in sync with the authoritative item total as items are used or picked up.
    const ids = new Set(settled ? layout.filter(Boolean).map(plainId) : []); if (carry) ids.add(plainId(carry)); for (const b of boxes) if (b) ids.add(plainId(b.id));
    if (settled) for (const w of WEAR) if (worn[w] && totalOf(worn[w]) > 1) ids.add(plainId(worn[w]));
    for (const id of ids) {
      if (id[0] === 'b' && !bag.has(id.slice(2))) continue; // still loading: keep its saved square for it
      const ps = layout.map((v, p) => same(v, id) ? p : -1).filter((p) => p >= 0);
      if (ps.length && !isWorn(id) && !inBox(id) && !ps.some((p) => amounts[p] > 0) && !(same(carry, id) && carryCount > 0)) amounts[ps[0]] = totalOf(id);
      let assigned = ps.reduce((n, p) => n + amounts[p], 0) + (same(carry, id) ? carryCount : 0) + boxes.reduce((n, b) => n + (same(b?.id, id) ? b.n : 0), 0) + (isWorn(id) ? 1 : 0);
      let delta = totalOf(id) - assigned;
      // Every new piece of clothing and weapon gets a square of its own.
      while (delta > 0 && single(id)) {
        let f = layout.indexOf(null); if (f < 0 && settled) f = layout.findLastIndex((v) => !has(v));
        if (f < 0) break;
        layout[f] = fresh(id); amounts[f] = 1; ps.push(f); delta--;
      }
      if (delta > 0) {
        if (ps.length) amounts[ps[0]] += delta; else if (same(carry, id)) carryCount += delta;
        else { let f = layout.indexOf(null); if (f >= 0) { layout[f] = id; amounts[f] = delta; ps.push(f); } }
      }
      if (delta < 0) {
        let remove = -delta;
        // Which piece goes: the one being thrown away, or else the lowest level.
        if (single(id)) { const keep = (p) => (layout[p] === moving ? -1 : pieceLevel(layout[p])); ps.sort((a, b) => keep(b) - keep(a) || a - b); }
        if (same(carry, id)) { const n = Math.min(remove, carryCount); carryCount -= n; remove -= n; }
        boxes.forEach((b, i) => { if (same(b?.id, id) && remove) { const n = Math.min(remove, b.n); b.n -= n; remove -= n; if (b.n <= 0) boxes[i] = null; } });
        for (let i = ps.length - 1; i >= 0 && remove; i--) { const p = ps[i], n = Math.min(remove, amounts[p]); amounts[p] -= n; remove -= n; }
      }
      for (const p of ps) if (amounts[p] <= 0) { layout[p] = null; amounts[p] = 0; }
      if (same(carry, id) && carryCount <= 0) { carry = null; carryCount = 0; carryFrom = -1; }
    }
    // Split any stacked clothes out into free squares, one each.
    if (settled) for (let p = 0; p < POS; p++) while (single(layout[p]) && amounts[p] > 1) {
      let f = layout.indexOf(null); if (f < 0) break;
      layout[f] = fresh(plainId(layout[p])); amounts[f] = 1; amounts[p]--;
    }
    for (let p = 0; p < POS; p++) fillCell(cells[p], infoOf(idAt(p), amounts[p]));
    fillCell(cursor, carry ? infoOf(carry, carryCount) : null);
    cursor.style.display = carry ? 'block' : 'none';
    for (let i = 0; i < 3; i++) fillCell(combineSlots[i], combineInfo(i));
    renderBar(); renderWorn(); renderStats(); showTip();
  };
  const placeBagInOpenHotbar = (name, reservedLogical = []) => {
    const id = 'b:' + name;
    if (isWorn(id)) return -1;
    if (posOf(id) >= 0) return posOf(id);
    const reserved = new Set(reservedLogical);
    const p = layout.findIndex((there, i) => i < SLOTS && (settled ? !infoOf(there) : !there)
      && !(there?.startsWith('s') && reserved.has(+there.slice(1))));
    if (p < 0) return -1;
    const displaced = layout[p];
    if (displaced) {
      const spare = layout.indexOf(null, SLOTS);
      if (spare < 0) return -1;
      layout[spare] = displaced; amounts[spare] = amounts[p];
    }
    layout[p] = fresh(id); amounts[p] = 0;
    return p;
  };
  inventory.addEventListener('mousemove', (e) => {
    playerView.look(e.clientX, e.clientY);
    cursor.style.left = e.clientX + 'px'; cursor.style.top = e.clientY + 'px';
    tip.style.left = e.clientX + 16 + 'px'; tip.style.top = e.clientY - 30 + 'px';
    const c = e.target.closest?.('.inv-cell');
    const cb = e.target.closest?.('[data-combine]'); hoverC = cb ? +cb.dataset.combine : -1;
    hoverP = c ? +c.dataset.p : -1; hoverW = e.target.closest?.('[data-wear]')?.dataset.wear || null; showTip();
    if (drag) { if (!(e.buttons & (drag.right ? 2 : 1))) endDrag(); else if (hoverP >= 0) dragOver(hoverP); }
  });
  // Everything below follows Minecraft's inventory: left/right click, shift-click (either button), dragging a held stack
  // over squares, double-click to gather, shift-double-click to move all of a kind, 1-9 over a square, Q and Ctrl+Q.
  // A square counts as empty too when it is only being kept for an item the player doesn't have right now.
  const empty = (p) => !layout[p] || (settled && !has(layout[p]));
  // Shift-click: clothes go straight on (or come off into the bag), anything else jumps between the
  // hotbar and the rest of the inventory, joining a stack of the same thing if there is one.
  const firstFree = (from, to) => { for (let p = from; p < to; p++) if (empty(p)) return p; return -1; };
  const quickMove = (p) => {
    const id = idAt(p);
    if (!infoOf(id, amounts[p])) return;
    const w = slotFor(id);
    if (w && !has(worn[w])) { playWear(); worn[w] = id; layout[p] = null; amounts[p] = 0; return; }
    const [from, to] = p < SLOTS ? [SLOTS, POS] : [0, SLOTS];
    let q = single(id) ? -1 : layout.findIndex((v, i) => i >= from && i < to && i !== p && v === id);
    if (q >= 0) { amounts[q] += amounts[p]; layout[p] = null; amounts[p] = 0; return; }
    q = firstFree(from, to);
    if (q >= 0) { const kept = layout[q]; layout[q] = id; amounts[q] = amounts[p]; layout[p] = kept; amounts[p] = 0; }
  };
  const letGo = () => { if (carryCount <= 0) { carry = null; carryCount = 0; carryFrom = -1; } };
  const clickCell = (p, right) => {
    const there = empty(p) ? null : layout[p];
    if (!carry) {
      if (!infoOf(there, amounts[p])) return;
      carry = there; carryFrom = p;
      if (right && amounts[p] > 1) { carryCount = Math.ceil(amounts[p] / 2); amounts[p] -= carryCount; }
      else { carryCount = amounts[p]; layout[p] = null; amounts[p] = 0; }
    } else if (!there || (there === carry && !single(carry))) { // put down: all of it, or one with the right button
      const n = right ? 1 : carryCount;
      layout[p] = carry; amounts[p] = (there ? amounts[p] : 0) + n; carryCount -= n; letGo();
    } else { // swap
      const n = amounts[p]; layout[p] = carry; amounts[p] = carryCount;
      carry = infoOf(there, n) ? there : null; carryCount = carry ? n : 0; carryFrom = -1;
    }
  };
  // Dragging a held stack: the left button shares it out evenly over the squares, the right button leaves one in each.
  let drag = null;
  const takesCarry = (p, id) => empty(p) || (layout[p] === id && !single(id));
  const dragOver = (p) => {
    if (drag.cells.includes(p) || drag.cells.length >= drag.count) return;
    if (drag.cells.length === 1) { drag.layout = layout.slice(); drag.amounts = amounts.slice(); }
    else { layout = drag.layout.slice(); amounts = drag.amounts.slice(); }
    if (takesCarry(p, drag.id)) drag.cells.push(p);
    if (drag.cells.length < 2) return;
    const each = drag.right ? 1 : Math.floor(drag.count / drag.cells.length);
    for (const q of drag.cells) { amounts[q] = (empty(q) ? 0 : amounts[q]) + each; layout[q] = drag.id; }
    carry = drag.id; carryCount = drag.count - each * drag.cells.length; letGo();
    refreshInventory();
  };
  const endDrag = () => {
    const d = drag; drag = null;
    if (d && inventoryOpen && d.cells.length === 1 && carry === d.id) { clickCell(d.cells[0], d.right); refreshInventory(); }
  };
  document.addEventListener('mouseup', (e) => { if (drag && e.button === (drag.right ? 2 : 0)) endDrag(); });
  // 1-9 over a square swaps it with that hotbar square; over something worn it swaps that instead.
  const numberSwap = (n) => {
    if (carry || drag) return;
    if (hoverP >= 0 && hoverP < POS) {
      if (hoverP === n) return;
      [layout[hoverP], layout[n]] = [layout[n], layout[hoverP]]; [amounts[hoverP], amounts[n]] = [amounts[n], amounts[hoverP]];
    } else if (hoverW) {
      if (packStuck(hoverW)) return;
      const off = has(worn[hoverW]) ? worn[hoverW] : null, on = empty(n) ? null : layout[n];
      if ((!on && !off) || (on && slotFor(on) !== hoverW)) return;
      if (on) playWear();
      worn[hoverW] = on; layout[n] = off; amounts[n] = off ? 1 : 0;
    } else return;
    refreshInventory();
  };
  let lastPress = null; // the previous click on a square, to notice double-clicks
  const quickUnwear = (w) => {
    const id = has(worn[w]) ? worn[w] : null;
    if (!id || packStuck(w)) return;
    let q = firstFree(SLOTS, w === 'pack' ? BASE : POS); if (q < 0) q = firstFree(0, SLOTS);
    if (q < 0) return;
    worn[w] = null; layout[q] = id; amounts[q] = 1;
  };
  inventory.addEventListener('mousedown', (e) => {
    if (e.button !== 0 && e.button !== 2) return;
    const right = e.button === 2;
    const w = e.target.closest?.('[data-wear]')?.dataset.wear;
    const cb = e.target.closest?.('[data-combine]');
    if (cb) {
      e.preventDefault();
      const i = +cb.dataset.combine;
      if (i === 2) { // take the levelled-up piece
        const r = combineResult();
        // Shift-click sends it straight to the inventory: the hotbar's last free square first, like Minecraft.
        let q = -1;
        if (r && e.shiftKey) { for (let k = SLOTS - 1; k >= 0 && q < 0; k--) if (empty(k)) q = k; for (let k = POS - 1; k >= SLOTS && q < 0; k--) if (empty(k)) q = k; }
        if (r && (e.shiftKey ? q >= 0 : !carry)) {
          for (const b of boxes) b.n--;
          boxes.forEach((b, k) => { if (b.n <= 0) boxes[k] = null; });
          if (q >= 0) { layout[q] = r.id; amounts[q] = 1; } else { carry = r.id; carryCount = 1; carryFrom = -1; }
          onUse?.(plainId(r.id), 1);
          playCombine();
        }
      } else if (e.shiftKey) { // back into the inventory
        let q = firstFree(SLOTS, POS); if (q < 0) q = firstFree(0, SLOTS);
        if (boxes[i] && q >= 0) { layout[q] = boxes[i].id; amounts[q] = boxes[i].n; boxes[i] = null; }
      } else if (!carry) { // pick it back up
        if (boxes[i]) { carry = boxes[i].id; carryCount = boxes[i].n; carryFrom = -1; boxes[i] = null; }
      } else if (canLevel(plainId(carry).slice(2)) && (!boxes[i] || boxes[i].id === carry) && (boxes[i]?.n || 0) < 1) { // one piece per box
        boxes[i] = { id: carry, n: 1 }; carryCount--;
        if (carryCount <= 0) { carry = null; carryCount = 0; carryFrom = -1; }
      } else if (boxes[i] && canLevel(plainId(carry).slice(2)) && carryCount === 1) { // swap
        const old = boxes[i]; boxes[i] = { id: carry, n: 1 }; carry = old.id; carryCount = old.n; carryFrom = -1;
      }
      cursor.style.left = e.clientX + 'px'; cursor.style.top = e.clientY + 'px';
      refreshInventory();
      return;
    }
    if (drag) return; // the other button during a drag
    const cell = e.target.closest?.('.inv-cell'), at = cell ? +cell.dataset.p : -1;
    const now = performance.now(), again = !right && lastPress && lastPress.p === at && now - lastPress.time < 250 ? lastPress : null;
    lastPress = null;
    if (e.shiftKey && (w || cell)) {
      e.preventDefault();
      if (w) { if (!packStuck(w)) quickUnwear(w); else return; }
      else if (again?.moved) { // shift-double-click: everything of that kind on this side goes across
        const [from, to] = at < SLOTS ? [0, SLOTS] : [SLOTS, POS];
        for (let p = from; p < to; p++) if (layout[p] === again.moved) quickMove(p);
      } else {
        if (!right) lastPress = { p: at, time: now, moved: empty(at) ? null : layout[at] };
        quickMove(at);
      }
      refreshInventory();
      return;
    }
    if (w) { // put it on, take it off, or swap it with what's on
      e.preventDefault();
      if (!carry && packStuck(w)) return;
      if (!carry || slotFor(carry) === w) {
        const off = has(worn[w]) ? worn[w] : null;
        if (carry) playWear();
        worn[w] = carry; carry = off; carryCount = off ? 1 : 0; carryFrom = -1;
      }
      refreshInventory();
      return;
    }
    if (!cell) {
      if (carry && !e.target.closest?.('.inventory-panel')) {
        e.preventDefault();
        const n = right ? 1 : carryCount, id = carry;
        if (id === 's1') { onThrow?.(id, n); dropCarry(); refreshInventory(); return; }
        carryCount -= n; if (carryCount <= 0) { carry = null; carryCount = 0; carryFrom = -1; }
        onThrow?.(id, n); refreshInventory();
      }
      return;
    }
    e.preventDefault();
    if (again?.picked && carry === again.picked && empty(at)) { // double-click: gather every stack of it into the hand
      if (!single(carry)) for (let p = 0; p < POS; p++) if (layout[p] === carry) { carryCount += amounts[p]; layout[p] = null; amounts[p] = 0; }
    } else if (carry && takesCarry(at, carry)) drag = { right, id: carry, count: carryCount, cells: [at] }; // put down on release, or shared out if dragged
    else {
      const had = carry;
      clickCell(at, right);
      if (!had && carry && !right) lastPress = { p: at, time: now, picked: carry };
    }
    cursor.style.left = e.clientX + 'px'; cursor.style.top = e.clientY + 'px';
    refreshInventory();
  });
  inventory.addEventListener('contextmenu', (e) => e.preventDefault());
  const dropCarry = () => {
    if (!carry) return;
    let p = carryFrom >= 0 && carryFrom < POS && !layout[carryFrom] ? carryFrom : layout.indexOf(null);
    if (p >= 0) { if (layout[p] === carry) amounts[p] += carryCount; else { layout[p] = carry; amounts[p] = carryCount; } }
    carry = null; carryCount = 0; carryFrom = -1;
  };

  // The hotbar shows whatever sits in positions 0-8.
  const renderBar = () => { // each hotbar slot keeps its 1-9 key number in the corner
    for (let p = 0; p < SLOTS; p++) { fillCell(slots[p], infoOf(idAt(p), amounts[p])); const n = document.createElement("span"); n.textContent = p + 1; slots[p].append(n); }
  };
  const logicalAt = (p) => { const id = idAt(p); return id && id[0] === 's' ? +id.slice(1) : -1; };
  const nameAt = (p) => infoOf(idAt(p), amounts[p])?.name || '';
  const staminaMax = () => 75 + 5 * Math.max(0, liveStats.stamina ?? stats.stamina);
  const renderStamina = () => {
    stamina = Math.min(stamina, staminaMax());
    staminaFill.style.width = (stamina / staminaMax() * 100) + '%';
  };

  function render() {
    fill.style.width = (health / maxHealth * 100) + '%';
    renderStamina();
    text.textContent = `${Math.round(health)} / ${maxHealth}`;
    renderStats();
    slots.forEach((s, i) => s.classList.toggle('sel', i === selected));
  }
  render();

  // Pick a slot with 1-9 or the mouse wheel.
  document.addEventListener('keydown', (e) => {
    if (inventoryOpen) {
      if (e.code === 'KeyQ' && !carry && hoverP >= 0 && infoOf(idAt(hoverP), amounts[hoverP])) { e.preventDefault(); const id = idAt(hoverP), n = e.ctrlKey ? amounts[hoverP] : 1; amounts[hoverP] -= n; onThrow?.(id, n); refreshInventory(); } // from this very stack
      const digit = /^Digit([1-9])$/.exec(e.code);
      if (digit && !e.repeat) numberSwap(+digit[1] - 1);
      return;
    }
    const m = /^Digit([1-9])$/.exec(e.code);
    if (m) { selected = Number(m[1]) - 1; render(); flashName(); }
  });
  document.addEventListener('wheel', (e) => {
    if (!e.deltaY || inventoryOpen) return;
    selected = (selected + (e.deltaY > 0 ? 1 : -1) + SLOTS) % SLOTS;
    render(); flashName();
  });

  return {
    get health() { return health; },
    setHealth(v) { health = Math.max(0, Math.min(maxHealth, v)); render(); },
    get maxHealth() { return maxHealth; },
    addMaxHealth(n) { maxHealth += n; health = Math.min(maxHealth, health + n); render(); }, // for good
    addStat(name, n) { if (name in stats) { stats[name] += n; renderStats(); } }, // for good
    setBoost(name, n) { if ((boosts[name] || 0) !== n) { boosts[name] = n; renderStats(); } }, // until set back to 0
    get stamina() { return stamina; },
    get staminaMax() { return staminaMax(); },
    setStamina(v) { stamina = Math.max(0, Math.min(staminaMax(), v)); renderStamina(); },
    getStat(name) { return name === 'health' ? health : liveStats[name] ?? stats[name]; },
    get slot() { return logicalAt(selected); },
    get selectedId() { return infoOf(idAt(selected), amounts[selected]) ? idAt(selected) : null; },
    set onThrow(fn) { onThrow = fn; },
    set onUse(fn) { onUse = fn; },
    get selectedName() { return nameAt(selected); },
    // Put on the clothing in the selected hotbar square, if nothing is worn in its place yet.
    wearSelected() {
      const w = this.selectedId && slotFor(this.selectedId);
      if (inventoryOpen || !w || has(worn[w])) return false;
      quickMove(selected); refreshInventory(); render();
      return true;
    },
    levelOf,
    // Whether the player has two of the same thing that can still be levelled up by combining (one may be worn).
    get canCombine() {
      for (const [name, it] of bag) if (it.count >= 2 && canLevel(name) && piecesOf('b:' + name).filter((l) => l < MAX_LEVEL).length >= 2) return true;
      return false;
    },
    // Puts a piece of clothing (or the fanny pack) straight on, if nothing is worn there yet.
    wear(name) {
      const id = 'b:' + name, w = slotFor(id), p = posOf(id);
      if (!w || p < 0 || !has(id) || has(worn[w])) return;
      worn[w] = layout[p]; layout[p] = null; amounts[p] = 0;
      refreshInventory(); render();
    },
    wornName(slot) { return infoOf(worn[slot])?.name || null; },
    get wornMitts() { return infoOf(worn.mitts)?.name || null; },
    wearing(name) { return WEAR.some((w) => infoOf(worn[w])?.name === name); },
    canPickUp(id, count = 1) {
      const needed = single(id) ? count : 1;
      let free = 0;
      for (const slot of layout) if (!has(slot) && ++free >= needed) return true;
      return false;
    },
    get inventoryOpen() { return inventoryOpen; },
    setDay(n) { inventory.querySelector('[data-day]').textContent = `Day ${n}`; },
    setInventory(on) {
      inventoryOpen = !!on; inventory.style.display = inventoryOpen ? 'flex' : 'none';
      if (!inventoryOpen) { window.__gameUnlockAt = performance.now(); drag = lastPress = null; dropCarry(); unbox(); refreshInventory(); hoverP = -1; hoverW = null; tip.style.display = 'none'; cursor.style.display = 'none'; renderBar(); }
      if (inventoryOpen) { refreshInventory(); window.__gameUnlockAt = performance.now(); document.exitPointerLock?.(); }
    },
    updateInventory() { if (!settled) { settled = true; refreshInventory(); } if (inventoryOpen) playerView.update(); }, // keeps the 3D snowman moving
    toggleInventory() { this.setInventory(!inventoryOpen); return inventoryOpen; },
    // A live swap: every item back in exactly the square it was in, once all of them are restored.
    restoreLayout(s) {
      if (!Array.isArray(s?.invLayout)) return;
      readLayout(s); readWorn(s); readLevels(s); boxes[0] = boxes[1] = null; carry = null; carryCount = 0; carryFrom = -1;
      if (Number.isInteger(s.slot) && s.slot >= 0 && s.slot < SLOTS) selected = s.slot;
      settled = true; refreshInventory(); render();
    },
    piecesOf, // the levels of all the pieces of one thing the player has
    // Runs fn (which gives or takes this item) for a piece of this level.
    withPiece(id, level, fn) { moving = withLevel(id, level); try { fn(); } finally { moving = null; } },
    restoreWorn(s) { if (!s) return; readWorn(s); refreshInventory(); },
    restoreVitals(s) {
      if (Number.isFinite(s?.maxHealth)) maxHealth = Math.max(100, s.maxHealth);
      for (const name of Object.keys(stats)) if (Number.isFinite(s?.stats?.[name])) stats[name] = s.stats[name];
      if (Number.isFinite(s?.health)) health = Math.max(0, Math.min(maxHealth, s.health));
      if (Number.isFinite(s?.staminaEnergy)) stamina = Math.max(0, Math.min(this.staminaMax, s.staminaEnergy));
      render();
    },
    setBagItem(name, icon, count) { bag.set(name, { icon, count: Math.max(0, count | 0) }); refreshInventory(); },
    // Put unique pickups into a genuinely empty hotbar square without replacing a fixed item.
    setBagItemInOpenSlot(name, icon, count, reservedLogical = []) {
      bag.set(name, { icon, count: Math.max(0, count | 0) });
      if (!(count > 0)) for (const w of WEAR) if (same(worn[w], 'b:' + name)) worn[w] = null; // gone, so not wearing it either
      const p = count > 0 ? placeBagInOpenHotbar(name, reservedLogical) : -1;
      refreshInventory();
      return p;
    },
    // Put a bag item right in the player's hand, swapping it into the selected square if it isn't in the hotbar.
    holdBag(name) {
      const p = posOf('b:' + name); if (p < 0) return;
      if (p < SLOTS) selected = p;
      else { [layout[p], layout[selected]] = [layout[selected], layout[p]]; [amounts[p], amounts[selected]] = [amounts[selected], amounts[p]]; }
      refreshInventory(); render(); flashName();
    },
    selectBag(name) { const p = posOf('b:' + name); if (p >= 0 && p < SLOTS && p !== selected) { selected = p; render(); flashName(); } },
    // Select a game item (by its fixed slot number) if it sits in the hotbar.
    select(i) { const p = posOf('s' + i); if (p >= 0 && p < SLOTS && p !== selected) { selected = p; render(); flashName(); } },
    setGoal(name, goal) { goals.set(name, goal); },
    setAmmo(text) { if (ammo.textContent !== text) ammo.textContent = text; },
    setIcon(i, url) { itemIcon[i] = url; refreshInventory(); },
    // Small number in an item's corner (empty text hides it).
    setCount(i, n) { itemCount[i] = n ? String(n) : ''; refreshInventory(); },
    // Refreshed a moment later: items often clear and set their icon in one go, and must keep their square.
    clearIcon(i) { itemIcon[i] = ''; queueMicrotask(refreshInventory); },
    // Item name; shows it straight away if that item is selected.
    setName(i, name) { names[i] = name || ''; if (logicalAt(selected) === i) flashName(); },
    save: () => { const l = [...layout], a = [...amounts]; if (carry) { const f = carryFrom >= 0 && carryFrom < l.length && !l[carryFrom] ? carryFrom : l.indexOf(null); if (f >= 0) { l[f] = carry; a[f] = carryCount; } }
      for (const b of boxes) if (b) { let f = stackAt(l, b.id); if (f < 0) f = l.indexOf(null); if (f >= 0) { if (l[f] === b.id) a[f] += b.n; else { l[f] = b.id; a[f] = b.n; } } }
      return { health, maxHealth, staminaEnergy: stamina, stats: { ...stats }, slot: selected, invLayout: l, invStacks: a, wornPack: !!worn.pack, worn: { hat: worn.hat, scarf: worn.scarf, mitts: worn.mitts, coat: worn.coat } }; },
  };
}
