// engine.js — run state and every verb: move, bump-attack, stance, shove, bait, stone,
// oil, rest, channel, equip. Terrain and gear answer each other; death ends the run.

import { makeRng, clamp, dist, dirName } from './random.js';
import { GEAR, FOES, CONSUMABLES } from './data.js';
import { generateWorld, changePassForReturn } from './world.js';
import {
  region, tileAt, passable, foeAt, addLog, playerStats,
  damagePlayer, damageFoe, computeIntents, enemyPhase, knockPlayer,
} from './combat.js';

export function newGame(seedStr) {
  const world = generateWorld(seedStr);
  const state = {
    seed: seedStr, world, rng: makeRng(seedStr, 99),
    screen: 'title', turn: 0, kills: 0, gearFound: 0,
    log: [], bait: null, avalancheTiles: [], banner: null,
    quest: { type: world.questType, done: false, phase: 'out', channels: 0, clueRead: false },
    questEvent: null, outcome: null, pending: null, gearCursor: 0, seedEntry: seedStr,
    player: {
      region: 0, x: world.regions[0].westGate.x + 1, y: world.regions[0].westGate.y,
      hp: 38, maxHp: 38, stamina: 14, maxStamina: 20, warmth: 90,
      stance: 'guarded', facing: [1, 0], carryingRelic: false, lastHurt: 'the mountain',
      pack: [
        { id: 'wornAxe', dur: GEAR.wornAxe.dur },
        { id: 'patchCloak', dur: GEAR.patchCloak.dur },
      ],
      equipped: {},
      consumables: { herb: 1, ration: 2, oil: 1, stone: 3 },
    },
  };
  for (const reg of world.regions)
    for (const foe of reg.enemies) foe.hp = FOES[foe.kind].hp;
  state.player.equipped.weapon = state.player.pack[0];
  state.player.equipped.cloak = state.player.pack[1];
  world.regions[0].visited = true;
  addLog(state, `The mountain calls. Quest: ${world.quest.title}.`, '#ffd97a');
  addLog(state, 'Read the clue cairn ! — it never lies. Then head east, region by region.', '#c9d4e8');
  computeIntents(state);
  return state;
}

export function startRun(state) {
  state.screen = 'play';
  computeIntents(state);
}

function wearGear(state, slot) {
  const g = state.player.equipped[slot];
  if (!g) return;
  g.dur -= 1;
  if (g.dur <= 0) {
    addLog(state, `Your ${GEAR[g.id].name} breaks! Its gate is open to danger again.`, '#ff8a7a');
    state.player.pack = state.player.pack.filter((x) => x !== g);
    delete state.player.equipped[slot];
  }
}

export function equipItem(state, packItem) {
  const slot = GEAR[packItem.id].slot;
  state.player.equipped[slot] = packItem;
  addLog(state, `Equipped ${GEAR[packItem.id].name} (${GEAR[packItem.id].desc}).`, '#8be9c9');
}
export function dropItem(state, packItem) {
  const p = state.player;
  if (Object.values(p.equipped).includes(packItem)) {
    for (const s of Object.keys(p.equipped)) if (p.equipped[s] === packItem) delete p.equipped[s];
  }
  p.pack = p.pack.filter((x) => x !== packItem);
  region(state).items.push({ kind: 'gear', id: packItem.id, x: p.x, y: p.y, dur: packItem.dur });
  addLog(state, `Dropped ${GEAR[packItem.id].name} — lighter pack, faster stamina.`, '#c9d4e8');
}

function beginReturn(state, how) {
  if (state.quest.done) return;
  state.quest.done = true;
  state.quest.phase = 'return';
  changePassForReturn(state.world, state.rng);
  state.banner = {
    title: 'QUEST SETTLED — THE PASS HAS CHANGED',
    lines: [how, 'Avalanches, turned wind, wider ice, wolves on your trail.',
      'Carry it home: west, through all nine regions, to Region 1.'],
    turns: 3,
  };
  addLog(state, 'The pass groans and changes behind you. Return west to Region 1!', '#ffd97a');
}

function pickupAt(state) {
  const p = state.player;
  const reg = region(state);
  const here = reg.items.filter((i) => i.x === p.x && i.y === p.y);
  for (const item of here) {
    if (item.kind === 'consumable') {
      p.consumables[item.id]++;
      addLog(state, `Picked up ${CONSUMABLES[item.id].name} (${CONSUMABLES[item.id].desc}).`, '#8be9c9');
      reg.items = reg.items.filter((i) => i !== item);
    } else if (item.kind === 'gear') {
      const stats = playerStats(state);
      if (stats.weight + GEAR[item.id].weight > 18) {
        addLog(state, `${GEAR[item.id].name} is too heavy (pack ${stats.weight}/18). Drop something in the gear panel (I).`, '#ffb37a');
        continue;
      }
      const gear = { id: item.id, dur: item.dur ?? GEAR[item.id].dur };
      p.pack.push(gear);
      state.gearFound++;
      reg.items = reg.items.filter((i) => i !== item);
      const slot = GEAR[item.id].slot;
      const current = p.equipped[slot];
      const better = !current || (GEAR[item.id].atk || 0) + (GEAR[item.id].def || 0)
        >= (GEAR[current.id].atk || 0) + (GEAR[current.id].def || 0);
      addLog(state, `Found ${GEAR[item.id].name} — ${GEAR[item.id].desc} (weight ${GEAR[item.id].weight}).`, '#ffd97a');
      if (better) equipItem(state, gear);
      else addLog(state, `Kept in pack; equip it in the gear panel (I) when its gate comes.`, '#c9d4e8');
    }
  }
}

function enterRegion(state, index, fromWest) {
  const p = state.player;
  p.region = index;
  const reg = region(state);
  const gate = fromWest ? reg.westGate : reg.eastGate;
  p.x = gate.x + (fromWest ? 1 : -1);
  p.y = gate.y;
  state.bait = null;
  state.avalancheTiles = [];
  if (!reg.visited) {
    reg.visited = true;
    addLog(state, `Region ${index + 1}/9 — ${reg.name} (${reg.alt}m). ${reg.hazard}.`, '#ffd97a');
  } else if (state.quest.phase === 'return' && reg.changedNote && !reg.returnSeen) {
    reg.returnSeen = true;
    addLog(state, `Changed: ${reg.changedNote}`, '#ffb37a');
  } else {
    addLog(state, `Region ${index + 1}/9 — ${reg.name}.`, '#9fb4d8');
  }
  computeIntents(state);
}

// Terrain answers back after a step: ice slides, scree slips, wind shoves.
function terrainStep(state, dx, dy) {
  const p = state.player;
  const stats = playerStats(state);
  let t = tileAt(state, p.x, p.y);
  if (t === '~' && !stats.tags.has('icegrip')) {
    let slid = 0;
    while (tileAt(state, p.x, p.y) === '~' && slid < 8) {
      const nx = p.x + dx, ny = p.y + dy;
      if (!passable(state, nx, ny) || foeAt(state, nx, ny)) {
        p.hp -= 2; p.lastHurt = 'the ice';
        addLog(state, 'You skid across the ice and crash (+2). Crampons would stop this.', '#ff8a7a');
        break;
      }
      p.x = nx; p.y = ny; slid++;
    }
    if (slid) addLog(state, `The ice slides you ${slid} tile${slid > 1 ? 's' : ''} ${dirName(dx, dy)}.`, '#7ad7ff');
    t = tileAt(state, p.x, p.y);
  }
  if (t === ',') p.stamina = clamp(p.stamina - 1, 0, p.maxStamina);
  if (t === ':' && !stats.tags.has('scree')) {
    p.hp -= 2; p.lastHurt = 'steep scree';
    addLog(state, 'Steep scree gives way — you slip and bleed (+2). Trail Boots hold here.', '#ff8a7a');
  }
  if ((t === '»' || t === '«') && !stats.tags.has('windproof')) {
    const push = t === '»' ? -1 : 1;
    if (passable(state, p.x + push, p.y) && !foeAt(state, p.x + push, p.y)) {
      p.x += push;
      addLog(state, `A gust shoves you ${push < 0 ? 'west' : 'east'}. A Heavy Cloak anchors against this.`, '#7ad7ff');
    }
    p.stamina = clamp(p.stamina - 1, 0, p.maxStamina);
  }
  if (t === '!') readClue(state);
  if (t === '◎') questSiteStep(state);
  pickupAt(state);
  // Gates carry you between the nine regions.
  if (t === '>' && p.region < 8) enterRegion(state, p.region + 1, true);
  else if (t === '<' && p.region > 0) enterRegion(state, p.region - 1, false);
  else if (t === '<' && p.region === 0) {
    if (state.quest.done) finishRun(state, true);
    else addLog(state, 'The way home. The quest lies east — settle it first.', '#c9d4e8');
  }
}

function readClue(state) {
  if (!state.quest.clueRead) {
    state.quest.clueRead = true;
    addLog(state, state.world.clue, '#ffd97a');
  }
}

function questSiteStep(state) {
  const p = state.player;
  if (state.quest.done) return;
  if (state.quest.type === 'relic') {
    p.carryingRelic = true;
    addLog(state, 'You lift the Sun Relic. It is cold, heavy, and humming.', '#ffd97a');
    beginReturn(state, 'The Sun Relic is yours — now it must reach Region 1.');
  } else if (state.quest.type === 'curse') {
    addLog(state, 'The cursed shrine. Channel it with G — three times, under threat.', '#b79aff');
  } else {
    addLog(state, "The beast's lair. Oil burns it double; the spear bites deep.", '#ffb37a');
  }
}

function finishRun(state, won) {
  state.screen = won ? 'victory' : 'death';
  state.outcome = {
    won, turns: state.turn, kills: state.kills, gearFound: state.gearFound,
    region: state.player.region + 1, cause: state.player.lastHurt,
    quest: state.world.quest.title,
  };
}

function upkeep(state) {
  const p = state.player;
  const stats = playerStats(state);
  const reg = region(state);
  // Stamina: weight and altitude tax it; waiting and rations restore it.
  let regen = 2;
  if (stats.weight > 12) regen -= 1;
  if (reg.index >= 5 && !stats.tags.has('breath')) regen -= 2;
  if (p.stance === 'swift') regen += 1;
  p.stamina = clamp(p.stamina + regen, 0, p.maxStamina);
  if (reg.index >= 5 && !stats.tags.has('breath') && state.turn % 4 === 0)
    addLog(state, 'Thin air: stamina will not recover here. A Breath Mask (R5) answers this.', '#b79aff');
  // Warmth: cold regions drain it; cloaks and campfires answer.
  const cold = ['ice', 'dark', 'summit', 'avalanche'].includes(reg.theme);
  if (cold && !stats.tags.has('windproof') && state.turn % 2 === 0) p.warmth = clamp(p.warmth - 1, 0, 100);
  else if (!cold) p.warmth = clamp(p.warmth + 3, 0, 100);
  if (tileAt(state, p.x, p.y) === '+') p.warmth = clamp(p.warmth + 40, 0, 100);
  if (p.warmth <= 0 && state.turn % 2 === 0) { p.hp -= 1; p.lastHurt = 'the cold'; addLog(state, 'The cold is eating you (+1). Find fire + or a heavy cloak.', '#7ad7ff'); }
  if (p.carryingRelic) p.warmth = clamp(p.warmth - 2, 0, 100);
  // Avalanche Bowl: marked snow falls next turn — the telegraph is the choice.
  if (reg.theme === 'avalanche') {
    if (state.avalancheTiles.some((t) => t.x === p.x && t.y === p.y)) {
      if (stats.tags.has('anchor')) addLog(state, 'Snow crashes down; your rope anchor holds you.', '#8be9c9');
      else { damagePlayer(state, 7, 'The avalanche'); knockPlayer(state, -1, 0); }
    }
    state.avalancheTiles = [];
    for (let i = 0; i < 7; i++) {
      const x = clamp(p.x + state.rng.range(-5, 5), 1, 42);
      const y = clamp(p.y + state.rng.range(-3, 3), 1, 23);
      if (passable(state, x, y)) state.avalancheTiles.push({ x, y });
    }
    addLog(state, 'The bowl rumbles — marked snow falls next turn. Move off it.', '#ffb37a');
  } else state.avalancheTiles = [];
  if (state.bait) { state.bait.turns--; if (state.bait.turns <= 0) state.bait = null; }
  if (state.banner) { state.banner.turns--; if (state.banner.turns <= 0) state.banner = null; }
}

function endTurn(state) {
  if (state.screen !== 'play') return;
  state.turn++;
  enemyPhase(state);
  if (state.questEvent === 'beastDone') {
    state.questEvent = null;
    beginReturn(state, 'The Summit Beast is gone from the pass.');
  }
  upkeep(state);
  if (state.player.hp <= 0) { state.player.hp = 0; finishRun(state, false); return; }
  computeIntents(state);
}

function attackFoe(state, foe) {
  const p = state.player;
  const stats = playerStats(state);
  let dmg = stats.atk + state.rng.range(0, 2);
  const notes = [];
  if (tileAt(state, p.x, p.y) === "'") { dmg += 2; notes.push('high ground +2'); }
  const behind = Math.sign(p.x - foe.x) === -foe.facing[0] && Math.sign(p.y - foe.y) === -foe.facing[1];
  if (behind) { dmg += 3; notes.push('flank strike +3'); }
  if (FOES[foe.kind].beast && stats.tags.has('beastbane')) {
    dmg += 3; notes.push('beast-bane +3');
    if (p.stance === 'bold') { dmg += 3; notes.push('BEAST-BANE synergy +3'); }
  }
  if (tileAt(state, p.x, p.y) === '~' && stats.synergies.some((s) => s.id === 'icemastery')) { dmg += 3; notes.push('ICE MASTERY +3'); }
  if (foe.stun > 0 || foe.blind > 0) { dmg += 3; notes.push('helpless foe +3'); }
  if (p.stamina <= 0) { dmg = Math.max(1, dmg - 3); notes.push('exhausted -3'); }
  p.stamina = clamp(p.stamina - 1, 0, p.maxStamina);
  addLog(state, `You strike the ${FOES[foe.kind].name}${notes.length ? ' (' + notes.join(', ') + ')' : ''}.`, '#ffd97a');
  damageFoe(state, foe, Math.max(1, dmg), 'Your blow');
  wearGear(state, 'weapon');
  if (state.questEvent === 'beastDone') { state.questEvent = null; beginReturn(state, 'The Summit Beast is gone from the pass.'); }
}

// One verb per call; returns true when a turn was spent.
export function act(state, action) {
  if (state.screen !== 'play') return false;
  const p = state.player;
  const stats = playerStats(state);
  switch (action.type) {
    case 'move': {
      const { dx, dy } = action;
      p.facing = [dx, dy];
      const steps = action.sprint ? 2 : 1;
      if (action.sprint) {
        const cost = stats.stance.id === 'swift' ? 2 : 4;
        if (p.stamina < cost) { addLog(state, 'Too winded to sprint. Wait or eat (R).', '#ffb37a'); return false; }
        p.stamina -= cost;
      }
      for (let s = 0; s < steps; s++) {
        const nx = p.x + dx, ny = p.y + dy;
        const foe = foeAt(state, nx, ny);
        if (foe) { attackFoe(state, foe); break; }
        const t = tileAt(state, nx, ny);
        if (t === 'I') {
          if (stats.tags.has('icecut')) {
            region(state).tiles[ny][nx] = '.';
            addLog(state, 'Your ice axe cuts through the icefall — the short line is open.', '#7ad7ff');
            wearGear(state, 'weapon');
          } else addLog(state, 'An icefall I blocks the short line. An Ice Axe (R7) cuts it; scree detours around.', '#7ad7ff');
          break;
        }
        if (!passable(state, nx, ny)) {
          if (s === 0 && !action.sprint) addLog(state, `Rock blocks ${dirName(dx, dy)}. Cover # o T also breaks crossbow lanes.`, '#9fb4d8');
          break;
        }
        p.x = nx; p.y = ny;
        terrainStep(state, dx, dy);
        if (state.screen !== 'play') return true;
      }
      endTurn(state);
      return true;
    }
    case 'wait': {
      p.stamina = clamp(p.stamina + 4, 0, p.maxStamina);
      addLog(state, tileAt(state, p.x, p.y) === '+'
        ? 'You rest by the campfire. Warmth and breath return.'
        : 'You wait, watching intents. The marked tiles decide.', '#c9d4e8');
      endTurn(state);
      return true;
    }
    case 'stance': {
      if (p.stance === action.stance) return false;
      p.stance = action.stance;
      const s = playerStats(state).stance;
      addLog(state, `Stance: ${s.name} (${s.desc}). Switching costs the turn — commit.`, '#ffd97a');
      endTurn(state);
      return true;
    }
    case 'shove': {
      const { dx, dy } = action;
      p.facing = [dx, dy];
      if (p.stamina < 2) { addLog(state, 'Too winded to shove.', '#ffb37a'); return false; }
      const tx = p.x + dx, ty = p.y + dy;
      const foe = foeAt(state, tx, ty);
      if (tileAt(state, tx, ty) === 'o') {
        const bx = tx + dx, by = ty + dy;
        const behind = foeAt(state, bx, by);
        if (behind) {
          damageFoe(state, behind, 6, 'The shoved boulder');
          addLog(state, 'You shove the boulder into it. Terrain is a weapon.', '#ffd97a');
        } else if (passable(state, bx, by)) {
          region(state).tiles[ty][tx] = '.'; region(state).tiles[by][bx] = 'o';
          addLog(state, 'You shove the boulder — new cover, new lane.', '#c9d4e8');
        } else addLog(state, 'The boulder will not budge that way.', '#9fb4d8');
        p.stamina -= 2; endTurn(state); return true;
      }
      if (!foe) { addLog(state, 'Nothing to shove there. Shove foes onto ice, scree, or rock.', '#9fb4d8'); return false; }
      p.stamina -= 2;
      const reach = (stats.stance.id === 'guarded' ? 2 : 1) + (stats.tags.has('beastbane') ? 0 : 0);
      let cx = foe.x, cy = foe.y, moved = 0;
      for (let i = 0; i < reach; i++) {
        const nx = cx + dx, ny = cy + dy;
        if (!passable(state, nx, ny) || foeAt(state, nx, ny)) {
          damageFoe(state, foe, 4, 'The slam into rock');
          foe.stun = Math.max(foe.stun, 1);
          addLog(state, `The ${FOES[foe.kind].name} slams into rock — stunned!`, '#8be9c9');
          moved = -1; break;
        }
        cx = nx; cy = ny; moved++;
        const t = tileAt(state, cx, cy);
        if (t === '~' || t === ',') { // hazards carry the shove farther
          const hx = cx + dx, hy = cy + dy;
          if (passable(state, hx, hy) && !foeAt(state, hx, hy)) { cx = hx; cy = hy; }
          if (t === '~' && stats.synergies.some((s) => s.id === 'icemastery')) foe.stun = Math.max(foe.stun, 1);
          if (t === '~') addLog(state, `It skids across the ice${foe.stun ? ' and sprawls — stunned' : ''}.`, '#7ad7ff');
        }
        if (t === ':') { damageFoe(state, foe, 5, 'The scree tumble'); foe.stun = Math.max(foe.stun, 1); }
      }
      if (moved >= 0) { foe.x = cx; foe.y = cy; }
      addLog(state, `You shove the ${FOES[foe.kind].name} ${dirName(dx, dy)} — its intent tile is empty now.`, '#ffd97a');
      endTurn(state);
      return true;
    }
    case 'bait': {
      if (p.consumables.ration <= 0) { addLog(state, 'No rations left to bait with. Oil (O) flares instead.', '#ffb37a'); return false; }
      p.consumables.ration--;
      let bx = p.x + p.facing[0] * 2, by = p.y + p.facing[1] * 2;
      if (!passable(state, bx, by) || foeAt(state, bx, by)) { bx = p.x; by = p.y; }
      state.bait = { x: bx, y: by, turns: 3 };
      addLog(state, 'You toss a ration as bait. Beasts will chase food, not you — move!', '#8be9c9');
      endTurn(state);
      return true;
    }
    case 'stone': {
      if (p.consumables.stone <= 0) { addLog(state, 'No stones left.', '#ffb37a'); return false; }
      p.consumables.stone--;
      const { dx, dy } = action;
      p.facing = [dx, dy];
      let x = p.x, y = p.y, hit = false;
      for (let i = 0; i < 6; i++) {
        x += dx; y += dy;
        const foe = foeAt(state, x, y);
        if (foe) {
          damageFoe(state, foe, 2, 'Your stone');
          foe.stun = Math.max(foe.stun, 1);
          addLog(state, `The stone cracks the ${FOES[foe.kind].name} — distracted, intent wasted.`, '#ffd97a');
          hit = true; break;
        }
        const t = tileAt(state, x, y);
        if (t === ':' || t === ',') {
          addLog(state, 'The stone triggers a scree slide!', '#ffb37a');
          for (const f of region(state).enemies)
            if (f.hp > 0 && dist(f.x, f.y, x, y) <= 1) damageFoe(state, f, 5, 'The scree slide');
          hit = true; break;
        }
        if (!passable(state, x, y)) break;
      }
      if (!hit) addLog(state, 'The stone clatters away. Beasts turn toward the noise.', '#c9d4e8');
      endTurn(state);
      return true;
    }
    case 'oil': {
      if (p.consumables.oil <= 0) { addLog(state, 'No oil flasks left.', '#ffb37a'); return false; }
      p.consumables.oil--;
      const flare = stats.tags.has('light');
      let touched = 0;
      for (const foe of region(state).enemies) {
        if (foe.hp <= 0 || dist(foe.x, foe.y, p.x, p.y) > (flare ? 3 : 2)) continue;
        touched++;
        foe.blind = Math.max(foe.blind, 2);
        if (FOES[foe.kind].beast) damageFoe(state, foe, foe.kind === 'beast' ? 9 : 5, 'Burning oil');
      }
      p.warmth = clamp(p.warmth + 15, 0, 100);
      addLog(state, flare
        ? `FLARE BAIT: lantern + oil — ${touched} foe(s) blinded, beasts burning.`
        : `Oil flare — ${touched} foe(s) blinded. A lantern would widen it.`, '#ffb37a');
      endTurn(state);
      return true;
    }
    case 'herb': {
      if (p.consumables.herb <= 0) { addLog(state, 'No ember herbs left.', '#ffb37a'); return false; }
      p.consumables.herb--;
      p.hp = clamp(p.hp + 10, 0, p.maxHp);
      addLog(state, 'Ember herb: +10 HP. The turn still belongs to the foes.', '#8be9c9');
      endTurn(state);
      return true;
    }
    case 'ration': {
      if (p.consumables.ration <= 0) { addLog(state, 'No rations left.', '#ffb37a'); return false; }
      p.consumables.ration--;
      p.stamina = clamp(p.stamina + 8, 0, p.maxStamina);
      p.warmth = clamp(p.warmth + 15, 0, 100);
      addLog(state, 'Trail ration: +8 stamina, warmth returns.', '#8be9c9');
      endTurn(state);
      return true;
    }
    case 'interact': {
      const t = tileAt(state, p.x, p.y);
      if (t === '!') { readClue(state); return false; }
      if (t === '+') {
        p.warmth = 100; p.stamina = p.maxStamina; p.hp = clamp(p.hp + 5, 0, p.maxHp);
        addLog(state, 'You rest properly at the campfire (+5 HP). Foes still move — that is the price.', '#8be9c9');
        endTurn(state); return true;
      }
      if (state.quest.type === 'curse' && !state.quest.done
        && dist(p.x, p.y, state.world.site.x, state.world.site.y) <= 1 && p.region === 8) {
        state.quest.channels++;
        const backlash = 3 + state.quest.channels * 2;
        addLog(state, `You channel at the shrine (${state.quest.channels}/3). The curse lashes back.`, '#b79aff');
        damagePlayer(state, backlash, 'The curse backlash');
        if (state.quest.channels >= 3) beginReturn(state, 'The curse breaks with a sound like ice calving.');
        endTurn(state); return true;
      }
      if (t === '◎') { questSiteStep(state); return false; }
      addLog(state, 'Nothing to use here. Cairns !, campfires +, shrine ◎ answer to G.', '#9fb4d8');
      return false;
    }
    default: return false;
  }
}
