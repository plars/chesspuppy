import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addRun, mergeHistory, sameHistory, MAX } from '../lib/history.js';

const run = (id, t) => ({ id, t, name: id, side: 'white', key: id, root: '', fill: 0.5, weak: false });

test('history keeps the newest run per variation, newest first, capped', () => {
  let h = [];
  for (let i = 0; i < MAX + 3; i++) h = addRun(h, run(`v${i}`, i));
  assert.equal(h.length, MAX);
  assert.equal(h[0].id, `v${MAX + 2}`);
  h = addRun(h, run('v5', 100));
  assert.equal(h.filter((e) => e.id === 'v5').length, 1);
  assert.equal(h[0].id, 'v5');
});

test('history merges two devices and drops junk', () => {
  const a = [run('x', 5), run('y', 1)];
  const b = [run('y', 9), { bogus: true }, run('z', 3)];
  const m = mergeHistory(a, b);
  assert.deepEqual(m.map((e) => [e.id, e.t]), [['y', 9], ['x', 5], ['z', 3]]);
  assert.deepEqual(mergeHistory(undefined, 'nope'), []);
  assert.ok(sameHistory(m, mergeHistory(m, a)));
});
