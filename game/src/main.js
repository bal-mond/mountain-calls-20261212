// main.js — boot: seed from the URL, canvas scaling, ?shot= staging for screenshots.

import { newGame, startRun } from './engine.js';
import { draw, VIEW_W, VIEW_H } from './render.js';
import { attachInput } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = (params.get('seed') || 'MOUNTAIN-7').toUpperCase();
let state = newGame(seed);
state.seedEntry = seed;

const shot = params.get('shot');
if (shot) {
  stageShot(state, shot);
} else if (params.get('play') === '1') {
  startRun(state);
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function redraw() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#070b16';
  ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);
  ctx.translate((window.innerWidth - VIEW_W * scale) / 2, (window.innerHeight - VIEW_H * scale) / 2);
  ctx.scale(scale, scale);
  draw(ctx, state);
  const status = document.getElementById('status');
  if (status) {
    const last = state.log[state.log.length - 1];
    status.textContent = `Region ${state.player.region + 1} of 9. HP ${state.player.hp}. ${last ? last.msg : ''}`;
  }
}

attachInput(() => state, (s) => { state = s; }, redraw);
window.addEventListener('resize', redraw);
redraw();
