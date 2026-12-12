// render.js — colored ASCII on canvas: framed panels, a map that reads at a glance,
// intent markers on danger tiles, minimap of the nine regions, log, sheet, tracker.

import { MAP_W, MAP_H, REGIONS, GEAR, FOES, STANCES, CONSUMABLES, CONTROLS, QUESTS } from './data.js';
import { region, tileAt, playerStats, dangerMap } from './combat.js';
import { forecastLines } from './combat.js';
import { key, dist } from './random.js';
import { questForSeed } from './world.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;
const MONO = "'DejaVu Sans Mono','Liberation Mono',monospace";
const INK = '#dbe6f7', DIM = '#8fa3c4', GOLD = '#ffd97a', RED = '#ff8a7a', GREEN = '#8be9c9', CYAN = '#7ad7ff';

const TILE_STYLE = {
  '#': ['#5b6b8c', '#141b2e'], '^': ['#aebfe0', '#1a2338'], 'T': ['#4ecb8f', '#0e2418'],
  '.': ['#93a7c9', '#101827'], ',': ['#c9a86a', '#211a10'], ':': ['#e0a458', '#2a1c0c'],
  '~': ['#aee9ff', '#0d2b3d'], '=': ['#d8b078', '#241a0e'], '»': ['#7ad7ff', '#10263a'],
  '«': ['#ffb37a', '#2a1c10'], 'I': ['#dff6ff', '#17455e'], '*': ['#b79aff', '#1e1638'],
  '!': ['#ffd97a', '#2e2410'], '>': ['#8be9c9', '#0e2a20'], '<': ['#8be9c9', '#0e2a20'],
  '◎': ['#ffd97a', '#33270e'], '+': ['#ffb37a', '#2e1a0c'], 'o': ['#9aa7bd', '#1a2130'],
  "'": ['#e8eefc', '#232c44'],
};
const FOE_COLOR = { wolf: '#ff9d7a', goat: '#e8d8a8', poacher: '#ff7a9d', wraith: '#b79aff', rockling: '#c9b8a8', beast: '#ff5a5a' };
const ITEM_GLYPH = { herb: 'h', ration: 'r', oil: 'f', stone: 's' };

function text(ctx, str, x, y, { size = 14, color = INK, bold = false, align = 'left' } = {}) {
  ctx.font = `${bold ? '700 ' : ''}${size}px ${MONO}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}
function wrap(str, maxChars) {
  const words = String(str).split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > maxChars && line) { lines.push(line); line = w; }
    else line = (line + ' ' + w).trim();
  }
  if (line) lines.push(line);
  return lines;
}
function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = 'rgba(13,19,34,0.94)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#3d5178';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.strokeStyle = 'rgba(122,215,255,0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
  if (title) {
    ctx.fillStyle = '#0d1322';
    const tw = title.length * 9 + 18;
    ctx.fillRect(x + 14, y - 1, tw, 18);
    text(ctx, title, x + 22, y + 13, { size: 13, color: GOLD, bold: true });
  }
}
function bar(ctx, x, y, w, frac, color, label, value) {
  text(ctx, label, x, y + 11, { size: 12, color: DIM, bold: true });
  ctx.fillStyle = '#1c2740'; ctx.fillRect(x + 52, y, w, 13);
  ctx.fillStyle = color; ctx.fillRect(x + 52, y, Math.max(0, Math.min(1, frac)) * w, 13);
  ctx.strokeStyle = '#3d5178'; ctx.strokeRect(x + 52, y, w, 13);
  text(ctx, value, x + 58 + w, y + 11, { size: 12, color: INK, bold: true });
}

export function draw(ctx, state) {
  ctx.fillStyle = '#070b16';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // faint starfield / snowfall backdrop
  ctx.fillStyle = 'rgba(174,233,255,0.5)';
  for (let i = 0; i < 90; i++) {
    const x = (i * 173) % VIEW_W, y = (i * 97) % VIEW_H;
    ctx.fillRect(x, y, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
  }
  if (state.screen === 'title') return drawTitle(ctx, state);
  drawHeader(ctx, state);
  drawMap(ctx, state);
  drawSide(ctx, state);
  drawBottom(ctx, state);
  if (state.banner) drawBanner(ctx, state);
  if (state.screen === 'gear') drawGear(ctx, state);
  if (state.screen === 'help') drawHelp(ctx, state);
  if (state.screen === 'death' || state.screen === 'victory') drawEnd(ctx, state);
}

function drawHeader(ctx, state) {
  const p = state.player;
  const reg = region(state);
  ctx.fillStyle = '#0d1526'; ctx.fillRect(0, 0, VIEW_W, 44);
  ctx.strokeStyle = '#3d5178'; ctx.beginPath(); ctx.moveTo(0, 44); ctx.lineTo(VIEW_W, 44); ctx.stroke();
  text(ctx, 'WHEN THE MOUNTAIN CALLS', 16, 29, { size: 19, color: GOLD, bold: true });
  text(ctx, `seed ${state.seed}`, 392, 29, { size: 14, color: CYAN, bold: true });
  text(ctx, `REGION ${p.region + 1}/9 · ${reg.name} · ${reg.alt}m`, 560, 29, { size: 15, color: INK, bold: true });
  const phase = state.quest.done ? 'RETURN WEST ◀' : 'OUTBOUND ▶';
  text(ctx, `${phase} · turn ${state.turn}`, VIEW_W - 16, 29, { size: 15, color: state.quest.done ? '#ffb37a' : GREEN, bold: true, align: 'right' });
}

function drawMap(ctx, state) {
  const p = state.player;
  const reg = region(state);
  panel(ctx, 12, 54, 752, 548, `REGION ${p.region + 1} — ${reg.name.toUpperCase()} · ${reg.hazard}`);
  const ox = 36, oy = 92, cw = 16, ch = 19;
  const danger = dangerMap(state);
  const warning = new Set();
  for (const foe of reg.enemies) {
    if (foe.hp > 0 && foe.intent && foe.intent.dmg === 0)
      for (const t of foe.intent.tiles) warning.add(key(t.x, t.y));
  }
  const stats = playerStats(state);
  const sight = reg.theme === 'dark' ? (stats.tags.has('light') ? 10 : 4) : 99;
  ctx.textAlign = 'center';
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const t = tileAt(state, x, y);
      const [fg, bg] = TILE_STYLE[t] || TILE_STYLE['.'];
      const px = ox + x * cw, py = oy + y * ch;
      ctx.fillStyle = bg; ctx.fillRect(px, py, cw, ch);
      const d = danger.get(key(x, y)) || 0;
      if (d === 0 && warning.has(key(x, y))) {
        ctx.fillStyle = 'rgba(255,180,80,0.30)';
        ctx.fillRect(px, py, cw, ch);
        ctx.strokeStyle = 'rgba(255,190,100,0.75)'; ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, cw - 1, ch - 1);
      }
      if (d > 0) {
        ctx.fillStyle = d >= 8 ? 'rgba(255,60,60,0.55)' : 'rgba(255,90,60,0.38)';
        ctx.fillRect(px, py, cw, ch);
        ctx.strokeStyle = 'rgba(255,120,100,0.9)'; ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, cw - 1, ch - 1);
      }
      const dimmed = dist(x, y, p.x, p.y) > sight;
      ctx.globalAlpha = dimmed ? 0.22 : 1;
      ctx.font = `700 15px ${MONO}`;
      ctx.fillStyle = fg;
      const glyph = t === '.' && (x * 7 + y * 13) % 11 === 0 ? '·' : t;
      ctx.fillText(glyph, px + cw / 2, py + 15);
      if (d > 0 && !dimmed) {
        ctx.font = `700 9px ${MONO}`; ctx.fillStyle = '#ffe2d8';
        ctx.fillText('×' + d, px + cw / 2, py + 9);
      }
      ctx.globalAlpha = 1;
    }
  }
  // items
  for (const item of reg.items) {
    const px = ox + item.x * cw, py = oy + item.y * ch;
    ctx.font = `700 15px ${MONO}`; ctx.textAlign = 'center';
    if (item.kind === 'gear') {
      ctx.fillStyle = 'rgba(255,217,122,0.25)'; ctx.fillRect(px, py, cw, ch);
      ctx.fillStyle = GOLD; ctx.fillText(GEAR[item.id].glyph, px + cw / 2, py + 15);
    } else {
      ctx.fillStyle = '#a8e6b8'; ctx.fillText(ITEM_GLYPH[item.id] || '?', px + cw / 2, py + 15);
    }
  }
  if (state.bait) {
    const px = ox + state.bait.x * cw, py = oy + state.bait.y * ch;
    ctx.fillStyle = 'rgba(139,233,201,0.4)'; ctx.fillRect(px, py, cw, ch);
    ctx.font = `700 15px ${MONO}`; ctx.fillStyle = GREEN; ctx.textAlign = 'center';
    ctx.fillText('r', px + cw / 2, py + 15);
  }
  // foes with intent badges + HP ticks
  for (const foe of reg.enemies) {
    if (foe.hp <= 0) continue;
    const px = ox + foe.x * cw, py = oy + foe.y * ch;
    const dimmed = dist(foe.x, foe.y, p.x, p.y) > sight;
    ctx.globalAlpha = dimmed ? 0.25 : 1;
    ctx.fillStyle = 'rgba(40,10,16,0.85)'; ctx.fillRect(px, py, cw, ch);
    ctx.font = `700 16px ${MONO}`; ctx.textAlign = 'center';
    ctx.fillStyle = FOE_COLOR[foe.kind] || RED;
    ctx.fillText(FOES[foe.kind].glyph, px + cw / 2, py + 15);
    const badge = foe.stun > 0 ? 'z' : foe.blind > 0 ? '?' : foe.intent && foe.intent.dmg > 0 ? '!' : '·';
    ctx.font = `700 10px ${MONO}`;
    ctx.fillStyle = badge === '!' ? '#ff5a5a' : badge === 'z' ? CYAN : DIM;
    ctx.fillText(badge, px + cw - 3, py + 9);
    const frac = Math.max(0, foe.hp / FOES[foe.kind].hp);
    ctx.fillStyle = '#2a1220'; ctx.fillRect(px + 1, py + ch - 3, cw - 2, 2);
    ctx.fillStyle = frac > 0.4 ? '#ff9d7a' : '#ff5a5a'; ctx.fillRect(px + 1, py + ch - 3, (cw - 2) * frac, 2);
    ctx.globalAlpha = 1;
  }
  // the adventurer
  const px = ox + p.x * cw, py = oy + p.y * ch;
  ctx.fillStyle = GOLD; ctx.fillRect(px - 1, py - 1, cw + 2, ch + 2);
  ctx.font = `700 17px ${MONO}`; ctx.textAlign = 'center'; ctx.fillStyle = '#1a1408';
  ctx.fillText('@', px + cw / 2, py + 16);
  text(ctx, '@ you · ! intent hurts · ×N priced dmg · amber=lane next · #oT cover · ~ ice · ,: scree · » gust · ◎ quest',
    36, 588, { size: 12.5, color: DIM });
}

function drawSide(ctx, state) {
  const p = state.player;
  const stats = playerStats(state);
  const x = 776, w = 492;
  panel(ctx, x, 54, w, 548, 'ADVENTURER · QUEST · INTENTS · FORECAST');
  let y = 88;
  bar(ctx, x + 18, y, 210, p.hp / p.maxHp, p.hp > 12 ? '#4ecb8f' : '#ff5a5a', 'HP', `${p.hp}/${p.maxHp}`);
  text(ctx, `ATK ${stats.atk} DEF ${stats.def} pack ${stats.weight}/18`, x + 332, y + 11, { size: 12.5, color: INK, bold: true });
  y += 22;
  bar(ctx, x + 18, y, 210, p.stamina / p.maxStamina, CYAN, 'STAM', `${p.stamina}/${p.maxStamina}`);
  text(ctx, `kills ${state.kills} · gear ${state.gearFound}`, x + 332, y + 11, { size: 12.5, color: DIM });
  y += 22;
  bar(ctx, x + 18, y, 210, p.warmth / 100, '#ffb37a', 'WARM', `${Math.round(p.warmth)}`);
  text(ctx, p.carryingRelic ? '◎ relic carried (+4)' : 'cloak+fire vs cold', x + 332, y + 11, { size: 12, color: p.carryingRelic ? GOLD : DIM });
  y += 30;
  // stance boxes
  STANCES.forEach((s, i) => {
    const bx = x + 18 + i * 156;
    const active = p.stance === s.id;
    ctx.fillStyle = active ? '#2e2410' : '#131c30';
    ctx.fillRect(bx, y, 148, 38);
    ctx.strokeStyle = active ? GOLD : '#3d5178'; ctx.lineWidth = active ? 2 : 1;
    ctx.strokeRect(bx, y, 148, 38);
    text(ctx, `${s.key} ${s.name}`, bx + 8, y + 16, { size: 13, color: active ? GOLD : INK, bold: true });
    text(ctx, s.desc, bx + 8, y + 32, { size: 10.5, color: DIM });
  });
  y += 50;
  // quest tracker + clue
  text(ctx, `QUEST: ${state.world.quest.title}${state.quest.done ? ' — SETTLED, RETURN WEST' : ''}`, x + 18, y, { size: 14, color: GOLD, bold: true });
  y += 17;
  const clueText = state.quest.clueRead ? state.world.clue : 'Clue: read the cairn ! in Region 1 — it never lies.';
  for (const line of wrap(clueText, 63).slice(0, 3)) { text(ctx, line, x + 18, y, { size: 11.5, color: '#ffe9b0' }); y += 14; }
  // minimap of nine regions
  y += 4;
  REGIONS.forEach((r, i) => {
    const bx = x + 18 + i * 51;
    const here = p.region === i;
    ctx.fillStyle = here ? '#2e2410' : state.world.regions[i].visited ? '#16233c' : '#0f1626';
    ctx.fillRect(bx, y, 47, 40);
    ctx.strokeStyle = here ? GOLD : i === 8 ? '#b79aff' : '#3d5178';
    ctx.strokeRect(bx, y, 47, 40);
    text(ctx, `${i + 1}${i === 8 ? '◎' : ''}${here ? '@' : ''}`, bx + 23, y + 16, { size: 12, color: here ? GOLD : INK, bold: true, align: 'center' });
    text(ctx, r.short, bx + 23, y + 31, { size: 9, color: DIM, align: 'center' });
    if (i < 8) text(ctx, state.quest.done ? '◀' : '▶', bx + 49, y + 24, { size: 9, color: DIM, align: 'center' });
  });
  y += 54;
  // enemy intents
  text(ctx, 'ENEMY INTENTS — telegraphed, priced, avoidable', x + 18, y, { size: 13, color: RED, bold: true });
  y += 18;
  const foes = region(state).enemies.filter((e) => e.hp > 0);
  if (!foes.length) { text(ctx, '  (region clear — route, gear and rest are the choices)', x + 18, y, { size: 12, color: DIM }); y += 16; }
  for (const foe of foes.slice(0, 4)) {
    const intent = foe.intent || { label: '—', dmg: 0 };
    text(ctx, `${FOES[foe.kind].glyph} ${FOES[foe.kind].name} ${foe.hp}HP`, x + 18, y, { size: 12.5, color: FOE_COLOR[foe.kind], bold: true });
    text(ctx, `${intent.label}${intent.dmg ? ' · ' + intent.dmg + ' dmg' : ''}`, x + 172, y, { size: 11.5, color: intent.dmg ? '#ffb0a0' : DIM });
    y += 16;
  }
  y += 6;
  text(ctx, 'TURN FORECAST — what each choice costs', x + 18, y, { size: 13, color: CYAN, bold: true });
  y += 18;
  for (const line of forecastLines(state)) {
    for (const wl of wrap('▸ ' + line, 66).slice(0, 2)) { text(ctx, wl, x + 18, y, { size: 12, color: '#cfe8ff' }); y += 15; }
  }
  // gear summary pinned to panel foot
  const gy = 54 + 548 - 52;
  ctx.strokeStyle = '#3d5178'; ctx.beginPath(); ctx.moveTo(x + 14, gy - 8); ctx.lineTo(x + w - 14, gy - 8); ctx.stroke();
  const eq = Object.values(p.equipped).filter(Boolean).map((g) => GEAR[g.id].name.replace('Wolf-Bane ','').replace('Storm ','').replace('Heavy ','').replace('Breath ','').replace('Sun ','')).join(' · ');
  text(ctx, 'GEAR: ' + (eq || 'nothing equipped'), x + 18, gy + 8, { size: 11.5, color: INK });
  const syn = stats.synergies.map((s) => s.name).join(' + ');
  text(ctx, syn ? 'SYNERGY: ' + syn : 'SYNERGY: pair crampons+ice axe, lantern+oil, cloak+boots…',
    x + 18, gy + 26, { size: 11.5, color: syn ? GREEN : DIM });
  text(ctx, `H herb×${p.consumables.herb}  R ration×${p.consumables.ration}  O oil×${p.consumables.oil}  T stone×${p.consumables.stone}  ·  I gear panel`,
    x + 18, gy + 44, { size: 11.5, color: DIM });
}

function drawBottom(ctx, state) {
  panel(ctx, 12, 612, 752, 176, 'LOG');
  let y = 640;
  for (const entry of state.log.slice(-7)) {
    for (const line of wrap(entry.msg, 96).slice(0, 2)) {
      if (y > 776) break;
      text(ctx, line, 28, y, { size: 13, color: entry.color });
      y += 17;
    }
  }
  panel(ctx, 776, 612, 492, 176, state.pending ? `CHOOSE DIRECTION — ${state.pending.toUpperCase()}` : 'CONTROLS');
  y = 640;
  const lines = state.pending
    ? [`Press a direction to ${state.pending} (WASD / arrows / QEZC).`, 'Esc cancels. The forecast already priced this turn.']
    : wrap(CONTROLS, 60);
  for (const line of lines.slice(0, 5)) { text(ctx, line, 794, y, { size: 12.5, color: INK }); y += 17; }
  text(ctx, 'Original code & ASCII art by bal-mond · no external assets', 794, 752, { size: 11.5, color: DIM });
  text(ctx, 'Death ends the run. The pass changes on the way back.', 794, 770, { size: 11.5, color: '#ffb37a' });
}

function drawBanner(ctx, state) {
  const b = state.banner;
  panel(ctx, 70, 104, 640, 122, 'THE MOUNTAIN ANSWERS');
  text(ctx, b.title, 390, 142, { size: 19, color: GOLD, bold: true, align: 'center' });
  b.lines.forEach((line, i) => text(ctx, line, 390, 168 + i * 19, { size: 13, color: INK, align: 'center' }));
}

const MOUNTAIN = [
  '                              /\\',
  '                             /  \\        *',
  '                    /\\      / /\\ \\',
  '                   /  \\    / /  \\ \\       /\\',
  '          /\\      / /\\ \\  / /    \\ \\     /  \\',
  '         /  \\    / /  \\ \\/ /  ◎   \\ \\   / /\\ \\',
  '   /\\   / /\\ \\  / /    \\  /  shrine \\ \\ / /  \\ \\',
  '  /  \\ / /  \\ \\/ /      \\/____________\\/ /    \\ \\',
  ' / T  \\/ /    \\  /  T   @  . . . > > >   /  T   \\ \\',
  '/__T___\\/______\\/_______________________/________\\_\\',
];

function drawTitle(ctx, state) {
  MOUNTAIN.forEach((line, i) => {
    text(ctx, line, 640, 92 + i * 21, { size: 17, color: i < 3 ? '#dfeaff' : i < 7 ? '#8fb4e0' : '#4ecb8f', bold: true, align: 'center' });
  });
  text(ctx, 'WHEN THE MOUNTAIN CALLS', 640, 352, { size: 44, color: GOLD, bold: true, align: 'center' });
  text(ctx, 'an original ASCII roguelike · nine seeded regions · one @ · one quest · a changed way home',
    640, 382, { size: 15, color: INK, align: 'center' });
  panel(ctx, 290, 404, 700, 118, 'SEED — type to change, Enter to climb');
  text(ctx, `SEED: ${state.seedEntry || '—'}▌`, 640, 444, { size: 24, color: CYAN, bold: true, align: 'center' });
  const q = QUESTS[questForSeed(state.seedEntry || 'MOUNTAIN')];
  text(ctx, `This seed's quest: ${q.title}`, 640, 474, { size: 16, color: GOLD, bold: true, align: 'center' });
  text(ctx, q.goal, 640, 498, { size: 13, color: DIM, align: 'center' });
  // nine-region strip
  REGIONS.forEach((r, i) => {
    const bx = 190 + i * 102;
    ctx.fillStyle = '#101a2e'; ctx.fillRect(bx, 540, 94, 52);
    ctx.strokeStyle = i === 8 ? '#b79aff' : '#3d5178'; ctx.strokeRect(bx, 540, 94, 52);
    text(ctx, `${i + 1}${i === 8 ? ' ◎' : ''}`, bx + 47, 562, { size: 15, color: GOLD, bold: true, align: 'center' });
    text(ctx, r.name, bx + 47, 580, { size: 9.5, color: DIM, align: 'center' });
  });
  const bullets = [
    'Every foe telegraphs its intent; red tiles price the hit before it lands.',
    'Stance, shove, bait, stone, oil, ice, scree, wind and cover change ordinary fights.',
    'Gear found in the pass answers its dangers — weight and wear make you choose.',
    'Settle the quest in Region 9, then return west through a pass that has changed.',
  ];
  bullets.forEach((b, i) => text(ctx, '▸ ' + b, 640, 628 + i * 21, { size: 14, color: '#cfe8ff', align: 'center' }));
  text(ctx, 'ENTER climb · Shift+R random seed · WASD/arrows move · 1/2/3 stance · F shove · B bait · I gear · ? help',
    640, 730, { size: 13, color: INK, align: 'center' });
  text(ctx, 'Original code & ASCII art by bal-mond · no external assets · death ends the run',
    640, 758, { size: 12, color: DIM, align: 'center' });
}

function drawGear(ctx, state) {
  const p = state.player;
  const stats = playerStats(state);
  ctx.fillStyle = 'rgba(4,7,14,0.72)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 230, 70, 820, 660, 'GEAR & CHARACTER — weight, wear, synergy');
  text(ctx, `@ Adventurer · HP ${p.hp}/${p.maxHp} · stamina ${p.stamina}/${p.maxStamina} · warmth ${Math.round(p.warmth)} · ATK ${stats.atk} DEF ${stats.def} · pack ${stats.weight}/18`,
    640, 112, { size: 15, color: INK, bold: true, align: 'center' });
  let y = 146;
  p.pack.forEach((g, i) => {
    const def = GEAR[g.id];
    const equipped = Object.values(p.equipped).includes(g);
    const cursor = state.gearCursor === i;
    if (cursor) { ctx.fillStyle = '#22314f'; ctx.fillRect(258, y - 18, 764, 42); }
    text(ctx, `${cursor ? '▸' : ' '} ${def.glyph} ${def.name}`, 270, y, { size: 16, color: equipped ? GOLD : INK, bold: true });
    text(ctx, `${def.slot} · wt ${def.weight}${def.atk ? ' · atk +' + def.atk : ''}${def.def ? ' · def +' + def.def : ''}${equipped ? ' · EQUIPPED' : ''}`,
      560, y, { size: 13, color: DIM });
    // durability bar
    ctx.fillStyle = '#1c2740'; ctx.fillRect(860, y - 12, 110, 10);
    ctx.fillStyle = g.dur / def.dur > 0.35 ? GREEN : RED;
    ctx.fillRect(860, y - 12, 110 * Math.max(0, g.dur / def.dur), 10);
    text(ctx, `${g.dur}/${def.dur}`, 978, y, { size: 12, color: DIM });
    text(ctx, def.desc, 292, y + 19, { size: 12.5, color: '#9fb4d8' });
    y += 46;
  });
  y += 8;
  text(ctx, 'SYNERGIES', 270, y, { size: 14, color: CYAN, bold: true }); y += 20;
  for (const s of stats.synergies) {
    text(ctx, `★ ${s.name} — ${s.desc}`, 270, y, { size: 13, color: GREEN }); y += 18;
  }
  if (!stats.synergies.length) { text(ctx, 'none yet — crampons+ice axe, cloak+boots, lantern+oil, spear+BOLD', 270, y, { size: 13, color: DIM }); y += 18; }
  y += 6;
  text(ctx, `Consumables: H herb×${p.consumables.herb} (${CONSUMABLES.herb.desc}) · R ration×${p.consumables.ration} · O oil×${p.consumables.oil} · T stone×${p.consumables.stone}`,
    270, y, { size: 13, color: INK }); y += 24;
  text(ctx, '↑↓ choose · Enter equip · X drop (lighter = faster stamina) · I / Esc back to the pass',
    640, 706, { size: 13, color: GOLD, align: 'center' });
}

function drawHelp(ctx, state) {
  ctx.fillStyle = 'rgba(4,7,14,0.78)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 240, 80, 800, 640, 'HOW TO READ THE MOUNTAIN');
  const lines = [
    ['INTENTS', 'Foes telegraph: red ×N tiles are where damage lands next turn.'],
    ['', 'Step off the tile, break the lane with cover # o T, shove the foe,'],
    ['', 'bait beasts with B, blind with oil O, or brace in GUARDED (2).'],
    ['STANCE', '1 BOLD +3 dmg / take +2 · 2 GUARDED take -3, shove farther ·'],
    ['', '3 SWIFT cheap sprint + dodge. Switching costs the turn.'],
    ['TERRAIN', '~ ice slides (crampons stop it) · : steep scree slips (boots) ·'],
    ['', '» wind shoves (heavy cloak) · thin air drains stamina (mask) ·'],
    ['', 'dark hides foes (lantern) · marked avalanche snow falls next turn.'],
    ['GEAR', 'Found before its gate. Weight taxes stamina; durability wears.'],
    ['', 'Synergies: ICE MASTERY, ANCHORED, FLARE BAIT, BEAST-BANE.'],
    ['QUEST', 'One per seed: relic, curse or beast in Region 9. The cairn !'],
    ['', 'clue is always true. Then return west — the pass has changed.'],
    ['DEATH', 'HP 0 ends the run and reports the outcome.'],
  ];
  let y = 140;
  for (const [head, body] of lines) {
    if (head) text(ctx, head, 290, y, { size: 15, color: GOLD, bold: true });
    text(ctx, body, 420, y, { size: 14.5, color: INK });
    y += 30;
  }
  text(ctx, CONTROLS, 640, y + 16, { size: 12, color: DIM, align: 'center' });
  text(ctx, '? / Esc back', 640, y + 48, { size: 14, color: GOLD, align: 'center' });
}

function drawEnd(ctx, state) {
  const o = state.outcome || {};
  ctx.fillStyle = 'rgba(4,7,14,0.8)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 290, 150, 700, 480, o.won ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU');
  const art = o.won
    ? ['        \\  |  /', '      `.  \\|/  .\'', '    --   ( ◎ )   --', '      .\'  /|\\  `.', '        /  |  \\', '   @  . . . . . .  home']
    : ['          _____', '         /     \\', '        |  R I P  |', '        |   @     |', '        |_________|', '   . . . snow covers the trail . . .'];
  art.forEach((line, i) => text(ctx, line, 640, 230 + i * 24, { size: 17, color: o.won ? GOLD : '#9fb4d8', bold: true, align: 'center' }));
  text(ctx, o.won ? 'QUEST COMPLETE — YOU RETURNED WEST' : 'DEATH ENDS THE RUN', 640, 400,
    { size: 26, color: o.won ? GREEN : RED, bold: true, align: 'center' });
  const rows = [
    `Quest: ${o.quest}`,
    `Seed: ${state.seed} · turns ${o.turns} · kills ${o.kills} · gear found ${o.gearFound}`,
    o.won ? 'Outcome: settled the quest and crossed the changed pass home.'
      : `Outcome: fell in Region ${o.region}/9 — slain by ${o.cause}.`,
  ];
  rows.forEach((r, i) => text(ctx, r, 640, 442 + i * 26, { size: 15, color: INK, align: 'center' }));
  text(ctx, 'ENTER — new climb (same seed) · T — title / new seed', 640, 560, { size: 14, color: GOLD, align: 'center' });
  text(ctx, 'Original code & ASCII art by bal-mond · no external assets', 640, 596, { size: 12, color: DIM, align: 'center' });
}
