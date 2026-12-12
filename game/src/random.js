// random.js — seeded randomness: one seed string decides the whole pass, quest and clue.

export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || 'MOUNTAIN');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// mulberry32 stream; state lives in a box so a run can be reproduced turn by turn.
export function makeRng(seedStr, salt = 0) {
  let a = (hashSeed(seedStr) ^ Math.imul(salt + 1, 2654435761)) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.int = (n) => Math.floor(next() * n);
  next.range = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  next.pick = (arr) => arr[Math.floor(next() * arr.length)];
  next.chance = (p) => next() < p;
  next.shuffle = (arr) => {
    const a2 = arr.slice();
    for (let i = a2.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [a2[i], a2[j]] = [a2[j], a2[i]];
    }
    return a2;
  };
  return next;
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const dist = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by)); // Chebyshev: diagonals count 1
export const key = (x, y) => x + ',' + y;
export const DIRS8 = [
  [0, -1, 'N'], [1, -1, 'NE'], [1, 0, 'E'], [1, 1, 'SE'],
  [0, 1, 'S'], [-1, 1, 'SW'], [-1, 0, 'W'], [-1, -1, 'NW'],
];
export function dirName(dx, dy) {
  const d = DIRS8.find(([x, y]) => x === Math.sign(dx) && y === Math.sign(dy));
  return d ? d[2] : 'here';
}
