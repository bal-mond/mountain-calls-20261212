// world.js — generates the seeded pass: nine connected regions, one quest, one true clue,
// gear placed before the danger it answers, and the changed pass for the return journey.

import { makeRng, hashSeed, clamp, dist } from './random.js';
import { MAP_W, MAP_H, REGIONS, GEAR_PLACEMENT, QUESTS } from './data.js';

export function questForSeed(seedStr) {
  const types = ['relic', 'curse', 'beast'];
  return types[hashSeed(seedStr + ':quest') % 3];
}

function blankRegion(rng, meta, index) {
  const tiles = [];
  for (let y = 0; y < MAP_H; y++) {
    const row = [];
    for (let x = 0; x < MAP_W; x++) {
      const edge = x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1;
      row.push(edge ? (rng.chance(0.35) ? '^' : '#') : '.');
    }
    tiles.push(row);
  }
  return { index, ...meta, tiles, enemies: [], items: [], visited: false, changedNote: '' };
}

// Carve a winding west-east path so every region is always crossable; hazards sit on/near it,
// safe detours cost turns, gear makes the direct line cheap. That is the route choice.
function carvePath(rng, region) {
  let y = rng.range(7, MAP_H - 8);
  const path = [];
  for (let x = 1; x < MAP_W - 1; x++) {
    region.tiles[y][x] = '.';
    region.tiles[clamp(y - 1, 1, MAP_H - 2)][x] = '.';
    path.push([x, y]);
    if (rng.chance(0.45)) y = clamp(y + rng.range(-2, 2), 3, MAP_H - 4);
  }
  region.pathY = path;
  region.westGate = { x: 1, y: path[0][1] };
  region.eastGate = { x: MAP_W - 2, y: path[path.length - 1][1] };
  return path;
}

function scatter(rng, region, glyph, count, nearPath = false) {
  let placed = 0, guard = 0;
  while (placed < count && guard++ < 600) {
    let x, y;
    if (nearPath && region.pathY.length) {
      const [px, py] = region.pathY[rng.int(region.pathY.length)];
      x = clamp(px + rng.range(-3, 3), 1, MAP_W - 2);
      y = clamp(py + rng.range(-3, 3), 1, MAP_H - 2);
    } else {
      x = rng.range(1, MAP_W - 2); y = rng.range(1, MAP_H - 2);
    }
    if (region.tiles[y][x] !== '.') continue;
    if (dist(x, y, region.westGate.x, region.westGate.y) < 3) continue;
    if (dist(x, y, region.eastGate.x, region.eastGate.y) < 2) continue;
    region.tiles[y][x] = glyph;
    placed++;
  }
}

function freeTile(rng, region, minX = 3, maxX = MAP_W - 4) {
  for (let i = 0; i < 400; i++) {
    const x = rng.range(minX, maxX), y = rng.range(2, MAP_H - 3);
    if (region.tiles[y][x] === '.' || region.tiles[y][x] === ',') return { x, y };
  }
  return { x: 5, y: 5 };
}

export function generateWorld(seedStr) {
  const rng = makeRng(seedStr, 7);
  const questType = questForSeed(seedStr);
  const regions = REGIONS.map((meta, i) => {
    const region = blankRegion(rng, meta, i);
    carvePath(rng, region);
    // Theme dressing: readable at a glance, different problem per region.
    scatter(rng, region, '#', 26);
    scatter(rng, region, 'o', 7, true);
    if (meta.theme === 'pine') { scatter(rng, region, 'T', 42); scatter(rng, region, "'", 6); }
    if (meta.theme === 'scree') { scatter(rng, region, ',', 70, true); scatter(rng, region, ':', 26, true); scatter(rng, region, 'T', 8); }
    if (meta.theme === 'wind') { scatter(rng, region, '»', 46, true); scatter(rng, region, ',', 24); scatter(rng, region, "'", 8); }
    if (meta.theme === 'ice') { scatter(rng, region, '~', 95, true); scatter(rng, region, ',', 16); }
    if (meta.theme === 'shelf') { scatter(rng, region, 'o', 16, true); scatter(rng, region, "'", 14, true); scatter(rng, region, 'T', 10); }
    if (meta.theme === 'thin') { scatter(rng, region, ',', 44, true); scatter(rng, region, '~', 22); scatter(rng, region, "'", 10); }
    if (meta.theme === 'dark') { scatter(rng, region, '#', 34); scatter(rng, region, '~', 26); scatter(rng, region, ',', 20); }
    if (meta.theme === 'avalanche') { scatter(rng, region, ',', 60, true); scatter(rng, region, '~', 34); scatter(rng, region, ':', 14, true); }
    if (meta.theme === 'summit') { scatter(rng, region, '~', 40); scatter(rng, region, "'", 12); scatter(rng, region, '*', 8); }
    // Gates on the carved path.
    region.tiles[region.westGate.y][region.westGate.x] = '<';
    region.tiles[region.eastGate.y][region.eastGate.x] = '>';
    // A campfire in odd regions: warmth is a resource, resting is a choice.
    if (i % 2 === 0) { const c = freeTile(rng, region, 6, MAP_W - 8); region.tiles[c.y][c.x] = '+'; }
    return region;
  });

  // Icefall gate in Region 8: ice axe cuts the short line; scree detour stays open.
  const bowl = regions[7];
  const gy = bowl.pathY[Math.floor(MAP_W / 2)][1];
  for (let dy = -2; dy <= 2; dy++) bowl.tiles[clamp(gy + dy, 1, MAP_H - 2)][Math.floor(MAP_W / 2)] = 'I';

  // Clue cairn near the start of Region 1.
  const r1 = regions[0];
  const cairn = { x: 5, y: clamp(r1.westGate.y - 2, 2, MAP_H - 3) };
  r1.tiles[cairn.y][cairn.x] = '!';

  // Gear finds, each before its gate; consumables sprinkled as small choices.
  for (const place of GEAR_PLACEMENT) {
    const region = regions[place.region - 1];
    const t = freeTile(rng, region, 8, MAP_W - 6);
    region.items.push({ kind: 'gear', id: place.id, x: t.x, y: t.y });
  }
  regions.forEach((region, i) => {
    const kinds = ['herb', 'ration', 'oil', 'stone', 'stone'];
    for (let k = 0; k < 3; k++) {
      const t = freeTile(rng, region);
      region.items.push({ kind: 'consumable', id: kinds[(i + k) % kinds.length], x: t.x, y: t.y });
    }
  });

  // Foes per region table; summit guardians plus the quest beast when that is the quest.
  regions.forEach((region, i) => {
    for (const kind of REGIONS[i].foes) {
      const t = freeTile(rng, region, 14, MAP_W - 5);
      region.enemies.push(makeFoe(kind, t.x, t.y, i));
    }
  });
  const summit = regions[8];
  const site = { x: MAP_W - 7, y: clamp(summit.eastGate.y, 4, MAP_H - 5) };
  summit.tiles[site.y][site.x] = '◎';
  summit.tiles[site.y - 1][site.x] = '*';
  summit.tiles[site.y + 1][site.x] = '*';
  if (questType === 'beast') summit.enemies.push(makeFoe('beast', site.x - 2, site.y, 8));

  // Reachability repair: scatter must never enclose a find, the cairn, or the quest site.
  for (const region of regions) {
    const reach = reachableFrom(region, region.westGate);
    for (const item of region.items) {
      if (!reach.has(item.x + ',' + item.y)) {
        const spots = [...reach].map((k) => k.split(',').map(Number))
          .filter(([x, y]) => region.tiles[y][x] === '.' && x > 4 && x < MAP_W - 4);
        if (spots.length) { const [x, y] = spots[rng.int(spots.length)]; item.x = x; item.y = y; }
      }
    }
  }
  const summitReach = reachableFrom(summit, summit.westGate);
  if (!summitReach.has(site.x + ',' + site.y)) {
    for (let x = site.x; x <= summit.eastGate.x; x++) summit.tiles[site.y][x] = x === site.x ? '◎' : '.';
    summit.tiles[summit.eastGate.y][summit.eastGate.x] = '>';
  }

  const clue = buildClue(questType);
  return { regions, questType, quest: QUESTS[questType], clue, cairn, site };
}

function reachableFrom(region, start) {
  const seen = new Set([start.x + ',' + start.y]);
  const queue = [[start.x, start.y]];
  while (queue.length) {
    const [x, y] = queue.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
      if (seen.has(k) || nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      const t = region.tiles[ny][nx];
      if (['#', '^', 'T', 'o', 'I', '*'].includes(t)) continue;
      seen.add(k); queue.push([nx, ny]);
    }
  }
  return seen;
}

let foeSeq = 0;
export function makeFoe(kind, x, y, regionIndex) {
  return {
    uid: ++foeSeq, kind, x, y, region: regionIndex,
    hp: null, // filled from FOES by engine (keeps world.js free of combat numbers)
    state: 'hunt', stun: 0, blind: 0, guarding: false, aimed: false,
    intent: null, facing: [-1, 0],
  };
}

function buildClue(questType) {
  // The clue is always true: it names the quest, the region, and the gear/weakness that answers it.
  if (questType === 'relic')
    return 'TRUE CLUE: the Sun Relic sleeps in Region 9. Crampons (R3) master its ice; the relic is heavy — travel light for the way back.';
  if (questType === 'curse')
    return 'TRUE CLUE: the curse shrine stands in Region 9. Channel it 3 times (G); GUARDED stance and a Sun Shield (R6) weather the backlash.';
  return 'TRUE CLUE: the Summit Beast lairs in Region 9. It fears fire — oil flares burn it double — and the Wolf-Bane Spear (R4) bites deep.';
}

// The pass changes behind you: called once when the quest is settled and the return begins.
export function changePassForReturn(world, rng) {
  const notes = [
    'Avalanche rubble chokes the pines; wolves den where you camped.',
    'The scree has slid: fresh steep chutes cross the steps.',
    'The wind has turned — gusts now shove you east, back uphill.',
    'The tarn refroze wider; black ice covers the old path.',
    'Poachers have moved their lanes to watch the west gate.',
    'A storm sits on the col; the thin air bites harder.',
    'The crevasse groans; new cracks split the dark.',
    'The bowl rumbles without pause. Do not linger on marked snow.',
    'The summit shrine smokes behind you. The mountain wants its due.',
  ];
  world.regions.forEach((region, i) => {
    region.changedNote = notes[i];
    // Rubble and ice spread onto open ground (never onto gates or the quest site).
    let rubble = 0, guard = 0;
    while (rubble < 14 && guard++ < 400) {
      const x = rng.range(2, MAP_W - 3), y = rng.range(2, MAP_H - 3);
      const t = region.tiles[y][x];
      if (t === '.' || t === ',') { region.tiles[y][x] = rng.chance(0.5) ? 'o' : (i >= 3 ? '~' : ','); rubble++; }
    }
    if (region.theme === 'wind') {
      region.tiles = region.tiles.map((row) => row.map((t) => (t === '»' ? '«' : t)));
    }
    if (region.theme === 'scree') scatter(rng, region, ':', 12, true);
    // Pursuers: fresh wolves on the return line in regions 8, 6, 4, 2.
    if ([7, 5, 3, 1].includes(i)) {
      const t = freeTile(rng, region, MAP_W - 14, MAP_W - 5);
      region.enemies.push(makeFoe('wolf', t.x, t.y, i));
    }
  });
}
