import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as s from '../lib/stats.js';

test('ranks', () => {
  assert.deepEqual([0, 9, 10, 299, 300, 5000].map((n) => s.rankFor(n).name),
    ['Pawn', 'Pawn', 'Knight', 'Queen', 'King', 'King']);
  assert.equal(s.rankFor(7).toNext, 3);
  assert.equal(s.rankFor(7).next.name, 'Knight');
  assert.equal(s.rankFor(400).next, undefined);
});

test('position stats', () => {
  const now = new Date(2026, 11, 14, 15).getTime();
  const yesterday = new Date(2026, 11, 13, 23).getTime();
  const progress = {
    '': { box: 2, t: now }, 'e4': { box: 0, t: yesterday }, 'e4 e5': { box: 5, t: now - 60_000 },
    'd4': { box: 0, t: now, hint: true }, 'd4 d5': { box: 1, t: yesterday },
  };
  assert.deepEqual(s.positionStats(progress, now),
    { seen: 5, practiced: 3, today: 3, levels: [1, 1, 1, 1, 0, 0, 1] });
  assert.deepEqual(s.LEVELS.slice(0, 4), ['Needs work', 'Learned', 'Practiced', 'Reviewed']);
});
