// input.js — keyboard turns: title seed entry, movement, stance, pending shove/stone
// directions, gear panel. Mouse click on the map also steps toward the clicked tile.

import { act, newGame, startRun, equipItem, dropItem } from './engine.js';

const MOVE_KEYS = {
  arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  q: [-1, -1], e: [1, -1], z: [-1, 1], c: [1, 1],
};

export function attachInput(getState, setState, redraw) {
  window.addEventListener('keydown', (ev) => {
    let state = getState();
    const key = ev.key.toLowerCase();
    const done = () => { ev.preventDefault(); redraw(); };

    if (state.screen === 'title') {
      if (ev.key === 'Enter') {
        const seed = (state.seedEntry || 'MOUNTAIN').trim().toUpperCase() || 'MOUNTAIN';
        state = newGame(seed);
        startRun(state);
        setState(state);
      } else if (ev.key === 'Backspace') state.seedEntry = state.seedEntry.slice(0, -1);
      else if (key === 'r' && ev.shiftKey) state.seedEntry = 'SEED-' + Math.floor(Math.random() * 99999);
      else if (/^[a-z0-9-]$/.test(key) && state.seedEntry.length < 18) state.seedEntry += key.toUpperCase();
      return done();
    }
    if (state.screen === 'death' || state.screen === 'victory') {
      if (ev.key === 'Enter') { const s = newGame(state.seed); startRun(s); setState(s); }
      else if (key === 't') { const s = newGame(state.seed); s.seedEntry = state.seed; setState(s); }
      return done();
    }
    if (state.screen === 'help') {
      if (key === '?' || ev.key === 'Escape') state.screen = 'play';
      return done();
    }
    if (state.screen === 'gear') {
      const pack = state.player.pack;
      if (key === 'i' || ev.key === 'Escape') state.screen = 'play';
      else if (ev.key === 'ArrowDown' || key === 's') state.gearCursor = Math.min(pack.length - 1, state.gearCursor + 1);
      else if (ev.key === 'ArrowUp' || key === 'w') state.gearCursor = Math.max(0, state.gearCursor - 1);
      else if (ev.key === 'Enter' && pack[state.gearCursor]) equipItem(state, pack[state.gearCursor]);
      else if (key === 'x' && pack[state.gearCursor]) {
        dropItem(state, pack[state.gearCursor]);
        state.gearCursor = Math.max(0, Math.min(state.gearCursor, state.player.pack.length - 1));
      }
      return done();
    }
    // play screen
    if (state.pending) {
      if (ev.key === 'Escape') state.pending = null;
      else if (MOVE_KEYS[key]) {
        const [dx, dy] = MOVE_KEYS[key];
        act(state, { type: state.pending, dx, dy });
        state.pending = null;
      }
      return done();
    }
    if (MOVE_KEYS[key]) {
      const [dx, dy] = MOVE_KEYS[key];
      act(state, { type: 'move', dx, dy, sprint: ev.shiftKey });
    } else if (key === '.' || key === ' ') act(state, { type: 'wait' });
    else if (key === '1') act(state, { type: 'stance', stance: 'bold' });
    else if (key === '2') act(state, { type: 'stance', stance: 'guarded' });
    else if (key === '3') act(state, { type: 'stance', stance: 'swift' });
    else if (key === 'f') state.pending = 'shove';
    else if (key === 't') state.pending = 'stone';
    else if (key === 'b') act(state, { type: 'bait' });
    else if (key === 'h') act(state, { type: 'herb' });
    else if (key === 'r') act(state, { type: 'ration' });
    else if (key === 'o') act(state, { type: 'oil' });
    else if (key === 'g') act(state, { type: 'interact' });
    else if (key === 'i') { state.screen = 'gear'; state.gearCursor = 0; }
    else if (key === '?') state.screen = 'help';
    else return;
    done();
  });

  // Click a neighbouring map tile to step / bump-attack that way.
  const canvas = document.getElementById('game');
  canvas.addEventListener('click', (ev) => {
    const state = getState();
    if (state.screen !== 'play') return;
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / 1280, rect.height / 800);
    const ox = (rect.width - 1280 * scale) / 2, oy = (rect.height - 800 * scale) / 2;
    const mx = (ev.clientX - rect.left - ox) / scale;
    const my = (ev.clientY - rect.top - oy) / scale;
    const tileX = Math.floor((mx - 36) / 16), tileY = Math.floor((my - 92) / 19);
    const dx = Math.sign(tileX - state.player.x), dy = Math.sign(tileY - state.player.y);
    if (dx || dy) { act(state, { type: 'move', dx, dy, sprint: ev.shiftKey }); redraw(); }
  });
}
