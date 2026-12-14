import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as s from '../lib/streak.js';

const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();

test('day keys', () => {
  assert.equal(s.dayKey(at(2026, 12, 14, 23)), '2026-12-14');
  assert.equal(s.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(s.addDays('2026-03-01', -1), '2026-02-28');
});

test('streaks', () => {
  const now = at(2026, 12, 14);
  const days = { '2026-12-10': 3, '2026-12-12': 1, '2026-12-13': 5, '2026-12-01': 2, '2026-12-02': 2, '2026-12-03': 1, '2026-12-04': 9 };
  assert.deepEqual(s.streaks(days, now), { current: 2, best: 4, today: false }); // alive through yesterday
  assert.deepEqual(s.streaks(s.bump(days, now), now), { current: 3, best: 4, today: true });
  assert.deepEqual(s.streaks(days, at(2026, 12, 15)), { current: 0, best: 4, today: false }); // missed a day
  assert.deepEqual(s.streaks({}, now), { current: 0, best: 0, today: false });
});

test('merge and seed', () => {
  assert.deepEqual(s.mergeDays({ a: 2, b: 1 }, { b: 4, c: 1, bad: 'x' }), { a: 2, b: 4, c: 1 });
  assert.ok(s.sameDays({ a: 1 }, { a: 1 }));
  assert.ok(!s.sameDays({ a: 1 }, { a: 2 }));
  const p = { x: { box: 1, t: at(2026, 12, 13) }, y: { box: 0, t: at(2026, 12, 13, 9) }, z: { box: 2, t: at(2026, 12, 14) } };
  assert.deepEqual(s.seedFromProgress(p), { '2026-12-13': 2, '2026-12-14': 1 });
});
