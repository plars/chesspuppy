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
  };
  assert.deepEqual(s.positionStats(progress, now), { seen: 3, learned: 2, today: 2, levels: [1, 0, 1, 0, 0, 1] });
});
