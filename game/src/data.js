// data.js — the pass in tables: nine regions, terrain, gear, beasts, quests, stances.
// Every number the tactical layer uses lives here so encounters can be tuned in one place.

export const MAP_W = 44;
export const MAP_H = 25;

export const REGIONS = [
  { name: 'Trailhead Pines', short: 'Pines', alt: 1820, theme: 'pine', hazard: 'a true clue on a cairn', foes: ['goat'] },
  { name: 'Scree Steps', short: 'Scree', alt: 2140, theme: 'scree', hazard: 'steep scree : — boots or bleed', foes: ['goat', 'wolf'] },
  { name: 'Windgap', short: 'Windgap', alt: 2460, theme: 'wind', hazard: 'gusts » shove you west', foes: ['wolf', 'poacher'] },
  { name: 'Frozen Tarn', short: 'Tarn', alt: 2780, theme: 'ice', hazard: 'ice ~ slides you into rock', foes: ['wolf', 'wolf', 'poacher'] },
  { name: "Poacher's Shelf", short: 'Shelf', alt: 3050, theme: 'shelf', hazard: 'crossbow lanes — use cover #', foes: ['poacher', 'wolf', 'goat'] },
  { name: 'Thin-Air Col', short: 'Col', alt: 3380, theme: 'thin', hazard: 'thin air drains stamina', foes: ['wraith', 'poacher', 'wolf'] },
  { name: 'Dark Crevasse', short: 'Crevasse', alt: 3610, theme: 'dark', hazard: 'darkness — a lantern sees farther', foes: ['wraith', 'wraith', 'rockling'] },
  { name: 'Avalanche Bowl', short: 'Bowl', alt: 3890, theme: 'avalanche', hazard: 'rumbling snow, an icefall gate', foes: ['rockling', 'wolf', 'wraith'] },
  { name: 'Summit Shrine', short: 'Summit', alt: 4210, theme: 'summit', hazard: 'the quest waits here', foes: ['rockling', 'wraith'] },
];

// Terrain glyphs. pass: can @ stand there. danger: shown in the legend and forecast.
export const TERRAIN = {
  '#': { name: 'rock wall', pass: false, cover: true },
  '^': { name: 'peak', pass: false, cover: true },
  'T': { name: 'pine', pass: false, cover: true },
  '.': { name: 'snow path', pass: true },
  ',': { name: 'scree', pass: true, note: 'unstable: -1 stamina, shoves slide farther' },
  ':': { name: 'steep scree', pass: true, note: 'needs Trail Boots or you slip for 2' },
  '~': { name: 'ice', pass: true, note: 'slides you onward; crampons stop the slide' },
  '=': { name: 'rope bridge', pass: true, note: 'narrow: no dodging sideways' },
  '»': { name: 'wind gust', pass: true, note: 'pushes you west; a heavy cloak anchors' },
  '«': { name: 'return gust', pass: true, note: 'the wind has turned: pushes east' },
  'I': { name: 'icefall', pass: false, note: 'an ice axe cuts a way through' },
  '*': { name: 'shrine stone', pass: false },
  '!': { name: 'clue cairn', pass: true, note: 'the clue is always true' },
  '>': { name: 'gate east', pass: true },
  '<': { name: 'gate west', pass: true },
  '◎': { name: 'quest site', pass: true },
  '+': { name: 'campfire', pass: true, note: 'rest here: warmth returns' },
  'o': { name: 'boulder', pass: false, cover: true, note: 'cover from crossbows' },
  "'": { name: 'high ledge', pass: true, note: 'high ground: +2 damage, seen from afar' },
};

export const STANCES = [
  { id: 'bold', key: '1', name: 'BOLD', desc: '+3 dmg, take +2', atk: 3, def: -2 },
  { id: 'guarded', key: '2', name: 'GUARDED', desc: 'take -3, shove +1', atk: 0, def: 3 },
  { id: 'swift', key: '3', name: 'SWIFT', desc: 'sprint+dodge, -1 dmg', atk: -1, def: 1 },
];

// Gear: weight taxes stamina, durability wears, tags unlock synergies and gates.
export const GEAR = {
  wornAxe:   { name: 'Worn Axe', glyph: '/', slot: 'weapon', weight: 2, dur: 40, atk: 4, desc: 'trusty, unremarkable' },
  patchCloak:{ name: 'Patch Cloak', glyph: '[', slot: 'cloak', weight: 1, dur: 30, def: 1, desc: 'more hope than wool' },
  rope:      { name: 'Rope Coil', glyph: '&', slot: 'tool', weight: 2, dur: 25, desc: 'anchor vs avalanche & falls', tag: 'anchor' },
  boots:     { name: 'Trail Boots', glyph: 'b', slot: 'feet', weight: 2, dur: 35, desc: 'steep scree : holds you', tag: 'scree' },
  heavyCloak:{ name: 'Heavy Cloak', glyph: 'C', slot: 'cloak', weight: 4, dur: 45, def: 2, desc: 'wind cannot move you; -stamina', tag: 'windproof' },
  crampons:  { name: 'Crampons', glyph: 'k', slot: 'feet', weight: 2, dur: 35, desc: 'ice ~ stops sliding you', tag: 'icegrip' },
  spear:     { name: 'Wolf-Bane Spear', glyph: '|', slot: 'weapon', weight: 3, dur: 40, atk: 6, desc: '+3 vs beasts, reach shove', tag: 'beastbane' },
  lantern:   { name: 'Storm Lantern', glyph: 'L', slot: 'tool', weight: 2, dur: 30, desc: 'sees in the Crevasse; flare with oil', tag: 'light' },
  breathMask:{ name: 'Breath Mask', glyph: 'm', slot: 'head', weight: 1, dur: 30, desc: 'thin air stops draining you', tag: 'breath' },
  iceAxe:    { name: 'Ice Axe', glyph: 'A', slot: 'weapon', weight: 3, dur: 45, atk: 6, desc: 'cuts icefall I; bites on ice', tag: 'icecut' },
  sunShield: { name: 'Sun Shield', glyph: ')', slot: 'shield', weight: 4, dur: 50, def: 3, desc: 'blocks bolts; heavy on climbs', tag: 'boltblock' },
  relic:     { name: 'Sun Relic', glyph: '◎', slot: 'quest', weight: 4, dur: 99, desc: 'cold, heavy, humming — carry it home', tag: 'quest' },
};

// Which region each find waits in (1-based). Always before the danger it answers.
export const GEAR_PLACEMENT = [
  { region: 1, id: 'rope' }, { region: 1, id: 'boots' },
  { region: 2, id: 'heavyCloak' }, { region: 3, id: 'crampons' },
  { region: 4, id: 'spear' }, { region: 5, id: 'lantern' },
  { region: 5, id: 'breathMask' }, { region: 6, id: 'sunShield' },
  { region: 7, id: 'iceAxe' },
];

export const SYNERGIES = [
  { id: 'icemastery', name: 'ICE MASTERY', needs: ['crampons', 'iceAxe'], desc: 'on ice: +3 dmg, shoves stun' },
  { id: 'flare', name: 'FLARE BAIT', needs: ['lantern'], desc: 'oil flare blinds every foe nearby' },
  { id: 'anchored', name: 'ANCHORED', needs: ['heavyCloak', 'boots'], desc: 'wind & avalanche cannot move you' },
  { id: 'beastbane', name: 'BEAST-BANE', needs: ['spear'], desc: 'spear + BOLD: +3 more vs beasts' },
];

export const FOES = {
  wolf:     { name: 'Snow Wolf', glyph: 'w', hp: 11, dmg: 5, beast: true, desc: 'lunges at telegraphed tiles; bait works' },
  goat:     { name: 'Crag Goat', glyph: 'g', hp: 9, dmg: 4, beast: true, desc: 'paws, then charges in a line' },
  poacher:  { name: 'Poacher', glyph: 'p', hp: 12, dmg: 6, beast: false, desc: 'aims one turn, shoots the lane' },
  wraith:   { name: 'Ice Wraith', glyph: 'W', hp: 10, dmg: 4, beast: false, desc: 'chills the tiles around it' },
  rockling: { name: 'Rockling', glyph: 'R', hp: 18, dmg: 6, beast: false, desc: 'guards, hurls rocks at marked tiles' },
  beast:    { name: 'Summit Beast', glyph: 'B', hp: 30, dmg: 8, beast: true, desc: 'mauls, roars, charges — read its intent' },
};

export const QUESTS = {
  relic: {
    title: 'Recover the Sun Relic',
    goal: 'Take the Sun Relic in Region 9, then carry it back west to Region 1.',
    site: 'the Sun Relic on its plinth',
  },
  curse: {
    title: 'Break the Summit Curse',
    goal: 'Channel at the shrine in Region 9 three times (G), then return west.',
    site: 'the cursed shrine stone',
  },
  beast: {
    title: 'Drive Out the Summit Beast',
    goal: 'Slay or rout the beast in Region 9, then return west.',
    site: 'the Summit Beast in its lair',
  },
};

export const CONSUMABLES = {
  herb:  { key: 'H', name: 'Ember Herb', desc: 'heal 10 HP' },
  ration:{ key: 'R', name: 'Trail Ration', desc: '+8 stamina, +warmth (or B: bait)' },
  oil:   { key: 'O', name: 'Oil Flask', desc: 'flare: blind foes, burn beasts' },
  stone: { key: 'T', name: 'Throwing Stone', desc: 'distract a foe / trigger scree' },
};

export const CONTROLS =
  'Move WASD/arrows · QEZC diagonals · bump=attack · Shift+move sprint · . wait · 1/2/3 stance · F+dir shove · B bait · T+dir stone · H herb · R ration · O oil · G interact · I gear · ? help';
