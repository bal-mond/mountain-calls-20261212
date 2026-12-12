// shots.js — ?shot= staging for screenshots: real game states (same engine, same
// renderer), posed at the moments the brief asks to see. Not used in normal play.

import { GEAR, FOES } from './data.js';
import { addLog, computeIntents } from './combat.js';
import { changePassForReturn, makeFoe } from './world.js';
import { makeRng } from './random.js';

function giveGear(state, ids) {
  for (const id of ids) {
    if (state.player.pack.some((g) => g.id === id)) continue;
    const gear = { id, dur: Math.round(GEAR[id].dur * 0.8) };
    state.player.pack.push(gear);
    state.player.equipped[GEAR[id].slot] = gear;
    state.gearFound++;
  }
}
function clearArena(state, cx, cy, w = 13, h = 9) {
  const reg = state.world.regions[state.player.region];
  for (let y = cy - Math.floor(h / 2); y <= cy + Math.floor(h / 2); y++)
    for (let x = cx - Math.floor(w / 2); x <= cx + Math.floor(w / 2); x++)
      if (x > 0 && y > 0 && x < 43 && y < 24) reg.tiles[y][x] = '.';
  reg.enemies = [];
  reg.items = reg.items.filter((i) => Math.abs(i.x - cx) > 7 || Math.abs(i.y - cy) > 5);
  return reg;
}
function placeFoe(state, kind, x, y, hpFrac = 1) {
  const foe = makeFoe(kind, x, y, state.player.region);
  foe.hp = Math.max(1, Math.round(FOES[kind].hp * hpFrac));
  state.world.regions[state.player.region].enemies.push(foe);
  return foe;
}
function visitUpTo(state, index) {
  state.world.regions.forEach((r, i) => { if (i <= index) r.visited = true; });
}

export function stageShot(state, shot) {
  const p = state.player;
  state.quest.clueRead = true;
  if (shot === 'title') {
    state.screen = 'title';
    state.seedEntry = state.seed;
    return;
  }
  state.screen = 'play';
  if (shot === 'combat') {
    // Region 5, an ordinary encounter with four priced choices at once.
    p.region = 4; visitUpTo(state, 4);
    const reg = clearArena(state, 21, 12, 15, 10);
    p.x = 21; p.y = 12; p.hp = 26; p.stamina = 12; p.warmth = 74; p.stance = 'guarded'; p.facing = [1, 0];
    state.turn = 47; state.kills = 6;
    giveGear(state, ['rope', 'boots', 'heavyCloak', 'crampons', 'spear', 'lantern']);
    p.consumables = { herb: 2, ration: 2, oil: 1, stone: 3 };
    // Terrain that makes the choice: ice east, cover north-west, ledge north, scree south.
    reg.tiles[12][22] = '~'; reg.tiles[12][23] = '~'; reg.tiles[13][23] = '~'; reg.tiles[11][23] = '~';
    reg.tiles[9][17] = '#'; reg.tiles[9][18] = 'o'; reg.tiles[10][17] = 'T';
    reg.tiles[10][21] = "'"; reg.tiles[10][22] = "'";
    reg.tiles[15][20] = ','; reg.tiles[15][21] = ':'; reg.tiles[15][22] = ',';
    reg.tiles[8][26] = 'T'; reg.tiles[16][15] = '+';
    placeFoe(state, 'wolf', 22, 12, 0.8);          // adjacent on ice: BITE, shove skids it
    placeFoe(state, 'wolf', 24, 9, 1);             // LUNGE telegraphed on your tile
    placeFoe(state, 'poacher', 15, 12, 0.75);      // AIMING down your row: cover or step off
    placeFoe(state, 'goat', 21, 17, 1);            // PAWS: charge lane next turn
    state.log = [];
    addLog(state, "Region 5/9 — Poacher's Shelf (3050m). Crossbow lanes — use cover #.", '#ffd97a');
    addLog(state, 'Found Storm Lantern — sees in the Crevasse; flare with oil.', '#ffd97a');
    addLog(state, 'The poacher aims. Break the lane or take cover.', '#ffb37a');
    addLog(state, 'A wolf lunges at the tile you stand on — the red × prices it.', '#ff8a7a');
    computeIntents(state);
    return;
  }
  if (shot === 'gear') {
    p.region = 3; visitUpTo(state, 3);
    clearArena(state, 20, 12);
    p.x = 20; p.y = 12; p.hp = 29; p.stamina = 15; p.warmth = 68; p.stance = 'guarded';
    p.pack = p.pack.filter((g) => !['wornAxe', 'patchCloak'].includes(g.id));
    delete p.equipped.weapon; delete p.equipped.cloak;
    state.turn = 63; state.kills = 9;
    giveGear(state, ['boots', 'heavyCloak', 'crampons', 'spear', 'lantern', 'breathMask', 'iceAxe']);
    const axe = p.pack.find((g) => g.id === 'iceAxe');
    if (axe) axe.dur = 31;
    const cloak = p.pack.find((g) => g.id === 'heavyCloak');
    if (cloak) cloak.dur = 18;
    p.consumables = { herb: 3, ration: 2, oil: 2, stone: 4 };
    state.gearCursor = Math.max(0, p.pack.findIndex((g) => g.id === 'iceAxe'));
    state.screen = 'gear';
    computeIntents(state);
    return;
  }
  if (shot === 'quest') {
    // Region 9: the relic is taken, the pass has changed, the return begins under threat.
    p.region = 8; visitUpTo(state, 8);
    const site = state.world.site;
    const reg = clearArena(state, site.x - 3, site.y, 17, 11);
    reg.tiles[site.y][site.x] = '◎';
    reg.tiles[site.y - 1][site.x] = '*';
    reg.tiles[site.y + 1][site.x] = '*';
    p.x = site.x - 1; p.y = site.y; p.hp = 24; p.stamina = 10; p.warmth = 58;
    p.stance = 'guarded'; p.facing = [-1, 0]; p.carryingRelic = true;
    state.turn = 118; state.kills = 14;
    p.pack = p.pack.filter((g) => !['wornAxe', 'patchCloak'].includes(g.id));
    delete p.equipped.weapon; delete p.equipped.cloak;
    giveGear(state, ['boots', 'heavyCloak', 'crampons', 'lantern', 'iceAxe']);
    p.consumables = { herb: 2, ration: 1, oil: 1, stone: 2 };
    reg.tiles[site.y][site.x - 3] = '~'; reg.tiles[site.y + 1][site.x - 3] = '~';
    reg.tiles[site.y - 3][site.x - 5] = '#'; reg.tiles[site.y + 3][site.x - 6] = 'o';
    placeFoe(state, 'wraith', site.x - 2, site.y - 1, 0.9);
    placeFoe(state, 'rockling', site.x - 6, site.y + 2, 0.8);
    placeFoe(state, 'wolf', site.x - 5, site.y, 1);
    state.quest.done = true;
    state.quest.phase = 'return';
    changePassForReturn(state.world, makeRng(state.seed, 5));
    // Re-pose after the change so the quest site stays readable.
    reg.tiles[site.y][site.x] = '◎';
    state.banner = {
      title: 'QUEST SETTLED — THE PASS HAS CHANGED',
      lines: ['The Sun Relic is yours — now it must reach Region 1.',
        'Avalanches, turned wind, wider ice, wolves on your trail.',
        'Carry it home: west, through all nine regions.'],
      turns: 99,
    };
    state.log = [];
    addLog(state, 'You lift the Sun Relic. It is cold, heavy, and humming.', '#ffd97a');
    addLog(state, 'The pass groans and changes behind you. Return west to Region 1!', '#ffb37a');
    addLog(state, 'Changed: wolves den on the return line; the wind has turned.', '#ffb37a');
    computeIntents(state);
    return;
  }
  computeIntents(state);
}
