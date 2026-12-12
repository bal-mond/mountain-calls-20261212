// combat.js — the tactical heart: every foe telegraphs its intent, danger tiles are
// painted before they hurt, and a forecast prices your choices (wait / step / shove /
// bait / brace) in damage before you commit. Ordinary encounters are the puzzle.

import { FOES, GEAR, STANCES, TERRAIN, SYNERGIES } from './data.js';
import { dist, key, dirName, DIRS8, clamp } from './random.js';

export function region(state) { return state.world.regions[state.player.region]; }
export function tileAt(state, x, y, reg = region(state)) {
  if (x < 0 || y < 0 || x >= reg.tiles[0].length || y >= reg.tiles.length) return '#';
  return reg.tiles[y][x];
}
export function passable(state, x, y, reg = region(state)) {
  const t = TERRAIN[tileAt(state, x, y, reg)];
  return !!(t && t.pass);
}
export function foeAt(state, x, y, reg = region(state)) {
  return reg.enemies.find((e) => e.hp > 0 && e.x === x && e.y === y) || null;
}
export function addLog(state, msg, color = '#c9d4e8') {
  state.log.push({ msg, color, turn: state.turn });
  if (state.log.length > 60) state.log.shift();
}

export function playerStats(state) {
  const p = state.player;
  const equipped = Object.values(p.equipped).filter(Boolean);
  const tags = new Set(equipped.map((g) => GEAR[g.id].tag).filter(Boolean));
  const stance = STANCES.find((s) => s.id === p.stance) || STANCES[1];
  let atk = 3 + stance.atk, def = stance.def, weight = 0;
  for (const g of equipped) { atk += GEAR[g.id].atk || 0; def += GEAR[g.id].def || 0; }
  for (const g of p.pack) weight += GEAR[g.id].weight;
  if (p.carryingRelic) weight += GEAR.relic.weight;
  const owned = new Set(p.pack.map((g) => g.id));
  const synergies = SYNERGIES.filter((s) => s.needs.every((id) => owned.has(id)));
  return { atk, def, weight, tags, stance, synergies, owned };
}

export function damagePlayer(state, amount, source) {
  const p = state.player;
  const stats = playerStats(state);
  let dmg = Math.max(0, amount - Math.max(0, stats.def));
  if (stats.stance.id === 'swift' && tileAt(state, p.x, p.y) !== '=' && state.rng.chance(0.25)) {
    addLog(state, `You slip aside — ${source} misses entirely (SWIFT).`, '#8be9c9');
    return 0;
  }
  if (dmg > 0) {
    p.hp -= dmg;
    p.lastHurt = source;
    addLog(state, `${source} hits you for ${dmg}.`, '#ff8a7a');
  } else if (amount > 0) {
    addLog(state, `Your guard turns ${source} aside (0 damage).`, '#8be9c9');
  }
  return dmg;
}

export function damageFoe(state, foe, amount, source) {
  let dmg = amount;
  if (foe.guarding) dmg = Math.max(1, dmg - 3);
  foe.hp -= dmg;
  addLog(state, `${source} wounds the ${FOES[foe.kind].name} for ${dmg}${foe.hp > 0 ? ` (${foe.hp} HP left)` : ''}.`, '#ffd97a');
  if (foe.kind === 'beast' && foe.hp > 0 && foe.hp <= 7 && !state.quest.done) {
    foe.hp = 0;
    addLog(state, 'The Summit Beast breaks and flees into the storm — driven out!', '#8be9c9');
    state.questEvent = 'beastDone';
  } else if (foe.hp <= 0) {
    state.kills++;
    addLog(state, `The ${FOES[foe.kind].name} falls.`, '#8be9c9');
    if (foe.kind === 'beast' && !state.quest.done) state.questEvent = 'beastDone';
    if (state.rng.chance(0.45)) {
      const drop = state.rng.pick(['herb', 'ration', 'stone', 'oil']);
      region(state).items.push({ kind: 'consumable', id: drop, x: foe.x, y: foe.y });
    }
  }
  return dmg;
}

function lineTiles(state, x0, y0, dx, dy, maxLen) {
  const tiles = [];
  let x = x0, y = y0;
  for (let i = 0; i < maxLen; i++) {
    x += dx; y += dy;
    const t = tileAt(state, x, y);
    if (TERRAIN[t] && TERRAIN[t].cover) break;
    tiles.push({ x, y });
    if (!passable(state, x, y)) break;
  }
  return tiles;
}
function hasLos(state, foe) {
  const p = state.player;
  const dx = Math.sign(p.x - foe.x), dy = Math.sign(p.y - foe.y);
  if (!(foe.x === p.x || foe.y === p.y || Math.abs(p.x - foe.x) === Math.abs(p.y - foe.y))) return null;
  const tiles = lineTiles(state, foe.x, foe.y, dx, dy, 9);
  return tiles.some((t) => t.x === p.x && t.y === p.y) ? { dx, dy, tiles } : null;
}

export function computeIntents(state) {
  const p = state.player;
  for (const foe of region(state).enemies) {
    if (foe.hp <= 0) { foe.intent = null; continue; }
    const def = FOES[foe.kind];
    const d = dist(foe.x, foe.y, p.x, p.y);
    foe.facing = [Math.sign(p.x - foe.x) || foe.facing[0], Math.sign(p.y - foe.y)];
    const set = (kind, label, tiles, dmg) => { foe.intent = { kind, label, tiles, dmg }; };
    if (foe.stun > 0) { set('stunned', 'STUNNED — free hit', [], 0); continue; }
    if (foe.blind > 0) {
      set('blind', 'BLINDED — flails around itself',
        DIRS8.map(([dx, dy]) => ({ x: foe.x + dx, y: foe.y + dy })), def.dmg);
      continue;
    }
    if (state.bait && def.beast && dist(foe.x, foe.y, state.bait.x, state.bait.y) <= 7) {
      set('bait', 'LURED TO BAIT', [{ x: state.bait.x, y: state.bait.y }], 0); continue;
    }
    if (foe.kind === 'wolf') {
      if (d <= 1) set('strike', 'BITE', [{ x: p.x, y: p.y }], def.dmg);
      else if (d <= 3) set('lunge', 'LUNGE → your tile', [{ x: p.x, y: p.y }], def.dmg + 1);
      else set('circle', 'CIRCLES to flank you', [], 0);
    } else if (foe.kind === 'goat') {
      const los = hasLos(state, foe);
      if (d <= 1) set('strike', 'HEADBUTT', [{ x: p.x, y: p.y }], def.dmg);
      else if (los && d >= 2 && d <= 6) {
        if (foe.pawed) set('charge', 'CHARGE down the lane', los.tiles, def.dmg + 2);
        else set('paw', 'PAWS — charge next, step off lane', los.tiles, 0);
      } else set('circle', 'PICKS its way closer', [], 0);
    } else if (foe.kind === 'poacher') {
      const los = hasLos(state, foe);
      if (d <= 1) set('strike', 'CLUB', [{ x: p.x, y: p.y }], 3);
      else if (foe.aimed && los) set('shoot', 'SHOOT the red lane', los.tiles, def.dmg);
      else if (los && d <= 8) set('aim', 'AIMING — cover # or step off', los.tiles, 0);
      else set('reposition', 'REPOSITIONS for a lane', [], 0);
    } else if (foe.kind === 'wraith') {
      if (d <= 2) {
        const tiles = [];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) tiles.push({ x: foe.x + dx, y: foe.y + dy });
        set('chill', 'CHILL — 3×3 around it freezes', tiles, def.dmg);
      } else set('drift', region(state).theme === 'dark' ? 'DRIFTS in the dark (may blink)' : 'DRIFTS closer', [], 0);
    } else if (foe.kind === 'rockling') {
      if (d <= 1) set('strike', 'BASH + knockback', [{ x: p.x, y: p.y }], def.dmg);
      else if (d >= 3 && d <= 6 && state.turn % 2 === 0) set('hurl', 'HURL rock → your tile', [{ x: p.x, y: p.y }], def.dmg);
      else set('guard', 'GUARDS — shove onto ice/scree', [], 0);
    } else if (foe.kind === 'beast') {
      const los = hasLos(state, foe);
      if (d <= 1) set('strike', 'MAUL', [{ x: p.x, y: p.y }], def.dmg);
      else if (d <= 3 && state.turn % 3 === 0) {
        const tiles = [];
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) tiles.push({ x: foe.x + dx, y: foe.y + dy });
        set('roar', 'ROAR — drains stamina in the ring', tiles, 2);
      } else if (los && d >= 2 && d <= 6 && foe.pawed) set('charge', 'CHARGE down the lane', los.tiles, def.dmg);
      else if (los && d >= 2 && d <= 6) set('paw', 'SCRAPES the snow — charge next', los.tiles, 0);
      else set('circle', 'STALKS you', [], 0);
    }
  }
}

export function dangerMap(state) {
  const map = new Map();
  for (const foe of region(state).enemies) {
    if (foe.hp <= 0 || !foe.intent || foe.intent.dmg <= 0) continue;
    for (const t of foe.intent.tiles) map.set(key(t.x, t.y), (map.get(key(t.x, t.y)) || 0) + foe.intent.dmg);
  }
  for (const t of state.avalancheTiles || []) map.set(key(t.x, t.y), (map.get(key(t.x, t.y)) || 0) + 5);
  return map;
}

function stepToward(state, foe, tx, ty) {
  const options = DIRS8
    .map(([dx, dy]) => ({ x: foe.x + dx, y: foe.y + dy }))
    .filter((t) => passable(state, t.x, t.y) && !foeAt(state, t.x, t.y)
      && !(t.x === state.player.x && t.y === state.player.y))
    .sort((a, b) => dist(a.x, a.y, tx, ty) - dist(b.x, b.y, tx, ty));
  if (options.length && dist(options[0].x, options[0].y, tx, ty) < dist(foe.x, foe.y, tx, ty)) {
    foe.x = options[0].x; foe.y = options[0].y;
    return true;
  }
  return false;
}

export function enemyPhase(state) {
  const p = state.player;
  for (const foe of region(state).enemies) {
    if (foe.hp <= 0 || p.hp <= 0) continue;
    const def = FOES[foe.kind];
    const intent = foe.intent || { kind: 'circle', tiles: [], dmg: 0 };
    foe.guarding = false;
    if (foe.stun > 0) { foe.stun--; continue; }
    if (foe.blind > 0) {
      foe.blind--;
      if (dist(foe.x, foe.y, p.x, p.y) <= 1) damagePlayer(state, def.dmg, `The blinded ${def.name}`);
      else addLog(state, `The ${def.name} flails at empty snow.`, '#9fb4d8');
      continue;
    }
    switch (intent.kind) {
      case 'bait': {
        if (state.bait && dist(foe.x, foe.y, state.bait.x, state.bait.y) <= 1) {
          addLog(state, `The ${def.name} tears at your bait instead of you.`, '#8be9c9');
          state.bait = null; foe.stun = 1;
        } else if (state.bait) stepToward(state, foe, state.bait.x, state.bait.y);
        break;
      }
      case 'strike': {
        if (dist(foe.x, foe.y, p.x, p.y) <= 1) {
          damagePlayer(state, intent.dmg, `The ${def.name}`);
          if (foe.kind === 'rockling') knockPlayer(state, Math.sign(p.x - foe.x), Math.sign(p.y - foe.y));
        } else stepToward(state, foe, p.x, p.y);
        break;
      }
      case 'lunge': {
        const t = intent.tiles[0];
        if (t && p.x === t.x && p.y === t.y) {
          foe.x = clamp(p.x - Math.sign(p.x - foe.x), 1, 42); foe.y = p.y;
          damagePlayer(state, intent.dmg, `The lunging ${def.name}`);
        } else if (t && passable(state, t.x, t.y) && !foeAt(state, t.x, t.y)) {
          foe.x = t.x; foe.y = t.y;
          addLog(state, `The ${def.name} lunges into the tile you left — off-balance!`, '#8be9c9');
          foe.stun = 1;
        }
        break;
      }
      case 'paw': foe.pawed = true; addLog(state, `The ${def.name} paws the snow. The lane is marked.`, '#ffb37a'); break;
      case 'aim': foe.aimed = true; addLog(state, `The ${def.name} aims. Break the lane or take cover.`, '#ffb37a'); break;
      case 'shoot': {
        foe.aimed = false;
        const onLane = intent.tiles.some((t) => t.x === p.x && t.y === p.y);
        const stats = playerStats(state);
        if (onLane && hasLos(state, foe)) {
          if (stats.tags.has('boltblock') && state.rng.chance(0.7))
            addLog(state, 'The bolt cracks against your Sun Shield.', '#8be9c9');
          else damagePlayer(state, intent.dmg, `The ${def.name}'s bolt`);
        } else addLog(state, `The ${def.name}'s bolt whistles through empty air.`, '#8be9c9');
        break;
      }
      case 'charge': {
        foe.pawed = false;
        const dx = Math.sign(p.x - foe.x) || foe.facing[0];
        const dy = (foe.x === p.x || Math.abs(p.x - foe.x) === Math.abs(p.y - foe.y)) ? Math.sign(p.y - foe.y) : 0;
        let hitWall = false;
        for (let i = 0; i < 7; i++) {
          const nx = foe.x + dx, ny = foe.y + dy;
          if (nx === p.x && ny === p.y) {
            damagePlayer(state, intent.dmg, `The charging ${def.name}`);
            knockPlayer(state, dx, dy);
            break;
          }
          if (!passable(state, nx, ny) || foeAt(state, nx, ny)) { hitWall = true; break; }
          foe.x = nx; foe.y = ny;
        }
        if (hitWall) { foe.stun = 1; addLog(state, `The ${def.name} charges into rock and staggers — free hit!`, '#8be9c9'); }
        break;
      }
      case 'chill': {
        if (intent.tiles.some((t) => t.x === p.x && t.y === p.y)) {
          damagePlayer(state, intent.dmg, `The ${def.name}'s chill`);
          p.warmth = clamp(p.warmth - 12, 0, 100); p.stamina = clamp(p.stamina - 2, 0, 20);
        } else stepToward(state, foe, p.x, p.y);
        break;
      }
      case 'hurl': {
        const t = intent.tiles[0];
        if (t && p.x === t.x && p.y === t.y) damagePlayer(state, intent.dmg, `The ${def.name}'s hurled rock`);
        else addLog(state, 'A hurled rock shatters where you stood.', '#8be9c9');
        break;
      }
      case 'roar': {
        if (intent.tiles.some((t) => t.x === p.x && t.y === p.y)) {
          p.stamina = clamp(p.stamina - 6, 0, 20);
          damagePlayer(state, 2, "The beast's roar");
        }
        break;
      }
      case 'guard': foe.guarding = true; break;
      case 'drift': {
        if (region(state).theme === 'dark' && dist(foe.x, foe.y, p.x, p.y) > 5 && !playerStats(state).tags.has('light')) {
          const t = { x: clamp(p.x + state.rng.range(-2, 2), 1, 42), y: clamp(p.y + state.rng.range(-2, 2), 1, 23) };
          if (passable(state, t.x, t.y) && !foeAt(state, t.x, t.y)) { foe.x = t.x; foe.y = t.y; addLog(state, 'Something cold blinks closer in the dark…', '#b79aff'); }
        } else stepToward(state, foe, p.x, p.y);
        break;
      }
      default: { // circle / reposition / stalk: wolves aim for your flank
        if (foe.kind === 'wolf') {
          const fx = p.x - p.facing[0], fy = p.y - p.facing[1];
          if (!stepToward(state, foe, fx, fy)) stepToward(state, foe, p.x, p.y);
        } else if (foe.kind === 'poacher') {
          if (!hasLos(state, foe)) stepToward(state, foe, p.x, p.y);
        } else stepToward(state, foe, p.x, p.y);
      }
    }
  }
}

export function knockPlayer(state, dx, dy) {
  const p = state.player;
  const stats = playerStats(state);
  if (stats.tags.has('windproof') && stats.tags.has('scree')) {
    addLog(state, 'ANCHORED: you do not budge.', '#8be9c9');
    return;
  }
  const nx = p.x + dx, ny = p.y + dy;
  if (passable(state, nx, ny) && !foeAt(state, nx, ny)) { p.x = nx; p.y = ny; }
  else { p.hp -= 2; addLog(state, 'You slam into rock (+2 damage).', '#ff8a7a'); }
}

// The forecast: prices the ordinary encounter before you move. This panel is the game.
export function forecastLines(state) {
  const p = state.player;
  const danger = dangerMap(state);
  const stats = playerStats(state);
  const lines = [];
  const here = danger.get(key(p.x, p.y)) || 0;
  const foes = region(state).enemies.filter((e) => e.hp > 0 && e.intent);
  if (!foes.length) {
    lines.push('No foes in sight — spend the turn on gear, rest, or the route east.');
    return lines;
  }
  const mitigated = Math.max(0, here - Math.max(0, stats.def));
  lines.push(here > 0
    ? `WAIT here: take ~${mitigated} dmg in ${stats.stance.name} stance.`
    : 'WAIT here: no telegraphed hit lands on you.');
  // Safest step, terrain priced in.
  let best = null;
  for (const [dx, dy, name] of DIRS8) {
    const x = p.x + dx, y = p.y + dy;
    if (!passable(state, x, y) || foeAt(state, x, y)) continue;
    const t = tileAt(state, x, y);
    let cost = danger.get(key(x, y)) || 0;
    let note = '';
    if (t === '~' && !stats.tags.has('icegrip')) { cost += 3; note = 'ice slide!'; }
    if (t === ':' && !stats.tags.has('scree')) { cost += 3; note = 'steep scree slip'; }
    if ((t === '»' || t === '«') && !stats.tags.has('windproof')) { cost += 2; note = 'gust shoves you'; }
    if (t === "'") note = 'high ground +2 dmg';
    if (!best || cost < best.cost) best = { name, cost, note };
  }
  if (best) lines.push(`SAFEST STEP: ${best.name} — ${best.cost} priced dmg${best.note ? ' (' + best.note + ')' : ''}.`);
  // Shove opportunity onto hazard.
  for (const foe of foes) {
    if (dist(foe.x, foe.y, p.x, p.y) !== 1) continue;
    const dx = Math.sign(foe.x - p.x), dy = Math.sign(foe.y - p.y);
    const bx = foe.x + dx, by = foe.y + dy;
    const bt = tileAt(state, bx, by);
    if (!passable(state, bx, by)) lines.push(`SHOVE ${dirName(dx, dy)}: ${FOES[foe.kind].name} slams rock — stunned, free hit.`);
    else if (bt === '~') lines.push(`SHOVE ${dirName(dx, dy)}: ${FOES[foe.kind].name} skids on ice${stats.synergies.some((s) => s.id === 'icemastery') ? ' (ICE MASTERY stuns)' : ''}.`);
    else if (bt === ':') lines.push(`SHOVE ${dirName(dx, dy)}: ${FOES[foe.kind].name} tumbles down steep scree.`);
    else lines.push(`SHOVE ${dirName(dx, dy)}: push the ${FOES[foe.kind].name} off its intent tile.`);
    break;
  }
  const beasts = foes.filter((e) => FOES[e.kind].beast);
  if (beasts.length && (p.consumables.ration > 0 || p.consumables.oil > 0))
    lines.push(`BAIT (B): ${beasts.length} beast${beasts.length > 1 ? 's' : ''} will chase food, not you, for a turn.`);
  if (foes.some((e) => e.intent.kind === 'aim' || e.intent.kind === 'shoot'))
    lines.push('CROSSBOW LANE: step off the red line or behind cover # o T.');
  if (here >= 8 && stats.stance.id !== 'guarded')
    lines.push('BRACE: GUARDED stance (2) cuts the incoming hit by 3.');
  if (p.stamina >= 3 && here > 0)
    lines.push('FLEE: Shift+move sprints 2 tiles — stamina buys distance.');
  return lines.slice(0, 5);
}
